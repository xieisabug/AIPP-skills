# Avatar & Accessory Plugin Reference (`avatarType` + `declarative`)

Assistant avatars and face/head accessories can be shipped as **pure declarative JSON plugins** with no `dist/main.js` and no frontend build step. They automatically inherit all 53 semantic avatar animation states, eye gaze tracking, built-in/plugin accessories, and preset accessory actions, and work identically on Desktop and Android.

Source of truth:
- `docs/avatar-plugin-development.md`
- `src-tauri/src/plugin/avatar_assets.rs` (schema + security/bounds validation)
- `src/components/avatar/DeclarativeArtwork.tsx` & `src/components/avatar/avatarRegistry.ts`
- Reference example: `plugin/cat-avatar-plugin/`

---

## 1. Directory layout & `plugin.json`

```text
plugin/<plugin-code>/
├── plugin.json
├── avatars/
│   └── cat.json
├── accessories/
│   ├── fish-clip.json
│   └── star-glasses.json
└── README.md                   # optional
```

```json
{
  "id": "cat-avatar-plugin",
  "code": "cat-avatar-plugin",
  "name": "小猫形象插件",
  "version": "0.1.0",
  "description": "Declarative vector avatar & accessory pack.",
  "author": "AIPP",
  "minAippVersion": "0.5.0",
  "pluginTypes": ["avatarType"],
  "runtime": {
    "type": "declarative"
  },
  "contributions": {
    "avatars": ["avatars/cat.json"],
    "accessories": ["accessories/fish-clip.json", "accessories/star-glasses.json"]
  }
}
```

Key rules:
- Set `runtime.type` to `"declarative"` — backend treats `plugin.json` as the entry (no `dist/main.js` required) and allows mobile enablement by default without `mobile.supported` boilerplate (must not declare `permissions`, `hooks`, or `bangs`).
- You may also attach `contributions.avatars` / `contributions.accessories` to an existing `js` plugin (e.g. `themeType`) to ship matching avatars alongside a theme.
- Each item in `contributions.avatars` / `contributions.accessories` can be either a relative JSON path (containing a single object or an array of objects) or an inline JSON object.
- Registered global IDs are namespaced as `<plugin_code>:<local_id>` (e.g. `cat-avatar-plugin:cat`).

---

## 2. Whitelisted `VectorLayer` primitives

Both avatar `parts[]` and accessory `layers[]` use the same safe SVG primitive schema (no raw SVG markup / no scriptable attributes):

| Field | Allowed values |
|---|---|
| `type` | `"path"` \| `"rect"` \| `"circle"` \| `"ellipse"` |
| `d` | Required for `path`. Standard SVG path commands (`M/L/H/V/C/S/Q/T/A/Z`) and numbers only, ≤ 16 KiB |
| `x`, `y`, `width`, `height`, `rx`, `ry` | Geometry for `rect` |
| `cx`, `cy`, `r` | Geometry for `circle` |
| `cx`, `cy`, `rx`, `ry` | Geometry for `ellipse` |
| `fill` / `stroke` | Color slot (`"primary"` \| `"secondary"` \| `"white"` \| `"core"` \| `"none"` \| `"white-edge"`) or hex `#RRGGBB` |
| `fillOpacity` / `strokeOpacity` / `opacity` | `0` to `1` |
| `strokeWidth` | `0` to `120` |
| `strokeLinecap` / `strokeLinejoin` | `butt\|round\|square` / `miter\|round\|bevel` |
| `whiteEdge` | `boolean` — adds subtle `#E4E4E4` non-scaling stroke when resolved fill is `#FFFFFF` |
| `transform` | Structured object `{ x?, y?, rotate?, scale?, scaleX?, scaleY? }` |

Color slot semantics:
- `primary` / `secondary`: user-editable colors in the assistant appearance editor.
- `core`: follows `secondary`, or `currentColor` when using default black/white.
- `#RRGGBB`: fixed accent color (inner ears, nose, blush, stripes) that stays constant when the user recolors `primary`/`secondary`.

---

## 3. Avatar schema (510 × 510 rig)

Draw every avatar inside the **510 × 510 coordinate system** centered at `(255, 255)` with visual width near 460–507 units so it looks balanced at 22px, 32px, 44px, and 200px:

```json
{
  "schemaVersion": 1,
  "id": "cat",
  "label": "小猫",
  "description": "Optional description",
  "artworkScale": 1.05,
  "faceColorSlot": "primary",
  "eyeColor": "#111A2D",
  "eyeScale": 1.0,
  "defaultColors": { "primary": "#FFF4D6", "secondary": "#E08A4F" },
  "parts": [ /* 1..32 VectorLayers, bottom to top */ ],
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

Anchor guidelines:
- **`face` (required)**: center between the two eyes (`-44, 0` and `+44, 0` in local face coordinates). All `eyes` accessories also mount here.
- **`crown`**: top-center of head (hats, crowns, sprout, rotor, nightcap).
- **`headphones`**: headband apex; tune `scaleY` for earcup drop.
- **`clip`**: side hair-clip position (`rotation` aligns the clip to the silhouette edge).
- **`propDock`**: floating rest position when glasses are taken off.
- `crown`, `headphones`, `clip`, and `propDock` are optional; backend fills safe defaults if omitted.
- `faceColorSlot`: `"primary" | "secondary" | "white"` tells the eye renderer which background color sits behind the eyes for automatic contrast ink selection.

---

## 4. Accessory schema

Draw every accessory around local origin `(0, 0)`:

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
  "layers": [ /* 1..32 VectorLayers */ ]
}
```

- `slot`: `"eyes"` (face) or `"head"` (headwear).
- `anchor`:
  - `slot = "eyes"` → must be `"face"`.
  - `slot = "head"` → `"crown"` (default), `"headphones"`, or `"clip"`.
- `followGaze`: only meaningful for `slot = "eyes"` (`true` moves slightly with eye gaze like eyebrows; `false` stays anchored to face like glasses/blush).
- `previewViewBox`: 4 numbers (`minX minY width height`) used for editor 32px buttons and Plugin Center preview cards.
- `action`: `null` (static) or one of the host's preset actions:
  - Face: `"glasses"` (float off to `propDock` and return), `"peer"` (lift & squint), `"blush"`, `"blink"`, `"twirl"`, `"smile"`
  - Head: `"hat"` (tip up), `"straighten-crown"` (tilt & look up & straighten), `"listen"`, `"jingle"`, `"sprout-sway"`, `"fly"`, `"doze"`

---

## 5. Validation limits, packaging & fallback

- Backend enforces on install preview and load:
  - `local_id`: `^[a-z0-9][a-z0-9_-]{0,47}$`, unique within plugin.
  - Limits: ≤ 32 avatars, ≤ 64 accessories per plugin; ≤ 32 layers per asset; ≤ 256 KiB per JSON file; ≤ 16 KiB per `path.d`.
  - Relative paths only — `..`, absolute paths, and symlink escapes outside the plugin dir are rejected.
- Packaging: `scripts/package-official-plugins.js` detects `runtime.type === "declarative"`, skips `npm run build` / `dist/`, and packages `plugin.json` + `avatars/` + `accessories/` into `.aipp-plugin.zip`.
- Graceful fallback: disabling/uninstalling a plugin or syncing an appearance to a device without the plugin keeps the stored `<plugin_code>:<id>` intact in SQLite, renders a fallback `pebble` / skips the missing accessory, and automatically restores once the plugin is available again.
