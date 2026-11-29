# Design decisions (use in the report - put them in YOUR words and be ready to defend them in the viva)

| Pattern | Problem it solves | Rejected alternative | Why rejected |
|---|---|---|---|
| **State** (Behavioral) | Which actions are legal depends on election status (no voting in DRAFT, no candidate edits once OPEN, no reopening CLOSED). | `if/else` on a status string in every service method. | Rules scatter across files and a new state means editing many methods; the State classes keep each state's rules in one place and make an illegal transition impossible by construction. |
| **Strategy** (Behavioral) | The CEC chooses live or delayed results; the "can members see this now?" rule varies. | A `resultMode === 'LIVE'` conditional inside `getResults`. | Adding a third policy would mean editing tested code; strategies are independently testable and swappable. |
| **Factory Method** (Creational) | Different events need different email types behind one interface. | Building email text with a big `switch` in the service (or `new` of concrete classes in services). | Services would depend on every concrete email class; the creator hides construction and new notification types are added without touching callers. |
| **Observer** (Behavioral, bonus) | Membership approval must trigger an email without MembershipService knowing about email. | Calling the mailer directly inside `decide()`. | Tight coupling; an SMTP failure could break approval. EventBus isolates failures (tested). |

Other decisions to mention: secret ballot via two tables; DB-level unique key for duplicate voting (frontend and the
`hasVoted` pre-check are only conveniences); Incremental process model (see concept doc section 10);
JWT + role re-check on every request; repository layer so services can be unit-tested with mocks.

## Honest limitations (put these in the report too)
- Ballot rows and participation rows are written in one transaction; with very few voters, insertion order could
  weaken anonymity. A production system would need stronger techniques.
- NID upload, retention policy, tie-break rule, SMTP failure retries are not implemented.
- The front end is plain HTML/JS (the concept document proposed React + Vite); migrating later is possible because the API is separate.
- Unit tests mock the repository; the SQL layer is checked by `npm run test:integration`, which is not run in CI.
