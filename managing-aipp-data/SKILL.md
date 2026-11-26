---
name: managing-aipp-data
description: 直接读取和修复 AIPP（当前桌面程序）在本机的 SQLite 数据，包括定位数据库文件、查看真实表结构、只读查询统计、导出，以及先备份再做的受控修改。当用户要统计对话、消息或 token 用量，查找或导出历史记录，排查工具调用失败，查看或修改 feature_config 这类界面没有入口的配置，读写插件或 Artifact 的私有数据库，或者批量修复数据时使用。助手、模型、MCP、Skills、会话、群聊、定时任务的配置改动先用 SuperAdmin（见 running-aipp-butler）。
metadata:
  author: Xieisabug
  version: "2.0.0"
  aipp-version: "1.6.6"
---

# 管理 AIPP 本机数据

AIPP 的数据全部存在本机 SQLite 里，按功能分成多个库。本 skill 提供一个零依赖脚本 `scripts/aipp-db.mjs`，用来定位数据库、读取真实表结构、只读查询、备份，以及带备份的写入。

## 1. 先选对入口

| 用户要做的事 | 用什么 |
|---|---|
| 新建或修改助手、模型、MCP、Skills、会话、群聊、定时任务 | SuperAdmin 工具（`superadmin_catalog` → `superadmin_inspect` → `superadmin_execute`），见 `running-aipp-butler` skill。有审计、可撤销、按需走用户批准 |
| 删除会话、助手、模型提供商、MCP | 应用界面。SuperAdmin 只有删除会话的 `conversation.delete`（需用户批准），没有删除助手、提供商、MCP 的动作。不要自己写 `DELETE`，原因见红线 |
| 统计、检索、导出、排查问题 | 本 skill，只读查询 |
| `feature_config`/`system_config`、插件数据、Artifact 数据、`artifacts_collection` | 本 skill，按「写入流程」操作 |
| 保险箱、API Key、同步内部数据 | 不碰，引导用户到设置页处理 |

## 2. 运行脚本

- 运行时：优先用 Bun。PATH 里没有 `bun` 时，用 AIPP 自带的 `<数据目录>/bun/bin/bun`（Windows 是 `bun.exe`）。也可以用 Node 22.13 及以上版本运行。
- 非原生 Agent 用 `execute_bash`（`aipp:operation`）运行。脚本的绝对路径是 `load_skill` 返回的 `skill_dir` 加上 `scripts/aipp-db.mjs`。原生 Agent 直接运行本 skill 目录下的脚本。
- 所有输出都是 JSON 或 SQL 文本。出错时退出码不为 0，错误信息写在 stderr。

```bash
bun aipp-db.mjs paths                                   # 数据目录、各库是否存在及大小、插件/Artifact 库、自带 Bun 位置
bun aipp-db.mjs tables conversation --count             # 表清单（--count 附带行数）
bun aipp-db.mjs schema conversation message             # 某张表的真实建表语句、索引、触发器
bun aipp-db.mjs query conversation "SELECT ..." --limit 50
bun aipp-db.mjs query mcp "SELECT ... FROM mcp_tool_call t JOIN conversation.conversation c ON c.id=t.conversation_id" --attach conversation
bun aipp-db.mjs backup system                           # VACUUM INTO 到 <数据目录>/db/backups/
bun aipp-db.mjs exec system "UPDATE ..." --yes          # 先自动备份，再在单个事务里执行，失败就回滚
```

- `<db>` 的取值：`conversation` `assistant` `llm` `mcp` `plugin` `system` `artifacts` `sync`，或 `artifact:<db_id>`、`plugin:<插件 code>`，或任意 `.db` 文件的绝对路径。
- `--attach a,b` 按库名附加其他库，跨库查询时写成 `库名.表名`。
- `--data-dir <目录>` 或环境变量 `AIPP_DATA_DIR` 用来覆盖默认的数据目录。
- `query` 以只读方式打开，写语句会直接报错。它默认最多返回 200 行，超出时 `truncated` 为 true。

## 3. 数据在哪

数据目录：
- Windows：`%APPDATA%\com.xieisabug.aipp`
- macOS：`~/Library/Application Support/com.xieisabug.aipp`
- Linux：`~/.local/share/com.xieisabug.aipp`

