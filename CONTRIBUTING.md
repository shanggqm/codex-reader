# 参与 Codex Reader

在 macOS 上安装 Node.js 20 或更新版本，Fork 仓库并从 main 创建分支。在项目根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm test
```

安装测试使用临时 HOME 和模拟应用包。涉及客户端预览的改动请安装桌面客户端，再运行 `npm run test:preview`。涉及安装或分发的改动请运行 `npm run dist` 和 `npm run test:dist`，后者也需要真实客户端。

主题开发请阅读[主题规范](THEMING.md)。修改主题或设计变量后运行 `npm run build`，将更新的色谱和 Schema 一起提交，再运行测试。色谱包含 themes 目录中的所有主题，请先移出私人主题。

提交 PR 时说明改动动机、验证步骤和未覆盖的情况。样式改动请附脱敏的明暗模式截图。贡献代码沿用项目的 [MIT 许可](LICENSE)。
