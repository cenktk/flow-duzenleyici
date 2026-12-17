// Browser sign-in and billing belong to Google Flow. No OAuth client is needed here.
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openBrowser } from "./system-browser.mjs";
import { getRuntimeHealth } from "./runtime-env.mjs";
import { inspectMp4Compatibility, probeVideoStreams } from "./media-verify.mjs";
import { probeMediaDurationSec } from "./compositor.mjs";

export async function openGoogleFlow(open = openBrowser) {
  try {
    await open("https://flow.google.com/");
  } catch {
    throw new Error("无法启动系统浏览器。请打开 https://flow.google.com/");
  }
  return { opened: true };
}

// The host caps stdio frames at 10 MiB. Accept only bounded, ordered fragments
// of the file the user selected, and never accept a caller-supplied disk path.
// Music and video have separate transfer IDs, limits and final validators.
export function createFlowVideoImport() {
  return createFlowTransfer({ music: false });
}

export function createFlowMusicImport() {
  return createFlowTransfer({ music: true });
}

function createFlowTransfer({ music }) {
  const maxBytes = (music ? 64 : 128) * 1024 * 1024;
  const action = music ? "import" : "upload";
  const kind = music ? "配乐" : "视频";
  const pending = new Map();
  function discard(id) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(id);
    try { fs.rmSync(item.file, { force: true }); } catch {}
    try { fs.rmdirSync(path.dirname(item.file)); } catch {}
  }
  process.once("exit", () => {
    for (const id of pending.keys()) {
      try { discard(id); } catch {}
    }
  });
  return async function importMedia(args, signal, commit) {
    let { transferId, offset, total, chunk, projectId } = args;
    if (args.action === "cancel") {
      discard(transferId);
      return { cancelled: true };
    }
    if (args.action !== action || !Number.isSafeInteger(total) || total < 1 || total > maxBytes ||
        !Number.isSafeInteger(offset) || offset < 0 || typeof chunk !== "string" || !chunk ||
        chunk.length > 4 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(chunk)) {
      throw new Error(music ? "无效的配乐数据，MP3 或 WAV 最大支持 64 MiB。" : "无效的视频数据，MP4 最大支持 128 MB。");
    }
    const bytes = Buffer.from(chunk, "base64");
    if (!bytes.length || offset + bytes.length > total) throw new Error(kind + "数据不完整，请重新导入。");
    if (offset === 0 && !transferId) {
      if (pending.size >= 3) throw new Error(`请等待其他${kind}导入完成。`);
      if (!music && bytes.toString("ascii", 4, 8) !== "ftyp") throw new Error("请选择从 Google Flow 下载的 MP4 文件。");
      transferId = crypto.randomUUID();
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-flow-"));
      pending.set(transferId, { file: path.join(dir, music ? "audio.bin" : "clip.mp4"), offset, total, projectId, name: args.name });
    }
    const item = pending.get(transferId);
    if (!item || item.processing || item.offset !== offset || total !== item.total || projectId !== item.projectId) {
      throw new Error(kind + "导入进度已变化，请重新选择文件。");
    }
    try {
      signal?.throwIfAborted();
      fs.writeFileSync(item.file, bytes, { flag: offset === 0 ? "wx" : "a", mode: 0o600 });
      item.offset += bytes.length;
      clearTimeout(item.timer);
      if (item.offset < total) {
        item.timer = setTimeout(() => discard(transferId), 120_000);
        item.timer.unref();
        return { transferId, offset: item.offset };
      }
      item.processing = true;
      if (music) return await commit(fs.readFileSync(item.file), item.name);
      return await commitFlowMp4(item.file, signal, commit, transferId);
    } catch (error) {
      discard(transferId);
      throw error;
    } finally {
      if (item.processing) discard(transferId);
    }
  };
}


// macOS provides AVFoundation without a separate toolchain. Only local,
// structurally valid MP4s reach this decoder. Never interpolate the filename.
const nativeProbe = `
ObjC.import("AVFoundation");
ObjC.import("CoreMedia");
ObjC.import("CoreGraphics");
function run(argv) {
  const url = $.NSURL.fileURLWithPath(argv[0]);
  const asset = $.NSClassFromString("AVURLAsset").URLAssetWithURLOptions(url, $());
  if (!Number(asset.tracksWithMediaType($.AVMediaTypeVideo).count)) throw new Error("no video");
  const decoder = $.NSClassFromString("AVAssetImageGenerator").assetImageGeneratorWithAsset(asset);
  const frame = decoder.copyCGImageAtTimeActualTimeError($.CMTimeMake(0, 1), null, null);
  if (!frame) throw new Error("no frame");
  return JSON.stringify({
    width: Number($.CGImageGetWidth(frame)), height: Number($.CGImageGetHeight(frame)),
    durationSec: $.CMTimeGetSeconds(asset.duration),
    audio: Number(asset.tracksWithMediaType($.AVMediaTypeAudio).count) > 0
  });
}`;

