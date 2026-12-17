/**
 * Open Workflow Ecosystem ("Flow Packs") & Workflow Plaza UI Panel.
 * Dual-Tab Workbench:
 *  - Tab 1: "My Flows" (Installed Flow Packs, dynamic form, SHA-256 trust gate, live output & handoff)
 *  - Tab 2: "Workflow Plaza" (Curated Plaza catalog, category filter, source audit modal, 1-click install/uninstall, GitHub/local import)
 */

import type { PanelHost } from "./studio-panels";
import {
  t,
  isEn,
  pickPackTitle,
  pickPackDesc,
  pickPackUseCase,
  pickPackTags,
  pickCatLabel,
  localizeEn,
} from "../i18n";

function resolveWorkflowDesc(w: any, plazaPacks: any[]): string {
  if (!w) return "";
  if (w.enDescription) return pickPackDesc(w);
  const match = plazaPacks.find((p) => p.id === w.id);
  return pickPackDesc(match?.enDescription ? { ...w, enDescription: match.enDescription } : w);
}

function getDraftValues(state: any, pack: any): Record<string, any> {
  if (!state.workflowInputs) state.workflowInputs = {};
  if (!state.workflowInputs[pack.id]) {
    const isExternal = pack.source && pack.source !== "builtin";
    const init: Record<string, any> = {};
    for (const f of pack.inputs || []) {
      // SECURITY: Never prefill manifest default path for external pack image inputs!
      if (isExternal && f.type === "image") {
        init[f.id] = "";
      } else if (f.default !== undefined) {
        init[f.id] = f.default;
      } else {
        init[f.id] = f.type === "boolean" ? (f.required ? undefined : false) : f.type === "number" ? (f.required ? "" : f.min ?? 1) : "";
      }
    }
    state.workflowInputs[pack.id] = init;
  }
  return state.workflowInputs[pack.id];
}

function sourceLabel(src: string): string {
  if (src === "builtin") return t("官方内置", "Official");
  if (src === "workspace") return t("工作区", "Workspace");
  return t("个人扩展", "User Pack");
}

export function renderFlowsView(host: PanelHost): string {
  const { state, esc, icons } = host;
  const workflows: any[] = state.workflows || [];
  const plaza = state.plaza || {
    categories: [{ id: "all", label: t("全部精选", "All Featured"), enLabel: "All Featured" }],
    packs: [],
  };
  const plazaPacks: any[] = plaza.packs || [];
  const activeTab = state.flowsTab === "plaza" ? "plaza" : "installed";

  const topHeader = `
    <div class="cf-card">
      <div class="cf-card-head" style="flex-wrap:wrap;">
        <div>
          <h3 class="cf-card-title">${t("工作流中心 · Flow Packs & 广场", "Workflows · Flow Packs & Plaza")}</h3>
          <p class="cf-card-sub">${t(
            `在广场一键安装精选流水线，或管理本地 <span class="mono">~/.craft-flow/workflows/</span> 扩展工作流。`,
            `Install curated pipelines from Plaza, or manage local packs in <span class="mono">~/.craft-flow/workflows/</span>.`
          )}</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="cf-seg">
            <button class="cf-seg-btn ${activeTab === "installed" ? "is-active" : ""}" id="btn-flows-tab-installed">${t(
              `我的工作流 (${workflows.length})`,
              `My Flows (${workflows.length})`
            )}</button>
            <button class="cf-seg-btn ${activeTab === "plaza" ? "is-active" : ""}" id="btn-flows-tab-plaza">${t(
              `工作流广场 (${plazaPacks.length})`,
              `Workflow Plaza (${plazaPacks.length})`
            )}</button>
          </div>
          <button class="cf-btn" id="btn-wf-refresh">${t("刷新", "Refresh")}</button>
          <button class="cf-btn cf-btn-primary" id="btn-wf-open-create">${icons.plus} ${t("新建模板", "New Pack")}</button>
        </div>
      </div>
      ${activeTab === "installed" ? renderInstalledShelf(host, workflows) : renderPlazaToolbar(host, plaza)}
    </div>
  `;

  const createDrawer = state.showCreateWorkflow ? renderCreateDrawer(host) : "";
  const body =
    activeTab === "plaza"
      ? `<div id="cf-plaza-grid-wrap">${renderPlazaGrid(host, plazaPacks)}</div>`
      : renderInstalledRunner(host, workflows);

  return `
    <div class="cf-module-shell">
      <div class="cf-module-main">
        ${topHeader}
        ${createDrawer}
        ${body}
      </div>
    </div>
  `;
}

function renderInstalledShelf(host: PanelHost, workflows: any[]): string {
  const { state, esc } = host;
  const plazaPacks: any[] = state.plaza?.packs || [];
  const selectedId =
    state.selectedWorkflowId && workflows.some((w) => w.id === state.selectedWorkflowId)
      ? state.selectedWorkflowId
      : workflows[0]?.id || null;

  const packCards = workflows
    .map((w) => {
      const isSel = w.id === selectedId;
      const levelLabel =
        w.runtime === "script"
          ? w.source === "builtin"
            ? t("L2 脚本", "L2 Official Script")
            : t("L2 脚本", "L2 External Script")
          : t("L1 声明式", "L1 Declarative");
      return `
        <div class="cf-flow-card ${isSel ? "is-active" : ""}" data-wf-select="${esc(w.id)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <div style="display:flex;align-items:center;gap:6px;min-width:0;">
              <span class="cf-flow-badge mono">${esc(w.badge)}</span>
              <strong style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(pickPackTitle(w))}</strong>
            </div>
            <button
              class="cf-chip ${w.pinned ? "is-active" : ""}"
              data-wf-pin="${esc(w.id)}"
              data-wf-pinned="${w.pinned ? "1" : "0"}"
              style="height:20px;padding:0 6px;font-size:10px;"
              title="${esc(w.pinned ? t("取消钉选左侧栏", "Unpin from left rail") : t("钉选到左侧主轨", "Pin to left rail"))}"
            >${w.pinned ? t("已钉选", "Unpin") : t("钉选", "Pin to Rail")}</button>
          </div>
          <div style="font-size:11px;color:var(--cf-text-2);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
            ${esc(resolveWorkflowDesc(w, plazaPacks) || pickPackTitle(w))}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:2px;">
            <span class="cf-role-pill">${esc(levelLabel)}</span>
            <span class="cf-layer-badge mono">${esc(sourceLabel(w.source))}</span>
            ${!w.trusted ? `<span class="cf-layer-badge mono" style="color:var(--cf-amber);border-color:rgba(227,160,72,0.45);">${t("待信任", "Audit Required")}</span>` : ""}
            ${!w.valid ? `<span class="cf-layer-badge mono" style="color:var(--cf-accent);">${t("配置异常", "Invalid Config")}</span>` : ""}
          </div>
        </div>
      `;
    })
    .join("");

  return `<div class="cf-flow-shelf">${packCards}</div>`;
}

