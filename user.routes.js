const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

/**
 * GET /api/users
 * System Admin, HR - list all staff accounts.
 */
router.get('/', verifyToken, requireRole('admin', 'hr'), async (req, res) => {
  const [rows] = await db.query(
    `SELECT u.user_id, u.staff_id, u.full_name, u.email, u.role, u.phone, u.is_active,
            u.date_employed, d.department_name, f.faculty_name
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     LEFT JOIN faculties f ON u.faculty_id = f.faculty_id
     ORDER BY u.full_name`
  );
  res.json({ success: true, users: rows });
});

/**
 * GET /api/users/:id
 */
router.get('/:id', verifyToken, requireRole('admin', 'hr'), async (req, res) => {
  const [rows] = await db.query(
    `SELECT u.user_id, u.staff_id, u.full_name, u.email, u.role, u.phone, u.is_active,
            u.date_employed, u.department_id, u.faculty_id, d.department_name, f.faculty_name
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     LEFT JOIN faculties f ON u.faculty_id = f.faculty_id
     WHERE u.user_id = ?`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true, user: rows[0] });
});

/**
 * PUT /api/users/:id
 * System Admin - update a user's role, department, faculty, or contact details.
 */
router.put('/:id', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const { full_name, email, role, department_id, faculty_id, phone, date_employed } = req.body;
    await db.query(
      `UPDATE users SET full_name = COALESCE(?, full_name), email = COALESCE(?, email),
       role = COALESCE(?, role), department_id = ?, faculty_id = ?,
       phone = COALESCE(?, phone), date_employed = COALESCE(?, date_employed)
       WHERE user_id = ?`,
      [full_name, email, role, department_id || null, faculty_id || null, phone, date_employed, req.params.id]
    );

    if (role === 'hod' && department_id) {
      await db.query('UPDATE departments SET hod_id = ? WHERE department_id = ?', [req.params.id, department_id]);
    }
    if (role === 'dean' && faculty_id) {
      await db.query('UPDATE faculties SET dean_id = ? WHERE faculty_id = ?', [req.params.id, faculty_id]);
    }

    res.json({ success: true, message: 'User updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while updating user.' });
  }
});

/**
 * PUT /api/users/:id/status
 * System Admin - activate or deactivate (suspend) a staff account.
 */
router.put('/:id/status', verifyToken, requireRole('admin'), async (req, res) => {
  const { is_active } = req.body;
  await db.query('UPDATE users SET is_active = ? WHERE user_id = ?', [is_active ? 1 : 0, req.params.id]);
  res.json({ success: true, message: `User ${is_active ? 'activated' : 'deactivated'} successfully.` });
});

/**
 * PUT /api/users/:id/reset-password
 * System Admin - reset a staff member's password.
 */
router.put('/:id/reset-password', verifyToken, requireRole('admin'), async (req, res) => {
  const { new_password } = req.body;
  if (!new_password || new_password.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }
  const hash = await bcrypt.hash(new_password, 10);
  await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hash, req.params.id]);
  res.json({ success: true, message: 'Password reset successfully.' });
});

/**
 * DELETE /api/users/:id
 * System Admin - permanently remove a staff account.
 */
router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
  await db.query('DELETE FROM users WHERE user_id = ?', [req.params.id]);
  res.json({ success: true, message: 'User deleted successfully.' });
});

module.exports = router;
