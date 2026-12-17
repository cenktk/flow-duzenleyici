import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createMacFlow} from "../src/engines/flow-mac.mjs";

function fixture(mode="image",preflight) {
  let now=100;
  const ref={title:"Lake",url:"https://flow.google.com/project/00000000-0000-0000-0000-000000000001"};
  const before=[{mode,title:"Red boat"}], items=[{mode,title:"Green boat"},...before];
  const events=[], progress=[], credits=mode==="image"?0:8;
  const state={ref,items:before,pending:0,waits:0};
  const run=async q=>{
    events.push(q.op);
    if(q.op==="support")return {mac:"ready"};
    if(q.op==="find" && state.missing)return {missing:true};
    if(q.op==="window"){
      return {target:{window:"reopened",pid:123,source:"host"}};
    }
    if(q.op==="background")return {done:true};
    if(q.op==="follow"){
      assert.equal(q.target.window,"reopened");
      assert.equal(q.url,ref.url);
      assert.equal(q.created,false);
      if(!state.loaded){state.loaded=true;return {waiting:true};}
      return {ref:state.ref,items:state.items,pending:0};
    }
    if(q.op==="connect" || q.op==="find")return {ref:state.ref,items:state.items,pending:state.pending};
    assert.deepEqual(q.ref,ref);
    switch(q.op){
      case "status":return {items:state.items};
      case "quote":return {credits,settings:["16:9"],details:"one"};
      case "submit":
        assert.equal(q.expected.credits,credits);
        assert.equal(q.prompt,"boat");
        return {submitted:true,items:before};
      case "wait":
        if(state.losses>0){
          state.losses--;
          throw Object.assign(new Error("interrupted"),{macCode:state.lossCode||"CLOSED"});
        }
        if(state.closed)throw new Error("changed");
        if(!state.waits++)return {items:before,percent:19,pending:1};
        return {items:state.next||items,pending:0};
      case "download":
        assert.equal(q.title,items[0].title);
        assert.equal(q.mode,mode);
        return {downloaded:true};
      default:throw Error(q.op);
    }
  };
  const watch=(title,file,opts)=>{
    assert.equal(title,items[0].title);
    assert.equal(opts.mode,mode);
    events.push("watch");
    fs.writeFileSync(file,"original");
    state.file=file;
    return {result:Promise.resolve(),cancel:()=>events.push("stop")};
  };
  const service=createMacFlow({run,watch,preflight,sleep:async()=>{},now:()=>now,open:async (settings,url,background)=>{
    if(url){assert.equal(url,ref.url);assert.equal(background,true);}
    events.push(settings?"settings":"open");
  }});
  const request=args=>service.request(args,{
    progress:(_n,_d,message)=>progress.push(message),
    save:async (file,m)=>{
      assert.equal(fs.readFileSync(file,"utf8"),"original");
      events.push("saved");
      return m;
    }
  });
  const prepare=async()=>{
    const {linkId}=await request({action:"macConnect"});
    const args={linkId,mode,projectId:"local",prompt:"boat"};
    const {quoteId,credits}=await request({...args,action:"quote"});
    return {...args,action:"generate",quoteId,credits};
  };
  return {service,prepare,request,events,progress,state,items,ref,expire:()=>now+=120000};
}

for(const mode of ["image","video"])test("Mac "+mode+" waits for a stable result and imports the original exactly once",async()=>{
  const {prepare,request,events,progress,state}=fixture(mode);
  const approved=await prepare();
  assert.equal(await request(approved),mode);
  assert.equal(fs.existsSync(state.file),false);
  assert.ok(progress.some(s=>s.includes("19%")));
  await assert.rejects(request(approved));
  assert.deepEqual(events,["connect","quote","status","submit","wait","wait","wait","watch","download","saved","stop"]);
});

test("Mac quotes bind prompt, price, project, mode, connection and expiry",async()=>{
  for(const bad of [{prompt:"changed"},{credits:7},{mode:"image"},{quoteId:"old"},{projectId:"other"},{linkId:"another"},{}]){
    const {prepare,request,events,expire}=fixture("video");
    const approved=await prepare();
    if(!Object.keys(bad).length)expire();
    await assert.rejects(request({...approved,...bad}));
    assert.ok(!events.includes("submit"));
  }
});

test("A closed Chrome window can only reconnect to a unique, completed result in the original project",async()=>{
  const {prepare,request,events,state,items,ref}=fixture();
  const approved=await prepare();
  state.closed=true;
  await assert.rejects(request(approved),{code:"FLOW_RECOVER"});
  const recover={action:"macRecover",projectId:approved.projectId,mode:approved.mode,linkId:approved.linkId};
  await assert.rejects(request({...recover,projectId:"other"}));
  await assert.rejects(request(recover));
  state.items=items;
  state.ref={...ref,url:ref.url.replace(/1$/,"2")};
  await assert.rejects(request(recover));
  state.ref=ref;
  state.pending=1;
  await assert.rejects(request(recover));
  state.pending=0;
  state.items=[...items,{mode:"image",title:"Other"}];
  await assert.rejects(request(recover));
  state.items=items;
  const result=await request(recover);
  assert.equal(result.firstImage,"Green boat");
  assert.notEqual(result.linkId,recover.linkId);
  assert.ok(!events.includes("watch"));
  const latest={...recover,action:"latest",linkId:result.linkId};
  await assert.rejects(request({...latest,mediaTitle:"Red boat"}));
  assert.equal(await request({...latest,mediaTitle:result.firstImage}),"image");
  await assert.rejects(request(approved));
  await assert.rejects(request(recover));
  assert.equal(events.filter(op=>op==="submit").length,1);
  assert.equal(events.filter(op=>op==="download").length,1);
});

