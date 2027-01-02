/* =====================================
   MÓDULO DE MAPA E VIAGENS — SUÍTE TWD RPG
   Pins integrados (Refúgio, Postos Avançados, Estoques Externos),
   Distância estimada em km, Grupo de Expedição e Painel de Rolagens
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const vData = window.TWDViagem || {};
    const COLUNAS = vData.COLUNAS || [];
    const LINHAS = vData.LINHAS || [];
    const TERRENOS = vData.TERRENOS || [];
    const NIVEIS_AMEACA = vData.NIVEIS_AMEACA || {};
    const MAPAS = vData.MAPAS || {};
    const obterCentroSetor = vData.obterCentroSetor;
    const calcularDistanciaKm = vData.calcularDistanciaKm;
    const ESTADOS_VIDA = window.TWDRefugio?.ESTADOS_VIDA || { 3: "Ileso", 2: "Machucado", 1: "Surrado", 0: "Incapacitado" };

    let coordSelecionada = null;
    let editandoRegId = null;
    let sugestaoLocal = "";
    let zoomAtual = 1;

    const getCamp = () => ns.app.obterCampanha();
    const getCampMestre = () => ns.app.obterCampanhaMestreCompleta ? ns.app.obterCampanhaMestreCompleta() : ns.app.obterCampanha();
    const mapaAtivoId = () => getCamp().viagens.mapaAtivo || "virginia";
    const metaMapa = () => {
        const camp = getCamp();
        const mId = mapaAtivoId();
        if (MAPAS[mId]) return MAPAS[mId];
        const mc = (camp?.viagens?.mapasCustomizados || []).find(x => x && x.id === mId);
        if (mc) {
            const cols = Math.max(4, Math.min(26, parseInt(mc.colunas, 10) || 12));
            const lins = Math.max(4, Math.min(20, parseInt(mc.linhas, 10) || 10));
            return {
                id: mc.id,
                nome: mc.nome || "Mapa Customizado",
                arquivo: mc.imagemUrl,
                margens: { top: 0, right: 0, bottom: 0, left: 0 },
                pesosColunas: Array(cols).fill(1),
                pesosLinhas: Array(lins).fill(1),
                colunasLista: Array.from({ length: cols }, (_, i) => String.fromCharCode(65 + i)),
                linhasLista: Array.from({ length: lins }, (_, i) => i + 1),
                escalaTexto: mc.escalaTexto || "",
                locais: {},
                custom: true
            };
        }
        return MAPAS.virginia;
    };

    function garantirNevoa(camp) {
        if (!camp || !camp.viagens) return null;
        if (!camp.viagens.nevoaGuerra || typeof camp.viagens.nevoaGuerra !== "object") {
            camp.viagens.nevoaGuerra = {
                ativa: false,
                modoCompartilhamento: "aprovacao",
                mapaNaBase: false,
                setoresRevelados: { virginia: ["F6"], georgia: ["C12"] },
                compartilhamentosAtivos: [],
                pedidosCompartilhamento: []
            };
        }
        const nv = camp.viagens.nevoaGuerra;
        if (!nv.setoresRevelados || typeof nv.setoresRevelados !== "object") {
            nv.setoresRevelados = { virginia: [], georgia: [] };
        }
        if (!Array.isArray(nv.setoresRevelados.virginia)) nv.setoresRevelados.virginia = [];
        if (!Array.isArray(nv.setoresRevelados.georgia)) nv.setoresRevelados.georgia = [];
        if (!Array.isArray(nv.compartilhamentosAtivos)) nv.compartilhamentosAtivos = [];
        if (!Array.isArray(nv.pedidosCompartilhamento)) nv.pedidosCompartilhamento = [];
        return nv;
    }

    function obterVisaoMapaAtual() {
        const camp = getCamp();
        const mId = mapaAtivoId();
        const ehMestre = ns.permissions.ehMestre();
        const nv = camp?.viagens?.nevoaGuerra;
        const nevoaAtiva = Boolean(nv && nv.ativa);

        if (ehMestre) {
            const setRev = new Set(ns.permissions.obterSetoresReveladosMapa(camp, mId));
            return {
                nevoaAtiva,
                podeVerImagemMapa: true,
                temMapaFisico: false,
                temMapaCompartilhado: false,
                compartilhadoPor: "",
                temMapaNaBase: false,
                setoresRevelados: setRev
            };
        }

        const pjId = ns.permissions.obterSessao().pjVinculadoId || "";
        const pre = camp?.viagens?._visaoJogador?.[mId];
        const info = pre && typeof pre === "object"
            ? pre
            : ns.permissions.avaliarAcessoMapaJogador(camp, pjId, mId);
        return {
            ...info,
            setoresRevelados: new Set(Array.isArray(info.setoresRevelados) ? info.setoresRevelados : [])
        };
    }

    function revelarSetorNoMapa(mId, coord, { emitir = false } = {}) {
        const cM = getCampMestre();
        if (!cM) return false;
        const nv = garantirNevoa(cM);
        const c = String(coord || "").trim().toUpperCase();
        if (!nv || !/^[A-P]([1-9]|1[0-2])$/.test(c)) return false;
        const mp = mId === "georgia" ? "georgia" : "virginia";
        if (!nv.setoresRevelados[mp].includes(c)) {
            nv.setoresRevelados[mp].push(c);
            if (emitir) emitirViagens("nevoaGuerra");
            return true;
        }
        return false;
    }

    function dispararEventoMapaCliente(acao, dados) {
        const enviouRede = ns.syncManager?.enviarEventoCliente?.(acao, dados);
        if (enviouRede) return;
        // Fallback para pré-visualização Solo
        const cM = getCampMestre();
        if (!cM) return;
        const sess = ns.permissions.obterSessao();
        const res = ns.permissions.processarEventoClienteNoHost(cM, acao, dados, sess);
        if (res?.notice) ns.app.definirStatus(res.notice);
        if (res?.sincronizar) {
            ns.app.agendarSalvamento();
            ns.app.renderizarTudo();
        }
    }

    function emitirNevoaEAtualizar(campM) {
        const cM = campM || getCampMestre();
        if (!cM) return;
        ns.app.emitirPatch("viagens", "", "nevoaGuerra", cM.viagens.nevoaGuerra);
        ns.app.agendarSalvamento();
        ns.syncManager?.transmitirFullSync?.(cM);
        renderizar();
    }

    function classeSeveridade(n) {
        const v = parseInt(n, 10) || 0;
        if (v <= 1) return "baixa";
        if (v <= 3) return "media";
        if (v <= 5) return "alta";
        return "critica";
    }

    const CHAVES_ICONE_MARCADOR = {
        faccao: "mapa-faccao",
        emboscada: "mapa-emboscada",
        pdi: "mapa-pdi",
        outro: "mapa-outro"
    };

    const chaveIconeMarcador = (cat) => CHAVES_ICONE_MARCADOR[cat] || "mapa-outro";
    const chaveIconeAlinhamento = (al) => al === "aliado" ? "mapa-aliado" : (al === "inimigo" ? "mapa-inimigo" : "mapa-neutro");

    const NOMES_CATEGORIA_MARCADOR = {
        faccao: "Facção",
        emboscada: "Emboscada",
        pdi: "Ponto de Interesse",
        outro: "Outro"
    };

    function obterMarcadoresDoMapa(mapaId) {
        const ehMestre = ns.permissions.ehMestre();
        const mapa = new Map();
        const lista = getCamp().viagens.marcadoresMapa || [];
        lista.forEach(mk => {
            if (mk.mapa !== mapaId) return;
            if (!ehMestre && mk.visibilidade === "mestre") return;
            const c = String(mk.coordenada || "").toUpperCase();
            if (!c) return;
            if (!mapa.has(c)) mapa.set(c, []);
            mapa.get(c).push(mk);
        });
        return mapa;
    }

    function obterEstoquesExternosDoMapa(mapaId) {
        const mapa = new Map();
        const camp = getCamp();
        camp.personagens.forEach(pj => {
            (pj.inventario?.armazenados || []).forEach(it => {
                if (!it.nome?.trim() || !it.coordenadaMapa?.trim()) return;
                const raw = it.coordenadaMapa.trim();
                let m = mapaId;
                let s = raw.toUpperCase();
                if (raw.includes(":")) {
                    const [mPart, sPart] = raw.split(":");
                    m = mPart.trim().toLowerCase() === "georgia" ? "georgia" : "virginia";
                    s = (sPart || "").trim().toUpperCase();
                } else if (m !== camp.viagens.mapaAtivo) {
                    return;
                }
                if (m !== mapaId || !/^[A-P]([1-9]|1[0-2])$/.test(s)) return;
                if (!mapa.has(s)) mapa.set(s, []);
                mapa.get(s).push(`${it.nome} (${pj.identificacao.nome || "PJ"})`);
            });
        });
        return mapa;
    }

    function obterRefugiosExternosDoMapa(mapaId) {
        const mapa = new Map();
        if (!ns.permissions.ehMestre()) return mapa;
        (getCamp().refugiosExternos || []).forEach(r => {
            if (!r || r.coordenadaMapa?.mapa !== mapaId) return;
            const s = String(r.coordenadaMapa.setor || "").toUpperCase();
            if (!s) return;
            if (!mapa.has(s)) mapa.set(s, []);
            mapa.get(s).push(r);
        });
        return mapa;
    }

    function obterPostosAvancadosDoMapa(mapaId) {
        const mapa = new Map();
        getCamp().refugio.projetosConcluidos.forEach(p => {
            if (!p.setorMapa) return;
            const pm = p.mapa || getCamp().viagens.mapaAtivo;
            if (pm !== mapaId) return;
            const s = p.setorMapa.toUpperCase();
            if (!mapa.has(s)) mapa.set(s, []);
            mapa.get(s).push(p.nome);
        });
        return mapa;
    }

    function popularSelectsFixos() {
        const col = document.getElementById("via-col");
        const lin = document.getElementById("via-lin");
        const ter = document.getElementById("via-terreno");
        const fTer = document.getElementById("via-filtro-terreno");
        const am = document.getElementById("via-ameaca");

        col.innerHTML = "";
        COLUNAS.forEach(c => { const o = document.createElement("option"); o.value = c; o.textContent = c; col.appendChild(o); });
        lin.innerHTML = "";
        LINHAS.forEach(l => { const o = document.createElement("option"); o.value = String(l); o.textContent = String(l); lin.appendChild(o); });
        ter.innerHTML = "";
        if (fTer) fTer.innerHTML = '<option value="">Todos os terrenos</option>';
        TERRENOS.forEach(t => {
            const o = document.createElement("option"); o.value = t; o.textContent = t; ter.appendChild(o);
            if (fTer) { const fo = document.createElement("option"); fo.value = t; fo.textContent = t; fTer.appendChild(fo); }
        });
        am.innerHTML = "";
        Object.entries(NIVEIS_AMEACA).forEach(([k, info]) => {
            const o = document.createElement("option"); o.value = k; o.textContent = info.rotulo; am.appendChild(o);
        });
        col.value = "F"; lin.value = "6";
    }

    function aplicarGeometria() {
        const meta = metaMapa();
        const img = document.getElementById("via-mapa-imagem");
        img.src = meta.arquivo;
        img.alt = `Mapa oficial ${meta.nome}`;
        document.getElementById("via-mapa-impressao").textContent = meta.nome;

        const ov = document.getElementById("via-overlay-area");
        ov.style.setProperty("--margem-top", `${meta.margens.top}%`);
        ov.style.setProperty("--margem-right", `${meta.margens.right}%`);
        ov.style.setProperty("--margem-bottom", `${meta.margens.bottom}%`);
        ov.style.setProperty("--margem-left", `${meta.margens.left}%`);

        const grade = document.getElementById("via-mapa-grade");
        grade.style.setProperty("--grade-colunas", meta.pesosColunas.map(p => `${p}fr`).join(" "));
        grade.style.setProperty("--grade-linhas", meta.pesosLinhas.map(p => `${p}fr`).join(" "));
    }

    let sigGradeAtual = "";

    function construirGrade() {
        const grade = document.getElementById("via-mapa-grade");
        const meta = metaMapa();
        const cols = meta.colunasLista || COLUNAS;
        const lins = meta.linhasLista || LINHAS;
        const sig = `${cols.join("")}|${lins.length}`;
        if (sig === sigGradeAtual && grade.children.length > 0) return;
        sigGradeAtual = sig;
        grade.innerHTML = "";
        lins.forEach(l => {
            cols.forEach(c => {
                const coord = `${c}${l}`;
                const cel = document.createElement("div");
                cel.className = "setor-celula";
                cel.dataset.coord = coord;
                cel.setAttribute("role", "gridcell");
                cel.setAttribute("tabindex", "0");
                cel.addEventListener("mouseenter", e => {
                    if (window.matchMedia && !window.matchMedia("(hover: hover)").matches) return;
                    exibirTooltip(coord, e);
                });
                cel.addEventListener("mousemove", e => {
                    if (window.matchMedia && !window.matchMedia("(hover: hover)").matches) return;
                    posicionarTooltip(e);
                });
                cel.addEventListener("mouseleave", () => { document.getElementById("via-tooltip").hidden = true; });
                cel.addEventListener("click", () => selecionarSetor(coord, { preencherForm: true }));
                grade.appendChild(cel);
            });
        });
    }

    function textoDistancias(coord) {
        const camp = getCamp();
        const mId = mapaAtivoId();
        const partes = [];
        if (camp.refugio.coordenadaMapa?.mapa === mId && camp.refugio.coordenadaMapa?.setor) {
            const dRef = calcularDistanciaKm(mId, camp.refugio.coordenadaMapa.setor, coord);
            if (dRef !== null && dRef > 0) partes.push(`~${dRef} km do Refúgio`);
        }
        const posAtual = camp.viagens.posicaoPorMapa?.[mId] || camp.viagens.posicaoAtual;
        if (posAtual && posAtual !== coord) {
            const dPos = calcularDistanciaKm(mId, posAtual, coord);
            if (dPos !== null && dPos > 0) partes.push(`~${dPos} km da Posição Atual`);
        }
        return partes.join(" • ");
    }

    function exibirTooltip(coord, ev) {
        const tt = document.getElementById("via-tooltip");
        const camp = getCamp();
        const mId = mapaAtivoId();
        const ehMestre = ns.permissions.ehMestre();
        const visao = obterVisaoMapaAtual();
        if (!ehMestre && visao.nevoaAtiva && !visao.podeVerImagemMapa && !visao.setoresRevelados.has(coord)) {
            tt.innerHTML = "<strong>Setor Desconhecido</strong><div>Névoa de Guerra — leve um Mapa no inventário ou peça para um colega mostrar o dele.</div>";
            tt.hidden = false;
            posicionarTooltip(ev);
            return;
        }
        const local = metaMapa().locais[coord];
        const regs = camp.viagens.registros.filter(r => r.mapa === mId && r.coordenada === coord && (ehMestre || !visao.nevoaAtiva || visao.setoresRevelados.has(coord)));
        const estoques = obterEstoquesExternosDoMapa(mId).get(coord) || [];
        const postos = obterPostosAvancadosDoMapa(mId).get(coord) || [];
        const marcadores = obterMarcadoresDoMapa(mId).get(coord) || [];
        const refExt = obterRefugiosExternosDoMapa(mId).get(coord) || [];
        const dist = textoDistancias(coord);

        tt.innerHTML = "";
        const st = document.createElement("strong");
        st.textContent = local ? `${coord} — ${local.nome}` : `Setor ${coord}`;
        tt.appendChild(st);

        if (dist) {
            const d = document.createElement("div");
            d.textContent = dist;
            tt.appendChild(d);
        }
        if (camp.refugio.coordenadaMapa?.mapa === mId && camp.refugio.coordenadaMapa?.setor === coord) {
            const d = document.createElement("div");
            d.append(ns.icones.criar("mapa-refugio"), document.createTextNode(` Refúgio: ${camp.refugio.nome || "Base"}`));
            tt.appendChild(d);
        }
        if (postos.length) {
            const d = document.createElement("div");
            d.append(ns.icones.criar("mapa-posto"), document.createTextNode(` ${postos.join(", ")}`));
            tt.appendChild(d);
        }
        if (estoques.length) {
            const d = document.createElement("div");
            d.append(ns.icones.criar("mapa-estoque"), document.createTextNode(` Estoque: ${estoques.join(", ")}`));
            tt.appendChild(d);
        }
        marcadores.forEach(mk => {
            const d = document.createElement("div");
            const tag = mk.visibilidade === "mestre" ? " [CONFIDENCIAL]" : "";
            d.append(ns.icones.criar(chaveIconeMarcador(mk.categoria)), document.createTextNode(` ${mk.titulo || NOMES_CATEGORIA_MARCADOR[mk.categoria]}${tag}`));
            tt.appendChild(d);
        });
        refExt.forEach(r => {
            const d = document.createElement("div");
            d.append(ns.icones.criar(chaveIconeAlinhamento(r.alinhamento)), document.createTextNode(` ${r.nome || "Refúgio Externo"} (${r.alinhamento.toUpperCase()}) [SÓ MESTRE]`));
            tt.appendChild(d);
        });
        if (regs.length) {
            const u = regs[regs.length - 1];
            const d = document.createElement("div");
            d.textContent = `${regs.length} visita(s) • ${u.data || ""} | ${u.terreno} | Ameaça ${u.ameaca}`;
            tt.appendChild(d);
        }

        tt.hidden = false;
        posicionarTooltip(ev);
    }

    function posicionarTooltip(ev) {
        const tt = document.getElementById("via-tooltip");
        if (tt.hidden) return;
        let x = ev.clientX + 14;
        let y = ev.clientY + 14;
        const r = tt.getBoundingClientRect();
        if (x + r.width > window.innerWidth - 10) x = ev.clientX - r.width - 14;
        if (y + r.height > window.innerHeight - 10) y = ev.clientY - r.height - 14;
        tt.style.left = `${Math.max(6, x)}px`;
        tt.style.top = `${Math.max(6, y)}px`;
    }

    function desenharRotaSVG() {
        const svg = document.getElementById("via-rota-svg");
        svg.innerHTML = "";
        const camp = getCamp();
        if (!camp.viagens.mostrarRota) return;

        const mId = mapaAtivoId();
        const ehMestre = ns.permissions.ehMestre();
        const visao = obterVisaoMapaAtual();
        const pontos = [];
        let ultimo = null;
        camp.viagens.registros.filter(r => r.mapa === mId).forEach(r => {
            if (!r.coordenada || r.coordenada === ultimo) return;
            if (!ehMestre && visao.nevoaAtiva && !visao.setoresRevelados.has(String(r.coordenada).toUpperCase())) return;
            const c = obterCentroSetor(mId, r.coordenada);
            if (!c) return;
            pontos.push({ x: c.x * 10, y: c.y * 10, ordem: pontos.length + 1 });
            ultimo = r.coordenada;
        });
        if (!pontos.length) return;

        const NS = "http://www.w3.org/2000/svg";
        if (pontos.length >= 2) {
            const pts = pontos.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
            const halo = document.createElementNS(NS, "polyline");
            halo.setAttribute("points", pts);
            halo.setAttribute("fill", "none");
            halo.setAttribute("stroke", "rgba(241, 228, 206, 0.85)");
            halo.setAttribute("stroke-width", "6");
            svg.appendChild(halo);

            const line = document.createElementNS(NS, "polyline");
            line.setAttribute("points", pts);
            line.setAttribute("fill", "none");
            line.setAttribute("stroke", "#8b3028");
            line.setAttribute("stroke-width", "3.2");
            line.setAttribute("stroke-dasharray", "12 7");
            svg.appendChild(line);
        }
        pontos.forEach(p => {
            const c = document.createElementNS(NS, "circle");
            c.setAttribute("cx", p.x.toFixed(1)); c.setAttribute("cy", p.y.toFixed(1)); c.setAttribute("r", "9");
            c.setAttribute("fill", "#8b3028"); c.setAttribute("stroke", "#f1e4ce"); c.setAttribute("stroke-width", "2");
            svg.appendChild(c);

            const t = document.createElementNS(NS, "text");
            t.setAttribute("x", p.x.toFixed(1)); t.setAttribute("y", (p.y + 3.5).toFixed(1));
            t.setAttribute("text-anchor", "middle"); t.setAttribute("font-family", "Oswald, sans-serif");
            t.setAttribute("font-size", "10.5"); t.setAttribute("font-weight", "700"); t.setAttribute("fill", "#f1e4ce");
            t.textContent = String(p.ordem);
            svg.appendChild(t);
        });
    }

    function atualizarMarcadores() {
        const camp = getCamp();
        const mId = mapaAtivoId();
        const regsMapa = camp.viagens.registros.filter(r => r.mapa === mId);
        const porCoord = new Map();
        regsMapa.forEach(r => {
            if (!porCoord.has(r.coordenada)) porCoord.set(r.coordenada, []);
            porCoord.get(r.coordenada).push(r);
        });

        const estoques = obterEstoquesExternosDoMapa(mId);
        const postos = obterPostosAvancadosDoMapa(mId);
        const marcadores = obterMarcadoresDoMapa(mId);
        const refsExt = obterRefugiosExternosDoMapa(mId);
        const ehMestre = ns.permissions.ehMestre();
        const visao = obterVisaoMapaAtual();
        const refSetor = camp.refugio.coordenadaMapa?.mapa === mId ? camp.refugio.coordenadaMapa.setor : "";
        const posAtual = camp.viagens.posicaoPorMapa?.[mId] || "";

        const palco = document.getElementById("via-mapa-palco");
        if (palco) {
            palco.classList.toggle("nevoa-sem-mapa", !ehMestre && visao.nevoaAtiva && !visao.podeVerImagemMapa);
        }

        document.querySelectorAll("#via-mapa-grade .setor-celula").forEach(cel => {
            const coord = cel.dataset.coord;
            cel.innerHTML = "";
            cel.className = "setor-celula";
            if (coord === coordSelecionada) cel.classList.add("selecionado");

            const revelado = !visao.nevoaAtiva || visao.setoresRevelados.has(coord);
            if (!ehMestre && visao.nevoaAtiva && !revelado) {
                if (!visao.podeVerImagemMapa) {
                    cel.classList.add("setor-nevoa-oculta");
                    cel.dataset.ocultoNevoa = "1";
                    return;
                }
                cel.classList.add("setor-nao-explorado");
            } else if (ehMestre && visao.nevoaAtiva && !revelado) {
                cel.classList.add("setor-nevoa-mestre");
            }
            delete cel.dataset.ocultoNevoa;

            const regs = porCoord.get(coord) || [];
            if (regs.length > 0 && (ehMestre || revelado)) {
                const maxAm = Math.max(...regs.map(r => parseInt(r.ameaca, 10) || 0));
                cel.classList.add(`visitado-${classeSeveridade(maxAm)}`);
                const b = document.createElement("span");
                b.className = `marcador-ameaca ameaca-${maxAm}`;
                b.textContent = String(maxAm);
                cel.appendChild(b);
            }
            if (refSetor === coord) {
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-refugio";
                ic.appendChild(ns.icones.criar("mapa-refugio"));
                ic.title = "Refúgio";
                cel.appendChild(ic);
            } else if (postos.has(coord) && (ehMestre || revelado)) {
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-refugio";
                ic.appendChild(ns.icones.criar("mapa-posto"));
                ic.title = "Posto Avançado";
                cel.appendChild(ic);
            }
            if (posAtual === coord && (ehMestre || revelado)) {
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-atual";
                ic.appendChild(ns.icones.criar("mapa-posicao"));
                ic.title = "Posição Atual do Grupo";
                cel.appendChild(ic);
            }
            if (estoques.has(coord) && (ehMestre || revelado)) {
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-estoque";
                ic.appendChild(ns.icones.criar("mapa-estoque"));
                ic.title = "Estoque Externo: " + estoques.get(coord).join(", ");
                cel.appendChild(ic);
            }
            if (marcadores.has(coord) && (ehMestre || revelado)) {
                const mks = marcadores.get(coord);
                const primeiro = mks[0];
                const temConf = mks.some(m => m.visibilidade === "mestre");
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-marcador-custom" + (ehMestre && temConf ? " marcador-confidencial" : "");
                ic.appendChild(ns.icones.criar(chaveIconeMarcador(primeiro.categoria)));
                ic.title = mks.map(m => m.titulo || NOMES_CATEGORIA_MARCADOR[m.categoria]).join(", ");
                cel.appendChild(ic);
            }
            if (ehMestre && refsExt.has(coord)) {
                const listR = refsExt.get(coord);
                const r0 = listR[0];
                const ic = document.createElement("span");
                ic.className = "icone-mapa icone-refugio-externo marcador-confidencial";
                ic.appendChild(ns.icones.criar(chaveIconeAlinhamento(r0.alinhamento)));
                ic.title = "[SÓ MESTRE] " + listR.map(r => `${r.nome || "Refúgio"} (${r.alinhamento})`).join(", ");
                cel.appendChild(ic);
            }
            const qtdCen = (ehMestre || revelado) ? (ns.cenarios?.contarCenariosVisiveis?.(mId, coord) || 0) : 0;
            cel.classList.toggle("tem-cenario", qtdCen > 0);
        });

        desenharRotaSVG();

        const unicos = new Set(regsMapa.map(r => r.coordenada)).size;
        document.getElementById("via-resumo-refugio").textContent = `Refúgio: ${refSetor || "—"}`;
        document.getElementById("via-resumo-posicao").textContent = `Posição: ${posAtual || "—"}`;
        document.getElementById("via-resumo-visitados").textContent = `Visitados: ${unicos}`;
    }

    function selecionarSetor(coord, { preencherForm = true, centralizar = false } = {}) {
        coordSelecionada = String(coord || "").toUpperCase();
        const ref = metaMapa().locais[coordSelecionada];
        const dist = textoDistancias(coordSelecionada);
        const badge = document.getElementById("via-badge-setor");
        if (badge) {
            badge.textContent = `Setor: ${coordSelecionada}` + (ref ? ` — ${ref.nome}` : "") + (dist ? ` (${dist})` : "");
        }
        const badgeCen = document.getElementById("badge-cenarios-setor");
        if (badgeCen && ns.cenarios?.contarCenariosVisiveis) {
            badgeCen.textContent = String(ns.cenarios.contarCenariosVisiveis(mapaAtivoId(), coordSelecionada));
        }

        if (preencherForm && !editandoRegId) {
            const m = coordSelecionada.match(/^([A-P])(\d{1,2})$/);
            if (m) {
                document.getElementById("via-col").value = m[1];
                document.getElementById("via-lin").value = m[2];
            }
            const inpLoc = document.getElementById("via-local");
            if (!inpLoc.value.trim() || inpLoc.value.trim() === sugestaoLocal) {
                if (ref) {
                    inpLoc.value = ref.nome;
                    sugestaoLocal = ref.nome;
                    if (TERRENOS.includes(ref.terreno)) document.getElementById("via-terreno").value = ref.terreno;
                } else {
                    inpLoc.value = "";
                    sugestaoLocal = "";
                }
            }
            const inpData = document.getElementById("via-data");
            if (!inpData.value.trim()) inpData.value = `Dia ${getCamp().diaAtual}`;
        }

        atualizarMarcadores();
        if (centralizar) {
            const cel = document.querySelector(`#via-mapa-grade [data-coord="${coordSelecionada}"]`);
            if (cel) {
                cel.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
                cel.classList.remove("pulso"); void cel.offsetWidth; cel.classList.add("pulso");
            }
        }
    }

    function renderizarGrupoExpedicao() {
        const box = document.getElementById("via-grupo-expedicao");
        const painelRolagens = document.getElementById("via-painel-rolagens");
        const camp = getCamp();
        const editavel = ns.app.podeEditarEntidade("viagens", "");
        const daBase = ns.refugio.obterTodosSobreviventes();
        const idsBase = new Set(daBase.map(s => s.id));
        const independentes = (camp.personagens || [])
            .filter(pj => !idsBase.has(pj.id) && (
                (pj.vinculoRefugio === "nenhum" && ns.permissions.ehMestre()) ||
                camp.viagens.expedicaoAtual.includes(pj.id)
            ))
            .map(pj => ({
                id: pj.id,
                ehPJ: pj.tipoPersonagem !== "pnj",
                nome: pj.identificacao?.nome || "Sem nome"
            }));
        const todos = [...daBase, ...independentes];

        box.innerHTML = "";
        if (todos.length === 0) {
            box.innerHTML = '<div class="empty-state-guiado"><p>Nenhum sobrevivente disponível.</p><button type="button" class="btn-mini" data-ir-vista="personagens">+ Criar Personagem</button></div>';
            painelRolagens.innerHTML = '<small class="texto-suave">Nenhum integrante na expedição atual.</small>';
            return;
        }

        todos.forEach(s => {
            const loc = ns.regras.obterLocalizacaoSobrevivente(camp, s.id);
            const lbl = document.createElement("label");
            lbl.className = "chip-trabalhador";
            const chk = document.createElement("input");
            chk.type = "checkbox";
            chk.dataset.sobrevId = s.id;
            chk.checked = camp.viagens.expedicaoAtual.includes(s.id);
            chk.disabled = !editavel;
            chk.addEventListener("change", () => {
                const exp = camp.viagens.expedicaoAtual;
                if (chk.checked) {
                    if (!exp.includes(s.id)) exp.push(s.id);
                } else {
                    camp.viagens.expedicaoAtual = exp.filter(id => id !== s.id);
                }
                const pj = camp.personagens.find(p => p.id === s.id);
                if (pj) {
                    pj.statusExpedicao = chk.checked;
                    ns.app.emitirPatch("personagem", pj.id, "statusExpedicao", chk.checked);
                }
                emitirViagens("expedicaoAtual");
                renderizarGrupoExpedicao();
                ns.app.notificarAlteracaoGlobal("viagem");
            });
            const tag = s.ehPJ ? "PJ" : "PNJ";
            const spanLoc = document.createElement("span");
            spanLoc.className = `badge-localizacao loc-${loc.tipo}`;
            spanLoc.style.fontSize = "10px";
            spanLoc.textContent = loc.tipo === "expedicao" ? `Setor ${loc.setor}` : (loc.tipo === "projeto" ? "Projeto" : "Base");
            lbl.append(chk, document.createTextNode(` [${tag}] ${s.nome} `), spanLoc);
            box.appendChild(lbl);
        });

        // Painel compacto de rolagens de viagem para os PJs/PNJs em expedição
        const naExp = camp.viagens.expedicaoAtual
            .map(id => camp.personagens.find(p => p.id === id))
            .filter(Boolean);

        painelRolagens.innerHTML = "";
        if (naExp.length === 0) {
            painelRolagens.innerHTML = '<small class="texto-suave">Marque ao menos um PJ acima para exibir o resumo de Sobrevivência, Reconhecimento e Mobilidade.</small>';
            return;
        }

        naExp.forEach(pj => {
            const { paradas } = ns.regras.calcularParadasDeDados({
                atributos: pj.atributos, pericias: pj.pericias, armaduras: pj.armaduras, equipamentos: pj.equipamentos, vida: pj.vida
            });
            const card = document.createElement("div");
            card.className = "card-expedicao-pj";

            const nome = document.createElement("div");
            const vidaPj = [0, 1, 2, 3].includes(Number(pj.vida?.atual)) ? Number(pj.vida.atual) : 3;
            const stNome = document.createElement("strong");
            stNome.textContent = pj.identificacao?.nome || "PJ";
            const spVida = document.createElement("span");
            spVida.className = `badge-vida badge-vida-${vidaPj}`;
            spVida.textContent = ESTADOS_VIDA[vidaPj];
            const smEst = document.createElement("small");
            smEst.textContent = `Estresse: ${pj.recursos?.estresse || 0}`;
            nome.append(stNome, document.createTextNode(" "), spVida, document.createTextNode(" "), smEst);
            card.appendChild(nome);

            const btns = document.createElement("div");
            btns.className = "btns-rolagem-viagem";
            [["sobrevivencia", "Sobrev."], ["reconhecimento", "Reconhec."], ["mobilidade", "Mobil."]].forEach(([pid, rotulo]) => {
                const info = paradas[pid];
                const b = document.createElement("button");
                b.type = "button";
                b.className = "btn-mini";
                b.textContent = `${rotulo}: ${info.paradaTotal}d6`;
                b.addEventListener("click", () => {
                    ns.app.abrirRolador({
                        titulo: `${info.nome} (${pj.identificacao.nome || "PJ"})`,
                        subtitulo: info.formulaTexto,
                        dadosBase: info.paradaTotal,
                        periciaId: pid,
                        bonusSugerido: info.maiorBonusEquipamento,
                        itemBonusNome: info.itemBonusNome,
                        pjId: pj.id
                    });
                });
                btns.appendChild(b);
            });
            card.appendChild(btns);
            painelRolagens.appendChild(card);
        });
    }

    function renderizarMarcadoresCustom() {
        const box = document.getElementById("via-lista-marcadores");
        if (!box) return;
        const camp = getCamp();
        const mId = mapaAtivoId();
        const ehMestre = ns.permissions.ehMestre();
        const lista = (camp.viagens.marcadoresMapa || []).filter(m => m.mapa === mId && (ehMestre || m.visibilidade !== "mestre"));

        box.innerHTML = "";
        if (lista.length === 0) {
            box.innerHTML = '<div class="texto-suave">Nenhum marcador personalizado neste mapa.</div>';
            return;
        }

        lista.forEach(mk => {
            const conf = mk.visibilidade === "mestre";
            const item = document.createElement("div");
            item.className = "card-marcador-mapa" + (ehMestre && conf ? " item-confidencial" : "");

            const info = document.createElement("div");
            const cab = document.createElement("div");
            const st = document.createElement("strong");
            st.append(ns.icones.criar(chaveIconeMarcador(mk.categoria)), document.createTextNode(` ${mk.coordenada} — ${mk.titulo || NOMES_CATEGORIA_MARCADOR[mk.categoria]}`));
            cab.appendChild(st);
            if (ehMestre && conf) {
                cab.appendChild(document.createTextNode(" "));
                const tagConf = document.createElement("span");
                tagConf.className = "etiqueta-confidencial ocultar-impressao";
                tagConf.textContent = "CONFIDENCIAL";
                cab.appendChild(tagConf);
            }
            const desc = document.createElement("div");
            desc.className = "texto-suave";
            desc.textContent = mk.descricao || "";
            info.append(cab, desc);

            const acoes = document.createElement("div");
            acoes.className = "projeto-acoes ocultar-impressao";
            const btnIr = document.createElement("button");
            btnIr.type = "button"; btnIr.className = "btn-mini"; btnIr.title = "Ver no Mapa"; btnIr.replaceChildren(ns.icones.criar("acao-ver-mapa"));
            btnIr.addEventListener("click", () => selecionarSetor(mk.coordenada, { preencherForm: false, centralizar: true }));
            acoes.appendChild(btnIr);

            if (ehMestre) {
                const btnSig = document.createElement("button");
                btnSig.type = "button";
                btnSig.className = "btn-sigilo" + (conf ? " ativo" : "");
                btnSig.textContent = conf ? "Confidencial" : "Público";
                btnSig.addEventListener("click", () => {
                    mk.visibilidade = conf ? "todos" : "mestre";
                    emitirViagens("marcadoresMapa");
                    atualizarMarcadores();
                    renderizarMarcadoresCustom();
                });
                const btnDel = document.createElement("button");
                btnDel.type = "button"; btnDel.className = "btn-mini btn-perigo"; btnDel.title = "Excluir marcador"; btnDel.replaceChildren(ns.icones.criar("acao-excluir"));
                btnDel.addEventListener("click", () => {
                    camp.viagens.marcadoresMapa = camp.viagens.marcadoresMapa.filter(x => x.id !== mk.id);
                    emitirViagens("marcadoresMapa");
                    atualizarMarcadores();
                    renderizarMarcadoresCustom();
                });
                acoes.append(btnSig, btnDel);
            }

            item.append(info, acoes);
            box.appendChild(item);
        });
    }

    function renderizarTabela() {
        const tbody = document.getElementById("via-tabela-registros");
        const camp = getCamp();
        const mId = mapaAtivoId();
        const editavel = ns.app.podeEditarEntidade("viagens", "");
        const ehMestre = ns.permissions.ehMestre();
        const regs = camp.viagens.registros.filter(r => r.mapa === mId && (ehMestre || r.visibilidade !== "mestre"));

        tbody.innerHTML = "";
        if (regs.length === 0) {
            tbody.innerHTML = '<tr class="linha-vazia"><td colspan="5">Nenhum setor registrado neste mapa ainda.</td></tr>';
            return;
        }

        regs.forEach(reg => {
            const tr = document.createElement("tr");
            const regConf = reg.visibilidade === "mestre";
            if (ehMestre && regConf) tr.classList.add("item-confidencial");
            tr.dataset.coord = reg.coordenada;
            tr.dataset.terreno = reg.terreno;

            const tdCD = document.createElement("td");
            tdCD.className = "celula-coord-data";
            const subCoord = document.createElement("div");
            subCoord.className = "sub-coord";
            const spRot = document.createElement("span");
            spRot.className = "sub-rotulo";
            spRot.textContent = "Coordenadas:";
            const spDest = document.createElement("span");
            spDest.className = "coord-destaque";
            spDest.textContent = reg.coordenada || "";
            subCoord.append(spRot, spDest);
            if (ehMestre && regConf) {
                const spConf = document.createElement("span");
                spConf.className = "etiqueta-confidencial ocultar-impressao";
                spConf.textContent = "CONFIDENCIAL";
                subCoord.append(document.createTextNode(" "), spConf);
            }
            if (reg.local) {
                const spLoc = document.createElement("span");
                spLoc.className = "local-ref";
                spLoc.textContent = reg.local;
                subCoord.appendChild(spLoc);
            }
            const subData = document.createElement("div");
            subData.className = "sub-data";
            const spRotD = document.createElement("span");
            spRotD.className = "sub-rotulo";
            spRotD.textContent = "Data:";
            subData.append(spRotD, document.createTextNode(reg.data || "—"));
            tdCD.append(subCoord, subData);

            const tdT = document.createElement("td");
            tdT.className = "celula-terreno";
            tdT.textContent = reg.terreno;

            const tdA = document.createElement("td");
            tdA.className = "celula-ameaca";
            const am = Math.max(0, Math.min(6, parseInt(reg.ameaca, 10) || 0));
            tdA.innerHTML = `<span class="badge-ameaca ameaca-${am}">${am}</span>`;

            const tdC = document.createElement("td");
            tdC.className = "celula-comentarios";
            const pPub = document.createElement("div");
            pPub.textContent = reg.comentarios || "";
            tdC.appendChild(pPub);

            const secTexto = (reg.comentarioSecreto || "").trim();
            const secVis = reg.comentarioSecretoVisibilidade === "todos" ? "todos" : "mestre";
            if (secTexto && (ehMestre || secVis === "todos")) {
                const pSec = document.createElement("div");
                pSec.className = "comentario-secreto-linha" + (ehMestre && secVis === "mestre" ? " item-confidencial" : "");
                pSec.textContent = (ehMestre && secVis === "mestre" ? "[Mestre] " : "") + secTexto;
                if (ehMestre) {
                    const btnSecVis = document.createElement("button");
                    btnSecVis.type = "button";
                    btnSecVis.className = "btn-sigilo ocultar-impressao";
                    btnSecVis.style.marginLeft = "6px";
                    btnSecVis.textContent = secVis === "mestre" ? "Revelar" : "Ocultar";
                    btnSecVis.addEventListener("click", () => {
                        reg.comentarioSecretoVisibilidade = secVis === "mestre" ? "todos" : "mestre";
                        emitirViagens("registros");
                        renderizarTabela();
                    });
                    pSec.appendChild(btnSecVis);
                }
                tdC.appendChild(pSec);
            }

            const tdAc = document.createElement("td");
            tdAc.className = "celula-acoes ocultar-impressao";
            const grp = document.createElement("div");
            grp.className = "grupo-acoes-linha";

            const btnV = document.createElement("button");
            btnV.type = "button"; btnV.className = "btn-acao-linha"; btnV.textContent = "Ver no Mapa";
            btnV.addEventListener("click", () => selecionarSetor(reg.coordenada, { preencherForm: false, centralizar: true }));

            const btnE = document.createElement("button");
            btnE.type = "button"; btnE.className = "btn-acao-linha"; btnE.title = "Editar registro"; btnE.replaceChildren(ns.icones.criar("acao-editar"));
            btnE.disabled = !editavel;
            btnE.addEventListener("click", () => {
                editandoRegId = reg.id;
                const m = reg.coordenada.match(/^([A-P])(\d{1,2})$/);
                if (m) { document.getElementById("via-col").value = m[1]; document.getElementById("via-lin").value = m[2]; }
                document.getElementById("via-local").value = reg.local || "";
                document.getElementById("via-data").value = reg.data || "";
                document.getElementById("via-terreno").value = reg.terreno || TERRENOS[0];
                document.getElementById("via-ameaca").value = String(reg.ameaca ?? 0);
                document.getElementById("via-comentarios").value = reg.comentarios || "";
                const inpSec = document.getElementById("via-comentario-secreto");
                if (inpSec) inpSec.value = reg.comentarioSecreto || "";
                const selVis = document.getElementById("via-registro-visibilidade");
                if (selVis) selVis.value = reg.visibilidade === "mestre" ? "mestre" : "todos";
                document.getElementById("btn-via-salvar").textContent = "SALVAR ALTERAÇÕES";
                document.getElementById("btn-via-cancelar").hidden = false;
                selecionarSetor(reg.coordenada, { preencherForm: false, centralizar: true });
            });

            grp.append(btnV, btnE);
            if (ehMestre) {
                const btnSig = document.createElement("button");
                btnSig.type = "button";
                btnSig.className = "btn-sigilo" + (regConf ? " ativo" : "");
                btnSig.replaceChildren(ns.icones.criar(regConf ? "acao-confidencial" : "acao-publico"));
                btnSig.title = regConf ? "Registro confidencial (clique para tornar público)" : "Tornar registro confidencial";
                btnSig.addEventListener("click", () => {
                    reg.visibilidade = regConf ? "todos" : "mestre";
                    emitirViagens("registros");
                    renderizarTabela();
                });
                grp.appendChild(btnSig);
            }

            const btnX = document.createElement("button");
            btnX.type = "button"; btnX.className = "btn-acao-linha perigo"; btnX.title = "Excluir registro"; btnX.replaceChildren(ns.icones.criar("acao-excluir"));
            btnX.disabled = !editavel;
            btnX.addEventListener("click", () => {
                if (!confirm(`Excluir registro de ${reg.coordenada}?`)) return;
                camp.viagens.registros = camp.viagens.registros.filter(r => r.id !== reg.id);
                emitirViagens("registros");
                renderizar();
                ns.app.notificarAlteracaoGlobal("viagem");
            });

            grp.appendChild(btnX);
            tdAc.appendChild(grp);
            tr.append(tdCD, tdT, tdA, tdC, tdAc);
            tbody.appendChild(tr);
        });

        aplicarFiltros();
    }

    function aplicarFiltros() {
        const fc = (document.getElementById("via-filtro-coord")?.value || "").trim().toUpperCase();
        const ft = document.getElementById("via-filtro-terreno")?.value || "";
        const fb = (document.getElementById("via-filtro-busca")?.value || "").trim().toLowerCase();
        Array.from(document.getElementById("via-tabela-registros").rows).forEach(tr => {
            if (tr.classList.contains("linha-vazia")) return;
            const ok = (!fc || tr.dataset.coord.includes(fc)) && (!ft || tr.dataset.terreno === ft) && (!fb || tr.textContent.toLowerCase().includes(fb));
            tr.classList.toggle("linha-oculta", !ok);
        });
    }

    function emitirViagens(caminho) {
        const v = getCamp().viagens;
        ns.app.emitirPatch("viagens", "", caminho || "*", caminho && caminho !== "*" ? v[caminho] : v);
        ns.app.agendarSalvamento();
    }

    function focarSetor(mapaId, setor) {
        const camp = getCamp();
        if (mapaId && MAPAS[mapaId] && camp.viagens.mapaAtivo !== mapaId) {
            camp.viagens.mapaAtivo = mapaId;
        }
        renderizar();
        if (setor) selecionarSetor(setor, { preencherForm: false, centralizar: true });
    }

    function criarCardPedidoMapaMestre(ped, cM, nv) {
        const card = document.createElement("div");
        card.className = "card-pedido-mapa";
        const info = document.createElement("span");
        const nomeMapa = ped.mapa === "georgia" ? "Geórgia" : (ped.mapa === "virginia" ? "Virgínia" : "Todos");
        info.innerHTML = "";
        const st = document.createElement("strong");
        st.textContent = `${ped.deNome} quer mostrar o mapa (${nomeMapa}) para ${ped.paraNome}`;
        info.appendChild(st);
        const prox = ns.permissions.pjsEstaoProximos(cM, ped.dePjId, ped.paraPjId);
        const tag = document.createElement("small");
        tag.className = "texto-suave";
        tag.textContent = prox ? " [Próximos]" : " [Distantes]";
        info.appendChild(tag);

        const acoes = document.createElement("div");
        acoes.className = "linha-inline";
        const bOk = document.createElement("button");
        bOk.type = "button"; bOk.className = "btn-mini btn-refugio"; bOk.textContent = "Permitir";
        bOk.addEventListener("click", () => {
            nv.pedidosCompartilhamento = nv.pedidosCompartilhamento.filter(x => x.id !== ped.id);
            const dup = nv.compartilhamentosAtivos.some(c => c.dePjId === ped.dePjId && c.paraPjId === ped.paraPjId && (c.mapa === ped.mapa || c.mapa === "todos"));
            if (!dup) {
                nv.compartilhamentosAtivos.push({
                    id: ns.db.gerarId("mcomp"),
                    dePjId: ped.dePjId,
                    deNome: ped.deNome,
                    paraPjId: ped.paraPjId,
                    paraNome: ped.paraNome,
                    mapa: ped.mapa,
                    origem: "jogador",
                    criadoEm: Date.now()
                });
            }
            ns.imersao?.registrarLog("viagem", `Mestre permitiu que ${ped.deNome} mostrasse o mapa para ${ped.paraNome}.`, { destaque: true });
            emitirNevoaEAtualizar(cM);
        });
        const bNo = document.createElement("button");
        bNo.type = "button"; bNo.className = "btn-mini btn-perigo"; bNo.textContent = "Negar";
        bNo.addEventListener("click", () => {
            nv.pedidosCompartilhamento = nv.pedidosCompartilhamento.filter(x => x.id !== ped.id);
            emitirNevoaEAtualizar(cM);
        });
        acoes.append(bOk, bNo);
        card.append(info, acoes);
        return card;
    }

    function renderizarControlesNevoaMestre() {
        const barra = document.getElementById("via-barra-nevoa-mestre");
        const boxEscudo = document.getElementById("escudo-pedidos-mapa-box");
        const ehMestre = ns.permissions.ehMestre();
        if (barra) barra.hidden = !ehMestre;
        if (!ehMestre) {
            if (boxEscudo) boxEscudo.hidden = true;
            return;
        }
        const cM = getCampMestre();
        if (!cM) return;
        const nv = garantirNevoa(cM);
        const mId = mapaAtivoId();

        const chkAtiva = document.getElementById("via-chk-nevoa-ativa");
        const selModo = document.getElementById("via-sel-nevoa-modo");
        const chkBase = document.getElementById("via-chk-nevoa-base");
        const boxAtivos = document.getElementById("via-controles-nevoa-ativos");
        if (chkAtiva) chkAtiva.checked = Boolean(nv.ativa);
        if (selModo) selModo.value = nv.modoCompartilhamento || "aprovacao";
        if (chkBase) chkBase.checked = Boolean(nv.mapaNaBase);
        if (boxAtivos) boxAtivos.hidden = !nv.ativa;

        const selPj = document.getElementById("via-sel-nevoa-pj");
        if (selPj) {
            const valAnt = selPj.value;
            selPj.innerHTML = "";
            const pjs = (cM.personagens || []).filter(p => p && p.tipoPersonagem !== "pnj");
            if (pjs.length === 0) {
                selPj.innerHTML = '<option value="">(Sem PJs)</option>';
            } else {
                pjs.forEach(pj => {
                    const tem = ns.permissions.pjPossuiItemMapa(pj, mId, cM);
                    const lib = nv.compartilhamentosAtivos.some(c => c.origem === "mestre" && c.paraPjId === pj.id && (c.mapa === mId || c.mapa === "todos"));
                    const o = document.createElement("option");
                    o.value = pj.id;
                    o.textContent = `${pj.identificacao?.nome || "PJ"}${tem ? " [Tem Mapa]" : (lib ? " [Liberado]" : "")}`;
                    selPj.appendChild(o);
                });
                if (Array.from(selPj.options).some(o => o.value === valAnt)) selPj.value = valAnt;
            }
        }

        const peds = nv.pedidosCompartilhamento || [];
        const listaPed = document.getElementById("via-nevoa-pedidos-mestre");
        if (listaPed) {
            listaPed.innerHTML = "";
            listaPed.hidden = peds.length === 0;
            if (peds.length > 0) {
                const tit = document.createElement("span");
                tit.className = "label-titulo";
                tit.textContent = "Pedidos de Compartilhamento Pendentes";
                listaPed.appendChild(tit);
                peds.forEach(ped => listaPed.appendChild(criarCardPedidoMapaMestre(ped, cM, nv)));
            }
        }

        if (boxEscudo) {
            boxEscudo.innerHTML = "";
            boxEscudo.hidden = peds.length === 0;
            if (peds.length > 0) {
                const tit = document.createElement("span");
                tit.className = "label-titulo";
                tit.textContent = "Pedidos de Mapa Pendentes";
                boxEscudo.appendChild(tit);
                peds.forEach(ped => boxEscudo.appendChild(criarCardPedidoMapaMestre(ped, cM, nv)));
            }
        }

        const comps = nv.compartilhamentosAtivos || [];
        const listaAtivos = document.getElementById("via-nevoa-ativos-mestre");
        if (listaAtivos) {
            listaAtivos.innerHTML = "";
            listaAtivos.hidden = comps.length === 0;
            if (comps.length > 0) {
                const tit = document.createElement("span");
                tit.className = "label-titulo";
                tit.textContent = "Visões de Mapa Compartilhadas";
                listaAtivos.appendChild(tit);
                comps.forEach(c => {
                    const row = document.createElement("div");
                    row.className = "card-pedido-mapa";
                    const st = document.createElement("span");
                    const nomeMapa = c.mapa === "georgia" ? "Geórgia" : (c.mapa === "virginia" ? "Virgínia" : "Todos");
                    st.textContent = c.origem === "mestre"
                        ? `Mestre liberou mapa (${nomeMapa}) para ${c.paraNome}`
                        : `${c.deNome} -> ${c.paraNome} (${nomeMapa})`;
                    const bRev = document.createElement("button");
                    bRev.type = "button"; bRev.className = "btn-mini btn-perigo"; bRev.textContent = "Revogar";
                    bRev.addEventListener("click", () => {
                        nv.compartilhamentosAtivos = nv.compartilhamentosAtivos.filter(x => x.id !== c.id);
                        emitirNevoaEAtualizar(cM);
                    });
                    row.append(st, bRev);
                    listaAtivos.appendChild(row);
                });
            }
        }
    }

    function renderizarBannerNevoaJogador() {
        const banner = document.getElementById("via-banner-nevoa-jogador");
        if (!banner) return;
        const ehMestre = ns.permissions.ehMestre();
        if (ehMestre) {
            banner.hidden = true;
            return;
        }
        const camp = getCamp();
        const mId = mapaAtivoId();
        const visao = obterVisaoMapaAtual();
        if (!visao.nevoaAtiva) {
            banner.hidden = true;
            return;
        }
        banner.hidden = false;
        banner.className = "banner-nevoa-jogador apenas-jogador ocultar-impressao " +
            (visao.temMapaFisico ? "com-mapa" : (visao.podeVerImagemMapa ? "compartilhado" : "sem-mapa"));

        const st = document.getElementById("via-nevoa-jogador-status");
        if (st) {
            if (visao.temMapaFisico) {
                st.textContent = "Você carrega um Mapa no inventário — estradas e cidades visíveis (marcadores aparecem apenas nos setores explorados).";
            } else if (visao.temMapaCompartilhado) {
                st.textContent = `Visualizando o mapa compartilhado por ${visao.compartilhadoPor} (encerra se vocês se separarem).`;
            } else if (visao.temMapaNaBase) {
                st.textContent = "Consultando o Mapa na parede do Refúgio (ao sair em expedição sem um mapa portátil, a névoa fecha).";
            } else {
                st.textContent = "Sem Mapa no inventário — você enxerga apenas o Refúgio e os setores já explorados pelo grupo.";
            }
        }

        const boxComp = document.getElementById("via-nevoa-jogador-compartilhar");
        const pjId = ns.permissions.obterSessao().pjVinculadoId || "";
        const selAlvo = document.getElementById("via-compartilhar-pj");
        const modoComp = camp?.viagens?.nevoaGuerra?.modoCompartilhamento || "aprovacao";

        if (boxComp && selAlvo) {
            const outros = (camp?.personagens || []).filter(p => p && p.tipoPersonagem !== "pnj" && p.id !== pjId);
            const podeMostrar = visao.temMapaFisico && modoComp !== "mestre" && outros.length > 0;
            boxComp.hidden = !podeMostrar;
            if (podeMostrar) {
                const valAnt = selAlvo.value;
                selAlvo.innerHTML = "";
                outros.forEach(pj => {
                    const prox = ns.permissions.pjsEstaoProximos(camp, pjId, pj.id);
                    const o = document.createElement("option");
                    o.value = pj.id;
                    o.textContent = `${pj.identificacao?.nome || "PJ"} ${prox ? "[Próximo]" : "[Distante]"}`;
                    selAlvo.appendChild(o);
                });
                if (Array.from(selAlvo.options).some(o => o.value === valAnt)) selAlvo.value = valAnt;
            }
        }

        const lista = document.getElementById("via-jogador-compartilhamentos-lista");
        if (lista) {
            lista.innerHTML = "";
            const nv = camp?.viagens?.nevoaGuerra;
            const meusComps = (nv?.compartilhamentosAtivos || []).filter(c => c && (c.dePjId === pjId || c.paraPjId === pjId));
            const meusPeds = (nv?.pedidosCompartilhamento || []).filter(p => p && p.dePjId === pjId);
            meusPeds.forEach(p => {
                const ch = document.createElement("span");
                ch.className = "chip-resumo";
                ch.textContent = `Aguardando Mestre: mostrar para ${p.paraNome}`;
                const bCan = document.createElement("button");
                bCan.type = "button"; bCan.className = "btn-mini btn-perigo"; bCan.style.marginLeft = "6px"; bCan.textContent = "Cancelar";
                bCan.addEventListener("click", () => dispararEventoMapaCliente("MAP_SHARE_REVOKE", { id: p.id }));
                ch.appendChild(bCan);
                lista.appendChild(ch);
            });
            meusComps.forEach(c => {
                if (c.dePjId !== pjId) return;
                const ch = document.createElement("span");
                ch.className = "chip-resumo";
                ch.textContent = `Mostrando mapa para ${c.paraNome}`;
                const bParar = document.createElement("button");
                bParar.type = "button"; bParar.className = "btn-mini btn-perigo"; bParar.style.marginLeft = "6px"; bParar.textContent = "Parar";
                bParar.addEventListener("click", () => dispararEventoMapaCliente("MAP_SHARE_REVOKE", { id: c.id }));
                ch.appendChild(bParar);
                lista.appendChild(ch);
            });
        }
    }

    function renderizar() {
        const camp = getCamp();
        if (!camp) return;
        const mId = mapaAtivoId();
        const selMapa = document.getElementById("via-seletor-mapa");
        if (selMapa) {
            const customList = camp.viagens?.mapasCustomizados || [];
            const sigMapas = customList.map(m => `${m.id}:${m.nome}`).join("|");
            if (selMapa.dataset.sigCustom !== sigMapas) {
                selMapa.dataset.sigCustom = sigMapas;
                selMapa.innerHTML = '<option value="virginia">South West Virginia</option><option value="georgia">North East Georgia</option>';
                customList.forEach(mc => {
                    const o = document.createElement("option");
                    o.value = mc.id;
                    o.textContent = `${mc.nome} (Custom)`;
                    selMapa.appendChild(o);
                });
            }
            selMapa.value = mId;
        }
        construirGrade();
        document.getElementById("via-anotacoes").value = camp.viagens.notasPorMapa?.[mId] ?? camp.viagens.anotacoesGerais ?? "";
        document.getElementById("via-chk-rota").checked = Boolean(camp.viagens.mostrarRota);

        const dataInp = document.getElementById("via-data");
        if (dataInp && !editandoRegId) {
            const valAtual = dataInp.value.trim();
            if (!valAtual || /^Dia \d+$/i.test(valAtual)) {
                dataInp.value = `Dia ${camp.diaAtual}`;
            }
        }

        aplicarGeometria();
        construirGrade();
        atualizarMarcadores();
        renderizarControlesNevoaMestre();
        renderizarBannerNevoaJogador();
        renderizarMarcadoresCustom();
        renderizarGrupoExpedicao();
        renderizarTabela();
        atualizarPreviewCategoriaMarcador();
    }

    function atualizarPreviewCategoriaMarcador() {
        const prev = document.getElementById("mk-categoria-preview");
        const sel = document.getElementById("mk-categoria");
        if (!prev || !sel || !ns.icones?.criar) return;
        prev.replaceChildren(ns.icones.criar(chaveIconeMarcador(sel.value)));
    }

    function inicializar() {
        popularSelectsFixos();

        document.getElementById("via-seletor-mapa")?.addEventListener("change", (e) => {
            getCamp().viagens.mapaAtivo = e.target.value;
            coordSelecionada = null;
            emitirViagens("mapaAtivo");
            renderizar();
        });

        document.getElementById("via-anotacoes")?.addEventListener("input", (e) => {
            const mId = mapaAtivoId();
            getCamp().viagens.notasPorMapa[mId] = e.target.value;
            getCamp().viagens.anotacoesGerais = e.target.value;
            emitirViagens("notasPorMapa");
        });

        document.getElementById("via-chk-rota")?.addEventListener("change", (e) => {
            getCamp().viagens.mostrarRota = e.target.checked;
            desenharRotaSVG();
            emitirViagens("mostrarRota");
        });

        document.getElementById("btn-via-refugio")?.addEventListener("click", () => {
            if (!ns.app.podeEditarEntidade("refugio", "")) return;
            const c = coordSelecionada || `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`;
            const mId = mapaAtivoId();
            getCamp().refugio.coordenadaMapa = { mapa: mId, setor: c };
            revelarSetorNoMapa(mId, c, { emitir: true });
            ns.app.emitirPatch("refugio", "", "coordenadaMapa", getCamp().refugio.coordenadaMapa);
            atualizarMarcadores();
            ns.app.agendarSalvamento();
            ns.app.notificarAlteracaoGlobal("refugio");
        });

        document.getElementById("btn-via-posicao")?.addEventListener("click", () => {
            if (!ns.app.podeEditarEntidade("viagens", "")) return;
            const c = coordSelecionada || `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`;
            const mId = mapaAtivoId();
            getCamp().viagens.posicaoPorMapa[mId] = c;
            getCamp().viagens.posicaoAtual = c;
            revelarSetorNoMapa(mId, c, { emitir: true });
            emitirViagens("posicaoPorMapa");
            emitirViagens("posicaoAtual");
            atualizarMarcadores();
            ns.app.notificarAlteracaoGlobal("viagem");
        });

        // Controles de Névoa de Guerra (Mestre) e Compartilhamento (Jogador)
        document.getElementById("via-chk-nevoa-ativa")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre()) return;
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            nv.ativa = e.target.checked;
            emitirNevoaEAtualizar(cM);
        });
        document.getElementById("via-sel-nevoa-modo")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre()) return;
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            nv.modoCompartilhamento = e.target.value;
            emitirNevoaEAtualizar(cM);
        });
        document.getElementById("via-chk-nevoa-base")?.addEventListener("change", (e) => {
            if (!ns.permissions.ehMestre()) return;
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            nv.mapaNaBase = e.target.checked;
            emitirNevoaEAtualizar(cM);
        });
        document.getElementById("btn-via-revelar-setor")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const mId = mapaAtivoId();
            const setor = coordSelecionada || `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`;
            const cM = getCampMestre();
            if (revelarSetorNoMapa(mId, setor)) {
                emitirNevoaEAtualizar(cM);
                ns.app.definirStatus(`Setor ${setor} revelado para os jogadores.`);
            }
        });
        document.getElementById("btn-via-ocultar-setor")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const mId = mapaAtivoId();
            const setor = (coordSelecionada || `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`).toUpperCase();
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            nv.setoresRevelados[mId] = nv.setoresRevelados[mId].filter(x => x !== setor);
            emitirNevoaEAtualizar(cM);
            ns.app.definirStatus(`Setor ${setor} coberto pela névoa (registros públicos nele continuam visíveis).`);
        });
        document.getElementById("btn-via-revelar-todos")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const mId = mapaAtivoId();
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            const todos = [];
            LINHAS.forEach(l => COLUNAS.forEach(c => todos.push(`${c}${l}`)));
            nv.setoresRevelados[mId] = todos;
            emitirNevoaEAtualizar(cM);
            ns.app.definirStatus("Todos os setores deste mapa foram revelados!");
        });
        document.getElementById("btn-via-cobrir-todos")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            if (!confirm("Cobrir todos os setores deste mapa com Névoa de Guerra (mantendo apenas o Refúgio)?")) return;
            const mId = mapaAtivoId();
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            const refMapa = cM.refugio?.coordenadaMapa?.mapa || "virginia";
            const refSetor = String(cM.refugio?.coordenadaMapa?.setor || "F6").toUpperCase();
            nv.setoresRevelados[mId] = refMapa === mId ? [refSetor] : [];
            emitirNevoaEAtualizar(cM);
            ns.app.definirStatus("Setores cobertos pela Névoa de Guerra.");
        });
        document.getElementById("btn-via-nevoa-toggle-pj")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            const pjId = document.getElementById("via-sel-nevoa-pj")?.value || "";
            if (!pjId) return;
            const cM = getCampMestre();
            const nv = garantirNevoa(cM);
            const mId = mapaAtivoId();
            const pj = (cM.personagens || []).find(p => p && p.id === pjId);
            if (!pj) return;
            const idx = nv.compartilhamentosAtivos.findIndex(c => c.origem === "mestre" && c.paraPjId === pjId && (c.mapa === mId || c.mapa === "todos"));
            if (idx >= 0) {
                nv.compartilhamentosAtivos.splice(idx, 1);
                ns.app.definirStatus(`Acesso manual ao mapa revogado de ${pj.identificacao?.nome || "PJ"}.`);
            } else {
                nv.compartilhamentosAtivos.push({
                    id: ns.db.gerarId("mcomp"),
                    dePjId: "mestre",
                    deNome: "Mestre",
                    paraPjId: pjId,
                    paraNome: pj.identificacao?.nome || "PJ",
                    mapa: mId,
                    origem: "mestre",
                    criadoEm: Date.now()
                });
                ns.app.definirStatus(`Mapa liberado manualmente para ${pj.identificacao?.nome || "PJ"}.`);
            }
            emitirNevoaEAtualizar(cM);
        });
        document.getElementById("btn-via-compartilhar-mapa")?.addEventListener("click", () => {
            const paraPjId = document.getElementById("via-compartilhar-pj")?.value || "";
            if (!paraPjId) return;
            const dePjId = ns.permissions.obterSessao().pjVinculadoId || "";
            dispararEventoMapaCliente("MAP_SHARE_REQUEST", {
                dePjId,
                paraPjId,
                mapa: mapaAtivoId()
            });
        });
        document.getElementById("btn-via-cenarios-setor")?.addEventListener("click", () => {
            const camp = getCamp();
            const mId = mapaAtivoId();
            const setor = coordSelecionada || camp.viagens?.posicaoPorMapa?.[mId] || camp.viagens?.posicaoAtual || "F6";
            ns.cenarios?.abrirGaleriaSetor?.(mId, setor);
        });

        const aplicarZoom = (z) => {
            zoomAtual = Math.max(1, Math.min(2.5, Math.round(z * 100) / 100));
            document.getElementById("via-mapa-palco").style.setProperty("--zoom", String(zoomAtual));
            document.getElementById("via-zoom-valor").textContent = `${Math.round(zoomAtual * 100)}%`;
        };
        document.getElementById("btn-via-zoom-mais")?.addEventListener("click", () => aplicarZoom(zoomAtual + 0.25));
        document.getElementById("btn-via-zoom-menos")?.addEventListener("click", () => aplicarZoom(zoomAtual - 0.25));
        document.getElementById("btn-via-zoom-reset")?.addEventListener("click", () => aplicarZoom(1));

        document.getElementById("via-col")?.addEventListener("change", () => selecionarSetor(`${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`, { preencherForm: true }));
        document.getElementById("via-lin")?.addEventListener("change", () => selecionarSetor(`${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`, { preencherForm: true }));

        document.getElementById("via-form-registro")?.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!ns.app.podeEditarEntidade("viagens", "")) return;
            const camp = getCamp();
            const mId = mapaAtivoId();
            const coord = `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`;

            const reg = {
                id: editandoRegId || ns.db.gerarId("reg"),
                mapa: mId,
                coordenada: coord,
                local: document.getElementById("via-local").value.trim(),
                data: document.getElementById("via-data").value.trim() || `Dia ${camp.diaAtual}`,
                terreno: document.getElementById("via-terreno").value,
                ameaca: parseInt(document.getElementById("via-ameaca").value, 10) || 0,
                comentarios: document.getElementById("via-comentarios").value.trim(),
                visibilidade: (ns.permissions.ehMestre() && document.getElementById("via-registro-visibilidade")?.value === "mestre") ? "mestre" : "todos",
                comentarioSecreto: ns.permissions.ehMestre() ? (document.getElementById("via-comentario-secreto")?.value.trim() || "") : "",
                comentarioSecretoVisibilidade: "mestre"
            };

            if (editandoRegId) {
                const idx = camp.viagens.registros.findIndex(r => r.id === editandoRegId);
                if (idx >= 0) {
                    const ant = camp.viagens.registros[idx];
                    reg.comentarioSecretoVisibilidade = ant.comentarioSecretoVisibilidade || "mestre";
                    camp.viagens.registros[idx] = reg;
                }
            } else {
                camp.viagens.registros.push(reg);
            }

            camp.viagens.posicaoPorMapa[mId] = coord;
            camp.viagens.posicaoAtual = coord;
            revelarSetorNoMapa(mId, coord);

            editandoRegId = null;
            document.getElementById("btn-via-salvar").textContent = "+ ADICIONAR AO REGISTRO";
            document.getElementById("btn-via-cancelar").hidden = true;
            document.getElementById("via-comentarios").value = "";
            const inpSec = document.getElementById("via-comentario-secreto");
            if (inpSec) inpSec.value = "";
            sugestaoLocal = "";

            emitirViagens("*");
            coordSelecionada = coord;
            renderizar();
            ns.app.notificarAlteracaoGlobal("viagem");
            ns.app.definirStatus(`Registro de ${coord} salvo!`);
        });

        document.getElementById("mk-categoria")?.addEventListener("change", atualizarPreviewCategoriaMarcador);

        document.getElementById("via-form-marcador")?.addEventListener("submit", (e) => {
            e.preventDefault();
            if (!ns.permissions.ehMestre()) return;
            const camp = getCamp();
            const coord = (document.getElementById("mk-coord").value || coordSelecionada || "F6").trim().toUpperCase();
            if (!/^[A-P]([1-9]|1[0-2])$/.test(coord)) {
                alert("Informe uma coordenada válida de A1 até P12 (ex: H8).");
                return;
            }
            if (!Array.isArray(camp.viagens.marcadoresMapa)) camp.viagens.marcadoresMapa = [];
            camp.viagens.marcadoresMapa.push({
                id: ns.db.gerarId("mk"),
                mapa: mapaAtivoId(),
                coordenada: coord,
                categoria: document.getElementById("mk-categoria").value || "pdi",
                titulo: document.getElementById("mk-titulo").value.trim() || "Marcador",
                descricao: document.getElementById("mk-descricao").value.trim(),
                visibilidade: document.getElementById("mk-visibilidade").value === "todos" ? "todos" : "mestre"
            });
            document.getElementById("mk-titulo").value = "";
            document.getElementById("mk-descricao").value = "";
            emitirViagens("marcadoresMapa");
            atualizarMarcadores();
            renderizarMarcadoresCustom();
            ns.app.definirStatus(`Marcador em ${coord} adicionado!`);
        });

        document.getElementById("btn-via-mover-grupo-setor")?.addEventListener("click", () => {
            if (!ns.app.podeEditarEntidade("viagens", "")) return;
            const camp = getCamp();
            const mId = mapaAtivoId();
            const setor = coordSelecionada || `${document.getElementById("via-col").value}${document.getElementById("via-lin").value}`;
            const selecionados = Array.from(document.querySelectorAll('#via-grupo-expedicao input[type="checkbox"]:checked')).map(c => c.dataset.sobrevId).filter(Boolean);
            if (selecionados.length === 0) {
                alert("Marque ao menos um sobrevivente (PJ ou PNJ) para mover.");
                return;
            }
            camp.viagens.expedicaoAtual = Array.from(new Set(selecionados));
            camp.personagens.forEach(pj => {
                const emExp = camp.viagens.expedicaoAtual.includes(pj.id);
                if (pj.statusExpedicao !== emExp) {
                    pj.statusExpedicao = emExp;
                    ns.app.emitirPatch("personagem", pj.id, "statusExpedicao", emExp);
                }
            });
            camp.viagens.posicaoPorMapa[mId] = setor;
            camp.viagens.posicaoAtual = setor;
            revelarSetorNoMapa(mId, setor);
            ns.permissions.limparCompartilhamentosDistantes?.(camp);
            emitirViagens("expedicaoAtual");
            emitirViagens("posicaoPorMapa");
            emitirViagens("posicaoAtual");
            emitirViagens("nevoaGuerra");
            ns.imersao?.registrarLog("viagem", `Grupo (${selecionados.length} sobrevivente(s)) movido para o Setor ${setor}.`, { destaque: true });
            renderizar();
            ns.app.notificarAlteracaoGlobal("viagem");
            ns.app.definirStatus(`Grupo movido para o Setor ${setor}!`);
        });

        document.getElementById("btn-via-retornar-refugio")?.addEventListener("click", () => {
            if (!ns.app.podeEditarEntidade("viagens", "")) return;
            const camp = getCamp();
            const qtd = camp.viagens.expedicaoAtual.length;
            camp.viagens.expedicaoAtual = [];
            camp.personagens.forEach(pj => {
                if (pj.statusExpedicao) {
                    pj.statusExpedicao = false;
                    ns.app.emitirPatch("personagem", pj.id, "statusExpedicao", false);
                }
            });
            const mId = camp.refugio.coordenadaMapa?.mapa || mapaAtivoId();
            const refSetor = camp.refugio.coordenadaMapa?.setor || "F6";
            camp.viagens.posicaoPorMapa[mId] = refSetor;
            camp.viagens.posicaoAtual = refSetor;
            ns.permissions.limparCompartilhamentosDistantes?.(camp);
            emitirViagens("expedicaoAtual");
            emitirViagens("posicaoPorMapa");
            emitirViagens("posicaoAtual");
            emitirViagens("nevoaGuerra");
            ns.imersao?.registrarLog("viagem", `Grupo (${qtd} sobrevivente(s)) retornou ao Refúgio (${refSetor}).`, { destaque: true });
            renderizar();
            ns.app.notificarAlteracaoGlobal("viagem");
            ns.app.definirStatus("Grupo retornou ao Refúgio!");
        });

        document.getElementById("btn-via-cancelar")?.addEventListener("click", () => {
            editandoRegId = null;
            document.getElementById("btn-via-salvar").textContent = "+ ADICIONAR AO REGISTRO";
            document.getElementById("btn-via-cancelar").hidden = true;
        });

        document.getElementById("via-filtro-coord")?.addEventListener("input", aplicarFiltros);
        document.getElementById("via-filtro-terreno")?.addEventListener("change", aplicarFiltros);
        document.getElementById("via-filtro-busca")?.addEventListener("input", aplicarFiltros);
    }

    ns.viagem = {
        inicializar,
        renderizar,
        focarSetor
    };

})(window.TWDCampanha);
