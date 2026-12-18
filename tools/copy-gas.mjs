// Copies the finished Google Apps Script page to apps-script/App.html and tells you how big it is.
import { copyFileSync, statSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../gas-build/index.html', import.meta.url));
const to = fileURLToPath(new URL('../apps-script/App.html', import.meta.url));
copyFileSync(from, to);
const kb = Math.round(statSync(to).size / 1024);
const html = readFileSync(to, 'utf8');
console.log(`apps-script/App.html is ready: ${kb} KB`);
if (/<\?|\?>/.test(html.replace(/<\?xml[^>]*\?>/g, '')) ) console.log('Warning: the page contains "<?" or "?>", which Apps Script could read as a template tag.');
if (kb > 1500) console.log('Warning: the page is large. Pasting it into the Apps Script editor may be slow.');
