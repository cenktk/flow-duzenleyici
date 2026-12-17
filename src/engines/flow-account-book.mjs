import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {canonicalProject} from "./flow-mac-start.mjs";
import {acquirePackLock} from "./workflows.mjs";

const limit = 10;
const validKey = key => typeof key === "string" && /^[0-9a-f]{64}$/.test(key);
const validDomain = domain => domain.length <= 253 && /\.[a-z][a-z0-9-]+$/.test(domain) &&
  domain.split(".").every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part));

function identity(email) {
  if (typeof email !== "string") return;
  const address = email.trim();
  if (address.length > 254 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+$/.test(address)) return;
  const normalized = address.toLowerCase();
  const [user, domain] = normalized.split("@");
  if (user.length > 64 || user.startsWith(".") || user.endsWith(".") || user.includes("..") || !validDomain(domain)) return;
  // Do not collapse aliases or infer account identity from Chrome's numeric route.
  const key = createHash("sha256").update(normalized).digest("hex");
  const label = (user.length > 1 ? user[0] : "") + "…" + (user.length > 2 ? user.at(-1) : "") + "@" + domain;
  return {key, label};
}

export function accountKey(email) {
  return identity(email)?.key || "";
}

const invalid = () => new Error("无法安全读写本机的 Flow 账号项目记录。");
const owned = stat => typeof process.getuid !== "function" || stat.uid === process.getuid();
const same = (a,b) => a === b || (a && b && a.dev === b.dev && a.ino === b.ino &&
  a.ctimeMs === b.ctimeMs && a.size === b.size && a.mode === b.mode && a.nlink === b.nlink);

function validate(rows) {
  if (!Array.isArray(rows) || rows.length > limit) throw invalid();
  const keys = new Set(), urls = new Set();
  return rows.map(row => {
    if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).length !== 3) throw invalid();
    const {key,label,url} = row;
    const mask = typeof label === "string" && /^(?:…|[a-z0-9_%+-]…[a-z0-9_%+-]?)@([a-z0-9.-]+)$/.exec(label);
    if (!validKey(key) || !mask || !validDomain(mask[1]) || !url || canonicalProject(url) !== url ||
        keys.has(key) || urls.has(url)) throw invalid();
    keys.add(key);
    urls.add(url);
    return {key,label,url};
  });
}

// Independent of the single current-project bookmark. These are navigation
// hints only. Recheck the live account before using any remembered project.
export function accountBook(directory, writeJson) {
  const file = path.join(directory, "flow-accounts.json");
  function checkDirectory() {
    const dir = fs.lstatSync(directory, {throwIfNoEntry:false});
    if (dir && (!dir.isDirectory() || !owned(dir))) throw invalid();
  }
  function entry() {
    checkDirectory();
    const stat = fs.lstatSync(file, {throwIfNoEntry:false});
    if (stat && (!stat.isFile() || !owned(stat) || stat.nlink !== 1 || !stat.size || stat.size > 8192 ||
        (process.platform !== "win32" && (stat.mode & 0o077)))) throw invalid();
    return stat;
  }
  function read(stat) {
    if (!stat) return [];
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      if (!same(stat, fs.fstatSync(fd))) throw invalid();
      const bytes = Buffer.alloc(stat.size);
      if (fs.readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length || !same(stat, fs.fstatSync(fd))) throw invalid();
      // Parse errors may include a snippet of the damaged file.
      try { return validate(JSON.parse(bytes.toString("utf8"))); }
      catch { throw invalid(); }
    } finally { fs.closeSync(fd); }
  }
  function update(change) {
    checkDirectory();
    const lock = fs.lstatSync(path.join(directory, ".lock-flow-accounts"), {throwIfNoEntry:false});
    if (lock && (!lock.isFile() || !owned(lock) || lock.nlink !== 1)) throw invalid();
    const release = acquirePackLock(directory, "flow-accounts");
    try {
      const stat = entry();
      const rows = read(stat);
      const next = change(rows);
      if (next === rows) return;
      const preCommitCheck = () => {
        if (!release.isStillHeld() || !same(stat, entry())) throw invalid();
      };
      preCommitCheck();
      if (next.length) writeJson(file, next, 0o600, {preCommitCheck});
      else fs.unlinkSync(file);
    } finally { release(); }
  }
  return {
    list() {
      try { return read(entry()); } catch { return []; }
    },
    remember(email, url) {
      const account = identity(email);
      const project = canonicalProject(url);
      if (!account || !project) throw invalid();
      update(rows => {
        if (rows[0]?.key === account.key && rows[0].url === project && rows[0].label === account.label) return rows;
        const keep = rows.filter(row => row.key !== account.key && row.url !== project);
        return [{...account,url:project}, ...keep].slice(0,limit);
      });
    },
    forget(key) {
      if (!validKey(key)) throw invalid();
      update(rows => rows.some(row => row.key === key) ? rows.filter(row => row.key !== key) : rows);
    }
  };
}
