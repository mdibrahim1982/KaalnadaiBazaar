import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.js';

function ready() {
  const g = makeGoogle();
  g.props.HASH_ROUNDS = '20';
  g.props.ADMIN_PASSWORD = 'admin-secret-1';
  g.run('setup()');
  g.admin = () => g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  return g;
}
// A tiny JPEG with a fake GPS block (APP1) and a comment, like a phone photo.
const jpegBytes = (extra = true) => {
  const seg = (marker, body) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const gps = [...Buffer.from('Exif\0\0GPS-13.08N-80.27E')];
  return Buffer.from([0xff, 0xd8, ...seg(0xe0, [...Buffer.from('JFIF\0')]), ...(extra ? seg(0xe1, gps) : []), ...(extra ? seg(0xfe, [...Buffer.from('my phone')]) : []),
    ...seg(0xda, [1, 2, 3]), 9, 9, 9, 0xff, 0xd9]);
};
const photo = (extra) => 'data:image/jpeg;base64,' + jpegBytes(extra).toString('base64');
const form = (o = {}) => ({ sellerName: 'Syed Ali', mobile: '9843788169', pin: 'bull1234', village: 'Karur', district: 'Karur', category: 'Bulls',
  photos: [photo()], price: '25000', breed: 'Kangayam', age: '3 years', details: 'Strong and healthy', weight: '420', sex: 'Male', agree: true, ...o });

test('a new seller posts: account is made, token returned, animal waits for approval, photos stay private', () => {
  const g = ready();
  const r = g.call('sell', '', form());
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.id, 1);
  assert.equal(g.call('me', r.data.token).data.mobile, '9843788169');
  assert.equal(g.call('listings', '').data.length, 0, 'not public until approved');
  assert.ok(Object.values(g.files).every((f) => f.access === 'PRIVATE'));
  const text = JSON.stringify(g.book.sheets.map((s) => s.rows));
  assert.ok(!text.includes('bull1234'));
});

test('photo metadata (GPS, comments) is removed before saving to Drive', () => {
  const g = ready();
  g.call('sell', '', form());
  const saved = Buffer.from(Object.values(g.files)[0].bytes.map((x) => (x + 256) % 256));
  assert.ok(!saved.includes('GPS-13'), 'GPS gone');
  assert.ok(!saved.includes('my phone'), 'comment gone');
  assert.ok(saved.includes('JFIF'), 'picture data kept');
  assert.equal(saved.at(-1), 0xd9);
});

test('a logged-in seller posts again without typing mobile or password', () => {
  const g = ready();
  const token = g.call('sell', '', form()).data.token;
  const again = g.call('sell', token, form({ mobile: '', pin: '', sellerName: 'Syed Ali' }));
  assert.equal(again.ok, true, again.error);
  assert.equal(again.data.token, undefined);
  assert.equal(g.book.getSheetByName('Listings').rows[2][2], '9843788169');
});

test('wrong password for an existing seller posts nothing and saves no photo', () => {
  const g = ready();
  g.call('sell', '', form());
  const filesBefore = Object.keys(g.files).length;
  const r = g.call('sell', '', form({ pin: 'wrong-one' }));
  assert.equal(r.error, 'Wrong password for this mobile number. Forgot it? Call Kaalnadai Bazar.');
  assert.equal(Object.keys(g.files).length, filesBefore);
  assert.equal(g.book.getSheetByName('Listings').rows.length, 2);
});

