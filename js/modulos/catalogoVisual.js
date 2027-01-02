/* =====================================
   CATÁLOGO VISUAL DE ITENS & MODAL DE DETALHES EXPANDIDOS
   - Auto-detecção de imagens via /api/itens-imagens (sem 404!)
   - Fallback inteligente .png -> .webp -> .jpg em modo file://
   - Placeholder SVG rústico quando a imagem ainda não foi colocada na pasta
   - Modal expandido com imagem maior, descrição, atributos e referência do arquivo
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
        if (indiceCarregado) {
            const chaves = obterCandidatasChaves(detalhes);
            for (const c of chaves) {
                if (mapaImagensServidor.has(c)) {
                    return mapaImagensServidor.get(c);
                }
            }
            return "";
        }
        // Em modo offline file://, tenta somente se marcada como instalada ou ainda não falhou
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
            if (document.getElementById("modal-catalogo-visual")?.open) {
                renderizarGridCatalogo();
            }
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
            txt.textContent = "Imagem ainda não adicionada na pasta";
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
            const baseSemExt = url.replace(/\.(png|webp|jpe?g)$/i, "");
            const tentativas = window.location.protocol.startsWith("http")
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
                    falhasOffline.add(detalhes.caminhoImagemPadrao);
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
        if (esp !== undefined && esp !== "") addChip(`${esp} esp.`);
        return cont;
    }

    function abrirDetalhesItem(itemOuNome, tipoPreferido = "") {
        const modal = document.getElementById("modal-detalhe-item");
        if (!modal || !TWD.obterDetalhesItem) return;
        const det = TWD.obterDetalhesItem(itemOuNome, tipoPreferido);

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
        refPathEl.textContent = urlReal || det.caminhoImagemPadrao;
        const statusImgEl = document.getElementById("detalhe-item-ref-status");
        if (statusImgEl) {
            statusImgEl.textContent = urlReal ? "Imagem encontrada na pasta" : "Aguardando imagem manual na pasta";
            statusImgEl.className = "badge-ref-status " + (urlReal ? "ok" : "pendente");
        }

        const btnCopiar = document.getElementById("btn-detalhe-copiar-ref");
        if (btnCopiar) {
            const nomeArquivo = det.imagemRef.split("/").pop();
            btnCopiar.dataset.copyValue = nomeArquivo;
            btnCopiar.title = `Copiar nome do arquivo: ${nomeArquivo}`;
            btnCopiar.lastChild && (btnCopiar.textContent = `Copiar "${nomeArquivo}"`);
            const ic = ns.icons?.criar("copiar", { tamanho: 14 });
            if (ic) btnCopiar.prepend(ic, document.createTextNode(" "));
        }

        if (!modal.open) modal.showModal();
    }

    function adicionarItemViaCatalogo(itemCat) {
        if (!contextoCatalogo) return;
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
                        tipo: "equipamento",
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

        const busca = TWD.normalizarTextoItem(document.getElementById("cat-visual-busca")?.value || "");
        const apenasImg = Boolean(document.getElementById("cat-visual-apenas-img")?.checked);
        const todos = TWD.obterTodosItensCatalogo();

        const filtrados = todos.filter(it => {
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
            contador.textContent = `${filtrados.length} de ${todos.length} item(ns)`;
        }

        grid.innerHTML = "";
        if (filtrados.length === 0) {
            grid.innerHTML = '<div class="empty-state-guiado" style="grid-column:1/-1;"><p>Nenhum item encontrado com os filtros atuais.</p></div>';
            return;
        }

        const frag = document.createDocumentFragment();
        const rotuloAdd = contextoCatalogo?.destinoContexto === "loot" ? "Selecionar" : "+ Adicionar";

        filtrados.forEach(it => {
            const det = TWD.obterDetalhesItem(it, it.tipo);
            det._instancia = it;
            const card = document.createElement("article");
            card.className = "card-catalogo-item";

            const midia = criarElementoMidiaItem(det, {
                tamanho: "thumb",
                clickable: true,
                onClick: () => abrirDetalhesItem(it, it.tipo)
            });

            const corpo = document.createElement("div");
            corpo.className = "card-catalogo-corpo";

            const catTag = document.createElement("span");
            catTag.className = "badge-cat-item";
            catTag.textContent = it.subtipo ? `${it.subcategoria} • ${it.subtipo}` : it.subcategoria;

            const titulo = document.createElement("strong");
            titulo.className = "card-catalogo-nome";
            titulo.textContent = it.nome;

            const chips = criarChipsAtributosResumo(det);
            corpo.append(catTag, titulo, chips);

            const acoes = document.createElement("div");
            acoes.className = "card-catalogo-acoes";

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
            btnAdd.className = "btn-mini btn-refugio";
            btnAdd.textContent = rotuloAdd;
            btnAdd.addEventListener("click", () => {
                adicionarItemViaCatalogo(it);
                if (contextoCatalogo?.destinoContexto !== "loot") {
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
            card.append(midia, corpo, acoes);
            frag.appendChild(card);
        });
        grid.appendChild(frag);
    }

    function abrirCatalogo({ destinoContexto = "personagem", categoriaInicial = "Todos", aoEscolherItem = null } = {}) {
        const modal = document.getElementById("modal-catalogo-visual");
        if (!modal) return;
        contextoCatalogo = { destinoContexto, categoriaInicial, aoEscolherItem };
        categoriaAtiva = categoriaInicial || "Todos";

        const sub = document.getElementById("cat-visual-subtitulo");
        if (sub) {
            if (destinoContexto === "refugio") sub.textContent = "Clique em + Adicionar para enviar itens ao Estoque do Refúgio.";
            else if (destinoContexto === "loot") sub.textContent = "Clique em Selecionar para preencher os dados do Loot.";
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
    }

    ns.catalogoVisual = {
        inicializar,
        abrirCatalogo,
        abrirDetalhesItem,
        criarElementoMidiaItem,
        criarChipsAtributosResumo,
        resolverUrlImagemItem,
        carregarIndiceImagensServidor,
        mapearCategoriaRefugio
    };

})(window.TWDCampanha);
