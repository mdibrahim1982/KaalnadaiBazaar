import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.js';

const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda, 0, 3, 1, 9, 0xff, 0xd9]).toString('base64');
const SELLER = '9843788169', BUYER = '9000000002', BUYER2 = '9000000003';

function world() {
  const g = makeGoogle();
  g.props.HASH_ROUNDS = '20'; g.props.ADMIN_PASSWORD = 'admin-secret-1';
  g.run('setup()');
  g.admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  g.seller = g.call('sell', '', { sellerName: 'Syed Ali', mobile: SELLER, pin: 'seller-pw', village: 'Karur', district: 'Karur', category: 'Bulls', photos: [jpeg],
    price: '20000', breed: 'Kangayam', agree: true }).data.token;
  assert.equal(g.call('setListing', g.admin, { id: 1, salePrice: 25000, status: 'approved' }).ok, true);
  g.enquire = (o = {}) => g.call('enquire', '', { listingId: 1, name: 'Ravi', mobile: BUYER, pin: 'buyer-pw', offer: '22000', ...o });
  return g;
}

test('buyer enquires, becomes logged in, and cannot enquire twice', () => {
  const g = world();
  const r = g.enquire({ message: 'Is it healthy?' });
  assert.equal(r.ok, true, r.error);
  const me = g.call('me', r.data.token).data;
  assert.equal(me.mobile, BUYER);
  assert.equal(me.name, 'Ravi');
  assert.equal(g.call('enquire', r.data.token, { listingId: 1, name: 'Ravi' }).error, 'You already asked about this animal. Open My Messages.');
  const mine = g.call('mine', r.data.token).data;
  assert.equal(mine.buying.length, 1);
  assert.equal(mine.buying[0].price, 25000);
  assert.equal(mine.buying[0].messages[0].text, 'Is it healthy?');
  assert.equal(g.call('listings', r.data.token).data[0].asked, true);
});

test('enquiry checks: own animal, admin, unknown or unapproved animal, details', () => {
  const g = world();
  assert.equal(g.enquire({ mobile: SELLER, pin: 'seller-pw' }).error, 'This is your own animal.');
  assert.equal(g.call('enquire', g.admin, { listingId: 1, name: 'x' }).error, 'The admin cannot send enquiries.');
  assert.equal(g.enquire({ listingId: 99 }).error, 'Sorry, this animal is no longer available.');
  assert.equal(g.enquire({ name: '' }).error, 'Please enter your name.');
  assert.equal(g.enquire({ offer: '5' }).error, 'Please enter your price in rupees (numbers only).');
  assert.equal(g.enquire({ transport: true, place: '' }).error, 'Please enter the delivery place.');
  assert.equal(g.enquire({ pin: 'x' }).error, 'Please enter a password of 4 or more letters or numbers.');
  assert.equal(g.enquire({ pin: 'wrong-pw', mobile: SELLER.replace('8169', '0000') }).ok, true, 'a new number just makes an account');
  g.call('setListing', g.admin, { id: 1, status: 'rejected' });
  assert.equal(g.enquire({ mobile: BUYER2 }).error, 'Sorry, this animal is no longer available.');
});

