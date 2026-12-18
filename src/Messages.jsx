import { useCallback, useEffect, useState } from 'react';
import { api } from '@api';
import { inr, animalName } from './shared.js';
import { OPEN, STATUS, TAGS, adminPrice } from './rules.js';
import { Field, Err, Thread, Confirm, Pic } from './ui.jsx';
import { t } from './i18n.js';

const LISTING = { pending: 'Waiting for approval', approved: 'On the website', rejected: 'Not on the website', booked: 'Booked', sold: 'Sold' };

// A sold or stopped deal: one line in a list, opened only if wanted.
function Past({ role, item, title, about, status, note }) {
  return <li><details>
    <summary><Pic src={item.photos[0]} alt="" /><span><strong>{title}</strong><small>{about}</small></span><span className="status">{t(status)}</span></summary>
    {note && <p className="ok">{note}</p>}
    <Thread messages={item.messages} me={role} />
  </details></li>;
}

// One private chat with Kaalnadai Bazar.
function Chat({ role, item, title, about, status, note, canReply, send, reload, children }) {
  const [text, setText] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const offered = adminPrice(item.messages);
  const last = item.messages.at(-1);
  const act = async (body) => {
    setBusy(true); setError('');
    try { await send(body); setText(''); setPrice(''); } catch (e) { setError(e.message); }
    await reload(); setBusy(false);
  };
  return <article className="panel">
    <div className="dealhead">
      <Pic src={item.photos[0]} alt="" />
      <div><h3>{title}</h3><p>{about}</p><span className="status">{t(status)}</span></div>
    </div>
    {note && <p className="ok">{note}</p>}
    <Thread messages={item.messages} me={role} />
    {canReply && <details open={last?.sender === 'admin'}>
      <summary>{t('💬 Write to Kaalnadai Bazar')}</summary>
      {offered && last?.sender === 'admin' &&
        <Confirm className="btn orange wide" ask={t('Agree to {x}? Once booked, it is final.', { x: inr(offered) })} onYes={() => act({ action: 'accept', price: offered })}>{t('👍 Accept {x}', { x: inr(offered) })}</Confirm>}
      <p>{t('Tap a message to choose it, then press Send.')}</p>
      <div className="actions">{TAGS[role].filter((tag) => item.status !== 'booked' || tag !== 'I do not want to sell now.').map((tag) => <button type="button" className="chip" aria-pressed={text === tag} key={tag} onClick={() => setText(tag)}>{t(tag)}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); act({ action: 'send', text, price }); }}>
        <Field label={t('Message')}><input maxLength="300" value={TAGS[role].includes(text) ? t(text) : text} onChange={(e) => setText(e.target.value)} /></Field>
        {item.status !== 'booked' && <Field label={t(role === 'seller' ? 'Price I will sell for (₹)' : 'Price I will pay (₹)')}><input type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>}
        <button className="btn green wide" disabled={busy}>{t('Send')}</button>
      </form>
    </details>}
    <Err>{error}</Err>
    {children?.(act)}
  </article>;
}

export default function Messages({ changed, loggedOut }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setData(await api.mine()); changed(); }
    catch (e) { if (e.status === 401) loggedOut(); else setError(e.message); }
  }, [changed, loggedOut]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);

  if (!data) return <p>{t(error || 'Loading…')}</p>;

  const selling = data.animals.filter((l) => l.status !== 'sold');
  const sold = data.animals.filter((l) => l.status === 'sold');
  const buying = data.buying.filter((e) => !['completed', 'closed'].includes(e.status));
  const ended = data.buying.filter((e) => ['completed', 'closed'].includes(e.status));
  const sellerNote = (l) => l.seller_agreed ? `${t(l.status === 'sold' ? '✅ Sold. You receive {x}.' : '🤝 Agreed. You receive {x}.', { x: inr(l.seller_agreed) })}${l.status === 'booked' ? ` ${t('The booking is final.')}` : ''}` : '';
  const buyerNote = (e) => e.agreed_price ? `${t(e.status === 'completed' ? '✅ Deal closed at {x}.' : e.status === 'booked' ? '📌 Booked for you at {x}.' : '🤝 You agreed to {x}.', { x: inr(e.agreed_price) })}${e.status === 'booked' ? ` ${t('The booking is final.')}` : ''}` : '';
  const buyerStatus = (e) => e.status === 'agreed' ? 'You agreed' : STATUS[e.status];

  return <section className="narrow">
    <h1>{t('My Messages')}</h1>
    <p>{t('You talk only with Kaalnadai Bazar. We speak to the other side for you.')}</p>
    <Err>{error}</Err>
    {!data.animals.length && !data.buying.length && <div className="empty"><p>{t('Nothing here yet.')}</p></div>}

    {selling.length > 0 && <h2>{t('Animals I am selling')}</h2>}
    {selling.map((l) => <Chat key={`s${l.id}`} role="seller" item={l} reload={load} send={(b) => api.sellerAct(l.id, b)}
      title={animalName(l)} about={t('Your price {x}', { x: inr(l.price) })} status={LISTING[l.status]} note={sellerNote(l)}
      canReply={['pending', 'approved', 'booked'].includes(l.status)} />)}

    {buying.length > 0 && <h2>{t('Animals I want to buy')}</h2>}
    {buying.map((e) => <Chat key={`b${e.id}`} role="buyer" item={e} reload={load} send={(b) => api.buyerAct(e.id, b)}
      title={animalName(e)} about={t('Price {x}', { x: inr(e.price) })} status={buyerStatus(e)} note={buyerNote(e)}
      canReply={OPEN.includes(e.status) || e.status === 'booked'}>
      {(act) => OPEN.includes(e.status) && <Confirm ask={t('Stop this enquiry?')} onYes={() => act({ action: 'stop' })}>{t('✕ I do not want this animal')}</Confirm>}
    </Chat>)}

    {sold.length + ended.length > 0 && <>
      <h2>{t('Sold and finished ({n})', { n: sold.length + ended.length })}</h2>
      <ul className="past">
        {sold.map((l) => <Past key={`s${l.id}`} role="seller" item={l} title={animalName(l)} about={t('Your price {x}', { x: inr(l.price) })} status={LISTING[l.status]} note={sellerNote(l)} />)}
        {ended.map((e) => <Past key={`b${e.id}`} role="buyer" item={e} title={animalName(e)} about={t('Price {x}', { x: inr(e.price) })} status={buyerStatus(e)} note={buyerNote(e)} />)}
      </ul>
    </>}
  </section>;
}
