# Theme Plugin Reference

`pluginTypes`: `themeType` (usually combined with `interfaceType` + `applicationType` so the plugin can also expose a panel that calls `systemApi.applyTheme`).

Source of truth: `src/services/PluginRuntime.ts` (`registerPluginTheme`, `buildThemeCss`, `getThemeSelector`, `resolveThemeWindowCss`).

## Theme definition

```ts
systemApi.registerTheme({
  id: "my-theme",                      // becomes `.theme-my-theme` class
  label: "My Theme",
  mode: "light" | "dark" | "both",     // default "light"
  description?: string,
  variables: { [name: string]: string },
  extraCss?: string,
  windowCss?: { [windowLabel: string]: string },
});
```

### `mode` → root selector

| `mode` | Selector inserted by host |
|---|---|
| `"light"` (default) | `.theme-<id>:not(.dark)` |
| `"dark"` | `.theme-<id>.dark` |
| `"both"` | `.theme-<id>` |

### `variables`

- Keys may be written with or without leading `--`; host normalizes.
- Values are raw CSS (typically HSL tokens like `"357 73% 44%"` to compose with the existing `hsl(var(--xxx))` chain).
- Variables emitted from this map become a single CSS rule on the theme selector.

Common host CSS variables you can override (non-exhaustive — confirm in `src/styles/`):
`--background`, `--foreground`, `--card`, `--card-foreground`, `--popover`, `--popover-foreground`, `--primary`, `--primary-foreground`, `--secondary`, `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--accent-foreground`, `--destructive`, `--destructive-foreground`, `--border`, `--input`, `--ring`, `--radius`, `--icon`.

### `extraCss`

Cross-window additional CSS. Use `:scope` as a placeholder for the theme root selector — the host substitutes it with the value chosen by `mode`.

```css
:scope .rounded-md { border-radius: calc(var(--radius) * 0.7); }
```

If you omit `:scope`, the host prepends the selector as ancestor; this is less precise — always prefer `:scope`.

### `windowCss`

Per-window CSS keyed by **window label**. The host wraps each block with `.theme-<id>.aipp-window-<label>`. Always use `:scope` inside.

```ts
windowCss: {
  chat_ui: ":scope [data-theme-slot=\"input-area-send-button\"] { ... }",
  config:  ":scope [data-theme-slot=\"settings-menu-container\"] { ... }",
}
```

---

## Window labels (verified from `src/windows/*.tsx` `data-aipp-window`)

| Label | Window |
|---|---|
| `chat_ui` | Main chat window |
| `ask` | Quick-ask popup |
| `config` | Settings window |
| `schedule` | Scheduled tasks window |
| `butler_experiment` | Butler main window |
| `sidebar` | Conversation side panel |
| `plugin` | Plugin host window |
| `artifact` | Standalone artifact window |
| `artifact_preview` | Artifact preview window |
| `artifact_collections` | Artifact collections manager |

The host also adds the `aipp-window-<label>` class on `<html>`/`<body>` of each window so theme `.aipp-window-<label>` selectors actually match.

---

## Stable theming slots (`data-theme-slot`)

These are the host-curated, cross-version stable hooks for theme plugins. They live separately from `data-aipp-slot` (which is a broader UI-anchor naming used by tests / sidecars and may shift). Prefer `[data-theme-slot=...]` in `extraCss` / `windowCss`.

Verified slots in current code:

| Slot | Where | Purpose |
|---|---|---|
| `input-area` | `src/components/conversation/InputArea.tsx` | Outer chat input wrapper |
| `input-area-container` | same | Inner input container (border / radius target) |
| `input-area-textarea` | same | The actual `<textarea>` |
| `input-area-send-button` | `CircleButton` instance in InputArea | The round send button |
| `settings-menu-container` | `src/windows/ConfigWindow.tsx` | Sidebar menu wrapper in Config window |

`CircleButton` accepts a `dataThemeSlot` prop, so other circular buttons in the chat may also expose slots — grep `dataThemeSlot=` for the current set before assuming.

> If you need to skin a region that has no `data-theme-slot`, prefer `data-aipp-slot=` selectors as a second choice (less stable). As a last resort, target shadcn class names — but they may change.

---

## Persistence & cross-window propagation

- The runtime persists registered theme registry to `localStorage["aipp-plugin-theme-registry"]`.
- Other windows that don't load `PluginRuntime` still pick up themes via `useTheme(...)`, which reads the same key and re-injects the `<style id="aipp-plugin-theme-<id>">` element.
- `systemApi.applyTheme(themeId)` triggers `theme-changed` and adds the `theme-<id>` class to `<html>`. Persistent choice is read on app boot from `localStorage` (`theme-mode`, `theme-name`).

---

## Checklist

1. `pluginTypes` includes `themeType` (add `interfaceType` if you ship a panel).
2. `id` is unique, lowercase-hyphenated, stable across versions.
3. `mode` matches the variables you ship; if you only define light values, do **not** declare `mode: "both"`.
4. Every CSS block uses `:scope` so the runtime can scope it correctly.
5. Use `[data-theme-slot=...]` selectors before falling back to component classes.
6. Don't forget `unregisterTheme` semantics — disabling the plugin removes the `<style>` element automatically.
