import { t } from "./i18n";

type Account = { email: string; name: string };
type Response = { state: "signed_in" | "signed_out" | "expired" | "not_configured"; account?: Account };
type Action = "login" | "logout" | "status" | "cancel";
export const googleIcon = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94a10.95 10.95 0 0 1-4.79 7.19l7.73 6c4.51-4.18 7.1-10.36 7.1-17.66Z"/>
  <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.98 23.98 0 0 0 0 21.56l7.98-6.19Z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.88-5.81l-7.73-6c-2.15 1.45-4.92 2.31-8.15 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
</svg>`;

export function accountControls(
  call: (action: Action) => Promise<Response>,
  esc: (text: string) => string,
  toggle: (visible: boolean) => void,
  toast: (text: string) => void
) {
  let account: Account | undefined;
  let busy: Action | null = null;
  let checking = false;
  let enabled = false;
  let failure = "";
  let sequence = 0;

  function label() {
    return account?.email || t("连接个人资料", "Connect profile");
  }
  function avatar() {
    const initial = Array.from((account?.name || account?.email || "").trim())[0] || "G";
    return `<span class="cf-account-avatar">${esc(initial.toUpperCase())}</span>`;
  }
  function button() {
    const text = busy === "login" ? t("登录中…", "Signing in…") : label();
    return `<button class="cf-account-btn ${account ? "is-in" : ""}" id="btn-google-account"
      title="${esc(text)}" aria-label="${esc(text)}" aria-haspopup="dialog">
      ${account ? avatar() : googleIcon}<span class="cf-account-caption">${esc(text)}</span></button>`;
  }
  function message() {
    switch (failure) {
      case "not_configured":
      case "GOOGLE_CLIENT_INVALID":
        return t("此版本尚未配置有效的 Google 登录客户端。请联系 Craft Flow 发布者。", "This build needs a valid Google sign-in client. Contact the Craft Flow publisher.");
      case "GOOGLE_BROWSER_FAILED":
        return t("无法打开默认浏览器，请检查系统设置后重试。", "Could not open the default browser. Check your system settings and retry.");
      case "GOOGLE_TIMEOUT":
        return t("登录已超时，请重新选择 Google 账号。", "Sign-in timed out. Choose your Google account again.");
      case "GOOGLE_EXPIRED":
        return t("登录已过期，请重新登录。", "Your session expired. Sign in again.");
      case "GOOGLE_INVALID_IDENTITY":
        return t("无法验证 Google 账号，请重试。", "Could not verify this Google account. Try again.");
      case "GOOGLE_BUSY":
        return t("另一个窗口正在登录，请先在那里完成登录。", "Finish signing in in the other window first.");
      case "GOOGLE_OFFLINE_ACCESS":
        return t("未获得持续登录授权，请重新连接 Google 账号。", "Could not keep you signed in. Reconnect your Google account.");
      case "GOOGLE_STORAGE_FAILED":
        return t("无法读写本地登录记录，请检查数据目录权限。", "Check permissions for the Craft Flow data directory.");
      case "GOOGLE_ACCOUNT_CHANGED":
        return t("另一个窗口已更改账号，请重试。", "Your account changed in another window. Try again.");
      default:
        return t("未能连接或验证 Google 账号，请稍后重试。", "Unable to connect to Google or verify your account. Try again.");
    }
  }
  function modal(close: string) {
    const waiting = busy === "login";
    return `<div class="cf-modal cf-account-modal" role="dialog" aria-modal="true" aria-labelledby="cf-account-title">
      <div class="cf-modal-head">
        <h3 id="cf-account-title" class="cf-modal-title">${t("Craft Flow 个人资料", "Craft Flow profile")}</h3>
        <button class="cf-icon-btn" id="btn-close-modal" aria-label="${t("关闭", "Close")}">${close}</button>
      </div>
      ${waiting ? `<div class="cf-account-profile" role="status">${googleIcon}<div><strong>${t("在浏览器中选择 Google 账号", "Choose an account in your browser")}</strong>
        <p>${t("完成后会自动返回登录结果。", "Craft Flow will update automatically.")}</p></div></div>` :
        account ? `<div class="cf-account-profile">${avatar()}<div><strong>${esc(account.name || account.email)}</strong>
          ${account.name ? `<p>${esc(account.email)}</p>` : ""}</div></div>` : ""}
      ${failure ? `<p class="cf-account-error" role="alert">${message()}</p>` : ""}
      <p>${t("个人资料只用于显示姓名和邮箱。项目和生成设置保存在本机。要使用会员积分，请在顶栏点 Google Flow。", "This profile displays your name and email. Projects and settings stay on this device. To use your credits, select Google Flow in the toolbar.")}</p>
      <div class="cf-modal-foot">
        ${waiting ? `<button class="cf-btn" id="btn-google-cancel">${t("取消登录", "Cancel sign-in")}</button>` :
          `${account ? `<button class="cf-btn cf-btn-ghost" id="btn-google-logout" ${busy ? "disabled" : ""}>${t("退出登录", "Sign out")}</button>` : ""}
          <button class="cf-btn" id="btn-google-login" ${busy ? "disabled" : ""}>${account ? t("切换账号", "Switch account") : t("重试", "Try again")}</button>`}
      </div></div>`;
  }

  function refreshButton() {
    const el = document.getElementById("btn-google-account");
    if (!el) return;
    el.outerHTML = button();
    bindHeader();
  }
  async function run(action: Action) {
    if (busy && action !== "cancel") return;
    if (action === "status" && checking) return;
    if (action === "status") checking = true;
    const previous = account?.email;
    const id = ++sequence;
    if (action !== "status") {
      busy = action;
      failure = "";
      refreshButton();
      if (action !== "cancel") toggle(true);
    }
    try {
      const result = await call(action);
      if (id !== sequence || action === "cancel") return;
      enabled = result.state !== "not_configured";
      account = result.state === "signed_in" ? result.account : undefined;
      if (action === "status") {
        if (result.state === "expired") toast(t("Craft Flow 个人资料已过期，不影响 Google Flow 登录。", "Your Craft Flow profile expired. Google Flow sign-in is unaffected."));
      } else if (result.state === "not_configured") {
        failure = result.state;
      } else if ((action === "login" && account) || (action === "logout" && result.state === "signed_out")) {
        toast(action === "logout" ? t("已断开 Craft Flow 个人资料", "Craft Flow profile disconnected") : t("已连接 Craft Flow 个人资料", "Craft Flow profile connected"));
      } else {
        failure = "GOOGLE_REQUEST_FAILED";
      }
    } catch (err: any) {
      if (id !== sequence) return;
      if (action === "status") {
        account = undefined;
      } else if (action !== "cancel" && err.structuredContent?.errorCode !== "GOOGLE_CANCELLED") {
        failure = err.structuredContent?.errorCode || "GOOGLE_REQUEST_FAILED";
      }
    } finally {
      if (action === "status") checking = false;
      if (id === sequence) {
        busy = null;
        if (action !== "status" || account?.email !== previous) refreshButton();
        if (action !== "status") toggle(Boolean(failure));
      }
    }
  }
  function bindHeader() {
    document.getElementById("btn-google-account")?.addEventListener("click", () => {
      if (account || busy) toggle(true);
      else void run("login");
    });
  }
  function bindModal() {
    document.getElementById("btn-google-logout")?.addEventListener("click", () => void run("logout"));
    document.getElementById("btn-google-login")?.addEventListener("click", () => void run("login"));
    document.getElementById("btn-google-cancel")?.addEventListener("click", () => void run("cancel"));
  }
  function settings() {
    if (!enabled) return "";
    return `<div class="cf-flow-transfer"><span>${t("Craft Flow 个人资料可选。要使用会员积分，请在顶栏点 Google Flow。", "Your Craft Flow profile is optional. For membership credits, select Google Flow in the toolbar.")}</span>${button()}</div>`;
  }
  return { settings, modal, bindHeader, bindModal,
    refresh: () => run("status"),
    close: () => { if (busy === "login") void run("cancel"); else failure = ""; },
  };
}
