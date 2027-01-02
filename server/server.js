/* =====================================
   SERVIDOR LOCAL LAN (NODE.JS — HTTP + WEBSOCKET)
   Gerenciador de Campanha The Walking Dead Universe RPG
   - Porta padrão: 3000 (configurável via PORT=XXXX)
   - Serve arquivos estáticos da raiz do projeto
   - Usa "ws" e "qrcode" se instalados; possui fallback nativo RFC 6455
     para funcionar imediatamente com `node server/server.js` mesmo sem npm install.
   - Sala de Espera com aprovação em 1 clique pelo Mestre
   - Persistência automática em server/storage/campanha.json
   - Sanitização REAL de payload via ../js/core/permissions.js
===================================== */

"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const permissions = require(path.join(__dirname, "..", "js", "core", "permissions.js"));

let WsLib = null;
let QrLib = null;
try { WsLib = require("ws"); } catch (_e) { /* usa fallback RFC 6455 nativo */ }
try { QrLib = require("qrcode"); } catch (_e) { /* QR terminal opcional */ }

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.resolve(__dirname, "..");
const STORAGE_DIR = path.join(__dirname, "storage");
const STORAGE_FILE = path.join(STORAGE_DIR, "campanha.json");
const BACKUPS_DIR = path.join(STORAGE_DIR, "backups");
const MAX_BACKUPS_ARQUIVOS = 10;
const INTERVALO_BACKUP_MS = 5 * 60 * 1000;
let ultimoBackupMs = 0;
const UPLOADS_DIR = path.join(__dirname, "uploads");
const UPLOAD_CATEGORIAS = ["cenarios", "pnjs", "audio", "itens"];
const UPLOAD_MIMES_IMAGEM = {
    "image/webp": ".webp",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/gif": ".gif"
};
const UPLOAD_MIMES_AUDIO = {
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/webm": ".webm",
    "audio/aac": ".aac",
    "audio/flac": ".flac",
    "audio/x-flac": ".flac",
    "audio/opus": ".ogg",
    "video/webm": ".webm"
};
const EXTENSOES_IMAGEM = new Set([".webp", ".png", ".jpg", ".jpeg", ".gif"]);
const EXTENSOES_AUDIO = new Set([".mp3", ".ogg", ".wav", ".m4a", ".webm", ".aac", ".flac", ".opus"]);
const gmUploadToken = crypto.randomBytes(16).toString("hex");

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".opus": "audio/ogg"
};

function garantirDiretorioStorage() {
    if (!fs.existsSync(STORAGE_DIR)) {
        fs.mkdirSync(STORAGE_DIR, { recursive: true });
    }
}

function garantirDiretoriosUploads() {
    UPLOAD_CATEGORIAS.forEach(cat => {
        const dir = path.join(UPLOADS_DIR, cat);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    });
}
garantirDiretoriosUploads();

function coletarUrlsUploadsReferenciados(camp) {
    const refs = new Set();
    const rx = /\/uploads\/(cenarios|pnjs|audio|itens)\/([a-zA-Z0-9._-]+)/g;
    const visitados = new WeakSet();
    const visitar = (val) => {
        if (typeof val === "string") {
            let m;
            rx.lastIndex = 0;
            while ((m = rx.exec(val)) !== null) {
                refs.add(`/uploads/${m[1]}/${m[2]}`);
            }
            return;
        }
        if (!val || typeof val !== "object") return;
        if (visitados.has(val)) return;
        visitados.add(val);
        if (Array.isArray(val)) {
            for (let i = 0; i < val.length; i++) visitar(val[i]);
        } else {
            for (const k of Object.keys(val)) visitar(val[k]);
        }
    };
    if (camp) visitar(camp);
    return refs;
}

function listarArquivosOrfaosUploads(camp) {
    const refs = coletarUrlsUploadsReferenciados(camp);
    const orfaos = [];
    for (const cat of UPLOAD_CATEGORIAS) {
        const dir = path.join(UPLOADS_DIR, cat);
        if (!fs.existsSync(dir)) continue;
        let arquivos = [];
        try { arquivos = fs.readdirSync(dir); } catch (_e) { continue; }
        for (const arquivo of arquivos) {
            if (!arquivo || arquivo === ".gitkeep") continue;
            const caminhoAbs = path.resolve(dir, arquivo);
            if (!caminhoAbs.startsWith(UPLOADS_DIR)) continue;
            let st;
            try { st = fs.statSync(caminhoAbs); } catch (_e) { continue; }
            if (!st.isFile()) continue;
            const url = `/uploads/${cat}/${arquivo}`;
            if (!refs.has(url)) {
                orfaos.push({ categoria: cat, arquivo, url, caminhoAbs, tamanho: st.size });
            }
        }
    }
    return orfaos;
}

function carregarCampanhaDisco() {
    try {
        if (fs.existsSync(STORAGE_FILE)) {
            const raw = fs.readFileSync(STORAGE_FILE, "utf8");
            const obj = JSON.parse(raw);
            if (obj && typeof obj === "object" && obj.refugio && obj.viagens) {
                return obj;
            }
        }
    } catch (err) {
        console.warn("[LAN] Falha ao ler campanha.json:", err.message);
    }
    return null;
}

function criarBackupRotativoDisco() {
    const agora = Date.now();
    if (agora - ultimoBackupMs < INTERVALO_BACKUP_MS) return;
    if (!fs.existsSync(STORAGE_FILE)) return;
    try {
        if (!fs.existsSync(BACKUPS_DIR)) {
            fs.mkdirSync(BACKUPS_DIR, { recursive: true });
        }
        const d = new Date(agora);
        const p2 = (n) => String(n).padStart(2, "0");
        const carimbo = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
        const dest = path.join(BACKUPS_DIR, `campanha-${carimbo}.json`);
        fs.copyFileSync(STORAGE_FILE, dest);
        ultimoBackupMs = agora;

        const arqs = fs.readdirSync(BACKUPS_DIR)
            .filter(f => /^campanha-\d{8}-\d{6}\.json$/.test(f))
            .sort();
        while (arqs.length > MAX_BACKUPS_ARQUIVOS) {
            const velho = arqs.shift();
            try { fs.unlinkSync(path.join(BACKUPS_DIR, velho)); } catch (_e) { /* ignore */ }
        }
    } catch (err) {
        console.warn("[LAN] Falha ao criar backup rotativo:", err.message);
    }
}

function salvarCampanhaDisco(camp) {
    if (!camp || typeof camp !== "object") return;
    try {
        garantirDiretorioStorage();
        criarBackupRotativoDisco();
        camp.atualizadoEm = new Date().toISOString();
        const tmp = STORAGE_FILE + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify(camp, null, 2), "utf8");
        fs.renameSync(tmp, STORAGE_FILE);
    } catch (err) {
        console.warn("[LAN] Falha ao gravar campanha.json:", err.message);
    }
}

function detectarIpsLocais() {
    const ips = [];
    const ifaces = os.networkInterfaces();
    for (const nome of Object.keys(ifaces)) {
        for (const info of ifaces[nome] || []) {
            if (info.family === "IPv4" && !info.internal && !info.address.startsWith("169.254.")) {
                if (!ips.includes(info.address)) ips.push(info.address);
            }
        }
    }
    return ips;
}

function campanhaEhPadraoVazia(camp) {
    if (!camp) return true;
    const semPjs = !Array.isArray(camp.personagens) || camp.personagens.length === 0;
    const semItens = !Array.isArray(camp.refugio?.itensRefugio) || camp.refugio.itensRefugio.length === 0;
    const semRegs = !Array.isArray(camp.viagens?.registros) || camp.viagens.registros.length === 0;
    const semPnjs = !Array.isArray(camp.refugio?.pnjs) || camp.refugio.pnjs.length === 0;
    return semPjs && semItens && semRegs && semPnjs && (camp.diaAtual || 1) === 1;
}

/* -----------------------------
   Estado Global da Sala LAN
----------------------------- */

let campanhaMestre = carregarCampanhaDisco();
let socketMestre = null;

