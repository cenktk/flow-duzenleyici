// Optional macOS install. Does not enable developer mode, modify browser
// preferences or load the extension. Users choose "Load unpacked" in Chrome.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

if (process.platform !== "darwin") throw new Error("The local Chrome helper is currently available on macOS.");
const source = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(os.homedir(), ".gemini/antigravity/plugin_data/craft-flow/flow-link");
const dir = path.join(os.homedir(), "Library/Application Support/Google/Chrome/NativeMessagingHosts");
const name = "com.craftflow.link";
const registration = path.join(dir, name+".json");
const launcher = path.join(target, "start");
const manifest = JSON.parse(fs.readFileSync(path.join(source,"extension/manifest.json"),"utf8"));
const id = createHash("sha256").update(Buffer.from(manifest.key,"base64")).digest("hex")
  .slice(0,32).replace(/./g, c=>String.fromCharCode(97+parseInt(c,16)));
if (fs.existsSync(registration) && (fs.lstatSync(registration).isSymbolicLink() ||
    JSON.parse(fs.readFileSync(registration,"utf8")).path !== launcher)) {
  throw new Error("Another application has already registered this host.");
}
if (process.argv[2] === "--remove") {
  fs.rmSync(registration, {force:true});
  console.log("Removed the Chrome registration. Remove Craft Flow Link in chrome://extensions.");
  process.exit();
}
process.umask(0o077);
fs.mkdirSync(dir,{recursive:true});
const extension = path.join(target,"extension");
for (const folder of [target,extension]) {
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  if (!fs.lstatSync(folder).isDirectory()) throw new Error("Invalid helper folder");
}
function install(dest, data, mode=0o600) {
  const tmp=dest+"."+process.pid;
  fs.writeFileSync(tmp,data,{mode,flag:"wx"});
  fs.renameSync(tmp,dest);
}
for (const file of ["host.mjs","extension/manifest.json","extension/worker.js","extension/project.js"]) {
  install(path.join(target,file),fs.readFileSync(path.join(source,file)));
}
const shellQuote = text => "'" + text.replaceAll("'", "'\\''") + "'";
install(launcher, "#!/bin/sh\nexec "+shellQuote(process.execPath)+" "+shellQuote(path.join(target,"host.mjs"))+' "$@"\n',0o700);
install(registration, JSON.stringify({
  name, description:"Craft Flow Link", path:launcher, type:"stdio",
  allowed_origins:["chrome-extension://"+id+"/"],
},null,2)+"\n");
console.log("Chrome · Load unpacked →",extension);
