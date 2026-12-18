// Preview only. Sample animals held in memory; not part of the real website build.
import { adminPrice } from './rules.js';
const art = (e, a, b) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${a}"/><path d="M0 230Q100 190 210 225T400 215V300H0Z" fill="${b}"/><text x="200" y="210" font-size="150" text-anchor="middle">${e}</text><text x="12" y="24" font-family="sans-serif" font-size="14">Sample photo</text></svg>`)}`;

const listings = [
  ['Cows', 'Kangeyam', '4 years', 'Gives 5 litres a day. With female calf.', 'Chennimalai', 'Erode', 48000, '🐄', '#DCE9D5', '#8DB580'],
  ['Bulls', 'Pulikulam', '3 years', 'Trained for ploughing.', 'Alanganallur', 'Madurai', 55000, '🐂', '#F6DFC8', '#B7B37A'],
  ['Goats', 'Tellicherry', '1 year', 'Pair. Feeding well.', 'Omalur', 'Salem', 18000, '🐐', '#FBE7A8', '#B9C77A'],
  ['Sheep', 'Mecheri', '10 months', 'Group of five.', 'Mecheri', 'Salem', 32000, '🐑', '#D9ECEA', '#9CBF8B'],
  ['Poultry', 'Country', '6 months', 'Set of ten chickens.', 'Kangayam', 'Tiruppur', 4500, '🐓', '#FDF0C2', '#C9B36B'],
].map(([category, breed, age, details, village, district, price, e, a, b], i) => ({
  id: i + 1, category, breed, age, details, village, district, price, photos: [art(e, a, b)],
  state: 'Tamil Nadu', weight: [320, 380, 32, 28, 1.5][i], sex: ['Female', 'Male', 'Mixed', 'Mixed', 'Mixed'][i], vaccinated: 1, sale_price: Math.round(price * 1.2 / 100) * 100, seller_agreed: null, messages: [], status: 'approved', seller_name: `Sample Seller ${i + 1}`, mobile: '90000 00000',
})).reverse();
const enquiries = [];
const sales = [];
const resets = [];
let next = 100;
let who = null;
const SAMPLE = { 9000000001: 'buyer', 9000000002: 'seller', 7601915355: 'admin' };
const find = (list, id) => list.find((x) => x.id === id);
const say = (item, sender, text, price = null) => item.messages.push({ sender, text, price });

// Sample chats on the Kangeyam cow: one with the buyer, one with the seller.
const cow = find(listings, 1);
say(cow, 'admin', 'A buyer is interested. Can you give it for this price?', 46000);
enquiries.push({ id: 90, listing_id: 1, buyer_name: 'Sample Buyer', mobile: '90000 00001', transport: 0, place: '', status: 'talking', notes: '', agreed_price: null, messages: [] });
say(enquiries[0], 'buyer', 'Can you reduce the price?');
say(enquiries[0], 'admin', 'We can give it for this price.', 56000);

const reply = (item, role, { action, text, price }) => {
  if (action === 'accept') { say(item, role, `I agree to ₹${adminPrice(item.messages).toLocaleString('en-IN')}.`); return adminPrice(item.messages); }
  if (!text && !price) throw new Error('Type a message or a price.');
  say(item, role, text, Number(price) || null);
};
const flag = (item) => ({ ...item, needsReply: item.messages.length > 0 && item.messages.at(-1).sender !== 'admin' });

