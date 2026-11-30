const express = require('express');
const { UnauthorizedError } = require('../errors');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function buildRoutes({ repo, services }) {
  const r = express.Router();
  const { auth, membership, elections, votes } = services;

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