test('the same checks and messages as the Node version', () => {
  const g = ready();
  const err = (o) => g.call('sell', '', form(o)).error;
  assert.equal(err({ category: 'Dogs' }), 'Please choose the animal type.');
  assert.equal(err({ photos: [] }), 'Please add at least one photo.');
  assert.equal(err({ photos: [photo(), photo(), photo(), photo()] }), 'Please add up to 3 photos only.');
  assert.equal(err({ photos: ['data:image/png;base64,AAAA'] }), 'A photo could not be read. Please add it again.');
  assert.equal(err({ photos: ['data:image/jpeg;base64,@@@@'] }), 'A photo could not be read. Please add it again.');
  assert.equal(err({ photos: ['data:image/jpeg;base64,' + 'A'.repeat(700000)] }), 'A photo could not be read. Please add it again.');
  assert.equal(err({ agree: false }), 'Please tick the box before sending.');
  assert.equal(err({ sellerName: '' }), 'Please enter your name.');
  assert.equal(err({ village: 'call 98437 88169' }), 'Please remove phone numbers or links from your village. Buyers contact Kaalnadai Bazar.');
  assert.equal(err({ details: 'whatsapp me' }), 'Please remove phone numbers or links from the details. Buyers contact Kaalnadai Bazar.');
  assert.equal(err({ price: '50' }), 'Please enter the price in rupees (numbers only).');
  assert.equal(err({ price: '12.5' }), 'Please enter the price in rupees (numbers only).');
  assert.equal(err({ pincode: '12' }), 'Please enter a 6-digit PIN code, or leave it empty.');
  assert.equal(err({ weight: '99999' }), 'Please check the live weight.');
  assert.equal(err({ calvings: '1.5' }), 'Please check the number of calvings.');
  assert.equal(err({ pin: 'ab' }), 'Please enter a password of 4 or more letters or numbers.');
  assert.equal(err({ mobile: '123' }), 'Please enter a 10-digit mobile number.');
  assert.equal(g.book.getSheetByName('Listings').rows.length, 1, 'nothing was saved');
});

test('approve: public list hides seller details, photos become public; price rules; seller sees own price', () => {
  const g = ready();
  const seller = g.call('sell', '', form({ village: 'Karur', pincode: '639001', landmark: 'near temple', lat: '10.95', lon: '78.08' })).data.token;
  const admin = g.admin();
  const all = g.call('adminListings', admin).data;
  assert.equal(all[0].status, 'pending');
  assert.equal(all[0].landmark, 'near temple');
  assert.equal(all[0].photos[0].url, null);
  assert.equal(g.call('setListing', admin, { id: 1, salePrice: 20000 }).error, 'The selling price cannot be less than what the seller gets.');
  assert.equal(g.call('setListing', admin, { id: 1, salePrice: 28000, status: 'approved' }).ok, true);
  assert.ok(Object.values(g.files).every((f) => f.access === 'ANYONE_WITH_LINK'));
  const pub = g.call('listings', '').data;
  assert.equal(pub.length, 1);
  assert.equal(pub[0].price, 28000);
  assert.match(pub[0].photos[0].url, /^https:\/\/lh3\.googleusercontent\.com\/d\/file-1$/);
  const shown = JSON.stringify(pub);
  for (const secret of ['Syed Ali', '9843788169', 'near temple', '639001', '10.95', 'sale_price', 'mobile']) assert.ok(!shown.includes(secret), secret);
  assert.equal(g.call('listings', seller).data[0].price, 25000, 'seller sees only their own price');
  assert.equal(g.call('listings', seller).data[0].mine, true);
  assert.equal(g.call('setListing', admin, { id: 1, status: 'approved' }).error, 'This listing cannot be changed now.');
});

test('reject after approval makes photos private again and removes it from the list at once', () => {
  const g = ready();
  g.call('sell', '', form());
  const admin = g.admin();
  g.call('setListing', admin, { id: 1, status: 'approved' });
  assert.equal(g.call('listings', '').data.length, 1);       // fills the cache
  g.call('setListing', admin, { id: 1, status: 'rejected' });
  assert.equal(g.call('listings', '').data.length, 0, 'cache cleared');
  assert.ok(Object.values(g.files).every((f) => f.access === 'PRIVATE'));
  assert.equal(g.call('setListing', admin, { id: 1, status: 'approved' }).ok, true, 'can be approved again');
});

