# Paxton Yao Design System · 设计系统

[English](#english) · [中文](#中文)

---

## English

One design system behind an automotive HMI practice and four tools: DriveScene Studio, Halden, Dashline and Dashnote. The overseas name is **Paxton Yao**; in China the name is **Parker**. Both share the P mark.

### Four layers

| Layer | Start here | What it holds |
| --- | --- | --- |
| Brand | [`brand/`](brand/README.md) | P mark, the two names, voice, brand color use, what we never do |
| Foundations | [`foundations/`](foundations/README.md) | Principles, web tokens, HMI color tokens, Halden type, spacing, Dashline icons, figures |
| Web kit | [`web/`](web/README.md) | 22 web components, gallery, examples and checks |
| HMI kit | [`hmi/`](hmi/README.md) | 1920 × 1200 cockpit rules (hmi-design-kit), HMI color and icon specs, Figma UI-UX Library |

The four folders are entry points. Code and specs stay where they were (`tokens/`, `components/`, `color/`, `icons/`, `illustrations/`, `checks/`), so products that pin this repo as a submodule and every existing link keep working.

### Where to begin

- **Designers:** [`brand/`](brand/README.md), then Figma Guideline and UI-UX Library (links in [`hmi/`](hmi/README.md)).
- **Engineers:** `tokens/tokens.css`, [`COMPONENTS.md`](COMPONENTS.md), `components/`.
- **AI agents:** [`HANDOFF.md`](HANDOFF.md) first, then [`SPEC.md`](SPEC.md), [`COMPONENTS.md`](COMPONENTS.md) and [`STATUS.md`](STATUS.md). For in-car screens, read [`hmi/`](hmi/README.md) before SPEC §13.

### Rules for every agent and designer

1. Implement from the spec. Record an unconfirmed visual rule as pending; never write it as settled.
2. In web code, color, radius, size, weight, spacing and shadow come only from `var(--ds-…)`.
3. Copy controls from `components/`. Ask before inventing a missing one.
4. Web changes ship with desktop and phone screenshots in light and dark, and the checks in `checks/`.
5. Say plainly what is implemented, what is verified and what is not.

### Use

```html
<link rel="stylesheet" href="design-system/tokens/tokens.css">
```

`tokens.css` loads the Halden webfonts itself. Theme: `<html data-theme="light|dark">`; without it the page follows the system. Change variables only in `tokens/tokens.json`, then run `node tokens/build-tokens.mjs`.

Changes go through pull requests and CI; the author approves and tags releases. See [`GOVERNANCE.md`](GOVERNANCE.md). Current versions: SPEC 1.7, COMPONENTS 1.1, HMI icon spec 1.2, HMI color tokens 1.0. History and reasons live in [`DECISIONS.md`](DECISIONS.md).

---

## 中文

这是一套设计系统，服务于车机 HMI 设计工作和四个工具：DriveScene Studio、Halden、Dashline、Dashnote。海外名字是 **Paxton Yao**，国内名字是 **Parker**，两者共用 P 标志。

### 四层结构

| 层 | 入口 | 内容 |
| --- | --- | --- |
| 品牌 | [`brand/`](brand/README.md) | P 标志、两个名字、语气、品牌用色、不做什么 |
| 基础 | [`foundations/`](foundations/README.md) | 原则、网页 token、车机颜色 token、Halden 字体、间距、Dashline 图标、配图 |
| 网页组件 | [`web/`](web/README.md) | 22 个网页组件、展示页、示例和检查脚本 |
| 车机组件 | [`hmi/`](hmi/README.md) | 1920 × 1200 车机规则（hmi-design-kit）、车机颜色和图标规范、Figma UI-UX Library |

这四个文件夹只是入口。代码和规范文件都留在原来的位置（`tokens/`、`components/`、`color/`、`icons/`、`illustrations/`、`checks/`），所以用子模块锁定本仓库的产品和所有现有链接都不受影响。

### 从哪开始

- **设计师：** 先看 [`brand/`](brand/README.md)，再看 Figma 的 Guideline 和 UI-UX Library（链接在 [`hmi/`](hmi/README.md)）。
- **工程师：** `tokens/tokens.css`、[`COMPONENTS.md`](COMPONENTS.md)、`components/`。
- **AI：** 先读 [`HANDOFF.md`](HANDOFF.md)，再读 [`SPEC.md`](SPEC.md)、[`COMPONENTS.md`](COMPONENTS.md) 和 [`STATUS.md`](STATUS.md)。做车机屏幕时，先读 [`hmi/`](hmi/README.md)，再读 SPEC 第 13 节。

### 给所有 AI 和设计执行者的规则

1. 按规范执行。没有作者确认的新视觉规则记成待定，不写成已定。
2. 网页代码里的颜色、圆角、字号、字重、间距、阴影只用 `var(--ds-…)`。
3. 控件从 `components/` 复制；没有的先问，不自己造。
4. 网页改动交付桌面和手机、浅深两套截图，并跑 `checks/` 里适用的检查。
5. 如实区分「已实现」「已验证」「未验证」。

### 接入

```html
<link rel="stylesheet" href="design-system/tokens/tokens.css">
```

`tokens.css` 会自己加载 Halden 网页字体。主题：`<html data-theme="light|dark">`，不写时跟随系统。改变量只改 `tokens/tokens.json`，再运行 `node tokens/build-tokens.mjs`。

改动一律走 PR 和 CI，由作者批准、打版本标签，见 [`GOVERNANCE.md`](GOVERNANCE.md)。当前版本：SPEC 1.7、COMPONENTS 1.1、车机图标规范 1.2、车机颜色 token 1.0。为什么这样定、取代了什么，见 [`DECISIONS.md`](DECISIONS.md)。
