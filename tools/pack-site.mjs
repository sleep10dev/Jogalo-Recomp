// Monta dist/web: cópia estática do site com o starter pack de jogos Flash.
// Jogos fora do starter pack passam a apontar para o arquivo original (proxy do app).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "dist", "web");
const starter = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "starter.json"), "utf8"));
const swfMap = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "swf-map.json"), "utf8"));
const remoteByFile = new Map(Object.entries(swfMap).map(([url, file]) => [file, url]));

const starterFiles = new Set(starter.games.map((g) => g.file));
const SKIP = new Set([
  "_build",
  "_legacy",
  "dist",
  "desktop",
  "android",
  "tools",
  "node_modules",
  ".git",
  "assets",
  "data",
]);
const ASSET_DIRS = ["assets/css", "assets/js", "assets/img", "assets/vendor"];
const SWF_DIR = path.join(ROOT, "assets", "swf");

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function copyTree(from, to) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else copyFile(src, dst);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// páginas e diretórios de canal/jogo
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (entry.name.startsWith(".") || SKIP.has(entry.name)) continue;
  const src = path.join(ROOT, entry.name);
  if (entry.isDirectory()) {
    copyTree(src, path.join(OUT, entry.name));
  } else if (/\.(html|xml|txt)$/.test(entry.name)) {
    copyFile(src, path.join(OUT, entry.name));
  }
}

// assets estáticos (imagens, css, js, ruffle)
for (const dir of ASSET_DIRS) copyTree(path.join(ROOT, dir), path.join(OUT, dir));
copyTree(path.join(ROOT, "data"), path.join(OUT, "data"));

// starter pack de SWFs
for (const file of starterFiles) {
  const src = path.join(SWF_DIR, file);
  if (fs.existsSync(src)) copyFile(src, path.join(OUT, "assets", "swf", file));
}

// jogos sem arquivo local passam a usar a URL original (proxy do desktop/android)
let rewritten = 0;
let missing = 0;
const rewritePage = (file) => {
  let html = fs.readFileSync(file, "utf8");
  if (!html.includes("../assets/swf/")) return;
  const updated = html.replace(/data-src="\.\.\/assets\/swf\/([^"]+)"/g, (match, name) => {
    if (starterFiles.has(name)) return match;
    const remote = remoteByFile.get(name);
    if (!remote) {
      missing++;
      return match;
    }
    rewritten++;
    return `data-src="${remote}"`;
  });
  if (updated !== html) fs.writeFileSync(file, updated, "utf8");
};

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".html")) rewritePage(full);
  }
};
walk(OUT);

const size = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const full = path.join(dir, entry.name);
    return sum + (entry.isDirectory() ? size(full) : fs.statSync(full).size);
  }, 0);

console.log(
  `dist/web pronto: ${(size(OUT) / 1048576).toFixed(0)} MB · ${starterFiles.size} SWFs locais · ` +
    `${rewritten} páginas usando URL original${missing ? ` · ${missing} sem URL` : ""}`,
);
