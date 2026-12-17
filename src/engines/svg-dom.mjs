import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

const SVG_NS = "http://www.w3.org/2000/svg";
const EDITABLE_TAGS = new Set([
  "g",
  "text",
  "image",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "path",
  "line",
]);

function isElement(node) {
  return node && node.nodeType === 1;
}

function localTag(el) {
  if (!el) return "";
  const raw = el.localName || el.tagName || "";
  const idx = raw.indexOf(":");
  return (idx >= 0 ? raw.slice(idx + 1) : raw).toLowerCase();
}

function getSvgHref(el) {
  if (!el) return "";
  const direct = el.getAttribute("href") || el.getAttribute("xlink:href");
  if (direct) return direct;
  if (el.attributes) {
    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i];
      const name = String(a?.name || "").toLowerCase();
      if (name === "href" || name.endsWith(":href")) {
        if (a.value) return a.value;
      }
    }
  }
  return "";
}

function clearPrefixedHrefAttrs(el) {
  if (!el?.attributes) return;
  const toDrop = [];
  for (let i = 0; i < el.attributes.length; i++) {
    const name = String(el.attributes[i]?.name || "");
    if (name.toLowerCase().endsWith(":href")) toDrop.push(name);
  }
  for (const n of toDrop) el.removeAttribute(n);
}

function childElements(node) {
  const out = [];
  if (!node || !node.childNodes) return out;
  for (let i = 0; i < node.childNodes.length; i++) {
    const c = node.childNodes[i];
    if (isElement(c)) out.push(c);
  }
  return out;
}

function walkElements(root, cb) {
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.shift();
    if (!isElement(cur)) continue;
    cb(cur);
    const kids = childElements(cur);
    for (let i = kids.length - 1; i >= 0; i--) {
      stack.unshift(kids[i]);
    }
  }
}

function findById(root, id) {
  let match = null;
  walkElements(root, (el) => {
    if (!match && el.getAttribute("id") === id) match = el;
  });
  return match;
}

function isInsideTag(el, tagName) {
  let cur = el.parentNode;
  const target = tagName.toLowerCase();
  while (cur && isElement(cur)) {
    if (localTag(cur) === target) return true;
    cur = cur.parentNode;
  }
  return false;
}

const DISALLOWED_SVG_TAGS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "audio",
  "video",
  "animate",
  "set",
  "animatemotion",
  "animatetransform",
  "handler",
  "listener",
  "meta",
  "link",
  "base",
  "form",
  "input",
  "button",
  "textarea",
  "select",
]);

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_FRAGMENT_RE = /^#[a-zA-Z0-9_.:-]+$/;

function isSafeSvgHref(val) {
  const s = String(val || "").trim();
  if (!s) return false;
  if (SAFE_FRAGMENT_RE.test(s)) return true;
  if (SAFE_DATA_IMAGE_RE.test(s)) return true;
  return false;
}

const SVG_CSS_SCOPE = "svg[data-cf-svg-scope]";

function decodeCssEscapes(text) {
  // Decode CSS hex/char backslash escapes (e.g. u\72 l -> url) before applying URL/keyword filters
  return String(text || "").replace(/\\([0-9a-fA-F]{1,6})\s?|\\([\s\S])/g, (_, hex, ch) => {
    if (hex) {
      const code = parseInt(hex, 16);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {}
      }
      return "";
    }
    return ch || "";
  });
}

