# SystemApi 参考

`onPluginLoad(systemApi)` 收到的对象。完整类型见 `assets/aipp-plugin.d.ts`。每个窗口各有一份实例，`pluginId` 相同。

## 目录

1. 身份与资源
2. 插件自己的数据
3. 读业务数据
4. 会话与助手
5. 调用模型
6. 界面扩展：主题、Markdown、MCP 工具调用组件
7. hook
8. 图片生成
9. UI 组件与提示
10. invoke
11. 按任务选 API

---

## 1. 身份与资源（无需权限）

```ts
systemApi.pluginId      // number，plugin.db 里的 ID
systemApi.pluginCode    // string，即目录名
systemApi.assetUrl("assets/icon.svg")  // 插件目录内文件 → 窗口可加载的 URL；路径不能含 ..
systemApi.listAssistants()  // [{ id, name, assistant_type }]
systemApi.listModels()      // [{ id, name, code, llm_provider_id }]
```

## 2. 插件自己的数据

### 键值（无需权限）

```ts
getData(key, sessionId = "global"): Promise<string | null>
setData(key, value | null, sessionId = "global"): Promise<void>
getAllData(sessionId = "global"): Promise<Record<string, string | null>>
```

`sessionId` 是命名空间，按会话存状态时传会话 ID。值只能是字符串，对象先 `JSON.stringify`。

### 私有 SQLite（`plugin.storage`）

```ts
storage.query({ sql, params?, maxRows? })   // 只读
storage.execute({ sql, params? })            // 写；返回 { rowsAffected, lastInsertRowid }
storage.schema()
```

- 文件在 `<AppData>/plugin_data/<code>.db`，WAL 模式，卸载插件不会删除这个文件。
- 一次只能一条语句，SQL 里不能出现分号。
- 禁止 `ATTACH`、`DETACH`、`VACUUM INTO`、`PRAGMA writable_schema`。
- 建表放在 `onPluginLoad` 里用 `CREATE TABLE IF NOT EXISTS`。
- 多个窗口会同时执行 `onPluginLoad`，建表和迁移必须幂等。

## 3. 读业务数据（`data.read.<库>`）

```ts
data.query({ database, sql, params?, maxRows? })  // 默认最多 1000 行，上限 10000
data.schema(database)
```

| database | 文件 | 权限 |
|---|---|---|
| `conversation`（别名 `scheduled_task`） | conversation.db | `data.read.conversation` |
| `assistant` | assistant.db | `data.read.assistant` |
| `llm`（别名 `model` / `models`） | llm.db | `data.read.llm` |
| `mcp` | mcp.db | `data.read.mcp` |
| `plugin` | plugin.db | `data.read.plugin` |
| `system` | system.db | `data.read.system` |
| `artifacts`（别名 `artifact`） | artifacts.db | `data.read.artifacts` |

- 只读连接，只接受单条 `SELECT` 或 `WITH`，不能有分号。
- 表结构随版本变化。先 `data.schema()` 看实际列，再写查询；列不存在时给出明确错误，不要猜。
- 用户消息正文末尾可能带 `<aipp_turn_context>…</aipp_turn_context>` 块（时间、记忆等附加上下文）。展示或统计正文时去掉它。
- `conversation` 表里有管家、定时任务等隐藏会话。只要普通会话时加上 `conversation_kind = 'normal' AND is_hidden_from_normal_chat_list = 0`。

## 4. 会话与助手

```ts
conversations.getWithMessages(conversationId)      // conversation.read
assistants.getDetail(assistantId)                  // assistant.read
assistants.updatePrompt({ assistantId, prompt, expectedPromptId?, expectedOldPrompt? })  // assistant.prompt.write
assistantConfig.get / getAll / set(assistantId, key, value)   // assistant.config
actions.createConversation({ assistantId, conversationName? })  // conversation.write
actions.appendMessage({ conversationId, messageType, content, metadata? })
actions.updateMessageMetadata({ messageId, metadata? })
```

- `updatePrompt` 传 `expectedPromptId` 或 `expectedOldPrompt` 做乐观锁：提示词在你读取后被改过就报错，不会覆盖别人的修改。改提示词前先让用户确认差异（参考 `prompt-optimizer-plugin`）。
- `assistantConfig` 存的是 `contributions.assistantFormFields` 的值，全部是字符串（复选框为 `"true"`/`"false"`），读取时自行转换。
- `createConversation` 新建普通会话，名称默认「插件会话」，来源记为 plugin。
- `appendMessage` 的 `messageType` 只接受 `user`、`assistant`、`response`、`system`、`tool_result`、`error`。助手回复用 `response`。
- `metadata` 会序列化为 JSON 存进 `metadata_json`。用自己的命名空间键，避免和宿主字段冲突：`{ "my-plugin": {...} }`。

## 5. 调用模型（无需权限，不写会话）

```ts
runAssistantText({ assistantId, prompt, systemPrompt?, context? })  // 用该助手的模型与参数
runModelText({ modelId, prompt, systemPrompt?, context? })          // modelId = `${code}%%${llm_provider_id}`
// → { content, model, usage? }
```

