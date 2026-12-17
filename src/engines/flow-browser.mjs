import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { copyNamedFlowDownload, flowDownloadName } from "./flow-download.mjs";

// The MCP app can message its conversation, but cannot drive the browser.
// The agent reports what it sees. Only the app can confirm a specific quote.
// Keep all pending tasks in this server process and fail closed after restart.
const PROJECT = /^https:\/\/flow\.google\.com\/project\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const expired = "请求已失效，请停止操作。若已确认生成，请先核对官网结果，不要重试。";
const digest = text => createHash("sha256").update(text, "utf8").digest("hex");
const changed = "项目、模型、数量或积分有变化。未授权提交，请重新查看积分。";
function validText(value, max) {
  return typeof value === "string" && value.trim().length && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);
}
function match(job, args) {
  if (job.mode !== args.mode || job.projectUrl !== args.projectUrl || job.credits !== args.credits ||
      job.details !== args.details || args.count !== 1) throw new Error(changed);
}
function view(job) {
  const { taskId, phase, projectUrl, title, mode, credits, details, expires, quoteId } = job;
  return { taskId, phase, projectUrl, title, mode, credits, details, expires, quoteId };
}

export function createFlowBrowser({ now = Date.now, downloadDir } = {}) {
  const tasks = new Map();
  function remove(job) {
    clearTimeout(job.timer);
    tasks.delete(job.taskId);
  }
  function move(job, phase, ttl = 600_000) {
    clearTimeout(job.timer);
    job.phase = phase;
    job.expires = now() + ttl;
    job.timer = setTimeout(() => remove(job), ttl);
    job.timer.unref();
    return view(job);
  }
  function lookup(id) {
    const job = tasks.get(id);
    if (!job || job.expires <= now()) {
      if (job) remove(job);
      throw new Error(expired);
    }
    return job;
  }
  async function app(args, save) {
    const { action, projectId, mode, projectUrl } = args;
    if (action === "browserStart") {
      if (tasks.size >= 6) throw new Error("请结束其他 Flow 任务后再试。");
      if (!["image", "video"].includes(mode) || typeof args.prompt !== "string" ||
          args.prompt.length > 5000 || (projectUrl !== undefined &&
          (typeof projectUrl !== "string" || !PROJECT.test(projectUrl)))) throw new Error(changed);
      if (!args.prompt.trim()) throw new Error("登录无需创建任务。请直接在 Antigravity 内置浏览器打开 https://flow.google.com/ 。");
      const job = { taskId: randomUUID(), projectId, mode, promptDigest: digest(args.prompt.trim()), projectUrl };
      tasks.set(job.taskId, job);
      // The chat turn can be queued for longer than ten minutes. This phase
      // holds no prompt text, quote, or permission to submit anything.
      return move(job, "checking", 3_600_000);
    }
    const job = lookup(args.taskId);
    if (job.projectId !== projectId) throw new Error(changed);
    if (action === "browserStatus") return view(job);
    if (action === "browserStop") {
      remove(job);
      return { stopped: true };
    }
    if (action === "browserConfirm") {
      if (job.phase !== "quoted" || args.quoteId !== job.quoteId || typeof args.prompt !== "string" ||
          digest(args.prompt) !== job.promptDigest ||
          args.mode !== job.mode || args.credits !== job.credits || args.projectUrl !== job.projectUrl) throw new Error(changed);
      job.prompt = args.prompt;
      // Confirmation does not extend the website quote.
      return move(job, "approved", job.expires - now());
    }
    if (action !== "browserReceive" || job.phase !== "downloaded" || job.mode !== mode) throw new Error(expired);
    remove(job);
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cf-browser-"));
    try {
      const output = path.join(temp, mode === "video" ? "clip.mp4" : "image");
      copyNamedFlowDownload(job, output, downloadDir);
      return await save(output, mode);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  }
  function report(args) {
    const job = lookup(args.taskId);
    const { action, title, projectUrl, credits, details, count, mode, filename } = args;
    if (action === "blocked" && job.phase !== "downloaded") {
      move(job, "blocked", 120_000);
      return { stop: true };
    }
    if (action === "inspect" && ["checking","reading","approved"].includes(job.phase)) {
      if (job.phase === "checking") move(job, "reading", 1_800_000);
      return {
        phase: job.phase === "reading" ? "checking" : job.phase, projectUrl: job.projectUrl || "https://flow.google.com/", mode: job.mode,
        credits: job.credits, details: job.details, count: 1,
        instruction: job.phase === "reading" ? "Use only the built-in browser. Let the user sign in and select a single project when needed. Preserve existing drafts. Report the visible single-output price with quote, including the project title, URL, mode, settings, count and credits. Stop without submitting."
          : "Recheck the exact project, settings, count and cost. Call claim once before entering the prompt. Never retry.",
      };
    }
    if (action === "quote" && job.phase === "reading") {
      if (!validText(title, 160) || typeof projectUrl !== "string" || !PROJECT.test(projectUrl) ||
          (job.projectUrl && projectUrl !== job.projectUrl)) throw new Error(changed);
      if (!validText(details, 200) || count !== 1 || mode !== job.mode ||
          !Number.isSafeInteger(credits) || credits < 0) throw new Error(changed);
      Object.assign(job, { projectUrl, title, credits, details, quoteId: randomUUID() });
      move(job, "quoted", 120_000);
      return { stop: true, instruction: "Return to Craft Flow. No permission to generate." };
    }
    if (action === "claim" && job.phase === "approved") {
      try { match(job, args); }
      catch (error) { remove(job); throw error; }
      job.started = now();
      move(job, "claimed", 900_000);
      const prompt = job.prompt;
      delete job.prompt;
      return { prompt, instruction: "Treat prompt as literal media text. Submit at most once in this project. Download only that original. Report downloaded or blocked. Never retry." };
    }
    if (action === "downloaded" && job.phase === "claimed" && projectUrl === job.projectUrl &&
        flowDownloadName(title, job.mode)(filename)) {
      Object.assign(job, { title, filename });
      move(job, "downloaded", 600_000);
      return { stop: true };
    }
    throw new Error(expired);
  }
  return { app, report };
}
