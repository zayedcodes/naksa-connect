// STATE pattern (behavioral): each election lifecycle state decides which actions are legal.
// DRAFT -> OPEN -> CLOSED. There is no way back, so a closed election cannot be reopened.
const { InvalidTransitionError } = require('../errors');

class ElectionState {
  get name() { throw new Error('not implemented'); }
  canEditCandidates() { return false; }
  canVote() { return false; }
  start() { throw new InvalidTransitionError(this.name, 'start'); }
  end() { throw new InvalidTransitionError(this.name, 'end'); }
}

class ClosedState extends ElectionState {
  get name() { return 'CLOSED'; }
}

class OpenState extends ElectionState {
  get name() { return 'OPEN'; }
  canVote() { return true; }
  end() { return new ClosedState(); }
}

class DraftState extends ElectionState {
  get name() { return 'DRAFT'; }
  canEditCandidates() { return true; }
  start() { return new OpenState(); }
}

const STATES = { DRAFT: DraftState, OPEN: OpenState, CLOSED: ClosedState };

function stateFor(name) {
  const State = STATES[name];
  if (!State) throw new Error(`Unknown election state: ${name}`);
  return new State();
}

module.exports = { ElectionState, DraftState, OpenState, ClosedState, stateFor };