function renderPlazaToolbar(host: PanelHost, plaza: any): string {
  const { state, esc } = host;
  const cat = state.plazaCategory || "all";
  const categories = plaza.categories || [
    { id: "all", label: t("全部精选", "All Featured"), enLabel: "All Featured" },
  ];

  return `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div class="cf-chip-row">
          ${categories
            .map(
              (c: any) =>
                `<button class="cf-chip ${cat === c.id ? "is-active" : ""}" data-plaza-cat="${esc(c.id)}">${esc(pickCatLabel(c))}</button>`
            )
            .join("")}
        </div>
        <input
          id="inp-plaza-search"
          class="cf-input"
          style="width:210px;height:28px;"
          placeholder="${esc(t("搜索工作流、标签或用途…", "Search flows, tags, or use cases…"))}"
          value="${esc(state.plazaSearch || "")}"
        />
      </div>

      <div class="cf-path-bar">
        <input
          id="inp-plaza-import"
          class="cf-input mono"
          placeholder="${esc(t("粘贴 GitHub 目录/flow.json 链接，或输入本机工作流文件夹路径一键导入…", "Paste GitHub folder/flow.json URL or local workflow directory path…"))}"
          value="${esc(state.plazaImportInput || "")}"
        />
        <button class="cf-btn" id="btn-plaza-import" style="height:30px;white-space:nowrap;">${t("导入安装", "Import")}</button>
      </div>
    </div>
  `;
}

