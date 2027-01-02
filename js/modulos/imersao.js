/* =====================================
   IMERSÃO, QoL, LOG AUDITÁVEL, LOOT/TROCAS, HANDOUTS E SUSSURROS
   The Walking Dead Universe RPG — Gerenciador de Campanha
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CHAVE_RASCUNHO = "twd-rascunho-flutuante-v1";
    const CHAVE_TEMA = "twd-tema-interface";
    const CHAVE_EFEITO_CRITICO = "twd-efeito-critico";
    const CHAVE_OFERTAS_RESP = "twd-ofertas-respondidas-v1";
    const CHAVE_NOTIF_VISTAS = "twd-notificacoes-vistas-v1";

    let ofertaAtualExibindo = null;
    let imagemHandoutTemp = "";
    let qtdLogsVistos = 0;
    let qtdSussurrosVistos = 0;
    let efeitoCriticoAtivo = true;
    let campanhaIdNotifHidratada = "";
    const ofertasRespondidasIds = new Set();
    const idsNotificados = new Set();

    function carregarOfertasRespondidas() {
        try {
            const raw = sessionStorage.getItem(CHAVE_OFERTAS_RESP);
            if (!raw) return;
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) arr.forEach(id => { if (id) ofertasRespondidasIds.add(String(id)); });
        } catch (_e) { /* ignore */ }
    }

    function marcarOfertaRespondida(id) {
        if (!id) return;
        ofertasRespondidasIds.add(String(id));
        try {
            const arr = Array.from(ofertasRespondidasIds).slice(-200);
            sessionStorage.setItem(CHAVE_OFERTAS_RESP, JSON.stringify(arr));
        } catch (_e) { /* ignore */ }
    }

    function ofertaJaProcessada(ofr, camp) {
        if (!ofr || !ofr.id) return true;
        const oid = String(ofr.id);
        if (ofertasRespondidasIds.has(oid)) return true;
        const pj = camp?.personagens?.find(p => p.id === ofr.destinatarioPjId);
        if (pj) {
            if (Array.isArray(pj.ultimasOfertasRespondidas) && pj.ultimasOfertasRespondidas.some(r => r && r.id === oid)) {
                return true;
            }
            const todosItens = [...(pj.armas || []), ...(pj.armaduras || []), ...(pj.equipamentos || [])];
            if (todosItens.some(x => x && x._ofertaId === oid)) {
                return true;
            }
        }
        return false;
    }

    const getCamp = () => ns.app.obterCampanha();
    const getCampMestre = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();

    function formatarHora(date = new Date()) {
        return date.toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit" });
    }

    /* -----------------------------
       Histórico Auditável da Sessão (Log)
    ----------------------------- */

    function registrarLog(categoria, texto, { destaque = false, visibilidade = "todos", autor = "" } = {}) {
        const sess = ns.permissions.obterSessao();
        const nomeAutor = autor || (sess.role === "mestre" ? "Mestre" : (sess.nomeJogador || "Jogador"));
        const camp = getCamp();
        const entrada = {
            id: ns.db.gerarId("log"),
            timestamp: Date.now(),
            hora: formatarHora(),
            dia: camp?.diaAtual || 1,
            categoria: categoria || "geral",
            autor: nomeAutor,
            texto: String(texto || ""),
            destaque: Boolean(destaque),
            visibilidade: visibilidade === "mestre" ? "mestre" : "todos"
        };

        if (ns.permissions.ehJogador() && sess.bloqueadoPorRede) {
            ns.syncManager.enviarEventoCliente("ROLL_LOG", entrada);
            return entrada;
        }

        const cM = getCampMestre() || camp;
        if (!cM) return entrada;
        if (!Array.isArray(cM.historicoSessao)) cM.historicoSessao = [];
        cM.historicoSessao.push(entrada);
        if (cM.historicoSessao.length > 150) cM.historicoSessao.splice(0, cM.historicoSessao.length - 150);
        ns.app.emitirPatch("campanha", "", "historicoSessao", cM.historicoSessao);
        ns.app.agendarSalvamento();
        renderizarLog();
        return entrada;
    }

    function registrarEventoNarrativo(tipo, texto, visibilidade = "todos") {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        if (!Array.isArray(cM.eventosNarrativos)) cM.eventosNarrativos = [];
        cM.eventosNarrativos.push({
            id: ns.db.gerarId("evt"),
            dia: cM.diaAtual || 1,
            tipo: tipo || "marco",
            texto: String(texto || "").trim(),
            visibilidade: visibilidade === "mestre" ? "mestre" : "todos"
        });
        ns.app.emitirPatch("campanha", "", "eventosNarrativos", cM.eventosNarrativos);
        ns.app.agendarSalvamento();
        renderizarLinhaDoTempo();
    }

    function renderizarLog() {
        const lista = document.getElementById("drawer-log-lista");
        const badge = document.getElementById("badge-log-sessao");
        const camp = getCamp();
        const logs = Array.isArray(camp?.historicoSessao) ? camp.historicoSessao : [];

        if (badge) {
            const naoLidos = Math.max(0, logs.length - qtdLogsVistos);
            badge.textContent = naoLidos > 0 ? String(naoLidos) : "";
            badge.hidden = naoLidos === 0;
        }
        if (!lista) return;
        lista.innerHTML = "";
        if (logs.length === 0) {
            lista.innerHTML = '<div class="empty-state-guiado"><p>Nenhum evento registrado nesta sessão ainda.</p><small class="texto-suave">Rolagens digitais/físicas, trocas, loot, mudanças de vida e aprovações aparecerão aqui em ordem cronológica.</small></div>';
            return;
        }
        const busca = (document.getElementById("log-filtro-busca")?.value || "").trim().toLowerCase();
        const catFiltro = document.getElementById("log-filtro-categoria")?.value || "todas";
        const selDia = document.getElementById("log-filtro-dia");
        const diaAtualFiltro = selDia?.value || "todos";

        const itensVis = logs.filter(it => ns.permissions.ehMestre() || it.visibilidade !== "mestre");
        if (selDia) {
            const diasUnicos = Array.from(new Set(itensVis.map(it => String(it.dia || 1)))).sort((a, b) => Number(b) - Number(a));
            const sig = diasUnicos.join(",");
            if (selDia.dataset.sig !== sig) {
                selDia.dataset.sig = sig;
                selDia.innerHTML = '<option value="todos">Todos os dias</option>';
                diasUnicos.forEach(d => {
                    const o = document.createElement("option");
                    o.value = d;
                    o.textContent = `Dia ${d}`;
                    selDia.appendChild(o);
                });
                selDia.value = Array.from(selDia.options).some(o => o.value === diaAtualFiltro) ? diaAtualFiltro : "todos";
            }
        }
        const diaFiltro = selDia?.value || "todos";

        const filtrados = itensVis.filter(it => {
            if (catFiltro !== "todas" && String(it.categoria || "geral") !== catFiltro) return false;
            if (diaFiltro !== "todos" && String(it.dia || 1) !== diaFiltro) return false;
            if (busca) {
                const hay = `${it.texto || ""} ${it.autor || ""} ${it.categoria || ""}`.toLowerCase();
                if (!hay.includes(busca)) return false;
            }
            return true;
        });

        if (filtrados.length === 0) {
            lista.innerHTML = '<div class="texto-suave" style="padding:10px;">Nenhum registro corresponde ao filtro atual.</div>';
            return;
        }
        filtrados.slice().reverse().forEach(it => {
            const div = document.createElement("div");
            div.className = `log-sessao-item log-cat-${it.categoria}` + (it.destaque ? " destaque" : "");
            const meta = document.createElement("div");
            meta.className = "log-sessao-meta";
            meta.textContent = `[Dia ${it.dia || 1} • ${it.hora || "--:--"}] ${it.autor || "Sistema"}`;
            const txt = document.createElement("div");
            txt.textContent = it.texto;
            div.append(meta, txt);
            lista.appendChild(div);
        });
    }

    /* -----------------------------
       Barra Global de Nível de Ameaça (0–6)
    ----------------------------- */

    function renderizarBarraAmeaca() {
        const barra = document.getElementById("barra-ameaca-global");
        if (!barra) return;
        const camp = getCamp();
        const nivel = Math.max(0, Math.min(6, parseInt(camp?.nivelAmeacaGlobal ?? 1, 10) || 0));
        const info = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[nivel] || { rotulo: `${nivel}`, cor: "#4b7438", efeitoMecanico: "" };
        barra.dataset.nivelAmeaca = String(nivel);
        barra.style.setProperty("--cor-ameaca-global", info.cor);
        barra.title = info.efeitoMecanico;

        const elRot = document.getElementById("barra-ameaca-rotulo");
        const elEf = document.getElementById("barra-ameaca-efeito");
        if (elRot) elRot.textContent = info.rotulo;
        if (elEf) elEf.textContent = info.efeitoMecanico;

        const trilha = document.getElementById("barra-ameaca-segmentos");
        if (trilha) {
            trilha.innerHTML = "";
            for (let i = 0; i <= 6; i++) {
                const seg = document.createElement("button");
                seg.type = "button";
                seg.className = "seg-ameaca" + (i <= nivel ? " ativo" : "");
                seg.textContent = String(i);
                seg.disabled = !ns.permissions.ehMestre();
                seg.setAttribute("aria-label", `Definir Nível de Ameaça ${i}`);
                if (i <= nivel) seg.style.background = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[i]?.cor || info.cor;
                seg.addEventListener("click", () => definirNivelAmeaca(i));
                trilha.appendChild(seg);
            }
        }
        const pips = document.getElementById("barra-ameaca-pips");
        if (pips) {
            pips.innerHTML = "";
            for (let i = 0; i <= 6; i++) {
                const pip = document.createElement("span");
                pip.className = "ameaca-pip" + (i <= nivel ? " ativo" : "");
                if (i <= nivel) pip.style.background = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[i]?.cor || info.cor;
                pips.appendChild(pip);
            }
        }
    }

    function definirNivelAmeaca(novo) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const clamped = Math.max(0, Math.min(6, parseInt(novo, 10) || 0));
        if (clamped === cM.nivelAmeacaGlobal) return;
        cM.nivelAmeacaGlobal = clamped;
        const det = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[clamped];
        ns.app.emitirPatch("campanha", "", "nivelAmeacaGlobal", clamped);
        registrarLog("ameaca", `Nível de Ameaça Global alterado para ${det?.rotulo || clamped}.`, { destaque: clamped >= 5 });
        ns.app.agendarSalvamento();
        renderizarBarraAmeaca();
        ns.escudo?.renderizar();
    }

    function alterarNivelAmeaca(delta) {
        const cM = getCampMestre();
        if (!cM) return;
        definirNivelAmeaca((parseInt(cM.nivelAmeacaGlobal ?? 1, 10) || 0) + delta);
    }

    /* -----------------------------
       Feedback Visual de Estado Crítico (Vinheta)
    ----------------------------- */

    function atualizarVinhetaCritica() {
        const vin = document.getElementById("vinheta-estado-critico");
        if (!vin) return;
        const btn = document.getElementById("btn-toggle-efeito-critico");
        if (btn) btn.classList.toggle("ativo", efeitoCriticoAtivo);
        if (!efeitoCriticoAtivo) {
            vin.className = "vinheta-critica ocultar-impressao";
            return;
        }
        const camp = getCamp();
        const pjId = ns.permissions.ehJogador()
            ? (ns.permissions.obterSessao().pjVinculadoId || ns.personagens.obterPjAtivoId?.() || "")
            : ns.personagens.obterPjAtivoId();
        const pj = camp?.personagens?.find(p => p.id === pjId);
        if (!pj) {
            vin.className = "vinheta-critica ocultar-impressao";
            return;
        }
        const vBruta = Number(pj.vida?.atual);
        const vida = Number.isFinite(vBruta) ? vBruta : 3;
        const est = parseInt(pj.recursos?.estresse ?? 0, 10) || 0;
        const impLes = ns.regras?.calcularImpactoLesoes ? ns.regras.calcularImpactoLesoes(pj.vida) : null;
        let cls = "vinheta-critica ocultar-impressao";
        if (vida === 0 || impLes?.temLimiteFatalUrgente || impLes?.prazoFatalEsgotado) cls += " critico-incapacitado";
        else if (vida === 1) cls += " critico-surrado";
        else if (est >= 4) cls += " critico-estresse";
        vin.className = cls;
    }

    /* -----------------------------
       Tema Escuro de Alto Contraste
    ----------------------------- */

    function aplicarTema(tema) {
        const escuro = tema === "escuro-contraste";
        document.body.dataset.tema = escuro ? "escuro-contraste" : "classico";
        const btn = document.getElementById("btn-toggle-tema");
        if (btn) btn.textContent = escuro ? "Papel" : "Escuro";
        try { localStorage.setItem(CHAVE_TEMA, document.body.dataset.tema); } catch (_e) { /* ignore */ }
    }

    /* -----------------------------
       Envio de Loot (Mestre) e Trocas (Jogador -> Jogador)
    ----------------------------- */

    function popularCatalogoLoot() {
        const sel = document.getElementById("loot-catalogo-select");
        if (!sel) return;
        sel.innerHTML = '<option value="">(Criar item personalizado abaixo)</option>';
        const TWD = window.TWD || {};
        const addGrp = (tit, arr, tipo) => {
            if (!Array.isArray(arr) || !arr.length) return;
            const grp = document.createElement("optgroup");
            grp.label = tit;
            arr.forEach(it => {
                const o = document.createElement("option");
                o.value = JSON.stringify({ tipo, ...it });
                o.textContent = `${it.nome} (${it.espacos ?? 1} esp.)`;
                grp.appendChild(o);
            });
            sel.appendChild(grp);
        };
        addGrp("Armas", TWD.catalogoArmas, "arma");
        addGrp("Armaduras", TWD.catalogoArmaduras, "armadura");
        addGrp("Equipamentos", TWD.catalogoEquipamentos, "equipamento");
    }

    function abrirModalEnviarLoot() {
        if (!ns.permissions.ehMestre()) return;
        const camp = getCampMestre();
        const modal = document.getElementById("modal-enviar-loot");
        if (!modal || !camp) return;
        popularCatalogoLoot();
        const selDest = document.getElementById("loot-destinatario");
        selDest.innerHTML = "";
        camp.personagens.forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = `${p.tipoPersonagem === "pnj" ? "[PNJ] " : ""}${p.identificacao?.nome || "Sem nome"}`;
            selDest.appendChild(o);
        });
        document.getElementById("loot-catalogo-select").value = "";
        document.getElementById("loot-nome").value = "";
        document.getElementById("loot-tipo").value = "equipamento";
        document.getElementById("loot-dano").value = "";
        document.getElementById("loot-bonus").value = "";
        document.getElementById("loot-alcance").value = "";
        document.getElementById("loot-espacos").value = "1";
        document.getElementById("loot-mensagem").value = "";
        modal.showModal();
    }

    function abrirModalTrocaJogador({ remetentePjId, tipoItem, itemObj, removerOrigemCallback }) {
        const camp = getCamp();
        if (!camp) return;
        const outros = camp.personagens.filter(p => p.id !== remetentePjId && p.tipoPersonagem !== "pnj" && (ns.permissions.ehMestre() || p.visibilidade !== "mestre"));
        if (outros.length === 0) {
            alert("Não há outro PJ na campanha para enviar este item.");
            return;
        }
        const modal = document.getElementById("modal-troca-jogador");
        document.getElementById("troca-item-nome").textContent = itemObj.nome || "Item";
        const sel = document.getElementById("troca-destinatario");
        sel.innerHTML = "";
        outros.forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = p.identificacao?.nome || "Sem nome";
            sel.appendChild(o);
        });
        document.getElementById("troca-mensagem").value = "";
        modal.showModal();

        const btnConf = document.getElementById("btn-confirmar-troca-pj");
        const clone = btnConf.cloneNode(true);
        btnConf.replaceWith(clone);
        clone.addEventListener("click", () => {
            const destPjId = sel.value;
            const destPj = camp.personagens.find(p => p.id === destPjId);
            const msgNar = document.getElementById("troca-mensagem").value.trim();
            const itemPayload = { tipo: tipoItem, ...itemObj };
            const sess = ns.permissions.obterSessao();

            if (ns.permissions.ehJogador() && sess.bloqueadoPorRede) {
                ns.syncManager.enviarEventoCliente("TRADE_OFFER_CREATE", {
                    remetentePjId,
                    destinatarioPjId: destPjId,
                    destinatarioNome: destPj?.identificacao?.nome || "PJ",
                    itemTipo: tipoItem,
                    item: itemPayload,
                    mensagemNarrativa: msgNar || "Enviado por um companheiro."
                });
                modal.close();
                ns.app.definirStatus(`Proposta de troca enviada para ${destPj?.identificacao?.nome || "PJ"}!`);
                return;
            }

            // Fluxo local/Mestre
            const cM = getCampMestre() || camp;
            if (!cM.governanca?.liberacaoLivre && cM.governanca?.exigirAprovacao?.trocasJogadores && ns.permissions.ehJogador()) {
                cM.filaAprovacoes.push({
                    id: ns.db.gerarId("apr"),
                    ts: Date.now(),
                    categoria: "trocasJogadores",
                    jogadorNome: sess.nomeJogador || "Jogador",
                    remetentePjId,
                    destinatarioPjId: destPjId,
                    destinatarioNome: destPj?.identificacao?.nome || "PJ",
                    itemTipo: tipoItem,
                    item: itemPayload,
                    mensagemNarrativa: msgNar,
                    resumo: `Troca de "${itemPayload.nome}" → ${destPj?.identificacao?.nome || "PJ"}`
                });
                ns.app.definirStatus("Troca enviada para aprovação do Mestre!");
            } else {
                removerOrigemCallback?.();
                if (!Array.isArray(cM.ofertasItensPendentes)) cM.ofertasItensPendentes = [];
                cM.ofertasItensPendentes.push({
                    id: ns.db.gerarId("ofr"),
                    timestamp: Date.now(),
                    dia: cM.diaAtual,
                    origemTipo: "jogador",
                    remetenteNome: camp.personagens.find(p => p.id === remetentePjId)?.identificacao?.nome || "PJ",
                    remetentePjId,
                    destinatarioPjId: destPjId,
                    destinatarioPlayerId: "",
                    destinatarioNome: destPj?.identificacao?.nome || "PJ",
                    item: itemPayload,
                    mensagemNarrativa: msgNar || "Enviado por um companheiro."
                });
                registrarLog("item", `Oferta de "${itemPayload.nome}" enviada para ${destPj?.identificacao?.nome || "PJ"}.`);
                ns.app.emitirPatch("campanha", "", "ofertasItensPendentes", cM.ofertasItensPendentes);
            }
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
            modal.close();
        });
    }

    function verificarOfertasRecebidas() {
        const camp = getCamp();
        if (!camp || !Array.isArray(camp.ofertasItensPendentes) || camp.ofertasItensPendentes.length === 0) return;

        // Descarta localmente qualquer oferta já respondida/processada
        camp.ofertasItensPendentes = camp.ofertasItensPendentes.filter(o => !ofertaJaProcessada(o, camp));
        if (camp.ofertasItensPendentes.length === 0) return;

        const modal = document.getElementById("modal-receber-item");
        if (!modal || modal.open) return;

        const sess = ns.permissions.obterSessao();
        const jogadoresRede = ns.syncManager?.obterResumo?.().jogadores || [];
        const oferta = camp.ofertasItensPendentes.find(o => {
            if (ns.permissions.ehJogador()) {
                return (sess.pjVinculadoId && o.destinatarioPjId === sess.pjVinculadoId) ||
                    (sess.playerId && o.destinatarioPlayerId === sess.playerId);
            }
            // No Mestre, nunca abre popup para loot enviado pelo próprio Mestre
            // nem para PJ controlado por um jogador conectado online.
            if (o.origemTipo === "mestre") return false;
            if (jogadoresRede.some(j => j.conectado && j.pjVinculadoId && j.pjVinculadoId === o.destinatarioPjId)) {
                return false;
            }
            return o.destinatarioPjId === ns.personagens.obterPjAtivoId();
        });
        if (!oferta) return;

        ofertaAtualExibindo = oferta;
        const pj = camp.personagens.find(p => p.id === oferta.destinatarioPjId);
        const it = oferta.item || {};
        document.getElementById("receber-item-remetente").textContent = oferta.remetenteNome || "Mestre";
        document.getElementById("receber-item-nome").textContent = `${it.nome || "Item"} (${it.tipo || "equipamento"})`;
        const detalhes = [];
        if (it.dano) detalhes.push(`Dano: ${it.dano}`);
        if (it.protecao) detalhes.push(`Proteção: ${it.protecao}`);
        if (it.penalidade && it.penalidade !== "0") detalhes.push(`Penalidade: ${it.penalidade}`);
        if (it.bonus) detalhes.push(`Bônus: ${it.bonus}`);
        if (it.alcance) detalhes.push(`Alcance: ${it.alcance}`);
        detalhes.push(`Espaços: ${it.espacos ?? 1}`);
        document.getElementById("receber-item-stats").textContent = detalhes.join(" • ");
        const detCatOfr = window.TWD?.obterDetalhesItem ? window.TWD.obterDetalhesItem(it, it.tipo || "") : null;
        const wrapMidiaOfr = document.getElementById("receber-item-midia-wrap");
        if (wrapMidiaOfr && detCatOfr && ns.catalogoVisual?.criarElementoMidiaItem) {
            wrapMidiaOfr.replaceChildren(ns.catalogoVisual.criarElementoMidiaItem(detCatOfr, {
                tamanho: "thumb",
                clickable: true,
                onClick: () => ns.catalogoVisual.abrirDetalhesItem(it, it.tipo || "")
            }));
        }
        const descOfrEl = document.getElementById("receber-item-descricao");
        if (descOfrEl) descOfrEl.textContent = detCatOfr?.descricao || "";
        const btnVerOfr = document.getElementById("btn-receber-ver-detalhes");
        if (btnVerOfr) {
            btnVerOfr.onclick = () => ns.catalogoVisual?.abrirDetalhesItem(it, it.tipo || "");
        }
        document.getElementById("receber-item-mensagem").textContent = oferta.mensagemNarrativa ? `"${oferta.mensagemNarrativa}"` : "";

        const prevBox = document.getElementById("receber-item-sobrecarga");
        if (pj && prevBox) {
            const atual = ns.regras.calcularSobrecarga({
                vigor: pj.atributos?.vigor || 0,
                talentosSelecionados: pj.talentos?.selecionados || [],
                equipamentos: pj.equipamentos || [],
                armas: pj.armas || [],
                armaduras: pj.armaduras || []
            });
            const espItem = ns.regras.parseNumeroFlexivel(it.espacos ?? 1);
            const novo = ns.regras.arredondarEspacos(atual.ocupado + espItem);
            const aviso = novo > atual.capacidade ? " FICARÁ SOBRECARREGADO!" : " Cabe na mochila.";
            prevBox.textContent = `Previsão de Sobrecarga (${pj.identificacao?.nome}): ${atual.ocupado} → ${novo} / ${atual.capacidade}${aviso}`;
            prevBox.className = "previsao-sobrecarga" + (novo > atual.capacidade ? " alerta" : "");
        }
        modal.showModal();
    }

    function responderOferta(aceitar) {
        if (!ofertaAtualExibindo) return;
        const oferta = ofertaAtualExibindo;
        ofertaAtualExibindo = null;
        marcarOfertaRespondida(oferta.id);

        const campAtual = getCamp();
        if (campAtual && Array.isArray(campAtual.ofertasItensPendentes)) {
            campAtual.ofertasItensPendentes = campAtual.ofertasItensPendentes.filter(o => o.id !== oferta.id);
        }
        const cMRef = getCampMestre();
        if (cMRef && Array.isArray(cMRef.ofertasItensPendentes)) {
            cMRef.ofertasItensPendentes = cMRef.ofertasItensPendentes.filter(o => o.id !== oferta.id);
        }
        document.getElementById("modal-receber-item")?.close();

        const sess = ns.permissions.obterSessao();
        if (ns.permissions.ehJogador() && sess.bloqueadoPorRede) {
            const pj = campAtual?.personagens?.find(p => p.id === oferta.destinatarioPjId);
            if (pj && ns.app.podeEditarEntidade("personagem", pj.id)) {
                if (aceitar) {
                    ns.personagens.adicionarItemAoPj(
                        pj.id,
                        { ...(oferta.item || {}), _ofertaId: oferta.id },
                        { registrarRespostaOfertaId: oferta.id }
                    );
                } else {
                    if (!Array.isArray(pj.ultimasOfertasRespondidas)) pj.ultimasOfertasRespondidas = [];
                    if (!pj.ultimasOfertasRespondidas.some(r => r && r.id === oferta.id)) {
                        pj.ultimasOfertasRespondidas.push({ id: oferta.id, aceito: false, ts: Date.now() });
                        if (pj.ultimasOfertasRespondidas.length > 50) {
                            pj.ultimasOfertasRespondidas.splice(0, pj.ultimasOfertasRespondidas.length - 50);
                        }
                    }
                    ns.app.emitirPatch("personagem", pj.id, "ultimasOfertasRespondidas", pj.ultimasOfertasRespondidas);
                }
            }
            ns.syncManager.enviarEventoCliente("ITEM_OFFER_RESPOND", {
                ofertaId: oferta.id,
                aceitar: Boolean(aceitar)
            });
            ns.personagens.renderizar();
            renderizar();
            ns.app.definirStatus(aceitar ? `Item "${oferta.item?.nome}" aceito e guardado na ficha!` : `Item "${oferta.item?.nome}" recusado.`);
            setTimeout(verificarOfertasRecebidas, 80);
            return;
        }

        const cM = cMRef || campAtual;
        if (cM) {
            cM.ofertasItensPendentes = (cM.ofertasItensPendentes || []).filter(o => o.id !== oferta.id);
            if (aceitar) {
                ns.personagens.adicionarItemAoPj(
                    oferta.destinatarioPjId,
                    { ...(oferta.item || {}), _ofertaId: oferta.id },
                    { registrarRespostaOfertaId: oferta.id }
                );
                registrarLog("item", `${oferta.destinatarioNome || "Jogador"} aceitou "${oferta.item?.nome}".`, { destaque: true });
            } else {
                const pjDest = cM.personagens?.find(p => p.id === oferta.destinatarioPjId);
                if (pjDest) {
                    if (!Array.isArray(pjDest.ultimasOfertasRespondidas)) pjDest.ultimasOfertasRespondidas = [];
                    if (!pjDest.ultimasOfertasRespondidas.some(r => r && r.id === oferta.id)) {
                        pjDest.ultimasOfertasRespondidas.push({ id: oferta.id, aceito: false, ts: Date.now() });
                    }
                }
                if (oferta.origemTipo === "jogador" && oferta.remetentePjId) {
                    ns.personagens.adicionarItemAoPj(oferta.remetentePjId, { ...(oferta.item || {}), _ofertaId: `${oferta.id}-devolvido` });
                }
                registrarLog("item", `${oferta.destinatarioNome || "Jogador"} deixou "${oferta.item?.nome}" para trás.`);
            }
            ns.app.emitirPatch("campanha", "", "ofertasItensPendentes", cM.ofertasItensPendentes);
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
        }
        setTimeout(verificarOfertasRecebidas, 80);
    }

    /* -----------------------------
       Pistas e Documentos (Handouts)
    ----------------------------- */

    function abrirModalEnviarHandout() {
        if (!ns.permissions.ehMestre()) return;
        const camp = getCampMestre();
        const modal = document.getElementById("modal-enviar-handout");
        if (!modal || !camp) return;
        imagemHandoutTemp = "";
        document.getElementById("handout-titulo").value = "";
        document.getElementById("handout-texto").value = "";
        document.getElementById("handout-preview-img").hidden = true;
        const sel = document.getElementById("handout-destinatario");
        sel.innerHTML = '<option value="todos">Todo o Grupo</option>';
        camp.personagens.forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = `${p.tipoPersonagem === "pnj" ? "[PNJ] " : ""}${p.identificacao?.nome || "Sem nome"}`;
            sel.appendChild(o);
        });
        modal.showModal();
    }

    function abrirModalVerHandout(h) {
        const modal = document.getElementById("modal-ver-handout");
        if (!modal || !h) return;
        const corpo = document.getElementById("handout-leitura-estilo");
        corpo.className = `handout-documento estilo-${h.estilo || "bilhete"}`;
        document.getElementById("ver-handout-titulo").textContent = h.titulo || "Documento";
        document.getElementById("ver-handout-meta").textContent = `Dia ${h.dia || 1} • Para: ${h.destinatarioNome || "Todos"}`;
        document.getElementById("ver-handout-texto").textContent = h.texto || "";
        const img = document.getElementById("ver-handout-imagem");
        if (h.imagemDataUrl) {
            img.src = h.imagemDataUrl;
            img.hidden = false;
        } else {
            img.hidden = true;
            img.src = "";
        }
        modal.showModal();
    }

    function renderizarPistasRecebidas() {
        const box = document.getElementById("painel-pistas-recebidas");
        if (!box) return;
        const camp = getCamp();
        const lista = Array.isArray(camp?.pistasHandouts) ? camp.pistasHandouts : [];
        box.innerHTML = "";
        if (lista.length === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>Nenhuma pista ou documento recebido ainda.</p><small class="texto-suave">O Mestre pode enviar bilhetes, relatórios, transmissões de rádio e imagens pelo Escudo do Mestre.</small></div>';
            return;
        }
        lista.slice().reverse().forEach(h => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "card-handout-resumo";
            const st = document.createElement("strong");
            st.textContent = `${h.titulo || "Pista"}`;
            const sm = document.createElement("small");
            sm.textContent = `Dia ${h.dia || 1} • ${h.destinatarioNome || "Todos"}`;
            card.append(st, sm);
            card.addEventListener("click", () => abrirModalVerHandout(h));
            box.appendChild(card);
        });
    }

    /* -----------------------------
       Canal de Sussurros (Mensagens Privadas)
    ----------------------------- */

    function atualizarListaCanaisSussurro() {
        const sel = document.getElementById("sussurro-canal-select");
        if (!sel) return;
        const ehMestre = ns.permissions.ehMestre();
        sel.hidden = !ehMestre;
        if (!ehMestre) return;
        const camp = getCampMestre();
        const atual = sel.value;
        sel.innerHTML = "";
        const resumo = ns.syncManager.obterResumo();
        const vistos = new Set();
        (resumo.jogadores || []).forEach(j => {
            const o = document.createElement("option");
            o.value = JSON.stringify({ playerId: j.playerId, pjId: j.pjVinculadoId || "", nome: j.nome });
            o.textContent = `${j.nome} (${j.conectado ? "online" : "offline"})`;
            sel.appendChild(o);
            if (j.pjVinculadoId) vistos.add(j.pjVinculadoId);
        });
        (camp?.personagens || []).filter(p => p.tipoPersonagem !== "pnj" && !vistos.has(p.id)).forEach(p => {
            const o = document.createElement("option");
            o.value = JSON.stringify({ playerId: "", pjId: p.id, nome: p.identificacao?.nome || "PJ" });
            o.textContent = `${p.identificacao?.nome || "PJ"} (PJ sem jogador)`;
            sel.appendChild(o);
        });
        if (atual) sel.value = atual;
    }

    function renderizarSussurros() {
        const camp = getCamp();
        const msgs = Array.isArray(camp?.sussurros) ? camp.sussurros : [];
        const badge = document.getElementById("badge-sussurros");
        if (badge) {
            const n = Math.max(0, msgs.length - qtdSussurrosVistos);
            badge.textContent = n > 0 ? String(n) : "";
            badge.hidden = n === 0;
        }
        const area = document.getElementById("sussurro-lista-msgs");
        if (!area) return;

        let filtradas = msgs;
        if (ns.permissions.ehMestre()) {
            const sel = document.getElementById("sussurro-canal-select");
            if (sel?.value) {
                try {
                    const alvo = JSON.parse(sel.value);
                    filtradas = msgs.filter(s =>
                        (alvo.playerId && s.canalPlayerId === alvo.playerId) ||
                        (alvo.pjId && s.canalPjId === alvo.pjId)
                    );
                } catch (_e) { /* ignore */ }
            }
        }

        area.innerHTML = "";
        if (filtradas.length === 0) {
            area.innerHTML = '<div class="texto-suave">Nenhuma mensagem privada neste canal ainda.</div>';
            return;
        }
        filtradas.forEach(s => {
            const div = document.createElement("div");
            div.className = "sussurro-bolha " + (s.dePapel === "mestre" ? "de-mestre" : "de-jogador");
            const meta = document.createElement("div");
            meta.className = "sussurro-meta";
            const autor = document.createElement("strong");
            autor.textContent = s.deNome || "";
            meta.append(autor, document.createTextNode(` • ${s.hora || ""}`));
            const corpo = document.createElement("div");
            corpo.textContent = s.texto || "";
            div.append(meta, corpo);
            area.appendChild(div);
        });
        area.scrollTop = area.scrollHeight;
    }

    function abrirModalSussurros(canalPreferido = null) {
        const modal = document.getElementById("modal-sussurros");
        if (!modal) return;
        atualizarListaCanaisSussurro();
        if (canalPreferido && ns.permissions.ehMestre()) {
            const sel = document.getElementById("sussurro-canal-select");
            if (sel) {
                let melhorValor = "";
                for (const opt of Array.from(sel.options)) {
                    try {
                        const alvo = JSON.parse(opt.value);
                        if (canalPreferido.playerId && alvo.playerId && alvo.playerId === canalPreferido.playerId) {
                            melhorValor = opt.value;
                            break;
                        }
                        if (!melhorValor && canalPreferido.pjId && alvo.pjId && alvo.pjId === canalPreferido.pjId) {
                            melhorValor = opt.value;
                        }
                    } catch (_e) { /* ignore */ }
                }
                if (melhorValor) sel.value = melhorValor;
            }
        }
        qtdSussurrosVistos = (getCamp()?.sussurros || []).length;
        renderizarSussurros();
        if (!modal.open) modal.showModal();
        setTimeout(() => document.getElementById("sussurro-input-texto")?.focus(), 40);
    }

    /* -----------------------------
       Notificações Pop-up (Sussurros e Pistas / Handouts)
    ----------------------------- */

    function lerMapaNotificacoesVistas() {
        try {
            const raw = sessionStorage.getItem(CHAVE_NOTIF_VISTAS);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch (_e) {
            return {};
        }
    }

    function salvarNotificacoesVistas(cid) {
        if (!cid) return;
        try {
            const mapa = lerMapaNotificacoesVistas();
            mapa[cid] = Array.from(idsNotificados).slice(-300);
            sessionStorage.setItem(CHAVE_NOTIF_VISTAS, JSON.stringify(mapa));
        } catch (_e) { /* ignore */ }
    }

    function sincronizarHidratacaoNotificacoes(camp) {
        const cid = camp?.campanhaId || camp?.id || "default";
        if (campanhaIdNotifHidratada === cid) return true;

        campanhaIdNotifHidratada = cid;
        idsNotificados.clear();
        const mapa = lerMapaNotificacoesVistas();
        if (Array.isArray(mapa[cid])) {
            mapa[cid].forEach(id => { if (id) idsNotificados.add(String(id)); });
            return true;
        }

        // Primeiro acesso à campanha nesta aba: marca histórico atual como visto (sem spam)
        (camp?.sussurros || []).forEach(s => { if (s?.id) idsNotificados.add(String(s.id)); });
        (camp?.pistasHandouts || []).forEach(h => { if (h?.id) idsNotificados.add(String(h.id)); });
        salvarNotificacoesVistas(cid);
        return false;
    }

    function registrarIdNotificado(camp, id) {
        if (!id) return;
        const cid = camp?.campanhaId || camp?.id || "default";
        idsNotificados.add(String(id));
        if (idsNotificados.size > 300) {
            const excedente = idsNotificados.size - 300;
            const iter = idsNotificados.values();
            for (let i = 0; i < excedente; i++) {
                const primeiro = iter.next().value;
                if (primeiro !== undefined) idsNotificados.delete(primeiro);
            }
        }
        salvarNotificacoesVistas(cid);
    }

    function truncarTextoNotif(texto, limite = 120) {
        const limpo = String(texto || "").trim().replace(/\s+/g, " ");
        if (limpo.length <= limite) return limpo;
        return limpo.slice(0, limite - 1).trimEnd() + "…";
    }

    function rotuloEstiloHandout(estilo) {
        const mapa = {
            bilhete: "Bilhete / Carta",
            medico: "Relatório Médico",
            radio: "Transmissão de Rádio",
            diario: "Página de Diário",
            jornal: "Recorte / Documento"
        };
        return mapa[estilo] || "Documento / Pista";
    }

    function exibirPopupNotificacao({ tipo, titulo, subtitulo, texto, rotuloAcao, aoAcionar }) {
        const container = document.getElementById("container-notificacoes-popup");
        if (!container) return;

        while (container.children.length >= 4) {
            container.firstElementChild.remove();
        }

        const card = document.createElement("div");
        card.className = `popup-notificacao tipo-${tipo === "pista" ? "pista" : "sussurro"}`;
        card.setAttribute("role", "status");

        const topo = document.createElement("div");
        topo.className = "popup-notif-topo";

        const cabecalho = document.createElement("div");
        cabecalho.className = "popup-notif-cabecalho";

        const elTitulo = document.createElement("div");
        elTitulo.className = "popup-notif-titulo";
        elTitulo.textContent = titulo || "Notificação";
        cabecalho.appendChild(elTitulo);

        if (subtitulo) {
            const elSub = document.createElement("div");
            elSub.className = "popup-notif-sub";
            elSub.textContent = subtitulo;
            cabecalho.appendChild(elSub);
        }

        const btnFechar = document.createElement("button");
        btnFechar.type = "button";
        btnFechar.className = "popup-notif-fechar";
        btnFechar.title = "Fechar notificação";
        btnFechar.setAttribute("aria-label", "Fechar notificação");
        btnFechar.textContent = "×";

        topo.append(cabecalho, btnFechar);
        card.appendChild(topo);

        if (texto) {
            const elCorpo = document.createElement("div");
            elCorpo.className = "popup-notif-corpo";
            elCorpo.textContent = truncarTextoNotif(texto, 120);
            card.appendChild(elCorpo);
        }

        const acoes = document.createElement("div");
        acoes.className = "popup-notif-acoes";
        const btnAcao = document.createElement("button");
        btnAcao.type = "button";
        btnAcao.className = "btn-mini btn-destaque";
        btnAcao.textContent = rotuloAcao || "Abrir";
        acoes.appendChild(btnAcao);
        card.appendChild(acoes);

        let removido = false;
        let timerId = null;
        const duracao = tipo === "pista" ? 12000 : 9000;
        let restante = duracao;
        let inicioTimer = 0;

        const remover = () => {
            if (removido) return;
            removido = true;
            if (timerId) clearTimeout(timerId);
            card.classList.add("saindo");
            setTimeout(() => card.remove(), 220);
        };

        const agendarFechamento = () => {
            if (removido) return;
            inicioTimer = Date.now();
            timerId = setTimeout(remover, Math.max(1200, restante));
        };

        const acionar = () => {
            remover();
            if (typeof aoAcionar === "function") aoAcionar();
        };

        btnFechar.addEventListener("click", (e) => {
            e.stopPropagation();
            remover();
        });
        btnAcao.addEventListener("click", (e) => {
            e.stopPropagation();
            acionar();
        });
        card.addEventListener("click", acionar);
        card.addEventListener("mouseenter", () => {
            if (timerId) {
                clearTimeout(timerId);
                timerId = null;
                restante = Math.max(1200, restante - (Date.now() - inicioTimer));
            }
        });
        card.addEventListener("mouseleave", () => {
            if (!timerId && !removido) agendarFechamento();
        });

        container.appendChild(card);
        agendarFechamento();
    }

    function verificarNotificacoesPopUp() {
        const camp = getCamp();
        if (!camp) return;
        if (!sincronizarHidratacaoNotificacoes(camp)) return;

        const ehMestre = ns.permissions.ehMestre();
        const modalSussurros = document.getElementById("modal-sussurros");
        const selCanal = document.getElementById("sussurro-canal-select");
        let alvoCanalAberto = null;
        if (ehMestre && modalSussurros?.open && selCanal?.value) {
            try { alvoCanalAberto = JSON.parse(selCanal.value); } catch (_e) { /* ignore */ }
        }

        const msgs = Array.isArray(camp.sussurros) ? camp.sussurros : [];
        for (const s of msgs) {
            if (!s?.id) continue;
            const sid = String(s.id);
            if (idsNotificados.has(sid)) continue;
            registrarIdNotificado(camp, sid);

            if ((ehMestre && s.dePapel === "mestre") || (!ehMestre && s.dePapel === "jogador")) {
                continue;
            }

            if (modalSussurros?.open) {
                const mesmoCanal = !ehMestre || (alvoCanalAberto && (
                    (alvoCanalAberto.playerId && s.canalPlayerId === alvoCanalAberto.playerId) ||
                    (alvoCanalAberto.pjId && s.canalPjId === alvoCanalAberto.pjId)
                ));
                if (mesmoCanal) {
                    qtdSussurrosVistos = Math.max(qtdSussurrosVistos, msgs.length);
                    continue;
                }
            }

            const nomeRemetente = s.dePapel === "mestre" ? "Mestre" : (s.deNome || s.canalNome || "Jogador");
            const sub = s.hora ? `Recebido às ${s.hora}` : "Mensagem privada";
            exibirPopupNotificacao({
                tipo: "sussurro",
                titulo: `Novo Sussurro de ${nomeRemetente}`,
                subtitulo: sub,
                texto: s.texto || "",
                rotuloAcao: "Abrir e Responder",
                aoAcionar: () => abrirModalSussurros({
                    playerId: s.canalPlayerId || "",
                    pjId: s.canalPjId || ""
                })
            });
        }

        const pistas = Array.isArray(camp.pistasHandouts) ? camp.pistasHandouts : [];
        for (const h of pistas) {
            if (!h?.id) continue;
            const hid = String(h.id);
            if (idsNotificados.has(hid)) continue;
            registrarIdNotificado(camp, hid);

            if (ehMestre) continue;

            const partesSub = [`Dia ${h.dia || 1}`, rotuloEstiloHandout(h.estilo)];
            if (h.imagemDataUrl) partesSub.push("Com imagem");
            exibirPopupNotificacao({
                tipo: "pista",
                titulo: `Nova Pista: ${h.titulo || "Documento"}`,
                subtitulo: partesSub.join(" • "),
                texto: h.texto || (h.imagemDataUrl ? "O Mestre enviou uma imagem ou documento." : ""),
                rotuloAcao: "Abrir Pista",
                aoAcionar: () => abrirModalVerHandout(h)
            });
        }
    }

    /* -----------------------------
       Linha do Tempo Narrativa da Campanha
    ----------------------------- */

    function renderizarLinhaDoTempo() {
        const box = document.getElementById("painel-linha-tempo");
        if (!box) return;
        const camp = getCamp();
        if (!camp) return;

        const grupos = new Map();
        const add = (dia, texto) => {
            const d = Math.max(1, parseInt(String(dia).match(/\d+/)?.[0] || "1", 10));
            if (!grupos.has(d)) grupos.set(d, []);
            grupos.get(d).push({ texto });
        };

        (camp.viagens?.registros || []).forEach(r => {
            if (!ns.permissions.ehMestre() && r.visibilidade === "mestre") return;
            add(r.data || camp.diaAtual, `Setor ${r.coordenada}${r.local ? ` (${r.local})` : ""} — ${r.terreno} | Ameaça ${r.ameaca}`);
        });
        (camp.refugio?.projetosConcluidos || []).forEach(p => {
            add(p.dataConclusao || camp.diaAtual, `Projeto concluído: ${p.nome}`);
        });
        (camp.eventosNarrativos || []).forEach(e => {
            if (!ns.permissions.ehMestre() && e.visibilidade === "mestre") return;
            add(e.dia || camp.diaAtual, e.texto);
        });

        box.innerHTML = "";
        if (grupos.size === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>A linha do tempo narrativa ainda está vazia.</p><small class="texto-suave">Visitas no mapa, projetos concluídos e entradas/saídas de sobreviventes aparecem automaticamente agrupados por dia.</small></div>';
            return;
        }

        Array.from(grupos.keys()).sort((a, b) => b - a).forEach(dia => {
            const blk = document.createElement("div");
            blk.className = "timeline-dia-bloco";
            const h = document.createElement("div");
            h.className = "timeline-dia-titulo";
            h.textContent = `DIA ${dia}`;
            const ul = document.createElement("ul");
            ul.className = "timeline-dia-lista";
            grupos.get(dia).forEach(ev => {
                const li = document.createElement("li");
                li.textContent = ev.texto;
                ul.appendChild(li);
            });
            blk.append(h, ul);
            box.appendChild(blk);
        });
    }

    function renderizar() {
        renderizarBarraAmeaca();
        renderizarLog();
        renderizarPistasRecebidas();
        renderizarSussurros();
        renderizarLinhaDoTempo();
        atualizarVinhetaCritica();
        verificarOfertasRecebidas();
        verificarNotificacoesPopUp();
    }

    function inicializar() {
        carregarOfertasRespondidas();
        // Restaura preferências locais (Tema, Efeito Crítico e Rascunho Flutuante)
        try {
            const temaSalvo = localStorage.getItem(CHAVE_TEMA) || "classico";
            aplicarTema(temaSalvo);
            const efSalvo = localStorage.getItem(CHAVE_EFEITO_CRITICO);
            efeitoCriticoAtivo = efSalvo === null ? true : efSalvo === "1";
            const rasc = localStorage.getItem(CHAVE_RASCUNHO) || "";
            const taRasc = document.getElementById("rascunho-flutuante-texto");
            if (taRasc) taRasc.value = rasc;
        } catch (_e) { /* ignore */ }

        document.getElementById("btn-toggle-tema")?.addEventListener("click", () => {
            const proximo = document.body.dataset.tema === "escuro-contraste" ? "classico" : "escuro-contraste";
            aplicarTema(proximo);
        });
        document.getElementById("btn-toggle-efeito-critico")?.addEventListener("click", () => {
            efeitoCriticoAtivo = !efeitoCriticoAtivo;
            try { localStorage.setItem(CHAVE_EFEITO_CRITICO, efeitoCriticoAtivo ? "1" : "0"); } catch (_e) { /* ignore */ }
            atualizarVinhetaCritica();
            ns.app.definirStatus(efeitoCriticoAtivo ? "Feedback visual de estado crítico ativado." : "Feedback visual de estado crítico desativado.");
        });

        // Rascunho flutuante
        document.getElementById("btn-fab-rascunho")?.addEventListener("click", () => {
            const p = document.getElementById("painel-rascunho-flutuante");
            if (p) p.hidden = !p.hidden;
        });
        document.getElementById("btn-fechar-rascunho")?.addEventListener("click", () => {
            document.getElementById("painel-rascunho-flutuante").hidden = true;
        });
        document.getElementById("rascunho-flutuante-texto")?.addEventListener("input", (e) => {
            try { localStorage.setItem(CHAVE_RASCUNHO, e.target.value); } catch (_err) { /* ignore */ }
        });

        // Drawer Log da Sessão
        document.getElementById("btn-abrir-log-sessao")?.addEventListener("click", () => {
            const d = document.getElementById("drawer-log-sessao");
            if (!d) return;
            d.hidden = !d.hidden;
            if (!d.hidden) {
                qtdLogsVistos = (getCamp()?.historicoSessao || []).length;
                renderizarLog();
            }
        });
        document.getElementById("btn-fechar-log-sessao")?.addEventListener("click", () => {
            document.getElementById("drawer-log-sessao").hidden = true;
        });
        document.getElementById("log-filtro-busca")?.addEventListener("input", renderizarLog);
        document.getElementById("log-filtro-categoria")?.addEventListener("change", renderizarLog);
        document.getElementById("log-filtro-dia")?.addEventListener("change", renderizarLog);

        // Envio de Loot
        document.getElementById("btn-loot-abrir-catalogo-visual")?.addEventListener("click", () => {
            ns.catalogoVisual?.abrirCatalogo({ destinoContexto: "loot", categoriaInicial: "Todos" });
        });
        document.getElementById("loot-catalogo-select")?.addEventListener("change", function () {
            if (!this.value) return;
            try {
                const it = JSON.parse(this.value);
                document.getElementById("loot-nome").value = it.nome || "";
                document.getElementById("loot-tipo").value = it.tipo || "equipamento";
                document.getElementById("loot-dano").value = it.dano || it.protecao || "";
                const bonusFormatado = (it.tipo === "equipamento" && it.periciaNome && it.bonus && String(it.bonus) !== "0")
                    ? `${it.bonus} (${it.periciaNome})`
                    : (it.bonus || it.penalidade || "");
                document.getElementById("loot-bonus").value = bonusFormatado;
                document.getElementById("loot-alcance").value = it.alcance || "";
                document.getElementById("loot-espacos").value = String(it.espacos ?? 1);
            } catch (_e) { /* ignore */ }
        });
        document.getElementById("btn-confirmar-enviar-loot")?.addEventListener("click", () => {
            const cM = getCampMestre();
            if (!cM || !ns.permissions.ehMestre()) return;
            const nome = document.getElementById("loot-nome").value.trim();
            if (!nome) { alert("Informe o nome do item."); return; }
            const tipo = document.getElementById("loot-tipo").value;
            const destPjId = document.getElementById("loot-destinatario").value;
            const destPj = cM.personagens.find(p => p.id === destPjId);
            const item = {
                tipo,
                nome,
                dano: tipo === "arma" ? document.getElementById("loot-dano").value.trim() : "",
                protecao: tipo === "armadura" ? document.getElementById("loot-dano").value.trim() : "",
                bonus: tipo !== "armadura" ? document.getElementById("loot-bonus").value.trim() : "",
                penalidade: tipo === "armadura" ? document.getElementById("loot-bonus").value.trim() : "",
                alcance: tipo === "arma" ? document.getElementById("loot-alcance").value.trim() : "",
                espacos: document.getElementById("loot-espacos").value || "1",
                municao: 0
            };
            const msgNar = document.getElementById("loot-mensagem").value.trim();
            if (!Array.isArray(cM.ofertasItensPendentes)) cM.ofertasItensPendentes = [];
            cM.ofertasItensPendentes.push({
                id: ns.db.gerarId("ofr"),
                timestamp: Date.now(),
                dia: cM.diaAtual,
                origemTipo: "mestre",
                remetenteNome: "Mestre",
                remetentePjId: "",
                destinatarioPjId: destPjId,
                destinatarioPlayerId: "",
                destinatarioNome: destPj?.identificacao?.nome || "Jogador",
                item,
                mensagemNarrativa: msgNar
            });
            ns.app.emitirPatch("campanha", "", "ofertasItensPendentes", cM.ofertasItensPendentes);
            registrarLog("item", `Mestre enviou "${nome}" para ${destPj?.identificacao?.nome || "Jogador"}.`, { destaque: true });
            ns.app.agendarSalvamento();
            document.getElementById("modal-enviar-loot").close();
            if (!ns.permissions.ehMestre()) {
                verificarOfertasRecebidas();
            }
            ns.app.definirStatus(`Loot "${nome}" enviado!`);
        });

        const modalReceber = document.getElementById("modal-receber-item");
        modalReceber?.addEventListener("cancel", (e) => e.preventDefault());
        modalReceber?.addEventListener("close", () => { ofertaAtualExibindo = null; });
        document.getElementById("btn-aceitar-item-recebido")?.addEventListener("click", () => responderOferta(true));
        document.getElementById("btn-recusar-item-recebido")?.addEventListener("click", () => responderOferta(false));

        // Handouts
        document.getElementById("handout-input-imagem")?.addEventListener("change", async function () {
            const arq = this.files?.[0];
            if (!arq) return;
            try {
                const { dataUrl } = await ns.imagens.comprimirFotoWebP(arq, 720, 0.78);
                imagemHandoutTemp = dataUrl;
                const prev = document.getElementById("handout-preview-img");
                prev.src = dataUrl;
                prev.hidden = false;
            } catch (err) { alert(err.message); }
            this.value = "";
        });
        document.getElementById("btn-confirmar-enviar-handout")?.addEventListener("click", () => {
            const cM = getCampMestre();
            if (!cM || !ns.permissions.ehMestre()) return;
            const titulo = document.getElementById("handout-titulo").value.trim() || "Documento / Pista";
            const texto = document.getElementById("handout-texto").value.trim();
            const estilo = document.getElementById("handout-estilo").value || "bilhete";
            const destVal = document.getElementById("handout-destinatario").value;
            const destPj = destVal !== "todos" ? cM.personagens.find(p => p.id === destVal) : null;

            if (!Array.isArray(cM.pistasHandouts)) cM.pistasHandouts = [];
            cM.pistasHandouts.push({
                id: ns.db.gerarId("pista"),
                timestamp: Date.now(),
                dia: cM.diaAtual,
                titulo,
                estilo,
                texto,
                imagemDataUrl: imagemHandoutTemp || "",
                destinatarioTipo: destVal === "todos" ? "todos" : "jogador",
                destinatarioPjId: destPj ? destPj.id : "",
                destinatarioPlayerId: "",
                destinatarioNome: destPj ? (destPj.identificacao?.nome || "PJ") : "Todos"
            });
            ns.app.emitirPatch("campanha", "", "pistasHandouts", cM.pistasHandouts);
            registrarLog("pista", `Pista enviada: "${titulo}" (${destPj ? destPj.identificacao?.nome : "Todos"}).`);
            ns.app.agendarSalvamento();
            renderizarPistasRecebidas();
            document.getElementById("modal-enviar-handout").close();
            ns.app.definirStatus(`Pista "${titulo}" enviada!`);
        });

        // Sussurros
        document.getElementById("btn-abrir-sussurros")?.addEventListener("click", abrirModalSussurros);
        document.getElementById("sussurro-canal-select")?.addEventListener("change", renderizarSussurros);
        document.getElementById("form-enviar-sussurro")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const inp = document.getElementById("sussurro-input-texto");
            const txt = inp.value.trim();
            if (!txt) return;
            inp.value = "";
            const sess = ns.permissions.obterSessao();

            if (ns.permissions.ehJogador() && sess.bloqueadoPorRede) {
                ns.syncManager.enviarEventoCliente("WHISPER_SEND", { texto: txt });
                return;
            }
            const cM = getCampMestre() || getCamp();
            if (!Array.isArray(cM.sussurros)) cM.sussurros = [];
            let canal = { playerId: "", pjId: sess.pjVinculadoId || "", nome: sess.nomeJogador || "Jogador" };
            if (ns.permissions.ehMestre()) {
                const sel = document.getElementById("sussurro-canal-select");
                if (sel?.value) {
                    try { canal = JSON.parse(sel.value); } catch (_e) { /* ignore */ }
                }
            }
            cM.sussurros.push({
                id: ns.db.gerarId("sus"),
                timestamp: Date.now(),
                hora: formatarHora(),
                dePapel: sess.role,
                deNome: sess.role === "mestre" ? "Mestre" : (sess.nomeJogador || "Jogador"),
                canalPlayerId: canal.playerId || "",
                canalPjId: canal.pjId || "",
                canalNome: canal.nome || "Jogador",
                texto: txt
            });
            if (cM.sussurros.length > 200) cM.sussurros.splice(0, cM.sussurros.length - 200);
            ns.app.emitirPatch("campanha", "", "sussurros", cM.sussurros);
            ns.app.agendarSalvamento();
            qtdSussurrosVistos = cM.sussurros.length;
            renderizarSussurros();
        });

        // Evento narrativo manual na Linha do Tempo
        document.getElementById("btn-add-evento-timeline")?.addEventListener("click", () => {
            const inp = document.getElementById("input-evento-timeline");
            const txt = (inp?.value || "").trim();
            if (!txt) return;
            registrarEventoNarrativo("marco", txt, "todos");
            inp.value = "";
            ns.app.definirStatus("Marco adicionado à linha do tempo!");
        });
    }

    ns.imersao = {
        inicializar,
        renderizar,
        registrarLog,
        registrarEventoNarrativo,
        definirNivelAmeaca,
        alterarNivelAmeaca,
        atualizarVinhetaCritica,
        abrirModalEnviarLoot,
        abrirModalTrocaJogador,
        abrirModalEnviarHandout,
        abrirModalSussurros,
        verificarOfertasRecebidas
    };

})(window.TWDCampanha);
