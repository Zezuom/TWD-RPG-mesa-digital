/* =====================================
   RELÓGIO GLOBAL EM HORAS & TIMER PROPORCIONAL — TWD RPG
   Controla Dia + HH:MM, período do dia com SVG próprio,
   integração automática com projetos do Refúgio à meia-noite
   e Timer Proporcional sincronizado via Servidor LAN (com fallback local).
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    let timerLocalInterval = null;
    let alertaFinalizado = null; // { tituloEvento, diaAtual, horaMinutos, projetosProntos }
    let audioCtxAlerta = null;
    let ultimoPeriodoNotificado = "";

    const getCamp = () => ns.app.obterCampanha();
    const getCampMestre = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();

    function formatarHora(min) {
        const m = ((Math.floor(Number(min) || 0) % 1440) + 1440) % 1440;
        const hh = String(Math.floor(m / 60)).padStart(2, "0");
        const mm = String(m % 60).padStart(2, "0");
        return `${hh}:${mm}`;
    }

    function parseHHMM(str, fallback = 480) {
        const m = String(str || "").trim().match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return fallback;
        const hh = Math.max(0, Math.min(23, parseInt(m[1], 10) || 0));
        const mm = Math.max(0, Math.min(59, parseInt(m[2], 10) || 0));
        return hh * 60 + mm;
    }

    function formatarPeriodo(min) {
        const m = ((Math.floor(Number(min) || 0) % 1440) + 1440) % 1440;
        if (m >= 300 && m < 720) return { id: "manha", rotulo: "Manhã", icone: "periodo-manha" };
        if (m >= 720 && m < 1080) return { id: "tarde", rotulo: "Tarde", icone: "periodo-tarde" };
        if (m >= 1080 && m < 1200) return { id: "anoitecer", rotulo: "Anoitecer", icone: "periodo-anoitecer" };
        return { id: "noite", rotulo: "Noite", icone: "periodo-noite" };
    }

    function formatarContagem(seg) {
        const total = Math.max(0, Math.ceil(Number(seg) || 0));
        const mm = String(Math.floor(total / 60)).padStart(2, "0");
        const ss = String(total % 60).padStart(2, "0");
        return `${mm}:${ss}`;
    }

    function popularSeletorSomTimer() {
        const sel = document.getElementById("timer-som-alerta");
        if (!sel) return;
        const valAtual = sel.value || "bipe";
        sel.innerHTML = "";
        const optBipe = document.createElement("option");
        optBipe.value = "bipe";
        optBipe.textContent = "Bipe sintético (padrão)";
        sel.appendChild(optBipe);

        const faixas = getCampMestre()?.ambienciaSonora?.faixasCustom || [];
        if (Array.isArray(faixas) && faixas.length > 0) {
            const grp = document.createElement("optgroup");
            grp.label = "Sons do Soundboard";
            const ordenadas = [...faixas].sort((a, b) => (a.tipo === "sfx" ? -1 : 1) - (b.tipo === "sfx" ? -1 : 1));
            ordenadas.forEach(f => {
                if (!f || !f.id || !f.url) return;
                const o = document.createElement("option");
                o.value = f.id;
                o.textContent = `${f.nome || "Som"}${f.tipo === "sfx" ? " (SFX)" : " (Loop)"}`;
                grp.appendChild(o);
            });
            if (grp.children.length > 0) sel.appendChild(grp);
        }
        if (Array.from(sel.options).some(o => o.value === valAtual)) {
            sel.value = valAtual;
        }
        const chk = document.getElementById("timer-alerta-sonoro");
        const desab = chk ? !chk.checked : false;
        sel.disabled = desab;
        const btnTestar = document.getElementById("btn-timer-testar-som");
        if (btnTestar) btnTestar.disabled = desab;
    }

    function tocarSomAlertaTimer(somId = "bipe") {
        const id = String(somId || "bipe");
        if (!id || id === "silencioso") return;
        if (id !== "bipe") {
            const camp = getCamp();
            const faixa = (camp?.ambienciaSonora?.faixasCustom || []).find(f => f && (f.id === id || f.url === id));
            if (faixa) {
                if (ns.permissions.ehMestre()) {
                    ns.cenarios?.dispararEfeitoAmbiencia?.(faixa.id);
                }
                return;
            }
        }
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!audioCtxAlerta) audioCtxAlerta = new Ctx();
            if (audioCtxAlerta.state === "suspended") {
                audioCtxAlerta.resume().catch(() => {});
            }
            const agora = audioCtxAlerta.currentTime;
            [0, 0.28, 0.56].forEach((offset, i) => {
                const osc = audioCtxAlerta.createOscillator();
                const gain = audioCtxAlerta.createGain();
                osc.type = "triangle";
                osc.frequency.setValueAtTime(i === 2 ? 620 : 480, agora + offset);
                gain.gain.setValueAtTime(0.001, agora + offset);
                gain.gain.exponentialRampToValueAtTime(0.18, agora + offset + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.001, agora + offset + 0.24);
                osc.connect(gain);
                gain.connect(audioCtxAlerta.destination);
                osc.start(agora + offset);
                osc.stop(agora + offset + 0.25);
            });
        } catch (_err) { /* ignore autoplay restriction */ }
    }

    function avancarRecuperacaoLesoes(camp, deltaMin) {
        if (!camp || deltaMin <= 0 || !Array.isArray(camp.personagens)) return false;
        let algumMudou = false;
        const estimarLimite = (limStr) => {
            if (ns.regras?.estimarMinutosLimiteFatal) return ns.regras.estimarMinutosLimiteFatal(limStr);
            const s = String(limStr || "");
            if (/minuto/i.test(s)) return 10;
            if (/hora/i.test(s)) return 240;
            if (/dia/i.test(s)) return 2880;
            return 0;
        };
        const formatarLim = (m) => ns.regras?.formatarTempoLimiteFatal ? ns.regras.formatarTempoLimiteFatal(m) : `${Math.max(0, Math.round(m))}min`;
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
                        ns.imersao?.registrarLog(
                            "vida",
                            `ALERTA FATAL: ${nomePj} tem ${formatarLim(les.minutosLimiteRestantes)} para estabilizar "${les.nome}"!`,
                            { destaque: true }
                        );
                    }
                    if (antesLim > 0 && les.minutosLimiteRestantes === 0) {
                        pj.vida.morto = true;
                        mudou = true;
                        ns.imersao?.registrarLog(
                            "vida",
                            `ÓBITO: ${nomePj} morreu por "${les.nome}" (prazo fatal esgotado)!`,
                            { destaque: true }
                        );
                    }
                    return;
                }
                if (les.minutosRestantes <= 0) return;
                const antes = les.minutosRestantes;
                les.minutosRestantes = Math.max(0, les.minutosRestantes - deltaMin);
                if (les.minutosRestantes !== antes) mudou = true;
                if (antes > 0 && les.minutosRestantes === 0) {
                    ns.imersao?.registrarLog(
                        "vida",
                        `Lesão "${les.nome}" de ${nomePj} completou o tempo de recuperação (pronta para cura)!`,
                        { destaque: true }
                    );
                }
            });
            if (mudou) {
                algumMudou = true;
                ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
            }
        });
        return algumMudou;
    }

    function avancarProjetosPorDias(camp, dias) {
        const concluidos = [];
        if (!camp || dias <= 0 || !Array.isArray(camp.refugio?.projetosAtuais)) return concluidos;
        camp.refugio.projetosAtuais.forEach(p => {
            const antes = parseInt(p.diasRestantes, 10) || 0;
            p.diasRestantes = Math.max(0, antes - dias);
            if (antes > 0 && p.diasRestantes === 0) {
                concluidos.push(p.nome || "Projeto sem nome");
            }
        });
        return concluidos;
    }

    function verificarSugestaoClima(min) {
        const per = formatarPeriodo(min);
        if (per.id === ultimoPeriodoNotificado) return;
        ultimoPeriodoNotificado = per.id;
        if (ns.permissions.ehMestre() && (per.id === "anoitecer" || per.id === "noite")) {
            ns.cenarios?.sugerirClimaPorHorario?.(per.id);
        }
    }

    function atualizarDomRelogioLeve() {
        const camp = getCamp();
        if (!camp) return;
        const dia = Math.max(1, parseInt(camp.diaAtual, 10) || 1);
        const min = Number.isFinite(Number(camp.horaMinutos)) ? Math.max(0, Math.min(1439, Math.floor(Number(camp.horaMinutos)))) : 480;
        const horaStr = formatarHora(min);
        const per = formatarPeriodo(min);

        const elTopoDia = document.getElementById("topo-dia-texto");
        if (elTopoDia) elTopoDia.textContent = String(dia);

        const elHoraTopo = document.getElementById("relogio-hora-atual");
        if (elHoraTopo) elHoraTopo.textContent = horaStr;

        const elPerIcone = document.getElementById("relogio-periodo-icone");
        if (elPerIcone && ns.icons) {
            const sig = per.icone;
            if (elPerIcone.dataset.svgSig !== sig) {
                elPerIcone.replaceChildren(ns.icons.criar(per.icone, { tamanho: 18, titulo: per.rotulo }));
                elPerIcone.dataset.svgSig = sig;
            }
            elPerIcone.title = `Período: ${per.rotulo}`;
        }
        const elPerTexto = document.getElementById("relogio-periodo-texto");
        if (elPerTexto) elPerTexto.textContent = per.rotulo;

        const painelDia = document.getElementById("painel-dia");
        if (painelDia) {
            painelDia.textContent = `Dia ${dia} — ${horaStr} (${per.rotulo})`;
        }

        const escudoDia = document.getElementById("escudo-dia-atual");
        if (escudoDia) {
            escudoDia.textContent = `Dia ${dia} — ${horaStr} (${per.rotulo})`;
        }

        atualizarBannerTimer();
    }

    function atualizarBannerTimer() {
        const camp = getCamp();
        const banner = document.getElementById("banner-timer-proporcional");
        if (!banner || !camp) return;
        const t = camp.timerProporcional;
        const ehMestre = ns.permissions.ehMestre();

        const btnPausaEscudo = document.getElementById("btn-timer-pausar");
        const btnAddEscudo = document.getElementById("btn-timer-mais-min");
        const btnCancelEscudo = document.getElementById("btn-timer-cancelar");
        const btnIniciarEscudo = document.getElementById("btn-timer-iniciar");
        const stEscudo = document.getElementById("escudo-timer-status");

        const ativo = Boolean(t && t.ativo);
        if (btnIniciarEscudo) btnIniciarEscudo.disabled = ativo;
        if (btnPausaEscudo) {
            btnPausaEscudo.disabled = !ativo;
            btnPausaEscudo.textContent = t?.pausado ? "Retomar" : "Pausar";
        }
        if (btnAddEscudo) btnAddEscudo.disabled = !ativo;
        if (btnCancelEscudo) btnCancelEscudo.disabled = !ativo;

        if (alertaFinalizado && !ativo) {
            banner.hidden = false;
            banner.className = "banner-timer-proporcional finalizado ocultar-impressao";
            const titulo = document.getElementById("banner-timer-titulo");
            const tempo = document.getElementById("banner-timer-tempo");
            const relogio = document.getElementById("banner-timer-relogio-jogo");
            const barra = document.getElementById("banner-timer-progresso");
            const btnFechar = document.getElementById("btn-banner-timer-fechar");
            const acoesMestre = document.getElementById("banner-timer-acoes-mestre");
            if (titulo) titulo.textContent = `TEMPO ESGOTADO: ${alertaFinalizado.tituloEvento || "Evento"}`;
            if (tempo) tempo.textContent = "00:00";
            if (relogio) {
                relogio.textContent = `Dia ${alertaFinalizado.diaAtual} — ${formatarHora(alertaFinalizado.horaMinutos)}` +
                    (alertaFinalizado.projetosProntos?.length ? ` • Pronto: ${alertaFinalizado.projetosProntos.join(", ")}` : "");
            }
            if (barra) barra.style.width = "100%";
            if (btnFechar) btnFechar.hidden = false;
            if (acoesMestre) acoesMestre.hidden = true;
            if (stEscudo) stEscudo.textContent = `Finalizado: ${alertaFinalizado.tituloEvento}`;
            return;
        }

        if (!ativo) {
            banner.hidden = true;
            if (stEscudo) stEscudo.textContent = "Nenhum timer proporcional ativo.";
            return;
        }

        const dur = Math.max(1, Number(t.duracaoRealSegundos) || 1);
        const rest = Math.max(0, Number(t.restanteRealSegundos) || 0);
        const pct = Math.max(0, Math.min(100, ((dur - rest) / dur) * 100));
        const horaStr = formatarHora(camp.horaMinutos);
        const horaAlvoStr = formatarHora(t.minutoAlvo);

        banner.hidden = false;
        banner.className = "banner-timer-proporcional" + (t.pausado ? " pausado" : "") + (rest <= 60 ? " urgente" : "") + " ocultar-impressao";
        const titulo = document.getElementById("banner-timer-titulo");
        const tempo = document.getElementById("banner-timer-tempo");
        const relogio = document.getElementById("banner-timer-relogio-jogo");
        const barra = document.getElementById("banner-timer-progresso");
        const btnFechar = document.getElementById("btn-banner-timer-fechar");
        const acoesMestre = document.getElementById("banner-timer-acoes-mestre");
        const btnBannerPausa = document.getElementById("btn-banner-timer-pausar");

        if (titulo) titulo.textContent = `${t.tituloEvento || "Evento"}${t.pausado ? " (PAUSADO)" : ""}`;
        if (tempo) tempo.textContent = formatarContagem(rest);
        if (relogio) relogio.textContent = `Dia ${camp.diaAtual} — ${horaStr} / Alvo: Dia ${t.diaAlvo} — ${horaAlvoStr}`;
        if (barra) barra.style.width = `${pct.toFixed(1)}%`;
        if (btnFechar) btnFechar.hidden = true;
        if (acoesMestre) acoesMestre.hidden = !ehMestre;
        if (btnBannerPausa) btnBannerPausa.textContent = t.pausado ? "Retomar" : "Pausar";
        if (stEscudo) stEscudo.textContent = `${t.tituloEvento}: ${formatarContagem(rest)} restante • Jogo: Dia ${camp.diaAtual} ${horaStr} -> Dia ${t.diaAlvo} ${horaAlvoStr}`;
    }

    function avancarMinutos(deltaMin, { registrarLog = true } = {}) {
        const camp = getCampMestre();
        if (!camp || !ns.permissions.ehMestre()) return;
        const diaAntes = Math.max(1, parseInt(camp.diaAtual, 10) || 1);
        const minAntes = Number.isFinite(Number(camp.horaMinutos)) ? Math.floor(Number(camp.horaMinutos)) : 480;
        const totalNovo = Math.max(0, (diaAntes - 1) * 1440 + minAntes + Math.round(Number(deltaMin) || 0));
        const novoDia = Math.max(1, Math.floor(totalNovo / 1440) + 1);
        const novoMin = ((totalNovo % 1440) + 1440) % 1440;
        const diffDias = novoDia - diaAntes;

        camp.diaAtual = novoDia;
        camp.horaMinutos = novoMin;

        let concluidos = [];
        if (diffDias > 0) {
            concluidos = avancarProjetosPorDias(camp, diffDias);
            ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
        }
        if (deltaMin > 0) {
            avancarRecuperacaoLesoes(camp, deltaMin);
        }

        ns.app.emitirPatch("campanha", "", "diaAtual", novoDia);
        ns.app.emitirPatch("campanha", "", "horaMinutos", novoMin);

        if (registrarLog) {
            const sinal = deltaMin >= 0 ? `+${deltaMin >= 1440 ? `${Math.round(deltaMin / 1440)}d` : deltaMin >= 60 && deltaMin % 60 === 0 ? `${deltaMin / 60}h` : `${deltaMin}min`}` : `${deltaMin}min`;
            const per = formatarPeriodo(novoMin);
            ns.imersao?.registrarLog(
                "dia",
                `Relógio (${sinal}): Dia ${novoDia} — ${formatarHora(novoMin)} (${per.rotulo}).` +
                (concluidos.length ? ` Projeto(s) pronto(s): ${concluidos.join(", ")}` : ""),
                { destaque: concluidos.length > 0 }
            );
        }

        ns.app.agendarSalvamento();
        atualizarDomRelogioLeve();
        verificarSugestaoClima(novoMin);
        ns.app.definirStatus(
            concluidos.length > 0
                ? `Dia ${novoDia} — ${formatarHora(novoMin)}! Projeto(s) pronto(s): ${concluidos.join(", ")}`
                : `Relógio: Dia ${novoDia} — ${formatarHora(novoMin)}`
        );
        if (diffDias !== 0) {
            ns.refugio?.renderizar();
            ns.viagem?.renderizar();
            ns.escudo?.renderizar();
            ns.imersao?.renderizar();
        }
    }

    function definirDiaHoraExatos(dia, hhmm) {
        const camp = getCampMestre();
        if (!camp || !ns.permissions.ehMestre()) return;
        const diaAntes = Math.max(1, parseInt(camp.diaAtual, 10) || 1);
        const novoDia = Math.max(1, parseInt(dia, 10) || diaAntes);
        const novoMin = parseHHMM(hhmm, camp.horaMinutos ?? 480);
        const diffDias = novoDia - diaAntes;
        const minAntes = Number.isFinite(Number(camp.horaMinutos)) ? Math.floor(Number(camp.horaMinutos)) : 480;
        const deltaTotal = (novoDia - diaAntes) * 1440 + (novoMin - minAntes);
        camp.diaAtual = novoDia;
        camp.horaMinutos = novoMin;

        let concluidos = [];
        if (diffDias > 0) {
            concluidos = avancarProjetosPorDias(camp, diffDias);
            ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
        }
        if (deltaTotal > 0) {
            avancarRecuperacaoLesoes(camp, deltaTotal);
        }
        ns.app.emitirPatch("campanha", "", "diaAtual", novoDia);
        ns.app.emitirPatch("campanha", "", "horaMinutos", novoMin);
        ns.imersao?.registrarLog("dia", `Relógio definido para Dia ${novoDia} — ${formatarHora(novoMin)}.`, { destaque: concluidos.length > 0 });
        ns.app.agendarSalvamento();
        atualizarDomRelogioLeve();
        verificarSugestaoClima(novoMin);
        ns.refugio?.renderizar();
        ns.viagem?.renderizar();
        ns.escudo?.renderizar();
    }

    function modoEhLan() {
        return ns.syncManager?.obterResumo?.()?.modoAtivo === "lan";
    }

    function pararTimerLocal() {
        if (timerLocalInterval) {
            clearInterval(timerLocalInterval);
            timerLocalInterval = null;
        }
    }

    function iniciarLoopLocalSeNecessario() {
        if (modoEhLan()) {
            pararTimerLocal();
            return;
        }
        if (timerLocalInterval) return;
        timerLocalInterval = setInterval(() => {
            const camp = getCampMestre();
            const t = camp?.timerProporcional;
            if (!t || !t.ativo || t.pausado) {
                pararTimerLocal();
                return;
            }
            const dur = Math.max(1, Number(t.duracaoRealSegundos) || 600);
            const decorrido = (Number(t.tempoDecorridoBaseSeg) || 0) + (Date.now() - (Number(t.retomadoEmMs) || Date.now())) / 1000;
            const progresso = Math.max(0, Math.min(1, decorrido / dur));
            const restante = Math.max(0, dur - decorrido);

            const totalIni = (Math.max(1, parseInt(t.diaInicial, 10) || 1) - 1) * 1440 + (parseInt(t.minutoInicial, 10) || 0);
            const totalAlvo = (Math.max(1, parseInt(t.diaAlvo, 10) || 1) - 1) * 1440 + (parseInt(t.minutoAlvo, 10) || 0);
            const totalAtual = Math.round(totalIni + (totalAlvo - totalIni) * progresso);
            const novoDia = Math.max(1, Math.floor(totalAtual / 1440) + 1);
            const novoMin = ((totalAtual % 1440) + 1440) % 1440;

            const diaAnt = Math.max(1, parseInt(camp.diaAtual, 10) || 1);
            const minAnt = Number.isFinite(Number(camp.horaMinutos)) ? Math.max(0, Math.min(1439, Math.floor(Number(camp.horaMinutos)))) : 480;
            const deltaMin = Math.max(0, ((novoDia - 1) * 1440 + novoMin) - ((diaAnt - 1) * 1440 + minAnt));
            let concluidos = [];
            if (novoDia > diaAnt) {
                concluidos = avancarProjetosPorDias(camp, novoDia - diaAnt);
                ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
                ns.refugio?.renderizar();
            }
            camp.diaAtual = novoDia;
            camp.horaMinutos = novoMin;
            let mudouLesao = false;
            if (deltaMin > 0) {
                mudouLesao = avancarRecuperacaoLesoes(camp, deltaMin);
            }
            t.restanteRealSegundos = Math.ceil(restante);
            ns.app.emitirPatch("campanha", "", "horaMinutos", novoMin);
            if (novoDia > diaAnt) ns.app.emitirPatch("campanha", "", "diaAtual", novoDia);
            ns.app.emitirPatch("campanha", "", "timerProporcional", t);

            if (restante <= 0) {
                const diaAlvoFinal = Math.max(1, parseInt(t.diaAlvo, 10) || diaAnt);
                const minAlvoFinal = Math.max(0, Math.min(1439, parseInt(t.minutoAlvo, 10) || 0));
                const deltaFinal = Math.max(0, ((diaAlvoFinal - 1) * 1440 + minAlvoFinal) - ((camp.diaAtual - 1) * 1440 + camp.horaMinutos));
                if (diaAlvoFinal > camp.diaAtual) {
                    concluidos.push(...avancarProjetosPorDias(camp, diaAlvoFinal - camp.diaAtual));
                    ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
                }
                camp.diaAtual = diaAlvoFinal;
                camp.horaMinutos = minAlvoFinal;
                if (deltaFinal > 0) {
                    mudouLesao = avancarRecuperacaoLesoes(camp, deltaFinal) || mudouLesao;
                }
                t.ativo = false;
                t.pausado = false;
                t.restanteRealSegundos = 0;
                t.concluidoEm = Date.now();
                pararTimerLocal();
                aoFinalizarTimer({
                    tituloEvento: t.tituloEvento,
                    diaAtual: camp.diaAtual,
                    horaMinutos: camp.horaMinutos,
                    tocarAlertaSonoro: t.tocarAlertaSonoro !== false,
                    alertaSomId: t.alertaSomId || "bipe",
                    projetosProntos: concluidos,
                    timerProporcional: t
                });
                ns.imersao?.registrarLog(
                    "timer",
                    `Timer finalizado: "${t.tituloEvento || "Evento"}" (Dia ${camp.diaAtual} - ${formatarHora(camp.horaMinutos)})`,
                    { destaque: true }
                );
                if (mudouLesao && !document.activeElement?.closest("#vista-personagens input, #vista-personagens textarea, #vista-personagens select")) {
                    ns.personagens?.renderizar?.();
                }
                ns.app.agendarSalvamento();
                return;
            }
            if (mudouLesao && !document.activeElement?.closest("#vista-personagens input, #vista-personagens textarea, #vista-personagens select")) {
                ns.personagens?.renderizar?.();
            }
            atualizarDomRelogioLeve();
        }, 1000);
    }

    function iniciarTimer() {
        const camp = getCampMestre();
        if (!camp || !ns.permissions.ehMestre()) return;
        alertaFinalizado = null;
        const titulo = (document.getElementById("timer-titulo-evento")?.value || "").trim() || "Evento da Campanha";
        const minReal = Math.max(0, parseInt(document.getElementById("timer-duracao-min")?.value, 10) || 0);
        const segReal = Math.max(0, parseInt(document.getElementById("timer-duracao-seg")?.value, 10) || 0);
        const duracaoRealSegundos = Math.max(1, minReal * 60 + segReal);
        const horaAlvoStr = document.getElementById("timer-hora-alvo")?.value || "18:00";
        const minutoAlvo = parseHHMM(horaAlvoStr, 1080);
        const diaSeg = Boolean(document.getElementById("timer-dia-seguinte")?.checked);
        const tocarAlertaSonoro = Boolean(document.getElementById("timer-alerta-sonoro")?.checked);
        const alertaSomId = String(document.getElementById("timer-som-alerta")?.value || "bipe");

        const diaInicial = Math.max(1, parseInt(camp.diaAtual, 10) || 1);
        const minutoInicial = Number.isFinite(Number(camp.horaMinutos)) ? Math.floor(Number(camp.horaMinutos)) : 480;
        let diaAlvo = diaSeg ? diaInicial + 1 : diaInicial;
        if ((diaAlvo - 1) * 1440 + minutoAlvo <= (diaInicial - 1) * 1440 + minutoInicial) {
            diaAlvo = diaInicial + 1;
        }

        if (modoEhLan()) {
            ns.syncManager.enviarComandoTimer("TIMER_START", {
                tituloEvento: titulo,
                duracaoRealSegundos,
                diaInicial,
                minutoInicial,
                diaAlvo,
                minutoAlvo,
                tocarAlertaSonoro,
                alertaSomId
            });
        } else {
            camp.timerProporcional = {
                ativo: true,
                pausado: false,
                tituloEvento: titulo,
                duracaoRealSegundos,
                restanteRealSegundos: duracaoRealSegundos,
                diaInicial,
                minutoInicial,
                diaAlvo,
                minutoAlvo,
                tempoDecorridoBaseSeg: 0,
                retomadoEmMs: Date.now(),
                tocarAlertaSonoro,
                alertaSomId,
                concluidoEm: 0
            };
            ns.app.emitirPatch("campanha", "", "timerProporcional", camp.timerProporcional);
            ns.app.agendarSalvamento();
            iniciarLoopLocalSeNecessario();
            atualizarDomRelogioLeve();
        }
        ns.imersao?.registrarLog("timer", `Timer iniciado: "${titulo}" (${formatarContagem(duracaoRealSegundos)} reais até Dia ${diaAlvo} - ${formatarHora(minutoAlvo)}).`, { destaque: true });
    }

    function alternarPausaTimer() {
        const camp = getCampMestre();
        const t = camp?.timerProporcional;
        if (!camp || !t?.ativo || !ns.permissions.ehMestre()) return;
        const pausando = !t.pausado;
        if (modoEhLan()) {
            ns.syncManager.enviarComandoTimer(pausando ? "TIMER_PAUSE" : "TIMER_RESUME");
        } else {
            if (pausando) {
                t.tempoDecorridoBaseSeg = (Number(t.tempoDecorridoBaseSeg) || 0) + (Date.now() - (Number(t.retomadoEmMs) || Date.now())) / 1000;
                t.restanteRealSegundos = Math.max(0, Math.ceil(t.duracaoRealSegundos - t.tempoDecorridoBaseSeg));
                t.pausado = true;
                pararTimerLocal();
            } else {
                t.pausado = false;
                t.retomadoEmMs = Date.now();
                iniciarLoopLocalSeNecessario();
            }
            ns.app.emitirPatch("campanha", "", "timerProporcional", t);
            ns.app.agendarSalvamento();
            atualizarDomRelogioLeve();
        }
    }

    function adicionarTempoTimer(segundos = 60) {
        const camp = getCampMestre();
        const t = camp?.timerProporcional;
        if (!camp || !t?.ativo || !ns.permissions.ehMestre()) return;
        if (modoEhLan()) {
            ns.syncManager.enviarComandoTimer("TIMER_ADD_TIME", { segundos });
        } else {
            const decorrido = t.pausado
                ? (Number(t.tempoDecorridoBaseSeg) || 0)
                : (Number(t.tempoDecorridoBaseSeg) || 0) + (Date.now() - (Number(t.retomadoEmMs) || Date.now())) / 1000;
            const restante = Math.max(0, (Number(t.duracaoRealSegundos) || 60) - decorrido);
            t.diaInicial = camp.diaAtual;
            t.minutoInicial = camp.horaMinutos;
            t.duracaoRealSegundos = Math.max(1, restante + segundos);
            t.restanteRealSegundos = Math.ceil(t.duracaoRealSegundos);
            t.tempoDecorridoBaseSeg = 0;
            t.retomadoEmMs = Date.now();
            ns.app.emitirPatch("campanha", "", "timerProporcional", t);
            ns.app.agendarSalvamento();
            atualizarDomRelogioLeve();
        }
    }

    function cancelarTimer() {
        const camp = getCampMestre();
        if (!camp || !ns.permissions.ehMestre()) return;
        alertaFinalizado = null;
        if (modoEhLan()) {
            ns.syncManager.enviarComandoTimer("TIMER_CANCEL");
        } else {
            pararTimerLocal();
            if (camp.timerProporcional) {
                camp.timerProporcional.ativo = false;
                camp.timerProporcional.pausado = false;
                camp.timerProporcional.restanteRealSegundos = 0;
            }
            ns.app.emitirPatch("campanha", "", "timerProporcional", camp.timerProporcional);
            ns.app.agendarSalvamento();
            atualizarDomRelogioLeve();
        }
    }

    function aoReceberTimerTick(msg) {
        const camp = getCamp();
        if (!camp || !msg) return;
        const diaAntes = camp.diaAtual;
        if (msg.diaAtual !== undefined) camp.diaAtual = Math.max(1, parseInt(msg.diaAtual, 10) || 1);
        if (msg.horaMinutos !== undefined) camp.horaMinutos = Math.max(0, Math.min(1439, Math.floor(Number(msg.horaMinutos) || 0)));
        if (msg.timerProporcional) {
            camp.timerProporcional = { ...camp.timerProporcional, ...msg.timerProporcional };
            if (camp.timerProporcional.ativo) alertaFinalizado = null;
        }
        atualizarDomRelogioLeve();
        verificarSugestaoClima(camp.horaMinutos);
        if (msg.cruzouMeiaNoite || camp.diaAtual !== diaAntes) {
            ns.refugio?.renderizar();
        }
    }

    function aoFinalizarTimer(msg) {
        alertaFinalizado = {
            tituloEvento: msg.tituloEvento || "Evento",
            diaAtual: msg.diaAtual || getCamp()?.diaAtual || 1,
            horaMinutos: msg.horaMinutos ?? getCamp()?.horaMinutos ?? 0,
            projetosProntos: Array.isArray(msg.projetosProntos) ? msg.projetosProntos : []
        };
        const camp = getCamp();
        if (camp && msg.timerProporcional) {
            camp.timerProporcional = { ...camp.timerProporcional, ...msg.timerProporcional, ativo: false };
            camp.diaAtual = alertaFinalizado.diaAtual;
            camp.horaMinutos = alertaFinalizado.horaMinutos;
        }
        if (msg.tocarAlertaSonoro !== false) {
            tocarSomAlertaTimer(msg.alertaSomId || camp?.timerProporcional?.alertaSomId || "bipe");
        }
        atualizarDomRelogioLeve();
        ns.refugio?.renderizar();
        ns.app.definirStatus(`Tempo esgotado: ${alertaFinalizado.tituloEvento}!`);
    }

    function renderizar() {
        const camp = getCamp();
        if (!camp) return;
        const inpManualDia = document.getElementById("escudo-manual-dia");
        const inpManualHora = document.getElementById("escudo-manual-hora");
        if (inpManualDia && document.activeElement !== inpManualDia) inpManualDia.value = String(camp.diaAtual || 1);
        if (inpManualHora && document.activeElement !== inpManualHora) inpManualHora.value = formatarHora(camp.horaMinutos ?? 480);
        popularSeletorSomTimer();
        atualizarDomRelogioLeve();
        if (camp.timerProporcional?.ativo && !camp.timerProporcional.pausado && !modoEhLan() && ns.permissions.ehMestre()) {
            iniciarLoopLocalSeNecessario();
        }
    }

    function inicializar() {
        document.getElementById("btn-relogio-mais-15m")?.addEventListener("click", () => avancarMinutos(15));
        document.getElementById("btn-relogio-mais-1h")?.addEventListener("click", () => avancarMinutos(60));
        document.getElementById("btn-relogio-mais-4h")?.addEventListener("click", () => avancarMinutos(240));
        document.getElementById("btn-relogio-mais-1d")?.addEventListener("click", () => avancarMinutos(1440));
        document.getElementById("btn-relogio-definir-manual")?.addEventListener("click", () => {
            const d = document.getElementById("escudo-manual-dia")?.value;
            const h = document.getElementById("escudo-manual-hora")?.value;
            definirDiaHoraExatos(d, h);
        });

        document.getElementById("btn-timer-iniciar")?.addEventListener("click", iniciarTimer);
        document.getElementById("timer-alerta-sonoro")?.addEventListener("change", (e) => {
            const desab = !e.target.checked;
            const sel = document.getElementById("timer-som-alerta");
            const btn = document.getElementById("btn-timer-testar-som");
            if (sel) sel.disabled = desab;
            if (btn) btn.disabled = desab;
        });
        document.getElementById("btn-timer-testar-som")?.addEventListener("click", () => {
            const somId = document.getElementById("timer-som-alerta")?.value || "bipe";
            tocarSomAlertaTimer(somId);
        });
        document.getElementById("btn-timer-pausar")?.addEventListener("click", alternarPausaTimer);
        document.getElementById("btn-timer-mais-min")?.addEventListener("click", () => adicionarTempoTimer(60));
        document.getElementById("btn-timer-cancelar")?.addEventListener("click", cancelarTimer);

        document.getElementById("btn-banner-timer-pausar")?.addEventListener("click", alternarPausaTimer);
        document.getElementById("btn-banner-timer-mais-min")?.addEventListener("click", () => adicionarTempoTimer(60));
        document.getElementById("btn-banner-timer-cancelar")?.addEventListener("click", cancelarTimer);
        document.getElementById("btn-banner-timer-fechar")?.addEventListener("click", () => {
            alertaFinalizado = null;
            atualizarBannerTimer();
        });
    }

    ns.relogio = {
        inicializar,
        renderizar,
        formatarHora,
        formatarPeriodo,
        formatarContagem,
        avancarMinutos,
        definirDiaHoraExatos,
        aoReceberTimerTick,
        aoFinalizarTimer,
        tocarSomAlertaTimer,
        atualizarOpcoesSomTimer: popularSeletorSomTimer
    };

})(window.TWDCampanha);
