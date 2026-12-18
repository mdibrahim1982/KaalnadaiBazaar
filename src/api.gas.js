// The functions the screens call, talking to Google Apps Script (google.script.run). src/demo.js has the same functions with sample data.
// Everything the screens get back looks the same as before, so the screens do not need to know which one they use.
import { prepareVideo } from './video.js';

const OFFLINE = 'No internet. Please check and try again.';
const VIDEO_FAILED = 'The video did not upload. Check your internet and try again.';
const KEY = 'kb-login';

// The login token lives in memory, and in the browser's storage when the frame allows it (it often does not).
let token = '';
try { token = localStorage.getItem(KEY) || ''; } catch { /* no storage: the login lasts until the page is closed */ }
const keep = (t) => { token = t || ''; try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

// One call to the server. Gives the data, or throws an error with a plain message and a status (401 = please log in).
const run = (name, args = {}) => new Promise((resolve, reject) => {
  const server = globalThis.google?.script?.run;
  if (!server) return reject(Object.assign(new Error(OFFLINE), { network: true }));
  server
    .withSuccessHandler((r) => (r && r.ok ? resolve(r.data) : reject(Object.assign(new Error(r?.error || 'Please try again.'), { status: r?.status }))))
    .withFailureHandler(() => reject(Object.assign(new Error(OFFLINE), { network: true })))
    .api(name, token, args);
});

// Photos and videos that are not public yet (before approval) are fetched on demand, so the lists stay light.
const photoSrc = (p) => p.url || `kb-photo:${p.id}`;
const withMedia = (l) => ({ ...l, photos: l.photos.map(photoSrc), ...('video' in l && { video: l.video ? l.video.url || `kb-video:${l.id}` : null }) });
const photoCache = new Map();

const base64 = (bytes) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = () => reject(new Error(VIDEO_FAILED));
  r.readAsDataURL(new Blob([bytes]));
});

export const api = {
  demo: false,
  noCategoryPhotos: true, // the pictures on the home page come with the site; there is nothing to download
  listings: async () => (await run('listings')).map(withMedia),
  sell: async (b) => { const r = await run('sell', b); if (r.token) keep(r.token); return r; },
  enquire: async (b) => { const r = await run('enquire', b); if (r.token) keep(r.token); return r; },
  me: async () => { const r = await run('me'); if (!r.role && token) keep(''); return r; },
  login: async (mobile, password) => { const r = await run('login', { mobile, password }); keep(r.token); return { role: r.role }; },
  forgot: (mobile, password) => run('forgot', { mobile, password }),
  logout: async () => { try { await run('logout'); } finally { keep(''); } },
  answerReset: (mobile, approve) => run('answerReset', { mobile, approve }),
  setPin: (mobile, pin) => run('setPin', { mobile, pin }),

  mine: async () => {
    const r = await run('mine');
    return { ...r, animals: r.animals.map(withMedia), buying: r.buying.map(withMedia) };
  },
  buyerAct: (id, body) => run('buyerAct', { ...body, id }),
  sellerAct: (id, body) => run('sellerAct', { ...body, id }),

  overview: async () => {
    const r = await run('overview');
    return { ...r, listings: r.listings.map(withMedia) };
  },
  setListing: (id, body) => run('setListing', { ...body, id }),
  setEnquiry: (id, body) => run('setEnquiry', { ...body, id }),
  completeSale: (id, body) => run('completeSale', { ...body, id }),

  // A private photo (before approval) as a data: address, kept for the rest of the visit.
  photo: (id) => {
    if (!photoCache.has(id)) photoCache.set(id, run('photo', { id }).then((r) => r.url).catch((e) => { photoCache.delete(id); throw e; }));
    return photoCache.get(id);
  },

  // One short video, sent in pieces. The phone wipes location tags first; the server checks the file again.
  uploadVideo: async (id, file) => {
    if (file.size > 40 * 1024 * 1024) throw new Error('This video is over 40 MB. Record at a lower quality (720p) and try again.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const seconds = prepareVideo(bytes);
    if (!seconds) throw new Error('This video could not be read. Please choose an MP4 or MOV video from your phone.');
    if (seconds > 15.9) throw new Error('The video is longer than 15 seconds. Please record a shorter one.');
    try {
      const { chunk } = await run('videoStart', { id, size: bytes.length, type: file.type === 'video/quicktime' ? file.type : 'video/mp4' });
      for (let offset = 0; offset < bytes.length; offset += chunk) {
        await run('videoChunk', { id, offset, data: await base64(bytes.subarray(offset, offset + chunk)) });
      }
    } catch (e) { throw e.network ? new Error(VIDEO_FAILED) : e; }
  },
  removeVideo: (id) => run('removeVideo', { id }),
  // A private video is read in pieces and played from memory.
  videoUrl: async (id, progress = () => {}) => {
    const parts = [];
    for (let p = 0, n = 1; p < n; p++) {
      const r = await run('videoPart', { id, part: p });
      n = r.parts;
      const bin = atob(r.data);
      parts.push(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
      progress(Math.round(((p + 1) * 100) / n));
    }
    return URL.createObjectURL(new Blob(parts, { type: 'video/mp4' }));
  },

  // The admin's Tools tab
  testData: () => run('testData'),
  addTestData: () => run('addTestData'),
  removeTestData: () => run('removeTestData'),
};