// Map<playerId, { playerId, nome, pjSolicitadoId, socket, solicitadoEm }>
const salaEspera = new Map();
// Map<playerId, { playerId, nome, pjVinculadoId, socket, conectado }>
const jogadoresAprovados = new Map();
// Telas secundárias (TV / Segunda Tela somente leitura, sem segredos)
const telasConectadas = new Set();
// Map<socket, { role: "gm"|"lobby"|"player"|"display", playerId: string }>
const metaPorSocket = new WeakMap();

function listarSalaEspera() {
    return Array.from(salaEspera.values()).map(p => ({
        playerId: p.playerId,
        nome: p.nome,
        pjSolicitadoId: p.pjSolicitadoId || "",
        solicitadoEm: p.solicitadoEm
    }));
}

function listarJogadores() {
    return Array.from(jogadoresAprovados.values()).map(j => ({
        playerId: j.playerId,
        nome: j.nome,
        pjVinculadoId: j.pjVinculadoId || "",
        conectado: Boolean(j.socket && j.socket.aberto)
    }));
}

function enviarJson(sock, obj) {
    if (!sock || !sock.aberto) return false;
    try {
        sock.enviarTexto(JSON.stringify(obj));
        return true;
    } catch (_err) {
        return false;
    }
}

function notificarMestreLista() {
    enviarJson(socketMestre, {
        tipo: "WAITING_ROOM_UPDATE",
        salaEspera: listarSalaEspera(),
        jogadores: listarJogadores()
    });
}

function listarPjsPublicos() {
    if (!campanhaMestre || !Array.isArray(campanhaMestre.personagens)) return [];
    return campanhaMestre.personagens
        .filter(pj => permissions.personagemElegivelParaJogador(pj, campanhaMestre))
        .map(pj => ({
            id: pj.id,
            nome: pj.identificacao?.nome || "Sem nome",
            arquetipo: pj.identificacao?.arquetipo || ""
        }));
}

function aplicarPatchMestre(patch) {
    if (!campanhaMestre || !patch || !patch.entidade) return false;
    const { entidade, id, caminho, valor } = patch;
    const cam = String(caminho || "*");

    const defCaminho = (alvo, pathStr, val) => {
        const partes = String(pathStr || "").split(".").filter(Boolean);
        if (!partes.length) return false;
        let cur = alvo;
        for (let i = 0; i < partes.length - 1; i++) {
            const p = partes[i];
            if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== "object") {
                cur[p] = /^\d+$/.test(partes[i + 1]) ? [] : {};
            }
            cur = cur[p];
        }
        cur[partes[partes.length - 1]] = val;
        return true;
    };

    if (entidade === "campanha") {
        if (cam === "*") Object.assign(campanhaMestre, valor);
        else defCaminho(campanhaMestre, cam, valor);
        return true;
    }
    if (entidade === "notasMestre") {
        if (!campanhaMestre.notasMestre) campanhaMestre.notasMestre = {};
        if (cam === "*") campanhaMestre.notasMestre = valor;
        else defCaminho(campanhaMestre.notasMestre, cam, valor);
        return true;
    }
    if (entidade === "refugiosExternos") {
        if (cam === "*") campanhaMestre.refugiosExternos = Array.isArray(valor) ? valor : [];
        else {
            if (!Array.isArray(campanhaMestre.refugiosExternos)) campanhaMestre.refugiosExternos = [];
            defCaminho(campanhaMestre.refugiosExternos, cam, valor);
        }
        return true;
    }
    if (entidade === "personagem") {
        if (!Array.isArray(campanhaMestre.personagens)) campanhaMestre.personagens = [];
        const idx = campanhaMestre.personagens.findIndex(p => p.id === id);
        if (cam === "__ADD__") {
            if (idx >= 0) campanhaMestre.personagens[idx] = valor;
            else campanhaMestre.personagens.push(valor);
            return true;
        }
        if (cam === "__DELETE__") {
            if (idx >= 0) campanhaMestre.personagens.splice(idx, 1);
            return true;
        }
        if (idx < 0) return false;
        if (cam === "*") campanhaMestre.personagens[idx] = valor;
        else defCaminho(campanhaMestre.personagens[idx], cam, valor);
        return true;
    }
    if (entidade === "refugio") {
        if (!campanhaMestre.refugio) campanhaMestre.refugio = {};
        if (cam === "*") campanhaMestre.refugio = valor;
        else defCaminho(campanhaMestre.refugio, cam, valor);
        return true;
    }
    if (entidade === "viagens") {
        if (!campanhaMestre.viagens) campanhaMestre.viagens = {};
        if (cam === "*") campanhaMestre.viagens = valor;
        else defCaminho(campanhaMestre.viagens, cam, valor);
        return true;
    }
    return false;
}

function retransmitirPatchSanitizado(patch, excluirPlayerId = "") {
    if (!campanhaMestre) return;
    jogadoresAprovados.forEach((jog, pid) => {
        if (pid === excluirPlayerId || !jog.socket || !jog.socket.aberto) return;
        const limpo = permissions.sanitizarPatchParaJogador(patch, campanhaMestre, jog.pjVinculadoId, pid);
        if (limpo) enviarJson(jog.socket, limpo);
    });
    if (telasConectadas.size > 0) {
        const limpoTela = permissions.sanitizarPatchParaJogador(patch, campanhaMestre, "", "__display__");
        if (limpoTela) {
            telasConectadas.forEach(telaSock => {
                if (telaSock && telaSock.aberto) enviarJson(telaSock, limpoTela);
            });
        }
    }
}

/* -----------------------------
   Relógio em Horas & Timer Proporcional no Servidor
----------------------------- */

function formatarHoraMin(min) {
    const m = ((Math.floor(Number(min) || 0) % 1440) + 1440) % 1440;
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    return `${hh}:${mm}`;
}

function avancarDiasProjetosRefugio(camp, diasPassados) {
    if (!camp || diasPassados <= 0 || !camp.refugio || !Array.isArray(camp.refugio.projetosAtuais)) return [];
    const concluidos = [];
    camp.refugio.projetosAtuais.forEach(p => {
        if (!p) return;
        const antes = parseInt(p.diasRestantes, 10) || 0;
        p.diasRestantes = Math.max(0, antes - diasPassados);
        if (antes > 0 && p.diasRestantes === 0) {
            concluidos.push(p.nome || "Projeto sem nome");
        }
    });
    return concluidos;
}

