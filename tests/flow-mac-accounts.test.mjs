import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {accountBook, accountKey} from "../src/engines/flow-account-book.mjs";
import {createMacFlow} from "../src/engines/flow-mac.mjs";
import {macProjectBookmark} from "../src/engines/flow-mac-start.mjs";
import {macReceipt} from "../src/engines/flow-receipt.mjs";

const home="https://flow.google.com/";
const projectId="local-editor";
const alice="alice@example.invalid", bob="bob@example.invalid";
const stamp=1_700_000_000_000;

function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"cf-account-switch-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(file,data,mode,options)=>{
    options?.preCommitCheck?.();
    fs.writeFileSync(file,JSON.stringify(data),{mode});
  };
  const book=accountBook(dir,write), bookmark=macProjectBookmark(dir,write), receipt=macReceipt(dir,write);
  // Deliberately use the same project and media titles in both windows.
  const page=(i,email,credits)=>({
    ref:{pid:123,window:"win"+i,doc:"doc"+i,title:"Untitled",
      url:home+(i===1?"":"u/6/")+"project/12345678-1234-4123-8123-123456789ab"+i},
    account:{email,credits},items:[{mode:"image",title:"Paper boat"}],pending:0
  });
  const a=page(1,alice,25_050), b=page(2,bob,0);
  const state={now:stamp,front:a,windows:[a,b],follow:{waiting:true}};
  const ops=[], opened=[];
  const snapshot=({ref,items,pending})=>structuredClone({ref,items,pending});
  function target(ref) {
    const result=state.windows.find(w=>w.ref.window===ref.window);
    if(!result)throw Object.assign(new Error("Closed"),{macCode:"CLOSED"});
    return result;
  }
  const run=async q=>{
    ops.push(q.op);
    switch(q.op) {
      case "support":return {mac:"ready"};
      case "connect":return snapshot(state.front);
      case "find":{
        const found=state.windows.find(w=>w.ref.url===q.url);
        return found?snapshot(found):{missing:true};
      }
      case "wait":return {...snapshot(target(q.ref)),siteNotice:state.notice};
      case "status":return snapshot(target(q.ref));
      case "accounts":return {refs:state.windows.map(({ref:{pid,window,doc,url}})=>({pid,window,doc,url}))};
      case "account":{
        const page=structuredClone(target(q.ref));
        if(state.onAccount)await state.onAccount();
        return page;
      }
      case "window":return {target:{pid:b.ref.pid,window:b.ref.window}};
      case "follow":return structuredClone(state.follow);
      case "quote":
      case "submit":{
        const page=target(q.ref);
        if(!q.expectedEmail || q.expectedEmail!==page.account?.email)
          throw Object.assign(new Error("Account changed"),{macCode:"ACCOUNT"});
        // The website compares just the quoted generation settings. The
        // current balance is neither a price nor a part of that comparison.
        const price={credits:0,details:"one",settings:["16:9"]};
        if(q.op==="quote")return {account:{...page.account},...price};
        assert.equal(JSON.stringify(q.expected),JSON.stringify(price));
        ops.push("clicked");
        return {submitted:true,items:structuredClone(page.items)};
      }
      default:throw new Error("Unexpected operation: "+q.op);
    }
  };
  function restart(){
    const service=createMacFlow({run,book,bookmark,receipt,now:()=>state.now,
      watch:()=>{ops.push("watch");throw new Error("Unexpected download watcher");},
      sleep:async()=>{},open:async(settings,url,background)=>opened.push({settings,url,background})});
    return (action,args={})=>service.request({action,projectId,...args});
  }
  const send=restart();
  const connect=async()=>({linkId:(await send("macConnect")).linkId});
  const select=async(bound,email=bob)=>{
    const {accounts}=await send("macAccounts",bound);
    const entry=accounts.find(row=>row.email===email);
    assert.ok(entry?.accountId);
    return {...bound,accountId:entry.accountId};
  };
  const quote=async bound=>{
    const args={...bound,mode:"image",prompt:"Offline paper boat"};
    const {quoteId,credits}=await send("quote",args);
    return {...args,quoteId,credits,trackInPanel:true};
  };
  return {a,b,state,book,bookmark,receipt,send,restart,connect,select,quote,opened,ops};
}

