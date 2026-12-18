// Accounts, login, sessions and password reset.
// Web apps on Google cannot use cookies, so a signed token is sent with every call instead.

// ---- Tokens: payload + HMAC signature. Nothing is stored on the server. ----
// A token stops working when its time is over, or when the password changes or the person logs out.
function tokenSign_(payloadText) { return hex_(hmac_(bytes_(payloadText), bytes_(prop_('TOKEN_KEY')))); }
function makeToken_(role, mobile, version, ms) {
  var payload = Utilities.base64EncodeWebSafe(JSON.stringify({ r: role, m: mobile, v: version, e: Date.now() + ms }));
  return payload + '.' + tokenSign_(payload);
}
function accountVersion_(mobile) { var a = findBy_('Accounts', 'mobile', mobile); return a ? a.token_version : -1; }
function adminEpoch_() { return Number(prop_('ADMIN_EPOCH') || 1); }

function readToken_(token) {
  try {
    if (!token || typeof token !== 'string' || token.length > 600) return null;
    var parts = token.split('.');
    if (parts.length !== 2 || !sameText_(parts[1], tokenSign_(parts[0]))) return null;
    var p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
    if (!(p.e > Date.now())) return null;
    if (p.r === 'admin') return p.v === adminEpoch_() ? { role: 'admin' } : null;
    if (p.r === 'user') return p.v === accountVersion_(p.m) ? { role: 'user', mobile: p.m } : null;
  } catch (e) { /* a broken token is simply not valid */ }
  return null;
}

// ---- Accounts ----
// Signs a person in. With create = true (first sell or enquiry) a new account is made.
function signIn_(number, pin, create) {
  var p = secret_(pin);
  if (number === adminMobile_()) fail_('This is the Kaalnadai Bazar number. Please use your own mobile number.');
  return withLock_(function () {
    var acc = findBy_('Accounts', 'mobile', number);
    if (!acc) {
      if (!create) fail_('Wrong password for this mobile number. Forgot it? Call Kaalnadai Bazar.', 401);
      return insert_('Accounts', { mobile: number, pin_hash: newHash_(p), token_version: 1, wrong_n: 0, wrong_until: '' });
    }
    var locked = acc.wrong_n >= LOCK_AFTER_WRONG_ && parseTime_(acc.wrong_until) > Date.now();
    if (locked) fail_('Too many wrong PINs. Try after one hour or call us.', 429);
    if (!hashMatches_(p, acc.pin_hash)) {
      var fresh = parseTime_(acc.wrong_until) > Date.now();
      acc.wrong_n = (fresh ? acc.wrong_n : 0) + 1;
      acc.wrong_until = Utilities.formatDate(new Date(Date.now() + 3600000), 'UTC', 'yyyy-MM-dd HH:mm:ss');
      update_('Accounts', acc);
      fail_('Wrong password for this mobile number. Forgot it? Call Kaalnadai Bazar.', 401);
    }
    if (acc.wrong_n) { acc.wrong_n = 0; acc.wrong_until = ''; update_('Accounts', acc); }
    return acc;
  });
}

// Sets a new password. Old logins stop working.
function savePin_(number, pin) {
  return withLock_(function () {
    var acc = findBy_('Accounts', 'mobile', number), hash = newHash_(secret_(pin));
    var old = findBy_('Resets', 'mobile', number);
    if (old) remove_('Resets', old);
    if (!acc) return insert_('Accounts', { mobile: number, pin_hash: hash, token_version: 1, wrong_n: 0, wrong_until: '' });
    acc.pin_hash = hash; acc.token_version += 1; acc.wrong_n = 0; acc.wrong_until = '';
    return update_('Accounts', acc);
  });
}

function nameOf_(number) {
  var best = { name: '', at: '' };
  readAll_('Listings').forEach(function (l) { if (l.mobile === number && l.created_at >= best.at) best = { name: l.seller_name, at: l.created_at }; });
  readAll_('Enquiries').forEach(function (e) { if (e.mobile === number && e.created_at >= best.at) best = { name: e.buyer_name, at: e.created_at }; });
  return best.name;
}

