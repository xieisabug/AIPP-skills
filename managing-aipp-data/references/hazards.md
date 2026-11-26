# 写入前必读：风险与红线

目录
1. 密文、密钥与审批记录
2. 跨设备同步
3. 删除与跨库清理
4. 应用运行时写入：锁、WAL 与缓存
5. `<aipp_turn_context>` 块
6. 其他不该直接写的表
7. 备份与恢复

---

## 1. 密文、密钥与审批记录

以下数据不读出、不修改、不复制，也不要在查询里 `SELECT` 这些列：

| 位置 | 说明 |
|---|---|
| `system.vault_item.value` | 个人保险箱的值，是密文信封，密钥只在系统钥匙串里。改了就无法解密 |
| `system.vault_item.allowed_sites`、`config_bindings` | 用户批准过的网络去向和配置绑定。改了等于替用户批准，绝对禁止 |
| `system.credential_vault*`、`vault_legacy_item` | 应用连接凭据与密钥轮换记录 |
| `system.secure_config` | 飞书密钥、同步令牌等，以密文加 nonce 存储 |
| `llm.llm_provider_config.value` | 可能是明文 API Key，也可能是 `vault://<uuid>` 引用 |
| `mcp.mcp_server.headers` / `environment_variables` | 可能含明文密钥或 `vault://` 引用 |
| `system.feature_config` 中 `pg_password`、`auth_token` 一类的键 | 明文密码和令牌 |

- 统计这些表时只看非敏感列（名称、类型、时间、条数）。
- 遇到 `vault://<uuid>` 这样的引用不要改写。目标地址（URL、命令）一变，应用就不再发送这个密钥，因为它只发往用户在设置页确认过的去向。
- 消息和工具参数里的 `<vault:键>` 是占位符，原样保留。

## 2. 跨设备同步

- 用户开启同步后，带 `aipp_dirty_<表名>_insert/update/delete` 触发器的表会把每次写入（包括删除）记下来，然后上传，再应用到用户的其他设备。
- 目前带触发器的表：
  - `conversation.db`：`conversation`、`message`、`message_attachment`、`conversation_summary`、`conversation_todo`、`butler_main_state`、`butler_memory`、`butler_goal`、`butler_chat_group_member`、`butler_chat_group_message`、`butler_chat_group_turn`、`butler_read_reply`、`butler_read_group_reply`、`butler_proactive_item`、`butler_proactive_source`、`butler_proactive_delivery_queue`
  - `assistant.db`：`assistant` 及全部 `assistant_*` 配置表
  - `llm.db`：`llm_provider`、`llm_model`、`llm_provider_config`、`llm_model_request_mode_preference`
  - `mcp.db`：`mcp_server`、`mcp_server_tool`、`mcp_server_prompt`、`mcp_server_resource`、`app_connection`
  - `system.db`：`feature_config`、`vault_item`、`credential_vault`
  - `artifacts.db`：`artifacts_collection`
- 以上清单可能随版本变化。用 `schema <db> <表>` 查看有没有 `aipp_dirty_` 触发器，以实际结果为准。
- 以下内容是同步身份，不能改：
  - `sync.db` 全部；
  - `conversation_identity`（会话的稳定 UUID，由触发器自动生成）；
  - 各表的 `uuid` 列；
  - 已同步行的 `id`。

  改了会导致重复、错配或远端被覆盖。
- `aipp_scan_dirty`、`aipp_scan_epoch`、`aipp_sync_apply_journal` 是同步的内部队列，不要写。

## 3. 删除与跨库清理

外键只覆盖了一小部分关系。应用删除记录时，会先附加相关的库，再显式清理：

- **删除会话**：
  - 清理消息与附件，以及 `mcp_tool_call`、`tool_review_log`、`conversation_mcp_loaded_tool`、`PluginHookAuditLog`、外部渠道（飞书）关联表、`acp_session`、排队消息、摘要、待办、`model_usage_record`、`butler_goal*`、管家任务定义与结果。
  - 群聊的群记忆一并删除；普通聊天删除后，已保存的记忆保留。
  - 子会话的 `parent_butler_conversation_id` 置空。
  - 投递到这个会话的定时任务会被暂停，`paused_reason` 写明原因。
