# conversation.db：管家、群聊、记忆、主动整理、定时任务

目录
1. 管家会话的组织方式
2. 任务与协作
3. 群聊
4. 长期记忆
5. 主动整理
6. 定时任务
7. 交互与读取位置

这些表全部只用于查询分析，不要直接写入，原因见 `hazards.md` 第 6 节。改配置时用 SuperAdmin 或应用里的管家功能。完整字段用 `schema conversation <表>` 查看。

---

## 1. 管家会话的组织方式

- `butler_main_state(slot, butler_conversation_id)`：当前的总管家主会话。旧的主会话仍然是 `butler_main`，只是不再被这里指向。
- 联系人私聊：`conversation_kind='butler_contact'`，每个助手只有一条；重开新会话后旧的那条变成 `butler_contact_archive`。
- `butler_goal`、`butler_goal_turn`、`butler_goal_question`、`butler_goal_stale_message`：会话的工作目标、对应轮次、提问和失效消息。

## 2. 任务与协作

| 表 | 用途 |
|---|---|
| `butler_task_definition` | 总管家派发的任务：`task_conversation_id`、`title`、`goal`、`executor_assistant_id`、交付方式、临时可信路径和临时 Skill |
| `butler_task_result` | 任务的结果 |
| `butler_task_link`、`butler_task_control` | 任务的关联与控制（暂停、停止） |
| `butler_task_question_answer` | 任务里的提问与作答 |
| `butler_peer_exchange`、`butler_peer_post`、`butler_peer_stop` | 助手之间的协作请求、回送和停止。按工作链有层数和预算的限制 |
| `butler_work_followup`、`butler_work_stop` | 续接与停止某项工作 |
| `butler_interaction_event`、`butler_file_preview` | 简洁聊天里展示的问答、文件预览等交互记录 |

任务会话本身的状态写在 `conversation.butler_task_status` 上。

## 3. 群聊

| 表 | 用途 |
|---|---|
| `butler_chat_group` | 群，`id` 等于群会话的 `conversation.id`，`seq` 是群内消息序号的水位 |
| `butler_chat_group_member` | 成员：`assistant_id`、`name`、`conversation_id`（该成员在本群的执行会话）、`joined_after`、`delivered_through`、`active` |
| `butler_chat_group_message` | 群里公开的发言：`seq`、`sender_member`、`sender_name`、`kind`（`message` / `notice` / `error`）、`body`、`reply_to`、`route_state` |
| `butler_chat_group_turn` | 成员的执行轮次 |
| `butler_group_position`、`butler_read_group_reply`、`butler_group_interaction` | 读取位置与群内交互 |

查群聊记录时用 `butler_chat_group_message` 按 `seq` 排序，不要用成员执行会话里的 `message`，那里是每个成员看到的输入。

## 4. 长期记忆

`butler_memory` 的关键字段：
- `content`：最多 300 字。
- `scope_type`：`global`、`assistant`（私有，`scope_id` 是助手 ID）或 `group`（`scope_id` 是群 ID）。
- 其他：`author_assistant_id`、`source_message_id`、`revision`、`origin`。

删除聊天时记忆保留；删群时删除群记忆；删助手时删除它的私有记忆。修改记忆走管家对话里的 `butler_memory` 工具，或者联系人资料的「记忆」页。

## 5. 主动整理

`butler_proactive_*`：
- `cursor`：巡检水位线。
- `run`：每次运行。
- `item`：跟踪事项。`kind` 取值为 `open_loop`、`milestone`、`prep_topic`、`proposal`；另有 `status`、`event_date`、`next_check_at` 等字段。
- `delivery_queue`：简报的投递队列。
- `wake_retry`、`memory_change`、`acceptance`、`evidence`、`source`：唤醒重试、记忆变更、建议采纳、证据和来源。

## 6. 定时任务

`scheduled_task` 的关键字段：
- `name`、`is_enabled`、`assistant_id`（执行助手）、`task_prompt`（自包含指令）
- `schedule_expr`：当前使用的调度表达式，按本机时区解释。支持三种写法：
  - ISO 时间或相对时间；
  - `every ...`；
  - 5 段 cron。

  `schedule_type`、`interval_*`、`week_days` 等是旧字段。
- `next_run_at`、`last_run_at`、`run_count`、`max_runs`、`ends_at`
- `deliver_policy`：`always`、`if_needed` 或 `never`。
- `deliver_to`：`owner_chat`（执行助手的私聊）、`conversation`（配合 `deliver_conversation_id`）或 `run_conversation`。
- `missed_policy`：`run_once` 或 `skip`。
- `consecutive_failures`、`paused_reason`：连续失败次数，以及被暂停的原因。
- `butler_mode`、`butler_conversation_id`、`created_in_conversation_id`

`scheduled_task_run` 每次运行一行：
- `status` 取值为 `running`、`success`、`failed`、`missed`、`delivered`、`quiet`、`skipped`、`cancelled`；
- `conversation_id` 是隐藏的 `scheduled_run` 会话；
- 还有 `final_message_id`、`delivered_message_id`、`error_message`、`delivery_error`。

`scheduled_task_log`、`scheduled_task_run_outcome` 记录运行日志和结果投递。

创建、修改、立即运行、删除定时任务，都只能用 `schedule_task` 工具或 SuperAdmin 的 `schedule.*`。

## 7. 交互与读取位置

`butler_read_reply`、`butler_read_group_reply` 记录私聊和群聊里助手对回复的读取位置。它们是投递的幂等依据，只读。
