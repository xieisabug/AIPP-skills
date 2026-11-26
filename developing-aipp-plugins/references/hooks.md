# Hook 参考

插件可以在聊天和工具调用流程的固定节点上观察或改写数据。hook 由 Rust 侧的总线调度，JS 插件的处理函数通过事件桥在已打开的窗口里执行。

## 目录

1. 三件事缺一不可
2. kind：filter 与 event
3. 返回值
4. 超时与失败策略
5. 聊天 hook
6. 工具 hook
7. 写法要点

---

## 1. 三件事缺一不可

```jsonc
// plugin.json
"permissions": ["hook.chat.beforeModelRequest"],           // ① 精确权限，不支持通配符
"contributions": {
  "hooks": [{
    "name": "chat.beforeModelRequest",                      // ② 声明，名字与权限一致
    "kind": "filter",
    "priority": 100,
    "timeoutMs": 1500,
    "failurePolicy": "log",
    "isActive": true
  }]
}
```

```ts
// ③ 运行时注册处理函数
systemApi.hooks.register("chat.beforeModelRequest", async (ctx) => { ... });
```

- 只注册不声明：宿主根本不会调用。
- 只声明不注册：每次都等到超时，按失败处理。
- 缺权限：后端拒绝执行，并在审计日志里记失败。
- 如果 `plugin.json` 写了 `activationEvents`，还必须包含 `onHook:<hookName>`。不写这个字段时，所有声明的 hook 都会生效。
- 每次执行（成功、拦截、失败、耗时）都记在插件详情「高级」页的 Hook 日志里。hook 不生效先看那里。

## 2. kind：filter 与 event

`kind` 决定 hook 在哪类调用点被执行。写错不会报错，只是**永远不会被调用**。

| kind | 何时执行 | 返回值 |
|---|---|---|
| `filter`（别名 `guard`） | filter 调用点。按 `priority` 从小到大串行执行，宿主等待结果 | 生效：可改写上下文或拦截 |
| `event`（默认值） | event 调用点。所有处理函数并发执行 | 被忽略 |

下表里每个 hook 的类型是固定的，`kind` 必须照抄。

## 3. 返回值（只对 filter 有意义）

```ts
{ action?: "continue" | "replace" | "patch" | "block" | "approvalRequired",
  context?: any, patch?: any, message?: string | null, metadata?: any }
```

| action | 效果 |
|---|---|
| `continue`（或返回 `undefined`） | 不改动 |
| `replace` | 用 `context` 整体替换上下文；缺少 `context` 视为错误 |
| `patch` | 把 `patch`（或 `context`）按 JSON merge patch 合并：对象递归合并，值为 `null` 删除该键，数组整体替换 |
| `block` | 中止整个操作，`message` 作为错误信息显示 |
| `approvalRequired` | **没有审批界面**，效果与 `block` 相同（中止并报错）。需要用户确认时自己在 UI 里做 |

宿主只读回各 hook 列出的「可回写字段」，其他字段改了也没用。

## 4. 超时与失败策略

- `timeoutMs`：默认 3000，超时算失败。filter 在主流程上同步等待，尽量控制在几百毫秒内。
- `failurePolicy`：
  - `log`（默认）：失败时记日志，跳过这个插件继续执行。
  - `block`：失败时中止整个操作。
- `priority`：默认 100，小的先执行；同优先级按插件 code 排序。
- 处理函数在某个已打开的窗口里执行。某个窗口没注册该 hook 时会忽略这次请求；所有窗口都没响应时就会超时。

## 5. 聊天 hook

智能体助手（原生 Agent，如 Codex、Claude Code）只触发 `chat.beforeSend` 和 `chat.afterUserMessageCreated`。之后的上下文由 Agent 自己构造，下面其余的 chat.* hook 不会触发。

| hook | kind | 时机 |
|---|---|---|
| `chat.beforeSend` | filter | 用户发送后、写库前 |
| `chat.afterUserMessageCreated` | event | 用户消息已写库 |
| `chat.beforeBuildContext` | event | 裁剪/压缩上下文前（含工具续写、重新生成） |
| `chat.afterBuildContext` | event | 裁剪/压缩后 |
| `chat.beforeModelRequest` | filter | 请求模型前的最后一次改写机会 |
| `chat.onResponseStarted` | event | 新回复消息开始 |
| `chat.onResponseChunk` | event | 流式片段，采样触发（第 1 片及每 20 片） |
| `chat.beforeResponsePersist` | filter | 回复/思考内容写库前 |
| `chat.afterResponseCompleted` | event | 本轮回复完成 |
| `chat.onError` | event | 请求或流式过程出错 |

### chat.beforeSend

```ts
{ conversationId: string,          // 新会话为 ""
  assistantId: number, prompt: string,
  source: string,                  // "chat_ui" 或外部渠道来源
  relayOrigin: string | null,
  attachments: number[],           // 附件 ID
  runtimeUserPromptPrefix: string | null,
  metadata: {} }
```

