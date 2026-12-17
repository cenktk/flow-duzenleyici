# Craft Flow 0.5.1 · 使用图解

以下截图来自离线演示，账号、报价和进度均为示例。任务和官网提示截图来自 0.5.1，其他步骤沿用 0.4.8 的界面示例。

## 1　用常用的 Chrome 登录

在插件点「用 Google 账号登录 Flow」，本人选账号，处理 Google 的验证和首次使用提示。已有项目可以直接连接。首次新建需单独确认。

<img src="./screenshots/preview-048-signin.png" width="430" alt="Windows 首次登录步骤和使用当前窗口入口">

## 2　先核对目录，再查价

检查 Chrome 设置里的下载位置。即使都叫 Downloads，盘符也可能不同。选择相同的文件夹后查价，只有确认生成才会提交。

<img src="./screenshots/preview-048-account.png" width="430" alt="核对示例账号、工程与 Chrome 下载位置后查价">

## 3　排队时保留原工程

打开顶栏的「任务」查看待取回的作品和最近记录。已确认提交后，官网即使短暂报错，插件仍会继续查收，不会点击重试。

<img src="./screenshots/preview-051-tasks.png" width="430" alt="任务面板中的待取回作品和最近结果">

<img src="./screenshots/preview-051-notice.png" width="430" alt="提交后官网提示出错，插件继续检查原任务">

保持项目标签页选中，窗口不要最小化。超过 30 分钟，用原账号在原工程查找已生成的作品，提交后 7 天内可恢复。先检查下载目录，避免重复导入。

<img src="./screenshots/preview-048-review.png" width="430" alt="恢复视频任务时按标题选择作品，确认后取回原片">

## 4　已有配乐直接取回

在 Chrome 选中原音乐对话，点「查找对话里的成曲」。仅当最后一条请求对应一首可确认的歌曲时才可取回。核对账号、标题和时长，在两分钟内点击「取回这首 MP3」。已有背景音乐会保留。

<img src="./screenshots/preview-048-music.png" width="384" alt="在音轨工坊核对成曲后取回 MP3">

## 5　需要帮助时复制诊断信息

在设置里点「复制诊断信息」。检查报告后再粘贴到 Issue。剪贴板受限时，可选中面板里的文本手动复制。报告只显示上一次检查的环境和状态，不会自动发送。

## What the walkthrough shows

This offline demo uses sample accounts, prices and queue states. Sign in through regular Chrome and connect a project. Match the download location before checking the price. After automatic checks stop, recover existing work in the original project within seven days. To import a previous song, select the chat and confirm the single track from the last request.
