# AIPP Skills

AIPP 官方内置 Skills。安装后，AIPP 里的助手（以及 Claude Code、Codex 等原生 Agent）能更好地使用 AIPP：做 Artifact、查询和维护 AIPP 数据、开发 AIPP 插件、在管家模式下管理 AIPP。

| Skill | 做什么 |
|---|---|
| [`building-aipp-artifacts`](building-aipp-artifacts/SKILL.md) | 在 Artifact 工作区写入口文件，用 `show_artifact` 发布；选择 Artifact、`preview_code`、`preview_file`、`present_choices`；React/Vue 里用 `AIPP.db` / `AIPP.ai` |
| [`managing-aipp-data`](managing-aipp-data/SKILL.md) | 安全地查询、导出、修复 AIPP 的 SQLite 数据；附带 `aipp-db.mjs` 查询脚本 |
| [`developing-aipp-plugins`](developing-aipp-plugins/SKILL.md) | 开发、构建、安装、调试与发布 AIPP 插件（`plugin.json` + `dist/main.js`），附自包含构建模板 |
| [`running-aipp-butler`](running-aipp-butler/SKILL.md) | 管家模式下用 SuperAdmin 管理助手、模型、MCP、Skills、会话、群聊与定时任务 |

## 安装

- **AIPP**：设置 → Skills → 官方技能 → 「AIPP Skills」。首次引导会自动安装。安装位置为桌面 `~/.agents/skills/<skill 名>`，Android 为应用数据目录下的 `skills/`。
- **其他 Agent**：把需要的 skill 目录复制到对应 Agent 的 skills 目录即可。

## 目录约定

遵循 [Agent Skills](https://agentskills.io/specification) 规范：

```
<skill-name>/            # 目录名 = frontmatter name，动名词形式，小写 kebab-case
├── SKILL.md             # ≤ 200 行：何时用、流程、红线；细节放 references
├── references/          # 按需读取的参考文档（只有一层；>100 行的文件开头放「目录」）
├── scripts/             # 可直接运行的脚本（零依赖，Bun / Node 均可）
└── assets/              # 模板与类型声明，复制使用
```

frontmatter 统一为：

```yaml
---
name: <skill-name>
description: <做什么 + 当……时使用；带触发词；≤ 1024 字符，不含尖括号>
metadata:
  author: Xieisabug
  version: "2.0.0"
  aipp-version: "1.6.6"   # 内容核对时对应的 AIPP 版本
---
```

写作约定：

- 读者是在用户本机工作的 agent，**拿不到 AIPP 源码**。不要写源码行号，也不要让它去读源码；需要的接口和类型直接放进 references 或 assets。
- 读参考文件统一写成：用 `load_skill` 读取，`command` 填 skill 名、`source_type` 填 `agents`、`file` 填相对路径；原生 Agent 直接读本目录文件。新版 AIPP 的 `load_skill` 会在正文后附上技能目录与配套文件清单，`file` 参数对所有目录形式的技能生效；旧版只能读到 SKILL.md。
- 运行脚本：用 `execute_bash`，脚本绝对路径 = `load_skill` 给出的技能目录 + 相对路径。
- SKILL.md 和 references 不重复同一段内容。

## 维护

1. 改完运行 `node scripts/check-skills.mjs`。它检查名称与目录一致、frontmatter、长度、引用的文件是否存在、单文件不超过 1 MiB（`load_skill` 的上限）。
2. 内容对应 AIPP 的行为有变化时（工具参数、表结构、插件 API、SuperAdmin 动作），同步改对应 skill，并提高 `metadata.version` 与 `aipp-version`。
3. `developing-aipp-plugins/assets/aipp-plugin.d.ts` 从 AIPP 仓库 `src/types/plugin.d.ts` 与插件 SDK 声明整理而来，宿主 API 变化时重新整理。
4. 发布：推送到 `main`。如需让客户端看到新版本，在 AIPP-helper 的 `src/worker/data/skills.ts` 更新本条目的 `version` 并部署。
5. **不要随意改目录名。** skill 标识是 `agents:<目录名>`，助手绑定按标识保存。确实要改时，在 AIPP 的 `src-tauri/src/skills/renamed.rs` 登记旧名、新名和旧版 SKILL.md 的 SHA-256，由客户端迁移旧目录与绑定。

## 历史

- **2.0.0**：
  - 改名：`aipp-artifact` → `building-aipp-artifacts`，`aipp-database` → `managing-aipp-data`，`aipp-plugin-dev` → `developing-aipp-plugins`。
  - 新增 `running-aipp-butler`。
  - 全部内容按 AIPP 1.6.6 重新核对。
