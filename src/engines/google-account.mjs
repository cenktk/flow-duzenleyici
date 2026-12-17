// Native sign-in for the Craft Flow account. Never use these tokens for model calls.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { openBrowser } from "./system-browser.mjs";
import { createLocalJWKSet, jwtVerify } from "jose";
import { proxyFetch } from "./http.mjs";
import { acquirePackLock } from "./workflows.mjs";

const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";
const random = () => crypto.randomBytes(32).toString("base64url");
const accountError = (code) => Object.assign(new Error(code), { code });

function readClient(dataDir) {
  // The Google desktop token endpoint also needs the registered client secret
  // with PKCE. Check both fields BEFORE asking a user to grant access.
  const file = path.join(dataDir, "google-client.json");
  let installed;
  try {
    installed = JSON.parse(fs.readFileSync(file, "utf8"))?.installed;
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw accountError("GOOGLE_CLIENT_INVALID");
  }
  const { client_id, client_secret } = installed || {};
  if (typeof client_id !== "string" || !/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(client_id) ||
      typeof client_secret !== "string" || !client_secret.trim()) {
    throw accountError("GOOGLE_CLIENT_INVALID");
  }
  return { client_id, client_secret };
}

function reply(res, status, message) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "Connection": "close",
  });
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>Craft Flow</title><style>body{background:#161616;color:#fbf9f7;font:16px/1.6 system-ui;margin:18vh auto;padding:24px;max-width:430px}
    b{color:#ff7957}h1{font-size:22px}p{color:#bbb}</style><b>Craft Flow</b>${message}`);
}

// The listener accepts one callback for this specific attempt. Invalid requests
// (including speculative browser requests) never consume the pending attempt.
async function authorize(clientId, open, signal, complete) {
  const state = random(), verifier = random(), nonce = random();
  const server = http.createServer({ headersTimeout: 10_000, requestTimeout: 15_000 });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const redirect = new URL(`http://127.0.0.1:${server.address().port}/oauth2/callback`);
    const url = new URL(AUTH);
    url.search = new URLSearchParams({
      client_id: clientId, redirect_uri: redirect.href, response_type: "code",
      scope: "openid email profile", access_type: "offline", prompt: "select_account",
      state, nonce, code_challenge_method: "S256",
      code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
    });
    return await new Promise((resolve, reject) => {
      signal.throwIfAborted();
      signal.addEventListener("abort", () => {
        server.closeAllConnections();
        reject(signal.reason);
      }, { once: true });
      let consumed = false;
      server.on("request", async (req, res) => {
        let incoming;
        try { incoming = new URL(req.url, redirect); } catch {}
        if (consumed || req.method !== "GET" || req.headers.host !== redirect.host ||
            incoming?.origin !== redirect.origin || incoming.pathname !== redirect.pathname ||
            incoming.searchParams.get("state") !== state) {
          reply(res, 400, "Invalid sign-in request.");
          return;
        }
        consumed = true;
        try {
          const code = incoming.searchParams.get("code");
          if (incoming.searchParams.get("error") === "access_denied") throw accountError("GOOGLE_CANCELLED");
          if (!code || incoming.searchParams.has("error")) throw accountError("GOOGLE_DENIED");
          const result = await complete({ code, code_verifier: verifier, redirect_uri: redirect.href }, nonce);
          reply(res, 200, "<h1>登录成功，可以返回 Craft Flow</h1><p>Signed in. You can close this tab and return to Craft Flow.</p>");
          resolve(result);
        } catch (e) {
          reply(res, 400, "<h1>未完成登录</h1><p>Sign-in did not complete. Please return to Craft Flow.</p>");
          reject(e);
        }
      });
      open(url.href).catch(() => reject(accountError("GOOGLE_BROWSER_FAILED")));
    });
  } finally {
    server.close();
    server.closeIdleConnections();
  }
}

function profile(claims, subject) {
  if (!claims?.sub || typeof claims.sub !== "string" || (subject && claims.sub !== subject) ||
      claims.email_verified !== true || typeof claims.email !== "string" || !claims.email.trim()) {
    throw accountError("GOOGLE_INVALID_IDENTITY");
  }
  return {
    email: claims.email,
    name: typeof claims.name === "string" ? claims.name : "",
  };
}

