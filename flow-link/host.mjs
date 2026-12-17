// Only Chrome may start this relay for the registered extension. There are no
// HTTP listeners, credentials, project files or persistent message logs.
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

if (process.argv[2] !== "chrome-extension://cnpanhfdmaioddjhnfbnnlemgjkbcinm/") process.exit(1);
const dir = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(dir, "bridge.sock");
process.umask(0o077);
let active;
function send(value) {
  const body = Buffer.from(JSON.stringify(value));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([size, body]));
}
function end() {
  if (active) active.socket.destroy();
  if (server.listening) server.close();
  process.exit();
}

const server = net.createServer(socket => {
  socket.on("error", () => socket.destroy());
  socket.setTimeout(650_000, () => socket.destroy());
  socket.setEncoding("utf8");
  let text = "";
  socket.on("data", part => {
    if ((text += part).length > 40_000) return socket.destroy();
    if (!text.includes("\n")) return;
    let args;
    try { args = JSON.parse(text); } catch { return socket.destroy(); }
    text = "";
    if (active?.socket === socket) {
      if (args.action !== "downloadReady" || !active.awaitingDownload) return socket.destroy();
      active.awaitingDownload = false;
      send({id:active.id, action:"downloadReady", linkId:active.linkId});
      return;
    }
    if (active) return socket.end('{"error":"BUSY"}\n');
    if (!["status","disconnect","quote","generate","latest"].includes(args?.action)) return socket.destroy();
    const id = randomUUID();
    active = {socket, id, linkId:args.linkId};
    socket.once("close", () => {
      if (active?.id === id) {
        active = null;
        send({id, action:"cancel",linkId:args.linkId});
      }
    });
    send({...args, id});
  });
});
let incoming = Buffer.alloc(0);
process.stdin.on("data", chunk => {
  incoming = Buffer.concat([incoming, chunk]);
  while (incoming.length >= 4) {
    const n = incoming.readUInt32LE(0);
    if (!n || n > 1024 * 1024) return end();
    if (incoming.length < n + 4) return;
    let msg;
    try { msg = JSON.parse(incoming.toString("utf8",4,n+4)); } catch { return end(); }
    incoming = incoming.subarray(n+4);
    if (!active || msg?.id !== active.id) continue;
    const {socket} = active;
    if (msg.chunk || msg.progress) {
      if (msg.progress === "original") active.awaitingDownload = true;
      if (!socket.write(JSON.stringify(msg)+"\n")) {
        process.stdin.pause();
        const resume = () => process.stdin.resume();
        socket.once("drain",resume);
        socket.once("close",resume);
      }
    } else {
      active = null;
      socket.end(JSON.stringify(msg)+"\n");
    }
  }
});
process.stdin.on("end",end);
process.stdout.on("error",end);
process.on("SIGTERM",end);
server.on("error",end);
function listen() { server.listen(file,()=>send({ready:true})); }
// A crash can leave a socket on disk. Never replace a live connection.
if (fs.existsSync(file)) {
  if (!fs.lstatSync(file).isSocket()) process.exit(1);
  const probe=net.createConnection(file, end);
  probe.on("error",err=>{
    if (err.code!=="ECONNREFUSED" && err.code!=="ENOENT") return end();
    fs.rmSync(file,{force:true});
    listen();
  });
} else listen();
