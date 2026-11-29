# UML diagrams (Mermaid - GitHub renders these; export PNGs from https://mermaid.live for the report)

## Class diagram (matches the actual code)
```mermaid
classDiagram
  class ElectionState { <<abstract>> +name +canEditCandidates() +canVote() +start() +end() }
  class DraftState
  class OpenState
  class ClosedState
  ElectionState <|-- DraftState
  ElectionState <|-- OpenState
  ElectionState <|-- ClosedState
  DraftState ..> OpenState : start()
  OpenState ..> ClosedState : end()

  class ResultVisibilityStrategy { <<interface>> +evaluate(election, now) }
  class LiveResultsStrategy
  class DelayedResultsStrategy { -delayMs }
  ResultVisibilityStrategy <|.. LiveResultsStrategy
  ResultVisibilityStrategy <|.. DelayedResultsStrategy

  class NotificationCreator { <<abstract>> +createNotification() +notify(payload, mailer) }
  class MembershipDecisionCreator
  class ElectionResultCreator
  class Notification { <<abstract>> +toEmail() }
  class MembershipDecisionNotification
  class ElectionResultNotification
  NotificationCreator <|-- MembershipDecisionCreator
  NotificationCreator <|-- ElectionResultCreator
  Notification <|-- MembershipDecisionNotification
  Notification <|-- ElectionResultNotification
  MembershipDecisionCreator ..> MembershipDecisionNotification : creates
  ElectionResultCreator ..> ElectionResultNotification : creates

  class EventBus { +on(event, handler) +emit(event, payload) }
  class MembershipService { +submitApplication() +decide() }
  class ElectionService { +createElection() +addCandidate() +startElection() +endElection() +getResults() }
  class VoteService { +castVote() }
  class AuthService { +login() +setupFirstAdmin() }
  MembershipService --> EventBus : emits membership.decided
  EventBus --> NotificationCreator : subscriber
  ElectionService --> ElectionState : uses
  ElectionService --> ResultVisibilityStrategy : uses
  VoteService --> ElectionState : uses
```

## Election state diagram
```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> OPEN : CEC starts (>=2 candidates)
  OPEN --> CLOSED : CEC ends + confirms
  CLOSED --> [*] : finalize count, publish (immediately if LIVE, +5 min if DELAYED)
```

## ER diagram (secret ballot: ballots has NO user column)
```mermaid
erDiagram
  USERS ||--o| MEMBERSHIP_APPLICATIONS : submits
  USERS ||--o{ ELECTIONS : "is CEC of"
  ELECTIONS ||--o{ CANDIDATES : has
  ELECTIONS ||--o{ ELECTION_COMMISSIONERS : has
  ELECTIONS ||--o{ VOTER_PARTICIPATION : records
  USERS ||--o{ VOTER_PARTICIPATION : "voted (who only)"
  ELECTIONS ||--o{ BALLOTS : contains
  CANDIDATES ||--o{ BALLOTS : "chosen in (what only)"
  USERS ||--o{ EVENTS : creates
  USERS ||--o{ AUDIT_LOG : acts
```
