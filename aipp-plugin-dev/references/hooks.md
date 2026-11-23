# Hooks Reference

Plugins extend AIPP's chat / tool pipeline by registering JS handlers for named hooks. The bridge is implemented in `PluginHookBus` (Rust) ↔ `PluginRuntime.startHookBridge` + `submit_js_plugin_hook_result` (TS).

## Lifecycle

1. Declare in `plugin.json`:
   ```json
   "permissions": ["hook.<hookName>"],
   "contributions": {
     "hooks": [{ "name": "<hookName>", "kind": "filter", "priority": 100,
                 "timeoutMs": 1500, "failurePolicy": "log", "isActive": true }]
   }
   ```
2. Register at runtime:
   ```ts
   systemApi.hooks.unregister("<hookName>"); // safe re-register
   systemApi.hooks.register("<hookName>", async (ctx) => { ... });
   ```
3. Return shape (`AippSystemApiHookResult`):
   ```ts
   { action?: "continue"|"replace"|"patch"|"block"|"approvalRequired",
     context?: any,    // for "replace": full new context replacing the original
     patch?: any,      // for "patch": shallow merge / partial update
     message?: string|null,
     metadata?: any }
   ```
   Returning `void` ⇢ implicit `{ action: "continue" }`.

`kind`:
- `"filter"` (a.k.a. guard filter) — host **awaits** the result and uses it. `block` short-circuits the chain. Used by all `chat.beforeXxx` and `tool.beforeXxx` hooks below.
- `"event"` — fire-and-forget. Return value is ignored (used for `chat.afterXxx`, `tool.afterCall`, `tool.onError`).

`failurePolicy`: `"log"` (default — error is logged, host continues) or `"block"` (error aborts the surrounding op).

`timeoutMs`: hard cap; on timeout the hook is treated as failed under `failurePolicy`.

`priority`: lower runs first when multiple plugins register the same hook.

> Permission name == `hook.` + the exact hook name. Permission strings are normalized to lowercase, but **register the hook with the original case** to match what the host emits.

---

## Chat hooks

Source of truth: `src-tauri/src/api/ai_api.rs`.

### `chat.beforeSend` — filter

Fires once per user submission, **before** any DB writes / template parsing.

Context:
```ts
{
  conversationId: string,           // empty for "new" conversation
  assistantId: number,
  prompt: string,                   // user prompt (already cleaned of @assistant)
  source: "chat_ui" | "feishu" | string,
  relayOrigin: string | null,
  attachments: number[],            // attachment IDs
  runtimeUserPromptPrefix: string | null,
  metadata: object
}
```

Mutable fields the host reads back from `result.context`: `assistantId` (number), `prompt` (string), `runtimeUserPromptPrefix` (string), `attachments` (number[]).

Use cases: enforce assistant routing, prepend hidden runtime instructions, reject empty prompts (`action: "block"`), normalize attachments.

### `chat.afterUserMessageCreated` — event

After the user message has been persisted.

```ts
{ conversationId, messageId, assistantId, prompt, metadata }
```

### `chat.beforeBuildContext` — event

Right before `context_manager::fit_to_budget_with_compaction` runs. Read-only snapshot of message list.

```ts
{ conversationId, assistantId, messageCount, messages: HookMessage[], metadata }
```

`HookMessage`:
```ts
{ index: number, sourceIndex: number, messageType: string, content: string }
```

### `chat.afterBuildContext` — event

After budget fitting / compaction; same shape as above but reflects the fitted list.

### `chat.beforeModelRequest` — filter ⭐ most powerful

The last mutable point before the model is called. This is where you inject hidden context, drop messages, etc.

```ts
{ conversationId, assistantId, messageCount, messages: HookMessage[], metadata }
```

To rewrite the message list, return:
```ts
{ action: "replace",
  context: { ...ctx, messages: newMessages, metadata: { ...ctx.metadata, myFlag: true } } }
```

The host re-reads `result.context.messages` and rebuilds `(messageType, content, attachments)` triples. `messageType` accepted: `"system" | "user" | "assistant"` (matches what the chat builder consumes). Each entry may carry the original `sourceIndex` to preserve attachments; new entries created by the plugin have no attachments.

Reference plugin: `plugin/hidden-first-turn-context-plugin/src/main.ts`.

### `chat.afterResponseCompleted` — event

After the (non-tool) model response stream finishes.

```ts
{ conversationId, userMessageId, assistantId, modelId, modelCode, metadata }
```

---

## Tool hooks

Source of truth: `src-tauri/src/mcp/execution_api.rs`.

### `tool.beforeCreateCall` — filter

Before an MCP tool call row is created. Use for policy checks.

### `tool.afterCreateCall` — event

After the row is created (you can correlate with `callId`).

### `tool.beforeCall` — filter

Right before the tool is actually invoked. May modify `parameters`.

### `tool.afterCall` — filter

After successful execution. Plugin may **rewrite the result string** via:
```ts
return { action: "replace",
         context: { ...ctx, result: "<modified text>" } };
```
If the hook **errors**, the call is force-failed and the persisted error is the hook's error message.

Context fields include: `conversationId, messageId, callId, serverId, serverName, toolName, parameters, result, metadata`.

### `tool.beforeResultMessage` — filter

Before the synthetic `tool_result` chat message is materialized. Plugin can rewrite the displayed `content`:
```ts
return { action: "replace", context: { ...ctx, content: "..." } };
```

Context: `{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, status, result, error, content, metadata }`.

### `tool.onError` — event

After a tool call fails. Read-only.

```ts
{ conversationId, messageId, callId, serverId, serverName, toolName, parameters, error, metadata }
```

---

## Patterns

- **Always `unregister` before `register`.** Hot-reload causes double registration otherwise.
- **Clone before mutating** (see `cloneMessages` in hidden-first-turn plugin). Never mutate `ctx` in place; the bridge serializes JSON, so in-place mutations are silently dropped if you also return `void`.
- **Keep handlers fast.** They run on the chat critical path. Aim well under your declared `timeoutMs`. Use `failurePolicy: "log"` unless the operation is truly mandatory.
- **Use `systemApi.data.query`** to read DB state inside a hook (e.g. count messages for "first turn" detection) — declare the matching `data.read.<db>` permission.
- **Don't block the main pipeline for UI confirmation.** Use `action: "approvalRequired"` plus `systemApi.toast` / a separate panel if you need user input.
