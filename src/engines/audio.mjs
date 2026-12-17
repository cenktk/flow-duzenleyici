import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { callGeminiModel, extractParts, resolveGeminiConfig } from "./gemini.mjs";
import { inspectMusic, readEditPart, referencePart } from "./music-file.mjs";
import { getEnhancedPath, requireFfmpeg } from "./runtime-env.mjs";

const execFileAsync = promisify(execFile);

export const LYRIA_MODEL = "lyria-4";
export const LEGACY_LYRIA_MODEL = "lyria-3.5";
export const LYRIA_MODELS = [LYRIA_MODEL, LEGACY_LYRIA_MODEL];
export const TTS_MODEL = "gemini-3.8-flash-tts";
export const TRANSCRIBE_MODEL = "gemini-3.8-flash";

export const TTS_VOICES = [
  { id: "Kore", label: "Kore · 沉稳知性" },
  { id: "Puck", label: "Puck · 轻快自然" },
  { id: "Charon", label: "Charon · 低沉磁性" },
  { id: "Aoede", label: "Aoede · 温暖叙事" },
  { id: "Fenrir", label: "Fenrir · 电影预告" },
  { id: "Zephyr", label: "Zephyr · 清亮通透" },
  { id: "Leda", label: "Leda · 柔和松弛" },
  { id: "Orus", label: "Orus · 干练播报" },
];

/**
 * Wrap raw linear PCM (audio/L16 or headerless WAV payload) in a valid 44-byte RIFF/WAVE header
 * so browsers and ffmpeg always play it reliably.
 */
export function ensurePlayableWavBuffer(buffer, mimeType = "audio/wav") {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return { buffer, mimeType };
  const lower = String(mimeType || "").toLowerCase();
  const isRiff =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WAVE";
  if (isRiff) return { buffer, mimeType: "audio/wav" };

  const looksRawPcm =
    lower.includes("l16") ||
    lower.includes("pcm") ||
    (lower.includes("wav") && !isRiff);
  if (!looksRawPcm) return { buffer, mimeType };

  const rateMatch = lower.match(/rate=(\d+)/);
  const chanMatch = lower.match(/channels=(\d+)/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  const numChannels = chanMatch ? Math.max(1, Math.min(2, Number(chanMatch[1]) || 1)) : 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + buffer.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(buffer.length, 40);

  return {
    buffer: Buffer.concat([header, buffer]),
    mimeType: "audio/wav",
  };
}

export function resolveLyriaConfig(pluginConfigPath, model, useGeminiKey = false) {
  if (useGeminiKey && model !== LYRIA_MODEL) throw new Error("仅 Lyria 4 支持单次选择 Gemini API Key。");
  const config = resolveGeminiConfig(pluginConfigPath, { useGeminiKey: useGeminiKey === true });
  if (config.baseUrlInvalid) throw new Error(config.baseUrlWarning || "API 地址不可用。");
  if (useGeminiKey && config.baseUrl !== "https://generativelanguage.googleapis.com")
    throw new Error("仅在已配置 Google 官方接口时可单次使用 Gemini API Key。未发送请求。");
  if (model === LYRIA_MODEL && (config.effectiveAuthMode !== "api_key" || !config.apiKey))
    throw new Error("Lyria 4 需要已开通付费服务的 Gemini API Key。也可以通过 Flow Music 在官网创作后导入。");
  return config;
}

// Keep legacy automation on its original price unless a model is explicitly selected.
export async function runLyriaMusic(pluginConfigPath, {
  model = LEGACY_LYRIA_MODEL, prompt = "", mood = "", bpm, instrumental = true,
  referenceDataUrl, editTrack, projectDir, useGeminiKey = false, signal = null,
}) {
  if (!LYRIA_MODELS.includes(model)) throw new Error("不支持的配乐模型，请选择 Lyria 4 或 3.5。");
  if (typeof prompt !== "string" || !prompt.trim()) throw new Error("请输入配乐描述或修改要求。");
  if (model !== LYRIA_MODEL && (referenceDataUrl != null || editTrack))
    throw new Error("参考音乐和继续修改需要选择 Lyria 4。");
  if (editTrack && referenceDataUrl != null) throw new Error("继续修改和上传参考音乐不能同时使用。");
  const config = resolveLyriaConfig(pluginConfigPath, model, useGeminiKey);

  const parts = [];
  if (editTrack) parts.push(readEditPart(projectDir, editTrack, config.baseUrl));
  else if (referenceDataUrl != null) parts.push(referencePart(referenceDataUrl));
  // An edit instruction must not accidentally change vocals, mood or tempo.
  const text = editTrack ? prompt.trim() : [
    prompt.trim(), mood?.trim() ? `Mood: ${mood.trim()}.` : "",
    bpm ? `Tempo: around ${bpm} BPM.` : "", instrumental ? "Instrumental only, no vocals." : "",
  ].filter(Boolean).join(" ");
  parts.push({ text });

  const json = await callGeminiModel(pluginConfigPath, model, {
    contents: [{ parts }], generationConfig: { responseModalities: ["AUDIO", "TEXT"] },
  }, 360_000, { signal, retry: false, config });

  // The edit signature belongs to the specific audio part, not the text/plan.
  const audio = json.candidates[0]?.content?.parts?.find(p => {
    const inline = p.inlineData ?? p.inline_data;
    return !p.thought && inline?.data && (inline.mimeType ?? inline.mime_type)?.startsWith("audio/");
  });
  if (!audio) {
    const reason = json.candidates[0]?.finishReason || "无音轨";
    throw new Error(`${model} 未返回配乐（${reason}）。请先核对用量，未自动重试。`);
  }
  const inline = audio.inlineData ?? audio.inline_data;
  const bytes = Buffer.from(inline.data, "base64");
  const mime = inline.mimeType ?? inline.mime_type;
  const buffer = model === LEGACY_LYRIA_MODEL && /l16|pcm|wav/i.test(mime)
    ? ensurePlayableWavBuffer(bytes, mime).buffer : bytes;
  const signature = audio.thoughtSignature ?? audio.thought_signature;
  return {
    model, buffer, ...inspectMusic(buffer), endpoint: config.baseUrl,
    signature: model === LYRIA_MODEL && typeof signature === "string" && signature.length <= 9_000_000
      ? signature : null,
    usage: json.usageMetadata || null,
  };
}

/**
 * Generate voiceover narration via Gemini 3.8 Flash TTS.
 * Automatically wraps raw L16/PCM responses in a standard RIFF/WAV header.
 */
export async function runGeminiTts(
  pluginConfigPath,
  { text = "", voiceName = "Kore", stylePrompt = "", signal = null }
) {
  if (!text?.trim()) throw new Error("请输入旁白文稿。");
  const input = stylePrompt?.trim()
    ? `Speak in this style (${stylePrompt.trim()}): ${text.trim()}`
    : text.trim();

  const json = await callGeminiModel(
    pluginConfigPath,
    TTS_MODEL,
    {
      contents: [{ parts: [{ text: input }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName || "Kore",
            },
          },
        },
      },
    },
    90_000,
    { signal }
  );

  const extracted = extractParts(json);
  const audio = extracted.audios[0];
  if (!audio) {
    const detail = extracted.finishReason && extracted.finishReason !== "STOP"
      ? `（finishReason=${extracted.finishReason}）`
      : "";
    throw new Error(`Gemini TTS 未返回语音音频${detail}。`);
  }
  const isMp3 = audio.mimeType.includes("mpeg") || audio.mimeType.includes("mp3");
  const wrapped = isMp3 ? { buffer: audio.buffer, mimeType: audio.mimeType } : ensurePlayableWavBuffer(audio.buffer, audio.mimeType);
  const ext = isMp3 ? ".mp3" : ".wav";
  return {
    buffer: wrapped.buffer,
    mimeType: wrapped.mimeType,
    ext,
    usage: extracted.usage,
  };
}

