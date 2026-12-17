import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {inflateRawSync} from "node:zlib";
import {canImportFlowVideo, probeFlowVideo, windowsFlowDecoder} from "../src/engines/google-flow.mjs";

// Four 96x64 blue H.264 baseline frames, 1 second, with and without a
// silent AAC track. Inline these small fixtures to test a clean Windows
// installation without FFmpeg, downloads, a Chrome profile or a user file.
const fixtures = {
  silent:
    "fVJPaxNBFP/tJtYaA+YQsEIO2xKqCKItVXqokrSl5OBFUE8qnexMzNCd7rIzWaIgKHrwK9hv4EcQPORQ6KE9t3jTm0e/QfR" +
    "NNmaaah/z5s28eX9+770BEHTMq0TqWAE+SEodL7MsXFLJyhKA2U4qBIBHijMDYFF8/FD8unUD5f0DeG+637GwcZ3oee9ksv" +
    "oAZpp7q5f6HQAXm3uP/QfX3o6U25VfR0DhiorjDECksi7HKSr8tOyB1oS801bT9wbOJR/wX5iU7QB4ZnZszsLZaJT7/Dz/z" +
    "Lv9F0BdcKMB1ESkzcQjj2t9vWPFJQMQKD5de8Pyk317udXlUTp+ySQXruVTyUXcYrs8EmTjvVNyl7pdzZQN6sKs89Fbjaei" +
    "45RR7qVRMDp7TW3aEYAv2mju2Hym3/CfVlDhDbQAy9ai/JBlYRDJdn/53soZcwBzwyGA2ywLN7z1QWn4A1dfrg9K32YWB5s" +
    "0kiJtwVrrU+DhQvfw/SEBrCRMJzkA4mrbpHl3/XHqOW1s58dAi0CFzlVttKsnrmmjwyldMZd1bfRrBzDpbwIoAbicy6o2Ye" +
    "z43wFwv8cNTfWuElYSzbsTVFymLEkitxuz8s83+Q0=",
  audio:
    "jZM9b9NAGMf/5yRtKR2CFNSCMhhUSoVUQatSMZQqbRHqABO0E6A6OScx9cWW72IFJNBJMHRhQgx0ZWLgAyAxdKjEUJgRGyA" +
    "hMfINQs8v6eWlESc/Pvuex8/rzwDMqnjiO9xjgAG1O9xbsMLKPPMX5wGMVQPbBvCGUUuQKXMUwIy9+zL76fYsJg4+gzyr/8" +
    "DF9ctqPWx+O75ayloXACOrezdOtaoDNKOre/eNlXNy8Efb+b9f+jU5n3leCMBlYZ2ia2X+REKgruNFuq1630sYujKA8VgE1" +
    "g6AB2Inipnp96ZiD48zMO52J4FpmwoOoGi7XBx/kfiNviW/GHUsACajvbWXItk8iF7m6tQNUk3oUFu33HKo7W1YDerayoa8" +
    "Yk6jCqAQssipnuY0jXVFGthVrYyJZuCa8TO5y0XZBfCRC041m/eKqBNaoQovYQOIJLKYuGOFFdN1yq2FpcU+cwBT7TaAq1Z" +
    "YWSdr++Ptn5isre2Pfx+Z2b+lRpJVN3N5461JkKsfvjhUCeZ9i/tJAkoKZREk3TXS0FNcRJ1PE80CefVc4ILr50qKXPBKz1" +
    "kq01zwp1rCWQBXAIwDOJ3sJhcVT9OrShtHv9wugHeAsTmENCPeukgjZFB7hxM+hLRsStrXk0lbkcCaHEQa95oN3fKe12xQj" +
    "bRWQlqesy6n/0PZckLZ8x7KGsxftPrKJvEEVaoAlmxOo0FmpJSXYCArpZwsne2UQ9o5KWWuMLb1GyNSSmJ0oxLbxOProKJs" +
    "8vEUVWRDxZrV8DB68DCSkZMErRQVdXYmxqeDRg7ANQCPALQAvD5q9QcA53nNp8pB4LluGiP6L4q8XFOgpxqSeFX7zSYVqkf" +
    "XmS3SXl3QB8eoE1i+7+rDG3OO6PgH",
};

const ok = JSON.stringify({ok:true, decoder:"Media Foundation"});
const expected = {width:96, height:64, durationSec:1, audio:false};
const root = "C:\\应用程序\\Craft Flow";
const entry = path.win32.join(root, "dist/server.cjs");
const helper = path.win32.join(root, "dist/windows/flow-media.exe");

