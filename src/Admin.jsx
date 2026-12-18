import { useCallback, useEffect, useState } from 'react';
import { api } from '@api';
import { inr, animalName } from './shared.js';
import { Field, Err, Thread, Confirm, Facts, Video, Pic } from './ui.jsx';
import { OPEN, STATUS, adminPrice, CANCEL } from './rules.js';
import { t } from './i18n.js';

const Call = ({ n }) => <a href={`tel:+91${n}`}>📞 {n}</a>;

// A private chat between the admin and one person.
function Chat({ who, messages, send, open }) {
  const [message, setMessage] = useState('');
  const [price, setPrice] = useState('');
  return <details open={open}>
    <summary>{t(`Chat with ${who.toLowerCase()}`)} ({messages.length}){open ? ` ${t('🔔 reply needed')}` : ''}</summary>
    <Thread messages={messages} me="admin" names={{ [who.toLowerCase()]: t(who) }} />
    <form className="actions" onSubmit={async (e) => { e.preventDefault(); if (await send({ message, price: price || undefined })) { setMessage(''); setPrice(''); } }}>
      <input maxLength="300" aria-label={t(`Message to ${who.toLowerCase()}`)} placeholder={t(`Message to ${who.toLowerCase()}`)} value={message} onChange={(e) => setMessage(e.target.value)} />
      <input type="number" aria-label={t(`Price offered to ${who.toLowerCase()}`)} placeholder={t('Offer a price (₹)')} value={price} onChange={(e) => setPrice(e.target.value)} />
      <button className="btn">{t(`Send to ${who.toLowerCase()}`)}</button>
    </form>
  </details>;
}

function Animal({ l, act }) {
  const [sale, setSale] = useState(l.sale_price);
  const canPrice = ['pending', 'approved', 'rejected'].includes(l.status);
  const change = (body) => act(() => api.setListing(l.id, body));
  const gets = l.seller_agreed ?? l.price;
  return <div className="panel">
    <h3>{t('No. {n}', { n: l.id })}: {animalName(l)} <span className="status">{t(l.status)}</span></h3>
    <div className="thumbs">{l.photos.map((p, i) => <a key={i} href={p.startsWith('kb-') ? undefined : p} target="_blank" rel="noreferrer"><Pic src={p} alt={t('Photo {n}', { n: i + 1 })} /></a>)}</div>
    <p>{t('Seller')}: {l.seller_name}, <Call n={l.mobile} />, {l.village}, {l.district}</p>
    <Facts l={l} />
    {l.details && <p>{l.details}</p>}
    <p>📍 {[l.landmark, l.village, l.district, l.state, l.pincode].filter(Boolean).join(', ')}
      {l.lat != null && <> <a href={`https://www.google.com/maps?q=${l.lat},${l.lon}`} target="_blank" rel="noreferrer">{t('Open in Maps')}</a></>}</p>
    {l.video && <>
      <Video src={l.video} />
      <p>{t('Watch with sound: check that no phone number or name is shown or spoken.')}</p>
      <Confirm ask={t('Delete this video?')} onYes={() => act(() => api.removeVideo(l.id))}>{t('Remove video')}</Confirm>
    </>}
    <p>{t('Seller asks')} <strong>{inr(l.price)}</strong>{l.seller_agreed ? <>, {t('agreed')} <strong>{inr(l.seller_agreed)}</strong></> : null}. {t('Buyers see')} <strong>{inr(l.sale_price)}</strong>. {t('Your margin')} {inr(l.sale_price - gets)}.</p>
    {canPrice && <Field label={t('Selling price shown to buyers (₹)')}><input type="number" value={sale} onChange={(e) => setSale(e.target.value)} /></Field>}
    <div className="actions">
      {canPrice && l.status !== 'pending' && <button className="btn" onClick={() => change({ salePrice: sale })}>{t('Save price')}</button>}
      {['pending', 'rejected'].includes(l.status) && <button className="btn green" onClick={() => change({ status: 'approved', salePrice: sale })}>{t('Approve at this price')}</button>}
      {['pending', 'approved'].includes(l.status) && <button className="btn" onClick={() => change({ status: 'rejected' })}>{t(l.status === 'pending' ? 'Reject' : 'Remove from website')}</button>}
    </div>
    <Chat who="Seller" messages={l.messages} open={l.needsReply} send={change} />
  </div>;
}

