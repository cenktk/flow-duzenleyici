import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {accountBook, accountKey} from "../src/engines/flow-account-book.mjs";
import {acquirePackLock} from "../src/engines/workflows.mjs";

const address = "first.account+work@example.invalid";
const account = accountKey(address);
const project = n => "https://flow.google.com/u/6/project/11111111-2222-4333-8444-"+String(n).padStart(12,"0");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"cf-account-book-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"flow-accounts.json");
  const write = (target,rows,mode,{preCommitCheck}) => {
    assert.equal(target,file);
    assert.equal(mode,0o600);
    const tmp = file+".new";
    fs.writeFileSync(tmp,JSON.stringify(rows,null,2)+"\n",{flag:"wx",mode});
    preCommitCheck();
    fs.renameSync(tmp,file);
  };
  return {dir,file,book:accountBook(dir,write),restart:()=>accountBook(dir,write)};
}

test("Flow account digests normalize case and outer spaces without conflating aliases", () => {
  assert.equal(account,createHash("sha256").update(address).digest("hex"));
  assert.equal(accountKey("  "+address.toUpperCase()+" "),account);
  assert.notEqual(accountKey(address.replace("+work","")),account);
  assert.notEqual(accountKey(address.replace(".account","account")),account);
  for (const invalid of [null,{},[],true,42,"","unverified","name@@example.com","u@-example.com",
    "a b@example.com",".name@example.com","u..ser@example.com","u@domain","user@127.0.0.1",
    "a…e@gmail.com","<user@example.com>","u@example.com\nnext", "x".repeat(65)+"@example.com"])
    assert.equal(accountKey(invalid),"");
});

test("Flow remembers only the most recent explicit project per account, with no plaintext account details or legacy writes", t => {
  const {dir,file,book,restart}=fixture(t);
  const old = path.join(dir,"flow-project.json");
  fs.writeFileSync(old,"legacy");
  assert.deepEqual(book.list(),[]);
  book.remember("  "+address.toUpperCase(),project(1)+"/");
  assert.deepEqual(restart().list(),[{key:account,label:"f…k@example.invalid",url:project(1)}]);
  assert.ok(!fs.readFileSync(file,"utf8").includes("first.account"));
  if(process.platform!=="win32")assert.equal(fs.statSync(file).mode&0o777,0o600);
  book.list()[0].label="mutated";
  restart().remember("two@example.invalid",project(2));
  book.remember(address,project(3));
  assert.deepEqual(book.list().map(row=>row.url),[project(3),project(2)]);
  restart().remember("two@example.invalid",project(3)+"/");
  assert.deepEqual(book.list(),[{key:accountKey("two@example.invalid"),label:"t…o@example.invalid",url:project(3)}]);
  book.forget(account);
  assert.equal(book.list().length,1);
  book.forget(accountKey("two@example.invalid"));
  assert.deepEqual(restart().list(),[]);
  assert.equal(fs.existsSync(file),false);
  assert.equal(fs.readFileSync(old,"utf8"),"legacy");
});

test("The ten most recent projects survive restart, including unnumbered routes and short masked names", t => {
  const {book,restart}=fixture(t);
  for(let n=0;n<11;n++)book.remember("member"+n+"@example.invalid",project(n));
  assert.deepEqual(restart().list().map(row=>row.url),Array.from({length:10},(_,i)=>project(10-i)));
  const plain=project(12).replace("/u/6/","/");
  book.remember("a@example.invalid",plain);
  book.remember("ab@example.invalid",project(13));
  assert.deepEqual(book.list().slice(0,2).map(row=>row.label),["a…@example.invalid","…@example.invalid"]);
  assert.equal(restart().list()[1].url,plain);
  book.forget(accountKey("a@example.invalid"));
  assert.equal(restart().list().length,9);
  assert.equal(book.list()[0].url,project(13));
});

