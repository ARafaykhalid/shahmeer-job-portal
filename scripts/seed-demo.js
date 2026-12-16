require('dotenv').config();
const bcrypt = require('bcryptjs');
const { getDb } = require('../lib/db');
const examples = require('../sample-jobs.json');

async function seedDemo() {
  const accounts = [
    { username: 'admin', name: 'Administrator', email: 'admin@goodwork.test', role: 'admin', password: process.env.DEMO_ADMIN_PASSWORD || '' },
    { username: 'user', name: 'Demo User', email: 'user@goodwork.test', role: 'candidate', password: process.env.DEMO_USER_PASSWORD || '' }
  ];
  if (accounts.some(account => account.password.length < 6 || Buffer.byteLength(account.password, 'utf8') > 72)) {
    throw new Error('Set DEMO_ADMIN_PASSWORD and DEMO_USER_PASSWORD before seeding.');
  }
  const db = await getDb();
  const users = db.collection('users');
  for (const account of accounts) {
    const existing = await users.find({ $or: [{ username: account.username }, { email: account.email }] }).toArray();
    if (existing.length > 1 || (existing.length === 1 && (existing[0].username !== account.username || existing[0].email !== account.email || existing[0].role !== account.role || !(await bcrypt.compare(account.password, existing[0].passwordHash))))) {
      throw new Error(`The ${account.username} account already exists with different details. No existing account was changed.`);
    }
    account.exists = existing.length === 1;
  }
  for (const { password, exists, ...account } of accounts) {
    if (!exists) await users.insertOne({ ...account, passwordHash: await bcrypt.hash(password, 12), savedJobIds: [], createdAt: new Date() });
  }
  let createdJobs = 0;
  for (const example of examples) {
    const { _id, ...fields } = example;
    const seedKey = `goodwork-example-${_id}`;
    const result = await db.collection('jobs').updateOne({ seedKey }, { $setOnInsert: { ...fields, seedKey, status: 'open', sample: true, createdAt: new Date(), updatedAt: new Date() } }, { upsert: true });
    createdJobs += result.upsertedCount;
  }
  console.log(`Demo accounts are ready. Added ${createdJobs} example job(s).`);
}
if (require.main === module) seedDemo().then(() => process.exit(0)).catch(error => { console.error(error.message); process.exit(1); });
module.exports = { seedDemo };
