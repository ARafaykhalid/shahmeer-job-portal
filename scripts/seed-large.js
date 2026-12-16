require('dotenv').config();
const bcrypt = require('bcryptjs');
const { createHash, randomBytes } = require('node:crypto');
const { ObjectId } = require('mongodb');
const { getDb, closeDb } = require('../lib/db');

// These names, companies, roles, and applications are fictional demo data.
const companies = [
  ['Northstar Grove', 'climate technology'], ['Juniper Harbor', 'health and wellness'],
  ['Paper Lantern Labs', 'education technology'], ['Mosaic Finch', 'creative tools'],
  ['Blue Willow Works', 'financial planning'], ['Fieldstone Digital', 'small business software'],
  ['Cedar & Current', 'sustainable commerce'], ['Brightpath Workshop', 'learning products'],
  ['Amberline Studio', 'digital storytelling'], ['Cloudberry Collective', 'community platforms'],
  ['Open Meadow', 'food systems'], ['Tandem Nest', 'collaboration software'],
  ['Maple Bridge', 'accessible services'], ['Harborlight Works', 'renewable energy'],
  ['Kindred Atlas', 'travel planning'], ['Silver Fern Labs', 'health research tools'],
  ['Moonrise Market', 'independent retail'], ['Wildflower Systems', 'business operations'],
  ['Oak & Orbit', 'workplace technology'], ['Pebbleway', 'personal finance'],
  ['Goodridge Studio', 'publishing tools'], ['Evergreen Circuit', 'clean transportation'],
  ['Daybreak Compass', 'career development'], ['Little Beacon', 'family services'],
  ['Hearthside Labs', 'home technology'], ['Copper Kite', 'marketing tools'],
  ['Riverbend Network', 'local communities'], ['Sunroom Works', 'creative collaboration']
];
const cities = ['New York, NY', 'Austin, TX', 'Chicago, IL', 'Seattle, WA', 'Denver, CO', 'Boston, MA', 'Portland, OR', 'Atlanta, GA', 'San Diego, CA', 'Philadelphia, PA', 'Minneapolis, MN', 'Raleigh, NC'];
const roles = [
  { category: 'Design', salary: 85000, skills: 'product design, prototyping, and clear visual communication', titles: [
    ['Product Designer', 'turn customer needs into intuitive product experiences'],
    ['UX Researcher', 'plan research and turn observations into useful insights'],
    ['Visual Designer', 'create a consistent visual language across digital touchpoints'],
    ['Content Designer', 'make complex workflows easier to understand through clear language'],
    ['Design Systems Designer', 'build reusable patterns that make products more consistent'],
    ['Interaction Designer', 'shape accessible, responsive interactions from concept to release'],
    ['Brand Designer', 'bring a distinctive visual identity to campaigns and product experiences']
  ] },
  { category: 'Engineering', salary: 100000, skills: 'software development, code review, and collaborative problem solving', titles: [
    ['Frontend Engineer', 'build accessible, fast interfaces for customers'],
    ['Backend Engineer', 'develop reliable services and thoughtful APIs'],
    ['Full Stack Developer', 'deliver features across the application from idea to launch'],
    ['Mobile Engineer', 'create dependable mobile experiences for people on the go'],
    ['Data Engineer', 'make trustworthy data available to teams across the business'],
    ['Quality Engineer', 'improve release confidence through practical testing and automation'],
    ['Platform Engineer', 'help product teams build and operate services reliably']
  ] },
  { category: 'Marketing', salary: 70000, skills: 'campaign planning, writing, and measuring results', titles: [
    ['Content Marketing Manager', 'develop useful stories and resources for our audience'],
    ['Growth Marketing Specialist', 'test and improve acquisition campaigns across channels'],
    ['Brand Strategist', 'turn customer insights into a clear and memorable brand story'],
    ['Community Manager', 'create welcoming spaces and programs for our community'],
    ['Email Marketing Specialist', 'build thoughtful lifecycle campaigns and experiments'],
    ['Social Media Manager', 'share engaging stories and connect with customers online'],
    ['Marketing Analyst', 'translate campaign data into practical recommendations']
  ] },
  { category: 'Product', salary: 95000, skills: 'product discovery, prioritization, and cross-functional communication', titles: [
    ['Product Manager', 'guide a product area from discovery through delivery'],
    ['Associate Product Manager', 'help a team learn from customers and ship improvements'],
    ['Product Analyst', 'use evidence to identify opportunities and measure outcomes'],
    ['Technical Product Manager', 'align technical and customer needs in a clear roadmap'],
    ['Product Operations Specialist', 'improve the tools and routines that help product teams work'],
    ['Discovery Lead', 'help teams explore customer problems before choosing solutions'],
    ['Product Owner', 'turn priorities into clear, actionable work with the delivery team']
  ] },
  { category: 'Operations', salary: 68000, skills: 'organization, process improvement, and working across teams', titles: [
    ['People Operations Specialist', 'create a welcoming and well-supported employee experience'],
    ['Operations Manager', 'improve day-to-day processes as the organization grows'],
    ['Program Coordinator', 'keep projects organized and partners informed'],
    ['Recruiting Coordinator', 'make each step of the hiring process thoughtful and efficient'],
    ['Business Operations Analyst', 'find practical ways to improve how teams work'],
    ['Workplace Experience Manager', 'help create an inclusive and productive workplace'],
    ['Finance Operations Associate', 'support accurate reporting and reliable financial processes']
  ] },
  { category: 'Customer Support', salary: 58000, skills: 'customer communication, troubleshooting, and careful follow-through', titles: [
    ['Customer Support Specialist', 'help customers solve problems with patience and clarity'],
    ['Customer Success Manager', 'help customers reach their goals and get value from the product'],
    ['Technical Support Specialist', 'investigate product issues and explain solutions clearly'],
    ['Customer Onboarding Specialist', 'guide new customers through a confident start'],
    ['Support Operations Analyst', 'improve the tools and workflows behind great support'],
    ['Customer Education Specialist', 'create practical resources that help customers learn'],
    ['Community Support Associate', 'answer questions and keep community conversations welcoming']
  ] },
  { category: 'Other', salary: 65000, skills: 'communication, curiosity, and taking ownership of projects', titles: [
    ['Partnerships Coordinator', 'build productive relationships with external partners'],
    ['Research Associate', 'gather and synthesize information for important decisions'],
    ['Accessibility Specialist', 'help teams make services easier for everyone to use'],
    ['Sustainability Analyst', 'turn environmental data into achievable improvements'],
    ['Learning and Development Specialist', 'create useful learning experiences for growing teams'],
    ['Communications Coordinator', 'keep internal and external audiences informed'],
    ['Project Specialist', 'move shared projects forward with clarity and care']
  ] }
];
const firstNames = ['Avery', 'Jordan', 'Taylor', 'Morgan', 'Riley', 'Sam', 'Casey', 'Quinn', 'Alex', 'Jamie', 'Cameron', 'Robin', 'Drew', 'Hayden', 'Parker', 'Reese', 'Rowan', 'Skyler', 'Emerson', 'Dakota'];
const lastNames = ['Rivera', 'Chen', 'Patel', 'Brooks', 'Morgan', 'Diaz', 'Khan', 'Kim', 'Reed', 'Singh', 'Hayes', 'Ali', 'Wright', 'Nguyen', 'Turner', 'Shah', 'Campbell'];
const statuses = ['Submitted', 'Reviewing', 'Shortlisted', 'Rejected'];
const prefix = 'goodwork-bulk-v1';
const day = 24 * 60 * 60 * 1000;
const seedId = key => new ObjectId(createHash('sha256').update(`${prefix}:${key}`).digest('hex').slice(0, 24));
const seedKey = key => `${prefix}-${key}`;
const dateBefore = (now, days) => new Date(now.getTime() - days * day);

