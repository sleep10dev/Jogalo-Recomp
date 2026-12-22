// Verifica se todos os links/ativos locais das páginas geradas existem.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SKIP = new Set(["_legacy", "_build", "assets", "data", "node_modules"]);
let pages = 0;
const broken = new Map();

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.name.endsWith(".html")) {
      pages++;
      const html = fs.readFileSync(full, "utf8");
      for (const match of html.matchAll(/(?:href|src)="([^"#?][^"]*)"/g)) {
        const attr = match[1].replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');
        if (/^(https?:|mailto:|javascript:|data:)/.test(attr)) continue;
        const target = path.resolve(path.dirname(full), attr.split("?")[0]);
        if (!fs.existsSync(target)) {
          const rel = path.relative(ROOT, full).replaceAll("\\", "/") + " -> " + attr + " => " + target;
          broken.set(rel, (broken.get(rel) || 0) + 1);
        }
      }
    }
  }
}

walk(ROOT);
console.log("paginas:", pages, "links quebrados:", broken.size);
for (const entry of [...broken.keys()].slice(0, 25)) console.log(" ", entry);
