# Codex Reader 主题规范 · v1

一份主题是一个 UTF-8 JSON 文件。先选六个基础色，再覆盖需要区别处理的组件。主题使用相同的 Markdown 预览结构、滚动处理与高亮逻辑。

[交互色谱](./swatches.html)　·　[JSON Schema](./theme.schema.json)　·　[设计变量字典](./design-tokens.mjs)　·　[如沐春风](./themes/spring-breeze.json)　·　[烟雨江南](./themes/misty-jiangnan.json)

## 做一套新主题

在本机已有阅读目录中可直接执行。迁移到新机器或更新了依赖时，先在目录内执行 `npm ci --ignore-scripts`。

```sh
# 在仓库根目录执行，江月示例已随源码提供，可直接跳到校验步骤
node theme.mjs new river-moon 江月 "River Moon"
```

打开生成的 `themes/river-moon.json`。脚手架沿用如沐春风的六个基础色，只写入颜色和元数据。换掉它们，或使用下方完整示例。新建命令遇到同名文件会退出，保留已有内容。

```json
{
  "$schema": "../theme.schema.json",
  "version": 1,
  "id": "river-moon",
  "zh": "江月",
  "en": "River Moon",
  "description": "月白纸面，靛青点题。",
  "palette": {
    "paper":  { "name": "月白", "light": "#f6f8fa", "dark": "#18202b" },
    "ink":    { "name": "青墨", "light": "#303842", "dark": "#dce4ee" },
    "title":  { "name": "藏青", "light": "#1d3552", "dark": "#ebf3ff" },
    "muted":  { "name": "烟蓝", "light": "#566679", "dark": "#aec0d2" },
    "accent": { "name": "靛蓝", "light": "#295994", "dark": "#94c6ff" },
    "rule":   { "name": "薄霜", "light": "#dae2eb", "dark": "#394757" }
  },
  "tokens": {
    "typography": { "body-size": 17, "leading": 1.9 },
    "headings": { "heading-mark": { "mix": "{palette.accent}", "percent": 15, "darkPercent": 26 } },
    "links": { "anchor": "{text.heading}" },
    "quote": { "quote-radius": 8 },
    "syntax": { "key": "#e5a9ff" }
  }
}
```

```sh
node theme.mjs validate river-moon
node theme.mjs build
open swatches.html
node theme.mjs use river-moon
```

色谱中的切换只影响样张。最后一条命令先校验、解析并编译主题，成功后原子更新 `reader.css`。阅读脚本运行时通常两秒内刷新，下次启动沿用最后一次成功的选择。恢复原主题用 `node theme.mjs use spring-breeze`。

## 文件约定

| 字段 | 要求 |
| --- | --- |
| `$schema` | 推荐填 `../theme.schema.json`，在支持 JSON Schema 的编辑器内提供补全 |
| `version` | 整数 1，表示此主题描述格式的版本 |
| `id` | 必填，与文件名去掉 .json 后的部分相同。小写字母开头，允许数字和分隔单词的单个连字符 |
| `zh`、`en`、`description` | 必填。中文名、英文名与一段简短的设计说明 |
| `palette` | 必填。每个色样包含显示名 `name` 和两种外观的六位 HEX 值 `light`、`dark` |
| `tokens` | 可省略。按组覆盖变量，未填的变量使用字典默认值 |

基础色中 `paper` 是纸面，`ink` 是正文，`title` 是标题，`muted` 是辅助文字，`accent` 是主色，`rule` 是分隔线。可增加命名色，例如烟雨江南的 `seal` 和 `ochre`。增加色样后，通过变量引用它来指定绘制位置。

## 变量如何传递

1. **基础色**放在 `palette`。例如 `palette.accent` 记录青瓷色的浅色与深色值。
2. **文字和排版**表达用途。例如 `tokens.links.link` 默认取 `{palette.accent}`，同时供普通网页链接和其他引用它的变量使用。
3. **组件**可以沿用语义色，或自行覆盖。例如 `tokens.headings.heading-mark` 默认取 `{links.link}` 的 22% 不透明度。只改标题底纹时，链接保持原样。

色谱中的路径省略开头的 `tokens.`。引用使用一对花括号和完整的两段路径，只允许指向基础色或颜色型变量。解析器分别计算浅色和深色，遇到失效引用、类型不符或循环引用时给出路径。代码块的九个高亮槽位同样支持独立的明暗配色。

### 颜色值写法