| 位置 | 内容 | 参考文件 |
|---|---|---|
| `db/conversation.db` | 会话、消息、附件、摘要、待办、token 用量、定时任务、管家全部业务表、SuperAdmin 审计 | `conversation.md`、`butler.md` |
| `db/assistant.db` | 助手、模型绑定、提示词、参数、MCP/Skill 绑定、可信工作区、形象 | `assistant.md` |
| `db/llm.db` | 模型提供商、模型、提供商配置（含 API Key） | `llm.md` |
| `db/mcp.db` | MCP 服务器与工具、工具调用记录、工具审核日志、应用连接 | `mcp.md` |
| `db/plugin.db` | 插件注册、状态、配置、钩子审计 | `plugin.md` |
| `db/system.db` | `system_config`、`feature_config`、保险箱和密文配置 | `system.md` |
| `db/artifacts.db` | 用户收藏的 Artifact | `artifacts.md` |
| `db/sync.db` | 跨设备同步的内部状态，只读 | `sync.md` |
| `artifact_data/<db_id>.db` | 每个 Artifact 的私有数据库（`AIPP.db` 读写的就是它） | `artifacts.md` |
| `plugin_data/<code>.db` | 每个插件的私有存储 | `plugin.md` |

参考文件里只写语义、枚举值和库之间的关系。用户安装的版本可能比参考文件新或旧，字段一律以 `schema` 的输出为准。

## 4. 查询流程

1. 先跑 `paths`，确认数据目录和要查的库存在。
2. 用 `schema` 查清要用的表，再写 SQL。常用写法见 `queries.md`。
3. 先用较小的 `--limit` 试跑，确认结果对了再放大。
4. 展示给用户时：
   - 用户消息先去掉 `<aipp_turn_context>` 块，SQL 写法见 `queries.md`；
   - 以 `Tool execution results:` 开头的 user 消息是系统注入的工具结果，不是用户说的话；
   - 不要把密钥、密码、令牌类的值贴出来。

## 5. 写入流程（每一步都要做）

1. 向用户说明要改哪张表、哪些行、改成什么，取得明确同意。
2. 读 `hazards.md`，确认目标表不在红线范围内。
3. 用相同的 `WHERE` 先跑一次 `SELECT count(*)`，确认影响的行数符合预期。
4. 尽量请用户先完全退出 AIPP。必须在应用运行时写入的，SQL 要短，不要分多次执行。
5. 用 `exec ... --yes` 执行。脚本会先备份目标库和所有附加库，然后在单个事务里执行，任何一句失败都整体回滚。
6. 用 `query` 复核结果，把备份路径告诉用户。改的是有内存缓存的配置（如 `feature_config`）时，提醒用户重启 AIPP。

恢复：请用户退出 AIPP，用备份文件覆盖原库，同时删掉同名的 `-wal` 和 `-shm` 文件。开着同步的设备恢复后，可能会和云端数据再合并一次，要提前告诉用户。

## 6. 红线（展开说明见 `hazards.md`）

- **密文与密钥**：不读出、不修改、不复制以下内容：
  - `vault_item.value`、`credential_vault*`、`secure_config`；
  - `llm_provider_config.value` 里的 Key；
  - `feature_config` 里 password、token 一类的值。

  `vault_item.allowed_sites` 和 `config_bindings` 是用户的审批记录，改了就等于绕过审批，绝对不改。
- **同步**：`sync.db` 全部、`conversation_identity`、各表的 `uuid` 列、已同步行的 `id`，都不改。带 `aipp_dirty_*` 触发器的表（用 `schema` 能看到）在用户开启同步时，任何写入（包括删除）都会传到云端和用户的其他设备。
- **删除**：删除会话、助手、提供商、MCP 工具时，应用会跨库清理二十多张表。直接 `DELETE` 会在其他库里留下孤儿数据，所以一律走界面或 SuperAdmin。这些表都没有软删除字段，不要自己加 `is_deleted` 这类列。
- **结构**：不 `ALTER`、`DROP` 或新建应用自己的表。需要存自定义数据时，用插件或 Artifact 的私有库。
- **定时任务**：不直接改 `scheduled_task` 的调度字段，改用 `schedule_task` 工具或 SuperAdmin 的 `schedule.*`。
- **历史消息**：不改已存消息里的 `<aipp_turn_context>` 块。模型会逐字回放历史，改了会破坏缓存和上下文。

## 7. 参考文件

读取方法：用 `load_skill` 读取，`command` 填本 skill 名（`managing-aipp-data`），`source_type` 填 `agents`，`file` 填下面的相对路径。原生 Agent 直接读本 skill 目录下的文件。

| 文件 | 什么时候读 |
|---|---|
| `references/hazards.md` | 任何写入之前必读 |
| `references/queries.md` | 写统计、检索、跨库 SQL 时 |
| `references/conversation.md` | 会话、消息、附件、token 用量 |
| `references/butler.md` | 管家会话、群聊、记忆、主动整理、定时任务 |
| `references/assistant.md` | 助手及其模型、参数、MCP/Skill 绑定 |
| `references/llm.md` | 提供商与模型 |
| `references/mcp.md` | MCP 服务器、工具调用记录、工具审核 |
| `references/plugin.md` | 插件表和插件私有库 |
| `references/system.md` | `system_config`、`feature_config`、保险箱相关表 |
| `references/artifacts.md` | Artifact 收藏和 Artifact 私有库 |
| `references/sync.md` | 解释同步行为时 |
