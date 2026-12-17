// Cross-compile the two self-contained x64 helpers with the Zig C++ toolchain.
// Build-time only. The running plugin resolves both relative to dist/server.cjs.
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const output=path.join(root,"dist","windows");
fs.mkdirSync(output,{recursive:true});
const temp=fs.mkdtempSync(path.join(output,".build-"));
const helpers=[
  ["flow-ui","flow-ui.cpp",[],["ole32","oleaut32","shell32","user32"]],
  ["flow-media","media.cpp",["-municode","-fno-exceptions","-fno-rtti","-nostdlib++","-Wall","-Wextra"],["mfplat","mfreadwrite","ole32"]]
];
try{
  for(const [name,source,flags,libs] of helpers){
    const file=path.join(temp,name+".exe");
    execFileSync("zig",["c++","-target","x86_64-windows-gnu","-std=c++17","-Os","-s",
      ...flags,"native/windows/"+source,"-o",file,...libs.map(v=>"-l"+v)],{cwd:root,stdio:"inherit"});
    const pe=fs.readFileSync(file);
    const offset=pe.readUInt32LE(0x3c);
    if(pe.readUInt16LE(0)!==0x5a4d || pe.readUInt32LE(offset)!==0x4550 ||
       pe.readUInt16LE(offset+4)!==0x8664 || pe.readUInt16LE(offset+24)!==0x20b)
      throw new Error("Expected x64 PE32+ binary");
    console.log(name+".exe",pe.length,"bytes");
  }
  for(const [name] of helpers)fs.renameSync(path.join(temp,name+".exe"),path.join(output,name+".exe"));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
