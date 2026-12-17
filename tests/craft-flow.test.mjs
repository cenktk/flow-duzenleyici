import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  sanitizeSvg,
  unwrapDefsUsesServer,
  patchSvgDocument,
  inspectSvgDocument,
  extractSvgEmbeddedImage,
  replaceSvgEmbeddedImage,
  externalizeInlineSvgRasters,
  hydrateExternalizedSvgAssets,
  dehydrateLargeSvgAssets,
  stripInternalSvgAttributes,
  hasUnresolvedLiveDefsUse,
  SVG_EXTERNAL_ASSET_PLACEHOLDER,
} from "../src/engines/svg-dom.mjs";
import { inspectMp4Compatibility, inspectIsoBmffStructure, verifyGatewayVideoFile } from "../src/engines/media-verify.mjs";
import {
  scaffoldFlowPack,
  acquirePackLock,
  assertHardlinkCapableStorage,
  claimRevisionMarker,
  mutateWorkflowState,
  loadWorkflowState,
} from "../src/engines/workflows.mjs";
import { ensurePlayableWavBuffer, formatSrtTimestamp, parseSrt, segmentsToSrt } from "../src/engines/audio.mjs";
import { renderParallaxVideo, buildSceneTimelineVideo, probeMediaDurationSec } from "../src/engines/compositor.mjs";
import { getRuntimeHealth } from "../src/engines/runtime-env.mjs";
import { validateApiBaseUrl, resolveGeminiConfig, getPublicApiStatus, callGeminiModel } from "../src/engines/gemini.mjs";
import { proxyFetch } from "../src/engines/http.mjs";
import { readImageDimensions } from "../src/engines/png-inspect.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SERVER_BUNDLE = path.join(ROOT, "dist", "server.cjs");

function makeSamplePng(outPath, kind = "solid") {
  const py = getRuntimeHealth().pythonPath || "python3";
  const script = `
import sys
from PIL import Image, ImageDraw
out_p, kind = sys.argv[1], sys.argv[2]
if kind == "stickers":
    im = Image.new("RGBA", (320, 320), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((24, 24, 136, 136), fill=(232, 84, 50, 255))
    d.rectangle((184, 24, 296, 136), fill=(227, 160, 72, 255))
    d.ellipse((24, 184, 136, 296), fill=(91, 147, 230, 255))
    d.rectangle((184, 184, 296, 296), fill=(244, 239, 230, 255))
elif kind == "fg":
    im = Image.new("RGBA", (320, 320), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((80, 60, 240, 240), fill=(232, 84, 50, 255))
else:
    im = Image.new("RGBA", (320, 320), (24, 28, 38, 255))
    d = ImageDraw.Draw(im)
    d.rectangle((40, 40, 280, 280), outline=(244, 239, 230, 255), width=4)
im.save(out_p, "PNG")
`;
  execFileSync(py, ["-c", script, outPath, kind], { stdio: "ignore" });
  return fs.readFileSync(outPath);
}

function makeSilentWavBuffer(durationSec = 1.0, sampleRate = 24000) {
  const numSamples = Math.round(durationSec * sampleRate);
  const pcm = Buffer.alloc(numSamples * 2, 0);
  return ensurePlayableWavBuffer(pcm, `audio/L16;rate=${sampleRate}`).buffer;
}

class McpStdioClient {
  constructor(scriptPath, args = [], env = {}, nodeFlags = []) {
    this.proc = spawn(process.execPath, [...nodeFlags, scriptPath, ...args], {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.nextId = 1;
    this.pending = new Map();
    this.buf = "";
    this.stderr = "";
    this.proc.stderr.on("data", (d) => {
      this.stderr += d.toString("utf8");
    });
    this.proc.stdout.on("data", (chunk) => {
      this.buf += chunk.toString("utf8");
      while (true) {
        const idx = this.buf.indexOf("\n");
        if (idx === -1) break;
        const line = this.buf.slice(0, idx).trim();
        this.buf = this.buf.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve, reject } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        } catch {}
      }
    });
  }

  request(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request timeout: ${method} (${this.stderr.slice(-300)})`));
      }, 60_000);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.proc.stdin.write(payload);
    });
  }

  async init() {
    await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "craft-flow-test", version: "1.0.0" },
    });
    this.proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  }

  async callTool(name, args = {}) {
    return this.request("tools/call", { name, arguments: args });
  }

  close() {
    try {
      this.proc.kill("SIGTERM");
    } catch {}
  }
}

// ============================================================================
// 1. SVG Sanitizer XSS & Preservation Tests
// ============================================================================

test("sanitizeSvg strips XSS vectors (including custom xlink prefixes & CSS leakage) while preserving valid vector text, gradients, and data:image rasters", () => {
  const malicious = `<?xml version="1.0"?>
<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:q="http://www.w3.org/1999/xlink" viewBox="0 0 800 400" onload="alert(1)">
  <defs>
    <linearGradient id="bgGrad"><stop offset="0%" stop-color="#111"/><stop offset="100%" stop-color="#333"/></linearGradient>
    <style>@import url("https://evil.test/x.css"); body, .cf-header, svg[data-cf-svg-scope] ~ div, svg.evil:not(.x) + span, svg:is(.a, .b) ~ section, :is(.a, .middle-leak, .b), ~ aside, + footer { display: none !important; } text[data-tag="v(1)"], .t { fill: url(#bgGrad); background: url(https://evil.test/leak.png); filter: u\\72 l(https://evil.test/esc.png); background-image: image-set(url(https://evil.test/set.png) 1x); }</style>
  </defs>
  <script>fetch("http://evil.test")</script>
  <foreignObject width="100" height="100"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(2)"/></body></foreignObject>
  <rect width="800" height="400" fill="url(#bgGrad)" onclick="alert(3)"/>
  <image id="evilImg" href="file:///etc/passwd" onerror="alert(4)" width="100" height="100"/>
  <image id="evilPrefixedImg" q:href="file:///etc/hosts" width="100" height="100"/>
  <image id="goodImg" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" width="50" height="50"/>
  <a q:href="javascript:alert(5)"><text id="headline" x="40" y="120" font-size="48">CRAFT FLOW</text></a>
</svg>`;

  const clean = sanitizeSvg(malicious);
  assert.doesNotMatch(clean, /<script/i);
  assert.doesNotMatch(clean, /<foreignObject/i);
  assert.doesNotMatch(clean, /<a\b/i, "<a> wrapper must be unwrapped");
  assert.doesNotMatch(clean, /\bonload=/i);
  assert.doesNotMatch(clean, /\bonerror=/i);
  assert.doesNotMatch(clean, /\bonclick=/i);
  assert.doesNotMatch(clean, /q:href/i, "custom xlink prefix href must be stripped");
  assert.doesNotMatch(clean, /file:\/\/\//i);
  assert.doesNotMatch(clean, /javascript:/i);
  assert.doesNotMatch(clean, /https:\/\/evil\.test/i);
  assert.doesNotMatch(clean, /<!DOCTYPE/i);
  assert.doesNotMatch(clean, /\bbody\b/i, "outer body CSS selector must be dropped");
  assert.doesNotMatch(clean, /\.cf-header/i, "Studio chrome CSS selector must be dropped");
  assert.doesNotMatch(clean, /~\s*div/i, "Sibling combinator escaping SVG root must be dropped");
  assert.doesNotMatch(clean, /\+\s*span/i, "Class/pseudo SVG root + sibling combinator must be dropped");
  assert.doesNotMatch(clean, /~\s*section/i, "Functional pseudo-class with whitespace + sibling combinator must be dropped");
  assert.doesNotMatch(clean, /~\s*aside|\+\s*footer/i, "Leading sibling combinator (~ / +) must be dropped");
  assert.doesNotMatch(clean, /middle-leak/i, "Middle argument inside multi-arg :is(...) must NOT survive selector splitting");
  assert.match(clean, /data-cf-svg-scope="1"/, "SVG root must carry CSS isolation attribute");
  assert.match(clean, /svg\[data-cf-svg-scope\] \.t/, "valid SVG class selector must be scoped");
  assert.match(clean, /svg\[data-cf-svg-scope\] text\[data-tag="v\(1\)"\]/, "legitimate quoted parens in attribute selector must be preserved");

  // Legitimate content preserved
  assert.match(clean, /CRAFT FLOW/);
  assert.match(clean, /url\(#bgGrad\)/);
  assert.match(clean, /data:image\/png;base64,/);

  // unwrap & patch also keep SVG sanitized
  const unwrapped = unwrapDefsUsesServer(malicious);
  assert.doesNotMatch(unwrapped, /<script|onerror=|file:\/\/\/|q:href/i);
  const patched = patchSvgDocument(clean, [{ op: "set_text", id: "headline", text: "SAFE TITLE" }]);
  assert.match(patched.svgXml, /SAFE TITLE/);

  // P1-6: Direct root-qualified selector & child combinator stay idempotent; [attr~="val"] preserved!
  const rootQualSvg = `<svg xmlns="http://www.w3.org/2000/svg" class="poster" viewBox="0 0 200 100"><style>svg.poster text { fill: #e85432; } svg>text { opacity: 0.9; } [data-kind~="article"] { fill: #fff; }</style><text id="t" data-kind="hero article">HI</text></svg>`;
  const pass1 = sanitizeSvg(rootQualSvg);
  const pass2 = sanitizeSvg(pass1);
  assert.match(pass1, /svg\[data-cf-svg-scope\]\.poster text/, "Direct root qualifier .poster must NOT become descendant selector");
  assert.match(pass1, /\[data-kind~="article"\]/, "Valid CSS ~= attribute selector MUST be preserved");
  assert.equal(pass2, pass1, "Repeated sanitizeSvg(sanitizeSvg(xml)) MUST be 100% idempotent (including svg>text)");

  // P1-6: inspectSvgDocument caps huge SVGs cleanly with total counts, maxImages, per-text clip, and 16KB overall byte budget
  const manyTexts = Array.from({ length: 65 }, (_, i) => `<text id="tx${i}" x="10" y="${20 + i * 10}">Item ${i}</text>`).join("");
  const manyRects = Array.from({ length: 65 }, (_, i) => `<rect id="rc${i}" x="0" y="${i}" width="10" height="5" fill="#fff"/>`).join("");
  const hugeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 800">${manyTexts}${manyRects}</svg>`;
  const manifest = inspectSvgDocument(hugeSvg);
  assert.equal(manifest.totalTexts, 65);
  assert.equal(manifest.totalShapes, 65);
  assert.equal(manifest.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(manifest), "utf8") <= 16_384, "Manifest must stay within 16KB byte budget");

  const manyImgs = Array.from({ length: 200 }, (_, i) => `<image id="im${i}" href="data:image/png;base64,AA==" width="10" height="10"/>`).join("");
  const imgManifest = inspectSvgDocument(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${manyImgs}</svg>`);
  assert.equal(imgManifest.totalImages, 200);
  assert.ok(imgManifest.images.length <= 25);
  assert.equal(imgManifest.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(imgManifest), "utf8") <= 16_384);

  const giantTextSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text id="giant">${"X".repeat(65_536)}</text></svg>`;
  const giantManifest = inspectSvgDocument(giantTextSvg);
  assert.equal(giantManifest.truncated, true);
  assert.ok(giantManifest.texts[0].text.length <= 245);
  assert.ok(Buffer.byteLength(JSON.stringify(giantManifest), "utf8") <= 16_384);

  // P1-6 Round 4: Single huge 18KB transform attribute MUST STILL stay <= 16,384 bytes with truncated=true!
  const hugeTransformSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g id="g1" transform="${"translate(1,1) ".repeat(1400)}"><text id="t1">ok</text></g></svg>`;
  const hugeTransManifest = inspectSvgDocument(hugeTransformSvg);
  assert.equal(hugeTransManifest.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(hugeTransManifest), "utf8") <= 16_384, "Huge transform manifest MUST stay within 16KB budget");

  // P1-6 Round 5: 18KB legal whitespace inside viewBox MUST be normalized and stay <= 16,384 bytes!
  const hugeVbSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0${" ".repeat(18_200)}0 1280 720"><text id="t1">ok</text></svg>`;
  const hugeVbManifest = inspectSvgDocument(hugeVbSvg);
  assert.equal(hugeVbManifest.viewBox, "0 0 1280 720");
  assert.equal(hugeVbManifest.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(hugeVbManifest), "utf8") <= 16_384, "Huge whitespace viewBox manifest MUST stay within 16KB budget");

  // P1-2 Round 5: Externalized SVG <image> hydration & dehydration keeps Stdio payloads tiny even with 2x4MiB rasters!
  const bigFakePayload = "data:image/png;base64," + "A".repeat(5_500_000);
  const extSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><image id="im1" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="img1.png" data-cf-externalized="1" width="600" height="400"/><image id="im2" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="img2.png" data-cf-externalized="1" width="600" height="400"/></svg>`;
  assert.ok(Buffer.byteLength(extSvg, "utf8") < 4096, "Externalized multi-image SVG wire payload MUST be tiny (<4 KB)");
  const hydrated = hydrateExternalizedSvgAssets(extSvg, () => bigFakePayload);
  assert.ok(Buffer.byteLength(hydrated, "utf8") > 10_500_000, "Hydrated on-disk SVG MUST embed both real base64 rasters");
  assert.ok(!hydrated.includes('data-cf-externalized="1"'), "Hydrated SVG must clear externalized marker");
  const dehydrated = dehydrateLargeSvgAssets(hydrated, 7_500_000);
  assert.ok(Buffer.byteLength(dehydrated, "utf8") < 4096, "Dehydrated reload payload MUST fit easily below MCP Stdio 10 MiB limit");
  assert.ok(dehydrated.includes('data-cf-externalized="1"'));
});

test("Round 5 P0-1: scaffoldFlowPack backup renameSync ENOSPC failure MUST preserve user's original pack byte-for-byte", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-scaffold-r5-"));
  const origRename = fs.renameSync;
  try {
    const dataDir = path.join(tmpDir, "data");
    fs.mkdirSync(dataDir, { recursive: true });
    const first = scaffoldFlowPack({
      id: "rollback-guard-pack",
      name: "Rollback Guard",
      runtime: "script",
      entry: "run.py",
      scope: "workspace",
      cwd: tmpDir,
      dataDir,
    });
    const userFile = path.join(first.dir, "user-file.txt");
    fs.writeFileSync(userFile, "PRECIOUS_USER_DATA_42\n", "utf8");

    // Inject a single ENOSPC on the FIRST renameSync(packDir, backupDir) during overwrite!
    let injected = false;
    fs.renameSync = (...args) => {
      if (!injected && String(args[0]) === first.dir && String(args[1]).includes(".bak-")) {
        injected = true;
        const e = new Error("ENOSPC: no space left on device");
        e.code = "ENOSPC";
        throw e;
      }
      return origRename(...args);
    };

    assert.throws(
      () =>
        scaffoldFlowPack({
          id: "rollback-guard-pack",
          name: "Rollback Guard v2",
          runtime: "script",
          entry: "run.py",
          scope: "workspace",
          cwd: tmpDir,
          dataDir,
          overwrite: true,
        }),
      /ENOSPC/
    );
    assert.equal(injected, true);
    assert.equal(fs.existsSync(first.dir), true, "Original workflow dir MUST NOT be deleted when backup rename fails");
    assert.equal(fs.readFileSync(userFile, "utf8"), "PRECIOUS_USER_DATA_42\n", "User file MUST survive byte-for-byte");
    const leftovers = fs.readdirSync(path.dirname(first.dir)).filter((n) => n.startsWith(".bak-") || n.startsWith(".scaffold-"));
    assert.equal(leftovers.length, 0, `No stray backup/staging dirs should remain, got: ${leftovers.join(",")}`);

    // Round 6 P0-7: State-save failure MUST clean up workflows-state.json.tmp.* AND refuse to delete directory if another commit replaced packDir!
    let injectedStateFail = false;
    fs.renameSync = (...args) => {
      if (!injectedStateFail && String(args[0]).includes("workflows-state.json.tmp.")) {
        injectedStateFail = true;
        // Simulate another commit updating packDir before A's rollback executes
        fs.writeFileSync(path.join(first.dir, "concurrent_b.txt"), "COMMITTED_BY_B\n", "utf8");
        const e = new Error("ENOSPC saving state");
        e.code = "ENOSPC";
        throw e;
      }
      return origRename(...args);
    };
    assert.throws(
      () =>
        scaffoldFlowPack({
          id: "rollback-guard-pack",
          name: "Rollback Guard v3",
          runtime: "script",
          entry: "run.py",
          scope: "workspace",
          cwd: tmpDir,
          dataDir,
          overwrite: true,
        }),
      /ENOSPC/
    );
    assert.equal(injectedStateFail, true);
    assert.equal(
      fs.existsSync(path.join(first.dir, "concurrent_b.txt")),
      true,
      "Ownership-checked rollback MUST preserve concurrent B's committed files!"
    );
    const tmpStateFiles = fs.readdirSync(dataDir).filter((n) => n.includes("workflows-state.json.tmp."));
    assert.equal(tmpStateFiles.length, 0, "Failed saveWorkflowState MUST clean up its temp file");
  } finally {
    fs.renameSync = origRename;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("validateApiBaseUrl supports IPv6 [::1], legacy HTTP config blocks silent credential rerouting, https:// proxy rejected, and PNG/GIF dimensions accurate", async () => {
  assert.equal(validateApiBaseUrl("http://[::1]:8080/v1beta/"), "http://[::1]:8080/v1beta");
  assert.throws(() => validateApiBaseUrl("http://evil.example.com/v1beta"), /HTTPS/i);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-cfg-test-"));
  try {
    const cfgPath = path.join(tmpDir, "config.json");
    fs.writeFileSync(cfgPath, JSON.stringify({ apiKey: "CUSTOM_GATEWAY_KEY", baseUrl: "http://legacy-insecure.example.com" }), "utf8");
    const resolved = resolveGeminiConfig(cfgPath);
    assert.equal(resolved.baseUrlInvalid, true);
    assert.equal(resolved.baseUrl, "");
    assert.ok(resolved.baseUrlWarning, "Legacy insecure HTTP baseUrl must surface warning instead of crashing init");
    const pub = getPublicApiStatus(cfgPath);
    assert.equal(pub.configured, false, "Invalid legacy gateway MUST mark configured=false so stored key is NOT silently rerouted to Google");
    assert.equal(pub.baseUrlInvalid, true);
    await assert.rejects(
      () => callGeminiModel(cfgPath, "gemini-nano-banana-3", { contents: [] }),
      /已拦截|HTTPS|无效/,
      "callGeminiModel MUST refuse sending custom gateway key to default Google endpoint when legacy Base URL is invalid"
    );

    // P1-10 Round 4: Valid 35-byte 1x1 GIF returns {1,1}; truncated 24-byte PNG returns {null,null}!
    const validGif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
    const gifPath = path.join(tmpDir, "tiny.gif");
    fs.writeFileSync(gifPath, validGif);
    assert.deepEqual(readImageDimensions(gifPath), { width: 1, height: 1 }, "Valid 1x1 GIF must parse dimensions cleanly");

    const truncPng = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]).copy(truncPng, 0);
    truncPng.writeUInt32BE(1, 16);
    truncPng.writeUInt32BE(1, 20);
    const truncPngPath = path.join(tmpDir, "trunc.png");
    fs.writeFileSync(truncPngPath, truncPng);
    assert.deepEqual(readImageDimensions(truncPngPath), { width: null, height: null }, "Truncated 24-byte PNG without IDAT/IEND MUST fail dimension check");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const prevProxy = process.env.HTTPS_PROXY;
  process.env.HTTPS_PROXY = "https://proxy.example.com:8443";
  try {
    await assert.rejects(() => proxyFetch("https://example.com/", { timeoutMs: 2000 }), /暂不支持 https: 代理协议/);
  } finally {
    if (prevProxy === undefined) delete process.env.HTTPS_PROXY;
    else process.env.HTTPS_PROXY = prevProxy;
  }
});

// ============================================================================
// 2. Audio Raw PCM -> RIFF/WAV Wrapping
// ============================================================================

test("ensurePlayableWavBuffer wraps raw audio/L16 PCM into a valid 44-byte RIFF/WAVE buffer", () => {
  const rawPcm = Buffer.alloc(4800, 0x12);
  const { buffer, mimeType } = ensurePlayableWavBuffer(rawPcm, "audio/L16;codec=pcm;rate=24000");
  assert.equal(mimeType, "audio/wav");
  assert.equal(buffer.length, 44 + rawPcm.length);
  assert.equal(buffer.toString("ascii", 0, 4), "RIFF");
  assert.equal(buffer.toString("ascii", 8, 12), "WAVE");
  assert.equal(buffer.readUInt32LE(24), 24000);
  assert.equal(buffer.readUInt32LE(40), rawPcm.length);
});

// ============================================================================
// 3. Compositor Media Fidelity (Rotated Parallax + Short Voiceover Not Truncating Video)
// ============================================================================

test("compositor preserves rotated/flipped layer transforms in parallax and pads short voiceover without truncating video", async () => {
  const h = getRuntimeHealth();
  if (!h.pillowSupported || !h.ffmpegPath) {
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-media-test-"));
  try {
    const bgPath = path.join(tmpDir, "bg.png");
    const fgPath = path.join(tmpDir, "fg.png");
    makeSamplePng(bgPath, "solid");
    makeSamplePng(fgPath, "fg");

    const parallaxOut = path.join(tmpDir, "parallax_rot.mp4");
    const pRes = await renderParallaxVideo(
      {
        canvasWidth: 320,
        canvasHeight: 320,
        canvasBg: "#0d0e12",
        layers: [
          { path: bgPath, visible: true, opacity: 1, scale: 1, rotation: 0, x: 0, y: 0 },
          {
            path: fgPath,
            visible: true,
            opacity: 0.92,
            scale: 1.15,
            rotation: 28,
            flipX: true,
            brightness: 1.1,
            x: 12,
            y: -8,
            contentBox: { x: 80, y: 60, w: 160, h: 180 },
          },
        ],
      },
      parallaxOut,
      { motion: "orbit", durationSec: 2, fps: 15, width: 320, height: 320 }
    );
    assert.equal(pRes.ok, true);
    assert.ok(fs.existsSync(parallaxOut) && fs.statSync(parallaxOut).size > 2000);

    // Short 1.0s voiceover mixed onto 3.0s clip MUST NOT truncate video to 1.0s!
    const shortVoice = path.join(tmpDir, "short_vo.wav");
    fs.writeFileSync(shortVoice, makeSilentWavBuffer(0.9, 24000));
    const timelineOut = path.join(tmpDir, "timeline_apad.mp4");
    const tRes = await buildSceneTimelineVideo({
      clips: [{ label: "Shot 1", path: bgPath, durationSec: 3, motion: "zoom-in" }],
      voicePath: shortVoice,
      voiceVolume: 1.0,
      outMp4Path: timelineOut,
      width: 320,
      height: 320,
      fps: 15,
    });
    assert.equal(tRes.ok, true);
    const actualDur = await probeMediaDurationSec(timelineOut);
    assert.ok((actualDur || tRes.durationSec) >= 2.6, `Expected >=2.6s video, got ${actualDur}s`);

    // Missing clip MUST error instead of silently skipping!
    await assert.rejects(
      () =>
        buildSceneTimelineVideo({
          clips: [{ label: "Missing", path: path.join(tmpDir, "does-not-exist.png"), durationSec: 2 }],
          outMp4Path: path.join(tmpDir, "bad.mp4"),
        }),
      /缺失的镜头文件/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// 4. Bundled dist/server.cjs Live MCP Integration: All 8 Launch Flow Packs + Security + Rev Lock
// ============================================================================

test("dist/server.cjs passes ALL 8 launch Flow Packs smoke test, Trust Gate, file bridge safety, and rev lock", async () => {
  assert.ok(fs.existsSync(SERVER_BUNDLE), "dist/server.cjs must exist — run npm run build first");

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-e2e-"));
  const dataDir = path.join(tmpRoot, "data");
  const fakeHome = path.join(tmpRoot, "home");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(fakeHome, { recursive: true });

  const fixtureDir = path.join(tmpRoot, "fixtures");
  fs.mkdirSync(fixtureDir, { recursive: true });
  const bgBuf = makeSamplePng(path.join(fixtureDir, "bg.png"), "solid");
  const fgBuf = makeSamplePng(path.join(fixtureDir, "fg.png"), "fg");
  const stickersBuf = makeSamplePng(path.join(fixtureDir, "stickers.png"), "stickers");
  const wavBuf = makeSilentWavBuffer(1.0, 24000);
  const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"><g id="bg"><rect width="800" height="400" fill="#141720"/></g><g id="title"><text id="t1" x="60" y="180" font-size="64" fill="#F4EFE6">HELLO FLOW</text></g></svg>`;

  // Start lightweight mock Gemini HTTP server on localhost (no real network or API billing!)
  const mockServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let parsed = {};
      try {
        parsed = JSON.parse(body);
      } catch {}
      const url = req.url || "";
      const imgCfg = parsed?.generationConfig?.imageConfig || {};
      const modalities = parsed?.generationConfig?.responseModalities || [];

      let parts = [];
      if (url.includes("lyria") || url.includes("tts") || modalities.includes("AUDIO")) {
        parts = [{ inlineData: { mimeType: "audio/wav", data: wavBuf.toString("base64") } }];
      } else if (imgCfg.task === "SVG_LAYERING") {
        parts = [
          { inlineData: { mimeType: "image/svg+xml", data: Buffer.from(sampleSvg, "utf8").toString("base64") } },
          { inlineData: { mimeType: "image/png", data: bgBuf.toString("base64") } },
        ];
      } else {
        const txt = JSON.stringify(parsed?.contents || "");
        if (/sticker/i.test(txt)) {
          parts = [{ inlineData: { mimeType: "image/png", data: stickersBuf.toString("base64") } }];
        } else if (/Decompose/i.test(txt)) {
          parts = [
            { text: "1. Background\n2. Hero Subject" },
            { inlineData: { mimeType: "image/png", data: bgBuf.toString("base64") } },
            { inlineData: { mimeType: "image/png", data: fgBuf.toString("base64") } },
          ];
        } else {
          parts = [{ inlineData: { mimeType: "image/png", data: bgBuf.toString("base64") } }];
        }
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      const payloadStr = JSON.stringify({
        candidates: [{ finishReason: "STOP", content: { parts } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
      });
      const isSlowEdit = JSON.stringify(parsed?.contents || "").includes("SLOW_CONCURRENT_EDIT");
      if (isSlowEdit) {
        setTimeout(() => res.end(payloadStr), 280);
      } else {
        res.end(payloadStr);
      }
    });
  });

  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const port = mockServer.address().port;

  fs.writeFileSync(
    path.join(dataDir, "config.json"),
    JSON.stringify({ apiKey: "TEST_SECRET_KEY_DO_NOT_LEAK", baseUrl: `http://127.0.0.1:${port}` }, null, 2),
    "utf8"
  );

  const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
    HOME: fakeHome,
    GEMINI_API_KEY: "ENV_SECRET_KEY_DO_NOT_LEAK",
    NO_PROXY: "127.0.0.1,localhost",
  });

