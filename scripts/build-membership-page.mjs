// Build a self-contained Mac demo from a verified release and its own samples.
// node scripts/build-membership-page.mjs /path/to/Craft-Flow-x.y.z-Mac.zip photo.jpg clip.mp4
import {readFileSync,writeFileSync} from "node:fs";
import {basename,dirname,join,resolve} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const [zip,photo,clip]=process.argv.slice(2).map(file=>resolve(file));
if(!zip || !photo || !clip)throw Error("Provide the release ZIP, a JPEG and an MP4.");
const {version}=JSON.parse(readFileSync(join(root,"plugin.json"),"utf8"));
if(!/^\d+\.\d+\.\d+$/.test(version)||basename(zip)!=="Craft-Flow-"+version+"-Mac.zip")throw Error("Release version mismatch");
execFileSync("bash",["scripts/verify-membership.sh",zip],{cwd:root,stdio:["ignore",2,2]});
const release=readFileSync(zip);
const jpg=readFileSync(photo),mp4=readFileSync(clip);
if(jpg.readUInt16BE(0)!==0xffd8 || mp4.toString("ascii",4,8)!=="ftyp")throw Error("Expected a JPEG and an MP4.");
const fields={
  price: readFileSync(join(root,"docs/screenshots/zh-flow-price.png")).toString("base64"),
  accounts: readFileSync(join(root,"docs/screenshots/zh-flow-accounts.png")).toString("base64"),
  logo: readFileSync(join(root,"assets/logo.svg")).toString("base64"),
  version, filename:basename(zip), size:Math.ceil(release.length/1024),
  sha:createHash("sha256").update(release).digest("hex"),
  zip:release.toString("base64"),photo:jpg.toString("base64"),clip:mp4.toString("base64")
};
const template=readFileSync(join(root,"docs/flow-demo.html.in"),"utf8");
const page=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
  if(!Object.hasOwn(fields,key))throw Error("Unknown template field "+key);
  return fields[key];
});
const output=join(dirname(zip),"Craft-Flow-Mac.html");
writeFileSync(output,page);
console.log(output);
