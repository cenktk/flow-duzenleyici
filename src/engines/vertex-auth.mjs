import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { proxyFetch } from "./http.mjs";
import { getEnhancedPath } from "./runtime-env.mjs";

const execFileAsync = promisify(execFile);

export const DEFAULT_VERTEX_LOCATION = "global";
export const DEFAULT_VERTEX_VEO_LOCATION = "us-central1";
export const DEFAULT_VERTEX_VEO_MODEL = "veo-3.1-generate-001";
const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

const VALID_PROJECT_RE = /^[a-z][a-z0-9-]{4,62}$|^\d{5,20}$/i;
const VALID_LOCATION_RE = /^(?:global|[a-z]+-[a-z0-9-]+)$/i;

// In-memory short-lived access token cache (NEVER persisted to disk!)
let tokenCache = {
  cacheKey: "",
  accessToken: "",
  quotaProjectId: "",
  expiresAtMs: 0,
};

export function clearVertexTokenCache() {
  tokenCache = { cacheKey: "", accessToken: "", quotaProjectId: "", expiresAtMs: 0 };
}

function isExecutableFile(p) {
  if (!p || typeof p !== "string") return false;
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function findGcloudBinary() {
  const home = os.homedir();
  const candidates = [
    process.env.CRAFT_FLOW_GCLOUD,
    "/opt/homebrew/bin/gcloud",
    "/usr/local/bin/gcloud",
    "/opt/homebrew/share/google-cloud-sdk/bin/gcloud",
    "/usr/local/share/google-cloud-sdk/bin/gcloud",
    path.join(home, "google-cloud-sdk", "bin", "gcloud"),
    "/usr/bin/gcloud",
    ...String(process.env.PATH || "")
      .split(path.delimiter)
      .filter(Boolean)
      .map((dir) => path.join(dir, process.platform === "win32" ? "gcloud.cmd" : "gcloud")),
  ].filter(Boolean);

  for (const c of candidates) {
    if (isExecutableFile(c)) return path.resolve(c);
  }
  return null;
}

export function resolveUserOauthAdcPath() {
  if (process.platform === "win32" && process.env.APPDATA) {
    return path.join(process.env.APPDATA, "gcloud", "application_default_credentials.json");
  }
  return path.join(os.homedir(), ".config", "gcloud", "application_default_credentials.json");
}

export function resolveAdcFilePath({ preference = "" } = {}) {
  const pref = String(preference || process.env.CRAFT_FLOW_VERTEX_CREDENTIAL_SOURCE || "auto")
    .trim()
    .toLowerCase();
  const userAdc = resolveUserOauthAdcPath();
  const explicit = String(process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim();

  if (pref === "user_oauth") return userAdc;
  if (pref === "env_adc" && explicit) return path.resolve(explicit);

  // Default "auto": prefer personal browser OAuth ADC (~/.config/gcloud/application_default_credentials.json)
  // when present so interactive `gcloud auth application-default login` is never silently shadowed by an unrelated
  // legacy GOOGLE_APPLICATION_CREDENTIALS service-account file; fall back to GOOGLE_APPLICATION_CREDENTIALS if absent.
  if (fs.existsSync(userAdc)) return userAdc;
  if (explicit) return path.resolve(explicit);
  return userAdc;
}

function readGcloudDefaultProject() {
  try {
    const baseDir =
      process.env.CLOUDSDK_CONFIG ||
      (process.platform === "win32" && process.env.APPDATA
        ? path.join(process.env.APPDATA, "gcloud")
        : path.join(os.homedir(), ".config", "gcloud"));
    const activeCfgFile = path.join(baseDir, "active_config");
    let cfgName = "default";
    if (fs.existsSync(activeCfgFile)) {
      const active = fs.readFileSync(activeCfgFile, "utf8").trim();
      if (active && /^[a-zA-Z0-9._-]+$/.test(active)) cfgName = active;
    }
    const cfgFile = path.join(baseDir, "configurations", `config_${cfgName}`);
    if (!fs.existsSync(cfgFile)) return "";
    const text = fs.readFileSync(cfgFile, "utf8");
    let inCore = false;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || line.startsWith(";")) continue;
      if (line.startsWith("[")) {
        inCore = line.toLowerCase() === "[core]";
        continue;
      }
      if (inCore) {
        const m = line.match(/^project\s*=\s*(.+)$/i);
        if (m) return m[1].trim();
      }
    }
  } catch {}
  return "";
}

