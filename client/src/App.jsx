import { useEffect, useState } from 'react';
import { api, upload, setToken, hasToken } from './api';

const batch = (c) => [c.sscBatch, c.hscBatch].filter(Boolean).join(' / ');
// Runs an async action; shows the error (or an optional success text) in the banner.
const guarded = (say) => async (fn, ok) => {
  try { say(''); await fn(); if (ok) say(ok, true); } catch (e) { say(e.message); }
};
const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const photoError = (f) => (!PHOTO_TYPES.includes(f.type) ? 'Photo must be a PNG, JPG or WebP image' : f.size > 2 * 1024 * 1024 ? 'Photo must be 2 MB or smaller' : '');
// Put your logo at client/public/NAKSA_logo.png. If it is missing the image simply hides itself.
const Logo = ({ size }) => <span className="logo-chip"><img src="/NAKSA_logo.png" alt="NAKSA logo" style={{ height: size }} onError={(e) => { e.target.parentNode.style.display = 'none'; }} /></span>;
const Field = ({ label, ...p }) => <label className="field"><span>{label}</span><input {...p} /></label>;

function Auth({ onLogin, say }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({});
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const run = guarded(say);
  const login = () => run(async () => { setToken((await api('/auth/login', 'POST', f)).token); await onLogin(); });
  const register = () => run(async () => { await api('/auth/register', 'POST', f); setMode('login'); setF({}); }, 'Application submitted. You will be emailed after review.');
  return (
    <div className="card narrow">
      <div className="auth-logo"><Logo size={88} /><p className="muted">Navy Anchorage Khulna Students' Association</p></div>
      <h2>{mode === 'login' ? 'Log in' : 'Apply for membership'}</h2>
      {mode === 'register' && (<>
        <Field label="Full name" onChange={set('fullName')} />
        <Field label="Date of birth" type="date" onChange={set('dob')} />
        <Field label="Student ID" onChange={set('studentId')} />
        <div className="row"><Field label="SSC batch" placeholder="SSC20" onChange={set('sscBatch')} /><Field label="HSC batch" placeholder="HSC22" onChange={set('hscBatch')} /></div>
        <Field label="Phone" onChange={set('phone')} />
        <Field label="Current address" onChange={set('currentAddress')} />
        <Field label="Permanent address" onChange={set('permanentAddress')} />
      </>)}
      <Field label="Email" id="email" type="email" onChange={set('email')} />
      <Field label="Password" id="password" type="password" onChange={set('password')} />
      <button id="loginBtn" onClick={mode === 'login' ? login : register}>{mode === 'login' ? 'Log in' : 'Submit application'}</button>
      <button className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New alumnus? Apply for membership' : 'Back to log in'}
      </button>
    </div>
  );
}

function Events({ me, say }) {
  const [events, setEvents] = useState([]);
  const [f, setF] = useState({ title: '', startsAt: '', location: '', description: '' });
  const run = guarded(say);
  const load = () => api('/events').then(setEvents).catch((e) => say(e.message));
  useEffect(() => { load(); }, []);
  const create = () => run(async () => { await api('/events', 'POST', f); setF({ title: '', startsAt: '', location: '', description: '' }); await load(); }, 'Event created.');
  return (
    <div>
      {me.role === 'ADMIN' && (
        <div className="card"><h3>New event</h3>
          <div className="row">
            <Field label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <Field label="Date and time" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
            <Field label="Location" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
          </div>
          <Field label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <button onClick={create}>Create event</button>
        </div>)}
      {events.map((ev) => (
        <div className="card" key={ev.id}><h3>{ev.title}</h3>
          <p className="muted">{new Date(ev.startsAt).toLocaleString()} {ev.location && `· ${ev.location}`}</p>
          {ev.description && <p>{ev.description}</p>}
        </div>))}
      {!events.length && <p className="muted">No events yet.</p>}
    </div>
  );
}

