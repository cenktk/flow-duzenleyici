import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {unpackUpdate} from "../src/engines/plugin-update.mjs";

const {version}=JSON.parse(readFileSync(new URL("../plugin.json",import.meta.url)));
assert.equal(process.argv.length,4,"Pass the original and the signed Windows ZIP");
const [before,after]=await Promise.all(process.argv.slice(2).map(p=>unpackUpdate(readFileSync(p),"win32",version,"preview")));
assert.deepEqual([...before.keys()].sort(),[...after.keys()].sort());
for(const [name,bytes] of before){
  const next=after.get(name);
  if(!/^dist\/windows\/flow-(ui|media)\.exe$/.test(name)){
    assert.ok(bytes.equals(next),"Unexpected change in "+name);
    continue;
  }
  // An Authenticode signature appends an aligned WIN_CERTIFICATE. Only
  // CheckSum and the security directory may change inside the original PE32+.
  const optional=bytes.readUInt32LE(60)+24;
  const security=optional+112+8*4;
  assert.equal(bytes.readUInt16LE(optional),0x20b);
  assert.equal(bytes.readBigUInt64LE(security),0n);
  const start=next.readUInt32LE(security),length=next.readUInt32LE(security+4);
  assert.equal(start,Math.ceil(bytes.length/8)*8);
  assert.ok(length>8 && start+length===next.length);
  assert.ok(next.subarray(bytes.length,start).every(b=>b===0));
  const original=Buffer.from(next.subarray(0,bytes.length));
  for (const [pos,n] of [[optional+64,4],[security,8]]) bytes.copy(original,pos,pos,pos+n);
  assert.ok(bytes.equals(original),"Unexpected executable change in "+name);
}
console.log("Package contents match except for helper signature fields. Verify Windows trust separately.");
