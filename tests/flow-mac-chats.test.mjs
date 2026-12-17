import test from "node:test";
import assert from "node:assert/strict";
import {macScript} from "../src/engines/flow-mac-ui.mjs";
import {controls} from "../src/engines/flow-controls.mjs";

// Run the shipped JXA logic against an in-memory accessibility tree. No native
// calls, browser access or network requests. The simulated app stays in front.
function fixture({picker=false,zh=false,tw=false,chrome159=false,labels={}}={}){
  const array=items=>({count:items.length,objectAtIndex:i=>items[i]});
  let next=0;
  const make=(role,name,props={})=>({id:++next,AXRole:role,AXTitle:name,AXEnabled:true,...props});
  const button=name=>make("AXButton",name);
  const radio=name=>make("AXRadioButton",name,{AXValue:1});
  const title="Paper boats";
  const doc=make("AXWebArea","Google Flow - "+title,{AXURL:{absoluteString:"https://flow.google.com/project/50147ca3-7ddf-4e5c-bd4f-d7e453266464"}});
  const win=make("AXWindow",doc.AXTitle,{AXChildren:array([doc])});
  const newWindow=make("AXMenuItem","New Window");
  const menu=make("AXMenu","",{AXChildren:array([newWindow])});
  const file=make("AXMenuBarItem","File",{AXChildren:array([menu])});
  const app={AXWindows:array([win]),AXMenuBar:make("AXMenuBar","",{AXChildren:array([file])})};
  const browser={active:true,bundleURL:{path:"Chrome"},processIdentifier:100,activationPolicy:0};
  const input=make("AXTextArea","",{AXValue:""});
  const start=button("Start generation"),settings=button("Settings trigger"),family=button("Select model family");
  const s={title,doc,input,win,kind:"chat",events:[],credits:0,hints:[],delays:[],
    documents(...docs){win.AXChildren=array(docs);},
    windows(...wins){app.AXWindows=array(wins);},
    window:name=>make("AXWindow",name)};
  if(tw){
    doc.AXTitle=win.AXTitle="Google Flow："+title;
    file.AXTitle="檔案";
    newWindow.AXTitle="開新視窗";
  }
  if(chrome159)input.AXValue="\n";
  const tree=()=>{
    input.AXTitle=s.kind==="chat"?"Describe your goal, @ to add media, / for direct prompting":"Describe the "+s.kind;
    start.AXEnabled=!!input.AXValue?.trim();
    const controls=[make("AXLink","All media"),make("AXLink","Chats"),
      make("AXHeading","All media",{AXValue:2}),make("AXHeading","Yesterday",{AXValue:2}),input,start];
    if(s.notice)controls.push(make("AXStaticText","",{AXValue:s.notice}));
    if(s.retry)controls.push(button(s.retry));
    if(s.kind==="chat")controls.push(button("Agent settings, Standard"));
    else controls.push(button("Remove command"),settings);
    const video=s.kind==="video";
    if(s.settings){
      controls.push(family,radio("x1"),make("AXLink",s.priceText ?? s.credits+" credits"));
      if(video)controls.push(radio("16:9"),radio("360p 360p generates faster at lower resolution"),make("AXStaticText","",{AXValue:"8 Sec"}));
      else controls.push(button("Aspect ratio: 16:9"),radio("2k"));
      if(s.menu){controls.push(make("AXMenuItem",video?"Omni 1.2 Flash":"🍌 Nano Banana 3")); for(const m of s.models||[])controls.push(make("AXMenuItem",m));}
    }
    if(picker && s.kind==="chat" && input.AXValue?.trim()==="/" && !s.noMenu){
      const option=(cmd,en,cn,trad)=>{
        const text=cmd+" "+(tw?trad:zh?cn:en);
        return chrome159?make("AXStaticText","",{AXValue:text}):make("AXListBoxOption",text);
      };
      const choices=[option("/image","Generate an image directly","直接生成图片","直接生成圖片"),
        option("/video","Generate a video directly","直接生成视频","直接生成影片")];
      if(s.ambiguous)choices.push(choices[0]);
      if(chrome159)controls.push(button(tw?"清除提示詞":"Clear prompt"));
      if(s.outsideList)controls.push(...choices);
      else controls.push(make("AXList",zh||tw?"指令":"Commands",{AXChildren:array(choices)}));
    }
    if(tw)for(const c of controls)c.AXTitle=({"All media":"所有媒體","Chats":"對話",
      "Describe your goal, @ to add media, / for direct prompting":"請說明目標，輸入 @ 可新增媒體，輸入 / 可直接輸入提示詞",
      "Describe the image":"描述圖片","Describe the video":"請說明影片","Agent settings, Standard":"智慧代理設定",
      "Remove command":"刪除指令","Settings trigger":"生成設定","Start generation":"開始生成",
      "Select model family":"選擇模型系列","Aspect ratio: 16:9":"長寬比：16:9",...labels})[c.AXTitle]||c.AXTitle;
    if(zh)for(const c of controls)c.AXTitle=({"All media":"所有媒体","Chats":"聊天",
      "Describe your goal, @ to add media, / for direct prompting":"描述目标，@ 添加媒体，/ 直接输入提示词",
      "Describe the image":"描述图片","Describe the video":"描述视频","Agent settings, Standard":"智能体设置，标准",
      "Remove command":"移除指令","Settings trigger":"生成设置","Start generation":"开始生成"})[c.AXTitle]||c.AXTitle;
    return array(controls);
  };
  const $=Object.assign(v=>v,{
    NSWorkspace:{sharedWorkspace:{URLForApplicationWithBundleIdentifier:()=>browser.bundleURL}},
    NSRunningApplication:{runningApplicationsWithBundleIdentifier:id=>array(id==="com.google.Chrome"?[browser]:[])},
    kCFBooleanTrue:true, AXIsProcessTrusted:()=>!s.untrusted, AXUIElementCreateApplication:()=>app,CFHash:e=>e.id,
    AXUIElementCopyAttributeValue(e,k,r){
      const value=e===doc && k==="AXChildren"?tree():e[k];
      if(value===undefined)return 1;
      r[0]=value;return 0;
    },
    AXUIElementPerformAction(e){
      s.events.push(e.AXTitle||e.AXValue);
      if(e===newWindow)s.onOpen();
      else if(e.AXRole==="AXListBoxOption" || e.AXRole==="AXStaticText"){
        s.kind=(e.AXTitle||e.AXValue).startsWith("/image")?"image":"video";
        input.AXValue=chrome159?"\n":"";
      }
      else if(["Remove command","移除指令","刪除指令"].includes(e.AXTitle))s.kind="chat";
      else if(e===settings)s.settings=!s.settings;
      else if(e===family)s.menu=!s.menu;
      else if(e.AXRole==="AXMenuItem")s.menu=false;
      else assert.equal(e,start);
      return 0;
    },
    AXUIElementSetAttributeValue(e,k,str){
      if(e===app){
        s.hints.push([k,str]);
        if(k===s.unsupported)throw Error("unsupported attribute");
        return 0;
      }
      assert.equal(e,input);
      if(picker && s.kind==="chat"){
        assert.ok(str==="/" || (str==="" && input.AXValue.trim()==="/"));
        s.events.push("picker:"+str);
        input[k]=chrome159?str+"\n":str;
        return 0;
      }
      assert.notEqual(s.kind,"chat");
      s.events.push("write");
      input[k]=str;
      if(s.switchAfterInput)s.kind="chat";
      return 0;
    }
  });
  if(picker)$.AXUIElementIsAttributeSettable=(e,k,r)=>{r[0]=true;return 0;};
  const ObjC={import(){},unwrap:v=>v,castRefToObject:r=>r};
  const execute=Function("$","ObjC","Ref","delay",macScript+"\nreturn execute;")($,ObjC,()=>[],t=>{
    s.delays.push(t);
    s.onDelay?.();
  });
  const {ref}=execute({op:"connect"});
  s.hints.length=0;
  return {s,ref,execute,quote:mode=>execute({op:"quote",ref,mode})};
}

