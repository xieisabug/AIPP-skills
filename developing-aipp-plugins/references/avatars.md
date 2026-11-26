# 形象与配饰参考（avatarType + declarative）

助手形象和脸部/头部配饰可以做成纯声明式插件：只有 JSON，没有 `dist/main.js`，不需要构建，桌面端和 Android 都能用。形象自动获得宿主的全部表情动画、视线跟随和配饰挂载。

## 目录

1. 目录结构与 plugin.json
2. 矢量图层 VectorLayer
3. 形象（510×510 画布）
4. 配饰
5. 校验限制与回退

---

## 1. 目录结构与 plugin.json

```text
<plugin-code>/
├── plugin.json
├── avatars/cat.json
├── accessories/fish-clip.json
├── accessories/star-glasses.json
└── preview/1.webp        # 可选
```

```json
{
  "id": "cat-avatar-plugin",
  "code": "cat-avatar-plugin",
  "name": "小猫形象",
  "version": "0.1.1",
  "description": "萌系小猫助手形象，附带小鱼干发卡与星星眼镜两件配饰。",
  "author": "AIPP",
  "minAippVersion": "1.6.4",
  "runtime": { "type": "declarative" },
  "preview": ["preview/1.webp"],
  "pluginTypes": ["avatarType"],
  "contributions": {
    "avatars": ["avatars/cat.json"],
    "accessories": ["accessories/fish-clip.json", "accessories/star-glasses.json"]
  }
}
```

- `runtime.type` 必须是 `declarative`。入口就是 `plugin.json`，不需要 `entry`。
- 不能声明 `permissions`、`hooks`、`bangs`，否则移动端判为不兼容。
- 至少要有一个形象或配饰，否则不能安装。
- 每个条目可以是相对 JSON 路径（文件内放一个对象或对象数组），也可以直接写内联对象。
- 全局 ID 是 `<plugin_code>:<本地 id>`，例如 `cat-avatar-plugin:cat`。
- 已有的 `js` 插件（例如主题插件）也可以附带 `avatars` / `accessories`，配套发布形象。

## 2. 矢量图层 VectorLayer

形象的 `parts[]` 和配饰的 `layers[]` 用同一套安全图元，不接受原始 SVG：

| 字段 | 取值 |
|---|---|
| `type` | `path` / `rect` / `circle` / `ellipse` |
| `d` | `path` 必填，只允许 SVG 路径命令（M L H V C S Q T A Z）和数字，≤ 16 KiB |
| `x` `y` `width` `height` `rx` `ry` | `rect` 几何 |
| `cx` `cy` `r` | `circle` 几何 |
| `cx` `cy` `rx` `ry` | `ellipse` 几何 |
| `fill` / `stroke` | 颜色槽 `primary` / `secondary` / `white` / `core` / `none` / `white-edge`，或 `#RRGGBB` |
| `fillOpacity` / `strokeOpacity` / `opacity` | 0～1 |
| `strokeWidth` | 0～120 |
| `strokeLinecap` / `strokeLinejoin` | `butt`/`round`/`square`；`miter`/`round`/`bevel` |
| `whiteEdge` | 布尔；填充解析为纯白时加一圈浅灰描边 |
| `transform` | `{ x?, y?, rotate?, scale?, scaleX?, scaleY? }` |

颜色槽：

- `primary` / `secondary`：用户可在形象编辑器里改的两种颜色。
- `core`：跟随 `secondary`；默认黑白配色时为 `currentColor`。
- `#RRGGBB`：固定的点缀色（内耳、鼻子、腮红），用户改色时保持不变。

## 3. 形象（510×510 画布）

以 `(255, 255)` 为中心作画，可见宽度约 460～507，这样在 22px 到 200px 下都协调。

```json
{
  "schemaVersion": 1,
  "id": "cat",
  "label": "小猫",
  "description": "可选",
  "artworkScale": 1.05,
  "faceColorSlot": "primary",
  "eyeColor": "#111A2D",
  "eyeScale": 1.0,
  "defaultColors": { "primary": "#FFF4D6", "secondary": "#E08A4F" },
  "parts": [],
  "anchors": {
    "face":       { "x": 255, "y": 250, "scale": 1.12 },
    "crown":      { "x": 255, "y": 108, "scale": 0.92 },
    "headphones": { "x": 255, "y": 98,  "scale": 0.92, "scaleY": 0.88 },
    "clip":       { "x": 150, "y": 124, "scale": 0.92, "rotation": -22 },
    "propDock":   { "x": 408, "y": 356, "scale": 0.80, "rotation": -24 }
  },
  "colorLabels": { "primary": "脸部", "secondary": "毛色" },
  "capabilities": ["eyes", "headwear"]
}
```

- `parts`：1～32 个图层，从下到上绘制。
- `face`（必填）：两眼中点。眼睛位于局部坐标 `(-44, 0)` 和 `(44, 0)`，眼部配饰也挂在这里。
- `crown`：头顶中心（帽子、皇冠）。`headphones`：头箍顶点，用 `scaleY` 调耳罩下垂。`clip`：侧边发卡位置，`rotation` 贴合轮廓。`propDock`：摘下的眼镜漂浮停靠的位置。这四个可省略，宿主会补默认值。
- `faceColorSlot`：`primary`、`secondary` 或 `white`，说明眼睛背后是哪种颜色，用来自动选择眼睛的对比色。
- `capabilities`：`eyes` 和/或 `headwear`，声明能挂哪类配饰。

## 4. 配饰

以局部原点 `(0, 0)` 为中心作画：

```json
{
  "schemaVersion": 1,
  "id": "fish-clip",
  "label": "小鱼干发卡",
  "slot": "head",
  "anchor": "clip",
  "followGaze": false,
  "action": "jingle",
  "previewViewBox": "-68 -42 136 84",
  "layers": []
}
```

- `slot`：`eyes`（脸部）或 `head`（头部）。
- `anchor`：`slot` 为 `eyes` 时只能是 `face`；为 `head` 时是 `crown`（默认）、`headphones` 或 `clip`。
- `followGaze`：只对 `eyes` 有意义。`true` 会随视线轻微移动（如眉毛），`false` 固定在脸上（如眼镜、腮红）。
- `previewViewBox`：`minX minY width height`，用于编辑器按钮和插件市场预览。
- `action`：`null`（静止）或下列预设动作之一：`blink`、`smile`、`glasses`、`hat`、`peer`、`blush`、`jingle`、`butterfly`、`raise-brow`、`listen`、`straighten-crown`、`twirl`、`fly`、`sprout-sway`、`doze`。
- `layers`：1～32 个图层。

## 5. 校验限制与回退

安装预检和加载时都会校验：

- 本地 id 匹配 `^[a-z0-9][a-z0-9_-]{0,47}$`，在插件内唯一；`label` 非空且不超过 32 个字符。
- 每个插件最多 32 个形象、64 个配饰；每个资源最多 32 个图层；单个 JSON 文件 ≤ 256 KiB；`path.d` ≤ 16 KiB。
- `schemaVersion` 只能是 1。
- 只接受相对路径。`..`、绝对路径和指向插件目录外的符号链接都会被拒绝。

插件停用、卸载，或形象同步到没装这个插件的设备时：

- 数据库里保存的 `<plugin_code>:<id>` 保持不变。
- 界面显示默认形象，缺失的配饰不显示。
- 插件重新可用后自动恢复。

参考：`cat-avatar-plugin`。
