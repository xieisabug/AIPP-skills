# SystemApi Reference

The single argument to `onPluginLoad(systemApi)`. Full TypeScript types in `docs/plugin-template/shared/aipp-plugin-sdk.d.ts` (interface `SystemApi`). This page is a usage map.

> Rule: if there is a typed method here, **use it**. Fall back to `systemApi.invoke(command, args)` only when no typed surface exists. Typed surfaces enforce permissions and stay stable across versions; raw `invoke` does not.

## Identity

```ts
systemApi.pluginId: number
systemApi.pluginCode: string
```
Use these to namespace cache keys, log lines, etc.

## Listing host objects

```ts
listAssistants(): Promise<{ id, name, assistant_type }[]>
listModels(): Promise<{ id, name, code, llm_provider_id }[]>
```

## Per-plugin KV (`plugin_data` table)

```ts
getData(key, sessionId?): Promise<string | null>
setData(key, value | null, sessionId?): Promise<void>
getAllData(sessionId?): Promise<Record<string, string | null>>
```

`sessionId` namespaces the value (e.g. per-conversation state). Permission: none required (private to the plugin).

## Per-plugin SQLite (`plugin.storage`)

```ts
storage.query(req:  { sql, params?, maxRows? }): Promise<SqlQueryResult>
storage.execute(req:{ sql, params? }):           Promise<SqlExecuteResult>
storage.schema():                                Promise<DatabaseSchema>
```
Runs against the plugin's own dedicated SQLite file. Use for richer than KV needs (history, large blobs).
Permission: `plugin.storage`.

## Read business databases (`systemApi.data`)

```ts
data.query({ database, sql, params?, maxRows? }): Promise<SqlQueryResult>
data.schema(database): Promise<DatabaseSchema>
```

`database` accepts (verified in `plugin_api.rs::normalize_plugin_database_name`):

| Name | DB file | Permission |
|---|---|---|
| `conversation` | `conversation.db` | `data.read.conversation` |
| `assistant` | `assistant.db` | `data.read.assistant` |
| `llm` / `model` / `models` | `llm.db` | `data.read.llm` |
| `mcp` | `mcp.db` | `data.read.mcp` |
| `plugin` | `plugin.db` | `data.read.plugin` |
| `system` | `system.db` | `data.read.system` |
| `artifacts` / `artifact` | `artifacts.db` | `data.read.artifacts` |

Read-only; mutating SQL throws.

## Conversations (typed)

```ts
conversations.getWithMessages(conversationId): Promise<ConversationWithMessages>
```
Permission: `conversation.read`. Prefer over a raw `data.query` for the simple read path.

## Assistants (typed)

```ts
assistants.getDetail(assistantId): Promise<AssistantDetail>
assistants.updatePrompt({ assistantId, prompt,
                          expectedPromptId?,         // optimistic lock
                          expectedOldPrompt? }):      // optimistic lock
                                              Promise<AssistantPrompt>
```
Permissions: `assistant.read` (read), `assistant.prompt.write` (write).

`expectedPromptId` / `expectedOldPrompt` enforce optimistic locking — pass them when displaying a "save" button so concurrent edits surface as errors instead of silently overwriting.

## Per-assistant config (form-field backing store)

```ts
assistantConfig.get   (assistantId, key)         : Promise<string | null>
assistantConfig.getAll(assistantId)              : Promise<Record<string, string | null>>
assistantConfig.set   (assistantId, key, value | null): Promise<void>
```
Permission: `assistant.config`. Always normalize types when reading (the store is `string | null`).

## Conversation actions (mutation)

```ts
actions.createConversation({ assistantId, conversationName? }): Promise<number>
actions.appendMessage     ({ conversationId, messageType, content, metadata? }):
                                                                Promise<Message>
actions.updateMessageMetadata({ messageId, metadata? }):        Promise<Message>
```
Permission: `conversation.write`. `messageType` accepts `"user" | "assistant" | "system" | "tool_result"` (etc.) — match what the chat builder consumes.

## Run AI (no chat history side effects)

```ts
runAssistantText({ assistantId, prompt, systemPrompt?, context? }):
                                              Promise<{ content, model, usage? }>
runModelText   ({ modelId, prompt, systemPrompt?, context? }):
                                              Promise<{ content, model, usage? }>
```
Both run a single-turn completion **without** persisting to any conversation. Use these for prompt-optimizer / benchmark / "review and suggest" flows. They respect the assistant / model config (temperature, etc.).

> No-fallback rule: if the chosen `assistantId` / `modelId` doesn't exist, this throws. Do not catch and silently retry with a different model.

## Hooks

```ts
hooks.register(hookName, handler): void
hooks.unregister(hookName): void
```
Permission: `hook.<hookName>` per hook. See [hooks.md](./hooks.md).

## Themes

```ts
registerTheme(theme):          void
unregisterTheme(themeId):      void
listThemes():                  Promise<ThemeDefinition[]>
applyTheme(themeId):           Promise<void>
getDisplayConfig():            Promise<DisplayConfig>
```
See [themes.md](./themes.md).

## Markdown tags

```ts
registerMarkdownTag(reg):     void
unregisterMarkdownTag(tag):   void
listMarkdownTags():           Promise<MarkdownTagRegistration[]>
```
Permission: `markdown.register`. See [markdown-tags.md](./markdown-tags.md).

## UI kit (host shadcn components)

```ts
systemApi.ui.{
  Alert, AlertTitle, AlertDescription,
  Badge,
  Button, IconButton,
  Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem
}
```
All optional (`?:`) — check before use. Component prop types match the host's shadcn variants (e.g. `Button.variant: "default"|"destructive"|"outline"|"secondary"|"ghost"|"link"`).

Why prefer over raw HTML: the components inherit theme variables, dark mode, focus rings, and any `windowCss` overrides shipped by theme plugins. Hand-rolled `<button>` / `<input>` will look out-of-place under non-default themes.

## Toasts

```ts
systemApi.toast?.{success, error, info, warning}(message)
```
Optional — guard with `?.`.

## Escape hatch

```ts
invoke<T>(command, args?): Promise<T>
```
Calls a Tauri command directly. Prefer typed surfaces above; only use for commands not yet wrapped (and consider proposing a typed addition).

---

## Cheat sheet: which API for which task

| Task | Use |
|---|---|
| Read messages of current conversation | `conversations.getWithMessages` |
| Read assistant prompt | `assistants.getDetail` |
| Edit assistant prompt safely | `assistants.updatePrompt` (with `expectedOldPrompt`) |
| Read assistant form config (your fields) | `assistantConfig.getAll(assistantId)` |
| Persist plugin's own structured data | `storage.execute/query` |
| Persist plugin's small key/value | `getData/setData` |
| One-off LLM call (no chat record) | `runAssistantText` / `runModelText` |
| Aggregated stats across all conversations | `data.query("conversation", "SELECT ...")` (declare `data.read.conversation`) |
| Mutate / append a chat message | `actions.appendMessage` |
| Inject UI button on conversation header | `contributions.actions` + `renderAction` + `ui.IconButton` |
| Custom panel in Plugin Center | `contributions.views` + `renderView` |
| Modify model request | `hooks.register("chat.beforeModelRequest", ...)` |
| Filter / rewrite tool result | `hooks.register("tool.afterCall", ...)` |
| Add `!cmd` shortcut | `contributions.bangs` (declarative) |
| Skin the app | `registerTheme` + `windowCss` per window |
| Render `<custom>` tags in markdown | `registerMarkdownTag` |
