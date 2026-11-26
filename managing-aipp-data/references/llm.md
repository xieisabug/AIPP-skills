# llm.db：模型提供商与模型

完整字段用 `schema llm <表>` 查看。提供商和模型的增改优先走 SuperAdmin 的 `llm.*` 动作。这些表都会同步。

## llm_provider

- `id`、`name`、`description`、`is_official`、`is_enabled`
- `api_type` 常见的取值：
  - 通用 API：`openai_api`、`anthropic`、`deepseek`、`ollama`、`opencode_go`
  - 本机 Agent 通道：`acp`、`claude_sdk`、`codex_app_server`、`pi`、`cursor`、`antigravity`、`kiro` 等

  以用户库中的实际值为准：`SELECT DISTINCT api_type FROM llm_provider`。

## llm_provider_config

提供商的键值配置，字段为 `llm_provider_id`、`name`、`value`、`append_location`、`is_addition`。

- 常见的 `name`：`endpoint`、`api_key`、`proxy_enabled`，以及 Agent 通道的 `acp_cli_command`、`agent_cli_command`、`agent_node_command`、`agent_sdk_directory` 等。
- `api_key` 的值可能是明文 Key，也可能是 `vault://<uuid>` 引用。两种都不读出、不改写。要换 Key，请用户在设置页操作，或使用保险箱。

## llm_model

- `llm_provider_id`、`name`、`code`（实际请求时用的模型代码）、`description`
- 能力标记：`vision_support`、`audio_support`、`video_support`

跨设备时，模型靠「提供商 + 模型代码」来识别，不靠 `id`。

## 其他

| 表 | 用途 |
|---|---|
| `llm_model_request_mode_preference` | 每个模型的请求模式（如 `chat_completions`），按 `(llm_provider_id, model_code)` 区分 |
| `provider_quota_cache`、`antigravity_model_catalog` | 额度和模型目录的缓存，可以忽略 |
| `llm_provider_init_state`、`builtin_provider_migrations`、`onboarding_draft_provider`、`opencode_go_protocols`、`magpie_protocols` | 初始化和迁移状态，不要动 |

删除提供商时，使用它的助手模型会解绑而不是被删除，并且会连带删除这个提供商的模型和配置。删除要走界面。
