/* =====================================
   COMPACTAÇÃO SDP+ICE E QR CODE SVG OFFLINE
   100% Vanilla JS — zero dependências externas / CDN
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    /* -----------------------------
       Base64URL <-> Uint8Array
    ----------------------------- */

    function bytesParaBase64Url(bytes) {
        let bin = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    function base64UrlParaBytes(str) {
        let b64 = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
        while (b64.length % 4) b64 += "=";
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
    }

    async function compactarPacoteSinal(obj) {
        const json = JSON.stringify(obj);
        const raw = new TextEncoder().encode(json);

        if (typeof CompressionStream === "function") {
            try {
                const cs = new CompressionStream("deflate-raw");
                const writer = cs.writable.getWriter();
                writer.write(raw);
                writer.close();
                const buf = await new Response(cs.readable).arrayBuffer();
                return "TWD1." + bytesParaBase64Url(new Uint8Array(buf));
            } catch (_err) {
                // cai para fallback sem compressão
            }
        }
        return "TWD0." + bytesParaBase64Url(raw);
    }

    async function descompactarPacoteSinal(codigoBruto) {
        const codigo = String(codigoBruto || "").trim().replace(/\s+/g, "");
        if (!codigo) throw new Error("Cole um código de conexão válido.");

        if (codigo.startsWith("TWD1.")) {
            if (typeof DecompressionStream !== "function") {
                throw new Error("Seu navegador não suporta descompressão Deflate para este código.");
            }
            const bytes = base64UrlParaBytes(codigo.slice(5));
            const ds = new DecompressionStream("deflate-raw");
            const writer = ds.writable.getWriter();
            writer.write(bytes);
            writer.close();
            const buf = await new Response(ds.readable).arrayBuffer();
            return JSON.parse(new TextDecoder().decode(buf));
        }

        if (codigo.startsWith("TWD0.")) {
            const bytes = base64UrlParaBytes(codigo.slice(5));
            return JSON.parse(new TextDecoder().decode(bytes));
        }

        // Tenta JSON puro por compatibilidade
        if (codigo.startsWith("{")) {
            return JSON.parse(codigo);
        }

        throw new Error("Formato de código não reconhecido (esperado prefixo TWD1. ou TWD0.).");
    }


    /* -----------------------------
       Gerador de QR Code SVG Offline (ECC Nível L, Byte Mode)
       Suporta Versões 1 a 28 (~1585 bytes)
    ----------------------------- */

    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    (function initGF() {
        let x = 1;
        for (let i = 0; i < 255; i++) {
            GF_EXP[i] = x;
            GF_LOG[x] = i;
            x <<= 1;
            if (x & 0x100) x ^= 0x11d;
        }
        for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
    })();

    function gfMul(a, b) {
        return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
    }

    function rsPolyMul(p, q) {
        const res = new Uint8Array(p.length + q.length - 1);
        for (let i = 0; i < p.length; i++) {
            for (let j = 0; j < q.length; j++) {
                res[i + j] ^= gfMul(p[i], q[j]);
            }
        }
        return res;
    }

    function rsGenerator(ecLen) {
        let g = new Uint8Array([1]);
        for (let i = 0; i < ecLen; i++) {
            g = rsPolyMul(g, new Uint8Array([1, GF_EXP[i]]));
        }
        return g;
    }

    function rsEncode(data, ecLen) {
        const gen = rsGenerator(ecLen);
        const res = new Uint8Array(data.length + ecLen);
        res.set(data);
        for (let i = 0; i < data.length; i++) {
            const coef = res[i];
            if (coef !== 0) {
                for (let j = 0; j < gen.length; j++) {
                    res[i + j] ^= gfMul(gen[j], coef);
                }
            }
        }
        return res.slice(data.length);
    }

    // [totalDataCodewords, ecPerBlock, [[numBlocks, dataPerBlock], ...]] — ECC L (versões 1..28)
    const QR_BLOCKS_L = [
        null,
        [19, 7, [[1, 19]]],
        [34, 10, [[1, 34]]],
        [55, 15, [[1, 55]]],
        [80, 20, [[1, 80]]],
        [108, 26, [[1, 108]]],
        [136, 18, [[2, 68]]],
        [156, 20, [[2, 78]]],
        [194, 24, [[2, 97]]],
        [232, 30, [[2, 116]]],
        [274, 18, [[2, 68], [2, 69]]],
        [324, 20, [[4, 81]]],
        [370, 24, [[2, 92], [2, 93]]],
        [428, 26, [[4, 107]]],
        [461, 30, [[3, 115], [1, 116]]],
        [523, 22, [[5, 87], [1, 88]]],
        [589, 24, [[5, 98], [1, 99]]],
        [647, 28, [[1, 107], [5, 108]]],
        [721, 30, [[5, 120], [1, 121]]],
        [795, 28, [[3, 113], [4, 114]]],
        [861, 28, [[3, 107], [5, 108]]],
        [932, 28, [[4, 116], [4, 117]]],
        [1006, 28, [[2, 111], [7, 112]]],
        [1094, 30, [[4, 121], [5, 122]]],
        [1174, 30, [[6, 117], [4, 118]]],
        [1276, 26, [[8, 106], [4, 107]]],
        [1370, 28, [[10, 114], [2, 115]]],
        [1468, 30, [[8, 122], [4, 123]]],
        [1531, 30, [[3, 117], [10, 118]]]
    ];

    const ALIGN_POS = [
        null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
        [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
        [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
        [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
        [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122]
    ];

    function bchBits(data, poly, len) {
        let d = data << len;
        const polyLen = poly.toString(2).length;
        while (d.toString(2).length >= polyLen) {
            d ^= poly << (d.toString(2).length - polyLen);
        }
        return (data << len) | d;
    }

    function criarMatrizQR(texto) {
        const bytes = new TextEncoder().encode(texto);
        let ver = 0;
        for (let v = 1; v < QR_BLOCKS_L.length; v++) {
            const lenBits = v < 10 ? 8 : 16;
            const capBytes = Math.floor((QR_BLOCKS_L[v][0] * 8 - 4 - lenBits) / 8);
            if (bytes.length <= capBytes) {
                ver = v;
                break;
            }
        }
        if (ver === 0) return null;

        const [totalData, ecLen, blockSpec] = QR_BLOCKS_L[ver];
        const bits = [];
        const pushBits = (val, n) => {
            for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
        };

        // Mode indicator: Byte (0100)
        pushBits(0b0100, 4);
        pushBits(bytes.length, ver < 10 ? 8 : 16);
        for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

        // Terminator & byte alignment
        const maxBits = totalData * 8;
        const term = Math.min(4, maxBits - bits.length);
        pushBits(0, term);
        while (bits.length % 8 !== 0) bits.push(0);

        const dataCW = new Uint8Array(totalData);
        let idxCW = 0;
        for (let i = 0; i < bits.length; i += 8) {
            let b = 0;
            for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
            dataCW[idxCW++] = b;
        }
        let padToggle = 0;
        while (idxCW < totalData) {
            dataCW[idxCW++] = padToggle === 0 ? 0xEC : 0x11;
            padToggle ^= 1;
        }

        // Split into blocks and compute RS ECC
        const dataBlocks = [];
        const ecBlocks = [];
        let offset = 0;
        for (const [count, size] of blockSpec) {
            for (let k = 0; k < count; k++) {
                const blk = dataCW.slice(offset, offset + size);
                offset += size;
                dataBlocks.push(blk);
                ecBlocks.push(rsEncode(blk, ecLen));
            }
        }

        // Interleave codewords
        const stream = [];
        const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
        for (let i = 0; i < maxDataLen; i++) {
            for (const blk of dataBlocks) if (i < blk.length) stream.push(blk[i]);
        }
        for (let i = 0; i < ecLen; i++) {
            for (const blk of ecBlocks) stream.push(blk[i]);
        }

        // Build matrix
        const size = ver * 4 + 17;
        const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
        const func = Array.from({ length: size }, () => new Uint8Array(size));

        const setFunc = (r, c, v) => {
            if (r < 0 || c < 0 || r >= size || c >= size) return;
            mod[r][c] = v ? 1 : 0;
            func[r][c] = 1;
        };

        const placeFinder = (r0, c0) => {
            for (let r = -1; r <= 7; r++) {
                for (let c = -1; c <= 7; c++) {
                    const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
                    const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                    setFunc(r0 + r, c0 + c, dark);
                }
            }
        };

        placeFinder(0, 0);
        placeFinder(0, size - 7);
        placeFinder(size - 7, 0);

        // Timing patterns
        for (let i = 8; i < size - 8; i++) {
            setFunc(6, i, i % 2 === 0);
            setFunc(i, 6, i % 2 === 0);
        }

        // Alignment patterns
        const ap = ALIGN_POS[ver];
        for (const r of ap) {
            for (const c of ap) {
                if (func[r][c]) continue;
                for (let dr = -2; dr <= 2; dr++) {
                    for (let dc = -2; dc <= 2; dc++) {
                        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
                        setFunc(r + dr, c + dc, dark);
                    }
                }
            }
        }

        // Dark module
        setFunc(size - 8, 8, true);

        // Reserve format info
        for (let i = 0; i < 9; i++) {
            if (i !== 6) { setFunc(8, i, false); setFunc(i, 8, false); }
        }
        for (let i = 0; i < 8; i++) {
            setFunc(8, size - 1 - i, false);
            if (i < 7) setFunc(size - 1 - i, 8, false);
        }

        // Reserve version info (>=7)
        if (ver >= 7) {
            const vBits = bchBits(ver, 0b1111100100101, 12);
            for (let i = 0; i < 18; i++) {
                const bit = ((vBits >>> i) & 1) === 1;
                const a = size - 11 + (i % 3);
                const b = Math.floor(i / 3);
                setFunc(a, b, bit);
                setFunc(b, a, bit);
            }
        }

        // Place data bits (zigzag) + mask pattern 0 ((r + c) % 2 === 0)
        const allBits = [];
        for (const b of stream) {
            for (let i = 7; i >= 0; i--) allBits.push((b >>> i) & 1);
        }

        let bitIdx = 0;
        let up = true;
        for (let c = size - 1; c > 0; c -= 2) {
            if (c === 6) c--;
            for (let step = 0; step < size; step++) {
                const r = up ? size - 1 - step : step;
                for (let dx = 0; dx < 2; dx++) {
                    const cc = c - dx;
                    if (!func[r][cc]) {
                        let bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
                        if ((r + cc) % 2 === 0) bit ^= 1;
                        mod[r][cc] = bit;
                    }
                }
            }
            up = !up;
        }

        // Write Format info for ECC L (01) and Mask 0 (000)
        const fmt = bchBits(0b01000, 0b10100110111, 10) ^ 0b101010000010010;
        const fmtBit = i => ((fmt >>> i) & 1) === 1;
        for (let i = 0; i < 6; i++) setFunc(8, i, fmtBit(14 - i));
        setFunc(8, 7, fmtBit(8));
        setFunc(8, 8, fmtBit(7));
        setFunc(7, 8, fmtBit(6));
        for (let i = 9; i < 15; i++) setFunc(14 - i, 8, fmtBit(14 - i));

        for (let i = 0; i < 8; i++) setFunc(8, size - 1 - i, fmtBit(i));
        for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, fmtBit(14 - i));

        return { mod, size, ver };
    }

    function gerarQRCodeSVG(texto, tamanhoPx = 220) {
        const res = criarMatrizQR(String(texto || ""));
        if (!res) {
            return `<div class="qr-indisponivel">Código muito grande para QR Code (${String(texto || "").length} caracteres). Use o botão <strong>Copiar Código</strong> ao lado!</div>`;
        }
        const { mod, size } = res;
        const quiet = 4;
        const total = size + quiet * 2;
        const paths = [];
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (mod[r][c] === 1) {
                    paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
                }
            }
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${tamanhoPx}" height="${tamanhoPx}" shape-rendering="crispEdges" role="img" aria-label="QR Code de pareamento"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths.join("")}" fill="#1a1410"/></svg>`;
    }

    async function escanearQRCodeCamera(videoEl) {
        if (!("BarcodeDetector" in window)) {
            throw new Error("Leitura por câmera (BarcodeDetector) não suportada neste navegador. Cole o código no campo de texto.");
        }
        const detector = new BarcodeDetector({ formats: ["qr_code"] });
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        videoEl.srcObject = stream;
        await videoEl.play();

        return new Promise((resolve, reject) => {
            let encerrado = false;
            const parar = () => {
                encerrado = true;
                stream.getTracks().forEach(t => t.stop());
                videoEl.srcObject = null;
            };

            const tick = async () => {
                if (encerrado) return;
                try {
                    const codes = await detector.detect(videoEl);
                    if (codes && codes.length > 0 && codes[0].rawValue) {
                        parar();
                        resolve(codes[0].rawValue);
                        return;
                    }
                } catch (_err) {
                    parar();
                    reject(new Error("Erro ao ler QR Code."));
                    return;
                }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);

            setTimeout(() => {
                if (!encerrado) {
                    parar();
                    reject(new Error("Tempo esgotado na leitura da câmera."));
                }
            }, 30000);
        });
    }

    ns.signaling = {
        compactarPacoteSinal,
        descompactarPacoteSinal,
        gerarQRCodeSVG,
        escanearQRCodeCamera
    };

})(window.TWDCampanha);
