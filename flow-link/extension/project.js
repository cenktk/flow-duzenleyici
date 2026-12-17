// Runs in an isolated world on the one document granted with activeTab.
// Only the visible editor, its settings, and rendered media are used.
(() => {
  const project = () => location.origin === "https://flow.google.com" &&
    /^\/project\/([a-zA-Z0-9_-]{1,128})\/?$/.exec(location.pathname)?.[1];
  const scope = project();
  if (!scope) return false;
  const ready = port => {
    if (port.sender?.id !== chrome.runtime.id || port.name !== "craft-flow:"+scope) return;
    chrome.runtime.onConnect.removeListener(ready);
    let live = true, current, approved, downloadReady;
    const failure = code => { throw new Error(code); };
    const ensure = id => {
      if (!live || id !== current) failure("CANCELLED");
      if (project() !== scope) failure("CHANGED_PROJECT");
    };
    const send = (id,data) => { ensure(id); port.postMessage({id,...data}); };
    const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
    const wait = async(id,fn,code,ms=4500) => {
      const until = Date.now()+ms;
      do {
        ensure(id);
        const result=fn();
        if (result) return result;
        await delay(100);
      } while (Date.now()<until);
      failure(code);
    };
    const visible = el => !!el?.getClientRects().length && getComputedStyle(el).visibility!=="hidden";
    const list = (selector,root=document) => [...root.querySelectorAll(selector)].filter(visible);
    const clean = value => String(value||"").replace(/\s+/g," ").trim();
    const label = el => clean(el.getAttribute("aria-label") || el.innerText || el.alt);
    const unique = items => items.length===1 ? items[0] : null;
    const button = re => unique(list("button,[role=button]").filter(el=>re.test(label(el))));
    const settings = () => button(/^(Settings trigger|生成设置|设置触发器)$/i);
    const start = () => button(/^(Start generation|开始生成)$/i);
    const box = () => unique(list('[contenteditable="true"][role=textbox], [contenteditable="true"][data-slate-editor], textarea[aria-label*="create"], [contenteditable="true"][aria-label*="create"]'));
    const title = () => clean(document.querySelector("h1")?.innerText||document.title.replace(/^Google Flow\s*[-–·]\s*/,"")).slice(0,100);
    const disabled = el => !el || el.disabled || el.getAttribute("aria-disabled")==="true";
    const text = el => clean(el.value ?? el.innerText).replace(/[\u200b\ufeff]/g,"").trim();
    const checked = el => el?.checked || el?.getAttribute("aria-checked")==="true" || el?.dataset.state==="checked";
    const radios = () => list('[role=radio], input[type=radio]');
    const optionLabel = el => {
      const node=el.cloneNode(true);
      node.querySelectorAll('[aria-hidden="true"],i,svg,[class*="material-symbols"]').forEach(x=>x.remove());
      return clean(el.getAttribute("aria-label") || node.textContent) || label(el);
    };
    const byName = re => unique(radios().filter(el=>re.test(optionLabel(el)) ||
      String(el.innerText||"").split("\n").some(line=>re.test(clean(line)))));
    const press = el => {
      // Some popup triggers open on pointerdown, others on click.
      const opts={bubbles:true,cancelable:true,view:window,button:0,pointerType:"mouse",isPrimary:true};
      const normal=el.dispatchEvent(new PointerEvent("pointerdown",{...opts,buttons:1}));
      if (normal) el.dispatchEvent(new MouseEvent("mousedown",{...opts,buttons:1}));
      el.dispatchEvent(new PointerEvent("pointerup",opts));
      if (normal) el.dispatchEvent(new MouseEvent("mouseup",opts));
      el.click();
    };
    const one = () => byName(/^[×x]\s*1$/i);
    const kind = mode => byName(mode==="image"?/^(Image|图片|图像)$/i:/^(Video|视频)$/i);
    const tiles = mode => {
      const sel = mode==="image" ? 'img[alt="Tile displaying a user\'s image"],img[alt="显示用户图片的图块"]'
        : 'img[alt="Generated video thumbnail"],[aria-label="Generated video"],img[alt="生成的视频缩略图"],[aria-label="生成的视频"]';
      const all = list(sel);
      return all.filter(el=>!all.some(parent=>parent!==el && parent.contains(el)));
    };
    const videoTitle = tile => {
      for (let node=tile?.parentElement,i=0;node && i<8;i++,node=node.parentElement) {
        const name=clean(node.getAttribute("aria-label"));
        if (!name || /^(Generated video|生成的视频)$/i.test(name)) continue;
        if (tiles("video").filter(other=>node.contains(other)).length!==1) return "";
        return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]{0,159}$/u.test(name)?name:"";
      }
      return "";
    };
    const status = () => ({connected:!!settings() && !!start(),title:title(),images:tiles("image").length,
      videos:tiles("video").length,originals:true,firstVideo:videoTitle(tiles("video")[0])});
    const menuItem = re => unique(list('[role="menuitem"]').filter(el=>{
      if (disabled(el)) return false;
      const node=el.cloneNode(true);
      node.querySelectorAll('i,svg,[aria-hidden="true"],[class*="material-symbols"]').forEach(icon=>icon.remove());
      return [label(el),optionLabel(el),clean(node.textContent)].some(s=>re.test(s));
    }));
    async function original(id,tile,expected) {
      const name=videoTitle(tile);
      if (!name || name!==expected || tiles("video").filter(t=>videoTitle(t)===name).length!==1) failure("TITLE");
      if (list('[role="menuitem"]').length) failure("SUBMENU");
      const stillSelected=()=> {
        ensure(id);
        if (!visible(tile) || tiles("video")[0]!==tile || videoTitle(tile)!==name) failure("TITLE");
      };
      stillSelected();
      const rect=tile.getBoundingClientRect();
      const position={clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2};
      const evt={...position,bubbles:true,cancelable:true,view:window,button:2,buttons:2,pointerType:"mouse"};
      tile.dispatchEvent(new PointerEvent("contextmenu",evt));
      const download = await wait(id,()=>menuItem(/^(Download|下载)$/i),"SUBMENU",3000);
      stillSelected();
      press(download);
      // Reject all paid or upscaled variants. Only accept an explicit original-size entry.
      const resolution=/^(?:(?:\d{3,4}p|[248]k)\s*)?(?:Original size|原始尺寸|原始大小|原始分辨率)(?:\s*[（(](?:\d{3,4}p|[248]k)[)）])?$/i;
      const choice=await wait(id,()=>menuItem(resolution),"ORIGINAL",3000);
      stillSelected();
      send(id,{progress:"original",title:name});
      await wait(id,()=>downloadReady===id,"ACK",4500);
      stillSelected();
      if (choice!==menuItem(resolution)) failure("ORIGINAL");
      choice.click();
      return {complete:true,downloaded:true};
    }
    function empty() {
      if (!settings() || !start() || !box()) failure("EDITOR");
      if (!disabled(start()) || text(box()) || box().querySelector("img,video,[contenteditable=false]:not([data-slate-placeholder])")) failure("DRAFT");
      if (button(/^Flow Agent$/i)?.getAttribute("aria-pressed")==="true") failure("AGENT");
    }
    async function quote(id,mode,verify=false) {
      empty();
      if (one()) failure("SETTINGS");
      press(settings());
      try {
        await wait(id,()=>radios().length,"MENU");
        for (const find of [()=>kind(mode),one]) {
          const radio=await wait(id,find,find===one?"COUNT":"MODE");
          if (!checked(radio)) {
            if (verify) failure("CHANGED");
            press(radio);
            await wait(id,()=>checked(find()),"SELECTION");
          }
        }
        const read = () => {
          if (!checked(kind(mode)) || !checked(one())) return null;
          const price = unique(list("a,[role=link]").map(el=>clean(el.innerText)).filter(s=>/^[\d,]+\s*(?:AI\s*)?(?:credits?|积分|点数)$/i.test(s)));
          if (!price) return null;
          const credits = Number(price.replace(/[^0-9]/g,""));
          const family=button(/Select model family|选择模型/i);
          const selected=radios().filter(checked).map(el=>optionLabel(el).replace(/(\d+[pk])(?:info.*|\s.*)$/i,"$1"));
          const length=list('[role=slider][aria-label="Length"],[role=slider][aria-label="时长"]')[0];
          let duration="";
          const aspect=button(/^(Aspect ratio|宽高比|画幅)[：:]/i);
          const ratio=(aspect?label(aspect):"").match(/\d+:\d+/)?.[0];
          const model=clean(family?.innerText).replace(/\s*arrow_drop_down/g,"");
          if (mode==="video") {
            let group=length||family;
            for (let i=0;group && i<8 && !duration;i++,group=group.parentElement) {
              duration=clean(group.innerText).match(/(?:Length|时长)\s*(\d+)\s*(?:Sec|秒)/i)?.[1]||"";
            }
            if (!duration) {
              const values=list("label,span,div,p").filter(el=>el.children.length<6)
                .map(el=>clean(el.innerText).match(/^(?:Length|时长)?\s*(\d+)\s*(?:Sec|秒)$/i)?.[1]).filter(Boolean);
              if (new Set(values).size===1) duration=values[0];
            }
          }
          const details=[model,...selected,ratio,duration && duration+"s"].filter(Boolean).join(" · ").slice(0,260);
          if (!Number.isSafeInteger(credits) || !details) return null;
          return {credits,details,mode};
        };
        await delay(550);
        const first=await wait(id,read,"COST");
        await delay(450);
        ensure(id);
        if (JSON.stringify(read())!==JSON.stringify(first)) failure("COST");
        return first;
      } finally {
        if (live && project()===scope && (one() || settings()?.getAttribute("aria-expanded")==="true")) settings() && press(settings());
      }
    }
    async function sendMedia(id,mode,tile) {
      ensure(id);
      if (!tile || !visible(tile)) failure("EMPTY");
      let el=tile;
      if (mode==="video") {
        const video=()=>tile.matches("video")?tile:tile.querySelector("video");
        if (!video()?.currentSrc) {
          for (const type of ["pointerover","mouseover","mouseenter"]) {
            tile.dispatchEvent(new MouseEvent(type,{bubbles:true,view:window}));
          }
        }
        el=await wait(id,()=>{
          const first=tiles(mode)[0];
          const active=tile.isConnected?video():first?.matches("video")?first:first?.querySelector("video");
          return active?.currentSrc && active;
        },"VIDEO",6500);
      }
      // Never forward a media URL or request access to other origins. Only
      // read a resource the selected media element can display, subject to CORS.
      const src=el.currentSrc||el.src;
      if (!src || !/^(https:|blob:https:\/\/flow\.google\.com\/)/.test(src)) failure("SOURCE");
      let blob;
      try {
        const response=await fetch(src,{credentials:"omit", referrerPolicy:"no-referrer",signal:AbortSignal.timeout(45000)});
        if (!response.ok) failure("UNAVAILABLE");
        if (Number(response.headers.get("Content-Length"))>128*1024*1024) failure("SIZE");
        blob=await response.blob();
        if (mode==="video" && await blob.slice(4,8).text()!=="ftyp") failure("FORMAT");
        if (mode==="image" && !blob.type.startsWith("image/")) failure("FORMAT");
      } catch (error) {
        if (mode==="video") failure(["SIZE","FORMAT","UNAVAILABLE"].includes(error.message)?error.message:"MEDIA");
        const canvas=document.createElement("canvas");
        canvas.width=el.naturalWidth;
        canvas.height=el.naturalHeight;
        if (!canvas.width || !canvas.height || canvas.width*canvas.height>20000000) failure("MEDIA");
        try {
          canvas.getContext("2d").drawImage(el,0,0);
          blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
        } catch { failure("MEDIA"); }
      }
      if (!blob?.size || blob.size>(mode==="video"?128:6)*1024*1024) failure("SIZE");
      const step=384*1024;
      for (let offset=0;offset<blob.size;offset+=step) {
        ensure(id);
        const reader=new FileReader();
        const data=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result.split(",")[1]);
          reader.onerror=()=>reject(new Error("MEDIA"));
          reader.readAsDataURL(blob.slice(offset,offset+step));
        });
        send(id,{chunk:data,offset,total:blob.size});
      }
      return {complete:true};
    }
    async function generate(id,msg) {
      const prior=approved;
      approved=null;
      if (!prior || prior.quoteId!==msg.quoteId || prior.mode!==msg.mode || msg.credits!==prior.credits ||
          prior.expires<=Date.now() || !msg.prompt?.trim() || msg.prompt.length>5000) failure("CHANGED");
      const now=await quote(id,msg.mode,true);
      if (now.credits!==prior.credits || now.details!==prior.details || prior.expires<=Date.now()) failure("CHANGED");
      ensure(id);
      empty();
      const before=tiles(msg.mode);
      const editor=box();
      editor.focus();
      if (!document.execCommand("insertText",false,msg.prompt)) failure("INPUT");
      await wait(id,()=>!disabled(start()),"INPUT");
      // The editor's draft state may lag its DOM update. Give it time to settle,
      // then require the same text, document and one enabled submit control.
      await delay(700);
      ensure(id);
      const submit=start();
      if (disabled(submit) || editor!==box() || text(editor)!==clean(msg.prompt) || prior.expires<=Date.now()) failure("INPUT");
      press(submit);
      // A button event is not proof of acceptance. Never replay a click, even
      // when the website still shows the original draft.
      await wait(id,()=>{
        const field=box();
        return (field && !text(field)) || tiles(msg.mode).length>before.length;
      },"UNCONFIRMED",15000);
      send(id,{progress:1});
      // One confirmed click only. An ambiguous outcome must never be retried.
      const until=Date.now()+480000;
      while (Date.now()<until) {
        await delay(2000);
        ensure(id);
        const after=tiles(msg.mode);
        if (after.length>before.length+1) failure("FAILED");
        if (after.length===before.length+1 && !before.includes(after[0])) {
          if (msg.mode==="video" && msg.downloadOriginal===true) {
            try {
              const name=await wait(id,()=>videoTitle(after[0]),"TITLE",8000);
              return await original(id,after[0],name);
            } catch { failure("DOWNLOAD"); }
          }
          try { return await sendMedia(id,msg.mode,after[0]); } catch { failure("DOWNLOAD"); }
        }
      }
      failure("FAILED");
    }
    port.onDisconnect.addListener(()=>{live=false;approved=null;current=null;});
    port.onMessage.addListener(async msg=>{
      const {id,action,mode}=msg;
      if (action==="cancel") { if (current===id) current=null; return; }
      if (action==="downloadReady") { if (current===id) downloadReady=id; return; }
      if (!live || current) return port.postMessage({id,error:"BUSY"});
      current=id;
      downloadReady=null;
      try {
        ensure(id);
        if (action==="status") return send(id,status());
        if (!["image","video"].includes(mode)) failure("CHANGED");
        if (action==="latest") {
          const tile=tiles(mode)[0];
          if (mode==="video" && msg.downloadOriginal===true) return send(id,await original(id,tile,msg.videoTitle));
          return send(id,await sendMedia(id,mode,tile));
        }
        if (action==="quote") {
          approved=null;
          const result=await quote(id,mode);
          approved={...result,quoteId:msg.quoteId,expires:Date.now()+120000};
          return send(id,{...status(),...result});
        }
        if (action==="generate") return send(id,await generate(id,msg));
        failure("CHANGED");
      } catch (e) {
        if (live && current===id) port.postMessage({id,error:e.message});
      } finally {
        if (current===id) current=null;
      }
    });
  };
  chrome.runtime.onConnect.addListener(ready);
  return scope;
})();
