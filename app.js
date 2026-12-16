require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');
const path = require('path');
const { getDb } = require('./lib/db');
const sampleJobs = require('./sample-jobs.json');

const app = express();
const COOKIE = 'goodwork_session';
const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'];
const WORK_MODES = ['On-site', 'Hybrid', 'Remote'];
const CATEGORIES = ['Design', 'Engineering', 'Marketing', 'Product', 'Operations', 'Customer Support', 'Other'];
const APPLICATION_STATUSES = ['Submitted', 'Reviewing', 'Shortlisted', 'Rejected'];

app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = (value, max = 200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const isId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const id = value => new ObjectId(value);
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validUrl = value => {
  if (!value) return true;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
};
const publicUser = user => ({
  _id: String(user._id), name: user.name, email: user.email, username: user.username || '', role: user.role,
  headline: user.headline || '', location: user.location || '', bio: user.bio || '',
  resumeUrl: user.resumeUrl || '', portfolioUrl: user.portfolioUrl || '', avatarUrl: user.avatarUrl || '',
  savedJobIds: user.savedJobIds || []
});
function ensureSecret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    const error = new Error('Authentication is not configured. Set a JWT_SECRET of at least 32 characters.');
    error.status = 503;
    throw error;
  }
}
function setSession(res, user) {
  ensureSecret();
  const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || !!process.env.VERCEL, maxAge: 7 * 24 * 60 * 60 * 1000, path: '/' });
}
const requireAuth = (role) => asyncRoute(async (req, res, next) => {
  const token = req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  ensureSecret();
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); } catch { return res.status(401).json({ error: 'Your session has expired. Please log in again.' }); }
  if (!isId(payload.sub)) return res.status(401).json({ error: 'Please log in to continue.' });
  const db = await getDb();
  req.user = await db.collection('users').findOne({ _id: id(payload.sub) });
  if (!req.user) return res.status(401).json({ error: 'Please log in to continue.' });
  if (role && req.user.role !== role) return res.status(403).json({ error: 'You do not have access to this page.' });
  req.db = db;
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true, databaseConfigured: !!process.env.MONGODB_URI, authConfigured: !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 }));

app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 254).toLowerCase();
  const username = clean(req.body.username, 31).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (username && !/^[a-z0-9_]{3,30}$/.test(username)) return res.status(400).json({ error: 'Username must be 3 to 30 letters, numbers, or underscores.' });
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Enter your name, a valid email, and a password of at least 8 characters and at most 72 UTF-8 bytes.' });
  }
  ensureSecret();
  const db = await getDb();
  const user = { name, email, ...(username ? { username } : {}), passwordHash: await bcrypt.hash(password, 12), role: 'candidate', savedJobIds: [], createdAt: new Date() };
  try { const result = await db.collection('users').insertOne(user); user._id = result.insertedId; }
  catch (error) { if (error.code === 11000) return res.status(409).json({ error: 'An account with this email or username already exists.' }); throw error; }
  setSession(res, user);
  res.status(201).json({ user: publicUser(user) });
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const identifier = clean(req.body.identifier || req.body.email, 254).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  ensureSecret();
  const db = await getDb();
  const user = await db.collection('users').findOne(identifier.includes('@') ? { email: identifier } : { username: identifier });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Invalid email, username, or password.' });
  setSession(res, user);
  res.json({ user: publicUser(user) });
}));
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' || !!process.env.VERCEL, path: '/' });
  res.json({ ok: true });
});
app.get('/api/me', asyncRoute(async (req, res) => {
  if (!req.cookies[COOKIE]) return res.json({ user: null });
  try {
    ensureSecret();
    const payload = jwt.verify(req.cookies[COOKIE], process.env.JWT_SECRET);
    if (!isId(payload.sub)) return res.json({ user: null });
    const db = await getDb();
    const user = await db.collection('users').findOne({ _id: id(payload.sub) });
    res.json({ user: user ? publicUser(user) : null });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return res.json({ user: null });
    throw error;
  }
}));
app.put('/api/me', requireAuth('candidate'), asyncRoute(async (req, res) => {
  const profile = {};
  for (const [field, max] of Object.entries({ name: 80, headline: 120, location: 100, bio: 1200, resumeUrl: 2000, portfolioUrl: 2000, avatarUrl: 2000 })) profile[field] = clean(req.body[field], max);
  if (profile.name.length < 2) return res.status(400).json({ error: 'Please enter your name.' });
  if (!['resumeUrl', 'portfolioUrl', 'avatarUrl'].every(field => validUrl(profile[field]))) return res.status(400).json({ error: 'Please enter valid links starting with http:// or https://.' });
  await req.db.collection('users').updateOne({ _id: req.user._id }, { $set: profile });
  res.json({ user: publicUser({ ...req.user, ...profile }) });
}));

