import {controls,flowModels} from "./flow-controls.mjs";
import {flowPriceLabel} from "./flow-price.mjs";

export const macScript = String.raw`// JavaScript for Automation. Sent as a constant to macOS osascript. The request
// arrives separately on stdin. No Apple Events, browser scripting or keystrokes.
ObjC.import("AppKit");
ObjC.import("ApplicationServices");
function run() {
  const raw = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  const args = JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding(raw, $.NSUTF8StringEncoding)));
  try { return JSON.stringify(execute(args)); }
  catch (err) { return JSON.stringify({error:err.code || "PAGE"}); }
}
function stop(code) { const e=new Error(code); e.code=code; throw e; }
function ax(el,k) {
  const r=Ref();
  if ($.AXUIElementCopyAttributeValue(el,$(k),r)===0) return ObjC.castRefToObject(r[0]);
}
function val(el,k){const v=ax(el,k);return v===undefined ? null:ObjC.unwrap(v);}
function list(el,k) {
  const a=ax(el,k), out=[];
  if (a) for(let i=0;i<a.count;i++)out.push(a.objectAtIndex(i));
  return out;
}
function label(e) { return String(val(e,"AXDescription")||val(e,"AXTitle")||"").trim(); }
function href(e) { const u=ax(e,"AXURL"); return u ? ObjC.unwrap(u.absoluteString) : ""; }
function clean(s){return String(s||"").replace(/[\u200b\ufeff]/g,"").trim();}
function unique(items,code) { if(items.length!==1)stop(code||"PAGE"); return items[0]; }
function key(e) {return String($.CFHash(e));}
function execute(q) {
  const bundle="com.google.Chrome";
  const available=$.NSWorkspace.sharedWorkspace.URLForApplicationWithBundleIdentifier(bundle);
  if(q.op==="support")return {mac:!available||available.isNil() ? "chrome" : $.AXIsProcessTrusted()?"ready":"permission"};
  if(!$.AXIsProcessTrusted())stop("PERMISSION");
  const apps=$.NSRunningApplication.runningApplicationsWithBundleIdentifier(bundle);
  const normal=[];
  for(let i=0;i<apps.count;i++) {
    const a=apps.objectAtIndex(i);
    if(Number(a.activationPolicy)===0 && ObjC.unwrap(a.bundleURL.path)===ObjC.unwrap(available.path))normal.push(a);
  }
  if(!normal.length && q.op==="window")return {launch:true};
  if(!normal.length && q.op==="accounts")return {refs:[]};
  if(!normal.length && q.op==="find")return {missing:true};
  if(!normal.length && q.op==="follow" && q.target)stop("WINDOW");
  const pid=Number(unique(normal,"CONNECT").processIdentifier);
  const app=$.AXUIElementCreateApplication(pid);
  // Trusted clients can still see just the browser frame until Chrome
  // publishes its web accessibility tree. Either hint may be unsupported.
  for(const attribute of ["AXEnhancedUserInterface","AXManualAccessibility"]){
    try { $.AXUIElementSetAttributeValue(app,$(attribute),$(true)); } catch {}
  }
  function chromeWindows(){return list(app,"AXWindows").filter(w=>val(w,"AXSubrole")!=="AXUnknown");}
  const windows=chromeWindows();
  function hostWindow(active){
    const hosts=$.NSRunningApplication.runningApplicationsWithBundleIdentifier("com.google.antigravity");
    for(let i=0;i<hosts.count;i++){
      const host=hosts.objectAtIndex(i);
      if(Number(host.activationPolicy)!==0 || (active && !host.active))continue;
      const hostPid=Number(host.processIdentifier);
      const w=list($.AXUIElementCreateApplication(hostPid),"AXWindows")[0];
      if(w)return {app:host,id:String(hostPid)+"/"+key(w)};
    }
  }
  function restoreHost(target){
    try {
      if(!target.source || !normal[0].active)return;
      const source=hostWindow(false);
      if(source && source.id===target.source && key(chromeWindows()[0])===target.window && normal[0].active)
        source.app.activateWithOptions(0);
    } catch {}
  }
  if(q.op==="window"){
    // Use only Chrome's regular File > New Window menu. Never change profiles.
    const source=hostWindow(true);
    const bar=ax(app,"AXMenuBar"), choices=[];
    if(!bar)stop("WINDOW");
    for(const file of list(bar,"AXChildren")){
      if(!/^(File|Dosya|文件|檔案)$/.test(label(file)))continue;
      for(const menu of list(file,"AXChildren"))for(const item of list(menu,"AXChildren")){
        if(/^(New Window|Yeni Pencere|打开新的窗口|新建窗口|新窗口|開新視窗)$/.test(label(item)))choices.push(item);
      }
    }
    const target=unique(choices,"WINDOW");
    if(!val(target,"AXEnabled") || $.AXUIElementPerformAction(target,$("AXPress"))!==0)stop("WINDOW");
    for(let i=0;i<20;i++){
      delay(.15);
      const current=chromeWindows();
      const added=current.filter(w=>!windows.some(old=>key(old)===key(w)));
      if(added.length!==1 || key(current[0])!==key(added[0]))continue;
      // With multiple profiles Chrome appends the profile name to the title.
      const title=val(added[0],"AXTitle")||"";
      if(/^(?:New Tab|Yeni Sekme|新标签页|新分頁)\s*[-–]\s*Google Chrome(?:\s*[-–]\s*\S[^\r\n]*)?$/.test(title) &&
         !/Incognito|Gizli|无痕|無痕/i.test(title)){
        const target={pid:pid,window:key(added[0]),source:source && source.id};
        return {target:target};
      }
    }
    stop("WINDOW");
  }
  if(!windows.length && q.op==="find")return {missing:true};
  if(!windows.length && q.op==="accounts")return {refs:[]};
  if(!windows.length && q.op==="follow" && q.target)stop("WINDOW");
  // A changed tab or a different Chrome process is not a closed window.
  // Report only a definite loss of the original window while tracking a job.
  if(q.op==="wait" && q.ref && q.ref.pid===pid && !windows.some(w=>key(w)===q.ref.window)){
    const confirmed=ax(app,"AXWindows");
    if(!confirmed)stop("PAGE");
    for(let i=0;i<confirmed.count;i++)if(key(confirmed.objectAtIndex(i))===q.ref.window)stop("PAGE");
    stop("CLOSED");
  }
  if(!windows.length)stop("CONNECT");
  const ref=q.ref;
  if(ref && ref.pid!==pid)stop("CHANGED");
  if(q.target && q.target.pid!==pid)stop("WINDOW");
  if(q.op==="background"){
    restoreHost(q.target);
    return {done:true};
  }
  // A deliberate selection always means Chrome's front project. Only find
  // may look for a specific, previously chosen project behind that window.
  function isFlowWindow(w){return /^Google Flow\s*[-–·：]/.test(val(w,"AXTitle")||"");}
  // Only inspect the top-level document in the selected window. Never enter a
  // toolbar, other tab, sign-in form, cross-origin frame or non-project page.
  function topDocument(w) {
    let docs=[], count=0;
    function visit(e,depth) {
      if(depth>24 || ++count>400)stop("PAGE");
      const role=val(e,"AXRole");
      if(role==="AXWebArea"){docs.push(e);return;}
      if(["AXToolbar","AXTabGroup","AXMenuBar","AXTextField","AXButton","AXStaticText","AXRadioButton","AXMenu"].includes(role))return;
      for(const c of list(e,"AXChildren"))visit(c,depth+1);
    }
    visit(w,0);
    if(!docs.length){
      delay(.25);
      if(q.op==="connect" || q.op==="useWindow"){
        const front=chromeWindows()[0];
        if(!front || key(front)!==key(w) || val(w,"AXMinimized"))stop("CHANGED");
      }
      count=0;
      visit(w,0);
    }
    if(!docs.length && q.op==="wait")stop("PAGE");
    return unique(docs,ref?"CHANGED":"CONNECT");
  }
  const project=/^https:\/\/flow\.google\.com\/(?:u\/(?:0|[1-9]\d?)\/)?project\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/;
  const home=/^https:\/\/flow\.google\.com\/(?:u\/(?:0|[1-9]\d?)\/)?(?:\?[^#]*)?$/;
  const canonical=url=>url.replace(/\/$/,"");
  if(q.op==="accounts"){
    // Only selected project pages in normal Flow windows. Never enumerate
    // browser profiles, background tabs, login pages or Chrome's account UI.
    const refs=[];
    let incomplete=false;
    for(const w of windows.filter(isFlowWindow)){
      try {
        const doc=topDocument(w), url=href(doc);
        if(!project.test(url))continue;
        if(val(w,"AXMinimized") || refs.length>=10){incomplete=true;continue;}
        refs.push({url:url,doc:key(doc),window:key(w),pid:pid});
      } catch {incomplete=true;}
    }
    return {refs:refs,incomplete:incomplete};
  }
  if(q.op==="useWindow"){
    const front=windows[0];
    if(!isFlowWindow(front) || val(front,"AXMinimized"))stop("HOME");
    const location=href(topDocument(front));
    if(!home.test(location) && !project.test(location))stop("HOME");
    const source=hostWindow(true);
    return {target:{pid:pid,window:key(front),source:source && source.id}};
  }
  let win;
  if(q.op==="find"){
    if(!project.test(q.url))stop("CHANGED");
    const matching=windows.filter(isFlowWindow).filter(w=>{
      try{return canonical(href(topDocument(w)))===canonical(q.url);}catch{return false;}
    });
    if(!matching.length)return {missing:true};
    win=unique(matching,"MULTIPLE");
  }else if(q.target){
    win=unique(windows.filter(w=>key(w)===q.target.window),"WINDOW");
    if(q.op==="show"){
      // Check the top-level origin only. Do not inspect sign-in fields or
      // follow a different tab if the user has moved on to another site.
      const location=ax(topDocument(win),"AXURL");
      if(!location || ObjC.unwrap(location.scheme)!=="https" ||
         !["flow.google.com","accounts.google.com","labs.google"].includes(ObjC.unwrap(location.host)) ||
         val(win,"AXMinimized"))return {shown:false};
      if(key(windows[0])!==q.target.window && $.AXUIElementPerformAction(win,$("AXRaise"))!==0)return {shown:false};
      const front=chromeWindows()[0];
      return {shown:Boolean(front && key(front)===q.target.window && normal[0].activateWithOptions(0))};
    }
    if(q.op==="follow" && !isFlowWindow(win))return {waiting:true};
  }else if(q.op==="connect"){
    win=windows[0];
    if(!isFlowWindow(win) || val(win,"AXMinimized"))stop("CONNECT");
  }else{
    if(!ref)stop("CONNECT");
    win=unique(windows.filter(w=>key(w)===ref.window),"CHANGED");
  }
  function page() {
    const doc=topDocument(win);
    const url=href(doc);
    if((q.op==="follow" || q.op==="new") && home.test(url))return doc;
    if(!project.test(url))stop(ref?"CHANGED":"CONNECT");
    if(q.url && canonical(url)!==canonical(q.url))stop("CHANGED");
    if(ref && (url!==ref.url || key(doc)!==ref.doc))stop("CHANGED");
    return doc;
  }
  const doc=page(), url=href(doc), binding={window:key(win),pid:pid,doc:key(doc),url:url};
  function guard(){
    const current=page();
    if(key(current)!==binding.doc || href(current)!==url || href(doc)!==url)stop("CHANGED");
  }
  function press(node,act){
    guard();
    if(!node||val(node,"AXEnabled")!==true||$.AXUIElementPerformAction(node,$(act||"AXPress"))!==0)stop("CONTROL");
  }
  if(q.op==="new" || (q.op==="follow" && home.test(url))){
    if(!q.target || !home.test(url))stop("CHANGED");
    if(q.url || q.created)return {waiting:true};
    const buttons=[];
    let count=0, projects=false, blocked=false, welcome=false;
    function check(e,d){
      if(d>40 || ++count>1800)stop("PAGE");
      const role=val(e,"AXRole");
      if(!role || ["AXWebArea","AXTextField","AXTextArea","AXStaticText","AXImage","AXLink"].includes(role))return;
      if(role==="AXButton"){
        if(${controls.welcome}.test(label(e)))welcome=true;
        if(${controls.newProject}.test(label(e)) && val(e,"AXEnabled")===true)buttons.push(e);
        return;
      }
      if(role==="AXRadioButton" && /^(Projects|Projeler|项目|專案)$/.test(label(e)))projects=true;
      if(role==="AXDialog" || role==="AXSheet" || role==="AXMenu" || val(e,"AXModal")===true)blocked=true;
      for(const c of list(e,"AXChildren"))check(c,d+1);
    }
    for(const c of list(doc,"AXChildren"))check(c,0);
    if(welcome)return {waiting:true,welcome:true};
    if(q.op==="follow" && !blocked && projects && !buttons.length)return {waiting:true,needsProjects:true};
    if(blocked || !projects || buttons.length!==1)return {waiting:true};
    const homeDoc=key(doc)+"/"+url.split("?")[0];
    if(q.op==="follow")return {homeDoc:homeDoc};
    if(q.homeDoc!==homeDoc)stop("CHANGED");
    press(buttons[0]);
    return {created:true};
  }
  const chatPrompt=${controls.chat}, directPrompt=${controls.direct}, agentMenu=${controls.chatSettings};
  const removeCommand=${controls.remove}, clearPrompt=${controls.clear}, commandList=${controls.commands};
  const option=q.mode==="video"?${controls.video}:${controls.image};
  let boundTitle=ref && ref.title, layout=ref && ref.layout;
  function snapshot(){
    guard();
    const nodes=[],items=[],radio=[],text=[],pending=[],panels=[];
    let count=0;
    function visit(e,d,tile,parent){
      if(++count>1800||d>54)stop("PAGE");
      const role=val(e,"AXRole");
      if(!role||role==="AXWebArea"||role==="AXTextField")return;
      if(role==="AXStaticText"){
        const value=clean(val(e,"AXValue"));
        // Chrome 159 also exposes the command itself as a direct static text child.
        if(parent && parent.role==="AXList" && commandList.test(parent.name)){
          const name=value || label(e);
          if(option.test(name))nodes.push({role:role,name:name,e:e,parent:parent});
        }
        text.push(value);
        if(${controls.queued}.test(value)){
          const waiting=tile || {};
          waiting.queued=true;
          if(!pending.includes(waiting))pending.push(waiting);
        }
        if(tile && /^(?:100|[1-9]?\d)%$/.test(value)){
          tile.percent=parseInt(value,10);
          if(!pending.includes(tile))pending.push(tile);
        }
        if(tile && q.op==="wait" && value===q.prompt)tile.ours=true;
        return;
      }
      const name=label(e);
      const node={role:role,name:name,e:e,parent:parent};
      if(role==="AXGroup" && ${controls.account}.test(name)){
        panels.push(e);
        return;
      }
      const movie=role==="AXGroup" && ${controls.movie}.test(name);
      if(movie && tile && !items.some(i=>key(i.element)===key(tile.e)))items.push({title:tile.name,mode:"video",element:tile.e});
      if(role==="AXGroup" && name && !movie)tile=node;
      if(role==="AXImage" && tile) {
        const mode=${controls.videoTile}.test(name)?"video":
          ${controls.imageTile}.test(name)?"image":null;
        if(mode && !items.some(i=>key(i.element)===key(tile.e)))items.push({title:tile.name,mode:mode,element:tile.e});
      }
      if(role==="AXRadioButton" && val(e,"AXValue")===1)radio.push(name);
      if(role!=="AXGroup" || commandList.test(name) || option.test(name))nodes.push(node);
      if(["AXTextArea","AXImage","AXButton","AXPopUpButton","AXRadioButton","AXCheckBox","AXMenuItem"].includes(role))return;
      for(const child of list(e,"AXChildren"))visit(child,d+1,tile,node);
    }
    for(const child of list(doc,"AXChildren"))visit(child,0,null);
    const find=(role,re)=>nodes.filter(n=>n.role===role && re.test(n.name));
    const get=(role,re)=>unique(find(role,re),"CONTROL").e;
    if(q.op==="follow" && find("AXButton",${controls.welcome}).length &&
       !find("AXButton",${controls.start}).length)return {welcome:true};
    const headings=find("AXHeading",/.*/);
    const primary=headings.filter(n=>Number(val(n.e,"AXValue"))===1);
    const chats=find("AXLink",${controls.chats});
    const chat=find("AXTextArea",chatPrompt), direct=find("AXTextArea",directPrompt);
    const modern=!!(chats.length || chat.length || direct.length);
    let title,kind="classic";
    if(modern){
      const caption=/^Google Flow(?: - |： *)(.{1,160})$/.exec(val(doc,"AXTitle")||"");
      if(!caption || primary.length || chats.length!==1 || find("AXLink",${controls.media}).length!==1 ||
         headings.filter(n=>${controls.media}.test(n.name) && Number(val(n.e,"AXValue"))===2).length!==1 ||
         chat.length+direct.length!==1 || find("AXTextArea",prompt).length)stop("PAGE");
      title=caption[1].trim();
      kind=chat.length?"chat":(${controls.videoName}.test(direct[0].name)?"video":"image");
    }else{
      const heading=unique(primary.length ? primary : headings,"PAGE");
      const level=Number(val(heading.e,"AXValue"));
      if(level && level!==1)stop("PAGE");
      title=heading.name;
    }
    if(!/^.{1,160}$/.test(title))stop("PAGE");
    const current=modern?"chats":"classic";
    if((layout && layout!==current) || (boundTitle!==undefined && boundTitle!==null && boundTitle!==title))stop("CHANGED");
    layout=binding.layout=current;
    boundTitle=title;
    const siteNotice=text.some(value=>${controls.siteError}.test(value)) && find("AXButton",${controls.retry}).length>0;
    if(siteNotice && (q.op==="quote" || q.op==="submit"))stop("SITE_ERROR");
    return {get:get,find:find,title:title,kind:kind,items:items,radio:radio,text:text,pending:pending,panels:panels,siteNotice:siteNotice};
  }
  const trigger=${controls.trigger};
  const start=${controls.start};
  const prompt=${controls.prompt};
  const mode=q.mode==="video"?${controls.videoMode}:${controls.imageMode};
  const one=${controls.one};
  const selected=(s,re)=>s.radio.filter(x=>re.test(x)).length===1;
  function buttons(s,re){return s.find("AXButton",re).concat(s.find("AXPopUpButton",re));}
  function actionButton(s,re){return unique(buttons(s,re),"CONTROL").e;}
  function safeMode(s){
    if(s.kind==="classic")return val(s.get("AXCheckBox",${controls.agent}),"AXValue")===0;
    return s.kind===q.mode && !buttons(s,agentMenu).length && buttons(s,removeCommand).length===1;
  }
  function editor(s,empty,allowSwitch) {
    const input=s.get("AXTextArea",s.kind==="classic"?prompt:s.kind==="chat"?chatPrompt:directPrompt);
    const submit=s.get("AXButton",start);
    if(s.kind==="chat"){
      actionButton(s,agentMenu);
      if(buttons(s,trigger).length || buttons(s,removeCommand).length)stop("CONTROL");
    }else{
      actionButton(s,trigger);
      if(s.kind!=="classic" && (buttons(s,agentMenu).length || buttons(s,removeCommand).length!==1))stop("CONTROL");
    }
    if(empty){
      const value=val(input,"AXValue");
      if(val(submit,"AXEnabled")!==false || clean(value) ||
         buttons(s,clearPrompt).length)stop("DRAFT");
      if(!allowSwitch && s.kind!=="classic" && s.kind!==q.mode){
        if(q.op!=="quote")stop("CHANGED");
        stop(q.mode==="video"?"DIRECT_VIDEO":"DIRECT_IMAGE");
      }
      if(typeof value!=="string" || (s.kind==="classic" && !safeMode(s)))stop("DRAFT");
    }
    return {input:input,submit:submit};
  }
  function media(s) {return s.items.map(i=>({title:i.title,mode:i.mode}));}
  // Read only the site's Account settings group, not arbitrary text on
  // the canvas. In particular a generation price is never a balance.
  function accountPanel(group){
    const emails=[],amounts=[],close=[],switches=[];
    let count=0;
    function read(e,d){
      if(++count>140 || d>6)stop("ACCOUNT");
      const role=val(e,"AXRole");
      if(role==="AXGroup"){
        for(const child of list(e,"AXChildren"))read(child,d+1);
      }else if(role==="AXStaticText" && d===1){
        const email=clean(val(e,"AXValue"));
        if(/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email) && email.length<=254)emails.push(email);
      }else if(role==="AXButton" && ${controls.close}.test(label(e)))close.push(e);
      else if(role==="AXLink"){
        const name=label(e);
        if(d===1 && ${controls.switch}.test(name))switches.push(e);
        const match=${controls.balance}.exec(name);
        if(match)amounts.push(Number(match[1].replace(/[.,]/g,"")));
      }
    }
    read(group,0);
    const account={};
    if(emails.length===1 && switches.length===1 && close.length===1)account.email=emails[0];
    if(amounts.length===1 && Number.isSafeInteger(amounts[0]))account.credits=amounts[0];
    return {account:account,close:close.length===1?close[0]:null};
  }
  function verifyAccount(before){
    if(val(win,"AXMinimized") || before.panels.length || before.find("AXMenuItem",/.*/).length ||
       before.find("AXRadioButton",one).length)stop("MENU");
    const button=unique(before.find("AXButton",${controls.details}),"ACCOUNT");
    press(button.e);
    let panel,account;
    for(let attempt=0;attempt<9;attempt++){
      delay(attempt===0 ? .28 : .16);
      const current=snapshot();
      if(!current.panels.length)continue;
      panel=accountPanel(unique(current.panels,"ACCOUNT"));
      account=panel.account;
      if(account.email && (account.credits!==undefined || attempt>=5))break;
    }
    if(!panel || !panel.close)stop("ACCOUNT");
    press(panel.close);
    const after=waitForControl(s=>!s.panels.length,.16);
    if(after.panels.length || !account.email || after.title!==before.title ||
       (q.expectedEmail && account.email.toLowerCase()!==q.expectedEmail.toLowerCase()))stop("ACCOUNT");
    guard();
    return {account:account,snapshot:after};
  }
  if(q.op==="account"){
    if(!ref || val(win,"AXMinimized"))stop("ACCOUNT");
    const prior=windows[0];
    // Occluded windows can expose stale controls. Restore their stacking
    // order after this read and leave the user's foreground app alone.
    const raise=key(prior)!==key(win);
    if(raise && normal[0].active)stop("ACCOUNT");
    try {
      if(raise){
        const priorApp=$.NSWorkspace.sharedWorkspace.frontmostApplication;
        if($.AXUIElementPerformAction(win,$("AXRaise"))!==0)stop("ACCOUNT");
        if(normal[0].active && priorApp && key(chromeWindows()[0])===key(win))priorApp.activateWithOptions(0);
        delay(.55);
      }
      const before=snapshot();
      editor(before,false);
      const result=verifyAccount(before);
      return {account:result.account,ref:Object.assign(binding,{title:before.title}),
        items:media(result.snapshot),pending:result.snapshot.pending.length};
    } finally {
      if(raise && !normal[0].active && key(chromeWindows()[0])===key(win)){
        const previous=$.NSWorkspace.sharedWorkspace.frontmostApplication;
        $.AXUIElementPerformAction(prior,$("AXRaise"));
        if(normal[0].active && previous && key(chromeWindows()[0])===key(prior))previous.activateWithOptions(0);
      }
    }
  }
  let first=snapshot();
  if(first.welcome)return {waiting:true,welcome:true};
  editor(first,false);
  if(q.op==="connect"){
    guard();
    const front=chromeWindows()[0];
    if(!front || key(front)!==binding.window || val(win,"AXMinimized"))stop("CONNECT");
  }
  // Only return to the same initiating host window. A switch to another
  // browser window or app during sign-in is always respected.
  if(q.op==="follow")restoreHost(q.target);
  if(["connect","find","follow"].includes(q.op))return {ref:Object.assign(binding,{title:first.title}),items:media(first),pending:first.pending.length};
  if(!ref)stop("CHANGED");
  if(q.op==="status")return {items:media(first),pending:first.pending.length};
  if(q.op==="wait"){
    const mine=first.pending.filter(i=>i.ours);
    if(first.pending.length>1 || mine.length>1)stop("ITEM");
    const progress=mine.length ? mine[0] : q.onlyPending && first.pending.length===1 ? first.pending[0] : null;
    // A background Chrome window can expose the tile, but ignore menu
    // presses until it is visible. Do not steal focus or spend an import
    // attempt while a different Chrome window is in use.
    const deferred=q.onlyPending && (val(win,"AXMinimized") ||
      key(windows[0])!==key(win) && normal[0].active);
    const result={items:media(first),pending:first.pending.length,queued:first.pending.some(t=>t.queued),percent:progress?progress.percent:null,deferred:!!deferred};
    if(first.siteNotice)result.siteNotice=true;
    return result;
  }
  function raiseProject(){
    guard();
    if(normal[0].active || (q.op!=="download" && !hostWindow(true)))return {raised:false,deferred:true};
    // A selected original can finish while the user is in another app.
    // Reorder only within inactive Chrome and preserve whichever app was in front.
    const previous=$.NSWorkspace.sharedWorkspace.frontmostApplication;
    const raised=$.AXUIElementPerformAction(win,$("AXRaise"))===0;
    if(raised && normal[0].active && previous && key(chromeWindows()[0])===ref.window)previous.activateWithOptions(0);
    return {raised:raised};
  }
  if(q.op==="wakeQueue"){
    // An occluded Chrome window may keep showing "Queued" for a finished
    // job. Raise only the matching project within inactive Chrome. Keep
    // Antigravity in front and never reload, change tabs or replay a click.
    if(val(win,"AXMinimized") ||
       !(first.pending.length===1 && first.pending[0].queued || q.stalled && !first.pending.length) ||
       first.find("AXMenuItem",/.*/).length || first.find("AXRadioButton",one).length ||
       JSON.stringify(media(first))!==JSON.stringify(q.before))return {raised:false};
    try {editor(first,true);}catch{return {raised:false};}
    return raiseProject();
  }
  // A covered, inactive project can expose an old settings tree even after
  // a successful press. Before interacting, let Chrome refresh this project
  // behind the host. Re-read the controls and baseline before any action.
  if(["quote","submit","download"].includes(q.op) && !first.pending.length &&
      !val(win,"AXMinimized") && !first.find("AXMenuItem",/.*/).length && !first.find("AXRadioButton",one).length){
    if(q.op!=="download" && !(q.op==="quote" && first.kind==="chat"))editor(first,true,q.op==="quote");
    if(raiseProject().raised){
      delay(.65);
      const updated=snapshot();
      if(updated.pending.length || JSON.stringify(media(first))!==JSON.stringify(media(updated)))stop("CHANGED");
      first=updated;
    }
  }
  function waitForControl(ready,initial){
    delay(initial);
    let view=snapshot();
    // Read-only checks. A delayed menu must never cause another click.
    for(let i=0;i<5 && !ready(view);i++){delay(.18);view=snapshot();}
    return view;
  }
  if(q.op==="download"){
    if(val(win,"AXMinimized") || key(chromeWindows()[0])!==ref.window)stop("PENDING");
    if(q.expectedItems && (first.pending.length || JSON.stringify(media(first))!==JSON.stringify(q.expectedItems)))stop("ITEM");
    const target=s=>unique(s.items.filter(i=>i.mode===q.mode && i.title===q.title),"ITEM");
    if(first.find("AXMenuItem",/.*/).length || first.find("AXRadioButton",one).length)stop("MENU");
    const tile=target(first);
    press(tile.element,"AXShowMenu");
    const menu=waitForControl(s=>s.find("AXMenuItem",${controls.download}).length,.35);
    if(q.expectedItems && (menu.pending.length || JSON.stringify(media(menu))!==JSON.stringify(q.expectedItems)))stop("ITEM");
    if(key(target(menu).element)!==key(tile.element))stop("ITEM");
    press(menu.get("AXMenuItem",${controls.download}));
    const exact=${controls.original};
    const submenu=waitForControl(s=>s.find("AXMenuItem",exact).length,.42);
    if(q.expectedItems && (submenu.pending.length || JSON.stringify(media(submenu))!==JSON.stringify(q.expectedItems)))stop("ITEM");
    if(key(target(submenu).element)!==key(tile.element))stop("ITEM");
    const original=unique(submenu.find("AXMenuItem",exact),"ORIGINAL");
    press(original.e);
    return {downloaded:true};
  }
  if(q.op!=="quote" && q.op!=="submit")stop("CONTROL");
  let verified;
  if(q.expectedEmail){
    verified=verifyAccount(first);
    first=verified.snapshot;
  }
  // Quote only: use the command list on an empty editor. Never send a slash
  // as a message or overwrite text entered during the transition.
  function selectDirect(s){
    const manual=q.mode==="video"?"DIRECT_VIDEO":"DIRECT_IMAGE";
    const clear=(v,picking=false)=>{
      if(v.pending.length || v.panels.length || v.find("AXMenuItem",/.*/).length ||
         v.find("AXRadioButton",one).length || buttons(v,clearPrompt).length>(picking?1:0))stop("DRAFT");
    };
    clear(s);
    if(s.kind!=="chat"){
      editor(s,true,true);
      press(actionButton(s,removeCommand));
      s=waitForControl(v=>v.kind==="chat",.25);
      if(s.kind!=="chat")stop(manual);
      clear(s);
    }
    const field=editor(s,false);
    if(val(field.submit,"AXEnabled")!==false || clean(val(field.input,"AXValue")))stop("DRAFT");
    const input=field.input;
    // Never treat an unreadable value, spaces or someone else's slash draft as ours.
    const matchesInput=re=>{
      const value=val(input,"AXValue");
      return typeof value==="string" && re.test(value);
    };
    const empty=()=>matchesInput(/^[\r\n\u200b\ufeff]*$/);
    const slash=()=>matchesInput(/^\/[\r\n\u200b\ufeff]*$/);
    if(val(input,"AXEnabled")!==true || !empty() ||
       typeof $.AXUIElementIsAttributeSettable!=="function")stop(manual);
    const writable=Ref();
    if($.AXUIElementIsAttributeSettable(input,$("AXValue"),writable)!==0 || !writable[0])stop(manual);
    guard();
    if(!empty() || val(field.submit,"AXEnabled")!==false)stop("DRAFT");
    if($.AXUIElementSetAttributeValue(input,$("AXValue"),$("/"))!==0)stop(manual);
    const owned=v=>v.kind==="chat" && key(editor(v,false).input)===key(input) && slash();
    const choices=v=>v.find("AXListBoxOption",option).concat(v.find("AXRow",option),v.find("AXGroup",option),v.find("AXButton",option),v.find("AXStaticText",option));
    try{
      const picker=waitForControl(v=>choices(v).length,.25);
      if(!owned(picker))stop(manual);
      clear(picker,true);
      const menus=picker.find("AXList",commandList).concat(picker.find("AXGroup",commandList));
      const options=choices(picker);
      if(menus.length!==1 || options.length!==1 || options[0].parent!==menus[0])stop(manual);
      press(options[0].e);
      const next=waitForControl(v=>v.kind!=="chat",.26);
      if(next.kind!==q.mode)stop(manual);
      clear(next);
      return next;
    }catch(err){
      const current=snapshot();
      if(owned(current)){
        guard();
        if(slash())$.AXUIElementSetAttributeValue(input,$("AXValue"),$(""));
      }
      if(err.code==="CONTROL")stop(manual);
      throw err;
    }
  }
  if(q.op==="quote" && layout==="chats" && first.kind!==q.mode)first=selectDirect(first);
  if(first.pending.length)stop("BUSY");
  editor(first,true);
  if(first.find("AXMenuItem",/.*/).length || first.find("AXRadioButton",one).length)stop("MENU");
  const allowed=${JSON.stringify(flowModels)}[q.mode];
  const model=q.model || allowed[0];
  if(!allowed.includes(model))stop("MODEL");
  const direct=layout==="chats";
  if(q.op==="submit" && (direct ? !q.expected || q.expected.direct!==q.mode : q.expected && q.expected.direct))stop("CHANGED");
  const modeSelected=s=>direct ? safeMode(s) : selected(s,mode);
  function price(s) {
    if(!modeSelected(s)||!selected(s,one)||s.find("AXMenuItem",/.*/).length ||
       s.radio.some(v=>/^[×x]\s*\d+$/i.test(v) && !one.test(v)) ||
       (direct && s.find("AXRadioButton",${controls.modes}).length))stop("COST");
    const link=unique(s.find("AXLink",${flowPriceLabel}),"COST");
    const credits=Number(link.name.replace(/[^\d]/g,""));
    if(!Number.isSafeInteger(credits))stop("COST");
    const settings=s.radio.filter(v=>!one.test(v)&&!mode.test(v));
    const aspect=buttons(s,${controls.aspect});
    if(aspect.length)settings.push(unique(aspect).name.split(/[：:]\s*/).slice(1).join(":"));
    if(settings.filter(v=>/^\d+:\d+$/.test(v)).length!==1)stop("COST");
    if(q.mode==="video"){
      const length=unique(s.text.filter(t=>/^\d+\s*(?:Sec|sn\.?|saniye|秒)$/i.test(t)),"COST");
      if(settings.filter(v=>/^\d{3,4}p\b/i.test(v)).length!==1)stop("COST");
      settings.push(length);
    }
    const details=[model].concat(settings.map(x=>x.replace(/^(\d{3,4}p)\s+.*$/,"$1"))).join(" · ");
    const result={credits:credits,details:details,settings:settings};
    if(direct)result.direct=s.kind;
    return result;
  }
  let quote;
  press(actionButton(first,trigger));
  try {
    let s=waitForControl(v=>v.find("AXRadioButton",direct?one:mode).length,.42);
    if(!modeSelected(s)){
      if(direct || q.op==="submit")stop("CHANGED");
      press(s.get("AXRadioButton",mode));s=waitForControl(v=>selected(v,mode),.6);
    }
    if(!modeSelected(s))stop("COST");
    // Chrome exposes the picker with a generic title. Pick the advertised
    // family explicitly, including during the final pre-submit check.
    press(actionButton(s,${controls.family}));
    const models=v=>v.find("AXMenuItem",/./).filter(x=>x.name.replace(/^🍌\s*/,"")===model);
    if(q.listModels && q.op==="quote"){
      const choices=waitForControl(v=>v.find("AXMenuItem",/./).length,.4);
      const options=choices.find("AXMenuItem",/./);
      const available=allowed.filter(m=>{
        const matches=options.filter(x=>x.name.replace(/^🍌\s*/,"")===m);
        return matches.length===1 && val(matches[0].e,"AXEnabled")===true;
      });
      press(actionButton(choices,${controls.family}));
      if(waitForControl(v=>!v.find("AXMenuItem",/.*/).length,.4).find("AXMenuItem",/.*/).length)stop("MENU");
      if(!available.length)stop("MODEL");
      return {models:available,account:verified && verified.account};
    }
    const family=unique(models(waitForControl(v=>models(v).length,.4)),"MODEL");
    press(family.e);s=waitForControl(v=>!v.find("AXMenuItem",/.*/).length && modeSelected(v),.6);
    if(!modeSelected(s) || s.find("AXMenuItem",/.*/).length)stop("COST");
    if(!selected(s,one)){
      if(q.op==="submit")stop("CHANGED");
      press(s.get("AXRadioButton",one));s=waitForControl(v=>selected(v,one),.5);
    }
    quote=price(s);
    delay(.46);
    if(JSON.stringify(price(snapshot()))!==JSON.stringify(quote))stop("COST");
  } finally {
    const current=snapshot();
    if(current.find("AXRadioButton",one).length)press(actionButton(current,trigger));
  }
  if(q.op==="quote")return verified?Object.assign({account:verified.account},quote):quote;
  if(!q.prompt||!q.expected||JSON.stringify(quote)!==JSON.stringify(q.expected)||
     !(q.expires>Date.now()))stop("CHANGED");
  delay(.3);
  const before=snapshot(), input=editor(before,true).input;
  if(before.pending.length || before.find("AXMenuItem",/.*/).length || before.find("AXRadioButton",one).length)stop("MENU");
  if(!Array.isArray(q.before) || JSON.stringify(media(before))!==JSON.stringify(q.before))stop("CHANGED");
  guard();
  if($.AXUIElementSetAttributeValue(input,$("AXValue"),$(q.prompt))!==0)stop("INPUT");
  delay(.55);
  const after=snapshot(), ready=editor(after,false);
  if(key(ready.input)!==key(input)||clean(val(ready.input,"AXValue"))!==q.prompt||
     !safeMode(after)||
     val(ready.submit,"AXEnabled")!==true || JSON.stringify(media(before))!==JSON.stringify(media(after))||
     !(q.expires>Date.now()))stop("INPUT");
  guard();
  if(val(ready.submit,"AXEnabled")!==true || !(q.expires>Date.now()))stop("INPUT");
  // After this point a missing acknowledgement is never a safe retry.
  try {
    if($.AXUIElementPerformAction(ready.submit,$("AXPress"))!==0)stop("UNCERTAIN");
    return {submitted:true,items:media(after)};
  }catch{stop("UNCERTAIN");}
}
`;