function makeJobs(now) {
  const jobs = [];
  for (const [categoryIndex, group] of roles.entries()) {
    for (const [roleIndex, [baseTitle, focus]] of group.titles.entries()) {
      for (let variant = 0; variant < 5; variant++) {
        const index = jobs.length;
        const key = `job-${String(index + 1).padStart(3, '0')}`;
        const [company, sector] = companies[(categoryIndex * 13 + roleIndex * 7 + variant * 11) % companies.length];
        const workMode = ['On-site', 'Hybrid', 'Remote'][(index * 7 + categoryIndex) % 3];
        const typeNumber = (index * 7 + categoryIndex) % 20;
        const type = typeNumber < 13 ? 'Full-time' : typeNumber < 16 ? 'Contract' : typeNumber < 18 ? 'Part-time' : 'Internship';
        const title = type === 'Internship' ? `${baseTitle} Intern` : baseTitle;
        const salaryBase = group.salary + (roleIndex % 4) * 5000 + variant * 2000;
        const salary = type === 'Internship' ? '$22 - $30 / hour' : type === 'Part-time' ? '$30 - $45 / hour' : `$${Math.round(salaryBase / 1000)}k - $${Math.round((salaryBase + 25000) / 1000)}k / year`;
        const createdAt = dateBefore(now, 6 + (index * 11) % 65);
        jobs.push({
          _id: seedId(key), seedKey: seedKey(key), title, company,
          location: workMode === 'Remote' ? 'Remote' : cities[(index * 5 + categoryIndex) % cities.length],
          type, workMode, category: group.category, salary,
          description: `Example role: this is a fictional listing for exploring Goodwork.\n\n${company} is a fictional team working on ${sector}. As a ${title}, you will ${focus}.\n\nYou'll collaborate with teammates, share what you learn, and help make the experience better for customers.`,
          requirements: `Experience or coursework in ${group.skills}\nA thoughtful, collaborative approach to your work\nCuriosity and a willingness to learn`,
          logoUrl: '', status: index % 17 === 0 ? 'closed' : 'open', sample: true,
          createdAt, updatedAt: createdAt
        });
      }
    }
  }
  return jobs;
}

