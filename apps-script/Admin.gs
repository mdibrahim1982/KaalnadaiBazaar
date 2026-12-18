// The admin's work: see everything, write to buyers and sellers, book a deal, cancel, record the sale and the commission.

function r_overview_() {
  var rows = chatRows_(), photos = readAll_('Photos');
  return {
    listings: readAll_('Listings').sort(function (a, b) { return b.id - a.id; }).map(function (l) {
      var messages = sellerChat_(rows, l.id);
      return { id: l.id, seller_name: l.seller_name, mobile: l.mobile, village: l.village, district: l.district, state: l.state, pincode: l.pincode,
        landmark: l.landmark, lat: l.lat, lon: l.lon, category: l.category, breed: l.breed, age: l.age, details: l.details, price: l.price,
        sale_price: l.sale_price, seller_agreed: l.seller_agreed, weight: l.weight, sex: l.sex, milk: l.milk, calvings: l.calvings,
        pregnant: l.pregnant, vaccinated: l.vaccinated, teeth: l.teeth, status: l.status, video: videoRef_(l), created_at: l.created_at,
        photos: photosOf_(l, photos), messages: messages, needsReply: needsReply_(messages) };
    }),
    enquiries: readAll_('Enquiries').sort(function (a, b) { return b.id - a.id; }).map(function (e) {
      var messages = buyerChat_(rows, e.id);
      return { id: e.id, listing_id: e.listing_id, buyer_name: e.buyer_name, mobile: e.mobile, offer: e.offer, transport: e.transport, place: e.place,
        status: e.status, notes: e.notes, agreed_price: e.agreed_price, created_at: e.created_at, messages: messages, needsReply: needsReply_(messages) };
    }),
    sales: readAll_('Sales').sort(function (a, b) { return b.id - a.id; }).map(function (s) {
      return { id: s.id, listing_id: s.listing_id, enquiry_id: s.enquiry_id, price: s.price, commission: s.commission, transport_charge: s.transport_charge, created_at: s.created_at };
    }),
    resets: r_resets_()
  };
}

// Write to the buyer, book with both final prices, cancel, stop, keep private notes.
// Everything is checked first, so a refused change leaves nothing half done.
function r_setEnquiry_(ctx, a) {
  withLock_(function () {
    var e = findBy_('Enquiries', 'id', Number(a.id) || 0);
    if (!e || e.status === 'completed') fail_('This enquiry cannot be changed.');
    var l = findBy_('Listings', 'id', e.listing_id), was = e.status;
    var say = (a.message !== undefined || a.price !== undefined) ? adminMessage_(a.message, a.price) : null;
    var change = a.status !== undefined && a.status !== was, pays = 0, gets = 0;
    if (change) {
      if (a.status === 'booked') {
        if (l.status !== 'approved' || OPEN_.indexOf(was) < 0) fail_('This animal is not free to book.');
        pays = rupees_(a.buyerPrice, 'the price the buyer pays'); gets = rupees_(a.sellerPrice, 'the amount the seller gets');
        if (gets > pays) fail_('The seller cannot get more than the buyer pays.');
      } else {
        if (['talking', 'closed'].indexOf(a.status) < 0) fail_('Unknown status.');
        if (was === 'booked' && (a.status !== 'closed' || CANCEL_.indexOf(a.reason) < 0)) {
          fail_('A booking is final. It can be cancelled only if the buyer backs out or there is a problem with the animal.');
        }
      }
    }
    if (a.notes !== undefined) e.notes = String(a.notes).slice(0, 500);
    if (say) { say_(e.listing_id, e.id, 'admin', say.body, say.amount); if (was === 'new') e.status = 'talking'; }
    if (change) {
      if (a.status === 'booked') {
        e.status = 'booked'; e.agreed_price = pays;
        l.status = 'booked'; l.seller_agreed = gets; update_('Listings', l);
      } else {
        if (was === 'booked') {
          l.status = 'approved'; l.seller_agreed = null; update_('Listings', l);
          var told = 'The booking is cancelled because ' + a.reason + '.';
          say_(e.listing_id, e.id, 'admin', told, null);
          say_(e.listing_id, null, 'admin', told, null);
        }
        e.status = a.status; e.agreed_price = null;
      }
    }
    update_('Enquiries', e);
  });
  bustPublic_();
}

// The animal is handed over and paid for. The commission is what the buyer paid minus what the seller got.
function r_completeSale_(ctx, a) {
  withLock_(function () {
    var e = findBy_('Enquiries', 'id', Number(a.id) || 0);
    if (!e || e.status !== 'booked') fail_('Book the animal before recording the sale.');
    var price = rupees_(a.price, 'the sale price'), sellerAmount = rupees_(a.sellerAmount, 'the amount paid to the seller');
    if (sellerAmount > price) fail_('The seller cannot get more than the buyer pays.');
    var charge = e.transport ? rupees_(a.transportCharge, 'the transport charge', 0) : 0;
    var l = findBy_('Listings', 'id', e.listing_id);
    insert_('Sales', { listing_id: e.listing_id, enquiry_id: e.id, price: price, commission: price - sellerAmount, transport_charge: charge });
    l.status = 'sold'; l.seller_agreed = sellerAmount; update_('Listings', l);
    readAll_('Enquiries').forEach(function (x) {
      if (x.listing_id === e.listing_id) { x.status = x.id === e.id ? 'completed' : 'closed'; update_('Enquiries', x); }
    });
  });
  bustPublic_();
}
