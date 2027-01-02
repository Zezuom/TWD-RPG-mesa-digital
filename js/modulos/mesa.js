/* =====================================
   INTERAÇÕES DE MESA — TWD UNIVERSE RPG
   - Solicitação Estruturada de Testes (Mestre -> Jogador)
   - Sinalizadores Silenciosos (Quero Agir / Pergunta Privada)
   - Ação de Ajuda em Rolagens (+1 dado)
   - Controle de Uso de Âncoras (Aliviar Estresse)
   - Mural Colaborativo do Grupo
   - PNJs "Em Cena", Anotações Individuais, Confiança/Postura e Alerta de PNJ Âncora
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const POSTURAS = [
        { id: "hostil", rotulo: "Hostil", icone: "postura-hostil" },
        { id: "desconfiado", rotulo: "Desconfiado", icone: "postura-desconfiado" },
        { id: "neutro", rotulo: "Neutro", icone: "postura-neutro" },
        { id: "cooperativo", rotulo: "Cooperativo", icone: "postura-cooperativo" },
        { id: "leal", rotulo: "Leal", icone: "postura-leal" }
    ];

    const SITUACOES_PNJ = [
        { id: "normal", rotulo: "Normal" },
        { id: "ferido", rotulo: "Ferido" },
        { id: "doente", rotulo: "Doente" },
        { id: "desaparecido", rotulo: "Desaparecido" },
        { id: "morto", rotulo: "Morto" }
    ];

    const ESTADOS_VIDA = window.TWDRefugio?.ESTADOS_VIDA || { 3: "Ileso", 2: "Machucado", 1: "Surrado", 0: "Incapacitado" };
    const ATRIBUTOS_OPCOES = [
        { id: "vigor", rotulo: "Vigor" },
        { id: "agilidade", rotulo: "Agilidade" },
        { id: "perspicacia", rotulo: "Perspicácia" },
        { id: "empatia", rotulo: "Empatia" }
    ];

    let timerMuralDebounce = null;
    const timersNotaPnj = new Map();
    const testesJaAbertosIds = new Set();
    let rolagemAtivaLocalId = "";
    let solicitacaoEmRolagem = null; // { requestId, pjId, ajudantesBase }
    let ultimoStatusAncoraAlerta = new Map();

    const getCamp = () => ns.app.obterCampanha();
    const getCampMestre = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();

    function obterInfoPostura(id) {
        return POSTURAS.find(p => p.id === id) || POSTURAS[2];
    }

    function obterInfoSituacao(id) {
        return SITUACOES_PNJ.find(s => s.id === id) || SITUACOES_PNJ[0];
    }

    function formatarHoraCurta(ts) {
        if (!ts) return "";
        try {
            return new Date(ts).toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit" });
        } catch (_e) { return ""; }
    }

    function ehClienteRede() {
        const s = ns.permissions.obterSessao();
        return ns.permissions.ehJogador() && s.bloqueadoPorRede;
    }

    /* -----------------------------
       1. Sinalizadores Silenciosos (Quero Agir / Pergunta Privada)
    ----------------------------- */

    function alternarSinalizador(tipo) {
        const sess = ns.permissions.obterSessao();
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("SIGNAL_TOGGLE", { tipo });
            return;
        }
        const cM = getCampMestre() || getCamp();
        if (!cM) return;
        ns.permissions.processarEventoClienteNoHost(cM, "SIGNAL_TOGGLE", { tipo }, {
            playerId: sess.playerId,
            nome: sess.nomeJogador || (sess.role === "mestre" ? "Mestre" : "Jogador"),
            pjVinculadoId: sess.pjVinculadoId || ""
        });
        ns.app.emitirPatch("campanha", "", "sinalizadoresMesa", cM.sinalizadoresMesa);
        ns.app.agendarSalvamento();
        renderizarSinalizadores();
    }

    function limparSinalizador(chave) {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        if (chave === "*") {
            cM.sinalizadoresMesa = {};
        } else if (cM.sinalizadoresMesa && cM.sinalizadoresMesa[chave]) {
            delete cM.sinalizadoresMesa[chave];
        }
        ns.app.emitirPatch("campanha", "", "sinalizadoresMesa", cM.sinalizadoresMesa);
        ns.app.agendarSalvamento();
        renderizarSinalizadores();
    }

    function renderizarSinalizadores() {
        const camp = getCamp();
        const sinais = camp?.sinalizadoresMesa && typeof camp.sinalizadoresMesa === "object" ? camp.sinalizadoresMesa : {};
        const sess = ns.permissions.obterSessao();
        const chaveMinha = sess.playerId || sess.pjVinculadoId || sess.nomeJogador || "Jogador";
        const meuSinal = sinais[chaveMinha] || Object.values(sinais).find(s => s && sess.pjVinculadoId && s.pjId === sess.pjVinculadoId);

        const btnAgir = document.getElementById("btn-sinal-agir");
        const btnDuvida = document.getElementById("btn-sinal-duvida");
        if (btnAgir) btnAgir.classList.toggle("ativo", meuSinal?.tipo === "agir");
        if (btnDuvida) btnDuvida.classList.toggle("ativo", meuSinal?.tipo === "duvida");

        const listaEsc = document.getElementById("escudo-sinalizadores-lista");
        if (!listaEsc) return;
        listaEsc.innerHTML = "";
        const entradas = Object.entries(sinais)
            .filter(([, v]) => v && typeof v === "object")
            .sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));

        if (entradas.length === 0) {
            listaEsc.innerHTML = '<small class="texto-suave">Nenhum jogador sinalizou ação ou dúvida no momento.</small>';
            return;
        }
        entradas.forEach(([chave, info]) => {
            const card = document.createElement("div");
            card.className = `card-sinal-mesa sinal-${info.tipo}`;
            const esq = document.createElement("div");
            const ic = ns.icons?.criar(info.tipo === "duvida" ? "sinal-duvida" : "sinal-agir", { tamanho: 16 });
            const st = document.createElement("strong");
            st.textContent = info.pjNome || info.nome || "Jogador";
            const sm = document.createElement("span");
            sm.className = "badge-sinal-tipo";
            sm.textContent = info.tipo === "duvida" ? "Pergunta Privada" : "Quero Agir";
            const hr = document.createElement("small");
            hr.className = "texto-suave";
            hr.textContent = formatarHoraCurta(info.ts);
            if (ic) esq.appendChild(ic);
            esq.append(document.createTextNode(" "), st, document.createTextNode(" "), sm, document.createTextNode(" "), hr);

            const dir = document.createElement("div");
            dir.className = "linha-inline";
            if (info.tipo === "duvida") {
                const btnSus = document.createElement("button");
                btnSus.type = "button";
                btnSus.className = "btn-mini btn-posicao";
                btnSus.textContent = "Sussurro";
                btnSus.addEventListener("click", () => ns.imersao?.abrirModalSussurros({ playerId: info.playerId || "", pjId: info.pjId || "" }));
                dir.appendChild(btnSus);
            }
            const btnOk = document.createElement("button");
            btnOk.type = "button";
            btnOk.className = "btn-mini btn-refugio";
            btnOk.textContent = "Atendido";
            btnOk.addEventListener("click", () => limparSinalizador(chave));
            dir.appendChild(btnOk);

            card.append(esq, dir);
            listaEsc.appendChild(card);
        });
    }

    /* -----------------------------
       2. Solicitação Estruturada de Testes (Mestre -> Jogador)
    ----------------------------- */

    function popularFormSolicitacaoTeste() {
        const cM = getCampMestre();
        if (!cM) return;
        const boxPjs = document.getElementById("escudo-teste-pjs");
        if (boxPjs) {
            const marcados = new Set(Array.from(boxPjs.querySelectorAll("input:checked")).map(i => i.value));
            boxPjs.innerHTML = "";
            const pjs = (cM.personagens || []).filter(p => p.tipoPersonagem !== "pnj");
            if (pjs.length === 0) {
                boxPjs.innerHTML = '<small class="texto-suave">Nenhum PJ cadastrado.</small>';
            } else {
                pjs.forEach(pj => {
                    const lbl = document.createElement("label");
                    lbl.className = "chip-trabalhador";
                    const chk = document.createElement("input");
                    chk.type = "checkbox";
                    chk.value = pj.id;
                    chk.checked = marcados.has(pj.id);
                    lbl.append(chk, document.createTextNode(` ${pj.identificacao?.nome || "PJ"}`));
                    boxPjs.appendChild(lbl);
                });
            }
        }
        const selAttr = document.getElementById("escudo-teste-atributo");
        const selPer = document.getElementById("escudo-teste-pericia");
        if (selAttr && selAttr.options.length === 0) {
            ATRIBUTOS_OPCOES.forEach(a => {
                const o = document.createElement("option");
                o.value = a.id; o.textContent = a.rotulo; selAttr.appendChild(o);
            });
        }
        if (selPer && selPer.options.length === 0) {
            const optNone = document.createElement("option");
            optNone.value = ""; optNone.textContent = "(Apenas Atributo)"; selPer.appendChild(optNone);
            Object.entries(ns.regras.MAPA_PERICIAS || {}).forEach(([id, info]) => {
                const o = document.createElement("option");
                o.value = id; o.textContent = `${info.nome} (${info.atributoNome})`; selPer.appendChild(o);
            });
        }
    }

    function criarSolicitacaoTeste() {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        const pjIds = Array.from(document.querySelectorAll("#escudo-teste-pjs input:checked")).map(i => i.value);
        if (pjIds.length === 0) {
            alert("Selecione ao menos um personagem para o teste.");
            return;
        }
        const periciaId = document.getElementById("escudo-teste-pericia")?.value || "";
        let atributoId = document.getElementById("escudo-teste-atributo")?.value || "vigor";
        if (periciaId && ns.regras.MAPA_PERICIAS?.[periciaId]) {
            atributoId = ns.regras.MAPA_PERICIAS[periciaId].atributoId;
        }
        const mod = parseInt(document.getElementById("escudo-teste-mod")?.value, 10) || 0;
        const motivo = (document.getElementById("escudo-teste-motivo")?.value || "").trim() || "Teste solicitado pelo Mestre";
        const perInfo = periciaId ? ns.regras.MAPA_PERICIAS[periciaId] : null;
        const attrNome = ns.regras.NOMES_ATRIBUTOS?.[atributoId] || atributoId;
        const titulo = perInfo ? `${perInfo.nome} (${attrNome})` : attrNome;

        const nomesAlvos = pjIds.map(id => cM.personagens.find(p => p.id === id)?.identificacao?.nome || "PJ");
        const req = {
            id: ns.db.gerarId("tst"),
            titulo,
            atributoId,
            periciaId,
            modificador: mod,
            motivo,
            pjIds,
            nomesAlvos,
            respostas: {},
            criadoEm: Date.now()
        };
        if (!Array.isArray(cM.solicitacoesTeste)) cM.solicitacoesTeste = [];
        cM.solicitacoesTeste.push(req);
        if (cM.solicitacoesTeste.length > 30) cM.solicitacoesTeste.splice(0, cM.solicitacoesTeste.length - 30);
        ns.app.emitirPatch("campanha", "", "solicitacoesTeste", cM.solicitacoesTeste);
        ns.imersao?.registrarLog("rolagem", `Mestre solicitou ${titulo}${mod ? ` (${mod > 0 ? "+" : ""}${mod})` : ""} para ${nomesAlvos.join(", ")}: ${motivo}`, { destaque: true });
        ns.app.agendarSalvamento();
        if (document.getElementById("escudo-teste-motivo")) document.getElementById("escudo-teste-motivo").value = "";
        renderizarSolicitacoesTeste();
        ns.app.definirStatus(`Solicitação de teste enviada para ${nomesAlvos.join(", ")}!`);
    }

    function renderizarSolicitacoesTeste() {
        const camp = getCamp();
        const lista = Array.isArray(camp?.solicitacoesTeste) ? camp.solicitacoesTeste : [];
        const boxEsc = document.getElementById("escudo-testes-lista");
        if (boxEsc) {
            boxEsc.innerHTML = "";
            if (lista.length === 0) {
                boxEsc.innerHTML = '<small class="texto-suave">Nenhuma solicitação de teste enviada ainda.</small>';
            } else {
                lista.slice().reverse().slice(0, 10).forEach(req => {
                    const card = document.createElement("div");
                    card.className = "card-solicitacao-teste";
                    const topo = document.createElement("div");
                    topo.className = "projeto-cabecalho";
                    const st = document.createElement("strong");
                    st.textContent = `${req.titulo}${req.modificador ? ` (${req.modificador > 0 ? "+" : ""}${req.modificador})` : ""} — ${req.motivo}`;
                    const btnRem = document.createElement("button");
                    btnRem.type = "button";
                    btnRem.className = "btn-remover-linha";
                    btnRem.textContent = "×";
                    btnRem.addEventListener("click", () => {
                        const cM = getCampMestre();
                        if (!cM) return;
                        cM.solicitacoesTeste = (cM.solicitacoesTeste || []).filter(x => x.id !== req.id);
                        ns.app.emitirPatch("campanha", "", "solicitacoesTeste", cM.solicitacoesTeste);
                        ns.app.agendarSalvamento();
                        renderizarSolicitacoesTeste();
                    });
                    topo.append(st, btnRem);
                    card.appendChild(topo);

                    const ul = document.createElement("div");
                    ul.className = "teste-respostas-lista";
                    (req.pjIds || []).forEach(pjId => {
                        const pjNome = camp.personagens.find(p => p.id === pjId)?.identificacao?.nome || "PJ";
                        const resp = req.respostas?.[pjId];
                        const chip = document.createElement("span");
                        chip.className = "badge-teste-resp" + (resp ? " respondido" : " pendente");
                        if (resp) {
                            const aj = resp.ajudantes?.length ? ` • Ajuda: ${resp.ajudantes.map(a => a.nome).join(", ")}` : "";
                            chip.textContent = `${pjNome}: ${resp.sucessos} suc.${resp.errantes ? ` / ${resp.errantes} err.` : ""} [${resp.modo === "fisico" ? "Físico" : "Digital"}${resp.forcada ? " • Forçada" : ""}]${aj}`;
                        } else {
                            chip.textContent = `${pjNome}: aguardando...`;
                        }
                        ul.appendChild(chip);
                    });
                    card.appendChild(ul);
                    boxEsc.appendChild(card);
                });
            }
        }
        verificarSolicitacaoPendenteParaJogador();
    }

    function abrirRoladorParaSolicitacao(req, pj) {
        if (!req || !pj) return;
        let dadosBase = Math.max(0, parseInt(pj.atributos?.[req.atributoId], 10) || 0);
        if (!req.periciaId && ns.regras.calcularImpactoLesoes) {
            dadosBase = Math.max(0, dadosBase - ns.regras.calcularImpactoLesoes(pj.vida).penalidadeAbs);
        }
        let bonusSugerido = 0;
        let itemBonusNome = null;
        if (req.periciaId && ns.regras.calcularParadasDeDados) {
            const { paradas } = ns.regras.calcularParadasDeDados({
                atributos: pj.atributos, pericias: pj.pericias, armaduras: pj.armaduras, equipamentos: pj.equipamentos, vida: pj.vida
            });
            const info = paradas[req.periciaId];
            if (info) {
                dadosBase = info.paradaTotal;
                bonusSugerido = info.maiorBonusEquipamento;
                itemBonusNome = info.itemBonusNome;
            }
        }
        solicitacaoEmRolagem = { requestId: req.id, pjId: pj.id };
        ns.app.abrirRolador({
            titulo: `Teste Solicitado: ${req.titulo}`,
            subtitulo: `${req.motivo}${req.modificador ? ` (Modificador do Mestre: ${req.modificador > 0 ? "+" : ""}${req.modificador})` : ""}`,
            dadosBase,
            periciaId: req.periciaId || null,
            bonusSugerido,
            itemBonusNome,
            pjId: pj.id
        });
        const inpMod = document.getElementById("dado-modificador");
        if (inpMod) inpMod.value = String(req.modificador || 0);
    }

    function verificarSolicitacaoPendenteParaJogador() {
        const camp = getCamp();
        const sess = ns.permissions.obterSessao();
        if (!camp || !ns.permissions.ehJogador() || !sess.pjVinculadoId) return;
        const pj = camp.personagens.find(p => p.id === sess.pjVinculadoId);
        if (!pj) return;

        const pendente = (camp.solicitacoesTeste || []).find(req =>
            req && Array.isArray(req.pjIds) && req.pjIds.includes(pj.id) && !req.respostas?.[pj.id] && !testesJaAbertosIds.has(req.id)
        );
        if (!pendente) return;
        const modalDados = document.getElementById("modal-dados");
        if (modalDados?.open) return;
        testesJaAbertosIds.add(pendente.id);
        abrirRoladorParaSolicitacao(pendente, pj);
    }

    function aoConcluirRolagemModal({ modo, sucessos, errantes, forcada }) {
        if (!solicitacaoEmRolagem) return;
        const { requestId, pjId } = solicitacaoEmRolagem;
        const camp = getCamp();
        const rolAtiva = (camp?.rolagensAtivas || []).find(r => r && r.id === rolagemAtivaLocalId);
        const ajudantes = rolAtiva?.ajudantes || [];
        const dados = { requestId, pjId, modo, sucessos, errantes, forcada: Boolean(forcada), ajudantes };

        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("ROLL_REQUEST_SUBMIT", dados);
        } else {
            const cM = getCampMestre() || camp;
            if (cM) {
                const sess = ns.permissions.obterSessao();
                ns.permissions.processarEventoClienteNoHost(cM, "ROLL_REQUEST_SUBMIT", dados, {
                    playerId: sess.playerId,
                    nome: sess.nomeJogador || "Mestre",
                    pjVinculadoId: pjId
                });
                ns.app.emitirPatch("campanha", "", "solicitacoesTeste", cM.solicitacoesTeste);
                ns.app.agendarSalvamento();
                renderizarSolicitacoesTeste();
            }
        }
    }

    /* -----------------------------
       3. Ação de Ajuda em Rolagens (+1 dado)
    ----------------------------- */

    function iniciarRolagemAtiva(pjId, titulo) {
        if (!pjId) return;
        const camp = getCamp();
        const pj = camp?.personagens?.find(p => p.id === pjId);
        if (!pj) return;
        rolagemAtivaLocalId = ns.db.gerarId("rol");
        const dados = { id: rolagemAtivaLocalId, pjId, pjNome: pj.identificacao?.nome || "PJ", titulo: titulo || "Teste" };
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("ROLL_ASSIST_OPEN", dados);
        } else {
            const cM = getCampMestre() || camp;
            const sess = ns.permissions.obterSessao();
            ns.permissions.processarEventoClienteNoHost(cM, "ROLL_ASSIST_OPEN", dados, {
                playerId: sess.playerId,
                nome: sess.nomeJogador || "Mestre",
                pjVinculadoId: pjId
            });
            ns.app.emitirPatch("campanha", "", "rolagensAtivas", cM.rolagensAtivas);
            renderizarBarraAjuda();
        }
    }

    function encerrarRolagemAtiva() {
        solicitacaoEmRolagem = null;
        if (!rolagemAtivaLocalId) return;
        const rid = rolagemAtivaLocalId;
        rolagemAtivaLocalId = "";
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("ROLL_ASSIST_CLOSE", { rolagemId: rid });
        } else {
            const cM = getCampMestre() || getCamp();
            if (cM) {
                ns.permissions.processarEventoClienteNoHost(cM, "ROLL_ASSIST_CLOSE", { rolagemId: rid }, {});
                ns.app.emitirPatch("campanha", "", "rolagensAtivas", cM.rolagensAtivas);
                renderizarBarraAjuda();
            }
        }
    }

    function enviarAjuda(rolagemId) {
        const sess = ns.permissions.obterSessao();
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("ROLL_ASSIST_ADD", { rolagemId });
        } else {
            const cM = getCampMestre() || getCamp();
            if (!cM) return;
            ns.permissions.processarEventoClienteNoHost(cM, "ROLL_ASSIST_ADD", { rolagemId }, {
                playerId: sess.playerId,
                nome: sess.nomeJogador || "Mestre",
                pjVinculadoId: sess.pjVinculadoId || ""
            });
            ns.app.emitirPatch("campanha", "", "rolagensAtivas", cM.rolagensAtivas);
            ns.app.agendarSalvamento();
            renderizarBarraAjuda();
        }
    }

    let ultimoCountAjuda = 0;

    function renderizarBarraAjuda() {
        const camp = getCamp();
        const ativas = Array.isArray(camp?.rolagensAtivas) ? camp.rolagensAtivas : [];
        const barra = document.getElementById("barra-acao-ajuda");
        const sess = ns.permissions.obterSessao();

        // Se o modal está aberto nesta aba, atualiza o indicador de ajudantes recebidos e soma +1 automaticamente
        if (rolagemAtivaLocalId) {
            const minhaRol = ativas.find(r => r && r.id === rolagemAtivaLocalId);
            const qtd = minhaRol?.ajudantes?.length || 0;
            const infoAj = document.getElementById("rolador-ajuda-recebida");
            if (infoAj) {
                if (qtd > 0) {
                    infoAj.hidden = false;
                    infoAj.textContent = `Ação de Ajuda (+${qtd}): ${minhaRol.ajudantes.map(a => a.nome).join(", ")}`;
                } else {
                    infoAj.hidden = true;
                }
            }
            if (qtd > ultimoCountAjuda) {
                const diff = qtd - ultimoCountAjuda;
                const inpMod = document.getElementById("dado-modificador");
                if (inpMod) inpMod.value = String((parseInt(inpMod.value, 10) || 0) + diff);
            }
            ultimoCountAjuda = qtd;
        } else {
            ultimoCountAjuda = 0;
            const infoAj = document.getElementById("rolador-ajuda-recebida");
            if (infoAj) infoAj.hidden = true;
        }

        if (!barra) return;
        const outras = ativas.filter(r => r && r.id !== rolagemAtivaLocalId && (!sess.pjVinculadoId || r.pjId !== sess.pjVinculadoId));
        if (outras.length === 0) {
            barra.hidden = true;
            return;
        }
        barra.hidden = false;
        barra.innerHTML = "";
        outras.forEach(rol => {
            const row = document.createElement("div");
            row.className = "item-acao-ajuda";
            const txt = document.createElement("span");
            const qtd = rol.ajudantes?.length || 0;
            txt.textContent = `${rol.pjNome} está rolando ${rol.titulo}` + (qtd > 0 ? ` (${qtd} ajuda(s))` : "");
            const jaAjudou = (rol.ajudantes || []).some(a => (sess.playerId && a.playerId === sess.playerId) || (sess.pjVinculadoId && a.pjId === sess.pjVinculadoId));
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-mini btn-refugio";
            btn.disabled = jaAjudou;
            btn.textContent = jaAjudou ? "Ajuda Enviada" : "Ajudar (+1 dado)";
            btn.addEventListener("click", () => enviarAjuda(rol.id));
            row.append(txt, btn);
            barra.appendChild(row);
        });
    }

    /* -----------------------------
       4. Controle de Uso de Âncoras
    ----------------------------- */

    function usarCenaAncora(pjId) {
        if (!pjId) return;
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("ANCHOR_SCENE_USE", { pjId });
            return;
        }
        const cM = getCampMestre() || getCamp();
        if (!cM) return;
        const sess = ns.permissions.obterSessao();
        const res = ns.permissions.processarEventoClienteNoHost(cM, "ANCHOR_SCENE_USE", { pjId }, {
            playerId: sess.playerId,
            nome: sess.nomeJogador || "Mestre",
            pjVinculadoId: pjId
        });
        if (res.sincronizar) {
            ns.app.emitirPatch("personagem", pjId, "*", cM.personagens.find(p => p.id === pjId));
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
            if (res.notice) ns.app.definirStatus(res.notice);
        } else if (res.notice) {
            ns.app.definirStatus(res.notice);
        }
    }

    function resetarAncorasSessao() {
        const cM = getCampMestre();
        if (!cM || !ns.permissions.ehMestre()) return;
        (cM.personagens || []).forEach(pj => {
            pj.ancoraUsadaSessao = false;
            ns.app.emitirPatch("personagem", pj.id, "ancoraUsadaSessao", false);
        });
        ns.imersao?.registrarLog("ancora", "Mestre iniciou nova sessão: Cenas de Âncora reativadas para todos os PJs.");
        ns.app.agendarSalvamento();
        ns.app.renderizarTudo();
        ns.app.definirStatus("Cenas de Âncora reativadas!");
    }

    function renderizarVinculosAncoras() {
        const camp = getCamp();
        if (!camp) return;
        const pjs = (camp.personagens || []).filter(p => p.tipoPersonagem !== "pnj");
        const box = document.getElementById("painel-vinculos-ancoras");
        if (box) {
            box.innerHTML = "";
            if (pjs.length === 0) {
                box.innerHTML = '<small class="texto-suave">Nenhum PJ cadastrado.</small>';
            } else {
                const sess = ns.permissions.obterSessao();
                pjs.forEach(pj => {
                    const card = document.createElement("div");
                    card.className = "card-ancora-item" + (pj.ancoraUsadaSessao ? " ancora-usada" : "");
                    const nome = pj.identificacao?.nome || "PJ";
                    const pjAnc = (pj.relacionamentos?.pjAncora || "").trim() || "—";
                    const pnjAnc = (pj.relacionamentos?.pnjAncora || "").trim() || "—";

                    const st = document.createElement("strong");
                    if (ns.icons) st.appendChild(ns.icons.criar("ancora", { tamanho: 15 }));
                    st.append(document.createTextNode(` ${nome}`));
                    const info = document.createElement("div");
                    info.className = "texto-suave";
                    info.textContent = `PJ Âncora: ${pjAnc} • PNJ Âncora: ${pnjAnc} • Estresse: ${pj.recursos?.estresse || 0}`;

                    const acoes = document.createElement("div");
                    acoes.className = "linha-inline ocultar-impressao";
                    acoes.style.marginTop = "6px";
                    const podeUsar = ns.permissions.ehMestre() || sess.pjVinculadoId === pj.id;
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "btn-mini" + (pj.ancoraUsadaSessao ? " btn-secundario" : " btn-refugio");
                    btn.disabled = pj.ancoraUsadaSessao || !podeUsar;
                    btn.textContent = pj.ancoraUsadaSessao ? "Cena Usada nesta Sessão" : "Usar Cena de Âncora (−1 Estresse)";
                    btn.addEventListener("click", () => usarCenaAncora(pj.id));
                    acoes.appendChild(btn);

                    card.append(st, info, acoes);
                    box.appendChild(card);
                });
            }
        }

        // Atualiza botão dentro da ficha do PJ ativo
        const pjAtivoId = ns.personagens?.obterPjAtivoId?.();
        const pjAtivo = camp.personagens.find(p => p.id === pjAtivoId);
        const btnFicha = document.getElementById("btn-pj-usar-cena-ancora");
        if (btnFicha && pjAtivo) {
            btnFicha.disabled = Boolean(pjAtivo.ancoraUsadaSessao) || !ns.app.podeEditarEntidade("personagem", pjAtivo.id);
            btnFicha.textContent = pjAtivo.ancoraUsadaSessao
                ? "Cena de Âncora já usada nesta sessão"
                : "Usar Cena de Âncora (Aliviar 1 Estresse)";
        }
    }

    /* -----------------------------
       5. Mural Colaborativo do Grupo
    ----------------------------- */

    function salvarCampoMural(campo, valor) {
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("MURAL_UPDATE", { campo, valor });
            return;
        }
        const cM = getCampMestre() || getCamp();
        if (!cM) return;
        const sess = ns.permissions.obterSessao();
        ns.permissions.processarEventoClienteNoHost(cM, "MURAL_UPDATE", { campo, valor }, {
            playerId: sess.playerId,
            nome: sess.nomeJogador || "Mestre",
            pjVinculadoId: sess.pjVinculadoId || ""
        });
        ns.app.emitirPatch("campanha", "", "muralGrupo", cM.muralGrupo);
        ns.app.agendarSalvamento();
        renderizarMural();
    }

    function renderizarMural() {
        const m = getCamp()?.muralGrupo;
        if (!m) return;
        const mapaCampos = {
            planosExpedicao: "mural-planos-expedicao",
            prioridadesColeta: "mural-prioridades-coleta",
            notasFaccoes: "mural-notas-faccoes"
        };
        Object.entries(mapaCampos).forEach(([chave, id]) => {
            const el = document.getElementById(id);
            if (el && document.activeElement !== el) {
                el.value = m[chave] || "";
            }
        });
        const meta = document.getElementById("mural-ultima-edicao");
        if (meta) {
            meta.textContent = m.atualizadoPor
                ? `Última edição por ${m.atualizadoPor} às ${formatarHoraCurta(m.atualizadoEm)}`
                : "Ainda sem edições — todos os jogadores podem colaborar aqui em tempo real.";
        }
    }

    /* -----------------------------
       6. PNJs "Em Cena", Anotações Individuais e Confiança/Postura
    ----------------------------- */

    function obterListaPnjsEmCena(camp) {
        if (!camp) return [];
        if (!ns.permissions.ehMestre() && Array.isArray(camp.encontrosEmCena)) {
            return camp.encontrosEmCena;
        }
        const lista = [];
        (camp.refugio?.pnjs || []).forEach(p => {
            if (!p || !p.emCena) return;
            lista.push({
                id: p.id,
                origemTipo: "refugio",
                nome: p.nome || "Sobrevivente",
                ocupacao: p.ocupacao || "",
                descricao: p.descricao || "",
                foto: p.foto || "",
                vidaAtual: [0, 1, 2, 3].includes(Number(p.vidaAtual)) ? Number(p.vidaAtual) : 3,
                statusSituacao: p.statusSituacao || "normal",
                postura: p.postura || "neutro",
                posturaVisibilidade: p.posturaVisibilidade || "mestre"
            });
        });
        (camp.personagens || []).filter(p => p && p.tipoPersonagem === "pnj" && p.emCena).forEach(p => {
            lista.push({
                id: p.id,
                origemTipo: "ficha",
                nome: p.identificacao?.nome || "Sobrevivente",
                ocupacao: p.identificacao?.arquetipo || "",
                descricao: p.identificacao?.descricao || "",
                foto: p.fotoWebP || "",
                vidaAtual: [0, 1, 2, 3].includes(Number(p.vida?.atual)) ? Number(p.vida.atual) : 3,
                statusSituacao: p.statusSituacao || "normal",
                postura: p.postura || "neutro",
                posturaVisibilidade: p.posturaVisibilidade || "mestre"
            });
        });
        return lista;
    }

    function salvarNotaPnj(pnjId, texto) {
        if (!pnjId) return;
        if (ehClienteRede()) {
            ns.syncManager.enviarEventoCliente("PNJ_NOTE_SAVE", { pnjId, texto });
            return;
        }
        const cM = getCampMestre() || getCamp();
        if (!cM) return;
        const sess = ns.permissions.obterSessao();
        ns.permissions.processarEventoClienteNoHost(cM, "PNJ_NOTE_SAVE", { pnjId, texto }, {
            playerId: sess.playerId,
            nome: sess.nomeJogador || "Mestre",
            pjVinculadoId: sess.pjVinculadoId || ""
        });
        ns.app.emitirPatch("campanha", "", "anotacoesPnjs", cM.anotacoesPnjs);
        ns.app.agendarSalvamento();
    }

    function renderizarPnjsEmCena() {
        const camp = getCamp();
        const box = document.getElementById("painel-pnjs-em-cena");
        const boxEsc = document.getElementById("escudo-pnjs-em-cena");
        const sec = document.getElementById("secao-pnjs-em-cena");
        const btnTopo = document.getElementById("btn-em-cena-topo");
        if (!camp) return;

        const lista = obterListaPnjsEmCena(camp);
        if (btnTopo) {
            btnTopo.hidden = lista.length === 0;
            btnTopo.textContent = `Em Cena (${lista.length})`;
        }
        if (sec) sec.hidden = lista.length === 0;

        if (boxEsc && ns.permissions.ehMestre()) {
            boxEsc.innerHTML = "";
            if (lista.length === 0) {
                boxEsc.innerHTML = '<small class="texto-suave">Nenhum PNJ marcado como "Em Cena". Ative em Refúgio &gt; Sobreviventes &amp; PNJs.</small>';
            } else {
                lista.forEach(pnj => {
                    const cardE = document.createElement("div");
                    cardE.className = "card-pnj-em-cena";
                    const imgE = document.createElement("img");
                    imgE.className = "foto-mini-polaroid";
                    imgE.src = pnj.foto || ns.imagens?.PLACEHOLDER_FOTO || "";
                    imgE.alt = pnj.nome;
                    const corpoE = document.createElement("div");
                    corpoE.className = "pnj-em-cena-corpo";
                    const stE = document.createElement("strong");
                    stE.textContent = pnj.nome;
                    const metaE = document.createElement("div");
                    metaE.className = "texto-suave";
                    metaE.textContent = `${ESTADOS_VIDA[pnj.vidaAtual] || "Ileso"} • Postura: ${obterInfoPostura(pnj.postura).rotulo}`;
                    const acoesE = document.createElement("div");
                    acoesE.className = "linha-inline";
                    acoesE.style.marginTop = "6px";
                    const btnProjE = document.createElement("button");
                    btnProjE.type = "button";
                    btnProjE.className = "btn-mini btn-posicao";
                    btnProjE.textContent = "Projetar";
                    btnProjE.addEventListener("click", () => ns.cenarios?.projetarPnj(pnj));
                    const btnTirarE = document.createElement("button");
                    btnTirarE.type = "button";
                    btnTirarE.className = "btn-mini btn-secundario";
                    btnTirarE.textContent = "Tirar de Cena";
                    btnTirarE.addEventListener("click", () => {
                        const cM = getCampMestre();
                        if (!cM) return;
                        if (pnj.origemTipo === "refugio") {
                            const target = (cM.refugio?.pnjs || []).find(x => x.id === pnj.id);
                            if (target) target.emCena = false;
                            ns.app.emitirPatch("refugio", "", "pnjs", cM.refugio.pnjs);
                        } else {
                            const target = (cM.personagens || []).find(x => x.id === pnj.id);
                            if (target) target.emCena = false;
                            ns.app.emitirPatch("personagem", pnj.id, "emCena", false);
                        }
                        ns.app.agendarSalvamento();
                        ns.app.renderizarTudo();
                    });
                    acoesE.append(btnProjE, btnTirarE);
                    corpoE.append(stE, metaE, acoesE);
                    cardE.append(imgE, corpoE);
                    boxEsc.appendChild(cardE);
                });
            }
        }
        if (!box) return;

        const ehMestre = ns.permissions.ehMestre();
        const sess = ns.permissions.obterSessao();
        const activeId = document.activeElement?.dataset?.notaPnjId || "";

        // Se o usuário estiver digitando uma anotação de PNJ aqui, não reconstrói aquele textarea
        if (activeId && box.contains(document.activeElement)) return;

        box.innerHTML = "";
        if (lista.length === 0) {
            box.innerHTML = '<small class="texto-suave">Nenhum PNJ marcado como "Em Cena". Ative o botão "Em Cena" em um PNJ no Refúgio ou na ficha para exibi-lo aos jogadores.</small>';
            return;
        }

        lista.forEach(pnj => {
            const card = document.createElement("div");
            card.className = "card-pnj-em-cena";

            const img = document.createElement("img");
            img.className = "foto-mini-polaroid";
            img.src = pnj.foto || ns.imagens?.PLACEHOLDER_FOTO || "";
            img.alt = pnj.nome;

            const corpo = document.createElement("div");
            corpo.className = "pnj-em-cena-corpo";

            const topo = document.createElement("div");
            topo.className = "sobrevivente-badges";
            const st = document.createElement("strong");
            st.textContent = pnj.nome;
            const spVida = document.createElement("span");
            spVida.className = `badge-vida badge-vida-${pnj.vidaAtual}`;
            spVida.textContent = ESTADOS_VIDA[pnj.vidaAtual] || "Ileso";
            topo.append(st, spVida);

            if (pnj.statusSituacao && pnj.statusSituacao !== "normal") {
                const spSit = document.createElement("span");
                spSit.className = `badge-situacao-pnj sit-${pnj.statusSituacao}`;
                spSit.textContent = obterInfoSituacao(pnj.statusSituacao).rotulo;
                topo.appendChild(spSit);
            }
            if (pnj.posturaVisibilidade === "todos" || ehMestre) {
                const pInfo = obterInfoPostura(pnj.postura || "neutro");
                const spPos = document.createElement("span");
                spPos.className = `badge-postura postura-${pInfo.id}`;
                if (ns.icons) spPos.appendChild(ns.icons.criar(pInfo.icone, { tamanho: 13 }));
                spPos.append(document.createTextNode(` ${pInfo.rotulo}${ehMestre && pnj.posturaVisibilidade !== "todos" ? " (Oculta)" : ""}`));
                topo.appendChild(spPos);
            }
            corpo.appendChild(topo);

            if (pnj.ocupacao) {
                const oc = document.createElement("div");
                oc.className = "texto-suave";
                oc.textContent = pnj.ocupacao;
                corpo.appendChild(oc);
            }
            if (pnj.descricao) {
                const desc = document.createElement("p");
                desc.style.margin = "4px 0 6px";
                desc.style.fontSize = "12.5px";
                desc.textContent = pnj.descricao;
                corpo.appendChild(desc);
            }

            // Anotação privada individual
            const mapaNotas = camp.anotacoesPnjs?.[pnj.id] || {};
            if (!ehMestre) {
                const chaveAutor = sess.playerId || sess.pjVinculadoId || sess.nomeJogador;
                const notaObj = mapaNotas[chaveAutor] || Object.values(mapaNotas).find(n => n && ((sess.pjVinculadoId && n.pjId === sess.pjVinculadoId) || (sess.playerId && n.playerId === sess.playerId)));
                const lbl = document.createElement("label");
                lbl.className = "label-nota-pnj ocultar-impressao";
                lbl.textContent = "Minhas impressões / suspeitas (privado — só você e o Mestre veem):";
                const ta = document.createElement("textarea");
                ta.rows = 2;
                ta.dataset.notaPnjId = pnj.id;
                ta.value = notaObj?.texto || "";
                ta.placeholder = "Ex: Parece esconder alguma coisa sobre o gerador...";
                ta.addEventListener("input", () => {
                    clearTimeout(timersNotaPnj.get(pnj.id));
                    timersNotaPnj.set(pnj.id, setTimeout(() => salvarNotaPnj(pnj.id, ta.value), 350));
                });
                lbl.appendChild(ta);
                corpo.appendChild(lbl);
            } else {
                const notasArr = Object.values(mapaNotas).filter(n => n && (n.texto || "").trim());
                if (notasArr.length > 0) {
                    const boxM = document.createElement("div");
                    boxM.className = "notas-jogadores-pnj ocultar-impressao";
                    const tit = document.createElement("small");
                    tit.className = "label-titulo";
                    tit.textContent = "Anotações dos Jogadores sobre este PNJ:";
                    boxM.appendChild(tit);
                    notasArr.forEach(n => {
                        const ln = document.createElement("div");
                        ln.className = "texto-suave";
                        ln.textContent = `${n.nome || "Jogador"}: "${n.texto}"`;
                        boxM.appendChild(ln);
                    });
                    corpo.appendChild(boxM);
                }
                const acoesM = document.createElement("div");
                acoesM.className = "linha-inline ocultar-impressao";
                acoesM.style.marginTop = "6px";
                const btnProj = document.createElement("button");
                btnProj.type = "button";
                btnProj.className = "btn-mini btn-posicao";
                btnProj.textContent = "Projetar (Spotlight)";
                btnProj.addEventListener("click", () => ns.cenarios?.projetarPnj(pnj));
                const btnTirar = document.createElement("button");
                btnTirar.type = "button";
                btnTirar.className = "btn-mini btn-secundario";
                btnTirar.textContent = "Tirar de Cena";
                btnTirar.addEventListener("click", () => {
                    const cM = getCampMestre();
                    if (!cM) return;
                    if (pnj.origemTipo === "refugio") {
                        const target = (cM.refugio?.pnjs || []).find(x => x.id === pnj.id);
                        if (target) target.emCena = false;
                        ns.app.emitirPatch("refugio", "", "pnjs", cM.refugio.pnjs);
                    } else {
                        const target = (cM.personagens || []).find(x => x.id === pnj.id);
                        if (target) target.emCena = false;
                        ns.app.emitirPatch("personagem", pnj.id, "emCena", false);
                    }
                    ns.app.agendarSalvamento();
                    ns.app.renderizarTudo();
                });
                acoesM.append(btnProj, btnTirar);
                corpo.appendChild(acoesM);
            }

            card.append(img, corpo);
            box.appendChild(card);
        });
    }

    /* -----------------------------
       7. Alerta de PNJ Âncora na Ficha do PJ
    ----------------------------- */

    function localizarPnjPorNome(camp, nomeAncora) {
        const alvo = String(nomeAncora || "").trim().toLowerCase();
        if (!alvo || !camp) return null;
        const doRef = (camp.refugio?.pnjs || []).find(p => p && String(p.nome || "").trim().toLowerCase() === alvo);
        if (doRef) {
            return {
                id: doRef.id,
                nome: doRef.nome,
                vidaAtual: [0, 1, 2, 3].includes(Number(doRef.vidaAtual)) ? Number(doRef.vidaAtual) : 3,
                statusSituacao: doRef.statusSituacao || "normal",
                emExpedicao: (camp.viagens?.expedicaoAtual || []).includes(doRef.id)
            };
        }
        const daFicha = (camp.personagens || []).find(p => p && p.tipoPersonagem === "pnj" && String(p.identificacao?.nome || "").trim().toLowerCase() === alvo);
        if (daFicha) {
            return {
                id: daFicha.id,
                nome: daFicha.identificacao.nome,
                vidaAtual: [0, 1, 2, 3].includes(Number(daFicha.vida?.atual)) ? Number(daFicha.vida.atual) : 3,
                statusSituacao: daFicha.statusSituacao || "normal",
                emExpedicao: Boolean(daFicha.statusExpedicao) || (camp.viagens?.expedicaoAtual || []).includes(daFicha.id)
            };
        }
        const emCena = (camp.encontrosEmCena || []).find(p => p && String(p.nome || "").trim().toLowerCase() === alvo);
        if (emCena) {
            return {
                id: emCena.id,
                nome: emCena.nome,
                vidaAtual: emCena.vidaAtual ?? 3,
                statusSituacao: emCena.statusSituacao || "normal",
                emExpedicao: (camp.viagens?.expedicaoAtual || []).includes(emCena.id)
            };
        }
        return null;
    }

    function atualizarAlertaPnjAncora() {
        const banner = document.getElementById("pj-alerta-pnj-ancora");
        const camp = getCamp();
        const pjId = ns.personagens?.obterPjAtivoId?.();
        const pj = camp?.personagens?.find(p => p.id === pjId);
        if (!banner || !pj) return;

        const mensagens = [];
        const normNome = (s) => String(s || "").trim().toLowerCase();

        // 1. Alerta de PJ Âncora (M1)
        const nomePjAnc = (pj.relacionamentos?.pjAncora || "").trim();
        if (nomePjAnc) {
            const pjAnc = (camp.personagens || []).find(p =>
                p && p.id !== pj.id && p.tipoPersonagem !== "pnj" && normNome(p.identificacao?.nome) === normNome(nomePjAnc)
            );
            if (pjAnc) {
                const alertsPj = [];
                const vidaPj = Number.isFinite(Number(pjAnc.vida?.atual)) ? Number(pjAnc.vida.atual) : 3;
                const lesAtivas = Array.isArray(pjAnc.vida?.lesoesAtivas) ? pjAnc.vida.lesoesAtivas : [];
                if (pjAnc.vida?.morto) alertsPj.push("MORTO");
                else if (vidaPj === 0) alertsPj.push("Vida 0 (Incapacitado)");
                if (lesAtivas.length > 0) alertsPj.push(`${lesAtivas.length} Lesão(ões) Crítica(s)`);
                else if (String(pjAnc.vida?.lesoes || "").trim()) alertsPj.push("Sofreu Lesão Crítica");
                if (alertsPj.length > 0) {
                    mensagens.push(`PJ Âncora (${pjAnc.identificacao?.nome || nomePjAnc}): ${alertsPj.join(" • ")}`);
                }
            }
        }

        // 2. Alerta de PNJ Âncora
        const nomeAnc = (pj.relacionamentos?.pnjAncora || "").trim();
        if (nomeAnc) {
            const pnj = localizarPnjPorNome(camp, nomeAnc);
            if (pnj) {
                const alertsPnj = [];
                if (pnj.statusSituacao && pnj.statusSituacao !== "normal") {
                    alertsPnj.push(`Situação: ${obterInfoSituacao(pnj.statusSituacao).rotulo}`);
                }
                if (pnj.vidaAtual < 3) {
                    alertsPnj.push(`Condição física: ${ESTADOS_VIDA[pnj.vidaAtual] || "Ferido"}`);
                }
                if (pnj.emExpedicao) {
                    alertsPnj.push("Atualmente fora em Expedição");
                }
                if (alertsPnj.length > 0) {
                    mensagens.push(`PNJ Âncora (${pnj.nome}): ${alertsPnj.join(" • ")}`);
                }
            }
        }

        const assinatura = mensagens.join("|");
        const anterior = ultimoStatusAncoraAlerta.get(pj.id) || "";
        ultimoStatusAncoraAlerta.set(pj.id, assinatura);

        if (mensagens.length === 0) {
            banner.hidden = true;
            return;
        }
        banner.hidden = false;
        banner.innerHTML = "";
        if (ns.icons) banner.appendChild(ns.icons.criar("alerta-ancora", { tamanho: 17 }));
        const txt = document.createElement("span");
        txt.textContent = `Alerta de Âncora — ${mensagens.join(" | ")}.`;
        banner.appendChild(txt);

        if (anterior !== assinatura && ns.permissions.ehJogador() && ns.permissions.obterSessao().pjVinculadoId === pj.id) {
            ns.app.definirStatus(`Alerta de Âncora: ${mensagens.join(" | ")}`);
        }
    }

    function renderizar() {
        renderizarSinalizadores();
        popularFormSolicitacaoTeste();
        renderizarSolicitacoesTeste();
        renderizarBarraAjuda();
        renderizarVinculosAncoras();
        renderizarMural();
        renderizarPnjsEmCena();
        atualizarAlertaPnjAncora();
    }

    function inicializar() {
        document.getElementById("btn-sinal-agir")?.addEventListener("click", () => alternarSinalizador("agir"));
        document.getElementById("btn-sinal-duvida")?.addEventListener("click", () => alternarSinalizador("duvida"));
        document.getElementById("btn-escudo-limpar-sinais")?.addEventListener("click", () => limparSinalizador("*"));

        document.getElementById("escudo-teste-pericia")?.addEventListener("change", (e) => {
            const per = ns.regras.MAPA_PERICIAS?.[e.target.value];
            const selAttr = document.getElementById("escudo-teste-atributo");
            if (per && selAttr) selAttr.value = per.atributoId;
        });
        document.getElementById("btn-escudo-solicitar-teste")?.addEventListener("click", criarSolicitacaoTeste);

        document.getElementById("btn-pj-usar-cena-ancora")?.addEventListener("click", () => {
            const pjId = ns.personagens?.obterPjAtivoId?.();
            if (pjId) usarCenaAncora(pjId);
        });
        document.getElementById("btn-escudo-resetar-ancoras")?.addEventListener("click", resetarAncorasSessao);

        document.getElementById("btn-em-cena-topo")?.addEventListener("click", () => {
            ns.app.irParaVista("painel");
            document.getElementById("secao-pnjs-em-cena")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });

        // Mural Colaborativo do Grupo (debounce por campo)
        [
            ["mural-planos-expedicao", "planosExpedicao"],
            ["mural-prioridades-coleta", "prioridadesColeta"],
            ["mural-notas-faccoes", "notasFaccoes"]
        ].forEach(([elId, campo]) => {
            document.getElementById(elId)?.addEventListener("input", (e) => {
                clearTimeout(timerMuralDebounce);
                const val = e.target.value;
                timerMuralDebounce = setTimeout(() => salvarCampoMural(campo, val), 300);
            });
        });

        // Limpa rolagem ativa quando o modal de dados fecha
        document.getElementById("modal-dados")?.addEventListener("close", () => {
            encerrarRolagemAtiva();
        });
    }

    ns.mesa = {
        POSTURAS,
        SITUACOES_PNJ,
        obterInfoPostura,
        obterInfoSituacao,
        inicializar,
        renderizar,
        alternarSinalizador,
        iniciarRolagemAtiva,
        encerrarRolagemAtiva,
        aoConcluirRolagemModal,
        usarCenaAncora,
        resetarAncorasSessao,
        atualizarAlertaPnjAncora
    };

})(window.TWDCampanha);