export const api = {
  demo: true,
  who: () => who,
  switchTo: (r) => { who = r; },
  listings: async () => listings.filter((l) => l.status === 'approved').map(({ seller_name, mobile, status, messages, sale_price, seller_agreed, price, pincode, landmark, lat, lon, ...pub }) => ({ ...pub,
    price: who === 'seller' ? price : sale_price, mine: who === 'seller',
    asked: who === 'buyer' && enquiries.some((e) => e.listing_id === pub.id && e.status !== 'closed') })),
  sell: async (b) => {
    if (!b.photos.length) throw new Error('Please add at least one photo.');
    listings.unshift({ ...b, id: ++next, price: Number(b.price), sale_price: Number(b.price), seller_agreed: null, messages: [], seller_name: b.sellerName, status: 'pending' });
    who = 'seller';
    return { id: next };
  },
  uploadVideo: async (id, file) => { find(listings, id).video = URL.createObjectURL(file); },
  removeVideo: async (id) => { find(listings, id).video = null; },
  enquire: async (b) => {
    const e = { id: ++next, listing_id: b.listingId, buyer_name: b.name, mobile: b.mobile, transport: b.transport ? 1 : 0, place: b.place, status: 'new', notes: '', agreed_price: null, messages: [] };
    say(e, 'buyer', b.message || 'I am interested in this animal.', Number(b.offer) || null);
    enquiries.unshift(e);
    who = 'buyer';
  },
  me: async () => ({ role: who === 'admin' ? 'admin' : who && 'user', mobile: who, name: who === 'buyer' ? 'Sample Buyer' : who === 'seller' ? 'Sample Seller' : '',
    waiting: (who === 'seller' ? listings : who === 'buyer' ? enquiries : []).filter((x) => x.messages.at(-1)?.sender === 'admin').length }),
  login: async (mobile) => {
    who = SAMPLE[String(mobile).replace(/\s/g, '')];
    if (!who) { who = null; throw new Error('In this preview, use one of the sample numbers shown above.'); }
    return { role: who === 'admin' ? 'admin' : 'user' };
  },
  logout: async () => { who = null; },
  forgot: async (mobile) => { resets.splice(0, resets.length, { mobile, code: '4321' }); return { code: '4321' }; },
  answerReset: async () => { resets.length = 0; },
  setPin: async () => {},
  // In the preview one sample person sells every animal and one sample person buys.
  mine: async () => structuredClone({ mobile: 'sample',
    animals: who === 'seller' ? listings : [],
    buying: who === 'buyer' ? enquiries.map((e) => { const l = find(listings, e.listing_id); return { ...e, photos: l.photos, category: l.category, breed: l.breed, price: l.sale_price }; }) : [] }),
  buyerAct: async (id, b) => {
    const e = find(enquiries, id);
    if (b.action === 'stop') { e.status = 'closed'; e.agreed_price = null; say(e, 'buyer', 'I am not going ahead.'); return; }
    const agreed = reply(e, 'buyer', b);
    if (agreed) { e.status = 'agreed'; e.agreed_price = agreed; }
  },
  sellerAct: async (id, b) => { const l = find(listings, id); const agreed = reply(l, 'seller', b); if (agreed) l.seller_agreed = agreed; },
  overview: async () => structuredClone({ listings: listings.map(flag), enquiries: enquiries.map(flag), sales, resets }),
  setListing: async (id, { status, salePrice, message, price }) => {
    const l = find(listings, id);
    if (salePrice !== undefined) {
      if (Number(salePrice) < (l.seller_agreed ?? l.price)) throw new Error('The selling price cannot be less than what the seller gets.');
      l.sale_price = Number(salePrice);
    }
    if (message !== undefined || price !== undefined) say(l, 'admin', message, Number(price) || null);
    if (status) l.status = status;
  },
  setEnquiry: async (id, { status, notes, message, price, buyerPrice, sellerPrice, reason }) => {
    const e = find(enquiries, id), l = find(listings, e.listing_id);
    if (notes !== undefined) e.notes = notes;
    if (message !== undefined || price !== undefined) { say(e, 'admin', message, Number(price) || null); if (e.status === 'new') e.status = 'talking'; }
    if (!status) return;
    if (status === 'booked') {
      if (l.status !== 'approved') throw new Error('This animal is not free to book.');
      l.status = 'booked'; e.agreed_price = Number(buyerPrice); l.seller_agreed = Number(sellerPrice);
    } else {
      if (e.status === 'booked') {
        l.status = 'approved'; l.seller_agreed = null;
        say(e, 'admin', `The booking is cancelled because ${reason}.`); say(l, 'admin', `The booking is cancelled because ${reason}.`);
      }
      e.agreed_price = null;
    }
    e.status = status;
  },
  testData: async () => ({ animals: 0, enquiries: 0, realEnquiriesOnTestAnimals: 0 }),
  addTestData: async () => { throw new Error('This works only in the app on your computer.'); },
  removeTestData: async () => ({ animals: 0, enquiries: 0 }),
  getPhotos: async () => { throw new Error('This works only in the app on your computer.'); },
  completeSale: async (id, b) => {
    const e = find(enquiries, id), l = find(listings, e.listing_id);
    sales.unshift({ id: ++next, listing_id: e.listing_id, enquiry_id: id, price: Number(b.price), commission: b.price - b.sellerAmount, transport_charge: Number(b.transportCharge) || 0 });
    enquiries.filter((x) => x.listing_id === e.listing_id).forEach((x) => { x.status = x.id === id ? 'completed' : 'closed'; });
    l.status = 'sold'; l.seller_agreed = Number(b.sellerAmount);
  },
};
