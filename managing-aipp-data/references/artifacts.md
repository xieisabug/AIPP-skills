# artifacts.db 与 Artifact 私有库

完整字段用 `schema artifacts artifacts_collection` 或 `schema artifact:<db_id>` 查看。

## artifacts.db：artifacts_collection

用户收藏的 Artifact，会同步到其他设备。

- `id`、`name`、`icon`、`description`、`tags`（JSON 字符串）
- `artifact_type`：只能是 `vue`、`react`、`html`、`svg`、`xml`、`markdown`、`mermaid` 之一，由 CHECK 约束保证
- `code`：完整源码
- `db_id`、`assistant_id`：运行时绑定的私有库和助手
- `created_time`、`last_used_time`、`use_count`

- 可以按写入流程修改名称、描述、标签、图标。
- 修改 `code` 前先备份，并告诉用户：收藏里的代码会在用户的其他设备上被覆盖。
- 收藏通常由用户在预览窗口点「收藏」生成。新建 Artifact 不要直接插入这张表，改走 `building-aipp-artifacts` skill 的工作区加 `show_artifact` 流程。

## Artifact 私有库：`artifact_data/<db_id>.db`

- Artifact 运行时里的 `AIPP.db.query/execute` 读写的就是这个库，脚本里写作 `artifact:<db_id>`。
- `db_id` 只能由字母、数字、`_`、`-` 组成，最多 64 个字符，第一次使用时自动创建。多个 Artifact 用同一个 `db_id` 就会共享数据。
- 表结构由 Artifact 自己创建，先用 `schema artifact:<db_id>` 查看。
- 这里可以直接增删改：例如帮用户导入初始数据、清理测试数据、导出成 CSV。写之前仍然要先 `backup`。
- 查某个 `db_id` 被哪些 Artifact 使用：

  ```sql
  SELECT id, name FROM artifacts_collection WHERE db_id = :db_id
  ```

  还可以在工作区 `<数据目录>/artifact_workspaces/conversation_<会话ID>/.aipp/artifacts.json` 中查找对应的 `db_id`。
