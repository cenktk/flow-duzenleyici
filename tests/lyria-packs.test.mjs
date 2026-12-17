import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { executeFlowPack, validateStepList, hasPlannedMusicModel, preflightFlowPack } from "../src/engines/workflows.mjs";

const readManifest = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
const registry = readManifest("../src/plaza/registry.json");

for (const id of ["sticker-to-reel", "old-photo-revive", "formfill-title-intro"]) {
  test(`${id} routes the chosen Lyria model to the soundtrack and skips disabled music`, async (t) => {
    const listing = registry.packs.find((item) => item.id === id);
    const folder = listing.builtin ? `workflows/${id}` : `plaza/${listing.packDir}`;
    const pack = {
      ...readManifest(`../src/${folder}/flow.json`),
      source: listing.builtin ? "builtin" : "user",
      valid: true,
    };
    assert.equal(pack.id, id);
    assert.equal(pack.version, listing.version);
    assert.equal(validateStepList(pack.steps), null);
    const model = pack.inputs.find((input) => input.id === "musicModel");
    assert.equal(model.type, "select");
    assert.deepEqual(model.options.map((o) => o.value), ["lyria-3.5", "lyria-4"]);
    for (const [index, price] of ["$0.08", "$0.10"].entries()) {
      const option = model.options[index];
      assert.ok(option.label.includes(price) && option.enLabel.includes(price));
    }

    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-lyria-pack-"));
    t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
    const calls = [];
    const primitives = Object.fromEntries(pack.steps.map(({ action }) => [
      action,
      ({ args, runDir }) => {
        calls.push({ action, args });
        return { path: path.join(runDir, action) };
      },
    ]));
    async function run(inputs) {
      calls.length = 0;
      const rawInputs = { imagePath: path.join(dataDir, "photo.png"), ...inputs };
      const prepared = preflightFlowPack({ pack, dataDir, rawInputs });
      const expectsV4 = hasPlannedMusicModel(pack, prepared, "lyria-4");
      await executeFlowPack({ pack, dataDir, primitives, project: { id: "test" }, rawInputs, prepared });
      assert.equal(expectsV4, calls.some(c => c.action === "audio.music" && c.args.model === "lyria-4"));
      return calls.filter(({ action }) => action === "audio.music").map(({ args }) => args.model);
    }

    assert.deepEqual(await run({}), id === "sticker-to-reel" ? ["lyria-3.5"] : []);
    assert.deepEqual(await run({ addMusic: true }), ["lyria-3.5"]);
    assert.deepEqual(await run({ addMusic: "false", musicModel: "lyria-4" }), []);
    assert.deepEqual(await run({ addMusic: true, musicModel: "lyria-4" }), ["lyria-4"]);
    assert.equal(path.basename(calls.find(({ action }) => action === "timeline.render").args.bgmPath), "audio.music");
    await assert.rejects(run({ addMusic: true, musicModel: "unsupported" }), /musicModel/);
    assert.equal(calls.length, 0, "Invalid model selection must fail before any billable step");
  });
}
