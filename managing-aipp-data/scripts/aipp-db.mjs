#!/usr/bin/env bun
// AIPP 数据库工具：定位数据目录、读取真实表结构、只读查询、备份、带备份的写入。
// 零依赖。优先在 Bun 下运行（bun:sqlite），也可用 Node >= 22.13（node:sqlite）。
// AIPP 自带的 Bun 位于 <数据目录>/bun/bin/bun（Windows 为 bun.exe），PATH 里找不到 bun 时用它。
//
// 用法：
//   bun aipp-db.mjs paths
//   bun aipp-db.mjs tables <db> [--count]
//   bun aipp-db.mjs schema <db> [table]
//   bun aipp-db.mjs query <db> "<SQL>" [--limit 200] [--attach mcp,assistant]
//   bun aipp-db.mjs backup <db>
//   bun aipp-db.mjs exec <db> "<SQL>" --yes [--attach ...]
// <db>：conversation | assistant | llm | mcp | plugin | system | artifacts | sync
//       artifact:<db_id> | plugin:<plugin_code> | 任意 .db 绝对路径
// 通用参数：--data-dir <目录>（或环境变量 AIPP_DATA_DIR）覆盖默认数据目录。

import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { homedir, platform } from "node:os";
import { basename, isAbsolute, join } from "node:path";

const IDENTIFIER = "com.xieisabug.aipp";
const MAIN_DBS = ["conversation", "assistant", "llm", "mcp", "plugin", "system", "artifacts", "sync"];
const BUSY_TIMEOUT_MS = 5000;

function usage(message) {
  if (message) console.error(`错误：${message}\n`);
  console.error(`用法：
  aipp-db.mjs paths
  aipp-db.mjs tables <db> [--count]
  aipp-db.mjs schema <db> [table]
  aipp-db.mjs query <db> "<SQL>" [--limit 200] [--attach mcp,assistant]
  aipp-db.mjs backup <db>
  aipp-db.mjs exec <db> "<SQL>" --yes [--attach ...]
<db>: ${MAIN_DBS.join(" | ")} | artifact:<db_id> | plugin:<plugin_code> | 绝对路径.db
通用参数：--data-dir <目录>（或 AIPP_DATA_DIR）`);
  process.exit(2);
}

function parseArgs(argv) {
  const positional = [];
  const flags = { attach: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--yes") flags.yes = true;
    else if (arg === "--count") flags.count = true;
    else if (arg === "--data-dir") flags.dataDir = argv[++i];
    else if (arg === "--limit") flags.limit = Number(argv[++i]);
    else if (arg === "--attach") flags.attach.push(...String(argv[++i] ?? "").split(",").filter(Boolean));
    else if (arg === "-h" || arg === "--help") usage();
    else positional.push(arg);
  }
  return { positional, flags };
}

function defaultDataDir() {
  const home = homedir();
  switch (platform()) {
    case "win32":
      return join(process.env.APPDATA || join(home, "AppData", "Roaming"), IDENTIFIER);
    case "darwin":
      return join(home, "Library", "Application Support", IDENTIFIER);
    default:
      return join(process.env.XDG_DATA_HOME || join(home, ".local", "share"), IDENTIFIER);
  }
}

function resolveDb(dataDir, name) {
  if (!name) usage("缺少 <db>");
  if (isAbsolute(name)) return { path: name, alias: aliasOf(basename(name, ".db")) };
  if (name.startsWith("artifact:")) {
    const id = name.slice("artifact:".length);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) usage(`artifact db_id 不合法：${id}`);
    return { path: join(dataDir, "artifact_data", `${id}.db`), alias: aliasOf(`artifact_${id}`) };
  }
  if (name.startsWith("plugin:")) {
    const code = name.slice("plugin:".length);
    if (!/^[A-Za-z0-9_.-]+$/.test(code) || code.includes("..")) usage(`插件 code 不合法：${code}`);
    return { path: join(dataDir, "plugin_data", `${code}.db`), alias: aliasOf(`plugin_${code}`) };
  }
  const base = name.replace(/\.db$/, "");
  if (!MAIN_DBS.includes(base)) usage(`未知数据库：${name}`);
  return { path: join(dataDir, "db", `${base}.db`), alias: base };
}

