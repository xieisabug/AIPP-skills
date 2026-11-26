---
name: running-aipp-butler
description: 管家模式下用 SuperAdmin 工具（superadmin_catalog/inspect/execute/batch/undo/audit_query）和 schedule_task 运营 AIPP：新建、复制助手，修改提示词，换模型、修模型参数，配 MCP、绑 Skill，授权工作区，放宽 Agent 权限，新增模型提供商和 MCP 服务，建群、改群名，重开会话，创建、修改、立即运行、删除定时任务，查询审计、撤销误操作。总管家、联系人、群成员或管家任务需要查看或修改 AIPP 配置时使用。
metadata:
  author: Xieisabug
  version: "2.1.0"
  aipp-version: "1.6.6"
---

# 运营 AIPP（管家模式）

本 skill 说明管家怎样用 SuperAdmin 与 `schedule_task` 管理 AIPP 本身：助手、模型、MCP、Skills、会话、群聊、定时任务和工作区权限。协作、派工、交付和进度上报的规则已经写在管家系统提示里，这里不再重复。

**可用范围**：SuperAdmin 工具只在管家会话里能调用，包括总管家主会话、联系人私聊、管家任务和群成员会话，也包括管家模式创建的定时任务运行。普通聊天调用会报错。

**参考文件**：用 `load_skill` 读取，`command` 填 `running-aipp-butler`，`source_type` 填 `agents`，`file` 填相对路径，例如 `references/actions.md`。原生 Agent 直接读本 skill 目录下的文件。

| 文件 | 内容 |
|---|---|
| `references/actions.md` | 全部 action：用途、关键参数、审核级别、dry_run、能否撤销 |
| `references/recipes.md` | 常见任务的完整调用步骤 |
| `references/schedule.md` | 定时任务时间写法、投递规则、无人值守限制 |

## 1. 工具总览

| 工具 | 什么时候用 | 参数要点 |
|---|---|---|
| `superadmin_catalog` | 不知道有哪些动作，或想按关键词找动作 | `query`（支持空格分隔多词）、`domain`（assistant / conversation / llm / mcp / task / schedule）、`tag`（read / write / reset / context 等）、`risk_level`（0–3）、`limit`（默认 20，最多 100）、`cursor` |
| `superadmin_inspect` | 调用前确认参数结构、风险、是否要批准、能否预览 | `action_id` |
| `superadmin_execute` | 执行单个动作 | `action_id`、`args`（对象）、`dry_run`、`reason`（写进审计） |
| `superadmin_batch` | 按顺序执行多个动作 | `actions: [{action_id, args, reason}]`、`dry_run`、`stop_on_error`（默认 true）。后一步不能引用前一步的结果，需要上一步返回的 ID 时要分开调用 |
| `superadmin_audit_query` | 查自己做过的管理操作、找可撤销项、确认失败原因 | `action_id`、`domain`、`success_only`、`undoable_only`、`limit`、`offset` |
| `superadmin_undo` | 撤销一条已成功的动作 | `audit_id`（来自 execute 返回值或审计查询）、`reason` |
| `schedule_task` | 定时任务的日常管理：create / list / get / runs / update / pause / resume / run_now / delete / decide | 用法见系统提示的「定时任务」和 `references/schedule.md` |

每次 execute 都会写一条审计记录，返回 `audit_id`。只有 risk_level > 0 的写操作才会保存修改前的快照，撤销靠的就是这份快照。

## 2. 标准流程

1. **找动作**：用 `superadmin_catalog` 按 domain 或关键词搜索。动作名已经知道就跳过这一步。
2. **看参数**：对每个要用的写动作，先调用一次 `superadmin_inspect`，确认 `args_schema`、`requires_approval`、`supports_dry_run`。不要凭记忆拼参数。
3. **读现状**：先用对应的 list / get 动作读出当前值，例如 `assistant.get`、`assistant.get_mcp_config`、`assistant.get_channel_config`、`schedule.get`。记下修改前的值，没有撤销支持的动作只能靠它手工恢复。
4. **预览**：支持预览的写动作，先用 `dry_run: true` 调用一次，核对返回的 `would_*` 内容。
5. **执行**：去掉 `dry_run` 再调用，`reason` 写一句话，说明用户要求了什么。
6. **回读**：再调用一次 get，确认已经生效。
7. **告诉用户**：说清改了什么、改之前是什么、能不能撤销。如果改动要等新会话或 `/reload` 才生效，也告诉用户。

