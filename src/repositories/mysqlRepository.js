// The only file that talks to MySQL. Services depend on its METHODS, so tests replace it with mocks.
const mysql = require('mysql2/promise');
const { DuplicateVoteError } = require('../errors');

const toElection = (r) => r && ({
  id: r.id, name: r.name, position: r.position, description: r.description, state: r.state,
  resultMode: r.result_mode, cecUserId: r.cec_user_id, openedAt: r.opened_at,
  closedAt: r.closed_at, finalizedAt: r.finalized_at,
});
const toUser = (r) => r && ({ id: r.id, email: r.email, passwordHash: r.password_hash, role: r.role });

function createMysqlRepository(config) {
  const pool = mysql.createPool({
    host: config.DB_HOST, user: config.DB_USER, password: config.DB_PASSWORD,
    database: config.DB_NAME, dateStrings: false, connectionLimit: 10,
  });
  const one = async (sql, args) => (await pool.query(sql, args))[0][0];
  const all = async (sql, args) => (await pool.query(sql, args))[0];

  return {
    pool,
    // ---- users ----
    findUserByEmail: async (email) => toUser(await one('SELECT * FROM users WHERE email=?', [email])),
    findUserById: async (id) => toUser(await one('SELECT * FROM users WHERE id=?', [id])),
    countAdmins: async () => (await one("SELECT COUNT(*) c FROM users WHERE role='ADMIN'")).c,
    createAdmin: async ({ email, passwordHash }) => {
      const [r] = await pool.query("INSERT INTO users(email,password_hash,role) VALUES (?,?,'ADMIN')", [email, passwordHash]);
      return { id: r.insertId };
    },
    // ---- applications ----
    async createApplication(d) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [u] = await conn.query("INSERT INTO users(email,password_hash,role) VALUES (?,?,'APPLICANT')", [d.email, d.passwordHash]);
        const [a] = await conn.query(
          `INSERT INTO membership_applications(user_id,full_name,dob,student_id,ssc_batch,hsc_batch,phone,current_address,permanent_address,status)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          [u.insertId, d.fullName, d.dob, d.studentId, d.sscBatch || null, d.hscBatch || null, d.phone, d.currentAddress, d.permanentAddress, d.status]);
        await conn.commit();
        return { userId: u.insertId, applicationId: a.insertId, status: d.status };
      } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
    },
    listApplications: (status) => all(
      `SELECT a.id, a.status, a.full_name AS fullName, a.student_id AS studentId, a.ssc_batch AS sscBatch,
              a.hsc_batch AS hscBatch, a.phone, u.email FROM membership_applications a
       JOIN users u ON u.id=a.user_id WHERE (? IS NULL OR a.status=?) ORDER BY a.created_at`, [status || null, status || null]),
    getApplication: (id) => one(
      `SELECT a.id, a.user_id AS userId, a.status, a.full_name AS fullName, u.email
       FROM membership_applications a JOIN users u ON u.id=a.user_id WHERE a.id=?`, [id]),
    async decideApplication(id, status, reviewerId) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query('UPDATE membership_applications SET status=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?', [status, reviewerId, id]);
        if (status === 'APPROVED') {
          await conn.query("UPDATE users SET role='MEMBER' WHERE id=(SELECT user_id FROM membership_applications WHERE id=?)", [id]);
        }
        await conn.commit();
      } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
    },
    listMembers: () => all("SELECT u.id, u.email, a.full_name AS fullName FROM users u LEFT JOIN membership_applications a ON a.user_id=u.id WHERE u.role='MEMBER' ORDER BY u.id"),
    // ---- events ----
    async createEvent(e) {
      const [r] = await pool.query('INSERT INTO events(title,description,location,starts_at,created_by) VALUES (?,?,?,?,?)',
        [e.title, e.description || null, e.location || null, e.startsAt, e.createdBy]);
      return { id: r.insertId };
    },
    listEvents: () => all('SELECT id,title,description,location,starts_at AS startsAt FROM events ORDER BY starts_at DESC'),
    // ---- elections ----
    async createElection(e) {
      const [r] = await pool.query('INSERT INTO elections(name,position,description,result_mode,cec_user_id,created_by) VALUES (?,?,?,?,?,?)',
        [e.name, e.position, e.description || null, e.resultMode, e.cecUserId, e.createdBy]);
      return { id: r.insertId };
    },
    getElection: async (id) => toElection(await one('SELECT * FROM elections WHERE id=?', [id])),
    listElections: async () => (await all('SELECT * FROM elections ORDER BY id DESC')).map(toElection),
    async setElectionState(id, state, f = {}) {
      await pool.query('UPDATE elections SET state=?, opened_at=COALESCE(?,opened_at), closed_at=COALESCE(?,closed_at), finalized_at=COALESCE(?,finalized_at) WHERE id=?',
        [state, f.openedAt || null, f.closedAt || null, f.finalizedAt || null, id]);
    },
    setResultMode: (id, mode) => pool.query('UPDATE elections SET result_mode=? WHERE id=?', [mode, id]),
    async addCandidate(electionId, c) {
      const [r] = await pool.query('INSERT INTO candidates(election_id,name,photo_url,ssc_batch,hsc_batch) VALUES (?,?,?,?,?)',
        [electionId, c.name, c.photoUrl || null, c.sscBatch || null, c.hscBatch || null]);
      return { id: r.insertId };
    },
    listCandidates: (electionId) => all('SELECT id,name,photo_url AS photoUrl,ssc_batch AS sscBatch,hsc_batch AS hscBatch FROM candidates WHERE election_id=?', [electionId]),
    setCandidatePhoto: (id, url) => pool.query('UPDATE candidates SET photo_url=? WHERE id=?', [url, id]),
    getCandidate: (id) => one('SELECT id, election_id AS electionId, name FROM candidates WHERE id=?', [id]),
    addCommissioner: (electionId, userId) => pool.query('INSERT IGNORE INTO election_commissioners(election_id,user_id) VALUES (?,?)', [electionId, userId]),
    isCommissioner: async (electionId, userId) => !!(await one('SELECT 1 x FROM election_commissioners WHERE election_id=? AND user_id=?', [electionId, userId])),
    // ---- voting (secret ballot) ----
    hasVoted: async (electionId, userId) => !!(await one('SELECT 1 x FROM voter_participation WHERE election_id=? AND user_id=?', [electionId, userId])),
    async recordVote({ electionId, userId, candidateId }) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.query('INSERT INTO voter_participation(election_id,user_id) VALUES (?,?)', [electionId, userId]);
        await conn.query('INSERT INTO ballots(election_id,candidate_id) VALUES (?,?)', [electionId, candidateId]);
        await conn.commit();
      } catch (e) {
        await conn.rollback();
        if (e.code === 'ER_DUP_ENTRY') throw new DuplicateVoteError(); // DB-level duplicate protection
        throw e;
      } finally { conn.release(); }
    },
    tally: (electionId) => all(
      `SELECT c.id AS candidateId, c.name, c.ssc_batch AS sscBatch, c.hsc_batch AS hscBatch, COUNT(b.id) AS votes
       FROM candidates c LEFT JOIN ballots b ON b.candidate_id=c.id WHERE c.election_id=? GROUP BY c.id`, [electionId])
      .then((rows) => rows.map((r) => ({ ...r, votes: Number(r.votes) }))),
    countParticipants: async (id) => Number((await one('SELECT COUNT(*) c FROM voter_participation WHERE election_id=?', [id])).c),
    countBallots: async (id) => Number((await one('SELECT COUNT(*) c FROM ballots WHERE election_id=?', [id])).c),
    // ---- audit ----
    addAudit: ({ actorId, action, electionId = null }) => pool.query('INSERT INTO audit_log(actor_id,action,election_id) VALUES (?,?,?)', [actorId, action, electionId]),
  };
}
module.exports = { createMysqlRepository };