function Enquiry({ e, l, act }) {
  const [notes, setNotes] = useState(e.notes);
  const [pays, setPays] = useState('');
  const [gets, setGets] = useState('');
  const [charge, setCharge] = useState('');
  const done = ['completed', 'closed'].includes(e.status);
  // Until the admin types a figure, use what has been agreed, else the listed prices.
  const buyerPrice = pays || e.agreed_price || l.sale_price;
  const sellerPrice = gets || l.seller_agreed || l.price;
  const change = (body) => act(() => api.setEnquiry(e.id, body));
  const offered = adminPrice(l.messages);
  return <div className={`panel${e.status === 'agreed' ? ' ready' : ''}`}>
    <h3>{animalName(l)} ({t('No. {n}', { n: l.id })}) <span className="status">{t(STATUS[e.status])}</span></h3>
    <p>{t('Buyer sees')} {inr(l.sale_price)}{e.agreed_price ? <>, {t('agreed')} <strong>{inr(e.agreed_price)}</strong></> : null}. {t('Seller asks')} {inr(l.price)}
      {l.seller_agreed ? <>, {t('agreed')} <strong>{inr(l.seller_agreed)}</strong></> : offered ? <>, {t('you offered {x}', { x: inr(offered) })}</> : null}.</p>
    <p>{t('Buyer')}: {e.buyer_name}, <Call n={e.mobile} /></p>
    <p>{t('Seller')}: {l.seller_name}, <Call n={l.mobile} />, {l.village}, {l.district} {t('(chat with the seller is under Animals)')}</p>
    {!!e.transport && <p>{t('🚚 Transport wanted to {x}. Buyer pays.', { x: e.place })}</p>}
    <Chat who="Buyer" messages={e.messages} open={e.needsReply && !done} send={change} />
    <Field label={t('Private notes')}><textarea rows="2" value={notes} onChange={(ev) => setNotes(ev.target.value)} onBlur={() => notes !== e.notes && change({ notes })} /></Field>
    {!done && <div className="sale">
      <div className="two-up">
        <Field label={t('Buyer pays (₹)')}><input type="number" value={buyerPrice} onChange={(ev) => setPays(ev.target.value)} /></Field>
        <Field label={t('Seller gets (₹)')}><input type="number" value={sellerPrice} onChange={(ev) => setGets(ev.target.value)} /></Field>
      </div>
      <p>{t('You earn')} <strong>{inr(buyerPrice - sellerPrice)}</strong></p>
      {e.status === 'booked' && !!e.transport && <Field label={t('Transport charge, paid by buyer (₹)')}><input type="number" value={charge} onChange={(ev) => setCharge(ev.target.value)} /></Field>}
      <div className="actions">
        {OPEN.includes(e.status) && <Confirm className="btn orange" ask={t('Both have agreed? A booking is final. Book?')} onYes={() => change({ status: 'booked', buyerPrice, sellerPrice })}>{t('Book animal')}</Confirm>}
        {e.status === 'booked' && <>
          <Confirm className="btn orange" ask={t('Money and animal handed over?')} onYes={() => act(() => api.completeSale(e.id, { price: buyerPrice, sellerAmount: sellerPrice, transportCharge: charge }))}>{t('Close deal (record sale)')}</Confirm>
          <Confirm ask={t('Cancel: did the buyer fail to pay or back out?')} onYes={() => change({ status: 'closed', reason: CANCEL[0] })}>{t('Cancel: buyer backed out')}</Confirm>
          <Confirm ask={t('Cancel: is there a problem with the animal?')} onYes={() => change({ status: 'closed', reason: CANCEL[1] })}>{t('Cancel: animal problem')}</Confirm>
        </>}
        {e.status !== 'booked' && <Confirm ask={t('Stop this enquiry?')} onYes={() => change({ status: 'closed' })}>{t('Stop enquiry')}</Confirm>}
      </div>
    </div>}
  </div>;
}

function ResetPin({ act }) {
  const [f, setF] = useState({ mobile: '', pin: '' });
  return <details className="panel"><summary>{t('Reset a forgotten password')}</summary>
    <p>{t('Call the number first to be sure it is the right person.')}</p>
    <form onSubmit={(e) => { e.preventDefault(); act(async () => { await api.setPin(f.mobile, f.pin); setF({ mobile: '', pin: '' }); }); }}>
      <Field label={t('Mobile number')}><input required type="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></Field>
      <Field label={t('New password')}><input required minLength="4" maxLength="30" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} /></Field>
      <button className="btn">{t('Save password')}</button>
    </form></details>;
}

