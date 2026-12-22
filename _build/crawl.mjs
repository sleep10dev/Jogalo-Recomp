// Coleta o catálogo a partir dos canais originais do Jogalo (snapshot local + site original).
// Saída: _build/raw.json
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASE = "https://www.jogalo.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) JogaloRebuild/1.0";
const LIMIT_PER_CHANNEL = Number(process.env.LIMIT || 24);
const CONCURRENCY = 10;

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

function unescape(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&aacute;/g, "á")
    .replace(/&eacute;/g, "é")
    .replace(/&iacute;/g, "í")
    .replace(/&oacute;/g, "ó")
    .replace(/&uacute;/g, "ú")
    .replace(/&atilde;/g, "ã")
    .replace(/&otilde;/g, "õ")
    .replace(/&ccedil;/g, "ç")
    .replace(/&acirc;/g, "â")
    .replace(/&ecirc;/g, "ê")
    .replace(/&ocirc;/g, "ô")
    .replace(/&Aacute;/g, "Á")
    .replace(/&Eacute;/g, "É")
    .replace(/&Iacute;/g, "Í")
    .replace(/&Oacute;/g, "Ó")
    .replace(/&Uacute;/g, "Ú")
    .replace(/&Atilde;/g, "Ã")
    .replace(/&Otilde;/g, "Õ")
    .replace(/&Ccedil;/g, "Ç")
    .replace(/&Acirc;/g, "Â")
    .replace(/&Ecirc;/g, "Ê")
    .replace(/&Ocirc;/g, "Ô")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function clean(s) {
  return unescape(String(s || ""))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---- canais a partir do menu do snapshot original ----
const channels = [];
const groups = [];
{
  const menuRe = /<div class="menuGroup">([^<]+)<\/div>\s*<ul class="lm-ul[^"]*">([\s\S]*?)<\/ul>/g;
  let gm;
  while ((gm = menuRe.exec(html))) {
    const group = clean(gm[1]);
    const items = [];
    const liRe = /<li class="lm-li"><a href="([^"]+)" title="([^"]*)">[\s\S]*?<strong>([^<]*)<\/strong>/g;
    let im;
    while ((im = liRe.exec(gm[2]))) {
      const slug = im[1].replace(/\//g, "");
      channels.push({ slug, name: clean(im[3]), title: clean(im[2]), group });
      items.push(slug);
    }
    groups.push({ name: group, channels: items });
  }
}

const seenChannels = new Set();
const channelList = channels.filter((c) => {
  if (seenChannels.has(c.slug)) return false;
  seenChannels.add(c.slug);
  return true;
});

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
}

async function pool(items, worker, concurrency = CONCURRENCY) {
  const out = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = { ok: true, value: await worker(items[i], i) };
      } catch (e) {
        out[i] = { ok: false, error: String(e && e.message) };
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, run));
  return out;
}

function parseGameList(pageHtml, channel) {
  const games = [];
  const liRe =
    /<li class="gl-li">(?:<div class=flag>([\s\S]*?)<\/div>)?<a href="([^"]+)"><div class="gl-img"><img[^>]*?(?:data-src|src)="([^"]*)"[^>]*><\/div><strong>([\s\S]*?)<\/strong><\/a><\/li>/g;
  let m;
  while ((m = liRe.exec(pageHtml))) {
    const href = m[2];
    if (!href.endsWith(".html")) continue;
    games.push({ path: href, thumb: m[3], name: clean(m[4]), channel, isNew: /new\.png/.test(m[1] || "") });
  }
  return games;
}

async function crawlChannel(channel) {
  const url = `${BASE}/${channel.slug}/`;
  const page = await get(url);
  const found = parseGameList(page, channel.slug);
  return { channel, found: found.slice(0, LIMIT_PER_CHANNEL), total: found.length };
}

console.log(`Canais: ${channelList.length}`);

const channelResults = await pool(channelList, crawlChannel, 8);

// seções extras do site original
const extraSections = [
  { slug: "top", name: "Melhores Jogos", group: "DESTAQUES", limit: 66 },
  { slug: "novos", name: "Jogos Novos", group: "DESTAQUES", limit: 120 },
];
const extraResults = await pool(
  extraSections,
  async (s) => {
    const page = await get(`${BASE}/${s.slug}/`);
    return { channel: s.slug, found: parseGameList(page, s.slug).slice(0, s.limit) };
  },
  2,
);

// O snapshot local é a fonte primária: mantém ordem e nomes originais.
const localEntries = [];
// associa cada entrada local à seção correspondente (ordem do documento)
{
  const parts = html.split('<div class="gListContainer active">');
  for (const part of parts.slice(1)) {
    const title = /<h[12] class="title"><a href="([^"]+)"/.exec(part);
    if (!title) continue;
    const slug = title[1].replace(/\//g, "") || "top";
    const homeRe = /<li class="gl-li">(?:<div class=flag>([\s\S]*?)<\/div>)?<a href="([^"]+)"><div class="gl-img"><img[^>]*?(?:data-src|src)="([^"]*)"[^>]*><\/div><strong>([\s\S]*?)<\/strong><\/a><\/li>/g;
    let m;
    while ((m = homeRe.exec(part))) {
      if (!m[2].endsWith(".html")) continue;
      localEntries.push({ path: m[2], thumb: m[3], name: clean(m[4]), section: slug, isNew: /new\.png/.test(m[1] || "") });
    }
  }
}

const channelGames = new Map(); // slug -> [{path,name,thumb,rank}]
for (const item of localEntries) {
  const slug = item.section;
  if (!channelGames.has(slug)) channelGames.set(slug, []);
  const list = channelGames.get(slug);
  if (!list.some((g) => g.path === item.path)) {
    list.push({ path: item.path, name: item.name, thumb: item.thumb, local: true, isNew: !!item.isNew });
  }
}

for (const res of channelResults) {
  if (!res.ok) {
    console.warn("canal falhou:", res.error);
    continue;
  }
  const { channel, found } = res.value;
  if (!channelGames.has(channel.slug)) channelGames.set(channel.slug, []);
  const list = channelGames.get(channel.slug);
  for (const g of found) {
    if (!list.some((x) => x.path === g.path)) list.push({ path: g.path, name: g.name, thumb: g.thumb, isNew: !!g.isNew });
  }
}
for (const res of extraResults) {
  if (!res.ok) continue;
  const { channel, found } = res.value;
  if (!channelGames.has(channel)) channelGames.set(channel, []);
  const list = channelGames.get(channel);
  for (const g of found) if (!list.some((x) => x.path === g.path)) list.push({ path: g.path, name: g.name, thumb: g.thumb, isNew: !!g.isNew });
}

// ---- páginas de jogo ----
const gamePaths = new Set();
for (const list of channelGames.values()) for (const g of list) gamePaths.add(g.path);
console.log(`Jogos únicos referenciados: ${gamePaths.size}`);

const descendants = new Map();
const listPaths = [...gamePaths];

const gamePages = await pool(
  listPaths,
  async (p) => {
    const page = await get(BASE + p);
    return page;
  },
  10,
);

const games = [];
gamePathsClear();
function gamePathsClear() {}

for (let i = 0; i < listPaths.length; i++) {
  const p = listPaths[i];
  const res = gamePages[i];
  if (!res.ok) {
    console.warn("jogo falhou:", p, res.error);
    continue;
  }
  const page = res.value;
  const gm = /new Game\(([\s\S]*?)\);/g;
  let call = null;
  let m;
  while ((m = gm.exec(page))) call = m[1];
  if (!call) {
    console.warn("sem Game():", p);
    continue;
  }
  let args;
  try {
    args = JSON.parse("[" + call + "]");
  } catch {
    console.warn("Game() inválido:", p);
    continue;
  }
  const [id, url, img, name, type, w, h, , gamePath] = args;
  const descMatch = /<div id="gDesc">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(page);
  const desc = descMatch ? clean(descMatch[1]) : "";
  const meta = /<meta name="description" content="([^"]*)"/.exec(page);
  const crumb = /<span itemprop="">([^<]*)<\/span>(?=[\s\S]*?itemprop="">[^<]*<\/span>[\s\S]*?)<\/div>/.exec(page);
  const cat = /<span class="link"><a href="\/([^"\/]+)\/">/.exec(page);
  const howto = /<h3>([\s\S]*?)<\/h3>/ .exec(page);
  const teclas = /\/d\/imgs\/t\.php\?a=([^"]*)/.exec(page);
  games.push({
    id: String(id),
    path: gamePath || p,
    url,
    image: img,
    name: clean(name),
    type,
    width: Number(w),
    height: Number(h),
    desc: desc || (meta ? clean(meta[1]) : ""),
    category: cat ? cat[1] : p.split("/")[1],
    controls: teclas ? clean(decodeURIComponent(teclas[1].replace(/\+/g, " "))) : "",
  });
}

fs.writeFileSync(
  path.join(ROOT, "_build", "raw.json"),
  JSON.stringify({ channels: channelList, groups, channelGames: Object.fromEntries(channelGames), games }, null, 1),
);
console.log(`Jogos com dados: ${games.length}`);
