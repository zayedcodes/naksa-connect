# Git workflow and evidence (do these for real - the marker checks your history)

## 0. One-time setup
```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
cd naksa-connect
git init -b main
git add .
git commit -m "chore: add NAKSA Connect starter project and documentation"
# create an EMPTY repo on github.com (no README), then:
git remote add origin https://github.com/<you>/naksa-connect.git
git push -u origin main
```
GitHub -> repo -> Settings -> Branches -> add a rule for `main`: "Require a pull request before merging".
(Optional but good evidence: also tick "Require status checks" -> `test` once CI has run once.)

## 1. Branch naming (use exactly these prefixes)
`feature/<name>`, `fix/<name>`, `docs/<name>`, `ci/<name>`

## 2. PR #1 - ACCEPTED (CI = your self-directed tool)
```bash
git checkout -b ci/github-actions
# .github/workflows/ci.yml already exists - edit it yourself (e.g. add a Node 18/20 matrix) so the work is yours
git add .github && git commit -m "ci: run unit tests on push and pull request"
git push -u origin ci/github-actions
```
Open a PR on GitHub, wait for the green check, get a REVIEWER to approve, then "Squash and merge" or "Merge".

## 3. PR #2 - REJECTED / REVISED (needs a genuine reviewer)
Ask a classmate (add them under Settings -> Collaborators) to review a real PR, e.g. your own TDD feature below.
They leave real comments / "Request changes"; you push a fix commit; they approve. Screenshot the whole thread.
Do NOT invent reviews or reviewers.

## 4. Your own TDD feature (this is YOUR contribution - the starter code was AI-generated)
Pick something small, e.g. event validation (title required, `startsAt` must be in the future) or a rule that a
commissioner cannot also be a candidate. Then, on `feature/event-validation`:
```bash
# RED: write tests/eventService.test.js first, run `npm test` -> it FAILS. Screenshot it.
git add tests && git commit -m "test: add failing tests for event validation"
# GREEN: write src/services/eventService.js until tests pass. Screenshot it.
git add src && git commit -m "feat: implement event validation"
# REFACTOR if useful
git commit -am "refactor: simplify event validation"
git push -u origin feature/event-validation
```
Commit order (test commit BEFORE implementation commit) is your TDD evidence.

## 5. Merge conflict (do it deliberately, document it truthfully)
Two branches change the same README line:
```bash
git checkout main && git pull
git checkout -b docs/readme-status-a
#   edit README.md: change the line "Built for *CSE 3206 ...*" to add your roll number; commit
git checkout main && git checkout -b docs/readme-status-b
#   edit THE SAME LINE differently (e.g. add your section); commit
git checkout main && git merge docs/readme-status-a          # fast-forward, fine
git merge docs/readme-status-b                               # CONFLICT
git status                                                   # SCREENSHOT this
#   open README.md, find <<<<<<< ======= >>>>>>>, keep/combine both changes, delete markers
git add README.md && git commit -m "merge: resolve README conflict between status branches"
npm test                                                     # confirm nothing broke; SCREENSHOT
```
In the report write: files conflicted, why (same line edited on two branches), how you compared (`git diff`),
what you kept, how you verified. State that you created the situation deliberately to practise.

## 6. Keep going
Every module should arrive via a branch + PR. Aim for ~15-25 meaningful commits. Never commit `.env`.
