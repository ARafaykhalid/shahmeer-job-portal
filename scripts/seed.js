require('dotenv').config();
const bcrypt = require('bcryptjs');
const { getDb } = require('../lib/db');

async function seed() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of 8 to 72 characters in your environment.');
  }
  const db = await getDb();
  const existing = await db.collection('users').findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') throw new Error('That email already belongs to a candidate. Choose a different ADMIN_EMAIL.');
    console.log('An admin with that email already exists; no account was changed.');
  } else {
    await db.collection('users').insertOne({ name: 'Administrator', email, passwordHash: await bcrypt.hash(password, 12), role: 'admin', savedJobIds: [], createdAt: new Date() });
    console.log('Admin account created. You can now log in and post jobs.');
  }
}
if (require.main === module) seed().then(() => process.exit(0)).catch(error => { console.error(error.message); process.exit(1); });
module.exports = { seed };
