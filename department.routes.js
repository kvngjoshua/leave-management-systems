const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

/** GET /api/departments - anyone logged in (used to populate dropdowns) */
router.get('/', verifyToken, async (req, res) => {
  const [rows] = await db.query(
    `SELECT d.*, f.faculty_name, u.full_name AS hod_name
     FROM departments d
     JOIN faculties f ON d.faculty_id = f.faculty_id
     LEFT JOIN users u ON d.hod_id = u.user_id
     ORDER BY d.department_name`
  );
  res.json({ success: true, departments: rows });
});

/** GET /api/departments/faculties */
router.get('/faculties', verifyToken, async (req, res) => {
  const [rows] = await db.query(
    `SELECT f.*, u.full_name AS dean_name FROM faculties f
     LEFT JOIN users u ON f.dean_id = u.user_id ORDER BY f.faculty_name`
  );
  res.json({ success: true, faculties: rows });
});

/** POST /api/departments - System Admin only */
router.post('/', verifyToken, requireRole('admin'), async (req, res) => {
  const { department_name, faculty_id } = req.body;
  if (!department_name || !faculty_id) {
    return res.status(400).json({ success: false, message: 'department_name and faculty_id are required.' });
  }
  const [result] = await db.query('INSERT INTO departments (department_name, faculty_id) VALUES (?, ?)', [department_name, faculty_id]);
  res.status(201).json({ success: true, message: 'Department created.', department_id: result.insertId });
});

/** POST /api/departments/faculties - System Admin only */
router.post('/faculties', verifyToken, requireRole('admin'), async (req, res) => {
  const { faculty_name } = req.body;
  if (!faculty_name) return res.status(400).json({ success: false, message: 'faculty_name is required.' });
  const [result] = await db.query('INSERT INTO faculties (faculty_name) VALUES (?)', [faculty_name]);
  res.status(201).json({ success: true, message: 'Faculty created.', faculty_id: result.insertId });
});

module.exports = router;
