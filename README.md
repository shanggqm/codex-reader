<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="landing/brand/horizontal-reverse.svg">
    <img src="landing/brand/horizontal.svg" width="320" alt="AI Reader">
  </picture>
</h1>

<p align="center"><strong>AI 客户端的 Markdown 阅读模式</strong></p>
<p align="center">
  <a href="https://shanggqm.github.io/codex-reader/">项目介绍</a> ·
  <a href="https://shanggqm.github.io/codex-reader/editor/">在线编辑器</a> ·
  <a href="https://shanggqm.github.io/codex-reader/swatches.html">主题色谱</a>
</p>

在 macOS 上为 Codex 和 Antigravity 独立客户端的 Markdown 文件预览换上同一套排版。两个客户端可以同时使用，支持七套内置主题、自定义主题和同一个本地主题编辑器。Antigravity IDE 暂不支持。

```sh
cmr codex              # 启动 Codex，也可沿用 cmr
cmr antigravity        # 启动 Antigravity 独立客户端
cmr antigravity 4      # 启动或聚焦 Antigravity，并切换共享主题
cmr use 2              # 两端一起切换，不启动客户端
cmr editor             # 在共享主题库中编辑、保存和应用
```

从普通模式切换时，先保存工作并按 ⌘Q 完全退出目标客户端。直接使用应用图标启动可恢复原生样式。为兼容 codexU 与既有安装，保留 npm 包名、`cmr` 命令和 `~/Applications/Codex Reader` 目录。

