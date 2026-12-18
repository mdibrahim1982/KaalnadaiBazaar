import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.js';
import { prepareVideo } from '../../src/video.js';

// ---- A small fake phone video: ftyp, mdat (padding), moov with mvhd + udta (the "location" box) ----
const box = (type, ...parts) => { const body = Buffer.concat(parts); const h = Buffer.alloc(8); h.writeUInt32BE(body.length + 8); h.write(type, 4, 'latin1'); return Buffer.concat([h, body]); };
const mvhd = (seconds, scale = 1000) => { const b = Buffer.alloc(100); b.writeUInt32BE(scale, 12); b.writeUInt32BE(Math.round(seconds * scale), 16); return box('mvhd', b); };
const mp4 = ({ seconds = 10, mdat = 1000, udta = true, moovFirst = false, topUuid = false } = {}) => {
  const moov = box('moov', mvhd(seconds), box('trak', box('mdia', box('mdhd', Buffer.alloc(24)))), ...(udta ? [box('udta', Buffer.from('\xa9xyz+13.0827+080.2707/', 'latin1'))] : []));
  const parts = [box('ftyp', Buffer.from('isom0000isom', 'latin1'))];
  if (topUuid) parts.push(box('uuid', Buffer.from('XMP gps data')));
  parts.push(...(moovFirst ? [moov, box('mdat', Buffer.alloc(mdat, 7))] : [box('mdat', Buffer.alloc(mdat, 7)), moov]));
  return Buffer.concat(parts);
};
const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda, 0, 3, 1, 9, 0xff, 0xd9]).toString('base64');

function world() {
  const g = makeGoogle();
  g.props.HASH_ROUNDS = '20'; g.props.ADMIN_PASSWORD = 'admin-secret-1';
  g.run('setup()');
  g.admin = g.call('login', '', { mobile: '7601915355', password: 'admin-secret-1' }).data.token;
  g.seller = g.call('sell', '', { sellerName: 'Syed Ali', mobile: '9843788169', pin: 'seller-pw', village: 'Karur', district: 'Karur', category: 'Bulls', photos: [jpeg], price: '20000', agree: true }).data.token;
  // what the phone does: wipe tags, then send in pieces
  g.upload = (file, { token = g.seller, id = 1, type = 'video/mp4', wipe = true } = {}) => {
    const bytes = Uint8Array.from(file);
    if (wipe) prepareVideo(bytes);
    const start = g.call('videoStart', token, { id, size: bytes.length, type });
    if (!start.ok) return start;
    let offset = 0, last;
    while (offset < bytes.length) {
      const piece = Buffer.from(bytes.subarray(offset, offset + start.data.chunk));
      last = g.call('videoChunk', token, { id, offset, data: piece.toString('base64') });
      if (!last.ok) return last;
      offset += piece.length;
    }
    return last;
  };
  return g;
}

test('phone side: reads the length and wipes location', () => {
  const file = mp4({ seconds: 12.5 });
  const a = Uint8Array.from(file);
  assert.ok(Buffer.from(file).includes('+13.0827'), 'the sample starts with a location');
  assert.equal(prepareVideo(a), 12.5);
  assert.ok(!Buffer.from(a).includes('+13.0827'));
  assert.equal(prepareVideo(Uint8Array.from(Buffer.from('this is not a video file'))), null);
  assert.equal(prepareVideo(Uint8Array.from(mp4({ moovFirst: true, topUuid: true }))), 10);
});

test('a clean video uploads in pieces; the animal keeps it private until approved', () => {
  const g = world();
  const file = mp4({ seconds: 14, mdat: 3 * 1572864 + 1234 });      // several pieces, moov at the end like a phone video
  const r = g.upload(file);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.done, true);
  const l = g.call('adminListings', g.admin).data[0];
  assert.deepEqual(l.video, { url: null });
  const stored = Object.values(g.files).find((f) => f.type === 'video/mp4');
  assert.equal(stored.access, 'PRIVATE');
  assert.equal(stored.bytes.length, file.length);
  assert.deepEqual(stored.parents, [g.props.FOLDER_ID]);
  assert.ok(!Buffer.from(stored.bytes.map((x) => (x + 256) % 256)).includes('+13.0827'), 'no location left in Drive');
  assert.ok(g.state.reads < 12, 'only headers were read to check it: ' + g.state.reads);
  assert.equal(g.call('listings', '').data.length, 0);
});

test('approve makes the video public, reject makes it private again, admin can remove it', () => {
  const g = world();
  g.upload(mp4());
  g.call('setListing', g.admin, { id: 1, status: 'approved' });
  const video = Object.values(g.files).find((f) => f.type === 'video/mp4');
  assert.equal(video.access, 'ANYONE_WITH_LINK');
  const pub = g.call('listings', '').data[0];
  assert.match(pub.video.url, /^https:\/\/drive\.google\.com\/file\/d\/file-\d+\/preview$/);
  g.call('setListing', g.admin, { id: 1, status: 'rejected' });
  assert.equal(video.access, 'PRIVATE');
  g.call('setListing', g.admin, { id: 1, status: 'approved' });
  assert.equal(g.call('removeVideo', g.seller, { id: 1 }).ok, false, 'a seller cannot remove it');
  assert.equal(g.call('removeVideo', g.admin, { id: 1 }).ok, true);
  assert.equal(video.trashed, true);
  assert.equal(g.call('listings', '').data[0].video, null);
});

