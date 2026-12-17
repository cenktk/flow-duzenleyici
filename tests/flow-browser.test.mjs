import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createFlowBrowser } from "../src/engines/flow-browser.mjs";
import { copyNamedFlowDownload } from "../src/engines/flow-download.mjs";

const projectUrl = "https://flow.google.com/project/aaaaaaaa-bbbb-cccc-dddd-123456789abc";
const mode = "image", title = "A boat", prompt = "Secret draft", projectId = "local-project";
const settings = { projectUrl, mode, details: "Photo, 16:9", credits: 0, count: 1 };
async function check(flow) {
  const {taskId} = await flow.app({action:"browserStart", mode, prompt, projectId, projectUrl});
  const action = (action, extra) => flow.app({ action, taskId, projectId, ...extra });
  const report = (action, extra) => flow.report({action, taskId, ...extra});
  const approve = async () => {
    const { quoteId } = await action("browserStatus");
    return action("browserConfirm", { ...settings, quoteId, prompt });
  };
  return {action, report, approve};
}

test("No timed task for sign-in. A 16-minute queue still permits a fresh price check, never a submission", async () => {
  let clock = Date.now();
  const flow = createFlowBrowser({now:()=>clock});
  await assert.rejects(flow.app({action:"browserStart", prompt:"", mode}), /登录无需创建任务/);
  const {action, report} = await check(flow);
  clock += 16*60_000;
  assert.equal((await action("browserStatus")).phase, "checking");
  assert.throws(()=>report("quote", {...settings, title}));
  assert.equal(report("inspect").phase, "checking");
  assert.equal((await action("browserStatus")).phase, "reading");
  assert.throws(()=>report("claim", settings));
  for (const bad of [projectUrl+"?access=x", projectUrl+"#section", projectUrl.replace("flow.google.com", "flow.google.com.example.org")]) {
    assert.throws(()=>report("quote", {...settings, projectUrl:bad, title}));
  }
  clock += 15*60_000;
  report("quote", {...settings, title});
  assert.equal((await action("browserStatus")).expires, clock + 120000);
  clock += 120001;
  await assert.rejects(action("browserStatus"));
  assert.throws(()=>report("claim", settings));
  const idle = await check(flow);
  clock += 3_600_001;
  assert.throws(()=>idle.report("inspect"));
});

test("The visible quote is mandatory even at zero credits, single-use, expiring and bound to one project and prompt", async () => {
  let clock = Date.now();
  const flow = createFlowBrowser({now:()=>clock});
  const {action, report, approve} = await check(flow);
  assert.ok(!JSON.stringify(report("inspect")).includes(prompt));
  for (const bad of [{count:2}, {credits:-1}, {credits:null}, {mode:"video"}, {projectUrl:projectUrl.replace("cccc","bbbb")}]) {
    assert.throws(()=>report("quote", {...settings, title, ...bad}));
  }
  const quote = report("quote", {...settings,title});
  assert.ok(!quote.quoteId && !quote.prompt);
  assert.throws(()=>report("claim",settings));
  assert.throws(()=>report("browserConfirm", settings));
  const {quoteId} = await action("browserStatus");
  for (const bad of [{quoteId:"expired"}, {prompt:"new"}, {projectId:"another"}, {credits:8}]) {
    await assert.rejects(action("browserConfirm", {...settings, prompt, quoteId, ...bad}));
  }
  await approve();
  await assert.rejects(approve());
  assert.ok(!report("inspect").prompt);
  assert.equal(report("claim", settings).prompt, prompt);
  assert.throws(()=>report("claim", settings));
  assert.throws(()=>report("downloaded",{projectUrl,title,filename:"../A_boat_abcdefgh.png"}));
  await action("browserStop");
  await assert.rejects(action("browserStatus"));
  const next = await check(flow);
  next.report("inspect");
  next.report("quote",{...settings,title});
  clock+=119999;
  await next.approve();
  clock+=2;
  assert.throws(()=>next.report("claim", settings));
});

test("A changed final browser quote invalidates approval permanently. Cancellation and browser failure revoke it too", async () => {
  for (const bad of [{credits:8}, {details:"higher"}, {count:2}, {mode:"video"}, {projectUrl:projectUrl+"#x"}, "stop", "blocked"]) {
    const {report, approve, action} = await check(createFlowBrowser());
    report("inspect");
    report("quote",{...settings,title});
    await approve();
    if (bad === "stop") await action("browserStop");
    else if (bad === "blocked") report("blocked");
    else assert.throws(()=>report("claim", {...settings, ...bad}));
    assert.throws(()=>report("claim", settings));
  }
});

test("Exact fresh download only, no arbitrary paths, older files, symlinks, oversized images or hard links", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"cf-download-test-"));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const filename = "A_boat_0123abcd.png", source = path.join(dir, filename);
  const output = path.join(dir, "copy");
  const copy = extra => copyNamedFlowDownload({title,filename,mode,started:Date.now()-3000,...extra}, output, dir);
  fs.writeFileSync(source,"test bytes");
  for (const extra of [{filename:"../"+filename}, {started: Date.now()+1000}, {mode:"video"}, {title:"Other"}]) {
    assert.throws(()=>copy(extra));
  }
  fs.linkSync(source, path.join(dir,"old"));
  assert.throws(()=>copy());
  fs.unlinkSync(source);
  fs.symlinkSync(path.join(dir,"old"),source);
  assert.throws(()=>copy());
  fs.unlinkSync(source);
  fs.writeFileSync(source,Buffer.alloc(6*1024*1024+1));
  assert.throws(()=>copy());
  assert.ok(!fs.existsSync(output));
});
