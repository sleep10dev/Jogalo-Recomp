import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: "new",
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

const pages = ["", "tiro/index.html", "busca/index.html?q=fogo", "canais/index.html", "favoritos/index.html"];
for (const rel of pages) {
  await page.goto("http://127.0.0.1:4180/" + rel, { waitUntil: "networkidle2" });
  const audit = await page.evaluate(() => {
    const imgs = [...document.images];
    return {
      h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()).slice(0, 3),
      imgsNoAlt: imgs.filter((i) => !i.hasAttribute("alt")).length,
      btnNoLabel: [...document.querySelectorAll("button")].filter(
        (b) => !b.textContent.trim() && !b.getAttribute("aria-label") && !b.title,
      ).length,
      linksNoText: [...document.querySelectorAll("a")].filter(
        (a) => !a.textContent.trim() && !a.getAttribute("aria-label") && !a.querySelector("img[alt]:not([alt=''])"),
      ).length,
      lang: document.documentElement.lang,
      horizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 2,
    };
  });
  console.log(rel || "home", JSON.stringify(audit));
}

await page.goto("http://127.0.0.1:4180/tiro/index.html", { waitUntil: "networkidle2" });
await page.screenshot({ path: "category.png" });
await page.goto("http://127.0.0.1:4180/", { waitUntil: "networkidle2" });
await page.screenshot({ path: "home2.png" });
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto("http://127.0.0.1:4180/", { waitUntil: "networkidle2" });
await page.screenshot({ path: "mobile2.png" });
await page.goto("http://127.0.0.1:4180/tiro/krunker-io.html", { waitUntil: "networkidle2" });
await page.screenshot({ path: "mobile-game.png" });
await browser.close();
