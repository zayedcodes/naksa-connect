const express = require('express');
const multer = require('multer');
const { UnauthorizedError, ValidationError } = require('../errors');
const { PhotoService } = require('../services/photoService');
const { createLocalStorage } = require('../storage');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function buildRoutes({ repo, services }) {
  const r = express.Router();
  const { auth, membership, elections, votes } = services;

  // Candidate photos: memory upload capped at 2 MB; the real type is verified in PhotoService.
  const storage = createLocalStorage();
  const photos = new PhotoService({ repo, storage });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
  const photoUpload = (req, res, next) => upload.single('photo')(req, res, (err) => {
    if (!err) return next();
    next(new ValidationError(err.code === 'LIMIT_FILE_SIZE' ? 'photo must be 2 MB or smaller' : 'invalid upload'));
  });
  r.use('/uploads', express.static(storage.dir, { setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff') }));

  // Re-reads the user on every request so role changes (e.g. approval) apply immediately.
  const authenticate = wrap(async (req, res, next) => {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedError();
    const user = await repo.findUserById(auth.authenticateToken(header.slice(7)));
    if (!user) throw new UnauthorizedError();
    req.user = user;
    next();
  });

  // ---- auth & membership ----
  r.post('/auth/setup-admin', wrap(async (req, res) => res.status(201).json(await auth.setupFirstAdmin(req.body))));
  r.post('/auth/register', wrap(async (req, res) => res.status(201).json(await membership.submitApplication(req.body))));
  r.post('/auth/login', wrap(async (req, res) => res.json(await auth.login(req.body.email, req.body.password))));
  r.get('/me', authenticate, (req, res) => res.json({ id: req.user.id, email: req.user.email, role: req.user.role }));

  r.get('/applications', authenticate, wrap(async (req, res) => {
    if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Admins only' });
    res.json(await repo.listApplications(req.query.status));
  }));
  r.patch('/applications/:id', authenticate, wrap(async (req, res) =>
    res.json(await membership.decide(req.user, Number(req.params.id), req.body.decision))));

  r.get('/members', authenticate, wrap(async (req, res) => {
    if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Admins only' });
    res.json(await repo.listMembers());
  }));

  // ---- events ----
  r.get('/events', authenticate, wrap(async (req, res) => res.json(await repo.listEvents())));
  r.post('/events', authenticate, wrap(async (req, res) => {
    if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Admins only' });
    if (!req.body.title || !req.body.startsAt) return res.status(400).json({ error: 'title and startsAt are required' });
    res.status(201).json(await repo.createEvent({ ...req.body, createdBy: req.user.id }));
  }));

  // ---- elections ----
  r.get('/elections', authenticate, wrap(async (req, res) => res.json(await repo.listElections())));
  r.post('/elections', authenticate, wrap(async (req, res) => res.status(201).json(await elections.createElection(req.user, req.body))));
  r.get('/elections/:id/candidates', authenticate, wrap(async (req, res) => res.json(await repo.listCandidates(Number(req.params.id)))));
  r.post('/elections/:id/candidates', authenticate, wrap(async (req, res) =>
    res.status(201).json(await elections.addCandidate(req.user, Number(req.params.id), req.body))));
  r.post('/elections/:id/candidates/:cid/photo', authenticate, photoUpload, wrap(async (req, res) =>
    res.status(201).json(await photos.setCandidatePhoto(req.user, Number(req.params.id), Number(req.params.cid), req.file))));
  r.post('/elections/:id/commissioners', authenticate, wrap(async (req, res) => {
    await elections.addCommissioner(req.user, Number(req.params.id), req.body.userId);
    res.status(201).json({ ok: true });
  }));
  r.patch('/elections/:id/result-mode', authenticate, wrap(async (req, res) => {
    await elections.setResultMode(req.user, Number(req.params.id), req.body.resultMode);
    res.json({ ok: true });
  }));
  r.post('/elections/:id/start', authenticate, wrap(async (req, res) => {
    await elections.startElection(req.user, Number(req.params.id));
    res.json({ state: 'OPEN' });
  }));
  r.post('/elections/:id/end', authenticate, wrap(async (req, res) => {
    await elections.endElection(req.user, Number(req.params.id), req.body);
    res.json({ state: 'CLOSED' });
  }));
  r.post('/elections/:id/vote', authenticate, wrap(async (req, res) =>
    res.status(201).json(await votes.castVote(req.user, Number(req.params.id), Number(req.body.candidateId)))));
  r.get('/elections/:id/results', authenticate, wrap(async (req, res) => res.json(await elections.getResults(Number(req.params.id)))));

  return r;
}
module.exports = { buildRoutes };
