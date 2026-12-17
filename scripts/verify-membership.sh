#!/bin/bash
# Verify the release against its source checkout. No real user data, browser,
# account or billable site calls. The Antigravity CLI adds host checks.
set -euo pipefail
cd "$(dirname "$0")/.."
# The Mac App supplies agy-node and resolves command="node" itself. Exercise
# its own launcher in a clean environment. Do not ship a machine-specific path.
host_node="$HOME/Library/Application Support/Antigravity/bin/agy-node"
if [[ "$OSTYPE" == darwin* && -x "$host_node" ]]; then
  runtime="$host_node"
else
  if [[ "${CRAFT_FLOW_REQUIRE_BUNDLED_NODE:-0}" == 1 ]]; then
    echo "Antigravity App's bundled agy-node is required for this release check" >&2
    exit 1
  fi
  echo "Antigravity App runtime unavailable. Using development Node for this check." >&2
  runtime="$(command -v node)"
  host_node=""
fi
"$runtime" - "${1:-}" "$(command -v agy || true)" "$host_node" "${2:-}" <<'JS'
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const version = JSON.parse(fs.readFileSync("plugin.json","utf8")).version;
assert.match(version, /^\d+\.\d+\.\d+$/, "Invalid Mac release version");
const filename = "Craft-Flow-"+version+"-Mac.zip";
const archive = path.resolve(process.argv[2] || path.join(".tmp","member-kit",filename));
const agy = process.argv[3];
const hostNode = process.argv[4];
const printName = process.argv[5] === "--print-name";
const log = printName ? console.error : console.log;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "craft-flow-verify-"));
try {
  const env = {
    PATH:process.env.PATH, HOME:path.join(root, "home"), TMPDIR:root,
    XDG_CONFIG_HOME:path.join(root, "config"), XDG_DATA_HOME:path.join(root, "data")
  };
  const run = (cmd, args, opts={}) => execFileSync(cmd, args, {
    cwd:root, env, timeout:30_000, maxBuffer:16*1024*1024, encoding:"utf8", ...opts
  });
  const files = run("/bin/bash", [path.resolve("scripts/package-membership.sh"), "--files"])
    .trim().split("\n").map(line=>line.split(" "));
  const unpacked = path.join(env.HOME, ".gemini/config/plugins/craft-flow");
  const entries = files.map(([name])=>"craft-flow/"+name);
  assert.ok(run("unzip", ["-Z1", archive])===entries.join("\n")+"\n", "Unexpected ZIP contents");
  assert.ok(!/^[ld]/m.test(run("unzip", ["-Z", "-l", archive])), "Expected only regular files");
  run("unzip", ["-tq", archive]);
  // Only write known filenames to the isolated global plugin directory. Never
  // execute arbitrary ZIP contents. Each file must match the local build.
  for (const [name, source=name] of files) {
    const content = run("unzip", ["-p", archive, "craft-flow/"+name], {encoding:"buffer"});
    assert.ok(content.length && content.equals(fs.readFileSync(source)), "Release mismatch in "+name);
    const text = content.toString("utf8");
    assert.ok(!/(?:\/Users\/[^/\s]+\/|[\w.+-]+@(?:gmail|googlemail)\.com\b|[\w-]+\.apps\.googleusercontent\.com\b|-----BEGIN (?:\w+ )?PRIVATE KEY-----|https:\/\/flow\.google\.com\/project\/[\da-f-]{36})/i.test(text), "Review local or private content in "+name);
    const file = path.join(unpacked,name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, content, {flag:"wx"});
  }
  const read = name=>fs.readFileSync(path.join(unpacked,name),"utf8");
  const manifest = JSON.parse(read("plugin.json"));
  assert.equal(manifest.name, "craft-flow");
  assert.equal(manifest.version, version);
  assert.equal(manifest.version, JSON.parse(fs.readFileSync("package.json","utf8")).version);
  const {mcpServers} = JSON.parse(read("mcp_config.json"));
  assert.deepEqual(Object.keys(mcpServers), ["studio"]);
  assert.equal(mcpServers.studio.command, "node");
  assert.deepEqual(mcpServers.studio.args, ["${PLUGIN_ROOT}/dist/server.cjs", "--data-dir=${PLUGIN_DATA}"]);
  assert.deepEqual(mcpServers.studio.env, {NODE_USE_ENV_PROXY:"1"});
  assert.ok(Buffer.byteLength(read("dist/app.html")) <= 10*1024*1024, "MCP App HTML exceeds the host limit");
  if (agy) {
    run(agy, ["plugin","validate",archive,"--strict"]);
    run(agy, ["plugin","validate",unpacked,"--strict"]);
    assert.match(run(agy, ["plugin","list"]), /- craft-flow \(enabled,/);
    log("Antigravity strict validation and plugin discovery passed");
  } else {
    console.warn("agy unavailable. Skipped Antigravity validation and discovery.");
  }
  const req = [
    {id:1,method:"initialize",params:{protocolVersion:"2024-11-05",capabilities:{},clientInfo:{name:"craft-flow-verifier",version:"1"}}},
    {method:"notifications/initialized",params:{}},
    {id:2,method:"tools/list",params:{}},
    {id:3,method:"resources/read",params:{uri:"ui://craft-flow/app.html"}}
  ];
  const input = req.map(m=>JSON.stringify({jsonrpc:"2.0",...m})).join("\n")+"\n";
  const data = path.join(env.HOME,".gemini/antigravity/plugin_data/craft-flow");
  const serverEnv = {...env, ...mcpServers.studio.env, PATH:"/usr/bin:/bin:/usr/sbin:/sbin"};
  if (hostNode) {
    assert.ok(process.versions.electron, "Expected the Antigravity App runtime");
    assert.equal(run("/bin/sh", ["-c","command -v node || true"], {env:serverEnv}), "",
      "Test PATH unexpectedly contains Node");
  }
  const args = mcpServers.studio.args.map(arg=>arg.replace("${PLUGIN_ROOT}",unpacked).replace("${PLUGIN_DATA}",data));
  const out = run(hostNode || process.execPath, args, {env:serverEnv,input});
  const responses = out.trim().split("\n").map(s=>JSON.parse(s));
  const result = id=>responses.find(r=>r.id===id)?.result;
  assert.ok(result(1)?.serverInfo, "Plugin did not start");
  assert.equal(result(1).serverInfo.version, manifest.version, "Rebuild dist before packaging this version");
  const tools = result(2)?.tools || [];
  assert.deepEqual(tools.find(t=>t.name==="studio_plugin_update")?._meta?.ui?.visibility, ["app"]);
  assert.ok(read("dist/app.html").includes("cf-update-badge"), "Update panel missing");
  assert.ok(tools.some(t=>t.name==="studio_google_flow"), "Google Flow tools missing");
  assert.ok(result(3)?.contents?.[0]?.text===read("dist/app.html"), "App resource mismatch");
  if (hostNode) log("Antigravity bundled Node "+process.versions.node+" passed with no node on PATH");
  log("Verified Craft Flow "+manifest.version+" · "+files.length+" files · isolated install and startup · "+tools.length+" tools");
  if (printName) console.log(filename);
} finally {
  fs.rmSync(root, {recursive:true,force:true});
}
JS