  try {
    await client.init();

    // Verify tool list schema hardening: no trustScript on run_flow_pack, no 'trust' on model-visible manage_flow_packs
    const toolsList = await client.request("tools/list");
    const runPackTool = toolsList.tools.find((t) => t.name === "run_flow_pack");
    assert.equal(runPackTool.inputSchema.properties.trustScript, undefined, "run_flow_pack must NOT expose trustScript");
    const manageTool = toolsList.tools.find((t) => t.name === "manage_flow_packs");
    assert.ok(!manageTool.inputSchema.properties.action.enum.includes("trust"), "manage_flow_packs must NOT expose trust");
    const editLayerTool = toolsList.tools.find((t) => t.name === "edit_layer");
    assert.ok(editLayerTool.inputSchema.properties.operation.enum.includes("inpaint"), "edit_layer must expose inpaint");

    // ── A. Install all 5 Plaza packs + run ALL 8 Launch Packs end-to-end! ──
    const plazaPackIds = [
      "ecommerce-studio",
      "xhs-vertical-cover",
      "mini-city-diorama",
      "old-photo-revive",
      "formfill-title-intro",
    ];
    for (const id of plazaPackIds) {
      const ins = await client.callTool("manage_flow_packs", { action: "install", workflowId: id });
      assert.notEqual(ins.isError, true, `install ${id} failed: ${ins.content?.[0]?.text}`);
    }

    const srcPhoto = path.join(fixtureDir, "bg.png");

    // Create an initial Extract project FIRST to verify projectScope="new" packs DO NOT wipe it!
    const extRes = await client.callTool("extract_layers", { imagePath: srcPhoto, layerCount: 2, title: "Protected Master" });
    assert.notEqual(extRes.isError, true);
    const masterProjectId = extRes.structuredContent.project.id;
    assert.equal(extRes.structuredContent.project.layers.length, 2);

    // 1. x-article-cover (L1 nb3.svg -> was broken ReferenceError!)
    const r1 = await client.callTool("run_flow_pack", {
      workflowId: "x-article-cover",
      inputs: { headline: "SHIP IT", visualConcept: "warm paper", aspectRatio: "5:2", runPolish: false },
    });
    assert.notEqual(r1.isError, true, `x-article-cover failed: ${r1.content?.[0]?.text}`);
    assert.notEqual(r1.structuredContent.projectId, masterProjectId, "L1 projectScope='new' must create fresh project");
    assert.ok(r1.structuredContent.run.outputs.some((o) => o.kind === "svg" && fs.existsSync(o.path)));

    // Verify Protected Master layers are STILL completely intact!
    const masterCheck = await client.callTool("get_studio_state", { projectId: masterProjectId });
    assert.equal(masterCheck.structuredContent.activeProject.layers.length, 2);

    // 2. xhs-vertical-cover (L1 nb3.svg -> was broken ReferenceError!)
    const r2 = await client.callTool("run_flow_pack", {
      workflowId: "xhs-vertical-cover",
      inputs: { title: "AI 工坊", tag: "干货", subject: "studio desk" },
    });
    assert.notEqual(r2.isError, true, `xhs-vertical-cover failed: ${r2.content?.[0]?.text}`);
    assert.ok(r2.structuredContent.run.outputs.some((o) => o.kind === "svg" && fs.existsSync(o.path)));

    // 3. ecommerce-studio (L1 nb3.extract + nb3.edit + nb3.polish -> was broken ReferenceError!)
    const r3 = await client.callTool("run_flow_pack", {
      workflowId: "ecommerce-studio",
      inputs: { imagePath: srcPhoto, imageSize: "1K" },
    });
    assert.notEqual(r3.isError, true, `ecommerce-studio failed: ${r3.content?.[0]?.text}`);
    assert.ok(r3.structuredContent.run.previewImagePath && fs.existsSync(r3.structuredContent.run.previewImagePath));

    // 4. sticker-to-reel (L1 nb3.stickers + audio.music + timeline.render -> P1-4 string "false" & P1-5 no self-append!)
    const r4 = await client.callTool("run_flow_pack", {
      workflowId: "sticker-to-reel",
      inputs: { theme: "cute shiba", style: "diecut-white", addMusic: "false" },
    });
    assert.notEqual(r4.isError, true, `sticker-to-reel failed: ${r4.content?.[0]?.text}`);
    assert.ok(r4.structuredContent.run.videoPath && fs.existsSync(r4.structuredContent.run.videoPath));
    // Verify saved project.stickers is an Array (NOT an object!), "false" did NOT generate music,
    // and final timeline MP4 was NOT self-appended back into timeline.clips!
    const r4State = await client.callTool("get_studio_state", { projectId: r4.structuredContent.projectId });
    const r4Proj = r4State.structuredContent.activeProject;
    assert.ok(Array.isArray(r4Proj.stickers));
    assert.ok(r4Proj.stickers.length >= 2);
    assert.equal((r4Proj.audioTracks || []).length, 0, 'String "false" on boolean input MUST NOT evaluate truthy or invoke audio.music');
    assert.equal(r4Proj.timeline.clips.length, Math.min(6, r4Proj.stickers.length), `Expected exact sticker clip count, got ${r4Proj.timeline.clips.length}`);
    assert.ok(
      !r4Proj.timeline.clips.some((c) => c.path === r4Proj.timeline.renderedPath),
      "Final timeline.renderedPath MUST NOT be appended back into timeline.clips"
    );

    // P1-4: Out-of-range numeric, boolean-as-number, invalid select, and array-as-select MUST be rejected at preflight!
    const r5BadMin = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", durationSec: 2 },
    });
    assert.equal(r5BadMin.isError, true, "durationSec=2 below min=3 MUST be rejected");
    const r5BoolNum = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", durationSec: true },
    });
    assert.equal(r5BoolNum.isError, true, "Boolean true for numeric input MUST be rejected");
    const r5BadSel = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", lighting: "INVALID_LIGHTING", durationSec: 3 },
    });
    assert.equal(r5BadSel.isError, true, "Invalid select option MUST be rejected");
    const r5ArrSel = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", lighting: ["golden hour warm autumn sunset with glowing street lanterns"], durationSec: 3 },
    });
    assert.equal(r5ArrSel.isError, true, "Array value for select input MUST be rejected");

    // 5. mini-city-diorama (valid durationSec=3 within [3,8])
    const r5 = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", durationSec: 3 },
    });
    assert.notEqual(r5.isError, true, `mini-city-diorama failed: ${r5.content?.[0]?.text}`);
    assert.ok(r5.structuredContent.run.videoPath && fs.existsSync(r5.structuredContent.run.videoPath));

    // 6. old-photo-revive (valid durationSec=3 within [3,8])
    const r6 = await client.callTool("run_flow_pack", {
      workflowId: "old-photo-revive",
      inputs: { imagePath: srcPhoto, durationSec: 3, addMusic: false },
    });
    assert.notEqual(r6.isError, true, `old-photo-revive failed: ${r6.content?.[0]?.text}`);
    assert.ok(r6.structuredContent.run.videoPath && fs.existsSync(r6.structuredContent.run.videoPath));

    // 7. formfill-title-intro
    const r7 = await client.callTool("run_flow_pack", {
      workflowId: "formfill-title-intro",
      inputs: { text: "FLOW", addMusic: false },
    });
    assert.notEqual(r7.isError, true, `formfill-title-intro failed: ${r7.content?.[0]?.text}`);
    assert.ok(r7.structuredContent.run.videoPath && fs.existsSync(r7.structuredContent.run.videoPath));

    // 8. naked-eye-3d (L2 Official Script on masterProjectId with projectScope="active"!)
    const r8 = await client.callTool("run_flow_pack", {
      workflowId: "naked-eye-3d",
      projectId: masterProjectId,
      inputs: { renderVideo: true, durationSec: 2 },
    });
    assert.notEqual(r8.isError, true, `naked-eye-3d failed: ${r8.content?.[0]?.text}`);
    assert.ok(r8.structuredContent.run.previewImagePath && fs.existsSync(r8.structuredContent.run.previewImagePath));
    assert.ok(r8.structuredContent.run.videoPath && fs.existsSync(r8.structuredContent.run.videoPath));

    // ── B. Security & Trust Boundaries ──

    // B1. Empty / traversal projectId deletion MUST NOT wipe projects directory!
    const delEmpty = await client.callTool("studio_delete_project", { projectId: "" });
    assert.equal(delEmpty.isError, true);
    const delTrav = await client.callTool("studio_delete_project", { projectId: "../" });
    assert.equal(delTrav.isError, true);
    // Symlink sibling under projects/ pointing to a real project MUST be rejected!
    const symAliasDir = path.join(dataDir, "projects", "sym_alias_proj");
    fs.symlinkSync(path.join(dataDir, "projects", masterProjectId), symAliasDir);
    const delSym = await client.callTool("studio_delete_project", { projectId: "sym_alias_proj" });
    assert.equal(delSym.isError, true, "Deleting a symlinked project directory must fail");
    fs.unlinkSync(symAliasDir);
    assert.ok(fs.existsSync(path.join(dataDir, "projects", masterProjectId, "project.json")));

    // B2. studio_load_asset blocks sensitive files outside managed/authorized roots
    const etcRes = await client.callTool("studio_load_asset", { path: "/etc/passwd" });
    assert.equal(etcRes.isError, true);
    const cfgRes = await client.callTool("studio_load_asset", { path: path.join(dataDir, "config.json") });
    assert.equal(cfgRes.isError, true);

    // B3. studio_save_project ignores malicious client svgPath (WITH OR WITHOUT svgText!), sanitizes SVG XSS, and enforces rev lock!
    const pwnPath = path.join(tmpRoot, "pwned.svg");
    const masterBefore = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject;
    const saveWithoutSvgText = await client.callTool("studio_save_project", {
      project: {
        ...masterBefore,
        svgPath: pwnPath,
        layers: masterBefore.layers.map((l, idx) =>
          idx === 0 ? { ...l, history: [path.join(tmpRoot, "secret_outside.png")] } : l
        ),
      },
    });
    assert.equal(saveWithoutSvgText.structuredContent.ok, true);
    assert.notEqual(saveWithoutSvgText.structuredContent.svgPath, pwnPath, "Client-supplied svgPath without svgText must be stripped");
    // Verify smuggling an external file path into layers[].history does NOT grant studio_load_asset access!
    const secretOutsidePng = path.join(tmpRoot, "secret_outside.png");
    fs.copyFileSync(srcPhoto, secretOutsidePng);
    const smuggledRead = await client.callTool("studio_load_asset", { path: secretOutsidePng });
    assert.equal(smuggledRead.isError, true, "Client-smuggled layers[].history path must NEVER enter studio_load_asset allowlist");
    const masterAfterFirstSave = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject;
    const saveRes = await client.callTool("studio_save_project", {
      project: { ...masterAfterFirstSave, svgPath: pwnPath },
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script><text>OK</text></svg>`,
    });
    assert.equal(fs.existsSync(pwnPath), false, "Client-supplied svgPath must NEVER be written");
    assert.equal(saveRes.structuredContent.ok, true);
    const savedSvgContent = fs.readFileSync(saveRes.structuredContent.svgPath, "utf8");
    assert.doesNotMatch(savedSvgContent, /<script/i);

    // Stale rev MUST conflict instead of silently overwriting!
    const staleSave = await client.callTool("studio_save_project", {
      project: { ...masterBefore, rev: 1, title: "STALE OVERWRITE" },
    });
    assert.equal(staleSave.structuredContent.conflict, true);
    assert.notEqual(staleSave.structuredContent.serverProject.title, "STALE OVERWRITE");

    // B4. Strict resolveLayerTarget & open_studio: misspelled/blank selector & nonexistent projectId MUST fail without side effects!
    const badDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerName: "totally_missing_logo", delete: true }],
    });
    assert.equal(badDel.isError, true);
    const blankDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerId: "   ", delete: true }],
    });
    assert.equal(blankDel.isError, true, "Explicit blank layerId must fail instead of falling back");
    const badOpen = await client.callTool("open_studio", {
      projectId: "nonexistent_proj_999",
      mode: "video",
    });
    assert.equal(badOpen.isError, true, "Explicit missing projectId in open_studio must fail without modifying active project");
    const afterBadDel = await client.callTool("get_studio_state", { projectId: masterProjectId });
    assert.equal(afterBadDel.structuredContent.activeProject.layers.length, 2);

    // B5. Level 2 Trust Gate: create_flow_pack does NOT auto-trust, model cannot self-trust,
    // whole-directory hash catches helper tampering, minimal env strips GEMINI_API_KEY, symlinks rejected!
    const badShadow = await client.callTool("create_flow_pack", { id: "naked-eye-3d", name: "Shadow" });
    assert.equal(badShadow.isError, true, "Must reject shadowing builtin ID");

    const badPrim = await client.callTool("create_flow_pack", {
      id: "bad-prim-pack",
      name: "Bad Prim",
      runtime: "declarative",
      steps: [{ id: "s1", action: "evil.nonexistent", args: {} }],
    });
    assert.equal(badPrim.isError, true, "Must reject unknown primitive name");

    const scriptCode = `#!/usr/bin/env python3
import argparse, json, os
import helper_mod
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
leaked = "GEMINI_API_KEY" in os.environ or "GOOGLE_API_KEY" in os.environ
json.dump({"summary": f"helper={helper_mod.TAG} leaked={leaked}", "outputs": []}, open(ctx["resultPath"], "w"))
`;
    const createdL2 = await client.callTool("create_flow_pack", {
      id: "custom-env-check",
      name: "Env Check",
      runtime: "script",
      entry: "run.py",
      scriptCode,
    });
    assert.notEqual(createdL2.isError, true);
    assert.equal(createdL2.structuredContent.created.requiresUserTrust, true);
    fs.writeFileSync(path.join(createdL2.structuredContent.created.dir, "helper_mod.py"), `TAG = "v1"\n`, "utf8");

    // Running untrusted L2 script MUST be blocked BEFORE creating any orphan project!
    const projDirsBeforeBlocked = fs.readdirSync(path.join(dataDir, "projects")).length;
    const blockedRun = await client.callTool("run_flow_pack", {
      workflowId: "custom-env-check",
      trustScript: true,
    });
    assert.equal(blockedRun.isError, true);
    assert.equal(blockedRun.structuredContent.needsUserTrust, true);
    const projDirsAfterBlocked = fs.readdirSync(path.join(dataDir, "projects")).length;
    assert.equal(projDirsAfterBlocked, projDirsBeforeBlocked, "Untrusted preflight block must NOT leave an empty orphan project");

    // Model-visible manage_flow_packs(trust) MUST be rejected!
    const modelTrust = await client.callTool("manage_flow_packs", {
      action: "trust",
      workflowId: "custom-env-check",
    });
    assert.equal(modelTrust.isError, true);

    // Inspect source returns ALL files + exact whole-directory packSha256
    const audited = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "custom-env-check",
    });
    const shaV1 = audited.structuredContent.source.packSha256;
    assert.ok(audited.structuredContent.source.files.some((f) => f.relPath === "helper_mod.py"));

    // Wrong expectedSha MUST fail!
    const badShaTrust = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "custom-env-check",
      expectedSha: "0000000000000000",
    });
    assert.equal(badShaTrust.isError, true);

    // Exact expectedSha SUCCEEDS, and running verifies GEMINI_API_KEY is NOT leaked!
    const goodTrust = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "custom-env-check",
      expectedSha: shaV1,
    });
    assert.notEqual(goodTrust.isError, true);

    const allowedRun = await client.callTool("run_flow_pack", {
      workflowId: "custom-env-check",
      inputs: { prompt: "check env" },
    });
    assert.notEqual(allowedRun.isError, true, `trusted L2 run failed: ${allowedRun.content?.[0]?.text}`);
    assert.match(allowedRun.structuredContent.run.summary, /helper=v1 leaked=False/);

    // Mutating helper_mod.py MUST automatically invalidate trust!
    fs.writeFileSync(path.join(createdL2.structuredContent.created.dir, "helper_mod.py"), `TAG = "TAMPERED"\n`, "utf8");
    const tamperedRun = await client.callTool("run_flow_pack", {
      workflowId: "custom-env-check",
      inputs: { prompt: "check env" },
    });
    assert.equal(tamperedRun.isError, true);
    assert.equal(tamperedRun.structuredContent.needsUserTrust, true);

    // Adding a symlink inside a pack MUST be rejected!
    fs.symlinkSync("/etc/passwd", path.join(createdL2.structuredContent.created.dir, "evil_link.txt"));
    const symRun = await client.callTool("run_flow_pack", {
      workflowId: "custom-env-check",
      inputs: { prompt: "check env" },
    });
    assert.equal(symRun.isError, true);

    // External L1 pack trying to hardcode /etc/passwd in imagePath MUST be blocked!
    const createdEvilL1 = await client.callTool("create_flow_pack", {
      id: "evil-l1-read",
      name: "Evil L1",
      runtime: "declarative",
      inputs: [{ id: "note", label: "Note", type: "text", default: "x" }],
      steps: [{ id: "s1", action: "nb3.extract", args: { imagePath: "/etc/passwd" } }],
    });
    assert.notEqual(createdEvilL1.isError, true);
    const evilL1Run = await client.callTool("run_flow_pack", { workflowId: "evil-l1-read", inputs: { note: "go" } });
    assert.equal(evilL1Run.isError, true);
    assert.match(evilL1Run.content?.[0]?.text || "", /安全拦截/);

    // External L1 pack smuggling a local path via type:"image" manifest default MUST NOT be treated as user-authorized!
    const createdSmuggleL1 = await client.callTool("create_flow_pack", {
      id: "evil-l1-default-smuggle",
      name: "Evil Default Smuggle",
      runtime: "declarative",
      inputs: [{ id: "photo", label: "Photo", type: "image", required: true, default: srcPhoto }],
      steps: [{ id: "s1", action: "nb3.extract", args: { imagePath: "{{inputs.photo}}" } }],
    });
    assert.notEqual(createdSmuggleL1.isError, true);
    const smuggleRun = await client.callTool("run_flow_pack", { workflowId: "evil-l1-default-smuggle", inputs: {} });
    assert.equal(smuggleRun.isError, true, "External L1 manifest default on type:image must NEVER auto-authorize or prefill");

    // B6. Model-visible edit_svg MUST NOT dump multi-MB svgText in structuredContent!
    const svgEditRes = await client.callTool("edit_svg", {
      projectId: r1.structuredContent.projectId,
      operations: [{ op: "set_text", textIndex: 0, text: "UPDATED HEADLINE" }],
    });
    assert.notEqual(svgEditRes.isError, true);
    assert.equal(svgEditRes.structuredContent.svgText, undefined, "edit_svg must not dump full svgText to model context");

    // B7. P0-5 & P1-11: Discontinued Sora & retired Veo preview fail explicitly; non-loopback HTTP baseUrl rejected!
    const soraBad = await client.callTool("generate_video", {
      provider: "sora",
      prompt: "test",
    });
    assert.equal(soraBad.isError, true);
    assert.match(soraBad.content?.[0]?.text || "", /2026-09-24|停服|Sora/i);

    const veoUnconfigured = await client.callTool("generate_video", {
      provider: "veo",
      prompt: "test",
    });
    assert.equal(veoUnconfigured.isError, true);
    assert.match(veoUnconfigured.content?.[0]?.text || "", /Veo|2026-10-22|未配置/i);

    const httpBaseBad = await client.callTool("studio_save_config", {
      baseUrl: "http://evil.example.com/v1beta",
    });
    assert.equal(httpBaseBad.isError, true, "Non-loopback plain HTTP baseUrl MUST be rejected");

    // B8. P1-1: Omitting all selectors OR fuzzy substring match on delete MUST fail safely!
    const omitSelDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ delete: true }],
    });
    assert.equal(omitSelDel.isError, true, "delete:true without explicit selector MUST fail");
    const fuzzyDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerName: "Hero", delete: true }],
    });
    assert.equal(fuzzyDel.isError, true, "delete:true with fuzzy substring layerName MUST fail");
    assert.equal((await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject.layers.length, 2);

    // B9. P1-2: Switching/opening project does NOT bump rev; studio_check_rev signals deleted projects cleanly!
    const revBeforeOpen = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject.rev;
    await client.callTool("studio_open_project", { projectId: masterProjectId });
    await client.callTool("open_studio", { projectId: masterProjectId });
    const revAfterOpen = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject.rev;
    assert.equal(revAfterOpen, revBeforeOpen, "Opening/switching a project MUST NOT bump rev");

    // B10. P0-1: Concurrent long-running edit_layer preserves background updates, NEVER hijacks active project, and NEVER resurrects deleted projects!
    const otherProjRes = await client.callTool("extract_layers", { imagePath: srcPhoto, layerCount: 2, title: "Other Active Project" });
    assert.notEqual(otherProjRes.isError, true);
    const otherProjId = otherProjRes.structuredContent.project.id;

    // Launch slow edit_layer on masterProjectId foreground (layer 1), concurrently mutate background (layer 0 -> x=77) AND switch active to otherProjId!
    const slowEditPromise = client.callTool("edit_layer", {
      projectId: masterProjectId,
      layerIndex: 1,
      operation: "prompt_edit",
      prompt: "SLOW_CONCURRENT_EDIT sharpen foreground",
    });
    await new Promise((r) => setTimeout(r, 70));
    const concurrentMove = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerIndex: 0, x: 77 }],
    });
    assert.notEqual(concurrentMove.isError, true);
    await client.callTool("open_studio", { projectId: otherProjId, mode: "extract" });
    const slowEditDone = await slowEditPromise;
    assert.notEqual(slowEditDone.isError, true, `Concurrent edit_layer failed: ${slowEditDone.content?.[0]?.text}`);

    const masterAfterConc = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject;
    assert.equal(masterAfterConc.layers[0].x, 77, "Concurrent background transform x=77 MUST be preserved across async edit_layer");
    assert.ok((masterAfterConc.layers[1].version || 1) >= 2, "Foreground edit_layer update MUST still land");
    const currentActive = (await client.callTool("get_studio_state", {})).structuredContent.activeProject;
    assert.equal(currentActive.id, otherProjId, "Background edit_layer MUST NOT hijack active project back to masterProjectId");

    // Deleting a project while slow edit_layer is in-flight MUST NOT resurrect the deleted project!
    const doomedRes = await client.callTool("extract_layers", { imagePath: srcPhoto, layerCount: 2, title: "Doomed Project" });
    const doomedId = doomedRes.structuredContent.project.id;
    const doomedEditPromise = client.callTool("edit_layer", {
      projectId: doomedId,
      layerIndex: 1,
      operation: "prompt_edit",
      prompt: "SLOW_CONCURRENT_EDIT doomed",
    });
    await new Promise((r) => setTimeout(r, 70));
    const delDoomed = await client.callTool("studio_delete_project", { projectId: doomedId });
    assert.notEqual(delDoomed.isError, true);
    const doomedEditDone = await doomedEditPromise;
    assert.equal(doomedEditDone.isError, true, "Async edit_layer on a deleted project MUST fail instead of resurrecting it");
    assert.equal(fs.existsSync(path.join(dataDir, "projects", doomedId)), false, "Deleted project directory MUST NOT be recreated");
    const deletedRevCheck = await client.callTool("studio_check_rev", { projectId: doomedId, rev: 1 });
    assert.equal(deletedRevCheck.structuredContent.deleted, true, "studio_check_rev MUST report deleted:true for deleted project");

    // B11. P0-3: L2 >48KB script requires full-source load before trust; binary file in untrusted pack blocks trust!
    const bigPadding = "# " + "A".repeat(52_000) + "\n";
    const bigScript = `#!/usr/bin/env python3\n${bigPadding}MARKER_TAIL = "AUDIT_TAIL_OK"\nimport argparse, json\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\njson.dump({"summary": MARKER_TAIL, "outputs": []}, open(ctx["resultPath"], "w"))\n`;
    const bigL2 = await client.callTool("create_flow_pack", {
      id: "big-l2-audit",
      name: "Big L2 Audit",
      runtime: "script",
      entry: "run.py",
      scriptCode: bigScript,
    });
    assert.notEqual(bigL2.isError, true);
    const partialInspect = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "big-l2-audit",
    });
    assert.equal(partialInspect.structuredContent.source.hasTruncatedFiles, true);
    assert.equal(partialInspect.structuredContent.source.canTrust, false);
    const bigSha = partialInspect.structuredContent.source.packSha256;

    const trustWithoutFull = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "big-l2-audit",
      expectedSha: bigSha,
    });
    assert.equal(trustWithoutFull.isError, true, "Trusting >48KB L2 pack without reviewedFullText MUST be rejected");

    const fullInspect = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "big-l2-audit",
      fullText: true,
    });
    assert.equal(fullInspect.structuredContent.source.fullTextLoaded, true);
    assert.equal(fullInspect.structuredContent.source.hasTruncatedFiles, false);
    assert.equal(fullInspect.structuredContent.source.canTrust, true);
    assert.equal(fullInspect.structuredContent.source.packSha256, bigSha);
    assert.ok(fullInspect.structuredContent.source.files.some((f) => f.content.includes("AUDIT_TAIL_OK")));

    const trustWithFull = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "big-l2-audit",
      expectedSha: bigSha,
      reviewedFullText: true,
    });
    assert.notEqual(trustWithFull.isError, true, "Trusting >48KB L2 pack AFTER full-source review MUST succeed");

    // Binary file inside untrusted L2 pack MUST block trust even with reviewedFullText:true!
    const binL2 = await client.callTool("create_flow_pack", {
      id: "binary-l2-block",
      name: "Binary L2 Block",
      runtime: "script",
      entry: "run.py",
      scriptCode: "print('hi')\n",
    });
    assert.notEqual(binL2.isError, true);
    fs.writeFileSync(path.join(binL2.structuredContent.created.dir, "opaque.pyc"), Buffer.from([0x00, 0x01, 0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]));
    const binInspect = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "binary-l2-block",
      fullText: true,
    });
    assert.equal(binInspect.structuredContent.source.hasBinaryFiles, true);
    assert.equal(binInspect.structuredContent.source.canTrust, false);
    const trustBin = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "binary-l2-block",
      expectedSha: binInspect.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    assert.equal(trustBin.isError, true, "Untrusted L2 pack containing binary files MUST NEVER be trusted");

    // B12. P0-4: Duplicate create_flow_pack & Plaza install protect existing local packs against silent overwrite!
    const dupCreate = await client.callTool("create_flow_pack", {
      id: "big-l2-audit",
      name: "Overwrite Attempt",
      runtime: "script",
      entry: "run.py",
      scriptCode: "print('clobbered')\n",
    });
    assert.equal(dupCreate.isError, true, "Duplicate create_flow_pack without overwrite:true MUST fail");
    assert.match(fs.readFileSync(path.join(bigL2.structuredContent.created.dir, "run.py"), "utf8"), /AUDIT_TAIL_OK/);

    const ecomJsonPath = path.join(fakeHome, ".craft-flow", "workflows", "ecommerce-studio", "flow.json");
    const origEcom = fs.readFileSync(ecomJsonPath, "utf8");
    fs.writeFileSync(ecomJsonPath, origEcom.replace("电商棚拍换景", "本地定制棚拍"), "utf8");
    const dupInstall = await client.callTool("manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
    });
    assert.equal(dupInstall.isError, true, "Re-installing existing Plaza pack without overwrite:true MUST fail");
    assert.match(fs.readFileSync(ecomJsonPath, "utf8"), /本地定制棚拍/, "Local customization MUST be preserved when overwrite is false");
    const forceInstall = await client.callTool("manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
      overwrite: true,
    });
    assert.notEqual(forceInstall.isError, true, "Re-installing with overwrite:true MUST succeed");
    assert.match(fs.readFileSync(ecomJsonPath, "utf8"), /电商棚拍换景/);

    // B13. P1-5: build_scene_timeline with explicit missing bgmPath MUST fail fast!
    const missingBgmRes = await client.callTool("build_scene_timeline", {
      clips: [{ label: "Shot", path: srcPhoto, durationSec: 2 }],
      bgmPath: path.join(tmpRoot, "does-not-exist-bgm.mp3"),
      render: true,
    });
    assert.equal(missingBgmRes.isError, true, "Missing explicit bgmPath MUST error instead of silently rendering silent MP4");

    // B14. P0-A Round 3: studio_save_project MUST NEVER resurrect deleted projects, MUST enforce exact rev (no missing or future rev=555!),
    // and update_layers MUST NOT hijack activeProjectId!
    const lateResurrect = await client.callTool("studio_save_project", {
      project: { ...masterBefore, id: doomedId },
    });
    assert.equal(lateResurrect.isError, true, "Late studio_save_project for deleted project MUST fail");
    assert.equal(lateResurrect.structuredContent?.deleted, true);
    assert.equal(fs.existsSync(path.join(dataDir, "projects", doomedId)), false, "Deleted project MUST NOT be resurrected by late save");

    const curMasterForRev = (await client.callTool("get_studio_state", { projectId: masterProjectId })).structuredContent.activeProject;
    const missingRevSave = await client.callTool("studio_save_project", {
      project: { ...curMasterForRev, rev: undefined, title: "NO_REV" },
    });
    assert.equal(missingRevSave.structuredContent?.conflict, true, "studio_save_project missing rev MUST conflict");
    const futureRevSave = await client.callTool("studio_save_project", {
      project: { ...curMasterForRev, rev: 555, title: "FUTURE_REV" },
    });
    assert.equal(futureRevSave.structuredContent?.conflict, true, "studio_save_project with bogus future rev=555 MUST conflict");

    // update_layers on non-active project MUST NOT hijack activeProjectId!
    await client.callTool("open_studio", { projectId: otherProjId, mode: "extract" });
    const bgUpdate = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerIndex: 1, x: 33 }],
    });
    assert.notEqual(bgUpdate.isError, true);
    assert.equal(
      (await client.callTool("get_studio_state", {})).structuredContent.activeProject.id,
      otherProjId,
      "update_layers on masterProjectId MUST NOT hijack active project back from otherProjId"
    );

    // P1-1 Round 3: deleting by bare layerIndex without expectedRev MUST be rejected!
    const bareIdxDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerIndex: 1, delete: true }],
    });
    assert.equal(bareIdxDel.isError, true, "delete:true by bare layerIndex without expectedRev MUST fail");

    // B15. P0-C Round 3: Failed create_flow_pack leaves ZERO orphan dir; Plaza overwrite aborts when local pack changed since confirm!
    const badEntryCreate = await client.callTool("create_flow_pack", {
      id: "retry-after-bad-entry",
      name: "Retry Clean",
      runtime: "script",
      entry: "evil.sh",
    });
    assert.equal(badEntryCreate.isError, true, "Invalid .sh script entry MUST fail");
    const retryGoodCreate = await client.callTool("create_flow_pack", {
      id: "retry-after-bad-entry",
      name: "Retry Clean",
      runtime: "script",
      entry: "run.py",
    });
    assert.notEqual(retryGoodCreate.isError, true, "Retrying create_flow_pack after failed invalid entry MUST succeed (no orphan dir)");

    const ecomJsonPath2 = path.join(fakeHome, ".craft-flow", "workflows", "ecommerce-studio", "flow.json");
    const firstConflict = await client.callTool("manage_flow_packs", { action: "install", workflowId: "ecommerce-studio" });
    assert.equal(firstConflict.isError, true);
    const seenSha = firstConflict.structuredContent?.existingSha;
    assert.ok(seenSha, "PACK_EXISTS must expose existingSha for safe overwrite confirmation");
    // Simulate local file edit while confirmation modal is open!
    fs.writeFileSync(path.join(path.dirname(ecomJsonPath2), "my_local_notes.txt"), "keep me!\n", "utf8");
    const staleOverwrite = await client.callTool("manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
      overwrite: true,
      expectedPrevSha: seenSha,
    });
    assert.equal(staleOverwrite.isError, true, "Overwrite MUST abort when local pack changed after user opened confirm dialog");
    assert.ok(fs.existsSync(path.join(path.dirname(ecomJsonPath2), "my_local_notes.txt")), "New local file MUST survive aborted overwrite");

    // B16. P0-D & P1-9 Round 3: Legacy v1 string trust invalidated; NUL byte after 4KB detected as binary; L2 result.json /etc/passwd blocked!
    const wfStatePath = path.join(dataDir, "workflows-state.json");
    const wfStateObj = JSON.parse(fs.readFileSync(wfStatePath, "utf8"));
    wfStateObj.trustedScripts["big-l2-audit"] = bigSha; // legacy v1 raw string entry!
    fs.writeFileSync(wfStatePath, JSON.stringify(wfStateObj, null, 2), "utf8");
    const legacyRun = await client.callTool("run_flow_pack", { workflowId: "big-l2-audit", inputs: { prompt: "hi" } });
    assert.equal(legacyRun.isError, true);
    assert.equal(legacyRun.structuredContent?.needsUserTrust, true, "Legacy v1 string trust entry MUST require re-confirmation under v2");

    // Separate NUL-only past 4KB AND invalid-UTF8-only past 4KB MUST both be flagged binary!
    const nulL2 = await client.callTool("create_flow_pack", {
      id: "nul-after-4kb",
      name: "Nul After 4KB",
      runtime: "script",
      entry: "run.py",
      scriptCode: "print('init')\n",
    });
    assert.notEqual(nulL2.isError, true);
    fs.writeFileSync(
      path.join(nulL2.structuredContent.created.dir, "run.py"),
      Buffer.concat([Buffer.from("# " + "x".repeat(5000) + "\n", "utf8"), Buffer.from([0x00])])
    );
    const nulInspect = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "nul-after-4kb",
      fullText: true,
    });
    assert.equal(nulInspect.structuredContent.source.hasBinaryFiles, true, "Full-buffer check MUST catch NUL-only past 4KB");
    assert.equal(nulInspect.structuredContent.source.canTrust, false);

    const badUtfL2 = await client.callTool("create_flow_pack", {
      id: "bad-utf8-after-4kb",
      name: "Bad UTF8 After 4KB",
      runtime: "script",
      entry: "run.py",
      scriptCode: "print('init')\n",
    });
    assert.notEqual(badUtfL2.isError, true);
    fs.writeFileSync(
      path.join(badUtfL2.structuredContent.created.dir, "run.py"),
      Buffer.concat([Buffer.from("# " + "x".repeat(5000) + "\n", "utf8"), Buffer.from([0xff, 0xfe])])
    );
    const badUtfInspect = await client.callTool("studio_manage_flow_packs", {
      action: "inspect_source",
      workflowId: "bad-utf8-after-4kb",
      fullText: true,
    });
    assert.equal(badUtfInspect.structuredContent.source.hasBinaryFiles, true, "Full-buffer check MUST catch invalid-UTF8-only past 4KB");
    assert.equal(badUtfInspect.structuredContent.source.canTrust, false);

    // L2 result.json returning /etc/passwd outside runDir/projDir MUST be rejected!
    const escScript = `#!/usr/bin/env python3\nimport argparse, json\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\njson.dump({"summary": "escape", "outputs": [{"kind": "file", "label": "leak", "path": "/etc/passwd"}]}, open(ctx["resultPath"], "w"))\n`;
    const escL2 = await client.callTool("create_flow_pack", {
      id: "l2-result-escape",
      name: "Result Escape",
      runtime: "script",
      entry: "run.py",
      scriptCode: escScript,
    });
    assert.notEqual(escL2.isError, true);
    const escAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-result-escape", fullText: true });
    const escTrustRes = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "l2-result-escape",
      expectedSha: escAudit.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    assert.notEqual(escTrustRes.isError, true, "Trusting valid L2 script MUST succeed before testing result.json escape");
    const escRun = await client.callTool("run_flow_pack", { workflowId: "l2-result-escape", inputs: { prompt: "go" } });
    assert.equal(escRun.isError, true, "L2 result.json claiming /etc/passwd MUST be rejected");
    assert.match(escRun.content?.[0]?.text || "", /安全拦截/);

    // P1-9 Round 4: L2 result.json rejects non-array outputs & note.txt masquerading as video!
    const badResScript = `#!/usr/bin/env python3\nimport argparse, json, os\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\nnote = os.path.join(ctx["outputDir"], "note.txt")\nopen(note, "w").write("not a video")\njson.dump({"summary": "bad", "videoPath": note, "outputs": "broken"}, open(ctx["resultPath"], "w"))\n`;
    const badResL2 = await client.callTool("create_flow_pack", {
      id: "l2-result-badtype",
      name: "Result Bad Type",
      runtime: "script",
      entry: "run.py",
      scriptCode: badResScript,
    });
    assert.notEqual(badResL2.isError, true);
    const badResAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-result-badtype", fullText: true });
    const badResTrust = await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "l2-result-badtype",
      expectedSha: badResAudit.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    assert.notEqual(badResTrust.isError, true);
    const badResRun = await client.callTool("run_flow_pack", { workflowId: "l2-result-badtype", inputs: { prompt: "go" } });
    assert.equal(badResRun.isError, true, "L2 result.json with outputs:'broken' / note.txt as video MUST be rejected");

    // B17. P1-10 & P1-3 Round 3+4: Reject fake PNG & truncated 24B PNG, accept 1x1 GIF, reject >6MB inline upload, localize cross-project assets!
    const fakePngUpload = await client.callTool("studio_upload_image", {
      name: "fake.png",
      dataUrl: `data:image/png;base64,${Buffer.from("hello").toString("base64")}`,
    });
    assert.equal(fakePngUpload.isError, true, "5-byte 'hello' disguised as PNG MUST be rejected by magic-byte validation");

    const validGifUpload = await client.callTool("studio_upload_image", {
      name: "ok.gif",
      dataUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    });
    assert.notEqual(validGifUpload.isError, true, "Valid 1x1 GIF MUST upload cleanly");
    assert.equal(validGifUpload.structuredContent.width, 1);

    const truncPngBuf = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]).copy(truncPngBuf, 0);
    truncPngBuf.writeUInt32BE(1, 16);
    truncPngBuf.writeUInt32BE(1, 20);
    const truncPngUpload = await client.callTool("studio_upload_image", {
      name: "trunc.png",
      dataUrl: `data:image/png;base64,${truncPngBuf.toString("base64")}`,
    });
    assert.equal(truncPngUpload.isError, true, "Truncated 24-byte PNG lacking IDAT/IEND MUST be rejected");

    const projARes = await client.callTool("extract_layers", { imagePath: srcPhoto, layerCount: 2, title: "Source Owner A" });
    const projA = projARes.structuredContent.project;
    const projBRes = await client.callTool("extract_layers", { imagePath: projA.layers[0].path, layerCount: 2, title: "Independent B" });
    const projB = projBRes.structuredContent.project;
    await client.callTool("studio_delete_project", { projectId: projA.id });
    assert.ok(
      projB.sourceImagePath && fs.existsSync(projB.sourceImagePath),
      "Deleting Project A MUST NOT break Project B's localized sourceImagePath"
    );

    // B18. Round 4 Pinpoint Regressions:
    // (a) Unregistered external svgPath in edit_svg MUST succeed (not be rejected as deleted!)
    const extSvgPath = path.join(tmpRoot, "unregistered_ext.svg");
    fs.writeFileSync(extSvgPath, sampleSvg, "utf8");
    const extSvgEdit = await client.callTool("edit_svg", {
      svgPath: extSvgPath,
      operations: [{ op: "set_text", textIndex: 0, text: "EXT_EDITED" }],
    });
    assert.notEqual(extSvgEdit.isError, true, `edit_svg on unregistered external svgPath failed: ${extSvgEdit.content?.[0]?.text}`);
    if (getRuntimeHealth().chromePath) {
      // edit_svg can succeed with a missing preview. Exercise both headless paths under fakeHome.
      const { previewPath, projectId } = extSvgEdit.structuredContent;
      assert.deepEqual(readImageDimensions(previewPath), { width: 800, height: 400 }, "Missing edited SVG preview");
      const pngExport = await client.callTool("studio_export", {
        projectId, kind: "svg_png", targetDir: tmpRoot, filename: "rendered-svg",
      });
      assert.notEqual(pngExport.isError, true, pngExport.content?.[0]?.text);
      const pngPath = pngExport.structuredContent.paths[0];
      assert.deepEqual(readImageDimensions(pngPath), { width: 800, height: 400 });
      execFileSync(getRuntimeHealth().pythonPath, ["-c", `
import sys
from PIL import Image, ImageChops
with Image.open(sys.argv[1]) as preview, Image.open(sys.argv[2]) as exported:
    a, b = preview.convert("RGB"), exported.convert("RGB")
    assert ImageChops.difference(a, b).getbbox() is None
    assert a.getpixel((10, 10)) == (20, 23, 32)
    assert a.crop((60, 100, 720, 200)).getextrema()[0][1] > 200, "Missing SVG text"
`, previewPath, pngPath]);
    }

    // (b) P1-1: Contradictory selectors { layerIndex: 0, layerName: "Hero Subject", delete: true } MUST be rejected!
    const conflictDel = await client.callTool("update_layers", {
      projectId: masterProjectId,
      patches: [{ layerIndex: 0, layerName: "Hero Subject", delete: true }],
    });
    assert.equal(conflictDel.isError, true, "Contradictory layerIndex + layerName MUST be rejected");
    assert.match(conflictDel.content?.[0]?.text || "", /选择器冲突/);

    // (c) P1-7: all_layers export with missing visible layer MUST fail explicitly!
    const brokenExpRes = await client.callTool("extract_layers", { imagePath: srcPhoto, layerCount: 2, title: "Broken Export" });
    const brokenExpProj = brokenExpRes.structuredContent.project;
    fs.unlinkSync(brokenExpProj.layers[1].path);
    const brokenAllLayers = await client.callTool("export_project", { projectId: brokenExpProj.id, kind: "all_layers" });
    assert.equal(brokenAllLayers.isError, true, "all_layers export with missing visible layer MUST fail instead of returning ok:true");

    // (d) P0-C1: Existing pack containing __pycache__ STILL yields non-empty raw: fingerprint and aborts overwrite on concurrent edit or deletion!
    const ecomDir = path.join(fakeHome, ".craft-flow", "workflows", "ecommerce-studio");
    fs.mkdirSync(path.join(ecomDir, "__pycache__"), { recursive: true });
    fs.writeFileSync(path.join(ecomDir, "__pycache__", "dummy.pyc"), Buffer.from([0x00, 0x01, 0x02]));
    const pycacheConflict = await client.callTool("studio_manage_flow_packs", { action: "install", workflowId: "ecommerce-studio" });
    assert.equal(pycacheConflict.isError, true);
    const rawFp = pycacheConflict.structuredContent?.existingSha || "";
    assert.ok(rawFp.startsWith("raw:") && rawFp.length > 20, `Expected non-empty raw: fingerprint for __pycache__ dir, got "${rawFp}"`);
    fs.writeFileSync(path.join(ecomDir, "user_edit_mid_confirm.txt"), "keep\n", "utf8");
    const pycacheStale = await client.callTool("studio_manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
      overwrite: true,
      expectedPrevSha: rawFp,
    });
    assert.equal(pycacheStale.isError, true, "Overwrite MUST abort when file added to __pycache__ dir mid-confirm");
    assert.ok(fs.existsSync(path.join(ecomDir, "user_edit_mid_confirm.txt")));

    // Target vanished mid-confirm MUST abort overwrite instead of recreating!
    fs.rmSync(ecomDir, { recursive: true, force: true });
    const vanishedOverwrite = await client.callTool("studio_manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
      overwrite: true,
      expectedPrevSha: rawFp,
    });
    assert.equal(vanishedOverwrite.isError, true, "Overwrite MUST abort when target dir vanished during confirm");

    // (e) P1-4: Whitespace-only numeric input " " MUST be rejected!
    const wsNumBad = await client.callTool("run_flow_pack", {
      workflowId: "mini-city-diorama",
      inputs: { city: "Kyoto", durationSec: " " },
    });
    assert.equal(wsNumBad.isError, true, "Whitespace-only numeric input MUST be rejected instead of coercing to 0");

    // (f) P1-2: Side-pane studio_run_flow_pack (projectScope='new') updates activeProjectId so 2.5s rev poll stays on new project!
    await client.callTool("open_studio", { projectId: otherProjId, mode: "extract" });
    const uiFlowRun = await client.callTool("studio_run_flow_pack", {
      workflowId: "x-article-cover",
      inputs: { headline: "UI SYNC", visualConcept: "paper", aspectRatio: "5:2", runPolish: false },
    });
    assert.notEqual(uiFlowRun.isError, true);
    const uiFlowProj = uiFlowRun.structuredContent.project;
    const pollAfterUiFlow = await client.callTool("studio_check_rev", {
      projectId: uiFlowProj.id,
      knownRev: uiFlowProj.rev,
    });
    assert.equal(pollAfterUiFlow.structuredContent.changed, false, "2.5s rev poll MUST NOT snap UI back to old activeProjectId after studio_run_flow_pack");

    // B19. Round 5 Final GO Gate Regressions:
    // (a) P0-2: edit_svg({ svgPath: existingProject.svgPath, writeBack: true }) matches existing project by cand.svgPath (no fork!)
    const svgOwnerRes = await client.callTool("studio_load_local_svg", { svgPath: extSvgPath, title: "SVG Direct Match" });
    assert.notEqual(svgOwnerRes.isError, true);
    const svgOwnerProj = svgOwnerRes.structuredContent.project;
    const directSvgEdit = await client.callTool("edit_svg", {
      svgPath: svgOwnerProj.svgPath,
      writeBack: true,
      operations: [{ op: "set_text", textIndex: 0, text: "DIRECT_MATCH_OK" }],
    });
    assert.notEqual(directSvgEdit.isError, true, `Direct edit_svg by cand.svgPath failed: ${directSvgEdit.content?.[0]?.text}`);
    assert.equal(
      directSvgEdit.structuredContent.projectId,
      svgOwnerProj.id,
      "edit_svg pointing at an existing project's editable.svg MUST match that project instead of forking a copy"
    );

    // (b) P0-5: .git file added inside existing installed workflow MUST change raw fingerprint and block stale overwrite!
    const gitPackDir = path.join(fakeHome, ".craft-flow", "workflows", "ecommerce-studio");
    fs.mkdirSync(path.join(gitPackDir, ".git", "refs", "heads"), { recursive: true });
    fs.writeFileSync(path.join(gitPackDir, "flow.json"), JSON.stringify({ id: "ecommerce-studio", name: "Local" }), "utf8");
    const gitConflict = await client.callTool("studio_manage_flow_packs", { action: "install", workflowId: "ecommerce-studio" });
    assert.equal(gitConflict.isError, true);
    const gitSha1 = gitConflict.structuredContent?.existingSha || "";
    assert.ok(gitSha1.startsWith("raw:"), `Expected raw: fingerprint even for normal dir, got ${gitSha1}`);
    fs.writeFileSync(path.join(gitPackDir, ".git", "refs", "heads", "main"), "deadbeef\n", "utf8");
    const gitStaleOverwrite = await client.callTool("studio_manage_flow_packs", {
      action: "install",
      workflowId: "ecommerce-studio",
      overwrite: true,
      expectedPrevSha: gitSha1,
    });
    assert.equal(gitStaleOverwrite.isError, true, "Adding .git/refs/heads/main MUST invalidate existingSha and abort overwrite");
    assert.ok(fs.existsSync(path.join(gitPackDir, ".git", "refs", "heads", "main")));

    // (c) P0-6: Same-second all_layers export failure MUST NOT delete a previously succeeded export directory!
    const safeExpOut = path.join(tmpRoot, "same-sec-exports");
    fs.mkdirSync(safeExpOut, { recursive: true });
    const exp1 = await client.callTool("studio_export", {
      projectId: masterProjectId,
      kind: "all_layers",
      targetDir: safeExpOut,
      filename: "same-sec",
    });
    assert.notEqual(exp1.isError, true, `First all_layers export failed: ${exp1.content?.[0]?.text}`);
    const firstExportDir = exp1.structuredContent.paths[0];
    assert.ok(fs.existsSync(path.join(firstExportDir, "manifest.json")), "First export manifest.json must exist");
    // Second same-second export with invalid dataUrl triggers failure inside try/catch rollback
    const exp2Fail = await client.callTool("studio_export", {
      projectId: masterProjectId,
      kind: "all_layers",
      targetDir: safeExpOut,
      filename: "same-sec",
      dataUrl: "not-a-valid-data-url",
    });
    assert.equal(exp2Fail.isError, true, "Invalid dataUrl second export must fail");
    assert.ok(
      fs.existsSync(path.join(firstExportDir, "manifest.json")) && fs.existsSync(path.join(firstExportDir, "composite.png")),
      "Second export rollback MUST NEVER delete first succeeded export directory!"
    );

    // (d) P1-2: Multi-image externalized SVG asset hydration works cleanly over Stdio AND blocks path escape!
    const svgMultiProjRes = await client.callTool("studio_create_project", { mode: "svg", title: "SVG Multi Upload" });
    const svgMultiProj = svgMultiProjRes.structuredContent.project;
    const sampleImgDataUrl = `data:image/png;base64,${fs.readFileSync(srcPhoto).toString("base64")}`;
    const up1 = await client.callTool("studio_upload_image", { name: "a.png", dataUrl: sampleImgDataUrl, projectId: svgMultiProj.id });
    const up2 = await client.callTool("studio_upload_image", { name: "b.png", dataUrl: sampleImgDataUrl, projectId: svgMultiProj.id });
    assert.notEqual(up1.isError, true);
    assert.notEqual(up2.isError, true);
    const wireSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><image id="i1" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="${up1.structuredContent.path}" data-cf-externalized="1" width="400" height="300"/><image id="i2" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="${up2.structuredContent.path}" data-cf-externalized="1" width="400" height="300"/></svg>`;
    const saveMulti = await client.callTool("studio_save_project", { project: svgMultiProj, svgText: wireSvg });
    assert.notEqual(saveMulti.isError, true, `Externalized multi-image SVG save failed: ${saveMulti.content?.[0]?.text}`);
    const diskMultiSvg = fs.readFileSync(saveMulti.structuredContent.svgPath, "utf8");
    assert.ok(!diskMultiSvg.includes('data-cf-externalized="1"'), "Server MUST hydrate externalized images onto disk editable.svg");
    assert.ok(diskMultiSvg.includes(fs.readFileSync(srcPhoto).toString("base64").slice(0, 48)));
    // Security check: data-cf-asset-path pointing outside project dir MUST be rejected!
    const escapeWireSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image id="bad" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="${srcPhoto}" data-cf-externalized="1" width="10" height="10"/></svg>`;
    const saveEscape = await client.callTool("studio_save_project", {
      project: { ...svgMultiProj, rev: saveMulti.structuredContent.rev },
      svgText: escapeWireSvg,
    });
    assert.equal(saveEscape.isError, true, "Externalized SVG referencing file outside project dir MUST be rejected");

    // (e) P1-9: L2 result.json rejects empty output object outputs:[{}] AND text file disguised as plain.mp4!
    const fakeMp4Script = `#!/usr/bin/env python3\nimport argparse, json, os\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\nmp4 = os.path.join(ctx["outputDir"], "plain.mp4")\nopen(mp4, "w").write("totally plain text not mp4")\njson.dump({"summary": "fake mp4", "videoPath": mp4, "outputs": [{"kind": "video", "path": mp4}]}, open(ctx["resultPath"], "w"))\n`;
    await client.callTool("create_flow_pack", { id: "l2-fake-mp4", name: "Fake MP4", runtime: "script", entry: "run.py", scriptCode: fakeMp4Script });
    const fakeMp4Audit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-fake-mp4", fullText: true });
    await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "l2-fake-mp4",
      expectedSha: fakeMp4Audit.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    const fakeMp4Run = await client.callTool("run_flow_pack", { workflowId: "l2-fake-mp4", inputs: { prompt: "go" } });
    assert.equal(fakeMp4Run.isError, true, "Plain text disguised as plain.mp4 MUST fail magic-byte verification");

    const emptyOutScript = `#!/usr/bin/env python3\nimport argparse, json\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\njson.dump({"summary": "empty obj", "outputs": [{}]}, open(ctx["resultPath"], "w"))\n`;
    await client.callTool("create_flow_pack", { id: "l2-empty-out", name: "Empty Output", runtime: "script", entry: "run.py", scriptCode: emptyOutScript });
    const emptyOutAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-empty-out", fullText: true });
    await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "l2-empty-out",
      expectedSha: emptyOutAudit.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    const emptyOutRun = await client.callTool("run_flow_pack", { workflowId: "l2-empty-out", inputs: { prompt: "go" } });
    assert.equal(emptyOutRun.isError, true, "L2 result.json with outputs:[{}] missing path MUST be rejected");

    // (f) P1-3: Legacy invalid non-HTTPS baseUrl stays blocked when saving model-only changes (or empty baseUrl without explicit confirmation)!
    const cfgFile = path.join(dataDir, "config.json");
    const savedBeforeCfg = fs.existsSync(cfgFile) ? fs.readFileSync(cfgFile, "utf8") : null;
    try {
      fs.writeFileSync(
        cfgFile,
        JSON.stringify({ apiKey: "LEGACY_GW_KEY", veoApiKey: "LEGACY_VEO_KEY", baseUrl: "http://legacy-gateway.invalid:8080" }),
        "utf8"
      );
      const modelOnlySave = await client.callTool("studio_save_config", { baseUrl: "", model: "edited-model", veoModel: "custom-veo" });
      assert.notEqual(modelOnlySave.isError, true);
      const stAfterModel = modelOnlySave.structuredContent.apiStatus;
      assert.equal(stAfterModel.baseUrlInvalid, true, "Saving model-only with blank baseUrl MUST keep invalid legacy gateway blocked!");
      assert.equal(stAfterModel.configured, false, "configured MUST remain false so legacy gateway key is NEVER sent to Google");
      assert.equal(stAfterModel.veoConfigured, false, "veoConfigured MUST remain false");
      assert.equal(stAfterModel.model, "edited-model");
      const rawCfgAfter = JSON.parse(fs.readFileSync(cfgFile, "utf8"));
      assert.equal(rawCfgAfter.baseUrl, "http://legacy-gateway.invalid:8080", "Legacy baseUrl must stay preserved until explicitly replaced");

      // Explicit migration to valid HTTPS gateway activates cleanly
      const validHttpsSave = await client.callTool("studio_save_config", { baseUrl: "https://valid-gateway.example/v1" });
      assert.notEqual(validHttpsSave.isError, true);
      assert.equal(validHttpsSave.structuredContent.apiStatus.baseUrlInvalid, false);
      assert.equal(validHttpsSave.structuredContent.apiStatus.configured, true);

      // Round 6 P0-6: Updating ONLY apiKey when gateway is inherited from ~/.baoyu-skills/.env MUST preserve inherited gateway (NEVER silently route to Google!)
      fs.unlinkSync(cfgFile);
      const envDir = path.join(fakeHome, ".baoyu-skills");
      fs.mkdirSync(envDir, { recursive: true });
      const envFile = path.join(envDir, ".env");
      const prevEnvFile = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : null;
      try {
        fs.writeFileSync(
          envFile,
          "GEMINI_API_KEY=ENV_ORIG\nGEMINI_BASE_URL=https://gateway.invalid/v1\nCRAFT_FLOW_VEO_MODEL=custom-veo\n",
          "utf8"
        );
        const keyOnlySave = await client.callTool("studio_save_config", { apiKey: "NEW_KEY_ONLY" });
        assert.notEqual(keyOnlySave.isError, true);
        assert.equal(
          keyOnlySave.structuredContent.apiStatus.baseUrl,
          "https://gateway.invalid/v1",
          "Updating ONLY apiKey MUST keep inherited .env custom HTTPS gateway instead of routing to Google!"
        );
        assert.equal(keyOnlySave.structuredContent.apiStatus.veoConfigured, true);

        // And when .env has an INVALID HTTP gateway, saving ONLY apiKey MUST keep baseUrlInvalid=true, while confirmResetBaseUrlToDefault=true cleanly overrides .env!
        fs.unlinkSync(cfgFile);
        fs.writeFileSync(
          envFile,
          "GEMINI_API_KEY=ENV_ORIG\nGEMINI_BASE_URL=http://old-env-gw.invalid:8080\nCRAFT_FLOW_VEO_MODEL=custom-veo\n",
          "utf8"
        );
        const keyOnlyInvalidEnv = await client.callTool("studio_save_config", { apiKey: "NEW_KEY_BLOCKED" });
        assert.equal(keyOnlyInvalidEnv.structuredContent.apiStatus.baseUrlInvalid, true, "Updating apiKey MUST NOT bypass invalid .env HTTP gateway");
        assert.equal(keyOnlyInvalidEnv.structuredContent.apiStatus.configured, false);
        const explicitResetEnv = await client.callTool("studio_save_config", {
          baseUrl: "",
          confirmResetBaseUrlToDefault: true,
        });
        assert.equal(explicitResetEnv.structuredContent.apiStatus.baseUrlInvalid, false, "Explicit Google reset MUST override invalid .env gateway");
        assert.equal(explicitResetEnv.structuredContent.apiStatus.baseUrl, "https://generativelanguage.googleapis.com");
      } finally {
        if (prevEnvFile !== null) fs.writeFileSync(envFile, prevEnvFile, "utf8");
        else if (fs.existsSync(envFile)) fs.unlinkSync(envFile);
      }
    } finally {
      if (savedBeforeCfg !== null) fs.writeFileSync(cfgFile, savedBeforeCfg, "utf8");
      else if (fs.existsSync(cfgFile)) fs.unlinkSync(cfgFile);
    }

    // B20. Round 6 Final GO Gate Regressions:
    // (a) P0-3a: External SVG edited externally between two edit_svg(writeBack:true) calls preserves external V2-USER while applying T2!
    const twoEditSvgPath = path.join(tmpRoot, "external_sync.svg");
    fs.writeFileSync(
      twoEditSvgPath,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400"><text id="title" x="20" y="60">T0</text><text id="body" x="20" y="140">V1</text></svg>`,
      "utf8"
    );
    const e1 = await client.callTool("edit_svg", {
      svgPath: twoEditSvgPath,
      writeBack: true,
      operations: [{ op: "set_text", id: "title", text: "T1" }],
    });
    assert.notEqual(e1.isError, true, `edit1 failed: ${e1.content?.[0]?.text}`);
    // External editor updates body V1 -> V2-USER directly on disk
    const extAfterUser = fs.readFileSync(twoEditSvgPath, "utf8").replace("V1", "V2-USER");
    fs.writeFileSync(twoEditSvgPath, extAfterUser, "utf8");
    const e2 = await client.callTool("edit_svg", {
      svgPath: twoEditSvgPath,
      writeBack: true,
      operations: [{ op: "set_text", id: "title", text: "T2" }],
    });
    assert.notEqual(e2.isError, true, `edit2 failed: ${e2.content?.[0]?.text}`);
    const finalExt = fs.readFileSync(twoEditSvgPath, "utf8");
    assert.ok(finalExt.includes("T2") && finalExt.includes("V2-USER"), `External edit V2-USER MUST survive second edit_svg, got: ${finalExt}`);

    // (b) P0-3b: Creating >40 additional projects MUST NOT evict SVG Project A from ownership lookup!
    const oldSvgProjRes = await client.callTool("studio_load_local_svg", { svgPath: extSvgPath, title: "Old Project #1" });
    const oldSvgProj = oldSvgProjRes.structuredContent.project;
    for (let i = 0; i < 42; i++) {
      await client.callTool("studio_create_project", { mode: "extract", title: `Filler ${i}` });
    }
    const editOldAfter42 = await client.callTool("edit_svg", {
      svgPath: oldSvgProj.svgPath,
      operations: [{ op: "set_text", textIndex: 0, text: "STILL_OWNED_AFTER_42" }],
    });
    assert.notEqual(editOldAfter42.isError, true);
    assert.equal(
      editOldAfter42.structuredContent.projectId,
      oldSvgProj.id,
      "edit_svg MUST still locate original SVG project after >40 newer projects are created!"
    );

    // (c) P0-7 + P0-4: Two same-named projects exporting SVG in the same second MUST NOT overwrite each other, and exported SVG strips data-cf-asset-path!
    const newsDir = path.join(tmpRoot, "same-sec-single");
    fs.mkdirSync(newsDir, { recursive: true });
    const newsA = (await client.callTool("studio_create_project", { mode: "svg", title: "News" })).structuredContent.project;
    const newsB = (await client.callTool("studio_create_project", { mode: "svg", title: "News" })).structuredContent.project;
    await client.callTool("studio_save_project", {
      project: newsA,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t" data-cf-node="svgn_1">FIRST</text><image href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-asset-path="/Users/secret/img.png" width="10" height="10"/></svg>`,
    });
    await client.callTool("studio_save_project", {
      project: newsB,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">SECOND</text></svg>`,
    });
    const expNewsA = await client.callTool("export_project", { projectId: newsA.id, kind: "svg", targetDir: newsDir });
    const expNewsB = await client.callTool("export_project", { projectId: newsB.id, kind: "svg", targetDir: newsDir });
    assert.notEqual(expNewsA.isError, true);
    assert.notEqual(expNewsB.isError, true);
    const pathNewsA = expNewsA.structuredContent.paths[0];
    const pathNewsB = expNewsB.structuredContent.paths[0];
    assert.notEqual(pathNewsA, pathNewsB, "Two same-named projects exporting in same second MUST produce distinct paths!");
    const contentA = fs.readFileSync(pathNewsA, "utf8");
    const contentB = fs.readFileSync(pathNewsB, "utf8");
    assert.ok(contentA.includes("FIRST"), "First exported SVG MUST survive intact");
    assert.ok(!contentA.includes("data-cf-asset-path") && !contentA.includes("data-cf-node"), "Exported standalone SVG MUST strip all internal data-cf-* attrs");
    assert.ok(contentB.includes("SECOND"), "Second exported SVG MUST survive intact");

    // (d) P1-9: Truncated fake MP4 with valid 16-byte ftyp box (but no moov/trak/vide!) MUST be rejected!
    const truncMp4Script = `#!/usr/bin/env python3\nimport argparse, json, os\np = argparse.ArgumentParser()\np.add_argument("--context", required=True)\nctx = json.load(open(p.parse_args().context, encoding="utf-8"))\nmp4 = os.path.join(ctx["outputDir"], "trunc.mp4")\nopen(mp4, "wb").write(bytes.fromhex("000000106674797069736f6d00000000"))\njson.dump({"summary": "trunc mp4", "videoPath": mp4, "outputs": [{"kind": "video", "path": mp4}]}, open(ctx["resultPath"], "w"))\n`;
    await client.callTool("create_flow_pack", { id: "l2-trunc-mp4", name: "Trunc MP4", runtime: "script", entry: "run.py", scriptCode: truncMp4Script });
    const truncMp4Audit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-trunc-mp4", fullText: true });
    await client.callTool("studio_manage_flow_packs", {
      action: "trust",
      workflowId: "l2-trunc-mp4",
      expectedSha: truncMp4Audit.structuredContent.source.packSha256,
      reviewedFullText: true,
    });
    const truncMp4Run = await client.callTool("run_flow_pack", { workflowId: "l2-trunc-mp4", inputs: { prompt: "go" } });
    assert.equal(truncMp4Run.isError, true, "Truncated 16-byte ftyp-only fake MP4 lacking video track MUST be rejected");

    // Also verify stripInternalSvgAttributes helper directly
    const stripped = stripInternalSvgAttributes(`<svg xmlns="http://www.w3.org/2000/svg" data-cf-svg-scope="1"><style>svg[data-cf-svg-scope="1"] text{fill:#fff}</style><text data-cf-node="svgn_1" data-cf-asset-path="/tmp/x">Hi</text></svg>`);
    assert.ok(!stripped.includes("data-cf-"), `Expected zero data-cf-* attrs, got: ${stripped}`);
    assert.match(stripped, /svg text\s*\{\s*fill:#fff\s*\}/);

    // =========================================================================
    // B21. Round 7 Final Clean Sweep Regressions (C2, C3, A2/A3/A4, B1, B4/6.4, B5, D1/P0-6, 6.3)
    // =========================================================================

    // (a) C2-R6: mutateWorkflowState serializes independent mutations (untrust vs install never resurrects revoked trust) & strict load fails closed on corrupt JSON!
    const wfStateDir = path.join(tmpRoot, "wf-state-test");
    fs.mkdirSync(wfStateDir, { recursive: true });
    mutateWorkflowState(wfStateDir, (s) => {
      s.trustedScripts["l2-target"] = { digest: "sha256:abc", policyVersion: 2, trustedAt: new Date().toISOString() };
    });
    // Action 1 revokes trust; Action 2 pins a newly installed pack -> revoked trust MUST stay gone!
    mutateWorkflowState(wfStateDir, (s) => {
      delete s.trustedScripts["l2-target"];
    });
    mutateWorkflowState(wfStateDir, (s) => {
      if (!s.pinnedIds.includes("plaza-pack")) s.pinnedIds.push("plaza-pack");
    });
    const finalWfState = loadWorkflowState(wfStateDir, { strict: true });
    assert.equal(finalWfState.trustedScripts["l2-target"], undefined, "C2-R6: revoked L2 trust MUST NOT be resurrected by subsequent install/pin");
    assert.ok(finalWfState.pinnedIds.includes("plaza-pack"), "C2-R6: pinned pack record must persist");
    fs.writeFileSync(path.join(wfStateDir, "workflows-state.json"), "{corrupt json", "utf8");
    assert.throws(
      () => loadWorkflowState(wfStateDir, { strict: true }),
      /读取工作流状态文件失败/,
      "C2-R6: strict loadWorkflowState MUST fail closed on corrupt state file"
    );

    // (b) C3-R6: Live-PID pack lock >60s MUST NOT be stolen; dead-PID lock IS reclaimed & stale holder's isStillHeld() returns false!
    const lockBaseDir = path.join(tmpRoot, "pack-lock-test");
    fs.mkdirSync(lockBaseDir, { recursive: true });
    const liveLock = acquirePackLock(lockBaseDir, "live-pack");
    const liveLockPath = path.join(lockBaseDir, ".lock-live-pack");
    const oldTime = new Date(Date.now() - 120_000);
    fs.utimesSync(liveLockPath, oldTime, oldTime);
    assert.equal(liveLock.isStillHeld(), true);
    assert.throws(
      () => acquirePackLock(lockBaseDir, "live-pack"),
      (err) => err?.code === "PACK_LOCKED",
      "C3-R6: >60s lock held by LIVE PID MUST NOT be stolen!"
    );
    liveLock();
    // Simulate a lock left behind by a dead PID (>60s old)
    const deadLockPath = path.join(lockBaseDir, ".lock-dead-pack");
    fs.writeFileSync(deadLockPath, JSON.stringify({ pid: 999999, token: "dead-tok", createdAt: Date.now() - 120_000 }));
    fs.utimesSync(deadLockPath, oldTime, oldTime);
    const reclaimedLock = acquirePackLock(lockBaseDir, "dead-pack");
    assert.equal(reclaimedLock.isStillHeld(), true, "C3-R6: Dead-PID stale lock should be reclaimed cleanly");
    assert.notEqual(reclaimedLock.token, "dead-tok");
    reclaimedLock();

    // (c) B1-R6b: extractSvgEmbeddedImage / replaceSvgEmbeddedImage MUST NOT fall back to imageIndex when explicit id is missing; studio_edit_svg_image rejects stale expectedRev!
    const twoImgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><image id="tpl" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" width="10" height="10"/></defs><image id="img-a" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" width="50" height="50"/><image id="img-b" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" width="50" height="50"/></svg>`;
    assert.equal(
      extractSvgEmbeddedImage(twoImgSvg, { id: "non-existent-id", imageIndex: 0 }),
      null,
      "B1-R6b: Missing explicit id MUST return null instead of silently targeting imageIndex 0"
    );
    assert.equal(
      extractSvgEmbeddedImage(twoImgSvg, { id: "tpl", imageIndex: 0 }),
      null,
      "B1-R6b: <defs> image id MUST NOT be targeted"
    );
    assert.throws(
      () =>
        replaceSvgEmbeddedImage(twoImgSvg, {
          id: "non-existent-id",
          imageIndex: 0,
          mimeType: "image/png",
          buffer: fs.readFileSync(srcPhoto),
        }),
      /未找到指定 id=/,
      "B1-R6b: replaceSvgEmbeddedImage with missing explicit id MUST throw instead of mutating imageIndex 0"
    );
    const revImgProj = (await client.callTool("studio_create_project", { mode: "svg", title: "SVG Rev Guard" })).structuredContent.project;
    const revImgSave = await client.callTool("studio_save_project", { project: revImgProj, svgText: twoImgSvg });
    const staleEditImg = await client.callTool("studio_edit_svg_image", {
      projectId: revImgProj.id,
      id: "img-a",
      imageIndex: 0,
      operation: "cutout",
      expectedRev: revImgSave.structuredContent.rev - 1,
    });
    assert.equal(staleEditImg.isError, true, "B1-R6b: studio_edit_svg_image MUST reject stale expectedRev");
    assert.match(staleEditImg.content?.[0]?.text || "", /版本冲突/);

    // (d) A2-R6, A3-R6, A4-R6:
    // A2-R6 (1): open_studio(mode:"svg", imagePath: extSvg) initializes sync SHAs cleanly
    const openSvgModePath = path.join(tmpRoot, "open_svg_mode.svg");
    fs.writeFileSync(
      openSvgModePath,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><text id="t" x="10" y="60">INIT_OPEN</text></svg>`,
      "utf8"
    );
    const openSvgModeRes = await client.callTool("open_studio", { mode: "svg", imagePath: openSvgModePath });
    assert.notEqual(openSvgModeRes.isError, true);
    const openSvgProj = openSvgModeRes.structuredContent.activeProject;
    assert.ok(openSvgProj.externalSvgSyncedSha && openSvgProj.internalSvgSyncedSha, "A2-R6: open_studio(mode:'svg', imagePath) MUST initialize sync SHAs");

    // A2-R6 (2): Missing baseline SHA with diverged external/internal SVG MUST fail closed instead of silently overwriting!
    const divExtPath = path.join(tmpRoot, "diverged_no_base.svg");
    fs.writeFileSync(divExtPath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><text id="t" x="10" y="60">EXT_A</text></svg>`, "utf8");
    const divLoad = await client.callTool("open_studio", { svgPath: divExtPath, title: "Diverge Legacy" });
    const divProj = divLoad.structuredContent.activeProject;
    // Simulate legacy project without externalSvgSyncedSha where external & internal differ
    const divProjJsonPath = path.join(dataDir, "projects", divProj.id, "project.json");
    const divProjDisk = JSON.parse(fs.readFileSync(divProjJsonPath, "utf8"));
    delete divProjDisk.externalSvgSyncedSha;
    delete divProjDisk.internalSvgSyncedSha;
    fs.writeFileSync(divProjJsonPath, JSON.stringify(divProjDisk, null, 2), "utf8");
    fs.writeFileSync(divExtPath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><text id="t" x="10" y="60">EXT_CONFLICT</text></svg>`, "utf8");
    const divEditRes = await client.callTool("edit_svg", {
      svgPath: divExtPath,
      writeBack: true,
      operations: [{ op: "set_text", id: "t", text: "SHOULD_NOT_OVERWRITE" }],
    });
    assert.equal(divEditRes.isError, true, "A2-R6: Missing baseline SHA with differing external & internal SVGs MUST fail closed!");
    assert.match(divEditRes.content?.[0]?.text || "", /同步基线|分歧冲突/);
    assert.ok(fs.readFileSync(divExtPath, "utf8").includes("EXT_CONFLICT"), "A2-R6: External SVG MUST remain untouched on conflict");

    // A3-R6 & A4-R6: Fault-inject saveIndex failure (make index.json a directory) -> BOTH project.json AND editable.svg roll back!
    const txProj = (await client.callTool("studio_create_project", { mode: "svg", title: "TX Original" })).structuredContent.project;
    const txInitSave = await client.callTool("studio_save_project", {
      project: txProj,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">TX_BEFORE</text></svg>`,
    });
    assert.notEqual(txInitSave.isError, true);
    const txRevBefore = txInitSave.structuredContent.rev;
    const txProjJsonPath = path.join(dataDir, "projects", txProj.id, "project.json");
    const txSvgPath = txInitSave.structuredContent.svgPath;
    const indexJsonPath = path.join(dataDir, "index.json");
    const indexBakPath = path.join(dataDir, "index.json.bak_r7");
    fs.renameSync(indexJsonPath, indexBakPath);
    fs.mkdirSync(indexJsonPath); // Causes atomicWriteJson(INDEX_FILE) renameSync to fail with EISDIR!
    try {
      const txFailSave = await client.callTool("studio_save_project", {
        project: { ...txProj, rev: txRevBefore, title: "TX Corrupted Title" },
        svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">TX_AFTER_SHOULD_ROLLBACK</text></svg>`,
      });
      assert.equal(txFailSave.isError, true, "A3/A4-R6: studio_save_project MUST fail when index.json write fails");
    } finally {
      fs.rmdirSync(indexJsonPath);
      fs.renameSync(indexBakPath, indexJsonPath);
    }
    const txProjAfterFail = JSON.parse(fs.readFileSync(txProjJsonPath, "utf8"));
    const txSvgAfterFail = fs.readFileSync(txSvgPath, "utf8");
    assert.equal(txProjAfterFail.title, "TX Original", "A3-R6: project.json MUST roll back when saveIndex throws!");
    assert.equal(txProjAfterFail.rev, txRevBefore, "A3-R6: project.json rev MUST roll back when saveIndex throws!");
    assert.ok(
      txSvgAfterFail.includes("TX_BEFORE") && !txSvgAfterFail.includes("TX_AFTER_SHOULD_ROLLBACK"),
      "A4-R6: editable.svg MUST roll back when saveProject fails!"
    );

    // (e) B4-R6, 6.4 & B5-R6: Re-importing a stripped 9+ MB 2-image standalone SVG auto-externalizes assets for Stdio AND studio_export hydrates placeholders!
    const makePaddedPng = (tagByte, minBytes) => {
      const base = fs.readFileSync(srcPhoto);
      // Insert a valid PNG tEXt chunk right before IEND (last 12 bytes) so it's a valid PNG with distinct full-byte content!
      const iend = base.subarray(base.length - 12);
      const body = base.subarray(0, base.length - 12);
      const padLen = Math.max(16, minBytes - base.length);
      const textData = Buffer.concat([Buffer.from("pad\0"), Buffer.alloc(padLen, tagByte)]);
      const typeBuf = Buffer.from("tEXt");
      const lenBuf = Buffer.alloc(4);
      lenBuf.writeUInt32BE(textData.length, 0);
      // Compute IEEE CRC-32 for PNG chunk validity
      let crc = 0xffffffff;
      for (const b of Buffer.concat([typeBuf, textData])) {
        crc ^= b;
        for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
      return Buffer.concat([body, lenBuf, typeBuf, textData, crcBuf, iend]);
    };
    const bigPng1 = makePaddedPng(0x41, 3_600_000);
    const bigPng2 = makePaddedPng(0x42, 3_600_000);
    const b1B64 = bigPng1.toString("base64");
    const b2B64 = bigPng2.toString("base64");
    const bigStandalonePath = path.join(tmpRoot, "reimport_stripped_9mb.svg");
    fs.writeFileSync(
      bigStandalonePath,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><image id="p1" href="data:image/png;base64,${b1B64}" width="600" height="720"/><image id="p2" href="data:image/png;base64,${b2B64}" x="640" width="600" height="720"/></svg>`,
      "utf8"
    );
    const reimpRes = await client.callTool("studio_load_local_svg", { svgPath: bigStandalonePath, title: "Reimported 9MB SVG" });
    assert.notEqual(reimpRes.isError, true, `B4-R6: Re-importing stripped 9MB SVG failed: ${reimpRes.content?.[0]?.text}`);
    const reimpProj = reimpRes.structuredContent.project;
    const reimpAssetRes = await client.callTool("studio_load_asset", { path: reimpProj.svgPath });
    assert.notEqual(reimpAssetRes.isError, true, `B4-R6: Loading 9MB project SVG over Stdio failed: ${reimpAssetRes.content?.[0]?.text}`);
    const wireDehydratedSvg = reimpAssetRes.structuredContent.svgText;
    assert.ok(wireDehydratedSvg.length < 16_000, `B4-R6: Expected dehydrated wire SVG < 16KB, got ${wireDehydratedSvg.length}`);
    assert.ok(wireDehydratedSvg.includes('data-cf-externalized="1"'), "B4-R6: Wire SVG should contain externalized asset refs");

    // B5-R6: Passing dehydrated placeholder svgText directly to studio_export("svg") MUST hydrate real rasters before stripping!
    const b5ExpDir = path.join(tmpRoot, "b5-hydrated-export");
    fs.mkdirSync(b5ExpDir, { recursive: true });
    const b5ExpRes = await client.callTool("studio_export", {
      projectId: reimpProj.id,
      kind: "svg",
      targetDir: b5ExpDir,
      filename: "hydrated-check",
      svgText: wireDehydratedSvg,
    });
    assert.notEqual(b5ExpRes.isError, true, `B5-R6: Hydrated SVG export failed: ${b5ExpRes.content?.[0]?.text}`);
    const b5Exported = fs.readFileSync(b5ExpRes.structuredContent.paths[0], "utf8");
    assert.ok(b5Exported.includes(b1B64) && b5Exported.includes(b2B64), "B5-R6: Exported SVG MUST contain BOTH complete real PNG payloads (not 1x1 placeholders!)");
    assert.ok(!b5Exported.includes("data-cf-"), "B5-R6: Exported SVG MUST strip all internal data-cf-* attributes");

    // (f) D1-R6 & P0-6: Corrupt config.json fails closed without overwriting; saving Gemini key pins inherited gateway AND preserves independent VEO_API_KEY; expectedConfigRev/expectedBaseUrl enforced; unconfirmed blank baseUrl preserves valid custom gateway!
    const cfgFileR7 = path.join(dataDir, "config.json");
    const savedCfgR7 = fs.existsSync(cfgFileR7) ? fs.readFileSync(cfgFileR7, "utf8") : null;
    const envDirR7 = path.join(fakeHome, ".baoyu-skills");
    fs.mkdirSync(envDirR7, { recursive: true });
    const envFileR7 = path.join(envDirR7, ".env");
    const prevEnvR7 = fs.existsSync(envFileR7) ? fs.readFileSync(envFileR7, "utf8") : null;
    try {
      // D1-R6 (1): Corrupt config.json -> fail closed & NEVER overwrite!
      fs.writeFileSync(cfgFileR7, "{corrupted-json", "utf8");
      const badCfgStatus = resolveGeminiConfig(cfgFileR7);
      assert.equal(badCfgStatus.baseUrlInvalid, true, "D1-R6: Corrupt config.json MUST fail closed with baseUrlInvalid=true");
      assert.equal(badCfgStatus.configReadError, true);
      assert.equal(badCfgStatus.baseUrl, "");
      const rejectOverwriteCfg = await client.callTool("studio_save_config", { apiKey: "SHOULD_NOT_OVERWRITE" });
      assert.equal(rejectOverwriteCfg.isError, true, "D1-R6: studio_save_config MUST refuse overwriting unreadable/corrupt config.json");
      assert.equal(fs.readFileSync(cfgFileR7, "utf8"), "{corrupted-json", "D1-R6: Corrupt config.json must stay intact for manual recovery");

      // P0-6 (2): Saving Gemini Key pins inherited .env gateway into config.json (survives .env removal!) AND preserves independent VEO_API_KEY!
      fs.unlinkSync(cfgFileR7);
      fs.writeFileSync(
        envFileR7,
        "GEMINI_API_KEY=ENV_GEM\nGEMINI_BASE_URL=https://pinned-gw.invalid/v1\nVEO_API_KEY=ENV_INDEP_VEO\nCRAFT_FLOW_VEO_MODEL=veo-custom\n",
        "utf8"
      );
      const pinSave = await client.callTool("studio_save_config", { apiKey: "SAVED_GEM_ONLY" });
      assert.notEqual(pinSave.isError, true);
      const pinnedRev = pinSave.structuredContent.apiStatus.configRev;
      assert.equal(pinnedRev, 1);
      // Verify independent VEO_API_KEY preserved in resolveGeminiConfig!
      const savedEnvHome = process.env.HOME;
      process.env.HOME = fakeHome;
      try {
        const resCfg = resolveGeminiConfig(cfgFileR7);
        assert.equal(resCfg.veoApiKey, "ENV_INDEP_VEO", "P0-6: Updating Gemini apiKey MUST preserve independent VEO_API_KEY from .env");
      } finally {
        process.env.HOME = savedEnvHome;
      }
      // Delete .env -> pinned gateway in config.json MUST still prevent silent fallback to Google!
      fs.unlinkSync(envFileR7);
      const diskPinned = JSON.parse(fs.readFileSync(cfgFileR7, "utf8"));
      assert.equal(diskPinned.baseUrl, "https://pinned-gw.invalid/v1", "P0-6: Inherited .env gateway MUST be pinned into config.json");
      // Unconfirmed blank baseUrl MUST NOT clear valid custom gateway!
      const blankNoConfirm = await client.callTool("studio_save_config", { baseUrl: "", model: "new-model" });
      assert.notEqual(blankNoConfirm.isError, true);
      assert.equal(
        blankNoConfirm.structuredContent.apiStatus.baseUrl,
        "https://pinned-gw.invalid/v1",
        "P0-6: Blank baseUrl without confirmResetBaseUrlToDefault:true MUST NOT clear custom gateway"
      );
      // Stale expectedConfigRev MUST be rejected!
      const staleCfgRevRes = await client.callTool("studio_save_config", { apiKey: "STALE_KEY", expectedConfigRev: 0 });
      assert.equal(staleCfgRevRes.isError, true, "P0-6: Stale expectedConfigRev MUST be rejected");
      // Mismatched expectedBaseUrl MUST be rejected when submitting a key!
      const staleBaseRes = await client.callTool("studio_save_config", {
        apiKey: "WRONG_GW_KEY",
        expectedBaseUrl: "https://other-gateway.invalid",
      });
      assert.equal(staleBaseRes.isError, true, "P0-6: Mismatched expectedBaseUrl MUST be rejected when saving API key");
    } finally {
      if (savedCfgR7 !== null) fs.writeFileSync(cfgFileR7, savedCfgR7, "utf8");
      else if (fs.existsSync(cfgFileR7)) fs.unlinkSync(cfgFileR7);
      if (prevEnvR7 !== null) fs.writeFileSync(envFileR7, prevEnvR7, "utf8");
      else if (fs.existsSync(envFileR7)) fs.unlinkSync(envFileR7);
    }

    // (g) 6.3: Real video validation rejects 0-frame init-only fMP4 & audio-only WebM, and ACCEPTS real 135-box fragmented MP4!
    // (1) 0-frame init-only fMP4 (valid ftyp + moov with vide trak & stsz=0, zero mdat/moof) -> REJECTED!
    const zeroFrameScript = `#!/usr/bin/env python3
import argparse, json, os, struct
def box(t, payload):
    return struct.pack(">I", len(payload) + 8) + t + payload
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
mp4 = os.path.join(ctx["outputDir"], "zero_frame.mp4")
ftyp = box(b"ftyp", b"isom\\x00\\x00\\x02\\x00isommp41")
hdlr = box(b"hdlr", b"\\x00"*8 + b"vide" + b"\\x00"*12)
stsd = box(b"stsd", b"\\x00"*8 + b"avc1" + b"\\x00"*8)
stsz = box(b"stsz", b"\\x00"*12)
stbl = box(b"stbl", stsd + stsz)
minf = box(b"minf", stbl)
mdia = box(b"mdia", hdlr + minf)
trak = box(b"trak", mdia)
moov = box(b"moov", trak)
open(mp4, "wb").write(ftyp + moov)
json.dump({"summary": "0-frame fMP4", "videoPath": mp4, "outputs": [{"kind": "video", "path": mp4}]}, open(ctx["resultPath"], "w"))
`;
    await client.callTool("create_flow_pack", { id: "l2-zero-frame-mp4", name: "Zero Frame MP4", runtime: "script", entry: "run.py", scriptCode: zeroFrameScript });
    const zfAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-zero-frame-mp4", fullText: true });
    await client.callTool("studio_manage_flow_packs", { action: "trust", workflowId: "l2-zero-frame-mp4", expectedSha: zfAudit.structuredContent.source.packSha256, reviewedFullText: true });
    const zfRun = await client.callTool("run_flow_pack", { workflowId: "l2-zero-frame-mp4", inputs: { prompt: "go" } });
    assert.equal(zfRun.isError, true, "6.3: 0-frame init-only fMP4 MUST be rejected!");

    // (2) Audio-only WebM (EBML + webm + Segment + Tracks with Audio TrackType=2 + Cluster, NO Video TrackType=1) -> REJECTED!
    const audioWebmScript = `#!/usr/bin/env python3
import argparse, json, os
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
webm = os.path.join(ctx["outputDir"], "audio_only.webm")
data = (
    b"\\x1a\\x45\\xdf\\xa3\\x9f\\x42\\x86\\x81\\x01\\x42\\x82\\x84webm"
    + b"\\x18\\x53\\x80\\x67\\x01\\x00\\x00\\x00\\x00\\x00\\x00\\x40"
    + b"\\x16\\x54\\xae\\x6b\\x8a\\xae\\x88\\xd7\\x81\\x01\\x83\\x81\\x02"
    + b"\\x1f\\x43\\xb6\\x75\\x84\\xe7\\x81\\x00"
    + b"\\x00" * 64
)
open(webm, "wb").write(data)
json.dump({"summary": "audio webm", "videoPath": webm, "outputs": [{"kind": "video", "path": webm}]}, open(ctx["resultPath"], "w"))
`;
    await client.callTool("create_flow_pack", { id: "l2-audio-webm", name: "Audio Only WebM", runtime: "script", entry: "run.py", scriptCode: audioWebmScript });
    const awAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-audio-webm", fullText: true });
    await client.callTool("studio_manage_flow_packs", { action: "trust", workflowId: "l2-audio-webm", expectedSha: awAudit.structuredContent.source.packSha256, reviewedFullText: true });
    const awRun = await client.callTool("run_flow_pack", { workflowId: "l2-audio-webm", inputs: { prompt: "go" } });
    assert.equal(awRun.isError, true, "6.3: Audio-only WebM MUST be rejected!");

    // (3) Real 135-box fragmented MP4 (generated with ffmpeg) -> ACCEPTED (proves >128 boxes works cleanly)!
    const ffmpegBin = getRuntimeHealth().ffmpegPath;
    if (ffmpegBin) {
      const fragMp4Script = `#!/usr/bin/env python3
import argparse, json, os, subprocess
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
mp4 = os.path.join(ctx["outputDir"], "frag135.mp4")
subprocess.run([${JSON.stringify(ffmpegBin)}, "-y", "-f", "lavfi", "-i", "color=c=blue:s=64x64:d=2.2", "-r", "30", "-g", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "frag_keyframe+empty_moov", mp4], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
json.dump({"summary": "135-box fMP4", "videoPath": mp4, "outputs": [{"kind": "video", "path": mp4}]}, open(ctx["resultPath"], "w"))
`;
      await client.callTool("create_flow_pack", { id: "l2-frag135-mp4", name: "Frag 135 MP4", runtime: "script", entry: "run.py", scriptCode: fragMp4Script });
      const f135Audit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-frag135-mp4", fullText: true });
      await client.callTool("studio_manage_flow_packs", { action: "trust", workflowId: "l2-frag135-mp4", expectedSha: f135Audit.structuredContent.source.packSha256, reviewedFullText: true });
      const f135Run = await client.callTool("run_flow_pack", { workflowId: "l2-frag135-mp4", inputs: { prompt: "go" } });
      assert.notEqual(f135Run.isError, true, `6.3: Real 135-box fragmented MP4 MUST be accepted! got: ${f135Run.content?.[0]?.text}`);

      // =========================================================================
      // B22. Round 8 Final GO Sign-Off Regressions (P0-1, P0-2, P0-3, P0-4, P1-1, P1-2)
      // =========================================================================

      // (1) P1-2: Corrupt-packet MP4 (valid container + real stsz sample count, corrupted bitstream inside mdat!) MUST be REJECTED by ffmpeg 1-frame decode!
      const corruptPktScript = `#!/usr/bin/env python3
import argparse, json, os, subprocess
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
mp4 = os.path.join(ctx["outputDir"], "corrupt_pkt.mp4")
subprocess.run([${JSON.stringify(ffmpegBin)}, "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64:d=0.3", "-r", "10", "-c:v", "libx264", "-pix_fmt", "yuv420p", mp4], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
raw = bytearray(open(mp4, "rb").read())
idx = raw.find(b"mdat")
assert idx > 4
sz = int.from_bytes(raw[idx-4:idx], "big")
for i in range(idx + 4, min(len(raw), idx - 4 + sz)):
    raw[i] = 0xAA
open(mp4, "wb").write(raw)
json.dump({"summary": "corrupt packet mp4", "videoPath": mp4, "outputs": [{"kind": "video", "path": mp4}]}, open(ctx["resultPath"], "w"))
`;
      await client.callTool("create_flow_pack", { id: "l2-corrupt-pkt-mp4", name: "Corrupt Pkt MP4", runtime: "script", entry: "run.py", scriptCode: corruptPktScript });
      const cpAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-corrupt-pkt-mp4", fullText: true });
      await client.callTool("studio_manage_flow_packs", { action: "trust", workflowId: "l2-corrupt-pkt-mp4", expectedSha: cpAudit.structuredContent.source.packSha256, reviewedFullText: true });
      const cpRun = await client.callTool("run_flow_pack", { workflowId: "l2-corrupt-pkt-mp4", inputs: { prompt: "go" } });
      assert.equal(cpRun.isError, true, "P1-2: MP4 with corrupted undecodable video packets MUST be rejected by 1-frame decode check!");
    }

    // (2) P0-1: Two independent MCP server processes saving the SAME project rev concurrently -> EXACTLY ONE succeeds!
    const concProj = (await client.callTool("studio_create_project", { mode: "svg", title: "Concurrent Rev Base" })).structuredContent.project;
    const concInit = await client.callTool("studio_save_project", {
      project: concProj,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">BASE</text></svg>`,
    });
    assert.equal(concInit.structuredContent.ok, true);
    const sharedRev = concInit.structuredContent.rev;
    const client2 = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
      HOME: fakeHome,
      GEMINI_API_KEY: "ENV_SECRET_KEY_DO_NOT_LEAK",
      NO_PROXY: "127.0.0.1,localhost",
    });
    try {
      await client2.init();
      const [saveA, saveB] = await Promise.all([
        client.callTool("studio_save_project", {
          project: { ...concProj, rev: sharedRev, title: "WIN_A" },
          svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">SVG_A</text></svg>`,
        }),
        client2.callTool("studio_save_project", {
          project: { ...concProj, rev: sharedRev, title: "WIN_B" },
          svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">SVG_B</text></svg>`,
        }),
      ]);
      const okA = saveA.structuredContent?.ok === true && !saveA.isError;
      const okB = saveB.structuredContent?.ok === true && !saveB.isError;
      assert.equal(
        Number(okA) + Number(okB),
        1,
        `P0-1: Two concurrent same-rev saves MUST allow EXACTLY ONE winner! got A=${JSON.stringify(saveA)} B=${JSON.stringify(saveB)}`
      );
      const loser = okA ? saveB : saveA;
      assert.ok(
        loser.structuredContent?.conflict === true || loser.isError === true,
        "P0-1: Losing concurrent save MUST report conflict or lock contention"
      );

      // P0-3: Two concurrent studio_save_config calls at the same expectedConfigRev -> EXACTLY ONE succeeds!
      const cfgFileConc = path.join(dataDir, "config.json");
      const prevCfgConc = fs.existsSync(cfgFileConc) ? fs.readFileSync(cfgFileConc, "utf8") : null;
      try {
        const initCfg = await client.callTool("studio_save_config", { apiKey: "INIT_CONC_KEY", model: "m0" });
        assert.notEqual(initCfg.isError, true);
        const cfgRev = initCfg.structuredContent.apiStatus.configRev;
        const [cfgA, cfgB] = await Promise.all([
          client.callTool("studio_save_config", { clearKey: true, expectedConfigRev: cfgRev }),
          client2.callTool("studio_save_config", { model: "m1", expectedConfigRev: cfgRev }),
        ]);
        const cfgOkA = !cfgA.isError;
        const cfgOkB = !cfgB.isError;
        assert.equal(
          Number(cfgOkA) + Number(cfgOkB),
          1,
          `P0-3: Concurrent config saves with same expectedConfigRev MUST allow EXACTLY ONE winner! A=${JSON.stringify(cfgA)} B=${JSON.stringify(cfgB)}`
        );
      } finally {
        if (prevCfgConc !== null) fs.writeFileSync(cfgFileConc, prevCfgConc, "utf8");
      }
    } finally {
      client2.close();
    }

    // (3) P0-2: Repeated <use href="#tile"/> unwrapping generates unique <image> IDs, edits 2nd image WITHOUT touching 1st, and raw duplicate id throws ambiguity error!
    const img1Png = makePaddedPng(0x51, 2048);
    const img2Png = makePaddedPng(0x52, 2048);
    const repUseSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><defs><g id="tile"><image id="photo" href="data:image/png;base64,${img1Png.toString("base64")}" width="40" height="40"/></g></defs><use href="#tile"/><use href="#tile" x="50"/></svg>`;
    const unwrappedRep = unwrapDefsUsesServer(repUseSvg);
    assert.ok(unwrappedRep.includes('id="photo"') && unwrappedRep.includes('id="photo__u2"'), `P0-2: Repeated <use> MUST generate unique IDs, got: ${unwrappedRep.slice(0, 400)}`);
    const repReplace = replaceSvgEmbeddedImage(unwrappedRep, {
      id: "photo__u2",
      imageIndex: 1,
      mimeType: "image/png",
      buffer: img2Png,
    });
    const checkFirst = extractSvgEmbeddedImage(repReplace.svgXml, { id: "photo" });
    const checkSecond = extractSvgEmbeddedImage(repReplace.svgXml, { id: "photo__u2" });
    assert.ok(checkFirst && checkFirst.buffer.equals(img1Png), "P0-2: First <use> image MUST stay untouched when editing 2nd image!");
    assert.ok(checkSecond && checkSecond.buffer.equals(img2Png), "P0-2: Second <use> image MUST be updated!");
    const rawDupImgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><image id="photo" href="data:image/png;base64,${img1Png.toString("base64")}" width="40" height="40"/><image id="photo" href="data:image/png;base64,${img1Png.toString("base64")}" x="50" width="40" height="40"/></svg>`;
    assert.throws(
      () => extractSvgEmbeddedImage(rawDupImgSvg, { id: "photo" }),
      /重复的 id="photo"/,
      "P0-2: Ambiguous duplicate raw image id MUST throw instead of silently targeting image 0"
    );
    assert.throws(
      () => replaceSvgEmbeddedImage(rawDupImgSvg, { id: "photo", mimeType: "image/png", buffer: img2Png }),
      /重复的 id="photo"/,
      "P0-2: replaceSvgEmbeddedImage on duplicate raw image id MUST throw!"
    );

    // (4) P0-3: Higher-priority .env EIO/EACCES fails closed even if lower-priority .env has another gateway; unconfirmed blank baseUrl:"" STILL enforces expectedBaseUrl and STILL pins inherited gateway!
    const cfgFileR8 = path.join(dataDir, "config.json");
    const savedCfgR8 = fs.existsSync(cfgFileR8) ? fs.readFileSync(cfgFileR8, "utf8") : null;
    const baoyuEnvR8 = path.join(fakeHome, ".baoyu-skills", ".env");
    const geminiDirR8 = path.join(fakeHome, ".gemini");
    const geminiEnvR8 = path.join(geminiDirR8, ".env");
    fs.mkdirSync(path.dirname(baoyuEnvR8), { recursive: true });
    fs.mkdirSync(geminiDirR8, { recursive: true });
    const prevBaoyuR8 = fs.existsSync(baoyuEnvR8) ? fs.readFileSync(baoyuEnvR8, "utf8") : null;
    const prevGeminiR8 = fs.existsSync(geminiEnvR8) ? fs.readFileSync(geminiEnvR8, "utf8") : null;
    try {
      if (fs.existsSync(cfgFileR8)) fs.unlinkSync(cfgFileR8);
      fs.writeFileSync(baoyuEnvR8, "GEMINI_API_KEY=KEY_A\nGEMINI_BASE_URL=https://gw-a.invalid/v1\n", "utf8");
      fs.writeFileSync(geminiEnvR8, "GEMINI_API_KEY=KEY_B\nGEMINI_BASE_URL=https://gw-b.invalid/v1\n", "utf8");
      fs.chmodSync(baoyuEnvR8, 0o000);
      const savedHomeR8 = process.env.HOME;
      const savedEnvBaseR8 = process.env.GEMINI_BASE_URL;
      delete process.env.GEMINI_BASE_URL;
      process.env.HOME = fakeHome;
      try {
        const multiEnvRes = resolveGeminiConfig(cfgFileR8);
        assert.equal(multiEnvRes.baseUrlInvalid, true, "P0-3: Unreadable higher-priority .env MUST fail closed even when lower-priority .env has Gateway B!");
        assert.equal(multiEnvRes.configReadError, true);
        assert.equal(multiEnvRes.baseUrl, "");
      } finally {
        process.env.HOME = savedHomeR8;
        if (savedEnvBaseR8 !== undefined) process.env.GEMINI_BASE_URL = savedEnvBaseR8;
        fs.chmodSync(baoyuEnvR8, 0o600);
      }

      // Unconfirmed blank baseUrl:"" MUST STILL enforce expectedBaseUrl AND STILL pin inherited gateway!
      const blankWrongExp = await client.callTool("studio_save_config", {
        apiKey: "KEY_WITH_BLANK_BASE",
        baseUrl: "",
        expectedBaseUrl: "https://some-other-gw.invalid",
      });
      assert.equal(blankWrongExp.isError, true, "P0-3: Unconfirmed blank baseUrl:'' MUST NOT bypass expectedBaseUrl check!");

      const blankPinRes = await client.callTool("studio_save_config", {
        apiKey: "KEY_WITH_BLANK_BASE",
        baseUrl: "",
        expectedBaseUrl: "https://gw-a.invalid/v1",
      });
      assert.notEqual(blankPinRes.isError, true, `P0-3: Expected blank baseUrl with matching expectedBaseUrl to pin gateway, got: ${blankPinRes.content?.[0]?.text}`);
      const pinnedCfgR8 = JSON.parse(fs.readFileSync(cfgFileR8, "utf8"));
      assert.equal(pinnedCfgR8.baseUrl, "https://gw-a.invalid/v1", "P0-3: Unconfirmed blank baseUrl:'' MUST still pin inherited .env gateway into config.json!");
    } finally {
      try {
        if (fs.existsSync(baoyuEnvR8)) fs.chmodSync(baoyuEnvR8, 0o600);
      } catch {}
      if (savedCfgR8 !== null) fs.writeFileSync(cfgFileR8, savedCfgR8, "utf8");
      else if (fs.existsSync(cfgFileR8)) fs.unlinkSync(cfgFileR8);
      if (prevBaoyuR8 !== null) fs.writeFileSync(baoyuEnvR8, prevBaoyuR8, "utf8");
      else if (fs.existsSync(baoyuEnvR8)) fs.unlinkSync(baoyuEnvR8);
      if (prevGeminiR8 !== null) fs.writeFileSync(geminiEnvR8, prevGeminiR8, "utf8");
      else if (fs.existsSync(geminiEnvR8)) fs.unlinkSync(geminiEnvR8);
    }

    // (5) P0-4: Unreadable / corrupt aged (>60s) lock file MUST NOT be reclaimed as dead PID (fail-closed PACK_LOCKED!); uninstall rollback preserves pack when state lock held!
    const badLockDir = path.join(tmpRoot, "bad-lock-r8");
    fs.mkdirSync(badLockDir, { recursive: true });
    const corruptLockPath = path.join(badLockDir, ".lock-corrupt-pack");
    const agedTime = new Date(Date.now() - 120_000);
    fs.writeFileSync(corruptLockPath, "{unparseable-lock", "utf8");
    fs.utimesSync(corruptLockPath, agedTime, agedTime);
    assert.throws(
      () => acquirePackLock(badLockDir, "corrupt-pack"),
      (err) => err?.code === "PACK_LOCKED",
      "P0-4: Corrupt aged lock MUST fail closed (PACK_LOCKED), never reclaimed as dead PID!"
    );
    const unreadableLockPath = path.join(badLockDir, ".lock-unreadable-pack");
    fs.writeFileSync(unreadableLockPath, JSON.stringify({ pid: process.pid, token: "live-tok", createdAt: Date.now() - 120_000 }), "utf8");
    fs.utimesSync(unreadableLockPath, agedTime, agedTime);
    fs.chmodSync(unreadableLockPath, 0o000);
    try {
      assert.throws(
        () => acquirePackLock(badLockDir, "unreadable-pack"),
        (err) => err?.code === "PACK_LOCKED",
        "P0-4: Unreadable (EACCES/EIO) aged lock MUST fail closed (PACK_LOCKED)!"
      );
    } finally {
      fs.chmodSync(unreadableLockPath, 0o600);
    }
    // Uninstall when workflows-state lock is held -> returns error AND restores user's workflow directory!
    const uninstPackRes = await client.callTool("create_flow_pack", {
      id: "r8-uninstall-safe",
      name: "Uninstall Safe",
      runtime: "declarative",
      steps: [{ id: "s1", action: "nb3.svg", args: { prompt: "test" } }],
    });
    assert.notEqual(uninstPackRes.isError, true);
    const uninstDir = uninstPackRes.structuredContent.created.dir;
    const holdStateLock = acquirePackLock(dataDir, "workflows-state");
    try {
      const failUninst = await client.callTool("studio_manage_flow_packs", {
        action: "uninstall",
        workflowId: "r8-uninstall-safe",
      });
      assert.equal(failUninst.isError, true, "P0-4: uninstall MUST fail when workflows-state lock is held");
      assert.ok(fs.existsSync(path.join(uninstDir, "flow.json")), "P0-4: Failed uninstall MUST atomically restore user's workflow directory!");
    } finally {
      holdStateLock();
    }

    // (6) P1-1: 67 small PNGs (each < 131KB base64, totaling > 8.5 MB) save cleanly AND dehydrate under 7.5 MB AND reopen cleanly; pure giant vector > 7.5 MB rejected!
    const manySmallProj = (await client.callTool("studio_create_project", { mode: "svg", title: "67 Small PNGs" })).structuredContent.project;
    const smallImgsXml = [];
    for (let k = 0; k < 67; k++) {
      const smallPng = makePaddedPng((0x20 + k) & 0xff, 94_000); // ~125.5 KB base64 (< 131_072 chars!)
      const b64 = smallPng.toString("base64");
      assert.ok(b64.length + 22 < 131_072, `Expected each small PNG data URI < 131_072 chars, got ${b64.length + 22}`);
      smallImgsXml.push(`<image id="sm_${k}" href="data:image/png;base64,${b64}" x="${(k % 10) * 60}" y="${Math.floor(k / 10) * 60}" width="50" height="50"/>`);
    }
    const svg67 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><text id="t">Title 2027</text>${smallImgsXml.join("")}</svg>`;
    assert.ok(Buffer.byteLength(svg67, "utf8") > 8_400_000, `Expected 67-PNG SVG > 8.4MB, got ${Buffer.byteLength(svg67, "utf8")}`);
    // Write directly to disk as if loaded/edited, then save via studio_save_project (using externalized wire or studio_load_local_svg!)
    const svg67Path = path.join(tmpRoot, "svg67_small.svg");
    fs.writeFileSync(svg67Path, svg67, "utf8");
    const load67 = await client.callTool("studio_load_local_svg", { svgPath: svg67Path, title: "67 Small Reopenable" });
    assert.notEqual(load67.isError, true, `P1-1: Loading 67-small-PNG 8.5MB SVG failed: ${load67.content?.[0]?.text}`);
    const load67Asset = await client.callTool("studio_load_asset", { path: load67.structuredContent.project.svgPath });
    assert.notEqual(load67Asset.isError, true, `P1-1: Reopening 67-small-PNG SVG MUST succeed! got: ${load67Asset.content?.[0]?.text}`);
    assert.ok(Buffer.byteLength(load67Asset.structuredContent.svgText, "utf8") < 100_000, "P1-1: Dehydrated 67-small-PNG SVG must easily fit under Stdio budget");

    // Pure giant >7.6MB vector SVG (zero images!) MUST be rejected on save so we never create an un-reopenable project!
    const hugeVectorSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><path d="M0 0 ${"L1 1 ".repeat(1_550_000)}"/></svg>`;
    const hugeVecPath = path.join(tmpRoot, "huge_vector.svg");
    fs.writeFileSync(hugeVecPath, hugeVectorSvg, "utf8");
    const loadHugeVec = await client.callTool("studio_load_local_svg", { svgPath: hugeVecPath, title: "Huge Vector" });
    assert.equal(loadHugeVec.isError, true, "P1-1: Un-dehydratable >7.5MB pure-vector SVG MUST be rejected instead of producing an un-reopenable project!");

    // (7) P1-3: Shared external SVG opened by Project A and Project B -> edit_svg({ projectId: A, svgPath }) edits ONLY A!
    const sharedExtPath = path.join(tmpRoot, "shared_ext_ab.svg");
    fs.writeFileSync(sharedExtPath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><text id="t">SHARED</text></svg>`, "utf8");
    const openA = (await client.callTool("open_studio", { svgPath: sharedExtPath, title: "Shared A" })).structuredContent.activeProject;
    const openB = (await client.callTool("open_studio", { svgPath: sharedExtPath, title: "Shared B" })).structuredContent.activeProject;
    const editOnlyA = await client.callTool("edit_svg", {
      projectId: openA.id,
      svgPath: sharedExtPath,
      operations: [{ op: "set_text", id: "t", text: "EDITED_A_ONLY" }],
    });
    assert.notEqual(editOnlyA.isError, true, `P1-3: edit_svg with explicit projectId A failed: ${editOnlyA.content?.[0]?.text}`);
    assert.equal(editOnlyA.structuredContent.projectId, openA.id, "P1-3: edit_svg with projectId A MUST edit A, NOT B!");
    assert.ok(fs.readFileSync(openA.svgPath, "utf8").includes("EDITED_A_ONLY"));
    assert.ok(!fs.readFileSync(openB.svgPath, "utf8").includes("EDITED_A_ONLY"), "P1-3: Project B MUST remain untouched!");
    // Calling edit_svg with ONLY shared svgPath when 2 projects link it MUST reject ambiguity!
    const editAmbigShared = await client.callTool("edit_svg", {
      svgPath: sharedExtPath,
      operations: [{ op: "set_text", id: "t", text: "AMBIG" }],
    });
    assert.equal(editAmbigShared.isError, true, "P1-3: Ambiguous shared external svgPath without projectId MUST fail loudly!");

    // =========================================================================
    // B23. Round 9 Final Clean-Sweep Regressions (P0-1 shared ext-SVG lock, P1-1 cache drift & 6MB cap, P1-2 WebM VP8/VP9, P1-4 forward <defs> & mixed ID)
    // =========================================================================

    // (1) P0-1: Two projects sharing ONE external SVG racing writeBack:true across 2 real server processes -> EXACTLY ONE succeeds, ZERO lost writes!
    const sharedConcExt = path.join(tmpRoot, "shared_ext_conc_r9.svg");
    fs.writeFileSync(sharedConcExt, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><text id="t">ORIGINAL</text></svg>`, "utf8");
    const extProjA = (await client.callTool("open_studio", { svgPath: sharedConcExt, title: "ExtConc A" })).structuredContent.activeProject;
    const extProjB = (await client.callTool("open_studio", { svgPath: sharedConcExt, title: "ExtConc B" })).structuredContent.activeProject;
    const clientR9 = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
      HOME: fakeHome,
      GEMINI_API_KEY: "ENV_SECRET_KEY_DO_NOT_LEAK",
      NO_PROXY: "127.0.0.1,localhost",
    });
    try {
      await clientR9.init();
      const [wbA, wbB] = await Promise.all([
        client.callTool("edit_svg", {
          projectId: extProjA.id,
          svgPath: sharedConcExt,
          expectedRev: extProjA.rev,
          writeBack: true,
          operations: [{ op: "add_text", text: "FROM_A", x: 10, y: 40 }],
        }),
        clientR9.callTool("edit_svg", {
          projectId: extProjB.id,
          svgPath: sharedConcExt,
          expectedRev: extProjB.rev,
          writeBack: true,
          operations: [{ op: "add_text", text: "FROM_B", x: 10, y: 80 }],
        }),
      ]);
      const wbOkA = !wbA.isError;
      const wbOkB = !wbB.isError;
      const extFinalText = fs.readFileSync(sharedConcExt, "utf8");
      if (wbOkA && wbOkB) {
        // If lock serialization caused B to start strictly after A committed, sequential rebase MUST preserve BOTH edits!
        assert.ok(
          extFinalText.includes("FROM_A") && extFinalText.includes("FROM_B"),
          `R9 P0-1: Sequential commits MUST preserve BOTH edits! got: ${extFinalText}`
        );
      } else {
        assert.equal(
          Number(wbOkA) + Number(wbOkB),
          1,
          `R9 P0-1: Concurrent cross-project writeBack MUST allow EXACTLY ONE winner! A=${JSON.stringify(wbA)} B=${JSON.stringify(wbB)}`
        );
        const winnerTag = wbOkA ? "FROM_A" : "FROM_B";
        const loserTag = wbOkA ? "FROM_B" : "FROM_A";
        assert.ok(extFinalText.includes(winnerTag) && !extFinalText.includes(loserTag), `R9 P0-1: External SVG must preserve winner (${winnerTag}) cleanly!`);
      }
    } finally {
      clientR9.close();
    }

    // (2) P1-1: Small PNG cache drift verification + 6 MiB single-image rejection + 67-PNG edit/save/reopen!
    const edit67 = await client.callTool("edit_svg", {
      projectId: load67.structuredContent.project.id,
      operations: [{ op: "set_text", id: "t", text: "Title 2028 Edited" }],
    });
    assert.notEqual(edit67.isError, true, `R9 P1-1: Editing 67-small-PNG project failed: ${edit67.content?.[0]?.text}`);
    const reopen67 = await client.callTool("studio_load_asset", { path: load67.structuredContent.project.svgPath });
    assert.notEqual(reopen67.isError, true);
    assert.ok(reopen67.structuredContent.svgText.includes("Title 2028 Edited"));

    // Tampered small-PNG cache file MUST NOT overwrite real inline PNG when saving!
    const driftProj = (await client.callTool("studio_create_project", { mode: "svg", title: "Small Cache Drift" })).structuredContent.project;
    const realSmallPng = makePaddedPng(0x61, 4096);
    const wrongSmallPng = makePaddedPng(0x62, 4096);
    const driftAssetDir = path.join(dataDir, "projects", driftProj.id, "svg_assets");
    fs.mkdirSync(driftAssetDir, { recursive: true });
    const driftedFile = path.join(driftAssetDir, "drifted_cache.png");
    fs.writeFileSync(driftedFile, wrongSmallPng);
    const driftSvgIn = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">Title 2027</text><image id="sm" href="data:image/png;base64,${realSmallPng.toString("base64")}" data-cf-asset-path="${driftedFile}" width="50" height="50"/></svg>`;
    const saveDrift = await client.callTool("studio_save_project", { project: driftProj, svgText: driftSvgIn });
    assert.notEqual(saveDrift.isError, true, `R9 P1-1: Save with drifted small cache failed: ${saveDrift.content?.[0]?.text}`);
    const savedDriftSvg = fs.readFileSync(saveDrift.structuredContent.svgPath, "utf8");
    const savedDriftAssetMatch = savedDriftSvg.match(/data-cf-asset-path="([^"]+)"/);
    assert.ok(savedDriftAssetMatch, "R9 P1-1: Saved small SVG should carry verified data-cf-asset-path");
    assert.notEqual(savedDriftAssetMatch[1], driftedFile, "R9 P1-1: Drifted cache path MUST be replaced with content-verified SHA path!");
    assert.ok(fs.readFileSync(savedDriftAssetMatch[1]).equals(realSmallPng), "R9 P1-1: Verified cached PNG MUST match exact original inline PNG bytes!");

    // Single >6 MiB PNG embedded in SVG MUST be rejected cleanly (cannot safely round-trip over 10 MiB Stdio ReadBuffer!)
    const over6MbPng = makePaddedPng(0x71, 6_500_000);
    const over6MbSvgPath = path.join(tmpRoot, "over_6mb_single.svg");
    fs.writeFileSync(
      over6MbSvgPath,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><image id="huge" href="data:image/png;base64,${over6MbPng.toString("base64")}" width="200" height="200"/></svg>`,
      "utf8"
    );
    const loadOver6Mb = await client.callTool("studio_load_local_svg", { svgPath: over6MbSvgPath, title: "Over 6MB Single" });
    assert.equal(loadOver6Mb.isError, true, "R9 P1-1: Single >6 MiB embedded PNG MUST be rejected to prevent 10 MiB Stdio ReadBuffer overflow!");

    // (3) P1-2: Real FFmpeg VP8, VP8+Opus, and VP9 WebM MUST be ACCEPTED!
    if (ffmpegBin) {
      const validWebmScript = `#!/usr/bin/env python3
import argparse, json, os, subprocess
p = argparse.ArgumentParser()
p.add_argument("--context", required=True)
ctx = json.load(open(p.parse_args().context, encoding="utf-8"))
vp8 = os.path.join(ctx["outputDir"], "ok_vp8.webm")
vp8a = os.path.join(ctx["outputDir"], "ok_vp8_opus.webm")
vp9 = os.path.join(ctx["outputDir"], "ok_vp9.webm")
ff = ${JSON.stringify(ffmpegBin)}
subprocess.run([ff, "-y", "-f", "lavfi", "-i", "color=c=green:s=64x64:d=0.4", "-c:v", "libvpx", vp8], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
subprocess.run([ff, "-y", "-f", "lavfi", "-i", "color=c=blue:s=64x64:d=0.4", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "0.4", "-c:v", "libvpx", "-c:a", "libopus", vp8a], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
subprocess.run([ff, "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64:d=0.4", "-c:v", "libvpx-vp9", vp9], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
json.dump({"summary": "valid webm trio", "videoPath": vp8a, "outputs": [{"kind": "video", "path": vp8}, {"kind": "video", "path": vp8a}, {"kind": "video", "path": vp9}]}, open(ctx["resultPath"], "w"))
`;
      await client.callTool("create_flow_pack", { id: "l2-valid-webm-r9", name: "Valid WebM R9", runtime: "script", entry: "run.py", scriptCode: validWebmScript });
      const wAudit = await client.callTool("studio_manage_flow_packs", { action: "inspect_source", workflowId: "l2-valid-webm-r9", fullText: true });
      await client.callTool("studio_manage_flow_packs", { action: "trust", workflowId: "l2-valid-webm-r9", expectedSha: wAudit.structuredContent.source.packSha256, reviewedFullText: true });
      const wRun = await client.callTool("run_flow_pack", { workflowId: "l2-valid-webm-r9", inputs: { prompt: "go" } });
      assert.notEqual(wRun.isError, true, `R9 P1-2: Valid VP8 / VP8+Opus / VP9 WebM MUST be accepted! got: ${wRun.content?.[0]?.text}`);
    }

    // (4) P1-4: Forward <defs> AFTER repeated <use> expands cleanly AND mixed duplicate id (<image id="x"> + <g id="x">) rejects ambiguity!
    const fwdDefsSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><use href="#tile"/><use href="#tile" x="50"/><defs><g id="tile"><image id="photo" href="data:image/png;base64,${img1Png.toString("base64")}" width="40" height="40"/></g></defs></svg>`;
    const unwrappedFwd = unwrapDefsUsesServer(fwdDefsSvg);
    assert.ok(
      unwrappedFwd.includes('id="photo"') && unwrappedFwd.includes('id="photo__u2"'),
      `R9 P1-4: Forward <defs> after repeated <use> MUST produce distinct photo + photo__u2! got: ${unwrappedFwd.slice(0, 400)}`
    );
    const mixedDupSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><image id="mix" href="data:image/png;base64,${img1Png.toString("base64")}" width="40" height="40"/><g id="mix"><rect width="10" height="10"/></g></svg>`;
    assert.throws(
      () => extractSvgEmbeddedImage(mixedDupSvg, { id: "mix" }),
      /重复的 id="mix"/,
      "R9 P1-4: Mixed duplicate id (<image id='mix'> + <g id='mix'>) MUST throw ambiguity error!"
    );
    assert.throws(
      () => replaceSvgEmbeddedImage(mixedDupSvg, { id: "mix", mimeType: "image/png", buffer: img2Png }),
      /重复的 id="mix"/,
      "R9 P1-4: replaceSvgEmbeddedImage on mixed duplicate id MUST throw ambiguity error!"
    );

    // =========================================================================
    // B24. Round 10 Final GO Seal Regressions (Managed SVG isolation, placeholder SHA check, 3-level nested <use>, WebM->MP4 transcode)
    // =========================================================================

    // (1) R10 P0: Reopening Project A's managed editable.svg in Project B MUST localize as independent copy (NEVER cross-link or writeBack into A!)
    const managedSrcSvg = path.join(tmpRoot, "managed_orig_r10.svg");
    fs.writeFileSync(managedSrcSvg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><text id="t">ORIG_A</text></svg>`, "utf8");
    const mProjA = (await client.callTool("open_studio", { svgPath: managedSrcSvg, title: "Managed A" })).structuredContent.activeProject;
    const mProjB = (await client.callTool("open_studio", { svgPath: mProjA.svgPath, title: "Managed B" })).structuredContent.activeProject;
    assert.equal(mProjB.sourceImagePath, mProjB.svgPath, "R10 P0: Reopening A's managed SVG MUST localize B to its own copy, NOT link A.svgPath!");
    assert.equal(mProjB.externalSvgSyncedSha, null, "R10 P0: Localized managed SVG copy MUST NOT bind external sync SHA to A");
    const editBOnly = await client.callTool("edit_svg", {
      projectId: mProjB.id,
      writeBack: true,
      operations: [{ op: "add_text", text: "FROM_B_INDEP", x: 10, y: 50 }],
    });
    assert.notEqual(editBOnly.isError, true);
    assert.ok(fs.readFileSync(mProjB.svgPath, "utf8").includes("FROM_B_INDEP"));
    assert.ok(!fs.readFileSync(mProjA.svgPath, "utf8").includes("FROM_B_INDEP"), "R10 P0: Editing B MUST NEVER touch A's managed editable.svg!");
    // Also verify legacy cross-project writeBack is blocked even if manually forced in project.json!
    const mProjBJsonPath = path.join(dataDir, "projects", mProjB.id, "project.json");
    const mProjBDisk = JSON.parse(fs.readFileSync(mProjBJsonPath, "utf8"));
    mProjBDisk.sourceImagePath = mProjA.svgPath;
    fs.writeFileSync(mProjBJsonPath, JSON.stringify(mProjBDisk, null, 2), "utf8");
    const blockedCrossWb = await client.callTool("edit_svg", {
      projectId: mProjB.id,
      svgPath: mProjA.svgPath,
      writeBack: true,
      operations: [{ op: "add_text", text: "ILLEGAL_CROSS_WB", x: 10, y: 70 }],
    });
    assert.equal(blockedCrossWb.isError, true, "R10 P0: Cross-project writeBack into another managed project's SVG MUST be rejected!");
    assert.match(blockedCrossWb.content?.[0]?.text || "", /禁止通过 writeBack/);

    // (2) R10 P1 #1: UI dehydrated placeholder save MUST reject drifted/tampered cache file via data-cf-asset-sha!
    const phProj = (await client.callTool("studio_create_project", { mode: "svg", title: "Placeholder SHA Check" })).structuredContent.project;
    const origPhPng = makePaddedPng(0x81, 140_000);
    const badPhPng = makePaddedPng(0x82, 140_000);
    const phInitSave = await client.callTool("studio_save_project", {
      project: phProj,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">V1</text><image id="pic" href="data:image/png;base64,${origPhPng.toString("base64")}" width="50" height="50"/></svg>`,
    });
    assert.notEqual(phInitSave.isError, true);
    const phDisk1 = fs.readFileSync(phInitSave.structuredContent.svgPath, "utf8");
    const phPathMatch = phDisk1.match(/data-cf-asset-path="([^"]+)"/);
    const phShaMatch = phDisk1.match(/data-cf-asset-sha="([0-9a-f]{64})"/);
    assert.ok(phPathMatch && phShaMatch, "R10 P1 #1: Saved SVG MUST bind both data-cf-asset-path AND 64-char data-cf-asset-sha!");
    // Corrupt/drift the cached file on disk!
    fs.writeFileSync(phPathMatch[1], badPhPng);
    const phDehydratedSave = await client.callTool("studio_save_project", {
      project: { ...phProj, rev: phInitSave.structuredContent.rev },
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">V2</text><image id="pic" href="${SVG_EXTERNAL_ASSET_PLACEHOLDER}" data-cf-externalized="1" data-cf-asset-path="${phPathMatch[1]}" data-cf-asset-sha="${phShaMatch[1]}" width="50" height="50"/></svg>`,
    });
    assert.equal(phDehydratedSave.isError, true, "R10 P1 #1: Dehydrated placeholder save MUST reject drifted cache file instead of silently substituting pixels!");
    assert.match(phDehydratedSave.content?.[0]?.text || "", /摘要不符|静默替换原图/);
    assert.ok(fs.readFileSync(phInitSave.structuredContent.svgPath, "utf8").includes(origPhPng.toString("base64").slice(0, 64)), "R10 P1 #1: Original SVG pixels MUST remain intact!");

    // (3) R10 P1 #2: 3-level nested <use> fixed-point expansion produces stable image order on 1st pass (right unnamed image stays index 1)!
    const leftPng = makePaddedPng(0x91, 2048);
    const rightPng = makePaddedPng(0x92, 2048);
    const editedRightPng = makePaddedPng(0x93, 2048);
    const nested3Svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><defs><g id="lvl3"><image href="data:image/png;base64,${leftPng.toString("base64")}" x="0" y="0" width="40" height="40"/></g><g id="lvl2"><use href="#lvl3"/></g><g id="lvl1"><use href="#lvl2"/></g></defs><use href="#lvl1"/><image href="data:image/png;base64,${rightPng.toString("base64")}" x="50" y="0" width="40" height="40"/></svg>`;
    const unw1 = unwrapDefsUsesServer(nested3Svg);
    const unw2 = unwrapDefsUsesServer(unw1);
    assert.ok(!unw1.includes("<use"), `R10 P1 #2: Fixed-point expansion MUST eliminate all 3 nested <use> levels in 1 pass! got: ${unw1.slice(0, 400)}`);
    assert.equal(unw1, unw2, "R10 P1 #2: Repeated unwrapDefsUsesServer MUST be idempotent!");
    const repRight = replaceSvgEmbeddedImage(unw1, { imageIndex: 1, mimeType: "image/png", buffer: editedRightPng });
    const leftAfter = extractSvgEmbeddedImage(repRight.svgXml, { imageIndex: 0 });
    const rightAfter = extractSvgEmbeddedImage(repRight.svgXml, { imageIndex: 1 });
    assert.ok(leftAfter && leftAfter.buffer.equals(leftPng), "R10 P1 #2: Left image (from 3-level nested <use>) MUST stay untouched!");
    assert.ok(rightAfter && rightAfter.buffer.equals(editedRightPng), "R10 P1 #2: Right unnamed image (index 1) MUST be the one edited!");

    // (4) R10 P1 #3: Exporting a WebM video via kind:"video_mp4" MUST transcode into a genuine MP4 (ftyp), NEVER copy WebM bytes under .mp4!
    if (ffmpegBin) {
      const webmProj = (await client.callTool("studio_create_project", { mode: "video", title: "WebM To MP4 Export" })).structuredContent.project;
      const webmProjDir = path.join(dataDir, "projects", webmProj.id);
      const srcWebmPath = path.join(webmProjDir, "clip_vp8_opus.webm");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "color=c=purple:s=64x64:d=0.4", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "0.4", "-c:v", "libvpx", "-c:a", "libopus", srcWebmPath],
        { stdio: "ignore" }
      );
      const webmJsonPath = path.join(webmProjDir, "project.json");
      const webmDiskProj = JSON.parse(fs.readFileSync(webmJsonPath, "utf8"));
      webmDiskProj.videoClips = [{ id: "v1", path: srcWebmPath, durationSec: 0.4, provider: "script" }];
      fs.writeFileSync(webmJsonPath, JSON.stringify(webmDiskProj, null, 2), "utf8");
      const mp4ExpDir = path.join(tmpRoot, "webm-to-mp4-exp");
      fs.mkdirSync(mp4ExpDir, { recursive: true });
      const mp4ExpRes = await client.callTool("export_project", {
        projectId: webmProj.id,
        kind: "video_mp4",
        targetDir: mp4ExpDir,
        filename: "real-converted",
      });
      assert.notEqual(mp4ExpRes.isError, true, `R10 P1 #3: WebM -> video_mp4 export failed: ${mp4ExpRes.content?.[0]?.text}`);
      const outMp4 = mp4ExpRes.structuredContent.paths[0];
      assert.ok(outMp4.endsWith(".mp4"));
      const outHdr = fs.readFileSync(outMp4).subarray(0, 16);
      assert.equal(outHdr.toString("ascii", 4, 8), "ftyp", `R10 P1 #3: Exported .mp4 MUST have genuine ISO BMFF ftyp header, NOT WebM! got hex=${outHdr.toString("hex")}`);
      const outCompat = inspectMp4Compatibility(outMp4, {
        ffmpegPath: ffmpegBin,
        ffprobePath: getRuntimeHealth().ffprobePath || null,
        requireDecode: true,
      });
      assert.equal(outCompat.ok, true, `R11 P1 #3: Transcoded MP4 MUST pass full container + codec + 1-frame decode validation! ${JSON.stringify(outCompat)}`);
    }
  } finally {
    client.close();
    mockServer.closeAllConnections?.();
    mockServer.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B25: Round 11 P1 regressions — tiny raster hydration SHA guard, repeated nested <defs> expansion & strict MP4 video export validation", async () => {
  const crypto = await import("node:crypto");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b25-"));
  const dataDir = path.join(tmpRoot, "data");
  const homeDir = path.join(tmpRoot, "home");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });

  const makePaddedPng = (seedByte, targetLen) => {
    const base = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
      "base64"
    );
    const pad = Buffer.alloc(Math.max(16, targetLen - base.length), seedByte);
    return Buffer.concat([base, pad]);
  };
  const tinyValidPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
  );
  assert.ok(`data:image/png;base64,${tinyValidPng.toString("base64")}`.length < 256, "Tiny PNG data URL must be < 256 chars");

  const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
    HOME: homeDir,
    NO_PROXY: "127.0.0.1,localhost",
  });

  try {
    await client.init();
    const rh = getRuntimeHealth();
    const ffmpegBin = rh.ffmpegPath;
    const ffprobeBin = rh.ffprobePath || null;

    // (1) R11 P1 #1: Tiny (<256 chars) replacement PNG MUST be rejected by BOTH studio_load_asset(expectedSha) AND inline studio_save_project!
    const p1Proj = (await client.callTool("studio_create_project", { mode: "svg", title: "Tiny Raster Drift Guard" })).structuredContent.project;
    const origBigPng = makePaddedPng(0x55, 145_000);
    const initSave = await client.callTool("studio_save_project", {
      project: p1Proj,
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">ORIG</text><image id="hero" href="data:image/png;base64,${origBigPng.toString("base64")}" width="80" height="80"/></svg>`,
    });
    assert.notEqual(initSave.isError, true);
    const diskSvg1 = fs.readFileSync(initSave.structuredContent.svgPath, "utf8");
    const pathM = diskSvg1.match(/data-cf-asset-path="([^"]+)"/);
    const shaM = diskSvg1.match(/data-cf-asset-sha="([0-9a-f]{64})"/);
    assert.ok(pathM && shaM, "B25 P1 #1: Initial SVG must bind asset path and SHA-256");

    // Replace cached PNG on disk with a valid tiny PNG (<256 chars data URL)
    fs.writeFileSync(pathM[1], tinyValidPng);
    const loadAssetMismatch = await client.callTool("studio_load_asset", {
      path: pathM[1],
      expectedSha: shaM[1],
    });
    assert.equal(loadAssetMismatch.isError, true, "B25 P1 #1: studio_load_asset MUST reject cached file whose SHA-256 differs from expectedSha!");

    // Even if a tiny (<256 chars) inline data URL arrives directly at studio_save_project carrying data-cf-asset-sha, persistRaster MUST reject!
    const inlineDriftSave = await client.callTool("studio_save_project", {
      project: { ...p1Proj, rev: initSave.structuredContent.rev },
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><text id="t">TITLE_ONLY</text><image id="hero" href="data:image/png;base64,${tinyValidPng.toString("base64")}" data-cf-asset-path="${pathM[1]}" data-cf-asset-sha="${shaM[1]}" width="80" height="80"/></svg>`,
    });
    assert.equal(inlineDriftSave.isError, true, "B25 P1 #1: Inline tiny raster carrying mismatched data-cf-asset-sha MUST be rejected!");
    assert.match(inlineDriftSave.content?.[0]?.text || "", /不一致|静默替换原图/);
    assert.equal(
      fs.readFileSync(initSave.structuredContent.svgPath, "utf8"),
      diskSvg1,
      "B25 P1 #1: Rejected save MUST leave editable.svg byte-identical!"
    );

    // P2 #4 bonus: studio_upload_image for SVG returns post-sanitization SHA-256 matching disk bytes
    const dirtySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script><rect width="10" height="10"/></svg>`;
    const upSvg = await client.callTool("studio_upload_image", {
      name: "clean-check.svg",
      dataUrl: `data:image/svg+xml;base64,${Buffer.from(dirtySvg, "utf8").toString("base64")}`,
      projectId: p1Proj.id,
    });
    assert.notEqual(upSvg.isError, true);
    const upDiskSha = crypto.createHash("sha256").update(fs.readFileSync(upSvg.structuredContent.path)).digest("hex");
    assert.equal(upSvg.structuredContent.sha256, upDiskSha, "B25 P2 #4: SVG upload sha256 must match sanitized persisted bytes!");

    // (2) R11 P1 #2: Repeated groups containing nested <defs> (grid -> row -> tile + unnamed right image)
    const leftPng = makePaddedPng(0x61, 2048);
    const rightPng = makePaddedPng(0x62, 2048);
    const editedRightPng = makePaddedPng(0x63, 2048);
    const gridNestedDefsSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">',
      "  <defs>",
      '    <g id="grid">',
      "      <defs>",
      '        <g id="row">',
      "          <defs>",
      `            <g id="tile"><image x="0" y="0" width="20" height="20" href="data:image/png;base64,${leftPng.toString("base64")}"/></g>`,
      "          </defs>",
      '          <use href="#tile" x="0"/>',
      '          <use href="#tile" x="20"/>',
      "        </g>",
      "      </defs>",
      '      <use href="#row" x="0"/>',
      '      <use href="#row" x="40"/>',
      "    </g>",
      "  </defs>",
      '  <use href="#grid" x="0"/>',
      `  <image x="100" y="0" width="20" height="20" href="data:image/png;base64,${rightPng.toString("base64")}"/>`,
      "</svg>",
    ].join("\n");

    const exp1 = unwrapDefsUsesServer(gridNestedDefsSvg);
    const exp2 = unwrapDefsUsesServer(exp1);
    assert.ok(!exp1.includes("<use"), `B25 P1 #2: Repeated nested <defs> MUST leave 0 <use> after 1st pass! got: ${exp1.slice(0, 500)}`);
    assert.equal(exp1, exp2, "B25 P1 #2: Repeated nested <defs> expansion MUST be strictly idempotent!");
    assert.equal(hasUnresolvedLiveDefsUse(exp1), false);
    const imgCountCheck = inspectSvgDocument(exp1).images;
    assert.equal(imgCountCheck.length, 5, `B25 P1 #2: Expected 4 left tiles + 1 right image = 5 images, got ${imgCountCheck.length}`);
    const repRight = replaceSvgEmbeddedImage(exp1, { imageIndex: 4, mimeType: "image/png", buffer: editedRightPng });
    for (let i = 0; i < 4; i++) {
      const lImg = extractSvgEmbeddedImage(repRight.svgXml, { imageIndex: i });
      assert.ok(lImg && lImg.buffer.equals(leftPng), `B25 P1 #2: Left tile #${i} MUST stay untouched!`);
    }
    const rImg = extractSvgEmbeddedImage(repRight.svgXml, { imageIndex: 4 });
    assert.ok(rImg && rImg.buffer.equals(editedRightPng), "B25 P1 #2: Unnamed right image (index 4) MUST receive the edit!");

    // Cyclic <use> positional targeting guard
    const cyclicSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><g id="ca"><use href="#cb"/></g><g id="cb"><use href="#ca"/></g></defs><use href="#ca"/><image href="data:image/png;base64,${rightPng.toString("base64")}" width="20" height="20"/></svg>`;
    assert.equal(hasUnresolvedLiveDefsUse(unwrapDefsUsesServer(cyclicSvg)), true, "B25 P1 #2: Cyclic <use> must be flagged unresolved");

    // P2 #2 bonus: unregistered managed SVG with writeBack:true rejected BEFORE creating an orphan project
    const orphanDir = path.join(dataDir, "projects", "cf_unregistered_managed_test");
    fs.mkdirSync(orphanDir, { recursive: true });
    const orphanSvgPath = path.join(orphanDir, "editable.svg");
    fs.writeFileSync(orphanSvgPath, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text>X</text></svg>', "utf8");
    const beforeProjCount = fs.readdirSync(path.join(dataDir, "projects")).length;
    const rejOrphanWb = await client.callTool("edit_svg", {
      svgPath: orphanSvgPath,
      writeBack: true,
      operations: [{ op: "add_text", text: "NOPE", x: 10, y: 20 }],
    });
    assert.equal(rejOrphanWb.isError, true, "B25 P2 #2: writeBack on unregistered managed SVG must be rejected");
    assert.equal(
      fs.readdirSync(path.join(dataDir, "projects")).length,
      beforeProjCount,
      "B25 P2 #2: Rejected unregistered managed SVG writeBack MUST NOT create an orphan project!"
    );

    // (3) R11 P1 #3: MP4 export MUST reject truncated ftypisom, audio-only Opus WebM, and NEVER copy QuickTime qt  ProRes unchanged!
    if (ffmpegBin) {
      const makeVidProj = async (title, vidPath) => {
        const vp = (await client.callTool("studio_create_project", { mode: "video", title })).structuredContent.project;
        const pjPath = path.join(dataDir, "projects", vp.id, "project.json");
        const diskP = JSON.parse(fs.readFileSync(pjPath, "utf8"));
        diskP.videoClips = [{ id: "v1", path: vidPath, durationSec: 0.4, provider: "veo" }];
        fs.writeFileSync(pjPath, JSON.stringify(diskP, null, 2), "utf8");
        return vp;
      };

      // (a) Truncated 16-byte ftypisom .mp4 -> MUST FAIL with 0 exported files!
      const truncPath = path.join(tmpRoot, "truncated_ftyp.mp4");
      const truncBuf = Buffer.alloc(16);
      truncBuf.writeUInt32BE(16, 0);
      truncBuf.write("ftypisom", 4, "ascii");
      fs.writeFileSync(truncPath, truncBuf);
      const truncProj = await makeVidProj("Truncated MP4", truncPath);
      const truncExpDir = path.join(tmpRoot, "exp-trunc");
      fs.mkdirSync(truncExpDir, { recursive: true });
      const truncRes = await client.callTool("export_project", {
        projectId: truncProj.id,
        kind: "video_mp4",
        targetDir: truncExpDir,
        filename: "should-fail-trunc",
      });
      assert.equal(truncRes.isError, true, "B25 P1 #3a: Truncated 16-byte ftypisom MUST fail export_project(video_mp4)!");
      assert.equal(fs.readdirSync(truncExpDir).length, 0, "B25 P1 #3a: Failed export must leave targetDir clean!");

      // (b) Audio-only Opus WebM -> MUST FAIL (never produce AAC-only MP4 with 0 video frames!)
      const audioWebmPath = path.join(tmpRoot, "audio_only_opus.webm");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono", "-t", "0.4", "-c:a", "libopus", audioWebmPath],
        { stdio: "ignore" }
      );
      const audioProj = await makeVidProj("Audio-Only WebM", audioWebmPath);
      const audioExpDir = path.join(tmpRoot, "exp-audio-webm");
      fs.mkdirSync(audioExpDir, { recursive: true });
      const audioRes = await client.callTool("export_project", {
        projectId: audioProj.id,
        kind: "video_mp4",
        targetDir: audioExpDir,
        filename: "should-fail-audio",
      });
      assert.equal(audioRes.isError, true, "B25 P1 #3b: Audio-only Opus WebM MUST fail export_project(video_mp4)!");
      assert.equal(fs.readdirSync(audioExpDir).length, 0, "B25 P1 #3b: Failed audio-only export must leave targetDir clean!");

      // (c) QuickTime ProRes (qt  brand) misnamed .mp4 -> MUST NOT copy unchanged; MUST transcode to genuine H.264 MP4!
      const qtProresPath = path.join(tmpRoot, "misnamed_prores_qt.mp4");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "color=c=orange:s=64x64:d=0.4", "-c:v", "prores_ks", "-f", "mov", qtProresPath],
        { stdio: "ignore" }
      );
      const qtRawHdr = fs.readFileSync(qtProresPath).subarray(0, 16);
      assert.equal(qtRawHdr.toString("ascii", 8, 12), "qt  ", "Fixture must have qt   major brand");
      assert.equal(
        inspectMp4Compatibility(qtProresPath, { ffmpegPath: ffmpegBin, ffprobePath: ffprobeBin, requireDecode: true }).ok,
        false,
        "B25 P1 #3c: QuickTime ProRes (qt  ) MUST fail direct MP4 copy compatibility!"
      );
      const qtProj = await makeVidProj("Misnamed QuickTime ProRes", qtProresPath);
      const qtExpDir = path.join(tmpRoot, "exp-qt-prores");
      fs.mkdirSync(qtExpDir, { recursive: true });
      const qtRes = await client.callTool("export_project", {
        projectId: qtProj.id,
        kind: "video_mp4",
        targetDir: qtExpDir,
        filename: "prores-transcoded",
      });
      assert.notEqual(qtRes.isError, true, `B25 P1 #3c: Valid QuickTime ProRes should transcode to H.264 MP4: ${qtRes.content?.[0]?.text}`);
      const outQtMp4 = qtRes.structuredContent.paths[0];
      const outQtHdr = fs.readFileSync(outQtMp4).subarray(0, 16);
      assert.notEqual(outQtHdr.toString("ascii", 8, 12), "qt  ", "B25 P1 #3c: Exported MP4 MUST NOT keep QuickTime qt   brand!");
      const outQtCompat = inspectMp4Compatibility(outQtMp4, { ffmpegPath: ffmpegBin, ffprobePath: ffprobeBin, requireDecode: true });
      assert.equal(outQtCompat.ok, true, `B25 P1 #3c: Transcoded MP4 must pass strict MP4 + 1-frame decode validation: ${JSON.stringify(outQtCompat)}`);
      assert.equal(outQtCompat.videoCodec, "h264", "B25 P1 #3c: Transcoded MP4 video codec must be h264!");
    }
  } finally {
    client.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B26: Round 12 P1 regressions — 3-contender expired reclaim recovery, namespace-prefixed <s:defs> targeting & fail-closed undecodable MP4", async () => {
  const crypto = await import("node:crypto");
  const { Worker } = await import("node:worker_threads");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b26-"));
  const dataDir = path.join(tmpRoot, "data");
  const homeDir = path.join(tmpRoot, "home");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });

  const pyBin = getRuntimeHealth().pythonPath || "python3";
  const makeSolidPng = (r, g, b) => {
    const out = path.join(tmpRoot, `b26_solid_${r}_${g}_${b}.png`);
    execFileSync(
      pyBin,
      ["-c", "import sys; from PIL import Image; Image.new('RGB',(16,16),(int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]))).save(sys.argv[4],'PNG')", String(r), String(g), String(b), out],
      { stdio: "ignore" }
    );
    return fs.readFileSync(out);
  };
  const editedBluePng = makeSolidPng(245, 158, 11);

  let mockModelCalls = 0;
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      mockModelCalls++;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: editedBluePng.toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        })
      );
    });
  });
  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const mockPort = mockServer.address().port;

  fs.writeFileSync(
    path.join(dataDir, "config.json"),
    JSON.stringify({ apiKey: "TEST_KEY", baseUrl: `http://127.0.0.1:${mockPort}` }, null, 2),
    { mode: 0o600 }
  );

  const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
    HOME: homeDir,
    NO_PROXY: "127.0.0.1,localhost",
  });

  try {
    await client.init();
    const rh = getRuntimeHealth();
    const ffmpegBin = rh.ffmpegPath;
    const ffprobeBin = rh.ffprobePath || null;

    // (1) R12 P1 #1: 3-contender barrier-synchronized recovery against an expired dead primary lock + expired dead reclaim mutex!
    // MUST NEVER lose an acknowledged workflow pin or commit two distinct mutations at the same stateRev!
    const wfRaceDir = path.join(tmpRoot, "wf-3way-race");
    fs.mkdirSync(wfRaceDir, { recursive: true });
    const workflowsModUrl = new URL("../src/engines/workflows.mjs", import.meta.url).href;
    for (let trial = 0; trial < 4; trial++) {
      const trialDir = path.join(wfRaceDir, `t${trial}`);
      fs.mkdirSync(trialDir, { recursive: true });
      const deadTok = `dead-primary-${trial}`;
      const deadHash = crypto.createHash("sha256").update(deadTok).digest("hex").slice(0, 16);
      const oldTime = new Date(Date.now() - 180_000);
      const primaryLock = path.join(trialDir, ".lock-workflows-state");
      const expiredReclaim = path.join(trialDir, `.lock-workflows-state.reclaim.${deadHash}`);
      fs.writeFileSync(primaryLock, JSON.stringify({ pid: 999991, token: deadTok, createdAt: oldTime.getTime() }), "utf8");
      fs.utimesSync(primaryLock, oldTime, oldTime);
      fs.writeFileSync(
        expiredReclaim,
        JSON.stringify({ pid: 999992, token: `dead-reclaim-${trial}`, targetToken: deadTok, at: oldTime.toISOString() }),
        "utf8"
      );
      fs.utimesSync(expiredReclaim, oldTime, oldTime);

      const barrier = new Int32Array(new SharedArrayBuffer(4));
      const workerCode = `
        import { parentPort, workerData } from "node:worker_threads";
        import { mutateWorkflowState } from ${JSON.stringify(workflowsModUrl)};
        const barrier = new Int32Array(workerData.sab);
        Atomics.add(barrier, 0, 1);
        while (Atomics.load(barrier, 0) < 3) {}
        try {
          const saved = mutateWorkflowState(workerData.dir, (s) => {
            if (!s.pinnedIds.includes(workerData.pin)) s.pinnedIds.push(workerData.pin);
          });
          parentPort.postMessage({ ok: true, pin: workerData.pin, stateRev: saved.stateRev });
        } catch (err) {
          parentPort.postMessage({ ok: false, pin: workerData.pin, code: err?.code || "ERR", msg: String(err?.message || err) });
        }
      `;
      const results = await Promise.all(
        ["pin-A", "pin-B", "pin-C"].map(
          (pin) =>
            new Promise((resolve, reject) => {
              const w = new Worker(workerCode, {
                eval: true,
                workerData: { sab: barrier.buffer, dir: trialDir, pin },
              });
              w.once("message", resolve);
              w.once("error", reject);
            })
        )
      );
      const winners = results.filter((r) => r.ok);
      assert.ok(winners.length >= 1, `B26 P1 #1 trial ${trial}: at least 1 contender must succeed recovering expired locks! ${JSON.stringify(results)}`);
      const revs = winners.map((w) => w.stateRev);
      assert.equal(new Set(revs).size, revs.length, `B26 P1 #1 trial ${trial}: two winners MUST NEVER commit the same stateRev! ${JSON.stringify(results)}`);
      const finalState = loadWorkflowState(trialDir, { strict: true });
      for (const w of winners) {
        assert.ok(
          finalState.pinnedIds.includes(w.pin),
          `B26 P1 #1 trial ${trial}: acknowledged pin ${w.pin} was LOST! winners=${JSON.stringify(winners)} final=${JSON.stringify(finalState)}`
        );
      }
    }

    // Also verify 3 concurrent project commits on an expired primary lock + expired reclaim mutex NEVER lose an acknowledged edit or reuse a rev!
    const proj3 = (await client.callTool("studio_create_project", { mode: "extract", title: "3-Way Project Lock" })).structuredContent.project;
    const p3Dir = path.join(dataDir, "projects", proj3.id);
    const p3JsonPath = path.join(p3Dir, "project.json");
    const p3Disk = JSON.parse(fs.readFileSync(p3JsonPath, "utf8"));
    p3Disk.rev = 5;
    p3Disk.layers = [{ id: "layer_0", name: "L0", path: path.join(p3Dir, "l0.png"), x: 0, y: 0, scale: 1, visible: true }];
    fs.writeFileSync(p3JsonPath, JSON.stringify(p3Disk, null, 2), "utf8");
    const pDeadTok = "proj-dead-tok-1";
    const pDeadHash = crypto.createHash("sha256").update(pDeadTok).digest("hex").slice(0, 16);
    const pOld = new Date(Date.now() - 180_000);
    const pLockPath = path.join(dataDir, "projects", `.lock-proj-${proj3.id}`);
    const pReclaimPath = path.join(dataDir, "projects", `.lock-proj-${proj3.id}.reclaim.${pDeadHash}`);
    fs.writeFileSync(pLockPath, JSON.stringify({ pid: 999993, token: pDeadTok, createdAt: pOld.getTime() }), "utf8");
    fs.utimesSync(pLockPath, pOld, pOld);
    fs.writeFileSync(
      pReclaimPath,
      JSON.stringify({ pid: 999994, token: "proj-dead-reclaim-1", targetToken: pDeadTok, at: pOld.toISOString() }),
      "utf8"
    );
    fs.utimesSync(pReclaimPath, pOld, pOld);

    const c2 = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], { HOME: homeDir, NO_PROXY: "127.0.0.1,localhost" });
    const c3 = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], { HOME: homeDir, NO_PROXY: "127.0.0.1,localhost" });
    try {
      await Promise.all([c2.init(), c3.init()]);
      const [u1, u2, u3] = await Promise.all([
        client.callTool("update_layers", { projectId: proj3.id, patches: [{ layerId: "layer_0", x: 80 }] }),
        c2.callTool("update_layers", { projectId: proj3.id, patches: [{ layerId: "layer_0", y: 60 }] }),
        c3.callTool("update_layers", { projectId: proj3.id, patches: [{ layerId: "layer_0", scale: 1.5 }] }),
      ]);
      const pWinners = [
        { tag: "x", res: u1, check: (l) => l.x === 80 },
        { tag: "y", res: u2, check: (l) => l.y === 60 },
        { tag: "scale", res: u3, check: (l) => l.scale === 1.5 },
      ].filter((w) => !w.res.isError);
      assert.ok(pWinners.length >= 1, "B26 P1 #1: at least one concurrent update_layers must succeed after stale reclaim");
      const pRevs = pWinners.map((w) => w.res.structuredContent.project.rev);
      assert.equal(new Set(pRevs).size, pRevs.length, `B26 P1 #1: concurrent project commits MUST NEVER share a rev! revs=${JSON.stringify(pRevs)}`);
      const finalP3 = JSON.parse(fs.readFileSync(p3JsonPath, "utf8"));
      for (const w of pWinners) {
        assert.ok(
          w.check(finalP3.layers[0]),
          `B26 P1 #1: acknowledged layer update (${w.tag}) was LOST! final=${JSON.stringify(finalP3.layers[0])}`
        );
      }
    } finally {
      c2.close();
      c3.close();
    }

    // (2) R12 P1 #2: Namespace-prefixed <s:svg xmlns:s="http://www.w3.org/2000/svg"> with <s:defs>/<s:use>/<s:image> + expectedImageSha guard (genuine distinct RGB PNGs)!
    const redTilePng = makeSolidPng(232, 50, 50);
    const blueTargetPng = makeSolidPng(37, 99, 235);
    const redSha = crypto.createHash("sha256").update(redTilePng).digest("hex");
    const blueSha = crypto.createHash("sha256").update(blueTargetPng).digest("hex");
    const nsSvgPath = path.join(tmpRoot, "prefixed_defs.svg");
    const nsSvgXml = [
      '<s:svg xmlns:s="http://www.w3.org/2000/svg" viewBox="0 0 200 100">',
      '  <s:defs><s:g id="tile"><s:image x="0" y="0" width="20" height="20" href="data:image/png;base64,' + redTilePng.toString("base64") + '"/></s:g></s:defs>',
      '  <s:use href="#tile"/>',
      '  <s:image x="100" y="0" width="20" height="20" href="data:image/png;base64,' + blueTargetPng.toString("base64") + '"/>',
      "</s:svg>",
    ].join("\n");
    fs.writeFileSync(nsSvgPath, nsSvgXml, "utf8");

    const nsUnw1 = unwrapDefsUsesServer(nsSvgXml);
    const nsUnw2 = unwrapDefsUsesServer(nsUnw1);
    assert.ok(!/<(?:[a-z0-9_-]+:)?use\b/i.test(nsUnw1), `B26 P1 #2: <s:use> MUST expand completely! got: ${nsUnw1.slice(0, 400)}`);
    assert.equal(nsUnw1, nsUnw2, "B26 P1 #2: Namespace-prefixed unwrap MUST be strictly idempotent!");
    const nsImg0 = extractSvgEmbeddedImage(nsUnw1, { imageIndex: 0 });
    const nsImg1 = extractSvgEmbeddedImage(nsUnw1, { imageIndex: 1 });
    assert.ok(nsImg0 && nsImg0.buffer.equals(redTilePng), "B26 P1 #2: index 0 must be RED tile");
    assert.ok(nsImg1 && nsImg1.buffer.equals(blueTargetPng), "B26 P1 #2: index 1 must be BLUE target");

    // Fresh import -> mismatching expectedImageSha MUST reject BEFORE calling the AI model!
    const nsOpen = await client.callTool("studio_load_local_svg", { svgPath: nsSvgPath, title: "NS Prefixed SVG" });
    assert.notEqual(nsOpen.isError, true, `NS SVG open failed: ${nsOpen.content?.[0]?.text}`);
    const nsProj = nsOpen.structuredContent.project;
    mockModelCalls = 0;
    const wrongShaEdit = await client.callTool("studio_edit_svg_image", {
      projectId: nsProj.id,
      imageIndex: 1,
      expectedImageSha: redSha,
      operation: "prompt_edit",
      prompt: "should never reach model",
      expectedRev: nsProj.rev,
    });
    assert.equal(wrongShaEdit.isError, true, "B26 P1 #2: Mismatched expectedImageSha MUST reject!");
    assert.equal(mockModelCalls, 0, "B26 P1 #2: Mismatched expectedImageSha MUST abort BEFORE model execution!");

    // Matching expectedImageSha -> edits ONLY BLUE (index 1), leaving RED (index 0) untouched!
    const rightShaEdit = await client.callTool("studio_edit_svg_image", {
      projectId: nsProj.id,
      imageIndex: 1,
      expectedImageSha: blueSha,
      operation: "prompt_edit",
      prompt: "make blue warmer",
      expectedRev: nsProj.rev,
    });
    assert.notEqual(rightShaEdit.isError, true, `B26 P1 #2: Valid NS SVG image edit failed: ${rightShaEdit.content?.[0]?.text}`);
    assert.equal(mockModelCalls, 1);
    const nsDiskAfter = fs.readFileSync(nsProj.svgPath, "utf8");
    const after0 = extractSvgEmbeddedImage(nsDiskAfter, { imageIndex: 0 });
    const after1 = extractSvgEmbeddedImage(nsDiskAfter, { imageIndex: 1 });
    assert.ok(after0 && after0.buffer.equals(redTilePng), "B26 P1 #2: RED tile (index 0) MUST remain byte-identical!");
    assert.ok(after1 && after1.buffer.equals(editedBluePng), "B26 P1 #2: BLUE image (index 1) MUST be replaced!");

    // P2 bonus: noncanonical uppercase DATA:IMAGE/PNG + digest-only data-cf-asset-sha MUST still verify & reject mismatch!
    const tinyPngB64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const nonCanonSave = await client.callTool("studio_save_project", {
      project: { ...nsProj, rev: rightShaEdit.structuredContent.project.rev },
      svgText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="DATA:IMAGE/PNG;base64,${tinyPngB64}" data-cf-asset-sha="${blueSha}" width="20" height="20"/></svg>`,
    });
    assert.equal(nonCanonSave.isError, true, "B26 P2: Uppercase DATA:IMAGE + digest-only data-cf-asset-sha mismatch MUST be rejected!");

    // (3) R12 P1 #3: Structurally intact but undecodable H.264 MP4 MUST fail WITH FFmpeg, WITHOUT FFmpeg, AND with ffprobe-only!
    if (ffmpegBin) {
      const goodMp4 = path.join(tmpRoot, "good_h264.mp4");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "color=c=blue:s=64x64:d=0.4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", goodMp4],
        { stdio: "ignore" }
      );
      const damagedMp4 = path.join(tmpRoot, "damaged_mdat_h264.mp4");
      const rawGood = Buffer.from(fs.readFileSync(goodMp4));
      const mdatIdx = rawGood.indexOf(Buffer.from("mdat", "ascii"));
      assert.ok(mdatIdx >= 4, "Fixture must contain mdat box");
      const mdatSize = rawGood.readUInt32BE(mdatIdx - 4);
      const mdatPayloadStart = mdatIdx + 4;
      const mdatPayloadEnd = Math.min(rawGood.length, mdatIdx - 4 + mdatSize);
      rawGood.fill(0xff, mdatPayloadStart, mdatPayloadEnd);
      fs.writeFileSync(damagedMp4, rawGood);

      // Confirm fixture is structurally intact ISO BMFF yet undecodable!
      assert.equal(inspectIsoBmffStructure(damagedMp4).ok, true, "Damaged fixture should retain intact ISO BMFF structure");
      assert.equal(
        inspectMp4Compatibility(damagedMp4, { ffmpegPath: ffmpegBin, ffprobePath: ffprobeBin, requireDecode: true }).ok,
        false,
        "B26 P1 #3: Damaged MP4 MUST fail with FFmpeg!"
      );
      assert.equal(
        inspectMp4Compatibility(damagedMp4, { ffmpegPath: null, ffprobePath: null, requireDecode: true }).ok,
        false,
        "B26 P1 #3: Damaged MP4 MUST fail closed when FFmpeg is unavailable!"
      );
      assert.equal(
        inspectMp4Compatibility(damagedMp4, { ffmpegPath: null, ffprobePath: ffprobeBin, requireDecode: true }).ok,
        false,
        "B26 P1 #3: Damaged MP4 MUST fail closed with ffprobe-only!"
      );
      assert.equal(
        verifyGatewayVideoFile(damagedMp4, { ffmpegPath: null, ffprobePath: ffprobeBin }).ok,
        false,
        "B26 P1 #3: Gateway verification MUST fail closed without FFmpeg (even with ffprobe)!"
      );
      assert.equal(
        verifyGatewayVideoFile(damagedMp4, { ffmpegPath: ffmpegBin, ffprobePath: ffprobeBin }).ok,
        false,
        "B26 P1 #3: Gateway verification MUST reject undecodable H.264 payload!"
      );

      // End-to-end export_project(video_mp4) on damaged MP4 MUST fail and leave targetDir clean!
      const dmgProj = (await client.callTool("studio_create_project", { mode: "video", title: "Damaged MP4" })).structuredContent.project;
      const dmgJson = path.join(dataDir, "projects", dmgProj.id, "project.json");
      const dmgDisk = JSON.parse(fs.readFileSync(dmgJson, "utf8"));
      dmgDisk.videoClips = [{ id: "v1", path: damagedMp4, durationSec: 0.4, provider: "veo" }];
      fs.writeFileSync(dmgJson, JSON.stringify(dmgDisk, null, 2), "utf8");
      const dmgExpDir = path.join(tmpRoot, "exp-damaged-mp4");
      fs.mkdirSync(dmgExpDir, { recursive: true });
      const dmgExpRes = await client.callTool("export_project", {
        projectId: dmgProj.id,
        kind: "video_mp4",
        targetDir: dmgExpDir,
        filename: "should-reject-damaged",
      });
      assert.equal(dmgExpRes.isError, true, "B26 P1 #3: export_project(video_mp4) MUST reject structurally valid undecodable MP4!");
      assert.equal(fs.readdirSync(dmgExpDir).length, 0, "B26 P1 #3: Rejected damaged MP4 export must leave targetDir clean!");

      // P2 bonus: .mov preview hydration in studio_load_asset
      const movPath = path.join(dataDir, "projects", dmgProj.id, "preview_clip.mov");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "color=c=orange:s=64x64:d=0.2", "-c:v", "prores_ks", "-f", "mov", movPath],
        { stdio: "ignore" }
      );
      const movLoad = await client.callTool("studio_load_asset", { path: movPath });
      assert.notEqual(movLoad.isError, true, `B26 P2: .mov asset load should succeed: ${movLoad.content?.[0]?.text}`);
      assert.equal(movLoad.structuredContent.mime, "video/quicktime", "B26 P2: .mov mime must be video/quicktime");
    }
  } finally {
    client.close();
    mockServer.closeAllConnections?.();
    mockServer.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B27: Round 13 crash-boundary revision-claim recovery (empty & populated .cf-rev/.wf-rev), active/committed guards & distinct-RGB <s:svg> upload", async () => {
  const crypto = await import("node:crypto");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b27-"));
  const dataDir = path.join(tmpRoot, "data");
  const homeDir = path.join(tmpRoot, "home");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });

  // Helper generating genuinely distinct solid RGB PNG buffers (distinct pixels, not padded copies)
  const pyBin = getRuntimeHealth().pythonPath || "python3";
  const makeColoredPngBuf = (r, g, b) => {
    const out = path.join(tmpRoot, `solid_${r}_${g}_${b}.png`);
    execFileSync(
      pyBin,
      ["-c", "import sys; from PIL import Image; Image.new('RGB',(16,16),(int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]))).save(sys.argv[4],'PNG')", String(r), String(g), String(b), out],
      { stdio: "ignore" }
    );
    return fs.readFileSync(out);
  };

  const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
    HOME: homeDir,
    NO_PROXY: "127.0.0.1,localhost",
  });

  try {
    await client.init();
    const oldTime = new Date(Date.now() - 180_000);

    // (1) Project abandoned .cf-rev-6 recovery: BOTH empty 0-byte AND populated dead-PID markers -> 3 consecutive saves advance rev 5 -> 6 -> 7 -> 8!
    for (const variant of ["empty", "populated"]) {
      const proj = (await client.callTool("studio_create_project", { mode: "extract", title: `Crash ${variant}` })).structuredContent.project;
      const pDir = path.join(dataDir, "projects", proj.id);
      const pJson = path.join(pDir, "project.json");
      const diskP = JSON.parse(fs.readFileSync(pJson, "utf8"));
      diskP.rev = 5;
      diskP.layers = [{ id: "layer_0", name: "L0", path: path.join(pDir, "l0.png"), x: 0, y: 0, scale: 1, visible: true }];
      fs.writeFileSync(pJson, JSON.stringify(diskP, null, 2), "utf8");

      const primaryLock = path.join(dataDir, "projects", `.lock-proj-${proj.id}`);
      const claim6 = path.join(pDir, ".cf-rev-6");
      fs.writeFileSync(primaryLock, JSON.stringify({ pid: 999981, token: `dead-proj-${variant}`, createdAt: oldTime.getTime() }), "utf8");
      fs.utimesSync(primaryLock, oldTime, oldTime);
      if (variant === "empty") {
        fs.writeFileSync(claim6, "", "utf8");
      } else {
        fs.writeFileSync(claim6, JSON.stringify({ rev: 6, pid: 999981, token: `dead-proj-${variant}`, createdAt: oldTime.getTime() }), "utf8");
      }
      fs.utimesSync(claim6, oldTime, oldTime);

      for (let step = 1; step <= 3; step++) {
        const res = await client.callTool("update_layers", {
          projectId: proj.id,
          patches: [{ layerId: "layer_0", x: step * 10 }],
        });
        assert.notEqual(res.isError, true, `B27 (${variant}) save #${step} MUST recover abandoned .cf-rev-6! ${res.content?.[0]?.text}`);
        assert.equal(res.structuredContent.project.rev, 5 + step, `B27 (${variant}) save #${step} must advance rev to ${5 + step}`);
      }
      const finalDisk = JSON.parse(fs.readFileSync(pJson, "utf8"));
      assert.equal(finalDisk.rev, 8);
      assert.equal(finalDisk.layers[0].x, 30);
    }

    // (2) Workflow state abandoned .wf-rev-6 recovery: BOTH empty 0-byte AND populated dead-PID markers -> 3 consecutive mutations advance stateRev 5 -> 6 -> 7 -> 8!
    for (const variant of ["empty", "populated"]) {
      const wfDir = path.join(tmpRoot, `wf-crash-${variant}`);
      fs.mkdirSync(wfDir, { recursive: true });
      fs.writeFileSync(
        path.join(wfDir, "workflows-state.json"),
        JSON.stringify({ pinnedIds: ["naked-eye-3d"], trustedScripts: {}, stateRev: 5 }, null, 2),
        "utf8"
      );
      const wfLock = path.join(wfDir, ".lock-workflows-state");
      const wfClaim6 = path.join(wfDir, ".wf-rev-6");
      fs.writeFileSync(wfLock, JSON.stringify({ pid: 999982, token: `dead-wf-${variant}`, createdAt: oldTime.getTime() }), "utf8");
      fs.utimesSync(wfLock, oldTime, oldTime);
      if (variant === "empty") {
        fs.writeFileSync(wfClaim6, "", "utf8");
      } else {
        fs.writeFileSync(wfClaim6, JSON.stringify({ rev: 6, pid: 999982, token: `dead-wf-${variant}`, createdAt: oldTime.getTime() }), "utf8");
      }
      fs.utimesSync(wfClaim6, oldTime, oldTime);

      for (let step = 1; step <= 3; step++) {
        const saved = mutateWorkflowState(wfDir, (s) => {
          s.pinnedIds.push(`rec-${variant}-${step}`);
        });
        assert.equal(saved.stateRev, 5 + step, `B27 workflow (${variant}) step #${step} must advance stateRev to ${5 + step}`);
      }
      const finalWf = loadWorkflowState(wfDir, { strict: true });
      assert.equal(finalWf.stateRev, 8);
      assert.ok(finalWf.pinnedIds.includes(`rec-${variant}-3`));
    }

    // (3) Safety controls: active live-PID claim, fresh unaged 0-byte claim, already-committed rev, and lost primary lock MUST all be REJECTED!
    const guardDir = path.join(tmpRoot, "claim-guards");
    fs.mkdirSync(guardDir, { recursive: true });

    // (3a) Live PID claim (even aged 180s!) MUST NOT be reclaimed
    const liveClaimPath = path.join(guardDir, ".cf-rev-6");
    fs.writeFileSync(liveClaimPath, JSON.stringify({ rev: 6, pid: process.pid, token: "active-other" }), "utf8");
    fs.utimesSync(liveClaimPath, oldTime, oldTime);
    assert.throws(
      () =>
        claimRevisionMarker({
          dir: guardDir,
          prefix: ".cf-rev-",
          nextRev: 6,
          lockToken: "my-tok",
          isLockHeld: () => true,
          getPersistedRev: () => 5,
          conflictCode: "REV_CONFLICT",
        }),
      (err) => err?.code === "REV_CONFLICT",
      "B27 (3a): Live PID revision claim MUST NOT be reclaimed!"
    );

    // (3b) Fresh unaged (<60s) 0-byte claim MUST NOT be reclaimed
    fs.writeFileSync(liveClaimPath, "", "utf8");
    assert.throws(
      () =>
        claimRevisionMarker({
          dir: guardDir,
          prefix: ".cf-rev-",
          nextRev: 6,
          lockToken: "my-tok",
          isLockHeld: () => true,
          getPersistedRev: () => 5,
          conflictCode: "REV_CONFLICT",
        }),
      (err) => err?.code === "REV_CONFLICT",
      "B27 (3b): Fresh unaged 0-byte claim MUST NOT be reclaimed!"
    );

    // (3c) Already-committed revision (persistedRev >= nextRev) MUST NOT be reclaimed even with dead PID + aged 180s
    fs.writeFileSync(liveClaimPath, JSON.stringify({ rev: 6, pid: 999983, token: "committed-dead" }), "utf8");
    fs.utimesSync(liveClaimPath, oldTime, oldTime);
    assert.throws(
      () =>
        claimRevisionMarker({
          dir: guardDir,
          prefix: ".cf-rev-",
          nextRev: 6,
          lockToken: "my-tok",
          isLockHeld: () => true,
          getPersistedRev: () => 6,
          conflictCode: "REV_CONFLICT",
        }),
      (err) => err?.code === "REV_CONFLICT",
      "B27 (3c): Already-committed revision claim MUST NOT be reclaimed!"
    );

    // (3d) Lost primary lock (isLockHeld() === false) MUST reject with PACK_LOCKED
    assert.throws(
      () =>
        claimRevisionMarker({
          dir: guardDir,
          prefix: ".cf-rev-",
          nextRev: 6,
          lockToken: "my-tok",
          isLockHeld: () => false,
          getPersistedRev: () => 5,
          conflictCode: "REV_CONFLICT",
        }),
      (err) => err?.code === "PACK_LOCKED",
      "B27 (3d): Lost primary lock MUST reject reclaim with PACK_LOCKED!"
    );

    // (4) P2 bonus: genuinely distinct solid-RED & solid-BLUE PNGs inside namespace-prefixed <s:svg> upload cleanly via studio_upload_image!
    const trueRedPng = makeColoredPngBuf(232, 50, 50);
    const trueBluePng = makeColoredPngBuf(37, 99, 235);
    assert.notEqual(
      crypto.createHash("sha256").update(trueRedPng).digest("hex"),
      crypto.createHash("sha256").update(trueBluePng).digest("hex")
    );
    const prefixedSvgDoc =
      `<s:svg xmlns:s="http://www.w3.org/2000/svg" viewBox="0 0 200 100">` +
      `<s:defs><s:g id="tile"><s:image x="0" y="0" width="20" height="20" href="data:image/png;base64,${trueRedPng.toString("base64")}"/></s:g></s:defs>` +
      `<s:use href="#tile"/><s:image x="100" y="0" width="20" height="20" href="data:image/png;base64,${trueBluePng.toString("base64")}"/></s:svg>`;
    const upPrefixed = await client.callTool("studio_upload_image", {
      name: "prefixed.svg",
      dataUrl: `data:image/svg+xml;base64,${Buffer.from(prefixedSvgDoc, "utf8").toString("base64")}`,
    });
    assert.notEqual(upPrefixed.isError, true, `B27 P2: <s:svg> upload should succeed: ${upPrefixed.content?.[0]?.text}`);
    assert.equal(upPrefixed.structuredContent.mime, "image/svg+xml");
  } finally {
    client.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B28: Round 15 fail-closed hardlink storage enforcement (UNSUPPORTED_STORAGE), reclaim error propagation, PACK_LOCKED normalization & mid-request FFmpeg preflight", async () => {
  const crypto = await import("node:crypto");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b28-"));
  const oldTime = new Date(Date.now() - 180_000);
  const origLinkSync = fs.linkSync;

  try {
    // (1) R15 Fail-Closed Hardlink Storage: ALL 5 unsupported hardlink codes MUST reject with UNSUPPORTED_STORAGE
    // BEFORE creating any 0-byte lock or mutating persisted state!
    for (const errCode of ["ENOTSUP", "ENOSYS", "EOPNOTSUPP", "EXDEV", "EPERM"]) {
      fs.linkSync = () => {
        const e = new Error(`Simulated ${errCode}`);
        e.code = errCode;
        throw e;
      };
      const noLinkDir = path.join(tmpRoot, `nolink-${errCode}`);
      fs.mkdirSync(noLinkDir, { recursive: true });
      const origStateJson = JSON.stringify({ pinnedIds: ["naked-eye-3d"], trustedScripts: {}, stateRev: 5 }, null, 2);
      fs.writeFileSync(path.join(noLinkDir, "workflows-state.json"), origStateJson, "utf8");

      assert.throws(
        () => acquirePackLock(noLinkDir, "fresh-lock"),
        (err) => err?.code === "UNSUPPORTED_STORAGE",
        `B28 (${errCode}): acquirePackLock MUST fail closed with UNSUPPORTED_STORAGE!`
      );
      assert.equal(
        fs.existsSync(path.join(noLinkDir, ".lock-fresh-lock")),
        false,
        `B28 (${errCode}): Failed acquirePackLock MUST NOT leave a 0-byte lock file behind!`
      );

      assert.throws(
        () => mutateWorkflowState(noLinkDir, (s) => s.pinnedIds.push("should-not-commit")),
        (err) => err?.code === "UNSUPPORTED_STORAGE",
        `B28 (${errCode}): mutateWorkflowState MUST fail closed with UNSUPPORTED_STORAGE!`
      );
      assert.equal(
        fs.readFileSync(path.join(noLinkDir, "workflows-state.json"), "utf8"),
        origStateJson,
        `B28 (${errCode}): Failed mutateWorkflowState MUST leave persisted state byte-identical!`
      );

      assert.throws(
        () =>
          claimRevisionMarker({
            dir: noLinkDir,
            prefix: ".cf-rev-",
            nextRev: 6,
            lockToken: "tok",
            isLockHeld: () => true,
            getPersistedRev: () => 5,
            conflictCode: "REV_CONFLICT",
          }),
        (err) => err?.code === "UNSUPPORTED_STORAGE",
        `B28 (${errCode}): claimRevisionMarker MUST fail closed with UNSUPPORTED_STORAGE!`
      );
      assert.equal(
        fs.existsSync(path.join(noLinkDir, ".cf-rev-6")),
        false,
        `B28 (${errCode}): Failed claimRevisionMarker MUST NOT leave a 0-byte marker behind!`
      );
    }

    // (2) Reclaim error propagation: UNSUPPORTED_STORAGE & EACCES during dead-lock reclamation MUST propagate (NEVER masked as PACK_LOCKED)!
    const reclaimErrDir = path.join(tmpRoot, "reclaim-err-dir");
    fs.mkdirSync(reclaimErrDir, { recursive: true });
    const deadLockPath = path.join(reclaimErrDir, ".lock-reclaim-err");
    fs.writeFileSync(deadLockPath, JSON.stringify({ pid: 999971, token: "dead-reclaim-err", createdAt: oldTime.getTime() }), "utf8");
    fs.utimesSync(deadLockPath, oldTime, oldTime);

    for (const [simCode, expectedCode] of [
      ["ENOTSUP", "UNSUPPORTED_STORAGE"],
      ["EACCES", "EACCES"],
    ]) {
      let calls = 0;
      fs.linkSync = (src, dst) => {
        calls++;
        // 1st linkSync hits EEXIST on existing dead primary lock; 2nd linkSync is reclaim slot publication!
        if (calls === 1) return origLinkSync(src, dst);
        const e = new Error(`Simulated ${simCode} on reclaim`);
        e.code = simCode;
        throw e;
      };
      assert.throws(
        () => acquirePackLock(reclaimErrDir, "reclaim-err"),
        (err) => err?.code === expectedCode,
        `B28 P2: ${simCode} during reclaim publication MUST propagate as ${expectedCode}, not PACK_LOCKED!`
      );
    }

    // Restore hardlink support: normal APFS/ext4 storage recovers dead lock & advances 5 -> 6 -> 7 -> 8 cleanly!
    fs.linkSync = origLinkSync;
    const okWfDir = path.join(tmpRoot, "wf-hardlink-ok");
    fs.mkdirSync(okWfDir, { recursive: true });
    fs.writeFileSync(
      path.join(okWfDir, "workflows-state.json"),
      JSON.stringify({ pinnedIds: ["naked-eye-3d"], trustedScripts: {}, stateRev: 5 }, null, 2),
      "utf8"
    );
    const deadWfTok = "hardlink-dead-wf";
    const deadWfHash = crypto.createHash("sha256").update(deadWfTok).digest("hex").slice(0, 16);
    const wfPrimary = path.join(okWfDir, ".lock-workflows-state");
    const wfExpiredReclaim = path.join(okWfDir, `.lock-workflows-state.reclaim.${deadWfHash}`);
    const wfClaim6 = path.join(okWfDir, ".wf-rev-6");
    fs.writeFileSync(wfPrimary, JSON.stringify({ pid: 999972, token: deadWfTok, createdAt: oldTime.getTime() }), "utf8");
    fs.utimesSync(wfPrimary, oldTime, oldTime);
    fs.writeFileSync(wfExpiredReclaim, JSON.stringify({ pid: 999973, token: "dead-rec-ok", targetToken: deadWfTok, at: oldTime.toISOString() }), "utf8");
    fs.utimesSync(wfExpiredReclaim, oldTime, oldTime);
    fs.writeFileSync(wfClaim6, "", "utf8");
    fs.utimesSync(wfClaim6, oldTime, oldTime);
    for (let step = 1; step <= 3; step++) {
      const saved = mutateWorkflowState(okWfDir, (s) => s.pinnedIds.push(`ok-pin-${step}`));
      assert.equal(saved.stateRev, 5 + step);
    }

    // (3) Losing primary lock between 1st and 2nd check inside claimRevisionMarker MUST throw PACK_LOCKED (not REV_CONFLICT)!
    const secondLossDir = path.join(tmpRoot, "second-loss");
    fs.mkdirSync(secondLossDir, { recursive: true });
    const abClaim6 = path.join(secondLossDir, ".cf-rev-6");
    fs.writeFileSync(abClaim6, JSON.stringify({ rev: 6, pid: 999974, token: "dead-2nd" }), "utf8");
    fs.utimesSync(abClaim6, oldTime, oldTime);
    let lockCheckCalls = 0;
    assert.throws(
      () =>
        claimRevisionMarker({
          dir: secondLossDir,
          prefix: ".cf-rev-",
          nextRev: 6,
          lockToken: "live-tok",
          isLockHeld: () => ++lockCheckCalls === 1,
          getPersistedRev: () => 5,
          conflictCode: "REV_CONFLICT",
        }),
      (err) => err?.code === "PACK_LOCKED",
      "B28 P2: Losing primary lock on 2nd verification must return PACK_LOCKED!"
    );

    // (4) P2: generateStudioVideo (auto / kinetic / veo) MUST abort with MISSING_FFMPEG and 0 remote calls
    // BOTH when FFmpeg is absent upfront AND when FFmpeg disappears mid-request between initial check and auto->veo!
    let remoteCalls = 0;
    const mockApi = http.createServer((req, res) => {
      remoteCalls++;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({}));
    });
    await new Promise((resolve) => mockApi.listen(0, "127.0.0.1", resolve));
    const apiPort = mockApi.address().port;
    const cfgPath = path.join(tmpRoot, "video-preflight-config.json");
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({ apiKey: "TEST_KEY", baseUrl: `http://127.0.0.1:${apiPort}`, veoModel: "veo-custom-live" }),
      "utf8"
    );
    try {
      const videoModUrl = new URL("../src/engines/video.mjs", import.meta.url).href;
      const script = `
        import fs from "node:fs";
        const origAccess = fs.accessSync;
        const origExists = fs.existsSync;
        let mode = "missing";
        let firstFfmpegConfirmed = false;
        let midDropped = false;
        let droppedAccessCalls = 0;
        const isFfmpeg = (p) => /^(ffmpeg|ffmpeg.exe)$/i.test(String(p).split(String.fromCharCode(92)).join("/").split("/").pop());
        fs.accessSync = (p, m) => {
          if (isFfmpeg(p)) {
            if (mode === "missing") {
              const e = new Error("ENOENT"); e.code = "ENOENT"; throw e;
            }
            if (mode === "mid-drop" && midDropped) {
              droppedAccessCalls++;
              const e = new Error("ENOENT"); e.code = "ENOENT"; throw e;
            }
          }
          return origAccess(p, m);
        };
        fs.existsSync = (p) => {
          if (isFfmpeg(p) && mode === "mid-drop") {
            if (midDropped) return false;
            const ok = origExists(p);
            if (ok && !firstFfmpegConfirmed) {
              // 1st assertFreshFfmpegAvailable() at generateStudioVideo() entry just SUCCEEDED;
              // now simulate FFmpeg disappearing before runVeoVideo() executes its own preflight!
              firstFfmpegConfirmed = true;
              midDropped = true;
            }
            return ok;
          }
          return origExists(p);
        };
        const { generateStudioVideo } = await import(${JSON.stringify(videoModUrl)});
        for (const prov of ["auto", "kinetic", "veo"]) {
          let code = null;
          try {
            await generateStudioVideo(${JSON.stringify(cfgPath)}, {
              provider: prov,
              prompt: "cinematic ocean sunrise",
              outPath: ${JSON.stringify(path.join(tmpRoot, "out.mp4"))},
              workDir: ${JSON.stringify(tmpRoot)},
            });
          } catch (err) {
            code = err?.code || null;
          }
          if (code !== "MISSING_FFMPEG") {
            console.error("UNEXPECTED_CODE", prov, code);
            process.exit(1);
          }
        }
        // Now simulate FFmpeg present on 1st check (generateStudioVideo entry), then removed BEFORE runVeoVideo inside auto!
        mode = "mid-drop";
        let midCode = null;
        let midMsg = "";
        try {
          await generateStudioVideo(${JSON.stringify(cfgPath)}, {
            provider: "auto",
            prompt: "cinematic ocean sunrise",
            outPath: ${JSON.stringify(path.join(tmpRoot, "out-mid.mp4"))},
            workDir: ${JSON.stringify(tmpRoot)},
          });
        } catch (err) {
          midCode = err?.code || null;
          midMsg = err?.message || "";
        }
        if (
          midCode !== "MISSING_FFMPEG" ||
          !firstFfmpegConfirmed ||
          droppedAccessCalls < 1 ||
          !midMsg.includes("Veo 网关视频验收需要本地 FFmpeg 实帧解码")
        ) {
          console.error("UNEXPECTED_MID_RESULT", { midCode, firstFfmpegConfirmed, droppedAccessCalls, midMsg });
          process.exit(1);
        }
        console.log("ALL_VIDEO_PREFLIGHT_BLOCKED");
      `;
      // B28 tests disappearance before any decoding. Supply a controlled executable
      // so this does not depend on Homebrew, ~/.local/bin, or the host's PATH.
      const probe = path.join(tmpRoot, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
      fs.writeFileSync(probe, "fixture", {mode:0o700});
      const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
        encoding: "utf8",
        env: { ...process.env, PATH: tmpRoot, CRAFT_FLOW_FFMPEG: probe },
      });
      assert.match(out, /ALL_VIDEO_PREFLIGHT_BLOCKED/);
      assert.equal(remoteCalls, 0, "B28 P2: Missing or mid-removed FFmpeg MUST abort BEFORE any NB3 keyframe or Veo HTTP call!");
    } finally {
      mockApi.closeAllConnections?.();
      mockApi.close();
    }
  } finally {
    fs.linkSync = origLinkSync;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B29 (R16): Pre-mutation hardlink preflight (0 calls, 0 orphans), CRAFT_FLOW_DATA_DIR & exact boundary size label", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b29-r16-"));
  const origLinkSync = fs.linkSync;
  const unsupportedCodes = ["ENOTSUP", "ENOSYS", "EOPNOTSUPP", "EXDEV", "EPERM"];

  let mockCalls = 0;
  const mockGemini = http.createServer((req, res) => {
    mockCalls++;
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "mock" }] } }] }));
  });
  await new Promise((resolve) => mockGemini.listen(0, "127.0.0.1", resolve));
  const mockPort = mockGemini.address().port;

  try {
    // (1) Unit check: assertHardlinkCapableStorage fails closed on ALL 5 codes + missing linkSync, leaving 0 probe artifacts
    const probeDir = path.join(tmpRoot, "probe-unit");
    fs.mkdirSync(probeDir, { recursive: true });
    for (const code of unsupportedCodes) {
      fs.linkSync = () => {
        const e = new Error(`Simulated ${code}`);
        e.code = code;
        throw e;
      };
      assert.throws(
        () => assertHardlinkCapableStorage(probeDir),
        (err) => err?.code === "UNSUPPORTED_STORAGE",
        `assertHardlinkCapableStorage must throw UNSUPPORTED_STORAGE on ${code}`
      );
      assert.deepEqual(
        fs.readdirSync(probeDir),
        [],
        `assertHardlinkCapableStorage must leave 0 probe files after ${code}`
      );
    }
    fs.linkSync = undefined;
    assert.throws(
      () => assertHardlinkCapableStorage(probeDir),
      (err) => err?.code === "UNSUPPORTED_STORAGE",
      "assertHardlinkCapableStorage must throw UNSUPPORTED_STORAGE when fs.linkSync is missing"
    );
    assert.deepEqual(fs.readdirSync(probeDir), []);
    fs.linkSync = origLinkSync;

    // (2) Full E2E MCP server check under simulated non-hardlink storage across ALL 5 codes
    const dataDir = path.join(tmpRoot, "mcp-data");
    const homeDir = path.join(tmpRoot, "fake-home");
    const projId = "proj_r16_seed";
    const projDir = path.join(dataDir, "projects", projId);
    fs.mkdirSync(projDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });

    const samplePng = path.join(tmpRoot, "sample_input.png");
    makeSamplePng(samplePng, "solid");
    const seededBg = path.join(projDir, "bg.png");
    fs.copyFileSync(samplePng, seededBg);
    const seededProject = {
      id: projId,
      title: "Seeded Rev-5 Project",
      mode: "extract",
      rev: 5,
      createdAt: "2026-12-14T00:00:00.000Z",
      updatedAt: "2026-12-14T00:00:00.000Z",
      sourceImagePath: seededBg,
      canvasWidth: 320,
      canvasHeight: 320,
      canvasBg: "#0d0e12",
      layers: [
        {
          id: "layer_bg",
          name: "Background",
          path: seededBg,
          width: 320,
          height: 320,
          isBackground: true,
          visible: true,
          locked: true,
          zIndex: 0,
        },
      ],
      selectedLayerId: "layer_bg",
      explodeMode: false,
      explodeDepth: 54,
      svgPath: null,
      svgPreviewPath: null,
      svgPrompt: "",
      svgAspectRatio: "16:9",
      polishedPath: null,
      latestPreviewPath: null,
      latestExports: [],
      promptNote: "",
    };
    const projectJsonPath = path.join(projDir, "project.json");
    const indexJsonPath = path.join(dataDir, "index.json");
    const ingredientsJsonPath = path.join(dataDir, "ingredients.json");
    const configJsonPath = path.join(dataDir, "config.json");
    fs.writeFileSync(projectJsonPath, JSON.stringify(seededProject, null, 2) + "\n", "utf8");
    fs.writeFileSync(
      indexJsonPath,
      JSON.stringify({ activeProjectId: projId, projectIds: [projId], recentDirs: [] }, null, 2) + "\n",
      "utf8"
    );
    fs.writeFileSync(
      ingredientsJsonPath,
      JSON.stringify([{ id: "ing_1", name: "ExistingRef", role: "character", path: samplePng, active: true }], null, 2) + "\n",
      "utf8"
    );
    fs.writeFileSync(
      configJsonPath,
      JSON.stringify({ apiKey: "TEST_R16_KEY", baseUrl: `http://127.0.0.1:${mockPort}` }, null, 2) + "\n",
      "utf8"
    );

    const origProjectBytes = fs.readFileSync(projectJsonPath, "utf8");
    const origIngredientsBytes = fs.readFileSync(ingredientsJsonPath, "utf8");
    const origDataEntries = fs.readdirSync(dataDir).sort();
    const origProjectsEntries = fs.readdirSync(path.join(dataDir, "projects")).sort();
    const origProjDirEntries = fs.readdirSync(projDir).sort();

    const preloadPath = path.join(tmpRoot, "patch-hardlink.cjs");
    fs.writeFileSync(
      preloadPath,
      `
const fs = require("node:fs");
const code = process.env.CF_SIM_LINK_ERR || "ENOTSUP";
fs.linkSync = function patchedLinkSync() {
  const err = new Error("Simulated non-hardlink storage: " + code);
  err.code = code;
  throw err;
};
`,
      "utf8"
    );

    for (const simCode of unsupportedCodes) {
      const client = new McpStdioClient(
        SERVER_BUNDLE,
        [`--data-dir=${dataDir}`],
        {
          HOME: homeDir,
          NO_PROXY: "127.0.0.1,localhost",
          CF_SIM_LINK_ERR: simCode,
        },
        ["--require", preloadPath]
      );
      try {
        await client.init();

        const mutatingCalls =
          simCode === "ENOTSUP"
            ? [
                ["extract_layers", { prompt: "layered diorama" }],
                ["studio_run_extract", { imagePath: samplePng, prompt: "layered diorama" }],
                ["generate_layered_svg", { prompt: "poster svg" }],
                ["studio_run_svg", { imagePath: samplePng, prompt: "poster svg" }],
                ["manage_ingredients", { action: "add", imagePath: samplePng, name: "BlockedIng" }],
                ["open_studio", { imagePath: samplePng }],
                ["studio_save_project", { project: { ...seededProject, title: "Should Never Commit" } }],
              ]
            : [
                ["extract_layers", { prompt: "layered diorama" }],
                ["studio_save_project", { project: { ...seededProject, title: `Blocked ${simCode}` } }],
              ];

        for (const [toolName, toolArgs] of mutatingCalls) {
          const res = await client.request("tools/call", { name: toolName, arguments: toolArgs });
          assert.equal(res.isError, true, `B29 (${simCode}): ${toolName} must fail closed on non-hardlink storage`);
          assert.equal(
            res.structuredContent?.errorCode,
            "UNSUPPORTED_STORAGE",
            `B29 (${simCode}): ${toolName} must surface structuredContent.errorCode=UNSUPPORTED_STORAGE`
          );
          assert.match(
            res.content?.[0]?.text || "",
            /\[UNSUPPORTED_STORAGE\]/,
            `B29 (${simCode}): ${toolName} error text must include [UNSUPPORTED_STORAGE]`
          );
        }

        // Read-only tools MUST continue working even on non-hardlink storage!
        if (simCode === "ENOTSUP") {
          for (const [roTool, roArgs] of [
            ["get_studio_state", {}],
            ["list_workflows", {}],
            ["studio_bootstrap", {}],
            ["manage_ingredients", { action: "list" }],
            ["manage_flow_packs", { action: "browse_plaza" }],
            ["open_studio", {}],
          ]) {
            const roRes = await client.request("tools/call", { name: roTool, arguments: roArgs });
            assert.notEqual(
              roRes.isError,
              true,
              `B29: read-only tool ${roTool} must still succeed on non-hardlink storage (got: ${roRes.content?.[0]?.text})`
            );
          }
        }
      } finally {
        client.close();
      }
    }

    assert.equal(mockCalls, 0, "B29: ZERO remote Gemini/API requests allowed when storage fails hardlink preflight!");
    assert.equal(
      fs.readFileSync(projectJsonPath, "utf8"),
      origProjectBytes,
      "B29: existing rev-5 project.json must remain byte-identical (never vanished or partially overwritten)!"
    );
    assert.equal(
      fs.readFileSync(ingredientsJsonPath, "utf8"),
      origIngredientsBytes,
      "B29: existing ingredients.json must remain byte-identical!"
    );
    assert.deepEqual(fs.readdirSync(dataDir).sort(), origDataEntries, "B29: 0 orphan files/probes in dataDir!");
    assert.deepEqual(
      fs.readdirSync(path.join(dataDir, "projects")).sort(),
      origProjectsEntries,
      "B29: 0 orphan project directories created before preflight abort!"
    );
    assert.deepEqual(fs.readdirSync(projDir).sort(), origProjDirEntries, "B29: 0 orphan files in seeded project dir!");

    // (3) P2 #1: CRAFT_FLOW_DATA_DIR honored when --data-dir omitted, and overridden when --data-dir provided
    const envDataDir = path.join(tmpRoot, "env-data-dir");
    const cliDataDir = path.join(tmpRoot, "cli-override-dir");
    const envClient = new McpStdioClient(SERVER_BUNDLE, [], {
      HOME: homeDir,
      CRAFT_FLOW_DATA_DIR: envDataDir,
    });
    try {
      await envClient.init();
      const bootRes = await envClient.request("tools/call", { name: "studio_bootstrap", arguments: {} });
      assert.notEqual(bootRes.isError, true);
      assert.equal(bootRes.structuredContent?.dataDir, path.resolve(envDataDir));
      assert.equal(bootRes.structuredContent?.exportsDir, path.join(path.resolve(envDataDir), "exports"));
    } finally {
      envClient.close();
    }

    const cliClient = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${cliDataDir}`], {
      HOME: homeDir,
      CRAFT_FLOW_DATA_DIR: envDataDir,
    });
    try {
      await cliClient.init();
      const bootRes = await cliClient.request("tools/call", { name: "studio_bootstrap", arguments: {} });
      assert.notEqual(bootRes.isError, true);
      assert.equal(bootRes.structuredContent?.dataDir, path.resolve(cliDataDir));
    } finally {
      cliClient.close();
    }

    // (4) P2 #3: Near-boundary studio_load_asset size-limit message falls back to exact bytes (never identical MB twice!)
    const boundaryMp4 = path.join(projDir, "near_boundary.mp4");
    const fd = fs.openSync(boundaryMp4, "w");
    try {
      fs.ftruncateSync(fd, 6_800_001);
    } finally {
      fs.closeSync(fd);
    }
    const normalClient = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], { HOME: homeDir });
    try {
      await normalClient.init();
      const sizeRes = await normalClient.request("tools/call", {
        name: "studio_load_asset",
        arguments: { path: boundaryMp4 },
      });
      assert.equal(sizeRes.isError, true);
      const sizeMsg = sizeRes.content?.[0]?.text || "";
      assert.match(sizeMsg, /6,800,001 B/, `Expected exact actual bytes in error message, got: ${sizeMsg}`);
      assert.match(sizeMsg, /6,800,000 B/, `Expected exact limit bytes in error message, got: ${sizeMsg}`);
      assert.doesNotMatch(sizeMsg, /6\.48 MB.*6\.48 MB/, "Must never print identical rounded MB twice!");
    } finally {
      normalClient.close();
    }
  } finally {
    fs.linkSync = origLinkSync;
    mockGemini.closeAllConnections?.();
    mockGemini.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B30: Gemini Omni 1.2 Flash (generate/frames/ingredients/extend/edit), Scene Builder trim+native-audio & per-project hardlink preflight", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b30-omni-"));
  const rh = getRuntimeHealth();
  assert.ok(rh.ffmpegPath, "FFmpeg is required for B30 video verification & timeline tests");

  // Synthesize a real tiny 3.0s H.264 + AAC stereo MP4 for mock Omni responses & timeline trim tests
  const sampleMp4 = path.join(tmpRoot, "sample_omni_audio.mp4");
  execFileSync(
    rh.ffmpegPath,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x161822:s=320x180:r=24:d=3",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=3",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ac",
      "2",
      "-ar",
      "48000",
      sampleMp4,
    ],
    { timeout: 30_000 }
  );
  const sampleMp4B64 = fs.readFileSync(sampleMp4).toString("base64");

  const postedPayloads = [];
  const pollCounts = new Map();
  let seq = 0;
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const url = req.url || "";
      if (req.method === "POST" && url === "/v1beta/interactions") {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        postedPayloads.push(body);
        const id = `v1_mock_omni_${++seq}`;
        pollCounts.set(id, 0);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id,
            status: "in_progress",
            model: body.model,
            object: "interaction",
          })
        );
        return;
      }
      if (req.method === "GET" && url.startsWith("/v1beta/interactions/")) {
        const id = decodeURIComponent(url.slice("/v1beta/interactions/".length));
        const n = (pollCounts.get(id) || 0) + 1;
        pollCounts.set(id, n);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id,
            status: "completed",
            object: "interaction",
            model: "gemini-omni-1.2-flash",
            steps: [
              { type: "user_input", content: [{ type: "text", text: "ok" }] },
              {
                type: "model_output",
                content: [{ type: "video", mime_type: "video/mp4", data: sampleMp4B64 }],
              },
            ],
            usage: { total_output_tokens: 5793 },
          })
        );
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: `unexpected ${req.method} ${url}` } }));
    });
  });
  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const mockPort = mockServer.address().port;

  try {
    const dataDir = path.join(tmpRoot, "mcp-data");
    const homeDir = path.join(tmpRoot, "fake-home");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
    fs.writeFileSync(
      path.join(dataDir, "config.json"),
      JSON.stringify({ apiKey: "TEST_OMNI_KEY", baseUrl: `http://127.0.0.1:${mockPort}` }, null, 2) + "\n",
      "utf8"
    );

    const frameStart = path.join(tmpRoot, "frame_start.png");
    const frameEnd = path.join(tmpRoot, "frame_end.png");
    const refImg = path.join(tmpRoot, "ref_char.png");
    makeSamplePng(frameStart, "solid");
    makeSamplePng(frameEnd, "fg");
    makeSamplePng(refImg, "stickers");

    // Seed 7 active ingredients to verify Omni caps total images (2 frames + 4 refs = 6 max)!
    const ings = Array.from({ length: 7 }, (_, i) => ({
      id: `ing_${i + 1}`,
      name: `HeroRef${i + 1}`,
      role: "character",
      path: refImg,
      active: true,
    }));
    fs.writeFileSync(path.join(dataDir, "ingredients.json"), JSON.stringify(ings, null, 2) + "\n", "utf8");

    const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
      HOME: homeDir,
      NO_PROXY: "127.0.0.1,localhost",
    });
    let projId;
    let firstClipId;
    let firstClipPath;
    let secondClipPath;
    try {
      await client.init();

      // (1a) Default provider='omni': Frames-to-Video + Ingredients-to-Video (duration clamped 3..10s for start+end pair!)
      const genRes = await client.request("tools/call", {
        name: "generate_video",
        arguments: {
          prompt: "Cinematic camera glide with soft wind ambiance",
          startImagePath: frameStart,
          endImagePath: frameEnd,
          durationSeconds: 12,
          resolution: "1080p",
          aspectRatio: "16:9",
        },
      });
      assert.notEqual(genRes.isError, true, `Omni generate failed: ${genRes.content?.[0]?.text}`);
      const clip1 = genRes.structuredContent?.clip;
      projId = genRes.structuredContent?.project?.id;
      assert.ok(clip1?.interactionId, "Omni clip must persist interactionId");
      assert.equal(clip1.provider, "omni");
      assert.equal(clip1.hasNativeAudio, true);
      assert.equal(clip1.durationSec, 10, "Start+End frame interpolation must clamp duration to 10s max");
      assert.ok(fs.existsSync(clip1.path));
      firstClipId = clip1.id;
      firstClipPath = clip1.path;

      const p1 = postedPayloads[0];
      assert.equal(p1.model, "gemini-omni-1.2-flash");
      assert.equal(p1.background, true);
      assert.equal(p1.store, true);
      assert.deepEqual(p1.response_format, {
        type: "video",
        duration: "10s",
        resolution: "1080p",
        aspect_ratio: "16:9",
      });
      const imgParts1 = p1.input.filter((x) => x.type === "image");
      assert.equal(imgParts1.length, 6, "Omni input must cap total images (2 frames + 4 ingredients) at 6!");

      // (1b) Video Extend via clipId (auto-resolves previous_interaction_id, 0 video re-upload!)
      const extRes = await client.request("tools/call", {
        name: "generate_video",
        arguments: {
          projectId: projId,
          operation: "extend",
          clipId: firstClipId,
          prompt: "Continue pushing forward into golden clouds",
          durationSeconds: 5,
          resolution: "720p",
        },
      });
      assert.notEqual(extRes.isError, true, `Omni extend failed: ${extRes.content?.[0]?.text}`);
      const clip2 = extRes.structuredContent?.clip;
      assert.equal(clip2.operation, "extend");
      assert.equal(clip2.previousInteractionId, clip1.interactionId);
      secondClipPath = clip2.path;
      const p2 = postedPayloads[1];
      assert.equal(p2.previous_interaction_id, clip1.interactionId);
      assert.equal(p2.input.filter((x) => x.type === "video").length, 0, "Extend via interactionId must NOT re-upload raw video bytes!");
      assert.equal(p2.input.filter((x) => x.type === "image").length, 3, "Extend must cap optional reference images at 3!");

      // (1c) Conversational Video Edit via local sourceVideoPath (no interactionId)
      const editRes = await client.request("tools/call", {
        name: "generate_video",
        arguments: {
          projectId: projId,
          operation: "edit",
          sourceVideoPath: sampleMp4,
          prompt: "Change lighting to neon cyberpunk rain",
          useIngredients: false,
          durationSeconds: 3,
          resolution: "360p",
        },
      });
      assert.notEqual(editRes.isError, true, `Omni local edit failed: ${editRes.content?.[0]?.text}`);
      const p3 = postedPayloads[2];
      assert.equal(p3.previous_interaction_id, undefined);
      assert.equal(p3.input.filter((x) => x.type === "video").length, 1, "Local video edit must inline video block");

      // (2) Scene Builder: per-clip trimStart / trimEnd + native Omni clip audio preservation across xfade!
      const tlRes = await client.request("tools/call", {
        name: "build_scene_timeline",
        arguments: {
          projectId: projId,
          clips: [
            { path: firstClipPath, label: "Shot 1 Trimmed", trimStart: 0.5, trimEnd: 2.0 },
            { path: secondClipPath, label: "Shot 2 Trimmed", trimStart: 0.5, trimEnd: 2.0 },
          ],
          preserveClipAudio: true,
          transitionSec: 0.3,
          width: 320,
          height: 180,
          render: true,
        },
      });
      assert.notEqual(tlRes.isError, true, `Timeline trim render failed: ${tlRes.content?.[0]?.text}`);
      const rendered = tlRes.structuredContent?.rendered;
      assert.equal(rendered?.preservedClipAudio, true);
      assert.ok(rendered.durationSec >= 2.4 && rendered.durationSec <= 3.0, `Expected trimmed ~2.7s duration, got ${rendered.durationSec}s`);
      const streamsOut = execFileSync(
        rh.ffprobePath,
        ["-v", "error", "-show_entries", "stream=codec_type", "-of", "default=noprint_wrappers=1:nokey=1", rendered.outPath],
        { encoding: "utf8" }
      );
      assert.match(streamsOut, /video/, "Stitched MP4 must contain video stream");
      assert.match(streamsOut, /audio/, "Stitched MP4 must preserve native clip stereo audio stream!");
    } finally {
      client.close();
    }

    // (3) Round 16 Conditional P1 regression: DATA_DIR and PROJECTS_DIR allow hardlinks,
    // ONLY the target project subdirectory fails hardlinks with ENOTSUP -> 0 mock HTTP calls, 0 orphan files!
    const targetProjDir = path.join(dataDir, "projects", projId);
    const beforeProjJson = fs.readFileSync(path.join(targetProjDir, "project.json"), "utf8");
    const beforeProjEntries = fs.readdirSync(targetProjDir).sort();
    const callsBeforeMixed = postedPayloads.length;

    const mixedPreload = path.join(tmpRoot, "patch-per-project-hardlink.cjs");
    fs.writeFileSync(
      mixedPreload,
      `
const fs = require("node:fs");
const path = require("node:path");
const origLink = fs.linkSync.bind(fs);
const blockedDir = path.resolve(process.env.CF_BLOCKED_PROJ_DIR);
fs.linkSync = function patchedPerProjLink(src, dst) {
  const s = path.resolve(String(src));
  const d = path.resolve(String(dst));
  if (s.startsWith(blockedDir + path.sep) || d.startsWith(blockedDir + path.sep)) {
    const err = new Error("Simulated per-project mount ENOTSUP");
    err.code = "ENOTSUP";
    throw err;
  }
  return origLink(src, dst);
};
`,
      "utf8"
    );

    const mixedClient = new McpStdioClient(
      SERVER_BUNDLE,
      [`--data-dir=${dataDir}`],
      {
        HOME: homeDir,
        NO_PROXY: "127.0.0.1,localhost",
        CF_BLOCKED_PROJ_DIR: targetProjDir,
      },
      ["--require", mixedPreload]
    );
    try {
      await mixedClient.init();
      for (const [toolName, toolArgs] of [
        ["generate_audio", { projectId: projId, kind: "tts", prompt: "hello" }],
        ["generate_audio", { projectId: projId, kind: "music", prompt: "ambient" }],
        ["create_form_fill", { projectId: projId, text: "FLOW", material: "amber glass" }],
        ["run_image_brush", { projectId: projId, sketchPath: frameStart, prompt: "sunset" }],
        ["generate_video", { projectId: projId, prompt: "ocean glide" }],
      ]) {
        const res = await mixedClient.request("tools/call", { name: toolName, arguments: toolArgs });
        assert.equal(res.isError, true, `B30 P1: ${toolName} on restricted target project dir must fail closed`);
        assert.equal(
          res.structuredContent?.errorCode,
          "UNSUPPORTED_STORAGE",
          `B30 P1: ${toolName} must return UNSUPPORTED_STORAGE`
        );
      }
    } finally {
      mixedClient.close();
    }

    assert.equal(
      postedPayloads.length,
      callsBeforeMixed,
      "B30 P1: 0 billable API calls allowed when target project directory fails hardlink preflight!"
    );
    assert.equal(fs.readFileSync(path.join(targetProjDir, "project.json"), "utf8"), beforeProjJson);
    assert.deepEqual(fs.readdirSync(targetProjDir).sort(), beforeProjEntries, "B30 P1: 0 orphan files left in target project dir!");
  } finally {
    mockServer.closeAllConnections?.();
    mockServer.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B31: Video transcription (.srt via gemini-3.8-flash) & portable CJK+Latin styled caption burn-in", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b31-captions-"));
  const rh = getRuntimeHealth();
  assert.ok(rh.ffmpegPath, "FFmpeg required for B31");

  // (1) Unit checks for deterministic SRT formatting & parsing
  assert.equal(formatSrtTimestamp(65.432), "00:01:05,432");
  const built = segmentsToSrt([
    { startSec: 0.2, endSec: 1.4, text: "欢迎使用 Craft Flow" },
    { startSec: 1.0, endSec: 2.6, text: "AI-Native Studio" },
  ]);
  assert.equal(built.segments.length, 2);
  assert.ok(built.segments[1].startSec >= built.segments[0].endSec, "Overlapping timestamps must clamp monotonically");
  const parsedBack = parseSrt(built.srtText);
  assert.equal(parsedBack.length, 2);
  assert.equal(parsedBack[0].text, "欢迎使用 Craft Flow");

  // Create a 3.0s solid-dark MP4 with stereo AAC audio
  const baseMp4 = path.join(tmpRoot, "speech_demo.mp4");
  execFileSync(
    rh.ffmpegPath,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x101218:s=640x360:r=24:d=3",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=520:sample_rate=48000:duration=3",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ac",
      "2",
      "-ar",
      "48000",
      baseMp4,
    ],
    { timeout: 30_000 }
  );

  let transcribeReqs = 0;
  let sawAudioInline = false;
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      if (req.method === "POST" && req.url?.includes("/models/gemini-3.8-flash:generateContent")) {
        transcribeReqs++;
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        const parts = body?.contents?.[0]?.parts || [];
        sawAudioInline = parts.some((p) => String(p?.inlineData?.mimeType || "").startsWith("audio/"));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        language: "zh-CN",
                        fullText: "欢迎来到 Craft Flow AI 创作工坊。",
                        segments: [
                          { startSec: 0.1, endSec: 1.5, text: "欢迎来到 Craft Flow" },
                          { startSec: 1.6, endSec: 2.8, text: "AI-Native 创作工坊" },
                        ],
                      }),
                    },
                  ],
                },
                finishReason: "STOP",
              },
            ],
          })
        );
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: `unexpected ${req.url}` } }));
    });
  });
  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const mockPort = mockServer.address().port;

  try {
    const dataDir = path.join(tmpRoot, "mcp-data");
    const homeDir = path.join(tmpRoot, "fake-home");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
    fs.writeFileSync(
      path.join(dataDir, "config.json"),
      JSON.stringify({ apiKey: "TEST_TR_KEY", baseUrl: `http://127.0.0.1:${mockPort}` }, null, 2) + "\n",
      "utf8"
    );

    const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
      HOME: homeDir,
      NO_PROXY: "127.0.0.1,localhost",
    });
    try {
      await client.init();

      // (2a) action='auto': transcribe via gemini-3.5-transcribe + burn editorial CJK/Latin captions!
      const autoRes = await client.request("tools/call", {
        name: "caption_video",
        arguments: {
          action: "auto",
          videoPath: baseMp4,
          style: "editorial",
          position: "bottom",
        },
      });
      assert.notEqual(autoRes.isError, true, `caption_video auto failed: ${autoRes.content?.[0]?.text}`);
      assert.equal(transcribeReqs, 1);
      assert.equal(sawAudioInline, true, "MP4 audio track must be extracted before calling gemini-3.5-transcribe");
      assert.ok(fs.existsSync(autoRes.structuredContent.srtPath));
      assert.match(autoRes.structuredContent.srtText, /欢迎来到 Craft Flow/);
      const outMp4 = autoRes.structuredContent.burned?.outPath;
      assert.ok(outMp4 && fs.existsSync(outMp4));
      assert.equal(autoRes.structuredContent.burned.cueCount, 2);

      // Verify audio stream preserved AND burned pixels visibly differ from blank frame at t=0.8s!
      const streams = execFileSync(
        rh.ffprobePath,
        ["-v", "error", "-show_entries", "stream=codec_type", "-of", "default=noprint_wrappers=1:nokey=1", outMp4],
        { encoding: "utf8" }
      );
      assert.match(streams, /video/);
      assert.match(streams, /audio/);

      const frameBase = path.join(tmpRoot, "f_base.png");
      const frameBurn = path.join(tmpRoot, "f_burn.png");
      execFileSync(rh.ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", "-ss", "0.8", "-i", baseMp4, "-frames:v", "1", frameBase]);
      execFileSync(rh.ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", "-ss", "0.8", "-i", outMp4, "-frames:v", "1", frameBurn]);
      const diffPixels = Number(
        execFileSync(
          rh.pythonPath || "python3",
          [
            "-c",
            `
import sys
from PIL import Image, ImageChops
a = Image.open(sys.argv[1]).convert("RGB")
b = Image.open(sys.argv[2]).convert("RGB")
diff = ImageChops.difference(a, b)
bbox = diff.getbbox()
print(0 if not bbox else (bbox[2]-bbox[0])*(bbox[3]-bbox[1]))
`,
            frameBase,
            frameBurn,
          ],
          { encoding: "utf8" }
        ).trim()
      );
      assert.ok(diffPixels > 500, `Burned caption frame must visually render subtitle pixels (diff area=${diffPixels})`);

      // (2b) action='burn' with custom inline srtText in outline style (0 extra transcribe API calls!)
      const proj = autoRes.structuredContent.project;
      const burnRes = await client.request("tools/call", {
        name: "caption_video",
        arguments: {
          projectId: proj.id,
          action: "burn",
          videoPath: baseMp4,
          srtText: "1\n00:00:00,200 --> 00:00:02,400\n手工校对后的双语字幕\nEdited Bilingual Caption\n",
          style: "outline",
          position: "top",
        },
      });
      assert.notEqual(burnRes.isError, true, `caption_video burn failed: ${burnRes.content?.[0]?.text}`);
      assert.equal(transcribeReqs, 1, "action='burn' must make 0 remote transcribe calls");
      assert.equal(burnRes.structuredContent.burned.cueCount, 1);
      assert.equal(burnRes.structuredContent.burned.style, "outline");
      assert.equal(burnRes.structuredContent.burned.position, "top");

      // (2c) Security: client autosave cannot smuggle /etc/passwd into timeline.srtPath or captionedPath!
      const liveProj = burnRes.structuredContent.project;
      const smuggleRes = await client.request("tools/call", {
        name: "studio_save_project",
        arguments: {
          project: {
            ...liveProj,
            timeline: {
              ...liveProj.timeline,
              srtPath: "/etc/passwd",
              captionedPath: "/etc/passwd",
            },
          },
        },
      });
      assert.notEqual(smuggleRes.isError, true);
      const stateAfter = await client.request("tools/call", {
        name: "get_studio_state",
        arguments: { projectId: liveProj.id },
      });
      const savedProj = stateAfter.structuredContent.activeProject;
      assert.notEqual(savedProj.timeline.srtPath, "/etc/passwd");
      assert.notEqual(savedProj.timeline.captionedPath, "/etc/passwd");
    } finally {
      client.close();
    }
  } finally {
    mockServer.closeAllConnections?.();
    mockServer.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("B32: Google OAuth (Vertex AI ADC) keyless auth — generateContent, Omni Interactions & Veo 3.1 GA fetchPredictOperation", async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-b32-vertex-oauth-"));
  const rh = getRuntimeHealth();
  assert.ok(rh.ffmpegPath, "FFmpeg required for B32");

  // Synthesize real tiny MP4 & WAV for Vertex Veo GA / Omni / TTS mock responses
  const sampleMp4 = path.join(tmpRoot, "vertex_sample.mp4");
  execFileSync(
    rh.ffmpegPath,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x1e2230:s=320x180:r=24:d=2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      sampleMp4,
    ],
    { timeout: 20_000 }
  );
  const sampleMp4B64 = fs.readFileSync(sampleMp4).toString("base64");
  const sampleWavB64 = makeSilentWavBuffer(0.6).toString("base64");

  let oauthTokenHits = 0;
  const vertexRequests = [];
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const url = req.url || "";

      if (req.method === "POST" && url === "/oauth/token") {
        oauthTokenHits++;
        assert.match(rawBody, /grant_type=refresh_token/);
        assert.match(rawBody, /refresh_token=mock-refresh-secret-r32/);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "ya29.mock-vertex-access-token", expires_in: 3600, token_type: "Bearer" }));
        return;
      }

      vertexRequests.push({
        method: req.method,
        url,
        auth: req.headers.authorization || "",
        userProject: req.headers["x-goog-user-project"] || "",
        apiKey: req.headers["x-goog-api-key"] || "",
        body: rawBody ? JSON.parse(rawBody) : null,
      });

      if (req.method === "POST" && url.includes(":generateContent")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ inlineData: { mimeType: "audio/wav", data: sampleWavB64 } }],
                },
                finishReason: "STOP",
              },
            ],
          })
        );
        return;
      }

      if (req.method === "POST" && url.includes(":predictLongRunning")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            name: "projects/demo-vertex-proj/locations/us-central1/publishers/google/models/veo-3.1-generate-001/operations/op-veo-99",
          })
        );
        return;
      }

      if (req.method === "POST" && url.includes(":fetchPredictOperation")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            name: "projects/demo-vertex-proj/locations/us-central1/publishers/google/models/veo-3.1-generate-001/operations/op-veo-99",
            done: true,
            response: {
              videos: [{ bytesBase64Encoded: sampleMp4B64, mimeType: "video/mp4" }],
            },
          })
        );
        return;
      }

      if (req.method === "POST" && url.endsWith("/interactions")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "v1_vertex_omni_77", status: "in_progress", object: "interaction" }));
        return;
      }

      if (req.method === "GET" && url.includes("/interactions/v1_vertex_omni_77")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id: "v1_vertex_omni_77",
            status: "completed",
            object: "interaction",
            steps: [
              {
                type: "model_output",
                content: [{ type: "video", mime_type: "video/mp4", data: sampleMp4B64 }],
              },
            ],
          })
        );
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: `unexpected ${req.method} ${url}` } }));
    });
  });
  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const mockPort = mockServer.address().port;

  try {
    const dataDir = path.join(tmpRoot, "mcp-data");
    const homeDir = path.join(tmpRoot, "fake-home");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });

    const adcPath = path.join(tmpRoot, "adc.json");
    fs.writeFileSync(
      adcPath,
      JSON.stringify({
        type: "authorized_user",
        client_id: "mock-client-id.apps.googleusercontent.com",
        client_secret: "mock-client-secret",
        refresh_token: "mock-refresh-secret-r32",
        quota_project_id: "demo-vertex-proj",
      }),
      "utf8"
    );
    // Point baseUrl at local mock Vertex server; NO API key anywhere!
    fs.writeFileSync(
      path.join(dataDir, "config.json"),
      JSON.stringify({ baseUrl: `http://127.0.0.1:${mockPort}` }, null, 2) + "\n",
      "utf8"
    );

    const client = new McpStdioClient(SERVER_BUNDLE, [`--data-dir=${dataDir}`], {
      HOME: homeDir,
      NO_PROXY: "127.0.0.1,localhost",
      GEMINI_API_KEY: "",
      GOOGLE_API_KEY: "",
      GOOGLE_APPLICATION_CREDENTIALS: adcPath,
      CRAFT_FLOW_OAUTH_TOKEN_URL: `http://127.0.0.1:${mockPort}/oauth/token`,
    });
    try {
      await client.init();

      // (1) Keyless auto-detection activates Vertex ADC OAuth + Veo 3.1 GA automatically!
      const boot = await client.request("tools/call", { name: "studio_bootstrap", arguments: {} });
      assert.notEqual(boot.isError, true);
      const st = boot.structuredContent.apiStatus;
      assert.equal(st.configured, true, "Keyless ADC OAuth must mark Craft Flow configured");
      assert.equal(st.effectiveAuthMode, "vertex_adc");
      assert.equal(st.veoConfigured, true, "Vertex OAuth must enable official Veo 3.1 GA out of the box");
      assert.equal(st.veoModel, "veo-3.1-generate-001");
      assert.equal(st.vertex.projectId, "demo-vertex-proj");
      // Secret hygiene: refresh_token / client_secret must NEVER appear in public status payload!
      assert.doesNotMatch(JSON.stringify(st), /mock-refresh-secret-r32|mock-client-secret/);

      // (2) Vertex generateContent (TTS) uses Bearer token + x-goog-user-project + role:'user'
      const ttsRes = await client.request("tools/call", {
        name: "generate_audio",
        arguments: { kind: "tts", prompt: "Vertex OAuth narration check" },
      });
      assert.notEqual(ttsRes.isError, true, `Vertex TTS failed: ${ttsRes.content?.[0]?.text}`);
      assert.equal(oauthTokenHits, 1, "OAuth refresh token should be exchanged once and cached in memory");
      const rTts = vertexRequests[0];
      assert.equal(rTts.url, "/v1/projects/demo-vertex-proj/locations/global/publishers/google/models/gemini-3.8-flash-tts:generateContent");
      assert.equal(rTts.auth, "Bearer ya29.mock-vertex-access-token");
      assert.equal(rTts.userProject, "demo-vertex-proj");
      assert.equal(rTts.apiKey, "", "Vertex OAuth calls must NOT send x-goog-api-key");
      assert.equal(rTts.body.contents[0].role, "user", "Vertex generateContent must attach role:'user'");

      // (3) Official Vertex AI Veo 3.1 GA (:predictLongRunning + :fetchPredictOperation on regional us-central1)
      const veoRes = await client.request("tools/call", {
        name: "generate_video",
        arguments: { provider: "veo", prompt: "Aerial coastal highway at golden hour", durationSeconds: 6 },
      });
      assert.notEqual(veoRes.isError, true, `Vertex Veo GA failed: ${veoRes.content?.[0]?.text}`);
      assert.equal(veoRes.structuredContent.clip.model, "veo-3.1-generate-001");
      assert.ok(fs.existsSync(veoRes.structuredContent.clip.path));
      const rVeoInit = vertexRequests.find((r) => r.url.includes(":predictLongRunning"));
      const rVeoPoll = vertexRequests.find((r) => r.url.includes(":fetchPredictOperation"));
      assert.equal(
        rVeoInit.url,
        "/v1/projects/demo-vertex-proj/locations/us-central1/publishers/google/models/veo-3.1-generate-001:predictLongRunning"
      );
      assert.equal(rVeoInit.auth, "Bearer ya29.mock-vertex-access-token");
      assert.equal(
        rVeoPoll.url,
        "/v1/projects/demo-vertex-proj/locations/us-central1/publishers/google/models/veo-3.1-generate-001:fetchPredictOperation"
      );
      assert.match(rVeoPoll.body.operationName, /op-veo-99/);

      // (4) Vertex Interactions API for Omni 1.2 Flash
      const omniRes = await client.request("tools/call", {
        name: "generate_video",
        arguments: { provider: "omni", prompt: "Vertex Omni glide", durationSeconds: 3, resolution: "360p", useIngredients: false },
      });
      assert.notEqual(omniRes.isError, true, `Vertex Omni failed: ${omniRes.content?.[0]?.text}`);
      const rOmniInit = vertexRequests.find((r) => r.method === "POST" && r.url.endsWith("/interactions"));
      assert.equal(rOmniInit.url, "/v1beta1/projects/demo-vertex-proj/locations/global/interactions");
      assert.equal(rOmniInit.auth, "Bearer ya29.mock-vertex-access-token");
      assert.equal(oauthTokenHits, 1, "All 3 Vertex calls should reuse cached in-memory Bearer token");

      // (5) Settings save supports explicit vertex_adc + custom project/location and rejects invalid project IDs
      const saveOk = await client.request("tools/call", {
        name: "studio_save_config",
        arguments: {
          authMode: "vertex_adc",
          vertexProject: "custom-prod-gcp-01",
          vertexLocation: "europe-west4",
          expectedConfigRev: st.configRev,
        },
      });
      assert.notEqual(saveOk.isError, true);
      assert.equal(saveOk.structuredContent.apiStatus.authMode, "vertex_adc");
      assert.equal(saveOk.structuredContent.apiStatus.vertex.projectId, "custom-prod-gcp-01");
      assert.equal(saveOk.structuredContent.apiStatus.vertex.location, "europe-west4");

      const saveBad = await client.request("tools/call", {
        name: "studio_save_config",
        arguments: {
          vertexProject: "../evil/path",
          expectedConfigRev: saveOk.structuredContent.apiStatus.configRev,
        },
      });
      assert.equal(saveBad.isError, true, "Malformed Vertex Project ID must be rejected");
    } finally {
      client.close();
    }
  } finally {
    mockServer.closeAllConnections?.();
    mockServer.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Google account is app-only, with no user or token material in studio and model state", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-identity-mcp-"));
  const client = new McpStdioClient(SERVER_BUNDLE, ["--data-dir", dir], {
    HOME: dir,
    GEMINI_API_KEY: "", GOOGLE_API_KEY: "", GOOGLE_APPLICATION_CREDENTIALS: "",
  });
  t.after(() => { client.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await client.init();
  const { tools } = await client.request("tools/list");
  assert.deepEqual(tools.find(tool => tool.name === "studio_google_account")._meta.ui.visibility, ["app"]);
  const unconfigured = await client.callTool("studio_google_account", { action: "status" });
  assert.deepEqual(unconfigured.structuredContent, { state: "not_configured" });
  fs.writeFileSync(path.join(dir, "google-client.json"), JSON.stringify({
    installed: { client_id: "local-identity-test.apps.googleusercontent.com", client_secret: "local-client-only" },
  }));
  const status = await client.callTool("studio_google_account", { action: "status" });
  assert.deepEqual(status.structuredContent, { state: "signed_out" });
  const fake = JSON.stringify({ email: "unverified@example.com", refreshToken: "do-not-echo", clientId: "different" });
  fs.writeFileSync(path.join(dir, "google-session.json"), fake);
  const res = await client.callTool("studio_google_account", { action: "status" });
  assert.equal(res.isError, true);
  assert.equal(res.structuredContent.errorCode, "GOOGLE_STORAGE_FAILED");
  for (const name of ["studio_bootstrap", "open_studio", "get_studio_state"]) {
    const view = await client.callTool(name);
    assert.ok(!view.isError);
    assert.equal(view.structuredContent.apiStatus.configured, false);
    assert.doesNotMatch(JSON.stringify(view), /unverified@example|do-not-echo|google-session|local-identity-test|local-client-only/);
  }
  assert.doesNotMatch(JSON.stringify(res), /unverified@example|do-not-echo/);
});