function sanitizeSvgCssDeclarations(cssText) {
  let out = decodeCssEscapes(cssText);
  out = out.replace(/\/\*[\s\S]*?\*\//g, "");
  out = out.replace(/@import\b[^;]*;?/gi, "");
  out = out.replace(/@charset\b[^;]*;?/gi, "");
  out = out.replace(/@namespace\b[^;]*;?/gi, "");
  out = out.replace(/expression\s*\([^)]*\)/gi, "none");
  out = out.replace(/(?:-webkit-)?image-set\s*\([\s\S]*?\)/gi, "none");
  out = out.replace(/cross-fade\s*\([\s\S]*?\)/gi, "none");
  out = out.replace(/javascript\s*:/gi, "");
  out = out.replace(/vbscript\s*:/gi, "");
  out = out.replace(/-moz-binding\s*:[^;"]*/gi, "");
  out = out.replace(/behavior\s*:[^;"]*/gi, "");
  out = out.replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (_, _q, rawTarget) => {
    const target = String(rawTarget || "").trim();
    if (isSafeSvgHref(target)) return `url(${target})`;
    return "none";
  });
  out = out.replace(/(?:https?|file|ftp):\/\/[^\s)'";]+/gi, "none");
  return out;
}

function stripQuotedStrings(s) {
  return String(s || "").replace(/"[^"]*"|'[^']*'/g, '""');
}

function stripQuotedAndAttrBodies(s) {
  return stripQuotedStrings(s).replace(/\[[^\]]*\]/g, "[]");
}

function scopeSingleSelector(rawSel) {
  const sel = String(rawSel || "").trim();
  if (!sel) return "";
  const unquoted = stripQuotedStrings(sel);
  const structural = stripQuotedAndAttrBodies(sel);
  const lower = structural.toLowerCase();
  // Mathematically isolate SVG <style>: reject outer chrome targets, ALL sibling combinators (+ / ~)
  // outside attribute brackets (preserving valid [attr~="val"]), functional pseudos (()), and leading combinators.
  if (
    /\b(?:html|body)\b|:root|:host|#app|\.cf-/.test(lower) ||
    /[+~()]/.test(structural) ||
    /^[>]/.test(structural) ||
    /[()]/.test(unquoted)
  ) {
    return "";
  }
  if (sel.startsWith(SVG_CSS_SCOPE)) {
    const rawRest = sel.slice(SVG_CSS_SCOPE.length);
    if (!rawRest.trim()) return SVG_CSS_SCOPE;
    // Preserve direct root attachment & direct child combinator (svg[data-cf-svg-scope].poster text, svg[data-cf-svg-scope]>text) for 100% idempotency!
    if (/^[.#:[>]/.test(rawRest)) return `${SVG_CSS_SCOPE}${rawRest}`;
    const trimmedRest = rawRest.trim();
    if (/^[>]/.test(trimmedRest)) return `${SVG_CSS_SCOPE} ${trimmedRest}`;
    if (!/^[a-zA-Z0-9_.*#[:]/.test(trimmedRest)) return "";
    return `${SVG_CSS_SCOPE} ${trimmedRest}`;
  }
  if (/^svg(?=$|[\s.#:[>])/.test(lower)) {
    return sel.replace(/^svg/i, SVG_CSS_SCOPE);
  }
  if (!/^[a-zA-Z0-9_.*#[:]/.test(sel)) return "";
  return `${SVG_CSS_SCOPE} ${sel}`;
}

function splitTopLevelSelectors(rawList) {
  const out = [];
  let cur = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let inQuote = "";
  for (let i = 0; i < rawList.length; i++) {
    const ch = rawList[i];
    if (inQuote) {
      cur += ch;
      if (ch === inQuote) inQuote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") parenDepth++;
    else if (ch === ")") parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]") bracketDepth--;
    if (parenDepth < 0 || bracketDepth < 0) return [];
    if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (inQuote || parenDepth !== 0 || bracketDepth !== 0) return [];
  if (cur) out.push(cur);
  return out;
}

function scopeSvgStyleSheet(cssText) {
  let cleaned = sanitizeSvgCssDeclarations(cssText);
  // Drop @font-face / @keyframes / @property global blocks
  cleaned = cleaned.replace(/@(?:font-face|keyframes|-webkit-keyframes|property|layer|page)\b[^{]*\{[\s\S]*?\}/gi, "");
  // Unwrap @media / @supports wrappers or drop nested @ rules defensively
  cleaned = cleaned.replace(/@[a-z-]+[^{;]*;/gi, "");

  const scopedRules = [];
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(cleaned)) !== null) {
    const rawSelectors = splitTopLevelSelectors(m[1]).map(scopeSingleSelector).filter(Boolean);
    const body = sanitizeSvgCssDeclarations(m[2]).trim();
    if (rawSelectors.length > 0 && body) {
      scopedRules.push(`${rawSelectors.join(", ")} { ${body} }`);
    }
  }
  return scopedRules.join("\n");
}

function sanitizeSvgCss(cssText) {
  return sanitizeSvgCssDeclarations(cssText);
}

function stripDangerousDoctype(svgXml) {
  return String(svgXml || "")
    .replace(/<!DOCTYPE[\s\S]*?(?:\[[\s\S]*?\]\s*)?>/gi, "")
    .replace(/<!ENTITY[\s\S]*?>/gi, "");
}

function parseSvgDoc(svgXml) {
  const cleaned = stripDangerousDoctype(svgXml);
  const parser = new DOMParser({
    onError: (level, msg) => {
      if (level === "fatalError") {
        throw new Error(`Invalid SVG XML: ${msg}`);
      }
    },
  });
  const doc = parser.parseFromString(cleaned, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || (svg.localName || svg.tagName).toLowerCase() !== "svg") {
    throw new Error("Input is not a valid <svg> document.");
  }
  return { doc, svg };
}

function sanitizeSvgTree(svg) {
  svg.setAttribute("data-cf-svg-scope", "1");

  const toRemove = [];
  const toUnwrap = [];
  walkElements(svg, (el) => {
    if (el === svg) return;
    const tag = (el.localName || el.tagName || "").toLowerCase();
    if (DISALLOWED_SVG_TAGS.has(tag)) {
      toRemove.push(el);
    } else if (tag === "a") {
      toUnwrap.push(el);
    }
  });
  for (const el of toRemove) {
    if (el.parentNode) el.parentNode.removeChild(el);
  }
  // Unwrap <a> links so vector/text children remain editable while hyperlink navigation is eliminated
  for (const anchor of toUnwrap) {
    const parent = anchor.parentNode;
    if (!parent) continue;
    while (anchor.firstChild) {
      parent.insertBefore(anchor.firstChild, anchor);
    }
    parent.removeChild(anchor);
  }

  walkElements(svg, (el) => {
    const tag = (el.localName || el.tagName || "").toLowerCase();
    if (tag === "style") {
      el.textContent = scopeSvgStyleSheet(el.textContent || "");
    }

    const attrs = [];
    if (el.attributes) {
      for (let i = 0; i < el.attributes.length; i++) {
        attrs.push(el.attributes[i]);
      }
    }

    for (const attr of attrs) {
      const name = String(attr.name || "");
      const lower = name.toLowerCase();
      const local = lower.includes(":") ? lower.split(":").pop() : lower;
      const val = String(attr.value || "");

      // Strip all event handlers (on*) and dangerous action attributes regardless of XML prefix
      if (
        lower.startsWith("on") ||
        local.startsWith("on") ||
        local === "formaction" ||
        local === "autofocus" ||
        local === "actuate"
      ) {
        el.removeAttribute(name);
        continue;
      }

      // Match ANY namespace prefix for href (href, xlink:href, xl:href, q:href, ...) and src
      if (local === "href" || local === "src") {
        if (!isSafeSvgHref(val)) {
          el.removeAttribute(name);
        }
        continue;
      }

      if (lower === "style") {
        const cleanStyle = sanitizeSvgCss(val).trim();
        if (cleanStyle) el.setAttribute(name, cleanStyle);
        else el.removeAttribute(name);
        continue;
      }

      // Guard presentation attributes that can accept url(...) / image-set(...) / escapes
      if (lower !== "data-cf-asset-path" && /url\s*\(|image-set|cross-fade|\\/i.test(val)) {
        const cleanVal = sanitizeSvgCss(val).trim();
        if (cleanVal) el.setAttribute(name, cleanVal);
        else el.removeAttribute(name);
      }
    }

    // Remove <use> elements that lost their href after sanitization
    if (tag === "use") {
      let useHref = "";
      if (el.attributes) {
        for (let i = 0; i < el.attributes.length; i++) {
          const a = el.attributes[i];
          const al = String(a.name || "").toLowerCase();
          const aloc = al.includes(":") ? al.split(":").pop() : al;
          if (aloc === "href") {
            useHref = String(a.value || "");
            break;
          }
        }
      }
      if (!SAFE_FRAGMENT_RE.test(useHref)) {
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    }
  });
}

/**
 * Strictly sanitize an SVG XML string, removing active content (<script>, <foreignObject>,
 * event handlers, javascript:/file:/http(s): URLs) while preserving vector geometry,
 * editable <text>, gradients/clipPaths (#id), and embedded data:image/* rasters.
 */
export function sanitizeSvg(svgXml) {
  const { doc, svg } = parseSvgDoc(svgXml);
  sanitizeSvgTree(svg);
  return serializeSvgDoc(doc);
}

function serializeSvgDoc(doc) {
  const xml = new XMLSerializer().serializeToString(doc.documentElement);
  return xml.startsWith("<?xml") ? xml : `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

/**
 * Unwrap <use href="#id"> referencing templates inside <defs> cleanly in-place
 * (without double-wrapping when target is already a <g>), so both Agent & UI see
 * live editable <text> and <g> elements directly.
 */
export function unwrapDefsUsesServer(svgXml) {
  const { doc, svg } = parseSvgDoc(svgXml);
  sanitizeSvgTree(svg);
  const liveUsedIds = new Set();
  const allDefsIds = new Set();
  const defOriginIds = new WeakMap();
  walkElements(svg, (el) => {
    const id = el.getAttribute("id");
    if (!id) return;
    if (isInsideTag(el, "defs")) {
      allDefsIds.add(id);
      defOriginIds.set(el, id);
    } else if (localTag(el) !== "use") {
      liveUsedIds.add(id);
    }
  });

  const allocUniqueLiveId = (base, avoidDefsCollision = false) => {
    const raw = String(base || "node").trim() || "node";
    const stem = raw.replace(/__u\d+$/, "") || raw;
    const isTaken = (cand) => liveUsedIds.has(cand) || (avoidDefsCollision && allDefsIds.has(cand));
    if (!isTaken(raw)) {
      liveUsedIds.add(raw);
      if (avoidDefsCollision) allDefsIds.add(raw);
      return raw;
    }
    let idx = 2;
    while (isTaken(`${stem}__u${idx}`)) idx++;
    const next = `${stem}__u${idx}`;
    liveUsedIds.add(next);
    if (avoidDefsCollision) allDefsIds.add(next);
    return next;
  };

  const deduplicateCloneIds = (rootEl, skipRoot = false) => {
    const idMap = new Map();
    walkElements(rootEl, (el) => {
      if (skipRoot && el === rootEl) return;
      const origId = el.getAttribute("id");
      if (!origId) return;
      const inNestedDefs = isInsideTag(el, "defs");
      const rootOrigin = origId.replace(/__u\d+$/, "") || origId;
      const freshId = allocUniqueLiveId(origId, inNestedDefs);
      if (freshId !== origId) {
        el.setAttribute("id", freshId);
        idMap.set(origId, freshId);
      }
      if (inNestedDefs && !defOriginIds.has(el)) defOriginIds.set(el, rootOrigin);
    });
    if (idMap.size > 0) {
      walkElements(rootEl, (el) => {
        if (!el.attributes) return;
        for (let i = 0; i < el.attributes.length; i++) {
          const attr = el.attributes[i];
          const val = String(attr.value || "");
          if (!val) continue;
          let nextVal = val;
          if ((attr.name === "href" || attr.name === "xlink:href" || attr.name.toLowerCase().endsWith(":href")) && val.startsWith("#")) {
            const mapped = idMap.get(val.slice(1));
            if (mapped) nextVal = `#${mapped}`;
          } else if (val.includes("url(#")) {
            nextVal = val.replace(/url\(\s*#([^)\s]+)\s*\)/g, (full, refId) => {
              const mapped = idMap.get(refId);
              return mapped ? `url(#${mapped})` : full;
            });
          }
          if (nextVal !== val) el.setAttribute(attr.name, nextVal);
        }
      });
    }
  };

  const promotedDefs = new Map();
  const MAX_USE_EXPANSIONS = 256;
  let totalExpansions = 0;

  // Fixed-point nested <use> expansion (rebuilding defsTemplates every pass so cloned nested <defs>
  // with renamed IDs expand completely in one single idempotent invocation, cycle- & bomb-safe).
  for (let pass = 0; pass < 32 && totalExpansions < MAX_USE_EXPANSIONS; pass++) {
    const defsTemplates = new Map();
    const passUses = [];
    walkElements(svg, (el) => {
      const tag = localTag(el);
      const inDefs = isInsideTag(el, "defs");
      if (inDefs) {
        const id = el.getAttribute("id");
        if (id && !defsTemplates.has(id)) defsTemplates.set(id, el);
      } else if (tag === "use") {
        passUses.push(el);
      }
    });
    const resolvableUses = passUses.filter((el) => {
      const h = getSvgHref(el);
      return h.startsWith("#") && defsTemplates.has(h.slice(1));
    });
    if (resolvableUses.length === 0) break;
    let expandedThisPass = 0;

    for (const useEl of resolvableUses) {
      if (totalExpansions >= MAX_USE_EXPANSIONS) break;
      const href = getSvgHref(useEl);
      if (!href.startsWith("#")) continue;
      const targetId = href.slice(1);
      const target = defsTemplates.get(targetId);
      if (!target) continue;
      const originId = defOriginIds.get(target) || targetId.replace(/__u\d+$/, "") || targetId;

      // Cycle guard: check BOTH concrete targetId AND pre-rename originId along ancestor chain
      let ancestorChain = "";
      for (let cur = useEl; cur && cur.nodeType === 1; cur = cur.parentNode) {
        const ch = cur.getAttribute?.("data-cf-use-chain");
        if (ch) {
          ancestorChain = ch;
          break;
        }
      }
      const chainList = ancestorChain ? ancestorChain.split(",").filter(Boolean) : [];
      if (chainList.includes(targetId) || chainList.includes(originId)) continue;
      const nextChain = [...chainList, originId].join(",");

      const clone = target.cloneNode(true);
      const isAlreadyGroup = localTag(clone) === "g";
      const wrapper = isAlreadyGroup ? clone : doc.createElementNS(SVG_NS, "g");
      const useExplicitId = useEl.getAttribute("id");
      wrapper.setAttribute("id", allocUniqueLiveId(useExplicitId || `${originId}-live`));
      wrapper.setAttribute("data-cf-use-chain", nextChain);

      for (let i = 0; i < useEl.attributes.length; i++) {
        const attr = useEl.attributes[i];
        const attrLower = String(attr.name || "").toLowerCase();
        if (
          attrLower === "id" ||
          attrLower === "href" ||
          attrLower.endsWith(":href") ||
          attrLower === "x" ||
          attrLower === "y" ||
          attrLower === "data-cf-use-chain"
        ) {
          continue;
        }
        if (attr.name === "transform") {
          const prev = wrapper.getAttribute("transform") || "";
          wrapper.setAttribute("transform", `${attr.value} ${prev}`.trim());
        } else if (!wrapper.getAttribute(attr.name)) {
          wrapper.setAttribute(attr.name, attr.value);
        }
      }

      const ux = parseFloat(useEl.getAttribute("x") || "0") || 0;
      const uy = parseFloat(useEl.getAttribute("y") || "0") || 0;
      if (ux !== 0 || uy !== 0) {
        const prev = wrapper.getAttribute("transform") || "";
        wrapper.setAttribute("transform", `translate(${ux}, ${uy}) ${prev}`.trim());
      }

      if (!isAlreadyGroup) {
        const cloneOrigId = clone.getAttribute("id");
        if (cloneOrigId) {
          clone.setAttribute("id", allocUniqueLiveId(cloneOrigId));
        }
        deduplicateCloneIds(clone, true);
        wrapper.appendChild(clone);
      } else {
        deduplicateCloneIds(wrapper, true);
      }

      if (useEl.parentNode) {
        useEl.parentNode.replaceChild(wrapper, useEl);
        promotedDefs.set(targetId, target);
        expandedThisPass++;
        totalExpansions++;
      }
    }
    if (expandedThisPass === 0) break;
  }

  // Strip temporary cycle-tracking markers
  walkElements(svg, (el) => {
    if (el.hasAttribute && el.hasAttribute("data-cf-use-chain")) {
      el.removeAttribute("data-cf-use-chain");
    }
  });

  // Fixed-point cleanup of promoted <defs> templates that have zero remaining <use> references
  // (removing outer promoted templates first naturally drops nested <use> refs inside them).
  for (let cleanPass = 0; cleanPass < 32; cleanPass++) {
    let removedAny = false;
    for (const [id, defNode] of Array.from(promotedDefs.entries())) {
      if (!defNode || !defNode.parentNode) {
        promotedDefs.delete(id);
        continue;
      }
      let stillUsed = false;
      walkElements(svg, (el) => {
        if (localTag(el) === "use") {
          const h = getSvgHref(el);
          if (h === `#${id}`) stillUsed = true;
        }
      });
      if (!stillUsed && isInsideTag(defNode, "defs") && defNode.parentNode) {
        defNode.parentNode.removeChild(defNode);
        promotedDefs.delete(id);
        removedAny = true;
      }
    }
    if (!removedAny) break;
  }

  sanitizeSvgTree(svg);
  return serializeSvgDoc(doc);
}

/**
 * Returns true if any live (non-<defs>) <use> element still references an existing <defs> template
 * (e.g. due to a circular reference or expansion budget ceiling), so callers can reject ambiguous
 * positional targeting fail-closed before invoking AI image edits.
 */
export function hasUnresolvedLiveDefsUse(svgXml) {
  if (!svgXml || !/<(?:[a-z0-9_-]+:)?use\b/i.test(svgXml)) return false;
  const { svg } = parseSvgDoc(svgXml);
  const defsIds = new Set();
  const liveUseTargets = [];
  walkElements(svg, (el) => {
    const inDefs = isInsideTag(el, "defs");
    if (inDefs) {
      const id = el.getAttribute("id");
      if (id) defsIds.add(id);
    } else if (localTag(el) === "use") {
      const h = getSvgHref(el);
      if (h.startsWith("#")) liveUseTargets.push(h.slice(1));
    }
  });
  return liveUseTargets.some((tid) => defsIds.has(tid));
}

/**
 * Returns true if any <image> carrying data-cf-asset-path is missing a bound data-cf-asset-sha digest
 * (handles mixed legacy documents where some images are tagged and others are untagged).
 */
export function hasUntaggedExternalizedSvgAssets(svgXml) {
  if (!svgXml || !svgXml.includes("data-cf-asset-path")) return false;
  const { svg } = parseSvgDoc(svgXml);
  let untagged = false;
  walkElements(svg, (el) => {
    if (untagged) return;
    if (localTag(el) !== "image") return;
    if (el.getAttribute("data-cf-asset-path") && !el.getAttribute("data-cf-asset-sha")) {
      untagged = true;
    }
  });
  return untagged;
}

function parseStyleMap(styleStr) {
  const map = {};
  if (!styleStr) return map;
  for (const part of styleStr.split(";")) {
    const idx = part.indexOf(":");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k && v) map[k] = v;
  }
  return map;
}

function formatStyleMap(map) {
  return Object.entries(map)
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
}

function nearestGroupId(el) {
  let cur = el.parentNode;
  while (cur && isElement(cur)) {
    if (localTag(cur) === "g" && cur.getAttribute("id")) {
      return cur.getAttribute("id");
    }
    cur = cur.parentNode;
  }
  return null;
}

function getSvgViewDims(svg) {
  const rawVb = svg.getAttribute("viewBox") || "";
  const vb = rawVb.trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) {
    // Reconstruct normalized viewBox from parsed finite numbers so huge legal whitespace in viewBox can NEVER blow up manifest byte budget!
    const normalizedVb = `${vb[0]} ${vb[1]} ${vb[2]} ${vb[3]}`;
    return {
      viewBox: normalizedVb,
      width: Math.round(vb[2]),
      height: Math.round(vb[3]),
      viewBoxClipped: rawVb.length > normalizedVb.length + 64,
    };
  }
  const rawW = parseFloat(svg.getAttribute("width") || "1280");
  const rawH = parseFloat(svg.getAttribute("height") || "768");
  const width = Math.round(Number.isFinite(rawW) && rawW > 0 ? rawW : 1280);
  const height = Math.round(Number.isFinite(rawH) && rawH > 0 ? rawH : 768);
  return { viewBox: `0 0 ${width} ${height}`, width, height, viewBoxClipped: rawVb.length > 64 };
}

/**
 * Produce a compact, bounded semantic manifest of an SVG document for AI agents,
 * stripping multi-megabyte embedded base64 raster payloads and enforcing strict item/byte budgets.
 */
export function inspectSvgDocument(
  svgXml,
  { maxTexts = 40, maxShapes = 40, maxGroups = 40, maxImages = 25, maxTextChars = 240, maxBytes = 16_384 } = {}
) {
  const unwrapped = unwrapDefsUsesServer(svgXml);
  const { svg } = parseSvgDoc(unwrapped);
  const dims = getSvgViewDims(svg);

  const groups = [];
  const texts = [];
  const shapes = [];
  const images = [];
  const fonts = [];
  let textClipped = false;
  const clipStr = (val, limit = 160) => {
    if (val === null || val === undefined) return null;
    const s = String(val);
    if (s.length <= limit) return s;
    textClipped = true;
    return `${s.slice(0, limit)}…`;
  };

  for (const top of childElements(svg)) {
    const tag = localTag(top);
    if (tag === "defs") {
      walkElements(top, (dEl) => {
        if (localTag(dEl) === "style" && dEl.textContent) {
          const matches = dEl.textContent.match(/https?:\/\/[^'")\s]+/g);
          if (matches) fonts.push(...matches.map((u) => clipStr(u, 200)));
        }
      });
      continue;
    }
    if (tag === "g") {
      const style = parseStyleMap(top.getAttribute("style"));
      groups.push({
        id: clipStr(top.getAttribute("id"), 120),
        visible: top.getAttribute("display") !== "none" && style.display !== "none",
        opacity: clipStr(top.getAttribute("opacity") || style.opacity || "1", 32),
        blendMode: clipStr(style["mix-blend-mode"] || "normal", 40),
        transform: clipStr(top.getAttribute("transform"), 160),
        childCount: childElements(top).length,
      });
    }
  }

  let textIndex = 0;
  walkElements(svg, (el) => {
    if (el === svg || isInsideTag(el, "defs")) return;
    const tag = localTag(el);
    const style = parseStyleMap(el.getAttribute("style"));
    const visible = el.getAttribute("display") !== "none" && style.display !== "none";

    if (tag === "text") {
      const fullText = (el.textContent || "").trim();
      const clipped = fullText.length > maxTextChars;
      if (clipped) textClipped = true;
      texts.push({
        textIndex: textIndex++,
        id: clipStr(el.getAttribute("id"), 120),
        parentGroupId: clipStr(nearestGroupId(el), 120),
        text: clipped ? `${fullText.slice(0, maxTextChars)}…` : fullText,
        ...(clipped ? { totalChars: fullText.length } : {}),
        x: clipStr(el.getAttribute("x"), 48),
        y: clipStr(el.getAttribute("y"), 48),
        fontSize: clipStr(el.getAttribute("font-size") || style["font-size"], 48),
        fontWeight: clipStr(el.getAttribute("font-weight") || style["font-weight"], 32),
        letterSpacing: clipStr(el.getAttribute("letter-spacing") || style["letter-spacing"], 32),
        fontFamily: clipStr(el.getAttribute("font-family") || style["font-family"], 120),
        fill: clipStr(el.getAttribute("fill") || style.fill, 64),
        opacity: clipStr(el.getAttribute("opacity") || style.opacity || "1", 32),
        transform: clipStr(el.getAttribute("transform"), 160),
        visible,
      });
    } else if (tag === "image") {
      const href = getSvgHref(el);
      const mimeMatch = href.match(/^data:([^;]+);base64,/i);
      images.push({
        id: clipStr(el.getAttribute("id"), 120),
        parentGroupId: clipStr(nearestGroupId(el), 120),
        x: clipStr(el.getAttribute("x") || "0", 48),
        y: clipStr(el.getAttribute("y") || "0", 48),
        width: clipStr(el.getAttribute("width"), 48),
        height: clipStr(el.getAttribute("height"), 48),
        mime: clipStr(mimeMatch ? mimeMatch[1] : "external", 64),
        payloadChars: href.length,
        visible,
      });
    } else if (EDITABLE_TAGS.has(tag) && tag !== "g") {
      shapes.push({
        id: clipStr(el.getAttribute("id"), 120),
        tag,
        parentGroupId: clipStr(nearestGroupId(el), 120),
        fill: clipStr(el.getAttribute("fill") || style.fill, 64),
        stroke: clipStr(el.getAttribute("stroke") || style.stroke, 64),
        opacity: clipStr(el.getAttribute("opacity") || style.opacity || "1", 32),
        visible,
      });
    }
  });

  const { viewBoxClipped, ...publicDims } = dims;
  const manifest = {
    ...publicDims,
    fonts: [...new Set(fonts)].slice(0, 20),
    groups: groups.slice(0, maxGroups),
    totalGroups: groups.length,
    texts: texts.slice(0, maxTexts),
    totalTexts: texts.length,
    shapes: shapes.slice(0, maxShapes),
    totalShapes: shapes.length,
    images: images.slice(0, maxImages),
    totalImages: images.length,
    truncated:
      textClipped ||
      Boolean(viewBoxClipped) ||
      groups.length > maxGroups ||
      texts.length > maxTexts ||
      shapes.length > maxShapes ||
      images.length > maxImages,
  };

  // Enforce a STRICT overall JSON byte budget (even if 1 element or viewBox was huge!) so MCP responses NEVER exceed maxBytes!
  const trimOrder = ["shapes", "groups", "images", "texts", "fonts"];
  while (Buffer.byteLength(JSON.stringify(manifest), "utf8") > maxBytes) {
    let trimmed = false;
    for (const key of trimOrder) {
      if (manifest[key].length > 0) {
        manifest[key] =
          manifest[key].length > 1
            ? manifest[key].slice(0, Math.floor(manifest[key].length / 2))
            : [];
        manifest.truncated = true;
        trimmed = true;
        break;
      }
    }
    if (!trimmed) break;
  }
  if (Buffer.byteLength(JSON.stringify(manifest), "utf8") > maxBytes) {
    manifest.viewBox = `0 0 ${manifest.width} ${manifest.height}`;
    manifest.truncated = true;
  }

  return manifest;
}

function collectTexts(svg) {
  const list = [];
  walkElements(svg, (el) => {
    if (localTag(el) === "text" && !isInsideTag(el, "defs")) {
      list.push(el);
    }
  });
  return list;
}

function resolveTargetNode(svg, op) {
  if (op.id) {
    const byId = findById(svg, op.id);
    if (byId && !isInsideTag(byId, "defs")) return byId;
  }
  const texts = collectTexts(svg);
  if (Number.isInteger(op.textIndex) && op.textIndex >= 0 && op.textIndex < texts.length) {
    return texts[op.textIndex];
  }
  if (typeof op.matchText === "string" && op.matchText.trim()) {
    const needle = op.matchText.trim().toLowerCase();
    const exact = texts.find((t) => (t.textContent || "").trim().toLowerCase() === needle);
    if (exact) return exact;
    const partial = texts.find((t) => (t.textContent || "").toLowerCase().includes(needle));
    if (partial) return partial;
  }
  return null;
}

function applyTransformPatch(el, op) {
  const dx = Number.isFinite(op.dx) ? Number(op.dx) : null;
  const dy = Number.isFinite(op.dy) ? Number(op.dy) : null;
  const scale = Number.isFinite(op.scale) ? Number(op.scale) : null;
  const rotate = Number.isFinite(op.rotate) ? Number(op.rotate) : null;
  if (dx === null && dy === null && scale === null && rotate === null) return;

  const prev = el.getAttribute("transform") || "";
  const parts = [];
  if (dx !== null || dy !== null) {
    parts.push(`translate(${dx || 0}, ${dy || 0})`);
  }
  if (rotate !== null && rotate !== 0) {
    parts.push(`rotate(${rotate})`);
  }
  if (scale !== null && scale !== 1) {
    parts.push(`scale(${scale})`);
  }
  if (prev) parts.push(prev);
  el.setAttribute("transform", parts.join(" ").trim());
}

/**
 * Apply atomic surgical operations to an SVG document on disk.
 * Operations supported:
 * - { op: "set_text", id?, textIndex?, matchText?, text?, fontSize?, fontWeight?, letterSpacing?, fontFamily?, fill?, x?, y?, opacity?, dx?, dy?, scale?, rotate?, visible? }
 * - { op: "set_style", id, fill?, stroke?, strokeWidth?, opacity?, blendMode?, visible?, dx?, dy?, scale?, rotate? }
 * - { op: "add_text", text, x?, y?, fontSize?, fontWeight?, letterSpacing?, fontFamily?, fill?, id?, groupId? }
 * - { op: "remove_node", id?, textIndex?, matchText? }
 */
export function patchSvgDocument(svgXml, operations = []) {
  const unwrapped = unwrapDefsUsesServer(svgXml);
  const { doc, svg } = parseSvgDoc(unwrapped);
  const dims = getSvgViewDims(svg);
  const applied = [];

  for (const op of operations) {
    if (!op || typeof op !== "object") continue;
    const kind = op.op || op.action || "set_text";

    if (kind === "add_text") {
      const textVal = String(op.text ?? "").trim();
      if (!textVal) continue;
      const t = doc.createElementNS(SVG_NS, "text");
      const newId = op.id || `text-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      t.setAttribute("id", newId);
      t.setAttribute("x", String(op.x ?? Math.round(dims.width * 0.1)));
      t.setAttribute("y", String(op.y ?? Math.round(dims.height * 0.5)));
      t.setAttribute("font-size", String(op.fontSize ?? 56));
      t.setAttribute("font-weight", String(op.fontWeight ?? "700"));
      if (op.letterSpacing !== undefined) t.setAttribute("letter-spacing", String(op.letterSpacing));
      t.setAttribute("font-family", String(op.fontFamily || "'Space Grotesk', 'PingFang SC', sans-serif"));
      t.setAttribute("fill", String(op.fill || "#1F1C1A"));
      t.setAttribute("text-rendering", "geometricPrecision");
      t.textContent = textVal;

      let parent = op.groupId ? findById(svg, op.groupId) : null;
      if (!parent || isInsideTag(parent, "defs")) {
        parent = doc.createElementNS(SVG_NS, "g");
        parent.setAttribute("id", `layer-${newId}`);
        svg.appendChild(parent);
      }
      parent.appendChild(t);
      applied.push(`add_text(${newId}: "${textVal}")`);
      continue;
    }

    const target = resolveTargetNode(svg, op);
    if (!target) {
      applied.push(`MISS(${kind}: ${op.id ?? op.matchText ?? op.textIndex ?? "unknown"})`);
      continue;
    }

    if (kind === "remove_node") {
      if (target.parentNode) {
        target.parentNode.removeChild(target);
        applied.push(`remove_node(${target.getAttribute("id") || target.tagName})`);
      }
      continue;
    }

    // set_text or set_style
    if (typeof op.text === "string" && localTag(target) === "text") {
      target.textContent = op.text;
    }
    if (op.fontSize !== undefined) target.setAttribute("font-size", String(op.fontSize));
    if (op.fontWeight !== undefined) target.setAttribute("font-weight", String(op.fontWeight));
    if (op.letterSpacing !== undefined) target.setAttribute("letter-spacing", String(op.letterSpacing));
    if (op.fontFamily !== undefined) target.setAttribute("font-family", String(op.fontFamily));
    if (op.x !== undefined) target.setAttribute("x", String(op.x));
    if (op.y !== undefined) target.setAttribute("y", String(op.y));
    if (op.fill !== undefined) target.setAttribute("fill", String(op.fill));
    if (op.stroke !== undefined) target.setAttribute("stroke", String(op.stroke));
    if (op.strokeWidth !== undefined) target.setAttribute("stroke-width", String(op.strokeWidth));
    if (op.opacity !== undefined) target.setAttribute("opacity", String(op.opacity));

    const styleMap = parseStyleMap(target.getAttribute("style"));
    let styleChanged = false;
      if (op.blendMode !== undefined) {
      styleMap["mix-blend-mode"] = String(op.blendMode);
      styleChanged = true;
    }
    if (
      op.brightness !== undefined ||
      op.contrast !== undefined ||
      op.saturation !== undefined ||
      op.blur !== undefined
    ) {
      const fParts = [];
      if (op.brightness !== undefined && Number(op.brightness) !== 1) fParts.push(`brightness(${op.brightness})`);
      if (op.contrast !== undefined && Number(op.contrast) !== 1) fParts.push(`contrast(${op.contrast})`);
      if (op.saturation !== undefined && Number(op.saturation) !== 1) fParts.push(`saturate(${op.saturation})`);
      if (op.blur !== undefined && Number(op.blur) > 0) fParts.push(`blur(${op.blur}px)`);
      if (fParts.length) styleMap.filter = fParts.join(" ");
      else delete styleMap.filter;
      styleChanged = true;
    }
    if (typeof op.visible === "boolean") {
      if (op.visible) {
        target.removeAttribute("display");
        delete styleMap.display;
      } else {
        target.setAttribute("display", "none");
        styleMap.display = "none";
      }
      styleChanged = true;
    }
    if (styleChanged) {
      const formatted = formatStyleMap(styleMap);
      if (formatted) target.setAttribute("style", formatted);
      else target.removeAttribute("style");
    }

    applyTransformPatch(target, op);
    applied.push(`${kind}(${target.getAttribute("id") || target.tagName})`);
  }

  sanitizeSvgTree(svg);
  const nextXml = serializeSvgDoc(doc);
  return {
    svgXml: nextXml,
    applied,
    manifest: inspectSvgDocument(nextXml),
  };
}

function resolveTargetEmbeddedImage(svg, images, { id, imageIndex = 0 } = {}) {
  if (id) {
    // Check ALL non-<defs> elements sharing this id globally FIRST so mixed duplicates
    // (e.g. <image id="x"> + <g id="x">) can NEVER bypass ambiguity protection!
    const matchingNodes = [];
    walkElements(svg, (el) => {
      if (!isInsideTag(el, "defs") && el.getAttribute("id") === id) {
        matchingNodes.push(el);
      }
    });
    if (matchingNodes.length > 1) {
      throw new Error(
        `SVG 中存在 ${matchingNodes.length} 个重复的 id="${id}" 节点，目标身份不唯一，已拒绝修改以免错改图片。`
      );
    }
    if (matchingNodes.length === 1) {
      const node = matchingNodes[0];
      if (localTag(node) === "image") return node;
      const grpImgs = [];
      walkElements(node, (c) => {
        if (localTag(c) === "image" && !isInsideTag(c, "defs")) grpImgs.push(c);
      });
      if (grpImgs.length > 1) {
        throw new Error(
          `容器 id="${id}" 内包含 ${grpImgs.length} 张图片，目标不唯一，请直接指定具体图片的唯一 id。`
        );
      }
      if (grpImgs.length === 1) return grpImgs[0];
    }
    // Strict target identity: NEVER silently fall back to imageIndex when explicit id no longer exists!
    return null;
  }
  if (imageIndex >= 0 && imageIndex < images.length) {
    return images[imageIndex];
  }
  return null;
}

/**
 * Extract an embedded <image> data URL / Buffer from an SVG by id or 0-based image index,
 * enabling in-place Inpaint / Cutout / Outpaint / Prompt Edit on SVG raster layers!
 */
export function extractSvgEmbeddedImage(svgXml, { id, imageIndex = 0 } = {}) {
  const unwrapped = unwrapDefsUsesServer(svgXml);
  const { svg } = parseSvgDoc(unwrapped);
  const images = [];
  walkElements(svg, (el) => {
    if (localTag(el) === "image" && !isInsideTag(el, "defs")) {
      images.push(el);
    }
  });
  const target = resolveTargetEmbeddedImage(svg, images, { id, imageIndex });
  if (!target) return null;
  const href = getSvgHref(target);
  const m = href.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (!m) return null;
  return {
    index: images.indexOf(target),
    id: target.getAttribute("id") || null,
    parentGroupId: nearestGroupId(target),
    mimeType: m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase(),
    buffer: Buffer.from(m[2].replace(/\s+/g, ""), "base64"),
    width: parseFloat(target.getAttribute("width") || "0") || null,
    height: parseFloat(target.getAttribute("height") || "0") || null,
  };
}

/**
 * Replace an embedded <image> payload inside an SVG document losslessly.
 */
export function replaceSvgEmbeddedImage(svgXml, { id, imageIndex = 0, mimeType = "image/png", buffer }) {
  const unwrapped = unwrapDefsUsesServer(svgXml);
  const { doc, svg } = parseSvgDoc(unwrapped);
  const images = [];
  walkElements(svg, (el) => {
    if (localTag(el) === "image" && !isInsideTag(el, "defs")) {
      images.push(el);
    }
  });
  const target = resolveTargetEmbeddedImage(svg, images, { id, imageIndex });
  if (!target) {
    if (id) {
      throw new Error(`SVG 中未找到指定 id="${id}" 的目标图片层（可能已被重排或删除）。`);
    }
    throw new Error("SVG 中未找到目标图片层 (<image>)。");
  }
  const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  clearPrefixedHrefAttrs(target);
  target.setAttribute("href", dataUrl);
  target.removeAttribute("data-cf-asset-path");
  target.removeAttribute("data-cf-asset-sha");
  target.removeAttribute("data-cf-externalized");
  sanitizeSvgTree(svg);
  const nextXml = serializeSvgDoc(doc);
  return {
    svgXml: nextXml,
    manifest: inspectSvgDocument(nextXml),
  };
}

/**
 * Strip all Craft Flow editor-internal data-cf-* attributes (including data-cf-asset-path host paths
 * and data-cf-node IDs) and unwrap editor CSS scope prefixes before standalone SVG export.
 */
export function stripInternalSvgAttributes(svgXml) {
  if (!svgXml) return svgXml;
  const { doc, svg } = parseSvgDoc(svgXml);
  // Sanitize FIRST, then strip editor-internal data-cf-* attrs & scope wrappers so sanitizeSvgTree doesn't re-add them!
  sanitizeSvgTree(svg);
  walkElements(svg, (el) => {
    if (localTag(el) === "style" && el.textContent) {
      el.textContent = el.textContent.replace(/svg(?:\[data-cf-svg-scope(?:="[^"]*")?\])+/gi, "svg");
    }
    if (el.attributes) {
      const toRemove = [];
      for (let i = 0; i < el.attributes.length; i++) {
        const name = String(el.attributes[i].name || "");
        if (name.toLowerCase().startsWith("data-cf-")) toRemove.push(name);
      }
      for (const n of toRemove) el.removeAttribute(n);
    }
  });
  return serializeSvgDoc(doc);
}

export const SVG_EXTERNAL_ASSET_PLACEHOLDER =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * Automatically cache large inline <image href="data:image/...;base64,..."> rasters into project-owned files
 * and tag data-cf-asset-path (while keeping self-contained inline href on disk), so ANY imported/saved/re-imported
 * large SVG (including Craft Flow's own stripped standalone exports!) dehydrates cleanly over MCP Stdio!
 */
export function externalizeInlineSvgRasters(svgXml, persistRasterFn, { minHrefChars = 131_072 } = {}) {
  if (!svgXml || !/data:image\//i.test(svgXml)) return svgXml;
  const { doc, svg } = parseSvgDoc(svgXml);
  let mutated = false;
  walkElements(svg, (el) => {
    if (localTag(el) !== "image") return;
    if (el.getAttribute("data-cf-externalized") === "1") return;
    const href = getSvgHref(el);
    const existingPath = el.getAttribute("data-cf-asset-path") || "";
    const existingSha = el.getAttribute("data-cf-asset-sha") || "";
    if (!/^data:image\//i.test(href)) return;
    // Always verify/refresh ANY image carrying an existing data-cf-asset-path OR data-cf-asset-sha regardless of size
    // so a stale, drifted, or digest-only bound small raster can NEVER bypass digest checks!
    if (!existingPath && !existingSha && href.length < minHrefChars) return;
    const m = href.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!m) return;
    const res = persistRasterFn({
      mimeType: m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase(),
      base64: m[2].replace(/\s+/g, ""),
      existingPath,
      existingSha,
    });
    const resolvedPath = typeof res === "string" ? res : res?.path || null;
    const resolvedSha = typeof res === "object" && res?.sha256 ? String(res.sha256) : "";
    if (resolvedPath) {
      if (resolvedPath !== existingPath) {
        el.setAttribute("data-cf-asset-path", resolvedPath);
        mutated = true;
      }
      if (resolvedSha && resolvedSha !== existingSha) {
        el.setAttribute("data-cf-asset-sha", resolvedSha);
        mutated = true;
      }
    } else if (existingPath || existingSha) {
      el.removeAttribute("data-cf-asset-path");
      el.removeAttribute("data-cf-asset-sha");
      mutated = true;
    }
  });
  return mutated ? serializeSvgDoc(doc) : svgXml;
}

/**
 * Hydrate externalized <image data-cf-externalized="1" data-cf-asset-path="..."> nodes
 * back into self-contained base64 data URIs when persisting editable.svg on disk.
 */
export function hydrateExternalizedSvgAssets(svgXml, resolveAssetDataUrl) {
  if (!svgXml || !svgXml.includes("data-cf-externalized")) return svgXml;
  const { doc, svg } = parseSvgDoc(svgXml);
  let mutated = false;
  walkElements(svg, (el) => {
    if (localTag(el) !== "image") return;
    if (el.getAttribute("data-cf-externalized") !== "1") return;
    const assetPath = el.getAttribute("data-cf-asset-path");
    const expectedSha = el.getAttribute("data-cf-asset-sha") || "";
    if (!assetPath) {
      throw new Error("SVG 中存在缺少资源路径（data-cf-asset-path）的外置图片占位符，已中止操作以免输出透明占位图。");
    }
    const dataUrl = resolveAssetDataUrl(assetPath, expectedSha);
    if (!dataUrl) {
      throw new Error(`无法解析 SVG 外置图片资源：${assetPath}`);
    }
    clearPrefixedHrefAttrs(el);
    el.setAttribute("href", dataUrl);
    el.removeAttribute("data-cf-externalized");
    mutated = true;
  });
  if (!mutated) return svgXml;
  sanitizeSvgTree(svg);
  return serializeSvgDoc(doc);
}

/**
 * Dehydrate large inline <image data-cf-asset-path="..."> nodes to lightweight placeholders
 * when an on-disk SVG exceeds safe MCP Stdio transport size, so reloading never breaks Stdio!
 */
export function dehydrateLargeSvgAssets(svgXml, maxBytes = 7_500_000) {
  if (!svgXml || Buffer.byteLength(svgXml, "utf8") <= maxBytes) return svgXml;
  if (!svgXml.includes("data-cf-asset-path")) return svgXml;
  const { doc, svg } = parseSvgDoc(svgXml);
  let mutated = false;
  walkElements(svg, (el) => {
    if (localTag(el) !== "image") return;
    const assetPath = el.getAttribute("data-cf-asset-path");
    if (!assetPath) return;
    const href = getSvgHref(el);
    if (/^data:/i.test(href) && href !== SVG_EXTERNAL_ASSET_PLACEHOLDER && href.length > 256) {
      clearPrefixedHrefAttrs(el);
      el.setAttribute("href", SVG_EXTERNAL_ASSET_PLACEHOLDER);
      el.setAttribute("data-cf-externalized", "1");
      mutated = true;
    }
  });
  return mutated ? serializeSvgDoc(doc) : svgXml;
}
