# system.db：系统配置与保险箱

完整字段用 `schema system <表>` 查看。

## system_config

全局键值表，字段为 `key`（唯一）和 `value`。存的是应用内部的标记，例如 `system_version`、`skills_migrated_to_agents`、各种迁移标记和缓存。一般只读，不要改。

## feature_config

各功能的配置，字段为 `feature_code`、`key`、`value`、`data_type`、`description`，`(feature_code, key)` 唯一。

- 应用启动时一次性读进内存，运行中不会重新读库。
- 这张表参与同步。

常见的 `feature_code` 及其中的键：

| feature_code | 内容 |
|---|---|
| `display` | 主题与配色（`theme`、`color_mode`、`code_theme_*`）、`show_thinking`、`merge_assistant_messages`、各类通知开关 |
| `network_config` | `network_proxy`、`request_timeout`、`retry_attempts`、`custom_headers`、OpenAI 缓存相关设置 |
| `conversation_summary` | 标题、摘要、自动审核、表单填充所用的模型（`*_provider_id`、`*_model`）及开关 |
| `experimental` | 管家开关、管家显示名、飞书配置（`butler_feishu_*`）、助手简介生成等 |
| `preview` | 预览类型、端口、`auth_token` |
| `preview_external_resources` | 预览能否加载外部资源 |
| `data_storage` | 存储模式，以及 PostgreSQL 连接信息（含 `pg_password`） |
| `data_sync` | 同步服务地址、模式、`auto_sync` |
| `shortcuts` | 全局快捷键 |
| `agent` | 原生 Agent 完成后是否通知 |
| `butler_appearance`、`butler_contacts` | 管家形象与联系人排序 |
| `template_cache` | Artifact 模板的依赖哈希缓存，不要动 |

修改步骤：
1. 请用户完全退出 AIPP。
2. 用 `exec` 修改（脚本会自动备份）。
3. 请用户启动 AIPP。

运行中直接改，会被内存里的旧值覆盖回去。能在设置页改的配置，优先让用户在设置页改。`pg_password`、`auth_token` 这类值不读出。

## 保险箱与密文（禁止读写）

| 表 | 用途 |
|---|---|
| `vault_item` | 个人保险箱条目。`handle`、`name`、`description` 可以读；`value`、`allowed_sites`、`config_bindings` 禁止读写 |
| `vault_usage_log` | 每次使用保险箱的记录：`item_uuid`、`tool`、`destination`、`outcome`、`reason`，只读 |
| `vault_legacy_item` | 迁移遗留 |
| `credential_vault`、`credential_vault_key`、`credential_vault_retired_key`、`credential_vault_legacy_cleanup` | 应用连接凭据与密钥轮换 |
| `secure_config` | 飞书密钥、同步令牌等密文：`ciphertext`、`nonce` |

- 用户想查看、修改或删除保险箱条目时，引导到「设置 → 凭据保险箱」。
- 助手需要用户填写新的秘密值时，使用 `vault_request_input` 工具，不要在对话里索要明文。
