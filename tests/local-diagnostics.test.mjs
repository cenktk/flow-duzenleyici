import test from "node:test";
import assert from "node:assert/strict";
import {buildSync} from "esbuild";
import vm from "node:vm";
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

test("Diagnostics serialize only allowlisted states. No free text, addresses, tokens or paths",()=>{
  const sandbox={module:{exports:{}}};
  vm.runInNewContext(buildSync({entryPoints:["src/ui/diagnostics.ts"],bundle:true,format:"cjs",write:false}).outputFiles[0].text,sandbox);
  const {diagnosticText}=sandbox.module.exports;
  const secret="private@example.invalid";
  const report=diagnosticText("0.4.8",{platform:"win32",arch:"x64",nodeVersion:"24.1.1",ffmpegPath:secret,chromePath:secret},
    {downloads:{custom:true,name:secret},email:secret,issue:"timeout",recovery:"review",connected:true});
  assert.match(report,/win32 x64/);
  assert.match(report,/Downloads custom .*timeout/);
  assert.match(report,/Recovery review/);
  const fake={platform:secret,arch:secret,nodeVersion:secret,issue:secret,recovery:secret,support:secret,downloads:{name:secret}};
  assert.doesNotMatch(report+diagnosticText(secret,fake,fake),/private|@|example/);
});

test("Mac Dock discovers local ffmpeg and sibling ffprobe without a shell PATH or Homebrew",{skip:process.platform!=="darwin"},t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"cf-localbin-"));
  t.after(()=>fs.rmSync(home,{force:true,recursive:true}));
  const bin=path.join(home,".local","bin");
  fs.mkdirSync(bin,{recursive:true});
  for(const file of ["ffmpeg","ffprobe"])fs.writeFileSync(path.join(bin,file),"fixture",{mode:0o700});
  const probe=`
    import fs from "node:fs";
    const access=fs.accessSync;
    fs.accessSync=(file,mode)=>{
      if(!file.startsWith(process.env.HOME+"/.local/bin/")) throw Error("not installed");
      access(file,mode);
    };
    const {getRuntimeHealth}=await import("./src/engines/runtime-env.mjs");
    const {ffmpegPath,ffprobePath}=getRuntimeHealth();
    console.log(JSON.stringify([ffmpegPath,ffprobePath]));
  `;
  const result=execFileSync(process.execPath,["--input-type=module","-e",probe],{env:{HOME:home,PATH:""},encoding:"utf8"});
  assert.deepEqual(JSON.parse(result),["ffmpeg","ffprobe"].map(f=>path.join(bin,f)));
  assert.match(fs.readFileSync("install.sh","utf8"),/\$HOME\/\.local\/bin\/ffmpeg/);
});