test("A deliberate switch rechecks the selected page, refreshes the balance and invalidates the previous quote",async t=>{
  const {a,b,connect,send,state,book,bookmark,quote,ops,opened}=fixture(t);
  const bound=await connect();
  state.front=b;
  assert.deepEqual((await send("status")).account,a.account);
  const approved=await quote(bound);
  const menu=await send("macAccounts",bound);
  assert.equal(menu.accounts.length,2);
  const current=menu.accounts.find(row=>row.current);
  const next=menu.accounts.find(row=>!row.current);
  assert.equal(current.email,alice);
  assert.equal(current.credits,25_050);
  assert.equal(next.email,bob);
  assert.equal(next.credits,0);
  assert.equal(next.available,true);
  assert.equal(next.remembered,false);
  assert.equal(bookmark.read(),a.ref.url);
  assert.deepEqual(book.list().map(row=>row.url),[a.ref.url]);
  // The panel gets an opaque choice. Browser handles, saved IDs and project
  // URLs must stay in the service, even for an already open window.
  for(const token of [a.ref.url,b.ref.url,a.ref.doc,b.ref.window,accountKey(alice)])
    assert.ok(!JSON.stringify(menu).includes(token));
  b.account.credits=12;
  state.front=a;
  const choice={...bound,accountId:next.accountId};
  const switched=await send("macSwitch",choice);
  assert.ok(switched.connected && switched.direct);
  assert.notEqual(switched.linkId,bound.linkId);
  assert.deepEqual(switched.account,b.account);
  assert.equal(bookmark.read(),b.ref.url);
  assert.deepEqual(book.list().map(row=>row.url),[b.ref.url,a.ref.url]);
  await assert.rejects(send("macSwitch",choice));
  await assert.rejects(send("generate",{...approved,linkId:switched.linkId}));
  await assert.rejects(send("generate",approved));
  assert.equal((await send("status")).account.email,bob);
  assert.ok(!ops.includes("clicked"));
  assert.deepEqual(opened,[]);
});

test("Just opening the switcher cancels an outstanding approval, without disconnecting the current project",async t=>{
  const {send,connect,quote,ops}=fixture(t);
  const bound=await connect();
  const approved=await quote(bound);
  await send("macAccounts",bound);
  await assert.rejects(send("generate",approved));
  assert.equal((await send("status")).account.email,alice);
  assert.ok(!ops.includes("clicked"));
});

test("Repeated accounts prefer the linked and remembered projects, skipping unreadable windows",async t=>{
  const {a,b,state,connect,book,send,bookmark}=fixture(t);
  const duplicate=(page,n)=>({...page,ref:{...page.ref,window:"win"+n,doc:"doc"+n,
    url:page.ref.url.replace(/.$/,String(n))},account:{...page.account,credits:999}});
  const unreadable=duplicate(a,5);
  delete unreadable.account;
  const bound=await connect();
  book.remember(bob,b.ref.url);
  state.windows=[duplicate(b,3),a,duplicate(a,4),unreadable,b];
  const {accounts,incomplete}=await send("macAccounts",bound);
  assert.equal(incomplete,true);
  assert.deepEqual(accounts.map(row=>[row.email,row.current,row.credits]),
    [[alice,true,a.account.credits],[bob,false,b.account.credits]]);
  const next=await send("macSwitch",{...bound,accountId:accounts[1].accountId});
  assert.deepEqual(next.account,b.account);
  assert.equal(bookmark.read(),b.ref.url);
});

test("A disconnected user may choose an open account, but a changed saved project invalidates the choice",async t=>{
  const {b,book,send,select,bookmark,opened}=fixture(t);
  book.remember(bob,b.ref.url);
  const choice=await select({});
  book.remember(bob,b.ref.url.replace(/2$/,"3"));
  await assert.rejects(send("macSwitch",choice),{macCode:"CHANGED"});
  assert.equal(bookmark.read(),"");
  assert.deepEqual(opened,[]);
  const next=await send("macSwitch",await select({}));
  assert.deepEqual(next.account,b.account);
  assert.equal(bookmark.read(),b.ref.url);
});

