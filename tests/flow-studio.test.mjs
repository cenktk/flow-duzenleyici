import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createFlowStudio } from "../src/engines/flow-studio.mjs";

const manifest=JSON.parse(fs.readFileSync("flow-link/extension/manifest.json","utf8"));
const extensionId=createHash("sha256").update(Buffer.from(manifest.key,"base64")).digest("hex")
  .slice(0,32).replace(/./g, c=>String.fromCharCode(97+parseInt(c,16)));

test("Link requires a tab gesture, has no host access and rejects other native clients",async()=>{
  assert.deepEqual(manifest.permissions,["activeTab","scripting","nativeMessaging"]);
  for (const key of ["host_permissions","optional_host_permissions","content_scripts","externally_connectable"]) {
    assert.equal(manifest[key],undefined);
  }
  const invalid=spawn(process.execPath,["flow-link/host.mjs","chrome-extension://example/"]);
  assert.equal((await once(invalid,"exit"))[0],1);
});

test("Link relay binds a quote to one request and transfers only complete ordered chunks", {
  skip:process.platform==="win32",timeout:16000
},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"cfl-"));
  const dir=path.join(root,"flow-link");
  fs.mkdirSync(dir);
  const host=path.join(dir,"host.mjs");
  fs.copyFileSync("flow-link/host.mjs",host);
  const originals=[];
  const studio=createFlowStudio(root,{receiveOriginal(title,file) {
    originals.push(title);
    fs.writeFileSync(file,"abcdef");
    return {result:Promise.resolve(),cancel(){}};
  }});
  const call=(action,args={},options)=>studio.request({action,...args},options);
  assert.equal((await call("status")).connected,false);
  const child=spawn(process.execPath,[host,"chrome-extension://"+extensionId+"/"]);
  t.after(()=>{child.kill();fs.rmSync(root,{recursive:true,force:true});});
  const linkId="test-tab", modes=[], requests=[];
  function reply(data) {
    const message=Buffer.from(JSON.stringify({linkId,...data}));
    const size=Buffer.alloc(4);
    size.writeUInt32LE(message.length);
    child.stdin.write(size);
    child.stdin.write(message);
  }
  let ready;
  const started=new Promise(resolve=>{ready=resolve});
  let buf=Buffer.alloc(0);
  child.stdout.on("data",chunk=>{
    buf=Buffer.concat([buf,chunk]);
    while (buf.length>=4 && buf.length>=4+buf.readUInt32LE(0)) {
      const end=4+buf.readUInt32LE(0);
      const req=JSON.parse(buf.subarray(4,end).toString());
      buf=buf.subarray(end);
      if (req.ready) { ready(); continue; }
      requests.push(req);
      const {id,action,mode}=req;
      if (action==="cancel") continue;
      if (action==="status" || action==="quote") {
        reply({id,connected:true,title:"Paper boat",images:1,videos:1,mode,credits:8,details:"360p · x1",
          originals:true,firstVideo:"Red boat"});
        continue;
      }
      if (action==="downloadReady") {
        assert.equal(req.linkId,linkId);
        assert.equal(originals.at(-1),"Red boat");
        reply({id,downloaded:true,complete:true});
        continue;
      }
      const response=modes.shift();
      if (response==="original" || response==="wrong-title") {
        reply({id,progress:"original",title:response==="original"?"Red boat":"Other boat"});
        continue;
      }
      if (response==="wait") continue;
      reply({id,total:6,offset:0,chunk:"YWJj"});
      if (response!=="skip") reply({id,total:6,offset:response==="duplicate"?0:3,chunk:"ZGVm"});
      reply({id,complete:true});
    }
  });
  await started;
  const status=await call("status");
  assert.equal(status.title,"Paper boat");
  assert.equal(status.linkId,linkId);
  assert.equal(status.firstVideo,"Red boat");
  const draft={linkId,prompt:"Test prompt",mode:"video",projectId:"demo"};
  let q=await call("quote",draft);
  assert.equal(requests.at(-1).prompt,undefined);
  const confirm=()=>({...draft,quoteId:q.quoteId,credits:q.credits});
  for (const edit of [{projectId:"another"},{mode:"image"},{credits:9},{prompt:"Changed"},{linkId:"next-tab"}]) {
    await assert.rejects(call("generate",{...confirm(),...edit}),/过期/);
    await assert.rejects(call("generate",confirm()),/过期/);
    q=await call("quote",draft);
  }
  let saved=0, temp;
  const save=async(file,mode)=>{
    assert.equal(mode,"video");
    temp=file;
    assert.equal(fs.readFileSync(file,"utf8"),"abcdef");
    return ++saved;
  };
  assert.equal(await call("generate",confirm(),{save}),1);
  assert.equal(fs.existsSync(temp),false);
  await assert.rejects(call("generate",confirm(),{save}),/过期/);
  assert.equal(requests.filter(r=>r.action==="generate").length,1);
  assert.equal(await call("latest",draft,{save}),2);
  for (const type of ["duplicate","skip"]) {
    modes.push(type);
    await assert.rejects(call("latest",draft,{save}),/取回/);
  }
  const explicit={...draft,downloadOriginal:true,videoTitle:"Red boat"};
  modes.push("original");
  assert.equal(await call("latest",explicit,{save}),3);
  assert.deepEqual(originals,["Red boat"]);
  assert.equal(requests.at(-1).action,"downloadReady");
  modes.push("wrong-title");
  await assert.rejects(call("latest",explicit,{save}),/标题/);
  modes.push("original");
  await assert.rejects(call("latest",draft,{save}),/标题/);
  assert.equal(originals.length,1);
  q=await call("quote",draft);
  await assert.rejects(call("generate",{...confirm(),downloadOriginal:true},{save}),/过期/);
  q=await call("quote",explicit);
  modes.push("original");
  assert.equal(await call("generate",{...confirm(),downloadOriginal:true},{save}),4);
  assert.equal(originals.length,2);
  modes.push("wait");
  const abort=new AbortController();
  const pending=call("latest",draft,{save,signal:abort.signal});
  await assert.rejects(call("latest",draft,{save}),/操作/);
  abort.abort();
  await assert.rejects(pending);
  assert.equal(saved,4);
});