test("Mac login accepts Chrome profile suffixes only on the single new front window",()=>{
  for(const title of ["New Tab - Google Chrome","新标签页 - Google Chrome - 工作 1","新分頁 – Google Chrome – 個人","New Tab - Google Chrome - Team - A"]){
    const {s,execute}=fixture();
    const added=s.window(title);
    s.onOpen=()=>s.windows(added,s.win);
    assert.equal(execute({op:"window"}).target.window,String(added.id));
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac login rejects private, unrelated, background and ambiguous windows without opening a second one",()=>{
  for(const state of ["New Tab - Google Chrome - Incognito","新标签页 - Google Chrome - 无痕模式","New Tab - Google Chrome Canary","Page - Google Chrome - Team","New Tab - Google Chrome - ","background","multiple"]){
    const {s,execute}=fixture();
    const added=s.window("New Tab - Google Chrome - Personal");
    s.onOpen=()=>{
      if(state==="background")s.windows(s.win,added);
      else if(state==="multiple")s.windows(added,s.window(added.AXTitle),s.win);
      else s.windows(s.window(state),s.win);
    };
    assert.throws(()=>execute({op:"window"}),{code:"WINDOW"});
    assert.deepEqual(s.events,["New Window"]);
  }
});

test("Mac requests web accessibility after trust and retries a missing document once for profiles and connect",()=>{
  for(const op of ["accounts","connect"]){
    const {s,execute,ref}=fixture();
    s.win.AXTitle+=" - Google Chrome - Profile 2";
    s.unsupported="AXEnhancedUserInterface";
    s.documents();
    s.onDelay=()=>s.documents(s.doc);
    const result=execute({op});
    assert.deepEqual(s.hints,[["AXEnhancedUserInterface",true],["AXManualAccessibility",true]]);
    assert.deepEqual(s.delays,[.25]);
    if(op==="accounts"){
      assert.equal(result.incomplete,false);
      assert.equal(result.refs.length,1);
      assert.equal(result.refs[0].url,ref.url);
    }else assert.deepEqual(result.ref,ref);
    assert.deepEqual(s.events,[]);
  }
  const {s,execute}=fixture();
  s.untrusted=true;
  assert.throws(()=>execute({op:"window"}),{code:"PERMISSION"});
  assert.deepEqual(s.hints,[]);
  assert.deepEqual(s.events,[]);
});

test("Mac document retry never accepts missing, ambiguous or changed projects",()=>{
  const {s,execute,ref}=fixture();
  s.documents();
  assert.deepEqual(execute({op:"accounts"}),{refs:[],incomplete:true});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents(s.doc,s.doc);
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  assert.deepEqual(s.delays,[.25,.25]);
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,id:999});
  assert.throws(()=>execute({op:"quote",ref,mode:"image"}),{code:"CHANGED"});
  s.documents();
  s.onDelay=()=>s.documents({...s.doc,AXURL:{absoluteString:"https://example.org/"}});
  assert.throws(()=>execute({op:"connect"}),{code:"CONNECT"});
  s.documents();
  s.onDelay=()=>{s.documents(s.doc);s.windows(s.window(s.win.AXTitle),s.win);};
  assert.throws(()=>execute({op:"connect"}),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});