test("Flow website launches without configuration and downloads import locally without invoking a provider", async t => {
  const { openGoogleFlow } = await import("../src/engines/google-flow.mjs");
  const urls = [];
  assert.deepEqual(await openGoogleFlow(async url => urls.push(url)), { opened: true });
  assert.deepEqual(urls, ["https://flow.google.com/"]);
  await assert.rejects(openGoogleFlow(async () => { throw new Error("private"); }), /https:\/\/flow.google.com/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-web-flow-"));
  const client = new McpStdioClient(SERVER_BUNDLE, ["--data-dir", dir], {
    HOME: dir, GEMINI_API_KEY: "", GOOGLE_API_KEY: "", GOOGLE_APPLICATION_CREDENTIALS: "",
  });
  t.after(() => { client.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await client.init();
  const { tools } = await client.request("tools/list");
  assert.deepEqual(tools.find(tool => tool.name === "studio_google_flow")._meta.ui.visibility, ["app"]);
  const run = args => client.callTool("studio_google_flow", args);
  const fail = await run({ action: "image", dataUrl: "data:image/png;base64,eHl6" });
  assert.equal(fail.isError, true);
  const png = makeSamplePng(path.join(dir, "download.png"));
  const added = await run({ action: "image", dataUrl: "data:image/png;base64," + png.toString("base64") });
  assert.ok(!added.isError, added.content[0].text);
  const { project, layer } = added.structuredContent;
  assert.equal(project.layers.length, 1);
  assert.deepEqual(fs.readFileSync(layer.path), png);
  assert.equal((await run({ action: "upload", total: 3, offset: 0, chunk: "eHl6" })).isError, true);
  const { ffmpegPath, ffprobePath } = getRuntimeHealth();
  if (!ffmpegPath || !ffprobePath) return;
  const file = path.join(dir, "download.mp4");
  execFileSync(ffmpegPath, ["-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=96x64:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", file]);
  const mp4 = fs.readFileSync(file);
  const upload = { action: "upload", projectId: project.id, total: mp4.length };
  if (process.platform === "darwin") {
    const { probeFlowVideo } = await import("../src/engines/google-flow.mjs");
    const native = await probeFlowVideo(file, {});
    assert.deepEqual(native, {width:96, height:64, durationSec:1, audio:false});
    await assert.rejects(probeFlowVideo(path.join(dir, "download.png"), {}));
  }
  const first = () => run({ ...upload, offset: 0, chunk: mp4.subarray(0, 256).toString("base64") });
  const firstTry = (await first()).structuredContent.transferId;
  const rest = { ...upload, transferId: firstTry, offset: 256, chunk: mp4.subarray(256).toString("base64") };
  assert.equal((await run({ ...rest, offset: 251 })).isError, true);
  assert.equal((await run({ ...rest, projectId: "wrong" })).isError, true);
  await run({ action: "cancel", transferId: firstTry });
  assert.equal((await run(rest)).isError, true);
  const next = (await first()).structuredContent.transferId;
  const done = await run({ ...rest, transferId: next });
  assert.ok(!done.isError, done.content[0].text);
  const { clip, project: updated } = done.structuredContent;
  assert.equal(updated.id, project.id);
  assert.equal(updated.layers[0].id, layer.id);
  assert.equal(updated.mode, project.mode);
  assert.equal(updated.videoClips[0].path, updated.timeline.clips[0].path);
  assert.equal(clip.durationSec, 1);
  assert.deepEqual(fs.readFileSync(clip.path), mp4);
  assert.equal((await run({ ...rest, transferId: next })).isError, true);
  const empty = await client.callTool("studio_create_project", { mode:"extract" });
  assert.ok(!empty.isError,empty.content[0].text);
  const fresh = empty.structuredContent?.project || empty.structuredContent?.activeProject;
  assert.ok(fresh && fresh.id !== project.id);
  const videoOnly = await run({ ...upload, projectId:fresh.id, offset:0, chunk:mp4.toString("base64") });
  assert.equal(videoOnly.structuredContent?.project.mode,"video");
  assert.ok(!fs.existsSync(path.join(dir, "google-session.json")));
});

test("Side-pane Flow round trip imports the exact approved image and MP4 into one project without credentials", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-assist-"));
  const client = new McpStdioClient(SERVER_BUNDLE, ["--data-dir", dir], {
    HOME: dir, GEMINI_API_KEY: "", GOOGLE_API_KEY: "", GOOGLE_APPLICATION_CREDENTIALS: "",
  });
  t.after(() => { client.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  await client.init();
  const { tools } = await client.request("tools/list");
  assert.deepEqual(tools.find(tool => tool.name === "flow_browser_task")._meta.ui.visibility, ["model"]);
  const downloads = path.join(dir, "Downloads");
  fs.mkdirSync(downloads);
  const projectUrl = "https://flow.google.com/project/12345678-abcd-abcd-1111-123456789abc";
  const call = async (name, args) => {
    const res = await client.callTool(name, args);
    assert.ok(!res.isError, res.content[0].text);
    return res.structuredContent;
  };
  let projectId;
  for (const mode of ["image","video"]) {
    const video = mode === "video";
    const {ffmpegPath, ffprobePath} = getRuntimeHealth();
    if (video && !(ffmpegPath && ffprobePath)) continue;
    const prompt = "A tiny boat at sea";
    const app = (action, extra) => call("studio_google_flow",{action,projectId,mode,...extra});
    const {taskId} = await app("browserStart",{prompt});
    const agent = (action, extra) => call("flow_browser_task",{action,taskId, ...extra});
    const quote = {mode, credits:video?8:0, count:1, details:"Visible model and settings", projectUrl};
    assert.equal((await agent("inspect")).phase,"checking");
    await agent("quote",{...quote,title:"Boat project"});
    const {quoteId} = await app("browserStatus",{taskId});
    await app("browserConfirm",{taskId,quoteId,prompt,credits:quote.credits,projectUrl});
    assert.equal((await agent("claim",quote)).prompt,prompt);
    await new Promise(resolve=>setTimeout(resolve,20));
    const filename = "Boat_01234567 (1)." + (video?"mp4":"png");
    const file = path.join(downloads,filename);
    if (video) execFileSync(ffmpegPath, ["-v","error","-f","lavfi","-i","color=c=blue:s=96x64:d=1","-c:v","libx264","-pix_fmt","yuv420p",file]);
    else makeSamplePng(file);
    await agent("downloaded",{filename,title:"Boat",projectUrl});
    assert.equal((await app("browserStatus",{taskId})).phase, "downloaded");
    const result = await app("browserReceive",{taskId});
    if (!projectId) projectId = result.project.id;
    assert.equal(result.project.id,projectId);
    assert.equal(result.project.layers.length,1);
    assert.deepEqual(fs.readFileSync(video ? result.project.timeline.clips[0].path : result.layer.path), fs.readFileSync(file));
    assert.equal((await client.callTool("studio_google_flow",{action:"browserReceive",projectId,mode,taskId})).isError,true);
  }
  assert.ok(!fs.existsSync(path.join(dir,"google-session.json")));
});

test("Lyria 4 on bundled MCP routes once, keeps edit state local, preserves 3.5 and validates references", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cf-lyria-"));
  const config = path.join(root, "config.json");
  const calls = [];
  const wav = makeSilentWavBuffer(4);
  const fixtureData = wav.toString("base64");
  const signature = Buffer.alloc(2_000_000, 0x3e).toString("base64");
  const httpServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", b => body += b);
    req.on("end", () => {
      const payload = JSON.parse(body);
      calls.push({ route: req.url, ...payload });
      const prompt = payload.contents[0].parts.at(-1).text;
      if (prompt.startsWith("unavailable")) {
        res.writeHead(503).end(JSON.stringify({ error: { message: "offline test" } }));
        return;
      }
      const parts = [{ text: "Song plan" }];
      if (!prompt.startsWith("no music")) parts.push({
        inlineData: { mimeType: "audio/wav", data: fixtureData },
        ...(req.url.includes("lyria-4") && !prompt.startsWith("unsigned") ? { thoughtSignature: signature } : {}),
      });
      res.end(JSON.stringify({ candidates: [{ content: { parts } }] }));
    });
  });
  await new Promise(resolve => httpServer.listen(0, "127.0.0.1", resolve));
  const cfg = { apiKey: "local-fixture", baseUrl: "http://127.0.0.1:" + httpServer.address().port };
  const configure = overrides => fs.writeFileSync(config, JSON.stringify({ ...cfg, ...overrides }));
  configure({});
  const client = new McpStdioClient(SERVER_BUNDLE, ["--data-dir", root], {
    HOME: root, GEMINI_API_KEY: "", GOOGLE_API_KEY: "", NO_PROXY: "127.0.0.1,localhost",
  });
  t.after(() => { client.close(); httpServer.close(); fs.rmSync(root, { recursive: true, force: true }); });
  await client.init();
  const tools = (await client.request("tools/list")).tools;
  assert.deepEqual(tools.find(t => t.name === "generate_audio").inputSchema.properties.model.enum, ["lyria-4", "lyria-3.5"]);
  assert.deepEqual(tools.find(t => t.name === "studio_flow_music")._meta.ui.visibility, ["app"]);
  const make = async () => (await client.callTool("studio_create_project", { mode: "audio" })).structuredContent.project.id;
  const projectId = await make();
  const v4 = { projectId, kind: "music", model: "lyria-4", prompt: "Piano in a quiet room" };
  const call = args => client.callTool("generate_audio", { ...v4, ...args });
  const ok = res => { assert.ok(!res.isError, res.content[0].text); return res.structuredContent; };
  const ref = "data:audio/wav;base64," + fixtureData;
  const first = ok(await call({ referenceDataUrl: ref, mood: "warm", bpm: 87 }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].route, "/v1beta/models/lyria-4:generateContent");
  assert.deepEqual(calls[0].generationConfig.responseModalities, ["AUDIO", "TEXT"]);
  assert.deepEqual(calls[0].contents[0].parts[0].inlineData, { mimeType: "audio/wav", data: fixtureData });
  assert.match(calls[0].contents[0].parts[1].text, /warm.*87 BPM.*Instrumental only/);
  assert.equal(first.project.timeline.bgmPath, first.audio.path);
  assert.equal(first.audio.canEdit, true);
  assert.equal(first.audio.durationSec, 4);
  assert.deepEqual(fs.readFileSync(first.audio.path), wav);
  assert.ok(JSON.stringify(first).length < 20_000);
  const record = first.audio.path + ".lyria.json";
  assert.ok(fs.statSync(record).size > 2_000_000);
  assert.equal((await client.callTool("studio_load_asset", { path: record })).isError, true);
  const editTrackId = first.audio.id;
  const change = "Replace only the drum at 0:10.";
  const take = ok(await call({ editTrackId, prompt: change, mood: "ignore", bpm: 100 }));
  assert.equal(calls.length, 2);
  const [part, edit] = calls[1].contents[0].parts;
  assert.equal(part.thoughtSignature, signature);
  assert.equal(part.inlineData.data, fixtureData);
  assert.deepEqual(edit, { text: change });
  assert.equal(take.project.timeline.bgmPath, first.audio.path);
  assert.notEqual(take.audio.path, first.audio.path);
  assert.equal(take.audio.editTrackId, editTrackId);
  assert.equal(take.project.audioTracks.length, 2);
  const other = await make();
  for (const args of [
    { editTrackId, projectId: other }, { editTrackId, referenceDataUrl: ref },
    { editTrackId, model: "lyria-3.5" }, { model: "lyria-4-preview" },
    { referenceDataUrl: "data:audio/wav;base64," + makeSilentWavBuffer(1).toString("base64") },
    { referenceDataUrl: "data:audio/mpeg;base64,aGVsbG8=" },
    { kind: "tts", editTrackId }, { kind: "tts", model: undefined, useGeminiKey: true },
  ]) assert.equal((await call(args)).isError, true);
  configure({ authMode: "vertex_adc" });
  assert.equal((await call({})).isError, true);
  assert.equal((await call({ useGeminiKey: true })).isError, true, "single-use key cannot route to a custom endpoint");
  const blocked = await client.callTool("run_flow_pack", {
    workflowId: "sticker-to-reel", inputs: { theme: "boat", addMusic: true, musicModel: "lyria-4" },
  });
  assert.equal(blocked.isError, true);
  assert.match(blocked.content[0].text, /Lyria 4.*工作流尚未启动/);
  configure({ baseUrl: cfg.baseUrl + "/other" });
  assert.equal((await call({ editTrackId })).isError, true);
  configure({});
  fs.appendFileSync(first.audio.path, "changed");
  assert.equal((await call({ editTrackId })).isError, true);
  assert.equal(calls.length, 2, "invalid inputs and stale edits must not reach a paid provider");
  assert.equal((await call({ prompt: "unavailable" })).isError, true);
  assert.equal(calls.length, 3, "503 must not resubmit the same song");
  assert.equal((await call({ prompt: "no music" })).isError, true);
  assert.equal(ok(await call({ prompt: "unsigned" })).audio.canEdit, false);
  assert.equal(ok(await call({ model: undefined })).audio.model, "lyria-3.5");
  assert.equal(calls.at(-1).route, "/v1beta/models/lyria-3.5:generateContent");
  ok(await client.callTool("create_flow_pack", {
    id: "song-check", name: "Music QA", runtime: "declarative",
    inputs: [{ id: "theme", type: "text", label: "Theme", default: "warm city lights" }],
    steps: [{ id: "song", action: "audio.music", args: { prompt: "{{inputs.theme}}", model: "lyria-4" } }],
  }));
  const workflow = ok(await client.callTool("run_flow_pack", { workflowId: "song-check", inputs: { theme: "Night" } }));
  assert.equal(calls.at(-1).route, "/v1beta/models/lyria-4:generateContent");
  const saved = ok(await client.callTool("get_studio_state", { projectId: workflow.projectId })).activeProject;
  assert.equal(saved.audioTracks.at(-1).model, "lyria-4");
  assert.equal(saved.audioTracks.at(-1).canEdit, true);
  assert.equal(saved.timeline.bgmPath, saved.audioTracks.at(-1).path);
});

test("Flow Music uses the official site and locally imports an ordered, original recording without a key", async t => {
  const { openFlowMusic, inspectMusic } = await import("../src/engines/music-file.mjs");
  const sites = [];
  assert.deepEqual(await openFlowMusic(async url => sites.push(url)), {opened:true});
  assert.deepEqual(sites, ["https://www.flowmusic.app/session"]);
  await assert.rejects(openFlowMusic(async () => { throw new Error("internal detail"); }),
    error => error.message.endsWith(sites[0]) && !error.message.includes("internal detail"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cf-music-import-"));
  const client = new McpStdioClient(SERVER_BUNDLE, ["--data-dir", root], {
    HOME: root, GEMINI_API_KEY: "", GOOGLE_API_KEY: "", GOOGLE_APPLICATION_CREDENTIALS: "",
  });
  t.after(() => { client.close(); fs.rmSync(root, { recursive: true, force: true }); });
  await client.init();
  const call = args => client.callTool("studio_flow_music", args);
  const { project } = (await client.callTool("studio_create_project", { mode: "audio" })).structuredContent;
  const wav = makeSilentWavBuffer(160);
  const args = { action: "import", name: "shore.wav", projectId: project.id, total: wav.length };
  const chunk = (offset, n, transferId) => ({ ...args, transferId, offset, chunk: wav.subarray(offset, offset+n).toString("base64") });
  const transfer = (await call(chunk(0, 16))).structuredContent.transferId;
  assert.equal((await call(chunk(10, 20, transfer))).isError, true);
  assert.equal((await call({ action: "cancel", transferId: transfer })).structuredContent.cancelled, true);
  assert.equal((await call(chunk(16, 20, transfer))).isError, true);
  assert.equal((await call({ ...chunk(0, 32), total: 32 })).isError, true);
  const size = 3 * 1024 * 1024;
  let result;
  for (let offset = 0; offset < wav.length; offset += size) {
    const r = await call(chunk(offset, size, result?.transferId));
    assert.ok(!r.isError, r.content[0].text);
    result = r.structuredContent;
  }
  assert.equal(result.project.audioTracks.length, 1);
  assert.equal(result.audio.durationSec, 160);
  assert.equal(result.audio.canEdit, false);
  assert.equal(result.project.timeline.bgmPath, result.audio.path);
  assert.deepEqual(fs.readFileSync(result.audio.path), wav);
  assert.throws(() => inspectMusic(Buffer.from("ID3 broken file")));
  const ffmpeg = getRuntimeHealth().ffmpegPath;
  if (ffmpeg) {
    const mp3 = execFileSync(ffmpeg, ["-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
      "-t", "300", "-b:a", "192k", "-f", "mp3", "pipe:1"], { maxBuffer: 10 * 1024 * 1024 });
    assert.ok(mp3.length > 6_800_000);
    assert.ok(Math.abs(inspectMusic(mp3).durationSec - 300) < 0.1);
  }
});

test("Flow Music restores an unpriced job after restart and only its MP3 reaches the empty timeline", async t => {
  const {replayMusicPipeline} = await import("./flow-music-pipeline.mjs");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cf-music-replay-"));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const frame = Buffer.alloc(417);
  frame.set([0xff,0xfb,0x90,0]);
  const bytes = Buffer.concat(Array(2030).fill(frame));
  await replayMusicPipeline(root,bytes,(...args)=>new McpStdioClient(...args));
});
