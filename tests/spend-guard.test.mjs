import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  assertAndRecordSpend,
  DEFAULT_DAILY_SPEND_LIMIT_TRY,
  getSpendStatus,
  resetSpendGuard,
  SPEND_WINDOW_MS,
} from "../src/engines/spend-guard.mjs";
import { callGeminiModel, getPublicApiStatus } from "../src/engines/gemini.mjs";

function makeTempConfigDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-spend-guard-"));
  const cfgPath = path.join(dir, "config.json");
  fs.writeFileSync(
    cfgPath,
    JSON.stringify({ authMode: "vertex_adc", vertexProject: "test-proj", dailySpendLimitTry: 200 }, null, 2),
    "utf8"
  );
  return { dir, cfgPath };
}

test("spend-guard defaults to 200 TL / 24h and tracks rolling spend", () => {
  const { dir, cfgPath } = makeTempConfigDir();
  try {
    const s0 = getSpendStatus(cfgPath);
    assert.equal(s0.limitTry, DEFAULT_DAILY_SPEND_LIMIT_TRY);
    assert.equal(s0.spent24hTry, 0);
    assert.equal(s0.blocked, false);

    const now = Date.now();
    const r1 = assertAndRecordSpend(cfgPath, {
      model: "gemini-nano-banana-3",
      operation: "image",
      now,
      costTryOverride: 120,
    });
    assert.equal(r1.spent24hTry, 120);
    assert.equal(r1.remainingTry, 80);
    assert.equal(r1.blocked, false);

    // Next call exceeding 200 TL must throw SPEND_LIMIT_EXCEEDED and set blocked=true
    assert.throws(
      () =>
        assertAndRecordSpend(cfgPath, {
          model: "veo-3.1-generate-001",
          operation: "video",
          now: now + 1000,
          costTryOverride: 90,
        }),
      (err) => {
        assert.equal(err.code, "SPEND_LIMIT_EXCEEDED");
        assert.match(err.message, /200 TL/);
        assert.match(err.message, /SPEND_LIMIT/);
        return true;
      }
    );

    const s1 = getSpendStatus(cfgPath, { now: now + 2000 });
    assert.equal(s1.blocked, true);
    assert.equal(s1.spent24hTry, 120);

    // After 24h window passes, old events expire and access is unblocked
    const sAfter24h = getSpendStatus(cfgPath, { now: now + SPEND_WINDOW_MS + 1000 });
    assert.equal(sAfter24h.spent24hTry, 0);
    assert.equal(sAfter24h.blocked, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("spend-guard resetSpendGuard clears lock and restores access", () => {
  const { dir, cfgPath } = makeTempConfigDir();
  try {
    const now = Date.now();
    assertAndRecordSpend(cfgPath, { model: "veo-3.1", operation: "video", now, costTryOverride: 195 });
    assert.throws(
      () => assertAndRecordSpend(cfgPath, { model: "veo-3.1", operation: "video", now, costTryOverride: 15 }),
      /SPEND_LIMIT/
    );
    assert.equal(getSpendStatus(cfgPath, { now }).blocked, true);

    const reset = resetSpendGuard(cfgPath);
    assert.equal(reset.blocked, false);
    assert.equal(reset.spent24hTry, 0);

    const rAfter = assertAndRecordSpend(cfgPath, { model: "gemini-nano-banana-3", operation: "image", costTryOverride: 10 });
    assert.equal(rAfter.spent24hTry, 10);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("callGeminiModel blocks before network call when 24h limit is exceeded", async () => {
  const { dir, cfgPath } = makeTempConfigDir();
  try {
    const now = Date.now();
    assertAndRecordSpend(cfgPath, { model: "veo-3.1", operation: "video", now, costTryOverride: 200 });
    const pub = getPublicApiStatus(cfgPath);
    assert.equal(pub.spendStatus.blocked, true);
    assert.equal(pub.configured, false);

    await assert.rejects(
      () =>
        callGeminiModel(
          cfgPath,
          "gemini-nano-banana-3",
          { contents: [{ parts: [{ text: "hello" }] }] },
          5000,
          { config: { baseUrl: "https://generativelanguage.googleapis.com", baseUrlInvalid: false } }
        ),
      (err) => err.code === "SPEND_LIMIT_EXCEEDED"
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
