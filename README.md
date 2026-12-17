# Codex Reader · Markdown 阅读模式

为 macOS 桌面客户端的 Markdown 文件预览提供两套阅读主题、代码高亮、表格自适应列宽和 Mermaid 配色。工具通过应用标识 `com.openai.codex` 查找本机的 ChatGPT.app 或 Codex.app，沿用已有登录状态。此工具由第三方开发。

[使用说明](USAGE.md) · [主题规范](THEMING.md) · [开发指南](DEVELOPMENT.md) · [参与贡献](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [MIT 许可](LICENSE)

## 从源码试用

在 macOS 上安装桌面客户端和 Node.js 20 或更新版本。下载或克隆仓库后，在项目根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm test
npm run build
node theme.mjs use misty-jiangnan
```

打开 `swatches.html` 查看主题样张。保存工作并按 ⌘Q 完全退出客户端后，双击 `Codex阅读模式.command` 启动。源码中的江月是自定义主题示例，发行包内置烟雨江南和如沐春风。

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
| `cmr` | 使用上次的主题启动，首次默认烟雨江南 |
| `cmr 1` 或 `cmr 烟雨江南` | 暖纸、宋体、青瓷与朱砂 |
| `cmr 2` 或 `cmr 如沐春风` | 浅灰纸面、苹方与清蓝 |
| `cmr spring-breeze` 或 `cmr "Spring Breeze"` | 按 ID 或英文名启动 |
| `cmr list` | 查看编号、双语名称和 ID，星号表示当前选择 |
| `cmr use 2` | 只选择主题，不启动客户端 |
| `cmr status` | 查看阅读模式和应用路径 |
| `cmr test 1` | 用临时配置验证指定主题的示例预览 |
| `cmr --help` | 显示命令帮助 |

编号 1、2 固定对应两套内置主题。自定义主题从 3 开始，按 ID 排序。也可以用 `cmr start 主题ID` 选择与命令同名的主题。直接从原应用图标启动可使用默认样式，切换启动方式前请先完全退出当前实例。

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

也可运行 `npx -y @easyuseai/codex-md-reader@latest install`，再打开 `~/Applications/Codex Reader` 双击「启动阅读模式.command」。这个入口与 cmr 共享主题和设置。

## 工作方式与兼容性

工具通过客户端调试管道加载本地样式和脚本。管道具备访问窗口内容的能力，请仅运行可信来源的包。工具不修改原应用，不注册开机服务，不开放调试端口，也不向外部上传文档。

客户端升级可能改变预览结构或调试支持。若样式未生效，可用 `cmr test` 检查，或查看 `~/Applications/Codex Reader/.reader/reader.log`。客户端安装路径非标准时，可通过 `CODEX_READER_APP` 指定应用包的绝对路径。macOS 的应用权限和设备管理策略仍然生效。

## 许可证

项目采用 [MIT 许可证](LICENSE)。随包分发的第三方依赖保留各自的许可和版权声明。