test('private photos: only the admin and the owner can open them; approved ones are open to all', () => {
  const g = ready();
  const owner = g.call('sell', '', form()).data.token;
  const other = g.call('sell', '', form({ mobile: '9000000001', sellerName: 'Other' })).data.token;
  const admin = g.admin();
  assert.match(g.call('photo', owner, { id: 1 }).data.url, /^data:image\/jpeg;base64,/);
  assert.match(g.call('photo', admin, { id: 1 }).data.url, /^data:image\/jpeg;base64,/);
  assert.equal(g.call('photo', other, { id: 1 }).error, 'Photo not found.');
  assert.equal(g.call('photo', '', { id: 1 }).error, 'Photo not found.');
  assert.equal(g.call('photo', admin, { id: 99 }).error, 'Photo not found.');
  g.call('setListing', admin, { id: 1, status: 'approved' });
  assert.equal(g.call('photo', '', { id: 1 }).ok, true);
});

test('only the admin can approve or see all listings', () => {
  const g = ready();
  const seller = g.call('sell', '', form()).data.token;
  for (const [name, args] of [['setListing', { id: 1, status: 'approved' }], ['adminListings', {}]]) {
    assert.equal(g.call(name, seller, args).ok, false);
    assert.equal(g.call(name, '', args).ok, false);
  }
  assert.equal(g.call('listings', '').data.length, 0);
});

test('closing a listing on reject also closes its open enquiries', () => {
  const g = ready();
  g.call('sell', '', form());
  const admin = g.admin();
  g.call('setListing', admin, { id: 1, status: 'approved' });
  g.run("insert_('Enquiries', { listing_id: 1, buyer_name: 'B', mobile: '9000000002', offer: 20000, transport: 0, place: 'Salem', status: 'talking', notes: '' })");
  g.run("insert_('Enquiries', { listing_id: 1, buyer_name: 'C', mobile: '9000000003', offer: 20000, transport: 0, place: 'Salem', status: 'booked', notes: '' })");
  g.call('setListing', admin, { id: 1, status: 'rejected' });
  const rows = g.book.getSheetByName('Enquiries').rows;
  assert.equal(rows[1][7], 'closed');
  assert.equal(rows[2][7], 'booked');
});

test('Sheets turning text into dates cannot shift times or damage values', () => {
  const g = ready();
  // "3-4" would become a date, and a date-like text would shift by the Sheet time zone, if cells were not kept as plain text
  const seller = g.call('sell', '', form({ age: '3-4', details: '12-18' })).data.token;
  assert.equal(g.call('adminListings', g.admin()).data[0].age, '3-4');
  assert.equal(g.call('adminListings', g.admin()).data[0].details, '12-18');
  assert.match(g.call('adminListings', g.admin()).data[0].created_at, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  // rows already damaged by an older version are put back exactly: here a date cell written by Google in the Sheet's own time zone
  const sheet = g.book.getSheetByName('Listings');
  const col = 26;                                   // created_at
  const written = sheet.rows[1][col];
  sheet.rows[1][col] = new Date(Date.UTC(2026, 11, 18, 5, 37, 55) - 5.5 * 3600000);
  assert.equal(g.call('adminListings', g.admin()).data[0].created_at, '2026-12-18 05:37:55');
  assert.ok(written);
  assert.equal(g.call('me', seller).data.name, 'Syed Ali');
});

test('the 5-wrong-passwords lock still works when Google has turned the time into a date', () => {
  const g = ready();
  g.run("signIn_('9843788169', 'bull1234', true)");
  for (let i = 0; i < 5; i++) g.call('login', '', { mobile: '9843788169', password: 'bad' + i });
  const acc = g.book.getSheetByName('Accounts');
  const text = acc.rows[1][4];                      // wrong_until, e.g. 2026-12-18 06:00:00
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(text);
  acc.rows[1][4] = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 5.5 * 3600000);
  assert.equal(g.call('login', '', { mobile: '9843788169', password: 'bull1234' }).error, 'Too many wrong PINs. Try after one hour or call us.');
});
