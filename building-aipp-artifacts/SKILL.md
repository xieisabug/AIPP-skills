---
name: building-aipp-artifacts
description: "在 AIPP 里制作并发布 Artifact（可在侧栏和独立窗口预览的单文件小工具、页面、React/Vue 组件、Mermaid/draw.io 图表），用 get_artifact_workspace 写文件、show_artifact 发布、capture_artifact_screenshot 自检，并可绑定数据库和助手让工具保存数据、调用 AI。当用户要做可反复使用的小工具、交互页面、图表或流程图，或需要在 show_artifact、preview_code、preview_file、present_choices 之间选择展示方式时使用。Triggers: artifact, show_artifact, mini app, dashboard, diagram, 小工具, 制品."
metadata:
  author: Xieisabug
  version: "2.0.1"
  aipp-version: "1.6.6"
---

# 在 AIPP 里制作 Artifact

Artifact 是写在会话工作区里、经 `show_artifact` 显式发布的**单个入口文件**。只有发布过的文件才出现在用户侧栏；聊天里的代码块永远不会自动变成 Artifact。

## 1. 先选对展示方式

| 用户要的东西 | 用什么 |
|---|---|
| 要反复使用的小工具（记账、清单、计算器、需要存数据或调用 AI） | `show_artifact`，必要时绑定 `db_id` / `assistant_id` |
| 流程图、架构图、关系图 | Mermaid（`.mmd`）或 draw.io（`.drawio`）文件，用 `show_artifact` 发布 |
| 在聊天里看一次就够的演示、交互图表 | `preview_code`（`aipp:ui_interaction`，渲染内联 HTML） |
| 让用户调参数、排序或一次填写多项再交回给你 | `preview_code` + `interaction_mode: "submit_once"` |
| 展示已有的 Markdown、Word、Excel、PPT、PDF、图片 | `preview_file`（`aipp:ui_interaction`，`url` 填本地路径） |
| 让用户在 2–6 个版本里拍板 | `present_choices`（`aipp:ui_interaction`），候选可以是 `type: "artifact"` |
| 文章、报告、表格数据 | 写成 .md / .docx / .xlsx 文件，不要做成 Artifact |

消息带 `<external_channel_input>`（例如来自飞书）时，用户在那边**看不到** Artifact 和 `preview_code`，改用文字结论或文件交付。

## 2. 工具与可用性

工具属于内置服务 `aipp:artifact`：

- `get_artifact_workspace`：无参数，返回 `workspace_path`、`artifacts_dir`、`manifest_path`、`recommended_flow`。
- `show_artifact`：发布。必填 `artifact_key`、`entry_file`；可选 `title`、`language`、`preview_type`、`db_id`、`assistant_id`。
- `capture_artifact_screenshot`：渲染入口并返回 PNG，用于自检。

写文件用 `aipp:operation` 的 `read_file` / `write_file` / `edit_file` / `list_directory`，参数是**绝对路径**（`file_path`；`list_directory` 用 `path`）。改已有文件前必须先 `read_file`。

如果当前工具列表里没有这些工具，不要假装发布成功：告诉用户在该助手的配置里启用内置工具「Artifact」（以及文件操作工具），或改用 `preview_code` / 文件交付。

## 3. 标准流程

1. 调 `get_artifact_workspace`，记下 `artifacts_dir`。
2. 选一个 `artifact_key`（相对路径风格，如 `tools/expense`，不能含 `..` 或绝对路径）。
3. 把入口文件写到 `<artifacts_dir>/<artifact_key>/<entry_file>`，例如 `.../artifacts/tools/expense/index.html`。
4. 调 `show_artifact({ artifact_key, entry_file, title, ... })`。
5. 能截图就调 `capture_artifact_screenshot({ artifact_key, entry_file })` 看渲染结果，有问题就改文件、重新发布。
6. 回复用户：一句话说明发布了什么、怎么用。不要把整份源码贴回聊天，除非用户要求。

## 4. 红线：只有入口文件会被加载

- 预览**只加载 `entry_file` 这一个文件**，同目录的其他文件、相对 import、拆出去的 CSS 都不会生效。
- HTML：样式和脚本全部内联在同一个文件里。
- React / Vue：写成**一个**组件文件，默认导出组件；只能 import 模板自带的依赖（React 模板含 shadcn/ui、lucide-react、recharts、tailwind 等，Vue 模板含 element-plus、pinia、tailwind）。**不能安装新的 npm 包**，import 模板外的包会直接失败。
- 入口文件最大 2 MiB。
- 不要依赖外网资源（CDN 字体、远程脚本）；用户可能离线。
- 多文件工程只在 `present_choices` 的 `type: "artifact"` 候选里支持（用户在桌面确认后才会安装依赖并构建），`show_artifact` 不支持。

## 5. language 推断与必须显式传的情况

不传 `language` 时按扩展名推断：`.html` `.md` `.svg` `.mmd` `.drawio` `.xml` `.tsx` `.jsx` `.vue` `.ts` `.js` 都能自动识别。以下情况**必须**显式传：

- PowerShell（`language: "powershell"`）和 AppleScript（`language: "applescript"`）：它们的扩展名推断不出来；而且这两类是**在用户机器上执行**，不是渲染展示，发布前先和用户确认意图。
- `.txt`、`.py` 等其他扩展名：会被判为不支持而报错。Python 不是可发布的 Artifact 类型。

`.tsx/.ts/.js` 会自动判断是 React 还是 Vue 组件，两者都不像就报错。各类型细节、模板依赖清单与限制见 `references/preview-types.md`。

## 6. 数据库与 AI 绑定（AIPP SDK）

需要保存数据或调用 AI 的工具，发布时带上：

- `db_id`：自定义名称，只能用字母、数字、`_`、`-`，最长 64。首次使用自动创建；**同名即共享同一个数据库**，所以给每个工具起独立且稳定的名字，除非有意共享。
- `assistant_id`：要调用的助手 ID（数字）。

在组件里 `import { AIPP } from '@/lib/artifact-sdk'`，使用 `AIPP.db.*`、`AIPP.ai.*`、`AIPP.config.*`。

限制：SDK **只在 React / Vue 入口、且在独立预览窗口里可用**。HTML 入口和侧栏内嵌预览拿不到 SDK。需要存数据或调用 AI 时，一定写成 React 或 Vue 组件，并告诉用户从卡片打开独立窗口使用。接口签名与示例见 `references/runtime-sdk.md`。

## 7. 更新与重新发布

- 用同一个 `artifact_key` 再次 `show_artifact` 就是更新；没传的 `title`、`db_id`、`assistant_id` 沿用上次的值。
- 优先用 `edit_file` 增量修改，不要每次整文件重写。
- 换 `db_id` 等于换数据库，旧数据不会迁移，改之前先问用户。

## 8. 何时可以在消息里贴代码

只有用户明确要求「直接给代码」、你在解释方案或展示差异片段时才贴。贴了也不等于发布，需要侧栏可用就走第 3 节流程。

## 读取参考文件

用 `load_skill` 读取，`command` 填 `building-aipp-artifacts`、`source_type` 填 `agents`、`file` 填相对路径（如 `references/runtime-sdk.md`）；原生 Agent（Claude Code、Codex 等）直接读本 skill 目录下的文件。

- `references/preview-types.md`：支持的类型、推断规则、模板依赖、截图支持范围。
- `references/runtime-sdk.md`：`AIPP.db` / `AIPP.ai` / `AIPP.config` 签名与完整示例。
