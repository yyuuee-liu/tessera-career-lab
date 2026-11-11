# Phase 1 · 视觉规范与响应式

> 风格：Neo-Minimal Bento Dashboard。  
> 目标：首页有明确的 Bento 节奏；Workspace 内优先阅读、比较和操作效率，不做装饰性图表或侧边栏。

## 1. 色彩

| Token | 值 | 用途 |
|---|---|---|
| `--tl-lime` | `#D6FA53` | Hero、主行动、选中阶段、Mock 强调 |
| `--tl-ink` | `#171A17` | 文字、深色按钮、边框强调 |
| `--tl-white` | `#FFFFFF` | 卡片、浮层、输入框 |
| `--tl-fog` | `#F2F3F0` | 页面底色、次级块 |
| `--tl-line` | `#DFE3DA` | 卡片与分隔线 |
| `--tl-muted` | `#6C756B` | 说明文字 |
| `--tl-amber` | `#9A5B00` | 待更新 / 数据边界提示 |
| `--tl-danger` | `#A1281C` | 破坏性操作 / 错误 |

- 不使用蓝紫渐变、深森林绿、传统企业后台蓝。
- 青柠只做强调，不做大面积正文背景（Hero 除外）。

## 2. 形状、阴影与排版

- 圆角：Hero/抽屉 `32px`；卡片 `24px`；工具栏 `18px`；按钮/输入 `999px`。
- 阴影：`0 24px 60px -42px rgba(23,26,23,.55)`；轻浮层 `0 12px 30px -26px`。
- 字体：
  - 标题：Helvetica Neue / Avenir Next / PingFang SC，负字距。
  - 正文：Avenir Next / PingFang SC。
  - 路径/序号：SFMono / Menlo。
- 间距使用 4/8/12/16/24/32/48 的近似阶梯。
- 卡片边界用 1px 细线和柔和阴影，不用重投影。

## 3. Bento 规则

- Home 12 列网格：
  - Hero 8 列 + Workspace 摘要 4 列。
  - 四阶段 8 列 + 数据说明 4 列。
- Workspace：
  - Explore 为「职业列表 320–360px + A2UI 画布」。
  - Compare / Decide / Prepare 使用全宽工具栏 + A2UI 卡片网格。
  - 不新增侧边栏、图表、装饰模块。
- 所有卡片信息层级：kicker → 标题 → 说明 → 操作；状态尽量并入阶段条，不重复堆叠。

## 4. A2UI 与 React 共用 Tokens

`.tl-a2ui-surface` 把 A2UI 变量映射到同一套 token：

```css
--a2ui-color-primary: var(--tl-ink);
--a2ui-color-surface: var(--tl-white);
--a2ui-color-background: var(--tl-white);
--a2ui-color-on-background: var(--tl-ink);
--a2ui-color-border: var(--tl-line);
--a2ui-border-radius: 18px;
--a2ui-font-family: var(--tl-font-sans);
```

- Basic Catalog 的 Card/Text/Button/TextField/CheckBox 与自定义 `EvidenceChip` 都使用这些变量。
- 自定义组件样式同样引用 `--tl-*` token。

## 5. 响应式

- `≤1080px`：Home 改为 6 列；Explore 两栏收窄；Workspace 头部纵向堆叠。
- `≤760px`：
  - Home Bento 单列；四阶段 2×2。
  - 阶段条 4 个阶段等分可见，隐藏 status hint。
  - Explore 列表与档案上下排列。
  - A2UI Row 改为纵向堆叠；Compare 矩阵退化为逐角色卡片。
  - 工作台抽屉全屏；无水平溢出（E2E 在 390px 视口验证）。
- 顶部栏在移动端隐藏品牌名/工作台名，只保留品牌标、Mock 标识、工作台摘要按钮。

## 6. 视觉证据

- `evidence/screenshots/phase1/01-home.png`
- `evidence/screenshots/phase1/02-explore.png`
- `evidence/screenshots/phase1/03-compare.png`
- `evidence/screenshots/phase1/04-decide.png`
- `evidence/screenshots/phase1/05-prepare.png`
- `evidence/screenshots/phase1/06-workbench.png`
- `evidence/screenshots/phase1/09-mobile-home.png`
- `evidence/screenshots/phase1/10-mobile-workspace.png`

## 7. 参考图说明

当前会话的附件中没有可读取的 TaskLab 参考图文件；实现依据是需求中明确给出的四色 palette、Bento Grid、大圆角、轻阴影、浮层与“年轻现代”方向。若提供参考图文件，可在不改信息架构的前提下做一轮逐区块视觉对齐（间距、圆角、卡片比例、Hero 排版）。
