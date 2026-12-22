import puppeteer from "puppeteer-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://127.0.0.1:4180/";
const results = [];
const consoleErrors = [];

function log(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} — ${detail}`);
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(`${page.url()} :: ${msg.text()}`);
});
page.on("pageerror", (err) => consoleErrors.push(`${page.url()} :: ${err.message}`));

// 1. home
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
const home = await page.evaluate(() => ({
  title: document.title,
  cards: document.querySelectorAll(".game-card").length,
  sections: document.querySelectorAll(".section").length,
  channels: document.querySelectorAll(".channel-list a").length,
  brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
  hasSearch: !!document.querySelector("[data-search-input]"),
}));
log(
  "home renderiza",
  home.cards > 100 && home.sections >= 10 && home.channels >= 80 && home.hasSearch,
  `${home.cards} cards, ${home.sections} seções, ${home.channels} canais, ${home.brokenImages} imagens quebradas`,
);
await page.screenshot({ path: "home.png", fullPage: false });

// 2. navegação de categoria
await page.goto(BASE + "tiro/index.html", { waitUntil: "networkidle2" });
const cat = await page.evaluate(() => ({
  h1: document.querySelector("h1")?.textContent?.trim(),
  cards: document.querySelectorAll(".game-card").length,
  active: document.querySelector(".channel-list a[aria-current]")?.textContent?.trim(),
  brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
}));
log("categoria tiro", cat.cards >= 15 && /TIRO/i.test(cat.h1 || ""), `${cat.h1} — ${cat.cards} jogos, ativo: ${cat.active}`);

// 3. jogo flash com ruffle
await page.goto(BASE + "jogos-de-gta/jogo-gta-san-andreas.html", { waitUntil: "networkidle2", timeout: 90000 });
await page.waitForSelector("ruffle-player", { timeout: 30000 });
await new Promise((r) => setTimeout(r, 9000));
const flash = await page.evaluate(() => {
  const p = document.querySelector("ruffle-player");
  const canvas = p && p.shadowRoot ? p.shadowRoot.querySelector("canvas") : null;
  return {
    player: !!p,
    canvas: !!canvas,
    canvasSize: canvas ? [canvas.width, canvas.height] : null,
    loaderHidden: document.querySelector(".game-loader")?.hidden !== false,
    title: document.querySelector("h1")?.textContent,
    desc: document.querySelector(".game-info p")?.textContent?.slice(0, 60),
  };
});
log(
  "jogo flash (Ruffle) carrega",
  flash.player && flash.canvas && flash.canvasSize[0] > 100,
  `canvas ${flash.canvasSize?.join("x")}, loader oculto: ${flash.loaderHidden}`,
);
await page.screenshot({ path: "game-flash.png" });

// 4. favoritar + histórico
await page.click("[data-like]");
const liked = await page.evaluate(() => ({
  pressed: document.querySelector("[data-like]").getAttribute("aria-pressed"),
  bookmarks: JSON.parse(localStorage.getItem("bookmarks") || "[]").length,
  played: JSON.parse(localStorage.getItem("played") || "[]").length,
}));
await page.goto(BASE + "favoritos/index.html", { waitUntil: "networkidle2" });
const favs = await page.evaluate(() => ({
  cards: document.querySelectorAll(".game-card").length,
  name: document.querySelector(".game-card__name")?.textContent,
}));
log("favoritos persistem", liked.pressed === "true" && liked.bookmarks === 1 && favs.cards === 1, `${favs.name} em ${favs.cards} card(s)`);

await page.goto(BASE + "recentes/index.html", { waitUntil: "networkidle2" });
const recent = await page.evaluate(() => document.querySelectorAll(".game-card").length);
log("histórico persiste", recent >= 1, `${recent} jogo(s) recentes`);

// 5. jogo HTML5 (iframe)
await page.goto(BASE + "acao-e-aventura/fogo-e-agua.html", { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 6000));
const iframe = await page.evaluate(() => {
  const f = document.querySelector(".game-frame iframe");
  return { src: f?.src || null, w: f?.getBoundingClientRect().width | 0, h: f?.getBoundingClientRect().height | 0 };
});
log("jogo HTML5 embute iframe", !!iframe.src && iframe.w > 200, `${iframe.src?.slice(0, 60)} — ${iframe.w}x${iframe.h}`);

// 6. busca
await page.goto(BASE + "busca/index.html?q=mario", { waitUntil: "networkidle2" });
const search = await page.evaluate(() => ({
  status: document.querySelector("[data-status]")?.textContent,
  cards: document.querySelectorAll("[data-results] .game-card").length,
}));
log("busca por termo", search.cards > 5, `${search.status} (${search.cards} cards)`);

// sugestões no cabeçalho
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.click("[data-search-input]");
await page.type("[data-search-input]", "mine", { delay: 60 });
await new Promise((r) => setTimeout(r, 1200));
const sug = await page.evaluate(() => document.querySelectorAll(".suggestions a").length);
log("sugestões instantâneas", sug > 0, `${sug} sugestões para "mine"`);

// 7. tela cheia (pseudo fullscreen em headless sem user gesture real)
await page.goto(BASE + "tiro/krunker-io.html", { waitUntil: "networkidle2" });
await page.click("[data-fullscreen]");
await new Promise((r) => setTimeout(r, 800));
const full = await page.evaluate(() => {
  const stage = document.getElementById("game-stage");
  return {
    cls: stage.className,
    fsElement: !!document.fullscreenElement,
    width: stage.getBoundingClientRect().width | 0,
  };
});
log("tela cheia ativa", full.fsElement || /fullscreen/.test(full.cls), `classe="${full.cls}" fs=${full.fsElement} w=${full.width}`);
await page.keyboard.press("Escape");

// 8. mobile
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(BASE, { waitUntil: "networkidle2" });
const mobileClosed = await page.evaluate(() => {
  const sidebar = document.getElementById("sidebar");
  const box = sidebar.getBoundingClientRect();
  return { offscreen: box.left < 0, toggleVisible: getComputedStyle(document.querySelector("[data-menu-toggle]")).display !== "none", cols: getComputedStyle(document.querySelector(".game-grid")).gridTemplateColumns.split(" ").length };
});
await page.click("[data-menu-toggle]");
await new Promise((r) => setTimeout(r, 500));
const mobileOpen = await page.evaluate(() => {
  const sidebar = document.getElementById("sidebar");
  return { visible: sidebar.getBoundingClientRect().left >= -1, expanded: document.querySelector("[data-menu-toggle]").getAttribute("aria-expanded") };
});
log(
  "layout mobile + menu",
  mobileClosed.offscreen && mobileClosed.toggleVisible && mobileOpen.visible && mobileClosed.cols === 2,
  `colunas=${mobileClosed.cols}, menu abre=${mobileOpen.visible}`,
);
await page.screenshot({ path: "mobile.png" });
await page.evaluate(() => window.scrollTo(0, 400));
await page.screenshot({ path: "mobile-scroll.png" });

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} testes passaram`);
console.log("Erros de console:", consoleErrors.length);
consoleErrors.slice(0, 15).forEach((e) => console.log("  ", e));
process.exit(failed.length ? 1 : 0);
