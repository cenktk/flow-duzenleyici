// Inert Chrome substitute for a single bundled MCP run. Keep the real
// controller, menu matcher, IPC, Downloads watcher and project writes.
import fs from "node:fs";
import path from "node:path";
import {EventEmitter} from "node:events";
import assert from "node:assert/strict";
import {fixture, conversation} from "./flow-music-fixture.mjs";

let site;
export function replayProcess(_app, argv, options, done) {
  const script = argv.at(-1);
  const size = /^const downloadBytes=(\d+);/.exec(script);
  const child = {stdin:new EventEmitter(), stderr:new EventEmitter()};
  const root = process.env.CF_REPLAY_DIR;
  assert.ok(root && path.isAbsolute(root) && fs.existsSync(path.join(root, "original.mp3")));
  const posted = path.join(root,"posted.txt");
  function event(e) { fs.appendFileSync(path.join(root,"events"),e+"\n"); }
  if (!site) {
    if (fs.existsSync(posted)) {
      site = conversation(fs.readFileSync(posted,"utf8"));
      site.emptyWithRepeat();
    } else {
      site = fixture();
      site.state.approved = true;
      site.state.onSend = () => {
        fs.writeFileSync(posted, site.input.AXValue, {flag:"wx"});
        event("sent");
        return true;
      };
    }
  }
  let acknowledged = false;
  child.stdin.write = raw => {
    assert.equal(Buffer.byteLength(raw), Number(size[1]));
    const q = JSON.parse(raw);
    assert.equal(q.op,"download");
    site.prepareMenu();
    site.state.arm = () => {
      event("menu-verified");
      child.stderr.emit("data", "CF_MP");
      child.stderr.emit("data", "3_READY\n");
      return acknowledged;
    };
    site.state.onMP3 = () => {
      event("mp3");
      assert.ok(acknowledged);
      const dest = path.join(root,"Downloads","Paper Boat (1).mp3");
      // Browser finalizes a new file, leaving a same-title old file alone.
      setTimeout(() => {
        fs.writeFileSync(dest+".crdownload",fs.readFileSync(path.join(root,"original.mp3")));
        fs.renameSync(dest+".crdownload", dest);
      },50);
      return true;
    };
    done(null, JSON.stringify(site.execute(q)));
  };
  child.stdin.end = raw => {
    if (size) {
      acknowledged = raw === "1";
      event("watch-"+raw);
      return;
    }
    done(null, JSON.stringify(site.execute(JSON.parse(raw))));
  };
  return child;
}
