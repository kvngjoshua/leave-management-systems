const mysql = require('mysql2/promise');
const dns = require('dns')
require('dotenv').config();
dns.setDefaultResultOrder('ipv4first')

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'leave_management_system',
  waitForConnections: true,
  connectionLimit: 10, 
  queueLimit: 0,
  dateStrings: true,
  ssl: { rejectUnauthorized: false }
});

// Quick connectivity check on startup
(async () => {
  try {
    const conn = await pool.getConnection();
    console.log('✅ Connected to MySQL database:', process.env.DB_NAME);
    conn.release();
  } catch (err) {
    console.error('❌ Could not connect to MySQL database:', err.message);
  }
})();

module.exports = pool;
