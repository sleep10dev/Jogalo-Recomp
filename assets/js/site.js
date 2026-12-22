/* Jogalo — utilidades compartilhadas (menu, busca instantânea, favoritos e histórico).
   Mantém o formato original do localStorage: [id, nome, imagem, caminho]. */
(function () {
    "use strict";

    var root = document.documentElement.getAttribute("data-root") || "";
    if (root && root.slice(-1) !== "/") root += "/";

    var PLACEHOLDER = root + "assets/img/no-cover.svg";

    var J = {
        root: root,
        placeholder: PLACEHOLDER,
        thumb: function (img) {
            return img ? root + "assets/img/thumbs/" + img : PLACEHOLDER;
        },
        href: function (path) {
            return root + String(path || "").replace(/^\//, "");
        },
        read: function (key) {
            try {
                var value = JSON.parse(localStorage.getItem(key));
                return Array.isArray(value) ? value : [];
            } catch (e) {
                return [];
            }
        },
        write: function (key, list) {
            try {
                localStorage.setItem(key, JSON.stringify(list));
            } catch (e) {
                /* modo privado / quota */
            }
        },
        isBookmarked: function (id) {
            return J.read("bookmarks").some(function (item) {
                return String(item[0]) === String(id);
            });
        },
        toggleBookmark: function (entry) {
            var list = J.read("bookmarks");
            var index = -1;
            for (var i = 0; i < list.length; i++) {
                if (String(list[i][0]) === String(entry.id)) index = i;
            }
            if (index >= 0) {
                list.splice(index, 1);
            } else {
                list.push([entry.id, entry.name, entry.img, entry.path]);
            }
            J.write("bookmarks", list);
            return index < 0;
        },
        pushPlayed: function (entry) {
            var list = J.read("played").filter(function (item) {
                return String(item[0]) !== String(entry.id);
            });
            list.push([entry.id, entry.name, entry.img, entry.path]);
            if (list.length > 30) list = list.slice(list.length - 30);
            J.write("played", list);
            try {
                localStorage.setItem("lastVisit", String(new Date().getTime()));
            } catch (e) {}
        },
        clearPlayed: function () {
            J.write("played", []);
        },
        card: function (item, options) {
            options = options || {};
            var id = item[0];
            var name = item[1];
            var img = item[2];
            var path = item[3];
            var li = document.createElement("li");
            li.className = "game-card";
            var link = document.createElement("a");
            link.className = "game-card__link";
            link.href = J.href(path);
            link.title = name;
            var cover = document.createElement("span");
            cover.className = "game-card__cover" + (options.recent ? " game-card__cover--recent" : "");
            var image = document.createElement("img");
            image.src = J.thumb(img);
            image.alt = name;
            image.loading = "lazy";
            image.decoding = "async";
            image.addEventListener("error", function () {
                if (image.src.indexOf("no-cover") === -1) image.src = PLACEHOLDER;
            });
            var label = document.createElement("strong");
            label.className = "game-card__name";
            label.textContent = name;
            cover.appendChild(image);
            link.appendChild(cover);
            link.appendChild(label);
            li.appendChild(link);
            if (options.removable) {
                var remove = document.createElement("button");
                remove.type = "button";
                remove.className = "game-card__remove";
                remove.setAttribute("aria-label", "Remover " + name + " dos favoritos");
                remove.textContent = "×";
                remove.addEventListener("click", function () {
                    J.toggleBookmark({ id: id });
                    li.remove();
                    if (!li.parentNode && options.onEmpty) options.onEmpty();
                });
                li.appendChild(remove);
            }
            return li;
        },
        fill: function (target, list, options) {
            if (!target) return;
            if (!list.length) {
                if (options && options.hideWhenEmpty) {
                    var section = target.closest(".panel-list");
                    if (section) section.hidden = true;
                    return;
                }
                var empty = document.createElement("p");
                empty.className = "empty-state";
                empty.innerHTML = options && options.emptyHTML ? options.emptyHTML : "Nada por aqui ainda.";
                target.appendChild(empty);
                return;
            }
            var ul = document.createElement("ul");
            ul.className = "game-grid";
            list.forEach(function (item) {
                ul.appendChild(J.card(item, options));
            });
            target.appendChild(ul);
        }
    };

    window.Jogalo = J;

    /* capas ausentes ou com erro caem no placeholder local */
    document.addEventListener(
        "error",
        function (event) {
            var el = event.target;
            if (el && el.tagName === "IMG" && el.getAttribute("data-fallback") !== "1") {
                el.setAttribute("data-fallback", "1");
                el.src = PLACEHOLDER;
            }
        },
        true,
    );

    /* ---------- menu mobile ---------- */
    function initMenu() {
        var toggle = document.querySelector("[data-menu-toggle]");
        var sidebar = document.getElementById("sidebar");
        if (!toggle || !sidebar) return;
        var backdrop = document.createElement("button");
        backdrop.type = "button";
        backdrop.className = "sidebar-backdrop";
        backdrop.setAttribute("aria-label", "Fechar menu");
        document.body.appendChild(backdrop);

        function close() {
            sidebar.classList.remove("is-open");
            backdrop.classList.remove("is-open");
            toggle.setAttribute("aria-expanded", "false");
        }
        toggle.addEventListener("click", function () {
            var open = sidebar.classList.toggle("is-open");
            backdrop.classList.toggle("is-open", open);
            toggle.setAttribute("aria-expanded", open ? "true" : "false");
            if (open) {
                var first = sidebar.querySelector("a");
                if (first) first.focus();
            }
        });
        backdrop.addEventListener("click", close);
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") close();
        });
        sidebar.addEventListener("click", function (event) {
            if (event.target.closest("a")) close();
        });
    }

    /* ---------- busca instantânea ---------- */
    function normalize(text) {
        return String(text || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    var indexPromise = null;
    function loadIndex() {
        if (!indexPromise) {
            indexPromise = fetch(root + "data/search.json")
                .then(function (response) {
                    if (!response.ok) throw new Error("índice indisponível");
                    return response.json();
                })
                .catch(function () {
                    return null;
                });
        }
        return indexPromise;
    }

    function initSuggestions() {
        var form = document.querySelector("[data-search-form]");
        var input = document.querySelector("[data-search-input]");
        if (!form || !input) return;
        var box = document.createElement("div");
        box.className = "suggestions";
        box.hidden = true;
        form.appendChild(box);
        var index = null;

        function render(items) {
            box.textContent = "";
            if (!items.length) {
                var empty = document.createElement("p");
                empty.className = "suggestions__empty";
                empty.textContent = "Nenhum jogo encontrado.";
                box.appendChild(empty);
                box.hidden = false;
                return;
            }
            var ul = document.createElement("ul");
            items.forEach(function (item) {
                var li = document.createElement("li");
                var a = document.createElement("a");
                a.href = J.href(item[1]);
                var img = document.createElement("img");
                img.src = J.thumb(item[2]);
                img.alt = "";
                img.loading = "lazy";
                img.addEventListener("error", function () {
                    if (img.src.indexOf("no-cover") === -1) img.src = PLACEHOLDER;
                });
                var span = document.createElement("span");
                span.textContent = item[0];
                a.appendChild(img);
                a.appendChild(span);
                li.appendChild(a);
                ul.appendChild(li);
            });
            box.appendChild(ul);
            box.hidden = false;
        }

        function search(term) {
            if (!index) return;
            var q = normalize(term).trim();
            if (q.length < 2) {
                box.hidden = true;
                return;
            }
            var scored = [];
            for (var i = 0; i < index.length; i++) {
                var name = normalize(index[i][0]);
                var pos = name.indexOf(q);
                if (pos === 0) scored.push([0, index[i]]);
                else if (pos > 0) scored.push([1, index[i]]);
            }
            scored.sort(function (a, b) {
                return a[0] - b[0] || a[1][0].localeCompare(b[1][0], "pt-BR");
            });
            render(
                scored.slice(0, 8).map(function (pair) {
                    return pair[1];
                }),
            );
        }

        input.addEventListener("focus", function () {
            loadIndex().then(function (data) {
                index = data;
                if (input.value.trim().length >= 2) search(input.value);
            });
        });
        input.addEventListener("input", function () {
            loadIndex().then(function (data) {
                index = data;
                search(input.value);
            });
        });
        input.addEventListener("keydown", function (event) {
            if (event.key === "Escape") box.hidden = true;
        });
        document.addEventListener("click", function (event) {
            if (!form.contains(event.target)) box.hidden = true;
        });
    }

    /* ---------- páginas de busca / favoritos / recentes ---------- */
    function initSearchPage() {
        var page = document.querySelector("[data-search-page]");
        if (!page) return;
        var form = page.querySelector("form");
        var input = page.querySelector("input[type='search']");
        var results = page.querySelector("[data-results]");
        var status = page.querySelector("[data-status]");
        var params = new URLSearchParams(location.search);
        var query = params.get("q") || "";
        input.value = query;

        function renderList(items) {
            results.textContent = "";
            var ul = document.createElement("ul");
            ul.className = "game-grid";
            items.forEach(function (item) {
                ul.appendChild(
                    J.card([item[4] || item[0], item[0], item[2], item[1]], {}),
                );
            });
            results.appendChild(ul);
        }

        loadIndex().then(function (data) {
            if (!data) {
                status.textContent = "Não foi possível carregar o catálogo de busca.";
                return;
            }
            function run(term) {
                var q = normalize(term).trim();
                if (!q) {
                    status.textContent = "Digite o nome de um jogo para buscar.";
                    results.textContent = "";
                    return;
                }
                var found = data.filter(function (item) {
                    return normalize(item[0]).indexOf(q) !== -1;
                });
                found.sort(function (a, b) {
                    var pa = normalize(a[0]).indexOf(q) === 0 ? 0 : 1;
                    var pb = normalize(b[0]).indexOf(q) === 0 ? 0 : 1;
                    return pa - pb || a[0].localeCompare(b[0], "pt-BR");
                });
                status.textContent =
                    found.length === 0
                        ? 'Nenhum jogo encontrado para "' + term + '".'
                        : found.length + (found.length === 1 ? " jogo encontrado" : " jogos encontrados");
                renderList(found.slice(0, 120));
                if (found.length > 120) {
                    var more = document.createElement("p");
                    more.className = "empty-state";
                    more.textContent = "Mostrando os 120 primeiros resultados. Refine a busca para ver outros jogos.";
                    results.appendChild(more);
                }
                document.title = '"' + term + '" — Busca no Jogalo';
            }
            run(query);
            form.addEventListener("submit", function (event) {
                event.preventDefault();
                var term = input.value.trim();
                var url = new URL(location.href);
                if (term) url.searchParams.set("q", term);
                else url.searchParams.delete("q");
                history.replaceState(null, "", url);
                run(term);
            });
        });
    }

    function initLibrary() {
        var target = document.querySelector("[data-library]");
        if (!target) return;
        var key = target.getAttribute("data-library");
        var list = J.read(key).slice().reverse();
        var clear = document.querySelector("[data-clear-history]");
        var emptyHTML =
            key === "bookmarks"
                ? 'Você ainda não marcou jogos. Abra um jogo e clique em <strong>Gostei</strong> para guardá-lo aqui.'
                : 'Nenhum jogo recente. Os jogos que você abrir aparecerão aqui.';
        J.fill(target, list, {
            removable: key === "bookmarks",
            recent: key === "played",
            emptyHTML: emptyHTML,
            hideWhenEmpty: false,
        });
        if (clear) {
            clear.hidden = list.length === 0;
            clear.addEventListener("click", function () {
                J.clearPlayed();
                location.reload();
            });
        }
    }

    function initHomeLibrary() {
        var bookmarks = document.querySelector("[data-bookmarks]");
        var recent = document.querySelector("[data-recent]");
        if (bookmarks) {
            var list = J.read("bookmarks").slice().reverse();
            if (list.length) {
                J.fill(bookmarks, list, { removable: true });
                var panel = bookmarks.closest(".panel-list");
                if (panel) panel.hidden = false;
            }
        }
        if (recent) {
            var played = J.read("played").slice().reverse();
            if (played.length) {
                J.fill(recent, played, { recent: true });
                var panel2 = recent.closest(".panel-list");
                if (panel2) panel2.hidden = false;
            }
        }
    }

    function boot() {
        initMenu();
        initSuggestions();
        initSearchPage();
        initLibrary();
        initHomeLibrary();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})();
