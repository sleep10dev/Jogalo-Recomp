// Baixa os arquivos SWF (jogos Flash) para assets/swf para execução offline.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "raw.json"), "utf8"));
const DIR = path.join(ROOT, "assets", "swf");
fs.mkdirSync(DIR, { recursive: true });

const urls = [...new Set(raw.games.filter((g) => g.type === "swf").map((g) => g.url))];
const map = {};
const failures = [];
let done = 0;

async function grab(url) {
  const name = url.split("/").pop();
  const dest = path.join(DIR, name);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
    map[url] = name;
    done++;
    return;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 512) throw new Error("arquivo vazio");
      fs.writeFileSync(dest, buf);
      map[url] = name;
      done++;
      if (done % 50 === 0) console.log(`${done}/${urls.length}`);
      return;
    } catch (e) {
      if (attempt === 3) {
        failures.push(`${url} ${e.message}`);
        console.warn("falhou", url, e.message);
      } else {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
}

let next = 0;
await Promise.all(
  Array.from({ length: 12 }, async () => {
    while (next < urls.length) await grab(urls[next++]);
  }),
);

fs.writeFileSync(path.join(ROOT, "_build", "swf-map.json"), JSON.stringify(map, null, 1));
console.log(`SWF baixados: ${Object.keys(map).length}/${urls.length}, falhas: ${failures.length}`);
if (failures.length) fs.writeFileSync(path.join(ROOT, "_build", "swf-failures.txt"), failures.join("\n"));