function readGcloudActiveAccount() {
  try {
    const baseDir =
      process.env.CLOUDSDK_CONFIG ||
      (process.platform === "win32" && process.env.APPDATA
        ? path.join(process.env.APPDATA, "gcloud")
        : path.join(os.homedir(), ".config", "gcloud"));
    const activeCfgFile = path.join(baseDir, "active_config");
    let cfgName = "default";
    if (fs.existsSync(activeCfgFile)) {
      const active = fs.readFileSync(activeCfgFile, "utf8").trim();
      if (active && /^[a-zA-Z0-9._-]+$/.test(active)) cfgName = active;
    }
    const cfgFile = path.join(baseDir, "configurations", `config_${cfgName}`);
    if (!fs.existsSync(cfgFile)) return "";
    const text = fs.readFileSync(cfgFile, "utf8");
    let inCore = false;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || line.startsWith(";")) continue;
      if (line.startsWith("[")) {
        inCore = line.toLowerCase() === "[core]";
        continue;
      }
      if (inCore) {
        const m = line.match(/^account\s*=\s*(.+)$/i);
        if (m) return m[1].trim();
      }
    }
  } catch {}
  return "";
}

function readAdcMetadataSafe(adcPath) {
  if (!adcPath || !fs.existsSync(adcPath)) {
    return { exists: false, type: "", quotaProjectId: "", accountHint: "", hasRefreshFields: false, readError: null };
  }
  try {
    const raw = fs.readFileSync(adcPath, "utf8");
    const parsed = JSON.parse(raw);
    const type = String(parsed?.type || "").trim();
    const quotaProjectId = String(parsed?.quota_project_id || parsed?.project_id || "").trim();
    const accountHint = String(parsed?.client_email || parsed?.account || "").trim();
    const hasServiceAccountFields = Boolean(
      type === "service_account" &&
        typeof parsed?.client_email === "string" &&
        parsed.client_email.trim() &&
        typeof parsed?.private_key === "string" &&
        parsed.private_key.includes("BEGIN")
    );
    const hasRefreshFields = Boolean(
      type === "authorized_user" &&
        typeof parsed?.client_id === "string" &&
        parsed.client_id.trim() &&
        typeof parsed?.client_secret === "string" &&
        parsed.client_secret.trim() &&
        typeof parsed?.refresh_token === "string" &&
        parsed.refresh_token.trim()
    );
    return {
      exists: true,
      type,
      quotaProjectId,
      accountHint,
      hasRefreshFields: hasRefreshFields || hasServiceAccountFields,
      readError: null,
    };
  } catch (err) {
    return {
      exists: true,
      type: "",
      quotaProjectId: "",
      accountHint: "",
      hasRefreshFields: false,
      readError: err?.message || String(err),
    };
  }
}

export function normalizeVertexLocation(raw, fallback = DEFAULT_VERTEX_LOCATION) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return fallback;
  if (!VALID_LOCATION_RE.test(s)) {
    throw new Error(`无效的 Vertex AI 区域标识：${raw}（示例：global、us-central1、europe-west4）。`);
  }
  return s;
}

export function validateVertexProjectId(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (!VALID_PROJECT_RE.test(s)) {
    throw new Error(`无效的 Google Cloud Project ID：${raw}（应为字母/数字/连字符组成的项目 ID）。`);
  }
  return s;
}

/**
 * Inspect local Google Cloud Application Default Credentials (ADC) without leaking secrets.
 */
export function inspectVertexAdcStatus({ configuredProject = "", configuredLocation = "" } = {}) {
  const adcPath = resolveAdcFilePath();
  const meta = readAdcMetadataSafe(adcPath);
  const gcloudPath = findGcloudBinary();

  const envProject = String(
    process.env.GOOGLE_CLOUD_PROJECT ||
      process.env.GCLOUD_PROJECT ||
      process.env.VERTEX_PROJECT_ID ||
      ""
  ).trim();
  const gcloudProject = readGcloudDefaultProject();
  const rawProject = String(configuredProject || "").trim() || envProject || meta.quotaProjectId || gcloudProject;

  let projectId = "";
  let warning = "";
  if (rawProject) {
    try {
      projectId = validateVertexProjectId(rawProject);
    } catch (err) {
      warning = err.message;
    }
  }

  const envLoc = String(process.env.GOOGLE_CLOUD_LOCATION || process.env.VERTEX_LOCATION || "").trim();
  let location = DEFAULT_VERTEX_LOCATION;
  try {
    location = normalizeVertexLocation(configuredLocation || envLoc || DEFAULT_VERTEX_LOCATION);
  } catch (err) {
    warning = warning || err.message;
  }

  const accountHint = meta.accountHint || readGcloudActiveAccount();
  const hasUsableCredential = Boolean(
    meta.exists && !meta.readError && (meta.hasRefreshFields || (meta.type && Boolean(gcloudPath)))
  );
  if (meta.readError) {
    warning = `读取本机 ADC 凭证文件失败（${meta.readError}）。`;
  } else if (meta.exists && !hasUsableCredential) {
    warning =
      meta.type && meta.type !== "authorized_user" && !gcloudPath
        ? `检测到 ${meta.type} 类型 ADC，但未找到 gcloud CLI；请安装 Google Cloud CLI 或改用标准 OAuth 登录。`
        : "ADC 凭证文件缺少有效 OAuth 字段，请重新运行 gcloud auth application-default login。";
  } else if (hasUsableCredential && !projectId) {
    warning = "已检测到 Google OAuth (ADC) 凭证，但尚未指定 Google Cloud Project ID；请在 API 设置填写 Vertex Project ID 或执行 gcloud auth application-default set-quota-project <PROJECT_ID>。";
  }

  return {
    ready: Boolean(hasUsableCredential && projectId && !warning),
    hasAdcFile: meta.exists,
    hasUsableCredential,
    adcPath,
    credentialType: meta.type || "",
    accountHint,
    projectId,
    quotaProjectId: meta.quotaProjectId || "",
    location,
    gcloudAvailable: Boolean(gcloudPath),
    gcloudPath: gcloudPath || "",
    warning,
  };
}

