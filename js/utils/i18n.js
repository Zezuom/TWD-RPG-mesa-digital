/* =====================================
   ESTRUTURA DE INTERNACIONALIZAÇÃO (i18n) — PT-BR / EN
   Permite alternar rótulos principais da interface e expandir facilmente.
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CHAVE_IDIOMA = "twd-idioma-app";

    const DICIONARIO = {
        "pt-BR": {
            "nav.painel": "Painel",
            "nav.personagens": "Personagens",
            "nav.refugio": "Refúgio",
            "nav.viagem": "Viagens",
            "nav.escudo": "Escudo",
            "nav.ajuda": "Ajuda",
            "btn.buscar": "Buscar (Ctrl+K)",
            "btn.opcoes": "Opções",
            "btn.audio": "Áudio",
            "btn.escuro": "Escuro",
            "btn.modo_bolso": "Modo Bolso",
            "btn.imprimir": "Imprimir / PDF",
            "btn.exportar_backup": "Exportar Backup (.json)",
            "btn.campanhas": "Gerenciar Campanhas",
            "btn.segunda_tela": "Abrir Segunda Tela (/tela)"
        },
        "en": {
            "nav.painel": "Dashboard",
            "nav.personagens": "Characters",
            "nav.refugio": "Haven",
            "nav.viagem": "Travel",
            "nav.escudo": "GM Screen",
            "nav.ajuda": "Help",
            "btn.buscar": "Search (Ctrl+K)",
            "btn.opcoes": "Options",
            "btn.audio": "Audio",
            "btn.escuro": "Dark",
            "btn.modo_bolso": "Pocket Mode",
            "btn.imprimir": "Print / PDF",
            "btn.exportar_backup": "Export Backup (.json)",
            "btn.campanhas": "Manage Campaigns",
            "btn.segunda_tela": "Open Second Screen (/tela)"
        }
    };

    let idiomaAtual = "pt-BR";
    try {
        const salvo = localStorage.getItem(CHAVE_IDIOMA);
        if (salvo && DICIONARIO[salvo]) idiomaAtual = salvo;
    } catch (_e) { /* ignore */ }

    function t(chave, fallback = "") {
        return DICIONARIO[idiomaAtual]?.[chave] ?? DICIONARIO["pt-BR"]?.[chave] ?? fallback ?? chave;
    }

    function aplicarIdioma(root = document) {
        if (!root || !root.querySelectorAll) return;
        root.querySelectorAll("[data-i18n]").forEach(el => {
            const k = el.getAttribute("data-i18n");
            if (k && DICIONARIO[idiomaAtual]?.[k]) {
                el.textContent = DICIONARIO[idiomaAtual][k];
            }
        });
        document.documentElement.lang = idiomaAtual;
        const sel = document.getElementById("sel-idioma-app");
        if (sel && sel.value !== idiomaAtual) sel.value = idiomaAtual;
    }

    function definirIdioma(lang) {
        idiomaAtual = DICIONARIO[lang] ? lang : "pt-BR";
        try { localStorage.setItem(CHAVE_IDIOMA, idiomaAtual); } catch (_e) { /* ignore */ }
        aplicarIdioma(document);
    }

    function inicializar() {
        const sel = document.getElementById("sel-idioma-app");
        if (sel) {
            sel.value = idiomaAtual;
            sel.addEventListener("change", () => definirIdioma(sel.value));
        }
        aplicarIdioma(document);
    }

    ns.i18n = {
        DICIONARIO,
        obterIdioma: () => idiomaAtual,
        definirIdioma,
        t,
        aplicarIdioma,
        inicializar
    };

})(window.TWDCampanha);
