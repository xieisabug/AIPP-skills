# Permissions Reference

`plugin.json → permissions` is checked at runtime by `assert_plugin_permission` (Rust) and the JS-side `assertPluginPermission` mirror. Missing a required permission throws — there is no silent fallback.

Strings are normalized to lowercase + deduped. Declare them in original case for readability; they will still match.

## Catalog (verified from `src-tauri/src/api/plugin_api.rs` and `src/services/PluginRuntime.ts`)

### Registration permissions

| Permission | Grants |
|---|---|
| `bang.register` | Declare `contributions.bangs[]` and have them registered with the bang runtime |
| `markdown.register` | Call `systemApi.registerMarkdownTag` |

### Hook permissions (one per hook name)

| Permission | Hook |
|---|---|
| `hook.chat.beforeSend` | `chat.beforeSend` (filter) |
| `hook.chat.afterUserMessageCreated` | event |
| `hook.chat.beforeBuildContext` | event |
| `hook.chat.afterBuildContext` | event |
| `hook.chat.beforeModelRequest` | filter ⭐ |
| `hook.chat.afterResponseCompleted` | event |
| `hook.tool.beforeCreateCall` | filter |
| `hook.tool.afterCreateCall` | event |
| `hook.tool.beforeCall` | filter |
| `hook.tool.afterCall` | filter |
| `hook.tool.beforeResultMessage` | filter |
| `hook.tool.onError` | event |

Pattern: `hook.` + the exact hook name passed to `systemApi.hooks.register`.

### Data read permissions (one per business DB)

Used for `systemApi.data.query / data.schema`:

| Permission | DB |
|---|---|
| `data.read.conversation` | `conversation.db` |
| `data.read.assistant` | `assistant.db` |
| `data.read.llm` | `llm.db` |
| `data.read.mcp` | `mcp.db` |
| `data.read.plugin` | `plugin.db` |
| `data.read.system` | `system.db` |
| `data.read.artifacts` | `artifacts.db` |

### Plugin storage permission

| Permission | Grants |
|---|---|
| `plugin.storage` | `systemApi.storage.{query,execute,schema}` (private SQLite for the plugin) |

### Typed conversation/assistant APIs

| Permission | Grants |
|---|---|
| `conversation.read` | `systemApi.conversations.getWithMessages` |
| `conversation.write` | `systemApi.actions.{createConversation, appendMessage, updateMessageMetadata}` |
| `assistant.read` | `systemApi.assistants.getDetail` |
| `assistant.prompt.write` | `systemApi.assistants.updatePrompt` |
| `assistant.config` | `systemApi.assistantConfig.{get,getAll,set}` and `contributions.assistantFormFields[]` |

### Always-available (no permission)

- `getData / setData / getAllData` (per-plugin KV)
- `listAssistants / listModels`
- `runAssistantText / runModelText`
- `getDisplayConfig`
- `applyTheme`
- `registerTheme / unregisterTheme / listThemes`
- `systemApi.ui.*`
- `systemApi.toast.*`
- `systemApi.invoke` (warning: skips per-feature permission checks; use sparingly)

---

## Declaration template by plugin kind

### Hook plugin (e.g. hidden-first-turn)
```json
"permissions": [
  "assistant.config",
  "data.read.conversation",
  "hook.chat.beforeModelRequest"
]
```

### Bang plugin
```json
"permissions": ["bang.register"]
```

### Markdown plugin
```json
"permissions": ["markdown.register"]
```

### Title-bar action plugin (e.g. prompt optimizer)
```json
"permissions": [
  "assistant.read",
  "conversation.read",
  "assistant.prompt.write",
  "assistant.config"
]
```

### Dashboard / stats panel
```json
"permissions": [
  "data.read.conversation",
  "data.read.assistant",
  "data.read.llm",
  "plugin.storage"
]
```

### Theme plugin
```json
"permissions": []
```
(Theme registration is permission-free.)

---

## Pitfalls

- **Permission name typos fail silently at install time** but throw at first use. Test the actual code path, not just `enable_plugin`.
- **Lowercasing**: `Hook.Chat.BeforeModelRequest` works, but pick one casing convention to stay sane.
- **Wildcards are not supported.** You must list each permission explicitly; e.g. `data.read.*` is **not** valid — list every DB you read.
- **`invoke` bypasses these checks.** That is *not* a license to use `invoke`; the typed APIs exist precisely to keep permissions auditable. Reach for `invoke` only when there is no typed equivalent.
