import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import {buildSync} from "esbuild";
import {macDownloads,windowsDownloads} from "../src/engines/flow-windows-downloads.mjs";
import {createWindowsFlowDriver} from "../src/engines/flow-windows.mjs";

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"cf-downloads-"));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const state={chosen:"D:\\Private\\创作",available:true};
  const write=(file,value,mode)=>fs.writeFileSync(file,JSON.stringify(value),{mode});
  const settings=()=>windowsDownloads(root,write,{pick:async()=>state.chosen,check:()=>state.available});
  return {root,state,settings};
}

test("Windows picks a local download folder, remembers it privately, preserves it on cancel and resets",async t=>{
  const {state,settings}=fixture(t);
  const folders=settings();
  const selected={custom:true,name:"创作",drive:"D:"};
  const output=[];
  const driver=createWindowsFlowDriver({folders,
    withClient:op=>op({call:async cmd=>{assert.equal(cmd,"support");return {downloads:"C:\\Downloads"};}}),
    watchOriginal:(title,file,options)=>output.push(options.directory)});
  const watch=()=>driver.watch("Paper boat","output",{mode:"image",directory:"D:\\ignored"});
  await watch();
  assert.deepEqual(await folders.change("windowsPickDownloads"),selected);
  assert.deepEqual(settings().label(),selected);
  assert.equal(settings().resolve(),state.chosen);
  await watch();
  state.chosen=null;
  assert.deepEqual(await folders.change("windowsPickDownloads"),selected);
  state.available=false;
  assert.deepEqual(settings().label(),{custom:true,invalid:true});
  await assert.rejects(watch(),{downloadFolderUnavailable:true,message:/下载文件夹/});
  assert.deepEqual(await folders.change("windowsResetDownloads"),{custom:false});
  assert.equal(settings().resolve(),null);
  await watch();
  assert.deepEqual(output,["C:\\Downloads","D:\\Private\\创作","C:\\Downloads"]);
});

test("Windows rejects unsafe, stale or racing folder changes without leaking paths",async t=>{
  const {state,settings,root}=fixture(t);
  const folders=settings();
  const original=state.chosen;
  await folders.change("windowsPickDownloads");
  for(const value of ["", "D:\\", "D:\\a\\..\\b","D:\\x:stream","\\\\host\\share","\\\\?\\C:\\stuff","D:/tmp","local",undefined]){
    state.chosen=value;
    await assert.rejects(folders.change("windowsPickDownloads"),/下载文件夹/);
    assert.equal(folders.resolve(),original);
  }
  const controller=new AbortController();
  state.chosen="D:\\different";
  const first=folders.change("windowsPickDownloads",controller.signal);
  const second=folders.change("windowsResetDownloads");
  controller.abort();
  await assert.rejects(first,{name:"AbortError"});
  await assert.rejects(second,/完成当前/);
  assert.equal(folders.resolve(),original);
  fs.writeFileSync(path.join(root,"flow-windows-downloads.json"),"{bad json");
  assert.deepEqual(folders.label(),{custom:true,invalid:true});
  assert.throws(()=>folders.resolve(),/下载文件夹/);
  await folders.change("windowsResetDownloads");
  assert.equal(folders.resolve(),null);
});

test("Panel limits the folder picker to direct desktop connections and sends no path",async()=>{
  const {outputFiles}=buildSync({entryPoints:["src/ui/flow-studio.ts"],bundle:true,write:false,format:"cjs"});
  const button={dataset:{downloadAction:"windowsPickDownloads"},isConnected:true};
  const sandbox={module:{exports:{}},window:{clearTimeout},document:{
    getElementById:id=>id==="flow-draft"?{}:null,querySelector:()=>null,querySelectorAll:name=>name==="[data-download-action]"?[button]:[]
  }};
  vm.runInNewContext(outputFiles[0].text,sandbox);
  const calls=[];
  let windows=false;
  const panel=sandbox.module.exports.flowStudioPanel({
    canAsk:()=>false,redraw(){},visible:()=>true,project:()=>"local",escape:v=>v.replaceAll("&","&amp;"),
    async call(args){
      calls.push(JSON.parse(JSON.stringify(args)));
      if(args.action==="status")return {connected:true,direct:true,mac:"ready",desktop:windows?"windows":"mac",linkId:"a",downloads:{custom:false}};
      return {downloads:args.action==="windowsPickDownloads"?{custom:true,name:"A&B"}:{custom:false}};
    }
  });
  await panel.refresh();
  assert.match(panel.modal("x"),/macPickDownloads/);
  windows=true;
  await panel.refresh();
  assert.match(panel.modal("x"),/Windows Downloads/);
  panel.bind();
  button.onclick();
  await new Promise(setImmediate);
  assert.match(panel.modal("x"),/A&amp;B/);
  assert.match(panel.modal("x"),/windowsResetDownloads/);
  button.dataset.downloadAction="windowsResetDownloads";
  button.onclick();
  await new Promise(setImmediate);
  assert.doesNotMatch(panel.modal("x"),/windowsResetDownloads/);
  assert.deepEqual(calls.slice(2),[{action:"windowsPickDownloads"},{action:"windowsResetDownloads"}]);
});

