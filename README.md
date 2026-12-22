# Jogalo Reborn

Reconstrução do portal **Jogalo** (`jogalo.com`): catálogo preservado, identidade visual original e jogos Flash rodando no navegador com [Ruffle](https://ruffle.rs) — sem Adobe Flash, sem jQuery, sem rastreadores.

**2.489 jogos · 84 canais · 1.929 Flash + 560 HTML5**

![Home do Jogalo Reborn](docs/screenshot-home.png)

## Como jogar

### Na web (pasta do site)

```bash
node tools/serve.mjs 4180
# http://127.0.0.1:4180/
```

O site é estático e funciona em qualquer hospedagem (Netlify, Cloudflare Pages, Apache, Nginx). Um servidor local é necessário porque a busca usa `fetch` e o Ruffle usa WebAssembly.

### Desktop (Windows x64)

Baixe `JogaloReborn-win-x64.zip` em [Releases](../../releases), extraia e execute **Jogalo Reborn.exe**. O app não precisa de instalação e abre o site em uma janela própria (Electron + servidor local interno).

### Android

Baixe `JogaloReborn.apk` em [Releases](../../releases) e instale (Android 6.0+). O app abre o mesmo site em tela cheia, com os jogos do starter pack já embutidos.

## Starter pack (jogos offline)

O acervo completo em Flash tem **5,6 GB**, grande demais para caber em um APK ou em um repositório Git. Por isso os apps trazem um **starter pack de 105 jogos** (≈320 MB) embutido — os destaques da home e de cada canal, que funcionam 100% offline. Os demais SWFs são buscados em `static.jogalo.com` pelo proxy do próprio app e ficam em cache local na primeira execução (por isso não sofrem bloqueio de CORS).

A lista está em [`starter-pack.txt`](starter-pack.txt). Jogos HTML5 são incorporados dos provedores originais (GameDistribution, Miniclip, GamePix, CrazyGames…) e precisam de internet, como no site original.

## Estrutura

```
index.html                 home
<canal>/index.html         páginas dos 84 canais
<canal>/<jogo>.html        páginas dos jogos (mesmas URLs do site original)
busca/  favoritos/  recentes/  canais/
assets/css/jogalo.css      estilo (identidade original)
assets/js/site.js          menu, busca, favoritos, histórico
assets/js/player.js        player HTML5 (iframe) + Flash (Ruffle)
assets/img/                capas, ícones dos canais, logos
assets/swf/                SWFs do starter pack (fora do Git)
assets/vendor/ruffle/      Ruffle 0.8.0 local
data/search.json           índice de busca
desktop/main.cjs           app Electron (servidor local + proxy/cache)
android/                   projeto Android (WebView + assets + proxy de SWF)
tools/                     servidor, empacotador, build desktop/android
_build/                    pipeline que gerou o catálogo e as páginas
_legacy/                   snapshot original do site (fora do Git)
```

## Scripts

```bash
npm install

npm start                 # servidor local em http://127.0.0.1:4180
npm run desktop           # abre o app Electron em modo desenvolvimento
npm run build:desktop     # gera dist/desktop/JogaloReborn-win-x64.zip
npm run build:android     # gera dist/JogaloReborn.apk (requer Android SDK)

node _build/crawl.mjs     # recoleta canais e jogos do site original
node _build/assets.mjs    # baixa capas, ícones e logos
node _build/swf.mjs       # baixa os SWFs para uso offline
node _build/build.mjs     # gera as 2.576 páginas
node tools/fetch-games.mjs  # baixa só o starter pack (clone limpo)
node tools/pack-site.mjs  # monta dist/web para os empacotamentos
```

## O que foi preservado

- Paleta e grade originais: header verde `#459B3E`, nomes em azul `#14639E`, destaque laranja `#E98601`, capas 65%.
- Menu com os 6 grupos e os 82 canais originais, com seus ícones.
- Catálogo com nomes, capas, descrições e controles reais do site.
- Ordem das seções da home e o rodapé com canais/jogos populares.
- Formato do `localStorage` (`bookmarks` e `played` como `[id, nome, imagem, caminho]`).

## Funcionalidades

Busca com sugestões instantâneas · categorias · favoritos · histórico · tela cheia (atalho `F`) · controles traduzidos · layout responsivo (6→2 colunas) · acessibilidade (skip link, landmarks, `aria-pressed`, foco visível) · Ruffle local · sem dependências de runtime externas.

## Limites conhecidos

- 18 jogos Flash cujo SWF não existe mais na origem foram removidos do catálogo.
- Jogos HTML5 dependem dos provedores originais (internet).
- O catálogo cobre até 36 jogos por canal; o site original tinha ~20 mil URLs.
- Os jogos pertencem aos seus autores; este projeto é de preservação e não redistribui nada com fins comerciais.

## Créditos

- Catálogo, capas e descrições: site original `jogalo.com`.
- Ruffle: [ruffle.rs](https://ruffle.rs) (MIT/Apache-2.0), embutido em `assets/vendor/ruffle`.
- Reconstrução, player, app desktop e Android: este repositório.
