// Baixa thumbnails, ícones de canais e imagens de interface para o projeto.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASE = "https://www.jogalo.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) JogaloRebuild/1.0";

const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "raw.json"), "utf8"));
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

const IMG_DIR = path.join(ROOT, "assets", "img");
const THUMB_DIR = path.join(IMG_DIR, "thumbs");
const ICON_DIR = path.join(IMG_DIR, "icons");
for (const d of [IMG_DIR, THUMB_DIR, ICON_DIR]) fs.mkdirSync(d, { recursive: true });

// nomes de ícones originais vindos do menu do snapshot
const iconByChannel = {};
{
  const liRe = /<li class="lm-li"><a href="\/([^"\/]+)\/"[^>]*><img[^>]*src="(\/d\/icons\/[^"]+)"/g;
  let m;
  while ((m = liRe.exec(html))) iconByChannel[m[1]] = m[2];
}
const channelIcons = { ...iconByChannel };
for (const c of raw.channels) if (!channelIcons[c.slug]) channelIcons[c.slug] = `/d/icons/${c.slug}.png`;
channelIcons["top"] = "/d/icons/top.png";
channelIcons["novos"] = "/d/icons/novos.png";

const jobs = [];
for (const g of raw.games) if (g.image) jobs.push({ url: `https://static.jogalo.com/i/${g.image}`, dest: path.join(THUMB_DIR, g.image) });
for (const [slug, icon] of Object.entries(channelIcons)) jobs.push({ url: BASE + icon, dest: path.join(ICON_DIR, slug + path.extname(icon)) });
for (const name of ["logo.png", "jogalo.png", "delete.png", "loader.gif", "favicon.ico", "passo.png", "new.png"]) {
  jobs.push({ url: `${BASE}/d/imgs/${name}`, dest: path.join(IMG_DIR, name) });
}

async function download(job) {
  if (fs.existsSync(job.dest) && fs.statSync(job.dest).size > 0) return "skip";
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(job.url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(45000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) throw new Error("vazio");
      fs.writeFileSync(job.dest, buf);
      return "ok";
    } catch (e) {
      if (i === 2) return "fail:" + e.message;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

let next = 0;
const stats = { ok: 0, skip: 0, fail: 0 };
const failures = [];
await Promise.all(
  Array.from({ length: 16 }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const r = await download(job);
      if (r === "ok") stats.ok++;
      else if (r === "skip") stats.skip++;
      else {
        stats.fail++;
        failures.push(job.url + " " + r);
      }
    }
  }),
);

fs.writeFileSync(path.join(ROOT, "_build", "icon-map.json"), JSON.stringify(channelIcons, null, 1));
console.log(stats, failures.slice(0, 10));