function avancarRecuperacaoLesoesServidor(camp, deltaMin) {
    const pjsAlterados = [];
    let concluiuAlguma = false;
    if (!camp || deltaMin <= 0 || !Array.isArray(camp.personagens)) {
        return { pjsAlterados, concluiuAlguma };
    }
    const estimarLimite = (limStr) => {
        const s = String(limStr || "");
        if (/minuto/i.test(s)) return 10;
        if (/hora/i.test(s)) return 240;
        if (/dia/i.test(s)) return 2880;
        return 0;
    };
    const formatarLim = (minutos) => {
        const m = Math.max(0, Math.round(Number(minutos) || 0));
        if (m <= 0) return "PRAZO ESGOTADO";
        if (m < 60) return `${m}min`;
        if (m < 1440) {
            const h = Math.floor(m / 60);
            const remM = m % 60;
            return remM > 0 ? `${h}h ${remM}min` : `${h}h`;
        }
        const dias = Math.floor(m / 1440);
        const remH = Math.floor((m % 1440) / 60);
        return remH > 0 ? `${dias}d ${remH}h` : `${dias}d`;
    };
    const agora = Date.now();
    const horaStr = new Date(agora).toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit" });
    const pushLogVida = (texto) => {
        if (!Array.isArray(camp.historicoSessao)) camp.historicoSessao = [];
        camp.historicoSessao.push({
            id: "log-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
            timestamp: agora,
            hora: horaStr,
            dia: camp.diaAtual || 1,
            categoria: "vida",
            autor: "Sistema",
            texto,
            destaque: true,
            visibilidade: "todos"
        });
        if (camp.historicoSessao.length > 150) {
            camp.historicoSessao.splice(0, camp.historicoSessao.length - 150);
        }
    };
    camp.personagens.forEach(pj => {
        const lista = pj?.vida?.lesoesAtivas;
        if (!Array.isArray(lista) || lista.length === 0) return;
        let mudou = false;
        const nomePj = pj.identificacao?.nome || "PJ";
        lista.forEach(les => {
            if (!les || les.morteImediata) return;
            if (les.letal && !les.estabilizada) {
                const baseLim = Number.isFinite(Number(les.minutosLimiteRestantes))
                    ? Number(les.minutosLimiteRestantes)
                    : estimarLimite(les.limite);
                if (baseLim <= 0) return;
                const antesLim = baseLim;
                les.minutosLimiteRestantes = Math.max(0, baseLim - deltaMin);
                if (les.minutosLimiteRestantes !== antesLim) mudou = true;
                const limiarUrg = /minuto/i.test(String(les.limite || "")) ? 5 : 60;
                if (les.minutosLimiteRestantes > 0 && les.minutosLimiteRestantes <= limiarUrg && !les.alertaFatalEmitido) {
                    les.alertaFatalEmitido = true;
                    mudou = true;
                    concluiuAlguma = true;
                    pushLogVida(`ALERTA FATAL: ${nomePj} tem ${formatarLim(les.minutosLimiteRestantes)} para estabilizar "${les.nome}"!`);
                }
                if (antesLim > 0 && les.minutosLimiteRestantes === 0) {
                    pj.vida.morto = true;
                    mudou = true;
                    concluiuAlguma = true;
                    pushLogVida(`ÓBITO: ${nomePj} morreu por "${les.nome}" (prazo fatal esgotado)!`);
                }
                return;
            }
            if (!(Number(les.minutosRestantes) > 0)) return;
            const antes = Number(les.minutosRestantes) || 0;
            les.minutosRestantes = Math.max(0, antes - deltaMin);
            if (les.minutosRestantes !== antes) mudou = true;
            if (antes > 0 && les.minutosRestantes === 0) {
                concluiuAlguma = true;
                pushLogVida(`Lesão "${les.nome}" de ${nomePj} completou o tempo de recuperação (pronta para cura)!`);
            }
        });
        if (mudou) pjsAlterados.push(pj);
    });
    return { pjsAlterados, concluiuAlguma };
}

function emitirPatchesLesoesServidor(pjsAlterados, concluiuAlguma) {
    const ts = Date.now();
    pjsAlterados.forEach(pj => {
        const patch = {
            tipo: "PATCH",
            entidade: "personagem",
            id: pj.id,
            caminho: "vida",
            valor: pj.vida,
            timestamp: ts
        };
        retransmitirPatchSanitizado(patch, "");
        if (socketMestre && socketMestre.aberto) {
            enviarJson(socketMestre, patch);
        }
    });
    if (concluiuAlguma && campanhaMestre) {
        const patchLog = {
            tipo: "PATCH",
            entidade: "campanha",
            id: "",
            caminho: "historicoSessao",
            valor: campanhaMestre.historicoSessao || [],
            timestamp: ts
        };
        retransmitirPatchSanitizado(patchLog, "");
        if (socketMestre && socketMestre.aberto) {
            enviarJson(socketMestre, patchLog);
        }
    }
}

function calcularEstadoTimerServidor(camp, agoraMs = Date.now()) {
    const t = camp?.timerProporcional;
    if (!t || !t.ativo) return null;
    const duracao = Math.max(1, Number(t.duracaoRealSegundos) || 600);
    const decorrido = t.pausado
        ? Math.max(0, Number(t.tempoDecorridoBaseSeg) || 0)
        : Math.max(0, (Number(t.tempoDecorridoBaseSeg) || 0) + (agoraMs - (Number(t.retomadoEmMs) || agoraMs)) / 1000);
    const progresso = Math.max(0, Math.min(1, decorrido / duracao));
    const restante = Math.max(0, duracao - decorrido);

    const totalInicial = (Math.max(1, parseInt(t.diaInicial, 10) || 1) - 1) * 1440 + (parseInt(t.minutoInicial, 10) || 0);
    const totalAlvo = (Math.max(1, parseInt(t.diaAlvo, 10) || 1) - 1) * 1440 + (parseInt(t.minutoAlvo, 10) || 0);
    const totalAtual = Math.round(totalInicial + (totalAlvo - totalInicial) * progresso);
    const novoDia = Math.max(1, Math.floor(totalAtual / 1440) + 1);
    const novoMin = ((totalAtual % 1440) + 1440) % 1440;

    return { decorrido, progresso, restante, novoDia, novoMin };
}

function transmitirParaTodos(obj) {
    if (socketMestre && socketMestre.aberto) {
        enviarJson(socketMestre, obj);
    }
    jogadoresAprovados.forEach((jog) => {
        if (jog.socket && jog.socket.aberto) {
            enviarJson(jog.socket, obj);
        }
    });
    telasConectadas.forEach((telaSock) => {
        if (telaSock && telaSock.aberto) {
            enviarJson(telaSock, obj);
        }
    });
}

function tickTimerServidor() {
    if (!campanhaMestre || !campanhaMestre.timerProporcional?.ativo || campanhaMestre.timerProporcional.pausado) return;
    const t = campanhaMestre.timerProporcional;
    const calc = calcularEstadoTimerServidor(campanhaMestre, Date.now());
    if (!calc) return;

    const diaAnterior = Math.max(1, parseInt(campanhaMestre.diaAtual, 10) || 1);
    const minAnterior = Number.isFinite(Number(campanhaMestre.horaMinutos))
        ? Math.max(0, Math.min(1439, Math.floor(Number(campanhaMestre.horaMinutos))))
        : 480;
    const totalAntes = (diaAnterior - 1) * 1440 + minAnterior;
    const totalDepois = (calc.novoDia - 1) * 1440 + calc.novoMin;
    const deltaMin = Math.max(0, totalDepois - totalAntes);

    let concluidos = [];
    if (calc.novoDia > diaAnterior) {
        concluidos = avancarDiasProjetosRefugio(campanhaMestre, calc.novoDia - diaAnterior);
    }
    campanhaMestre.diaAtual = calc.novoDia;
    campanhaMestre.horaMinutos = calc.novoMin;
    t.restanteRealSegundos = Math.ceil(calc.restante);

    const resLes = deltaMin > 0
        ? avancarRecuperacaoLesoesServidor(campanhaMestre, deltaMin)
        : { pjsAlterados: [], concluiuAlguma: false };

    if (calc.restante <= 0) {
        t.ativo = false;
        t.pausado = false;
        t.restanteRealSegundos = 0;
        t.concluidoEm = Date.now();
        const diaAlvoFinal = Math.max(1, parseInt(t.diaAlvo, 10) || diaAnterior);
        const minAlvoFinal = Math.max(0, Math.min(1439, parseInt(t.minutoAlvo, 10) || 0));
        const totalFinalAntes = (campanhaMestre.diaAtual - 1) * 1440 + campanhaMestre.horaMinutos;
        const totalFinalAlvo = (diaAlvoFinal - 1) * 1440 + minAlvoFinal;
        if (diaAlvoFinal > campanhaMestre.diaAtual) {
            concluidos.push(...avancarDiasProjetosRefugio(campanhaMestre, diaAlvoFinal - campanhaMestre.diaAtual));
        }
        campanhaMestre.diaAtual = diaAlvoFinal;
        campanhaMestre.horaMinutos = minAlvoFinal;
        if (totalFinalAlvo > totalFinalAntes) {
            avancarRecuperacaoLesoesServidor(campanhaMestre, totalFinalAlvo - totalFinalAntes);
        }

        if (!Array.isArray(campanhaMestre.historicoSessao)) campanhaMestre.historicoSessao = [];
        const agora = Date.now();
        campanhaMestre.historicoSessao.push({
            id: "log-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
            timestamp: agora,
            hora: new Date(agora).toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit" }),
            dia: campanhaMestre.diaAtual,
            categoria: "timer",
            autor: "Sistema",
            texto: `Timer finalizado: "${t.tituloEvento || "Evento"}" (Dia ${campanhaMestre.diaAtual} - ${formatarHoraMin(campanhaMestre.horaMinutos)})` +
                (concluidos.length ? ` • Projeto(s) pronto(s): ${concluidos.join(", ")}` : ""),
            destaque: true,
            visibilidade: "todos"
        });
        if (campanhaMestre.historicoSessao.length > 150) {
            campanhaMestre.historicoSessao.splice(0, campanhaMestre.historicoSessao.length - 150);
        }
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_FINISHED",
            tituloEvento: t.tituloEvento || "Evento",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            tocarAlertaSonoro: t.tocarAlertaSonoro !== false,
            alertaSomId: String(t.alertaSomId || "bipe"),
            projetosProntos: concluidos,
            timerProporcional: t
        });
        sincronizarTodos();
        return;
    }

    if (resLes.pjsAlterados.length > 0) {
        emitirPatchesLesoesServidor(resLes.pjsAlterados, resLes.concluiuAlguma);
        if (resLes.concluiuAlguma) salvarCampanhaDisco(campanhaMestre);
    }

    if (calc.novoDia > diaAnterior) {
        salvarCampanhaDisco(campanhaMestre);
        retransmitirPatchSanitizado({
            tipo: "PATCH",
            entidade: "refugio",
            id: "",
            caminho: "projetosAtuais",
            valor: campanhaMestre.refugio?.projetosAtuais || [],
            timestamp: Date.now()
        }, "");
        if (socketMestre && socketMestre.aberto) {
            enviarJson(socketMestre, {
                tipo: "PATCH",
                entidade: "refugio",
                id: "",
                caminho: "projetosAtuais",
                valor: campanhaMestre.refugio?.projetosAtuais || [],
                timestamp: Date.now()
            });
        }
    }

    transmitirParaTodos({
        tipo: "TIMER_TICK",
        diaAtual: campanhaMestre.diaAtual,
        horaMinutos: campanhaMestre.horaMinutos,
        timerProporcional: t,
        cruzouMeiaNoite: calc.novoDia > diaAnterior,
        projetosProntos: concluidos
    });
}

