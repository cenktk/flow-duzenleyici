// npm test runs this on machines with Chrome and Python Playwright.
// Run python3 scripts/verify-flow-first-run.py [release.zip] to require it.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createInterface} from "node:readline";
import {fileURLToPath} from "node:url";
import {createMacFlow} from "../src/engines/flow-mac.mjs";
import {STUDIO_MODULES} from "../src/engines/registry.mjs";

if (process.argv[2] === "--driver") {
  await drive();
} else {
  const {test} = await import("node:test");
  test("Offline built UI → Mac Flow first sign-in, resume and credit confirmation", t => {
    const result = spawnSync("python3", ["scripts/verify-flow-first-run.py", "--if-available"], {
      cwd:fileURLToPath(new URL("../", import.meta.url)), encoding:"utf8", timeout:120_000,
      env:{...process.env, CRAFT_FLOW_TEST_NODE:process.execPath}
    });
    if (result.error?.code === "ENOENT" || result.status === 77)
      return t.skip(result.stderr?.trim() || "Python 3 is not installed");
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}

// Only this process emulates macOS and the website. Exercise the real
// onboarding, quote and confirmation state machines, including task IDs.
async function drive() {
  const target = {pid:42, window:"fixture"};
  const alternate = {...target, window:"other-profile"};
  let expected = target, canSwitch = false;
  const homeDoc = () => expected.window + (site === "changedHome" ? "-changed" : "-home");
  const url = "https://flow.google.com/project/11111111-1111-1111-1111-111111111111";
  const blank = {ref:{...target, url, doc:"project", title:"Test studio"}, items:[], pending:0};
  const log = {actions:[], ops:[], opened:[], submitted:[]};
  let now = 0, mac = "chrome", site = "waiting", saved = "", configured = false;
  const bookmark = {read:()=>saved, save:value=>{saved=value;}};
  const open = async (settings, page) => log.opened.push(settings ? "permissions" : page);
  const run = async q => {
    log.ops.push(q.op);
    if (q.target) assert.deepEqual(q.target, expected);
    switch(q.op) {
      case "support": return {mac};
      case "window": expected = target; return {target};
      case "useWindow":
        if (!canSwitch) throw Object.assign(new Error("Not the Flow home page"), {macCode:"CONNECT"});
        expected = alternate;
        return {target:alternate};
      case "show": return {shown:false};
      case "connect":
        assert.equal(q.frontOnly, true);
        if (site !== "foreground") throw Object.assign(new Error("No foreground library"), {macCode:"CONNECT"});
        return {...blank, ref:{...blank.ref, url:url.slice(0, -1)+"2", window:"another", title:"Another studio"}};
      case "follow":
        if (site === "closed") throw Object.assign(new Error("Window closed"), {macCode:"WINDOW"});
        if (site === "welcome") return {waiting:true, welcome:true};
        if (site === "home" || site === "changedHome") return {homeDoc:homeDoc()};
        if (site === "project") return {...blank, ref:{...blank.ref,...expected}};
        return {waiting:true};
      case "new":
        assert.equal(q.homeDoc, homeDoc());
        if (canSwitch) assert.deepEqual(q.target, alternate);
        return {created:true};
      case "find":
        assert.equal(q.url, url);
        return {missing:true};
      case "status": return {items:[], pending:0};
      case "quote":
        return q.mode === "video" ? {credits:8, details:"Omni 1.2 Flash", settings:["16:9"]}
          : {credits:0, details:"Nano Banana 3", settings:["1:1"]};
      case "submit":
        log.submitted.push({mode:q.mode, prompt:q.prompt, credits:q.expected.credits});
        // Simulate a lost acknowledgement. Even a free generation has to
        // require confirmation and must not be retried automatically.
        throw Object.assign(new Error("Fixture interrupted"), {macCode:"UNCERTAIN"});
      default: throw new Error("Unexpected Mac command: " + q.op);
    }
  };
  const start = () => createMacFlow({run, open, now:()=>now, bookmark, watch:()=>assert.fail("download")});
  let flow = start();
  async function respond({command, name, args}) {
    switch (command) {
      case "mac": mac = args; return true;
      case "site": site = args; return true;
      case "allowSwitch": canSwitch = true; return true;
      case "delay": now += 20_000; return true;
      case "expire": now += 300_001; return true;
      case "newUser":
        canSwitch = false;
        expected = target;
        configured = false;
        site = "waiting";
        saved = "";
        flow = start();
        return true;
      case "restart":
        configured = true;
        flow = start();
        return true;
      case "log": return {...log, saved};
      case "call": break;
      default: throw new Error("Unexpected test command: " + command);
    }
    if (name === "studio_bootstrap") return {modules:STUDIO_MODULES, apiStatus:{configured,source:configured?"env":"none"}};
    if (name === "studio_google_account" && args.action === "status") return {state:"not_configured"};
    if (name === "studio_check_rev") return {changed:false};
    assert.equal(name, "studio_google_flow");
    log.actions.push(args.action);
    try {
      const result = await flow.request(args);
      // The first-run UI must check status even if the host dropped the
      // response AFTER the single New Project action had already succeeded.
      if (args.action === "macCreate")
        return {isError:true, content:[{type:"text", text:"Lost project response"}]};
      return result;
    } catch (e) {
      if (e.code !== "FLOW_UNCERTAIN" && !(["macSelect","macUseWindow"].includes(args.action) && e.macCode === "CONNECT")) throw e;
      return {isError:true, structuredContent:{errorCode:e.code}, content:[{type:"text", text:e.message}]};
    }
  }
  for await (const line of createInterface({input:process.stdin})) {
    try {
      console.log(JSON.stringify({value:await respond(JSON.parse(line))}));
    } catch (e) {
      console.log(JSON.stringify({error:e.stack}));
    }
  }
}
