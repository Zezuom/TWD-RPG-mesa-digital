/* =====================================
   ORQUESTRADOR GLOBAL — SUÍTE INTEGRADA TWD RPG
   Papéis (Mestre / Jogador) com Sanitização Real, Relógio Global,
   Sync Manager (LAN Padrão / WebRTC Curto / WebRTC Offline / Solo),
   Sala de Espera, Tooltips, Ajuda/Diagnóstico e Impressão Seletiva A4
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    // Quando Mestre ou em modo Solo, guarda sempre o estado completo com segredos.
    // Quando Jogador em rede, guarda null e `campanhaVisao` recebe apenas payload sanitizado da rede!
    let campanhaMestreLocal = null;
    let campanhaVisao = null;
    let vistaAtiva = "painel";
    let timerSave = null;
    let estadoRolagemAtual = null;
    let pjIdRolagem = null;
    let itemTransferindo = null;
    let peerPendenteId = null;

    const ESTADOS_VIDA = window.TWDRefugio?.ESTADOS_VIDA || { 3: "Ileso", 2: "Machucado", 1: "Surrado", 0: "Incapacitado" };

    function definirStatus(texto) {
        const el = document.getElementById("status-db");
        if (el) el.textContent = texto;
    }

    function ehClienteRede() {
        const sess = ns.permissions.obterSessao();
        return sess.role === "jogador" && sess.bloqueadoPorRede;
    }

    function obterCampanha() {
        if (ehClienteRede()) return campanhaVisao;
        if (ns.permissions.ehJogador() && campanhaMestreLocal) {
            return campanhaVisao;
        }
        return campanhaMestreLocal;
    }

    function obterCampanhaMestreCompleta() {
        return ehClienteRede() ? null : campanhaMestreLocal;
    }

    function atualizarEspelhoVisaoJogador() {
        if (ehClienteRede()) return;
        if (!campanhaMestreLocal) {
            campanhaVisao = null;
            return;
        }
        if (ns.permissions.ehJogador()) {
            const vinc = ns.permissions.obterSessao().pjVinculadoId || "";
            campanhaVisao = ns.permissions.sanitizarEstadoParaJogador(campanhaMestreLocal, vinc);
        } else {
            campanhaVisao = campanhaMestreLocal;
        }
    }

    function podeEditarEntidade(entidade, id) {
        const camp = obterCampanha();
        return ns.permissions.podeEditarLocal(camp, entidade, id);
    }

    function emitirPatch(entidade, id, caminho, valor) {
        // Se estiver em pré-visualização local do Jogador (Solo), espelha alteração permitida no estado mestre local
        if (!ehClienteRede() && ns.permissions.ehJogador() && campanhaMestreLocal) {
            const sess = ns.permissions.obterSessao();
            const patchLocal = { entidade, id: id || "", caminho: caminho || "*", valor };
            if (ns.permissions.validarEscritaJogador(patchLocal, campanhaMestreLocal, sess).permitido) {
                ns.permissions.mesclarPatchSeguroDoJogador(campanhaMestreLocal, patchLocal, sess);
            }
            return;
        }
        if (ehClienteRede() && ns.permissions.ehJogador()) {
            ns.syncManager.emitirPatch(entidade, id, caminho, valor);
            return;
        }
        // Mestre: envia patch (o servidor/host sanitiza por jogador antes de transmitir!)
        ns.syncManager.emitirPatch(entidade, id, caminho, valor);
    }

    let salvamentoPendente = false;
    let resetEmAndamento = false;

    function atualizarIndicadorAutoSave(estado, texto) {
        const ind = document.getElementById("indicador-autosave-topo");
        if (ind) {
            ind.className = `indicador-autosave ${estado}`;
            ind.textContent = texto;
        }
    }

    function horaCurtaAgora() {
        return new Date().toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }

    async function executarSalvamentoAgora() {
        clearTimeout(timerSave);
        timerSave = null;
        if (!campanhaMestreLocal) return;
        salvamentoPendente = false;
        const local = await ns.db.salvarCampanha(campanhaMestreLocal);
        const arqOk = ns.db.obterNomeArquivoVinculado?.()
            ? await ns.db.gravarNoArquivoVinculado(campanhaMestreLocal)
            : false;
        const hr = horaCurtaAgora();
        const sufixo = arqOk ? " (IndexedDB + Arquivo)" : (local === "indexeddb" ? " (IndexedDB)" : "");
        definirStatus(`Salvo às ${hr}${sufixo}`);
        atualizarIndicadorAutoSave("salvo", arqOk ? `Salvo+Arq ${hr.slice(0, 5)}` : `Salvo ${hr.slice(0, 5)}`);
    }

    function agendarSalvamento({ imediato = false } = {}) {
        if (ehClienteRede() || resetEmAndamento) return; // cliente em rede não sobrescreve o banco completo do Mestre
        salvamentoPendente = true;
        atualizarIndicadorAutoSave("salvando", "Salvando...");
        clearTimeout(timerSave);
        if (imediato) {
            executarSalvamentoAgora();
            return;
        }
        timerSave = setTimeout(() => {
            executarSalvamentoAgora();
        }, 150);
    }

    function flushSalvamentoAoSair() {
        if (ehClienteRede() || resetEmAndamento || !campanhaMestreLocal) return;
        if (!salvamentoPendente && !timerSave) return;
        clearTimeout(timerSave);
        timerSave = null;
        salvamentoPendente = false;
        ns.db.salvarFallbackSincrono?.(campanhaMestreLocal);
        if (ns.syncManager?.obterResumo?.()?.modoAtivo === "lan" && ns.permissions.ehMestre() && typeof navigator.sendBeacon === "function") {
            try {
                const blob = new Blob([JSON.stringify(campanhaMestreLocal)], { type: "application/json" });
                navigator.sendBeacon("/api/autosave", blob);
            } catch (_e) { /* ignore */ }
        }
        ns.db.salvarCampanha(campanhaMestreLocal).catch(() => {});
        if (ns.db.obterNomeArquivoVinculado?.()) {
            ns.db.gravarNoArquivoVinculado(campanhaMestreLocal).catch(() => {});
        }
    }

    function atualizarRotulosAutoSaveArquivo() {
        const nome = ns.db.obterNomeArquivoVinculado?.() || "";
        ["btn-vincular-autosave-arquivo", "btn-escudo-vincular-arquivo"].forEach(id => {
            const b = document.getElementById(id);
            if (!b) return;
            b.textContent = nome ? `Auto-save: ${nome} (Desvincular)` : "Auto-save em Arquivo";
            b.title = nome ? "Clique para desvincular o arquivo JSON automático" : "Vincular um arquivo .json no PC para salvar automaticamente (Chrome/Edge)";
        });
    }

    function atualizarBadgesGlobais() {
        const camp = obterCampanha();
        if (!camp) return;
        document.getElementById("badge-vista-pjs").textContent = String(camp.personagens.length);
        const pAt = camp.refugio.projetosAtuais.length;
        const pCo = camp.refugio.projetosConcluidos.length;
        document.getElementById("badge-vista-refugio").textContent = `${pAt + pCo}/${camp.refugio.limiteProjetos}`;
        const ehMestre = ns.permissions.ehMestre();
        const regCount = camp.viagens.registros.filter(r => ehMestre || r.visibilidade !== "mestre").length;
        document.getElementById("badge-vista-viagem").textContent = String(regCount);
    }

    function renderizarNotasMestre() {
        const ehMestre = ns.permissions.ehMestre();
        const camp = obterCampanhaMestreCompleta();
        document.querySelectorAll(".bloco-notas-mestre").forEach(bloco => {
            bloco.hidden = !ehMestre;
        });
        if (!ehMestre || !camp) return;
        if (!camp.notasMestre) camp.notasMestre = { painel: "", personagens: "", refugio: "", viagens: "" };
        ["painel", "personagens", "refugio", "viagens"].forEach(aba => {
            const el = document.getElementById(`notas-mestre-${aba}`);
            if (el && document.activeElement !== el) {
                el.value = camp.notasMestre[aba] || "";
            }
        });
    }

    function atualizarControlesPapelTopo() {
        const sess = ns.permissions.obterSessao();
        const ehMestre = sess.role === "mestre";
        document.body.dataset.papel = sess.role;

        const btnM = document.getElementById("btn-papel-mestre");
        const btnJ = document.getElementById("btn-papel-jogador");
        const selPj = document.getElementById("sel-pj-visao-jogador");
        const lockTag = document.getElementById("tag-papel-rede");

        if (btnM) {
            btnM.classList.toggle("ativo", ehMestre);
            btnM.disabled = sess.bloqueadoPorRede;
        }
        if (btnJ) {
            btnJ.classList.toggle("ativo", !ehMestre);
            btnJ.disabled = sess.bloqueadoPorRede;
        }
        if (lockTag) {
            lockTag.hidden = !sess.bloqueadoPorRede;
            lockTag.textContent = ehMestre ? "Mestre (LAN)" : "Jogador (Rede)";
        }

        const camp = obterCampanha();
        if (selPj) {
            selPj.hidden = ehMestre || sess.bloqueadoPorRede || !camp;
            if (!selPj.hidden && camp) {
                const atual = sess.pjVinculadoId || "";
                const elegiveis = camp.personagens.filter(pj => ns.permissions.personagemElegivelParaJogador(pj, camp));
                selPj.innerHTML = '<option value="">(Sem PJ vinculado)</option>';
                elegiveis.forEach(pj => {
                    const o = document.createElement("option");
                    o.value = pj.id;
                    o.textContent = pj.identificacao?.nome || "PJ sem nome";
                    selPj.appendChild(o);
                });
                selPj.value = elegiveis.some(p => p.id === atual) ? atual : "";
            }
        }

        const inpNomeCamp = document.getElementById("input-nome-campanha");
        if (inpNomeCamp) inpNomeCamp.readOnly = !ehMestre;

        renderizarNotasMestre();
    }

    function renderizarPainelGeral() {
        const camp = obterCampanha();
        if (!camp) return;
        document.getElementById("painel-nome-campanha").textContent = camp.nomeCampanha || "Campanha TWD";
        document.getElementById("painel-dia").textContent = ns.relogio
            ? `Dia ${camp.diaAtual} — ${ns.relogio.formatarHora(camp.horaMinutos ?? 480)} (${ns.relogio.formatarPeriodo(camp.horaMinutos ?? 480).rotulo})`
            : `Dia ${camp.diaAtual}`;
        document.getElementById("painel-refugio-nome").textContent = camp.refugio.nome || "Sem nome";
        document.getElementById("painel-refugio-setor").textContent = `${camp.refugio.coordenadaMapa?.mapa === "georgia" ? "Georgia" : "Virginia"} — ${camp.refugio.coordenadaMapa?.setor || "F6"}`;

        const totalPessoas = ns.refugio?.obterTodosSobreviventes
            ? ns.refugio.obterTodosSobreviventes().length
            : (camp.personagens.length + camp.refugio.pnjs.length);
        const naExp = camp.viagens.expedicaoAtual.length;
        document.getElementById("painel-populacao").textContent = `${totalPessoas} (${naExp} em expedição)`;

        const ativos = camp.refugio.projetosAtuais.length;
        const prontos = camp.refugio.projetosAtuais.filter(p => (parseInt(p.diasRestantes, 10) || 0) <= 0).length;
        document.getElementById("painel-projetos").textContent = `${ativos} ativo(s)` + (prontos ? ` • ${prontos} pronto(s)!` : "");

        const rec = camp.refugio.recursos;
        document.getElementById("painel-recursos").textContent = `Rações ${rec.racoes} • Água ${rec.agua} • Comb. ${rec.combustivel} • Mun. ${rec.municao} • Mat. ${rec.materiais}`;

        const listaPjs = document.getElementById("painel-lista-pjs");
        listaPjs.innerHTML = "";
        const pjsPainel = camp.personagens.filter(pj => pj.tipoPersonagem !== "pnj");
        if (pjsPainel.length === 0) {
            listaPjs.innerHTML = '<p class="texto-suave">Nenhum personagem cadastrado ainda.</p>';
        } else {
            const vinc = ns.permissions.obterSessao().pjVinculadoId;
            const ehJog = ns.permissions.ehJogador();
            const ehMestre = ns.permissions.ehMestre();
            pjsPainel.forEach(pj => {
                const c = document.createElement("button");
                c.type = "button";
                c.className = "card-resumo-pj" + (ehJog && pj.id === vinc ? " meu-pj" : "") + (ehMestre && pj.visibilidade === "mestre" ? " item-confidencial" : "");
                const vida = pj.vida.atual ?? 3;
                const exp = camp.viagens.expedicaoAtual.includes(pj.id) ? " (Em Expedição)" : "";
                const meuTag = ehJog && pj.id === vinc ? " (Meu PJ)" : "";
                const ocultoTag = ehMestre && pj.visibilidade === "mestre" ? "[Oculto] " : "";
                const stNome = document.createElement("strong");
                stNome.textContent = `${ocultoTag}${pj.identificacao.nome || "Sem nome"}${meuTag}${exp}`;
                const spVida = document.createElement("span");
                spVida.className = `badge-vida badge-vida-${vida}`;
                spVida.textContent = ESTADOS_VIDA[vida];
                const smEst = document.createElement("small");
                smEst.textContent = `Estresse: ${pj.recursos.estresse || 0}`;
                c.append(stNome, spVida, smEst);
                c.addEventListener("click", () => {
                    ns.personagens.selecionarPj(pj.id);
                    irParaVista("personagens");
                });
                listaPjs.appendChild(c);
            });
        }
    }

    function renderizarTudo() {
        atualizarEspelhoVisaoJogador();
        const camp = obterCampanha();
        if (!camp) return;
        window.TWD?.sincronizarCatalogoDinamico?.(camp.catalogoPersonalizado);
        ns.personagens?.popularCatalogos?.();
        document.getElementById("input-nome-campanha").value = camp.nomeCampanha || "";
        const elTopoDia = document.getElementById("topo-dia-texto");
        if (elTopoDia) elTopoDia.textContent = String(camp.diaAtual || 1);
        const chkCol = document.getElementById("chk-edicao-coletiva");
        if (chkCol) chkCol.checked = Boolean(camp.edicaoColetiva);
        atualizarControlesPapelTopo();
        atualizarBadgesGlobais();
        renderizarPainelGeral();
        ns.personagens.renderizar();
        ns.refugio.renderizar();
        ns.viagem.renderizar();
        ns.escudo?.renderizar();
        ns.imersao?.renderizar();
        ns.campanhaExtra?.renderizar?.();
        publicarParaSegundaTela(camp);
        ns.relogio?.renderizar();
        ns.cenarios?.renderizar();
        ns.mesa?.renderizar();
        atualizarSeletorPjRede();
        ns.tooltips?.hidratar(document);
        ns.icones?.aplicarEstaticos(document);
        ns.icons?.aplicar(document);
        ns.catalogoVisual?.renderizarSeAberto?.();
        if (vistaAtiva === "ajuda") ns.ajuda?.atualizarDiagnostico();
    }

    function notificarAlteracaoGlobal(origem) {
        atualizarBadgesGlobais();
        renderizarPainelGeral();
        if (origem === "personagens") {
            ns.refugio.renderizar();
            ns.viagem.renderizar();
        } else if (origem === "refugio") {
            ns.viagem.renderizar();
        } else if (origem === "viagem") {
            ns.refugio.renderizar();
            ns.personagens.renderizar();
        }
        atualizarSeletorPjRede();
        atualizarControlesPapelTopo();
        ns.imersao?.atualizarVinhetaCritica();
    }

    function ativarSubaba(grupo, alvoId) {
        if (!grupo || !alvoId) return;
        document.querySelectorAll(`.subabas-nav[data-subaba-grupo="${grupo}"] .btn-subaba`).forEach(btn => {
            const ativo = btn.dataset.subabaAlvo === alvoId;
            btn.classList.toggle("ativo", ativo);
            btn.setAttribute("aria-selected", String(ativo));
        });
        document.querySelectorAll(`.subaba-painel[data-subaba-grupo="${grupo}"]`).forEach(painel => {
            painel.hidden = painel.dataset.subabaPainel !== alvoId;
        });
    }

    function inicializarSubabas() {
        document.querySelectorAll(".subabas-nav[data-subaba-grupo]").forEach(nav => {
            const grupo = nav.dataset.subabaGrupo;
            nav.querySelectorAll(".btn-subaba[data-subaba-alvo]").forEach(btn => {
                btn.addEventListener("click", () => ativarSubaba(grupo, btn.dataset.subabaAlvo));
            });
        });

        // Fecha menus <details> dropdown ao clicar fora ou acionar um botão interno
        document.addEventListener("click", (e) => {
            document.querySelectorAll("details.menu-opcoes-topo[open], details.menu-acoes-secundarias[open]").forEach(det => {
                if (!det.contains(e.target)) {
                    det.open = false;
                } else if (e.target.closest("button") && !e.target.closest("summary")) {
                    det.open = false;
                }
            });
        });
    }

    function irParaVista(vistaId) {
        vistaAtiva = vistaId;
        document.querySelectorAll(".aba-principal").forEach(btn => {
            const ativa = btn.dataset.vista === vistaId;
            btn.classList.toggle("ativa", ativa);
            btn.setAttribute("aria-selected", String(ativa));
        });
        document.querySelectorAll(".vista-painel").forEach(p => {
            p.classList.toggle("ativa", p.dataset.vistaPainel === vistaId);
        });
        if (vistaId === "ajuda") {
            ns.ajuda?.atualizarDiagnostico();
        } else if (vistaId === "escudo") {
            ns.escudo?.renderizar();
        }
    }

    function irParaSetorNoMapa(mapaId, setor) {
        irParaVista("viagem");
        ns.viagem.focarSetor(mapaId, setor);
    }

    /* -----------------------------
       Transferência Refúgio -> PJ
    ----------------------------- */

    function abrirModalTransferenciaParaPj(item) {
        const camp = obterCampanha();
        if (!camp) return;
        itemTransferindo = item;
        const modal = document.getElementById("modal-transferencia");
        document.getElementById("transf-item-nome").textContent = item.nome || "Item sem nome";
        const sel = document.getElementById("transf-pj-destino");
        sel.innerHTML = "";
        camp.personagens.forEach(pj => {
            const o = document.createElement("option");
            o.value = pj.id;
            o.textContent = pj.identificacao.nome || "PJ sem nome";
            sel.appendChild(o);
        });
        const maxQ = Math.max(1, parseInt(item.quantidade, 10) || 1);
        const inpQ = document.getElementById("transf-qtd");
        inpQ.value = "1";
        inpQ.max = String(maxQ);
        modal.showModal();
    }

    /* -----------------------------
       Rolador YZE e Lesões d66
    ----------------------------- */

    function abrirRolador({ titulo = "Rolador de Dados", subtitulo = "Rolagem livre", dadosBase = 4, periciaId = null, bonusSugerido = 0, itemBonusNome = null, pjId = null } = {}) {
        const camp = obterCampanha();
        const modal = document.getElementById("modal-dados");
        pjIdRolagem = pjId;
        const pj = pjId ? camp?.personagens.find(p => p.id === pjId) : null;

        document.getElementById("modal-dados-titulo").textContent = titulo;
        document.getElementById("modal-dados-subtitulo").textContent = subtitulo;
        document.getElementById("modal-rolagem-yze").hidden = false;
        document.getElementById("modal-lesao-area").hidden = true;
        document.getElementById("dado-qtd-base").value = Math.max(0, dadosBase);
        document.getElementById("dado-modificador").value = 0;
        document.getElementById("dado-qtd-estresse").value = pj ? (pj.recursos.estresse || 0) : 0;

        const atalhos = document.getElementById("btn-atalhos-mod");
        atalhos.innerHTML = "";
        const addAt = (rot, delta) => {
            const b = document.createElement("button");
            b.type = "button"; b.className = "btn-mini btn-secundario"; b.textContent = rot;
            b.addEventListener("click", () => {
                const i = document.getElementById("dado-modificador");
                i.value = (parseInt(i.value, 10) || 0) + delta;
            });
            atalhos.appendChild(b);
        };
        if (bonusSugerido > 0) addAt(`+${bonusSugerido} ${itemBonusNome || "Item"}`, bonusSugerido);
        addAt(pj?.talentos.selecionados?.includes("Teimoso") ? "+3 Motivação (Teimoso)" : "+2 Motivação", pj?.talentos.selecionados?.includes("Teimoso") ? 3 : 2);
        addAt("+1 Ajuda", 1);

        estadoRolagemAtual = null;
        document.getElementById("btn-forcar-rolagem").disabled = true;
        document.getElementById("btn-forcar-fisico")?.setAttribute("disabled", "disabled");
        document.getElementById("resultado-rolagem-area").innerHTML = '<p class="texto-vazio">Clique em <strong>Rolar Dados</strong> ou mude para <strong>Inserir Resultado Físico</strong>.</p>';
        const resFis = document.getElementById("resultado-fisico-area");
        if (resFis) resFis.innerHTML = "";
        const boxPushFis = document.getElementById("box-push-fisico");
        if (boxPushFis) boxPushFis.hidden = true;
        const alertaLes = document.getElementById("rolador-alerta-lesoes");
        if (alertaLes) {
            const imp = pj?.vida && ns.regras.calcularImpactoLesoes ? ns.regras.calcularImpactoLesoes(pj.vida) : null;
            if (imp && (imp.morto || imp.naoPodeAgir || imp.penalidadeAbs > 0 || imp.temLetalInstavel)) {
                alertaLes.hidden = false;
                if (imp.morto) {
                    alertaLes.textContent = "PERSONAGEM MORTO por Lesão Crítica — não pode realizar ações.";
                } else if (imp.naoPodeAgir) {
                    alertaLes.textContent = "EM COMA (Lesão Crítica 56) — personagem não pode agir.";
                } else {
                    const partes = [];
                    if (imp.penalidadeAbs > 0) partes.push(`Penalidade de ${imp.penalidadeTotal} dado(s) já aplicada na parada`);
                    if (imp.temLetalInstavel) partes.push("Lesão LETAL não estabilizada!");
                    alertaLes.textContent = `Atenção (Lesões Críticas): ${partes.join(" • ")}.`;
                }
            } else {
                alertaLes.hidden = true;
                alertaLes.textContent = "";
            }
        }
        const btnModDig = document.getElementById("btn-rolador-modo-digital");
        const btnModFis = document.getElementById("btn-rolador-modo-fisico");
        const areaDig = document.getElementById("rolador-area-digital");
        const areaFis = document.getElementById("rolador-area-fisico");
        let abrirFisico = false;
        try { abrirFisico = localStorage.getItem("twd-rolador-sempre-fisico") === "1"; } catch (_e) { /* ignore */ }
        const chkFis = document.getElementById("chk-rolador-sempre-fisico");
        if (chkFis) chkFis.checked = abrirFisico;
        if (btnModDig && btnModFis && areaDig && areaFis) {
            btnModDig.classList.toggle("ativo", !abrirFisico);
            btnModFis.classList.toggle("ativo", abrirFisico);
            areaDig.hidden = abrirFisico;
            areaFis.hidden = !abrirFisico;
        }
        modal.showModal();
        ns.mesa?.iniciarRolagemAtiva?.(pjId, titulo);
    }

    const podeAfetarPjRolagem = () => !pjIdRolagem || podeEditarEntidade("personagem", pjIdRolagem);

    function renderizarResultadoYZE(res) {
        const area = document.getElementById("resultado-rolagem-area");
        area.innerHTML = "";
        const mkGrp = (tit, vals, est) => {
            if (!vals.length) return;
            const d = document.createElement("div");
            d.className = "grupo-dados-visual";
            d.innerHTML = `<div class="grupo-dados-titulo">${tit}</div>`;
            const g = document.createElement("div");
            g.className = "grade-dados";
            vals.forEach(v => {
                const sp = document.createElement("span");
                sp.className = "dado-chip " + (est ? "dado-estresse" : "dado-base") + (v === 6 ? " dado-sucesso" : "") + (est && v === 1 ? " dado-errante" : "");
                if (v === 6) {
                    sp.append(ns.icones.criar("dado-sucesso"), document.createTextNode("6"));
                } else if (est && v === 1) {
                    sp.append(ns.icones.criar("dado-errante"), document.createTextNode("1"));
                } else {
                    sp.textContent = String(v);
                }
                g.appendChild(sp);
            });
            d.appendChild(g);
            area.appendChild(d);
        };
        mkGrp("Dados Base", res.baseResultados, false);
        mkGrp("Dados de Estresse", res.estresseResultados, true);

        const r = document.createElement("div");
        r.className = "resumo-rolagem";
        r.innerHTML = res.sucessos > 0
            ? `<div class="resumo-sucesso">SUCESSO! ${res.sucessos} acerto(s).</div>`
            : `<div class="resumo-falha">FALHA — nenhum 6.</div>`;
        if (res.rolouErrante) r.innerHTML += `<div class="alerta-errante">${res.errantes} ERRANTE(S)! Pânico / Fazer Besteira — não é possível forçar.</div>`;
        area.appendChild(r);
        document.getElementById("btn-forcar-rolagem").disabled = !(res.podeForcar && podeAfetarPjRolagem());
    }

    function abrirRolagemLesaoD66(pjId) {
        const camp = obterCampanha();
        const pj = camp?.personagens.find(p => p.id === pjId);
        const nove = Boolean(pj?.talentos.selecionados?.includes("Nove Vidas"));
        const res = ns.regras.rolarLesaoCriticaD66(nove);

        const modal = document.getElementById("modal-dados");
        document.getElementById("modal-dados-titulo").textContent = "Lesão Crítica (d66)";
        document.getElementById("modal-dados-subtitulo").textContent = `Dados: ${res.dado1} e ${res.dado2}`;
        document.getElementById("modal-rolagem-yze").hidden = true;
        const area = document.getElementById("modal-lesao-area");
        area.hidden = false;
        area.innerHTML = "";

        const mk = (les) => {
            const c = document.createElement("div");
            c.className = "cartao-lesao";
            c.innerHTML = `<strong>${les.codigo} — ${les.nome}</strong><div>Penalidade: ${les.penalidade} • Letal: ${les.letal ? "Sim" : "Não"} • Limite: ${les.limite}</div>`;
            if (!pjId || podeEditarEntidade("personagem", pjId)) {
                const b = document.createElement("button");
                b.type = "button"; b.className = "btn-mini"; b.textContent = `Registrar ${les.codigo}`;
                b.addEventListener("click", () => {
                    if (pj && podeEditarEntidade("personagem", pj.id)) {
                        if (ns.personagens.aplicarLesaoCriticaAoPj) {
                            ns.personagens.aplicarLesaoCriticaAoPj(pj.id, les);
                        } else {
                            const linha = `[d66 ${les.codigo}] ${les.nome} (${les.penalidade})`;
                            pj.vida.lesoes = pj.vida.lesoes.trim() ? `${pj.vida.lesoes.trim()}\n${linha}` : linha;
                            pj.vida.atual = 0;
                            emitirPatch("personagem", pj.id, "vida", pj.vida);
                            agendarSalvamento({ imediato: true });
                            ns.personagens.renderizar();
                            ns.refugio.renderizar();
                        }
                    }
                    modal.close();
                });
                c.appendChild(b);
            }
            area.appendChild(c);
        };
        mk(res.principal);
        if (res.alternativa) mk(res.alternativa);
        modal.showModal();
    }

    /* -----------------------------
       Menu de Opções de Conexão + Sala de Espera
    ----------------------------- */

    function atualizarSeletorPjRede() {
        const camp = obterCampanha();
        if (!camp) return;
        const elegiveis = camp.personagens.filter(pj => ns.permissions.personagemElegivelParaJogador(pj, camp));
        ["peer-pj-controlado", "curto-pj-solicitado"].forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const atual = sel.value;
            sel.innerHTML = '<option value="">(Apenas visualizar)</option>';
            elegiveis.forEach(pj => {
                const o = document.createElement("option");
                o.value = pj.id;
                o.textContent = pj.identificacao.nome || "PJ sem nome";
                sel.appendChild(o);
            });
            if (atual && elegiveis.some(p => p.id === atual)) sel.value = atual;
        });
    }

    function atualizarBannerRede(mensagem, nivel = "info") {
        const banner = document.getElementById("rede-status-banner");
        if (!banner) return;
        if (!mensagem) {
            banner.hidden = true;
            banner.textContent = "";
            return;
        }
        banner.hidden = false;
        banner.className = `rede-status-banner ${nivel}`;
        banner.textContent = mensagem;
    }

    const selecoesPendentesEspera = new Map();

    function preencherOpcoesPjSelect(sel, camp, pjSelecionado = "", rotuloVazio = "(Apenas visualizar)") {
        sel.innerHTML = "";
        const optVazio = document.createElement("option");
        optVazio.value = "";
        optVazio.textContent = rotuloVazio;
        sel.appendChild(optVazio);
        const trancarPnjs = camp?.trancarSelecaoPnjs !== false;
        (camp?.personagens || []).forEach(pj => {
            const opt = document.createElement("option");
            opt.value = pj.id;
            const nome = pj.identificacao?.nome || "PJ sem nome";
            const trancado = Boolean(pj.selecaoBloqueada) || (pj.tipoPersonagem === "pnj" && trancarPnjs);
            if (trancado) {
                opt.disabled = true;
                opt.textContent = `[Trancado${pj.tipoPersonagem === "pnj" ? " / PNJ" : ""}] ${nome}`;
            } else if (pj.visibilidade === "mestre") {
                opt.textContent = `[Oculto — revela ao vincular] ${nome}`;
            } else {
                opt.textContent = nome;
            }
            sel.appendChild(opt);
        });
        const alvoObj = (camp?.personagens || []).find(p => p.id === pjSelecionado);
        sel.value = (alvoObj && !alvoObj.selecaoBloqueada) ? pjSelecionado : "";
    }

    function renderizarSalaEsperaUI(resumo) {
        const listaEspera = resumo.salaEspera || [];
        const listaJogs = resumo.jogadores || [];
        const ehMestre = ns.permissions.ehMestre();

        const btnTopo = document.getElementById("btn-sala-espera-topo");
        if (btnTopo) {
            btnTopo.hidden = !(ehMestre && listaEspera.length > 0);
            btnTopo.textContent = `Sala de Espera (${listaEspera.length})`;
        }

        const camp = obterCampanhaMestreCompleta() || obterCampanha();

        ["lan-sala-espera", "curto-sala-espera"].forEach(ulId => {
            const ul = document.getElementById(ulId);
            if (!ul) return;
            ul.innerHTML = "";
            if (listaEspera.length === 0) {
                ul.innerHTML = '<li class="texto-suave">Ninguém aguardando aprovação.</li>';
                return;
            }
            listaEspera.forEach(p => {
                const li = document.createElement("li");
                li.className = "item-sala-espera";
                const nomeSpan = document.createElement("strong");
                nomeSpan.textContent = p.nome;

                const sel = document.createElement("select");
                sel.className = "sel-pj-espera";
                const pjPre = selecoesPendentesEspera.has(p.playerId)
                    ? selecoesPendentesEspera.get(p.playerId)
                    : (p.pjSolicitadoId || "");
                preencherOpcoesPjSelect(sel, camp, pjPre);
                sel.addEventListener("change", () => {
                    selecoesPendentesEspera.set(p.playerId, sel.value);
                });

                const btnOk = document.createElement("button");
                btnOk.type = "button";
                btnOk.className = "btn-mini btn-refugio";
                btnOk.textContent = "Aprovar";
                btnOk.addEventListener("click", () => {
                    const pjEscolhido = sel.value;
                    if (pjEscolhido && camp?.personagens) {
                        const pjObj = camp.personagens.find(x => x.id === pjEscolhido);
                        if (pjObj && pjObj.visibilidade === "mestre") {
                            pjObj.visibilidade = "todos";
                            agendarSalvamento();
                        }
                    }
                    selecoesPendentesEspera.delete(p.playerId);
                    ns.syncManager.aprovarJogador(p.playerId, pjEscolhido);
                    renderizarTudo();
                    definirStatus(`${p.nome} aprovado na mesa!`);
                });

                const btnNo = document.createElement("button");
                btnNo.type = "button";
                btnNo.className = "btn-mini btn-perigo";
                btnNo.textContent = "Recusar";
                btnNo.addEventListener("click", () => {
                    selecoesPendentesEspera.delete(p.playerId);
                    ns.syncManager.recusarJogador(p.playerId);
                });

                li.append(nomeSpan, sel, btnOk, btnNo);
                ul.appendChild(li);
            });
        });

        ["lan-lista-jogadores", "curto-lista-jogadores"].forEach(ulId => {
            const ul = document.getElementById(ulId);
            if (!ul) return;
            ul.innerHTML = "";
            if (listaJogs.length === 0) {
                ul.innerHTML = '<li class="texto-suave">Nenhum jogador conectado ainda.</li>';
                return;
            }
            listaJogs.forEach(j => {
                const li = document.createElement("li");
                li.className = "item-sala-espera";
                const span = document.createElement("span");
                span.textContent = `${j.nome} [${j.conectado ? "online" : "reconectando"}]`;

                const pjAtualNome = camp?.personagens?.find(x => x.id === j.pjVinculadoId)?.identificacao?.nome || "Visualizador";
                if (ehMestre) {
                    const selPj = document.createElement("select");
                    selPj.className = "sel-pj-espera";
                    selPj.setAttribute("aria-label", `Personagem de ${j.nome}`);
                    preencherOpcoesPjSelect(selPj, camp, j.pjVinculadoId || "", "(Visualizador)");
                    selPj.addEventListener("change", () => {
                        if (selPj.value && camp?.personagens) {
                            const pjObj = camp.personagens.find(x => x.id === selPj.value);
                            if (pjObj && pjObj.visibilidade === "mestre") {
                                pjObj.visibilidade = "todos";
                                agendarSalvamento();
                            }
                        }
                        ns.syncManager.vincularPjJogador(j.playerId, selPj.value);
                        renderizarTudo();
                        const novoNome = camp?.personagens?.find(x => x.id === selPj.value)?.identificacao?.nome || "Visualizador";
                        definirStatus(`PJ de ${j.nome} alterado para ${novoNome}!`);
                    });
                    const btnKick = document.createElement("button");
                    btnKick.type = "button";
                    btnKick.className = "btn-mini btn-perigo";
                    btnKick.textContent = "Remover";
                    btnKick.addEventListener("click", () => ns.syncManager.removerJogador(j.playerId));
                    li.append(span, selPj, btnKick);
                } else {
                    span.textContent += ` — ${pjAtualNome}`;
                    li.appendChild(span);
                }
                ul.appendChild(li);
            });
        });
    }

    function renderizarEstadoModos(resumo) {
        const badge = document.getElementById("status-rede-badge");
        if (badge) {
            if (resumo.modoAtivo === "solo" || resumo.status === "offline") {
                badge.textContent = resumo.modoAtivo === "solo" ? "Solo / Offline" : "Offline";
                badge.className = "badge-rede offline";
            } else if (resumo.status === "reconectando" || resumo.status === "conectando") {
                badge.textContent = resumo.status === "reconectando" ? "Reconectando..." : "Conectando...";
                badge.className = "badge-rede peer-erro";
            } else if (resumo.status === "aguardando") {
                badge.textContent = "Sala de Espera";
                badge.className = "badge-rede peer-ok";
            } else if (ns.permissions.ehMestre()) {
                badge.textContent = `Mestre (${resumo.conectados})`;
                badge.className = "badge-rede host";
            } else {
                badge.textContent = "Conectado";
                badge.className = "badge-rede peer-ok";
            }
        }

        // Seleciona visualmente o card do modo ativo no menu
        document.querySelectorAll(".card-modo-conexao").forEach(btn => {
            btn.classList.toggle("ativo", btn.dataset.modoConexao === resumo.modoAtivo);
        });
        document.querySelectorAll(".painel-modo-conexao").forEach(p => {
            p.hidden = p.dataset.painelModo !== resumo.modoAtivo;
        });

        // Preenche URL / QR do Servidor LAN
        if (resumo.modoAtivo === "lan") {
            const url = resumo.lanInfo?.urlJogadores || `${window.location.origin}/?entrar=lan`;
            const inpUrl = document.getElementById("lan-url-jogadores");
            const qrBox = document.getElementById("lan-qr-code");
            if (inpUrl) inpUrl.value = url;
            if (qrBox && url && qrBox.dataset.ultimoUrl !== url) {
                qrBox.dataset.ultimoUrl = url;
                qrBox.innerHTML = ns.signaling.gerarQRCodeSVG(url, 190);
            }
        }

        // Preenche Código Curto / QR
        if (resumo.modoAtivo === "webrtc-curto" && resumo.codigoSala) {
            const urlCurto = `${window.location.origin}${window.location.pathname}?sala=${resumo.codigoSala}`;
            const elCod = document.getElementById("curto-codigo-exibir");
            const qrCurto = document.getElementById("curto-qr-code");
            if (elCod) elCod.textContent = resumo.codigoSala;
            if (qrCurto && qrCurto.dataset.ultimoCod !== resumo.codigoSala) {
                qrCurto.dataset.ultimoCod = resumo.codigoSala;
                qrCurto.innerHTML = ns.signaling.gerarQRCodeSVG(urlCurto, 180);
            }
        }

        // Lista peers do modo WebRTC Manual
        const listaManual = document.getElementById("host-lista-peers");
        if (listaManual && resumo.rtcManual) {
            listaManual.innerHTML = "";
            if (resumo.rtcManual.peers.length === 0) {
                listaManual.innerHTML = '<li class="texto-suave">Nenhum jogador conectado ainda.</li>';
            } else {
                const camp = obterCampanha();
                resumo.rtcManual.peers.forEach(p => {
                    const li = document.createElement("li");
                    const pjNome = camp?.personagens.find(x => x.id === p.pjControladoId)?.identificacao?.nome || "Sem PJ";
                    li.textContent = `${p.nome} [${p.estado}] — ${pjNome} `;
                    const b = document.createElement("button");
                    b.type = "button"; b.className = "btn-mini btn-perigo"; b.textContent = "Desconectar";
                    b.addEventListener("click", () => ns.webrtc.hostRemoverPeer(p.peerId));
                    li.appendChild(b);
                    listaManual.appendChild(li);
                });
            }
        }

        if (resumo.mensagem) {
            const nivel = resumo.status === "conectado" ? "sucesso" : (resumo.status === "reconectando" || resumo.status === "aguardando" ? "aguardando" : (resumo.status === "erro" ? "erro" : "info"));
            atualizarBannerRede(resumo.mensagem, nivel);
        }

        renderizarSalaEsperaUI(resumo);
        atualizarControlesPapelTopo();
        if (vistaAtiva === "ajuda") ns.ajuda?.atualizarDiagnostico();
    }

    function abrirModalLobbyJogador({ titulo = "Entrar na Mesa", modo = "lan", codigoSala = "", pjs = [] } = {}) {
        const modal = document.getElementById("modal-sala-espera-jogador");
        if (!modal) return;
        document.getElementById("lobby-titulo").textContent = titulo;
        document.getElementById("lobby-nome-jogador").value = ns.permissions.obterSessao().nomeJogador || "";
        const sel = document.getElementById("lobby-pj-solicitado");
        sel.innerHTML = '<option value="">(Decidir com o Mestre / Apenas visualizar)</option>';
        pjs.forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = p.nome || "PJ sem nome";
            sel.appendChild(o);
        });
        document.getElementById("lobby-status-texto").textContent = "";
        document.getElementById("btn-lobby-pedir-entrada").disabled = false;
        modal.dataset.modoLobby = modo;
        modal.dataset.codigoSala = codigoSala;
        if (!modal.open) modal.showModal();
    }

    function reconciliarOfertasRespondidasNoMestre() {
        if (!ns.permissions.ehMestre() || !campanhaMestreLocal) return;
        if (!Array.isArray(campanhaMestreLocal.ofertasItensPendentes) || campanhaMestreLocal.ofertasItensPendentes.length === 0) return;

        const mapaResp = new Map();
        (campanhaMestreLocal.personagens || []).forEach(pj => {
            (pj.ultimasOfertasRespondidas || []).forEach(r => {
                if (r && r.id) mapaResp.set(String(r.id), r);
            });
        });
        if (mapaResp.size === 0) return;

        let alterou = false;
        const restantes = [];
        campanhaMestreLocal.ofertasItensPendentes.forEach(ofr => {
            const resp = ofr && ofr.id ? mapaResp.get(String(ofr.id)) : null;
            if (!resp) {
                restantes.push(ofr);
                return;
            }
            alterou = true;
            if (!resp.aceito && ofr.origemTipo === "jogador" && ofr.remetentePjId) {
                ns.personagens.adicionarItemAoPj(ofr.remetentePjId, { ...(ofr.item || {}), _ofertaId: `${ofr.id}-devolvido` });
            }
            ns.imersao?.registrarLog(
                "item",
                resp.aceito
                    ? `${ofr.destinatarioNome || "Jogador"} aceitou "${ofr.item?.nome}".`
                    : `${ofr.destinatarioNome || "Jogador"} recusou "${ofr.item?.nome}".`,
                { destaque: Boolean(resp.aceito) }
            );
        });
        if (alterou) {
            campanhaMestreLocal.ofertasItensPendentes = restantes;
            emitirPatch("campanha", "", "ofertasItensPendentes", campanhaMestreLocal.ofertasItensPendentes);
            agendarSalvamento();
        }
    }

    function aplicarEfeitosPatchUI(patch) {
        const camp = obterCampanha();
        if (patch.entidade === "viagens" && camp && Array.isArray(camp.viagens?.expedicaoAtual)) {
            camp.personagens.forEach(p => {
                p.statusExpedicao = camp.viagens.expedicaoAtual.includes(p.id);
            });
        }
        const corpoPj = document.getElementById("pj-ficha-corpo");
        const editandoFichaAtiva = Boolean(corpoPj && !corpoPj.hidden && corpoPj.contains(document.activeElement));
        const atualizarPjs = (usarResumo) => {
            if (usarResumo && ns.personagens.atualizarResumosSemResetarFicha) {
                ns.personagens.atualizarResumosSemResetarFicha();
            } else {
                ns.personagens.renderizar();
            }
        };
        if (patch.entidade === "personagem") {
            reconciliarOfertasRespondidasNoMestre();
            atualizarPjs(editandoFichaAtiva && Boolean(patch.id) && patch.id !== ns.personagens.obterPjAtivoId());
            ns.refugio.renderizar();
            ns.viagem.renderizar();
            ns.escudo?.renderizar();
            ns.imersao?.renderizar();
            ns.mesa?.renderizar();
        } else if (patch.entidade === "refugio") {
            ns.refugio.renderizar();
            ns.viagem.renderizar();
            atualizarPjs(editandoFichaAtiva);
            ns.imersao?.renderizar();
            ns.mesa?.renderizar();
        } else if (patch.entidade === "viagens") {
            ns.viagem.renderizar();
            ns.refugio.renderizar();
            atualizarPjs(editandoFichaAtiva);
            ns.imersao?.renderizar();
            ns.mesa?.renderizar();
        } else if (patch.entidade === "campanha" && ["horaMinutos", "diaAtual", "timerProporcional"].includes(patch.caminho)) {
            ns.relogio?.renderizar();
        } else if (patch.entidade === "campanha" && ["spotlight", "ambienciaSonora", "cenariosSetores", "presetsCena"].includes(patch.caminho)) {
            ns.cenarios?.renderizar();
            if (patch.caminho === "cenariosSetores") ns.viagem?.renderizar();
        } else if (patch.entidade === "campanha" && ["sinalizadoresMesa", "solicitacoesTeste", "rolagensAtivas", "muralGrupo", "anotacoesPnjs", "encontrosEmCena"].includes(patch.caminho)) {
            ns.mesa?.renderizar();
        } else {
            renderizarTudo();
        }
        atualizarBadgesGlobais();
        renderizarPainelGeral();
    }

    function inicializarRedeEConexoes() {
        ns.syncManager.configurar({
            obterCampanhaMestre: () => campanhaMestreLocal,
            aplicarFullSyncRecebido: (novaCamp, { origem } = {}) => {
                const norm = ns.db.normalizarCampanha(novaCamp);
                if (ehClienteRede()) {
                    // Mantém exclusivamente o payload sanitizado recebido da rede!
                    campanhaMestreLocal = null;
                    campanhaVisao = ns.permissions.sanitizarEstadoParaJogador(
                        norm,
                        ns.permissions.obterSessao().pjVinculadoId,
                        ns.permissions.obterSessao().playerId
                    );
                } else {
                    campanhaMestreLocal = norm;
                    agendarSalvamento();
                }
                renderizarTudo();
                definirStatus(origem === "lan-disco" ? "Campanha carregada do servidor LAN!" : "Campanha sincronizada!");
            },
            aplicarPatchRecebido: (patch) => {
                if (ehClienteRede()) {
                    if (!campanhaVisao) return;
                    if (ns.webrtc.aplicarPatchNoEstado(campanhaVisao, patch)) {
                        // Nunca mantém notasMestre se algo chegar indevidamente
                        delete campanhaVisao.notasMestre;
                    }
                } else {
                    if (!campanhaMestreLocal) return;
                    if (ns.permissions.ehMestre() && patch.remetente && patch.remetente !== ns.permissions.obterSessao().playerId) {
                        ns.permissions.mesclarPatchSeguroDoJogador(campanhaMestreLocal, patch, {});
                    } else {
                        ns.webrtc.aplicarPatchNoEstado(campanhaMestreLocal, patch);
                    }
                    agendarSalvamento();
                    atualizarEspelhoVisaoJogador();
                }

                aplicarEfeitosPatchUI(patch);
                definirStatus(`Atualizado via rede (${patch.entidade}).`);
            },
            onTimerTick: (msg) => ns.relogio?.aoReceberTimerTick?.(msg),
            onTimerFinished: (msg) => ns.relogio?.aoFinalizarTimer?.(msg),
            onEstadoMudou: (resumo) => renderizarEstadoModos(resumo),
            onLobbyInfo: (msg) => {
                if (ns.permissions.ehJogador() && !ns.lanWs.obterEstado().aprovadoNaMesa) {
                    abrirModalLobbyJogador({
                        titulo: `Entrar em "${msg.nomeCampanha || "Campanha TWD"}"`,
                        modo: "lan",
                        pjs: msg.pjsDisponiveis || []
                    });
                }
            },
            onJoinWaiting: () => {
                const st = document.getElementById("lobby-status-texto");
                if (st) st.textContent = "Pedido enviado! Aguardando aprovação do Mestre...";
                const btn = document.getElementById("btn-lobby-pedir-entrada");
                if (btn) btn.disabled = true;
            },
            onJoinApproved: () => {
                const modal = document.getElementById("modal-sala-espera-jogador");
                if (modal?.open) modal.close();
                document.getElementById("modal-rede")?.close();
                definirStatus("Entrada aprovada pelo Mestre!");
            },
            onNotice: (msg) => {
                definirStatus(msg.mensagem || "Aviso do servidor.");
                ns.diagnostico.registrar("info", msg.mensagem || "Aviso");
                atualizarBannerRede(msg.mensagem || "", "aguardando");
            },
            onErro: (msg) => {
                ns.diagnostico.registrar("aviso", msg);
                definirStatus(`${msg}`);
                atualizarBannerRede(`${msg}`, "erro");
            }
        });

        // Configura WebRTC Offline (Modo 3)
        ns.webrtc.configurar({
            obterCampanha: () => obterCampanha(),
            salvarLocal: () => agendarSalvamento(),
            onStatus: () => renderizarEstadoModos(ns.syncManager.obterResumo()),
            onPeersMudaram: () => renderizarEstadoModos(ns.syncManager.obterResumo()),
            onNotice: (msg) => {
                definirStatus(msg.mensagem || "Aviso do servidor.");
                ns.diagnostico.registrar("info", msg.mensagem || "Aviso");
                atualizarBannerRede(msg.mensagem || "", "aguardando");
            },
            onErro: (msg) => {
                ns.diagnostico.registrar("erro", `[RTC-Manual] ${msg}`);
                definirStatus(`${msg}`);
                atualizarBannerRede(`${msg}`, "erro");
            },
            onEventoConexao: ({ tipo, mensagem, nivel }) => {
                atualizarBannerRede(mensagem, nivel || "info");
                ns.diagnostico.registrar("rede", `[RTC-Manual] ${mensagem}`);
                if (tipo === "canal_aberto") {
                    const etapa = document.getElementById("host-etapa-resposta");
                    if (etapa) etapa.hidden = true;
                }
            },
            onFullSync: (novaCamp, msg) => {
                ns.permissions.definirBloqueioRede(true, "jogador");
                if (msg && msg.pjVinculadoId !== undefined) {
                    ns.permissions.definirPjVinculado(msg.pjVinculadoId || "");
                }
                campanhaMestreLocal = null;
                campanhaVisao = novaCamp;
                delete campanhaVisao.notasMestre;
                renderizarTudo();
                definirStatus("Campanha sincronizada via WebRTC Offline!");
            },
            onPatch: (patch) => {
                if (ns.permissions.ehMestre()) agendarSalvamento();
                aplicarEfeitosPatchUI(patch);
            }
        });

        // Seletor de modos no menu
        document.querySelectorAll(".card-modo-conexao").forEach(btn => {
            btn.addEventListener("click", async () => {
                const modo = btn.dataset.modoConexao;
                ns.syncManager.definirModo(modo);
                if (modo === "lan") {
                    const ok = await ns.lanWs.conectar(ns.permissions.ehMestre() ? "gm" : "player");
                    if (!ok) {
                        atualizarBannerRede("Servidor LAN não encontrado neste endereço. Execute iniciar-mesa-lan.bat (porta 3000) ou escolha outro modo.", "erro");
                    }
                }
            });
        });

        document.getElementById("btn-abrir-rede")?.addEventListener("click", () => {
            atualizarSeletorPjRede();
            renderizarEstadoModos(ns.syncManager.obterResumo());
            document.getElementById("modal-rede").showModal();
        });
        document.getElementById("btn-sala-espera-topo")?.addEventListener("click", () => {
            renderizarEstadoModos(ns.syncManager.obterResumo());
            document.getElementById("modal-rede").showModal();
        });

        // Modo 1 (LAN) botões
        document.getElementById("btn-lan-copiar-url")?.addEventListener("click", async () => {
            const url = document.getElementById("lan-url-jogadores")?.value || "";
            if (!url) return;
            await ns.diagnostico.copiarTextoSeguro(url);
            definirStatus("Link LAN copiado!");
        });
        document.getElementById("btn-lan-conectar-mestre")?.addEventListener("click", async () => {
            ns.syncManager.definirModo("lan");
            ns.permissions.definirBloqueioRede(true, "mestre");
            await ns.lanWs.conectar("gm");
        });
        document.getElementById("btn-lan-entrar-jogador")?.addEventListener("click", async () => {
            ns.syncManager.definirModo("lan");
            ns.permissions.definirBloqueioRede(true, "jogador");
            await ns.lanWs.conectar("player");
        });
        document.getElementById("btn-lan-reenviar-sync")?.addEventListener("click", () => {
            ns.syncManager.transmitirFullSync(campanhaMestreLocal);
            definirStatus("FULL_SYNC sanitizado reenviado!");
        });

        // Modal Sala de Espera (Jogador)
        document.getElementById("btn-lobby-pedir-entrada")?.addEventListener("click", async () => {
            const modal = document.getElementById("modal-sala-espera-jogador");
            const nome = document.getElementById("lobby-nome-jogador").value.trim() || "Jogador";
            const pjSol = document.getElementById("lobby-pj-solicitado").value;
            ns.permissions.definirNomeJogador(nome);
            if (modal.dataset.modoLobby === "webrtc-curto") {
                const cod = modal.dataset.codigoSala || document.getElementById("curto-input-codigo")?.value || "";
                document.getElementById("lobby-status-texto").textContent = "Conectando via WebRTC...";
                const res = await ns.webrtcCurto.entrarSalaPlayer({ codigo: cod, nome, pjSolicitadoId: pjSol });
                if (!res.ok) {
                    document.getElementById("lobby-status-texto").textContent = `${res.erro}`;
                }
            } else {
                ns.lanWs.pedirEntrada({ nome, pjSolicitadoId: pjSol });
            }
        });

        // Modo 2 (WebRTC Código Curto)
        document.getElementById("btn-curto-abrir-sala")?.addEventListener("click", async () => {
            const btn = document.getElementById("btn-curto-abrir-sala");
            btn.disabled = true;
            btn.textContent = "Abrindo sala...";
            const res = await ns.webrtcCurto.abrirSalaHost();
            btn.disabled = false;
            btn.textContent = "Abrir Sala com Código Curto";
            if (res.ok) {
                ns.permissions.definirBloqueioRede(true, "mestre");
                document.getElementById("curto-host-info").hidden = false;
            } else {
                atualizarBannerRede(`${res.erro}`, "erro");
            }
        });
        document.getElementById("btn-curto-copiar-codigo")?.addEventListener("click", async () => {
            const cod = document.getElementById("curto-codigo-exibir")?.textContent || "";
            if (!cod) return;
            await ns.diagnostico.copiarTextoSeguro(cod);
            definirStatus(`Código ${cod} copiado!`);
        });
        document.getElementById("btn-curto-entrar")?.addEventListener("click", async () => {
            const cod = document.getElementById("curto-input-codigo")?.value || "";
            const nome = document.getElementById("curto-nome-jogador")?.value.trim() || "Jogador";
            const pjSol = document.getElementById("curto-pj-solicitado")?.value || "";
            ns.permissions.definirNomeJogador(nome);
            ns.permissions.definirBloqueioRede(true, "jogador");
            const res = await ns.webrtcCurto.entrarSalaPlayer({ codigo: cod, nome, pjSolicitadoId: pjSol });
            if (!res.ok) {
                ns.permissions.definirBloqueioRede(false);
                atualizarBannerRede(`${res.erro}`, "erro");
            }
        });

        // Modo 3 (WebRTC Manual)
        document.getElementById("chk-edicao-coletiva")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre() || !campanhaMestreLocal) return;
            campanhaMestreLocal.edicaoColetiva = e.target.checked;
            emitirPatch("campanha", "", "edicaoColetiva", campanhaMestreLocal.edicaoColetiva);
            agendarSalvamento();
        });

        document.getElementById("btn-host-gerar-oferta")?.addEventListener("click", async () => {
            ns.syncManager.definirModo("webrtc-offline");
            const btn = document.getElementById("btn-host-gerar-oferta");
            btn.disabled = true;
            btn.textContent = "Coletando ICE...";
            try {
                const usarStun = Boolean(document.getElementById("chk-usar-stun")?.checked);
                const ipsVal = (document.getElementById("host-ip-local")?.value || "").trim();
                const ipsExtras = ipsVal ? ipsVal.split(/[\s,;]+/).filter(Boolean) : [];
                const { peerId, codigoOferta } = await ns.webrtc.iniciarHostCriarOferta({
                    usarStun,
                    nomeCampanha: campanhaMestreLocal?.nomeCampanha || "",
                    ipsExtras
                });
                ns.permissions.definirBloqueioRede(true, "mestre");
                peerPendenteId = peerId;
                document.getElementById("host-codigo-oferta").value = codigoOferta;
                document.getElementById("host-qr-oferta").innerHTML = ns.signaling.gerarQRCodeSVG(codigoOferta, 200);
                document.getElementById("host-etapa-resposta").hidden = false;
            } catch (err) {
                atualizarBannerRede(`Erro ao gerar oferta: ${err.message}`, "erro");
            } finally {
                btn.disabled = false;
                btn.textContent = "+ Conectar Jogador (Gerar Oferta)";
            }
        });

        document.getElementById("btn-host-copiar-oferta")?.addEventListener("click", async () => {
            const txt = document.getElementById("host-codigo-oferta").value;
            if (!txt) return;
            await ns.diagnostico.copiarTextoSeguro(txt);
            definirStatus("Código de oferta copiado!");
        });

        document.getElementById("btn-host-aceitar-resposta")?.addEventListener("click", async () => {
            try {
                const cod = document.getElementById("host-codigo-resposta").value.trim();
                await ns.webrtc.hostFinalizarPareamento(peerPendenteId, cod);
                document.getElementById("host-codigo-resposta").value = "";
            } catch (err) {
                atualizarBannerRede(`Erro ao aceitar resposta: ${err.message}`, "erro");
            }
        });

        document.getElementById("btn-host-reenviar-sync")?.addEventListener("click", () => {
            ns.webrtc.transmitirFullSync();
            definirStatus("FULL_SYNC sanitizado reenviado!");
        });

        document.getElementById("btn-peer-gerar-resposta")?.addEventListener("click", async () => {
            ns.syncManager.definirModo("webrtc-offline");
            const btn = document.getElementById("btn-peer-gerar-resposta");
            btn.disabled = true;
            btn.textContent = "Coletando ICE...";
            try {
                const oferta = document.getElementById("peer-codigo-oferta").value.trim();
                const nomeJogador = document.getElementById("peer-nome-jogador").value.trim() || "Jogador";
                const pjId = document.getElementById("peer-pj-controlado").value;
                const usarStun = Boolean(document.getElementById("chk-usar-stun")?.checked);
                const { codigoResposta } = await ns.webrtc.aceitarOfertaGerarResposta(oferta, {
                    nomeJogador, pjId, usarStun
                });
                ns.permissions.definirNomeJogador(nomeJogador);
                ns.permissions.definirPjVinculado(pjId);
                ns.permissions.definirBloqueioRede(true, "jogador");
                document.getElementById("peer-codigo-resposta").value = codigoResposta;
                document.getElementById("peer-qr-resposta").innerHTML = ns.signaling.gerarQRCodeSVG(codigoResposta, 200);
                document.getElementById("peer-etapa-resposta").hidden = false;
            } catch (err) {
                atualizarBannerRede(`Erro ao gerar resposta: ${err.message}`, "erro");
            } finally {
                btn.disabled = false;
                btn.textContent = "Gerar Resposta";
            }
        });

        document.getElementById("btn-peer-copiar-resposta")?.addEventListener("click", async () => {
            const txt = document.getElementById("peer-codigo-resposta").value;
            if (!txt) return;
            await ns.diagnostico.copiarTextoSeguro(txt);
            definirStatus("Código de resposta copiado!");
        });

        document.getElementById("peer-pj-controlado")?.addEventListener("change", (e) => {
            if (ns.syncManager.obterResumo().modoAtivo === "webrtc-offline") {
                ns.permissions.definirPjVinculado(e.target.value);
                ns.webrtc.atualizarPjControlado(e.target.value);
                ns.personagens.renderizar();
            }
        });

        document.getElementById("btn-rede-desconectar")?.addEventListener("click", () => {
            ns.syncManager.desconectarAtivos({ manterModo: false });
            atualizarBannerRede("Desconectado — operando em Modo Solo / Offline.", "info");
            definirStatus("Modo Solo / Offline.");
            renderizarTudo();
        });
    }

    /* -----------------------------
       Impressão Seletiva A4
    ----------------------------- */

    function imprimirModulo(modo) {
        document.body.dataset.modoImpressao = modo;
        document.getElementById("modal-impressao").close();
        setTimeout(() => { window.print(); }, 80);
    }

    /* -----------------------------
       Eventos Globais
    ----------------------------- */

    function vincularEventosGlobais() {
        document.querySelectorAll(".aba-principal").forEach(btn => {
            btn.addEventListener("click", () => irParaVista(btn.dataset.vista));
        });

        // Seletor rápido de Papel (Mestre / Jogador) no topo (em Solo)
        document.getElementById("btn-papel-mestre")?.addEventListener("click", () => {
            if (ns.permissions.definirPapel("mestre")) {
                renderizarTudo();
                definirStatus("Visão do Mestre ativada.");
            }
        });
        document.getElementById("btn-papel-jogador")?.addEventListener("click", () => {
            if (ns.permissions.definirPapel("jogador")) {
                renderizarTudo();
                definirStatus("Pré-visualização da Visão do Jogador (dados confidenciais removidos).");
            }
        });
        document.getElementById("sel-pj-visao-jogador")?.addEventListener("change", (e) => {
            ns.permissions.definirPjVinculado(e.target.value);
            renderizarTudo();
        });

        // Notas Privadas do Mestre (em todas as abas)
        ["painel", "personagens", "refugio", "viagens"].forEach(aba => {
            document.getElementById(`notas-mestre-${aba}`)?.addEventListener("input", (e) => {
                if (!ns.permissions.ehMestre() || !campanhaMestreLocal) return;
                if (!campanhaMestreLocal.notasMestre) campanhaMestreLocal.notasMestre = {};
                campanhaMestreLocal.notasMestre[aba] = e.target.value;
                // Emite para salvar no disco do servidor LAN (o servidor NUNCA envia para jogadores!)
                if (ns.syncManager.obterResumo().modoAtivo === "lan") {
                    ns.syncManager.emitirPatch("notasMestre", "", aba, e.target.value);
                }
                agendarSalvamento();
            });
        });

        document.getElementById("input-nome-campanha")?.addEventListener("input", (e) => {
            if (!ns.permissions.ehMestre() || !campanhaMestreLocal) return;
            campanhaMestreLocal.nomeCampanha = e.target.value;
            emitirPatch("campanha", "", "nomeCampanha", campanhaMestreLocal.nomeCampanha);
            renderizarPainelGeral();
            agendarSalvamento();
        });

        // Relógio do topo abre Escudo -> Ao Vivo para o Mestre
        document.getElementById("relogio-global-topo")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            irParaVista("escudo");
            ativarSubaba("escudo", "escudo-aovivo");
        });

        // Exportar / Importar Campanha Completa
        const acaoExportarCampanha = async () => {
            const c = obterCampanhaMestreCompleta() || obterCampanha();
            if (c) {
                const res = await ns.db.exportarCampanhaJSON(c);
                const extra = res?.totalMidias > 0 ? ` (${res.totalMidias} mídia(s) embutida(s))` : "";
                definirStatus(`Campanha exportada (.json)${extra}!`);
            }
        };
        document.getElementById("btn-exportar-campanha")?.addEventListener("click", acaoExportarCampanha);
        document.getElementById("btn-exportar-campanha-topo")?.addEventListener("click", acaoExportarCampanha);

        // Vínculo opcional de arquivo JSON local para auto-save contínuo
        const alternarArquivoAutoSave = async () => {
            if (!ns.permissions.ehMestre() || !campanhaMestreLocal) return;
            if (ns.db.obterNomeArquivoVinculado?.()) {
                ns.db.desvincularArquivoAutoSave?.();
                atualizarRotulosAutoSaveArquivo();
                definirStatus("Auto-save em arquivo desvinculado (continua salvando no IndexedDB/LAN).");
                return;
            }
            const res = await ns.db.vincularArquivoAutoSave?.(campanhaMestreLocal);
            if (!res) return;
            if (res.cancelado) return;
            if (!res.ok) {
                alert(res.erro || "Não foi possível vincular o arquivo.");
                return;
            }
            atualizarRotulosAutoSaveArquivo();
            definirStatus(`Auto-save vinculado ao arquivo "${res.nome}"!`);
        };
        document.getElementById("btn-vincular-autosave-arquivo")?.addEventListener("click", alternarArquivoAutoSave);
        document.getElementById("btn-escudo-vincular-arquivo")?.addEventListener("click", alternarArquivoAutoSave);

        window.addEventListener("beforeunload", flushSalvamentoAoSair);
        window.addEventListener("pagehide", flushSalvamentoAoSair);
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") flushSalvamentoAoSair();
        });
        document.getElementById("btn-importar-campanha")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            document.getElementById("input-importar-campanha")?.click();
        });
        document.getElementById("btn-escudo-resetar-tudo")?.addEventListener("click", async () => {
            if (!ns.permissions.ehMestre()) return;
            if (!confirm("Tem certeza? Isso apagará todos os saves, personagens, backups, mídias enviadas e o cache deste navegador para começar 100% do zero.")) return;
            resetEmAndamento = true;
            salvamentoPendente = false;
            clearTimeout(timerSave);
            timerSave = null;
            if (window.location.protocol.startsWith("http")) {
                try {
                    const token = ns.lanWs?.obterUploadToken?.() || "";
                    const headers = token ? { "x-twd-gm-token": token } : {};
                    await fetch("/api/reset", { method: "POST", headers });
                } catch (_err) { /* segue limpando cache local mesmo sem servidor LAN */ }
            }
            await ns.db.limparTodoCacheNavegador?.({ marcarEpoca: true });
            campanhaMestreLocal = null;
            campanhaVisao = null;
            window.location.reload();
        });
        document.getElementById("input-importar-campanha")?.addEventListener("change", async function () {
            const arq = this.files?.[0];
            if (!arq || !ns.permissions.ehMestre()) return;
            try {
                const res = await ns.db.importarArquivoJSON(arq, campanhaMestreLocal);
                campanhaMestreLocal = res.campanha;
                await ns.db.salvarCampanha(campanhaMestreLocal);
                ns.syncManager.transmitirFullSync(campanhaMestreLocal);
                renderizarTudo();
                definirStatus(res.mensagem);
            } catch (err) {
                alert(err.message);
            }
            this.value = "";
        });

        // Impressão seletiva
        document.getElementById("btn-abrir-impressao")?.addEventListener("click", () => {
            document.getElementById("modal-impressao").showModal();
        });
        document.querySelectorAll("[data-imprimir-modo]").forEach(btn => {
            btn.addEventListener("click", () => imprimirModulo(btn.dataset.imprimirModo));
        });

        // Fechar modais
        document.querySelectorAll("[data-fechar-modal]").forEach(btn => {
            btn.addEventListener("click", () => {
                document.getElementById(btn.dataset.fecharModal)?.close();
            });
        });

        // Transferência Refúgio -> PJ
        document.getElementById("btn-confirmar-transferencia")?.addEventListener("click", () => {
            const camp = obterCampanha();
            if (!itemTransferindo || !camp) return;
            const pjId = document.getElementById("transf-pj-destino").value;
            const qtd = Math.max(1, parseInt(document.getElementById("transf-qtd").value, 10) || 1);
            const atual = Math.max(0, parseInt(itemTransferindo.quantidade, 10) || 1);
            const qtdEfetiva = Math.min(qtd, atual);
            if (qtdEfetiva <= 0) {
                definirStatus(`"${itemTransferindo.nome}" não possui mais unidades disponíveis no Refúgio.`);
                itemTransferindo = null;
                document.getElementById("modal-transferencia").close();
                return;
            }
            const origem = { ...(itemTransferindo.dadosOrigem || { tipo: "equipamento", nome: itemTransferindo.nome, bonus: "", espacos: "1" }) };
            delete origem.id;
            delete origem._ofertaId;
            origem.quantidade = qtdEfetiva;

            ns.personagens.adicionarItemAoPj(pjId, origem, { quantidade: qtdEfetiva });
            if (qtdEfetiva >= atual) {
                camp.refugio.itensRefugio = camp.refugio.itensRefugio.filter(x => x.id !== itemTransferindo.id);
            } else {
                itemTransferindo.quantidade = atual - qtdEfetiva;
            }
            emitirPatch("refugio", "", "itensRefugio", camp.refugio.itensRefugio);
            agendarSalvamento();
            ns.refugio.renderizar();
            const sufixoQtd = qtdEfetiva > 1 ? ` (${qtdEfetiva}x)` : "";
            definirStatus(`"${itemTransferindo.nome}"${sufixoQtd} transferido para o PJ!`);
            itemTransferindo = null;
            document.getElementById("modal-transferencia").close();
        });

        // Rolador Híbrido (Digital + Dados Físicos + Push Roll + Log)
        const alternarAbaRolador = (modo) => {
            const dig = modo === "digital";
            document.getElementById("btn-rolador-modo-digital")?.classList.toggle("ativo", dig);
            document.getElementById("btn-rolador-modo-fisico")?.classList.toggle("ativo", !dig);
            const aD = document.getElementById("rolador-area-digital");
            const aF = document.getElementById("rolador-area-fisico");
            if (aD) aD.hidden = !dig;
            if (aF) aF.hidden = dig;
        };
        document.getElementById("btn-rolador-modo-digital")?.addEventListener("click", () => alternarAbaRolador("digital"));
        document.getElementById("btn-rolador-modo-fisico")?.addEventListener("click", () => alternarAbaRolador("fisico"));
        const chkSempreFisico = document.getElementById("chk-rolador-sempre-fisico");
        if (chkSempreFisico) {
            try { chkSempreFisico.checked = localStorage.getItem("twd-rolador-sempre-fisico") === "1"; } catch (_e) { /* ignore */ }
            chkSempreFisico.addEventListener("change", () => {
                try { localStorage.setItem("twd-rolador-sempre-fisico", chkSempreFisico.checked ? "1" : "0"); } catch (_e) { /* ignore */ }
            });
        }

        // Modo "Bolso" compacto no celular
        const aplicarModoBolso = (ativo) => {
            document.body.classList.toggle("modo-bolso", Boolean(ativo));
            const barraBolso = document.getElementById("barra-bolso-mobile");
            if (barraBolso) barraBolso.hidden = !ativo;
            const btnBolso = document.getElementById("btn-toggle-modo-bolso");
            if (btnBolso) {
                btnBolso.classList.toggle("ativo", Boolean(ativo));
                btnBolso.textContent = ativo ? "Sair Modo Bolso" : "Modo Bolso";
            }
            try { localStorage.setItem("twd-modo-bolso", ativo ? "1" : "0"); } catch (_e) { /* ignore */ }
        };
        try {
            if (localStorage.getItem("twd-modo-bolso") === "1") aplicarModoBolso(true);
        } catch (_e) { /* ignore */ }
        document.getElementById("btn-toggle-modo-bolso")?.addEventListener("click", () => {
            aplicarModoBolso(!document.body.classList.contains("modo-bolso"));
        });
        document.getElementById("bolso-btn-ficha")?.addEventListener("click", () => {
            irParaVista("personagens");
            ativarSubaba("pj", "pj-dados");
        });
        document.getElementById("bolso-btn-inv")?.addEventListener("click", () => {
            irParaVista("personagens");
            ativarSubaba("pj", "pj-inventario");
        });
        document.getElementById("bolso-btn-rolar")?.addEventListener("click", () => {
            const vinc = ns.permissions.obterSessao().pjVinculadoId || ns.personagens.obterPjAtivoId?.() || null;
            abrirRolador({ titulo: "Rolagem Rápida", subtitulo: "Modo Bolso", dadosBase: 4, pjId: vinc });
        });
        document.getElementById("bolso-btn-sinal")?.addEventListener("click", () => {
            ns.mesa?.alternarSinalizador?.("agir");
        });

        const registrarEstressePush = () => {
            const camp = obterCampanha();
            if (pjIdRolagem && camp && podeAfetarPjRolagem()) {
                const pj = camp.personagens.find(p => p.id === pjIdRolagem);
                if (pj) {
                    pj.recursos.estresse = (pj.recursos.estresse || 0) + 1;
                    document.getElementById("dado-qtd-estresse").value = pj.recursos.estresse;
                    emitirPatch("personagem", pj.id, "recursos.estresse", pj.recursos.estresse);
                    agendarSalvamento();
                    ns.personagens.renderizar();
                    ns.refugio.renderizar();
                    ns.viagem.renderizar();
                    ns.imersao?.atualizarVinhetaCritica();
                }
            }
        };

        document.getElementById("btn-rolar-agora")?.addEventListener("click", () => {
            const base = Math.max(0, (parseInt(document.getElementById("dado-qtd-base").value, 10) || 0) + (parseInt(document.getElementById("dado-modificador").value, 10) || 0));
            const est = Math.max(0, parseInt(document.getElementById("dado-qtd-estresse").value, 10) || 0);
            estadoRolagemAtual = ns.regras.rolarDadosYZE({ dadosBase: base, dadosEstresse: est });
            renderizarResultadoYZE(estadoRolagemAtual);
            const tit = document.getElementById("modal-dados-titulo")?.textContent || "Rolagem";
            ns.imersao?.registrarLog(
                "rolagem",
                `${tit}: ${estadoRolagemAtual.sucessos} sucesso(s)` + (estadoRolagemAtual.rolouErrante ? ` • ${estadoRolagemAtual.errantes} Errante(s)!` : ""),
                { destaque: estadoRolagemAtual.rolouErrante || estadoRolagemAtual.sucessos > 0 }
            );
            ns.mesa?.aoConcluirRolagemModal?.({
                modo: "digital",
                sucessos: estadoRolagemAtual.sucessos,
                errantes: estadoRolagemAtual.errantes || 0,
                forcada: false
            });
        });
        document.getElementById("btn-forcar-rolagem")?.addEventListener("click", () => {
            if (!estadoRolagemAtual?.podeForcar) return;
            registrarEstressePush();
            estadoRolagemAtual = ns.regras.forcarRolagemYZE(estadoRolagemAtual);
            renderizarResultadoYZE(estadoRolagemAtual);
            const tit = document.getElementById("modal-dados-titulo")?.textContent || "Rolagem";
            ns.imersao?.registrarLog(
                "rolagem",
                `[FORÇADA] ${tit}: ${estadoRolagemAtual.sucessos} sucesso(s)` + (estadoRolagemAtual.rolouErrante ? ` • ${estadoRolagemAtual.errantes} Errante(s)!` : ""),
                { destaque: true }
            );
            ns.mesa?.aoConcluirRolagemModal?.({
                modo: "digital",
                sucessos: estadoRolagemAtual.sucessos,
                errantes: estadoRolagemAtual.errantes || 0,
                forcada: true
            });
        });

        document.getElementById("btn-registrar-fisico")?.addEventListener("click", () => {
            const base = Math.max(0, (parseInt(document.getElementById("dado-qtd-base").value, 10) || 0) + (parseInt(document.getElementById("dado-modificador").value, 10) || 0));
            const est = Math.max(0, parseInt(document.getElementById("dado-qtd-estresse").value, 10) || 0);
            const suc = Math.max(0, parseInt(document.getElementById("fisico-sucessos").value, 10) || 0);
            const err = Boolean(document.getElementById("fisico-errante").checked);
            estadoRolagemAtual = ns.regras.criarResultadoFisicoYZE({
                dadosBase: base, dadosEstresse: est, sucessosManuais: suc, rolouErranteManual: err
            });
            const area = document.getElementById("resultado-fisico-area");
            area.innerHTML = `<div class="resumo-rolagem"><div class="${suc > 0 ? "resumo-sucesso" : "resumo-falha"}">[Dado Físico] ${suc} sucesso(s) registrado(s).</div>${err ? '<div class="alerta-errante">1 no Dado de Estresse! Pânico / Fazer Besteira — não pode forçar.</div>' : ""}</div>`;
            const btnPushF = document.getElementById("btn-forcar-fisico");
            if (btnPushF) btnPushF.disabled = !(estadoRolagemAtual.podeForcar && podeAfetarPjRolagem());
            const tit = document.getElementById("modal-dados-titulo")?.textContent || "Rolagem";
            ns.imersao?.registrarLog(
                "rolagem",
                `[Dado Físico] ${tit}: ${suc} sucesso(s)` + (err ? " • 1 no Estresse!" : ""),
                { destaque: err || suc > 0 }
            );
            ns.mesa?.aoConcluirRolagemModal?.({
                modo: "fisico",
                sucessos: suc,
                errantes: err ? 1 : 0,
                forcada: false
            });
        });
        document.getElementById("btn-forcar-fisico")?.addEventListener("click", () => {
            if (!estadoRolagemAtual?.podeForcar) return;
            const box = document.getElementById("box-push-fisico");
            if (box) box.hidden = false;
        });
        document.getElementById("btn-confirmar-push-fisico")?.addEventListener("click", () => {
            if (!estadoRolagemAtual?.podeForcar) return;
            registrarEstressePush();
            const novos = Math.max(0, parseInt(document.getElementById("fisico-push-sucessos").value, 10) || 0);
            const novoErr = Boolean(document.getElementById("fisico-push-errante").checked);
            estadoRolagemAtual = ns.regras.forcarRolagemFisicaYZE(estadoRolagemAtual, { novosSucessos: novos, novoErrante: novoErr });
            const area = document.getElementById("resultado-fisico-area");
            area.innerHTML = `<div class="resumo-rolagem"><div class="${estadoRolagemAtual.sucessos > 0 ? "resumo-sucesso" : "resumo-falha"}">[Dado Físico • FORÇADA] Total: ${estadoRolagemAtual.sucessos} sucesso(s). (+1 Estresse)</div>${novoErr ? '<div class="alerta-errante">1 no Dado de Estresse ao forçar!</div>' : ""}</div>`;
            document.getElementById("btn-forcar-fisico").disabled = true;
            document.getElementById("box-push-fisico").hidden = true;
            const tit = document.getElementById("modal-dados-titulo")?.textContent || "Rolagem";
            ns.imersao?.registrarLog(
                "rolagem",
                `[Dado Físico • FORÇADA] ${tit}: ${estadoRolagemAtual.sucessos} sucesso(s)` + (novoErr ? " • 1 no Estresse!" : ""),
                { destaque: true }
            );
            ns.mesa?.aoConcluirRolagemModal?.({
                modo: "fisico",
                sucessos: estadoRolagemAtual.sucessos,
                errantes: novoErr ? 1 : 0,
                forcada: true
            });
        });

        // Atalhos painel geral e botões dinâmicos [data-ir-vista]
        document.addEventListener("click", (e) => {
            const btn = e.target.closest?.("[data-ir-vista]");
            if (btn?.dataset?.irVista) irParaVista(btn.dataset.irVista);
        });
        document.getElementById("escudo-btn-catalogo-itens")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            ns.catalogoVisual?.abrirCatalogo({ destinoContexto: "gerenciar", categoriaInicial: "Todos" });
        });

        document.getElementById("btn-painel-novo-pj")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            ns.personagens.criarNovoPj();
            irParaVista("personagens");
        });
        document.getElementById("btn-painel-meu-pj")?.addEventListener("click", () => {
            const vinc = ns.permissions.obterSessao().pjVinculadoId;
            if (vinc) ns.personagens.selecionarPj(vinc);
            irParaVista("personagens");
        });
        document.getElementById("btn-painel-rolar-livre")?.addEventListener("click", () => {
            const vinc = ns.permissions.obterSessao().pjVinculadoId || null;
            abrirRolador({ titulo: "Rolagem Livre", subtitulo: "Year Zero Engine", dadosBase: 4, pjId: vinc });
        });
    }

    const canalSegundaTela = (typeof BroadcastChannel !== "undefined")
        ? new BroadcastChannel("twd-segunda-tela")
        : null;

    function publicarParaSegundaTela(camp) {
        if (!canalSegundaTela || !camp || !ns.permissions.ehMestre()) return;
        try {
            const payload = ns.permissions.sanitizarEstadoParaJogador(camp, "", "__display__");
            canalSegundaTela.postMessage({ tipo: "FULL_SYNC", campanha: payload, timestamp: Date.now() });
        } catch (_e) { /* ignore */ }
    }

    async function trocarCampanhaAtiva(novaCamp) {
        if (!novaCamp || !ns.permissions.ehMestre()) return;
        campanhaMestreLocal = ns.db.normalizarCampanha(novaCamp);
        await ns.db.salvarCampanha(campanhaMestreLocal);
        ns.syncManager.transmitirFullSync(campanhaMestreLocal);
        renderizarTudo();
        definirStatus(`Campanha "${campanhaMestreLocal.nomeCampanha}" carregada!`);
    }

    ns.app = {
        obterCampanha,
        obterCampanhaMestreCompleta,
        obterCampanhaCompletoParaExportar: () => obterCampanhaMestreCompleta() || obterCampanha(),
        trocarCampanhaAtiva,
        publicarParaSegundaTela,
        podeEditarEntidade,
        emitirPatch,
        agendarSalvamento,
        notificarAlteracaoGlobal,
        renderizarTudo,
        irParaVista,
        ativarSubaba,
        irParaSetorNoMapa,
        abrirRolador,
        abrirRolagemLesaoD66,
        abrirModalTransferenciaParaPj,
        definirStatus
    };

    window.addEventListener("DOMContentLoaded", async () => {
        if (new URLSearchParams(window.location.search).get("tela") === "mesa") {
            window.location.replace("tela.html");
            return;
        }
        if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
            navigator.serviceWorker.register("./sw.js").catch(() => {});
        }
        await ns.db.garantirEpocaLimpa?.();
        ns.permissions.inicializarSessaoCliente();
        campanhaMestreLocal = await ns.db.carregarCampanhaAtiva();
        atualizarEspelhoVisaoJogador();
        window.TWD?.sincronizarCatalogoDinamico?.(obterCampanha()?.catalogoPersonalizado);

        inicializarSubabas();
        vincularEventosGlobais();
        inicializarRedeEConexoes();
        ns.catalogoVisual?.inicializar();
        ns.personagens.inicializar();
        ns.refugio.inicializar();
        ns.viagem.inicializar();
        ns.escudo.inicializar();
        ns.imersao.inicializar();
        ns.relogio?.inicializar();
        ns.cenarios?.inicializar();
        ns.mesa?.inicializar();
        ns.campanhaExtra?.inicializar?.();
        ns.ajuda.inicializar();
        ns.i18n?.inicializar?.();
        ns.tooltips.inicializar();
        ns.icones?.inicializar();
        ns.icons?.aplicar(document);

        renderizarTudo();
        definirStatus("Campanha pronta (IndexedDB)");

        // Detecta servidor LAN ou convite ?sala= automaticamente
        const entrada = await ns.syncManager.autoInicializar();
        if (entrada.tipoEntrada === "sala-curta") {
            abrirModalLobbyJogador({
                titulo: `Entrar na sala ${entrada.codigo}`,
                modo: "webrtc-curto",
                codigoSala: entrada.codigo,
                pjs: []
            });
        }
    });

})(window.TWDCampanha);
