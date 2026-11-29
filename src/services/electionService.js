const { stateFor } = require('../patterns/electionState');
const { strategyFor } = require('../patterns/resultVisibility');
const { rankCandidates } = require('./ranking');
const { ValidationError, ForbiddenError, NotFoundError, ConflictError } = require('../errors');

class ElectionService {
  constructor({ repo, events, clock = () => new Date() }) {
    this.repo = repo;
    this.events = events;
    this.clock = clock;
  }

  async _get(id) {
    const election = await this.repo.getElection(id);
    if (!election) throw new NotFoundError('election not found');
    return election;
  }

  _requireCec(actor, election) {
    if (actor.id !== election.cecUserId) throw new ForbiddenError('only the Chief Election Commissioner can do this');
  }

  async _requireOfficial(actor, election) {
    if (actor.id === election.cecUserId) return;
    if (await this.repo.isCommissioner(election.id, actor.id)) return;
    throw new ForbiddenError('only election officials can do this');
  }

  // One election = one position. Only administrators create elections and appoint the CEC.
  async createElection(actor, { name, position, description, cecUserId, resultMode = 'DELAYED' }) {
    if (actor.role !== 'ADMIN') throw new ForbiddenError('only administrators can create elections');
    if (!name || !position) throw new ValidationError('name and position are required');
    if (!['LIVE', 'DELAYED'].includes(resultMode)) throw new ValidationError('resultMode must be LIVE or DELAYED');
    const cec = await this.repo.findUserById(cecUserId);
    if (!cec || cec.role !== 'MEMBER') throw new ValidationError('the CEC must be an approved member');
    const election = await this.repo.createElection({ name, position, description, cecUserId, resultMode, createdBy: actor.id });
    await this.repo.addAudit({ actorId: actor.id, action: 'ELECTION_CREATED', electionId: election.id });
    return election;
  }

  async addCommissioner(actor, electionId, userId) {
    const election = await this._get(electionId);
    this._requireCec(actor, election);
    const user = await this.repo.findUserById(userId);
    if (!user || user.role !== 'MEMBER') throw new ValidationError('commissioner must be an approved member');
    await this.repo.addCommissioner(electionId, userId);
    await this.repo.addAudit({ actorId: actor.id, action: 'COMMISSIONER_ADDED', electionId });
  }

  async addCandidate(actor, electionId, candidate) {
    const election = await this._get(electionId);
    await this._requireOfficial(actor, election);
    if (!stateFor(election.state).canEditCandidates()) throw new ConflictError('candidates are locked once voting starts');
    if (!candidate.name) throw new ValidationError('candidate name is required');
    const created = await this.repo.addCandidate(electionId, candidate);
    await this.repo.addAudit({ actorId: actor.id, action: 'CANDIDATE_ADDED', electionId });
    return created;
  }

  async setResultMode(actor, electionId, mode) {
    const election = await this._get(electionId);
    this._requireCec(actor, election);
    if (!stateFor(election.state).canEditCandidates()) throw new ConflictError('result mode is locked once voting starts');
    if (!['LIVE', 'DELAYED'].includes(mode)) throw new ValidationError('resultMode must be LIVE or DELAYED');
    await this.repo.setResultMode(electionId, mode);
  }

  async startElection(actor, electionId) {
    const election = await this._get(electionId);
    this._requireCec(actor, election);
    const next = stateFor(election.state).start(); // throws InvalidTransitionError if not DRAFT
    if ((await this.repo.listCandidates(electionId)).length < 2) throw new ConflictError('add at least two candidates before starting');
    await this.repo.setElectionState(electionId, next.name, { openedAt: this.clock() });
    await this.repo.addAudit({ actorId: actor.id, action: 'ELECTION_STARTED', electionId });
  }

  // Ending is sensitive: explicit confirmation, then close -> verify count -> finalize.
  async endElection(actor, electionId, { confirm } = {}) {
    const election = await this._get(electionId);
    this._requireCec(actor, election);
    if (confirm !== true) throw new ValidationError('explicit confirmation is required to end an election');
    const next = stateFor(election.state).end(); // throws InvalidTransitionError if not OPEN
    await this.repo.setElectionState(electionId, next.name, { closedAt: this.clock() });
    await this.repo.addAudit({ actorId: actor.id, action: 'ELECTION_ENDED', electionId });

    const [participants, ballots] = await Promise.all([
      this.repo.countParticipants(electionId), this.repo.countBallots(electionId),
    ]);
    if (participants !== ballots) throw new ConflictError('count verification failed; result not finalized');
    await this.repo.setElectionState(electionId, 'CLOSED', { finalizedAt: this.clock() });
    await this.repo.addAudit({ actorId: actor.id, action: 'RESULT_FINALIZED', electionId });
  }

  async getResults(electionId, now = this.clock()) {
    const election = await this._get(electionId);
    const strategy = strategyFor(election.resultMode);
    const visibility = strategy.evaluate(election, now);
    if (!visibility.visible) return { visible: false, ranking: [] };
    const ranking = rankCandidates(await this.repo.tally(electionId));
    return { visible: true, provisional: visibility.provisional, ranking };
  }
}
module.exports = { ElectionService };
