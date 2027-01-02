/* =====================================
   PERMISSÕES, PAPÉIS E SANITIZAÇÃO REAL DE DADOS
   Módulo isomórfico: funciona no navegador (window.TWDCampanha.permissions)
   e no Node.js (server/server.js via module.exports).
   REGRA CRÍTICA: dados com visibilidade "mestre" são REMOVIDOS do payload
   antes do envio pela rede (nunca ocultos apenas via CSS).
===================================== */

(function (globalScope) {
    "use strict";

    const CAMPOS_SECRETOS_PNJ = ["problemasSecretos", "motivacaoOculta", "historicoReal"];
    const CAMPOS_SECRETOS_REGISTRO = ["comentarioSecreto"];
    const CAMPOS_CONTROLE_MESTRE_PJ = ["visibilidade", "vinculoRefugio", "selecaoBloqueada", "segredoPnj", "segredoPnjVisibilidade"];

    function personagemElegivelParaJogador(pj, campanha) {
        if (!pj || typeof pj !== "object") return false;
        if (pj.visibilidade === "mestre") return false;
        if (pj.selecaoBloqueada) return false;
        const trancarPnjs = campanha?.trancarSelecaoPnjs !== false;
        if (pj.tipoPersonagem === "pnj" && trancarPnjs) return false;
        return true;
    }

    function clonarProfundo(obj) {
        if (obj === null || obj === undefined) return obj;
        if (typeof structuredClone === "function") {
            try { return structuredClone(obj); } catch (_err) { /* fallback */ }
        }
        return JSON.parse(JSON.stringify(obj));
    }

    function normalizarVisibilidade(valor, padrao = "todos") {
        if (valor === "mestre") return "mestre";
        if (valor === "todos") return "todos";
        return padrao;
    }

    function normalizarTextoSimples(str) {
        return String(str || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
    }

    function itemNomeRevelaMapa(nome, mapaId, revelaMapaProp) {
        if (revelaMapaProp === "todos") return true;
        if (revelaMapaProp === "virginia" || revelaMapaProp === "georgia") return revelaMapaProp === mapaId;
        const norm = normalizarTextoSimples(nome);
        if (!norm || !/\b(mapas?|atlas)\b/.test(norm)) return false;
        const temVirg = norm.includes("virginia");
        const temGeo = norm.includes("georgia");
        if (temVirg && !temGeo) return mapaId === "virginia";
        if (temGeo && !temVirg) return mapaId === "georgia";
        return true;
    }

    function buscarRevelaMapaCatalogoCustom(nomeItem, campanha) {
        const cat = campanha?.catalogoPersonalizado;
        if (!cat || typeof cat !== "object") return null;
        const norm = normalizarTextoSimples(nomeItem).replace(/\s+/g, " ").trim();
        if (!norm) return null;
        if (Array.isArray(cat.itensAdicionados)) {
            for (const it of cat.itensAdicionados) {
                if (!it || !it.revelaMapa) continue;
                if (normalizarTextoSimples(it.nome).replace(/\s+/g, " ").trim() === norm) {
                    return it.revelaMapa;
                }
            }
        }
        if (cat.itensAlterados && typeof cat.itensAlterados === "object") {
            for (const it of Object.values(cat.itensAlterados)) {
                if (!it || !it.revelaMapa || !it.nome) continue;
                if (normalizarTextoSimples(it.nome).replace(/\s+/g, " ").trim() === norm) {
                    return it.revelaMapa;
                }
            }
        }
        return null;
    }

    function pjPossuiItemMapa(pj, mapaId = "virginia", campanha = null) {
        if (!pj || typeof pj !== "object") return false;
        const eq = Array.isArray(pj.equipamentos) ? pj.equipamentos : [];
        for (const it of eq) {
            if (!it || !String(it.nome || "").trim()) continue;
            const rev = it.revelaMapa || buscarRevelaMapaCatalogoCustom(it.nome, campanha);
            if (itemNomeRevelaMapa(it.nome, mapaId, rev)) return true;
        }
        const min = String(pj.inventario?.itensMinusculos || "");
        if (min.trim()) {
            const partes = min.split(/[,;\n]+/);
            for (const p of partes) {
                const limpo = p.trim();
                const rev = buscarRevelaMapaCatalogoCustom(limpo, campanha);
                if (itemNomeRevelaMapa(limpo, mapaId, rev)) return true;
            }
        }
        return false;
    }

    function pjsEstaoProximos(campanha, pjIdA, pjIdB) {
        if (!pjIdA || !pjIdB) return false;
        if (pjIdA === pjIdB) return true;
        const exp = Array.isArray(campanha?.viagens?.expedicaoAtual) ? campanha.viagens.expedicaoAtual : [];
        const aNaExp = exp.includes(pjIdA);
        const bNaExp = exp.includes(pjIdB);
        return aNaExp === bNaExp;
    }

    function obterSetoresReveladosMapa(campanha, mapaId) {
        const out = new Set();
        const coordRe = /^[A-P]([1-9]|1[0-2])$/;
        const nv = campanha?.viagens?.nevoaGuerra;
        const lista = Array.isArray(nv?.setoresRevelados?.[mapaId]) ? nv.setoresRevelados[mapaId] : [];
        lista.forEach(c => {
            const s = String(c || "").trim().toUpperCase();
            if (coordRe.test(s)) out.add(s);
        });
        const refMapa = campanha?.refugio?.coordenadaMapa?.mapa || "virginia";
        const refSetor = String(campanha?.refugio?.coordenadaMapa?.setor || "").trim().toUpperCase();
        if (refMapa === mapaId && coordRe.test(refSetor)) out.add(refSetor);
        const regs = Array.isArray(campanha?.viagens?.registros) ? campanha.viagens.registros : [];
        regs.forEach(r => {
            if (!r || r.visibilidade === "mestre") return;
            if ((r.mapa || "virginia") !== mapaId) return;
            const c = String(r.coordenada || "").trim().toUpperCase();
            if (coordRe.test(c)) out.add(c);
        });
        return Array.from(out);
    }

    function avaliarAcessoMapaJogador(campanha, pjId, mapaId = "virginia") {
        const setoresRevelados = obterSetoresReveladosMapa(campanha, mapaId);
        const nv = campanha?.viagens?.nevoaGuerra;
        if (!nv || !nv.ativa) {
            return {
                nevoaAtiva: false,
                podeVerImagemMapa: true,
                temMapaFisico: false,
                temMapaCompartilhado: false,
                compartilhadoPor: "",
                temMapaNaBase: false,
                setoresRevelados
            };
        }
        const pjs = Array.isArray(campanha?.personagens) ? campanha.personagens : [];
        const pj = pjs.find(p => p && p.id === pjId);
        const temMapaFisico = Boolean(pj && pjPossuiItemMapa(pj, mapaId, campanha));
        const exp = Array.isArray(campanha?.viagens?.expedicaoAtual) ? campanha.viagens.expedicaoAtual : [];
        const estaNaBase = Boolean(pj && !exp.includes(pj.id));
        const refMapa = campanha?.refugio?.coordenadaMapa?.mapa || "virginia";
        const temMapaNaBase = Boolean(nv.mapaNaBase && estaNaBase && refMapa === mapaId);

        const ativos = Array.isArray(nv.compartilhamentosAtivos) ? nv.compartilhamentosAtivos : [];
        let compValido = null;
        if (pjId) {
            compValido = ativos.find(c => {
                if (!c || c.paraPjId !== pjId) return false;
                if (c.mapa !== "todos" && c.mapa !== mapaId) return false;
                if (c.origem === "mestre") return true;
                const doador = pjs.find(p => p && p.id === c.dePjId);
                return Boolean(doador && pjPossuiItemMapa(doador, mapaId, campanha) && pjsEstaoProximos(campanha, c.dePjId, pjId));
            }) || null;
        }
        const temMapaCompartilhado = Boolean(compValido);
        const compartilhadoPor = compValido ? (compValido.origem === "mestre" ? "Mestre" : (compValido.deNome || "Aliado")) : "";
        return {
            nevoaAtiva: true,
            podeVerImagemMapa: temMapaFisico || temMapaCompartilhado || temMapaNaBase,
            temMapaFisico,
            temMapaCompartilhado,
            compartilhadoPor,
            temMapaNaBase,
            setoresRevelados
        };
    }

    function limparCompartilhamentosDistantes(campanha) {
        const nv = campanha?.viagens?.nevoaGuerra;
        if (!nv || !Array.isArray(nv.compartilhamentosAtivos)) return false;
        const pjs = Array.isArray(campanha?.personagens) ? campanha.personagens : [];
        const antes = nv.compartilhamentosAtivos.length;
        nv.compartilhamentosAtivos = nv.compartilhamentosAtivos.filter(c => {
            if (!c || !c.paraPjId) return false;
            if (c.origem === "mestre") return true;
            const doador = pjs.find(p => p && p.id === c.dePjId);
            if (!doador) return false;
            const mapaCheck = c.mapa === "todos" ? (pjPossuiItemMapa(doador, "virginia", campanha) || pjPossuiItemMapa(doador, "georgia", campanha)) : pjPossuiItemMapa(doador, c.mapa, campanha);
            return Boolean(mapaCheck && pjsEstaoProximos(campanha, c.dePjId, c.paraPjId));
        });
        return nv.compartilhamentosAtivos.length !== antes;
    }

    /**
     * Remove fisicamente do objeto de campanha tudo o que é exclusivo do Mestre.
     * Usado antes de enviar FULL_SYNC / JOIN_APPROVED ou pré-visualizar visão do jogador.
     */
    function sanitizarEstadoParaJogador(estado, pjVinculadoId = "", playerId = "") {
        if (!estado || typeof estado !== "object") return estado;
        const clone = clonarProfundo(estado);

        // 1. Anotações privadas do Mestre, Fila de Aprovações, Presets e Refúgios Externos
        delete clone.notasMestre;
        delete clone.filaAprovacoes;
        delete clone.refugiosExternos;
        delete clone.presetsCena;

        const idsPersonagensOcultos = new Set(
            (Array.isArray(estado.personagens) ? estado.personagens : [])
                .filter(pj => pj && pj.visibilidade === "mestre")
                .map(pj => pj.id)
        );

        // 1a. Cenários de Setor (remove cenários e pinos exclusivos do Mestre)
        if (clone.cenariosSetores && typeof clone.cenariosSetores === "object") {
            const cenariosLimpos = {};
            for (const [chave, lista] of Object.entries(clone.cenariosSetores)) {
                if (!Array.isArray(lista)) continue;
                const vis = lista
                    .filter(c => c && c.visibilidade === "todos")
                    .map(c => ({
                        ...c,
                        pinos: Array.isArray(c.pinos) ? c.pinos.filter(p => p && p.visibilidade === "todos") : []
                    }));
                if (vis.length > 0) cenariosLimpos[chave] = vis;
            }
            clone.cenariosSetores = cenariosLimpos;
        }

        // 1a2. Spotlight (remove se não destinado a este jogador e remove pinos ocultos)
        if (clone.spotlight && typeof clone.spotlight === "object" && clone.spotlight.ativo) {
            const dest = clone.spotlight.destinatarios || "todos";
            const permitido = dest === "todos" || (pjVinculadoId && dest === pjVinculadoId);
            if (!permitido) {
                clone.spotlight = { ativo: false, id: "", tipo: "cenario", titulo: "", subtitulo: "", imagemUrl: "", clima: "limpo", pinos: [], destinatarios: "todos", atualizadoEm: 0 };
            } else if (Array.isArray(clone.spotlight.pinos)) {
                clone.spotlight.pinos = clone.spotlight.pinos.filter(p => p && p.visibilidade === "todos");
            }
        }

        // 1a3. Anotações individuais sobre PNJs (cada jogador vê somente as próprias)
        if (clone.anotacoesPnjs && typeof clone.anotacoesPnjs === "object") {
            const notasLimpas = {};
            for (const [pnjId, mapaJog] of Object.entries(clone.anotacoesPnjs)) {
                if (!mapaJog || typeof mapaJog !== "object") continue;
                const propria = {};
                for (const [chaveAutor, entry] of Object.entries(mapaJog)) {
                    if (!entry || typeof entry !== "object") continue;
                    const ehDoJogador = (pjVinculadoId && entry.pjId === pjVinculadoId) || (playerId && entry.playerId === playerId);
                    if (ehDoJogador) propria[chaveAutor] = entry;
                }
                if (Object.keys(propria).length > 0) notasLimpas[pnjId] = propria;
            }
            clone.anotacoesPnjs = notasLimpas;
        }

        // 1a4. Encontros públicos de PNJs "Em Cena" (gerado no servidor sem segredos!)
        const encontrosEmCena = [];
        const addEncontroPnj = (origemTipo, obj) => {
            if (!obj || !obj.emCena) return;
            const ehFicha = origemTipo === "ficha";
            const pnjId = obj.id;
            const nome = ehFicha ? (obj.identificacao?.nome || "Sobrevivente") : (obj.nome || "Sobrevivente");
            const ocupacao = ehFicha ? (obj.identificacao?.arquetipo || "") : (obj.ocupacao || "");
            const descricao = ehFicha ? (obj.identificacao?.descricao || "") : (obj.descricao || "");
            const foto = ehFicha ? (obj.fotoWebP || "") : (obj.foto || "");
            const vidaAtual = ehFicha
                ? ([0, 1, 2, 3].includes(Number(obj.vida?.atual)) ? Number(obj.vida.atual) : 3)
                : ([0, 1, 2, 3].includes(Number(obj.vidaAtual)) ? Number(obj.vidaAtual) : 3);
            const posturaVis = obj.posturaVisibilidade === "todos";
            const entrada = {
                id: pnjId,
                origemTipo,
                nome,
                ocupacao,
                descricao,
                foto,
                vidaAtual,
                statusSituacao: obj.statusSituacao || "normal",
                posturaVisibilidade: posturaVis ? "todos" : "mestre"
            };
            if (posturaVis) {
                entrada.postura = obj.postura || "neutro";
            }
            encontrosEmCena.push(entrada);
        };
        (Array.isArray(estado.refugio?.pnjs) ? estado.refugio.pnjs : []).forEach(p => addEncontroPnj("refugio", p));
        (Array.isArray(estado.personagens) ? estado.personagens : []).filter(p => p && p.tipoPersonagem === "pnj").forEach(p => addEncontroPnj("ficha", p));
        clone.encontrosEmCena = encontrosEmCena;

        // 1b. Personagens — oculta PJs/PNJs confidenciais, segredoPnj, postura oculta e vínculo externo
        if (Array.isArray(clone.personagens)) {
            clone.personagens = clone.personagens
                .filter(pj => pj && pj.visibilidade !== "mestre")
                .map(pj => {
                    const copia = { ...pj };
                    if (copia.segredoPnjVisibilidade !== "todos") {
                        delete copia.segredoPnj;
                        copia.segredoPnjVisibilidade = "mestre";
                    }
                    if (copia.tipoPersonagem === "pnj" && copia.posturaVisibilidade !== "todos") {
                        delete copia.postura;
                        copia.posturaVisibilidade = "mestre";
                    }
                    copia.vinculoRefugio = copia.vinculoRefugio === "principal" ? "principal" : "nenhum";
                    return copia;
                });
        }

        // 1c. Histórico Auditável e Linha do Tempo (remove entradas só do Mestre)
        if (Array.isArray(clone.historicoSessao)) {
            clone.historicoSessao = clone.historicoSessao.filter(h => h && h.visibilidade !== "mestre");
        }
        if (Array.isArray(clone.eventosNarrativos)) {
            clone.eventosNarrativos = clone.eventosNarrativos.filter(ev => ev && ev.visibilidade !== "mestre");
        }

        // 1d. Pistas / Handouts (somente "todos" ou destinadas a este jogador/PJ)
        if (Array.isArray(clone.pistasHandouts)) {
            clone.pistasHandouts = clone.pistasHandouts.filter(h => {
                if (!h) return false;
                if (h.destinatarioTipo === "todos") return true;
                if (pjVinculadoId && h.destinatarioPjId === pjVinculadoId) return true;
                if (playerId && h.destinatarioPlayerId === playerId) return true;
                return false;
            });
        }

        // 1e. Sussurros (exclusivamente o canal privado do próprio jogador/PJ com o Mestre)
        if (Array.isArray(clone.sussurros)) {
            clone.sussurros = clone.sussurros.filter(s => {
                if (!s) return false;
                if (playerId && s.canalPlayerId === playerId) return true;
                if (pjVinculadoId && s.canalPjId === pjVinculadoId) return true;
                return false;
            });
        }

        // 1f. Ofertas de Itens Pendentes (remetente ou destinatário)
        if (Array.isArray(clone.ofertasItensPendentes)) {
            clone.ofertasItensPendentes = clone.ofertasItensPendentes.filter(o => {
                if (!o) return false;
                if (pjVinculadoId && (o.destinatarioPjId === pjVinculadoId || o.remetentePjId === pjVinculadoId)) return true;
                if (playerId && o.destinatarioPlayerId === playerId) return true;
                return false;
            });
        }

        // 2. Refúgio — estoque e PNJs confidenciais + campos secretos de PNJs públicos
        if (clone.refugio && typeof clone.refugio === "object") {
            if (Array.isArray(clone.refugio.itensRefugio)) {
                clone.refugio.itensRefugio = clone.refugio.itensRefugio
                    .filter(it => it && it.visibilidade !== "mestre")
                    .map(it => ({ ...it, visibilidade: "todos" }));
            }

            if (Array.isArray(clone.refugio.pnjs)) {
                clone.refugio.pnjs = clone.refugio.pnjs
                    .filter(p => p && p.visibilidade !== "mestre" && (p.vinculoRefugio || "principal") === "principal")
                    .map(p => {
                        const copia = { ...p, visibilidade: "todos", vinculoRefugio: "principal" };
                        if (copia.segredosVisibilidade !== "todos") {
                            CAMPOS_SECRETOS_PNJ.forEach(campo => { delete copia[campo]; });
                            copia.segredosVisibilidade = "mestre";
                        }
                        if (copia.posturaVisibilidade !== "todos") {
                            delete copia.postura;
                            copia.posturaVisibilidade = "mestre";
                        }
                        return copia;
                    });
            }

            if (Array.isArray(clone.refugio.projetosAtuais) && idsPersonagensOcultos.size > 0) {
                clone.refugio.projetosAtuais = clone.refugio.projetosAtuais.map(pr => ({
                    ...pr,
                    trabalhadoresIds: Array.isArray(pr?.trabalhadoresIds)
                        ? pr.trabalhadoresIds.filter(id => !idsPersonagensOcultos.has(id))
                        : []
                }));
            }
        }

        // 3. Viagens — marcadores ocultos e registros/comentários secretos
        if (clone.viagens && typeof clone.viagens === "object") {
            if (Array.isArray(clone.viagens.expedicaoAtual) && idsPersonagensOcultos.size > 0) {
                clone.viagens.expedicaoAtual = clone.viagens.expedicaoAtual.filter(id => !idsPersonagensOcultos.has(id));
            }
            if (Array.isArray(clone.viagens.marcadoresMapa)) {
                clone.viagens.marcadoresMapa = clone.viagens.marcadoresMapa
                    .filter(m => m && m.visibilidade !== "mestre")
                    .map(m => ({ ...m, visibilidade: "todos" }));
            }

            if (Array.isArray(clone.viagens.registros)) {
                clone.viagens.registros = clone.viagens.registros
                    .filter(r => r && r.visibilidade !== "mestre")
                    .map(r => {
                        const copia = { ...r, visibilidade: "todos" };
                        if (copia.comentarioSecretoVisibilidade !== "todos") {
                            CAMPOS_SECRETOS_REGISTRO.forEach(campo => { delete copia[campo]; });
                            copia.comentarioSecretoVisibilidade = "mestre";
                        }
                        return copia;
                    });
            }

            // 3b. Névoa de Guerra & Compartilhamento de Mapa (sanitização real por jogador)
            const visVirginia = avaliarAcessoMapaJogador(estado, pjVinculadoId, "virginia");
            const visGeorgia = avaliarAcessoMapaJogador(estado, pjVinculadoId, "georgia");
            clone.viagens._visaoJogador = {
                virginia: visVirginia,
                georgia: visGeorgia
            };

            if (estado.viagens?.nevoaGuerra?.ativa) {
                const revSets = {
                    virginia: new Set(visVirginia.setoresRevelados),
                    georgia: new Set(visGeorgia.setoresRevelados)
                };
                if (Array.isArray(clone.viagens.marcadoresMapa)) {
                    clone.viagens.marcadoresMapa = clone.viagens.marcadoresMapa.filter(m => {
                        const mp = m.mapa === "georgia" ? "georgia" : "virginia";
                        return revSets[mp].has(String(m.coordenada || "").toUpperCase());
                    });
                }
                if (Array.isArray(clone.viagens.registros)) {
                    clone.viagens.registros = clone.viagens.registros.filter(r => {
                        const mp = r.mapa === "georgia" ? "georgia" : "virginia";
                        return revSets[mp].has(String(r.coordenada || "").toUpperCase());
                    });
                }
                if (clone.viagens.nevoaGuerra && typeof clone.viagens.nevoaGuerra === "object") {
                    const comps = Array.isArray(clone.viagens.nevoaGuerra.compartilhamentosAtivos)
                        ? clone.viagens.nevoaGuerra.compartilhamentosAtivos
                        : [];
                    clone.viagens.nevoaGuerra.compartilhamentosAtivos = comps.filter(
                        c => c && pjVinculadoId && (c.dePjId === pjVinculadoId || c.paraPjId === pjVinculadoId)
                    );
                    const peds = Array.isArray(clone.viagens.nevoaGuerra.pedidosCompartilhamento)
                        ? clone.viagens.nevoaGuerra.pedidosCompartilhamento
                        : [];
                    clone.viagens.nevoaGuerra.pedidosCompartilhamento = peds.filter(
                        p => p && pjVinculadoId && (p.dePjId === pjVinculadoId || p.paraPjId === pjVinculadoId)
                    );
                }
            }
        }

        return clone;
    }

    function obterPorCaminho(obj, caminho) {
        const partes = String(caminho || "").split(".").filter(Boolean);
        let cur = obj;
        for (let i = 0; i < partes.length; i++) {
            if (cur === null || cur === undefined) return undefined;
            cur = cur[partes[i]];
        }
        return cur;
    }

    /**
     * Sanitiza um PATCH antes de retransmiti-lo para um jogador.
     * Retorna null se o patch não deve ser transmitido (ex: notasMestre).
     */
    function sanitizarPatchParaJogador(patch, campanhaMestre, pjVinculadoId, playerId = "") {
        if (!patch || typeof patch !== "object") return null;
        const ent = patch.entidade || "";
        const cam = String(patch.caminho || "");

        // Bloqueio absoluto das anotações privadas do Mestre, fila de aprovações e refúgios externos
        if (
            ent === "notasMestre" || cam === "notasMestre" || cam.startsWith("notasMestre.") ||
            ent === "filaAprovacoes" || cam === "filaAprovacoes" || cam.startsWith("filaAprovacoes.") ||
            ent === "refugiosExternos" || cam === "refugiosExternos" || cam.startsWith("refugiosExternos.") ||
            ent === "presetsCena" || cam === "presetsCena" || cam.startsWith("presetsCena.")
        ) {
            return null;
        }

        const copia = clonarProfundo(patch);

        // Se for personagem oculto ou com segredo privado, remove segredoPnj e vínculo externo antes de transmitir
        if (ent === "personagem" && campanhaMestre && cam !== "__DELETE__") {
            const alvo = (campanhaMestre.personagens || []).find(p => p.id === patch.id);
            if (alvo && alvo.visibilidade === "mestre") {
                return { ...copia, caminho: "__DELETE__", valor: null };
            }
            if (copia.valor && typeof copia.valor === "object" && (cam === "*" || cam === "__ADD__")) {
                if (copia.valor.segredoPnjVisibilidade !== "todos") {
                    delete copia.valor.segredoPnj;
                }
                copia.valor.vinculoRefugio = copia.valor.vinculoRefugio === "principal" ? "principal" : "nenhum";
            }
            if (cam === "segredoPnj" && alvo && alvo.segredoPnjVisibilidade !== "todos") return null;
            if (cam === "vinculoRefugio") {
                copia.valor = copia.valor === "principal" ? "principal" : "nenhum";
            }
        }

        // Para alterações estruturais de campanha, refúgio ou viagens,
        // substitui o valor pelo recorte correspondente do estado já sanitizado.
        if (campanhaMestre && (ent === "campanha" || ent === "refugio" || ent === "viagens")) {
            const limpa = sanitizarEstadoParaJogador(campanhaMestre, pjVinculadoId, playerId);
            if (ent === "campanha") {
                if (cam === "*") {
                    copia.valor = limpa;
                } else {
                    copia.valor = obterPorCaminho(limpa, cam);
                }
            } else if (ent === "refugio") {
                if (cam === "*") {
                    copia.valor = limpa.refugio;
                } else {
                    copia.valor = obterPorCaminho(limpa.refugio, cam);
                }
            } else if (ent === "viagens") {
                if (cam === "*") {
                    copia.valor = limpa.viagens;
                } else {
                    copia.valor = obterPorCaminho(limpa.viagens, cam);
                }
            }
            if (copia.valor === undefined) return null;
        }

        return copia;
    }

    /**
     * Avalia se um PATCH de jogador em personagem toca categorias protegidas por governança.
     * Retorna { interceptado, pjPermitidoImediato, solicitacoes }.
     */
    function avaliarGovernancaPatchPj(pjAntigo, patch, governanca, sessaoJogador) {
        if (!pjAntigo || !patch || !governanca || governanca.liberacaoLivre) {
            return { interceptado: false, solicitacoes: [] };
        }
        const cfg = governanca.exigirAprovacao || {};
        const cam = String(patch.caminho || "*");
        if (patch.entidade !== "personagem" || cam === "__ADD__" || cam === "__DELETE__") {
            return { interceptado: false, solicitacoes: [] };
        }

        const proposto = clonarProfundo(pjAntigo);
        if (cam === "*" && patch.valor && typeof patch.valor === "object") {
            Object.assign(proposto, clonarProfundo(patch.valor));
        } else {
            definirCaminho(proposto, cam, clonarProfundo(patch.valor));
        }

        const pjPermitido = clonarProfundo(proposto);
        const solicitacoes = [];
        const baseSol = {
            ts: Date.now(),
            playerId: sessaoJogador?.playerId || "",
            jogadorNome: sessaoJogador?.nome || "Jogador",
            pjId: pjAntigo.id,
            pjNome: pjAntigo.identificacao?.nome || "PJ sem nome"
        };

        if (cfg.atributosPericias) {
            if (JSON.stringify(pjAntigo.atributos || {}) !== JSON.stringify(proposto.atributos || {})) {
                solicitacoes.push({
                    ...baseSol,
                    id: "apr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                    categoria: "atributosPericias",
                    resumo: `Alteração de Atributos em ${baseSol.pjNome}`,
                    caminho: "atributos",
                    valorAntigo: clonarProfundo(pjAntigo.atributos || {}),
                    valorNovo: clonarProfundo(proposto.atributos || {})
                });
                pjPermitido.atributos = clonarProfundo(pjAntigo.atributos || {});
            }
            if (JSON.stringify(pjAntigo.pericias || {}) !== JSON.stringify(proposto.pericias || {})) {
                solicitacoes.push({
                    ...baseSol,
                    id: "apr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                    categoria: "atributosPericias",
                    resumo: `Alteração de Perícias em ${baseSol.pjNome}`,
                    caminho: "pericias",
                    valorAntigo: clonarProfundo(pjAntigo.pericias || {}),
                    valorNovo: clonarProfundo(proposto.pericias || {})
                });
                pjPermitido.pericias = clonarProfundo(pjAntigo.pericias || {});
            }
        }

        if (cfg.talentos) {
            const antT = JSON.stringify(pjAntigo.talentos?.selecionados || []);
            const novT = JSON.stringify(proposto.talentos?.selecionados || []);
            if (antT !== novT) {
                solicitacoes.push({
                    ...baseSol,
                    id: "apr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                    categoria: "talentos",
                    resumo: `Alteração de Talentos em ${baseSol.pjNome}`,
                    caminho: "talentos",
                    valorAntigo: clonarProfundo(pjAntigo.talentos || { selecionados: [], texto: "" }),
                    valorNovo: clonarProfundo(proposto.talentos || { selecionados: [], texto: "" })
                });
                pjPermitido.talentos = clonarProfundo(pjAntigo.talentos || { selecionados: [], texto: "" });
            }
        }

        if (cfg.experiencia) {
            const antXp = parseInt(pjAntigo.recursos?.experiencia, 10) || 0;
            const novXp = parseInt(proposto.recursos?.experiencia, 10) || 0;
            if (antXp !== novXp) {
                solicitacoes.push({
                    ...baseSol,
                    id: "apr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                    categoria: "experiencia",
                    resumo: `XP de ${baseSol.pjNome}: ${antXp} → ${novXp}`,
                    caminho: "recursos.experiencia",
                    valorAntigo: antXp,
                    valorNovo: novXp
                });
                if (!pjPermitido.recursos) pjPermitido.recursos = {};
                pjPermitido.recursos.experiencia = antXp;
            }
        }

        if (cfg.curaLesoes) {
            const antLes = String(pjAntigo.vida?.lesoes || "").trim();
            const novLes = String(proposto.vida?.lesoes || "").trim();
            const antAtivas = Array.isArray(pjAntigo.vida?.lesoesAtivas) ? pjAntigo.vida.lesoesAtivas : [];
            const novAtivas = Array.isArray(proposto.vida?.lesoesAtivas) ? proposto.vida.lesoesAtivas : [];
            const removeuAtiva = novAtivas.length < antAtivas.length;
            const reduziuTexto = Boolean(antLes && novLes !== antLes && novLes.length < antLes.length);
            if (removeuAtiva || reduziuTexto) {
                solicitacoes.push({
                    ...baseSol,
                    id: "apr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
                    categoria: "curaLesoes",
                    resumo: `Cura/remoção de Lesão Crítica em ${baseSol.pjNome}`,
                    caminho: removeuAtiva ? "vida.lesoesAtivas" : "vida.lesoes",
                    valorAntigo: removeuAtiva ? clonarProfundo(antAtivas) : antLes,
                    valorNovo: removeuAtiva ? clonarProfundo(novAtivas) : novLes
                });
                if (!pjPermitido.vida) pjPermitido.vida = {};
                if (removeuAtiva) pjPermitido.vida.lesoesAtivas = clonarProfundo(antAtivas);
                if (reduziuTexto) pjPermitido.vida.lesoes = pjAntigo.vida?.lesoes || "";
            }
        }

        return {
            interceptado: solicitacoes.length > 0,
            pjPermitidoImediato: pjPermitido,
            solicitacoes
        };
    }

    /**
     * Valida no Host/Servidor se o jogador tem permissão para aplicar um PATCH.
     */
    function validarEscritaJogador(patch, campanhaAtual, sessaoJogador) {
        if (!patch || typeof patch !== "object" || !campanhaAtual) {
            return { permitido: false, motivo: "Patch inválido." };
        }
        const ent = patch.entidade || "";
        const cam = String(patch.caminho || "");
        const pjId = sessaoJogador?.pjVinculadoId || sessaoJogador?.pjControladoId || "";
        const coletiva = Boolean(campanhaAtual.edicaoColetiva);

        // Nunca permitido para jogadores
        if (ent === "notasMestre" || cam === "notasMestre" || cam.startsWith("notasMestre.")) {
            return { permitido: false, motivo: "Anotações do Mestre são confidenciais." };
        }
        if (ent === "refugiosExternos" || cam === "refugiosExternos" || cam.startsWith("refugiosExternos.")) {
            return { permitido: false, motivo: "Refúgios externos são exclusivos do Mestre." };
        }
        if (ent === "campanha") {
            return { permitido: false, motivo: "Apenas o Mestre pode alterar configurações ou o relógio da campanha." };
        }

        if (ent === "personagem") {
            if (cam === "__DELETE__") {
                return { permitido: false, motivo: "Apenas o Mestre pode excluir personagens." };
            }
            if (cam === "__ADD__") {
                return coletiva
                    ? { permitido: true }
                    : { permitido: false, motivo: "Apenas o Mestre pode criar novos personagens." };
            }
            if (CAMPOS_CONTROLE_MESTRE_PJ.some(c => cam === c || cam.startsWith(`${c}.`))) {
                return { permitido: false, motivo: "Apenas o Mestre pode alterar visibilidade, vínculo de refúgio ou bloqueio de seleção." };
            }
            const alvo = (campanhaAtual.personagens || []).find(p => p && p.id === patch.id);
            if (alvo && alvo.visibilidade === "mestre") {
                return { permitido: false, motivo: "Este personagem está oculto pelo Mestre." };
            }
            if (coletiva) return { permitido: true };
            if (pjId && patch.id === pjId) return { permitido: true };
            return { permitido: false, motivo: "Você só pode editar o seu personagem vinculado." };
        }

        if (ent === "refugio" || ent === "viagens") {
            if (!coletiva) {
                return { permitido: false, motivo: "A edição coletiva de Refúgio/Mapa está desativada pelo Mestre." };
            }
            // Mesmo com edição coletiva, jogador não pode criar marcador confidencial
            if (ent === "viagens" && (cam === "marcadoresMapa" || cam === "*") && patch.valor) {
                const lista = cam === "marcadoresMapa" ? patch.valor : patch.valor.marcadoresMapa;
                if (Array.isArray(lista) && lista.some(m => m && m.visibilidade === "mestre")) {
                    return { permitido: false, motivo: "Apenas o Mestre pode definir marcadores confidenciais." };
                }
            }
            return { permitido: true };
        }

        return { permitido: false, motivo: `Entidade não permitida: ${ent}` };
    }

    function definirCaminho(alvo, caminho, valor) {
        const partes = String(caminho || "").split(".").filter(Boolean);
        if (partes.length === 0) return false;
        let cur = alvo;
        for (let i = 0; i < partes.length - 1; i++) {
            const p = partes[i];
            if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== "object") {
                cur[p] = /^\d+$/.test(partes[i + 1]) ? [] : {};
            }
            cur = cur[p];
        }
        cur[partes[partes.length - 1]] = valor;
        return true;
    }

    function mesclarItensVisiveisComSecretos(existentes, recebidos, camposSecretos = [], flagSegredo = "", preservarExternos = false) {
        const listaAntiga = Array.isArray(existentes) ? existentes : [];
        const listaNova = Array.isArray(recebidos) ? recebidos : [];

        // Mantém intactos todos os registros que são confidenciais para o Mestre (ou vinculados a refúgios externos)
        const ocultos = listaAntiga.filter(x => x && (
            x.visibilidade === "mestre" ||
            (preservarExternos && (x.vinculoRefugio || "principal") !== "principal")
        ));
        const idsOcultos = new Set(ocultos.filter(x => x.id).map(x => x.id));
        const mapaAntigoPorId = new Map();
        listaAntiga.forEach(x => { if (x && x.id) mapaAntigoPorId.set(x.id, x); });

        const publicosMesclados = listaNova
            .filter(x => x && x.visibilidade !== "mestre" && !(x.id && idsOcultos.has(x.id)))
            .map(novo => {
                const copia = clonarProfundo(novo);
                copia.visibilidade = "todos";
                const antigo = novo.id ? mapaAntigoPorId.get(novo.id) : null;
                if (antigo) {
                    if (camposSecretos.length > 0) {
                        const segVis = antigo[flagSegredo] === "todos" ? "todos" : "mestre";
                        if (segVis === "mestre") {
                            // Preserva os campos secretos originais do Mestre que o jogador nunca recebeu
                            camposSecretos.forEach(c => {
                                if (antigo[c] !== undefined) copia[c] = antigo[c];
                            });
                            copia[flagSegredo] = "mestre";
                        }
                    }
                    // Preserva controles de PNJ exclusivos do Mestre
                    if (preservarExternos) {
                        if (antigo.emCena !== undefined) copia.emCena = antigo.emCena;
                        if (antigo.postura !== undefined) copia.postura = antigo.postura;
                        if (antigo.posturaVisibilidade !== undefined) copia.posturaVisibilidade = antigo.posturaVisibilidade;
                        if (antigo.statusSituacao !== undefined) copia.statusSituacao = antigo.statusSituacao;
                    }
                }
                return copia;
            });

        return [...publicosMesclados, ...ocultos];
    }

    /**
     * Aplica no estado completo do Mestre/Servidor um PATCH vindo de um jogador,
     * preservando integralmente qualquer dado confidencial ausente no payload do jogador.
     */
    function mesclarPatchSeguroDoJogador(campanhaMestre, patch, _sessaoJogador) {
        if (!campanhaMestre || !patch) return false;
        const { entidade, id, caminho, valor } = patch;
        const cam = String(caminho || "*");

        if (entidade === "personagem") {
            const idx = campanhaMestre.personagens.findIndex(p => p.id === id);
            if (cam === "__ADD__") {
                const novo = clonarProfundo(valor || {});
                novo.visibilidade = "todos";
                if (idx >= 0) campanhaMestre.personagens[idx] = novo;
                else campanhaMestre.personagens.push(novo);
                return true;
            }
            if (idx < 0) return false;
            if (CAMPOS_CONTROLE_MESTRE_PJ.some(c => cam === c || cam.startsWith(`${c}.`))) {
                return false;
            }
            if (cam === "*") {
                const antigo = campanhaMestre.personagens[idx];
                const mesclado = clonarProfundo(valor);
                CAMPOS_CONTROLE_MESTRE_PJ.forEach(campo => {
                    if (antigo[campo] !== undefined) mesclado[campo] = antigo[campo];
                });
                ["emCena", "postura", "posturaVisibilidade", "statusSituacao"].forEach(campo => {
                    if (antigo[campo] !== undefined) mesclado[campo] = antigo[campo];
                });
                campanhaMestre.personagens[idx] = mesclado;
                return true;
            }
            return definirCaminho(campanhaMestre.personagens[idx], cam, clonarProfundo(valor));
        }

        if (entidade === "refugio") {
            if (!campanhaMestre.refugio) campanhaMestre.refugio = {};
            if (cam === "itensRefugio") {
                campanhaMestre.refugio.itensRefugio = mesclarItensVisiveisComSecretos(
                    campanhaMestre.refugio.itensRefugio,
                    valor
                );
                return true;
            }
            if (cam === "pnjs") {
                campanhaMestre.refugio.pnjs = mesclarItensVisiveisComSecretos(
                    campanhaMestre.refugio.pnjs,
                    valor,
                    CAMPOS_SECRETOS_PNJ,
                    "segredosVisibilidade",
                    true
                );
                return true;
            }
            if (cam === "*") {
                const novo = clonarProfundo(valor || {});
                novo.itensRefugio = mesclarItensVisiveisComSecretos(
                    campanhaMestre.refugio.itensRefugio,
                    novo.itensRefugio
                );
                novo.pnjs = mesclarItensVisiveisComSecretos(
                    campanhaMestre.refugio.pnjs,
                    novo.pnjs,
                    CAMPOS_SECRETOS_PNJ,
                    "segredosVisibilidade",
                    true
                );
                campanhaMestre.refugio = { ...campanhaMestre.refugio, ...novo };
                return true;
            }
            return definirCaminho(campanhaMestre.refugio, cam, clonarProfundo(valor));
        }

        if (entidade === "viagens") {
            if (!campanhaMestre.viagens) campanhaMestre.viagens = {};
            if (cam === "marcadoresMapa") {
                campanhaMestre.viagens.marcadoresMapa = mesclarItensVisiveisComSecretos(
                    campanhaMestre.viagens.marcadoresMapa,
                    valor
                );
                return true;
            }
            if (cam === "registros") {
                campanhaMestre.viagens.registros = mesclarItensVisiveisComSecretos(
                    campanhaMestre.viagens.registros,
                    valor,
                    CAMPOS_SECRETOS_REGISTRO,
                    "comentarioSecretoVisibilidade"
                );
                return true;
            }
            if (cam === "*") {
                const novo = clonarProfundo(valor || {});
                novo.marcadoresMapa = mesclarItensVisiveisComSecretos(
                    campanhaMestre.viagens.marcadoresMapa,
                    novo.marcadoresMapa
                );
                novo.registros = mesclarItensVisiveisComSecretos(
                    campanhaMestre.viagens.registros,
                    novo.registros,
                    CAMPOS_SECRETOS_REGISTRO,
                    "comentarioSecretoVisibilidade"
                );
                campanhaMestre.viagens = { ...campanhaMestre.viagens, ...novo };
                return true;
            }
            return definirCaminho(campanhaMestre.viagens, cam, clonarProfundo(valor));
        }

        return false;
    }

    /* -----------------------------
       Estado de Sessão (somente navegador)
    ----------------------------- */

    const ehNavegador = typeof window !== "undefined";
    let sessao = {
        role: "mestre", // "mestre" | "jogador"
        playerId: "",
        nomeJogador: "",
        pjVinculadoId: "",
        bloqueadoPorRede: false
    };
    const ouvintes = new Set();

    function obterOuCriarPlayerId() {
        if (!ehNavegador) return "server";
        try {
            let pid = sessionStorage.getItem("twd-player-id");
            if (!pid) {
                pid = "jog-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
                sessionStorage.setItem("twd-player-id", pid);
            }
            return pid;
        } catch (_err) {
            return "jog-" + Math.random().toString(36).slice(2, 8);
        }
    }

    function inicializarSessaoCliente() {
        if (!ehNavegador) return sessao;
        sessao.playerId = obterOuCriarPlayerId();
        try {
            const nomeSalvo = sessionStorage.getItem("twd-nome-jogador") || localStorage.getItem("twd-nome-jogador") || "";
            const pjSalvo = sessionStorage.getItem("twd-pj-vinculado") || "";
            sessao.nomeJogador = nomeSalvo;
            sessao.pjVinculadoId = pjSalvo;
        } catch (_err) { /* ignore */ }

        const params = new URLSearchParams(window.location.search || "");
        const entrarLan = params.get("entrar") === "lan";
        const salaCurta = Boolean(params.get("sala"));
        const hostRemoto = Boolean(
            window.location.protocol.startsWith("http") &&
            window.location.hostname &&
            window.location.hostname !== "localhost" &&
            window.location.hostname !== "127.0.0.1" &&
            window.location.hostname !== "::1"
        );
        if (entrarLan || salaCurta || hostRemoto) {
            sessao.role = "jogador";
        } else {
            try {
                const papelSalvo = sessionStorage.getItem("twd-papel-local");
                if (papelSalvo === "jogador" || papelSalvo === "mestre") {
                    sessao.role = papelSalvo;
                }
            } catch (_err) { /* ignore */ }
        }
        return obterSessao();
    }

    function obterSessao() {
        return { ...sessao };
    }

    function notificar() {
        const snap = obterSessao();
        if (ehNavegador && document.body) {
            document.body.dataset.papel = snap.role;
        }
        ouvintes.forEach(fn => {
            try { fn(snap); } catch (_err) { /* ignore */ }
        });
    }

    function aoMudarSessao(fn) {
        if (typeof fn === "function") ouvintes.add(fn);
        return () => ouvintes.delete(fn);
    }

    function definirPapel(novoPapel, { forcar = false, bloqueadoPorRede = undefined } = {}) {
        const validado = novoPapel === "jogador" ? "jogador" : "mestre";
        if (sessao.bloqueadoPorRede && !forcar) return false;
        sessao.role = validado;
        if (bloqueadoPorRede !== undefined) sessao.bloqueadoPorRede = Boolean(bloqueadoPorRede);
        if (ehNavegador && !sessao.bloqueadoPorRede) {
            try { sessionStorage.setItem("twd-papel-local", validado); } catch (_err) { /* ignore */ }
        }
        notificar();
        return true;
    }

    function definirBloqueioRede(bloqueado, papelFixo = null) {
        sessao.bloqueadoPorRede = Boolean(bloqueado);
        if (papelFixo === "mestre" || papelFixo === "jogador") {
            sessao.role = papelFixo;
        }
        notificar();
    }

    function definirNomeJogador(nome) {
        sessao.nomeJogador = String(nome || "").trim().slice(0, 40);
        if (ehNavegador) {
            try {
                sessionStorage.setItem("twd-nome-jogador", sessao.nomeJogador);
                localStorage.setItem("twd-nome-jogador", sessao.nomeJogador);
            } catch (_err) { /* ignore */ }
        }
        notificar();
    }

    function definirPjVinculado(pjId) {
        sessao.pjVinculadoId = String(pjId || "");
        if (ehNavegador) {
            try { sessionStorage.setItem("twd-pj-vinculado", sessao.pjVinculadoId); } catch (_err) { /* ignore */ }
        }
        notificar();
    }

    function ehMestre() {
        return sessao.role === "mestre";
    }

    function ehJogador() {
        return sessao.role === "jogador";
    }

    function podeEditarLocal(campanhaAtual, entidade, id) {
        if (ehMestre()) return true;
        if (!campanhaAtual) return false;
        if (entidade === "campanha" || entidade === "notasMestre") return false;
        if (campanhaAtual.edicaoColetiva) {
            return entidade === "personagem" || entidade === "refugio" || entidade === "viagens";
        }
        return entidade === "personagem" && Boolean(sessao.pjVinculadoId) && id === sessao.pjVinculadoId;
    }

    function inserirItemNoInventarioPjObj(pj, item, ofertaId = "") {
        if (!pj || !item || !String(item.nome || "").trim()) return false;
        if (!Array.isArray(pj.armas)) pj.armas = [];
        if (!Array.isArray(pj.armaduras)) pj.armaduras = [];
        if (!Array.isArray(pj.equipamentos)) pj.equipamentos = [];

        const oid = String(ofertaId || item._ofertaId || "");
        if (oid) {
            const ja = [...pj.armas, ...pj.armaduras, ...pj.equipamentos].some(x => x && x._ofertaId === oid);
            if (ja) return true;
        }

        const colocarNaPrimeiraVaga = (lista, novo) => {
            const idx = lista.findIndex(r => !r || !String(r.nome || "").trim());
            if (idx >= 0) lista[idx] = novo;
            else lista.push(novo);
        };

        const esp = item.espacos !== undefined && item.espacos !== "" ? String(item.espacos) : "1";
        const tipo = item.tipo || "equipamento";
        if (tipo === "arma") {
            colocarNaPrimeiraVaga(pj.armas, {
                nome: String(item.nome).trim(),
                dano: item.dano || "",
                bonus: item.bonus || "",
                alcance: item.alcance || "",
                espacos: esp,
                municao: Math.max(0, parseInt(item.municao, 10) || 0),
                ...(oid ? { _ofertaId: oid } : {})
            });
        } else if (tipo === "armadura") {
            colocarNaPrimeiraVaga(pj.armaduras, {
                nome: String(item.nome).trim(),
                protecao: item.protecao || "",
                penalidade: item.penalidade !== undefined ? String(item.penalidade) : "0",
                espacos: esp,
                ...(oid ? { _ofertaId: oid } : {})
            });
        } else {
            colocarNaPrimeiraVaga(pj.equipamentos, {
                origem: item.origem || "",
                nome: String(item.nome).trim(),
                bonus: item.bonus || "",
                espacos: esp,
                ...(oid ? { _ofertaId: oid } : {})
            });
        }
        pj.atualizadoEm = new Date().toISOString();
        return true;
    }

    function processarEventoClienteNoHost(campanha, acao, dados = {}, sessaoJog = {}) {
        if (!campanha || !acao) return { ok: false, sincronizar: false, notice: "" };
        const nomeJog = String(sessaoJog.nome || "Jogador");
        const pidJog = String(sessaoJog.playerId || "");
        const pjVinc = String(sessaoJog.pjVinculadoId || sessaoJog.pjControladoId || "");
        const agora = Date.now();
        const horaStr = new Date(agora).toLocaleTimeString("pt-BR", { hour12: false, hour: "2-digit", minute: "2-digit" });
        const pushLog = (categoria, texto, destaque = false) => {
            if (!Array.isArray(campanha.historicoSessao)) campanha.historicoSessao = [];
            campanha.historicoSessao.push({
                id: "log-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                timestamp: agora,
                hora: horaStr,
                dia: campanha.diaAtual || 1,
                categoria: categoria || "geral",
                autor: nomeJog,
                texto: String(texto || ""),
                destaque: Boolean(destaque),
                visibilidade: "todos"
            });
            if (campanha.historicoSessao.length > 150) {
                campanha.historicoSessao.splice(0, campanha.historicoSessao.length - 150);
            }
        };

        if (acao === "ROLL_LOG") {
            pushLog(dados.categoria || "rolagem", dados.texto || "", Boolean(dados.destaque));
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "WHISPER_SEND") {
            const txt = String(dados.texto || "").trim();
            if (!txt) return { ok: false, sincronizar: false, notice: "" };
            if (!Array.isArray(campanha.sussurros)) campanha.sussurros = [];
            campanha.sussurros.push({
                id: "sus-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                timestamp: agora,
                hora: horaStr,
                dePapel: "jogador",
                deNome: nomeJog,
                canalPlayerId: pidJog,
                canalPjId: pjVinc,
                canalNome: nomeJog,
                texto: txt
            });
            if (campanha.sussurros.length > 200) {
                campanha.sussurros.splice(0, campanha.sussurros.length - 200);
            }
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "REFUGE_DEPOSIT_ITEM") {
            const pjId = pjVinc || String(dados.pjId || "");
            const coletiva = Boolean(campanha.edicaoColetiva);
            if (!coletiva && (!pjVinc || pjId !== pjVinc)) {
                return { ok: false, sincronizar: false, notice: "Você só pode guardar itens do seu próprio personagem." };
            }
            const pjAlvo = (campanha.personagens || []).find(p => p && p.id === pjId);
            if (!pjAlvo || pjAlvo.visibilidade === "mestre") {
                return { ok: false, sincronizar: false, notice: "Personagem indisponível para guardar item." };
            }
            const itemObj = dados.item && typeof dados.item === "object" ? dados.item : {};
            const tipo = itemObj.tipo || dados.tipo || "equipamento";
            const nomeItem = String(itemObj.nome || "").trim();
            if (!nomeItem) return { ok: false, sincronizar: false, notice: "" };
            const arrKey = tipo === "arma" ? "armas" : (tipo === "armadura" ? "armaduras" : "equipamentos");
            const arr = Array.isArray(pjAlvo[arrKey]) ? pjAlvo[arrKey] : [];
            const oid = String(itemObj._ofertaId || dados._ofertaId || "");
            let idx = -1;
            if (oid) idx = arr.findIndex(x => x && String(x._ofertaId || "") === oid);
            if (idx < 0) idx = arr.findIndex(x => x && String(x.nome || "").trim() === nomeItem);
            if (idx < 0) {
                return { ok: false, sincronizar: false, notice: "Item não encontrado na ficha para guardar." };
            }
            const [removido] = arr.splice(idx, 1);
            pjAlvo[arrKey] = arr;
            pjAlvo.atualizadoEm = new Date().toISOString();
            if (!campanha.refugio || typeof campanha.refugio !== "object") campanha.refugio = {};
            if (!Array.isArray(campanha.refugio.itensRefugio)) campanha.refugio.itensRefugio = [];
            campanha.refugio.itensRefugio.push({
                id: "item-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                nome: nomeItem,
                categoria: String(dados.categoria || "Geral"),
                quantidade: 1,
                local: String(dados.local || (tipo === "arma" ? "Arsenal" : "Depósito Geral")),
                observacoes: String(dados.observacoes || ""),
                visibilidade: "todos",
                dadosOrigem: { ...(removido || {}), ...itemObj, tipo }
            });
            pushLog("item", `${nomeJog} guardou "${nomeItem}" no estoque do Refúgio.`);
            return { ok: true, sincronizar: true, notice: `"${nomeItem}" guardado no estoque do Refúgio!` };
        }

        if (acao === "REFUGE_WITHDRAW_REQUEST") {
            const itemId = String(dados.itemId || "");
            const pjId = pjVinc || String(dados.pjId || "");
            const itemNome = String(dados.itemNome || "Item");
            const qtd = Math.max(1, parseInt(dados.quantidade, 10) || 1);
            const gov = campanha.governanca || {};
            const exigir = !gov.liberacaoLivre && Boolean(gov.exigirAprovacao?.retiradaEstoqueRefugio);
            if (exigir) {
                if (!Array.isArray(campanha.filaAprovacoes)) campanha.filaAprovacoes = [];
                campanha.filaAprovacoes.push({
                    id: "apr-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                    ts: agora,
                    categoria: "retiradaEstoqueRefugio",
                    playerId: pidJog,
                    jogadorNome: nomeJog,
                    pjId,
                    pjNome: nomeJog,
                    itemId,
                    quantidade: qtd,
                    resumo: `Retirar "${itemNome}" do estoque do Refúgio`
                });
                return { ok: true, sincronizar: true, notice: `Pedido de retirada de "${itemNome}" enviado ao Mestre.` };
            }
            const refItens = campanha.refugio?.itensRefugio || [];
            const itemObj = refItens.find(it => it && it.id === itemId);
            const pjAlvo = (campanha.personagens || []).find(p => p && p.id === pjId);
            if (itemObj && pjAlvo) {
                const origem = itemObj.dadosOrigem || { tipo: "equipamento", nome: itemObj.nome || itemNome, bonus: "", espacos: "1" };
                inserirItemNoInventarioPjObj(pjAlvo, origem, "ret-" + agora.toString(36));
                const atual = Math.max(0, parseInt(itemObj.quantidade, 10) || 1);
                if (qtd >= atual) {
                    campanha.refugio.itensRefugio = refItens.filter(it => it && it.id !== itemId);
                } else {
                    itemObj.quantidade = atual - qtd;
                }
                pushLog("item", `${nomeJog} retirou "${itemObj.nome || itemNome}" do estoque do Refúgio.`);
                return { ok: true, sincronizar: true, notice: `"${itemObj.nome || itemNome}" transferido para sua ficha!` };
            }
            if (acao === "SIGNAL_TOGGLE") {
            if (!campanha.sinalizadoresMesa || typeof campanha.sinalizadoresMesa !== "object") {
                campanha.sinalizadoresMesa = {};
            }
            const tipo = dados.tipo === "duvida" ? "duvida" : "agir";
            const chave = pidJog || pjVinc || nomeJog;
            const atual = campanha.sinalizadoresMesa[chave];
            if (atual && atual.tipo === tipo) {
                delete campanha.sinalizadoresMesa[chave];
            } else {
                const pjObj = (campanha.personagens || []).find(p => p && p.id === pjVinc);
                campanha.sinalizadoresMesa[chave] = {
                    playerId: pidJog,
                    pjId: pjVinc,
                    nome: nomeJog,
                    pjNome: pjObj?.identificacao?.nome || nomeJog,
                    tipo,
                    ts: agora
                };
            }
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ROLL_REQUEST_SUBMIT") {
            const reqId = String(dados.requestId || "");
            const lista = Array.isArray(campanha.solicitacoesTeste) ? campanha.solicitacoesTeste : [];
            const req = lista.find(r => r && r.id === reqId);
            if (!req) return { ok: false, sincronizar: false, notice: "" };
            const alvoPj = pjVinc || String(dados.pjId || "");
            if (!req.respostas || typeof req.respostas !== "object") req.respostas = {};
            req.respostas[alvoPj] = {
                pjId: alvoPj,
                jogadorNome: nomeJog,
                modo: dados.modo === "fisico" ? "fisico" : "digital",
                sucessos: Math.max(0, parseInt(dados.sucessos, 10) || 0),
                errantes: Math.max(0, parseInt(dados.errantes, 10) || 0),
                forcada: Boolean(dados.forcada),
                ajudantes: Array.isArray(dados.ajudantes) ? dados.ajudantes : [],
                ts: agora
            };
            pushLog(
                "rolagem",
                `[Teste Solicitado] ${nomeJog} — ${req.titulo || "Teste"} (${dados.modo === "fisico" ? "Físico" : "Digital"}): ${req.respostas[alvoPj].sucessos} sucesso(s)` +
                (req.respostas[alvoPj].errantes > 0 ? ` • ${req.respostas[alvoPj].errantes} Errante(s)!` : ""),
                true
            );
            return { ok: true, sincronizar: true, notice: "Resultado do teste enviado ao Mestre!" };
        }

        if (acao === "ROLL_ASSIST_OPEN") {
            if (!Array.isArray(campanha.rolagensAtivas)) campanha.rolagensAtivas = [];
            const rid = String(dados.id || `rol-${agora.toString(36)}`);
            const pjId = pjVinc || String(dados.pjId || "");
            campanha.rolagensAtivas = campanha.rolagensAtivas.filter(r => r && r.id !== rid && r.pjId !== pjId);
            campanha.rolagensAtivas.push({
                id: rid,
                pjId,
                playerId: pidJog,
                pjNome: String(dados.pjNome || nomeJog),
                titulo: String(dados.titulo || "Teste"),
                ajudantes: [],
                criadoEm: agora
            });
            if (campanha.rolagensAtivas.length > 10) campanha.rolagensAtivas.splice(0, campanha.rolagensAtivas.length - 10);
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ROLL_ASSIST_ADD") {
            if (!Array.isArray(campanha.rolagensAtivas)) return { ok: false, sincronizar: false, notice: "" };
            const rid = String(dados.rolagemId || "");
            const rol = campanha.rolagensAtivas.find(r => r && r.id === rid);
            if (!rol) return { ok: false, sincronizar: false, notice: "" };
            if (!Array.isArray(rol.ajudantes)) rol.ajudantes = [];
            const pjAjudante = pjVinc ? (campanha.personagens || []).find(p => p && p.id === pjVinc) : null;
            const nomeAjudante = pjAjudante?.identificacao?.nome || nomeJog;
            const jaAjudou = rol.ajudantes.some(a => (pidJog && a.playerId === pidJog) || (pjVinc && a.pjId === pjVinc));
            const ehMesmoPj = pjVinc && rol.pjId === pjVinc;
            if (!jaAjudou && !ehMesmoPj) {
                rol.ajudantes.push({ playerId: pidJog, pjId: pjVinc, nome: nomeAjudante });
                pushLog("ajuda", `${nomeAjudante} prestou Ação de Ajuda (+1 dado) para ${rol.pjNome} em "${rol.titulo}".`, true);
                return { ok: true, sincronizar: true, notice: `Você está ajudando ${rol.pjNome} (+1 dado)!` };
            }
            return { ok: true, sincronizar: false, notice: "" };
        }

        if (acao === "ROLL_ASSIST_CLOSE") {
            if (!Array.isArray(campanha.rolagensAtivas)) return { ok: false, sincronizar: false, notice: "" };
            const rid = String(dados.rolagemId || "");
            campanha.rolagensAtivas = campanha.rolagensAtivas.filter(r => r && r.id !== rid);
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ANCHOR_SCENE_USE") {
            const pjId = pjVinc || String(dados.pjId || "");
            const pjAlvo = (campanha.personagens || []).find(p => p && p.id === pjId);
            if (!pjAlvo || pjAlvo.visibilidade === "mestre") {
                return { ok: false, sincronizar: false, notice: "Personagem indisponível." };
            }
            if (pjAlvo.ancoraUsadaSessao) {
                return { ok: false, sincronizar: false, notice: "Cena de Âncora já foi usada nesta sessão." };
            }
            pjAlvo.ancoraUsadaSessao = true;
            if (!pjAlvo.recursos) pjAlvo.recursos = { estresse: 0, experiencia: 0 };
            pjAlvo.recursos.estresse = Math.max(0, (parseInt(pjAlvo.recursos.estresse, 10) || 0) - 1);
            pjAlvo.atualizadoEm = new Date().toISOString();
            const nomePj = pjAlvo.identificacao?.nome || nomeJog;
            const nomeAncora = pjAlvo.relacionamentos?.pjAncora || pjAlvo.relacionamentos?.pnjAncora || "Âncora";
            pushLog("ancora", `${nomePj} usou Cena de Âncora (${nomeAncora}) e aliviou 1 Estresse.`, true);
            return { ok: true, sincronizar: true, notice: "Cena de Âncora usada! Estresse aliviado em 1." };
        }

        if (acao === "MURAL_UPDATE") {
            const campo = dados.campo;
            if (!["planosExpedicao", "prioridadesColeta", "notasFaccoes"].includes(campo)) {
                return { ok: false, sincronizar: false, notice: "" };
            }
            if (!campanha.muralGrupo || typeof campanha.muralGrupo !== "object") {
                campanha.muralGrupo = { planosExpedicao: "", prioridadesColeta: "", notasFaccoes: "", atualizadoPor: "", atualizadoEm: 0 };
            }
            campanha.muralGrupo[campo] = String(dados.valor || "").slice(0, 6000);
            campanha.muralGrupo.atualizadoPor = nomeJog;
            campanha.muralGrupo.atualizadoEm = agora;
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "PNJ_NOTE_SAVE") {
            const pnjId = String(dados.pnjId || "").trim();
            if (!pnjId) return { ok: false, sincronizar: false, notice: "" };
            if (!campanha.anotacoesPnjs || typeof campanha.anotacoesPnjs !== "object") {
                campanha.anotacoesPnjs = {};
            }
            if (!campanha.anotacoesPnjs[pnjId] || typeof campanha.anotacoesPnjs[pnjId] !== "object") {
                campanha.anotacoesPnjs[pnjId] = {};
            }
            const chaveAutor = pidJog || pjVinc || nomeJog;
            campanha.anotacoesPnjs[pnjId][chaveAutor] = {
                playerId: pidJog,
                pjId: pjVinc,
                nome: nomeJog,
                texto: String(dados.texto || "").slice(0, 2000),
                atualizadoEm: agora
            };
            return { ok: true, sincronizar: true, notice: "" };
        }

        return { ok: false, sincronizar: false, notice: "" };
        }

        if (acao === "TRADE_OFFER_CREATE") {
            const remId = pjVinc || String(dados.remetentePjId || "");
            const destId = String(dados.destinatarioPjId || "");
            const itemObj = dados.item && typeof dados.item === "object" ? dados.item : {};
            const itemTipo = String(dados.itemTipo || itemObj.tipo || "equipamento");
            const destNome = String(dados.destinatarioNome || "PJ");
            const msgNar = String(dados.mensagemNarrativa || "");
            const gov = campanha.governanca || {};
            const exigir = !gov.liberacaoLivre && Boolean(gov.exigirAprovacao?.trocasJogadores);
            if (exigir) {
                if (!Array.isArray(campanha.filaAprovacoes)) campanha.filaAprovacoes = [];
                campanha.filaAprovacoes.push({
                    id: "apr-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                    ts: agora,
                    categoria: "trocasJogadores",
                    playerId: pidJog,
                    jogadorNome: nomeJog,
                    remetentePjId: remId,
                    destinatarioPjId: destId,
                    destinatarioNome: destNome,
                    itemTipo,
                    item: itemObj,
                    mensagemNarrativa: msgNar,
                    resumo: `Troca de "${itemObj.nome || "Item"}" → ${destNome}`
                });
                return { ok: true, sincronizar: true, notice: "Proposta de troca enviada para aprovação do Mestre." };
            }
            const remPj = (campanha.personagens || []).find(p => p && p.id === remId);
            if (remPj) {
                const arrKey = itemTipo === "arma" ? "armas" : (itemTipo === "armadura" ? "armaduras" : "equipamentos");
                const arr = remPj[arrKey] || [];
                const idx = arr.findIndex(x => x && String(x.nome || "").trim() === String(itemObj.nome || "").trim());
                if (idx >= 0) arr.splice(idx, 1);
            }
            if (!Array.isArray(campanha.ofertasItensPendentes)) campanha.ofertasItensPendentes = [];
            campanha.ofertasItensPendentes.push({
                id: "ofr-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                timestamp: agora,
                dia: campanha.diaAtual || 1,
                origemTipo: "jogador",
                remetenteNome: nomeJog,
                remetentePjId: remId,
                destinatarioPjId: destId,
                destinatarioPlayerId: "",
                destinatarioNome: destNome,
                item: { tipo: itemTipo, ...itemObj },
                mensagemNarrativa: msgNar
            });
            pushLog("item", `Enviou oferta de "${itemObj.nome || "Item"}" para ${destNome}.`);
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ITEM_OFFER_RESPOND") {
            const oid = String(dados.ofertaId || "");
            const aceitar = Boolean(dados.aceitar);
            const ofertas = Array.isArray(campanha.ofertasItensPendentes) ? campanha.ofertasItensPendentes : [];
            const idx = ofertas.findIndex(o => o && o.id === oid);
            if (idx < 0) return { ok: true, sincronizar: false, notice: "" };
            const [ofr] = ofertas.splice(idx, 1);
            const item = ofr.item || {};
            const pjDest = (campanha.personagens || []).find(p => p && p.id === ofr.destinatarioPjId);
            if (pjDest) {
                if (!Array.isArray(pjDest.ultimasOfertasRespondidas)) pjDest.ultimasOfertasRespondidas = [];
                if (!pjDest.ultimasOfertasRespondidas.some(r => r && r.id === oid)) {
                    pjDest.ultimasOfertasRespondidas.push({ id: oid, aceito: aceitar, ts: agora });
                    if (pjDest.ultimasOfertasRespondidas.length > 50) {
                        pjDest.ultimasOfertasRespondidas.splice(0, pjDest.ultimasOfertasRespondidas.length - 50);
                    }
                }
            }
            if (aceitar && pjDest) {
                inserirItemNoInventarioPjObj(pjDest, item, oid);
            } else if (!aceitar && ofr.origemTipo === "jogador" && ofr.remetentePjId) {
                const pjRem = (campanha.personagens || []).find(p => p && p.id === ofr.remetentePjId);
                if (pjRem) inserirItemNoInventarioPjObj(pjRem, item, oid + "-devolvido");
            }
            pushLog(
                "item",
                aceitar ? `${nomeJog} aceitou "${item.nome || "Item"}".` : `${nomeJog} deixou "${item.nome || "Item"}" para trás.`,
                aceitar
            );
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "SIGNAL_TOGGLE") {
            if (!campanha.sinalizadoresMesa || typeof campanha.sinalizadoresMesa !== "object") {
                campanha.sinalizadoresMesa = {};
            }
            const tipo = dados.tipo === "duvida" ? "duvida" : "agir";
            const chave = pidJog || pjVinc || nomeJog;
            const atual = campanha.sinalizadoresMesa[chave];
            if (atual && atual.tipo === tipo) {
                delete campanha.sinalizadoresMesa[chave];
            } else {
                const pjObj = (campanha.personagens || []).find(p => p && p.id === pjVinc);
                campanha.sinalizadoresMesa[chave] = {
                    playerId: pidJog,
                    pjId: pjVinc,
                    nome: nomeJog,
                    pjNome: pjObj?.identificacao?.nome || nomeJog,
                    tipo,
                    ts: agora
                };
            }
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ROLL_REQUEST_SUBMIT") {
            const reqId = String(dados.requestId || "");
            const lista = Array.isArray(campanha.solicitacoesTeste) ? campanha.solicitacoesTeste : [];
            const req = lista.find(r => r && r.id === reqId);
            if (!req) return { ok: false, sincronizar: false, notice: "" };
            const alvoPj = pjVinc || String(dados.pjId || "");
            if (!req.respostas || typeof req.respostas !== "object") req.respostas = {};
            req.respostas[alvoPj] = {
                pjId: alvoPj,
                jogadorNome: nomeJog,
                modo: dados.modo === "fisico" ? "fisico" : "digital",
                sucessos: Math.max(0, parseInt(dados.sucessos, 10) || 0),
                errantes: Math.max(0, parseInt(dados.errantes, 10) || 0),
                forcada: Boolean(dados.forcada),
                ajudantes: Array.isArray(dados.ajudantes) ? dados.ajudantes : [],
                ts: agora
            };
            pushLog(
                "rolagem",
                `[Teste Solicitado] ${nomeJog} — ${req.titulo || "Teste"} (${dados.modo === "fisico" ? "Físico" : "Digital"}): ${req.respostas[alvoPj].sucessos} sucesso(s)` +
                (req.respostas[alvoPj].errantes > 0 ? ` • ${req.respostas[alvoPj].errantes} Errante(s)!` : ""),
                true
            );
            return { ok: true, sincronizar: true, notice: "Resultado do teste enviado ao Mestre!" };
        }

        if (acao === "ROLL_ASSIST_OPEN") {
            if (!Array.isArray(campanha.rolagensAtivas)) campanha.rolagensAtivas = [];
            const rid = String(dados.id || `rol-${agora.toString(36)}`);
            const pjId = pjVinc || String(dados.pjId || "");
            campanha.rolagensAtivas = campanha.rolagensAtivas.filter(r => r && r.id !== rid && r.pjId !== pjId);
            campanha.rolagensAtivas.push({
                id: rid,
                pjId,
                playerId: pidJog,
                pjNome: String(dados.pjNome || nomeJog),
                titulo: String(dados.titulo || "Teste"),
                ajudantes: [],
                criadoEm: agora
            });
            if (campanha.rolagensAtivas.length > 10) campanha.rolagensAtivas.splice(0, campanha.rolagensAtivas.length - 10);
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ROLL_ASSIST_ADD") {
            if (!Array.isArray(campanha.rolagensAtivas)) return { ok: false, sincronizar: false, notice: "" };
            const rid = String(dados.rolagemId || "");
            const rol = campanha.rolagensAtivas.find(r => r && r.id === rid);
            if (!rol) return { ok: false, sincronizar: false, notice: "" };
            if (!Array.isArray(rol.ajudantes)) rol.ajudantes = [];
            const pjAjudante = pjVinc ? (campanha.personagens || []).find(p => p && p.id === pjVinc) : null;
            const nomeAjudante = pjAjudante?.identificacao?.nome || nomeJog;
            const jaAjudou = rol.ajudantes.some(a => (pidJog && a.playerId === pidJog) || (pjVinc && a.pjId === pjVinc));
            const ehMesmoPj = pjVinc && rol.pjId === pjVinc;
            if (!jaAjudou && !ehMesmoPj) {
                rol.ajudantes.push({ playerId: pidJog, pjId: pjVinc, nome: nomeAjudante });
                pushLog("ajuda", `${nomeAjudante} prestou Ação de Ajuda (+1 dado) para ${rol.pjNome} em "${rol.titulo}".`, true);
                return { ok: true, sincronizar: true, notice: `Você está ajudando ${rol.pjNome} (+1 dado)!` };
            }
            return { ok: true, sincronizar: false, notice: "" };
        }

        if (acao === "ROLL_ASSIST_CLOSE") {
            if (!Array.isArray(campanha.rolagensAtivas)) return { ok: false, sincronizar: false, notice: "" };
            const rid = String(dados.rolagemId || "");
            campanha.rolagensAtivas = campanha.rolagensAtivas.filter(r => r && r.id !== rid);
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "ANCHOR_SCENE_USE") {
            const pjId = pjVinc || String(dados.pjId || "");
            const pjAlvo = (campanha.personagens || []).find(p => p && p.id === pjId);
            if (!pjAlvo || pjAlvo.visibilidade === "mestre") {
                return { ok: false, sincronizar: false, notice: "Personagem indisponível." };
            }
            if (pjAlvo.ancoraUsadaSessao) {
                return { ok: false, sincronizar: false, notice: "Cena de Âncora já foi usada nesta sessão." };
            }
            pjAlvo.ancoraUsadaSessao = true;
            if (!pjAlvo.recursos) pjAlvo.recursos = { estresse: 0, experiencia: 0 };
            pjAlvo.recursos.estresse = Math.max(0, (parseInt(pjAlvo.recursos.estresse, 10) || 0) - 1);
            pjAlvo.atualizadoEm = new Date().toISOString();
            const nomePj = pjAlvo.identificacao?.nome || nomeJog;
            const nomeAncora = pjAlvo.relacionamentos?.pjAncora || pjAlvo.relacionamentos?.pnjAncora || "Âncora";
            pushLog("ancora", `${nomePj} usou Cena de Âncora (${nomeAncora}) e aliviou 1 Estresse.`, true);
            return { ok: true, sincronizar: true, notice: "Cena de Âncora usada! Estresse aliviado em 1." };
        }

        if (acao === "MURAL_UPDATE") {
            const campo = dados.campo;
            if (!["planosExpedicao", "prioridadesColeta", "notasFaccoes"].includes(campo)) {
                return { ok: false, sincronizar: false, notice: "" };
            }
            if (!campanha.muralGrupo || typeof campanha.muralGrupo !== "object") {
                campanha.muralGrupo = { planosExpedicao: "", prioridadesColeta: "", notasFaccoes: "", atualizadoPor: "", atualizadoEm: 0 };
            }
            campanha.muralGrupo[campo] = String(dados.valor || "").slice(0, 6000);
            campanha.muralGrupo.atualizadoPor = nomeJog;
            campanha.muralGrupo.atualizadoEm = agora;
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "PNJ_NOTE_SAVE") {
            const pnjId = String(dados.pnjId || "").trim();
            if (!pnjId) return { ok: false, sincronizar: false, notice: "" };
            if (!campanha.anotacoesPnjs || typeof campanha.anotacoesPnjs !== "object") {
                campanha.anotacoesPnjs = {};
            }
            if (!campanha.anotacoesPnjs[pnjId] || typeof campanha.anotacoesPnjs[pnjId] !== "object") {
                campanha.anotacoesPnjs[pnjId] = {};
            }
            const chaveAutor = pidJog || pjVinc || nomeJog;
            campanha.anotacoesPnjs[pnjId][chaveAutor] = {
                playerId: pidJog,
                pjId: pjVinc,
                nome: nomeJog,
                texto: String(dados.texto || "").slice(0, 2000),
                atualizadoEm: agora
            };
            return { ok: true, sincronizar: true, notice: "" };
        }

        if (acao === "MAP_SHARE_REQUEST") {
            const nv = campanha.viagens?.nevoaGuerra;
            if (!nv || !nv.ativa) {
                return { ok: false, sincronizar: false, notice: "A Névoa de Guerra não está ativa." };
            }
            const dePjId = pjVinc || String(dados.dePjId || "");
            const paraPjId = String(dados.paraPjId || "");
            const mapa = dados.mapa === "georgia" ? "georgia" : (dados.mapa === "todos" ? "todos" : "virginia");
            const pjs = Array.isArray(campanha.personagens) ? campanha.personagens : [];
            const dePj = pjs.find(p => p && p.id === dePjId);
            const paraPj = pjs.find(p => p && p.id === paraPjId);
            if (!dePj || !paraPj || dePj.id === paraPj.id) {
                return { ok: false, sincronizar: false, notice: "Selecione outro personagem válido para mostrar o mapa." };
            }
            const temMapa = mapa === "todos"
                ? (pjPossuiItemMapa(dePj, "virginia") || pjPossuiItemMapa(dePj, "georgia"))
                : pjPossuiItemMapa(dePj, mapa);
            if (!temMapa) {
                return { ok: false, sincronizar: false, notice: "Seu personagem precisa carregar um Mapa no inventário para compartilhar." };
            }
            if (nv.modoCompartilhamento === "mestre") {
                return { ok: false, sincronizar: false, notice: "O Mestre está controlando a visão do mapa manualmente nesta cena." };
            }
            const deNome = dePj.identificacao?.nome || nomeJog;
            const paraNome = paraPj.identificacao?.nome || "Aliado";
            if (!Array.isArray(nv.compartilhamentosAtivos)) nv.compartilhamentosAtivos = [];
            if (!Array.isArray(nv.pedidosCompartilhamento)) nv.pedidosCompartilhamento = [];

            if (nv.modoCompartilhamento === "proximidade") {
                if (!pjsEstaoProximos(campanha, dePj.id, paraPj.id)) {
                    return { ok: false, sincronizar: false, notice: "Vocês precisam estar no mesmo setor (ou ambos no Refúgio) para olhar o mapa juntos." };
                }
                const ja = nv.compartilhamentosAtivos.some(c => c && c.dePjId === dePj.id && c.paraPjId === paraPj.id && (c.mapa === mapa || c.mapa === "todos"));
                if (!ja) {
                    nv.compartilhamentosAtivos.push({
                        id: "mcomp-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                        dePjId: dePj.id,
                        deNome,
                        paraPjId: paraPj.id,
                        paraNome,
                        mapa,
                        origem: "jogador",
                        criadoEm: agora
                    });
                    pushLog("viagem", `${deNome} mostrou o mapa para ${paraNome}.`, true);
                }
                return { ok: true, sincronizar: true, notice: `Mapa compartilhado com ${paraNome}!` };
            }

            // Modo "aprovacao" (padrão)
            const dup = nv.pedidosCompartilhamento.some(p => p && p.dePjId === dePj.id && p.paraPjId === paraPj.id && p.mapa === mapa);
            if (dup) {
                return { ok: true, sincronizar: false, notice: `Pedido para mostrar o mapa a ${paraNome} já aguarda o Mestre.` };
            }
            nv.pedidosCompartilhamento.push({
                id: "mped-" + agora.toString(36) + "-" + Math.random().toString(36).slice(2, 5),
                dePjId: dePj.id,
                deNome,
                paraPjId: paraPj.id,
                paraNome,
                mapa,
                ts: agora
            });
            return { ok: true, sincronizar: true, notice: `Pedido enviado ao Mestre para mostrar o mapa a ${paraNome}.` };
        }

        if (acao === "MAP_SHARE_REVOKE") {
            const nv = campanha.viagens?.nevoaGuerra;
            if (!nv) return { ok: false, sincronizar: false, notice: "" };
            const cid = String(dados.id || "");
            if (cid) {
                nv.compartilhamentosAtivos = (nv.compartilhamentosAtivos || []).filter(c => c && c.id !== cid);
                nv.pedidosCompartilhamento = (nv.pedidosCompartilhamento || []).filter(p => p && p.id !== cid);
            } else if (pjVinc) {
                nv.compartilhamentosAtivos = (nv.compartilhamentosAtivos || []).filter(c => c && c.dePjId !== pjVinc && c.paraPjId !== pjVinc);
                nv.pedidosCompartilhamento = (nv.pedidosCompartilhamento || []).filter(p => p && p.dePjId !== pjVinc);
            }
            return { ok: true, sincronizar: true, notice: "Compartilhamento de mapa encerrado." };
        }

        return { ok: false, sincronizar: false, notice: "" };
    }

    const api = {
        CAMPOS_SECRETOS_PNJ,
        CAMPOS_SECRETOS_REGISTRO,
        CAMPOS_CONTROLE_MESTRE_PJ,
        personagemElegivelParaJogador,
        normalizarVisibilidade,
        clonarProfundo,
        pjPossuiItemMapa,
        pjsEstaoProximos,
        obterSetoresReveladosMapa,
        avaliarAcessoMapaJogador,
        limparCompartilhamentosDistantes,
        sanitizarEstadoParaJogador,
        sanitizarPatchParaJogador,
        avaliarGovernancaPatchPj,
        validarEscritaJogador,
        mesclarPatchSeguroDoJogador,
        inserirItemNoInventarioPjObj,
        processarEventoClienteNoHost,
        inicializarSessaoCliente,
        obterSessao,
        aoMudarSessao,
        definirPapel,
        definirBloqueioRede,
        definirNomeJogador,
        definirPjVinculado,
        ehMestre,
        ehJogador,
        podeEditarLocal
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
    if (ehNavegador) {
        globalScope.TWDCampanha = globalScope.TWDCampanha || {};
        globalScope.TWDCampanha.permissions = api;
    }

})(typeof window !== "undefined" ? window : globalThis);