function renderPlazaGrid(host: PanelHost, packs: any[]): string {
  const { state, esc, icons } = host;
  const cat = state.plazaCategory || "all";
  const q = (state.plazaSearch || "").trim().toLowerCase();

  const filtered = packs.filter((p) => {
    if (cat !== "all" && p.category !== cat) return false;
    if (!q) return true;
    const hay = [
      p.id,
      p.name,
      p.zhName,
      p.author,
      p.description,
      p.enDescription,
      p.useCase,
      p.enUseCase,
      ...(Array.isArray(p.tags) ? p.tags : []),
      ...(Array.isArray(p.enTags) ? p.enTags : []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  if (!filtered.length) {
    return `<div class="cf-card" style="padding:36px;text-align:center;color:var(--cf-text-2);">${t(
      "当前筛选条件下没有匹配的工作流，试试切换分类或清空搜索词。",
      "No matching workflows found. Try another category or clear your search."
    )}</div>`;
  }

  const cards = filtered
    .map((p) => {
      const isScript = p.runtime === "script";
      const safetyBadge = isScript
        ? p.builtin
          ? `<span class="cf-layer-badge mono" style="color:var(--cf-amber);border-color:rgba(227,160,72,0.45);">${t("L2 官方脚本", "L2 Official Script")}</span>`
          : `<span class="cf-layer-badge mono" style="color:var(--cf-amber);border-color:rgba(227,160,72,0.45);">${t("L2 脚本 · 需审阅授信", "L2 External Script · Audit Required")}</span>`
        : `<span class="cf-role-pill">${t("L1 声明式 · 原语编排", "L1 Declarative")}</span>`;
      const originLabel = p.installedSource
        ? sourceLabel(p.installedSource)
        : p.origin === "remote"
        ? t("远端注册表", "Remote Registry")
        : t("官方精选", "Official Curated");
      const title = pickPackTitle(p);
      const subtitle = isEn()
        ? `${p.author || "Official"}${p.version ? ` · v${p.version}` : ""} · ${originLabel}`
        : `${p.name} · ${p.author || "Official"} · ${originLabel}`;
      const useCase = pickPackUseCase(p);
      return `
        <div class="cf-plaza-card ${p.installed ? "is-installed" : ""}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:7px;min-width:0;">
              <span class="cf-flow-badge mono">${esc(p.badge)}</span>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(title)}</div>
                <div class="mono" style="font-size:10px;color:var(--cf-text-3);">${esc(subtitle)}</div>
              </div>
            </div>
            ${p.featured ? `<span class="cf-layer-badge mono" style="color:var(--cf-accent-hover);border-color:rgba(232,84,50,0.4);">${t("首发精选", "Featured")}</span>` : ""}
          </div>

          <div class="cf-plaza-desc">${esc(pickPackDesc(p))}</div>
          ${useCase ? `<div class="cf-plaza-use">${esc(useCase)}</div>` : ""}

          <div class="cf-plaza-tags">
            ${safetyBadge}
            ${pickPackTags(p).map((tag: string) => `<span class="cf-plaza-tag">${esc(tag)}</span>`).join("")}
          </div>

          <div class="cf-plaza-foot">
            <button class="cf-btn" data-wf-inspect="${esc(p.id)}" style="height:28px;font-size:11px;">${t("看源码", "Inspect Source")}</button>
            ${
              p.installed
                ? `
                  <button class="cf-btn cf-btn-installed" data-plaza-open="${esc(p.id)}" style="flex:1;height:28px;font-size:11.5px;">${t("已安装 · 去运行 →", "Installed · Open →")}</button>
                  ${p.canUninstall ? `<button class="cf-icon-btn" data-plaza-uninstall="${esc(p.id)}" title="${esc(t("从本机卸载", "Uninstall"))}">${icons.trash}</button>` : ""}
                `
                : `<button class="cf-btn cf-btn-primary" data-plaza-install="${esc(p.id)}" style="flex:1;height:28px;font-size:11.5px;">${icons.plus} ${t("一键安装", "Install")}</button>`
            }
          </div>
        </div>
      `;
    })
    .join("");

  return `<div class="cf-plaza-grid">${cards}</div>`;
}

function renderCreateDrawer(host: PanelHost): string {
  const { state, esc, icons } = host;
  return `
    <div class="cf-card" style="border-color:rgba(232,84,50,0.45);">
      <div class="cf-card-head">
        <div>
          <h4 class="cf-card-title" style="font-size:13px;">${t(
            "创建自定义 Flow Pack（保存到 ~/.craft-flow/workflows/）",
            "Create Custom Flow Pack (saved to ~/.craft-flow/workflows/)"
          )}</h4>
          <p class="cf-card-sub">${t(
            "也可直接在 Antigravity 对话里说「帮我给 Craft Flow 建一个 XXX 工作流」，由 Agent 写好完整步骤或脚本并自动热加载。",
            'Or ask in Antigravity chat: "Create a Craft Flow workflow for ..." — the agent writes the steps or script and hot-reloads it.'
          )}</p>
        </div>
        <button class="cf-icon-btn" id="btn-wf-close-create">${icons.close}</button>
      </div>
      <div class="cf-wf-create-grid">
        <label class="cf-field">
          <span class="cf-field-label">${t("英文 ID (slug)", "Pack ID (slug)")}</span>
          <input id="inp-new-wf-id" class="cf-input mono" placeholder="my-polaroid-3d" value="${esc(state.newWfId || "")}" />
        </label>
        <label class="cf-field">
          <span class="cf-field-label">${t("中文显示名称", "Display Name")}</span>
          <input id="inp-new-wf-name" class="cf-input" placeholder="${esc(t("复古拍立得相框", "Retro Polaroid Frame"))}" value="${esc(state.newWfName || "")}" />
        </label>
        <label class="cf-field">
          <span class="cf-field-label">${t("角标 Badge", "Badge")}</span>
          <input id="inp-new-wf-badge" class="cf-input mono" placeholder="FLOW" value="${esc(state.newWfBadge || "FLOW")}" />
        </label>
        <label class="cf-field">
          <span class="cf-field-label">${t("运行级别", "Runtime Level")}</span>
          <select id="sel-new-wf-rt" class="cf-select" style="height:30px;">
            <option value="declarative" ${(state.newWfRuntime || "declarative") === "declarative" ? "selected" : ""}>${t("L1 纯声明式 JSON", "L1 Declarative JSON")}</option>
            <option value="script" ${state.newWfRuntime === "script" ? "selected" : ""}>${t("L2 Python 脚本", "L2 Python Script")}</option>
          </select>
        </label>
      </div>
      <div class="cf-prompt-row">
        <input id="inp-new-wf-desc" class="cf-input" placeholder="${esc(t("一句话描述工作流用途…", "One-line workflow description…"))}" value="${esc(state.newWfDesc || "")}" />
        <button class="cf-btn cf-btn-primary" id="btn-wf-do-create" style="height:30px;padding:0 14px;">${icons.plus} ${t("创建并钉选", "Create & Pin")}</button>
      </div>
    </div>
  `;
}

function renderInstalledRunner(host: PanelHost, workflows: any[]): string {
  const { state, esc, basename, icons } = host;
  const plazaPacks: any[] = state.plaza?.packs || [];
  const selectedId =
    state.selectedWorkflowId && workflows.some((w) => w.id === state.selectedWorkflowId)
      ? state.selectedWorkflowId
      : workflows[0]?.id || null;
  const activePack = workflows.find((w) => w.id === selectedId) || null;
  const proj = state.project;

  if (!activePack) {
    return `<div class="cf-card" style="padding:36px;text-align:center;color:var(--cf-text-2);">${t(
      "未发现可用工作流。点上方「工作流广场」一键安装精选模板吧！",
      "No workflows installed yet. Open Workflow Plaza above to install curated packs."
    )}</div>`;
  }

  const vals = getDraftValues(state, activePack);
  const matchingRuns = (proj?.workflowRuns || []).filter((r: any) => r.workflowId === activePack.id);
  // Strictly attribute results to THIS workflow only (never borrow another pack's output!)
  const latestRun = matchingRuns[matchingRuns.length - 1] || null;
  const imgUrl = latestRun?.previewImagePath ? state.imageCache.get(latestRun.previewImagePath) : null;
  const vidUrl = latestRun?.videoPath ? state.imageCache.get(latestRun.videoPath) : null;

  const formFields = (activePack.inputs || [])
    .map((f: any) => {
      const cur = vals[f.id] ?? "";
      const fLabel = isEn() ? localizeEn(f.enLabel || f.label) : f.label || f.enLabel;
      const fPlaceholder = isEn()
        ? localizeEn(f.enPlaceholder || f.placeholder || "")
        : f.placeholder || f.enPlaceholder || "";
      if (f.type === "select") {
        return `
          <label class="cf-field">
            <span class="cf-field-label">${esc(fLabel)}</span>
            <select class="cf-select" data-wf-input="${esc(f.id)}" style="height:30px;">
              ${(f.options || [])
                .map((o: any) => {
                  const oLabel = isEn() ? localizeEn(o.enLabel || o.label) : o.label || o.enLabel;
                  return `<option value="${esc(o.value)}" ${String(cur) === String(o.value) ? "selected" : ""}>${esc(oLabel)}</option>`;
                })
                .join("")}
            </select>
          </label>
        `;
      }
      if (f.type === "number") {
        const min = f.min ?? 0;
        const max = f.max ?? 100;
        const step = f.step ?? 1;
        return `
          <div class="cf-slider-row">
            <div class="cf-slider-head">
              <span>${esc(fLabel)}</span>
              <span class="cf-slider-val" id="val-wf-${esc(f.id)}">${esc(cur)}</span>
            </div>
            <input type="range" data-wf-slider="${esc(f.id)}" min="${min}" max="${max}" step="${step}" value="${esc(cur)}" />
          </div>
        `;
      }
      if (f.type === "boolean") {
        return `
          <label class="cf-flow-toggle">
            <input type="checkbox" data-wf-check="${esc(f.id)}" ${cur ? "checked" : ""} />
            <span>${esc(fLabel)}</span>
          </label>
        `;
      }
      if (f.type === "textarea") {
        return `
          <label class="cf-field">
            <span class="cf-field-label">${esc(fLabel)}</span>
            <textarea class="cf-ai-textarea" data-wf-input="${esc(f.id)}" placeholder="${esc(fPlaceholder)}" style="min-height:66px;">${esc(cur)}</textarea>
          </label>
        `;
      }
      if (f.type === "image") {
        return `
          <div class="cf-field">
            <span class="cf-field-label">${esc(fLabel)}</span>
            <div style="display:flex;gap:6px;">
              <input class="cf-input mono" style="flex:1;" data-wf-input="${esc(f.id)}" value="${esc(cur)}" placeholder="${esc(fPlaceholder || "/path/to/image.png")}" />
              <button class="cf-btn" data-wf-upload="${esc(f.id)}" style="height:30px;">${t("上传", "Upload")}</button>
              <input type="file" data-wf-file="${esc(f.id)}" accept="image/*" style="display:none;" />
            </div>
          </div>
        `;
      }
      return `
        <label class="cf-field">
          <span class="cf-field-label">${esc(fLabel)}</span>
          <input class="cf-input" data-wf-input="${esc(f.id)}" value="${esc(cur)}" placeholder="${esc(fPlaceholder)}" />
        </label>
      `;
    })
    .join("");

  const shaShort = esc((activePack.packSha256 || activePack.entrySha256 || "").slice(0, 16));
  const fileCount = activePack.fileCount || 1;
  const trustBanner =
    activePack.runtime === "script" && !activePack.trusted
      ? `
        <div class="cf-trust-gate">
          <div style="font-weight:600;color:var(--cf-amber);font-size:12px;">${t(
            "外部本地脚本安全确认（必须先审阅源码）",
            "External Script Trust Gate (Source Audit Required)"
          )}</div>
          <div style="font-size:11px;color:var(--cf-text-2);line-height:1.45;">
            ${t(
              `此工作流包含本地可执行脚本（${fileCount} 个文件），将以当前系统用户权限运行：<span class="mono">${esc(activePack.entryPath)}</span><br/>整包 SHA-256：<span class="mono">${shaShort}…</span>（任何文件变更后自动撤销信任）`,
              `This workflow contains a local script (${fileCount} ${fileCount === 1 ? "file" : "files"}) running with your user permissions: <span class="mono">${esc(activePack.entryPath)}</span><br/>Pack SHA-256: <span class="mono">${shaShort}…</span> (trust revokes automatically on any file change)`
            )}
          </div>
          <div style="display:flex;gap:8px;">
            <button class="cf-btn cf-btn-amber" data-wf-inspect="${esc(activePack.id)}" style="height:28px;">${t(
              "审阅全部源码并确认信任 →",
              "Audit Source & Trust →"
            )}</button>
          </div>
        </div>
      `
      : "";

  const scopePill =
    activePack.projectScope === "active"
      ? `<span class="cf-layer-badge mono" title="${esc(
          t("此工作流可复用当前活跃工程图层，并在运行前自动备份", "Reuses layers from the active project with an automatic pre-run backup")
        )}">${t("作用于当前工程", "Active Project")}</span>`
      : `<span class="cf-layer-badge mono" title="${esc(
          t("运行将自动新建独立工程，不会覆盖现有精修图层", "Creates an isolated new project without modifying your current layers")
        )}">${t("独立新工程", "New Project")}</span>`;

  const extractHint =
    activePack.id === "naked-eye-3d" && proj?.layers?.length >= 2
      ? `<div class="cf-flow-context-pill">${t(
          `已检测到当前工程含 <strong>${proj.layers.length} 个 Extract RGBA 图层</strong> — 图片路径留空可直接零成本生成破框裸眼 3D！`,
          `Detected <strong>${proj.layers.length} Extract RGBA layers</strong> in this project — leave Image Path blank to render Naked-Eye 3D at zero API cost.`
        )}</div>`
      : "";

  const activeTitle = pickPackTitle(activePack);
  const runnerHeading = isEn()
    ? activeTitle
    : activePack.zhName && activePack.name && activePack.zhName !== activePack.name
    ? `${activePack.zhName} · ${activePack.name}`
    : activeTitle;

  return `
    <div class="cf-flow-runner-grid">
      <div class="cf-card">
        <div class="cf-card-head">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="cf-flow-badge mono">${esc(activePack.badge)}</span>
              <h3 class="cf-card-title">${esc(runnerHeading)}</h3>
              ${scopePill}
            </div>
            <p class="cf-card-sub">${esc(resolveWorkflowDesc(activePack, plazaPacks))}</p>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button class="cf-chip" data-wf-inspect="${esc(activePack.id)}">${t("看源码", "Inspect Source")}</button>
            ${activePack.source === "user" ? `<button class="cf-icon-btn" data-plaza-uninstall="${esc(activePack.id)}" title="${esc(t("卸载工作流", "Delete"))}">${icons.trash}</button>` : ""}
          </div>
        </div>

        <div class="mono" style="font-size:10px;color:var(--cf-text-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${esc(activePack.author)} · v${esc(activePack.version)} · ${esc(activePack.manifestPath)}
        </div>

        ${extractHint}
        ${trustBanner}

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${formFields || `<div style="font-size:12px;color:var(--cf-text-3);">${t("此工作流无需额外输入参数，可直接运行。", "No extra parameters required. Ready to run.")}</div>`}
        </div>

        <button
          class="cf-btn cf-btn-primary"
          id="btn-wf-run"
          style="height:34px;margin-top:4px;"
          ${!activePack.valid || (activePack.runtime === "script" && !activePack.trusted) ? "disabled" : ""}
        >
          ${icons.spark} ${esc(t(`运行「${activePack.zhName}」`, activeTitle ? `Run ${activeTitle}` : "Run Flow"))}
        </button>
      </div>

      <div class="cf-card">
        <div class="cf-card-head">
          <div>
            <h4 class="cf-card-title" style="font-size:13px;">${t("工作流产出预览 & 跨模块流转", "Output Preview & Handoff")}</h4>
            <p class="cf-card-sub">${latestRun ? esc(latestRun.summary) : t(
              "运行后结果会自动挂载到当前工程，并可一键送入拆图层 / 视差片 / 剪成片继续精修。",
              "Outputs attach automatically to the project for 1-click handoff to Extract, Parallax, SVG, or Scene Builder."
            )}</p>
          </div>
        </div>

        ${
          vidUrl
            ? `<video class="cf-video-player" src="${vidUrl}" controls autoplay loop muted style="max-height:360px;"></video>`
            : ""
        }

        ${
          imgUrl
            ? `<div class="cf-result-frame" style="min-height:220px;"><img src="${imgUrl}" alt="Flow Output" style="max-height:380px;" /></div>`
            : !vidUrl
            ? `<div class="cf-result-frame" style="min-height:260px;color:var(--cf-text-3);font-size:12px;text-align:center;padding:24px;">
                ${t("在左侧填好参数并点击「运行」，高清成品图与动态视频将直接展示于此", "Configure parameters and click Run to preview generated images and video here.")}
              </div>`
            : ""
        }

        ${
          latestRun?.outputs?.length
            ? `
              <div style="display:flex;flex-direction:column;gap:4px;">
                ${latestRun.outputs
                  .map(
                    (o: any) => `
                  <div class="mono" style="font-size:10.5px;color:var(--cf-text-2);display:flex;align-items:center;gap:6px;overflow:hidden;">
                    <span class="cf-role-pill">${esc(o.kind)}</span>
                    <span style="white-space:nowrap;">${esc(o.label)}</span>
                    <span style="color:var(--cf-text-3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(basename(o.path))}</span>
                  </div>
                `
                  )
                  .join("")}
              </div>
              <div class="cf-chip-row" style="margin-top:4px;">
                <button class="cf-chip" data-wf-handoff="extract">${t("去拆图层精修 →", "Edit in Extract →")}</button>
                <button class="cf-chip" data-wf-handoff="parallax">${t("去视差片调运镜 →", "Open in Parallax →")}</button>
                <button class="cf-chip" data-wf-handoff="svg">${t("去改矢量调文字 →", "Edit in SVG →")}</button>
                <button class="cf-chip is-active" data-wf-handoff="timeline">${t("去剪成片加配乐 →", "Open in Scene Builder →")}</button>
              </div>
            `
            : ""
        }
      </div>
    </div>
  `;
}

export function bindFlowsEvents(host: PanelHost) {
  const { state, callTool, ensureAsset, hydrate, setBusy, clearBusy, toast, render, openSourceModal } = host;
  const workflows: any[] = state.workflows || [];
  const selectedId =
    state.selectedWorkflowId && workflows.some((w) => w.id === state.selectedWorkflowId)
      ? state.selectedWorkflowId
      : workflows[0]?.id || null;
  if (selectedId && state.selectedWorkflowId !== selectedId) {
    state.selectedWorkflowId = selectedId;
  }
  const activePack = workflows.find((w) => w.id === selectedId) || null;

  // Lazy load latest workflow output preview & video (strictly for selectedId!)
  const runs = state.project?.workflowRuns || [];
  const lastRun = runs.filter((r: any) => r.workflowId === selectedId).slice(-1)[0] || null;
  if (lastRun?.previewImagePath && !state.imageCache.has(lastRun.previewImagePath)) {
    ensureAsset(lastRun.previewImagePath).then((u) => {
      if (u) render();
    });
  }
  if (lastRun?.videoPath && !state.imageCache.has(lastRun.videoPath)) {
    ensureAsset(lastRun.videoPath).then((u) => {
      if (u) render();
    });
  }

  // Dual Tab switchers
  document.getElementById("btn-flows-tab-installed")?.addEventListener("click", () => {
    state.flowsTab = "installed";
    render();
  });
  document.getElementById("btn-flows-tab-plaza")?.addEventListener("click", () => {
    state.flowsTab = "plaza";
    render();
  });

  function bindPlazaCardActions(scopeEl: ParentNode = document) {
    const runPlazaInstall = async (payload: Record<string, unknown>, label: string, openOnDone = false) => {
      try {
        const res = await callTool("studio_manage_flow_packs", { action: "install", ...payload });
        if (Array.isArray(res.workflows)) state.workflows = res.workflows;
        if (res.plaza) state.plaza = res.plaza;
        if (openOnDone && res.installed?.id) {
          state.selectedWorkflowId = res.installed.id;
          state.flowsTab = "installed";
        }
        const installedPack = Array.isArray(state.workflows)
          ? state.workflows.find((w: any) => w.id === res.installed?.id)
          : null;
        const installedName = installedPack ? pickPackTitle(installedPack) : res.installed?.name || label;
        toast(
          res.installed?.requiresUserTrust
            ? t(
                `已安装「${installedName}」（包含 L2 脚本，运行前请在源码审计弹窗确认信任）`,
                `Installed "${installedName}" (contains L2 script — audit source & trust before running)`
              )
            : t(
                `已安装「${installedName}」，可立即运行！`,
                `Installed "${installedName}". Ready to run!`
              ),
          "accent"
        );
        render();
        return true;
      } catch (err: any) {
        const msg = String(err?.message || t("安装失败", "Install failed"));
        const sc = err?.structuredContent;
        if ((sc?.packExists || msg.includes("已存在于本地目录")) && !payload.overwrite && host.openConfirmModal) {
          const prevSha = typeof sc?.existingSha === "string" ? sc.existingSha.trim() : "";
          const targetWfId = typeof sc?.workflowId === "string" ? sc.workflowId.trim() : "";
          if (!prevSha) {
            toast(
              t(
                `${msg}（未获取到有效的本地目录指纹，已拒绝盲目覆盖）`,
                `${msg} (no valid local directory digest; blind overwrite refused)`
              ),
              "error"
            );
            return false;
          }
          const shaShort = prevSha.slice(0, 20);
          const shaLine = t(
            `\n当前本地目录指纹：${shaShort}…（若确认期间本地文件再变动或目录消失将自动中止）`,
            `\nLocal digest: ${shaShort}… (aborts automatically if local files change or vanish before confirmation)`
          );
          host.openConfirmModal({
            title: t("覆盖已有本地工作流？", "Overwrite existing local workflow?"),
            message: t(
              `${msg}${shaLine}\n\n确认覆盖将替换 ~/.craft-flow/workflows/ 下的同名目录，并清空旧授信记录。`,
              `${msg}${shaLine}\n\nOverwriting will replace the matching folder in ~/.craft-flow/workflows/ and revoke any previous trust record.`
            ),
            confirmLabel: t("确认覆盖安装", "Overwrite & Install"),
            onConfirm: async () => {
              await runPlazaInstall(
                {
                  ...payload,
                  overwrite: true,
                  expectedPrevSha: prevSha,
                  ...(targetWfId ? { expectedId: targetWfId } : {}),
                },
                label,
                openOnDone
              );
            },
          });
          return false;
        }
        toast(msg, "error");
        return false;
      }
    };

    scopeEl.querySelectorAll<HTMLButtonElement>("[data-plaza-install]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        const id = btn.dataset.plazaInstall!;
        btn.disabled = true;
        const ok = await runPlazaInstall({ workflowId: id, pin: false }, id, false);
        if (!ok) btn.disabled = false;
      });
    });

    scopeEl.querySelectorAll<HTMLElement>("[data-plaza-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedWorkflowId = btn.dataset.plazaOpen!;
        state.flowsTab = "installed";
        render();
      });
    });

    scopeEl.querySelectorAll<HTMLButtonElement>("[data-plaza-uninstall]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.disabled) return;
        const id = btn.dataset.plazaUninstall!;
        const doUninstall = async () => {
          btn.disabled = true;
          try {
            const res = await callTool("studio_manage_flow_packs", {
              action: "uninstall",
              workflowId: id,
            });
            if (Array.isArray(res.workflows)) state.workflows = res.workflows;
            if (res.plaza) state.plaza = res.plaza;
            toast(t(`已卸载工作流「${id}」`, `Uninstalled workflow "${id}"`), "info");
            render();
          } catch (err: any) {
            btn.disabled = false;
            toast(err?.message || t("卸载失败", "Uninstall failed"), "error");
          }
        };
        if (host.openConfirmModal) {
          host.openConfirmModal({
            title: t("卸载工作流", "Uninstall Workflow"),
            message: t(
              `确定要卸载工作流「${id}」吗？（不会删除已生成的历史工程文件）`,
              `Uninstall workflow "${id}"? Existing project outputs will not be deleted.`
            ),
            confirmLabel: t("确认卸载", "Uninstall"),
            onConfirm: doUninstall,
          });
        } else {
          void doUninstall();
        }
      });
    });

    scopeEl.querySelectorAll<HTMLElement>("[data-wf-inspect]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = btn.dataset.wfInspect!;
        try {
          const res = await callTool("studio_manage_flow_packs", {
            action: "inspect_source",
            workflowId: id,
          });
          if (openSourceModal && res.source) {
            openSourceModal(res.source);
          }
        } catch (err: any) {
          toast(err?.message || t("读取源码失败", "Failed to load source"), "error");
        }
      });
    });
  }

  // Plaza category filter & partial-DOM search (preserves input focus & Chinese IME!)
  document.querySelectorAll<HTMLElement>("[data-plaza-cat]").forEach((el) => {
    el.addEventListener("click", () => {
      state.plazaCategory = el.dataset.plazaCat || "all";
      render();
    });
  });

  const searchEl = document.getElementById("inp-plaza-search") as HTMLInputElement | null;
  if (searchEl) {
    let composing = false;
    const updatePlazaListOnly = () => {
      state.plazaSearch = searchEl.value;
      const wrap = document.getElementById("cf-plaza-grid-wrap");
      if (wrap) {
        wrap.innerHTML = renderPlazaGrid(host, state.plaza?.packs || []);
        bindPlazaCardActions(wrap);
      }
    };
    searchEl.addEventListener("compositionstart", () => {
      composing = true;
    });
    searchEl.addEventListener("compositionend", () => {
      composing = false;
      updatePlazaListOnly();
    });
    searchEl.addEventListener("input", () => {
      if (!composing) updatePlazaListOnly();
    });
  }

  document.getElementById("inp-plaza-import")?.addEventListener("input", (e) => {
    state.plazaImportInput = (e.target as HTMLInputElement).value;
  });

  document.getElementById("btn-plaza-import")?.addEventListener("click", async () => {
    const raw = (state.plazaImportInput || "").trim();
    if (!raw) return toast(t("请先粘贴 HTTPS GitHub 链接或本地目录路径", "Paste an HTTPS GitHub URL or local directory path first"), "error");
    const isUrl = /^https?:\/\//i.test(raw);
    const doImport = async (overwrite = false, expectedPrevSha = "", expectedId = "") => {
      setBusy(t("正在导入外部 Flow Pack", "Importing external Flow Pack"), raw);
      try {
        const res = await callTool("studio_manage_flow_packs", {
          action: "install",
          ...(isUrl ? { sourceUrl: raw } : { localDir: raw }),
          overwrite,
          ...(expectedPrevSha ? { expectedPrevSha } : {}),
          ...(expectedId ? { expectedId } : {}),
          pin: false,
        });
        if (Array.isArray(res.workflows)) state.workflows = res.workflows;
        if (res.plaza) state.plaza = res.plaza;
        state.plazaImportInput = "";
        if (res.installed?.id) {
          state.selectedWorkflowId = res.installed.id;
          state.flowsTab = "installed";
        }
        const importedPack = Array.isArray(state.workflows)
          ? state.workflows.find((w: any) => w.id === res.installed?.id)
          : null;
        const importedName = importedPack ? pickPackTitle(importedPack) : res.installed?.name || raw;
        toast(
          res.installed?.requiresUserTrust
            ? t(
                `已导入「${importedName}」（包含 L2 脚本，运行前请在源码审计弹窗确认信任）`,
                `Imported "${importedName}" (contains L2 script — audit source & trust before running)`
              )
            : t(
                `已成功导入工作流「${importedName}」`,
                `Imported workflow "${importedName}"`
              ),
          "accent"
        );
      } catch (err: any) {
        const msg = String(err?.message || t("导入失败", "Import failed"));
        const sc = err?.structuredContent;
        if ((sc?.packExists || msg.includes("已存在于本地目录")) && !overwrite && host.openConfirmModal) {
          const prevSha = typeof sc?.existingSha === "string" ? sc.existingSha.trim() : "";
          const targetWfId = typeof sc?.workflowId === "string" ? sc.workflowId.trim() : "";
          clearBusy();
          if (!prevSha) {
            toast(
              t(
                `${msg}（未获取到有效的本地目录指纹，已拒绝盲目覆盖）`,
                `${msg} (no valid local directory digest; blind overwrite refused)`
              ),
              "error"
            );
            return;
          }
          const shaShort = prevSha.slice(0, 20);
          const shaLine = t(
            `\n当前本地目录指纹：${shaShort}…（若确认期间本地文件、目录或目标 ID 变动将自动中止）`,
            `\nLocal digest: ${shaShort}… (aborts automatically if local files, folder, or target ID change before confirmation)`
          );
          host.openConfirmModal({
            title: t("覆盖已有本地工作流？", "Overwrite existing local workflow?"),
            message: t(
              `${msg}${shaLine}\n\n确认覆盖将替换 ~/.craft-flow/workflows/ 下的同名目录。`,
              `${msg}${shaLine}\n\nOverwriting will replace the matching folder in ~/.craft-flow/workflows/.`
            ),
            confirmLabel: t("确认覆盖导入", "Overwrite & Import"),
            onConfirm: async () => {
              await doImport(true, prevSha, targetWfId);
            },
          });
          return;
        }
        toast(msg, "error");
      } finally {
        clearBusy();
      }
    };
    await doImport(false);
  });

  bindPlazaCardActions(document);

  document.querySelectorAll<HTMLElement>("[data-wf-select]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("[data-wf-pin]")) return;
      state.selectedWorkflowId = el.dataset.wfSelect!;
      render();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-wf-pin]").forEach((el) => {
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = el.dataset.wfPin!;
      const pinned = el.dataset.wfPinned === "1";
      try {
        const res = await callTool("studio_manage_flow_packs", {
          action: pinned ? "unpin" : "pin",
          workflowId: id,
        });
        if (Array.isArray(res.workflows)) state.workflows = res.workflows;
        if (res.plaza) state.plaza = res.plaza;
        toast(
          pinned ? t("已取消左侧栏钉选", "Unpinned from left rail") : t("已钉选到左侧主轨", "Pinned to left rail"),
          "accent"
        );
        render();
      } catch (err: any) {
        toast(err?.message || t("操作失败", "Action failed"), "error");
      }
    });
  });

  document.getElementById("btn-wf-refresh")?.addEventListener("click", async () => {
    try {
      const res = await callTool("studio_refresh_workflows", {});
      if (Array.isArray(res.workflows)) state.workflows = res.workflows;
      if (res.workflowRoots) state.workflowRoots = res.workflowRoots;
      if (res.plaza) state.plaza = res.plaza;
      const installedCount = state.workflows.length;
      const plazaCount = state.plaza?.packs?.length || 0;
      toast(
        t(
          `已同步工作流与广场目录（已装 ${installedCount} / 广场 ${plazaCount}）`,
          `Synced workflows & Plaza (${installedCount} installed / ${plazaCount} in Plaza)`
        ),
        "info"
      );
      render();
    } catch (err: any) {
      toast(err?.message || t("刷新失败", "Refresh failed"), "error");
    }
  });

  document.getElementById("btn-wf-open-create")?.addEventListener("click", () => {
    state.showCreateWorkflow = !state.showCreateWorkflow;
    render();
  });
  document.getElementById("btn-wf-close-create")?.addEventListener("click", () => {
    state.showCreateWorkflow = false;
    render();
  });

  document.getElementById("inp-new-wf-id")?.addEventListener("input", (e) => {
    state.newWfId = (e.target as HTMLInputElement).value;
  });
  document.getElementById("inp-new-wf-name")?.addEventListener("input", (e) => {
    state.newWfName = (e.target as HTMLInputElement).value;
  });
  document.getElementById("inp-new-wf-badge")?.addEventListener("input", (e) => {
    state.newWfBadge = (e.target as HTMLInputElement).value;
  });
  document.getElementById("sel-new-wf-rt")?.addEventListener("change", (e) => {
    state.newWfRuntime = (e.target as HTMLSelectElement).value;
  });
  document.getElementById("inp-new-wf-desc")?.addEventListener("input", (e) => {
    state.newWfDesc = (e.target as HTMLInputElement).value;
  });

  document.getElementById("btn-wf-do-create")?.addEventListener("click", async () => {
    const id = (state.newWfId || "").trim();
    const name = (state.newWfName || "").trim();
    if (!id) return toast(t("请输入英文 slug ID（如 polaroid-3d）", "Enter an English slug ID (e.g. polaroid-3d)"), "error");
    try {
      const res = await callTool("studio_create_flow_pack", {
        id,
        name: name || id,
        zhName: name || id,
        badge: state.newWfBadge || "FLOW",
        runtime: state.newWfRuntime || "declarative",
        description: state.newWfDesc || "",
        pin: true,
      });
      if (Array.isArray(res.workflows)) state.workflows = res.workflows;
      if (res.plaza) state.plaza = res.plaza;
      state.selectedWorkflowId = res.created?.id || id;
      state.flowsTab = "installed";
      state.showCreateWorkflow = false;
      state.newWfId = "";
      state.newWfName = "";
      state.newWfDesc = "";
      toast(
        t(
          `已创建并热加载「${name || id}」至 ~/.craft-flow/workflows/`,
          `Created & hot-reloaded "${name || id}" in ~/.craft-flow/workflows/`
        ),
        "accent"
      );
      render();
    } catch (err: any) {
      toast(err?.message || t("创建工作流失败", "Failed to create workflow"), "error");
    }
  });

  if (activePack && state.flowsTab !== "plaza") {
    const vals = getDraftValues(state, activePack);

    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("[data-wf-input]").forEach((el) => {
      const evName = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evName, () => {
        vals[el.dataset.wfInput!] = el.value;
      });
    });

    document.querySelectorAll<HTMLInputElement>("[data-wf-slider]").forEach((el) => {
      el.addEventListener("input", () => {
        const key = el.dataset.wfSlider!;
        vals[key] = Number(el.value);
        const readout = document.getElementById(`val-wf-${key}`);
        if (readout) readout.textContent = el.value;
      });
    });

    document.querySelectorAll<HTMLInputElement>("[data-wf-check]").forEach((el) => {
      el.addEventListener("change", () => {
        vals[el.dataset.wfCheck!] = el.checked;
      });
    });

    document.querySelectorAll<HTMLElement>("[data-wf-upload]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fid = btn.dataset.wfUpload!;
        const fileEl = document.querySelector<HTMLInputElement>(`[data-wf-file="${CSS.escape(fid)}"]`);
        fileEl?.click();
      });
    });

    document.querySelectorAll<HTMLInputElement>("[data-wf-file]").forEach((inp) => {
      inp.addEventListener("change", async () => {
        const f = inp.files?.[0];
        if (!f) return;
        if (f.size > 6 * 1024 * 1024) {
          const sizeMb = (f.size / 1024 / 1024).toFixed(1);
          toast(
            t(
              `图片过大（${sizeMb} MB），侧栏直传上限为 6 MB，大图请直接填写本地路径。`,
              `Image too large (${sizeMb} MB). Direct upload limit is 6 MB — paste a local file path instead.`
            ),
            "error"
          );
          return;
        }
        const fid = inp.dataset.wfFile!;
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = () => reject(new Error(t("读取图片失败", "Failed to read image")));
            r.readAsDataURL(f);
          });
          // Upload Flow Pack inputs into project-independent uploads/ storage so deleting an old project NEVER breaks a new Flow project!
          const uploaded = await callTool<{ path: string }>("studio_upload_image", {
            name: f.name,
            dataUrl,
          });
          vals[fid] = uploaded.path;
          toast(t(`已载入图片：${f.name}`, `Loaded image: ${f.name}`), "info");
          render();
        } catch (err: any) {
          toast(err?.message || t("上传图片失败", "Failed to upload image"), "error");
        }
      });
    });

    document.getElementById("btn-wf-run")?.addEventListener("click", async () => {
      // Respect projectScope: only reuse current active project for explicit projectScope='active' packs (like naked-eye-3d with no new imagePath)!
      const reuseActive =
        activePack.projectScope === "active" &&
        !(activePack.id === "naked-eye-3d" && Boolean(vals.imagePath));
      setBusy(
        t(`正在运行工作流「${activePack.zhName}」`, `Running "${pickPackTitle(activePack)}"`),
        reuseActive
          ? t("作用于当前工程（运行前已自动备份）", "Running on active project (auto-backed up before run)")
          : t("正在独立新工程中运行工作流（不覆盖当前工程图层）", "Running in an isolated new project (current layers preserved)")
      );
      try {
        const res = await callTool("studio_run_flow_pack", {
          workflowId: activePack.id,
          ...(reuseActive && state.project?.id ? { projectId: state.project.id } : {}),
          inputs: vals,
        });
        hydrate({ ...res, requestedMode: "flows", requestedFlowsTab: "installed", forceRefresh: true });
        if (res.run?.previewImagePath) await ensureAsset(res.run.previewImagePath);
        if (res.run?.videoPath) await ensureAsset(res.run.videoPath);
        toast(res.run?.summary || t("工作流执行完成！", "Workflow completed!"), "accent");
      } catch (err: any) {
        toast(err?.message || t("工作流运行失败", "Workflow failed"), "error");
      } finally {
        clearBusy();
      }
    });

    document.querySelectorAll<HTMLElement>("[data-wf-handoff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeModule = btn.dataset.wfHandoff!;
        render();
      });
    });
  }
}
