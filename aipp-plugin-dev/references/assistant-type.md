# Assistant Type Plugin Reference

`pluginTypes`: `assistantType`. This is the only kind that uses bespoke lifecycle methods (`onAssistantTypeInit/Select/Run`) instead of `contributions[]`.

The plugin owns: a new entry in the assistant-type dropdown, the form rendered when that type is selected, and the run logic when the user hits "send".

## Lifecycle

```ts
class HelloAssistantPlugin {
  config() {
    return { name: "Hello Assistant", type: ["assistantType"] };
  }

  onPluginLoad(systemApi) { /* optional */ }

  // Called once after the plugin is loaded.
  onAssistantTypeInit(api: AssistantTypeApi) { /* register type, fields, subtasks */ }

  // Called when user picks this type in the dropdown.
  onAssistantTypeSelect(api: AssistantTypeApi) { /* set defaults, hide/show fields */ }

  // Called when user clicks send.
  onAssistantTypeRun(runApi: AssistantRunApi) { /* return Promise from askAssistant/askAI */ }
}
```

## `AssistantTypeApi`

```ts
typeRegist(pluginType: number,    // 1 = assistant
           code: number,          // assistant_type code; pick a high unused number (>= 9000)
           label: string,
           pluginInstance: this): void

addField(opts: {
  key: string,
  label: string,
  type: "text" | "textarea" | "checkbox" | "select" | "number",
  placement?: "header" | "body",
  options?: { value: string, label?: string }[],
  defaultValue?: any,
  description?: string,
  tooltip?: string,
}): void

addFieldTips(key: string, tip: string): void
hideField(key: string): void
showField(key: string): void
forceFieldValue(key: string, value: any): void

subTaskRegist(opts: {
  code: string,                    // unique subtask code within this type
  name: string,
  description?: string,
  systemPrompt: string,
  iconComponent?: React.ReactNode | React.ComponentType,
}): Promise<void>
```

> Field values are persisted via the assistant's normal config store. They surface to your `onAssistantTypeRun` through `runApi`.

## `AssistantRunApi`

```ts
getUserInput(): string
getAssistantId(): number
getConversationId(): string

askAI(opts: { prompt: string, systemPrompt?: string, modelId?: string }): Promise<...>
askAssistant(opts: {
  question: string,
  assistantId: number,
  conversationId: string,
}): Promise<...>

appendAiResponse(content: string): void   // stream-style append
```

`askAssistant` is the most common path: it routes the user's input through the **selected** assistant's normal pipeline (with MCP, hooks, etc. honoured). Use this unless you really need raw model access.

## Pattern

```ts
onAssistantTypeInit(api) {
  api.typeRegist(1, 9901, "Hello Assistant", this);
  api.addField({
    key: "tone",
    label: "Tone",
    type: "select",
    placement: "body",
    options: [{ value: "concise" }, { value: "verbose" }],
    defaultValue: "concise",
    description: "Reply style.",
  });
  api.subTaskRegist({
    code: "summarize",
    name: "总结",
    description: "总结当前对话",
    systemPrompt: "请用 5 个要点总结...",
  });
}

onAssistantTypeSelect(api) {
  api.forceFieldValue("tone", "concise");
}

async onAssistantTypeRun(runApi) {
  return runApi.askAssistant({
    question: `[Hello] ${runApi.getUserInput()}`,
    assistantId: runApi.getAssistantId(),
    conversationId: runApi.getConversationId(),
  });
}
```

## Subtask icons

`iconComponent` accepts either a React node or a component type. lucide-react component types work directly:

```ts
import { Wrench } from "lucide-react";          // bundled or via window?
api.subTaskRegist({ ..., iconComponent: Wrench });
// or pre-rendered:
api.subTaskRegist({ ..., iconComponent: React.createElement(Wrench, { className: "h-4 w-4" }) });
```

Since plugins should not bundle React, prefer providing a pre-rendered node using `(window as any).React`. If you need a lucide icon and the host doesn't expose it, ship a tiny SVG element instead.

## Choosing a `code`

`code` must be **unique** across all assistant types in the host installation. The host reserves low numbers for built-ins (1..N). Pick a number ≥ 9000 and document it in your plugin's README. There is no central registry — collisions silently break the dropdown.

## `pluginTypes` declaration

```json
{
  "pluginTypes": ["assistantType"],
  "kinds": ["assistant"]
}
```

No special permission is needed for `assistantType` registration itself. If your run logic also reads conversation history, declare `conversation.read`; if it persists side-data, declare `plugin.storage`; etc.

## Gotchas

- The plugin class **must** export the constructor on `window[<code>]` exactly like other plugin kinds.
- `onAssistantTypeInit` runs **once per plugin load** — don't rely on it firing per-conversation.
- `onAssistantTypeRun` must return the promise from `askAssistant` / `askAI`, otherwise the host won't know when the run completes and UI status flags get stuck.
- If you call `addField` after `typeRegist` is committed, the form may not refresh. Register all fields synchronously inside `onAssistantTypeInit`.
- Hidden fields (`hideField`) still hold their last value; clear via `forceFieldValue("key", "")` if needed before hiding.
