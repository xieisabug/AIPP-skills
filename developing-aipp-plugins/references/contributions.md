# 贡献点参考（contributions）

## 目录

1. 总览
2. views — 嵌入式面板
3. actions — 按钮
4. slots — 替换宿主局部视觉
5. assistantFormFields — 助手配置项

---

`plugin.json` 的 `contributions` 告诉宿主在哪里调用插件。界面类贡献点要求插件类实现对应的 `render*` 方法；声明式贡献点（bangs、avatars、accessories、assistantFormFields）不需要代码。

| 贡献点 | 插件类方法 | 典型 pluginTypes | 细节 |
|---|---|---|---|
| `views[]` | `renderView(viewId, context)` | `interfaceType` | 本页 |
| `actions[]` | `renderAction(actionId, context)` | `interfaceType` | 本页 |
| `slots[]` | `renderSlot(slotId, context)` | `interfaceType`、`themeType` | 本页 |
| `assistantFormFields[]` | 无（值用 `systemApi.assistantConfig` 读） | `applicationType` | 本页 |
| `hooks[]` | `systemApi.hooks.register` | `applicationType` | hooks.md |
| `bangs[]` | 无 | `toolType` | bangs.md |
| `avatars[]`、`accessories[]` | 无 | `avatarType` | avatars.md |

宿主不认识的贡献点会被忽略，不报错。MCP 工具调用组件没有对应的贡献点，只能在运行时调用 `systemApi.registerMcpToolComponent` 注册。

## views — 嵌入式面板

```json
{ "id": "my-panel", "location": "config.plugin-center", "title": "我的面板", "description": "可选" }
```

| location | 位置 | context |
|---|---|---|
| `config.plugin-center` | 插件详情抽屉的「设置」页。没有这个 view 时，详情里不显示「设置」页 | 无 |
| `conversation.sidebar` | 聊天窗口右侧栏的「插件视图」分组 | `{ conversationId }` |

- 同一个插件可以声明多个 view。每个 view 带 `title` 和 `description` 标题区。
- 插件加载失败或没实现 `renderView` 时，view 位置会显示错误原因。
- 不存在独立的插件窗口入口。需要大界面时，在 action 里打开 `systemApi.ui.Dialog`。

## actions — 按钮

```json
{ "id": "my-action", "location": "conversation.title-actions", "title": "优化提示词", "order": 40 }
```

| location | 位置 | context |
|---|---|---|
| `conversation.title-actions` | 会话标题栏右侧（普通聊天与管家私聊） | `{ conversationId, assistantId, conversationName, assistantName }`；新会话时 ID 为 `null` |
| `conversation.message-actions` | 每条消息的悬浮工具栏 | `{ conversationId, messageId, messageType, messageContent }` |

- `order` 越小越靠前，默认 100；相同时按插件 code 排序。
- `renderAction` 返回一个小按钮，推荐 `systemApi.ui.IconButton`。点击后打开 `systemApi.ui.Dialog` 完成交互。
- 消息工具栏的渲染结果按消息 ID 和内容缓存：内容不变就不会重新调用 `renderAction`。按钮的动态状态放在组件内部（`useState`），不要依赖每次重新渲染。
- 需要按消息类型显示时，在 `renderAction` 里判断 `context.messageType`，返回 `null` 即不显示。助手回复是 `response`，用户消息是 `user`。

## slots — 替换宿主局部视觉

```json
{ "id": "leaf-send", "location": "chat.input.send-button-visual", "title": "叶子发送按钮", "order": 50 }
```

| location | 作用 |
|---|---|
| `chat.input.send-button-visual` | 替换整个发送按钮的视觉层。宿主去掉默认的圆形外壳，并给按钮加 `data-custom-visual="true"` |
| `chat.input.send-button-icon` | 只替换箭头/停止图标，保留默认按钮外壳 |

上下文：

```ts
{
  conversationId, assistantId, conversationName, assistantName,
  isResponding, inputText, fileCount, placement, isMobile,
  windowLabel,   // "chat_ui" | "butler_experiment"
  activeTheme
}
```

- 点击、发送/停止、禁用状态和布局都由宿主负责，插件只返回视觉节点。节点上设 `pointerEvents: "none"`，避免吞掉点击。
- 多个插件同时提供时，按 `order` 选第一个返回非空结果的插件。
- `themeType` 插件的 slot 只在当前主题是它注册的主题时生效，切换主题后自动换回。
- 图片资源用 `systemApi.assetUrl("assets/xxx.svg")`。

## assistantFormFields — 助手配置项

在助手编辑页的「扩展」区为每个助手渲染一组配置项。值按「插件 + 助手 + key」存储，插件用 `systemApi.assistantConfig` 读写（需要 `assistant.config`）。

```json
{
  "key": "hiddenContext",
  "label": "首轮隐藏上下文",
  "type": "textarea",
  "placeholder": "可选",
  "description": "可选",
  "tooltip": "可选",
  "defaultValue": "",
  "options": [{ "value": "system", "label": "System", "tooltip": "可选" }]
}
```

| type | 控件 | 存储 |
|---|---|---|
| `input` | 单行输入 | 字符串 |
| `password` | 密码输入 | 字符串（明文） |
| `textarea` | 多行输入 | 字符串 |
| `select` | 下拉，需要 `options` | 选中的 `value` |
| `checkbox` / `switch` | 开关 | `"true"` / `"false"` |

- 其他 `type` 一律按 `input` 渲染。
- 约定：`key` 为 `enabled` 的 `checkbox`/`switch` 是插件总开关。关闭时，同一插件的其他配置项自动隐藏。
- 值还没保存过时，`assistantConfig.get` 返回 `null`，不是 `defaultValue`。读取时自己套默认值，并把 `"true"`/`"false"` 转成布尔值。
- 多个插件都有配置项时，宿主按插件分组显示，组标题为插件名。
- `password` 只是输入时遮挡，值仍以明文存在 plugin.db。插件也读不到 AIPP 凭据保险箱里的值。需要密钥时在插件说明里讲清楚存储方式。

## legacyAssistantType

内部字段，不要设置。