test("Mac Chats binds the document instead of the date and never writes to a chat",()=>{
  const {s,ref,quote}=fixture();
  assert.equal(ref.title,s.title);
  assert.equal(ref.layout,"chats");
  assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  delete s.input.AXValue;
  assert.throws(()=>quote("video"),{code:"DIRECT_VIDEO"});
  s.kind="video";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.kind="chat";
  s.input.AXValue="User draft";
  assert.throws(()=>quote("video"),{code:"DRAFT"});
  s.doc.AXTitle="Google Flow - Changed";
  assert.throws(()=>quote("image"),{code:"CHANGED"});
  assert.deepEqual(s.events,[]);
});
test("Mac reads localized single-output costs and stops on malformed or changed prices",()=>{
  for(const [label,amount] of [["0 个点数",0],["24 个点数",24],["8 個點數",8],["1,024 個 AI 積分",1024],["8 个积分",8],
    ["0 个 Google Flow 点数"],["1,02 点数"],["24 个点数 / 月"],["8-24 个点数"],["9007199254740992 credits"]]){
    const {s,ref,quote,execute}=fixture();
    s.kind=amount===0?"image":"video";
    s.priceText=label;
    if(amount===undefined)assert.throws(()=>quote(s.kind),{code:"COST"});
    else{
      const expected=quote(s.kind);
      assert.equal(expected.credits,amount);
      s.priceText=(amount+1)+" 个点数";
      assert.throws(()=>execute({op:"submit",ref,mode:s.kind,expected,prompt:"Lake",before:[],expires:Date.now()+60000}));
    }
    assert.ok(!s.events.includes("write") && !s.events.includes("Start generation"));
  }
});

