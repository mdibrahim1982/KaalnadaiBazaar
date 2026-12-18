// One short video per animal (15 seconds at most), added by its seller before approval.
//
// Google Apps Script cannot receive a big file in one go, so the phone sends it in pieces:
//   videoStart  -> asks Drive for an upload session
//   videoChunk  -> sends one piece at a time (about 1.5 MB each); the last one finishes the upload
// Before sending, the phone wipes location and other tags inside the video. When the upload is done, this
// code checks the file again by reading only its headers: it must be an MP4/MOV, 15 seconds at most, and clean.

var MAX_VIDEO_BYTES_ = 40 * 1024 * 1024;
var VIDEO_CHUNK_ = 1572864;                  // 6 x 256 KB. Drive wants every piece except the last to be a multiple of 256 KB.
var MAX_VIDEO_SECONDS_ = 15.9;
var VIDEO_TYPES_ = ['video/mp4', 'video/quicktime'];
var VIDEO_UNREADABLE_ = 'This video could not be read. Please choose an MP4 or MOV video from your phone.';

function driveAuth_() { return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }; }
function videoPreviewUrl_(fileId) { return 'https://drive.google.com/file/d/' + fileId + '/preview'; }
// What the screens get: nothing, or a link when the video is public (approved), or a marker that it is private.
function videoRef_(l) { return l.video_file_id ? { url: l.status === 'approved' ? videoPreviewUrl_(l.video_file_id) : null } : null; }

// ---- Reading a video's headers straight from Drive (only a few bytes at a time) ----
function rangeBytes_(fileId, from, to) {
  var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media', {
    headers: { Authorization: driveAuth_().Authorization, Range: 'bytes=' + from + '-' + to }, muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code !== 206 && code !== 200) fail_(VIDEO_UNREADABLE_);
  return res.getContent();
}
function b8_(b, i) { return b[i] & 255; }
function u32_(b, i) { return b8_(b, i) * 16777216 + (b8_(b, i + 1) << 16) + (b8_(b, i + 2) << 8) + b8_(b, i + 3); }
function u64_(b, i) { return u32_(b, i) * 4294967296 + u32_(b, i + 4); }
function type4_(b, i) { return String.fromCharCode(b8_(b, i), b8_(b, i + 1), b8_(b, i + 2), b8_(b, i + 3)); }

// Looks inside moov for the length, and for tags that should have been wiped. Returns { seconds, dirty }.
function readMoov_(b, start, end, out) {
  for (var i = start; i + 8 <= end;) {
    var size = u32_(b, i), head = 8, type = type4_(b, i + 4);
    if (size === 1 && i + 16 <= end) { size = u64_(b, i + 8); head = 16; }
    if (size === 0) size = end - i;
    if (size < head || i + size > end) return;
    if (type === 'udta' || type === 'meta' || type === 'uuid') out.dirty = true;
    else if (type === 'trak' || type === 'mdia') readMoov_(b, i + head, i + size, out);
    else if (type === 'mvhd') {
      var body = i + head, long = b8_(b, body) === 1;
      var scale = u32_(b, body + (long ? 20 : 12)), length = long ? u64_(b, body + 24) : u32_(b, body + 16);
      if (scale) out.seconds = length / scale;
    }
    i += size;
  }
}

// Walks the top-level boxes of the file in Drive. Returns the length in seconds, or fails with a clear message.
function checkStoredVideo_(fileId, total) {
  var pos = 0, steps = 0, out = { seconds: null, dirty: false }, isVideo = false;
  while (pos + 8 <= total && steps++ < 500) {
    var h = rangeBytes_(fileId, pos, Math.min(pos + 15, total - 1)), size = u32_(h, 0), head = 8, type = type4_(h, 4);
    if (size === 1 && h.length >= 16) { size = u64_(h, 8); head = 16; }
    if (size === 0) size = total - pos;
    if (size < head || pos + size > total) fail_(VIDEO_UNREADABLE_);
    if (type === 'ftyp') isVideo = true;
    else if (type === 'udta' || type === 'meta' || type === 'uuid') out.dirty = true;
    else if (type === 'moov') {
      if (size > 4 * 1024 * 1024) fail_(VIDEO_UNREADABLE_);
      var m = rangeBytes_(fileId, pos + head, pos + size - 1);
      readMoov_(m, 0, m.length, out);
    }
    pos += size;
  }
  if (!isVideo || !(out.seconds > 0)) fail_(VIDEO_UNREADABLE_);
  if (out.seconds > MAX_VIDEO_SECONDS_) fail_('The video is longer than 15 seconds. Please record a shorter one.');
  if (out.dirty) fail_('This video still has location details inside it. Please choose it again.');
  return out.seconds;
}

