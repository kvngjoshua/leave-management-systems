const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { createNotification } = require('../utils/notify');
const { uploadDocument } = require('../middleware/upload');

const DAY_MS = 1000 * 60 * 60 * 24;
function countDays(start, end) {
  return Math.round((new Date(end) - new Date(start)) / DAY_MS) + 1;
}

// Columns shared by list endpoints. document_data (the BLOB itself) is
// deliberately excluded here — it's only ever fetched by the dedicated
// /:id/document endpoint — and replaced with a lightweight has_document flag.
const LEAVE_REQUEST_LIST_COLUMNS = `
  lr.request_id, lr.user_id, lr.leave_type_id, lr.start_date, lr.end_date,
  lr.days_requested, lr.reason, lr.handover_notes, lr.status, lr.current_stage,
  lr.applied_at, lr.updated_at,
  (lr.document_data IS NOT NULL) AS has_document, lr.document_name
`;

/**
 * GET /api/leave/types
 * Any authenticated user - list of all leave types (for the application form).
 */
router.get('/types', verifyToken, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM leave_types ORDER BY type_name');
  res.json({ success: true, leaveTypes: rows });
});

/**
 * GET /api/leave/balances
 * Employee/HOD/Dean - view their own leave balances for the current year.
 */
router.get('/balances', verifyToken, async (req, res) => {
  const year = new Date().getFullYear();
  const [rows] = await db.query(
    `SELECT lb.*, lt.type_name FROM leave_balances lb
     JOIN leave_types lt ON lb.leave_type_id = lt.leave_type_id
     WHERE lb.user_id = ? AND lb.year = ?`,
    [req.user.user_id, year]
  );
  res.json({ success: true, balances: rows });
});

/**
 * POST /api/leave/apply
 * Employee, HOD, or Dean - submit a new leave request. Always starts at the HOD stage.
 * multipart/form-data - the same fields as before, plus an optional/required
 * "document" file (e.g. doctor's report for Sick Leave, admission letter for Study Leave).
 */
