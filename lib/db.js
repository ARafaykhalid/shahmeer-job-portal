const { MongoClient } = require('mongodb');
const dns = require('node:dns');

let connection;
let activeClient;

async function getDb() {
  if (!process.env.MONGODB_URI) {
    const error = new Error('Database is not configured. Set MONGODB_URI to enable accounts and applications.');
    error.status = 503;
    throw error;
  }
  if (!connection) {
    if (process.env.MONGODB_DNS_SERVERS) {
      dns.setServers(process.env.MONGODB_DNS_SERVERS.split(',').map(server => server.trim()).filter(Boolean));
    }
    const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 });
    activeClient = client;
    connection = client.connect().then(async () => {
      const db = client.db(process.env.MONGODB_DB || 'goodwork');
      await Promise.all([
        db.collection('users').createIndex({ email: 1 }, { unique: true }),
        db.collection('users').createIndex({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } }),
        db.collection('applications').createIndex({ userId: 1, jobId: 1 }, { unique: true }),
        db.collection('jobs').createIndex({ status: 1, createdAt: -1 })
      ]);
      return db;
    }).catch(async error => {
      connection = undefined;
      activeClient = undefined;
      await client.close().catch(() => {});
      throw error;
    });
  }
  return connection;
}

async function closeDb() {
  const client = activeClient;
  connection = undefined;
  activeClient = undefined;
  if (client) await client.close();
}

module.exports = { getDb, closeDb };
