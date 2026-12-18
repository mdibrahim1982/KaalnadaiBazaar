// Enquiries and the private messages between Kaalnadai Bazar and each buyer or seller.
// A buyer never sees the seller, and a seller never sees the buyer: every chat is with the admin.

var OPEN_ = ['new', 'talking', 'agreed'];
// A booking is final. These are the only reasons to cancel one.
var CANCEL_ = ['the buyer did not pay or backed out', 'the animal is sick, has died or is not as described'];

// Indian digit grouping, like the Node version: 1234567 -> 12,34,567
function money_(n) {
  var s = String(Math.floor(Number(n)));
  if (s.length > 3) s = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3);
  return '\u20B9' + s;
}

function chatRows_() { return readAll_('Chats').sort(function (a, b) { return a.id - b.id; }); }
function msg_(c) { return { sender: c.sender, text: c.text, price: c.price, created_at: c.created_at }; }
function buyerChat_(rows, enquiryId) { return rows.filter(function (c) { return c.enquiry_id === enquiryId; }).map(msg_); }
function sellerChat_(rows, listingId) { return rows.filter(function (c) { return c.listing_id === listingId && c.enquiry_id === null; }).map(msg_); }
function say_(listingId, enquiryId, sender, body, price) {
  insert_('Chats', { listing_id: listingId, enquiry_id: enquiryId, sender: sender, text: body, price: price });
}
// The price Kaalnadai Bazar last gave this person, if any.
function adminPrice_(chat) {
  for (var i = chat.length - 1; i >= 0; i--) if (chat[i].sender === 'admin' && chat[i].price) return chat[i].price;
  return null;
}
function needsReply_(chat) { return chat.length > 0 && chat[chat.length - 1].sender !== 'admin'; }

// A message from the admin to one person.
function adminMessage_(message, price) {
  var body = String(message == null ? '' : message).trim().slice(0, 300);
  var amount = price ? rupees_(price, 'the price') : null;
  if (!body && !amount) fail_('Type a message or a price.');
  return { body: body, amount: amount };
}

// A message from a buyer or seller to Kaalnadai Bazar, or their "yes" to the price it offered.
function reply_(chat, b, listingId, enquiryId, role) {
  if (b.action === 'accept') {
    var offered = adminPrice_(chat);
    if (!offered || Number(b.price) !== offered) fail_('The price has changed. Please check and try again.');
    say_(listingId, enquiryId, role, 'I agree to ' + money_(offered) + '.', null);
    return offered;
  }
  if (b.action !== 'send') fail_('Unknown action.');
  var message = text_(b.text, 'your message', { required: false, max: 300 });
  var amount = b.price ? rupees_(b.price, 'the price') : null;
  if (!message && !amount) fail_('Type a message or a price.');
  if (chat.length >= 200) fail_('Too many messages. Please call Kaalnadai Bazar.');
  say_(listingId, enquiryId, role, message, amount);
  return null;
}

// ---- Buyer asks about an animal ----
function r_enquire_(ctx, b) {
  limit_('enquiry', 300, 3600);
  if (ctx && ctx.role === 'admin') fail_('The admin cannot send enquiries.');
  var known = !b.pin && ctx && ctx.role === 'user' ? ctx.mobile : null;
  var l = findBy_('Listings', 'id', Number(b.listingId) || 0);
  if (!l || l.status !== 'approved') fail_('Sorry, this animal is no longer available.');
  var name = text_(b.name, 'your name'), number = known || mobile_(b.mobile), pin = known ? '' : secret_(b.pin);
  if (number === l.mobile) fail_('This is your own animal.');
  var offer = b.offer ? rupees_(b.offer, 'your price') : null;
  var note = text_(b.message, 'your message', { required: false, max: 300 });
  var place = b.transport ? text_(b.place, 'the delivery place', { max: 120 }) : '';
  var account = known ? null : signIn_(number, pin, true);
  var id = withLock_(function () {
    var fresh = findBy_('Listings', 'id', l.id);
    if (!fresh || fresh.status !== 'approved') fail_('Sorry, this animal is no longer available.');
    var again = readAll_('Enquiries').some(function (e) {
      return e.listing_id === l.id && e.mobile === number && ['new', 'talking', 'agreed', 'booked'].indexOf(e.status) >= 0;
    });
    if (again) fail_('You already asked about this animal. Open My Messages.');
    var e = insert_('Enquiries', { listing_id: l.id, buyer_name: name, mobile: number, offer: offer, transport: b.transport ? 1 : 0, place: place, status: 'new', notes: '' });
    say_(l.id, e.id, 'buyer', note || 'I am interested in this animal.', offer);
    return e.id;
  });
  var out = { id: id };
  if (account) out.token = makeToken_('user', number, account.token_version, USER_SESSION_MS_);
  return out;
}

