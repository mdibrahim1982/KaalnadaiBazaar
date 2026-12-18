import { useEffect, useRef, useState } from 'react';
import { api } from '@api';
import { CATEGORIES, inr, animalName } from './shared.js';
import { AnimalCard, Field, Err, Password, NameField } from './ui.jsx';
import { nav } from './nav.js';
import { t } from './i18n.js';

function Enquiry({ l, me, saved, close, changed }) {
  const ref = useRef(null);
  const [f, setF] = useState({ name: '', mobile: '', offer: '', message: '', pin: '', transport: false, place: '' });
  const [state, setState] = useState({ busy: false, error: '', done: false });
  useEffect(() => { ref.current.showModal(); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setState({ busy: true, error: '', done: false });
    try { await api.enquire({ ...f, name: f.name || saved, listingId: l.id, ...(me && { mobile: '', pin: '' }) }); await changed(); setState({ done: true }); } catch (x) { setState({ error: x.message }); }
  };
  return <dialog ref={ref} onClose={close} aria-labelledby="enq">
    <button className="close" onClick={() => ref.current.close()} aria-label={t('Close')}>✕</button>
    <h2 id="enq">{animalName(l)}, {inr(l.price)}</h2>
    {state.done ? <>
      <p className="ok" role="status">{t('✅ Sent to Kaalnadai Bazar. Check My Messages for our reply.')}</p>
      <a className="btn green" href="#messages">{t('💬 Open My Messages')}</a>
    </> : <form onSubmit={submit}>
      <NameField saved={saved} value={f.name} onChange={(v) => setF((c) => ({ ...c, name: v }))} />
      {!me && <Field label={t('Mobile number')}><input required type="tel" inputMode="numeric" value={f.mobile} onChange={set('mobile')} autoComplete="tel" /></Field>}
      <Field label={t('Your price in ₹ (if you want to bargain)')}><input type="number" inputMode="numeric" value={f.offer} onChange={set('offer')} /></Field>
      <Field label={t('Message to Kaalnadai Bazar (not compulsory)')}><input maxLength="200" value={f.message} onChange={set('message')} /></Field>
      {!me && <Password value={f.pin} onChange={set('pin')} hint={t('Make a password to see our replies. If you used this number before, type the same one.')} />}
      <label className="check"><input type="checkbox" checked={f.transport} onChange={set('transport')} /> {t('🚚 I need transport. I will pay the charge.')}</label>
      {f.transport && <Field label={t('Deliver to (village and district)')}><input required value={f.place} onChange={set('place')} /></Field>}
      <Err>{state.error}</Err>
      <button className="btn orange" disabled={state.busy}>{state.busy ? t('Sending…') : t('Send enquiry')}</button>
    </form>}
  </dialog>;
}

export default function Buy({ listings, category, setCategory, me, saved, isAdmin, changed }) {
  const [picked, setPicked] = useState(null);
  const shown = (listings || []).filter((l) => !category || l.category === category);
  return <section>
    {category && <button type="button" className="back" onClick={() => { setCategory(''); nav.go('home'); }}>← {t('Back')}</button>}
    <h1>{t('Buy Animals')}</h1>
    <div className="pills" role="group" aria-label={t('Animal type')}>
      <button type="button" aria-pressed={!category} className={category ? '' : 'on'} onClick={() => setCategory('')}>{t('All animals')}</button>
      {CATEGORIES.map(([c, icon]) => <button key={c} type="button" aria-pressed={category === c} className={category === c ? 'on' : ''} onClick={() => setCategory(c)}><i aria-hidden="true">{icon}</i>{t(c)}</button>)}
    </div>
    {listings && !shown.length && <div className="empty"><p>{t('No animals here yet. Call us and tell us what you need.')}</p><CallButton /></div>}
    <div className="grid">{shown.map((l) => <AnimalCard key={l.id} l={l} onEnquire={setPicked} isAdmin={isAdmin} />)}</div>
    {picked && <Enquiry l={picked} me={me} saved={saved} changed={changed} close={() => setPicked(null)} />}
  </section>;
}