function previewJobs(query) {
  const q = clean(query.q, 100).toLowerCase();
  const location = clean(query.location, 100).toLowerCase();
  return sampleJobs.filter(job => (!q || `${job.title} ${job.company} ${job.category}`.toLowerCase().includes(q)) && (!location || job.location.toLowerCase().includes(location) || job.workMode.toLowerCase().includes(location)) && (!query.category || job.category === query.category) && (!query.type || job.type === query.type) && (!query.workMode || job.workMode === query.workMode)).map(job => ({ ...job, status: 'open', sample: true }));
}
app.get('/api/jobs', asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const requestedPage = parseInt(req.query.page, 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 1000000) : 1;
  const offset = (page - 1) * limit;
  if (!process.env.MONGODB_URI) {
    const jobs = previewJobs(req.query);
    return res.json({ jobs: jobs.slice(offset, offset + limit), total: jobs.length, page, limit, preview: true });
  }
  const db = await getDb();
  const filter = { status: 'open' };
  const q = clean(req.query.q, 100);
  const location = clean(req.query.location, 100);
  if (q) filter.$or = ['title', 'company', 'category'].map(field => ({ [field]: { $regex: escapeRegex(q), $options: 'i' } }));
  if (location) filter.$and = [{ $or: ['location', 'workMode'].map(field => ({ [field]: { $regex: escapeRegex(location), $options: 'i' } })) }];
  for (const field of ['category', 'type', 'workMode']) if (typeof req.query[field] === 'string' && req.query[field]) filter[field] = clean(req.query[field], 60);
  const [jobs, total] = await Promise.all([db.collection('jobs').find(filter).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit).toArray(), db.collection('jobs').countDocuments(filter)]);
  res.json({ jobs, total, page, limit, preview: false });
}));
app.get('/api/jobs/:jobId', asyncRoute(async (req, res) => {
  if (!process.env.MONGODB_URI) {
    const job = sampleJobs.find(item => item._id === req.params.jobId);
    return job ? res.json({ job: { ...job, status: 'open', sample: true }, preview: true }) : res.status(404).json({ error: 'This job could not be found.' });
  }
  if (!isId(req.params.jobId)) return res.status(404).json({ error: 'This job could not be found.' });
  const db = await getDb();
  const job = await db.collection('jobs').findOne({ _id: id(req.params.jobId), status: 'open' });
  if (!job) return res.status(404).json({ error: 'This job could not be found or is no longer accepting applications.' });
  res.json({ job, preview: false });
}));
app.post('/api/jobs/:jobId/save', requireAuth('candidate'), asyncRoute(async (req, res) => {
  if (!isId(req.params.jobId)) return res.status(404).json({ error: 'This job could not be found.' });
  const jobId = req.params.jobId;
  const job = await req.db.collection('jobs').findOne({ _id: id(jobId), status: 'open' });
  if (!job) return res.status(404).json({ error: 'This job could not be found.' });
  const saved = (req.user.savedJobIds || []).includes(jobId);
  await req.db.collection('users').updateOne({ _id: req.user._id }, saved ? { $pull: { savedJobIds: jobId } } : { $addToSet: { savedJobIds: jobId } });
  res.json({ saved: !saved });
}));
app.get('/api/candidate/saved', requireAuth('candidate'), asyncRoute(async (req, res) => {
  const ids = (req.user.savedJobIds || []).filter(isId).map(id);
  const jobs = await req.db.collection('jobs').find({ _id: { $in: ids }, status: 'open' }).sort({ createdAt: -1 }).toArray();
  res.json({ jobs });
}));
app.post('/api/jobs/:jobId/apply', requireAuth('candidate'), asyncRoute(async (req, res) => {
  if (!isId(req.params.jobId)) return res.status(404).json({ error: 'This job could not be found.' });
  const job = await req.db.collection('jobs').findOne({ _id: id(req.params.jobId), status: 'open' });
  if (!job) return res.status(404).json({ error: 'This job is no longer accepting applications.' });
  const resumeUrl = clean(req.body.resumeUrl, 2000);
  const coverNote = clean(req.body.coverNote, 2000);
  if (!resumeUrl || !validUrl(resumeUrl)) return res.status(400).json({ error: 'Please provide a valid resume link starting with http:// or https://.' });
  const application = { jobId: job._id, userId: req.user._id, resumeUrl, coverNote, status: 'Submitted', createdAt: new Date() };
  try { await req.db.collection('applications').insertOne(application); }
  catch (error) { if (error.code === 11000) return res.status(409).json({ error: 'You have already applied for this job.' }); throw error; }
  res.status(201).json({ message: 'Your application has been submitted.' });
}));
app.get('/api/candidate/applications', requireAuth('candidate'), asyncRoute(async (req, res) => {
  const applications = await req.db.collection('applications').aggregate([
    { $match: { userId: req.user._id } }, { $sort: { createdAt: -1 } },
    { $lookup: { from: 'jobs', localField: 'jobId', foreignField: '_id', as: 'job' } }, { $unwind: { path: '$job', preserveNullAndEmptyArrays: true } }
  ]).toArray();
  res.json({ applications });
}));