test("A missing window during recovery opens only the original URL and waits for that same document",async()=>{
  const {prepare,request,events,state,items}=fixture("video");
  const approved=await prepare();
  state.closed=true;
  await assert.rejects(request(approved),{code:"FLOW_RECOVER"});
  state.missing=true;
  state.items=items;
  const recover={action:"macRecover",projectId:approved.projectId,mode:approved.mode,linkId:approved.linkId};
  const restored=await request(recover);
  assert.equal(restored.firstVideo,"Green boat");
  assert.deepEqual(events.slice(-6),["find","window","open","background","follow","follow"]);
  assert.equal(events.filter(e=>e==="submit").length,1);
  assert.ok(!events.includes("download"));
  await assert.rejects(request(recover));
});

for(const mode of ["image","video"])test("Mac "+mode+" tracks a submitted job through one window loss without a second submit",async()=>{
  const {prepare,request,events,state,progress}=fixture(mode);
  const approved=await prepare();
  state.losses=1;
  state.missing=true;
  assert.equal(await request(approved),mode);
  assert.ok(progress.some(s=>s.includes("不会重复生成")));
  for(const op of ["submit","window","open","download","saved"])assert.equal(events.filter(e=>e===op).length,1);
  await assert.rejects(request(approved));
});

test("A tab switch, second close, ambiguous or incomplete library never auto-imports or resubmits",async()=>{
  for(const scenario of ["changed","again","more","partial","wrong project","wrong title"]){
    const {prepare,request,events,state,items,ref}=fixture();
    const approved=await prepare();
    state.losses=scenario==="again"?2:1;
    if(scenario==="changed")state.lossCode="CHANGED";
    if(scenario==="more")state.next=[...items,{mode:"video",title:"Other"}];
    if(scenario==="partial")state.next=[items[0]];
    if(scenario==="wrong project")state.ref={...ref,url:ref.url.replace(/1$/,"2")};
    if(scenario==="wrong title")state.ref={...ref,title:"Unrelated"};
    state.missing=true;
    await assert.rejects(request(approved),{code:"FLOW_RECOVER"});
    assert.equal(events.filter(e=>e==="open").length,scenario==="changed"?0:1);
    assert.equal(events.filter(e=>e==="submit").length,1);
    assert.ok(!events.includes("download"));
  }
});

test("Multiple new tiles, changed modes, and interrupted waits never trigger downloads or resubmissions",async()=>{
  for(const next of [[{mode:"image",title:"One"},{mode:"image",title:"Two"}],[{mode:"video",title:"One"}],[]]){
    const {prepare,request,state,events}=fixture();
    state.next=next;
    const approved=await prepare();
    await assert.rejects(request(approved),{code:"FLOW_RECOVER"});
    await assert.rejects(request(approved));
    assert.equal(events.filter(op=>op==="submit").length,1);
    assert.ok(!events.includes("watch"));
  }
});

test("Opening login and settings never connects or generates. Disconnect invalidates a quote",async()=>{
  const {prepare,request,events,service}=fixture();
  await request({action:"macOpen"});
  await request({action:"macPermission"});
  assert.deepEqual(events,["open","settings"]);
  const approval=await prepare();
  await request({action:"disconnect",linkId:approval.linkId});
  assert.equal(service.active(),false);
  await assert.rejects(request(approval));
  assert.ok(!events.includes("submit"));
});

for(const mode of ["image","video"])test("A user can select an older "+mode+" but never an ambiguous or moved item",async()=>{
  const {request,events,state,items}=fixture(mode);
  const other={mode,title:"Newest boat"};
  state.items=[other,...items,{mode,title:"Red_boat"},{mode,title:"not/a/file"}];
  const connected=await request({action:"macConnect"});
  assert.deepEqual(connected.library[mode],[{index:0,title:"Newest boat"},{index:1,title:"Green boat"}]);
  const args={action:"latest",mode,linkId:connected.linkId,mediaTitle:"Green boat",mediaIndex:1};
  await assert.rejects(request({...args,mediaIndex:0}));
  await assert.rejects(request({...args,mediaIndex:2,mediaTitle:"Red boat"}));
  state.items=items;
  await assert.rejects(request(args));
  state.items=[other,...items,items[0]];
  await assert.rejects(request(args));
  assert.ok(!events.includes("watch"));
  state.items=[other,...items];
  assert.equal(await request(args),mode);
  assert.equal(events.filter(x=>x==="download").length,1);
  assert.ok(!events.includes("quote") && !events.includes("submit"));
});

test("A different model, even at the same cost, invalidates the one-shot approval",async()=>{
  const {prepare,request,events}=fixture();
  const q=await prepare();
  const args={...q,action:"quote",model:"Nano Banana 2"};
  const {quoteId}=await request(args);
  await assert.rejects(request({...q,quoteId,model:"Nano Banana 3"}),{macCode:"CHANGED"});
  await assert.rejects(request({...q,quoteId,model:"Nano Banana 2"}),{macCode:"CHANGED"});
  await assert.rejects(request({...args,model:"Veo 3.1"}),{macCode:"MODEL"});
  assert.ok(!events.includes("submit"));
});

for(const mode of ["image","video"]) test(mode+" folder check fails before receipt or submission and consumes approval",async()=>{
  const {request,prepare,events}=fixture(mode,async()=>{throw new Error("folder unavailable");});
  const args=await prepare();
  await assert.rejects(request(args),/folder unavailable/);
  await assert.rejects(request(args),{macCode:"CHANGED"});
  assert.ok(!events.includes("submit"));
});
