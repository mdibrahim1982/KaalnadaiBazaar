// A small pretend Google (Sheets, Properties, Cache, Lock, Utilities) so the Apps Script code can be tested on a laptop.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../apps-script');
const toBuf = (b) => Buffer.from(b.map((x) => (x + 256) % 256));
const signed = (buf) => [...buf].map((x) => (x > 127 ? x - 256 : x));

const IST = 5.5 * 3600000;
// What Google does to typed text: "2026-12-18 05:37:55" becomes a date in the Sheet's time zone; "3-4" becomes a date too.
const typed = (v) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)( (\d\d):(\d\d):(\d\d))?$/.exec(v);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[5] || 0), +(m[6] || 0), +(m[7] || 0)) - IST);
  if (/^\d{1,2}[-/]\d{1,2}$/.test(v)) return new Date(Date.UTC(2026, +v.split(/[-/]/)[0] - 1, +v.split(/[-/]/)[1]) - IST);
  return v;
};
class Sheet {
  constructor(name) { this.name = name; this.rows = []; this.maxRows = 1000; this.text = new Set(); }
  getLastRow() { let n = this.rows.length; while (n && this.rows[n - 1].every((c) => c === '')) n--; return n; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getMaxRows() { return this.maxRows; }
  appendRow(v) { this.rows[this.getLastRow()] = v.map((x) => typed(String(x))); }   // appendRow ignores the cell format
  deleteRow(n) { this.rows.splice(n - 1, 1); }
  setFrozenRows() {}
  getRange(r, c, nr = 1, nc = 1) {
    const sh = this;
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (sh.rows[r - 1 + i]?.[c - 1 + j]) ?? '')),
      setValues: (vals) => vals.forEach((row, i) => row.forEach((v, j) => {
        sh.rows[r - 1 + i] ||= []; for (let k = sh.rows[r - 1 + i].length; k < c - 1 + j; k++) sh.rows[r - 1 + i][k] = '';
        const isText = sh.text.has(`${r - 1 + i},${c - 1 + j}`);
        sh.rows[r - 1 + i][c - 1 + j] = isText ? String(v) : typed(String(v));
      })),
      setNumberFormat(f) { if (f === '@') for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) sh.text.add(`${r - 1 + i},${c - 1 + j}`); return this; },
      setFontWeight() { return this; },
    };
  }
}
class Book {
  constructor() { this.sheets = [new Sheet('Sheet1')]; }
  getId() { return 'fake-sheet'; }
  getSpreadsheetTimeZone() { return 'Asia/Kolkata'; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  insertSheet(n) { const s = new Sheet(n); this.sheets.push(s); return s; }
  getSheets() { return this.sheets; }
  deleteSheet(s) { this.sheets = this.sheets.filter((x) => x !== s); }
}

export function makeGoogle() {
  const props = {}, cache = {}, book = new Book(), files = {}, state = { now: Date.now(), locks: 0, fileN: 0, sessionN: 0 };
  const sessions = {};
  const reply = (code, { body = '', headers = {}, content = null } = {}) => ({ getResponseCode: () => code, getHeaders: () => headers,
    getContentText: () => body, getContent: () => content });
  const fetchFake = (url, o) => {
    if (!/Bearer fake-oauth-token/.test(o.headers?.Authorization || '')) return reply(401);
    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable')) {
      if (state.failUploadStart) return reply(500);
      const uri = 'https://upload.fake/session-' + (++state.sessionN);
      sessions[uri] = { size: Number(o.headers['X-Upload-Content-Length']), type: o.headers['X-Upload-Content-Type'], got: [], meta: JSON.parse(o.payload) };
      return reply(200, { headers: { Location: uri } });
    }
    if (url.startsWith('https://upload.fake/')) {
      const s = sessions[url]; if (!s) return reply(404);
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(o.headers['Content-Range']);
      if (!m || Number(m[1]) !== s.got.reduce((n, c) => n + c.length, 0)) return reply(400);
      s.got.push(toBuf(o.payload));
      const total = s.got.reduce((n, c) => n + c.length, 0);
      if (total < s.size) return reply(308);
      const id = 'file-' + (++state.fileN);
      files[id] = { id, bytes: signed(Buffer.concat(s.got)), name: s.meta.name, access: 'PRIVATE', trashed: false, type: s.type, parents: s.meta.parents };
      return reply(200, { body: JSON.stringify({ id }) });
    }
    const m = /^https:\/\/www\.googleapis\.com\/drive\/v3\/files\/([^?]+)\?alt=media$/.exec(url);
    if (m && files[m[1]]) {
      const r = /^bytes=(\d+)-(\d+)$/.exec(o.headers.Range || '');
      const bytes = files[m[1]].bytes, from = r ? +r[1] : 0, to = r ? Math.min(+r[2], bytes.length - 1) : bytes.length - 1;
      state.reads = (state.reads || 0) + 1;
      return reply(206, { content: bytes.slice(from, to + 1) });
    }
    return reply(404);
  };
  const fileApi = (id) => ({ getId: () => id, getSize: () => files[id].bytes.length, setSharing(access) { files[id].access = access; }, setTrashed(v) { files[id].trashed = v; },
    getBlob: () => ({ getBytes: () => files[id].bytes }) });
  const sandbox = {
    console, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [state.now])); } static now() { return state.now; } },
    Logger: { log() {} },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }), getActiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { if (String(v).length > 100000) throw new Error('too big'); cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (state.locks++) throw new Error('lock taken twice'); }, releaseLock() { state.locks--; } }) },
    SpreadsheetApp: { create: () => book, openById: () => book },
    DriveApp: {
      createFolder: () => ({ getId: () => 'fake-folder', setSharing() {} }),
      getFolderById: () => ({ createFile: (blob) => { const id = 'file-' + (++state.fileN); files[id] = { id, bytes: blob.getBytes(), name: blob.name, access: 'PRIVATE', trashed: false }; return fileApi(id); } }),
      getFileById: (id) => { if (id === 'fake-sheet') return { setSharing() {} }; if (!files[id]) throw new Error('No file ' + id); return fileApi(id); },
      Access: { PRIVATE: 'PRIVATE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { NONE: 'NONE', VIEW: 'VIEW' } },
    ScriptApp: { getOAuthToken: () => 'fake-oauth-token' },
    UrlFetchApp: { fetch: (url, o = {}) => fetchFake(url, o) },
    HtmlService: { createHtmlOutputFromFile: () => ({ setTitle() { return this; }, addMetaTag() { return this; } }), createHtmlOutput: () => ({ setTitle() { return this; }, addMetaTag() { return this; } }) },
    Utilities: {
      formatDate: (d, tz) => new Date(+d + (tz === 'Asia/Kolkata' ? IST : 0)).toISOString().slice(0, 19).replace('T', ' '),
      newBlob: (s) => ({ getBytes: () => signed(Buffer.from(s)), getDataAsString: () => Buffer.from(s.map ? toBuf(s) : s).toString() }),
      computeHmacSha256Signature: (v, k) => signed(crypto.createHmac('sha256', toBuf(k)).update(toBuf(v)).digest()),
      base64EncodeWebSafe: (s) => Buffer.from(s).toString('base64url'),
      base64DecodeWebSafe: (s) => signed(Buffer.from(s, 'base64url')),
      getUuid: () => crypto.randomUUID(),
    },
  };
  // Real Apps Script gives getDataAsString the bytes that base64Decode returned.
  sandbox.Utilities.newBlob = (x, type, name) => ({ name, type, getBytes: () => (typeof x === 'string' ? signed(Buffer.from(x)) : x), getDataAsString: () => (typeof x === 'string' ? x : toBuf(x).toString()) });
  sandbox.Utilities.base64Decode = (s) => { if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('bad base64'); return signed(Buffer.from(s, 'base64')); };
  sandbox.Utilities.base64Encode = (b) => toBuf(b).toString('base64');
  const ctx = vm.createContext(sandbox);
  const gsFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).sort();
  vm.runInContext(gsFiles.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n'), ctx, { filename: 'apps-script' });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    run, props, book, files, state,
    // call = what the browser does: google.script.run.api(name, token, args)
    call: (name, token, args) => JSON.parse(JSON.stringify(ctx.api(name, token, args))),
    advance: (ms) => { state.now += ms; },
  };
}