| JSON 值 | 效果 |
| --- | --- |
| `"#23695f"` | 明暗外观共用一个颜色 |
| `{ "light": "#23695f", "dark": "#89cdba" }` | 分别设置明暗外观 |
| `"{palette.seal}"` | 引用主题里定义的朱砂色 |
| `"{text.list}"` | 与列表文字联动 |
| `{ "mix": "{links.link}", "percent": 16, "darkPercent": 24 }` | 主色与透明色混合，浅色时不透明度 16%，深色时 24% |
| `{ "mix": "{palette.accent}", "percent": 18, "with": "{text.paper}" }` | 主色占 18%，纸色占 82%，按 sRGB 混合 |

未填写 `darkPercent` 时，两种外观使用相同比例。源色写六位 HEX，混合后可输出含透明度的八位 HEX。颜色字段不接受任意 CSS 表达式。

### 分组与单位

| 分组 | 主要变量 | 定制建议 |
| --- | --- | --- |
| `text` | paper、heading、body、list、strike、marker | 先处理纸面与文字的明暗关系 |
| `links` | link、local、anchor、mail、hover | 普通链接与文件链接可分开设置 |
| `typography` | body-font、body-size、body-weight、leading、paragraph-gap、page-padding | 换段留白加在行高之外，两侧留白至少 30px |
| `headings` | heading-font、heading-tracking、heading-mark、h1…h6、pad1…pad6、mark1…mark6 | 六级字号、上下内边距和底纹长度可分别控制 |
| `emphasis` | strong、strong-weight、strong-wave、strong-style、strong-mark | 下划线可用 wavy、dotted、solid、dashed、double |
| `quote` | quote、quote-bg、quote-radius、quote-pad-x、quote-pad-y | 普通引用和分类提示共用留白和圆角 |
| `alerts` | note、tip、important、warning、caution 各有 -bg 与 -icon | 同时检查文字和图标在各自底色上的辨识度 |
| `inline` | inline、inline-bg、inline-shadow、inline-padding | 行内代码单侧至少留 4px |
| `table` | table、table-head、stripe、table-column-min、table-padding | 最小列宽与表格字体影响自适应布局 |
| `code` | code-bg、code-fg、code-bar、code-font、code-radius | 代码块与文章允许使用不同明暗关系 |
| `syntax` | key、string、call、number、comment、variable、type、property、regexp | 九种语法色，均以代码底色为参照 |
| `math` | math-inline、math-display、math-weight、math-stroke | 公式保留 KaTeX 字形 |
| `diagram` | diagram-ink、diagram-edge、diagram-radius 与五组图例色 | blue、mint、gold、lilac、coral 分别提供图例、-wash 节点底色和 -line 描边 |

字号、间距和圆角使用整数，编译为 px。标题 `pad1` 到 `pad6` 为 [上, 下]，表格 `table-padding` 为 [上下, 左右]。行高填倍数，字重填 100 到 900 的整百数，底纹长度和混色比例填 0 到 100 的整数。标题字距与公式描边以 em 为单位。阴影对象的 `y`、`blur` 以 px 为单位，`light`、`dark` 为不透明度百分数。字体填按优先级排列的名称数组，建议以通用字体族结尾。字体由本机提供。

## 校验、导出与维护

- `node theme.mjs list` 查看已安装的主题和当前选择。只编辑 JSON 时，执行 `use` 才更新实际阅读界面。
- `node theme.mjs validate` 检查全部文件。JSON Schema 2020-12 负责字段、格式和取值范围，编译器另外检查文件名、引用关系和 CSS 引用。
- `node theme.mjs export misty-jiangnan > /tmp/misty-jiangnan.tokens.json` 导出解析后的项目格式 JSON。每条记录包含类型、用途、CSS 变量名和两种外观的可用值。
- `node theme.mjs build` 从字典和主题重新生成 Schema 与[色谱](./swatches.html)。仅需重建 Schema 时使用 `node theme.mjs schema`。
- `npm test` 检查默认值、异常输入、引用、内置主题文字对比度以及失败回滚。新主题建议对照明暗样张检查正文和代码，常规文字与底色的目标对比度为 4.5∶1 以上。
- `node launch.mjs --test misty-jiangnan` 在独立临时配置里检查指定主题，不切换正在使用的主题。内置测试覆盖标题、表格、引用、滚动、九色高亮、公式、图表与聊天隔离。它使用示例 DOM，样张和真实客户端最终排版可能随本机字体和客户端版本略有区别。

新增变量时，在 [design-tokens.mjs](./design-tokens.mjs) 注册类型、中文用途和默认值。每个叶子键唯一，编译为 `--cr-叶子键`。样式由 [preview.css](./preview.css)、[diagrams.css](./diagrams.css) 和 [highlight.js](./highlight.js) 消费。色谱的页面布局在 [swatches.template.html](./swatches.template.html)。修改字典或模板后重新构建并运行测试。`theme.schema.json`、`swatches.html` 和 `reader.css` 均为生成文件。
