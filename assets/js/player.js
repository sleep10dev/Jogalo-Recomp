/* Jogalo — reprodução de jogos: HTML5 (iframe) e Flash (Ruffle).
   Ruffle é servido localmente, junto do projeto. */
(function () {
    "use strict";

    var J = window.Jogalo;
    var stage = document.getElementById("game-stage");
    if (!stage || !J) return;

    var type = stage.getAttribute("data-type");
    var src = stage.getAttribute("data-src");
    var fallbackUrl = stage.getAttribute("data-fallback") || "";
    var remoteSrc = stage.getAttribute("data-remote") || "";
    var gameWidth = Number(stage.getAttribute("data-width")) || 800;
    var gameHeight = Number(stage.getAttribute("data-height")) || 600;
    var gameId = stage.getAttribute("data-id");
    var gameName = stage.getAttribute("data-name");
    var gameImage = stage.getAttribute("data-img");
    var gamePath = stage.getAttribute("data-path");

    var frame = stage.querySelector(".game-frame");
    var holder = stage.querySelector(".game-frame__inner");
    var loader = stage.querySelector(".game-loader");
    var fullButton = stage.querySelector("[data-fullscreen]");
    var likeButton = stage.querySelector("[data-like]");

    /* ---------- histórico ---------- */
    J.pushPlayed({ id: gameId, name: gameName, img: gameImage, path: gamePath });

    /* ---------- favoritos ---------- */
    function paintLike() {
        if (!likeButton) return;
        var active = J.isBookmarked(gameId);
        likeButton.setAttribute("aria-pressed", active ? "true" : "false");
        var label = likeButton.querySelector(".toolbar-btn__text");
        if (label) label.textContent = active ? "Favorito" : "Gostei";
        likeButton.title = active ? "Remover dos favoritos" : "Marcar como Gostei";
    }
    if (likeButton) {
        paintLike();
        likeButton.addEventListener("click", function () {
            J.toggleBookmark({ id: gameId, name: gameName, img: gameImage, path: gamePath });
            paintLike();
        });
    }

    /* ---------- dimensões ---------- */
    function fit() {
        var full = document.fullscreenElement === stage || stage.classList.contains("is-pseudo-fullscreen");
        var toolbar = stage.querySelector(".game-toolbar");
        var toolbarHeight = toolbar ? toolbar.offsetHeight : 0;
        var maxW = stage.clientWidth || window.innerWidth;
        var maxH = full
            ? window.innerHeight - toolbarHeight
            : Math.max(240, Math.round(window.innerHeight * 0.74) - toolbarHeight);
        var ratio = gameWidth / gameHeight;
        var width = maxW;
        var height = width / ratio;
        if (height > maxH) {
            height = maxH;
            width = height * ratio;
        }
        holder.style.width = Math.round(width) + "px";
        holder.style.height = Math.round(height) + "px";
        frame.style.height = Math.round(height) + "px";
    }

    function showLoader(message, kind, href) {
        if (!loader) return;
        loader.hidden = false;
        loader.classList.toggle("game-loader--error", kind === "error");
        loader.innerHTML =
            '<img src="' +
            J.root +
            'assets/img/loader.gif" alt="" width="32" height="32" />' +
            '<span>' +
            message +
            "</span>" +
            (href
                ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">Abrir o jogo em outra aba</a>'
                : "");
    }

    function hideLoader() {
        if (loader) loader.hidden = true;
    }

    /* ---------- HTML5 / iframe ---------- */
    function startIframe() {
        var iframe = document.createElement("iframe");
        iframe.src = src;
        iframe.title = gameName;
        iframe.loading = "eager";
        iframe.allow = "fullscreen; autoplay; encrypted-media; gamepad; microphone; camera";
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = "no-referrer-when-downgrade";
        iframe.addEventListener("load", hideLoader);
        holder.appendChild(iframe);
        showLoader("Carregando " + gameName + "…", "loading", fallbackUrl || null);
        // Muitos portais bloqueiam incorporação; oferece saída após alguns segundos.
        setTimeout(function () {
            if (loader && !loader.hidden) showLoader("O jogo está demorando para carregar.", "loading", fallbackUrl || null);
        }, 9000);
    }

    /* ---------- Flash / Ruffle ---------- */
    function startSwf() {
        showLoader("Carregando " + gameName + "…", "loading", null);
        var script = document.createElement("script");
        script.src = J.root + "assets/vendor/ruffle/ruffle.js";
        script.addEventListener("load", function () {
            if (!window.RufflePlayer) {
                showLoader("Não foi possível iniciar o player Flash.", "error", fallbackUrl || null);
                return;
            }
            window.RufflePlayer.config = window.RufflePlayer.config || {};
            window.RufflePlayer.config.letterbox = "on";
            var ruffle = window.RufflePlayer.newest();
            var player;
            try {
                player = ruffle.createPlayer();
            } catch (e) {
                showLoader("Não foi possível iniciar o player Flash.", "error", fallbackUrl || null);
                return;
            }
            player.style.width = "100%";
            player.style.height = "100%";
            holder.appendChild(player);
            player.addEventListener("loadedmetadata", hideLoader);
            var triedRemote = false;
            player.addEventListener("error", function () {
                // O arquivo não está no pacote local: tenta a fonte original (as builds
                // desktop/android fazem proxy dessa URL, evitando o bloqueio de CORS).
                if (!triedRemote && remoteSrc && src !== remoteSrc) {
                    triedRemote = true;
                    try {
                        player.load(remoteSrc);
                        return;
                    } catch (e) {
                        /* cai no aviso abaixo */
                    }
                }
                showLoader(
                    "Não foi possível abrir este jogo Flash. Tente novamente ou abra na fonte original.",
                    "error",
                    fallbackUrl || null,
                );
            });
            try {
                player.load(src);
            } catch (e) {
                showLoader("Não foi possível abrir este jogo Flash.", "error", fallbackUrl || null);
            }
            setTimeout(function () {
                if (loader && !loader.hidden && !loader.classList.contains("game-loader--error")) hideLoader();
            }, 12000);
        });
        script.addEventListener("error", function () {
            showLoader("Falha ao carregar o Ruffle (player Flash).", "error", fallbackUrl || null);
        });
        document.head.appendChild(script);
    }

    /* ---------- tela cheia ---------- */
    function enterFull() {
        if (stage.requestFullscreen) {
            stage.requestFullscreen().catch(function () {
                stage.classList.add("is-pseudo-fullscreen");
                document.body.classList.add("is-fullscreen");
            });
        } else {
            stage.classList.add("is-pseudo-fullscreen");
            document.body.classList.add("is-fullscreen");
        }
        setTimeout(fit, 60);
    }

    function exitFull() {
        if (document.fullscreenElement === stage && document.exitFullscreen) {
            document.exitFullscreen();
        }
        stage.classList.remove("is-pseudo-fullscreen");
        document.body.classList.remove("is-fullscreen");
        setTimeout(fit, 60);
    }

    if (fullButton) {
        fullButton.addEventListener("click", function () {
            var isFull = document.fullscreenElement === stage || stage.classList.contains("is-pseudo-fullscreen");
            if (isFull) exitFull();
            else enterFull();
        });
    }

    document.addEventListener("fullscreenchange", function () {
        var isFull = document.fullscreenElement === stage;
        if (fullButton) {
            fullButton.setAttribute("aria-pressed", isFull ? "true" : "false");
            var label = fullButton.querySelector(".toolbar-btn__text");
            if (label) label.textContent = isFull ? "Sair" : "Tela cheia";
        }
        fit();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key !== "f" && event.key !== "F") return;
        if (event.target && /input|textarea|select/i.test(event.target.tagName)) return;
        if (document.fullscreenElement === stage || stage.classList.contains("is-pseudo-fullscreen")) exitFull();
        else enterFull();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && stage.classList.contains("is-pseudo-fullscreen")) exitFull();
    });

    /* ---------- controles virtuais (touchscreen) ---------- */
    function startPad() {
        if (window.JogaloPad) {
            window.JogaloPad.mount(stage, type);
            return;
        }
        var script = document.createElement("script");
        script.src = J.root + "assets/js/gamepad.js";
        script.addEventListener("load", function () {
            if (window.JogaloPad) window.JogaloPad.mount(stage, type);
        });
        document.head.appendChild(script);
    }

    window.addEventListener("pagehide", function () {
        if (window.JogaloPad) window.JogaloPad.unmount();
    });

    window.addEventListener("resize", fit);
    fit();
    if (type === "swf") startSwf();
    else startIframe();
    startPad();
})();
