import fs from "node:fs";
import { execFileSync } from "node:child_process";

const MP4_MAJOR_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "M4V ",
  "M4VH",
  "M4VP",
  "dash",
  "msnv",
  "f4v ",
]);

const MP4_STSD_VIDEO_FOURCCS = new Set([
  "avc1",
  "avc3",
  "hvc1",
  "hev1",
  "mp4v",
  "av01",
  "vp09",
]);

const FFPROBE_MP4_VIDEO_CODECS = new Set([
  "h264",
  "hevc",
  "mpeg4",
  "av1",
  "vp9",
]);

function isAscii4(buf, off) {
  for (let k = 0; k < 4; k++) {
    const c = buf[off + k];
    if (c < 0x20 || c > 0x7e) return false;
  }
  return true;
}

function parseIsoChildren(buf, start, end, budget) {
  const kids = [];
  let p = start;
  while (p + 8 <= end) {
    if (budget && ++budget.count > budget.max) return null;
    let sz = buf.readUInt32BE(p);
    if (!isAscii4(buf, p + 4)) return null;
    const type = buf.toString("ascii", p + 4, p + 8);
    let hdr = 8;
    if (sz === 1) {
      if (p + 16 > end) return null;
      sz = buf.readUInt32BE(p + 8) * 4294967296 + buf.readUInt32BE(p + 12);
      hdr = 16;
    } else if (sz === 0) {
      sz = end - p;
    }
    if (sz < hdr || p + sz > end) return null;
    kids.push({ type, start: p + hdr, end: p + sz });
    p += sz;
  }
  return p === end ? kids : null;
}

function inspectMoovBox(moovBuf, budget) {
  const moovKids = parseIsoChildren(moovBuf, 0, moovBuf.length, budget);
  if (!moovKids) {
    return { hasVideoTrack: false, compatibleVideoTrack: false, videoFourcc: null, sampleCount: 0, videoTrackIds: new Set() };
  }
  let hasVideoTrack = false;
  let compatibleVideoTrack = false;
  let videoFourcc = null;
  let sampleCount = 0;
  const videoTrackIds = new Set();

  for (const trak of moovKids) {
    if (trak.type !== "trak") continue;
    const trakKids = parseIsoChildren(moovBuf, trak.start, trak.end, budget);
    if (!trakKids) continue;
    const mdia = trakKids.find((k) => k.type === "mdia");
    if (!mdia) continue;
    const mdiaKids = parseIsoChildren(moovBuf, mdia.start, mdia.end, budget);
    if (!mdiaKids) continue;
    const hdlr = mdiaKids.find((k) => k.type === "hdlr");
    if (!hdlr || hdlr.end - hdlr.start < 12) continue;
    const handlerType = moovBuf.toString("ascii", hdlr.start + 8, hdlr.start + 12);
    if (handlerType !== "vide") continue;

    const minf = mdiaKids.find((k) => k.type === "minf");
    if (!minf) continue;
    const minfKids = parseIsoChildren(moovBuf, minf.start, minf.end, budget);
    const stbl = minfKids?.find((k) => k.type === "stbl");
    if (!stbl) continue;
    const stblKids = parseIsoChildren(moovBuf, stbl.start, stbl.end, budget);
    if (!stblKids) continue;
    const stsd = stblKids.find((k) => k.type === "stsd");
    if (!stsd || stsd.end - stsd.start < 16) continue;

    hasVideoTrack = true;
    const entryCount = moovBuf.readUInt32BE(stsd.start + 4);
    let ep = stsd.start + 8;
    for (let e = 0; e < entryCount && ep + 8 <= stsd.end; e++) {
      const esz = moovBuf.readUInt32BE(ep);
      if (esz < 8 || ep + esz > stsd.end) break;
      const fourcc = moovBuf.toString("ascii", ep + 4, ep + 8);
      if (!videoFourcc) videoFourcc = fourcc;
      if (MP4_STSD_VIDEO_FOURCCS.has(fourcc)) {
        compatibleVideoTrack = true;
        videoFourcc = fourcc;
      }
      ep += esz;
    }

    const tkhd = trakKids.find((k) => k.type === "tkhd");
    if (tkhd && tkhd.end - tkhd.start >= 16) {
      const ver = moovBuf[tkhd.start];
      const idOff = ver === 1 ? tkhd.start + 20 : tkhd.start + 12;
      if (idOff + 4 <= tkhd.end) videoTrackIds.add(moovBuf.readUInt32BE(idOff));
    }

    const stsz = stblKids.find((k) => k.type === "stsz");
    if (stsz && stsz.end - stsz.start >= 12) sampleCount += moovBuf.readUInt32BE(stsz.start + 8);
    const stz2 = stblKids.find((k) => k.type === "stz2");
    if (stz2 && stz2.end - stz2.start >= 12) sampleCount += moovBuf.readUInt32BE(stz2.start + 8);
  }

  return { hasVideoTrack, compatibleVideoTrack, videoFourcc, sampleCount, videoTrackIds };
}

