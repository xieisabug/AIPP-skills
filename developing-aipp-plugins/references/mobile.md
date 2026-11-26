# 移动端（Android）兼容

移动端可以在设置里查看、启用、停用和卸载插件。插件要在移动端运行，必须满足下面的声明和限制，否则保留配置但显示具体的不可用原因，不会自动换一种方式运行。

## 声明

```json
"mobile": { "supported": true, "apiVersion": 1 }
```

- JS 插件必须写这一段。没写，或 `apiVersion` 不是 1，就判为「兼容性未验证」。
- 声明式插件（`runtime.type: "declarative"`）不需要这一段，但不能声明任何 `permissions`。
- 在移动端新安装的 JS 插件默认是停用状态，由用户手动启用。

## 不可用的能力

- 运行时只接受 `js`、`declarative`、`viewer`。`process`、`wasm` 不可用。
- `assistantType` 插件不执行。
- 声明了任何 `contributions.hooks` 或 `contributions.bangs` 的插件整体不可用。不是只禁用这部分，整个插件都不运行。

所以要兼容移动端的插件，不要把 hook 和 bang 放进同一个插件。需要时拆成两个插件。

## 权限白名单

只能声明以下权限，出现其他任何权限都判为不兼容：

```
plugin.storage  assistant.read  assistant.config  assistant.prompt.write
conversation.read  conversation.write
data.read.conversation  data.read.assistant  data.read.llm
network.comfyui  network.image-generation  markdown.register
```

不包括 `mcp.tool-component.register`、`data.read.mcp`、`data.read.plugin`、`data.read.system`、`data.read.artifacts`。用到这些能力的插件只能在桌面端运行。

## invoke 命令白名单

移动端 `systemApi.invoke` 和所有封装 API 都走同一份命令清单，清单外的命令在调用前就报错（错误信息含 plugin_id 和 command）：

```
get_platform  get_assistants  get_models_for_select
get_plugin_data  set_plugin_data  get_plugin_config  set_plugin_config
plugin_get_conversation_with_messages  plugin_get_assistant_detail
plugin_storage_query  plugin_storage_execute  plugin_storage_schema
plugin_comfyui_test_connection  plugin_comfyui_generate_and_attach  plugin_execute_image_task
```

这份清单是兼容性约定，不是安全沙箱。

### 移动端实际可用的 SystemApi

封装 API 也受上面的命令清单限制，所以即使权限在白名单内，下列调用在移动端也会报 `MOBILE_UNSUPPORTED`：

| 可用 | 不可用 |
|---|---|
| `listAssistants`、`listModels`、`getData`/`setData`/`getAllData`、`storage.*`、`conversations.getWithMessages`、`assistants.getDetail`、`comfyui.*`、`imageGeneration.*`、`registerMarkdownTag`、主题、`ui`、`toast` | `data.query/schema`、`actions.*`、`assistants.updatePrompt`、`assistantConfig.*`、`runAssistantText`、`runModelText`、清单外的 `invoke` |

需要同时支持两端时，先 `await systemApi.invoke("get_platform")` 判断平台（返回 `android`、`ios`、`windows`、`macos`、`linux`），移动端隐藏不可用的功能并说明原因。

## 界面适配

- 渲染上下文里的 `isMobile` 为 `true` 时，按触屏尺寸布局，按钮至少 40px，不依赖鼠标悬停。
- 会话侧栏面板（`conversation.sidebar`）在移动端默认展开，内容要能纵向滚动。
- 移动端没有「打开插件文件夹」和本地 ZIP 路径安装，只能从网络来源安装。
