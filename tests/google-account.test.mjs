import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createGoogleAccount } from "../src/engines/google-account.mjs";

const clientId = "123-local-test.apps.googleusercontent.com";
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "unit" }] };
const encode = x => Buffer.from(JSON.stringify(x)).toString("base64url");
function sign(claims) {
  const payload = encode({ alg: "RS256", kid: "unit" }) + "." + encode(claims);
  return payload + "." + crypto.sign("RSA-SHA256", Buffer.from(payload), privateKey).toString("base64url");
}
const profile = { sub: "user-1", name: "Test", email: "local@example.com", email_verified: true };
const response = (body, status = 200) => ({ ok: status === 200, status, json: () => body });

function setup(t, settings = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-account-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const session = path.join(dir, "google-session.json");
  fs.writeFileSync(path.join(dir, "google-client.json"), JSON.stringify({
    installed: { client_id: clientId, client_secret: "local-client-only" },
  }));
  let url;
  const request = async (target, options) => {
    assert.equal(options.httpsOnly, true);
    assert.equal(options.followRedirects, false);
    if (target === "https://www.googleapis.com/oauth2/v3/certs") return response(jwks);
    if (target === "https://openidconnect.googleapis.com/v1/userinfo") {
      assert.equal(options.headers.Authorization, "Bearer temporary-access");
      return response({ ...profile, ...settings.refreshed });
    }
    assert.equal(target, "https://oauth2.googleapis.com/token");
    const form = new URLSearchParams(options.body);
    assert.equal(form.get("client_id"), clientId);
    assert.equal(form.get("client_secret"), "local-client-only");
    if (form.get("grant_type") === "refresh_token") {
      assert.equal(form.get("refresh_token"), "private-refresh");
      return settings.refresh?.() || response({ access_token: "temporary-access", expires_in: 3600 });
    }
    assert.equal(form.get("grant_type"), "authorization_code");
    assert.equal(form.get("code"), "test-code");
    assert.equal(form.get("redirect_uri"), url.searchParams.get("redirect_uri"));
    assert.equal(crypto.createHash("sha256").update(form.get("code_verifier")).digest("base64url"),
      url.searchParams.get("code_challenge"));
    const now = Math.floor(Date.now() / 1000);
    const jwt = sign({ ...profile, nonce: url.searchParams.get("nonce"), aud: clientId, iss: "https://accounts.google.com",
      iat: now, exp: now + 3600, ...settings.claims });
    return response({ id_token: jwt + (settings.corrupt ? "x" : ""), access_token: "temporary-access", refresh_token: "private-refresh" });
  };
  const open = async address => { url = new URL(address); };
  const restart = () => createGoogleAccount(dir, { open, request, timeoutMs: settings.timeout || 3_000 });
  const run = restart();
  const begin = async () => {
    url = null;
    const login = run("login");
    login.catch(() => {});
    while (!url) await new Promise(resolve => setImmediate(resolve));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("scope"), "openid email profile");
    assert.equal(url.searchParams.get("prompt"), "select_account");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.ok(!url.href.includes("local-client-only"));
    const callback = new URL(url.searchParams.get("redirect_uri"));
    assert.equal(callback.hostname, "127.0.0.1");
    callback.searchParams.set("state", url.searchParams.get("state"));
    callback.searchParams.set("code", "test-code");
    return { login, callback };
  };
  return { begin, session, dir, run, restart };
}

test("Missing or incomplete desktop configuration never opens a Google consent page", async t => {
  const { dir } = setup(t);
  const file = path.join(dir, "google-client.json");
  fs.unlinkSync(file);
  let opened = false;
  const run = createGoogleAccount(dir, { open: async () => { opened = true; }, timeoutMs: 100 });
  assert.deepEqual(await run("login"), { state: "not_configured" });
  for (const value of [{ installed: { client_id: clientId } }, { web: { client_id: clientId, client_secret: "private" } }]) {
    fs.writeFileSync(file, JSON.stringify(value));
    await assert.rejects(run("login"), { code: "GOOGLE_CLIENT_INVALID" });
  }
  assert.equal(opened, false);
});

test("Google desktop sign-in verifies PKCE + ID token, restores identity and signs out only locally", async t => {
  const { dir, session, run, restart, begin } = setup(t);
  const config = path.join(dir, "config.json");
  fs.writeFileSync(config, '{"authMode":"vertex_adc"}');
  assert.deepEqual(await run("status"), { state: "signed_out" });
  const { login, callback } = await begin();
  const invalid = new URL(callback);
  invalid.searchParams.set("state", "unrelated");
  assert.equal((await fetch(invalid)).status, 400);
  assert.equal(fs.existsSync(session), false);
  await assert.rejects(run("login"), { code: "GOOGLE_BUSY" });
  const html = await fetch(callback);
  assert.equal(html.status, 200);
  assert.doesNotMatch(await html.text(), /test-code|example.com|private-refresh/);
  const result = await login;
  assert.deepEqual(result, { state: "signed_in", account: { email: profile.email, name: profile.name } });
  assert.equal(fs.statSync(session).mode & 0o777, 0o600);
  assert.doesNotMatch(fs.readFileSync(session, "utf8"), /test-code|temporary-access|local-client-only|example.com/);
  assert.deepEqual(await restart()("status"), result);
  const second = await begin();
  second.callback.searchParams.set("error", "access_denied");
  assert.equal((await fetch(second.callback)).status, 400);
  await assert.rejects(second.login, { code: "GOOGLE_CANCELLED" });
  assert.deepEqual(await run("status"), result);
  const other = restart();
  await other("logout");
  assert.equal(fs.existsSync(session), false);
  assert.deepEqual(await run("status"), { state: "signed_out" });
  assert.equal(fs.readFileSync(config, "utf8"), '{"authMode":"vertex_adc"}');
});

test("Unauthenticated, expired, wrong-client and unverified identities are never stored", async t => {
  for (const settings of [{ corrupt: true }, ...[{ aud: "other" }, { nonce: "old" }, { iss: "other" },
    { exp: 1 }, { email_verified: false }, { azp: "wrong-client" }].map(claims => ({ claims }))]) {
    const { begin, session } = setup(t, settings);
    const { login, callback } = await begin();
    assert.equal((await fetch(callback)).status, 400);
    await assert.rejects(login, { code: "GOOGLE_INVALID_IDENTITY" });
    assert.equal(fs.existsSync(session), false);
  }
});

test("Cancel and timeout close the listener and leave no session", async t => {
  for (const timeout of [0, 100]) {
    const { run, begin, session } = setup(t, { timeout });
    const { login, callback } = await begin();
    if (!timeout) await run("cancel");
    await assert.rejects(login, { code: timeout ? "GOOGLE_TIMEOUT" : "GOOGLE_CANCELLED" });
    await assert.rejects(fetch(callback));
    assert.equal(fs.existsSync(session), false);
  }
});

test("A revoked grant is forgotten, network errors stay private and refresh is bound to the same subject", async t => {
  const settings = { refreshed: { sub: "another-user" } };
  const { begin, restart, session } = setup(t, settings);
  const { login, callback } = await begin();
  await fetch(callback);
  await login;
  await assert.rejects(restart()("status"), { code: "GOOGLE_INVALID_IDENTITY" });
  settings.refresh = () => { throw new Error("private-refresh"); };
  await assert.rejects(restart()("status"), { message: "GOOGLE_REQUEST_FAILED" });
  assert.ok(fs.existsSync(session));
  settings.refresh = () => response({ error: "invalid_grant" }, 400);
  assert.deepEqual(await restart()("status"), { state: "expired" });
  assert.ok(!fs.existsSync(session));
});
