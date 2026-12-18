// Which page is showing. The page is kept in memory and also written to the address bar (#buy, #sell ...)
// when the browser allows it. On Google Apps Script the app lives inside a frame where the address bar
// cannot be trusted, so links like <a href="#buy"> are caught here and never leave the page.
const PAGES = ['home', 'buy', 'sell', 'contact', 'messages', 'login', 'admin'];
const fromAddress = () => { try { const h = location.hash.slice(1); return PAGES.includes(h) ? h : 'home'; } catch { return 'home'; } };

let page = fromAddress();
const listeners = new Set();
const tell = () => listeners.forEach((f) => f(page));

export const nav = {
  get: () => page,
  go(next) {
    page = PAGES.includes(next) ? next : 'home';
    try { if (location.hash.slice(1) !== page) location.hash = page; } catch { /* the frame may not allow it: the page still changes */ }
    tell();
  },
  subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
};

addEventListener('hashchange', () => { const p = fromAddress(); if (p !== page) { page = p; tell(); } });
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || a.target === '_blank') return;
  e.preventDefault();
  nav.go(a.getAttribute('href').slice(1));
});
