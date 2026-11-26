# 常见任务步骤

下面每个步骤都假设你已经按 SKILL.md 的标准流程做过 `superadmin_inspect` 并读过现状。示例里的 ID 都是占位，实际值要从 list / get 的结果里取。

## 目录

1. [新建助手并配置模型、MCP、Skills](#1-新建助手并配置模型mcpskills)
2. [复制助手](#2-复制助手)
3. [换模型 / 修复模型参数错误](#3-换模型--修复模型参数错误)
4. [调整通道参数与 Agent 权限](#4-调整通道参数与-agent-权限)
5. [给助手授权工作区](#5-给助手授权工作区)
6. [新增模型提供商](#6-新增模型提供商)
7. [新增或启停 MCP 服务](#7-新增或启停-mcp-服务)
8. [群聊：建群、改名、查成员](#8-群聊建群改名查成员)
9. [重开会话](#9-重开会话)
10. [定时任务：创建、修改、暂停、立即运行、删除](#10-定时任务创建修改暂停立即运行删除)
11. [查找并撤销误操作](#11-查找并撤销误操作)
12. [排查问题时去哪看](#12-排查问题时去哪看)

## 1. 新建助手并配置模型、MCP、Skills

1. **选模型**：用 `llm.list_providers` 选提供商，再用 `llm.list_models` 传 `provider_id`，拿到 `code`。
2. **预览**：先带 `dry_run: true` 调用 `assistant.create`。
   ```json
   {"action_id":"assistant.create","dry_run":true,"args":{
     "name":"周报助手","description":"整理每周工作周报",
     "prompt":"你负责……","provider_id":3,"model_code":"deepseek-chat"}}
   ```
3. **创建**：去掉 `dry_run` 再执行一次，从返回值里记下 `assistant_id`。
4. **调整 MCP**：新助手默认是动态 MCP。先用 `assistant.get_mcp_config` 看 `available_servers`，再只对需要和默认不同的服务调用 `assistant.update_mcp_config`。要固定使用某几个服务，就用 `assistant.set_mcp_mode` 设成 `static`，再逐个启用。
5. **调整 Skills**：新助手默认启用创建时发现的全部 `.agents` Skills。先用 `assistant.get_skill_config` 拿到 `available_skills[].identifier`，再对不需要的调用 `assistant.update_skill_config`，传 `is_enabled: false`。
6. **核对并告诉用户**：用 `assistant.get` 回读一遍，然后告诉用户。这个助手在管家联系人列表里出现，用户就可以和它私聊。

步骤 4 和 5 的多项修改可以放进同一个 `superadmin_batch`。`assistant_id` 要先拿到，所以创建和绑定要分成两次调用。

## 2. 复制助手

1. 用 `assistant.list` 找到来源助手的 ID。
2. 调用 `assistant.copy`，`assistant_id` 填来源助手的 ID，同时可以覆盖 `name`、`prompt` 等字段。复制会保留来源的模型参数、MCP、Skills 和工作区，不套用新建时的默认值。
3. 复制没法撤销。复制错了，请用户在设置里删掉副本。

## 3. 换模型 / 修复模型参数错误

- **换模型**：调用 `assistant.update_model`，传 `assistant_id`、`provider_id`、`model_code`。可以撤销。没有用户的明确要求，不要替用户换模型、换 provider 或换通道。
- **修复「参数不支持 / 参数超范围」这类错误**：
  1. 用 `assistant.get` 读出 `models[].id`（也就是 `assistant_model_id`）和 `model_configs`。
  2. 调用 `assistant.patch_model_config`：
     ```json
     {"action_id":"assistant.patch_model_config","dry_run":true,"args":{
       "assistant_id":12,"assistant_model_id":34,
       "expected_configs":[ /* assistant.get 返回的 model_configs 原样放这里 */ ],
       "set":{"max_tokens":8192},"remove":["top_p"]}}
     ```
  3. 预览没问题后再执行。每次只改报错里明确指出的那个参数。修复后不会自动重跑，需要按系统提示的「错误与修复」规则续接原来的工作。

## 4. 调整通道参数与 Agent 权限

1. 先调用 `assistant.get_channel_config`，看当前通道支持哪些字段、各字段的合法值和最终生效值。没在这里列出的字段不要写。
2. **普通修改或收紧权限**：调用 `assistant.patch_channel_config`，`set` 填要改的值，`remove` 填要恢复继承的字段名。
3. **扩大权限**：调用 `assistant.patch_agent_permissions`，参数结构和上一步相同。扩大权限包括放宽沙箱或审批、把人工审批改成自动、改变工具审核方式、把工作目录改到更大的范围。
   - 先用 `dry_run: true` 预览。
   - 再正式调用。用户会看到修改前后的对比，需要亲自批准。
   - 如果用户拒绝或超时，不保存，并如实告诉用户。
4. 保存后从下一次请求开始生效，当前正在运行的回合不受影响。

## 5. 给助手授权工作区

1. 调用 `assistant.workspace`，传 `action: "list"`，看已经登记的目录和当前生效的工作目录。
2. 按目标目录的情况选动作：
   - **目录已经在信任范围内**：调用 `assistant.workspace`，传 `action: "add"` 和 `path`。
   - **目录是新的信任范围**：调用 `assistant.grant_workspace`，传 `assistant_id` 和 `path`。先预览，再正式调用触发用户批准。路径必须是存在的绝对路径。
3. **改 Agent 工作目录**：调用 `assistant.workspace`，传 `action: "set_directory"`。如果新目录扩大了访问范围，会提示改用 `patch_agent_permissions`。
4. **移除工作区**：调用 `assistant.workspace`，传 `action: "remove"` 和 `workspace_id`。如果要移除的正是当前工作目录，先用 `set_directory` 换到别的目录。

工作区只给 AIPP 内置的文件工具授予路径信任，不会改变 Codex 等原生 Agent 的沙箱设置。

## 6. 新增模型提供商

1. 调用 `llm.list_providers`，看已有提供商的 `api_type` 是怎么写的，避免重复添加。
2. 调用 `llm.add_provider`，传 `name` 和 `api_type`。这一步只建基础信息。
3. **API Key 和 Base URL 由用户填写。** 请用户到「设置 → 模型」里，找到这个提供商，填写 Key 或从保险箱选择。不要让用户把 Key 发给你，也不要去改数据库。
4. 用户填好后，调用 `llm.get_models` 从远端同步模型列表。如果远端拉不到列表，就用 `llm.add_model` 手动添加。
5. 再按第 3 节，把需要的助手切换到新模型。

## 7. 新增或启停 MCP 服务

- **新增 stdio 服务**：
  ```json
  {"action_id":"mcp.add","dry_run":true,"args":{
    "name":"filesystem","transport_type":"stdio",
    "command":"npx -y @modelcontextprotocol/server-filesystem D:/notes",
    "environment_variables":"LOG_LEVEL=info"}}
  ```
- **新增 http 服务**：传 `transport_type: "http"`、`url`，需要时再加 `headers`（JSON 字符串）。
- 令牌和密钥都不要写进 `environment_variables` 或 `headers`，请用户在「应用与工具」里配置凭据。
- 新增后用 `mcp.get` 确认工具列表已经出来。看不到工具时，告诉用户去设置页检查连接。
- **全局启停**：用 `mcp.toggle`。
- **某个助手的启停**：用 `assistant.update_mcp_config`。

## 8. 群聊：建群、改名、查成员

1. 用 `assistant.list` 拿到成员的 ID。
2. 调用 `conversation.group_create`：
   ```json
   {"action_id":"conversation.group_create","args":{"name":"产品评审","assistant_ids":[5,8,11],"include_chief":true}}
   ```
   这个动作不支持预览，也没法撤销，调用前先向用户确认群名和成员。
3. **改名**：调用 `conversation.group_rename`，传 `group_id` 和 `name`。有重名的群时，先用 `conversation.group_list` 按 ID 区分。
4. **查成员**：调用 `conversation.group_get`，传 `group_id`。
5. **加人、踢人、删群**：没有对应的动作，请用户在群聊信息面板里操作。

## 9. 重开会话

- **私聊或总管家主会话**：调用 `assistant.reset_conversation`，传 `assistant_id`。
  - **对联系人助手**：重开私聊。旧私聊会归档，里面进行中的工作会停止，排队消息会清空（若助手在自己的旧私聊内调用重开自己，当前回合正常收尾，后续消息进入新私聊）。
  - **对总管家**：重开主会话。
  - 不论哪种，长期记忆都保留，归档的会话也仍能检索到。
- **群聊中某位成员的上下文**：先用 `conversation.group_list` / `conversation.group_get` 确认 `group_id` 和该成员的 `assistant_id`，再调用 `conversation.group_reset_member`，传 `group_id` 和 `assistant_id`。
  - 群公开聊天记录、该成员的历史回复和群记忆均保留；该成员仍可通过 `read_group_history` 查入群后的历史消息，但后续群发言会从全新的执行上下文开始。
  - 会停止该成员在群里进行中的回复；不能在当前群回复回合里重开自己（需由其他成员或在私聊中操作）。
- 这两个动作都没法撤销，先预览，并告诉用户会停掉哪些正在进行的工作。
- 不要用 `conversation.delete` 来代替它们，那个动作是永久删除。

## 10. 定时任务：创建、修改、暂停、立即运行、删除

- **创建**：最常用 `schedule_task` 的 `create`。如果想先看看下几次的运行时间，就用 `schedule.create` 带 `dry_run: true` 预览。创建后把 `schedule_text` 和 `next_runs` 告诉用户。
  - 执行助手必须是绑定了 API 模型的普通助手（`assistant_type = 0`）。
  - 任务名称要唯一，`schedule.create` 的撤销是按名称找任务的。
  - 指令怎么写见 `references/schedule.md` 的「指令写法」。
- **修改**：用 `schedule_task` 的 `update`，或者 `schedule.update`（可以撤销）。改了时间会从现在起重新计算下次运行。
- **暂停 / 恢复**：用 `schedule_task` 的 `pause` / `resume`，或者 `schedule.update` 传 `enabled: false/true`。恢复后不会补跑暂停期间错过的时段。
- **立即运行**：用 `schedule.run_now` 或 `schedule_task` 的 `run_now`，不影响原来的计划时间。之后用 `schedule_task` 的 `runs` 查看结果。
- **删除**：调用 `schedule.delete`。先预览，再正式调用，由用户批准。删错了可以用 `superadmin_undo` 按快照重建，但新任务的 ID 会变，运行记录不会恢复。
- **查运行情况**：用 `schedule_task` 的 `get` 看最近 5 次，用 `runs` 看更多。每次运行都有 `status`、`reason`、`summary`。要原样展示某次运行的产出，用 `preview_message` 并传 `work_ref: scheduled_run:<run_id>`。

## 11. 查找并撤销误操作

1. 调用 `superadmin_audit_query`，传 `undoable_only: true`。也可以加 `domain` 或 `action_id` 缩小范围。从结果里找到对应的 `audit_id`。返回的参数和结果都是截断后的预览。
2. 调用 `superadmin_undo`，传 `audit_id` 和 `reason`。
3. 用对应的 get 动作回读，确认已经恢复，然后告诉用户。
4. 不能撤销的动作，只能用之前记下的原值手动改回去。没记原值时，如实告诉用户。

## 12. 排查问题时去哪看

| 现象 | 去哪看 |
|---|---|
| 某次管理操作失败了 | 看 `superadmin_execute` 返回的 `error`；或者用 `superadmin_audit_query` 并且不传 `success_only`，在结果里找失败记录 |
| 定时任务没运行或失败 | 用 `schedule_task` 的 `runs` 看 `reason`。连续失败 5 次会自动暂停，修好后用 `resume` 或 `schedule.update` 传 `enabled: true` 恢复 |
| 工具调用被审核拦下了 | 审核结论在那条工具调用的结果里。要统计历史上的审核记录，用 `managing-aipp-data` 只读查询 `tool_review_log` |
| 模型调用报错 | 按系统提示的「错误与修复」处理。参数类错误按本文第 3 节修复 |
| 配置改了但没生效 | 已有的管家会话还在用旧的系统提示和工具，请用户在那个会话里发送 `/reload` |
