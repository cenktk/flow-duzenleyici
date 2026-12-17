import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensurePlayableWavBuffer } from "../src/engines/audio.mjs";
import { bgmFilters, resolveBgmTiming } from "../src/engines/bgm-timing.mjs";
import { getRuntimeHealth } from "../src/engines/runtime-env.mjs";

test("Timeline music keeps edits on the same recording and resets cues on track change", () => {
  const saved = { bgmPath: "a.mp3", bgmStartSec: 90, bgmFadeSec: 1.5 };
  const initial = { bgmStartSec: 0, bgmFadeSec: 0 };
  assert.deepEqual(resolveBgmTiming({}, "a.mp3"), initial);
  assert.equal(bgmFilters(0.28, initial, null), "volume=0.28");
  assert.deepEqual(resolveBgmTiming(saved, "a.mp3", {}, 120), { bgmStartSec: 90, bgmFadeSec: 1.5 });
  assert.deepEqual(resolveBgmTiming(saved, "b.mp3", {}, 8), { bgmStartSec: 0, bgmFadeSec: 1.5 });
  assert.deepEqual(resolveBgmTiming(saved, "b.mp3", { bgmStartSec: 2, bgmFadeSec: 0 }, 8),
    { bgmStartSec: 2, bgmFadeSec: 0 });
  assert.deepEqual(resolveBgmTiming(saved, null), initial);
  assert.deepEqual(resolveBgmTiming(saved, "a.mp3", initial), initial);
});

test("Timeline rejects invalid offsets, supports decimal cues and clamps fades to fit short cuts", () => {
  for (const bad of [Infinity, NaN, -1, "1", false, null]) {
    assert.throws(() => resolveBgmTiming({}, "a.mp3", { bgmStartSec: bad }), /秒数/);
    assert.throws(() => resolveBgmTiming({}, "a.mp3", { bgmFadeSec: bad }), /秒数/);
  }
  assert.throws(() => resolveBgmTiming({}, null, { bgmFadeSec: 1 }), /挂入配乐/);
  assert.throws(() => resolveBgmTiming({}, "a.mp3", { bgmStartSec: 8 }, 8), /音轨结尾/);
  const timing = resolveBgmTiming({}, "a.mp3", { bgmStartSec: 7.345, bgmFadeSec: 3 }, 8);
  assert.throws(() => bgmFilters(1, timing, null), /FFprobe/);
  assert.equal(bgmFilters(1, timing, 1.2),
    "atrim=start=7.345000,asetpts=N/SR/TB,volume=1,afade=t=in:st=0:d=0.600000,afade=t=out:st=0.600000:d=0.600000");
});

test("FFmpeg audio-only mix starts on the cue, loops cleanly and fades at the actual cut", t => {
  const bin = getRuntimeHealth().ffmpegPath;
  if (!bin) return t.skip("FFmpeg not installed");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-bgm-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "source.wav");
  const rate = 48000;
  const pcm = Buffer.alloc(rate * 2);
  // Opposite signs on either side of the midpoint distinguish the two halves.
  for (let i = 0; i < rate; i++) pcm.writeInt16LE(i < rate / 2 ? -12000 : 12000, i * 2);
  const source = ensurePlayableWavBuffer(pcm, "audio/L16;rate=48000").buffer;
  fs.writeFileSync(file, source);
  const timing = resolveBgmTiming({}, file, { bgmStartSec: 0.75, bgmFadeSec: 0.1 }, 1);
  const mixed = execFileSync(bin, [
    "-v", "error", "-nostdin", "-stream_loop", "-1", "-i", file, "-af", bgmFilters(0.5, timing, 2),
    "-t", "2", "-f", "s16le", "pipe:1",
  ], { timeout: 10000 });
  assert.equal(mixed.length, rate * 2 * 2);
  const sample = seconds => mixed.readInt16LE(Math.round(seconds * rate) * 2);
  assert.equal(sample(0), 0);
  assert.ok(Math.abs(sample(0.05) - 3000) <= 2);
  assert.equal(sample(0.15), 6000);
  assert.equal(sample(0.4), -6000);
  assert.equal(sample(1.15), 6000);
  assert.equal(sample(1.4), -6000);
  assert.ok(Math.abs(sample(1.95) - 3000) <= 2);
  assert.ok(Math.abs(mixed.readInt16LE(mixed.length - 2)) <= 2);
  assert.deepEqual(fs.readFileSync(file), source);
});

test("build_scene_timeline saves cue and fade, rejects a bad cue and resets on replacement without rendering", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-bgm-timeline-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const projectId = "test-mix";
  const folder = path.join(dir, "projects", projectId);
  fs.mkdirSync(folder, { recursive: true });
  const a = path.join(folder, "a.wav"), b = path.join(folder, "b.wav");
  const project = {
    id: projectId, mode: "timeline", timeline: { clips: [], bgmPath: a, voiceVolume: 0.8 },
    audioTracks: [{ path: a, durationSec: 180 }, { path: b, durationSec: 5 }],
  };
  fs.writeFileSync(path.join(folder, "project.json"), JSON.stringify(project));
  const inputs = [{ bgmStartSec: 80, bgmFadeSec: 0.8 }, { bgmStartSec: 180 }, { bgmVolume: 0.4 }, { bgmPath: b }];
  const messages = inputs.map((settings, id) => JSON.stringify({
    jsonrpc: "2.0", id, method: "tools/call",
    params: { name: "build_scene_timeline", arguments: { projectId, render: false, ...settings } },
  }));
  const out = execFileSync(process.execPath, [fileURLToPath(new URL("../src/server.mjs", import.meta.url))], {
    cwd: dir, env: { HOME: dir, USERPROFILE: dir, PATH: process.env.PATH, CRAFT_FLOW_DATA_DIR: dir },
    input: messages.join("\n") + "\n", encoding: "utf8", timeout: 15000,
  });
  const results = out.trim().split("\n").map(line => JSON.parse(line)).sort((x, y) => x.id - y.id).map(r => r.result);
  assert.equal(results[0].structuredContent.rendered, null);
  assert.equal(results[1].isError, true);
  assert.match(results[1].content[0].text, /音轨结尾/);
  assert.equal(results[2].structuredContent.project.timeline.bgmStartSec, 80);
  const saved = results[3].structuredContent.project.timeline;
  assert.equal(saved.bgmPath, b);
  assert.equal(saved.bgmStartSec, 0);
  assert.equal(saved.bgmFadeSec, 0.8);
  assert.equal(saved.voiceVolume, 0.8);
});
