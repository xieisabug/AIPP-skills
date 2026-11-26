---
name: developing-aipp-plugins
description: 指导在用户本机开发、构建、安装和调试 AIPP 插件（plugin.json + dist/main.js 脚本插件，或 runtime.type=declarative 的形象/配饰包）。覆盖 9 种 pluginType、views/actions/slots/assistantFormFields/bangs/hooks 贡献点、SystemApi、权限、主题、头像形象、Markdown 标签、MCP 工具调用组件、助手类型和移动端兼容。当用户要做 AIPP 插件、写主题或形象包、加 !bang 快捷命令、加 hook 改写请求、在会话标题栏或消息上加按钮、渲染自定义 Markdown 标签，或插件加载失败需要排查时使用。
metadata:
  author: Xieisabug
  version: "2.0.0"
  aipp-version: "1.6.6"
---

# 开发 AIPP 插件

目标：在用户本机做出能被 AIPP 直接加载的插件，构建可重复、权限最小、出错能定位。

读参考文件：用 `load_skill` 读取，`command` 填 `developing-aipp-plugins`、`source_type` 填 `agents`、`file` 填相对路径（如 `references/hooks.md`）；原生 Agent 直接读本 skill 目录下的文件。

AIPP 插件 ≠「能力包」。插件是本 skill 讲的 `plugin.json` + JS，在「设置 → 插件」管理，装在 `<AppData>/plugin/<code>/`。能力包是「应用与工具」里的 GitHub Agent 插件包（MCP 连接 + Skills），清单和运行机制完全不同，不要混用。

## 1. 先选类型

`pluginTypes` 决定插件在插件市场的分类，以及宿主把它交给哪些入口。可以声明多个；第一个被识别的类型决定主分类。未声明时默认按 `assistantType` 处理，所以一定要写。

| 想做的事 | pluginTypes | 主要入口 | 细节 |
|---|---|---|---|
| 插件中心里的设置页、会话侧栏面板 | `interfaceType` | `contributions.views` + `renderView` | references/contributions.md |
| 会话标题栏按钮、消息悬浮按钮 | `interfaceType` | `contributions.actions` + `renderAction` | references/contributions.md |
| 替换发送按钮的视觉 | `interfaceType` | `contributions.slots` + `renderSlot` | references/contributions.md |
| 后台逻辑：hook、存储、出图 | `applicationType` | `systemApi.hooks` / `storage` | references/hooks.md |
| 主题（CSS 变量 + 分窗口 CSS） | `themeType`（常加 `interfaceType`） | `systemApi.registerTheme` | references/themes.md |
| 助手形象与配饰（无需 JS） | `avatarType` + `runtime.type: "declarative"` | `contributions.avatars/accessories` | references/avatars.md |
| 消息里的 `<自定义标签>` | `markdownType` | `systemApi.registerMarkdownTag` | references/markdown-tags.md |
| `!命令` 快捷调用工具（无需 JS） | `toolType` | `contributions.bangs` | references/bangs.md |
| 新的助手类型（自定义运行逻辑） | `assistantType` | `onAssistantTypeInit/Select/Run` | references/assistant-type.md |
| 每个助手一份的配置项 | 任意 | `contributions.assistantFormFields` | references/contributions.md |
| 聊天里工具调用的自定义卡片 | `interfaceType` | `systemApi.registerMcpToolComponent` | references/system-api.md |

`messageType`、`exportType` 目前只是市场分类标签，没有对应的运行入口，不要指望它们触发任何行为。

`runtime.type` 只用两种：

- `js`（默认）：宿主把 `dist/main.js` 作为 `<script>` 注入各窗口。
- `declarative`：只含 `plugin.json` 和 JSON 资源，不执行任何代码，目前只用于形象/配饰包。

`viewer` 是 Office 预览插件专用；`wasm`、`process` 只在后端 hook 中实验，不注入窗口、移动端不支持。第三方插件不要用这三种。

## 2. 项目结构

```
<plugin-code>/
├── plugin.json        # 元数据、权限、贡献点
├── package.json       # devDependencies：typescript、@types/react
├── tsconfig.json      # module: preserve，outDir: dist/.build
├── build.mjs          # 构建脚本（复制自本 skill 的 assets/build.mjs）
├── aipp-plugin.d.ts   # 宿主 API 类型（复制自 assets/aipp-plugin.d.ts）
├── src/main.ts        # 入口，挂载插件类到 window
├── assets/            # 可选：图片等，用 systemApi.assetUrl() 引用
├── preview/           # 可选：插件市场预览图
└── dist/main.js       # 构建产物，宿主唯一加载的文件
```

开始时把本 skill 的 `assets/` 整个复制到新目录（`assets/` 下的 `plugin.json`、`package.json`、`tsconfig.json`、`build.mjs`、`aipp-plugin.d.ts`、`src/main.ts`），再改名和内容。

