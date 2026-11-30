const request = require('supertest');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');

// The whole HTTP layer is tested with a mocked repository and a mocked mailer (no MySQL, no SMTP).
function build(repoOverrides = {}) {
  const repo = { findUserByEmail: jest.fn(), findUserById: jest.fn(), countAdmins: jest.fn(), createAdmin: jest.fn(), ...repoOverrides };
  const mailer = { send: jest.fn() };
  const app = createApp({ repo, mailer, config: { JWT_SECRET: 's3cret', ADMIN_SETUP_TOKEN: 'setup-token' } });
  return { app, repo, mailer };
}

describe('HTTP API', () => {
  test('protected routes return 401 without a token', async () => {
    const { app } = build();
    await request(app).get('/api/elections').expect(401);
  });
  test('login succeeds with the right password and the token works', async () => {
    const passwordHash = await bcrypt.hash('password123', 4);
    const user = { id: 1, email: 'a@x.com', passwordHash, role: 'MEMBER' };
    const { app } = build({ findUserByEmail: jest.fn().mockResolvedValue(user), findUserById: jest.fn().mockResolvedValue(user) });
    const login = await request(app).post('/api/auth/login').send({ email: 'a@x.com', password: 'password123' }).expect(200);
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    expect(me.body).toEqual({ id: 1, email: 'a@x.com', role: 'MEMBER' });
  });
  test('login fails with the same message for a wrong password or unknown email', async () => {
    const passwordHash = await bcrypt.hash('password123', 4);
    const { app, repo } = build({ findUserByEmail: jest.fn().mockResolvedValue({ id: 1, passwordHash, role: 'MEMBER' }) });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'a@x.com', password: 'nope' }).expect(401);
    repo.findUserByEmail.mockResolvedValue(null);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'z@x.com', password: 'nope' }).expect(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });
  test('admin setup needs the correct one-time token and only works once', async () => {
    const { app, repo } = build({ countAdmins: jest.fn().mockResolvedValue(0), createAdmin: jest.fn().mockResolvedValue({ id: 1 }) });
    await request(app).post('/api/auth/setup-admin').send({ token: 'wrong', email: 'a@x.com', password: 'password123' }).expect(403);
    await request(app).post('/api/auth/setup-admin').send({ token: 'setup-token', email: 'a@x.com', password: 'password123' }).expect(201);
    repo.countAdmins.mockResolvedValue(1);
    await request(app).post('/api/auth/setup-admin').send({ token: 'setup-token', email: 'b@x.com', password: 'password123' }).expect(409);
  });
  test('a member cannot list membership applications', async () => {
    const user = { id: 1, email: 'a@x.com', passwordHash: 'x', role: 'MEMBER' };
    const { app } = build({ findUserById: jest.fn().mockResolvedValue(user) });
    const jwt = require('jsonwebtoken');
    const token = jwt.sign({ sub: 1 }, 's3cret');
    await request(app).get('/api/applications').set('Authorization', `Bearer ${token}`).expect(403);
  });
});

describe('members list', () => {
  const jwt = require('jsonwebtoken');
  const token = jwt.sign({ sub: 1 }, 's3cret');
  test('admin can list members for choosing a CEC; a member cannot', async () => {
    const listMembers = jest.fn().mockResolvedValue([{ id: 2, email: 'm@x.com', fullName: 'M' }]);
    const admin = build({ findUserById: jest.fn().mockResolvedValue({ id: 1, role: 'ADMIN' }), listMembers });
    await request(admin.app).get('/api/members').set('Authorization', `Bearer ${token}`).expect(200);
    const member = build({ findUserById: jest.fn().mockResolvedValue({ id: 1, role: 'MEMBER' }) });
    await request(member.app).get('/api/members').set('Authorization', `Bearer ${token}`).expect(403);
  });
});
