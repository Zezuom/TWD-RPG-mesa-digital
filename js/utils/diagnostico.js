/* =====================================
   DIAGNÓSTICO, RING BUFFER DE ERROS E WAKE LOCK API
   TWD Universe RPG — Gerenciador de Campanha
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const MAX_ENTRADAS = 100;
    const bufferLogs = [];
    const ouvintes = new Set();

    let wakeLockSentinel = null;
    let wakeLockDesejado = false;

    function formatarHora(date = new Date()) {
        return date.toLocaleTimeString("pt-BR", { hour12: false });
    }

    function registrar(tipo = "info", mensagem = "", detalhes = "") {
        const entrada = {
            ts: new Date().toISOString(),
            hora: formatarHora(),
            tipo, // "info" | "aviso" | "erro" | "rede"
            mensagem: String(mensagem || ""),
            detalhes: detalhes ? String(detalhes).slice(0, 600) : ""
        };
        bufferLogs.push(entrada);
        if (bufferLogs.length > MAX_ENTRADAS) {
            bufferLogs.splice(0, bufferLogs.length - MAX_ENTRADAS);
        }
        ouvintes.forEach(fn => {
            try { fn(entrada, bufferLogs); } catch (_err) { /* ignore */ }
        });
        return entrada;
    }

    function obterLogs() {
        return bufferLogs.slice();
    }

    function limparLogs() {
        bufferLogs.length = 0;
        ouvintes.forEach(fn => {
            try { fn(null, bufferLogs); } catch (_err) { /* ignore */ }
        });
    }

    function aoAtualizarLog(fn) {
        if (typeof fn === "function") ouvintes.add(fn);
        return () => ouvintes.delete(fn);
    }

    // Captura global de erros de execução e Promises não tratadas
    window.addEventListener("error", (ev) => {
        const origem = ev.filename ? `${ev.filename.split("/").pop()}:${ev.lineno || 0}` : "script";
        registrar("erro", ev.message || "Erro de execução", origem);
    });

    window.addEventListener("unhandledrejection", (ev) => {
        const reason = ev.reason;
        const msg = reason?.message || String(reason || "Promise rejeitada sem tratamento");
        registrar("erro", `Promise rejeitada: ${msg}`, reason?.stack || "");
    });

    /* -----------------------------
       Screen Wake Lock API (evita tela apagar no celular)
    ----------------------------- */

    function suportaWakeLock() {
        return Boolean(navigator.wakeLock && typeof navigator.wakeLock.request === "function");
    }

    function estaAtivoWakeLock() {
        return Boolean(wakeLockSentinel && !wakeLockSentinel.released);
    }

    async function ativarWakeLock() {
        if (!suportaWakeLock()) {
            registrar("aviso", "Wake Lock não suportado neste navegador/contexto (exige HTTPS ou localhost em alguns celulares).");
            return { ok: false, motivo: "Seu navegador não permite travar a tela (em celulares, o Wake Lock pode exigir HTTPS ou configuração manual de tempo de tela)." };
        }
        try {
            wakeLockDesejado = true;
            wakeLockSentinel = await navigator.wakeLock.request("screen");
            wakeLockSentinel.addEventListener("release", () => {
                registrar("info", "Trava de tela (Wake Lock) liberada pelo sistema.");
                ouvintes.forEach(fn => { try { fn(null, bufferLogs); } catch (_e) { /* ignore */ } });
            });
            registrar("info", "Trava de tela (Wake Lock) ativada.");
            return { ok: true };
        } catch (err) {
            wakeLockDesejado = false;
            registrar("aviso", `Não foi possível ativar Wake Lock: ${err.message}`);
            return { ok: false, motivo: err.message };
        }
    }

    async function desativarWakeLock() {
        wakeLockDesejado = false;
        if (wakeLockSentinel) {
            try { await wakeLockSentinel.release(); } catch (_err) { /* ignore */ }
            wakeLockSentinel = null;
        }
        registrar("info", "Trava de tela (Wake Lock) desativada.");
        return { ok: true };
    }

    document.addEventListener("visibilitychange", async () => {
        if (document.visibilityState === "visible" && wakeLockDesejado && !estaAtivoWakeLock() && suportaWakeLock()) {
            try {
                wakeLockSentinel = await navigator.wakeLock.request("screen");
                registrar("info", "Wake Lock reativado automaticamente ao retornar à aba.");
            } catch (_err) { /* ignore */ }
        }
    });

    /* -----------------------------
       Estimativa de Armazenamento Local
    ----------------------------- */

    function formatarBytes(bytes) {
        if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    async function estimarArmazenamento(campanha) {
        let tamanhoCampanha = 0;
        try {
            if (campanha) {
                tamanhoCampanha = new Blob([JSON.stringify(campanha)]).size;
            }
        } catch (_err) { /* ignore */ }

        let usoNavegador = null;
        let cotaNavegador = null;
        if (navigator.storage && typeof navigator.storage.estimate === "function") {
            try {
                const est = await navigator.storage.estimate();
                usoNavegador = est.usage ?? null;
                cotaNavegador = est.quota ?? null;
            } catch (_err) { /* ignore */ }
        }

        return {
            tamanhoCampanha,
            tamanhoCampanhaTexto: formatarBytes(tamanhoCampanha),
            usoNavegador,
            usoNavegadorTexto: usoNavegador !== null ? formatarBytes(usoNavegador) : "indisponível",
            cotaNavegador,
            cotaNavegadorTexto: cotaNavegador !== null ? formatarBytes(cotaNavegador) : "indisponível"
        };
    }

    /* -----------------------------
       Relatório e Cópia Segura
    ----------------------------- */

    function gerarRelatorioTexto(extraInfo = {}) {
        const linhas = [
            "=== DIAGNÓSTICO TWD UNIVERSE RPG ===",
            `Data/Hora: ${new Date().toLocaleString("pt-BR")}`,
            `URL: ${window.location.href}`,
            `Navegador: ${navigator.userAgent}`,
            `Papel: ${extraInfo.papel || "—"}`,
            `Modo de Conexão: ${extraInfo.modo || "—"}`,
            `Status da Rede: ${extraInfo.status || "—"}`,
            `Dispositivos Conectados: ${extraInfo.conectados ?? 0}`,
            `Wake Lock: ${estaAtivoWakeLock() ? "Ativo" : "Inativo"}`,
            `Armazenamento: ${extraInfo.armazenamento || "—"}`,
            "",
            `--- Eventos e Erros Recentes (${bufferLogs.length}) ---`
        ];
        if (bufferLogs.length === 0) {
            linhas.push("(Nenhum erro ou evento registrado)");
        } else {
            bufferLogs.slice(-50).forEach(e => {
                linhas.push(`[${e.hora}] [${e.tipo.toUpperCase()}] ${e.mensagem}${e.detalhes ? ` | ${e.detalhes}` : ""}`);
            });
        }
        return linhas.join("\n");
    }

    async function copiarTextoSeguro(texto) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function" && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(texto);
                return true;
            } catch (_err) { /* fallback abaixo */ }
        }
        try {
            const ta = document.createElement("textarea");
            ta.value = texto;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            return Boolean(ok);
        } catch (_err) {
            return false;
        }
    }

    async function copiarRelatorio(extraInfo = {}) {
        const txt = gerarRelatorioTexto(extraInfo);
        const ok = await copiarTextoSeguro(txt);
        return { ok, texto: txt };
    }

    ns.diagnostico = {
        registrar,
        obterLogs,
        limparLogs,
        aoAtualizarLog,
        suportaWakeLock,
        estaAtivoWakeLock,
        ativarWakeLock,
        desativarWakeLock,
        estimarArmazenamento,
        gerarRelatorioTexto,
        copiarRelatorio,
        copiarTextoSeguro
    };

})(window.TWDCampanha);
