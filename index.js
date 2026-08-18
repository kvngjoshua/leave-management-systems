// Vercel auto-detects any file in /api as a serverless function.
// This just hands off to your existing Express app in backend/server.js.
module.exports = require('../backend/server.js');
