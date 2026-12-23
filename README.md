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

Baixe `JogaloReborn.apk` em [Releases](../../releases) e instale (Android 6.0+). O app abre o mesmo site em tela cheia, com os jogos do starter pack já embutidos. Os jogos que dependem de teclado ganham controles virtuais na tela (veja abaixo).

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
assets/js/gamepad.js       controles virtuais (touchscreen) dos jogos de teclado
assets/css/gamepad.css     estilo dos controles virtuais
data/controls-map.json     jogo → arquétipo de pad + teclas reais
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

## Controles virtuais (touchscreen)

Dos 2.489 jogos do catálogo, **1.303 dependem de teclado** — e 1.192 deles só funcionam assim. No celular, esses jogos recebem controles na tela automaticamente; os outros 839 (mouse/toque) continuam sem nenhum overlay, e no desktop nada muda.

O mapeamento não é genérico: `data/controls-map.json` guarda, por jogo, o arquétipo de pad e as teclas reais detectadas no binário do SWF (além dos controles publicados no portal original). São 8 arquétipos:

| Pad | Quando | Layout |
| --- | --- | --- |
| L1 | plataforma, corrida, ação | D-pad + botão A |
| L2 | ação + correr/frear | D-pad + A + B |
| L3 | tiro/veículo com habilidade | D-pad + A + B + C |
| L4 | 2 jogadores no mesmo aparelho | dois D-pads (setas e WASD) |
| L5 | menus/quiz | D-pad + OK (Enter) + esc |
| L6 | FPS/io/GTA | D-pad + ações + grade de atalhos |
| L7 | forca, caça-palavras | teclado de texto na tela |
| T1 | jogo de toque com ajuste fino | D-pad mínimo opcional |

Como as teclas chegam ao jogo:

- **Flash (Ruffle) e HTML5 da mesma origem:** eventos `keydown`/`keyup` sintéticos no elemento do player, com `key`, `code`, `keyCode` e `which` preenchidos. O Ruffle não exige eventos confiáveis — ele mesmo usa `KeyboardEvent` sintético no teclado virtual dele.
- **HTML5 de outra origem (iframe de terceiros):** só é possível pelo motor. No app Android, o pad chama `JogaloNative.key("DPAD_LEFT", true)` e o `MainActivity` entrega via `WebView.dispatchKeyEvent` — o mesmo caminho de um teclado físico, que alcança o frame com foco.

Cuidados já implementados: tecla solta ao perder foco/visibilidade, `touch-action: none`, sem auto-repeat sintético, controles ancorados no palco (e tela cheia automática no celular), botão para ocultar (preferência salva em `localStorage`).

## Limites conhecidos

- 18 jogos Flash cujo SWF não existe mais na origem foram removidos do catálogo.
- Jogos HTML5 dependem dos provedores originais (internet).
- O catálogo cobre até 36 jogos por canal; o site original tinha ~20 mil URLs.
- 346 jogos ficaram inconclusivos na auditoria de controles: iframes de terceiros sem documentação e SWFs com código carregado em runtime.
- Os jogos pertencem aos seus autores; este projeto é de preservação e não redistribui nada com fins comerciais.

## Créditos

- Catálogo, capas e descrições: site original `jogalo.com`.
- Ruffle: [ruffle.rs](https://ruffle.rs) (MIT/Apache-2.0), embutido em `assets/vendor/ruffle`.
- Reconstrução, player, app desktop e Android: este repositório.