// ---- What a buyer or seller may see: only their own chat with Kaalnadai Bazar, and only their own price ----
function waiting_(number) {
  var rows = chatRows_(), n = 0;
  readAll_('Listings').forEach(function (l) {
    if (l.mobile === number && ['pending', 'approved', 'booked'].indexOf(l.status) >= 0) { var c = sellerChat_(rows, l.id); if (c.length && c[c.length - 1].sender === 'admin') n++; }
  });
  readAll_('Enquiries').forEach(function (e) {
    if (e.mobile === number && ['new', 'talking', 'agreed', 'booked'].indexOf(e.status) >= 0) { var c = buyerChat_(rows, e.id); if (c.length && c[c.length - 1].sender === 'admin') n++; }
  });
  return n;
}

function r_mine_(ctx) {
  var number = ctx.mobile, rows = chatRows_(), photos = readAll_('Photos'), listings = readAll_('Listings');
  var byId = {};
  listings.forEach(function (l) { byId[l.id] = l; });
  var animals = listings.filter(function (l) { return l.mobile === number; }).sort(function (a, b) { return b.id - a.id; }).map(function (l) {
    return { id: l.id, category: l.category, breed: l.breed, price: l.price, status: l.status, seller_agreed: l.seller_agreed,
      photos: photosOf_(l, photos), messages: sellerChat_(rows, l.id) };
  });
  var buying = readAll_('Enquiries').filter(function (e) { return e.mobile === number; }).sort(function (a, b) { return b.id - a.id; }).map(function (e) {
    var l = byId[e.listing_id];
    return { id: e.id, status: e.status, agreed_price: e.agreed_price, listing_id: l.id, category: l.category, breed: l.breed, price: l.sale_price,
      photos: photosOf_(l, photos), messages: buyerChat_(rows, e.id) };
  });
  return { mobile: number, animals: animals, buying: buying };
}

// Buyer's side of one enquiry.
function r_buyerAct_(ctx, b) {
  withLock_(function () {
    var e = findBy_('Enquiries', 'id', Number(b.id) || 0);
    if (!e || e.mobile !== ctx.mobile) fail_('Enquiry not found.');
    var l = findBy_('Listings', 'id', e.listing_id);
    if (OPEN_.indexOf(e.status) < 0 && !(e.status === 'booked' && b.action === 'send')) fail_('This enquiry is finished. Call Kaalnadai Bazar.');
    if (b.action === 'stop') {
      e.status = 'closed'; e.agreed_price = null; update_('Enquiries', e);
      return say_(e.listing_id, e.id, 'buyer', 'I am not going ahead.', null);
    }
    if (b.action === 'accept' && l.status !== 'approved') fail_('This animal is not available now.');
    var agreed = reply_(buyerChat_(chatRows_(), e.id), b, e.listing_id, e.id, 'buyer');
    if (agreed) { e.status = 'agreed'; e.agreed_price = agreed; update_('Enquiries', e); }
  });
}

// Seller's side, about their own animal.
function r_sellerAct_(ctx, b) {
  withLock_(function () {
    var l = findBy_('Listings', 'id', Number(b.id) || 0);
    if (!l || l.mobile !== ctx.mobile) fail_('Animal not found.');
    if (['pending', 'approved', 'booked'].indexOf(l.status) < 0) fail_('This animal is finished. Call Kaalnadai Bazar.');
    if (b.action === 'accept' && l.status === 'booked') fail_('Your animal is already booked.');
    var agreed = reply_(sellerChat_(chatRows_(), l.id), b, l.id, null, 'seller');
    if (agreed) { l.seller_agreed = agreed; update_('Listings', l); }
  });
}