ID 一律从 list 或 get 的结果里取，不要猜。助手重名、群重名时用 ID 区分。

## 3. 审核与用户批准

管家模式下，每次工具调用都按下面三种情况之一处理：

| 情况 | 涉及的动作 | 结果 |
|---|---|---|
| 免审核 | 大部分 list / get，加上 `assistant.create`、`assistant.reset_conversation`、`conversation.create`、`conversation.group_reset_member`、`llm.add_model`、`task.*` | 直接执行 |
| 模型审核 | 其余写动作，也包括 `assistant.get_channel_config`、`conversation.group_list` 这类不在免审名单里的只读动作 | 审核模型对照用户意图判断，通过才执行 |
| 用户批准 | `assistant.patch_agent_permissions`、`assistant.grant_workspace`、`schedule.delete`、`conversation.delete` | 先过模型审核，再弹出批准卡，用户亲自点允许才执行 |

需要用户批准的动作：

- 先用 `dry_run: true` 预览，再用正式调用请求批准。用户会看到批准卡，上面列出具体动作、完整参数和操作对象。
- 一次批准只对这一次调用有效，5 分钟后失效。等待期间如果用户的要求、工作目标、目标资源或参数变了，批准作废，要重新请求。
- **不要伪造批准。** 不要在参数或 `reason` 里写「用户已同意」，也不要声称已经批准。程序只认用户在批准卡上的操作。用户拒绝或超时后，如实说明，不要换别的动作绕过去。
- 在 `superadmin_batch` 里，每个需要批准的动作都会单独弹卡。
- 定时任务运行时没有人在场，这类动作会被直接拒绝。不要把它们写进定时任务的指令里。

## 4. 撤销与审计

- 可以撤销的动作：`assistant.create`（仅限新助手还没有任何对话、定时任务或排队消息时，撤销会删除它）、`assistant.update_prompt`、`update_model`、`patch_model_config`、`update_mcp_config`、`update_skill_config`、`llm.add_provider`、`update_provider`、`add_model`、`get_models`、`mcp.add`、`update`、`toggle`、`task.cancel`、`schedule.create`、`update`、`delete`。
- 不能撤销的动作：`assistant.update`、`copy`、`patch_channel_config`、`set_mcp_mode`、`workspace`、`grant_workspace`、`patch_agent_permissions`、`reset_conversation`，`conversation.create`、`delete`、`inject_system_message`、`group_*`，以及 `schedule.run_now`。
  - 用这些动作前先记下原值。
  - 改提示词和模型时，优先用可以撤销的 `update_prompt` 和 `update_model`，不用 `assistant.update`。
- 撤销步骤：
  1. 用 `superadmin_audit_query` 加 `undoable_only: true` 找到要撤销的记录。
  2. 用 `superadmin_undo` 加 `audit_id` 撤销。
  - 同一条记录只能撤销一次。
  - 被后来改动覆盖过的参数，撤销时会拒绝覆盖。
- 撤销 `schedule.delete` 会按快照重建任务，新任务的 ID 和原来不同，运行记录不会恢复。撤销 `schedule.create` 按任务名称查找要删的任务，所以任务名称要唯一。
- `superadmin_audit_query` 只查 SuperAdmin 动作的记录。普通工具的审核记录、定时任务的运行日志不在里面：定时任务用 `schedule_task` 的 `runs` / `get` 查看，其余的见第 7 节。

## 5. 容易出错的地方

- **`conversation.delete` 是永久删除**，不可撤销，每次都要用户批准；开启同步时其他设备也会删除。
  - 只在用户明确要求删除某个具体会话时才用。
  - 只能删除普通会话、管家任务会话和已归档的私聊。总管家主会话、助手当前私聊、群和群成员会话、定时任务运行会话都会被拒绝，也不能删除正在执行这次操作的会话。
  - 用户只是想换个新上下文，私聊或总管家主会话用 `assistant.reset_conversation`（归档旧私聊，长期记忆保留），群内某位成员用 `conversation.group_reset_member`（保留群消息和群记忆）。
- **派独立任务**用总管家主会话的 `spawn_task_conversation`，请其他助手协作用 `message_bot`；SuperAdmin 的 `task.*` 只有查看和取消。
- **密钥不经过 SuperAdmin。**
  - `llm.*` 不读也不写 API Key。新增提供商后，请用户在「设置 → 模型」里填写 Key，或者从保险箱选择。
  - `mcp.add` / `mcp.update` 的 `headers` 和 `environment_variables` 会以明文保存，不要把令牌写进去，请用户在「应用与工具」里配置凭据。
  - 在 SuperAdmin 里写 `vault://` 引用不算用户确认，实际请求时会被拒绝。