/**
 * Exchange local Google Cloud ADC for a fresh short-lived OAuth2 Bearer access token.
 * - `authorized_user` ADC: direct HTTPS POST to oauth2.googleapis.com/token (fast, Dock-safe, zero CLI startup latency).
 * - Other ADC types (service account / workload identity): delegates cleanly to `gcloud auth application-default print-access-token`.
 */
export async function getVertexAccessToken({ signal = null, tokenEndpointOverride = null } = {}) {
  const adcPath = resolveAdcFilePath();
  if (!fs.existsSync(adcPath)) {
    throw new Error(
      "未检测到本机 Google OAuth (ADC) 登录凭证。请在「AI 生成服务」点击「连接 Vertex AI (ADC)」，或在终端执行：gcloud auth application-default login"
    );
  }
  const st = fs.statSync(adcPath);
  const cacheKey = `${adcPath}:${st.mtimeMs}:${st.size}:${tokenEndpointOverride || ""}`;
  if (tokenCache.cacheKey === cacheKey && tokenCache.accessToken && Date.now() < tokenCache.expiresAtMs - 120_000) {
    return {
      accessToken: tokenCache.accessToken,
      quotaProjectId: tokenCache.quotaProjectId,
      expiresAtMs: tokenCache.expiresAtMs,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(adcPath, "utf8"));
  } catch (err) {
    throw new Error(`解析 Google OAuth (ADC) 凭证文件失败（${err?.message || err}），请重新登录。`);
  }

  const quotaProjectId = String(parsed?.quota_project_id || parsed?.project_id || "").trim();

  const resolveTokenEndpoint = () => {
    const rawOverride = tokenEndpointOverride || process.env.CRAFT_FLOW_OAUTH_TOKEN_URL || "";
    if (rawOverride) {
      try {
        const u = new URL(rawOverride);
        const h = u.hostname.toLowerCase();
        if (h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]") {
          return rawOverride;
        }
      } catch {}
    }
    return GOOGLE_OAUTH_TOKEN_URL;
  };

  if (
    parsed?.type === "authorized_user" &&
    parsed?.client_id &&
    parsed?.client_secret &&
    parsed?.refresh_token
  ) {
    const tokenUrl = resolveTokenEndpoint();
    const form = new URLSearchParams({
      client_id: String(parsed.client_id),
      client_secret: String(parsed.client_secret),
      refresh_token: String(parsed.refresh_token),
      grant_type: "refresh_token",
    }).toString();

    const res = await proxyFetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      timeoutMs: 30_000,
      signal,
    });
    const text = res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    if (!res.ok || !json?.access_token) {
      const errMsg = json?.error_description || json?.error || text.slice(0, 220);
      throw new Error(
        `Google OAuth (ADC) 刷新访问令牌失败（HTTP ${res.status}: ${errMsg}）。登录态可能已过期或被撤销，请重新执行 gcloud auth application-default login。`
      );
    }
    const expiresInSec = Math.max(60, Number(json.expires_in) || 3600);
    const expiresAtMs = Date.now() + expiresInSec * 1000;
    tokenCache = {
      cacheKey,
      accessToken: String(json.access_token),
      quotaProjectId,
      expiresAtMs,
    };
    return { accessToken: tokenCache.accessToken, quotaProjectId, expiresAtMs };
  }

  if (parsed?.type === "service_account" && parsed?.client_email && parsed?.private_key) {
    const tokenUrl = resolveTokenEndpoint();
    const now = Math.floor(Date.now() / 1000);
    const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
    const header = b64u({ alg: "RS256", typ: "JWT" });
    const claim = b64u({
      iss: String(parsed.client_email),
      scope: "https://www.googleapis.com/auth/cloud-platform",
      aud: String(parsed.token_uri || GOOGLE_OAUTH_TOKEN_URL),
      iat: now,
      exp: now + 3600,
    });
    const signingInput = `${header}.${claim}`;
    const signature = crypto
      .sign("RSA-SHA256", Buffer.from(signingInput), String(parsed.private_key))
      .toString("base64url");
    const form = new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${signature}`,
    }).toString();

    const res = await proxyFetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      timeoutMs: 30_000,
      signal,
    });
    const text = res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    if (!res.ok || !json?.access_token) {
      const errMsg = json?.error_description || json?.error || text.slice(0, 220);
      throw new Error(`Google Service Account 签发访问令牌失败（HTTP ${res.status}: ${errMsg}）。`);
    }
    const expiresInSec = Math.max(60, Number(json.expires_in) || 3600);
    const expiresAtMs = Date.now() + expiresInSec * 1000;
    tokenCache = {
      cacheKey,
      accessToken: String(json.access_token),
      quotaProjectId,
      expiresAtMs,
    };
    return { accessToken: tokenCache.accessToken, quotaProjectId, expiresAtMs };
  }

  // Fallback for service_account / external_account / impersonated_service_account via official gcloud CLI
  const gcloudBin = findGcloudBinary();
  if (!gcloudBin) {
    throw new Error(
      `当前 ADC 凭证类型为 ${parsed?.type || "未知"}，需要本机安装 gcloud CLI 签发访问令牌（brew install --cask google-cloud-sdk），或重新使用标准 OAuth 执行 gcloud auth application-default login。`
    );
  }
  const { stdout } = await execFileAsync(gcloudBin, ["auth", "application-default", "print-access-token"], {
    encoding: "utf8",
    timeout: 20_000,
    signal: signal || undefined,
    env: { ...process.env, PATH: getEnhancedPath() },
  });
  const token = String(stdout || "").trim();
  if (!token) throw new Error("gcloud 未返回有效的 OAuth Access Token，请检查本机登录状态。");
  const expiresAtMs = Date.now() + 45 * 60 * 1000;
  tokenCache = {
    cacheKey,
    accessToken: token,
    quotaProjectId,
    expiresAtMs,
  };
  return { accessToken: token, quotaProjectId, expiresAtMs };
}

/**
 * Trigger official interactive Google Cloud OAuth ADC login in the user's browser via gcloud CLI.
 */
export async function runInteractiveVertexAdcLogin({ signal = null } = {}) {
  const gcloudBin = findGcloudBinary();
  if (!gcloudBin) {
    throw new Error(
      "未检测到 Google Cloud CLI（gcloud）。请先安装（macOS: brew install --cask google-cloud-sdk），再点击登录或在终端执行：gcloud auth application-default login"
    );
  }
  await execFileAsync(gcloudBin, ["auth", "application-default", "login"], {
    encoding: "utf8",
    timeout: 180_000,
    signal: signal || undefined,
    env: { ...process.env, PATH: getEnhancedPath() },
  });
  clearVertexTokenCache();
  return inspectVertexAdcStatus();
}

export function buildVertexHost(location = DEFAULT_VERTEX_LOCATION, customBaseUrl = "") {
  if (customBaseUrl && String(customBaseUrl).trim()) {
    return String(customBaseUrl).trim().replace(/\/+$/, "");
  }
  const loc = normalizeVertexLocation(location);
  return loc === "global"
    ? "https://aiplatform.googleapis.com"
    : `https://${loc}-aiplatform.googleapis.com`;
}