[使用说明](USAGE.md) · [主题规范](THEMING.md) · [开发指南](DEVELOPMENT.md) · [参与贡献](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [MIT 许可](LICENSE)

## 从源码试用

在 macOS 上安装桌面客户端、Node.js 20 或更新版本和 Xcode Command Line Tools。下载或克隆仓库后，在项目根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm test
npm run build
node theme.mjs use misty-jiangnan
```

打开 `swatches.html` 查看主题样张。保存工作并按 ⌘Q 完全退出客户端后，双击 `Codex阅读模式.command` 或运行 `node launch.mjs --antigravity` 启动相应客户端。源码中的江月是自定义主题示例，发行包内置烟雨江南、如沐春风、长安暮鼓、松间晨露、紫夜星图、雪落无声和海棠花笺。

## 网页主题编辑器

[在线编辑器](https://shanggqm.github.io/codex-reader/editor/) 可直接试读、调色和导出 JSON。收藏和保存的主题留在当前浏览器。要应用到桌面客户端，请先导出主题，再打开本地编辑器，进入「精细编辑」导入 JSON，保存时勾选应用。本机 Codex 灵感生成仅在本地版提供。

在项目目录运行 `npm run editor`，或用已安装的命令 `cmr editor` 打开本地工作室。拖进自己的 Markdown，按空格抽三张主题，用同一篇文章试读。运行 `cmr editor 2` 可以跳过选卡，直接编辑指定主题。

- 在 24 种原型中探索，点爱心收藏，或用「盲选对比」藏起封面。试读页可以锁定喜欢的部分生成变体，还可以把两套主题的配色、排版、代码样式分别融合。
- 「描述灵感」支持本地生成，也能主动选择本机已登录的 Codex。选择 Codex 并提交会消耗账号额度。「图片取色」只在浏览器中处理。
- 进入「精细编辑」，从左侧取色器调色，或用「生成配色」比较四组明暗搭配。点右侧准星，再点文稿中的标题、表格或代码，直接展开相应设置。
- 右侧切换「编辑 / 预览」，可以粘贴 Markdown、拖入文件或点文件名切换样稿。太阳与月亮切换当前编辑和预览的外观。
- 试读页的「使用主题」会保存并应用到阅读器。精细编辑时可单独保存、勾选同步应用，或导入、导出符合 [v1 规范](THEMING.md) 的 JSON。

源码命令保存到项目的 `themes/`，安装版保存到 `~/Applications/Codex Reader/.reader/themes/`。按 Ctrl+C 关闭本地服务。

## 全局安装一次

需要 macOS、桌面客户端和带有 npm 的 Node.js 20 或更新版本。

```sh
npm install -g @easyuseai/codex-md-reader@latest
```

如果已通过原图标启动客户端，先保存工作并按 ⌘Q 完全退出。随后从任意目录运行以下命令。

```sh
cmr 1
```

第一次运行会自动准备阅读入口并启动客户端，无需额外执行 install。打开 Markdown 文件即可查看效果。以后通过 `cmr` 启动。客户端已在阅读模式时，输入另一个主题会原地切换并将窗口带到前台。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `cmr` | 用上次的主题启动 Codex，首次默认烟雨江南 |
| `cmr 1` 或 `cmr 烟雨江南` | 暖纸、宋体、青瓷与朱砂 |
| `cmr 2` 或 `cmr 如沐春风` | 浅灰纸面、苹方与清蓝 |
| `cmr spring-breeze` 或 `cmr "Spring Breeze"` | 按 ID 或英文名启动 |
| `cmr list` | 查看编号、双语名称和 ID，星号表示当前选择 |
| `cmr use 2` | 只选择主题，不启动客户端 |
| `cmr editor [主题]` | 在浏览器中定制阅读主题 |
| `cmr status` | 查看阅读模式和应用路径 |
| `cmr test antigravity 1` | 在临时配置中测试 Antigravity 管道和样本文档 |
| `cmr test 1` | 用临时配置验证指定主题的示例预览 |
| `cmr --help` | 显示命令帮助 |

编号 1 至 7 固定对应内置主题。自定义主题从 8 开始，按 ID 排序。也可以用 `cmr start 主题ID` 选择与命令同名的主题。直接从原应用图标启动可使用默认样式，切换启动方式前请先完全退出当前实例。

## 自定义主题

```sh
cmr theme new moon-lake 月湖 "Moon Lake"
```

按照终端输出的路径编辑主题 JSON。格式见 `~/Applications/Codex Reader/.reader/THEMING.md`。保存后运行下列命令。

```sh
cmr theme validate
cmr theme build
cmr 月湖
```

打开 `~/Applications/Codex Reader/主题色谱.html` 可预览明暗样张、色卡和设计变量。

## 更新和卸载

更新时重新执行全局安装命令。完全退出阅读模式后，下次通过 cmr 启动会更新旧版入口，保留当前选择和自定义主题。已有旧 ZIP 或 npx 安装也能直接升级。

完整卸载前先按 ⌘Q 退出阅读模式。第一条命令移除阅读入口并保留用户新增或修改的文件，第二条命令移除全局命令。

```sh
cmr uninstall
npm uninstall -g @easyuseai/codex-md-reader
```

## 不使用全局命令

也可运行 `npx -y @easyuseai/codex-md-reader@latest install`，再打开 `~/Applications/Codex Reader` 双击「启动阅读模式.command」或「启动Antigravity阅读模式.command」。两个入口与 cmr 共享主题和设置。

## 工作方式与兼容性

发行包内置 Apple Silicon 和 Intel 通用启动助手。助手先确认 macOS 将麦克风等隐私权限归给目标客户端，再放行客户端。若系统不支持独立启动，请通过原图标打开客户端。

工具通过客户端调试管道加载本地样式和脚本。管道具备访问窗口内容的能力，请仅运行可信来源的包。工具不修改原应用，不注册开机服务，不开放调试端口，也不向外部上传文档。

Codex 使用 CodeMirror 适配器。Antigravity 只给原生 Markdown 文件预览添加 CSS，保留原生高亮、复制按钮、表格工具和评论控件。主题轮询覆盖同源路由和子窗口，预览重新挂载后会继续使用当前主题。两端共享颜色、字体等主题变量，各自保留特有功能。编辑器按需启动本地网页服务，与客户端调试管道相互独立。

客户端升级可能改变预览结构或调试支持。请用 `cmr test codex` 或 `cmr test antigravity` 检查，并查看 `~/Applications/Codex Reader/.reader/` 下的 `reader.log` 或 `antigravity.log`。非标准路径可分别用 `CODEX_READER_APP` 和 `ANTIGRAVITY_READER_APP` 指定 .app 绝对路径。macOS 的应用权限和设备管理策略仍然生效。

## 许可证

项目采用 [MIT 许可证](LICENSE)。随包分发的第三方依赖保留各自的许可和版权声明。
