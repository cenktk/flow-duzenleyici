import {controls} from "./flow-controls.mjs";
import {flowPriceLabel} from "./flow-price.mjs";

// Normalize Chrome's UI Automation tree only inside a verified Flow document.
// Localized labels have to identify a unique control. Unrecognized controls,
// unloaded values or conflicting signals never select an arbitrary fallback.
export const labels={
  ...controls,
  agentSettings:/^(?:Agent settings|(?:智能体|Agent|代理)设置|智慧代理設定|智能體設定)(?:[，,：:]\s*(?:Standard|Deep thinking|标准|標準|深入思考|深度思考|深度思维|深度思維))?$/i,
};
export const clean=value=>String(value??"").replace(/[\u200b\ufeff]/g,"").trim();
export function unique(list,fail,code="CONTROL"){
  if(list.length!==1)fail(code);
  return list[0];
}
// All media and date groups are H2s on the Chats rollout. The project title
// comes from the bound web document, never a date, a tab caption or a draft.
export function projectIdentity(page,documentTitle,fail){
  const headings=page.find("Heading");
  const primary=headings.filter(node=>node.headingLevel===1);
  const chat=page.find("Edit",labels.chat);
  const direct=page.find("Edit",labels.direct);
  const hasSidebar=page.find("Hyperlink",labels.chats).length>0;
  if(chat.length || direct.length || hasSidebar){
    const title=typeof documentTitle==="string" ? /^Google Flow(?: - |： *)(.{1,160})$/u.exec(documentTitle)?.[1] : undefined;
    if(!title?.trim() || primary.length || page.find("Edit",labels.prompt).length ||
       headings.filter(n=>labels.media.test(n.name) && n.headingLevel===2).length!==1 ||
       page.find("Hyperlink",labels.media).length!==1 || page.find("Hyperlink",labels.chats).length!==1 ||
       chat.length+direct.length!==1)fail("PAGE");
    return {title:title.trim(),layout:"chats"};
  }
  const node=unique(primary.length ? primary : headings,fail,"PAGE");
  if((node.headingLevel!==undefined && node.headingLevel!==1) || !/^.{1,160}$/u.test(node.name))fail("PAGE");
  return {title:node.name,layout:"classic"};
}
export function composer(page,fail){
  const submit=page.get("Button",labels.start);
  if(page.layout==="classic"){
    const settings=page.find(["Button","ComboBox"],labels.trigger);
    if(settings.length===1){
      return {kind:"classic",submit,input:page.get("Edit",labels.prompt),settings:settings[0]};
    }
    // New classic projects can open with Flow Agent active (either in the right
    // side panel or via the bottom Flow Agent toggle), which replaces Settings
    // trigger with Agent settings. Allow connecting/reading the project while
    // keeping quote/submit blocked with DRAFT until Flow Agent is turned off.
    const toggles=page.find(["CheckBox","Button"],labels.agent);
    const prompts=page.find("Edit",labels.prompt);
    const agentActive=settings.length===0 && page.hasAgentSettings && toggles.length<=1 &&
      (prompts.length===1 || (prompts.length===0 && toggles[0]?.selected===true));
    if(agentActive)return {kind:"agent",submit};
    fail("CONTROL");
  }
  const chat=page.find("Edit",labels.chat);
  const direct=page.find("Edit",labels.direct);
  if(chat.length+direct.length!==1 || page.find(["CheckBox","Button"],labels.agent).length)fail("CONTROL");
  if(chat.length){
    if(page.find("Button",labels.remove).length || page.find(["Button","ComboBox"],labels.trigger).length)fail("CONTROL");
    page.get(["Button","ComboBox"],labels.chatSettings);
    return {kind:"chat",input:chat[0],submit};
  }
  if(page.find(["Button","ComboBox"],labels.chatSettings).length)fail("CONTROL");
  const remove=page.get("Button",labels.remove);
  const input=direct[0];
  return {kind:labels.videoName.test(input.name)?"video":"image",input,submit,remove,
    settings:page.get(["Button","ComboBox"],labels.trigger)};
}
const ariaRoles=new Map(Object.entries({
  heading:"Heading",button:"Button",link:"Hyperlink",menuitem:"MenuItem",menuitemradio:"MenuItem",
  menuitemcheckbox:"MenuItem",textbox:"Edit",checkbox:"CheckBox",radio:"RadioButton",img:"Image",
  group:"Group",dialog:"Dialog",alertdialog:"Dialog",menu:"Menu",combobox:"ComboBox",option:"ListItem"
}));
export function windowsPage(nodes,fail) {
  if(!Array.isArray(nodes) || !nodes.length || nodes.length>2400)fail("PAGE");
  const indexes=new Map(), all=[], items=[], pending=new Set(),panels=[],tiles=new Map();
  for(const raw of nodes){
    if(!raw || !raw.id || typeof raw.id!=="string" || indexes.has(raw.id) ||
       typeof raw.name!=="string" || typeof raw.role!=="string")fail("PAGE");
    const parent=raw.parent ? indexes.get(raw.parent) : null;
    if(raw.parent && !parent)fail("PAGE");
    const depth=parent?parent.depth+1:0;
    if(depth>64)fail("PAGE");
    const role=raw.heading ? "Heading" : ariaRoles.get(raw.aria?.toLowerCase()) || raw.role;
    const name=clean(raw.name);
    const node={...raw,name,role,depth};
    indexes.set(raw.id,node);
    if(parent?.hidden || ["Document","Password"].includes(role)){
      node.hidden=true;
      continue;
    }
    if(parent?.panel){
      node.panel=parent.panel;
      node.panel.members.push(node);
      continue;
    }
    if(["Group","Dialog","Pane","Custom"].includes(role) && labels.account.test(name)){
      node.panel={members:[]};
      panels.push(node.panel);
      continue;
    }
    all.push(node);
    const movie=labels.movie.test(name);
    const container=["Group","Custom","ListItem","Pane"].includes(role);
    const tile=container && name && !movie ? node : parent?.tile;
    node.tile=tile;
    if(role==="Text"){
      if(labels.queued.test(name)){
        const item=tile||node;
        item.queued=true;
        pending.add(item);
      }
      if(tile && /^(?:100|[1-9]?\d)%$/.test(name)){
        tile.percent=parseInt(name,10);
        pending.add(tile);
      }
      if(tile)(tile.text??=[]).push(name);
    }
    let mode;
    if((container && movie) || (role==="Image" && labels.videoTile.test(name)))mode="video";
    if(role==="Image" && labels.imageTile.test(name))mode="image";
    if(mode){
      if(!tile || (tiles.has(tile.id)&&tiles.get(tile.id)!==mode))fail("ITEM");
      if(!tiles.has(tile.id)){
        items.push({mode,title:tile.name,node:tile});
        tiles.set(tile.id,mode);
      }
    }
  }
  const find=(role,pattern=/.*/)=>all.filter(node=>(Array.isArray(role)?role.includes(node.role):node.role===role) && pattern.test(node.name));
  const get=(role,pattern,code)=>unique(find(role,pattern),fail,code);
  // Check every snapshot, including price reads and the final read after
  // writing the prompt. The bottom toggle may still report "off" mid-transition.
  const agentSettings=find(["Button","ComboBox"],labels.agentSettings);
  if(agentSettings.length>1 || (agentSettings.length && find(["Button","ComboBox"],labels.trigger).length))fail("DRAFT");
  const media=items.map(({title,mode})=>({title,mode}));
  return {find,get,items,media,panels,hasAgentSettings:agentSettings.length===1,
    pending:[...pending],welcome:find("Button",labels.welcome).length>0 && !find("Button",labels.start).length,
    menu:find(["Menu","MenuItem"]).length>0,settings:find("RadioButton",labels.one).length>0};
}