function jobFromBody(body) {
  const job = {};
  for (const [field, max] of Object.entries({ title: 100, company: 100, location: 100, type: 30, workMode: 30, category: 40, salary: 100, description: 6000, requirements: 4000, logoUrl: 2000 })) job[field] = clean(body[field], max);
  if (!job.title || !job.company || !job.location || !job.description || !JOB_TYPES.includes(job.type) || !WORK_MODES.includes(job.workMode) || !CATEGORIES.includes(job.category)) throw Object.assign(new Error('Please complete all required job fields.'), { status: 400 });
  if (!validUrl(job.logoUrl)) throw Object.assign(new Error('Please provide a valid company logo URL.'), { status: 400 });
  return job;
}
app.get('/api/admin/overview', requireAuth('admin'), asyncRoute(async (req, res) => {
  const [activeJobs, totalApplications, candidates] = await Promise.all([
    req.db.collection('jobs').countDocuments({ status: 'open' }),
    req.db.collection('applications').countDocuments(),
    req.db.collection('users').countDocuments({ role: 'candidate' })
  ]);
  res.json({ activeJobs, totalApplications, candidates });
}));
app.get('/api/admin/jobs', requireAuth('admin'), asyncRoute(async (req, res) => {
  const jobs = await req.db.collection('jobs').find({ status: { $ne: 'archived' } }).sort({ createdAt: -1 }).toArray();
  res.json({ jobs });
}));
app.post('/api/admin/jobs', requireAuth('admin'), asyncRoute(async (req, res) => {
  const job = { ...jobFromBody(req.body), status: 'open', createdAt: new Date(), updatedAt: new Date() };
  const result = await req.db.collection('jobs').insertOne(job);
  res.status(201).json({ job: { ...job, _id: result.insertedId } });
}));
app.put('/api/admin/jobs/:jobId', requireAuth('admin'), asyncRoute(async (req, res) => {
  if (!isId(req.params.jobId)) return res.status(404).json({ error: 'This job could not be found.' });
  const job = { ...jobFromBody(req.body), updatedAt: new Date() };
  const result = await req.db.collection('jobs').updateOne({ _id: id(req.params.jobId), status: { $ne: 'archived' } }, { $set: job });
  if (!result.matchedCount) return res.status(404).json({ error: 'This job could not be found.' });
  res.json({ ok: true });
}));
app.patch('/api/admin/jobs/:jobId/status', requireAuth('admin'), asyncRoute(async (req, res) => {
  if (!isId(req.params.jobId) || !['open', 'closed', 'archived'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid job or status.' });
  const result = await req.db.collection('jobs').updateOne({ _id: id(req.params.jobId), status: { $ne: 'archived' } }, { $set: { status: req.body.status, updatedAt: new Date() } });
  if (!result.matchedCount) return res.status(404).json({ error: 'This job could not be found.' });
  res.json({ ok: true });
}));
app.get('/api/admin/applications', requireAuth('admin'), asyncRoute(async (req, res) => {
  const applications = await req.db.collection('applications').aggregate([
    { $sort: { createdAt: -1 } },
    { $lookup: { from: 'jobs', localField: 'jobId', foreignField: '_id', as: 'job' } }, { $unwind: { path: '$job', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'candidate' } }, { $unwind: { path: '$candidate', preserveNullAndEmptyArrays: true } },
    { $project: { status: 1, createdAt: 1, resumeUrl: 1, coverNote: 1, 'job.title': 1, 'job.company': 1, 'candidate.name': 1, 'candidate.email': 1, 'candidate.headline': 1, 'candidate.location': 1, 'candidate.bio': 1, 'candidate.portfolioUrl': 1, 'candidate.avatarUrl': 1 } }
  ]).toArray();
  res.json({ applications });
}));
app.patch('/api/admin/applications/:applicationId', requireAuth('admin'), asyncRoute(async (req, res) => {
  if (!isId(req.params.applicationId) || !APPLICATION_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Invalid application or status.' });
  const result = await req.db.collection('applications').updateOne({ _id: id(req.params.applicationId) }, { $set: { status: req.body.status } });
  if (!result.matchedCount) return res.status(404).json({ error: 'This application could not be found.' });
  res.json({ ok: true });
}));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((error, req, res, next) => {
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if (error instanceof SyntaxError && 'body' in error) return res.status(400).json({ error: 'Invalid request.' });
  console.error('Request failed:', error.name || 'Error');
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Something went wrong. Please try again.' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Goodwork is running at http://localhost:${port}`));
}
module.exports = app;
