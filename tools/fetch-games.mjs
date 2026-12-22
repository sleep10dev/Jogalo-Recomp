// Ferramenta de build: baixa os SWFs do starter pack (necessário em um clone limpo).
// Executa depois de `node _build/build.mjs`. Lê starter-pack.txt e as URLs data-remote.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const listPath = path.join(ROOT, "starter-pack.txt");
const DIR = path.join(ROOT, "assets", "swf");
fs.mkdirSync(DIR, { recursive: true });

const games = fs
  .readFileSync(listPath, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));

let done = 0;
const failures = [];

async function fetchGame(rel) {
  const page = path.join(ROOT, rel);
  if (!fs.existsSync(page)) {
    failures.push(`${rel} (página não encontrada)`);
    return;
  }
  const html = fs.readFileSync(page, "utf8");
  const remote = /data-remote="(https:\/\/static\.jogalo\.com\/j\/[^"]+)"/.exec(html);
  if (!remote) {
    failures.push(`${rel} (sem URL de SWF)`);
    return;
  }
  const url = remote[1];
  const file = path.join(DIR, url.split("/").pop());
  if (fs.existsSync(file) && fs.statSync(file).size > 512) {
    done++;
    return;
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) {
    failures.push(`${url} HTTP ${res.status}`);
    return;
  }
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  done++;
}

let next = 0;
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (next < games.length) await fetchGame(games[next++]);
  }),
);

console.log(`SWFs do starter pack: ${done}/${games.length}`);
if (failures.length) {
  console.log("falhas:", failures.length);
  failures.slice(0, 10).forEach((f) => console.log("  ", f));
  process.exitCode = 1;
}
