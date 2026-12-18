import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.js';

function ready() {
  const g = makeGoogle(); g.props.HASH_ROUNDS = '20'; g.props.ADMIN_PASSWORD = 'admin-secret-1'; g.run('setup()');
  const admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  return { g, admin };
}

test('test data: only the admin may use the tools', () => {
  const { g } = ready();
  for (const n of ['testData', 'addTestData', 'removeTestData']) assert.equal(g.call(n, '', {}).status, 401);
});

test('test data: add, count, show on the public list, then remove everything', () => {
  const { g, admin } = ready();
  assert.deepEqual(g.call('testData', admin).data, { animals: 0, enquiries: 0, realEnquiriesOnTestAnimals: 0 });
  assert.equal(g.call('addTestData', admin).ok, true);
  const found = g.call('testData', admin).data;
  assert.equal(found.animals, 6); assert.equal(found.enquiries, 3);
  assert.equal(g.call('listings', '').data.length, 3);                  // 5 approved; one booked and one sold are not shown
  assert.equal(g.call('addTestData', admin).ok, false);                 // not twice
  assert.equal(g.call('removeTestData', admin).ok, true);
  assert.deepEqual(g.call('testData', admin).data, { animals: 0, enquiries: 0, realEnquiriesOnTestAnimals: 0 });
  assert.equal(g.call('listings', '').data.length, 0);
  const o = g.call('overview', admin).data;
  assert.equal(o.listings.length, 0); assert.equal(o.enquiries.length, 0);
});

test('test data: a real animal and a real buyer are left alone', () => {
  const { g, admin } = ready();
  g.call('addTestData', admin);
  const sold = g.call('sell', '', { sellerName: 'Real Seller', mobile: '9843788169', pin: 'real-pw', village: 'Karur', district: 'Karur', category: 'Goats',
    photos: ['data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda, 0, 3, 1, 9, 0xff, 0xd9]).toString('base64')], price: '5000', agree: true });
  assert.equal(sold.ok, true);
  g.call('removeTestData', admin);
  assert.equal(g.call('overview', admin).data.listings.length, 1);
});
