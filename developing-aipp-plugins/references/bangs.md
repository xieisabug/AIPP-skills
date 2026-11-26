# Bang（`!命令`）参考

## 目录

1. 声明
2. executor：builtinTool / mcpTool / pluginMcpTool
3. 参数映射 arguments
4. 示例

---

`pluginTypes` 写 `toolType`，权限 `bang.register`。bang 是纯声明式的：用户在输入框里写 `!name(参数)`，发送前宿主调用指定工具，把工具输出替换到消息正文里，再交给模型。插件类可以是空壳。

缺少 `bang.register` 时，整组 bang 被跳过，只在日志里警告。移动端不支持 bang。

## 声明

```jsonc
"contributions": {
  "bangs": [{
    "name": "directory",            // 只允许字母、数字、下划线；规范化为小写
    "aliases": ["dir"],
    "complete": "directory(|)",     // 自动补全模板，| 是光标位置
    "description": "列出目录内容",
    "bangType": "text",             // text（默认）| image | audio
    "executor": { ... }
  }]
}
```

- 名称（含别名）与已注册的 bang 冲突时，后注册的被跳过。
- 单个 bang 声明无效时只跳过它自己，其余照常注册。

## executor

### builtinTool：调用 AIPP 内置工具（推荐）

```jsonc
"executor": {
  "type": "builtinTool",
  "command": "aipp:operation",      // 省略时默认 aipp:operation
  "toolName": "list_directory",
  "arguments": { "path": { "source": "firstArg", "required": true } }
}
```

适合 bang 的内置工具：

| command | 工具 |
|---|---|
| `aipp:operation` | `read_file`、`list_directory`、`execute_bash`、`get_bash_output`、`write_file`、`edit_file` |
| `aipp:search` | `search_web`、`fetch_url` |

- bang 在发送前同步执行，输出直接拼进正文。
- 需要用户交互的工具（`ask_user_question`、`preview_*`）不要接成 bang，依赖会话上下文的协作和管理工具也不要（`aipp:agent`、`aipp:superadmin`）。
- 工具自身的权限和审批照常生效。

### mcpTool：调用用户已配置的 MCP 服务器

```jsonc
"executor": { "type": "mcpTool", "server": "<MCP 服务器名称>", "toolName": "<工具名>", "arguments": { ... } }
```

服务器按名称在用户的 MCP 配置里查找，找不到时这个 bang 不注册。

### pluginMcpTool：插件自带的 MCP 服务器定义

```jsonc
"executor": {
  "type": "pluginMcpTool",
  "server": {
    "name": "my-mcp",
    "transportType": "stdio",        // stdio | sse | http
    "command": "npx -y my-mcp-server",
    "url": "https://…",              // 网络传输时
    "environmentVariables": {}, "headers": {},
    "timeout": 30000, "isLongRunning": false, "proxyEnabled": false
  },
  "toolName": "<工具名>",
  "arguments": { ... }
}
```

## 参数映射 arguments

键是工具参数名，值是映射规则：

```jsonc
{ "source": "raw" | "arg" | "firstArg" | "named" | "context" | "const",
  "name": "…", "index": 0, "required": false, "default": null,
  "valueType": "string" | "number" | "boolean" | "json", "value": null }
```

| source | 取值 |
|---|---|
| `raw` | 括号内的全部原文 |
| `arg` | 第 `index` 个位置参数（从 0 开始，支持引号） |
| `firstArg` | 第一个位置参数 |
| `named` | `key=value` 形式的命名参数；`name` 省略时用参数名，大小写不敏感 |
| `context` | 运行上下文：`conversation_id`、`selected_text` |
| `const` | 固定值 `value`（或 `default`），忽略用户输入 |

- `required: true` 且取不到值时，正文里插入 `<!bang_error: …参数解析失败…>`，工具执行失败也会插入类似的错误标记。
- `valueType` 把字符串转换成数字、布尔或 JSON。布尔、数字参数一定要写，否则工具收到的是字符串。

## 示例

```jsonc
// !directory(./src pattern=*.rs recursive=true)
{
  "name": "directory", "aliases": ["dir"], "complete": "directory(|)",
  "executor": {
    "type": "builtinTool", "command": "aipp:operation", "toolName": "list_directory",
    "arguments": {
      "path": { "source": "firstArg", "required": true },
      "pattern": { "source": "named", "name": "pattern" },
      "recursive": { "source": "named", "name": "recursive", "valueType": "boolean" }
    }
  }
}

// !bash(ls -la)
{
  "name": "run_script", "aliases": ["rs", "bash"],
  "executor": {
    "type": "builtinTool", "command": "aipp:operation", "toolName": "execute_bash",
    "arguments": {
      "command": { "source": "raw", "required": true },
      "description": { "source": "const", "value": "Bang plugin: run_script" }
    }
  }
}
```

参考：`directory-bang-plugin`、`run-script-bang-plugin`。
