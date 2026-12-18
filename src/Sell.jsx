import { useState } from 'react';
import { api } from '@api';
import { CATEGORIES, inr } from './shared.js';
import { Field, Err, Password, CallButton, NameField, CatPic } from './ui.jsx';
import { t, say } from './i18n.js';

// Makes the photo small for slow networks and drops the location saved inside it.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

const blank = { sellerName: '', mobile: '', village: '', district: '', category: '', photos: [], price: '', pin: '', state: 'Tamil Nadu', pincode: '', landmark: '', lat: '', lon: '', weight: '', sex: '', milk: '', calvings: '', teeth: '', pregnant: false, vaccinated: false, breed: '', age: '', details: '', agree: false };

export default function Sell({ me, name, changed }) {
  const [f, setF] = useState(blank);
  const [state, setState] = useState({ busy: false, error: '', done: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const fail = (error) => setState({ error });
  const [video, setVideo] = useState(null); // { file, url }
  const [videoError, setVideoError] = useState('');
  const [locating, setLocating] = useState('');

  const chooseVideo = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setVideoError('');
    if (file.size > 40 * 1024 * 1024) return setVideoError('This video is over 40 MB. Record at a lower quality (720p) and try again.');
    const url = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => probe.duration > 15.9
      ? setVideoError(`This video is ${Math.round(probe.duration)} seconds. Please choose one of 15 seconds or less.`)
      : setVideo({ file, url });
    probe.onerror = () => setVideo({ file, url }); // the server checks what this browser cannot read
    probe.src = url;
  };
  const sendVideo = async (id) => {
    try { await api.uploadVideo(id, video.file); setVideo(null); setState({ done: true }); }
    catch (x) { setState({ done: true, videoFailed: x.message, id }); }
  };
  const locate = () => {
    setLocating('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setF((c) => ({ ...c, lat: coords.latitude.toFixed(5), lon: coords.longitude.toFixed(5) })); setLocating(''); },
      () => setLocating('Location was not found. You can leave this out.'), { timeout: 15000 });
  };

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 3 - f.photos.length);
    e.target.value = '';
    try {
      const urls = await Promise.all(files.map(shrink));
      setF((c) => ({ ...c, photos: [...c.photos, ...urls].slice(0, 3) }));
      setState({});
    } catch { fail('This photo did not open. Please choose another photo.'); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.category) return fail('Please choose the animal type.');
    if (!f.photos.length) return fail('Please add at least one photo.');
    setState({ busy: true });
    try {
      const { id } = await api.sell({ ...f, sellerName: f.sellerName || name, ...(me && { mobile: '', pin: '' }) });
      await changed(); setF(blank); window.scrollTo(0, 0);
      if (video) await sendVideo(id); else setState({ done: true });
    } catch (x) { fail(x.message); }
  };
  const input = (k, label, props) => <Field label={label}><input value={f[k]} onChange={set(k)} {...props} /></Field>;

  if (state.done) return <section className="narrow done">
    <h1>{t('✅ Sent!')}</h1>
    {state.videoFailed && <><Err>{t('Your animal was sent, but not the video.')} {say(state.videoFailed)}</Err>
      <button className="btn" onClick={() => sendVideo(state.id)}>{t('Try the video again')}</button></>}
    <p>{t('We will check your animal. It shows on the website after approval. Our messages to you come to My Messages.')}</p>
    <a className="btn green" href="#messages">{t('💬 Open My Messages')}</a>
    <button className="btn orange" onClick={() => setState({})}>{t('Sell another animal')}</button>
    <CallButton />
  </section>;

  return <section className="narrow">
    <h1>{t('Sell Animals')}</h1>
    <p>{t('Fill this form. Kaalnadai Bazar will talk to the buyers for you. Your mobile number is never shown to buyers.')}</p>
    <form onSubmit={submit}>
      <fieldset><legend>{t('Animal type')}</legend>
        <div className="choices">{CATEGORIES.map(([c, icon]) =>
          <label key={c}><input type="radio" name="category" value={c} checked={f.category === c} onChange={set('category')} /><span><CatPic type={c} icon={icon} />{t(c)}</span></label>)}</div>
      </fieldset>
      <fieldset><legend>{t('Animal photos (1 to 3)')}</legend>
        {f.photos.length < 3 && <label className="btn upload">{t('📷 Add photo')}<input type="file" accept="image/*" multiple onChange={addPhotos} /></label>}
        <div className="thumbs">{f.photos.map((p, i) => <figure key={i}><img src={p} alt={t('Your photo {n}', { n: i + 1 })} />
          <button type="button" onClick={() => setF({ ...f, photos: f.photos.filter((_, j) => j !== i) })}>{t('✕ Remove')}</button></figure>)}</div>
      </fieldset>
      <fieldset><legend>{t('Video (not compulsory, 15 seconds at most)')}</legend>
        {video ? <><video className="video" src={video.url} controls playsInline /><button type="button" className="btn" onClick={() => setVideo(null)}>{t('✕ Remove video')}</button></>
          : <label className="btn upload">{t('🎥 Add video')}<input type="file" accept="video/mp4,video/quicktime" onChange={chooseVideo} /></label>}
        <small>{t('Show the whole animal walking. Do not say or show your phone number.')}</small>
        <Err>{videoError}</Err>
      </fieldset>
      {input('weight', t('Live weight in kg (about)'), { type: 'number', inputMode: 'decimal', min: 0, max: 2000, step: 'any' })}
      {input('age', t('Age'), { maxLength: 20, placeholder: t('4 years') })}
      <Field label={t('Male or female')}><select value={f.sex} onChange={set('sex')}><option value="">{t('Choose')}</option>{['Female', 'Male', 'Mixed'].map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
      <Field label={t('Expected selling price (₹)')} hint={f.price > 0 ? inr(f.price) : t('Numbers only')}>
        <input required type="number" inputMode="numeric" min="100" value={f.price} onChange={set('price')} /></Field>
      <NameField saved={name} value={f.sellerName} onChange={(v) => setF((c) => ({ ...c, sellerName: v }))} />
      {!me && input('mobile', t('Mobile number'), { required: true, type: 'tel', inputMode: 'numeric', autoComplete: 'tel' })}
      {!me && <Password value={f.pin} onChange={set('pin')} hint={t('Make a password to read our messages. If you used this number before, type the same one.')} />}
      <fieldset><legend>{t('Where is the animal?')}</legend>
        {input('village', t('Village'), { required: true })}
        {input('district', t('District'), { required: true })}
        {input('state', t('State'), { maxLength: 30 })}
        {input('pincode', t('PIN code (not compulsory)'), { inputMode: 'numeric', pattern: '\\d{6}', maxLength: 6 })}
        {input('landmark', t('Street or landmark (only Kaalnadai Bazar sees this)'), { maxLength: 150 })}
        {window.isSecureContext && navigator.geolocation && <>
          <button type="button" className="btn" onClick={locate}>{t('📍 Use my current location')}</button>
          <small>{f.lat ? t('✅ Location added. Only Kaalnadai Bazar sees it.') : t(locating || 'Press this only if you are where the animal is.')}</small>
        </>}
      </fieldset>
      <details><summary>{t('Add more about the animal (not compulsory)')}</summary>
        {input('breed', t('Breed'), { maxLength: 30 })}
        {input('teeth', t('Number of teeth'), { type: 'number', inputMode: 'numeric', min: 0, max: 40 })}
        {['Cows', 'Goats', 'Sheep'].includes(f.category) && <>
          {input('milk', t('Milk per day (litres)'), { type: 'number', inputMode: 'decimal', min: 0, max: 80, step: 'any' })}
          {input('calvings', t('How many times has it given birth?'), { type: 'number', inputMode: 'numeric', min: 0, max: 20 })}
          <label className="check"><input type="checkbox" checked={f.pregnant} onChange={set('pregnant')} /> {t('Pregnant now')}</label>
        </>}
        <label className="check"><input type="checkbox" checked={f.vaccinated} onChange={set('vaccinated')} /> {t('Vaccinations are done')}</label>
        <Field label={t('Other details')}><textarea rows="3" maxLength="200" value={f.details} onChange={set('details')} /></Field>
      </details>
      <label className="check"><input required type="checkbox" checked={f.agree} onChange={set('agree')} /> {t('This is my animal. It is not for slaughter. I will get the price I agree with Kaalnadai Bazar. It may sell to the buyer at a higher price and keep the difference. Once it is booked, I cannot sell it to anyone else.')}</label>
      <Err>{state.error}</Err>
      <button className="btn orange" disabled={state.busy}>{state.busy ? t('Sending…') : t('SEND FOR APPROVAL')}</button>
    </form>
  </section>;
}
