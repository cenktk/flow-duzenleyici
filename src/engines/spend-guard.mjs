import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_DAILY_SPEND_LIMIT_TRY = 200;
export const DEFAULT_USD_TO_TRY_RATE = 36;
export const SPEND_WINDOW_MS = 24 * 60 * 60 * 1000;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function readJsonSafe(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function atomicWriteJsonSecure(filePath, obj) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(filePath)}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`);
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: "utf8", mode: 0o600 });
  try {
    fs.chmodSync(tmp, 0o600);
  } catch {}
  fs.renameSync(tmp, filePath);
}

export function getSpendLedgerPath(pluginConfigPath) {
  const baseDir = pluginConfigPath ? path.dirname(pluginConfigPath) : os.tmpdir();
  return path.join(baseDir, "api-spend-24h.json");
}

export function readSpendConfig(pluginConfigPath) {
  const saved = readJsonSafe(pluginConfigPath);
  const rawLimit = saved.dailySpendLimitTry;
  const limitTry =
    rawLimit === 0 || rawLimit === "0"
      ? 0
      : Number.isFinite(Number(rawLimit)) && Number(rawLimit) > 0
      ? round2(Number(rawLimit))
      : DEFAULT_DAILY_SPEND_LIMIT_TRY;

  const rawRate = saved.usdToTryRate;
  const usdToTryRate =
    Number.isFinite(Number(rawRate)) && Number(rawRate) > 0
      ? round2(Number(rawRate))
      : DEFAULT_USD_TO_TRY_RATE;

  return { limitTry, usdToTryRate };
}

export function estimateCallCostUsd(modelId = "", operation = "") {
  const m = String(modelId || "").toLowerCase();
  const op = String(operation || "").toLowerCase();
  if (op === "video" || m.includes("veo") || m.includes("omni")) return 0.4;
  if (m.includes("lyria") || op === "music") return 0.1;
  if (op === "image" || m.includes("nano-banana") || m.includes("imagen") || m.includes("image")) return 0.05;
  if (op === "tts" || op === "transcribe" || m.includes("tts")) return 0.02;
  return 0.03;
}

function loadPrunedLedger(ledgerPath, now = Date.now()) {
  const raw = readJsonSafe(ledgerPath);
  const cutoff = now - SPEND_WINDOW_MS;
  const events = Array.isArray(raw.events)
    ? raw.events.filter(
        (e) =>
          e &&
          typeof e === "object" &&
          Number.isFinite(Number(e.ts)) &&
          Number(e.ts) >= cutoff &&
          Number(e.ts) <= now + 60_000 &&
          Number.isFinite(Number(e.costTry)) &&
          Number(e.costTry) >= 0
      )
    : [];
  return {
    events,
    blocked: Boolean(raw.blocked),
    blockedAt: Number.isFinite(Number(raw.blockedAt)) ? Number(raw.blockedAt) : null,
    blockedReason: typeof raw.blockedReason === "string" ? raw.blockedReason : "",
  };
}

export function getSpendStatus(pluginConfigPath, { now = Date.now() } = {}) {
  const { limitTry, usdToTryRate } = readSpendConfig(pluginConfigPath);
  const ledgerPath = getSpendLedgerPath(pluginConfigPath);
  const ledger = loadPrunedLedger(ledgerPath, now);
  const spent24hTry = round2(ledger.events.reduce((acc, e) => acc + Number(e.costTry || 0), 0));
  const limitEnabled = limitTry > 0;
  const overLimit = limitEnabled && spent24hTry >= limitTry;
  const blocked = limitEnabled && (overLimit || (ledger.blocked && ledger.events.length > 0));
  const remainingTry = limitEnabled ? round2(Math.max(0, limitTry - spent24hTry)) : null;
  return {
    limitTry,
    limitEnabled,
    spent24hTry,
    remainingTry,
    blocked,
    blockedAt: blocked ? ledger.blockedAt || now : null,
    blockedReason: blocked ? ledger.blockedReason || "" : "",
    usdToTryRate,
    eventCount: ledger.events.length,
  };
}

export function assertAndRecordSpend(
  pluginConfigPath,
  { model = "", operation = "api", now = Date.now(), costTryOverride = null } = {}
) {
  const { limitTry, usdToTryRate } = readSpendConfig(pluginConfigPath);
  const ledgerPath = getSpendLedgerPath(pluginConfigPath);
  const ledger = loadPrunedLedger(ledgerPath, now);
  const spent24hTry = round2(ledger.events.reduce((acc, e) => acc + Number(e.costTry || 0), 0));

  const usd = estimateCallCostUsd(model, operation);
  const estimatedTry =
    costTryOverride != null && Number.isFinite(Number(costTryOverride)) && Number(costTryOverride) >= 0
      ? round2(Number(costTryOverride))
      : round2(usd * usdToTryRate);

  if (limitTry > 0 && (spent24hTry >= limitTry || spent24hTry + estimatedTry > limitTry)) {
    const reason = `[SPEND_LIMIT] 24 saatlik ${limitTry} TL Vertex/API harcama sınırı aşıldı (Son 24s: ${spent24hTry.toFixed(
      2
    )} TL, bu işlem: ~${estimatedTry.toFixed(
      2
    )} TL). Ücretli API erişimi otomatik olarak kapatıldı; Ayarlar'dan sınırı yükseltebilir veya kilidi sıfırlayabilirsiniz.`;
    atomicWriteJsonSecure(ledgerPath, {
      events: ledger.events,
      blocked: true,
      blockedAt: ledger.blockedAt || now,
      blockedReason: reason,
    });
    const err = new Error(reason);
    err.code = "SPEND_LIMIT_EXCEEDED";
    err.spendStatus = {
      limitTry,
      limitEnabled: true,
      spent24hTry,
      remainingTry: round2(Math.max(0, limitTry - spent24hTry)),
      blocked: true,
      blockedAt: ledger.blockedAt || now,
      blockedReason: reason,
      usdToTryRate,
      eventCount: ledger.events.length,
    };
    throw err;
  }

  ledger.events.push({
    ts: now,
    model: String(model || ""),
    operation: String(operation || "api"),
    usd,
    costTry: estimatedTry,
  });
  const nextSpent = round2(spent24hTry + estimatedTry);
  atomicWriteJsonSecure(ledgerPath, {
    events: ledger.events,
    blocked: false,
    blockedAt: null,
    blockedReason: "",
  });

  return {
    costTry: estimatedTry,
    spent24hTry: nextSpent,
    limitTry,
    remainingTry: limitTry > 0 ? round2(Math.max(0, limitTry - nextSpent)) : null,
    blocked: false,
  };
}

export function resetSpendGuard(pluginConfigPath, { clearEvents = true } = {}) {
  const ledgerPath = getSpendLedgerPath(pluginConfigPath);
  const ledger = loadPrunedLedger(ledgerPath, Date.now());
  atomicWriteJsonSecure(ledgerPath, {
    events: clearEvents ? [] : ledger.events,
    blocked: false,
    blockedAt: null,
    blockedReason: "",
  });
  return getSpendStatus(pluginConfigPath);
}
