#!/bin/bash
# Assemble an opt-in macOS test kit solely from the distributable runtime.
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-$PWD/.tmp/flow-link-kit}"
mkdir -p "$dest"
dest="$(cd "$dest" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
kit="Craft Flow for Mac"
stage="$tmp/$kit"
mkdir -p "$stage"/{assets,docs,dist,flow-link/extension,skills/craft-flow}
cp LICENSE README.md install.sh plugin.json mcp_config.json "$stage/"
cp assets/logo.svg "$stage/assets/"
cp docs/{INSTALL_AGENT,FLOW_PACK_AUTHORING,README.zh-CN}.md "$stage/docs/"
cp dist/{server.cjs,app.html} "$stage/dist/"
cp -R dist/{workflows,plaza} "$stage/dist/"
cp skills/craft-flow/SKILL.md "$stage/skills/craft-flow/"
cp flow-link/{host,install}.mjs "$stage/flow-link/"
cp flow-link/extension/{worker.js,project.js,manifest.json} "$stage/flow-link/extension/"
if [[ -n "$(find "$stage" -type l -print -quit)" ]]; then echo 'Unexpected link in package.' >&2; exit 1; fi
cat > "$stage/安装 Craft Flow.command" <<'MAC'
#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
bash ./install.sh --with-flow-link
echo "请在 Chrome 点击「加载未打包的扩展程序」，选择 Finder 里选中的 extension 文件夹。"
echo "已安装扩展的用户请在 Chrome 重新加载 Craft Flow Link。"
open -R "$HOME/.gemini/antigravity/plugin_data/craft-flow/flow-link/extension"
open -a 'Google Chrome' 'chrome://extensions/'
MAC
chmod +x "$stage/安装 Craft Flow.command"
cat > "$stage/先读我.txt" <<'GUIDE'
Craft Flow · Mac 本地测试版

适用于已安装 Antigravity、Node.js 20+ 和 Google Chrome 的 Mac。视频导入需要 FFmpeg 和 FFprobe。
请先解压，再双击「安装 Craft Flow.command」。这会安装 Craft Flow 和 Chrome 本机通信助手。
如果只需要普通插件，可以在解压目录运行 bash ./install.sh。

首次连接
1. 在 Chrome 扩展程序页开启开发者模式，点「加载未打包的扩展程序」。选择安装后 Finder 中高亮的 extension 文件夹。更新时点 Craft Flow Link 的重新加载按钮。
2. 在常用 Chrome 里打开 https://flow.google.com/ ，登录自己的 Google 账号，打开一个项目，点 Craft Flow Link 扩展图标。看到 ON 后保留此标签页。
3. 在 Antigravity 打开 Craft Flow，点顶栏「Google Flow」，确认项目名。无需填写 API Key。连接只对这个标签页和项目生效，刷新或切换项目后请重新连接。

在插件里创作
选生图或生视频，写提示词，查看所需积分，核对后点确认生成。费用由官网当前账号与设置决定。查询会将数量改为 1。进度不明时先看原项目，避免重复提交。
图片会作为网页预览图加入图层。原图可在官网另行下载。
新视频要自动加入时间线，请在查价前勾选「新视频生成后也自动取回原片」。已有视频可核对首条标题，点「下载原片并导入」。
每次取回原片时，插件最多用 60 秒留意 ~/Downloads 中的新文件名，只导入和标题匹配的新 MP4。不同下载位置、重名或网页变化时可手动拖入原片。取消等待不会撤回已经提交给 Google 的生成任务。

断开连接请再次点扩展图标或在插件内点「断开」。卸载时在 Chrome 移除扩展，然后在本目录运行 node flow-link/install.mjs --remove 和 bash ./install.sh --uninstall。默认保留工程数据。
GUIDE
(cd "$tmp" && zip -X -q -r kit.zip "$kit" -x '*/.DS_Store' '*/._*')
mv "$tmp/kit.zip" "$dest/Craft-Flow-Link-macOS-beta.zip"
echo "$dest/Craft-Flow-Link-macOS-beta.zip"