function fixture(t, key="silent") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-win-media-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = path.join(dir, "测试素材 & Clip (1).mp4");
  fs.writeFileSync(file, inflateRawSync(Buffer.from(fixtures[key], "base64")));
  return file;
}

test("Windows video preflight checks the packaged Media Foundation decoder without FFmpeg", () => {
  for (const server of [entry, path.win32.join(root, "src/server.mjs")]) {
    const seen = [];
    const decoder = windowsFlowDecoder(server, (exe, args, opts) => {
      seen.push({exe, args, opts});
      return ok;
    });
    assert.equal(canImportFlowVideo({}, decoder), true);
    assert.deepEqual(seen.map(({exe,args}) => [exe,args]), [[helper,["--self-test"]]]);
    assert.equal(seen[0].opts.windowsHide, true);
    assert.ok(!seen[0].opts.shell && seen[0].opts.timeout > 0 && seen[0].opts.maxBuffer <= 4096);
  }
});

test("A missing or broken Windows decoder blocks preflight unless both FFmpeg tools exist", async t => {
  const file = fixture(t);
  for (const reply of [null, "not JSON", "{}", '{"ok":false}', '{"ok":true}', '{"ok":1,"decoder":"Media Foundation"}']) {
    const calls = [];
    const decoder = windowsFlowDecoder(entry, (exe, args) => {
      calls.push(args);
      if (!reply) throw new Error("private path");
      return reply;
    });
    assert.equal(canImportFlowVideo({ffprobePath:"ffprobe.exe"}, decoder), false);
    assert.equal(canImportFlowVideo({ffmpegPath:"ffmpeg.exe"}, decoder), false);
    await assert.rejects(probeFlowVideo(file, {}, decoder), /Windows 媒体组件/);
    assert.equal(canImportFlowVideo({ffmpegPath:"ffmpeg.exe", ffprobePath:"ffprobe.exe"}, decoder), true);
    assert.deepEqual(calls, Array.from({length:3}, () => ["--self-test"]));
  }
  assert.equal(canImportFlowVideo({}, windowsFlowDecoder("server.cjs", () => ok)), false);
});

test("Windows MP4 import checks the container before passing the local file as one argument", async t => {
  const file = fixture(t,"audio");
  const calls = [];
  const decoder = windowsFlowDecoder(entry, (exe, args) => {
    calls.push({exe,args});
    return args[0] === "--self-test" ? ok : JSON.stringify({...expected, audio:true, unexpected:"omit"});
  });
  assert.deepEqual(await probeFlowVideo(file, {}, decoder), {...expected, audio:true});
  assert.deepEqual(calls, [{exe:helper, args:["--self-test"]}, {exe:helper, args:[path.resolve(file)]}]);
  calls.length = 0;
  fs.truncateSync(file, 28);
  await assert.rejects(probeFlowVideo(file, {}, decoder));
  assert.deepEqual(calls, [{exe:helper, args:["--self-test"]}]);
});

test("A structurally valid MP4 requires a decoded frame, valid metadata and explicit audio detection", async t => {
  const file = fixture(t);
  for (const invalid of [null, "bad", {ok:false}, {...expected, width:0}, {...expected, height:1.5},
      {...expected,durationSec:0}, {...expected,audio:"false"}, {...expected,audio:undefined}]) {
    const decoder = windowsFlowDecoder(entry, (exe, [arg]) => {
      if (arg === "--self-test") return ok;
      if (invalid === null) throw new Error("private path");
      return JSON.stringify(invalid);
    });
    await assert.rejects(probeFlowVideo(file, {}, decoder), /Windows 无法解码/);
  }
});

if (process.platform === "win32") {
  test("Packaged Windows x64 helper decodes real H.264 samples and rejects damaged payloads", async t => {
    const decoder = windowsFlowDecoder(fileURLToPath(new URL("../dist/server.cjs", import.meta.url)));
    assert.equal(canImportFlowVideo({}, decoder), true);
    for (const key of ["silent","audio"]) {
      const file = fixture(t, key);
      const info = await probeFlowVideo(file, {}, decoder);
      assert.equal(info.width, expected.width);
      assert.equal(info.height, expected.height);
      assert.equal(info.audio, key === "audio");
      assert.ok(Math.abs(info.durationSec - 1) < 0.1);
      const damaged = fs.readFileSync(file);
      const start = damaged.indexOf("mdat");
      assert.ok(start >= 4);
      damaged.fill(0, start + 4, start - 4 + damaged.readUInt32BE(start - 4));
      fs.writeFileSync(file, damaged);
      await assert.rejects(probeFlowVideo(file, {}, decoder), /Windows 无法解码/);
    }
  });
}
