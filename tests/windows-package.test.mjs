import test from "node:test";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const supported=["bash","zip","unzip"].every(command=>!spawnSync(command,["--version"],{stdio:"ignore"}).error);

// Markdown escapes the dot in `\.gemini` outside code. File Explorer needs
// every separator, including the first one immediately after %USERPROFILE%.
function checkWindowsGuide(text,{plain=false}={}) {
  const dir="%USERPROFILE%\\.gemini\\config\\plugins\\";
  const paths=text.split(/\r?\n/).map(line=>line.trim()).filter(line=>line.includes("%USERPROFILE%\\"));
  const literal=value=>plain ? value : "`"+value+"`";
  assert.deepEqual(paths,[literal(dir),literal(dir),literal(dir+"craft-flow\\plugin.json"),literal(dir)]);
  assert.match(text,/Antigravity App 2\.34\.0/);
  assert.match(text,/Clear local record/);
  assert.match(text,/清除本机记录/);
  assert.match(text,/unsigned/);
  assert.match(text,/Windows x64 预览版/);
}

test("Windows quick start preserves copyable paths and both language links in the repository",()=>{
  const docs=name=>fs.readFileSync(path.join(root,"docs",name),"utf8");
  const guide=docs("WINDOWS_QUICKSTART.md");
  checkWindowsGuide(guide);
  assert.equal(guide.split("](./WINDOWS_VERIFY.md)").length,3);
  assert.equal(docs("WINDOWS_VERIFY.md").split("](./WINDOWS_QUICKSTART.md)").length,3);
});

// A minimal header fixture for a build host without the Windows toolchain.
// It contains no machine code. Neither helper is run in the archive test.
function exeHeader(machine=0x8664) {
  const data=Buffer.alloc(512);
  data.write("MZ");
  data.writeUInt32LE(0x80,0x3c);
  data.write("PE",0x80);
  data.writeUInt16LE(machine,0x84);
  data.writeUInt16LE(1,0x86);
  data.writeUInt16LE(240,0x94);
  data.writeUInt16LE(2,0x96);
  data.writeUInt16LE(0x20b,0x98);
  return data;
}

