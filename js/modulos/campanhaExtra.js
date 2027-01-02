/* =====================================
   ETAPA 3 — RECURSOS AVANÇADOS DE MESA & CAMPANHA
   - M3: Quadro Tático de Cena, Encontro & Enxame
   - M4: Garagem & Frota do Grupo (Peças, Combustível, Carga, Ocupantes)
   - M5: Paleta de Comando Rápido do Mestre (Ctrl+K)
   - M6: Crônica Pós-Sessão ("Anteriormente em The Walking Dead...")
   - Cola Rápida de Regras Pesquisável
   - Gerador de Improviso Narrativo de Local
   - Memorial dos Caídos ("Os que Ficaram para Trás")
   - Teia Visual de Âncoras (SVG)
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const getCamp = () => ns.app?.obterCampanha?.();
    const getCampMestre = () => ns.app?.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app?.obterCampanha?.();

    let ultimoLocalGerado = null;
    let indicePaletaAtivo = 0;
    let resultadosPaletaAtuais = [];

    function sorteio(arr) {
        return arr[Math.floor(Math.random() * arr.length)];
    }

    function garantirQuadroTatico(camp) {
        if (!camp.quadroTatico || typeof camp.quadroTatico !== "object") {
            camp.quadroTatico = { enxameAtivo: false, tamanhoEnxame: 1, notaEnxame: "", combatentes: [] };
        }
        if (!Array.isArray(camp.quadroTatico.combatentes)) camp.quadroTatico.combatentes = [];
        return camp.quadroTatico;
    }

    function garantirFrota(camp) {
        if (!Array.isArray(camp.frotaVeiculos)) camp.frotaVeiculos = [];
        return camp.frotaVeiculos;
    }

    function garantirMemorial(camp) {
        if (!Array.isArray(camp.memorialCaidos)) camp.memorialCaidos = [];
        return camp.memorialCaidos;
    }

    /* -----------------------------
       M3 — Quadro Tático de Cena, Encontro & Enxame
    ----------------------------- */

    function renderizarQuadroTatico() {
        const camp = getCampMestre();
        if (!camp || !ns.permissions?.ehMestre?.()) return;
        const qt = garantirQuadroTatico(camp);
        const tabEnx = ns.tabelasEscudo?.TAMANHOS_ENXAME || {};

        const chkEnx = document.getElementById("tatico-enxame-ativo");
        const valEnx = document.getElementById("tatico-enxame-valor");
        const descEnx = document.getElementById("tatico-enxame-desc");
        const inpNotaEnx = document.getElementById("tatico-enxame-nota");
        const spanAmeaca = document.getElementById("tatico-ameaca-espelho");

        if (chkEnx) chkEnx.checked = Boolean(qt.enxameAtivo);
        const tam = Math.max(1, Math.min(6, parseInt(qt.tamanhoEnxame, 10) || 1));
        if (valEnx) valEnx.textContent = String(tam);
        if (descEnx) {
            const info = tabEnx[tam];
            descEnx.textContent = info ? `${info.rotulo} (${info.qtd}) — ${info.dica}` : `Tamanho ${tam}`;
        }
        if (inpNotaEnx && document.activeElement !== inpNotaEnx) {
            inpNotaEnx.value = qt.notaEnxame || "";
        }
        if (spanAmeaca) {
            const niv = Math.max(0, Math.min(6, parseInt(camp.nivelAmeacaGlobal ?? 1, 10) || 0));
            const detAm = ns.tabelasEscudo?.NIVEIS_AMEACA_DETALHES?.[niv];
            spanAmeaca.textContent = detAm ? detAm.rotulo : `Nível ${niv}`;
        }

        const lista = document.getElementById("tatico-lista-combatentes");
        if (!lista) return;
        lista.innerHTML = "";
        const ordenados = [...qt.combatentes].sort((a, b) => (Number(b.iniciativa) || 0) - (Number(a.iniciativa) || 0));
        if (ordenados.length === 0) {
            lista.innerHTML = '<div class="empty-state-guiado"><p>Nenhum combatente em cena.</p><small class="texto-suave">Adicione inimigos, errantes ou aliados acima para acompanhar iniciativa, vida, cobertura e alcance.</small></div>';
            return;
        }

        const salvarQt = () => {
            ns.app?.agendarSalvamento?.();
            renderizarQuadroTatico();
        };

        ordenados.forEach(c => {
            const row = document.createElement("div");
            row.className = `combatente-row combatente-${c.tipo || "humano"}` + ((parseInt(c.vida, 10) || 0) <= 0 ? " derrotado" : "");

            const topo = document.createElement("div");
            topo.className = "combatente-topo";
            const nomeEl = document.createElement("strong");
            nomeEl.textContent = `${c.nome || "Combatente"}`;
            const badgeIni = document.createElement("span");
            badgeIni.className = "badge-cat-item";
            badgeIni.textContent = `Ini. ${Number(c.iniciativa) || 0} • ${c.tipo === "errante" ? "Errante" : (c.tipo === "aliado" ? "Aliado" : "Inimigo")}`;
            topo.append(nomeEl, badgeIni);

            const controles = document.createElement("div");
            controles.className = "combatente-controles";

            // Vida stepper
            const vidaWrap = document.createElement("div");
            vidaWrap.className = "qtd-stepper";
            const lblV = document.createElement("span");
            lblV.textContent = "Vida:";
            const btnVm = document.createElement("button");
            btnVm.type = "button"; btnVm.className = "btn-step-mini"; btnVm.textContent = "−";
            const spV = document.createElement("strong");
            spV.textContent = `${Math.max(0, parseInt(c.vida, 10) || 0)}/${Math.max(1, parseInt(c.vidaMax, 10) || 3)}`;
            const btnVp = document.createElement("button");
            btnVp.type = "button"; btnVp.className = "btn-step-mini"; btnVp.textContent = "+";
            btnVm.addEventListener("click", () => {
                c.vida = Math.max(0, (parseInt(c.vida, 10) || 0) - 1);
                salvarQt();
            });
            btnVp.addEventListener("click", () => {
                c.vida = Math.min(Math.max(1, parseInt(c.vidaMax, 10) || 3), (parseInt(c.vida, 10) || 0) + 1);
                salvarQt();
            });
            vidaWrap.append(lblV, btnVm, spV, btnVp);

            const selCob = document.createElement("select");
            selCob.setAttribute("aria-label", "Cobertura");
            [["nenhuma", "Sem cobertura"], ["leve", "Cob. leve"], ["pesada", "Cob. pesada"]].forEach(([v, t]) => {
                const o = document.createElement("option"); o.value = v; o.textContent = t; selCob.appendChild(o);
            });
            selCob.value = c.cobertura || "nenhuma";
            selCob.addEventListener("change", () => { c.cobertura = selCob.value; ns.app?.agendarSalvamento?.(); });

            const selAlc = document.createElement("select");
            selAlc.setAttribute("aria-label", "Zona de alcance");
            [["curto", "Curto"], ["perto", "Perto"], ["longe", "Longe"], ["extremo", "Extremo"]].forEach(([v, t]) => {
                const o = document.createElement("option"); o.value = v; o.textContent = t; selAlc.appendChild(o);
            });
            selAlc.value = c.alcance || "perto";
            selAlc.addEventListener("change", () => { c.alcance = selAlc.value; ns.app?.agendarSalvamento?.(); });

            const btnRem = document.createElement("button");
            btnRem.type = "button";
            btnRem.className = "btn-remover-linha";
            btnRem.textContent = "×";
            btnRem.title = "Remover da cena";
            btnRem.addEventListener("click", () => {
                qt.combatentes = qt.combatentes.filter(x => x.id !== c.id);
                salvarQt();
            });

            controles.append(vidaWrap, selCob, selAlc, btnRem);
            row.append(topo, controles);
            lista.appendChild(row);
        });
    }

    /* -----------------------------
       M4 — Garagem & Frota do Grupo
    ----------------------------- */

    function popularCatalogosFrota() {
        const selVei = document.getElementById("frota-select-catalogo");
        if (selVei && window.TWD?.catalogoEquipamentos) {
            const atual = selVei.value;
            selVei.innerHTML = '<option value="">Escolha um veículo do catálogo...</option>';
            window.TWD.catalogoEquipamentos
                .filter(it => it.subcategoria === "Veículos")
                .forEach(it => {
                    const o = document.createElement("option");
                    o.value = it.nome;
                    o.textContent = it.nome;
                    selVei.appendChild(o);
                });
            if (atual) selVei.value = atual;
        }
    }

    function obterListaPecasCatalogo() {
        if (!window.TWD?.catalogoEquipamentos) return [];
        return window.TWD.catalogoEquipamentos.filter(it => it.subcategoria === "Peças de Veículos").map(it => it.nome);
    }

    function obterListaCombustiveisCatalogo() {
        const base = window.TWD?.catalogoEquipamentos
            ? window.TWD.catalogoEquipamentos.filter(it => it.subcategoria === "Combustíveis").map(it => it.nome)
            : [];
        return Array.from(new Set(["Gasolina", "Diesel", ...base, "Elétrico / Bateria", "Nenhum (tração)"]));
    }

    function renderizarFrota() {
        const camp = getCamp();
        const cont = document.getElementById("ref-lista-frota");
        const badge = document.getElementById("badge-frota-veiculos");
        if (!camp) return;
        const frota = garantirFrota(camp);
        if (badge) badge.textContent = String(frota.length);
        if (!cont) return;

        popularCatalogosFrota();
        const editavel = ns.app?.podeEditarEntidade?.("refugio", "") ?? ns.permissions?.ehMestre?.();
        const salvarFrota = () => {
            ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", camp.frotaVeiculos);
            ns.app?.agendarSalvamento?.();
            renderizarFrota();
        };

        cont.innerHTML = "";
        if (frota.length === 0) {
            cont.innerHTML = '<div class="empty-state-guiado"><p>Nenhum veículo na Garagem do grupo.</p><small class="texto-suave">Adicione um veículo do catálogo acima ou importe veículos das fichas dos personagens.</small></div>';
            return;
        }

        const pecasCat = obterListaPecasCatalogo();
        const combCat = obterListaCombustiveisCatalogo();
        const pjsAtivos = (camp.personagens || []).filter(p => !p.arquivadoMemorial);

        frota.forEach(v => {
            const card = document.createElement("article");
            card.className = "card-veiculo-frota";

            const head = document.createElement("div");
            head.className = "frota-card-head";
            const tit = document.createElement("strong");
            tit.textContent = v.nome || "Veículo";
            const btnDel = document.createElement("button");
            btnDel.type = "button";
            btnDel.className = "btn-remover-linha ocultar-impressao";
            btnDel.textContent = "×";
            btnDel.disabled = !editavel;
            btnDel.title = "Remover veículo da frota";
            btnDel.addEventListener("click", () => {
                if (!editavel || !confirm(`Remover "${v.nome}" da frota?`)) return;
                camp.frotaVeiculos = camp.frotaVeiculos.filter(x => x.id !== v.id);
                salvarFrota();
            });
            head.append(tit, btnDel);

            // Combustível & Integridade
            const gridStatus = document.createElement("div");
            gridStatus.className = "frota-status-grid";

            const selComb = document.createElement("select");
            selComb.disabled = !editavel;
            combCat.forEach(cb => {
                const o = document.createElement("option"); o.value = cb; o.textContent = cb; selComb.appendChild(o);
            });
            selComb.value = combCat.includes(v.tipoCombustivel) ? v.tipoCombustivel : combCat[0];
            selComb.addEventListener("change", () => { v.tipoCombustivel = selComb.value; ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", camp.frotaVeiculos); ns.app?.agendarSalvamento?.(); });

            const combStep = document.createElement("div");
            combStep.className = "qtd-stepper";
            const lblC = document.createElement("span"); lblC.textContent = "Comb.:";
            const bCm = document.createElement("button"); bCm.type = "button"; bCm.className = "btn-step-mini"; bCm.textContent = "−"; bCm.disabled = !editavel;
            const sC = document.createElement("strong"); sC.textContent = `${v.combustivelAtual}/${v.combustivelMax}`;
            const bCp = document.createElement("button"); bCp.type = "button"; bCp.className = "btn-step-mini"; bCp.textContent = "+"; bCp.disabled = !editavel;
            bCm.addEventListener("click", () => { v.combustivelAtual = Math.max(0, (parseInt(v.combustivelAtual, 10) || 0) - 1); salvarFrota(); });
            bCp.addEventListener("click", () => { v.combustivelAtual = Math.min(Math.max(1, parseInt(v.combustivelMax, 10) || 6), (parseInt(v.combustivelAtual, 10) || 0) + 1); salvarFrota(); });
            combStep.append(lblC, bCm, sC, bCp);

            const btnAbast = document.createElement("button");
            btnAbast.type = "button";
            btnAbast.className = "btn-mini btn-refugio ocultar-impressao";
            btnAbast.textContent = "Abastecer (−1 Refúgio)";
            const combRef = Math.max(0, parseInt(camp.refugio?.recursos?.combustivel, 10) || 0);
            btnAbast.disabled = !editavel || combRef <= 0 || v.combustivelAtual >= v.combustivelMax;
            btnAbast.addEventListener("click", () => {
                if (!editavel || (camp.refugio?.recursos?.combustivel || 0) <= 0) return;
                camp.refugio.recursos.combustivel = Math.max(0, camp.refugio.recursos.combustivel - 1);
                v.combustivelAtual = Math.min(v.combustivelMax, (parseInt(v.combustivelAtual, 10) || 0) + 1);
                ns.imersao?.registrarLog("veiculo", `"${v.nome}" abastecido (-1 Combustível do Refúgio).`);
                ns.app?.emitirPatch?.("refugio", "", "recursos", camp.refugio.recursos);
                ns.refugio?.renderizar?.();
                salvarFrota();
            });

            const intStep = document.createElement("div");
            intStep.className = "qtd-stepper";
            const lblI = document.createElement("span"); lblI.textContent = "Integridade:";
            const bIm = document.createElement("button"); bIm.type = "button"; bIm.className = "btn-step-mini"; bIm.textContent = "−"; bIm.disabled = !editavel;
            const sI = document.createElement("strong"); sI.textContent = `${v.integridade}/${v.integridadeMax}`;
            const bIp = document.createElement("button"); bIp.type = "button"; bIp.className = "btn-step-mini"; bIp.textContent = "+"; bIp.disabled = !editavel;
            bIm.addEventListener("click", () => { v.integridade = Math.max(0, (parseInt(v.integridade, 10) || 0) - 1); salvarFrota(); });
            bIp.addEventListener("click", () => { v.integridade = Math.min(Math.max(1, parseInt(v.integridadeMax, 10) || 4), (parseInt(v.integridade, 10) || 0) + 1); salvarFrota(); });
            intStep.append(lblI, bIm, sI, bIp);

            const inpLocal = document.createElement("input");
            inpLocal.type = "text";
            inpLocal.placeholder = "Local (ex: Refúgio, virginia:H8)";
            inpLocal.value = v.local || "Refúgio";
            inpLocal.disabled = !editavel;
            inpLocal.addEventListener("change", () => { v.local = inpLocal.value.trim(); ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", camp.frotaVeiculos); ns.app?.agendarSalvamento?.(); });

            gridStatus.append(selComb, combStep, btnAbast, intStep, inpLocal);

            // Peças (40 peças do catálogo)
            const pecasWrap = document.createElement("div");
            pecasWrap.className = "frota-secao";
            const lblP = document.createElement("span"); lblP.className = "label-titulo"; lblP.textContent = "Peças (clique para alternar estado)";
            const chipsP = document.createElement("div");
            chipsP.className = "frota-chips-lista";
            (v.pecas || []).forEach(pc => {
                const b = document.createElement("button");
                b.type = "button";
                b.className = `peca-chip peca-${pc.estado || "ok"}`;
                b.disabled = !editavel;
                const rotEst = pc.estado === "danificada" ? "Danificada" : (pc.estado === "faltando" ? "Faltando" : "OK");
                b.textContent = `${pc.nome} • ${rotEst}`;
                b.title = "Clique para alternar OK → Danificada → Faltando";
                b.addEventListener("click", () => {
                    const ordem = ["ok", "danificada", "faltando"];
                    pc.estado = ordem[(ordem.indexOf(pc.estado || "ok") + 1) % ordem.length];
                    salvarFrota();
                });
                const x = document.createElement("span");
                x.className = "peca-chip-del";
                x.textContent = " ×";
                x.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    v.pecas = v.pecas.filter(p => p.id !== pc.id);
                    salvarFrota();
                });
                if (editavel) b.appendChild(x);
                chipsP.appendChild(b);
            });
            pecasWrap.append(lblP, chipsP);
            if (editavel && pecasCat.length > 0) {
                const addP = document.createElement("div");
                addP.className = "linha-inline ocultar-impressao";
                const selP = document.createElement("select");
                selP.style.flex = "1";
                selP.innerHTML = '<option value="">+ Peça do catálogo...</option>';
                pecasCat.forEach(pn => { const o = document.createElement("option"); o.value = pn; o.textContent = pn; selP.appendChild(o); });
                const btnP = document.createElement("button");
                btnP.type = "button"; btnP.className = "btn-mini"; btnP.textContent = "+ Peça";
                btnP.addEventListener("click", () => {
                    if (!selP.value) return;
                    if (!Array.isArray(v.pecas)) v.pecas = [];
                    v.pecas.push({ id: ns.db.gerarId("peca"), nome: selP.value, estado: "ok" });
                    salvarFrota();
                });
                addP.append(selP, btnP);
                pecasWrap.appendChild(addP);
            }

            // Ocupantes
            const ocupWrap = document.createElement("div");
            ocupWrap.className = "frota-secao";
            const lblO = document.createElement("span"); lblO.className = "label-titulo"; lblO.textContent = "Ocupantes";
            const chipsO = document.createElement("div");
            chipsO.className = "frota-chips-lista";
            pjsAtivos.forEach(p => {
                const lbl = document.createElement("label");
                lbl.className = "checkbox-inline";
                lbl.style.fontSize = "12px";
                const chk = document.createElement("input");
                chk.type = "checkbox";
                chk.disabled = !editavel;
                chk.checked = (v.ocupantesIds || []).includes(p.id);
                chk.addEventListener("change", () => {
                    if (!Array.isArray(v.ocupantesIds)) v.ocupantesIds = [];
                    if (chk.checked && !v.ocupantesIds.includes(p.id)) v.ocupantesIds.push(p.id);
                    else if (!chk.checked) v.ocupantesIds = v.ocupantesIds.filter(id => id !== p.id);
                    ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", camp.frotaVeiculos);
                    ns.app?.agendarSalvamento?.();
                });
                lbl.append(chk, document.createTextNode(p.identificacao?.nome || "Sem nome"));
                chipsO.appendChild(lbl);
            });
            ocupWrap.append(lblO, chipsO);

            // Carga / Porta-malas
            const cargaWrap = document.createElement("div");
            cargaWrap.className = "frota-secao";
            const lblCr = document.createElement("span"); lblCr.className = "label-titulo"; lblCr.textContent = "Carga no Porta-malas";
            const listaCr = document.createElement("div");
            listaCr.className = "frota-chips-lista";
            (v.carga || []).forEach(cg => {
                const sp = document.createElement("span");
                sp.className = "tag-condicao-chip";
                sp.textContent = `${cg.nome} x${cg.quantidade || 1}`;
                if (editavel) {
                    const bx = document.createElement("button");
                    bx.type = "button"; bx.className = "tag-condicao-remover"; bx.textContent = "×";
                    bx.addEventListener("click", () => {
                        v.carga = v.carga.filter(c => c.id !== cg.id);
                        salvarFrota();
                    });
                    sp.appendChild(bx);
                }
                listaCr.appendChild(sp);
            });
            cargaWrap.append(lblCr, listaCr);
            if (editavel) {
                const addCr = document.createElement("div");
                addCr.className = "linha-inline ocultar-impressao";
                const inpCr = document.createElement("input");
                inpCr.type = "text"; inpCr.placeholder = "Item no porta-malas..."; inpCr.style.flex = "1";
                const inpCrQ = document.createElement("input");
                inpCrQ.type = "number"; inpCrQ.min = "1"; inpCrQ.value = "1"; inpCrQ.style.maxWidth = "60px";
                const btnCr = document.createElement("button");
                btnCr.type = "button"; btnCr.className = "btn-mini"; btnCr.textContent = "+ Item";
                btnCr.addEventListener("click", () => {
                    const n = inpCr.value.trim();
                    if (!n) return;
                    if (!Array.isArray(v.carga)) v.carga = [];
                    v.carga.push({ id: ns.db.gerarId("crg"), nome: n, quantidade: Math.max(1, parseInt(inpCrQ.value, 10) || 1) });
                    salvarFrota();
                });
                addCr.append(inpCr, inpCrQ, btnCr);
                cargaWrap.appendChild(addCr);
            }

            card.append(head, gridStatus, pecasWrap, ocupWrap, cargaWrap);
            cont.appendChild(card);
        });
    }

    /* -----------------------------
       M5 — Paleta de Comando Rápido (Ctrl+K)
    ----------------------------- */

    function buscarNaPaleta(query, camp = getCampMestre()) {
        const q = String(query || "").trim().toLowerCase();
        const resultados = [];
        const add = (grupo, titulo, subtitulo, acao) => {
            if (resultados.length >= 40) return;
            if (!q || `${grupo} ${titulo} ${subtitulo}`.toLowerCase().includes(q)) {
                resultados.push({ grupo, titulo, subtitulo, acao });
            }
        };

        add("Ação", "Rolar Dados (Livre)", "Abrir rolador Year Zero Engine", () => ns.app?.abrirRolador?.({ titulo: "Rolagem Rápida", dadosBase: 4 }));
        add("Ação", "Avançar Relógio (+1 hora)", "Avança 60 min no relógio global", () => ns.relogio?.avancarMinutos?.(60));
        add("Ação", "Avançar Relógio (+1 dia)", "Avança 24h e projetos do Refúgio", () => ns.relogio?.avancarMinutos?.(1440));
        add("Ação", "Abrir Quadro Tático & Enxame", "Escudo → Tático & Crônica", () => { ns.app?.irParaVista?.("escudo"); ns.app?.ativarSubaba?.("escudo", "escudo-tatico"); });
        add("Ação", "Abrir Garagem & Frota", "Refúgio → Garagem & Frota", () => { ns.app?.irParaVista?.("refugio"); ns.app?.ativarSubaba?.("refugio", "ref-frota"); });
        add("Ação", "Abrir Memorial dos Caídos", "Refúgio → Memorial", () => { ns.app?.irParaVista?.("refugio"); ns.app?.ativarSubaba?.("refugio", "ref-memorial"); });

        if (camp) {
            (camp.presetsCena || []).forEach(pr => {
                add("Preset de Cena", pr.nome, `Clima: ${pr.clima || "limpo"}`, () => ns.cenarios?.aplicarPresetCena?.(pr.id));
            });
            (camp.personagens || []).forEach(pj => {
                add(pj.tipoPersonagem === "pnj" ? "PNJ" : "PJ", pj.identificacao?.nome || "Sem nome", `Vida ${pj.vida?.atual ?? 3}/3 • Estresse ${pj.recursos?.estresse ?? 0}`, () => {
                    ns.personagens?.selecionarPj?.(pj.id);
                    ns.app?.irParaVista?.("personagens");
                });
            });
            Object.keys(camp.cenariosSetores || {}).forEach(chave => {
                const [mapa, setor] = chave.includes(":") ? chave.split(":") : ["virginia", chave];
                add("Setor", `${mapa.toUpperCase()} ${setor}`, "Abrir galeria de cenários do setor", () => ns.cenarios?.abrirGaleriaSetor?.(mapa, setor));
            });
        }

        if (window.TWD?.obterTodosItensCatalogo && (q.length >= 2 || resultados.length < 18)) {
            window.TWD.obterTodosItensCatalogo().forEach(it => {
                add("Catálogo", it.nome, it.subcategoria || it.tipo, () => ns.catalogoVisual?.abrirDetalhesItem?.(it, it.tipo));
            });
        }

        if (window.TWD?.lesoesCriticas && q.length >= 1) {
            Object.values(window.TWD.lesoesCriticas).forEach(les => {
                add("Lesão d66", `[${les.codigo}] ${les.nome}`, `Pen. ${les.penalidade} • Limite: ${les.limite}`, () => {
                    ns.app?.irParaVista?.("escudo");
                    ns.app?.ativarSubaba?.("escudo", "escudo-ferramentas");
                });
            });
        }

        return resultados;
    }

    function renderizarResultadosPaleta() {
        const inp = document.getElementById("paleta-comando-input");
        const lista = document.getElementById("paleta-comando-resultados");
        if (!lista) return;
        resultadosPaletaAtuais = buscarNaPaleta(inp?.value || "");
        if (indicePaletaAtivo >= resultadosPaletaAtuais.length) indicePaletaAtivo = 0;
        lista.innerHTML = "";
        if (resultadosPaletaAtuais.length === 0) {
            lista.innerHTML = '<div class="texto-suave" style="padding:12px;">Nenhum comando ou item encontrado.</div>';
            return;
        }
        resultadosPaletaAtuais.forEach((res, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "paleta-resultado-item" + (idx === indicePaletaAtivo ? " ativo" : "");
            btn.innerHTML = `<span class="paleta-grupo">${res.grupo}</span><strong></strong><small class="texto-suave"></small>`;
            btn.querySelector("strong").textContent = res.titulo;
            btn.querySelector("small").textContent = res.subtitulo;
            btn.addEventListener("click", () => executarPaleta(idx));
            lista.appendChild(btn);
        });
    }

    function executarPaleta(idx) {
        const item = resultadosPaletaAtuais[idx];
        const modal = document.getElementById("modal-paleta-comando");
        if (modal?.open) modal.close();
        if (item && typeof item.acao === "function") item.acao();
    }

    function abrirPaletaComando() {
        if (!ns.permissions?.ehMestre?.()) return;
        const modal = document.getElementById("modal-paleta-comando");
        const inp = document.getElementById("paleta-comando-input");
        if (!modal) return;
        indicePaletaAtivo = 0;
        if (inp) inp.value = "";
        if (!modal.open) modal.showModal();
        renderizarResultadosPaleta();
        setTimeout(() => inp?.focus(), 10);
    }

    /* -----------------------------
       M6 — Crônica Pós-Sessão ("Anteriormente em...")
    ----------------------------- */

    function compilarDiasCronica(camp) {
        const mapa = new Map();
        const garantirDia = (d) => {
            const num = Math.max(1, parseInt(d, 10) || 1);
            if (!mapa.has(num)) mapa.set(num, []);
            return mapa.get(num);
        };
        (camp.historicoSessao || []).forEach(it => {
            if (!it || !it.texto) return;
            if (["item", "vida", "viagem", "timer", "ancora", "ameaca", "veiculo"].includes(it.categoria) || it.destaque) {
                garantirDia(it.dia).push(`[${it.hora || "--:--"}] ${it.texto}`);
            }
        });
        (camp.viagens?.registros || []).forEach(r => {
            if (!r) return;
            garantirDia(r.dia || camp.diaAtual).push(`Viagem em ${r.coordenada || "?"}: ${r.titulo || r.local || "Registro de campo"}`);
        });
        (camp.memorialCaidos || []).forEach(m => {
            if (!m) return;
            garantirDia(m.diaMorte).push(`✝ ${m.nome} faleceu${m.local ? ` em ${m.local}` : ""}${m.causa ? ` (${m.causa})` : ""}.`);
        });
        Object.keys(camp.cronicaNotasPorDia || {}).forEach(d => garantirDia(d));
        if (mapa.size === 0) garantirDia(camp.diaAtual || 1);
        return Array.from(mapa.entries()).sort((a, b) => b[0] - a[0]);
    }

    function gerarMarkdownCronica(camp = getCamp()) {
        if (!camp) return "";
        const linhas = [`# Anteriormente em ${camp.nomeCampanha || "The Walking Dead"}...`, ""];
        compilarDiasCronica(camp).forEach(([dia, eventos]) => {
            linhas.push(`## Dia ${dia}`);
            const nota = String(camp.cronicaNotasPorDia?.[dia] || "").trim();
            if (nota) {
                linhas.push(`> ${nota}`, "");
            }
            if (eventos.length === 0) {
                linhas.push("- *Sem marcos registrados.*");
            } else {
                eventos.forEach(ev => linhas.push(`- ${ev}`));
            }
            linhas.push("");
        });
        return linhas.join("\n").trim() + "\n";
    }

    function renderizarCronica() {
        const box = document.getElementById("escudo-cronica-dias");
        const camp = getCampMestre();
        if (!box || !camp) return;
        const dias = compilarDiasCronica(camp);
        box.innerHTML = "";
        dias.forEach(([dia, eventos]) => {
            const card = document.createElement("article");
            card.className = "cronica-dia-card";
            const h = document.createElement("h3");
            h.textContent = `Dia ${dia}`;
            const ul = document.createElement("ul");
            if (eventos.length === 0) {
                const li = document.createElement("li");
                li.className = "texto-suave";
                li.textContent = "Sem marcos destacados neste dia.";
                ul.appendChild(li);
            } else {
                eventos.slice(0, 18).forEach(ev => {
                    const li = document.createElement("li");
                    li.textContent = ev;
                    ul.appendChild(li);
                });
            }
            const lbl = document.createElement("label");
            lbl.textContent = "Nota curta do Mestre (resumo dramático):";
            const ta = document.createElement("textarea");
            ta.rows = 2;
            ta.placeholder = "Ex: O grupo deixou a fazenda em chamas após a emboscada...";
            ta.value = camp.cronicaNotasPorDia?.[dia] || "";
            ta.addEventListener("input", () => {
                if (!camp.cronicaNotasPorDia || typeof camp.cronicaNotasPorDia !== "object") camp.cronicaNotasPorDia = {};
                camp.cronicaNotasPorDia[dia] = ta.value;
                ns.app?.agendarSalvamento?.();
            });
            lbl.appendChild(ta);
            card.append(h, ul, lbl);
            box.appendChild(card);
        });
    }

    /* -----------------------------
       Cola Rápida de Regras Pesquisável
    ----------------------------- */

    function renderizarColaRegras() {
        const box = document.getElementById("escudo-cola-regras");
        if (!box) return;
        const lista = ns.tabelasEscudo?.COLA_REGRAS_RAPIDAS || [];
        const q = (document.getElementById("escudo-cola-busca")?.value || "").trim().toLowerCase();
        const filtradas = lista.filter(c => !q || `${c.titulo} ${c.tags} ${(c.itens || []).join(" ")}`.toLowerCase().includes(q));
        box.innerHTML = "";
        if (filtradas.length === 0) {
            box.innerHTML = '<div class="texto-suave">Nenhuma regra encontrada para essa busca.</div>';
            return;
        }
        filtradas.forEach(c => {
            const art = document.createElement("article");
            art.className = "card-cola-regra";
            const h = document.createElement("h4");
            h.textContent = c.titulo;
            const ul = document.createElement("ul");
            (c.itens || []).forEach(txt => {
                const li = document.createElement("li");
                li.textContent = txt;
                ul.appendChild(li);
            });
            art.append(h, ul);
            box.appendChild(art);
        });
    }

    /* -----------------------------
       Gerador de Improviso Narrativo de Local
    ----------------------------- */

    function sortearLocalImproviso() {
        const g = ns.tabelasEscudo?.GERADOR_LOCAL_IMPROVISO;
        const out = document.getElementById("escudo-out-local");
        if (!g || !out) return;
        ultimoLocalGerado = {
            ambiente: sorteio(g.estadosAmbiente || ["Abandonado."]),
            sensorial: sorteio(g.detalhesSensoriais || ["Silêncio absoluto."]),
            complicacao: sorteio(g.complicacoes || ["Sem complicação aparente."]),
            achado: sorteio(g.achadosPlausiveis || ["Nada útil à vista."])
        };
        out.innerHTML =
            `<div><strong>Ambiente:</strong> ${ultimoLocalGerado.ambiente}</div>` +
            `<div><strong>Sensorial:</strong> ${ultimoLocalGerado.sensorial}</div>` +
            `<div><strong>Complicação:</strong> ${ultimoLocalGerado.complicacao}</div>` +
            `<div><strong>Achado:</strong> ${ultimoLocalGerado.achado}</div>`;
        const bLog = document.getElementById("btn-escudo-log-local");
        const bDiario = document.getElementById("btn-escudo-diario-local");
        if (bLog) bLog.disabled = false;
        if (bDiario) bDiario.disabled = false;
    }

    /* -----------------------------
       Memorial dos Caídos ("Os que Ficaram para Trás")
    ----------------------------- */

    function arquivarNoMemorialDePersonagem(pjId) {
        const camp = getCampMestre();
        if (!camp || !ns.permissions?.ehMestre?.()) return;
        const pj = (camp.personagens || []).find(p => p.id === pjId);
        if (!pj) return;
        const causa = prompt(`Causa da morte de ${pj.identificacao?.nome || "PJ"}:`, pj.vida?.lesoes ? pj.vida.lesoes.split("\n")[0] : "Ataque de errantes");
        if (causa === null) return;
        const epitafio = prompt("Epitáfio / última lembrança (opcional):", "") || "";
        const mId = camp.viagens?.mapaAtivo || "virginia";
        const setor = camp.viagens?.posicaoPorMapa?.[mId] || camp.viagens?.posicaoAtual || "";
        garantirMemorial(camp).push({
            id: ns.db.gerarId("mem"),
            origemTipo: pj.tipoPersonagem === "pnj" ? "pnj" : "pj",
            origemId: pj.id,
            nome: pj.identificacao?.nome || "Sem nome",
            foto: pj.fotoWebP || "",
            diaMorte: camp.diaAtual || 1,
            local: setor ? `${mId === "georgia" ? "Geórgia" : "Virgínia"} (${setor})` : "Desconhecido",
            causa: causa.trim(),
            epitafio: epitafio.trim(),
            arquivadoEm: Date.now()
        });
        pj.arquivadoMemorial = true;
        if (!pj.vida) pj.vida = { atual: 0, lesoes: "", lesoesAtivas: [], morto: true };
        pj.vida.morto = true;
        ns.imersao?.registrarLog("vida", `✝ ${pj.identificacao?.nome || "PJ"} foi honrado no Memorial dos Caídos.`, { destaque: true });
        ns.app?.emitirPatch?.("campanha", "", "memorialCaidos", camp.memorialCaidos);
        ns.app?.emitirPatch?.("personagem", pj.id, "arquivadoMemorial", true);
        ns.app?.agendarSalvamento?.();
        ns.app?.renderizarTudo?.();
        ns.app?.definirStatus(`${pj.identificacao?.nome || "Personagem"} arquivado no Memorial dos Caídos.`);
    }

    function renderizarMemorial() {
        const camp = getCamp();
        const cont = document.getElementById("ref-lista-memorial");
        const badge = document.getElementById("badge-memorial-caidos");
        if (!camp) return;
        const mem = garantirMemorial(camp);
        if (badge) badge.textContent = String(mem.length);
        if (!cont) return;

        const ehMestre = ns.permissions?.ehMestre?.();
        const selArq = document.getElementById("mem-select-personagem");
        if (selArq && ehMestre) {
            selArq.innerHTML = '<option value="">Selecione um PJ/PNJ ativo...</option>';
            (camp.personagens || []).filter(p => !p.arquivadoMemorial).forEach(p => {
                const o = document.createElement("option");
                o.value = p.id;
                o.textContent = p.identificacao?.nome || "Sem nome";
                selArq.appendChild(o);
            });
        }

        cont.innerHTML = "";
        if (mem.length === 0) {
            cont.innerHTML = '<div class="empty-state-guiado"><p>Os que ficaram para trás serão lembrados aqui.</p><small class="texto-suave">Arquive personagens ou PNJs mortos para manter a lista ativa limpa sem perder a memória dramática da campanha.</small></div>';
            return;
        }

        mem.slice().sort((a, b) => (b.diaMorte || 1) - (a.diaMorte || 1)).forEach(m => {
            const card = document.createElement("article");
            card.className = "card-memorial";
            const img = document.createElement("img");
            img.className = "memorial-foto-pb";
            img.src = m.foto || ns.imagens?.PLACEHOLDER_FOTO || "";
            img.alt = m.nome;

            const corpo = document.createElement("div");
            corpo.className = "memorial-corpo";
            const h = document.createElement("strong");
            h.textContent = `✝ ${m.nome}`;
            const meta = document.createElement("small");
            meta.className = "texto-suave";
            meta.textContent = `Dia ${m.diaMorte || 1}${m.local ? ` • ${m.local}` : ""}`;
            const causa = document.createElement("div");
            causa.textContent = m.causa ? `Causa: ${m.causa}` : "";
            const epi = document.createElement("em");
            epi.className = "memorial-epitafio";
            epi.textContent = m.epitafio ? `"${m.epitafio}"` : "";
            corpo.append(h, meta, causa, epi);

            if (ehMestre) {
                const ac = document.createElement("div");
                ac.className = "linha-inline ocultar-impressao";
                if (m.origemId) {
                    const bRest = document.createElement("button");
                    bRest.type = "button"; bRest.className = "btn-mini btn-secundario"; bRest.textContent = "Restaurar Ficha";
                    bRest.addEventListener("click", () => {
                        const pj = (camp.personagens || []).find(p => p.id === m.origemId);
                        if (pj) {
                            pj.arquivadoMemorial = false;
                            ns.app?.emitirPatch?.("personagem", pj.id, "arquivadoMemorial", false);
                        }
                        camp.memorialCaidos = camp.memorialCaidos.filter(x => x.id !== m.id);
                        ns.app?.emitirPatch?.("campanha", "", "memorialCaidos", camp.memorialCaidos);
                        ns.app?.agendarSalvamento?.();
                        ns.app?.renderizarTudo?.();
                    });
                    ac.appendChild(bRest);
                }
                const bDel = document.createElement("button");
                bDel.type = "button"; bDel.className = "btn-mini btn-perigo"; bDel.textContent = "Remover";
                bDel.addEventListener("click", () => {
                    if (!confirm(`Remover "${m.nome}" do Memorial?`)) return;
                    camp.memorialCaidos = camp.memorialCaidos.filter(x => x.id !== m.id);
                    ns.app?.emitirPatch?.("campanha", "", "memorialCaidos", camp.memorialCaidos);
                    ns.app?.agendarSalvamento?.();
                    renderizarMemorial();
                });
                ac.appendChild(bDel);
                corpo.appendChild(ac);
            }

            card.append(img, corpo);
            cont.appendChild(card);
        });
    }

    /* -----------------------------
       Teia Visual de Âncoras (SVG)
    ----------------------------- */

    function gerarSvgTeiaAncoras(camp) {
        if (!camp) return "";
        const nodesMap = new Map();
        const edges = [];
        const norm = (s) => String(s || "").trim().toLowerCase();

        const getEstadoCor = (status, morto) => {
            if (morto || status === "morto") return "#7f1d1d";
            if (status === "ferido" || status === "doente") return "#b45309";
            if (status === "desaparecido") return "#6b7280";
            return "#2e6b3e";
        };

        (camp.personagens || []).filter(p => !p.arquivadoMemorial && p.tipoPersonagem !== "pnj").forEach(p => {
            const nome = (p.identificacao?.nome || "Sem nome").trim();
            const v = Number.isFinite(Number(p.vida?.atual)) ? Number(p.vida.atual) : 3;
            const status = p.vida?.morto ? "morto" : (v < 3 ? "ferido" : "vivo");
            nodesMap.set(norm(nome), { key: norm(nome), nome, tipo: "pj", status, morto: Boolean(p.vida?.morto), cor: getEstadoCor(status, p.vida?.morto) });
        });

        const pnjsRef = camp.refugio?.pnjs || [];
        (camp.personagens || []).filter(p => !p.arquivadoMemorial && p.tipoPersonagem !== "pnj").forEach(p => {
            const origem = norm(p.identificacao?.nome || "Sem nome");
            const pjAnc = (p.relacionamentos?.pjAncora || "").trim();
            const pnjAnc = (p.relacionamentos?.pnjAncora || "").trim();
            if (pjAnc) {
                const k = norm(pjAnc);
                if (!nodesMap.has(k)) nodesMap.set(k, { key: k, nome: pjAnc, tipo: "pj", status: "vivo", morto: false, cor: "#4b6b8a" });
                edges.push({ de: origem, para: k, tipo: "pj", cor: "#71382f" });
            }
            if (pnjAnc) {
                const k = norm(pnjAnc);
                if (!nodesMap.has(k)) {
                    const pnjObj = pnjsRef.find(x => norm(x.nome) === k);
                    const st = pnjObj?.statusSituacao || (pnjObj && pnjObj.vidaAtual < 3 ? "ferido" : "vivo");
                    nodesMap.set(k, { key: k, nome: pnjAnc, tipo: "pnj", status: st, morto: st === "morto", cor: getEstadoCor(st, st === "morto") });
                }
                edges.push({ de: origem, para: k, tipo: "pnj", cor: "#8b6d46" });
            }
        });

        const nodes = Array.from(nodesMap.values());
        if (nodes.length === 0) return "";
        const W = 560, H = 260, cx = W / 2, cy = H / 2, rx = Math.min(210, 80 + nodes.length * 16), ry = Math.min(95, 50 + nodes.length * 8);
        const pos = new Map();
        nodes.forEach((n, i) => {
            const ang = (Math.PI * 2 * i) / nodes.length - Math.PI / 2;
            pos.set(n.key, { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry });
        });

        const esc = (s) => String(s || "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
        const linesSvg = edges.map(e => {
            const a = pos.get(e.de), b = pos.get(e.para);
            if (!a || !b || e.de === e.para) return "";
            const dash = e.tipo === "pnj" ? ' stroke-dasharray="5,4"' : "";
            return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${e.cor}" stroke-width="2" marker-end="url(#seta-ancora)"${dash} opacity="0.85" />`;
        }).join("");

        const nodesSvg = nodes.map(n => {
            const pt = pos.get(n.key);
            const r = n.tipo === "pj" ? 20 : 16;
            return `<g transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})">` +
                `<circle r="${r}" fill="${n.cor}" stroke="#f5ebdc" stroke-width="2" />` +
                `<text y="4" text-anchor="middle" fill="#fff" font-size="10" font-family="Oswald, sans-serif">${n.tipo === "pj" ? "PJ" : "PNJ"}</text>` +
                `<text y="${r + 13}" text-anchor="middle" fill="currentColor" font-size="11" font-weight="600">${esc(n.nome.slice(0, 18))}</text>` +
                `</g>`;
        }).join("");

        return `<svg viewBox="0 0 ${W} ${H}" class="svg-teia-ancoras" role="img" aria-label="Teia visual de âncoras">` +
            `<defs><marker id="seta-ancora" viewBox="0 0 10 10" refX="24" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#71382f" /></marker></defs>` +
            linesSvg + nodesSvg + `</svg>`;
    }

    function renderizarTeiaAncorasSvg() {
        const box = document.getElementById("escudo-teia-ancoras-svg");
        const camp = getCampMestre();
        if (!box || !camp) return;
        const svg = gerarSvgTeiaAncoras(camp);
        if (!svg) {
            box.hidden = true;
            box.innerHTML = "";
            return;
        }
        box.hidden = false;
        box.innerHTML = svg + '<div class="teia-legenda"><span class="leg-vivo">● Vivo</span> <span class="leg-ferido">● Ferido/Doente</span> <span class="leg-desap">● Desaparecido</span> <span class="leg-morto">● Morto</span> • <span>Linha sólida: PJ Âncora</span> • <span>Tracejada: PNJ Âncora</span></div>';
    }

    function renderizar() {
        renderizarQuadroTatico();
        renderizarFrota();
        renderizarCronica();
        renderizarColaRegras();
        renderizarMemorial();
        renderizarTeiaAncorasSvg();
    }

    function inicializar() {
        // M3 — Quadro Tático & Enxame
        document.getElementById("tatico-enxame-ativo")?.addEventListener("change", (e) => {
            const c = getCampMestre(); if (!c) return;
            garantirQuadroTatico(c).enxameAtivo = Boolean(e.target.checked);
            ns.app?.agendarSalvamento?.(); renderizarQuadroTatico();
        });
        document.getElementById("btn-tatico-enxame-menos")?.addEventListener("click", () => {
            const c = getCampMestre(); if (!c) return;
            const qt = garantirQuadroTatico(c);
            qt.tamanhoEnxame = Math.max(1, (parseInt(qt.tamanhoEnxame, 10) || 1) - 1);
            ns.app?.agendarSalvamento?.(); renderizarQuadroTatico();
        });
        document.getElementById("btn-tatico-enxame-mais")?.addEventListener("click", () => {
            const c = getCampMestre(); if (!c) return;
            const qt = garantirQuadroTatico(c);
            qt.tamanhoEnxame = Math.min(6, (parseInt(qt.tamanhoEnxame, 10) || 1) + 1);
            ns.app?.agendarSalvamento?.(); renderizarQuadroTatico();
        });
        document.getElementById("tatico-enxame-nota")?.addEventListener("input", (e) => {
            const c = getCampMestre(); if (!c) return;
            garantirQuadroTatico(c).notaEnxame = e.target.value;
            ns.app?.agendarSalvamento?.();
        });
        document.getElementById("form-tatico-combatente")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const c = getCampMestre(); if (!c) return;
            const nome = (document.getElementById("tatico-cmb-nome")?.value || "").trim();
            if (!nome) return;
            const vidaMax = Math.max(1, parseInt(document.getElementById("tatico-cmb-vida")?.value, 10) || 3);
            garantirQuadroTatico(c).combatentes.push({
                id: ns.db.gerarId("cmb"),
                nome,
                tipo: document.getElementById("tatico-cmb-tipo")?.value || "humano",
                iniciativa: Number(document.getElementById("tatico-cmb-ini")?.value) || 0,
                vida: vidaMax,
                vidaMax,
                cobertura: document.getElementById("tatico-cmb-cob")?.value || "nenhuma",
                alcance: document.getElementById("tatico-cmb-alc")?.value || "perto",
                notas: ""
            });
            document.getElementById("tatico-cmb-nome").value = "";
            ns.app?.agendarSalvamento?.();
            renderizarQuadroTatico();
        });
        document.getElementById("btn-tatico-limpar")?.addEventListener("click", () => {
            const c = getCampMestre(); if (!c) return;
            if (!confirm("Limpar todos os combatentes da cena?")) return;
            garantirQuadroTatico(c).combatentes = [];
            ns.app?.agendarSalvamento?.();
            renderizarQuadroTatico();
        });

        // M4 — Frota do Grupo
        document.getElementById("btn-frota-add")?.addEventListener("click", () => {
            const c = getCamp(); if (!c) return;
            const nomeCat = document.getElementById("frota-select-catalogo")?.value || "";
            const nomeLivre = (document.getElementById("frota-input-nome")?.value || "").trim();
            const nome = nomeLivre || nomeCat;
            if (!nome) return;
            garantirFrota(c).push({
                id: ns.db.gerarId("vei"),
                nome,
                tipoCombustivel: "Gasolina",
                combustivelAtual: 3,
                combustivelMax: 6,
                integridade: 4,
                integridadeMax: 4,
                pecas: [],
                ocupantesIds: [],
                carga: [],
                local: "Refúgio",
                notas: ""
            });
            document.getElementById("frota-input-nome").value = "";
            ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", c.frotaVeiculos);
            ns.app?.agendarSalvamento?.();
            renderizarFrota();
        });
        document.getElementById("btn-frota-importar-fichas")?.addEventListener("click", () => {
            const c = getCamp(); if (!c) return;
            const frota = garantirFrota(c);
            let add = 0;
            (c.personagens || []).forEach(pj => {
                (pj.veiculos || []).forEach(v => {
                    if (!v?.nome || frota.some(f => f.nome.toLowerCase() === v.nome.toLowerCase())) return;
                    frota.push({
                        id: ns.db.gerarId("vei"),
                        nome: v.nome,
                        tipoCombustivel: "Gasolina",
                        combustivelAtual: 3,
                        combustivelMax: 6,
                        integridade: 4,
                        integridadeMax: 4,
                        pecas: [],
                        ocupantesIds: [pj.id],
                        carga: [],
                        local: "Refúgio",
                        notas: v.bonus || ""
                    });
                    add++;
                });
            });
            if (add > 0) {
                ns.app?.emitirPatch?.("campanha", "", "frotaVeiculos", c.frotaVeiculos);
                ns.app?.agendarSalvamento?.();
                renderizarFrota();
                ns.app?.definirStatus?.(`${add} veículo(s) importado(s) das fichas para a Frota!`);
            } else {
                ns.app?.definirStatus?.("Nenhum veículo novo encontrado nas fichas.");
            }
        });

        // M5 — Paleta Ctrl+K
        document.getElementById("btn-abrir-paleta-comando")?.addEventListener("click", abrirPaletaComando);
        document.getElementById("paleta-comando-input")?.addEventListener("input", () => {
            indicePaletaAtivo = 0;
            renderizarResultadosPaleta();
        });
        document.getElementById("paleta-comando-input")?.addEventListener("keydown", (e) => {
            if (e.key === "ArrowDown") {
                e.preventDefault();
                if (resultadosPaletaAtuais.length) {
                    indicePaletaAtivo = (indicePaletaAtivo + 1) % resultadosPaletaAtuais.length;
                    renderizarResultadosPaleta();
                }
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (resultadosPaletaAtuais.length) {
                    indicePaletaAtivo = (indicePaletaAtivo - 1 + resultadosPaletaAtuais.length) % resultadosPaletaAtuais.length;
                    renderizarResultadosPaleta();
                }
            } else if (e.key === "Enter") {
                e.preventDefault();
                if (resultadosPaletaAtuais.length) executarPaleta(indicePaletaAtivo);
            }
        });
        document.addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && ns.permissions?.ehMestre?.()) {
                e.preventDefault();
                abrirPaletaComando();
            }
        });

        // M6 — Crônica Pós-Sessão
        document.getElementById("btn-cronica-copiar-md")?.addEventListener("click", async () => {
            const md = gerarMarkdownCronica();
            try {
                await navigator.clipboard.writeText(md);
                ns.app?.definirStatus?.("Crônica copiada em Markdown!");
            } catch (_e) {
                ns.app?.definirStatus?.("Cópia bloqueada — use Exportar (.md).");
            }
        });
        document.getElementById("btn-cronica-exportar-md")?.addEventListener("click", () => {
            const camp = getCamp();
            const md = gerarMarkdownCronica(camp);
            const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `cronica-twd-dia${camp?.diaAtual || 1}.md`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            ns.app?.definirStatus?.("Crônica exportada (.md)!");
        });

        // Cola Rápida de Regras
        document.getElementById("escudo-cola-busca")?.addEventListener("input", renderizarColaRegras);

        // Gerador de Local (Improviso)
        document.getElementById("btn-escudo-gerar-local")?.addEventListener("click", sortearLocalImproviso);
        document.getElementById("btn-escudo-log-local")?.addEventListener("click", () => {
            if (!ultimoLocalGerado) return;
            ns.imersao?.registrarLog("viagem", `[Local] ${ultimoLocalGerado.ambiente} ${ultimoLocalGerado.sensorial} Complicação: ${ultimoLocalGerado.complicacao} Achado: ${ultimoLocalGerado.achado}`);
            ns.app?.definirStatus?.("Local improvisado publicado no Log da Sessão!");
        });
        document.getElementById("btn-escudo-diario-local")?.addEventListener("click", () => {
            const camp = getCampMestre();
            if (!ultimoLocalGerado || !camp) return;
            const mId = camp.viagens?.mapaAtivo || "virginia";
            const setor = camp.viagens?.posicaoPorMapa?.[mId] || camp.viagens?.posicaoAtual || "F6";
            if (!Array.isArray(camp.viagens.registros)) camp.viagens.registros = [];
            camp.viagens.registros.push({
                id: ns.db.gerarId("reg"),
                mapa: mId,
                coordenada: setor,
                dia: camp.diaAtual || 1,
                local: `Improviso (${setor})`,
                descricao: `${ultimoLocalGerado.ambiente} ${ultimoLocalGerado.sensorial}`,
                encontros: ultimoLocalGerado.complicacao,
                saques: ultimoLocalGerado.achado,
                visibilidade: "mestre"
            });
            ns.app?.emitirPatch?.("viagens", "", "registros", camp.viagens.registros);
            ns.app?.agendarSalvamento?.();
            ns.viagem?.renderizar?.();
            ns.app?.definirStatus?.(`Local improvisado salvo no Diário de Viagem (${setor})!`);
        });

        // Memorial dos Caídos
        document.getElementById("btn-mem-arquivar-pj")?.addEventListener("click", () => {
            const pjId = document.getElementById("mem-select-personagem")?.value || "";
            if (pjId) arquivarNoMemorialDePersonagem(pjId);
        });
        document.getElementById("form-memorial-manual")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const camp = getCampMestre(); if (!camp || !ns.permissions?.ehMestre?.()) return;
            const nome = (document.getElementById("mem-manual-nome")?.value || "").trim();
            if (!nome) return;
            garantirMemorial(camp).push({
                id: ns.db.gerarId("mem"),
                origemTipo: "manual",
                origemId: "",
                nome,
                foto: "",
                diaMorte: Math.max(1, parseInt(document.getElementById("mem-manual-dia")?.value, 10) || camp.diaAtual || 1),
                local: (document.getElementById("mem-manual-local")?.value || "").trim(),
                causa: (document.getElementById("mem-manual-causa")?.value || "").trim(),
                epitafio: (document.getElementById("mem-manual-epitafio")?.value || "").trim(),
                arquivadoEm: Date.now()
            });
            e.target.reset();
            ns.app?.emitirPatch?.("campanha", "", "memorialCaidos", camp.memorialCaidos);
            ns.app?.agendarSalvamento?.();
            renderizarMemorial();
        });

        // Etapa 4 — Controles da Segunda Tela / TV da Mesa (/tela)
        const emitirSegundaTela = (camp) => {
            ns.app?.emitirPatch?.("campanha", "", "segundaTela", camp.segundaTela);
            ns.app?.agendarSalvamento?.();
            ns.app?.publicarParaSegundaTela?.(camp);
        };
        document.getElementById("btn-abrir-segunda-tela")?.addEventListener("click", () => {
            const url = window.location.protocol.startsWith("http") ? "/tela" : "tela.html";
            window.open(url, "_blank");
        });
        document.getElementById("btn-tela-modo-normal")?.addEventListener("click", () => {
            const camp = getCampMestre(); if (!camp) return;
            if (!camp.segundaTela) camp.segundaTela = {};
            camp.segundaTela.modo = "normal";
            emitirSegundaTela(camp);
            ns.app?.definirStatus?.("Segunda Tela: modo Ao Vivo.");
        });
        document.getElementById("btn-tela-modo-abertura")?.addEventListener("click", () => {
            const camp = getCampMestre(); if (!camp) return;
            if (!camp.segundaTela) camp.segundaTela = {};
            camp.segundaTela.modo = "abertura";
            camp.segundaTela.subtituloAbertura = (document.getElementById("tela-ctrl-subtitulo")?.value || "").trim();
            emitirSegundaTela(camp);
            ns.app?.definirStatus?.("Segunda Tela: Cartela de Abertura ativada.");
        });
        document.getElementById("btn-tela-modo-pausa")?.addEventListener("click", () => {
            const camp = getCampMestre(); if (!camp) return;
            if (!camp.segundaTela) camp.segundaTela = {};
            camp.segundaTela.modo = "pausa";
            camp.segundaTela.subtituloAbertura = (document.getElementById("tela-ctrl-subtitulo")?.value || "").trim();
            emitirSegundaTela(camp);
            ns.app?.definirStatus?.("Segunda Tela: Modo Pausa / Intervalo ativado.");
        });
        document.getElementById("btn-tela-radio-enviar")?.addEventListener("click", () => {
            const camp = getCampMestre(); if (!camp) return;
            const texto = (document.getElementById("tela-radio-msg-input")?.value || "").trim();
            if (!texto) return;
            if (!camp.segundaTela) camp.segundaTela = {};
            camp.segundaTela.transmissaoRadio = {
                id: ns.db.gerarId("rad"),
                frequencia: (document.getElementById("tela-radio-freq-input")?.value || "104.7 MHz").trim(),
                remetente: (document.getElementById("tela-radio-rem-input")?.value || "Sinal Desconhecido").trim(),
                texto,
                comChiado: Boolean(document.getElementById("tela-radio-chiado-chk")?.checked),
                ts: Date.now()
            };
            emitirSegundaTela(camp);
            ns.app?.definirStatus?.("Transmissão de rádio enviada para a Segunda Tela!");
        });
        document.getElementById("btn-tela-radio-limpar")?.addEventListener("click", () => {
            const camp = getCampMestre(); if (!camp) return;
            if (!camp.segundaTela) camp.segundaTela = {};
            camp.segundaTela.transmissaoRadio = null;
            emitirSegundaTela(camp);
            ns.app?.definirStatus?.("Transmissão de rádio encerrada.");
        });

        // Etapa 5 — Mapas Customizados
        const renderizarListaMapasCustom = () => {
            const box = document.getElementById("lista-mapas-customizados");
            const camp = getCampMestre();
            if (!box || !camp) return;
            const lista = camp.viagens?.mapasCustomizados || [];
            box.innerHTML = "";
            if (lista.length === 0) {
                box.innerHTML = '<small class="texto-suave">Nenhum mapa customizado adicionado ainda.</small>';
                return;
            }
            lista.forEach(mc => {
                const row = document.createElement("div");
                row.className = "linha-inline";
                row.style.justifyContent = "space-between";
                const sp = document.createElement("span");
                sp.textContent = `${mc.nome} (${mc.colunas}×${mc.linhas}${mc.escalaTexto ? ` • ${mc.escalaTexto}` : ""})`;
                const bDel = document.createElement("button");
                bDel.type = "button"; bDel.className = "btn-mini btn-perigo"; bDel.textContent = "Excluir";
                bDel.addEventListener("click", () => {
                    camp.viagens.mapasCustomizados = camp.viagens.mapasCustomizados.filter(x => x.id !== mc.id);
                    if (camp.viagens.mapaAtivo === mc.id) camp.viagens.mapaAtivo = "virginia";
                    ns.app?.emitirPatch?.("viagens", "", "*", camp.viagens);
                    ns.app?.agendarSalvamento?.();
                    ns.viagem?.renderizar?.();
                    renderizarListaMapasCustom();
                });
                row.append(sp, bDel);
                box.appendChild(row);
            });
        };
        document.getElementById("btn-via-novo-mapa-custom")?.addEventListener("click", () => {
            if (!ns.permissions?.ehMestre?.()) return;
            renderizarListaMapasCustom();
            document.getElementById("modal-mapa-custom")?.showModal();
        });
        document.getElementById("form-mapa-custom")?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const camp = getCampMestre(); if (!camp || !ns.permissions?.ehMestre?.()) return;
            const nome = (document.getElementById("mapc-nome")?.value || "").trim();
            if (!nome) return;
            let imagemUrl = (document.getElementById("mapc-url")?.value || "").trim();
            const file = document.getElementById("mapc-arquivo")?.files?.[0];
            if (file && ns.imagens?.processarImagemUpload) {
                try {
                    const res = await ns.imagens.processarImagemUpload(file, "cenarios");
                    if (res?.url) imagemUrl = res.url;
                    else if (res?.dataUrl) imagemUrl = res.dataUrl;
                } catch (_err) { /* ignore */ }
            }
            if (!imagemUrl) {
                alert("Informe uma URL ou envie um arquivo de imagem para o mapa.");
                return;
            }
            if (!Array.isArray(camp.viagens.mapasCustomizados)) camp.viagens.mapasCustomizados = [];
            const novo = {
                id: ns.db.gerarId("mapc"),
                nome,
                imagemUrl,
                colunas: Math.max(4, Math.min(26, parseInt(document.getElementById("mapc-colunas")?.value, 10) || 12)),
                linhas: Math.max(4, Math.min(20, parseInt(document.getElementById("mapc-linhas")?.value, 10) || 10)),
                escalaTexto: (document.getElementById("mapc-escala")?.value || "").trim()
            };
            camp.viagens.mapasCustomizados.push(novo);
            camp.viagens.mapaAtivo = novo.id;
            e.target.reset();
            ns.app?.emitirPatch?.("viagens", "", "*", camp.viagens);
            ns.app?.agendarSalvamento?.();
            ns.viagem?.renderizar?.();
            renderizarListaMapasCustom();
            ns.app?.definirStatus?.(`Mapa customizado "${nome}" criado e ativado!`);
        });

        // Etapa 5 — Gerenciador de Múltiplas Campanhas + Campanha Demo
        const renderizarListaCampanhasModal = async () => {
            const box = document.getElementById("lista-campanhas-salvas");
            if (!box) return;
            const lista = await (ns.db.listarCampanhas?.() || []);
            const atualId = getCampMestre()?.campanhaId || "";
            box.innerHTML = "";
            if (lista.length === 0) {
                box.innerHTML = '<small class="texto-suave">Nenhuma campanha salva no IndexedDB ainda.</small>';
                return;
            }
            lista.forEach(item => {
                const row = document.createElement("div");
                row.className = "combatente-row";
                const info = document.createElement("div");
                info.className = "linha-inline";
                info.style.justifyContent = "space-between";
                const st = document.createElement("strong");
                st.textContent = `${item.nomeCampanha || "Sem nome"} (Dia ${item.diaAtual || 1})${item.campanhaId === atualId ? " — ATIVA" : ""}`;
                const ac = document.createElement("div");
                ac.className = "linha-inline";
                ac.style.gap = "4px";
                const bLoad = document.createElement("button");
                bLoad.type = "button"; bLoad.className = "btn-mini btn-refugio"; bLoad.textContent = "Carregar";
                bLoad.disabled = item.campanhaId === atualId;
                bLoad.addEventListener("click", async () => {
                    const c = await ns.db.carregarCampanhaPorId(item.campanhaId);
                    if (c) {
                        await ns.app.trocarCampanhaAtiva(c);
                        renderizarListaCampanhasModal();
                    }
                });
                const bDup = document.createElement("button");
                bDup.type = "button"; bDup.className = "btn-mini btn-secundario"; bDup.textContent = "Duplicar";
                bDup.addEventListener("click", async () => {
                    const orig = item.campanhaId === atualId ? getCampMestre() : await ns.db.carregarCampanhaPorId(item.campanhaId);
                    if (orig) await ns.db.duplicarCampanha(orig);
                    renderizarListaCampanhasModal();
                });
                const bDel = document.createElement("button");
                bDel.type = "button"; bDel.className = "btn-mini btn-perigo"; bDel.textContent = "Excluir";
                bDel.disabled = item.campanhaId === atualId;
                bDel.addEventListener("click", async () => {
                    if (!confirm(`Excluir permanentemente "${item.nomeCampanha}"?`)) return;
                    await ns.db.excluirCampanha(item.campanhaId);
                    renderizarListaCampanhasModal();
                });
                ac.append(bLoad, bDup, bDel);
                info.append(st, ac);
                row.appendChild(info);
                box.appendChild(row);
            });
        };
        const abrirGerenciadorCampanhas = async () => {
            if (!ns.permissions?.ehMestre?.()) return;
            await renderizarListaCampanhasModal();
            document.getElementById("modal-gerenciar-campanhas")?.showModal();
        };
        document.getElementById("btn-abrir-gerenciador-campanhas")?.addEventListener("click", abrirGerenciadorCampanhas);
        document.getElementById("btn-escudo-gerenciar-campanhas")?.addEventListener("click", abrirGerenciadorCampanhas);
        document.getElementById("btn-camp-nova-vazia")?.addEventListener("click", async () => {
            const nome = prompt("Nome da nova campanha:", "Nova Campanha TWD");
            if (!nome) return;
            const nova = ns.db.criarCampanhaPadrao(nome.trim());
            await ns.app.trocarCampanhaAtiva(nova);
            renderizarListaCampanhasModal();
        });
        document.getElementById("btn-camp-carregar-demo")?.addEventListener("click", async () => {
            const demo = ns.db.criarCampanhaDemonstracao();
            await ns.app.trocarCampanhaAtiva(demo);
            document.getElementById("modal-gerenciar-campanhas")?.close();
        });
    }

    ns.campanhaExtra = {
        inicializar,
        renderizar,
        renderizarQuadroTatico,
        renderizarFrota,
        renderizarCronica,
        renderizarColaRegras,
        renderizarMemorial,
        renderizarTeiaAncorasSvg,
        gerarSvgTeiaAncoras,
        gerarMarkdownCronica,
        buscarNaPaleta,
        abrirPaletaComando,
        arquivarNoMemorialDePersonagem
    };

})(window.TWDCampanha);