- **没有删除助手、删除 MCP 服务、删除提供商的动作。** 需要删除时，告诉用户到对应设置页操作，不要去改数据库。
- **定时任务的执行助手**只能是绑定了 API 模型的普通助手（`assistant_type = 0`）。本机智能体助手（类型 4，例如 Claude Code、Codex）会被拒绝。
- **删除定时任务**用 `schedule.delete`：它有用户批准卡，也能撤销。`schedule_task` 的 delete 不能直接删除，会提示改用 `schedule.delete`。用户只是想先停下来，用 `pause`。
- **配置在什么时候生效**：保存后，下一次请求会读取新配置，正在运行的回合不会被打断。已经存在的管家会话会继续使用当时的系统提示，需要用户在那个会话里发送 `/reload`，新的提示词、工具和 Skills 才会生效。
- **新建助手的默认值**：默认使用动态 MCP，并启用创建时在 `~/.agents/skills` 里发现的全部 Skills。只需要改和默认值不一样的地方。复制助手会完整保留来源助手的配置，不套用这些默认值。

## 6. 常见任务（步骤见 `references/recipes.md`）

- 新建助手并配置模型、MCP、Skills
- 复制助手后改名、改提示词
- 换模型；修复「参数不支持」这类模型请求错误
- 查看和修改通道参数（Agent 工作目录、沙箱、审批、流式输出）
- 给助手增加可信工作区；放宽 Agent 权限
- 新增模型提供商并同步模型列表；新增或启停 MCP 服务
- 建群、改群名、查群成员
- 为某个助手重开私聊、总管家主会话，或群聊成员的执行上下文
- 定时任务：创建、修改时间或指令、暂停、立即运行、删除、查运行记录
- 查找并撤销误操作

## 7. 定时任务速查

`schedule` 是一个字符串，按本机时区解释。完整语法见 `references/schedule.md`。

| 类型 | 例子 |
|---|---|
| 一次性 | `2026-12-01 09:00`、`2026-12-01T09:00+08:00`、`in 30m`、`in 2h` |
| 固定间隔 | `every 30m`、`every 2h`、`every 1d at 09:00`、`every 1w at 16:00`（固定在创建当天的星期几） |
| cron（分 时 日 月 周） | `0 9 * * 1-5`（工作日 9 点）、`0 16 * * 4`（每周四 16 点）、`0 9 1 * *`（每月 1 号）、`@daily` |

定时任务运行时没有人值守，要遵守这些限制：

- **指令必须自包含。** 每次运行都在一个新会话里开始，看不到当前聊天。指令里要写清背景、用户偏好、数据来源、要输出什么、什么情况值得通知用户、什么时候算完成。
- **不会挂起等人。**
  - 运行中不能向用户提问，也不能弹出选项让用户选。
  - 自动审核没通过的操作会交给总管家裁决，没有裁决就按拒绝处理。
  - 指令里不要依赖「到时候问用户」。
- **直接拒绝的操作**：`rm` 或其他删除类命令，以及需要用户批准的 SuperAdmin 动作。指令里写的这类步骤会失败，最终回复会说明需要用户亲自处理哪一步。
- 运行中只能查看任务、暂停或修改正在运行的这个任务本身，不能创建、删除、恢复、立即运行任何任务。
- 任务只在创建它的设备上运行，不参与跨设备同步。

## 8. 什么时候改用 managing-aipp-data

SuperAdmin 能做的事一律用 SuperAdmin：它有校验、审计、撤销，也有批准边界。下面这些情况 SuperAdmin 做不到，才改用 `managing-aipp-data` skill：

- 统计分析：token 用量、消息检索、工具调用失败统计、工具审核记录（`tool_review_log`）。
- 没有对应动作的配置：全局功能设置（`feature_config`、`system_config`）、插件配置和插件数据、Artifact 收藏。用 SQL 改了这些配置以后，要重启 AIPP 才会生效。
- 只读排查：看某张表的实际内容，确认某个状态。

即使改用数据库 skill，也**不要碰**保险箱和密钥表、`sync.db`、同步身份字段，不要直接 `DELETE` 会话或助手，也不要绕过上面讲的批准边界。删除助手、MCP 服务、提供商，以及填写 API Key，都请用户在设置界面里操作。
