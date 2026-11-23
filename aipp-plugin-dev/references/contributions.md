# Contributions Reference

Everything declared under `plugin.json → contributions` is host-side metadata. The host uses it to decide where to surface your plugin and what JS entry points to call. The plugin class implements the matching `renderView` / `renderAction` (etc.) methods.

Source of truth: `src-tauri/src/api/plugin_api.rs` (`PluginContributions` and child structs), and `src/services/PluginRuntime.ts`.

## `views[]` — embedded panels

```jsonc
{
  "id": "my-panel",
  "location": "config.plugin-center",
  "title": "My Panel",
  "description": "shown in the Plugin Center list"
}
```

Known `location` values currently consumed:

| Location | Where it renders |
|---|---|
| `config.plugin-center` | Plugin Center page in the Config window (verified in `src/components/config/PluginCenterConfig.tsx`) |

> No other view locations are wired into the host yet. Adding new ones requires a host change. If you need a custom UI elsewhere, ship `interfaceType` + a `renderAction` button instead.

Plugin class implements:
```ts
renderView(viewId: string, context?: Record<string, unknown>): React.ReactNode
```
Return `null` for unknown ids. Use `(window as any).React` for `createElement`.

`pluginTypes`: include `interfaceType`.

## `actions[]` — slot-injected buttons

```jsonc
{
  "id": "my-action",
  "location": "conversation.title-actions",
  "title": "Optimize",
  "description": "...",
  "order": 50
}
```

Known `location` values:

| Location | Where it renders | Context passed to `renderAction` |
|---|---|---|
| `conversation.title-actions` | Right side of the conversation header in ChatUI / Butler windows | `{ conversationId, assistantId, conversationName, assistantName }` |

`order` controls left-to-right ordering (lower first); collisions are tie-broken by plugin code.

Plugin class implements:
```ts
renderAction(actionId: string, context?: Record<string, unknown>): React.ReactNode
```

Pattern: render a `systemApi.ui.IconButton` that opens a `Dialog` from `systemApi.ui.{Dialog, DialogContent, ...}`. See `plugin/prompt-optimizer-plugin/src/main.tsx`.

## `bangs[]`

See [bangs.md](./bangs.md) — fully declarative, no JS needed.

## `hooks[]`

See [hooks.md](./hooks.md) — declares hook *intent* (priority, timeout, failure policy). Actual handler is registered at runtime via `systemApi.hooks.register`.

## `assistantFormFields[]` — per-assistant config form fields

Renders into the assistant config page; values are stored per assistant in `assistant_config` and read via `systemApi.assistantConfig.{get,getAll,set}`.

```jsonc
{
  "key": "hiddenContext",
  "label": "首轮隐藏上下文",
  "type": "textarea",
  "placeholder": "...",
  "description": "...",
  "tooltip": "...",
  "defaultValue": "",
  "options": [{ "value": "system", "label": "System" }]
}
```

Field `type` values supported by the renderer (verified shapes; confirm against the current `AssistantFormRenderer` if you need exotic kinds):

| `type` | Notes |
|---|---|
| `text` / `string` | single-line input |
| `textarea` | multi-line |
| `checkbox` / `boolean` | stored as `"true"` / `"false"` strings |
| `select` | requires `options[]` |
| `number` | numeric input; stored as string |

`defaultValue` may be string / boolean / number depending on `type`. The runtime stores everything as `string | null` in `assistant_config`, so always normalize when reading (see hidden-first-turn plugin's `normalizeConfig`).

`pluginTypes`: at least `applicationType` (most common); UI plugins may also include `interfaceType`.
Permission: `assistant.config`.

## `avatars[]` & `accessories[]` — declarative vector avatars & accessories

See [avatars.md](./avatars.md) — fully declarative (`runtime.type = "declarative"`, no JS needed, works on Desktop and Android). Each entry is either a relative JSON file path or an inline JSON object defining whitelisted `VectorLayer` shapes.

## `legacyAssistantType`

Internal flag — leave unset. Used by the host to gate older assistantType registration paths.

---

## Quick mapping: contribution ↔ plugin class method

| Contribution | Method on the plugin class | Required `pluginTypes` (typical) |
|---|---|---|
| `views[]` | `renderView(viewId, ctx?)` | `interfaceType` |
| `actions[]` | `renderAction(actionId, ctx?)` | `interfaceType` |
| `hooks[]` | (call `systemApi.hooks.register` from `onPluginLoad`) | `applicationType` |
| `bangs[]` | none (declarative) | `toolType` |
| `assistantFormFields[]` | none (declarative); plugin may read values via `systemApi.assistantConfig` | `applicationType` |
| `avatars[]` / `accessories[]` | none (declarative, `runtime.type = "declarative"`) | `avatarType` |
| (no contribution) | `onAssistantTypeInit/Select/Run` (assistant runtime) | `assistantType` |
