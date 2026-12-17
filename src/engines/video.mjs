import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { callGeminiModel, extractParts, resolveGeminiConfig } from "./gemini.mjs";
import { getMimeByPath } from "./png-inspect.mjs";
import { renderKineticClip, renderParallaxVideo } from "./compositor.mjs";
import { proxyFetch } from "./http.mjs";
import { getRuntimeHealth, refreshRuntimeHealth } from "./runtime-env.mjs";
import { verifyGatewayVideoFile } from "./media-verify.mjs";
import {
  buildVertexInteractionsUrl,
  buildVertexModelUrl,
  DEFAULT_VERTEX_LOCATION,
  DEFAULT_VERTEX_VEO_LOCATION,
  DEFAULT_VERTEX_VEO_MODEL,
  getVertexAccessToken,
} from "./vertex-auth.mjs";
import { assertAndRecordSpend } from "./spend-guard.mjs";

export const DEFAULT_OMNI_VIDEO_MODEL = "gemini-omni-1.2-flash";
const MAX_INLINE_VIDEO_INPUT_BYTES = 24 * 1024 * 1024;
const MAX_OMNI_REF_IMAGES = 6;
const RETIRED_VEO_PREVIEW_RE = /^veo-3\.1-(?:fast-|lite-)?generate-preview$/i;

async function sleep(ms, signal = null) {
  if (signal?.aborted) {
    const e = new Error("任务已取消");
    e.name = "AbortError";
    throw e;
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(t);
      const e = new Error("任务已取消");
      e.name = "AbortError";
      reject(e);
    };
    const t = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

function clampVeoDuration(raw) {
  const n = Number(raw) || 6;
  if (n <= 5) return 4;
  if (n >= 7) return 8;
  return 6;
}

function clampOmniDuration(raw, { maxSec = 15, fallback = 5 } = {}) {
  const n = Math.round(Number(raw) || fallback);
  return Math.max(3, Math.min(maxSec, n));
}

function normalizeOmniResolution(raw) {
  const s = String(raw || "720p").trim().toLowerCase();
  if (s === "360p" || s === "720p" || s === "1080p" || s === "4k") return s;
  return "720p";
}

function assertFreshFfmpegAvailable(contextLabel) {
  const rh = refreshRuntimeHealth();
  if (!rh?.ffmpegPath || !fs.existsSync(rh.ffmpegPath)) {
    const err = new Error(
      `未检测到可用 FFmpeg：${contextLabel}，已在调用 AI 模型前中止以免产生无效计费，请先安装 FFmpeg（brew install ffmpeg）。`
    );
    err.code = "MISSING_FFMPEG";
    throw err;
  }
  return rh;
}

function getVideoMimeByPath(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  return "video/mp4";
}

function isLoopbackHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]";
}

function extractVideoFromInteraction(obj) {
  if (!obj || typeof obj !== "object") return { data: null, uri: null, mimeType: "video/mp4", textNote: "" };
  const textNotes = [];
  let found = null;

  const inspectContentList = (list) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      if (item.type === "text" && typeof item.text === "string" && item.text.trim()) {
        textNotes.push(item.text.trim());
      }
      const mime = String(item.mime_type || item.mimeType || "").toLowerCase();
      const isVid = item.type === "video" || mime.includes("video");
      if (isVid && !found) {
        const data = typeof item.data === "string" && item.data.trim() ? item.data.trim() : null;
        const uri =
          (typeof item.uri === "string" && item.uri.trim()) ||
          (typeof item.file_uri === "string" && item.file_uri.trim()) ||
          (typeof item.video_uri === "string" && item.video_uri.trim()) ||
          null;
        if (data || uri) {
          found = { data, uri, mimeType: mime || "video/mp4" };
        }
      }
    }
  };

  // Primary live REST format: steps[] -> latest model_output -> content[]
  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i];
      if (!step || typeof step !== "object") continue;
      if (step.type === "model_output" || step.role === "model") {
        inspectContentList(step.content || step.outputs || step.parts);
        if (found) break;
      }
    }
  }

  // Fallback SDK/alternate shapes: outputs[] / output[] / output_video
  if (!found && Array.isArray(obj.outputs)) inspectContentList(obj.outputs);
  if (!found && Array.isArray(obj.output)) inspectContentList(obj.output);
  if (!found && obj.output_video && typeof obj.output_video === "object") {
    const ov = obj.output_video;
    if (ov.data || ov.uri) {
      found = {
        data: ov.data || null,
        uri: ov.uri || null,
        mimeType: ov.mime_type || ov.mimeType || "video/mp4",
      };
    }
  }

  return {
    data: found?.data || null,
    uri: found?.uri || null,
    mimeType: found?.mimeType || "video/mp4",
    textNote: textNotes.join("\n"),
  };
}