test("A menu selection cannot cross services, link IDs, local projects, refreshed lists or five minutes",async t=>{
  const {send,restart,connect,select,bookmark,a,state,ops,opened}=fixture(t);
  const bound=await connect();
  await assert.rejects(send("macAccounts"));
  await assert.rejects(send("macAccounts",{linkId:"stale"}));
  for(const invalid of [{linkId:"stale"},{projectId:"unrelated"},{accountId:"bogus"}])
    await assert.rejects(send("macSwitch",{...await select(bound),...invalid}));
  const older=await select(bound);
  const newer=await select(bound);
  assert.notEqual(older.accountId,newer.accountId);
  await assert.rejects(send("macSwitch",older));
  await assert.rejects(restart()("macSwitch",newer));
  const choice=await select(bound);
  state.now+=5*60_000;
  await assert.rejects(send("macSwitch",choice));
  assert.equal(bookmark.read(),a.ref.url);
  assert.equal((await send("status")).account.email,alice);
  assert.deepEqual(opened,[]);
  assert.ok(!ops.includes("clicked"));
});

test("A reused project title, account route or window cannot substitute a different selection",async t=>{
  for(const change of [
    b=>{b.account.email="other@example.invalid";},
    b=>{delete b.account;},
    b=>{b.ref.url=b.ref.url.replace("/u/6/","/u/5/");},
    b=>{b.ref.url=b.ref.url.replace(/2$/,"3");},
    b=>{b.ref.doc="replacement-doc";},
    b=>{b.ref.pid++;}
  ]){
    const {send,connect,select,a,b,book,bookmark,opened,ops}=fixture(t);
    const choice=await select(await connect());
    change(b);
    await assert.rejects(send("macSwitch",choice));
    assert.equal(bookmark.read(),a.ref.url);
    assert.deepEqual(book.list().map(row=>row.key),[accountKey(alice)]);
    assert.equal((await send("status")).account.email,alice);
    assert.deepEqual(opened,[]);
    assert.ok(!ops.includes("clicked"));
  }
});

test("Missing credits are unknown, while an unverified identity cannot authorize a quote",async t=>{
  const {send,a,b,ops}=fixture(t);
  delete a.account.credits;
  const result=await send("macConnect");
  assert.equal(result.account.email,alice);
  assert.equal(result.account.credits,undefined);
  const {accounts}=await send("macAccounts",{linkId:result.linkId});
  assert.equal(accounts.find(row=>row.email===alice).credits,undefined);
  assert.equal(accounts.find(row=>row.email===bob).credits,b.account.credits);
  delete a.account;
  const unverified=await send("status");
  assert.equal(unverified.accountRequired,true);
  assert.ok(!unverified.account);
  await assert.rejects(send("quote",{linkId:result.linkId,mode:"image",prompt:"Offline test"}));
  assert.ok(!ops.includes("quote"));
});

test("A first connection with no visible identity waits for the account before enabling prices",async t=>{
  const {send,a,book,ops,quote}=fixture(t);
  delete a.account;
  const initial=await send("macConnect");
  assert.equal(initial.accountRequired,true);
  assert.deepEqual(book.list(),[]);
  await assert.rejects(quote({linkId:initial.linkId}),{macCode:"ACCOUNT"});
  assert.ok(!ops.includes("quote"));
  a.account={email:alice,credits:0};
  const verified=await send("status");
  assert.deepEqual(verified.account,a.account);
  assert.ok(!verified.accountRequired);
  assert.equal(book.list()[0].key,accountKey(alice));
  assert.ok((await quote({linkId:verified.linkId})).quoteId);
});

