# plugin.db 与插件私有库

完整字段用 `schema plugin <表>` 或 `schema plugin:<code>` 查看。plugin.db 不参与同步。

## plugin.db

| 表 | 用途 | 能否写 |
|---|---|---|
| `Plugins` | 已注册的插件：`plugin_id`、`name`、`version`、`folder_name`（等于插件 code）、`author` | 不能，走「设置 → 插件」 |
| `PluginStatus` | 是否启用：`is_active`、`last_run` | 优先用界面开关 |
| `PluginRuntime` | 运行时类型与入口：`runtime_type`、`entry`、`checksum` | 不能 |
| `PluginInstallSource` | 安装来源，`kind` 取值为 `official`、`github`、`zip`、`localZip`。`official` 只能由应用校验后写入 | 绝对不能 |
| `PluginConfigurations` | 插件的全局配置键值：`config_key`、`config_value` | 可以，按写入流程，改完重启 |
| `PluginAssistantConfigurations` | 插件在某个助手上的配置：`(plugin_id, assistant_id, config_key)` | 可以，按写入流程 |
| `PluginData` | 旧版的会话级数据：`session_id`、`data_key`、`data_value` | 可以，按写入流程 |
| `PluginHookRegistration` | 钩子注册：`hook_name`、`hook_kind`、`priority`、`timeout_ms`、`failure_policy`、`is_active` | 不能。由插件运行时维护 |
| `PluginHookAuditLog` | 钩子执行审计：`hook_name`、`conversation_id`、`status`、`action`、`duration_ms`、`error` | 只读。排查插件时很有用 |

插件文件在 `<数据目录>/plugin/<code>/`，其中 `plugin.json` 是清单，`dist/main.js` 是脚本入口。开发和调试插件见 `developing-aipp-plugins` skill。

## 插件私有库：`plugin_data/<code>.db`

- 每个插件一个库，由插件自己建表，脚本里写作 `plugin:<code>`。
- 使用 WAL。插件运行时可能正在写，修改前请用户先禁用这个插件或退出 AIPP。
- 表结构由插件决定，先用 `schema plugin:<code>` 看清再操作。
- 只有这里可以直接删行或清空，删之前确认插件不依赖这些数据。缓存类的表（例如 `*_cache`）通常可以安全清空。

插件通过 `data.read.*` 权限读取的业务库，与上面说的私有库是两回事，不要混淆。
