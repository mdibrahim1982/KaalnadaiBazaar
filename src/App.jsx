import { useCallback, useEffect, useState } from 'react';
import { api } from '@api';
import { CATEGORIES, PHONE } from './shared.js';
import { AnimalCard, CallButton, Err, CatPic, Credits } from './ui.jsx';
import Buy from './Buy.jsx';
import Sell from './Sell.jsx';
import Admin from './Admin.jsx';
import Messages from './Messages.jsx';
import Login from './Login.jsx';
import { t, getLang, setLang } from './i18n.js';
import { nav } from './nav.js';

const MENU = [['home', '🏠', 'Home'], ['buy', '🔍', 'Buy Animals'], ['sell', '➕', 'Sell Animals'], ['contact', '📞', 'Contact Us']];

export default function App() {
  const [page, setPage] = useState(nav.get);
  const [lang, setLanguage] = useState(getLang);
  const otherLang = () => { const next = lang === 'ta' ? 'en' : 'ta'; setLang(next); setLanguage(next); };
  const [category, setCategory] = useState('');
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 300);
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  const [listings, setListings] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setListings(await api.listings()); setError(''); } catch (e) { setError(e.message); }
  }, []);
  const [me, setMe] = useState(null); // null while checking
  const checkMe = useCallback(async () => {
    try { setMe(await api.me()); } catch { setMe((m) => m || { role: null }); }
  }, []);
  useEffect(() => { checkMe(); const t = setInterval(checkMe, 15000); return () => clearInterval(t); }, [page, checkMe]);
  useEffect(() => { load(); }, [page, me?.role, me?.mobile, load]); // cards change with who is logged in
  const loggedOut = useCallback(() => { setMe({ role: null }); nav.go('login'); }, []);
  const loggedIn = async (role) => { await checkMe(); nav.go(role === 'admin' ? 'admin' : 'messages'); };
  const logout = async () => { await api.logout(); await checkMe(); nav.go('home'); };
  useEffect(() => nav.subscribe((p) => { setPage(p); window.scrollTo(0, 0); }), []);
  const go = nav.go;
  const buy = (c) => { setCategory(c); go('buy'); };

  return <>
    {api.demo && <div className="demo">{t('Preview, nothing is saved. View as')}
      {[['buyer', 'messages'], ['seller', 'messages'], ['admin', 'admin']].map(([r, p]) =>
        <button key={r} aria-pressed={api.who() === r} onClick={async () => { api.switchTo(r); await checkMe(); go(p); }}>{t(r)}</button>)}
    </div>}
    <header>
      <a className="brand" href="#home"><span aria-hidden="true">🐄</span><span><strong>{t('Kaalnadai Bazar')}</strong><small>{lang === 'ta' ? 'Kaalnadai Bazar' : 'கால்நடை பஜார்'}</small></span></a>
      <div className="account">
        <button type="button" className="lang" lang={lang === 'ta' ? 'en' : 'ta'} onClick={otherLang}>🌐 {lang === 'ta' ? 'English' : 'தமிழ்'}</button>
        {me?.role === 'user' && <a href="#messages">💬 {t('My Messages')}{me.waiting > 0 && <b className="badge">{me.waiting}</b>}</a>}
        {me?.role === 'admin' && <a href="#admin">⚙️ {t('Admin')}</a>}
        {me?.role && <span className="who">👤 {me.role === 'admin' ? t('Admin') : me.name || me.mobile}</span>}
        {me?.role ? <button onClick={logout}>{t('Logout')}</button> : <a href="#login">👤 {t('Login')}</a>}
      </div>
      <nav>{MENU.map(([k, icon, label]) => <a key={k} href={`#${k}`} aria-current={page === k ? 'page' : undefined} onClick={() => k === 'buy' && setCategory('')}><span aria-hidden="true">{icon}</span>{t(label)}</a>)}</nav>
    </header>
    <main>
      <Err>{page !== 'admin' && error}</Err>
      {page === 'home' && <>
        <section className="hero">
          <h1>{t('Buy & Sell Livestock Easily!')}</h1>
          <p>{t('India\'s Trusted Livestock Marketplace')}</p>
          <div className="big">
            <button className="btn orange" onClick={() => buy('')}>🔍 {t('BUY ANIMALS')}</button>
            <button className="btn cream" onClick={() => go('sell')}>➕ {t('SELL ANIMALS')}</button>
          </div>
        </section>
        <h2>{t('Choose an animal')}</h2>
        <div className="cats">{CATEGORIES.map(([c, icon]) => <button key={c} onClick={() => buy(c)}><CatPic type={c} icon={icon} />{t(c)}</button>)}</div>
        <h2>{t('Recently added')}</h2>
        {listings && !listings.length && <div className="empty"><p>{t('No animals yet. Be the first to sell.')}</p><button className="btn orange" onClick={() => go('sell')}>{t('SELL ANIMALS')}</button></div>}
        <div className="grid">{(listings || []).slice(0, 4).map((l) => <AnimalCard key={l.id} l={l} onEnquire={() => buy(l.category)} isAdmin={me?.role === 'admin'} />)}</div>
      </>}
      {page === 'buy' && <Buy listings={listings} category={category} setCategory={setCategory} me={me?.role === 'user'} saved={me?.role === 'user' ? me.name : ''} isAdmin={me?.role === 'admin'} changed={async () => { await checkMe(); await load(); }} />}
      {page === 'sell' && <Sell me={me?.role === 'user'} name={me?.role === 'user' ? me.name : ''} changed={checkMe} />}
      {page === 'login' && <Login done={loggedIn} />}
      {page === 'messages' && me && (me.role === 'user' ? <Messages key={me.mobile} changed={checkMe} loggedOut={loggedOut} /> : <Login done={loggedIn} />)}
      {page === 'contact' && <section className="narrow contact">
        <h1>{t('Contact Us')}</h1>
        <p>{t('Call us for help, to close a deal or to arrange transport.')}</p>
        <a className="btn green" href="#messages">💬 {t('My Messages')}</a>
        <p className="number">{PHONE}</p>
        <CallButton />
        <a className="btn" href="https://wa.me/917601915355" target="_blank" rel="noreferrer">{t('💬 WhatsApp us')}</a>
        <Credits />
        <h2>{t('How it works')}</h2>
        <ol>
          <li>{t('Seller sends the animal photos and price. We check and put it on the website.')}</li>
          <li>{t('Buyer presses ENQUIRE NOW. Buyer and seller each talk only with Kaalnadai Bazar.')}</li>
          <li>{t('We settle the price, book the animal and close the deal. Transport is arranged if you ask, and the buyer pays for it.')}</li>
          <li>{t('Kaalnadai Bazar earns from the difference between the buyer\'s price and the seller\'s price.')}</li>
        </ol>
      </section>}
      {page === 'admin' && me && (me.role === 'admin' ? <Admin reload={load} loggedOut={loggedOut} /> : <Login done={loggedIn} />)}
    </main>
    {scrolled && <button type="button" className="totop" aria-label={t('Go to top')} title={t('Go to top')} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>↑</button>}
    <footer><strong>{t('Kaalnadai Bazar')}</strong><span>KaalnadaiBazar.in</span><a href="tel:+917601915355">{PHONE}</a></footer>
  </>;
}