setInterval(tickTimerServidor, 1000);

function sincronizarTodos() {
    if (socketMestre && socketMestre.aberto && campanhaMestre) {
        enviarJson(socketMestre, { tipo: "FULL_SYNC", campanha: campanhaMestre, timestamp: Date.now() });
    }
    jogadoresAprovados.forEach((jog, pid) => {
        if (jog.socket && jog.socket.aberto && campanhaMestre) {
            enviarJson(jog.socket, {
                tipo: "FULL_SYNC",
                pjVinculadoId: jog.pjVinculadoId || "",
                campanha: permissions.sanitizarEstadoParaJogador(campanhaMestre, jog.pjVinculadoId, pid),
                timestamp: Date.now()
            });
        }
    });
    if (telasConectadas.size > 0 && campanhaMestre) {
        const payloadTela = permissions.sanitizarEstadoParaJogador(campanhaMestre, "", "__display__");
        telasConectadas.forEach((telaSock) => {
            if (telaSock && telaSock.aberto) {
                enviarJson(telaSock, {
                    tipo: "FULL_SYNC",
                    campanha: payloadTela,
                    timestamp: Date.now()
                });
            }
        });
    }
}

function processarMensagem(sock, rawTexto) {
    let msg;
    try {
        msg = JSON.parse(rawTexto);
    } catch (_err) {
        return;
    }
    if (!msg || typeof msg !== "object") return;

    const ips = detectarIpsLocais();
    const meta = metaPorSocket.get(sock) || { role: "lobby", playerId: "" };

    if (msg.tipo === "DISPLAY_HELLO") {
        metaPorSocket.set(sock, { role: "display", playerId: "__display__" });
        telasConectadas.add(sock);
        enviarJson(sock, {
            tipo: "FULL_SYNC",
            campanha: campanhaMestre ? permissions.sanitizarEstadoParaJogador(campanhaMestre, "", "__display__") : null,
            timestamp: Date.now()
        });
        return;
    }

    if (meta.role === "display") {
        // Segunda Tela é estritamente somente leitura
        return;
    }

    if (msg.tipo === "GM_AUTH") {
        meta.role = "gm";
        meta.playerId = "gm";
        metaPorSocket.set(sock, meta);
        socketMestre = sock;

        const doDisco = Boolean(campanhaMestre);
        let usouDisco = false;
        if (msg.preferirDisco && campanhaMestre) {
            usouDisco = true;
        } else if (msg.campanha && typeof msg.campanha === "object") {
            const mesmaCampanha = campanhaMestre && campanhaMestre.campanhaId && msg.campanha.campanhaId && campanhaMestre.campanhaId === msg.campanha.campanhaId;
            const tsDisco = campanhaMestre ? (Date.parse(campanhaMestre.atualizadoEm || "") || 0) : 0;
            const tsEnv = Date.parse(msg.campanha.atualizadoEm || "") || 0;
            if (!campanhaMestre || (!campanhaEhPadraoVazia(msg.campanha) && !(mesmaCampanha && tsDisco > tsEnv))) {
                campanhaMestre = msg.campanha;
                salvarCampanhaDisco(campanhaMestre);
            } else if (mesmaCampanha && tsDisco > tsEnv) {
                usouDisco = true;
            }
        }

        enviarJson(sock, {
            tipo: "GM_READY",
            ips,
            port: PORT,
            gmUploadToken,
            urlJogadores: ips.length > 0 ? `http://${ips[0]}:${PORT}/?entrar=lan` : `http://localhost:${PORT}/?entrar=lan`,
            usouDisco: usouDisco || (doDisco && (!msg.campanha || campanhaEhPadraoVazia(msg.campanha))),
            campanha: campanhaMestre,
            salaEspera: listarSalaEspera(),
            jogadores: listarJogadores()
        });
        return;
    }

    if (msg.tipo === "LOBBY_HELLO") {
        const pid = String(msg.playerId || "").slice(0, 64);
        meta.playerId = pid;
        metaPorSocket.set(sock, meta);

        // Reconexão automática transparente para jogador já aprovado (ex: celular reacendeu)
        if (pid && jogadoresAprovados.has(pid)) {
            const jog = jogadoresAprovados.get(pid);
            jog.socket = sock;
            jog.conectado = true;
            meta.role = "player";
            metaPorSocket.set(sock, meta);
            enviarJson(sock, {
                tipo: "JOIN_APPROVED",
                playerId: pid,
                nome: jog.nome,
                pjVinculadoId: jog.pjVinculadoId || "",
                campanha: campanhaMestre ? permissions.sanitizarEstadoParaJogador(campanhaMestre, jog.pjVinculadoId, pid) : null
            });
            notificarMestreLista();
            return;
        }

        enviarJson(sock, {
            tipo: "LOBBY_INFO",
            nomeCampanha: campanhaMestre?.nomeCampanha || "Campanha TWD RPG",
            pjsDisponiveis: listarPjsPublicos(),
            aguardandoAprovacao: Boolean(pid && salaEspera.has(pid))
        });
        return;
    }

    if (msg.tipo === "JOIN_REQUEST") {
        const pid = String(msg.playerId || "jog-" + Date.now().toString(36)).slice(0, 64);
        const nome = String(msg.nome || "Jogador").trim().slice(0, 40) || "Jogador";
        let pjSol = String(msg.pjSolicitadoId || "");
        if (pjSol && campanhaMestre) {
            const pjObj = (campanhaMestre.personagens || []).find(p => p && p.id === pjSol);
            if (!pjObj || !permissions.personagemElegivelParaJogador(pjObj, campanhaMestre)) pjSol = "";
        }
        meta.role = "lobby";
        meta.playerId = pid;
        metaPorSocket.set(sock, meta);

        if (jogadoresAprovados.has(pid)) {
            const jog = jogadoresAprovados.get(pid);
            jog.socket = sock;
            jog.nome = nome;
            jog.conectado = true;
            const pjAtual = jog.pjVinculadoId || "";
            if (!msg.forcarSalaEspera && (pjAtual || !pjSol)) {
                meta.role = "player";
                metaPorSocket.set(sock, meta);
                enviarJson(sock, {
                    tipo: "JOIN_APPROVED",
                    playerId: pid,
                    nome: jog.nome,
                    pjVinculadoId: pjAtual,
                    campanha: campanhaMestre ? permissions.sanitizarEstadoParaJogador(campanhaMestre, pjAtual, pid) : null
                });
                notificarMestreLista();
                return;
            }
            jogadoresAprovados.delete(pid);
        }

        salaEspera.set(pid, {
            playerId: pid,
            nome,
            pjSolicitadoId: pjSol,
            socket: sock,
            solicitadoEm: Date.now()
        });
        enviarJson(sock, { tipo: "JOIN_WAITING", playerId: pid, nome });
        notificarMestreLista();
        return;
    }

    if (msg.tipo === "GM_APPROVE" && meta.role === "gm") {
        const pid = String(msg.playerId || "");
        const pjId = String(msg.pjVinculadoId || "");
        if (msg.campanha && typeof msg.campanha === "object") {
            campanhaMestre = msg.campanha;
            salvarCampanhaDisco(campanhaMestre);
        }
        const pendente = salaEspera.get(pid);
        if (!pendente) return;

        salaEspera.delete(pid);
        const reg = {
            playerId: pid,
            nome: pendente.nome,
            pjVinculadoId: pjId,
            socket: pendente.socket,
            conectado: Boolean(pendente.socket && pendente.socket.aberto)
        };
        jogadoresAprovados.set(pid, reg);
        if (pendente.socket) {
            metaPorSocket.set(pendente.socket, { role: "player", playerId: pid });
            enviarJson(pendente.socket, {
                tipo: "JOIN_APPROVED",
                playerId: pid,
                nome: reg.nome,
                pjVinculadoId: pjId,
                campanha: campanhaMestre ? permissions.sanitizarEstadoParaJogador(campanhaMestre, pjId, pid) : null
            });
        }
        notificarMestreLista();
        return;
    }

    if (msg.tipo === "GM_REJECT" && meta.role === "gm") {
        const pid = String(msg.playerId || "");
        const pendente = salaEspera.get(pid);
        salaEspera.delete(pid);
        if (pendente?.socket) {
            enviarJson(pendente.socket, { tipo: "JOIN_REJECTED", motivo: "O Mestre recusou o pedido de entrada." });
        }
        notificarMestreLista();
        return;
    }

    if (msg.tipo === "GM_SET_PJ" && meta.role === "gm") {
        const pid = String(msg.playerId || "");
        const pjId = String(msg.pjVinculadoId || "");
        if (msg.campanha && typeof msg.campanha === "object") {
            campanhaMestre = msg.campanha;
            salvarCampanhaDisco(campanhaMestre);
        }
        const jog = jogadoresAprovados.get(pid);
        if (jog) {
            jog.pjVinculadoId = pjId;
            enviarJson(jog.socket, {
                tipo: "FULL_SYNC",
                pjVinculadoId: pjId,
                campanha: campanhaMestre ? permissions.sanitizarEstadoParaJogador(campanhaMestre, pjId, pid) : null,
                timestamp: Date.now()
            });
            notificarMestreLista();
        }
        return;
    }

    if (msg.tipo === "GM_KICK" && meta.role === "gm") {
        const pid = String(msg.playerId || "");
        const jog = jogadoresAprovados.get(pid);
        jogadoresAprovados.delete(pid);
        if (jog?.socket) {
            enviarJson(jog.socket, { tipo: "KICKED", motivo: "Você foi desconectado da mesa pelo Mestre." });
            try { jog.socket.fechar(); } catch (_e) { /* ignore */ }
        }
        notificarMestreLista();
        return;
    }

    if (msg.tipo === "TIMER_START" && meta.role === "gm" && campanhaMestre) {
        const agora = Date.now();
        const diaAtual = Math.max(1, parseInt(msg.diaInicial ?? campanhaMestre.diaAtual, 10) || 1);
        const minAtual = Math.max(0, Math.min(1439, parseInt(msg.minutoInicial ?? campanhaMestre.horaMinutos ?? 480, 10) || 0));
        let diaAlvo = Math.max(1, parseInt(msg.diaAlvo, 10) || diaAtual);
        const minAlvo = Math.max(0, Math.min(1439, parseInt(msg.minutoAlvo, 10) || 0));
        const totalIni = (diaAtual - 1) * 1440 + minAtual;
        const totalAlvo = (diaAlvo - 1) * 1440 + minAlvo;
        if (totalAlvo <= totalIni) diaAlvo = diaAtual + 1;
        const duracao = Math.max(1, parseInt(msg.duracaoRealSegundos, 10) || 600);
        campanhaMestre.diaAtual = diaAtual;
        campanhaMestre.horaMinutos = minAtual;
        campanhaMestre.timerProporcional = {
            ativo: true,
            pausado: false,
            tituloEvento: String(msg.tituloEvento || "Contagem Regressiva").trim().slice(0, 80),
            duracaoRealSegundos: duracao,
            restanteRealSegundos: duracao,
            diaInicial: diaAtual,
            minutoInicial: minAtual,
            diaAlvo,
            minutoAlvo: minAlvo,
            tempoDecorridoBaseSeg: 0,
            retomadoEmMs: agora,
            tocarAlertaSonoro: msg.tocarAlertaSonoro !== false,
            alertaSomId: String(msg.alertaSomId || "bipe"),
            concluidoEm: 0
        };
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_TICK",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            timerProporcional: campanhaMestre.timerProporcional
        });
        return;
    }

    if (msg.tipo === "TIMER_PAUSE" && meta.role === "gm" && campanhaMestre?.timerProporcional?.ativo) {
        const calc = calcularEstadoTimerServidor(campanhaMestre, Date.now());
        if (calc) {
            const diaAntes = Math.max(1, parseInt(campanhaMestre.diaAtual, 10) || 1);
            const minAntes = Number.isFinite(Number(campanhaMestre.horaMinutos)) ? Math.max(0, Math.min(1439, Math.floor(Number(campanhaMestre.horaMinutos)))) : 480;
            const deltaMin = Math.max(0, ((calc.novoDia - 1) * 1440 + calc.novoMin) - ((diaAntes - 1) * 1440 + minAntes));
            campanhaMestre.timerProporcional.tempoDecorridoBaseSeg = calc.decorrido;
            campanhaMestre.timerProporcional.restanteRealSegundos = Math.ceil(calc.restante);
            campanhaMestre.diaAtual = calc.novoDia;
            campanhaMestre.horaMinutos = calc.novoMin;
            if (deltaMin > 0) {
                const resLes = avancarRecuperacaoLesoesServidor(campanhaMestre, deltaMin);
                if (resLes.pjsAlterados.length > 0) emitirPatchesLesoesServidor(resLes.pjsAlterados, resLes.concluiuAlguma);
            }
        }
        campanhaMestre.timerProporcional.pausado = true;
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_TICK",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            timerProporcional: campanhaMestre.timerProporcional
        });
        return;
    }

    if (msg.tipo === "TIMER_RESUME" && meta.role === "gm" && campanhaMestre?.timerProporcional?.ativo) {
        campanhaMestre.timerProporcional.pausado = false;
        campanhaMestre.timerProporcional.retomadoEmMs = Date.now();
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_TICK",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            timerProporcional: campanhaMestre.timerProporcional
        });
        return;
    }

    if (msg.tipo === "TIMER_ADD_TIME" && meta.role === "gm" && campanhaMestre?.timerProporcional?.ativo) {
        const extra = Math.max(1, parseInt(msg.segundos, 10) || 60);
        const calc = calcularEstadoTimerServidor(campanhaMestre, Date.now());
        const t = campanhaMestre.timerProporcional;
        if (calc) {
            const diaAntes = Math.max(1, parseInt(campanhaMestre.diaAtual, 10) || 1);
            const minAntes = Number.isFinite(Number(campanhaMestre.horaMinutos)) ? Math.max(0, Math.min(1439, Math.floor(Number(campanhaMestre.horaMinutos)))) : 480;
            const deltaMin = Math.max(0, ((calc.novoDia - 1) * 1440 + calc.novoMin) - ((diaAntes - 1) * 1440 + minAntes));
            t.diaInicial = calc.novoDia;
            t.minutoInicial = calc.novoMin;
            campanhaMestre.diaAtual = calc.novoDia;
            campanhaMestre.horaMinutos = calc.novoMin;
            t.duracaoRealSegundos = Math.max(1, calc.restante + extra);
            t.restanteRealSegundos = Math.ceil(t.duracaoRealSegundos);
            t.tempoDecorridoBaseSeg = 0;
            t.retomadoEmMs = Date.now();
            if (deltaMin > 0) {
                const resLes = avancarRecuperacaoLesoesServidor(campanhaMestre, deltaMin);
                if (resLes.pjsAlterados.length > 0) emitirPatchesLesoesServidor(resLes.pjsAlterados, resLes.concluiuAlguma);
            }
        } else {
            t.duracaoRealSegundos = Math.max(1, (Number(t.duracaoRealSegundos) || 60) + extra);
            t.restanteRealSegundos = Math.ceil((Number(t.restanteRealSegundos) || 0) + extra);
        }
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_TICK",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            timerProporcional: t
        });
        return;
    }

    if (msg.tipo === "TIMER_CANCEL" && meta.role === "gm" && campanhaMestre) {
        if (campanhaMestre.timerProporcional) {
            campanhaMestre.timerProporcional.ativo = false;
            campanhaMestre.timerProporcional.pausado = false;
            campanhaMestre.timerProporcional.restanteRealSegundos = 0;
        }
        salvarCampanhaDisco(campanhaMestre);
        transmitirParaTodos({
            tipo: "TIMER_TICK",
            diaAtual: campanhaMestre.diaAtual,
            horaMinutos: campanhaMestre.horaMinutos,
            timerProporcional: campanhaMestre.timerProporcional
        });
        return;
    }

    if (msg.tipo === "GM_FULL_SYNC" && meta.role === "gm") {
        if (msg.campanha && typeof msg.campanha === "object") {
            campanhaMestre = msg.campanha;
            salvarCampanhaDisco(campanhaMestre);
            jogadoresAprovados.forEach((jog, pidJ) => {
                enviarJson(jog.socket, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: jog.pjVinculadoId || "",
                    campanha: permissions.sanitizarEstadoParaJogador(campanhaMestre, jog.pjVinculadoId, pidJ),
                    timestamp: Date.now()
                });
            });
        }
        return;
    }

    if (msg.tipo === "REQUEST_SYNC") {
        if (meta.role === "gm" && campanhaMestre) {
            enviarJson(sock, { tipo: "FULL_SYNC", campanha: campanhaMestre, timestamp: Date.now() });
        } else if (meta.role === "player" && campanhaMestre) {
            const jog = jogadoresAprovados.get(meta.playerId);
            if (jog) {
                enviarJson(sock, {
                    tipo: "FULL_SYNC",
                    pjVinculadoId: jog.pjVinculadoId || "",
                    campanha: permissions.sanitizarEstadoParaJogador(campanhaMestre, jog.pjVinculadoId, meta.playerId),
                    timestamp: Date.now()
                });
            }
        }
        return;
    }

    if (msg.tipo === "CLIENT_EVENT" && meta.role === "player" && campanhaMestre) {
        const jog = jogadoresAprovados.get(meta.playerId);
        if (!jog) return;
        const resEv = permissions.processarEventoClienteNoHost(
            campanhaMestre,
            msg.acao || "",
            msg.dados || {},
            { playerId: jog.playerId, nome: jog.nome, pjVinculadoId: jog.pjVinculadoId || "" }
        );
        if (resEv.notice) enviarJson(sock, { tipo: "NOTICE", mensagem: resEv.notice });
        if (resEv.sincronizar) {
            campanhaMestre.atualizadoEm = new Date().toISOString();
            salvarCampanhaDisco(campanhaMestre);
            sincronizarTodos();
        }
        return;
    }

    if (msg.tipo === "PATCH") {
        if (!campanhaMestre) return;

        if (meta.role === "gm") {
            if (aplicarPatchMestre(msg)) {
                salvarCampanhaDisco(campanhaMestre);
                retransmitirPatchSanitizado(msg, "");
            }
            return;
        }

        if (meta.role === "player") {
            const jog = jogadoresAprovados.get(meta.playerId);
            if (!jog) return;
            const sessaoJog = { playerId: jog.playerId, nome: jog.nome, pjVinculadoId: jog.pjVinculadoId };
            const check = permissions.validarEscritaJogador(msg, campanhaMestre, sessaoJog);
            if (!check.permitido) {
                enviarJson(sock, { tipo: "ERROR", mensagem: check.motivo });
                return;
            }
            if (msg.entidade === "personagem") {
                const pjAnt = (campanhaMestre.personagens || []).find(p => p.id === msg.id);
                if (pjAnt && permissions.avaliarGovernancaPatchPj) {
                    const govRes = permissions.avaliarGovernancaPatchPj(pjAnt, msg, campanhaMestre.governanca, sessaoJog);
                    if (govRes.interceptado) {
                        const iPj = campanhaMestre.personagens.findIndex(p => p.id === pjAnt.id);
                        campanhaMestre.personagens[iPj] = govRes.pjPermitidoImediato;
                        if (!Array.isArray(campanhaMestre.filaAprovacoes)) campanhaMestre.filaAprovacoes = [];
                        campanhaMestre.filaAprovacoes.push(...govRes.solicitacoes);
                        enviarJson(sock, { tipo: "NOTICE", mensagem: `${govRes.solicitacoes.length} alteração(ões) enviada(s) para aprovação do Mestre.` });
                        salvarCampanhaDisco(campanhaMestre);
                        sincronizarTodos();
                        return;
                    }
                }
            }
            const ok = permissions.mesclarPatchSeguroDoJogador(campanhaMestre, msg, sessaoJog);
            if (ok) {
                salvarCampanhaDisco(campanhaMestre);
                enviarJson(socketMestre, msg);
                retransmitirPatchSanitizado(msg, jog.playerId);
            }
        }
    }
}

