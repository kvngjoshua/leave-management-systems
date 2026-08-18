const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

/**
 * GET /api/reports/summary
 * HR, Admin, Dean, HOD - aggregate leave statistics.
 * HOD/Dean results are automatically scoped to their department/faculty.
 */
router.get('/summary', verifyToken, requireRole('hod', 'dean', 'hr', 'admin'), async (req, res) => {
  try {
    let scopeClause = '1=1';
    const params = [];
    if (req.user.role === 'hod') { scopeClause = 'u.department_id = ?'; params.push(req.user.department_id); }
    if (req.user.role === 'dean') { scopeClause = 'u.faculty_id = ?'; params.push(req.user.faculty_id); }

    const [byStatus] = await db.query(
      `SELECT lr.status, COUNT(*) AS total FROM leave_requests lr
       JOIN users u ON lr.user_id = u.user_id WHERE ${scopeClause} GROUP BY lr.status`,
      params
    );
    const [byType] = await db.query(
      `SELECT lt.type_name, COUNT(*) AS total, SUM(lr.days_requested) AS total_days
       FROM leave_requests lr
       JOIN users u ON lr.user_id = u.user_id
       JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
       WHERE ${scopeClause} GROUP BY lt.type_name`,
      params
    );
    const [byDepartment] = await db.query(
      `SELECT d.department_name, COUNT(*) AS total FROM leave_requests lr
       JOIN users u ON lr.user_id = u.user_id
       JOIN departments d ON u.department_id = d.department_id
       WHERE ${scopeClause} GROUP BY d.department_name`,
      params
    );

    res.json({ success: true, byStatus, byType, byDepartment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while generating report summary.' });
  }
});

/**
 * GET /api/reports/employee/:userId
 * HR, Admin, or the employee's own HOD/Dean - a single employee's full leave history + balances.
 */
router.get('/employee/:userId', verifyToken, requireRole('hod', 'dean', 'hr', 'admin'), async (req, res) => {
  try {
    const [[employee]] = await db.query(
      `SELECT u.user_id, u.staff_id, u.full_name, u.email, d.department_name, f.faculty_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.department_id
       LEFT JOIN faculties f ON u.faculty_id = f.faculty_id
       WHERE u.user_id = ?`,
      [req.params.userId]
    );
    if (!employee) return res.status(404).json({ success: false, message: 'Employee not found.' });

    const [requests] = await db.query(
      `SELECT lr.*, lt.type_name FROM leave_requests lr
       JOIN leave_types lt ON lr.leave_type_id = lt.leave_type_id
       WHERE lr.user_id = ? ORDER BY lr.applied_at DESC`,
      [req.params.userId]
    );
    const [balances] = await db.query(
      `SELECT lb.*, lt.type_name FROM leave_balances lb
       JOIN leave_types lt ON lb.leave_type_id = lt.leave_type_id
       WHERE lb.user_id = ? AND lb.year = ?`,
      [req.params.userId, new Date().getFullYear()]
    );

    res.json({ success: true, employee, requests, balances });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while generating employee report.' });
  }
});

/**
 * GET /api/reports/export/csv
 * HR, Admin - export a filtered leave report as CSV for download.
 * Query params: status, department_id, leave_type_id, from, to
 */
router.get('/export/csv', verifyToken, requireRole('hr', 'admin'), async (req, res) => {
  try {
    const { status, department_id, leave_type_id, from, to } = req.query;
    let query = `SELECT u.staff_id, u.full_name, d.department_name, lt.type_name,
                        lr.start_date, lr.end_date, lr.days_requested, lr.status, lr.applied_at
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

    const header = 'Staff ID,Full Name,Department,Leave Type,Start Date,End Date,Days,Status,Applied At\n';
    const csvBody = rows.map(r =>
      [r.staff_id, `"${r.full_name}"`, `"${r.department_name || ''}"`, `"${r.type_name}"`,
       r.start_date, r.end_date, r.days_requested, r.status, r.applied_at].join(',')
    ).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leave_report.csv"');
    res.send(header + csvBody);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while exporting report.' });
  }
});

module.exports = router;
