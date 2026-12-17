import { t } from "./i18n";
import { googleIcon } from "./google-account";
import type { FlowHost, Mode } from "./flow-studio";

type Job = {
  taskId: string; phase: string; expires: number; projectUrl?: string; title?: string;
  mode: Mode; credits?: number; details?: string; quoteId?: string;
};
type Ticket = { job?: Job; mode: Mode; prompt: string; projectId?: string; sending: boolean };

// The browser is owned by the conversation. Nothing here runs on modal open,
// and the only messages are attached to explicit user gestures.
export function flowBrowser(host: FlowHost, fail: (message: string) => void) {
  let ticket: Ticket | undefined;
  let bound: {title: string; url: string} | undefined;
  let timer: number | undefined;
  let loginState: "idle" | "requesting" | "requested" | "unknown" = "idle";
  let loginVersion = 0;
  const active = () => Boolean(ticket);
  const inView = (item: Ticket) => ticket === item && host.visible() && item.projectId === host.project();
  function stop() {
    window.clearTimeout(timer);
    const item = ticket;
    ticket = undefined;
    if (item?.job) void host.call({ action: "browserStop", taskId: item.job.taskId, projectId: item.projectId }).catch(() => {});
  }
  function reset() {
    stop();
    bound = undefined;
    loginVersion++;
    loginState = "idle";
  }
  // ui/open-link goes to the system browser on Antigravity for macOS.
  // Never invent a login ticket or infer identity from opening a link.
  async function askForLogin() {
    if (loginState !== "idle" || ticket || !host.canAsk()) return;
    const current = ++loginVersion;
    loginState = "requesting";
    try {
      await host.ask(t("请只在 Antigravity 内置浏览器打开 https://flow.google.com/ 让我登录，打开就停。不要生成或读取登录资料。",
        "Open https://flow.google.com/ in the Antigravity built-in browser for me to sign in, then stop. Do not generate or read sign-in data."));
      if (current === loginVersion) loginState = "requested";
    } catch {
      if (current === loginVersion) loginState = "unknown";
    }
    if (current === loginVersion && host.visible() && !ticket) fail("");
  }
  function report(item: Ticket, message: string) {
    if (ticket !== item) return;
    stop();
    fail(message);
  }
  function resume() {
    window.clearTimeout(timer);
    const item = ticket;
    if (!item?.job || item.sending || !inView(item)) return;
    timer = window.setTimeout(() => void poll(item), 2000);
  }
  async function poll(item: Ticket) {
    if (!item.job || !inView(item) || item.sending) return;
    const previous = item.job;
    try {
      const job: Job = await host.call({action:"browserStatus", taskId:previous.taskId, projectId:item.projectId});
      if (!inView(item) || item.job !== previous || item.sending) return;
      item.job = job;
      if (job.phase === "blocked") {
        report(item, t("浏览器未能完成操作。请在对话中查看原因，先检查官网项目，不要重复提交。","The browser stopped. Check the conversation and your Flow project before trying anything else."));
        return;
      }
      if (job.phase === "quoted") {
        bound = {title:job.title!, url:job.projectUrl!};
      }
      if (job.phase === "downloaded") {
        ticket = undefined;
        await host.complete({action:"browserReceive", mode:item.mode, taskId:job.taskId, projectId:item.projectId});
        return;
      }
      if (previous.phase !== job.phase) host.redraw();
      resume();
    } catch (e: any) {
      if (item.job === previous && !item.sending) {
        const safe = ["checking", "reading", "quoted"].includes(previous.phase);
        report(item, safe ? t("查价已中断或报价已过期。尚未提交生成，可重新查价。", "Price check stopped or expired. No generation submitted. Check credits again.") : e.message);
      }
    }
  }
  async function run(mode: Mode, draft: string, confirm: boolean) {
    if (!host.canAsk() || !draft.trim() || (confirm ? ticket?.job?.phase !== "quoted" || ticket.sending : !!ticket)) return;
    const item: Ticket = confirm ? ticket! : {mode, projectId:host.project(), prompt:draft.trim(), sending:true};
    ticket = item;
    item.sending = true;
    window.clearTimeout(timer);
    fail("");
    const prior = item.job;
    let sent = false;
    try {
      if (item.projectId !== host.project() || item.mode !== mode || item.prompt !== draft.trim()) {
        throw new Error(t("内容已变化，请重新查价。","Your draft changed. Check the price again."));
      }
      const job: Job = await host.call({
        action:confirm ? "browserConfirm" : "browserStart", projectId:item.projectId, mode, prompt:item.prompt,
        projectUrl:bound?.url, taskId:prior?.taskId, quoteId:prior?.quoteId, credits:prior?.credits,
      });
      if (!inView(item)) {
        void host.call({action:"browserStop", taskId:job.taskId, projectId:item.projectId}).catch(()=>{});
        if (ticket === item) ticket = undefined;
        return;
      }
      item.job = job;
      const request = confirm ?
        t("已确认一次生成。请复核官网项目和单份价格，一致才提交一次，取回原件。不要重试。",
          "I confirmed one output. Recheck the project and price, submit once only if unchanged, and retrieve the original. Never retry.")
        : t("请在内置浏览器核对 Google Flow 的单份积分，等我确认。不要生成。",
            "Check the single-output cost on Google Flow in the built-in browser. Wait for my confirmation. Do not generate.");
      sent = true;
      await host.ask("Craft Flow · " + request + "\nflow_browser_task · inspect · " + job.taskId);
      if (ticket !== item) return;
      item.sending = false;
      if (inView(item)) host.redraw();
      resume();
    } catch (e: any) {
      report(item, sent ? t("未确认助手已收到请求。请先查看对话和 Flow 项目，插件不会重发。","Message delivery was not confirmed. Check the conversation and Flow. No automatic retry.") : e.message);
    }
  }
  function controls() {
    const job = ticket?.job;
    const message = ticket?.sending ? t("正在联系助手…","Contacting assistant…") :
      job?.phase === "checking" ? t("等待对话助手接收查价请求。尚未提交生成。","Waiting for the assistant to pick up the price check. Nothing submitted.") :
      job?.phase === "reading" ? t("正在查价。首次使用请在内置浏览器登录并选项目。","Checking the price. On first use, sign in and select a project in the built-in browser.") :
      job?.phase === "approved" ? t("已确认，等待助手复核积分…","Confirmed. Waiting for the final price check…") :
      job?.phase === "claimed" ? t("已交给助手，请留意下载确认。不要重复提交。","Handed to the assistant. Watch for download approval. Do not submit again.") :
      bound ? t("助手会核对这个项目的单份积分，等你确认后再生成。","The assistant checks the price for one output and waits for confirmation.") :
      t("助手会在内置浏览器查价。确认前不会生成。","The assistant checks the price in the built-in browser and waits for confirmation.");
    const quoted = !ticket?.sending && job?.phase === "quoted";
    return `<div class="cf-flow-price" aria-live="polite">
      ${quoted ? `<strong>${job.credits} ${t("积分","credits")}</strong><span>${host.escape(job.details || "")} · ×1</span>`
        : `<span>${message}</span>`}
      ${ticket ? `<button class="cf-chip" data-browser-stop>${quoted?t("修改","Edit"):t("停止等待","Stop waiting")}</button>`:""}
      ${!ticket || quoted ? `<button class="cf-btn cf-btn-primary" data-browser-run>${quoted ? t("确认生成","Confirm generation") : t("查看所需积分","Check credits")}</button>`:""}
      ${quoted ? `<p>${t("确认后，提示词将交给对话助手。允许下载后，插件会尝试从「下载」文件夹导入本次原图或 MP4。","Confirmation shares your prompt with the assistant. Once you allow the download, Craft Flow will try to import this original from Downloads.")}</p>`:""}
    </div>`;
  }
  function header() {
    if (bound) return `<strong>${host.escape(bound.title)}</strong>
      ${ticket ? "" : `<button class="cf-chip" data-browser-unbind>${t("切换项目","Change project")}</button>`}`;
    const help = loginState === "unknown" ? t("未确认助手收到消息，可用下方网址手动打开。","Message not confirmed. Open the address below manually.") :
      loginState === "requested" ? t("已请求助手打开官网。无需等待回复，登录后即可查价。","Requested the Flow page. Check credits as soon as you sign in.") :
      t("点击侧栏「＋」，在新标签页输入下方网址。登录后回到这里。","Choose + in the side panel, open this address and sign in, then return here.");
    return `<strong class="cf-flow-membership">${googleIcon} Google Flow · ${t("会员积分","Personal credits")}</strong>
      ${ticket ? "" : `<p>${t("已在内置浏览器登录？直接输入提示词查价。","Already signed in through the built-in browser? Enter a prompt to check credits.")}</p>
      <details class="cf-flow-signin" ${loginState !== "idle" ? "open" : ""}>
        <summary>${t("首次登录 Google Flow","Sign in to Google Flow")}</summary>
        <p role="status">${help}</p>
        <div class="cf-flow-row"><input readonly aria-label="Google Flow URL" data-browser-url value="https://flow.google.com/" />
        <button type="button" class="cf-chip" data-copy-login>${t("复制网址","Copy URL")}</button></div>
        ${loginState === "idle" ? `<button type="button" class="cf-chip" data-browser-login>${t("让助手打开内置登录页","Ask the assistant to open Flow here")}</button>` : ""}
      </details>`}`;
  }
  function bind(mode: Mode, field: HTMLTextAreaElement) {
    const copy = document.querySelector<HTMLButtonElement>("[data-copy-login]");
    if (copy) copy.onclick = async () => {
      const url = document.querySelector<HTMLInputElement>("[data-browser-url]")!;
      let ok = false;
      try { await navigator.clipboard.writeText(url.value); ok = true; }
      catch {
        url.focus();
        url.select();
        try { ok = document.execCommand("copy"); } catch {}
      }
      copy.textContent = ok ? t("已复制","Copied") : t("请手动复制","Copy manually");
    };
    const login = document.querySelector<HTMLButtonElement>("[data-browser-login]");
    if (login) login.onclick = () => { login.disabled = true; void askForLogin(); };
    const change = document.querySelector<HTMLButtonElement>("[data-browser-unbind]");
    if (change) change.onclick = () => { reset(); host.redraw(); };
    const cancel = document.querySelector<HTMLButtonElement>("[data-browser-stop]");
    if (cancel) cancel.onclick = () => {
      const mayHaveSubmitted = ["approved","claimed"].includes(ticket?.job?.phase || "");
      stop();
      if (mayHaveSubmitted) fail(t("已停止等待。官网已提交的任务不会撤销，请先查看原项目。","Stopped waiting. This does not cancel a submission on Flow. Check the project."));
      else host.redraw();
    };
    const button = document.querySelector<HTMLButtonElement>("[data-browser-run]");
    if (button) {
      const refresh = () => { button.disabled = !field.value.trim(); };
      refresh();
      field.addEventListener("input", refresh);
      button.onclick = () => void run(mode, field.value, !!ticket);
    }
    resume();
  }
  return { active, header, controls, bind, reset, resume };
}
