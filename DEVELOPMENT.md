# 维护与本地开发

## 从源码运行

项目目录使用 Node.js 20 或更高版本。运行 `npm ci --ignore-scripts` 安装依赖，再运行 `node theme.mjs build` 和 `node theme.mjs use misty-jiangnan` 生成样式。完全退出客户端后双击 `Codex阅读模式.command`。源码模式和分发版各自记录主题，选择一个入口使用。源码启动日志位于 `~/Library/Logs/codex-reader.log`。

运行 `npm run test:preview` 可用独立临时配置验证两套主题的管道和示例 DOM 样式。客户端升级可能改变预览容器，届时需要调整 CSS。

CodeMirror Markdown 预览中的围栏代码块使用本地 Highlight.js 常用语言包。标注 bash、js、python 等语言可启用语法高亮。未标注、纯文本和未支持的语言保留深色底与浅色字。使用浏览器 Custom Highlight API 着色，无需修改编辑器文本。迁移目录时可运行 npm ci --ignore-scripts 安装锁定的依赖。

## 源码目录的主题管理

可在[主题色谱](./swatches.html)预览两套外观，点击色块复制 HEX 值，或搜索变量名。色谱是独立网页。主题切换通过终端完成，星号标出当前启用的主题。

| 主题 | 特点 | 切换命令 |
| --- | --- | --- |
| [烟雨江南 · Misty Jiangnan](./themes/misty-jiangnan.json) | 暖纸、宋体、青瓷与朱砂 | `node theme.mjs use misty-jiangnan` |
| [如沐春风 · Spring Breeze](./themes/spring-breeze.json) | 浅灰纸面、苹方与清蓝 | `node theme.mjs use spring-breeze` |

```sh
node theme.mjs list
node theme.mjs validate
```

定制请从[主题规范](./THEMING.md)开始。新增主题只需在 themes 下添加一个 JSON 文件。[JSON Schema](./theme.schema.json) 负责编辑器提示和结构约束，[设计变量字典](./design-tokens.mjs) 维护分组、类型和默认值。请在修改主题后运行 `node theme.mjs build` 更新色谱，再运行 `node theme.mjs use 主题ID` 启用。构建色谱不会切换主题。

## 段落与代码配色

leading 控制段内行高。paragraph-gap 控制相邻正文段落之间额外增加的距离。如沐春风使用 16px 正文、1.85 倍行高和 2px 段间留白，对应段内 29.6px、跨段 31.6px。Markdown 中用一个空行分段，普通换行保留原行距。

深色代码块的九种高亮色由主题单独配置。key 用于关键字，call 用于函数，type 用于类型，property 用于属性，variable 用于变量和参数，string 用于字符串，number 用于数字，regexp 用于正则表达式，comment 用于注释。各语言能识别的语法类别由 Highlight.js 决定。

## 引用

普通引用的底色由 `quote.quote-bg` 控制。提示引用的第一行单独写类型，正文从下一行开始。可用类型为 NOTE、TIP、IMPORTANT、WARNING 和 CAUTION。各块之间留一行空白。

```markdown
> [!TIP]
> 使用相对路径引用图片，方便整个目录移动。
```

脚本在 Markdown 预览里用图标表示类型，源文件仍保留标记。

## 图表和公式

文件预览沿用 Codex 内置的 Mermaid 和 KaTeX 渲染器。主题只调整已渲染的内容。图表共用五组色系。diagram-色名 控制饼图等色块，后缀 -wash 和 -line 分别控制节点底色与描边。流程图按形状配色，时序图按参与者分色，饼图与图例共用色序。普通 SVG 沿用文件本身的颜色。

行内公式可写 `\(v = d/t\)`。独立公式可用单独成行的 `$$` 包裹，也可以使用 math 代码块。math-inline 和 math-display 分别控制行内和独立公式的大小。math-weight 和 math-stroke 控制字重和轻微描边，保留 KaTeX 自带字形。

## 标题和表格

heading-mark 取自主色。mark1 到 mark6 分别控制各级标题底纹占文字宽度的百分比。默认从 95% 到 20% 逐级递减。

CodeMirror 预览根据整张表的 Markdown 文本估算列宽比例，用 CSS 子网格对齐表头和正文。最宽的那一行滚出屏幕后，列宽比例继续保持。无法读取源行时，浏览器按已显示的内容分配列宽。table-column-min 规定每列的最小宽度。列数较多时，在表格内横向滚动。

## 滚动与局部渲染

CodeMirror 会在滚动中回收屏幕外的行。阅读脚本在预览内容变化后、浏览器绘制前更新样式，正文的字号和行高保持固定。长引用根据原文保留类型和缩进。常规围栏代码块在 5 万字符以内时可根据完整代码恢复跨行高亮。Mermaid 和公式仍由客户端创建和绘制。

## 会话切换性能回归

聊天区也会参与全局 `::highlight` 规则的样式计算。链接和代码颜色必须限定在 Markdown 文件预览内。最后一份预览关闭后，Reader 停用主题表，释放局部样式、缓存和高亮范围。外层只观察节点结构、编辑器标识和语言变化，文字与类名由 Markdown 内容根单独监听。

在源码目录中运行下面两条命令。每次使用临时客户端配置，先检查主题、聊天隔离、滚动、多编辑器与反复挂载，再用两组模拟消息测量切换耗时。测试不会切换日常使用的会话。

```sh
node launch.mjs --test spring-breeze --perf
node launch.mjs --test misty-jiangnan --perf
```

纯聊天和固定模拟预览各预热一轮，每个方向、每种开关状态各计时 10 次。输出中的 `off` 和 `on` 是中位耗时（毫秒），`delta` 是两者之差。测试会检查主题启停、内容排版次数和样本完整性。耗时供同机比较，真实会话还会受到历史加载和客户端自身渲染的影响。详见[会话切换性能优化方案](./design/TECH_DESIGN.md)。

## 制作分发包

```sh
npm test
npm run test:preview
npm run dist
npm run test:dist
```

在 macOS 上执行。打包命令将 npm 文件清单中的两个内置主题、脚本、使用说明、运行依赖和许可证打入 `dist/` 下的本地 npm 包和 ZIP，同时生成 SHA-256 校验值。它不会上传文件。分发测试使用临时 HOME、独立缓存和离线模式，检查安装、换肤、再次安装和卸载。收件人无需获取开发目录。

打包清单排除 reader.py、临时文件、用户自建主题以及含用户配置的生成文件。
