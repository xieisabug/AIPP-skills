# SuperAdmin 动作参考

本文件按命名空间列出 SuperAdmin 的全部动作。参数以 `superadmin_inspect` 返回的 `args_schema` 为准，这里只列关键参数和行为差异。

表格各列的含义：

- **风险**：0 = 只读，1 = 低风险写，2 = 中风险写，3 = 高风险。
- **审核**：
  - 免审：直接执行。
  - 模型：由审核模型对照用户意图判断后执行。
  - 批准：需要用户亲自在批准卡上点允许。
- **预览**：是否支持 `dry_run: true`。
- **撤销**：能否用 `superadmin_undo` 撤销。

## 目录

- [assistant.* 助手](#assistant-助手)
- [conversation.* 会话与群聊](#conversation-会话与群聊)
- [llm.* 模型提供商与模型](#llm-模型提供商与模型)
- [mcp.* MCP 服务](#mcp-mcp-服务)
- [task.* 管家任务](#task-管家任务)
- [schedule.* 定时任务](#schedule-定时任务)

## assistant.* 助手

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `assistant.list` | 列出全部助手（ID、名称、简介、类型） | — | 0 | 免审 | — | — |
| `assistant.get` | 读取助手详情：提示词、模型绑定（`models[].id` 就是 `assistant_model_id`）、`model_configs` | `assistant_id` | 0 | 免审 | — | — |
| `assistant.create` | 新建助手 | `name`（必填）、`description`、`assistant_type`、`prompt`、`provider_id` + `model_code`（两个一起给）、`alias` | 1 | 免审 | ✓ | ✓（尚无对话/定时任务/排队消息时） |
| `assistant.update` | 只修改提交了的基础资料字段 | `assistant_id`，以及 `name` / `description` / `assistant_type` / `prompt` / `provider_id` + `model_code` / `alias` | 2 | 模型 | ✓ | ✗ |
| `assistant.copy` | 复制助手的全部配置（模型参数、MCP、Skills、工作区、提示词参数），可以同时覆盖基础资料。不复制聊天、记忆和进行中的工作 | `assistant_id`（来源助手），可选覆盖字段同 `update` | 2 | 模型 | ✓ | ✗ |
| `assistant.update_prompt` | 修改系统提示词 | `assistant_id`、`prompt` | 2 | 模型 | ✓ | ✓ |
| `assistant.update_model` | 更换模型 | `assistant_id`、`provider_id`、`model_code`、`alias` | 2 | 模型 | ✓ | ✓ |
| `assistant.patch_model_config` | 用最小改动修复模型请求参数，不更换模型、provider 或通道 | 见下方说明 | 2 | 模型 | ✓ | ✓（已被后来改过的参数不会被覆盖） |
| `assistant.get_channel_config` | 查询通道支持哪些字段、各字段的合法值、助手覆盖值、provider 默认值、最终生效值及来源 | `assistant_id` | 0 | 模型 | — | — |
| `assistant.patch_channel_config` | 修改或清除通道参数（Agent 工作目录、沙箱、审批、流式输出等） | `assistant_id`、`set`（对象）、`remove`（字段名数组） | 2 | 模型 | ✓ | ✗ |
| `assistant.patch_agent_permissions` | 扩大 Agent 权限：放宽沙箱或审批、把人工审批改成自动、改变工具审核方式、把工作目录移到更大的范围 | 同 `patch_channel_config` | 3 | **批准** | ✓ | ✗ |
| `assistant.get_mcp_config` | 查询助手的 MCP 服务和工具绑定、动态加载设置及实际生效状态 | `assistant_id` | 0 | 模型 | — | — |
| `assistant.set_mcp_mode` | 切换 MCP 加载模式 | `assistant_id`、`mode`（`dynamic` 或 `static`） | 2 | 模型 | ✓ | ✗ |
| `assistant.update_mcp_config` | 为助手启用或停用某个 MCP 服务 | `assistant_id`、`mcp_server_id`、`is_enabled` | 2 | 模型 | ✓ | ✓ |
| `assistant.get_skill_config` | 查询可用 Skills、当前的启停和优先级、`load_skill` 是否已就绪 | `assistant_id` | 0 | 模型 | — | — |
| `assistant.update_skill_config` | 启用或停用某个 Skill，可设置优先级（不传则保留原值） | `assistant_id`、`skill_identifier`（例如 `agents:managing-aipp-data`）、`is_enabled`、`priority` | 2 | 模型 | ✓ | ✓ |
| `assistant.workspace` | 管理工作区：`list` 查询，`add` 登记已被信任范围覆盖的目录，`remove` 按 `workspace_id` 撤销，`set_directory` 设置 Agent 工作目录 | `assistant_id`、`action`、`path`、`workspace_id` | 2 | 模型 | ✓ | ✗ |
| `assistant.grant_workspace` | 新增一个持久的可信目录（目录不在已有信任范围内时用这个） | `assistant_id`、`path`（绝对路径，目录必须存在） | 3 | **批准** | ✓ | ✗ |
| `assistant.reset_conversation` | 为助手重开新会话。联系人重开私聊，总管家重开主会话。旧会话归档后仍能检索，长期记忆保留；会停止旧私聊里进行中的工作并清空排队消息（在旧私聊内重开自己时不会打断当前回合） | `assistant_id` | 2 | 免审 | ✓ | ✗ |

说明：

- **`assistant_type`**：0 普通，1 多模型对比，2 工作流，3 展示，4 Agent（ACP、Claude Code、Codex 等本机智能体）。
- **`patch_model_config` 的参数**：
  - `assistant_id`、`assistant_model_id`。
  - `expected_configs`：把 `assistant.get` 返回的 `model_configs` 原样传进来。
  - `set`：要设置的参数。`temperature`、`top_p` 是数字，`max_tokens` 是正整数，`reasoning_effort` 是字符串。
  - `remove`：要删除的参数名数组，删除后不再发送该参数。
  - 把参数设成 `null` 不等于删除它，要删除请放进 `remove`。
- **普通入口不能扩大权限。** 用 `patch_channel_config` 或 `workspace` 去放宽权限会被拒绝，并提示改用 `patch_agent_permissions` 或 `grant_workspace`。用 `remove` 清除覆盖时，如果会因此继承到更宽的权限，也按同样规则判断。
- **批准卡的内容和失效条件**：批准卡会显示修改前后的权限和规范化后的路径。执行时会重新核对一遍，如果配置或路径在等待期间变了，这次批准作废。

## conversation.* 会话与群聊

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `conversation.list` | 分页列出会话，可以按标题和消息内容模糊搜索 | `page`、`page_size`（默认 20）、`conversation_kind`（不传则只列 `normal`）、`search` | 0 | 免审 | — | — |
| `conversation.get` | 读取会话信息和消息 | `conversation_id`、`include_messages`（默认 true）、`message_limit`（默认 50） | 0 | 免审 | — | — |
| `conversation.create` | 新建普通会话 | `name`、`assistant_id` | 1 | 免审 | ✓ | ✗ |
| `conversation.delete` | **永久删除**会话及其消息、附件和工具调用记录，开启同步时其他设备也删。只能删普通会话、管家任务会话和已归档私聊，不能删正在执行本次操作的会话 | `conversation_id` | 3 | 模型 + **用户批准** | ✓ | ✗ |
| `conversation.inject_system_message` | 向会话写入一条系统消息，会影响这个会话以后发给模型的上下文 | `conversation_id`、`content` | 2 | 模型 | ✓ | ✗ |
| `conversation.group_list` | 列出管家群的 ID、名称和成员 | — | 0 | 模型 | — | — |
| `conversation.group_get` | 查看某个群的名称和成员 | `group_id` | 0 | 模型 | — | — |
| `conversation.group_create` | 创建命名群 | `name`、`assistant_ids`（正整数数组）、`include_chief`（是否拉总管家进群，默认 false） | 2 | 模型 | **不支持** | ✗ |
| `conversation.group_rename` | 修改群名，成员、历史、执行上下文和群记忆都保留 | `group_id`、`name` | 2 | 模型 | ✓ | ✗ |
| `conversation.group_reset_member` | 重开群聊中指定成员的执行上下文。群公开聊天记录、该成员的历史回复和群记忆均保留；会停止该成员在群里进行中的回复，不能在当前群回复回合中重开自己 | `group_id`、`assistant_id` | 2 | 免审 | ✓ | ✗ |

说明：

- **`conversation_kind` 的常用值**：`normal`、`butler_main`、`butler_contact`、`butler_contact_archive`、`butler_task`、`butler_group`、`scheduled_run`。
- **不要用 `conversation.delete` 来换新上下文。** 想让某个助手从新上下文开始，私聊/总管家主会话用 `assistant.reset_conversation`，群内成员用 `conversation.group_reset_member`。
- **群聊目前没有加人、踢人或删群的动作。** 需要时请用户在群聊信息面板里操作。

## llm.* 模型提供商与模型

SuperAdmin 不读也不写 API Key 或其他敏感配置，返回的提供商信息里也不包含这些内容。

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `llm.list_providers` | 列出提供商（只返回安全的元数据） | — | 0 | 免审 | — | — |
| `llm.get_provider` | 查看单个提供商的详情 | `provider_id` | 0 | 免审 | — | — |
| `llm.add_provider` | 新增提供商（只建基础信息，不含 Key）。名称和 `api_type` 都相同的提供商不能重复添加 | `name`、`api_type`（与已有提供商的写法一致，例如 `openai`）、`description`、`is_official`、`is_enabled` | 1 | 模型 | ✓ | ✓（删除该提供商） |
| `llm.update_provider` | 修改提供商的名称、类型、描述或启用状态 | `provider_id`，以及其余可选字段 | 2 | 模型 | ✓ | ✓ |
| `llm.list_models` | 列出本地已保存的模型 | `provider_id`（可选） | 0 | 免审 | — | — |
| `llm.get_model` | 查看单个模型 | `model_id`，或 `provider_id` + `model_code` | 0 | 免审 | — | — |
| `llm.add_model` | 手动添加一个模型 | `provider_id`、`code`、`name`、`description`、`vision_support` / `audio_support` / `video_support`、`request_mode` | 1 | 免审 | ✓ | ✓ |
| `llm.get_models` | 用提供商已有的配置去远端拉取模型列表，并同步到本地。前提是用户已经填好 Key | `provider_id` | 2 | 模型 | ✓ | ✓（恢复同步前的列表） |

没有删除提供商或删除模型的动作。

## mcp.* MCP 服务

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `mcp.list` | 列出 MCP 服务，包括启用状态、工具数量和安全摘要 | — | 0 | 免审 | — | — |
| `mcp.get` | 查看服务详情和工具列表。环境变量和请求头只返回脱敏后的摘要 | `server_id` | 0 | 免审 | — | — |
| `mcp.toggle` | 在全局层面启用或停用服务 | `server_id`、`is_enabled` | 1 | 模型 | ✓ | ✓ |
| `mcp.add` | 新增服务，并重建动态 MCP 目录 | `name`、`transport_type`（`stdio` 或 `http`）；stdio 用 `command`、`environment_variables`；http 用 `url`、`headers`；可选 `timeout`（毫秒）、`is_long_running`、`is_enabled`、`proxy_enabled` | 2 | 模型 | ✓ | ✓（删除该服务） |
| `mcp.update` | 修改服务配置，没传的字段保持原值 | `server_id`，其余字段同 `add` | 2 | 模型 | ✓ | ✓ |

说明：

- **`environment_variables` 的格式**：纯文本，每行一个 `KEY=VALUE`。
- **`headers` 的格式**：JSON 字符串，例如 `"{\"X-Org\":\"acme\"}"`。
- **两者都按明文保存。** 令牌和密钥不要写进去，请用户在「应用与工具」里配置凭据或从保险箱引用。
- **没有删除 MCP 服务的动作。** 需要删除时，请用户在设置里操作。
- **两种启停的区别**：
  - 全局启停用 `mcp.toggle`。
  - 某个助手的启停用 `assistant.update_mcp_config`。
  - 管家会话会统一注入全部「全局启用」的服务，不受助手自己的绑定影响。

## task.* 管家任务

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `task.list` | 列出某个总管家主会话下的独立任务 | `butler_conversation_id` | 0 | 免审 | — | — |
| `task.get` | 查看独立任务的定义和结果 | `task_conversation_id` | 0 | 免审 | — | — |
| `task.cancel` | 把独立任务标为已取消 | `task_conversation_id` | 2 | 免审 | ✓ | ✓（恢复原状态） |

派独立任务请用总管家主会话的 `spawn_task_conversation`，SuperAdmin 没有派任务的动作。停止或暂停正在执行的工作，优先用管家系统提示里的工作控制工具，例如 `stop_assistant_exchange`。`task.cancel` 只改任务状态。

## schedule.* 定时任务

这组动作和 `schedule_task` 工具、定时任务窗口共用同一套服务层，校验规则和下次运行时间的计算完全一致。通过 SuperAdmin 创建的任务，结果固定发到执行助手的管家私聊。

| 动作 | 用途 | 关键参数 | 风险 | 审核 | 预览 | 撤销 |
|---|---|---|---|---|---|---|
| `schedule.list` | 列出全部任务：人话描述的时间、接下来的运行时间、执行助手、投递位置、上次结果 | — | 0 | 免审 | — | — |
| `schedule.get` | 查看任务设置、完整指令和最近 5 次运行 | `task_id` | 0 | 免审 | — | — |
| `schedule.create` | 创建任务，创建后立即生效 | `name`、`schedule`、`prompt`、`assistant`（助手名称或 ID）都必填；可选 `deliver`、`ends_at`、`max_runs`、`missed` | 2 | 模型 | ✓（预览会返回 `next_runs`） | ✓（按名称找到任务并删除） |
| `schedule.update` | 修改任务；改了时间会重新计算下次运行 | `task_id`，以及 `name`、`schedule`、`prompt`、`assistant`、`deliver`、`ends_at`、`max_runs`、`missed`、`enabled` 中要改的项 | 2 | 模型 | ✓ | ✓（恢复修改前的设置） |
| `schedule.run_now` | 立即运行一次，计划时间不变 | `task_id` | 2 | 模型 | ✓ | ✗ |
| `schedule.delete` | 永久删除任务和它的运行记录 | `task_id` | 3 | **批准** | ✓ | ✓（按快照重建，ID 会变，运行记录不恢复） |

`schedule_task` 和 `schedule.*` 怎么选：

- 都能用的操作，按下面选：

  | 操作 | 推荐用 | 原因 |
  |---|---|---|
  | 创建、修改 | `schedule_task` 或 `schedule.create` / `schedule.update` | `schedule_task` 对话里最顺手；需要先预览时间、或希望能撤销时，用 `schedule.create` / `schedule.update` |
  | 删除 | `schedule.delete` | 有用户批准卡，也能撤销 |

- 只有 `schedule_task` 能做的：
  - 用 `deliver_to: "this_conversation"` 把结果发回当前会话；
  - `pause` / `resume`；
  - 用 `runs` 查看最多 50 条运行记录；
  - 用 `decide` 裁决定时任务运行时被拦下的操作。