function inspectMoofSamples(moofBuf, budget) {
  const out = [];
  const moofKids = parseIsoChildren(moofBuf, 0, moofBuf.length, budget);
  if (!moofKids) return null;
  for (const traf of moofKids) {
    if (traf.type !== "traf") continue;
    const trafKids = parseIsoChildren(moofBuf, traf.start, traf.end, budget);
    if (!trafKids) return null;
    const tfhd = trafKids.find((k) => k.type === "tfhd");
    if (!tfhd || tfhd.end - tfhd.start < 8) continue;
    const trackId = moofBuf.readUInt32BE(tfhd.start + 4);
    let samples = 0;
    for (const trun of trafKids) {
      if (trun.type === "trun" && trun.end - trun.start >= 8) {
        samples += moofBuf.readUInt32BE(trun.start + 4);
      }
    }
    if (samples > 0) out.push({ trackId, samples });
  }
  return out;
}

/**
 * Pure-Node structural check of an ISO BMFF file (MP4 / QuickTime MOV).
 * Distinguishes genuine MP4 major brands + MP4-compatible video tracks from QuickTime (qt  / ProRes),
 * truncated ftyp-only stubs, and audio-only containers without requiring external binaries.
 */
export function inspectIsoBmffStructure(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return { ok: false, reason: "文件不存在" };
  const st = fs.statSync(filePath);
  if (!st.isFile() || st.size < 24) return { ok: false, reason: "文件过短，不是完整的视频容器" };

  let hasFtyp = false;
  let majorBrand = "";
  let isMp4Brand = false;
  let isQuickTimeBrand = false;
  let hasMoov = false;
  let hasVideoTrack = false;
  let compatibleVideoTrack = false;
  let videoFourcc = null;
  let videoSampleCount = 0;
  const videoTrackIds = new Set();
  const moofTrackSamples = [];
  let hasNonEmptyMdat = false;
  let validBoxes = false;
  const boxBudget = { count: 0, max: 200_000 };

  const fd = fs.openSync(filePath, "r");
  try {
    const hdrBuf = Buffer.alloc(16);
    let off = 0;
    let topCount = 0;
    while (off + 8 <= st.size && topCount < 4096) {
      topCount++;
      const n = fs.readSync(fd, hdrBuf, 0, Math.min(16, st.size - off), off);
      if (n < 8 || !isAscii4(hdrBuf, 4)) {
        validBoxes = false;
        break;
      }
      let sz = hdrBuf.readUInt32BE(0);
      const type = hdrBuf.toString("ascii", 4, 8);
      let hdrLen = 8;
      if (sz === 1) {
        if (n < 16) {
          validBoxes = false;
          break;
        }
        sz = hdrBuf.readUInt32BE(8) * 4294967296 + hdrBuf.readUInt32BE(12);
        hdrLen = 16;
      } else if (sz === 0) {
        sz = st.size - off;
      }
      if (sz < hdrLen || off + sz > st.size) {
        validBoxes = false;
        break;
      }
      const payloadLen = sz - hdrLen;
      if (type === "ftyp") {
        if (payloadLen < 4) {
          validBoxes = false;
          break;
        }
        const brandBuf = Buffer.alloc(Math.min(payloadLen, 64));
        fs.readSync(fd, brandBuf, 0, brandBuf.length, off + hdrLen);
        majorBrand = brandBuf.toString("ascii", 0, 4);
        hasFtyp = true;
        isMp4Brand = MP4_MAJOR_BRANDS.has(majorBrand);
        isQuickTimeBrand = majorBrand === "qt  ";
      } else if (type === "mdat" && payloadLen > 0) {
        hasNonEmptyMdat = true;
      } else if (type === "moov" && payloadLen >= 8 && payloadLen <= 32 * 1024 * 1024) {
        hasMoov = true;
        const moovBuf = Buffer.alloc(payloadLen);
        fs.readSync(fd, moovBuf, 0, payloadLen, off + hdrLen);
        const res = inspectMoovBox(moovBuf, boxBudget);
        if (res.hasVideoTrack) hasVideoTrack = true;
        if (res.compatibleVideoTrack) compatibleVideoTrack = true;
        if (res.videoFourcc) videoFourcc = res.videoFourcc;
        videoSampleCount += res.sampleCount;
        for (const tid of res.videoTrackIds) videoTrackIds.add(tid);
      } else if (type === "moof" && payloadLen >= 8 && payloadLen <= 8 * 1024 * 1024) {
        const moofBuf = Buffer.alloc(payloadLen);
        fs.readSync(fd, moofBuf, 0, payloadLen, off + hdrLen);
        const samples = inspectMoofSamples(moofBuf, boxBudget);
        if (!samples) {
          validBoxes = false;
          break;
        }
        moofTrackSamples.push(...samples);
      }
      off += sz;
      if (off === st.size) {
        validBoxes = true;
        break;
      }
    }
  } finally {
    fs.closeSync(fd);
  }

  for (const ms of moofTrackSamples) {
    if (videoTrackIds.size === 0 || videoTrackIds.has(ms.trackId)) {
      videoSampleCount += ms.samples;
    }
  }

  if (!validBoxes || !hasFtyp) {
    return { ok: false, reason: "缺少有效的 ISO BMFF ftyp/box 结构", majorBrand };
  }
  if (!hasMoov || !hasNonEmptyMdat) {
    return { ok: false, reason: "容器不完整（缺少 moov 或非空 mdat 数据区）", majorBrand };
  }
  if (!hasVideoTrack || videoSampleCount <= 0) {
    return { ok: false, reason: "容器中不包含有效视频轨或视频帧样本", majorBrand };
  }

  return {
    ok: true,
    majorBrand,
    isMp4Brand,
    isQuickTimeBrand,
    compatibleVideoTrack,
    videoFourcc,
    videoSampleCount,
  };
}

