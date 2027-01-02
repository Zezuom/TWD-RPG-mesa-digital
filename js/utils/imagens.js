/* =====================================
   COMPRESSÃO DE IMAGENS — SUÍTE TWD RPG
   Redimensiona para máx. 300x300px e converte para WebP (q=0.75)
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const PLACEHOLDER_FOTO = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
            <rect width="160" height="160" fill="#d8ccb4"/>
            <circle cx="80" cy="58" r="28" fill="#8b775e"/>
            <path d="M26 146c4-31 24-48 54-48s50 17 54 48" fill="#8b775e"/>
            <text x="80" y="153" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#f1e4ce">SEM FOTO</text>
        </svg>`
    );

    function comprimirFotoWebP(arquivo, maxDim = 300, qualidade = 0.75) {
        return new Promise((resolve, reject) => {
            const tiposValidos = ["image/jpeg", "image/png", "image/webp"];
            if (!arquivo || !tiposValidos.includes(arquivo.type)) {
                reject(new Error("Formato inválido. Selecione uma imagem JPG, PNG ou WebP."));
                return;
            }

            const leitor = new FileReader();
            leitor.onerror = () => reject(new Error("Falha ao ler o arquivo de imagem."));
            leitor.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("Arquivo de imagem inválido ou corrompido."));
                img.onload = () => {
                    let largura = img.naturalWidth || img.width;
                    let altura = img.naturalHeight || img.height;

                    if (largura > maxDim || altura > maxDim) {
                        const escala = Math.min(maxDim / largura, maxDim / altura);
                        largura = Math.max(1, Math.round(largura * escala));
                        altura = Math.max(1, Math.round(altura * escala));
                    }

                    const canvas = document.createElement("canvas");
                    canvas.width = largura;
                    canvas.height = altura;
                    const ctx = canvas.getContext("2d");

                    // Fundo neutro caso PNG/WebP tenha transparência
                    ctx.fillStyle = "#d8ccb4";
                    ctx.fillRect(0, 0, largura, altura);
                    ctx.drawImage(img, 0, 0, largura, altura);

                    let dataUrl = canvas.toDataURL("image/webp", qualidade);
                    let formato = "webp";
                    if (!dataUrl.startsWith("data:image/webp")) {
                        dataUrl = canvas.toDataURL("image/jpeg", qualidade);
                        formato = "jpeg";
                    }

                    resolve({
                        dataUrl,
                        largura,
                        altura,
                        formato,
                        tamanhoBytes: Math.round((dataUrl.length * 3) / 4)
                    });
                };
                img.src = String(leitor.result);
            };
            leitor.readAsDataURL(arquivo);
        });
    }

    function comprimirIcone(arquivo, maxDim = 64) {
        return new Promise((resolve, reject) => {
            const tiposValidos = ["image/jpeg", "image/png", "image/webp", "image/gif"];
            if (!arquivo || !tiposValidos.includes(arquivo.type)) {
                reject(new Error("Formato inválido. Selecione uma imagem PNG, JPG, WebP ou GIF."));
                return;
            }

            const leitor = new FileReader();
            leitor.onerror = () => reject(new Error("Falha ao ler o arquivo de imagem."));
            leitor.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("Arquivo de imagem inválido ou corrompido."));
                img.onload = () => {
                    let largura = img.naturalWidth || img.width;
                    let altura = img.naturalHeight || img.height;

                    if (largura > maxDim || altura > maxDim) {
                        const escala = Math.min(maxDim / largura, maxDim / altura);
                        largura = Math.max(1, Math.round(largura * escala));
                        altura = Math.max(1, Math.round(altura * escala));
                    }

                    const canvas = document.createElement("canvas");
                    canvas.width = largura;
                    canvas.height = altura;
                    const ctx = canvas.getContext("2d");
                    ctx.clearRect(0, 0, largura, altura);
                    ctx.drawImage(img, 0, 0, largura, altura);

                    let dataUrl = canvas.toDataURL("image/webp", 0.9);
                    let formato = "webp";
                    if (!dataUrl.startsWith("data:image/webp")) {
                        dataUrl = canvas.toDataURL("image/png");
                        formato = "png";
                    }

                    resolve({
                        dataUrl,
                        largura,
                        altura,
                        formato,
                        tamanhoBytes: Math.round((dataUrl.length * 3) / 4)
                    });
                };
                img.src = String(leitor.result);
            };
            leitor.readAsDataURL(arquivo);
        });
    }

    function redimensionarCenarioParaUpload(arquivo, maxLargura = 1920, qualidade = 0.82) {
        return new Promise((resolve, reject) => {
            const tiposValidos = ["image/jpeg", "image/png", "image/webp", "image/gif"];
            if (!arquivo || !tiposValidos.includes(arquivo.type)) {
                reject(new Error("Formato inválido. Selecione uma imagem JPG, PNG, WebP ou GIF."));
                return;
            }
            const leitor = new FileReader();
            leitor.onerror = () => reject(new Error("Falha ao ler o arquivo de imagem."));
            leitor.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("Arquivo de imagem inválido ou corrompido."));
                img.onload = () => {
                    let largura = img.naturalWidth || img.width;
                    let altura = img.naturalHeight || img.height;
                    if (largura > maxLargura) {
                        const escala = maxLargura / largura;
                        largura = Math.max(1, Math.round(largura * escala));
                        altura = Math.max(1, Math.round(altura * escala));
                    }
                    const canvas = document.createElement("canvas");
                    canvas.width = largura;
                    canvas.height = altura;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0, largura, altura);

                    const concluir = (mimeType, extensao) => {
                        const dataUrl = canvas.toDataURL(mimeType, qualidade);
                        if (typeof canvas.toBlob === "function") {
                            canvas.toBlob((blob) => {
                                resolve({ blob, dataUrl, mimeType, extensao, largura, altura });
                            }, mimeType, qualidade);
                        } else {
                            resolve({ blob: null, dataUrl, mimeType, extensao, largura, altura });
                        }
                    };
                    const testeWebp = canvas.toDataURL("image/webp", qualidade);
                    if (testeWebp.startsWith("data:image/webp")) {
                        concluir("image/webp", ".webp");
                    } else {
                        concluir("image/jpeg", ".jpg");
                    }
                };
                img.src = String(leitor.result);
            };
            leitor.readAsDataURL(arquivo);
        });
    }

    async function enviarMidiaParaServidor(categoria, blobOuFile, nomeArquivo = "midia.webp") {
        const lanAtivo = Boolean(window.location.protocol.startsWith("http") && ns.lanWs?.obterEstado?.()?.infoServidor?.ativo);
        if (!lanAtivo) {
            return { ok: false, motivo: "sem-lan" };
        }
        try {
            const token = ns.lanWs?.obterUploadToken?.() || "";
            const url = `/api/upload?categoria=${encodeURIComponent(categoria)}&nome=${encodeURIComponent(nomeArquivo)}`;
            const headers = {
                "Content-Type": blobOuFile.type || (categoria === "audio" ? "audio/mpeg" : "image/webp")
            };
            if (token) headers["x-twd-gm-token"] = token;
            const resp = await fetch(url, { method: "POST", headers, body: blobOuFile });
            const json = await resp.json().catch(() => ({}));
            if (!resp.ok || !json.ok) {
                return { ok: false, erro: json.erro || `Falha HTTP ${resp.status}` };
            }
            return { ok: true, url: json.url, nome: json.nome, tamanho: json.tamanho };
        } catch (err) {
            return { ok: false, erro: err?.message || "Erro de rede no upload." };
        }
    }

    function comprimirImagemItem(arquivo, maxDim = 384, qualidade = 0.82) {
        return new Promise((resolve, reject) => {
            const tiposValidos = ["image/jpeg", "image/png", "image/webp", "image/gif"];
            if (!arquivo || !tiposValidos.includes(arquivo.type)) {
                reject(new Error("Formato inválido. Selecione uma imagem PNG, WebP, JPG ou GIF."));
                return;
            }
            const leitor = new FileReader();
            leitor.onerror = () => reject(new Error("Falha ao ler o arquivo de imagem."));
            leitor.onload = () => {
                const img = new Image();
                img.onerror = () => reject(new Error("Arquivo de imagem inválido ou corrompido."));
                img.onload = () => {
                    let largura = img.naturalWidth || img.width;
                    let altura = img.naturalHeight || img.height;
                    if (largura > maxDim || altura > maxDim) {
                        const escala = Math.min(maxDim / largura, maxDim / altura);
                        largura = Math.max(1, Math.round(largura * escala));
                        altura = Math.max(1, Math.round(altura * escala));
                    }
                    const canvas = document.createElement("canvas");
                    canvas.width = largura;
                    canvas.height = altura;
                    const ctx = canvas.getContext("2d");
                    ctx.clearRect(0, 0, largura, altura);
                    ctx.drawImage(img, 0, 0, largura, altura);

                    const testeWebp = canvas.toDataURL("image/webp", qualidade);
                    const mimeType = testeWebp.startsWith("data:image/webp") ? "image/webp" : "image/png";
                    const extensao = mimeType === "image/webp" ? ".webp" : ".png";
                    const dataUrl = mimeType === "image/webp" ? testeWebp : canvas.toDataURL("image/png");
                    const tamanhoBytes = Math.round((dataUrl.length * 3) / 4);

                    if (typeof canvas.toBlob === "function") {
                        canvas.toBlob((blob) => {
                            resolve({ blob, dataUrl, mimeType, extensao, largura, altura, tamanhoBytes });
                        }, mimeType, qualidade);
                    } else {
                        resolve({ blob: null, dataUrl, mimeType, extensao, largura, altura, tamanhoBytes });
                    }
                };
                img.src = String(leitor.result);
            };
            leitor.readAsDataURL(arquivo);
        });
    }

    ns.imagens = {
        PLACEHOLDER_FOTO,
        comprimirFotoWebP,
        comprimirIcone,
        comprimirImagemItem,
        redimensionarCenarioParaUpload,
        enviarMidiaParaServidor
    };

})(window.TWDCampanha);