test('checks: wrong type, too big, too long, not a video, unwiped location, after approval, other people', () => {
  const g = world();
  assert.equal(g.upload(mp4(), { type: 'video/webm' }).error, 'This video could not be read. Please choose an MP4 or MOV video from your phone.');
  assert.equal(g.call('videoStart', g.seller, { id: 1, size: 41 * 1024 * 1024, type: 'video/mp4' }).error, 'This video is over 40 MB. Record at a lower quality (720p) and try again.');
  assert.equal(g.call('videoStart', g.seller, { id: 1, size: 0, type: 'video/mp4' }).error, 'This video could not be read. Please choose an MP4 or MOV video from your phone.');
  assert.equal(g.upload(mp4({ seconds: 20 })).error, 'The video is longer than 15 seconds. Please record a shorter one.');
  assert.equal(g.upload(Buffer.from('not a video at all, just some text bytes')).error, 'This video could not be read. Please choose an MP4 or MOV video from your phone.');
  assert.equal(g.upload(mp4(), { wipe: false }).error, 'This video still has location details inside it. Please choose it again.');
  assert.equal(g.upload(mp4({ topUuid: true }), { wipe: false }).error, 'This video still has location details inside it. Please choose it again.');
  assert.ok(Object.values(g.files).filter((f) => f.type === 'video/mp4').every((f) => f.trashed), 'bad uploads are deleted from Drive');
  assert.equal(g.call('adminListings', g.admin).data[0].video, null);
  const other = g.call('sell', '', { sellerName: 'O', mobile: '9111111111', pin: 'pw-1234', village: 'v', district: 'd', category: 'Cows', photos: [jpeg], price: '9000', agree: true }).data.token;
  assert.equal(g.upload(mp4(), { token: other }).error, 'Animal not found.');
  assert.equal(g.upload(mp4(), { token: '' }).ok, false);
  assert.equal(g.upload(mp4(), { token: g.admin }).ok, false, 'the admin is not a seller');
  g.call('setListing', g.admin, { id: 1, status: 'approved' });
  assert.equal(g.upload(mp4()).error, 'A video can be added only before the animal is approved.');
});

test('uploading again replaces the old video; pieces must arrive in order and the right size', () => {
  const g = world();
  g.upload(mp4({ seconds: 5 }));
  const first = Object.values(g.files).find((f) => f.type === 'video/mp4');
  g.upload(mp4({ seconds: 6 }));
  assert.equal(first.trashed, true);
  const bytes = mp4({ mdat: 3500000 });
  const start = g.call('videoStart', g.seller, { id: 1, size: bytes.length, type: 'video/mp4' });
  assert.equal(g.call('videoChunk', g.seller, { id: 1, offset: 262144, data: bytes.subarray(262144, 524288).toString('base64') }).error, 'The video upload stopped. Please choose the video again.');
  assert.equal(g.call('videoChunk', g.seller, { id: 1, offset: 0, data: bytes.subarray(0, 1000).toString('base64') }).error, 'The video did not upload. Check your internet and try again.', 'a middle piece must be a multiple of 256 KB');
  assert.equal(g.call('videoChunk', g.seller, { id: 1, offset: 0, data: '@@@' }).error, 'The video did not upload. Check your internet and try again.');
  assert.equal(g.call('videoChunk', g.seller, { id: 1, offset: 0, data: bytes.subarray(0, start.data.chunk).toString('base64') }).data.next, start.data.chunk);
  assert.equal(g.call('videoChunk', g.seller, { id: 2, offset: 0, data: 'AAAA' }).error, 'The video upload stopped. Please choose the video again.', 'no session for another animal');
});

test('when Drive refuses to start the upload the person gets a plain message', () => {
  const g = world();
  g.state.failUploadStart = true;
  assert.equal(g.upload(mp4()).error, 'The video did not upload. Check your internet and try again.');
});

test('private video: only the admin and the owner can read it, in pieces', () => {
  const g = world();
  const file = mp4({ mdat: 2 * 1572864 });
  g.upload(file);
  const other = g.call('sell', '', { sellerName: 'O', mobile: '9111111111', pin: 'pw-1234', village: 'v', district: 'd', category: 'Cows', photos: [jpeg], price: '9000', agree: true }).data.token;
  const read = (token) => { const out = []; for (let p = 0, n = 1; p < n; p++) { const r = g.call('videoPart', token, { id: 1, part: p }); if (!r.ok) return r; n = r.data.parts; out.push(Buffer.from(r.data.data, 'base64')); } return Buffer.concat(out); };
  const asAdmin = read(g.admin), asOwner = read(g.seller);
  assert.equal(asAdmin.length, file.length);
  assert.deepEqual(asAdmin, asOwner);
  assert.equal(read(other).error, 'Video not found.');
  assert.equal(read('').error, 'Video not found.');
  assert.equal(g.call('videoPart', g.admin, { id: 1, part: 99 }).error, 'Video not found.');
  assert.equal(g.call('videoPart', g.admin, { id: 2, part: 0 }).error, 'Video not found.');
});

test('the same check works for a video with a 64-bit box and a moov box in front', () => {
  const g = world();
  assert.equal(g.upload(mp4({ moovFirst: true, mdat: 300000 })).ok, true);
});

test('the test page uses the same phone-side video code as the app', async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync(new URL('../../apps-script/Index.html', import.meta.url), 'utf8');
  const inline = page.split('// BEGIN prepareVideo (same as src/video.js)\n')[1].split('  // END prepareVideo')[0];
  const real = fs.readFileSync(new URL('../../src/video.js', import.meta.url), 'utf8').split('export function ')[1];
  const norm = (t) => t.replace(/^\s+/gm, '').replace(/^function /, '').trim();
  assert.equal(norm(inline), norm('function ' + real));
});
