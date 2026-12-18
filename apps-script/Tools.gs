// The admin's Tools tab: test data. Test people have a name starting "TEST " and a number from 6000000001 to 6000000009.

var TEST_PASSWORD_ = 'test1234';
function isTestNumber_(m) { return /^60000000(0[1-9])$/.test(String(m)); }

function testRows_() {
  var listings = readAll_('Listings').filter(function (l) { return isTestNumber_(l.mobile) && l.seller_name.indexOf('TEST ') === 0; });
  var ids = {}; listings.forEach(function (l) { ids[l.id] = true; });
  var enquiries = readAll_('Enquiries').filter(function (e) { return ids[e.listing_id] || (isTestNumber_(e.mobile) && e.buyer_name.indexOf('TEST ') === 0); });
  var real = readAll_('Enquiries').filter(function (e) { return ids[e.listing_id] && !(isTestNumber_(e.mobile) && e.buyer_name.indexOf('TEST ') === 0); }).length;
  return { listings: listings, enquiries: enquiries, real: real, ids: ids };
}

function r_testData_() {
  var f = testRows_();
  return { animals: f.listings.length, enquiries: f.enquiries.length, realEnquiriesOnTestAnimals: f.real };
}

function r_addTestData_(ctx) {
  if (testRows_().listings.length) fail_('Test data is already there. Remove it first.');
  var photo = function (type) { return 'data:image/jpeg;base64,' + TEST_PHOTOS_[type.toLowerCase()]; };
  var animal = function (n, name, category, price, village, district, more) {
    var b = { sellerName: 'TEST ' + name, mobile: '600000000' + n, pin: TEST_PASSWORD_, category: category, price: price, village: village, district: district,
      state: 'Tamil Nadu', photos: [photo(category)], agree: true };
    Object.keys(more || {}).forEach(function (k) { b[k] = more[k]; });
    return addListing_(null, b).id;
  };
  var cow = animal(1, 'Murugan', 'Cows', 45000, 'Omalur', 'Salem', { weight: 320, sex: 'Female', milk: 8, vaccinated: true, age: '4' });
  var bull = animal(2, 'Selvam', 'Bulls', 60000, 'Kangeyam', 'Tiruppur', { weight: 420, sex: 'Male', age: '3' });
  var goat = animal(3, 'Lakshmi', 'Goats', 9000, 'Harur', 'Dharmapuri', { weight: 28, sex: 'Female' });
  var sheep = animal(1, 'Murugan', 'Sheep', 8000, 'Omalur', 'Salem', { weight: 30 });
  var hen = animal(3, 'Lakshmi', 'Poultry', 600, 'Harur', 'Dharmapuri', { weight: 2 });
  animal(2, 'Selvam', 'Cows', 38000, 'Kangeyam', 'Tiruppur', {});   // left waiting for approval
  [[cow, 50000], [bull, 66000], [goat, 10500], [sheep, 9200], [hen, 750]].forEach(function (p) { r_setListing_(ctx, { id: p[0], status: 'approved', salePrice: p[1] }); });
  var enquire = function (listingId, n, name, offer) { return r_enquire_(null, { listingId: listingId, name: 'TEST ' + name, mobile: '600000000' + n, pin: TEST_PASSWORD_, offer: offer }).id; };
  r_setEnquiry_(ctx, { id: enquire(cow, 4, 'Kumar', 47000), price: 49000 });
  r_setEnquiry_(ctx, { id: enquire(bull, 5, 'Ravi', 64000), status: 'booked', buyerPrice: 65000, sellerPrice: 59000 });
  var sold = enquire(goat, 4, 'Kumar', 10000);
  r_setEnquiry_(ctx, { id: sold, status: 'booked', buyerPrice: 10000, sellerPrice: 8800 });
  r_completeSale_(ctx, { id: sold, price: 10000, sellerAmount: 8800 });
  return { ok: true };
}

function r_removeTestData_() {
  var f = testRows_();
  var busy = readAll_('Enquiries').filter(function (e) { return !f.ids[e.listing_id] && isTestNumber_(e.mobile) && e.buyer_name.indexOf('TEST ') === 0 && (e.status === 'booked' || e.status === 'completed'); });
  if (busy.length) fail_('A test buyer has booked or bought a real animal. Cancel that booking on the Admin page first. Nothing was removed.');
  // A copy of the whole Sheet is saved first (in My Drive), so nothing is lost by mistake.
  try { DriveApp.getFileById(prop_('SHEET_ID')).makeCopy('Kaalnadai Bazar backup before removing test data ' + now_()); } catch (e) { /* the removal still goes ahead */ }
  withLock_(function () {
    var enq = {}; f.enquiries.forEach(function (e) { enq[e.id] = true; });
    var files = [];
    // delete from the bottom up, so row numbers stay right
    var drop = function (name, test) { readAll_(name).filter(test).sort(function (a, b) { return b._row - a._row; }).forEach(function (r) { remove_(name, r); }); };
    drop('Sales', function (s) { return f.ids[s.listing_id] || enq[s.enquiry_id]; });
    drop('Chats', function (c) { return f.ids[c.listing_id] || enq[c.enquiry_id]; });
    drop('Enquiries', function (e) { return enq[e.id]; });
    readAll_('Photos').forEach(function (p) { if (f.ids[p.listing_id]) files.push(p.file_id); });
    f.listings.forEach(function (l) { if (l.video_file_id) files.push(l.video_file_id); });
    drop('Photos', function (p) { return f.ids[p.listing_id]; });
    drop('Listings', function (l) { return f.ids[l.id]; });
    var inUse = {}; readAll_('Listings').forEach(function (l) { inUse[l.mobile] = true; }); readAll_('Enquiries').forEach(function (e) { inUse[e.mobile] = true; });
    drop('Accounts', function (a) { return isTestNumber_(a.mobile) && !inUse[a.mobile]; });
    drop('Resets', function (r) { return isTestNumber_(r.mobile); });
    files.forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* already gone */ } });
  });
  bustPublic_();
  return { ok: true };
}