export function formatSrtTimestamp(rawSec) {
  const sec = Math.max(0, Number(rawSec) || 0);
  const totalMs = Math.round(sec * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const mins = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return `${pad(hours)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function parseSrtTimestamp(raw) {
  const m = String(raw || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0"));
  return h * 3600 + min * 60 + s + ms / 1000;
}

export function parseSrt(srtText) {
  const clean = String(srtText || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!clean) return [];
  const blocks = clean.split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;
    let timeIdx = 0;
    if (/^\d+$/.test(lines[0].trim()) && lines.length >= 3) timeIdx = 1;
    const timeLine = lines[timeIdx];
    const tm = timeLine.match(/^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/);
    if (!tm) continue;
    const startSec = parseSrtTimestamp(tm[1]);
    const endSec = parseSrtTimestamp(tm[2]);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = lines
      .slice(timeIdx + 1)
      .join("\n")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (!text) continue;
    cues.push({ startSec, endSec, text });
  }
  return cues;
}

export function segmentsToSrt(segments) {
  const valid = [];
  let prevEnd = 0;
  for (const seg of Array.isArray(segments) ? segments : []) {
    const text = String(seg?.text || "").trim();
    if (!text) continue;
    let start = Number(seg?.startSec ?? seg?.start ?? prevEnd);
    let end = Number(seg?.endSec ?? seg?.end ?? start + 2.0);
    if (!Number.isFinite(start) || start < 0) start = prevEnd;
    if (!Number.isFinite(end) || end <= start + 0.15) end = start + 1.5;
    if (start < prevEnd) start = prevEnd;
    if (end <= start + 0.1) end = start + 0.8;
    prevEnd = end;
    valid.push({ startSec: Number(start.toFixed(3)), endSec: Number(end.toFixed(3)), text });
  }
  const srtText = valid
    .map((c, idx) => `${idx + 1}\n${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}\n${c.text}`)
    .join("\n\n");
  return { segments: valid, srtText: srtText ? `${srtText}\n` : "" };
}

/**
 * Transcribe spoken audio or video into timestamped SubRip (.srt) captions via Gemini 3.5 Transcribe.
 * Extracts a compact mono 16kHz audio track via FFmpeg when given a video or large audio file.
 */
export async function runMediaTranscribe(
  pluginConfigPath,
  { mediaPath, language = "", prompt = "", signal = null }
) {
  if (!mediaPath || !fs.existsSync(mediaPath) || !fs.statSync(mediaPath).isFile()) {
    throw new Error(`找不到要转写的音视频文件：${mediaPath || "(空)"}`);
  }
  const ext = path.extname(mediaPath).toLowerCase();
  const isAudioExt = [".wav", ".mp3", ".m4a", ".aac", ".ogg", ".flac"].includes(ext);
  const st = fs.statSync(mediaPath);

  let audioPath = mediaPath;
  let audioMime =
    ext === ".mp3"
      ? "audio/mpeg"
      : ext === ".wav"
      ? "audio/wav"
      : ext === ".ogg"
      ? "audio/ogg"
      : ext === ".flac"
      ? "audio/flac"
      : "audio/mp4";
  let tmpDir = null;

  try {
    if (!isAudioExt || st.size > 12 * 1024 * 1024) {
      const ffmpegBin = requireFfmpeg("视频音轨提取与转写");
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-transcribe-"));
      const extractedAudio = path.join(tmpDir, "speech_16k.m4a");
      try {
        await execFileAsync(
          ffmpegBin,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            mediaPath,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "aac",
            "-b:a",
            "64k",
            extractedAudio,
          ],
          { timeout: 90_000, signal: signal || undefined, env: { ...process.env, PATH: getEnhancedPath() } }
        );
      } catch (err) {
        const msg = err?.stderr || err?.message || String(err);
        throw new Error(`提取音轨失败（该视频可能不包含音轨）：${String(msg).slice(0, 220)}`);
      }
      if (!fs.existsSync(extractedAudio) || fs.statSync(extractedAudio).size < 256) {
        throw new Error("未能从视频中提取到有效音轨（该视频可能为静音视频）。");
      }
      audioPath = extractedAudio;
      audioMime = "audio/mp4";
    }

    const audioBuf = fs.readFileSync(audioPath);
    if (audioBuf.length > 24 * 1024 * 1024) {
      throw new Error(`提取后的音频体积（${(audioBuf.length / 1024 / 1024).toFixed(1)} MB）超过 24 MB 单次转写上限，请先分段裁剪后再转写。`);
    }

    const langHint = language?.trim()
      ? `The primary language or target caption language is: ${language.trim()}.`
      : "Preserve the original spoken language accurately (support Chinese, English, and mixed bilingual speech).";
    const extraHint = prompt?.trim() ? ` Domain terms / style note: ${prompt.trim()}.` : "";

    const json = await callGeminiModel(
      pluginConfigPath,
      TRANSCRIBE_MODEL,
      {
        contents: [
          {
            parts: [
              { inlineData: { mimeType: audioMime, data: audioBuf.toString("base64") } },
              {
                text: [
                  "Transcribe all spoken speech in this audio with accurate timestamps for video subtitles.",
                  langHint,
                  extraHint,
                  "Return ONLY valid JSON with this exact structure:",
                  '{"language":"zh-CN or en","fullText":"full transcript","segments":[{"startSec":0.0,"endSec":2.4,"text":"short natural subtitle line"}]}',
                  "Keep each subtitle segment concise (1–2 lines, ~12–22 CJK chars or ~6–12 English words) and aligned tightly to actual speech timing. If there is only ambient sound/music and no spoken words, return an empty segments array [].",
                ]
                  .filter(Boolean)
                  .join(" "),
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      },
      120_000,
      { signal }
    );

    const extracted = extractParts(json);
    const rawText = String(extracted.text || "").trim();
    if (!rawText) {
      throw new Error(`Gemini 3.8 Flash 未返回字幕转写内容（finishReason=${extracted.finishReason || "UNKNOWN"}）。`);
    }

    let parsed = null;
    try {
      const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      parsed = JSON.parse(cleanedJson);
    } catch {}

    let normalizedSegments = [];
    let detectedLang = language?.trim() || "";
    let fullText = "";

    if (parsed && Array.isArray(parsed.segments)) {
      detectedLang = String(parsed.language || detectedLang || "");
      fullText = String(parsed.fullText || "");
      normalizedSegments = parsed.segments;
    } else if (Array.isArray(parsed)) {
      normalizedSegments = parsed;
    } else {
      const parsedSrt = parseSrt(rawText);
      if (parsedSrt.length > 0) {
        normalizedSegments = parsedSrt;
      } else {
        fullText = rawText;
        normalizedSegments = [{ startSec: 0, endSec: 3.0, text: rawText.slice(0, 120) }];
      }
    }

    const { segments, srtText } = segmentsToSrt(normalizedSegments);
    if (!fullText && segments.length > 0) {
      fullText = segments.map((s) => s.text).join(" ");
    }

    return {
      model: TRANSCRIBE_MODEL,
      language: detectedLang || "auto",
      fullText,
      segments,
      srtText,
      usage: extracted.usage,
    };
  } finally {
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
    }
  }
}
