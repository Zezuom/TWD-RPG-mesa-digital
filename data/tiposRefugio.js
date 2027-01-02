/* =====================================
   TIPOS DE REFÚGIO, ARQUÉTIPOS E ESTADOS
   TWD Universe RPG
===================================== */

window.TWDRefugio = window.TWDRefugio || {};

window.TWDRefugio.tiposRefugio = [
    {
        id: "personalizado",
        nome: "Personalizado (definir manualmente)",
        limiteProjetos: null,
        capacidadeSugerida: null,
        nivelCapacidade: null,
        nivelDefesa: null,
        descricao: "Configure livremente o limite de projetos, capacidade e níveis do refúgio."
    },
    {
        id: "onibus-colina",
        nome: "Ônibus na Colina",
        limiteProjetos: 2,
        capacidadeSugerida: 8,
        nivelCapacidade: 2,
        nivelDefesa: 1,
        descricao: "Acampamento improvisado ao redor de um ônibus quebrado em terreno elevado. Fácil de vigiar, mas pouca proteção real."
    },
    {
        id: "vila-casa",
        nome: "Casa / Vila Residencial",
        limiteProjetos: 3,
        capacidadeSugerida: 10,
        nivelCapacidade: 2,
        nivelDefesa: 1,
        descricao: "Residência ampla de vários andares com porão para mantimentos e cercas improvisadas. Atrai saqueadores."
    },
    {
        id: "delegacia",
        nome: "Delegacia de Polícia",
        limiteProjetos: 3,
        capacidadeSugerida: 12,
        nivelCapacidade: 1,
        nivelDefesa: 3,
        descricao: "Estrutura sólida com portas reforçadas e celas seguras, porém com pouco espaço para plantio ou expansão."
    },
    {
        id: "fazenda",
        nome: "Fazenda",
        limiteProjetos: 5,
        capacidadeSugerida: 15,
        nivelCapacidade: 3,
        nivelDefesa: 1,
        descricao: "Terreno fértil com celeiro e poço d'água. Ótimo potencial de autossustentação, mas perímetro difícil de cercar."
    },
    {
        id: "fabrica",
        nome: "Fábrica Abandonada",
        limiteProjetos: 5,
        capacidadeSugerida: 20,
        nivelCapacidade: 1,
        nivelDefesa: 2,
        descricao: "Galpões grandes com portões metálicos e passarelas elevadas. Depende de buscas constantes por comida."
    },
    {
        id: "escola",
        nome: "Escola",
        limiteProjetos: 6,
        capacidadeSugerida: 25,
        nivelCapacidade: 2,
        nivelDefesa: 2,
        descricao: "Várias salas adaptáveis para alojamento, enfermaria e oficina, além de quadra e pátio cercado."
    },
    {
        id: "hospital",
        nome: "Hospital / Clínica",
        limiteProjetos: 6,
        capacidadeSugerida: 20,
        nivelCapacidade: 2,
        nivelDefesa: 2,
        descricao: "Excelente estrutura médica e geradores antigos, mas muitas entradas e alto risco de contaminação."
    },
    {
        id: "prisao",
        nome: "Prisão",
        limiteProjetos: 8,
        capacidadeSugerida: 40,
        nivelCapacidade: 3,
        nivelDefesa: 4,
        descricao: "Complexo murado com torres de vigia, celas seguras, pátio amplo para hortas e grande capacidade estrutural."
    },
    {
        id: "comunidade",
        nome: "Condomínio / Comunidade Murada",
        limiteProjetos: 10,
        capacidadeSugerida: 60,
        nivelCapacidade: 4,
        nivelDefesa: 3,
        descricao: "Múltiplas casas protegidas por muros altos, permitindo criar um verdadeiro assentamento autossustentável."
    }
];

window.TWDRefugio.NOMES_ARQUETIPOS = {
    "criminoso": "O Criminoso",
    "medico": "O Médico",
    "fazendeiro": "O Fazendeiro",
    "dona-casa": "A Dona de Casa",
    "soldado": "O Soldado",
    "agente-da-lei": "O Agente da Lei",
    "cientista": "O Cientista",
    "pregador": "O Pregador",
    "politico": "O Político",
    "excluido": "O Excluído",
    "ze-ninguem": "O Zé-Ninguém",
    "crianca": "A Criança"
};

window.TWDRefugio.ESTADOS_VIDA = {
    3: "Ileso",
    2: "Machucado",
    1: "Surrado",
    0: "Incapacitado"
};

window.TWDRefugio.CATEGORIAS_ITENS = [
    "Arma",
    "Armadura",
    "Munição",
    "Médico",
    "Alimento",
    "Equipamento",
    "Ferramenta",
    "Combustível",
    "Peça de Veículo",
    "Veículo",
    "Geral"
];
