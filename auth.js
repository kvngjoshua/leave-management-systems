const jwt = require('jsonwebtoken');
require('dotenv').config();

/**
 * Verifies the JWT sent in the Authorization header (Bearer token).
 * Attaches the decoded payload { user_id, role, department_id, faculty_id, full_name }
 * to req.user for use by downstream route handlers.
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
    }
    req.user = decoded;
    next();
  });
}

/**
 * Role-based access control.
 * Usage: requireRole('hr', 'admin')  -> only HR and System Admin may proceed
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. This action requires one of the following roles: ${allowedRoles.join(', ')}.`
      });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };
