// Gera o site estático do Jogalo a partir do catálogo coletado.
// Uso: node _build/build.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "raw.json"), "utf8"));
const icons = JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "icon-map.json"), "utf8"));
const swfMap = fs.existsSync(path.join(ROOT, "_build", "swf-map.json"))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, "_build", "swf-map.json"), "utf8"))
  : {};

const THUMBS = path.join(ROOT, "assets", "img", "thumbs");
const ICON_DIR = path.join(ROOT, "assets", "img", "icons");

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const slugify = (p) => path.basename(p).replace(/\.html?$/i, "");

const unescHref = (href) =>
  String(href)
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"');

// ---------- canais ----------
const channelInfo = new Map();
for (const c of raw.channels) channelInfo.set(c.slug, { slug: c.slug, name: c.name, title: c.title, group: c.group });
channelInfo.set("top", { slug: "top", name: "Melhores Jogos", title: "Melhores Jogos Online", group: "DESTAQUES" });
channelInfo.set("novos", { slug: "novos", name: "Jogos Novos", title: "Jogos Novos", group: "DESTAQUES" });

const groups = [
  { name: "DESTAQUES", channels: ["top", "novos"] },
  ...raw.groups.map((g) => ({ name: g.name, channels: g.channels.filter((s) => channelInfo.has(s)) })),
];

// ---------- jogos ----------
const games = [];
const skipped = { semArquivoFlash: 0, semDados: 0 };
for (const g of raw.games) {
  if (!g.name || !g.url || !g.type) {
    skipped.semDados++;
    continue;
  }
  const cleanPath = unescHref(g.path);
  const channel = cleanPath.split("/")[1];
  if (!channelInfo.has(channel)) channelInfo.set(channel, { slug: channel, name: channel, title: channel, group: "OUTROS" });

  let src = g.url;
  let local = false;
  if (g.type === "swf") {
    const file = swfMap[g.url];
    if (file && fs.existsSync(path.join(ROOT, "assets", "swf", file))) {
      src = "../assets/swf/" + file;
      local = true;
    } else {
      skipped.semArquivoFlash++;
      continue;
    }
  }
  const thumbFile = g.image && fs.existsSync(path.join(THUMBS, g.image)) ? g.image : null;
  games.push({
    id: String(g.id),
    name: g.name,
    slug: slugify(cleanPath),
    href: cleanPath.replace(/^\//, ""),
    channel,
    type: g.type,
    src, // caminho relativo (flash local) ou URL externa
    remote: g.url,
    local,
    thumb: thumbFile,
    desc: g.desc || "",
    controls: g.controls || "",
    width: g.width || 800,
    height: g.height || 600,
    isNew: !!g.isNew,
  });
}

const gameByHref = new Map(games.map((g) => [g.href, g]));
const byChannel = new Map();
for (const [slug, list] of Object.entries(raw.channelGames)) {
  const kept = [];
  for (const item of list) {
    const game = gameByHref.get(unescHref(item.path).replace(/^\//, ""));
    if (game && !kept.includes(game)) kept.push(game);
  }
  byChannel.set(slug, kept);
}
const channelOrder = [];
for (const group of groups) for (const slug of group.channels) if (byChannel.get(slug)?.length) channelOrder.push(slug);

// canal principal de cada jogo: prioriza canais temáticos (não as listas de destaques)
const primaryOf = new Map();
const primaryOrder = [...channelOrder.filter((s) => s !== "top" && s !== "novos"), "top", "novos"];
for (const slug of primaryOrder) {
  for (const game of byChannel.get(slug) || []) if (!primaryOf.has(game)) primaryOf.set(game, slug);
}

const channelCount = (slug) => (byChannel.get(slug) || []).length;

// ---------- ícones ----------
function iconFor(slug) {
  const icon = icons[slug];
  if (!icon) return null;
  const file = path.join(ICON_DIR, slug + path.extname(icon));
  return fs.existsSync(file) ? "assets/img/icons/" + slug + path.extname(icon) : null;
}

// ---------- templates ----------
function card(game, base, options = {}) {
  const thumb = game.thumb ? base + "assets/img/thumbs/" + game.thumb : base + "assets/img/no-cover.svg";
  const flag = options.flag && game.isNew ? '<span class="game-card__flag">Novo</span>' : "";
  return `<li class="game-card">
  <a class="game-card__link" href="${base}${esc(game.href)}" title="${esc(game.name)}">
    <span class="game-card__cover${options.recent ? " game-card__cover--recent" : ""}">${flag}<img src="${thumb}" alt="${esc(game.name)}" loading="lazy" decoding="async" width="180" height="117"></span>
    <strong class="game-card__name">${esc(game.name)}</strong>
  </a>
</li>`;
}

function grid(list, base, options) {
  return `<ul class="game-grid">\n${list.map((g) => card(g, base, options)).join("\n")}\n</ul>`;
}

function sidebar(activeSlug, base) {
  const block = groups
    .map((group) => {
      const items = group.channels
        .filter((slug) => channelInfo.has(slug))
        .map((slug) => {
          const info = channelInfo.get(slug);
          const icon = iconFor(slug);
          const media = icon
            ? `<img src="${base}${icon}" alt="" width="52" height="34" loading="lazy">`
            : `<span class="channel-icon--fallback" aria-hidden="true">${esc((info.name || "?").slice(0, 2).toUpperCase())}</span>`;
          const current = slug === activeSlug ? ' aria-current="page"' : "";
          return `<li><a href="${base}${slug}/index.html"${current}>${media}<span>${esc(info.name)}</span></a></li>`;
        })
        .join("\n");
      return `<p class="sidebar__group">${esc(group.name)}</p>\n<ul class="channel-list">\n${items}\n</ul>`;
    })
    .join("\n");
  return `<nav class="sidebar" id="sidebar" aria-label="Canais de jogos">
${block}
<p class="sidebar__group">TODOS OS CANAIS</p>
<ul class="channel-list"><li><a href="${base}canais/index.html"><span class="channel-icon--fallback" aria-hidden="true">☰</span><span>Ver todos os ${channelOrder.length} canais</span></a></li></ul>
</nav>`;
}

function header(base, currentChannel) {
  return `<header class="site-header">
  <div class="site-header__inner">
    <button class="menu-toggle" type="button" data-menu-toggle aria-label="Abrir menu de canais" aria-expanded="false" aria-controls="sidebar">☰</button>
    <a class="brand" href="${base}index.html"><img src="${base}assets/img/logo.png" alt="Jogalo — página inicial" width="132" height="30"></a>
    <form class="header-search" action="${base}busca/index.html" method="get" role="search" data-search-form>
      <label class="visually-hidden" for="q">Buscar jogos</label>
      <input id="q" type="search" name="q" placeholder="Busque jogos" autocomplete="off" data-search-input>
      <button type="submit" aria-label="Buscar">Buscar</button>
    </form>
  </div>
</header>`;
}

const popularChannels = [
  ["vestir", "Jogos de Vestir"],
  ["barbie", "Jogos da Barbie"],
  ["tiro", "Jogos de Tiro"],
  ["futebol", "Jogos de Futebol"],
  ["meninas", "Jogos de Meninas"],
  ["carros", "Jogos de Carros"],
  ["moto", "Jogos de Moto"],
  ["mario", "Jogos do Mario"],
  ["friv", "Jogos Friv"],
  ["2-jogadores", "Jogos de 2 Jogadores"],
  ["polly", "Jogos da Polly"],
  ["luta", "Jogos de Luta"],
  ["frozen", "Jogos da Frozen"],
  ["jogos-de-gta", "Jogos de GTA"],
  ["corrida-e-veiculos", "Jogos de Corrida"],
  ["minecraft", "Jogos do Minecraft"],
  ["jogos-io", "Jogos .io"],
  ["jogos-de-terror", "Jogos de Terror"],
  ["bob-esponja", "Jogos do Bob Esponja"],
  ["cozinhar", "Jogos de Culinária"],
];

const popularGames = [
  ["jogos-io/agario.html", "Agario"],
  ["aventura/slither-io.html", "Slither.io"],
  ["veiculos/happy-wheels.html", "Happy Wheels"],
  ["pipa/pipa-combate.html", "Pipa Combate"],
  ["jogos-de-gta/jogo-gta-san-andreas.html", "GTA San Andreas"],
  ["acao-e-aventura/fogo-e-agua.html", "Fogo e Água"],
  ["luta/super-smash-flash-2.html", "Super Smash Flash 2"],
  ["sinuca/billiards.html", "Billiards"],
  ["aventura/bad-ice-cream-3.html", "Bad Ice Cream 3"],
  ["tiro/superfighters.html", "Superfighters"],
];

function footer(base) {
  const channels = popularChannels
    .filter(([slug]) => channelInfo.has(slug))
    .map(([slug, label]) => `<li><a href="${base}${slug}/index.html">${esc(label)}</a></li>`)
    .join("\n");
  const gamesLinks = popularGames
    .filter(([href]) => gameByHref.has(href))
    .map(([href, label]) => `<li><a href="${base}${href}">${esc(label)}</a></li>`)
    .join("\n");
  return `<footer class="site-footer">
  <div class="site-footer__inner">
    <div>
      <h4>Jogos online do Jogalo</h4>
      <p>Seja bem-vindo ao Jogalo, aqui você encontra os melhores jogos online da internet. Jogue totalmente grátis sem instalar nada!</p>
      <div class="footer-links">
        <a href="${base}contato.html">Contato</a>
        <a href="${base}canais/index.html">Canais</a>
        <a href="${base}privacidade.html">Privacidade</a>
      </div>
      <a href="${base}index.html"><img class="footer-logo" src="${base}assets/img/jogalo.png" alt="Jogalo" width="150" height="34" loading="lazy"></a>
    </div>
    <div>
      <h4>Canais populares</h4>
      <ul>${channels}</ul>
    </div>
    <div>
      <h4>Jogos populares</h4>
      <ul>${gamesLinks}</ul>
      <div class="social">
        <a href="https://www.facebook.com/JogaloOficial" rel="noopener noreferrer" target="_blank" aria-label="Jogalo no Facebook">fb</a>
        <a href="https://www.youtube.com/user/jogalovideos" rel="noopener noreferrer" target="_blank" aria-label="Jogalo no YouTube">yt</a>
        <a href="https://www.jogalo.com/rss.xml" rel="noopener noreferrer" target="_blank" aria-label="Feed RSS do Jogalo">rss</a>
      </div>
    </div>
  </div>
  <p class="copyright">© DIREITOS RESERVADOS 2006 - ${new Date().getFullYear()} — Jogalo reconstruído a partir do acervo original.</p>
</footer>`;
}

function page({ base, title, description, body, activeChannel, bodyClass = "" }) {
  return `<!DOCTYPE html>
<html lang="pt-BR" data-root="${base}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${base}assets/img/favicon.ico">
<link rel="stylesheet" href="${base}assets/css/jogalo.css">
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#main">Ir para o conteúdo</a>
${header(base, activeChannel)}
<div class="shell">
${sidebar(activeChannel, base)}
<main id="main">
${body}
</main>
</div>
${footer(base)}
<script src="${base}assets/js/site.js" defer></script>
${bodyClass === "page-game" ? `<script src="${base}assets/js/player.js" defer></script>` : ""}
</body>
</html>
`;
}

const written = [];
function writePage(relPath, html) {
  written.push(relPath.replaceAll("\\", "/"));
  const dest = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html, "utf8");
}

// ---------- página inicial ----------
const homeSections = [
  ["top", "Melhores Jogos", 24],
  ["novos", "Jogos Novos", 24],
  ["2-jogadores", "Jogos de 2 Jogadores", 12],
  ["vestir", "Jogos de Vestir", 12],
  ["tiro", "Jogos de Tiro", 12],
  ["futebol", "Jogos de Futebol", 12],
  ["barbie", "Jogos da Barbie", 12],
  ["raciocinio-e-habilidade", "Jogos de Raciocínio", 12],
  ["carros", "Jogos de Carros", 12],
  ["minecraft", "Jogos do Minecraft", 12],
  ["jogos-de-gta", "Jogos de GTA", 12],
  ["agua-e-fogo", "Jogos de Fogo e Água", 12],
  ["moto", "Jogos de Moto", 12],
];

const homeBody = `<div class="panel-list" data-bookmarks-panel hidden>
  <h2>Marcados como Gostei</h2>
  <div data-bookmarks></div>
</div>
<div class="panel-list" data-recent-panel hidden>
  <h2>Continue jogando</h2>
  <div data-recent></div>
</div>
${(() => {
  const shown = new Set();
  return homeSections
    .map(([slug, title, limit]) => {
      const list = (byChannel.get(slug) || []).filter((game) => !shown.has(game)).slice(0, limit);
      list.forEach((game) => shown.add(game));
      if (!list.length) return "";
      const isTop = slug === "top";
      return `<section class="section">
  <div class="section__head">
    ${isTop ? `<h1><a href="top/index.html" title="Melhores jogos online do Jogalo">${esc(title)}</a></h1>` : `<h2><a href="${slug}/index.html">${esc(title)}</a></h2>`}
    <span class="section__count">${channelCount(slug)} jogos no canal</span>
  </div>
  ${grid(list, "", { flag: slug === "novos" })}
</section>`;
    })
    .join("\n");
})()}`;

writePage(
  "index.html",
  page({
    base: "",
    title: "Jogos Online Grátis no Jogalo",
    description:
      "Os jogos online mais irados, com novidades diárias! GTA, Minecraft, Mario, Barbie... no Jogalo você encontra jogos grátis para jogar no navegador.",
    body: homeBody,
  }),
);

// ---------- páginas de canal ----------
for (const slug of channelOrder) {
  const info = channelInfo.get(slug);
  const list = byChannel.get(slug) || [];
  const body = `<nav class="breadcrumb" aria-label="Você está aqui">
  <a href="../index.html">Jogos online</a><span class="sep">›</span><span>${esc(info.title || info.name)}</span>
</nav>
<div class="category-head">
  <h1>${esc((info.title || info.name).toUpperCase())}</h1>
  <p>${list.length} jogos no canal ${esc(info.name)} — todos gratuitos, direto no navegador. Jogos Flash rodam com o emulador Ruffle incluído.</p>
</div>
${grid(list, "../", { flag: slug === "novos" })}`;
  writePage(
    `${slug}/index.html`,
    page({
      base: "../",
      title: `${info.title || info.name} — Jogalo`,
      description: `${list.length} jogos de ${info.name} para jogar grátis no Jogalo.`,
      body,
      activeChannel: slug,
    }),
  );
}

// ---------- páginas de jogo ----------
function relatedFor(game) {
  const same = (byChannel.get(primaryOf.get(game) || game.channel) || []).filter((g) => g.id !== game.id);
  const out = same.slice(0, 12);
  if (out.length < 12) {
    const extra = (byChannel.get("top") || []).filter((g) => g.id !== game.id && !out.includes(g));
    out.push(...extra.slice(0, 12 - out.length));
  }
  return out;
}

const KEY_LABELS = {
  cima: "↑ Cima",
  baixo: "↓ Baixo",
  esquerda: "← Esquerda",
  direita: "→ Direita",
  espaco: "Espaço",
  space: "Espaço",
  enter: "Enter",
  shift: "Shift",
  ctrl: "Ctrl",
  alt: "Alt",
  esc: "Esc",
  tab: "Tab",
  mouse: "Mouse",
  clique: "Clique",
};

function keyLabel(raw) {
  const key = raw.toLowerCase();
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  return raw.length === 1 ? raw.toUpperCase() : raw.charAt(0).toUpperCase() + raw.slice(1);
}

function keyList(controls) {
  if (!controls) return "";
  const keys = controls
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 12);
  if (!keys.length) return "";
  return `<div class="game-controls">
  <h3>Controles</h3>
  <ul class="key-list">${keys.map((k) => `<li>${esc(keyLabel(k))}</li>`).join("")}</ul>
</div>`;
}

for (const game of games) {
  const channelSlug = primaryOf.get(game) || game.channel;
  const info = channelInfo.get(channelSlug);
  const related = relatedFor(game);
  const isFlash = game.type === "swf";
  const fallback = "https://www.jogalo.com/" + game.href;
  const body = `<nav class="breadcrumb" aria-label="Você está aqui">
  <a href="../index.html">Jogos online</a><span class="sep">›</span>
  <a href="../${channelSlug}/index.html">${esc(info ? info.name : channelSlug)}</a><span class="sep">›</span>
  <span>${esc(game.name)}</span>
</nav>
<article class="game-hero">
  <h1>${esc(game.name)}</h1>
  <p class="game-meta">
    <span>Canal: <a href="../${channelSlug}/index.html">${esc(info ? info.name : channelSlug)}</a></span>
    <span>${isFlash ? "Flash (Ruffle)" : "HTML5"}</span>
    <span>${game.width}×${game.height}</span>
  </p>
  <div class="game-stage" id="game-stage"
       data-type="${game.type}"
       data-src="${esc(game.src)}"
       data-remote="${esc(game.remote)}"
       data-fallback="${esc(fallback)}"
       data-width="${game.width}"
       data-height="${game.height}"
       data-id="${esc(game.id)}"
       data-name="${esc(game.name)}"
       data-img="${esc(game.thumb || "")}"
       data-path="${esc(game.href)}">
    <div class="game-toolbar" role="toolbar" aria-label="Controles do jogo">
      <span class="game-toolbar__title">${esc(game.name)}</span>
      <button class="toolbar-btn" type="button" data-like aria-pressed="false" title="Marcar como Gostei">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M2 10h4v11H2zM7 21h9.3a3 3 0 0 0 2.9-2.3l1.7-7A3 3 0 0 0 18 8h-4.4l.7-3.4A2.6 2.6 0 0 0 11.8 2L7 10z"/></svg>
        <span class="toolbar-btn__text">Gostei</span>
      </button>
      <button class="toolbar-btn" type="button" data-fullscreen aria-pressed="false" title="Tela cheia (F)">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z"/></svg>
        <span class="toolbar-btn__text">Tela cheia</span>
      </button>
      <a class="toolbar-btn" href="../index.html" title="Página inicial">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 3 2 12h3v9h6v-6h2v6h6v-9h3z"/></svg>
        <span class="toolbar-btn__text">Início</span>
      </a>
      <a class="toolbar-btn" href="../${channelSlug}/index.html" title="Voltar ao canal">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M11 5 3 12l8 7v-4h10v-6H11z"/></svg>
        <span class="toolbar-btn__text">Voltar</span>
      </a>
    </div>
    <div class="game-frame">
      <div class="game-frame__inner">
        <div class="game-loader"><img src="../assets/img/loader.gif" alt="" width="32" height="32"><span>Carregando ${esc(game.name)}…</span></div>
      </div>
    </div>
  </div>
</article>
<div class="game-info">
  <div>
    <h2>Sobre o jogo</h2>
    <p>${esc(game.desc) || "Descrição não disponível para este jogo."}</p>
    <ul class="channel-links">
      <li><a href="../${channelSlug}/index.html">Mais jogos de ${esc(info ? info.name : channelSlug)}</a></li>
      <li><a href="../canais/index.html">Todos os canais</a></li>
    </ul>
  </div>
  ${keyList(game.controls) || `<div class="game-controls"><h3>Dica</h3><p style="margin:0;font-size:13px">Clique no jogo para dar foco ao teclado e use a tela cheia para jogar melhor.</p></div>`}
</div>
<section class="section" style="margin-top:28px">
  <div class="section__head"><h2>Jogos parecidos</h2></div>
  ${grid(related, "../", {})}
</section>`;
  writePage(
    game.href,
    page({
      base: "../",
      title: `Jogar ${game.name} no Jogalo`,
      description: game.desc ? game.desc.slice(0, 180) : `Jogue ${game.name} grátis no Jogalo.`,
      body,
      activeChannel: channelSlug,
      bodyClass: "page-game",
    }),
  );
}

// ---------- busca ----------
writePage(
  "busca/index.html",
  page({
    base: "../",
    title: "Busca de jogos — Jogalo",
    description: "Pesquise jogos no catálogo do Jogalo.",
    activeChannel: null,
    body: `<div class="search-page" data-search-page>
  <h1>Buscar jogos</h1>
  <form role="search" action="index.html" method="get">
    <label class="visually-hidden" for="busca-q">Nome do jogo</label>
    <input id="busca-q" type="search" name="q" placeholder="Digite o nome do jogo" autocomplete="off">
    <button type="submit">Buscar</button>
  </form>
  <p class="search-page__status" data-status role="status" aria-live="polite"></p>
  <div data-results></div>
</div>`,
  }),
);

// ---------- favoritos / recentes ----------
writePage(
  "favoritos/index.html",
  page({
    base: "../",
    title: "Marcados como Gostei — Jogalo",
    description: "Os jogos que você marcou como Gostei no Jogalo.",
    body: `<h1>Marcados como Gostei</h1>
<div data-library="bookmarks"></div>`,
  }),
);

writePage(
  "recentes/index.html",
  page({
    base: "../",
    title: "Continue jogando — Jogalo",
    description: "Histórico dos jogos que você jogou recentemente no Jogalo.",
    body: `<h1>Continue jogando</h1>
<button class="toolbar-btn" type="button" data-clear-history style="background:#fff;color:#b23b3b;border-color:#e3c6c6;margin:0 0 16px">Limpar histórico</button>
<div data-library="played"></div>`,
  }),
);

// ---------- canais ----------
const channelGroupsHtml = groups
  .map((group) => {
    const items = group.channels
      .filter((slug) => channelCount(slug) > 0)
      .map((slug) => {
        const info = channelInfo.get(slug);
        const icon = iconFor(slug);
        const media = icon
          ? `<img src="../${icon}" alt="" width="52" height="34" loading="lazy">`
          : `<span class="channel-icon--fallback" aria-hidden="true">${esc((info.name || "?").slice(0, 2).toUpperCase())}</span>`;
        return `<li><a href="../${slug}/index.html">${media}<span>${esc(info.name)}<small>${channelCount(slug)} jogos</small></span></a></li>`;
      })
      .join("\n");
    return `<section class="section"><div class="section__head"><h2>${esc(group.name)}</h2></div><ul class="channel-grid">${items}</ul></section>`;
  })
  .join("\n");

writePage(
  "canais/index.html",
  page({
    base: "../",
    title: "Todos os canais de jogos — Jogalo",
    description: `Navegue pelos ${channelOrder.length} canais de jogos do Jogalo.`,
    body: `<h1>Todos os canais</h1>\n<p class="section__lead">${games.length} jogos organizados em ${channelOrder.length} canais, do jeito que o Jogalo sempre organizou seu catálogo.</p>\n${channelGroupsHtml}`,
  }),
);

// ---------- páginas institucionais ----------
writePage(
  "privacidade.html",
  page({
    base: "",
    title: "Política de privacidade — Jogalo",
    description: "Política de privacidade do Jogalo.",
    body: `<h1>Política de privacidade</h1>
<p class="section__lead">Esta versão do Jogalo foi reconstruída como um site estático. Ela não inclui rastreadores de terceiros como Google Analytics, Google AdSense ou beacon da Cloudflare, que existiam no site original.</p>
<p>Favoritos e histórico de jogos ficam apenas no armazenamento local do seu navegador (localStorage) e nunca são enviados a nenhum servidor.</p>`,
  }),
);

writePage(
  "contato.html",
  page({
    base: "",
    title: "Contato — Jogalo",
    description: "Fale com o Jogalo.",
    body: `<h1>Contato</h1>
<p class="section__lead">O Jogalo original recebia contato pelo site jogalo.com. Esta reconstrução preserva o acervo e o funcionamento dos jogos, mas não mantém um formulário de contato ativo.</p>`,
  }),
);

// ---------- índice de busca ----------
const index = games.map((g) => [g.name, g.href, g.thumb || "", g.channel]);
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data", "search.json"), JSON.stringify(index), "utf8");

// ---------- sitemap / robots ----------
const urls = [
  "index.html",
  "canais/index.html",
  "busca/index.html",
  ...channelOrder.map((s) => `${s}/index.html`),
  ...games.map((g) => g.href),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>https://www.jogalo.com/${u.replace(/index\.html$/, "")}</loc></url>`).join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap, "utf8");
fs.writeFileSync(path.join(ROOT, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: https://www.jogalo.com/sitemap.xml\n", "utf8");

fs.writeFileSync(path.join(ROOT, "_build", "pages.txt"), written.join("\n"), "utf8");

// remove páginas de execuções anteriores que não fazem mais parte do catálogo
{
  const keep = new Set(written);
  const skipDirs = new Set(["_legacy", "_build", "assets", "data"]);
  const stale = [];
  const scan = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (entry.name.endsWith(".html")) {
        const rel = path.relative(ROOT, full).replaceAll("\\", "/");
        if (!keep.has(rel)) stale.push(full);
      }
    }
  };
  scan(ROOT);
  for (const file of stale) fs.rmSync(file);
  if (stale.length) console.log("páginas antigas removidas:", stale.length);
}

console.log(
  JSON.stringify(
    {
      jogos: games.length,
      canais: channelOrder.length,
      flashLocais: games.filter((g) => g.local).length,
      iframes: games.filter((g) => g.type === "iframe").length,
      descartados: skipped,
      paginasGeradas: urls.length,
    },
    null,
    1,
  ),
);
