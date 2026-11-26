# 主题插件参考

`pluginTypes` 写 `themeType`。需要在插件中心放设置面板时，再加 `interfaceType`。主题注册不需要权限。

## 注册

在 `onPluginLoad` 里调用：

```ts
systemApi.registerTheme({
  id: "my-theme",                 // 规范化为小写+连字符；成为 .theme-my-theme
  label: "我的主题",
  mode: "light",                  // "light"（默认）| "dark" | "both"
  description: "可选",
  variables: { background: "0 0% 98%", primary: "357 73% 44%" },
  extraCss: ":scope .rounded-md { border-radius: calc(var(--radius) * 0.7); }",
  windowCss: {
    chat_ui: ':scope [data-theme-slot="input-area-container"] { border-radius: 18px; }',
    config: ':scope [data-theme-slot="settings-menu-container"] { gap: 2px; }',
  },
});
```

- 注册后用户在「设置 → 外观」里选择。插件也可以调 `systemApi.applyTheme(id)` 直接切换，这会写入显示配置并通知所有窗口。
- `id` 不能与其他插件注册的主题重名，否则抛错。`default`、`newyear` 是内置主题。
- 浅色、深色各一套时，注册两个 id 不同的主题（`mode: "light"` 和 `mode: "dark"`）。只有一套色值时不要写 `both`。
- 插件停用或卸载后，它注册的主题自动移除。

### mode 与根选择器

| mode | 选择器 |
|---|---|
| `light` | `.theme-<id>:not(.dark)` |
| `dark` | `.theme-<id>.dark` |
| `both` | `.theme-<id>` |

### variables

- 键可写 `background` 或 `--background`，宿主统一补成 `--`。
- 值是原样 CSS。颜色用 HSL 三元组（`"357 73% 44%"`），宿主样式以 `hsl(var(--primary))` 使用。
- 常用变量：`--background`、`--foreground`、`--card`、`--card-foreground`、`--popover`、`--popover-foreground`、`--primary`、`--primary-foreground`、`--secondary`、`--secondary-foreground`、`--muted`、`--muted-foreground`、`--accent`、`--accent-foreground`、`--destructive`、`--destructive-foreground`、`--border`、`--input`、`--ring`、`--radius`。
- 至少要有一个有效变量，否则注册失败。

### extraCss 与 windowCss

- `:scope` 会被替换为根选择器；`windowCss` 里替换为 `<根选择器>.aipp-window-<label>`。始终用 `:scope` 开头，避免样式泄漏到其他主题。
- `windowCss` 的键是窗口 label。没写 `:scope` 的片段，会整体加上窗口前缀。

## 窗口 label

| label | 窗口 |
|---|---|
| `chat_ui` | 主聊天窗口 |
| `ask` | 快捷问答浮窗 |
| `config` | 设置 |
| `schedule` | 定时任务 |
| `butler_experiment` | 桌面管家 |
| `sidebar` | 侧边栏窗口 |
| `artifact` | Artifact 窗口 |
| `artifact_preview` | Artifact 预览 |
| `artifact_collections` | Artifact 收藏管理 |
| `onboarding` | 首次使用引导 |

## 稳定的主题插槽 `data-theme-slot`

用这些属性选择器写 CSS，跨版本稳定：

| slot | 位置 |
|---|---|
| `input-area` | 聊天输入区外层 |
| `input-area-container` | 输入框容器（边框、圆角） |
| `input-area-textarea` | 文本框 |
| `input-area-footer` | 输入区底部工具栏 |
| `input-area-plan-mode` | 计划模式切换 |
| `input-area-add-button` | 添加附件按钮 |
| `input-area-send-button` | 发送按钮 |
| `settings-menu-container` | 设置窗口侧边菜单 |

没有插槽的区域可以退而用 `[data-aipp-slot="..."]`（较稳定，但不保证），最后才用组件 class（随时可能变）。

发送按钮的整体视觉也可以用 `contributions.slots` 换成自己的节点。主题插件的 slot 只在当前主题是它注册的主题时生效，见 contributions.md。

## 持久化

- 主题注册表存在 `localStorage["aipp-plugin-theme-registry"]`，不加载插件的窗口也能读取并套用。
- 当前选择存在显示配置（`theme`）里，启动时恢复。

## 检查清单

1. `pluginTypes` 包含 `themeType`。
2. `id` 稳定、小写、全局唯一。
3. `mode` 与提供的色值一致。
4. 所有 CSS 片段用 `:scope`。
5. 优先用 `data-theme-slot` 选择器。
6. 浅色和深色都切换检查一遍，确认文字对比度足够。