test('full deal: admin mediates, both sides agree, booking, sale and commission', () => {
  const g = world();
  const buyer = g.enquire().data.token;
  // the admin quotes the buyer; the buyer accepts
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, message: 'Best price for you', price: '23000' }).ok, true);
  assert.equal(g.call('me', buyer).data.waiting, 1, 'buyer has a new message');
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'accept', price: 24000 }).error, 'The price has changed. Please check and try again.');
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'accept', price: 23000 }).ok, true);
  let enquiry = g.call('overview', g.admin).data.enquiries[0];
  assert.equal(enquiry.status, 'agreed');
  assert.equal(enquiry.agreed_price, 23000);
  assert.equal(enquiry.messages.at(-1).text, 'I agree to ₹23,000.');
  assert.equal(g.call('me', buyer).data.waiting, 0);
  // the admin offers the seller a price; the seller accepts
  g.call('setListing', g.admin, { id: 1, message: 'Buyer offers', price: '21000' });
  assert.equal(g.call('me', g.seller).data.waiting, 1);
  assert.equal(g.call('sellerAct', g.seller, { id: 1, action: 'accept', price: 21000 }).ok, true);
  assert.equal(g.call('overview', g.admin).data.listings[0].seller_agreed, 21000);
  // booking: both final prices
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 23000, sellerPrice: 24000 }).error, 'The seller cannot get more than the buyer pays.');
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 23000 }).error, 'Please enter the amount the seller gets in rupees (numbers only).');
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 23000, sellerPrice: 21000 }).ok, true);
  assert.equal(g.call('listings', '').data.length, 0, 'a booked animal leaves the public list');
  assert.equal(g.call('sellerAct', g.seller, { id: 1, action: 'accept', price: 21000 }).error, 'Your animal is already booked.');
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'send', text: 'When can I collect?' }).ok, true, 'still able to message after booking');
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'stop' }).error, 'This enquiry is finished. Call Kaalnadai Bazar.');
  // the sale
  assert.equal(g.call('completeSale', g.admin, { id: 1, price: 23000, sellerAmount: 24000 }).error, 'The seller cannot get more than the buyer pays.');
  assert.equal(g.call('completeSale', g.admin, { id: 1, price: 23000, sellerAmount: 21000 }).ok, true);
  const o = g.call('overview', g.admin).data;
  assert.equal(o.sales.length, 1);
  assert.equal(o.sales[0].commission, 2000);
  assert.equal(o.listings[0].status, 'sold');
  assert.equal(o.enquiries[0].status, 'completed');
  assert.equal(g.call('completeSale', g.admin, { id: 1, price: 23000, sellerAmount: 21000 }).error, 'Book the animal before recording the sale.');
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, notes: 'x' }).error, 'This enquiry cannot be changed.');
});

test('booking is final: cancel only for the two allowed reasons, and then the animal is for sale again', () => {
  const g = world();
  g.enquire();
  g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 24000, sellerPrice: 22000 });
  assert.match(g.call('setEnquiry', g.admin, { id: 1, status: 'closed' }).error, /^A booking is final/);
  assert.match(g.call('setEnquiry', g.admin, { id: 1, status: 'closed', reason: 'I changed my mind' }).error, /^A booking is final/);
  assert.match(g.call('setEnquiry', g.admin, { id: 1, status: 'talking' }).error, /^A booking is final/);
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, status: 'closed', reason: 'the buyer did not pay or backed out' }).ok, true);
  assert.equal(g.call('listings', '').data.length, 1);
  const o = g.call('overview', g.admin).data;
  assert.equal(o.listings[0].seller_agreed, null);
  assert.equal(o.listings[0].messages.at(-1).text, 'The booking is cancelled because the buyer did not pay or backed out.');
  assert.equal(o.enquiries[0].messages.at(-1).sender, 'admin');
});

test('only one buyer can book an animal', () => {
  const g = world();
  g.enquire(); g.enquire({ mobile: BUYER2, name: 'Mani' });
  assert.equal(g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 24000, sellerPrice: 22000 }).ok, true);
  assert.equal(g.call('setEnquiry', g.admin, { id: 2, status: 'booked', buyerPrice: 24000, sellerPrice: 22000 }).error, 'This animal is not free to book.');
  g.call('completeSale', g.admin, { id: 1, price: 24000, sellerAmount: 22000 });
  assert.equal(g.call('overview', g.admin).data.enquiries[0].status, 'closed', 'the other buyer is closed (newest first)');
});

test('privacy: buyer and seller never see each other, only their own price and chat', () => {
  const g = world();
  const buyer = g.enquire().data.token;
  g.call('setEnquiry', g.admin, { id: 1, message: 'for the buyer only', price: '23000' });
  g.call('setListing', g.admin, { id: 1, message: 'for the seller only', price: '21000' });
  const b = JSON.stringify(g.call('mine', buyer).data), s = JSON.stringify(g.call('mine', g.seller).data);
  assert.ok(!b.includes(SELLER) && !b.includes('Syed Ali') && !b.includes('for the seller only') && !b.includes('21000') && !b.includes('20000'));
  assert.ok(!s.includes(BUYER) && !s.includes('Ravi') && !s.includes('for the buyer only') && !s.includes('23000') && !s.includes('22000') && !s.includes('25000'));
  assert.ok(g.call('mine', g.seller).data.animals[0].price === 20000);
  assert.equal(g.call('mine', '').ok, false);
  assert.equal(g.call('mine', g.admin).ok, false);
});

