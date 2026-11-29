const { MembershipService } = require('../src/services/membershipService');
const { ValidationError, ForbiddenError, ConflictError, NotFoundError } = require('../src/errors');

const valid = {
  fullName: 'Test Alumnus', dob: '2002-05-01', studentId: 'S-100', phone: '01700000000', email: 'test@example.com',
  currentAddress: 'Rajshahi', permanentAddress: 'Khulna', sscBatch: 'SSC20', password: 'longenough1',
};

function setup() {
  const repo = {
    findUserByEmail: jest.fn().mockResolvedValue(null),
    createApplication: jest.fn().mockResolvedValue({ applicationId: 1 }),
    getApplication: jest.fn().mockResolvedValue({ id: 1, status: 'PENDING', email: 'test@example.com', fullName: 'Test Alumnus' }),
    decideApplication: jest.fn().mockResolvedValue(),
  };
  const events = { emit: jest.fn().mockResolvedValue() };
  const hash = jest.fn().mockResolvedValue('HASHED');
  return { repo, events, hash, service: new MembershipService({ repo, events, hash }) };
}

describe('MembershipService.submitApplication', () => {
  test('stores a PENDING application and never stores the plain password', async () => {
    const { service, repo } = setup();
    await service.submitApplication(valid);
    const saved = repo.createApplication.mock.calls[0][0];
    expect(saved.status).toBe('PENDING');
    expect(saved.passwordHash).toBe('HASHED');
    expect(saved.password).toBeUndefined();
  });
  test.each(['fullName', 'email', 'studentId', 'permanentAddress'])('rejects a missing %s', async (field) => {
    const { service } = setup();
    await expect(service.submitApplication({ ...valid, [field]: '' })).rejects.toThrow(ValidationError);
  });
  test('requires at least one of SSC or HSC batch', async () => {
    const { service } = setup();
    await expect(service.submitApplication({ ...valid, sscBatch: undefined })).rejects.toThrow('sscBatch or hscBatch');
  });
  test('accepts an HSC-only alumnus', async () => {
    const { service } = setup();
    await expect(service.submitApplication({ ...valid, sscBatch: undefined, hscBatch: 'HSC22' })).resolves.toBeDefined();
  });
  test('rejects a short password and a duplicate email', async () => {
    const { service, repo } = setup();
    await expect(service.submitApplication({ ...valid, password: 'short' })).rejects.toThrow(ValidationError);
    repo.findUserByEmail.mockResolvedValue({ id: 9 });
    await expect(service.submitApplication(valid)).rejects.toThrow(ConflictError);
  });
});

describe('MembershipService.decide', () => {
  const admin = { id: 1, role: 'ADMIN' };
  test('approval updates the DB and requests a notification (no real email sent)', async () => {
    const { service, repo, events } = setup();
    await service.decide(admin, 1, 'APPROVED');
    expect(repo.decideApplication).toHaveBeenCalledWith(1, 'APPROVED', 1);
    expect(events.emit).toHaveBeenCalledWith('membership.decided', { email: 'test@example.com', name: 'Test Alumnus', decision: 'APPROVED' });
  });
  test('non-admins are refused and nothing changes', async () => {
    const { service, repo } = setup();
    await expect(service.decide({ id: 2, role: 'MEMBER' }, 1, 'APPROVED')).rejects.toThrow(ForbiddenError);
    expect(repo.decideApplication).not.toHaveBeenCalled();
  });
  test('an already-decided application cannot be decided again', async () => {
    const { service, repo } = setup();
    repo.getApplication.mockResolvedValue({ id: 1, status: 'APPROVED' });
    await expect(service.decide(admin, 1, 'REJECTED')).rejects.toThrow(ConflictError);
  });
  test('invalid decision and unknown application', async () => {
    const { service, repo } = setup();
    await expect(service.decide(admin, 1, 'MAYBE')).rejects.toThrow(ValidationError);
    repo.getApplication.mockResolvedValue(null);
    await expect(service.decide(admin, 99, 'APPROVED')).rejects.toThrow(NotFoundError);
  });
});
