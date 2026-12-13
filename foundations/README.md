# Foundations · 基础

[English](#english) · [中文](#中文)

---

## English

Shared by the web kit and the HMI kit. This folder is an index; the files stay where products already link to them.

### Principles

| ID | Principle | Rule |
| --- | --- | --- |
| DNA-01 | Structure over ornament | 1 px hairlines, alignment and disciplined spacing carry the page. No decorative illustrations, stickers or busy backdrops. |
| DNA-02 | Value before color | Emphasis comes from ink against grey, not loud color, heavy shadow or smaller type. |
| DNA-03 | 90% neutral, one blue | White, cool grey tray `#F5F5F7`, graphite `#141416`–`#262628`. One functional blue for on, selected and progress only. |
| DNA-04 | Tray and card | A quiet outer tray holds a crisp inner card with a 1 px hairline. No heavy elevation or glossy glass. |
| DNA-05 | One quiet texture | At most one restrained background: soft diffuse light, monochrome halftone or faint data. Never stacked. |
| DNA-06 | Calm tools | Legible chrome, clear states, room to breathe. Not a marketing layout. |

Source: Figma Guideline, page 00 Principles. Dashnote's `docs/00-design-principles.md` holds the same list.

### Files

| Topic | Web | HMI |
| --- | --- | --- |
| Color | [`tokens/tokens.json`](../tokens/tokens.json) → `tokens/tokens.css`, SPEC §2 | [`color/color-tokens.en.md`](../color/color-tokens.en.md) |
| Type | SPEC §5 | SPEC §13.1 and hmi-design-kit `design/02-tokens` |
| Spacing, radius, motion | `tokens/tokens.json`, SPEC §4, §6, §8 | hmi-design-kit `design/02-tokens` |
| Icons | SPEC §9 | [`icons/icon-guideline.en.md`](../icons/icon-guideline.en.md), Dashline |
| Figures | [`illustrations/README.md`](../illustrations/README.md), [`CATALOG.md`](../illustrations/CATALOG.md) | — |

### Typeface

Halden is the brand typeface: Latin, figures and Simplified Chinese in one family, with an OLED night grade. Source and downloads: [Paxton0209/halden](https://github.com/Paxton0209/halden).

- Web and slides: Regular 400 and Medium 500. HMI: Medium 500 and SemiBold 600.
- Hierarchy comes from ink at 100, 70 and 45 percent first, then weight. Letter spacing is always 0.
- Changing numbers (speed, time, progress) use tabular figures.

The web token `--ds-font-family` is Halden, falling back to Halden SC and Inter (D-116). Features are `"calt" 1, "kern" 1`; do not turn on Inter's `cv11` or `ss01`, which in Halden switch to a double-storey a and round-tailed 6 and 9.

### Canvases

| Canvas | Size | Rules |
| --- | --- | --- |
| Web | 1104 column | 4 px steps from 2 to 128; reading column 640, grid column 960 |
| Slides | 1920 × 1080 | Title at x 120, y 112; radii 28 / 20 / 12 / 8 |
| Figures | 1600 × 900 | Light grey ground, bilingual from one source |
| HMI | 1920 × 1200 | Status 80, scene 740, app 1180, dock 110; hit area ≥ 56 |

---

## 中文

网页组件和车机组件共用。这个文件夹只是索引，文件留在原位置，产品现有的引用路径不变。

### 原则

| 编号 | 原则 | 规则 |
| --- | --- | --- |
| DNA-01 | 结构大于装饰 | 1px 发丝线、对齐和严格的间距撑起画面。不用装饰插画、贴纸和繁忙的背景。 |
| DNA-02 | 先用明度 | 重点靠墨色和灰的深浅，不靠鲜艳颜色、重阴影或缩小字号。 |
| DNA-03 | 九成中性，一个蓝 | 白、冷浅灰托盘 `#F5F5F7`、石墨 `#141416`–`#262628`。唯一的功能蓝只表示开启、选中和进度。 |
| DNA-04 | 托盘和卡片 | 浅灰外托盘托住一张带 1px 发丝边的白卡。不用厚投影和光面玻璃。 |
| DNA-05 | 只要一层纹理 | 背景最多一层克制的效果：柔和弥散光、单色半调或淡淡的数据，不叠加。 |
| DNA-06 | 安静的工具 | 好读、状态清楚、有呼吸感，不做营销页排版。 |

来源：Figma Guideline 的 00 Principles 页；Dashnote 的 `docs/00-design-principles.md` 是同一份。

### 文件

| 主题 | 网页 | 车机 |
| --- | --- | --- |
| 颜色 | [`tokens/tokens.json`](../tokens/tokens.json) → `tokens/tokens.css`，SPEC 第 2 节 | [`color/color-tokens.md`](../color/color-tokens.md) |
| 字体 | SPEC 第 5 节 | SPEC 13.1 和 hmi-design-kit 的 `design/02-tokens` |
| 间距、圆角、动效 | `tokens/tokens.json`，SPEC 第 4、6、8 节 | hmi-design-kit 的 `design/02-tokens` |
| 图标 | SPEC 第 9 节 | [`icons/icon-guideline.md`](../icons/icon-guideline.md)、Dashline |
| 配图 | [`illustrations/README.md`](../illustrations/README.md)、[`CATALOG.md`](../illustrations/CATALOG.md) | — |

### 字体

Halden 是品牌字体：拉丁、数字和简体中文在一个字族里，带 OLED 夜间版。源文件和下载见 [Paxton0209/halden](https://github.com/Paxton0209/halden)。

- 网页和 PPT 用 Regular 400、Medium 500；车机用 Medium 500、SemiBold 600。
- 层级先靠墨色 100%、70%、45%，再靠字重。字距永远为 0。
- 会变的数字（车速、时间、进度）用等宽数字。

网页 token `--ds-font-family` 是 Halden，回退 Halden SC 和 Inter（D-116）。字形开关用 `"calt" 1, "kern" 1`；不要开 Inter 的 `cv11`、`ss01`，它们在 Halden 里会换成双层 a 和圆尾 6、9。

### 画布

| 画布 | 尺寸 | 规则 |
| --- | --- | --- |
| 网页 | 1104 正文栏 | 4px 阶梯 2–128；阅读栏 640，网格栏 960 |
| PPT | 1920 × 1080 | 标题 x120、y112；圆角 28 / 20 / 12 / 8 |
| 配图 | 1600 × 900 | 浅灰底，中英同源 |
| 车机 | 1920 × 1200 | 状态栏 80、场景 740、应用 1180、Dock 110；点击区 ≥ 56 |
