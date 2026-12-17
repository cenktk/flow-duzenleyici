import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {buildSync} from "esbuild";

const script=buildSync({entryPoints:["src/ui/flow-studio.ts"],bundle:true,write:false,format:"cjs"}).outputFiles[0].text;
const settle=()=>new Promise(setImmediate);
async function fixture(desktop="mac") {
  const draft={value:"boat"},confirm={},list={},choice={},pause={},calls=[];
  const elements={"[data-read-models]":list,"[data-flow-model]":choice,"[data-pause-tracking]":pause};
  const sandbox={module:{exports:{}},window:{clearTimeout,clearInterval,setTimeout:()=>1,setInterval:()=>2},document:{
    getElementById:id=>id==="flow-draft"?draft:id==="flow-confirm"?confirm:null,
    querySelector:name=>elements[name]||null,querySelectorAll:()=>[]
  }};
  vm.runInNewContext(script,sandbox);
  const conn={connected:true,direct:true,mac:"ready",desktop,linkId:"link"};
  const record=args=>calls.push(JSON.parse(JSON.stringify(args)));
  const panel=sandbox.module.exports.flowStudioPanel({
    canAsk:()=>false,redraw(){},visible:()=>true,project:()=>"p",escape:String,complete:record,
    async call(args){
      record(args);
      if(args.action==="macModels") return {...conn,mode:"image",models:["Nano Banana 3","Nano Banana 2"]};
      if(args.action==="quote") return {...conn,model:args.model,credits:0,quoteId:"q"+calls.length};
      if(args.action==="macBackground") return {running:true};
      return conn;
    }
  });
  panel.begin("image","boat");
  await settle();
  panel.bind();
  return {panel,calls,list,choice,confirm,pause};
}

test("Mac and Windows use the selected model and require a new quote after a change",async()=>{
  for (const os of ["mac","windows"]) {
    const {panel,calls,list,choice,confirm}=await fixture(os);
    list.onclick();
    await settle();
    assert.match(panel.modal("x"),/Nano Banana 2/);
    for(const name of ["Nano Banana 2","Nano Banana 3"]) {
      panel.bind();
      choice.value=name;
      choice.onchange();
      panel.bind();
      confirm.onclick();
      await settle();
      assert.equal(calls.at(-1).action,"quote");
      assert.equal(calls.at(-1).model,name);
    }
    panel.bind();
    confirm.onclick();
    assert.equal(calls.at(-1).action,"generate");
    assert.equal(calls.at(-1).model,"Nano Banana 3");
    assert.equal(calls.at(-1).quoteId,"q4");
  }
});

test("Closing hands off one receipt without the prompt, never a paused or unsupported job",async()=>{
  for (const action of ["close","pause","unsupported"]) {
    const {panel,calls,pause}=await fixture();
    const expires=Date.now()+1_800_000;
    panel.startTracking({linkId:"link",mode:"image",expires,stage:"waiting",tracking:true,canBackground:action!=="unsupported"});
    panel.bind();
    if (action==="pause") pause.onclick();
    panel.close();
    panel.close();
    await settle();
    assert.deepEqual(calls.slice(1),action==="close"?[{action:"macBackground",projectId:"p",linkId:"link",mode:"image",expires}]:[]);
  }
});
