const state = { user: null, dashboardTab: 'overview', jobs: [], applications: [], adminJobs: [], preview: false };
const main = document.getElementById('main');
const modal = document.getElementById('modal');
const modalContent = document.getElementById('modal-content');
const categories = [
  ['Design', 'ph-pen-nib'], ['Engineering', 'ph-code'], ['Marketing', 'ph-megaphone'],
  ['Product', 'ph-lightbulb'], ['Operations', 'ph-gear-six'], ['Customer Support', 'ph-chats-circle']
];
const types = ['Full-time', 'Part-time', 'Contract', 'Internship'];
const modes = ['On-site', 'Hybrid', 'Remote'];
const statuses = ['Submitted', 'Reviewing', 'Shortlisted', 'Rejected'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = name => `<i class="ph ph-${name}" aria-hidden="true"></i>`;
const safeUrl = value => { try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };
const options = (values, selected = '', first = '') => `${first ? `<option value="">${esc(first)}</option>` : ''}${values.map(value => `<option value="${esc(value)}" ${selected === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}`;
const niceDate = date => date ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date)) : 'Recently added';
const initial = value => (value || '?').trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

async function api(url, config = {}) {
  const response = await fetch(url, { ...config, headers: { ...(config.body ? { 'Content-Type': 'application/json' } : {}), ...config.headers }, body: config.body ? JSON.stringify(config.body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message; el.classList.add('visible');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('visible'), 3500);
}
function showError(form, message) {
  const error = form.querySelector('.form-error');
  if (error) { error.textContent = message; error.classList.add('visible'); }
  else toast(message);
}
function buttonBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  if (busy) { button.dataset.original = button.innerHTML; button.textContent = 'Please wait...'; }
  else if (button.dataset.original) button.innerHTML = button.dataset.original;
}
function brand() { return `<a class="brand" href="#/"><span class="brand-mark">${icon('squares-four')}</span><span>goodwork<span class="brand-period">.</span></span></a>`; }
function renderHeader() {
  const actions = state.user
    ? `<a href="#/${state.user.role === 'admin' ? 'admin' : 'dashboard'}">${esc(state.user.name.split(' ')[0])}'s dashboard</a><button class="button button-light button-small" data-action="logout">Log out</button>`
    : `<a href="#/login">Log in</a><a class="button button-small" href="#/register">Get started ${icon('arrow-up-right')}</a>`;
  document.getElementById('header-actions').innerHTML = actions;
  document.getElementById('mobile-actions').innerHTML = actions;
}
function renderFooter() {
  document.getElementById('footer').innerHTML = `<div class="container"><div class="footer-top"><div class="footer-brand">${brand()}<p>Good work starts with the right opportunity. Let's find yours.</p></div><div class="footer-links"><div><strong>Explore</strong><a href="#/jobs">Find jobs</a><a href="#/how-it-works">How it works</a></div><div><strong>Get started</strong><a href="#/register">Create an account</a><a href="#/login">Log in</a></div><div><strong>For employers</strong><a href="#/employers">Hiring with us</a><a href="#/login">Admin login</a></div></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} Goodwork. All rights reserved.</span><span>Made for better working days.</span></div></div>`;
}
function logo(job, index = 0) {
  const image = safeUrl(job.logoUrl);
  return `<span class="company-logo tone-${index % 6}">${image ? `<img src="${esc(image)}" alt="${esc(initial(job.company))}" onerror="this.parentNode.textContent=this.alt">` : esc(initial(job.company))}</span>`;
}
function avatar(user) {
  const image = safeUrl(user.avatarUrl);
  return `<span class="profile-avatar">${image ? `<img src="${esc(image)}" alt="${esc(initial(user.name))}" onerror="this.parentNode.textContent=this.alt">` : esc(initial(user.name))}</span>`;
}
function jobCard(job, index = 0) {
  const saved = state.user?.savedJobIds?.includes(String(job._id));
  return `<article class="job-card"><div class="job-card-top">${logo(job, index)}<button class="icon-button save-button ${saved ? 'saved' : ''}" aria-label="${saved ? 'Remove saved job' : 'Save job'}" title="${saved ? 'Remove saved job' : 'Save job'}" data-action="save" data-id="${esc(job._id)}">${icon('bookmark-simple')}</button></div><h3><a href="#/jobs/${encodeURIComponent(job._id)}">${esc(job.title)}</a></h3><div class="company-name">${esc(job.company)} ${job.sample ? ' · Example role' : ''}</div><div class="tags"><span class="tag tag-green">${esc(job.type)}</span><span class="tag">${esc(job.workMode)}</span><span class="tag">${esc(job.category)}</span></div><div class="job-card-footer"><span class="salary">${esc(job.salary || 'Salary not listed')}</span><span class="job-location">${icon('map-pin')} ${esc(job.location)}</span></div></article>`;
}
function empty(title, body, action = '') { return `<div class="empty-state">${icon('magnifying-glass')}<h3>${esc(title)}</h3><p>${esc(body)}</p>${action}</div>`; }
function previewNotice() { return `<div class="preview-label">These example roles are here to help you explore the portal. They are not accepting applications.</div>`; }
function jobSearch(q = '', location = '', hero = false) {
  if (hero) return `<form id="hero-search" class="hero-search"><label class="search-field"><span class="sr-only">Job title or keyword</span>${icon('magnifying-glass')}<input name="q" placeholder="Job title or keyword" value="${esc(q)}"></label><label class="search-field"><span class="sr-only">Location</span>${icon('map-pin')}<input name="location" placeholder="City or remote" value="${esc(location)}"></label><button class="button" type="submit">Search jobs ${icon('arrow-right')}</button></form>`;
  return `<form id="jobs-search" class="search-bar"><input name="q" aria-label="Job title or keyword" placeholder="Job title, company or keyword" value="${esc(q)}"><input name="location" aria-label="Location" placeholder="City or remote" value="${esc(location)}"><button class="button" type="submit">${icon('magnifying-glass')} Search jobs</button></form>`;
}
function homePage(data) {
  const jobs = data.jobs || [];
  return `<section class="hero"><div class="container hero-grid"><div class="hero-copy"><span class="eyebrow">${icon('sparkle')} A little closer to your next move</span><h1>Find work that <span>works for you.</span></h1><p>Good work is out there. Find your place with opportunities made for your life and ambitions.</p>${jobSearch('', '', true)}<div class="popular"><span>Popular searches:</span><a href="#/jobs?category=Design">Design</a><a href="#/jobs?category=Engineering">Engineering</a><a href="#/jobs?workMode=Remote">Remote</a></div></div><div class="hero-visual"><img class="hero-image" src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1100&q=85" alt="Colleagues sharing ideas around a table"><div class="hero-note"><span class="hero-note-icon">${icon('briefcase')}</span><div><strong>Make your next move</strong><span>Find a role that feels right.</span></div></div></div></div></section>
  <section class="section section-white"><div class="container"><div class="section-heading"><div><h2>Explore by category</h2><p>Find the kind of work you love to do.</p></div><a class="section-link" href="#/jobs">All categories ${icon('arrow-right')}</a></div><div class="category-grid">${categories.map(([name, className]) => `<a class="category" href="#/jobs?category=${encodeURIComponent(name)}"><span class="category-icon"><i class="ph ${className}" aria-hidden="true"></i></span><strong>${esc(name)}</strong><small>Explore jobs ${icon('arrow-right')}</small></a>`).join('')}</div></div></section>
  <section class="section" id="featured"><div class="container"><div class="section-heading"><div><span class="eyebrow">Opportunities worth exploring</span><h2>Good jobs, right this way.</h2><p>A few places to start your search.</p></div><a class="section-link" href="#/jobs">View all jobs ${icon('arrow-right')}</a></div>${data.preview ? previewNotice() : ''}${jobs.length ? `<div class="jobs-grid">${jobs.slice(0, 6).map(jobCard).join('')}</div>` : empty('No open roles just yet', 'Check back soon for new opportunities.') }<div class="center-action"><a class="button button-outline" href="#/jobs">Explore all jobs ${icon('arrow-right')}</a></div></div></section>
  <section class="section section-white" id="how-it-works"><div class="container feature-grid"><img class="feature-image" src="https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1100&q=80" alt="A bright, welcoming shared workspace" loading="lazy"><div class="feature-copy"><span class="eyebrow">A simpler way forward</span><h2>Less searching.<br>More finding your fit.</h2><p>Finding a job is personal. We make it a little easier to discover the opportunities that feel right for you.</p><div class="feature-list"><div class="feature-item"><span class="feature-icon">${icon('magnifying-glass')}</span><div><strong>Find your kind of work</strong><p>Explore roles by category, location, and work style.</p></div></div><div class="feature-item"><span class="feature-icon">${icon('bookmark-simple')}</span><div><strong>Keep the good ones close</strong><p>Save opportunities and come back to them later.</p></div></div><div class="feature-item"><span class="feature-icon">${icon('paper-plane-tilt')}</span><div><strong>Apply with confidence</strong><p>Share your résumé and track your applications in one place.</p></div></div></div><a class="button" href="#/register">Create your account ${icon('arrow-right')}</a></div></div></section>
  <section class="section" id="employers"><div class="container"><div class="cta"><div><h2>Great work starts with great people.</h2><p>Bring your next opportunity to the people looking for it.</p></div><a class="button" href="#/login">Employer log in ${icon('arrow-up-right')}</a></div></div></section>`;
}
function jobsPage(data, params) {
  const page = data.page || 1;
  const totalPages = Math.ceil(data.total / data.limit);
  const first = data.jobs.length ? (page - 1) * data.limit + 1 : 0;
  const last = first ? first + data.jobs.length - 1 : 0;
  const pageLink = number => {
    const next = new URLSearchParams(params);
    if (number === 1) next.delete('page'); else next.set('page', number);
    return `#/jobs?${next.toString()}`;
  };
  const pagination = totalPages > 1 ? `<nav class="pagination" aria-label="Job results pages">${page > 1 ? `<a class="button button-outline button-small" href="${esc(pageLink(page - 1))}">Previous</a>` : ''}<span>Page ${page} of ${totalPages}</span>${page < totalPages ? `<a class="button button-outline button-small" href="${esc(pageLink(page + 1))}">Next</a>` : ''}</nav>` : '';
  return `<section class="page-hero"><div class="container"><span class="eyebrow">Make your next move</span><h1>Find your kind of work.</h1><p>Explore opportunities and find a role that fits.</p>${jobSearch(params.get('q') || '', params.get('location') || '')}</div></section><section class="jobs-page"><div class="container jobs-layout"><aside class="filter-panel"><h2>Filter jobs</h2><form id="filter-form"><div class="filter-group"><label for="category">Category</label><select name="category" id="category">${options([...categories.map(c => c[0]), 'Other'], params.get('category'), 'All categories')}</select></div><div class="filter-group"><label for="type">Job type</label><select name="type" id="type">${options(types, params.get('type'), 'All job types')}</select></div><div class="filter-group"><label for="workMode">Workplace</label><select name="workMode" id="workMode">${options(modes, params.get('workMode'), 'All workplaces')}</select></div><button class="button button-outline" type="submit">Apply filters</button><button class="text-button" type="button" data-action="clear-filters">Clear filters</button></form></aside><div class="jobs-results"><div class="results-top"><strong>${data.total} ${data.total === 1 ? 'opportunity' : 'opportunities'}</strong><span>${data.total ? `Showing ${first}–${last} of ${data.total}` : 'No results'}</span></div>${data.preview ? previewNotice() : ''}${data.jobs.length ? `<div class="jobs-grid">${data.jobs.map(jobCard).join('')}</div>` : empty('No jobs found', 'Try another search or change your filters.', '<a class="button button-outline button-small" href="#/jobs">Clear search</a>')}${pagination}</div></div></section>`;
}
function detailPage(job, preview) {
  const saved = state.user?.savedJobIds?.includes(String(job._id));
  return `<div class="container detail-page"><a class="back-link" href="#/jobs">${icon('arrow-left')} Back to jobs</a>${preview ? previewNotice() : ''}<div class="detail-layout"><article class="panel detail-panel"><div class="detail-head">${logo(job)}<div><h1>${esc(job.title)}</h1><p>${esc(job.company)} · ${esc(job.location)}</p></div></div><div class="tags"><span class="tag tag-green">${esc(job.type)}</span><span class="tag">${esc(job.workMode)}</span><span class="tag">${esc(job.category)}</span></div><h2>About the opportunity</h2><div class="prose">${esc(job.description)}</div>${job.requirements ? `<h2>What you'll bring</h2><div class="prose">${esc(job.requirements)}</div>` : ''}</article><aside class="panel detail-sidebar"><h3>Job overview</h3><div class="detail-meta"><div>${icon('map-pin')}<span><strong>Location</strong>${esc(job.location)}</span></div><div>${icon('buildings')}<span><strong>Workplace</strong>${esc(job.workMode)}</span></div><div>${icon('clock')}<span><strong>Job type</strong>${esc(job.type)}</span></div><div>${icon('wallet')}<span><strong>Salary</strong>${esc(job.salary || 'Not listed')}</span></div><div>${icon('calendar-blank')}<span><strong>Posted</strong>${esc(niceDate(job.createdAt))}</span></div></div><button class="button" data-action="apply" data-id="${esc(job._id)}">Apply for this job ${icon('arrow-right')}</button><button class="button button-light" data-action="save" data-id="${esc(job._id)}">${icon('bookmark-simple')} ${saved ? 'Saved' : 'Save for later'}</button></aside></div></div>`;
}
function authPage(register) {
  return `<div class="auth-wrap"><div class="auth-form-side"><div class="auth-box"><span class="eyebrow">${register ? 'Your next chapter starts here' : 'Good to see you again'}</span><h1>${register ? 'Let’s get started.' : 'Welcome back.'}</h1><p>${register ? 'Create an account and find work that fits.' : 'Log in to pick up where you left off.'}</p><form id="${register ? 'register-form' : 'login-form'}"><div class="form-error" role="alert"></div>${register ? '<div class="field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" placeholder="Your full name" minlength="2" required></div>' : ''}${register ? '<div class="field"><label for="username">Username (optional)</label><input id="username" name="username" autocomplete="username" minlength="3" maxlength="30" pattern="[A-Za-z0-9_]{3,30}" placeholder="Choose a username"></div>' : ''}<div class="field"><label for="email">${register ? 'Email address' : 'Email or username'}</label><input id="email" name="${register ? 'email' : 'identifier'}" type="${register ? 'email' : 'text'}" autocomplete="${register ? 'email' : 'username'}" placeholder="${register ? 'you@example.com' : 'Your email or username'}" required></div><div class="field"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="${register ? 'At least 8 characters' : 'Enter your password'}" ${register ? 'minlength="8"' : ''} maxlength="72" required></div><button class="button button-large" type="submit">${register ? 'Create account' : 'Log in'} ${icon('arrow-right')}</button></form><div class="auth-switch">${register ? 'Already have an account? <a href="#/login">Log in</a>' : 'New to Goodwork? <a href="#/register">Create an account</a>'}</div></div></div><div class="auth-visual"><p>Good work can change more than just your workday.</p></div></div>`;
}
function dashboardNavigation(admin) {
  const tabs = admin ? [['overview', 'squares-four', 'Overview'], ['jobs', 'briefcase', 'Manage jobs'], ['applications', 'users-three', 'Applications']] : [['overview', 'squares-four', 'Overview'], ['applications', 'paper-plane-tilt', 'Applications'], ['saved', 'bookmark-simple', 'Saved jobs'], ['profile', 'user-circle', 'My profile']];
  return `<nav class="dashboard-nav" aria-label="Dashboard navigation">${tabs.map(([key, image, label]) => `<button type="button" class="${state.dashboardTab === key ? 'active' : ''}" data-action="dashboard-tab" data-tab="${key}">${icon(image)} ${label}</button>`).join('')}</nav>`;
}
function stat(label, number) { return `<div class="stat"><span>${esc(label)}</span><strong>${esc(number)}</strong></div>`; }
function applicationRow(app, admin = false) {
  const job = app.job || {};
  const person = app.candidate || {};
  return `<div class="list-row">${logo(job)}<div class="list-row-main"><strong>${esc(admin ? (person.name || 'Candidate') : (job.title || 'Job no longer available'))}</strong><p>${esc(admin ? `${job.title || 'Job'} at ${job.company || 'company'}` : `${job.company || ''} · Applied ${niceDate(app.createdAt)}`)}</p></div><span class="status ${esc(app.status.toLowerCase())}">${esc(app.status)}</span>${admin ? `<button class="text-button" data-action="view-application" data-id="${esc(app._id)}">Review ${icon('arrow-up-right')}</button>` : ''}</div>`;
}
function adminJobRow(job, index) {
  return `<div class="list-row">${logo(job, index)}<div class="list-row-main"><strong>${esc(job.title)}</strong><p>${esc(job.company)} · ${esc(job.location)}</p></div><span class="status ${esc(job.status)}">${esc(job.status === 'open' ? 'Open' : 'Closed')}</span><div class="row-actions"><button class="text-button" data-action="edit-job" data-id="${esc(job._id)}">Edit</button><button class="text-button" data-action="job-status" data-status="${job.status === 'open' ? 'closed' : 'open'}" data-id="${esc(job._id)}">${job.status === 'open' ? 'Close' : 'Reopen'}</button><button class="text-button" data-action="job-status" data-status="archived" data-id="${esc(job._id)}">Archive</button></div></div>`;
}
function profileForm() {
  const user = state.user;
  return `<div class="panel"><div class="panel-heading"><div><h2>Your profile</h2><p>Tell employers a little more about you.</p></div></div><form id="profile-form" class="profile-form"><div class="form-error" role="alert"></div><div class="form-grid"><div class="field"><label for="profile-name">Full name</label><input id="profile-name" name="name" value="${esc(user.name)}" required></div><div class="field"><label for="headline">Professional headline</label><input id="headline" name="headline" value="${esc(user.headline)}" placeholder="e.g. Product designer"></div><div class="field"><label for="profile-location">Location</label><input id="profile-location" name="location" value="${esc(user.location)}" placeholder="City, country"></div><div class="field"><label for="avatarUrl">Profile image URL</label><input id="avatarUrl" name="avatarUrl" type="url" value="${esc(user.avatarUrl)}" placeholder="https://..."></div><div class="field full-field"><label for="bio">About you</label><textarea id="bio" name="bio" placeholder="A little about your experience and what you're looking for">${esc(user.bio)}</textarea></div><div class="field"><label for="resumeUrl">Résumé URL</label><input id="resumeUrl" name="resumeUrl" type="url" value="${esc(user.resumeUrl)}" placeholder="https://..."><small>Link to a résumé that employers can view.</small></div><div class="field"><label for="portfolioUrl">Portfolio URL</label><input id="portfolioUrl" name="portfolioUrl" type="url" value="${esc(user.portfolioUrl)}" placeholder="https://..."></div></div><button class="button" type="submit">Save profile</button></form></div>`;
}
function dashboardPage(admin, data) {
  const apps = data.applications || [];
  let content = '';
  if (admin) {
    const jobs = data.jobs || [];
    if (state.dashboardTab === 'overview') content = `<div class="stat-grid">${stat('Open jobs', data.overview.activeJobs)}${stat('Applications', data.overview.totalApplications)}${stat('Candidates', data.overview.candidates)}</div><div class="panel"><div class="panel-heading"><div><h2>Recent applications</h2><p>People interested in your opportunities.</p></div><button class="text-button" data-action="dashboard-tab" data-tab="applications">View all ${icon('arrow-right')}</button></div>${apps.length ? apps.slice(0, 5).map(app => applicationRow(app, true)).join('') : empty('No applications yet', 'Applications will appear here as candidates apply.')}</div>`;
    if (state.dashboardTab === 'jobs') content = `<div class="panel"><div class="panel-heading"><div><h2>Manage jobs</h2><p>Create and manage your open opportunities.</p></div><button class="button button-small" data-action="new-job">${icon('plus')} Post a job</button></div>${jobs.length ? jobs.map(adminJobRow).join('') : empty('No jobs posted yet', 'Create your first job to start receiving applications.')}</div>`;
    if (state.dashboardTab === 'applications') content = `<div class="panel"><div class="panel-heading"><div><h2>Applications</h2><p>Review candidates and update their status.</p></div></div>${apps.length ? apps.map(app => applicationRow(app, true)).join('') : empty('No applications yet', 'Applications will appear here as candidates apply.')}</div>`;
  } else {
    const saved = data.saved || [];
    if (state.dashboardTab === 'overview') content = `<div class="stat-grid">${stat('Applications', apps.length)}${stat('Saved jobs', saved.length)}${stat('Shortlisted', apps.filter(app => app.status === 'Shortlisted').length)}</div><div class="panel"><div class="panel-heading"><div><h2>Recent applications</h2><p>Keep track of where you've applied.</p></div><button class="text-button" data-action="dashboard-tab" data-tab="applications">View all ${icon('arrow-right')}</button></div>${apps.length ? apps.slice(0, 5).map(app => applicationRow(app)).join('') : empty('Your next move starts here', 'You haven’t applied to any jobs yet.', '<a class="button button-small" href="#/jobs">Explore jobs</a>')}</div>`;
    if (state.dashboardTab === 'applications') content = `<div class="panel"><div class="panel-heading"><div><h2>Your applications</h2><p>All your applications, together in one place.</p></div></div>${apps.length ? apps.map(app => applicationRow(app)).join('') : empty('No applications yet', 'When you apply for a job, you can track it here.', '<a class="button button-small" href="#/jobs">Find jobs</a>')}</div>`;
    if (state.dashboardTab === 'saved') content = `<div class="panel-heading"><div><h2>Saved jobs</h2><p>Opportunities you want to come back to.</p></div></div>${saved.length ? `<div class="jobs-grid">${saved.map(jobCard).join('')}</div>` : empty('Nothing saved yet', 'Save a job and it will be waiting here for you.', '<a class="button button-small" href="#/jobs">Find jobs</a>')}`;
    if (state.dashboardTab === 'profile') content = profileForm();
  }
  return `<div class="container dashboard"><div class="dashboard-title"><div class="dashboard-welcome">${admin ? '' : avatar(state.user)}<div><span class="eyebrow">${admin ? 'Your workspace' : 'Your space'}</span><h1>${admin ? 'Admin dashboard' : `Hello, ${esc(state.user.name.split(' ')[0])}.`}</h1><p>${admin ? 'Everything you need to manage your opportunities.' : 'Here’s what’s happening with your job search.'}</p></div></div>${admin ? '<button class="button" data-action="new-job">' + icon('plus') + ' Post a job</button>' : '<a class="button button-outline" href="#/jobs">Explore jobs ' + icon('arrow-right') + '</a>'}</div><div class="dashboard-layout">${dashboardNavigation(admin)}<div class="dashboard-content">${content}</div></div></div>`;
}
function showModal(html) { modalContent.innerHTML = html; if (!modal.open) modal.showModal(); }
function jobForm(job = {}) {
  return `<div class="modal-inner"><div class="modal-head"><div><h2>${job._id ? 'Edit job' : 'Post a job'}</h2><p>Share the details candidates need to know.</p></div><button class="icon-button" data-action="close-modal" aria-label="Close">${icon('x')}</button></div><form id="job-form" data-id="${esc(job._id || '')}"><div class="modal-content-scroll"><div class="form-error" role="alert"></div><div class="form-grid"><div class="field"><label for="job-title">Job title *</label><input id="job-title" name="title" value="${esc(job.title || '')}" required></div><div class="field"><label for="company">Company *</label><input id="company" name="company" value="${esc(job.company || '')}" required></div><div class="field"><label for="job-location">Location *</label><input id="job-location" name="location" value="${esc(job.location || '')}" placeholder="City or Remote" required></div><div class="field"><label for="salary">Salary</label><input id="salary" name="salary" value="${esc(job.salary || '')}" placeholder="e.g. $80k - $100k"></div><div class="field"><label for="job-type">Job type *</label><select id="job-type" name="type" required>${options(types, job.type, 'Select type')}</select></div><div class="field"><label for="job-mode">Workplace *</label><select id="job-mode" name="workMode" required>${options(modes, job.workMode, 'Select workplace')}</select></div><div class="field"><label for="job-category">Category *</label><select id="job-category" name="category" required>${options([...categories.map(c => c[0]), 'Other'], job.category, 'Select category')}</select></div><div class="field"><label for="logoUrl">Company logo URL</label><input id="logoUrl" name="logoUrl" type="url" value="${esc(job.logoUrl || '')}" placeholder="https://..."></div><div class="field full-field"><label for="description">Job description *</label><textarea id="description" name="description" required>${esc(job.description || '')}</textarea></div><div class="field full-field"><label for="requirements">Requirements</label><textarea id="requirements" name="requirements" placeholder="Add each requirement on a new line">${esc(job.requirements || '')}</textarea></div></div></div><div class="modal-actions"><button class="button button-light" type="button" data-action="close-modal">Cancel</button><button class="button" type="submit">${job._id ? 'Save changes' : 'Publish job'}</button></div></form></div>`;
}
function applicationModal(app) {
  const person = app.candidate || {}; const job = app.job || {}; const link = safeUrl(app.resumeUrl); const portfolio = safeUrl(person.portfolioUrl);
  return `<div class="modal-inner"><div class="modal-head"><div><h2>${esc(person.name || 'Candidate')}</h2><p>${esc(job.title || 'Job')} at ${esc(job.company || 'company')}</p></div><button class="icon-button" data-action="close-modal" aria-label="Close">${icon('x')}</button></div><p><strong>Email:</strong> ${esc(person.email || 'Not provided')}</p>${person.headline ? `<p><strong>Headline:</strong> ${esc(person.headline)}</p>` : ''}${person.location ? `<p><strong>Location:</strong> ${esc(person.location)}</p>` : ''}${person.bio ? `<p><strong>About:</strong> ${esc(person.bio)}</p>` : ''}${portfolio ? `<p><a class="section-link" href="${esc(portfolio)}" target="_blank" rel="noopener noreferrer">View portfolio ${icon('arrow-up-right')}</a></p>` : ''}<p><strong>Applied:</strong> ${esc(niceDate(app.createdAt))}</p>${link ? `<p><a class="section-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">View résumé ${icon('arrow-up-right')}</a></p>` : ''}<h3>Cover note</h3><div class="prose">${esc(app.coverNote || 'No cover note provided.')}</div><form id="application-status-form" data-id="${esc(app._id)}"><div class="form-error" role="alert"></div><div class="field" style="margin-top:20px"><label for="application-status">Application status</label><select name="status" id="application-status">${options(statuses, app.status)}</select></div><div class="modal-actions"><button type="button" class="button button-light" data-action="close-modal">Close</button><button class="button" type="submit">Update status</button></div></form></div>`;
}
let lastDashboardKind = '';
let routeRenderId = 0;
async function renderRoute() {
  const renderId = ++routeRenderId;
  const renderHash = location.hash;
  const stale = () => renderId !== routeRenderId || location.hash !== renderHash;
  const [path = '/', query = ''] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(query);
  renderHeader(); renderFooter();
  document.getElementById('mobile-menu').hidden = true;
  document.querySelector('.mobile-menu-button').setAttribute('aria-expanded', 'false');
  if (modal.open) modal.close();
  main.innerHTML = '<div class="loading"><span class="spinner"></span> Just a moment...</div>';
  try {
    if (path === '/' || path === '/how-it-works' || path === '/employers') {
      const data = await api('/api/jobs?limit=6'); if (stale()) return; state.preview = data.preview;
      main.innerHTML = homePage(data);
      if (path !== '/') requestAnimationFrame(() => { if (!stale()) document.getElementById(path.slice(1))?.scrollIntoView(); });
      else window.scrollTo(0, 0);
    } else if (path === '/jobs') {
      const data = await api(`/api/jobs?${params.toString()}`); if (stale()) return; state.preview = data.preview;
      main.innerHTML = jobsPage(data, params); window.scrollTo(0, 0);
    } else if (path.startsWith('/jobs/')) {
      const data = await api(`/api/jobs/${encodeURIComponent(decodeURIComponent(path.slice(6)))}`); if (stale()) return; state.preview = data.preview;
      main.innerHTML = detailPage(data.job, data.preview); window.scrollTo(0, 0);
    } else if (path === '/login' || path === '/register') {
      main.innerHTML = authPage(path === '/register'); window.scrollTo(0, 0);
    } else if (path === '/dashboard' || path === '/admin') {
      const admin = path === '/admin';
      if (!state.user) { sessionStorage.setItem('goodwork-return', location.hash); location.hash = '#/login'; return; }
      if ((state.user.role === 'admin') !== admin) { location.hash = state.user.role === 'admin' ? '#/admin' : '#/dashboard'; return; }
      if (lastDashboardKind !== path) { state.dashboardTab = 'overview'; lastDashboardKind = path; }
      let data;
      if (admin) {
        const [overview, jobs, applications] = await Promise.all([api('/api/admin/overview'), api('/api/admin/jobs'), api('/api/admin/applications')]);
        if (stale()) return;
        state.adminJobs = jobs.jobs; state.applications = applications.applications;
        data = { overview, jobs: jobs.jobs, applications: applications.applications };
      } else {
        const [applications, saved] = await Promise.all([api('/api/candidate/applications'), api('/api/candidate/saved')]);
        if (stale()) return;
        state.applications = applications.applications; state.jobs = saved.jobs;
        data = { applications: applications.applications, saved: saved.jobs };
      }
      main.innerHTML = dashboardPage(admin, data);
    } else {
      main.innerHTML = `<div class="container section">${empty('Page not found', 'Let’s get you back on track.', '<a class="button button-small" href="#/">Go home</a>')}</div>`;
    }
  } catch (error) {
    if (stale()) return;
    main.innerHTML = `<div class="container section">${empty('We couldn’t load this page', error.message, '<a class="button button-small" href="#/">Go home</a>')}</div>`;
  }
}
function searchParamsFromForm(form) {
  const data = new FormData(form); const params = new URLSearchParams();
  for (const [key, value] of data.entries()) if (String(value).trim()) params.set(key, String(value).trim());
  return params;
}
function openApply(jobId) {
  showModal(`<div class="modal-inner"><div class="modal-head"><div><h2>Apply for this role</h2><p>Make sure your résumé link can be viewed by the hiring team.</p></div><button class="icon-button" data-action="close-modal" aria-label="Close">${icon('x')}</button></div><form id="apply-form" data-id="${esc(jobId)}"><div class="form-error" role="alert"></div><div class="field"><label for="apply-resume">Résumé URL *</label><input id="apply-resume" type="url" name="resumeUrl" value="${esc(state.user.resumeUrl || '')}" placeholder="https://..." required><small>Paste a link to your résumé. No file upload needed.</small></div><div class="field"><label for="coverNote">A note to the hiring team</label><textarea id="coverNote" name="coverNote" maxlength="2000" placeholder="Tell them why this role feels right for you."></textarea></div><div class="modal-actions"><button class="button button-light" type="button" data-action="close-modal">Cancel</button><button class="button" type="submit">Submit application ${icon('arrow-right')}</button></div></form></div>`);
}

