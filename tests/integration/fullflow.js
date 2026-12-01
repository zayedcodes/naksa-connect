// Integration check against a REAL MySQL database (not part of the unit-test run / CI).
// Usage: set DB_* env vars, load db/schema.sql into an EMPTY database, then: npm run test:integration
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'naksa-it-')); // photo uploads go to a temp folder
const request = require('supertest');
const assert = require('assert');
const { createApp } = require('../../src/app');
const { createMysqlRepository } = require('../../src/repositories/mysqlRepository');

const config = { ...process.env, JWT_SECRET: 'it-secret', ADMIN_SETUP_TOKEN: 'it-setup' };
const sent = [];
const mailer = { send: async (m) => sent.push(m) };
const repo = createMysqlRepository(config);
const app = createApp({ repo, mailer, config });

const login = async (email, password) => (await request(app).post('/api/auth/login').send({ email, password }).expect(200)).body.token;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const person = (n) => ({
  fullName: `Alumnus ${n}`, dob: '2002-01-01', studentId: `S${n}`, phone: '017', email: `m${n}@test.com`,
  currentAddress: 'Rajshahi', permanentAddress: 'Khulna', sscBatch: 'SSC20', password: 'password123',
});

(async () => {
  await request(app).post('/api/auth/setup-admin').send({ token: 'it-setup', email: 'admin@test.com', password: 'password123' }).expect(201);
  const adminT = await login('admin@test.com', 'password123');

  const apps = [];
  for (const n of [1, 2, 3]) apps.push((await request(app).post('/api/auth/register').send(person(n)).expect(201)).body.applicationId);
  for (const id of apps) await request(app).patch(`/api/applications/${id}`).set(auth(adminT)).send({ decision: 'APPROVED' }).expect(200);
  assert.strictEqual(sent.length, 3, 'three approval emails requested');

  const tokens = [];
  for (const n of [1, 2, 3]) tokens.push(await login(`m${n}@test.com`, 'password123'));
  const me = (await request(app).get('/api/me').set(auth(tokens[0])).expect(200)).body; // member 1 = CEC
  const members = (await request(app).get('/api/members').set(auth(adminT)).expect(200)).body;
  assert.strictEqual(members.length, 3, 'admin sees the 3 approved members');
  await request(app).get('/api/members').set(auth(tokens[0])).expect(403);

  const election = (await request(app).post('/api/elections').set(auth(adminT))
    .send({ name: 'NAKSA 2026', position: 'President', cecUserId: me.id, resultMode: 'DELAYED' }).expect(201)).body;
  const eid = election.id;
  const cA = (await request(app).post(`/api/elections/${eid}/candidates`).set(auth(tokens[0])).send({ name: 'Candidate A', sscBatch: 'SSC20' }).expect(201)).body.id;
  const cB = (await request(app).post(`/api/elections/${eid}/candidates`).set(auth(tokens[0])).send({ name: 'Candidate B', hscBatch: 'HSC22' }).expect(201)).body.id;

  // Candidate photo: CEC may upload a real PNG; a fake image and a non-official are refused.
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const up = await request(app).post(`/api/elections/${eid}/candidates/${cA}/photo`).set(auth(tokens[0])).attach('photo', png, 'a.png').expect(201);
  await request(app).post(`/api/elections/${eid}/candidates/${cA}/photo`).set(auth(tokens[0])).attach('photo', Buffer.from('fake image content here'), 'x.png').expect(400);
  await request(app).post(`/api/elections/${eid}/candidates/${cA}/photo`).set(auth(tokens[1])).attach('photo', png, 'a.png').expect(403);
  await request(app).get(up.body.photoUrl).expect(200);
  const listed = (await request(app).get(`/api/elections/${eid}/candidates`).set(auth(tokens[1])).expect(200)).body;
  assert.strictEqual(listed.find((c) => c.id === cA).photoUrl, up.body.photoUrl, 'photo URL stored in DB');

  await request(app).post(`/api/elections/${eid}/vote`).set(auth(tokens[1])).send({ candidateId: cA }).expect(400); // not open yet
  await request(app).post(`/api/elections/${eid}/start`).set(auth(adminT)).expect(403);                              // admin is not the CEC
  await request(app).post(`/api/elections/${eid}/start`).set(auth(tokens[0])).expect(200);

  await request(app).post(`/api/elections/${eid}/vote`).set(auth(tokens[1])).send({ candidateId: cA }).expect(201);
  await request(app).post(`/api/elections/${eid}/vote`).set(auth(tokens[1])).send({ candidateId: cB }).expect(409); // duplicate

  // Race: the same member fires two ballots at once. The DB unique key must let exactly one through.
  const race = await Promise.all([1, 2].map(() => request(app).post(`/api/elections/${eid}/vote`).set(auth(tokens[2])).send({ candidateId: cB })));
  assert.deepStrictEqual(race.map((r) => r.status).sort(), [201, 409], 'exactly one concurrent ballot accepted');

  const hidden = (await request(app).get(`/api/elections/${eid}/results`).set(auth(tokens[1])).expect(200)).body;
  assert.strictEqual(hidden.visible, false, 'DELAYED results hidden while open');

  await request(app).post(`/api/elections/${eid}/end`).set(auth(tokens[0])).send({}).expect(400);                      // no confirmation
  await request(app).post(`/api/elections/${eid}/end`).set(auth(tokens[0])).send({ confirm: true }).expect(200);
  await request(app).post(`/api/elections/${eid}/vote`).set(auth(tokens[0])).send({ candidateId: cA }).expect(400);    // closed

  const stillHidden = (await request(app).get(`/api/elections/${eid}/results`).set(auth(tokens[1]))).body;
  assert.strictEqual(stillHidden.visible, false, 'hidden inside the 5-minute window');

  // Secret ballot: no column in ballots can identify a voter.
  const [cols] = await repo.pool.query("SHOW COLUMNS FROM ballots");
  assert.ok(!cols.some((c) => /user|member|voter/i.test(c.Field)), 'ballots has no voter identity column');

  // Fast-forward the clock instead of waiting 5 minutes: backdate finalized_at in the DB.
  await repo.pool.query('UPDATE elections SET finalized_at = DATE_SUB(NOW(), INTERVAL 6 MINUTE) WHERE id=?', [eid]);
  const result = (await request(app).get(`/api/elections/${eid}/results`).set(auth(tokens[1])).expect(200)).body;
  assert.strictEqual(result.visible, true);
  assert.deepStrictEqual(result.ranking.map((r) => [r.name, r.votes, r.rank]), [['Candidate A', 1, 1], ['Candidate B', 1, 1]]);
  assert.ok(result.ranking.every((r) => r.tied), 'tie is flagged, not silently broken');

  console.log('INTEGRATION OK: full membership + election flow passed against MySQL');
  await repo.pool.end();
})().catch(async (e) => { console.error('INTEGRATION FAILED:', e); await repo.pool.end(); process.exit(1); });
