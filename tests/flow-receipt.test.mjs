import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { macReceipt } from "../src/engines/flow-receipt.mjs";

const now = 1_700_000_000_000;
const uuid = "11111111-1111-4111-8111-111111111111";
const job = {
  id:"mac-" + uuid, url:"https://flow.google.com/project/" + uuid, mode:"image",
  projectHash:"a".repeat(64), titleHash:"b".repeat(64), beforeHashes:["c".repeat(64)],
  expires:now + 1_800_000, uncertain:true
};
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-receipt-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = path.join(dir, "flow-pending.json");
  const write = (target, payload, mode) => {
    assert.equal(target, file);
    assert.equal(mode, 0o600);
    fs.writeFileSync(target, JSON.stringify(payload, null, 2) + "\n", {mode});
  };
  return {dir, file, store:macReceipt(dir, write), restart:() => macReceipt(dir, write)};
}

test("Only a private, resumable receipt survives a restart, without an approval or plaintext input", t => {
  const {store, file, restart} = setup(t);
  assert.equal(store.read(now), null);
  const beforeHashes = [...job.beforeHashes];
  beforeHashes.toJSON = () => ["Private work title"];
  store.save({...job, beforeHashes, title:"Private project", prompt:"Private prompt",
    media:"Private work title", quoteId:"approval", credits:8, email:"user@example.invalid",
    ref:{doc:"Private window"}, toJSON:() => ({unsafe:true})}, now);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), job);
  if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const next = restart();
  assert.deepEqual(next.read(now + 1), job);
  const updated = {...job, mode:"video", uncertain:false, reopened:true,
    mediaHash:"d".repeat(64), beforeHashes:Array(1800).fill("f".repeat(64))};
  next.save(updated, now + 1);
  assert.deepEqual(restart().read(job.expires - 1), updated);
  assert.equal(next.read(job.expires), null);
  next.forget();
  next.forget();
  assert.equal(fs.existsSync(file), false);
});

test("A panel check remembers a single wake and import attempt without keeping browser state", t => {
  const {store,restart,file}=setup(t);
  const pending={...job,uncertain:false,tracking:true,accountHash:"a".repeat(64)};
  store.save({...pending,ref:{title:"Private project"},prompt:"Private input",quoteId:"approval"},now);
  assert.deepEqual(restart().read(now+1),pending);
  const woken={...pending,woke:true};
  restart().save(woken,now+60_000);
  assert.deepEqual(restart().read(now+1_500_000),woken);
  const candidate={...woken,candidateHash:"d".repeat(64)};
  restart().save(candidate,now+1_500_000);
  assert.deepEqual(restart().read(now+1_500_001),candidate);
  const attempted={...candidate,mediaHash:candidate.candidateHash};
  restart().save(attempted,now+1_500_002);
  assert.deepEqual(JSON.parse(fs.readFileSync(file,"utf8")),attempted);
  assert.deepEqual(restart().read(job.expires-1),attempted);
  assert.equal(restart().read(job.expires),null);
});

test("A legacy receipt allows explicit review for seven days from submission, never extending automatic checks", t => {
  const {store,restart,file}=setup(t);
  const end=now+7*86400_000;
  const original={...job,uncertain:false,tracking:true};
  store.save(original,now);
  assert.equal(restart().read(job.expires),null);
  assert.deepEqual(restart().readForReview(job.expires),original);
  const attempted={...job,uncertain:false,mediaHash:"d".repeat(64),attempt:1};
  assert.throws(()=>store.save(attempted,job.expires));
  store.saveForReview({...attempted,taskId:uuid,mediaTitle:"Private title",prompt:"Private input"},end-1);
  assert.deepEqual(JSON.parse(fs.readFileSync(file,"utf8")),attempted);
  assert.deepEqual(restart().readForReview(end-1),attempted);
  assert.equal(store.read(end-1),null);
  assert.throws(()=>store.saveForReview(attempted,end));
  const unlock=store.lock();
  try {
    assert.equal(restart().readForReview(end),null);
    assert.ok(fs.existsSync(file));
  } finally { unlock(); }
  assert.equal(restart().readForReview(end),null);
  assert.equal(fs.existsSync(file),false);
});

