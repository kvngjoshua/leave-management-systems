const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---- API routes ----
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/leave', require('./routes/leave.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/departments', require('./routes/department.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/reports', require('./routes/report.routes'));

app.get('/api/health', (req, res) => res.json({ success: true, message: 'API is running.' }));

// ---- Serve the static frontend ----
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// ---- Global error handler ----
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 5000;

// Only start a listening server locally. On Vercel, this file is
// required by /api/index.js and the exported `app` is invoked directly
// as a serverless function on every request — app.listen() must not run there.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Leave Management System API running on http://localhost:${PORT}`);
  });
}

module.exports = app;