function aliasOf(text) {
  return text.replace(/[^A-Za-z0-9_]/g, "_");
}

function sqlString(text) {
  return `'${String(text).replace(/'/g, "''")}'`;
}

async function openDb(path, { readonly }) {
  if (!existsSync(path)) throw new Error(`数据库不存在：${path}`);
  let handle;
  if (globalThis.Bun) {
    const { Database } = await import("bun:sqlite");
    const db = readonly ? new Database(path, { readonly: true }) : new Database(path);
    handle = {
      exec: (sql) => db.exec(sql),
      all: (sql) => db.query(sql).all(),
      iterate: (sql) => db.query(sql).iterate(),
      close: () => db.close(),
    };
  } else {
    let sqlite;
    try {
      sqlite = await import("node:sqlite");
    } catch {
      throw new Error("当前 Node 不支持 node:sqlite（需要 >= 22.13）。请改用 Bun：<数据目录>/bun/bin/bun");
    }
    const db = new sqlite.DatabaseSync(path, { readOnly: readonly });
    handle = {
      exec: (sql) => db.exec(sql),
      all: (sql) => db.prepare(sql).all(),
      iterate: (sql) => db.prepare(sql).iterate(),
      close: () => db.close(),
    };
  }
  handle.exec(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS};`);
  return handle;
}

function attachAll(db, dataDir, names) {
  for (const name of names) {
    const target = resolveDb(dataDir, name);
    if (!existsSync(target.path)) throw new Error(`要附加的数据库不存在：${target.path}`);
    db.exec(`ATTACH DATABASE ${sqlString(target.path)} AS ${target.alias};`);
  }
}

function toJson(value) {
  return JSON.stringify(
    value,
    (_key, v) => {
      if (typeof v === "bigint") return Number.isSafeInteger(Number(v)) ? Number(v) : v.toString();
      if (v instanceof Uint8Array) return `<blob ${v.byteLength} bytes>`;
      if (v && v.type === "Buffer" && Array.isArray(v.data)) return `<blob ${v.data.length} bytes>`;
      return v;
    },
    2,
  );
}

function listDir(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".db"))
    .map((file) => ({ file, bytes: statSync(join(dir, file)).size }));
}

function cmdPaths(dataDir) {
  const bun = join(dataDir, "bun", "bin", platform() === "win32" ? "bun.exe" : "bun");
  const mainDbs = MAIN_DBS.map((name) => {
    const path = join(dataDir, "db", `${name}.db`);
    return { name, path, exists: existsSync(path), bytes: existsSync(path) ? statSync(path).size : 0 };
  });
  console.log(
    toJson({
      dataDir,
      dataDirExists: existsSync(dataDir),
      dbDir: join(dataDir, "db"),
      backupsDir: join(dataDir, "db", "backups"),
      mainDbs,
      artifactDbs: listDir(join(dataDir, "artifact_data")).map((f) => ({ ...f, db: `artifact:${f.file.replace(/\.db$/, "")}` })),
      pluginDbs: listDir(join(dataDir, "plugin_data")).map((f) => ({ ...f, db: `plugin:${f.file.replace(/\.db$/, "")}` })),
      bundledBun: { path: bun, exists: existsSync(bun) },
    }),
  );
}

async function cmdTables(dataDir, name, flags) {
  const target = resolveDb(dataDir, name);
  const db = await openDb(target.path, { readonly: true });
  try {
    const tables = db.all("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name");
    if (flags.count) {
      for (const table of tables) {
        if (table.type !== "table") continue;
        table.rows = db.all(`SELECT count(*) AS n FROM "${table.name.replace(/"/g, '""')}"`)[0].n;
      }
    }
    console.log(toJson({ db: target.path, tables }));
  } finally {
    db.close();
  }
}