function Tools({ changed }) {
  const [found, setFound] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const count = useCallback(() => api.testData().then(setFound).catch((e) => setError(e.message)), []);
  useEffect(() => { count(); }, [count]);
  const run = async (job) => {
    setBusy(true); setNote(''); setError('');
    try { setNote(await job()); } catch (e) { setError(e.message); }
    await count(); await changed(); setBusy(false);
  };
  const photos = async () => {
    const { results } = await api.getPhotos();
    const n = (status) => results.filter((r) => r.status === status).length;
    return t('Photos downloaded: {a}. Already there: {b}. Failed: {c}.', { a: n('downloaded'), b: n('kept'), c: n('failed') });
  };
  return <>
    {!api.noCategoryPhotos && <div className="panel">
      <h3>{t('Animal type photos')}</h3>
      <p>{t('Downloads one free photo for each animal type. Your own photos are kept.')}</p>
      <button className="btn green" disabled={busy} onClick={() => run(photos)}>{t('Download photos')}</button>
    </div>}
    <div className="panel">
      <h3>{t('Test data')}</h3>
      {found && <p>{t('Test animals: {a}. Test enquiries: {b}.', { a: found.animals, b: found.enquiries })}</p>}
      <p>{t('Do not add test data when real customers use the site: the test password is public.')}</p>
      <p>{t('Test logins: 6000000001 to 6000000005. Password: test1234')}</p>
      {!!found?.realEnquiriesOnTestAnimals && <p className="error">{t('Real enquiries on test animals: {n}. They will be removed too.', { n: found.realEnquiriesOnTestAnimals })}</p>}
      <div className="actions">
        {found?.animals === 0 && <Confirm className="btn" ask={t('Add test data to this site?')} onYes={() => run(async () => { await api.addTestData(); return t('Test data added.'); })}>{t('Add test data')}</Confirm>}
        {(found?.animals > 0 || found?.enquiries > 0) && <Confirm className="btn orange" ask={t('Remove all test data? A copy of the database is saved first.')} onYes={() => run(async () => { await api.removeTestData(); return t('Test data removed.'); })}>{t('Remove test data')}</Confirm>}
      </div>
    </div>
    {busy && <p>{t('Loading…')}</p>}
    {note && <p className="ok" role="status">{note}</p>}
    <Err>{error}</Err>
  </>;
}

export default function Admin({ reload, loggedOut }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('animals');

  const load = useCallback(async () => {
    try { setData(await api.overview()); }
    catch (e) { if (e.status === 401) loggedOut(); else setError(e.message); }
  }, [loggedOut]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  const act = async (fn) => { setError(''); let ok = true; try { await fn(); } catch (e) { setError(e.message); ok = false; window.scrollTo(0, 0); } await load(); reload(); return ok; };

  if (!data) return <p>{t(error || 'Loading…')}</p>;

  const byId = new Map(data.listings.map((l) => [l.id, l]));
  const order = { pending: 0, approved: 1, booked: 2, rejected: 3, sold: 4 };
  const count = { animals: data.listings.filter((l) => l.status === 'pending' || l.needsReply).length,
    enquiries: data.enquiries.filter((e) => !['completed', 'closed'].includes(e.status) && (e.needsReply || e.status === 'agreed')).length };
  const total = data.sales.reduce((n, s) => n + s.commission, 0);

  return <section className="admin">
    <h1>{t('Admin')}</h1>
    <div className="actions">
      {[['animals', t('Animals / Sellers ({n})', { n: count.animals })], ['enquiries', t('Buyers ({n})', { n: count.enquiries })], ['sales', t('Sales')], ['tools', t('Tools')]].map(([k, label]) =>
        <button key={k} className={`btn${tab === k ? ' green' : ''}`} onClick={() => setTab(k)}>{label}</button>)}
    </div>
    <Err>{error}</Err>
    {data.resets.map((r) => <div className="panel ready" key={`${r.mobile}-${r.code}`}>
      <h3>{t('Password request:')} <Call n={r.mobile} /></h3>
      <p>{t('Call this number. Ask: "Did you ask for a new password? What code do you see?" Approve only if they say')} <strong>{r.code}</strong>.</p>
      <div className="actions">
        <Confirm className="btn orange" ask={t('Did they tell you the same code?')} onYes={() => act(() => api.answerReset(r.mobile, true))}>{t('Approve new password')}</Confirm>
        <Confirm ask={t('Reject this request?')} onYes={() => act(() => api.answerReset(r.mobile, false))}>{t('Reject')}</Confirm>
      </div>
    </div>)}
    <ResetPin act={act} />
    {tab === 'animals' && (data.listings.length ? [...data.listings].sort((a, b) => b.needsReply - a.needsReply || order[a.status] - order[b.status])
      .map((l) => <Animal key={`${l.id}-${l.status}-${l.sale_price}`} l={l} act={act} />) : <p>{t('No animals sent yet.')}</p>)}
    {tab === 'enquiries' && (data.enquiries.length ? [...data.enquiries].sort((a, b) => (b.status === 'agreed') - (a.status === 'agreed'))
      .map((e) => <Enquiry key={`${e.id}-${e.status}`} e={e} l={byId.get(e.listing_id)} act={act} />) : <p>{t('No enquiries yet.')}</p>)}
    {tab === 'tools' && <Tools changed={async () => { await load(); reload(); }} />}
    {tab === 'sales' && <>
      <p className="total">{t('Total earnings:')} <strong>{inr(total)}</strong></p>
      {data.sales.map((s) => <div className="panel" key={s.id}>
        <h3>{animalName(byId.get(s.listing_id))} ({t('No. {n}', { n: s.listing_id })})</h3>
        <p>{t('Buyer paid {a}. Seller got {b}. You earned {c}.', { a: inr(s.price), b: inr(s.price - s.commission), c: inr(s.commission) })}{s.transport_charge ? ` ${t('Transport {x}.', { x: inr(s.transport_charge) })}` : ''}</p>
      </div>)}
    </>}
  </section>;
}