test("An account changed on the website after pricing cannot spend the original approval",async t=>{
  const {send,connect,quote,a,ops,receipt,state}=fixture(t);
  const approved=await quote(await connect());
  a.account.email=bob;
  await assert.rejects(send("generate",approved));
  a.account.email=alice;
  await assert.rejects(send("generate",approved));
  assert.ok(!ops.includes("clicked"));
  assert.equal(receipt.readForReview(state.now),null);
});

test("A switch or disconnect in another service invalidates an outstanding local approval",async t=>{
  for(const action of ["macSwitch","disconnect"]){
    const {a,b,send,connect,quote,restart,bookmark,ops,receipt,state}=fixture(t);
    const approved=await quote(await connect());
    const other=restart();
    const {linkId,account}=await other("status");
    assert.equal(account.email,alice);
    if(action==="macSwitch"){
      const {accounts}=await other("macAccounts",{linkId});
      const {accountId}=accounts.find(row=>row.email===bob);
      assert.equal((await other(action,{linkId,accountId})).account.email,bob);
    }else{
      await other(action,{linkId});
    }
    const expected=action==="macSwitch"?b.ref.url:"";
    assert.equal(bookmark.read(),expected);
    // Both Chrome windows remain valid. The old panel must still discard
    // approval before contacting the original tab.
    await assert.rejects(send("generate",approved));
    assert.equal(bookmark.read(),expected);
    assert.equal(receipt.readForReview(state.now),null);
    bookmark.save(a.ref.url);
    await assert.rejects(send("generate",approved));
    assert.ok(!ops.includes("submit"));
  }
});

test("An account round trip in a second service also revokes the first service's quote",async t=>{
  const {send,connect,quote,restart,ops}=fixture(t);
  const approved=await quote(await connect());
  const other=restart();
  let {linkId}=await other("status");
  for(const email of [bob,alice]){
    const {accounts}=await other("macAccounts",{linkId});
    const {accountId}=accounts.find(row=>row.email===email);
    ({linkId}=await other("macSwitch",{linkId,accountId}));
  }
  assert.equal((await send("status")).account.email,alice);
  await assert.rejects(send("generate",approved),{macCode:"CHANGED"});
  assert.ok(!ops.includes("submit"));
});

test("A different owner recorded for the very same project invalidates local approval",async t=>{
  const {a,book,send,connect,quote,bookmark,ops,receipt,state}=fixture(t);
  const approved=await quote(await connect());
  // A second process updated the project owner. Both the old window and
  // bookmark URL still match and only the recorded identity has changed.
  book.remember(bob,a.ref.url);
  assert.equal(bookmark.read(),a.ref.url);
  await assert.rejects(send("generate",approved));
  assert.equal(receipt.readForReview(state.now),null);
  assert.ok(!ops.includes("submit"));
  assert.deepEqual(book.list().map(row=>row.key),[accountKey(bob)]);
});

test("A different email at the current project URL cannot take over through an explicit connection",async t=>{
  const {a,b,book,send,connect,state,bookmark,ops}=fixture(t);
  const bound=await connect();
  b.ref.url=a.ref.url;
  state.front=b;
  await assert.rejects(send("macConnect"));
  const {accounts}=await send("macAccounts",bound);
  const conflicting=accounts.find(row=>row.email===bob);
  if(conflicting)await assert.rejects(send("macSwitch",{...bound,accountId:conflicting.accountId}));
  assert.equal((await send("status")).account.email,alice);
  assert.deepEqual(book.list().map(row=>row.key),[accountKey(alice)]);
  assert.equal(bookmark.read(),a.ref.url);
  assert.ok(!ops.includes("submit"));
});

