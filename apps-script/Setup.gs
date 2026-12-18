// One-time setup, run by you in the Apps Script editor. Functions here can only be run by the owner.

// Google lets a web page call any function whose name has no underscore, so these check who is asking.
function assertOwner_() {
  var me = Session.getEffectiveUser().getEmail(), who = Session.getActiveUser().getEmail();
  if (!me || !who || me !== who) fail_('Only the owner can do this.', 403);
}

function setup() {
  assertOwner_();
  var log = [];
  if (!prop_('PEPPER')) { setProp_('PEPPER', randomHex_(64)); log.push('Made the secret key for passwords.'); }
  if (!prop_('TOKEN_KEY')) { setProp_('TOKEN_KEY', randomHex_(64)); log.push('Made the secret key for logins.'); }
  if (!prop_('ADMIN_MOBILE')) setProp_('ADMIN_MOBILE', DEFAULT_ADMIN_MOBILE_);
  if (!prop_('SHEET_ID')) {
    var book = SpreadsheetApp.create('Kaalnadai Bazar Data');
    DriveApp.getFileById(book.getId()).setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    setProp_('SHEET_ID', book.getId());
    log.push('Created the Google Sheet "Kaalnadai Bazar Data" (private).');
  }
  if (!prop_('FOLDER_ID')) {
    var folder = DriveApp.createFolder('Kaalnadai Bazar Media');
    folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    setProp_('FOLDER_ID', folder.getId());
    log.push('Created the Drive folder "Kaalnadai Bazar Media" (private).');
  }
  open_.ss = null;
  log = log.concat(prepareSheets_());
  log.push(applyAdminPassword_());
  log.forEach(function (l) { Logger.log(l); });
  return log;
}

// Adds any missing tab or column. Safe to run again after an update.
function prepareSheets_() {
  var book = ss_(), log = [];
  Object.keys(SCHEMA_).forEach(function (name) {
    var cols = SCHEMA_[name], sh = book.getSheetByName(name);
    if (!sh) { sh = book.insertSheet(name); log.push('Added tab ' + name + '.'); }
    var have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    var heads = cols.map(function (c) { return c[0]; });
    have.forEach(function (h, i) { if (h !== '' && h !== heads[i]) fail_('Tab ' + name + ' has an unexpected column ' + h + '. Please ask for help.', 500); });
    if (have.length < heads.length) { sh.getRange(1, 1, 1, heads.length).setValues([heads]); }
    sh.getRange(1, 1, sh.getMaxRows(), heads.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, heads.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var first = book.getSheetByName('Sheet1');
  if (first && book.getSheets().length > 1) book.deleteSheet(first);
  return log;
}

// You type ADMIN_PASSWORD into Script Properties yourself. This turns it into a scrambled hash and deletes it.
function applyAdminPassword_() {
  var p = prop_('ADMIN_PASSWORD');
  if (!p) return prop_('ADMIN_HASH') ? 'Admin password is set.' : 'Admin login is OFF. Add ADMIN_PASSWORD in Script Properties, then run setup again.';
  if (p.length < 8 || p === 'change-this-password') return 'ADMIN_PASSWORD must be 8 or more characters and not the example. It was not saved.';
  setProp_('ADMIN_HASH', newHash_(p));
  deleteProp_('ADMIN_PASSWORD');
  setProp_('ADMIN_EPOCH', adminEpoch_() + 1);
  return 'Admin password saved as a hash, and the typed copy was deleted.';
}

// Shows what is ready. Never prints a password or key.
function checkSetup() {
  assertOwner_();
  var lines = [];
  ['SHEET_ID', 'FOLDER_ID', 'PEPPER', 'TOKEN_KEY', 'ADMIN_HASH'].forEach(function (k) { lines.push((prop_(k) ? 'OK       ' : 'MISSING  ') + k); });
  if (prop_('SHEET_ID')) {
    open_.ss = null;
    Object.keys(SCHEMA_).forEach(function (n) { lines.push((ss_().getSheetByName(n) ? 'OK       tab ' : 'MISSING  tab ') + n); });
  }
  lines.forEach(function (l) { Logger.log(l); });
  return lines;
}

// How long one password check takes. Under about 0.3 seconds is good; if slower, set HASH_ROUNDS lower.
function measureHash() {
  assertOwner_();
  var start = Date.now(), r = hashRounds_();
  hashWith_('test-password', 'abc', r);
  var ms = Date.now() - start;
  Logger.log(r + ' rounds took ' + ms + ' ms.');
  return ms;
}