// Resolve the Windows helper relative to the server, never the project,
// Downloads or PATH. Both source and bundled launches use the same binary.
export function windowsFlowDecoder(entry = process.argv[1], run = execFileSync) {
  const root = entry && path.win32.isAbsolute(entry) ? path.win32.dirname(entry) : "";
  const helper = root && path.win32.join(root, path.win32.basename(entry) === "server.mjs" ? "../dist" : ".",
    "windows", "flow-media.exe");
  function invoke(arg) {
    if (!helper) return null;
    try {
      return JSON.parse(run(helper, [arg], {timeout:15000, maxBuffer:4096, encoding:"utf8",
        windowsHide:true, stdio:["ignore","pipe","ignore"]}));
    } catch { return null; }
  }
  return {
    ready() {
      // A machine without the optional Windows media components must be
      // detected before any generation is submitted.
      const status = invoke("--self-test");
      return status?.ok === true && status.decoder === "Media Foundation";
    },
    probe(file) {
      const result = invoke(path.resolve(file));
      if (Number.isSafeInteger(result?.width) && result.width > 0 &&
          Number.isSafeInteger(result.height) && result.height > 0 &&
          Number.isFinite(result.durationSec) && result.durationSec > 0 && typeof result.audio === "boolean") {
        const {width, height, durationSec, audio} = result;
        return {width, height, durationSec, audio};
      }
      throw new Error("Windows 无法解码这个 MP4。请检查视频，或安装 FFmpeg 和 FFprobe 后再导入。");
    }
  };
}

const windowsVideo = process.platform === "win32" ? windowsFlowDecoder() : null;
export function canImportFlowVideo({ ffmpegPath, ffprobePath } = getRuntimeHealth(), windows = windowsVideo) {
  if (ffmpegPath && ffprobePath) return true;
  return windows ? windows.ready() : process.platform === "darwin" && fs.existsSync("/usr/bin/osascript");
}

export async function probeFlowVideo(file, runtime = getRuntimeHealth(), windows = windowsVideo) {
  const { ffmpegPath, ffprobePath } = runtime;
  if (!canImportFlowVideo(runtime, windows)) throw new Error(windows ?
    "无法使用 Windows 媒体组件。请检查媒体功能包或安装 FFmpeg 和 FFprobe 以导入视频。" :
    "请先安装 FFmpeg 和 FFprobe 以导入视频。");
  const native = !ffmpegPath || !ffprobePath;
  const check = inspectMp4Compatibility(file, native && windows ? {requireDecode:false}
    : {ffmpegPath, ffprobePath, requireDecode:!native});
  if (!check.ok) throw new Error(check.reason);
  if (native && windows) return windows.probe(file);
  if (native) {
    try {
      const info = JSON.parse(execFileSync("/usr/bin/osascript",
        ["-l", "JavaScript", "-e", nativeProbe, path.resolve(file)],
        { timeout: 15000, maxBuffer: 4096, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
      if (Number.isSafeInteger(info.width) && info.width > 0 && Number.isSafeInteger(info.height) &&
          info.height > 0 && Number.isFinite(info.durationSec) && info.durationSec > 0) return info;
    } catch {}
    throw new Error("macOS 无法解码这个 MP4。请检查视频，或安装 FFmpeg 和 FFprobe 后再导入。");
  }
  const durationSec = await probeMediaDurationSec(file);
  if (!durationSec) throw new Error("无法读取 MP4 时长，请确认已安装 FFprobe。");
  const audio = probeVideoStreams(file, ffprobePath)?.streams?.some(s => s.codec_type === "audio");
  return { durationSec, audio, width: check.width, height: check.height };
}

export async function commitFlowMp4(file, signal, commit, transferId = crypto.randomUUID()) {
  const bytes = fs.statSync(file).size;
  if (!bytes || bytes > 128 * 1024 * 1024) throw new Error("MP4 最大支持 128 MB。");
  const { durationSec, audio, width, height } = await probeFlowVideo(file);
  signal?.throwIfAborted();
  return await commit(file, {
    id: "flow_" + transferId, title: "Google Flow · " + durationSec.toFixed(1) + "s",
    provider: "Google Flow", operation: "import", durationSec, hasNativeAudio: Boolean(audio),
    resolution: width + "×" + height, createdAt: new Date().toISOString(),
  });
}