- **删除助手**：
  - 有定时任务或排队请求还在用这个助手时，应用会拒绝删除。
  - 其余情况下，它的会话改挂到 1 号助手，私有记忆删除，所有 `assistant_*` 配置与插件的助手级配置一并删除。
- **删除提供商**：使用它的 `assistant_model` 不会被删除，而是解绑（`provider_id=0`），然后删除它的模型和配置。
- **删除 MCP 工具**：同时清理助手的工具配置、工具目录，已加载记录标记为失效。

结论：
- 删除一律走应用界面或 SuperAdmin。
- 这些表都没有软删除字段。不要自己加 `is_deleted` 列，也不要另造「逻辑删除」方案。
- 只有插件私有库（`plugin_data/*.db`）和 Artifact 私有库（`artifact_data/*.db`）可以直接删行，删之前确认对应的插件或 Artifact 不依赖这些数据。

## 4. 应用运行时写入：锁、WAL 与缓存

- 应用一直开着连接。`conversation.db`、`mcp.db`、`sync.db` 和插件私有库使用 WAL，`busy_timeout` 为 5 秒；脚本也设了 5 秒。
- 外部写入和应用的内部写入之间没有协调。最好请用户先退出 AIPP 再写。必须在运行中写时，只执行一个短事务。
- 应用在启动时把以下数据读入内存，直接改库要重启才生效，运行中还可能被内存里的旧值覆盖回去：
  - `feature_config` 全部；
  - 助手名称缓存；
  - Skill 与斜杠命令索引；
  - MCP 工具目录；
  - 定时任务调度状态；
  - 飞书运行状态。
- 改 `feature_config` 时，一定先退出应用再改，改完再启动。

## 5. `<aipp_turn_context>` 块

- 用户消息正文末尾可能有一块系统附加的上下文，里面是当前时间、工作记录、长期记忆等。格式如下：

  ```
  <aipp_turn_context>
  以下是系统随这条消息附带的上下文，不是用户写的内容。
  ...
  </aipp_turn_context>
  ```
- 这块和用户原话存在同一个 `content` 字段里，模型每轮都会逐字回放，所以不要修改或删除它。
- 只有同时满足两个条件才算这块上下文：正文以 `</aipp_turn_context>` 结尾，并且含有「开标签 + 换行 + 上面那行说明」。从第一处这样的开头算起。用户自己打出的同名标签不算。
- 给人看、做检索或统计字数时要先去掉这块，SQL 写法见 `queries.md`。

## 6. 其他不该直接写的表

| 表 | 改用 |
|---|---|
| `scheduled_task*` | `schedule_task` 工具或 SuperAdmin `schedule.*`。到点认领、下次时间推进、投递幂等都在应用服务层完成 |
| `butler_*`（群聊、协作、目标、主动整理） | 应用的管家功能。这些表之间有序号、读取位置、幂等键，手改会让群聊重复投递或卡住 |
| `butler_memory` | 管家对话中的 `butler_memory` 工具，或联系人资料页的「记忆」 |
| `superadmin_audit_log` | 只读。它是撤销的依据 |
| `assistant_workspace`、Agent 相关的 `assistant_model_config` | SuperAdmin `assistant.grant_workspace` 或 `assistant.patch_agent_permissions`。它们决定文件信任和沙箱范围，需要用户批准 |
| `Plugins`、`PluginRuntime`、`PluginInstallSource` | 设置 → 插件。安装来源中的「官方」标记只能由应用校验后写入 |
| `mcp_tool_call`、`tool_review_log` | 只读的历史记录 |

## 7. 备份与恢复

- `exec` 每次都会先用 `VACUUM INTO` 备份目标库和所有 `--attach` 的库，备份放在 `<数据目录>/db/backups/<库名>-<时间>.db`。
- 单独备份用 `backup <db>`。这个命令只读，应用运行时也可以执行。
- 恢复步骤：
  1. 请用户完全退出 AIPP。
  2. 删除原库同名的 `-wal` 和 `-shm` 文件。
  3. 用备份文件覆盖原库。
  4. 重启 AIPP。
- 开着同步时，恢复的库会和云端数据再合并一次，可能拉回被恢复掉的修改。恢复前要向用户说明这一点。
