/* =====================================
   MOTOR DE REGRAS — TWD UNIVERSE RPG
   Cálculos puros de Paradas D6, Criação, Sobrecarga, Rolador YZE e d66
===================================== */

window.TWD = window.TWD || {};
window.TWDCampanha = window.TWDCampanha || {};

(function (TWD, ns) {
    "use strict";

    const MAPA_PERICIAS = {
        "forca": { nome: "Força", atributoId: "vigor", atributoNome: "Vigor" },
        "combate-proximo": { nome: "Combate Próximo", atributoId: "vigor", atributoNome: "Vigor" },
        "tolerancia": { nome: "Tolerância", atributoId: "vigor", atributoNome: "Vigor" },

        "mobilidade": { nome: "Mobilidade", atributoId: "agilidade", atributoNome: "Agilidade" },
        "combate-distancia": { nome: "Combate à Distância", atributoId: "agilidade", atributoNome: "Agilidade" },
        "furtividade": { nome: "Furtividade", atributoId: "agilidade", atributoNome: "Agilidade" },

        "reconhecimento": { nome: "Reconhecimento", atributoId: "perspicacia", atributoNome: "Perspicácia" },
        "sobrevivencia": { nome: "Sobrevivência", atributoId: "perspicacia", atributoNome: "Perspicácia" },
        "tecnologia": { nome: "Tecnologia", atributoId: "perspicacia", atributoNome: "Perspicácia" },

        "lideranca": { nome: "Liderança", atributoId: "empatia", atributoNome: "Empatia" },
        "manipulacao": { nome: "Manipulação", atributoId: "empatia", atributoNome: "Empatia" },
        "medicina": { nome: "Medicina", atributoId: "empatia", atributoNome: "Empatia" }
    };

    const NOMES_ATRIBUTOS = {
        vigor: "Vigor",
        agilidade: "Agilidade",
        perspicacia: "Perspicácia",
        empatia: "Empatia"
    };

    const PONTOS_ATRIBUTOS_INICIAIS = 13;
    const PONTOS_PERICIAS_INICIAIS = 12;

    function parseNumeroFlexivel(valor) {
        if (valor === null || valor === undefined || valor === "") return 0;
        const limpo = String(valor).replace(",", ".").replace(/[^0-9.-]/g, "");
        const num = parseFloat(limpo);
        return Number.isFinite(num) ? num : 0;
    }

    function arredondarEspacos(valor) {
        return Math.round(valor * 100) / 100;
    }

    function calcularPenalidadeArmadura(armaduras) {
        if (!Array.isArray(armaduras)) return 0;
        return armaduras.reduce((total, item) => {
            if (!item || !String(item.nome || "").trim()) return total;
            const pen = parseInt(String(item.penalidade || "0").replace(/[^0-9-]/g, ""), 10);
            return total + (Number.isFinite(pen) ? Math.abs(pen) : 0);
        }, 0);
    }

    function identificarPericiaDoEquipamento(item) {
        if (!item || !String(item.nome || "").trim()) return null;

        const textoBonus = String(item.bonus || "");
        const matchParenteses = textoBonus.match(/\(([^)]+)\)/);
        if (matchParenteses && typeof TWD.normalizarTextoItem === "function") {
            const termo = TWD.normalizarTextoItem(matchParenteses[1]);
            for (const [periciaId, info] of Object.entries(MAPA_PERICIAS)) {
                if (TWD.normalizarTextoItem(info.nome) === termo) return periciaId;
            }
        }

        if (typeof TWD.resolverItemCatalogo === "function") {
            const resolvido = TWD.resolverItemCatalogo(item.nome);
            if (resolvido && resolvido.destino === "equipamento" && resolvido.dados.periciaId) {
                return resolvido.dados.periciaId;
            }
        }
        return null;
    }

    function calcularBonusEquipamentoPorPericia(equipamentos) {
        const resultado = {};
        if (!Array.isArray(equipamentos)) return resultado;

        equipamentos.forEach(item => {
            if (!item || !String(item.nome || "").trim()) return;
            const periciaId = identificarPericiaDoEquipamento(item);
            if (!periciaId) return;
            const bonusNum = Math.floor(parseNumeroFlexivel(item.bonus));
            if (bonusNum <= 0) return;
            if (!resultado[periciaId] || bonusNum > resultado[periciaId].bonus) {
                resultado[periciaId] = { bonus: bonusNum, itemNome: String(item.nome).trim() };
            }
        });
        return resultado;
    }

    function parsePenalidadeLesao(penalidadeStr, codigo = "") {
        const str = String(penalidadeStr || "");
        const cod = String(codigo || "");
        const morteImediata = ["63", "64", "65", "66"].includes(cod) || /morre/i.test(str);
        const naoPodeAgir = cod === "56" || /n[aã]o\s+pode\s+agir/i.test(str);
        const m = str.match(/-\s*(\d+)/);
        const penalidadeNum = m ? -parseInt(m[1], 10) : 0;
        return { penalidadeNum, naoPodeAgir, morteImediata };
    }

    function estimarMinutosRecuperacao(recStr) {
        const s = String(recStr || "");
        if (/hora/i.test(s)) return 360;       // 6 horas
        if (/dia/i.test(s)) return 4320;       // 3 dias
        if (/semana/i.test(s)) return 20160;   // 14 dias
        if (/m[eê]s/i.test(s)) return 86400;   // 60 dias
        return 0;
    }

    function estimarMinutosLimiteFatal(limiteStr) {
        const s = String(limiteStr || "");
        if (/minuto/i.test(s)) return 10;      // 10 minutos
        if (/hora/i.test(s)) return 240;       // 4 horas
        if (/dia/i.test(s)) return 2880;       // 2 dias
        return 0;
    }

    function formatarTempoLimiteFatal(minutos) {
        const m = Math.max(0, Math.round(Number(minutos) || 0));
        if (m <= 0) return "PRAZO ESGOTADO";
        if (m < 60) return `${m}min`;
        if (m < 1440) {
            const h = Math.floor(m / 60);
            const remM = m % 60;
            return remM > 0 ? `${h}h ${remM}min` : `${h}h`;
        }
        const dias = Math.floor(m / 1440);
        const remH = Math.floor((m % 1440) / 60);
        return remH > 0 ? `${dias}d ${remH}h` : `${dias}d`;
    }

    function ehLimiteFatalUrgente(les) {
        if (!les || !les.letal || les.estabilizada || les.morteImediata) return false;
        const limMin = Number.isFinite(Number(les.minutosLimiteRestantes))
            ? Number(les.minutosLimiteRestantes)
            : estimarMinutosLimiteFatal(les.limite);
        if (limMin <= 0) return true;
        const limiar = /minuto/i.test(String(les.limite || "")) ? 5 : 60;
        return limMin <= limiar;
    }

    function encontrarMunicaoCompativelNoInventario(calibreStr, equipamentos) {
        const bruto = String(calibreStr || "").trim();
        if (!bruto || !Array.isArray(equipamentos)) return [];
        const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const calNorm = norm(bruto);
        const partes = calNorm.split(/[/,]+/).map(p => p.trim()).filter(Boolean);
        const tokens = [];
        partes.forEach(p => {
            if (p.includes("9mm")) tokens.push("9mm");
            else if (p.includes("45")) tokens.push(".45", "45 acp");
            else if (p.includes("223")) tokens.push(".223", "223");
            else if (p.includes("22")) tokens.push(".22", "22 lr");
            else if (p.includes("38")) tokens.push(".38", "38 especial");
            else if (p.includes("357")) tokens.push(".357", "357");
            else if (p.includes("308")) tokens.push(".308", "308");
            else if (p.includes("5.56")) tokens.push("5.56");
            else if (p.includes("7.62")) tokens.push("7.62");
            else if (p.includes("calibre 12") || p === "12") tokens.push("calibre 12");
            else if (p.includes("calibre 20") || p === "20") tokens.push("calibre 20");
            else if (p.includes("flecha")) tokens.push("flecha");
            else if (p.includes("virote")) tokens.push("virote");
            else if (p.includes("combustiv")) tokens.push("combustiv", "gasolina", "diesel", "etanol");
            else if (p.includes("granada")) tokens.push("granada");
            else if (p.includes("foguete")) tokens.push("foguete");
            else if (p.length >= 2) tokens.push(p);
        });
        if (tokens.length === 0) return [];
        const achados = [];
        equipamentos.forEach((item, index) => {
            const nome = String(item?.nome || "").trim();
            if (!nome) return;
            const n = norm(nome);
            if (tokens.some(t => n.includes(t))) {
                achados.push({
                    index,
                    item,
                    nome,
                    quantidade: Math.max(1, parseInt(item.quantidade, 10) || 1)
                });
            }
        });
        return achados;
    }

    function classificarAlimentoBebida(itemObj, detalhes) {
        const txt = String(`${itemObj?.nome || ""} ${detalhes?.descricao || ""}`)
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
        if (/\bagua\b|refrigerante|coca|pepsi|redbull|\bcha\b|isotonic|suco|\bcafe\b|leite|cerveja|vinho|bebida/.test(txt)) {
            return "agua";
        }
        return "racoes";
    }

    function formatarTempoRestanteLesao(minutos) {
        const m = Math.max(0, Math.round(Number(minutos) || 0));
        if (m <= 0) return "Pronta p/ cura";
        if (m < 60) return `${m}min`;
        const h = Math.ceil(m / 60);
        if (h < 24) return `${h}h`;
        const dias = Math.floor(h / 24);
        const remH = h % 24;
        return remH > 0 ? `${dias}d ${remH}h` : `${dias}d`;
    }

    function criarRegistroLesaoCritica(lesaoTabela, { dia = 1, horaMinutos = 480 } = {}) {
        const cod = String(lesaoTabela?.codigo || "");
        const penStr = String(lesaoTabela?.penalidade || "—");
        const parsed = parsePenalidadeLesao(penStr, cod);
        const rec = String(lesaoTabela?.recuperacao || "—");
        const letal = Boolean(lesaoTabela?.letal);
        const limStr = String(lesaoTabela?.limite || "—");
        return {
            id: (ns.db?.gerarId ? ns.db.gerarId("les") : `les-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`),
            codigo: cod,
            nome: String(lesaoTabela?.nome || "Lesão Crítica"),
            penalidade: penStr,
            penalidadeNum: parsed.penalidadeNum,
            naoPodeAgir: parsed.naoPodeAgir,
            morteImediata: parsed.morteImediata,
            letal,
            estabilizada: false,
            equipamento: String(lesaoTabela?.equipamento || "—"),
            limite: limStr,
            minutosLimiteRestantes: (letal && !parsed.morteImediata) ? estimarMinutosLimiteFatal(limStr) : 0,
            alertaFatalEmitido: false,
            recuperacao: rec,
            minutosRestantes: estimarMinutosRecuperacao(rec),
            aplicadaDia: Math.max(1, parseInt(dia, 10) || 1),
            aplicadaHoraMin: Number.isFinite(Number(horaMinutos)) ? Math.max(0, Math.min(1439, Math.floor(Number(horaMinutos)))) : 480
        };
    }

    function calcularImpactoLesoes(vidaObj) {
        const lista = Array.isArray(vidaObj?.lesoesAtivas) ? vidaObj.lesoesAtivas : [];
        let penalidadeTotal = 0;
        let naoPodeAgir = false;
        let morto = Boolean(vidaObj?.morto);
        let temLetalInstavel = false;
        let temLimiteFatalUrgente = false;
        let prazoFatalEsgotado = false;
        let menorLimiteFatalMin = null;

        lista.forEach(l => {
            if (!l) return;
            const num = Number.isFinite(Number(l.penalidadeNum)) ? Number(l.penalidadeNum) : parsePenalidadeLesao(l.penalidade, l.codigo).penalidadeNum;
            if (num < 0) penalidadeTotal += num;
            if (l.naoPodeAgir) naoPodeAgir = true;
            if (l.morteImediata) morto = true;
            if (l.letal && !l.estabilizada && !l.morteImediata) {
                temLetalInstavel = true;
                const limMin = Number.isFinite(Number(l.minutosLimiteRestantes))
                    ? Math.max(0, Number(l.minutosLimiteRestantes))
                    : estimarMinutosLimiteFatal(l.limite);
                if (limMin <= 0 && /minuto|hora|dia/i.test(String(l.limite || ""))) {
                    prazoFatalEsgotado = true;
                    morto = true;
                }
                if (menorLimiteFatalMin === null || limMin < menorLimiteFatalMin) {
                    menorLimiteFatalMin = limMin;
                }
                if (ehLimiteFatalUrgente(l)) temLimiteFatalUrgente = true;
            }
        });

        const penalidadeAbs = Math.abs(penalidadeTotal);
        const partes = [];
        if (morto) partes.push("MORTO");
        else if (naoPodeAgir) partes.push("COMA — Não pode agir");
        if (penalidadeAbs > 0) partes.push(`${penalidadeTotal} dados em rolagens`);
        if (temLetalInstavel) {
            if (menorLimiteFatalMin !== null && menorLimiteFatalMin > 0) {
                partes.push(`Prazo fatal: ${formatarTempoLimiteFatal(menorLimiteFatalMin)}${temLimiteFatalUrgente ? "!" : ""}`);
            } else if (!prazoFatalEsgotado) {
                partes.push("Lesão LETAL não estabilizada");
            }
        }

        return {
            penalidadeTotal,
            penalidadeAbs,
            naoPodeAgir,
            morto,
            temLetalInstavel,
            temLimiteFatalUrgente,
            prazoFatalEsgotado,
            menorLimiteFatalMin,
            ativasCount: lista.length,
            resumo: partes.join(" • ")
        };
    }

    function calcularParadasDeDados({ atributos = {}, pericias = {}, armaduras = [], equipamentos = [], vida = null }) {
        const penalidadeArmadura = calcularPenalidadeArmadura(armaduras);
        const impactoLesoes = calcularImpactoLesoes(vida);
        const penalidadeLesoesAplicada = impactoLesoes.penalidadeAbs;
        const bonusPorPericia = calcularBonusEquipamentoPorPericia(equipamentos);
        const paradas = {};

        for (const [periciaId, info] of Object.entries(MAPA_PERICIAS)) {
            const atributoValor = Math.max(0, parseInt(atributos[info.atributoId], 10) || 0);
            const periciaValor = Math.max(0, parseInt(pericias[periciaId], 10) || 0);
            const penalidadeArmaduraAplicada = periciaId === "mobilidade" ? penalidadeArmadura : 0;
            const paradaTotal = Math.max(0, atributoValor + periciaValor - penalidadeArmaduraAplicada - penalidadeLesoesAplicada);
            const infoBonus = bonusPorPericia[periciaId] || null;

            const partes = [`${info.atributoNome} ${atributoValor} + ${info.nome} ${periciaValor}`];
            if (penalidadeArmaduraAplicada > 0) partes.push(`- ${penalidadeArmaduraAplicada} armadura`);
            if (penalidadeLesoesAplicada > 0) partes.push(`- ${penalidadeLesoesAplicada} lesões`);
            if (infoBonus) partes.push(`(+${infoBonus.bonus} com ${infoBonus.itemNome})`);

            paradas[periciaId] = {
                periciaId,
                nome: info.nome,
                atributoId: info.atributoId,
                atributoValor,
                periciaValor,
                penalidadeArmaduraAplicada,
                penalidadeLesoesAplicada,
                paradaTotal,
                maiorBonusEquipamento: infoBonus ? infoBonus.bonus : 0,
                itemBonusNome: infoBonus ? infoBonus.itemNome : null,
                formulaTexto: partes.join(" ")
            };
        }
        return { penalidadeArmadura, penalidadeLesoes: penalidadeLesoesAplicada, impactoLesoes, paradas };
    }

    function validarPontosCriacao({ atributos = {}, pericias = {}, arquetipoChave = "" }) {
        const config = (TWD.arquetipos && TWD.arquetipos[arquetipoChave]) || null;
        const attrPrincipal = config ? config.atributoId : null;
        const perPrincipal = config ? config.periciaId : null;

        let somaAtributos = 0;
        const avisosAtributos = [];
        for (const [attrId, nome] of Object.entries(NOMES_ATRIBUTOS)) {
            const val = parseInt(atributos[attrId], 10) || 0;
            somaAtributos += val;
            const max = attrId === attrPrincipal ? 5 : 4;
            if (val > 0 && val < 2) avisosAtributos.push(`${nome} < 2`);
            else if (val > max) avisosAtributos.push(`${nome} > ${max}`);
        }

        let somaPericias = 0;
        const avisosPericias = [];
        for (const [perId, info] of Object.entries(MAPA_PERICIAS)) {
            const val = parseInt(pericias[perId], 10) || 0;
            somaPericias += val;
            const max = perId === perPrincipal ? 3 : 2;
            if (val > max) avisosPericias.push(`${info.nome} > ${max}`);
        }

        return {
            somaAtributos,
            metaAtributos: PONTOS_ATRIBUTOS_INICIAIS,
            somaPericias,
            metaPericias: PONTOS_PERICIAS_INICIAIS,
            avisosAtributos,
            avisosPericias,
            statusAtributos: somaAtributos === 13 ? "completo" : (somaAtributos > 13 ? "evolucao" : "em-criacao"),
            statusPericias: somaPericias === 12 ? "completo" : (somaPericias > 12 ? "evolucao" : "em-criacao")
        };
    }

    function calcularSobrecarga({ vigor = 0, talentosSelecionados = [], equipamentos = [], armas = [], armaduras = [] }) {
        const temCarregador = Array.isArray(talentosSelecionados) && talentosSelecionados.includes("Carregador");
        const capacidade = Math.max(0, (parseInt(vigor, 10) || 0)) + 2 + (temCarregador ? 1 : 0);

        const somar = (lista, usarQuantidade = false) => (Array.isArray(lista) ? lista : []).reduce((acc, it) => {
            if (!it || !String(it.nome || "").trim()) return acc;
            const qtd = usarQuantidade ? Math.max(1, parseInt(it.quantidade, 10) || 1) : 1;
            return acc + Math.max(0, parseNumeroFlexivel(it.espacos)) * qtd;
        }, 0);

        const ocupado = arredondarEspacos(somar(equipamentos, true) + somar(armas, false) + somar(armaduras, false));
        return { ocupado, capacidade, temCarregador, sobrecarregado: ocupado > capacidade };
    }

    function rolarD6() {
        return Math.floor(Math.random() * 6) + 1;
    }

    function resumirRolagem(baseResultados, estresseResultados, jaForcou) {
        const sucessosBase = baseResultados.filter(v => v === 6).length;
        const sucessosEstresse = estresseResultados.filter(v => v === 6).length;
        const errantes = estresseResultados.filter(v => v === 1).length;
        const rolouErrante = errantes > 0;
        return {
            baseResultados,
            estresseResultados,
            sucessos: sucessosBase + sucessosEstresse,
            sucessosBase,
            sucessosEstresse,
            errantes,
            rolouErrante,
            jaForcou: Boolean(jaForcou),
            podeForcar: !jaForcou && !rolouErrante && (baseResultados.length + estresseResultados.length > 0)
        };
    }

    function rolarDadosYZE({ dadosBase = 0, dadosEstresse = 0 }) {
        const base = Array.from({ length: Math.max(0, parseInt(dadosBase, 10) || 0) }, rolarD6);
        const estresse = Array.from({ length: Math.max(0, parseInt(dadosEstresse, 10) || 0) }, rolarD6);
        return resumirRolagem(base, estresse, false);
    }

    function forcarRolagemYZE(anterior) {
        if (!anterior || !anterior.podeForcar) return anterior;
        const base = anterior.baseResultados.map(v => (v === 6 ? 6 : rolarD6()));
        const estresse = anterior.estresseResultados.map(v => (v === 6 ? 6 : rolarD6()));
        estresse.push(rolarD6());
        return resumirRolagem(base, estresse, true);
    }

    function rolarLesaoCriticaD66(temNoveVidas = false) {
        const d1 = rolarD6();
        const d2 = rolarD6();
        const tabela = TWD.lesoesCriticas || {};
        const c1 = `${d1}${d2}`;
        const c2 = `${d2}${d1}`;
        return {
            dado1: d1,
            dado2: d2,
            principal: tabela[c1] || { codigo: c1, nome: "Lesão desconhecida", letal: false, equipamento: "—", limite: "—", penalidade: "—", recuperacao: "—" },
            alternativa: temNoveVidas && d1 !== d2 ? (tabela[c2] || null) : null
        };
    }

    function criarResultadoFisicoYZE({ dadosBase = 0, dadosEstresse = 0, sucessosManuais = 0, rolouErranteManual = false }) {
        const suc = Math.max(0, parseInt(sucessosManuais, 10) || 0);
        const err = rolouErranteManual ? 1 : 0;
        return {
            modoFisico: true,
            dadosBase: Math.max(0, parseInt(dadosBase, 10) || 0),
            dadosEstresse: Math.max(0, parseInt(dadosEstresse, 10) || 0),
            baseResultados: [],
            estresseResultados: [],
            sucessos: suc,
            sucessosBase: suc,
            sucessosEstresse: 0,
            errantes: err,
            rolouErrante: Boolean(rolouErranteManual),
            jaForcou: false,
            podeForcar: !rolouErranteManual
        };
    }

    function forcarRolagemFisicaYZE(anterior, { novosSucessos = 0, novoErrante = false }) {
        if (!anterior || !anterior.podeForcar) return anterior;
        const total = (anterior.sucessos || 0) + Math.max(0, parseInt(novosSucessos, 10) || 0);
        const err = novoErrante ? 1 : 0;
        return {
            ...anterior,
            modoFisico: true,
            dadosEstresse: (anterior.dadosEstresse || 0) + 1,
            sucessos: total,
            errantes: err,
            rolouErrante: Boolean(novoErrante),
            jaForcou: true,
            podeForcar: false
        };
    }

    function obterLocalizacaoSobrevivente(campanha, sobreviventeId) {
        if (!campanha || !sobreviventeId) {
            return { tipo: "refugio", rotulo: "No Refúgio", vista: "refugio", setor: "" };
        }
        const mId = campanha.viagens?.mapaAtivo || "virginia";
        const setorAtual = campanha.viagens?.posicaoPorMapa?.[mId] || campanha.viagens?.posicaoAtual || "F6";
        const pj = (campanha.personagens || []).find(p => p.id === sobreviventeId);
        const pnjRef = !pj ? (campanha.refugio?.pnjs || []).find(p => p.id === sobreviventeId) : null;
        const emExp = Boolean(
            (campanha.viagens?.expedicaoAtual || []).includes(sobreviventeId) ||
            pj?.statusExpedicao
        );
        if (emExp) {
            return {
                tipo: "expedicao",
                rotulo: `Em Expedição: Setor ${setorAtual}`,
                vista: "viagem",
                setor: setorAtual,
                mapa: mId
            };
        }
        const vinculo = pj
            ? (pj.vinculoRefugio || (pj.tipoPersonagem === "pnj" ? "nenhum" : "principal"))
            : (pnjRef?.vinculoRefugio || "principal");

        if (vinculo === "principal") {
            const proj = (campanha.refugio?.projetosAtuais || []).find(
                pr => Array.isArray(pr.trabalhadoresIds) && pr.trabalhadoresIds.includes(sobreviventeId)
            );
            if (proj) {
                const nomeProj = (proj.nome || "Projeto").trim();
                return {
                    tipo: "projeto",
                    rotulo: `Em Projeto: ${nomeProj}`,
                    vista: "refugio",
                    setor: ""
                };
            }
            return {
                tipo: "refugio",
                rotulo: "No Refúgio",
                vista: "refugio",
                setor: campanha.refugio?.coordenadaMapa?.setor || "F6",
                mapa: campanha.refugio?.coordenadaMapa?.mapa || "virginia"
            };
        }

        if (String(vinculo).startsWith("ext:")) {
            const ehMestre = ns.permissions?.ehMestre ? ns.permissions.ehMestre() : false;
            if (ehMestre) {
                const extId = String(vinculo).slice(4);
                const ext = (campanha.refugiosExternos || []).find(r => r && r.id === extId);
                if (ext) {
                    const mapaAlin = {
                        aliado: { rot: "Aliado", tipo: "faccao-aliado" },
                        inimigo: { rot: "Inimigo", tipo: "faccao-inimigo" },
                        neutro: { rot: "Neutro", tipo: "faccao-neutro" }
                    };
                    const meta = mapaAlin[ext.alinhamento] || mapaAlin.neutro;
                    const setorExt = ext.coordenadaMapa?.setor || "—";
                    return {
                        tipo: meta.tipo,
                        rotulo: `${meta.rot}: ${ext.nome || "Refúgio"} (${setorExt})`,
                        vista: "refugio-externo",
                        setor: ext.coordenadaMapa?.setor || "",
                        mapa: ext.coordenadaMapa?.mapa || "virginia",
                        refugioExternoId: ext.id
                    };
                }
            }
            return {
                tipo: "independente",
                rotulo: "Fora do Refúgio",
                vista: "personagens",
                setor: ""
            };
        }

        return {
            tipo: "independente",
            rotulo: "Sem Refúgio / Independente",
            vista: "personagens",
            setor: ""
        };
    }

    const api = {
        MAPA_PERICIAS,
        NOMES_ATRIBUTOS,
        PONTOS_ATRIBUTOS_INICIAIS,
        PONTOS_PERICIAS_INICIAIS,
        parseNumeroFlexivel,
        arredondarEspacos,
        calcularPenalidadeArmadura,
        calcularBonusEquipamentoPorPericia,
        parsePenalidadeLesao,
        estimarMinutosRecuperacao,
        formatarTempoRestanteLesao,
        estimarMinutosLimiteFatal,
        formatarTempoLimiteFatal,
        ehLimiteFatalUrgente,
        encontrarMunicaoCompativelNoInventario,
        classificarAlimentoBebida,
        criarRegistroLesaoCritica,
        calcularImpactoLesoes,
        calcularParadasDeDados,
        validarPontosCriacao,
        calcularSobrecarga,
        rolarDadosYZE,
        forcarRolagemYZE,
        criarResultadoFisicoYZE,
        forcarRolagemFisicaYZE,
        rolarLesaoCriticaD66,
        obterLocalizacaoSobrevivente
    };

    TWD.regras = api;
    ns.regras = api;

})(window.TWD, window.TWDCampanha);
