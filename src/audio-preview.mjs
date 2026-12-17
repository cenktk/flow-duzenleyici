// Keep each base64 payload at 4 MiB, well inside the host's 10 MiB stdio limit.
// Five minutes of stereo 48 kHz 16-bit PCM plus WAV headers fits below 64 MiB.
export const AUDIO_CHUNK_BYTES = 3 * 1024 * 1024;
export const MAX_AUDIO_PREVIEW_BYTES = 64 * 1024 * 1024;

export async function assembleAudioPreview(first, next, digest, expectedSha = "") {
  const { mime, sizeBytes, sha256 } = first;
  if (!["audio/mpeg", "audio/wav"].includes(mime) || !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 1 || sizeBytes > MAX_AUDIO_PREVIEW_BYTES || !/^[0-9a-f]{64}$/.test(sha256) ||
      (expectedSha && sha256 !== expectedSha)) {
    throw new Error("音频大小、类型或摘要不符，已停止试听。");
  }

  // Decode directly into one bounded allocation instead of concatenating data URLs.
  const bytes = new Uint8Array(sizeBytes);
  for (let offset = 0, index = 0; offset < sizeBytes; offset += AUDIO_CHUNK_BYTES, index++) {
    const part = index === 0 ? first : await next(index);
    const length = Math.min(sizeBytes - offset, AUDIO_CHUNK_BYTES);
    if (part?.audioChunk !== index || part.sizeBytes !== sizeBytes || part.mime !== mime ||
        typeof part.base64 !== "string" || part.base64.length !== 4 * Math.ceil(length / 3)) {
      throw new Error("音频分段信息不一致，已停止试听。");
    }
    const raw = atob(part.base64);
    if (raw.length !== length) throw new Error("音频分段不完整，已停止试听。");
    for (let i = 0; i < length; i++) bytes[offset + i] = raw.charCodeAt(i);
  }
  if (await digest(bytes) !== sha256) throw new Error("音频在载入中发生变化，已停止试听。");
  return new Blob([bytes], { type: mime });
}