test("Windows recovery explains folder and timeout failures and only refreshes the existing job",async()=>{
  const {outputFiles}=buildSync({entryPoints:["src/ui/flow-studio.ts"],bundle:true,write:false,format:"cjs"});
  const sandbox={module:{exports:{}},window:{clearTimeout},document:{querySelector:()=>null,getElementById:()=>null}};
  vm.runInNewContext(outputFiles[0].text,sandbox);
  const calls=[];
  const panel=sandbox.module.exports.flowStudioPanel({
    canAsk:()=>false,redraw(){},visible:()=>true,project:()=>"local",escape:v=>v,
    async call({action}){
      calls.push(action);
      return {connected:false,mac:"ready",desktop:"windows",linkId:"a",downloads:{custom:false},
        recovery:{mode:"image"},attempted:true,reviewUntil:Date.now()+86400000};
    }
  });
  panel.begin("image");
  await new Promise(setImmediate);
  for(const [issue,text] of [["folder",/No download started/],["timeout",/60 seconds/]]){
    panel.recover(false,"private system details",true,issue);
    await new Promise(setImmediate);
    const view=panel.modal("x");
    assert.match(view,text);
    assert.match(view,/windowsPickDownloads/);
    assert.match(view,/data-recover/);
    assert.doesNotMatch(view,/private system details|data-resume-tracking/);
  }
  assert.deepEqual(calls,["status","status","status"]);
});

test("Mac chooser preserves the last selection on cancel and never follows a replacement symlink",async t=>{
  const {root}=fixture(t);
  const local=fs.realpathSync(root);
  const folder=path.join(local,"下载 2");
  fs.mkdirSync(folder);
  let pick=folder;
  const settings=()=>macDownloads(root,(file,v,mode)=>fs.writeFileSync(file,JSON.stringify(v),{mode}),{pick:async()=>pick});
  assert.deepEqual(await settings().change("macPickDownloads"),{custom:true,name:"下载 2"});
  assert.equal(settings().resolve(),folder);
  pick=null;
  await settings().change("macPickDownloads");
  for (pick of ["/","/a/../b","relative","//volume/name",folder+"\n"]) await assert.rejects(settings().change("macPickDownloads"));
  fs.renameSync(folder,folder+"-old");
  fs.symlinkSync(folder+"-old",folder,"dir");
  assert.throws(()=>settings().resolve(),/下载文件夹/);
  await settings().change("macResetDownloads");
  assert.equal(settings().resolve(),null);
});

test("Same-name folders on different Windows drives remain distinguishable without parent names",async t=>{
  const {state,settings}=fixture(t);
  for(const drive of ["C:","D:"]){
    state.chosen=drive+"\\Private\\Downloads";
    assert.deepEqual(await settings().change("windowsPickDownloads"),{custom:true,drive,name:"Downloads"});
  }
});

test("Folder preflight checks only the folder and fails closed on a missing location or a file",async t=>{
  const {root}=fixture(t);
  const {checkDownloadFolder}=await import("../src/engines/flow-windows-downloads.mjs");
  const file=path.join(root,"example");
  assert.equal(checkDownloadFolder(root),root);
  assert.throws(()=>checkDownloadFolder(file),{downloadFolderUnavailable:true});
  fs.writeFileSync(file,"no");
  assert.throws(()=>checkDownloadFolder(file),{downloadFolderUnavailable:true});
});
