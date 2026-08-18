const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');

/** GET /api/notifications - the logged-in user's notifications, most recent first */
router.get('/', verifyToken, async (req, res) => {
  const [rows] = await db.query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    [req.user.user_id]
  );
  const [[{ unread }]] = await db.query(
    'SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0',
    [req.user.user_id]
  );
  res.json({ success: true, notifications: rows, unread_count: unread });
});

/** PUT /api/notifications/:id/read */
router.put('/:id/read', verifyToken, async (req, res) => {
  await db.query('UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND user_id = ?', [req.params.id, req.user.user_id]);
  res.json({ success: true });
});

/** PUT /api/notifications/read-all */
router.put('/read-all', verifyToken, async (req, res) => {
  await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.user_id]);
  res.json({ success: true });
});

module.exports = router;
