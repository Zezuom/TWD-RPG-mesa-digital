/* =====================================
   SEGUNDA TELA / TV DA MESA (/tela)
   Exibição limpa (somente leitura, sem segredos do Mestre)
   Suporta: LAN WebSocket (DISPLAY_HELLO) + BroadcastChannel (Solo/Offline)
   Inclui: Clima animado em Canvas, Abertura/Pausa, Rádio ao vivo e Áudio da TV
===================================== */

(function () {
    "use strict";

    let camp = null;
    let ws = null;
    let canal = null;
    let audioHabilitado = false;
    let loopsTocando = new Map();
    let ultimoSfxId = "";
    let ultimoRadioId = "";
    let timerRadio = null;
    let climaAtual = "limpo";
    let particulas = [];

    const formatarHora = (min) => {
        const m = ((Math.floor(Number(min) || 0) % 1440) + 1440) % 1440;
        return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    };

    const formatarContagem = (seg) => {
        const total = Math.max(0, Math.ceil(Number(seg) || 0));
        return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    };

    /* -----------------------------
       Canvas de Clima Animado
    ----------------------------- */

    const canvas = document.getElementById("tela-clima-canvas");
    const ctx = canvas ? canvas.getContext("2d") : null;

    function redimensionarCanvas() {
        if (!canvas) return;
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    window.addEventListener("resize", redimensionarCanvas);
    redimensionarCanvas();

    function semearParticulas(clima) {
        particulas = [];
        const qtd = clima === "tempestade" ? 130 : (clima === "chuva" ? 80 : (clima === "cinzas" ? 55 : (clima === "neblina" ? 14 : 0)));
        for (let i = 0; i < qtd; i++) {
            particulas.push({
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
                v: clima === "cinzas" ? (0.6 + Math.random() * 1.4) : (clima === "neblina" ? (0.3 + Math.random() * 0.5) : (8 + Math.random() * 8)),
                tam: clima === "neblina" ? (140 + Math.random() * 180) : (clima === "cinzas" ? (2 + Math.random() * 3) : (12 + Math.random() * 14))
            });
        }
    }

    function animarClima() {
        if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (climaAtual === "noite" || climaAtual === "tempestade") {
                ctx.fillStyle = climaAtual === "tempestade" ? "rgba(8, 14, 24, 0.34)" : "rgba(6, 10, 22, 0.42)";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            if (climaAtual === "chuva" || climaAtual === "tempestade") {
                ctx.strokeStyle = "rgba(190, 220, 255, 0.45)";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                particulas.forEach(p => {
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x - 4, p.y + p.tam);
                    p.x -= 2.2;
                    p.y += p.v;
                    if (p.y > canvas.height) { p.y = -20; p.x = Math.random() * (canvas.width + 120); }
                });
                ctx.stroke();
            } else if (climaAtual === "cinzas") {
                ctx.fillStyle = "rgba(255, 196, 130, 0.55)";
                particulas.forEach(p => {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
                    ctx.fill();
                    p.y += p.v;
                    p.x += Math.sin(p.y * 0.02) * 0.8;
                    if (p.y > canvas.height) { p.y = -10; p.x = Math.random() * canvas.width; }
                });
            } else if (climaAtual === "neblina") {
                particulas.forEach(p => {
                    const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.tam);
                    grad.addColorStop(0, "rgba(220, 225, 220, 0.14)");
                    grad.addColorStop(1, "rgba(220, 225, 220, 0)");
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
                    ctx.fill();
                    p.x += p.v;
                    if (p.x - p.tam > canvas.width) p.x = -p.tam;
                });
            }
        }
        requestAnimationFrame(animarClima);
    }
    requestAnimationFrame(animarClima);

    /* -----------------------------
       Áudio Centralizado na TV (Opcional)
    ----------------------------- */

    function tocarChiadoCurto() {
        if (!audioHabilitado) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ac = new Ctx();
            const buf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.08;
            const src = ac.createBufferSource();
            src.buffer = buf;
            src.connect(ac.destination);
            src.start();
        } catch (_e) { /* ignore */ }
    }

    function sincronizarAudioTv() {
        const amb = camp?.ambienciaSonora;
        const permitir = audioHabilitado && amb && (amb.modoAudioMesa === "segunda-tela" || amb.modoAudioMesa === "todos");
        if (!permitir) {
            loopsTocando.forEach(el => { try { el.pause(); } catch (_e) {} });
            loopsTocando.clear();
            return;
        }
        const ativos = Array.isArray(amb.loopsAtivos) ? amb.loopsAtivos : [];
        const idsAtivos = new Set(ativos.map(a => a.faixaId || a.url));
        for (const [k, el] of loopsTocando.entries()) {
            if (!idsAtivos.has(k)) {
                try { el.pause(); } catch (_e) {}
                loopsTocando.delete(k);
            }
        }
        ativos.forEach(it => {
            const chave = it.faixaId || it.url;
            if (!it.url) return;
            let el = loopsTocando.get(chave);
            if (!el) {
                el = new Audio(it.url);
                el.loop = true;
                loopsTocando.set(chave, el);
                el.play().catch(() => {});
            }
            el.volume = Math.max(0, Math.min(1, Number(it.volume) || 0.7));
        });
        const ef = amb.ultimoEfeito;
        if (ef && ef.url && ef.id && ef.id !== ultimoSfxId) {
            ultimoSfxId = ef.id;
            const sfx = new Audio(ef.url);
            sfx.volume = 0.85;
            sfx.play().catch(() => {});
        }
    }

    /* -----------------------------
       Transmissão de Rádio ao Vivo
    ----------------------------- */

    function renderizarRadio(radio) {
        const box = document.getElementById("tela-radio-box");
        const freq = document.getElementById("tela-radio-freq");
        const txt = document.getElementById("tela-radio-texto");
        if (!box || !freq || !txt) return;
        if (!radio || !radio.texto) {
            box.hidden = true;
            ultimoRadioId = "";
            if (timerRadio) { clearInterval(timerRadio); timerRadio = null; }
            return;
        }
        box.hidden = false;
        freq.textContent = `RÁDIO ${radio.frequencia || "104.7 MHz"} • ${radio.remetente || "Sinal Desconhecido"}`;
        if (radio.id === ultimoRadioId) return;
        ultimoRadioId = radio.id;
        if (timerRadio) { clearInterval(timerRadio); timerRadio = null; }
        if (radio.comChiado) tocarChiadoCurto();
        const completo = String(radio.texto);
        let idx = 0;
        txt.textContent = "";
        timerRadio = setInterval(() => {
            idx += 2;
            txt.textContent = completo.slice(0, idx);
            if (idx >= completo.length) {
                clearInterval(timerRadio);
                timerRadio = null;
            }
        }, 38);
    }

    /* -----------------------------
       Renderização Principal
    ----------------------------- */

    function renderizar() {
        if (!camp) return;
        document.getElementById("tela-campanha-nome").textContent = camp.nomeCampanha || "The Walking Dead RPG";
        document.getElementById("tela-relogio").textContent = `Dia ${camp.diaAtual || 1} — ${formatarHora(camp.horaMinutos ?? 480)}`;

        const nivAm = Math.max(0, Math.min(6, parseInt(camp.nivelAmeacaGlobal ?? 1, 10) || 0));
        const detAm = window.TWDCampanha?.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[nivAm];
        document.getElementById("tela-ameaca").textContent = `Ameaça: ${detAm ? detAm.rotulo : nivAm}`;

        const enxEl = document.getElementById("tela-enxame");
        if (enxEl) enxEl.hidden = nivAm < 6;

        // Spotlight / Cenário
        const sp = camp.spotlight || {};
        const bg = document.getElementById("tela-bg-img");
        const tit = document.getElementById("tela-cena-titulo");
        const sub = document.getElementById("tela-cena-sub");
        const st = camp.segundaTela || {};
        const novoClima = sp.ativo && sp.clima ? sp.clima : "limpo";
        if (novoClima !== climaAtual) {
            climaAtual = novoClima;
            semearParticulas(climaAtual);
        }
        if (sp.ativo) {
            if (bg && sp.imagemUrl) bg.src = sp.imagemUrl;
            tit.textContent = sp.titulo || "Cena Ativa";
            sub.textContent = sp.subtitulo || "";
        } else {
            if (bg) bg.src = st.imagemFundo || "assets/imagens/zumbis.png";
            tit.textContent = camp.nomeCampanha || "The Walking Dead RPG";
            sub.textContent = `Dia ${camp.diaAtual || 1} • ${formatarHora(camp.horaMinutos ?? 480)}`;
        }

        // Overlay Abertura / Pausa
        const ov = document.getElementById("tela-overlay-estado");
        if (st.modo === "abertura" || st.modo === "pausa") {
            ov.hidden = false;
            ov.className = "tela-overlay-estado" + (st.modo === "pausa" ? " pausa" : "");
            document.getElementById("tela-overlay-titulo").textContent = st.modo === "pausa" ? "INTERVALO" : (camp.nomeCampanha || "The Walking Dead RPG");
            document.getElementById("tela-overlay-sub").textContent = st.subtituloAbertura || (st.modo === "pausa" ? "A sessão retornará em breve." : "Os mortos não descansam.");
            document.getElementById("tela-overlay-dia").textContent = `DIA ${camp.diaAtual || 1} — ${formatarHora(camp.horaMinutos ?? 480)}`;
        } else {
            ov.hidden = true;
        }

        // PNJs em Cena
        const pnjsBox = document.getElementById("tela-pnjs");
        const emCena = (camp.refugio?.pnjs || []).filter(p => p && p.emCena && p.visibilidade !== "mestre");
        pnjsBox.innerHTML = "";
        if (emCena.length === 0) {
            pnjsBox.innerHTML = '<small style="color:#b8a68e;">Nenhum PNJ em cena.</small>';
        } else {
            emCena.forEach(p => {
                const row = document.createElement("div");
                row.className = "tela-pnj-item";
                const img = document.createElement("img");
                img.src = p.foto || "assets/imagens/logo.png";
                img.alt = p.nome || "PNJ";
                const spN = document.createElement("strong");
                spN.textContent = p.nome || "PNJ";
                row.append(img, spN);
                pnjsBox.appendChild(row);
            });
        }

        // Última pista pública
        const handouts = (camp.pistasHandouts || []).filter(h => h && h.destinatarioTipo === "todos");
        const hCard = document.getElementById("tela-handout-card");
        if (handouts.length > 0) {
            const ult = handouts[handouts.length - 1];
            hCard.hidden = false;
            document.getElementById("tela-handout-titulo").textContent = ult.titulo || "Pista";
            document.getElementById("tela-handout-texto").textContent = String(ult.texto || "").slice(0, 260);
        } else {
            hCard.hidden = true;
        }

        // Mapa atual
        const via = camp.viagens || {};
        const mAtivo = via.mapaAtivo || "virginia";
        const mapaCustom = (via.mapasCustomizados || []).find(mc => mc.id === mAtivo);
        const imgMapa = document.getElementById("tela-mapa-img");
        if (imgMapa) {
            imgMapa.src = mapaCustom ? mapaCustom.imagemUrl : (mAtivo === "georgia" ? "assets/imagens/mapa-georgia.jpg" : "assets/imagens/mapa-virginia.jpg");
        }
        const pos = via.posicaoPorMapa?.[mAtivo] || via.posicaoAtual || "—";
        const refS = camp.refugio?.coordenadaMapa?.setor || "—";
        document.getElementById("tela-mapa-info").textContent = `Refúgio: ${refS} • Posição: ${pos}`;

        // Timer Proporcional
        const t = camp.timerProporcional;
        const bar = document.getElementById("tela-timer-bar");
        if (t && t.ativo) {
            bar.hidden = false;
            document.getElementById("tela-timer-titulo").textContent = `${t.tituloEvento || "Evento"}${t.pausado ? " (PAUSADO)" : ""}`;
            document.getElementById("tela-timer-tempo").textContent = formatarContagem(t.restanteRealSegundos);
            const dur = Math.max(1, Number(t.duracaoRealSegundos) || 1);
            const pct = Math.max(0, Math.min(100, ((dur - (Number(t.restanteRealSegundos) || 0)) / dur) * 100));
            document.getElementById("tela-timer-fill").style.width = `${pct.toFixed(1)}%`;
        } else {
            bar.hidden = true;
        }

        renderizarRadio(st.transmissaoRadio);
        sincronizarAudioTv();
    }

    function aplicarPatchLocal(patch) {
        if (!camp || !patch) return;
        const { entidade, id, caminho, valor } = patch;
        const def = (alvo, pathStr, val) => {
            const partes = String(pathStr || "").split(".").filter(Boolean);
            let cur = alvo;
            for (let i = 0; i < partes.length - 1; i++) {
                if (!cur[partes[i]] || typeof cur[partes[i]] !== "object") cur[partes[i]] = {};
                cur = cur[partes[i]];
            }
            if (partes.length) cur[partes[partes.length - 1]] = val;
        };
        if (entidade === "campanha") {
            if (caminho === "*") Object.assign(camp, valor);
            else def(camp, caminho, valor);
        } else if (entidade === "refugio") {
            if (!camp.refugio) camp.refugio = {};
            if (caminho === "*") Object.assign(camp.refugio, valor);
            else def(camp.refugio, caminho, valor);
        } else if (entidade === "viagens") {
            if (!camp.viagens) camp.viagens = {};
            if (caminho === "*") Object.assign(camp.viagens, valor);
            else def(camp.viagens, caminho, valor);
        } else if (entidade === "personagem" && Array.isArray(camp.personagens)) {
            const idx = camp.personagens.findIndex(p => p && p.id === id);
            if (idx >= 0) {
                if (caminho === "*") camp.personagens[idx] = valor;
                else def(camp.personagens[idx], caminho, valor);
            }
        }
        renderizar();
    }

    function conectarWs() {
        if (!window.location.protocol.startsWith("http")) return;
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        try {
            ws = new WebSocket(`${proto}//${window.location.host}/ws`);
            ws.onopen = () => {
                ws.send(JSON.stringify({ tipo: "DISPLAY_HELLO" }));
            };
            ws.onmessage = (ev) => {
                let msg;
                try { msg = JSON.parse(String(ev.data || "")); } catch (_e) { return; }
                if (msg.tipo === "FULL_SYNC" && msg.campanha) {
                    camp = msg.campanha;
                    renderizar();
                } else if (msg.tipo === "PATCH") {
                    aplicarPatchLocal(msg);
                } else if (msg.tipo === "TIMER_TICK" || msg.tipo === "TIMER_FINISHED") {
                    if (camp) {
                        if (msg.diaAtual !== undefined) camp.diaAtual = msg.diaAtual;
                        if (msg.horaMinutos !== undefined) camp.horaMinutos = msg.horaMinutos;
                        if (msg.timerProporcional) camp.timerProporcional = { ...camp.timerProporcional, ...msg.timerProporcional };
                        if (msg.tipo === "TIMER_FINISHED" && camp.timerProporcional) camp.timerProporcional.ativo = false;
                        renderizar();
                    }
                }
            };
            ws.onclose = () => setTimeout(conectarWs, 2500);
            ws.onerror = () => {};
        } catch (_e) { /* offline */ }
    }

    document.getElementById("btn-tela-ativar-audio")?.addEventListener("click", (e) => {
        audioHabilitado = !audioHabilitado;
        e.currentTarget.classList.toggle("ativo", audioHabilitado);
        e.currentTarget.textContent = audioHabilitado ? "Áudio Ativo na TV" : "Ativar Áudio na TV";
        sincronizarAudioTv();
    });

    if (typeof BroadcastChannel !== "undefined") {
        canal = new BroadcastChannel("twd-segunda-tela");
        canal.onmessage = (ev) => {
            if (ev.data && ev.data.tipo === "FULL_SYNC" && ev.data.campanha) {
                camp = ev.data.campanha;
                renderizar();
            }
        };
    }

    window.addEventListener("DOMContentLoaded", async () => {
        try {
            const local = await window.TWDCampanha?.db?.carregarCampanhaAtiva?.();
            if (local) {
                camp = window.TWDCampanha?.permissions?.sanitizarEstadoParaJogador
                    ? window.TWDCampanha.permissions.sanitizarEstadoParaJogador(local, "", "__display__")
                    : local;
                renderizar();
            }
        } catch (_e) { /* ignore */ }
        conectarWs();
    });
})();
