// Seleciona o "starter pack": jogos Flash que vão embutidos no EXE/APK (offline).
// Prioriza destaques da home e os primeiros jogos de cada canal até um limite de tamanho.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "raw.json"), "utf8"));
const swfMap = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "swf-map.json"), "utf8"));
const CAP = Number(process.env.CAP_MB || 320) * 1024 * 1024;

const gameByPath = new Map(raw.games.map((g) => [g.path, g]));

// ordem de prioridade: home, canais na ordem do menu
const priority = [];
const pushList = (slug, n) => {
  for (const item of (raw.channelGames[slug] || []).slice(0, n)) priority.push(item.path);
};
pushList("top", 66);
pushList("novos", 40);
for (const group of raw.groups) for (const slug of group.channels) pushList(slug, 8);
pushList("top", 999);
pushList("novos", 999);
for (const [slug] of Object.entries(raw.channelGames)) pushList(slug, 999);

const chosen = [];
const files = new Set();
let total = 0;
for (const p of priority) {
  const game = gameByPath.get(p);
  if (!game || game.type !== "swf") continue;
  const file = swfMap[game.url];
  if (!file || files.has(file)) continue;
  const full = path.join(ROOT, "assets", "swf", file);
  if (!fs.existsSync(full)) continue;
  const size = fs.statSync(full).size;
  if (total + size > CAP) continue;
  files.add(file);
  chosen.push({ path: p, file, size });
  total += size;
}

const out = { capMb: CAP / 1048576, totalMb: +(total / 1048576).toFixed(1), count: chosen.length, games: chosen };
fs.writeFileSync(path.join(ROOT, "_build", "starter.json"), JSON.stringify(out, null, 1));
fs.writeFileSync(
  path.join(ROOT, "starter-pack.txt"),
  [
    "# Jogos Flash embutidos no EXE e no APK (funcionam offline de fábrica).",
    "# Os demais jogos Flash usam o arquivo original em static.jogalo.com,",
    "# servido pelo proxy do app e guardado em cache na primeira execução.",
    ...chosen.map((c) => c.path.replace(/^\//, "")),
    "",
  ].join("\n"),
  "utf8",
);
console.log(`starter pack: ${chosen.length} jogos, ${out.totalMb} MB`);
