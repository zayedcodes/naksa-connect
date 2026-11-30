const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { EventBus } = require('./events/eventBus');
const { creatorFor } = require('./patterns/notificationFactory');
const { AuthService } = require('./services/authService');
const { MembershipService } = require('./services/membershipService');
const { ElectionService } = require('./services/electionService');
const { VoteService } = require('./services/voteService');
const { buildRoutes } = require('./routes/api');
const { AppError } = require('./errors');

// Dependencies (repo, mailer) are injected, so tests can pass fakes.
function createApp({ repo, mailer, config }) {
  const events = new EventBus();
  // Observer wiring: membership decisions trigger an email through the Factory Method creator.
  events.on('membership.decided', (p) => creatorFor('MEMBERSHIP_DECISION').notify(p, mailer));

  const services = {
    auth: new AuthService({
      repo, compare: bcrypt.compare, hash: (p) => bcrypt.hash(p, 10),
      jwtSecret: config.JWT_SECRET, setupToken: config.ADMIN_SETUP_TOKEN,
    }),
    membership: new MembershipService({ repo, events, hash: (p) => bcrypt.hash(p, 10) }),
    elections: new ElectionService({ repo, events }),
    votes: new VoteService({ repo }),
  };

  const app = express();
  app.use(express.json());
  // Serve the React build (client/dist) when it exists, otherwise the plain fallback page in /public.
  const dist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(fs.existsSync(dist) ? dist : path.join(__dirname, '..', 'public')));
  app.use('/api', buildRoutes({ repo, services }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message });
    console.error(err); // details stay in the server log, never in the response
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}
module.exports = { createApp };
