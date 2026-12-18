// Runs on the phone before a video is sent. Reads the length of an MP4/MOV video and wipes location and
// other tags inside it. Works on a Uint8Array and changes it in place. This is the phone-side check; the server checks the file again in apps-script/Video.gs.
export function prepareVideo(b) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const type = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  const u64 = (i) => view.getUint32(i) * 4294967296 + view.getUint32(i + 4);
  let seconds = null, isVideoFile = false;
  const walk = (start, end) => {
    for (let i = start; i + 8 <= end;) {
      let size = view.getUint32(i), head = 8;
      const kind = type(i + 4);
      if (size === 1 && i + 16 <= end) { size = u64(i + 8); head = 16; }
      if (size === 0) size = end - i;
      if (size < head || i + size > end) return;
      if (kind === 'ftyp') isVideoFile = true;
      else if (kind === 'udta' || kind === 'meta' || kind === 'uuid') {
        b[i + 4] = 0x66; b[i + 5] = 0x72; b[i + 6] = 0x65; b[i + 7] = 0x65; // "free"
        b.fill(0, i + head, i + size);
      } else if (kind === 'moov' || kind === 'trak' || kind === 'mdia') walk(i + head, i + size);
      else if (kind === 'mvhd') {
        const body = i + head, long = b[body] === 1;
        const scale = view.getUint32(body + (long ? 20 : 12));
        const length = long ? u64(body + 24) : view.getUint32(body + 16);
        if (scale) seconds = length / scale;
      }
      i += size;
    }
  };
  walk(0, b.length);
  return isVideoFile && seconds > 0 ? seconds : null;
}