test("Mac Chats quotes direct modes only, and refuses changed modes before and after typing",()=>{
  const {s,ref,quote,execute}=fixture();
  s.kind="image";
  assert.equal(quote("image").credits,0);
  assert.equal(s.settings,false);
  s.kind="video";
  s.credits=8;
  const expected=quote("video");
  assert.equal(expected.direct,"video");
  assert.equal(expected.credits,8);
  assert.equal(expected.details,"Omni 1.2 Flash · 16:9 · 360p · 8 Sec");
  const approved={op:"submit",ref,mode:"video",expected,prompt:"Original prompt",before:[],expires:Date.now()+60000};
  s.kind="image";
  assert.throws(()=>execute(approved),{code:"CHANGED"});
  assert.ok(!s.events.includes("write"));
  s.kind="video";
  s.switchAfterInput=true;
  assert.throws(()=>execute(approved),{code:"INPUT"});
  assert.ok(s.events.includes("write"));
  assert.ok(!s.events.includes("Start generation"));
});

test("Mac English and Chinese chat menus switch empty modes only during a quote",()=>{
  for(const zh of [false,true]){
    const {s,quote,ref,execute}=fixture({picker:true,zh});
    assert.equal(quote("image").direct,"image");
    assert.equal(quote("video").direct,"video");
    assert.equal(s.input.AXValue,"");
    assert.equal(s.events.filter(e=>e==="picker:/").length,2);
    assert.ok(!s.events.some(e=>["write","Start generation","开始生成"].includes(e)));
    s.input.AXValue="keep me";
    assert.throws(()=>quote("image"),{code:"DRAFT"});
    assert.equal(s.input.AXValue,"keep me");
    s.input.AXValue="";
    assert.throws(()=>execute({op:"submit",mode:"image",ref}),{code:"CHANGED"});
    assert.equal(s.kind,"video");
  }
});
test("Mac removes only its own slash when the command list is missing or ambiguous",()=>{
  for(const flag of ["noMenu","ambiguous"]){
    const {s,quote}=fixture({picker:true});
    s[flag]=true;
    assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
    assert.equal(s.input.AXValue,"");
    assert.deepEqual(s.events,["picker:/","picker:"]);
  }
  const {s,quote}=fixture({picker:true});
  s.onDelay=()=>{if(s.input.AXValue==="/")s.input.AXValue="new draft";};
  assert.throws(()=>quote("image"));
  assert.equal(s.input.AXValue,"new draft");
});

test("Mac reads only unique current-mode models and quotes the user's selection without sending",()=>{
  const {s,ref,execute}=fixture({picker:true});
  s.kind="image";
  s.models=["🍌 Nano Banana 2","Nano Banana Pro","Nano Banana Pro","Veo 3.1","Unrelated"];
  const req={op:"quote",ref,mode:"image"};
  assert.deepEqual(execute({...req,listModels:true}).models,["Nano Banana 3","Nano Banana 2"]);
  assert.ok(!s.menu && !s.settings);
  assert.match(execute({...req,model:"Nano Banana 2"}).details,/^Nano Banana 2 ·/);
  assert.throws(()=>execute({...req,model:"Veo 3.1"}),{code:"MODEL"});
  assert.ok(!s.events.includes("write") && !s.events.includes("Start generation"));
});

