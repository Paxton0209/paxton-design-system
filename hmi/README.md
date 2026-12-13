# HMI kit · 车机组件

[English](#english) · [中文](#中文)

---

## English

In-car centre screen: 1920 × 1200, read at arm's length, one glance under two seconds, Light and Dark through the Color mode.

### Which source wins

1. **[hmi-design-kit](https://github.com/Paxton0209/hmi-design-kit)** (private for now): principles, tokens, the 1920 × 1200 layout, the index of 98 components, eight example recipes and the author's taste rules. Written for AI agents; start at its `AGENTS.md`.
2. **This repo:** [`color/color-tokens.en.md`](../color/color-tokens.en.md) (HMI color tokens 1.0) and [`icons/icon-guideline.en.md`](../icons/icon-guideline.en.md) (icon spec 1.2) stay valid.
3. **SPEC §13** describes the earlier 1600 × 1000 canvas. Where it disagrees with hmi-design-kit, hmi-design-kit is newer.

### Figma

| File | Holds |
| --- | --- |
| [Guideline](https://www.figma.com/design/yxHbApCtnealXacguziLKe/Guideline) | 00 Principles, 01 Color, 02 Type, 03 Size, 04 Icons, 05 Components, 06 Screens, 07 Map & Scene |
| [UI-UX Library](https://www.figma.com/design/qiPTH6OH2yigVKfIavhQbI/UI-UX-Library) | Components page by page, examples EX-01 to EX-08, review page |
| [Design Reference](https://www.figma.com/design/03WCJvxtvD1HO1NtT68D02/Design-Reference) | References, slides, figures, video elements |

The `lib test` file named in STATUS and HANDOFF predates these three files.

### Component groups

| Group | Components |
| --- | --- |
| System | status-bar · dock · side-nav · screen · settings-page · map-page |
| Controls | button · tile-button · icon-button · toggle-group · switch · slider · stepper · checkbox-radio · picker · input-field · chip · tag · badge |
| Lists and cards | list-row · choice-row · list-card · list-header · tire-pressure · drive-modes · consumption-history |
| Feedback | dialog · banner · toast · progress · empty-state |
| Navigation and search | search-bar · poi-row · search-keyboard · poi-detail · route-planner · tbt-panel · tbt-trip-summary · lane-cell · map-control-stack |
| Voice and AI | voice-orb · user-speech · thinking · assistant-speech |
| Map and scene | driving · parking · road · elevated road · junction · ramp · cut-in · nav-puck |

---

## 中文

车内中控屏：1920 × 1200，一臂距离外看，单次扫视不超过 2 秒，日夜两套通过 Color 变量模式切换。

### 以哪份为准

1. **[hmi-design-kit](https://github.com/Paxton0209/hmi-design-kit)**（暂时私有）：原则、token、1920 × 1200 布局、98 个组件的索引、8 组示例做法和作者的口味规则。写给 AI 用，从它的 `AGENTS.md` 开始。
2. **本仓库：** [`color/color-tokens.md`](../color/color-tokens.md)（车机颜色 token 1.0）和 [`icons/icon-guideline.md`](../icons/icon-guideline.md)（图标规范 1.2）继续有效。
3. **SPEC 第 13 节** 写的是早期 1600 × 1000 画布。和 hmi-design-kit 冲突时，以较新的 hmi-design-kit 为准。

### Figma

| 文件 | 内容 |
| --- | --- |
| [Guideline](https://www.figma.com/design/yxHbApCtnealXacguziLKe/Guideline) | 00 原则、01 颜色、02 字体、03 尺寸、04 图标、05 组件、06 屏幕、07 地图与场景 |
| [UI-UX Library](https://www.figma.com/design/qiPTH6OH2yigVKfIavhQbI/UI-UX-Library) | 按页分的组件、示例 EX-01 到 EX-08、评审页 |
| [Design Reference](https://www.figma.com/design/03WCJvxtvD1HO1NtT68D02/Design-Reference) | 参考、PPT、配图、视频元素 |

STATUS 和 HANDOFF 里写的 `lib test` 文件早于这三个文件。

### 组件分组

| 分组 | 组件 |
| --- | --- |
| 系统 | status-bar · dock · side-nav · screen · settings-page · map-page |
| 控件 | button · tile-button · icon-button · toggle-group · switch · slider · stepper · checkbox-radio · picker · input-field · chip · tag · badge |
| 列表与卡片 | list-row · choice-row · list-card · list-header · tire-pressure · drive-modes · consumption-history |
| 反馈 | dialog · banner · toast · progress · empty-state |
| 导航与搜索 | search-bar · poi-row · search-keyboard · poi-detail · route-planner · tbt-panel · tbt-trip-summary · lane-cell · map-control-stack |
| 语音与 AI | voice-orb · user-speech · thinking · assistant-speech |
| 地图与场景 | 行车 · 泊车 · 普通道路 · 高架 · 路口 · 匝道 · 他车切入 · nav-puck |