async function cmdSchema(dataDir, name, table) {
  const target = resolveDb(dataDir, name);
  const db = await openDb(target.path, { readonly: true });
  try {
    const rows = table
      ? db.all(`SELECT type, name, sql FROM sqlite_master WHERE tbl_name = ${sqlString(table)} AND sql IS NOT NULL ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'view' THEN 1 WHEN 'index' THEN 2 ELSE 3 END, name`)
      : db.all("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL ORDER BY name");
    if (table && rows.length === 0) throw new Error(`表不存在：${table}`);
    console.log(`-- ${target.path}`);
    for (const row of rows) console.log(`${row.sql};\n`);
  } finally {
    db.close();
  }
}

async function cmdQuery(dataDir, name, sql, flags) {
  if (!sql) usage("缺少 SQL");
  const limit = Number.isFinite(flags.limit) && flags.limit > 0 ? flags.limit : 200;
  const target = resolveDb(dataDir, name);
  const db = await openDb(target.path, { readonly: true });
  try {
    attachAll(db, dataDir, flags.attach);
    const rows = [];
    let truncated = false;
    for (const row of db.iterate(sql)) {
      if (rows.length >= limit) {
        truncated = true;
        break;
      }
      rows.push(row);
    }
    console.log(toJson({ db: target.path, count: rows.length, truncated, limit, rows }));
  } finally {
    db.close();
  }
}

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function backup(dataDir, target) {
  const dir = join(dataDir, "db", "backups");
  mkdirSync(dir, { recursive: true });
  const stem = `${basename(target.path, ".db")}-${timestamp()}`;
  let out = join(dir, `${stem}.db`);
  for (let n = 2; existsSync(out); n++) out = join(dir, `${stem}-${n}.db`);
  const db = await openDb(target.path, { readonly: true });
  try {
    db.exec(`VACUUM INTO ${sqlString(out)};`);
  } finally {
    db.close();
  }
  return out;
}

async function cmdBackup(dataDir, name) {
  const target = resolveDb(dataDir, name);
  const out = await backup(dataDir, target);
  console.log(toJson({ db: target.path, backup: out, bytes: statSync(out).size }));
}

async function cmdExec(dataDir, name, sql, flags) {
  if (!sql) usage("缺少 SQL");
  if (!flags.yes) usage("exec 会修改用户数据，确认已读过 hazards 并得到用户同意后加 --yes");
  const target = resolveDb(dataDir, name);
  const backups = [await backup(dataDir, target)];
  for (const extra of flags.attach) backups.push(await backup(dataDir, resolveDb(dataDir, extra)));
  const db = await openDb(target.path, { readonly: false });
  try {
    attachAll(db, dataDir, flags.attach);
    const before = db.all("SELECT total_changes() AS n")[0].n;
    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(sql);
      db.exec("COMMIT;");
    } catch (error) {
      db.exec("ROLLBACK;");
      throw new Error(`已回滚，未做任何修改：${error.message}`);
    }
    const after = db.all("SELECT total_changes() AS n")[0].n;
    console.log(
      toJson({
        db: target.path,
        changedRows: Number(after) - Number(before),
        backups,
        note: "AIPP 运行中缓存的配置（如 feature_config）需重启应用才会生效",
      }),
    );
  } finally {
    db.close();
  }
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command, dbName, third] = positional;
  const dataDir = flags.dataDir || process.env.AIPP_DATA_DIR || defaultDataDir();
  switch (command) {
    case "paths":
      return cmdPaths(dataDir);
    case "tables":
      return cmdTables(dataDir, dbName, flags);
    case "schema":
      return cmdSchema(dataDir, dbName, third);
    case "query":
      return cmdQuery(dataDir, dbName, third, flags);
    case "backup":
      return cmdBackup(dataDir, dbName);
    case "exec":
      return cmdExec(dataDir, dbName, third, flags);
    default:
      usage(command ? `未知命令：${command}` : undefined);
  }
}

main().catch((error) => {
  console.error(`错误：${error.message}`);
  process.exit(1);
});
