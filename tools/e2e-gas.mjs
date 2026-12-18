// Runs the real screens (the Google Apps Script build) in a browser against a pretend Google (the same one the tests use).
// Needs Playwright:  npm i -D playwright && npx playwright install chromium     then:  npm run build:gas && node tools/e2e-gas.mjs
import { chromium } from 'playwright';
import { makeGoogle } from '../test/gas/fake-google.js';
import { fileURLToPath } from 'node:url';

const page_ = fileURLToPath(new URL('../gas-build/index.html', import.meta.url));
const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda, 0, 3, 1, 9, 0xff, 0xd9]).toString('base64');
const g = makeGoogle(); g.props.HASH_ROUNDS = '20'; g.props.ADMIN_PASSWORD = 'admin-secret-1'; g.run('setup()');
const admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
g.call('sell', '', { sellerName: 'Syed Ali', mobile: '9843788169', pin: 'seller-pw', village: 'Karur', district: 'Karur', category: 'Bulls', photos: [jpeg], price: '20000', breed: 'Kangayam', agree: true });
g.call('setListing', admin, { id: 1, status: 'approved', salePrice: 25000 });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
const pg = await ctx.newPage();
const errors = []; pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => m.type() === 'error' && !/lh3\.googleusercontent|ERR_/.test(m.text()) && errors.push(m.text()));
await pg.exposeFunction('__api', (n, t, a) => JSON.stringify(g.call(n, t, a)));
await pg.addInitScript(() => {
  const mk = (ok, bad) => ({ withFailureHandler(f) { return mk(ok, f); }, withSuccessHandler(f) { return mk(f, bad); },
    api(n, t, a) { window.__api(n, t, a).then((r) => ok(JSON.parse(r)), (e) => bad(e)); } });
  window.google = { script: { run: mk() } };
});
let step = 0;
const ok = (label, pass, extra = '') => { step++; console.log(`${pass ? 'PASS' : 'FAIL'} ${step}. ${label} ${pass ? '' : extra}`); if (!pass) process.exitCode = 1; };
const text = (s) => pg.getByText(s, { exact: false }).first();
const see = async (s, ms = 4000) => { try { await text(s).waitFor({ timeout: ms }); return true; } catch { return false; } };

await pg.goto('file://' + page_);
ok('opens in Tamil first', (await pg.locator('html').getAttribute('lang')) === 'ta');
await pg.getByRole('button', { name: /English/ }).click();
ok('home in English', await see('Buy & Sell Livestock Easily!'));
await pg.getByRole('button', { name: /BUY ANIMALS/ }).click();
ok('buy page shows the approved animal at the buyer price', await see('Kangayam') && await see('25,000'));
ok('seller details are not on the page', !(await pg.content()).match(/Syed Ali|9843788169|20,000/));

// a buyer asks about the animal
await pg.getByRole('button', { name: 'ENQUIRE NOW' }).first().click();
await pg.locator('dialog input').nth(0).fill('Ravi');
await pg.locator('dialog input[type=tel]').fill('9000000002');
await pg.locator('dialog input[type=number]').fill('22000');
await pg.locator('dialog input[type=password]').fill('buyer-pw');
await pg.getByRole('button', { name: 'Send enquiry' }).click();
ok('enquiry sent', await see('Sent to Kaalnadai Bazar'));
await pg.getByRole('link', { name: /Open My Messages/ }).click();
ok('my messages opens inside the page (no navigation away)', await see('I am interested in this animal.') && pg.url().startsWith('file:'));
ok('buyer is shown logged in', await see('Ravi'));
ok('the seller is not mentioned to the buyer', !(await pg.content()).match(/Syed Ali|9843788169/));

// the admin replies with a price
await pg.getByRole('button', { name: 'Logout' }).click();
ok('logged out', await see('Login'));
await pg.getByRole('link', { name: /Login/ }).first().click();
await pg.locator('input[type=tel]').fill('7601915355');
await pg.locator('input[type=password]').fill('admin-secret-1');
await pg.getByRole('button', { name: 'LOGIN' }).click();
ok('admin page opens', await see('Animals / Sellers'));
await pg.screenshot({ path: '/tmp/gas-admin.png', fullPage: true }); console.log((await pg.locator('main').innerText()).slice(0, 600));
await pg.getByRole('button', { name: /Buyers/ }).first().click();
ok('admin sees the buyer and the offer', await see('Ravi') && await see('22,000'));
const admin1 = g.call('overview', admin).data;
ok('server has the enquiry', admin1.enquiries.length === 1 && admin1.enquiries[0].offer === 22000);

await pg.screenshot({ path: '/tmp/gas-admin.png', fullPage: true });
console.log('page errors:', errors.length ? errors : 'none');
await browser.close();
