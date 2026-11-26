# 权限参考

`plugin.json` 的 `permissions` 在两处检查：前端 SDK 调用前一次，Rust 命令执行时再一次。缺权限直接抛错 `plugin '<code>' lacks required permission '<name>'`，不会静默跳过。权限名统一转为小写比较，写法大小写不影响。

## 通配符

- `"*"`：全部权限。
- `"<前缀>.*"`：该前缀下的全部权限，例如 `data.read.*`。

例外：**hook 权限必须逐个精确声明**（`hook.chat.beforeModelRequest`），`hook.*` 和 `*` 都不算。缺少精确权限时，`systemApi.hooks.register` 会抛错，插件显示为加载失败；从 GitHub / ZIP 安装时也会直接报错。

不要用 `*` 偷懒：插件详情页会把权限翻译成白话展示给用户，过宽的权限会让用户不敢装。

## 清单

| 权限 | 允许 |
|---|---|
| `plugin.storage` | `storage.query/execute/schema`（插件私有 SQLite） |
| `data.read.conversation` | `data.query/schema` 读 conversation.db |
| `data.read.assistant` | 读 assistant.db |
| `data.read.llm` | 读 llm.db |
| `data.read.mcp` | 读 mcp.db |
| `data.read.plugin` | 读 plugin.db |
| `data.read.system` | 读 system.db |
| `data.read.artifacts` | 读 artifacts.db |
| `conversation.read` | `conversations.getWithMessages` |
| `conversation.write` | `actions.createConversation/appendMessage/updateMessageMetadata`；出图后写附件 |
| `assistant.read` | `assistants.getDetail` |
| `assistant.prompt.write` | `assistants.updatePrompt` |
| `assistant.config` | `assistantConfig.get/getAll/set` |
| `markdown.register` | `registerMarkdownTag` |
| `mcp.tool-component.register` | `registerMcpToolComponent` |
| `bang.register` | 让 `contributions.bangs` 生效（缺少时整组 bang 被跳过，只在日志里警告） |
| `network.comfyui` | `comfyui.*`、`imageGeneration` 的 ComfyUI 分支 |
| `network.image-generation` | `imageGeneration.executeTask` 与非 ComfyUI 的 `testConnection` |
| `hook.<hookName>` | 注册并接收该 hook，见 hooks.md |

无需权限：

- `getData`、`setData`、`getAllData`
- `listAssistants`、`listModels`、`assetUrl`
- `runAssistantText`、`runModelText`
- 主题相关：`registerTheme`、`unregisterTheme`、`listThemes`、`applyTheme`、`getDisplayConfig`
- `ui`、`toast`
- `invoke`（它不检查权限，见 system-api.md）

`assistantFormFields` 的声明本身不需要权限。读写这些值要 `assistant.config`。

## 按插件类型的声明模板

```jsonc
// hook 插件（参考 hidden-first-turn-context-plugin）
["assistant.config", "data.read.conversation", "hook.chat.beforeModelRequest"]

// 标题栏按钮改提示词（参考 prompt-optimizer-plugin）
["assistant.config", "conversation.read", "assistant.read", "assistant.prompt.write"]

// 统计面板
["data.read.conversation", "data.read.assistant", "data.read.llm", "plugin.storage"]

// 回复完成后出图（参考 comfyui-image-plugin）
["hook.chat.afterResponseCompleted", "conversation.read", "conversation.write", "plugin.storage", "network.image-generation"]

// Markdown 标签
["markdown.register"]

// bang
["bang.register"]

// 主题
[]

// 声明式形象包：必须为空或省略
```

## 常见问题

- 权限名拼错，安装时不会报错，第一次调用才抛错。每个用到权限的代码路径都要实际跑一遍。
- 改了 `permissions` 后要重新扫描插件目录（或重新启用插件），宿主才会读到新清单。
- 移动端只认白名单权限，见 mobile.md。
