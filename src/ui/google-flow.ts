import { t } from "./i18n";

export function flowHeader(label: string) {
  return `<div class="cf-flow-web">
    <button type="button" id="btn-open-flow" data-studio-launch class="cf-flow-open" aria-haspopup="dialog" title="${t("打开 Google Flow 面板，使用会员积分生图、生视频，无需 API Key", "Open Google Flow to create images and videos with your credits. No API key needed.")}">${label}</button>
    <button type="button" id="btn-import-flow" class="cf-flow-import" title="${t("将下载的图片添加为图层，或将 MP4 加入时间线", "Add a downloaded image as a layer or an MP4 to the timeline")}">${t("导入", "Import")}</button>
    <input type="file" hidden id="cf-flow-download" accept="image/png,image/jpeg,image/webp,video/mp4,.mp4"/>
  </div>`;
}

export function flowAction(mode: "image" | "video", configured: boolean, hasResult = false) {
  return `<div class="cf-flow-transfer">
    <span>${hasResult ? t("再次生成前会重新确认积分。", "Review the cost before each new generation.") : configured
      ? t("使用 Google Flow 会员积分，费用以官网为准。", "Use your Google Flow credits. Pricing is set by Flow.")
      : t("首次使用时登录 Google，确认所需积分后再生成。", "Sign in with Google the first time. Review the credit cost before you generate.")}</span>
    <button type="button" class="cf-btn ${configured ? "" : "cf-btn-primary"}" data-studio-launch="${mode}">${mode === "image" ? t("用 Flow 生图", "Create image") : t("用 Flow 生视频","Create video")}</button>
  </div>`;
}

type Host = {
  open: () => Promise<unknown>;
  launch: (mode: "image" | "video", draft?: string) => void;
  notify: (message: string, tone: "info" | "error") => void;
  importFile: (file: File) => void;
};

export function bindGoogleFlow(host: Host) {
  const input = document.getElementById("cf-flow-download") as HTMLInputElement | null;
  document.querySelectorAll<HTMLElement>("#btn-import-flow, [data-flow-pick], [data-flow-drop]").forEach(btn => {
    if (!btn.hasAttribute("data-flow-drop")) btn.onclick = () => input?.click();
    btn.ondragover = event => {
      event.preventDefault();
      btn.classList.add("is-dragover");
    };
    btn.ondragleave = () => btn.classList.remove("is-dragover");
    btn.ondrop = event => {
      event.preventDefault();
      event.stopPropagation();
      btn.classList.remove("is-dragover");
      const file = event.dataTransfer?.files[0];
      if (file) host.importFile(file);
    };
  });
  if (input) input.onchange = () => {
    const file = input.files?.[0];
    input.value = "";
    if (file) host.importFile(file);
  };
  document.querySelectorAll<HTMLButtonElement>("[data-studio-launch]").forEach(button => {
    button.onclick = () => {
      const compose = document.querySelector<HTMLTextAreaElement>("textarea[data-flow-compose]");
      const mode = button.dataset.studioLaunch || compose?.dataset.flowCompose;
      const field = compose && compose.dataset.flowCompose === mode ? compose
        : mode ? document.querySelector<HTMLTextAreaElement>(mode === "video" ? "#inp-vid-prompt" : "#cf-intake-prompt") : null;
      host.launch(mode === "video" ? "video" : "image", field?.value);
    };
  });
  // Keep the original prompt in sync when reopening the same Flow draft.
  const source = document.querySelector<HTMLTextAreaElement>("textarea[data-flow-compose]");
  const editor = document.querySelector<HTMLTextAreaElement>("#flow-draft");
  const selectedMode = document.querySelector<HTMLElement>("[data-studio-mode].is-active")?.dataset.studioMode;
  if (source && editor && !editor.dataset.synced && source.dataset.flowCompose === selectedMode) {
    editor.dataset.synced = "true";
    editor.addEventListener("input", () => {
      source.value = editor.value;
      source.dispatchEvent(new Event("input"));
    });
  }
  document.querySelectorAll<HTMLButtonElement>("[data-flow-open]").forEach(button => {
    if (button.dataset.flowBound) return;
    button.dataset.flowBound = "true";
    const text = document.querySelector<HTMLTextAreaElement>("#flow-draft");
    if (text) {
      const refresh = () => {
        button.textContent = text.value.trim() ? t("复制提示词并用外部浏览器打开 ↗", "Copy prompt & open externally ↗")
          : t("在外部浏览器打开 ↗", "Open in external browser ↗");
      };
      refresh();
      text.addEventListener("input", refresh);
    }
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const prompt = text?.value.trim();
        let copied = false;
        if (text && prompt) {
          try {
            await navigator.clipboard.writeText(prompt);
            copied = true;
          } catch {
            // Some native MCP app frames do not expose the Clipboard API.
            text.focus();
            text.select();
            try { copied = document.execCommand("copy"); } catch {}
          }
        }
        await host.open();
        if (copied) host.notify(t("提示词已复制。请在 Flow 粘贴并确认生成。", "Prompt copied. Paste it in Flow and confirm generation."), "info");
        else if (text && prompt) {
          const notice = document.createElement("span");
          notice.textContent = t("自动复制失败，请手动复制已选中的提示词，再到 Flow 粘贴。", "Copy the selected prompt manually and paste it into Flow.");
          notice.setAttribute("role", "alert");
          button.parentElement?.appendChild(notice);
        }
      } catch {
        host.notify(t("无法打开浏览器，请访问 https://flow.google.com/", "Open https://flow.google.com/ in your browser."), "error");
      } finally {
        button.disabled = false;
      }
    });
  });
}

async function readPart(blob: Blob): Promise<string> {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t("读取文件失败", "Could not read the file")));
    reader.readAsDataURL(blob);
  });
}

export async function importFlowFile(file: File, send: (args: Record<string, unknown>) => Promise<any>, signal: AbortSignal) {
  const video = /\.mp4$/i.test(file.name) || file.type === "video/mp4";
  if (!video && !/\.(png|jpe?g|webp)$/i.test(file.name)) throw new Error(t("请选择 PNG、JPEG、WebP 或 MP4。", "Choose a PNG, JPEG, WebP or MP4."));
  const max = video ? 128 : 6;
  if (!file.size || file.size > max * 1024 * 1024) throw new Error(t(`文件不能为空，最大支持 ${max} MB。`, `Select a non-empty file up to ${max} MB.`));
  if (!video) {
    const dataUrl = await readPart(file);
    signal.throwIfAborted();
    return send({ action: "image", dataUrl });
  }
  let transferId: string | undefined;
  const partSize = 3 * 1024 * 1024;
  try {
    for (let offset = 0; offset < file.size; offset += partSize) {
      const part = await readPart(file.slice(offset, offset + partSize));
      signal.throwIfAborted();
      const res = await send({ action: "upload", transferId, offset, total: file.size, chunk: part.split(",")[1] });
      if (res.clip) return res;
      transferId = res.transferId;
    }
    throw new Error(t("视频未完整导入，请重试。", "Video import was interrupted. Please try again."));
  } catch (e) {
    if (transferId) await send({ action: "cancel", transferId }).catch(() => {});
    throw e;
  }
}
