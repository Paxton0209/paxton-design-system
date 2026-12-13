# Web kit · 网页组件

[English](#english) · [中文](#中文)

---

## English

Reference components for websites and desktop tools. Used by DriveScene Studio and the portfolio; products pin this repo as a submodule at `design-system/`.

| What | Where |
| --- | --- |
| Component spec | [`COMPONENTS.md`](../COMPONENTS.md) |
| Reference code | [`components/components.css`](../components/components.css), [`components/components.js`](../components/components.js) |
| Every state, light and dark | [`gallery.html`](../gallery.html) |
| Worked pages | [`examples/portfolio.html`](../examples/portfolio.html), [`examples/workbench.html`](../examples/workbench.html) |
| Checks | [`checks/README.md`](../checks/README.md) |
| Tokens | [`tokens/tokens.json`](../tokens/tokens.json) → `tokens/tokens.css` |

### Components

| Group | Components |
| --- | --- |
| Actions | Button `.ds-btn` · Link `.ds-link` |
| Inputs | Segmented `.ds-seg` · Switch `.ds-switch` · Select and menu `.ds-select` `.ds-menu` · Field `.ds-field` · Checkbox `.ds-check` · Radio `.ds-radio` · Slider `.ds-slider` |
| Navigation | Tabs `.ds-tabs` |
| Containers | Row `.ds-row` · Card `.ds-card` · Panel `.ds-panel` · Dialog `.ds-dialog` |
| Feedback | Tooltip `.ds-tooltip` · Toast `.ds-toast` · Empty `.ds-empty` · Skeleton `.ds-skel` |
| Content pages | Tag `.ds-tag` · Chip `.ds-chip` · Quote `.ds-quote` · Section `.ds-section` |

Load `tokens.css`, then `components.css`; call `init()` from `components.js` for keyboard and state behavior. Copy a component before building a new one; ask before adding anything not listed here.

---

## 中文

网站和桌面工具用的参考组件。DriveScene Studio 和作品集都在用；产品以子模块把本仓库挂在 `design-system/`。

| 内容 | 位置 |
| --- | --- |
| 组件规格 | [`COMPONENTS.md`](../COMPONENTS.md) |
| 参考代码 | [`components/components.css`](../components/components.css)、[`components/components.js`](../components/components.js) |
| 全部状态，浅深两套 | [`gallery.html`](../gallery.html) |
| 示例页 | [`examples/portfolio.html`](../examples/portfolio.html)、[`examples/workbench.html`](../examples/workbench.html) |
| 检查脚本 | [`checks/README.md`](../checks/README.md) |
| 设计变量 | [`tokens/tokens.json`](../tokens/tokens.json) → `tokens/tokens.css` |

### 组件

| 分组 | 组件 |
| --- | --- |
| 操作 | 按钮 `.ds-btn` · 链接 `.ds-link` |
| 输入 | 分段控件 `.ds-seg` · 开关 `.ds-switch` · 下拉与菜单 `.ds-select` `.ds-menu` · 文本输入 `.ds-field` · 复选框 `.ds-check` · 单选 `.ds-radio` · 滑杆 `.ds-slider` |
| 导航 | 标签页 `.ds-tabs` |
| 容器 | 列表行 `.ds-row` · 卡片 `.ds-card` · 面板 `.ds-panel` · 对话框 `.ds-dialog` |
| 反馈 | 提示气泡 `.ds-tooltip` · 提示条 `.ds-toast` · 空状态 `.ds-empty` · 骨架 `.ds-skel` |
| 内容页 | 标签 `.ds-tag` · 胶囊 `.ds-chip` · 引文 `.ds-quote` · 小节 `.ds-section` |

先加载 `tokens.css`，再加载 `components.css`；调用 `components.js` 里的 `init()` 获得键盘和状态行为。先从这里复制组件；列表里没有的，先问再加。