规则：

- 目录名 = `plugin.json` 的 `code` = `id` = 入口里 `window[...]` 的键。小写加连字符。本地扫描时以目录名为准（`code` 不一致只记警告，权限、存储都按目录名算）；从 ZIP/GitHub 安装时按 `code` 决定安装目录。
- 声明式插件只需要 `plugin.json` + `avatars/` + `accessories/`，不需要 package.json、tsconfig、dist。

## 3. 最小 plugin.json

```json
{
  "id": "my-plugin",
  "code": "my-plugin",
  "name": "我的插件",
  "version": "0.1.0",
  "description": "一句话说明插件做什么。",
  "author": "your-name",
  "minAippVersion": "1.6.6",
  "entry": "dist/main.js",
  "runtime": { "type": "js", "entry": "dist/main.js" },
  "pluginTypes": ["interfaceType"],
  "permissions": [],
  "contributions": {}
}
```

其他字段：

- `preview`：插件目录内的图片路径，最多 6 张，单张 ≤ 2 MB，png/jpg/webp/gif/svg。第一张是卡片缩略图。
- `kinds`：旧写法，会并入 `pluginTypes`（`ui` → interfaceType，`worker` → applicationType）。新插件直接写 `pluginTypes`。
- `runtime.checksum`（`sha256:<hex>`）：一旦写上，入口文件必须和它完全一致，否则拒绝加载。开发期不要写。
- `activationEvents`：留空即可。写了就只有列出的 `onHook:<hookName>` 才会触发 hook。
- `mobile`：见 references/mobile.md。

权限只声明实际调用的 API 需要的，清单见 references/permissions.md。缺权限时调用直接抛错，不会静默降级。

## 4. 构建

```bash
npm install
npm run build   # = node build.mjs
```

- `build.mjs` 先用 tsc 做类型检查，把每个文件输出到 `dist/.build`，再按 `tsconfig.json` 的 `files` 顺序拼成 `dist/main.js`，最后删掉中间目录。类型错误会让构建失败，`dist/main.js` 保持不变。
- TypeScript 6 起不再支持 `outFile` 和 `module: "none"`，不要再用旧写法。
- `tsconfig.json` 必须是严格 JSON：构建脚本用 `JSON.parse` 读取，不能有注释或尾逗号。
- `files` 第一项是 `aipp-plugin.d.ts`，然后按加载顺序列出全部源码。源码必须放在 `rootDir`（`src/`）下。
- 源码里不要写 `import` / `export`。类型从 d.ts 全局获取；需要 React 类型时写 `typeof import("react")`。
- 不要打包 React。用宿主提供的 `(window as any).React`。tsconfig 已把 `jsxFactory` 设为 `ReactRuntime.createElement`，写 JSX 时在作用域里定义 `ReactRuntime`，并把入口改成 `.tsx`。
- `--watch` 只会刷新 `dist/.build`，不会更新 `main.js`。改完代码重新跑 `npm run build`。

## 5. 入口骨架与挂载规则

```ts
(() => {
  const ReactRuntime = (window as any).React as typeof import("react");
  const h = ReactRuntime.createElement;

  class MyPlugin implements AippPlugin {
    private systemApi: SystemApi | null = null;
    async onPluginLoad(systemApi: SystemApi) { this.systemApi = systemApi; }
    renderView(viewId: string, context?: Record<string, unknown>) { return null; }
    renderAction(actionId: string, context?: Record<string, unknown>) { return null; }
    renderSlot(slotId: string, context?: Record<string, unknown>) { return null; }
  }

  (window as any)["my-plugin"] = MyPlugin;   // 键 = plugin.json 的 code
})();
```

- **全部代码包在 IIFE 里。** 所有插件脚本共享同一个全局作用域：顶层的 `const`/`let`/`class` 会和其他插件冲突；插件被重新加载（启用、重试加载）时同一脚本会再执行一次，并报 `Identifier '...' has already been declared`。
- 宿主依次查找这些键：`window[code]`、`window[PascalCase(code)]`、`window[PascalCase(code) + "Plugin"]`、按名称推出的同类键、`window.SamplePlugin`。找不到时报「入口 dist/main.js 未导出插件构造函数」。只挂 `window[code]` 最稳。
- 同一实例会在多个窗口（聊天、设置、管家等）各自创建一次。不要假设只有一个实例，也不要依赖窗口间共享内存。持久状态放 `setData` 或 `storage`。
- `renderView` / `renderAction` / `renderSlot` 对不认识的 id 返回 `null`。抛出的异常会被宿主捕获并记日志，但对应位置不会显示。
- 界面优先用 `systemApi.ui.*`（宿主 shadcn 组件），配色用 `text-foreground`、`bg-card`、`border-border` 这类 Tailwind 主题类，主题切换后才不会突兀。

