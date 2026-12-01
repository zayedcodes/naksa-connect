const { stateFor } = require('../patterns/electionState');
const { detectImageType } = require('./imageType');
const { NotFoundError, ForbiddenError, ValidationError, ConflictError } = require('../errors');

class PhotoService {
  constructor({ repo, storage }) { this.repo = repo; this.storage = storage; }

  async setCandidatePhoto(actor, electionId, candidateId, file) {
    const election = await this.repo.getElection(electionId);
    if (!election) throw new NotFoundError('election not found');
    const official = actor.id === election.cecUserId || (await this.repo.isCommissioner(electionId, actor.id));
    if (!official) throw new ForbiddenError('only election officials can upload candidate photos');
    if (!stateFor(election.state).canEditCandidates()) throw new ConflictError('candidates are locked once voting starts');
    const candidate = await this.repo.getCandidate(candidateId);
    if (!candidate || candidate.electionId !== election.id) throw new NotFoundError('candidate not found in this election');
    if (!file || !file.buffer) throw new ValidationError('a photo file is required');
    const type = detectImageType(file.buffer);
    if (!type) throw new ValidationError('photo must be a PNG, JPG or WebP image');

    const photoUrl = await this.storage.save(file.buffer, type);
    await this.repo.setCandidatePhoto(candidateId, photoUrl);
    await this.repo.addAudit({ actorId: actor.id, action: 'CANDIDATE_PHOTO_SET', electionId });
    return { photoUrl };
  }
}
module.exports = { PhotoService };
