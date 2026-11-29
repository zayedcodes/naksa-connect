const { stateFor } = require('../patterns/electionState');
const { NotFoundError, ForbiddenError, ValidationError, DuplicateVoteError } = require('../errors');

class VoteService {
  constructor({ repo }) { this.repo = repo; }

  async castVote(user, electionId, candidateId) {
    if (user.role !== 'MEMBER') throw new ForbiddenError('only approved members can vote');
    const election = await this.repo.getElection(electionId);
    if (!election) throw new NotFoundError('election not found');
    if (!stateFor(election.state).canVote()) throw new ValidationError('voting is not open for this election');
    const candidate = await this.repo.getCandidate(candidateId);
    if (!candidate || candidate.electionId !== election.id) throw new ValidationError('candidate does not belong to this election');

    // Friendly pre-check. The REAL guarantee is the UNIQUE key inside repo.recordVote.
    if (await this.repo.hasVoted(electionId, user.id)) throw new DuplicateVoteError();
    await this.repo.recordVote({ electionId, userId: user.id, candidateId });
    return { accepted: true };
  }
}
module.exports = { VoteService };
