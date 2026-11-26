# 常用查询

目录
1. 去掉 `<aipp_turn_context>` 的可见正文
2. 会话列表
3. 某个会话的消息
4. 按关键词检索用户原话
5. token 用量
6. 工具调用与审核（跨库）
7. 助手与模型（跨库）
8. 定时任务运行记录
9. 配置读取（不带敏感值）
10. 导出

以下 SQL 都可以直接交给 `aipp-db.mjs query <db> "<SQL>"` 执行。跨库查询要加 `--attach`。

---

## 1. 去掉 `<aipp_turn_context>` 的可见正文

把 `content` 换成下面这个表达式。其他列名也可以，替换掉其中的 `content` 即可。它的规则和应用保持一致：以闭合标签结尾、从第一处「开标签 + 说明行」算起。

```sql
CASE WHEN instr(content, '<aipp_turn_context>' || char(10) || '以下是系统随这条消息附带的上下文，不是用户写的内容。') > 0
      AND substr(rtrim(content, char(9,10,13,32)), -20) = '</aipp_turn_context>'
     THEN rtrim(substr(content, 1, instr(content, '<aipp_turn_context>' || char(10) || '以下是系统随这条消息附带的上下文，不是用户写的内容。') - 1), char(9,10,13,32))
     ELSE content END
```

下文用 `VISIBLE(content)` 代指这个表达式，实际写 SQL 时要展开。

## 2. 会话列表

普通聊天列表（不含管家、任务、定时运行等隐藏会话）：

```sql
SELECT c.id, c.name, c.assistant_id, c.created_time, c.updated_time,
       (SELECT count(*) FROM message m WHERE m.conversation_id = c.id) AS message_count
FROM conversation c
WHERE c.conversation_kind = 'normal' AND c.is_hidden_from_normal_chat_list = 0
ORDER BY c.updated_time DESC;
```

按类型统计：

```sql
SELECT conversation_kind, count(*) AS n FROM conversation GROUP BY 1 ORDER BY n DESC;
```

## 3. 某个会话的消息

```sql
SELECT id, parent_id, message_type, llm_model_name, created_time,
       CASE WHEN message_type = 'user' THEN VISIBLE(content) ELSE content END AS content
FROM message
WHERE conversation_id = :id
  AND message_type IN ('user', 'response')
  AND NOT (message_type = 'user' AND content LIKE 'Tool execution results:%')
ORDER BY id;
```

- 要看推理过程就加上 `reasoning`；要看工具结果就加上 `tool_result`。
- 同一个 `generation_group_id` 是同一次生成。重新生成后会出现多个版本，`parent_id` 指向被重新生成的那条消息。

## 4. 按关键词检索用户原话

```sql
SELECT m.id, m.conversation_id, c.name, m.created_time, substr(VISIBLE(m.content), 1, 200) AS snippet
FROM message m JOIN conversation c ON c.id = m.conversation_id
WHERE m.message_type = 'user' AND VISIBLE(m.content) LIKE '%关键词%'
ORDER BY m.id DESC;
```

## 5. token 用量

消息本身的用量加上不挂在消息上的用量（上下文压缩、工具审核、群聊调度，存在 `model_usage_record`）：

```sql
SELECT model, sum(input) AS input_tokens, sum(output) AS output_tokens, sum(total) AS total_tokens
FROM (
  SELECT llm_model_name AS model, input_token_count AS input, output_token_count AS output, token_count AS total
  FROM message WHERE message_type IN ('response', 'assistant')
  UNION ALL
  SELECT llm_model_name, input_token_count, output_token_count, token_count FROM model_usage_record
)
GROUP BY model ORDER BY total_tokens DESC;
```

- 缓存命中的 token 存在 `message.metadata_json` 中，取值写法是 `json_extract(metadata_json, '$.cached_input_tokens')`、`'$.cached_read_tokens'`、`'$.cached_write_tokens'`。
- 按天统计时，把 `created_time` 截成 `date(created_time)` 后再分组。

## 6. 工具调用与审核（跨库）

最近失败的工具调用（`mcp.db` 附加 `conversation.db`）：

```sql
-- aipp-db.mjs query mcp "<SQL>" --attach conversation
SELECT t.id, t.server_name, t.tool_name, t.error, t.created_time, c.id AS conversation_id, c.name, c.conversation_kind
FROM mcp_tool_call t LEFT JOIN conversation.conversation c ON c.id = t.conversation_id
WHERE t.status = 'failed'
ORDER BY t.id DESC;
```

模型审核结论统计：

```sql
SELECT server_name, tool_name, verdict, count(*) AS n
FROM tool_review_log GROUP BY 1, 2, 3 ORDER BY n DESC;
```

## 7. 助手与模型（跨库）

```sql
-- aipp-db.mjs query assistant "<SQL>" --attach llm
SELECT a.id, a.name, a.assistant_type, am.model_code, p.name AS provider, p.api_type
FROM assistant a
LEFT JOIN assistant_model am ON am.assistant_id = a.id
LEFT JOIN llm.llm_provider p ON p.id = am.provider_id
ORDER BY a.id;
```

`provider_id = 0` 表示模型已经解绑（提供商被删除了）。

## 8. 定时任务运行记录

```sql
SELECT t.id, t.name, t.schedule_expr, t.is_enabled, t.next_run_at, t.paused_reason,
       r.status, r.started_time, r.finished_time, r.error_message, r.delivery_error
FROM scheduled_task t
LEFT JOIN scheduled_task_run r ON r.id = (SELECT max(id) FROM scheduled_task_run WHERE task_id = t.id)
ORDER BY t.id;
```

## 9. 配置读取（不带敏感值）

```sql
SELECT feature_code, key,
       CASE WHEN key LIKE '%password%' OR key LIKE '%token%' OR key LIKE '%secret%' OR key LIKE '%key' THEN '<hidden>' ELSE value END AS value
FROM feature_config ORDER BY feature_code, key;
```

提供商只看结构，不看 Key：

```sql
SELECT p.id, p.name, p.api_type, p.is_enabled, c.name AS config_name,
       CASE WHEN c.value LIKE 'vault://%' THEN 'vault 引用' WHEN c.value IS NULL OR c.value = '' THEN '空' ELSE '已填写' END AS state
FROM llm_provider p LEFT JOIN llm_provider_config c ON c.llm_provider_id = p.id
ORDER BY p.id;
```

## 10. 导出

- 先用 `query` 拿到 JSON。需要拿全量时，按 `id` 分页，例如 `WHERE id > :last ORDER BY id`，并配合 `--limit`。
- 然后由 agent 用文件工具写成 Markdown、CSV 或 JSON。用户消息一律用 `VISIBLE(content)` 导出。
- 附件内容在 `message_attachment.attachment_content`，图片通常是 base64，体积很大，不要整列导出。只取 `attachment_type`、`attachment_url` 和长度即可。
