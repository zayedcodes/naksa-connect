# Submission guide - what to do, in order

See the chat message for the short version. Checklist of evidence to collect:

## Screenshots (name files so they are easy to place in the report)
| # | Screenshot | Where it goes in the report |
|---|---|---|
| 1 | `npm test` RED (failing tests) for your TDD feature | Testing |
| 2 | `npm test` GREEN + coverage table | Testing / coverage summary |
| 3 | Git log showing test commit before feat commit: `git log --oneline --graph` | TDD / Git |
| 4 | GitHub branches page (naming convention) | Git |
| 5 | PR #1 accepted (with green CI check + approval) | Git |
| 6 | PR #2 with review comments and your fix commit | Git |
| 7 | Merge conflict in terminal + conflict markers + resolved result | Git |
| 8 | Actions tab: one FAILED run and one PASSED run | New tool |
| 9 | App screens: login, apply form, admin approvals, member dashboard, election with candidate cards, vote confirm, duplicate-vote error, results table | Product |
| 10 | Mermaid diagrams rendered (class, state, ER) | Design |
| 11 | `npm run test:integration` output "INTEGRATION OK" | Testing |
| 12 | README on GitHub | Git |

Use fictional test data only - never real NID images or real members' details.
