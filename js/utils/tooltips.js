/* =====================================
   MOTOR DE TOOLTIPS DINÂMICOS (DESKTOP HOVER + MOBILE ?)
   Usa data-tooltip="chave" ligado a window.TWDCampanha.glossario.
   Posiciona via getBoundingClientRect() evitando cortes nas bordas.
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    let elFlutuante = null;
    let alvoFixado = null;
    let initialized = false;

    function garantirElemento() {
        if (elFlutuante) return elFlutuante;
        elFlutuante = document.createElement("div");
        elFlutuante.id = "twd-tooltip-flutuante";
        elFlutuante.className = "twd-tooltip-flutuante ocultar-impressao";
        elFlutuante.setAttribute("role", "tooltip");
        elFlutuante.hidden = true;
        document.body.appendChild(elFlutuante);
        return elFlutuante;
    }

    function obterEntrada(chave) {
        const g = ns.glossario || {};
        return g[chave] || null;
    }

    function posicionar(alvo) {
        const tt = garantirElemento();
        if (tt.hidden || !alvo) return;

        const rect = alvo.getBoundingClientRect();
        const ttRect = tt.getBoundingClientRect();
        const margem = 10;

        let top = rect.bottom + 8;
        let left = rect.left + (rect.width / 2) - (ttRect.width / 2);

        if (top + ttRect.height > window.innerHeight - margem) {
            top = rect.top - ttRect.height - 8;
        }
        if (top < margem) {
            top = margem;
        }
        if (left + ttRect.width > window.innerWidth - margem) {
            left = window.innerWidth - ttRect.width - margem;
        }
        if (left < margem) {
            left = margem;
        }

        tt.style.top = `${Math.round(top)}px`;
        tt.style.left = `${Math.round(left)}px`;
    }

    function preencherTextoComIcones(container, texto) {
        const partes = String(texto || "").split(/(\[icone:[a-z0-9-]+\])/g);
        partes.forEach(parte => {
            const m = parte.match(/^\[icone:([a-z0-9-]+)\]$/);
            if (m && ns.icones?.criar) {
                container.appendChild(ns.icones.criar(m[1]));
            } else if (parte) {
                container.appendChild(document.createTextNode(parte));
            }
        });
    }

    function mostrar(chave, alvo, { fixar = false } = {}) {
        const info = obterEntrada(chave);
        if (!info) return;
        const tt = garantirElemento();
        tt.innerHTML = "";

        const st = document.createElement("strong");
        st.textContent = info.titulo;
        const p = document.createElement("div");
        preencherTextoComIcones(p, info.texto);
        tt.append(st, p);

        if (fixar) {
            alvoFixado = alvo;
            tt.classList.add("fixado");
        } else if (!alvoFixado) {
            tt.classList.remove("fixado");
        }

        tt.hidden = false;
        // Garante leitura correta de dimensões após remover hidden
        requestAnimationFrame(() => posicionar(alvo));
    }

    function esconder({ forcar = false } = {}) {
        if (alvoFixado && !forcar) return;
        alvoFixado = null;
        if (elFlutuante) {
            elFlutuante.hidden = true;
            elFlutuante.classList.remove("fixado");
        }
    }

    function hidratar(raiz = document) {
        if (!raiz || typeof raiz.querySelectorAll !== "function") return;
        const itens = raiz.querySelectorAll("[data-tooltip]");
        itens.forEach(el => {
            const chave = el.getAttribute("data-tooltip");
            if (!chave || !obterEntrada(chave)) return;
            // Remove title nativo conflitante
            if (el.hasAttribute("title")) el.removeAttribute("title");

            if (el.dataset.tooltipHidratado === "1") return;
            el.dataset.tooltipHidratado = "1";

            // Eventos desktop hover/focus
            el.addEventListener("mouseenter", () => {
                if (!alvoFixado) mostrar(chave, el, { fixar: false });
            });
            el.addEventListener("mouseleave", () => {
                if (!alvoFixado) esconder();
            });
            el.addEventListener("focusin", (ev) => {
                if (ev.target === el && !alvoFixado) mostrar(chave, el, { fixar: false });
            });
            el.addEventListener("focusout", () => {
                if (!alvoFixado) esconder();
            });

            // Ícone ? discreto para toque no mobile (a menos que explicitamente desativado)
            if (el.hasAttribute("data-tooltip-sem-icone")) return;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "icone-ajuda-tooltip ocultar-impressao";
            btn.textContent = "?";
            btn.setAttribute("aria-label", `Explicação sobre ${obterEntrada(chave).titulo}`);
            btn.dataset.tooltipBtn = chave;
            btn.addEventListener("click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (alvoFixado === btn) {
                    esconder({ forcar: true });
                } else {
                    mostrar(chave, btn, { fixar: true });
                }
            });

            // Se o elemento for input/select/textarea/label com controles dentro, coloca logo após ou no cabeçalho
            if (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA") {
                el.insertAdjacentElement("afterend", btn);
            } else {
                // Em labels de campo ou títulos, insere no topo antes de inputs filhos
                const primeiroCampo = el.querySelector(":scope > input, :scope > select, :scope > textarea");
                if (primeiroCampo) {
                    el.insertBefore(btn, primeiroCampo);
                } else {
                    el.appendChild(btn);
                }
            }
        });
    }

    function inicializar() {
        if (!initialized) {
            initialized = true;
            garantirElemento();

            document.addEventListener("click", (ev) => {
                if (!alvoFixado) return;
                if (elFlutuante && elFlutuante.contains(ev.target)) return;
                if (ev.target.closest?.(".icone-ajuda-tooltip")) return;
                esconder({ forcar: true });
            });

            document.addEventListener("keydown", (ev) => {
                if (ev.key === "Escape") esconder({ forcar: true });
            });

            window.addEventListener("scroll", () => {
                if (alvoFixado) posicionar(alvoFixado);
                else esconder();
            }, { passive: true });

            window.addEventListener("resize", () => {
                if (alvoFixado) posicionar(alvoFixado);
            });
        }
        hidratar(document);
    }

    ns.tooltips = {
        inicializar,
        hidratar,
        mostrar,
        esconder
    };

})(window.TWDCampanha);
