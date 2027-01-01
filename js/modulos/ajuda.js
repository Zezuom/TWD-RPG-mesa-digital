/* =====================================
   MÓDULO DA ABA AJUDA — DOCUMENTAÇÃO, TROUBLESHOOTING
   WAKE LOCK E PAINEL DE DIAGNÓSTICO EM TEMPO REAL
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    let timerAtualizacao = null;

    function atualizarBotaoWakeLock() {
        const btn = document.getElementById("btn-wake-lock");
        const st = document.getElementById("status-wake-lock");
        if (!btn) return;
        const ativo = ns.diagnostico.estaAtivoWakeLock();
        btn.textContent = ativo ? "Desativar Manter Tela Ligada" : "Manter Tela Ligada";
        btn.classList.toggle("btn-refugio", ativo);
        if (st) {
            st.textContent = ativo
                ? "Ativo — a tela do celular não vai apagar automaticamente."
                : "Inativo — clique acima para evitar que o celular apague a tela durante a sessão.";
        }
    }

    async function atualizarDiagnostico() {
        const sessao = ns.permissions.obterSessao();
        const rede = ns.syncManager.obterResumo();
        const camp = ns.app.obterCampanha();

        const elPapel = document.getElementById("diag-papel");
        const elModo = document.getElementById("diag-modo");
        const elStatus = document.getElementById("diag-status");
        const elDisp = document.getElementById("diag-dispositivos");
        const elArm = document.getElementById("diag-armazenamento");
        const elListaLogs = document.getElementById("diag-lista-logs");
        const boxDisp = document.getElementById("diag-box-dispositivos");

        if (elPapel) elPapel.textContent = sessao.role === "mestre" ? "Mestre (Admin)" : `Jogador${sessao.nomeJogador ? ` (${sessao.nomeJogador})` : ""}`;
        if (elModo) elModo.textContent = rede.nomeModo;

        const mapaStatus = {
            conectado: "Conectado",
            reconectando: "Reconectando...",
            conectando: "Conectando...",
            aguardando: "Aguardando aprovação",
            offline: "Offline",
            erro: "Erro"
        };
        if (elStatus) {
            elStatus.textContent = mapaStatus[rede.status] || rede.status;
            elStatus.className = `diag-status-badge status-${rede.status}`;
        }

        if (boxDisp) boxDisp.hidden = sessao.role !== "mestre";
        if (elDisp && sessao.role === "mestre") {
            if (rede.modoAtivo === "webrtc-offline") {
                const peers = rede.rtcManual?.peers || [];
                elDisp.textContent = peers.length === 0
                    ? "Nenhum dispositivo conectado"
                    : peers.map(p => `${p.nome} (${p.estado})`).join(", ");
            } else {
                const jogs = rede.jogadores || [];
                elDisp.textContent = jogs.length === 0
                    ? "Nenhum dispositivo conectado"
                    : jogs.map(j => `${j.nome} (${j.conectado ? "online" : "offline"})`).join(", ");
            }
        }

        if (elArm) {
            const est = await ns.diagnostico.estimarArmazenamento(camp);
            elArm.textContent = est.usoNavegador !== null
                ? `${est.tamanhoCampanhaTexto} (campanha) • ${est.usoNavegadorTexto} / ${est.cotaNavegadorTexto} (navegador)`
                : `${est.tamanhoCampanhaTexto} (campanha em memória/JSON)`;
        }

        if (elListaLogs) {
            const logs = ns.diagnostico.obterLogs().slice(-15).reverse();
            if (logs.length === 0) {
                elListaLogs.innerHTML = '<div class="texto-suave">Nenhum erro ou evento registrado até o momento.</div>';
            } else {
                elListaLogs.innerHTML = "";
                logs.forEach(item => {
                    const div = document.createElement("div");
                    div.className = `diag-log-item log-${item.tipo}`;
                    div.textContent = `[${item.hora}] [${item.tipo.toUpperCase()}] ${item.mensagem}`;
                    elListaLogs.appendChild(div);
                });
            }
        }

        atualizarBotaoWakeLock();
    }

    function inicializar() {
        document.getElementById("btn-wake-lock")?.addEventListener("click", async () => {
            if (ns.diagnostico.estaAtivoWakeLock()) {
                await ns.diagnostico.desativarWakeLock();
            } else {
                const res = await ns.diagnostico.ativarWakeLock();
                if (!res.ok) {
                    const st = document.getElementById("status-wake-lock");
                    if (st) st.textContent = `${res.motivo}`;
                }
            }
            atualizarBotaoWakeLock();
        });

        document.getElementById("btn-forcar-resync")?.addEventListener("click", () => {
            const ok = ns.syncManager.forcarRessincronizacao();
            ns.diagnostico.registrar("rede", ok ? "Ressincronização manual solicitada." : "Ressincronização não necessária no modo Solo.");
            ns.app.definirStatus(ok ? "Ressincronização solicitada!" : "Sem conexão de rede ativa (Modo Solo).");
            atualizarDiagnostico();
        });

        document.getElementById("btn-ajuda-exportar-json")?.addEventListener("click", () => {
            const camp = ns.app.obterCampanhaCompletoParaExportar ? ns.app.obterCampanhaCompletoParaExportar() : ns.app.obterCampanha();
            if (camp) {
                ns.db.exportarCampanhaJSON(camp);
                ns.app.definirStatus("Backup .json exportado!");
            }
        });

        document.getElementById("btn-copiar-log-erros")?.addEventListener("click", async () => {
            const sessao = ns.permissions.obterSessao();
            const rede = ns.syncManager.obterResumo();
            const est = await ns.diagnostico.estimarArmazenamento(ns.app.obterCampanha());
            const res = await ns.diagnostico.copiarRelatorio({
                papel: sessao.role,
                modo: rede.nomeModo,
                status: rede.status,
                conectados: rede.conectados,
                armazenamento: `${est.tamanhoCampanhaTexto} / ${est.usoNavegadorTexto}`
            });
            const fb = document.getElementById("feedback-copiar-log");
            if (fb) {
                fb.textContent = res.ok ? "Log copiado para a área de transferência!" : "Cópia bloqueada — log registrado no console.";
                setTimeout(() => { fb.textContent = ""; }, 4000);
            }
            if (!res.ok) console.info(res.texto);
        });

        ns.diagnostico.aoAtualizarLog(() => {
            if (document.getElementById("vista-ajuda")?.classList.contains("ativa")) {
                atualizarDiagnostico();
            }
        });

        if (timerAtualizacao) clearInterval(timerAtualizacao);
        timerAtualizacao = setInterval(() => {
            if (document.getElementById("vista-ajuda")?.classList.contains("ativa")) {
                atualizarDiagnostico();
            }
        }, 5000);
    }

    ns.ajuda = {
        inicializar,
        atualizarDiagnostico
    };

})(window.TWDCampanha);