test("A saved closed account has no cached credit count and can reopen only its own verified project",async t=>{
  for(const wrongAccount of [false,true]){
    const {send,connect,a,b,book,state,opened,bookmark,ops}=fixture(t);
    book.remember(bob,b.ref.url);
    state.windows=[a];
    const bound=await connect();
    const {accounts}=await send("macAccounts",bound);
    const saved=accounts.find(item=>!item.available);
    assert.ok(saved.remembered && !saved.current);
    assert.notEqual(saved.email,bob);
    assert.equal(saved.credits,undefined);
    const request=await send("macSwitch",{...bound,accountId:saved.accountId,projectUrl:a.ref.url});
    assert.equal(request.stage,"opening");
    assert.equal(opened.length,1);
    assert.equal(opened[0].url,b.ref.url);
    assert.equal(bookmark.read(),a.ref.url);
    const {paused}=await send("status");
    assert.ok(paused.remembered && paused.switching);
    const job=await send("macContinue",{taskId:paused.taskId});
    if(wrongAccount)b.account.email=alice;
    state.windows.push(b);
    state.follow={ref:b.ref,items:b.items,pending:0};
    if(wrongAccount){
      await assert.rejects(send("macPoll",{taskId:job.taskId}));
      assert.equal(bookmark.read(),a.ref.url);
      assert.equal((await send("status")).account.email,alice);
    }else{
      const connected=await send("macPoll",{taskId:job.taskId});
      assert.deepEqual(connected.account,b.account);
      assert.equal(bookmark.read(),b.ref.url);
    }
    assert.ok(!ops.some(op=>["quote","submit","new"].includes(op)));
  }
});

test("Canceling Add Account restores the current connection without creating a project or retaining a quote",async t=>{
  const {a,send,connect,opened,bookmark,ops,quote}=fixture(t);
  const bound=await connect();
  const approved=await quote(bound);
  const {taskId}=await send("macAddAccount",bound);
  assert.equal(opened.length,1);
  assert.equal(opened[0].url,home);
  assert.equal(bookmark.read(),a.ref.url);
  const {paused}=await send("status");
  assert.equal(paused.taskId,taskId);
  assert.ok(paused.switching && !paused.remembered);
  await send("macStop",{taskId});
  await assert.rejects(send("macPoll",{taskId}));
  const current=await send("status");
  assert.equal(current.account.email,alice);
  await assert.rejects(send("generate",approved));
  assert.ok(!ops.some(op=>["new","clicked"].includes(op)));
});

test("Canceling while the final account check is in flight keeps the previous account",async t=>{
  for(const action of ["macPoll","macSelect"]){
    const {a,b,send,connect,state,bookmark,book}=fixture(t);
    const {taskId}=await send("macAddAccount",await connect());
    state.front=b;
    state.follow={ref:b.ref,items:b.items,pending:0};
    let response;
    state.onAccount=async()=>{
      delete state.onAccount;
      response=await send("macStop",{taskId});
    };
    await assert.rejects(send(action,{taskId}));
    assert.equal(response?.stopped,true);
    assert.equal(bookmark.read(),a.ref.url);
    assert.deepEqual(book.list().map(row=>row.key),[accountKey(alice)]);
    assert.equal((await send("status")).account.email,alice);
  }
});

test("Add Account can adopt a verified existing project without requesting a new project",async t=>{
  const {send,connect,a,b,book,bookmark,state,ops}=fixture(t);
  const initial=await connect();
  const {taskId}=await send("macAddAccount",initial);
  assert.equal((await send("macPoll",{taskId})).stage,"waiting");
  assert.equal(bookmark.read(),a.ref.url);
  state.front=b;
  const next=await send("macSelect",{taskId});
  assert.deepEqual(next.account,b.account);
  assert.notEqual(next.linkId,initial.linkId);
  assert.equal(bookmark.read(),b.ref.url);
  assert.deepEqual(book.list().map(row=>row.url),[b.ref.url,a.ref.url]);
  await assert.rejects(send("macSelect",{taskId}));
  assert.ok(!ops.some(op=>["quote","submit","new"].includes(op)));
});

test("Forgetting a saved account removes only that account's local entry",async t=>{
  const {a,b,send,book,connect,state,bookmark,opened}=fixture(t);
  book.remember(bob,b.ref.url);
  state.windows=[a];
  const bound=await connect();
  const {accounts}=await send("macAccounts",bound);
  const choice={...bound,accountId:accounts.find(row=>!row.current).accountId};
  const remaining=await send("macForgetAccount",choice);
  assert.deepEqual(remaining.accounts.map(row=>row.email),[alice]);
  assert.deepEqual(book.list().map(row=>row.key),[accountKey(alice)]);
  assert.equal(bookmark.read(),a.ref.url);
  assert.equal((await send("status")).account.email,alice);
  await assert.rejects(send("macForgetAccount",choice));
  assert.deepEqual(opened,[]);
});