// ---- Routes (called through `api`) ----
function loginResult_(role, mobile, version, ms) { return { role: role, token: makeToken_(role, mobile, version, ms) }; }

function r_login_(ctx, a) {
  var number = mobile_(a.mobile);
  if (number === adminMobile_()) {
    var hash = prop_('ADMIN_HASH');
    if (!hash) fail_('Admin login is off. Set ADMIN_PASSWORD and restart.', 401);
    var n = Number(prop_('ADMIN_WRONG_N') || 0), until = Number(prop_('ADMIN_WRONG_UNTIL') || 0);
    if (until > Date.now() && n >= ADMIN_LOCK_AFTER_WRONG_) fail_('Too many tries. Please call us or try after one hour.', 429);
    if (!hashMatches_(String(a.password == null ? '' : a.password), hash)) {
      setProp_('ADMIN_WRONG_N', (until > Date.now() ? n : 0) + 1);
      setProp_('ADMIN_WRONG_UNTIL', Date.now() + 3600000);
      fail_('Wrong password.', 401);
    }
    deleteProp_('ADMIN_WRONG_N'); deleteProp_('ADMIN_WRONG_UNTIL');
    return loginResult_('admin', '', adminEpoch_(), ADMIN_SESSION_MS_);
  }
  var acc = signIn_(number, a.password, false);
  return loginResult_('user', number, acc.token_version, USER_SESSION_MS_);
}

function r_logout_(ctx) {
  if (ctx && ctx.role === 'admin') setProp_('ADMIN_EPOCH', adminEpoch_() + 1);
  if (ctx && ctx.role === 'user') withLock_(function () {
    var acc = findBy_('Accounts', 'mobile', ctx.mobile);
    if (acc) { acc.token_version += 1; update_('Accounts', acc); }
  });
}

function r_me_(ctx) {
  if (!ctx) return { role: null };
  if (ctx.role === 'admin') return { role: 'admin' };
  return { role: 'user', mobile: ctx.mobile, name: nameOf_(ctx.mobile), waiting: waiting_(ctx.mobile) };
}

// A forgotten password: the person picks a new one, and it works only after the admin approves.
function r_forgot_(ctx, a) {
  limit_('forgot', 100, 3600);
  var n = mobile_(a.mobile), p = secret_(a.password), code = randomCode_();
  return withLock_(function () {
    // The same answer either way, so nobody can find out which numbers have accounts.
    if (n !== adminMobile_() && findBy_('Accounts', 'mobile', n)) {
      var old = findBy_('Resets', 'mobile', n);
      if (old) remove_('Resets', old);
      insert_('Resets', { mobile: n, pin_hash: newHash_(p), code: code });
    }
    return { code: code };
  });
}

function r_resets_(ctx) {   // the admin's "Password request" boxes
  var from = Date.now() - RESET_DAYS_ * DAY_MS_;
  return readAll_('Resets').filter(function (r) { return parseTime_(r.created_at) > from; })
    .map(function (r) { return { mobile: r.mobile, code: r.code, created_at: r.created_at }; })
    .sort(function (x, y) { return x.created_at < y.created_at ? 1 : -1; });
}

function r_answerReset_(ctx, a) {
  var n = mobile_(a.mobile);
  withLock_(function () {
    var r = findBy_('Resets', 'mobile', n);
    if (!r || !(parseTime_(r.created_at) > Date.now() - RESET_DAYS_ * DAY_MS_)) fail_('This request is no longer there.');
    if (a.approve === true) {
      var acc = findBy_('Accounts', 'mobile', n);
      if (acc) { acc.pin_hash = r.pin_hash; acc.token_version += 1; acc.wrong_n = 0; acc.wrong_until = ''; update_('Accounts', acc); }
    }
    remove_('Resets', r);
  });
}

function r_setPin_(ctx, a) {
  var n = mobile_(a.mobile);
  if (n === adminMobile_()) fail_('This is the Kaalnadai Bazar number. Please use your own mobile number.');
  savePin_(n, a.pin);
}
