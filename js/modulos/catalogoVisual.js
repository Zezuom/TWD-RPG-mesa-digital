/* =====================================
   CATÁLOGO VISUAL DE ITENS, MODAL DE DETALHES & EDITOR DINÂMICO DO MESTRE
   - Base imutável em data/equipamentos.js + overlay dinâmico por campanha
   - Prioriza imagens enviadas pelo Mestre (imagemCustomUrl), depois /api/itens-imagens,
     depois fallback offline file:// e placeholder SVG rústico
   - Permite ao Mestre criar, editar, remover e restaurar qualquer item do catálogo
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const TWD = window.TWD || {};
    const mapaImagensServidor = new Map();
    const falhasOffline = new Set();
    let indiceCarregado = false;
    let contextoCatalogo = null; // { destinoContexto, categoriaInicial, aoEscolherItem }
    let categoriaAtiva = "Todos";
    let mostrandoRemovidos = false;
    let ultimoDetalheItemAberto = null;
    let estadoEditor = null; // { modo: 'novo'|'editar-base'|'editar-custom', idAlvo, imagemCustomUrlTemp, refEditadaManualmente }

    const ICONE_POR_SUBCAT = {
        "Armas": "cat-arma",
        "Armaduras": "cat-armadura",
        "Munições": "cat-municao",
        "Remédios": "cat-remedio",
        "Alimentos": "cat-alimento",
        "Equipamentos": "cat-equipamento",
        "Ferramentas": "cat-ferramenta",
        "Combustíveis": "cat-combustivel",
        "Peças de Veículos": "cat-peca-veiculo",
        "Veículos": "cat-veiculo",
        "Companheiros": "cat-veiculo"
    };

    const SUBCAT_PARA_REFUGIO = {
        "Armas": "Arma",
        "Armaduras": "Armadura",
        "Munições": "Munição",
        "Remédios": "Médico",
        "Alimentos": "Alimento",
        "Equipamentos": "Equipamento",
        "Ferramentas": "Ferramenta",
        "Combustíveis": "Combustível",
        "Peças de Veículos": "Peça de Veículo",
        "Veículos": "Veículo",
        "Companheiros": "Geral"
    };

    const NOMES_PERICIAS = {
        "forca": "Força",
        "combate-proximo": "Combate Próximo",
        "tolerancia": "Tolerância",
        "mobilidade": "Mobilidade",
        "combate-distancia": "Combate à Distância",
        "furtividade": "Furtividade",
        "reconhecimento": "Reconhecimento",
        "sobrevivencia": "Sobrevivência",
        "tecnologia": "Tecnologia",
        "lideranca": "Liderança",
        "manipulacao": "Manipulação",
        "medicina": "Medicina"
    };

    function normalizarChaveIndice(s) {
        return String(s || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/\+/g, "-pos")
            .replace(/([a-z0-9])-(\s|$)/g, "$1-neg$2")
            .replace(/[^a-z0-9/]+/g, "-")
            .replace(/-+/g, "-")
            .replace(/\/-/g, "/")
            .replace(/-\//g, "/")
            .replace(/^-|-$/g, "");
    }

    function obterCampanhaMestre() {
        return ns.app?.obterCampanhaMestreCompleta?.() || ns.app?.obterCampanha?.() || null;
    }

    function garantirCatalogoPersonalizado(camp) {
        if (!camp) return { itensAdicionados: [], itensAlterados: {}, itensRemovidos: [] };
        if (!camp.catalogoPersonalizado || typeof camp.catalogoPersonalizado !== "object") {
            camp.catalogoPersonalizado = { itensAdicionados: [], itensAlterados: {}, itensRemovidos: [] };
        }
        const cp = camp.catalogoPersonalizado;
        if (!Array.isArray(cp.itensAdicionados)) cp.itensAdicionados = [];
        if (!cp.itensAlterados || typeof cp.itensAlterados !== "object" || Array.isArray(cp.itensAlterados)) cp.itensAlterados = {};
        if (!Array.isArray(cp.itensRemovidos)) cp.itensRemovidos = [];
        return cp;
    }

    function tipoDaSubcategoria(subcat) {
        if (subcat === "Armas") return "arma";
        if (subcat === "Armaduras") return "armadura";
        return "equipamento";
    }

    function obterIconeCategoria(subcategoria, tipo) {
        if (ICONE_POR_SUBCAT[subcategoria]) return ICONE_POR_SUBCAT[subcategoria];
        if (tipo === "arma") return "cat-arma";
        if (tipo === "armadura") return "cat-armadura";
        return "cat-equipamento";
    }

    function mapearCategoriaRefugio(subcategoria, tipo) {
        if (SUBCAT_PARA_REFUGIO[subcategoria]) return SUBCAT_PARA_REFUGIO[subcategoria];
        if (tipo === "arma") return "Arma";
        if (tipo === "armadura") return "Armadura";
        return "Geral";
    }

    function obterCandidatasChaves(detalhes) {
        const chaves = [];
        const refSemExt = String(detalhes.imagemRef || "").replace(/\.(png|webp|jpe?g|gif|svg)$/i, "");
        if (refSemExt) chaves.push(normalizarChaveIndice(refSemExt));
        const slug = detalhes.slug || TWD.gerarSlugImagemItem?.(detalhes.nome) || "";
        if (slug) chaves.push(normalizarChaveIndice(slug));
        const nomeNorm = String(detalhes.nome || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim();
        if (nomeNorm) {
            const pasta = refSemExt.includes("/") ? refSemExt.split("/")[0] : "";
            if (pasta) chaves.push(`${normalizarChaveIndice(pasta)}/${nomeNorm}`);
            chaves.push(nomeNorm);
        }
        return chaves;
    }

    function resolverUrlImagemItem(detalhes) {
        if (!detalhes) return "";
        // Prioridade 1: imagem enviada dinamicamente pelo Mestre
        const customUrl = String(detalhes.imagemCustomUrl || detalhes.dadosCatalogo?.imagemCustomUrl || "").trim();
        if (customUrl) return customUrl;

        // Prioridade 2: índice real escaneado pelo servidor LAN (evita 404)
        if (indiceCarregado) {
            const chaves = obterCandidatasChaves(detalhes);
            for (const c of chaves) {
                if (mapaImagensServidor.has(c)) {
                    return mapaImagensServidor.get(c);
                }
            }
            return "";
        }

        // Prioridade 3: modo offline file:// (tenta somente se marcada como instalada ou ainda não falhou)
        if (!detalhes.caminhoImagemPadrao) return "";
        if (!window.location.protocol.startsWith("http") && !detalhes.imagemInstalada) {
            return "";
        }
        if (falhasOffline.has(detalhes.caminhoImagemPadrao)) return "";
        return detalhes.caminhoImagemPadrao;
    }

    function itemTemImagemDisponivel(detalhes) {
        return Boolean(resolverUrlImagemItem(detalhes));
    }

    async function carregarIndiceImagensServidor({ silencioso = true } = {}) {
        if (!window.location.protocol.startsWith("http")) {
            indiceCarregado = false;
            return { ok: false, total: 0 };
        }
        try {
            const resp = await fetch("/api/itens-imagens", { cache: "no-store" });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const data = await resp.json();
            if (!data || !data.ok || typeof data.arquivos !== "object") {
                throw new Error("Resposta inválida");
            }
            mapaImagensServidor.clear();
            Object.entries(data.arquivos).forEach(([k, v]) => {
                mapaImagensServidor.set(k, v);
            });
            indiceCarregado = true;
            ns.personagens?.recarregarCardsInventarioVisual?.();
            renderizarSeAberto();
            if (!silencioso) {
                ns.app?.definirStatus?.(`Pasta atualizada: ${data.total} imagem(ns) de item detectada(s).`);
            }
            return { ok: true, total: data.total || 0 };
        } catch (_err) {
            indiceCarregado = false;
            if (!silencioso) {
                ns.app?.definirStatus?.("Não foi possível consultar a pasta de imagens (servidor LAN indisponível).");
            }
            return { ok: false, total: 0 };
        }
    }

    function criarPlaceholderSVG(detalhes, tamanho = "thumb") {
        const wrap = document.createElement("div");
        wrap.className = `item-placeholder-svg item-placeholder-${tamanho}`;
        const iconeChave = obterIconeCategoria(detalhes.subcategoria, detalhes.tipo);
        const px = tamanho === "showcase" ? 92 : (tamanho === "mini" ? 22 : 34);
        const svg = ns.icons?.criar ? ns.icons.criar(iconeChave, { tamanho: px }) : null;
        if (svg) wrap.appendChild(svg);
        if (tamanho === "showcase") {
            const txt = document.createElement("span");
            txt.className = "item-placeholder-legenda";
            txt.textContent = "Imagem ainda não adicionada";
            wrap.appendChild(txt);
        }
        return wrap;
    }

    function criarElementoMidiaItem(detalhes, { tamanho = "thumb", clickable = false, onClick = null, prioridadeBaixa = false } = {}) {
        const box = document.createElement(clickable ? "button" : "div");
        if (clickable) {
            box.type = "button";
            box.title = `Ver detalhes de ${detalhes.nome}`;
            box.setAttribute("aria-label", `Expandir detalhes de ${detalhes.nome}`);
        }
        box.className = `item-midia-box item-midia-${tamanho}` + (clickable ? " clicavel" : "");

        const url = resolverUrlImagemItem(detalhes);
        if (url) {
            const img = document.createElement("img");
            const ehDataOuUpload = url.startsWith("data:") || url.startsWith("/uploads/");
            const baseSemExt = url.replace(/\.(png|webp|jpe?g)$/i, "");
            const tentativas = (ehDataOuUpload || window.location.protocol.startsWith("http"))
                ? [url]
                : [url, `${baseSemExt}.webp`, `${baseSemExt}.jpg`].filter((v, i, a) => a.indexOf(v) === i);
            let idxTent = 0;

            img.src = tentativas[0];
            img.alt = detalhes.nome;
            img.decoding = "async";
            if (tamanho !== "showcase") {
                img.loading = "lazy";
            }
            if (prioridadeBaixa) {
                img.setAttribute("fetchpriority", "low");
            }
            const dim = tamanho === "showcase" ? 320 : (tamanho === "mini" ? 36 : 76);
            img.width = dim;
            img.height = dim;

            img.addEventListener("error", () => {
                idxTent++;
                if (idxTent < tentativas.length) {
                    img.src = tentativas[idxTent];
                } else {
                    if (!ehDataOuUpload) falhasOffline.add(detalhes.caminhoImagemPadrao);
                    box.replaceChildren(criarPlaceholderSVG(detalhes, tamanho));
                }
            });

            box.appendChild(img);
        } else {
            box.appendChild(criarPlaceholderSVG(detalhes, tamanho));
        }

        if (clickable && typeof onClick === "function") {
            box.addEventListener("click", onClick);
        }
        return box;
    }

    function criarChipsAtributosResumo(detalhes) {
        const cont = document.createElement("div");
        cont.className = "item-chips-stats";
        const src = detalhes.dadosCatalogo || {};
        const addChip = (txt, cls = "") => {
            const sp = document.createElement("span");
            sp.className = "chip-item-stat" + (cls ? ` ${cls}` : "");
            sp.textContent = txt;
            cont.appendChild(sp);
        };

        if (detalhes.tipo === "arma") {
            if (detalhes._instancia?.dano || src.dano) addChip(`Dano ${detalhes._instancia?.dano || src.dano}`, "chip-dano");
            if (detalhes._instancia?.bonus || src.bonus) addChip(`Bônus ${detalhes._instancia?.bonus || src.bonus}`, "chip-bonus");
            if (detalhes._instancia?.alcance || src.alcance) addChip(`${detalhes._instancia?.alcance || src.alcance}`);
        } else if (detalhes.tipo === "armadura") {
            if (detalhes._instancia?.protecao || src.protecao) addChip(`Prot. ${detalhes._instancia?.protecao || src.protecao}`, "chip-prot");
            const pen = detalhes._instancia?.penalidade ?? src.penalidade;
            if (pen !== undefined && pen !== "" && String(pen) !== "0") addChip(`Pen. ${pen}`, "chip-pen");
        } else {
            const b = (detalhes._instancia?.bonus !== undefined && detalhes._instancia?.bonus !== "") ? detalhes._instancia.bonus : src.bonus;
            if (b && String(b) !== "0") {
                const bTxt = (src.periciaNome && !String(b).includes("(")) ? `${b} ${src.periciaNome}` : String(b);
                addChip(bTxt, "chip-bonus");
            }
            if (src.revelaMapa) {
                addChip("Revela Mapa", "chip-mapa");
            }
        }
        const esp = (detalhes._instancia?.espacos !== undefined && detalhes._instancia?.espacos !== "") ? detalhes._instancia.espacos : src.espacos;
        if (esp !== undefined && esp !== "") {
            const qtdInst = detalhes.tipo === "equipamento"
                ? Math.max(1, parseInt(detalhes._instancia?.quantidade, 10) || 1)
                : 1;
            const espNum = parseFloat(String(esp).replace(",", ".")) || 0;
            if (qtdInst > 1) {
                const total = Math.round(espNum * qtdInst * 100) / 100;
                addChip(`${total} esp. (${qtdInst}×${espNum})`);
            } else {
                addChip(`${esp} esp.`);
            }
        }
        return cont;
    }

    function abrirDetalhesItem(itemOuNome, tipoPreferido = "") {
        const modal = document.getElementById("modal-detalhe-item");
        if (!modal || !TWD.obterDetalhesItem) return;
        const det = TWD.obterDetalhesItem(itemOuNome, tipoPreferido);
        ultimoDetalheItemAberto = det;

        document.getElementById("detalhe-item-titulo").textContent = det.nome;
        document.getElementById("detalhe-item-categoria").textContent = det.subtipo ? `${det.subcategoria} — ${det.subtipo}` : det.subcategoria;
        document.getElementById("detalhe-item-descricao").textContent = det.descricao;

        const mediaWrap = document.getElementById("detalhe-item-media-wrap");
        mediaWrap.replaceChildren(criarElementoMidiaItem(det, { tamanho: "showcase" }));

        const gridAttrs = document.getElementById("detalhe-item-atributos");
        gridAttrs.innerHTML = "";
        (det.atributosLista || []).forEach(at => {
            const card = document.createElement("div");
            card.className = "detalhe-atributo-card";
            const k = document.createElement("span");
            k.className = "detalhe-atributo-chave";
            k.textContent = at.rotulo;
            const v = document.createElement("strong");
            v.className = "detalhe-atributo-valor";
            v.textContent = at.valor;
            card.append(k, v);
            gridAttrs.appendChild(card);
        });

        const urlReal = resolverUrlImagemItem(det);
        const refPathEl = document.getElementById("detalhe-item-ref-path");
        if (det.imagemCustomUrl) {
            refPathEl.textContent = det.imagemCustomUrl.startsWith("data:")
                ? "Imagem enviada e salva na campanha (WebP/PNG embutido)"
                : det.imagemCustomUrl;
        } else {
            refPathEl.textContent = urlReal || det.caminhoImagemPadrao;
        }
        const statusImgEl = document.getElementById("detalhe-item-ref-status");
        if (statusImgEl) {
            if (det.imagemCustomUrl) {
                statusImgEl.textContent = "Imagem personalizada ativa";
                statusImgEl.className = "badge-ref-status ok";
            } else if (urlReal) {
                statusImgEl.textContent = "Imagem encontrada na pasta";
                statusImgEl.className = "badge-ref-status ok";
            } else {
                statusImgEl.textContent = "Aguardando imagem manual ou envio pelo Mestre";
                statusImgEl.className = "badge-ref-status pendente";
            }
        }

        const btnCopiar = document.getElementById("btn-detalhe-copiar-ref");
        if (btnCopiar) {
            const nomeArquivo = det.imagemRef.split("/").pop();
            btnCopiar.dataset.copyValue = nomeArquivo;
            btnCopiar.title = `Copiar nome do arquivo: ${nomeArquivo}`;
            btnCopiar.textContent = `Copiar "${nomeArquivo}"`;
            const ic = ns.icons?.criar("copiar", { tamanho: 14 });
            if (ic) btnCopiar.prepend(ic, document.createTextNode(" "));
        }

        const btnEdit = document.getElementById("btn-detalhe-editar-mestre");
        if (btnEdit) btnEdit.hidden = !ns.permissions?.ehMestre?.();

        if (!modal.open) modal.showModal();
    }

    /* -----------------------------
       Sincronização & Persistência do Catálogo Dinâmico (Só Mestre)
    ----------------------------- */

    function persistirCatalogoPersonalizado(camp, mensagemStatus = "") {
        if (!camp || !ns.permissions?.ehMestre?.()) return;
        const cp = garantirCatalogoPersonalizado(camp);
        TWD.sincronizarCatalogoDinamico?.(cp);
        ns.personagens?.popularCatalogos?.();
        ns.app?.emitirPatch?.("campanha", "", "catalogoPersonalizado", cp);
        ns.app?.agendarSalvamento?.();
        ns.personagens?.recarregarCardsInventarioVisual?.();
        ns.refugio?.renderizar?.();
        atualizarContadorRemovidos();
        renderizarSeAberto();
        if (mensagemStatus) ns.app?.definirStatus?.(mensagemStatus);
    }

    function removerItemDoCatalogo(itemCat) {
        if (!ns.permissions?.ehMestre?.() || !itemCat) return;
        const camp = obterCampanhaMestre();
        if (!camp) return;
        const ehBase = Boolean(itemCat._ehBase || TWD.obterItemBasePorId?.(itemCat.id));
        const msg = ehBase
            ? `Remover "${itemCat.nome}" do catálogo desta campanha? (Você pode restaurá-lo a qualquer momento em "Removidos".)`
            : `Excluir permanentemente o item personalizado "${itemCat.nome}" do catálogo?`;
        if (!confirm(msg)) return;

        const cp = garantirCatalogoPersonalizado(camp);
        if (ehBase) {
            if (!cp.itensRemovidos.includes(itemCat.id)) {
                cp.itensRemovidos.push(itemCat.id);
            }
            delete cp.itensAlterados[itemCat.id];
        } else {
            cp.itensAdicionados = cp.itensAdicionados.filter(x => x.id !== itemCat.id);
        }
        persistirCatalogoPersonalizado(camp, `"${itemCat.nome}" removido do catálogo.`);
    }

    function restaurarItemBaseNoCatalogo(idBase, { confirmar = false } = {}) {
        if (!ns.permissions?.ehMestre?.() || !idBase) return;
        const camp = obterCampanhaMestre();
        if (!camp) return;
        const base = TWD.obterItemBasePorId?.(idBase);
        const nome = base?.nome || idBase;
        if (confirmar && !confirm(`Restaurar "${nome}" aos valores originais do manual?`)) return;

        const cp = garantirCatalogoPersonalizado(camp);
        cp.itensRemovidos = cp.itensRemovidos.filter(x => x !== idBase);
        delete cp.itensAlterados[idBase];
        persistirCatalogoPersonalizado(camp, `"${nome}" restaurado ao padrão do manual!`);
    }

    /* -----------------------------
       Modal Editor Dinâmico de Item (Criar / Editar)
    ----------------------------- */

    function atualizarVisibilidadeCamposEditor() {
        const subcat = document.getElementById("editor-item-subcategoria")?.value || "Equipamentos";
        const tipo = tipoDaSubcategoria(subcat);
        const bArma = document.getElementById("editor-campos-arma");
        const bAmd = document.getElementById("editor-campos-armadura");
        const bEq = document.getElementById("editor-campos-equipamento");
        if (bArma) bArma.hidden = tipo !== "arma";
        if (bAmd) bAmd.hidden = tipo !== "armadura";
        if (bEq) bEq.hidden = tipo !== "equipamento";
    }

    function atualizarPreviewEditor(url, subcat) {
        const img = document.getElementById("editor-item-img-preview");
        const ph = document.getElementById("editor-item-img-placeholder");
        const btnLimpar = document.getElementById("btn-editor-item-limpar-img");
        if (url) {
            img.src = url;
            img.hidden = false;
            ph.hidden = true;
            if (btnLimpar) btnLimpar.hidden = false;
        } else {
            img.src = "";
            img.hidden = true;
            ph.hidden = false;
            const tipo = tipoDaSubcategoria(subcat || "Equipamentos");
            const ic = ns.icons?.criar?.(obterIconeCategoria(subcat, tipo), { tamanho: 42 });
            if (ic) ph.replaceChildren(ic);
            if (btnLimpar) btnLimpar.hidden = true;
        }
    }

    function abrirEditorItem(itemAlvo = null) {
        if (!ns.permissions?.ehMestre?.()) return;
        const modal = document.getElementById("modal-editor-item-catalogo");
        if (!modal) return;

        const ehEdicao = Boolean(itemAlvo && itemAlvo.nome);
        const base = (ehEdicao && itemAlvo.id) ? TWD.obterItemBasePorId?.(itemAlvo.id) : null;
        const ehBase = Boolean(ehEdicao && (itemAlvo._ehBase || base));
        const camp = obterCampanhaMestre();
        const cp = garantirCatalogoPersonalizado(camp);
        const foiAlterado = Boolean(ehBase && itemAlvo.id && cp.itensAlterados[itemAlvo.id]);

        const dados = ehEdicao
            ? { ...(base || {}), ...(itemAlvo.dadosCatalogo || itemAlvo) }
            : {
                nome: "",
                subcategoria: (categoriaAtiva && categoriaAtiva !== "Todos") ? categoriaAtiva : "Alimentos",
                espacos: 0.5,
                subtipo: "Corpo a Corpo",
                dano: "1",
                bonus: "0",
                alcance: "Curto",
                periciaId: "",
                calibre: "",
                protecao: "2",
                penalidade: "0",
                revelaMapa: "",
                armaVinculada: "",
                descricao: "",
                observacao: "",
                imagemRef: "",
                imagemCustomUrl: ""
            };

        const subcat = dados.subcategoria || (dados.tipo === "arma" ? "Armas" : (dados.tipo === "armadura" ? "Armaduras" : "Equipamentos"));
        estadoEditor = {
            modo: !ehEdicao ? "novo" : (ehBase ? "editar-base" : "editar-custom"),
            idAlvo: ehEdicao ? (dados.id || itemAlvo.id) : "",
            imagemCustomUrlTemp: String(dados.imagemCustomUrl || ""),
            refEditadaManualmente: Boolean(ehEdicao && dados.imagemRef)
        };

        document.getElementById("editor-item-titulo").textContent = ehEdicao ? `Editar: ${dados.nome}` : "Adicionar Item ao Catálogo";
        document.getElementById("editor-item-origem-badge").textContent = !ehEdicao
            ? "Novo Item Personalizado"
            : (ehBase ? (foiAlterado ? "Item do Manual (Editado)" : "Item do Manual") : "Item Personalizado");

        document.getElementById("editor-item-nome").value = dados.nome || "";
        document.getElementById("editor-item-subcategoria").value = subcat;
        document.getElementById("editor-item-espacos").value = dados.espacos !== undefined ? String(dados.espacos) : "0.5";
        document.getElementById("editor-item-ref").value = dados.imagemRef || "";
        document.getElementById("editor-item-descricao").value = dados.descricao || "";
        document.getElementById("editor-item-observacao").value = dados.observacao || "";

        document.getElementById("editor-arma-subtipo").value = dados.subtipo || "Corpo a Corpo";
        document.getElementById("editor-arma-dano").value = dados.dano || "";
        document.getElementById("editor-arma-bonus").value = dados.bonus || "+0";
        document.getElementById("editor-arma-alcance").value = dados.alcance || "Curto";
        document.getElementById("editor-arma-pericia").value = dados.periciaId || "combate-proximo";
        document.getElementById("editor-arma-calibre").value = dados.calibre || "";

        document.getElementById("editor-amd-protecao").value = dados.protecao || "";
        document.getElementById("editor-amd-penalidade").value = dados.penalidade !== undefined ? String(dados.penalidade) : "0";

        document.getElementById("editor-eq-bonus").value = dados.bonus || "0";
        document.getElementById("editor-eq-pericia").value = dados.periciaId || "";
        document.getElementById("editor-eq-revela-mapa").value = dados.revelaMapa || "";
        document.getElementById("editor-eq-arma-vinculada").value = dados.armaVinculada || "";

        const urlPrev = estadoEditor.imagemCustomUrlTemp || (ehEdicao ? resolverUrlImagemItem(TWD.obterDetalhesItem(dados, tipoDaSubcategoria(subcat))) : "");
        atualizarPreviewEditor(urlPrev, subcat);
        const statusEl = document.getElementById("editor-item-img-status");
        if (statusEl) {
            statusEl.textContent = estadoEditor.imagemCustomUrlTemp
                ? "Imagem personalizada selecionada."
                : "Opcional: PNG/WebP/JPG (redimensionada até 384×384 px mantendo transparência).";
        }
        document.getElementById("btn-editor-item-limpar-img").hidden = !estadoEditor.imagemCustomUrlTemp;
        document.getElementById("btn-editor-item-restaurar").hidden = !foiAlterado;
        document.getElementById("btn-editor-item-remover").hidden = !ehEdicao;

        estadoEditor.nomeOriginal = dados.nome || "";
        const wrapProp = document.getElementById("editor-propagar-fichas-wrap");
        const chkProp = document.getElementById("editor-item-propagar-fichas");
        if (wrapProp) wrapProp.hidden = !ehEdicao;
        if (chkProp) chkProp.checked = false;

        atualizarVisibilidadeCamposEditor();
        if (!modal.open) modal.showModal();
    }

    function propagarEdicaoItemParaFichas(camp, itemAtualizado, nomeOriginal = "") {
        let fichasAtualizadas = 0;
        let itensAtualizados = 0;
        const chaves = new Set(
            [nomeOriginal, itemAtualizado.nome]
                .map(n => TWD.normalizarTextoItem ? TWD.normalizarTextoItem(n) : String(n || "").trim().toLowerCase())
                .filter(Boolean)
        );
        if (chaves.size === 0) return { fichasAtualizadas, itensAtualizados };
        const bate = (nome) => {
            const n = TWD.normalizarTextoItem ? TWD.normalizarTextoItem(nome) : String(nome || "").trim().toLowerCase();
            return Boolean(n) && chaves.has(n);
        };
        const bonusEq = (itemAtualizado.periciaNome && itemAtualizado.bonus && String(itemAtualizado.bonus) !== "0")
            ? `${itemAtualizado.bonus} (${itemAtualizado.periciaNome})`
            : (itemAtualizado.bonus || "0");
        const espStr = String(itemAtualizado.espacos ?? 0.5);

        (camp.personagens || []).forEach(pj => {
            if (!pj || typeof pj !== "object") return;
            let mudouPj = false;
            if (itemAtualizado.tipo === "arma") {
                (pj.armas || []).forEach(it => {
                    if (!it || !bate(it.nome)) return;
                    it.nome = itemAtualizado.nome;
                    it.dano = itemAtualizado.dano || "";
                    it.bonus = itemAtualizado.bonus || "";
                    it.alcance = itemAtualizado.alcance || "";
                    it.espacos = espStr;
                    mudouPj = true;
                    itensAtualizados++;
                });
            } else if (itemAtualizado.tipo === "armadura") {
                (pj.armaduras || []).forEach(it => {
                    if (!it || !bate(it.nome)) return;
                    it.nome = itemAtualizado.nome;
                    it.protecao = itemAtualizado.protecao || "";
                    it.penalidade = itemAtualizado.penalidade ?? "0";
                    it.espacos = espStr;
                    mudouPj = true;
                    itensAtualizados++;
                });
            } else {
                (pj.equipamentos || []).forEach(it => {
                    if (!it || !bate(it.nome)) return;
                    it.nome = itemAtualizado.nome;
                    it.bonus = bonusEq;
                    it.espacos = espStr;
                    mudouPj = true;
                    itensAtualizados++;
                });
                (pj.veiculos || []).forEach(it => {
                    if (!it || !bate(it.nome)) return;
                    it.nome = itemAtualizado.nome;
                    it.bonus = bonusEq;
                    it.espacos = espStr;
                    mudouPj = true;
                    itensAtualizados++;
                });
            }
            if (mudouPj) {
                pj.atualizadoEm = new Date().toISOString();
                fichasAtualizadas++;
            }
        });

        let mudouRef = false;
        (camp.refugio?.itensRefugio || []).forEach(it => {
            if (!it || !bate(it.nome)) return;
            it.nome = itemAtualizado.nome;
            if (!it.dadosOrigem || typeof it.dadosOrigem !== "object") it.dadosOrigem = {};
            it.dadosOrigem.nome = itemAtualizado.nome;
            it.dadosOrigem.espacos = espStr;
            if (itemAtualizado.tipo === "arma") {
                it.dadosOrigem.dano = itemAtualizado.dano || "";
                it.dadosOrigem.bonus = itemAtualizado.bonus || "";
                it.dadosOrigem.alcance = itemAtualizado.alcance || "";
            } else if (itemAtualizado.tipo === "armadura") {
                it.dadosOrigem.protecao = itemAtualizado.protecao || "";
                it.dadosOrigem.penalidade = itemAtualizado.penalidade ?? "0";
            } else {
                it.dadosOrigem.bonus = bonusEq;
            }
            mudouRef = true;
        });
        if (mudouRef) {
            ns.app?.emitirPatch?.("refugio", "", "itensRefugio", camp.refugio.itensRefugio);
        }
        return { fichasAtualizadas, itensAtualizados };
    }

    function salvarFormularioEditor(e) {
        e.preventDefault();
        if (!ns.permissions?.ehMestre?.() || !estadoEditor) return;
        const camp = obterCampanhaMestre();
        if (!camp) return;

        const nome = document.getElementById("editor-item-nome").value.trim();
        if (!nome) {
            alert("Informe o nome do item.");
            return;
        }
        const subcategoria = document.getElementById("editor-item-subcategoria").value || "Equipamentos";
        const tipo = tipoDaSubcategoria(subcategoria);
        const slug = TWD.gerarSlugImagemItem?.(nome) || "item-custom";
        const pasta = TWD.pastaDaSubcategoria?.(subcategoria, tipo) || "equipamentos";
        const refInformada = document.getElementById("editor-item-ref").value.trim();
        const imagemRef = refInformada || `${pasta}/${slug}.png`;
        const espRaw = parseFloat(document.getElementById("editor-item-espacos").value);
        const espacos = Number.isFinite(espRaw) && espRaw >= 0 ? espRaw : 0.5;
        const descricao = document.getElementById("editor-item-descricao").value.trim() || "Item adicionado ao catálogo da campanha.";
        const observacao = document.getElementById("editor-item-observacao").value.trim();

        const obj = {
            nome,
            tipo,
            subcategoria,
            espacos,
            descricao,
            observacao,
            imagemRef,
            imagemCustomUrl: estadoEditor.imagemCustomUrlTemp || "",
            categoria: subcategoria === "Veículos" ? "veiculo" : (subcategoria === "Companheiros" ? "companheiro" : "geral")
        };

        if (tipo === "arma") {
            obj.subtipo = document.getElementById("editor-arma-subtipo").value || "Corpo a Corpo";
            obj.dano = document.getElementById("editor-arma-dano").value.trim() || "1";
            obj.bonus = document.getElementById("editor-arma-bonus").value.trim() || "+0";
            obj.alcance = document.getElementById("editor-arma-alcance").value || "Curto";
            obj.periciaId = document.getElementById("editor-arma-pericia").value || "combate-proximo";
            obj.periciaNome = NOMES_PERICIAS[obj.periciaId] || "Combate Próximo";
            obj.calibre = document.getElementById("editor-arma-calibre").value.trim();
            obj.protecao = "";
            obj.penalidade = "";
            obj.revelaMapa = null;
            obj.armaVinculada = null;
        } else if (tipo === "armadura") {
            obj.protecao = document.getElementById("editor-amd-protecao").value.trim() || "2";
            obj.penalidade = document.getElementById("editor-amd-penalidade").value.trim() || "0";
            obj.subtipo = "";
            obj.dano = "";
            obj.bonus = "";
            obj.alcance = "";
            obj.periciaId = null;
            obj.periciaNome = null;
            obj.calibre = "";
            obj.revelaMapa = null;
            obj.armaVinculada = null;
        } else {
            obj.bonus = document.getElementById("editor-eq-bonus").value.trim() || "0";
            const pid = document.getElementById("editor-eq-pericia").value || "";
            obj.periciaId = pid || null;
            obj.periciaNome = pid ? (NOMES_PERICIAS[pid] || null) : null;
            obj.revelaMapa = document.getElementById("editor-eq-revela-mapa").value || null;
            obj.armaVinculada = document.getElementById("editor-eq-arma-vinculada").value.trim() || null;
            obj.subtipo = "";
            obj.dano = "";
            obj.alcance = "";
            obj.calibre = "";
            obj.protecao = "";
            obj.penalidade = "";
        }

        const cp = garantirCatalogoPersonalizado(camp);
        const devePropagar = (estadoEditor.modo !== "novo") && Boolean(document.getElementById("editor-item-propagar-fichas")?.checked);
        let msgProp = "";
        if (estadoEditor.modo === "novo") {
            obj.id = `custom-${slug}-${Date.now().toString(36).slice(-4)}`;
            cp.itensAdicionados.push(obj);
            persistirCatalogoPersonalizado(camp, `Item "${nome}" adicionado ao catálogo!`);
        } else {
            obj.id = estadoEditor.idAlvo;
            if (estadoEditor.modo === "editar-base") {
                cp.itensAlterados[estadoEditor.idAlvo] = obj;
                cp.itensRemovidos = cp.itensRemovidos.filter(x => x !== estadoEditor.idAlvo);
            } else {
                const idx = cp.itensAdicionados.findIndex(x => x.id === estadoEditor.idAlvo);
                if (idx >= 0) cp.itensAdicionados[idx] = obj;
                else cp.itensAdicionados.push(obj);
            }
            if (devePropagar) {
                const resP = propagarEdicaoItemParaFichas(camp, obj, estadoEditor.nomeOriginal);
                if (resP.itensAtualizados > 0) {
                    msgProp = ` • Propagado para ${resP.itensAtualizados} item(ns) em ${resP.fichasAtualizadas} ficha(s).`;
                }
            }
            const msgBase = estadoEditor.modo === "editar-base"
                ? `Alterações em "${nome}" salvas no catálogo!`
                : `Item personalizado "${nome}" atualizado!`;
            persistirCatalogoPersonalizado(camp, msgBase + msgProp);
            if (devePropagar) {
                ns.personagens?.renderizar?.();
                ns.refugio?.renderizar?.();
            }
        }

        document.getElementById("modal-editor-item-catalogo")?.close();
        if (document.getElementById("modal-detalhe-item")?.open && ultimoDetalheItemAberto?.id === obj.id) {
            abrirDetalhesItem(obj, obj.tipo);
        }
    }

    function adicionarItemViaCatalogo(itemCat) {
        if (!contextoCatalogo) return;
        if (contextoCatalogo.destinoContexto === "gerenciar") {
            abrirEditorItem(itemCat);
            return;
        }
        if (typeof contextoCatalogo.aoEscolherItem === "function") {
            contextoCatalogo.aoEscolherItem(itemCat);
            return;
        }
        const ctx = contextoCatalogo.destinoContexto;
        const camp = ns.app?.obterCampanha?.();
        if (!camp) return;

        if (ctx === "personagem") {
            const pjId = ns.personagens?.obterPjAtivoId?.();
            if (!pjId) {
                ns.app.definirStatus("Crie ou selecione um personagem primeiro.");
                return;
            }
            const payload = itemCat.tipo === "arma"
                ? {
                    tipo: "arma",
                    nome: itemCat.nome,
                    dano: itemCat.dano || "",
                    bonus: itemCat.bonus || "",
                    alcance: itemCat.alcance || "",
                    espacos: String(itemCat.espacos ?? 1),
                    municao: 0
                }
                : itemCat.tipo === "armadura"
                    ? {
                        tipo: "armadura",
                        nome: itemCat.nome,
                        protecao: itemCat.protecao || "",
                        penalidade: itemCat.penalidade ?? "0",
                        espacos: String(itemCat.espacos ?? 1)
                    }
                    : {
                        tipo: itemCat.subcategoria === "Veículos" ? "veiculo" : "equipamento",
                        subcategoria: itemCat.subcategoria || "Equipamentos",
                        origem: "",
                        nome: itemCat.nome,
                        bonus: (itemCat.periciaNome && itemCat.bonus && String(itemCat.bonus) !== "0")
                            ? `${itemCat.bonus} (${itemCat.periciaNome})`
                            : (itemCat.bonus || "0"),
                        espacos: String(itemCat.espacos ?? 0.5)
                    };
            ns.personagens.adicionarItemAoPj(pjId, payload);
            ns.app.definirStatus(`"${itemCat.nome}" adicionado ao inventário do personagem!`);
        } else if (ctx === "refugio") {
            const ref = camp.refugio;
            if (!ref) return;
            const catRef = mapearCategoriaRefugio(itemCat.subcategoria, itemCat.tipo);
            const existente = (ref.itensRefugio || []).find(x =>
                TWD.normalizarTextoItem(x.nome) === TWD.normalizarTextoItem(itemCat.nome)
            );
            if (existente) {
                existente.quantidade = (parseInt(existente.quantidade, 10) || 0) + 1;
            } else {
                const obsPartes = [];
                if (itemCat.dano) obsPartes.push(`Dano ${itemCat.dano}`);
                if (itemCat.protecao) obsPartes.push(`Prot. ${itemCat.protecao}`);
                if (itemCat.bonus && itemCat.bonus !== "0") obsPartes.push(`Bônus ${itemCat.bonus}`);
                if (itemCat.espacos !== undefined) obsPartes.push(`${itemCat.espacos} esp.`);
                ref.itensRefugio.push({
                    id: ns.db.gerarId("item"),
                    nome: itemCat.nome,
                    categoria: catRef,
                    quantidade: 1,
                    local: itemCat.tipo === "arma" ? "Arsenal" : "Depósito Geral",
                    observacoes: obsPartes.join(" | "),
                    visibilidade: "todos",
                    dadosOrigem: {
                        tipo: itemCat.tipo,
                        nome: itemCat.nome,
                        dano: itemCat.dano || "",
                        protecao: itemCat.protecao || "",
                        penalidade: itemCat.penalidade ?? "",
                        bonus: itemCat.bonus || "",
                        alcance: itemCat.alcance || "",
                        espacos: String(itemCat.espacos ?? 0.5)
                    }
                });
            }
            ns.app.emitirPatch("refugio", "", "itensRefugio", ref.itensRefugio);
            ns.app.agendarSalvamento();
            ns.refugio?.renderizar?.();
            ns.app.definirStatus(`"${itemCat.nome}" adicionado ao estoque do Refúgio!`);
        } else if (ctx === "loot") {
            const selTipo = document.getElementById("loot-tipo");
            if (selTipo) selTipo.value = itemCat.tipo || "equipamento";
            document.getElementById("loot-nome").value = itemCat.nome || "";
            document.getElementById("loot-dano").value = itemCat.dano || itemCat.protecao || "";
            const bonusFmt = (itemCat.tipo === "equipamento" && itemCat.periciaNome && itemCat.bonus && String(itemCat.bonus) !== "0")
                ? `${itemCat.bonus} (${itemCat.periciaNome})`
                : (itemCat.bonus || itemCat.penalidade || "");
            document.getElementById("loot-bonus").value = bonusFmt;
            document.getElementById("loot-alcance").value = itemCat.alcance || "";
            document.getElementById("loot-espacos").value = String(itemCat.espacos ?? 1);
            document.getElementById("modal-catalogo-visual")?.close();
            ns.app.definirStatus(`"${itemCat.nome}" selecionado para envio de loot!`);
        }
    }

    function atualizarContadorRemovidos() {
        const ehMestre = ns.permissions?.ehMestre?.();
        const camp = obterCampanhaMestre();
        const removidos = (ehMestre && TWD.obterItensBaseRemovidos)
            ? TWD.obterItensBaseRemovidos(camp?.catalogoPersonalizado)
            : [];
        const span = document.getElementById("cat-removidos-contador");
        if (span) span.textContent = String(removidos.length);
        const btn = document.getElementById("btn-cat-ver-removidos-mestre");
        if (btn) {
            btn.hidden = !ehMestre;
            btn.classList.toggle("ativo", mostrandoRemovidos);
            btn.setAttribute("aria-pressed", String(mostrandoRemovidos));
        }
        const btnNovo = document.getElementById("btn-cat-novo-item-mestre");
        if (btnNovo) btnNovo.hidden = !ehMestre;
    }

    function renderizarFiltrosCategoria() {
        const cont = document.getElementById("cat-visual-filtros");
        if (!cont) return;
        const cats = ["Todos", ...(TWD.SUBCATEGORIAS_CATALOGO || [])];
        cont.innerHTML = "";
        cats.forEach(cat => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-filtro-cat" + (categoriaAtiva === cat ? " ativo" : "");
            btn.textContent = cat;
            btn.addEventListener("click", () => {
                categoriaAtiva = cat;
                renderizarFiltrosCategoria();
                renderizarGridCatalogo();
            });
            cont.appendChild(btn);
        });
    }

    function renderizarGridCatalogo() {
        const grid = document.getElementById("cat-visual-grid");
        const contador = document.getElementById("cat-visual-contador");
        if (!grid || !TWD.obterTodosItensCatalogo) return;

        atualizarContadorRemovidos();
        const ehMestre = ns.permissions?.ehMestre?.();
        const camp = obterCampanhaMestre();
        const busca = TWD.normalizarTextoItem(document.getElementById("cat-visual-busca")?.value || "");
        const apenasImg = Boolean(document.getElementById("cat-visual-apenas-img")?.checked);

        const fonte = (mostrandoRemovidos && ehMestre && TWD.obterItensBaseRemovidos)
            ? TWD.obterItensBaseRemovidos(camp?.catalogoPersonalizado)
            : TWD.obterTodosItensCatalogo();

        const filtrados = fonte.filter(it => {
            if (categoriaAtiva !== "Todos" && it.subcategoria !== categoriaAtiva) return false;
            if (busca) {
                const alvo = TWD.normalizarTextoItem(`${it.nome} ${it.subcategoria} ${it.subtipo || ""} ${it.descricao || ""} ${it.observacao || ""}`);
                if (!alvo.includes(busca)) return false;
            }
            if (apenasImg) {
                const det = TWD.obterDetalhesItem(it, it.tipo);
                if (!itemTemImagemDisponivel(det)) return false;
            }
            return true;
        });

        if (contador) {
            contador.textContent = mostrandoRemovidos
                ? `${filtrados.length} removido(s)`
                : `${filtrados.length} de ${fonte.length} item(ns)`;
        }

        grid.innerHTML = "";
        if (filtrados.length === 0) {
            const msg = mostrandoRemovidos
                ? "Nenhum item da base foi removido nesta campanha."
                : "Nenhum item encontrado com os filtros atuais.";
            grid.innerHTML = `<div class="empty-state-guiado" style="grid-column:1/-1;"><p>${msg}</p></div>`;
            return;
        }

        const frag = document.createDocumentFragment();
        const modoGerir = contextoCatalogo?.destinoContexto === "gerenciar";
        const rotuloAdd = contextoCatalogo?.destinoContexto === "loot"
            ? "Selecionar"
            : (modoGerir ? "Editar" : "+ Adicionar");

        filtrados.forEach(it => {
            const det = TWD.obterDetalhesItem(it, it.tipo);
            det._instancia = it;
            if (it.imagemCustomUrl) det.imagemCustomUrl = it.imagemCustomUrl;

            const card = document.createElement("article");
            card.className = "card-catalogo-item" + (mostrandoRemovidos ? " card-item-removido" : "");

            const midia = criarElementoMidiaItem(det, {
                tamanho: "thumb",
                clickable: true,
                onClick: () => abrirDetalhesItem(it, it.tipo)
            });

            const corpo = document.createElement("div");
            corpo.className = "card-catalogo-corpo";

            const topoBadges = document.createElement("div");
            topoBadges.className = "card-catalogo-badges";
            const catTag = document.createElement("span");
            catTag.className = "badge-cat-item";
            catTag.textContent = it.subtipo ? `${it.subcategoria} • ${it.subtipo}` : it.subcategoria;
            topoBadges.appendChild(catTag);

            if (it._ehCustom) {
                const bCustom = document.createElement("span");
                bCustom.className = "badge-item-custom";
                bCustom.textContent = "Personalizado";
                topoBadges.appendChild(bCustom);
            } else if (it._foiAlterado) {
                const bEdit = document.createElement("span");
                bEdit.className = "badge-item-editado";
                bEdit.textContent = "Editado";
                topoBadges.appendChild(bEdit);
            }

            const titulo = document.createElement("strong");
            titulo.className = "card-catalogo-nome";
            titulo.textContent = it.nome;

            const chips = criarChipsAtributosResumo(det);
            corpo.append(topoBadges, titulo, chips);

            const acoes = document.createElement("div");
            acoes.className = "card-catalogo-acoes";

            if (mostrandoRemovidos && ehMestre) {
                const btnRest = document.createElement("button");
                btnRest.type = "button";
                btnRest.className = "btn-mini btn-refugio";
                const icR = ns.icons?.criar("restaurar", { tamanho: 14 });
                if (icR) btnRest.append(icR, document.createTextNode(" Restaurar ao Catálogo"));
                else btnRest.textContent = "Restaurar ao Catálogo";
                btnRest.addEventListener("click", () => restaurarItemBaseNoCatalogo(it.id));
                acoes.appendChild(btnRest);
            } else {
                const btnDet = document.createElement("button");
                btnDet.type = "button";
                btnDet.className = "btn-mini btn-secundario";
                btnDet.title = "Expandir imagem e detalhes";
                const icDet = ns.icons?.criar("zoom-in", { tamanho: 14 });
                if (icDet) btnDet.append(icDet, document.createTextNode(" Detalhes"));
                else btnDet.textContent = "Detalhes";
                btnDet.addEventListener("click", () => abrirDetalhesItem(it, it.tipo));

                const btnAdd = document.createElement("button");
                btnAdd.type = "button";
                btnAdd.className = modoGerir ? "btn-mini btn-posicao" : "btn-mini btn-refugio";
                btnAdd.textContent = rotuloAdd;
                btnAdd.addEventListener("click", () => {
                    adicionarItemViaCatalogo(it);
                    if (!modoGerir && contextoCatalogo?.destinoContexto !== "loot") {
                        const orig = btnAdd.textContent;
                        btnAdd.textContent = "Adicionado!";
                        btnAdd.disabled = true;
                        setTimeout(() => {
                            btnAdd.textContent = orig;
                            btnAdd.disabled = false;
                        }, 700);
                    }
                });

                acoes.append(btnDet, btnAdd);
            }

            card.append(midia, corpo, acoes);

            // Barra compacta de gestão exclusiva do Mestre
            if (ehMestre && !mostrandoRemovidos) {
                const barraM = document.createElement("div");
                barraM.className = "card-catalogo-barra-mestre";

                const btnEd = document.createElement("button");
                btnEd.type = "button";
                btnEd.className = "btn-mini-icone";
                btnEd.title = "Editar item no catálogo";
                const icEd = ns.icons?.criar("editar-lapis", { tamanho: 13 });
                if (icEd) btnEd.replaceChildren(icEd); else btnEd.textContent = "E";
                btnEd.addEventListener("click", () => abrirEditorItem(it));
                barraM.appendChild(btnEd);

                if (it._foiAlterado) {
                    const btnRs = document.createElement("button");
                    btnRs.type = "button";
                    btnRs.className = "btn-mini-icone";
                    btnRs.title = "Restaurar padrão do manual";
                    const icRs = ns.icons?.criar("restaurar", { tamanho: 13 });
                    if (icRs) btnRs.replaceChildren(icRs); else btnRs.textContent = "R";
                    btnRs.addEventListener("click", () => restaurarItemBaseNoCatalogo(it.id, { confirmar: true }));
                    barraM.appendChild(btnRs);
                }

                const btnDel = document.createElement("button");
                btnDel.type = "button";
                btnDel.className = "btn-mini-icone btn-icone-perigo";
                btnDel.title = it._ehCustom ? "Excluir item personalizado" : "Remover do catálogo desta campanha";
                const icDl = ns.icons?.criar("lixeira", { tamanho: 13 });
                if (icDl) btnDel.replaceChildren(icDl); else btnDel.textContent = "X";
                btnDel.addEventListener("click", () => removerItemDoCatalogo(it));
                barraM.appendChild(btnDel);

                card.appendChild(barraM);
            }

            frag.appendChild(card);
        });
        grid.appendChild(frag);
    }

    function renderizarSeAberto() {
        if (document.getElementById("modal-catalogo-visual")?.open) {
            renderizarGridCatalogo();
        }
    }

    function abrirCatalogo({ destinoContexto = "personagem", categoriaInicial = "Todos", aoEscolherItem = null } = {}) {
        const modal = document.getElementById("modal-catalogo-visual");
        if (!modal) return;
        contextoCatalogo = { destinoContexto, categoriaInicial, aoEscolherItem };
        categoriaAtiva = categoriaInicial || "Todos";
        mostrandoRemovidos = false;

        const sub = document.getElementById("cat-visual-subtitulo");
        if (sub) {
            if (destinoContexto === "refugio") sub.textContent = "Clique em + Adicionar para enviar itens ao Estoque do Refúgio.";
            else if (destinoContexto === "loot") sub.textContent = "Clique em Selecionar para preencher os dados do Loot.";
            else if (destinoContexto === "gerenciar") sub.textContent = "Gerencie o catálogo da campanha: crie, edite, envie imagens ou remova itens.";
            else sub.textContent = "Clique em + Adicionar para incluir no inventário do personagem ativo.";
        }

        renderizarFiltrosCategoria();
        renderizarGridCatalogo();
        if (!modal.open) modal.showModal();
        carregarIndiceImagensServidor({ silencioso: true });
    }

    function instalarFallbackLightDismiss() {
        if ("closedBy" in HTMLDialogElement.prototype) return;
        const fora = (e, dialog) => {
            const r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        document.querySelectorAll('dialog[closedby="any"]').forEach(dialog => {
            let pressedOutside = false;
            dialog.addEventListener("pointerdown", (e) => { pressedOutside = fora(e, dialog); });
            dialog.addEventListener("pointerup", (e) => { if (pressedOutside && fora(e, dialog)) dialog.close(); });
        });
    }

    function inicializar() {
        instalarFallbackLightDismiss();
        carregarIndiceImagensServidor({ silencioso: true });

        document.getElementById("cat-visual-busca")?.addEventListener("input", () => renderizarGridCatalogo());
        document.getElementById("cat-visual-apenas-img")?.addEventListener("change", () => renderizarGridCatalogo());
        document.getElementById("btn-cat-recarregar-imagens")?.addEventListener("click", () => {
            carregarIndiceImagensServidor({ silencioso: false });
        });
        document.getElementById("btn-cat-novo-item-mestre")?.addEventListener("click", () => abrirEditorItem(null));
        document.getElementById("btn-cat-ver-removidos-mestre")?.addEventListener("click", () => {
            mostrandoRemovidos = !mostrandoRemovidos;
            renderizarGridCatalogo();
        });

        document.getElementById("btn-detalhe-editar-mestre")?.addEventListener("click", () => {
            if (!ultimoDetalheItemAberto) return;
            const itemEdit = ultimoDetalheItemAberto.dadosCatalogo || ultimoDetalheItemAberto;
            abrirEditorItem(itemEdit);
        });

        document.getElementById("btn-detalhe-copiar-ref")?.addEventListener("click", async function () {
            const txt = this.dataset.copyValue || "";
            if (!txt) return;
            try {
                await navigator.clipboard.writeText(txt);
            } catch (_e) {
                const ta = document.createElement("textarea");
                ta.value = txt;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand("copy");
                ta.remove();
            }
            const old = this.textContent;
            this.textContent = "Copiado!";
            setTimeout(() => {
                this.textContent = old;
                const ic = ns.icons?.criar("copiar", { tamanho: 14 });
                if (ic) this.prepend(ic, document.createTextNode(" "));
            }, 1100);
        });

        // Controles do Editor Dinâmico
        document.getElementById("editor-item-subcategoria")?.addEventListener("change", () => {
            atualizarVisibilidadeCamposEditor();
            const subcat = document.getElementById("editor-item-subcategoria").value;
            if (!estadoEditor?.imagemCustomUrlTemp) {
                atualizarPreviewEditor("", subcat);
            }
            if (estadoEditor && !estadoEditor.refEditadaManualmente) {
                const nome = document.getElementById("editor-item-nome").value.trim();
                const pasta = TWD.pastaDaSubcategoria?.(subcat, tipoDaSubcategoria(subcat)) || "equipamentos";
                const slug = TWD.gerarSlugImagemItem?.(nome) || "item";
                document.getElementById("editor-item-ref").value = nome ? `${pasta}/${slug}.png` : "";
            }
        });
        document.getElementById("editor-item-nome")?.addEventListener("input", function () {
            if (estadoEditor && !estadoEditor.refEditadaManualmente) {
                const subcat = document.getElementById("editor-item-subcategoria").value;
                const pasta = TWD.pastaDaSubcategoria?.(subcat, tipoDaSubcategoria(subcat)) || "equipamentos";
                const slug = TWD.gerarSlugImagemItem?.(this.value.trim()) || "";
                document.getElementById("editor-item-ref").value = slug ? `${pasta}/${slug}.png` : "";
            }
        });
        document.getElementById("editor-item-ref")?.addEventListener("input", () => {
            if (estadoEditor) estadoEditor.refEditadaManualmente = true;
        });

        const inpImg = document.getElementById("editor-item-input-img");
        document.getElementById("btn-editor-item-upload-img")?.addEventListener("click", () => inpImg?.click());
        document.getElementById("btn-editor-item-limpar-img")?.addEventListener("click", () => {
            if (!estadoEditor) return;
            estadoEditor.imagemCustomUrlTemp = "";
            const subcat = document.getElementById("editor-item-subcategoria").value;
            atualizarPreviewEditor("", subcat);
            const st = document.getElementById("editor-item-img-status");
            if (st) st.textContent = "Imagem enviada removida (usará imagem da pasta se existir).";
        });
        inpImg?.addEventListener("change", async () => {
            const arq = inpImg.files?.[0];
            if (!arq || !estadoEditor) return;
            const st = document.getElementById("editor-item-img-status");
            if (st) st.textContent = "Otimizando imagem...";
            try {
                const res = await ns.imagens.comprimirImagemItem(arq, 384, 0.82);
                let urlFinal = res.dataUrl;
                const slug = TWD.gerarSlugImagemItem?.(document.getElementById("editor-item-nome").value || arq.name) || "item";
                if (res.blob && ns.imagens.enviarMidiaParaServidor) {
                    const up = await ns.imagens.enviarMidiaParaServidor("itens", res.blob, `${slug}${res.extensao}`);
                    if (up.ok && up.url) {
                        urlFinal = up.url;
                    }
                }
                estadoEditor.imagemCustomUrlTemp = urlFinal;
                atualizarPreviewEditor(urlFinal, document.getElementById("editor-item-subcategoria").value);
                if (st) {
                    const kb = Math.max(1, Math.round((res.tamanhoBytes || 0) / 1024));
                    st.textContent = urlFinal.startsWith("/uploads/")
                        ? `Salva no servidor LAN (${res.largura}×${res.altura} px, ~${kb} KB).`
                        : `Pronta para salvar na campanha (${res.largura}×${res.altura} px, ~${kb} KB).`;
                }
            } catch (err) {
                if (st) st.textContent = err.message || "Falha ao processar imagem.";
                alert(err.message);
            } finally {
                inpImg.value = "";
            }
        });

        document.getElementById("form-editor-item-catalogo")?.addEventListener("submit", salvarFormularioEditor);
        document.getElementById("btn-editor-item-restaurar")?.addEventListener("click", () => {
            if (!estadoEditor?.idAlvo) return;
            restaurarItemBaseNoCatalogo(estadoEditor.idAlvo, { confirmar: true });
            document.getElementById("modal-editor-item-catalogo")?.close();
        });
        document.getElementById("btn-editor-item-remover")?.addEventListener("click", () => {
            if (!estadoEditor?.idAlvo) return;
            const itemObj = TWD.obterTodosItensCatalogo?.().find(x => x.id === estadoEditor.idAlvo) || {
                id: estadoEditor.idAlvo,
                nome: document.getElementById("editor-item-nome").value.trim(),
                _ehBase: estadoEditor.modo === "editar-base"
            };
            removerItemDoCatalogo(itemObj);
            document.getElementById("modal-editor-item-catalogo")?.close();
            document.getElementById("modal-detalhe-item")?.close();
        });
    }

    ns.catalogoVisual = {
        inicializar,
        abrirCatalogo,
        abrirDetalhesItem,
        abrirEditorItem,
        renderizarSeAberto,
        criarElementoMidiaItem,
        criarChipsAtributosResumo,
        resolverUrlImagemItem,
        carregarIndiceImagensServidor,
        mapearCategoriaRefugio
    };

})(window.TWDCampanha);