export function createGoogleAccount(dataDir, { open = openBrowser, request = proxyFetch, timeoutMs = 180_000 } = {}) {
  const file = path.join(dataDir, "google-session.json");
  let pending = null;
  let cache = null;

  async function google(url, options, signal) {
    try {
      const res = await request(url, {
        ...options, timeoutMs: 15_000, maxBytes: 128 * 1024,
        httpsOnly: true, followRedirects: false, signal,
      });
      if (!res.ok) {
        if (url === TOKEN && [400, 401].includes(res.status)) {
          const reason = res.json();
          if (reason?.error === "invalid_grant") throw accountError("GOOGLE_EXPIRED");
          if (reason?.error === "invalid_client" || /client_secret/.test(reason?.error_description)) {
            throw accountError("GOOGLE_CLIENT_INVALID");
          }
        }
        throw accountError("GOOGLE_REQUEST_FAILED");
      }
      return res.json();
    } catch (e) {
      if (e.code === "GOOGLE_EXPIRED" || e.code === "GOOGLE_CLIENT_INVALID") throw e;
      throw accountError("GOOGLE_REQUEST_FAILED");
    }
  }

  function exchange(client, params, signal) {
    return google(TOKEN, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...client, ...params }).toString(),
    }, signal);
  }

  function readSession() {
    try {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      if (saved?.id && saved.sub && saved.refreshToken && saved.clientId) return saved;
    } catch (e) {
      if (e.code === "ENOENT") return null;
    }
    throw accountError("GOOGLE_STORAGE_FAILED");
  }

  // Compare the session under the same short lock for login, renewal and logout.
  // A delayed callback must never restore an account another window signed out.
  function replace(old, next) {
    const release = acquirePackLock(dataDir, "google-account");
    const tmp = file + "." + random();
    try {
      if (readSession()?.id !== old?.id) throw accountError("GOOGLE_ACCOUNT_CHANGED");
      if (next) {
        fs.writeFileSync(tmp, JSON.stringify(next), { flag: "wx", mode: 0o600 });
        fs.renameSync(tmp, file);
      } else {
        fs.rmSync(file, { force: true });
      }
      cache = null;
    } finally {
      try { fs.rmSync(tmp, { force: true }); } finally { release(); }
    }
  }

  function remember(session, account, ttl) {
    cache = { id: session.id, account, until: Date.now() + 1000 * Math.min(3300, Number(ttl) || 300) };
    return { state: "signed_in", account };
  }

  async function status(client, session, signal) {
    if (!session || session.clientId !== client.client_id) return { state: "signed_out" };
    if (cache?.id === session.id && cache.until > Date.now()) return { state: "signed_in", account: cache.account };
    // On restart, revalidate with Google instead of trusting saved display data.
    let tokens;
    try {
      tokens = await exchange(client, { grant_type: "refresh_token", refresh_token: session.refreshToken }, signal);
    } catch (e) {
      if (e.code !== "GOOGLE_EXPIRED") throw e;
      replace(session, null);
      return { state: "expired" };
    }
    if (!tokens.access_token) throw accountError("GOOGLE_REQUEST_FAILED");
    const claims = await google(USERINFO, { headers: { Authorization: "Bearer " + tokens.access_token } }, signal);
    const account = profile(claims, session.sub);
    signal?.throwIfAborted();
    if (readSession()?.id !== session.id) throw accountError("GOOGLE_ACCOUNT_CHANGED");
    if (tokens.refresh_token && tokens.refresh_token !== session.refreshToken) {
      const next = { ...session, id: random(), refreshToken: tokens.refresh_token };
      replace(session, next);
      session = next;
    }
    return remember(session, account, tokens.expires_in);
  }

  async function login(client, session, signal) {
    if (pending) throw accountError("GOOGLE_BUSY");
    const controller = new AbortController();
    pending = controller;
    const cancel = () => controller.abort(accountError("GOOGLE_CANCELLED"));
    const timer = setTimeout(() => controller.abort(accountError("GOOGLE_TIMEOUT")), timeoutMs);
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      const attempt = controller.signal;
      return await authorize(client.client_id, open, attempt, async (params, nonce) => {
        const tokens = await exchange(client, { grant_type: "authorization_code", ...params }, attempt);
        const jwks = await google(KEYS, {}, attempt);
        let claims;
        try {
          const { payload } = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks), {
            issuer: ["https://accounts.google.com", "accounts.google.com"], audience: client.client_id,
            algorithms: ["RS256"], requiredClaims: ["sub", "iat", "exp", "nonce"], maxTokenAge: "5m",
            clockTolerance: 30,
          });
          claims = payload;
        } catch { throw accountError("GOOGLE_INVALID_IDENTITY"); }
        if (claims.nonce !== nonce || (claims.azp && claims.azp !== client.client_id)) {
          throw accountError("GOOGLE_INVALID_IDENTITY");
        }
        const account = profile(claims);
        if (!tokens.refresh_token) throw accountError("GOOGLE_OFFLINE_ACCESS");
        const next = { id: random(), sub: claims.sub, clientId: client.client_id, refreshToken: tokens.refresh_token };
        attempt.throwIfAborted();
        replace(session, next);
        return remember(next, account, claims.exp - Date.now() / 1000);
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      pending = null;
    }
  }

  return async function googleAccount(action, signal) {
    try {
      if (signal?.aborted) throw accountError("GOOGLE_CANCELLED");
      if (action === "cancel") {
        pending?.abort(accountError("GOOGLE_CANCELLED"));
        return { state: "cancelled" };
      }
      const session = readSession();
      if (action === "logout") {
        pending?.abort(accountError("GOOGLE_CANCELLED"));
        replace(session, null);
        return { state: "signed_out" };
      }
      const client = readClient(dataDir);
      if (!client) return { state: "not_configured" };
      if (action === "status") return await status(client, session, signal);
      if (action === "login") return await login(client, session, signal);
      throw accountError("GOOGLE_INVALID_ACTION");
    } catch (e) {
      // The MCP handler prints error messages. Never forward a network, JSON or OS error verbatim.
      if (/^GOOGLE_[A-Z_]+$/.test(e?.code)) throw accountError(e.code);
      throw accountError("GOOGLE_STORAGE_FAILED");
    }
  };
}
