# Markdown Tag Reference

`pluginTypes`: `markdownType` (`+ interfaceType` if your renderer is a React component).
Permission: `markdown.register`.

The host's markdown pipeline lets a plugin claim a custom HTML-style tag (e.g. `<think>`, `<chart>`) that may appear in any rendered markdown message, and replace it with a React node.

## API

```ts
systemApi.registerMarkdownTag({
  tagName: "think",
  attributes?: ["summary", "lang"],   // optional whitelist
  render: ({ children, attributes, props, node }) => React.ReactNode,
});

systemApi.unregisterMarkdownTag("think");
systemApi.listMarkdownTags(): Promise<AippSystemApiMarkdownTagRegistration[]>;
```

`render` props (`AippSystemApiMarkdownTagRendererProps`):

```ts
{
  node?: unknown,                        // raw mdast/hast node (treat as opaque)
  children?: React.ReactNode,            // already-rendered children (markdown inside the tag)
  attributes: Record<string, string>,    // tag attributes as-typed
  props: Record<string, unknown>,        // extra props injected by host (id, key, etc.)
}
```

## Conventions

- Get React from the host: `const React = (window as any).React;` — do **not** bundle React.
- Rendering should be defensive: a malformed `<chart>` should render an inline error / fallback, not throw, since markdown is untrusted model output.
- Honor the host theme: use `text-foreground`, `text-muted-foreground`, `border-border`, `bg-card`, etc. classes; do NOT hard-code colors.
- If you need interactivity, return a small component using `React.useState` etc.

## Verified example: `plugin/think-markdown-plugin`

```ts
systemApi.registerMarkdownTag({
  tagName: "think",
  render: ({ children, attributes }) => {
    const summary = attributes.summary || "思考过程";
    return React.createElement(
      "details",
      { className: "my-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-foreground", open: false },
      React.createElement("summary",
        { className: "cursor-pointer select-none font-medium text-primary" }, summary),
      React.createElement("div",
        { className: "mt-2 whitespace-pre-wrap text-muted-foreground" }, children)
    );
  },
});
```

Triggered by model output like:
```
<think summary="计划">
1. 看仓库
2. 写代码
</think>
```

## Pitfalls

- **Tag name collisions**: don't register HTML element names whose default rendering you want preserved (e.g. `a`, `code`). Use a clearly-custom name.
- **Streaming**: tags appear progressively as tokens arrive. Your renderer can be invoked with partial children; ensure that an unfinished children tree doesn't crash.
- **Performance**: this renderer runs for every message render — keep it cheap, avoid heavy diffing inside.
- **Re-registering after hot reload**: registry is keyed by `(pluginCode, tagName)`, so disabling/uninstalling the plugin clears its tags automatically. You normally don't call `unregisterMarkdownTag` yourself unless you change the tag name across plugin versions.
