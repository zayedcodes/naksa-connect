# NAKSA Connect

Alumni membership, events and election management for the **Navy Anchorage Khulna Students' Association (NAKSA)**.
Built for *CSE 3206 - Software Engineering Sessional*, RUET.

## Features (8 modules)
1. Authentication & role-based access (Applicant, Member, Admin, CEC, Commissioner)
2. Membership applications and admin approval (with email notification)
3. Member profiles (stored with the application)
4. Association events
5. Election management (one position per election, CEC appointment)
6. Candidate management (locked once voting starts)
7. Voting - one ballot per member per election, secret ballot
8. Results & audit log - live or delayed (5 min) visibility, ranked results, audit trail

## Tech stack
Node.js + Express - MySQL - JWT + bcrypt - Nodemailer - React + Vite (client/) - Jest + Supertest - GitHub Actions.

## Candidate photos
The CEC can upload a PNG/JPG/WebP (max 2 MB) per candidate while the election is in DRAFT. The file type is verified from the file's bytes, files are stored under random names in `uploads/` (git-ignored) and served from `/api/uploads/`. Put your logo at `client/public/NAKSA_logo.png`.

## Design patterns
| Pattern | Category | Where |
|---|---|---|
| State | Behavioral | `src/patterns/electionState.js` - election lifecycle |
| Strategy | Behavioral | `src/patterns/resultVisibility.js` - live vs delayed results |
| Factory Method | Creational | `src/patterns/notificationFactory.js` - notification emails |
| Observer | Behavioral | `src/events/eventBus.js` - emails after membership decisions |

## Setup
```bash
git clone <your-repo-url> && cd naksa-connect
npm install
cp .env.example .env            # then edit the values
mysql -u root -p < db/schema.sql
npm run build                   # builds the React UI (client/dist)
npm start                       # http://localhost:3000
# UI development with hot reload: terminal 1 `npm start`, terminal 2 `npm --prefix client run dev` (http://localhost:5173)
```
Create the first admin once (token comes from `ADMIN_SETUP_TOKEN` in `.env`):
```bash
curl -X POST localhost:3000/api/auth/setup-admin -H "Content-Type: application/json" \
  -d '{"token":"<ADMIN_SETUP_TOKEN>","email":"admin@example.com","password":"a-strong-password"}'
```

## Testing
```bash
npm test                  # unit tests + coverage (mocks: no DB / SMTP needed) - also runs in CI
npm run test:integration  # full flow against a REAL empty MySQL DB (set DB_* env vars)
npm run test:e2e          # Selenium smoke test (needs Chrome + running app)
```

## Git workflow
`main` is stable. Work happens on `feature/*`, `fix/*`, `docs/*` branches and is merged through reviewed pull requests.
Commits follow `feat:`, `fix:`, `test:`, `docs:`, `ci:`. See `docs/GIT_WORKFLOW.md`.

## Security notes
Passwords are hashed with bcrypt. Ballots are stored separately from voter participation (no voter ID on a ballot);
the composite primary key on `voter_participation` blocks duplicate votes at database level. This is a student
project and has **not** been security-audited - do not use it for a real election without review.

## Known limitations
NID image upload, SMTP delivery-failure handling, tie-break rules and data-retention policy are not implemented
(see the concept document, section 20).