document.addEventListener('click', async event => {
  if (event.target.closest('.skip-link')) { event.preventDefault(); main.focus(); return; }
  const element = event.target.closest('[data-action]');
  if (!element) return;
  const action = element.dataset.action;
  try {
    if (action === 'menu') {
      const menu = document.getElementById('mobile-menu'); menu.hidden = !menu.hidden;
      element.setAttribute('aria-expanded', String(!menu.hidden));
    }
    if (action === 'logout') { await api('/api/auth/logout', { method: 'POST' }); state.user = null; lastDashboardKind = ''; const alreadyHome = location.hash === '#/'; location.hash = '#/'; renderHeader(); toast('You have been logged out.'); if (alreadyHome) renderRoute(); }
    if (action === 'close-modal') modal.close();
    if (action === 'dashboard-tab') { state.dashboardTab = element.dataset.tab; await renderRoute(); }
    if (action === 'clear-filters') location.hash = '#/jobs';
    if (action === 'new-job') showModal(jobForm());
    if (action === 'edit-job') { const job = state.adminJobs.find(item => String(item._id) === element.dataset.id); if (job) showModal(jobForm(job)); }
    if (action === 'view-application') { const app = state.applications.find(item => String(item._id) === element.dataset.id); if (app) showModal(applicationModal(app)); }
    if (action === 'job-status') {
      if (element.dataset.status === 'archived' && !confirm('Archive this job? It will no longer appear in your job list. Existing applications will be kept.')) return;
      await api(`/api/admin/jobs/${encodeURIComponent(element.dataset.id)}/status`, { method: 'PATCH', body: { status: element.dataset.status } });
      toast('Job updated.'); await renderRoute();
    }
    if (action === 'save' || action === 'apply') {
      if (element.dataset.id.startsWith('sample-')) return toast('This is an example role and is not accepting applications.');
      if (!state.user) { sessionStorage.setItem('goodwork-return', location.hash); location.hash = '#/login'; return; }
      if (state.user.role !== 'candidate') return toast('Use a candidate account for this action.');
      if (action === 'apply') return openApply(element.dataset.id);
      const data = await api(`/api/jobs/${encodeURIComponent(element.dataset.id)}/save`, { method: 'POST' });
      const saved = new Set(state.user.savedJobIds || []); data.saved ? saved.add(element.dataset.id) : saved.delete(element.dataset.id); state.user.savedJobIds = [...saved];
      toast(data.saved ? 'Job saved for later.' : 'Job removed from saved jobs.'); await renderRoute();
    }
  } catch (error) { toast(error.message); }
});
document.addEventListener('submit', async event => {
  const form = event.target; const formId = form.id;
  if (!['hero-search', 'jobs-search', 'filter-form', 'login-form', 'register-form', 'profile-form', 'job-form', 'apply-form', 'application-status-form'].includes(formId)) return;
  event.preventDefault();
  const submit = form.querySelector('[type="submit"]'); buttonBusy(submit, true);
  try {
    if (formId === 'hero-search' || formId === 'jobs-search') {
      const params = searchParamsFromForm(form);
      if (formId === 'jobs-search') { const old = new URLSearchParams(location.hash.split('?')[1] || ''); for (const key of ['category', 'type', 'workMode']) if (old.get(key)) params.set(key, old.get(key)); }
      const hash = `#/jobs${params.toString() ? '?' + params.toString() : ''}`;
      if (location.hash === hash) renderRoute(); else location.hash = hash;
    }
    if (formId === 'filter-form') {
      const params = searchParamsFromForm(form); const old = new URLSearchParams(location.hash.split('?')[1] || '');
      for (const key of ['q', 'location']) if (old.get(key)) params.set(key, old.get(key));
      const hash = `#/jobs${params.toString() ? '?' + params.toString() : ''}`;
      if (location.hash === hash) renderRoute(); else location.hash = hash;
    }
    if (formId === 'login-form' || formId === 'register-form') {
      const data = await api(`/api/auth/${formId === 'login-form' ? 'login' : 'register'}`, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      state.user = data.user; renderHeader(); toast(formId === 'login-form' ? 'Welcome back.' : 'Your account is ready.');
      const returnTo = sessionStorage.getItem('goodwork-return'); sessionStorage.removeItem('goodwork-return');
      location.hash = state.user.role === 'admin' ? '#/admin' : returnTo && !returnTo.startsWith('#/admin') ? returnTo : '#/dashboard';
    }
    if (formId === 'profile-form') {
      const data = await api('/api/me', { method: 'PUT', body: Object.fromEntries(new FormData(form)) }); state.user = data.user; renderHeader(); toast('Your profile has been saved.'); await renderRoute();
    }
    if (formId === 'job-form') {
      const jobId = form.dataset.id;
      await api(jobId ? `/api/admin/jobs/${encodeURIComponent(jobId)}` : '/api/admin/jobs', { method: jobId ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(form)) });
      modal.close(); state.dashboardTab = 'jobs'; toast(jobId ? 'Job updated.' : 'Your job has been posted.'); await renderRoute();
    }
    if (formId === 'apply-form') {
      const data = await api(`/api/jobs/${encodeURIComponent(form.dataset.id)}/apply`, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      modal.close(); toast(data.message);
    }
    if (formId === 'application-status-form') {
      await api(`/api/admin/applications/${encodeURIComponent(form.dataset.id)}`, { method: 'PATCH', body: Object.fromEntries(new FormData(form)) });
      modal.close(); toast('Application status updated.'); await renderRoute();
    }
  } catch (error) { showError(form, error.message); }
  finally { buttonBusy(submit, false); }
});
window.addEventListener('hashchange', renderRoute);
(async function init() {
  try { const data = await api('/api/me'); state.user = data.user; } catch { state.user = null; }
  renderRoute();
})();