export function buildVertexModelUrl({
  projectId,
  location = DEFAULT_VERTEX_LOCATION,
  model,
  method = "generateContent",
  apiVersion = "v1",
  customBaseUrl = "",
}) {
  const safeProj = validateVertexProjectId(projectId);
  if (!safeProj) {
    throw new Error("Vertex AI OAuth 模式缺少 Google Cloud Project ID，请在「API 设置」中填写 Vertex Project ID。");
  }
  const safeLoc = normalizeVertexLocation(location);
  const host = buildVertexHost(safeLoc, customBaseUrl);
  return `${host}/${apiVersion}/projects/${encodeURIComponent(safeProj)}/locations/${encodeURIComponent(safeLoc)}/publishers/google/models/${encodeURIComponent(model)}:${method}`;
}

export function buildVertexInteractionsUrl({
  projectId,
  location = DEFAULT_VERTEX_LOCATION,
  customBaseUrl = "",
}) {
  const safeProj = validateVertexProjectId(projectId);
  if (!safeProj) {
    throw new Error("Vertex AI OAuth 模式缺少 Google Cloud Project ID，请在「API 设置」中填写 Vertex Project ID。");
  }
  const safeLoc = normalizeVertexLocation(location);
  const host = buildVertexHost(safeLoc, customBaseUrl);
  return `${host}/v1beta1/projects/${encodeURIComponent(safeProj)}/locations/${encodeURIComponent(safeLoc)}/interactions`;
}
