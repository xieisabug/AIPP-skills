# 打包与发布

## 版本号

- `plugin.json` 的 `version` 用语义化版本。每次对外发布都要提升：客户端判断「可更新」只比较这个字段的数字段（`0.2.0` > `0.1.10`）。
- `minAippVersion` 写插件依赖的最低 AIPP 版本。用到某个版本才加入的宿主能力时提高它。这个字段只影响官方目录下发（见下文），本机安装不检查它。所以插件代码里遇到可选能力（比如 `registerMcpToolComponent`）缺失时，要给出明确提示。
- `package.json` 的 `version` 与插件版本无关，可以不同步。

## ZIP 包结构

```text
<plugin-code>/
  plugin.json
  dist/main.js          # 声明式插件没有这个
  assets/…              # 运行时用到的资源
  preview/…             # 可选，plugin.json 的 preview 引用
```

- 压缩包里可以有多个插件目录。安装时会递归查找含 `plugin.json` 的目录，列出全部候选让用户勾选。
- 每个插件按 `plugin.json` 的 `code` 安装到 `<AppData>/plugin/<code>/`。替换已有插件时会提示旧版本号。
- 校验失败时会说明原因并拒绝安装。常见原因：
  - 入口文件不存在；
  - 声明式插件没有形象或配饰；
  - 形象或配饰 JSON 不合法；
  - 显式指定的目标目录名与 `code` 不一致。
- 不要把 `node_modules`、`src`、`dist/.build` 打进包里。

打包示例（在插件项目根目录）：

```bash
npm run build
mkdir -p release/my-plugin && cp -r plugin.json dist assets preview release/my-plugin/ 2>/dev/null
cd release && zip -r my-plugin-0.1.0.zip my-plugin
```

## 分发方式

- **ZIP**：用户在「设置 → 插件 → 安装 → 从 GitHub / ZIP 安装…」里选本地 ZIP 或填 ZIP 地址。
- **GitHub 仓库**：同一入口填 `owner/repo`（可指定分支）。仓库里任意层级含 `plugin.json` 的目录都会被识别。适合把多个插件放在一个仓库里。
- 读取时可勾选「使用代理」。安装时会核对 sha256，保证装上的就是刚才预览过的包。

第三方来源安装的插件在详情里标为「非官方插件」。「官方」标记只来自 AIPP 官方目录，第三方无法获得。

## 官方插件发布流程（仅 AIPP 仓库维护者）

官方插件放在 AIPP 仓库的 `plugin/` 下，用打包工作流发布：

1. 修改插件代码并提升 `version`；依赖新宿主能力时同时提高 `minAippVersion`。
2. 推送标签：`plugins-vX.Y.Z` 打包除 Office 预览外的全部插件（这个号是批次号，与插件版本无关）；`plugin-<code>-vX.Y.Z` 只打一个插件。这两种标签都不会触发应用发版。
3. 在 AIPP-helper 同步 `official-plugins.json` 和预览图，然后部署。部署完成才算发布。

helper 根据请求头 `X-AIPP-Version` 为每个插件返回 `minAippVersion` 不高于客户端版本的最新一版，所以旧客户端仍能拿到它能运行的旧版。已发布的条目不要修改，只新增条目。
