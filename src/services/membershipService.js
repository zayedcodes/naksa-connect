const { ValidationError, ForbiddenError, NotFoundError, ConflictError } = require('../errors');

const REQUIRED = ['fullName', 'dob', 'studentId', 'phone', 'email', 'currentAddress', 'permanentAddress'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateApplication(data) {
  for (const field of REQUIRED) {
    if (!data[field] || String(data[field]).trim() === '') throw new ValidationError(`${field} is required`);
  }
  if (!EMAIL_RE.test(data.email)) throw new ValidationError('email is not valid');
  if (!data.password || data.password.length < 8) throw new ValidationError('password must be at least 8 characters');
  // SSC and HSC are stored separately; an alumnus may have either one or both.
  if (!data.sscBatch && !data.hscBatch) throw new ValidationError('at least one of sscBatch or hscBatch is required');
}

class MembershipService {
  constructor({ repo, events, hash }) {
    this.repo = repo;
    this.events = events;
    this.hash = hash; // injected so tests do not need real bcrypt
  }

  async submitApplication(data) {
    validateApplication(data);
    if (await this.repo.findUserByEmail(data.email)) throw new ConflictError('an account with this email already exists');
    const { password, ...profile } = data;
    const passwordHash = await this.hash(password);
    return this.repo.createApplication({ ...profile, passwordHash, status: 'PENDING' });
  }

  async decide(actor, applicationId, decision) {
    if (!actor || actor.role !== 'ADMIN') throw new ForbiddenError('only administrators can review applications');
    if (!['APPROVED', 'REJECTED'].includes(decision)) throw new ValidationError('decision must be APPROVED or REJECTED');
    const application = await this.repo.getApplication(applicationId);
    if (!application) throw new NotFoundError('application not found');
    if (application.status !== 'PENDING') throw new ConflictError('application has already been decided');

    await this.repo.decideApplication(applicationId, decision, actor.id);
    await this.events.emit('membership.decided', {
      email: application.email, name: application.fullName, decision,
    });
    return { id: applicationId, status: decision };
  }
}
module.exports = { MembershipService, validateApplication };
