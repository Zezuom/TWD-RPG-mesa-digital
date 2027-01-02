/* =====================================
   MÓDULO DE PERSONAGENS (PJs) — SUÍTE TWD RPG
   Integrado ao IndexedDB, Refúgio (transferência), Mapa (estoques) e WebRTC
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const TWD = window.TWD || {};
    const arquetipos = TWD.arquetipos || {};
    const descricoesTalentos = TWD.descricoesTalentos || {};
    const talentosGerais = TWD.talentosGerais || [];
    const catalogoArmas = TWD.catalogoArmas || [];
    const catalogoArmaduras = TWD.catalogoArmaduras || [];
    const catalogoEquipamentos = TWD.catalogoEquipamentos || [];
    const resolverItemCatalogo = TWD.resolverItemCatalogo;
    const regras = ns.regras;

    const ATRIBUTOS_IDS = ["vigor", "agilidade", "perspicacia", "empatia"];
    const PERICIAS_IDS = Object.keys(regras.MAPA_PERICIAS);

    const CHAVE_MODO_INV = "twd-modo-inventario-ui";
    let pjAtivoId = null;
    let bloqueadoEdicao = false;
    let carregandoDOM = false;
    let modoInventario = (() => {
        try { return localStorage.getItem(CHAVE_MODO_INV) === "tabela" ? "tabela" : "cards"; } catch (_e) { return "cards"; }
    })();

    const getCamp = () => ns.app.obterCampanha();
    const getPjAtivo = () => {
        const camp = getCamp();
        if (!camp || camp.personagens.length === 0) return null;
        return camp.personagens.find(p => p.id === pjAtivoId) || camp.personagens[0];
    };

    function formatarEspacos(val) {
        if (val === "" || val === null || val === undefined) return "";
        const num = regras.parseNumeroFlexivel(val);
        return Number.isFinite(num) ? String(regras.arredondarEspacos(num)) : "";
    }

    function formatarBonusEquip(item) {
        if (!item) return "";
        const b = String(item.bonus || "").trim();
        if (!b || b === "0") return "0";
        return item.periciaNome ? `${b} (${item.periciaNome})` : b;
    }

    function popularCatalogos() {
        const dlEq = document.getElementById("datalist-equipamentos");
        if (dlEq) {
            dlEq.innerHTML = "";
            catalogoEquipamentos.forEach(it => {
                const o = document.createElement("option");
                o.value = it.nome;
                dlEq.appendChild(o);
            });
        }
        const dlArmas = document.getElementById("datalist-armas");
        const selArma = document.getElementById("catalogo-arma-rapida");
        if (dlArmas) dlArmas.innerHTML = "";
        if (selArma) {
            selArma.innerHTML = '<option value="">+ Adicionar arma do catálogo...</option>';
            catalogoArmas.forEach(a => {
                if (dlArmas) {
                    const o = document.createElement("option");
                    o.value = a.nome;
                    dlArmas.appendChild(o);
                }
                const os = document.createElement("option");
                os.value = a.nome;
                os.textContent = `${a.nome} (Dano ${a.dano} | ${a.bonus} | ${a.alcance} | ${a.espacos} esp.)`;
                selArma.appendChild(os);
            });
        }
        const dlAmd = document.getElementById("datalist-armaduras");
        const selAmd = document.getElementById("catalogo-armadura-rapida");
        if (dlAmd) dlAmd.innerHTML = "";
        if (selAmd) {
            selAmd.innerHTML = '<option value="">+ Adicionar armadura do catálogo...</option>';
            catalogoArmaduras.forEach(a => {
                if (dlAmd) {
                    const o = document.createElement("option");
                    o.value = a.nome;
                    dlAmd.appendChild(o);
                }
                const os = document.createElement("option");
                os.value = a.nome;
                os.textContent = `${a.nome} (Prot. ${a.protecao} | Pen. ${a.penalidade} | ${a.espacos} esp.)`;
                selAmd.appendChild(os);
            });
        }
    }

    function preencherSeletor(id, opcoes, textoInicial) {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = "";
        const init = document.createElement("option");
        init.value = "";
        init.textContent = textoInicial;
        sel.appendChild(init);
        opcoes.forEach(txt => {
            const o = document.createElement("option");
            o.value = txt;
            o.textContent = txt;
            sel.appendChild(o);
        });
    }

    function preencherTalentos(talentosArq = [], marcados = []) {
        const lista = document.getElementById("lista-talentos");
        if (!lista) return;
        lista.innerHTML = "";

        const add = (nome, destaque) => {
            const label = document.createElement("label");
            if (destaque) label.classList.add("talento-destaque");
            const chk = document.createElement("input");
            chk.type = "checkbox";
            chk.className = "talento-arquetipo";
            chk.value = nome;
            chk.checked = marcados.includes(nome);
            chk.disabled = bloqueadoEdicao;
            chk.addEventListener("change", () => {
                if (bloqueadoEdicao) return;
                atualizarTextoTalentos();
                salvarPjDoDOM("talentos");
                atualizarRegrasECalculos();
            });
            label.append(chk, document.createTextNode(" " + nome));
            lista.appendChild(label);
        };

        if (talentosArq.length > 0) {
            const s1 = document.createElement("div");
            s1.className = "separador-talentos";
            s1.textContent = "Talentos do Arquétipo";
            lista.appendChild(s1);
            talentosArq.forEach(t => add(t, true));
        }
        const s2 = document.createElement("div");
        s2.className = "separador-talentos";
        s2.textContent = "Talentos Gerais";
        lista.appendChild(s2);
        talentosGerais.forEach(t => add(t, false));
    }

    function obterTalentosMarcados() {
        return Array.from(document.querySelectorAll("#lista-talentos .talento-arquetipo:checked")).map(i => i.value);
    }

    function atualizarTextoTalentos() {
        const campo = document.getElementById("pj-talentos");
        if (!campo) return;
        campo.value = obterTalentosMarcados().map(n => {
            return `${n}\n${descricoesTalentos[n] || "Descrição não cadastrada."}`;
        }).join("\n\n------------------------------\n\n");
    }

    function destacarArquetipo(config) {
        document.querySelectorAll("#vista-personagens .principal-arquetipo").forEach(el => el.classList.remove("principal-arquetipo"));
        if (!config) return;
        const g = document.querySelector(`#vista-personagens [data-grupo-atributo="${config.atributoId}"]`);
        if (g) g.classList.add("principal-arquetipo");
        const p = document.querySelector(`#vista-personagens [data-pericia-label="${config.periciaId}"]`);
        if (p) p.classList.add("principal-arquetipo");
    }

    function definirVidaVisual(valor) {
        const nivel = [0, 1, 2, 3].includes(Number(valor)) ? Number(valor) : 3;
        document.querySelectorAll("#vista-personagens .check-vida").forEach(chk => {
            const v = Number(chk.dataset.vida);
            const marcado = v === nivel;
            chk.checked = marcado;
            const lbl = chk.closest("label");
            if (lbl) {
                lbl.classList.toggle("ativo", marcado && v > 0);
                lbl.classList.toggle("ativo-incapacitado", marcado && v === 0);
            }
        });
        document.getElementById("pj-bloco-vida")?.classList.toggle("incapacitado", nivel === 0);
        const alerta = document.getElementById("pj-alerta-incapacitado");
        if (alerta) alerta.hidden = nivel !== 0;
    }

    function obterVidaAtualDOM() {
        const m = document.querySelector("#vista-personagens .check-vida:checked");
        return m ? Number(m.dataset.vida) : 3;
    }

    function opcoesEquipArq() {
        const arq = document.getElementById("pj-arquetipo")?.value || "";
        return arquetipos[arq]?.equipamentos || [];
    }

    function preencherSelectOrigemEquip(sel, atual = "") {
        const lista = opcoesEquipArq();
        sel.innerHTML = '<option value="">Escolha o equipamento</option>';
        lista.forEach(nome => {
            const o = document.createElement("option");
            o.value = nome;
            o.textContent = nome;
            sel.appendChild(o);
        });
        sel.value = lista.includes(atual) ? atual : "";
    }

    function transferirItemParaRefugio(tipo, itemObj, removerCallback) {
        if (bloqueadoEdicao) return;
        const camp = getCamp();
        const pj = getPjAtivo();
        if (!camp || !pj || !String(itemObj.nome || "").trim()) return;

        const categoriaMap = { arma: "Arma", armadura: "Armadura", equipamento: "Geral" };
        let cat = categoriaMap[tipo] || "Geral";
        const detCat = TWD.obterDetalhesItem ? TWD.obterDetalhesItem(itemObj, tipo) : null;
        if (detCat && ns.catalogoVisual?.mapearCategoriaRefugio) {
            cat = ns.catalogoVisual.mapearCategoriaRefugio(detCat.subcategoria, detCat.tipo);
        } else if (tipo === "equipamento" && /m[eé]dic|analg[eé]sico|erva|droga/i.test(itemObj.nome)) cat = "Médico";
        else if (tipo === "equipamento" && /ferramenta|gazua|cabra|corda/i.test(itemObj.nome)) cat = "Ferramenta";
        else if (tipo === "equipamento" && /carro|jipe|moto|mobilete|limusine|bicicleta/i.test(itemObj.nome)) cat = "Veículo";

        const obsPartes = [];
        if (itemObj.dano) obsPartes.push(`Dano ${itemObj.dano}`);
        if (itemObj.protecao) obsPartes.push(`Prot. ${itemObj.protecao}`);
        if (itemObj.penalidade && itemObj.penalidade !== "0") obsPartes.push(`Pen. ${itemObj.penalidade}`);
        if (itemObj.bonus) obsPartes.push(`Bônus ${itemObj.bonus}`);
        if (itemObj.alcance) obsPartes.push(`Alc. ${itemObj.alcance}`);
        if (itemObj.espacos !== undefined && itemObj.espacos !== "") obsPartes.push(`${itemObj.espacos} esp.`);
        obsPartes.push(`De: ${pj.identificacao.nome || "PJ"}`);

        const localPadrao = tipo === "arma" ? "Arsenal" : "Depósito Geral";
        const observacoes = obsPartes.join(" | ");
        const sess = ns.permissions.obterSessao();

        if (ns.permissions.ehJogador() && sess.bloqueadoPorRede && !camp.edicaoColetiva) {
            ns.syncManager.enviarEventoCliente("REFUGE_DEPOSIT_ITEM", {
                pjId: pj.id,
                tipo,
                item: { tipo, ...itemObj },
                categoria: cat,
                local: localPadrao,
                observacoes
            });
            ns.app.definirStatus(`Guardando "${itemObj.nome}" no estoque do Refúgio...`);
            return;
        }

        camp.refugio.itensRefugio.push({
            id: ns.db.gerarId("item"),
            nome: itemObj.nome,
            categoria: cat,
            quantidade: 1,
            local: localPadrao,
            observacoes,
            dadosOrigem: { tipo, ...itemObj }
        });

        removerCallback();
        salvarPjDoDOM(tipo === "arma" ? "armas" : (tipo === "armadura" ? "armaduras" : "equipamentos"));
        ns.app.emitirPatch("refugio", "", "itensRefugio", camp.refugio.itensRefugio);
        ns.app.notificarAlteracaoGlobal("refugio");
        ns.app.definirStatus(`"${itemObj.nome}" movido para o estoque do Refúgio!`);
        atualizarRegrasECalculos();
    }

    function adicionarLinhaEquipamento(dado = {}) {
        const tbody = document.getElementById("pj-tabela-equipamentos");
        const tr = document.createElement("tr");
        if (dado._ofertaId) tr.dataset.ofertaId = String(dado._ofertaId);

        const tdOrig = document.createElement("td");
        tdOrig.className = "ocultar-impressao";
        const sel = document.createElement("select");
        sel.className = "equipamento-arquetipo";
        preencherSelectOrigemEquip(sel, dado.origem || "");
        sel.addEventListener("change", () => aoSelecionarEquipArq(sel, tr));
        tdOrig.appendChild(sel);

        const tdNome = document.createElement("td");
        const inpNome = document.createElement("input");
        inpNome.type = "text";
        inpNome.className = "equipamento-personagem";
        inpNome.setAttribute("list", "datalist-equipamentos");
        inpNome.placeholder = "Equipamento";
        inpNome.value = dado.nome ?? "";
        inpNome.addEventListener("change", () => autopreencherEquip(tr));
        tdNome.appendChild(inpNome);

        const tdBonus = document.createElement("td");
        const inpBonus = document.createElement("input");
        inpBonus.type = "text";
        inpBonus.className = "equipamento-bonus";
        inpBonus.placeholder = "Bônus";
        inpBonus.value = dado.bonus ?? "";
        tdBonus.appendChild(inpBonus);

        const tdEsp = document.createElement("td");
        tdEsp.className = "celula-numero";
        const inpEsp = document.createElement("input");
        inpEsp.type = "number";
        inpEsp.className = "equipamento-espacos";
        inpEsp.step = "0.5";
        inpEsp.min = "0";
        inpEsp.value = formatarEspacos(dado.espacos);
        tdEsp.appendChild(inpEsp);

        const tdAcao = document.createElement("td");
        tdAcao.className = "coluna-acao-dupla ocultar-impressao";
        const btnDet = document.createElement("button");
        btnDet.type = "button";
        btnDet.className = "btn-mini-icone";
        btnDet.title = "Expandir detalhes do item";
        const icDetEq = ns.icons?.criar("zoom-in", { tamanho: 14 });
        if (icDetEq) btnDet.replaceChildren(icDetEq); else btnDet.textContent = "Ver";
        btnDet.addEventListener("click", () => {
            const obj = { origem: sel.value, nome: inpNome.value.trim(), bonus: inpBonus.value.trim(), espacos: inpEsp.value };
            if (!obj.nome) return;
            ns.catalogoVisual?.abrirDetalhesItem(obj, "equipamento");
        });
        const btnRef = document.createElement("button");
        btnRef.type = "button";
        btnRef.className = "btn-mini-icone btn-editar-pj";
        btnRef.title = "Enviar para o Estoque do Refúgio";
        btnRef.replaceChildren(ns.icones.criar("acao-guardar-refugio"));
        btnRef.addEventListener("click", () => {
            const obj = { origem: sel.value, nome: inpNome.value.trim(), bonus: inpBonus.value.trim(), espacos: inpEsp.value, ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {}) };
            if (!obj.nome) return;
            transferirItemParaRefugio("equipamento", obj, () => {
                sel.value = ""; inpNome.value = ""; inpBonus.value = ""; inpEsp.value = "";
                delete tr.dataset.ofertaId;
            });
        });
        const btnRem = document.createElement("button");
        btnRem.type = "button";
        btnRem.className = "btn-remover-linha btn-editar-pj";
        btnRem.textContent = "×";
        btnRem.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            if (tbody.rows.length > 3) tr.remove();
            else { sel.value = ""; inpNome.value = ""; inpBonus.value = ""; inpEsp.value = ""; delete tr.dataset.ofertaId; }
            atualizarRegrasECalculos();
            salvarPjDoDOM("equipamentos");
        });
        const btnTroca = document.createElement("button");
        btnTroca.type = "button";
        btnTroca.className = "btn-mini-icone btn-editar-pj";
        btnTroca.title = "Enviar / Trocar com outro PJ";
        btnTroca.replaceChildren(ns.icones.criar("acao-trocar"));
        btnTroca.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            const pj = getPjAtivo();
            const obj = { origem: sel.value, nome: inpNome.value.trim(), bonus: inpBonus.value.trim(), espacos: inpEsp.value };
            if (!pj || !obj.nome) return;
            ns.imersao?.abrirModalTrocaJogador({
                remetentePjId: pj.id,
                tipoItem: "equipamento",
                itemObj: obj,
                removerOrigemCallback: () => {
                    sel.value = ""; inpNome.value = ""; inpBonus.value = ""; inpEsp.value = "";
                    delete tr.dataset.ofertaId;
                    atualizarRegrasECalculos();
                    salvarPjDoDOM("equipamentos");
                }
            });
        });
        tdAcao.append(btnDet, btnRef, btnTroca, btnRem);

        tr.append(tdOrig, tdNome, tdBonus, tdEsp, tdAcao);
        tbody.appendChild(tr);
        return tr;
    }

    function adicionarLinhaArma(dado = {}) {
        const tbody = document.getElementById("pj-tabela-armas");
        const tr = document.createElement("tr");
        if (dado._ofertaId) tr.dataset.ofertaId = String(dado._ofertaId);

        const tdNome = document.createElement("td");
        const inpNome = document.createElement("input");
        inpNome.type = "text";
        inpNome.className = "arma-nome";
        inpNome.setAttribute("list", "datalist-armas");
        inpNome.placeholder = "Arma";
        inpNome.value = dado.nome ?? "";
        inpNome.addEventListener("change", () => autopreencherArma(tr));
        tdNome.appendChild(inpNome);

        const tdDano = document.createElement("td");
        const inpDano = document.createElement("input");
        inpDano.type = "text";
        inpDano.className = "arma-dano";
        inpDano.value = dado.dano ?? "";
        tdDano.appendChild(inpDano);

        const tdBonus = document.createElement("td");
        const inpBonus = document.createElement("input");
        inpBonus.type = "text";
        inpBonus.className = "arma-bonus";
        inpBonus.value = dado.bonus ?? "";
        tdBonus.appendChild(inpBonus);

        const tdAlc = document.createElement("td");
        const inpAlc = document.createElement("input");
        inpAlc.type = "text";
        inpAlc.className = "arma-alcance";
        inpAlc.value = dado.alcance ?? "";
        tdAlc.appendChild(inpAlc);

        const tdMun = document.createElement("td");
        tdMun.className = "celula-municao";
        const wrapMun = document.createElement("div");
        wrapMun.className = "municao-stepper";
        const btnMunM = document.createElement("button");
        btnMunM.type = "button"; btnMunM.className = "btn-step-mini ocultar-impressao btn-editar-pj"; btnMunM.textContent = "−";
        const inpMun = document.createElement("input");
        inpMun.type = "number"; inpMun.className = "arma-municao"; inpMun.min = "0"; inpMun.value = String(Math.max(0, parseInt(dado.municao, 10) || 0));
        const btnMunP = document.createElement("button");
        btnMunP.type = "button"; btnMunP.className = "btn-step-mini ocultar-impressao btn-editar-pj"; btnMunP.textContent = "+";
        btnMunM.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            inpMun.value = String(Math.max(0, (parseInt(inpMun.value, 10) || 0) - 1));
            salvarPjDoDOM("armas");
        });
        btnMunP.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            inpMun.value = String((parseInt(inpMun.value, 10) || 0) + 1);
            salvarPjDoDOM("armas");
        });
        wrapMun.append(btnMunM, inpMun, btnMunP);
        tdMun.appendChild(wrapMun);

        const tdEsp = document.createElement("td");
        tdEsp.className = "celula-numero";
        const inpEsp = document.createElement("input");
        inpEsp.type = "number";
        inpEsp.className = "arma-espacos";
        inpEsp.step = "0.5";
        inpEsp.min = "0";
        inpEsp.value = formatarEspacos(dado.espacos);
        tdEsp.appendChild(inpEsp);

        const tdAcao = document.createElement("td");
        tdAcao.className = "coluna-acao-dupla ocultar-impressao";
        const btnDetArma = document.createElement("button");
        btnDetArma.type = "button";
        btnDetArma.className = "btn-mini-icone";
        btnDetArma.title = "Expandir detalhes da arma";
        const icDetArma = ns.icons?.criar("zoom-in", { tamanho: 14 });
        if (icDetArma) btnDetArma.replaceChildren(icDetArma); else btnDetArma.textContent = "Ver";
        btnDetArma.addEventListener("click", () => {
            const obj = { nome: inpNome.value.trim(), dano: inpDano.value.trim(), bonus: inpBonus.value.trim(), alcance: inpAlc.value.trim(), espacos: inpEsp.value, municao: parseInt(inpMun.value, 10) || 0 };
            if (!obj.nome) return;
            ns.catalogoVisual?.abrirDetalhesItem(obj, "arma");
        });
        const btnRef = document.createElement("button");
        btnRef.type = "button";
        btnRef.className = "btn-mini-icone btn-editar-pj";
        btnRef.title = "Enviar arma para o Refúgio";
        btnRef.replaceChildren(ns.icones.criar("acao-guardar-refugio"));
        btnRef.addEventListener("click", () => {
            const obj = { nome: inpNome.value.trim(), dano: inpDano.value.trim(), bonus: inpBonus.value.trim(), alcance: inpAlc.value.trim(), espacos: inpEsp.value, municao: inpMun.value, ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {}) };
            if (!obj.nome) return;
            transferirItemParaRefugio("arma", obj, () => {
                inpNome.value = ""; inpDano.value = ""; inpBonus.value = ""; inpAlc.value = ""; inpEsp.value = ""; inpMun.value = "0";
                delete tr.dataset.ofertaId;
            });
        });
        const btnTroca = document.createElement("button");
        btnTroca.type = "button";
        btnTroca.className = "btn-mini-icone btn-editar-pj";
        btnTroca.title = "Enviar / Trocar arma com outro PJ";
        btnTroca.replaceChildren(ns.icones.criar("acao-trocar"));
        btnTroca.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            const pj = getPjAtivo();
            const obj = { nome: inpNome.value.trim(), dano: inpDano.value.trim(), bonus: inpBonus.value.trim(), alcance: inpAlc.value.trim(), espacos: inpEsp.value, municao: parseInt(inpMun.value, 10) || 0 };
            if (!pj || !obj.nome) return;
            ns.imersao?.abrirModalTrocaJogador({
                remetentePjId: pj.id,
                tipoItem: "arma",
                itemObj: obj,
                removerOrigemCallback: () => {
                    inpNome.value = ""; inpDano.value = ""; inpBonus.value = ""; inpAlc.value = ""; inpEsp.value = ""; inpMun.value = "0";
                    delete tr.dataset.ofertaId;
                    atualizarRegrasECalculos();
                    salvarPjDoDOM("armas");
                }
            });
        });
        const btnRem = document.createElement("button");
        btnRem.type = "button";
        btnRem.className = "btn-remover-linha btn-editar-pj";
        btnRem.textContent = "×";
        btnRem.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            if (tbody.rows.length > 3) tr.remove();
            else { inpNome.value = ""; inpDano.value = ""; inpBonus.value = ""; inpAlc.value = ""; inpEsp.value = ""; inpMun.value = "0"; delete tr.dataset.ofertaId; }
            atualizarRegrasECalculos();
            salvarPjDoDOM("armas");
        });
        tdAcao.append(btnDetArma, btnRef, btnTroca, btnRem);

        tr.append(tdNome, tdDano, tdBonus, tdAlc, tdMun, tdEsp, tdAcao);
        tbody.appendChild(tr);
        return tr;
    }

    function adicionarLinhaArmadura(dado = {}) {
        const tbody = document.getElementById("pj-tabela-armaduras");
        const tr = document.createElement("tr");
        if (dado._ofertaId) tr.dataset.ofertaId = String(dado._ofertaId);

        const tdNome = document.createElement("td");
        const inpNome = document.createElement("input");
        inpNome.type = "text";
        inpNome.className = "armadura-nome";
        inpNome.setAttribute("list", "datalist-armaduras");
        inpNome.placeholder = "Armadura";
        inpNome.value = dado.nome ?? "";
        inpNome.addEventListener("change", () => autopreencherArmadura(tr));
        tdNome.appendChild(inpNome);

        const tdProt = document.createElement("td");
        const inpProt = document.createElement("input");
        inpProt.type = "text";
        inpProt.className = "armadura-protecao";
        inpProt.value = dado.protecao ?? "";
        tdProt.appendChild(inpProt);

        const tdPen = document.createElement("td");
        const inpPen = document.createElement("input");
        inpPen.type = "text";
        inpPen.className = "armadura-penalidade";
        inpPen.value = dado.penalidade ?? "";
        tdPen.appendChild(inpPen);

        const tdEsp = document.createElement("td");
        tdEsp.className = "celula-numero";
        const inpEsp = document.createElement("input");
        inpEsp.type = "number";
        inpEsp.className = "armadura-espacos";
        inpEsp.step = "0.5";
        inpEsp.min = "0";
        inpEsp.value = formatarEspacos(dado.espacos);
        tdEsp.appendChild(inpEsp);

        const tdAcao = document.createElement("td");
        tdAcao.className = "coluna-acao-dupla ocultar-impressao";
        const btnDetAmd = document.createElement("button");
        btnDetAmd.type = "button";
        btnDetAmd.className = "btn-mini-icone";
        btnDetAmd.title = "Expandir detalhes da armadura";
        const icDetAmd = ns.icons?.criar("zoom-in", { tamanho: 14 });
        if (icDetAmd) btnDetAmd.replaceChildren(icDetAmd); else btnDetAmd.textContent = "Ver";
        btnDetAmd.addEventListener("click", () => {
            const obj = { nome: inpNome.value.trim(), protecao: inpProt.value.trim(), penalidade: inpPen.value.trim(), espacos: inpEsp.value };
            if (!obj.nome) return;
            ns.catalogoVisual?.abrirDetalhesItem(obj, "armadura");
        });
        const btnRef = document.createElement("button");
        btnRef.type = "button";
        btnRef.className = "btn-mini-icone btn-editar-pj";
        btnRef.title = "Enviar armadura para o Refúgio";
        btnRef.replaceChildren(ns.icones.criar("acao-guardar-refugio"));
        btnRef.addEventListener("click", () => {
            const obj = { nome: inpNome.value.trim(), protecao: inpProt.value.trim(), penalidade: inpPen.value.trim(), espacos: inpEsp.value, ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {}) };
            if (!obj.nome) return;
            transferirItemParaRefugio("armadura", obj, () => {
                inpNome.value = ""; inpProt.value = ""; inpPen.value = ""; inpEsp.value = "";
                delete tr.dataset.ofertaId;
            });
        });
        const btnTroca = document.createElement("button");
        btnTroca.type = "button";
        btnTroca.className = "btn-mini-icone btn-editar-pj";
        btnTroca.title = "Enviar / Trocar armadura com outro PJ";
        btnTroca.replaceChildren(ns.icones.criar("acao-trocar"));
        btnTroca.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            const pj = getPjAtivo();
            const obj = { nome: inpNome.value.trim(), protecao: inpProt.value.trim(), penalidade: inpPen.value.trim(), espacos: inpEsp.value };
            if (!pj || !obj.nome) return;
            ns.imersao?.abrirModalTrocaJogador({
                remetentePjId: pj.id,
                tipoItem: "armadura",
                itemObj: obj,
                removerOrigemCallback: () => {
                    inpNome.value = ""; inpProt.value = ""; inpPen.value = ""; inpEsp.value = "";
                    delete tr.dataset.ofertaId;
                    atualizarRegrasECalculos();
                    salvarPjDoDOM("armaduras");
                }
            });
        });
        const btnRem = document.createElement("button");
        btnRem.type = "button";
        btnRem.className = "btn-remover-linha btn-editar-pj";
        btnRem.textContent = "×";
        btnRem.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            if (tbody.rows.length > 2) tr.remove();
            else { inpNome.value = ""; inpProt.value = ""; inpPen.value = ""; inpEsp.value = ""; delete tr.dataset.ofertaId; }
            atualizarRegrasECalculos();
            salvarPjDoDOM("armaduras");
        });
        tdAcao.append(btnDetAmd, btnRef, btnTroca, btnRem);

        tr.append(tdNome, tdProt, tdPen, tdEsp, tdAcao);
        tbody.appendChild(tr);
        return tr;
    }

    function adicionarLinhaArmazenado(dado = {}) {
        const tbody = document.getElementById("pj-tabela-armazenados");
        const tr = document.createElement("tr");

        const tdNome = document.createElement("td");
        const inpNome = document.createElement("input");
        inpNome.type = "text";
        inpNome.className = "armazenado-nome";
        inpNome.placeholder = "Item";
        inpNome.value = dado.nome ?? "";
        tdNome.appendChild(inpNome);

        const tdLocal = document.createElement("td");
        const inpLocal = document.createElement("input");
        inpLocal.type = "text";
        inpLocal.className = "armazenado-local";
        inpLocal.placeholder = "Ex: Carro, Cabana";
        inpLocal.value = dado.local ?? "";
        tdLocal.appendChild(inpLocal);

        const tdLoc = document.createElement("td");
        const inpLoc = document.createElement("input");
        inpLoc.type = "text";
        inpLoc.className = "armazenado-localidade";
        inpLoc.placeholder = "Localidade";
        inpLoc.value = dado.localidade ?? "";
        tdLoc.appendChild(inpLoc);

        const tdCoord = document.createElement("td");
        const inpCoord = document.createElement("input");
        inpCoord.type = "text";
        inpCoord.className = "armazenado-coord";
        inpCoord.placeholder = "Ex: virginia:H8";
        inpCoord.title = "Vincule a um setor do mapa (ex: H8 ou georgia:C12) para exibir o ícone de Estoque Externo no mapa";
        inpCoord.value = dado.coordenadaMapa ?? "";
        tdCoord.appendChild(inpCoord);

        const tdAcao = document.createElement("td");
        tdAcao.className = "coluna-acao-dupla ocultar-impressao";
        const btnVer = document.createElement("button");
        btnVer.type = "button";
        btnVer.className = "btn-mini-icone";
        btnVer.title = "Ver no mapa";
        btnVer.replaceChildren(ns.icones.criar("acao-ver-mapa"));
        btnVer.addEventListener("click", () => {
            const raw = inpCoord.value.trim();
            if (!raw) return;
            let mapaId = getCamp().viagens.mapaAtivo;
            let setor = raw.toUpperCase();
            if (raw.includes(":")) {
                const [m, s] = raw.split(":");
                mapaId = m.trim().toLowerCase() === "georgia" ? "georgia" : "virginia";
                setor = (s || "").trim().toUpperCase();
            }
            ns.app.irParaSetorNoMapa(mapaId, setor);
        });
        const btnRem = document.createElement("button");
        btnRem.type = "button";
        btnRem.className = "btn-remover-linha btn-editar-pj";
        btnRem.textContent = "×";
        btnRem.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            if (tbody.rows.length > 3) tr.remove();
            else { inpNome.value = ""; inpLocal.value = ""; inpLoc.value = ""; inpCoord.value = ""; }
            salvarPjDoDOM("inventario");
            ns.app.notificarAlteracaoGlobal("viagem");
        });
        tdAcao.append(btnVer, btnRem);

        tr.append(tdNome, tdLocal, tdLoc, tdCoord, tdAcao);
        tbody.appendChild(tr);
        return tr;
    }

    function inserirArma(dadosArma, { espacosOverride = null, evitarDuplicata = true } = {}) {
        const tbody = document.getElementById("pj-tabela-armas");
        const linhas = Array.from(tbody.rows);
        const norm = TWD.normalizarTextoItem(dadosArma.nome);
        if (evitarDuplicata && linhas.some(tr => TWD.normalizarTextoItem(tr.querySelector(".arma-nome")?.value || "") === norm)) {
            return false;
        }
        let alvo = linhas.find(tr => !(tr.querySelector(".arma-nome")?.value || "").trim());
        if (!alvo) alvo = adicionarLinhaArma();
        alvo.querySelector(".arma-nome").value = dadosArma.nome;
        alvo.querySelector(".arma-dano").value = dadosArma.dano ?? "";
        alvo.querySelector(".arma-bonus").value = dadosArma.bonus ?? "";
        alvo.querySelector(".arma-alcance").value = dadosArma.alcance ?? "";
        alvo.querySelector(".arma-espacos").value = formatarEspacos(espacosOverride !== null ? espacosOverride : dadosArma.espacos);
        return true;
    }

    function inserirArmadura(dadosArmadura, { evitarDuplicata = true } = {}) {
        const tbody = document.getElementById("pj-tabela-armaduras");
        const linhas = Array.from(tbody.rows);
        const norm = TWD.normalizarTextoItem(dadosArmadura.nome);
        if (evitarDuplicata && linhas.some(tr => TWD.normalizarTextoItem(tr.querySelector(".armadura-nome")?.value || "") === norm)) {
            return false;
        }
        let alvo = linhas.find(tr => !(tr.querySelector(".armadura-nome")?.value || "").trim());
        if (!alvo) alvo = adicionarLinhaArmadura();
        alvo.querySelector(".armadura-nome").value = dadosArmadura.nome;
        alvo.querySelector(".armadura-protecao").value = dadosArmadura.protecao ?? "";
        alvo.querySelector(".armadura-penalidade").value = dadosArmadura.penalidade ?? "";
        alvo.querySelector(".armadura-espacos").value = formatarEspacos(dadosArmadura.espacos);
        return true;
    }

    function aoSelecionarEquipArq(sel, tr) {
        const val = sel.value;
        if (!val) return;
        const res = resolverItemCatalogo ? resolverItemCatalogo(val) : null;
        if (res && res.destino === "arma") {
            inserirArma(res.dados, { evitarDuplicata: true });
            sel.value = "";
            ns.app.definirStatus(`Arma "${res.dados.nome}" adicionada em Armas!`);
        } else if (res && res.destino === "armadura") {
            inserirArmadura(res.dados, { evitarDuplicata: true });
            sel.value = "";
            ns.app.definirStatus(`Armadura "${res.dados.nome}" adicionada em Armadura!`);
        } else if (res && res.destino === "equipamento") {
            const it = res.dados;
            tr.querySelector(".equipamento-personagem").value = it.nome;
            tr.querySelector(".equipamento-bonus").value = formatarBonusEquip(it);
            tr.querySelector(".equipamento-espacos").value = formatarEspacos(it.espacos);
            if (it.armaVinculada) {
                const armaCat = catalogoArmas.find(a => TWD.normalizarTextoItem(a.nome) === TWD.normalizarTextoItem(it.armaVinculada));
                if (armaCat) inserirArma(armaCat, { espacosOverride: 0, evitarDuplicata: true });
            }
            ns.app.definirStatus(`"${it.nome}" preenchido!`);
        } else {
            tr.querySelector(".equipamento-personagem").value = val;
            tr.querySelector(".equipamento-espacos").value = "1";
        }
        atualizarRegrasECalculos();
        salvarPjDoDOM("*");
    }

    function autopreencherEquip(tr) {
        const n = tr.querySelector(".equipamento-personagem");
        const b = tr.querySelector(".equipamento-bonus");
        const e = tr.querySelector(".equipamento-espacos");
        const res = resolverItemCatalogo ? resolverItemCatalogo(n.value) : null;
        if (res && res.destino === "equipamento") {
            if (!b.value.trim()) b.value = formatarBonusEquip(res.dados);
            if (e.value === "") e.value = formatarEspacos(res.dados.espacos);
            atualizarRegrasECalculos();
        }
    }

    function autopreencherArma(tr) {
        const n = tr.querySelector(".arma-nome");
        const arma = catalogoArmas.find(a => TWD.normalizarTextoItem(a.nome) === TWD.normalizarTextoItem(n.value));
        if (!arma) return;
        const d = tr.querySelector(".arma-dano"), b = tr.querySelector(".arma-bonus"), al = tr.querySelector(".arma-alcance"), e = tr.querySelector(".arma-espacos");
        if (!d.value.trim()) d.value = arma.dano;
        if (!b.value.trim()) b.value = arma.bonus;
        if (!al.value.trim()) al.value = arma.alcance;
        if (e.value === "") e.value = formatarEspacos(arma.espacos);
        atualizarRegrasECalculos();
    }

    function autopreencherArmadura(tr) {
        const n = tr.querySelector(".armadura-nome");
        const amd = catalogoArmaduras.find(a => TWD.normalizarTextoItem(a.nome) === TWD.normalizarTextoItem(n.value));
        if (!amd) return;
        const p = tr.querySelector(".armadura-protecao"), pen = tr.querySelector(".armadura-penalidade"), e = tr.querySelector(".armadura-espacos");
        if (!p.value.trim()) p.value = amd.protecao;
        if (!pen.value.trim()) pen.value = amd.penalidade;
        if (e.value === "") e.value = formatarEspacos(amd.espacos);
        atualizarRegrasECalculos();
    }

    function lerAtributosDOM() {
        const obj = {};
        ATRIBUTOS_IDS.forEach(id => {
            const el = document.getElementById(`attr-${id}`);
            const v = Math.max(0, Math.min(5, parseInt(el?.value, 10) || 0));
            obj[id] = v;
        });
        return obj;
    }

    function lerPericiasDOM() {
        const obj = {};
        PERICIAS_IDS.forEach(id => {
            const el = document.getElementById(`pericia-${id}`);
            const v = Math.max(0, Math.min(5, parseInt(el?.value, 10) || 0));
            obj[id] = v;
        });
        return obj;
    }

    function lerEquipamentosDOM() {
        return Array.from(document.getElementById("pj-tabela-equipamentos").rows).map(tr => {
            const nome = tr.querySelector(".equipamento-personagem")?.value || "";
            return {
                origem: tr.querySelector(".equipamento-arquetipo")?.value || "",
                nome,
                bonus: tr.querySelector(".equipamento-bonus")?.value || "",
                espacos: tr.querySelector(".equipamento-espacos")?.value || "",
                ...(nome.trim() && tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
            };
        });
    }

    function lerArmasDOM() {
        return Array.from(document.getElementById("pj-tabela-armas").rows).map(tr => {
            const nome = tr.querySelector(".arma-nome")?.value || "";
            return {
                nome,
                dano: tr.querySelector(".arma-dano")?.value || "",
                bonus: tr.querySelector(".arma-bonus")?.value || "",
                alcance: tr.querySelector(".arma-alcance")?.value || "",
                espacos: tr.querySelector(".arma-espacos")?.value || "",
                municao: Math.max(0, parseInt(tr.querySelector(".arma-municao")?.value, 10) || 0),
                ...(nome.trim() && tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
            };
        });
    }

    function lerArmadurasDOM() {
        return Array.from(document.getElementById("pj-tabela-armaduras").rows).map(tr => {
            const nome = tr.querySelector(".armadura-nome")?.value || "";
            return {
                nome,
                protecao: tr.querySelector(".armadura-protecao")?.value || "",
                penalidade: tr.querySelector(".armadura-penalidade")?.value || "",
                espacos: tr.querySelector(".armadura-espacos")?.value || "",
                ...(nome.trim() && tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
            };
        });
    }

    function lerArmazenadosDOM() {
        return Array.from(document.getElementById("pj-tabela-armazenados").rows).map(tr => ({
            nome: tr.querySelector(".armazenado-nome")?.value || "",
            local: tr.querySelector(".armazenado-local")?.value || "",
            localidade: tr.querySelector(".armazenado-localidade")?.value || "",
            coordenadaMapa: tr.querySelector(".armazenado-coord")?.value || ""
        }));
    }

    function atualizarRegrasECalculos() {
        const atributos = lerAtributosDOM();
        const pericias = lerPericiasDOM();
        const equipamentos = lerEquipamentosDOM();
        const armas = lerArmasDOM();
        const armaduras = lerArmadurasDOM();
        const talentos = obterTalentosMarcados();
        const arq = document.getElementById("pj-arquetipo")?.value || "";

        ATRIBUTOS_IDS.forEach(id => {
            const s = document.querySelector(`#vista-personagens [data-rolar-tipo="atributo"][data-rolar-id="${id}"]`);
            if (s) s.textContent = `${atributos[id]}d6`;
        });

        const pj = getPjAtivo();
        const { paradas, impactoLesoes } = regras.calcularParadasDeDados({ atributos, pericias, armaduras, equipamentos, vida: pj?.vida || null });
        PERICIAS_IDS.forEach(id => {
            const info = paradas[id];
            const s = document.querySelector(`#vista-personagens [data-rolar-tipo="pericia"][data-rolar-id="${id}"]`);
            if (s && info) {
                s.textContent = `${info.paradaTotal}d6`;
                s.title = `${info.formulaTexto} — clique para rolar`;
            }
            const m = document.getElementById(`mod-${id}`);
            if (m && info) {
                const tags = [];
                m.className = "mod-pericia";
                if (info.penalidadeArmaduraAplicada > 0) { tags.push(`-${info.penalidadeArmaduraAplicada} arm.`); m.classList.add("penalidade"); }
                if (info.penalidadeLesoesAplicada > 0) { tags.push(`-${info.penalidadeLesoesAplicada} les.`); m.classList.add("penalidade"); }
                if (info.maiorBonusEquipamento > 0) { tags.push(`+${info.maiorBonusEquipamento} eq.`); if (!m.classList.contains("penalidade")) m.classList.add("bonus"); }
                m.textContent = tags.join(" | ");
            }
        });
        if (pj && impactoLesoes) {
            ATRIBUTOS_IDS.forEach(id => {
                const s = document.querySelector(`#vista-personagens [data-rolar-tipo="atributo"][data-rolar-id="${id}"]`);
                if (s) {
                    const total = Math.max(0, (atributos[id] || 0) - impactoLesoes.penalidadeAbs);
                    s.textContent = `${total}d6`;
                    s.title = impactoLesoes.penalidadeAbs > 0
                        ? `${regras.NOMES_ATRIBUTOS[id]} ${atributos[id] || 0} - ${impactoLesoes.penalidadeAbs} lesões`
                        : "Clique para rolar atributo";
                }
            });
        }

        const cri = regras.validarPontosCriacao({ atributos, pericias, arquetipoChave: arq });
        const ca = document.getElementById("pj-contador-atributos");
        const cp = document.getElementById("pj-contador-pericias");
        const av = document.getElementById("pj-avisos-criacao");
        if (ca) {
            ca.textContent = `Atributos: ${cri.somaAtributos} / ${cri.metaAtributos}`;
            ca.className = "badge-criacao" + (cri.statusAtributos === "completo" && !cri.avisosAtributos.length ? " ok" : (cri.statusAtributos === "evolucao" || cri.avisosAtributos.length ? " alerta" : ""));
        }
        if (cp) {
            cp.textContent = `Perícias: ${cri.somaPericias} / ${cri.metaPericias}`;
            cp.className = "badge-criacao" + (cri.statusPericias === "completo" && !cri.avisosPericias.length ? " ok" : (cri.statusPericias === "evolucao" || cri.avisosPericias.length ? " alerta" : ""));
        }
        if (av) {
            const lista = [...cri.avisosAtributos, ...cri.avisosPericias];
            av.textContent = lista.length ? `Aviso: ${lista.join(" • ")}` : "";
        }

        const sob = regras.calcularSobrecarga({ vigor: atributos.vigor, talentosSelecionados: talentos, equipamentos, armas, armaduras });
        const inpS = document.getElementById("pj-sobrecarga");
        const spC = document.getElementById("pj-capacidade-sobrecarga");
        const cx = document.getElementById("pj-caixa-sobrecarga");
        const dt = document.getElementById("pj-detalhe-sobrecarga");
        if (inpS) inpS.value = sob.ocupado;
        if (spC) spC.textContent = sob.capacidade;
        if (cx) cx.classList.toggle("sobrecarregado", sob.sobrecarregado);
        if (dt) {
            const f = sob.temCarregador ? "Vigor + 2 + 1 (Carregador)" : "Vigor + 2";
            dt.textContent = sob.sobrecarregado ? `SOBRECARREGADO! (${f})` : `Capacidade: ${f}`;
        }
    }

    function salvarPjDoDOM(caminhoPatch = "*") {
        if (carregandoDOM || bloqueadoEdicao) return;
        const pj = getPjAtivo();
        if (!pj) return;

        pj.atualizadoEm = new Date().toISOString();
        const selTipo = document.getElementById("pj-tipo-personagem");
        if (selTipo) pj.tipoPersonagem = selTipo.value === "pnj" ? "pnj" : "pj";
        const inpSegPnj = document.getElementById("pj-segredo-pnj");
        if (inpSegPnj && ns.permissions.ehMestre()) pj.segredoPnj = inpSegPnj.value;
        pj.suprimentosPessoais = {
            racoes: Math.max(0, parseInt(document.getElementById("pj-sup-racoes")?.value, 10) || 0),
            agua: Math.max(0, parseInt(document.getElementById("pj-sup-agua")?.value, 10) || 0)
        };
        pj.identificacao.nome = document.getElementById("pj-nome").value;
        pj.identificacao.arquetipo = document.getElementById("pj-arquetipo").value;
        pj.identificacao.descricao = document.getElementById("pj-descricao").value;
        pj.statusExpedicao = Boolean(document.getElementById("pj-em-expedicao").checked);
        pj.relacionamentos = {
            pjAncora: document.getElementById("pj-ancora").value,
            pnjAncora: document.getElementById("pnj-ancora").value,
            relacionamentoArquetipo: document.getElementById("pj-relacionamento-arquetipo").value,
            anotacoes: document.getElementById("pj-anotacoes").value
        };
        pj.motivacaoPeculiaridades = {
            escolhaMotivacao: document.getElementById("pj-escolha-motivacao").value,
            motivacao: document.getElementById("pj-motivacao").value,
            escolhaProblema: document.getElementById("pj-escolha-problema").value,
            peculiaridades: document.getElementById("pj-peculiaridades").value
        };
        pj.atributos = lerAtributosDOM();
        pj.pericias = lerPericiasDOM();
        pj.talentos = {
            selecionados: obterTalentosMarcados(),
            texto: document.getElementById("pj-talentos").value
        };
        pj.vida = {
            ...pj.vida,
            atual: obterVidaAtualDOM(),
            lesoes: document.getElementById("pj-lesoes").value,
            lesoesAtivas: Array.isArray(pj.vida?.lesoesAtivas) ? pj.vida.lesoesAtivas : [],
            morto: Boolean(pj.vida?.morto)
        };
        pj.recursos = {
            estresse: Math.max(0, parseInt(document.getElementById("pj-estresse").value, 10) || 0),
            experiencia: Math.max(0, parseInt(document.getElementById("pj-experiencia").value, 10) || 0)
        };
        pj.equipamentos = lerEquipamentosDOM();
        pj.armas = lerArmasDOM();
        pj.armaduras = lerArmadurasDOM();
        pj.inventario = {
            armazenados: lerArmazenadosDOM(),
            itensMinusculos: document.getElementById("pj-itens-minusculos").value
        };

        // Mantém expedição sincronizada bidirecionalmente
        const exp = getCamp().viagens.expedicaoAtual;
        const idxExp = exp.indexOf(pj.id);
        if (pj.statusExpedicao && idxExp < 0) exp.push(pj.id);
        else if (!pj.statusExpedicao && idxExp >= 0) exp.splice(idxExp, 1);

        atualizarSeletorPjs();

        if (caminhoPatch === "vida.atual") {
            ns.app.emitirPatch("personagem", pj.id, "vida.atual", pj.vida.atual);
        } else if (caminhoPatch === "recursos.estresse") {
            ns.app.emitirPatch("personagem", pj.id, "recursos.estresse", pj.recursos.estresse);
        } else {
            ns.app.emitirPatch("personagem", pj.id, "*", pj);
        }

        if (caminhoPatch === "statusExpedicao") {
            ns.app.emitirPatch("viagens", "", "expedicaoAtual", exp);
        }

        ns.app.agendarSalvamento();
        ns.app.notificarAlteracaoGlobal("personagens");
        ns.imersao?.atualizarVinhetaCritica();
    }

    function filtrarListaPjs(camp) {
        const lista = Array.isArray(camp?.personagens) ? camp.personagens : [];
        if (!ns.permissions.ehMestre()) return lista;
        const filtro = document.getElementById("filtro-lista-pjs")?.value || "todos";
        if (filtro === "pj") return lista.filter(p => p.tipoPersonagem !== "pnj");
        if (filtro === "pnj") return lista.filter(p => p.tipoPersonagem === "pnj");
        if (filtro === "ocultos") return lista.filter(p => p.visibilidade === "mestre");
        if (filtro === "refugio") return lista.filter(p => (p.vinculoRefugio || (p.tipoPersonagem === "pnj" ? "nenhum" : "principal")) === "principal");
        if (filtro === "sem-refugio") return lista.filter(p => (p.vinculoRefugio || (p.tipoPersonagem === "pnj" ? "nenhum" : "principal")) !== "principal");
        return lista;
    }

    function popularSelectVinculoRefugio(sel, camp, valorAtual = "principal") {
        if (!sel) return;
        sel.innerHTML = "";
        const optP = document.createElement("option");
        optP.value = "principal";
        optP.textContent = "Refúgio do Grupo (Morador)";
        const optN = document.createElement("option");
        optN.value = "nenhum";
        optN.textContent = "Sem Refúgio / Independente";
        sel.append(optP, optN);

        const exts = Array.isArray(camp?.refugiosExternos) ? camp.refugiosExternos : [];
        if (exts.length > 0) {
            const grp = document.createElement("optgroup");
            grp.label = "Refúgios Externos (Só Mestre)";
            const icones = { aliado: "Aliado", neutro: "Neutro", inimigo: "Inimigo" };
            exts.forEach(r => {
                const o = document.createElement("option");
                o.value = `ext:${r.id}`;
                o.textContent = `${icones[r.alinhamento] || "Neutro"} — ${r.nome || "Sem nome"} (${r.coordenadaMapa?.setor || "—"})`;
                grp.appendChild(o);
            });
            sel.appendChild(grp);
        }
        const existe = Array.from(sel.options).some(o => o.value === valorAtual);
        sel.value = existe ? valorAtual : "nenhum";
    }

    function atualizarSeletorPjs() {
        const sel = document.getElementById("seletor-pj-ativo");
        if (!sel) return;
        const camp = getCamp();
        const ehMestre = ns.permissions.ehMestre();
        const filtrados = filtrarListaPjs(camp);
        sel.innerHTML = "";
        filtrados.forEach(pj => {
            const o = document.createElement("option");
            o.value = pj.id;
            const prefOculto = ehMestre && pj.visibilidade === "mestre" ? "[Oculto] " : "";
            const prefTranca = ehMestre && pj.selecaoBloqueada ? "[Trancado] " : "";
            const tagTipo = pj.tipoPersonagem === "pnj" ? "[PNJ] " : "[PJ] ";
            const n = pj.identificacao.nome.trim() || "Sem nome";
            const arq = arquetipos[pj.identificacao.arquetipo]?.nome;
            o.textContent = prefOculto + prefTranca + tagTipo + (arq ? `${n} — ${arq}` : n);
            sel.appendChild(o);
        });
        if (filtrados.length === 0) {
            return;
        }
        if (pjAtivoId && filtrados.some(p => p.id === pjAtivoId)) {
            sel.value = pjAtivoId;
        } else {
            pjAtivoId = filtrados[0].id;
            sel.value = pjAtivoId;
        }
    }

    function aplicarBloqueioPermissao(pj) {
        bloqueadoEdicao = pj ? !ns.app.podeEditarEntidade("personagem", pj.id) : false;
        const banner = document.getElementById("pj-aviso-somente-leitura");
        if (banner) banner.hidden = !bloqueadoEdicao;
        document.querySelectorAll("#pj-ficha-corpo input, #pj-ficha-corpo textarea, #pj-ficha-corpo select, #pj-ficha-corpo button.btn-editar-pj").forEach(el => {
            el.disabled = bloqueadoEdicao;
        });
    }

    function renderizarVisaoJogadorCompacta(camp) {
        const ehJog = ns.permissions.ehJogador();
        const boxResumo = document.getElementById("pj-visao-jogador-resumo");
        const boxOutros = document.getElementById("pj-outros-compactos");
        const avisoSemPj = document.getElementById("pj-sem-vinculo-aviso");
        const bannerMeuPj = document.getElementById("pj-meu-vinculo-banner");
        const corpo = document.getElementById("pj-ficha-corpo");
        const barraSub = document.querySelector("#vista-personagens .barra-sub");
        if (!boxResumo || !boxOutros) return;

        if (!ehJog || camp.edicaoColetiva) {
            boxResumo.hidden = true;
            if (avisoSemPj) avisoSemPj.hidden = true;
            if (bannerMeuPj) bannerMeuPj.hidden = true;
            if (barraSub) barraSub.hidden = false;
            return;
        }

        const pjVinculadoId = ns.permissions.obterSessao().pjVinculadoId || "";
        const meuPj = pjVinculadoId ? camp.personagens.find(p => p.id === pjVinculadoId) : null;
        const outros = camp.personagens.filter(p => p.id !== pjVinculadoId);

        if (barraSub) barraSub.hidden = true;
        boxResumo.hidden = false;

        if (avisoSemPj) {
            avisoSemPj.hidden = Boolean(meuPj);
        }
        if (bannerMeuPj) {
            bannerMeuPj.hidden = !meuPj;
            if (meuPj) {
                bannerMeuPj.textContent = `Seu Personagem Vinculado: ${meuPj.identificacao?.nome || "Sem nome"} (edição liberada)`;
            }
        }

        if (meuPj) {
            pjAtivoId = meuPj.id;
            if (corpo) corpo.hidden = false;
        } else {
            if (corpo) corpo.hidden = true;
        }

        const NOMES_ARQ = window.TWDRefugio?.NOMES_ARQUETIPOS || {};
        const EST_VIDA = window.TWDRefugio?.ESTADOS_VIDA || { 3: "Ileso", 2: "Machucado", 1: "Surrado", 0: "Incapacitado" };

        boxOutros.innerHTML = "";
        if (outros.length === 0) {
            boxOutros.innerHTML = '<div class="texto-suave">Nenhum outro personagem cadastrado na campanha.</div>';
        } else {
            outros.forEach(p => {
                const card = document.createElement("div");
                card.className = "card-pj-compacto";
                const vida = [0, 1, 2, 3].includes(Number(p.vida?.atual)) ? Number(p.vida.atual) : 3;
                const lesoesTxt = (p.vida?.lesoes || "").trim();

                const img = document.createElement("img");
                img.className = "foto-mini-polaroid";
                img.src = p.fotoWebP || ns.imagens.PLACEHOLDER_FOTO;
                img.alt = p.identificacao?.nome || "PJ";

                const info = document.createElement("div");
                info.className = "card-pj-compacto-info";

                const titulo = document.createElement("strong");
                titulo.textContent = p.identificacao?.nome || "Sem nome";

                const arq = document.createElement("div");
                arq.className = "texto-suave";
                arq.textContent = NOMES_ARQ[p.identificacao?.arquetipo] || "Sem arquétipo";

                const badge = document.createElement("span");
                badge.className = `badge-vida badge-vida-${vida}`;
                badge.textContent = EST_VIDA[vida];

                const les = document.createElement("div");
                les.className = "card-pj-compacto-lesoes";
                les.textContent = lesoesTxt ? `Lesões: ${lesoesTxt.replace(/\n+/g, "; ")}` : "Sem lesões críticas";

                info.append(titulo, arq, badge, les);
                card.append(img, info);
                boxOutros.appendChild(card);
            });
        }
    }

    function renderizar() {
        const camp = getCamp();
        if (!camp) return;

        // Garante ao menos 1 PJ para renderizar a ficha
        const vazio = document.getElementById("pj-estado-vazio");
        const corpo = document.getElementById("pj-ficha-corpo");
        atualizarSeletorPjs();

        const ehJogRestrito = ns.permissions.ehJogador() && !camp.edicaoColetiva;
        if (ehJogRestrito) {
            const vinc = ns.permissions.obterSessao().pjVinculadoId;
            if (vinc && camp.personagens.some(p => p.id === vinc)) {
                pjAtivoId = vinc;
            }
        }

        const filtrados = filtrarListaPjs(camp);
        const pj = getPjAtivo();
        if (!pj || (ns.permissions.ehMestre() && filtrados.length === 0)) {
            if (vazio) {
                vazio.hidden = ehJogRestrito;
                const pTxt = vazio.querySelector("p");
                if (pTxt) {
                    pTxt.textContent = (camp.personagens.length > 0 && filtrados.length === 0)
                        ? "Nenhum personagem corresponde ao filtro selecionado."
                        : "Nenhum personagem cadastrado na campanha ainda.";
                }
            }
            if (corpo) corpo.hidden = true;
            renderizarVisaoJogadorCompacta(camp);
            return;
        }
        if (vazio) vazio.hidden = true;
        if (corpo) corpo.hidden = false;

        renderizarVisaoJogadorCompacta(camp);
        if (ehJogRestrito && (!ns.permissions.obterSessao().pjVinculadoId || !camp.personagens.some(p => p.id === ns.permissions.obterSessao().pjVinculadoId))) {
            return;
        }

        carregandoDOM = true;
        try {
            pjAtivoId = pj.id;
            const ehPnj = pj.tipoPersonagem === "pnj";
            const simplificado = ehPnj && Boolean(pj.modoSimplificadoPnj);
            const selTipo = document.getElementById("pj-tipo-personagem");
            if (selTipo) selTipo.value = ehPnj ? "pnj" : "pj";
            const tagTipo = document.getElementById("pj-etiqueta-tipo");
            if (tagTipo) {
                tagTipo.textContent = ehPnj ? "PNJ" : "PJ";
                tagTipo.className = ehPnj ? "badge-pnj" : "badge-pj";
            }
            const btnModoPnj = document.getElementById("btn-alternar-modo-pnj");
            if (btnModoPnj) {
                btnModoPnj.hidden = !ehPnj;
                btnModoPnj.textContent = simplificado ? "Expandir para Ficha Completa" : "Simplificar (Modo PNJ)";
            }
            const painelSimp = document.getElementById("pj-painel-pnj-simplificado");
            if (painelSimp) painelSimp.hidden = !simplificado;
            document.querySelectorAll("#pj-ficha-corpo .secao-ficha-completa").forEach(sec => {
                sec.hidden = simplificado;
            });
            const loc = regras.obterLocalizacaoSobrevivente(camp, pj.id);
            const badgeLoc = document.getElementById("pj-badge-localizacao");
            if (badgeLoc) {
                badgeLoc.textContent = loc.rotulo;
                badgeLoc.className = `badge-localizacao loc-${loc.tipo}`;
                badgeLoc.onclick = () => {
                    if (loc.tipo === "expedicao" && loc.setor) ns.app.irParaSetorNoMapa(loc.mapa || camp.viagens.mapaAtivo, loc.setor);
                    else if (loc.vista === "refugio-externo") {
                        ns.refugio?.abrirSubvista?.("externos");
                        ns.app.irParaVista("refugio");
                    } else if (loc.vista) ns.app.irParaVista(loc.vista);
                };
            }
            // Controles exclusivos do Mestre (visibilidade, trava de seleção e vínculo de refúgio)
            if (ns.permissions.ehMestre()) {
                const oculto = pj.visibilidade === "mestre";
                const btnVis = document.getElementById("btn-pj-visibilidade");
                if (btnVis) {
                    btnVis.textContent = oculto ? "Oculto (Pré-Sessão)" : "Visível aos Jogadores";
                    btnVis.classList.toggle("ativo", oculto);
                }
                const banOculto = document.getElementById("pj-banner-oculto");
                if (banOculto) banOculto.hidden = !oculto;

                const trancado = Boolean(pj.selecaoBloqueada);
                const btnTranca = document.getElementById("btn-pj-trancar-selecao");
                if (btnTranca) {
                    btnTranca.textContent = trancado ? "Seleção Trancada" : "Seleção Liberada";
                    btnTranca.classList.toggle("ativo", trancado);
                }
                const selVinc = document.getElementById("pj-vinculo-refugio");
                const vincAtual = pj.vinculoRefugio || (pj.tipoPersonagem === "pnj" ? "nenhum" : "principal");
                popularSelectVinculoRefugio(selVinc, camp, vincAtual);
            }
            const boxSegPnj = document.getElementById("pj-bloco-segredo-pnj");
            if (boxSegPnj) boxSegPnj.hidden = !(ehPnj && (ns.permissions.ehMestre() || (pj.segredoPnjVisibilidade === "todos" && (pj.segredoPnj || "").trim())));
            const inpSegPnj = document.getElementById("pj-segredo-pnj");
            if (inpSegPnj) inpSegPnj.value = pj.segredoPnj || "";
            if (pj) {
                const btnAncora = document.getElementById("btn-pj-usar-cena-ancora");
                if (btnAncora) {
                    btnAncora.disabled = Boolean(pj.ancoraUsadaSessao) || !ns.app.podeEditarEntidade("personagem", pj.id);
                    btnAncora.textContent = pj.ancoraUsadaSessao
                        ? "Cena de Âncora já usada nesta sessão"
                        : "Usar Cena de Âncora (Aliviar 1 Estresse)";
                }
            }
            const btnSigPnj = document.getElementById("btn-sigilo-segredo-pnj");
            if (btnSigPnj) {
                const conf = pj.segredoPnjVisibilidade !== "todos";
                btnSigPnj.textContent = conf ? "Confidencial" : "Público";
                btnSigPnj.classList.toggle("ativo", conf);
            }
            const inpSupR = document.getElementById("pj-sup-racoes");
            const inpSupA = document.getElementById("pj-sup-agua");
            if (inpSupR) inpSupR.value = String(pj.suprimentosPessoais?.racoes ?? 0);
            if (inpSupA) inpSupA.value = String(pj.suprimentosPessoais?.agua ?? 0);

            document.getElementById("pj-nome").value = pj.identificacao.nome || "";
            document.getElementById("pj-arquetipo").value = pj.identificacao.arquetipo || "";
            document.getElementById("pj-descricao").value = pj.identificacao.descricao || "";
            document.getElementById("pj-em-expedicao").checked = camp.viagens.expedicaoAtual.includes(pj.id) || Boolean(pj.statusExpedicao);

            const fotoEl = document.getElementById("pj-foto-preview");
            if (fotoEl) fotoEl.src = pj.fotoWebP || ns.imagens.PLACEHOLDER_FOTO;

            const arqCfg = arquetipos[pj.identificacao.arquetipo] || null;
            preencherSeletor("pj-escolha-motivacao", arqCfg ? arqCfg.motivacoes : [], "Selecione uma motivação");
            preencherSeletor("pj-escolha-problema", arqCfg ? arqCfg.problemas : [], "Selecione um problema");
            preencherSeletor("pj-relacionamento-arquetipo", arqCfg ? arqCfg.relacionamentos : [], "Selecione um relacionamento");

            document.getElementById("pj-ancora").value = pj.relacionamentos.pjAncora || "";
            document.getElementById("pnj-ancora").value = pj.relacionamentos.pnjAncora || "";
            document.getElementById("pj-relacionamento-arquetipo").value = pj.relacionamentos.relacionamentoArquetipo || "";
            document.getElementById("pj-anotacoes").value = pj.relacionamentos.anotacoes || "";

            document.getElementById("pj-escolha-motivacao").value = pj.motivacaoPeculiaridades.escolhaMotivacao || "";
            document.getElementById("pj-motivacao").value = pj.motivacaoPeculiaridades.motivacao || "";
            document.getElementById("pj-escolha-problema").value = pj.motivacaoPeculiaridades.escolhaProblema || "";
            document.getElementById("pj-peculiaridades").value = pj.motivacaoPeculiaridades.peculiaridades || "";

            ATRIBUTOS_IDS.forEach(id => {
                document.getElementById(`attr-${id}`).value = pj.atributos[id] ?? 0;
            });
            PERICIAS_IDS.forEach(id => {
                document.getElementById(`pericia-${id}`).value = pj.pericias[id] ?? 0;
            });

            preencherTalentos(arqCfg ? arqCfg.talentos : [], pj.talentos.selecionados || []);
            document.getElementById("pj-talentos").value = pj.talentos.texto || "";

            definirVidaVisual(pj.vida.atual ?? 3);
            document.getElementById("pj-lesoes").value = pj.vida.lesoes || "";
            renderizarLesoesAtivas(pj);
            document.getElementById("pj-estresse").value = pj.recursos.estresse ?? 0;
            document.getElementById("pj-experiencia").value = pj.recursos.experiencia ?? 0;

            const tEq = document.getElementById("pj-tabela-equipamentos");
            tEq.innerHTML = "";
            (pj.equipamentos || []).forEach(it => adicionarLinhaEquipamento(it));
            while (tEq.rows.length < 3) adicionarLinhaEquipamento();

            const tAr = document.getElementById("pj-tabela-armas");
            tAr.innerHTML = "";
            (pj.armas || []).forEach(it => adicionarLinhaArma(it));
            while (tAr.rows.length < 3) adicionarLinhaArma();

            const tAm = document.getElementById("pj-tabela-armaduras");
            tAm.innerHTML = "";
            (pj.armaduras || []).forEach(it => adicionarLinhaArmadura(it));
            while (tAm.rows.length < 2) adicionarLinhaArmadura();

            const tAz = document.getElementById("pj-tabela-armazenados");
            tAz.innerHTML = "";
            (pj.inventario.armazenados || []).forEach(it => adicionarLinhaArmazenado(it));
            while (tAz.rows.length < 3) adicionarLinhaArmazenado();

            document.getElementById("pj-itens-minusculos").value = pj.inventario.itensMinusculos || "";

            destacarArquetipo(arqCfg);
            atualizarRegrasECalculos();
            aplicarBloqueioPermissao(pj);
            aplicarModoInventarioUI();
            renderizarCardsInventarioVisual();
            ns.imersao?.atualizarVinhetaCritica();
            ns.mesa?.atualizarAlertaPnjAncora?.();
        } finally {
            carregandoDOM = false;
        }
    }

    function criarNovoPj() {
        const camp = getCamp();
        const novo = ns.db.criarPersonagemVazio("", { tipoPersonagem: "pj", visibilidade: "todos", vinculoRefugio: "principal", selecaoBloqueada: false });
        camp.personagens.push(novo);
        const selFiltro = document.getElementById("filtro-lista-pjs");
        if (selFiltro && ["pnj", "ocultos", "sem-refugio"].includes(selFiltro.value)) selFiltro.value = "todos";
        pjAtivoId = novo.id;
        ns.app.emitirPatch("personagem", novo.id, "__ADD__", novo);
        ns.app.agendarSalvamento();
        renderizar();
        ns.app.notificarAlteracaoGlobal("personagens");
        ns.app.definirStatus("Novo personagem criado!");
    }

    function criarNovoPnj() {
        const camp = getCamp();
        const novo = ns.db.criarPersonagemVazio("", {
            tipoPersonagem: "pnj",
            visibilidade: "mestre",
            vinculoRefugio: "nenhum",
            selecaoBloqueada: true
        });
        camp.personagens.push(novo);
        const selFiltro = document.getElementById("filtro-lista-pjs");
        if (selFiltro && ["pj", "refugio"].includes(selFiltro.value)) selFiltro.value = "todos";
        pjAtivoId = novo.id;
        ns.app.emitirPatch("personagem", novo.id, "__ADD__", novo);
        ns.app.agendarSalvamento();
        renderizar();
        ns.app.notificarAlteracaoGlobal("personagens");
        ns.app.definirStatus("Novo PNJ criado (oculto pré-sessão, trancado e sem vínculo com o Refúgio)!");
    }

    function selecionarPj(id) {
        pjAtivoId = id;
        renderizar();
    }

    function adicionarItemAoPj(pjId, dadosOrigem, opcoes = {}) {
        const camp = getCamp();
        const pj = camp?.personagens.find(p => p.id === pjId);
        if (!pj || !dadosOrigem || !String(dadosOrigem.nome || "").trim()) return false;

        if (!Array.isArray(pj.armas)) pj.armas = [];
        if (!Array.isArray(pj.armaduras)) pj.armaduras = [];
        if (!Array.isArray(pj.equipamentos)) pj.equipamentos = [];
        if (!Array.isArray(pj.ultimasOfertasRespondidas)) pj.ultimasOfertasRespondidas = [];

        const registrarResp = (ofertaIdResp) => {
            if (!ofertaIdResp) return;
            const idStr = String(ofertaIdResp);
            if (!pj.ultimasOfertasRespondidas.some(r => r && r.id === idStr)) {
                pj.ultimasOfertasRespondidas.push({ id: idStr, aceito: true, ts: Date.now() });
                if (pj.ultimasOfertasRespondidas.length > 50) {
                    pj.ultimasOfertasRespondidas.splice(0, pj.ultimasOfertasRespondidas.length - 50);
                }
            }
        };

        const ofertaId = dadosOrigem._ofertaId ? String(dadosOrigem._ofertaId) : "";
        if (ofertaId) {
            const jaExiste = [...pj.armas, ...pj.armaduras, ...pj.equipamentos]
                .some(x => x && x._ofertaId === ofertaId);
            if (jaExiste) {
                registrarResp(opcoes.registrarRespostaOfertaId || ofertaId);
                if (pjAtivoId === pj.id || getPjAtivo()?.id === pj.id) renderizar();
                return true;
            }
        }

        const inserirNaPrimeiraVaga = (lista, novoItem) => {
            const idxVazio = lista.findIndex(r => !r || !String(r.nome || "").trim());
            if (idxVazio >= 0) lista[idxVazio] = novoItem;
            else lista.push(novoItem);
        };

        const espNorm = formatarEspacos(dadosOrigem.espacos ?? "1") || "1";
        if (dadosOrigem.tipo === "arma") {
            inserirNaPrimeiraVaga(pj.armas, {
                nome: String(dadosOrigem.nome).trim(),
                dano: dadosOrigem.dano || "",
                bonus: dadosOrigem.bonus || "",
                alcance: dadosOrigem.alcance || "",
                espacos: espNorm,
                municao: Math.max(0, parseInt(dadosOrigem.municao, 10) || 0),
                ...(ofertaId ? { _ofertaId: ofertaId } : {})
            });
        } else if (dadosOrigem.tipo === "armadura") {
            inserirNaPrimeiraVaga(pj.armaduras, {
                nome: String(dadosOrigem.nome).trim(),
                protecao: dadosOrigem.protecao || "",
                penalidade: dadosOrigem.penalidade ?? "0",
                espacos: espNorm,
                ...(ofertaId ? { _ofertaId: ofertaId } : {})
            });
        } else {
            inserirNaPrimeiraVaga(pj.equipamentos, {
                origem: dadosOrigem.origem || "",
                nome: String(dadosOrigem.nome).trim(),
                bonus: dadosOrigem.bonus || "",
                espacos: espNorm,
                ...(ofertaId ? { _ofertaId: ofertaId } : {})
            });
        }

        if (opcoes.registrarRespostaOfertaId) {
            registrarResp(opcoes.registrarRespostaOfertaId);
        }
        pj.atualizadoEm = new Date().toISOString();

        if (!opcoes.semEmitirPatch) {
            ns.app.emitirPatch("personagem", pj.id, "*", pj);
        }
        ns.app.agendarSalvamento();
        if (pjAtivoId === pj.id || getPjAtivo()?.id === pj.id) renderizar();
        ns.app.notificarAlteracaoGlobal("personagens");
        return true;
    }

    function aplicarModoInventarioUI() {
        const painel = document.getElementById("pj-painel-inventario");
        if (painel) painel.dataset.modoInventario = modoInventario;
        const bCards = document.getElementById("btn-inv-modo-cards");
        const bTab = document.getElementById("btn-inv-modo-tabela");
        if (bCards) {
            bCards.classList.toggle("ativo", modoInventario === "cards");
            bCards.setAttribute("aria-pressed", String(modoInventario === "cards"));
        }
        if (bTab) {
            bTab.classList.toggle("ativo", modoInventario === "tabela");
            bTab.setAttribute("aria-pressed", String(modoInventario === "tabela"));
        }
    }

    function criarCardItemVisual(tipo, tr, obj) {
        const det = TWD.obterDetalhesItem ? TWD.obterDetalhesItem(obj, tipo) : { nome: obj.nome, subcategoria: tipo, imagemRef: "" };
        det._instancia = obj;

        const card = document.createElement("article");
        card.className = `card-item-inv card-item-${tipo}`;

        const abrirDet = () => ns.catalogoVisual?.abrirDetalhesItem(obj, tipo);
        const midia = ns.catalogoVisual?.criarElementoMidiaItem
            ? ns.catalogoVisual.criarElementoMidiaItem(det, { tamanho: "thumb", clickable: true, onClick: abrirDet })
            : document.createElement("div");

        const corpo = document.createElement("div");
        corpo.className = "card-item-corpo";

        const badge = document.createElement("span");
        badge.className = "badge-cat-item";
        badge.textContent = det.subtipo ? `${det.subcategoria} • ${det.subtipo}` : (det.subcategoria || tipo);

        const nomeEl = document.createElement("strong");
        nomeEl.className = "card-item-nome";
        nomeEl.textContent = obj.nome;

        const chips = ns.catalogoVisual?.criarChipsAtributosResumo
            ? ns.catalogoVisual.criarChipsAtributosResumo(det)
            : document.createElement("div");

        corpo.append(badge, nomeEl, chips);

        // Stepper rápido de munição em armas de distância ou com munição > 0
        if (tipo === "arma" && (det.subtipo === "Distância" || (parseInt(obj.municao, 10) || 0) > 0)) {
            const munBox = document.createElement("div");
            munBox.className = "card-item-municao";
            const lbl = document.createElement("span");
            lbl.textContent = "Munição:";
            const btnM = document.createElement("button");
            btnM.type = "button"; btnM.className = "btn-step-mini"; btnM.textContent = "−"; btnM.disabled = bloqueadoEdicao;
            const valMun = document.createElement("strong");
            valMun.className = "card-item-mun-valor";
            valMun.textContent = String(Math.max(0, parseInt(obj.municao, 10) || 0));
            const btnP = document.createElement("button");
            btnP.type = "button"; btnP.className = "btn-step-mini"; btnP.textContent = "+"; btnP.disabled = bloqueadoEdicao;

            const inpOrig = tr.querySelector(".arma-municao");
            btnM.addEventListener("click", () => {
                if (bloqueadoEdicao || !inpOrig) return;
                const nv = Math.max(0, (parseInt(inpOrig.value, 10) || 0) - 1);
                inpOrig.value = String(nv);
                valMun.textContent = String(nv);
                salvarPjDoDOM("armas");
            });
            btnP.addEventListener("click", () => {
                if (bloqueadoEdicao || !inpOrig) return;
                const nv = (parseInt(inpOrig.value, 10) || 0) + 1;
                inpOrig.value = String(nv);
                valMun.textContent = String(nv);
                salvarPjDoDOM("armas");
            });
            munBox.append(lbl, btnM, valMun, btnP);
            corpo.appendChild(munBox);
        }

        const acoes = document.createElement("div");
        acoes.className = "card-item-acoes";

        const btnDet = document.createElement("button");
        btnDet.type = "button";
        btnDet.className = "btn-mini btn-secundario btn-card-det";
        const icZ = ns.icons?.criar("zoom-in", { tamanho: 13 });
        if (icZ) btnDet.append(icZ, document.createTextNode(" Detalhes"));
        else btnDet.textContent = "Detalhes";
        btnDet.addEventListener("click", abrirDet);

        const btnRef = document.createElement("button");
        btnRef.type = "button";
        btnRef.className = "btn-mini-icone btn-editar-pj";
        btnRef.title = "Guardar no Refúgio";
        btnRef.disabled = bloqueadoEdicao;
        btnRef.replaceChildren(ns.icones.criar("acao-guardar-refugio"));
        btnRef.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            transferirItemParaRefugio(tipo, obj, () => {
                if (tipo === "arma") {
                    tr.querySelector(".arma-nome").value = "";
                    tr.querySelector(".arma-dano").value = "";
                    tr.querySelector(".arma-bonus").value = "";
                    tr.querySelector(".arma-alcance").value = "";
                    tr.querySelector(".arma-espacos").value = "";
                    tr.querySelector(".arma-municao").value = "0";
                } else if (tipo === "armadura") {
                    tr.querySelector(".armadura-nome").value = "";
                    tr.querySelector(".armadura-protecao").value = "";
                    tr.querySelector(".armadura-penalidade").value = "";
                    tr.querySelector(".armadura-espacos").value = "";
                } else {
                    tr.querySelector(".equipamento-arquetipo").value = "";
                    tr.querySelector(".equipamento-personagem").value = "";
                    tr.querySelector(".equipamento-bonus").value = "";
                    tr.querySelector(".equipamento-espacos").value = "";
                }
                delete tr.dataset.ofertaId;
                renderizarCardsInventarioVisual();
            });
        });

        const btnTroca = document.createElement("button");
        btnTroca.type = "button";
        btnTroca.className = "btn-mini-icone btn-editar-pj";
        btnTroca.title = "Trocar com outro PJ";
        btnTroca.disabled = bloqueadoEdicao;
        btnTroca.replaceChildren(ns.icones.criar("acao-trocar"));
        btnTroca.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            const pj = getPjAtivo();
            if (!pj || !obj.nome) return;
            ns.imersao?.abrirModalTrocaJogador({
                remetentePjId: pj.id,
                tipoItem: tipo,
                itemObj: obj,
                removerOrigemCallback: () => {
                    tr.querySelectorAll("input, select").forEach(el => {
                        el.value = el.classList.contains("arma-municao") ? "0" : "";
                    });
                    delete tr.dataset.ofertaId;
                    atualizarRegrasECalculos();
                    salvarPjDoDOM(tipo === "arma" ? "armas" : (tipo === "armadura" ? "armaduras" : "equipamentos"));
                    renderizarCardsInventarioVisual();
                }
            });
        });

        const btnRem = document.createElement("button");
        btnRem.type = "button";
        btnRem.className = "btn-remover-linha btn-editar-pj";
        btnRem.title = "Remover item";
        btnRem.textContent = "×";
        btnRem.disabled = bloqueadoEdicao;
        btnRem.addEventListener("click", () => {
            if (bloqueadoEdicao) return;
            const tbody = tr.parentElement;
            const minRows = tipo === "armadura" ? 2 : 3;
            if (tbody && tbody.rows.length > minRows) tr.remove();
            else {
                tr.querySelectorAll("input, select").forEach(el => {
                    el.value = el.classList.contains("arma-municao") ? "0" : "";
                });
                delete tr.dataset.ofertaId;
            }
            atualizarRegrasECalculos();
            salvarPjDoDOM(tipo === "arma" ? "armas" : (tipo === "armadura" ? "armaduras" : "equipamentos"));
            renderizarCardsInventarioVisual();
        });

        acoes.append(btnDet, btnRef, btnTroca, btnRem);
        card.append(midia, corpo, acoes);
        return card;
    }

    function renderizarCardsInventarioVisual() {
        const preencher = (contId, tbodyId, tipo, catInicial, lerLinha, vazioTxt) => {
            const cont = document.getElementById(contId);
            const tbody = document.getElementById(tbodyId);
            if (!cont || !tbody) return;
            cont.innerHTML = "";
            const rows = Array.from(tbody.rows);
            let qtd = 0;
            rows.forEach(tr => {
                const obj = lerLinha(tr);
                if (!obj.nome) return;
                qtd++;
                cont.appendChild(criarCardItemVisual(tipo, tr, obj));
            });
            if (qtd === 0) {
                const vazio = document.createElement("div");
                vazio.className = "inv-vazio-card";
                const p = document.createElement("span");
                p.textContent = vazioTxt;
                const b = document.createElement("button");
                b.type = "button";
                b.className = "btn-mini btn-refugio";
                b.textContent = "+ Abrir Catálogo";
                b.addEventListener("click", () => ns.catalogoVisual?.abrirCatalogo({ destinoContexto: "personagem", categoriaInicial: catInicial }));
                vazio.append(p, b);
                cont.appendChild(vazio);
            }
        };

        preencher("pj-cards-armas", "pj-tabela-armas", "arma", "Armas", tr => ({
            nome: (tr.querySelector(".arma-nome")?.value || "").trim(),
            dano: (tr.querySelector(".arma-dano")?.value || "").trim(),
            bonus: (tr.querySelector(".arma-bonus")?.value || "").trim(),
            alcance: (tr.querySelector(".arma-alcance")?.value || "").trim(),
            espacos: tr.querySelector(".arma-espacos")?.value || "",
            municao: parseInt(tr.querySelector(".arma-municao")?.value, 10) || 0,
            ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
        }), "Nenhuma arma equipada.");

        preencher("pj-cards-armaduras", "pj-tabela-armaduras", "armadura", "Armaduras", tr => ({
            nome: (tr.querySelector(".armadura-nome")?.value || "").trim(),
            protecao: (tr.querySelector(".armadura-protecao")?.value || "").trim(),
            penalidade: (tr.querySelector(".armadura-penalidade")?.value || "").trim(),
            espacos: tr.querySelector(".armadura-espacos")?.value || "",
            ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
        }), "Nenhuma armadura equipada.");

        preencher("pj-cards-equipamentos", "pj-tabela-equipamentos", "equipamento", "Todos", tr => ({
            origem: tr.querySelector(".equipamento-arquetipo")?.value || "",
            nome: (tr.querySelector(".equipamento-personagem")?.value || "").trim(),
            bonus: (tr.querySelector(".equipamento-bonus")?.value || "").trim(),
            espacos: tr.querySelector(".equipamento-espacos")?.value || "",
            ...(tr.dataset.ofertaId ? { _ofertaId: tr.dataset.ofertaId } : {})
        }), "Nenhum equipamento carregado.");
    }

    function inicializar() {
        popularCatalogos();
        aplicarModoInventarioUI();

        document.getElementById("btn-pj-abrir-catalogo-visual")?.addEventListener("click", () => {
            ns.catalogoVisual?.abrirCatalogo({ destinoContexto: "personagem", categoriaInicial: "Todos" });
        });
        document.getElementById("btn-inv-modo-cards")?.addEventListener("click", () => {
            modoInventario = "cards";
            try { localStorage.setItem(CHAVE_MODO_INV, "cards"); } catch (_e) { /* ignore */ }
            aplicarModoInventarioUI();
            renderizarCardsInventarioVisual();
        });
        document.getElementById("btn-inv-modo-tabela")?.addEventListener("click", () => {
            modoInventario = "tabela";
            try { localStorage.setItem(CHAVE_MODO_INV, "tabela"); } catch (_e) { /* ignore */ }
            aplicarModoInventarioUI();
        });

        document.getElementById("seletor-pj-ativo")?.addEventListener("change", (e) => selecionarPj(e.target.value));
        document.getElementById("filtro-lista-pjs")?.addEventListener("change", () => renderizar());
        document.getElementById("btn-novo-pj")?.addEventListener("click", criarNovoPj);
        document.getElementById("btn-novo-pnj")?.addEventListener("click", criarNovoPnj);
        document.getElementById("btn-novo-pj-vazio")?.addEventListener("click", criarNovoPj);

        document.getElementById("btn-pj-visibilidade")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || !ns.permissions.ehMestre()) return;
            pj.visibilidade = pj.visibilidade === "mestre" ? "todos" : "mestre";
            pj.atualizadoEm = new Date().toISOString();
            ns.app.emitirPatch("personagem", pj.id, "visibilidade", pj.visibilidade);
            ns.app.agendarSalvamento();
            ns.syncManager?.transmitirFullSync(getCamp());
            ns.app.renderizarTudo();
            ns.app.definirStatus(pj.visibilidade === "mestre"
                ? `"${pj.identificacao.nome || "Personagem"}" oculto para os jogadores (pré-sessão).`
                : `"${pj.identificacao.nome || "Personagem"}" revelado para os jogadores!`);
        });

        document.getElementById("btn-pj-trancar-selecao")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || !ns.permissions.ehMestre()) return;
            pj.selecaoBloqueada = !pj.selecaoBloqueada;
            pj.atualizadoEm = new Date().toISOString();
            ns.app.emitirPatch("personagem", pj.id, "selecaoBloqueada", pj.selecaoBloqueada);
            ns.app.agendarSalvamento();
            ns.syncManager?.transmitirFullSync(getCamp());
            ns.app.renderizarTudo();
            ns.app.definirStatus(pj.selecaoBloqueada
                ? `Seleção de "${pj.identificacao.nome || "Personagem"}" trancada.`
                : `Seleção de "${pj.identificacao.nome || "Personagem"}" liberada.`);
        });

        document.getElementById("pj-vinculo-refugio")?.addEventListener("change", (e) => {
            const pj = getPjAtivo();
            const camp = getCamp();
            if (!pj || !camp || !ns.permissions.ehMestre()) return;
            const novoVinc = e.target.value || "nenhum";
            pj.vinculoRefugio = novoVinc;
            pj.atualizadoEm = new Date().toISOString();
            if (novoVinc !== "principal") {
                let mudouProj = false;
                (camp.refugio?.projetosAtuais || []).forEach(pr => {
                    if (Array.isArray(pr.trabalhadoresIds) && pr.trabalhadoresIds.includes(pj.id)) {
                        pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== pj.id);
                        mudouProj = true;
                    }
                });
                if (mudouProj) ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
            }
            ns.app.emitirPatch("personagem", pj.id, "*", pj);
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
            ns.app.definirStatus(`Vínculo de refúgio atualizado para "${pj.identificacao.nome || "Personagem"}"!`);
        });

        document.getElementById("btn-duplicar-pj")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj) return;
            const copia = JSON.parse(JSON.stringify(pj));
            copia.id = ns.db.gerarId("ficha");
            copia.identificacao.nome = `${copia.identificacao.nome || "Sem nome"} (Cópia)`;
            getCamp().personagens.push(copia);
            pjAtivoId = copia.id;
            ns.app.emitirPatch("personagem", copia.id, "__ADD__", copia);
            ns.app.agendarSalvamento();
            renderizar();
            ns.app.notificarAlteracaoGlobal("personagens");
        });

        document.getElementById("btn-excluir-pj")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj) return;
            if (!confirm(`Excluir personagem "${pj.identificacao.nome || "Sem nome"}"?`)) return;
            const camp = getCamp();
            const idExcluido = pj.id;
            camp.personagens = camp.personagens.filter(p => p.id !== idExcluido);
            if (Array.isArray(camp.viagens?.expedicaoAtual) && camp.viagens.expedicaoAtual.includes(idExcluido)) {
                camp.viagens.expedicaoAtual = camp.viagens.expedicaoAtual.filter(id => id !== idExcluido);
                ns.app.emitirPatch("viagens", "", "expedicaoAtual", camp.viagens.expedicaoAtual);
            }
            let mudouProj = false;
            (camp.refugio?.projetosAtuais || []).forEach(pr => {
                if (Array.isArray(pr.trabalhadoresIds) && pr.trabalhadoresIds.includes(idExcluido)) {
                    pr.trabalhadoresIds = pr.trabalhadoresIds.filter(id => id !== idExcluido);
                    mudouProj = true;
                }
            });
            if (mudouProj) ns.app.emitirPatch("refugio", "", "projetosAtuais", camp.refugio.projetosAtuais);
            if (Array.isArray(camp.ofertasItensPendentes)) {
                const antesOfr = camp.ofertasItensPendentes.length;
                camp.ofertasItensPendentes = camp.ofertasItensPendentes.filter(o => o && o.destinatarioPjId !== idExcluido && o.remetentePjId !== idExcluido);
                if (camp.ofertasItensPendentes.length !== antesOfr) {
                    ns.app.emitirPatch("campanha", "", "ofertasItensPendentes", camp.ofertasItensPendentes);
                }
            }
            pjAtivoId = camp.personagens[0]?.id || null;
            ns.app.emitirPatch("personagem", idExcluido, "__DELETE__", null);
            ns.app.agendarSalvamento();
            renderizar();
            ns.app.notificarAlteracaoGlobal("personagens");
        });

        document.getElementById("btn-exportar-pj")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (pj) ns.db.exportarPersonagemJSON(pj);
        });

        document.getElementById("btn-importar-pj")?.addEventListener("click", () => {
            document.getElementById("input-importar-pj")?.click();
        });
        document.getElementById("pj-tipo-personagem")?.addEventListener("change", (e) => {
            const pj = getPjAtivo();
            if (!pj || bloqueadoEdicao) return;
            pj.tipoPersonagem = e.target.value === "pnj" ? "pnj" : "pj";
            pj.modoSimplificadoPnj = pj.tipoPersonagem === "pnj";
            if (ns.permissions.ehMestre()) {
                pj.selecaoBloqueada = pj.tipoPersonagem === "pnj";
            }
            salvarPjDoDOM("*");
            renderizar();
        });
        document.getElementById("btn-alternar-modo-pnj")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || bloqueadoEdicao) return;
            pj.modoSimplificadoPnj = !pj.modoSimplificadoPnj;
            salvarPjDoDOM("*");
            renderizar();
        });
        document.getElementById("btn-expandir-pnj-inline")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || bloqueadoEdicao) return;
            pj.modoSimplificadoPnj = false;
            salvarPjDoDOM("*");
            renderizar();
        });
        document.getElementById("btn-sigilo-segredo-pnj")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || !ns.permissions.ehMestre()) return;
            pj.segredoPnjVisibilidade = pj.segredoPnjVisibilidade === "todos" ? "mestre" : "todos";
            ns.app.emitirPatch("personagem", pj.id, "segredoPnjVisibilidade", pj.segredoPnjVisibilidade);
            ns.app.agendarSalvamento();
            renderizar();
        });
        document.querySelectorAll(".btn-sup-step").forEach(btn => {
            btn.addEventListener("click", () => {
                if (bloqueadoEdicao) return;
                const tipo = btn.dataset.sup;
                const delta = parseInt(btn.dataset.delta, 10) || 0;
                const inp = document.getElementById(tipo === "racoes" ? "pj-sup-racoes" : "pj-sup-agua");
                if (!inp) return;
                inp.value = String(Math.max(0, (parseInt(inp.value, 10) || 0) + delta));
                salvarPjDoDOM("suprimentosPessoais");
            });
        });

        document.getElementById("btn-pj-atualizar-vinculo")?.addEventListener("click", () => {
            const ok = ns.syncManager?.forcarRessincronizacao();
            ns.app.definirStatus(ok ? "Solicitando atualização de vínculo ao Mestre..." : "Sem conexão ativa com o Mestre.");
        });

        document.getElementById("input-importar-pj")?.addEventListener("change", async function () {
            const arq = this.files?.[0];
            if (!arq) return;
            try {
                const res = await ns.db.importarArquivoJSON(arq, getCamp());
                if (res.personagemId) pjAtivoId = res.personagemId;
                ns.app.agendarSalvamento();
                ns.syncManager?.transmitirFullSync(getCamp());
                ns.app.renderizarTudo();
                ns.app.definirStatus(res.mensagem);
            } catch (err) {
                alert(err.message);
            }
            this.value = "";
        });

        // Foto WebP do PJ
        const inputFoto = document.getElementById("pj-input-foto");
        document.getElementById("btn-pj-foto")?.addEventListener("click", () => inputFoto?.click());
        document.getElementById("btn-pj-remover-foto")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (!pj || bloqueadoEdicao) return;
            pj.fotoWebP = "";
            document.getElementById("pj-foto-preview").src = ns.imagens.PLACEHOLDER_FOTO;
            ns.app.emitirPatch("personagem", pj.id, "fotoWebP", "");
            ns.app.agendarSalvamento();
            ns.app.notificarAlteracaoGlobal("personagens");
        });
        inputFoto?.addEventListener("change", async () => {
            const arq = inputFoto.files?.[0];
            const pj = getPjAtivo();
            if (!arq || !pj || bloqueadoEdicao) return;
            try {
                const { dataUrl, largura, altura, formato } = await ns.imagens.comprimirFotoWebP(arq, 300, 0.75);
                pj.fotoWebP = dataUrl;
                document.getElementById("pj-foto-preview").src = dataUrl;
                ns.app.emitirPatch("personagem", pj.id, "fotoWebP", dataUrl);
                ns.app.agendarSalvamento();
                ns.app.notificarAlteracaoGlobal("personagens");
                ns.app.definirStatus(`Foto comprimida (${largura}×${altura} ${formato.toUpperCase()})!`);
            } catch (err) {
                alert(err.message);
            } finally {
                inputFoto.value = "";
            }
        });

        // Arquétipo
        document.getElementById("pj-arquetipo")?.addEventListener("change", function () {
            if (bloqueadoEdicao) return;
            const cfg = arquetipos[this.value] || null;
            if (cfg) {
                document.getElementById("pj-descricao").value = cfg.historia;
            }
            preencherSeletor("pj-escolha-motivacao", cfg ? cfg.motivacoes : [], "Selecione uma motivação");
            preencherSeletor("pj-escolha-problema", cfg ? cfg.problemas : [], "Selecione um problema");
            preencherSeletor("pj-relacionamento-arquetipo", cfg ? cfg.relacionamentos : [], "Selecione um relacionamento");
            preencherTalentos(cfg ? cfg.talentos : [], []);
            document.getElementById("pj-talentos").value = "";
            document.querySelectorAll("#pj-tabela-equipamentos .equipamento-arquetipo").forEach(s => preencherSelectOrigemEquip(s, ""));
            destacarArquetipo(cfg);
            atualizarRegrasECalculos();
            salvarPjDoDOM("*");
        });

        document.getElementById("pj-escolha-motivacao")?.addEventListener("change", function () {
            if (this.value) document.getElementById("pj-motivacao").value = this.value;
            salvarPjDoDOM("motivacaoPeculiaridades");
        });
        document.getElementById("pj-escolha-problema")?.addEventListener("change", function () {
            if (this.value) document.getElementById("pj-peculiaridades").value = this.value;
            salvarPjDoDOM("motivacaoPeculiaridades");
        });
        document.getElementById("pj-relacionamento-arquetipo")?.addEventListener("change", function () {
            if (!this.value) return;
            const pjA = document.getElementById("pj-ancora");
            const pnjA = document.getElementById("pnj-ancora");
            const anot = document.getElementById("pj-anotacoes");
            if (!pjA.value.trim()) pjA.value = this.value;
            else if (!pnjA.value.trim()) pnjA.value = this.value;
            else anot.value += (anot.value.trim() ? "\n" : "") + "Relacionamento: " + this.value;
            salvarPjDoDOM("relacionamentos");
        });

        document.getElementById("pj-em-expedicao")?.addEventListener("change", () => salvarPjDoDOM("statusExpedicao"));

        // Vida exclusiva
        document.querySelectorAll("#vista-personagens .check-vida").forEach(chk => {
            chk.addEventListener("change", function () {
                if (bloqueadoEdicao) return;
                definirVidaVisual(Number(this.dataset.vida));
                salvarPjDoDOM("vida.atual");
            });
        });

        document.getElementById("btn-pj-rolar-lesao")?.addEventListener("click", () => {
            const pj = getPjAtivo();
            if (pj) ns.app.abrirRolagemLesaoD66(pj.id);
        });

        document.getElementById("btn-pj-add-equip")?.addEventListener("click", () => { adicionarLinhaEquipamento(); salvarPjDoDOM("equipamentos"); renderizarCardsInventarioVisual(); });
        document.getElementById("btn-pj-add-arma")?.addEventListener("click", () => { adicionarLinhaArma(); salvarPjDoDOM("armas"); renderizarCardsInventarioVisual(); });
        document.getElementById("btn-pj-add-armadura")?.addEventListener("click", () => { adicionarLinhaArmadura(); salvarPjDoDOM("armaduras"); renderizarCardsInventarioVisual(); });
        document.getElementById("btn-pj-add-armazenado")?.addEventListener("click", () => { adicionarLinhaArmazenado(); salvarPjDoDOM("inventario"); });

        document.getElementById("catalogo-arma-rapida")?.addEventListener("change", function () {
            if (!this.value || bloqueadoEdicao) return;
            const arma = catalogoArmas.find(a => a.nome === this.value);
            if (arma) { inserirArma(arma, { evitarDuplicata: false }); atualizarRegrasECalculos(); salvarPjDoDOM("armas"); renderizarCardsInventarioVisual(); }
            this.value = "";
        });
        document.getElementById("catalogo-armadura-rapida")?.addEventListener("change", function () {
            if (!this.value || bloqueadoEdicao) return;
            const amd = catalogoArmaduras.find(a => a.nome === this.value);
            if (amd) { inserirArmadura(amd, { evitarDuplicata: false }); atualizarRegrasECalculos(); salvarPjDoDOM("armaduras"); renderizarCardsInventarioVisual(); }
            this.value = "";
        });

        // Clique em Xd6 para abrir Rolador YZE
        document.getElementById("vista-personagens")?.addEventListener("click", (e) => {
            const gat = e.target.closest("[data-rolar-tipo]");
            if (!gat) return;
            const pj = getPjAtivo();
            if (!pj) return;
            const tipo = gat.dataset.rolarTipo;
            const id = gat.dataset.rolarId;
            if (tipo === "atributo") {
                const imp = regras.calcularImpactoLesoes(pj.vida);
                const base = Math.max(0, (pj.atributos[id] || 0) - imp.penalidadeAbs);
                ns.app.abrirRolador({
                    titulo: `Teste de ${regras.NOMES_ATRIBUTOS[id]}`,
                    subtitulo: `${pj.identificacao.nome || "PJ"} — Atributo ${pj.atributos[id] || 0}` + (imp.penalidadeAbs > 0 ? ` - ${imp.penalidadeAbs} lesões` : ""),
                    dadosBase: base,
                    pjId: pj.id
                });
            } else {
                const { paradas } = regras.calcularParadasDeDados({
                    atributos: pj.atributos, pericias: pj.pericias, armaduras: pj.armaduras, equipamentos: pj.equipamentos, vida: pj.vida
                });
                const info = paradas[id];
                if (info) {
                    ns.app.abrirRolador({
                        titulo: `${info.nome} (${pj.identificacao.nome || "PJ"})`,
                        subtitulo: info.formulaTexto,
                        dadosBase: info.paradaTotal,
                        periciaId: id,
                        bonusSugerido: info.maiorBonusEquipamento,
                        itemBonusNome: info.itemBonusNome,
                        pjId: pj.id
                    });
                }
            }
        });

        // Escuta inputs gerais dentro do corpo da ficha
        const corpo = document.getElementById("pj-ficha-corpo");
        corpo?.addEventListener("input", (e) => {
            const t = e.target;
            if (!t || carregandoDOM || bloqueadoEdicao) return;
            if (t.type === "checkbox" || t.type === "file") return;
            if (t.classList.contains("valor-dado") || t.classList.contains("equipamento-espacos") || t.classList.contains("equipamento-bonus") || t.classList.contains("arma-espacos") || t.classList.contains("armadura-penalidade") || t.classList.contains("armadura-espacos")) {
                atualizarRegrasECalculos();
            }
            if (t.id === "pj-estresse") {
                salvarPjDoDOM("recursos.estresse");
            } else {
                salvarPjDoDOM("*");
            }
        });
    }

    function atualizarResumosSemResetarFicha() {
        const camp = getCamp();
        if (!camp) return;
        atualizarSeletorPjs();
        renderizarVisaoJogadorCompacta(camp);
        const pj = getPjAtivo();
        if (pj) {
            const loc = regras.obterLocalizacaoSobrevivente(camp, pj.id);
            const badgeLoc = document.getElementById("pj-badge-localizacao");
            if (badgeLoc) {
                badgeLoc.textContent = loc.rotulo;
                badgeLoc.className = `badge-localizacao loc-${loc.tipo}`;
            }
            const chkExp = document.getElementById("pj-em-expedicao");
            if (chkExp && document.activeElement !== chkExp) {
                chkExp.checked = camp.viagens.expedicaoAtual.includes(pj.id) || Boolean(pj.statusExpedicao);
            }
        }
        ns.imersao?.atualizarVinhetaCritica();
    }

    function renderizarLesoesAtivas(pj) {
        const resumoEl = document.getElementById("pj-resumo-lesoes-ativo");
        const listaEl = document.getElementById("pj-lista-lesoes-ativas");
        if (!pj) return;
        if (!pj.vida) pj.vida = { atual: 3, lesoes: "", lesoesAtivas: [], morto: false };
        const ativas = Array.isArray(pj.vida.lesoesAtivas) ? pj.vida.lesoesAtivas : [];
        const imp = regras.calcularImpactoLesoes(pj.vida);
        const ehMestre = ns.permissions.ehMestre();
        const podeEdit = !bloqueadoEdicao;

        if (resumoEl) {
            if (imp.morto || imp.naoPodeAgir || imp.penalidadeAbs > 0 || imp.temLetalInstavel) {
                resumoEl.hidden = false;
                resumoEl.className = "resumo-lesoes-ativo ocultar-impressao" + (imp.morto || imp.temLetalInstavel ? " critico" : "");
                resumoEl.innerHTML = "";
                const txt = document.createElement("span");
                txt.textContent = `Efeito ativo das Lesões Críticas: ${imp.resumo}`;
                resumoEl.appendChild(txt);
                if (imp.morto && ehMestre) {
                    const btnRev = document.createElement("button");
                    btnRev.type = "button";
                    btnRev.className = "btn-mini btn-secundario";
                    btnRev.textContent = "Reverter Óbito";
                    btnRev.addEventListener("click", () => {
                        pj.vida.morto = false;
                        ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
                        ns.app.agendarSalvamento({ imediato: true });
                        renderizar();
                    });
                    resumoEl.appendChild(btnRev);
                }
            } else {
                resumoEl.hidden = true;
            }
        }

        if (!listaEl) return;
        listaEl.innerHTML = "";
        ativas.forEach(les => {
            const card = document.createElement("div");
            card.className = "card-lesao-ativa" + (les.morteImediata ? " mortal" : (les.letal && !les.estabilizada ? " letal-instavel" : (les.estabilizada ? " estabilizada" : "")));

            const info = document.createElement("div");
            const st = document.createElement("strong");
            st.textContent = `[d66 ${les.codigo}] ${les.nome}`;
            const meta = document.createElement("small");
            meta.className = "texto-suave";
            meta.style.display = "block";
            const partes = [`Pen.: ${les.penalidade}`];
            if (les.letal && !les.morteImediata) {
                partes.push(les.estabilizada ? "Estabilizada" : `LETAL (Limite: ${les.limite}${les.equipamento && les.equipamento !== "—" ? `, Equip. ${les.equipamento}` : ""})`);
            }
            if (!les.morteImediata && les.recuperacao && les.recuperacao !== "—") {
                partes.push(`Rec.: ${regras.formatarTempoRestanteLesao(les.minutosRestantes)}`);
            }
            meta.textContent = partes.join(" • ");
            info.append(st, meta);

            const acoes = document.createElement("div");
            acoes.className = "linha-inline";
            if (les.letal && !les.estabilizada && !les.morteImediata && (podeEdit || ehMestre)) {
                const btnEst = document.createElement("button");
                btnEst.type = "button";
                btnEst.className = "btn-mini btn-refugio";
                btnEst.textContent = "Estabilizar";
                btnEst.title = "Marcar como estabilizada com Medicina";
                btnEst.addEventListener("click", () => {
                    les.estabilizada = true;
                    ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
                    ns.imersao?.registrarLog("vida", `${pj.identificacao?.nome || "PJ"} teve a lesão "${les.nome}" estabilizada.`, { destaque: true });
                    ns.app.agendarSalvamento({ imediato: true });
                    renderizar();
                });
                acoes.appendChild(btnEst);
            }
            if (podeEdit || ehMestre) {
                const btnCur = document.createElement("button");
                btnCur.type = "button";
                btnCur.className = "btn-mini btn-secundario";
                btnCur.textContent = "Curar";
                btnCur.title = "Remover lesão crítica (passa pela fila de aprovação se ativada)";
                btnCur.addEventListener("click", () => {
                    pj.vida.lesoesAtivas = pj.vida.lesoesAtivas.filter(x => x.id !== les.id);
                    const linhas = String(pj.vida.lesoes || "").split(/\r?\n/).filter(ln => !ln.includes(`[d66 ${les.codigo}]`));
                    pj.vida.lesoes = linhas.join("\n").trim();
                    if (les.morteImediata && !pj.vida.lesoesAtivas.some(x => x.morteImediata)) {
                        pj.vida.morto = false;
                    }
                    ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
                    ns.imersao?.registrarLog("vida", `Lesão "${les.nome}" removida/curada em ${pj.identificacao?.nome || "PJ"}.`);
                    ns.app.agendarSalvamento({ imediato: true });
                    renderizar();
                    ns.refugio?.renderizar();
                });
                acoes.appendChild(btnCur);
            }
            card.append(info, acoes);
            listaEl.appendChild(card);
        });
    }

    function aplicarLesaoCriticaAoPj(pjId, lesaoTabela) {
        const camp = getCamp();
        const pj = camp?.personagens?.find(p => p.id === pjId);
        if (!pj || !lesaoTabela) return null;
        if (!pj.vida) pj.vida = { atual: 3, lesoes: "", lesoesAtivas: [], morto: false };
        if (!Array.isArray(pj.vida.lesoesAtivas)) pj.vida.lesoesAtivas = [];

        const reg = regras.criarRegistroLesaoCritica(lesaoTabela, {
            dia: camp.diaAtual || 1,
            horaMinutos: camp.horaMinutos ?? 480
        });
        pj.vida.lesoesAtivas.push(reg);
        const linha = `[d66 ${reg.codigo}] ${reg.nome} (${reg.penalidade})`;
        pj.vida.lesoes = String(pj.vida.lesoes || "").trim() ? `${String(pj.vida.lesoes).trim()}\n${linha}` : linha;

        // Regra TWD RPG: sofrer Lesão Crítica mantém/derruba Vida para 0 (Incapacitado)
        pj.vida.atual = 0;
        if (reg.morteImediata) pj.vida.morto = true;

        ns.app.emitirPatch("personagem", pj.id, "vida", pj.vida);
        ns.imersao?.registrarLog(
            "vida",
            `Lesão Crítica em ${pj.identificacao?.nome || "PJ"}: ${linha}` + (reg.morteImediata ? " — MORTE IMEDIATA!" : " (Vida -> 0)"),
            { destaque: true }
        );
        ns.app.agendarSalvamento({ imediato: true });
        renderizar();
        ns.refugio?.renderizar();
        ns.mesa?.atualizarAlertaPnjAncora?.();
        return reg;
    }

    ns.personagens = {
        inicializar,
        renderizar,
        atualizarResumosSemResetarFicha,
        aplicarLesaoCriticaAoPj,
        criarNovoPj,
        criarNovoPnj,
        selecionarPj,
        obterPjAtivoId: () => pjAtivoId,
        popularCatalogos,
        popularSelectVinculoRefugio,
        adicionarItemAoPj,
        recarregarCardsInventarioVisual: renderizarCardsInventarioVisual
    };

})(window.TWDCampanha);
