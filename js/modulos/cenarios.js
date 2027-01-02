/* =====================================
   CENÁRIOS DE SETOR, PINOS INTERATIVOS, CLIMA ANIMADO (CANVAS),
   PROJEÇÃO DE CENA (SPOTLIGHT) & SOUNDBOARD PERSONALIZADO
   The Walking Dead Universe RPG
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CHAVE_AUDIO_VOL = "twd-audio-volume-v1";
    const CHAVE_AUDIO_MUDO = "twd-audio-mudo-v1";
    const CHAVE_CLIMA_PAUSADO = "twd-clima-pausado-v1";
    const LIMITE_AUDIO_SOLO_BYTES = 3 * 1024 * 1024; // 3 MB para fallback local em modo Solo
    const ETIQUETAS_PADRAO = ["Clima", "Ambiente", "Errantes", "Tensão", "Combate", "Veículos", "Alarme"];

    const TIPOS_PINO = [
        { id: "saida", rotulo: "Saída", icone: "pino-saida" },
        { id: "errantes", rotulo: "Errantes", icone: "pino-errantes" },
        { id: "suprimentos", rotulo: "Suprimentos", icone: "pino-suprimentos" },
        { id: "perigo", rotulo: "Perigo", icone: "pino-perigo" },
        { id: "veiculo", rotulo: "Veículo", icone: "pino-veiculo" },
        { id: "pdi", rotulo: "Ponto de Interesse", icone: "pino-pdi" }
    ];

    const CLIMAS = [
        { id: "limpo", rotulo: "Limpo", icone: "clima-limpo" },
        { id: "chuvisco", rotulo: "Chuvisco", icone: "clima-chuvisco" },
        { id: "chuva", rotulo: "Chuva", icone: "clima-chuva" },
        { id: "neblina", rotulo: "Neblina", icone: "clima-neblina" },
        { id: "anoitecer", rotulo: "Anoitecer", icone: "clima-anoitecer" },
        { id: "escuridao", rotulo: "Escuridão", icone: "clima-escuridao" }
    ];

    let setorModalAtual = "virginia:F6";
    let cenarioSelecionadoId = "";
    let zoomCenario = 1;
    let modoPosicionarPino = false;
    let pinoCoordTemp = null;
    let ultimoSpotlightId = "";
    let spotlightMinimizado = false;
    let sugestaoClimaPendente = "";

    // Estado local de Áudio (100% arquivos personalizados via HTML5 Audio — Mixer em Camadas + Fade)
    let audioHabilitado = false;
    let audioMudo = false;
    let audioVolume = 0.45;
    const MAX_LOOPS_SIMULTANEOS = 4;
    const loopsReproduzindo = new Map(); // faixaId -> { el, url, ganhoCamada, fadeTimer }
    const sfxAtivos = new Set();
    let ultimoEfeitoId = "";
    let ultimoEfeitoTs = 0;
    let filtroEtiquetaAtual = "todas";
    let acordeaoAutoAberto = false;
    let timerDebounceMixer = null;

    // Estado local do Motor de Clima em Canvas
    let climaAnimacaoPausada = false;
    let rafClimaId = 0;
    let ultimoTempoRaf = 0;
    let tempoClimaSeg = 0;
    let texturasNeblina = null;
    let resizeObserverClima = null;
    const mediaReducedMotion = typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    function criarAlvoClima(modalId, wrapperId, imgId, canvasId, btnPausaId) {
        return {
            modalId,
            wrapperId,
            imgId,
            canvasId,
            btnPausaId,
            clima: "limpo",
            largura: 0,
            altura: 0,
            dpr: 1,
            sementeInicializada: "",
            gotas: [],
            respingos: [],
            gotasRebote: [],
            bancosNeblina: [],
            poeira: []
        };
    }

    const alvoCenario = criarAlvoClima(
        "modal-cenarios-setor",
        "cenario-clima-wrapper",
        "cenario-imagem-ativa",
        "cenario-clima-canvas",
        "btn-cenario-pausar-clima"
    );
    const alvoSpotlight = criarAlvoClima(
        "modal-spotlight",
        "spotlight-clima-wrapper",
        "spotlight-imagem",
        "spotlight-clima-canvas",
        "btn-spotlight-pausar-clima"
    );
    const alvosClima = [alvoCenario, alvoSpotlight];

    const getCamp = () => ns.app.obterCampanha();
    const getCampMestre = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();

    function garantirEstruturaAmbiencia(camp) {
        if (!camp) return null;
        if (!camp.ambienciaSonora || typeof camp.ambienciaSonora !== "object") {
            camp.ambienciaSonora = {
                modoAudioMesa: "centralizado",
                loopsAtivos: [],
                loopAtivo: "nenhum",
                loopAtivoUrl: "",
                loopAtivoNome: "",
                tocando: false,
                ultimoEfeito: null,
                faixasCustom: []
            };
        }
        if (!Array.isArray(camp.ambienciaSonora.faixasCustom)) {
            camp.ambienciaSonora.faixasCustom = [];
        }
        if (!Array.isArray(camp.ambienciaSonora.loopsAtivos)) {
            camp.ambienciaSonora.loopsAtivos = [];
        }
        if (!camp.ambienciaSonora.modoAudioMesa) {
            camp.ambienciaSonora.modoAudioMesa = "centralizado";
        }
        return camp.ambienciaSonora;
    }

    function obterInfoTipoPino(tipo) {
        return TIPOS_PINO.find(t => t.id === tipo) || TIPOS_PINO[TIPOS_PINO.length - 1];
    }

    function obterInfoClima(clima) {
        return CLIMAS.find(c => c.id === clima) || CLIMAS[0];
    }

    function obterChaveSetor(mapaId, coord) {
        return `${mapaId === "georgia" ? "georgia" : "virginia"}:${String(coord || "F6").toUpperCase()}`;
    }

    function obterCenariosDoSetor(mapaId, coord) {
        const camp = getCamp();
        if (!camp || !camp.cenariosSetores) return [];
        const lista = camp.cenariosSetores[obterChaveSetor(mapaId, coord)];
        if (!Array.isArray(lista)) return [];
        return ns.permissions.ehMestre() ? lista : lista.filter(c => c && c.visibilidade === "todos");
    }

    function contarCenariosVisiveis(mapaId, coord) {
        return obterCenariosDoSetor(mapaId, coord).length;
    }

    function emitirCenariosSetor() {
        const cM = getCampMestre();
        if (!cM) return;
        ns.app.emitirPatch("campanha", "", "cenariosSetores", cM.cenariosSetores);
        ns.app.agendarSalvamento();
        ns.viagem?.renderizar();
    }

    function emitirAmbiencia() {
        const cM = getCampMestre();
        if (!cM) return;
        ns.app.emitirPatch("campanha", "", "ambienciaSonora", cM.ambienciaSonora);
        ns.app.agendarSalvamento();
    }

    function obterCenarioAtual() {
        const [mId, coord] = setorModalAtual.split(":");
        const lista = obterCenariosDoSetor(mId, coord);
        if (lista.length === 0) return null;
        return lista.find(c => c.id === cenarioSelecionadoId) || lista[0];
    }

    /* -----------------------------
       Motor de Clima Animado em Canvas
       (Chuvisco com gotas individuais, Chuva com profundidade/respingos,
        Neblina volumétrica procedural e poeira atmosférica)
    ----------------------------- */

    function hash2D(ix, iy, seed) {
        let n = ix * 374761393 + iy * 668265263 + seed * 2147483647;
        n = (n ^ (n >> 13)) * 1274126177;
        return ((n ^ (n >> 16)) >>> 0) / 4294967295;
    }

    function ruidoValor2D(x, y, seed) {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;
        const u = fx * fx * (3 - 2 * fx);
        const v = fy * fy * (3 - 2 * fy);
        const a = hash2D(ix, iy, seed);
        const b = hash2D(ix + 1, iy, seed);
        const c = hash2D(ix, iy + 1, seed);
        const d = hash2D(ix + 1, iy + 1, seed);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }

    function criarSpriteNeblina(seed) {
        const tam = 256;
        const cvs = document.createElement("canvas");
        cvs.width = tam;
        cvs.height = tam;
        const ctx = cvs.getContext("2d");
        const imgData = ctx.createImageData(tam, tam);
        const data = imgData.data;
        const metade = tam / 2;

        for (let y = 0; y < tam; y++) {
            const dy = (y - metade) / metade;
            for (let x = 0; x < tam; x++) {
                const dx = (x - metade) / metade;
                const dist2 = dx * dx + dy * dy;
                if (dist2 >= 1) continue;

                const maskRadial = (1 - dist2) * (1 - dist2);
                const nx = x / 54;
                const ny = y / 46;
                let n = 0;
                n += ruidoValor2D(nx, ny, seed) * 0.52;
                n += ruidoValor2D(nx * 2.1 + 7.3, ny * 2.1 + 3.1, seed + 19) * 0.28;
                n += ruidoValor2D(nx * 4.2 + 11.7, ny * 4.2 + 5.9, seed + 47) * 0.14;
                n += ruidoValor2D(nx * 8.1 + 2.5, ny * 8.1 + 9.4, seed + 83) * 0.06;

                const densidade = Math.max(0, Math.min(1, (n - 0.18) * 1.45));
                const alfa = Math.round(densidade * maskRadial * 190);
                const i = (y * tam + x) * 4;
                const tom = 216 + Math.round(n * 24);
                data[i] = tom;
                data[i + 1] = tom + 4;
                data[i + 2] = tom + 7;
                data[i + 3] = alfa;
            }
        }
        ctx.putImageData(imgData, 0, 0);
        return cvs;
    }

    function gerarTexturasNeblina() {
        if (texturasNeblina) return texturasNeblina;
        texturasNeblina = [
            criarSpriteNeblina(17),
            criarSpriteNeblina(61)
        ];
        return texturasNeblina;
    }

    function criarGotaChuvisco(w, h, aleatoriaY = false) {
        const rand = Math.random();
        const camada = rand < 0.42 ? 0 : (rand < 0.78 ? 1 : 2);
        const r = camada === 0 ? 0.9 + Math.random() * 0.4 : (camada === 1 ? 1.3 + Math.random() * 0.5 : 1.8 + Math.random() * 0.6);
        const vy = camada === 0 ? 115 + Math.random() * 40 : (camada === 1 ? 160 + Math.random() * 55 : 220 + Math.random() * 55);
        return {
            x: Math.random() * (w + 60) - 30,
            y: aleatoriaY ? Math.random() * h : -10 - Math.random() * h * 0.25,
            r,
            vy,
            camada,
            fase: Math.random() * Math.PI * 2,
            alpha: camada === 0 ? 0.24 + Math.random() * 0.12 : (camada === 1 ? 0.36 + Math.random() * 0.14 : 0.48 + Math.random() * 0.18),
            alvoY: h * (0.76 + Math.random() * 0.23)
        };
    }

    function criarGotaChuva(w, h, aleatoriaY = false) {
        const rand = Math.random();
        const camada = rand < 0.42 ? 0 : (rand < 0.79 ? 1 : 2);
        const r = camada === 0 ? 0.72 + Math.random() * 0.18 : (camada === 1 ? 1.05 + Math.random() * 0.25 : 1.45 + Math.random() * 0.3);
        const compr = camada === 0 ? 5 + Math.random() * 3.5 : (camada === 1 ? 8.5 + Math.random() * 4.5 : 12 + Math.random() * 5.5);
        const vy = camada === 0 ? 520 + Math.random() * 160 : (camada === 1 ? 730 + Math.random() * 200 : 960 + Math.random() * 240);
        const vx = camada === 0 ? 65 + Math.random() * 20 : (camada === 1 ? 88 + Math.random() * 24 : 115 + Math.random() * 30);
        return {
            x: Math.random() * (w + 160) - 100,
            y: aleatoriaY ? Math.random() * h : -20 - Math.random() * h * 0.3,
            r,
            compr,
            vx,
            vy,
            camada,
            alpha: camada === 0 ? 0.16 + Math.random() * 0.09 : (camada === 1 ? 0.28 + Math.random() * 0.14 : 0.4 + Math.random() * 0.16),
            alvoY: h * (0.72 + Math.random() * 0.27)
        };
    }

    function criarBancoNeblina(w, h, idx, total) {
        const banda = idx % 3; // 0: fundo amplo, 1: meio ondulante, 2: nevoa rasteira / primeiro plano
        const largBase = banda === 0 ? w * (0.62 + Math.random() * 0.38) : (banda === 1 ? w * (0.48 + Math.random() * 0.32) : w * (0.44 + Math.random() * 0.35));
        const altBase = banda === 0 ? h * (0.48 + Math.random() * 0.28) : (banda === 1 ? h * (0.34 + Math.random() * 0.22) : h * (0.28 + Math.random() * 0.2));
        const yBase = banda === 0
            ? h * (0.2 + Math.random() * 0.55)
            : (banda === 1 ? h * (0.32 + Math.random() * 0.52) : h * (0.58 + Math.random() * 0.38));
        const direcao = (idx % 4 === 0) ? -1 : 1;
        const vel = banda === 0 ? (9 + Math.random() * 8) : (banda === 1 ? (16 + Math.random() * 14) : (26 + Math.random() * 18));
        return {
            texIdx: idx % 2,
            x: (idx / Math.max(1, total)) * (w + largBase * 0.6) - largBase * 0.3,
            yBase,
            largura: Math.max(180, largBase),
            altura: Math.max(110, altBase),
            vx: vel * direcao,
            ampY: 8 + Math.random() * 18,
            freqY: 0.22 + Math.random() * 0.32,
            fase: Math.random() * Math.PI * 2,
            alpha: banda === 0 ? 0.26 + Math.random() * 0.14 : (banda === 1 ? 0.30 + Math.random() * 0.16 : 0.34 + Math.random() * 0.18),
            escalaPulso: 0.04 + Math.random() * 0.05
        };
    }

    function criarPoeira(w, h, quente) {
        return {
            x: Math.random() * w,
            y: Math.random() * h,
            r: 0.9 + Math.random() * 1.9,
            vx: (Math.random() - 0.5) * (quente ? 12 : 8),
            vy: -4 - Math.random() * 10,
            fase: Math.random() * Math.PI * 2,
            alpha: quente ? 0.14 + Math.random() * 0.22 : 0.1 + Math.random() * 0.16
        };
    }

    function semearParticulasClima(alvo) {
        const { largura: w, altura: h, clima } = alvo;
        const area = w * h;
        alvo.gotas = [];
        alvo.respingos = [];
        alvo.gotasRebote = [];
        alvo.bancosNeblina = [];
        alvo.poeira = [];

        if (clima === "chuvisco") {
            const qtd = Math.max(85, Math.min(175, Math.round(area / 2800)));
            for (let i = 0; i < qtd; i++) alvo.gotas.push(criarGotaChuvisco(w, h, true));
        } else if (clima === "chuva") {
            const qtd = Math.max(170, Math.min(320, Math.round(area / 1700)));
            for (let i = 0; i < qtd; i++) alvo.gotas.push(criarGotaChuva(w, h, true));
        } else if (clima === "neblina") {
            gerarTexturasNeblina();
            const qtd = 22;
            for (let i = 0; i < qtd; i++) alvo.bancosNeblina.push(criarBancoNeblina(w, h, i, qtd));
        } else if (clima === "anoitecer") {
            for (let i = 0; i < 32; i++) alvo.poeira.push(criarPoeira(w, h, true));
        } else if (clima === "escuridao") {
            for (let i = 0; i < 26; i++) alvo.poeira.push(criarPoeira(w, h, false));
        }
    }

    function sincronizarDimensoesCanvas(alvo) {
        const canvas = document.getElementById(alvo.canvasId);
        const img = document.getElementById(alvo.imgId);
        const wrapper = document.getElementById(alvo.wrapperId);
        if (!canvas || !wrapper) return null;

        const w = Math.floor(img?.clientWidth || wrapper.clientWidth || 0);
        const h = Math.floor(img?.clientHeight || wrapper.clientHeight || 0);
        if (w < 4 || h < 4) return null;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (alvo.largura !== w || alvo.altura !== h || alvo.dpr !== dpr) {
            alvo.largura = w;
            alvo.altura = h;
            alvo.dpr = dpr;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
        }

        const sig = `${alvo.clima}:${Math.round(w / 40)}x${Math.round(h / 40)}`;
        if (alvo.sementeInicializada !== sig) {
            alvo.sementeInicializada = sig;
            semearParticulasClima(alvo);
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return ctx;
    }

    function desenharRespingos(ctx, alvo, dt) {
        for (let i = alvo.respingos.length - 1; i >= 0; i--) {
            const sp = alvo.respingos[i];
            sp.idade += dt;
            if (sp.idade >= sp.vida) {
                alvo.respingos.splice(i, 1);
                continue;
            }
            const t = sp.idade / sp.vida;
            const rx = sp.rxIni + (sp.rxFim - sp.rxIni) * t;
            const ry = sp.ryIni + (sp.ryFim - sp.ryIni) * t;
            const alfa = sp.alphaIni * (1 - t);
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(222, 236, 246, ${alfa.toFixed(3)})`;
            ctx.lineWidth = sp.espessura;
            ctx.stroke();
        }

        for (let i = alvo.gotasRebote.length - 1; i >= 0; i--) {
            const b = alvo.gotasRebote[i];
            b.idade += dt;
            if (b.idade >= b.vida) {
                alvo.gotasRebote.splice(i, 1);
                continue;
            }
            b.x += b.vx * dt;
            b.vy += 420 * dt;
            b.y += b.vy * dt;
            const alfa = b.alphaIni * (1 - b.idade / b.vida);
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(228, 240, 248, ${alfa.toFixed(3)})`;
            ctx.fill();
        }
    }

    function atualizarEDesenharClima(alvo, dt, tSeg) {
        const ctx = sincronizarDimensoesCanvas(alvo);
        if (!ctx) return;
        const w = alvo.largura;
        const h = alvo.altura;
        ctx.clearRect(0, 0, w, h);

        if (alvo.clima === "limpo") return;

        if (alvo.clima === "chuvisco") {
            ctx.fillStyle = "rgba(195, 212, 224, 0.06)";
            ctx.fillRect(0, 0, w, h);

            for (let i = 0; i < alvo.gotas.length; i++) {
                const g = alvo.gotas[i];
                const vx = 14 + Math.sin(tSeg * 1.15 + g.fase) * (8 + g.camada * 4);
                g.x += vx * dt;
                g.y += g.vy * dt;

                if (g.x > w + 35) g.x = -25;
                if (g.x < -35) g.x = w + 25;

                if (g.y >= g.alvoY) {
                    if (g.camada >= 1 && alvo.respingos.length < 36) {
                        alvo.respingos.push({
                            x: g.x,
                            y: g.alvoY,
                            rxIni: 1,
                            rxFim: g.camada === 2 ? 6.5 : 4.6,
                            ryIni: 0.4,
                            ryFim: g.camada === 2 ? 2.1 : 1.5,
                            alphaIni: g.camada === 2 ? 0.34 : 0.22,
                            espessura: 0.9,
                            idade: 0,
                            vida: 0.28 + Math.random() * 0.16
                        });
                        if (g.camada === 2 && alvo.gotasRebote.length < 28) {
                            alvo.gotasRebote.push({
                                x: g.x,
                                y: g.alvoY,
                                vx: (Math.random() - 0.5) * 32,
                                vy: -42 - Math.random() * 34,
                                r: 0.85,
                                alphaIni: 0.42,
                                idade: 0,
                                vida: 0.2
                            });
                        }
                    }
                    alvo.gotas[i] = criarGotaChuvisco(w, h, false);
                    continue;
                }

                // Gota individual em formato de lágrima (não linha contínua)
                const ang = Math.atan2(g.vy, vx) - Math.PI / 2;
                ctx.save();
                ctx.translate(g.x, g.y);
                ctx.rotate(ang);
                ctx.beginPath();
                ctx.moveTo(0, -g.r * 2.25);
                ctx.quadraticCurveTo(g.r * 1.15, -g.r * 0.25, g.r, 0);
                ctx.arc(0, 0, g.r, 0, Math.PI);
                ctx.quadraticCurveTo(-g.r * 1.15, -g.r * 0.25, 0, -g.r * 2.25);
                ctx.closePath();
                ctx.fillStyle = `rgba(218, 234, 246, ${g.alpha.toFixed(3)})`;
                ctx.fill();

                if (g.camada >= 1) {
                    ctx.beginPath();
                    ctx.arc(-g.r * 0.28, -g.r * 0.08, g.r * 0.34, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(255, 255, 255, ${(g.alpha * 0.82).toFixed(3)})`;
                    ctx.fill();
                }
                ctx.restore();
            }

            desenharRespingos(ctx, alvo, dt);
            return;
        }

        if (alvo.clima === "chuva") {
            ctx.fillStyle = "rgba(18, 30, 44, 0.14)";
            ctx.fillRect(0, 0, w, h);

            // Névoa de impacto no chão / base do cenário
            const gradBase = ctx.createLinearGradient(0, h * 0.72, 0, h);
            const nevoaAlfa = 0.11 + 0.03 * Math.sin(tSeg * 0.9);
            gradBase.addColorStop(0, "rgba(195, 212, 226, 0)");
            gradBase.addColorStop(1, `rgba(195, 212, 226, ${nevoaAlfa.toFixed(3)})`);
            ctx.fillStyle = gradBase;
            ctx.fillRect(0, h * 0.72, w, h * 0.28);

            for (let i = 0; i < alvo.gotas.length; i++) {
                const g = alvo.gotas[i];
                g.x += g.vx * dt;
                g.y += g.vy * dt;

                if (g.x > w + 120) g.x = -80;

                if (g.y >= g.alvoY) {
                    if (g.camada >= 1 && alvo.respingos.length < 70) {
                        alvo.respingos.push({
                            x: g.x,
                            y: g.alvoY,
                            rxIni: 1.5,
                            rxFim: g.camada === 2 ? 13 : 8.5,
                            ryIni: 0.6,
                            ryFim: g.camada === 2 ? 4.2 : 2.8,
                            alphaIni: g.camada === 2 ? 0.45 : 0.3,
                            espessura: g.camada === 2 ? 1.25 : 0.95,
                            idade: 0,
                            vida: 0.26 + Math.random() * 0.14
                        });
                        const qtdRebote = g.camada === 2 ? 2 : 1;
                        for (let rIdx = 0; rIdx < qtdRebote; rIdx++) {
                            if (alvo.gotasRebote.length >= 90) break;
                            alvo.gotasRebote.push({
                                x: g.x,
                                y: g.alvoY,
                                vx: (Math.random() - 0.5) * 95,
                                vy: -65 - Math.random() * 60,
                                r: g.camada === 2 ? 1.2 : 0.9,
                                alphaIni: g.camada === 2 ? 0.55 : 0.38,
                                idade: 0,
                                vida: 0.22 + Math.random() * 0.1
                            });
                        }
                    }
                    alvo.gotas[i] = criarGotaChuva(w, h, false);
                    continue;
                }

                // Gota afilada com cabeça arredondada (parallax + brilho na ponta)
                const mag = Math.hypot(g.vx, g.vy) || 1;
                const ux = g.vx / mag;
                const uy = g.vy / mag;
                const px = -uy * g.r * 0.85;
                const py = ux * g.r * 0.85;
                const tailX = g.x - ux * g.compr;
                const tailY = g.y - uy * g.compr;

                ctx.beginPath();
                ctx.moveTo(tailX, tailY);
                ctx.lineTo(g.x + px, g.y + py);
                ctx.arc(g.x, g.y, g.r, Math.atan2(py, px), Math.atan2(-py, -px));
                ctx.closePath();

                const gradGota = ctx.createLinearGradient(tailX, tailY, g.x, g.y);
                gradGota.addColorStop(0, "rgba(210, 228, 244, 0)");
                gradGota.addColorStop(0.65, `rgba(210, 228, 244, ${(g.alpha * 0.58).toFixed(3)})`);
                gradGota.addColorStop(1, `rgba(232, 244, 255, ${g.alpha.toFixed(3)})`);
                ctx.fillStyle = gradGota;
                ctx.fill();

                if (g.camada >= 1) {
                    ctx.beginPath();
                    ctx.arc(g.x, g.y, g.r * 0.72, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(242, 249, 255, ${Math.min(0.85, g.alpha * 1.15).toFixed(3)})`;
                    ctx.fill();
                }
            }

            desenharRespingos(ctx, alvo, dt);
            return;
        }

        if (alvo.clima === "neblina") {
            const texLista = gerarTexturasNeblina();
            ctx.fillStyle = "rgba(208, 216, 212, 0.11)";
            ctx.fillRect(0, 0, w, h);

            ctx.save();
            for (let i = 0; i < alvo.bancosNeblina.length; i++) {
                const b = alvo.bancosNeblina[i];
                b.x += b.vx * dt;
                const margem = b.largura * 0.62;
                if (b.vx > 0 && b.x - margem > w) {
                    b.x = -margem;
                } else if (b.vx < 0 && b.x + margem < 0) {
                    b.x = w + margem;
                }
                const escala = 1 + Math.sin(tSeg * 0.35 + b.fase) * b.escalaPulso;
                const lw = b.largura * escala;
                const lh = b.altura * escala;
                const y = b.yBase + Math.sin(tSeg * b.freqY + b.fase) * b.ampY;
                ctx.globalAlpha = b.alpha;
                ctx.drawImage(texLista[b.texIdx], b.x - lw / 2, y - lh / 2, lw, lh);
            }
            ctx.restore();
            return;
        }

        if (alvo.clima === "anoitecer" || alvo.clima === "escuridao") {
            const quente = alvo.clima === "anoitecer";
            if (!quente) {
                const alfaPenumbra = 0.06 + 0.04 * Math.sin(tSeg * 0.5);
                ctx.fillStyle = `rgba(6, 10, 16, ${alfaPenumbra.toFixed(3)})`;
                ctx.fillRect(0, 0, w, h);
            }
            for (let i = 0; i < alvo.poeira.length; i++) {
                const p = alvo.poeira[i];
                p.x += (p.vx + Math.sin(tSeg * 0.6 + p.fase) * 6) * dt;
                p.y += p.vy * dt;
                if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
                if (p.x < -6) p.x = w + 6;
                if (p.x > w + 6) p.x = -6;
                const piscar = 0.65 + 0.35 * Math.sin(tSeg * 1.4 + p.fase);
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = quente
                    ? `rgba(255, 210, 145, ${(p.alpha * piscar).toFixed(3)})`
                    : `rgba(182, 200, 218, ${(p.alpha * piscar).toFixed(3)})`;
                ctx.fill();
            }
        }
    }

    function atualizarBotoesPausaClima() {
        const txt = climaAnimacaoPausada ? "Retomar Animação" : "Pausar Animação";
        alvosClima.forEach(alvo => {
            const btn = document.getElementById(alvo.btnPausaId);
            if (!btn) return;
            const reduzido = Boolean(mediaReducedMotion?.matches);
            btn.hidden = (alvo.clima === "limpo") || reduzido;
            btn.textContent = txt;
        });
    }

    function pararLoopClima() {
        if (rafClimaId) {
            cancelAnimationFrame(rafClimaId);
            rafClimaId = 0;
        }
        ultimoTempoRaf = 0;
    }

    function gerenciarLoopClima() {
        atualizarBotoesPausaClima();
        const ativos = alvosClima.filter(alvo => {
            const modal = document.getElementById(alvo.modalId);
            return Boolean(modal && modal.open);
        });

        // Limpa canvas de modais abertos que estejam em "limpo"
        ativos.forEach(alvo => {
            if (alvo.clima === "limpo") {
                const ctx = sincronizarDimensoesCanvas(alvo);
                if (ctx) ctx.clearRect(0, 0, alvo.largura, alvo.altura);
            }
        });

        const precisaAnimar = ativos.filter(a => a.clima !== "limpo");
        if (precisaAnimar.length === 0) {
            pararLoopClima();
            return;
        }

        const estatico = climaAnimacaoPausada || Boolean(mediaReducedMotion?.matches);
        if (estatico) {
            pararLoopClima();
            precisaAnimar.forEach(alvo => atualizarEDesenharClima(alvo, 0, Math.max(1.5, tempoClimaSeg)));
            return;
        }

        if (!rafClimaId) {
            ultimoTempoRaf = performance.now();
            const passo = (agora) => {
                const dt = Math.min(0.05, Math.max(0.001, (agora - ultimoTempoRaf) / 1000));
                ultimoTempoRaf = agora;
                tempoClimaSeg += dt;

                let aindaAtivo = false;
                alvosClima.forEach(alvo => {
                    const modal = document.getElementById(alvo.modalId);
                    if (modal && modal.open && alvo.clima !== "limpo") {
                        aindaAtivo = true;
                        atualizarEDesenharClima(alvo, dt, tempoClimaSeg);
                    }
                });

                if (aindaAtivo && !climaAnimacaoPausada && !mediaReducedMotion?.matches) {
                    rafClimaId = requestAnimationFrame(passo);
                } else {
                    rafClimaId = 0;
                    ultimoTempoRaf = 0;
                }
            };
            rafClimaId = requestAnimationFrame(passo);
        }
    }

    function definirClimaAlvo(alvo, climaId) {
        const clima = CLIMAS.some(c => c.id === climaId) ? climaId : "limpo";
        if (alvo.clima !== clima) {
            alvo.clima = clima;
            alvo.sementeInicializada = "";
        }
        gerenciarLoopClima();
    }

    function alternarPausaClima() {
        climaAnimacaoPausada = !climaAnimacaoPausada;
        try { localStorage.setItem(CHAVE_CLIMA_PAUSADO, climaAnimacaoPausada ? "1" : "0"); } catch (_e) { /* ignore */ }
        gerenciarLoopClima();
    }

    /* -----------------------------
       Modal de Cenários do Setor
    ----------------------------- */

    function abrirGaleriaSetor(mapaId, coord) {
        const mId = mapaId === "georgia" ? "georgia" : "virginia";
        const c = String(coord || "F6").toUpperCase();
        setorModalAtual = obterChaveSetor(mId, c);
        cenarioSelecionadoId = "";
        zoomCenario = 1;
        modoPosicionarPino = false;
        pinoCoordTemp = null;
        const modal = document.getElementById("modal-cenarios-setor");
        if (!modal) return;
        renderizarModalCenarios();
        if (!modal.open) modal.showModal();
        gerenciarLoopClima();
    }

    function renderizarModalCenarios() {
        const modal = document.getElementById("modal-cenarios-setor");
        if (!modal) return;
        const [mId, coord] = setorModalAtual.split(":");
        const ehMestre = ns.permissions.ehMestre();
        const lista = obterCenariosDoSetor(mId, coord);
        const atual = obterCenarioAtual();
        if (atual) cenarioSelecionadoId = atual.id;

        const tit = document.getElementById("cenarios-modal-titulo");
        if (tit) tit.textContent = `Cenários do Setor ${coord} (${mId === "georgia" ? "Georgia" : "Virginia"})`;

        const barraMestre = document.getElementById("cenarios-controles-mestre");
        if (barraMestre) barraMestre.hidden = !ehMestre;

        const avisoSugestao = document.getElementById("cenarios-sugestao-clima");
        if (avisoSugestao) {
            avisoSugestao.hidden = !(ehMestre && sugestaoClimaPendente);
            const txtSug = document.getElementById("cenarios-sugestao-clima-texto");
            if (txtSug && sugestaoClimaPendente) {
                txtSug.textContent = `O Relógio Global indica ${sugestaoClimaPendente === "escuridao" ? "Noite" : "Anoitecer"}. Deseja aplicar essa atmosfera neste cenário?`;
            }
        }

        // Lista de miniaturas
        const thumbs = document.getElementById("cenarios-lista-thumbs");
        if (thumbs) {
            thumbs.innerHTML = "";
            if (lista.length === 0) {
                thumbs.innerHTML = '<small class="texto-suave">Nenhuma imagem anexada a este setor ainda.</small>';
            } else {
                lista.forEach(cen => {
                    const wrap = document.createElement("div");
                    wrap.className = "cenario-thumb-card" + (atual && cen.id === atual.id ? " ativo" : "") + (ehMestre && cen.visibilidade !== "todos" ? " item-confidencial" : "");

                    const btnSel = document.createElement("button");
                    btnSel.type = "button";
                    btnSel.className = "cenario-thumb-btn";
                    const img = document.createElement("img");
                    img.src = cen.url;
                    img.alt = cen.titulo || "Cenário";
                    const sp = document.createElement("span");
                    sp.textContent = cen.titulo || "Cenário";
                    btnSel.append(img, sp);
                    btnSel.addEventListener("click", () => {
                        cenarioSelecionadoId = cen.id;
                        zoomCenario = 1;
                        pinoCoordTemp = null;
                        renderizarModalCenarios();
                    });
                    wrap.appendChild(btnSel);

                    if (ehMestre) {
                        const acoes = document.createElement("div");
                        acoes.className = "cenario-thumb-acoes";
                        const btnVis = document.createElement("button");
                        btnVis.type = "button";
                        btnVis.className = "btn-sigilo" + (cen.visibilidade !== "todos" ? " ativo" : "");
                        btnVis.title = cen.visibilidade === "todos" ? "Visível a todos" : "Oculto (Só Mestre)";
                        btnVis.replaceChildren(ns.icons.criar(cen.visibilidade === "todos" ? "olho-visivel" : "olho-oculto", { tamanho: 13 }));
                        btnVis.addEventListener("click", () => {
                            const cM = getCampMestre();
                            const item = cM?.cenariosSetores?.[setorModalAtual]?.find(x => x.id === cen.id);
                            if (!item) return;
                            item.visibilidade = item.visibilidade === "todos" ? "mestre" : "todos";
                            emitirCenariosSetor();
                            renderizarModalCenarios();
                        });
                        const btnDel = document.createElement("button");
                        btnDel.type = "button";
                        btnDel.className = "btn-remover-linha";
                        btnDel.title = "Remover cenário";
                        btnDel.textContent = "×";
                        btnDel.addEventListener("click", () => {
                            if (!confirm(`Remover o cenário "${cen.titulo}"?`)) return;
                            const cM = getCampMestre();
                            if (!cM?.cenariosSetores?.[setorModalAtual]) return;
                            cM.cenariosSetores[setorModalAtual] = cM.cenariosSetores[setorModalAtual].filter(x => x.id !== cen.id);
                            emitirCenariosSetor();
                            renderizarModalCenarios();
                        });
                        acoes.append(btnVis, btnDel);
                        wrap.appendChild(acoes);
                    }
                    thumbs.appendChild(wrap);
                });
            }
        }

        // Palco Principal
        const palco = document.getElementById("cenario-palco");
        const imgEl = document.getElementById("cenario-imagem-ativa");
        const camadaPinos = document.getElementById("cenario-camada-pinos");
        const vazio = document.getElementById("cenario-vazio-aviso");
        const elZoom = document.getElementById("cenario-zoom-valor");
        const selClima = document.getElementById("cenario-sel-clima");
        const selClimaEsc = document.getElementById("escudo-clima-rapido");
        const btnModoPino = document.getElementById("btn-cenario-modo-pino");
        const formPino = document.getElementById("form-cenario-pino");
        const btnProj = document.getElementById("btn-cenario-projetar");
        const selAlvoProj = document.getElementById("cenario-spotlight-alvo");

        if (selClimaEsc && !atual) atualizarBotoesClima(selClimaEsc.value);

        if (elZoom) elZoom.textContent = `${Math.round(zoomCenario * 100)}%`;
        if (btnModoPino) {
            btnModoPino.classList.toggle("ativo", modoPosicionarPino);
            btnModoPino.textContent = modoPosicionarPino ? "Clique na imagem para fixar pino" : "Posicionar Pino";
        }
        if (formPino) formPino.hidden = !(ehMestre && pinoCoordTemp && atual);

        if (selAlvoProj && ehMestre) {
            const valAnt = selAlvoProj.value || "todos";
            selAlvoProj.innerHTML = '<option value="todos">Todos os Jogadores</option>';
            (getCampMestre()?.personagens || []).filter(p => p.tipoPersonagem !== "pnj").forEach(pj => {
                const o = document.createElement("option");
                o.value = pj.id;
                o.textContent = `Apenas: ${pj.identificacao?.nome || "PJ"}`;
                selAlvoProj.appendChild(o);
            });
            selAlvoProj.value = Array.from(selAlvoProj.options).some(o => o.value === valAnt) ? valAnt : "todos";
        }

        if (!atual) {
            if (palco) palco.hidden = true;
            if (vazio) vazio.hidden = false;
            if (btnProj) btnProj.disabled = true;
            if (btnModoPino) btnModoPino.disabled = true;
            definirClimaAlvo(alvoCenario, "limpo");
            renderizarListaPinos(null);
            return;
        }

        if (palco) palco.hidden = false;
        if (vazio) vazio.hidden = true;
        if (btnProj) btnProj.disabled = false;
        if (btnModoPino) btnModoPino.disabled = false;

        const climaId = CLIMAS.some(c => c.id === atual.clima) ? atual.clima : "limpo";
        if (selClima) selClima.value = climaId;
        atualizarBotoesClima(climaId);

        const wrapClima = document.getElementById("cenario-clima-wrapper");
        if (wrapClima) {
            wrapClima.className = `cenario-clima-wrapper clima-${climaId}`;
            wrapClima.style.transform = `scale(${zoomCenario})`;
            wrapClima.classList.toggle("posicionando-pino", modoPosicionarPino);
        }
        if (imgEl && imgEl.getAttribute("src") !== atual.url) {
            imgEl.src = atual.url;
        }
        if (imgEl) imgEl.alt = atual.titulo || "Cenário do setor";

        const pinosVisiveis = (atual.pinos || []).filter(p => ehMestre || p.visibilidade === "todos");
        if (camadaPinos) {
            camadaPinos.innerHTML = "";
            pinosVisiveis.forEach(p => {
                const info = obterInfoTipoPino(p.tipo);
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `cenario-pino pino-tipo-${p.tipo}` + (ehMestre && p.visibilidade !== "todos" ? " pino-oculto" : "");
                btn.style.left = `${p.x}%`;
                btn.style.top = `${p.y}%`;
                btn.title = `${info.rotulo}: ${p.titulo || ""}`;
                btn.appendChild(ns.icons.criar(info.icone, { tamanho: 17, titulo: p.titulo || info.rotulo }));
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    exibirDetalhePino(p);
                });
                camadaPinos.appendChild(btn);
            });
        }
        renderizarListaPinos(atual);
        definirClimaAlvo(alvoCenario, climaId);
    }

    function exibirDetalhePino(pino) {
        const box = document.getElementById("cenario-pino-detalhe");
        if (!box) return;
        const info = obterInfoTipoPino(pino.tipo);
        const ehMestre = ns.permissions.ehMestre();
        box.hidden = false;
        box.innerHTML = "";
        const topo = document.createElement("div");
        topo.className = "pino-detalhe-topo";
        const st = document.createElement("strong");
        st.append(ns.icons.criar(info.icone, { tamanho: 15 }), document.createTextNode(` ${pino.titulo || info.rotulo}`));
        const sp = document.createElement("span");
        sp.className = "badge-pino-cat";
        sp.textContent = info.rotulo + (ehMestre && pino.visibilidade !== "todos" ? " — Só Mestre" : "");
        topo.append(st, sp);
        const desc = document.createElement("p");
        desc.className = "texto-suave";
        desc.style.margin = "4px 0 0";
        desc.textContent = pino.descricao || "Sem descrição adicional.";
        box.append(topo, desc);
    }

    function renderizarListaPinos(cenario) {
        const lista = document.getElementById("cenario-lista-pinos");
        if (!lista) return;
        lista.innerHTML = "";
        if (!cenario) return;
        const ehMestre = ns.permissions.ehMestre();
        const pinos = (cenario.pinos || []).filter(p => ehMestre || p.visibilidade === "todos");
        if (pinos.length === 0) {
            lista.innerHTML = '<small class="texto-suave">Nenhum pino posicionado neste cenário.</small>';
            return;
        }
        pinos.forEach(p => {
            const info = obterInfoTipoPino(p.tipo);
            const row = document.createElement("div");
            row.className = "cenario-pino-item" + (ehMestre && p.visibilidade !== "todos" ? " item-confidencial" : "");
            const txt = document.createElement("div");
            const st = document.createElement("strong");
            st.append(ns.icons.criar(info.icone, { tamanho: 14 }), document.createTextNode(` ${p.titulo || info.rotulo}`));
            const sm = document.createElement("small");
            sm.className = "texto-suave";
            sm.style.display = "block";
            sm.textContent = p.descricao || info.rotulo;
            txt.append(st, sm);
            row.appendChild(txt);

            if (ehMestre) {
                const acoes = document.createElement("div");
                acoes.className = "linha-inline";
                const btnVis = document.createElement("button");
                btnVis.type = "button";
                btnVis.className = "btn-sigilo" + (p.visibilidade !== "todos" ? " ativo" : "");
                btnVis.textContent = p.visibilidade === "todos" ? "Público" : "Só Mestre";
                btnVis.addEventListener("click", () => {
                    const cM = getCampMestre();
                    const cen = cM?.cenariosSetores?.[setorModalAtual]?.find(x => x.id === cenario.id);
                    const alvo = cen?.pinos?.find(x => x.id === p.id);
                    if (!alvo) return;
                    alvo.visibilidade = alvo.visibilidade === "todos" ? "mestre" : "todos";
                    emitirCenariosSetor();
                    renderizarModalCenarios();
                });
                const btnDel = document.createElement("button");
                btnDel.type = "button";
                btnDel.className = "btn-remover-linha";
                btnDel.textContent = "×";
                btnDel.addEventListener("click", () => {
                    const cM = getCampMestre();
                    const cen = cM?.cenariosSetores?.[setorModalAtual]?.find(x => x.id === cenario.id);
                    if (!cen) return;
                    cen.pinos = cen.pinos.filter(x => x.id !== p.id);
                    emitirCenariosSetor();
                    renderizarModalCenarios();
                });
                acoes.append(btnVis, btnDel);
                row.appendChild(acoes);
            }
            lista.appendChild(row);
        });
    }

    async function enviarImagemCenario(arquivo) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre() || !arquivo) return;
        const tituloInp = document.getElementById("cenario-upload-titulo");
        const visSel = document.getElementById("cenario-upload-vis");
        const titulo = (tituloInp?.value || "").trim() || arquivo.name.replace(/\.[^.]+$/, "");
        const visibilidade = visSel?.value === "todos" ? "todos" : "mestre";

        ns.app.definirStatus("Processando imagem do cenário...");
        try {
            const redim = await ns.imagens.redimensionarCenarioParaUpload(arquivo, 1920, 0.82);
            let urlFinal = "";
            if (redim.blob) {
                const up = await ns.imagens.enviarMidiaParaServidor("cenarios", redim.blob, `${setorModalAtual.replace(":", "-")}-${titulo}${redim.extensao}`);
                if (up.ok) {
                    urlFinal = up.url;
                }
            }
            if (!urlFinal) {
                const menor = await ns.imagens.redimensionarCenarioParaUpload(arquivo, 1024, 0.7);
                urlFinal = menor.dataUrl;
            }
            if (!cM.cenariosSetores) cM.cenariosSetores = {};
            if (!Array.isArray(cM.cenariosSetores[setorModalAtual])) cM.cenariosSetores[setorModalAtual] = [];
            const novo = {
                id: ns.db.gerarId("cen"),
                titulo,
                url: urlFinal,
                visibilidade,
                clima: "limpo",
                criadoEm: Date.now(),
                pinos: []
            };
            cM.cenariosSetores[setorModalAtual].push(novo);
            cenarioSelecionadoId = novo.id;
            if (tituloInp) tituloInp.value = "";
            emitirCenariosSetor();
            renderizarModalCenarios();
            ns.app.definirStatus(`Cenário "${titulo}" adicionado ao setor!`);
        } catch (err) {
            alert(err?.message || "Erro ao enviar imagem de cenário.");
        }
    }

    function sugerirClimaPorHorario(periodoId) {
        if (!ns.permissions.ehMestre()) return;
        sugestaoClimaPendente = periodoId === "noite" ? "escuridao" : "anoitecer";
        const boxEsc = document.getElementById("escudo-sugestao-clima");
        if (boxEsc) {
            boxEsc.hidden = false;
            const txt = document.getElementById("escudo-sugestao-clima-texto");
            if (txt) txt.textContent = `O relógio indica ${periodoId === "noite" ? "Noite" : "Anoitecer"} — aplicar clima "${obterInfoClima(sugestaoClimaPendente).rotulo}" ao cenário ativo/spotlight?`;
        }
        if (document.getElementById("modal-cenarios-setor")?.open) {
            renderizarModalCenarios();
        }
    }

    function atualizarBotoesClima(climaId) {
        const selEsc = document.getElementById("escudo-clima-rapido");
        if (selEsc) selEsc.value = climaId;
        document.querySelectorAll(".btn-clima[data-clima-btn]").forEach(btn => {
            btn.classList.toggle("ativo", btn.dataset.climaBtn === climaId);
        });
    }

    function aplicarClimaGlobal(climaId) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const clima = CLIMAS.some(c => c.id === climaId) ? climaId : "limpo";
        atualizarBotoesClima(clima);
        const atual = obterCenarioAtual();
        if (atual && cM.cenariosSetores?.[setorModalAtual]) {
            const target = cM.cenariosSetores[setorModalAtual].find(x => x.id === atual.id);
            if (target) target.clima = clima;
            emitirCenariosSetor();
        }
        if (cM.spotlight?.ativo) {
            cM.spotlight.clima = clima;
            cM.spotlight.atualizadoEm = Date.now();
            ns.app.emitirPatch("campanha", "", "spotlight", cM.spotlight);
            ns.app.agendarSalvamento();
        }
        sugestaoClimaPendente = "";
        const boxEsc = document.getElementById("escudo-sugestao-clima");
        if (boxEsc) boxEsc.hidden = true;
        renderizarModalCenarios();
        renderizarSpotlight();
        ns.app.definirStatus(`Atmosfera definida: ${obterInfoClima(clima).rotulo}`);
    }

    /* -----------------------------
       Projeção de Cena (Spotlight)
    ----------------------------- */

    function projetarCena({ tipo = "cenario", titulo = "", subtitulo = "", imagemUrl = "", clima = "limpo", pinos = [], destinatarios = "todos" } = {}) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre() || !imagemUrl) return;
        spotlightMinimizado = false;
        cM.spotlight = {
            ativo: true,
            id: ns.db.gerarId("spot"),
            tipo,
            titulo: String(titulo || "Projeção de Cena"),
            subtitulo: String(subtitulo || ""),
            imagemUrl,
            clima: CLIMAS.some(c => c.id === clima) ? clima : "limpo",
            pinos: Array.isArray(pinos) ? pinos : [],
            destinatarios: destinatarios || "todos",
            atualizadoEm: Date.now()
        };
        ns.app.emitirPatch("campanha", "", "spotlight", cM.spotlight);
        ns.app.agendarSalvamento();
        ns.imersao?.registrarLog("cena", `Projeção de cena iniciada: "${cM.spotlight.titulo}".`, { destaque: true });
        renderizarSpotlight();
    }

    function projetarPnj(pnj) {
        if (!pnj) return;
        const img = pnj.foto || pnj.fotoWebP || ns.imagens?.PLACEHOLDER_FOTO || "";
        const nome = pnj.nome || pnj.identificacao?.nome || "Sobrevivente";
        const sub = [pnj.ocupacao || pnj.identificacao?.arquetipo || "", pnj.descricao || pnj.identificacao?.descricao || ""].filter(Boolean).join(" — ");
        projetarCena({
            tipo: "pnj",
            titulo: nome,
            subtitulo: sub.slice(0, 180),
            imagemUrl: img,
            clima: "limpo",
            pinos: [],
            destinatarios: "todos"
        });
    }

    function encerrarSpotlight() {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        cM.spotlight = {
            ativo: false,
            id: "",
            tipo: "cenario",
            titulo: "",
            subtitulo: "",
            imagemUrl: "",
            clima: "limpo",
            pinos: [],
            destinatarios: "todos",
            atualizadoEm: Date.now()
        };
        ns.app.emitirPatch("campanha", "", "spotlight", cM.spotlight);
        ns.app.agendarSalvamento();
        renderizarSpotlight();
    }

    function renderizarSpotlight() {
        const camp = getCamp();
        const sp = camp?.spotlight;
        const modal = document.getElementById("modal-spotlight");
        const btnTopo = document.getElementById("btn-spotlight-ativo-topo");
        const btnEncerrarEsc = document.getElementById("btn-escudo-encerrar-spotlight");
        const ehMestre = ns.permissions.ehMestre();

        const ativo = Boolean(sp && sp.ativo && sp.imagemUrl);
        if (btnTopo) {
            btnTopo.hidden = !ativo;
            if (ativo) {
                btnTopo.textContent = ehMestre ? "Encerrar Projeção" : "Ver Projeção";
            }
        }
        if (btnEncerrarEsc) btnEncerrarEsc.disabled = !ativo;

        if (!modal) return;
        if (!ativo) {
            ultimoSpotlightId = "";
            spotlightMinimizado = false;
            if (modal.open) modal.close();
            definirClimaAlvo(alvoSpotlight, "limpo");
            return;
        }

        const sess = ns.permissions.obterSessao();
        if (!ehMestre && sp.destinatarios && sp.destinatarios !== "todos" && sp.destinatarios !== sess.pjVinculadoId) {
            if (modal.open) modal.close();
            definirClimaAlvo(alvoSpotlight, "limpo");
            return;
        }

        const novoSpotlight = sp.id !== ultimoSpotlightId;
        if (novoSpotlight) {
            ultimoSpotlightId = sp.id;
            spotlightMinimizado = false;
        }

        const tit = document.getElementById("spotlight-titulo");
        const sub = document.getElementById("spotlight-subtitulo");
        const img = document.getElementById("spotlight-imagem");
        const wrap = document.getElementById("spotlight-clima-wrapper");
        const pinosEl = document.getElementById("spotlight-camada-pinos");
        const btnEncerrar = document.getElementById("btn-spotlight-encerrar");
        const detBox = document.getElementById("spotlight-pino-detalhe");
        const climaId = CLIMAS.some(c => c.id === sp.clima) ? sp.clima : "limpo";

        if (tit) tit.textContent = sp.titulo || "Cena";
        if (sub) {
            sub.textContent = sp.subtitulo || "";
            sub.hidden = !sp.subtitulo;
        }
        if (img && img.getAttribute("src") !== sp.imagemUrl) img.src = sp.imagemUrl;
        if (wrap) wrap.className = `cenario-clima-wrapper clima-${climaId} spotlight-frame` + (sp.tipo === "pnj" ? " spotlight-pnj" : "");
        if (btnEncerrar) btnEncerrar.hidden = !ehMestre;
        if (detBox && novoSpotlight) detBox.hidden = true;

        if (pinosEl) {
            pinosEl.innerHTML = "";
            const pinosLista = (sp.pinos || []).filter(p => ehMestre || p.visibilidade === "todos");
            pinosLista.forEach(p => {
                const info = obterInfoTipoPino(p.tipo);
                const b = document.createElement("button");
                b.type = "button";
                b.className = `cenario-pino pino-tipo-${p.tipo}`;
                b.style.left = `${p.x}%`;
                b.style.top = `${p.y}%`;
                b.appendChild(ns.icons.criar(info.icone, { tamanho: 17, titulo: p.titulo || info.rotulo }));
                b.addEventListener("click", () => {
                    if (!detBox) return;
                    detBox.hidden = false;
                    detBox.textContent = `${info.rotulo} — ${p.titulo || ""}${p.descricao ? ": " + p.descricao : ""}`;
                });
                pinosEl.appendChild(b);
            });
        }

        if (!spotlightMinimizado && !modal.open) {
            modal.showModal();
        }
        definirClimaAlvo(alvoSpotlight, climaId);
    }

    /* -----------------------------
       Ambiência Sonora Personalizada (100% Upload do Usuário — Sem Sintetizadores)
    ----------------------------- */

    function lerArquivoComoDataUrl(arquivo) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Falha ao ler arquivo de áudio."));
            reader.readAsDataURL(arquivo);
        });
    }

    function animarFadeAudio(entry, volAlvo, duracaoMs = 850, aoConcluir = null) {
        if (!entry || !entry.el) return;
        if (entry.fadeTimer) {
            clearInterval(entry.fadeTimer);
            entry.fadeTimer = 0;
        }
        const alvo = Math.max(0, Math.min(1, Number(volAlvo) || 0));
        const inicio = Math.max(0, Math.min(1, Number(entry.el.volume) || 0));
        const delta = alvo - inicio;
        if (duracaoMs <= 0 || Math.abs(delta) < 0.008) {
            entry.el.volume = alvo;
            if (typeof aoConcluir === "function") aoConcluir();
            return;
        }
        const passoMs = 40;
        const passos = Math.max(1, Math.round(duracaoMs / passoMs));
        let atual = 0;
        entry.fadeTimer = setInterval(() => {
            atual++;
            const prog = Math.min(1, atual / passos);
            const val = inicio + delta * prog;
            try { entry.el.volume = Math.max(0, Math.min(1, val)); } catch (_e) { /* ignore */ }
            if (prog >= 1) {
                clearInterval(entry.fadeTimer);
                entry.fadeTimer = 0;
                if (typeof aoConcluir === "function") aoConcluir();
            }
        }, passoMs);
    }

    function atualizarVolumeGain() {
        const volMestre = audioMudo ? 0 : audioVolume;
        loopsReproduzindo.forEach(entry => {
            if (entry.fadeTimer) {
                clearInterval(entry.fadeTimer);
                entry.fadeTimer = 0;
            }
            const g = Math.max(0, Math.min(1, Number(entry.ganhoCamada) || 0.8));
            try { entry.el.volume = Math.max(0, Math.min(1, volMestre * g)); } catch (_e) { /* ignore */ }
        });
        sfxAtivos.forEach(sfx => {
            sfx.volume = volMestre;
        });
    }

    function pararTodosLoopsLocais({ comFade = true } = {}) {
        const entradas = Array.from(loopsReproduzindo.entries());
        entradas.forEach(([fid, entry]) => {
            if (!comFade) {
                if (entry.fadeTimer) clearInterval(entry.fadeTimer);
                try { entry.el.pause(); } catch (_e) { /* ignore */ }
                loopsReproduzindo.delete(fid);
            } else {
                animarFadeAudio(entry, 0, 650, () => {
                    try { entry.el.pause(); } catch (_e) { /* ignore */ }
                    if (loopsReproduzindo.get(fid) === entry) loopsReproduzindo.delete(fid);
                });
            }
        });
    }

    function obterListaLoopsAlvo(amb) {
        if (!amb) return [];
        if (Array.isArray(amb.loopsAtivos) && amb.loopsAtivos.length > 0) {
            return amb.loopsAtivos.filter(l => l && l.url).slice(0, MAX_LOOPS_SIMULTANEOS);
        }
        const urlLeg = resolverUrlLoopAtivo(amb);
        if (amb.tocando && urlLeg) {
            return [{ faixaId: amb.loopAtivo || urlLeg, url: urlLeg, nome: amb.loopAtivoNome || "Ambiente", volume: 0.85 }];
        }
        return [];
    }

    function sincronizarLoopsLocais(amb, bloquearPorCentralizado = false) {
        if (!audioHabilitado || bloquearPorCentralizado) {
            pararTodosLoopsLocais({ comFade: true });
            return;
        }
        const alvos = obterListaLoopsAlvo(amb);
        const mapaAlvos = new Map(alvos.map(l => [l.faixaId, l]));

        // Fade-out e encerramento das camadas removidas
        Array.from(loopsReproduzindo.entries()).forEach(([fid, entry]) => {
            const alvo = mapaAlvos.get(fid);
            if (!alvo || alvo.url !== entry.url) {
                loopsReproduzindo.delete(fid);
                animarFadeAudio(entry, 0, 750, () => {
                    try { entry.el.pause(); } catch (_e) { /* ignore */ }
                });
            }
        });

        // Fade-in de novas camadas e atualização das existentes
        const volMestre = audioMudo ? 0 : audioVolume;
        mapaAlvos.forEach((alvo, fid) => {
            const ganho = Math.max(0.05, Math.min(1, Number(alvo.volume) || 0.8));
            const volEfetivo = Math.max(0, Math.min(1, volMestre * ganho));
            const existente = loopsReproduzindo.get(fid);
            if (existente && existente.url === alvo.url) {
                existente.ganhoCamada = ganho;
                if (existente.el.paused) {
                    existente.el.play().catch(() => {});
                }
                animarFadeAudio(existente, volEfetivo, 260);
                return;
            }
            const el = new Audio(alvo.url);
            el.loop = true;
            el.volume = 0;
            const entry = { el, url: alvo.url, ganhoCamada: ganho, fadeTimer: 0 };
            loopsReproduzindo.set(fid, entry);
            el.play().then(() => {
                animarFadeAudio(entry, volEfetivo, 900);
            }).catch(() => {
                if (loopsReproduzindo.get(fid) === entry) loopsReproduzindo.delete(fid);
            });
        });
    }

    function tocarSfxLocal(url) {
        if (!audioHabilitado || audioMudo || !url) return;
        const sfx = new Audio(url);
        sfx.volume = audioVolume;
        const limpar = () => sfxAtivos.delete(sfx);
        sfx.addEventListener("ended", limpar, { once: true });
        sfx.addEventListener("error", limpar, { once: true });
        sfxAtivos.add(sfx);
        sfx.play().catch(limpar);
    }

    function resolverUrlLoopAtivo(amb) {
        if (!amb || !amb.tocando) return "";
        if (typeof amb.loopAtivoUrl === "string" && amb.loopAtivoUrl) return amb.loopAtivoUrl;
        const faixa = (amb.faixasCustom || []).find(f => f && (f.id === amb.loopAtivo || f.url === amb.loopAtivo));
        return faixa?.url || "";
    }

    function sincronizarCamposLegadosLoop(amb) {
        const primeiro = amb.loopsAtivos[0] || null;
        amb.loopAtivo = primeiro ? primeiro.faixaId : "nenhum";
        amb.loopAtivoUrl = primeiro ? primeiro.url : "";
        amb.loopAtivoNome = primeiro ? primeiro.nome : "";
        amb.tocando = amb.loopsAtivos.length > 0;
    }

    function definirLoopAmbiencia(faixaIdOuNenhum, { substituir = false } = {}) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const amb = garantirEstruturaAmbiencia(cM);

        // Ativa áudio automaticamente no dispositivo do Mestre ao clicar num botão de som
        if (!audioHabilitado) audioHabilitado = true;

        if (!faixaIdOuNenhum || faixaIdOuNenhum === "nenhum") {
            amb.loopsAtivos = [];
        } else {
            const faixa = amb.faixasCustom.find(f => f && f.tipo === "loop" && (f.id === faixaIdOuNenhum || f.url === faixaIdOuNenhum));
            if (!faixa) return;
            const idx = amb.loopsAtivos.findIndex(l => l.faixaId === faixa.id || l.url === faixa.url);
            if (substituir) {
                amb.loopsAtivos = [{ faixaId: faixa.id, url: faixa.url, nome: faixa.nome, volume: 0.75 }];
            } else if (idx >= 0) {
                amb.loopsAtivos.splice(idx, 1);
            } else {
                if (amb.loopsAtivos.length >= MAX_LOOPS_SIMULTANEOS) {
                    ns.app.definirStatus(`Limite de ${MAX_LOOPS_SIMULTANEOS} camadas simultâneas atingido — pare uma camada antes de somar outra.`);
                    return;
                }
                amb.loopsAtivos.push({ faixaId: faixa.id, url: faixa.url, nome: faixa.nome, volume: 0.75 });
            }
        }
        sincronizarCamposLegadosLoop(amb);
        emitirAmbiencia();
        sincronizarAudioCliente();
        renderizarPainelAudioEscudo();
    }

    function ajustarVolumeCamadaLoop(faixaId, novoVolume) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const amb = garantirEstruturaAmbiencia(cM);
        const item = amb.loopsAtivos.find(l => l.faixaId === faixaId);
        if (!item) return;
        const vol = Math.max(0.05, Math.min(1, Number(novoVolume) || 0.75));
        item.volume = vol;
        const entry = loopsReproduzindo.get(faixaId);
        if (entry) {
            if (entry.fadeTimer) { clearInterval(entry.fadeTimer); entry.fadeTimer = 0; }
            entry.ganhoCamada = vol;
            try { entry.el.volume = audioMudo ? 0 : Math.max(0, Math.min(1, audioVolume * vol)); } catch (_e) { /* ignore */ }
        }
        clearTimeout(timerDebounceMixer);
        timerDebounceMixer = setTimeout(() => {
            emitirAmbiencia();
        }, 180);
    }

    function dispararEfeitoAmbiencia(faixaId) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const amb = garantirEstruturaAmbiencia(cM);
        const faixa = amb.faixasCustom.find(f => f && (f.id === faixaId || f.url === faixaId));
        if (!faixa) return;

        if (!audioHabilitado) audioHabilitado = true;

        amb.ultimoEfeito = {
            id: ns.db.gerarId("sfx"),
            faixaId: faixa.id,
            nome: faixa.nome,
            url: faixa.url,
            ts: Date.now()
        };
        emitirAmbiencia();
        sincronizarAudioCliente();
    }

    function sincronizarAudioCliente() {
        const amb = getCamp()?.ambienciaSonora;
        const ehMestre = ns.permissions.ehMestre();
        const modo = amb?.modoAudioMesa || "centralizado";
        const centralizado = modo === "centralizado";
        const naSegundaTela = modo === "segunda-tela";
        const bloquearJogador = (!ehMestre && centralizado) || naSegundaTela;

        const btnAtivar = document.getElementById("btn-ativar-audio-mesa");
        const boxVol = document.getElementById("audio-controles-locais");
        if (btnAtivar) {
            btnAtivar.hidden = bloquearJogador ? false : audioHabilitado;
            btnAtivar.disabled = bloquearJogador;
            btnAtivar.textContent = naSegundaTela
                ? "Áudio na TV (/tela)"
                : (bloquearJogador ? "Áudio na Mesa (Mestre)" : "Ativar Áudio da Mesa");
        }
        if (boxVol) boxVol.hidden = bloquearJogador || !audioHabilitado;
        const btnMudo = document.getElementById("btn-audio-mudo");
        if (btnMudo && ns.icons) {
            btnMudo.replaceChildren(ns.icons.criar(audioMudo ? "audio-mudo" : "audio-ativo", { tamanho: 15 }));
        }
        if (!amb) {
            pararTodosLoopsLocais({ comFade: false });
            return;
        }
        sincronizarLoopsLocais(amb, bloquearJogador);
        if (!bloquearJogador && audioHabilitado) {
            const ef = amb.ultimoEfeito;
            if (ef && ef.url && ((ef.id && ef.id !== ultimoEfeitoId) || (!ef.id && ef.ts > ultimoEfeitoTs))) {
                ultimoEfeitoId = ef.id || "";
                ultimoEfeitoTs = ef.ts || Date.now();
                tocarSfxLocal(ef.url);
            }
        }
    }

    function atualizarDatalistEtiquetas(faixas) {
        const dl = document.getElementById("datalist-audio-etiquetas");
        if (!dl) return;
        const conjunto = new Set(ETIQUETAS_PADRAO);
        faixas.forEach(f => {
            if (f?.etiqueta) conjunto.add(f.etiqueta);
        });
        dl.innerHTML = "";
        Array.from(conjunto).sort((a, b) => a.localeCompare(b, "pt-BR")).forEach(tag => {
            const opt = document.createElement("option");
            opt.value = tag;
            dl.appendChild(opt);
        });
    }

    function renderizarPainelAudioEscudo() {
        const camp = getCampMestre();
        if (!camp) return;
        const amb = garantirEstruturaAmbiencia(camp);
        const faixas = amb.faixasCustom;

        const tagsUnicas = Array.from(new Set(faixas.map(f => f.etiqueta).filter(Boolean)))
            .sort((a, b) => a.localeCompare(b, "pt-BR"));
        if (filtroEtiquetaAtual !== "todas" && !tagsUnicas.includes(filtroEtiquetaAtual)) {
            filtroEtiquetaAtual = "todas";
        }
        atualizarDatalistEtiquetas(faixas);

        const selFiltro = document.getElementById("escudo-audio-filtro-tag");
        if (selFiltro) {
            selFiltro.innerHTML = '<option value="todas">Todas as Etiquetas</option>';
            tagsUnicas.forEach(tag => {
                const o = document.createElement("option");
                o.value = tag;
                o.textContent = tag;
                selFiltro.appendChild(o);
            });
            selFiltro.value = filtroEtiquetaAtual;
        }

        const detalhes = document.getElementById("detalhes-gerenciar-sons");
        if (detalhes && faixas.length === 0 && !acordeaoAutoAberto) {
            detalhes.open = true;
            acordeaoAutoAberto = true;
        }

        const filtradas = faixas.filter(f => filtroEtiquetaAtual === "todas" || f.etiqueta === filtroEtiquetaAtual);

        const chkCentral = document.getElementById("chk-audio-centralizado");
        if (chkCentral) chkCentral.checked = (amb.modoAudioMesa || "centralizado") === "centralizado";
        const selModoAudio = document.getElementById("sel-modo-audio-mesa");
        if (selModoAudio) selModoAudio.value = amb.modoAudioMesa || "centralizado";

        // Mixer de camadas ativas (volume individual + fade-out rápido)
        const boxMixer = document.getElementById("escudo-audio-mixer-ativo");
        if (boxMixer) {
            boxMixer.innerHTML = "";
            if (!amb.loopsAtivos.length) {
                boxMixer.innerHTML = '<small class="texto-suave">Nenhuma camada tocando. Clique em 1 ou mais loops abaixo para misturar.</small>';
            } else {
                amb.loopsAtivos.forEach(item => {
                    const row = document.createElement("div");
                    row.className = "item-mixer-camada";
                    const nome = document.createElement("strong");
                    nome.textContent = item.nome || "Loop";
                    const pct = Math.round((Number(item.volume) || 0.75) * 100);
                    const slider = document.createElement("input");
                    slider.type = "range";
                    slider.min = "5";
                    slider.max = "100";
                    slider.value = String(pct);
                    slider.setAttribute("aria-label", `Volume de ${item.nome || "camada"}`);
                    const lblPct = document.createElement("span");
                    lblPct.className = "mixer-pct";
                    lblPct.textContent = `${pct}%`;
                    slider.addEventListener("input", () => {
                        const v = Math.max(5, Math.min(100, parseInt(slider.value, 10) || 75));
                        lblPct.textContent = `${v}%`;
                        ajustarVolumeCamadaLoop(item.faixaId, v / 100);
                    });
                    const bParar = document.createElement("button");
                    bParar.type = "button";
                    bParar.className = "btn-remover-linha";
                    bParar.title = "Fade-out e parar esta camada";
                    bParar.textContent = "×";
                    bParar.addEventListener("click", () => definirLoopAmbiencia(item.faixaId));
                    row.append(nome, slider, lblPct, bParar);
                    boxMixer.appendChild(row);
                });
            }
        }

        // Barra de Acesso Rápido: Loops
        const boxLoops = document.getElementById("escudo-audio-loops");
        if (boxLoops) {
            boxLoops.innerHTML = "";
            const btnSilencio = document.createElement("button");
            btnSilencio.type = "button";
            const emSilencio = amb.loopsAtivos.length === 0;
            btnSilencio.className = "btn-som-rapido btn-som-silencio" + (emSilencio ? " ativo-tocando" : "");
            btnSilencio.append(
                ns.icons.criar("audio-mudo", { tamanho: 15 }),
                Object.assign(document.createElement("span"), { className: "som-nome-btn", textContent: "Silenciar Tudo" })
            );
            btnSilencio.addEventListener("click", () => definirLoopAmbiencia("nenhum"));
            boxLoops.appendChild(btnSilencio);

            const loopsRapidos = filtradas.filter(f => f.tipo === "loop" && f.acessoRapido !== false);
            if (loopsRapidos.length === 0) {
                const aviso = document.createElement("small");
                aviso.className = "texto-suave";
                aviso.style.alignSelf = "center";
                aviso.textContent = faixas.length === 0
                    ? "Envie seus arquivos de áudio abaixo para criar botões rápidos."
                    : "Nenhum loop fixado neste filtro.";
                boxLoops.appendChild(aviso);
            } else {
                loopsRapidos.forEach(fc => {
                    const ativo = amb.loopsAtivos.some(l => l.faixaId === fc.id || l.url === fc.url);
                    const b = document.createElement("button");
                    b.type = "button";
                    b.className = "btn-som-rapido btn-som-loop" + (ativo ? " ativo-tocando" : "");
                    b.title = ativo ? "Clique para desligar esta camada (fade-out)" : `Somar camada de loop: ${fc.nome}`;

                    const chip = document.createElement("span");
                    chip.className = "som-tag-chip";
                    chip.textContent = fc.etiqueta || "Ambiente";
                    const nome = document.createElement("span");
                    nome.className = "som-nome-btn";
                    nome.textContent = fc.nome;
                    b.append(chip, nome);
                    b.addEventListener("click", () => definirLoopAmbiencia(fc.id));
                    boxLoops.appendChild(b);
                });
            }
        }

        // Barra de Acesso Rápido: Efeitos Pontuais (SFX)
        const boxSfx = document.getElementById("escudo-audio-sfx");
        if (boxSfx) {
            boxSfx.innerHTML = "";
            const sfxRapidos = filtradas.filter(f => f.tipo === "sfx" && f.acessoRapido !== false);
            if (sfxRapidos.length === 0) {
                const aviso = document.createElement("small");
                aviso.className = "texto-suave";
                aviso.textContent = "Nenhum efeito pontual fixado para este filtro.";
                boxSfx.appendChild(aviso);
            } else {
                sfxRapidos.forEach(fc => {
                    const b = document.createElement("button");
                    b.type = "button";
                    b.className = "btn-som-rapido btn-som-sfx";
                    b.title = `Disparar efeito: ${fc.nome}`;

                    const chip = document.createElement("span");
                    chip.className = "som-tag-chip";
                    chip.textContent = fc.etiqueta || "SFX";
                    const nome = document.createElement("span");
                    nome.className = "som-nome-btn";
                    nome.textContent = fc.nome;
                    b.append(chip, nome);
                    b.addEventListener("click", () => dispararEfeitoAmbiencia(fc.id));
                    boxSfx.appendChild(b);
                });
            }
        }

        // Mantém o seletor de som do Timer Proporcional sincronizado com o Soundboard
        ns.relogio?.atualizarOpcoesSomTimer?.();

        // Lista de gerenciamento inline
        const listaGer = document.getElementById("escudo-audio-gerenciar-lista");
        if (listaGer) {
            listaGer.innerHTML = "";
            if (faixas.length === 0) {
                listaGer.innerHTML = '<small class="texto-suave">Biblioteca vazia. Envie arquivos MP3, OGG, WAV, M4A ou WebM acima.</small>';
                return;
            }
            if (filtradas.length === 0) {
                listaGer.innerHTML = '<small class="texto-suave">Nenhum som corresponde à etiqueta selecionada.</small>';
                return;
            }

            filtradas.forEach(fc => {
                const row = document.createElement("div");
                row.className = "item-som-gerenciar";
                const ehAtivoLoop = Boolean(fc.tipo === "loop" && amb.loopsAtivos.some(l => l.faixaId === fc.id || l.url === fc.url));

                const btnPlay = document.createElement("button");
                btnPlay.type = "button";
                btnPlay.className = "btn-mini " + (ehAtivoLoop ? "btn-perigo" : (fc.tipo === "loop" ? "btn-refugio" : "btn-posicao"));
                btnPlay.title = fc.tipo === "loop" ? (ehAtivoLoop ? "Parar loop" : "Iniciar loop") : "Tocar efeito";
                btnPlay.replaceChildren(ns.icons.criar(fc.tipo === "loop" ? (ehAtivoLoop ? "stop" : "play") : "audio-efeito", { tamanho: 13 }));
                btnPlay.addEventListener("click", () => {
                    if (fc.tipo === "loop") definirLoopAmbiencia(fc.id);
                    else dispararEfeitoAmbiencia(fc.id);
                });

                const inpNome = document.createElement("input");
                inpNome.type = "text";
                inpNome.value = fc.nome;
                inpNome.maxLength = 48;
                inpNome.className = "som-edit-nome";
                inpNome.setAttribute("aria-label", "Nome do som");
                inpNome.addEventListener("change", () => {
                    const novo = inpNome.value.trim().slice(0, 48) || "Som Personalizado";
                    fc.nome = novo;
                    if (amb.loopAtivo === fc.id) amb.loopAtivoNome = novo;
                    emitirAmbiencia();
                    renderizarPainelAudioEscudo();
                });

                const inpTag = document.createElement("input");
                inpTag.type = "text";
                inpTag.value = fc.etiqueta || "Ambiente";
                inpTag.maxLength = 28;
                inpTag.setAttribute("list", "datalist-audio-etiquetas");
                inpTag.className = "som-edit-tag";
                inpTag.setAttribute("aria-label", "Etiqueta do som");
                inpTag.addEventListener("change", () => {
                    fc.etiqueta = inpTag.value.trim().slice(0, 28) || "Ambiente";
                    emitirAmbiencia();
                    renderizarPainelAudioEscudo();
                });

                const selTipo = document.createElement("select");
                selTipo.className = "som-edit-tipo";
                selTipo.setAttribute("aria-label", "Modo de reprodução");
                selTipo.innerHTML = '<option value="loop">Loop</option><option value="sfx">SFX</option>';
                selTipo.value = fc.tipo === "sfx" ? "sfx" : "loop";
                selTipo.addEventListener("change", () => {
                    fc.tipo = selTipo.value === "sfx" ? "sfx" : "loop";
                    if (fc.tipo === "sfx" && amb.loopsAtivos.some(l => l.faixaId === fc.id)) {
                        amb.loopsAtivos = amb.loopsAtivos.filter(l => l.faixaId !== fc.id);
                        sincronizarCamposLegadosLoop(amb);
                        sincronizarAudioCliente();
                    }
                    emitirAmbiencia();
                    renderizarPainelAudioEscudo();
                });

                const btnRapido = document.createElement("button");
                btnRapido.type = "button";
                btnRapido.className = "btn-mini " + (fc.acessoRapido !== false ? "btn-refugio" : "btn-secundario");
                btnRapido.textContent = fc.acessoRapido !== false ? "Fixado" : "Fixar";
                btnRapido.title = fc.acessoRapido !== false ? "Remover do Acesso Rápido" : "Fixar no Acesso Rápido";
                btnRapido.addEventListener("click", () => {
                    fc.acessoRapido = fc.acessoRapido === false;
                    emitirAmbiencia();
                    renderizarPainelAudioEscudo();
                });

                const btnDel = document.createElement("button");
                btnDel.type = "button";
                btnDel.className = "btn-remover-linha";
                btnDel.title = "Remover som da biblioteca";
                btnDel.textContent = "×";
                btnDel.addEventListener("click", () => {
                    if (!confirm(`Remover o som "${fc.nome}" da biblioteca?`)) return;
                    amb.loopsAtivos = amb.loopsAtivos.filter(l => l.faixaId !== fc.id && l.url !== fc.url);
                    amb.faixasCustom = amb.faixasCustom.filter(x => x.id !== fc.id);
                    sincronizarCamposLegadosLoop(amb);
                    emitirAmbiencia();
                    sincronizarAudioCliente();
                    renderizarPainelAudioEscudo();
                });

                row.append(btnPlay, inpNome, inpTag, selTipo, btnRapido, btnDel);
                listaGer.appendChild(row);
            });
        }
    }

    async function enviarSonsCustom(e) {
        e.preventDefault();
        if (!ns.permissions.ehMestre()) return;
        const inputArq = document.getElementById("input-audio-arquivo");
        const inpNome = document.getElementById("audio-novo-nome");
        const inpTag = document.getElementById("audio-nova-etiqueta");
        const selTipo = document.getElementById("audio-novo-tipo");
        const chkRapido = document.getElementById("audio-novo-rapido");
        const btnSubmit = document.getElementById("btn-audio-upload");

        const arquivos = Array.from(inputArq?.files || []);
        if (arquivos.length === 0) {
            ns.app.definirStatus("Selecione ao menos um arquivo de áudio para adicionar.");
            inputArq?.focus();
            return;
        }

        const nomeBase = (inpNome?.value || "").trim().slice(0, 48);
        const etiqueta = (inpTag?.value || "").trim().slice(0, 28) || "Ambiente";
        const tipo = selTipo?.value === "sfx" ? "sfx" : "loop";
        const acessoRapido = chkRapido ? Boolean(chkRapido.checked) : true;

        if (btnSubmit) btnSubmit.disabled = true;
        const cM = getCampMestre();
        const amb = garantirEstruturaAmbiencia(cM);
        let adicionados = 0;

        try {
            for (const arq of arquivos) {
                ns.app.definirStatus(`Processando áudio "${arq.name}"...`);
                let urlFinal = "";
                const up = await ns.imagens.enviarMidiaParaServidor("audio", arq, arq.name);
                if (up.ok) {
                    urlFinal = up.url;
                } else if (up.motivo === "sem-lan") {
                    if (arq.size <= LIMITE_AUDIO_SOLO_BYTES) {
                        urlFinal = await lerArquivoComoDataUrl(arq);
                    } else {
                        alert(`"${arq.name}" excede 3 MB para o modo Solo/Offline. Inicie o Servidor Local LAN (iniciar-mesa-lan ou node server/server.js), que suporta arquivos de até 20 MB.`);
                        continue;
                    }
                } else {
                    alert(up.erro || `Falha ao enviar "${arq.name}".`);
                    continue;
                }

                const nomeFinal = (arquivos.length === 1 && nomeBase)
                    ? nomeBase
                    : (arq.name.replace(/\.[^.]+$/, "").slice(0, 48) || "Som Personalizado");

                amb.faixasCustom.push({
                    id: ns.db.gerarId("aud"),
                    nome: nomeFinal,
                    etiqueta,
                    tipo,
                    acessoRapido,
                    url: urlFinal
                });
                adicionados++;
            }

            if (adicionados > 0) {
                if (inputArq) inputArq.value = "";
                if (inpNome) inpNome.value = "";
                emitirAmbiencia();
                renderizarPainelAudioEscudo();
                ns.app.definirStatus(adicionados === 1 ? "Som adicionado à biblioteca da mesa!" : `${adicionados} sons adicionados à biblioteca da mesa!`);
            }
        } catch (err) {
            alert(err?.message || "Erro ao adicionar arquivo de áudio.");
        } finally {
            if (btnSubmit) btnSubmit.disabled = false;
        }
    }

    /* -----------------------------
       Presets de Cena (Combo em 1 Clique)
    ----------------------------- */

    function emitirPresetsCena() {
        const cM = getCampMestre();
        if (!cM) return;
        ns.app.emitirPatch("campanha", "", "presetsCena", cM.presetsCena);
        ns.app.agendarSalvamento();
    }

    function listarTodosCenarios(camp) {
        const out = [];
        const cs = camp?.cenariosSetores;
        if (!cs || typeof cs !== "object") return out;
        Object.entries(cs).forEach(([chave, lista]) => {
            if (!Array.isArray(lista)) return;
            const coord = chave.includes(":") ? chave.split(":")[1] : chave;
            lista.forEach(c => {
                if (c && c.url) out.push({ setorChave: chave, coord, cenario: c });
            });
        });
        return out;
    }

    function popularSelectCenariosPreset() {
        const sel = document.getElementById("preset-cenario-select");
        if (!sel) return;
        const cM = getCampMestre();
        if (!cM) return;
        const valAnt = sel.value;
        sel.innerHTML = '<option value="">(Nenhuma — manter cenário atual)</option>';
        listarTodosCenarios(cM).forEach(item => {
            const o = document.createElement("option");
            o.value = `${item.setorChave}::${item.cenario.id}`;
            o.textContent = `[${item.coord}] ${item.cenario.titulo || "Cenário"}`;
            sel.appendChild(o);
        });
        if (Array.from(sel.options).some(o => o.value === valAnt)) sel.value = valAnt;
    }

    function capturarEstadoParaFormPreset() {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        popularSelectCenariosPreset();
        const det = document.getElementById("detalhes-criar-preset");
        if (det) det.open = true;
        const selClima = document.getElementById("preset-clima");
        const selAm = document.getElementById("preset-ameaca");
        const selCen = document.getElementById("preset-cenario-select");
        const inpNome = document.getElementById("preset-nome");
        const climaAtual = document.getElementById("escudo-clima-rapido")?.value || cM.spotlight?.clima || "limpo";
        if (selClima) selClima.value = climaAtual;
        if (selAm) selAm.value = String(cM.nivelAmeacaGlobal ?? 1);
        if (selCen && cM.spotlight?.ativo && cM.spotlight.imagemUrl) {
            const achado = listarTodosCenarios(cM).find(it => it.cenario.url === cM.spotlight.imagemUrl);
            if (achado) selCen.value = `${achado.setorChave}::${achado.cenario.id}`;
        }
        inpNome?.focus();
    }

    function aplicarPresetCena(presetId) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const preset = (cM.presetsCena || []).find(p => p && p.id === presetId);
        if (!preset) return;

        // 1. Clima
        const clima = CLIMAS.some(c => c.id === preset.clima) ? preset.clima : "limpo";
        atualizarBotoesClima(clima);

        // 2. Cenário / Spotlight
        let pinos = [];
        let imgUrl = preset.imagemUrl || "";
        let titCena = preset.tituloCena || preset.nome;
        let subCena = preset.subtituloCena || "";
        if (preset.setorChave && preset.cenarioId && cM.cenariosSetores?.[preset.setorChave]) {
            const cen = cM.cenariosSetores[preset.setorChave].find(x => x && x.id === preset.cenarioId);
            if (cen) {
                imgUrl = cen.url;
                titCena = cen.titulo || titCena;
                subCena = `Setor ${preset.setorChave.split(":")[1] || ""}`;
                pinos = cen.pinos || [];
                cen.clima = clima;
                emitirCenariosSetor();
            }
        }
        if (imgUrl && preset.projetarSpotlight) {
            projetarCena({
                tipo: "cenario",
                titulo: titCena,
                subtitulo: subCena,
                imagemUrl: imgUrl,
                clima,
                pinos,
                destinatarios: "todos"
            });
        } else {
            aplicarClimaGlobal(clima);
        }

        // 3. Camadas de áudio (fade cruzado suave)
        const amb = garantirEstruturaAmbiencia(cM);
        if (!audioHabilitado) audioHabilitado = true;
        const novasCamadas = [];
        (preset.loopsAtivos || []).forEach(lp => {
            if (novasCamadas.length >= MAX_LOOPS_SIMULTANEOS) return;
            const faixa = amb.faixasCustom.find(f => f && f.tipo === "loop" && f.id === lp.faixaId);
            if (!faixa) return;
            novasCamadas.push({
                faixaId: faixa.id,
                url: faixa.url,
                nome: faixa.nome,
                volume: Math.max(0.05, Math.min(1, Number(lp.volume) || 0.75))
            });
        });
        amb.loopsAtivos = novasCamadas;
        sincronizarCamposLegadosLoop(amb);
        emitirAmbiencia();
        sincronizarAudioCliente();
        renderizarPainelAudioEscudo();

        // 4. Nível de Ameaça Global (se definido)
        if (preset.nivelAmeaca !== null && preset.nivelAmeaca !== undefined) {
            cM.nivelAmeacaGlobal = Math.max(0, Math.min(6, parseInt(preset.nivelAmeaca, 10) || 0));
            ns.app.emitirPatch("campanha", "", "nivelAmeacaGlobal", cM.nivelAmeacaGlobal);
            ns.app.agendarSalvamento();
            ns.imersao?.renderizar?.();
        }

        ns.imersao?.registrarLog("cena", `Preset de cena ativado: "${preset.nome}".`, { destaque: true });
        ns.app.definirStatus(`Preset "${preset.nome}" ativado!`);
    }

    function salvarNovoPresetCena(e) {
        e.preventDefault();
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const nome = (document.getElementById("preset-nome")?.value || "").trim().slice(0, 48);
        if (!nome) return;
        const clima = document.getElementById("preset-clima")?.value || "limpo";
        const amRaw = document.getElementById("preset-ameaca")?.value;
        const nivelAmeaca = amRaw === "" || amRaw === undefined ? null : Math.max(0, Math.min(6, parseInt(amRaw, 10) || 0));
        const cenVal = document.getElementById("preset-cenario-select")?.value || "";
        const capAudio = Boolean(document.getElementById("preset-capturar-audio")?.checked);
        const projetarSpotlight = Boolean(document.getElementById("preset-projetar")?.checked);

        let setorChave = "";
        let cenarioId = "";
        let imagemUrl = "";
        let tituloCena = nome;
        let subtituloCena = "";
        if (cenVal.includes("::")) {
            const [sk, cid] = cenVal.split("::");
            const cen = cM.cenariosSetores?.[sk]?.find(x => x && x.id === cid);
            if (cen) {
                setorChave = sk;
                cenarioId = cid;
                imagemUrl = cen.url;
                tituloCena = cen.titulo || nome;
                subtituloCena = `Setor ${sk.split(":")[1] || ""}`;
            }
        }

        const amb = garantirEstruturaAmbiencia(cM);
        const loopsAtivos = capAudio
            ? amb.loopsAtivos.slice(0, MAX_LOOPS_SIMULTANEOS).map(l => ({ faixaId: l.faixaId, volume: l.volume }))
            : [];

        if (!Array.isArray(cM.presetsCena)) cM.presetsCena = [];
        cM.presetsCena.push({
            id: ns.db.gerarId("pre"),
            nome,
            clima,
            nivelAmeaca,
            setorChave,
            cenarioId,
            imagemUrl,
            tituloCena,
            subtituloCena,
            projetarSpotlight,
            loopsAtivos
        });
        document.getElementById("preset-nome").value = "";
        emitirPresetsCena();
        renderizarPresetsCenaEscudo();
        ns.app.definirStatus(`Preset "${nome}" salvo!`);
    }

    function renderizarPresetsCenaEscudo() {
        const box = document.getElementById("escudo-presets-lista");
        if (!box) return;
        const cM = getCampMestre();
        if (!cM) return;
        popularSelectCenariosPreset();
        const lista = Array.isArray(cM.presetsCena) ? cM.presetsCena : [];
        box.innerHTML = "";
        if (lista.length === 0) {
            box.innerHTML = '<small class="texto-suave">Nenhum preset salvo. Configure clima, áudio e cenário e clique em <strong>Capturar Cena Atual</strong>.</small>';
            return;
        }
        lista.forEach(p => {
            const card = document.createElement("div");
            card.className = "card-preset-cena";

            const btnAtivar = document.createElement("button");
            btnAtivar.type = "button";
            btnAtivar.className = "btn-disparar-preset";
            const infoClima = obterInfoClima(p.clima);
            const nomeEl = document.createElement("strong");
            nomeEl.textContent = p.nome;
            const chips = document.createElement("div");
            chips.className = "preset-meta-chips";
            const c1 = document.createElement("span");
            c1.className = "som-tag-chip";
            c1.textContent = infoClima.rotulo;
            chips.appendChild(c1);
            if (Array.isArray(p.loopsAtivos) && p.loopsAtivos.length > 0) {
                const c2 = document.createElement("span");
                c2.className = "som-tag-chip";
                c2.textContent = `${p.loopsAtivos.length} som(ns)`;
                chips.appendChild(c2);
            }
            if (p.nivelAmeaca !== null && p.nivelAmeaca !== undefined) {
                const c3 = document.createElement("span");
                c3.className = "som-tag-chip";
                c3.textContent = `Ameaça ${p.nivelAmeaca}`;
                chips.appendChild(c3);
            }
            if (p.imagemUrl) {
                const c4 = document.createElement("span");
                c4.className = "som-tag-chip";
                c4.textContent = "Spotlight";
                chips.appendChild(c4);
            }
            btnAtivar.append(nomeEl, chips);
            btnAtivar.addEventListener("click", () => aplicarPresetCena(p.id));

            const btnDel = document.createElement("button");
            btnDel.type = "button";
            btnDel.className = "btn-remover-linha";
            btnDel.title = "Excluir preset";
            btnDel.textContent = "×";
            btnDel.addEventListener("click", () => {
                if (!confirm(`Excluir o preset "${p.nome}"?`)) return;
                cM.presetsCena = cM.presetsCena.filter(x => x.id !== p.id);
                emitirPresetsCena();
                renderizarPresetsCenaEscudo();
            });

            card.append(btnAtivar, btnDel);
            box.appendChild(card);
        });
    }

    function renderizar() {
        renderizarSpotlight();
        sincronizarAudioCliente();
        renderizarPainelAudioEscudo();
        renderizarPresetsCenaEscudo();
        if (document.getElementById("modal-cenarios-setor")?.open) {
            renderizarModalCenarios();
        }
        gerenciarLoopClima();
    }

    function configurarEventosCanvasClima() {
        alvosClima.forEach(alvo => {
            document.getElementById(alvo.btnPausaId)?.addEventListener("click", alternarPausaClima);
            document.getElementById(alvo.modalId)?.addEventListener("close", gerenciarLoopClima);
            document.getElementById(alvo.imgId)?.addEventListener("load", () => {
                alvo.sementeInicializada = "";
                gerenciarLoopClima();
            });
        });

        if (typeof ResizeObserver === "function") {
            resizeObserverClima = new ResizeObserver(() => {
                if (document.getElementById("modal-cenarios-setor")?.open || document.getElementById("modal-spotlight")?.open) {
                    gerenciarLoopClima();
                }
            });
            alvosClima.forEach(alvo => {
                const wrap = document.getElementById(alvo.wrapperId);
                if (wrap) resizeObserverClima.observe(wrap);
            });
        }

        if (mediaReducedMotion) {
            const aoMudarPref = () => gerenciarLoopClima();
            if (typeof mediaReducedMotion.addEventListener === "function") {
                mediaReducedMotion.addEventListener("change", aoMudarPref);
            } else if (typeof mediaReducedMotion.addListener === "function") {
                mediaReducedMotion.addListener(aoMudarPref);
            }
        }
    }

    function inicializar() {
        try {
            const v = parseFloat(localStorage.getItem(CHAVE_AUDIO_VOL));
            if (Number.isFinite(v)) audioVolume = Math.max(0, Math.min(1, v));
            audioMudo = localStorage.getItem(CHAVE_AUDIO_MUDO) === "1";
            climaAnimacaoPausada = localStorage.getItem(CHAVE_CLIMA_PAUSADO) === "1";
        } catch (_e) { /* ignore */ }

        configurarEventosCanvasClima();

        const sliderVol = document.getElementById("input-audio-volume");
        if (sliderVol) {
            sliderVol.value = String(Math.round(audioVolume * 100));
            sliderVol.addEventListener("input", () => {
                audioVolume = Math.max(0, Math.min(1, (parseInt(sliderVol.value, 10) || 0) / 100));
                try { localStorage.setItem(CHAVE_AUDIO_VOL, String(audioVolume)); } catch (_e) { /* ignore */ }
                atualizarVolumeGain();
            });
        }
        document.getElementById("btn-ativar-audio-mesa")?.addEventListener("click", () => {
            audioHabilitado = true;
            sincronizarAudioCliente();
            ns.app.definirStatus("Áudio da mesa ativado neste dispositivo.");
        });
        document.getElementById("btn-audio-mudo")?.addEventListener("click", () => {
            audioMudo = !audioMudo;
            try { localStorage.setItem(CHAVE_AUDIO_MUDO, audioMudo ? "1" : "0"); } catch (_e) { /* ignore */ }
            atualizarVolumeGain();
            sincronizarAudioCliente();
        });

        // Controles do Modal de Cenários
        document.getElementById("btn-cenario-upload")?.addEventListener("click", () => {
            document.getElementById("input-cenario-arquivo")?.click();
        });
        document.getElementById("input-cenario-arquivo")?.addEventListener("change", async function () {
            const arq = this.files?.[0];
            this.value = "";
            if (arq) await enviarImagemCenario(arq);
        });
        document.getElementById("btn-cenario-zoom-mais")?.addEventListener("click", () => {
            zoomCenario = Math.min(2.5, Math.round((zoomCenario + 0.5) * 10) / 10);
            renderizarModalCenarios();
        });
        document.getElementById("btn-cenario-zoom-menos")?.addEventListener("click", () => {
            zoomCenario = Math.max(1, Math.round((zoomCenario - 0.5) * 10) / 10);
            renderizarModalCenarios();
        });
        document.getElementById("btn-cenario-zoom-reset")?.addEventListener("click", () => {
            zoomCenario = 1;
            renderizarModalCenarios();
        });
        document.getElementById("cenario-sel-clima")?.addEventListener("change", (e) => {
            aplicarClimaGlobal(e.target.value);
        });
        document.getElementById("btn-cenario-aplicar-sugestao-clima")?.addEventListener("click", () => {
            if (sugestaoClimaPendente) aplicarClimaGlobal(sugestaoClimaPendente);
        });
        document.getElementById("btn-escudo-aplicar-sugestao-clima")?.addEventListener("click", () => {
            if (sugestaoClimaPendente) aplicarClimaGlobal(sugestaoClimaPendente);
        });
        document.getElementById("escudo-clima-rapido")?.addEventListener("change", (e) => {
            aplicarClimaGlobal(e.target.value);
        });
        document.querySelectorAll(".btn-clima[data-clima-btn]").forEach(btn => {
            btn.addEventListener("click", () => aplicarClimaGlobal(btn.dataset.climaBtn));
        });

        // Pinos interativos
        document.getElementById("btn-cenario-modo-pino")?.addEventListener("click", () => {
            modoPosicionarPino = !modoPosicionarPino;
            pinoCoordTemp = null;
            renderizarModalCenarios();
        });
        document.getElementById("cenario-imagem-ativa")?.addEventListener("click", (e) => {
            if (!modoPosicionarPino || !ns.permissions.ehMestre()) return;
            const rect = e.target.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
            pinoCoordTemp = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
            renderizarModalCenarios();
        });
        document.getElementById("form-cenario-pino")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const cM = getCampMestre();
            const atual = obterCenarioAtual();
            if (!cM || !atual || !pinoCoordTemp || !ns.permissions.ehMestre()) return;
            const target = cM.cenariosSetores?.[setorModalAtual]?.find(x => x.id === atual.id);
            if (!target) return;
            if (!Array.isArray(target.pinos)) target.pinos = [];
            target.pinos.push({
                id: ns.db.gerarId("pin"),
                x: pinoCoordTemp.x,
                y: pinoCoordTemp.y,
                tipo: document.getElementById("pino-tipo")?.value || "pdi",
                titulo: (document.getElementById("pino-titulo")?.value || "").trim() || "Ponto de Interesse",
                descricao: (document.getElementById("pino-descricao")?.value || "").trim(),
                visibilidade: document.getElementById("pino-visibilidade")?.value === "todos" ? "todos" : "mestre"
            });
            document.getElementById("pino-titulo").value = "";
            document.getElementById("pino-descricao").value = "";
            pinoCoordTemp = null;
            modoPosicionarPino = false;
            emitirCenariosSetor();
            renderizarModalCenarios();
        });
        document.getElementById("btn-pino-cancelar")?.addEventListener("click", () => {
            pinoCoordTemp = null;
            modoPosicionarPino = false;
            renderizarModalCenarios();
        });

        // Spotlight
        document.getElementById("btn-cenario-projetar")?.addEventListener("click", () => {
            const atual = obterCenarioAtual();
            if (!atual) return;
            const dest = document.getElementById("cenario-spotlight-alvo")?.value || "todos";
            const [, coord] = setorModalAtual.split(":");
            projetarCena({
                tipo: "cenario",
                titulo: atual.titulo || `Setor ${coord}`,
                subtitulo: `Setor ${coord}`,
                imagemUrl: atual.url,
                clima: atual.clima || "limpo",
                pinos: atual.pinos || [],
                destinatarios: dest
            });
        });
        document.getElementById("btn-spotlight-encerrar")?.addEventListener("click", encerrarSpotlight);
        document.getElementById("btn-escudo-encerrar-spotlight")?.addEventListener("click", encerrarSpotlight);
        document.getElementById("btn-spotlight-minimizar")?.addEventListener("click", () => {
            spotlightMinimizado = true;
            document.getElementById("modal-spotlight")?.close();
        });
        document.getElementById("btn-spotlight-ativo-topo")?.addEventListener("click", () => {
            if (ns.permissions.ehMestre()) encerrarSpotlight();
            else {
                spotlightMinimizado = false;
                renderizarSpotlight();
            }
        });

        // Soundboard Personalizado (Upload, Etiquetas e Filtro)
        document.getElementById("escudo-audio-filtro-tag")?.addEventListener("change", (e) => {
            filtroEtiquetaAtual = e.target.value || "todas";
            renderizarPainelAudioEscudo();
        });
        document.getElementById("input-audio-arquivo")?.addEventListener("change", function () {
            const inpNome = document.getElementById("audio-novo-nome");
            if (this.files?.length === 1 && inpNome && !inpNome.value.trim()) {
                inpNome.value = this.files[0].name.replace(/\.[^.]+$/, "").slice(0, 48);
            }
        });
        document.getElementById("form-audio-custom")?.addEventListener("submit", enviarSonsCustom);
        document.getElementById("chk-audio-centralizado")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre()) return;
            const cM = getCampMestre();
            const amb = garantirEstruturaAmbiencia(cM);
            amb.modoAudioMesa = e.target.checked ? "centralizado" : "todos";
            emitirAmbiencia();
            sincronizarAudioCliente();
            ns.app.definirStatus(amb.modoAudioMesa === "centralizado"
                ? "Áudio centralizado: tocando apenas no dispositivo do Mestre."
                : "Áudio sincronizado em todos os dispositivos conectados.");
        });
        document.getElementById("sel-modo-audio-mesa")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre()) return;
            const cM = getCampMestre();
            const amb = garantirEstruturaAmbiencia(cM);
            const v = e.target.value;
            amb.modoAudioMesa = ["centralizado", "segunda-tela", "todos"].includes(v) ? v : "centralizado";
            emitirAmbiencia();
            sincronizarAudioCliente();
            ns.app.definirStatus(
                amb.modoAudioMesa === "segunda-tela"
                    ? "Áudio direcionado para a Segunda Tela (/tela)."
                    : (amb.modoAudioMesa === "centralizado"
                        ? "Áudio centralizado no PC do Mestre."
                        : "Áudio sincronizado em todos os dispositivos.")
            );
        });
        document.getElementById("btn-preset-capturar-atual")?.addEventListener("click", capturarEstadoParaFormPreset);
        document.getElementById("form-preset-cena")?.addEventListener("submit", salvarNovoPresetCena);
    }

    ns.cenarios = {
        TIPOS_PINO,
        CLIMAS,
        inicializar,
        renderizar,
        abrirGaleriaSetor,
        contarCenariosVisiveis,
        obterCenariosDoSetor,
        sugerirClimaPorHorario,
        aplicarClimaGlobal,
        projetarCena,
        projetarPnj,
        encerrarSpotlight,
        definirLoopAmbiencia,
        dispararEfeitoAmbiencia,
        aplicarPresetCena
    };

})(window.TWDCampanha);
