// No persistent host access. Only a toolbar click can link the active document.
let current;
function project(url) {
  const match = /^https:\/\/flow\.google\.com\/project\/([a-zA-Z0-9_-]{1,128})\/?(?:[?#].*)?$/.exec(url||"");
  return match?.[1];
}
function badge(tabId,text,title) {
  chrome.action.setBadgeText({tabId, text}).catch(()=>{});
  chrome.action.setTitle({tabId, title}).catch(()=>{});
}
function stop(link, problem=false) {
  if (!link || link !== current) return;
  current = null;
  link.page?.disconnect();
  link.host?.disconnect();
  badge(link.tabId,problem?"!":"",problem?"Craft Flow · 检查项目或本机连接 / Check project or helper":"Craft Flow · 连接此项目 / Connect this project");
}
chrome.action.onClicked.addListener(async tab=>{
  const scope=project(tab.url);
  if (!scope || tab.incognito) {
    badge(tab.id,"?","请在常规窗口打开 Google Flow 项目 / Open a Google Flow project");
    return;
  }
  const same=current?.tabId===tab.id && current.scope===scope;
  stop(current);
  if (same) return;
  const link=current={tabId:tab.id,scope,linkId:crypto.randomUUID()};
  try {
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id}, files:["project.js"]});
    if (link!==current) return;
    if (!injection.documentId || injection.result !== scope) throw new Error();
    const page=link.page=chrome.tabs.connect(tab.id,{documentId:injection.documentId,name:"craft-flow:"+scope});
    const host=link.host=chrome.runtime.connectNative("com.craftflow.link");
    page.onDisconnect.addListener(()=>{ void chrome.runtime.lastError; stop(link); });
    host.onDisconnect.addListener(()=>{ void chrome.runtime.lastError; stop(link,true); });
    host.onMessage.addListener(msg=>{
      if (link!==current) return;
      if (msg.ready) {
        badge(tab.id,"ON","Craft Flow · 已连接，点击断开 / Click to disconnect");
        return;
      }
      if (msg.action!=="status" && msg.linkId!==link.linkId) {
        host.postMessage({id:msg.id,error:"CHANGED"});
        return;
      }
      if (msg.action==="disconnect") {
        host.postMessage({id:msg.id,connected:false});
        setTimeout(()=>stop(link),100);
        return;
      }
      if (!["status","cancel","quote","generate","latest","downloadReady"].includes(msg.action)) return;
      page.postMessage(msg);
    });
    page.onMessage.addListener(msg=>{
      if (link!==current || !msg || typeof msg.id!=="string") return;
      if (msg.error==="CHANGED_PROJECT") { stop(link); return; }
      host.postMessage({...msg,linkId:link.linkId});
    });
  } catch { stop(link,true); }
});
chrome.tabs.onRemoved.addListener(id=>{ if (id===current?.tabId) stop(current); });
chrome.tabs.onUpdated.addListener((id,change)=>{
  if (id===current?.tabId && change.url && project(change.url)!==current.scope) stop(current);
});