test("Manual review keeps the same private-file and field validation and only prunes valid expired jobs",t=>{
  const {store,file}=setup(t);
  const end=now+7*86400_000;
  store.save(job,now);
  for(const bad of [{expires:job.expires+1},{expires:0},{attempt:1},{attempt:0,mediaHash:"d".repeat(64)},
    {attempt:"1",mediaHash:"d".repeat(64)},{mediaHash:"not-a-hash"},{expires:Number.MAX_SAFE_INTEGER}]){
    assert.throws(()=>store.saveForReview({...job,...bad},now));
    fs.writeFileSync(file,JSON.stringify({...job,...bad}));
    assert.equal(store.readForReview(now),null);
  }
  fs.writeFileSync(file,JSON.stringify({...job,extra:"unexpected"}));
  assert.equal(store.readForReview(end),null);
  assert.ok(fs.existsSync(file));
  if(process.platform!=="win32"){
    store.save(job,now);
    fs.chmodSync(file,0o644);
    assert.equal(store.readForReview(job.expires),null);
    assert.equal(store.readForReview(end),null);
    assert.ok(fs.existsSync(file));
  }
});

test("Invalid, oversized, expired and foreign receipts cannot replace a pending check", t => {
  const {store, file} = setup(t);
  store.save(job, now);
  for (const bad of [
    {id:uuid}, {id:job.id + "a"}, {url:job.url + "?extra"}, {url:job.url + "/"},
    {url:"https://example.invalid/project/" + uuid}, {url:""}, {mode:"audio"},
    {projectHash:"0".repeat(63)}, {titleHash:"z".repeat(64)}, {mediaHash:null},
    {accountHash:"user@example.invalid"}, {accountHash:null}, {accountHash:["a".repeat(64)]},
    {expires:now}, {expires:job.expires + 1}, {expires:now + 0.5}, {reopened:1},
    {tracking:false}, {tracking:"true"}, {tracking:1}, {tracking:null},
    {woke:false}, {woke:"true"}, {woke:1}, {woke:null},
    {candidateHash:null}, {candidateHash:"c".repeat(63)}, {candidateHash:"x".repeat(64)},
    {candidateHash:"Private title"}, {candidateHash:["d".repeat(64)]},
    {candidateHash:"d".repeat(64), mediaHash:"e".repeat(64)},
    {uncertain:undefined}, {uncertain:"true"}, {beforeHashes:"bad"}, {beforeHashes:new Array(1)},
    {beforeHashes:[...job.beforeHashes, "title"]}, {beforeHashes:Array(1801).fill("a".repeat(64))}
  ]) {
    assert.throws(() => store.save({...job, ...bad}, now));
    assert.deepEqual(store.read(now), job);
    fs.writeFileSync(file, JSON.stringify({...job, ...bad}));
    assert.equal(store.read(now), null);
    store.save(job, now);
  }
  for (const damaged of ["", "{", "null", "[]", JSON.stringify({...job, prompt:"extra"}),
    JSON.stringify(job) + " ".repeat(150 * 1024)]) {
    fs.writeFileSync(file, damaged);
    assert.equal(store.read(now), null);
  }
});

test("Symlinks, multiply linked files and non-private receipts are never read", {skip:process.platform === "win32"}, t => {
  const {store, file, dir} = setup(t);
  store.save(job, now);
  fs.chmodSync(file, 0o644);
  assert.equal(store.read(now), null);
  fs.chmodSync(file, 0o600);
  const target = path.join(dir, "other");
  fs.renameSync(file, target);
  for (const link of [fs.symlinkSync, fs.linkSync]) {
    link(target, file);
    assert.equal(store.read(now), null);
    assert.throws(() => store.save({...job, mode:"video"}, now));
    store.forget();
    assert.deepEqual(JSON.parse(fs.readFileSync(target, "utf8")), job);
  }
  store.save(job, now);
  const alias = path.join(dir, "alias");
  fs.symlinkSync(dir, alias);
  const other = macReceipt(alias, () => assert.fail());
  assert.equal(other.read(now), null);
  assert.throws(() => other.save(job, now));
  assert.throws(() => other.forget());
  assert.deepEqual(store.read(now), job);
});
