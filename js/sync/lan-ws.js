/* =====================================
   CLIENTE WEBSOCKET — MODO 1: SERVIDOR LOCAL LAN (PADRÃO)
   - Conecta em ws://<host>/ws
   - Reconexão automática com backoff exponencial (1s -> 8s)
     e imediata ao religar a tela do celular (visibilitychange / online)
   - Sala de Espera: entrada em 1 clique com aprovação pelo Mestre
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    let ws = null;
    let ativo = false;
    let modoCliente = "gm"; // "gm" | "player"
    let status = "offline"; // "offline" | "conectando" | "conectado" | "reconectando" | "aguardando"
    let tentativaReconnect = 0;
    let timerReconnect = null;
    let fecharIntencional = false;
    let infoServidor = { ips: [], port: 3000, urlJogadores: "", temCampanhaSalva: false };
    let salaEspera = [];
    let jogadores = [];
    let lobbyInfo = { nomeCampanha: "", pjsDisponiveis: [], aguardandoAprovacao: false };
    let aprovadoNaMesa = false;
    let gmUploadToken = "";

    const callbacks = {
        obterCampanha: () => null,
        onStatus: () => {},
        onGmReady: () => {},
        onLobbyInfo: () => {},
        onJoinWaiting: () => {},
        onJoinApproved: () => {},
        onJoinRejected: () => {},
        onKicked: () => {},
        onWaitingRoomUpdate: () => {},
        onFullSync: () => {},
        onPatch: () => {},
        onTimerTick: () => {},
        onTimerFinished: () => {},
        onErro: () => {}
    };

    function configurar(cbs) {
        Object.assign(callbacks, cbs || {});
    }

    function logDiag(tipo, msg, det) {
        ns.diagnostico?.registrar(tipo, `[LAN-WS] ${msg}`, det);
    }

    function montarUrlWs() {
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        return `${proto}//${window.location.host}/ws`;
    }

    async function detectarServidorLan() {
        if (!window.location.protocol.startsWith("http")) return null;
        try {
            const resp = await fetch("/__lan_info", { cache: "no-store" });
            if (!resp.ok) return null;
            const info = await resp.json();
            if (info && info.ativo && info.modo === "lan-ws") {
                infoServidor = info;
                return info;
            }
        } catch (_err) {
            return null;
        }
        return null;
    }

    function atualizarStatus(novoStatus, mensagem = "") {
        status = novoStatus;
        callbacks.onStatus({
            modo: "lan",
            papelCliente: modoCliente,
            status,
            mensagem,
            infoServidor,
            salaEspera,
            jogadores,
            aprovadoNaMesa
        });
    }

    function enviar(obj) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        try {
            ws.send(JSON.stringify(obj));
            return true;
        } catch (err) {
            logDiag("erro", "Falha ao enviar mensagem WebSocket", err.message);
            return false;
        }
    }

    function cancelarReconnect() {
        if (timerReconnect) {
            clearTimeout(timerReconnect);
            timerReconnect = null;
        }
    }

    function agendarReconnect() {
        if (fecharIntencional || !ativo) return;
        cancelarReconnect();
        const atraso = Math.min(8000, 1000 * Math.pow(2, tentativaReconnect));
        tentativaReconnect++;
        atualizarStatus("reconectando", `Reconectando ao servidor LAN em ${Math.round(atraso / 1000)}s...`);
        logDiag("rede", `Tentando reconexão em ${atraso}ms (tentativa ${tentativaReconnect}).`);
        timerReconnect = setTimeout(() => {
            if (!fecharIntencional && ativo) abrirSocket();
        }, atraso);
    }

    function abrirSocket() {
        cancelarReconnect();
        if (ws) {
            try { ws.onclose = null; ws.close(); } catch (_e) { /* ignore */ }
            ws = null;
        }

        const url = montarUrlWs();
        atualizarStatus(tentativaReconnect > 0 ? "reconectando" : "conectando", `Conectando a ${url}...`);

        try {
            ws = new WebSocket(url);
        } catch (err) {
            logDiag("erro", "Erro ao criar WebSocket", err.message);
            agendarReconnect();
            return;
        }

        ws.onopen = () => {
            tentativaReconnect = 0;
            const sessao = ns.permissions.obterSessao();
            if (modoCliente === "gm") {
                atualizarStatus("conectado", "Conectado ao servidor LAN como Mestre.");
                logDiag("rede", "Conectado como Mestre.");
                enviar({
                    tipo: "GM_AUTH",
                    campanha: callbacks.obterCampanha(),
                    preferirDisco: false
                });
            } else {
                atualizarStatus("aguardando", "Conectado! Carregando sala de espera...");
                logDiag("rede", `Conectado como Jogador (${sessao.playerId}).`);
                enviar({
                    tipo: "LOBBY_HELLO",
                    playerId: sessao.playerId
                });
            }
        };

        ws.onmessage = (ev) => {
            let msg;
            try { msg = JSON.parse(String(ev.data || "")); } catch (_e) { return; }
            if (!msg || typeof msg !== "object") return;

            if (msg.tipo === "GM_READY") {
                if (Array.isArray(msg.ips)) infoServidor.ips = msg.ips;
                if (msg.port) infoServidor.port = msg.port;
                if (msg.urlJogadores) infoServidor.urlJogadores = msg.urlJogadores;
                if (msg.gmUploadToken) gmUploadToken = String(msg.gmUploadToken);
                salaEspera = Array.isArray(msg.salaEspera) ? msg.salaEspera : [];
                jogadores = Array.isArray(msg.jogadores) ? msg.jogadores : [];
                atualizarStatus("conectado", "Servidor LAN pronto! Compartilhe o QR Code com os jogadores.");
                callbacks.onGmReady(msg);
                callbacks.onWaitingRoomUpdate({ salaEspera, jogadores });
                return;
            }

            if (msg.tipo === "WAITING_ROOM_UPDATE") {
                salaEspera = Array.isArray(msg.salaEspera) ? msg.salaEspera : [];
                jogadores = Array.isArray(msg.jogadores) ? msg.jogadores : [];
                callbacks.onWaitingRoomUpdate({ salaEspera, jogadores });
                atualizarStatus(status);
                return;
            }

            if (msg.tipo === "LOBBY_INFO") {
                lobbyInfo = msg;
                atualizarStatus("aguardando", "Informe seu nome e peça entrada na mesa.");
                callbacks.onLobbyInfo(msg);
                return;
            }

            if (msg.tipo === "JOIN_WAITING") {
                atualizarStatus("aguardando", "Pedido enviado! Aguardando aprovação do Mestre...");
                callbacks.onJoinWaiting(msg);
                return;
            }

            if (msg.tipo === "JOIN_APPROVED") {
                aprovadoNaMesa = true;
                atualizarStatus("conectado", "Entrada aprovada pelo Mestre!");
                logDiag("rede", `Entrada aprovada (PJ: ${msg.pjVinculadoId || "visualizador"}).`);
                callbacks.onJoinApproved(msg);
                return;
            }

            if (msg.tipo === "JOIN_REJECTED") {
                aprovadoNaMesa = false;
                atualizarStatus("aguardando", msg.motivo || "Entrada recusada.");
                callbacks.onJoinRejected(msg);
                return;
            }

            if (msg.tipo === "KICKED") {
                aprovadoNaMesa = false;
                fecharIntencional = true;
                desconectar();
                callbacks.onKicked(msg);
                return;
            }

            if (msg.tipo === "FULL_SYNC") {
                callbacks.onFullSync(msg);
                return;
            }

            if (msg.tipo === "PATCH") {
                callbacks.onPatch(msg);
                return;
            }

            if (msg.tipo === "TIMER_TICK") {
                callbacks.onTimerTick(msg);
                return;
            }

            if (msg.tipo === "TIMER_FINISHED") {
                callbacks.onTimerFinished(msg);
                return;
            }

            if (msg.tipo === "ERROR") {
                logDiag("aviso", msg.mensagem || "Erro do servidor LAN");
                callbacks.onErro(msg.mensagem || "Ação não permitida pelo servidor.");
                return;
            }

            if (msg.tipo === "NOTICE") {
                logDiag("info", msg.mensagem || "Aviso do servidor LAN");
                callbacks.onNotice?.(msg);
            }
        };

        ws.onerror = () => {
            logDiag("aviso", "Oscilação ou erro no WebSocket LAN.");
        };

        ws.onclose = () => {
            ws = null;
            if (!fecharIntencional && ativo) {
                agendarReconnect();
            } else {
                atualizarStatus("offline", "Desconectado do servidor LAN.");
            }
        };
    }

    async function conectar(papel = "gm") {
        fecharIntencional = false;
        modoCliente = papel === "player" ? "player" : "gm";
        aprovadoNaMesa = false;
        ativo = true;
        tentativaReconnect = 0;

        const info = await detectarServidorLan();
        if (!info) {
            ativo = false;
            atualizarStatus("offline", "Servidor LAN não detectado neste endereço. Inicie iniciar-mesa-lan.bat (porta 3000) ou node server/server.js.");
            return false;
        }
        abrirSocket();
        return true;
    }

    function desconectar() {
        fecharIntencional = true;
        ativo = false;
        aprovadoNaMesa = false;
        cancelarReconnect();
        if (ws) {
            try { ws.onclose = null; ws.close(); } catch (_e) { /* ignore */ }
            ws = null;
        }
        salaEspera = [];
        jogadores = [];
        atualizarStatus("offline", "Desconectado do servidor LAN.");
    }

    function pedirEntrada({ nome, pjSolicitadoId }) {
        const sessao = ns.permissions.obterSessao();
        return enviar({
            tipo: "JOIN_REQUEST",
            playerId: sessao.playerId,
            nome: nome || "Jogador",
            pjSolicitadoId: pjSolicitadoId || ""
        });
    }

    function aprovarJogador(playerId, pjVinculadoId, campanha = null) {
        const payload = { tipo: "GM_APPROVE", playerId, pjVinculadoId: pjVinculadoId || "" };
        if (campanha && typeof campanha === "object") payload.campanha = campanha;
        return enviar(payload);
    }

    function recusarJogador(playerId) {
        return enviar({ tipo: "GM_REJECT", playerId });
    }

    function definirPjJogador(playerId, pjVinculadoId, campanha = null) {
        const payload = { tipo: "GM_SET_PJ", playerId, pjVinculadoId: pjVinculadoId || "" };
        if (campanha && typeof campanha === "object") payload.campanha = campanha;
        return enviar(payload);
    }

    function removerJogador(playerId) {
        return enviar({ tipo: "GM_KICK", playerId });
    }

    function emitirPatch(patch) {
        return enviar(patch);
    }

    function enviarEventoCliente(acao, dados) {
        return enviar({ tipo: "CLIENT_EVENT", acao, dados: dados || {} });
    }

    function enviarComandoTimer(tipo, dados = {}) {
        return enviar({ tipo, ...dados });
    }

    function transmitirFullSync(campanha) {
        return enviar({ tipo: "GM_FULL_SYNC", campanha });
    }

    function solicitarResync() {
        if (!ws || ws.readyState !== WebSocket.OPEN) {
            if (ativo && !fecharIntencional) {
                tentativaReconnect = 0;
                abrirSocket();
                return true;
            }
            return false;
        }
        return enviar({ tipo: "REQUEST_SYNC" });
    }

    // Reconexão imediata quando a tela do celular acorda ou a rede volta
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && ativo && !fecharIntencional) {
            if (!ws || ws.readyState !== WebSocket.OPEN) {
                tentativaReconnect = 0;
                logDiag("rede", "Aba voltou a ficar visível — reconectando WebSocket LAN...");
                abrirSocket();
            } else if (modoCliente === "player" && aprovadoNaMesa) {
                solicitarResync();
            }
        }
    });

    window.addEventListener("online", () => {
        if (ativo && !fecharIntencional && (!ws || ws.readyState !== WebSocket.OPEN)) {
            tentativaReconnect = 0;
            abrirSocket();
        }
    });

    ns.lanWs = {
        configurar,
        detectarServidorLan,
        conectar,
        desconectar,
        pedirEntrada,
        aprovarJogador,
        recusarJogador,
        definirPjJogador,
        removerJogador,
        emitirPatch,
        enviarEventoCliente,
        enviarComandoTimer,
        transmitirFullSync,
        solicitarResync,
        obterUploadToken: () => gmUploadToken,
        obterEstado: () => ({
            ativo,
            modoCliente,
            status,
            aprovadoNaMesa,
            infoServidor,
            salaEspera,
            jogadores,
            lobbyInfo
        })
    };

})(window.TWDCampanha);