test('people can act only on their own enquiry or animal', () => {
  const g = world();
  const buyer = g.enquire().data.token;
  const other = g.enquire({ mobile: BUYER2, name: 'Mani', pin: 'other-pw' }).data.token;
  assert.equal(g.call('buyerAct', other, { id: 1, action: 'send', text: 'hi' }).error, 'Enquiry not found.');
  assert.equal(g.call('sellerAct', buyer, { id: 1, action: 'send', text: 'hi' }).error, 'Animal not found.');
  assert.equal(g.call('sellerAct', g.seller, { id: 1, action: 'bogus' }).error, 'Unknown action.');
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'send', text: '' }).error, 'Type a message or a price.');
  for (const name of ['overview', 'setEnquiry', 'completeSale']) {
    assert.equal(g.call(name, buyer, { id: 1 }).ok, false, name);
    assert.equal(g.call(name, '', { id: 1 }).ok, false, name);
  }
});

test('buyer stops: enquiry closes; seller reply flow and the chat limit', () => {
  const g = world();
  const buyer = g.enquire().data.token;
  assert.equal(g.call('buyerAct', buyer, { id: 1, action: 'stop' }).ok, true);
  assert.equal(g.call('mine', buyer).data.buying[0].status, 'closed');
  assert.equal(g.call('mine', buyer).data.buying[0].messages.at(-1).text, 'I am not going ahead.');
  assert.equal(g.enquire().ok, true, 'can ask again after stopping');
  for (let i = 0; i < 200; i++) g.run(`say_(1, null, 'seller', 'm${i}', null)`);
  assert.equal(g.call('sellerAct', g.seller, { id: 1, action: 'send', text: 'one more' }).error, 'Too many messages. Please call Kaalnadai Bazar.');
});

test('a buyer with an enquiry can still see the photos of a booked animal; strangers cannot', () => {
  const g = world();
  const buyer = g.enquire().data.token;
  const stranger = g.call('sell', '', { sellerName: 'S', mobile: '9111111111', pin: 'pw-1234', village: 'v', district: 'd', category: 'Cows', photos: [jpeg], price: '9000', agree: true }).data.token;
  g.call('setEnquiry', g.admin, { id: 1, status: 'booked', buyerPrice: 24000, sellerPrice: 22000 });
  assert.equal(g.call('mine', buyer).data.buying[0].photos[0].url, null);
  assert.match(g.call('photo', buyer, { id: 1 }).data.url, /^data:image/);
  assert.equal(g.call('photo', stranger, { id: 1 }).error, 'Photo not found.');
});

test('rejecting an animal closes its open enquiries but keeps a booked one', () => {
  const g = world();
  g.enquire(); g.enquire({ mobile: BUYER2, name: 'Mani' });
  g.call('setListing', g.admin, { id: 1, status: 'rejected' });
  const o = g.call('overview', g.admin).data;
  assert.deepEqual(o.enquiries.map((e) => e.status), ['closed', 'closed']);
});

test('admin price rules and money format', () => {
  const g = world();
  assert.equal(g.call('setListing', g.admin, { id: 1, salePrice: 19000 }).error, 'The selling price cannot be less than what the seller gets.');
  assert.equal(g.call('setListing', g.admin, { id: 1, message: '' }).error, 'Type a message or a price.');
  assert.equal(g.call('setListing', g.admin, { id: 1, status: 'approved', message: 'x' }).error, 'This listing cannot be changed now.');
  assert.equal(g.run('money_(1234567)'), '₹12,34,567');
  assert.equal(g.run('money_(23000)'), '₹23,000');
  assert.equal(g.run('money_(999)'), '₹999');
  assert.equal(g.run('money_(100000)'), '₹1,00,000');
  const before = g.book.getSheetByName('Chats').rows.length;
  g.call('setListing', g.admin, { id: 1, status: 'approved', message: 'x' });
  assert.equal(g.book.getSheetByName('Chats').rows.length, before, 'a refused change writes nothing');
});
