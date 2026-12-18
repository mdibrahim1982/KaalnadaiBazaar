// Google Sheets as the database. One tab per table (see SCHEMA_ in Config.gs).
// Always change data inside withLock_, so two people cannot book the same animal.

var open_ = { ss: null, depth: 0, lock: null };

function ss_() {
  if (!open_.ss) {
    var id = prop_('SHEET_ID');
    if (!id) fail_('Setup is not finished. Run setup in the Apps Script editor.', 500);
    open_.ss = SpreadsheetApp.openById(id);
  }
  return open_.ss;
}
function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s) fail_('Setup is not finished. Run setup in the Apps Script editor.', 500);
  return s;
}
function columns_(name) { return SCHEMA_[name]; }
function colIndex_(name, col) {
  var cols = columns_(name);
  for (var i = 0; i < cols.length; i++) if (cols[i][0] === col) return i;
  throw new Error('No column ' + col + ' in ' + name);
}

// Google Sheets sometimes turns text that looks like a date into a real date. If that ever happens, this puts back the
// exact text that was typed in (the Sheet shows it in its own time zone), so times never shift.
function plainText_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  }
  return String(v);
}

function fromRow_(name, values, rowNumber) {
  var cols = columns_(name), o = { _row: rowNumber };
  for (var i = 0; i < cols.length; i++) {
    var v = values[i];
    if (v === '' || v == null) o[cols[i][0]] = cols[i][1] === 'int' ? null : '';
    else o[cols[i][0]] = cols[i][1] === 'int' ? Number(v) : plainText_(v);
  }
  return o;
}
function toRow_(name, o) {
  return columns_(name).map(function (c) { return o[c[0]] == null ? '' : String(o[c[0]]); });
}

function readAll_(name) {
  var sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, columns_(name).length).getValues().map(function (v, i) { return fromRow_(name, v, i + 2); });
}
// Finds one row by reading only the one column.
function findBy_(name, col, value) {
  var sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return null;
  var keys = sh.getRange(2, colIndex_(name, col) + 1, last - 1, 1).getValues(), want = String(value);
  for (var i = keys.length - 1; i >= 0; i--) {
    if (String(keys[i][0]) === want) {
      return fromRow_(name, sh.getRange(i + 2, 1, 1, columns_(name).length).getValues()[0], i + 2);
    }
  }
  return null;
}
function insert_(name, o) {
  var sh = sheet_(name), cols = columns_(name);
  if (cols[0][0] === 'id' && o.id == null) {
    var last = sh.getLastRow(), top = 0;
    if (last >= 2) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { top = Math.max(top, Number(r[0]) || 0); });
    o.id = top + 1;
  }
  if (cols.some(function (c) { return c[0] === 'created_at'; }) && !o.created_at) o.created_at = now_();
  writeRow_(sh, sh.getLastRow() + 1, name, o);
  return o;
}
function update_(name, o) {   // o must come from readAll_ or findBy_
  writeRow_(sheet_(name), o._row, name, o);
  return o;
}
// The cells are set to "plain text" right before writing, so Google keeps every value exactly as typed
// (no dates made out of "3-4", no lost leading zeros, no formulas).
function writeRow_(sh, rowNumber, name, o) {
  sh.getRange(rowNumber, 1, 1, columns_(name).length).setNumberFormat('@').setValues([toRow_(name, o)]);
}
function remove_(name, o) { sheet_(name).deleteRow(o._row); }

function withLock_(fn) {
  if (open_.depth === 0) { open_.lock = LockService.getScriptLock(); open_.lock.waitLock(20000); }
  open_.depth++;
  try { return fn(); }
  finally { open_.depth--; if (open_.depth === 0) open_.lock.releaseLock(); }
}