/**
 * Decode at least 1 real video frame via ffmpeg (-map 0:V:0 skips attached album art).
 */
export function verifyOneVideoFrameDecode(filePath, ffmpegPath) {
  if (!ffmpegPath) return { ok: false, missingFfmpeg: true, reason: "未检测到可用 FFmpeg" };
  try {
    const frame = execFileSync(
      ffmpegPath,
      [
        "-v",
        "error",
        "-nostdin",
        "-i",
        filePath,
        "-map",
        "0:V:0",
        "-frames:v",
        "1",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
      ],
      { timeout: 12_000, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }
    );
    if (!Buffer.isBuffer(frame) || frame.length < 3) {
      return { ok: false, reason: "FFmpeg 未能解码出任何视频像素帧" };
    }
    return { ok: true, decodedBytes: frame.length };
  } catch (err) {
    if (err?.code === "ENOENT") {
      return { ok: false, missingFfmpeg: true, reason: "未检测到可用 FFmpeg" };
    }
    const msg = String(err?.stderr || err?.message || err).trim().slice(0, 180);
    return { ok: false, reason: `视频帧解码失败：${msg || "无有效视频流"}` };
  }
}

/**
 * Probe video stream metadata via ffprobe when available.
 */
export function probeVideoStreams(filePath, ffprobePath) {
  if (!ffprobePath) return null;
  try {
    const out = execFileSync(
      ffprobePath,
      [
        "-v",
        "error",
        "-show_entries",
        "format=format_name:stream=codec_type,codec_name,width,height,disposition",
        "-of",
        "json",
        filePath,
      ],
      { timeout: 10_000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const parsed = JSON.parse(out || "{}");
    const formatName = String(parsed?.format?.format_name || "");
    const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
    const videoStreams = streams.filter(
      (s) => s?.codec_type === "video" && Number(s?.disposition?.attached_pic || 0) !== 1
    );
    return { formatName, videoStreams, streams };
  } catch {
    return { error: true, formatName: "", videoStreams: [], streams: [] };
  }
}

/**
 * Strict MP4 compatibility + decodable video stream validator used before committing MP4 copy shortcuts
 * or transcoded MP4 exports. Rejects QuickTime ProRes (qt  ), truncated ftyp stubs, and audio-only files.
 */
export function inspectMp4Compatibility(filePath, { ffmpegPath = null, ffprobePath = null, requireDecode = true } = {}) {
  const iso = inspectIsoBmffStructure(filePath);
  if (!iso.ok) return { ok: false, reason: iso.reason, majorBrand: iso.majorBrand };
  if (!iso.isMp4Brand) {
    return {
      ok: false,
      reason: `容器品牌为 "${iso.majorBrand}" 而非标准 MP4 品牌（如 isom/mp42）`,
      majorBrand: iso.majorBrand,
    };
  }
  if (!iso.compatibleVideoTrack) {
    return {
      ok: false,
      reason: `视频轨编码（${iso.videoFourcc || "unknown"}）不是标准 MP4 兼容视频编码`,
      majorBrand: iso.majorBrand,
      videoFourcc: iso.videoFourcc,
    };
  }

  let probedCodec = null;
  let width = 0;
  let height = 0;
  if (ffprobePath) {
    const probe = probeVideoStreams(filePath, ffprobePath);
    if (!probe || probe.error) {
      return { ok: false, reason: "ffprobe 无法解析该 MP4 容器" };
    }
    const fmtList = probe.formatName.split(",").map((s) => s.trim().toLowerCase());
    if (!fmtList.includes("mp4")) {
      return { ok: false, reason: `ffprobe 识别格式为 ${probe.formatName}，非 MP4` };
    }
    const compatStream = probe.videoStreams.find(
      (s) =>
        FFPROBE_MP4_VIDEO_CODECS.has(String(s.codec_name || "").toLowerCase()) &&
        Number(s.width) > 0 &&
        Number(s.height) > 0
    );
    if (!compatStream) {
      const found = probe.videoStreams.map((s) => s.codec_name).join(",") || "无视频流";
      return { ok: false, reason: `未检测到 MP4 兼容视频流（检测到：${found}）` };
    }
    probedCodec = String(compatStream.codec_name || "").toLowerCase();
    width = Number(compatStream.width) || 0;
    height = Number(compatStream.height) || 0;
  }

  if (requireDecode) {
    if (!ffmpegPath) {
      return {
        ok: false,
        missingFfmpeg: true,
        reason: "未检测到可用 FFmpeg，无法完成 MP4 首帧实帧解码验收（fail-closed 拒绝放行未经解码校验的视频）",
      };
    }
    const dec = verifyOneVideoFrameDecode(filePath, ffmpegPath);
    if (!dec.ok) return { ok: false, reason: dec.reason };
  }

  return {
    ok: true,
    majorBrand: iso.majorBrand,
    videoCodec: probedCodec || iso.videoFourcc,
    width,
    height,
  };
}

/**
 * Detect container and verify at least one genuinely decodable video frame for gateway-downloaded videos
 * (e.g. custom Veo endpoints that may return MP4, WebM, QuickTime MOV, or invalid/audio-only payloads).
 */
export function verifyGatewayVideoFile(filePath, { ffmpegPath = null, ffprobePath = null } = {}) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, container: "unknown", ext: ".mp4", reason: "文件不存在" };
  }
  const st = fs.statSync(filePath);
  if (!st.isFile() || st.size < 24) {
    return { ok: false, container: "unknown", ext: ".mp4", reason: "返回视频文件过短或为空" };
  }

  const hdr = Buffer.alloc(Math.min(64, st.size));
  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, hdr, 0, hdr.length, 0);
  } finally {
    fs.closeSync(fd);
  }

  const isEbml = hdr.length >= 4 && hdr[0] === 0x1a && hdr[1] === 0x45 && hdr[2] === 0xdf && hdr[3] === 0xa3;
  const isFtyp = hdr.length >= 12 && hdr.toString("ascii", 4, 8) === "ftyp";
  const majorBrand = isFtyp ? hdr.toString("ascii", 8, 12) : "";

  let container = "unknown";
  let ext = ".mp4";
  if (isEbml) {
    container = "webm";
    ext = ".webm";
  } else if (isFtyp) {
    if (majorBrand === "qt  ") {
      container = "mov";
      ext = ".mov";
    } else if (MP4_MAJOR_BRANDS.has(majorBrand)) {
      container = "mp4";
      ext = ".mp4";
    } else {
      container = "isobmff";
      ext = ".mov";
    }
  } else {
    return { ok: false, container: "unknown", ext: ".mp4", reason: "返回内容不是已知的视频容器（MP4/MOV/WebM）" };
  }

  if (isFtyp) {
    const iso = inspectIsoBmffStructure(filePath);
    if (!iso.ok) {
      return { ok: false, container, ext, reason: iso.reason };
    }
  }

  if (ffprobePath) {
    const probe = probeVideoStreams(filePath, ffprobePath);
    if (!probe || probe.error || probe.videoStreams.length === 0) {
      return { ok: false, container, ext, reason: "媒体容器不包含有效视频流（可能为纯音频或损坏文件）" };
    }
  }

  if (!ffmpegPath) {
    return {
      ok: false,
      missingFfmpeg: true,
      container,
      ext,
      reason: "未检测到可用 FFmpeg，无法完成视频首帧实帧解码验收（fail-closed 拒绝放行未经解码校验的网关视频）",
    };
  }
  const dec = verifyOneVideoFrameDecode(filePath, ffmpegPath);
  if (!dec.ok) {
    return { ok: false, container, ext, reason: dec.reason };
  }

  return { ok: true, container, ext };
}