function Election({ e, me, say, reload }) {
  const [cands, setCands] = useState([]);
  const [res, setRes] = useState({ visible: false, ranking: [] });
  const [nc, setNc] = useState({ name: '', sscBatch: '', hscBatch: '' });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const run = guarded(say);
  const load = async () => { setCands(await api(`/elections/${e.id}/candidates`)); setRes(await api(`/elections/${e.id}/results`)); };
  useEffect(() => { load().catch((x) => say(x.message)); }, [e.id, e.state]);
  const isCec = me.id === e.cecUserId;
  const post = (path, body, ok) => run(async () => { await api(`/elections/${e.id}${path}`, 'POST', body); await reload(); await load(); }, ok);
  const vote = (c) => window.confirm(`Vote for ${c.name}? This cannot be changed.`) && post('/vote', { candidateId: c.id }, 'Your ballot was accepted.');
  const end = () => window.confirm('End this election? Voting closes permanently.') && post('/end', { confirm: true }, 'Election ended.');
  const sendPhoto = async (cid, f) => {
    const bad = photoError(f); if (bad) throw new Error(bad);
    const fd = new FormData(); fd.append('photo', f);
    await upload(`/elections/${e.id}/candidates/${cid}/photo`, fd);
  };
  const addCandidate = () => run(async () => {
    if (file && photoError(file)) throw new Error(photoError(file));
    const c = await api(`/elections/${e.id}/candidates`, 'POST', nc);
    if (file) await sendPhoto(c.id, file);
    setNc({ name: '', sscBatch: '', hscBatch: '' }); setFile(null); setFileKey((k) => k + 1); await load();
  }, 'Candidate added.');
  const changePhoto = (cid, f) => run(async () => { await sendPhoto(cid, f); await load(); }, 'Photo updated.');
  const setMode = (m) => run(async () => { await api(`/elections/${e.id}/result-mode`, 'PATCH', { resultMode: m }); await reload(); }, 'Result mode updated.');
  return (
    <div className="card" id={`election-${e.id}`}>
      <div className="head"><h3>{e.name} <small>· {e.position}</small></h3><span className={`pill ${e.state}`}>{e.state}</span></div>
      <p className="muted">Results: {e.resultMode === 'LIVE' ? 'live' : 'shown 5 minutes after the count is finalized'}</p>
      <div className="cands">
        {cands.map((c) => (
          <div className="cand" key={c.id}>{c.photoUrl ? <img className="photo" src={c.photoUrl} alt={c.name} /> : <div className="avatar">{c.name[0]}</div>}<b>{c.name}</b><span className="muted">{batch(c)}</span>
            {isCec && e.state === 'DRAFT' && (
              <label className="btn-sm">{c.photoUrl ? 'Change photo' : 'Add photo'}
                <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(x) => x.target.files[0] && changePhoto(c.id, x.target.files[0])} /></label>)}
            {e.state === 'OPEN' && me.role === 'MEMBER' && <button onClick={() => vote(c)}>Vote</button>}
          </div>))}
        {!cands.length && <p className="muted">No candidates yet.</p>}
      </div>
      {res.visible ? (
        <table><caption>{res.provisional ? 'Provisional totals' : 'Final ranking'}</caption>
          <tbody>{res.ranking.map((r) => <tr key={r.candidateId}><td>#{r.rank}{r.tied && ' (tie)'}</td><td>{r.name}</td><td>{r.votes} votes</td></tr>)}</tbody></table>
      ) : <p className="muted"><i>Results are not visible yet.</i></p>}
      {isCec && (
        <div className="officer"><b>Chief Election Commissioner controls</b>
          {e.state === 'DRAFT' && (<>
            <div className="row">
              <Field label="Candidate name" value={nc.name} onChange={(x) => setNc({ ...nc, name: x.target.value })} />
              <Field label="SSC batch" value={nc.sscBatch} onChange={(x) => setNc({ ...nc, sscBatch: x.target.value })} />
              <Field label="HSC batch" value={nc.hscBatch} onChange={(x) => setNc({ ...nc, hscBatch: x.target.value })} />
            </div>
            <label className="field"><span>Photo (optional · PNG, JPG or WebP · max 2 MB)</span>
              <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={(x) => setFile(x.target.files[0] || null)} /></label>
            <div className="row actions">
              <button onClick={addCandidate}>Add candidate</button>
              <select value={e.resultMode} onChange={(x) => setMode(x.target.value)}><option value="LIVE">Live results</option><option value="DELAYED">Delayed results</option></select>
              <button className="go" onClick={() => post('/start', {}, 'Voting is now open.')}>Start voting</button>
            </div></>)}
          {e.state === 'OPEN' && <button className="danger" onClick={end}>End election</button>}
        </div>)}
    </div>
  );
}

function Elections({ me, say }) {
  const [list, setList] = useState([]);
  const load = () => api('/elections').then(setList).catch((x) => say(x.message));
  useEffect(() => { load(); }, []);
  return <div>{list.map((e) => <Election key={e.id} e={e} me={me} say={say} reload={load} />)}{!list.length && <p className="muted">No elections yet.</p>}</div>;
}

function Admin({ say }) {
  const [apps, setApps] = useState([]);
  const [members, setMembers] = useState([]);
  const [f, setF] = useState({ name: '', position: '', cecUserId: '', resultMode: 'DELAYED' });
  const run = guarded(say);
  const load = async () => { setApps(await api('/applications?status=PENDING')); setMembers(await api('/members')); };
  useEffect(() => { load().catch((x) => say(x.message)); }, []);
  const decide = (id, decision) => run(async () => { await api(`/applications/${id}`, 'PATCH', { decision }); await load(); }, `Application ${decision.toLowerCase()}.`);
  const create = () => run(async () => { await api('/elections', 'POST', { ...f, cecUserId: Number(f.cecUserId) }); setF({ name: '', position: '', cecUserId: '', resultMode: 'DELAYED' }); }, 'Election created. Open the Elections tab.');
  return (
    <div>
      <div className="card"><h3>Pending applications</h3>
        {apps.map((a) => (
          <div className="rowline" key={a.id}><span><b>{a.fullName}</b> · {a.email} · {[a.sscBatch, a.hscBatch].filter(Boolean).join(' / ')}</span>
            <span><button className="go" onClick={() => decide(a.id, 'APPROVED')}>Approve</button> <button className="danger" onClick={() => decide(a.id, 'REJECTED')}>Reject</button></span></div>))}
        {!apps.length && <p className="muted">Nothing pending.</p>}
      </div>
      <div className="card"><h3>New election</h3>
        <div className="row">
          <Field label="Election name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Field label="Position" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} />
        </div>
        <div className="row">
          <label className="field"><span>Chief Election Commissioner</span>
            <select value={f.cecUserId} onChange={(e) => setF({ ...f, cecUserId: e.target.value })}><option value="">Choose a member…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.fullName || m.email}</option>)}</select></label>
          <label className="field"><span>Result visibility</span>
            <select value={f.resultMode} onChange={(e) => setF({ ...f, resultMode: e.target.value })}><option value="DELAYED">Delayed (5 min)</option><option value="LIVE">Live</option></select></label>
        </div>
        <button onClick={create}>Create election</button>
      </div>
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('elections');
  const [note, setNote] = useState({ text: '', ok: false });
  const say = (text, ok = false) => setNote({ text, ok });
  const loadMe = async () => setMe(await api('/me'));
  useEffect(() => { if (hasToken()) loadMe().catch(() => setToken(null)); }, []);
  const logout = () => { setToken(null); setMe(null); say(''); };
  return (
    <div className="shell">
      <header><div className="brand"><Logo size={40} />NAKSA <span>Connect</span></div>
        {me && <div className="who">{me.email} <span className="pill">{me.role}</span> <button className="link light" onClick={logout}>Log out</button></div>}</header>
      <main>
        <p id="msg" role="alert" className={note.text ? (note.ok ? 'banner ok' : 'banner err') : 'hidden'}>{note.text}</p>
        {!me ? <Auth onLogin={loadMe} say={say} /> : (
          <div id="app">
            <nav>{['elections', 'events', ...(me.role === 'ADMIN' ? ['admin'] : [])].map((t) => (
              <button key={t} className={tab === t ? 'tab on' : 'tab'} onClick={() => { say(''); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>))}</nav>
            {me.role === 'APPLICANT' && <p className="banner info">Your application is awaiting admin approval. You can vote once it is approved.</p>}
            {tab === 'elections' && <Elections me={me} say={say} />}
            {tab === 'events' && <Events me={me} say={say} />}
            {tab === 'admin' && me.role === 'ADMIN' && <Admin say={say} />}
          </div>)}
      </main>
    </div>
  );
}