test("Invalid inputs and corrupted private records are not consumed, echoed, or silently overwritten", t => {
  const {book,file}=fixture(t);
  book.remember(address,project(1));
  for (const url of ["https://flow.google.com/",project(1)+"?query=private",project(1).replace("flow.google.com","example.invalid"),
    project(1).replace("/u/6/","/u/06/"),[],null])assert.throws(()=>book.remember(address,url));
  assert.throws(()=>book.remember({toJSON:()=>address},project(1)));
  assert.throws(()=>book.forget(address));
  const [record]=book.list();
  assert.equal(record.key,account);
  for (const data of ["",address,"{}".padEnd(8193),"null","[{}]","[null]",
    ...[[{...record,extra:"unexpected"}],[{...record,key:"bad"}],[{...record,label:address}],
      [{...record,url:project(1)+"?query"}],[record,{...record,url:project(2)}],
      [record,{...record,key:"a".repeat(64)}],
      Array.from({length:11},(_,n)=>({...record,key:accountKey(n+"@example.invalid"),url:project(n)}))
    ].map(rows=>JSON.stringify(rows))]){
    fs.writeFileSync(file,data);
    assert.deepEqual(book.list(),[]);
    assert.throws(()=>book.remember(address,project(2)),/无法安全读写/);
    assert.throws(()=>book.forget(account),/无法安全读写/);
    assert.equal(fs.readFileSync(file,"utf8"),data);
  }
});

test("A simultaneous edit, lost lock or external file replacement cannot commit stale changes", t => {
  const {book,dir,file}=fixture(t);
  book.remember(address,project(1));
  const release=acquirePackLock(dir,"flow-accounts");
  try {
    assert.throws(()=>book.remember(address,project(2)),{code:"PACK_LOCKED"});
    assert.throws(()=>book.forget(account),{code:"PACK_LOCKED"});
  } finally {release();}
  const race=accountBook(dir,(_file,_data,_mode,{preCommitCheck})=>{
    fs.writeFileSync(file+".replacement","[]",{mode:0o600});
    fs.renameSync(file+".replacement",file);
    preCommitCheck();
    assert.fail("Stale write");
  });
  assert.throws(()=>race.remember(address,project(2)),/无法安全读写/);
  assert.equal(fs.readFileSync(file,"utf8"),"[]");
  const lost=accountBook(dir,(_file,_data,_mode,{preCommitCheck})=>{
    fs.unlinkSync(path.join(dir,".lock-flow-accounts"));
    preCommitCheck();
    assert.fail("Lost lock");
  });
  assert.throws(()=>lost.remember(address,project(3)),/无法安全读写/);
  book.remember(address,project(4));
  assert.equal(book.list()[0].url,project(4));
});

test("Linked or public account records cannot be read, replaced or removed", {skip:process.platform==="win32"}, t => {
  const {book,dir,file}=fixture(t);
  book.remember(address,project(1));
  const initial=fs.readFileSync(file);
  function denied(store){
    assert.deepEqual(store.list(),[]);
    assert.throws(()=>store.remember(address,project(2)));
    assert.throws(()=>store.forget(account));
  }
  fs.chmodSync(file,0o644);
  denied(book);
  fs.chmodSync(file,0o600);
  const other=path.join(dir,"other");
  fs.renameSync(file,other);
  for(const link of [fs.linkSync,fs.symlinkSync]){
    link(other,file);
    denied(book);
    assert.deepEqual(fs.readFileSync(other),initial);
    fs.unlinkSync(file);
  }
  fs.renameSync(other,file);
  const alias=path.join(dir,"alias");
  fs.symlinkSync(dir,alias);
  denied(accountBook(alias,()=>assert.fail("Unexpected write")));
  fs.symlinkSync(file,path.join(dir,".lock-flow-accounts"));
  assert.throws(()=>book.forget(account));
  assert.deepEqual(fs.readFileSync(file),initial);
});
