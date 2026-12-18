#!/usr/bin/env node
// Quality Gate token sweep. Fails when components/ or app/ use a raw colour, a raw duration or a
// raw font size instead of a token from app/globals.css. Run: npm run check:tokens
//
// A line that must hold a literal (for example a <meta> theme-color) carries the marker
// "tokens-allow:" followed by the reason. Keep those rare.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

const root = process.cwd();
const DIRS = ["components", "app"];
const EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);
// The token file is the one place raw values live.
const ALLOWED_FILES = new Set([join("app", "globals.css")]);

const RULES = [
  { kind: "raw colour", re: /(?<![\w&/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g },
  { kind: "raw colour", re: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/g },
  { kind: "raw colour", re: /\b(?:bg|text|border|fill|stroke|ring|outline|from|to|via|decoration|shadow)-\[(?:#|rgb|hsl|oklch)/g },
  { kind: "raw duration", re: /\b(?:duration|delay)-(?:\d+|\[[^\]]+\])/g },
  { kind: "raw duration", re: /(?<![\w.-])\d+(?:\.\d+)?m?s\b/g },
  { kind: "raw duration", re: /\banimation(?:Duration|Begin)\s*[=:]\s*\{?\s*\d+/g },
  { kind: "raw font size", re: /\btext-\[\d+(?:\.\d+)?(?:px|rem|em)\]/g },
  { kind: "raw font size", re: /\bfont-?[sS]ize\s*[=:]\s*\{?\s*["'`]?\d+(?:\.\d+)?(?:px)?/g },
];

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (EXTS.has(extname(name))) out.push(full);
  }
  return out;
}

// Strips // and /* */ comments so prose such as "a 150ms fade" in a comment is not a hit.
function stripComments(line, state) {
  let out = "";
  let i = 0;
  while (i < line.length) {
    if (state.inBlock) {
      const end = line.indexOf("*/", i);
      if (end === -1) return out;
      state.inBlock = false;
      i = end + 2;
      continue;
    }
    const block = line.indexOf("/*", i);
    const lineComment = line.slice(i).search(/(?<![:"'`])\/\//);
    const lc = lineComment === -1 ? -1 : i + lineComment;
    if (block !== -1 && (lc === -1 || block < lc)) {
      out += line.slice(i, block);
      state.inBlock = true;
      i = block + 2;
      continue;
    }
    if (lc !== -1) return out + line.slice(i, lc);
    return out + line.slice(i);
  }
  return out;
}

const hits = [];
for (const dir of DIRS) {
  for (const file of walk(join(root, dir), [])) {
    const rel = relative(root, file);
    if (ALLOWED_FILES.has(rel)) continue;
    const state = { inBlock: false };
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((raw, index) => {
        if (raw.includes("tokens-allow:")) return;
        const line = stripComments(raw, state);
        for (const { kind, re } of RULES) {
          for (const m of line.matchAll(re)) {
            hits.push(`${rel.split(sep).join("/")}:${index + 1}: ${kind}: ${m[0].trim()}`);
          }
        }
      });
  }
}

if (hits.length) {
  console.error(hits.join("\n"));
  console.error(`\ncheck:tokens found ${hits.length} raw value(s). Use a token from app/globals.css (see docs/DESIGN_SYSTEM.md).`);
  process.exit(1);
}
console.log("check:tokens: no raw colours, durations or font sizes outside app/globals.css.");
