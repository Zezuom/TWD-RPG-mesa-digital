/* =====================================
   ESCUDO DO MESTRE & GOVERNANÇA (EXCLUSIVO MESTRE)
   - Controle de Sessão (Relógio, Ameaça Global 0-6, Conexões, Sala de Espera)
   - Fila de Aprovações Anti-Abuso (configurável por categoria + Liberação Livre)
   - Geradores Rápidos d66 (Lesões Críticas, Ataque de Errantes, PNJ Rápido)
   - Mapa de Âncoras (Relacionamentos e alerta de Estresse reverso)
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const getCamp = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();
    const NOMES_CATEGORIAS = {
        atributosPericias: "Atributos / Perícias",
        talentos: "Talentos",
        experiencia: "Experiência (XP)",
        curaLesoes: "Cura de Lesão Crítica",
        retiradaEstoqueRefugio: "Retirada do Refúgio",
        trocasJogadores: "Troca entre Jogadores"
    };

    let ultimaLesaoGerada = null;
    let ultimoAtaqueGerado = null;
    let ultimoPnjGerado = null;

    function sorteio(arr) {
        return arr[Math.floor(Math.random() * arr.length)];
    }

    function d6() {
        return Math.floor(Math.random() * 6) + 1;
    }

    function emitirFila(camp) {
        ns.app.agendarSalvamento();
        ns.syncManager.transmitirFullSync(camp);
    }

    function aplicarSolicitacao(camp, sol) {
        if (!camp || !sol) return false;

        if (sol.categoria === "retiradaEstoqueRefugio") {
            const pj = camp.personagens.find(p => p.id === sol.pjId);
            const item = camp.refugio.itensRefugio.find(it => it.id === sol.itemId);
            if (!pj || !item) return false;
            const atual = Math.max(0, parseInt(item.quantidade, 10) || 1);
            if (atual <= 0) return false;
            const qtd = Math.max(1, parseInt(sol.quantidade, 10) || 1);
            const qtdEfetiva = Math.min(qtd, atual);
            const origem = { ...(item.dadosOrigem || { tipo: "equipamento", nome: item.nome, bonus: "", espacos: "1" }) };
            delete origem.id;
            delete origem._ofertaId;
            origem.quantidade = qtdEfetiva;
            ns.personagens.adicionarItemAoPj(pj.id, origem, { quantidade: qtdEfetiva });
            if (qtdEfetiva >= atual) {
                camp.refugio.itensRefugio = camp.refugio.itensRefugio.filter(x => x.id !== item.id);
            } else {
                item.quantidade = atual - qtdEfetiva;
            }
            return true;
        }

        if (sol.categoria === "trocasJogadores") {
            const rem = camp.personagens.find(p => p.id === sol.remetentePjId);
            if (!rem) return false;
            // Move item para ofertas pendentes do destinatário
            const arrTipo = sol.itemTipo === "arma" ? "armas" : (sol.itemTipo === "armadura" ? "armaduras" : (sol.itemTipo === "veiculo" ? "veiculos" : "equipamentos"));
            const arrRem = rem[arrTipo] || [];
            const itemIdInv = String(sol.item?.id || "");
            const oid = String(sol.item?._ofertaId || "");
            let idx = -1;
            if (itemIdInv) idx = arrRem.findIndex(x => x && String(x.id || "") === itemIdInv);
            if (idx < 0 && oid) idx = arrRem.findIndex(x => x && String(x._ofertaId || "") === oid);
            if (idx < 0) idx = arrRem.findIndex(x => x && (x.nome || "").trim() === (sol.item?.nome || "").trim());
            const itemEnvio = { ...(sol.item || {}) };
            if (idx >= 0) {
                const [removido] = arrRem.splice(idx, 1);
                if (sol.itemTipo === "equipamento") {
                    itemEnvio.quantidade = Math.max(1, parseInt(removido?.quantidade ?? itemEnvio.quantidade, 10) || 1);
                }
            }
            delete itemEnvio.id;
            delete itemEnvio._ofertaId;
            if (!Array.isArray(camp.ofertasItensPendentes)) camp.ofertasItensPendentes = [];
            camp.ofertasItensPendentes.push({
                id: ns.db.gerarId("ofr"),
                timestamp: Date.now(),
                dia: camp.diaAtual,
                origemTipo: "jogador",
                remetenteNome: sol.jogadorNome || rem.identificacao?.nome || "Jogador",
                remetentePjId: rem.id,
                destinatarioPjId: sol.destinatarioPjId,
                destinatarioPlayerId: sol.destinatarioPlayerId || "",
                destinatarioNome: sol.destinatarioNome || "Jogador",
                item: itemEnvio,
                mensagemNarrativa: sol.mensagemNarrativa || "Troca aprovada pelo Mestre."
            });
            return true;
        }

        const pj = camp.personagens.find(p => p.id === sol.pjId);
        if (!pj) return false;
        const partes = String(sol.caminho || "").split(".").filter(Boolean);
        let cur = pj;
        for (let i = 0; i < partes.length - 1; i++) {
            if (!cur[partes[i]] || typeof cur[partes[i]] !== "object") cur[partes[i]] = {};
            cur = cur[partes[i]];
        }
        cur[partes[partes.length - 1]] = ns.permissions.clonarProfundo(sol.valorNovo);
        return true;
    }

    function aprovarSolicitacao(solId) {
        const camp = getCamp();
        if (!camp || !ns.permissions.ehMestre()) return;
        const idx = (camp.filaAprovacoes || []).findIndex(s => s.id === solId);
        if (idx < 0) return;
        const [sol] = camp.filaAprovacoes.splice(idx, 1);
        const ok = aplicarSolicitacao(camp, sol);
        ns.imersao?.registrarLog(
            "aprovacao",
            ok ? `Aprovado: ${sol.resumo} (${sol.jogadorNome})` : `Aprovado (item/alvo ausente): ${sol.resumo}`,
            { destaque: true }
        );
        emitirFila(camp);
        ns.app.renderizarTudo();
        ns.app.definirStatus(`Solicitação aprovada: ${sol.resumo}`);
    }

    function recusarSolicitacao(solId, motivo = "") {
        const camp = getCamp();
        if (!camp || !ns.permissions.ehMestre()) return;
        const idx = (camp.filaAprovacoes || []).findIndex(s => s.id === solId);
        if (idx < 0) return;
        const [sol] = camp.filaAprovacoes.splice(idx, 1);
        const txtMotivo = motivo.trim() ? ` — Motivo: ${motivo.trim()}` : "";
        ns.imersao?.registrarLog("aprovacao", `Recusado: ${sol.resumo} (${sol.jogadorNome})${txtMotivo}`);
        emitirFila(camp);
        renderizar();
        ns.app.definirStatus(`Solicitação recusada: ${sol.resumo}`);
    }

    function renderizarFilaAprovacoes(camp) {
        const box = document.getElementById("escudo-fila-aprovacoes");
        if (!box) return;
        const fila = camp.filaAprovacoes || [];

        box.innerHTML = "";
        if (fila.length === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>Nenhuma solicitação pendente na fila de aprovações.</p><small class="texto-suave">Alterações sensíveis de jogadores aparecerão aqui quando as regras acima estiverem ativas.</small></div>';
            return;
        }

        fila.forEach(sol => {
            const card = document.createElement("div");
            card.className = "card-aprovacao";

            const topo = document.createElement("div");
            topo.className = "projeto-cabecalho";
            const badge = document.createElement("span");
            badge.className = "selo-ativo";
            badge.textContent = NOMES_CATEGORIAS[sol.categoria] || sol.categoria;
            const quem = document.createElement("small");
            quem.className = "texto-suave";
            quem.textContent = `${sol.jogadorNome || "Jogador"} • ${sol.pjNome || "PJ"}`;
            topo.append(badge, quem);

            const resumo = document.createElement("div");
            const stResumo = document.createElement("strong");
            stResumo.textContent = sol.resumo || "";
            resumo.appendChild(stResumo);

            const acoes = document.createElement("div");
            acoes.className = "linha-inline";
            acoes.style.marginTop = "6px";

            const inpMot = document.createElement("input");
            inpMot.type = "text";
            inpMot.placeholder = "Motivo opcional da recusa...";
            inpMot.style.flex = "1";

            const btnOk = document.createElement("button");
            btnOk.type = "button";
            btnOk.className = "btn-mini btn-refugio";
            btnOk.textContent = "Aprovar";
            btnOk.addEventListener("click", () => aprovarSolicitacao(sol.id));

            const btnNo = document.createElement("button");
            btnNo.type = "button";
            btnNo.className = "btn-mini btn-perigo";
            btnNo.textContent = "Recusar";
            btnNo.addEventListener("click", () => recusarSolicitacao(sol.id, inpMot.value));

            acoes.append(inpMot, btnOk, btnNo);
            card.append(topo, resumo, acoes);
            box.appendChild(card);
        });
        ns.campanhaExtra?.renderizarTeiaAncorasSvg?.();
    }

    function renderizarMapaAncoras(camp) {
        const box = document.getElementById("escudo-mapa-ancoras");
        if (!box) return;
        const pjs = (camp.personagens || []).filter(p => p.tipoPersonagem !== "pnj");
        box.innerHTML = "";
        if (pjs.length === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>Nenhum PJ cadastrado para mapear Âncoras.</p><button type="button" class="btn-mini" data-ir-vista="personagens">Ir para Personagens</button></div>';
            return;
        }

        const quemDepende = new Map();
        pjs.forEach(p => {
            const nomePj = p.identificacao?.nome || "Sem nome";
            [p.relacionamentos?.pjAncora, p.relacionamentos?.pnjAncora].forEach(anc => {
                const limpo = String(anc || "").trim().toLowerCase();
                if (!limpo) return;
                if (!quemDepende.has(limpo)) quemDepende.set(limpo, []);
                quemDepende.get(limpo).push(nomePj);
            });
        });

        pjs.forEach(p => {
            const card = document.createElement("div");
            card.className = "card-ancora-item";
            const nome = p.identificacao?.nome || "Sem nome";
            const pjAnc = (p.relacionamentos?.pjAncora || "").trim() || "—";
            const pnjAnc = (p.relacionamentos?.pnjAncora || "").trim() || "—";
            const dependentes = quemDepende.get(nome.trim().toLowerCase()) || [];

            const titulo = document.createElement("strong");
            titulo.textContent = nome;
            const info = document.createElement("div");
            info.className = "texto-suave";
            info.textContent = `PJ Âncora: ${pjAnc} • PNJ Âncora: ${pnjAnc}`;
            card.append(titulo, info);

            if (dependentes.length > 0) {
                const alerta = document.createElement("div");
                alerta.className = "alerta-ancora-risco";
                alerta.textContent = `Se ${nome} cair ou morrer, ${dependentes.join(", ")} sofre impacto de Estresse!`;
                card.appendChild(alerta);
            }
            box.appendChild(card);
        });
        ns.campanhaExtra?.renderizarTeiaAncorasSvg?.();
    }

    function atualizarSelectsGerador(camp) {
        const selPj = document.getElementById("escudo-lesao-pj-alvo");
        if (!selPj) return;
        const atual = selPj.value;
        selPj.innerHTML = "";
        (camp.personagens || []).forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = p.identificacao?.nome || "Sem nome";
            selPj.appendChild(o);
        });
        if (atual && (camp.personagens || []).some(p => p.id === atual)) selPj.value = atual;
    }

    function renderizarBancoPersonagensPreSessao(camp) {
        const chkTrancar = document.getElementById("escudo-chk-trancar-pnjs");
        if (chkTrancar) chkTrancar.checked = camp.trancarSelecaoPnjs !== false;

        const tbody = document.getElementById("escudo-tabela-personagens");
        if (!tbody) return;
        tbody.innerHTML = "";
        const lista = Array.isArray(camp.personagens) ? camp.personagens : [];
        if (lista.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="texto-vazio">Nenhum personagem cadastrado ainda.</td></tr>';
            return;
        }

        lista.forEach(pj => {
            const tr = document.createElement("tr");
            const oculto = pj.visibilidade === "mestre";
            if (oculto) tr.classList.add("item-confidencial");

            const tdNome = document.createElement("td");
            const btnAbrir = document.createElement("button");
            btnAbrir.type = "button";
            btnAbrir.className = "btn-link-chip";
            btnAbrir.textContent = (oculto ? "[Oculto] " : "") + (pj.identificacao?.nome || "Sem nome");
            btnAbrir.addEventListener("click", () => {
                ns.personagens.selecionarPj(pj.id);
                ns.app.irParaVista("personagens");
            });
            tdNome.appendChild(btnAbrir);

            if (pj.tipoPersonagem === "pnj") {
                const btnProj = document.createElement("button");
                btnProj.type = "button";
                btnProj.className = "btn-mini btn-posicao";
                btnProj.style.marginLeft = "6px";
                btnProj.textContent = "Projetar";
                btnProj.addEventListener("click", () => ns.cenarios?.projetarPnj(pj));
                tdNome.appendChild(btnProj);

                const btnCena = document.createElement("button");
                btnCena.type = "button";
                btnCena.className = "btn-mini " + (pj.emCena ? "btn-refugio" : "btn-secundario");
                btnCena.style.marginLeft = "4px";
                btnCena.textContent = pj.emCena ? "Em Cena" : "Cena";
                btnCena.addEventListener("click", () => {
                    pj.emCena = !pj.emCena;
                    ns.app.emitirPatch("personagem", pj.id, "emCena", pj.emCena);
                    emitirFila(camp);
                    ns.app.renderizarTudo();
                });
                tdNome.appendChild(btnCena);
            }
            const tdTipo = document.createElement("td");
            const spT = document.createElement("span");
            spT.className = pj.tipoPersonagem === "pnj" ? "badge-pnj" : "badge-pj";
            spT.textContent = pj.tipoPersonagem === "pnj" ? "PNJ" : "PJ";
            tdTipo.appendChild(spT);

            const tdVis = document.createElement("td");
            const btnVis = document.createElement("button");
            btnVis.type = "button";
            btnVis.className = "btn-sigilo" + (oculto ? " ativo" : "");
            btnVis.textContent = oculto ? "Oculto" : "Visível";
            btnVis.addEventListener("click", () => {
                pj.visibilidade = oculto ? "todos" : "mestre";
                pj.atualizadoEm = new Date().toISOString();
                ns.app.emitirPatch("personagem", pj.id, "visibilidade", pj.visibilidade);
                emitirFila(camp);
                ns.app.renderizarTudo();
            });
            tdVis.appendChild(btnVis);

            const tdTranca = document.createElement("td");
            const trancado = Boolean(pj.selecaoBloqueada);
            const btnTranca = document.createElement("button");
            btnTranca.type = "button";
            btnTranca.className = "btn-sigilo" + (trancado ? " ativo" : "");
            btnTranca.textContent = trancado ? "Trancado" : "Liberado";
            btnTranca.addEventListener("click", () => {
                pj.selecaoBloqueada = !trancado;
                pj.atualizadoEm = new Date().toISOString();
                ns.app.emitirPatch("personagem", pj.id, "selecaoBloqueada", pj.selecaoBloqueada);
                emitirFila(camp);
                ns.app.renderizarTudo();
            });
            tdTranca.appendChild(btnTranca);

            const tdRef = document.createElement("td");
            const selRef = document.createElement("select");
            const vincAtual = pj.vinculoRefugio || (pj.tipoPersonagem === "pnj" ? "nenhum" : "principal");
            ns.personagens.popularSelectVinculoRefugio?.(selRef, camp, vincAtual);
            selRef.addEventListener("change", () => {
                pj.vinculoRefugio = selRef.value || "nenhum";
                if (pj.vinculoRefugio !== "principal") {
                    (camp.refugio?.projetosAtuais || []).forEach(pr => {
                        if (Array.isArray(pr.trabalhadoresIds)) pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pj.id);
                    });
                    ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
                }
                pj.atualizadoEm = new Date().toISOString();
                ns.app.emitirPatch("personagem", pj.id, "*", pj);
                emitirFila(camp);
                ns.app.renderizarTudo();
            });
            tdRef.appendChild(selRef);

            tr.append(tdNome, tdTipo, tdVis, tdTranca, tdRef);
            tbody.appendChild(tr);
        });
    }

    function renderizar() {
        const ehMestre = ns.permissions.ehMestre();
        const camp = getCamp();
        const badge = document.getElementById("badge-vista-escudo");
        if (!ehMestre || !camp) {
            if (badge) badge.textContent = "0";
            return;
        }

        const resumoRede = ns.syncManager.obterResumo();
        const pendencias = (camp.filaAprovacoes || []).length + (resumoRede.salaEspera || []).length;
        if (badge) badge.textContent = String(pendencias);
        const badgePrep = document.getElementById("badge-subaba-preparo");
        if (badgePrep) {
            badgePrep.textContent = String(pendencias);
            badgePrep.hidden = pendencias === 0;
        }

        const elDia = document.getElementById("escudo-dia-atual");
        if (elDia && !ns.relogio) elDia.textContent = `Dia ${camp.diaAtual || 1}`;
        ns.relogio?.renderizar?.();
        const elAm = document.getElementById("escudo-ameaca-atual");
        const niv = Math.max(0, Math.min(6, parseInt(camp.nivelAmeacaGlobal ?? 1, 10) || 0));
        const detAm = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[niv];
        if (elAm) elAm.textContent = detAm ? `${detAm.rotulo} — ${detAm.efeitoMecanico}` : `Nível ${niv}`;

        const elConn = document.getElementById("escudo-status-lan");
        if (elConn) {
            elConn.textContent = `${resumoRede.nomeModo} • ${resumoRede.conectados} jogador(es) conectado(s) • ${(resumoRede.salaEspera || []).length} na Sala de Espera`;
        }

        // Checkboxes de governança
        const gov = camp.governanca || { liberacaoLivre: false, exigirAprovacao: {} };
        const chkLivre = document.getElementById("gov-liberacao-livre");
        if (chkLivre) chkLivre.checked = Boolean(gov.liberacaoLivre);
        Object.keys(NOMES_CATEGORIAS).forEach(cat => {
            const c = document.getElementById(`gov-cat-${cat}`);
            if (c) {
                c.checked = Boolean(gov.exigirAprovacao?.[cat]);
                c.disabled = Boolean(gov.liberacaoLivre);
            }
        });

        renderizarFilaAprovacoes(camp);
        atualizarSelectsGerador(camp);
        renderizarBancoPersonagensPreSessao(camp);
        renderizarMapaAncoras(camp);
        renderizarAlertasLesoesFatais(camp);
    }

    function renderizarAlertasLesoesFatais(camp) {
        const box = document.getElementById("escudo-alertas-lesoes-fatais");
        if (!box) return;
        const alertas = [];
        (camp.personagens || []).forEach(pj => {
            const lista = pj?.vida?.lesoesAtivas;
            if (!Array.isArray(lista)) return;
            lista.forEach(les => {
                if (!les || !les.letal || les.estabilizada || les.morteImediata) return;
                alertas.push({ pj, les });
            });
        });
        if (alertas.length === 0) {
            box.hidden = true;
            box.innerHTML = "";
            return;
        }
        box.hidden = false;
        box.innerHTML = "";
        const tit = document.createElement("span");
        tit.className = "label-titulo";
        tit.textContent = "Alertas de Lesão Letal";
        box.appendChild(tit);
        alertas.forEach(({ pj, les }) => {
            const urgente = ns.regras?.ehLimiteFatalUrgente ? ns.regras.ehLimiteFatalUrgente(les) : false;
            const row = document.createElement("div");
            row.className = "alerta-lesao-fatal-item" + (urgente ? " urgente" : "");
            const txt = document.createElement("span");
            const limFmt = ns.regras?.formatarTempoLimiteFatal
                ? ns.regras.formatarTempoLimiteFatal(les.minutosLimiteRestantes)
                : (les.limite || "—");
            txt.textContent = `${pj.identificacao?.nome || "PJ"} — ${les.nome} (${limFmt})`;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-mini btn-secundario";
            btn.textContent = "Ver Ficha";
            btn.addEventListener("click", () => {
                ns.personagens?.selecionarPj?.(pj.id);
                ns.app.irParaVista("personagens");
            });
            row.append(txt, btn);
            box.appendChild(row);
        });
    }

    function inicializar() {
        // Relógio no Escudo (-1 Dia)
        document.getElementById("escudo-dia-menos")?.addEventListener("click", () => {
            if (ns.relogio?.avancarMinutos) ns.relogio.avancarMinutos(-1440);
            renderizar();
        });
        document.getElementById("escudo-btn-rolar-livre")?.addEventListener("click", () => {
            ns.app.abrirRolador({ titulo: "Rolagem Livre (Mestre)", subtitulo: "Year Zero Engine", dadosBase: 4, pjId: null });
        });
        document.getElementById("escudo-btn-abrir-cenarios")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp) return;
            const mId = camp.viagens?.mapaAtivo || "virginia";
            const setor = camp.viagens?.posicaoPorMapa?.[mId] || camp.viagens?.posicaoAtual || "F6";
            ns.cenarios?.abrirGaleriaSetor?.(mId, setor);
        });
        document.getElementById("btn-escudo-gerir-pnjs")?.addEventListener("click", () => {
            ns.app.irParaVista("refugio");
            ns.app.ativarSubaba?.("refugio", "ref-pessoas");
        });

        // Atalhos rápidos
        document.getElementById("escudo-btn-enviar-loot")?.addEventListener("click", () => {
            ns.imersao?.abrirModalEnviarLoot();
        });
        document.getElementById("escudo-btn-enviar-handout")?.addEventListener("click", () => {
            ns.imersao?.abrirModalEnviarHandout();
        });
        document.getElementById("escudo-btn-refugios-externos")?.addEventListener("click", () => {
            ns.refugio?.abrirSubvista?.("externos");
            ns.app.irParaVista("refugio");
        });

        // Banco Pré-Sessão: trava global de PNJs e ações em lote
        document.getElementById("escudo-chk-trancar-pnjs")?.addEventListener("change", (e) => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            camp.trancarSelecaoPnjs = Boolean(e.target.checked);
            ns.app.emitirPatch("campanha", "", "trancarSelecaoPnjs", camp.trancarSelecaoPnjs);
            emitirFila(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus(camp.trancarSelecaoPnjs
                ? "Seleção de todos os PNJs trancada para jogadores!"
                : "Trava global de PNJs desativada (ainda respeita travas individuais).");
        });
        document.getElementById("btn-escudo-ocultar-pnjs")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            (camp.personagens || []).forEach(pj => { if (pj.tipoPersonagem === "pnj") pj.visibilidade = "mestre"; });
            emitirFila(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus("Todos os PNJs foram ocultados para os jogadores.");
        });
        document.getElementById("btn-escudo-revelar-pjs")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            (camp.personagens || []).forEach(pj => { if (pj.tipoPersonagem !== "pnj") pj.visibilidade = "todos"; });
            emitirFila(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus("Todos os PJs foram revelados para os jogadores.");
        });
        document.getElementById("btn-escudo-trancar-pnjs")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            camp.trancarSelecaoPnjs = true;
            (camp.personagens || []).forEach(pj => { if (pj.tipoPersonagem === "pnj") pj.selecaoBloqueada = true; });
            emitirFila(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus("Todos os PNJs foram trancados contra seleção de jogadores.");
        });

        // Governança
        document.getElementById("gov-liberacao-livre")?.addEventListener("change", (e) => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            camp.governanca.liberacaoLivre = e.target.checked;
            ns.app.emitirPatch("campanha", "", "governanca", camp.governanca);
            ns.app.agendarSalvamento();
            renderizar();
        });
        Object.keys(NOMES_CATEGORIAS).forEach(cat => {
            document.getElementById(`gov-cat-${cat}`)?.addEventListener("change", (e) => {
                const camp = getCamp();
                if (!camp || !ns.permissions.ehMestre()) return;
                camp.governanca.exigirAprovacao[cat] = e.target.checked;
                ns.app.emitirPatch("campanha", "", "governanca", camp.governanca);
                ns.app.agendarSalvamento();
            });
        });

        document.getElementById("btn-escudo-aprovar-tudo")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ns.permissions.ehMestre()) return;
            const pendentes = [...(camp.filaAprovacoes || [])];
            if (pendentes.length === 0) return;
            pendentes.forEach(s => aplicarSolicitacao(camp, s));
            camp.filaAprovacoes = [];
            ns.imersao?.registrarLog("aprovacao", `Aprovou todas as ${pendentes.length} solicitação(ões) pendentes.`, { destaque: true });
            emitirFila(camp);
            ns.app.renderizarTudo();
            ns.app.definirStatus(`${pendentes.length} solicitação(ões) aprovadas!`);
        });

        // Gerador 1: Lesões Críticas d66
        document.getElementById("btn-escudo-rolar-lesao")?.addEventListener("click", () => {
            const res = ns.regras.rolarLesaoCriticaD66(false);
            ultimaLesaoGerada = res.principal;
            const out = document.getElementById("escudo-out-lesao");
            out.innerHTML = `<strong>d66 ${res.principal.codigo} — ${res.principal.nome}</strong><div>Penalidade: ${res.principal.penalidade} • Letal: ${res.principal.letal ? "Sim" : "Não"} • Limite: ${res.principal.limite}</div>`;
            document.getElementById("btn-escudo-aplicar-lesao").disabled = false;
        });
        document.getElementById("btn-escudo-aplicar-lesao")?.addEventListener("click", () => {
            const camp = getCamp();
            const pjId = document.getElementById("escudo-lesao-pj-alvo").value;
            const pj = camp?.personagens.find(p => p.id === pjId);
            if (!pj || !ultimaLesaoGerada) return;
            if (ns.personagens.aplicarLesaoCriticaAoPj) {
                ns.personagens.aplicarLesaoCriticaAoPj(pj.id, ultimaLesaoGerada);
            } else {
                const linha = `[d66 ${ultimaLesaoGerada.codigo}] ${ultimaLesaoGerada.nome} (${ultimaLesaoGerada.penalidade})`;
                pj.vida.lesoes = (pj.vida.lesoes || "").trim() ? `${pj.vida.lesoes.trim()}\n${linha}` : linha;
                pj.vida.atual = 0;
                ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
                ns.app.agendarSalvamento({ imediato: true });
                ns.app.renderizarTudo();
            }
            ns.app.definirStatus(`Lesão aplicada em ${pj.identificacao?.nome || "PJ"} (Vida -> 0)!`);
        });

        // Gerador 2: Ataque de Errantes d66
        document.getElementById("btn-escudo-rolar-errante")?.addEventListener("click", () => {
            const c = `${d6()}${d6()}`;
            const tab = ns.tabelasEscudo?.TABELA_ATAQUE_ERRANTES_D66 || {};
            const res = tab[c] || { codigo: c, titulo: "Agarrão", descricao: "O errante tenta derrubá-lo.", efeito: "1 ponto de dano." };
            ultimoAtaqueGerado = res;
            document.getElementById("escudo-out-errante").innerHTML = `<strong>d66 ${res.codigo} — ${res.titulo}</strong><div>${res.descricao}</div><div class="texto-suave"><em>Efeito:</em> ${res.efeito}</div>`;
            document.getElementById("btn-escudo-log-errante").disabled = false;
        });
        document.getElementById("btn-escudo-log-errante")?.addEventListener("click", () => {
            if (!ultimoAtaqueGerado) return;
            ns.imersao?.registrarLog("rolagem", `Ataque de Errante [d66 ${ultimoAtaqueGerado.codigo}]: ${ultimoAtaqueGerado.titulo} — ${ultimoAtaqueGerado.efeito}`, { destaque: true });
            ns.app.definirStatus("Resultado de errante publicado no Log!");
        });

        // Gerador 3: PNJ Rápido (1 Clique)
        document.getElementById("btn-escudo-gerar-pnj")?.addEventListener("click", () => {
            const gd = ns.tabelasEscudo?.GERADOR_PNJ_DADOS;
            if (!gd) return;
            ultimoPnjGerado = {
                nome: `${sorteio(gd.nomes)} ${sorteio(gd.sobrenomes)}`,
                idade: String(19 + Math.floor(Math.random() * 44)),
                ocupacao: sorteio(gd.ocupacoes),
                descricao: sorteio(gd.tracos),
                motivacaoOculta: sorteio(gd.motivacoes),
                problemasSecretos: sorteio(gd.problemasSecretos)
            };
            document.getElementById("escudo-out-pnj").innerHTML =
                `<strong>${ultimoPnjGerado.nome}</strong> (${ultimoPnjGerado.idade} anos — ${ultimoPnjGerado.ocupacao})` +
                `<div>${ultimoPnjGerado.descricao}</div>` +
                `<div class="item-confidencial" style="margin-top:4px;padding:4px 6px;"><span class="etiqueta-confidencial">CONFIDENCIAL</span> Motivação: ${ultimoPnjGerado.motivacaoOculta} | Problema: ${ultimoPnjGerado.problemasSecretos}</div>`;
            document.getElementById("btn-escudo-pnj-refugio").disabled = false;
            document.getElementById("btn-escudo-pnj-ficha").disabled = false;
        });

        document.getElementById("btn-escudo-pnj-refugio")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ultimoPnjGerado) return;
            camp.refugio.pnjs.push({
                id: ns.db.gerarId("pnj"),
                ...ultimoPnjGerado,
                vidaAtual: 3,
                foto: "",
                visibilidade: "todos",
                historicoReal: "",
                segredosVisibilidade: "mestre"
            });
            ns.app.emitirPatch("refugio", "", "pnjs", camp.refugio.pnjs);
            ns.imersao?.registrarEventoNarrativo("sobrevivente", `${ultimoPnjGerado.nome} (${ultimoPnjGerado.ocupacao}) chegou ao Refúgio.`);
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
            ns.app.definirStatus(`${ultimoPnjGerado.nome} adicionado ao Refúgio!`);
        });

        document.getElementById("btn-escudo-pnj-ficha")?.addEventListener("click", () => {
            const camp = getCamp();
            if (!camp || !ultimoPnjGerado) return;
            const novo = ns.db.criarPersonagemVazio(ultimoPnjGerado.nome, {
                tipoPersonagem: "pnj",
                visibilidade: "mestre",
                vinculoRefugio: "nenhum",
                selecaoBloqueada: true
            });
            novo.identificacao.descricao = `${ultimoPnjGerado.ocupacao} (${ultimoPnjGerado.idade} anos). ${ultimoPnjGerado.descricao}`;
            novo.motivacaoPeculiaridades.motivacao = ultimoPnjGerado.motivacaoOculta;
            novo.segredoPnj = ultimoPnjGerado.problemasSecretos;
            novo.segredoPnjVisibilidade = "mestre";
            camp.personagens.push(novo);
            ns.app.emitirPatch("personagem", novo.id, "__ADD__", novo);
            ns.imersao?.registrarEventoNarrativo("sobrevivente", `${ultimoPnjGerado.nome} registrado como PNJ.`, "mestre");
            ns.app.agendarSalvamento();
            ns.personagens.selecionarPj(novo.id);
            ns.app.renderizarTudo();
            ns.app.irParaVista("personagens");
            ns.app.definirStatus(`PNJ "${ultimoPnjGerado.nome}" criado (oculto, trancado e sem vínculo com o Refúgio).`);
        });
    }

    ns.escudo = {
        inicializar,
        renderizar,
        aprovarSolicitacao,
        recusarSolicitacao
    };

})(window.TWDCampanha);
