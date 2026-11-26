# 预览类型、推断规则与模板依赖

目录
1. 支持的类型一览
2. language / preview_type 推断
3. React 模板
4. Vue 模板
5. 截图支持范围
6. 常见报错

## 1. 支持的类型一览

| language | 典型扩展名 | 表现 | 备注 |
|---|---|---|---|
| `html` | `.html` `.htm` | 渲染页面 | 样式、脚本全部内联；拿不到 AIPP SDK |
| `markdown` | `.md` | 渲染 Markdown | |
| `svg` | `.svg` | 渲染矢量图 | |
| `xml` | `.xml` | 展示 XML | 文件名含 `drawio` 时按 draw.io 处理 |
| `mermaid` | `.mmd` | 渲染图表 | 适合流程图、时序图、关系图 |
| `drawio` | `.drawio`、`*drawio*.xml` | draw.io 图，用户可继续编辑、导出 | |
| `react` / `jsx` / `tsx` | `.jsx` `.tsx` | 用 Bun + Vite 启动 React 19 预览 | 单个组件文件，默认导出 |
| `vue` | `.vue` | 用 Bun + Vite 启动 Vue 3 预览 | 单文件组件，需要 `<template>` 和 `<script setup>` 或 `export default` |
| `ts` / `js` | `.ts` `.js` | 自动判断是 React 还是 Vue 组件 | 两者都不像就报错 |
| `powershell` | 必须显式传 | **在用户机器上执行** | 发布前确认用户意图 |
| `applescript` | 必须显式传 | **在用户机器上执行**（macOS） | 同上 |

别名：`md`→`markdown`，`htm`→`html`，`typescript`→`ts`，`javascript`→`js`，`drawio:xml`→`drawio`。

不支持：Python、纯文本 `.txt`、其他任何类型。传了也会报「不支持」。

## 2. language / preview_type 推断

- 传了 `language` 就用传的值（先做别名归一）；没传就按入口文件扩展名推断。
- 推断不出来（如 `.ps1`、`.scpt`、`.py`、`.txt`）会得到不支持的类型，发布失败。
- `preview_type` 不传时等于 `language`。一般不需要单独传。
- React 识别条件：有 `import` 或 `export`，有函数组件或箭头函数组件，并且有 `return (` 或 `return <` 形式的 JSX 返回。
- Vue 识别条件：同时含 `<template>`、`<script`，并且有 `setup`、`defineComponent` 或 `export default`。
- 不完整的片段（只有一段 JSX、只有 `<template>`）不会被预览，要写成完整组件。

## 3. React 模板

入口内容会被写入模板的 `src/UserComponent.tsx`，取默认导出（没有默认导出时取名为 `UserComponent` 的导出）渲染。首次预览需要 Bun；用户没装时 AIPP 会弹窗询问是否自动安装。

可直接 import 的依赖（只有这些，不能安装新包）：

- `react`、`react-dom`（19）
- shadcn/ui 组件：`@/components/ui/<name>`，可用：accordion、alert、alert-dialog、aspect-ratio、avatar、badge、breadcrumb、button、calendar、card、carousel、chart、checkbox、collapsible、command、context-menu、dialog、drawer、dropdown-menu、form、hover-card、input、input-otp、label、menubar、navigation-menu、pagination、popover、progress、radio-group、resizable、scroll-area、select、separator、sheet、sidebar、skeleton、slider、sonner、switch、table、tabs、textarea、toggle、toggle-group、tooltip
- `lucide-react`（图标）、`recharts`（图表，2.15）、`@tanstack/react-table`、`date-fns`、`zod`、`react-hook-form` + `@hookform/resolvers`、`sonner`、`cmdk`、`vaul`、`embla-carousel-react`、`react-day-picker`、`react-resizable-panels`、`input-otp`、`next-themes`
- 样式工具：Tailwind CSS v4 类名、`clsx`、`tailwind-merge`、`class-variance-authority`
- AIPP SDK：`@/lib/artifact-sdk`

## 4. Vue 模板

入口内容会被写入模板的 `src/UserComponent.vue`。同样需要 Bun。

可直接 import 的依赖：`vue`（3.5）、`element-plus`、`pinia`、Tailwind CSS v4 类名、`@/lib/artifact-sdk`。

## 5. 截图支持范围

`capture_artifact_screenshot` 参数：`artifact_key`、`entry_file`（必填），可选 `language`、`preview_type`、`output_mode`（`base64` 默认 / `path`）、`selector`（截图前等待并点击的 CSS 选择器）、`width`（默认 800）、`height`（默认 600）、`delay_ms`（默认 300）。

- 支持：html、markdown、svg、xml、React、Vue。
- 不支持：mermaid、drawio、powershell、applescript。这些类型发布后就不要再调截图。
- 移动端（Android）没有截图能力。
- 截图前不需要先发布，但入口文件必须已写到工作区。

## 6. 常见报错

| 报错含义 | 处理 |
|---|---|
| 入口文件不存在 | 检查路径是否是 `<artifacts_dir>/<artifact_key>/<entry_file>` |
| 不支持的 language | 显式传 `language`，或换成支持的类型 |
| 不是完整的 React/Vue 组件 | 补全 import、组件函数、JSX return 或 `<template>` |
| 入口文件超过 2 MiB | 精简内容；大数据放到 `db_id` 绑定的数据库里 |
| 找不到模块 | import 了模板外的包，换成模板自带依赖或手写实现 |
| `artifact_key` / `entry_file` 含非法段 | 只用相对路径，不要 `..`、盘符或开头的 `/` |
