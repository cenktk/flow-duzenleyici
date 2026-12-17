/**
 * Lightweight zero-dependency TR / EN / ZH-CN i18n engine for Flow Düzenleyici.
 *
 * Resolution order:
 *   1. User override persisted in config.json (`uiLocale`: "tr" | "en" | "zh")
 *   2. Antigravity MCP Apps hostContext.locale (SEP-1865 BCP-47)
 *   3. Browser navigator.language fallback
 *   4. Default "en" (matches Antigravity default host language)
 */

import { translateToTr } from "./tr-dict";

export type UiLang = "tr" | "en" | "zh";
export type UiLocalePref = "auto" | "tr" | "en" | "zh";

let userPref: UiLocalePref = "auto";
let hostLocale = "";
let activeLang: UiLang = "en";

function normalizeLang(raw: unknown): UiLang | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === "auto") return null;
  if (s === "tr" || s.startsWith("tr-") || s.startsWith("tr_")) return "tr";
  if (s === "zh" || s.startsWith("zh-") || s.startsWith("zh_")) return "zh";
  if (s === "en" || s.startsWith("en-") || s.startsWith("en_")) return "en";
  return "en";
}

function recomputeLang(): UiLang {
  if (userPref === "tr" || userPref === "en" || userPref === "zh") {
    activeLang = userPref;
  } else {
    const fromHost = normalizeLang(hostLocale);
    const fromNav =
      typeof navigator !== "undefined" ? normalizeLang(navigator.language || (navigator as any).userLanguage) : null;
    activeLang = fromHost || fromNav || "en";
  }
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = activeLang === "tr" ? "tr" : activeLang === "en" ? "en" : "zh-CN";
  }
  return activeLang;
}

export function initLocale(initialHostLocale?: string, savedPref?: unknown): UiLang {
  if (typeof initialHostLocale === "string" && initialHostLocale.trim()) {
    hostLocale = initialHostLocale.trim();
  }
  if (savedPref === "tr" || savedPref === "en" || savedPref === "zh" || savedPref === "auto") {
    userPref = savedPref;
  }
  return recomputeLang();
}

export function setHostLocale(locale?: string): boolean {
  const prev = activeLang;
  if (typeof locale === "string" && locale.trim()) {
    hostLocale = locale.trim();
  }
  return recomputeLang() !== prev;
}

export function setUserLocalePref(pref: UiLocalePref): boolean {
  const prev = activeLang;
  userPref = pref === "tr" || pref === "en" || pref === "zh" ? pref : "auto";
  return recomputeLang() !== prev;
}

export function getUserLocalePref(): UiLocalePref {
  return userPref;
}

export function getLang(): UiLang {
  return activeLang;
}

export function isEn(): boolean {
  return activeLang !== "zh";
}

export function isTr(): boolean {
  return activeLang === "tr";
}

/**
 * Inline multilingual copy selector. Keeps Chinese, English, and optional Turkish
 * side-by-side; when activeLang is "tr", uses explicit `tr` if given, otherwise `translateToTr(en)`.
 */
export function t(zh: string, en: string, tr?: string): string {
  if (activeLang === "tr") return tr ?? translateToTr(en);
  return activeLang === "en" ? en : zh;
}

export function localizeEn(val: string): string {
  return activeLang === "tr" ? translateToTr(val) : val;
}

/** Pick localized field from module/pack metadata objects. */
export function pickModLabel(m: any): string {
  return isEn()
    ? localizeEn(m?.enShortLabel || m?.enLabel || m?.label || "")
    : m?.label || m?.enShortLabel || "";
}

export function pickModTitle(m: any): string {
  return isEn()
    ? localizeEn(m?.enLabel || m?.zhLabel || m?.label || "")
    : m?.zhLabel || m?.enLabel || m?.label || "";
}

export function pickModEngine(m: any): string {
  return isEn()
    ? localizeEn(m?.enEngine || m?.engine || "")
    : m?.engine || m?.enEngine || "";
}

export function pickModSummary(m: any): string {
  return isEn()
    ? localizeEn(m?.enSummary || m?.summary || "")
    : m?.summary || m?.enSummary || "";
}

export function pickModUseCase(m: any): string {
  return isEn()
    ? localizeEn(m?.enUseCase || m?.useCase || "")
    : m?.useCase || m?.enUseCase || "";
}

export function pickModBadge(m: any): string {
  return isEn()
    ? localizeEn(m?.enBadge || m?.badge || "")
    : m?.badge || m?.enBadge || "";
}

export function pickPackTitle(p: any): string {
  return isEn() ? localizeEn(p?.name || p?.zhName || p?.id || "") : p?.zhName || p?.name || p?.id || "";
}

export function pickPackDesc(p: any): string {
  return isEn() ? localizeEn(p?.enDescription || p?.description || "") : p?.description || p?.enDescription || "";
}

export function pickPackUseCase(p: any): string {
  return isEn() ? localizeEn(p?.enUseCase || p?.useCase || "") : p?.useCase || p?.enUseCase || "";
}

export function pickPackTags(p: any): string[] {
  return isEn()
    ? (Array.isArray(p?.enTags) && p.enTags.length ? p.enTags : p?.tags || []).map((tag: string) =>
        localizeEn(tag),
      )
    : p?.tags || [];
}

export function pickCatLabel(c: any): string {
  return isEn()
    ? localizeEn(c?.enLabel || c?.label || c?.id || "")
    : c?.label || c?.enLabel || c?.id || "";
}
