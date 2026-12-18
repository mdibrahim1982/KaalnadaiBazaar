// Posting an animal, photo access, and the admin's approve / reject. (Split from Listings.gs to keep files short.)

// ---- Posting an animal ----
function addListing_(ctx, b) {
  limit_('sell', 200, 3600);
  var known = !b.pin && ctx && ctx.role === 'user' ? ctx.mobile : null;
  if (CATEGORIES_.indexOf(b.category) < 0) fail_('Please choose the animal type.');
  if (!Array.isArray(b.photos) || !b.photos.length) fail_('Please add at least one photo.');
  if (b.photos.length > 3) fail_('Please add up to 3 photos only.');
  var photos = b.photos.map(function (p) {
    var clean = readPhoto_(p);
    if (!clean) fail_('A photo could not be read. Please add it again.');
    return clean;
  });
  if (!b.agree) fail_('Please tick the box before sending.');
  var number = known || mobile_(b.mobile);
  var row = {
    seller_name: text_(b.sellerName, 'your name'), mobile: number,
    village: text_(b.village, 'your village', { shown: true }), district: text_(b.district, 'your district', { shown: true }), category: b.category,
    breed: text_(b.breed, 'the breed', { required: false, shown: true, max: 30 }), age: text_(b.age, 'the age', { required: false, shown: true, max: 20 }),
    details: text_(b.details, 'the details', { required: false, shown: true, max: 200 }), price: rupees_(b.price, 'the price')
  };
  var pincode = String(b.pincode == null ? '' : b.pincode).trim();
  if (pincode && !/^\d{6}$/.test(pincode)) fail_('Please enter a 6-digit PIN code, or leave it empty.');
  var gps = b.lat !== undefined && b.lat !== '' && b.lat !== null && Math.abs(b.lat) <= 90 && Math.abs(b.lon) <= 180;
  row.weight = amount_(b.weight, 'the live weight', 2000);
  row.sex = ['Female', 'Male', 'Mixed'].indexOf(b.sex) >= 0 ? b.sex : '';
  row.milk = amount_(b.milk, 'the milk per day', 80);
  row.calvings = amount_(b.calvings, 'the number of calvings', 20, true);
  row.pregnant = b.pregnant ? 1 : 0; row.vaccinated = b.vaccinated ? 1 : 0;
  row.teeth = amount_(b.teeth, 'the number of teeth', 40, true);
  row.state = text_(b.state, 'the state', { required: false, shown: true, max: 30 });
  row.pincode = pincode; row.landmark = text_(b.landmark, 'the landmark', { required: false, max: 150 });
  row.lat = gps ? Number(b.lat) : ''; row.lon = gps ? Number(b.lon) : '';
  var pin = known ? '' : secret_(b.pin);

  var account = known ? null : signIn_(number, pin, true);    // makes the account on the first post
  var saved = [];
  try {
    photos.forEach(function (bytes) {
      var file = folder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', 'photo-' + Utilities.getUuid() + '.jpg'));
      saved.push(file.getId());
    });
    var id = withLock_(function () {
      row.status = 'pending'; row.sale_price = row.price; row.video_file_id = '';
      var listing = insert_('Listings', row);
      saved.forEach(function (fileId) { insert_('Photos', { listing_id: listing.id, file_id: fileId }); });
      return listing.id;
    });
    bustPublic_();
    var out = { id: id };
    if (account) out.token = makeToken_('user', number, account.token_version, USER_SESSION_MS_);
    return out;
  } catch (e) {
    saved.forEach(function (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (x) { /* ignore */ } });
    throw e;
  }
}

// ---- Who may see a private photo ----
function canSee_(ctx, listing) {
  if (listing.status === 'approved') return true;
  if (!ctx) return false;
  if (ctx.role === 'admin') return true;
  if (ctx.mobile === listing.mobile) return true;
  return readAll_('Enquiries').some(function (e) { return e.listing_id === listing.id && e.mobile === ctx.mobile; });
}

function r_photo_(ctx, a) {
  var p = findBy_('Photos', 'id', Number(a.id) || 0), l = p && findBy_('Listings', 'id', p.listing_id);
  if (!p || !l || !canSee_(ctx, l)) fail_('Photo not found.', 404);
  var bytes = DriveApp.getFileById(p.file_id).getBlob().getBytes();
  return { url: 'data:image/jpeg;base64,' + Utilities.base64Encode(bytes) };
}

// ---- Routes ----
function r_listings_(ctx) { return publicListings_(ctx && ctx.role === 'user' ? ctx.mobile : ''); }
function r_sell_(ctx, a) { return addListing_(ctx, a); }

// Admin: every animal with the private details.
function r_adminListings_() {
  var photos = readAll_('Photos');
  return readAll_('Listings').sort(function (a, b) { return b.id - a.id; }).map(function (l) {
    return { id: l.id, seller_name: l.seller_name, mobile: l.mobile, village: l.village, district: l.district, state: l.state, pincode: l.pincode,
      landmark: l.landmark, lat: l.lat, lon: l.lon, category: l.category, breed: l.breed, age: l.age, details: l.details, price: l.price,
      sale_price: l.sale_price, seller_agreed: l.seller_agreed, weight: l.weight, sex: l.sex, milk: l.milk, calvings: l.calvings,
      pregnant: l.pregnant, vaccinated: l.vaccinated, teeth: l.teeth, status: l.status, video: videoRef_(l), created_at: l.created_at,
      photos: photosOf_(l, photos) };
  });
}

// Admin: approve, reject, change the price buyers see, or write to the seller.
// Everything is checked first, so a refused change leaves nothing half done.
function r_setListing_(ctx, a) {
  var id = Number(a.id) || 0;
  withLock_(function () {
    var l = findBy_('Listings', 'id', id);
    if (!l) fail_('Listing not found.');
    var newSale = null, say = null, change = a.status !== undefined;
    if (a.salePrice !== undefined) {
      if (['pending', 'approved', 'rejected'].indexOf(l.status) < 0) fail_('The price cannot be changed now.');
      newSale = rupees_(a.salePrice, 'the selling price');
      if (newSale < (l.seller_agreed == null ? l.price : l.seller_agreed)) fail_('The selling price cannot be less than what the seller gets.');
    }
    if (a.message !== undefined || a.price !== undefined) say = adminMessage_(a.message, a.price);
    if (change) {
      var allowed = { pending: ['approved', 'rejected'], approved: ['rejected'], rejected: ['approved'] };
      if (!allowed[l.status] || allowed[l.status].indexOf(a.status) < 0) fail_('This listing cannot be changed now.');
      // Media is switched first: if Drive fails, nothing else has changed and the admin can try again.
      setMediaPublic_(l, readAll_('Photos').filter(function (p) { return p.listing_id === id; }), a.status === 'approved');
    }
    if (newSale !== null) l.sale_price = newSale;
    if (change) l.status = a.status;
    if (newSale !== null || change) update_('Listings', l);
    if (say) say_(id, null, 'admin', say.body, say.amount);
    if (change && a.status === 'rejected') {
      readAll_('Enquiries').forEach(function (e) {
        if (e.listing_id === id && ['new', 'talking', 'agreed'].indexOf(e.status) >= 0) { e.status = 'closed'; e.agreed_price = null; update_('Enquiries', e); }
      });
    }
  });
  bustPublic_();
}
