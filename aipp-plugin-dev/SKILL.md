---
name: aipp-plugin-dev
description: "Use when designing, scaffolding, writing, building, installing or debugging an AIPP plugin (plugin.json + dist/main.js loaded by PluginRuntime, or runtime.type='declarative' avatar/accessory packs). Covers all seven plugin kinds — assistantType, interfaceType, applicationType, themeType, avatarType, markdownType, toolType — plus contributions (views/actions/slots/bangs/hooks/assistantFormFields/avatars/accessories), the SystemApi surface (assistants/conversations/data/storage/assistantConfig/actions/hooks/ui/themes/markdown/assets), permissions, and the standard tsconfig+package.json build or zero-build declarative packaging."
---

# AIPP Plugin Development

Goal: produce an AIPP plugin that uses the **maximum** of what `PluginRuntime` actually exposes, with stable scaffolding, correct lifecycle, and minimal friction.

Always start by reading `docs/plugin.md`, `docs/theme-plugin-development.md`, `docs/avatar-plugin-development.md`, `docs/product/10-插件系统.md`, and `docs/plugin-template/shared/aipp-plugin-sdk.d.ts` in the AIPP repo. They are the source of truth — if anything in this skill conflicts with them, the repo wins.

## Reference docs (load on demand)

This SKILL is a workflow + index. The deep details live in `references/` next to it. Load only the files relevant to what you're building:

| File | When to read |
|---|---|
| [references/system-api.md](./references/system-api.md) | Any plugin — full SystemApi surface and which API to use for which task |
| [references/permissions.md](./references/permissions.md) | Choosing what to put in `plugin.json → permissions` |
| [references/contributions.md](./references/contributions.md) | Anything declaring `views` / `actions` / `assistantFormFields` |
| [references/hooks.md](./references/hooks.md) | Hook plugins — full list of `chat.*` / `tool.*` hooks with payload schemas |
| [references/themes.md](./references/themes.md) | Theme plugins — window labels, `data-theme-slot` catalog, `mode` semantics |
| [references/avatars.md](./references/avatars.md) | Avatar & accessory plugins (`avatarType` + `declarative`) — 510 rig, anchors, `VectorLayer` whitelist, preset actions |
| [references/bangs.md](./references/bangs.md) | Bang plugins — executor types, argument sources, built-in MCP tool catalog |
| [references/markdown-tags.md](./references/markdown-tags.md) | `<custom-tag>` renderers in chat markdown |
| [references/assistant-type.md](./references/assistant-type.md) | `assistantType` plugins — `AssistantTypeApi` / `AssistantRunApi` lifecycle |

---

## 1. Decide what you are building (≤ 60 sec)

Pick one or more `pluginTypes` based on intent:

| Intent | `pluginTypes` | Key surface |
|---|---|---|
| New assistant kind w/ custom form + run logic | `assistantType` | `onAssistantTypeInit/Select/Run`, `assistantTypeApi` |
| Custom panel inside Plugin Center / windows | `interfaceType` | `contributions.views` + `renderView` |
| Background logic, no UI (hooks, KV, jobs) | `applicationType` | `systemApi.hooks`, `systemApi.storage` |
| One-click theme (CSS vars + per-window CSS) | `themeType` (+ usually `interfaceType`, `applicationType`) | `systemApi.registerTheme` |
| Custom assistant avatars & face/head accessories | `avatarType` (`runtime.type = "declarative"`, no JS needed) | `contributions.avatars`, `contributions.accessories` |
| Custom `<tag>` in markdown messages | `markdownType` | `systemApi.registerMarkdownTag` |
| Declarative `!bang` shortcuts → built-in MCP tools | `toolType` (+ `applicationType`) | `contributions.bangs` (no JS needed) |
| Title-bar action button + dialog | add `interfaceType` | `contributions.actions` + `renderAction` |
| Input-area send button visual | add `interfaceType` | `contributions.slots` + `renderSlot`, location `chat.input.send-button-visual` for the full button visual or `chat.input.send-button-icon` for icon-only |
| First-turn / pre-model-request mutation | `applicationType` | hook `chat.beforeModelRequest` |
| Per-assistant config form (checkbox/textarea/select) | any | `contributions.assistantFormFields` + `systemApi.assistantConfig` |