## 6. 安装、重新扫描与调试

安装（任选其一）：

1. **本地开发**：把整个插件目录放到 `<AppData>/plugin/<code>/`，然后在「设置 → 插件 → 右上角安装菜单 → 重新扫描插件目录」，或直接重新打开插件页。新发现的插件在桌面端默认启用。安装菜单里的「打开插件文件夹」可以直接打开这个目录。
2. **打包安装**：「安装 → 从 GitHub / ZIP 安装…」，先读取包内插件并显示将新装或替换，确认后安装。ZIP 结构见 references/release.md。

`<AppData>` 就是 AIPP 的应用数据目录：

- Windows：`%APPDATA%\com.xieisabug.aipp`
- macOS：`~/Library/Application Support/com.xieisabug.aipp`
- Linux：`~/.local/share/com.xieisabug.aipp`

只复制运行需要的文件即可：`plugin.json`、`dist/main.js`、`assets/`、`preview/`。源码项目放在别处：在插件页卸载插件会删除整个 `<AppData>/plugin/<code>/` 目录。

改代码后的刷新：重新构建，然后在插件详情里关掉再打开启用开关，或点「重试加载」。只改 `plugin.json`（权限、贡献点、hook）时，要先重新扫描。

排查顺序：

1. 插件页「我的插件」里出问题的插件会排在最前。看详情顶部提示条：加载失败（带具体错误）、目录缺失、权限拒绝。
2. 详情「高级」页：运行时、配置项、Hook 注册与执行日志（状态、动作、耗时、错误）。hook 不生效先看这里。
3. 提示「插件入口已更改，请重新扫描插件」：`runtime.entry` 改过，重新扫描一次。
4. view 不显示：`views[].id` 与 `renderView` 判断的 id 一致吗？`location` 拼对了吗？
5. 调用报 `lacks required permission`：把错误里的权限名加进 `permissions`，再重新扫描。
6. 窗口控制台（打包版或 `tauri dev` 的 devtools）里有 `[PluginRuntime]` 前缀的错误。

## 7. 版本与兼容

- 每次发布都要提升 `plugin.json` 的 `version`。客户端是否提示「可更新」只比较这个字段。
- `minAippVersion`：插件依赖的最低 AIPP 版本。只影响 helper 下发官方目录：旧客户端会拿到它能运行的旧版。本机安装不检查它。用到新宿主能力（例如 `registerMcpToolComponent`、`conversation.message-actions`）时要提高它。
- 发布与打包细节见 references/release.md。

## 8. 移动端（Android）

移动端只运行声明了 `mobile.supported: true` + `mobile.apiVersion: 1`、并且只用白名单权限的 JS 插件。hooks、bangs、assistantType 在移动端都不可用；声明式插件不能声明任何权限。完整规则见 references/mobile.md。

## 9. 硬性规则

- 不要静默降级：配置缺失、模型不存在、权限不足都直接报错或提示用户，不要偷偷换模型或换默认值。
- 有类型化 API 时不要用 `systemApi.invoke`。它在桌面端不做任何权限检查，移动端只放行白名单命令，而且命令签名随版本变化。
- 贡献点的 id、hook 名、主题 id、Markdown 标签名、MCP 组件 id 在版本之间保持稳定。主题 id、标签名和组件 id 与其他插件重名会注册失败。
- hook 处理函数要快、要幂等，返回新对象，不要原地修改上下文。

## 10. 参考文件

`references/` 下按主题拆分，第 1 节表格里已标出各类型对应的文件。另有：system-api.md（全部 API 与按任务选 API）、permissions.md（权限清单与模板）、mobile.md、release.md（打包 ZIP 与版本）。`assets/` 是可直接复制的项目模板和 `aipp-plugin.d.ts`。

## 11. 官方插件参考

需要实际写法时按类型参考这些官方插件（插件市场可安装，安装后在 `<AppData>/plugin/<code>/` 能看到 `plugin.json` 与构建产物）：

| 类型 | 插件 |
|---|---|
| 标题栏按钮 + 对话框 + 改提示词 | `prompt-optimizer-plugin` |
| 插件中心面板 + 跑模型 | `benchmark-plugin` |
| 数据统计面板（data.read.*） | `usage-dashboard-plugin` |
| hook（chat.beforeModelRequest）+ 助手配置项 | `hidden-first-turn-context-plugin` |
| 消息悬浮按钮 + afterResponseCompleted + 出图 | `comfyui-image-plugin` |
| Markdown 标签 | `think-markdown-plugin` |
| bang | `directory-bang-plugin`、`run-script-bang-plugin` |
| 主题 | `guofeng-zhusha-theme-plugin` |
| 声明式形象 | `cat-avatar-plugin` |
