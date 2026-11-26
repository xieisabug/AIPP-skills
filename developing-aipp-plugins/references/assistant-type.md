# 助手类型插件参考（assistantType）

助手类型插件在助手编辑页的「类型」下拉里增加一个新类型。用户用这个类型的助手发消息时，宿主不走普通的模型请求，而是调用插件的 `onAssistantTypeRun`，由插件决定怎么回答。

- 只在桌面端可用，移动端一律不执行。
- `pluginTypes` 写 `assistantType`。注册类型本身不需要权限。
- 只是想给普通助手加配置项或改请求时，用 `assistantFormFields` + hook（见 contributions.md、hooks.md），不要做新助手类型。

## 生命周期

```ts
(() => {
  class HelloAssistant implements AippAssistantTypePlugin {
    onAssistantTypeInit(api: AippAssistantTypeApi) {
      api.typeRegist(1, 9901, "Hello 助手", this);
      api.addField({
        fieldName: "tone", label: "语气", type: "select",
        fieldConfig: { options: [{ value: "concise", label: "简洁" }, { value: "verbose", label: "详细" }], tips: "回复风格" },
      });
    }
    onAssistantTypeSelect(api: AippAssistantTypeApi) {
      api.hideField("top_p");
    }
    async onAssistantTypeRun(run: AippAssistantRunApi) {
      const tone = await run.getField(run.getAssistantId(), "tone").catch(() => "concise");
      return run.askAssistant({
        question: `[${tone}] ${run.getUserInput()}`,
        assistantId: run.getAssistantId(),
        conversationId: run.getConversationId(),
      });
    }
  }
  (window as any)["hello-assistant-plugin"] = HelloAssistant;
})();
```

| 方法 | 何时调用 |
|---|---|
| `onAssistantTypeInit(api)` | 插件列表加载后、打开助手配置时（可能多次） |
| `onAssistantTypeSelect(api)` | 用户在编辑页选中这个类型，或打开这个类型的助手 |
| `onAssistantTypeRun(run)` | 用这个类型的助手发送消息 |

`onAssistantTypeInit` 可能被调用多次。重复调用 `typeRegist` 会被去重，但 `addField` 每次都会追加字段。要么只在第一次调用时注册字段，要么用一个标记避免重复添加。

## AippAssistantTypeApi（实际可用的部分）

| 方法 | 说明 |
|---|---|
| `typeRegist(_, code, label, plugin)` | 第一个参数被忽略。`code` 是写进 `assistant.assistant_type` 的数字；内置类型占用 0（普通对话）和 4（智能体）。选一个 ≥ 9000 的数字，并在插件说明里写明。没有中央登记，撞号时下拉框只保留先注册的那个 |
| `addField({ fieldName, label, type, fieldConfig })` | 增加表单字段。`type`：`input`、`textarea`、`password`、`select`、`checkbox`、`switch`、`radio`、`static`、`button`、`custom`、`model-select`、`mcp-select`；`fieldConfig`：`options`、`tips`、`required`、`hidden`、`disabled`、`position`、`onClick` |
| `changeFieldLabel(fieldName, label)` | 改已有字段的标签 |
| `addFieldTips(fieldName, tips)` | 给字段加提示 |
| `hideField(fieldName)` | 隐藏字段（例如 `top_p`、`stream`）。没有对应的 show 方法 |

保留但**当前不生效**：`forceFieldValue`、`subTaskRegist`、`markdownRemarkRegist`、`runLogic`。不要依赖它们。

## AippAssistantRunApi

| 方法 | 说明 |
|---|---|
| `getUserInput()` | 用户这次输入的文本 |
| `getAssistantId()` / `getConversationId()` / `getModelId()` | 都返回**字符串**；新会话时 `getConversationId()` 为 `""` |
| `getField(assistantId, fieldName)` | 读助手的字段值（`prompt` 或模型配置项），读不到时抛错 |
| `askAssistant({ question, assistantId, conversationId?, overrideSystemPrompt?, overrideModelId?, overrideModelConfig?, overrideMcpConfig?, onStreamMessageListener?, ... })` | 走普通聊天流程，回复写进当前会话（MCP、hook 都照常） |
| `askAssistantForText({ question, assistantId, systemPrompt?, maxWaitMs?, ... })` | 在独立会话里问一次并等待文本结果，默认最多等 120 秒 |
| `createConversation(systemPrompt, userPrompt)` | 当前没有会话时新建并切换过去；已有会话时抛错 |
| `createDetachedConversation({ assistantId, systemPrompt?, userPrompt?, conversationName? })` | 新建一个不切换的会话 |
| `createMessage(markdown, conversationId)` / `updateAssistantMessage(messageId, markdown)` | 写库 |
| `appendAiResponse(messageId, text)` / `setAiResponse(messageId, text)` | **只改界面显示，不写库**；需要持久化时配合 `updateAssistantMessage` |
| `getConversationWithMessages(id)`、`getMcpToolCalls(conversationId?)`、`getMcpToolCall(callId)`、`getMcpProvider(id)`、`buildMcpPrompt(ids)` | 读取辅助 |
| `runSubTask`、`runSubTaskWithMcpLoop` | 已移除，调用即抛错 |

## 要点

- `onAssistantTypeRun` 返回 `askAssistant` 等调用的 Promise，并把错误抛出来，不要吞掉。否则界面不知道何时结束。
- 用户用 `@助手` 临时指定这个类型的助手时，宿主会包一层 run API，`getAssistantId()`、`getUserInput()` 已经是被 @ 的助手和去掉 @ 后的文本。
- 插件提供的字段值随助手的模型配置一起保存，在 `onAssistantTypeRun` 里用 `getField` 读。
