/* =====================================
   ÍCONES PERSONALIZADOS — SUÍTE TWD RPG
   Usa 23 ícones vetoriais próprios (assets/imagens/icones/*.svg) como padrão
   e permite ao Mestre enviar imagens pequenas (máx. 64×64px) salvas
   na campanha e sincronizadas com os jogadores.
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CATALOGO = [
        // Mapa e Legenda
        { chave: "mapa-refugio", padrao: "assets/imagens/icones/mapa-refugio.svg", rotulo: "Refúgio", grupo: "Mapa e Legenda" },
        { chave: "mapa-posto", padrao: "assets/imagens/icones/mapa-posto.svg", rotulo: "Posto Avançado", grupo: "Mapa e Legenda" },
        { chave: "mapa-posicao", padrao: "assets/imagens/icones/mapa-posicao.svg", rotulo: "Posição Atual", grupo: "Mapa e Legenda" },
        { chave: "mapa-estoque", padrao: "assets/imagens/icones/mapa-estoque.svg", rotulo: "Estoque Externo", grupo: "Mapa e Legenda" },
        { chave: "mapa-faccao", padrao: "assets/imagens/icones/mapa-faccao.svg", rotulo: "Facção", grupo: "Mapa e Legenda" },
        { chave: "mapa-emboscada", padrao: "assets/imagens/icones/mapa-emboscada.svg", rotulo: "Emboscada", grupo: "Mapa e Legenda" },
        { chave: "mapa-pdi", padrao: "assets/imagens/icones/mapa-pdi.svg", rotulo: "Ponto de Interesse", grupo: "Mapa e Legenda" },
        { chave: "mapa-outro", padrao: "assets/imagens/icones/mapa-outro.svg", rotulo: "Outro Marcador", grupo: "Mapa e Legenda" },
        { chave: "mapa-aliado", padrao: "assets/imagens/icones/mapa-aliado.svg", rotulo: "Refúgio Aliado (Só Mestre)", grupo: "Mapa e Legenda" },
        { chave: "mapa-neutro", padrao: "assets/imagens/icones/mapa-neutro.svg", rotulo: "Refúgio Neutro (Só Mestre)", grupo: "Mapa e Legenda" },
        { chave: "mapa-inimigo", padrao: "assets/imagens/icones/mapa-inimigo.svg", rotulo: "Refúgio Inimigo (Só Mestre)", grupo: "Mapa e Legenda" },

        // Botões de Ação
        { chave: "acao-guardar-refugio", padrao: "assets/imagens/icones/acao-guardar-refugio.svg", rotulo: "Guardar no Refúgio", grupo: "Botões de Ação" },
        { chave: "acao-trocar", padrao: "assets/imagens/icones/acao-trocar.svg", rotulo: "Trocar com outro PJ", grupo: "Botões de Ação" },
        { chave: "acao-transferir-pj", padrao: "assets/imagens/icones/acao-transferir-pj.svg", rotulo: "Transferir para PJ", grupo: "Botões de Ação" },
        { chave: "acao-pedir-item", padrao: "assets/imagens/icones/acao-pedir-item.svg", rotulo: "Pedir Item ao Mestre", grupo: "Botões de Ação" },
        { chave: "acao-ver-mapa", padrao: "assets/imagens/icones/acao-ver-mapa.svg", rotulo: "Ver no Mapa", grupo: "Botões de Ação" },
        { chave: "acao-confidencial", padrao: "assets/imagens/icones/acao-confidencial.svg", rotulo: "Confidencial", grupo: "Botões de Ação" },
        { chave: "acao-publico", padrao: "assets/imagens/icones/acao-publico.svg", rotulo: "Público", grupo: "Botões de Ação" },
        { chave: "acao-rascunho", padrao: "assets/imagens/icones/acao-rascunho.svg", rotulo: "Rascunho Rápido", grupo: "Botões de Ação" },
        { chave: "acao-editar", padrao: "assets/imagens/icones/acao-editar.svg", rotulo: "Editar Registro", grupo: "Botões de Ação" },
        { chave: "acao-excluir", padrao: "assets/imagens/icones/acao-excluir.svg", rotulo: "Excluir / Remover", grupo: "Botões de Ação" },

        // Dados (Year Zero Engine)
        { chave: "dado-sucesso", padrao: "assets/imagens/icones/dado-sucesso.svg", rotulo: "Sucesso no Dado (6)", grupo: "Dados (Year Zero Engine)" },
        { chave: "dado-errante", padrao: "assets/imagens/icones/dado-errante.svg", rotulo: "Errante no Dado de Estresse (1)", grupo: "Dados (Year Zero Engine)" }
    ];

    const MAPA_CATALOGO = new Map(CATALOGO.map(item => [item.chave, item]));
    const PREFIXOS_IMAGEM_VALIDOS = [
        "data:image/png",
        "data:image/webp",
        "data:image/jpeg",
        "data:image/gif"
    ];
    const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
    const MAX_DATAURL_CHARS = 60000;

    function obterPersonalizados() {
        const obj = ns.app?.obterCampanha?.()?.iconesPersonalizados;
        return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : {};
    }

    function obterPadrao(chave) {
        return MAPA_CATALOGO.get(chave)?.padrao || "";
    }

    function obterRotulo(chave) {
        return MAPA_CATALOGO.get(chave)?.rotulo || chave;
    }

    function obterImagem(chave) {
        const raw = obterPersonalizados()[chave];
        if (typeof raw !== "string") return "";
        if (!PREFIXOS_IMAGEM_VALIDOS.some(p => raw.startsWith(p))) return "";
        return raw;
    }

    function criar(chave, { classe = "", titulo = "" } = {}) {
        const src = obterImagem(chave) || obterPadrao(chave);
        const img = document.createElement("img");
        img.className = "icone-img" + (classe ? ` ${classe}` : "");
        img.src = src;
        img.alt = obterRotulo(chave);
        img.draggable = false;
        img.dataset.iconeChave = chave;
        if (titulo) img.title = titulo;
        return img;
    }

    function assinaturaIcone(chave) {
        const imgSrc = obterImagem(chave);
        if (!imgSrc) return `padrao:${obterPadrao(chave)}`;
        return `img:${imgSrc.length}:${imgSrc.slice(-24)}`;
    }

    function aplicarEstaticos(raiz = document) {
        if (!raiz?.querySelectorAll) return;
        raiz.querySelectorAll("[data-icone]").forEach(el => {
            const chave = el.dataset.icone;
            if (!chave || !MAPA_CATALOGO.has(chave)) return;
            const sig = assinaturaIcone(chave);
            if (el.dataset.iconeAplicado === sig) return;
            el.replaceChildren(criar(chave));
            el.dataset.iconeAplicado = sig;
        });
    }

    function salvar(chave, valorOuNull) {
        const cM = ns.app.obterCampanhaMestreCompleta?.() || ns.app.obterCampanha();
        if (!ns.permissions.ehMestre() || !cM) return;

        if (chave === "*") {
            cM.iconesPersonalizados = {};
        } else {
            const atual = cM.iconesPersonalizados && typeof cM.iconesPersonalizados === "object" && !Array.isArray(cM.iconesPersonalizados)
                ? { ...cM.iconesPersonalizados }
                : {};
            if (valorOuNull) atual[chave] = valorOuNull;
            else delete atual[chave];
            cM.iconesPersonalizados = atual;
        }

        ns.app.emitirPatch("campanha", "", "iconesPersonalizados", cM.iconesPersonalizados);
        ns.app.agendarSalvamento();
        ns.app.renderizarTudo();
        renderizarEditor();
        ns.app.definirStatus("Ícones personalizados atualizados!");
    }

    function renderizarEditor() {
        const lista = document.getElementById("icones-personalizados-lista");
        if (!lista) return;
        lista.innerHTML = "";

        const grupos = [];
        CATALOGO.forEach(item => {
            if (!grupos.includes(item.grupo)) grupos.push(item.grupo);
        });

        grupos.forEach(nomeGrupo => {
            const h3 = document.createElement("h3");
            h3.textContent = nomeGrupo;
            lista.appendChild(h3);

            CATALOGO.filter(it => it.grupo === nomeGrupo).forEach(item => {
                const temImg = Boolean(obterImagem(item.chave));

                const card = document.createElement("div");
                card.className = "card-icone-personalizado";

                const preview = document.createElement("div");
                preview.className = "icone-preview-box";
                preview.appendChild(criar(item.chave));

                const info = document.createElement("div");
                const st = document.createElement("strong");
                st.textContent = item.rotulo;
                const sm = document.createElement("small");
                sm.className = "texto-suave";
                sm.style.display = "block";
                sm.textContent = temImg ? "Imagem personalizada enviada" : "Padrão: arte própria TWD";
                info.append(st, sm);

                const acoes = document.createElement("div");
                acoes.className = "acoes-icone";

                const input = document.createElement("input");
                input.type = "file";
                input.hidden = true;
                input.className = "input-icone-arquivo";
                input.dataset.chave = item.chave;
                input.accept = "image/png,image/jpeg,image/webp,image/gif";
                input.addEventListener("change", async () => {
                    const arq = input.files?.[0];
                    input.value = "";
                    if (!arq) return;
                    if (arq.size > MAX_UPLOAD_BYTES) {
                        alert("O arquivo deve ter no máximo 2 MB.");
                        return;
                    }
                    try {
                        const { dataUrl } = await ns.imagens.comprimirIcone(arq, 64);
                        if (dataUrl.length > MAX_DATAURL_CHARS) {
                            alert("Imagem muito grande mesmo após a redução. Use uma imagem mais simples.");
                            return;
                        }
                        salvar(item.chave, dataUrl);
                    } catch (err) {
                        alert(err?.message || "Erro ao processar a imagem do ícone.");
                    }
                });

                const btnEnviar = document.createElement("button");
                btnEnviar.type = "button";
                btnEnviar.className = "btn-mini";
                btnEnviar.textContent = "Enviar Imagem";
                btnEnviar.addEventListener("click", () => input.click());

                const btnRestaurar = document.createElement("button");
                btnRestaurar.type = "button";
                btnRestaurar.className = "btn-mini btn-secundario";
                btnRestaurar.textContent = "Restaurar Padrão";
                btnRestaurar.disabled = !temImg;
                btnRestaurar.addEventListener("click", () => salvar(item.chave, null));

                acoes.append(input, btnEnviar, btnRestaurar);
                card.append(preview, info, acoes);
                lista.appendChild(card);
            });
        });
    }

    function abrirEditor() {
        if (!ns.permissions.ehMestre()) return;
        const modal = document.getElementById("modal-icones-personalizados");
        if (!modal) return;
        renderizarEditor();
        if (!modal.open) modal.showModal();
    }

    function inicializar() {
        document.getElementById("escudo-btn-icones")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            abrirEditor();
        });
        document.getElementById("btn-icones-restaurar-todos")?.addEventListener("click", () => {
            if (!ns.permissions.ehMestre()) return;
            if (!confirm("Restaurar todos os ícones personalizados para a arte padrão TWD?")) return;
            salvar("*");
        });
    }

    ns.icones = {
        CATALOGO,
        obterPadrao,
        obterRotulo,
        obterImagem,
        criar,
        aplicarEstaticos,
        abrirEditor,
        inicializar
    };

})(window.TWDCampanha);
