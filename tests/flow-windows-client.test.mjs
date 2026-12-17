import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {windowsClient} from "../src/engines/flow-windows-client.mjs";
import {createWindowsFlowDriver} from "../src/engines/flow-windows.mjs";
import {createMacFlow} from "../src/engines/flow-mac.mjs";

function echoClient(code,timeout=6000){
  const helper="C:\\Craft Flow\\dist\\windows\\flow-ui.exe";
  const start=(file,args,options)=>{
    assert.equal(file,helper);
    assert.deepEqual(args,["--stdio"]);
    assert.ok(options.windowsHide);
    assert.equal(options.env.GEMINI_API_KEY,undefined);
    assert.equal(options.env.NODE_OPTIONS,undefined);
    return spawn(process.execPath,["-e",code],options);
  };
  return windowsClient({helper,start,timeout});
}

test("Windows pipe serializes one command per line, including empty fields, Unicode and prompt line breaks",async()=>{
  const client=echoClient(`
    const lines=require("node:readline").createInterface({input:process.stdin});
    lines.on("line",line=>{
      const [cmd,...fields]=line.split("\\t");
      if(!fields.every(f=>/^(?:[0-9a-f]{2})*$/.test(f)))process.exit(2);
      const response=JSON.stringify({cmd,args:fields.map(f=>Buffer.from(f,"hex").toString())});
      process.stdout.write(response.slice(0,7));
      setTimeout(()=>process.stdout.write(response.slice(7)+"\\r\\n"),5);
    });`);
  await client(async({call})=>{
    const args=["123","HWND","doc","https://flow.google.com/","input","set","纸船\n\t试验 ⛵"];
    assert.deepEqual(await call("action",...args),{cmd:"action",args});
    assert.deepEqual(await call("show",123,"abc",""),{cmd:"show",args:["123","abc",""]});
    assert.throws(()=>call("not-a-command"));
  });
});

test("Disconnected, malformed, stalled and aborted UIA processes return no usable answer",async()=>{
  for(const code of ['process.exit(1)','console.log("garbage")','console.log("{}\\n{}")','console.log("a".repeat(2200000))']){
    await assert.rejects(echoClient(code)(({call})=>call("support")));
  }
  const stalled=echoClient("process.stdin.resume()",150);
  await assert.rejects(stalled(({call})=>call("support")));
  const gate=new AbortController();
  const request=stalled(({call})=>call("windows"),gate.signal);
  gate.abort();
  await assert.rejects(request,{name:"AbortError"});
});

test("Opening a Windows login creates only one labeled window and never inspects sign-in pages",async()=>{
  const commands=[];
  const jobs={
    support:{mac:"ready",downloads:"D:\\Downloads"},
    open:{target:{pid:15,window:"1"}},
    windows:{windows:[]},
    exists:{exists:true}
  };
  const withClient=async f=>f({call:async (cmd,...args)=>{
    commands.push([cmd,...args]);
    if(!jobs[cmd])throw Error("unexpected");
    return jobs[cmd];
  }});
  const driver=createWindowsFlowDriver({withClient});
  const service=createMacFlow({...driver,book:{list:()=>[]}});
  const start=await service.request({action:"macStart"});
  const follow=await service.request({action:"macPoll",taskId:start.taskId});
  assert.equal(follow.stage,"waiting");
  assert.deepEqual(commands,[["open","https://flow.google.com/"],["windows"],["exists",15,"1"]]);
  await service.request({action:"macStop",taskId:start.taskId});
  await assert.rejects(driver.open(false,"https://not-flow.example.invalid/"),{macCode:"CHANGED"});
  assert.equal(commands.length,3);
});

test("Only a verified Flow project is accepted, even if an unrelated tab has a plausible title",async()=>{
  const row={pid:13,window:"1",doc:"12",front:true,minimized:false};
  const commands=[];
  const withClient=async f=>f({call:async cmd=>{
    commands.push(cmd);
    return {windows:[row]};
  }});
  const {run}=createWindowsFlowDriver({withClient});
  for(const url of ["https://accounts.google.com/","https://flow.google.com.not-flow.invalid/","file:///fake",
    "https://flow.google.com/project/"+("0".repeat(36)),"https://flow.google.com/u/02/project/00000000-0000-4000-8000-000000000000"]){
    row.url=url;
    await assert.rejects(run({op:"connect",frontOnly:true}),{macCode:"CONNECT"});
  }
  assert.ok(commands.every(v=>v==="windows"));
});