Multiple kinds can coexist. Theme plugins typically declare all three of `themeType`, `interfaceType`, `applicationType`.

---

## 2. Standard project layout

```
plugin/<plugin-code>/
├── plugin.json                # metadata + contributions + permissions
├── package.json               # build script
├── tsconfig.json              # outFile: dist/main.js, module: none
├── src/
│   ├── main.ts                # MUST mount class on window
│   ├── <PluginCode>Plugin.ts  # main class (config / onPluginLoad / renderView ...)
│   └── <Panel>.tsx            # optional React UI
└── dist/main.js               # build output (the only file the host loads)
```

Conventions verified from existing plugins:

- Directory name == `plugin.json.code` (lowercase, hyphenated).
- `dist/main.js` is the **only** runtime artifact for `js` plugins; the host injects a `<script>` tag pointing to it.
- Pure declarative asset plugins (`runtime.type: "declarative"`, such as `avatarType` packs) do **not** need `dist/main.js`, `tsconfig.json`, or `package.json` — only `plugin.json` plus their JSON asset folders (`avatars/`, `accessories/`).
- Class instances are looked up by `window[code]`, then `window[PascalCase(code)]`, then `window.SamplePlugin` — set **at least the first key** to avoid `[PluginRuntime] No constructor found`.

---

## 3. plugin.json template (copy + trim)

```json
{
  "id": "my-plugin",
  "code": "my-plugin",
  "name": "My Plugin",
  "version": "0.1.0",
  "entry": "dist/main.js",
  "runtime": { "type": "js", "entry": "dist/main.js" },
  "description": "One sentence for users.",
  "pluginTypes": ["interfaceType", "applicationType"],
  "kinds": ["ui", "worker"],
  "permissions": [
    "assistant.config",
    "data.read.conversation",
    "plugin.storage"
  ],
  "contributions": {
    "views": [
      { "id": "my-panel", "location": "config.plugin-center", "title": "My Panel" }
    ],
    "actions": [
      { "id": "my-action", "location": "conversation.title-actions", "title": "Run", "order": 50 }
    ],
    "slots": [
      { "id": "my-send-visual", "location": "chat.input.send-button-visual", "title": "My Send Visual", "order": 50 }
    ],
    "bangs": [],
    "hooks": [],
    "assistantFormFields": []
  }
}
```

Permission strings actually checked by the runtime/backend (non-exhaustive, grep `permissions` in `src-tauri/src/api/plugin_api.rs` for the latest):

```
bang.register   markdown.register   plugin.storage
assistant.config   assistant.read   assistant.prompt.write
conversation.read   data.read.conversation   data.read.assistant   data.read.llm
hook.chat.beforeModelRequest
```

If you call a SystemApi that maps to a permission and forget to declare it, the call throws — declare what you actually need, nothing more.

---

## 4. tsconfig + package.json (proven config)

`tsconfig.json` — single-file emit, no bundler:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "none",
    "outFile": "dist/main.js",
    "strict": false,
    "noEmitOnError": true,
    "skipLibCheck": true
  },
  "files": [
    "../../docs/plugin-template/shared/aipp-plugin-sdk.d.ts",
    "src/main.ts"
  ]
}
```

If you write JSX, use the host React (do NOT bundle React):

```jsonc
"jsx": "react",
"jsxFactory": "ReactRuntime.createElement",
"jsxFragmentFactory": "ReactRuntime.Fragment",
"lib": ["ES2020", "DOM"],
"types": ["react"]
```

…and inside the plugin grab React from window: `const React = (window as any).React;` (or alias as `ReactRuntime`). Add every `.ts/.tsx` file to `files` (no module resolution because `module: "none"`).

`package.json`:

```json
{
  "name": "@aipp/my-plugin",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "build": "node ../../node_modules/typescript/bin/tsc -p tsconfig.json",
    "watch": "node ../../node_modules/typescript/bin/tsc -p tsconfig.json --watch",
    "clean": "node -e \"require('fs').rmSync('dist',{recursive:true,force:true})\""
  }
}
```

---

## 5. Plugin class skeleton (`src/main.ts`)

```ts
class MyPlugin {
  systemApi: SystemApi | null = null;

  config() {
    return { name: "My Plugin", type: ["interfaceType", "applicationType"] };
  }

