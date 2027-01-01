/* =====================================
   GERENCIADOR UNIFICADO DE SINCRONIZAÇÃO (SYNC MANAGER)
   Coordena os 4 modos de conexão:
   1. "lan" (Padrão) — Servidor Local LAN (HTTP + WebSocket + Sala de Espera)
   2. "webrtc-curto" — WebRTC com Código Curto / QR Único (sinalização leve)
   3. "webrtc-offline" — WebRTC 100% Offline (Offer -> Answer manual)
   4. "solo" — Solo / Offline (IndexedDB + arquivos .json)
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    let modoAtivo = "solo"; // "lan" | "webrtc-curto" | "webrtc-offline" | "solo"
    let statusGeral = "offline"; // "offline" | "conectando" | "aguardando" | "conectado" | "reconectando" | "erro"
    let mensagemStatus = "Modo Solo / Offline.";
    let salaEsperaAtual = [];
    let jogadoresAtual = [];

    const callbacks = {
        obterCampanhaMestre: () => null,
        aplicarFullSyncRecebido: () => {},
        aplicarPatchRecebido: () => {},
        onEstadoMudou: () => {},
        onLobbyInfo: () => {},
        onJoinWaiting: () => {},
        onJoinApproved: () => {},
        onErro: () => {},
        onTimerTick: () => {},
        onTimerFinished: () => {}
    };

    function configurar(cbs) {
        Object.assign(callbacks, cbs || {});

        // Wire Modo 1 (LAN WebSocket)
        ns.lanWs.configurar({
            obterCampanha: () => callbacks.obterCampanhaMestre(),
            onStatus: (info) => {
                if (modoAtivo !== "lan") return;
                statusGeral = info.status;
                mensagemStatus = info.mensagem || "";
                salaEsperaAtual = info.salaEspera || [];
                jogadoresAtual = info.jogadores || [];
                notificar();
            },
            onGmReady: (msg) => {
                if (msg.campanha && msg.usouDisco) {
                    callbacks.aplicarFullSyncRecebido(msg.campanha, { origem: "lan-disco" });
                }
            },
            onWaitingRoomUpdate: ({ salaEspera, jogadores }) => {
                if (modoAtivo !== "lan") return;
                salaEsperaAtual = salaEspera || [];
                jogadoresAtual = jogadores || [];
                notificar();
            },
            onLobbyInfo: (msg) => callbacks.onLobbyInfo(msg),
            onJoinWaiting: (msg) => callbacks.onJoinWaiting(msg),
            onJoinApproved: (msg) => {
                ns.permissions.definirBloqueioRede(true, "jogador");
                ns.permissions.definirPjVinculado(msg.pjVinculadoId || "");
                if (msg.campanha) callbacks.aplicarFullSyncRecebido(msg.campanha, { origem: "lan-aprovado" });
                callbacks.onJoinApproved(msg);
                notificar();
            },
            onJoinRejected: (msg) => callbacks.onErro(msg.motivo || "Entrada recusada pelo Mestre."),
            onKicked: (msg) => {
                ns.permissions.definirBloqueioRede(false);
                callbacks.onErro(msg.motivo || "Você foi desconectado da mesa.");
                definirModo("solo");
            },
            onFullSync: (msg) => {
                if (msg.pjVinculadoId !== undefined && ns.permissions.ehJogador()) {
                    ns.permissions.definirPjVinculado(msg.pjVinculadoId || "");
                }
                if (msg.campanha) callbacks.aplicarFullSyncRecebido(msg.campanha, { origem: "lan-sync" });
            },
            onPatch: (patch) => callbacks.aplicarPatchRecebido(patch),
            onTimerTick: (msg) => callbacks.onTimerTick?.(msg),
            onTimerFinished: (msg) => callbacks.onTimerFinished?.(msg),
            onNotice: (msg) => callbacks.onNotice?.(msg),
            onErro: (m) => callbacks.onErro(m)
        });

        // Wire Modo 2 (WebRTC Código Curto)
        ns.webrtcCurto.configurar({
            obterCampanha: () => callbacks.obterCampanhaMestre(),
            onStatus: (info) => {
                if (modoAtivo !== "webrtc-curto") return;
                statusGeral = info.status;
                mensagemStatus = info.mensagem || "";
                salaEsperaAtual = info.salaEspera || [];
                jogadoresAtual = info.jogadores || [];
                notificar();
            },
            onWaitingRoomUpdate: ({ salaEspera, jogadores }) => {
                if (modoAtivo !== "webrtc-curto") return;
                salaEsperaAtual = salaEspera || [];
                jogadoresAtual = jogadores || [];
                notificar();
            },
            onJoinWaiting: (msg) => callbacks.onJoinWaiting(msg),
            onJoinApproved: (msg) => {
                ns.permissions.definirBloqueioRede(true, "jogador");
                ns.permissions.definirPjVinculado(msg.pjVinculadoId || "");
                if (msg.campanha) callbacks.aplicarFullSyncRecebido(msg.campanha, { origem: "rtc-curto-aprovado" });
                callbacks.onJoinApproved(msg);
                notificar();
            },
            onFullSync: (msg) => {
                if (msg.pjVinculadoId !== undefined && ns.permissions.ehJogador()) {
                    ns.permissions.definirPjVinculado(msg.pjVinculadoId || "");
                }
                if (msg.campanha) callbacks.aplicarFullSyncRecebido(msg.campanha, { origem: "rtc-curto-sync" });
            },
            onPatch: (patch) => callbacks.aplicarPatchRecebido(patch),
            onNotice: (msg) => callbacks.onNotice?.(msg),
            onErro: (m) => callbacks.onErro(m)
        });
    }

    function obterResumo() {
        const rtcManual = ns.webrtc.obterInfoRede();
        let conectados = 0;
        if (modoAtivo === "lan") {
            conectados = jogadoresAtual.filter(j => j.conectado).length;
        } else if (modoAtivo === "webrtc-curto") {
            conectados = jogadoresAtual.filter(j => j.conectado).length;
        } else if (modoAtivo === "webrtc-offline") {
            conectados = rtcManual.conectados;
        }

        const nomesModos = {
            "lan": "Servidor Local LAN (WebSocket)",
            "webrtc-curto": "WebRTC (Código Curto)",
            "webrtc-offline": "WebRTC 100% Offline (Manual)",
            "solo": "Solo / Offline"
        };

        return {
            modoAtivo,
            nomeModo: nomesModos[modoAtivo] || modoAtivo,
            status: statusGeral,
            mensagem: mensagemStatus,
            conectados,
            salaEspera: salaEsperaAtual,
            jogadores: jogadoresAtual,
            lanInfo: ns.lanWs.obterEstado().infoServidor,
            codigoSala: ns.webrtcCurto.obterEstado().codigoSala,
            rtcManual
        };
    }

    function notificar() {
        callbacks.onEstadoMudou(obterResumo());
    }

    function desconectarAtivos({ manterModo = false } = {}) {
        ns.lanWs.desconectar();
        ns.webrtcCurto.desconectar();
        ns.webrtc.desconectarTudo();
        salaEsperaAtual = [];
        jogadoresAtual = [];
        ns.permissions.definirBloqueioRede(false);
        if (!manterModo) {
            modoAtivo = "solo";
            statusGeral = "offline";
            mensagemStatus = "Modo Solo / Offline ativo.";
        }
        notificar();
    }

    function definirModo(novoModo) {
        if (novoModo === modoAtivo) {
            notificar();
            return;
        }
        desconectarAtivos({ manterModo: true });
        modoAtivo = ["lan", "webrtc-curto", "webrtc-offline", "solo"].includes(novoModo) ? novoModo : "solo";
        if (modoAtivo === "solo") {
            statusGeral = "offline";
            mensagemStatus = "Modo Solo / Offline — salvando apenas neste navegador (IndexedDB).";
        } else if (modoAtivo === "webrtc-offline") {
            statusGeral = "offline";
            mensagemStatus = "Pronto para pareamento manual Oferta → Resposta (100% Offline).";
        } else if (modoAtivo === "webrtc-curto") {
            statusGeral = "offline";
            mensagemStatus = "Crie uma sala com Código Curto ou digite o código do Mestre.";
        } else if (modoAtivo === "lan") {
            statusGeral = "offline";
            mensagemStatus = "Verificando Servidor Local LAN...";
        }
        notificar();
    }

    function emitirPatch(entidade, id, caminho, valor) {
        if (modoAtivo === "solo") return;
        const patch = {
            tipo: "PATCH",
            patchId: "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
            entidade,
            id: id || "",
            caminho: caminho || "*",
            valor,
            timestamp: Date.now(),
            remetente: ns.permissions.obterSessao().playerId
        };

        if (modoAtivo === "lan") {
            ns.lanWs.emitirPatch(patch);
        } else if (modoAtivo === "webrtc-curto") {
            ns.webrtcCurto.emitirPatch(patch);
        } else if (modoAtivo === "webrtc-offline") {
            ns.webrtc.emitirPatch(entidade, id, caminho, valor);
        }
    }

    function transmitirFullSync(campanha) {
        if (!campanha) return;
        if (modoAtivo === "lan") {
            ns.lanWs.transmitirFullSync(campanha);
        } else if (modoAtivo === "webrtc-curto") {
            ns.webrtcCurto.transmitirFullSync(campanha);
        } else if (modoAtivo === "webrtc-offline") {
            ns.webrtc.transmitirFullSync();
        }
    }

    function aprovarJogador(playerId, pjVinculadoId) {
        const camp = callbacks.obterCampanhaMestre();
        if (modoAtivo === "lan") return ns.lanWs.aprovarJogador(playerId, pjVinculadoId, camp);
        if (modoAtivo === "webrtc-curto") return ns.webrtcCurto.aprovarJogador(playerId, pjVinculadoId);
        return false;
    }

    function recusarJogador(playerId) {
        if (modoAtivo === "lan") return ns.lanWs.recusarJogador(playerId);
        if (modoAtivo === "webrtc-curto") return ns.webrtcCurto.recusarJogador(playerId);
        return false;
    }

    function removerJogador(playerId) {
        if (modoAtivo === "lan") return ns.lanWs.removerJogador(playerId);
        if (modoAtivo === "webrtc-curto") return ns.webrtcCurto.removerJogador(playerId);
        if (modoAtivo === "webrtc-offline") { ns.webrtc.hostRemoverPeer(playerId); return true; }
        return false;
    }

    function vincularPjJogador(playerId, pjVinculadoId) {
        const camp = callbacks.obterCampanhaMestre();
        if (modoAtivo === "lan") return ns.lanWs.definirPjJogador(playerId, pjVinculadoId, camp);
        if (modoAtivo === "webrtc-curto") return ns.webrtcCurto.definirPjJogador(playerId, pjVinculadoId);
        return false;
    }

    function forcarRessincronizacao() {
        if (modoAtivo === "lan") {
            if (ns.permissions.ehMestre()) {
                transmitirFullSync(callbacks.obterCampanhaMestre());
                return true;
            }
            return ns.lanWs.solicitarResync();
        }
        if (modoAtivo === "webrtc-curto") {
            if (ns.permissions.ehMestre()) {
                transmitirFullSync(callbacks.obterCampanhaMestre());
                return true;
            }
            return ns.webrtcCurto.solicitarResync();
        }
        if (modoAtivo === "webrtc-offline") {
            if (ns.permissions.ehMestre()) {
                ns.webrtc.transmitirFullSync();
                return true;
            }
            return ns.webrtc.solicitarResync();
        }
        return false;
    }

    async function autoInicializar() {
        const params = new URLSearchParams(window.location.search || "");
        const salaParam = params.get("sala");
        const entrarLan = params.get("entrar") === "lan";

        if (salaParam) {
            definirModo("webrtc-curto");
            ns.permissions.definirBloqueioRede(true, "jogador");
            return { tipoEntrada: "sala-curta", codigo: salaParam };
        }

        const lanInfo = await ns.lanWs.detectarServidorLan();
        if (lanInfo) {
            definirModo("lan");
            const ehRemoto = Boolean(
                window.location.hostname &&
                window.location.hostname !== "localhost" &&
                window.location.hostname !== "127.0.0.1" &&
                window.location.hostname !== "::1"
            );
            const comoJogador = entrarLan || ehRemoto;
            if (comoJogador) {
                ns.permissions.definirBloqueioRede(true, "jogador");
                await ns.lanWs.conectar("player");
                return { tipoEntrada: "lan-jogador" };
            }
            ns.permissions.definirBloqueioRede(true, "mestre");
            await ns.lanWs.conectar("gm");
            return { tipoEntrada: "lan-mestre" };
        }

        definirModo("solo");
        return { tipoEntrada: "solo" };
    }

    function enviarEventoCliente(acao, dados) {
        if (modoAtivo === "lan") {
            return ns.lanWs.enviarEventoCliente(acao, dados);
        }
        if (modoAtivo === "webrtc-curto") {
            return ns.webrtcCurto.enviarEventoCliente(acao, dados);
        }
        if (modoAtivo === "webrtc-offline") {
            return ns.webrtc.enviarEventoCliente(acao, dados);
        }
        return false;
    }

    function enviarComandoTimer(tipo, dados = {}) {
        if (modoAtivo === "lan") {
            return ns.lanWs.enviarComandoTimer(tipo, dados);
        }
        return false;
    }

    ns.syncManager = {
        configurar,
        obterResumo,
        definirModo,
        desconectarAtivos,
        emitirPatch,
        enviarEventoCliente,
        enviarComandoTimer,
        transmitirFullSync,
        aprovarJogador,
        recusarJogador,
        removerJogador,
        vincularPjJogador,
        forcarRessincronizacao,
        autoInicializar
    };

})(window.TWDCampanha);
