import { TA } from './ta.js';
import { TAGS, CANCEL } from './rules.js';

// Tamil unless this browser has chosen English.
let lang = 'ta';
try { if (localStorage.getItem('kb_lang') === 'en') lang = 'en'; } catch { /* storage is off */ }

export const getLang = () => lang;
export function setLang(next) {
  lang = next;
  try { localStorage.setItem('kb_lang', next); } catch { /* storage is off */ }
  if (typeof document !== 'undefined') document.documentElement.lang = next;
}

export const t = (key, vars = {}) => ((lang === 'ta' && TA[key]) || key).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);

// Sentences with a changing part, such as an amount or the name of a box.
const PATTERNS = [
  'Please remove phone numbers or links from {x}. Buyers contact Kaalnadai Bazar.', 'Please enter {x} in rupees (numbers only).',
  'This video is {x} seconds. Please choose one of 15 seconds or less.', 'Please make {x} shorter.', 'Please check {x}.', 'Please enter {x}.',
  'I agree to {x}.', 'The booking is cancelled because {x}.',
].map((key) => [key, new RegExp(`^${key.replace(/[.?()]/g, '\\$&').replace('{x}', '(.+?)')}$`)]);

function sentence(text) {
  if (TA[text]) return t(text);
  for (const [key, re] of PATTERNS) { const m = text.match(re); if (m) return t(key, { x: t(m[1]) }); }
  return text;
}
// Error messages arrive in English from the server.
export const say = (text) => (typeof text === 'string' ? sentence(text) : text);
// In a chat, translate only our ready-made messages. Words a person typed stay as typed.
const READY = [...TAGS.buyer, ...TAGS.seller, 'I am not going ahead.', 'I am interested in this animal.'];
export const chatText = (text) => (READY.includes(text) || /^I agree to ₹[\d,]+\.$/.test(text) || CANCEL.some((c) => text === `The booking is cancelled because ${c}.`) ? sentence(text) : text);
