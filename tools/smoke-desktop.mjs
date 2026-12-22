import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null });
const pages = await browser.pages();
const page = pages[0];
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://127.0.0.1:41877/jogos-de-gta/jogo-gta-san-andreas.html", { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 8000));
const state = await page.evaluate(() => {
  const player = document.querySelector("ruffle-player");
  const canvas = player?.shadowRoot?.querySelector("canvas");
  return {
    title: document.title,
    h1: document.querySelector("h1")?.textContent,
    canvas: canvas ? `${canvas.width}x${canvas.height}` : null,
    loaderHidden: document.querySelector(".game-loader")?.hidden,
  };
});
console.log(state, "erros:", errors.length);
await page.screenshot({ path: "desktop-app.png" });
browser.disconnect();
