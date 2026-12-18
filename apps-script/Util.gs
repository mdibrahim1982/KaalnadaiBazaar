// Small helpers: errors, validation (same rules and same messages as the Node version),
// time, properties and password hashing.

function fail_(message, status) {
  var e = new Error(message);
  e.isInput = true;          // safe to show to the person
  e.status = status || 400;
  throw e;
}

function prop_(key) { return PropertiesService.getScriptProperties().getProperty(key); }
function setProp_(key, value) { PropertiesService.getScriptProperties().setProperty(key, String(value)); }
function deleteProp_(key) { PropertiesService.getScriptProperties().deleteProperty(key); }

function adminMobile_() { return prop_('ADMIN_MOBILE') || DEFAULT_ADMIN_MOBILE_; }

function mobile_(v) {
  var n = String(v == null ? '' : v).replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, '');
  if (!/^[6-9]\d{9}$/.test(n)) fail_('Please enter a 10-digit mobile number.');
  return n;
}

function secret_(v) {
  var p = String(v == null ? '' : v);
  if (p.length < 4 || p.length > 30) fail_('Please enter a password of 4 or more letters or numbers.');
  return p;
}

// "yyyy-MM-dd HH:mm:ss" in UTC, so dates sort as text.
function now_() { return Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss'); }
function parseTime_(s) { return s ? Date.parse(String(s).replace(' ', 'T') + 'Z') : 0; }

function bytes_(s) { return Utilities.newBlob(s).getBytes(); }
function hex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) out += ('0' + ((bytes[i] + 256) % 256).toString(16)).slice(-2);
  return out;
}
function hmac_(valueBytes, keyBytes) { return Utilities.computeHmacSha256Signature(valueBytes, keyBytes); }
function randomHex_(chars) {
  var s = '';
  while (s.length < chars) s += Utilities.getUuid().replace(/-/g, '');
  return s.slice(0, chars);
}
function randomCode_() { return String(parseInt(randomHex_(8), 16) % 9000 + 1000); }
function sameText_(a, b) {            // takes the same time however many characters match
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Passwords are never stored. We store: version $ rounds $ salt $ hash.
// Google has no scrypt, so this repeats a keyed hash (HMAC-SHA256) with a secret "pepper" that lives only
// in Script Properties. A stolen spreadsheet alone is not enough to test guesses.
function hashRounds_() { return Number(prop_('HASH_ROUNDS')) || 1000; }
function hashWith_(secretText, salt, rounds) {
  var key = bytes_(String(prop_('PEPPER')) + ':' + salt);
  var h = hmac_(bytes_(secretText), key);
  for (var i = 1; i < rounds; i++) h = hmac_(h, key);
  return 'v1$' + rounds + '$' + salt + '$' + hex_(h);
}
function newHash_(secretText) { return hashWith_(secretText, randomHex_(32), hashRounds_()); }
function hashMatches_(secretText, stored) {
  var p = String(stored || '').split('$');
  if (p.length !== 4 || p[0] !== 'v1') return false;
  return sameText_(hashWith_(secretText, p[2], Number(p[1])), stored);
}

// Best-effort limit for the whole site (Google does not tell us the visitor's address).
function limit_(name, max, seconds) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get(name) || 0) + 1;
  if (n > max) fail_('Too many tries. Please call us or try after one hour.', 429);
  cache.put(name, String(n), seconds);
}
