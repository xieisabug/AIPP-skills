# conversation.db：会话与消息

目录
1. conversation
2. message
3. message_attachment
4. 其他会话级表
5. 本库的其他表

完整字段用 `aipp-db.mjs schema conversation <表>` 查看。本库同时存放管家与定时任务的表，见 `butler.md`。

---

## 1. conversation

关键字段：
- `id`、`name`、`assistant_id`（对应 assistant.db 的 `assistant.id`）、`created_time`、`updated_time`
- `conversation_kind`，取值如下：

| 值 | 含义 |
|---|---|
| `normal` | 普通聊天 |
| `butler_main` | 总管家主会话。当前用的是哪一条，由 `butler_main_state` 指定 |
| `butler_contact` | 管家联系人与某个助手的当前私聊（每个助手只有一条） |
| `butler_contact_archive` | 「重开新会话」后归档的旧私聊 |
| `butler_task` | 总管家派发的任务会话 |
| `butler_group` | 管家群聊本体（`id` 同时是 `butler_chat_group.id`） |
| `butler_group_member` | 群成员在某个群里独立的执行会话 |
| `butler_proactive_run` / `butler_proactive_brief` | 主动整理的运行会话和简报（不参与同步） |
| `scheduled_run` | 定时任务每次运行的隐藏会话（每个任务保留最近 20 次） |
| `onboarding_probe` | 首次引导时检测模型用的会话（不参与同步） |

- `is_hidden_from_normal_chat_list`：为 1 时不在普通聊天列表中显示。
- `parent_butler_conversation_id`：任务会话、成员会话指向的父会话。
- `source_task_title`：任务会话对应的任务标题。
- `butler_task_status`、`butler_task_summary`、`butler_task_finalized_at`：任务会话的状态（`running` / `succeeded` / `failed` / `cancelled`）、摘要和结束时间。
- `channel_source`：外部渠道来源，例如飞书。
- 会话的跨设备身份在 `conversation_identity(conversation_id, uuid)` 里，由触发器自动生成，不要改。

## 2. message

关键字段：
- `conversation_id`、`message_type`、`content`、`created_time`、`start_time`、`finish_time`
- `llm_model_id`、`llm_model_name`
- `token_count`、`input_token_count`、`output_token_count`、`first_token_time`、`ttft_ms`
- `parent_id`、`generation_group_id`、`parent_group_id`：用于串起重新生成和多版本。
- `tool_calls_json`：这条回复发出的工具调用。
- `metadata_json`：扩展信息。

`message_type` 的取值：

| 值 | 含义 |
|---|---|
| `system` | 系统提示（会话开头的冻结提示，以及注入的系统消息） |
| `user` | 用户消息。以 `Tool execution results:` 开头的是系统注入的工具结果；正文末尾可能带 `<aipp_turn_context>` 块 |
| `response` | 模型的正式回复（主要类型） |
| `reasoning` | 推理或思考内容 |
| `tool_result` | 工具执行结果 |
| `assistant` | 插件写入的回复，以及少量旧数据 |
| `agent_plan` | 原生 Agent 的计划 |
| `error` | 生成失败的错误信息 |

`metadata_json` 中常见的键：
- `origin`：消息来源，例如 `internal`、`butler_peer`、`butler_group`、`scheduled_task`、`butler_proactive`、`proactive_brief`、`assistant_prompt_update`。普通用户消息没有这个键。
- 用量：`cached_input_tokens`、`cached_read_tokens`、`cached_write_tokens`、`cache_creation_tokens`、`thought_tokens`、`usage_source`、`generation_duration_ms`、`end_reason`
- 管家：`exchange_id`、`execution_identity`、`sender_bot`、`quote`、`group_id`、`member_id`、`turn_id`
- 定时任务：`scheduled_task_id`、`scheduled_task_name`、`scheduled_run_id`、`run_conversation_id`、`final_message_id`

## 3. message_attachment

关键字段：`message_id`、`attachment_type`、`attachment_url`、`attachment_hash`、`attachment_content`、`token_count`。

`attachment_type` 的取值：1 图片、2 文本、3 PDF、4 Word、5 PowerPoint、6 Excel、7 Skill（斜杠命令调用的 Skill 快照）、9 普通文件。

图片的 `attachment_content` 通常是 base64，体积很大，查询时不要整列取出。

## 4. 其他会话级表

| 表 | 用途 |
|---|---|
| `conversation_summary` | 会话摘要（`summary`、`user_intent`、`key_outcomes`） |
| `conversation_todo` | Agent 的待办清单（`content`、`status`、`active_form`、`sort_order`） |
| `queued_conversation_message` | 回复进行中时排队的用户发送（`queue_kind`、`status`、`request_json`）。删除助手前必须先清空它 |
| `model_usage_record` | 不挂在消息上的模型用量，`purpose` 取值如 `context_compaction`、`tool_review`、`group_dispatch`，`anchor_message_id` 是关联的消息 |
| `acp_session` | 原生 Agent 的会话恢复信息，主键是 `(conversation_id, agent_kind)` |
| `office_file_ref` | 交给助手的 Office 选区引用，绑定会话并记录 SHA-256 |
| `present_choices`、`choice_project`、`choice_build`、`choice_snapshot_budget` | 方案比选的请求、候选快照和构建记录 |
| `external_channel_message_link`、`external_channel_relay_scope`、`external_channel_message_delivery`、`feishu_event_journal` | 飞书消息转发与去重 |
| `superadmin_audit_log` | SuperAdmin 每次动作的审计（动作、参数、执行前快照、是否已撤销），只读 |

## 5. 本库的其他表

- 管家、群聊、记忆、主动整理、定时任务相关的表：见 `butler.md`。
- `aipp_scan_dirty`、`aipp_scan_epoch`、`aipp_sync_apply_journal`：同步的内部表，不要写。
