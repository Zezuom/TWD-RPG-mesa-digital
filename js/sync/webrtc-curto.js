/* =====================================
   MODO 2: WEBRTC (CÓDIGO CURTO / QR ÚNICO)
   Usa sinalização leve via broker público PeerJS (wss://0.peerjs.com)
   em Vanilla JS puro (zero CDN/scripts externos) para parear com código
   como "TWD-4829", trafegando dados da campanha diretamente via RTCDataChannel.
   Se estiver sem internet, orienta usar Modo 1 (LAN) ou Modo 3 (WebRTC Offline).
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const PEERJS_HOST = "0.peerjs.com";
    const STUN_SERVERS = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" }
    ];
    const CHUNK_MAX = 14000;

    let sigWs = null;
    let papel = "offline"; // "offline" | "host" | "player"
    let codigoSala = "";
    let meuPeerId = "";
    let status = "offline";
    let timerTimeoutSig = null;

    // Host: Map<remotePeerId, { pc, dc, nome, pjVinculadoId, aprovado, pendente, solicitadoId }>
    const peersHost = new Map();
    // Player
    let hostPeerId = "";
    let pcPlayer = null;
    let dcPlayer = null;
    let aprovadoPlayer = false;
    const buffersChunks = new Map();

    const callbacks = {
        obterCampanha: () => null,
        onStatus: () => {},
        onWaitingRoomUpdate: () => {},
        onJoinWaiting: () => {},
        onJoinApproved: () => {},
        onFullSync: () => {},
        onPatch: () => {},
        onErro: () => {}
    };

    function configurar(cbs) {
        Object.assign(callbacks, cbs || {});
    }

    function logDiag(tipo, msg, det) {
        ns.diagnostico?.registrar(tipo, `[RTC-CURTO] ${msg}`, det);
    }

    function gerarCodigoCurto() {
        const num = 1000 + Math.floor(Math.random() * 9000);
        return `TWD-${num}`;
    }

    function normalizarCodigo(raw) {
        const limpo = String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
        if (!limpo) return "";
        if (limpo.startsWith("TWD-")) return limpo;
        if (/^\d{4}$/.test(limpo)) return `TWD-${limpo}`;
        return limpo;
    }

    function idBrokerDaSala(cod) {
        return `twd-rpg-mesa-${cod.replace(/[^A-Z0-9]/g, "").toLowerCase()}`;
    }

    function atualizarStatus(novo, msg = "") {
        status = novo;
        callbacks.onStatus({
            modo: "webrtc-curto",
            papelCliente: papel === "host" ? "gm" : "player",
            status,
            mensagem: msg,
            codigoSala,
            urlConvite: codigoSala ? `${window.location.origin}${window.location.pathname}?sala=${codigoSala}` : "",
            salaEspera: listarEspera(),
            jogadores: listarAprovados()
        });
    }

    function listarEspera() {
        const arr = [];
        peersHost.forEach((p, id) => {
            if (p.pendente) {
                arr.push({ playerId: id, nome: p.nome, pjSolicitadoId: p.pjSolicitadoId || "" });
            }
        });
        return arr;
    }

    function listarAprovados() {
        const arr = [];
        peersHost.forEach((p, id) => {
            if (p.aprovado) {
                arr.push({ playerId: id, nome: p.nome, pjVinculadoId: p.pjVinculadoId || "", conectado: p.dc?.readyState === "open" });
            }
        });
        return arr;
    }

    function enviarJsonDc(dc, obj) {
        if (!dc || dc.readyState !== "open") return false;
        const json = JSON.stringify(obj);
        if (json.length <= CHUNK_MAX) {
            dc.send(json);
            return true;
        }
        const msgId = "rc-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5);
        const total = Math.ceil(json.length / CHUNK_MAX);
        for (let i = 0; i < total; i++) {
            dc.send(JSON.stringify({ tipo: "CHUNK", msgId, idx: i, total, data: json.slice(i * CHUNK_MAX, (i + 1) * CHUNK_MAX) }));
        }
        return true;
    }

    function enviarSinal(obj) {
        if (!sigWs || sigWs.readyState !== WebSocket.OPEN) return false;
        sigWs.send(JSON.stringify(obj));
        return true;
    }

    function processarMensagemDc(raw, remoteId, dc) {
        let msg;
        try { msg = JSON.parse(raw); } catch (_e) { return; }
        if (msg.tipo === "CHUNK") {
            let buf = buffersChunks.get(msg.msgId);
            if (!buf) {
                buf = { total: msg.total, rec: 0, partes: new Array(msg.total) };
                buffersChunks.set(msg.msgId, buf);
            }
            if (buf.partes[msg.idx] === undefined) {
                buf.partes[msg.idx] = msg.data;
                buf.rec++;
            }
            if (buf.rec === buf.total) {
                const completo = buf.partes.join("");
                buffersChunks.delete(msg.msgId);
                processarMensagemDc(completo, remoteId, dc);
            }
            return;
        }

        if (papel === "host") {
            const p = peersHost.get(remoteId);
            if (!p) return;

            if (msg.tipo === "JOIN_REQUEST") {
                p.nome = String(msg.nome || "Jogador").slice(0, 40);
                let pjSol = String(msg.pjSolicitadoId || "");
                const camp = callbacks.obterCampanha();
                if (pjSol && camp) {
                    const pjObj = (camp.personagens || []).find(x => x && x.id === pjSol);
                    if (!pjObj || !ns.permissions.personagemElegivelParaJogador(pjObj, camp)) pjSol = "";
                }
                p.pjSolicitadoId = pjSol;
                p.pendente = true;
                p.aprovado = false;
                enviarJsonDc(dc, { tipo: "JOIN_WAITING", nome: p.nome });
                callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
                atualizarStatus("conectado", `${p.nome} pediu entrada na sala ${codigoSala}.`);
                return;
            }

            if (msg.tipo === "CLIENT_EVENT" && p.aprovado) {
                const camp = callbacks.obterCampanha();
                if (!camp || !ns.permissions.processarEventoClienteNoHost) return;
                const sess = { playerId: remoteId, nome: p.nome, pjVinculadoId: p.pjVinculadoId };
                const resEv = ns.permissions.processarEventoClienteNoHost(camp, msg.acao || "", msg.dados || {}, sess);
                if (resEv.notice) enviarJsonDc(dc, { tipo: "NOTICE", mensagem: resEv.notice });
                if (resEv.sincronizar) {
                    camp.atualizadoEm = new Date().toISOString();
                    ns.app.agendarSalvamento();
                    transmitirFullSync(camp);
                    ns.app.renderizarTudo();
                }
                return;
            }

            if (msg.tipo === "REQUEST_SYNC" && p.aprovado) {
                const camp = callbacks.obterCampanha();
                if (camp) {
                    enviarJsonDc(dc, {
                        tipo: "FULL_SYNC",
                        pjVinculadoId: p.pjVinculadoId || "",
                        campanha: ns.permissions.sanitizarEstadoParaJogador(camp, p.pjVinculadoId, remoteId),
                        timestamp: Date.now()
                    });
                }
                return;
            }

            if (msg.tipo === "PATCH" && p.aprovado) {
                const camp = callbacks.obterCampanha();
                if (!camp) return;
                const sess = { playerId: remoteId, nome: p.nome, pjVinculadoId: p.pjVinculadoId };
                const check = ns.permissions.validarEscritaJogador(msg, camp, sess);
                if (!check.permitido) {
                    enviarJsonDc(dc, { tipo: "ERROR", mensagem: check.motivo });
                    return;
                }
                if (msg.entidade === "personagem" && ns.permissions.avaliarGovernancaPatchPj) {
                    const pjAnt = (camp.personagens || []).find(x => x && x.id === msg.id);
                    if (pjAnt) {
                        const govRes = ns.permissions.avaliarGovernancaPatchPj(pjAnt, msg, camp.governanca, sess);
                        if (govRes.interceptado) {
                            const iPj = camp.personagens.findIndex(x => x && x.id === pjAnt.id);
                            camp.personagens[iPj] = govRes.pjPermitidoImediato;
                            if (!Array.isArray(camp.filaAprovacoes)) camp.filaAprovacoes = [];
                            camp.filaAprovacoes.push(...govRes.solicitacoes);
                            enviarJsonDc(dc, { tipo: "NOTICE", mensagem: `${govRes.solicitacoes.length} alteração(ões) enviada(s) para aprovação do Mestre.` });
                            camp.atualizadoEm = new Date().toISOString();
                            ns.app.agendarSalvamento();
                            transmitirFullSync(camp);
                            ns.app.renderizarTudo();
                            return;
                        }
                    }
                }
                if (ns.permissions.mesclarPatchSeguroDoJogador(camp, msg, sess)) {
                    callbacks.onPatch(msg);
                    peersHost.forEach((outro, oid) => {
                        if (oid !== remoteId && outro.aprovado && outro.dc?.readyState === "open") {
                            const limpo = ns.permissions.sanitizarPatchParaJogador(msg, camp, outro.pjVinculadoId, oid);
                            if (limpo) enviarJsonDc(outro.dc, limpo);
                        }
                    });
                }
            }
            return;
        }

        // Player
        if (msg.tipo === "JOIN_WAITING") {
            atualizarStatus("aguardando", "Aguardando aprovação do Mestre...");
            callbacks.onJoinWaiting(msg);
        } else if (msg.tipo === "JOIN_APPROVED") {
            aprovadoPlayer = true;
            atualizarStatus("conectado", `Conectado à sala ${codigoSala}!`);
            callbacks.onJoinApproved(msg);
        } else if (msg.tipo === "JOIN_REJECTED" || msg.tipo === "KICKED") {
            aprovadoPlayer = false;
            desconectar();
            callbacks.onErro(msg.motivo || "Desconectado da sala.");
        } else if (msg.tipo === "FULL_SYNC") {
            callbacks.onFullSync(msg);
        } else if (msg.tipo === "PATCH") {
            callbacks.onPatch(msg);
        } else if (msg.tipo === "NOTICE") {
            callbacks.onNotice?.(msg);
        } else if (msg.tipo === "ERROR") {
            callbacks.onErro(msg.mensagem || "Ação não permitida.");
        }
    }

    function conectarBroker(idPeer) {
        return new Promise((resolve, reject) => {
            clearTimeout(timerTimeoutSig);
            const token = Math.random().toString(36).slice(2, 12);
            const url = `wss://${PEERJS_HOST}/peerjs?key=peerjs&id=${encodeURIComponent(idPeer)}&token=${token}&version=1.5.4`;

            try {
                sigWs = new WebSocket(url);
            } catch (err) {
                reject(new Error("Sem acesso à sinalização WebRTC pública. Use o Modo 1 (Servidor LAN) ou Modo 3 (WebRTC 100% Offline)."));
                return;
            }

            let aberto = false;
            timerTimeoutSig = setTimeout(() => {
                if (!aberto) {
                    try { sigWs?.close(); } catch (_e) { /* ignore */ }
                    reject(new Error("Não foi possível contatar o servidor de sinalização (sem internet ou bloqueado). Use o Modo 1 (Servidor LAN) ou Modo 3 (WebRTC 100% Offline)."));
                }
            }, 6000);

            sigWs.onmessage = (ev) => {
                let msg;
                try { msg = JSON.parse(String(ev.data || "")); } catch (_e) { return; }
                if (msg.type === "OPEN") {
                    aberto = true;
                    clearTimeout(timerTimeoutSig);
                    resolve();
                } else if (msg.type === "ID-TAKEN") {
                    clearTimeout(timerTimeoutSig);
                    reject(new Error("Código de sala já está em uso. Tente gerar outro código."));
                } else if (msg.type === "ERROR") {
                    const txt = msg.payload?.msg || "Erro de sinalização WebRTC.";
                    if (!aberto) {
                        clearTimeout(timerTimeoutSig);
                        reject(new Error(txt));
                    } else {
                        callbacks.onErro(txt);
                    }
                } else if (msg.type === "OFFER" && papel === "host") {
                    hostReceberOferta(msg);
                } else if (msg.type === "ANSWER" && papel === "player") {
                    playerReceberResposta(msg);
                } else if (msg.type === "CANDIDATE") {
                    receberCandidato(msg);
                }
            };

            sigWs.onerror = () => {
                if (!aberto) {
                    clearTimeout(timerTimeoutSig);
                    reject(new Error("Falha ao conectar na sinalização pública (verifique sua internet ou use Modo 1 LAN / Modo 3 Offline)."));
                }
            };
        });
    }

    async function hostReceberOferta(msg) {
        const remoteId = msg.src;
        const sdp = msg.payload?.sdp;
        if (!remoteId || !sdp) return;

        const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS });
        const entry = { pc, dc: null, nome: "Jogador", pjSolicitadoId: "", pjVinculadoId: "", pendente: false, aprovado: false };
        peersHost.set(remoteId, entry);

        pc.onicecandidate = (ev) => {
            if (ev.candidate) {
                enviarSinal({
                    type: "CANDIDATE",
                    dst: remoteId,
                    payload: { candidate: ev.candidate, type: "data", connectionId: msg.payload?.connectionId }
                });
            }
        };

        pc.ondatachannel = (ev) => {
            const dc = ev.channel;
            entry.dc = dc;
            dc.onmessage = (m) => processarMensagemDc(String(m.data || ""), remoteId, dc);
            dc.onclose = () => {
                peersHost.delete(remoteId);
                callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
            };
        };

        try {
            await pc.setRemoteDescription(sdp);
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            enviarSinal({
                type: "ANSWER",
                dst: remoteId,
                payload: { sdp: pc.localDescription, type: "data", connectionId: msg.payload?.connectionId, browser: "Vanilla" }
            });
        } catch (err) {
            logDiag("erro", "Erro ao responder oferta WebRTC curto", err.message);
        }
    }

    async function playerReceberResposta(msg) {
        if (!pcPlayer || !msg.payload?.sdp) return;
        try {
            await pcPlayer.setRemoteDescription(msg.payload.sdp);
        } catch (err) {
            logDiag("erro", "Erro ao aplicar answer WebRTC curto", err.message);
        }
    }

    async function receberCandidato(msg) {
        const cand = msg.payload?.candidate;
        if (!cand) return;
        const pc = papel === "host" ? peersHost.get(msg.src)?.pc : pcPlayer;
        if (!pc) return;
        try {
            await pc.addIceCandidate(cand);
        } catch (_err) { /* ignora candidato tardio */ }
    }

    async function abrirSalaHost() {
        desconectar();
        papel = "host";
        codigoSala = gerarCodigoCurto();
        meuPeerId = idBrokerDaSala(codigoSala);
        atualizarStatus("conectando", `Abrindo sala ${codigoSala}...`);

        try {
            await conectarBroker(meuPeerId);
            atualizarStatus("conectado", `Sala ${codigoSala} aberta! Compartilhe o código ou QR Code.`);
            logDiag("rede", `Sala WebRTC Curto aberta: ${codigoSala}`);
            return { ok: true, codigoSala, urlConvite: `${window.location.origin}${window.location.pathname}?sala=${codigoSala}` };
        } catch (err) {
            logDiag("aviso", err.message);
            atualizarStatus("offline", err.message);
            papel = "offline";
            codigoSala = "";
            return { ok: false, erro: err.message };
        }
    }

    async function entrarSalaPlayer({ codigo, nome, pjSolicitadoId }) {
        desconectar();
        const codNorm = normalizarCodigo(codigo);
        if (!codNorm) {
            return { ok: false, erro: "Informe um código de sala válido (ex: TWD-4829)." };
        }
        papel = "player";
        codigoSala = codNorm;
        hostPeerId = idBrokerDaSala(codNorm);
        meuPeerId = "twd-jog-" + Math.random().toString(36).slice(2, 9);
        aprovadoPlayer = false;
        atualizarStatus("conectando", `Conectando à sala ${codNorm}...`);

        try {
            await conectarBroker(meuPeerId);
            pcPlayer = new RTCPeerConnection({ iceServers: STUN_SERVERS });
            const connId = "dc-" + Math.random().toString(36).slice(2, 8);
            dcPlayer = pcPlayer.createDataChannel("twd-sync", { ordered: true });

            pcPlayer.onicecandidate = (ev) => {
                if (ev.candidate) {
                    enviarSinal({
                        type: "CANDIDATE",
                        dst: hostPeerId,
                        payload: { candidate: ev.candidate, type: "data", connectionId: connId }
                    });
                }
            };

            dcPlayer.onopen = () => {
                atualizarStatus("aguardando", "Canal aberto! Enviando pedido para a Sala de Espera...");
                enviarJsonDc(dcPlayer, {
                    tipo: "JOIN_REQUEST",
                    nome: nome || "Jogador",
                    pjSolicitadoId: pjSolicitadoId || ""
                });
            };

            dcPlayer.onmessage = (m) => processarMensagemDc(String(m.data || ""), hostPeerId, dcPlayer);
            dcPlayer.onclose = () => {
                aprovadoPlayer = false;
                atualizarStatus("offline", "Conexão encerrada com a sala.");
            };

            const offer = await pcPlayer.createOffer();
            await pcPlayer.setLocalDescription(offer);
            enviarSinal({
                type: "OFFER",
                dst: hostPeerId,
                payload: { sdp: pcPlayer.localDescription, type: "data", connectionId: connId, serialization: "raw", label: "twd-sync" }
            });
            return { ok: true, codigoSala: codNorm };
        } catch (err) {
            logDiag("aviso", err.message);
            atualizarStatus("offline", err.message);
            papel = "offline";
            return { ok: false, erro: err.message };
        }
    }

    function aprovarJogador(playerId, pjVinculadoId) {
        const p = peersHost.get(playerId);
        if (!p || !p.dc) return false;
        p.pendente = false;
        p.aprovado = true;
        p.pjVinculadoId = pjVinculadoId || "";
        const camp = callbacks.obterCampanha();
        enviarJsonDc(p.dc, {
            tipo: "JOIN_APPROVED",
            playerId,
            nome: p.nome,
            pjVinculadoId: p.pjVinculadoId,
            campanha: camp ? ns.permissions.sanitizarEstadoParaJogador(camp, p.pjVinculadoId, playerId) : null
        });
        callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
        atualizarStatus("conectado", `${p.nome} aprovado na sala ${codigoSala}.`);
        return true;
    }

    function recusarJogador(playerId) {
        const p = peersHost.get(playerId);
        if (!p) return false;
        if (p.dc) enviarJsonDc(p.dc, { tipo: "JOIN_REJECTED", motivo: "O Mestre recusou sua entrada." });
        try { p.dc?.close(); p.pc?.close(); } catch (_e) { /* ignore */ }
        peersHost.delete(playerId);
        callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
        return true;
    }

    function removerJogador(playerId) {
        const p = peersHost.get(playerId);
        if (!p) return false;
        if (p.dc) enviarJsonDc(p.dc, { tipo: "KICKED", motivo: "Desconectado pelo Mestre." });
        try { p.dc?.close(); p.pc?.close(); } catch (_e) { /* ignore */ }
        peersHost.delete(playerId);
        callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
        return true;
    }

    let filaEnvioMidiasCurto = Promise.resolve();

    function enviarJsonDcComMidias(dc, obj) {
        if (!dc || dc.readyState !== "open") return false;
        const precisaResolver = papel === "host" &&
            (obj?.tipo === "FULL_SYNC" || obj?.tipo === "PATCH") &&
            ns.db?.resolverMidiasUploadParaWebRTC &&
            JSON.stringify(obj).includes("/uploads/");
        if (!precisaResolver) {
            return enviarJsonDc(dc, obj);
        }
        filaEnvioMidiasCurto = filaEnvioMidiasCurto.then(async () => {
            if (!dc || dc.readyState !== "open") return;
            try {
                const resolvido = await ns.db.resolverMidiasUploadParaWebRTC(obj);
                enviarJsonDc(dc, resolvido);
            } catch (_e) {
                enviarJsonDc(dc, obj);
            }
        });
        return true;
    }

    function definirPjJogador(playerId, pjVinculadoId) {
        const p = peersHost.get(playerId);
        if (!p || !p.dc) return false;
        p.pjVinculadoId = pjVinculadoId || "";
        const camp = callbacks.obterCampanha();
        enviarJsonDcComMidias(p.dc, {
            tipo: "FULL_SYNC",
            pjVinculadoId: p.pjVinculadoId,
            campanha: camp ? ns.permissions.sanitizarEstadoParaJogador(camp, p.pjVinculadoId, playerId) : null,
            timestamp: Date.now()
        });
        callbacks.onWaitingRoomUpdate({ salaEspera: listarEspera(), jogadores: listarAprovados() });
        atualizarStatus("conectado", `PJ atualizado para ${p.nome}.`);
        return true;
    }

    function enviarEventoCliente(acao, dados) {
        if (papel === "player" && aprovadoPlayer && dcPlayer?.readyState === "open") {
            return enviarJsonDc(dcPlayer, { tipo: "CLIENT_EVENT", acao, dados: dados || {} });
        }
        return false;
    }

    function emitirPatch(patch) {
        if (papel === "host") {
            const camp = callbacks.obterCampanha();
            peersHost.forEach((p, oid) => {
                if (p.aprovado && p.dc?.readyState === "open") {
                    const limpo = ns.permissions.sanitizarPatchParaJogador(patch, camp, p.pjVinculadoId, oid);
                    if (limpo) enviarJsonDcComMidias(p.dc, limpo);
                }
            });
        } else if (papel === "player" && aprovadoPlayer && dcPlayer?.readyState === "open") {
            enviarJsonDc(dcPlayer, patch);
        }
    }

    function transmitirFullSync(campanha) {
        if (papel !== "host" || !campanha) return;
        peersHost.forEach((p, oid) => {
            if (p.aprovado && p.dc?.readyState === "open") {
                enviarJsonDcComMidias(p.dc, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: p.pjVinculadoId || "",
                    campanha: ns.permissions.sanitizarEstadoParaJogador(campanha, p.pjVinculadoId, oid),
                    timestamp: Date.now()
                });
            }
        });
    }

    function desconectar() {
        clearTimeout(timerTimeoutSig);
        if (sigWs) {
            try { sigWs.onclose = null; sigWs.close(); } catch (_e) { /* ignore */ }
            sigWs = null;
        }
        peersHost.forEach(p => {
            try { p.dc?.close(); } catch (_e) { /* ignore */ }
            try { p.pc?.close(); } catch (_e) { /* ignore */ }
        });
        peersHost.clear();
        try { dcPlayer?.close(); } catch (_e) { /* ignore */ }
        try { pcPlayer?.close(); } catch (_e) { /* ignore */ }
        dcPlayer = null;
        pcPlayer = null;
        papel = "offline";
        codigoSala = "";
        aprovadoPlayer = false;
        buffersChunks.clear();
        atualizarStatus("offline", "Desconectado do modo Código Curto.");
    }

    function solicitarResync() {
        if (papel === "player" && aprovadoPlayer && dcPlayer?.readyState === "open") {
            return enviarJsonDc(dcPlayer, { tipo: "REQUEST_SYNC" });
        }
        return false;
    }

    ns.webrtcCurto = {
        configurar,
        abrirSalaHost,
        entrarSalaPlayer,
        aprovarJogador,
        recusarJogador,
        removerJogador,
        definirPjJogador,
        emitirPatch,
        enviarEventoCliente,
        transmitirFullSync,
        solicitarResync,
        desconectar,
        normalizarCodigo,
        obterEstado: () => ({ papel, codigoSala, status, salaEspera: listarEspera(), jogadores: listarAprovados() })
    };

})(window.TWDCampanha);