function makeCandidates(now, jobs, passwordHash) {
  return Array.from({ length: 120 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0');
    const key = `candidate-${number}`;
    const group = roles[index % roles.length];
    const matchingJobs = jobs.filter(job => job.category === group.category && job.status === 'open');
    const savedJobIds = [0, 1, 2].map(slot => String(matchingJobs[(index * 7 + slot * 11) % matchingJobs.length]._id));
    const headline = group.titles[Math.floor(index / roles.length) % group.titles.length][0];
    return {
      _id: seedId(key), seedKey: seedKey(key), username: `sample_candidate_${number}`,
      name: `${firstNames[index % firstNames.length]} ${lastNames[(index * 7) % lastNames.length]}`,
      email: `sample.candidate.${number}@goodwork.test`, passwordHash, role: 'candidate', sample: true,
      headline, location: cities[(index * 5) % cities.length],
      bio: `Example candidate profile. Interested in ${group.skills} and making useful things with a collaborative team.`,
      resumeUrl: `https://example.test/resumes/${number}`, portfolioUrl: `https://example.test/portfolios/${number}`,
      avatarUrl: '', savedJobIds, createdAt: dateBefore(now, 110 + index % 80)
    };
  });
}

function makeApplications(candidates, jobs) {
  return candidates.flatMap((candidate, index) => {
    const matchingJobs = jobs.filter(job => job.category === roles[index % roles.length].category);
    return [0, 1, 2].map(slot => {
      const job = matchingJobs[(Math.floor(index / roles.length) * 7 + slot * 11) % matchingJobs.length];
      const key = `application-${String(index + 1).padStart(3, '0')}-${slot + 1}`;
      return {
        _id: seedId(key), seedKey: seedKey(key), sample: true,
        userId: candidate._id, jobId: job._id, resumeUrl: candidate.resumeUrl,
        coverNote: `Example application: I'm interested in the ${job.title} role at ${job.company} and the chance to contribute to the team.`,
        status: statuses[(index + slot) % statuses.length],
        createdAt: new Date(job.createdAt.getTime() + (1 + (index + slot) % 4) * day)
      };
    });
  });
}

async function checkForConflicts(db, jobs, candidates) {
  const expectedJobs = new Map(jobs.map(job => [String(job._id), job]));
  const existingJobs = await db.collection('jobs').find({ _id: { $in: jobs.map(job => job._id) } }, { projection: { seedKey: 1 } }).toArray();
  if (existingJobs.some(job => job.seedKey !== expectedJobs.get(String(job._id)).seedKey)) {
    throw new Error('A job conflicts with a reserved example ID. No data was changed.');
  }
  const expectedUsers = new Map(candidates.map(candidate => [String(candidate._id), candidate]));
  const existingUsers = await db.collection('users').find({ $or: [
    { _id: { $in: candidates.map(candidate => candidate._id) } },
    { username: { $in: candidates.map(candidate => candidate.username) } },
    { email: { $in: candidates.map(candidate => candidate.email) } }
  ] }, { projection: { username: 1, email: 1, seedKey: 1 } }).toArray();
  if (existingUsers.some(user => {
    const expected = expectedUsers.get(String(user._id));
    return !expected || user.seedKey !== expected.seedKey ||
      candidates.some(candidate => String(candidate._id) !== String(user._id) && (candidate.username === user.username || candidate.email === user.email));
  })) {
    throw new Error('An existing account conflicts with a reserved example account. No data was changed.');
  }
}

async function insertMissing(collection, documents, filterFor = document => ({ _id: document._id })) {
  const result = await collection.bulkWrite(documents.map(document => ({
    updateOne: { filter: filterFor(document), update: { $setOnInsert: document }, upsert: true }
  })));
  return result.upsertedCount;
}

async function seedLarge() {
  const db = await getDb();
  const now = new Date();
  // No password is retained for these fictional profiles, so they cannot be used to log in.
  const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
  const jobs = makeJobs(now);
  const candidates = makeCandidates(now, jobs, passwordHash);
  const applications = makeApplications(candidates, jobs);
  await checkForConflicts(db, jobs, candidates);
  const added = {};
  added.jobs = await insertMissing(db.collection('jobs'), jobs);
  added.candidates = await insertMissing(db.collection('users'), candidates);
  added.applications = await insertMissing(db.collection('applications'), applications, application => ({ userId: application.userId, jobId: application.jobId }));
  console.log(`Added ${added.jobs} example jobs, ${added.candidates} fictional candidates, and ${added.applications} example applications.`);
  return added;
}

if (require.main === module) {
  seedLarge().then(() => closeDb()).catch(async error => {
    console.error(error.message);
    await closeDb();
    process.exitCode = 1;
  });
}
module.exports = { seedLarge };
