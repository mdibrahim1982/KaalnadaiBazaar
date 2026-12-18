// Animals for sale: posting, the public list, photos kept in Drive, and the admin's approve / reject.

var CATEGORIES_ = ['Cows', 'Bulls', 'Goats', 'Sheep', 'Poultry'];
var MAX_PHOTO_CHARS_ = 700000;
var PUBLIC_CACHE_KEY_ = 'public-listings-v1';
var PUBLIC_CACHE_SECONDS_ = 300;

// ---- Checks (same rules and messages as the Node version) ----
function hasContact_(t) {
  return /(?:\d[^\p{L}\d]{0,3}){7,}|@|https?:|www\.|whats\s*app|wa\.me/iu.test(String(t).normalize('NFKC'));
}
function text_(v, label, o) {
  o = o || {};
  var max = o.max || 60, required = o.required !== false, t = String(v == null ? '' : v).trim();
  if (required && !t) fail_('Please enter ' + label + '.');
  if (t.length > max) fail_('Please make ' + label + ' shorter.');
  if (o.shown && hasContact_(t)) fail_('Please remove phone numbers or links from ' + label + '. Buyers contact Kaalnadai Bazar.');
  return t;
}
function amount_(v, label, max, whole) {   // an optional number such as weight: empty stays empty
  if (v === '' || v === undefined || v === null) return null;
  var n = Number(v);
  if (!(n >= 0 && n <= max) || (whole && Math.floor(n) !== n)) fail_('Please check ' + label + '.');
  return n;
}
function rupees_(v, label, min) {
  var n = Number(v);
  if (v === '' || v == null || Math.floor(n) !== n || n < (min === undefined ? 100 : min) || n > 5000000) fail_('Please enter ' + label + ' in rupees (numbers only).');
  return n;
}

// ---- Photos ----
// The browser shrinks each photo and re-draws it, which already drops GPS and phone details.
// We remove any that are left (EXIF, XMP, IPTC, comments) before saving.
function stripJpeg_(b) {
  var u = function (i) { return b[i] & 255; };
  if (b.length < 4 || u(0) !== 0xff || u(1) !== 0xd8) return null;
  var out = [b[0], b[1]], i = 2;
  while (i + 4 <= b.length && u(i) === 0xff) {
    var marker = u(i + 1);
    if (marker === 0xda) return out.concat(b.slice(i));
    var end = i + 2 + ((u(i + 2) << 8) | u(i + 3));
    if (end > b.length) return null;
    if (marker !== 0xe1 && marker !== 0xed && marker !== 0xfe) out = out.concat(b.slice(i, end));
    i = end;
  }
  return null;
}
function readPhoto_(dataUrl) {
  var prefix = 'data:image/jpeg;base64,';
  if (typeof dataUrl !== 'string' || dataUrl.length >= MAX_PHOTO_CHARS_ || dataUrl.indexOf(prefix) !== 0) return null;
  try { return stripJpeg_(Utilities.base64Decode(dataUrl.slice(prefix.length))); } catch (e) { return null; }
}
function photoUrl_(fileId) { return 'https://lh3.googleusercontent.com/d/' + fileId; }   // works only while the file is public
function folder_() { return DriveApp.getFolderById(prop_('FOLDER_ID')); }

function photosOf_(listing, all) {
  return all.filter(function (p) { return p.listing_id === listing.id; }).sort(function (a, b) { return a.id - b.id; })
    .map(function (p) { return { id: p.id, url: listing.status === 'approved' ? photoUrl_(p.file_id) : null }; });
}

// Approved animals' media is readable by anyone with the link; everything else stays private.
function setMediaPublic_(listing, photoRows, isPublic) {
  var access = isPublic ? DriveApp.Access.ANYONE_WITH_LINK : DriveApp.Access.PRIVATE;
  var permission = isPublic ? DriveApp.Permission.VIEW : DriveApp.Permission.NONE;
  var ids = photoRows.map(function (p) { return p.file_id; });
  if (listing.video_file_id) ids.push(listing.video_file_id);
  ids.forEach(function (id) { DriveApp.getFileById(id).setSharing(access, permission); });
}

// ---- Public list ----
function bustPublic_() { try { CacheService.getScriptCache().remove(PUBLIC_CACHE_KEY_); } catch (e) { /* not important */ } }

function approvedRows_() {
  var cache = CacheService.getScriptCache(), hit = cache.get(PUBLIC_CACHE_KEY_);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* rebuild below */ } }
  var photos = readAll_('Photos');
  var rows = readAll_('Listings').filter(function (l) { return l.status === 'approved'; }).sort(function (a, b) { return b.id - a.id; })
    .map(function (l) {
      return { id: l.id, category: l.category, breed: l.breed, age: l.age, details: l.details, village: l.village, district: l.district, state: l.state,
        weight: l.weight, sex: l.sex, milk: l.milk, calvings: l.calvings, pregnant: l.pregnant, vaccinated: l.vaccinated, teeth: l.teeth,
        video: videoRef_(l), price: l.price, sale_price: l.sale_price, mobile: l.mobile, photos: photosOf_(l, photos) };
    });
  try { cache.put(PUBLIC_CACHE_KEY_, JSON.stringify(rows), PUBLIC_CACHE_SECONDS_); } catch (e) { /* too big for the cache: fine, just slower */ }
  return rows;
}

// Only these fields are ever public: no seller name, no mobile.
// Buyers see the admin's selling price. A seller looking at their own animal sees only their own price.
function publicListings_(viewer) {
  var asked = {};
  if (viewer) readAll_('Enquiries').forEach(function (e) { if (e.mobile === viewer && e.status !== 'closed') asked[e.listing_id] = true; });
  return approvedRows_().map(function (l) {
    var mine = !!viewer && l.mobile === viewer;
    return { id: l.id, category: l.category, breed: l.breed, age: l.age, details: l.details, village: l.village, district: l.district, state: l.state,
      weight: l.weight, sex: l.sex, milk: l.milk, calvings: l.calvings, pregnant: l.pregnant, vaccinated: l.vaccinated, teeth: l.teeth,
      video: l.video, price: mine ? l.price : l.sale_price, mine: mine, asked: !!asked[l.id], photos: l.photos };
  });
}