export function inspectAccount(panel,fail) {
  const find=(role,re)=>panel.members.filter(n=>n.role===role && re.test(n.name));
  const close=unique(find("Button",labels.close),fail,"ACCOUNT");
  const emails=find("Text",/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/);
  const amounts=find("Hyperlink",labels.balance);
  const account={};
  if(emails.length===1 && find("Hyperlink",labels.switch).length===1)account.email=emails[0].name;
  if(amounts.length===1){
    const credits=Number(amounts[0].name.replace(/\D/g,""));
    if(Number.isSafeInteger(credits))account.credits=credits;
  }
  return {close,account};
}

export function priceFor(page,mode,model,fail) {
  const selected=page.find("RadioButton").filter(n=>n.selected===true);
  const direct=page.layout==="chats";
  const modes=page.find("RadioButton",labels.modes);
  if(page.menu || (direct ? modes.length || composer(page,fail).kind!==(mode.test("Video")?"video":"image")
     : selected.filter(n=>mode.test(n.name)).length!==1) ||
     selected.filter(n=>labels.one.test(n.name)).length!==1 ||
     selected.some(n=>/^[×x]\s*\d+$/i.test(n.name) && !labels.one.test(n.name)))fail("COST");
  const link=page.get("Hyperlink",flowPriceLabel,"COST");
  const credits=Number(link.name.replace(/\D/g,""));
  const settings=selected.map(n=>n.name).filter(v=>!mode.test(v)&&!labels.one.test(v));
  const aspect=page.find(["Button","ComboBox"],labels.aspect);
  if(aspect.length)settings.push(unique(aspect,fail,"COST").name.split(/[：:]\s*/).slice(1).join(":"));
  if(!Number.isSafeInteger(credits) || settings.filter(v=>/^\d+:\d+$/.test(v)).length!==1)fail("COST");
  if(mode.test("Video")){
    if(settings.filter(v=>/^\d{3,4}p\b/i.test(v)).length!==1)fail("COST");
    settings.push(page.get("Text",/^\d+\s*(?:Sec|秒)$/i,"COST").name);
  }
  const details=[model,...settings.map(x=>x.replace(/^(\d{3,4}p)\s+.*$/,"$1"))].join(" · ");
  return {credits,details,settings,...(direct?{direct:composer(page,fail).kind}:{})};
}
