/* =====================================
   BIBLIOTECA DE ÍCONES SVG INLINE — TWD RPG
   Ilustrações vetoriais próprias com traço rústico/temático
   alinhadas à paleta da ficha (#71382f, #30271f, #f1e4ce, #d8c49b).
   Substitui completamente qualquer emoji padrão Unicode.
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

(function (ns) {
    "use strict";

    const CATALOGO_SVG = {
        // Períodos do dia
        "periodo-manha": `<circle cx="12" cy="14" r="4" fill="#e0a63b" fill-opacity="0.25" stroke="currentColor" stroke-width="1.9"/><path d="M12 4v3M5.6 7.6l2.1 2.1M18.4 7.6l-2.1 2.1M3 17h18M6 20h12" stroke="currentColor" stroke-width="1.8"/>`,
        "periodo-tarde": `<circle cx="12" cy="12" r="4.3" fill="#e0a63b" fill-opacity="0.3" stroke="currentColor" stroke-width="1.9"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" stroke="currentColor" stroke-width="1.8"/>`,
        "periodo-anoitecer": `<path d="M16.5 14a5.5 5.5 0 0 1-7-7 6.5 6.5 0 1 0 7 7z" fill="#b5451d" fill-opacity="0.25" stroke="currentColor" stroke-width="1.8"/><path d="M3 18h18M6 21h12" stroke="currentColor" stroke-width="1.7"/>`,
        "periodo-noite": `<path d="M18.2 14.8A7 7 0 0 1 9.2 5.8a7.2 7.2 0 1 0 9 9z" fill="#1f4e79" fill-opacity="0.22" stroke="currentColor" stroke-width="1.9"/><path d="M16.5 4.8v2.6M15.2 6.1h2.6M20 8.5v1.8M19.1 9.4h1.8" stroke="currentColor" stroke-width="1.6"/>`,

        // Relógio e Timer
        "relogio": `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7v5.2l3.4 2" stroke="currentColor" stroke-width="1.9"/>`,
        "ampulheta": `<path d="M6 3h12M6 21h12M7.5 3v3.5L12 12l4.5-5.5V3M7.5 21v-3.5L12 12l4.5 5.5V21" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M9.4 18h5.2L12 14.8z" fill="currentColor" opacity="0.45"/>`,
        "play": `<polygon points="7,5 19,12 7,19" fill="currentColor" stroke="currentColor" stroke-width="1.4"/>`,
        "pause": `<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/>`,
        "stop": `<rect x="6" y="6" width="12" height="12" rx="1.2" fill="currentColor"/>`,
        "mais-tempo": `<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="1.9"/>`,
        "alerta-sino": `<path d="M18 16v-4.5a6 6 0 1 0-12 0V16l-2 2.2h16L18 16z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/><path d="M10 20a2 2 0 0 0 4 0" stroke="currentColor" stroke-width="1.8"/>`,

        // Cenários e Pinos (Hotspots)
        "cenario-galeria": `<rect x="3" y="4" width="18" height="16" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8.5" cy="9.2" r="1.6" fill="currentColor"/><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "pino-saida": `<path d="M10 4H5v16h5M14 8l5 4-5 4M9 12h10" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "pino-errantes": `<path d="M12 3a6.5 6.5 0 0 0-5.4 10.1L7.5 18h9l.9-4.9A6.5 6.5 0 0 0 12 3z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><circle cx="9.6" cy="10.4" r="1.2" fill="currentColor"/><circle cx="14.4" cy="10.4" r="1.2" fill="currentColor"/><path d="M10 15.2v2.4M12 15v2.6M14 15.2v2.4M9.5 21h5" stroke="currentColor" stroke-width="1.6"/>`,
        "pino-suprimentos": `<path d="M4 8.5L12 4l8 4.5v7.5L12 20.5 4 16V8.5z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M4 8.5L12 13l8-4.5M12 13v7.5" stroke="currentColor" stroke-width="1.7"/>`,
        "pino-perigo": `<path d="M12 3.5L21 19.5H3L12 3.5z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.9"/><path d="M12 9.5v4.5M12 16.8v.6" stroke="currentColor" stroke-width="2"/>`,
        "pino-veiculo": `<path d="M4.5 13l2-5h11l2 5v4.5h-2v1.2h-2v-1.2h-7v1.2h-2v-1.2h-2V13z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 13h11M7.8 15.5h.6M15.6 15.5h.6" stroke="currentColor" stroke-width="1.9"/>`,
        "pino-pdi": `<polygon points="12,3 14.8,8.7 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.7" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.7"/>`,
        "olho-visivel": `<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.7" fill="currentColor"/>`,
        "olho-oculto": `<path d="M3 3l18 18M10.5 6.3A10 10 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.1 3.7M6.3 7.6A15.8 15.8 0 0 0 2.5 12s3.5 6 9.5 6c1.4 0 2.7-.3 3.9-.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.9 10a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "upload": `<path d="M12 16V4M7.5 8.5L12 4l4.5 4.5M4 17v2.5h16V17" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "zoom-in": `<circle cx="10.5" cy="10.5" r="6.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M15.2 15.2L20 20M10.5 7.7v5.6M7.7 10.5h5.6" stroke="currentColor" stroke-width="1.9"/>`,

        // Clima, Áudio e Spotlight
        "clima-limpo": `<circle cx="12" cy="12" r="4.2" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18" stroke="currentColor" stroke-width="1.7"/>`,
        "clima-chuvisco": `<path d="M6.5 13.5a3.8 3.8 0 0 1 .4-7.6A5 5 0 0 1 16.8 7.3a3.3 3.3 0 0 1-.2 6.2H6.5z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><circle cx="8" cy="16.8" r="1" fill="currentColor"/><circle cx="11.2" cy="19.2" r="1" fill="currentColor"/><circle cx="14.2" cy="16.6" r="1" fill="currentColor"/><circle cx="16.8" cy="19" r="1" fill="currentColor"/>`,
        "clima-chuva": `<path d="M6.5 14a4 4 0 0 1 .4-7.9A5.2 5.2 0 0 1 17 7.6a3.4 3.4 0 0 1-.2 6.4H6.5z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 17l-1.2 3M12.5 17l-1.2 3M16.5 17l-1.2 3" stroke="currentColor" stroke-width="1.8"/>`,
        "clima-neblina": `<path d="M3 8h13M6 12h15M3 16h14M8 20h10" stroke="currentColor" stroke-width="1.9"/>`,
        "clima-anoitecer": `<path d="M3 16h18M7 16a5 5 0 0 1 10 0M12 5v2.5M6.3 8.2l1.6 1.6M17.7 8.2l-1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "clima-escuridao": `<path d="M17.5 15.2A6.5 6.5 0 0 1 8.8 6.5a6.8 6.8 0 1 0 8.7 8.7z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.9"/>`,
        "audio-ativo": `<polygon points="4,9 8.5,9 13,5 13,19 8.5,15 4,15" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.8 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "audio-mudo": `<polygon points="4,9 8.5,9 13,5 13,19 8.5,15 4,15" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.9"/>`,
        "audio-efeito": `<path d="M3 12h3l2.2-6 3.5 12 2.8-8 2.2 2H21" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "etiqueta": `<path d="M3.5 12.2V5.5a1 1 0 0 1 1-1h6.7l9.3 9.3-7.7 7.7-9.3-9.3z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><circle cx="7.8" cy="8.2" r="1.3" fill="currentColor"/>`,
        "spotlight": `<rect x="3" y="4.5" width="18" height="12.5" rx="1.4" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><path d="M8 20h8M12 17v3M8 9.5L12 7l4 2.5v3L12 15l-4-2.5z" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
        "nevoa-mapa": `<path d="M3 7h18M3 12h8M16 12h5M3 17h12M18 17h3" stroke="currentColor" stroke-width="1.8"/><path d="M7.5 14a3.2 3.2 0 0 1 .4-6.3A4.2 4.2 0 0 1 16 8.8a2.8 2.8 0 0 1-.2 5.2H7.5z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.6"/>`,
        "preset-cena": `<polygon points="12,3 21,8 12,13 3,8" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8"/><path d="M3 12.5l9 5 9-5M3 17l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,

        // Interações Mestre <-> Jogador
        "dado-teste": `<rect x="4" y="4" width="16" height="16" rx="3" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.9"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/>`,
        "sinal-agir": `<path d="M7.5 12.5V6.5a1.5 1.5 0 0 1 3 0v4M10.5 10.5V4.8a1.5 1.5 0 0 1 3 0v5.7M13.5 10.5V6a1.5 1.5 0 0 1 3 0v5.8M16.5 11.2V8.2a1.5 1.5 0 0 1 3 0v5.3c0 4-2.8 7-6.5 7-2.6 0-4.6-1.4-6-3.7l-2.3-3.8a1.4 1.4 0 0 1 2.2-1.7l1.6 1.7" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.7"/>`,
        "sinal-duvida": `<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17h-7l-4.5 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M10.2 9.2a1.9 1.9 0 0 1 3.7.4c0 1.3-1.9 1.6-1.9 2.9M12 14.7v.5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "limpar-sinal": `<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.1"/>`,

        // Interações Jogador <-> Jogador
        "ajuda-mao": `<path d="M6 15l3.5-3.5L13 15M18 9l-3.5 3.5L11 9M3 12l4 4M21 12l-4-4M12 4v3M12 17v3" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "ancora": `<circle cx="12" cy="5.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.7V20M7.5 10.5h9M5 14a7 7 0 0 0 14 0" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "mural": `<rect x="3" y="4.5" width="18" height="15" rx="1.2" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 9h5M6.5 12.5h11M6.5 16h7" stroke="currentColor" stroke-width="1.7"/><circle cx="16.5" cy="8.5" r="1.4" fill="currentColor"/>`,

        // Interações Jogador <-> PNJ
        "em-cena": `<circle cx="12" cy="8" r="3.6" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/>`,
        "nota-privada": `<path d="M5 3.5h10.5L19 7v13.5H5V3.5z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><path d="M15 3.5V7.5h4M8 11h8M8 14.5h6" stroke="currentColor" stroke-width="1.7"/>`,
        "postura-hostil": `<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8-8 9.2-4.6-1.2-8-4.4-8-9.2V6.5L12 3z" fill="#8b3028" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8"/><path d="M9 10l6 5M15 10l-6 5" stroke="currentColor" stroke-width="1.9"/>`,
        "postura-desconfiado": `<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8-8 9.2-4.6-1.2-8-4.4-8-9.2V6.5L12 3z" fill="#b5451d" fill-opacity="0.24" stroke="currentColor" stroke-width="1.8"/><path d="M12 8.5v4.5M12 15.8v.6" stroke="currentColor" stroke-width="2"/>`,
        "postura-neutro": `<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8-8 9.2-4.6-1.2-8-4.4-8-9.2V6.5L12 3z" fill="#a88e5a" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 12h7" stroke="currentColor" stroke-width="2"/>`,
        "postura-cooperativo": `<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8-8 9.2-4.6-1.2-8-4.4-8-9.2V6.5L12 3z" fill="#1f4e79" fill-opacity="0.22" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 12.2l2.4 2.4 4.8-4.8" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "postura-leal": `<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8-8 9.2-4.6-1.2-8-4.4-8-9.2V6.5L12 3z" fill="#355e3b" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8"/><polygon points="12,7.2 13.4,10.2 16.6,10.6 14.2,12.8 14.8,16 12,14.4 9.2,16 9.8,12.8 7.4,10.6 10.6,10.2" fill="currentColor"/>`,
        "alerta-ancora": `<path d="M12 3.2L21.2 19H2.8L12 3.2z" fill="#8b3028" fill-opacity="0.2" stroke="currentColor" stroke-width="1.9"/><path d="M12 9v4.5M12 16.2v.6" stroke="currentColor" stroke-width="2"/>`,

        // Inventário Visual & Catálogo de Itens
        "catalogo-itens": `<rect x="3.5" y="4" width="7" height="7" rx="1" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="4" width="7" height="7" rx="1" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><rect x="3.5" y="13.5" width="7" height="6.5" rx="1" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="13.5" width="7" height="6.5" rx="1" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/>`,
        "cards-visuais": `<rect x="3" y="4" width="8" height="16" rx="1.2" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="4" width="8" height="16" rx="1.2" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><path d="M5 13h4M15 13h4M5 16.5h4M15 16.5h4" stroke="currentColor" stroke-width="1.6"/>`,
        "tabela-lista": `<rect x="3" y="4.5" width="18" height="15" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 9.5h18M3 14.5h18M8.5 9.5v10" stroke="currentColor" stroke-width="1.7"/>`,
        "copiar": `<rect x="8.5" y="8" width="11.5" height="12.5" rx="1.4" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 16H4.8A1.3 1.3 0 0 1 3.5 14.7V4.8A1.3 1.3 0 0 1 4.8 3.5h9.9A1.3 1.3 0 0 1 16 4.8v.7" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "recarregar": `<path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="1.9"/>`,

        // Placeholders por categoria de item
        "cat-arma": `<path d="M19.5 4.5l-9.8 9.8M15 4.5h4.5V9M6 12l6 6M4.5 19.5l3.8-3.8M12 18l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.9"/>`,
        "cat-armadura": `<path d="M12 3l8 3.2v5.4c0 5-3.4 8.2-8 9.6-4.6-1.4-8-4.6-8-9.6V6.2L12 3z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/>`,
        "cat-municao": `<rect x="5" y="7" width="4" height="13" rx="1" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/><path d="M5.5 7l1.5-3 1.5 3" stroke="currentColor" stroke-width="1.6"/><rect x="11" y="7" width="4" height="13" rx="1" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/><path d="M11.5 7l1.5-3 1.5 3" stroke="currentColor" stroke-width="1.6"/><rect x="17" y="9" width="3" height="11" rx="0.8" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.6"/>`,
        "cat-remedio": `<rect x="3.5" y="6.5" width="17" height="13.5" rx="1.8" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 6.5V4.8A1.3 1.3 0 0 1 9.8 3.5h4.4a1.3 1.3 0 0 1 1.3 1.3v1.7M12 10v6.5M8.8 13.2h6.4" stroke="currentColor" stroke-width="1.9"/>`,
        "cat-alimento": `<ellipse cx="12" cy="6.2" rx="6.5" ry="2.2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 6.2v11.6c0 1.2 2.9 2.2 6.5 2.2s6.5-1 6.5-2.2V6.2M5.5 12c0 1.2 2.9 2.2 6.5 2.2s6.5-1 6.5-2.2" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "cat-equipamento": `<path d="M7 8h10l1.5 11.5H5.5L7 8z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 8V6a2.5 2.5 0 0 1 5 0v2M9 12.5h6" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "cat-ferramenta": `<path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17l3 3 4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.6 2.6-2.4-2.4 2-3.2z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/>`,
        "cat-combustivel": `<path d="M5 7h10l3.5 3.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V8.5A1.5 1.5 0 0 1 5 7z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M8 7V4.5h4V7M8 12.5l5 5M13 12.5l-5 5" stroke="currentColor" stroke-width="1.7"/>`,
        "cat-peca-veiculo": `<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2" stroke="currentColor" stroke-width="2"/>`,
        "cat-veiculo": `<path d="M3.5 13l2.2-5.2h12.6L20.5 13v5h-2.2v1.5h-2V18H7.7v1.5h-2V18H3.5v-5z" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 13h13M7.2 15.6h.8M16 15.6h.8" stroke="currentColor" stroke-width="1.9"/>`,

        // Gestão Dinâmica do Catálogo (Mestre)
        "mais-item": `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2"/>`,
        "editar-lapis": `<path d="M4 20h4.2L19.4 8.8a2.1 2.1 0 0 0-3-3L5.2 17 4 20z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.8"/><path d="M14.5 7.7l3 3" stroke="currentColor" stroke-width="1.7"/>`,
        "lixeira": `<path d="M4 7h16M9.5 4h5M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" fill="none" stroke="currentColor" stroke-width="1.8"/>`,
        "restaurar": `<path d="M4 12a8 8 0 1 1 2.34 5.66L4 15.5M4 20v-4.5h4.5" fill="none" stroke="currentColor" stroke-width="1.9"/>`
    };

    const SVG_NS = "http://www.w3.org/2000/svg";

    function html(chave, { tamanho = 16, classe = "", titulo = "" } = {}) {
        const conteudo = CATALOGO_SVG[chave] || CATALOGO_SVG["pino-pdi"];
        const cls = "twd-svg-icon" + (classe ? ` ${classe}` : "");
        const titleEl = titulo ? `<title>${String(titulo).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;" }[c]))}</title>` : "";
        const aria = titulo ? `role="img" aria-label="${String(titulo).replace(/[<>&"]/g, "")}"` : `aria-hidden="true"`;
        return `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" width="${tamanho}" height="${tamanho}" class="${cls}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${aria}>${titleEl}${conteudo}</svg>`;
    }

    function criar(chave, opcoes = {}) {
        const tpl = document.createElement("template");
        tpl.innerHTML = html(chave, opcoes);
        return tpl.content.firstElementChild;
    }

    function aplicar(raiz = document) {
        if (!raiz?.querySelectorAll) return;
        raiz.querySelectorAll("[data-svg-icon]").forEach(el => {
            const chave = el.dataset.svgIcon;
            if (!chave || !CATALOGO_SVG[chave]) return;
            const tam = parseInt(el.dataset.svgSize, 10) || 16;
            const sig = `${chave}:${tam}`;
            if (el.dataset.svgApplied === sig) return;
            el.replaceChildren(criar(chave, { tamanho: tam }));
            el.dataset.svgApplied = sig;
        });
    }

    ns.icons = {
        CATALOGO_SVG,
        criar,
        html,
        aplicar
    };

})(window.TWDCampanha);
