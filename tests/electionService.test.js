const { ElectionService } = require('../src/services/electionService');
const { ForbiddenError, ValidationError, ConflictError, InvalidTransitionError } = require('../src/errors');

const admin = { id: 1, role: 'ADMIN' };
const cec = { id: 2, role: 'MEMBER' };
const now = new Date('2026-01-01T10:00:00Z');

function setup(election = {}) {
  const repo = {
    findUserById: jest.fn().mockResolvedValue({ id: 2, role: 'MEMBER' }),
    createElection: jest.fn().mockResolvedValue({ id: 1 }),
    getElection: jest.fn().mockResolvedValue({ id: 1, state: 'DRAFT', cecUserId: 2, resultMode: 'DELAYED', ...election }),
    isCommissioner: jest.fn().mockResolvedValue(false),
    addCommissioner: jest.fn(), addCandidate: jest.fn().mockResolvedValue({ id: 3 }),
    listCandidates: jest.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
    setElectionState: jest.fn(), setResultMode: jest.fn(), addAudit: jest.fn(),
    countParticipants: jest.fn().mockResolvedValue(3), countBallots: jest.fn().mockResolvedValue(3),
    tally: jest.fn().mockResolvedValue([{ name: 'A', votes: 2 }, { name: 'B', votes: 1 }]),
  };
  return { repo, service: new ElectionService({ repo, events: { emit: jest.fn() }, clock: () => now }) };
}

describe('creating elections', () => {
  test('admin creates an election with an approved member as CEC and it is audited', async () => {
    const { service, repo } = setup();
    await service.createElection(admin, { name: 'NAKSA 2026', position: 'President', cecUserId: 2 });
    expect(repo.addAudit).toHaveBeenCalledWith({ actorId: 1, action: 'ELECTION_CREATED', electionId: 1 });
  });
  test('non-admins cannot create; CEC must be an approved member', async () => {
    const { service, repo } = setup();
    await expect(service.createElection(cec, { name: 'x', position: 'y', cecUserId: 2 })).rejects.toThrow(ForbiddenError);
    repo.findUserById.mockResolvedValue({ id: 2, role: 'APPLICANT' });
    await expect(service.createElection(admin, { name: 'x', position: 'y', cecUserId: 2 })).rejects.toThrow(ValidationError);
  });
});

describe('candidates and commissioners', () => {
  test('CEC may add candidates while DRAFT; strangers may not', async () => {
    const { service } = setup();
    await expect(service.addCandidate(cec, 1, { name: 'A' })).resolves.toBeDefined();
    await expect(service.addCandidate({ id: 99, role: 'MEMBER' }, 1, { name: 'A' })).rejects.toThrow(ForbiddenError);
  });
  test('an appointed commissioner may add candidates', async () => {
    const { service, repo } = setup();
    repo.isCommissioner.mockResolvedValue(true);
    await expect(service.addCandidate({ id: 50, role: 'MEMBER' }, 1, { name: 'A' })).resolves.toBeDefined();
  });
  test('candidates are locked once voting starts', async () => {
    const { service } = setup({ state: 'OPEN' });
    await expect(service.addCandidate(cec, 1, { name: 'A' })).rejects.toThrow(ConflictError);
  });
  test('only the CEC appoints commissioners', async () => {
    const { service } = setup();
    await expect(service.addCommissioner({ id: 99, role: 'MEMBER' }, 1, 7)).rejects.toThrow(ForbiddenError);
  });
});

describe('start and end', () => {
  test('CEC starts a draft election with >= 2 candidates', async () => {
    const { service, repo } = setup();
    await service.startElection(cec, 1);
    expect(repo.setElectionState).toHaveBeenCalledWith(1, 'OPEN', { openedAt: now });
  });
  test('cannot start with fewer than two candidates', async () => {
    const { service, repo } = setup();
    repo.listCandidates.mockResolvedValue([{ id: 1 }]);
    await expect(service.startElection(cec, 1)).rejects.toThrow(ConflictError);
  });
  test('ending requires explicit confirmation', async () => {
    const { service, repo } = setup({ state: 'OPEN' });
    await expect(service.endElection(cec, 1, {})).rejects.toThrow(ValidationError);
    expect(repo.setElectionState).not.toHaveBeenCalled();
  });
  test('ending closes, verifies the count, then finalizes', async () => {
    const { service, repo } = setup({ state: 'OPEN' });
    await service.endElection(cec, 1, { confirm: true });
    expect(repo.setElectionState).toHaveBeenNthCalledWith(1, 1, 'CLOSED', { closedAt: now });
    expect(repo.setElectionState).toHaveBeenNthCalledWith(2, 1, 'CLOSED', { finalizedAt: now });
  });
  test('a count mismatch prevents finalization', async () => {
    const { service, repo } = setup({ state: 'OPEN' });
    repo.countBallots.mockResolvedValue(2);
    await expect(service.endElection(cec, 1, { confirm: true })).rejects.toThrow('count verification failed');
    expect(repo.setElectionState).toHaveBeenCalledTimes(1); // closed, never finalized
  });
  test('a closed election cannot be ended again; admins are not the CEC', async () => {
    const { service } = setup({ state: 'CLOSED' });
    await expect(service.endElection(cec, 1, { confirm: true })).rejects.toThrow(InvalidTransitionError);
    await expect(service.endElection(admin, 1, { confirm: true })).rejects.toThrow(ForbiddenError);
  });
});

describe('results', () => {
  test('DELAYED results stay hidden during voting', async () => {
    const { service } = setup({ state: 'OPEN' });
    expect(await service.getResults(1, now)).toEqual({ visible: false, ranking: [] });
  });
  test('DELAYED results appear 5 minutes after finalization, ranked', async () => {
    const { service } = setup({ state: 'CLOSED', finalizedAt: now });
    const later = new Date(now.getTime() + 5 * 60 * 1000);
    const res = await service.getResults(1, later);
    expect(res.visible).toBe(true);
    expect(res.ranking.map((r) => r.rank)).toEqual([1, 2]);
  });
  test('LIVE results are shown as provisional during voting', async () => {
    const { service } = setup({ state: 'OPEN', resultMode: 'LIVE' });
    expect((await service.getResults(1, now)).provisional).toBe(true);
  });
});