test("Mac exposes a retry notice during observation but still blocks a new submission",()=>{
  const {s,ref,execute}=fixture();
  const wait=()=>execute({op:"wait",ref,onlyPending:true});
  s.notice="Something went wrong. Please try again.";
  assert.equal(wait().siteNotice,undefined);
  s.retry="Try again";
  assert.equal(wait().siteNotice,true);
  assert.throws(()=>execute({op:"quote",mode:"image",ref}),{code:"SITE_ERROR"});
  assert.throws(()=>execute({op:"submit",mode:"image",ref}),{code:"SITE_ERROR"});
  s.notice="Chat: Something went wrong. Please try again.";
  assert.equal(wait().siteNotice,undefined);
  s.notice="发生错误，请重试。";
  s.retry="重试";
  assert.equal(wait().siteNotice,true);
  assert.deepEqual(s.events,[]);
});

test("Mac zh-TW Chrome 159 opens the profile window and quotes static commands without submitting",()=>{
  const {s,quote,execute,ref}=fixture({picker:true,tw:true,chrome159:true});
  assert.equal(ref.title,"Paper boats");
  for(const mode of ["image","video"]){
    s.priceText=mode==="image"?"0 點":"15 點";
    const result=quote(mode);
    assert.equal(result.direct,mode);
    assert.equal(result.credits,mode==="image"?0:15);
    assert.ok(result.details.includes("16:9"));
    assert.equal(s.input.AXValue,"\n");
  }
  assert.deepEqual(s.events.filter(v=>v.startsWith("/")),["/image 直接生成圖片","/video 直接生成影片"]);
  assert.ok(!s.events.includes("開始生成") && !s.events.includes("write"));
  const added=s.window("新分頁 - Google Chrome - 個人");
  s.onOpen=()=>s.windows(added,s.win);
  assert.equal(execute({op:"window"}).target.window,String(added.id));
  assert.equal(s.events.at(-1),"開新視窗");
});

test("Mac Chrome 159 ignores static commands outside the picker and only undoes its own slash",()=>{
  for(const flag of ["outsideList","ambiguous","noMenu"]){
    const {s,quote}=fixture({picker:true,chrome159:true});
    s[flag]=true;
    assert.throws(()=>quote("image"),{code:"DIRECT_IMAGE"});
    assert.deepEqual(s.events,["picker:/","picker:"]);
  }
  for(const draft of [undefined,"/"," \n","/new\n","保留草稿"]){
    const {s,quote}=fixture({picker:true,chrome159:true});
    s.input.AXValue=draft;
    assert.throws(()=>quote("image"));
    assert.equal(s.input.AXValue,draft);
    assert.deepEqual(s.events,[]);
  }
});

test("Mac zh-TW quotes live 設定觸發條件, 選取模型系列 and 顯示比例 labels without matching bare 設定",()=>{
  const live={"Settings trigger":"設定觸發條件","Select model family":"選取模型系列","Aspect ratio: 16:9":"顯示比例：16:9"};
  const {s,quote}=fixture({picker:true,tw:true,chrome159:true,labels:live});
  for(const mode of ["image","video"]){
    s.priceText=mode==="image"?"0 點":"15 點";
    const result=quote(mode);
    assert.equal(result.direct,mode);
    assert.equal(result.credits,mode==="image"?0:15);
    assert.ok(result.details.includes("16:9"));
  }
  assert.ok(s.events.includes("設定觸發條件") && s.events.includes("選取模型系列"));
  assert.ok(!s.events.includes("開始生成") && !s.events.includes("write"));
  const sidebar=fixture({picker:true,tw:true,chrome159:true,labels:{"Settings trigger":"設定"}});
  assert.ok(!controls.trigger.test("設定"));
  assert.throws(()=>sidebar.quote("image"),{code:"CONTROL"});
});