async function downloadAndVerifyRemoteVideo({
  videoB64 = null,
  videoUri = null,
  baseUrl,
  apiKey = "",
  authHeaders = null,
  outPath,
  providerLabel,
  opId,
  signal = null,
}) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpDownloadPath = `${outPath}.dl.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  let finalOutPath = outPath;
  try {
    if (videoB64) {
      fs.writeFileSync(tmpDownloadPath, Buffer.from(videoB64, "base64"));
    } else if (videoUri) {
      const parsedUri = new URL(videoUri);
      const parsedBase = new URL(baseUrl);
      const allowLoopbackHttp =
        parsedBase.protocol === "http:" &&
        isLoopbackHost(parsedBase.hostname) &&
        parsedUri.protocol === "http:" &&
        parsedUri.origin === parsedBase.origin;
      if (parsedUri.protocol !== "https:" && !allowLoopbackHttp) {
        throw new Error(`安全拦截：${providerLabel} 返回的下载链接非 HTTPS（${parsedUri.protocol}）。`);
      }
      const sameOrigin = parsedUri.origin === parsedBase.origin;
      const baseHostEsc = parsedBase.hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const allowedMediaHostRe = new RegExp(
        `^(?:${baseHostEsc}|(?:[a-z0-9-]+\\.)*(?:googleapis\\.com|googleusercontent\\.com|google\\.com|gstatic\\.com))$`,
        "i"
      );
      if (!allowedMediaHostRe.test(parsedUri.hostname)) {
        throw new Error(`安全拦截：${providerLabel} 返回的跨源下载地址不在受信域名列表内（${parsedUri.hostname}）。`);
      }
      const dlUrl =
        sameOrigin && !videoUri.includes("alt=media")
          ? videoUri.includes("?")
            ? `${videoUri}&alt=media`
            : `${videoUri}?alt=media`
          : videoUri;
      const dlHeaders = sameOrigin
        ? authHeaders || (apiKey ? { "x-goog-api-key": apiKey } : {})
        : {};
      const dlRes = await proxyFetch(dlUrl, {
        headers: dlHeaders,
        timeoutMs: 180_000,
        maxBytes: 250 * 1024 * 1024,
        httpsOnly: !allowLoopbackHttp,
        allowedHostPattern: allowedMediaHostRe,
        signal,
      });
      if (!dlRes.ok) throw new Error(`下载 ${providerLabel} 视频失败 (HTTP ${dlRes.status})`);
      fs.writeFileSync(tmpDownloadPath, dlRes.buffer);
    } else {
      throw new Error(`${providerLabel} 完成但未返回可下载的视频数据（任务 ID：${opId}）。`);
    }

    const rh = getRuntimeHealth();
    const verified = verifyGatewayVideoFile(tmpDownloadPath, {
      ffmpegPath: rh?.ffmpegPath || null,
      ffprobePath: rh?.ffprobePath || null,
    });
    if (!verified.ok) {
      throw new Error(`${providerLabel} 返回的媒体文件未通过可解码视频校验（${verified.reason}），已中止写入工程。`);
    }
    const reqExt = path.extname(outPath).toLowerCase();
    if (verified.ext && verified.ext !== reqExt) {
      finalOutPath = `${outPath.slice(0, outPath.length - reqExt.length)}${verified.ext}`;
    }
    fs.renameSync(tmpDownloadPath, finalOutPath);
    return finalOutPath;
  } catch (err) {
    try {
      if (fs.existsSync(tmpDownloadPath)) fs.unlinkSync(tmpDownloadPath);
    } catch {}
    throw err;
  }
}

/**
 * Provider 0 (Primary Official Google Flow Engine):
 * Gemini Omni 1.2 Flash via Gemini Interactions API (/v1beta/interactions).
 * Supports Text-to-Video (3-15s, native stereo audio), Frames-to-Video (start/end interpolation),
 * Ingredients-to-Video (up to 6 reference images), Video Extend (3-10s multi-turn), and Conversational Video Edit!
 */
export async function runOmniVideo(
  pluginConfigPath,
  {
    operation = "generate",
    prompt = "",
    startImagePath = null,
    endImagePath = null,
    ingredients = [],
    previousInteractionId = null,
    sourceVideoPath = null,
    aspectRatio = "16:9",
    durationSeconds = 5,
    resolution = "720p",
    outPath,
    signal = null,
    onProgress = null,
  }
) {
  const cfg = resolveGeminiConfig(pluginConfigPath);
  if (cfg.baseUrlInvalid || !cfg.baseUrl) {
    throw new Error(
      cfg.baseUrlWarning ||
        "安全拦截：当前配置的 API Base URL 无效（非本机需 HTTPS），已停止发送 Gemini 凭据。"
    );
  }
  const useVertex = cfg.effectiveAuthMode === "vertex_adc";
  if (useVertex) {
    if (!cfg.vertexStatus?.ready) {
      throw new Error(
        cfg.vertexStatus?.warning ||
          "Vertex AI 尚未就绪，请在「AI 生成服务」连接 Vertex AI (ADC) 并配置 Project ID。"
      );
    }
  } else if (!cfg.apiKey) {
    throw new Error("未配置 GEMINI_API_KEY 或 Google OAuth (Vertex ADC)。请在右上角「API 设置」完成配置后即可直接调用 Gemini Omni 1.2 Flash 原生视频引擎。");
  }

  // Freshly verify FFmpeg binary BEFORE submitting any billable remote generation request!
  assertFreshFfmpegAvailable("Gemini Omni 1.2 Flash 视频验收需要本地 FFmpeg 实帧解码");

  const op = operation === "extend" || operation === "edit" ? operation : "generate";
  const model = String(cfg.omniVideoModel || DEFAULT_OMNI_VIDEO_MODEL).trim() || DEFAULT_OMNI_VIDEO_MODEL;
  assertAndRecordSpend(pluginConfigPath, { model, operation: "video" });
  const normRes = normalizeOmniResolution(resolution);
  const normAr = aspectRatio === "9:16" ? "9:16" : "16:9";
  const prevId = typeof previousInteractionId === "string" && previousInteractionId.trim() ? previousInteractionId.trim() : null;

  const hasStart = Boolean(startImagePath && fs.existsSync(startImagePath) && fs.statSync(startImagePath).isFile());
  const hasEnd = Boolean(endImagePath && fs.existsSync(endImagePath) && fs.statSync(endImagePath).isFile());
  const hasSourceVideo = Boolean(sourceVideoPath && fs.existsSync(sourceVideoPath) && fs.statSync(sourceVideoPath).isFile());

  const maxDur = op === "extend" || (op === "generate" && hasStart && hasEnd) ? 10 : 15;
  const clampedDur = clampOmniDuration(durationSeconds, { maxSec: maxDur, fallback: op === "extend" ? 5 : 5 });

  const inputParts = [];
  const promptNotes = [];

  const appendImagePart = (imgPath) => {
    const buf = fs.readFileSync(imgPath);
    inputParts.push({
      type: "image",
      mime_type: getMimeByPath(imgPath),
      data: buf.toString("base64"),
    });
  };

  const validIngredients = (Array.isArray(ingredients) ? ingredients : []).filter(
    (ing) => ing?.path && fs.existsSync(ing.path) && fs.statSync(ing.path).isFile()
  );

  if (op === "extend" || op === "edit") {
    if (!prevId && !hasSourceVideo) {
      throw new Error(
        op === "extend"
          ? "视频延长（extend）需要指定已有镜头的 clipId / previousInteractionId，或提供本地 sourceVideoPath。"
          : "对话改视频（edit）需要指定已有镜头的 clipId / previousInteractionId，或提供本地 sourceVideoPath。"
      );
    }
    if (op === "edit" && !String(prompt || "").trim()) {
      throw new Error("对话改视频（edit）必须填写修改指令 prompt（例如：把背景换成雨夜霓虹，保持主角动作不变）。");
    }
    if (!prevId && hasSourceVideo) {
      const st = fs.statSync(sourceVideoPath);
      if (st.size > MAX_INLINE_VIDEO_INPUT_BYTES) {
        throw new Error(
          `本地源视频体积（${(st.size / 1024 / 1024).toFixed(1)} MB）超过 24 MB 内联输入上限；建议优先选择 Omni 工程内已生成的镜头（使用 previousInteractionId 零上传续写/编辑）或先裁剪压缩。`
        );
      }
      inputParts.push({
        type: "video",
        mime_type: getVideoMimeByPath(sourceVideoPath),
        data: fs.readFileSync(sourceVideoPath).toString("base64"),
      });
    }
    const maxRefs = op === "extend" ? 3 : 5;
    const chosenRefs = validIngredients.slice(0, maxRefs);
    if (chosenRefs.length > 0) {
      const refLabels = [];
      chosenRefs.forEach((ing, idx) => {
        appendImagePart(ing.path);
        refLabels.push(`Reference #${idx + 1} (${ing.role || "reference"}: ${ing.name || path.basename(ing.path)})`);
      });
      promptNotes.push(`Keep visual consistency with the provided reference images: ${refLabels.join("; ")}.`);
    }
    const userText = String(prompt || "").trim();
    const coreInstruction =
      op === "extend"
        ? userText
          ? `Continue and seamlessly extend the previous video from its ending frames, matching subject continuity, camera motion, lighting, and synchronized native audio. Continuation direction: ${userText}`
          : "Continue and seamlessly extend the previous video from its ending frames with natural motion, lighting continuity, and synchronized native audio."
        : `Edit the video according to this instruction while faithfully preserving original framing, subject identity, and motion timing unless explicitly changed: ${userText}`;
    inputParts.push({
      type: "text",
      text: [coreInstruction, ...promptNotes].join(" "),
    });
  } else {
    // op === "generate": T2V / Frames-to-Video / Ingredients-to-Video
    if (!hasStart && !String(prompt || "").trim()) {
      throw new Error("请提供视频画面描述 prompt，或指定起始帧图片 startImagePath。");
    }
    let imageSlotsUsed = 0;
    if (hasStart) {
      appendImagePart(startImagePath);
      imageSlotsUsed++;
    }
    if (hasEnd) {
      appendImagePart(endImagePath);
      imageSlotsUsed++;
    }
    const remainingSlots = Math.max(0, MAX_OMNI_REF_IMAGES - imageSlotsUsed);
    const chosenRefs = validIngredients.slice(0, remainingSlots);
    const refLabels = [];
    chosenRefs.forEach((ing, idx) => {
      appendImagePart(ing.path);
      refLabels.push(`Reference #${idx + 1} (${ing.role || "reference"}: ${ing.name || path.basename(ing.path)})`);
    });

    if (hasStart && hasEnd) {
      promptNotes.push(
        "The first provided image is the exact opening frame and the second provided image is the exact closing frame; animate a smooth, physically plausible transition connecting them with matching native audio."
      );
    } else if (hasStart) {
      promptNotes.push("Animate naturally forward from the first provided opening frame with smooth cinematic motion and synchronized native audio.");
    }
    if (refLabels.length > 0) {
      promptNotes.push(`Preserve exact character, object, and visual style consistency from the additional reference images: ${refLabels.join("; ")}.`);
    }
    const userText = String(prompt || "").trim() || "Smooth cinematic camera motion with natural lighting and synchronized ambient audio.";
    inputParts.push({
      type: "text",
      text: [userText, ...promptNotes].join(" "),
    });
  }

  const body = {
    model,
    background: true,
    store: true,
    input: inputParts,
    response_format: {
      type: "video",
      duration: `${clampedDur}s`,
      resolution: normRes,
      aspect_ratio: normAr,
    },
  };
  if (prevId && (op === "extend" || op === "edit")) {
    body.previous_interaction_id = prevId;
  }

  const opLabel = op === "extend" ? "续写延长" : op === "edit" ? "对话精修" : "视频生成";
  const vertexInteractionsLoc = ["global", "us", "eu"].includes(String(cfg.vertexLocation || "").toLowerCase())
    ? String(cfg.vertexLocation).toLowerCase()
    : "global";
  const initUrl = useVertex
    ? buildVertexInteractionsUrl({
        projectId: cfg.vertexProject,
        location: vertexInteractionsLoc,
        customBaseUrl: cfg.hasCustomBaseUrl ? cfg.baseUrl : "",
      })
    : `${cfg.baseUrl}/v1beta/interactions`;
  const effectiveBaseOrigin = new URL(initUrl).origin;
  const buildAuthHeaders = async () => {
    if (!useVertex) return { "x-goog-api-key": cfg.apiKey };
    const tok = await getVertexAccessToken({ signal });
    const quotaProj = tok.quotaProjectId || cfg.vertexProject;
    return {
      Authorization: `Bearer ${tok.accessToken}`,
      ...(quotaProj ? { "x-goog-user-project": quotaProj } : {}),
    };
  };

  onProgress?.({ progress: 8, total: 100, message: `提交 Gemini Omni 1.2 Flash ${opLabel}任务 (${clampedDur}s · ${normRes})…` });

  const initRes = await proxyFetch(initUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await buildAuthHeaders()),
    },
    body: JSON.stringify(body),
    timeoutMs: 120_000,
    maxBytes: 250 * 1024 * 1024,
    signal,
  });

  const initText = initRes.text();
  let interaction = null;
  try {
    interaction = JSON.parse(initText);
  } catch {}

  if (!initRes.ok) {
    const msg = interaction?.error?.message || initText.slice(0, 320);
    throw new Error(`Gemini Omni 1.2 Flash (${model}) 返回 HTTP ${initRes.status}: ${msg}`);
  }

  const interactionId = interaction?.id;
  if (!interactionId) {
    throw new Error(`Gemini Omni 1.2 Flash 未返回交互任务 ID（响应：${initText.slice(0, 200)}）。`);
  }

  const pollUrl = interactionId.startsWith("projects/")
    ? `${effectiveBaseOrigin}/v1beta1/${interactionId}`
    : `${initUrl}/${encodeURIComponent(interactionId)}`;
  const startedAt = Date.now();
  const deadline = startedAt + 360_000;
  let finalObj = interaction;
  let transientErrors = 0;

  while (true) {
    const st = String(finalObj?.status || finalObj?.state || "").toLowerCase();
    if (st === "completed") break;
    if (st === "failed" || st === "cancelled" || st === "requires_action") {
      const errDetail = finalObj?.error?.message || (finalObj?.error ? JSON.stringify(finalObj.error) : st);
      throw new Error(`Gemini Omni 1.2 Flash 任务中止（status=${st}，ID=${interactionId}）：${errDetail}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`Gemini Omni 1.2 Flash 视频生成超时（>6 分钟，ID：${interactionId}）。请勿立刻重复提交以免重复计费。`);
    }

    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    const estPct = Math.min(90, 14 + Math.round((elapsedSec / 60) * 74));
    onProgress?.({ progress: estPct, total: 100, message: `Gemini Omni 1.2 Flash 渲染音画中（已等待 ${elapsedSec}s）…` });

    await sleep(4000, signal);

    let pRes;
    try {
      pRes = await proxyFetch(pollUrl, {
        headers: await buildAuthHeaders(),
        timeoutMs: 90_000,
        maxBytes: 250 * 1024 * 1024,
        signal,
      });
    } catch (err) {
      if (err?.name === "AbortError" && signal?.aborted) throw err;
      transientErrors++;
      if (transientErrors > 5) {
        throw new Error(`Gemini Omni 1.2 Flash 轮询连续网络异常（ID：${interactionId}）：${err?.message || err}`);
      }
      await sleep(Math.min(12_000, 2000 * transientErrors), signal);
      continue;
    }

    const pText = pRes.text();
    let parsed = null;
    try {
      parsed = JSON.parse(pText);
    } catch {}

    if (!pRes.ok || !parsed) {
      if ([429, 500, 502, 503, 504].includes(pRes.status) || !parsed) {
        transientErrors++;
        if (transientErrors > 5) {
          throw new Error(`Gemini Omni 1.2 Flash 轮询异常 HTTP ${pRes.status}（ID：${interactionId}）：${pText.slice(0, 200)}`);
        }
        await sleep(Math.min(12_000, 2000 * transientErrors), signal);
        continue;
      }
      throw new Error(
        `Gemini Omni 1.2 Flash 轮询失败 HTTP ${pRes.status}（ID：${interactionId}）：${parsed?.error?.message || pText.slice(0, 240)}`
      );
    }

    transientErrors = 0;
    finalObj = parsed;
  }

  const extracted = extractVideoFromInteraction(finalObj);
  onProgress?.({ progress: 94, total: 100, message: "正在校验并保存 Gemini Omni 1.2 Flash 视频成片…" });

  const finalOutPath = await downloadAndVerifyRemoteVideo({
    videoB64: extracted.data,
    videoUri: extracted.uri,
    baseUrl: effectiveBaseOrigin,
    apiKey: useVertex ? "" : cfg.apiKey,
    authHeaders: await buildAuthHeaders(),
    outPath,
    providerLabel: "Gemini Omni 1.2 Flash",
    opId: interactionId,
    signal,
  });

  return {
    provider: "omni",
    operation: op,
    model,
    interactionId,
    previousInteractionId: prevId,
    outPath: finalOutPath,
    keyframePath: hasStart ? startImagePath : null,
    durationSec: clampedDur,
    resolution: normRes,
    aspectRatio: normAr,
    hasNativeAudio: true,
    textNote: extracted.textNote || "",
    usage: finalObj.usage || null,
  };
}

/**
 * Provider 1 (Optional Custom Gateway): Veo-compatible :predictLongRunning endpoint.
 * Note: Google retired veo-3.1-*-preview on the Gemini Developer API on 2026-10-22;
 * users with a custom Vertex/enterprise-compatible gateway can configure veoModel explicitly.
 */
async function runVeoVideo(
  pluginConfigPath,
  {
    prompt = "",
    startImagePath = null,
    endImagePath = null,
    aspectRatio = "16:9",
    durationSeconds = 6,
    resolution = "720p",
    outPath,
    signal = null,
    onProgress = null,
  }
) {
  const cfg = resolveGeminiConfig(pluginConfigPath);
  if (cfg.baseUrlInvalid || !cfg.baseUrl) {
    throw new Error(
      cfg.baseUrlWarning ||
        "安全拦截：当前配置的 API Base URL 无效（非本机需 HTTPS），已停止发送 Veo 凭据。"
    );
  }
  const useVertex = cfg.effectiveAuthMode === "vertex_adc";
  const model =
    String(cfg.veoModel || "").trim() || (useVertex ? DEFAULT_VERTEX_VEO_MODEL : "");
  if (!model || RETIRED_VEO_PREVIEW_RE.test(model)) {
    throw new Error(
      "Google Gemini Developer API 已于 2026-10-22 下线 veo-3.1-*-preview 预览模型，请改用原生内置的 Gemini Omni 1.2 Flash（provider='omni'），或在「API 设置」切换到 Google OAuth (Vertex AI) 直连官方 Veo 3.1 GA（veo-3.1-generate-001）。"
    );
  }
  const key = cfg.veoApiKey || cfg.apiKey;
  if (useVertex) {
    if (!cfg.vertexStatus?.ready) {
      throw new Error(
        cfg.vertexStatus?.warning ||
          "Vertex AI 尚未就绪，请在「AI 生成服务」连接 Vertex AI (ADC) 并填写 Project ID。"
      );
    }
  } else if (!key) {
    throw new Error("未配置 Veo / Gemini API Key。");
  }
  // Freshly verify FFmpeg binary BEFORE submitting any potentially billable remote Veo generation request,
  // because gateway output acceptance strictly requires local 1-frame real video decoding!
  assertFreshFfmpegAvailable("Veo 网关视频验收需要本地 FFmpeg 实帧解码");
  assertAndRecordSpend(pluginConfigPath, { model, operation: "video" });
  const instance = { prompt: prompt?.trim() || "Smooth cinematic camera motion" };

  if (startImagePath && fs.existsSync(startImagePath)) {
    instance.image = {
      bytesBase64Encoded: fs.readFileSync(startImagePath).toString("base64"),
      mimeType: getMimeByPath(startImagePath),
    };
  }
  if (endImagePath && fs.existsSync(endImagePath)) {
    instance.lastFrame = {
      bytesBase64Encoded: fs.readFileSync(endImagePath).toString("base64"),
      mimeType: getMimeByPath(endImagePath),
    };
  }

  const resolvedRes = resolution === "1080p" ? "1080p" : "720p";
  // Veo API requires 8s duration for 1080p output or when an end keyframe (lastFrame) is specified
  const clampedDur = resolvedRes === "1080p" || instance.lastFrame ? 8 : clampVeoDuration(durationSeconds);
  const parameters = {
    aspectRatio: aspectRatio === "9:16" ? "9:16" : "16:9",
    durationSeconds: clampedDur,
    resolution: resolvedRes,
    ...(useVertex ? { sampleCount: 1 } : {}),
  };

  const veoLocation =
    cfg.vertexLocation && cfg.vertexLocation !== "global"
      ? cfg.vertexLocation
      : DEFAULT_VERTEX_VEO_LOCATION;
  const initUrl = useVertex
    ? buildVertexModelUrl({
        projectId: cfg.vertexProject,
        location: veoLocation,
        model,
        method: "predictLongRunning",
        apiVersion: "v1",
        customBaseUrl: cfg.hasCustomBaseUrl ? cfg.baseUrl : "",
      })
    : `${cfg.baseUrl}/v1beta/models/${model}:predictLongRunning`;
  const effectiveBaseOrigin = new URL(initUrl).origin;
  const buildVeoAuthHeaders = async () => {
    if (!useVertex) return { "x-goog-api-key": key };
    const tok = await getVertexAccessToken({ signal });
    const quotaProj = tok.quotaProjectId || cfg.vertexProject;
    return {
      Authorization: `Bearer ${tok.accessToken}`,
      ...(quotaProj ? { "x-goog-user-project": quotaProj } : {}),
    };
  };

  onProgress?.({ progress: 5, total: 100, message: `提交 ${useVertex ? "Vertex Veo GA" : "Veo"} (${model}) 任务…` });

  const initRes = await proxyFetch(initUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await buildVeoAuthHeaders()),
    },
    body: JSON.stringify({ instances: [instance], parameters }),
    timeoutMs: 120_000,
    signal,
  });

  const initText = initRes.text();
  let op = null;
  try {
    op = JSON.parse(initText);
  } catch {}

  if (!initRes.ok) {
    const msg = op?.error?.message || initText.slice(0, 320);
    throw new Error(
      `Veo API (${model}) 返回 HTTP ${initRes.status}: ${msg}（提示：可切换至原生 Gemini Omni 1.2 Flash 或检查 Vertex AI 项目权限/计费状态）`
    );
  }

  const opName = op?.name;
  if (!opName) throw new Error("Veo 未返回异步任务 ID。");

  // Vertex AI Veo polls via POST :fetchPredictOperation; Gemini-compatible gateway polls via GET /v1beta/{opName}
  const fetchOpUrl = useVertex
    ? buildVertexModelUrl({
        projectId: cfg.vertexProject,
        location: veoLocation,
        model,
        method: "fetchPredictOperation",
        apiVersion: "v1",
        customBaseUrl: cfg.hasCustomBaseUrl ? cfg.baseUrl : "",
      })
    : `${cfg.baseUrl}/v1beta/${opName}`;
  const startedAt = Date.now();
  const deadline = startedAt + 360_000;
  let finalOp = op;
  let transientErrors = 0;

  while (!finalOp.done) {
    if (Date.now() > deadline) {
      throw new Error(`Veo 视频生成超时（>6 分钟，云端任务 ID：${opName}）。请勿立刻重复提交以免重复计费。`);
    }
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    const estPct = Math.min(90, 12 + Math.round((elapsedSec / 180) * 78));
    onProgress?.({ progress: estPct, total: 100, message: `Veo 云端渲染中（已等待 ${elapsedSec}s）…` });

    await sleep(5000, signal);

    let pRes;
    try {
      pRes = useVertex
        ? await proxyFetch(fetchOpUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(await buildVeoAuthHeaders()),
            },
            body: JSON.stringify({ operationName: opName }),
            timeoutMs: 90_000,
            maxBytes: 250 * 1024 * 1024,
            signal,
          })
        : await proxyFetch(fetchOpUrl, {
            headers: await buildVeoAuthHeaders(),
            timeoutMs: 60_000,
            signal,
          });
    } catch (err) {
      if (err?.name === "AbortError" && signal?.aborted) throw err;
      transientErrors++;
      if (transientErrors > 5) {
        throw new Error(`Veo 轮询连续网络异常（任务 ID：${opName}）：${err?.message || err}`);
      }
      await sleep(Math.min(12_000, 2000 * transientErrors), signal);
      continue;
    }

    const pText = pRes.text();
    let parsed = null;
    try {
      parsed = JSON.parse(pText);
    } catch {}

    if (!pRes.ok || !parsed) {
      if ([429, 500, 502, 503, 504].includes(pRes.status) || !parsed) {
        transientErrors++;
        if (transientErrors > 5) {
          throw new Error(
            `Veo 轮询返回异常 HTTP ${pRes.status}（任务 ID：${opName}）：${pText.slice(0, 200)}`
          );
        }
        await sleep(Math.min(12_000, 2000 * transientErrors), signal);
        continue;
      }
      throw new Error(
        `Veo 轮询失败 HTTP ${pRes.status}（任务 ID：${opName}）：${parsed?.error?.message || pText.slice(0, 240)}`
      );
    }

    transientErrors = 0;
    finalOp = parsed;
    if (finalOp.error) {
      throw new Error(`Veo 任务失败（${opName}）：${finalOp.error.message || JSON.stringify(finalOp.error)}`);
    }
  }

  const sample =
    finalOp.response?.generateVideoResponse?.generatedSamples?.[0] ||
    finalOp.response?.generatedSamples?.[0] ||
    finalOp.response?.videos?.[0] ||
    finalOp.response?.predictions?.[0];

  const videoUri = sample?.video?.uri || sample?.uri;
  const videoB64 = sample?.video?.bytesBase64Encoded || sample?.bytesBase64Encoded;

  onProgress?.({ progress: 94, total: 100, message: "正在下载 Veo 视频成片…" });
  const finalOutPath = await downloadAndVerifyRemoteVideo({
    videoB64,
    videoUri,
    baseUrl: effectiveBaseOrigin,
    apiKey: useVertex ? "" : key,
    authHeaders: await buildVeoAuthHeaders(),
    outPath,
    providerLabel: useVertex ? "Vertex Veo GA" : "Veo 网关",
    opId: opName,
    signal,
  });

  return {
    provider: "veo",
    operation: "generate",
    model,
    operationName: opName,
    outPath: finalOutPath,
    durationSec: clampedDur,
    resolution: resolvedRes,
    aspectRatio: parameters.aspectRatio,
    hasNativeAudio: false,
  };
}

/**
 * OpenAI Sora API (sora-2 / api.openai.com/v1/videos) was officially discontinued on 2026-09-24.
 * Reject explicitly with an actionable migration message so callers never hit a dead endpoint.
 */
async function rejectRetiredSora() {
  throw new Error(
    "OpenAI Sora API（sora-2 / v1/videos）已于 2026-09-24 正式停服，Craft Flow 已将其移除。请改用内置 Gemini Omni 1.2 Flash（provider='omni'）或本地 Kinetic 运镜引擎。"
  );
}

/**
 * Provider 3: Local Kinetic / 2.5D Motion Engine (zero video token cost, instant offline preview).
 */
async function runKineticVideo(
  pluginConfigPath,
  {
    project = null,
    prompt = "",
    startImagePath = null,
    aspectRatio = "16:9",
    durationSeconds = 4,
    motion = "orbit",
    fps = 30,
    outPath,
    workDir,
    signal = null,
    onProgress = null,
  }
) {
  const w = aspectRatio === "9:16" ? 720 : aspectRatio === "1:1" ? 1024 : 1280;
  const h = aspectRatio === "9:16" ? 1280 : aspectRatio === "1:1" ? 1024 : 720;
  const dur = Math.max(2, Math.min(12, Number(durationSeconds) || 4));

  if (!startImagePath && project && Array.isArray(project.layers) && project.layers.filter((l) => l.visible).length >= 2) {
    onProgress?.({ progress: 30, total: 100, message: "正在本地渲染 2.5D 多层视差 MP4…" });
    const res = await renderParallaxVideo(project, outPath, {
      motion,
      durationSec: dur,
      fps,
      intensity: 1.0,
      width: Math.min(1280, project.canvasWidth || w),
      signal,
    });
    return {
      provider: "kinetic-2.5d",
      operation: "generate",
      model: "Craft Flow Parallax Engine",
      outPath: res.outPath,
      durationSec: dur,
      width: res.width,
      height: res.height,
      hasNativeAudio: false,
    };
  }

  let keyframePath = startImagePath;
  if (!keyframePath || !fs.existsSync(keyframePath)) {
    if (!prompt?.trim()) {
      throw new Error("请提供起始帧图片或视频画面描述。");
    }
    // Re-verify FFmpeg immediately before calling NB3 keyframe generation (guards mid-request removal)
    assertFreshFfmpegAvailable("Kinetic 运镜视频渲染需要本地 FFmpeg");
    onProgress?.({ progress: 20, total: 100, message: "正在用 Nano Banana 3 生成视频首帧图…" });
    const json = await callGeminiModel(
      pluginConfigPath,
      null,
      {
        contents: [{ parts: [{ text: `Cinematic film still, ultra crisp lighting and composition: ${prompt.trim()}` }] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: aspectRatio === "9:16" ? "9:16" : aspectRatio === "1:1" ? "1:1" : "16:9",
            imageSize: "2K",
          },
        },
      },
      180_000,
      { signal }
    );
    const extracted = extractParts(json);
    const img = extracted.images[0];
    if (!img) {
      throw new Error(
        `Nano Banana 3 未返回视频首帧图（finishReason=${extracted.finishReason || "UNKNOWN"}${
          extracted.text ? `: ${extracted.text.slice(0, 120)}` : ""
        }）。`
      );
    }
    fs.mkdirSync(workDir, { recursive: true });
    keyframePath = path.join(workDir, `keyframe_${Date.now().toString(36)}.png`);
    fs.writeFileSync(keyframePath, img.buffer);
  }

  onProgress?.({ progress: 65, total: 100, message: "正在用 FFmpeg 渲染 Kinetic 运镜成片…" });
  const kineticMotion =
    motion === "pan-horizontal" ? "pan-right" : motion === "dolly-in" ? "zoom-in" : motion === "zoom-out" ? "zoom-out" : "zoom-in";
  const res = await renderKineticClip({
    imagePath: keyframePath,
    outMp4Path: outPath,
    motion: kineticMotion,
    durationSec: dur,
    fps,
    width: w,
    height: h,
    signal,
  });

  return {
    provider: "kinetic",
    operation: "generate",
    model: "Nano Banana 3 + FFmpeg Kinetic",
    outPath: res.outPath,
    keyframePath,
    durationSec: dur,
    width: res.width,
    height: res.height,
    hasNativeAudio: false,
  };
}

export async function generateStudioVideo(pluginConfigPath, opts) {
  const op = opts.operation === "extend" || opts.operation === "edit" ? opts.operation : "generate";
  const provider = opts.provider || "omni";
  if (provider === "sora") return rejectRetiredSora();

  // Freshly preflight FFmpeg BEFORE provider selection or any billable AI video call
  // so stale cached runtime health or missing FFmpeg NEVER wastes remote API calls!
  assertFreshFfmpegAvailable("视频生成与验收（Gemini Omni 1.2 Flash / Kinetic / 自定义 Veo 网关）均依赖本地 FFmpeg");

  // Video Extend and Conversational Video Edit are powered natively by Gemini Omni 1.2 Flash!
  if (op === "extend" || op === "edit") {
    return runOmniVideo(pluginConfigPath, { ...opts, operation: op });
  }
  if (provider === "omni") {
    return runOmniVideo(pluginConfigPath, { ...opts, operation: "generate" });
  }
  if (provider === "veo") {
    return runVeoVideo(pluginConfigPath, opts);
  }
  if (provider === "auto") {
    const cfg = resolveGeminiConfig(pluginConfigPath);
    const hasCustomVeo = Boolean(cfg.veoModel && !RETIRED_VEO_PREVIEW_RE.test(cfg.veoModel));
    if (hasCustomVeo) {
      try {
        return await runVeoVideo(pluginConfigPath, opts);
      } catch (err) {
        if (err?.name === "AbortError" && opts.signal?.aborted) throw err;
        // Local missing-FFmpeg failures MUST propagate directly rather than falling back!
        if (err?.code === "MISSING_FFMPEG" || err?.code === "SPEND_LIMIT_EXCEEDED") throw err;
        const reason = err?.message || String(err);
        opts.onProgress?.({ progress: 25, total: 100, message: `自定义 Veo 不可用，已切换为 Gemini Omni 1.2 Flash：${reason.slice(0, 80)}` });
        try {
          const res = await runOmniVideo(pluginConfigPath, { ...opts, operation: "generate" });
          return { ...res, fallbackFrom: "veo", fallbackReason: reason };
        } catch (omniErr) {
          if (omniErr?.name === "AbortError" && opts.signal?.aborted) throw omniErr;
          if (omniErr?.code === "MISSING_FFMPEG" || omniErr?.code === "SPEND_LIMIT_EXCEEDED") throw omniErr;
          const res = await runKineticVideo(pluginConfigPath, opts);
          return { ...res, fallbackFrom: "veo", fallbackReason: reason };
        }
      }
    }
    if ((cfg.apiKey || (cfg.effectiveAuthMode === "vertex_adc" && cfg.vertexStatus?.ready)) && !cfg.baseUrlInvalid) {
      return runOmniVideo(pluginConfigPath, { ...opts, operation: "generate" });
    }
    return runKineticVideo(pluginConfigPath, opts);
  }
  return runKineticVideo(pluginConfigPath, opts);
}
