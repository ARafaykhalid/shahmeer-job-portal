# Goodwork

A simple, single-application job portal using HTML, CSS, vanilla JavaScript, Express, and MongoDB. Vercel serves the static files from `public/` and runs the Express app as one function.

## Features

- Search jobs by keyword, location, category, job type, and workplace.
- Candidate registration and email or username login, profiles, saved jobs, résumé links, and application tracking.
- An admin dashboard for posting, editing, closing, reopening, and archiving jobs, and reviewing applications.
- Image and résumé fields accept URLs. No file upload service is required.
- A small set of clearly marked example roles is displayed when MongoDB is not configured. These are previews, not real vacancies.

## Local setup

1. Install Node.js 24 and run `npm install`.
2. Copy `.env.example` to `.env`. Set `MONGODB_URI` to your MongoDB connection string, `MONGODB_DB` to your preferred database name, and `JWT_SECRET` to a random secret of at least 32 characters. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to the credentials for your initial admin account.
3. Make sure your MongoDB deployment allows connections from your development environment. Run `npm run seed` once to create the admin. The command will not change an existing account.
4. Run `npm start` and open `http://localhost:3000`. Register a candidate account or log in as the admin and post your first job.

Passwords are hashed, sessions use HTTP-only cookies, and the server checks the user's role on protected routes. Keep your `.env` file and credentials private.

## Example data

To add example jobs and demo accounts to the configured database, set `DEMO_ADMIN_PASSWORD` and `DEMO_USER_PASSWORD`, then run `npm run seed:demo`. The accounts use the usernames `admin` and `user`; their email addresses are placeholders. Running the seed again preserves existing data and does not change existing passwords. Use strong, private passwords before making the application public.

For a larger dataset, run `npm run seed:large`. This adds 245 fictional jobs (including some closed roles), 120 fictional candidate profiles with saved jobs, and 360 example applications. Listings are marked as examples, and profile links use placeholder addresses. The fictional candidates have no retained passwords and cannot be used to sign in; existing accounts are not changed. The command adds only missing examples, so it can be run again without duplicating or resetting records.

If your MongoDB SRV connection needs custom DNS, set `MONGODB_DNS_SERVERS` to a comma-separated list of DNS server IP addresses.

## Deploy to Vercel

1. Push the project to a Git repository and import that repository in Vercel. Leave the root directory at the repository root. `vercel.json` selects the Express preset, `app.js` exports the server, and `public/` contains the website. Keep the build and output directory settings at their defaults.
2. In the Vercel project's Environment Variables settings, add `MONGODB_URI`, `MONGODB_DB`, and `JWT_SECRET` from your local configuration for each environment you will deploy (Production and/or Preview). Add `MONGODB_DNS_SERVERS` only if the deployment needs a custom DNS resolver. The local `.env` is excluded from both Git and Vercel CLI uploads; do not commit it.
3. Ensure your MongoDB deployment accepts connections from Vercel. For MongoDB Atlas, review the project's network access list and [Atlas's Vercel integration guidance](https://www.mongodb.com/docs/atlas/reference/partner-integrations/vercel/). Use database credentials with the appropriate permissions and protect the connection string.
4. Deploy and open the site. Check `/api/jobs` on the deployed domain: a successful database-backed response has `preview: false`. The app reads the same users and jobs when it uses the existing database; there is no need to seed it again. To initialize a new database instead, run `npm run seed` locally with that database's connection settings. `ADMIN_EMAIL` and `ADMIN_PASSWORD` are only needed for that local seed command, not in Vercel.

Vercel serves the static files from `public/` and runs the API as one Express function. Client-side pages use hash URLs, so no catch-all rewrite is necessary. The first deployment has not been performed by the local setup steps above.

This is a small starter application. For a public production launch, add features such as rate limiting backed by a shared store, email verification, password recovery, and any policies or monitoring your deployment needs.

The illustrative photographs are served from Unsplash. Company logos and candidate images can be supplied using public image URLs.

## Verification

Run `npm run check` for syntax checks. To run the integration test against a local or dedicated test MongoDB deployment, set `MONGODB_TEST_URI` and run `npm run test:integration`. The test creates and removes its own uniquely named test database.
