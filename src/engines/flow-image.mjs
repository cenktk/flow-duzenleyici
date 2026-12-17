import { hasValidPngChunks } from "./png-inspect.mjs";

// A filename or a magic number alone can match an unfinished download.
// Check framing before making a project or acknowledging the Flow receipt.
function jpegComplete(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8 || buf.readUInt16BE(buf.length - 2) !== 0xffd9) return false;
  let frame = false;
  for (let pos = 2; pos + 4 <= buf.length - 2;) {
    if (buf[pos++] !== 0xff) return false;
    while (buf[pos] === 0xff) pos++;
    const marker = buf[pos++];
    if (pos + 2 > buf.length - 2) return false;
    const size = buf.readUInt16BE(pos);
    if (size < 2 || pos + size > buf.length - 2) return false;
    if (marker >= 0xc0 && marker <= 0xc3) {
      if (size < 11 || size !== 8 + 3 * buf[pos + 7] || !buf.readUInt16BE(pos + 3) || !buf.readUInt16BE(pos + 5)) return false;
      frame = true;
    }
    // Both baseline and progressive files must have at least one nonempty scan.
    if (marker === 0xda) return frame && size >= 8 && size === 6 + 2 * buf[pos + 2] && pos + size < buf.length - 2;
    pos += size;
  }
  return false;
}

function webpComplete(buf) {
  if (buf.length < 30 || buf.toString("latin1", 0, 4) !== "RIFF" ||
      buf.toString("latin1", 8, 12) !== "WEBP" || buf.readUInt32LE(4) + 8 !== buf.length) return false;
  let image = false;
  for (let pos = 12; pos < buf.length;) {
    if (pos + 8 > buf.length) return false;
    const kind = buf.toString("latin1", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    pos += 8;
    const end = pos + size + (size & 1);
    if (end > buf.length) return false;
    if (kind === "VP8 ") {
      if (size <= 10 || buf.readUIntBE(pos + 3, 3) !== 0x9d012a ||
          !(buf.readUInt16LE(pos + 6) & 0x3fff) || !(buf.readUInt16LE(pos + 8) & 0x3fff)) return false;
      image = true;
    } else if (kind === "VP8L") {
      if (size <= 5 || buf[pos] !== 0x2f) return false;
      image = true;
    } else if (kind === "VP8X" && size !== 10) return false;
    else if (kind === "ANMF" && size > 24) image = true;
    pos = end;
  }
  return image;
}

export function completeFlowImage(buffer, ext) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (ext === ".jpg") return jpegComplete(buffer);
  if (ext === ".webp") return webpComplete(buffer);
  return ext === ".png" && hasValidPngChunks(buffer, true) &&
    buffer.readUInt32BE(16) > 0 && buffer.readUInt32BE(20) > 0;
}
