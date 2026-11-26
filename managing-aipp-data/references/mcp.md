# mcp.db：MCP 服务器、工具调用与审核

完整字段用 `schema mcp <表>` 查看。MCP 服务器的增改和开关优先走 SuperAdmin 的 `mcp.*` 动作。

## mcp_server

- `id`、`name`（唯一）、`description`
- `transport_type`：`stdio`、`http` 或 `http_api`
- 连接配置：`command`、`url`、`headers`、`environment_variables`、`timeout`、`proxy_enabled`
- 状态：`is_enabled`、`is_long_running`、`is_builtin`、`is_deletable`

内置服务器的 `is_builtin=1`，`command` 形如 `aipp:<名字>`：

| command | 用途 |
|---|---|
| `aipp:agent` | Agent 工具，例如 `load_skill`、`todo_write`、协作 |
| `aipp:operation` | 文件读写与 Shell |
| `aipp:search` | 搜索与网页抓取 |
| `aipp:ui_interaction` | 界面交互：`preview_code`、`preview_file`、`ask_user_question`、`present_choices` |
| `aipp:artifact` | Artifact 工作区 |
| `aipp:superadmin` | SuperAdmin 管理工具 |
| `aipp:vault` | 凭据保险箱 |
| `aipp:office` | Office 选区编辑 |

`headers` 和 `environment_variables` 里可能有明文密钥或 `vault://` 引用，不读出、不改写。

## 工具

| 表 | 用途 |
|---|---|
| `mcp_server_tool` | 服务器提供的工具：`server_id`、`tool_name`、`tool_description`、`parameters`（JSON Schema）、`is_enabled`、`is_auto_run` |
| `mcp_server_resource`、`mcp_server_prompt` | 服务器的资源和提示词 |
| `mcp_tool_catalog`、`mcp_server_capability_epoch_catalog`、`mcp_summary_progress` | 动态加载用的工具目录与摘要，由应用自己维护 |
| `conversation_mcp_loaded_tool` | 每个会话动态加载了哪些工具（`status`、`invalid_reason`） |

## 调用记录与审核（只读）

`mcp_tool_call` 的关键字段：
- `conversation_id`、`message_id`、`assistant_message_id`（都指向 conversation.db）
- `server_id`、`server_name`、`tool_name`、`parameters`
- `status`：`pending`、`executing`、`success` 或 `failed`
- `result`、`error`、`created_time`、`started_time`、`finished_time`、`llm_call_id`

`tool_review_log` 记录模型审核的结论：
- `mcp_tool_call_id`、`server_name`、`tool_name`
- `verdict`：`safe`、`risky` 或 `error`
- `reason`、`model_code`、`duration_ms`、`user_decision`

工具参数里的 `<vault:键>` 是占位符。保险箱的值不会出现在记录里，如果看到疑似泄露的内容，告诉用户。

## 应用连接（应用与工具页）

`app_connection`、`app_credential_cleanup`、`app_tool_call_binding`、`app_catalog_cache`、`app_directory_detail`、`agent_plugin_catalog_cache`、`agent_plugin_connection_definition`、`connection_check`、`connection_tool_signature`：

- 这些是从 aipp-helper 目录连接的应用和能力包的元数据。
- 凭据在系统钥匙串里，表中的 `credential_ref` 只是引用。
- 这些表只读。连接、断开、重新授权都在「设置 → 应用与工具」里操作。
