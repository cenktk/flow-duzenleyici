import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const home = "https://flow.google.com/";
const slotPattern = /^(?:0|[1-9]\d?)$/;
const projectUrl = (id, slot) => home + (slot === undefined ? "" : "u/"+slot+"/") + "project/" + id;
const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const validId = id => typeof id === "string" && id.length === 36 && idPattern.test(id);
export function canonicalProject(url) {
  if (typeof url !== "string" || !url.startsWith(home)) return "";
  const found=/^(?:u\/(0|[1-9]\d?)\/)?project\/([0-9a-f-]{36})\/?$/.exec(url.slice(home.length));
  return found && validId(found[2]) ? projectUrl(found[2],found[1]) : "";
}

// Keep the project ID and optional numeric route from its official URL.
// No account details, query parameters, browser handles or approvals.
export function macProjectBookmark(directory, writeJson) {
  const file = path.join(directory, "flow-project.json");
  return {
    // Even a round trip through a different project invalidates approvals.
    revision() {
      try {
        const stat=fs.lstatSync(file,{bigint:true});
        return stat.isFile() ? [stat.dev,stat.ino,stat.ctimeNs].join("/") : "";
      } catch {return "";}
    },
    read() {
      try {
        const entry = fs.lstatSync(file);
        if (!entry.isFile() || entry.size > 128 || entry.nlink !== 1) return "";
        const {id,slot} = JSON.parse(fs.readFileSync(file, "utf8"));
        if (slot !== undefined && (typeof slot !== "string" || !slotPattern.test(slot))) return "";
        return validId(id) ? projectUrl(id, slot) : "";
      } catch { return ""; }
    },
    save(url) {
      const project = canonicalProject(url);
      if (!project) throw new Error("无法识别 Flow 项目。");
      const id = project.slice(-36);
      const slot = project.slice(home.length).match(/^u\/(\d+)\//)?.[1];
      writeJson(file, slot === undefined ? {id} : {id,slot}, 0o600);
    },
    forget() {
      fs.rmSync(file, {force:true});
    }
  };
}

const expired = () => new Error("这次连接已停止。若已打开项目，请点「连接当前项目」，无需再次新建。");
const changed = () => new Error("无法确认原来的 Flow 项目。请在 Chrome 打开对应项目后再连接。");
const pollWindow = 5*60_000;
const keepWindow = 30*60_000;

// Polling is driven by the open panel. A read-only check precedes the one
// allowed New Project click, which has its own one-use, window-bound action.
export function macOnboarding({run, open, now, sleep}) {
  let attempt;
  // Closing the panel pauses first-time sign-in. Keep just the original window
  // binding in this process so a second panel can't repeat New project.
  function pending() {
    if (!attempt || now() >= attempt.retainUntil) return;
    return {taskId:attempt.id, created:attempt.created, ...(attempt.url ? {remembered:true} : {}),
      ...(attempt.missing ? {missing:true} : {})};
  }
  async function resume(id, signal) {
    if (!id || pending()?.taskId !== id) throw expired();
    const job = attempt;
    if (job.missing) {
      const stillWaiting = () => {
        signal?.throwIfAborted();
        if (pending()?.taskId !== id) throw expired();
      };
      // Only an explicit choice in the paused card may open another window.
      // After a New project click the new URL is unknown. Let the user pick
      // it from Flow and explicitly connect it. Never guess the newest item.
      if (job.created) {
        stillWaiting();
        await open(false, home, false);
        stillWaiting();
        job.id = randomUUID();
        return {paused:pending()};
      }
      const target = await launch(job.url,signal,stillWaiting);
      stillWaiting();
      job.target = target;
      job.missing = false;
    }
    job.id = randomUUID();
    job.homeDoc = undefined;
    job.since = now();
    job.until = Math.min(job.since+pollWindow, job.retainUntil);
    return {taskId:job.id, stage:job.created ? "creating" : "waiting"};
  }
  function verify(id) {
    if (!attempt || attempt.id !== id || now() >= attempt.until) throw expired();
    return attempt;
  }
  async function launch(url, signal, check = () => {}) {
    const targetUrl = url ? canonicalProject(url) : home;
    if (!targetUrl) throw changed();
    const windowRequest = {op:"window",url:targetUrl};
    let result = await run(windowRequest, signal);
    if (result.launch) {
      check();
      await open(false, "", true);
      for (let i=0; i<10 && result.launch; i++) {
        await sleep(500, undefined, {signal});
        check();
        result = await run(windowRequest, signal);
      }
    }
    if (!result.target) throw changed();
    signal?.throwIfAborted();
    check();
    // Windows opens the validated URL in the same step that binds the HWND.
    if(!result.navigated)await open(false, targetUrl, true);
    // The menu command can activate Chrome after it has already returned.
    // Hand focus back after navigation starts, without waiting for the site.
    if (url && result.target.source) {
      await sleep(300, undefined, {signal});
      check();
      await run({op:"background",target:result.target},signal).catch(()=>signal?.throwIfAborted());
    }
    return result.target;
  }
  async function start(url, signal, useCurrent=false) {
    if (pending()) throw new Error("请先继续上次登录或结束等待。");
    if (useCurrent && url) throw changed();
    const target = useCurrent ? (await run({op:"useWindow"},signal)).target : await launch(url, signal);
    signal?.throwIfAborted();
    if (!target?.pid || !target.window) throw changed();
    const since = now();
    attempt = {target, url, id:randomUUID(), since, until:since+pollWindow, retainUntil:since+keepWindow, created:false};
    return {taskId:attempt.id, stage:useCurrent ? "waiting" : "opening"};
  }
  async function readPage(target, url, created, signal) {
    try {
      return await run({op:"follow", target, url, created}, signal);
    } catch (e) {
      // Flow replaces its accessibility tree during navigation. Only recheck
      // the document. Never replay an action with side effects.
      if (!["PAGE","CONTROL","CONNECT"].includes(e.macCode)) throw e;
      return {waiting:true};
    }
  }
  async function follow(args, signal) {
    // A read or a single click can straddle the five-minute boundary. Never
    // discard the original window just because the website took time to load.
    const paused = () => args.taskId && pending()?.taskId === args.taskId && (attempt.missing || now() >= attempt.until);
    if (args.action === "macSelect") {
      // Only a deliberate selection can replace the sign-in window. Check
      // ownership again after the read in case another panel stopped waiting.
      if (!args.taskId || pending()?.taskId !== args.taskId) throw expired();
      const result = await run({op:"connect",frontOnly:true},signal);
      signal?.throwIfAborted();
      if (pending()?.taskId !== args.taskId) throw expired();
      if (!canonicalProject(result.ref?.url) || !Array.isArray(result.items)) throw changed();
      return result;
    }
    if (args.action === "macPoll" && paused()) return {paused:pending()};
    const job = verify(args.taskId);
    if (args.action === "macUseWindow") {
      if (job.created || job.url) throw expired();
      const {target} = await run({op:"useWindow"},signal);
      signal?.throwIfAborted();
      if (verify(args.taskId) !== job || !target?.pid || !target.window) throw changed();
      job.target = target;
      job.homeDoc = undefined;
      job.missing = false;
      job.id = randomUUID();
      job.since = now();
      job.until = Math.min(job.since+pollWindow,job.retainUntil);
      return {taskId:job.id,stage:"waiting"};
    }
    if (job.missing) throw expired();
    // A closed window (or a restarted Chrome) is a different condition
    // from a document briefly disappearing during Google verification.
    const runStep = async step => {
      try { return await step(); }
      catch (error) {
        signal?.throwIfAborted();
        if (error.macCode !== "WINDOW" || pending()?.taskId !== args.taskId) throw error;
        job.missing = true;
        job.homeDoc = undefined;
        return {paused:pending()};
      }
    };
    if (args.action === "macShow") {
      const result = await runStep(()=>run({op:"show",target:job.target},signal));
      if (result.paused) return result;
      if (paused()) return {paused:pending()};
      verify(args.taskId);
      return {taskId:job.id, stage:job.created ? "creating" : "waiting", shown:!!result.shown};
    }
    if (args.action === "macCreate") {
      if (job.created || job.url || !job.homeDoc) throw expired();
      job.created = true;
      job.since = now();
      const created = await runStep(()=>run({op:"new", target:job.target, homeDoc:job.homeDoc}, signal));
      if (created.paused) return created;
      if (paused()) return {paused:pending()};
      verify(args.taskId);
      if (!created.created) throw changed();
      return {taskId:job.id, stage:"creating"};
    }
    const previousHome = job.homeDoc;
    job.homeDoc = undefined;
    const result=await runStep(()=>readPage(job.target,job.url,job.created,signal));
    if (result.paused) return result;
    if (paused()) return {paused:pending()};
    verify(args.taskId);
    if (result.ref) {
      const actual = canonicalProject(result.ref.url);
      if (!actual || (job.url && actual !== job.url) || !Array.isArray(result.items) ||
          result.ref.pid!==job.target.pid || result.ref.window!==job.target.window) throw changed();
      if (job.created && (result.items.length || result.pending)) throw changed();
      attempt = null;
      return result;
    }
    if (previousHome && previousHome !== result.homeDoc) job.id = randomUUID();
    if (!job.url && !job.created && result.homeDoc) {
      job.homeDoc = result.homeDoc;
      return {taskId:job.id, stage:"ready"};
    }
    return {taskId:job.id, stage:job.created ? "creating" : "waiting",
      ...(result.welcome ? {welcome:true} : {}),
      ...(!job.url && !job.created && result.needsProjects ? {needsProjects:true} : {}),
      ...(now()-job.since>=20_000 ? {delayed:true} : {})};
  }
  function stop(id) {
    if (id === undefined || attempt?.id === id) attempt = null;
    return {stopped:true};
  }
  return {start, follow, stop, launch, readPage, pending, resume};
}
