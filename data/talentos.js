/* =====================================
   BANCO DE TALENTOS — TWD UNIVERSE RPG
===================================== */

window.TWD = window.TWD || {};

window.TWD.catalogoTalentos = {

    // O CRIMINOSO
    "Postura Ameaçadora": {
        nome: "Postura Ameaçadora",
        categoria: "criminoso",
        descricao: "Você pode usar Força em vez de Manipulação ao ameaçar alguém.\n\nDescrição: Você arruinou a vida de alguém.",
        efeitos: { pericia: "forca", condicao: "Substitui Manipulação ao ameaçar" }
    },
    "Contatos": {
        nome: "Contatos",
        categoria: "criminoso",
        descricao: "Você recebe +2 em Manipulação ao negociar um acordo.\n\nDescrição: Você conseguiu uma grande vantagem em uma negociação.",
        efeitos: { pericia: "manipulacao", bonusSituacional: 2, condicao: "ao negociar um acordo" }
    },
    "Luta Suja": {
        nome: "Luta Suja",
        categoria: "criminoso",
        descricao: "Quando luta desarmado, você causa +1 de dano.\n\nDescrição: Você matou alguém com as próprias mãos.",
        efeitos: { pericia: "combate-proximo", bonusDano: 1, condicao: "ao lutar desarmado" }
    },

    // O MÉDICO
    "Medicina de Emergência": {
        nome: "Medicina de Emergência",
        categoria: "medico",
        descricao: "Receba +2 em Medicina ao estabilizar uma Lesão Crítica que exija equipamento médico básico.\n\nDescrição: Você costumava trabalhar em um pronto-socorro.",
        efeitos: { pericia: "medicina", bonusSituacional: 2, condicao: "ao estabilizar Lesão Crítica (básico)" }
    },
    "Hierarquia Médico-Paciente": {
        nome: "Hierarquia Médico-Paciente",
        categoria: "medico",
        descricao: "Ao usar Manipulação contra alguém que esteja ferido, receba um bônus igual ao número de Pontos de Vida que essa pessoa perdeu.\n\nDescrição: Você, de alguma forma, usou um de seus pacientes em benefício próprio.",
        efeitos: { pericia: "manipulacao", condicao: "bônus igual ao dano sofrido pelo alvo" }
    },
    "Já Vi de Tudo": {
        nome: "Já Vi de Tudo",
        categoria: "medico",
        descricao: "Você não sofre Estresse ao ver alguém ser ferido, torturado ou até mesmo ficar Quebrado.\n\nDescrição: Você tentou salvar seu amigo ferido.",
        efeitos: {}
    },

    // A DONA DE CASA
    "Rosto Inocente": {
        nome: "Rosto Inocente",
        categoria: "dona-casa",
        descricao: "Você recebe +2 em Manipulação quando age de maneira inocente diante de um estranho.\n\nDescrição: Você convenceu alguém de que era fraca.",
        efeitos: { pericia: "manipulacao", bonusSituacional: 2, condicao: "agindo inocente diante de estranho" }
    },
    "Com as Costas Contra a Parede": {
        nome: "Com as Costas Contra a Parede",
        categoria: "dona-casa",
        descricao: "Quando luta em uma situação desesperadora, em que os inimigos parecem estar vencendo, você causa +1 de dano em todos os ataques.\n\nDescrição: Você reagiu.",
        efeitos: { bonusDano: 1, condicao: "em situação desesperadora" }
    },
    "Prefiro Morrer a Me Render": {
        nome: "Prefiro Morrer a Me Render",
        categoria: "dona-casa",
        descricao: "Uma vez por sessão, você pode escolher perder 1 Ponto de Vida para obter um sucesso em um teste de perícia. Você precisa ser capaz de explicar, durante o jogo, como se machucou naquela situação.\n\nDescrição: Você se sacrificou por um propósito maior.",
        efeitos: {}
    },

    // A CRIANÇA
    "Lutador com Facas": {
        nome: "Lutador com Facas",
        categoria: "crianca",
        descricao: "Você causa +1 de dano quando luta com uma faca.\n\nDescrição: Você esfaqueou alguém.",
        efeitos: { pericia: "combate-proximo", bonusDano: 1, condicao: "lutando com faca" }
    },
    "Teimoso": {
        nome: "Teimoso",
        categoria: "crianca",
        descricao: "Sua Motivação concede um bônus de +3 em vez de +2.\n\nDescrição: Você não desistiu.",
        efeitos: { bonusMotivacao: 3 }
    },
    "Uma Criança deste Mundo": {
        nome: "Uma Criança deste Mundo",
        categoria: "crianca",
        descricao: "Você não sofre Estresse ao ver alguém ser mordido.\n\nDescrição: Alguém que você amava foi mordido.",
        efeitos: {}
    },

    // O AGENTE DA LEI
    "Mãos Firmes": {
        nome: "Mãos Firmes",
        categoria: "agente-da-lei",
        descricao: "Uma vez por sessão, você pode escolher não rolar nenhum dado de Estresse em um teste de perícia.\n\nDescrição: Você manteve o controle apesar da pressão extrema.",
        efeitos: { ignorarEstresseSessao: true }
    },
    "Sempre Alerta": {
        nome: "Sempre Alerta",
        categoria: "agente-da-lei",
        descricao: "Você pode usar Reconhecimento para descobrir a dinâmica de um grupo de pessoas, bem como as oportunidades e os riscos envolvidos. Para isso, precisa passar algum tempo com elas. Dessa forma, pode descobrir tanto Problemas comuns quanto Problemas secretos.\n\nDescrição: Você previu o perigo.",
        efeitos: { pericia: "reconhecimento", condicao: "descobrir dinâmica e Problemas de um grupo" }
    },
    "Bússola Moral": {
        nome: "Bússola Moral",
        categoria: "agente-da-lei",
        descricao: "Quando se coloca em perigo para defender o que é certo, você reduz seu Estresse em 1 ponto.\n\nDescrição: Você fez o que precisava ser feito.",
        efeitos: {}
    },

    // O ZÉ-NINGUÉM
    "Viciado em Velocidade": {
        nome: "Viciado em Velocidade",
        categoria: "ze-ninguem",
        descricao: "Receba +2 ao usar Mobilidade para dirigir um veículo.\n\nDescrição: Você venceu uma corrida.",
        efeitos: { pericia: "mobilidade", bonusSituacional: 2, condicao: "ao dirigir um veículo" }
    },
    "Discreto": {
        nome: "Discreto",
        categoria: "ze-ninguem",
        descricao: "Em vez de escolher um único PNJ como sua Âncora de PNJ, você pode escolher o grupo inteiro como sua Âncora. Você não precisa lidar com seu medo caso algum deles morra, desde que pelo menos um continue vivo.\n\nDescrição: Você fazia parte de um grupo sem que nenhum deles realmente notasse sua presença.",
        efeitos: {}
    },
    "Coletor": {
        nome: "Coletor",
        categoria: "ze-ninguem",
        descricao: "Você recebe +2 em Furtividade quando está sozinho.\n\nDescrição: Você trouxe comida que manteve outras pessoas vivas.",
        efeitos: { pericia: "furtividade", bonusSituacional: 2, condicao: "quando estiver sozinho" }
    },

    // O FAZENDEIRO
    "Rastreador": {
        nome: "Rastreador",
        categoria: "fazendeiro",
        descricao: "Receba +2 em Sobrevivência ao rastrear alguém ou tentar esconder seus próprios rastros.\n\nDescrição: Você rastreou alguém ou alguma coisa.",
        efeitos: { pericia: "sobrevivencia", bonusSituacional: 2, condicao: "ao rastrear ou esconder rastros" }
    },
    "Duro na Queda": {
        nome: "Duro na Queda",
        categoria: "fazendeiro",
        descricao: "Receba +2 em Tolerância quando estiver passando fome ou realizando trabalhos pesados.\n\nDescrição: Você precisou superar seus próprios limites.",
        efeitos: { pericia: "tolerancia", bonusSituacional: 2, condicao: "passando fome ou trabalho pesado" }
    },
    "Sobrevivência na Natureza": {
        nome: "Sobrevivência na Natureza",
        categoria: "fazendeiro",
        descricao: "Receba +2 em Tecnologia ao trabalhar em projetos que aumentem a Capacidade do seu refúgio.\n\nDescrição: Você tirava seu sustento da terra.",
        efeitos: { pericia: "tecnologia", bonusSituacional: 2, condicao: "em projetos de Capacidade do refúgio" }
    },

    // O EXCLUÍDO
    "Conhece Todos os Truques": {
        nome: "Conhece Todos os Truques",
        categoria: "excluido",
        descricao: "Você pode usar Furtividade em vez de Manipulação ao mentir.\n\nDescrição: Você enganou alguém que tentou dominá-lo.",
        efeitos: { pericia: "furtividade", condicao: "Substitui Manipulação ao mentir" }
    },
    "Catador": {
        nome: "Catador",
        categoria: "excluido",
        descricao: "Ao vasculhar lugares e realizar um teste de Sobrevivência, você recebe +2 rações para cada sucesso adicional, em vez de +1.\n\nDescrição: Você sobreviveu sem praticamente nada.",
        efeitos: { pericia: "sobrevivencia", condicao: "+2 rações por sucesso adicional ao vasculhar" }
    },
    "Lobo Solitário": {
        nome: "Lobo Solitário",
        categoria: "excluido",
        descricao: "Você pode escolher a si mesmo como uma de suas duas Âncoras.\n\nDescrição: Você foi traído por alguém em quem confiava.",
        efeitos: {}
    },

    // O POLÍTICO
    "Recrutador": {
        nome: "Recrutador",
        categoria: "politico",
        descricao: "Você pode usar Liderança em vez de Manipulação ao defender sua causa.\n\nDescrição: Você convenceu alguém a ficar do seu lado.",
        efeitos: { pericia: "lideranca", condicao: "Substitui Manipulação ao defender sua causa" }
    },
    "Jogos Mentais": {
        nome: "Jogos Mentais",
        categoria: "politico",
        descricao: "Você reduz seu Estresse em 1 ponto quando consegue Manipular alguém.\n\nDescrição: Você derrotou seu oponente em um debate.",
        efeitos: {}
    },
    "A Palavra Certa na Hora Certa": {
        nome: "A Palavra Certa na Hora Certa",
        categoria: "politico",
        descricao: "Quando obtém sucesso em um teste de Liderança, recebe automaticamente um sucesso adicional.\n\nDescrição: Você tinha todos na palma da mão.",
        efeitos: { pericia: "lideranca", condicao: "+1 sucesso automático ao passar" }
    },

    // O PREGADOR
    "Pastor": {
        nome: "Pastor",
        categoria: "pregador",
        descricao: "Qualquer pessoa pode usar você como Âncora para aliviar o Estresse, mesmo que você não seja a Âncora dela.\n\nDescrição: Você cuidava do seu rebanho.",
        efeitos: {}
    },
    "Protegido por um Poder Superior": {
        nome: "Protegido por um Poder Superior",
        categoria: "pregador",
        descricao: "Quando rolar um dado aleatório para determinar se foi atingido ou mordido, você pode rolar novamente uma vez.\n\nDescrição: Você foi salvo contra todas as probabilidades.",
        efeitos: {}
    },
    "Pregador": {
        nome: "Pregador",
        categoria: "pregador",
        descricao: "Receba +2 em Liderança ao tentar convencer um grupo de pessoas.\n\nDescrição: Elas seguiram você.",
        efeitos: { pericia: "lideranca", bonusSituacional: 2, condicao: "ao convencer um grupo" }
    },

    // O CIENTISTA
    "Intuição": {
        nome: "Intuição",
        categoria: "cientista",
        descricao: "Uma vez por sessão de jogo, você pode perguntar ao Mestre como as coisas funcionam e se relacionam no mundo do jogo, para obter informações úteis ou sugestões sobre como prosseguir.\n\nDescrição: Você enfrentou um Desafio impossível.",
        efeitos: {}
    },
    "Conhecimento Tecnológico": {
        nome: "Conhecimento Tecnológico",
        categoria: "cientista",
        descricao: "Você pode usar Tecnologia em vez de Manipulação ao discutir assuntos complexos.\n\nDescrição: Você usou a ciência para conseguir o que queria.",
        efeitos: { pericia: "tecnologia", condicao: "Substitui Manipulação em assuntos complexos" }
    },
    "Habilidoso": {
        nome: "Habilidoso",
        categoria: "cientista",
        descricao: "Com um pouco de tempo e algumas ferramentas, você pode consertar a maioria das coisas, mesmo que não tenha as peças adequadas. Além disso, recebe +2 em Tecnologia ao realizar consertos como um projeto.\n\nDescrição: Alguém ensinou você a consertar e construir coisas.",
        efeitos: { pericia: "tecnologia", bonusSituacional: 2, condicao: "ao realizar consertos como projeto" }
    },

    // O SOLDADO
    "Desiludido": {
        nome: "Desiludido",
        categoria: "soldado",
        descricao: "Você não sofre Estresse ao presenciar outras pessoas cometendo atos brutais de violência, nem ao cometê-los você mesmo.\n\nDescrição: Você testemunhou um grande sofrimento.",
        efeitos: {}
    },
    "Olho no Alvo": {
        nome: "Olho no Alvo",
        categoria: "soldado",
        descricao: "Reduza seu Estresse em 1 ponto sempre que uma ameaça ou um inimigo for derrotado ou neutralizado.\n\nDescrição: Você fez o que precisava ser feito.",
        efeitos: {}
    },
    "Fogo de Supressão": {
        nome: "Fogo de Supressão",
        categoria: "soldado",
        descricao: "Você pode atacar até três inimigos com o mesmo ataque ao usar Combate à Distância. Porém, todos recebem 1 ponto a menos de dano, e você não pode adicionar dano proveniente de sucessos adicionais.\n\nDescrição: Você recebeu treinamento militar.",
        efeitos: { pericia: "combate-distancia", condicao: "ataca até 3 inimigos (-1 dano)" }
    },

    // TALENTOS GERAIS
    "Companheiro Animal": {
        nome: "Companheiro Animal",
        categoria: "geral",
        descricao: "Você possui um animal de estimação com o qual pode contar uma vez por sessão para receber +1 em uma rolagem de dados na qual seja evidente que ele pode ajudar.\n\nDescrição: Você conquistou a confiança de um animal.",
        efeitos: { bonusSituacional: 1, condicao: "1x/sessão com ajuda do animal" }
    },
    "Olho do Furacão": {
        nome: "Olho do Furacão",
        categoria: "geral",
        descricao: "Você não sofre Estresse quando os mortos-vivos avistam você (Nível de Ameaça 3).\n\nDescrição: Você conseguiu manter a calma em uma situação extremamente perigosa.",
        efeitos: {}
    },
    "Olhos de Águia": {
        nome: "Olhos de Águia",
        categoria: "geral",
        descricao: "Receba +2 em Reconhecimento ao tentar identificar perigos em um novo setor.\n\nDescrição: Sua visão salvou sua vida.",
        efeitos: { pericia: "reconhecimento", bonusSituacional: 2, condicao: "ao identificar perigos em novo setor" }
    },
    "Corajoso": {
        nome: "Corajoso",
        categoria: "geral",
        descricao: "Você pode se disfarçar para circular entre os mortos-vivos e controlá-los usando Sobrevivência. Porém, ao fazer isso, sempre rola pelo menos um dado de Estresse.\n\nDescrição: Você se cobriu de sangue e vísceras e caminhou junto aos mortos.",
        efeitos: { pericia: "sobrevivencia", condicao: "circular entre mortos (min. 1 Estresse)" }
    },
    "Saudável": {
        nome: "Saudável",
        categoria: "geral",
        descricao: "Quando sofre uma Lesão Crítica, você se recupera na metade do tempo normal.\n\nDescrição: Durante um período da sua vida, você conseguiu todos os alimentos e suprimentos de que precisava.",
        efeitos: {}
    },
    "Coletor de Ervas": {
        nome: "Coletor de Ervas",
        categoria: "geral",
        descricao: "Você pode coletar ervas e utilizá-las como equipamento médico básico.\n\nDescrição: Alguém ensinou você sobre ervas.",
        efeitos: {}
    },
    "Sangue Frio": {
        nome: "Sangue Frio",
        categoria: "geral",
        descricao: "Você não sofre Estresse quando é atacado por um ou poucos mortos-vivos em um único ataque.\n\nDescrição: Você sobreviveu a um ataque de um morto-vivo.",
        efeitos: {}
    },
    "Olhos Intensos": {
        nome: "Olhos Intensos",
        categoria: "geral",
        descricao: "Recebe +2 em Manipulação em uma situação de flerte.\n\nDescrição: Você viveu um caso amoroso arrebatador.",
        efeitos: { pericia: "manipulacao", bonusSituacional: 2, condicao: "em situação de flerte" }
    },
    "Atirador de Elite": {
        nome: "Atirador de Elite",
        categoria: "geral",
        descricao: "Recebe +2 em Combate à Distância no primeiro disparo de uma luta.\n\nDescrição: Você matou alguém com o primeiro disparo.",
        efeitos: { pericia: "combate-distancia", bonusSituacional: 2, condicao: "no primeiro disparo da luta" }
    },
    "Especialista em Artes Marciais": {
        nome: "Especialista em Artes Marciais",
        categoria: "geral",
        descricao: "Recebe +2 em Combate Corpo a Corpo quando luta desarmado.\n\nDescrição: Alguém treinou você.",
        efeitos: { pericia: "combate-proximo", bonusSituacional: 2, condicao: "quando luta desarmado" }
    },
    "Nove Vidas": {
        nome: "Nove Vidas",
        categoria: "geral",
        descricao: "Ao rolar para determinar uma lesão crítica, você pode decidir qual dado representa as dezenas e qual representa as unidades.\n\nDescrição: Você deveria ter morrido, mas não morreu.",
        efeitos: { inverterDadosLesao: true }
    },
    "Obsessivo": {
        nome: "Obsessivo",
        categoria: "geral",
        descricao: "Recupere um ponto de estresse quando interpretar um Problema de maneira que crie uma dificuldade para você ou para outras pessoas do grupo.\n\nDescrição: Você irritou alguém.",
        efeitos: {}
    },
    "Vida Tranquila": {
        nome: "Vida Tranquila",
        categoria: "geral",
        descricao: "Uma vez por sessão de jogo, você pode recuperar um ponto de estresse a qualquer momento.\n\nDescrição: Algo fez você acreditar que tudo daria certo.",
        efeitos: {}
    },
    "Carregador": {
        nome: "Carregador",
        categoria: "geral",
        descricao: "Você pode carregar um espaço adicional de itens.\n\nDescrição: Você treinou seu corpo.",
        efeitos: { bonusSobrecarga: 1 }
    },
    "Cuidador de Mortos": {
        nome: "Cuidador de Mortos",
        categoria: "geral",
        descricao: "Você caminha acompanhado de errantes vivos acorrentados. Recebe +2 em Furtividade quando tenta passar pelos errantes dessa maneira.\n\nDê nomes aos dois cadáveres que caminham com você.\n\nDescrição: Você acorrentou dois cadáveres e os trouxe consigo.",
        efeitos: { pericia: "furtividade", bonusSituacional: 2, condicao: "passando por errantes com cadáveres" }
    },
    "Psicopata": {
        nome: "Psicopata",
        categoria: "geral",
        descricao: "Você nunca precisa fazer testes para lidar com o medo.\n\nVocê possui o Problema Despedaçado: Psicopata.\n\nDescrição: Em algum momento, você começou a gostar da dor dos outros — ou sempre foi assim.",
        efeitos: {}
    },
    "Sensível": {
        nome: "Sensível",
        categoria: "geral",
        descricao: "Você pode usar Observação para descobrir o que outras pessoas sentem e pretendem fazer, inclusive seus Problemas.\n\nDescrição: Você salvou uma vida ao compreender as verdadeiras intenções de alguém.",
        efeitos: { pericia: "reconhecimento", condicao: "descobrir intenções e Problemas" }
    },
    "Quebra-Crânios": {
        nome: "Quebra-Crânios",
        categoria: "geral",
        descricao: "Recebe +2 em Combate Corpo a Corpo quando luta contra errantes.\n\nDescrição: Você enfrentou um grupo de errantes e saiu por cima.",
        efeitos: { pericia: "combate-proximo", bonusSituacional: 2, condicao: "ao lutar contra errantes" }
    },
    "Especialista": {
        nome: "Especialista",
        categoria: "geral",
        descricao: "Recebe +2 em uma perícia específica quando utiliza um item específico.\n\nDecida qual é o item e em qual perícia recebe o bônus.\n\nDescrição: Você salvou o dia com a ajuda de seu item característico.",
        efeitos: { bonusSituacional: 2, condicao: "usando seu item característico" }
    },
    "Velocista": {
        nome: "Velocista",
        categoria: "geral",
        descricao: "Recebe +2 ao utilizar Mobilidade para fugir de alguém ou persegui-lo.\n\nDescrição: Você correu rápido em uma situação crucial.",
        efeitos: { pericia: "mobilidade", bonusSituacional: 2, condicao: "para fugir ou perseguir" }
    },
    "Cirurgião": {
        nome: "Cirurgião",
        categoria: "geral",
        descricao: "Recebe +2 em Medicina ao estabilizar uma lesão crítica que exige equipamentos médicos avançados.\n\nDescrição: Você salvou a vida de alguém na mesa de cirurgia.",
        efeitos: { pericia: "medicina", bonusSituacional: 2, condicao: "ao estabilizar Lesão Crítica (avançado)" }
    },
    "Imune a Mordidas": {
        nome: "Imune a Mordidas",
        categoria: "geral",
        descricao: "Ao rolar na tabela de Ataque dos Errantes, você pode decidir qual dado representa as dezenas e qual representa as unidades.\n\nDescrição: Você foi atacado pelos mortos e sobreviveu.",
        efeitos: { inverterDadosErrante: true }
    },
    "Inquebrável": {
        nome: "Inquebrável",
        categoria: "geral",
        descricao: "Uma vez por sessão, quando sofre o terceiro ponto de dano e fica Quebrado, você imediatamente deixa de estar Quebrado e recupera um ponto de Saúde, como se alguém tivesse prestado primeiros socorros.\n\nVocê ainda sofre uma lesão crítica.\n\nDescrição: Alguém tentou quebrar você e falhou.",
        efeitos: {}
    },
    "Sussurrador": {
        nome: "Sussurrador",
        categoria: "geral",
        descricao: "Você não precisa realizar um teste de perícia para lidar com a horda de errantes ao se disfarçar como um deles.\n\nDescrição: Você caminhou entre os mortos muitas vezes, vestido com pele e sangue.",
        efeitos: {}
    }

};

window.TWD.talentosGerais = [
    "Companheiro Animal",
    "Olho do Furacão",
    "Olhos de Águia",
    "Corajoso",
    "Saudável",
    "Coletor de Ervas",
    "Sangue Frio",
    "Olhos Intensos",
    "Atirador de Elite",
    "Especialista em Artes Marciais",
    "Nove Vidas",
    "Obsessivo",
    "Vida Tranquila",
    "Carregador",
    "Cuidador de Mortos",
    "Psicopata",
    "Sensível",
    "Quebra-Crânios",
    "Especialista",
    "Velocista",
    "Cirurgião",
    "Imune a Mordidas",
    "Inquebrável",
    "Sussurrador"
];

window.TWD.descricoesTalentos = Object.fromEntries(
    Object.entries(window.TWD.catalogoTalentos).map(([nome, info]) => [nome, info.descricao])
);
