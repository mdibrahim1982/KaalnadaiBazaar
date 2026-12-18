import { useEffect, useState } from 'react';
import { PHONE, TEL, inr, animalName } from './shared.js';
import { t, say, chatText } from './i18n.js';
import { api } from '@api';

// Asks once more before a step that cannot be undone.
export function Confirm({ children, ask, className = 'btn', onYes }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={className} onClick={() => setAsking(true)}>{children}</button>;
  return <span className="confirm"><strong>{ask}</strong>
    <button type="button" className="btn green" onClick={() => { setAsking(false); onYes(); }}>{t('Yes')}</button>
    <button type="button" className="btn" onClick={() => setAsking(false)}>{t('No')}</button></span>;
}

export const Password = ({ value, onChange, hint }) => <Field label={t('Password')} hint={hint}>
  <input required type="password" minLength="4" maxLength="30" autoComplete="current-password" value={value} onChange={onChange} /></Field>;

export const Thread = ({ messages, me, names = {} }) => <ul className="thread">{messages.map((m, i) =>
  <li key={i} className={m.sender === me ? 'mine' : ''}>
    <small>{m.sender === me ? t('You') : names[m.sender] || (m.sender === 'admin' ? t('Kaalnadai Bazar') : m.sender)}</small>
    {m.price ? <b>{inr(m.price)}</b> : null}{m.text && <span>{chatText(m.text)}</span>}</li>)}</ul>;

export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export const Err = ({ children }) => children ? <p className="error" role="alert">{say(children)}</p> : null;
export const CallButton = ({ className = 'btn green' }) => <a className={className} href={TEL}>📞 {t('Call')} {PHONE}</a>;

// The facts a buyer wants about the animal, showing only what the seller filled in.
export const Facts = ({ l }) => <dl className="facts">{[
  ['Live weight', l.weight && t('{n} kg', { n: l.weight })], ['Age', l.age], ['Sex', l.sex && t(l.sex)], ['Teeth', l.teeth], ['Milk per day', l.milk && t('{n} litres', { n: l.milk })],
  ['Calvings', l.calvings], ['Pregnant', l.pregnant ? t('Yes') : ''], ['Vaccinated', l.vaccinated ? t('Yes (seller says)') : ''],
].filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>;

// A photo. Photos that are not public yet (before approval) come as "kb-photo:ID" and are fetched when they are needed.
export function Pic({ src, alt = '', ...rest }) {
  const later = typeof src === 'string' && src.startsWith('kb-photo:');
  const [url, setUrl] = useState(later ? '' : src);
  useEffect(() => {
    if (!later) return void setUrl(src);
    let live = true;
    api.photo?.(src.slice(9)).then((u) => live && setUrl(u)).catch(() => {});
    return () => { live = false; };
  }, [src, later]);
  return url ? <img src={url} alt={alt} {...rest} /> : <span className="pic-wait" role="img" aria-label={alt} />;
}

// A video: a normal file, a public Drive video (shown in Drive's own player), or a private one fetched when asked for.
export function Video({ src }) {
  const [url, setUrl] = useState('');
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState('');
  if (!src) return null;
  if (src.startsWith('https://drive.google.com/')) return <iframe className="video" src={src} allow="autoplay" title={t('▶️ Watch video')} />;
  if (!src.startsWith('kb-video:')) return <video className="video" src={src} controls playsInline preload="metadata" />;
  if (url) return <video className="video" src={url} controls playsInline />;
  const load = async () => {
    setError(''); setPercent(1);
    try { setUrl(await api.videoUrl(src.slice(9), setPercent)); } catch (e) { setError(e.message); setPercent(0); }
  };
  return <>
    <Err>{error}</Err>
    <button type="button" className="btn" disabled={percent > 0} onClick={load}>{percent ? `${percent}%` : t('▶️ Watch video')}</button>
  </>;
}

export function AnimalCard({ l, onEnquire, isAdmin }) {
  return <article className="card">
    <div className="photos">{l.photos.map((p, i) => <Pic key={p} src={p} alt={t('{a}, photo {n}', { a: animalName(l), n: i + 1 })} loading="lazy" />)}</div>
    {l.photos.length > 1 && <small className="swipe">{t('Swipe for {n} photos', { n: l.photos.length })}</small>}
    <div className="body">
      <span className="price">{l.mine && `${t('Your price')} `}{inr(l.price)}</span>
      <h3>{animalName(l)}</h3>
      <p>📍 {[l.village, l.district, l.state].filter(Boolean).join(', ')}</p>
      <Facts l={l} />
      {l.video && <details><summary>{t('▶️ Watch video')}</summary><Video src={l.video} /></details>}
      {l.details && <p>{l.details}</p>}
      {isAdmin ? null
        : l.mine ? <a className="btn" href="#messages">{t('Your animal. See messages')}</a>
        : l.asked ? <a className="btn green" href="#messages">{t('💬 See messages')}</a>
        : <button className="btn orange" onClick={() => onEnquire(l)}>{t('ENQUIRE NOW')}</button>}
    </div>
  </article>;
}

// A real photo of the animal type if one has been added, else the drawing.
export function CatPic({ type, icon }) {
  const [missing, setMissing] = useState(false);
  return missing ? <b aria-hidden="true">{icon}</b>
    : <img className="catpic" src={`/categories/${type.toLowerCase()}.jpg`} alt="" onError={() => setMissing(true)} />;
}

export function Credits() {
  const [list, setList] = useState([]);
  useEffect(() => { fetch('/categories/credits.json').then((r) => r.json()).then((c) => setList(Object.entries(c))).catch(() => {}); }, []);
  if (!list.length) return null;
  return <details className="credits"><summary>{t('Photo credits')}</summary>
    <ul>{list.map(([k, c]) => <li key={k}><a href={c.page} target="_blank" rel="noreferrer">{c.author}, {c.license}</a></li>)}</ul></details>;
}

// A logged-in person's name is already known, so it is shown instead of asked again.
export function NameField({ saved, value, onChange }) {
  const [edit, setEdit] = useState(false);
  if (saved && !edit) return <p className="saved">{t('Your name')}: <strong>{saved}</strong>
    <button type="button" className="chip" onClick={() => { setEdit(true); onChange(saved); }}>{t('Change')}</button></p>;
  return <Field label={t('Your name')}><input required autoComplete="name" value={value} onChange={(e) => onChange(e.target.value)} /></Field>;
}
