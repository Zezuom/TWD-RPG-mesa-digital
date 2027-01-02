/* =====================================
   MÓDULO DE REFÚGIO — SUÍTE TWD RPG
   Relógio Global (dias restantes), PJs em tempo real + PNJs,
   Validação de Alocação em Projetos e Transferência de Itens para PJ
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const refData = window.TWDRefugio || {};
    const projetosDisponiveis = refData.projetosDisponiveis || {};
    const categoriasProjetos = refData.categoriasProjetos || [];
    const tiposRefugio = refData.tiposRefugio || [];
    const NOMES_ARQUETIPOS = refData.NOMES_ARQUETIPOS || {};
    const ESTADOS_VIDA = refData.ESTADOS_VIDA || { 3: "Ileso", 2: "Machucado", 1: "Surrado", 0: "Incapacitado" };
    const CATEGORIAS_ITENS = refData.CATEGORIAS_ITENS || ["Arma", "Armadura", "Médico", "Ferramenta", "Veículo", "Geral"];

    const getCamp = () => ns.app.obterCampanha();
    let subvistaAtiva = "principal";
    let filtroExternos = "todos";

    function abrirSubvista(qual = "principal") {
        const ehMestre = ns.permissions.ehMestre();
        subvistaAtiva = (qual === "externos" && ehMestre) ? "externos" : "principal";
        const alvo = subvistaAtiva === "externos" ? "ref-externos" : "ref-base";
        ns.app?.ativarSubaba?.("refugio", alvo);
        if (subvistaAtiva === "externos" && ehMestre) renderizarRefugiosExternos();
    }

    function popularSelectTipos() {
        const sel = document.getElementById("ref-tipo-local");
        if (!sel) return;
        sel.innerHTML = "";
        tiposRefugio.forEach(t => {
            const o = document.createElement("option");
            o.value = t.id;
            o.textContent = t.limiteProjetos !== null ? `${t.nome} — Máx. ${t.limiteProjetos}` : t.nome;
            sel.appendChild(o);
        });
    }

    function popularSelectProjetos(sel, placeholder, valorAtual = "") {
        sel.innerHTML = `<option value="">${placeholder}</option>`;
        const mapa = new Map();
        categoriasProjetos.forEach(c => mapa.set(c, []));
        Object.entries(projetosDisponiveis).forEach(([nome, info]) => {
            const cat = info.categoria || "Outros";
            if (!mapa.has(cat)) mapa.set(cat, []);
            mapa.get(cat).push(nome);
        });
        mapa.forEach((nomes, cat) => {
            if (!nomes.length) return;
            const grp = document.createElement("optgroup");
            grp.label = cat;
            nomes.forEach(n => {
                const o = document.createElement("option");
                o.value = n;
                o.textContent = n;
                grp.appendChild(o);
            });
            sel.appendChild(grp);
        });
        if (valorAtual) {
            if (!Array.from(sel.options).some(o => o.value === valorAtual)) {
                const ex = document.createElement("option");
                ex.value = valorAtual;
                ex.textContent = valorAtual;
                sel.appendChild(ex);
            }
            sel.value = valorAtual;
        }
    }

    function popularSelectSetorMapa(sel, valor = "F6") {
        const viag = window.TWDViagem || {};
        sel.innerHTML = "";
        (viag.LINHAS || [1,2,3,4,5,6,7,8,9,10,11,12]).forEach(l => {
            (viag.COLUNAS || ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P"]).forEach(c => {
                const coord = `${c}${l}`;
                const o = document.createElement("option");
                o.value = coord;
                o.textContent = coord;
                sel.appendChild(o);
            });
        });
        sel.value = valor || "F6";
    }

    function obterTodosSobreviventes() {
        const camp = getCamp();
        const pjs = (camp.personagens || [])
            .filter(pj => (pj.vinculoRefugio || (pj.tipoPersonagem === "pnj" ? "nenhum" : "principal")) === "principal")
            .map(pj => ({
                id: pj.id,
                ehPJ: true,
                nome: pj.identificacao.nome || "PJ sem nome",
                ocupacao: NOMES_ARQUETIPOS[pj.identificacao.arquetipo] || "Sobrevivente",
                vidaAtual: pj.vida.atual,
                lesoes: pj.vida.lesoes || "",
                estresse: pj.recursos.estresse || 0,
                talentos: pj.talentos.selecionados || [],
                emExpedicao: camp.viagens.expedicaoAtual.includes(pj.id) || Boolean(pj.statusExpedicao),
                foto: pj.fotoWebP || ""
            }));

        const pnjs = (camp.refugio.pnjs || [])
            .filter(p => (p.vinculoRefugio || "principal") === "principal")
            .map(p => ({
                id: p.id,
                ehPJ: false,
                nome: p.nome || "PNJ sem nome",
                idade: p.idade || "",
                ocupacao: p.ocupacao || "",
                vidaAtual: [0, 1, 2, 3].includes(Number(p.vidaAtual)) ? Number(p.vidaAtual) : 3,
                lesoes: "",
                talentos: p.talentos ? String(p.talentos).split(",").map(s => s.trim()).filter(Boolean) : [],
                descricao: p.descricao || "",
                emExpedicao: camp.viagens.expedicaoAtual.includes(p.id),
                foto: p.foto || ""
            }));

        return [...pjs, ...pnjs];
    }

    function validarAlocacaoProjeto(projeto, todos) {
        const camp = getCamp();
        const alertas = [];
        const destaquesTalentos = [];
        const infoCat = projetosDisponiveis[projeto.nome] || {};
        const talentosUteis = infoCat.talentosUteis || [];
        const idsProjeto = Array.isArray(projeto.trabalhadoresIds) ? projeto.trabalhadoresIds : [];

        idsProjeto.forEach(workerId => {
            const s = todos.find(x => x.id === workerId);
            if (!s) return;

            if (s.vidaAtual === 0) {
                alertas.push(`${s.nome} está INCAPACITADO (Vida 0)!`);
            } else if (s.lesoes && s.lesoes.trim()) {
                alertas.push(`${s.nome} possui Lesão Crítica ativa.`);
            }

            if (s.emExpedicao) {
                alertas.push(`${s.nome} está em expedição (fora da base)!`);
            }

            const outro = camp.refugio.projetosAtuais.find(p =>
                p.id !== projeto.id && Array.isArray(p.trabalhadoresIds) && p.trabalhadoresIds.includes(workerId)
            );
            if (outro) {
                alertas.push(`${s.nome} já está alocado em "${outro.nome || "outro projeto"}".`);
            }

            const matchs = s.talentos.filter(t => talentosUteis.includes(t));
            if (matchs.length > 0) {
                destaquesTalentos.push(`${s.nome}: ${matchs.join(", ")}`);
            }
        });

        return { alertas, destaquesTalentos };
    }

    function renderizarProjetosAtuais() {
        const container = document.getElementById("ref-lista-projetos");
        const camp = getCamp();
        const ref = camp.refugio;
        const todos = obterTodosSobreviventes();
        const editavel = ns.app.podeEditarEntidade("refugio", "");

        container.innerHTML = "";
        if (ref.projetosAtuais.length === 0) {
            container.innerHTML = '<div class="empty-state-guiado"><p>Nenhum projeto em andamento no Refúgio.</p><small class="texto-suave">Clique no botão abaixo para construir uma Horta, Muro, Enfermaria ou Posto Avançado.</small></div>';
            return;
        }

        ref.projetosAtuais.forEach(proj => {
            const card = document.createElement("div");
            const pronto = (parseInt(proj.diasRestantes, 10) || 0) <= 0;
            card.className = "projeto" + (pronto ? " projeto-pronto" : "");

            const topo = document.createElement("div");
            topo.className = "projeto-cabecalho";
            const selo = document.createElement("span");
            selo.className = pronto ? "selo-concluido" : "selo-ativo";
            selo.textContent = pronto ? "PRONTO PARA CONCLUIR (0 dias)" : `Em andamento • ${proj.diasRestantes} dia(s)`;

            const acoes = document.createElement("div");
            acoes.className = "projeto-acoes ocultar-impressao";
            const btnConcluir = document.createElement("button");
            btnConcluir.type = "button";
            btnConcluir.className = "btn-mini btn-concluir-projeto";
            btnConcluir.textContent = "Concluir";
            btnConcluir.disabled = !editavel;
            btnConcluir.addEventListener("click", () => {
                if (!proj.nome) { alert("Escolha um nome de projeto primeiro."); return; }
                const setorPosto = /posto avan[cç]ado/i.test(proj.nome) ? (camp.viagens.posicaoAtual || ref.coordenadaMapa.setor) : "";
                ref.projetosConcluidos.push({
                    id: proj.id,
                    nome: proj.nome,
                    descricao: proj.descricao,
                    trabalhadoresIds: proj.trabalhadoresIds || [],
                    dataConclusao: `Dia ${camp.diaAtual}`,
                    setorMapa: setorPosto,
                    mapa: camp.viagens.mapaAtivo
                });
                ref.projetosAtuais = ref.projetosAtuais.filter(p => p.id !== proj.id);
                emitirRefugio("projetosAtuais");
                emitirRefugio("projetosConcluidos");
                ns.app.definirStatus(`Projeto "${proj.nome}" concluído no Dia ${camp.diaAtual}!`);
                renderizar();
                ns.app.notificarAlteracaoGlobal("refugio");
            });

            const btnRem = document.createElement("button");
            btnRem.type = "button";
            btnRem.className = "btn-mini btn-perigo";
            btnRem.textContent = "Remover";
            btnRem.disabled = !editavel;
            btnRem.addEventListener("click", () => {
                ref.projetosAtuais = ref.projetosAtuais.filter(p => p.id !== proj.id);
                emitirRefugio("projetosAtuais");
                renderizar();
                ns.app.notificarAlteracaoGlobal("refugio");
            });

            acoes.append(btnConcluir, btnRem);
            topo.append(selo, acoes);

            const grid = document.createElement("div");
            grid.className = "projeto-grid-integrado";

            const lblNome = document.createElement("label");
            lblNome.textContent = "PROJETO";
            const selNome = document.createElement("select");
            popularSelectProjetos(selNome, "Selecione um projeto...", proj.nome || "");
            selNome.disabled = !editavel;
            selNome.addEventListener("change", () => {
                proj.nome = selNome.value;
                const info = projetosDisponiveis[proj.nome];
                if (info) {
                    proj.descricao = info.descricao;
                    proj.pessoas = info.pessoas;
                    proj.prazoDias = info.prazoDias;
                    proj.diasRestantes = info.prazoDias;
                }
                emitirRefugio("projetosAtuais");
                renderizar();
                ns.app.notificarAlteracaoGlobal("refugio");
            });
            lblNome.appendChild(selNome);

            const lblDias = document.createElement("label");
            lblDias.textContent = "DIAS RESTANTES";
            const inpDias = document.createElement("input");
            inpDias.type = "number";
            inpDias.min = "0";
            inpDias.value = proj.diasRestantes ?? 0;
            inpDias.disabled = !editavel;
            inpDias.addEventListener("input", () => {
                proj.diasRestantes = Math.max(0, parseInt(inpDias.value, 10) || 0);
                selo.className = proj.diasRestantes <= 0 ? "selo-concluido" : "selo-ativo";
                selo.textContent = proj.diasRestantes <= 0 ? "PRONTO PARA CONCLUIR (0 dias)" : `Em andamento • ${proj.diasRestantes} dia(s)`;
                card.classList.toggle("projeto-pronto", proj.diasRestantes <= 0);
                emitirRefugio("projetosAtuais");
            });
            lblDias.appendChild(inpDias);

            const lblPessoas = document.createElement("label");
            lblPessoas.textContent = "PESSOAS NEC.";
            const inpPessoas = document.createElement("input");
            inpPessoas.type = "number";
            inpPessoas.min = "0";
            inpPessoas.value = proj.pessoas ?? "";
            inpPessoas.disabled = !editavel;
            inpPessoas.addEventListener("input", () => {
                proj.pessoas = inpPessoas.value;
                emitirRefugio("projetosAtuais");
            });
            lblPessoas.appendChild(inpPessoas);

            grid.append(lblNome, lblDias, lblPessoas);

            const lblDesc = document.createElement("label");
            lblDesc.textContent = "DESCRIÇÃO";
            const txtDesc = document.createElement("textarea");
            txtDesc.rows = 2;
            txtDesc.value = proj.descricao || "";
            txtDesc.disabled = !editavel;
            txtDesc.addEventListener("input", () => { proj.descricao = txtDesc.value; emitirRefugio("projetosAtuais"); });
            lblDesc.appendChild(txtDesc);

            // Alocação validada de trabalhadores (PJs + PNJs)
            const boxTrab = document.createElement("div");
            boxTrab.className = "box-trabalhadores";
            const titTrab = document.createElement("div");
            titTrab.className = "label-titulo";
            titTrab.textContent = "TRABALHADORES ALOCADOS (PJs e PNJs)";
            boxTrab.appendChild(titTrab);

            const listaChk = document.createElement("div");
            listaChk.className = "grade-trabalhadores";
            if (!Array.isArray(proj.trabalhadoresIds)) proj.trabalhadoresIds = [];

            if (todos.length === 0) {
                listaChk.innerHTML = '<small class="texto-suave">Cadastre PJs ou PNJs para alocar trabalhadores.</small>';
            } else {
                todos.forEach(s => {
                    const lbl = document.createElement("label");
                    lbl.className = "chip-trabalhador";
                    if (s.vidaAtual === 0) lbl.classList.add("alerta-vida");
                    const chk = document.createElement("input");
                    chk.type = "checkbox";
                    chk.checked = proj.trabalhadoresIds.includes(s.id);
                    chk.disabled = !editavel;
                    chk.addEventListener("change", () => {
                        if (chk.checked) {
                            if (!proj.trabalhadoresIds.includes(s.id)) proj.trabalhadoresIds.push(s.id);
                        } else {
                            proj.trabalhadoresIds = proj.trabalhadoresIds.filter(id => id !== s.id);
                        }
                        emitirRefugio("projetosAtuais");
                        renderizarProjetosAtuais();
                    });
                    const tag = s.ehPJ ? "PJ" : "PNJ";
                    const extra = s.emExpedicao ? " (Em Expedição)" : (s.vidaAtual === 0 ? " (Incapacitado)" : "");
                    lbl.append(chk, document.createTextNode(` [${tag}] ${s.nome}${extra}`));
                    listaChk.appendChild(lbl);
                });
            }
            boxTrab.appendChild(listaChk);

            const { alertas, destaquesTalentos } = validarAlocacaoProjeto(proj, todos);
            if (destaquesTalentos.length > 0) {
                const divOk = document.createElement("div");
                divOk.className = "alerta-talento-util";
                divOk.textContent = "Talentos úteis alocados: " + destaquesTalentos.join(" • ");
                boxTrab.appendChild(divOk);
            }
            if (alertas.length > 0) {
                const divErr = document.createElement("div");
                divErr.className = "alerta-soft";
                divErr.textContent = alertas.join(" | ");
                boxTrab.appendChild(divErr);
            }

            card.append(topo, grid, lblDesc, boxTrab);
            container.appendChild(card);
        });
    }

    function renderizarProjetosConcluidos() {
        const container = document.getElementById("ref-lista-concluidos");
        const ref = getCamp().refugio;
        const editavel = ns.app.podeEditarEntidade("refugio", "");
        container.innerHTML = "";

        if (ref.projetosConcluidos.length === 0) {
            container.innerHTML = '<div class="vazio-aviso">Nenhum projeto concluído ainda.</div>';
            return;
        }

        ref.projetosConcluidos.forEach(proj => {
            const card = document.createElement("div");
            card.className = "projeto-concluido";

            const topo = document.createElement("div");
            topo.className = "projeto-cabecalho";
            const selo = document.createElement("span");
            selo.className = "selo-concluido";
            selo.textContent = `CONCLUÍDO (${proj.dataConclusao || "—"})`;

            const acoes = document.createElement("div");
            acoes.className = "projeto-acoes ocultar-impressao";
            if (proj.setorMapa) {
                const btnMapa = document.createElement("button");
                btnMapa.type = "button";
                btnMapa.className = "btn-mini";
                btnMapa.textContent = `Mapa: ${proj.setorMapa}`;
                btnMapa.addEventListener("click", () => ns.app.irParaSetorNoMapa(proj.mapa || getCamp().viagens.mapaAtivo, proj.setorMapa));
                acoes.appendChild(btnMapa);
            }
            const btnRem = document.createElement("button");
            btnRem.type = "button";
            btnRem.className = "btn-mini btn-perigo";
            btnRem.textContent = "Remover";
            btnRem.disabled = !editavel;
            btnRem.addEventListener("click", () => {
                ref.projetosConcluidos = ref.projetosConcluidos.filter(p => p.id !== proj.id);
                emitirRefugio("projetosConcluidos");
                renderizar();
                ns.app.notificarAlteracaoGlobal("refugio");
            });
            acoes.appendChild(btnRem);
            topo.append(selo, acoes);

            const nome = document.createElement("div");
            const stNome = document.createElement("strong");
            stNome.textContent = proj.nome || "Projeto";
            nome.appendChild(stNome);
            const desc = document.createElement("p");
            desc.className = "texto-suave";
            desc.textContent = proj.descricao || "";

            card.append(topo, nome, desc);

            // Se for Posto Avançado, permite editar setor no mapa
            if (/posto avan[cç]ado/i.test(proj.nome)) {
                const rowSetor = document.createElement("label");
                rowSetor.className = "linha-inline-compacta ocultar-impressao";
                rowSetor.textContent = "Coordenada no Mapa: ";
                const inpS = document.createElement("input");
                inpS.type = "text";
                inpS.className = "inp-curto";
                inpS.placeholder = "Ex: H8";
                inpS.value = proj.setorMapa || "";
                inpS.disabled = !editavel;
                inpS.addEventListener("change", () => {
                    proj.setorMapa = inpS.value.trim().toUpperCase();
                    proj.mapa = getCamp().viagens.mapaAtivo;
                    emitirRefugio("projetosConcluidos");
                    ns.app.notificarAlteracaoGlobal("viagem");
                });
                rowSetor.appendChild(inpS);
                card.appendChild(rowSetor);
            }

            container.appendChild(card);
        });
    }

    function renderizarItensRefugio() {
        const tbody = document.getElementById("ref-tabela-itens");
        const ref = getCamp().refugio;
        const editavel = ns.app.podeEditarEntidade("refugio", "");
        const ehMestre = ns.permissions.ehMestre();
        tbody.innerHTML = "";

        if (ref.itensRefugio.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="texto-vazio">Estoque coletivo vazio. Use <strong>+ Adicionar Item</strong> acima ou clique em <span data-icone="acao-guardar-refugio"><img class="icone-img" src="assets/imagens/icones/acao-guardar-refugio.svg" alt="Guardar no Refúgio"></span> na ficha de um PJ para guardar itens aqui.</td></tr>';
            ns.icones?.aplicarEstaticos(tbody);
            return;
        }

        ref.itensRefugio.forEach(item => {
            const tr = document.createElement("tr");
            const confidencial = item.visibilidade === "mestre";
            if (ehMestre && confidencial) tr.classList.add("item-confidencial");

            const tdNome = document.createElement("td");
            const wrapNome = document.createElement("div");
            wrapNome.className = "ref-item-nome-wrap";
            if (ehMestre && confidencial) {
                const tag = document.createElement("span");
                tag.className = "etiqueta-confidencial ocultar-impressao";
                tag.textContent = "CONFIDENCIAL";
                tdNome.appendChild(tag);
            }
            const detRef = window.TWD?.obterDetalhesItem ? window.TWD.obterDetalhesItem(item.dadosOrigem || item, item.dadosOrigem?.tipo || "") : null;
            if (detRef && ns.catalogoVisual?.criarElementoMidiaItem) {
                const mini = ns.catalogoVisual.criarElementoMidiaItem(detRef, {
                    tamanho: "mini",
                    clickable: true,
                    onClick: () => ns.catalogoVisual.abrirDetalhesItem(item, item.dadosOrigem?.tipo || "")
                });
                mini.classList.add("ocultar-impressao");
                wrapNome.appendChild(mini);
            }
            const inpNome = document.createElement("input");
            inpNome.type = "text";
            inpNome.value = item.nome || "";
            inpNome.disabled = !editavel;
            inpNome.addEventListener("input", () => { item.nome = inpNome.value; emitirRefugio("itensRefugio"); });
            wrapNome.appendChild(inpNome);
            tdNome.appendChild(wrapNome);

            const tdCat = document.createElement("td");
            const selCat = document.createElement("select");
            CATEGORIAS_ITENS.forEach(c => {
                const o = document.createElement("option");
                o.value = c; o.textContent = c; selCat.appendChild(o);
            });
            selCat.value = CATEGORIAS_ITENS.includes(item.categoria) ? item.categoria : "Geral";
            selCat.disabled = !editavel;
            selCat.addEventListener("change", () => { item.categoria = selCat.value; emitirRefugio("itensRefugio"); });
            tdCat.appendChild(selCat);

            const tdQtd = document.createElement("td");
            tdQtd.className = "celula-numero";
            const inpQtd = document.createElement("input");
            inpQtd.type = "number";
            inpQtd.min = "0";
            inpQtd.value = item.quantidade ?? 1;
            inpQtd.disabled = !editavel;
            inpQtd.addEventListener("input", () => { item.quantidade = Math.max(0, parseInt(inpQtd.value, 10) || 0); emitirRefugio("itensRefugio"); });
            tdQtd.appendChild(inpQtd);

            const tdLocal = document.createElement("td");
            const inpLocal = document.createElement("input");
            inpLocal.type = "text";
            inpLocal.value = item.local || "";
            inpLocal.placeholder = "Arsenal, Despensa...";
            inpLocal.disabled = !editavel;
            inpLocal.addEventListener("input", () => { item.local = inpLocal.value; emitirRefugio("itensRefugio"); });
            tdLocal.appendChild(inpLocal);

            const tdObs = document.createElement("td");
            const inpObs = document.createElement("input");
            inpObs.type = "text";
            inpObs.value = item.observacoes || "";
            inpObs.disabled = !editavel;
            inpObs.addEventListener("input", () => { item.observacoes = inpObs.value; emitirRefugio("itensRefugio"); });
            tdObs.appendChild(inpObs);

            const tdAcao = document.createElement("td");
            tdAcao.className = "coluna-acao-dupla ocultar-impressao";
            const btnDetRef = document.createElement("button");
            btnDetRef.type = "button";
            btnDetRef.className = "btn-mini-icone";
            btnDetRef.title = "Expandir detalhes do item";
            const icDetRef = ns.icons?.criar("zoom-in", { tamanho: 14 });
            if (icDetRef) btnDetRef.replaceChildren(icDetRef); else btnDetRef.textContent = "Ver";
            btnDetRef.addEventListener("click", () => {
                if (!String(item.nome || "").trim()) return;
                ns.catalogoVisual?.abrirDetalhesItem(item, item.dadosOrigem?.tipo || "");
            });
            tdAcao.appendChild(btnDetRef);
            if (ehMestre) {
                const btnSig = document.createElement("button");
                btnSig.type = "button";
                btnSig.className = "btn-sigilo" + (confidencial ? " ativo" : "");
                btnSig.replaceChildren(ns.icones.criar(confidencial ? "acao-confidencial" : "acao-publico"));
                btnSig.title = confidencial ? "Confidencial (clique para tornar público)" : "Público (clique para ocultar dos jogadores)";
                btnSig.addEventListener("click", () => {
                    item.visibilidade = confidencial ? "todos" : "mestre";
                    emitirRefugio("itensRefugio");
                    renderizarItensRefugio();
                });
                tdAcao.appendChild(btnSig);
            }
            const btnPj = document.createElement("button");
            btnPj.type = "button";
            btnPj.className = "btn-mini-icone";
            const ehJogSemCol = ns.permissions.ehJogador() && !getCamp().edicaoColetiva;
            btnPj.title = ehJogSemCol ? "Pedir retirada para seu PJ" : "Transferir item para um PJ";
            btnPj.replaceChildren(ns.icones.criar(ehJogSemCol ? "acao-pedir-item" : "acao-transferir-pj"));
            btnPj.disabled = getCamp().personagens.length === 0 || (!editavel && !ehJogSemCol);
            btnPj.addEventListener("click", () => {
                if (ehJogSemCol) {
                    const pjId = ns.permissions.obterSessao().pjVinculadoId;
                    if (!pjId) { alert("Vincule um PJ primeiro."); return; }
                    ns.syncManager.enviarEventoCliente("REFUGE_WITHDRAW_REQUEST", {
                        itemId: item.id,
                        itemNome: item.nome,
                        quantidade: 1,
                        pjId
                    });
                    ns.app.definirStatus(`Solicitação de retirada de "${item.nome}" enviada!`);
                } else {
                    ns.app.abrirModalTransferenciaParaPj(item);
                }
            });

            const btnRem = document.createElement("button");
            btnRem.type = "button";
            btnRem.className = "btn-remover-linha";
            btnRem.textContent = "×";
            btnRem.disabled = !editavel;
            btnRem.addEventListener("click", () => {
                ref.itensRefugio = ref.itensRefugio.filter(x => x.id !== item.id);
                emitirRefugio("itensRefugio");
                renderizarItensRefugio();
            });
            tdAcao.append(btnPj, btnRem);

            tr.append(tdNome, tdCat, tdQtd, tdLocal, tdObs, tdAcao);
            tbody.appendChild(tr);
        });
    }

    function renderizarSobreviventes() {
        const container = document.getElementById("ref-lista-sobreviventes");
        const camp = getCamp();
        const editavel = ns.app.podeEditarEntidade("refugio", "");
        const ehMestre = ns.permissions.ehMestre();
        container.innerHTML = "";

        // Popula seletor rápido para vincular personagens ainda fora da base
        const selVinc = document.getElementById("ref-vincular-pj-select");
        if (selVinc && ehMestre) {
            selVinc.innerHTML = '<option value="">Selecione um personagem fora da base...</option>';
            (camp.personagens || []).forEach(p => {
                const v = p.vinculoRefugio || (p.tipoPersonagem === "pnj" ? "nenhum" : "principal");
                if (v === "principal") return;
                const o = document.createElement("option");
                o.value = `pj:${p.id}`;
                const tag = p.tipoPersonagem === "pnj" ? "[PNJ]" : "[PJ]";
                const oculto = p.visibilidade === "mestre" ? "[Oculto] " : "";
                o.textContent = `${oculto}${tag} ${p.identificacao?.nome || "Sem nome"}`;
                selVinc.appendChild(o);
            });
            (camp.refugio.pnjs || []).forEach(p => {
                if ((p.vinculoRefugio || "principal") === "principal") return;
                const o = document.createElement("option");
                o.value = `rpnj:${p.id}`;
                o.textContent = `[PNJ Base] ${p.nome || "Sem nome"}`;
                selVinc.appendChild(o);
            });
        }

        const pjsDaBase = (camp.personagens || []).filter(pj => (pj.vinculoRefugio || (pj.tipoPersonagem === "pnj" ? "nenhum" : "principal")) === "principal");
        const pnjsDaBase = (camp.refugio.pnjs || []).filter(p => (p.vinculoRefugio || "principal") === "principal");

        // 1. PJs/PNJs (fichas completas) vinculados ao Refúgio principal
        pjsDaBase.forEach(pj => {
            const card = document.createElement("div");
            card.className = "sobrevivente-card pj-vinculado" + (ehMestre && pj.visibilidade === "mestre" ? " item-confidencial" : "");
            const exp = camp.viagens.expedicaoAtual.includes(pj.id) || Boolean(pj.statusExpedicao);
            const vida = pj.vida.atual ?? 3;

            const img = document.createElement("img");
            img.className = "foto-mini-polaroid";
            img.src = pj.fotoWebP || ns.imagens.PLACEHOLDER_FOTO;
            img.alt = pj.identificacao.nome || "PJ";

            const info = document.createElement("div");
            info.className = "sobrevivente-mini-info";

            const cab = document.createElement("div");
            cab.className = "sobrevivente-badges";
            const ehPnjFicha = pj.tipoPersonagem === "pnj";
            const loc = ns.regras.obterLocalizacaoSobrevivente(camp, pj.id);
            const spanTipo = document.createElement("span");
            spanTipo.className = ehPnjFicha ? "badge-pnj" : "badge-pj";
            spanTipo.textContent = ehPnjFicha ? "PNJ" : "PJ";
            const spanVida = document.createElement("span");
            spanVida.className = `badge-vida badge-vida-${vida}`;
            spanVida.textContent = ESTADOS_VIDA[vida];
            const btnLoc = document.createElement("button");
            btnLoc.type = "button";
            btnLoc.className = `badge-localizacao loc-${loc.tipo}`;
            btnLoc.textContent = loc.rotulo;
            btnLoc.addEventListener("click", () => {
                if (loc.tipo === "expedicao" && loc.setor) ns.app.irParaSetorNoMapa(camp.viagens.mapaAtivo, loc.setor);
                else ns.app.irParaVista(loc.vista);
            });
            cab.append(spanTipo, spanVida, btnLoc);

            const tit = document.createElement("strong");
            tit.textContent = pj.identificacao.nome || "PJ sem nome";
            const meta = document.createElement("div");
            meta.className = "texto-suave";
            meta.textContent = `${NOMES_ARQUETIPOS[pj.identificacao.arquetipo] || "Sem arquétipo"} • Estresse: ${pj.recursos.estresse || 0}` +
                (pj.vida.lesoes ? ` • Lesão: ${pj.vida.lesoes.replace(/\n+/g, "; ")}` : "");

            const tal = document.createElement("div");
            tal.className = "texto-suave";
            if (pj.talentos.selecionados?.length) tal.textContent = `Talentos: ${pj.talentos.selecionados.join(", ")}`;

            const acoesPj = document.createElement("div");
            acoesPj.className = "projeto-acoes ocultar-impressao";
            const btnAbrir = document.createElement("button");
            btnAbrir.type = "button";
            btnAbrir.className = "btn-mini";
            btnAbrir.textContent = "Abrir Ficha";
            btnAbrir.addEventListener("click", () => {
                ns.personagens.selecionarPj(pj.id);
                ns.app.irParaVista("personagens");
            });
            acoesPj.appendChild(btnAbrir);
            if (ehMestre) {
                const btnDesv = document.createElement("button");
                btnDesv.type = "button";
                btnDesv.className = "btn-mini btn-secundario";
                btnDesv.textContent = "Desvincular";
                btnDesv.title = "Remover do Refúgio do Grupo (passa a ficar Independente)";
                btnDesv.addEventListener("click", () => {
                    pj.vinculoRefugio = "nenhum";
                    (camp.refugio.projetosAtuais || []).forEach(pr => {
                        if (Array.isArray(pr.trabalhadoresIds)) pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pj.id);
                    });
                    emitirRefugio("projetosAtuais");
                    ns.app.emitirPatch("personagem", pj.id, "vinculoRefugio", "nenhum");
                    ns.app.agendarSalvamento();
                    ns.app.renderizarTudo();
                    ns.app.definirStatus(`${pj.identificacao.nome || "Personagem"} desvinculado do Refúgio.`);
                });
                acoesPj.appendChild(btnDesv);
            }

            info.append(cab, tit, meta, tal, acoesPj);
            card.append(img, info);
            container.appendChild(card);
        });

        // 2. PNJs editáveis vinculados ao Refúgio principal
        pnjsDaBase.forEach(pnj => {
            const card = document.createElement("div");
            const pnjConfidencial = pnj.visibilidade === "mestre";
            card.className = "sobrevivente-card" + (ehMestre && pnjConfidencial ? " item-confidencial" : "");

            const colFoto = document.createElement("div");
            colFoto.className = "sobrevivente-foto-col";
            const img = document.createElement("img");
            img.className = "foto-mini-polaroid";
            img.src = pnj.foto || ns.imagens.PLACEHOLDER_FOTO;
            img.alt = pnj.nome || "PNJ";

            const inpF = document.createElement("input");
            inpF.type = "file";
            inpF.accept = "image/jpeg,image/png,image/webp";
            inpF.hidden = true;
            inpF.addEventListener("change", async () => {
                const arq = inpF.files?.[0];
                if (!arq) return;
                try {
                    const { dataUrl } = await ns.imagens.comprimirFotoWebP(arq, 300, 0.75);
                    let srcFinal = dataUrl;
                    if (ns.imagens.enviarMidiaParaServidor) {
                        const redim = await ns.imagens.redimensionarCenarioParaUpload(arq, 480, 0.78);
                        if (redim.blob) {
                            const up = await ns.imagens.enviarMidiaParaServidor("pnjs", redim.blob, `pnj-${pnj.id}${redim.extensao}`);
                            if (up.ok) srcFinal = up.url;
                        }
                    }
                    pnj.foto = srcFinal;
                    img.src = srcFinal;
                    emitirRefugio("pnjs");
                } catch (err) { alert(err.message); }
                inpF.value = "";
            });

            const btnFoto = document.createElement("button");
            btnFoto.type = "button";
            btnFoto.className = "btn-mini ocultar-impressao";
            btnFoto.textContent = "Foto";
            btnFoto.disabled = !editavel;
            btnFoto.addEventListener("click", () => inpF.click());
            colFoto.append(img, inpF, btnFoto);

            const info = document.createElement("div");
            info.className = "sobrevivente-pnj-grid";

            const badge = document.createElement("div");
            badge.className = "sobrevivente-badges";
            const locPnj = ns.regras.obterLocalizacaoSobrevivente(camp, pnj.id);
            badge.innerHTML = `<span class="badge-pnj">PNJ</span> <span class="badge-vida badge-vida-${pnj.vidaAtual ?? 3}">${ESTADOS_VIDA[pnj.vidaAtual ?? 3]}</span>` +
                (ehMestre && pnjConfidencial ? ' <span class="etiqueta-confidencial ocultar-impressao">CONFIDENCIAL</span>' : "");
            const btnLocPnj = document.createElement("button");
            btnLocPnj.type = "button";
            btnLocPnj.className = `badge-localizacao loc-${locPnj.tipo}`;
            btnLocPnj.textContent = locPnj.rotulo;
            btnLocPnj.addEventListener("click", () => {
                if (locPnj.tipo === "expedicao" && locPnj.setor) ns.app.irParaSetorNoMapa(camp.viagens.mapaAtivo, locPnj.setor);
                else ns.app.irParaVista(locPnj.vista);
            });
            badge.appendChild(btnLocPnj);

            const acoesTopo = document.createElement("div");
            acoesTopo.className = "projeto-acoes ocultar-impressao";
            if (ehMestre) {
                const btnExpandir = document.createElement("button");
                btnExpandir.type = "button";
                btnExpandir.className = "btn-mini btn-secundario";
                btnExpandir.textContent = "Expandir Ficha";
                btnExpandir.addEventListener("click", () => {
                    const novo = ns.db.criarPersonagemVazio(pnj.nome || "PNJ");
                    novo.id = pnj.id;
                    novo.tipoPersonagem = "pnj";
                    novo.modoSimplificadoPnj = false;
                    novo.vinculoRefugio = pnj.vinculoRefugio || "principal";
                    novo.selecaoBloqueada = true;
                    novo.visibilidade = pnj.visibilidade === "mestre" ? "mestre" : "todos";
                    novo.segredoPnj = [pnj.problemasSecretos, pnj.motivacaoOculta, pnj.historicoReal].filter(Boolean).join(" | ");
                    novo.segredoPnjVisibilidade = pnj.segredosVisibilidade || "mestre";
                    novo.fotoWebP = pnj.foto || "";
                    novo.vida.atual = pnj.vidaAtual ?? 3;
                    novo.identificacao.descricao = [pnj.ocupacao, pnj.idade ? `${pnj.idade} anos` : "", pnj.descricao].filter(Boolean).join(" — ");
                    camp.personagens.push(novo);
                    camp.refugio.pnjs = camp.refugio.pnjs.filter(x => x.id !== pnj.id);
                    emitirRefugio("pnjs");
                    ns.app.emitirPatch("personagem", novo.id, "__ADD__", novo);
                    ns.personagens.selecionarPj(novo.id);
                    ns.app.renderizarTudo();
                    ns.app.irParaVista("personagens");
                    ns.app.definirStatus(`${novo.identificacao.nome} expandido para Ficha Completa!`);
                });
                acoesTopo.appendChild(btnExpandir);
                const btnSigPnj = document.createElement("button");
                btnSigPnj.type = "button";
                btnSigPnj.className = "btn-sigilo" + (pnjConfidencial ? " ativo" : "");
                btnSigPnj.textContent = pnjConfidencial ? "Confidencial" : "Público";
                btnSigPnj.addEventListener("click", () => {
                    pnj.visibilidade = pnjConfidencial ? "todos" : "mestre";
                    emitirRefugio("pnjs");
                    renderizarSobreviventes();
                });
                acoesTopo.appendChild(btnSigPnj);
                const btnDesvPnj = document.createElement("button");
                btnDesvPnj.type = "button";
                btnDesvPnj.className = "btn-mini btn-secundario";
                btnDesvPnj.textContent = "Desvincular";
                btnDesvPnj.title = "Remover PNJ do Refúgio principal (continua salvo na lista de facções)";
                btnDesvPnj.addEventListener("click", () => {
                    pnj.vinculoRefugio = "nenhum";
                    (camp.refugio.projetosAtuais || []).forEach(pr => {
                        if (Array.isArray(pr.trabalhadoresIds)) pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pnj.id);
                    });
                    emitirRefugio("projetosAtuais");
                    emitirRefugio("pnjs");
                    renderizar();
                    ns.app.notificarAlteracaoGlobal("refugio");
                });
                acoesTopo.appendChild(btnDesvPnj);
            }

            const btnRem = document.createElement("button");
            btnRem.type = "button";
            btnRem.className = "btn-mini btn-perigo";
            btnRem.textContent = "Remover";
            btnRem.disabled = !editavel;
            btnRem.addEventListener("click", () => {
                camp.refugio.pnjs = camp.refugio.pnjs.filter(x => x.id !== pnj.id);
                const estavaExp = camp.viagens.expedicaoAtual.includes(pnj.id);
                if (estavaExp) {
                    camp.viagens.expedicaoAtual = camp.viagens.expedicaoAtual.filter(id => id !== pnj.id);
                    ns.app.emitirPatch("viagens", "", "expedicaoAtual", camp.viagens.expedicaoAtual);
                }
                let mudouProj = false;
                (camp.refugio.projetosAtuais || []).forEach(pr => {
                    if (Array.isArray(pr.trabalhadoresIds) && pr.trabalhadoresIds.includes(pnj.id)) {
                        pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pnj.id);
                        mudouProj = true;
                    }
                });
                if (mudouProj) emitirRefugio("projetosAtuais");
                emitirRefugio("pnjs");
                renderizar();
                ns.app.notificarAlteracaoGlobal("refugio");
            });
            acoesTopo.appendChild(btnRem);

            const topo = document.createElement("div");
            topo.className = "projeto-cabecalho";
            topo.append(badge, acoesTopo);

            const row = document.createElement("div");
            row.className = "pnj-inputs";
            const mkInput = (ph, val, cls, fn, type = "text") => {
                const i = document.createElement("input");
                i.type = type; i.placeholder = ph; i.value = val ?? ""; i.className = cls; i.disabled = !editavel;
                i.addEventListener("input", () => fn(i.value));
                return i;
            };
            const inpNome = mkInput("Nome do PNJ", pnj.nome, "", v => { pnj.nome = v; emitirRefugio("pnjs"); });
            const inpIdade = mkInput("Idade", pnj.idade, "", v => { pnj.idade = v; emitirRefugio("pnjs"); }, "number");
            const inpOcup = mkInput("Ocupação", pnj.ocupacao, "", v => { pnj.ocupacao = v; emitirRefugio("pnjs"); });
            const selVida = document.createElement("select");
            [3, 2, 1, 0].forEach(n => {
                const o = document.createElement("option"); o.value = n; o.textContent = `${n} — ${ESTADOS_VIDA[n]}`; selVida.appendChild(o);
            });
            selVida.value = String(pnj.vidaAtual ?? 3);
            selVida.disabled = !editavel;
            selVida.addEventListener("change", () => {
                pnj.vidaAtual = parseInt(selVida.value, 10) || 0;
                emitirRefugio("pnjs");
                renderizarSobreviventes();
            });
            row.append(inpNome, inpIdade, inpOcup, selVida);

            const inpDesc = document.createElement("textarea");
            inpDesc.rows = 2;
            inpDesc.placeholder = "Função na base / observações públicas...";
            inpDesc.value = pnj.descricao || "";
            inpDesc.disabled = !editavel;
            inpDesc.addEventListener("input", () => { pnj.descricao = inpDesc.value; emitirRefugio("pnjs"); });

            info.append(topo, row, inpDesc);

            // Controles de Encontro (Em Cena, Postura/Confiança, Situação e Spotlight) — Só Mestre
            if (ehMestre) {
                const barraPnjM = document.createElement("div");
                barraPnjM.className = "barra-controles-pnj-mestre ocultar-impressao";

                const btnEmCena = document.createElement("button");
                btnEmCena.type = "button";
                btnEmCena.className = "btn-mini" + (pnj.emCena ? " btn-refugio" : " btn-secundario");
                btnEmCena.textContent = pnj.emCena ? "Em Cena (Ativo)" : "Colocar em Cena";
                btnEmCena.addEventListener("click", () => {
                    pnj.emCena = !pnj.emCena;
                    emitirRefugio("pnjs");
                    renderizarSobreviventes();
                    ns.mesa?.renderizar();
                });

                const selPos = document.createElement("select");
                selPos.title = "Confiança e Postura";
                (ns.mesa?.POSTURAS || [{ id: "neutro", rotulo: "Neutro" }]).forEach(pt => {
                    const o = document.createElement("option");
                    o.value = pt.id; o.textContent = `Postura: ${pt.rotulo}`; selPos.appendChild(o);
                });
                selPos.value = pnj.postura || "neutro";
                selPos.addEventListener("change", () => {
                    pnj.postura = selPos.value;
                    emitirRefugio("pnjs");
                    ns.mesa?.renderizar();
                });

                const btnPosVis = document.createElement("button");
                btnPosVis.type = "button";
                const posPub = pnj.posturaVisibilidade === "todos";
                btnPosVis.className = "btn-sigilo" + (!posPub ? " ativo" : "");
                btnPosVis.textContent = posPub ? "Postura Visível" : "Postura Oculta";
                btnPosVis.addEventListener("click", () => {
                    pnj.posturaVisibilidade = posPub ? "mestre" : "todos";
                    emitirRefugio("pnjs");
                    renderizarSobreviventes();
                    ns.mesa?.renderizar();
                });

                const selSit = document.createElement("select");
                selSit.title = "Status / Situação (alerta PNJs Âncora)";
                (ns.mesa?.SITUACOES_PNJ || [{ id: "normal", rotulo: "Normal" }]).forEach(st => {
                    const o = document.createElement("option");
                    o.value = st.id; o.textContent = `Status: ${st.rotulo}`; selSit.appendChild(o);
                });
                selSit.value = pnj.statusSituacao || "normal";
                selSit.addEventListener("change", () => {
                    pnj.statusSituacao = selSit.value;
                    emitirRefugio("pnjs");
                    ns.mesa?.renderizar();
                });

                const btnProjPnj = document.createElement("button");
                btnProjPnj.type = "button";
                btnProjPnj.className = "btn-mini btn-posicao";
                btnProjPnj.textContent = "Projetar";
                btnProjPnj.addEventListener("click", () => ns.cenarios?.projetarPnj(pnj));

                barraPnjM.append(btnEmCena, selPos, btnPosVis, selSit, btnProjPnj);
                info.appendChild(barraPnjM);
            }

            // Segredos do PNJ: visível ao Mestre (editável com toggle) ou ao Jogador SOMENTE se segredosVisibilidade === "todos"
            const segVis = pnj.segredosVisibilidade === "todos" ? "todos" : "mestre";
            const temSegredoTexto = Boolean((pnj.problemasSecretos || "").trim() || (pnj.motivacaoOculta || "").trim() || (pnj.historicoReal || "").trim());
            if (ehMestre || (segVis === "todos" && temSegredoTexto)) {
                const boxSeg = document.createElement("div");
                boxSeg.className = "bloco-segredos-pnj" + (ehMestre && segVis === "mestre" ? " item-confidencial" : "");

                const cabSeg = document.createElement("div");
                cabSeg.className = "cabecalho-segredos";
                const titSeg = document.createElement("span");
                titSeg.className = "label-titulo";
                titSeg.textContent = ehMestre ? "SEGREDOS DO PNJ (Problemas / Motivação Oculta / Histórico Real)" : "HISTÓRICO REVELADO";
                cabSeg.appendChild(titSeg);

                if (ehMestre) {
                    const grp = document.createElement("div");
                    grp.className = "projeto-acoes ocultar-impressao";
                    if (segVis === "mestre") {
                        const et = document.createElement("span");
                        et.className = "etiqueta-confidencial";
                        et.textContent = "CONFIDENCIAL";
                        grp.appendChild(et);
                    }
                    const btnSigSeg = document.createElement("button");
                    btnSigSeg.type = "button";
                    btnSigSeg.className = "btn-sigilo" + (segVis === "mestre" ? " ativo" : "");
                    btnSigSeg.textContent = segVis === "mestre" ? "Oculto dos Jogadores" : "Revelado";
                    btnSigSeg.addEventListener("click", () => {
                        pnj.segredosVisibilidade = segVis === "mestre" ? "todos" : "mestre";
                        emitirRefugio("pnjs");
                        renderizarSobreviventes();
                    });
                    grp.appendChild(btnSigSeg);
                    cabSeg.appendChild(grp);
                }

                const gridSeg = document.createElement("div");
                gridSeg.className = "grid-segredos-pnj";
                const mkArea = (rot, val, fn) => {
                    const l = document.createElement("label");
                    l.textContent = rot;
                    const t = document.createElement("textarea");
                    t.rows = 2;
                    t.value = val || "";
                    t.disabled = !ehMestre;
                    t.addEventListener("input", () => fn(t.value));
                    l.appendChild(t);
                    return l;
                };
                if (ehMestre || (pnj.problemasSecretos || "").trim()) {
                    gridSeg.appendChild(mkArea("Problemas secretos", pnj.problemasSecretos, v => { pnj.problemasSecretos = v; emitirRefugio("pnjs"); }));
                }
                if (ehMestre || (pnj.motivacaoOculta || "").trim()) {
                    gridSeg.appendChild(mkArea("Motivação oculta", pnj.motivacaoOculta, v => { pnj.motivacaoOculta = v; emitirRefugio("pnjs"); }));
                }
                if (ehMestre || (pnj.historicoReal || "").trim()) {
                    gridSeg.appendChild(mkArea("Histórico real", pnj.historicoReal, v => { pnj.historicoReal = v; emitirRefugio("pnjs"); }));
                }

                boxSeg.append(cabSeg, gridSeg);
                info.appendChild(boxSeg);
            }

            card.append(colFoto, info);
            container.appendChild(card);
        });

        if (pjsDaBase.length === 0 && pnjsDaBase.length === 0) {
            container.innerHTML = '<div class="vazio-aviso">Nenhum sobrevivente vinculado a este Refúgio. Use <strong>+ Vincular ao Refúgio</strong> acima ou adicione um PNJ.</div>';
        }
    }

    function emitirRefugiosExternos(camp) {
        ns.app.emitirPatch("refugiosExternos", "", "*", camp.refugiosExternos);
        ns.app.agendarSalvamento();
    }

    function renderizarRefugiosExternos() {
        const camp = getCamp();
        const badge = document.getElementById("badge-refugios-externos");
        const box = document.getElementById("lista-refugios-externos");
        if (!camp) return;
        const lista = Array.isArray(camp.refugiosExternos) ? camp.refugiosExternos : [];
        if (badge) badge.textContent = String(lista.length);
        if (!box) return;
        if (!ns.permissions.ehMestre()) {
            box.innerHTML = "";
            return;
        }

        const filtrados = filtroExternos === "todos" ? lista : lista.filter(r => r.alinhamento === filtroExternos);
        box.innerHTML = "";
        if (filtrados.length === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>Nenhum refúgio externo cadastrado para este filtro.</p><small class="texto-suave">Use <strong>+ Novo Refúgio Externo</strong> para registrar bases Aliadas, Neutras ou Inimigas (invisíveis aos jogadores).</small></div>';
            return;
        }

        const metaAlin = {
            aliado: { rotulo: "ALIADO", cls: "alin-aliado" },
            neutro: { rotulo: "NEUTRO", cls: "alin-neutro" },
            inimigo: { rotulo: "INIMIGO", cls: "alin-inimigo" }
        };

        filtrados.forEach(r => {
            const card = document.createElement("div");
            const ma = metaAlin[r.alinhamento] || metaAlin.neutro;
            card.className = `card-refugio-externo ${ma.cls}`;

            // Cabeçalho
            const cab = document.createElement("div");
            cab.className = "projeto-cabecalho";
            const selo = document.createElement("span");
            selo.className = `badge-alinhamento ${ma.cls}`;
            selo.textContent = ma.rotulo;

            const acoes = document.createElement("div");
            acoes.className = "projeto-acoes";
            const btnMapa = document.createElement("button");
            btnMapa.type = "button"; btnMapa.className = "btn-mini"; btnMapa.textContent = `Mapa (${r.coordenadaMapa?.setor || "—"})`;
            btnMapa.addEventListener("click", () => ns.app.irParaSetorNoMapa(r.coordenadaMapa?.mapa || "virginia", r.coordenadaMapa?.setor || "H8"));
            const btnDel = document.createElement("button");
            btnDel.type = "button"; btnDel.className = "btn-mini btn-perigo"; btnDel.textContent = "Excluir";
            btnDel.addEventListener("click", () => {
                if (!confirm(`Excluir refúgio externo "${r.nome || "Sem nome"}"? Os personagens vinculados voltarão para Independente.`)) return;
                const key = `ext:${r.id}`;
                (camp.personagens || []).forEach(p => {
                    if (p.vinculoRefugio === key) {
                        p.vinculoRefugio = "nenhum";
                        ns.app.emitirPatch("personagem", p.id, "vinculoRefugio", "nenhum");
                    }
                });
                (camp.refugio.pnjs || []).forEach(p => {
                    if (p.vinculoRefugio === key) p.vinculoRefugio = "nenhum";
                });
                emitirRefugio("pnjs");
                camp.refugiosExternos = camp.refugiosExternos.filter(x => x.id !== r.id);
                emitirRefugiosExternos(camp);
                ns.app.renderizarTudo();
            });
            acoes.append(btnMapa, btnDel);
            cab.append(selo, acoes);

            // Campos principais
            const grid = document.createElement("div");
            grid.className = "grid-visao-geral";

            const mkLbl = (txt, el) => { const l = document.createElement("label"); l.textContent = txt; l.appendChild(el); return l; };
            const inpNome = document.createElement("input");
            inpNome.type = "text"; inpNome.placeholder = "Ex: O Santuário, Hilltop..."; inpNome.value = r.nome || "";
            inpNome.addEventListener("input", () => { r.nome = inpNome.value; emitirRefugiosExternos(camp); });

            const selAlin = document.createElement("select");
            [["aliado", "Aliado"], ["neutro", "Neutro"], ["inimigo", "Inimigo"]].forEach(([v, t]) => {
                const o = document.createElement("option"); o.value = v; o.textContent = t; selAlin.appendChild(o);
            });
            selAlin.value = r.alinhamento;
            selAlin.addEventListener("change", () => { r.alinhamento = selAlin.value; emitirRefugiosExternos(camp); renderizarRefugiosExternos(); ns.app.notificarAlteracaoGlobal("refugio"); });

            const selTipo = document.createElement("select");
            tiposRefugio.forEach(t => { const o = document.createElement("option"); o.value = t.id; o.textContent = t.nome; selTipo.appendChild(o); });
            selTipo.value = tiposRefugio.some(t => t.id === r.tipoLocal) ? r.tipoLocal : "personalizado";
            selTipo.addEventListener("change", () => { r.tipoLocal = selTipo.value; emitirRefugiosExternos(camp); });

            const inpLider = document.createElement("input");
            inpLider.type = "text"; inpLider.placeholder = "Nome do líder"; inpLider.value = r.lider || "";
            inpLider.addEventListener("input", () => { r.lider = inpLider.value; emitirRefugiosExternos(camp); });

            grid.append(
                mkLbl("NOME DA BASE / FACÇÃO", inpNome),
                mkLbl("ALINHAMENTO", selAlin),
                mkLbl("TIPO", selTipo),
                mkLbl("LÍDER", inpLider)
            );

            // Localização, população e níveis
            const grid2 = document.createElement("div");
            grid2.className = "grid-visao-geral";
            grid2.style.marginTop = "8px";

            const wrapLoc = document.createElement("div");
            const titLoc = document.createElement("span"); titLoc.className = "label-titulo"; titLoc.textContent = "LOCALIZAÇÃO NO MAPA";
            const rowLoc = document.createElement("div"); rowLoc.className = "linha-inline";
            const selMapa = document.createElement("select");
            [["virginia", "Virginia"], ["georgia", "Georgia"]].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; selMapa.appendChild(o); });
            selMapa.value = r.coordenadaMapa?.mapa || "virginia";
            const selSetor = document.createElement("select");
            popularSelectSetorMapa(selSetor, r.coordenadaMapa?.setor || "H8");
            const aoMudarLoc = () => {
                r.coordenadaMapa = { mapa: selMapa.value, setor: selSetor.value };
                btnMapa.textContent = `Mapa (${selSetor.value})`;
                emitirRefugiosExternos(camp);
                ns.app.notificarAlteracaoGlobal("viagem");
            };
            selMapa.addEventListener("change", aoMudarLoc);
            selSetor.addEventListener("change", aoMudarLoc);
            rowLoc.append(selMapa, selSetor);
            wrapLoc.append(titLoc, rowLoc);

            const vinculadosPj = (camp.personagens || []).filter(p => p.vinculoRefugio === `ext:${r.id}`);
            const vinculadosRpnj = (camp.refugio.pnjs || []).filter(p => p.vinculoRefugio === `ext:${r.id}`);
            const qtdMembros = vinculadosPj.length + vinculadosRpnj.length;

            const inpPop = document.createElement("input");
            inpPop.type = "number"; inpPop.min = "0"; inpPop.value = String(r.populacaoBase ?? 0);
            inpPop.addEventListener("input", () => { r.populacaoBase = Math.max(0, parseInt(inpPop.value, 10) || 0); emitirRefugiosExternos(camp); });

            const inpCap = document.createElement("input");
            inpCap.type = "number"; inpCap.min = "0"; inpCap.max = "6"; inpCap.value = String(r.nivelCapacidade ?? 2);
            inpCap.addEventListener("input", () => { r.nivelCapacidade = Math.max(0, Math.min(6, parseInt(inpCap.value, 10) || 0)); emitirRefugiosExternos(camp); });

            const inpDef = document.createElement("input");
            inpDef.type = "number"; inpDef.min = "0"; inpDef.max = "6"; inpDef.value = String(r.nivelDefesa ?? 2);
            inpDef.addEventListener("input", () => { r.nivelDefesa = Math.max(0, Math.min(6, parseInt(inpDef.value, 10) || 0)); emitirRefugiosExternos(camp); });

            grid2.append(
                wrapLoc,
                mkLbl(`POP. BASE (+${qtdMembros} vinc.)`, inpPop),
                mkLbl("CAPACIDADE (0–6)", inpCap),
                mkLbl("DEFESA (0–6)", inpDef)
            );

            // Recursos compactos
            const recGrid = document.createElement("div");
            recGrid.className = "recursos-ext-grid";
            if (!r.recursos) r.recursos = { racoes: 0, agua: 0, combustivel: 0, municao: 0, materiais: 0 };
            [["racoes", "Rações"], ["agua", "Água"], ["combustivel", "Comb."], ["municao", "Mun."], ["materiais", "Mat."]].forEach(([k, rot]) => {
                const inp = document.createElement("input");
                inp.type = "number"; inp.min = "0"; inp.value = String(r.recursos[k] ?? 0);
                inp.addEventListener("input", () => { r.recursos[k] = Math.max(0, parseInt(inp.value, 10) || 0); emitirRefugiosExternos(camp); });
                recGrid.appendChild(mkLbl(rot, inp));
            });

            // Notas confidenciais
            const txtNotas = document.createElement("textarea");
            txtNotas.rows = 2; txtNotas.placeholder = "Relações diplomáticas, patrulhas, acordos, fraquezas secretas..."; txtNotas.value = r.notas || "";
            txtNotas.addEventListener("input", () => { r.notas = txtNotas.value; emitirRefugiosExternos(camp); });

            // Membros vinculados
            const boxMembros = document.createElement("div");
            boxMembros.className = "box-trabalhadores";
            const titM = document.createElement("div"); titM.className = "label-titulo"; titM.textContent = `MEMBROS VINCULADOS (${qtdMembros})`;
            const chips = document.createElement("div"); chips.className = "grade-trabalhadores";
            if (qtdMembros === 0) {
                const sm = document.createElement("small"); sm.className = "texto-suave"; sm.textContent = "Nenhum personagem vinculado ainda.";
                chips.appendChild(sm);
            } else {
                vinculadosPj.forEach(p => {
                    const ch = document.createElement("span"); ch.className = "chip-trabalhador";
                    const bAbrir = document.createElement("button"); bAbrir.type = "button"; bAbrir.className = "btn-link-chip";
                    bAbrir.textContent = `${p.visibilidade === "mestre" ? "[Oculto] " : ""}[${p.tipoPersonagem === "pnj" ? "PNJ" : "PJ"}] ${p.identificacao?.nome || "Sem nome"}`;
                    bAbrir.addEventListener("click", () => { ns.personagens.selecionarPj(p.id); ns.app.irParaVista("personagens"); });
                    const bX = document.createElement("button"); bX.type = "button"; bX.className = "btn-remover-linha"; bX.textContent = "×";
                    bX.title = "Desvincular deste refúgio";
                    bX.addEventListener("click", () => {
                        p.vinculoRefugio = "nenhum";
                        ns.app.emitirPatch("personagem", p.id, "vinculoRefugio", "nenhum");
                        ns.app.agendarSalvamento();
                        ns.app.renderizarTudo();
                    });
                    ch.append(bAbrir, bX);
                    chips.appendChild(ch);
                });
                vinculadosRpnj.forEach(p => {
                    const ch = document.createElement("span"); ch.className = "chip-trabalhador";
                    ch.textContent = `[PNJ] ${p.nome || "Sem nome"} `;
                    const bX = document.createElement("button"); bX.type = "button"; bX.className = "btn-remover-linha"; bX.textContent = "×";
                    bX.addEventListener("click", () => {
                        p.vinculoRefugio = "nenhum";
                        emitirRefugio("pnjs");
                        renderizarRefugiosExternos();
                    });
                    ch.appendChild(bX);
                    chips.appendChild(ch);
                });
            }

            const rowAdd = document.createElement("div"); rowAdd.className = "linha-inline"; rowAdd.style.marginTop = "8px";
            const selAdd = document.createElement("select");
            selAdd.innerHTML = '<option value="">Vincular personagem a este refúgio...</option>';
            (camp.personagens || []).filter(p => p.vinculoRefugio !== `ext:${r.id}`).forEach(p => {
                const o = document.createElement("option");
                o.value = `pj:${p.id}`;
                o.textContent = `${p.visibilidade === "mestre" ? "[Oculto] " : ""}[${p.tipoPersonagem === "pnj" ? "PNJ" : "PJ"}] ${p.identificacao?.nome || "Sem nome"}`;
                selAdd.appendChild(o);
            });
            (camp.refugio.pnjs || []).filter(p => p.vinculoRefugio !== `ext:${r.id}`).forEach(p => {
                const o = document.createElement("option"); o.value = `rpnj:${p.id}`; o.textContent = `[PNJ Base] ${p.nome || "Sem nome"}`;
                selAdd.appendChild(o);
            });
            const btnAddM = document.createElement("button"); btnAddM.type = "button"; btnAddM.className = "btn-mini"; btnAddM.textContent = "+ Vincular";
            btnAddM.addEventListener("click", () => {
                const val = selAdd.value;
                if (!val) return;
                if (val.startsWith("pj:")) {
                    const pid = val.slice(3);
                    const pj = camp.personagens.find(x => x.id === pid);
                    if (pj) {
                        pj.vinculoRefugio = `ext:${r.id}`;
                        (camp.refugio.projetosAtuais || []).forEach(pr => {
                            if (Array.isArray(pr.trabalhadoresIds)) pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pj.id);
                        });
                        emitirRefugio("projetosAtuais");
                        ns.app.emitirPatch("personagem", pj.id, "vinculoRefugio", pj.vinculoRefugio);
                    }
                } else if (val.startsWith("rpnj:")) {
                    const rid = val.slice(5);
                    const rp = camp.refugio.pnjs.find(x => x.id === rid);
                    if (rp) {
                        rp.vinculoRefugio = `ext:${r.id}`;
                        (camp.refugio.projetosAtuais || []).forEach(pr => {
                            if (Array.isArray(pr.trabalhadoresIds)) pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== rp.id);
                        });
                        emitirRefugio("projetosAtuais");
                        emitirRefugio("pnjs");
                    }
                }
                ns.app.agendarSalvamento();
                ns.app.renderizarTudo();
            });
            rowAdd.append(selAdd, btnAddM);
            boxMembros.append(titM, chips, rowAdd);

            card.append(cab, grid, grid2, recGrid, mkLbl("NOTAS CONFIDENCIAIS", txtNotas), boxMembros);
            box.appendChild(card);
        });
    }

    function emitirRefugio(caminho) {
        const ref = getCamp().refugio;
        let val = ref;
        if (caminho && caminho !== "*") val = ref[caminho];
        ns.app.emitirPatch("refugio", "", caminho || "*", val);
        ns.app.agendarSalvamento();
    }

    function atualizarMetricasRefugio() {
        const camp = getCamp();
        if (!camp) return;
        const ref = camp.refugio;
        const todos = obterTodosSobreviventes();
        const total = todos.length;
        const naBase = todos.filter(s => !s.emExpedicao).length;
        const emExp = total - naBase;

        const elPop = document.getElementById("ref-pessoas-atual");
        if (elPop) elPop.value = total;
        const elDetPop = document.getElementById("ref-detalhe-populacao");
        if (elDetPop) elDetPop.textContent = `${naBase} na base • ${emExp} em expedição`;
        const elAlCap = document.getElementById("ref-alerta-capacidade");
        if (elAlCap) elAlCap.hidden = !(ref.capacidadeMaxima > 0 && total > ref.capacidadeMaxima);

        const ativos = ref.projetosAtuais.length;
        const concluidos = ref.projetosConcluidos.length;
        const ocupados = ref.modoLimiteProjetos === "simultaneo" ? ativos : (ativos + concluidos);
        const lim = ref.limiteProjetos || 0;
        const excedido = lim > 0 && ocupados > lim;
        const perc = lim > 0 ? Math.min(100, Math.round((ocupados / lim) * 100)) : 0;

        const elTxtOc = document.getElementById("ref-texto-ocupacao");
        if (elTxtOc) elTxtOc.textContent = `Projetos Ocupados: ${ocupados} / ${lim} (${ativos} atuais + ${concluidos} concluídos)`;
        const barra = document.getElementById("ref-barra-ocupacao");
        if (barra) {
            barra.style.width = `${perc}%`;
            barra.className = "barra-progresso-preenchimento" + (excedido ? " excedido" : (lim > 0 && ocupados === lim ? " cheio" : ""));
        }
        const elAlLim = document.getElementById("ref-alerta-limite");
        if (elAlLim) elAlLim.hidden = !excedido;
    }

    function renderizar() {
        const camp = getCamp();
        if (!camp) return;
        const ref = camp.refugio;
        const editavel = ns.app.podeEditarEntidade("refugio", "");

        document.getElementById("ref-nome").value = ref.nome || "";
        document.getElementById("ref-tipo-local").value = ref.tipoLocal || "personalizado";
        document.getElementById("ref-limite-projetos").value = ref.limiteProjetos ?? 5;
        document.getElementById("ref-modo-limite").value = ref.modoLimiteProjetos || "total";
        document.getElementById("ref-capacidade-max").value = ref.capacidadeMaxima ?? 15;
        document.getElementById("ref-nivel-capacidade").value = ref.nivelCapacidade ?? 2;
        document.getElementById("ref-nivel-defesa").value = ref.nivelDefesa ?? 1;
        document.getElementById("ref-problemas").value = ref.problemas || "";
        document.getElementById("ref-notas").value = ref.notas || "";
        document.getElementById("ref-mapa-id").value = ref.coordenadaMapa?.mapa || "virginia";
        document.getElementById("ref-mapa-setor").value = ref.coordenadaMapa?.setor || "F6";

        // Recursos críticos
        document.getElementById("ref-rec-racoes").value = ref.recursos.racoes ?? 0;
        document.getElementById("ref-rec-agua").value = ref.recursos.agua ?? 0;
        document.getElementById("ref-rec-combustivel").value = ref.recursos.combustivel ?? 0;
        document.getElementById("ref-rec-municao").value = ref.recursos.municao ?? 0;
        document.getElementById("ref-rec-materiais").value = ref.recursos.materiais ?? 0;

        atualizarMetricasRefugio();

        // Bloqueio em modo leitura para Peers
        document.querySelectorAll("#vista-refugio .controle-ref").forEach(el => { el.disabled = !editavel; });
        const bannerRO = document.getElementById("ref-aviso-somente-leitura");
        if (bannerRO) bannerRO.hidden = editavel;

        renderizarProjetosAtuais();
        renderizarProjetosConcluidos();
        renderizarItensRefugio();
        renderizarSobreviventes();
        renderizarRefugiosExternos();
        abrirSubvista(subvistaAtiva);
    }

    function inicializar() {
        popularSelectTipos();
        popularSelectSetorMapa(document.getElementById("ref-mapa-setor"), "F6");
        popularSelectProjetos(document.getElementById("ref-sel-concluido"), "Adicionar projeto já concluído...");

        const bindInput = (id, fn) => {
            document.getElementById(id)?.addEventListener("input", (e) => {
                if (!ns.app.podeEditarEntidade("refugio", "")) return;
                fn(e.target.value);
            });
        };

        bindInput("ref-nome", v => { getCamp().refugio.nome = v; emitirRefugio("nome"); });
        bindInput("ref-limite-projetos", v => { getCamp().refugio.limiteProjetos = Math.max(0, parseInt(v, 10) || 0); emitirRefugio("limiteProjetos"); atualizarMetricasRefugio(); ns.app.notificarAlteracaoGlobal("refugio"); });
        bindInput("ref-capacidade-max", v => { getCamp().refugio.capacidadeMaxima = Math.max(0, parseInt(v, 10) || 0); emitirRefugio("capacidadeMaxima"); atualizarMetricasRefugio(); ns.app.notificarAlteracaoGlobal("refugio"); });
        bindInput("ref-nivel-capacidade", v => { getCamp().refugio.nivelCapacidade = Math.max(0, Math.min(6, parseInt(v, 10) || 0)); emitirRefugio("nivelCapacidade"); });
        bindInput("ref-nivel-defesa", v => { getCamp().refugio.nivelDefesa = Math.max(0, Math.min(6, parseInt(v, 10) || 0)); emitirRefugio("nivelDefesa"); });
        bindInput("ref-problemas", v => { getCamp().refugio.problemas = v; emitirRefugio("problemas"); });
        bindInput("ref-notas", v => { getCamp().refugio.notas = v; emitirRefugio("notas"); });

        document.getElementById("ref-modo-limite")?.addEventListener("change", (e) => {
            getCamp().refugio.modoLimiteProjetos = e.target.value;
            emitirRefugio("modoLimiteProjetos");
            renderizar();
        });

        document.getElementById("ref-tipo-local")?.addEventListener("change", (e) => {
            const ref = getCamp().refugio;
            ref.tipoLocal = e.target.value;
            const preset = tiposRefugio.find(t => t.id === e.target.value);
            if (preset && preset.limiteProjetos !== null) {
                ref.limiteProjetos = preset.limiteProjetos;
                ref.capacidadeMaxima = preset.capacidadeSugerida;
                ref.nivelCapacidade = preset.nivelCapacidade;
                ref.nivelDefesa = preset.nivelDefesa;
            }
            emitirRefugio("*");
            renderizar();
        });

        const mudarLocalMapa = () => {
            getCamp().refugio.coordenadaMapa = {
                mapa: document.getElementById("ref-mapa-id").value,
                setor: document.getElementById("ref-mapa-setor").value
            };
            emitirRefugio("coordenadaMapa");
            ns.app.notificarAlteracaoGlobal("viagem");
        };
        document.getElementById("ref-mapa-id")?.addEventListener("change", mudarLocalMapa);
        document.getElementById("ref-mapa-setor")?.addEventListener("change", mudarLocalMapa);
        document.getElementById("btn-ref-ver-no-mapa")?.addEventListener("click", () => {
            const cm = getCamp().refugio.coordenadaMapa;
            ns.app.irParaSetorNoMapa(cm.mapa, cm.setor);
        });

        // Recursos steppers e inputs
        ["racoes", "agua", "combustivel", "municao", "materiais"].forEach(chave => {
            document.getElementById(`ref-rec-${chave}`)?.addEventListener("input", (e) => {
                getCamp().refugio.recursos[chave] = Math.max(0, parseInt(e.target.value, 10) || 0);
                emitirRefugio("recursos");
            });
        });
        document.querySelectorAll("#vista-refugio .btn-step").forEach(btn => {
            btn.addEventListener("click", () => {
                if (!ns.app.podeEditarEntidade("refugio", "")) return;
                const k = btn.dataset.recurso;
                const d = parseInt(btn.dataset.delta, 10) || 0;
                getCamp().refugio.recursos[k] = Math.max(0, (getCamp().refugio.recursos[k] || 0) + d);
                document.getElementById(`ref-rec-${k}`).value = getCamp().refugio.recursos[k];
                emitirRefugio("recursos");
            });
        });

        document.getElementById("btn-ref-add-projeto")?.addEventListener("click", () => {
            getCamp().refugio.projetosAtuais.push({
                id: ns.db.gerarId("proj"),
                nome: "",
                descricao: "",
                pessoas: "",
                trabalhadoresIds: [],
                prazoDias: 5,
                diasRestantes: 5
            });
            emitirRefugio("projetosAtuais");
            renderizar();
            ns.app.notificarAlteracaoGlobal("refugio");
        });

        document.getElementById("btn-ref-add-concluido")?.addEventListener("click", () => {
            const sel = document.getElementById("ref-sel-concluido");
            const nome = sel.value;
            if (!nome) return;
            const info = projetosDisponiveis[nome] || {};
            getCamp().refugio.projetosConcluidos.push({
                id: ns.db.gerarId("proj"),
                nome,
                descricao: info.descricao || "",
                dataConclusao: `Dia ${getCamp().diaAtual}`,
                setorMapa: /posto avan[cç]ado/i.test(nome) ? (getCamp().refugio.coordenadaMapa.setor || "F6") : "",
                mapa: getCamp().viagens.mapaAtivo
            });
            sel.value = "";
            emitirRefugio("projetosConcluidos");
            renderizar();
            ns.app.notificarAlteracaoGlobal("refugio");
        });

        document.getElementById("btn-ref-abrir-catalogo-visual")?.addEventListener("click", () => {
            ns.catalogoVisual?.abrirCatalogo({ destinoContexto: "refugio", categoriaInicial: "Todos" });
        });

        document.getElementById("btn-ref-add-item")?.addEventListener("click", () => {
            getCamp().refugio.itensRefugio.push({
                id: ns.db.gerarId("item"),
                nome: "",
                categoria: "Geral",
                quantidade: 1,
                local: "",
                observacoes: "",
                visibilidade: "todos"
            });
            emitirRefugio("itensRefugio");
            renderizarItensRefugio();
        });

        document.getElementById("btn-ref-add-pnj")?.addEventListener("click", () => {
            getCamp().refugio.pnjs.push({
                id: ns.db.gerarId("pnj"),
                nome: "",
                idade: "",
                ocupacao: "",
                vidaAtual: 3,
                descricao: "",
                foto: "",
                visibilidade: "todos",
                vinculoRefugio: "principal",
                problemasSecretos: "",
                motivacaoOculta: "",
                historicoReal: "",
                segredosVisibilidade: "mestre"
            });
            emitirRefugio("pnjs");
            renderizar();
            ns.app.notificarAlteracaoGlobal("refugio");
        });

        // Sub-abas do Refúgio (Grupo vs Facções Externas Só Mestre)
        document.getElementById("btn-sub-refugio-grupo")?.addEventListener("click", () => abrirSubvista("principal"));
        document.getElementById("btn-sub-refugio-externos")?.addEventListener("click", () => abrirSubvista("externos"));

        // Vinculação rápida de personagem ao Refúgio do Grupo
        document.getElementById("btn-ref-vincular-pj")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const camp = getCamp();
            const val = document.getElementById("ref-vincular-pj-select")?.value || "";
            if (!val) return;
            if (val.startsWith("pj:")) {
                const pj = camp.personagens.find(p => p.id === val.slice(3));
                if (pj) {
                    pj.vinculoRefugio = "principal";
                    ns.app.emitirPatch("personagem", pj.id, "vinculoRefugio", "principal");
                }
            } else if (val.startsWith("rpnj:")) {
                const rp = camp.refugio.pnjs.find(p => p.id === val.slice(5));
                if (rp) {
                    rp.vinculoRefugio = "principal";
                    emitirRefugio("pnjs");
                }
            }
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
            ns.app.definirStatus("Personagem vinculado ao Refúgio do Grupo!");
        });

        // Refúgios Externos (Aliados / Neutros / Inimigos)
        document.getElementById("filtro-refugios-externos")?.addEventListener("change", (e) => {
            filtroExternos = e.target.value || "todos";
            renderizarRefugiosExternos();
        });
        document.getElementById("btn-add-refugio-externo")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const camp = getCamp();
            if (!Array.isArray(camp.refugiosExternos)) camp.refugiosExternos = [];
            const alin = ["aliado", "neutro", "inimigo"].includes(filtroExternos) ? filtroExternos : "neutro";
            const novo = ns.db.criarRefugioExternoVazio({ nome: "Novo Refúgio", alinhamento: alin });
            camp.refugiosExternos.push(novo);
            emitirRefugiosExternos(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus("Novo refúgio externo criado (visível apenas ao Mestre)!");
        });
    }

    ns.refugio = {
        inicializar,
        renderizar,
        abrirSubvista,
        obterTodosSobreviventes
    };

})(window.TWDCampanha);
