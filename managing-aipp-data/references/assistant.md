# assistant.db：助手

完整字段用 `schema assistant <表>` 查看。助手配置的修改优先走 SuperAdmin 的 `assistant.*` 动作（见 `running-aipp-butler`）。这些表都会同步到用户的其他设备。

## assistant

- `id`、`name`、`description`、`created_time`
- `assistant_type`：0 是普通对话助手，1 是多模型对比，2 是工作流，3 是展示，4 是 Agent 助手（ACP、Claude Code、Codex、Pi、Cursor 等原生通道）。其他值一般来自插件注册的助手类型。
- 1 号助手是「快速使用助手」。删除其他助手时，它们的会话会改挂到 1 号上，所以不要删除或改动 1 号助手的 id。

## 模型与参数

| 表 | 用途 |
|---|---|
| `assistant_model` | 助手用的模型：`provider_id`（对应 llm.db 的 `llm_provider.id`）、`model_code`、`alias`。`provider_id=0` 表示已解绑 |
| `assistant_model_config` | 键值参数：`name`、`value`、`value_type`（`float` / `number` / `boolean` / `string`） |
| `assistant_prompt` | 助手提示词（`prompt`） |
| `assistant_prompt_param` | 提示词里的参数：`param_name`、`param_type`、`param_value` |

`assistant_model_config.name` 常见的取值：
- 采样：`temperature`、`top_p`、`max_tokens`、`stream`、`reasoning_effort`
- 工具：`tool_review_mode`（工具审核方式，如 `auto_model`）、`use_native_toolcall`、`dynamic_mcp_loading_enabled`、`mcp_loading_mode_explicit`
- 原生 Agent：`acp_working_directory`、`acp_additional_args`、`acp_env_vars`、`codex_sandbox`、`codex_approval_policy`、`codex_approvals_reviewer`、`pi_approval`、`kiro_autopilot`、`antigravity_mode`、`claude_effort`

Agent 的工作目录、沙箱和审批类参数决定文件信任和权限范围，只能用 SuperAdmin 的 `assistant.patch_agent_permissions` 修改，这个动作需要用户批准。

## MCP 与 Skill 绑定

| 表 | 用途 |
|---|---|
| `assistant_mcp_config` | 助手启用的 MCP 服务器（`mcp_server_id` 对应 mcp.db），`is_enabled` |
| `assistant_mcp_tool_config` | 单个工具的开关和是否自动运行：`mcp_tool_id` 对应 `mcp_server_tool.id`，另有 `is_enabled`、`is_auto_run` |
| `assistant_skill_config` | 绑定的 Skill：`skill_identifier`（形如 `agents:<目录名>`、`agent_plugin:<包>/<skill>`）、`is_enabled`、`priority` |

在管家模式下，所有助手都按总管家的权限运行，不读这些绑定。绑定只影响普通聊天。

## 其他

| 表 | 用途 |
|---|---|
| `assistant_workspace` | 助手的可信工作区路径（`path`）。扩大范围要用 SuperAdmin `assistant.grant_workspace`，需要用户批准 |
| `assistant_appearance` | 助手的自定义形象（`value` 是 JSON） |
| `assistant_summary` | 自动生成的助手简介与标签，供管家挑选助手用 |