function aoDesconectarSocket(sock) {
    const meta = metaPorSocket.get(sock);
    if (!meta) return;
    if (meta.role === "display") {
        telasConectadas.delete(sock);
        return;
    }
    if (meta.role === "gm" && socketMestre === sock) {
        socketMestre = null;
        return;
    }
    if (meta.playerId && jogadoresAprovados.has(meta.playerId)) {
        const jog = jogadoresAprovados.get(meta.playerId);
        if (jog.socket === sock) {
            jog.socket = null;
            jog.conectado = false;
            notificarMestreLista();
        }
    }
    if (meta.playerId && salaEspera.has(meta.playerId)) {
        const p = salaEspera.get(meta.playerId);
        if (p.socket === sock) {
            salaEspera.delete(meta.playerId);
            notificarMestreLista();
        }
    }
}

/* -----------------------------
   Servidor HTTP Estático + /__lan_info
----------------------------- */

const server = http.createServer((req, res) => {
    const rawUrl = req.url || "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0]);

    if (pathname === "/__lan_info") {
        const ips = detectarIpsLocais();
        const urlJog = ips.length > 0 ? `http://${ips[0]}:${PORT}/?entrar=lan` : `http://localhost:${PORT}/?entrar=lan`;
        const payload = JSON.stringify({
            ativo: true,
            modo: "lan-ws",
            engine: WsLib ? "node-ws" : "node-rfc6455",
            ips,
            port: PORT,
            urlJogadores: urlJog,
            temCampanhaSalva: Boolean(campanhaMestre)
        });
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(payload);
        return;
    }

    if (pathname === "/api/autosave" && req.method === "POST") {
        const remote = String(req.socket?.remoteAddress || "");
        const ehLocal = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
        const token = String(req.headers["x-twd-gm-token"] || "");
        if (!ehLocal && token !== gmUploadToken) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Apenas o Mestre pode executar autosave." }));
            return;
        }
        const limiteBytes = 15 * 1024 * 1024;
        const chunks = [];
        let total = 0;
        let abortado = false;
        req.on("data", (chunk) => {
            if (abortado) return;
            total += chunk.length;
            if (total > limiteBytes) {
                abortado = true;
                res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: "Payload excede limite de 15 MB." }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            if (abortado) return;
            try {
                const obj = JSON.parse(Buffer.concat(chunks).toString("utf8"));
                if (!obj || typeof obj !== "object" || !obj.refugio || !obj.viagens) {
                    res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
                    res.end(JSON.stringify({ ok: false, erro: "Dados de campanha inválidos." }));
                    return;
                }
                campanhaMestre = obj;
                salvarCampanhaDisco(campanhaMestre);
                res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
                res.end(JSON.stringify({ ok: true, salvoEm: campanhaMestre.atualizadoEm }));
            } catch (err) {
                res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: err.message }));
            }
        });
        return;
    }

    if (pathname === "/api/reset" && req.method === "POST") {
        const remote = String(req.socket?.remoteAddress || "");
        const ehLocal = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
        const token = String(req.headers["x-twd-gm-token"] || "");
        if (!ehLocal && token !== gmUploadToken) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Apenas o Mestre pode resetar a campanha." }));
            return;
        }
        try {
            if (fs.existsSync(STORAGE_FILE)) fs.unlinkSync(STORAGE_FILE);
            if (fs.existsSync(BACKUPS_DIR)) {
                for (const arq of fs.readdirSync(BACKUPS_DIR)) {
                    if (arq.endsWith(".json")) {
                        try { fs.unlinkSync(path.join(BACKUPS_DIR, arq)); } catch (_e) { /* ignore */ }
                    }
                }
            }
            for (const cat of UPLOAD_CATEGORIAS) {
                const dir = path.join(UPLOADS_DIR, cat);
                if (!fs.existsSync(dir)) continue;
                for (const arq of fs.readdirSync(dir)) {
                    const p = path.join(dir, arq);
                    try {
                        if (fs.statSync(p).isFile()) fs.unlinkSync(p);
                    } catch (_e) { /* ignore */ }
                }
            }
            campanhaMestre = null;
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
            res.end(JSON.stringify({ ok: true }));
        } catch (err) {
            res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
        return;
    }

    if (pathname === "/api/upload" && req.method === "POST") {
        const remote = String(req.socket?.remoteAddress || "");
        const ehLocal = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
        const token = String(req.headers["x-twd-gm-token"] || "");
        if (!ehLocal && token !== gmUploadToken) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Apenas o Mestre pode enviar arquivos de mídia." }));
            return;
        }
        const urlObj = new URL(rawUrl, `http://localhost:${PORT}`);
        const cat = String(urlObj.searchParams.get("categoria") || "").toLowerCase();
        if (!UPLOAD_CATEGORIAS.includes(cat)) {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Categoria de upload inválida." }));
            return;
        }
        const ehAudio = cat === "audio";
        const limiteBytes = ehAudio ? 20 * 1024 * 1024 : 10 * 1024 * 1024;
        const mimeRaw = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        const nomeOrig = String(urlObj.searchParams.get("nome") || "arquivo").replace(/[^a-zA-Z0-9._-]/g, "-");
        const extOrig = path.extname(nomeOrig).toLowerCase();
        let ext = ehAudio ? (UPLOAD_MIMES_AUDIO[mimeRaw] || "") : (UPLOAD_MIMES_IMAGEM[mimeRaw] || "");
        if (!ext) {
            if (ehAudio && EXTENSOES_AUDIO.has(extOrig)) ext = extOrig;
            else if (!ehAudio && EXTENSOES_IMAGEM.has(extOrig)) ext = extOrig;
        }
        if (!ext) {
            res.writeHead(415, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: ehAudio ? "Formato de áudio não suportado." : "Formato de imagem não suportado." }));
            return;
        }
        const baseSlug = path.basename(nomeOrig, extOrig).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "midia";
        const nomeFinal = `${baseSlug}-${Date.now().toString(36)}${ext}`;
        garantirDiretoriosUploads();
        const destino = path.resolve(UPLOADS_DIR, cat, nomeFinal);
        if (!destino.startsWith(UPLOADS_DIR)) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Caminho inválido." }));
            return;
        }

        const chunks = [];
        let total = 0;
        let abortado = false;
        req.on("data", (chunk) => {
            if (abortado) return;
            total += chunk.length;
            if (total > limiteBytes) {
                abortado = true;
                res.writeHead(413, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: `Arquivo excede o limite de ${ehAudio ? "20 MB" : "10 MB"}.` }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            if (abortado) return;
            if (total === 0) {
                res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: "Arquivo vazio." }));
                return;
            }
            try {
                fs.writeFileSync(destino, Buffer.concat(chunks));
                res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
                res.end(JSON.stringify({
                    ok: true,
                    url: `/uploads/${cat}/${nomeFinal}`,
                    nome: nomeFinal,
                    tamanho: total
                }));
            } catch (err) {
                res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: err.message }));
            }
        });
        req.on("error", () => {
            if (!abortado && !res.headersSent) {
                res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
                res.end(JSON.stringify({ ok: false, erro: "Erro ao receber upload." }));
            }
        });
        return;
    }

    if (pathname === "/api/uploads/orfaos" && req.method === "GET") {
        const remote = String(req.socket?.remoteAddress || "");
        const ehLocal = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
        const token = String(req.headers["x-twd-gm-token"] || "");
        if (!ehLocal && token !== gmUploadToken) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Apenas o Mestre pode inspecionar uploads órfãos." }));
            return;
        }
        const camp = campanhaMestre || carregarCampanhaDisco();
        if (!camp) {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Nenhuma campanha carregada ou salva no servidor para comparar referências." }));
            return;
        }
        const orfaos = listarArquivosOrfaosUploads(camp);
        const bytesTotal = orfaos.reduce((acc, a) => acc + a.tamanho, 0);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({
            ok: true,
            total: orfaos.length,
            bytesTotal,
            arquivos: orfaos.map(({ categoria, arquivo, url, tamanho }) => ({ categoria, arquivo, url, tamanho }))
        }));
        return;
    }

    if (pathname === "/api/uploads/limpar-orfaos" && req.method === "POST") {
        const remote = String(req.socket?.remoteAddress || "");
        const ehLocal = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
        const token = String(req.headers["x-twd-gm-token"] || "");
        if (!ehLocal && token !== gmUploadToken) {
            res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Apenas o Mestre pode limpar uploads órfãos." }));
            return;
        }
        const camp = campanhaMestre || carregarCampanhaDisco();
        if (!camp) {
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ ok: false, erro: "Nenhuma campanha carregada ou salva no servidor para comparar referências." }));
            return;
        }
        const orfaos = listarArquivosOrfaosUploads(camp);
        const removidos = [];
        let bytesLiberados = 0;
        for (const item of orfaos) {
            if (!item.caminhoAbs.startsWith(UPLOADS_DIR) || item.arquivo === ".gitkeep") continue;
            try {
                fs.unlinkSync(item.caminhoAbs);
                removidos.push(item.url);
                bytesLiberados += item.tamanho;
            } catch (_err) { /* ignore */ }
        }
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({
            ok: true,
            totalRemovidos: removidos.length,
            bytesLiberados,
            removidos
        }));
        return;
    }

    if (pathname === "/api/itens-imagens" && req.method === "GET") {
        const itensDir = path.join(ROOT_DIR, "assets", "imagens", "itens");
        const extsOk = new Set([".png", ".webp", ".jpg", ".jpeg", ".gif", ".svg"]);
        const normalizarChaveImg = (s) => String(s || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/\+/g, "-pos")
            .replace(/(\w)-(\s|$)/g, "$1-neg$2")
            .replace(/[^a-z0-9/]+/g, "-")
            .replace(/-+/g, "-")
            .replace(/\/-/g, "/")
            .replace(/-\//g, "/")
            .replace(/^-|-$/g, "");
        const arquivos = {};
        let totalArquivos = 0;

        const varrer = (dirAtual, relSub = "") => {
            if (!fs.existsSync(dirAtual)) return;
            let entries = [];
            try { entries = fs.readdirSync(dirAtual, { withFileTypes: true }); } catch (_e) { return; }
            for (const ent of entries) {
                const full = path.join(dirAtual, ent.name);
                if (ent.isDirectory()) {
                    varrer(full, relSub ? `${relSub}/${ent.name}` : ent.name);
                } else if (ent.isFile()) {
                    const ext = path.extname(ent.name).toLowerCase();
                    if (!extsOk.has(ext)) continue;
                    totalArquivos++;
                    const base = path.basename(ent.name, ext);
                    const urlRel = relSub
                        ? `assets/imagens/itens/${relSub}/${ent.name}`
                        : `assets/imagens/itens/${ent.name}`;
                    const chaveBaseSlug = normalizarChaveImg(base);
                    const chaveBaseLimpa = base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
                    if (relSub) {
                        const subNorm = normalizarChaveImg(relSub);
                        if (chaveBaseSlug) arquivos[`${subNorm}/${chaveBaseSlug}`] = urlRel;
                        if (chaveBaseLimpa) arquivos[`${subNorm}/${chaveBaseLimpa}`] = urlRel;
                    }
                    if (chaveBaseSlug && !arquivos[chaveBaseSlug]) arquivos[chaveBaseSlug] = urlRel;
                    if (chaveBaseLimpa && !arquivos[chaveBaseLimpa]) arquivos[chaveBaseLimpa] = urlRel;
                }
            }
        };

        varrer(itensDir, "");
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ ok: true, total: totalArquivos, arquivos }));
        return;
    }

    if (pathname.startsWith("/uploads/")) {
        const m = pathname.match(/^\/uploads\/(cenarios|pnjs|audio|itens)\/([a-zA-Z0-9._-]+)$/);
        if (!m) {
            res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Acesso negado.");
            return;
        }
        const arqUpload = path.resolve(UPLOADS_DIR, m[1], m[2]);
        if (!arqUpload.startsWith(UPLOADS_DIR)) {
            res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Acesso negado.");
            return;
        }
        fs.readFile(arqUpload, (err, data) => {
            if (err) {
                res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
                res.end("Mídia não encontrada.");
                return;
            }
            const ext = path.extname(arqUpload).toLowerCase();
            res.writeHead(200, {
                "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
                "Cache-Control": "public, max-age=86400"
            });
            res.end(data);
        });
        return;
    }

    let rel = pathname === "/" ? "index.html" : (pathname === "/tela" ? "tela.html" : pathname.replace(/^\/+/, ""));
    // Bloqueia acesso direto ao arquivo de persistência interno via HTTP
    const fullPath = path.resolve(ROOT_DIR, rel);
    if (!fullPath.startsWith(ROOT_DIR) || fullPath.startsWith(STORAGE_DIR)) {
        res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Acesso negado.");
        return;
    }

    fs.readFile(fullPath, (err, data) => {
        if (err) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Arquivo não encontrado.");
            return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
            "Cache-Control": "no-store"
        });
        res.end(data);
    });
});

