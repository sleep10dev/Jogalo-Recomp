/* Jogalo — controles virtuais (touchscreen) para os jogos que dependem de teclado.
   O mapa data/controls-map.json diz quais jogos precisam de pad e quais teclas usar.
   Dois backends de injeção: eventos no DOM (Ruffle/Flash e HTML5 da mesma origem) e,
   no app Android, a ponte nativa JogaloNative (dispatchKeyEvent no WebView), que é o
   único caminho para iframes de terceiros (cross-origin). */
(function () {
    "use strict";

    if (window.JogaloPad) return;

    var J = window.Jogalo || { root: "" };
    var root = J.root || "";

    var KEYMAP = {
        Up: { key: "ArrowUp", code: "ArrowUp", kc: 38, android: "DPAD_UP" },
        Down: { key: "ArrowDown", code: "ArrowDown", kc: 40, android: "DPAD_DOWN" },
        Left: { key: "ArrowLeft", code: "ArrowLeft", kc: 37, android: "DPAD_LEFT" },
        Right: { key: "ArrowRight", code: "ArrowRight", kc: 39, android: "DPAD_RIGHT" },
        Space: { key: " ", code: "Space", kc: 32, android: "SPACE" },
        Shift: { key: "Shift", code: "ShiftLeft", kc: 16, android: "SHIFT_LEFT", loc: 1 },
        Ctrl: { key: "Control", code: "ControlLeft", kc: 17, android: "CTRL_LEFT", loc: 1 },
        Enter: { key: "Enter", code: "Enter", kc: 13, android: "ENTER" },
        Esc: { key: "Escape", code: "Escape", kc: 27, android: "ESCAPE" },
        Tab: { key: "Tab", code: "Tab", kc: 9, android: "TAB" }
    };
    for (var L = 65; L <= 90; L++) {
        var letra = String.fromCharCode(L);
        KEYMAP[letra] = { key: letra.toLowerCase(), code: "Key" + letra, kc: L, android: letra };
    }
    for (var D = 48; D <= 57; D++) {
        KEYMAP[String.fromCharCode(D)] = { key: String.fromCharCode(D), code: "Digit" + String.fromCharCode(D), kc: D, android: String.fromCharCode(D) };
    }

    var bridge = null;
    try {
        bridge = window.JogaloNative && typeof window.JogaloNative.key === "function" ? window.JogaloNative : null;
    } catch (e) {
        bridge = null;
    }

    var PREF_KEY = "jogalo:pad";
    var state = {
        stage: null,
        holder: null,
        type: "",
        entry: null,
        el: null,
        pressed: {},
        focused: false,
        mounted: false
    };

    function pref() {
        try {
            return localStorage.getItem(PREF_KEY) || "auto";
        } catch (e) {
            return "auto";
        }
    }

    function setPref(value) {
        try {
            localStorage.setItem(PREF_KEY, value);
        } catch (e) {
            /* modo privado */
        }
    }

    function touchCapable() {
        if (navigator.maxTouchPoints > 0) return true;
        return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    }

    function injectCss() {
        if (document.getElementById("jogalo-pad-css")) return;
        var link = document.createElement("link");
        link.id = "jogalo-pad-css";
        link.rel = "stylesheet";
        link.href = root + "assets/css/gamepad.css";
        document.head.appendChild(link);
    }

    function playerElement() {
        if (!state.holder) return null;
        return state.holder.querySelector("ruffle-player") || state.holder.querySelector("canvas");
    }

    function focusGame() {
        if (state.focused) return;
        state.focused = true;
        var el = playerElement();
        if (!el) return;
        var opts = { bubbles: true, cancelable: true, view: window, clientX: 1, clientY: 1 };
        try {
            el.dispatchEvent(new MouseEvent("mousedown", opts));
            el.dispatchEvent(new MouseEvent("mouseup", opts));
            el.dispatchEvent(new MouseEvent("click", opts));
        } catch (e) {
            /* browser sem MouseEvent construtor */
        }
        if (typeof el.focus === "function") {
            try {
                el.focus();
            } catch (e) {
                /* ignore */
            }
        }
    }

    function dispatchDom(desc, down) {
        var ev;
        try {
            ev = new KeyboardEvent(down ? "keydown" : "keyup", {
                key: desc.key,
                code: desc.code,
                location: desc.loc || 0,
                bubbles: true,
                cancelable: true,
                view: window
            });
        } catch (e) {
            return;
        }
        try {
            Object.defineProperty(ev, "keyCode", { get: function () { return desc.kc; } });
            Object.defineProperty(ev, "which", { get: function () { return desc.kc; } });
            Object.defineProperty(ev, "charCode", { get: function () { return down && desc.key.length === 1 ? desc.kc : 0; } });
        } catch (e) {
            /* navegadores antigos: sem keyCode é só um detalhe */
        }
        var target = playerElement() || state.holder || document.body;
        target.dispatchEvent(ev);
    }

    function emit(id, down) {
        var desc = KEYMAP[id];
        if (!desc) return;
        if (bridge) {
            try {
                bridge.key(desc.android, !!down);
                return;
            } catch (e) {
                /* cai para o DOM */
            }
        }
        focusGame();
        dispatchDom(desc, !!down);
    }

    function press(id) {
        state.pressed[id] = (state.pressed[id] || 0) + 1;
        if (state.pressed[id] === 1) emit(id, true);
    }

    function release(id) {
        if (!state.pressed[id]) return;
        state.pressed[id] -= 1;
        if (state.pressed[id] <= 0) {
            delete state.pressed[id];
            emit(id, false);
        }
    }

    function releaseAll() {
        var pendentes = Object.keys(state.pressed);
        state.pressed = {};
        for (var i = 0; i < pendentes.length; i++) emit(pendentes[i], false);
    }

    /* ---------- montagem dos controles ---------- */

    function has(keys, k) {
        return keys.indexOf(k) !== -1;
    }

    function buildSpec(entry) {
        var keys = entry.k || [];
        var setas = ["Left", "Up", "Down", "Right"].filter(function (k) { return has(keys, k); });
        var wasd = ["W", "A", "S", "D"].filter(function (k) { return has(keys, k); });
        var move = setas.length >= 2 ? setas : wasd.length ? wasd : ["Left", "Up", "Down", "Right"];
        var move2 = setas.length >= 2 && wasd.length ? wasd : null;
        var actions = [];
        if (has(keys, "Space")) actions.push({ id: "Space", label: "A" });
        if (has(keys, "Shift")) actions.push({ id: "Shift", label: "B" });
        if (has(keys, "Ctrl")) actions.push({ id: "Ctrl", label: "C" });
        if (has(keys, "Enter")) actions.push({ id: "Enter", label: "OK", small: true });
        if (has(keys, "Esc")) actions.push({ id: "Esc", label: "esc", small: true });
        if (has(keys, "Tab")) actions.push({ id: "Tab", label: "tab", small: true });
        // jogos em que as teclas não foram identificadas: Espaço é a ação mais comum
        if (!keys.length && ["L1", "L2", "L3"].indexOf(entry.l) !== -1) actions.push({ id: "Space", label: "A" });
        var grid = keys.filter(function (k) {
            if (/^[0-9]$/.test(k)) return true;
            return entry.l === "L6" && /^[A-Z]$/.test(k) && ["W", "A", "S", "D"].indexOf(k) === -1;
        }).slice(0, 8);
        if (entry.l === "T1" || (!setas.length && !wasd.length && !actions.length && !grid.length)) {
            // jogo sem direção mapeada: só um D-pad mínimo, ainda útil
        }
        return { move: move, move2: move2, actions: actions, grid: grid, minimal: entry.l === "T1" };
    }

    function el(tag, cls, attrs) {
        var node = document.createElement(tag);
        if (cls) node.className = cls;
        if (attrs) {
            for (var k in attrs) {
                if (Object.prototype.hasOwnProperty.call(attrs, k)) node.setAttribute(k, attrs[k]);
            }
        }
        return node;
    }

    function bindButton(node, id) {
        node.dataset.key = id;
        node.setAttribute("role", "button");

        function down(ev) {
            if (ev) {
                ev.preventDefault();
                ev.stopPropagation();
            }
            node.classList.add("is-down");
            press(id);
            if (node.setPointerCapture && ev && ev.pointerId != null) {
                try {
                    node.setPointerCapture(ev.pointerId);
                } catch (e) {
                    /* ignore */
                }
            }
        }

        function up(ev) {
            if (ev) {
                ev.preventDefault();
                ev.stopPropagation();
            }
            node.classList.remove("is-down");
            release(id);
        }

        if (window.PointerEvent) {
            node.addEventListener("pointerdown", down);
            node.addEventListener("pointerup", up);
            node.addEventListener("pointercancel", up);
            node.addEventListener("lostpointercapture", up);
        } else {
            node.addEventListener("touchstart", down);
            node.addEventListener("touchend", up);
            node.addEventListener("touchcancel", up);
            node.addEventListener("mousedown", down);
            node.addEventListener("mouseup", up);
            node.addEventListener("mouseleave", up);
        }
        node.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    }

    function makeDpad(spec, alias) {
        var pad = el("div", "jpad__dpad");
        var centro = el("div", "jpad__dpad-hub");
        pad.appendChild(centro);
        var posicoes = { Up: "u", Left: "l", Right: "r", Down: "d" };
        for (var i = 0; i < spec.length; i++) {
            var k = spec[i];
            if (!posicoes[k]) continue;
            var b = el("button", "jpad__btn jpad__btn--dir jpad__btn--" + posicoes[k], { type: "button", "aria-label": k });
            b.innerHTML = '<span aria-hidden="true"></span>';
            bindButton(b, alias ? alias[k] : k);
            pad.appendChild(b);
        }
        return pad;
    }

    function makeActions(actions) {
        var box = el("div", "jpad__actions");
        for (var i = 0; i < actions.length; i++) {
            var a = actions[i];
            var b = el("button", "jpad__btn jpad__btn--action" + (a.small ? " jpad__btn--small" : ""), { type: "button", "aria-label": a.id });
            b.textContent = a.label;
            bindButton(b, a.id);
            box.appendChild(b);
        }
        return box;
    }

    function makeGrid(list) {
        var box = el("div", "jpad__grid");
        for (var i = 0; i < list.length; i++) {
            var b = el("button", "jpad__btn jpad__btn--key", { type: "button", "aria-label": list[i] });
            b.textContent = list[i];
            bindButton(b, list[i]);
            box.appendChild(b);
        }
        return box;
    }

    function render(entry) {
        injectCss();
        var spec = buildSpec(entry);
        var wrap = el("div", "jpad", { "data-layout": entry.l || "L1" });
        wrap.setAttribute("role", "group");
        wrap.setAttribute("aria-label", "Controles na tela");

        var esquerda = el("div", "jpad__side jpad__side--left");
        if (!spec.minimal && spec.move) esquerda.appendChild(makeDpad(spec.move));
        if (spec.move2) {
            var alias = { Up: "W", Left: "A", Down: "S", Right: "D" };
            var direita = el("div", "jpad__side jpad__side--right");
            direita.appendChild(makeDpad(spec.move2, alias));
            wrap.appendChild(direita);
        }
        wrap.appendChild(esquerda);

        var acoes = el("div", "jpad__side jpad__side--actions");
        if (spec.actions.length) acoes.appendChild(makeActions(spec.actions));
        if (spec.grid.length) acoes.appendChild(makeGrid(spec.grid));
        wrap.appendChild(acoes);

        var toggle = el("button", "jpad__toggle", { type: "button", "aria-label": "Mostrar ou ocultar controles" });
        toggle.textContent = "⌨";
        toggle.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var oculto = wrap.classList.toggle("is-hidden");
            setPref(oculto ? "off" : "on");
            toggle.setAttribute("aria-pressed", oculto ? "false" : "true");
        });
        wrap.appendChild(toggle);

        if (pref() === "off") wrap.classList.add("is-hidden");
        if (entry.l === "T1") wrap.classList.add("jpad--minimal");

        (state.stage || document.body).appendChild(wrap);
        state.el = wrap;
        state.mounted = true;
        if (!touchCapable() && pref() !== "on") wrap.classList.add("jpad--peek");
        place();
        agendar();
        if (touchCapable()) telaCheia();
        return wrap;
    }

    /* Em celular o jogo abre em tela cheia (classe já usada pelo player), para os
       controles ficarem sobre o palco em vez de sobre o texto da página. */
    function telaCheia() {
        var stage = state.stage;
        if (!stage) return;
        if (document.fullscreenElement === stage) return;
        if (stage.classList.contains("is-pseudo-fullscreen")) return;
        stage.classList.add("is-pseudo-fullscreen");
        document.body.classList.add("is-fullscreen");
        try {
            window.dispatchEvent(new Event("resize"));
        } catch (e) {
            /* ignore */
        }
    }

    /* ---------- posicionamento sobre o palco ---------- */

    function place() {
        if (!state.el) return;
        var holder = state.holder || state.stage;
        if (!holder) return;
        var r = holder.getBoundingClientRect();
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var margem = 10;
        var dpad = state.el.querySelector(".jpad__dpad");
        var padH = dpad ? dpad.offsetHeight : 110;
        var abaixo = vh - r.bottom;
        var topo = abaixo > padH + margem * 2 ? r.bottom + margem : Math.max(margem, r.bottom - padH - margem);
        var base = topo + padH;

        var toggle = state.el.querySelector(".jpad__toggle");
        if (toggle) {
            toggle.style.left = Math.round(Math.min(vw - 48, Math.max(6, r.right - 46))) + "px";
            toggle.style.top = Math.round(Math.max(6, r.top + 6)) + "px";
        }

        var esquerda = state.el.querySelector(".jpad__side--left");
        var direita = state.el.querySelector(".jpad__side--right");
        var acoes = state.el.querySelector(".jpad__side--actions");

        function posiciona(node, x) {
            if (!node) return;
            node.style.left = Math.round(Math.max(4, Math.min(vw - node.offsetWidth - 4, x))) + "px";
            node.style.top = Math.round(base - node.offsetHeight) + "px";
        }

        if (esquerda) posiciona(esquerda, r.left + margem);
        var borda = Math.min(vw - 4, r.right - margem);
        if (acoes) {
            posiciona(acoes, borda - acoes.offsetWidth);
            borda -= acoes.offsetWidth + 8;
        }
        if (direita) {
            posiciona(direita, borda - direita.offsetWidth);
        }
    }

    var agendado = false;
    function agendar() {
        if (agendado) return;
        agendado = true;
        window.requestAnimationFrame(function () {
            agendado = false;
            place();
        });
    }

    function watchLayout() {
        window.addEventListener("resize", agendar);
        window.addEventListener("orientationchange", agendar);
        window.addEventListener("scroll", agendar, { passive: true });
        document.addEventListener("fullscreenchange", agendar);
        document.addEventListener("webkitfullscreenchange", agendar);
    }

    /* ---------- ciclo de vida ---------- */

    var mapCache = null;

    function loadMap(cb) {
        if (mapCache) {
            cb(mapCache);
            return;
        }
        var url = root + "data/controls-map.json";
        if (typeof fetch === "function") {
            fetch(url)
                .then(function (r) { return r.json(); })
                .then(function (json) {
                    mapCache = json.games || {};
                    cb(mapCache);
                })
                .catch(function () { cb(null); });
        } else {
            cb(null);
        }
    }

    function mount(stage, type) {
        if (state.mounted) return;
        stage = stage || document.getElementById("game-stage");
        if (!stage) return;
        var path = (stage.getAttribute("data-path") || "").replace(/^\/+/, "");
        if (!path) return;
        var temPonte = !!bridge;
        if (!temPonte && !touchCapable() && pref() !== "on") return;

        state.stage = stage;
        state.type = type || stage.getAttribute("data-type") || "";
        state.holder = stage.querySelector(".game-frame__inner") || stage;

        // iframe de terceiros sem ponte nativa: as teclas não teriam como entrar no jogo
        if (state.type === "iframe" && !temPonte) return;

        loadMap(function (mapa) {
            if (!mapa || !mapa[path]) return;
            state.entry = mapa[path];
            render(state.entry);
            window.addEventListener("blur", releaseAll);
            window.addEventListener("pagehide", releaseAll);
            document.addEventListener("visibilitychange", function () {
                if (document.hidden) releaseAll();
            });
            watchLayout();
            setTimeout(agendar, 120);
            setTimeout(agendar, 600);
        });
    }

    function unmount() {
        releaseAll();
        if (state.el && state.el.parentNode) state.el.parentNode.removeChild(state.el);
        state.el = null;
        state.mounted = false;
    }

    window.JogaloPad = { mount: mount, unmount: unmount, releaseAll: releaseAll };
})();
