#!/usr/bin/env node
// Validate every skill folder in this repository. Zero dependencies; run with `node scripts/check-skills.mjs`
// (or `bun scripts/check-skills.mjs`). Exits 1 when any error is found; warnings do not fail.

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALLOWED_TOP_LEVEL = new Set(["SKILL.md", "references", "scripts", "assets"]);
const MAX_FILE_BYTES = 1024 * 1024; // load_skill refuses larger files
const errors = [];
const warnings = [];

function frontmatter(text, dir) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[0] !== "---") return null;
  const end = lines.indexOf("---", 1);
  if (end < 0) return null;
  const data = {};
  let parent = null;
  for (const line of lines.slice(1, end)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const nested = /^\s{2,}([\w-]+):\s*(.*)$/.exec(line);
    const top = /^([\w-]+):\s*(.*)$/.exec(line);
    const unquote = (v) => v.replace(/^(["'])(.*)\1$/, "$2");
    const field = top ?? nested;
    if (field && !/^["']/.test(field[2]) && /:(?:\s|$)/.test(field[2])) {
      errors.push(`${dir}: quote the YAML value for ${field[1]} when it contains a mapping separator`);
    }
    if (top) {
      parent = top[2] === "" ? top[1] : null;
      data[top[1]] = top[2] === "" ? {} : unquote(top[2]);
    } else if (nested && parent) {
      data[parent][nested[1]] = unquote(nested[2]);
    }
  }
  return { data, bodyStart: end + 1, lines };
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const skillDirs = readdirSync(root, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !e.name.startsWith(".") && existsSync(join(root, e.name, "SKILL.md")))
  .map((e) => e.name);

for (const name of readdirSync(root, { withFileTypes: true })) {
  if (name.isDirectory() && !name.name.startsWith(".") && name.name !== "scripts" && !skillDirs.includes(name.name)) {
    errors.push(`${name.name}/: top-level folder without SKILL.md`);
  }
}

for (const dir of skillDirs) {
  const base = join(root, dir);
  const at = (msg) => `${dir}: ${msg}`;
  const text = readFileSync(join(base, "SKILL.md"), "utf8");
  const fm = frontmatter(text, dir);
  if (!fm) {
    errors.push(at("SKILL.md has no closed YAML frontmatter"));
    continue;
  }
  const { data, lines, bodyStart } = fm;
  if (data.name !== dir) errors.push(at(`frontmatter name "${data.name}" must equal folder name`));
  if (!NAME.test(dir) || dir.length > 64) errors.push(at("folder name must be lowercase kebab-case, ≤64 chars"));
  const description = typeof data.description === "string" ? data.description : "";
  if (!description) errors.push(at("description is required"));
  if (description.length > 1024) errors.push(at(`description is ${description.length} chars (max 1024)`));
  if (/[<>]/.test(description)) errors.push(at("description must not contain < or >"));
  if (!data.metadata?.version) errors.push(at("metadata.version is required"));
  if (!data.metadata?.author) warnings.push(at("metadata.author is missing"));
  for (const key of Object.keys(data)) {
    if (!["name", "description", "metadata", "license", "compatibility", "allowed-tools"].includes(key)) {
      warnings.push(at(`unexpected frontmatter key "${key}"`));
    }
  }
  const bodyLines = lines.length - bodyStart;
  if (bodyLines > 500) errors.push(at(`SKILL.md body is ${bodyLines} lines (max 500)`));
  else if (bodyLines > 220) warnings.push(at(`SKILL.md body is ${bodyLines} lines; move detail to references/`));

  for (const entry of readdirSync(base)) {
    if (!entry.startsWith(".") && !ALLOWED_TOP_LEVEL.has(entry)) {
      errors.push(at(`unexpected top-level entry "${entry}" (use references/, scripts/, assets/)`));
    }
  }

  const files = walk(base).filter((f) => !relative(base, f).split(/[\\/]/).some((p) => p.startsWith(".") || p === "node_modules"));
  for (const file of files) {
    const rel = relative(base, file).replaceAll("\\", "/");
    if (statSync(file).size > MAX_FILE_BYTES) errors.push(at(`${rel} exceeds 1 MiB (load_skill cannot read it)`));
    if (!file.endsWith(".md")) continue;
    const content = readFileSync(file, "utf8");
    if (rel.startsWith("references/") && content.split("\n").length > 100 && !/^(#+\s*)?(目录|Contents)\s*$/m.test(content)) {
      warnings.push(at(`${rel} is over 100 lines without a 目录 section`));
    }
    // Every referenced supporting file must exist (markdown links and inline code paths).
    const refs = new Set();
    for (const m of content.matchAll(/\]\(((?:references|scripts|assets)\/[^)#\s]+)\)/g)) refs.add(m[1]);
    for (const m of content.matchAll(/`((?:references|scripts|assets)\/[\w./-]+\.\w+)`/g)) refs.add(m[1]);
    for (const ref of refs) {
      if (!existsSync(join(base, ref))) errors.push(at(`${rel} references missing file ${ref}`));
    }
    if (/(^|\n)[^`\n]*\\n[a-z]/.test(content.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, ""))) {
      warnings.push(at(`${rel} may contain a literal "\\n" outside code`));
    }
  }
}

for (const w of warnings) console.warn(`warn  ${w}`);
for (const e of errors) console.error(`error ${e}`);
console.log(`${skillDirs.length} skills checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