/* -----------------------------
   WebSocket (/ws) — "ws" ou fallback nativo RFC 6455
----------------------------- */

if (WsLib && WsLib.WebSocketServer) {
    const wss = new WsLib.WebSocketServer({ server, path: "/ws" });
    wss.on("connection", (ws) => {
        const wrapper = {
            get aberto() { return ws.readyState === WsLib.WebSocket.OPEN; },
            enviarTexto(t) { ws.send(t); },
            fechar() { ws.close(); }
        };
        ws.on("message", (buf) => processarMensagem(wrapper, buf.toString("utf8")));
        ws.on("close", () => aoDesconectarSocket(wrapper));
        ws.on("error", () => aoDesconectarSocket(wrapper));
    });
} else {
    function codificarFrameTexto(texto) {
        const payload = Buffer.from(texto, "utf8");
        const len = payload.length;
        let header;
        if (len < 126) {
            header = Buffer.alloc(2);
            header[0] = 0x81;
            header[1] = len;
        } else if (len < 65536) {
            header = Buffer.alloc(4);
            header[0] = 0x81;
            header[1] = 126;
            header.writeUInt16BE(len, 2);
        } else {
            header = Buffer.alloc(10);
            header[0] = 0x81;
            header[1] = 127;
            header.writeBigUInt64BE(BigInt(len), 2);
        }
        return Buffer.concat([header, payload]);
    }

    server.on("upgrade", (req, socket) => {
        const pathname = (req.url || "/").split("?")[0];
        if (pathname !== "/ws") {
            socket.destroy();
            return;
        }
        const key = req.headers["sec-websocket-key"];
        if (!key) {
            socket.destroy();
            return;
        }
        const accept = crypto
            .createHash("sha1")
            .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
            .digest("base64");

        socket.write(
            "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
        );

        const wrapper = {
            aberto: true,
            enviarTexto(t) { if (this.aberto) socket.write(codificarFrameTexto(t)); },
            fechar() { this.aberto = false; socket.end(); }
        };

        let buffer = Buffer.alloc(0);
        let fragmentos = [];
        let opcodeFrag = 0;

        socket.on("data", (chunk) => {
            buffer = Buffer.concat([buffer, chunk]);
            while (buffer.length >= 2) {
                const fin = (buffer[0] & 0x80) !== 0;
                const opcode = buffer[0] & 0x0f;
                const masked = (buffer[1] & 0x80) !== 0;
                let len = buffer[1] & 0x7f;
                let offset = 2;

                if (len === 126) {
                    if (buffer.length < 4) return;
                    len = buffer.readUInt16BE(2);
                    offset = 4;
                } else if (len === 127) {
                    if (buffer.length < 10) return;
                    len = Number(buffer.readBigUInt64BE(2));
                    offset = 10;
                }

                const maskLen = masked ? 4 : 0;
                if (buffer.length < offset + maskLen + len) return;

                const mask = masked ? buffer.subarray(offset, offset + 4) : null;
                offset += maskLen;
                const data = Buffer.from(buffer.subarray(offset, offset + len));
                buffer = buffer.subarray(offset + len);

                if (masked && mask) {
                    for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
                }

                if (opcode === 0x08) { // Close
                    wrapper.aberto = false;
                    socket.end();
                    aoDesconectarSocket(wrapper);
                    return;
                }
                if (opcode === 0x09) { // Ping -> Pong
                    socket.write(Buffer.concat([Buffer.from([0x8a, data.length]), data]));
                    continue;
                }
                if (opcode === 0x0a) continue; // Pong

                if (opcode === 0x01 || opcode === 0x00) {
                    if (opcode === 0x01) {
                        fragmentos = [data];
                        opcodeFrag = 0x01;
                    } else {
                        fragmentos.push(data);
                    }
                    if (fin && opcodeFrag === 0x01) {
                        const msgBuf = Buffer.concat(fragmentos);
                        fragmentos = [];
                        opcodeFrag = 0;
                        processarMensagem(wrapper, msgBuf.toString("utf8"));
                    }
                }
            }
        });

        socket.on("close", () => { wrapper.aberto = false; aoDesconectarSocket(wrapper); });
        socket.on("error", () => { wrapper.aberto = false; aoDesconectarSocket(wrapper); });
    });
}

