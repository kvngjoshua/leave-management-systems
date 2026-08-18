const db = require('../config/db');

/**
 * Creates an in-app notification for a user, optionally linked to a leave request.
 * This is the single point where automated notifications are generated as a
 * leave request moves through each stage of the approval workflow.
 */
async function createNotification(userId, message, requestId = null) {
  try {
    await db.query(
      'INSERT INTO notifications (user_id, request_id, message) VALUES (?, ?, ?)',
      [userId, requestId, message]
    );
  } catch (err) {
    console.error('Failed to create notification:', err.message);
  }
}

module.exports = { createNotification };
