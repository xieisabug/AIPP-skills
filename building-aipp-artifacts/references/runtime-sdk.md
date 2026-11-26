# AIPP Artifact SDK

目录
1. 可用条件
2. 导入
3. AIPP.db
4. AIPP.ai
5. AIPP.config
6. 完整示例：带 AI 分类的记账工具
7. 注意事项

## 1. 可用条件

- 入口必须是 React 或 Vue 组件。HTML、Markdown 等入口拿不到 SDK。
- 只在**独立预览窗口**里可用（用户点 Artifact 卡片打开的窗口，或从收藏打开的窗口）。侧栏内嵌预览里调用会失败。
- 发布时用 `show_artifact` 绑定 `db_id`（数据库）和/或 `assistant_id`（助手），它们是 SDK 调用的默认值。
- 每次调用都经宿主窗口转发，30 秒无响应会超时报错。

## 2. 导入

```tsx
import { AIPP } from '@/lib/artifact-sdk';
// 也会挂到 window.AIPP
```

## 3. AIPP.db

数据库是 SQLite。`db_id` 不传时使用发布时绑定的值；也可以按调用传入别的 `dbId`（同样遵守命名规则：字母、数字、`_`、`-`，最长 64，同名共享）。

```ts
AIPP.db.query(sql: string, params?: unknown[], dbId?: string)
  // => Promise<{ columns: string[]; rows: unknown[][]; row_count: number }>
AIPP.db.execute(sql: string, params?: unknown[], dbId?: string)
  // => Promise<{ rows_affected: number; last_insert_rowid: number }>
AIPP.db.batchExecute(sql: string, dbId?: string)   // 多条语句，用于建表初始化
  // => Promise<void>
AIPP.db.getTables(dbId?: string)
  // => Promise<{ name: string; sql: string }[]>
AIPP.db.getColumns(tableName: string, dbId?: string)
  // => Promise<string[]>
```

`query` 返回的 `rows` 是二维数组，按 `columns` 顺序取值，不是对象数组。

## 4. AIPP.ai

```ts
AIPP.ai.ask(prompt: string, context?: string,
            options?: { systemPrompt?: string; assistantId?: number })
  // => Promise<{ content: string; model: string;
  //              usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } }>
AIPP.ai.askJson<T>(prompt, context?, options?)
  // => Promise<{ content: T | string; model: string; usage? }>   解析失败时 content 是原字符串
AIPP.ai.parseContent<T>(content: string)   // => T | string
AIPP.ai.getAssistants()
  // => Promise<{ id: number; name: string; description: string; icon: string }[]>
```

`assistantId` 不传时使用发布时绑定的 `assistant_id`。

## 5. AIPP.config

```ts
AIPP.config.get()      // => { db_id?, assistant_id?, artifact_id?, artifact_name? }（当前缓存）
AIPP.config.fetch()    // => Promise<同上>，向宿主重新拉取
AIPP.config.onUpdate(cb) // 订阅配置变化，返回取消函数
```

## 6. 完整示例：带 AI 分类的记账工具

发布参数：`show_artifact({ artifact_key: "tools/expense", entry_file: "App.tsx", title: "记账本", db_id: "expense_book", assistant_id: <助手ID> })`

```tsx
import { useEffect, useState } from 'react';
import { AIPP } from '@/lib/artifact-sdk';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Row = { id: number; note: string; amount: number; category: string };

export default function ExpenseBook() {
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const r = await AIPP.db.query('SELECT id, note, amount, category FROM expense ORDER BY id DESC');
    setRows(r.rows.map(([id, note, amount, category]) =>
      ({ id: Number(id), note: String(note), amount: Number(amount), category: String(category) })));
  }

  useEffect(() => {
    AIPP.db.batchExecute(`CREATE TABLE IF NOT EXISTS expense(
      id INTEGER PRIMARY KEY AUTOINCREMENT, note TEXT, amount REAL, category TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP)`)
      .then(load)
      .catch(e => setError(`请在独立窗口中打开本工具：${e.message}`));
  }, []);

  async function add() {
    const { content } = await AIPP.ai.askJson<{ category: string }>(
      `给这笔支出分类，只返回 JSON {"category": "..."}：${note}`);
    const category = typeof content === 'string' ? '未分类' : content.category;
    await AIPP.db.execute('INSERT INTO expense(note, amount, category) VALUES (?, ?, ?)',
      [note, Number(amount), category]);
    setNote(''); setAmount(''); await load();
  }

  return (
    <div className="p-4 space-y-3">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Input value={note} onChange={e => setNote(e.target.value)} placeholder="备注" />
        <Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="金额" />
        <Button onClick={add} disabled={!note || !amount}>添加</Button>
      </div>
      <ul className="text-sm">
        {rows.map(r => <li key={r.id}>{r.note} · {r.amount} · {r.category}</li>)}
      </ul>
    </div>
  );
}
```

## 7. 注意事项

- 首次加载先 `CREATE TABLE IF NOT EXISTS`，不要假设表已存在。
- 用参数化 SQL（`?` + `params`），不要把用户输入拼进 SQL。
- 捕获 SDK 调用的异常并在界面上提示「请在独立窗口中打开」，避免侧栏里白屏。
- 改表结构用 `ALTER TABLE ADD COLUMN`，不要删表重建，否则用户数据会丢。
- 这个数据库只属于 Artifact，和 AIPP 自身的对话、助手数据库无关。
