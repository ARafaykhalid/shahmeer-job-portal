const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoClient } = require('mongodb');

const testUri = process.env.MONGODB_TEST_URI;
if (!testUri) throw new Error('Set MONGODB_TEST_URI to an isolated MongoDB instance before running the integration test.');
const databaseName = `gwtest_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
process.env.MONGODB_URI = testUri;
process.env.MONGODB_DB = databaseName;
process.env.JWT_SECRET = 'integration-test-secret-that-is-over-32-characters';
process.env.ADMIN_EMAIL = 'admin@example.test';
process.env.ADMIN_PASSWORD = 'correct-horse-test-password';
const app = require('../app');
const { seed } = require('../scripts/seed');
const { seedDemo } = require('../scripts/seed-demo');
const { seedLarge } = require('../scripts/seed-large');
const { closeDb } = require('../lib/db');

test('candidate and admin flows with a real MongoDB database', async () => {
  const client = new MongoClient(testUri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, { method = 'GET', body, cookie } = {}) {
    const response = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  try {
    await seed();
    await seed();
    const admin = await request('/api/auth/login', { method: 'POST', body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
    assert.equal(admin.status, 200); assert.equal(admin.data.user.role, 'admin'); assert.ok(admin.cookie);
    const candidate = await request('/api/auth/register', { method: 'POST', body: { name: 'Test Candidate', username: 'testcandidate', email: 'candidate@example.test', password: 'test-password-123' } });
    assert.equal(candidate.status, 201); assert.equal(candidate.data.user.role, 'candidate'); assert.ok(candidate.cookie); assert.equal(candidate.data.user.passwordHash, undefined);
    const usernameLogin = await request('/api/auth/login', { method: 'POST', body: { identifier: 'testcandidate', password: 'test-password-123' } });
    assert.equal(usernameLogin.status, 200); assert.equal(usernameLogin.data.user.username, 'testcandidate');
    const duplicateUsername = await request('/api/auth/register', { method: 'POST', body: { name: 'Another Candidate', username: 'testcandidate', email: 'another@example.test', password: 'test-password-123' } });
    assert.equal(duplicateUsername.status, 409);
    const duplicate = await request('/api/auth/register', { method: 'POST', body: { name: 'Test Candidate', email: 'candidate@example.test', password: 'test-password-123' } });
    assert.equal(duplicate.status, 409);
    const forbidden = await request('/api/admin/jobs', { cookie: candidate.cookie }); assert.equal(forbidden.status, 403);
    const unauthorized = await request('/api/admin/jobs'); assert.equal(unauthorized.status, 401);
    const badProfile = await request('/api/me', { method: 'PUT', cookie: candidate.cookie, body: { name: 'Test Candidate', avatarUrl: 'javascript:alert(1)' } }); assert.equal(badProfile.status, 400);
    const profile = await request('/api/me', { method: 'PUT', cookie: candidate.cookie, body: { name: 'Test Candidate', headline: 'Designer', avatarUrl: 'https://example.test/avatar.png', portfolioUrl: 'https://example.test/portfolio', resumeUrl: 'https://example.test/resume' } });
    assert.equal(profile.status, 200); assert.equal(profile.data.user.headline, 'Designer');
    const job = { title: 'Product Designer', company: 'Test Studio', location: 'Remote', type: 'Full-time', workMode: 'Remote', category: 'Design', salary: '$100k', description: 'Create useful products.', requirements: 'Design experience', logoUrl: 'https://example.test/logo.png' };
    const created = await request('/api/admin/jobs', { method: 'POST', cookie: admin.cookie, body: job }); assert.equal(created.status, 201); const jobId = created.data.job._id;
    const search = await request('/api/jobs?q=Designer&category=Design&workMode=Remote'); assert.equal(search.data.total, 1); assert.equal(search.data.jobs[0].title, job.title);
    const noRegexInjection = await request('/api/jobs?q=.*'); assert.equal(noRegexInjection.data.total, 0);
    const saved = await request(`/api/jobs/${jobId}/save`, { method: 'POST', cookie: candidate.cookie }); assert.equal(saved.data.saved, true);
    const savedList = await request('/api/candidate/saved', { cookie: candidate.cookie }); assert.equal(savedList.data.jobs.length, 1);
    const badResume = await request(`/api/jobs/${jobId}/apply`, { method: 'POST', cookie: candidate.cookie, body: { resumeUrl: 'javascript:bad' } }); assert.equal(badResume.status, 400);
    const application = await request(`/api/jobs/${jobId}/apply`, { method: 'POST', cookie: candidate.cookie, body: { resumeUrl: 'https://example.test/resume', coverNote: 'I would love to join.' } }); assert.equal(application.status, 201);
    const duplicateApplication = await request(`/api/jobs/${jobId}/apply`, { method: 'POST', cookie: candidate.cookie, body: { resumeUrl: 'https://example.test/resume' } }); assert.equal(duplicateApplication.status, 409);
    const applications = await request('/api/admin/applications', { cookie: admin.cookie }); assert.equal(applications.data.applications.length, 1); assert.equal(applications.data.applications[0].candidate.portfolioUrl, 'https://example.test/portfolio');
    const applicationId = applications.data.applications[0]._id;
    const update = await request(`/api/admin/applications/${applicationId}`, { method: 'PATCH', cookie: admin.cookie, body: { status: 'Shortlisted' } }); assert.equal(update.status, 200);
    const candidateApplications = await request('/api/candidate/applications', { cookie: candidate.cookie }); assert.equal(candidateApplications.data.applications[0].status, 'Shortlisted');
    const edit = await request(`/api/admin/jobs/${jobId}`, { method: 'PUT', cookie: admin.cookie, body: { ...job, title: 'Senior Product Designer' } }); assert.equal(edit.status, 200);
    const close = await request(`/api/admin/jobs/${jobId}/status`, { method: 'PATCH', cookie: admin.cookie, body: { status: 'closed' } }); assert.equal(close.status, 200);
    const closedJob = await request(`/api/jobs/${jobId}`); assert.equal(closedJob.status, 404);
    const reopen = await request(`/api/admin/jobs/${jobId}/status`, { method: 'PATCH', cookie: admin.cookie, body: { status: 'open' } }); assert.equal(reopen.status, 200);
    const archive = await request(`/api/admin/jobs/${jobId}/status`, { method: 'PATCH', cookie: admin.cookie, body: { status: 'archived' } }); assert.equal(archive.status, 200);
    const preserved = await request('/api/candidate/applications', { cookie: candidate.cookie }); assert.equal(preserved.data.applications.length, 1);
    process.env.DEMO_ADMIN_PASSWORD = 'demo-admin-password';
    process.env.DEMO_USER_PASSWORD = 'test123';
    await seedDemo(); await seedDemo();
    const demoAdmin = await request('/api/auth/login', { method: 'POST', body: { identifier: 'admin', password: process.env.DEMO_ADMIN_PASSWORD } });
    const demoUser = await request('/api/auth/login', { method: 'POST', body: { identifier: 'user', password: process.env.DEMO_USER_PASSWORD } });
    assert.equal(demoAdmin.status, 200); assert.equal(demoAdmin.data.user.role, 'admin');
    assert.equal(demoUser.status, 200); assert.equal(demoUser.data.user.role, 'candidate');
    const demoJobs = await request('/api/jobs'); assert.equal(demoJobs.data.total, 6); assert.ok(demoJobs.data.jobs.every(job => job.sample));

    const db = client.db(databaseName);
    const originalUser = await db.collection('users').findOne({ username: 'testcandidate' });
    assert.deepEqual(await seedLarge(), { jobs: 245, candidates: 120, applications: 360 });
    const exampleJobs = await db.collection('jobs').find({ seedKey: /^goodwork-bulk-v1-job-/ }).toArray();
    const exampleCandidates = await db.collection('users').find({ seedKey: /^goodwork-bulk-v1-candidate-/ }).toArray();
    const exampleApplications = await db.collection('applications').find({ seedKey: /^goodwork-bulk-v1-application-/ }).toArray();
    assert.equal(exampleJobs.length, 245); assert.equal(exampleCandidates.length, 120); assert.equal(exampleApplications.length, 360);
    const jobsById = new Map(exampleJobs.map(item => [String(item._id), item]));
    const candidatesById = new Map(exampleCandidates.map(item => [String(item._id), item]));
    assert.equal(new Set(exampleJobs.map(item => item.category)).size, 7);
    assert.ok(exampleJobs.every(item => item.sample && item.description.includes('fictional')));
    assert.ok(exampleCandidates.every(item => item.sample && item.role === 'candidate' && item.savedJobIds.length === 3 && item.savedJobIds.every(savedId => jobsById.get(savedId)?.status === 'open')));
    assert.ok(exampleApplications.every(item => candidatesById.has(String(item.userId)) && jobsById.has(String(item.jobId)) && item.createdAt >= jobsById.get(String(item.jobId)).createdAt));
    assert.deepEqual(new Set(exampleApplications.map(item => item.status)), new Set(['Submitted', 'Reviewing', 'Shortlisted', 'Rejected']));
    const firstPage = await request('/api/jobs?limit=25&page=1');
    const secondPage = await request('/api/jobs?limit=25&page=2');
    assert.equal(firstPage.data.jobs.length, 25); assert.equal(secondPage.data.jobs.length, 25);
    assert.equal(firstPage.data.total, 236); assert.equal(secondPage.data.total, 236);
    assert.equal(new Set([...firstPage.data.jobs, ...secondPage.data.jobs].map(item => item._id)).size, 50);
    const filteredPage = await request('/api/jobs?category=Engineering&limit=5&page=2');
    assert.equal(filteredPage.data.page, 2); assert.ok(filteredPage.data.jobs.every(item => item.category === 'Engineering'));
    await db.collection('jobs').updateOne({ _id: exampleJobs[0]._id }, { $set: { title: 'Edited example role' } });
    await db.collection('users').updateOne({ _id: exampleCandidates[0]._id }, { $set: { bio: 'Edited example profile' } });
    await db.collection('applications').updateOne({ _id: exampleApplications[0]._id }, { $set: { status: 'Reviewing' } });
    assert.deepEqual(await seedLarge(), { jobs: 0, candidates: 0, applications: 0 });
    assert.equal((await db.collection('jobs').findOne({ _id: exampleJobs[0]._id })).title, 'Edited example role');
    assert.equal((await db.collection('users').findOne({ _id: exampleCandidates[0]._id })).bio, 'Edited example profile');
    assert.equal((await db.collection('applications').findOne({ _id: exampleApplications[0]._id })).status, 'Reviewing');
    assert.deepEqual(await db.collection('users').findOne({ _id: originalUser._id }), originalUser);
    const disabledLogin = await request('/api/auth/login', { method: 'POST', body: { identifier: exampleCandidates[0].username, password: 'example-password' } });
    assert.equal(disabledLogin.status, 401);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (!/^gwtest_[a-f0-9]{24}$/.test(databaseName)) throw new Error('Refusing to remove a non-test database.');
    try { await client.db(databaseName).dropDatabase(); }
    finally { await client.close(); await closeDb(); }
  }
});