test("Disconnect forgets the current account and active project, preserving other remembered projects",async t=>{
  const {send,connect,select,a,book,bookmark}=fixture(t);
  const second=await send("macSwitch",await select(await connect()));
  await send("disconnect",{linkId:second.linkId});
  assert.equal(bookmark.read(),"");
  assert.equal((await send("status")).connected,false);
  assert.deepEqual(book.list().map(row=>row.url),[a.ref.url]);
});

test("A pending generation blocks all account changes, including in another service and during manual recovery",async t=>{
  const {send,connect,select,quote,restart,a,state,bookmark,receipt,opened,ops}=fixture(t);
  const bound=await connect();
  const choice=await select(bound);
  const job=await send("generate",await quote(bound));
  assert.equal(job.tracking,true);
  const original=receipt.readForReview(state.now);
  assert.equal(original.accountHash,accountKey(alice));
  assert.ok(!JSON.stringify(original).includes(alice));
  assert.ok(!JSON.stringify(job).includes(original.accountHash));
  const count=ops.length;
  for(const age of [1,24*60*60_000]){
    state.now=stamp+age;
    for(const request of [send,restart()]){
      for(const action of ["macAccounts","macSwitch","macAddAccount","macForgetAccount","macForget","disconnect"])
        await assert.rejects(request(action,choice),{macCode:"REVIEW"});
      assert.equal((await request("status")).linkId,job.linkId);
      assert.deepEqual(receipt.readForReview(state.now),original);
    }
  }
  assert.equal(ops.length,count);
  assert.deepEqual(opened,[]);
  assert.equal(bookmark.read(),a.ref.url);
});

test("Switching the website account after the result is ready cannot consume an import attempt",async t=>{
  const {send,connect,quote,a,state,receipt,ops}=fixture(t);
  const {linkId}=await send("generate",await quote(await connect()));
  const args={linkId,mode:"image"};
  state.notice=true;
  assert.equal((await send("macTrack",args)).siteNotice,true);
  a.items.unshift({mode:"image",title:"New paper boat"});
  assert.equal((await send("macTrack",args)).stage,"ready");
  const ready=receipt.readForReview(state.now);
  a.account.email=bob;
  await assert.rejects(send("macImport",args),{macCode:"ACCOUNT"});
  assert.deepEqual(receipt.readForReview(state.now),ready);
  assert.ok(!ops.some(op=>["watch","download"].includes(op)));
});

test("A matching URL and title cannot expose or pin work from a different account during recovery",async t=>{
  const {send,connect,quote,restart,a,state,receipt,ops}=fixture(t);
  const {linkId}=await send("generate",await quote(await connect()));
  const original=receipt.readForReview(state.now);
  const args={linkId,mode:"image"};
  a.items.unshift({mode:"image",title:"New paper boat"});
  a.account.email=bob;
  await assert.rejects(restart()("macRecover",args));
  assert.deepEqual(receipt.readForReview(state.now),original);
  state.now+=24*60*60_000;
  const resumed=restart();
  await assert.rejects(resumed("macReview",args));
  assert.deepEqual(receipt.readForReview(state.now),original);
  a.account.email=alice;
  const {review}=await resumed("macReview",args);
  assert.deepEqual(review.items,[{title:"New paper boat",index:0}]);
  a.account.email=bob;
  await assert.rejects(resumed("macCollect",{...args,taskId:review.taskId,
    mediaIndex:review.items[0].index,mediaTitle:review.items[0].title}));
  assert.deepEqual(receipt.readForReview(state.now),original);
  assert.ok(!ops.some(op=>["watch","download"].includes(op)));
  assert.equal(ops.filter(op=>op==="clicked").length,1);
});
