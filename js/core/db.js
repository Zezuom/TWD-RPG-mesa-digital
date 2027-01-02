/* =====================================
   PERSISTÊNCIA UNIFICADA — INDEXEDDB + JSON
   Schema Global da Campanha TWD Universe RPG
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const DB_NOME = "TWDCampanhaDB";
    const DB_VERSAO = 1;
    const STORE_CAMPANHAS = "campanhas";
    const STORE_META = "meta";
    const CHAVE_ATIVA = "campanhaAtivaId";
    const CHAVE_FALLBACK = "twd-campanha-integrada-fallback-v1";
    const CHAVE_EPOCA_LIMPEZA = "twd-epoca-limpeza";
    const EPOCA_LIMPEZA_ATUAL = "limpo-v1-20261231";

    let dbInstancia = null;

    function gerarId(prefixo = "id") {
        return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    function criarPersonagemVazio(nome = "", opcoes = {}) {
        const tipoPersonagem = opcoes.tipoPersonagem === "pnj" ? "pnj" : "pj";
        const visibilidade = opcoes.visibilidade === "mestre" ? "mestre" : "todos";
        const selecaoBloqueada = opcoes.selecaoBloqueada !== undefined
            ? Boolean(opcoes.selecaoBloqueada)
            : (tipoPersonagem === "pnj");
        const vinculoRefugio = opcoes.vinculoRefugio !== undefined
            ? String(opcoes.vinculoRefugio)
            : (tipoPersonagem === "pnj" ? "nenhum" : "principal");

        return {
            versao: 2,
            id: gerarId("ficha"),
            atualizadoEm: new Date().toISOString(),
            tipoPersonagem, // "pj" | "pnj"
            modoSimplificadoPnj: tipoPersonagem === "pnj",
            visibilidade, // "todos" | "mestre"
            selecaoBloqueada,
            vinculoRefugio, // "principal" | "nenhum" | "ext:<id>"
            segredoPnj: "",
            segredoPnjVisibilidade: "mestre",
            fotoWebP: "",
            statusExpedicao: false,
            ancoraUsadaSessao: false,
            emCena: false,
            postura: "neutro",
            posturaVisibilidade: "mestre",
            statusSituacao: "normal",
            suprimentosPessoais: {
                racoes: 0,
                agua: 0
            },
            identificacao: {
                nome,
                arquetipo: "",
                descricao: ""
            },
            relacionamentos: {
                pjAncora: "",
                pnjAncora: "",
                relacionamentoArquetipo: "",
                anotacoes: ""
            },
            motivacaoPeculiaridades: {
                escolhaMotivacao: "",
                motivacao: "",
                escolhaProblema: "",
                peculiaridades: ""
            },
            atributos: {
                vigor: 0,
                agilidade: 0,
                perspicacia: 0,
                empatia: 0
            },
            pericias: {
                forca: 0,
                "combate-proximo": 0,
                tolerancia: 0,
                mobilidade: 0,
                "combate-distancia": 0,
                furtividade: 0,
                reconhecimento: 0,
                sobrevivencia: 0,
                tecnologia: 0,
                lideranca: 0,
                manipulacao: 0,
                medicina: 0
            },
            talentos: {
                selecionados: [],
                texto: ""
            },
            vida: {
                atual: 3,
                lesoes: "",
                lesoesAtivas: [],
                morto: false
            },
            recursos: {
                estresse: 0,
                experiencia: 0
            },
            equipamentos: [
                { id: "", origem: "", nome: "", bonus: "", espacos: "", quantidade: 1 },
                { id: "", origem: "", nome: "", bonus: "", espacos: "", quantidade: 1 },
                { id: "", origem: "", nome: "", bonus: "", espacos: "", quantidade: 1 }
            ],
            armas: [
                { id: "", nome: "", dano: "", bonus: "", alcance: "", espacos: "", municao: 0 },
                { id: "", nome: "", dano: "", bonus: "", alcance: "", espacos: "", municao: 0 },
                { id: "", nome: "", dano: "", bonus: "", alcance: "", espacos: "", municao: 0 }
            ],
            armaduras: [
                { id: "", nome: "", protecao: "", penalidade: "", espacos: "" },
                { id: "", nome: "", protecao: "", penalidade: "", espacos: "" }
            ],
            veiculos: [],
            inventario: {
                armazenados: [
                    { nome: "", local: "", localidade: "", coordenadaMapa: "" },
                    { nome: "", local: "", localidade: "", coordenadaMapa: "" },
                    { nome: "", local: "", localidade: "", coordenadaMapa: "" }
                ],
                itensMinusculos: ""
            },
            diarioPessoal: "",
            tagsTemporarias: [],
            arquivadoMemorial: false
        };
    }

    function ehItemVeiculoLocal(item) {
        if (!item || typeof item !== "object") return false;
        if (item.tipo === "veiculo" || item.subcategoria === "Veículos" || item.categoria === "veiculo") return true;
        if (item.nome && window.TWD?.obterDetalhesItem) {
            try {
                const det = window.TWD.obterDetalhesItem(item, item.tipo || "equipamento");
                if (det && det.subcategoria === "Veículos") return true;
            } catch (_e) { /* ignore */ }
        }
        return false;
    }

    function normalizarPersonagem(obj) {
        const base = criarPersonagemVazio();
        if (!obj || typeof obj !== "object") return base;

        const armaz = Array.isArray(obj.inventario?.armazenados)
            ? obj.inventario.armazenados.map(item => ({
                nome: item?.nome ?? "",
                local: item?.local ?? "",
                localidade: item?.localidade ?? "",
                coordenadaMapa: item?.coordenadaMapa ?? ""
            }))
            : base.inventario.armazenados;

        while (armaz.length < 3) armaz.push({ nome: "", local: "", localidade: "", coordenadaMapa: "" });

        const veiculos = Array.isArray(obj.veiculos) ? obj.veiculos
            .filter(x => x && typeof x === "object" && String(x.nome || "").trim())
            .map(x => ({
                id: x?.id ? String(x.id) : gerarId("inv"),
                nome: String(x.nome || "").trim(),
                bonus: x?.bonus ?? "",
                espacos: x?.espacos ?? "",
                observacoes: x?.observacoes ?? "",
                ...(x?._ofertaId ? { _ofertaId: String(x._ofertaId) } : {})
            })) : [];

        const eqBrutos = Array.isArray(obj.equipamentos) ? obj.equipamentos.map(x => {
            const nome = x?.nome ?? "";
            return {
                id: x?.id ? String(x.id) : (String(nome).trim() ? gerarId("inv") : ""),
                origem: x?.origem ?? "",
                nome,
                bonus: x?.bonus ?? "",
                espacos: x?.espacos ?? "",
                quantidade: Math.max(1, parseInt(x?.quantidade, 10) || 1),
                ...(x?._ofertaId ? { _ofertaId: String(x._ofertaId) } : {})
            };
        }) : base.equipamentos;
        const eq = [];
        eqBrutos.forEach(item => {
            if (String(item.nome || "").trim() && ehItemVeiculoLocal(item)) {
                veiculos.push({
                    id: item.id || gerarId("inv"),
                    nome: String(item.nome).trim(),
                    bonus: item.bonus || "",
                    espacos: item.espacos || "",
                    observacoes: "",
                    ...(item._ofertaId ? { _ofertaId: item._ofertaId } : {})
                });
            } else {
                eq.push(item);
            }
        });
        while (eq.length < 3) eq.push({ id: "", origem: "", nome: "", bonus: "", espacos: "", quantidade: 1 });

        const ar = Array.isArray(obj.armas) ? obj.armas.map(x => {
            const nome = x?.nome ?? "";
            return {
                id: x?.id ? String(x.id) : (String(nome).trim() ? gerarId("inv") : ""),
                nome,
                dano: x?.dano ?? "",
                bonus: x?.bonus ?? "",
                alcance: x?.alcance ?? "",
                espacos: x?.espacos ?? "",
                municao: Math.max(0, parseInt(x?.municao, 10) || 0),
                ...(x?._ofertaId ? { _ofertaId: String(x._ofertaId) } : {})
            };
        }) : base.armas;
        while (ar.length < 3) ar.push({ id: "", nome: "", dano: "", bonus: "", alcance: "", espacos: "", municao: 0 });

        const amd = Array.isArray(obj.armaduras) ? obj.armaduras.map(x => {
            const nome = x?.nome ?? "";
            return {
                id: x?.id ? String(x.id) : (String(nome).trim() ? gerarId("inv") : ""),
                nome,
                protecao: x?.protecao ?? "",
                penalidade: x?.penalidade ?? "",
                espacos: x?.espacos ?? "",
                ...(x?._ofertaId ? { _ofertaId: String(x._ofertaId) } : {})
            };
        }) : base.armaduras;
        while (amd.length < 2) amd.push({ id: "", nome: "", protecao: "", penalidade: "", espacos: "" });

        const tipoPersonagem = obj.tipoPersonagem === "pnj" ? "pnj" : "pj";
        const selecaoBloqueada = obj.selecaoBloqueada !== undefined
            ? Boolean(obj.selecaoBloqueada)
            : (tipoPersonagem === "pnj");
        const vinculoRefugio = (typeof obj.vinculoRefugio === "string" && obj.vinculoRefugio.trim())
            ? obj.vinculoRefugio.trim()
            : (tipoPersonagem === "pnj" ? "nenhum" : "principal");
        return {
            versao: 2,
            id: obj.id || gerarId("ficha"),
            atualizadoEm: obj.atualizadoEm || new Date().toISOString(),
            tipoPersonagem,
            modoSimplificadoPnj: obj.modoSimplificadoPnj !== undefined ? Boolean(obj.modoSimplificadoPnj) : (tipoPersonagem === "pnj"),
            visibilidade: obj.visibilidade === "mestre" ? "mestre" : "todos",
            selecaoBloqueada,
            vinculoRefugio,
            _vinculoLegadoIndefinido: obj.vinculoRefugio === undefined,
            segredoPnj: obj.segredoPnj ?? "",
            segredoPnjVisibilidade: obj.segredoPnjVisibilidade === "todos" ? "todos" : "mestre",
            fotoWebP: obj.fotoWebP || obj.foto || "",
            statusExpedicao: Boolean(obj.statusExpedicao),
            ancoraUsadaSessao: Boolean(obj.ancoraUsadaSessao),
            emCena: Boolean(obj.emCena),
            postura: ["hostil", "desconfiado", "neutro", "cooperativo", "leal"].includes(obj.postura) ? obj.postura : "neutro",
            posturaVisibilidade: obj.posturaVisibilidade === "todos" ? "todos" : "mestre",
            statusSituacao: ["normal", "ferido", "doente", "desaparecido", "morto"].includes(obj.statusSituacao) ? obj.statusSituacao : "normal",
            suprimentosPessoais: {
                racoes: Math.max(0, parseInt(obj.suprimentosPessoais?.racoes, 10) || 0),
                agua: Math.max(0, parseInt(obj.suprimentosPessoais?.agua, 10) || 0)
            },
            identificacao: { ...base.identificacao, ...(obj.identificacao || {}) },
            relacionamentos: { ...base.relacionamentos, ...(obj.relacionamentos || {}) },
            motivacaoPeculiaridades: { ...base.motivacaoPeculiaridades, ...(obj.motivacaoPeculiaridades || {}) },
            atributos: { ...base.atributos, ...(obj.atributos || {}) },
            pericias: { ...base.pericias, ...(obj.pericias || {}) },
            talentos: {
                selecionados: Array.isArray(obj.talentos?.selecionados) ? [...obj.talentos.selecionados] : [],
                texto: obj.talentos?.texto ?? ""
            },
            vida: normalizarVidaPersonagem(obj.vida),
            recursos: {
                estresse: Math.max(0, parseInt(obj.recursos?.estresse, 10) || 0),
                experiencia: Math.max(0, parseInt(obj.recursos?.experiencia, 10) || 0)
            },
            equipamentos: eq,
            armas: ar,
            armaduras: amd,
            veiculos,
            diarioPessoal: String(obj.diarioPessoal ?? ""),
            tagsTemporarias: Array.isArray(obj.tagsTemporarias)
                ? obj.tagsTemporarias.map(t => String(t || "").trim()).filter(Boolean).slice(0, 20)
                : [],
            arquivadoMemorial: Boolean(obj.arquivadoMemorial),
            ultimasOfertasRespondidas: Array.isArray(obj.ultimasOfertasRespondidas)
                ? obj.ultimasOfertasRespondidas.filter(r => r && r.id).slice(-50)
                : [],
            inventario: {
                armazenados: armaz,
                itensMinusculos: obj.inventario?.itensMinusculos ?? ""
            }
        };
    }

    function criarRefugioExternoVazio(parcial = {}) {
        const alinhamento = ["aliado", "neutro", "inimigo"].includes(parcial.alinhamento) ? parcial.alinhamento : "neutro";
        const rec = parcial.recursos || {};
        return {
            id: parcial.id || gerarId("refext"),
            nome: parcial.nome ?? "",
            alinhamento,
            tipoLocal: parcial.tipoLocal || "personalizado",
            lider: parcial.lider ?? "",
            coordenadaMapa: {
                mapa: parcial.coordenadaMapa?.mapa === "georgia" ? "georgia" : "virginia",
                setor: String(parcial.coordenadaMapa?.setor || "H8").toUpperCase()
            },
            populacaoBase: Math.max(0, parseInt(parcial.populacaoBase, 10) || 0),
            nivelCapacidade: Math.max(0, Math.min(6, parcial.nivelCapacidade !== undefined ? (parseInt(parcial.nivelCapacidade, 10) || 0) : 2)),
            nivelDefesa: Math.max(0, Math.min(6, parcial.nivelDefesa !== undefined ? (parseInt(parcial.nivelDefesa, 10) || 0) : 2)),
            recursos: {
                racoes: Math.max(0, parseInt(rec.racoes, 10) || 0),
                agua: Math.max(0, parseInt(rec.agua, 10) || 0),
                combustivel: Math.max(0, parseInt(rec.combustivel, 10) || 0),
                municao: Math.max(0, parseInt(rec.municao, 10) || 0),
                materiais: Math.max(0, parseInt(rec.materiais, 10) || 0)
            },
            notas: parcial.notas ?? ""
        };
    }

    function normalizarRefugioExterno(r) {
        if (!r || typeof r !== "object") return criarRefugioExternoVazio();
        return criarRefugioExternoVazio(r);
    }

    function criarCampanhaPadrao(nomeCampanha = "Sobreviventes da Virgínia") {
        return {
            versaoCampanha: 1,
            campanhaId: gerarId("camp"),
            nomeCampanha,
            diaAtual: 1,
            horaMinutos: 480,
            timerProporcional: {
                ativo: false,
                pausado: false,
                tituloEvento: "",
                duracaoRealSegundos: 600,
                restanteRealSegundos: 600,
                diaInicial: 1,
                minutoInicial: 480,
                diaAlvo: 1,
                minutoAlvo: 720,
                tempoDecorridoBaseSeg: 0,
                retomadoEmMs: 0,
                tocarAlertaSonoro: true,
                alertaSomId: "bipe",
                concluidoEm: 0
            },
            cenariosSetores: {},
            spotlight: {
                ativo: false,
                id: "",
                tipo: "cenario",
                titulo: "",
                subtitulo: "",
                imagemUrl: "",
                clima: "limpo",
                pinos: [],
                destinatarios: "todos",
                atualizadoEm: 0
            },
            ambienciaSonora: {
                modoAudioMesa: "centralizado",
                loopsAtivos: [],
                loopAtivo: "nenhum",
                loopAtivoUrl: "",
                loopAtivoNome: "",
                tocando: false,
                ultimoEfeito: null,
                faixasCustom: []
            },
            presetsCena: [],
            solicitacoesTeste: [],
            sinalizadoresMesa: {},
            rolagensAtivas: [],
            muralGrupo: {
                planosExpedicao: "",
                prioridadesColeta: "",
                notasFaccoes: "",
                atualizadoPor: "",
                atualizadoEm: 0
            },
            anotacoesPnjs: {},
            nivelAmeacaGlobal: 1,
            edicaoColetiva: false,
            trancarSelecaoPnjs: true,
            iconesPersonalizados: {},
            catalogoPersonalizado: {
                itensAdicionados: [],
                itensAlterados: {},
                itensRemovidos: []
            },
            atualizadoEm: new Date().toISOString(),
            governanca: {
                liberacaoLivre: false,
                exigirAprovacao: {
                    atributosPericias: true,
                    talentos: true,
                    experiencia: true,
                    curaLesoes: true,
                    retiradaEstoqueRefugio: true,
                    trocasJogadores: false
                }
            },
            filaAprovacoes: [],
            historicoSessao: [],
            pistasHandouts: [],
            sussurros: [],
            ofertasItensPendentes: [],
            eventosNarrativos: [],
            quadroTatico: {
                enxameAtivo: false,
                tamanhoEnxame: 1,
                notaEnxame: "",
                combatentes: []
            },
            frotaVeiculos: [],
            memorialCaidos: [],
            cronicaNotasPorDia: {},
            segundaTela: {
                modo: "normal",
                subtituloAbertura: "",
                imagemFundo: "",
                mostrarMapa: true,
                transmissaoRadio: null
            },
            notasMestre: {
                painel: "",
                personagens: "",
                refugio: "",
                viagens: ""
            },
            personagens: [],
            refugiosExternos: [],
            refugio: {
                nome: "",
                tipoLocal: "personalizado",
                limiteProjetos: 5,
                modoLimiteProjetos: "total",
                capacidadeMaxima: 15,
                nivelCapacidade: 2,
                nivelDefesa: 1,
                problemas: "",
                notas: "",
                coordenadaMapa: { mapa: "virginia", setor: "F6" },
                projetosAtuais: [],
                projetosConcluidos: [],
                recursos: {
                    racoes: 0,
                    agua: 0,
                    combustivel: 0,
                    municao: 0,
                    materiais: 0
                },
                itensRefugio: [],
                pnjs: []
            },
            viagens: {
                mapaAtivo: "virginia",
                mostrarRota: true,
                anotacoesGerais: "",
                posicaoAtual: "F6",
                notasPorMapa: { virginia: "", georgia: "" },
                posicaoPorMapa: { virginia: "F6", georgia: "C12" },
                expedicaoAtual: [],
                marcadoresMapa: [],
                registros: [],
                nevoaGuerra: {
                    ativa: false,
                    modoCompartilhamento: "aprovacao",
                    mapaNaBase: false,
                    setoresRevelados: { virginia: ["F6"], georgia: ["C12"] },
                    compartilhamentosAtivos: [],
                    pedidosCompartilhamento: []
                }
            }
        };
    }

    function normalizarCampanha(obj) {
        const base = criarCampanhaPadrao();
        if (!obj || typeof obj !== "object") return base;

        const ref = obj.refugio || {};
        const rec = ref.recursos || {};
        const via = obj.viagens || {};

        const mapaAtivo = via.mapaAtivo === "georgia" ? "georgia" : "virginia";

        const refugiosExternos = Array.isArray(obj.refugiosExternos)
            ? obj.refugiosExternos.map(normalizarRefugioExterno)
            : [];
        const temListaExt = Array.isArray(obj.refugiosExternos);
        const idsExt = new Set(refugiosExternos.map(r => r.id));
        const projetosAtuaisNorm = Array.isArray(ref.projetosAtuais) ? ref.projetosAtuais : [];

        const personagens = Array.isArray(obj.personagens)
            ? obj.personagens.map(normalizarPersonagem).map(pj => {
                if (pj._vinculoLegadoIndefinido && pj.tipoPersonagem === "pnj") {
                    const emProjeto = projetosAtuaisNorm.some(
                        pr => Array.isArray(pr?.trabalhadoresIds) && pr.trabalhadoresIds.includes(pj.id)
                    );
                    if (emProjeto) pj.vinculoRefugio = "principal";
                }
                delete pj._vinculoLegadoIndefinido;
                if (temListaExt && pj.vinculoRefugio && pj.vinculoRefugio.startsWith("ext:")) {
                    const targetId = pj.vinculoRefugio.slice(4);
                    if (!idsExt.has(targetId)) pj.vinculoRefugio = "nenhum";
                }
                return pj;
            })
            : [];

        const campanha = {
            versaoCampanha: 1,
            campanhaId: obj.campanhaId || gerarId("camp"),
            nomeCampanha: obj.nomeCampanha || base.nomeCampanha,
            diaAtual: Math.max(1, parseInt(obj.diaAtual, 10) || 1),
            horaMinutos: Number.isFinite(Number(obj.horaMinutos))
                ? Math.max(0, Math.min(1439, Math.floor(Number(obj.horaMinutos))))
                : 480,
            timerProporcional: {
                ...base.timerProporcional,
                ...(obj.timerProporcional && typeof obj.timerProporcional === "object" ? obj.timerProporcional : {}),
                ativo: Boolean(obj.timerProporcional?.ativo),
                pausado: Boolean(obj.timerProporcional?.pausado),
                duracaoRealSegundos: Math.max(1, parseInt(obj.timerProporcional?.duracaoRealSegundos, 10) || 600),
                restanteRealSegundos: Math.max(0, parseFloat(obj.timerProporcional?.restanteRealSegundos ?? 600) || 0),
                diaInicial: Math.max(1, parseInt(obj.timerProporcional?.diaInicial, 10) || (parseInt(obj.diaAtual, 10) || 1)),
                minutoInicial: Math.max(0, Math.min(1439, parseInt(obj.timerProporcional?.minutoInicial ?? 480, 10) || 0)),
                diaAlvo: Math.max(1, parseInt(obj.timerProporcional?.diaAlvo, 10) || (parseInt(obj.diaAtual, 10) || 1)),
                minutoAlvo: Math.max(0, Math.min(1439, parseInt(obj.timerProporcional?.minutoAlvo ?? 720, 10) || 0)),
                tempoDecorridoBaseSeg: Math.max(0, parseFloat(obj.timerProporcional?.tempoDecorridoBaseSeg) || 0),
                retomadoEmMs: Math.max(0, parseInt(obj.timerProporcional?.retomadoEmMs, 10) || 0),
                tocarAlertaSonoro: obj.timerProporcional?.tocarAlertaSonoro !== false,
                alertaSomId: String(obj.timerProporcional?.alertaSomId || "bipe"),
                concluidoEm: Math.max(0, parseInt(obj.timerProporcional?.concluidoEm, 10) || 0)
            },
            cenariosSetores: normalizarCenariosSetores(obj.cenariosSetores),
            spotlight: {
                ...base.spotlight,
                ...(obj.spotlight && typeof obj.spotlight === "object" ? obj.spotlight : {}),
                ativo: Boolean(obj.spotlight?.ativo),
                clima: CLIMAS_VALIDOS.includes(obj.spotlight?.clima) ? obj.spotlight.clima : "limpo",
                pinos: Array.isArray(obj.spotlight?.pinos) ? obj.spotlight.pinos : []
            },
            ambienciaSonora: normalizarAmbienciaSonora(obj.ambienciaSonora),
            presetsCena: normalizarPresetsCena(obj.presetsCena),
            solicitacoesTeste: Array.isArray(obj.solicitacoesTeste) ? obj.solicitacoesTeste.slice(-50) : [],
            sinalizadoresMesa: obj.sinalizadoresMesa && typeof obj.sinalizadoresMesa === "object" && !Array.isArray(obj.sinalizadoresMesa) ? { ...obj.sinalizadoresMesa } : {},
            rolagensAtivas: Array.isArray(obj.rolagensAtivas) ? obj.rolagensAtivas : [],
            muralGrupo: {
                planosExpedicao: String(obj.muralGrupo?.planosExpedicao ?? ""),
                prioridadesColeta: String(obj.muralGrupo?.prioridadesColeta ?? ""),
                notasFaccoes: String(obj.muralGrupo?.notasFaccoes ?? ""),
                atualizadoPor: String(obj.muralGrupo?.atualizadoPor ?? ""),
                atualizadoEm: Math.max(0, parseInt(obj.muralGrupo?.atualizadoEm, 10) || 0)
            },
            anotacoesPnjs: obj.anotacoesPnjs && typeof obj.anotacoesPnjs === "object" && !Array.isArray(obj.anotacoesPnjs) ? { ...obj.anotacoesPnjs } : {},
            nivelAmeacaGlobal: Math.max(0, Math.min(6, obj.nivelAmeacaGlobal !== undefined ? (parseInt(obj.nivelAmeacaGlobal, 10) || 0) : 1)),
            edicaoColetiva: Boolean(obj.edicaoColetiva),
            trancarSelecaoPnjs: obj.trancarSelecaoPnjs !== undefined ? Boolean(obj.trancarSelecaoPnjs) : true,
            iconesPersonalizados: normalizarIconesPersonalizados(obj.iconesPersonalizados),
            catalogoPersonalizado: normalizarCatalogoPersonalizado(obj.catalogoPersonalizado),
            atualizadoEm: obj.atualizadoEm || new Date().toISOString(),
            governanca: {
                liberacaoLivre: Boolean(obj.governanca?.liberacaoLivre),
                exigirAprovacao: {
                    atributosPericias: obj.governanca?.exigirAprovacao?.atributosPericias !== undefined ? Boolean(obj.governanca.exigirAprovacao.atributosPericias) : true,
                    talentos: obj.governanca?.exigirAprovacao?.talentos !== undefined ? Boolean(obj.governanca.exigirAprovacao.talentos) : true,
                    experiencia: obj.governanca?.exigirAprovacao?.experiencia !== undefined ? Boolean(obj.governanca.exigirAprovacao.experiencia) : true,
                    curaLesoes: obj.governanca?.exigirAprovacao?.curaLesoes !== undefined ? Boolean(obj.governanca.exigirAprovacao.curaLesoes) : true,
                    retiradaEstoqueRefugio: obj.governanca?.exigirAprovacao?.retiradaEstoqueRefugio !== undefined ? Boolean(obj.governanca.exigirAprovacao.retiradaEstoqueRefugio) : true,
                    trocasJogadores: Boolean(obj.governanca?.exigirAprovacao?.trocasJogadores)
                }
            },
            filaAprovacoes: Array.isArray(obj.filaAprovacoes) ? obj.filaAprovacoes : [],
            historicoSessao: Array.isArray(obj.historicoSessao) ? obj.historicoSessao.slice(-150) : [],
            pistasHandouts: Array.isArray(obj.pistasHandouts) ? obj.pistasHandouts : [],
            sussurros: Array.isArray(obj.sussurros) ? obj.sussurros.slice(-200) : [],
            ofertasItensPendentes: Array.isArray(obj.ofertasItensPendentes) ? obj.ofertasItensPendentes : [],
            eventosNarrativos: Array.isArray(obj.eventosNarrativos) ? obj.eventosNarrativos : [],
            quadroTatico: (obj.quadroTatico && typeof obj.quadroTatico === "object") ? {
                enxameAtivo: Boolean(obj.quadroTatico.enxameAtivo),
                tamanhoEnxame: Math.max(1, Math.min(6, parseInt(obj.quadroTatico.tamanhoEnxame, 10) || 1)),
                notaEnxame: String(obj.quadroTatico.notaEnxame || ""),
                combatentes: Array.isArray(obj.quadroTatico.combatentes)
                    ? obj.quadroTatico.combatentes.filter(c => c && typeof c === "object").map(c => ({
                        id: c.id || gerarId("cmb"),
                        nome: String(c.nome || "Inimigo").trim(),
                        tipo: ["errante", "humano", "aliado"].includes(c.tipo) ? c.tipo : "humano",
                        iniciativa: Number.isFinite(Number(c.iniciativa)) ? Number(c.iniciativa) : 0,
                        vida: Math.max(0, parseInt(c.vida, 10) || 0),
                        vidaMax: Math.max(1, parseInt(c.vidaMax, 10) || 3),
                        cobertura: ["nenhuma", "leve", "pesada"].includes(c.cobertura) ? c.cobertura : "nenhuma",
                        alcance: ["curto", "perto", "longe", "extremo"].includes(c.alcance) ? c.alcance : "perto",
                        notas: String(c.notas || "")
                    }))
                    : []
            } : base.quadroTatico,
            frotaVeiculos: Array.isArray(obj.frotaVeiculos)
                ? obj.frotaVeiculos.filter(v => v && typeof v === "object" && String(v.nome || "").trim()).map(v => ({
                    id: v.id || gerarId("vei"),
                    nome: String(v.nome || "").trim(),
                    tipoCombustivel: String(v.tipoCombustivel || "Gasolina"),
                    combustivelAtual: Math.max(0, parseInt(v.combustivelAtual, 10) || 0),
                    combustivelMax: Math.max(1, parseInt(v.combustivelMax, 10) || 6),
                    integridade: Math.max(0, parseInt(v.integridade, 10) || 0),
                    integridadeMax: Math.max(1, parseInt(v.integridadeMax, 10) || 4),
                    pecas: Array.isArray(v.pecas)
                        ? v.pecas.filter(p => p && typeof p === "object" && String(p.nome || "").trim()).map(p => ({
                            id: p.id || gerarId("peca"),
                            nome: String(p.nome).trim(),
                            estado: ["ok", "danificada", "faltando"].includes(p.estado) ? p.estado : "ok"
                        }))
                        : [],
                    ocupantesIds: Array.isArray(v.ocupantesIds) ? v.ocupantesIds.map(String) : [],
                    carga: Array.isArray(v.carga)
                        ? v.carga.filter(c => c && typeof c === "object" && String(c.nome || "").trim()).map(c => ({
                            id: c.id || gerarId("crg"),
                            nome: String(c.nome).trim(),
                            quantidade: Math.max(1, parseInt(c.quantidade, 10) || 1)
                        }))
                        : [],
                    local: String(v.local || "Refúgio"),
                    notas: String(v.notas || "")
                }))
                : [],
            memorialCaidos: Array.isArray(obj.memorialCaidos)
                ? obj.memorialCaidos.filter(m => m && typeof m === "object" && String(m.nome || "").trim()).map(m => ({
                    id: m.id || gerarId("mem"),
                    origemTipo: m.origemTipo === "pnj" ? "pnj" : (m.origemTipo === "manual" ? "manual" : "pj"),
                    origemId: String(m.origemId || ""),
                    nome: String(m.nome).trim(),
                    foto: String(m.foto || ""),
                    diaMorte: Math.max(1, parseInt(m.diaMorte, 10) || 1),
                    local: String(m.local || ""),
                    causa: String(m.causa || ""),
                    epitafio: String(m.epitafio || ""),
                    arquivadoEm: Number(m.arquivadoEm) || Date.now()
                }))
                : [],
            cronicaNotasPorDia: (obj.cronicaNotasPorDia && typeof obj.cronicaNotasPorDia === "object" && !Array.isArray(obj.cronicaNotasPorDia))
                ? { ...obj.cronicaNotasPorDia }
                : {},
            segundaTela: (obj.segundaTela && typeof obj.segundaTela === "object") ? {
                modo: ["normal", "abertura", "pausa"].includes(obj.segundaTela.modo) ? obj.segundaTela.modo : "normal",
                subtituloAbertura: String(obj.segundaTela.subtituloAbertura || ""),
                imagemFundo: String(obj.segundaTela.imagemFundo || ""),
                mostrarMapa: obj.segundaTela.mostrarMapa !== false,
                transmissaoRadio: (obj.segundaTela.transmissaoRadio && typeof obj.segundaTela.transmissaoRadio === "object" && obj.segundaTela.transmissaoRadio.texto)
                    ? {
                        id: String(obj.segundaTela.transmissaoRadio.id || gerarId("rad")),
                        frequencia: String(obj.segundaTela.transmissaoRadio.frequencia || "104.7 MHz"),
                        remetente: String(obj.segundaTela.transmissaoRadio.remetente || "Sinal Desconhecido"),
                        texto: String(obj.segundaTela.transmissaoRadio.texto || ""),
                        comChiado: obj.segundaTela.transmissaoRadio.comChiado !== false,
                        ts: Number(obj.segundaTela.transmissaoRadio.ts) || Date.now()
                    }
                    : null
            } : base.segundaTela,
            notasMestre: {
                painel: obj.notasMestre?.painel ?? "",
                personagens: obj.notasMestre?.personagens ?? "",
                refugio: obj.notasMestre?.refugio ?? "",
                viagens: obj.notasMestre?.viagens ?? ""
            },
            personagens,
            refugiosExternos,
            refugio: {
                ...base.refugio,
                ...ref,
                coordenadaMapa: {
                    mapa: ref.coordenadaMapa?.mapa === "georgia" ? "georgia" : "virginia",
                    setor: String(ref.coordenadaMapa?.setor || "F6").toUpperCase()
                },
                limiteProjetos: Math.max(0, parseInt(ref.limiteProjetos, 10) || 0),
                capacidadeMaxima: Math.max(0, parseInt(ref.capacidadeMaxima, 10) || 0),
                nivelCapacidade: Math.max(0, Math.min(6, parseInt(ref.nivelCapacidade, 10) || 0)),
                nivelDefesa: Math.max(0, Math.min(6, parseInt(ref.nivelDefesa, 10) || 0)),
                projetosAtuais: Array.isArray(ref.projetosAtuais) ? ref.projetosAtuais : [],
                projetosConcluidos: Array.isArray(ref.projetosConcluidos) ? ref.projetosConcluidos : [],
                recursos: {
                    racoes: Math.max(0, parseInt(rec.racoes ?? rec.comida, 10) || 0),
                    agua: Math.max(0, parseInt(rec.agua, 10) || 0),
                    combustivel: Math.max(0, parseInt(rec.combustivel, 10) || 0),
                    municao: Math.max(0, parseInt(rec.municao, 10) || 0),
                    materiais: Math.max(0, parseInt(rec.materiais, 10) || 0)
                },
                itensRefugio: Array.isArray(ref.itensRefugio) ? ref.itensRefugio.map(it => ({
                    ...it,
                    id: it?.id || gerarId("item"),
                    nome: it?.nome ?? "",
                    categoria: it?.categoria || "Geral",
                    quantidade: Math.max(0, parseInt(it?.quantidade, 10) || 0),
                    local: it?.local ?? "",
                    observacoes: it?.observacoes ?? "",
                    visibilidade: it?.visibilidade === "mestre" ? "mestre" : "todos"
                })) : [],
                pnjs: Array.isArray(ref.pnjs) ? ref.pnjs.map(p => ({
                    ...p,
                    id: p?.id || gerarId("pnj"),
                    nome: p?.nome ?? "",
                    idade: p?.idade ?? "",
                    ocupacao: p?.ocupacao ?? "",
                    vidaAtual: [0, 1, 2, 3].includes(Number(p?.vidaAtual)) ? Number(p.vidaAtual) : 3,
                    talentos: p?.talentos ?? "",
                    descricao: p?.descricao ?? "",
                    foto: p?.foto ?? "",
                    visibilidade: p?.visibilidade === "mestre" ? "mestre" : "todos",
                    vinculoRefugio: (typeof p?.vinculoRefugio === "string" && p.vinculoRefugio.trim()) ? p.vinculoRefugio.trim() : "principal",
                    problemasSecretos: p?.problemasSecretos ?? "",
                    motivacaoOculta: p?.motivacaoOculta ?? "",
                    historicoReal: p?.historicoReal ?? "",
                    segredosVisibilidade: p?.segredosVisibilidade === "todos" ? "todos" : "mestre",
                    emCena: Boolean(p?.emCena),
                    postura: ["hostil", "desconfiado", "neutro", "cooperativo", "leal"].includes(p?.postura) ? p.postura : "neutro",
                    posturaVisibilidade: p?.posturaVisibilidade === "todos" ? "todos" : "mestre",
                    statusSituacao: ["normal", "ferido", "doente", "desaparecido", "morto"].includes(p?.statusSituacao) ? p.statusSituacao : "normal"
                })) : []
            },
            viagens: {
                mapasCustomizados: Array.isArray(via.mapasCustomizados)
                    ? via.mapasCustomizados.filter(mc => mc && typeof mc === "object" && String(mc.nome || "").trim() && String(mc.imagemUrl || "").trim()).map(mc => ({
                        id: String(mc.id || gerarId("mapc")),
                        nome: String(mc.nome).trim(),
                        imagemUrl: String(mc.imagemUrl).trim(),
                        colunas: Math.max(4, Math.min(26, parseInt(mc.colunas, 10) || 12)),
                        linhas: Math.max(4, Math.min(20, parseInt(mc.linhas, 10) || 10)),
                        escalaTexto: String(mc.escalaTexto || "Setor").trim()
                    }))
                    : [],
                mapaAtivo: (via.mapaAtivo === "georgia" || via.mapaAtivo === "virginia" || (Array.isArray(via.mapasCustomizados) && via.mapasCustomizados.some(mc => mc && mc.id === via.mapaAtivo)))
                    ? via.mapaAtivo
                    : mapaAtivo,
                mostrarRota: via.mostrarRota !== undefined ? Boolean(via.mostrarRota) : true,
                anotacoesGerais: via.anotacoesGerais || "",
                posicaoAtual: String(via.posicaoAtual || "F6").toUpperCase(),
                notasPorMapa: {
                    virginia: via.notasPorMapa?.virginia ?? via.anotacoesGerais ?? "",
                    georgia: via.notasPorMapa?.georgia ?? ""
                },
                posicaoPorMapa: {
                    virginia: String(via.posicaoPorMapa?.virginia || via.posicaoAtual || "F6").toUpperCase(),
                    georgia: String(via.posicaoPorMapa?.georgia || "C12").toUpperCase()
                },
                expedicaoAtual: Array.isArray(via.expedicaoAtual) ? [...via.expedicaoAtual] : [],
                marcadoresMapa: Array.isArray(via.marcadoresMapa) ? via.marcadoresMapa.map(m => ({
                    id: m?.id || gerarId("mk"),
                    mapa: m?.mapa === "georgia" ? "georgia" : "virginia",
                    coordenada: String(m?.coordenada || "F6").toUpperCase(),
                    titulo: m?.titulo ?? "",
                    categoria: ["faccao", "emboscada", "pdi", "outro"].includes(m?.categoria) ? m.categoria : "pdi",
                    descricao: m?.descricao ?? "",
                    visibilidade: m?.visibilidade === "todos" ? "todos" : "mestre"
                })) : [],
                registros: Array.isArray(via.registros) ? via.registros.map(r => ({
                    ...r,
                    id: r.id || gerarId("reg"),
                    mapa: r.mapa === "georgia" ? "georgia" : (r.mapa === "virginia" ? "virginia" : mapaAtivo),
                    coordenada: String(r.coordenada || "").toUpperCase(),
                    visibilidade: r.visibilidade === "mestre" ? "mestre" : "todos",
                    comentarioSecreto: r.comentarioSecreto ?? "",
                    comentarioSecretoVisibilidade: r.comentarioSecretoVisibilidade === "todos" ? "todos" : "mestre"
                })) : [],
                nevoaGuerra: normalizarNevoaGuerra(via.nevoaGuerra, ref, via)
            }
        };

        return campanha;
    }

    function normalizarItemCatalogoCustom(it, fallbackId = "") {
        if (!it || typeof it !== "object") return null;
        const nome = String(it.nome || "").trim();
        if (!nome) return null;
        const tipo = ["arma", "armadura", "equipamento"].includes(it.tipo) ? it.tipo : "equipamento";
        const espRaw = it.espacos;
        const espNum = (espRaw !== undefined && espRaw !== "" && Number.isFinite(Number(espRaw)))
            ? Math.max(0, Number(espRaw))
            : (tipo === "arma" || tipo === "armadura" ? 1 : 0.5);
        const revela = ["todos", "virginia", "georgia"].includes(it.revelaMapa) ? it.revelaMapa : null;
        return {
            id: String(it.id || fallbackId || gerarId("itemcat")),
            tipo,
            nome,
            subcategoria: String(it.subcategoria || (tipo === "arma" ? "Armas" : (tipo === "armadura" ? "Armaduras" : "Equipamentos"))),
            subtipo: String(it.subtipo || ""),
            dano: String(it.dano ?? ""),
            bonus: String(it.bonus ?? "0"),
            alcance: String(it.alcance ?? ""),
            periciaId: it.periciaId ? String(it.periciaId) : null,
            periciaNome: it.periciaNome ? String(it.periciaNome) : null,
            calibre: String(it.calibre ?? ""),
            protecao: String(it.protecao ?? ""),
            penalidade: String(it.penalidade ?? "0"),
            espacos: espNum,
            categoria: String(it.categoria || (it.subcategoria === "Veículos" ? "veiculo" : (it.subcategoria === "Companheiros" ? "companheiro" : "geral"))),
            revelaMapa: revela,
            armaVinculada: it.armaVinculada ? String(it.armaVinculada) : null,
            observacao: String(it.observacao ?? ""),
            descricao: String(it.descricao ?? ""),
            imagemRef: String(it.imagemRef || ""),
            imagemCustomUrl: String(it.imagemCustomUrl || "")
        };
    }

    function normalizarCatalogoPersonalizado(raw) {
        if (!raw || typeof raw !== "object") {
            return { itensAdicionados: [], itensAlterados: {}, itensRemovidos: [] };
        }
        const itensAdicionados = Array.isArray(raw.itensAdicionados)
            ? raw.itensAdicionados.map(it => normalizarItemCatalogoCustom(it)).filter(Boolean)
            : [];
        const itensAlterados = {};
        if (raw.itensAlterados && typeof raw.itensAlterados === "object" && !Array.isArray(raw.itensAlterados)) {
            Object.entries(raw.itensAlterados).forEach(([idBase, patch]) => {
                if (!idBase || !patch || typeof patch !== "object") return;
                const limpo = { ...patch };
                if (limpo.nome !== undefined) limpo.nome = String(limpo.nome).trim();
                if (limpo.tipo !== undefined && !["arma", "armadura", "equipamento"].includes(limpo.tipo)) {
                    delete limpo.tipo;
                }
                if (limpo.espacos !== undefined) {
                    const n = Number(limpo.espacos);
                    limpo.espacos = Number.isFinite(n) ? Math.max(0, n) : 0.5;
                }
                if (limpo.revelaMapa !== undefined && !["todos", "virginia", "georgia"].includes(limpo.revelaMapa)) {
                    limpo.revelaMapa = null;
                }
                if (limpo.imagemCustomUrl !== undefined) {
                    limpo.imagemCustomUrl = String(limpo.imagemCustomUrl || "");
                }
                itensAlterados[idBase] = limpo;
            });
        }
        const itensRemovidos = Array.isArray(raw.itensRemovidos)
            ? Array.from(new Set(raw.itensRemovidos.map(x => String(x || "").trim()).filter(Boolean)))
            : [];
        return { itensAdicionados, itensAlterados, itensRemovidos };
    }

    function inicializar() {
        if (dbInstancia) return Promise.resolve(dbInstancia);
        if (!("indexedDB" in window)) return Promise.resolve(null);

        return new Promise((resolve) => {
            try {
                const req = indexedDB.open(DB_NOME, DB_VERSAO);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(STORE_CAMPANHAS)) {
                        db.createObjectStore(STORE_CAMPANHAS, { keyPath: "campanhaId" });
                    }
                    if (!db.objectStoreNames.contains(STORE_META)) {
                        db.createObjectStore(STORE_META, { keyPath: "chave" });
                    }
                };
                req.onsuccess = (e) => {
                    dbInstancia = e.target.result;
                    resolve(dbInstancia);
                };
                req.onerror = () => resolve(null);
            } catch (_err) {
                resolve(null);
            }
        });
    }

    function idbGet(storeName, key) {
        return new Promise((resolve) => {
            if (!dbInstancia) return resolve(null);
            try {
                const tx = dbInstancia.transaction(storeName, "readonly");
                const req = tx.objectStore(storeName).get(key);
                req.onsuccess = () => resolve(req.result ?? null);
                req.onerror = () => resolve(null);
            } catch (_err) {
                resolve(null);
            }
        });
    }

    function idbPut(storeName, val) {
        return new Promise((resolve, reject) => {
            if (!dbInstancia) return resolve(false);
            try {
                const tx = dbInstancia.transaction(storeName, "readwrite");
                const req = tx.objectStore(storeName).put(val);
                req.onsuccess = () => resolve(true);
                req.onerror = () => reject(req.error);
            } catch (err) {
                reject(err);
            }
        });
    }

    function idbGetAll(storeName) {
        return new Promise((resolve) => {
            if (!dbInstancia) return resolve([]);
            try {
                const tx = dbInstancia.transaction(storeName, "readonly");
                const req = tx.objectStore(storeName).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            } catch (_err) {
                resolve([]);
            }
        });
    }

    async function salvarCampanha(campanha) {
        campanha.atualizadoEm = new Date().toISOString();
        await inicializar();
        if (dbInstancia) {
            try {
                await idbPut(STORE_CAMPANHAS, campanha);
                await idbPut(STORE_META, { chave: CHAVE_ATIVA, valor: campanha.campanhaId });
                return "indexeddb";
            } catch (err) {
                console.warn("IndexedDB falhou, usando fallback localStorage:", err);
            }
        }
        try {
            localStorage.setItem(CHAVE_FALLBACK, JSON.stringify(campanha));
            return "localstorage";
        } catch (_err) {
            return "memoria";
        }
    }

    async function carregarCampanhaAtiva() {
        await inicializar();
        if (dbInstancia) {
            const meta = await idbGet(STORE_META, CHAVE_ATIVA);
            if (meta && meta.valor) {
                const encontrada = await idbGet(STORE_CAMPANHAS, meta.valor);
                if (encontrada) return normalizarCampanha(encontrada);
            }
            const todas = await idbGetAll(STORE_CAMPANHAS);
            if (todas.length > 0) return normalizarCampanha(todas[0]);
        }

        try {
            const fb = localStorage.getItem(CHAVE_FALLBACK);
            if (fb) return normalizarCampanha(JSON.parse(fb));
        } catch (_err) { /* ignore */ }

        const nova = criarCampanhaPadrao();
        await salvarCampanha(nova);
        return nova;
    }

    async function listarCampanhas() {
        await inicializar();
        if (!dbInstancia) return [];
        const todas = await idbGetAll(STORE_CAMPANHAS);
        return todas.map(c => ({
            campanhaId: c.campanhaId,
            nomeCampanha: c.nomeCampanha,
            diaAtual: c.diaAtual,
            atualizadoEm: c.atualizadoEm
        }));
    }

    async function carregarCampanhaPorId(campanhaId) {
        await inicializar();
        if (!dbInstancia || !campanhaId) return null;
        const encontrada = await idbGet(STORE_CAMPANHAS, campanhaId);
        if (!encontrada) return null;
        await idbPut(STORE_META, { chave: CHAVE_ATIVA, valor: campanhaId });
        return normalizarCampanha(encontrada);
    }

    async function excluirCampanha(campanhaId) {
        await inicializar();
        if (!dbInstancia || !campanhaId) return false;
        await new Promise((resolve) => {
            try {
                const tx = dbInstancia.transaction(STORE_CAMPANHAS, "readwrite");
                tx.objectStore(STORE_CAMPANHAS).delete(campanhaId);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (_e) { resolve(false); }
        });
        return true;
    }

    async function duplicarCampanha(campanha) {
        if (!campanha) return null;
        const clone = JSON.parse(JSON.stringify(campanha));
        clone.campanhaId = gerarId("camp");
        clone.nomeCampanha = `${campanha.nomeCampanha || "Campanha"} (Cópia)`;
        clone.atualizadoEm = new Date().toISOString();
        const norm = normalizarCampanha(clone);
        await salvarCampanha(norm);
        return norm;
    }

    function criarCampanhaDemonstracao() {
        const base = criarCampanhaPadrao("Demo — Fazenda Greene");
        base.diaAtual = 4;
        base.horaMinutos = 1095; // 18:15
        base.nivelAmeacaGlobal = 3;
        base.refugio.nome = "Fazenda Greene";
        base.refugio.tipoLocal = "fazenda";
        base.refugio.coordenadaMapa = { mapa: "virginia", setor: "F6" };
        base.refugio.recursos = { racoes: 8, agua: 10, combustivel: 4, municao: 6, materiais: 5 };
        base.refugio.projetosAtuais = [
            { id: gerarId("prj"), nome: "Fortificar cerca norte", diasRestantes: 2, progresso: 1, trabalhadoresIds: [], observacoes: "Barricada de madeira e arame." }
        ];
        base.refugio.itensRefugio = [
            { id: gerarId("item"), nome: "Lata de Feijão", categoria: "Alimento", quantidade: 6, local: "Despensa", observacoes: "0.5 esp.", visibilidade: "todos", dadosOrigem: { tipo: "equipamento", nome: "Lata de Feijão", bonus: "0", espacos: "0.5" } },
            { id: gerarId("item"), nome: "Munição 9mm", categoria: "Munição", quantidade: 4, local: "Arsenal", observacoes: "0.5 esp.", visibilidade: "todos", dadosOrigem: { tipo: "equipamento", nome: "Munição 9mm", bonus: "0", espacos: "0.5" } }
        ];
        base.refugio.pnjs = [
            { id: gerarId("pnj"), nome: "Hershel Greene", idade: "62", ocupacao: "Veterinário", vidaAtual: 3, talentos: "Medicina", descricao: "Dono da fazenda, firme e protetor.", foto: "", visibilidade: "todos", vinculoRefugio: "principal", emCena: true, postura: "cooperativo", statusSituacao: "normal" }
        ];

        const pj1 = criarPersonagemVazio("Rick Grimes", { tipoPersonagem: "pj", visibilidade: "todos", vinculoRefugio: "principal" });
        pj1.identificacao.arquetipo = "oficial";
        pj1.atributos = { vigor: 3, agilidade: 3, perspicacia: 4, empatia: 3 };
        pj1.pericias = { forca: 1, "combate-proximo": 1, tolerancia: 1, mobilidade: 1, "combate-distancia": 2, furtividade: 0, reconhecimento: 2, sobrevivencia: 1, tecnologia: 0, lideranca: 2, manipulacao: 1, medicina: 0 };
        pj1.relacionamentos.pjAncora = "Glenn Rhee";
        pj1.relacionamentos.pnjAncora = "Hershel Greene";
        pj1.tagsTemporarias = ["De vigia"];
        pj1.armas[0] = { id: gerarId("inv"), nome: "Revólver .357", dano: "2", bonus: "+1", alcance: "Longe", espacos: "1", municao: 6 };
        pj1.equipamentos[0] = { id: gerarId("inv"), origem: "", nome: "Munição .357 Magnum", bonus: "0", espacos: "0.5", quantidade: 2 };
        pj1.equipamentos[1] = { id: gerarId("inv"), origem: "", nome: "Mapa da Virgínia", bonus: "0", espacos: "0", quantidade: 1 };

        const pj2 = criarPersonagemVazio("Michonne", { tipoPersonagem: "pj", visibilidade: "todos", vinculoRefugio: "principal" });
        pj2.identificacao.arquetipo = "militar";
        pj2.atributos = { vigor: 3, agilidade: 4, perspicacia: 3, empatia: 2 };
        pj2.pericias = { forca: 1, "combate-proximo": 3, tolerancia: 1, mobilidade: 2, "combate-distancia": 0, furtividade: 2, reconhecimento: 1, sobrevivencia: 2, tecnologia: 0, lideranca: 0, manipulacao: 0, medicina: 0 };
        pj2.relacionamentos.pjAncora = "Rick Grimes";
        pj2.armas[0] = { id: gerarId("inv"), nome: "Katana", dano: "3", bonus: "+2", alcance: "Curto", espacos: "1", municao: 0 };
        pj2.vida.atual = 2;

        const pj3 = criarPersonagemVazio("Glenn Rhee", { tipoPersonagem: "pj", visibilidade: "todos", vinculoRefugio: "principal" });
        pj3.identificacao.arquetipo = "fora-da-lei";
        pj3.atributos = { vigor: 2, agilidade: 4, perspicacia: 4, empatia: 3 };
        pj3.pericias = { forca: 0, "combate-proximo": 1, tolerancia: 1, mobilidade: 2, "combate-distancia": 1, furtividade: 2, reconhecimento: 2, sobrevivencia: 1, tecnologia: 1, lideranca: 0, manipulacao: 1, medicina: 0 };
        pj3.relacionamentos.pjAncora = "Rick Grimes";
        pj3.armas[0] = { id: gerarId("inv"), nome: "Pistola", dano: "2", bonus: "+1", alcance: "Perto", espacos: "1", municao: 5 };
        pj3.equipamentos[0] = { id: gerarId("inv"), origem: "", nome: "Munição 9mm", bonus: "0", espacos: "0.5", quantidade: 2 };
        pj3.veiculos = [{ id: gerarId("inv"), nome: "Ford F-150", bonus: "Cabine dupla", espacos: "0", observacoes: "Estacionada no celeiro." }];

        base.personagens = [pj1, pj2, pj3];
        base.frotaVeiculos = [{
            id: gerarId("vei"),
            nome: "Ford F-150",
            tipoCombustivel: "Gasolina",
            combustivelAtual: 4,
            combustivelMax: 6,
            integridade: 4,
            integridadeMax: 4,
            pecas: [{ id: gerarId("peca"), nome: "Bateria automotiva", estado: "ok" }, { id: gerarId("peca"), nome: "Radiador", estado: "danificada" }],
            ocupantesIds: [pj1.id, pj3.id],
            carga: [{ id: gerarId("crg"), nome: "Galão de reserva", quantidade: 1 }],
            local: "Refúgio",
            notas: "Veículo principal de expedição."
        }];
        base.viagens.registros = [{
            id: gerarId("reg"),
            mapa: "virginia",
            coordenada: "F6",
            dia: 1,
            local: "Fazenda Greene",
            terreno: "Campo / Fazenda",
            ameaca: "2",
            descricao: "Base estabelecida com acesso a água de poço e celeiro amplo.",
            visibilidade: "todos"
        }];
        base.historicoSessao = [
            { id: gerarId("log"), timestamp: Date.now() - 3600000, hora: "17:00", dia: 4, categoria: "viagem", autor: "Mestre", texto: "Grupo retornou da rodovia com suprimentos antes do anoitecer.", destaque: true, visibilidade: "todos" }
        ];
        base.cronicaNotasPorDia = { 4: "Tensão crescente ao redor da cerca norte." };
        return normalizarCampanha(base);
    }

    function criarSlug(nome) {
        return String(nome || "campanha")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "campanha";
    }

    function baixarJSON(obj, nomeArquivo) {
        const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nomeArquivo;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function coletarUrlsUploadsCampanha(obj) {
        const urls = new Set();
        const rx = /\/uploads\/(cenarios|pnjs|audio|itens)\/([a-zA-Z0-9._-]+)/g;
        const visitados = new WeakSet();
        const visitar = (val) => {
            if (typeof val === "string") {
                let m;
                rx.lastIndex = 0;
                while ((m = rx.exec(val)) !== null) {
                    urls.add(`/uploads/${m[1]}/${m[2]}`);
                }
                return;
            }
            if (!val || typeof val !== "object" || visitados.has(val)) return;
            visitados.add(val);
            if (Array.isArray(val)) {
                for (let i = 0; i < val.length; i++) visitar(val[i]);
            } else {
                for (const k of Object.keys(val)) visitar(val[k]);
            }
        };
        if (obj) visitar(obj);
        return Array.from(urls);
    }

    function substituirUrlsCampanha(obj, mapa) {
        const chaves = Object.keys(mapa || {});
        if (chaves.length === 0) return obj;
        const rx = /\/uploads\/(cenarios|pnjs|audio|itens)\/([a-zA-Z0-9._-]+)/g;
        const transformar = (val) => {
            if (typeof val === "string") {
                if (!val.includes("/uploads/")) return val;
                return val.replace(rx, (match) => (Object.prototype.hasOwnProperty.call(mapa, match) ? mapa[match] : match));
            }
            if (!val || typeof val !== "object") return val;
            if (Array.isArray(val)) return val.map(transformar);
            const out = {};
            for (const k of Object.keys(val)) {
                out[k] = transformar(val[k]);
            }
            return out;
        };
        return transformar(obj);
    }

    function blobParaDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Falha ao ler mídia."));
            reader.readAsDataURL(blob);
        });
    }

    async function dataUrlParaBlob(dataUrl) {
        const resp = await fetch(dataUrl);
        return await resp.blob();
    }

    async function empacotarMidiasParaExportacao(campanha, { maxBytesPorMidia = 10 * 1024 * 1024 } = {}) {
        const urls = coletarUrlsUploadsCampanha(campanha);
        const pacote = JSON.parse(JSON.stringify(campanha));
        if (urls.length === 0 || !window.location?.protocol?.startsWith("http")) {
            return { pacote, totalMidias: 0, falhas: 0 };
        }
        const midias = {};
        let totalMidias = 0;
        let falhas = 0;
        for (const url of urls) {
            const m = url.match(/^\/uploads\/(cenarios|pnjs|audio|itens)\/([a-zA-Z0-9._-]+)$/);
            if (!m) continue;
            try {
                const resp = await fetch(url, { cache: "no-store" });
                if (!resp.ok) { falhas++; continue; }
                const blob = await resp.blob();
                if (blob.size > maxBytesPorMidia) { falhas++; continue; }
                const dataUrl = await blobParaDataUrl(blob);
                midias[url] = { categoria: m[1], nome: m[2], mime: blob.type || "application/octet-stream", dataUrl };
                totalMidias++;
            } catch (_e) {
                falhas++;
            }
        }
        if (totalMidias > 0) {
            pacote.versaoPacotePortatil = 1;
            pacote._midiasEmbutidas = midias;
        }
        return { pacote, totalMidias, falhas };
    }

    async function desempacotarMidiasNaImportacao(parsed) {
        const midias = parsed?._midiasEmbutidas;
        if (!midias || typeof midias !== "object") {
            return { objeto: parsed, restauradasLan: 0, embutidasOffline: 0 };
        }
        const ehHttp = Boolean(window.location?.protocol?.startsWith("http"));
        const token = window.TWDCampanha?.lanWs?.obterUploadToken?.() || "";
        const mapa = {};
        let restauradasLan = 0;
        let embutidasOffline = 0;

        for (const [urlAntiga, entry] of Object.entries(midias)) {
            if (!entry || typeof entry.dataUrl !== "string" || !entry.dataUrl.startsWith("data:")) continue;
            let novaUrl = "";
            if (ehHttp) {
                try {
                    const blob = await dataUrlParaBlob(entry.dataUrl);
                    const cat = ["cenarios", "pnjs", "audio", "itens"].includes(entry.categoria) ? entry.categoria : "cenarios";
                    const nome = encodeURIComponent(String(entry.nome || "midia.png"));
                    const headers = { "Content-Type": entry.mime || blob.type || "application/octet-stream" };
                    if (token) headers["x-twd-gm-token"] = token;
                    const resp = await fetch(`/api/upload?categoria=${cat}&nome=${nome}`, {
                        method: "POST",
                        headers,
                        body: blob
                    });
                    if (resp.ok) {
                        const data = await resp.json();
                        if (data?.ok && data.url) {
                            novaUrl = data.url;
                            restauradasLan++;
                        }
                    }
                } catch (_e) { /* fallback para dataUrl */ }
            }
            if (!novaUrl) {
                novaUrl = entry.dataUrl;
                embutidasOffline++;
            }
            mapa[urlAntiga] = novaUrl;
        }

        const copia = { ...parsed };
        delete copia._midiasEmbutidas;
        delete copia.versaoPacotePortatil;
        return {
            objeto: substituirUrlsCampanha(copia, mapa),
            restauradasLan,
            embutidasOffline
        };
    }

    const cacheMidiasWebRTC = new Map();

    async function resolverMidiasUploadParaWebRTC(payload, { maxBytesPorMidia = 450000 } = {}) {
        if (!payload || typeof payload !== "object" || !window.location?.protocol?.startsWith("http")) {
            return payload;
        }
        const urls = coletarUrlsUploadsCampanha(payload);
        if (urls.length === 0) return payload;
        const mapa = {};
        for (const url of urls) {
            if (cacheMidiasWebRTC.has(url)) {
                const cached = cacheMidiasWebRTC.get(url);
                if (cached) mapa[url] = cached;
                continue;
            }
            if (url.startsWith("/uploads/audio/")) {
                // Evita saturar DataChannel com áudios grandes
                cacheMidiasWebRTC.set(url, null);
                continue;
            }
            try {
                const resp = await fetch(url, { cache: "no-store" });
                if (!resp.ok) { cacheMidiasWebRTC.set(url, null); continue; }
                const blob = await resp.blob();
                if (blob.size > maxBytesPorMidia) { cacheMidiasWebRTC.set(url, null); continue; }
                const dataUrl = await blobParaDataUrl(blob);
                cacheMidiasWebRTC.set(url, dataUrl);
                mapa[url] = dataUrl;
            } catch (_e) {
                cacheMidiasWebRTC.set(url, null);
            }
        }
        return Object.keys(mapa).length > 0 ? substituirUrlsCampanha(payload, mapa) : payload;
    }

    async function exportarCampanhaJSON(campanha, { incluirMidias = true } = {}) {
        if (!incluirMidias) {
            baixarJSON(campanha, `campanha-twd-${criarSlug(campanha.nomeCampanha)}-dia${campanha.diaAtual}.json`);
            return { totalMidias: 0, falhas: 0 };
        }
        const res = await empacotarMidiasParaExportacao(campanha);
        baixarJSON(res.pacote, `campanha-twd-${criarSlug(campanha.nomeCampanha)}-dia${campanha.diaAtual}.json`);
        return { totalMidias: res.totalMidias, falhas: res.falhas };
    }

    function exportarPersonagemJSON(pj) {
        const nome = pj?.identificacao?.nome || "personagem";
        baixarJSON(pj, `ficha-twd-${criarSlug(nome)}.json`);
    }

    /**
     * Detecta automaticamente o tipo do arquivo JSON importado:
     * - Campanha completa (versaoCampanha: 1)
     * - Ficha de personagem individual (versao: 2) -> merge pelo id
     * - Pacote multi-fichas (versao: 2 com .fichas) -> merge pelo id
     * - Refúgio avulso (twd-rpg-refugio-v1)
     * - Registro de Viagem avulso (twd-rpg-registro-viagem-v1)
     */
    async function importarArquivoJSON(arquivo, campanhaAtual) {
        let parsed = JSON.parse(await arquivo.text());
        if (!parsed || typeof parsed !== "object") {
            throw new Error("Arquivo JSON inválido.");
        }

        let infoMidias = "";
        if (parsed._midiasEmbutidas && typeof parsed._midiasEmbutidas === "object") {
            const resMid = await desempacotarMidiasNaImportacao(parsed);
            parsed = resMid.objeto;
            const partes = [];
            if (resMid.restauradasLan > 0) partes.push(`${resMid.restauradasLan} mídia(s) restaurada(s) no servidor LAN`);
            if (resMid.embutidasOffline > 0) partes.push(`${resMid.embutidasOffline} mídia(s) embutida(s) offline`);
            if (partes.length > 0) infoMidias = ` (${partes.join(", ")})`;
        }

        // 1. Campanha completa
        if (parsed.versaoCampanha === 1 || (parsed.refugio && parsed.viagens && Array.isArray(parsed.personagens))) {
            return { tipo: "campanha", campanha: normalizarCampanha(parsed), mensagem: `Campanha completa importada${infoMidias}!` };
        }

        // 2. Pacote multi-fichas v2
        if (parsed.versao === 2 && parsed.fichas && typeof parsed.fichas === "object") {
            let novos = 0, atualizados = 0;
            Object.values(parsed.fichas).forEach(raw => {
                const pj = normalizarPersonagem(raw);
                const idx = campanhaAtual.personagens.findIndex(p => p.id === pj.id);
                if (idx >= 0) { campanhaAtual.personagens[idx] = pj; atualizados++; }
                else { campanhaAtual.personagens.push(pj); novos++; }
            });
            return { tipo: "personagens", campanha: campanhaAtual, mensagem: `Fichas: ${novos} nova(s), ${atualizados} atualizada(s).` };
        }

        // 3. Ficha individual v2
        if (parsed.versao === 2 && parsed.identificacao) {
            const pj = normalizarPersonagem(parsed);
            const idx = campanhaAtual.personagens.findIndex(p => p.id === pj.id);
            let acao = "adicionado";
            if (idx >= 0) {
                campanhaAtual.personagens[idx] = pj;
                acao = "atualizado";
            } else {
                campanhaAtual.personagens.push(pj);
            }
            return {
                tipo: "personagem",
                personagemId: pj.id,
                campanha: campanhaAtual,
                mensagem: `PJ "${pj.identificacao.nome || "Sem nome"}" ${acao}!`
            };
        }

        // 4. Refúgio avulso
        if (parsed.projetosAtuais && parsed.itensRefugio && parsed.identificacao) {
            const ref = campanhaAtual.refugio;
            ref.nome = parsed.identificacao.nome || ref.nome;
            ref.tipoLocal = parsed.identificacao.tipoRefugio || ref.tipoLocal;
            ref.capacidadeMaxima = parsed.identificacao.pessoasMaximo ?? ref.capacidadeMaxima;
            ref.nivelCapacidade = parsed.identificacao.nivelCapacidade ?? ref.nivelCapacidade;
            ref.nivelDefesa = parsed.identificacao.nivelDefesa ?? ref.nivelDefesa;
            ref.problemas = parsed.identificacao.problemas ?? ref.problemas;
            ref.notas = parsed.identificacao.notas ?? ref.notas;
            ref.limiteProjetos = parsed.limiteProjetos?.maximo ?? ref.limiteProjetos;
            ref.modoLimiteProjetos = parsed.limiteProjetos?.modo || ref.modoLimiteProjetos;
            ref.projetosAtuais = (parsed.projetosAtuais || []).map(p => ({
                id: p.id || gerarId("proj"),
                nome: p.nome || "",
                descricao: p.descricao || "",
                pessoas: p.pessoas || "",
                trabalhadoresIds: Array.isArray(p.trabalhadoresIds) ? p.trabalhadoresIds : [],
                trabalhadoresTexto: p.trabalhadores || "",
                prazoDias: parseInt(String(p.prazo || "0").match(/\d+/)?.[0] || "5", 10),
                diasRestantes: parseInt(String(p.prazo || "0").match(/\d+/)?.[0] || "5", 10)
            }));
            ref.projetosConcluidos = parsed.projetosConcluidos || [];
            if (parsed.itensRefugio.recursos) {
                ref.recursos = {
                    racoes: parseInt(parsed.itensRefugio.recursos.comida ?? parsed.itensRefugio.recursos.racoes, 10) || 0,
                    agua: parseInt(parsed.itensRefugio.recursos.agua, 10) || 0,
                    combustivel: parseInt(parsed.itensRefugio.recursos.combustivel, 10) || 0,
                    municao: parseInt(parsed.itensRefugio.recursos.municao, 10) || 0,
                    materiais: parseInt(parsed.itensRefugio.recursos.materiais, 10) || 0
                };
            }
            ref.itensRefugio = (parsed.itensRefugio.itens || []).map(it => ({ id: it.id || gerarId("item"), ...it }));
            if (Array.isArray(parsed.sobreviventes)) {
                ref.pnjs = parsed.sobreviventes.map(s => ({
                    id: s.id || gerarId("pnj"),
                    nome: s.nome || "",
                    idade: s.idade || "",
                    ocupacao: s.ocupacao || "",
                    vidaAtual: [0, 1, 2, 3].includes(Number(s.vidaAtual)) ? Number(s.vidaAtual) : 3,
                    talentos: s.talentos || "",
                    descricao: s.descricao || "",
                    foto: s.foto || ""
                }));
            }
            return { tipo: "refugio", campanha: campanhaAtual, mensagem: "Refúgio importado para a campanha!" };
        }

        // 5. Registro de viagem avulso
        if (parsed.mapas && (parsed.mapas.virginia || parsed.mapas.georgia)) {
            const novosRegs = [];
            ["virginia", "georgia"].forEach(mId => {
                const m = parsed.mapas[mId];
                if (!m) return;
                if (m.notas || m.anotacoes) campanhaAtual.viagens.notasPorMapa[mId] = m.anotacoes || m.notas;
                if (m.posicaoAtualCoord) campanhaAtual.viagens.posicaoPorMapa[mId] = m.posicaoAtualCoord;
                if (m.refugioCoord && mId === (parsed.mapaAtivo || "virginia")) {
                    campanhaAtual.refugio.coordenadaMapa = { mapa: mId, setor: m.refugioCoord };
                }
                (m.registros || []).forEach(r => novosRegs.push({ ...r, id: r.id || gerarId("reg"), mapa: mId }));
            });
            campanhaAtual.viagens.registros = novosRegs;
            campanhaAtual.viagens.mapaAtivo = parsed.mapaAtivo === "georgia" ? "georgia" : "virginia";
            campanhaAtual.viagens.anotacoesGerais = campanhaAtual.viagens.notasPorMapa[campanhaAtual.viagens.mapaAtivo] || "";
            campanhaAtual.viagens.posicaoAtual = campanhaAtual.viagens.posicaoPorMapa[campanhaAtual.viagens.mapaAtivo] || "F6";
            return { tipo: "viagem", campanha: campanhaAtual, mensagem: `Registro de viagem importado (${novosRegs.length} entradas)!` };
        }

        throw new Error("Formato JSON não reconhecido pela suíte TWD RPG.");
    }

    function normalizarVidaPersonagem(vidaRaw) {
        const atual = [0, 1, 2, 3].includes(Number(vidaRaw?.atual)) ? Number(vidaRaw.atual) : 3;
        const lesoesTexto = String(vidaRaw?.lesoes ?? "");
        let mortFlag = Boolean(vidaRaw?.morto);
        let ativas = [];
        const tabela = (typeof window !== "undefined" && window.TWD?.lesoesCriticas) ? window.TWD.lesoesCriticas : {};

        if (Array.isArray(vidaRaw?.lesoesAtivas)) {
            ativas = vidaRaw.lesoesAtivas.filter(l => l && typeof l === "object").map(l => {
                const cod = String(l.codigo || "").trim();
                const ref = tabela[cod] || {};
                const penStr = String(l.penalidade ?? ref.penalidade ?? "-1");
                const mPen = penStr.match(/-\s*(\d+)/);
                const penNum = Number.isFinite(Number(l.penalidadeNum)) ? Number(l.penalidadeNum) : (mPen ? -parseInt(mPen[1], 10) : 0);
                const naoPodeAgir = Boolean(l.naoPodeAgir) || cod === "56" || /n[aã]o\s+pode\s+agir/i.test(penStr);
                const morteImediata = Boolean(l.morteImediata) || ["63", "64", "65", "66"].includes(cod) || /morre/i.test(penStr);
                if (morteImediata) mortFlag = true;
                const limStr = String(l.limite ?? ref.limite ?? "—");
                const letalFlag = l.letal !== undefined ? Boolean(l.letal) : Boolean(ref.letal);
                const estimarLim = (s) => (/minuto/i.test(s) ? 10 : (/hora/i.test(s) ? 240 : (/dia/i.test(s) ? 2880 : 0)));
                const limMin = Number.isFinite(Number(l.minutosLimiteRestantes))
                    ? Math.max(0, Math.round(Number(l.minutosLimiteRestantes)))
                    : ((letalFlag && !l.estabilizada && !morteImediata) ? estimarLim(limStr) : 0);
                return {
                    id: l.id || gerarId("les"),
                    codigo: cod,
                    nome: String(l.nome || ref.nome || "Lesão Crítica"),
                    penalidade: penStr,
                    penalidadeNum: penNum,
                    naoPodeAgir,
                    morteImediata,
                    letal: letalFlag,
                    estabilizada: Boolean(l.estabilizada),
                    equipamento: String(l.equipamento ?? ref.equipamento ?? "—"),
                    limite: limStr,
                    minutosLimiteRestantes: limMin,
                    alertaFatalEmitido: Boolean(l.alertaFatalEmitido),
                    recuperacao: String(l.recuperacao ?? ref.recuperacao ?? "—"),
                    minutosRestantes: Math.max(0, Math.round(Number(l.minutosRestantes) || 0)),
                    aplicadaDia: Math.max(1, parseInt(l.aplicadaDia, 10) || 1),
                    aplicadaHoraMin: Number.isFinite(Number(l.aplicadaHoraMin)) ? Math.max(0, Math.min(1439, Math.floor(Number(l.aplicadaHoraMin)))) : 480
                };
            });
        } else if (lesoesTexto.trim()) {
            // Migração automática de lesões em texto legado "[d66 XX]"
            const re = /\[d66\s+(\d{2})\]\s*([^(\n]+)(?:\(([^)]*)\))?/gi;
            let m;
            while ((m = re.exec(lesoesTexto)) !== null) {
                const cod = m[1];
                const ref = tabela[cod] || {};
                const penStr = String(m[3] || ref.penalidade || "-1").trim();
                const mPen = penStr.match(/-\s*(\d+)/);
                const penNum = mPen ? -parseInt(mPen[1], 10) : 0;
                const rec = String(ref.recuperacao || "—");
                const minRec = /hora/i.test(rec) ? 360 : (/dia/i.test(rec) ? 4320 : (/semana/i.test(rec) ? 20160 : (/m[eê]s/i.test(rec) ? 86400 : 0)));
                const morteImediata = ["63", "64", "65", "66"].includes(cod) || /morre/i.test(penStr);
                if (morteImediata) mortFlag = true;
                ativas.push({
                    id: gerarId("les"),
                    codigo: cod,
                    nome: String(m[2] || ref.nome || "Lesão Crítica").trim(),
                    penalidade: penStr,
                    penalidadeNum: penNum,
                    naoPodeAgir: cod === "56" || /n[aã]o\s+pode\s+agir/i.test(penStr),
                    morteImediata,
                    letal: Boolean(ref.letal),
                    estabilizada: false,
                    equipamento: String(ref.equipamento || "—"),
                    limite: String(ref.limite || "—"),
                    minutosLimiteRestantes: (Boolean(ref.letal) && !morteImediata)
                        ? (/minuto/i.test(String(ref.limite || "")) ? 10 : (/hora/i.test(String(ref.limite || "")) ? 240 : (/dia/i.test(String(ref.limite || "")) ? 2880 : 0)))
                        : 0,
                    alertaFatalEmitido: false,
                    recuperacao: rec,
                    minutosRestantes: minRec,
                    aplicadaDia: 1,
                    aplicadaHoraMin: 480
                });
            }
        }
        return {
            atual,
            lesoes: lesoesTexto,
            lesoesAtivas: ativas,
            morto: mortFlag
        };
    }

    let arquivoAutoSaveHandle = null;
    let nomeArquivoAutoSave = "";
    let filaGravacaoArquivo = Promise.resolve();

    function salvarFallbackSincrono(campanha) {
        if (!campanha || typeof campanha !== "object") return false;
        try {
            campanha.atualizadoEm = new Date().toISOString();
            localStorage.setItem(CHAVE_FALLBACK, JSON.stringify(campanha));
            return true;
        } catch (_err) {
            return false;
        }
    }

    function suportaArquivoLocal() {
        return typeof window !== "undefined" && typeof window.showSaveFilePicker === "function";
    }

    function obterNomeArquivoVinculado() {
        return nomeArquivoAutoSave;
    }

    function desvincularArquivoAutoSave() {
        arquivoAutoSaveHandle = null;
        nomeArquivoAutoSave = "";
    }

    async function gravarNoArquivoVinculado(campanha) {
        if (!arquivoAutoSaveHandle || !campanha) return false;
        const json = JSON.stringify(campanha, null, 2);
        const executar = async () => {
            try {
                const writable = await arquivoAutoSaveHandle.createWritable();
                await writable.write(json);
                await writable.close();
                return true;
            } catch (err) {
                console.warn("Falha ao gravar no arquivo local vinculado:", err);
                return false;
            }
        };
        filaGravacaoArquivo = filaGravacaoArquivo.then(executar, executar);
        return filaGravacaoArquivo;
    }

    async function vincularArquivoAutoSave(campanha) {
        if (!suportaArquivoLocal()) {
            return { ok: false, erro: "Seu navegador não suporta gravação direta em arquivo (use Chrome ou Edge)." };
        }
        try {
            const nomeSug = `campanha-twd-${criarSlug(campanha?.nomeCampanha)}.json`;
            const handle = await window.showSaveFilePicker({
                suggestedName: nomeSug,
                types: [{ description: "Arquivo JSON da Campanha TWD", accept: { "application/json": [".json"] } }]
            });
            arquivoAutoSaveHandle = handle;
            nomeArquivoAutoSave = handle.name || nomeSug;
            const ok = await gravarNoArquivoVinculado(campanha);
            return { ok, nome: nomeArquivoAutoSave };
        } catch (err) {
            if (err && err.name === "AbortError") return { ok: false, cancelado: true };
            return { ok: false, erro: err?.message || "Erro ao vincular arquivo." };
        }
    }

    const CLIMAS_VALIDOS = ["limpo", "chuvisco", "chuva", "neblina", "anoitecer", "escuridao"];
    const LOOPS_LEGADOS_REMOVIDOS = new Set(["chuva", "vento", "tensao", "errantes"]);

    function normalizarAmbienciaSonora(raw) {
        const obj = raw && typeof raw === "object" ? raw : {};
        const faixasCustom = Array.isArray(obj.faixasCustom)
            ? obj.faixasCustom
                .filter(f => f && typeof f === "object" && typeof f.url === "string" && f.url.trim())
                .map(f => ({
                    id: typeof f.id === "string" && f.id.trim() ? f.id.trim() : gerarId("aud"),
                    nome: String(f.nome || "Som Personalizado").trim().slice(0, 48) || "Som Personalizado",
                    etiqueta: String(f.etiqueta || "Ambiente").trim().slice(0, 28) || "Ambiente",
                    tipo: f.tipo === "sfx" ? "sfx" : "loop",
                    acessoRapido: f.acessoRapido !== false,
                    url: String(f.url).trim()
                }))
            : [];

        const modoAudioMesa = ["centralizado", "segunda-tela", "todos"].includes(obj.modoAudioMesa) ? obj.modoAudioMesa : "centralizado";
        const loopsAtivos = [];
        const vistosLoop = new Set();

        if (Array.isArray(obj.loopsAtivos)) {
            for (const item of obj.loopsAtivos) {
                if (!item || typeof item !== "object" || loopsAtivos.length >= 4) continue;
                const refId = typeof item.faixaId === "string" ? item.faixaId.trim() : "";
                const refUrl = typeof item.url === "string" ? item.url.trim() : "";
                const faixa = faixasCustom.find(f => f.tipo === "loop" && ((refId && f.id === refId) || (refUrl && f.url === refUrl)));
                if (!faixa || vistosLoop.has(faixa.id)) continue;
                vistosLoop.add(faixa.id);
                const volRaw = Number(item.volume);
                const volume = Number.isFinite(volRaw) ? Math.max(0.05, Math.min(1, volRaw)) : 0.8;
                loopsAtivos.push({
                    faixaId: faixa.id,
                    url: faixa.url,
                    nome: faixa.nome,
                    volume
                });
            }
        } else {
            const loopRaw = typeof obj.loopAtivo === "string" ? obj.loopAtivo.trim() : "nenhum";
            if (loopRaw && loopRaw !== "nenhum" && !LOOPS_LEGADOS_REMOVIDOS.has(loopRaw) && obj.tocando) {
                const faixaEncontrada = faixasCustom.find(
                    f => f.tipo === "loop" && (f.id === loopRaw || f.url === loopRaw)
                );
                if (faixaEncontrada) {
                    loopsAtivos.push({
                        faixaId: faixaEncontrada.id,
                        url: faixaEncontrada.url,
                        nome: faixaEncontrada.nome,
                        volume: 0.85
                    });
                }
            }
        }

        const loopAtivo = loopsAtivos[0]?.faixaId || "nenhum";
        const loopAtivoUrl = loopsAtivos[0]?.url || "";
        const loopAtivoNome = loopsAtivos[0]?.nome || "";
        const tocando = loopsAtivos.length > 0;

        const efRaw = obj.ultimoEfeito;
        const ultimoEfeito = (efRaw && typeof efRaw === "object" && typeof efRaw.url === "string" && efRaw.url.trim())
            ? {
                id: typeof efRaw.id === "string" && efRaw.id.trim() ? efRaw.id.trim() : gerarId("sfx"),
                faixaId: typeof efRaw.faixaId === "string" ? efRaw.faixaId : "",
                nome: String(efRaw.nome || "Efeito").trim().slice(0, 48),
                url: efRaw.url.trim(),
                ts: Number(efRaw.ts) || Date.now()
            }
            : null;

        return {
            modoAudioMesa,
            loopsAtivos,
            loopAtivo,
            loopAtivoUrl,
            loopAtivoNome,
            tocando,
            ultimoEfeito,
            faixasCustom
        };
    }

    function normalizarPresetsCena(arr) {
        if (!Array.isArray(arr)) return [];
        return arr
            .filter(p => p && typeof p === "object" && String(p.nome || "").trim())
            .map(p => ({
                id: typeof p.id === "string" && p.id.trim() ? p.id.trim() : gerarId("pre"),
                nome: String(p.nome || "Preset de Cena").trim().slice(0, 48),
                clima: CLIMAS_VALIDOS.includes(p.clima) ? p.clima : "limpo",
                nivelAmeaca: (p.nivelAmeaca === null || p.nivelAmeaca === undefined || p.nivelAmeaca === "")
                    ? null
                    : Math.max(0, Math.min(6, parseInt(p.nivelAmeaca, 10) || 0)),
                setorChave: String(p.setorChave || ""),
                cenarioId: String(p.cenarioId || ""),
                imagemUrl: String(p.imagemUrl || ""),
                tituloCena: String(p.tituloCena || ""),
                subtituloCena: String(p.subtituloCena || ""),
                projetarSpotlight: p.projetarSpotlight !== false,
                loopsAtivos: Array.isArray(p.loopsAtivos)
                    ? p.loopsAtivos
                        .filter(l => l && typeof l.faixaId === "string" && l.faixaId.trim())
                        .slice(0, 4)
                        .map(l => ({
                            faixaId: l.faixaId.trim(),
                            volume: Number.isFinite(Number(l.volume)) ? Math.max(0.05, Math.min(1, Number(l.volume))) : 0.8
                        }))
                    : []
            }));
    }

    function normalizarNevoaGuerra(raw, refugio, viagens) {
        const obj = raw && typeof raw === "object" ? raw : {};
        const coordRe = /^[A-P]([1-9]|1[0-2])$/;
        const limparLista = (lista) => {
            if (!Array.isArray(lista)) return [];
            const out = new Set();
            lista.forEach(c => {
                const s = String(c || "").trim().toUpperCase();
                if (coordRe.test(s)) out.add(s);
            });
            return Array.from(out);
        };

        const refMapa = refugio?.coordenadaMapa?.mapa === "georgia" ? "georgia" : "virginia";
        const refSetor = String(refugio?.coordenadaMapa?.setor || "F6").trim().toUpperCase();
        const revVirg = limparLista(obj.setoresRevelados?.virginia);
        const revGeo = limparLista(obj.setoresRevelados?.georgia);

        if (!obj.setoresRevelados || typeof obj.setoresRevelados !== "object") {
            if (refMapa === "virginia" && coordRe.test(refSetor) && !revVirg.includes(refSetor)) revVirg.push(refSetor);
            if (refMapa === "georgia" && coordRe.test(refSetor) && !revGeo.includes(refSetor)) revGeo.push(refSetor);
            if (Array.isArray(viagens?.registros)) {
                viagens.registros.forEach(r => {
                    const c = String(r?.coordenada || "").trim().toUpperCase();
                    if (!coordRe.test(c)) return;
                    if (r?.mapa === "georgia") {
                        if (!revGeo.includes(c)) revGeo.push(c);
                    } else if (!revVirg.includes(c)) {
                        revVirg.push(c);
                    }
                });
            }
        } else {
            if (refMapa === "virginia" && coordRe.test(refSetor) && revVirg.length === 0) revVirg.push(refSetor);
            if (refMapa === "georgia" && coordRe.test(refSetor) && revGeo.length === 0) revGeo.push(refSetor);
        }

        const compartilhamentosAtivos = Array.isArray(obj.compartilhamentosAtivos)
            ? obj.compartilhamentosAtivos
                .filter(c => c && typeof c === "object" && c.paraPjId)
                .map(c => ({
                    id: typeof c.id === "string" && c.id.trim() ? c.id.trim() : gerarId("mcomp"),
                    dePjId: String(c.dePjId || ""),
                    deNome: String(c.deNome || "Mestre").slice(0, 48),
                    paraPjId: String(c.paraPjId || ""),
                    paraNome: String(c.paraNome || "PJ").slice(0, 48),
                    mapa: ["virginia", "georgia", "todos"].includes(c.mapa) ? c.mapa : "todos",
                    origem: c.origem === "mestre" ? "mestre" : "jogador",
                    criadoEm: Number(c.criadoEm) || Date.now()
                }))
            : [];

        const pedidosCompartilhamento = Array.isArray(obj.pedidosCompartilhamento)
            ? obj.pedidosCompartilhamento
                .filter(p => p && typeof p === "object" && p.dePjId && p.paraPjId)
                .map(p => ({
                    id: typeof p.id === "string" && p.id.trim() ? p.id.trim() : gerarId("mped"),
                    dePjId: String(p.dePjId || ""),
                    deNome: String(p.deNome || "PJ").slice(0, 48),
                    paraPjId: String(p.paraPjId || ""),
                    paraNome: String(p.paraNome || "PJ").slice(0, 48),
                    mapa: ["virginia", "georgia", "todos"].includes(p.mapa) ? p.mapa : "virginia",
                    ts: Number(p.ts) || Date.now()
                }))
            : [];

        return {
            ativa: Boolean(obj.ativa),
            modoCompartilhamento: ["proximidade", "aprovacao", "mestre"].includes(obj.modoCompartilhamento)
                ? obj.modoCompartilhamento
                : "aprovacao",
            mapaNaBase: Boolean(obj.mapaNaBase),
            setoresRevelados: {
                virginia: revVirg,
                georgia: revGeo
            },
            compartilhamentosAtivos,
            pedidosCompartilhamento
        };
    }

    function normalizarCenariosSetores(obj) {
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
        const out = {};
        const tiposValidos = ["saida", "errantes", "suprimentos", "perigo", "veiculo", "pdi"];
        for (const [chave, lista] of Object.entries(obj)) {
            if (!Array.isArray(lista)) continue;
            out[String(chave)] = lista.filter(c => c && typeof c === "object" && c.url).map(c => ({
                id: c.id || gerarId("cen"),
                titulo: String(c.titulo || "Cenário"),
                url: String(c.url || ""),
                visibilidade: c.visibilidade === "todos" ? "todos" : "mestre",
                clima: CLIMAS_VALIDOS.includes(c.clima) ? c.clima : "limpo",
                criadoEm: c.criadoEm || Date.now(),
                pinos: Array.isArray(c.pinos) ? c.pinos.filter(p => p && typeof p === "object").map(p => ({
                    id: p.id || gerarId("pin"),
                    x: Math.max(0, Math.min(100, Number(p.x) || 50)),
                    y: Math.max(0, Math.min(100, Number(p.y) || 50)),
                    tipo: tiposValidos.includes(p.tipo) ? p.tipo : "pdi",
                    titulo: String(p.titulo || "Ponto"),
                    descricao: String(p.descricao || ""),
                    visibilidade: p.visibilidade === "todos" ? "todos" : "mestre"
                })) : []
            }));
        }
        return out;
    }

    function normalizarIconesPersonalizados(v) {
        if (!v || typeof v !== "object" || Array.isArray(v)) return {};
        const out = {};
        const chaveRe = /^[a-z0-9-]{2,40}$/;
        const imgRe = /^data:image\/(png|webp|jpeg|gif);base64,/;
        let count = 0;
        for (const [k, val] of Object.entries(v)) {
            if (count >= 40) break;
            if (!chaveRe.test(k)) continue;
            if (typeof val !== "string" || val.length > 200000) continue;
            if (!imgRe.test(val)) continue;
            out[k] = val;
            count++;
        }
        return out;
    }

    async function limparTodoCacheNavegador({ marcarEpoca = true } = {}) {
        desvincularArquivoAutoSave();
        await inicializar();
        if (dbInstancia) {
            await new Promise((resolve) => {
                try {
                    const tx = dbInstancia.transaction([STORE_CAMPANHAS, STORE_META], "readwrite");
                    tx.objectStore(STORE_CAMPANHAS).clear();
                    tx.objectStore(STORE_META).clear();
                    tx.oncomplete = () => resolve(true);
                    tx.onerror = () => resolve(false);
                    tx.onabort = () => resolve(false);
                } catch (_err) {
                    resolve(false);
                }
            });
        }
        try {
            if (typeof localStorage !== "undefined") {
                const remover = [];
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith("twd-") && (!marcarEpoca || k !== CHAVE_EPOCA_LIMPEZA)) {
                        remover.push(k);
                    }
                }
                remover.forEach(k => localStorage.removeItem(k));
                if (marcarEpoca) localStorage.setItem(CHAVE_EPOCA_LIMPEZA, EPOCA_LIMPEZA_ATUAL);
            }
        } catch (_err) { /* ignore */ }
        try {
            if (typeof sessionStorage !== "undefined") {
                const removerSess = [];
                for (let i = 0; i < sessionStorage.length; i++) {
                    const k = sessionStorage.key(i);
                    if (k && k.startsWith("twd-")) removerSess.push(k);
                }
                removerSess.forEach(k => sessionStorage.removeItem(k));
            }
        } catch (_err) { /* ignore */ }
        return true;
    }

    async function garantirEpocaLimpa() {
        try {
            if (typeof localStorage !== "undefined" && localStorage.getItem(CHAVE_EPOCA_LIMPEZA) === EPOCA_LIMPEZA_ATUAL) {
                return false;
            }
        } catch (_err) {
            return false;
        }
        await limparTodoCacheNavegador({ marcarEpoca: true });
        return true;
    }

    ns.db = {
        gerarId,
        criarPersonagemVazio,
        normalizarPersonagem,
        criarRefugioExternoVazio,
        normalizarRefugioExterno,
        criarCampanhaPadrao,
        normalizarCampanha,
        inicializar,
        salvarCampanha,
        salvarFallbackSincrono,
        limparTodoCacheNavegador,
        garantirEpocaLimpa,
        suportaArquivoLocal,
        vincularArquivoAutoSave,
        desvincularArquivoAutoSave,
        obterNomeArquivoVinculado,
        gravarNoArquivoVinculado,
        carregarCampanhaAtiva,
        carregarCampanhaPorId,
        listarCampanhas,
        excluirCampanha,
        duplicarCampanha,
        criarCampanhaDemonstracao,
        exportarCampanhaJSON,
        exportarPersonagemJSON,
        importarArquivoJSON,
        coletarUrlsUploadsCampanha,
        substituirUrlsCampanha,
        empacotarMidiasParaExportacao,
        desempacotarMidiasNaImportacao,
        resolverMidiasUploadParaWebRTC
    };

})(window.TWDCampanha);
