const { stateFor, DraftState, OpenState } = require('../src/patterns/electionState');
const { InvalidTransitionError } = require('../src/errors');

describe('Election State pattern', () => {
  test('a draft election can be edited but not voted in', () => {
    const s = stateFor('DRAFT');
    expect(s.canEditCandidates()).toBe(true);
    expect(s.canVote()).toBe(false);
  });
  test('DRAFT -> OPEN -> CLOSED is the only path', () => {
    const open = new DraftState().start();
    expect(open).toBeInstanceOf(OpenState);
    expect(open.canVote()).toBe(true);
    expect(open.canEditCandidates()).toBe(false);
    expect(open.end().name).toBe('CLOSED');
  });
  test('a draft election cannot be ended', () => {
    expect(() => stateFor('DRAFT').end()).toThrow(InvalidTransitionError);
  });
  test('a closed election can never be restarted or ended again', () => {
    const closed = stateFor('CLOSED');
    expect(closed.canVote()).toBe(false);
    expect(() => closed.start()).toThrow(InvalidTransitionError);
    expect(() => closed.end()).toThrow(InvalidTransitionError);
  });
  test('unknown state names are rejected', () => {
    expect(() => stateFor('BOGUS')).toThrow('Unknown election state');
  });
});
