import { useState } from 'react';
import { api } from '@api';
import { Field, Err, CallButton } from './ui.jsx';
import { t } from './i18n.js';

function Forgot({ back }) {
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (password !== again) return setError('The two passwords are not the same.');
    try { setCode((await api.forgot(mobile, password)).code); } catch (x) { setError(x.message); }
  };
  if (code) return <section className="narrow done">
    <h1>{t('Request sent')}</h1>
    <p>{t('Call Kaalnadai Bazar from your mobile and tell us this code:')}</p>
    <p className="number">{code}</p>
    <p>{t('After we approve it, log in with your new password.')}</p>
    <CallButton />
    <button className="btn" onClick={back}>{t('Back to Login')}</button>
  </section>;
  return <section className="narrow">
    <h1>{t('Forgot password')}</h1>
    <form onSubmit={submit}>
      <Field label={t('Mobile number')}><input required type="tel" inputMode="numeric" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
      <Field label={t('New password')} hint={t('4 or more letters or numbers')}><input required type="password" minLength="4" maxLength="30" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <Field label={t('New password again')}><input required type="password" minLength="4" maxLength="30" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      <Err>{error}</Err>
      <button className="btn green">{t('Send request')}</button>
    </form>
    <button className="btn" onClick={back}>{t('Back to Login')}</button>
  </section>;
}

export default function Login({ done }) {
  const [forgot, setForgot] = useState(false);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { const { role } = await api.login(mobile, password); await done(role); }
    catch (x) { setError(x.message); setBusy(false); }
  };
  if (forgot) return <Forgot back={() => setForgot(false)} />;
  return <section className="narrow">
    <h1>{t('Login')}</h1>
    {api.demo && <p className="ok">{t('Preview: type 9000000001 for buyer, 9000000002 for seller or 7601915355 for admin, with any password.')}</p>}
    <form onSubmit={submit}>
      <Field label={t('Mobile number')}><input required type="tel" inputMode="numeric" autoComplete="username" value={mobile} onChange={(e) => setMobile(e.target.value)} /></Field>
      <Field label={t('Password')}><input required type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('Show password')}</label>
      <Err>{error}</Err>
      <button className="btn green" disabled={busy}>{t('LOGIN')}</button>
    </form>
    <p>{t('New here? Your login is made when you first')} <a href="#sell">{t('sell')}</a> {t('or')} <a href="#buy">{t('enquire')}</a>.</p>
    <button className="btn" onClick={() => setForgot(true)}>{t('Forgot password?')}</button>
    <CallButton />
  </section>;
}
