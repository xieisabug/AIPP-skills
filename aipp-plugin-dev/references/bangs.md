# Bang (`!command`) Reference

`pluginTypes`: `toolType` (usually `+ applicationType`). Permission: `bang.register`.

Bangs are **declarative**: no JS code is required. The plugin class can be an empty stub. Definitions live entirely in `plugin.json` under `contributions.bangs[]`.

Source of truth: `src-tauri/src/api/plugin_api.rs` (`PluginBangContribution`, `PluginBangExecutor`, `PluginBangArgumentSpec`).

## Bang shape

```jsonc
{
  "name": "directory",          // user types !directory(...)
  "aliases": ["dir"],           // !dir(...) also works
  "complete": "directory(|)",   // autocomplete template; | = caret
  "description": "...",         // shown in bang picker
  "bangType": null,             // optional grouping label
  "executor": { ... }            // see below
}
```

## Executor types

Discriminated by `executor.type`:

### 1. `builtinTool` — call a built-in MCP tool (preferred)

```jsonc
"executor": {
  "type": "builtinTool",
  "command": "aipp:operation",   // optional; built-in MCP suite
  "toolName": "list_directory",
  "arguments": { "<param>": <ArgSpec>, ... }
}
```

Built-in suites and tool catalog (from `src-tauri/src/mcp/builtin_mcp/templates.rs`):

| Suite (`command`) | Tools |
|---|---|
| `aipp:agent` | `load_skill`, `todo_write`, `load_mcp_server`, `load_mcp_tool`, `spawn_task_conversation`*, `task_conversation_operation`*, `schedule_task`* |
| `aipp:ui_interaction` | `ask_user_question`, `preview_file`, `preview_code` |
| `aipp:search` | `search_web`, `fetch_url` |
| `aipp:operation` | `read_file`, `write_file`, `edit_file`, `list_directory`, `execute_bash`, `get_bash_output` |
| `aipp:artifact` | `get_artifact_workspace`, `show_artifact`, `capture_artifact_screenshot` |
| `aipp:superadmin` | `superadmin_catalog`, `superadmin_inspect`, `superadmin_execute`, `superadmin_batch`, `superadmin_undo`, `superadmin_audit_query` (Butler-only) |

*starred tools in `aipp:agent` are Butler-only and should not be wired to user-facing bangs.

### 2. `mcpTool` — call a configured MCP server

```jsonc
"executor": {
  "type": "mcpTool",
  "server": "<mcp_server_name_in_db>",
  "toolName": "<tool>",
  "arguments": { ... }
}
```

### 3. `pluginMcpTool` — spin up an ad-hoc MCP server defined inline

```jsonc
"executor": {
  "type": "pluginMcpTool",
  "server": {
    "name": "my-mcp",
    "transportType": "stdio" | "sse" | "websocket",
    "command": "node",
    "url": "https://...",            // for sse/websocket
    "environmentVariables": { "K": "V" },
    "headers": { "Authorization": "..." },
    "timeout": 30000,
    "isLongRunning": false,
    "proxyEnabled": false
  },
  "toolName": "<tool>",
  "arguments": { ... }
}
```

## `arguments[*]` — ArgumentSpec

```jsonc
{
  "source": "raw" | "arg" | "firstArg" | "named" | "context" | "const",
  "name":  "<paramName>",   // for "named"
  "index": 0,               // for "arg"
  "required": true,         // throw if missing
  "default": <any>,         // value if user omits
  "valueType": "string" | "number" | "boolean" | "json", // coerce
  "value": <any>            // for "const": literal injected
}
```

`source` semantics:

| Source | Meaning |
|---|---|
| `raw` | Entire bang body as a single string (everything inside `!cmd(...)`). |
| `arg` | Positional arg by `index` (0-based, splits respecting quotes). |
| `firstArg` | Convenience for `arg` + `index: 0`. |
| `named` | `key=value` pair extracted by `name`. |
| `context` | Pulled from runtime context (e.g. current conversationId — confirm available keys against current `plugin_api.rs`). |
| `const` | Always uses literal `value`; user input ignored. |

## End-to-end examples (verified)

### `plugin/directory-bang-plugin/plugin.json`

```jsonc
{
  "name": "directory",
  "aliases": ["dir"],
  "complete": "directory(|)",
  "executor": {
    "type": "builtinTool",
    "command": "aipp:operation",
    "toolName": "list_directory",
    "arguments": {
      "path":      { "source": "firstArg", "required": true },
      "pattern":   { "source": "named", "name": "pattern" },
      "recursive": { "source": "named", "name": "recursive", "valueType": "boolean" }
    }
  }
}
```
Usage: `!directory(./src pattern=*.rs recursive=true)`.

### `plugin/run-script-bang-plugin/plugin.json`

```jsonc
{
  "name": "run_script",
  "aliases": ["rs", "bash"],
  "executor": {
    "type": "builtinTool",
    "command": "aipp:operation",
    "toolName": "execute_bash",
    "arguments": {
      "command":     { "source": "raw", "required": true },
      "description": { "source": "const", "value": "Bang plugin: run_script" }
    }
  }
}
```
Usage: `!bash(ls -la)`.

## Checklist

1. `pluginTypes` includes `toolType`; `permissions` includes `bang.register`.
2. `name` is globally unique; aliases don't collide with other plugins or built-ins.
3. `complete` template includes `|` for caret position to make autocomplete usable.
4. Each `arguments` entry whose user must supply has `required: true` AND a clear `description` on the bang itself.
5. Boolean / number params declare `valueType` so `key=true` / `key=42` are coerced correctly.
6. Don't wire user bangs to Butler-only tools (`aipp:superadmin`, `spawn_task_conversation`, etc.).
