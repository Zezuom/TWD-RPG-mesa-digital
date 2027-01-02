/* =====================================
   MOTOR P2P WEBRTC (STAR TOPOLOGY — LAN / WI-FI)
   Host (Mestre) <-> Peers (Jogadores) sem servidor externo
   - STUN público habilitado por padrão (fallback rápido em LAN offline)
   - Coleta ICE sem condição de corrida + mesclagem no SDP
   - Injeção opcional/automática de IPv4 de LAN contra bloqueio mDNS (.local)
   - Vínculo estrito Oferta <-> Resposta via peerId
   - Chunking seguro <= 14 KB + Protocolo FULL_SYNC / PATCH granular
   - Watchdog de 10s + diagnóstico detalhado de ICE/DTLS
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CHUNK_MAX_BYTES = 14000;
    const ICE_POS_CANDIDATO_MS = 2500;
    const ICE_MAX_ESPERA_MS = 4500;
    const WATCHDOG_CONEXAO_MS = 10000;

    const SERVIDORES_STUN = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" }
    ];

    let papel = "offline"; // "offline" | "host" | "peer"
    let meuPeerId = "peer-" + Math.random().toString(36).slice(2, 8);
    let meuNome = "Mestre";
    let pjControladoId = "";

    // Host: Map<peerId, { pc, dc, nome, pjControladoId, estado, watchdog }>
    const conexoesHost = new Map();
    // Peer único para o Mestre
    let conexaoPeer = null; // { pc, dc, estado, watchdog }

    // Buffer de remontagem de chunks: Map<msgId, { total, recebidos, partes: [] }>
    const buffersChunks = new Map();
    // Controle Last-Write-Wins por chave (entidade:id:caminho) -> timestamp
    const timestampsPatch = new Map();

    // Callbacks registrados por app.js
    const callbacks = {
        onStatus: () => {},
        onFullSync: () => {},
        onPatch: () => {},
        onPeersMudaram: () => {},
        onErro: () => {},
        onEventoConexao: () => {},
        obterCampanha: () => null,
        salvarLocal: () => {}
    };

    function configurar(cbs) {
        Object.assign(callbacks, cbs || {});
    }

    function emitirEvento(tipo, mensagem, nivel = "info") {
        try {
            callbacks.onEventoConexao({ tipo, mensagem, nivel });
        } catch (_err) { /* ignore */ }
    }

    function obterInfoRede() {
        const peers = [];
        conexoesHost.forEach((info, id) => {
            peers.push({
                peerId: id,
                nome: info.nome || id,
                pjControladoId: info.pjControladoId || "",
                estado: info.estado
            });
        });
        const conectados = peers.filter(p => p.estado === "conectado").length;
        return {
            papel,
            meuPeerId,
            meuNome,
            pjControladoId,
            conectados,
            peers,
            estadoPeer: conexaoPeer ? conexaoPeer.estado : "desconectado"
        };
    }

    function notificarStatus() {
        const info = obterInfoRede();
        callbacks.onStatus(info);
        callbacks.onPeersMudaram(info);
    }

    function criarPeerConnection(usarStun = true) {
        const config = {
            iceServers: usarStun ? SERVIDORES_STUN : []
        };
        return new RTCPeerConnection(config);
    }

    /* -----------------------------
       Utilitários ICE / SDP / IPv4 de LAN
    ----------------------------- */

    function ehIpv4PrivadoOuLocal(ip) {
        if (!ip || typeof ip !== "string") return false;
        const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
        if (!m) return false;
        const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
        if ([a, b, c, d].some(n => n < 0 || n > 255)) return false;
        if (a === 10) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 127) return true;
        return false;
    }

    function coletarIpsExtrasValidos(ipsExtras) {
        const conjunto = new Set();
        const hostAtual = (typeof window !== "undefined" && window.location) ? window.location.hostname : "";
        if (ehIpv4PrivadoOuLocal(hostAtual) && !hostAtual.startsWith("127.")) {
            conjunto.add(hostAtual.trim());
        }
        if (Array.isArray(ipsExtras)) {
            ipsExtras.forEach(ip => {
                const limpo = String(ip || "").trim();
                if (ehIpv4PrivadoOuLocal(limpo)) conjunto.add(limpo);
            });
        } else if (typeof ipsExtras === "string" && ipsExtras.trim()) {
            ipsExtras.split(/[\s,;]+/).forEach(ip => {
                const limpo = ip.trim();
                if (ehIpv4PrivadoOuLocal(limpo)) conjunto.add(limpo);
            });
        }
        return Array.from(conjunto);
    }

    /**
     * Garante que todos os candidatos recebidos pelo listener estejam no SDP.
     */
    function mesclarCandidatosNoSdp(sdpBase, candidatosColetados) {
        if (!sdpBase) return "";
        const linhas = sdpBase.split(/\r?\n/);
        const existentes = new Set(linhas.filter(l => l.startsWith("a=candidate:")));
        const novos = [];

        candidatosColetados.forEach(candStr => {
            if (!candStr) return;
            const linha = candStr.startsWith("a=") ? candStr.trim() : `a=${candStr.trim()}`;
            if (linha.startsWith("a=candidate:") && !existentes.has(linha)) {
                existentes.add(linha);
                novos.push(linha);
            }
        });

        if (novos.length === 0) return sdpBase;

        // Remove linha em branco final para inserir dentro da mídia application (DataChannel)
        while (linhas.length > 0 && linhas[linhas.length - 1] === "") {
            linhas.pop();
        }
        const idxEndOfCand = linhas.findIndex(l => l.startsWith("a=end-of-candidates"));
        if (idxEndOfCand >= 0) {
            linhas.splice(idxEndOfCand, 0, ...novos);
        } else {
            linhas.push(...novos);
        }
        return linhas.join("\r\n") + "\r\n";
    }

    /**
     * Para cada candidato `typ host` ofuscado via mDNS (<uuid>.local), mantém a linha
     * original e injeta uma linha extra válida com cada IPv4 privado conhecido na mesma porta UDP.
     * Isso permite conexão direta unicast RFC 8445 mesmo quando mDNS / Firewall / STUN falham.
     */
    function injetarIpsLocaisNoSdp(sdp, ipsExtras) {
        const ips = coletarIpsExtrasValidos(ipsExtras);
        if (!sdp || ips.length === 0) return sdp;

        const linhas = sdp.split(/\r?\n/);
        const saida = [];
        const jaTemLinha = new Set(linhas);

        for (const linha of linhas) {
            saida.push(linha);
            // Ex: a=candidate:12345 1 udp 2122260223 abcdef.local 54321 typ host generation 0 network-cost 999
            const m = linha.match(/^a=candidate:(\S+)\s+(\d+)\s+(udp)\s+(\d+)\s+([a-zA-Z0-9-]+\.local)\s+(\d+)\s+(typ\s+host(?:\s+.*)?)$/i);
            if (m) {
                const foundationBase = m[1];
                const component = m[2];
                const proto = m[3];
                const prio = Math.max(100, (parseInt(m[4], 10) || 2122260223) - 1000);
                const porta = m[6];
                const resto = m[7];

                ips.forEach((ip, idx) => {
                    // Só evita duplicar exatamente a mesma combinação IP+porta
                    const novoPrio = Math.max(100, prio - idx);
                    const novaFoundation = `${foundationBase}ip${idx}`;
                    const novaLinha = `a=candidate:${novaFoundation} ${component} ${proto} ${novoPrio} ${ip} ${porta} ${resto}`;
                    if (!jaTemLinha.has(novaLinha)) {
                        jaTemLinha.add(novaLinha);
                        saida.push(novaLinha);
                    }
                });
            }
        }

        return saida.join("\r\n");
    }

    function resumirCandidatosSdp(sdp) {
        const resumo = { total: 0, ipLocal: 0, mdns: 0, stun: 0, tcp: 0 };
        if (!sdp) return resumo;
        sdp.split(/\r?\n/).forEach(l => {
            if (!l.startsWith("a=candidate:")) return;
            resumo.total++;
            if (/\s+tcp\s+/i.test(l)) resumo.tcp++;
            if (/\s+typ\s+srflx\b/i.test(l)) {
                resumo.stun++;
            } else if (/[a-zA-Z0-9-]+\.local\s+\d+/i.test(l)) {
                resumo.mdns++;
            } else if (/\s+(10|127|172|192)\.\d{1,3}\.\d{1,3}\.\d{1,3}\s+\d+/.test(l)) {
                resumo.ipLocal++;
            }
        });
        return resumo;
    }

    function formatarResumoCandidatos(r) {
        const partes = [];
        if (r.ipLocal > 0) partes.push(`${r.ipLocal} IP local`);
        if (r.stun > 0) partes.push(`${r.stun} STUN`);
        if (r.mdns > 0) partes.push(`${r.mdns} mDNS`);
        return partes.length > 0 ? partes.join(", ") : `${r.total} candidato(s)`;
    }

    /**
     * Registra listeners ICE ANTES de setLocalDescription para não perder candidatos.
     */
    function prepararColetaIce(pc) {
        const coletados = [];
        let resolvido = false;
        let timerPos = null;
        let timerMax = null;
        let resolver = null;

        const promessa = new Promise((res) => { resolver = res; });

        const concluir = () => {
            if (resolvido) return;
            resolvido = true;
            clearTimeout(timerPos);
            clearTimeout(timerMax);
            pc.removeEventListener("icegatheringstatechange", aoMudar);
            pc.removeEventListener("icecandidate", aoCandidato);
            resolver(coletados);
        };

        const aoMudar = () => {
            if (pc.iceGatheringState === "complete") concluir();
        };

        const aoCandidato = (ev) => {
            if (ev.candidate && ev.candidate.candidate) {
                coletados.push(ev.candidate.candidate);
                if (!timerPos) {
                    timerPos = setTimeout(concluir, ICE_POS_CANDIDATO_MS);
                }
            } else {
                // candidate null indica fim da coleta
                concluir();
            }
        };

        pc.addEventListener("icegatheringstatechange", aoMudar);
        pc.addEventListener("icecandidate", aoCandidato);
        timerMax = setTimeout(concluir, ICE_MAX_ESPERA_MS);

        return {
            aguardar: () => (pc.iceGatheringState === "complete" ? (concluir(), promessa) : promessa),
            cancelar: concluir
        };
    }

    /* -----------------------------
       Watchdog de abertura do DataChannel
    ----------------------------- */

    function limparWatchdog(obj) {
        if (obj && obj.watchdog) {
            clearTimeout(obj.watchdog);
            obj.watchdog = null;
        }
    }

    function iniciarWatchdogConexao(obj, { rotulo, onTimeout }) {
        limparWatchdog(obj);
        obj.watchdog = setTimeout(() => {
            if (obj.estado !== "conectado") {
                obj.estado = "falhou";
                notificarStatus();
                const dica = `${rotulo} não respondeu via UDP em 10s (rota ICE/mDNS bloqueada). Dicas: (1) Abra pelo iniciar-mesa-lan.bat em vez de file://; (2) No Mestre, preencha o IPv4 do Wi-Fi (ex: 192.168.0.10) antes de gerar a oferta; (3) Deixe STUN marcado; (4) No Windows, defina o Wi-Fi como "Rede Privada".`;
                emitirEvento("watchdog_timeout", dica, "erro");
                if (typeof onTimeout === "function") onTimeout();
            }
        }, WATCHDOG_CONEXAO_MS);
    }

    /* -----------------------------
       Envio com Chunking <= 14 KB
    ----------------------------- */

    function enviarJsonBruto(dc, obj) {
        if (!dc || dc.readyState !== "open") return false;
        const json = JSON.stringify(obj);

        if (json.length <= CHUNK_MAX_BYTES) {
            dc.send(json);
            return true;
        }

        const msgId = "m-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
        const total = Math.ceil(json.length / CHUNK_MAX_BYTES);
        for (let i = 0; i < total; i++) {
            const slice = json.slice(i * CHUNK_MAX_BYTES, (i + 1) * CHUNK_MAX_BYTES);
            dc.send(JSON.stringify({
                tipo: "CHUNK",
                msgId,
                idx: i,
                total,
                data: slice
            }));
        }
        return true;
    }

    let filaEnvioMidias = Promise.resolve();

    function enviarJsonPeloCanal(dc, obj) {
        if (!dc || dc.readyState !== "open") return false;
        const precisaResolver = papel === "host" &&
            (obj?.tipo === "FULL_SYNC" || obj?.tipo === "PATCH") &&
            ns.db?.resolverMidiasUploadParaWebRTC &&
            JSON.stringify(obj).includes("/uploads/");
        if (!precisaResolver) {
            return enviarJsonBruto(dc, obj);
        }
        filaEnvioMidias = filaEnvioMidias.then(async () => {
            if (!dc || dc.readyState !== "open") return;
            try {
                const resolvido = await ns.db.resolverMidiasUploadParaWebRTC(obj);
                enviarJsonBruto(dc, resolvido);
            } catch (_e) {
                enviarJsonBruto(dc, obj);
            }
        });
        return true;
    }

    function processarMensagemBruta(raw, peerIdOrigem, dcOrigem) {
        let msg;
        try {
            msg = JSON.parse(raw);
        } catch (_err) {
            return;
        }

        if (msg.tipo === "CHUNK") {
            let buf = buffersChunks.get(msg.msgId);
            if (!buf) {
                buf = { total: msg.total, recebidos: 0, partes: new Array(msg.total) };
                buffersChunks.set(msg.msgId, buf);
            }
            if (buf.partes[msg.idx] === undefined) {
                buf.partes[msg.idx] = msg.data;
                buf.recebidos++;
            }
            if (buf.recebidos === buf.total) {
                const completo = buf.partes.join("");
                buffersChunks.delete(msg.msgId);
                processarMensagemBruta(completo, peerIdOrigem, dcOrigem);
            }
            return;
        }

        if (msg.tipo === "HELLO" && papel === "host") {
            const info = conexoesHost.get(peerIdOrigem);
            if (info) {
                info.nome = String(msg.nome || "Jogador").slice(0, 40);
                info.pjControladoId = String(msg.pjControladoId || "");
                notificarStatus();
            }
            const camp = callbacks.obterCampanha();
            if (camp) {
                const payload = ns.permissions
                    ? ns.permissions.sanitizarEstadoParaJogador(camp, info?.pjControladoId || "", peerIdOrigem)
                    : camp;
                enviarJsonPeloCanal(dcOrigem, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: info?.pjControladoId || "",
                    campanha: payload,
                    timestamp: Date.now()
                });
            }
            return;
        }

        if (msg.tipo === "SET_PJ" && papel === "host") {
            const info = conexoesHost.get(peerIdOrigem);
            const camp = callbacks.obterCampanha();
            if (info) {
                let pjSol = String(msg.pjControladoId || "");
                if (pjSol && camp && ns.permissions?.personagemElegivelParaJogador) {
                    const pjObj = (camp.personagens || []).find(x => x && x.id === pjSol);
                    if (!pjObj || !ns.permissions.personagemElegivelParaJogador(pjObj, camp)) pjSol = "";
                }
                info.pjControladoId = pjSol;
                notificarStatus();
                if (camp) {
                    const payload = ns.permissions
                        ? ns.permissions.sanitizarEstadoParaJogador(camp, info.pjControladoId, peerIdOrigem)
                        : camp;
                    enviarJsonPeloCanal(dcOrigem, {
                        tipo: "FULL_SYNC",
                        pjVinculadoId: info.pjControladoId,
                        campanha: payload,
                        timestamp: Date.now()
                    });
                }
            }
            return;
        }

        if (msg.tipo === "FULL_SYNC" && papel === "peer") {
            if (msg.pjVinculadoId !== undefined) {
                ns.permissions?.definirPjVinculado?.(msg.pjVinculadoId || "");
            }
            if (msg.campanha) {
                callbacks.onFullSync(msg.campanha, msg);
            }
            return;
        }

        if (msg.tipo === "REQUEST_SYNC" && papel === "host") {
            const camp = callbacks.obterCampanha();
            if (camp) {
                const info = conexoesHost.get(peerIdOrigem);
                const payload = ns.permissions
                    ? ns.permissions.sanitizarEstadoParaJogador(camp, info?.pjControladoId || "", peerIdOrigem)
                    : camp;
                enviarJsonPeloCanal(dcOrigem, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: info?.pjControladoId || "",
                    campanha: payload,
                    timestamp: Date.now()
                });
            }
            return;
        }

        if (msg.tipo === "NOTICE" && papel === "peer") {
            callbacks.onNotice?.(msg);
            return;
        }

        if (msg.tipo === "CLIENT_EVENT" && papel === "host") {
            const camp = callbacks.obterCampanha();
            const info = conexoesHost.get(peerIdOrigem);
            if (!camp || !info || !ns.permissions?.processarEventoClienteNoHost) return;
            const sessaoJog = {
                playerId: peerIdOrigem,
                nome: info.nome || peerIdOrigem,
                pjVinculadoId: info.pjControladoId || ""
            };
            const resEv = ns.permissions.processarEventoClienteNoHost(camp, msg.acao || "", msg.dados || {}, sessaoJog);
            if (resEv.notice) enviarJsonPeloCanal(dcOrigem, { tipo: "NOTICE", mensagem: resEv.notice });
            if (resEv.sincronizar) {
                camp.atualizadoEm = new Date().toISOString();
                callbacks.salvarLocal();
                transmitirFullSync();
                ns.app.renderizarTudo();
            }
            return;
        }

        if (msg.tipo === "PATCH") {
            const camp = callbacks.obterCampanha();
            if (!camp) return;

            if (papel === "host") {
                const info = conexoesHost.get(peerIdOrigem);
                const sessaoJog = {
                    playerId: peerIdOrigem,
                    nome: info?.nome || peerIdOrigem,
                    pjVinculadoId: info?.pjControladoId || ""
                };
                if (ns.permissions) {
                    const check = ns.permissions.validarEscritaJogador(msg, camp, sessaoJog);
                    if (!check.permitido) {
                        callbacks.onErro(`Patch recusado de ${sessaoJog.nome}: ${check.motivo}`);
                        return;
                    }
                    const chave = `${msg.entidade}:${msg.id || ""}:${msg.caminho || "*"}`;
                    timestampsPatch.set(chave, Number(msg.timestamp) || Date.now());
                    if (msg.entidade === "personagem" && ns.permissions.avaliarGovernancaPatchPj) {
                        const pjAnt = (camp.personagens || []).find(p => p && p.id === msg.id);
                        if (pjAnt) {
                            const govRes = ns.permissions.avaliarGovernancaPatchPj(pjAnt, msg, camp.governanca, sessaoJog);
                            if (govRes.interceptado) {
                                const iPj = camp.personagens.findIndex(p => p && p.id === pjAnt.id);
                                camp.personagens[iPj] = govRes.pjPermitidoImediato;
                                if (!Array.isArray(camp.filaAprovacoes)) camp.filaAprovacoes = [];
                                camp.filaAprovacoes.push(...govRes.solicitacoes);
                                enviarJsonPeloCanal(dcOrigem, { tipo: "NOTICE", mensagem: `${govRes.solicitacoes.length} alteração(ões) enviada(s) para aprovação do Mestre.` });
                                camp.atualizadoEm = new Date().toISOString();
                                callbacks.salvarLocal();
                                transmitirFullSync();
                                ns.app?.renderizarTudo();
                                return;
                            }
                        }
                    }
                    const ok = ns.permissions.mesclarPatchSeguroDoJogador(camp, msg, sessaoJog);
                    if (!ok) return;
                } else {
                    const permitido = camp.edicaoColetiva || (
                        msg.entidade === "personagem" &&
                        info &&
                        info.pjControladoId &&
                        msg.id === info.pjControladoId
                    );
                    if (!permitido) {
                        callbacks.onErro(`Patch recusado de ${info?.nome || peerIdOrigem}: sem permissão para editar ${msg.entidade}.`);
                        return;
                    }
                    if (!aplicarPatchNoEstado(camp, msg)) return;
                }

                callbacks.salvarLocal();
                callbacks.onPatch(msg);

                conexoesHost.forEach((destInfo, id) => {
                    if (id !== peerIdOrigem && destInfo.dc && destInfo.dc.readyState === "open") {
                        const patchSanitizado = ns.permissions
                            ? ns.permissions.sanitizarPatchParaJogador(msg, camp, destInfo.pjControladoId, id)
                            : msg;
                        if (patchSanitizado) enviarJsonPeloCanal(destInfo.dc, patchSanitizado);
                    }
                });
                return;
            }

            const aplicado = aplicarPatchNoEstado(camp, msg);
            if (aplicado) {
                callbacks.salvarLocal();
                callbacks.onPatch(msg);
            }
        }
    }

    /* -----------------------------
       Aplicação de PATCH Granular (Last-Write-Wins)
    ----------------------------- */

    function definirCaminhoObjeto(alvo, caminho, valor) {
        const partes = String(caminho || "").split(".").filter(Boolean);
        if (partes.length === 0) return false;
        let cur = alvo;
        for (let i = 0; i < partes.length - 1; i++) {
            const p = partes[i];
            if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== "object") {
                cur[p] = /^\d+$/.test(partes[i + 1]) ? [] : {};
            }
            cur = cur[p];
        }
        cur[partes[partes.length - 1]] = valor;
        return true;
    }

    function aplicarPatchNoEstado(campanha, patch) {
        if (!campanha || !patch || !patch.entidade) return false;

        const chave = `${patch.entidade}:${patch.id || ""}:${patch.caminho || "*"}`;
        const tsAnterior = timestampsPatch.get(chave) || 0;
        const tsNovo = Number(patch.timestamp) || Date.now();
        if (tsNovo < tsAnterior) return false;
        timestampsPatch.set(chave, tsNovo);

        const { entidade, id, caminho, valor } = patch;

        if (entidade === "campanha") {
            if (caminho === "*") { Object.assign(campanha, valor); return true; }
            return definirCaminhoObjeto(campanha, caminho, valor);
        }

        if (entidade === "personagem") {
            const idx = campanha.personagens.findIndex(p => p.id === id);
            if (caminho === "__ADD__") {
                if (idx >= 0) campanha.personagens[idx] = valor;
                else campanha.personagens.push(valor);
                return true;
            }
            if (caminho === "__DELETE__") {
                if (idx >= 0) campanha.personagens.splice(idx, 1);
                return true;
            }
            if (idx < 0) return false;
            if (caminho === "*") { campanha.personagens[idx] = valor; return true; }
            return definirCaminhoObjeto(campanha.personagens[idx], caminho, valor);
        }

        if (entidade === "refugio") {
            if (caminho === "*") { campanha.refugio = valor; return true; }
            return definirCaminhoObjeto(campanha.refugio, caminho, valor);
        }

        if (entidade === "refugiosExternos") {
            if (caminho === "*") { campanha.refugiosExternos = Array.isArray(valor) ? valor : []; return true; }
            return definirCaminhoObjeto(campanha.refugiosExternos, caminho, valor);
        }

        if (entidade === "viagens") {
            if (caminho === "*") { campanha.viagens = valor; return true; }
            return definirCaminhoObjeto(campanha.viagens, caminho, valor);
        }

        return false;
    }

    /* -----------------------------
       API Pública de Emissão
    ----------------------------- */

    function enviarEventoCliente(acao, dados) {
        if (papel === "peer" && conexaoPeer && conexaoPeer.dc?.readyState === "open") {
            return enviarJsonPeloCanal(conexaoPeer.dc, { tipo: "CLIENT_EVENT", acao, dados: dados || {} });
        }
        return false;
    }

    function emitirPatch(entidade, id, caminho, valor) {
        if (papel === "offline") return;

        const patch = {
            tipo: "PATCH",
            patchId: "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5),
            entidade,
            id: id || "",
            caminho: caminho || "*",
            valor,
            timestamp: Date.now(),
            remetente: meuPeerId
        };

        timestampsPatch.set(`${patch.entidade}:${patch.id}:${patch.caminho}`, patch.timestamp);

        if (papel === "host") {
            const camp = callbacks.obterCampanha();
            conexoesHost.forEach((info, id) => {
                if (info.dc && info.dc.readyState === "open") {
                    const patchSanitizado = ns.permissions
                        ? ns.permissions.sanitizarPatchParaJogador(patch, camp, info.pjControladoId, id)
                        : patch;
                    if (patchSanitizado) {
                        enviarJsonPeloCanal(info.dc, patchSanitizado);
                    }
                }
            });
        } else if (papel === "peer" && conexaoPeer && conexaoPeer.dc?.readyState === "open") {
            enviarJsonPeloCanal(conexaoPeer.dc, patch);
        }
    }

    function transmitirFullSync() {
        const camp = callbacks.obterCampanha();
        if (!camp || papel !== "host") return;
        conexoesHost.forEach((info, id) => {
            if (info.dc && info.dc.readyState === "open") {
                const payload = ns.permissions
                    ? ns.permissions.sanitizarEstadoParaJogador(camp, info.pjControladoId, id)
                    : camp;
                enviarJsonPeloCanal(info.dc, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: info.pjControladoId || "",
                    campanha: payload,
                    timestamp: Date.now()
                });
            }
        });
    }

    function atualizarPjControlado(novoPjId) {
        pjControladoId = novoPjId || "";
        if (papel === "peer" && conexaoPeer && conexaoPeer.dc?.readyState === "open") {
            enviarJsonPeloCanal(conexaoPeer.dc, {
                tipo: "SET_PJ",
                pjControladoId
            });
        }
        notificarStatus();
    }

    /* -----------------------------
       Fluxo HOST (Mestre)
    ----------------------------- */

    function limparSlotsAguardandoHost() {
        const paraRemover = [];
        conexoesHost.forEach((info, id) => {
            if (info.estado === "aguardando") {
                limparWatchdog(info);
                try { info.dc?.close(); } catch (_e) { /* ignore */ }
                try { info.pc?.close(); } catch (_e) { /* ignore */ }
                paraRemover.push(id);
            }
        });
        paraRemover.forEach(id => conexoesHost.delete(id));
    }

    async function iniciarHostCriarOferta({ usarStun = true, nomeHost = "Mestre", nomeCampanha = "", ipsExtras = [] } = {}) {
        if (papel === "peer") desconectarTudo();
        // Evita acumular ofertas antigas órfãs se o Mestre clicar em "Gerar Oferta" mais de uma vez
        limparSlotsAguardandoHost();

        papel = "host";
        meuNome = nomeHost || "Mestre";

        const peerId = "jogador-" + Math.random().toString(36).slice(2, 7);
        const pc = criarPeerConnection(usarStun);
        const dc = pc.createDataChannel("twd-sync", { ordered: true });
        const coleta = prepararColetaIce(pc);

        const info = {
            pc,
            dc,
            nome: "Aguardando pareamento...",
            pjControladoId: "",
            estado: "aguardando",
            watchdog: null
        };
        conexoesHost.set(peerId, info);

        dc.onopen = () => {
            limparWatchdog(info);
            info.estado = "conectado";
            notificarStatus();
            emitirEvento("canal_aberto", `${info.nome !== "Aguardando pareamento..." ? info.nome : "Jogador"} conectado! Canal P2P aberto e sincronizado!`, "sucesso");
            const camp = callbacks.obterCampanha();
            if (camp) {
                const payload = ns.permissions
                    ? ns.permissions.sanitizarEstadoParaJogador(camp, info.pjControladoId, peerId)
                    : camp;
                enviarJsonPeloCanal(dc, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: info.pjControladoId || "",
                    campanha: payload,
                    timestamp: Date.now()
                });
            }
        };

        dc.onerror = (ev) => {
            console.warn("Erro DataChannel (Host):", ev);
            emitirEvento("canal_erro", "Erro no canal de dados com o jogador.", "erro");
        };

        dc.onclose = () => {
            limparWatchdog(info);
            info.estado = "desconectado";
            notificarStatus();
            emitirEvento("canal_fechado", `Conexão encerrada com ${info.nome}.`, "erro");
        };

        dc.onmessage = (ev) => {
            processarMensagemBruta(String(ev.data || ""), peerId, dc);
        };

        const atualizarEstadoIce = () => {
            const st = pc.iceConnectionState;
            const cs = pc.connectionState;
            if (st === "checking" && info.estado !== "conectado") {
                info.estado = "conectando";
                emitirEvento("ice_checking", `Negociando rota de rede com ${info.nome}...`, "aguardando");
                notificarStatus();
            } else if (st === "failed" || cs === "failed") {
                limparWatchdog(info);
                info.estado = "falhou";
                emitirEvento("ice_failed", `Falha na rota ICE/UDP com ${info.nome}. Abra pelo iniciar-mesa-lan.bat, informe o IPv4 local ou verifique se o Wi-Fi está como "Rede Privada".`, "erro");
                notificarStatus();
            } else if (st === "disconnected" || cs === "disconnected") {
                if (info.estado === "conectado") {
                    info.estado = "desconectado";
                    emitirEvento("ice_disconnected", `Conexão instável/perdida com ${info.nome}.`, "erro");
                    notificarStatus();
                }
            }
        };

        pc.addEventListener("iceconnectionstatechange", atualizarEstadoIce);
        pc.addEventListener("connectionstatechange", atualizarEstadoIce);

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const candidatos = await coleta.aguardar();

        let sdpFinal = mesclarCandidatosNoSdp(pc.localDescription.sdp, candidatos);
        sdpFinal = injetarIpsLocaisNoSdp(sdpFinal, ipsExtras);
        const resumoCandidatos = resumirCandidatosSdp(sdpFinal);

        const pacote = {
            v: 1,
            t: "offer",
            peerId,
            sdp: sdpFinal,
            meta: { host: meuNome, campanha: nomeCampanha }
        };
        const codigoOferta = await ns.signaling.compactarPacoteSinal(pacote);

        emitirEvento(
            "oferta_gerada",
            `Oferta gerada (${formatarResumoCandidatos(resumoCandidatos)}). Envie ao jogador e aguarde a Resposta.`,
            resumoCandidatos.total > 0 ? "info" : "aguardando"
        );
        notificarStatus();
        return { peerId, codigoOferta, resumoCandidatos };
    }

    async function hostFinalizarPareamento(peerIdFallback, codigoResposta) {
        const pacote = await ns.signaling.descompactarPacoteSinal(codigoResposta);
        if (!pacote || pacote.t !== "answer" || !pacote.sdp) {
            throw new Error("O código colado não é uma Resposta (Answer) válida.");
        }

        // Usa prioritariamente o peerId embutido na própria Resposta para nunca aplicar em oferta errada
        const targetId = (pacote.peerId && conexoesHost.has(pacote.peerId))
            ? pacote.peerId
            : peerIdFallback;
        const info = conexoesHost.get(targetId);

        if (!info) {
            throw new Error("Esta Resposta pertence a uma Oferta antiga ou substituída. Gere uma nova Oferta e peça ao jogador para gerar uma nova Resposta.");
        }
        if (info.pc.signalingState !== "have-local-offer") {
            throw new Error(`Não é possível aplicar a Resposta (estado atual: ${info.pc.signalingState}). Gere uma nova Oferta para este jogador.`);
        }

        if (pacote.meta?.jogador) info.nome = String(pacote.meta.jogador).slice(0, 40);
        if (pacote.meta?.pjControladoId) info.pjControladoId = String(pacote.meta.pjControladoId);

        const resumoResp = resumirCandidatosSdp(pacote.sdp);
        await info.pc.setRemoteDescription({ type: "answer", sdp: pacote.sdp });
        info.estado = "conectando";

        iniciarWatchdogConexao(info, { rotulo: info.nome || "O jogador" });
        emitirEvento(
            "resposta_aplicada",
            `Resposta de ${info.nome} aplicada (${formatarResumoCandidatos(resumoResp)}). Estabelecendo canal P2P...`,
            "aguardando"
        );
        notificarStatus();
        return info;
    }

    function hostRemoverPeer(peerId) {
        const info = conexoesHost.get(peerId);
        if (!info) return;
        limparWatchdog(info);
        try { info.dc?.close(); } catch (_e) { /* ignore */ }
        try { info.pc?.close(); } catch (_e) { /* ignore */ }
        conexoesHost.delete(peerId);
        notificarStatus();
    }

    /* -----------------------------
       Fluxo PEER (Jogador)
    ----------------------------- */

    async function aceitarOfertaGerarResposta(codigoOferta, { nomeJogador = "Jogador", pjId = "", usarStun = true, ipsExtras = [] } = {}) {
        desconectarTudo();
        const pacote = await ns.signaling.descompactarPacoteSinal(codigoOferta);
        if (!pacote || pacote.t !== "offer" || !pacote.sdp) {
            throw new Error("O código colado não é uma Oferta (Offer) válida do Mestre.");
        }

        papel = "peer";
        meuNome = nomeJogador || "Jogador";
        pjControladoId = pjId || "";

        const pc = criarPeerConnection(usarStun);
        const coleta = prepararColetaIce(pc);
        const info = { pc, dc: null, estado: "aguardando", watchdog: null };
        conexaoPeer = info;

        pc.ondatachannel = (ev) => {
            const dc = ev.channel;
            info.dc = dc;

            dc.onopen = () => {
                limparWatchdog(info);
                info.estado = "conectado";
                enviarJsonPeloCanal(dc, {
                    tipo: "HELLO",
                    nome: meuNome,
                    pjControladoId
                });
                emitirEvento("canal_aberto", "Conectado ao Mestre! Aguardando sincronização da campanha...", "sucesso");
                notificarStatus();
            };

            dc.onerror = (errEv) => {
                console.warn("Erro DataChannel (Peer):", errEv);
                emitirEvento("canal_erro", "Erro no canal de dados com o Mestre.", "erro");
            };

            dc.onclose = () => {
                limparWatchdog(info);
                info.estado = "desconectado";
                emitirEvento("canal_fechado", "Conexão encerrada com o Mestre.", "erro");
                notificarStatus();
            };

            dc.onmessage = (e) => {
                processarMensagemBruta(String(e.data || ""), "host", dc);
            };
        };

        const atualizarEstadoIce = () => {
            const st = pc.iceConnectionState;
            const cs = pc.connectionState;
            if (st === "checking" && info.estado !== "conectado") {
                info.estado = "conectando";
                emitirEvento("ice_checking", "Negociando rota de rede com o Mestre...", "aguardando");
                notificarStatus();
            } else if (st === "failed" || cs === "failed") {
                limparWatchdog(info);
                info.estado = "falhou";
                emitirEvento("ice_failed", "Falha na rota ICE/UDP com o Mestre. Verifique Firewall / Rede Privada / STUN.", "erro");
                notificarStatus();
            } else if (st === "disconnected" || cs === "disconnected") {
                if (info.estado === "conectado") {
                    info.estado = "desconectado";
                    emitirEvento("ice_disconnected", "Conexão perdida com o Mestre.", "erro");
                    notificarStatus();
                }
            }
        };

        pc.addEventListener("iceconnectionstatechange", atualizarEstadoIce);
        pc.addEventListener("connectionstatechange", atualizarEstadoIce);

        await pc.setRemoteDescription({ type: "offer", sdp: pacote.sdp });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const candidatos = await coleta.aguardar();

        let sdpFinal = mesclarCandidatosNoSdp(pc.localDescription.sdp, candidatos);
        sdpFinal = injetarIpsLocaisNoSdp(sdpFinal, ipsExtras);
        const resumoCandidatos = resumirCandidatosSdp(sdpFinal);

        const resposta = {
            v: 1,
            t: "answer",
            peerId: pacote.peerId,
            sdp: sdpFinal,
            meta: { jogador: meuNome, pjControladoId }
        };
        const codigoResposta = await ns.signaling.compactarPacoteSinal(resposta);

        iniciarWatchdogConexao(info, { rotulo: "O Mestre" });
        emitirEvento(
            "resposta_gerada",
            `Resposta gerada (${formatarResumoCandidatos(resumoCandidatos)}). Envie este código ao Mestre para abrir o canal.`,
            "aguardando"
        );
        notificarStatus();
        return { codigoResposta, metaHost: pacote.meta || {}, resumoCandidatos };
    }

    function desconectarTudo() {
        conexoesHost.forEach(info => {
            limparWatchdog(info);
            try { info.dc?.close(); } catch (_e) { /* ignore */ }
            try { info.pc?.close(); } catch (_e) { /* ignore */ }
        });
        conexoesHost.clear();

        if (conexaoPeer) {
            limparWatchdog(conexaoPeer);
            try { conexaoPeer.dc?.close(); } catch (_e) { /* ignore */ }
            try { conexaoPeer.pc?.close(); } catch (_e) { /* ignore */ }
            conexaoPeer = null;
        }

        buffersChunks.clear();
        papel = "offline";
        notificarStatus();
    }

    function solicitarResync() {
        if (papel === "peer" && conexaoPeer?.dc?.readyState === "open") {
            return enviarJsonPeloCanal(conexaoPeer.dc, { tipo: "REQUEST_SYNC" });
        }
        return false;
    }

    ns.webrtc = {
        configurar,
        obterInfoRede,
        emitirPatch,
        enviarEventoCliente,
        transmitirFullSync,
        solicitarResync,
        aplicarPatchNoEstado,
        atualizarPjControlado,
        iniciarHostCriarOferta,
        hostFinalizarPareamento,
        hostRemoverPeer,
        aceitarOfertaGerarResposta,
        desconectarTudo,
        // Helpers expostos para diagnóstico/testes
        injetarIpsLocaisNoSdp,
        resumirCandidatosSdp
    };

})(window.TWDCampanha);