  async onPluginLoad(systemApi: SystemApi) {
    this.systemApi = systemApi;
    // register hooks / themes / markdown tags here
  }

  renderView(viewId: string, _ctx?: Record<string, unknown>) {
    if (viewId !== "my-panel") return null;
    const React = (window as any).React;
    return React.createElement(MyPanel, { systemApi: this.systemApi });
  }

  renderAction(actionId: string, ctx?: Record<string, unknown>) {
    if (actionId !== "my-action") return null;
    // ctx carries conversationId, assistantId, conversationName, assistantName
    return /* React node, prefer systemApi.ui.IconButton */ null;
  }

  renderSlot(slotId: string, ctx?: Record<string, unknown>) {
    if (slotId !== "my-send-visual") return null;
    const React = (window as any).React;
    const src = this.systemApi?.assetUrl(ctx?.isResponding ? "assets/stop-fan.svg" : "assets/send-leaf.svg");
    return src ? React.createElement("span", { className: ctx?.isResponding ? "send-visual responding" : "send-visual idle", style: { width: 66, height: 66, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" } }, React.createElement("img", { src, alt: "", style: { width: "100%", height: "100%", objectFit: "contain" } })) : null;
  }
}

(window as any)["my-plugin"] = MyPlugin;   // MUST match plugin.json.code
(window as any).MyPlugin = MyPlugin;
```

Lifecycle exists for `assistantType` only:
`onAssistantTypeInit(api)`, `onAssistantTypeSelect(api)`, `onAssistantTypeRun(runApi)`.

---

## 6. SystemApi cheat-sheet (use these, NOT raw `invoke`)

Read-only:
- `listAssistants() / listModels()`
- `data.query({ database, sql, params, maxRows })`, `data.schema(database)` — read business DBs (e.g. `conversation`)
- `conversations.getWithMessages(id)`
- `assistants.getDetail(id)`
- `assistantConfig.get/getAll/set(assistantId, key, value?)` — backs `assistantFormFields`
- `getDisplayConfig()`
- `assetUrl(relativePath)` — convert a file inside the current plugin directory (for example `assets/send-leaf.svg`) to a loadable host URL

Mutations:
- `assistants.updatePrompt({ assistantId, prompt, expectedPromptId?, expectedOldPrompt? })` — optimistic-locking prompt edit
- `actions.createConversation / appendMessage / updateMessageMetadata`
- `applyTheme(themeId)`

Per-plugin storage:
- `getData/setData/getAllData(key, value?, sessionId?)` — simple KV
- `storage.query / execute / schema(...)` — private SQLite for the plugin

AI calls (no chat history side-effects):
- `runAssistantText({ assistantId, prompt, systemPrompt?, context? })`
- `runModelText({ modelId, prompt, systemPrompt?, context? })`

UI / extensibility:
- `ui.{Button, IconButton, Input, Textarea, Card*, Dialog*, Select*, Badge, Alert*}` — host shadcn kit; **prefer over hand-rolled HTML** to keep theming consistent
- `toast.{success,error,info,warning}`
- `registerTheme / unregisterTheme / listThemes`
- `registerMarkdownTag / unregisterMarkdownTag / listMarkdownTags`
- `hooks.register(name, handler) / hooks.unregister(name)`
- `invoke<T>(command, args?)` — escape hatch; only use when no typed API exists

Rule: if there is a typed `systemApi.*` for the action, **use it**; raw `invoke` skips permission checks and theming/UI consistency.

---

## 7. Recipes per plugin kind

### 7.1 assistantType (custom assistant)

```ts
onAssistantTypeInit(api) {
  api.typeRegist(1, 9901, "Hello Assistant", this);
  api.addField({ key: "tone", label: "Tone", type: "select", placement: "body",
                 options: [{ value: "concise" }, { value: "verbose" }], defaultValue: "concise" });
  api.subTaskRegist({ code: "summarize", name: "总结", description: "...",
                      systemPrompt: "...", iconComponent: /* lucide */ undefined });
}
onAssistantTypeSelect(api) { api.forceFieldValue("tone", "concise"); }
onAssistantTypeRun(runApi) {
  return runApi.askAssistant({
    question: runApi.getUserInput(),
    assistantId: runApi.getAssistantId(),
    conversationId: runApi.getConversationId(),
  });
}
```

### 7.2 interfaceType (panel in Plugin Center)

`plugin.json` → `contributions.views[].location = "config.plugin-center"`, then in `renderView` return a React element. Use `systemApi.ui.Card/Button/...` to match the host theme.

### 7.3 conversation title-bar action

`contributions.actions` with `location: "conversation.title-actions"` + `renderAction(id, ctx)`. `ctx` includes `conversationId`, `assistantId`, names. Pattern: small `IconButton` opens a `Dialog` that calls `runAssistantText` / `assistants.updatePrompt`.

### 7.4 input-area send button slots

Use `chat.input.send-button-visual` when you need to replace the whole Chat UI / Butler send button visual, such as changing the red circle into a leaf or fan with CSS animation. The host still owns click behavior, disabled state, placement, and send/stop logic; when a visual slot is present it marks the host button with `data-custom-visual="true"` and removes the default red circular shell. Use `chat.input.send-button-icon` only when you want to keep the host button shell and replace the arrow/stop glyph. Context includes `conversationId`, `assistantId`, `conversationName`, `assistantName`, `isResponding`, `inputText`, `fileCount`, `placement`, `isMobile`, and `windowLabel` (`chat_ui` or `butler_experiment`). Use `systemApi.assetUrl("assets/name.svg")` for plugin-local image assets.

### 7.5 themeType

```ts
systemApi.registerTheme({
  id: "my-theme",
  label: "My Theme",
  mode: "both",                          // "light" | "dark" | "both"
  variables: { background: "0 0% 98%", primary: "357 73% 44%" },
  extraCss: ":scope .rounded-md { border-radius: calc(var(--radius) * 0.7); }",
  windowCss: {
    chat_ui: ":scope [data-theme-slot=\"input-area-send-button\"] { ... }",
    config:  ":scope [data-theme-slot=\"settings-menu-container\"] { ... }",
  },
});
```

`:scope` is replaced by the runtime with `.theme-<id>[.aipp-window-<label>]`. Always use it.

### 7.6 markdownType

```ts
systemApi.registerMarkdownTag({
  tagName: "think",
  attributes: ["summary"],
  render: ({ children, attributes }) => /* React node */,
});
```

Permission required: `markdown.register`.

### 7.7 toolType (bangs — no JS logic needed)

Pure declarative in `plugin.json`:

```json
"contributions": { "bangs": [{
  "name": "directory", "aliases": ["dir"],
  "complete": "directory(|)",
  "description": "...",
  "executor": {
    "type": "builtinTool",
    "command": "aipp:operation",          // built-in MCP suite
    "toolName": "list_directory",
    "arguments": {
      "path":      { "source": "firstArg", "required": true },
      "pattern":   { "source": "named", "name": "pattern" },
      "recursive": { "source": "named", "name": "recursive", "valueType": "boolean" }
    }
  }
}]}
```

Argument `source`: `firstArg | named | raw | const`. Permission: `bang.register`. The plugin class can be a near-empty stub (see `directory-bang-plugin`).

### 7.8 hooks (e.g. `chat.beforeModelRequest`)

```ts
systemApi.hooks.unregister("chat.beforeModelRequest"); // safe-guard against double register
systemApi.hooks.register("chat.beforeModelRequest", async (raw) => {
  const ctx = raw as { conversationId: number; assistantId: number; messages: any[] };
  // ...mutate a clone of ctx.messages...
  return { action: "replace", context: { ...ctx, messages: newMessages } };
});
```

Hook result `action`: `continue | replace | patch | block | approvalRequired`.
Declare it in `contributions.hooks` AND request the matching permission (`hook.chat.beforeModelRequest`). Set `failurePolicy: "log"` and a tight `timeoutMs` so a buggy plugin doesn’t freeze chat.

### 7.9 avatarType (declarative avatars & accessories — no JS needed)

Pure declarative pack (`runtime.type = "declarative"`, works on Desktop & Android without building `dist/main.js`):

```json
{
  "id": "cat-avatar-plugin",
  "code": "cat-avatar-plugin",
  "name": "小猫形象插件",
  "version": "0.1.0",
  "pluginTypes": ["avatarType"],
  "runtime": { "type": "declarative" },
  "contributions": {
    "avatars": ["avatars/cat.json"],
    "accessories": ["accessories/fish-clip.json", "accessories/star-glasses.json"]
  }
}
```

Draw avatars in the 510×510 rig (`face` anchor required; `crown`/`headphones`/`clip`/`propDock` optional) and accessories around `(0, 0)` with `previewViewBox` and preset `action` (`glasses`/`peer`/`hat`/`straighten-crown`/`jingle`/`listen`/etc.), using only whitelisted `VectorLayer` primitives (`path`/`rect`/`circle`/`ellipse`). See [references/avatars.md](./references/avatars.md) and `plugin/cat-avatar-plugin/`.

---

## 8. Build → install → run

Build: `cd plugin/<code> && pnpm run build` (or the script you defined). Verify `dist/main.js` exists and contains `window["<code>"] = ...`.

Install (pick one):

- **Auto-discovery**: copy `plugin/<code>/` to `<AppDataDir>/plugin/<code>/` and restart the app.
- **Hot install**: call Tauri commands `install_plugin` / `enable_plugin` (also `disable_plugin`, `uninstall_plugin`); they emit `plugin_registry_changed` and ChatUI/Config will reload plugins live.

Useful management commands (from `plugin_api`): `list_plugins`, `get_enabled_plugins`, `get_plugin_root_dir`, `get_plugin_config`, `set_plugin_config`, `get_plugin_data`, `set_plugin_data`.

---

## 9. Debugging checklist

When the plugin is silent / wrong, check in order:

1. `dist/main.js` exists and is up to date.
2. Console: any `[PluginRuntime] No constructor found for plugin '<code>'` → fix the `window[<code>]` key.
3. `list_plugins` shows it; `isActive` is `true`.
4. `pluginTypes` actually contains the surface you expect (`interfaceType` for views, `assistantType` for assistants, etc.).
5. `permissions` covers every privileged SystemApi call (storage, hooks, markdown, bangs, prompt write…).
6. For views: `contributions.views[i].id` matches the `viewId` your `renderView` checks.
7. For hooks: the hook name in `contributions.hooks` matches the string passed to `hooks.register`.
8. After code changes: full app restart, **or** disable→enable via the commands above to force re-load.
9. Frontend debugging is unreliable in 
pm run dev`; use the **packaged/`tauri dev`** build and look at the window devtools console.

---

## 10. House rules (must follow)

- **No silent fallback.** If a config is missing or a model lookup fails, throw / surface the error. Do not pick a different model or default value behind the user’s back. (Repo-wide rule.)
- **Use `systemApi.ui.*`** instead of raw HTML so the plugin inherits theme variables, dark mode, and windowCss overrides.
- **Prefer `systemApi.{assistants, conversations, data, storage, assistantConfig, actions, hooks}`** over `systemApi.invoke(...)`. Only fall back to `invoke` when truly no typed API exists.
- **Match `code` everywhere**: directory name, `plugin.json.id`, `plugin.json.code`, the first `window[...]` key.
- **Keep `dist/main.js` self-contained**. No imports at runtime — use `module: "none"` + `outFile`.
- **One contribution = one obvious entry point.** A view’s `id`, an action’s `id`, a hook’s 
ame`, a theme’s `id`, a markdown `tagName` — all must be globally unique within the plugin and stable across versions.

---

## 11. Recommended workflow when building a new plugin

1. Read `docs/plugin.md` + the reference plugin closest to your goal:
   - assistant → `plugin/benchmark-plugin` (interfaceType + UI panel pattern)
   - bang/tool → `plugin/directory-bang-plugin`, `plugin/run-script-bang-plugin`
   - hook → `plugin/hidden-first-turn-context-plugin`
   - markdown tag → `plugin/think-markdown-plugin`
   - theme → `plugin/guofeng-zhusha-theme-plugin`
   - avatar & accessories → `plugin/cat-avatar-plugin`
   - title-bar action → `plugin/prompt-optimizer-plugin`
   - data + dashboard → `plugin/usage-dashboard-plugin`
2. Copy that plugin folder under `plugin/`, rename, update `plugin.json` (id/code/name/description/pluginTypes/permissions/contributions).
3. Strip the source down to a skeleton, then add SystemApi calls one capability at a time and rebuild between each.
4. Install via hot commands during iteration; restart only when something looks cached.
5. When done, double-check the **House rules** in §10 and the **Debugging checklist** in §9.
