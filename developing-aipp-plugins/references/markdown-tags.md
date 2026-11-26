# Markdown 标签参考

`pluginTypes` 写 `markdownType`，权限 `markdown.register`。注册后，消息正文里出现的 `<标签 属性="…">…</标签>` 交给插件渲染。

## 注册

```ts
systemApi.registerMarkdownTag({
  tagName: "think",               // 规范化为小写
  attributes: ["summary"],        // 属性白名单
  render: ({ children, attributes, props, node }) => ReactRuntime.createElement(
    "details",
    { className: "my-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm" },
    ReactRuntime.createElement("summary", { className: "cursor-pointer font-medium" }, attributes.summary || "思考过程"),
    ReactRuntime.createElement("div", { className: "mt-2 whitespace-pre-wrap text-muted-foreground" }, children),
  ),
});
```

| 参数 | 说明 |
|---|---|
| `children` | 标签内部已渲染好的内容 |
| `attributes` | 字符串属性；只包含白名单里且通过消毒的属性 |
| `props` | 宿主传入的原始属性 |
| `node` | 语法树节点，当作不透明对象 |

模型输出示例：

```
<think summary="计划">
1. 看仓库
2. 写代码
</think>
```

## 规则

- **`attributes` 是白名单。** 正文会先经过 HTML 消毒，没列出的属性会被去掉，`render` 里读不到。
- 标签名全局唯一。另一个插件已注册同名标签时，注册会抛错。不要占用 `a`、`code`、`img` 这类常规 HTML 标签。
- 正文来自模型，属于不可信输入。格式不对时渲染出提示或原文，不要抛异常。
- 流式输出时，标签内容是逐步到达的，`render` 会被多次调用，`children` 可能不完整。
- 每次消息渲染都会调用 `render`，保持轻量；需要状态就返回一个使用 `ReactRuntime.useState` 的组件。
- 配色用 `text-foreground`、`text-muted-foreground`、`border-border`、`bg-card` 等主题类，不要写死颜色。
- 插件停用或卸载时，宿主自动清除它注册的标签。

参考：`think-markdown-plugin`。
