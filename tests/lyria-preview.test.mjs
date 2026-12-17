import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIO_CHUNK_BYTES, MAX_AUDIO_PREVIEW_BYTES, assembleAudioPreview } from "../src/audio-preview.mjs";
import { readAudioPreviewChunk } from "../src/engines/audio-preview.mjs";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "craft-audio-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const projects = path.join(dir, "data", "projects");
  fs.mkdirSync(projects, { recursive: true });
  return { dir, projects };
}

test("MCP keeps large audio opt-in, enforces path and SHA, and reconstructs five minutes of MP3 within the frame budget", t => {
  const { dir, projects } = fixture(t);
  const track = path.join(projects, "track.mp3");
  const small = path.join(projects, "small.mp3");
  const other = path.join(projects, "other.mp4");
  const denied = path.join(dir, "outside.mp3");
  const bytes = Buffer.alloc(7_200_001, 0x42);
  bytes.write("ID3");
  for (const file of [track, other, denied]) fs.writeFileSync(file, bytes);
  fs.writeFileSync(small, bytes.subarray(0, 256));
  const inputs = [
    { path: track },
    { path: denied, audioChunk: 0 },
    { path: other, audioChunk: 0 },
    { path: track, audioChunk: 0, expectedSha: "0".repeat(64) },
    { path: small, audioChunk: 0 },
    { path: track, audioChunk: 0, expectedSha: digest(bytes) },
    { path: track, audioChunk: 1 },
    { path: track, audioChunk: 2 },
  ];
  const requests = inputs.map((args, id) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call",
    params: { name: "studio_load_asset", arguments: args } }));
  const proc = spawnSync(process.execPath, [fileURLToPath(new URL("../src/server.mjs", import.meta.url))], {
    input: requests.join("\n") + "\n", cwd: projects, encoding: "utf8", timeout: 30_000, maxBuffer: 20 * 1024 * 1024,
    env: { HOME: dir, USERPROFILE: dir, PATH: process.env.PATH, CRAFT_FLOW_DATA_DIR: path.join(dir, "data") },
  });
  assert.equal(proc.status, 0, String(proc.error || proc.stderr));
  const results = [];
  for (const line of proc.stdout.trim().split("\n")) {
    assert.ok(Buffer.byteLength(line) < 10 * 1024 * 1024);
    const { id, result } = JSON.parse(line);
    results[id] = result;
  }
  assert.equal(results.length, inputs.length);
  for (let id = 0; id < 4; id++) assert.equal(results[id].isError, true);
  assert.match(results[1].content[0].text, /拒绝读取/);
  assert.match(results[3].content[0].text, /SHA-256/);
  assert.match(results[4].structuredContent.dataUrl, /^data:audio\/mpeg;base64,/);
  return assembleAudioPreview(results[5].structuredContent, index => results[index + 5].structuredContent, digest, digest(bytes))
    .then(async blob => {
      assert.equal(blob.type, "audio/mpeg");
      assert.equal(digest(new Uint8Array(await blob.arrayBuffer())), digest(bytes));
    });
});

test("WAV preview checks order, byte count, digest, format, and 64 MiB limit", async t => {
  const { projects } = fixture(t);
  const track = path.join(projects, "track.WAV");
  const writeSize = length => fs.truncateSync(track, length);
  fs.writeFileSync(track, "RIFF....WAVE");
  writeSize(2 * AUDIO_CHUNK_BYTES + 4);
  const part = i => readAudioPreviewChunk(track, i);
  const first = part(0);
  const preview = await assembleAudioPreview(first, part, digest);
  assert.equal(preview.type, "audio/wav");
  assert.equal(preview.size, first.sizeBytes);
  assert.throws(() => part(-1));
  assert.throws(() => part(3));
  assert.throws(() => part(0.5));
  assert.throws(() => part("1"));
  await assert.rejects(assembleAudioPreview(first, () => first, digest), /分段信息/);
  await assert.rejects(assembleAudioPreview(first, i => ({ ...part(i), base64: "YQ==" }), digest), /分段信息/);
  await assert.rejects(assembleAudioPreview(first, part, digest, "0".repeat(64)), /摘要/);
  const fd = fs.openSync(track, "r+");
  try { fs.writeSync(fd, Buffer.from([1]), 0, 1, first.sizeBytes - 1); }
  finally { fs.closeSync(fd); }
  await assert.rejects(assembleAudioPreview(first, part, digest), /变化/);
  writeSize(MAX_AUDIO_PREVIEW_BYTES + 1);
  assert.throws(() => part(0), /64 MiB/);
  fs.writeFileSync(track, "not a WAV file");
  assert.throws(() => part(0), /无法识别/);
});