单轮调用，不产生聊天记录，适合审阅、改写、打分。助手或模型不存在时直接抛错，不要换一个模型重试。

## 6. 界面扩展

### 主题

```ts
registerTheme(def) / unregisterTheme(id) / listThemes() / applyTheme(id) / getDisplayConfig()
```

无需权限，见 themes.md。

### Markdown 标签（`markdown.register`）

```ts
registerMarkdownTag({ tagName, attributes?, render }) / unregisterMarkdownTag(tagName) / listMarkdownTags()
```

见 markdown-tags.md。

### MCP 工具调用组件（`mcp.tool-component.register`）

替换聊天里某些工具调用的展示卡片。

```ts
systemApi.registerMcpToolComponent({
  id: "my-plugin.weather-card",   // 规范化为小写，不能与其他插件重名
  label: "天气卡片",
  match: [{ serverName: "weather", toolName: "get_forecast" }],  // 不写 = 匹配全部；字段留空 = 不限
  priority: 200,                  // 自动匹配时大者优先，默认 0
  shouldRender: (p) => p.status === "success",   // 可选
  render: (p) => {
    const call = p.currentToolCall;  // 稳定入口：call_id、status、parameters、result、error…
    return ReactRuntime.createElement("pre", null, call?.result ?? "");
  },
});
```

- 用户在「设置 → 显示 → MCP工具调用组件」里选「自动匹配 / 默认组件 / 指定组件」。
- 选指定组件时，仍要求该组件的 `match` 能匹配当前调用。
- 没有匹配的组件时，宿主用默认卡片。
- `parameters`、`result` 都是字符串，要自己 `JSON.parse`，并处理解析失败。
- MCP 工具调用组件没有 `plugin.json` 贡献点，只能在运行时调用 `registerMcpToolComponent` 注册。

## 7. hook

```ts
hooks.register(hookName, handler)   // 需要 hook.<hookName> 权限
hooks.unregister(hookName)
```

处理函数只是一半，还必须在 `plugin.json` 的 `contributions.hooks` 里声明同名 hook，宿主才会调用。见 hooks.md。

## 8. 图片生成

```ts
imageGeneration.executeTask({ create, poll, conversationId, messageId })
// network.image-generation + conversation.write
imageGeneration.testConnection({ provider, baseUrl, apiKey? })
imageGeneration.generateAndAttach({ provider: "comfyui", baseUrl, workflow, prompt, promptNodeId?, promptInputName?, conversationId, messageId })
// network.comfyui + conversation.write
comfyui.testConnection / comfyui.generateAndAttach   // 旧接口，保留兼容
```

- `executeTask` 由插件描述两个请求：创建任务的请求，以及轮询请求（含 JSON Pointer 提取规则 `taskIdPath`、`statusPath`、`resultPath`、`resultUrlsPath`）。
- HTTP 请求、轮询、下载图片、把图片作为附件挂到 `messageId` 都由 Rust 执行。
- 地址必须是 http/https，且不能带账号密码。
- 参考 `comfyui-image-plugin`。

## 9. UI 组件与提示

```ts
systemApi.ui.{ Alert, AlertTitle, AlertDescription, Badge, Button, IconButton,
  Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  Input, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectLabel, SelectSeparator,
  Separator, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption }
systemApi.toast.{ success, error, info, warning }(message)
```

用这些组件而不是手写 `<button>`、`<input>`：它们跟随主题变量、暗色模式和主题插件的 `windowCss`。

## 10. invoke

```ts
systemApi.invoke<T>(command, args?)
```

- 直接调用 Tauri 命令。
- 桌面端不做任何插件权限检查。
- 移动端只放行白名单命令（见 mobile.md），并自动附带 `pluginId`。
- 命令名和参数随版本变化，没有兼容承诺。
- 只在确实没有类型化 API 时使用，并在插件说明里写明依赖的命令。

## 11. 按任务选 API

| 任务 | 用 |
|---|---|
| 读当前会话的消息 | `conversations.getWithMessages` |
| 跨会话统计 | `data.query({ database: "conversation", sql })` |
| 读/改助手提示词 | `assistants.getDetail` / `assistants.updatePrompt` |
| 每个助手一份的开关和文本 | `contributions.assistantFormFields` + `assistantConfig` |
| 插件的小状态 | `getData` / `setData` |
| 插件的结构化数据 | `storage.execute` / `storage.query` |
| 一次性调用模型 | `runAssistantText` / `runModelText` |
| 往会话里写消息 | `actions.appendMessage` |
| 在请求模型前改上下文 | hook `chat.beforeModelRequest` |
| 改写工具结果 | hook `tool.afterCall` |
| 回复完成后做事 | hook `chat.afterResponseCompleted`（event） |
| 换皮肤 | `registerTheme` |
| 渲染 `<custom>` 标签 | `registerMarkdownTag` |
| 自定义工具调用卡片 | `registerMcpToolComponent` |
