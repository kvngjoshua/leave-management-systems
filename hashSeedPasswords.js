/**
 * Small CLI helper for generating a bcrypt password hash to paste into
 * seed SQL (or to use when manually inserting a user row).
 *
 * Usage:
 *   node utils/hashSeedPasswords.js "MyPassword123!"
 *
 * If no password is given as an argument, it hashes a few common
 * example passwords so you can quickly seed demo accounts for
 * Employee, HOD, Dean, and HR Administrator roles.
 */
const bcrypt = require('bcryptjs');

async function main() {
  const arg = process.argv[2];

  if (arg) {
    const hash = await bcrypt.hash(arg, 10);
    console.log(`\nPassword: ${arg}`);
    console.log(`Bcrypt hash: ${hash}\n`);
    return;
  }

  const examples = ['Employee@123', 'Hod@123', 'Dean@123', 'Hr@123', 'Admin@123'];
  console.log('\nNo password argument given — generating hashes for sample demo passwords:\n');
  for (const pwd of examples) {
    const hash = await bcrypt.hash(pwd, 10);
    console.log(`${pwd.padEnd(15)} -> ${hash}`);
  }
  console.log('\nCopy any hash above into an INSERT INTO users (...) statement,');
  console.log('or run: node utils/hashSeedPasswords.js "YourChosenPassword"\n');
}

main().catch(err => {
  console.error('Error generating hash:', err.message);
  process.exit(1);
});