test("Windows preview includes only the selected x64 helpers and Windows instructions, validates isolated startup and preserves the last good archive",{skip:!supported},t=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"cf-win-package-"));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const cwd=path.join(tmp,"checkout");
  const dest=path.join(tmp,"Windows 预览版");
  const home=path.join(tmp,"empty-home");
  for (const dir of [home,cwd]) fs.mkdirSync(dir);
  const env={HOME:home,USERPROFILE:home,PATH:process.env.PATH};
  const run=(cmd,...args)=>execFileSync(cmd,args,{cwd,env,stdio:"pipe",encoding:"utf8",timeout:60_000}).trim();
  for (const name of ["plugin.json","package.json","mcp_config.json","LICENSE","assets","dist","skills",
    "docs/WINDOWS_QUICKSTART.md","docs/WINDOWS_VERIFY.md","docs/FLOW_PACK_AUTHORING.md",
    "scripts/package-membership.sh","scripts/package-windows.mjs"]) {
    fs.cpSync(path.join(root,name),path.join(cwd,name),{recursive:true,filter:src=>path.basename(src)!=="windows"});
  }
  const helperDir=path.join(cwd,"dist/windows");
  const ui=path.join(helperDir,"flow-ui.exe");
  const media=path.join(helperDir,"flow-media.exe");
  fs.mkdirSync(helperDir,{recursive:true});
  fs.writeFileSync(ui,exeHeader());
  fs.writeFileSync(media,exeHeader());
  fs.writeFileSync(path.join(helperDir,"debug.exe"),"skip");
  fs.writeFileSync(path.join(cwd,"dist/.env"),"skip");
  fs.writeFileSync(path.join(cwd,"scripts/verify-windows.ps1"),"# fixture only");
  const pack=(...params)=>run(process.execPath,"scripts/package-windows.mjs",...params);
  const version=JSON.parse(fs.readFileSync(path.join(cwd,"package.json"))).version;
  const zip=pack(dest);
  assert.equal(zip,path.join(dest,"Craft-Flow-"+version+"-Windows-x64-preview.zip"));
  const bytes=fs.readFileSync(zip);
  const sums=path.join(dest,"SHA256.txt");
  const expectedDigest=createHash("sha256").update(bytes).digest("hex")+"  "+path.basename(zip)+"\n";
  assert.equal(fs.readFileSync(sums,"utf8"),expectedDigest);
  const entries=run("unzip","-Z1",zip).split("\n");
  assert.ok(entries.every(s=>s.startsWith("craft-flow/")));
  assert.deepEqual(entries.filter(s=>s.endsWith(".exe")).sort(),[
    "craft-flow/dist/windows/flow-media.exe","craft-flow/dist/windows/flow-ui.exe"
  ]);
  assert.ok(!entries.some(s=>/debug|\.env|node_modules|flow-link|FLOW_QUICKSTART/.test(s)));
  assert.ok(entries.includes("craft-flow/docs/WINDOWS_VERIFY.md"));
  assert.ok(entries.includes("craft-flow/verify-windows.ps1"));
  const read=name=>run("unzip","-p",zip,"craft-flow/"+name);
  const guide=read("README.md");
  const plain=read("00-START-HERE.txt");
  const checks=read("docs/WINDOWS_VERIFY.md");
  checkWindowsGuide(guide);
  checkWindowsGuide(plain,{plain:true});
  assert.ok(guide.startsWith("# Craft Flow · Windows x64 预览版 "+version+"\n"));
  assert.equal(guide.replaceAll("`",""),plain);
  assert.equal(guide.split("](docs/WINDOWS_VERIFY.md)").length,3);
  assert.equal(checks.split("](../README.md)").length,3);
  assert.match(checks,/verify-windows\.ps1 -Flow/);
  const skill=read("skills/craft-flow/SKILL.md");
  assert.match(skill,/Windows x64 preview/);
  assert.match(skill,/Open Flow Music[\s\S]*Import audio[\s\S]*MP3 or WAV up to 64 MiB/);
  assert.doesNotMatch(skill,/Connect current music chat|Prepare draft|Send once|Check track/);
  assert.match(skill,/\*\*Lyria API\*\* starts with Lyria 4/);
  const manifest=JSON.parse(read("plugin.json"));
  assert.equal(manifest.displayName,"Craft Flow (Windows Preview)");
  assert.match(manifest.description,/unsigned/);
  assert.doesNotMatch(read("plugin.json")+guide+skill,/\bMac(?:OS)?\b/i);
  // Synthetic PE certificate-directory layout only, no executable code or trust.
  const compared=path.join(tmp,"layout.zip");
  const compare=()=>run(process.execPath,path.join(root,"scripts/compare-windows-package.mjs"),zip,compared);
  run("unzip","-oq",zip,"-d",cwd);
  const change=(name,data)=>{
    fs.writeFileSync(path.join(cwd,"craft-flow",name),data);
    run("zip","-X","-q",compared,"craft-flow/"+name);
  };
  fs.copyFileSync(zip,compared);
  assert.throws(compare);
  const layout=Buffer.concat([exeHeader(),Buffer.alloc(24)]);
  layout.writeUInt32LE(512,0x98+144);
  layout.writeUInt32LE(24,0x98+148);
  layout.writeUInt32LE(24,512);
  layout.writeUInt16LE(0x200,516);
  layout.writeUInt16LE(2,518);
  layout.writeUInt32LE(91,0x98+64);
  for(const name of ["flow-ui","flow-media"])change("dist/windows/"+name+".exe",layout);
  assert.match(compare(),/Verify Windows trust separately/);
  const intact=fs.readFileSync(compared);
  layout[425]=99;
  change("dist/windows/flow-ui.exe",layout);
  assert.throws(compare,/Unexpected executable change/);
  fs.writeFileSync(compared,intact);
  change("README.md",guide+"different");
  assert.throws(compare,/Unexpected change in README/);
  fs.writeFileSync(sums,"separate product");
  assert.throws(()=>pack(dest),/dedicated Windows output/);
  assert.equal(fs.readFileSync(sums,"utf8"),"separate product");
  fs.writeFileSync(sums,"0".repeat(64)+"  "+path.basename(zip)+"\n");
  fs.utimesSync(ui,1,1);
  assert.ok(bytes.equals(fs.readFileSync(pack(dest))),"Repack changed with input timestamp");
  assert.equal(fs.readFileSync(sums,"utf8"),expectedDigest);
  assert.ok(!fs.existsSync(path.join(home,".gemini")),"Verifier touched user's plugin folder");
  const unchanged=()=>assert.ok(bytes.equals(fs.readFileSync(zip)),"Overwrote previous ZIP after a failed check");
  fs.writeFileSync(ui,exeHeader(0xaa64));
  assert.throws(()=>pack(dest),/Windows x64 executable/);
  unchanged();
  fs.writeFileSync(ui,Buffer.concat([exeHeader(),Buffer.from("C:\\Users\\fixture-only\\work","utf16le")]));
  assert.throws(()=>pack(dest),/private content/);
  unchanged();
  fs.unlinkSync(ui);
  assert.throws(()=>pack(dest),/flow-ui\.exe/);
  unchanged();
  fs.symlinkSync(media,ui);
  assert.throws(()=>pack(dest),/symlink/);
  unchanged();
  fs.unlinkSync(ui);
  fs.writeFileSync(ui,exeHeader());
  fs.writeFileSync(path.join(cwd,"debug-file"),"outside release");
  run("zip","-q",zip,"debug-file");
  assert.throws(()=>pack("--verify",zip),/Unexpected ZIP contents/);
});
