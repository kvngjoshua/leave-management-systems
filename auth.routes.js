const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
require('dotenv').config();

/**
 * POST /api/auth/login
 * Public. Authenticates any role (employee, hod, dean, hr, admin).
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const [rows] = await db.query('SELECT * FROM users WHERE email = ? AND is_active = 1', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const user = rows[0];
    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const payload = {
      user_id: user.user_id,
      staff_id: user.staff_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      faculty_id: user.faculty_id
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '8h'
    });

    res.json({ success: true, message: 'Login successful.', token, user: payload });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
});

/**
 * POST /api/auth/register
 * Protected. Only System Administrator can create new staff accounts
 * (Employees, HODs, Deans, HR Admins, or other System Admins).
 */
router.post('/register', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const {
      staff_id, full_name, email, password, role,
      department_id, faculty_id, date_employed, phone
    } = req.body;

    if (!staff_id || !full_name || !email || !password || !role) {
      return res.status(400).json({ success: false, message: 'staff_id, full_name, email, password and role are required.' });
    }

    const validRoles = ['employee', 'hod', 'dean', 'hr', 'admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role specified.' });
    }

    const [existing] = await db.query('SELECT user_id FROM users WHERE email = ? OR staff_id = ?', [email, staff_id]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'A user with this email or staff ID already exists.' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const [result] = await db.query(
      `INSERT INTO users (staff_id, full_name, email, password_hash, role, department_id, faculty_id, date_employed, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [staff_id, full_name, email, password_hash, role, department_id || null, faculty_id || null, date_employed || null, phone || null]
    );

    // If the new user is a HOD or Dean, wire them up as the head of their department/faculty
    if (role === 'hod' && department_id) {
      await db.query('UPDATE departments SET hod_id = ? WHERE department_id = ?', [result.insertId, department_id]);
    }
    if (role === 'dean' && faculty_id) {
      await db.query('UPDATE faculties SET dean_id = ? WHERE faculty_id = ?', [result.insertId, faculty_id]);
    }

    // Seed default leave balances for the current year for regular staff
    if (role === 'employee' || role === 'hod' || role === 'dean') {
      const year = new Date().getFullYear();
      const [leaveTypes] = await db.query('SELECT leave_type_id, max_days_per_year FROM leave_types');
      for (const lt of leaveTypes) {
        await db.query(
          'INSERT INTO leave_balances (user_id, leave_type_id, year, days_entitled) VALUES (?, ?, ?, ?)',
          [result.insertId, lt.leave_type_id, year, lt.max_days_per_year]
        );
      }
    }

    res.status(201).json({ success: true, message: 'User account created successfully.', user_id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while creating user.' });
  }
});

/**
 * GET /api/auth/me
 * Protected. Returns the current logged-in user's fresh profile data.
 */
router.get('/me', verifyToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.user_id, u.staff_id, u.full_name, u.email, u.role, u.phone, u.date_employed,
              d.department_name, f.faculty_name
       FROM users u
       LEFT JOIN departments d ON u.department_id = d.department_id
       LEFT JOIN faculties f ON u.faculty_id = f.faculty_id
       WHERE u.user_id = ?`,
      [req.user.user_id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true, user: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
});

/**
 * PUT /api/auth/change-password
 * Protected. Any logged-in user may change their own password.
 */
router.put('/change-password', verifyToken, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ success: false, message: 'Current and new password are required.' });
    }
    const [rows] = await db.query('SELECT password_hash FROM users WHERE user_id = ?', [req.user.user_id]);
    const matches = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!matches) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });

    const newHash = await bcrypt.hash(new_password, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newHash, req.user.user_id]);
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error while changing password.' });
  }
});

module.exports = router;
