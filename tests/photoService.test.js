const { PhotoService } = require('../src/services/photoService');
const { detectImageType } = require('../src/services/imageType');
const { ForbiddenError, ConflictError, ValidationError, NotFoundError } = require('../src/errors');

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
const cec = { id: 2, role: 'MEMBER' };

function setup(election = {}) {
  const repo = {
    getElection: jest.fn().mockResolvedValue({ id: 1, state: 'DRAFT', cecUserId: 2, ...election }),
    isCommissioner: jest.fn().mockResolvedValue(false),
    getCandidate: jest.fn().mockResolvedValue({ id: 7, electionId: 1 }),
    setCandidatePhoto: jest.fn(), addAudit: jest.fn(),
  };
  const storage = { save: jest.fn().mockResolvedValue('/api/uploads/abc.png') };
  return { repo, storage, service: new PhotoService({ repo, storage }) };
}

describe('detectImageType', () => {
  test('recognises png, jpg and webp by content', () => {
    expect([png, jpg, webp].map(detectImageType)).toEqual(['png', 'jpg', 'webp']);
  });
  test('rejects text, svg and tiny buffers even if renamed to .png', () => {
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImageType(Buffer.from('just text, not an image'))).toBeNull();
    expect(detectImageType(Buffer.alloc(3))).toBeNull();
  });
});

describe('PhotoService.setCandidatePhoto', () => {
  test('CEC uploads a photo: stored via (mock) storage, URL saved, audited', async () => {
    const { service, repo, storage } = setup();
    await expect(service.setCandidatePhoto(cec, 1, 7, { buffer: png })).resolves.toEqual({ photoUrl: '/api/uploads/abc.png' });
    expect(storage.save).toHaveBeenCalledWith(png, 'png');
    expect(repo.setCandidatePhoto).toHaveBeenCalledWith(7, '/api/uploads/abc.png');
    expect(repo.addAudit).toHaveBeenCalledWith({ actorId: 2, action: 'CANDIDATE_PHOTO_SET', electionId: 1 });
  });
  test('an appointed commissioner may upload', async () => {
    const { service, repo } = setup();
    repo.isCommissioner.mockResolvedValue(true);
    await expect(service.setCandidatePhoto({ id: 50, role: 'MEMBER' }, 1, 7, { buffer: jpg })).resolves.toBeDefined();
  });
  test('other members and admins are refused and nothing is stored', async () => {
    const { service, storage } = setup();
    await expect(service.setCandidatePhoto({ id: 99, role: 'MEMBER' }, 1, 7, { buffer: png })).rejects.toThrow(ForbiddenError);
    await expect(service.setCandidatePhoto({ id: 1, role: 'ADMIN' }, 1, 7, { buffer: png })).rejects.toThrow(ForbiddenError);
    expect(storage.save).not.toHaveBeenCalled();
  });
  test('photos are locked once voting has started', async () => {
    const { service } = setup({ state: 'OPEN' });
    await expect(service.setCandidatePhoto(cec, 1, 7, { buffer: png })).rejects.toThrow(ConflictError);
  });
  test('a fake image (text renamed .png) is rejected before storage', async () => {
    const { service, storage } = setup();
    await expect(service.setCandidatePhoto(cec, 1, 7, { buffer: Buffer.from('not an image at all!!') })).rejects.toThrow(ValidationError);
    expect(storage.save).not.toHaveBeenCalled();
  });
  test('missing file, candidate of another election, unknown election', async () => {
    const { service, repo } = setup();
    await expect(service.setCandidatePhoto(cec, 1, 7, undefined)).rejects.toThrow(ValidationError);
    repo.getCandidate.mockResolvedValue({ id: 7, electionId: 2 });
    await expect(service.setCandidatePhoto(cec, 1, 7, { buffer: png })).rejects.toThrow(NotFoundError);
    repo.getElection.mockResolvedValue(null);
    await expect(service.setCandidatePhoto(cec, 9, 7, { buffer: png })).rejects.toThrow(NotFoundError);
  });
});
