#!/usr/bin/env node
// 把脚本式 AIPP 插件构建成单个 dist/main.js。
//
// TypeScript 6 起不再支持 outFile 和 module: none。这里用 tsc 做类型检查并把每个源文件输出到
// outDir（默认 dist/.build），再按 tsconfig.json 里 files 的顺序拼接成 dist/main.js，
// 去掉每段开头的 "use strict"，最后删除中间目录。
//
// 用法：在插件项目根目录运行 `node build.mjs`，或 `node build.mjs <插件目录>`。
// 需要先 `npm install`（devDependencies 里有 typescript 和 @types/react）。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createRequire } from "node:module";

const pluginDir = path.resolve(process.argv[2] ?? process.cwd());
const tsconfigPath = path.join(pluginDir, "tsconfig.json");
// tsconfig.json 按严格 JSON 解析，不要写注释或尾逗号。
const tsconfig = JSON.parse(fs.readFileSync(tsconfigPath, "utf8"));
const options = tsconfig.compilerOptions ?? {};
const outDir = path.join(pluginDir, options.outDir ?? "dist/.build");
const rootDir = path.join(pluginDir, options.rootDir ?? "src");
const output = path.join(pluginDir, "dist", "main.js");

let tscBin;
try {
    // typescript 的 exports 不公开 bin/tsc，先定位 package.json 再拼路径。
    const pkg = createRequire(path.join(pluginDir, "package.json")).resolve("typescript/package.json");
    tscBin = path.join(path.dirname(pkg), "bin", "tsc");
    if (!fs.existsSync(tscBin)) throw new Error("missing bin/tsc");
} catch {
    console.error(`找不到 typescript。请先在 ${pluginDir} 运行 npm install。`);
    process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
try {
    execFileSync(process.execPath, [tscBin, "-p", tsconfigPath], { cwd: pluginDir, stdio: "inherit" });
} catch {
    console.error("tsc 编译失败，dist/main.js 未更新。");
    process.exit(1);
}

const sources = (tsconfig.files ?? []).filter((file) => !file.endsWith(".d.ts"));
if (!sources.length) {
    console.error('tsconfig.json 必须在 "files" 中按加载顺序列出插件源码。');
    process.exit(1);
}

const parts = sources.map((file) => {
    const relative = path.relative(rootDir, path.join(pluginDir, file)).replace(/\.tsx?$/, ".js");
    const emitted = path.join(outDir, relative);
    if (!fs.existsSync(emitted)) {
        throw new Error(`没有找到 ${file} 的编译结果 ${emitted}。源码必须位于 rootDir（${options.rootDir ?? "src"}）下。`);
    }
    // 拼接后的文件作为普通脚本运行；顶部的 "use strict" 会让整个文件变成严格模式，所以去掉。
    return fs.readFileSync(emitted, "utf8").replace(/^"use strict";\r?\n/, "").trimEnd();
});

fs.mkdirSync(path.dirname(output), { recursive: true });
// 只有类型声明的源文件编译后为空，跳过它们。
const bundle = `${parts.filter(Boolean).join("\n")}\n`;
fs.writeFileSync(output, bundle, "utf8");
fs.rmSync(outDir, { recursive: true, force: true });

// 粗检：入口里应当把插件类挂到 window["<code>"]。
try {
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, "plugin.json"), "utf8"));
    const code = manifest.code ?? manifest.id;
    if (code && !bundle.includes(`"${code}"`) && !bundle.includes(`'${code}'`)) {
        console.warn(`警告：dist/main.js 里没有找到 "${code}"。确认已执行 (window as any)["${code}"] = 插件类。`);
    }
} catch {
    console.warn("警告：未能读取 plugin.json，跳过入口挂载检查。");
}

console.log(`已生成 ${path.relative(pluginDir, output)}（${sources.length} 个源文件）`);
