import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { AUDIO_CHUNK_BYTES, MAX_AUDIO_PREVIEW_BYTES } from "../audio-preview.mjs";

// Called only after studio_load_asset's existing path checks on *every* request.
export function readAudioPreviewChunk(file, index, expectedSha = "") {
  const ext = path.extname(file).toLowerCase();
  if (![".mp3", ".wav"].includes(ext) || !Number.isSafeInteger(index) || index < 0) {
    throw new Error("仅支持 MP3 或 WAV 音频的有效分段。");
  }
  const fd = fs.openSync(file, "r");
  try {
    const stat = fs.fstatSync(fd);
    const sizeBytes = stat.size;
    if (!stat.isFile() || sizeBytes > MAX_AUDIO_PREVIEW_BYTES) throw new Error("音频试听上限为 64 MiB。");
    const offset = index * AUDIO_CHUNK_BYTES;
    if (offset >= sizeBytes) throw new Error("音频分段超出文件范围。");
    const header = Buffer.alloc(12);
    const isWav = ext === ".wav";
    if (fs.readSync(fd, header, 0, 12, 0) !== 12 || !(isWav
      ? header.toString("latin1", 0, 4) === "RIFF" && header.toString("latin1", 8, 12) === "WAVE"
      : header.toString("latin1", 0, 3) === "ID3" || (header[0] === 0xff && (header[1] & 0xe6) === 0xe2))) {
      throw new Error("无法识别 MP3 或 WAV 音频文件。");
    }

    // The first response binds all later chunks to the original file. Hash once
    // with bounded scratch space, then the UI verifies the reassembled bytes.
    const chunk = Buffer.allocUnsafe(AUDIO_CHUNK_BYTES);
    function readAt(start) {
      const length = Math.min(AUDIO_CHUNK_BYTES, sizeBytes - start);
      if (fs.readSync(fd, chunk, 0, length, start) !== length) throw new Error("音频分段读取不完整。");
      return chunk.subarray(0, length);
    }
    const expected = typeof expectedSha === "string" ? expectedSha.trim().toLowerCase() : "";
    let sha256;
    if (index === 0 || expected) {
      const hash = crypto.createHash("sha256");
      for (let start = 0; start < sizeBytes; start += AUDIO_CHUNK_BYTES) hash.update(readAt(start));
      sha256 = hash.digest("hex");
      if (expected && expected !== sha256) throw new Error("音频的 SHA-256 摘要与预期不符。");
    }
    return { audioChunk: index, sizeBytes, sha256, mime: isWav ? "audio/wav" : "audio/mpeg",
      base64: readAt(offset).toString("base64") };
  } finally {
    fs.closeSync(fd);
  }
}
