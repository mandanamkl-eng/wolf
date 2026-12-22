'use strict';
// Accounts tests (21 Dec 2026). Run: node accounts.test.js   (no internet: temp folders, a fake mail server on 127.0.0.1)
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), http = require('http');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wolfacct-'));
process.env.GATE_FILE = path.join(tmp, 'gate.json'); process.env.ACCT_FILE = path.join(tmp, 'accounts.json'); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.TV_FILE = path.join(tmp, 'tv.json');
process.env.ALLOW_ORIGINS = 'https://app.example'; process.env.RATE_PER_MIN = '1000';
const gate = require('./gate'), A = require('./accounts'), relay = require('./relay');
let P = 0, F = 0; const ok = (c, m) => { if (c) P++; else { F++; console.log('FAIL', m); } };
// fake SMTP server: records the mails it is given
const mails = [];
const smtp = net.createServer(s => {
  let data = '', inData = false; s.write('220 fake\r\n');
  s.on('data', d => { data += d; let i; while ((i = data.indexOf('\r\n')) >= 0 || (inData && data.includes('\r\n.\r\n'))) {
    if (inData) { const j = data.indexOf('\r\n.\r\n'); if (j < 0) break; mails.push(data.slice(0, j)); data = data.slice(j + 5); inData = false; s.write('250 ok\r\n'); continue; }
    const line = data.slice(0, i); data = data.slice(i + 2);
    if (/^EHLO/.test(line)) s.write('250-fake\r\n250 AUTH LOGIN\r\n'); else if (/^AUTH LOGIN/.test(line)) s.write('334 VXNlcg==\r\n'); else if (!/^(DATA|QUIT)$/.test(line) && /^[A-Za-z0-9+/=]{4,}$/.test(line)) s.write(/^c2VjcmV0/.test(line) ? '334 UGFzcw==\r\n' : '235 ok\r\n');
    else if (/^DATA/.test(line)) { inData = true; s.write('354 go\r\n'); } else if (/^QUIT/.test(line)) { s.write('221 bye\r\n'); s.end(); } else s.write('250 ok\r\n'); } });
});
const tokenOf = (kind, n) => { const m = mails[n === undefined ? mails.length - 1 : n]; const r = new RegExp('#' + kind + '=([A-Za-z0-9_-]+)').exec(m || ''); return r && r[1]; };
const mkDev = (name, role) => { const c = gate.makeInvite(name, role).code, [, r] = gate.join(c, 'ua', '9.9.9.' + Math.floor(Math.random() * 200)); return gate.deviceByToken(r.token); };
const call = async (fn, ...a) => fn(...a);
(async () => {
  await new Promise(r => smtp.listen(0, '127.0.0.1', r)); const mport = smtp.address().port;
  const D1 = mkDev('Phone A'), D2 = mkDev('Phone B');
  // ---- mail: no provider -> outbox only, and the answer says so
  let [c, j] = await A.signup(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '1.1.1.1');
  ok(c === 200 && j.delivery === 'outbox', 'no MAIL_URL: delivery outbox | ' + JSON.stringify(j));
  const ob = fs.readFileSync(path.join(tmp, 'outbox.log'), 'utf8'); ok(/#verify=/.test(ob), 'outbox holds the verification link');
  // ---- mail through (fake) SMTP with login
  process.env.MAIL_URL = 'smtp://secret:pw@127.0.0.1:' + mport; process.env.MAIL_FROM = 'WOLF <no-reply@example.com>';
  [c, j] = await A.signup(D1, { email: 'Ali@Example.com ', password: 'correct horse 1' }, '1.1.1.1');
  ok(c === 200 && j.delivery === 'smtp' && mails.length === 1, 'smtp: mail handed to provider | ' + JSON.stringify(j) + mails.length);
  ok(/Subject: Confirm your WOLF e-mail/.test(mails[0]) && /To: ali@example.com/.test(mails[0]), 'mail has subject and normalised address');
  // ---- validation
  ok((await A.signup(D1, { email: 'bad', password: 'correct horse 1' }, '1.1.1.2'))[0] === 400, 'bad e-mail refused');
  ok((await A.signup(D1, { email: 'x@example.com\r\nBcc:evil@x.com', password: 'correct horse 1' }, '1.1.1.2'))[0] === 400, 'header injection in e-mail refused');
  ok((await A.signup(D1, { email: 'weak@example.com', password: 'short' }, '1.1.1.2'))[0] === 400, 'short password refused');
  ok((await A.signup(D1, { email: 'weak@example.com', password: 'password123' }, '1.1.1.2'))[0] === 400, 'common password refused');
  // ---- login before verify
  [c, j] = await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '2.2.2.2', 'ua'); ok(c === 403 && j.unverified, 'login before verify refused');
  ok((await A.verify({ token: 'nope' }, '3.3.3.3'))[0] === 400, 'wrong verify token refused');
  const vt = tokenOf('verify'); ok(!!vt, 'verify token in mail');
  ok((await A.verify({ token: vt, password: 'wrong guess password' }, '3.3.3.3'))[0] === 403, 'verify needs the password chosen at sign-up (pre-hijack protection)');
  ok((await A.verify({ token: vt, password: 'correct horse 1' }, '3.3.3.3'))[0] === 200, 'verify works'); ok((await A.verify({ token: vt, password: 'correct horse 1' }, '3.3.3.3'))[0] === 400, 'verify token works once');
  // ---- login, same message for wrong password and unknown e-mail
  const w1 = await A.login(D1, { email: 'ali@example.com', password: 'wrong wrong 12' }, '4.4.4.4'), w2 = await A.login(D1, { email: 'nobody@example.com', password: 'wrong wrong 12' }, '4.4.4.4');
  ok(w1[0] === 401 && w2[0] === 401 && w1[1].why === w2[1].why, 'wrong password and unknown e-mail look the same');
  [c, j] = await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '4.4.4.4', 'Safari'); ok(c === 200 && j.session && j.user.verified, 'login ok'); const S1 = j.session;
  // ---- session is tied to its phone
  ok(A.sessionApi(D1, S1, 'me', {})[0] === 200, 'session works on its phone'); ok(A.sessionApi(D2, S1, 'me', {})[0] === 401, 'same session token on another phone refused');
  ok(A.sessionApi(D1, '', 'me', {})[0] === 401 && A.sessionApi(null, S1, 'me', {})[0] === 401, 'no session / no phone refused');
  // ---- data: private per user
  [c, j] = await A.signup(D2, { email: 'sara@example.com', password: 'another long pw 9' }, '5.5.5.5'); await A.verify({ token: tokenOf('verify'), password: 'another long pw 9' }, '5.5.5.6');
  const S2 = (await A.login(D2, { email: 'sara@example.com', password: 'another long pw 9' }, '5.5.5.7', 'ua'))[1].session; ok(!!S2, 'second user logged in');
  [c, j] = A.sessionApi(D1, S1, 'data-put', { data: JSON.stringify({ wt_fav: '["NVDA"]' }), base: 0 }); ok(c === 200, 'user A saves data');
  ok(A.sessionApi(D2, S2, 'data', {})[1].data === null, 'user B sees none of A data');
  ok(JSON.parse(A.sessionApi(D1, S1, 'data', {})[1].data).wt_fav === '["NVDA"]', 'user A reads own data');
  const putB = A.sessionApi(D2, S2, 'data-put', { data: JSON.stringify({ x: 1 }), base: 0, uid: 'x', id: 'x' }); ok(putB[0] === 200, 'user B saves data (request cannot pick another user)');
  ok(JSON.parse(A.sessionApi(D1, S1, 'data', {})[1].data).wt_fav === '["NVDA"]', 'A data unchanged by B');
  ok(A.sessionApi(D1, S1, 'data-put', { data: '{"a":1}', base: 5 })[0] === 409, 'stale write refused (409)'); ok(A.sessionApi(D1, S1, 'data-put', { data: 'x'.repeat(250000) })[0] === 413, 'huge data refused');
  ok(A.sessionApi(D1, S1, 'data-put', { data: 'not json' })[0] === 400, 'invalid data refused');
  // ---- backup files are encrypted; a missing or wrong key never empties or overwrites one
  { const dir = path.join(tmp, 'acct-data'), kf = path.join(tmp, 'acct-key'), files = () => fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f)), snap = () => files().map(f => fs.readFileSync(f, 'utf8')).join('|');
    const get = (D, S) => A.sessionApi(D, S, 'data', {}), put = (o) => A.sessionApi(D1, S1, 'data-put', { data: '{"n":2}', force: true, ...o });
    const fa = files().find(f => !!f && (() => { const t = fs.readFileSync(f, 'utf8'), g = get(D1, S1)[1].at; fs.renameSync(f, f + '.x'); const gone = get(D1, S1)[1].at !== g; fs.renameSync(f + '.x', f); return gone && !!t; })()), fb = files().find(f => f !== fa);
    ok(!/wt_fav|NVDA|"data"/.test(snap()) && files().length === 2, 'backup files hold no readable text');
    ok(/^[0-9a-f]{64}\n$/.test(fs.readFileSync(kf, 'utf8')) && (fs.statSync(kf).mode & 0o077) === 0 && !kf.startsWith(dir), 'key: 32 bytes, private file, outside the data folder');
    const s0 = fs.readFileSync(fa, 'utf8'), s1 = snap(), key = fs.readFileSync(kf, 'utf8');
    ok(JSON.parse(JSON.parse(JSON.stringify(A.sessionApi(D1, S1, 'export', {})[1])).data.data).wt_fav === '["NVDA"]', 'export still gives readable data');
    fs.unlinkSync(kf); let r = [get(D1, S1), put(), A.sessionApi(D1, S1, 'export', {})];
    ok(r.every(x => x[0] === 500 && x[1].ok === false && /Nothing was changed/.test(x[1].why)) && snap() === s1 && !fs.existsSync(kf), 'key missing: clear error, files untouched, no new key made');
    fs.writeFileSync(kf, 'a'.repeat(64) + '\n'); r = [get(D1, S1), put()]; ok(r.every(x => x[0] === 500) && snap() === s1, 'wrong key: error, files untouched');
    fs.writeFileSync(kf, 'short'); ok(put()[0] === 500 && snap() === s1, 'broken key file: error, files untouched'); fs.writeFileSync(kf, key);
    process.env.ACCT_KEY = 'b'.repeat(64); ok(get(D1, S1)[0] === 500, 'ACCT_KEY from the environment is used first'); process.env.ACCT_KEY = key.trim(); ok(get(D1, S1)[0] === 200, 'same key from the environment opens it'); delete process.env.ACCT_KEY;
    fs.copyFileSync(fb, fa); ok(get(D1, S1)[0] === 500, 'another user\'s file does not open for this user'); fs.writeFileSync(fa, s0.slice(0, 40)); ok(put()[0] === 500 && fs.readFileSync(fa, 'utf8') === s0.slice(0, 40), 'damaged file is not overwritten');
    const o = JSON.parse(s0); o.ct = 'AAAA' + o.ct.slice(4); fs.writeFileSync(fa, JSON.stringify(o)); ok(get(D1, S1)[0] === 500, 'changed file is refused');
    fs.writeFileSync(fa, JSON.stringify({ at: 77, data: '{"old":1}' })); r = get(D1, S1); ok(r[1].at === 77 && r[1].data === '{"old":1}', 'file saved before the encryption still opens');
    ok(A.sessionApi(D1, S1, 'data-put', { data: '{"old":2}', base: 77 })[0] === 200 && !/old/.test(fs.readFileSync(fa, 'utf8')) && get(D1, S1)[1].data === '{"old":2}', 'and is encrypted at the next save');
    ok(!fs.readdirSync(tmp).some(f => /acct-key\.tmp/.test(f)) && /backup-fail/.test(fs.readFileSync(path.join(tmp, 'accounts-audit.log'), 'utf8')) && !fs.readFileSync(path.join(tmp, 'accounts-audit.log'), 'utf8').includes(key.trim()), 'failures are in the audit log, the key is not');
  }
  ok(A.sessionApi(D1, S1, 'export', {})[1].user.email === 'ali@example.com' && !JSON.stringify(A.sessionApi(D1, S1, 'export', {})[1]).includes('sara'), 'export has only own data');
  // ---- sessions: list, revoke
  const S1b = (await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '4.4.4.5', 'Chrome'))[1].session;
  let ls = A.sessionApi(D1, S1, 'sessions', {})[1].sessions; ok(ls.length === 2 && ls.filter(x => x.current).length === 1 && ls.every(x => x.phone === 'Phone A'), 'two sessions listed, one current');
  const other = ls.find(x => !x.current);
  ok(A.sessionApi(D2, S2, 'revoke', { id: other.id })[0] === 404, 'cannot revoke another user session');
  ok(A.sessionApi(D1, S1, 'revoke', { id: other.id })[0] === 200 && A.sessionApi(D1, S1b, 'me', {})[0] === 401, 'revoke logs that session out');
  const S1c = (await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '4.4.4.6'))[1].session;
  ok(A.sessionApi(D1, S1, 'revoke-others', {})[0] === 200 && A.sessionApi(D1, S1c, 'me', {})[0] === 401 && A.sessionApi(D1, S1, 'me', {})[0] === 200, 'revoke-others keeps only this one');
  // ---- phone loses access -> account session dead
  const D3 = mkDev('Phone C'); await A.signup(D3, { email: 'tom@example.com', password: 'tom long password 1' }, '6.6.6.6'); await A.verify({ token: tokenOf('verify'), password: 'tom long password 1' }, '6.6.6.7');
  const S3 = (await A.login(D3, { email: 'tom@example.com', password: 'tom long password 1' }, '6.6.6.8'))[1].session; ok(A.sessionApi(D3, S3, 'me', {})[0] === 200, 'tom session ok');
  D3.off = Date.now(); ok(A.sessionApi(D3, S3, 'me', {})[0] === 401, 'phone access taken back => session refused'); D3.off = 0;
  // ---- logout
  ok(A.sessionApi(D1, S1, 'logout', {})[0] === 200 && A.sessionApi(D1, S1, 'me', {})[0] === 401, 'logout ends the session');
  // ---- lockout: 5 wrong passwords
  let last = 0; for (let i = 0; i < 6; i++) last = (await A.login(D1, { email: 'sara@example.com', password: 'bad bad bad bad' + i }, '7.7.7.' + i))[0]; ok(last === 429, 'account locked after 5 wrong passwords (from 6 addresses): ' + last);
  ok((await A.login(D2, { email: 'sara@example.com', password: 'another long pw 9' }, '7.7.8.8'))[0] === 429, 'lock also holds the right password');
  // ---- forgot / reset
  const n0 = mails.length; [c, j] = await A.forgot({ email: 'ali@example.com' }, '8.8.8.8'); const [c2, j2] = await A.forgot({ email: 'ghost@example.com' }, '8.8.8.8');
  ok(c === 200 && c2 === 200 && JSON.stringify(j) === JSON.stringify(j2), 'forgot answers the same for known and unknown e-mail'); ok(mails.length === n0 + 1 && /Reset your WOLF/.test(mails[n0]), 'reset mail only for the real address');
  const rt = tokenOf('reset'); ok((await A.reset({ token: rt, password: 'short' }, '8.8.8.9'))[0] === 400, 'reset: weak password refused (token stays valid)');
  const S1d = (await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '8.8.1.1'))[1].session;
  ok((await A.reset({ token: rt, password: 'brand new password 5' }, '8.8.8.9'))[0] === 200, 'reset works'); ok((await A.reset({ token: rt, password: 'brand new password 6' }, '8.8.8.9'))[0] === 400, 'reset link works once');
  ok(A.sessionApi(D1, S1d, 'me', {})[0] === 401, 'reset logs every phone out');
  ok((await A.login(D1, { email: 'ali@example.com', password: 'correct horse 1' }, '8.8.1.2'))[0] === 401, 'old password no longer works');
  const S1e = (await A.login(D1, { email: 'ali@example.com', password: 'brand new password 5' }, '8.8.1.3'))[1].session; ok(!!S1e, 'new password works');
  // expired tokens
  A._reset(); await A.forgot({ email: 'ali@example.com' }, '8.8.8.8'); const rt2 = tokenOf('reset'); const fl = JSON.parse(fs.readFileSync(process.env.ACCT_FILE, 'utf8')); fl.users.find(u => u.email === 'ali@example.com').rtok.exp = Date.now() - 1; fs.writeFileSync(process.env.ACCT_FILE, JSON.stringify(fl)); A._reset();
  ok((await A.reset({ token: rt2, password: 'brand new password 7' }, '8.8.8.9'))[0] === 400, 'expired reset link refused');
  // ---- delete
  ok((await A.deleteAccount(D1, S1e, { password: 'wrong' }))[0] === 403, 'delete needs the password'); const dataFile = path.join(tmp, 'acct-data');
  { const u0 = fs.unlinkSync; fs.unlinkSync = () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); }; const r = await A.deleteAccount(D1, S1e, { password: 'brand new password 5' }); fs.unlinkSync = u0;
    ok(r[0] === 500 && r[1].ok === false && A.sessionApi(D1, S1e, 'me', {})[0] === 200, 'a file that cannot be removed is reported, the account stays for a new try'); }
  ok((await A.deleteAccount(D1, S1e, { password: 'brand new password 5' }))[0] === 200 && A.sessionApi(D1, S1e, 'me', {})[0] === 401, 'account deleted, session gone');
  ok((await A.login(D1, { email: 'ali@example.com', password: 'brand new password 5' }, '9.1.1.1'))[0] === 401, 'deleted account cannot log in'); ok(fs.readdirSync(dataFile).length === 1, 'deleted user data file removed (only B left)');
  // ---- pre-hijack: a stranger signs up with Sara's e-mail first; Sara's own sign-up replaces the claim; the stranger's link no longer works
  await A.signup(D1, { email: 'victim@example.com', password: 'stranger password 1' }, '11.1.1.1'); const strangerTok = tokenOf('verify');
  await A.signup(D2, { email: 'victim@example.com', password: 'victim own password 2' }, '11.1.1.2'); const victimTok = tokenOf('verify');
  ok((await A.verify({ token: strangerTok, password: 'stranger password 1' }, '11.1.1.3'))[0] === 400, 'stranger link is dead after the real owner signed up');
  ok((await A.verify({ token: victimTok, password: 'stranger password 1' }, '11.1.1.3'))[0] === 403, 'the stranger password cannot confirm the real owner link');
  ok((await A.verify({ token: victimTok, password: 'victim own password 2' }, '11.1.1.3'))[0] === 200 && (await A.login(D1, { email: 'victim@example.com', password: 'stranger password 1' }, '11.1.1.4'))[0] === 401, 'only the owner password works');
  // ---- mail flood brake: 3 mails an hour per address, same answer
  const nm = mails.length; for (let i = 0; i < 6; i++) await A.forgot({ email: 'tom@example.com' }, '12.1.1.' + i); ok(mails.length - nm <= 3, 'at most 3 mails an hour to one address (sent ' + (mails.length - nm) + ')');
  // ---- change password
  A._reset(); const S3b = (await A.login(D3, { email: 'tom@example.com', password: 'tom long password 1' }, '13.1.1.1'))[1].session, S3c = (await A.login(D3, { email: 'tom@example.com', password: 'tom long password 1' }, '13.1.1.2'))[1].session;
  ok((await A.changePassword(D3, S3b, { old: 'nope nope nope', password: 'tom changed password 3' }))[0] === 403, 'change password needs the old one');
  ok((await A.changePassword(D3, S3b, { old: 'tom long password 1', password: 'tom changed password 3' }))[0] === 200 && A.sessionApi(D3, S3c, 'me', {})[0] === 401 && A.sessionApi(D3, S3b, 'me', {})[0] === 200, 'password changed, other sessions logged out, this one stays');
  // ---- audit trail has events and no secrets
  const au = fs.readFileSync(path.join(tmp, 'accounts-audit.log'), 'utf8'); ok(/"ev":"login"/.test(au) && /"ev":"reset"/.test(au) && !/"(password|token|email)":|@example/.test(au), 'audit log: events, no passwords, tokens or e-mails');
  // ---- storage hygiene
  const raw = fs.readFileSync(process.env.ACCT_FILE, 'utf8'); ok(!/correct horse|brand new password|another long pw/.test(raw), 'no plain password in the file'); ok(!raw.includes(S2) && !raw.includes(vt), 'no raw tokens in the file');
  ok((fs.statSync(process.env.ACCT_FILE).mode & 0o077) === 0, 'accounts file is private (600)');
  // ---- HTTP: no phone = no account calls; session header allowed; foreign origin refused
  await new Promise(r => relay.server.listen(0, '127.0.0.1', r)); const port = relay.server.address().port;
  const req = (p, o = {}) => new Promise((res, rej) => { const r = http.request({ host: '127.0.0.1', port, path: p, method: o.method || 'GET', headers: o.headers || {} }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ s: x.statusCode, b, h: x.headers })); }); r.on('error', rej); r.end(o.body || ''); });
  ok((await req('/acct/login', { method: 'POST', body: '{}' })).s === 401, 'HTTP: no phone key => 401');
  ok((await req('/acct/me', { headers: { Origin: 'https://evil.example' } })).s === 403, 'HTTP: foreign origin refused');
  const pf = await req('/acct/me', { method: 'OPTIONS', headers: { Origin: 'https://app.example' } }); ok(/X-Wolf-Session/.test(pf.h['access-control-allow-headers'] || ''), 'HTTP: CORS allows X-Wolf-Session');
  const dk = mkDev('Http phone'); const tokH = (() => { const c = gate.makeInvite('H').code; return gate.join(c, 'ua', '9.8.7.6')[1].token; })();
  let r = await req('/acct/signup', { method: 'POST', headers: { Authorization: 'Bearer ' + tokH, Origin: 'https://app.example', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'h@example.com', password: 'http long password 1' }) }); ok(r.s === 200 && JSON.parse(r.b).ok, 'HTTP: signup through the relay | ' + r.s + r.b);
  r = await req('/acct/me', { headers: { Authorization: 'Bearer ' + tokH } }); ok(r.s === 401, 'HTTP: me without session => 401');
  relay.server.close(); smtp.close();
  console.log('accounts test: ' + P + ' passed, ' + F + ' failed'); process.exit(F ? 1 : 0);
})().catch(e => { console.log('crashed', e); process.exit(1); });