router.post('/apply', verifyToken, requireRole('employee', 'hod', 'dean'), uploadDocument, async (req, res) => {
  try {
    const { leave_type_id, start_date, end_date, reason, handover_notes } = req.body;
    if (!leave_type_id || !start_date || !end_date || !reason) {
      return res.status(400).json({ success: false, message: 'leave_type_id, start_date, end_date and reason are required.' });
    }
    if (new Date(end_date) < new Date(start_date)) {
      return res.status(400).json({ success: false, message: 'End date cannot be before start date.' });
    }

    // Some leave types (Sick Leave, Study Leave) require a supporting document.
    const [typeRows] = await db.query('SELECT * FROM leave_types WHERE leave_type_id = ?', [leave_type_id]);
    if (typeRows.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid leave type.' });
    }
    const leaveType = typeRows[0];
    if (leaveType.requires_document && !req.file) {
      return res.status(400).json({
        success: false,
        message: `A ${leaveType.document_label || 'supporting document'} is required when applying for ${leaveType.type_name}.`
      });
    }

    const days_requested = countDays(start_date, end_date);

    // Check remaining balance
    const year = new Date(start_date).getFullYear();
    const [balRows] = await db.query(
      'SELECT * FROM leave_balances WHERE user_id = ? AND leave_type_id = ? AND year = ?',
      [req.user.user_id, leave_type_id, year]
    );
    if (balRows.length > 0) {
      const remaining = balRows[0].days_entitled - balRows[0].days_used;
      if (days_requested > remaining) {
        return res.status(400).json({
          success: false,
          message: `Insufficient leave balance. You have ${remaining} day(s) remaining for this leave type in ${year}.`
        });
      }
    }

    const [result] = await db.query(
      `INSERT INTO leave_requests
        (user_id, leave_type_id, start_date, end_date, days_requested, reason, handover_notes,
         document_data, document_name, document_mimetype, document_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.user_id, leave_type_id, start_date, end_date, days_requested, reason, handover_notes || null,
        req.file ? req.file.buffer : null,
        req.file ? req.file.originalname : null,
        req.file ? req.file.mimetype : null,
        req.file ? req.file.size : null
      ]
    );

    // Notify the employee's HOD
    const [deptRows] = await db.query('SELECT hod_id FROM departments WHERE department_id = ?', [req.user.department_id]);
    if (deptRows.length > 0 && deptRows[0].hod_id) {
      await createNotification(
        deptRows[0].hod_id,
        `New leave request from ${req.user.full_name} awaiting your approval.`,
        result.insertId
      );
    }
    await createNotification(req.user.user_id, 'Your leave request has been submitted and is pending HOD approval.', result.insertId);

    res.status(201).json({ success: true, message: 'Leave request submitted successfully.', request_id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while submitting leave request.' });
  }
});

/**
 * GET /api/leave/my-requests
 * Any authenticated user - view their own leave request history.
 */
router.get('/my-requests', verifyToken, async (req, res) => {
  const [rows] = await db.query(
    `SELECT ${LEAVE_REQUEST_LIST_COLUMNS}, lt.type_name FROM leave_requests lr
     JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
     WHERE lr.user_id = ? ORDER BY lr.applied_at DESC`,
    [req.user.user_id]
  );
  res.json({ success: true, requests: rows });
});

/**
 * PUT /api/leave/:id/cancel
 * Employee - cancel their own request while it is still pending.
 */
router.put('/:id/cancel', verifyToken, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM leave_requests WHERE request_id = ? AND user_id = ?', [req.params.id, req.user.user_id]);
  if (rows.length === 0) return res.status(404).json({ success: false, message: 'Leave request not found.' });
  if (rows[0].current_stage === 'completed') {
    return res.status(400).json({ success: false, message: 'This request has already been finalized and cannot be cancelled.' });
  }
  await db.query('UPDATE leave_requests SET status = "cancelled", current_stage = "completed" WHERE request_id = ?', [req.params.id]);
  res.json({ success: true, message: 'Leave request cancelled.' });
});

/**
 * GET /api/leave/pending
 * HOD, Dean, HR - list requests awaiting THEIR stage of approval, scoped to their
 * department (HOD), faculty (Dean), or all requests (HR).
 */
router.get('/pending', verifyToken, requireRole('hod', 'dean', 'hr'), async (req, res) => {
  try {
    let query, params;

    if (req.user.role === 'hod') {
      query = `SELECT ${LEAVE_REQUEST_LIST_COLUMNS}, u.full_name, u.staff_id, lt.type_name FROM leave_requests lr
                JOIN users u ON lr.user_id = u.user_id
                JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
                WHERE lr.current_stage = 'hod' AND u.department_id = ? AND u.user_id != ?
                ORDER BY lr.applied_at ASC`;
      params = [req.user.department_id, req.user.user_id];
    } else if (req.user.role === 'dean') {
      query = `SELECT ${LEAVE_REQUEST_LIST_COLUMNS}, u.full_name, u.staff_id, lt.type_name FROM leave_requests lr
                JOIN users u ON lr.user_id = u.user_id
                JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
                WHERE lr.current_stage = 'dean' AND u.faculty_id = ? AND u.user_id != ?
                ORDER BY lr.applied_at ASC`;
      params = [req.user.faculty_id, req.user.user_id];
    } else {
      // hr sees everything sitting at the HR stage, university-wide
      query = `SELECT ${LEAVE_REQUEST_LIST_COLUMNS}, u.full_name, u.staff_id, d.department_name, lt.type_name FROM leave_requests lr
                JOIN users u ON lr.user_id = u.user_id
                LEFT JOIN departments d ON u.department_id = d.department_id
                JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
                WHERE lr.current_stage = 'hr'
                ORDER BY lr.applied_at ASC`;
      params = [];
    }

    const [rows] = await db.query(query, params);
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while fetching pending approvals.' });
  }
});

/**
 * PUT /api/leave/:id/decide
 * HOD, Dean, HR - approve or reject a leave request at their respective stage.
 * Body: { action: 'approved' | 'rejected', comments: '...' }
 */
router.put('/:id/decide', verifyToken, requireRole('hod', 'dean', 'hr'), async (req, res) => {
  try {
    const { action, comments } = req.body;
    if (!['approved', 'rejected'].includes(action)) {
      return res.status(400).json({ success: false, message: 'action must be "approved" or "rejected".' });
    }

    const [rows] = await db.query(
      `SELECT lr.*, lt.type_name, lt.requires_dean, u.full_name, u.department_id, u.faculty_id
       FROM leave_requests lr
       JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
       JOIN users u ON lr.user_id = u.user_id
       WHERE lr.request_id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Leave request not found.' });
    const request = rows[0];

    if (request.current_stage !== req.user.role) {
      return res.status(400).json({ success: false, message: `This request is not currently at the ${req.user.role.toUpperCase()} stage.` });
    }
    // Scope check: HOD only their department, Dean only their faculty
    if (req.user.role === 'hod' && request.department_id !== req.user.department_id) {
      return res.status(403).json({ success: false, message: 'You may only act on requests within your own department.' });
    }
    if (req.user.role === 'dean' && request.faculty_id !== req.user.faculty_id) {
      return res.status(403).json({ success: false, message: 'You may only act on requests within your own faculty.' });
    }

    // Log the approval action
    await db.query(
      'INSERT INTO leave_approvals (request_id, approver_id, stage, action, comments) VALUES (?, ?, ?, ?, ?)',
      [request.request_id, req.user.user_id, req.user.role, action, comments || null]
    );

    let newStatus, newStage, notifyNextApprover = null, nextRoleLabel = '';

    if (action === 'rejected') {
      newStatus = 'rejected';
      newStage = 'completed';
    } else {
      // approved - determine next stage
      if (req.user.role === 'hod') {
        if (request.requires_dean) {
          newStatus = 'pending_dean'; newStage = 'dean'; nextRoleLabel = 'Dean';
          const [facRows] = await db.query('SELECT dean_id FROM faculties WHERE faculty_id = ?', [request.faculty_id]);
          if (facRows.length && facRows[0].dean_id) notifyNextApprover = facRows[0].dean_id;
        } else {
          newStatus = 'pending_hr'; newStage = 'hr'; nextRoleLabel = 'HR';
          const [hrRows] = await db.query('SELECT user_id FROM users WHERE role = "hr" AND is_active = 1');
          notifyNextApprover = hrRows.map(r => r.user_id);
        }
      } else if (req.user.role === 'dean') {
        newStatus = 'pending_hr'; newStage = 'hr'; nextRoleLabel = 'HR';
        const [hrRows] = await db.query('SELECT user_id FROM users WHERE role = "hr" AND is_active = 1');
        notifyNextApprover = hrRows.map(r => r.user_id);
      } else {
        // hr = final approval
        newStatus = 'approved'; newStage = 'completed';
        await db.query(
          'UPDATE leave_balances SET days_used = days_used + ? WHERE user_id = ? AND leave_type_id = ? AND year = ?',
          [request.days_requested, request.user_id, request.leave_type_id, new Date(request.start_date).getFullYear()]
        );
      }
    }

    await db.query('UPDATE leave_requests SET status = ?, current_stage = ? WHERE request_id = ?', [newStatus, newStage, request.request_id]);

    // Notify applicant of the decision at this stage
    const decisionWord = action === 'approved' ? 'approved' : 'rejected';
    await createNotification(
      request.user_id,
      `Your ${request.type_name} request has been ${decisionWord} at the ${req.user.role.toUpperCase()} stage${newStage !== 'completed' ? `, now pending ${nextRoleLabel} review.` : '.'}`,
      request.request_id
    );

    // Notify the next approver(s) automatically
    if (notifyNextApprover) {
      const targets = Array.isArray(notifyNextApprover) ? notifyNextApprover : [notifyNextApprover];
      for (const uid of targets) {
        await createNotification(uid, `Leave request from ${request.full_name} awaiting your ${nextRoleLabel} approval.`, request.request_id);
      }
    }

    res.json({ success: true, message: `Request ${decisionWord} successfully.` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while processing the approval decision.' });
  }
});

/**
 * GET /api/leave/all
 * HR, Admin - view every leave request in the system (with filters).
 */
router.get('/all', verifyToken, requireRole('hr', 'admin'), async (req, res) => {
  try {
    const { status, department_id, leave_type_id, from, to } = req.query;
    let query = `SELECT ${LEAVE_REQUEST_LIST_COLUMNS}, u.full_name, u.staff_id, d.department_name, lt.type_name
                 FROM leave_requests lr
                 JOIN users u ON lr.user_id = u.user_id
                 LEFT JOIN departments d ON u.department_id = d.department_id
                 JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
                 WHERE 1=1`;
    const params = [];
    if (status) { query += ' AND lr.status = ?'; params.push(status); }
    if (department_id) { query += ' AND u.department_id = ?'; params.push(department_id); }
    if (leave_type_id) { query += ' AND lr.leave_type_id = ?'; params.push(leave_type_id); }
    if (from) { query += ' AND lr.start_date >= ?'; params.push(from); }
    if (to) { query += ' AND lr.end_date <= ?'; params.push(to); }
    query += ' ORDER BY lr.applied_at DESC';

    const [rows] = await db.query(query, params);
    res.json({ success: true, requests: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while fetching leave requests.' });
  }
});

/**
 * GET /api/leave/:id/document
 * Download/view the supporting document attached to a leave request
 * (e.g. doctor's report, admission letter).
 * Accessible by: the applicant themselves; HR/Admin (university-wide);
 * the applicant's HOD (own department); the applicant's Dean (own faculty).
 */
router.get('/:id/document', verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT lr.document_data, lr.document_name, lr.document_mimetype, lr.user_id,
              u.department_id, u.faculty_id
       FROM leave_requests lr
       JOIN users u ON lr.user_id = u.user_id
       WHERE lr.request_id = ?`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Leave request not found.' });
    const request = rows[0];

    if (!request.document_data) {
      return res.status(404).json({ success: false, message: 'No document was attached to this request.' });
    }

    const isOwner = req.user.user_id === request.user_id;
    const isHrOrAdmin = ['hr', 'admin'].includes(req.user.role);
    const isScopedHod = req.user.role === 'hod' && req.user.department_id === request.department_id;
    const isScopedDean = req.user.role === 'dean' && req.user.faculty_id === request.faculty_id;

    if (!isOwner && !isHrOrAdmin && !isScopedHod && !isScopedDean) {
      return res.status(403).json({ success: false, message: 'You do not have permission to view this document.' });
    }

    res.setHeader('Content-Type', request.document_mimetype || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${(request.document_name || 'document').replace(/"/g, '')}"`);
    res.send(request.document_data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while fetching the document.' });
  }
});

/**
 * GET /api/leave/:id/history
 * View the full approval audit trail for a single request.
 */
router.get('/:id/history', verifyToken, async (req, res) => {
  const [rows] = await db.query(
    `SELECT la.*, u.full_name AS approver_name FROM leave_approvals la
     JOIN users u ON la.approver_id = u.user_id
     WHERE la.request_id = ? ORDER BY la.action_date ASC`,
    [req.params.id]
  );
  res.json({ success: true, history: rows });
});

module.exports = router;
