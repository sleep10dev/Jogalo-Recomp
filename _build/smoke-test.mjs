// Teste amplo: todas as páginas de canal + amostra de jogos Flash e HTML5 no navegador.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const ROOT = "C:/Users/User/Downloads/Projetos/jogalo.com";
const BASE = "http://127.0.0.1:4180/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "_build/raw.json"), "utf8"));
const swfMap = JSON.parse(fs.readFileSync(path.join(ROOT, "_build/swf-map.json"), "utf8"));

const localGames = raw.games.filter((g) => g.type !== "swf" || swfMap[g.url]);

// 1. HTTP: canais
const channels = [...new Set(raw.channels.map((c) => c.slug)), "top", "novos"];
let channelOk = 0;
const channelFail = [];
for (const slug of channels) {
  const res = await fetch(`${BASE}${slug}/index.html`);
  const html = await res.text();
  const cards = (html.match(/class="game-card"/g) || []).length;
  if (res.ok && cards > 0) channelOk++;
  else channelFail.push(`${slug} (${res.status}, ${cards} cards)`);
}
console.log(`canais: ${channelOk}/${channels.length} ok`, channelFail.slice(0, 5));

// 2. navegador: amostra de jogos
const pick = (arr, n) =>
  Array.from({ length: n }, () => arr[Math.floor(Math.random() * arr.length)]);
const flash = pick(localGames.filter((g) => g.type === "swf"), 10);
const html5 = pick(localGames.filter((g) => g.type === "iframe"), 6);

const browser = await puppeteer.launch({ executablePath: EDGE, headless: "new", args: ["--no-sandbox"] });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const outcomes = [];
for (const game of [...flash, ...html5]) {
  const rel = game.path.replace(/^\//, "");
  try {
    await page.goto(BASE + rel, { waitUntil: "networkidle2", timeout: 45000 });
    await new Promise((r) => setTimeout(r, game.type === "swf" ? 7000 : 3500));
    const state = await page.evaluate(() => {
      const p = document.querySelector("ruffle-player");
      const canvas = p?.shadowRoot?.querySelector("canvas");
      const iframe = document.querySelector(".game-frame iframe");
      return {
        title: document.querySelector("h1")?.textContent?.trim(),
        ruffle: !!p,
        canvas: canvas ? `${canvas.width}x${canvas.height}` : null,
        iframe: iframe ? iframe.src : null,
      };
    });
    const ok = game.type === "swf" ? state.ruffle && state.canvas : !!state.iframe;
    outcomes.push({
      jogo: game.name.slice(0, 32),
      tipo: game.type,
      ok,
      detalhe: state.canvas || state.iframe?.slice(0, 48),
      titulo: state.title,
    });
  } catch (e) {
    outcomes.push({ jogo: game.name, tipo: game.type, ok: false, detalhe: e.message });
  }
}
await browser.close();

const okCount = outcomes.filter((o) => o.ok).length;
console.table(outcomes);
console.log(`amostra: ${okCount}/${outcomes.length} jogos carregaram`);
console.log("erros de página:", errors.length, errors.slice(0, 5));
process.exit(okCount === outcomes.length && !channelFail.length ? 0 : 1);
