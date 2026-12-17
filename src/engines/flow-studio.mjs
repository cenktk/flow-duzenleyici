// A single project linked by the user via the Chrome toolbar. The relay uses
// a local Unix socket and is only running while the selected page is connected.
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { watchFlowOriginal } from "./flow-download.mjs";

const errors = {
  LINK: "请在 Chrome 打开一个 Flow 项目，点击 Craft Flow Link，再回到插件检查连接。",
  CHANGED: "项目或生成设置已变化，或报价已过期。请重新查看积分。",
  EDITOR: "未识别到 Flow 编辑器。请打开项目的素材库并检查页面。",
  DRAFT: "Flow 页面上已有草稿或参考素材，请先处理。",
  AGENT: "请先在项目中关闭 Flow Agent，再查看单次生成的积分。",
  MENU: "未打开 Flow 设置菜单，请检查项目。",
  MODE: "未识别图片或视频选项，未提交。",
  COUNT: "没有找到单份生成选项，未提交。",
  SELECTION: "未能核实所选项目设置，未提交。",
  FORMAT: "此预览并非可导入的 MP4，请下载原始视频后导入。",
  SOURCE: "此预览没有可用的媒体资源，请下载后导入。",
  UNAVAILABLE: "官网未提供可下载的预览，请从项目下载原始作品后导入。",
  SETTINGS: "未确认官网的生成类型或数量。请关闭设置后再试。",
  COST: "无法核实单次生成积分，未提交。",
  INPUT: "未能确认提示词，请查看官网草稿。未提交。",
  UNCONFIRMED: "官网没有确认已接收任务。请先检查原项目和草稿，插件不会重复提交。",
  FAILED: "无法确认任务结果。请先检查原项目，插件不会重复提交。",
  BUSY: "另一个操作正在进行，请稍候。",
  EMPTY: "当前项目中未找到可见的同类作品。",
  VIDEO: "网页尚未载入视频。请在项目中预览该视频，或下载 MP4 后导入。",
  MEDIA: "浏览器未提供可读取的作品，请使用 Flow 的下载功能后导入。",
  SIZE: "图片最大支持 6 MB，视频最大支持 128 MB。",
  DOWNLOAD: "未能取回作品。请先查看官网结果，或下载后导入，无需重复生成。",
  TITLE: "无法唯一确认首条视频的标题。请检查连接，或下载 MP4 后导入。",
  SUBMENU: "无法打开作品的下载菜单。请关闭网页菜单后再取回。",
  ORIGINAL: "未找到「原始尺寸」选项。未选择任何升级或付费选项。",
  ACK: "本机未准备好接收原片。请检查 Craft Flow Link 版本。",
};
function fail(code) { throw new Error(errors[code]||errors.FAILED); }
function exchange(file, args, signal, handle) {
  return new Promise((resolve,reject)=>{
    signal?.throwIfAborted();
    const socket=net.createConnection(file);
    const abort=()=>socket.destroy(new Error(errors.FAILED));
    signal?.addEventListener("abort",abort,{once:true});
    socket.setEncoding("utf8");
    let pending="";
    const offline=()=> {
      if (args.action==="status" || args.action==="disconnect") return resolve({connected:false});
      reject(new Error(args.action==="generate" ? errors.FAILED : errors.LINK));
    };
    socket.once("connect",()=>socket.write(JSON.stringify(args)+"\n"));
    socket.setTimeout(args.action==="status"?5000:args.action==="generate"?540000:75000,()=>socket.destroy());
    socket.on("error",offline);
    socket.on("close",()=>{
      signal?.removeEventListener("abort",abort);
      offline();
    });
    socket.on("data",part=>{
      try {
        pending+=part;
        while (pending.includes("\n")) {
          const n=pending.indexOf("\n");
          if (n>900000) fail("SIZE");
          const msg=JSON.parse(pending.slice(0,n));
          pending=pending.slice(n+1);
          if (Object.hasOwn(errors,msg.error)) fail(msg.error);
          if (msg.error) fail("FAILED");
          if (args.linkId && args.action!=="disconnect" && msg.linkId!==args.linkId) fail("CHANGED");
          if (msg.chunk || msg.progress) {
            handle(msg);
            if (msg.progress==="original") socket.write('{"action":"downloadReady"}\n');
          }
          else { resolve(msg); socket.end(); return; }
        }
        if (pending.length>900000) fail("SIZE");
      } catch(e) {reject(e);socket.destroy();}
    });
  });
}
export function createFlowStudio(dir, {receiveOriginal = watchFlowOriginal} = {}) {
  const file=path.join(dir,"flow-link","bridge.sock");
  let quote, busy=false;
  const publicStatus = msg => msg.connected && typeof msg.linkId==="string" ?
    {connected:true,linkId:msg.linkId,title:String(msg.title||"").slice(0,100),images:Number(msg.images)||0,videos:Number(msg.videos)||0,
      originals:msg.originals===true,firstVideo:typeof msg.firstVideo==="string"?msg.firstVideo.slice(0,160):""}
    : {connected:false,helper:fs.existsSync(path.join(dir,"flow-link","start"))};
  return {
    async request(args, {signal,save,progress=()=>{}}={}) {
      const {action,mode,projectId,linkId}=args;
      if (busy) fail("BUSY");
      busy=true;
      let temp, download;
      try {
        if (action==="status") return publicStatus(await exchange(file,{action},signal));
        if (!linkId) fail("LINK");
        if (action==="disconnect") {
          quote=null;
          await exchange(file,{action,linkId},signal);
          return publicStatus({});
        }
        if (!["image","video"].includes(mode)) fail("CHANGED");
        const cmd={action,mode,linkId};
        const downloadOriginal=mode==="video" && args.downloadOriginal===true;
        const prompt=typeof args.prompt==="string"?args.prompt.trim():"";
        if (action==="quote") {
          quote=null;
          if (!prompt || prompt.length>5000) fail("INPUT");
          const quoteId=randomUUID();
          // Keep the prompt inside Craft Flow until the user confirms.
          const msg=await exchange(file,{...cmd,quoteId},signal);
          const {credits,details}=msg;
          if (!msg.connected || msg.mode!==mode || !Number.isSafeInteger(credits) || credits<0 || !details) fail("COST");
          if (downloadOriginal && msg.originals!==true) fail("ACK");
          quote={quoteId,projectId,linkId,mode,prompt,credits,downloadOriginal,expires:Date.now()+120000};
          return {...publicStatus(msg),credits,details,quoteId};
        }
        if (action==="generate") {
          const prior=quote;
          quote=null;
          if (!prior || prior.quoteId!==args.quoteId || prior.projectId!==projectId ||
              prior.linkId!==linkId || prior.mode!==mode || prior.prompt!==prompt ||
              prior.credits!==args.credits || prior.downloadOriginal!==downloadOriginal || prior.expires<=Date.now()) fail("CHANGED");
          Object.assign(cmd,{prompt,credits:prior.credits,quoteId:prior.quoteId});
        } else if (action!=="latest") fail("CHANGED");
        if (downloadOriginal) {
          cmd.downloadOriginal=true;
          if (action==="latest") {
            if (!args.videoTitle || typeof args.videoTitle!=="string" || args.videoTitle.length>160) fail("TITLE");
            cmd.videoTitle=args.videoTitle;
          }
        }
        let size=0, expected;
        temp=fs.mkdtempSync(path.join(os.tmpdir(),"cf-link-"));
        const output=path.join(temp,mode==="video"?"clip.mp4":"image");
        const result=await exchange(file,cmd,signal,msg=>{
          if (msg.progress==="original") {
            if (!downloadOriginal || download || size || (action==="latest" && msg.title!==cmd.videoTitle)) fail("TITLE");
            download=receiveOriginal(msg.title,output,{signal});
            return progress(50,100,"Google Flow · 正在接收原片，最多等待 60 秒");
          }
          if (download || (downloadOriginal && msg.chunk)) fail("DOWNLOAD");
          if (msg.progress) return progress(1,100,"Google Flow · 正在等待作品");
          if (!Number.isSafeInteger(msg.total) || msg.total<1 || msg.total>(mode==="video"?128:6)*1024*1024) fail("SIZE");
          expected??=msg.total;
          if (msg.offset!==size || expected!==msg.total || typeof msg.chunk!=="string" || !/^[A-Za-z0-9+/]+=*$/.test(msg.chunk)) fail("DOWNLOAD");
          const data=Buffer.from(msg.chunk,"base64");
          if (!data.length || size+data.length>expected) fail("DOWNLOAD");
          fs.writeFileSync(output,data,{flag:size?"a":"wx",mode:0o600});
          size+=data.length;
          progress(Math.round(size*99/expected),100,"Google Flow · 正在取回作品");
        });
        if (!result.complete) fail("DOWNLOAD");
        if (downloadOriginal) {
          if (!download || !result.downloaded) fail("DOWNLOAD");
          await download.result;
        } else if (!size || size!==expected) fail("DOWNLOAD");
        signal?.throwIfAborted();
        return await save(output,mode);
      } finally {
        download?.cancel();
        busy=false;
        if (temp) fs.rmSync(temp,{recursive:true,force:true});
      }
    }
  };
}
