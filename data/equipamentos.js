/* =====================================
   BANCO DE EQUIPAMENTOS, ARMAS E ARMADURAS
   Valores baseados no Manual RPG The Walking Dead
===================================== */

window.TWD = window.TWD || {};

window.TWD.catalogoArmas = [
    // Corpo a Corpo
    { id: "desarmado", nome: "Desarmado (pé ou punho)", subtipo: "Corpo a Corpo", dano: "1", bonus: "+0", alcance: "Curto", espacos: 0, periciaId: "combate-proximo", observacao: "" },
    { id: "arma-improvisada", nome: "Arma improvisada", subtipo: "Corpo a Corpo", dano: "1", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "frigideira", nome: "Frigideira", subtipo: "Corpo a Corpo", dano: "1", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "cruz-de-ferro", nome: "Cruz de ferro", subtipo: "Corpo a Corpo", dano: "1", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "soco-ingles", nome: "Soco inglês", subtipo: "Corpo a Corpo", dano: "1", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "coronhada-rifle", nome: "Coronhada de rifle", subtipo: "Corpo a Corpo", dano: "1", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "faca", nome: "Faca", subtipo: "Corpo a Corpo", dano: "1", bonus: "+2", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "baioneta", nome: "Baioneta", subtipo: "Corpo a Corpo", dano: "1", bonus: "+2", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "machadinha", nome: "Machadinha", subtipo: "Corpo a Corpo", dano: "1", bonus: "+2", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "" },
    { id: "arma-de-choque", nome: "Arma de choque", subtipo: "Corpo a Corpo", dano: "1 (Atordoa)", bonus: "+2", alcance: "Curto", espacos: 0.5, periciaId: "combate-proximo", observacao: "Atordoa" },
    { id: "bastao-cassetete", nome: "Bastão / Cassetete", subtipo: "Corpo a Corpo", dano: "1", bonus: "+3", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "pe-de-cabra", nome: "Pé de cabra", subtipo: "Corpo a Corpo", dano: "2", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "Também concede +2 em Força" },
    { id: "taco-beisebol", nome: "Taco de beisebol", subtipo: "Corpo a Corpo", dano: "2", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "pa", nome: "Pá", subtipo: "Corpo a Corpo", dano: "2", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "picareta", nome: "Picareta", subtipo: "Corpo a Corpo", dano: "2", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "lanca", nome: "Lança", subtipo: "Corpo a Corpo", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "lanca-bisturi", nome: "Lança (bisturi preso com fita a um cabo)", subtipo: "Corpo a Corpo", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "espada-machete", nome: "Espada / Machete", subtipo: "Corpo a Corpo", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "maca-medieval", nome: "Maça medieval", subtipo: "Corpo a Corpo", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "machado", nome: "Machado", subtipo: "Corpo a Corpo", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-proximo", observacao: "" },
    { id: "marreta", nome: "Marreta", subtipo: "Corpo a Corpo", dano: "3", bonus: "+0", alcance: "Curto", espacos: 2, periciaId: "combate-proximo", observacao: "" },

    // Distância e Explosivos
    { id: "faca-arremesso", nome: "Faca de arremesso", subtipo: "Distância", dano: "1", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-distancia", observacao: "" },
    { id: "arco", nome: "Arco", subtipo: "Distância", dano: "1", bonus: "+2", alcance: "Longo", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "besta", nome: "Besta", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "revolver-pequeno", nome: "Revólver pequeno", subtipo: "Distância", dano: "2", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-distancia", observacao: "" },
    { id: "pistola", nome: "Pistola", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "pistola-silenciador", nome: "Pistola com silenciador improvisado", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "Silenciada" },
    { id: "revolver", nome: "Revólver", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "revolver-grande", nome: "Revólver grande", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "arma-artesanal-cano", nome: "Arma artesanal (cano)", subtipo: "Distância", dano: "2", bonus: "+1", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "espingarda", nome: "Espingarda", subtipo: "Distância", dano: "2", bonus: "+3", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "submetralhadora", nome: "Submetralhadora", subtipo: "Distância", dano: "2", bonus: "+3", alcance: "Curto", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "rifle-caca", nome: "Rifle de caça", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Longo", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "rifle-assalto", nome: "Rifle de assalto", subtipo: "Distância", dano: "2", bonus: "+3", alcance: "Longo", espacos: 1, periciaId: "combate-distancia", observacao: "" },
    { id: "rifle-precisao", nome: "Rifle de precisão (Sniper)", subtipo: "Distância", dano: "2", bonus: "+2", alcance: "Extremo", espacos: 2, periciaId: "combate-distancia", observacao: "" },
    { id: "metralhadora-pesada", nome: "Metralhadora pesada", subtipo: "Distância", dano: "3", bonus: "+3", alcance: "Extremo", espacos: 3, periciaId: "combate-distancia", observacao: "" },
    { id: "coqueteis-molotov", nome: "Coquetéis molotov", subtipo: "Explosivo", dano: "PE 6", bonus: "+0", alcance: "Curto", espacos: 0.5, periciaId: "combate-distancia", observacao: "Poder de Explosão 6" },
    { id: "granadas-mao", nome: "Granadas de mão", subtipo: "Explosivo", dano: "PE 8", bonus: "+1", alcance: "Curto", espacos: 0.5, periciaId: "combate-distancia", observacao: "Poder de Explosão 8" },
    { id: "lanca-granadas", nome: "Lança-granadas", subtipo: "Explosivo", dano: "PE 10", bonus: "+2", alcance: "Longo", espacos: 2, periciaId: "combate-distancia", observacao: "Poder de Explosão 10" }
];

window.TWD.catalogoArmaduras = [
    { id: "tecido-jornais", nome: "Armadura feita de tecido e jornais velhos", protecao: "2", penalidade: "0", espacos: 1 },
    { id: "colete-leve", nome: "Colete leve", protecao: "4", penalidade: "-1", espacos: 1 },
    { id: "escudo-antimotim", nome: "Escudo antimotim", protecao: "4", penalidade: "-1", espacos: 1 },
    { id: "futebol-americano", nome: "Equipamento de futebol americano (Valor de Armadura 4)", protecao: "4", penalidade: "-1", espacos: 1 },
    { id: "armadura-corporal", nome: "Armadura corporal", protecao: "6", penalidade: "-2", espacos: 2 },
    { id: "equipamento-antimotim", nome: "Equipamento antimotim", protecao: "6", penalidade: "-2", espacos: 2 },
    { id: "placas-metal", nome: "Armadura com placas de metal", protecao: "8", penalidade: "-3", espacos: 3 }
];

window.TWD.catalogoEquipamentos = [
    // Médicos
    { id: "equip-medico-basico", nome: "Equipamento médico básico", bonus: "+1", periciaId: "medicina", periciaNome: "Medicina", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "equip-medico-avancado", nome: "Equipamento médico avançado", bonus: "+2", periciaId: "medicina", periciaNome: "Medicina", espacos: 2, categoria: "geral", armaVinculada: null },
    { id: "bolsa-ervas", nome: "Bolsa com ervas medicinais", bonus: "+1", periciaId: "medicina", periciaNome: "Medicina", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "analgesicos", nome: "Analgésicos", bonus: "+1", periciaId: "medicina", periciaNome: "Medicina", espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "medicamentos-drogas", nome: "Medicamentos e drogas", bonus: "+1", periciaId: "medicina", periciaNome: "Medicina", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "estoque-drogas-med", nome: "Estoque de drogas e medicamentos", bonus: "+1", periciaId: "medicina", periciaNome: "Medicina", espacos: 0.5, categoria: "geral", armaVinculada: null },

    // Exploração e Sobrevivência
    { id: "binoculos", nome: "Binóculos", bonus: "+2", periciaId: "reconhecimento", periciaNome: "Reconhecimento", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "livro-mapas", nome: "Livro de mapas", bonus: "+1", periciaId: "reconhecimento", periciaNome: "Reconhecimento", espacos: 0.5, categoria: "geral", revelaMapa: "todos", armaVinculada: null },
    { id: "mapa-virginia", nome: "Mapa Rodoviário (Virgínia)", bonus: "+1", periciaId: "reconhecimento", periciaNome: "Reconhecimento", espacos: 0, categoria: "geral", revelaMapa: "virginia", armaVinculada: null },
    { id: "mapa-georgia", nome: "Mapa Rodoviário (Geórgia)", bonus: "+1", periciaId: "reconhecimento", periciaNome: "Reconhecimento", espacos: 0, categoria: "geral", revelaMapa: "georgia", armaVinculada: null },
    { id: "lanterna", nome: "Lanterna", bonus: "+1", periciaId: "reconhecimento", periciaNome: "Reconhecimento", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "bussola", nome: "Bússola", bonus: "+2", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "barraca", nome: "Barraca", bonus: "+2", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 2, categoria: "geral", armaVinculada: null },
    { id: "saco-dormir", nome: "Saco de dormir", bonus: "+1", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "equip-sobrevivencia", nome: "Equipamento de sobrevivência", bonus: "+1", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "mochila-sobrevivencia", nome: "Mochila com equipamento de sobrevivência", bonus: "+1", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "fogareiro-portatil", nome: "Fogareiro portátil com gás e isqueiro", bonus: "+1", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "cozinha-campanha", nome: "Cozinha de campanha", bonus: "0", periciaId: null, periciaNome: null, espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "vara-pesca", nome: "Vara de pesca", bonus: "+1", periciaId: "sobrevivencia", periciaNome: "Sobrevivência", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "racao", nome: "Ração de comida e água", bonus: "0", periciaId: null, periciaNome: null, espacos: 0.5, categoria: "geral", armaVinculada: null },

    // Ferramentas e Utilidades
    { id: "caixa-ferramentas", nome: "Caixa de ferramentas", bonus: "+2", periciaId: "tecnologia", periciaNome: "Tecnologia", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "gazua", nome: "Gazua (ferramenta para arrombar fechaduras)", bonus: "+2", periciaId: "tecnologia", periciaNome: "Tecnologia", espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "pe-de-cabra-equip", nome: "Pé de cabra", bonus: "+2", periciaId: "forca", periciaNome: "Força", espacos: 1, categoria: "geral", armaVinculada: "Pé de cabra" },
    { id: "corda-10m", nome: "Corda (10 metros)", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "mascara-gas", nome: "Máscara de gás e granadas de gás", bonus: "+2", periciaId: "tolerancia", periciaNome: "Tolerância", espacos: 1, categoria: "geral", armaVinculada: null },

    // Sociais e Liderança
    { id: "garrafa-bebida", nome: "Garrafa de bebida / licor", bonus: "+2", periciaId: "manipulacao", periciaNome: "Manipulação", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "garrafa-champanhe", nome: "Garrafa de champanhe", bonus: "+2", periciaId: "manipulacao", periciaNome: "Manipulação", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "garrafas-artesanal", nome: "Garrafas de bebida artesanal", bonus: "+2", periciaId: "manipulacao", periciaNome: "Manipulação", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "cigarros-chicletes", nome: "Maço de cigarros / chicletes", bonus: "+1", periciaId: "manipulacao", periciaNome: "Manipulação", espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "distintivo-oficial", nome: "Distintivo oficial", bonus: "+1", periciaId: "manipulacao", periciaNome: "Manipulação", espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "violao-guitarra", nome: "Violão / Guitarra", bonus: "+1", periciaId: "lideranca", periciaNome: "Liderança", espacos: 1, categoria: "geral", armaVinculada: null },
    { id: "walkie-talkies", nome: "Walkie-talkies", bonus: "+1", periciaId: "lideranca", periciaNome: "Liderança", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "radio-manivela", nome: "Rádio de manivela", bonus: "+1", periciaId: "lideranca", periciaNome: "Liderança", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "biblia", nome: "Bíblia", bonus: "+1", periciaId: "lideranca", periciaNome: "Liderança", espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "vinho-pao-altar", nome: "Vinho e pão de altar", bonus: "+1", periciaId: "lideranca", periciaNome: "Liderança", espacos: 0.5, categoria: "geral", armaVinculada: null },

    // Diversos
    { id: "algemas", nome: "Algemas", bonus: "0", periciaId: null, periciaNome: null, espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "camera", nome: "Câmera", bonus: "0", periciaId: null, periciaNome: null, espacos: 0.5, categoria: "geral", armaVinculada: null },
    { id: "diario", nome: "Diário", bonus: "0", periciaId: null, periciaNome: null, espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "chapeu", nome: "Chapéu", bonus: "0", periciaId: null, periciaNome: null, espacos: 0, categoria: "geral", armaVinculada: null },
    { id: "anotacoes-livro", nome: "Anotações para um livro sobre esta nova era", bonus: "0", periciaId: null, periciaNome: null, espacos: 0, categoria: "geral", armaVinculada: null },

    // Companheiros e Veículos (0 espaços pessoais)
    { id: "cachorro", nome: "Cachorro", bonus: "+2", periciaId: "combate-proximo", periciaNome: "Combate Próximo", espacos: 0, categoria: "companheiro", armaVinculada: null },
    { id: "cavalo", nome: "Cavalo", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "bicicleta", nome: "Bicicleta", bonus: "+3", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "mobilete", nome: "Mobilete", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "motocicleta", nome: "Motocicleta", bonus: "+3", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "carro", nome: "Carro", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "carro-pizza", nome: "Carro de entregas de pizza", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "jipe", nome: "Jipe", bonus: "+2", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null },
    { id: "limusine-blindada", nome: "Limusine blindada", bonus: "+1", periciaId: "mobilidade", periciaNome: "Mobilidade", espacos: 0, categoria: "veiculo", armaVinculada: null }
];

function normalizarTextoItem(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

// Índice construído para busca rápida O(1)
const _mapaArmas = new Map();
const _mapaArmaduras = new Map();
const _mapaEquipamentos = new Map();

window.TWD.catalogoArmas.forEach(item => {
    _mapaArmas.set(normalizarTextoItem(item.nome), item);
});
window.TWD.catalogoArmaduras.forEach(item => {
    _mapaArmaduras.set(normalizarTextoItem(item.nome), item);
});
window.TWD.catalogoEquipamentos.forEach(item => {
    _mapaEquipamentos.set(normalizarTextoItem(item.nome), item);
});

// Aliases explícitos para garantir 100% de resolução de nomes alternativos
const _aliases = {
    "pe de cabra": { destino: "equipamento", id: "pe-de-cabra-equip" },
    "gazua": { destino: "equipamento", id: "gazua" },
    "lanca de bisturi": { destino: "arma", id: "lanca-bisturi" },
    "equipamento de futebol americano": { destino: "armadura", id: "futebol-americano" },
    "armadura de tecido e jornais velhos": { destino: "armadura", id: "tecido-jornais" },
    "molotov": { destino: "arma", id: "coqueteis-molotov" },
    "coquetel molotov": { destino: "arma", id: "coqueteis-molotov" },
    "granada": { destino: "arma", id: "granadas-mao" },
    "granada de mao": { destino: "arma", id: "granadas-mao" },
    "rifle": { destino: "arma", id: "rifle-caca" },
    "sniper": { destino: "arma", id: "rifle-precisao" },
    "espada": { destino: "arma", id: "espada-machete" },
    "machete": { destino: "arma", id: "espada-machete" },
    "guitarra": { destino: "equipamento", id: "violao-guitarra" },
    "violao": { destino: "equipamento", id: "violao-guitarra" },
    "licor": { destino: "equipamento", id: "garrafa-bebida" },
    "garrafa de licor": { destino: "equipamento", id: "garrafa-bebida" },
    "racao": { destino: "equipamento", id: "racao" },
    "cigarros": { destino: "equipamento", id: "cigarros-chicletes" },
    "chicletes": { destino: "equipamento", id: "cigarros-chicletes" },
    "corda": { destino: "equipamento", id: "corda-10m" },
    "bastao": { destino: "arma", id: "bastao-cassetete" },
    "cassetete": { destino: "arma", id: "bastao-cassetete" },
    "desarmado": { destino: "arma", id: "desarmado" },
    "punho": { destino: "arma", id: "desarmado" }
};

window.TWD.normalizarTextoItem = normalizarTextoItem;

window.TWD.resolverItemCatalogo = function resolverItemCatalogo(nomeBruto) {
    const chave = normalizarTextoItem(nomeBruto);
    if (!chave) return null;

    // 1. Alias explícito (ex: "Pé de cabra" prioriza equipamento com armaVinculada)
    if (_aliases[chave]) {
        const ref = _aliases[chave];
        if (ref.destino === "arma") {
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

    // 2. Equipamentos (verifica antes de armas para casos como Pé de cabra)
    if (_mapaEquipamentos.has(chave)) {
        return { destino: "equipamento", dados: { ..._mapaEquipamentos.get(chave) } };
    }

    // 3. Armaduras
    if (_mapaArmaduras.has(chave)) {
        return { destino: "armadura", dados: { ..._mapaArmaduras.get(chave) } };
    }

    // 4. Armas
    if (_mapaArmas.has(chave)) {
        return { destino: "arma", dados: { ..._mapaArmas.get(chave) } };
    }

    return null;
};