server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
        console.log(`[TWD RPG] A porta ${PORT} já está em uso (o servidor pode já estar aberto em outra janela).`);
        console.log(`Abra http://localhost:${PORT}/ no navegador.`);
        return;
    }
    console.error("[TWD RPG] Erro no servidor LAN:", err.message);
});

server.listen(PORT, "0.0.0.0", () => {
    const ips = detectarIpsLocais();
    const urlLan = ips.length > 0 ? `http://${ips[0]}:${PORT}/?entrar=lan` : `http://localhost:${PORT}/?entrar=lan`;

    console.log("==========================================================");
    console.log("  THE WALKING DEAD UNIVERSE RPG — SERVIDOR LOCAL LAN");
    console.log(`  Motor WebSocket: ${WsLib ? "ws" : "RFC 6455 nativo (zero dependências)"}`);
    console.log("==========================================================");
    console.log(`  Mestre (este PC):     http://localhost:${PORT}/`);
    if (ips.length > 0) {
        console.log("  Jogadores (mesmo Wi-Fi):");
        ips.forEach(ip => console.log(`    http://${ip}:${PORT}/?entrar=lan`));
    }
    console.log(`  Persistência:         ${STORAGE_FILE}`);
    console.log("==========================================================");

    if (QrLib && typeof QrLib.toString === "function") {
        QrLib.toString(urlLan, { type: "terminal", small: true }, (err, qr) => {
            if (!err && qr) console.log(qr);
        });
    }
});
