import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.js';

function ready(adminPassword = 'admin-secret-1') {
  const g = makeGoogle();
  g.props.HASH_ROUNDS = '20';           // fast for tests; real default is 1000
  g.props.ADMIN_PASSWORD = adminPassword;
  g.run('setup()');
  return g;
}
const signUp = (g, mobile, password) => g.run(`signIn_(${JSON.stringify(mobile)}, ${JSON.stringify(password)}, true)`);

test('setup builds every tab, keeps keys private and hashes the admin password', () => {
  const g = ready();
  for (const n of ['Accounts', 'Resets', 'Listings', 'Photos', 'Enquiries', 'Chats', 'Sales']) assert.ok(g.book.getSheetByName(n), n);
  assert.equal(g.book.getSheetByName('Sheet1'), null);
  assert.ok(g.props.PEPPER && g.props.TOKEN_KEY && g.props.ADMIN_HASH);
  assert.equal(g.props.ADMIN_PASSWORD, undefined, 'typed password is deleted');
  assert.ok(!JSON.stringify(g.book.sheets).includes('admin-secret-1'));
  g.run('setup()');                       // safe to run twice
  assert.equal(g.book.getSheetByName('Accounts').rows[0][0], 'mobile');
});

test('admin and user login, tokens, roles and logout', () => {
  const g = ready();
  assert.equal(g.call('login', '', { mobile: '7601915355', password: 'nope' }).error, 'Wrong password.');
  const a = g.call('login', '', { mobile: '+91 76019-15355', password: 'admin-secret-1' });
  assert.equal(a.data.role, 'admin');
  assert.equal(g.call('me', a.data.token).data.role, 'admin');
  assert.equal(g.call('me', '').data.role, null);
  signUp(g, '9843788169', 'bull1234');
  const u = g.call('login', '', { mobile: '9843788169', password: 'bull1234' });
  assert.equal(u.data.role, 'user');
  assert.equal(g.call('me', u.data.token).data.mobile, '9843788169');
  assert.equal(g.call('resets', u.data.token).ok, false, 'a buyer cannot use admin actions');
  assert.equal(g.call('resets', '').ok, false);
  assert.equal(g.call('resets', a.data.token).ok, true);
  assert.equal(g.call('resets', a.data.token.replace(/.$/, 'x')).ok, false, 'a changed token is refused');
  assert.equal(g.call('nothing', a.data.token).error, 'Unknown action.');
  assert.equal(g.call('constructor', a.data.token).error, 'Unknown action.');
  g.call('logout', u.data.token);
  assert.equal(g.call('me', u.data.token).data.role, null);
  g.call('logout', a.data.token);
  assert.equal(g.call('me', a.data.token).data.role, null);
});

test('passwords are never stored in plain text', () => {
  const g = ready();
  signUp(g, '9843788169', 'bull1234');
  const text = JSON.stringify(g.book.sheets.map((s) => s.rows));
  assert.ok(!text.includes('bull1234'));
  assert.match(g.book.getSheetByName('Accounts').rows[1][1], /^v1\$20\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
});

test('same checks as before: mobile, password length, admin number, wrong password', () => {
  const g = ready();
  assert.equal(g.call('login', '', { mobile: '12345', password: 'abcd' }).error, 'Please enter a 10-digit mobile number.');
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'abc' }).error, 'Please enter a password of 4 or more letters or numbers.');
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'abcd' }).error, 'Wrong password for this mobile number. Forgot it? Call Kaalnadai Bazar.');
  assert.equal(g.run("(function(){try{signIn_('7601915355','abcd',true)}catch(e){return e.message}})()"), 'This is the Kaalnadai Bazar number. Please use your own mobile number.');
});

test('5 wrong passwords lock the number for an hour; the right one then works again', () => {
  const g = ready();
  signUp(g, '9843788169', 'bull1234');
  for (let i = 0; i < 5; i++) assert.match(g.call('login', '', { mobile: '9843788169', password: 'wrong' + i }).error, /^Wrong password/);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'bull1234' }).error, 'Too many wrong PINs. Try after one hour or call us.');
  g.advance(3600000 + 1000);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'bull1234' }).ok, true);
});

test('admin password locks after 10 wrong tries', () => {
  const g = ready();
  for (let i = 0; i < 10; i++) g.call('login', '', { mobile: '7601915355', password: 'bad' + i });
  assert.match(g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).error, /^Too many tries/);
});

test('forgot password: admin approves, new password works, old login stops, same answer for unknown number', () => {
  const g = ready();
  signUp(g, '9843788169', 'old-pass');
  const old = g.call('login', '', { mobile: '9843788169', password: 'old-pass' }).data.token;
  const f = g.call('forgot', '', { mobile: '9843788169', password: 'new-pass' });
  assert.match(f.data.code, /^\d{4}$/);
  assert.match(g.call('forgot', '', { mobile: '9000000001', password: 'new-pass' }).data.code, /^\d{4}$/);
  const admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  const list = g.call('resets', admin).data;
  assert.equal(list.length, 1);
  assert.equal(list[0].mobile, '9843788169');
  assert.equal(list[0].code, f.data.code);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'new-pass' }).ok, false, 'not before approval');
  assert.equal(g.call('answerReset', admin, { mobile: '9843788169', approve: true }).ok, true);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'new-pass' }).ok, true);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'old-pass' }).ok, false);
  assert.equal(g.call('me', old).data.role, null, 'old session ended');
  assert.equal(g.call('answerReset', admin, { mobile: '9843788169', approve: true }).error, 'This request is no longer there.');
});

test('reject keeps the old password; requests expire after 3 days', () => {
  const g = ready();
  signUp(g, '9843788169', 'old-pass');
  const admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  g.call('forgot', '', { mobile: '9843788169', password: 'new-pass' });
  g.call('answerReset', admin, { mobile: '9843788169', approve: false });
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'old-pass' }).ok, true);
  g.call('forgot', '', { mobile: '9843788169', password: 'new-pass' });
  g.advance(3 * 86400000 + 5000);
  assert.equal(g.call('resets', admin).ok, false, 'the admin login itself ends after 12 hours');
  const again = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  assert.equal(g.call('resets', again).data.length, 0);
  assert.equal(g.call('answerReset', again, { mobile: '9843788169', approve: true }).error, 'This request is no longer there.');
});

test('a formula typed as a password or name cannot run in the Sheet; errors never leak internals', () => {
  const g = ready();
  signUp(g, '9843788169', '=1+1+1+1');
  assert.equal(g.call('login', '', { mobile: '9843788169', password: '=1+1+1+1' }).ok, true);
  const bad = g.call('login', '', null);
  assert.equal(bad.ok, false);
  assert.ok(!/at |\.gs/.test(bad.error));
});

test('admin login stays off until the owner sets a password', () => {
  const g = makeGoogle();
  g.props.HASH_ROUNDS = '20';
  g.run('setup()');
  assert.equal(g.call('login', '', { mobile: '7601915355', password: 'anything-long' }).error, 'Admin login is off. Set ADMIN_PASSWORD and restart.');
});
