import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {accountBook} from "../src/engines/flow-account-book.mjs";
import {createMacFlow} from "../src/engines/flow-mac.mjs";
import {macProjectBookmark} from "../src/engines/flow-mac-start.mjs";
import {macReceipt} from "../src/engines/flow-receipt.mjs";

test("Mac 0.3.4/0.3.5 upgrade preserves a failed import and matches only its original account, project and video", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-upgrade-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));

  // Freeze the old on-disk formats independently of today's writers. A round
  // trip through the current writers would miss an incompatible schema change.
  const hash = text => createHash("sha256").update(text).digest("hex");
  const id = "11111111-1111-4111-8111-111111111111";
  const url = "https://flow.google.com/u/6/project/" + id;
  const owner = {key:hash("alice@example.invalid"), label:"a…e@example.invalid", url};
  const submitted = 1_700_000_000_000;
  const pending = {
    id:"mac-22222222-2222-4222-8222-222222222222", url, mode:"video",
    projectHash:hash('["project","local-editor"]'), titleHash:hash('["title","Paper boats"]'),
    beforeHashes:[hash('["video","Blue boat"]')], expires:submitted + 1_800_000,
    uncertain:false, mediaHash:hash('["video","Red boat"]'), attempt:1, accountHash:owner.key
  };
  const files = {
    "flow-accounts.json":[owner],
    "flow-project.json":{id,slot:"6"},
    "flow-pending.json":pending
  };
  const encode = value => JSON.stringify(value,null,2) + "\n";
  for (const [name,value] of Object.entries(files))
    fs.writeFileSync(path.join(dir,name), encode(value), {mode:0o600});

  const deny = () => assert.fail("Checking a previous release's receipt must be read-only");
  const book = accountBook(dir,deny);
  const bookmark = macProjectBookmark(dir,deny);
  assert.deepEqual(book.list(), [owner]);
  assert.equal(bookmark.read(), url);

  const ref = {pid:100, window:"a", doc:"b", title:"Paper boats", url};
  const items = ["Newer boat","Red boat","Blue boat"].map(title => ({mode:"video",title}));
  let email = "bob@example.invalid";
  const operations = [];
  const service = createMacFlow({
    book, bookmark, receipt:macReceipt(dir,deny), now:() => submitted + 86_400_000,
    open:deny, watch:deny,
    run:async request => {
      operations.push(request.op);
      if (request.op==="find") {
        assert.equal(request.url, url);
        return {ref,items};
      }
      if (request.op==="account") return {ref,items,account:{email}};
      deny();
    }
  });
  const call = (action,projectId="local-editor") =>
    service.request({action,projectId,linkId:pending.id,mode:pending.mode});
  const status = await call("status");
  assert.equal(status.linkId, pending.id);
  assert.equal(status.attempted, true);
  assert.equal(status.reviewUntil, submitted + 7 * 86_400_000);
  assert.equal(status.recovery.otherProject, false);
  assert.equal((await call("status","another-editor")).recovery.otherProject, true);
  await assert.rejects(call("macReview","another-editor"), {macCode:"RESUME"});
  await assert.rejects(call("generate"), {macCode:"REVIEW"});
  await assert.rejects(call("macReview"), {macCode:"ACCOUNT"});
  email = "alice@example.invalid";
  const {review} = await call("macReview");
  assert.deepEqual(review.items,[{index:1,title:"Red boat"}]);
  assert.deepEqual(operations,["find","account","find","account"]);
  for (const [name,value] of Object.entries(files))
    assert.equal(fs.readFileSync(path.join(dir,name),"utf8"),encode(value),name);
});
