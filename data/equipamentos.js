/* =====================================
   BANCO DE ITENS, ARMAS, ARMADURAS, VEÍCULOS E SUPRIMENTOS
   Baseado no Manual RPG The Walking Dead + Catálogo Visual Completo
   Cada item possui `imagemRef` relativa a `assets/imagens/itens/`
   (aceita .png, .webp, .jpg ou .jpeg automaticamente).
===================================== */

window.TWD = window.TWD || {};

function normalizarTextoItem(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function gerarSlugImagemItem(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\+/g, "-pos")
        .replace(/([a-z0-9])-(\s|$)/g, "$1-neg$2")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

// =====================================
// ARMAS (41 itens — 39 do catálogo + 2 básicos do manual)
// =====================================
window.TWD.catalogoArmas = [
    // Corpo a Corpo
    {
        id: "desarmado",
        nome: "Desarmado (pé ou punho)",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+0",
        alcance: "Curto",
        espacos: 0,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/desarmado.png",
        imagemInstalada: false,
        descricao: "Ataque básico com socos, chutes ou empurrões. Último recurso quando nenhuma arma está ao alcance."
    },
    {
        id: "coronhada-rifle",
        nome: "Coronhada de rifle",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Usa a própria arma longa em corpo a corpo",
        imagemRef: "armas/coronhada-de-rifle.png",
        imagemInstalada: false,
        descricao: "Golpe desferido com a coronha de um rifle ou espingarda para afastar errantes ou atordoar inimigos próximos."
    },
    {
        id: "arma-improvisada",
        nome: "Arma improvisada",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/arma-improvisada.png",
        imagemInstalada: false,
        descricao: "Objeto comum adaptado para defesa rápida, como um cano solto, perna de cadeira ou garrafa pesada."
    },
    {
        id: "frigideira",
        nome: "Frigideira",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Também serve para cozinhar",
        imagemRef: "armas/frigideira.png",
        imagemInstalada: false,
        descricao: "Frigideira de ferro fundido surpreendentemente resistente. Útil tanto na fogueira quanto em uma briga desesperada."
    },
    {
        id: "cruz-de-ferro",
        nome: "Cruz de ferro",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/cruz-de-ferro.png",
        imagemInstalada: false,
        descricao: "Peça metálica pesada em formato de cruz. Funciona como porrete compacto de impacto curto."
    },
    {
        id: "soco-ingles",
        nome: "Soco inglês",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Discreto e fácil de ocultar",
        imagemRef: "armas/soco-ingles.png",
        imagemInstalada: false,
        descricao: "Soqueira de metal que concentra a força do punho em uma superfície rígida, aumentando o impacto contra alvos vivos."
    },
    {
        id: "faca",
        nome: "Faca",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+2",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Silenciosa",
        imagemRef: "armas/faca.png",
        imagemInstalada: false,
        descricao: "Lâmina versátil e silenciosa essencial para sobrevivência, corte de cordas e abates furtivos de errantes."
    },
    {
        id: "baioneta",
        nome: "Baioneta",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+2",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Pode ser acoplada a rifles compatíveis",
        imagemRef: "armas/baioneta.png",
        imagemInstalada: false,
        descricao: "Lâmina militar robusta feita para combate direto ou acoplada à ponta de rifles de assalto."
    },
    {
        id: "machadinha",
        nome: "Machadinha",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+2",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Leve e útil para cortar lenha",
        imagemRef: "armas/machadinha.png",
        imagemInstalada: false,
        descricao: "Pequeno machado de uma mão. Excelente equilíbrio entre peso, poder de corte e uso prático no acampamento."
    },
    {
        id: "arma-de-choque",
        nome: "Arma de Choque",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1 (Atordoa)",
        bonus: "+2",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Atordoa alvos humanos vivos",
        imagemRef: "armas/arma-de-choque.png",
        imagemInstalada: false,
        descricao: "Dispositivo de descarga elétrica ideal para incapacitar pessoas sem matá-las. Ineficaz contra errantes."
    },
    {
        id: "bastao-cassetete",
        nome: "Cassetete",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+3",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/cassetete.png",
        imagemInstalada: false,
        descricao: "Bastão tático policial balanceado que oferece controle rápido e ótima precisão em combates próximos."
    },
    {
        id: "pe-de-cabra",
        nome: "Pé de Cabra",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Também concede +2 em Força",
        imagemRef: "armas/pe-de-cabra.png",
        imagemInstalada: false,
        descricao: "Alavanca de aço maciço indispensável para abrir portas travadas e derrubar errantes com um golpe certeiro."
    },
    {
        id: "taco-beisebol",
        nome: "Taco de Baseball",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/taco-de-baseball.png",
        imagemInstalada: false,
        descricao: "Taco de madeira ou alumínio com ótimo alcance e impacto contundente contra vivos e mortos."
    },
    {
        id: "pa",
        nome: "Pá",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Útil para cavar trincheiras e sepulturas",
        imagemRef: "armas/pa.png",
        imagemInstalada: false,
        descricao: "Ferramenta agrícola longa de borda metálica que mantém o perigo afastado e desfere golpes pesados."
    },
    {
        id: "picareta",
        nome: "Picareta",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/picareta.png",
        imagemInstalada: false,
        descricao: "Cabeça de aço pontiaguda capaz de perfurar crânios e arrombar barricadas rígidas com facilidade."
    },
    {
        id: "lanca",
        nome: "Lança",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Silenciosa e mantém distância segura",
        imagemRef: "armas/lanca.png",
        imagemInstalada: false,
        descricao: "Haste longa com ponta perfurante, excelente para abater errantes através de grades ou mantendo distância."
    },
    {
        id: "lanca-bisturi",
        nome: "Lança (bisturi preso com fita a um cabo)",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Improvisada e silenciosa",
        imagemRef: "armas/lanca-bisturi.png",
        imagemInstalada: false,
        descricao: "Arma engenhosa com lâmina cirúrgica presa firmemente à ponta de um cabo longo para estocadas precisas."
    },
    {
        id: "espada-machete",
        nome: "Espada",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Silenciosa e letal",
        imagemRef: "armas/espada.png",
        imagemInstalada: false,
        descricao: "Lâmina longa como katana ou machete. Permite decapitações rápidas e silenciosas com mínima manutenção."
    },
    {
        id: "maca-medieval",
        nome: "Maça Medieval",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "",
        imagemRef: "armas/maca-medieval.png",
        imagemInstalada: false,
        descricao: "Arma de impacto com cabeça reforçada feita para esmagar proteções leves e crânios sem risco de emperrar."
    },
    {
        id: "machado",
        nome: "Machado",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Também arromba portas e corta madeira",
        imagemRef: "armas/machado.png",
        imagemInstalada: false,
        descricao: "Machado grande de duas mãos com poder de corte devastador em combate e utilidade em expedições."
    },
    {
        id: "marreta",
        nome: "Marreta",
        subtipo: "Corpo a Corpo",
        subcategoria: "Armas",
        dano: "3",
        bonus: "+0",
        alcance: "Curto",
        espacos: 2,
        periciaId: "combate-proximo",
        calibre: "",
        observacao: "Pesada, mas destrói barreiras",
        imagemRef: "armas/marreta.png",
        imagemInstalada: false,
        descricao: "Martelo pesado de demolição capaz de derrubar paredes frágeis e esmagar inimigos com impacto brutal."
    },

    // Distância e Explosivos
    {
        id: "faca-arremesso",
        nome: "Faca de Arremesso",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-distancia",
        calibre: "",
        observacao: "Silenciosa e recuperável",
        imagemRef: "armas/faca-de-arremesso.png",
        imagemInstalada: false,
        descricao: "Lâmina leve e equilibrada para arremessos silenciosos em curta distância."
    },
    {
        id: "arco",
        nome: "Arco",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "1",
        bonus: "+2",
        alcance: "Longo",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "Flechas",
        observacao: "Silencioso; flechas recuperáveis",
        imagemRef: "armas/arco.png",
        imagemInstalada: false,
        descricao: "Arma silenciosa de caça que não atrai hordas de errantes e usa flechas que podem ser recuperadas."
    },
    {
        id: "besta",
        nome: "Besta",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "Virotes",
        observacao: "Silenciosa; virotes recuperáveis",
        imagemRef: "armas/besta.png",
        imagemInstalada: false,
        descricao: "Dispara virotes com alto impacto e sigilo absoluto. Ideal para rastreadores e emboscadas."
    },
    {
        id: "revolver-pequeno",
        nome: "Revolver pequeno",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-distancia",
        calibre: ".22 LR / .38 Especial",
        observacao: "Barulhenta; fácil de ocultar",
        imagemRef: "armas/revolver-pequeno.png",
        imagemInstalada: false,
        descricao: "Revólver compacto de cano curto, prático para defesa pessoal e fácil de esconder no bolso."
    },
    {
        id: "pistola",
        nome: "Pistola",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "9mm / .45 ACP",
        observacao: "Barulhenta; atrai errantes",
        imagemRef: "armas/pistola.png",
        imagemInstalada: false,
        descricao: "Arma curta semiautomática confiável e com carregador amplo para confrontos rápidos."
    },
    {
        id: "pistola-silenciador",
        nome: "Pistola com silenciador improvisado",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "9mm",
        observacao: "Silenciada",
        imagemRef: "armas/pistola-com-silenciador-improvisado.png",
        imagemInstalada: false,
        descricao: "Pistola equipada com supressor artesanal que reduz o estampido e ajuda a evitar atrair hordas."
    },
    {
        id: "revolver",
        nome: "Revolver",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: ".38 Especial",
        observacao: "Barulhenta; muito confiável",
        imagemRef: "armas/revolver.png",
        imagemInstalada: false,
        descricao: "Revólver clássico de tambor simples e manutenção mínima que raramente emperra."
    },
    {
        id: "revolver-grande",
        nome: "Revolver Grande",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: ".357 Magnum",
        observacao: "Muito barulhenta; alto poder de parada",
        imagemRef: "armas/revolver-grande.png",
        imagemInstalada: false,
        descricao: "Revólver de grosso calibre com estampido ensurdecedor e grande impacto contra ameaças pesadas."
    },
    {
        id: "arma-artesanal-cano",
        nome: "Arma artesanal (cano)",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+1",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "Calibre 12 / improvisada",
        observacao: "Barulhenta; risco de falha",
        imagemRef: "armas/arma-artesanal-cano.png",
        imagemInstalada: false,
        descricao: "Arma rudimentar montada com tubos metálicos e peças reaproveitadas. Eficaz de perto, mas imprevisível."
    },
    {
        id: "espingarda",
        nome: "Espingarda",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+3",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "Calibre 12 / 20",
        observacao: "Muito barulhenta; dispersão letal",
        imagemRef: "armas/espingarda.png",
        imagemInstalada: false,
        descricao: "Escopeta devastadora em corredores e combates próximos, disparando cartuchos de grande impacto."
    },
    {
        id: "submetralhadora",
        nome: "Submetralhadora",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+3",
        alcance: "Curto",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "9mm / .45 ACP",
        observacao: "Automática; consome muita munição",
        imagemRef: "armas/submetralhadora.png",
        imagemInstalada: false,
        descricao: "Arma automática compacta com alta cadência de tiros, ótima para fogo de supressão rápido."
    },
    {
        id: "rifle-caca",
        nome: "Rifle de caça",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Longo",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: ".308 Winchester / .223",
        observacao: "Preciso em longas distâncias",
        imagemRef: "armas/rifle-de-caca.png",
        imagemInstalada: false,
        descricao: "Rifle de ferrolho ou alavanca excelente para caça de subsistência e defesa em campo aberto."
    },
    {
        id: "rifle-assalto",
        nome: "Rifle de Assalto",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+3",
        alcance: "Longo",
        espacos: 1,
        periciaId: "combate-distancia",
        calibre: "5.56x45mm / 7.62x39mm",
        observacao: "Militar; barulhento e versátil",
        imagemRef: "armas/rifle-de-assalto.png",
        imagemInstalada: false,
        descricao: "Carabina ou fuzil militar com grande alcance, precisão e opção de rajadas curtas."
    },
    {
        id: "rifle-precisao",
        nome: "Rifle de Precisão (sniper)",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "2",
        bonus: "+2",
        alcance: "Extremo",
        espacos: 2,
        periciaId: "combate-distancia",
        calibre: ".308 Winchester",
        observacao: "Luneta para tiros extremos",
        imagemRef: "armas/rifle-de-precisao-sniper.png",
        imagemInstalada: false,
        descricao: "Fuzil equipado com mira telescópica para vigilância de perímetro e disparos em alcance extremo."
    },
    {
        id: "metralhadora-pesada",
        nome: "Metralhadora pesada",
        subtipo: "Distância",
        subcategoria: "Armas",
        dano: "3",
        bonus: "+3",
        alcance: "Extremo",
        espacos: 3,
        periciaId: "combate-distancia",
        calibre: "7.62x39mm / .308",
        observacao: "Ideal para defesa fixa ou veículo",
        imagemRef: "armas/metralhadora-pesada.png",
        imagemInstalada: false,
        descricao: "Arma de suporte com poder de fogo massivo capaz de conter hordas ou emboscar comboios."
    },
    {
        id: "coqueteis-molotov",
        nome: "Coquetel molotov",
        subtipo: "Explosivo",
        subcategoria: "Armas",
        dano: "PE 6",
        bonus: "+0",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-distancia",
        calibre: "Combustível",
        observacao: "Poder de Explosão 6 • Espalha fogo",
        imagemRef: "armas/coquetel-molotov.png",
        imagemInstalada: false,
        descricao: "Garrafa incendiária artesanal com pavio de tecido. Excelente para dispersar errantes e incendiar áreas."
    },
    {
        id: "granadas-mao",
        nome: "Granadas de mão",
        subtipo: "Explosivo",
        subcategoria: "Armas",
        dano: "PE 8",
        bonus: "+1",
        alcance: "Curto",
        espacos: 0.5,
        periciaId: "combate-distancia",
        calibre: "",
        observacao: "Poder de Explosão 8 • Atrai hordas",
        imagemRef: "armas/granadas-de-mao.png",
        imagemInstalada: false,
        descricao: "Explosivo militar de fragmentação. Causa estrago severo em área e produz ruído extremo."
    },
    {
        id: "lanca-granadas",
        nome: "Lança granadas",
        subtipo: "Explosivo",
        subcategoria: "Armas",
        dano: "PE 10",
        bonus: "+2",
        alcance: "Longo",
        espacos: 2,
        periciaId: "combate-distancia",
        calibre: "Granada 40mm",
        observacao: "Poder de Explosão 10",
        imagemRef: "armas/lanca-granadas.png",
        imagemInstalada: false,
        descricao: "Lançador militar capaz de arremessar projéteis explosivos a longa distância contra fortificações ou hordas."
    },
    {
        id: "lanca-chamas",
        nome: "Lança chamas",
        subtipo: "Explosivo",
        subcategoria: "Armas",
        dano: "3 (Fogo)",
        bonus: "+2",
        alcance: "Curto",
        espacos: 2,
        periciaId: "combate-distancia",
        calibre: "Combustível",
        observacao: "Incendeia alvos na zona • Usa combustível",
        imagemRef: "armas/lanca-chamas.png",
        imagemInstalada: false,
        descricao: "Projetor de chamas que lança um jato contínuo de fogo líquido. Aterrorizante contra humanos e hordas."
    },
    {
        id: "lanca-foguetes",
        nome: "Lança foguetes",
        subtipo: "Explosivo",
        subcategoria: "Armas",
        dano: "PE 12",
        bonus: "+2",
        alcance: "Extremo",
        espacos: 2,
        periciaId: "combate-distancia",
        calibre: "Foguete anticarro",
        observacao: "Poder de Explosão 12 • Destrói veículos",
        imagemRef: "armas/lanca-foguetes.png",
        imagemInstalada: false,
        descricao: "Armamento militar pesado capaz de destruir veículos blindados, barricadas e fortificações inteiras."
    }
];

// =====================================
// ARMADURAS (7 itens)
// =====================================
window.TWD.catalogoArmaduras = [
    {
        id: "tecido-jornais",
        nome: "Armadura Feita de Tecido e jornais velhos",
        subcategoria: "Armaduras",
        protecao: "2",
        penalidade: "0",
        espacos: 1,
        observacao: "Improvisada contra mordidas leves",
        imagemRef: "armaduras/armadura-feita-de-tecido-e-jornais-velhos.png",
        imagemInstalada: false,
        descricao: "Camadas densas de tecido e jornais enroladas com fita adesiva nos braços e torso para conter mordidas."
    },
    {
        id: "colete-leve",
        nome: "Colete Leve",
        subcategoria: "Armaduras",
        protecao: "4",
        penalidade: "-1",
        espacos: 1,
        observacao: "Discreto sob jaquetas",
        imagemRef: "armaduras/colete-leve.png",
        imagemInstalada: false,
        descricao: "Colete balístico compacto que protege órgãos vitais mantendo mobilidade razoável."
    },
    {
        id: "escudo-antimotim",
        nome: "Escudo Antimotim da Prisão",
        subcategoria: "Armaduras",
        protecao: "4",
        penalidade: "-1",
        espacos: 1,
        observacao: "Excelente contra empurrões e mordidas",
        imagemRef: "armaduras/escudo-antimotim-da-prisao.png",
        imagemInstalada: false,
        descricao: "Escudo reforçado de policarbonato usado por guardas prisionais para bloquear hordas e projéteis leves."
    },
    {
        id: "futebol-americano",
        nome: "Equipamento de Futebol Americano",
        subcategoria: "Armaduras",
        protecao: "4",
        penalidade: "-1",
        espacos: 1,
        observacao: "Proteção esportiva rígida",
        imagemRef: "armaduras/equipamento-de-futebol-americano.png",
        imagemInstalada: false,
        descricao: "Ombreiras e placas acolchoadas que absorvem impactos físicos e evitam mordidas no tronco e ombros."
    },
    {
        id: "armadura-corporal",
        nome: "Armadura Corporal",
        subcategoria: "Armaduras",
        protecao: "6",
        penalidade: "-2",
        espacos: 2,
        observacao: "Alta proteção balística",
        imagemRef: "armaduras/armadura-corporal.png",
        imagemInstalada: false,
        descricao: "Conjunto tático completo com placas rígidas peitorais e dorsais para tiroteios intensos."
    },
    {
        id: "equipamento-antimotim",
        nome: "Uniforme Antimotim da Prisão",
        subcategoria: "Armaduras",
        protecao: "6",
        penalidade: "-2",
        espacos: 2,
        observacao: "Cobre braços, pernas e torso",
        imagemRef: "armaduras/uniforme-antimotim-da-prisao.png",
        imagemInstalada: false,
        descricao: "Traje completo de choque prisional com placas articuladas. Excelente defesa em combates contra errantes."
    },
    {
        id: "placas-metal",
        nome: "Armadura de placas de metal",
        subcategoria: "Armaduras",
        protecao: "8",
        penalidade: "-3",
        espacos: 3,
        observacao: "Muito pesada e ruidosa",
        imagemRef: "armaduras/armadura-de-placas-de-metal.png",
        imagemInstalada: false,
        descricao: "Proteção artesanal feita com chapas de aço soldadas ou amarradas. Extremamente resistente, porém pesada."
    }
];

// Helpers compactos para manter legibilidade e zero erro de schema
const mkEq = (id, nome, subcategoria, bonus, periciaId, periciaNome, espacos, descricao, extras = {}) => ({
    id,
    nome,
    subcategoria,
    bonus: bonus ?? "0",
    periciaId: periciaId || null,
    periciaNome: periciaNome || null,
    espacos: espacos ?? 0.5,
    categoria: extras.categoria || (subcategoria === "Veículos" ? "veiculo" : (subcategoria === "Companheiros" ? "companheiro" : "geral")),
    armaVinculada: extras.armaVinculada || null,
    revelaMapa: extras.revelaMapa || null,
    observacao: extras.observacao || "",
    imagemRef: extras.imagemRef,
    imagemInstalada: Boolean(extras.imagemInstalada),
    descricao
});

// =====================================
// EQUIPAMENTOS, ALIMENTOS, MUNIÇÕES, REMÉDIOS, FERRAMENTAS,
// COMBUSTÍVEIS, PEÇAS DE VEÍCULOS, VEÍCULOS E COMPANHEIROS
// =====================================
window.TWD.catalogoEquipamentos = [
    // ----- ALIMENTOS E BEBIDAS (13 da lista + itens do manual) -----
    mkEq("lata-de-coca-cola", "Lata de Coca Cola", "Alimentos", "0", null, null, 0.25, "Refrigerante açucarado enlatado. Fornece energia rápida e eleva o moral no acampamento.", { imagemRef: "alimentos/lata-de-coca-cola.png" }),
    mkEq("lata-de-pepsi", "Lata de Pepsi", "Alimentos", "0", null, null, 0.25, "Lata de refrigerante bem conservada. Excelente moeda de troca leve ou conforto moral.", { imagemRef: "alimentos/lata-de-pepsi.png" }),
    mkEq("lata-de-redbull", "Lata de Redbull", "Alimentos", "+1", "tolerancia", "Tolerância", 0.25, "Bebida energética rica em cafeína. Ajuda a manter o foco durante vigílias longas e noites sem dormir.", { imagemRef: "alimentos/lata-de-redbull.png", observacao: "Efeito temporário de alerta" }),
    mkEq("cha-gelado", "Chá gelado", "Alimentos", "0", null, null, 0.5, "Bebida refrescante e hidratante envasada. Ajuda a repor líquidos em dias quentes.", { imagemRef: "alimentos/cha-gelado.png" }),
    mkEq("bebida-isotonica", "Bebida isotônica", "Alimentos", "+1", "tolerancia", "Tolerância", 0.5, "Repõe sais minerais e eletrólitos rapidamente após esforço intenso ou desidratação.", { imagemRef: "alimentos/bebida-isotonica.png" }),
    mkEq("mel", "Mel", "Alimentos", "0", null, null, 0.5, "Alimento calórico que praticamente nunca estraga. Também pode ser usado em remédios caseiros.", { imagemRef: "alimentos/mel.png", observacao: "Validade indefinida" }),
    mkEq("amendoim", "Amendoim", "Alimentos", "0", null, null, 0.5, "Fonte densa de proteínas e gorduras boas, fácil de carregar em expedições.", { imagemRef: "alimentos/amendoim.png" }),
    mkEq("azeitonas", "Azeitonas", "Alimentos", "0", null, null, 0.5, "Conserva rica em sódio e gorduras úteis para complementar rações escassas.", { imagemRef: "alimentos/azeitonas.png" }),
    mkEq("geleia", "Geleia", "Alimentos", "0", null, null, 0.5, "Pote de doce em conserva rico em açúcar rápido. Eleva o ânimo do grupo.", { imagemRef: "alimentos/geleia.png" }),
    mkEq("farinha-de-trigo", "Farinha de Trigo", "Alimentos", "0", null, null, 1, "Ingrediente base para preparar pães e massas no refúgio e render mais refeições.", { imagemRef: "alimentos/farinha-de-trigo.png" }),
    mkEq("acucar", "Açúcar", "Alimentos", "0", null, null, 1, "Essencial para energia rápida, conservas caseiras e fermentação artesanal.", { imagemRef: "alimentos/acucar.png" }),
    mkEq("oleo-de-cozinha", "Óleo de Cozinha", "Alimentos", "0", null, null, 0.5, "Óleo vegetal útil tanto no preparo de alimentos quanto para improvisar lâmpadas a óleo.", { imagemRef: "alimentos/oleo-de-cozinha.png" }),
    mkEq("sal-de-cozinha", "Sal de cozinha", "Alimentos", "0", null, null, 0.5, "Vital para conservar carne sem geladeira e evitar desidratação em calor extremo.", { imagemRef: "alimentos/sal-de-cozinha.png", observacao: "Conservação de alimentos" }),
    mkEq("racao", "Ração de comida e água", "Alimentos", "0", null, null, 0.5, "Porção básica de suprimentos suficientes para um dia de sobrevivência em campo.", { imagemRef: "alimentos/racao-de-comida-e-agua.png" }),
    mkEq("garrafa-bebida", "Garrafa de bebida / licor", "Alimentos", "+2", "manipulacao", "Manipulação", 0.5, "Destilado raro. Serve como moeda de troca, antisséptico improvisado ou quebra-gelo social.", { imagemRef: "alimentos/garrafa-de-bebida-licor.png" }),
    mkEq("garrafa-champanhe", "Garrafa de champanhe", "Alimentos", "+2", "manipulacao", "Manipulação", 0.5, "Item de luxo pré-apocalipse capaz de impressionar líderes ou comemorar vitórias.", { imagemRef: "alimentos/garrafa-de-champanhe.png" }),
    mkEq("garrafas-artesanal", "Garrafas de bebida artesanal", "Alimentos", "+2", "manipulacao", "Manipulação", 0.5, "Bebida forte destilada em acampamento. Alta procura para negociações tensas.", { imagemRef: "alimentos/garrafas-de-bebida-artesanal.png" }),
    mkEq("vinho-pao-altar", "Vinho e pão de altar", "Alimentos", "+1", "lideranca", "Liderança", 0.5, "Itens litúrgicos que fortalecem a esperança e a união de sobreviventes religiosos.", { imagemRef: "alimentos/vinho-e-pao-de-altar.png" }),

    // ----- NOVOS ALIMENTOS E BEBIDAS (37 itens solicitados) -----
    mkEq("feijao-enlatado", "Feijão enlatado", "Alimentos", "0", null, null, 0.5, "Lata nutritiva rica em proteínas e fibras, de longa validade e pronta para consumo ou aquecimento.", { imagemRef: "alimentos/feijao-enlatado.png", observacao: "Longa validade" }),
    mkEq("milho-enlatado", "Milho enlatado", "Alimentos", "0", null, null, 0.5, "Conserva prática e calórica para complementar refeições em expedições ou no refúgio.", { imagemRef: "alimentos/milho-enlatado.png", observacao: "Longa validade" }),
    mkEq("ervilha-enlatada", "Ervilha enlatada", "Alimentos", "0", null, null, 0.5, "Conserva vegetal de longa duração que ajuda a diversificar a dieta do grupo.", { imagemRef: "alimentos/ervilha-enlatada.png", observacao: "Longa validade" }),
    mkEq("atum-enlatado", "Atum enlatado", "Alimentos", "0", null, null, 0.25, "Fonte leve e concentrada de proteína pronta para comer sem necessidade de preparo.", { imagemRef: "alimentos/atum-enlatado.png", observacao: "Longa validade" }),
    mkEq("sardinha-enlatada", "Sardinha enlatada", "Alimentos", "0", null, null, 0.25, "Peixe em conserva rico em calorias e ômega-3. Ocupa pouco espaço na mochila.", { imagemRef: "alimentos/sardinha-enlatada.png", observacao: "Longa validade" }),
    mkEq("pessego-em-calda", "Pêssego em calda", "Alimentos", "0", null, null, 0.5, "Fruta enlatada doce que fornece energia rápida e melhora o moral dos sobreviventes.", { imagemRef: "alimentos/pessego-em-calda.png", observacao: "Longa validade" }),
    mkEq("abacaxi-em-conserva", "Abacaxi em conserva", "Alimentos", "0", null, null, 0.5, "Conserva doce e suculenta que ajuda a variar o sabor das rações diárias.", { imagemRef: "alimentos/abacaxi-em-conserva.png", observacao: "Longa validade" }),
    mkEq("sopa-enlatada", "Sopa enlatada", "Alimentos", "0", null, null, 0.5, "Refeição pronta reconfortante ideal para noites frias e recuperação de feridos.", { imagemRef: "alimentos/sopa-enlatada.png", observacao: "Longa validade" }),
    mkEq("frango-enlatado", "Frango enlatado", "Alimentos", "0", null, null, 0.5, "Carne branca já cozida e selada a vácuo, excelente para viagens longas.", { imagemRef: "alimentos/frango-enlatado.png", observacao: "Longa validade" }),
    mkEq("ravioli-enlatado", "Ravioli enlatado", "Alimentos", "0", null, null, 0.5, "Massa recheada em molho pronta para consumo direto ou aquecida no fogareiro.", { imagemRef: "alimentos/ravioli-enlatado.png", observacao: "Longa validade" }),
    mkEq("macarrao-instantaneo", "Macarrão instantâneo", "Alimentos", "0", null, null, 0.25, "Refeição ultraleve de preparo rápido com água quente. Ótima para expedições curtas.", { imagemRef: "alimentos/macarrao-instantaneo.png" }),
    mkEq("macarrao-seco", "Macarrão seco", "Alimentos", "0", null, null, 0.5, "Massa seca econômica que rende várias porções quando cozida no refúgio.", { imagemRef: "alimentos/macarrao-seco.png", observacao: "Rende múltiplas refeições" }),
    mkEq("arroz", "Arroz", "Alimentos", "0", null, null, 1, "Pacote de grãos secos essenciais para alimentar grupos maiores por vários dias.", { imagemRef: "alimentos/arroz.png", observacao: "Longa validade se seco" }),
    mkEq("aveia", "Aveia", "Alimentos", "0", null, null, 0.5, "Cereal nutritivo de digestão lenta, ideal para sustentar o esforço físico prolongado.", { imagemRef: "alimentos/aveia.png" }),
    mkEq("bolacha-salgada", "Bolacha salgada", "Alimentos", "0", null, null, 0.25, "Pacote leve e seco prático para consumir em marcha sem parar ou fazer barulho.", { imagemRef: "alimentos/bolacha-salgada.png" }),
    mkEq("chocolate", "Chocolate", "Alimentos", "0", null, null, 0.25, "Barra calórica altamente disputada como conforto moral ou moeda de troca rápida.", { imagemRef: "alimentos/chocolate.png", observacao: "Bom para troca / moral" }),
    mkEq("pasta-de-amendoim", "Pasta de amendoim", "Alimentos", "0", null, null, 0.5, "Pote extremamente calórico e nutritivo que se conserva bem mesmo após aberto.", { imagemRef: "alimentos/pasta-de-amendoim.png", observacao: "Alta densidade calórica" }),
    mkEq("granola", "Granola", "Alimentos", "0", null, null, 0.5, "Mistura energética de aveia, castanhas e açúcar pronta para consumo direto.", { imagemRef: "alimentos/granola.png" }),
    mkEq("batata-chips", "Batata chips", "Alimentos", "0", null, null, 0.25, "Salgadinho leve e calórico. Cuidado: a embalagem barulhenta pode atrair atenção.", { imagemRef: "alimentos/batata-chips.png" }),
    mkEq("carne-seca", "Carne seca", "Alimentos", "0", null, null, 0.5, "Carne curada e desidratada de altíssima durabilidade, perfeita para mochilas de saque.", { imagemRef: "alimentos/carne-seca.png", observacao: "Longa validade" }),
    mkEq("maca", "Maçã", "Alimentos", "0", null, null, 0.25, "Fruta fresca nutritiva que dura alguns dias fora da geladeira.", { imagemRef: "alimentos/maca.png", observacao: "Perecível" }),
    mkEq("banana", "Banana", "Alimentos", "0", null, null, 0.25, "Fruta doce rica em potássio e energia rápida, porém estraga rapidamente.", { imagemRef: "alimentos/banana.png", observacao: "Perecível" }),
    mkEq("laranja", "Laranja", "Alimentos", "0", null, null, 0.25, "Fruta cítrica hidratante rica em vitamina C, útil para prevenir doenças.", { imagemRef: "alimentos/laranja.png", observacao: "Perecível" }),
    mkEq("batata", "Batata", "Alimentos", "0", null, null, 0.5, "Tubérculo versátil e calórico que pode ser armazenado em local fresco ou replantado.", { imagemRef: "alimentos/batata.png", observacao: "Pode ser cultivada" }),
    mkEq("cenoura", "Cenoura", "Alimentos", "0", null, null, 0.5, "Raiz fresca nutritiva, boa para sopas ou cultivo em hortas do refúgio.", { imagemRef: "alimentos/cenoura.png", observacao: "Perecível" }),
    mkEq("pao", "Pão", "Alimentos", "0", null, null, 0.5, "Alimento básico de consumo imediato, muito comum em saques residenciais e padarias.", { imagemRef: "alimentos/pao.png", observacao: "Perecível" }),
    mkEq("queijo", "Queijo", "Alimentos", "0", null, null, 0.5, "Laticínio calórico e proteico. Variedades curadas duram mais sem refrigeração.", { imagemRef: "alimentos/queijo.png", observacao: "Perecível" }),
    mkEq("ovos", "Ovos", "Alimentos", "0", null, null, 0.5, "Excelente fonte de proteína para o refúgio, mas frágeis para transportar em combate.", { imagemRef: "alimentos/ovos.png", observacao: "Frágil / Perecível" }),
    mkEq("carne-de-frango", "Carne de Frango", "Alimentos", "0", null, null, 0.5, "Carne fresca que deve ser preparada ou salgada rapidamente para não estragar.", { imagemRef: "alimentos/carne-de-frango.png", observacao: "Altamente perecível" }),
    mkEq("carne-bovina", "Carne Bovina", "Alimentos", "0", null, null, 1, "Corte nutritivo de alto valor calórico. Requer cozimento ou salga para conservação.", { imagemRef: "alimentos/carne-bovina.png", observacao: "Altamente perecível" }),
    mkEq("carne-de-porco", "Carne de Porco", "Alimentos", "0", null, null, 1, "Carne fresca gordurosa e energética que deve ser consumida ou curada logo.", { imagemRef: "alimentos/carne-de-porco.png", observacao: "Altamente perecível" }),
    mkEq("agua-mineral", "Água mineral", "Alimentos", "0", null, null, 0.5, "Garrafa individual de água potável lacrada, vital em qualquer expedição.", { imagemRef: "alimentos/agua-mineral.png", observacao: "Potável" }),
    mkEq("galao-de-agua", "Galão de água", "Alimentos", "0", null, null, 2, "Recipiente grande de água potável ideal para veículos e reserva do refúgio.", { imagemRef: "alimentos/galao-de-agua.png", observacao: "Alta capacidade / Pesado" }),
    mkEq("suco-de-laranja", "Suco de Laranja", "Alimentos", "0", null, null, 0.5, "Bebida doce rica em vitamina C que hidrata e repõe energia rapidamente.", { imagemRef: "alimentos/suco-de-laranja.png", observacao: "Perecível após aberto" }),
    mkEq("suco-de-maca", "Suco de Maçã", "Alimentos", "0", null, null, 0.5, "Suco nutritivo e refrescante muito apreciado por crianças e sobreviventes cansados.", { imagemRef: "alimentos/suco-de-maca.png", observacao: "Perecível após aberto" }),
    mkEq("leite", "Leite", "Alimentos", "0", null, null, 0.5, "Bebida altamente nutritiva que estraga rápido sem refrigeração depois de aberta.", { imagemRef: "alimentos/leite.png", observacao: "Perecível" }),
    mkEq("leite-em-po", "Leite em Pó", "Alimentos", "0", null, null, 0.5, "Laticínio desidratado de longa validade — item essencial caso haja crianças no grupo.", { imagemRef: "alimentos/leite-em-po.png", observacao: "Longa validade" }),

    // ----- MUNIÇÕES (11 com imagens otimizadas instaladas!) -----
    mkEq("municao-22-lr", "Munição .22 LR", "Munições", "0", null, null, 0.5, "Cartuchos pequenos e abundantes para revólveres leves e carabinas de caça. Menos barulho que calibres maiores.", { imagemRef: "municoes/municao-22-lr.png", imagemInstalada: true, observacao: "Revólver pequeno / Carabinas .22" }),
    mkEq("municao-357-magnum", "Munição .357 Magnum", "Munições", "0", null, null, 0.5, "Munição potente de alta velocidade usada em revólveres grandes. Alto poder de parada e muito estrondo.", { imagemRef: "municoes/municao-357-magnum.png", imagemInstalada: true, observacao: "Revólver Grande" }),
    mkEq("municao-38-especial", "Munição .38 Especial", "Munições", "0", null, null, 0.5, "Calibre clássico de revólveres civis e policiais antigos. Fácil de encontrar em residências.", { imagemRef: "municoes/municao-38-especial.png", imagemInstalada: true, observacao: "Revólver / Revólver pequeno" }),
    mkEq("municao-45-acp", "Munição .45 ACP", "Munições", "0", null, null, 0.5, "Projétil pesado e lento com ótimo impacto em curto alcance. Usado em pistolas clássicas e submetralhadoras.", { imagemRef: "municoes/municao-45-acp.png", imagemInstalada: true, observacao: "Pistola / Submetralhadora" }),
    mkEq("municao-9mm", "Munição 9mm", "Munições", "0", null, null, 0.5, "O calibre de pistola e submetralhadora mais comum do mundo. Equilíbrio ideal entre peso e capacidade.", { imagemRef: "municoes/municao-9mm.png", imagemInstalada: true, observacao: "Pistola / Submetralhadora" }),
    mkEq("cartuchos-calibre-20", "Cartuchos calibre 20", "Munições", "0", null, null, 0.5, "Cartuchos de espingarda um pouco mais leves e com menor recuo que o calibre 12.", { imagemRef: "municoes/cartuchos-calibre-20.png", imagemInstalada: true, observacao: "Espingarda cal. 20" }),
    mkEq("cartuchos-calibre-12", "Cartuchos calibre 12", "Munições", "0", null, null, 0.5, "Cartuchos pesados para espingarda. Devastadores a curta distância e ruidosos.", { imagemRef: "municoes/cartuchos-calibre-12.png", imagemInstalada: true, observacao: "Espingarda cal. 12 / Arma artesanal" }),
    mkEq("municao-223-remington", "Munição .223 Remington", "Munições", "0", null, null, 0.5, "Cartucho civil de rifle de caça e tiro rápido com trajetória precisa em longas distâncias.", { imagemRef: "municoes/municao-223-remington.png", imagemInstalada: true, observacao: "Rifle de caça / Carabinas" }),
    mkEq("municao-308-winchester", "Munição .308 Winchester", "Munições", "0", null, null, 0.5, "Munição pesada de caça maior e fuzis de precisão (sniper). Alta penetração.", { imagemRef: "municoes/municao-308-winchester.png", imagemInstalada: true, observacao: "Rifle de Precisão / Rifle de caça" }),
    mkEq("municao-5-56x45mm", "Munição 5.56x45mm", "Munições", "0", null, null, 0.5, "Munição padrão militar para rifles de assalto modernos. Leve para transportar em quantidade.", { imagemRef: "municoes/municao-5-56x45mm.png", imagemInstalada: true, observacao: "Rifle de Assalto" }),
    mkEq("municao-7-62x39mm", "Munição 7.62x39mm", "Munições", "0", null, null, 0.5, "Cartucho militar pesado usado em fuzis de assalto robustos e metralhadoras.", { imagemRef: "municoes/municao-7-62x39mm.png", imagemInstalada: true, observacao: "Rifle de Assalto / Metralhadora pesada" }),

    // ----- REMÉDIOS E SAÚDE (31 com imagens instaladas + 5 kits do manual) -----
    mkEq("pomada-para-queimaduras", "Pomada para queimaduras", "Remédios", "+1", "medicina", "Medicina", 0.25, "Alivia dor, hidrata tecidos queimados e reduz o risco de infecção secundária.", { imagemRef: "remedios/pomada-para-queimaduras.png", imagemInstalada: true }),
    mkEq("pomada-antibiotica", "Pomada Antibiótica", "Remédios", "+1", "medicina", "Medicina", 0.25, "Aplicada em cortes e escoriações para prevenir infecções bacterianas durante expedições.", { imagemRef: "remedios/pomada-antibiotica.png", imagemInstalada: true }),
    mkEq("creme-antifungico", "Creme antifúngico", "Remédios", "0", "medicina", "Medicina", 0.25, "Trata micoses, assaduras e infecções de pele comuns após longas marchas com roupas úmidas.", { imagemRef: "remedios/creme-antifungico.png", imagemInstalada: true }),
    mkEq("creme-anti-inflamatorio", "Creme anti-inflamatório", "Remédios", "0", "medicina", "Medicina", 0.25, "Reduz inchaço e dores musculares ou articulares localizadas.", { imagemRef: "remedios/creme-anti-inflamatorio.png", imagemInstalada: true }),
    mkEq("analgesico", "Analgésico", "Remédios", "+1", "medicina", "Medicina", 0, "Reduz dor aguda e febre. Essencial para permitir descanso ou ação mesmo após ferimentos.", { imagemRef: "remedios/analgesico.png", imagemInstalada: true }),
    mkEq("anti-inflamatorio", "Anti-inflamatório", "Remédios", "+1", "medicina", "Medicina", 0, "Controla inflamações internas, inchaço e febre causados por traumas e infecções leves.", { imagemRef: "remedios/anti-inflamatorio.png", imagemInstalada: true }),
    mkEq("antibiotico", "Antibiótico", "Remédios", "+2", "medicina", "Medicina", 0.25, "Item raríssimo e valioso capaz de salvar vidas em infecções graves e pós-cirúrgicos.", { imagemRef: "remedios/antibiotico.png", imagemInstalada: true, observacao: "Alta raridade" }),
    mkEq("anti-alergico", "Anti-alérgico", "Remédios", "0", "medicina", "Medicina", 0, "Alivia reações alérgicas, picadas de insetos e crises respiratórias leves.", { imagemRef: "remedios/anti-alergico.png", imagemInstalada: true }),
    mkEq("protetor-gastrico", "Protetor Gástrico", "Remédios", "0", "medicina", "Medicina", 0, "Alivia gastrite, refluxo e irritações causadas por dieta precária ou uso prolongado de medicamentos.", { imagemRef: "remedios/protetor-gastrico.png", imagemInstalada: true }),
    mkEq("sais-de-reidratacao", "Sais de Reidratação", "Remédios", "+1", "medicina", "Medicina", 0.25, "Envelopes para dissolver em água limpa e reverter desidratação severa.", { imagemRef: "remedios/sais-de-reidratacao.png", imagemInstalada: true }),
    mkEq("antidiarreico", "Antidiarreico", "Remédios", "0", "medicina", "Medicina", 0, "Contém quadros intestinais causados por água ou alimentos contaminados.", { imagemRef: "remedios/antidiarreico.png", imagemInstalada: true }),
    mkEq("multivitaminico", "Multivitamínico", "Remédios", "0", "tolerancia", "Tolerância", 0.25, "Suplemento diário que compensa a falta de frutas e vegetais frescos em longos períodos.", { imagemRef: "remedios/multivitaminico.png", imagemInstalada: true }),
    mkEq("antisseptico", "Antisséptico", "Remédios", "+1", "medicina", "Medicina", 0.25, "Solução desinfetante para higienizar cortes profundos, mãos e instrumentos improvisados.", { imagemRef: "remedios/antisseptico.png", imagemInstalada: true }),
    mkEq("agua-oxigenada", "Água oxigenada", "Remédios", "+1", "medicina", "Medicina", 0.5, "Auxilia na limpeza inicial de feridas sujas, ajudando a soltar detritos e reduzir contaminação.", { imagemRef: "remedios/agua-oxigenada.png", imagemInstalada: true }),
    mkEq("soro-fisiologico", "Soro Fisiológico", "Remédios", "+1", "medicina", "Medicina", 0.5, "Solução estéril usada para lavar ferimentos, hidratar vias nasais e auxiliar em curativos.", { imagemRef: "remedios/soro-fisiologico.png", imagemInstalada: true }),
    mkEq("xarope-para-tosse", "Xarope para Tosse", "Remédios", "0", "medicina", "Medicina", 0.25, "Acalma crises de tosse — útil também para manter o silêncio em missões furtivas.", { imagemRef: "remedios/xarope-para-tosse.png", imagemInstalada: true }),
    mkEq("atadura-de-gaze", "Atadura de Gaze", "Remédios", "+1", "medicina", "Medicina", 0.25, "Tecido estéril absorvente para estancar sangramentos e proteger feridas abertas.", { imagemRef: "remedios/atadura-de-gaze.png", imagemInstalada: true }),
    mkEq("atadura-elastica", "Atadura Elástica", "Remédios", "+1", "medicina", "Medicina", 0.25, "Faixa de compressão para imobilizar torções, firmar talas e reduzir inchaço.", { imagemRef: "remedios/atadura-elastica.png", imagemInstalada: true }),
    mkEq("curativo-esteril", "Curativo estéril", "Remédios", "+1", "medicina", "Medicina", 0.25, "Curativo pronto embalado para selar ferimentos com menor risco de infecção.", { imagemRef: "remedios/curativo-esteril.png", imagemInstalada: true }),
    mkEq("bolsa-de-sangue-o-pos", "Bolsa de Sangue O+", "Remédios", "+2", "medicina", "Medicina", 0.5, "Compatível com receptores Rh positivos (O+, A+, B+, AB+). Requer refrigeração e equipe médica.", { imagemRef: "remedios/bolsa-de-sangue-o-pos.png", imagemInstalada: true, observacao: "Doador p/ Rh+" }),
    mkEq("bolsa-de-sangue-o-neg", "Bolsa de Sangue O-", "Remédios", "+2", "medicina", "Medicina", 0.5, "Doador universal compatível com todos os tipos sanguíneos. Extremamente valiosa.", { imagemRef: "remedios/bolsa-de-sangue-o-neg.png", imagemInstalada: true, observacao: "Doador Universal" }),
    mkEq("bolsa-de-sangue-a-pos", "Bolsa de Sangue A+", "Remédios", "+2", "medicina", "Medicina", 0.5, "Bolsa para transfusão compatível com pacientes A+ e AB+. Exige cuidado térmico.", { imagemRef: "remedios/bolsa-de-sangue-a-pos.png", imagemInstalada: true, observacao: "Receptores: A+, AB+" }),
    mkEq("bolsa-de-sangue-a-neg", "Bolsa de Sangue A-", "Remédios", "+2", "medicina", "Medicina", 0.5, "Bolsa rara para transfusão compatível com pacientes A+, A-, AB+ e AB-.", { imagemRef: "remedios/bolsa-de-sangue-a-neg.png", imagemInstalada: true, observacao: "Receptores: A, AB" }),
    mkEq("bolsa-de-sangue-b-pos", "Bolsa de Sangue B+", "Remédios", "+2", "medicina", "Medicina", 0.5, "Bolsa para transfusão compatível com pacientes B+ e AB+. Exige armazenamento frio.", { imagemRef: "remedios/bolsa-de-sangue-b-pos.png", imagemInstalada: true, observacao: "Receptores: B+, AB+" }),
    mkEq("bolsa-de-sangue-b-neg", "Bolsa de Sangue B-", "Remédios", "+2", "medicina", "Medicina", 0.5, "Bolsa rara para transfusão compatível com pacientes B+, B-, AB+ e AB-.", { imagemRef: "remedios/bolsa-de-sangue-b-neg.png", imagemInstalada: true, observacao: "Receptores: B, AB" }),
    mkEq("bolsa-de-sangue-ab-pos", "Bolsa de Sangue AB+", "Remédios", "+2", "medicina", "Medicina", 0.5, "Compatível exclusivamente com receptores AB+. Manter sob refrigeração controlada.", { imagemRef: "remedios/bolsa-de-sangue-ab-pos.png", imagemInstalada: true, observacao: "Receptor: AB+" }),
    mkEq("bolsa-de-sangue-ab-neg", "Bolsa de Sangue AB-", "Remédios", "+2", "medicina", "Medicina", 0.5, "Bolsa rara compatível com receptores AB+ e AB-. Exige conservação adequada.", { imagemRef: "remedios/bolsa-de-sangue-ab-neg.png", imagemInstalada: true, observacao: "Receptores: AB+, AB-" }),
    mkEq("camisinha", "Camisinha", "Remédios", "0", null, null, 0, "Item de saúde e higiene. Pode também proteger canos de armas ou fósforos da chuva.", { imagemRef: "remedios/camisinha.png", imagemInstalada: true }),
    mkEq("anticoncepcional", "Anticoncepcional", "Remédios", "0", null, null, 0, "Cartela hormonal de uso controlado e escassa após o colapso das farmácias.", { imagemRef: "remedios/anticoncepcional.png", imagemInstalada: true }),
    mkEq("antidepressivos", "Antidepressivos", "Remédios", "0", "tolerancia", "Tolerância", 0, "Medicação psiquiátrica que ajuda a estabilizar quadros severos de luto, trauma e depressão.", { imagemRef: "remedios/antidepressivos.png", imagemInstalada: true }),
    mkEq("sonifero", "Sonífero", "Remédios", "0", "medicina", "Medicina", 0, "Sedativo potente que induz sono profundo. Útil em repouso forçado ou cirurgias improvisadas.", { imagemRef: "remedios/sonifero.png", imagemInstalada: true }),
    mkEq("equip-medico-basico", "Equipamento médico básico", "Remédios", "+1", "medicina", "Medicina", 1, "Kit de primeiros socorros com pinças, tesoura, bandagens e medicamentos essenciais.", { imagemRef: "remedios/equipamento-medico-basico.png" }),
    mkEq("equip-medico-avancado", "Equipamento médico avançado", "Remédios", "+2", "medicina", "Medicina", 2, "Maleta cirúrgica completa com instrumental de sutura, estetoscópio e drogas de emergência.", { imagemRef: "remedios/equipamento-medico-avancado.png" }),
    mkEq("bolsa-ervas", "Bolsa com ervas medicinais", "Remédios", "+1", "medicina", "Medicina", 0.5, "Plantas medicinais secas usadas para infusões, compressas e cuidados naturais.", { imagemRef: "remedios/bolsa-com-ervas-medicinais.png" }),
    mkEq("medicamentos-drogas", "Medicamentos e drogas", "Remédios", "+1", "medicina", "Medicina", 0.5, "Sortimento variado de remédios controlados e analgésicos recolhidos de farmácias.", { imagemRef: "remedios/medicamentos-e-drogas.png" }),
    mkEq("estoque-drogas-med", "Estoque de drogas e medicamentos", "Remédios", "+1", "medicina", "Medicina", 0.5, "Reserva pessoal de fármacos e substâncias diversas com alto valor de troca.", { imagemRef: "remedios/estoque-de-drogas-e-medicamentos.png" }),

    // ----- EQUIPAMENTOS (23 da lista + itens do manual) -----
    mkEq("radio-comunicador", "Rádio comunicador", "Equipamentos", "+1", "lideranca", "Liderança", 0.5, "Transceptor bidirecional portátil para coordenar equipes em expedições curtas.", { imagemRef: "equipamentos/radio-comunicador.png" }),
    mkEq("radio-portatil-am-fm", "Rádio portátil AM/FM", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0.5, "Capta transmissões de emergência e sinais distantes de outras comunidades.", { imagemRef: "equipamentos/radio-portatil-am-fm.png" }),
    mkEq("binoculos", "Binóculos", "Equipamentos", "+2", "reconhecimento", "Reconhecimento", 0.5, "Permite observar hordas, acampamentos e estradas a grande distância com segurança.", { imagemRef: "equipamentos/binoculos.png" }),
    mkEq("gps-portatil", "GPS portátil", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 0.5, "Receptor de navegação compacto que facilita traçar rotas enquanto houver baterias e sinal.", { imagemRef: "equipamentos/gps-portatil.png" }),
    mkEq("bussola", "Bússola", "Equipamentos", "+2", "sobrevivencia", "Sobrevivência", 0, "Instrumento magnético confiável que nunca depende de bateria para orientação em mata ou estrada.", { imagemRef: "equipamentos/bussola.png" }),
    mkEq("lanterna-de-cabeca", "Lanterna de cabeça", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0.25, "Ilumina o caminho mantendo ambas as mãos livres para armas ou ferramentas.", { imagemRef: "equipamentos/lanterna-de-cabeca.png" }),
    mkEq("holofote-portatil", "Holofote portátil", "Equipamentos", "+2", "reconhecimento", "Reconhecimento", 1, "Foco luminoso potente para varredura noturna ou sinalização à distância.", { imagemRef: "equipamentos/holofote-portatil.png" }),
    mkEq("painel-solar-portatil", "Painel solar portátil", "Equipamentos", "+1", "tecnologia", "Tecnologia", 1.5, "Carrega baterias, rádios e lanternas usando luz solar sem gerar ruído nem gastar combustível.", { imagemRef: "equipamentos/painel-solar-portatil.png" }),
    mkEq("bateria-estacionaria", "Bateria estacionária", "Equipamentos", "0", "tecnologia", "Tecnologia", 2, "Armazena energia elétrica para rádios base, lâmpadas e equipamentos médicos do refúgio.", { imagemRef: "equipamentos/bateria-estacionaria.png" }),
    mkEq("inversor-de-energia", "Inversor de energia", "Equipamentos", "+1", "tecnologia", "Tecnologia", 1, "Converte energia de baterias 12V para corrente alternada capaz de ligar ferramentas e eletrônicos.", { imagemRef: "equipamentos/inversor-de-energia.png" }),
    mkEq("purificador-de-agua", "Purificador de água", "Equipamentos", "+2", "sobrevivencia", "Sobrevivência", 1.5, "Sistema doméstico que trata água turva e reduz drasticamente doenças hídricas no refúgio.", { imagemRef: "equipamentos/purificador-de-agua.png" }),
    mkEq("filtro-portatil-de-agua", "Filtro portátil de água", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 0.5, "Permite beber água de rios e lagos durante expedições removendo sedimentos e bactérias.", { imagemRef: "equipamentos/filtro-portatil-de-agua.png" }),
    mkEq("barraca", "Barraca de camping", "Equipamentos", "+2", "sobrevivencia", "Sobrevivência", 2, "Abrigo portátil impermeável que protege contra chuva, vento e frio durante viagens.", { imagemRef: "equipamentos/barraca-de-camping.png" }),
    mkEq("saco-dormir", "Saco de dormir", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 1, "Isolamento térmico compacto essencial para noites frias longe do refúgio.", { imagemRef: "equipamentos/saco-de-dormir.png" }),
    mkEq("fogareiro-portatil", "Fogareiro portátil", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 1, "Queimador compacto para ferver água e cozinhar sem produzir tanta fumaça quanto uma fogueira.", { imagemRef: "equipamentos/fogareiro-portatil.png" }),
    mkEq("caixa-termica", "Caixa térmica", "Equipamentos", "0", null, null, 1.5, "Mantém alimentos, bolsas de sangue e medicamentos resfriados durante deslocamentos.", { imagemRef: "equipamentos/caixa-termica.png" }),
    mkEq("refrigerador-portatil", "Refrigerador portátil", "Equipamentos", "0", "medicina", "Medicina", 2, "Geladeira elétrica compacta ideal para veículos ou bases com bateria estacionária.", { imagemRef: "equipamentos/refrigerador-portatil.png" }),
    mkEq("extintor-de-incendio", "Extintor de incêndio", "Equipamentos", "0", "tecnologia", "Tecnologia", 1.5, "Combate incêndios em veículos ou no refúgio. Também cria nuvem de fumaça para fuga.", { imagemRef: "equipamentos/extintor-de-incendio.png" }),
    mkEq("detector-de-fumaca", "Detector de fumaça", "Equipamentos", "0", "reconhecimento", "Reconhecimento", 0.25, "Alerta sonoro imediato em caso de incêndio ou invasão com fogo no refúgio.", { imagemRef: "equipamentos/detector-de-fumaca.png" }),
    mkEq("mascara-gas", "Máscara de gás", "Equipamentos", "+2", "tolerancia", "Tolerância", 1, "Filtra fumaça densa, poeira tóxica e agentes químicos irritantes no ar.", { imagemRef: "equipamentos/mascara-de-gas.png" }),
    mkEq("respirador-com-filtros", "Respirador com filtros", "Equipamentos", "+1", "tolerancia", "Tolerância", 0.5, "Máscara semifacial reutilizável ideal para entrar em prédios mofados, poeira e fumaça leve.", { imagemRef: "equipamentos/respirador-com-filtros.png" }),
    mkEq("detector-de-metais", "Detector de metais", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 1, "Ajuda a localizar armadilhas metálicas, munição enterrada ou esconderijos ocultos.", { imagemRef: "equipamentos/detector-de-metais.png" }),
    mkEq("camera-de-seguranca", "Câmera de segurança", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0.5, "Monitoramento remoto de portões e corredores do refúgio quando alimentada por energia.", { imagemRef: "equipamentos/camera-de-seguranca.png" }),

    // Equipamentos adicionais do Manual TWD RPG (inclui mapas que revelam a Névoa de Guerra!)
    mkEq("livro-mapas", "Livro de mapas", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0.5, "Atlas rodoviário completo da região. Revela todos os setores dos mapas na Névoa de Guerra.", { imagemRef: "equipamentos/livro-de-mapas.png", revelaMapa: "todos", observacao: "Revela todos os mapas" }),
    mkEq("mapa-virginia", "Mapa Rodoviário (Virgínia)", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0, "Mapa detalhado do sudoeste da Virgínia. Revela este mapa automaticamente na Névoa de Guerra.", { imagemRef: "equipamentos/mapa-rodoviario-virginia.png", revelaMapa: "virginia", observacao: "Revela Virgínia" }),
    mkEq("mapa-georgia", "Mapa Rodoviário (Geórgia)", "Equipamentos", "+1", "reconhecimento", "Reconhecimento", 0, "Mapa detalhado do nordeste da Geórgia. Revela este mapa automaticamente na Névoa de Guerra.", { imagemRef: "equipamentos/mapa-rodoviario-georgia.png", revelaMapa: "georgia", observacao: "Revela Geórgia" }),
    mkEq("equip-sobrevivencia", "Equipamento de sobrevivência", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 1, "Conjunto prático com cantil, lona, pederneira e itens básicos para acampar longe da base.", { imagemRef: "equipamentos/equipamento-de-sobrevivencia.png" }),
    mkEq("mochila-sobrevivencia", "Mochila com equipamento de sobrevivência", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 1, "Mochila pronta para evacuação imediata com kit básico de sobrevivência.", { imagemRef: "equipamentos/mochila-com-equipamento-de-sobrevivencia.png" }),
    mkEq("cozinha-campanha", "Cozinha de campanha", "Equipamentos", "0", null, null, 1, "Utensílios metálicos compactos para preparar refeições em expedições prolongadas.", { imagemRef: "equipamentos/cozinha-de-campanha.png" }),
    mkEq("vara-pesca", "Vara de pesca", "Equipamentos", "+1", "sobrevivencia", "Sobrevivência", 0.5, "Equipamento silencioso para obter proteína em rios e lagos próximos ao acampamento.", { imagemRef: "equipamentos/vara-de-pesca.png" }),
    mkEq("cigarros-chicletes", "Maço de cigarros / chicletes", "Equipamentos", "+1", "manipulacao", "Manipulação", 0, "Artigo raro muito útil para negociar favores, acalmar nervos e ganhar confiança.", { imagemRef: "equipamentos/maco-de-cigarros-chicletes.png" }),
    mkEq("distintivo-oficial", "Distintivo oficial", "Equipamentos", "+1", "manipulacao", "Manipulação", 0, "Insígnia policial ou militar que ainda impõe autoridade sobre muitos sobreviventes.", { imagemRef: "equipamentos/distintivo-oficial.png" }),
    mkEq("violao-guitarra", "Violão / Guitarra", "Equipamentos", "+1", "lideranca", "Liderança", 1, "Instrumento musical capaz de aliviar o estresse e unir o grupo em noites silenciosas.", { imagemRef: "equipamentos/violao-guitarra.png" }),
    mkEq("walkie-talkies", "Walkie-talkies", "Equipamentos", "+1", "lideranca", "Liderança", 0.5, "Par de rádios curtos indispensáveis para patrulhas e comunicação durante emboscadas.", { imagemRef: "equipamentos/walkie-talkies.png" }),
    mkEq("radio-manivela", "Rádio de manivela", "Equipamentos", "+1", "lideranca", "Liderança", 0.5, "Rádio de emergência carregado manualmente, dispensando pilhas ou energia elétrica.", { imagemRef: "equipamentos/radio-de-manivela.png" }),
    mkEq("biblia", "Bíblia", "Equipamentos", "+1", "lideranca", "Liderança", 0.5, "Livro sagrado capaz de oferecer conforto espiritual e apoiar discursos inspiradores.", { imagemRef: "equipamentos/biblia.png" }),
    mkEq("algemas", "Algemas", "Equipamentos", "0", null, null, 0.5, "Algemas metálicas resistentes usadas para conter prisioneiros ou ameaças vivas.", { imagemRef: "equipamentos/algemas.png" }),
    mkEq("camera", "Câmera", "Equipamentos", "0", null, null, 0.5, "Câmera fotográfica útil para registrar pistas, locais perigosos e rostos conhecidos.", { imagemRef: "equipamentos/camera.png" }),
    mkEq("diario", "Diário", "Equipamentos", "0", null, null, 0, "Caderno pessoal para registrar rotas, acontecimentos e memórias desta nova era.", { imagemRef: "equipamentos/diario.png" }),
    mkEq("chapeu", "Chapéu", "Equipamentos", "0", null, null, 0, "Protege do sol e da chuva leve e se torna marca registrada do sobrevivente.", { imagemRef: "equipamentos/chapeu.png" }),
    mkEq("anotacoes-livro", "Anotações para um livro sobre esta nova era", "Equipamentos", "0", null, null, 0, "Manuscritos e observações acumuladas sobre a reconstrução da sociedade.", { imagemRef: "equipamentos/anotacoes-para-um-livro-sobre-esta-nova-era.png" }),

    // ----- FERRAMENTAS (62 da lista + Caixa de ferramentas e Gazua) -----
    mkEq("caixa-ferramentas", "Caixa de ferramentas", "Ferramentas", "+2", "tecnologia", "Tecnologia", 1, "Conjunto completo de ferramentas básicas para reparos em veículos, barricadas e equipamentos.", { imagemRef: "ferramentas/caixa-de-ferramentas.png" }),
    mkEq("gazua", "Gazua (ferramenta para arrombar fechaduras)", "Ferramentas", "+2", "tecnologia", "Tecnologia", 0, "Kit silencioso para destrancar portas, cofres simples e cadeados sem fazer barulho.", { imagemRef: "ferramentas/gazua.png" }),
    mkEq("martelo", "Martelo", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Ferramenta essencial para erguer barricadas, pregar tábuas e pequenos reparos.", { imagemRef: "ferramentas/martelo.png" }),
    mkEq("martelo-de-borracha", "Martelo de borracha", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Usado para encaixes mecânicos e chaparia sem danificar ou fazer ruído metálico alto.", { imagemRef: "ferramentas/martelo-de-borracha.png" }),
    mkEq("pe-de-cabra-equip", "Pé de cabra", "Ferramentas", "+2", "forca", "Força", 1, "Alavanca de aço robusta para forçar portas emperradas, caixotes e tábuas.", { imagemRef: "ferramentas/pe-de-cabra.png", armaVinculada: "Pé de Cabra" }),
    mkEq("chave-de-fenda", "Chave de fenda", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Ferramenta leve útil para abrir painéis, consertar eletrônicos ou improviso rápido.", { imagemRef: "ferramentas/chave-de-fenda.png" }),
    mkEq("chave-phillips", "Chave Phillips", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Chave em estrela necessária para desmontar rádios, veículos e carcaças de equipamentos.", { imagemRef: "ferramentas/chave-phillips.png" }),
    mkEq("chave-inglesa", "Chave inglesa", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Chave ajustável indispensável para tubulações, porcas grandes e reparos automotivos.", { imagemRef: "ferramentas/chave-inglesa.png" }),
    mkEq("chave-de-boca", "Chave de boca", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Ferramenta de medida fixa para apertar ou soltar parafusos em locais apertados.", { imagemRef: "ferramentas/chave-de-boca.png" }),
    mkEq("chave-combinada", "Chave combinada", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Combina boca fixa e estrela para reparos rápidos em motores e estruturas.", { imagemRef: "ferramentas/chave-combinada.png" }),
    mkEq("chave-allen", "Chave Allen", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Chave hexagonal usada em bicicletas, armas acessórias e peças industriais.", { imagemRef: "ferramentas/chave-allen.png" }),
    mkEq("chave-de-roda", "Chave de roda", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Essencial para trocar pneus furados. Também pode servir como arma pesada de improviso.", { imagemRef: "ferramentas/chave-de-roda.png" }),
    mkEq("jogo-de-soquetes", "Jogo de soquetes", "Ferramentas", "+1", "tecnologia", "Tecnologia", 1, "Conjunto variado de cachimbos metálicos para manutenção mecânica completa.", { imagemRef: "ferramentas/jogo-de-soquetes.png" }),
    mkEq("catraca", "Catraca", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Chave reversível que agiliza muito o aperto e remoção de porcas em motores.", { imagemRef: "ferramentas/catraca.png" }),
    mkEq("alicate-universal", "Alicate universal", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Ferramenta versátil para segurar, torcer e cortar fios ou arames.", { imagemRef: "ferramentas/alicate-universal.png" }),
    mkEq("alicate-de-corte", "Alicate de corte", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Corta arames farpados finos, cabos elétricos e abraçadeiras com silêncio.", { imagemRef: "ferramentas/alicate-de-corte.png" }),
    mkEq("alicate-de-pressao", "Alicate de pressão", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Trava com firmeza sobre porcas espanadas e peças metálicas durante solda ou corte.", { imagemRef: "ferramentas/alicate-de-pressao.png" }),
    mkEq("alicate-desencapador", "Alicate desencapador", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Prepara fios elétricos para painéis solares, rádios e geradores no refúgio.", { imagemRef: "ferramentas/alicate-desencapador.png" }),
    mkEq("torques", "Torquês", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Arranca pregos teimosos e corta arames grossos durante construção ou desmontagem.", { imagemRef: "ferramentas/torques.png" }),
    mkEq("arco-de-serra", "Arco de serra", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Serra fina feita para cortar tubos de metal, correntes finas e barras de aço.", { imagemRef: "ferramentas/arco-de-serra.png" }),
    mkEq("serra-manual", "Serra manual", "Ferramentas", "0", "tecnologia", "Tecnologia", 1, "Útil para preparar madeira de barricadas, cabos de lanças e lenha.", { imagemRef: "ferramentas/serra-manual.png" }),
    mkEq("serra-eletrica", "Serra elétrica", "Ferramentas", "+2", "tecnologia", "Tecnologia", 2, "Corte rápido de madeira e estruturas, porém exige energia e produz ruído extremo.", { imagemRef: "ferramentas/serra-eletrica.png", observacao: "Muito barulhenta" }),
    mkEq("furadeira", "Furadeira", "Ferramentas", "+1", "tecnologia", "Tecnologia", 1, "Perfura madeira e metal para reforçar defesas e montar oficinas no refúgio.", { imagemRef: "ferramentas/furadeira.png" }),
    mkEq("parafusadeira", "Parafusadeira", "Ferramentas", "+1", "tecnologia", "Tecnologia", 1, "Agiliza a montagem de cercas, prateleiras e placas protetoras.", { imagemRef: "ferramentas/parafusadeira.png" }),
    mkEq("brocas", "Brocas", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Estojo de brocas sobressalentes para madeira, alvenaria e aço.", { imagemRef: "ferramentas/brocas.png" }),
    mkEq("esmerilhadeira", "Esmerilhadeira", "Ferramentas", "+1", "tecnologia", "Tecnologia", 1.5, "Corta cadeados grossos, chapas metálicas e afia lâminas rapidamente.", { imagemRef: "ferramentas/esmerilhadeira.png", observacao: "Gera faíscas e barulho" }),
    mkEq("lixadeira", "Lixadeira", "Ferramentas", "0", "tecnologia", "Tecnologia", 1, "Prepara madeira e superfícies metálicas antes de pintura, colagem ou reparos.", { imagemRef: "ferramentas/lixadeira.png" }),
    mkEq("lima-de-metal", "Lima de metal", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Afia facas, machados e lanças silenciosamente durante descansos no acampamento.", { imagemRef: "ferramentas/lima-de-metal.png" }),
    mkEq("talhadeira", "Talhadeira", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Cinzel de aço para quebrar concreto, tijolos e abrir passagens estreitas.", { imagemRef: "ferramentas/talhadeira.png" }),
    mkEq("formao", "Formão", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Ferramenta de marcenaria para encaixes em madeira, portas e fortificações.", { imagemRef: "ferramentas/formao.png" }),
    mkEq("trena", "Trena", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Mede espaços com precisão para planejar muros, rampas e projetos da base.", { imagemRef: "ferramentas/trena.png" }),
    mkEq("nivel-de-bolha", "Nível de bolha", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Garante que estruturas e bancadas construídas no refúgio fiquem estáveis.", { imagemRef: "ferramentas/nivel-de-bolha.png" }),
    mkEq("esquadro", "Esquadro", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Auxilia cortes retos e escoras firmes em projetos de carpintaria.", { imagemRef: "ferramentas/esquadro.png" }),
    mkEq("lanterna", "Lanterna", "Ferramentas", "+1", "reconhecimento", "Reconhecimento", 0.5, "Lanterna de mão essencial para explorar prédios escuros, porões e túneis.", { imagemRef: "ferramentas/lanterna.png" }),
    mkEq("multimetro", "Multímetro", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Diagnostica baterias automotivas, painéis solares, fiação e geradores defeituosos.", { imagemRef: "ferramentas/multimetro.png" }),
    mkEq("ferro-de-solda", "Ferro de solda", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Conserta placas de rádios, sistemas de segurança e conexões eletrônicas finas.", { imagemRef: "ferramentas/ferro-de-solda.png" }),
    mkEq("maquina-de-solda", "Máquina de solda", "Ferramentas", "+2", "tecnologia", "Tecnologia", 3, "Permite blindar veículos, reforçar portões de aço e fabricar armaduras pesadas.", { imagemRef: "ferramentas/maquina-de-solda.png", observacao: "Exige energia / gerador" }),
    mkEq("macaco-hidraulico", "Macaco hidráulico", "Ferramentas", "+1", "tecnologia", "Tecnologia", 1.5, "Ergue carros e caminhões para troca de pneus, manutenção ou remoção de detritos.", { imagemRef: "ferramentas/macaco-hidraulico.png" }),
    mkEq("compressor-de-ar", "Compressor de ar", "Ferramentas", "+1", "tecnologia", "Tecnologia", 2.5, "Enche pneus rapidamente e alimenta ferramentas pneumáticas na oficina do refúgio.", { imagemRef: "ferramentas/compressor-de-ar.png" }),
    mkEq("bomba-manual-de-ar", "Bomba manual de ar", "Ferramentas", "0", "tecnologia", "Tecnologia", 1, "Enche pneus de bicicleta, moto ou carro sem depender de eletricidade.", { imagemRef: "ferramentas/bomba-manual-de-ar.png" }),
    mkEq("kit-de-reparo-de-pneus", "Kit de reparo de pneus", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.5, "Remendos e macarrão automotivo para selar furos rapidamente na estrada.", { imagemRef: "ferramentas/kit-de-reparo-de-pneus.png" }),
    mkEq("guincho-manual", "Guincho manual", "Ferramentas", "+2", "forca", "Força", 1.5, "Catraca de cabo de aço usada para desatolar veículos e içar cargas pesadas.", { imagemRef: "ferramentas/guincho-manual.png" }),
    mkEq("enxada", "Enxada", "Ferramentas", "0", "sobrevivencia", "Sobrevivência", 1, "Ferramenta indispensável para preparar o solo e manter hortas produtivas na base.", { imagemRef: "ferramentas/enxada.png" }),
    mkEq("serrote", "Serrote", "Ferramentas", "0", "tecnologia", "Tecnologia", 1, "Serra robusta de carpinteiro para madeira grossa e tábuas de defesa.", { imagemRef: "ferramentas/serrote.png" }),
    mkEq("carrinho-de-mao", "Carrinho de mão", "Ferramentas", "0", null, null, 0, "Transporta grandes volumes de terra, suprimentos, água ou sucata pelo refúgio.", { imagemRef: "ferramentas/carrinho-de-mao.png", observacao: "Equipamento de base" }),
    mkEq("escada-portatil", "Escada portátil", "Ferramentas", "+1", "mobilidade", "Mobilidade", 2, "Ajuda a escalar muros, inspecionar telhados e criar rotas de fuga elevadas.", { imagemRef: "ferramentas/escada-portatil.png" }),
    mkEq("morsa-de-bancada", "Morsa de bancada", "Ferramentas", "0", "tecnologia", "Tecnologia", 2, "Fixa peças metálicas ou de madeira para cortes, lixamento e soldas precisas.", { imagemRef: "ferramentas/morsa-de-bancada.png" }),
    mkEq("bancada-de-ferramentas", "Bancada de ferramentas", "Ferramentas", "+2", "tecnologia", "Tecnologia", 0, "Estação completa de trabalho fixa para projetos complexos do refúgio.", { imagemRef: "ferramentas/bancada-de-ferramentas.png", observacao: "Mobília fixa de oficina" }),
    mkEq("gerador-portatil", "Gerador portátil", "Ferramentas", "0", "tecnologia", "Tecnologia", 3, "Gera eletricidade usando gasolina ou diesel. Barulhento — deve ser isolado.", { imagemRef: "ferramentas/gerador-portatil.png", observacao: "Muito barulhento" }),
    mkEq("pregos", "Pregos", "Ferramentas", "0", null, null, 0.5, "Caixa sortida de pregos de aço para barricar portas e janelas.", { imagemRef: "ferramentas/pregos.png" }),
    mkEq("parafusos", "Parafusos", "Ferramentas", "0", null, null, 0.5, "Essenciais para fixações resistentes em madeira, chapas e suportes.", { imagemRef: "ferramentas/parafusos.png" }),
    mkEq("porcas-e-arruelas", "Porcas e arruelas", "Ferramentas", "0", null, null, 0.5, "Complementam parafusos em estruturas submetidas a vibração, como veículos e portões.", { imagemRef: "ferramentas/porcas-e-arruelas.png" }),
    mkEq("fita-isolante", "Fita isolante", "Ferramentas", "0", "tecnologia", "Tecnologia", 0, "Isola emendas elétricas e ajuda em consertos rápidos de cabos e rádios.", { imagemRef: "ferramentas/fita-isolante.png" }),
    mkEq("fita-adesiva-reforcada", "Fita adesiva reforçada", "Ferramentas", "+1", "tecnologia", "Tecnologia", 0.25, "A famosa silver tape. Conserta barracas, armaduras improvisadas e quase qualquer objeto.", { imagemRef: "ferramentas/fita-adesiva-reforcada.png" }),
    mkEq("cola-instantanea", "Cola instantânea", "Ferramentas", "0", "tecnologia", "Tecnologia", 0, "Adesivo rápido para plásticos, peças pequenas e até fechamento emergencial de cortes.", { imagemRef: "ferramentas/cola-instantanea.png" }),
    mkEq("cola-epoxi", "Cola epóxi", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Resina bicomponente extremamente forte para vedar tanques, tubos e reparar metal.", { imagemRef: "ferramentas/cola-epoxi.png" }),
    mkEq("arame", "Arame", "Ferramentas", "0", "sobrevivencia", "Sobrevivência", 0.5, "Rolo de arame metálico ideal para cercas, armadilhas sonoras e amarrações firmes.", { imagemRef: "ferramentas/arame.png" }),
    mkEq("corda-10m", "Corda", "Ferramentas", "+2", "mobilidade", "Mobilidade", 1, "Corda resistente de 10 metros para escalada, resgates e amarração de cargas.", { imagemRef: "ferramentas/corda.png" }),
    mkEq("corrente-metalica", "Corrente metálica", "Ferramentas", "0", "forca", "Força", 1.5, "Trava portões pesados, ancora veículos ou atua em reboques improvisados.", { imagemRef: "ferramentas/corrente-metalica.png" }),
    mkEq("lubrificante", "Lubrificante", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.25, "Spray anticorrosivo que destrava fechaduras, correntes, peças enferrujadas e armas.", { imagemRef: "ferramentas/lubrificante.png" }),
    mkEq("graxa", "Graxa", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Lubrificante pastoso indispensável em rolamentos, dobradiças pesadas e eixos.", { imagemRef: "ferramentas/graxa.png" }),
    mkEq("lixa", "Lixa", "Ferramentas", "0", "tecnologia", "Tecnologia", 0, "Remove ferrugem e prepara superfícies antes de solda, cola ou pintura.", { imagemRef: "ferramentas/lixa.png" }),
    mkEq("eletrodos-de-solda", "Eletrodos de solda", "Ferramentas", "0", "tecnologia", "Tecnologia", 0.5, "Varetas consumíveis obrigatórias para operar máquinas de solda elétrica.", { imagemRef: "ferramentas/eletrodos-de-solda.png" }),
    mkEq("fita-veda-rosca", "Fita veda-rosca", "Ferramentas", "0", "tecnologia", "Tecnologia", 0, "Evita vazamentos em encanamentos de água, bombas e coletores do refúgio.", { imagemRef: "ferramentas/fita-veda-rosca.png" }),

    // ----- COMBUSTÍVEIS (10 da lista) -----
    mkEq("gasolina-comum", "Gasolina comum", "Combustíveis", "0", null, null, 2, "Galão de combustível mais comum para carros, motos e geradores portáteis.", { imagemRef: "combustiveis/gasolina-comum.png", observacao: "Degrada após meses parada" }),
    mkEq("gasolina-aditivada", "Gasolina aditivada", "Combustíveis", "0", null, null, 2, "Gasolina com aditivos detergentes que ajudam a preservar bicos e motores por mais tempo.", { imagemRef: "combustiveis/gasolina-aditivada.png" }),
    mkEq("gasolina-premium", "Gasolina premium", "Combustíveis", "0", null, null, 2, "Combustível de alta octanagem com melhor conservação para motores exigentes.", { imagemRef: "combustiveis/gasolina-premium.png" }),
    mkEq("diesel-comum", "Diesel comum", "Combustíveis", "0", null, null, 2, "Indispensável para caminhões, tratores, ônibus e veículos militares antigos.", { imagemRef: "combustiveis/diesel-comum.png" }),
    mkEq("diesel-s-10", "Diesel S-10", "Combustíveis", "0", null, null, 2, "Diesel refinado com baixo enxofre exigido por caminhonetes e motores modernos.", { imagemRef: "combustiveis/diesel-s-10.png" }),
    mkEq("etanol", "Etanol", "Combustíveis", "0", null, null, 2, "Combustível vegetal inflamável útil em motores flex, fogareiros e molotovs.", { imagemRef: "combustiveis/etanol.png" }),
    mkEq("querosene", "Querosene", "Combustíveis", "0", null, null, 2, "Combustível estável para lampiões, aquecedores, limpeza de peças e fogo controlado.", { imagemRef: "combustiveis/querosene.png" }),
    mkEq("querosene-de-aviacao", "Querosene de aviação", "Combustíveis", "0", null, null, 2, "Combustível específico para helicópteros e turbinas. Extremamente raro.", { imagemRef: "combustiveis/querosene-de-aviacao.png" }),
    mkEq("botijao-de-gas", "Botijão de gás", "Combustíveis", "0", null, null, 2, "GLP para fogões de cozinha e aquecedores no refúgio. Também é perigosamente explosivo.", { imagemRef: "combustiveis/botijao-de-gas.png" }),
    mkEq("cilindro-de-propano", "Cilindro de propano", "Combustíveis", "0", null, null, 1, "Botija portátil usada em fogareiros de camping, maçaricos e aquecedores menores.", { imagemRef: "combustiveis/cilindro-de-propano.png" }),

    // ----- PEÇAS DE VEÍCULOS (40 da lista) -----
    mkEq("alternador", "Alternador", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Recarrega a bateria automotiva enquanto o motor funciona e mantém o sistema elétrico ativo.", { imagemRef: "pecas-veiculos/alternador.png" }),
    mkEq("motor-de-partida", "Motor de partida", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Gira o motor para dar a ignição inicial. Sem ele, o veículo só pega no tranco.", { imagemRef: "pecas-veiculos/motor-de-partida.png" }),
    mkEq("bateria-automotiva", "Bateria automotiva", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2, "Fornece energia para partida, faróis e sistemas elétricos. Útil também em rádios base.", { imagemRef: "pecas-veiculos/bateria-automotiva.png" }),
    mkEq("velas-de-ignicao", "Velas de ignição", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.25, "Geram a faísca que queima o combustível nos cilindros. Também servem para quebrar vidros.", { imagemRef: "pecas-veiculos/velas-de-ignicao.png" }),
    mkEq("bobina-de-ignicao", "Bobina de ignição", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Transforma a tensão da bateria para alimentar corretamente as velas de ignição.", { imagemRef: "pecas-veiculos/bobina-de-ignicao.png" }),
    mkEq("filtro-de-ar", "Filtro de ar", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Impede poeira e detritos de danificar o motor em estradas de terra.", { imagemRef: "pecas-veiculos/filtro-de-ar.png" }),
    mkEq("filtro-de-oleo", "Filtro de óleo", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Retém impurezas do lubrificante para prolongar a vida útil do motor.", { imagemRef: "pecas-veiculos/filtro-de-oleo.png" }),
    mkEq("filtro-de-combustivel", "Filtro de combustível", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Indispensável para lidar com gasolina velha ou suja sifonada de carros abandonados.", { imagemRef: "pecas-veiculos/filtro-de-combustivel.png" }),
    mkEq("radiador", "Radiador", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2, "Resfria o motor evitando superaquecimento em viagens longas ou barricadas.", { imagemRef: "pecas-veiculos/radiador.png" }),
    mkEq("bomba-d-agua", "Bomba d'água", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Faz o líquido de arrefecimento circular constantemente pelo bloco do motor.", { imagemRef: "pecas-veiculos/bomba-d-agua.png" }),
    mkEq("ventoinha", "Ventoinha", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Ventilador do radiador essencial quando o veículo anda devagar desviando de errantes.", { imagemRef: "pecas-veiculos/ventoinha.png" }),
    mkEq("mangueira-do-radiador", "Mangueira do radiador", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Conecta o motor ao radiador. Rachaduras causam vazamento rápido de água.", { imagemRef: "pecas-veiculos/mangueira-do-radiador.png" }),
    mkEq("valvula-termostatica", "Válvula termostática", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.25, "Regula a temperatura ideal de trabalho do motor controlando o fluxo de arrefecimento.", { imagemRef: "pecas-veiculos/valvula-termostatica.png" }),
    mkEq("bomba-de-combustivel", "Bomba de combustível", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Envia combustível do tanque até o motor mantendo a pressão constante.", { imagemRef: "pecas-veiculos/bomba-de-combustivel.png" }),
    mkEq("bicos-injetores", "Bicos injetores", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Pulverizam o combustível no motor. Costumam entupir com gasolina velha.", { imagemRef: "pecas-veiculos/bicos-injetores.png" }),
    mkEq("correia-de-acessorios", "Correia de acessórios", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.25, "Aciona alternador, bomba d'água e direção. Se arrebentar, o carro logo para.", { imagemRef: "pecas-veiculos/correia-de-acessorios.png" }),
    mkEq("kit-de-embreagem", "Kit de embreagem", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2, "Permite trocar marchas em veículos manuais e suportar arrancadas em fuga.", { imagemRef: "pecas-veiculos/kit-de-embreagem.png" }),
    mkEq("caixa-de-cambio", "Caixa de câmbio", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 4, "Transmissão completa responsável pelas marchas e força das rodas.", { imagemRef: "pecas-veiculos/caixa-de-cambio.png" }),
    mkEq("eixo-carda", "Eixo cardã", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 3, "Transmite o giro da transmissão às rodas traseiras de caminhonetes e utilitários.", { imagemRef: "pecas-veiculos/eixo-carda.png" }),
    mkEq("semieixo", "Semieixo", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2, "Leva torque diretamente do câmbio às rodas dianteiras ou traseiras.", { imagemRef: "pecas-veiculos/semieixo.png" }),
    mkEq("amortecedor", "Amortecedor", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Absorve impactos em estradas esburacadas e mantém o veículo estável.", { imagemRef: "pecas-veiculos/amortecedor.png" }),
    mkEq("mola-de-suspensao", "Mola de suspensão", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Sustenta o peso total do carro e da carga de suprimentos no porta-malas.", { imagemRef: "pecas-veiculos/mola-de-suspensao.png" }),
    mkEq("bandeja-de-suspensao", "Bandeja de suspensão", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Estrutura que conecta a roda ao chassi garantindo alinhamento na estrada.", { imagemRef: "pecas-veiculos/bandeja-de-suspensao.png" }),
    mkEq("rolamento-de-roda", "Rolamento de roda", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Permite o giro suave das rodas sem superaquecimento nem ruído metálico.", { imagemRef: "pecas-veiculos/rolamento-de-roda.png" }),
    mkEq("pastilhas-de-freio", "Pastilhas de freio", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Peças de atrito essenciais para frenagens seguras durante perseguições.", { imagemRef: "pecas-veiculos/pastilhas-de-freio.png" }),
    mkEq("disco-de-freio", "Disco de freio", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Superfície metálica onde as pastilhas atuam para parar o veículo.", { imagemRef: "pecas-veiculos/disco-de-freio.png" }),
    mkEq("pinca-de-freio", "Pinça de freio", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Pressiona as pastilhas contra o disco mediante pressão hidráulica.", { imagemRef: "pecas-veiculos/pinca-de-freio.png" }),
    mkEq("cilindro-mestre", "Cilindro mestre", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Distribui pressão do pedal de freio para todas as rodas do veículo.", { imagemRef: "pecas-veiculos/cilindro-mestre.png" }),
    mkEq("fluido-de-freio", "Fluido de freio", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Líquido hidráulico vital para o funcionamento confiável dos freios.", { imagemRef: "pecas-veiculos/fluido-de-freio.png" }),
    mkEq("bomba-de-direcao", "Bomba de direção", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Facilita manobras rápidas em veículos pesados ou caminhonetes com direção hidráulica.", { imagemRef: "pecas-veiculos/bomba-de-direcao.png" }),
    mkEq("pneu", "Pneu", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2, "Pneu sobressalente indispensável após passar por armadilhas ou estradas destruídas.", { imagemRef: "pecas-veiculos/pneu.png" }),
    mkEq("roda-de-estepe", "Roda de estepe", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2.5, "Conjunto completo de aro e pneu pronto para substituição imediata na estrada.", { imagemRef: "pecas-veiculos/roda-de-estepe.png" }),
    mkEq("farol", "Farol", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1, "Reposição de iluminação dianteira para viagens noturnas em estradas sem luz.", { imagemRef: "pecas-veiculos/farol.png" }),
    mkEq("caixa-de-fusiveis", "Caixa de fusíveis", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Protege o chicote elétrico do veículo contra curtos durante reparos.", { imagemRef: "pecas-veiculos/caixa-de-fusiveis.png" }),
    mkEq("para-brisa", "Para-brisa", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 2.5, "Vidro frontal laminado que protege os ocupantes de chuva, detritos e ataques.", { imagemRef: "pecas-veiculos/para-brisa.png" }),
    mkEq("retrovisor", "Retrovisor", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Permite vigiar perseguidores e errantes que se aproximam pela retaguarda.", { imagemRef: "pecas-veiculos/retrovisor.png" }),
    mkEq("silencioso-do-escapamento", "Silencioso do escapamento", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 1.5, "Reduz consideravelmente o ronco do motor, diminuindo o risco de atrair hordas.", { imagemRef: "pecas-veiculos/silencioso-do-escapamento.png" }),
    mkEq("aditivo-de-radiador", "Aditivo de radiador", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Evita corrosão e fervura da água no sistema de arrefecimento do motor.", { imagemRef: "pecas-veiculos/aditivo-de-radiador.png" }),
    mkEq("oleo-de-motor", "Óleo de motor", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Garante lubrificação básica contra fundimento em viagens longas.", { imagemRef: "pecas-veiculos/oleo-de-motor.png" }),
    mkEq("jogo-de-juntas", "Jogo de juntas", "Peças de Veículos", "0", "tecnologia", "Tecnologia", 0.5, "Conjunto de vedação para reparos sérios em cabeçote, cárter e tampa de válvulas.", { imagemRef: "pecas-veiculos/jogo-de-juntas.png" }),

    // ----- VEÍCULOS (51 da lista + 8 genéricos do manual) -----
    mkEq("winnebago-chieftain-1973", "Motorhome Winnebago Chieftain D-27C de 1973", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Clássica casa sobre rodas com camas, cozinha e espaço para todo o grupo. Alto consumo de combustível.", { imagemRef: "veiculos/motorhome-winnebago-chieftain-d-27c-de-1973.png", observacao: "Gasolina • Base móvel" }),
    mkEq("toyota-corolla", "Toyota Corolla", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã confiável e econômico, famoso por exigir pouca manutenção após anos parado.", { imagemRef: "veiculos/toyota-corolla.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("honda-civic", "Honda Civic", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã ágil e silencioso com ótimo consumo para expedições rápidas em asfalto.", { imagemRef: "veiculos/honda-civic.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("ford-fusion", "Ford Fusion", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã médio confortável com bom porta-malas e boa estabilidade em rodovias.", { imagemRef: "veiculos/ford-fusion.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("chevrolet-impala", "Chevrolet Impala", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã grande e robusto, comum em frotas antigas e fácil de achar peças nos EUA.", { imagemRef: "veiculos/chevrolet-impala.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("ford-mustang", "Ford Mustang", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Coupê esportivo veloz e barulhento. Excelente para fugir no asfalto, ruim em terra.", { imagemRef: "veiculos/ford-mustang.png", observacao: "Gasolina • Alto ruído" }),
    mkEq("chevrolet-corvette", "Chevrolet Corvette", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Esportivo extremamente rápido com porta-malas pequeno e baixíssima altura do solo.", { imagemRef: "veiculos/chevrolet-corvette.png", observacao: "Gasolina • 2 lugares" }),
    mkEq("volkswagen-jetta", "Volkswagen Jetta", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã equilibrado com boa economia de combustível e direção precisa.", { imagemRef: "veiculos/volkswagen-jetta.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("buick-lesabre", "Buick LeSabre", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Sedã clássico espaçoso com suspensão macia e motor V6 durável.", { imagemRef: "veiculos/buick-lesabre.png", observacao: "Gasolina • 5–6 lugares" }),
    mkEq("ford-f-150", "Ford F-150", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape americana icônica, resistente e com caçamba ideal para suprimentos e toras.", { imagemRef: "veiculos/ford-f-150.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("chevrolet-silverado", "Chevrolet Silverado", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape de grande porte preparada para estradas ruins, reboque e barricadas móveis.", { imagemRef: "veiculos/chevrolet-silverado.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("dodge-ram-1500", "Dodge Ram 1500", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape forte e espaçosa muito útil em expedições fora de estrada e transporte de equipe.", { imagemRef: "veiculos/dodge-ram-1500.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("toyota-tacoma", "Toyota Tacoma", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape média extremamente durável com excelente desempenho off-road.", { imagemRef: "veiculos/toyota-tacoma.png", observacao: "Gasolina • 4x4" }),
    mkEq("chevrolet-colorado", "Chevrolet Colorado", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape média ágil que combina boa caçamba e consumo moderado.", { imagemRef: "veiculos/chevrolet-colorado.png", observacao: "Gasolina/Diesel" }),
    mkEq("ford-ranger", "Ford Ranger", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape compacta confiável, fácil de esconder e reparar em oficinas simples.", { imagemRef: "veiculos/ford-ranger.png", observacao: "Gasolina/Diesel" }),
    mkEq("gmc-sierra", "GMC Sierra", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Picape pesada com amplo espaço interno e alta capacidade de carga.", { imagemRef: "veiculos/gmc-sierra.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("chevrolet-avalanche", "Chevrolet Avalanche", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Mistura de SUV e picape com cabine espaçosa para até cinco sobreviventes.", { imagemRef: "veiculos/chevrolet-avalanche.png", observacao: "Gasolina • 5 lugares" }),
    mkEq("chevrolet-tahoe", "Chevrolet Tahoe", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "SUV robusto de chassi forte muito usado por agências policiais e famílias grandes.", { imagemRef: "veiculos/chevrolet-tahoe.png", observacao: "Gasolina • 7 lugares" }),
    mkEq("ford-explorer", "Ford Explorer", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "SUV versátil ideal para patrulhas e estradas rurais mal conservadas.", { imagemRef: "veiculos/ford-explorer.png", observacao: "Gasolina • 5–7 lugares" }),
    mkEq("jeep-grand-cherokee", "Jeep Grand Cherokee", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "SUV 4x4 potente para trilhas, lama e fuga por terrenos acidentados.", { imagemRef: "veiculos/jeep-grand-cherokee.png", observacao: "Gasolina • 4x4" }),
    mkEq("toyota-4runner", "Toyota 4Runner", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Utilitário fora de estrada famoso por sua resistência mecânica extrema.", { imagemRef: "veiculos/toyota-4runner.png", observacao: "Gasolina • 4x4" }),
    mkEq("honda-cr-v", "Honda CR-V", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "SUV compacto econômico com ótimo aproveitamento interno para mantimentos.", { imagemRef: "veiculos/honda-cr-v.png", observacao: "Gasolina • Econômico" }),
    mkEq("ford-expedition", "Ford Expedition", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "SUV grande de alta capacidade para transportar todo o esquadrão com equipamento.", { imagemRef: "veiculos/ford-expedition.png", observacao: "Gasolina • 8 lugares" }),
    mkEq("chevrolet-suburban", "Chevrolet Suburban", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Um dos maiores SUVs civis, capaz de levar até oito pessoas e muita carga.", { imagemRef: "veiculos/chevrolet-suburban.png", observacao: "Gasolina • 8 lugares" }),
    mkEq("jeep-wrangler", "Jeep Wrangler", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Veículo off-road compacto ideal para atalhos florestais onde carros comuns atolam.", { imagemRef: "veiculos/jeep-wrangler.png", observacao: "Gasolina • 4x4 leve" }),
    mkEq("ford-e-series", "Ford E-Series", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Van utilitária espaçosa ideal para saques grandes ou transporte discreto de tropas.", { imagemRef: "veiculos/ford-e-series.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("chevrolet-express", "Chevrolet Express", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Furgão comercial robusto que pode virar depósito móvel ou ambulância improvisada.", { imagemRef: "veiculos/chevrolet-express.png", observacao: "Gasolina/Diesel • Carga alta" }),
    mkEq("dodge-grand-caravan", "Dodge Grand Caravan", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Minivan familiar prática com bancos rebatíveis e excelente espaço de carga.", { imagemRef: "veiculos/dodge-grand-caravan.png", observacao: "Gasolina • 7 lugares" }),
    mkEq("honda-odyssey", "Honda Odyssey", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Minivan confortável e econômica muito boa para evacuação de famílias e crianças.", { imagemRef: "veiculos/honda-odyssey.png", observacao: "Gasolina • 7–8 lugares" }),
    mkEq("onibus-escolar", "Ônibus escolar", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Transporte coletivo blindável e pesado capaz de evacuar dezenas de sobreviventes.", { imagemRef: "veiculos/onibus-escolar.png", observacao: "Diesel • Grande porte" }),
    mkEq("ambulancia", "Ambulância", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Veículo de resgate equipado com maca, compartimentos médicos e sirene para distração.", { imagemRef: "veiculos/ambulancia.png", observacao: "Diesel/Gasolina • Clínica móvel" }),
    mkEq("harley-davidson-sportster", "Harley-Davidson Sportster", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Motocicleta custom potente e barulhenta. Rápida na estrada, pouca capacidade de carga.", { imagemRef: "veiculos/harley-davidson-sportster.png", observacao: "Gasolina • 1–2 lugares" }),
    mkEq("honda-shadow", "Honda Shadow", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Moto custom confiável e econômica com boa autonomia em viagens longas.", { imagemRef: "veiculos/honda-shadow.png", observacao: "Gasolina • 1–2 lugares" }),
    mkEq("kawasaki-klr-650", "Kawasaki KLR 650", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Moto dual-sport lendária para trilhas e asfalto destruído, muito fácil de manter.", { imagemRef: "veiculos/kawasaki-klr-650.png", observacao: "Gasolina • Off-road" }),
    mkEq("honda-xr650l", "Honda XR650L", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Motocicleta leve e ágil perfeita para batedores desviarem de engarrafamentos e hordas.", { imagemRef: "veiculos/honda-xr650l.png", observacao: "Gasolina • Off-road" }),
    mkEq("quadriciclo-atv", "Quadriciclo ATV", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Veículo leve de quatro rodas que atravessa matagais e lama onde carros não passam.", { imagemRef: "veiculos/quadriciclo-atv.png", observacao: "Gasolina • Exposto" }),
    mkEq("utv-utilitario", "UTV utilitário", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Utilitário fora de estrada com caçamba pequena e gaiola de proteção para patrulhas.", { imagemRef: "veiculos/utv-utilitario.png", observacao: "Gasolina/Diesel • Off-road" }),
    mkEq("caminhao-bau", "Caminhão-baú", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Caminhão fechado ideal para mudar todo o estoque de um refúgio em uma única viagem.", { imagemRef: "veiculos/caminhao-bau.png", observacao: "Diesel • Carga massiva" }),
    mkEq("caminhao-trator", "Caminhão-trator", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Cavalo mecânico de grande potência feito para puxar carretas pesadas ou derrubar portões.", { imagemRef: "veiculos/caminhao-trator.png", observacao: "Diesel • Rebocador" }),
    mkEq("guincho", "Guincho", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Caminhão-plataforma ou lança ideal para resgatar veículos quebrados e abrir rodovias.", { imagemRef: "veiculos/guincho.png", observacao: "Diesel • Resgate mecânico" }),
    mkEq("caminhao-de-servico", "Caminhão de serviço", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Caminhão de manutenção com armários para ferramentas, solda e peças sobressalentes.", { imagemRef: "veiculos/caminhao-de-servico.png", observacao: "Diesel • Oficina móvel" }),
    mkEq("pa-carregadeira", "Pá-carregadeira", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Máquina pesada extraordinária para remover barreiras, escombros e construir defesas.", { imagemRef: "veiculos/pa-carregadeira.png", observacao: "Diesel • Obra / Barreira" }),
    mkEq("trator-agricola", "Trator agrícola", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Lento, porém quase imparável em lama. Vital para plantações grandes na fazenda.", { imagemRef: "veiculos/trator-agricola.png", observacao: "Diesel • Agrícola" }),
    mkEq("viatura-policial", "Viatura policial", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Carro de patrulha com quebra-mato, rádio, giroflex e divisória traseira.", { imagemRef: "veiculos/viatura-policial.png", observacao: "Gasolina • Sirene / Rádio" }),
    mkEq("caminhao-de-bombeiros", "Caminhão de bombeiros", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Veículo massivo com tanque d'água, escadas longas e grande poder de aríete.", { imagemRef: "veiculos/caminhao-de-bombeiros.png", observacao: "Diesel • Tanque / Escada" }),
    mkEq("humvee-militar", "Humvee militar", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Utilitário militar blindado de tração total, feito para atravessar cenários de guerra.", { imagemRef: "veiculos/humvee-militar.png", observacao: "Diesel • Blindado leve" }),
    mkEq("caminhao-militar", "Caminhão militar", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Transporte militar pesado para tropas, armas e grandes reservas de suprimentos.", { imagemRef: "veiculos/caminhao-militar.png", observacao: "Diesel • Blindagem parcial" }),
    mkEq("barco-motorizado", "Barco motorizado", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Embarcação ideal para viagens silenciosas e seguras por rios, longe das estradas bloqueadas.", { imagemRef: "veiculos/barco-motorizado.png", observacao: "Gasolina • Aquático" }),
    mkEq("tanque-de-guerra", "Tanque de Guerra", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Blindado pesado praticamente invulnerável a errantes e armas leves. Consumo descomunal.", { imagemRef: "veiculos/tanque-de-guerra.png", observacao: "Diesel • Blindagem extrema" }),
    mkEq("helicoptero-civil", "Helicóptero Civil", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Aeronave leve de alto alcance. Exige piloto treinado, manutenção rigorosa e querosene.", { imagemRef: "veiculos/helicoptero-civil.png", observacao: "Querosene de aviação • Aéreo" }),
    mkEq("helicoptero-militar", "Helicóptero Militar", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Aeronave robusta de transporte ou suporte tático capaz de evacuar grupos inteiros.", { imagemRef: "veiculos/helicoptero-militar.png", observacao: "Querosene de aviação • Blindado" }),

    // Companheiros e veículos genéricos do Manual TWD RPG
    mkEq("cachorro", "Cachorro", "Companheiros", "+2", "combate-proximo", "Combate Próximo", 0, "Cão leal e alerta capaz de farejar ameaças, caçar e proteger seu dono em combate.", { imagemRef: "veiculos/cachorro.png", categoria: "companheiro" }),
    mkEq("cavalo", "Cavalo", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Montaria silenciosa que nunca depende de gasolina e atravessa trilhas fechadas.", { imagemRef: "veiculos/cavalo.png", observacao: "Silencioso • Requer pasto/água" }),
    mkEq("bicicleta", "Bicicleta", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Transporte leve, silencioso e sem combustível para viagens rápidas por estradas limpas.", { imagemRef: "veiculos/bicicleta.png", observacao: "Silenciosa • Sem combustível" }),
    mkEq("mobilete", "Mobilete", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Ciclomotor simples e econômico excelente para pequenos deslocamentos individuais.", { imagemRef: "veiculos/mobilete.png", observacao: "Gasolina • Econômica" }),
    mkEq("motocicleta", "Motocicleta", "Veículos", "+3", "mobilidade", "Mobilidade", 0, "Moto ágil para contornar bloqueios e fugir rapidamente de emboscadas.", { imagemRef: "veiculos/motocicleta.png", observacao: "Gasolina • Pouca carga" }),
    mkEq("carro", "Carro", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Automóvel genérico de passeio encontrado com frequência nas cidades e rodovias.", { imagemRef: "veiculos/carro.png", observacao: "Gasolina • 4–5 lugares" }),
    mkEq("carro-pizza", "Carro de entregas de pizza", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Carro pequeno econômico e chamativo com letreiro antigo no teto.", { imagemRef: "veiculos/carro-de-entregas-de-pizza.png", observacao: "Gasolina • Econômico" }),
    mkEq("jipe", "Jipe", "Veículos", "+2", "mobilidade", "Mobilidade", 0, "Utilitário 4x4 resistente preparado para trilhas, lama e terrenos irregulares.", { imagemRef: "veiculos/jipe.png", observacao: "Gasolina • 4x4" }),
    mkEq("limusine-blindada", "Limusine blindada", "Veículos", "+1", "mobilidade", "Mobilidade", 0, "Veículo longo de luxo reforçado contra disparos e impactos, porém difícil de manobrar.", { imagemRef: "veiculos/limusine-blindada.png", observacao: "Gasolina • Blindagem pesada" })
];

// =====================================
// BASE IMUTÁVEL CONGELADA + OVERLAY DINÂMICO POR CAMPANHA
// =====================================
const BASE_ARMAS = Object.freeze(window.TWD.catalogoArmas.map(it => Object.freeze({ ...it, tipo: "arma", subcategoria: "Armas" })));
const BASE_ARMADURAS = Object.freeze(window.TWD.catalogoArmaduras.map(it => Object.freeze({ ...it, tipo: "armadura", subcategoria: "Armaduras" })));
const BASE_EQUIPAMENTOS = Object.freeze(window.TWD.catalogoEquipamentos.map(it => Object.freeze({ ...it, tipo: "equipamento" })));

const _basePorId = new Map();
BASE_ARMAS.forEach(it => _basePorId.set(it.id, it));
BASE_ARMADURAS.forEach(it => _basePorId.set(it.id, it));
BASE_EQUIPAMENTOS.forEach(it => _basePorId.set(it.id, it));

// Índices rápidos O(1) reconstruídos sempre que o catálogo dinâmico é sincronizado
const _mapaArmas = new Map();
const _mapaArmaduras = new Map();
const _mapaEquipamentos = new Map();
const _idsRemovidosAtuais = new Set();

function reconstruirIndicesCatalogo() {
    _mapaArmas.clear();
    _mapaArmaduras.clear();
    _mapaEquipamentos.clear();

    window.TWD.catalogoArmas.forEach(item => {
        _mapaArmas.set(normalizarTextoItem(item.nome), item);
        _mapaArmas.set(normalizarTextoItem(item.id), item);
    });
    window.TWD.catalogoArmaduras.forEach(item => {
        _mapaArmaduras.set(normalizarTextoItem(item.nome), item);
        _mapaArmaduras.set(normalizarTextoItem(item.id), item);
    });
    window.TWD.catalogoEquipamentos.forEach(item => {
        _mapaEquipamentos.set(normalizarTextoItem(item.nome), item);
        _mapaEquipamentos.set(normalizarTextoItem(item.id), item);
    });
}

function sincronizarCatalogoDinamico(catalogoPersonalizado = null) {
    const cfg = (catalogoPersonalizado && typeof catalogoPersonalizado === "object") ? catalogoPersonalizado : {};
    const removidos = new Set(Array.isArray(cfg.itensRemovidos) ? cfg.itensRemovidos.map(String) : []);
    const alterados = (cfg.itensAlterados && typeof cfg.itensAlterados === "object" && !Array.isArray(cfg.itensAlterados))
        ? cfg.itensAlterados
        : {};
    const adicionados = Array.isArray(cfg.itensAdicionados) ? cfg.itensAdicionados : [];

    _idsRemovidosAtuais.clear();
    removidos.forEach(id => _idsRemovidosAtuais.add(id));

    const novasArmas = [];
    const novasArmaduras = [];
    const novosEquipamentos = [];

    const empurrarPorTipo = (obj) => {
        if (!obj || !obj.nome) return;
        const tipo = obj.tipo === "arma" ? "arma" : (obj.tipo === "armadura" ? "armadura" : "equipamento");
        if (tipo === "arma") novasArmas.push(obj);
        else if (tipo === "armadura") novasArmaduras.push(obj);
        else novosEquipamentos.push(obj);
    };

    const processarBase = (arrBase) => {
        arrBase.forEach(base => {
            if (removidos.has(base.id)) return;
            const patch = alterados[base.id];
            if (patch && typeof patch === "object") {
                const mesclado = {
                    ...base,
                    ...patch,
                    id: base.id,
                    _ehBase: true,
                    _foiAlterado: true,
                    _ehCustom: false
                };
                if (!mesclado.imagemRef) mesclado.imagemRef = base.imagemRef;
                empurrarPorTipo(mesclado);
            } else {
                empurrarPorTipo({
                    ...base,
                    _ehBase: true,
                    _foiAlterado: false,
                    _ehCustom: false
                });
            }
        });
    };

    processarBase(BASE_ARMAS);
    processarBase(BASE_ARMADURAS);
    processarBase(BASE_EQUIPAMENTOS);

    adicionados.forEach(raw => {
        if (!raw || typeof raw !== "object" || !String(raw.nome || "").trim()) return;
        const tipo = raw.tipo === "arma" ? "arma" : (raw.tipo === "armadura" ? "armadura" : "equipamento");
        const subcat = raw.subcategoria || (tipo === "arma" ? "Armas" : (tipo === "armadura" ? "Armaduras" : "Equipamentos"));
        const slug = gerarSlugImagemItem(raw.nome) || "item-custom";
        const imagemRef = raw.imagemRef || `${pastaDaSubcategoria(subcat, tipo)}/${slug}.png`;
        empurrarPorTipo({
            ...raw,
            id: String(raw.id || `custom-${slug}`),
            tipo,
            subcategoria: subcat,
            imagemRef,
            imagemInstalada: false,
            _ehBase: false,
            _foiAlterado: false,
            _ehCustom: true
        });
    });

    // Atualiza in-place para preservar referências já guardadas em outros módulos
    window.TWD.catalogoArmas.splice(0, window.TWD.catalogoArmas.length, ...novasArmas);
    window.TWD.catalogoArmaduras.splice(0, window.TWD.catalogoArmaduras.length, ...novasArmaduras);
    window.TWD.catalogoEquipamentos.splice(0, window.TWD.catalogoEquipamentos.length, ...novosEquipamentos);

    reconstruirIndicesCatalogo();
}

function obterItensBaseRemovidos(catalogoPersonalizado = null) {
    const removidos = Array.isArray(catalogoPersonalizado?.itensRemovidos)
        ? catalogoPersonalizado.itensRemovidos
        : [];
    const lista = [];
    removidos.forEach(id => {
        const base = _basePorId.get(String(id));
        if (base) {
            lista.push({
                ...base,
                caminhoImagemPadrao: `assets/imagens/itens/${base.imagemRef}`,
                _ehBase: true,
                _removido: true
            });
        }
    });
    return lista;
}

// Aliases explícitos para compatibilidade total com fichas antigas, arquétipos e variações de grafia
const _aliases = {
    "pe de cabra": { destino: "equipamento", id: "pe-de-cabra-equip" },
    "gazua": { destino: "equipamento", id: "gazua" },
    "lanca de bisturi": { destino: "arma", id: "lanca-bisturi" },
    "equipamento de futebol americano (valor de armadura 4)": { destino: "armadura", id: "futebol-americano" },
    "equipamento de futebol americano": { destino: "armadura", id: "futebol-americano" },
    "armadura de tecido e jornais velhos": { destino: "armadura", id: "tecido-jornais" },
    "armadura com placas de metal": { destino: "armadura", id: "placas-metal" },
    "equipamento antimotim": { destino: "armadura", id: "equipamento-antimotim" },
    "escudo antimotim": { destino: "armadura", id: "escudo-antimotim" },
    "molotov": { destino: "arma", id: "coqueteis-molotov" },
    "coqueteis molotov": { destino: "arma", id: "coqueteis-molotov" },
    "granada": { destino: "arma", id: "granadas-mao" },
    "granada de mao": { destino: "arma", id: "granadas-mao" },
    "lanca-granadas": { destino: "arma", id: "lanca-granadas" },
    "lanca-chamas": { destino: "arma", id: "lanca-chamas" },
    "lanca-foguetes": { destino: "arma", id: "lanca-foguetes" },
    "rifle": { destino: "arma", id: "rifle-caca" },
    "sniper": { destino: "arma", id: "rifle-precisao" },
    "espada / machete": { destino: "arma", id: "espada-machete" },
    "espada": { destino: "arma", id: "espada-machete" },
    "machete": { destino: "arma", id: "espada-machete" },
    "taco de beisebol": { destino: "arma", id: "taco-beisebol" },
    "bastao / cassetete": { destino: "arma", id: "bastao-cassetete" },
    "bastao": { destino: "arma", id: "bastao-cassetete" },
    "cassetete": { destino: "arma", id: "bastao-cassetete" },
    "desarmado": { destino: "arma", id: "desarmado" },
    "punho": { destino: "arma", id: "desarmado" },
    "guitarra": { destino: "equipamento", id: "violao-guitarra" },
    "violao": { destino: "equipamento", id: "violao-guitarra" },
    "licor": { destino: "equipamento", id: "garrafa-bebida" },
    "garrafa de licor": { destino: "equipamento", id: "garrafa-bebida" },
    "racao": { destino: "equipamento", id: "racao" },
    "cigarros": { destino: "equipamento", id: "cigarros-chicletes" },
    "chicletes": { destino: "equipamento", id: "cigarros-chicletes" },
    "corda": { destino: "equipamento", id: "corda-10m" },
    "corda (10 metros)": { destino: "equipamento", id: "corda-10m" },
    "barraca": { destino: "equipamento", id: "barraca" },
    "fogareiro portatil com gas e isqueiro": { destino: "equipamento", id: "fogareiro-portatil" },
    "mascara de gas e granadas de gas": { destino: "equipamento", id: "mascara-gas" },
    "analgesicos": { destino: "equipamento", id: "analgesico" },
    "pomada antibiorica": { destino: "equipamento", id: "pomada-antibiotica" },
    "antidiarreco": { destino: "equipamento", id: "antidiarreico" },
    "helicoptero militar": { destino: "equipamento", id: "helicoptero-militar" },
    "oleo de cozinha": { destino: "equipamento", id: "oleo-de-cozinha" }
};

function pastaDaSubcategoria(subcat, tipo) {
    const mapa = {
        "Armas": "armas",
        "Armaduras": "armaduras",
        "Munições": "municoes",
        "Remédios": "remedios",
        "Alimentos": "alimentos",
        "Equipamentos": "equipamentos",
        "Ferramentas": "ferramentas",
        "Combustíveis": "combustiveis",
        "Peças de Veículos": "pecas-veiculos",
        "Veículos": "veiculos",
        "Companheiros": "veiculos"
    };
    if (mapa[subcat]) return mapa[subcat];
    if (tipo === "arma") return "armas";
    if (tipo === "armadura") return "armaduras";
    return "equipamentos";
}

function resolverPorPreferencia(nomeBruto, tipoPreferido = "") {
    const chave = normalizarTextoItem(nomeBruto);
    if (!chave) return null;

    if (tipoPreferido === "arma" && _mapaArmas.has(chave)) {
        return { destino: "arma", dados: { ..._mapaArmas.get(chave) } };
    }
    if (tipoPreferido === "armadura" && _mapaArmaduras.has(chave)) {
        return { destino: "armadura", dados: { ..._mapaArmaduras.get(chave) } };
    }
    if (tipoPreferido === "equipamento" && _mapaEquipamentos.has(chave)) {
        return { destino: "equipamento", dados: { ..._mapaEquipamentos.get(chave) } };
    }

    if (_aliases[chave]) {
        const ref = _aliases[chave];
        if (_idsRemovidosAtuais.has(ref.id)) {
            // Item base foi removido pelo Mestre; não ressuscitar via alias
        } else if (ref.destino === "arma") {
            const found = window.TWD.catalogoArmas.find(i => i.id === ref.id);
            if (found) return { destino: "arma", dados: { ...found } };
        } else if (ref.destino === "armadura") {
            const found = window.TWD.catalogoArmaduras.find(i => i.id === ref.id);
            if (found) return { destino: "armadura", dados: { ...found } };
        } else if (ref.destino === "equipamento") {
            const found = window.TWD.catalogoEquipamentos.find(i => i.id === ref.id);
            if (found) return { destino: "equipamento", dados: { ...found } };
        }
    }

    if (_mapaEquipamentos.has(chave)) {
        return { destino: "equipamento", dados: { ..._mapaEquipamentos.get(chave) } };
    }
    if (_mapaArmaduras.has(chave)) {
        return { destino: "armadura", dados: { ..._mapaArmaduras.get(chave) } };
    }
    if (_mapaArmas.has(chave)) {
        return { destino: "arma", dados: { ..._mapaArmas.get(chave) } };
    }
    return null;
}

function montarListaAtributos(tipo, item, cat) {
    const attrs = [];
    const src = item || {};
    const ref = cat || {};
    const subcat = ref.subcategoria || (tipo === "arma" ? "Armas" : (tipo === "armadura" ? "Armaduras" : "Equipamentos"));
    attrs.push({ rotulo: "Categoria", valor: subcat });
    if (tipo === "arma" && ref.subtipo) {
        attrs.push({ rotulo: "Tipo de Arma", valor: ref.subtipo });
    }
    const dano = src.dano || ref.dano;
    if (dano) attrs.push({ rotulo: "Dano", valor: String(dano) });
    const prot = src.protecao || ref.protecao;
    if (prot) attrs.push({ rotulo: "Proteção", valor: String(prot) });
    const pen = (src.penalidade !== undefined && src.penalidade !== "") ? src.penalidade : ref.penalidade;
    if (pen !== undefined && pen !== "" && String(pen) !== "0" && tipo === "armadura") {
        attrs.push({ rotulo: "Penalidade", valor: String(pen) });
    } else if (tipo === "armadura") {
        attrs.push({ rotulo: "Penalidade", valor: "0" });
    }
    const bonus = (src.bonus !== undefined && src.bonus !== "") ? src.bonus : ref.bonus;
    if (bonus !== undefined && bonus !== "" && String(bonus) !== "0") {
        const bTxt = (ref.periciaNome && !String(bonus).includes("("))
            ? `${bonus} (${ref.periciaNome})`
            : String(bonus);
        attrs.push({ rotulo: "Bônus", valor: bTxt });
    }
    const alc = src.alcance || ref.alcance;
    if (alc) attrs.push({ rotulo: "Alcance", valor: String(alc) });
    if (ref.calibre) attrs.push({ rotulo: "Calibre / Munição", valor: String(ref.calibre) });
    if (src.municao !== undefined && tipo === "arma" && (ref.subtipo === "Distância" || Number(src.municao) > 0)) {
        attrs.push({ rotulo: "Munição Atual", valor: String(Math.max(0, parseInt(src.municao, 10) || 0)) });
    }
    const esp = (src.espacos !== undefined && src.espacos !== "") ? src.espacos : ref.espacos;
    if (esp !== undefined && esp !== "") attrs.push({ rotulo: "Espaços", valor: `${esp} esp.` });
    if (src.quantidade !== undefined) attrs.push({ rotulo: "Quantidade", valor: String(src.quantidade) });
    if (src.local) attrs.push({ rotulo: "Local", valor: String(src.local) });
    if (ref.revelaMapa) {
        attrs.push({
            rotulo: "Efeito no Mapa",
            valor: ref.revelaMapa === "todos" ? "Revela todos os mapas" : `Revela mapa: ${ref.revelaMapa}`
        });
    }
    const obs = src.observacoes || ref.observacao;
    if (obs) attrs.push({ rotulo: "Observação", valor: String(obs) });
    return attrs;
}

window.TWD.normalizarTextoItem = normalizarTextoItem;
window.TWD.gerarSlugImagemItem = gerarSlugImagemItem;

window.TWD.SUBCATEGORIAS_CATALOGO = [
    "Armas",
    "Armaduras",
    "Munições",
    "Remédios",
    "Alimentos",
    "Equipamentos",
    "Ferramentas",
    "Combustíveis",
    "Peças de Veículos",
    "Veículos",
    "Companheiros"
];

window.TWD.catalogoBase = Object.freeze({
    armas: BASE_ARMAS,
    armaduras: BASE_ARMADURAS,
    equipamentos: BASE_EQUIPAMENTOS
});

window.TWD.obterItemBasePorId = (id) => {
    const it = _basePorId.get(String(id || ""));
    return it ? { ...it } : null;
};

window.TWD.obterItensBaseRemovidos = obterItensBaseRemovidos;
window.TWD.sincronizarCatalogoDinamico = sincronizarCatalogoDinamico;
window.TWD.pastaDaSubcategoria = pastaDaSubcategoria;

window.TWD.resolverItemCatalogo = function resolverItemCatalogo(nomeBruto, tipoPreferido = "") {
    return resolverPorPreferencia(nomeBruto, tipoPreferido);
};

window.TWD.obterTodosItensCatalogo = function obterTodosItensCatalogo() {
    const lista = [];
    window.TWD.catalogoArmas.forEach(a => {
        lista.push({
            ...a,
            tipo: "arma",
            subcategoria: a.subcategoria || "Armas",
            caminhoImagemPadrao: `assets/imagens/itens/${a.imagemRef}`
        });
    });
    window.TWD.catalogoArmaduras.forEach(a => {
        lista.push({
            ...a,
            tipo: "armadura",
            subcategoria: a.subcategoria || "Armaduras",
            caminhoImagemPadrao: `assets/imagens/itens/${a.imagemRef}`
        });
    });
    window.TWD.catalogoEquipamentos.forEach(e => {
        lista.push({
            ...e,
            tipo: "equipamento",
            caminhoImagemPadrao: `assets/imagens/itens/${e.imagemRef}`
        });
    });
    return lista;
};

window.TWD.obterDetalhesItem = function obterDetalhesItem(itemOuNome, tipoPreferido = "") {
    const ehObj = itemOuNome && typeof itemOuNome === "object";
    const src = ehObj ? itemOuNome : { nome: String(itemOuNome || "") };
    const nome = String(src.nome || src.dadosOrigem?.nome || "").trim();
    const tipoHint = tipoPreferido || src.tipo || src.dadosOrigem?.tipo || "";
    const res = resolverPorPreferencia(nome, tipoHint);
    const cat = res ? res.dados : null;
    const tipo = res ? res.destino : (tipoHint || "equipamento");
    const subcategoria = cat?.subcategoria || (tipo === "arma" ? "Armas" : (tipo === "armadura" ? "Armaduras" : (src.categoria || "Equipamentos")));
    const pasta = pastaDaSubcategoria(subcategoria, tipo);
    const slug = gerarSlugImagemItem(nome || "item-sem-nome") || "item-sem-nome";
    const imagemRef = cat?.imagemRef || `${pasta}/${slug}.png`;
    const imagemCustomUrl = String(cat?.imagemCustomUrl || src.imagemCustomUrl || "");
    const descricao = cat?.descricao || src.observacoes || "Item personalizado cadastrado manualmente na campanha.";

    return {
        id: cat?.id || slug,
        nome: nome || cat?.nome || "Item sem nome",
        tipo,
        subcategoria,
        subtipo: cat?.subtipo || "",
        descricao,
        imagemRef,
        imagemCustomUrl,
        caminhoImagemPadrao: `assets/imagens/itens/${imagemRef}`,
        imagemInstalada: Boolean(cat?.imagemInstalada),
        _ehBase: Boolean(cat?._ehBase),
        _foiAlterado: Boolean(cat?._foiAlterado),
        _ehCustom: Boolean(cat?._ehCustom),
        slug,
        atributosLista: montarListaAtributos(tipo, src.dadosOrigem ? { ...src.dadosOrigem, ...src } : src, cat),
        dadosCatalogo: cat
    };
};

// Inicializa estado padrão (base completa, sem overlay) na carga do script
sincronizarCatalogoDinamico(null);
