import test from "node:test";
import assert from "node:assert/strict";
import { completeFlowImage } from "../src/engines/flow-image.mjs";

// Real 8 × 6 solid images encoded with ffmpeg and cwebp. Tests run without
// native codecs, a browser, an account or a network connection.
const samples = [
  [".png", "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAD0lEQVR4nGNkwAFYBlICAAcIABZ/fqilAAAAAElFTkSuQmCC"],
  [".jpg", "/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYyLjExLjEwMAD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABLAAEBAAAAAAAAAAAAAAAAAAAACAEBAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIAAYACAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJ/AB//Z"],
  [".webp", "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoIAAYAAgA0JaQAA3AA/vv9UAA="],
  [".webp", "UklGRiAAAABXRUJQVlA4TBMAAAAvB0ABAAcQEf0PAAThf9tERP9DAA=="],
].map(([ext, data]) => [ext, Buffer.from(data, "base64")]);

test("Google Flow accepts complete PNG, JPEG, lossy and lossless WebP downloads only", () => {
  for (const [ext, bytes] of samples) {
    assert.equal(completeFlowImage(bytes, ext), true, ext);
    for (let end = 0; end < bytes.length; end++) {
      assert.equal(completeFlowImage(bytes.subarray(0, end), ext), false, ext + " at " + end);
    }
  }
});

test("A terminator alone cannot conceal missing data, zero dimensions or broken chunks", () => {
  const [[, png], [, jpg], [, webp]] = samples;
  assert.equal(completeFlowImage(Buffer.concat([png.subarray(0,33), png.subarray(-12)]), ".png"), false);
  assert.equal(completeFlowImage(Buffer.concat([jpg.subarray(0, 20), jpg.subarray(-2)]), ".jpg"), false);
  const zeroWidth = Buffer.from(jpg);
  zeroWidth.writeUInt16BE(0, jpg.indexOf(Buffer.from([0xff, 0xc0])) + 7);
  assert.equal(completeFlowImage(zeroWidth, ".jpg"), false);
  const overrun = Buffer.from(webp);
  overrun.writeUInt32LE(0xffffffff, 16);
  assert.equal(completeFlowImage(overrun, ".webp"), false);
  assert.equal(completeFlowImage(png, ".gif"), false);
  assert.equal(completeFlowImage(null, ".png"), false);
});