- 可回写：`assistantId`、`prompt`、`runtimeUserPromptPrefix`、`attachments`。
- 对于采纳的建议和远端渠道消息，任何改动都会被拒绝并报错。

### chat.afterUserMessageCreated

```ts
{ conversationId, messageId, assistantId, prompt, metadata }
```

### chat.beforeBuildContext / chat.afterBuildContext / chat.beforeModelRequest

```ts
{ conversationId, assistantId, messageCount,
  messages: Array<{ index: number, messageType: string, content: string }>,
  metadata: {} }
```

`chat.beforeModelRequest` 可回写 `messages`：

- 每项带 `index`（或 `sourceIndex`）时，沿用原消息的附件；缺少的 `messageType`/`content` 也从原消息补。
- 新插入的项不带 `index`，必须同时给 `messageType` 和 `content`，并且没有附件。
- `messageType` 用原列表里出现的值（`system`、`user`、`assistant` 等）。
- 返回空数组等于不改动。

```ts
systemApi.hooks.register("chat.beforeModelRequest", (ctx) => {
  const messages = ctx.messages.map((m) => ({ ...m }));
  messages.splice(1, 0, { messageType: "system", content: "隐藏上下文" });
  return { action: "replace", context: { ...ctx, messages } };
});
```

参考 `hidden-first-turn-context-plugin`：用 `data.query` 判断是否首轮，用 `assistantConfig` 读开关。

### chat.onResponseStarted / chat.onResponseChunk

```ts
// onResponseStarted
{ conversationId, messageId, messageType: "response", modelName, metadata }
// onResponseChunk
{ conversationId, messageId, messageType: "response" | "reasoning", chunkType,
  chunkIndex, content /* 本片 */, totalChars, metadata: { sampled } }
```

只做观察，不要在这里做重活。

### chat.beforeResponsePersist

```ts
{ conversationId, messageId, messageType: "response" | "reasoning", content, durationMs?, metadata }
```

可回写 `content`，写库的就是新内容。

### chat.afterResponseCompleted

```ts
{ conversationId, userMessageId, assistantMessageId /* 可能为 null */,
  assistantId, modelId, modelCode, metadata }
```

用 `assistantMessageId` 精确定位本轮回复（参考 `comfyui-image-plugin` 在回复下挂图片）。

### chat.onError

```ts
{ conversationId, messageId /* 可能为 null */, phase, error, modelName, metadata }
```

## 6. 工具 hook

| hook | kind | 时机 | 可回写 |
|---|---|---|---|
| `tool.beforeCreateCall` | filter | 工具调用记录创建前 | `serverName`、`toolName`、`parameters` |
| `tool.afterCreateCall` | event | 记录已创建（pending） | — |
| `tool.beforeCall` | filter | 实际执行前 | `parameters` |
| `tool.afterCall` | filter | 执行成功后 | `result` |
| `tool.beforeResultMessage` | filter | 生成「工具结果」消息前 | `content` |
| `tool.onError` | event | 执行失败 | — |

上下文字段：

```ts
// tool.beforeCreateCall
{ conversationId, messageId, serverName, toolName, parameters, llmCallId, assistantMessageId }
// tool.afterCreateCall
{ conversationId, messageId, toolCallId, serverName, toolName, parameters, status, llmCallId, assistantMessageId }
// tool.beforeCall
{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, metadata }
// tool.afterCall
{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, result, metadata }
// tool.beforeResultMessage
{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, status, result, error, content, metadata }
// tool.onError
{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, error, metadata }
```

- `parameters`、`result` 是字符串。回写对象时宿主会序列化成 JSON 字符串。
- 下面说的「失败」指 `failurePolicy: "block"` 时处理函数出错或超时。`log` 策略下出错只会跳过这个插件。
- `tool.beforeCreateCall` 拦截（block）或失败：这次工具调用不会被创建，并返回错误。
- `tool.beforeCall` 失败或拦截，会把这次调用记为失败。
- `tool.afterCall` 返回错误或拦截，会把**已经成功的调用改记为失败**，错误信息用 hook 的。这里拦截前要确定这就是你想要的效果。

## 7. 写法要点

- 在 `onPluginLoad` 里注册。同一插件对同一 hook 再次 `register` 会覆盖旧处理函数，不会重复执行。
- 复制后再改，返回新对象：`{ ...ctx, messages: ctx.messages.map(...) }`。
- 需要读库判断条件时，用 `systemApi.data.query`，并声明对应的 `data.read.<库>`。
- 处理函数要幂等：同一个 hook 可能在工具续写、重新生成时再次触发。
- 除非这个 hook 是强制规则，否则用 `failurePolicy: "log"`，避免插件 bug 卡住聊天。
