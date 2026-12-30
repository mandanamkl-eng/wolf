'use strict';
// WOLF mail sender (21 Dec 2026). No dependencies: a small SMTP client over implicit TLS (port 465), which every mail provider offers.
// Needs a provider the OWNER chooses (any SMTP service) and its login, put in the server's env file, never in the repo or the app:
//   MAIL_URL=smtps://USER:PASSWORD@smtp.provider.example:465      MAIL_FROM="WOLF <no-reply@your-domain>"
// Without MAIL_URL nothing is sent: every mail is written to the OUTBOX file (mode 600) that only the server owner can read
// (`node accounts.js outbox`), and the app tells the user that e-mail delivery is not set up. MAIL_URL=smtp://host:port (no TLS) is for tests only.
const fs = require('fs'), net = require('net'), tls = require('tls'), path = require('path');
const OUTBOX = () => process.env.ACCT_OUTBOX || path.join(path.dirname(process.env.ACCT_FILE || '/var/lib/wolf/accounts.json'), 'outbox.log');
const FROM = () => process.env.MAIL_FROM || 'WOLF <no-reply@localhost>';
const clean = s => String(s).replace(/[\r\n]+/g, ' ').slice(0, 300);   // no header injection

function mode() { return process.env.MAIL_URL ? 'smtp' : 'outbox'; }

function smtpSend(urlStr, from, to, subject, text) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr), secure = u.protocol === 'smtps:', port = +u.port || (secure ? 465 : 25);
    const user = decodeURIComponent(u.username || ''), pass = decodeURIComponent(u.password || '');
    const fromAddr = (/<([^>]+)>/.exec(from) || [, from])[1];
    const sock = secure ? tls.connect({ host: u.hostname, port, servername: u.hostname }) : net.connect({ host: u.hostname, port });
    let buf = '', step = 0, done = false; const timer = setTimeout(() => fail(new Error('smtp timeout')), 20000);
    const fail = e => { if (done) return; done = true; clearTimeout(timer); try { sock.destroy(); } catch (x) { } reject(e); };
    const ok = () => { if (done) return; done = true; clearTimeout(timer); try { sock.end(); } catch (x) { } resolve(true); };
    const body = ['From: ' + clean(from), 'To: ' + clean(to), 'Subject: ' + clean(subject), 'Date: ' + new Date().toUTCString(), 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit', '', String(text).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..')].join('\r\n');
    const cmds = [];   // [command, expected code]
    cmds.push(['EHLO wolf', 250]);
    if (user) { cmds.push(['AUTH LOGIN', 334]); cmds.push([Buffer.from(user).toString('base64'), 334]); cmds.push([Buffer.from(pass).toString('base64'), 235]); }
    cmds.push(['MAIL FROM:<' + clean(fromAddr) + '>', 250]); cmds.push(['RCPT TO:<' + clean(to) + '>', 250]); cmds.push(['DATA', 354]);
    cmds.push([body + '\r\n.', 250]); cmds.push(['QUIT', 221]);
    sock.setEncoding('utf8'); sock.on('error', fail);
    sock.on('data', d => {
      buf += d;
      for (;;) {   // a reply ends with a line "NNN text" (no dash after the code)
        const m = /(^|\r\n)(\d{3}) [^\r\n]*\r\n/.exec(buf); if (!m) return;
        const code = +m[2]; buf = buf.slice(m.index + m[0].length);
        if (step === 0) { if (code !== 220) return fail(new Error('smtp greeting ' + code)); }
        else { const exp = cmds[step - 1][1]; if (code !== exp) return fail(new Error('smtp ' + code + ' at step ' + step)); if (step === cmds.length) return ok(); }
        sock.write(cmds[step][0] + '\r\n'); step++;
        if (step > cmds.length) return;
      }
    });
  });
}

// returns 'smtp' (handed to the provider) or 'outbox' (only written to the owner's file). Throws if the provider refuses.
async function send(to, subject, text) {
  to = clean(to);
  if (process.env.MAIL_URL) { await smtpSend(process.env.MAIL_URL, FROM(), to, subject, text); return 'smtp'; }
  try { fs.mkdirSync(path.dirname(OUTBOX()), { recursive: true }); fs.appendFileSync(OUTBOX(), JSON.stringify({ at: new Date().toISOString(), to, subject, text }) + '\n', { mode: 0o600 }); } catch (e) { }
  return 'outbox';
}
module.exports = { send, mode, smtpSend };
