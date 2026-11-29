const { VoteService } = require('../src/services/voteService');
const { DuplicateVoteError, ForbiddenError, ValidationError } = require('../src/errors');

const member = { id: 5, role: 'MEMBER' };
function setup(overrides = {}) {
  const repo = {
    getElection: jest.fn().mockResolvedValue({ id: 1, state: 'OPEN' }),
    getCandidate: jest.fn().mockResolvedValue({ id: 10, electionId: 1 }),
    hasVoted: jest.fn().mockResolvedValue(false),
    recordVote: jest.fn().mockResolvedValue(),
    ...overrides,
  };
  return { repo, service: new VoteService({ repo }) };
}

describe('VoteService.castVote', () => {
  test('accepts a valid ballot from an approved member', async () => {
    const { service, repo } = setup();
    await expect(service.castVote(member, 1, 10)).resolves.toEqual({ accepted: true });
    expect(repo.recordVote).toHaveBeenCalledWith({ electionId: 1, userId: 5, candidateId: 10 });
  });
  test('rejects a second ballot from the same member', async () => {
    const { service, repo } = setup({ hasVoted: jest.fn().mockResolvedValue(true) });
    await expect(service.castVote(member, 1, 10)).rejects.toThrow(DuplicateVoteError);
    expect(repo.recordVote).not.toHaveBeenCalled();
  });
  test('still rejects when two requests race past the pre-check (DB unique key fires)', async () => {
    const { service } = setup({ recordVote: jest.fn().mockRejectedValue(new DuplicateVoteError()) });
    await expect(service.castVote(member, 1, 10)).rejects.toThrow(DuplicateVoteError);
  });
  test.each(['DRAFT', 'CLOSED'])('rejects ballots when the election is %s', async (state) => {
    const { service } = setup({ getElection: jest.fn().mockResolvedValue({ id: 1, state }) });
    await expect(service.castVote(member, 1, 10)).rejects.toThrow(ValidationError);
  });
  test('rejects applicants and admins', async () => {
    const { service } = setup();
    await expect(service.castVote({ id: 6, role: 'APPLICANT' }, 1, 10)).rejects.toThrow(ForbiddenError);
    await expect(service.castVote({ id: 7, role: 'ADMIN' }, 1, 10)).rejects.toThrow(ForbiddenError);
  });
  test('rejects a candidate from another election', async () => {
    const { service } = setup({ getCandidate: jest.fn().mockResolvedValue({ id: 10, electionId: 2 }) });
    await expect(service.castVote(member, 1, 10)).rejects.toThrow('does not belong');
  });
});