// ---- Routes ----
function ownPendingListing_(ctx, id) {
  var l = findBy_('Listings', 'id', Number(id) || 0);
  if (!l || l.mobile !== ctx.mobile) fail_('Animal not found.');
  if (l.status !== 'pending') fail_('A video can be added only before the animal is approved.');
  return l;
}
function sessionKey_(ctx, id) { return 'video-' + ctx.mobile + '-' + (Number(id) || 0); }

function r_videoStart_(ctx, a) {
  limit_('video', 200, 3600);
  ownPendingListing_(ctx, a.id);
  var size = Number(a.size), type = String(a.type);
  if (VIDEO_TYPES_.indexOf(type) < 0 || !(size > 0) || Math.floor(size) !== size) fail_(VIDEO_UNREADABLE_);
  if (size > MAX_VIDEO_BYTES_) fail_('This video is over 40 MB. Record at a lower quality (720p) and try again.');
  var res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: driveAuth_().Authorization, 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: 'video-' + Utilities.getUuid() + (type === 'video/quicktime' ? '.mov' : '.mp4'), parents: [prop_('FOLDER_ID')], mimeType: type })
  });
  var where = res.getResponseCode() === 200 ? (res.getHeaders().Location || res.getHeaders().location) : null;
  if (!where) fail_('The video did not upload. Check your internet and try again.');
  CacheService.getScriptCache().put(sessionKey_(ctx, a.id), JSON.stringify({ uri: where, size: size, type: type, next: 0 }), 3600);
  return { chunk: VIDEO_CHUNK_ };
}

function r_videoChunk_(ctx, a) {
  var cache = CacheService.getScriptCache(), key = sessionKey_(ctx, a.id), raw = cache.get(key);
  if (!raw) fail_('The video upload stopped. Please choose the video again.');
  var s = JSON.parse(raw), l = ownPendingListing_(ctx, a.id);
  var bytes; try { bytes = Utilities.base64Decode(String(a.data)); } catch (e) { fail_('The video did not upload. Check your internet and try again.'); }
  var offset = Number(a.offset), last = offset + bytes.length === s.size;
  if (offset !== s.next) fail_('The video upload stopped. Please choose the video again.');
  if (!bytes.length || bytes.length > VIDEO_CHUNK_ || (!last && bytes.length % 262144 !== 0) || offset + bytes.length > s.size) fail_('The video did not upload. Check your internet and try again.');
  var res = UrlFetchApp.fetch(s.uri, {
    method: 'put', contentType: s.type, payload: bytes, muteHttpExceptions: true,
    headers: { Authorization: driveAuth_().Authorization, 'Content-Range': 'bytes ' + offset + '-' + (offset + bytes.length - 1) + '/' + s.size }
  });
  var code = res.getResponseCode();
  if (code === 308) { s.next = offset + bytes.length; cache.put(key, JSON.stringify(s), 3600); return { next: s.next, done: false }; }
  cache.remove(key);
  if (code !== 200 && code !== 201) fail_('The video did not upload. Check your internet and try again.');
  return finishVideo_(l, JSON.parse(res.getContentText()).id, s.size);
}

function finishVideo_(l, fileId, size) {
  try { checkStoredVideo_(fileId, size); }
  catch (e) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (x) { /* ignore */ } throw e; }
  withLock_(function () {
    var fresh = findBy_('Listings', 'id', l.id), old = fresh.video_file_id;
    if (fresh.status !== 'pending') { DriveApp.getFileById(fileId).setTrashed(true); fail_('A video can be added only before the animal is approved.'); }
    fresh.video_file_id = fileId; update_('Listings', fresh);
    if (old) { try { DriveApp.getFileById(old).setTrashed(true); } catch (x) { /* already gone */ } }
  });
  bustPublic_();
  return { done: true };
}

// Admin: take a video off an animal.
function r_removeVideo_(ctx, a) {
  withLock_(function () {
    var l = findBy_('Listings', 'id', Number(a.id) || 0);
    if (!l) fail_('Listing not found.');
    if (l.video_file_id) { try { DriveApp.getFileById(l.video_file_id).setTrashed(true); } catch (x) { /* already gone */ } }
    l.video_file_id = ''; update_('Listings', l);
  });
  bustPublic_();
}

// A private video (not approved yet) is read in pieces by the admin or the seller. Approved videos play from Drive directly.
function r_videoPart_(ctx, a) {
  var l = findBy_('Listings', 'id', Number(a.id) || 0);
  if (!l || !l.video_file_id || !ctx || !(ctx.role === 'admin' || ctx.mobile === l.mobile)) fail_('Video not found.', 404);
  var total = DriveApp.getFileById(l.video_file_id).getSize(), part = Math.max(0, Number(a.part) || 0), from = part * VIDEO_CHUNK_;
  if (from >= total) fail_('Video not found.', 404);
  var bytes = rangeBytes_(l.video_file_id, from, Math.min(from + VIDEO_CHUNK_, total) - 1);
  return { total: total, parts: Math.ceil(total / VIDEO_CHUNK_), data: Utilities.base64Encode(bytes) };
}
