# Codex Reader · macOS 阅读模式

这是独立的本地工具，适用于 macOS 上的 Codex 桌面端。它为 Markdown 文件预览添加阅读主题，保留原应用、账号和聊天样式。没有修改应用安装包，也没有注册开机服务。

## 安装

在 macOS 上安装 Codex 桌面端和 Node.js 20 或更高版本后，在终端执行下列命令。

```sh
npm install -g @easyuseai/codex-md-reader@latest
```

如已使用离线安装包，可直接使用现有入口。工具使用应用标识 com.openai.codex 识别“应用程序”目录中的 Codex.app 或 ChatGPT.app。

## 阅读和切换

如果已经从普通入口启动客户端，先按 ⌘Q 完全退出，再运行 `cmr 1`。首次使用会自动准备阅读入口，之后可从任意目录运行。

```sh
cmr                   # 沿用上次选择
cmr 1                 # 烟雨江南
cmr 2                 # 如沐春风
cmr 如沐春风          # 也可使用英文名或主题 ID
cmr list              # 查看编号和当前选择
cmr use 2             # 只选择主题，不启动客户端
```

阅读模式运行期间再次指定主题会直接换肤。离线安装的用户也可使用下列桌面入口。

- 先保存工作并按 ⌘Q 完全退出已有客户端，双击「启动阅读模式.command」。看到加载成功后可关闭终端。下次完全退出后，仍从这里启动。
- 双击「切换主题.command」，输入序号并回车。默认选用烟雨江南，也可以切到如沐春风。选择会保留，启动后通常两秒内更新。
- 打开「主题色谱.html」比较明暗外观。色谱只预览样式，切换客户端主题请使用上面的命令文件。
- 从原应用图标启动可使用原生样式。切换启动方式前先完全退出当前实例。可把阅读入口所在文件夹拖到 Dock 的文件夹区域，方便再次打开。

## 更新与卸载

全局安装时，完全退出阅读模式并重新运行全局安装命令，再通过 cmr 启动。离线安装时也可以使用 `npx -y @easyuseai/codex-md-reader@latest update` 更新。自定义主题和当前选择会保留。双击「卸载阅读模式.command」，输入 y 后回车卸载，也可执行 `npx -y @easyuseai/codex-md-reader@latest uninstall` 卸载。如果有用户新增或修改过的文件，卸载会将其保留在同级的「Codex Reader 保留文件-…」目录。原 Codex 安装、聊天记录和登录数据不在卸载范围内。全局安装的用户依次执行 `cmr uninstall` 和 `npm uninstall -g @easyuseai/codex-md-reader` 即可同时移除阅读入口和命令。

## 终端命令

安装完成后，无需继续保留 npx 缓存。在终端中执行下列命令，按需选择。

```sh
cd "$HOME/Applications/Codex Reader"
./reader status
./reader list
./reader use spring-breeze
./reader use misty-jiangnan
./reader start
```

用 `./reader theme new moon-lake 月湖 "Moon Lake"` 创建自定义主题。配置位于本文件夹的 `.reader/themes/`。修改后执行 `./reader theme validate`、`./reader theme build` 和 `./reader use moon-lake`。详细规则见安装目录中的 `.reader/THEMING.md`。终端直接执行 `./reader uninstall` 将卸载，无需再确认。

## 兼容与隐私

- npx 可以直接安装命令行工具，macOS 的应用权限和设备管理策略仍然生效。
- 每次通过脚本启动时，工具使用客户端调试管道，在客户端窗口内运行本地样式和高亮脚本。它具有访问窗口内容的能力，请仅运行可信来源的包。工具不会开放调试端口或向外部上传文档。客户端自身的联网方式保持不变。
- 客户端升级可能改变预览结构或调试支持。用 `./reader test` 在临时配置中检查示例预览，或查看 `.reader/reader.log`。如果启动异常，可完全退出后通过原图标启动。
