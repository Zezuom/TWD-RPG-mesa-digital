/* =====================================
   TABELAS DO ESCUDO DO MESTRE — TWD UNIVERSE RPG
   Níveis de Ameaça (0–6), Ataque de Errantes (d66) e Gerador Rápido de PNJ
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

window.TWDCampanha.tabelasEscudo = {
    NIVEIS_AMEACA_DETALHES: {
        0: {
            nivel: 0,
            rotulo: "0 — Seguro",
            cor: "#2e5e3a",
            efeitoMecanico: "Sem presença ativa de errantes na região. Viaje, descanse e conclua projetos normalmente."
        },
        1: {
            nivel: 1,
            rotulo: "1 — Risco Mínimo",
            cor: "#4b7438",
            efeitoMecanico: "Errantes isolados e raros. Apenas ruídos altos ou descuidos graves atraem ameaças."
        },
        2: {
            nivel: 2,
            rotulo: "2 — Baixa",
            cor: "#8b7d26",
            efeitoMecanico: "Pequenos grupos vagando à distância. Testes de Reconhecimento ou Furtividade recomendados ao saquear."
        },
        3: {
            nivel: 3,
            rotulo: "3 — Moderada",
            cor: "#b87a14",
            efeitoMecanico: "Tensão constante. Cada resultado 1 nos Dados de Estresse costuma escalar o encontro ou atrair novos errantes."
        },
        4: {
            nivel: 4,
            rotulo: "4 — Alta",
            cor: "#c1581c",
            efeitoMecanico: "Grupo encurralado ou região infestada. Disparos sem silenciador e correria aumentam a Ameaça rapidamente."
        },
        5: {
            nivel: 5,
            rotulo: "5 — Crítica",
            cor: "#a02a1d",
            efeitoMecanico: "Perigo iminente de cerco! Enxame próximo pressiona o perímetro e dificulta fugas sem sacrificar recursos."
        },
        6: {
            nivel: 6,
            rotulo: "6 — Horda / Enxame",
            cor: "#6e110d",
            efeitoMecanico: "Horda maciça em ataque! Fuga imediata, bloqueio de rotas e alto risco de Lesões Críticas e pânico generalizado."
        }
    },

    TABELA_ATAQUE_ERRANTES_D66: {
        "11": { codigo: "11", titulo: "Empurrão Desequilibrado", descricao: "O errante tropeça e empurra você contra o chão ou a parede.", efeito: "1 ponto de dano ou +1 Estresse se cair." },
        "12": { codigo: "12", titulo: "Agarrão na Roupa", descricao: "Dedos frios prendem sua mochila ou jaqueta.", efeito: "Preso; exige teste de Força ou Mobilidade para soltar." },
        "13": { codigo: "13", titulo: "Grito Rouco", descricao: "O morto-vivo rosna a poucos centímetros do seu rosto.", efeito: "+1 Estresse (eco pode atrair outros errantes)." },
        "14": { codigo: "14", titulo: "Arranhão Superficial", descricao: "Unhas quebradas rasgam sua pele através do tecido.", efeito: "1 ponto de dano (sem infecção confirmada, gera medo)." },
        "15": { codigo: "15", titulo: "Queda Conjunta", descricao: "Você e o errante rolam juntos por cima dos destroços.", efeito: "Derrubado + 1 ponto de dano contundente." },
        "16": { codigo: "16", titulo: "Arma Travada", descricao: "Sua arma fica presa momentaneamente no crânio ou no osso.", efeito: "Exige uma ação livre/teste de Força para soltar." },
        "21": { codigo: "21", titulo: "Mandíbula à Queima-Roupa", descricao: "Dentes estalam perigosamente perto do seu antebraço.", efeito: "1 ponto de dano; armadura no braço reduz o risco." },
        "22": { codigo: "22", titulo: "Investida do Corredor", descricao: "O errante desponta da escuridão sem aviso.", efeito: "+1 Estresse e 1 ponto de dano." },
        "23": { codigo: "23", titulo: "Puxão no Tornozelo", descricao: "Um errante rastejando segura sua bota no meio da corrida.", efeito: "Movimento bloqueado; +1 Estresse." },
        "24": { codigo: "24", titulo: "Flanco Descoberto", descricao: "Um segundo errante aproveita a distração e fecha seu lado.", efeito: "Enfrenta +1 errante engajado na próxima rodada." },
        "25": { codigo: "25", titulo: "Rasgo no Equipamento", descricao: "O agarrão arrebenta a alça da mochila ou coldre.", efeito: "Um item solto cai no chão a curta distância." },
        "26": { codigo: "26", titulo: "Sufoco Contra a Parede", descricao: "Peso morto o pressiona contra uma porta ou grade.", efeito: "1 ponto de dano; exige Força para empurrar." },
        "31": { codigo: "31", titulo: "Mordida no Ombro (Bloqueada)", descricao: "Dentes afundam na jaqueta ou proteção.", efeito: "Armadura absorve se tiver Proteção ≥ 2; caso contrário, 2 danos." },
        "32": { codigo: "32", titulo: "Encontro Súbito em Dupla", descricao: "Dois errantes avançam juntos pela passagem estreita.", efeito: "2 pontos de dano (ou +1 Ameaça se gritar)." },
        "33": { codigo: "33", titulo: "Mãos na Garganta", descricao: "O errante tenta sufocá-lo usando todo o peso do corpo.", efeito: "1 dano + 1 Estresse; perde a ação se não escapar." },
        "34": { codigo: "34", titulo: "Impacto Violento", descricao: "Você é jogado contra vidro quebrado ou ferragem.", efeito: "2 pontos de dano." },
        "35": { codigo: "35", titulo: "Sangue no Rosto", descricao: "O golpe espirra fluido putrefato nos seus olhos.", efeito: "-1 em Reconhecimento e +1 Estresse até limpar." },
        "36": { codigo: "36", titulo: "Cerco de Três Lados", descricao: "Os mortos se fecham cortando sua rota de saída.", efeito: "Exige Mobilidade ou Furtividade para escapar ileso." },
        "41": { codigo: "41", titulo: "Mordida Direta no Braço", descricao: "Os dentes alcançam carne exposta sob o caos.", efeito: "2 pontos de dano + risco de infecção grave." },
        "42": { codigo: "42", titulo: "Derrubado no Chão", descricao: "Um errante cai sobre seu peito tentando morder seu pescoço.", efeito: "2 pontos de dano e imobilizado." },
        "43": { codigo: "43", titulo: "Armadura Dilacerada", descricao: "Garras e mordidas abrem sua proteção corporal.", efeito: "-1 permanente na Proteção da armadura até conserto." },
        "44": { codigo: "44", titulo: "Grito de Pânico da Cena", descricao: "O barulho do confronto ecoa pelo quarteirão inteiro.", efeito: "Nível de Ameaça sobe +1 imediatamente." },
        "45": { codigo: "45", titulo: "Ataque Surpresa da Escuridão", descricao: "Sai de trás de uma porta ou carro abandonado.", efeito: "2 pontos de dano + +2 Estresse." },
        "46": { codigo: "46", titulo: "Arrastado para a Multidão", descricao: "Várias mãos frias o puxam em direção ao centro do grupo.", efeito: "Exige ajuda de um aliado ou teste difícil de Força; 2 danos." },
        "51": { codigo: "51", titulo: "Mordida Profunda na Perna", descricao: "O errante crava os dentes na panturrilha.", efeito: "2 danos; penalidade em Mobilidade até tratamento." },
        "52": { codigo: "52", titulo: "Queda com Peso da Horda", descricao: "Três ou mais corpos desabam sobre você.", efeito: "3 pontos de dano (role Lesão Crítica se zerar)." },
        "53": { codigo: "53", titulo: "Gargalo Mortal", descricao: "Você fica preso entre o carro, o muro e os mortos.", efeito: "2 danos + +2 Estresse; sem recuo seguro." },
        "54": { codigo: "54", titulo: "Arma Arremessada Longe", descricao: "O choque do agarrão faz sua arma voar para o escuro.", efeito: "Desarmado + 1 dano." },
        "55": { codigo: "55", titulo: "Rasgo no Pescoço", descricao: "Unhas e dentes passam de raspão na jugular.", efeito: "3 pontos de dano; risco alto de hemorragia." },
        "56": { codigo: "56", titulo: "Invasão em Cadeia", descricao: "O estalo de vidro atrai uma pequena leva inteira.", efeito: "2 danos + Nível de Ameaça sobe +1." },
        "61": { codigo: "61", titulo: "Mordida Brutal", descricao: "Dentes rasgam fundo antes que consiga afastá-lo.", efeito: "3 danos + Lesão Crítica (se Incapacitado)." },
        "62": { codigo: "62", titulo: "Esmagamento pelo Enxame", descricao: "A pressão de dezenas de corpos dobra uma grade.", efeito: "3 danos + Nível de Ameaça sobe +1." },
        "63": { codigo: "63", titulo: "Emboscada Silenciosa", descricao: "Errantes imóveis no chão se levantam ao mesmo tempo.", efeito: "3 danos + +2 Estresse." },
        "64": { codigo: "64", titulo: "Arrancado da Cobertura", descricao: "O enxame puxa você para fora da barricada segura.", efeito: "3 danos; exige resgate imediato do grupo." },
        "65": { codigo: "65", titulo: "Banquete Sangrento", descricao: "Você fica soterrado sob múltiplos errantes famintos.", efeito: "Vai imediatamente a Vida 0 (Incapacitado) e rola d66!" },
        "66": { codigo: "66", titulo: "Mordida Fatal?", descricao: "No pior ângulo possível, os dentes travam em cheio.", efeito: "Vida 0 imediato + Lesão Crítica d66! Só ação drástica salva." }
    },

    GERADOR_PNJ_DADOS: {
        nomes: ["Marcos", "Helena", "Tiago", "Beatriz", "Rafael", "Camila", "Diego", "Fernanda", "Eduardo", "Letícia", "Sérgio", "Amanda", "Gustavo", "Patrícia", "Arthur", "Juliana", "Paulo", "Renata", "Lucas", "Clara"],
        sobrenomes: ["Almeida", "Mendes", "Rocha", "Costa", "Nogueira", "Cardoso", "Barbosa", "Teixeira", "Araújo", "Pinto", "Ribeiro", "Correia", "Freitas", "Borges", "Moraes", "Campos"],
        ocupacoes: ["Mecânico", "Enfermeira", "Professor", "Caminhoneiro", "Veterinário", "Bombeiro", "Eletricista", "Cozinheira", "Ex-policial", "Jardineiro", "Estudante", "Carpinteiro", "Radioamador", "Paramédica", "Vigilante", "Fazendeira"],
        tracos: [
            "Calado e observador, sempre vigia as saídas.",
            "Sorridente mesmo sob pressão; tenta manter a moral alta.",
            "Mãos calejadas e jeito direto, não tolera desperdício.",
            "Tosse seca persistente, jura que é apenas poeira.",
            "Sempre carrega um caderno de anotações gordo no bolso.",
            "Fala baixo e desconfia de qualquer estranho na estrada.",
            "Muito prestativo com crianças e feridos."
        ],
        motivacoes: [
            "Reencontrar o irmão desaparecido em uma cidade vizinha.",
            "Garantir um lugar seguro para descansar sem fugir todo dia.",
            "Aprender a se defender sozinho para nunca mais depender de ninguém.",
            "Provar que ainda merece confiança depois de erros passados.",
            "Proteger os medicamentos que conseguiu salvar do hospital."
        ],
        problemasSecretos: [
            "Esconde um suprimento próprio de comida fora dos muros do refúgio.",
            "Teve contato com uma facção rival antes de chegar ao grupo.",
            "Já abandonou um companheiro ferido para escapar de uma horda.",
            "Sofre de crises de pânico severas quando ouve tiros à noite.",
            "Guarda uma mordida cicatrizada suspeita ou ferimento que não quer mostrar."
        ]
    },

    TAMANHOS_ENXAME: {
        1: { nivel: 1, rotulo: "1 — Bando Pequeno", qtd: "3–10 errantes", dica: "Contível em gargalos estreitos ou por combate próximo organizado." },
        2: { nivel: 2, rotulo: "2 — Grupo em Crescimento", qtd: "11–25 errantes", dica: "Evite se cercar; barulho atrai reforços rapidamente." },
        3: { nivel: 3, rotulo: "3 — Enxame Moderado", qtd: "26–50 errantes", dica: "Dificulta recuo seguro e exige distração ou fogo." },
        4: { nivel: 4, rotulo: "4 — Enxame Grande", qtd: "51–100 errantes", dica: "Pode derrubar portas simples e pressionar cercas." },
        5: { nivel: 5, rotulo: "5 — Horda Densa", qtd: "100–300 errantes", dica: "Fuga ou bloqueio estrutural é prioridade imediata." },
        6: { nivel: 6, rotulo: "6 — Mega-Horda", qtd: "300+ errantes", dica: "Ameaça de nível de destruição de Refúgio." }
    },

    COLA_REGRAS_RAPIDAS: [
        {
            id: "alcances",
            titulo: "Faixas de Alcance",
            tags: "alcance distancia curto perto longe extremo tiro combate",
            itens: [
                "Curto: alcance de braço / corpo a corpo.",
                "Perto: mesma sala ou até ~15 m (pistolas e escopetas).",
                "Longe: quarteirão / até ~100 m (fuzis e arcos).",
                "Extremo: além de 100 m (rifles de precisão e luneta)."
            ]
        },
        {
            id: "cobertura",
            titulo: "Cobertura",
            tags: "cobertura tiro protecao leve pesada escudo muro carro",
            itens: [
                "Sem cobertura: alvo totalmente exposto.",
                "Cobertura leve (móvel, carroceria): +1 a +2 de dificuldade contra disparos.",
                "Cobertura pesada (concreto, muro): reduz dano em 1 ou exige flanqueamento."
            ]
        },
        {
            id: "fogo-explosoes",
            titulo: "Fogo & Explosões",
            tags: "fogo explosao molotov granada dano area queimadura",
            itens: [
                "Explosões atingem todos na zona (Curto/Perto) e elevam o Nível de Ameaça.",
                "Fogo causa dano contínuo até ser apagado e atrai errantes pelo clarão.",
                "Combustível em contato com faísca pode incendiar estruturas rapidamente."
            ]
        },
        {
            id: "horda-enxame",
            titulo: "Horda / Enxame",
            tags: "horda enxame errantes ameaca zumbi cerco",
            itens: [
                "No Nível de Ameaça 6, o enxame ataca em massa — fuga exige teste de Mobilidade/Liderança.",
                "1 em Dado de Estresse escala o Nível de Ameaça ou provoca erro crítico (Fazer Besteira).",
                "Barulho de tiros sem silenciador costuma somar +1 na Ameaça."
            ]
        },
        {
            id: "recuperacao",
            titulo: "Recuperação & Descanso",
            tags: "recuperacao descanso sono vida estresse cura comida agua",
            itens: [
                "Descanso seguro em Refúgio ajuda a aliviar Estresse e recuperar Vida.",
                "Falta de Rações ou Água impede recuperação e pode gerar penalidades.",
                "Lesões Críticas exigem cumprir o tempo de recuperação antes da cura definitiva."
            ]
        },
        {
            id: "medicina",
            titulo: "Testes de Medicina",
            tags: "medicina estabilizar lesao critica letal kit medico equip",
            itens: [
                "Lesões letais possuem Limite (Minutos / Horas / Dias) para estabilização.",
                "Equipamento A (kit cirúrgico/hospitalar) ou B (primeiros socorros) define o necessário.",
                "Sucesso em Medicina estabiliza a lesão e pausa a contagem regressiva fatal."
            ]
        },
        {
            id: "dificuldades-ajuda",
            titulo: "Dificuldades & Ajuda",
            tags: "dificuldade ajuda modificador dado bonus teste sucesso",
            itens: [
                "1 sucesso (6) já resolve testes simples; tarefas árduas exigem 2 ou 3 sucessos.",
                "Ação de Ajuda: um aliado compatível concede +1 dado (máximo prático conforme a cena).",
                "Motivação pode render +2 dados (+3 com o talento Teimoso) em momentos dramáticos."
            ]
        },
        {
            id: "estresse-forcar",
            titulo: "Estresse & Forçar Rolagem",
            tags: "estresse forcar push roll panico errante dado",
            itens: [
                "Forçar (Push Roll): role novamente os dados que não deram 6 e ganhe +1 Estresse.",
                "Não é possível forçar se já saiu 1 (Errante) em um Dado de Estresse.",
                "Cena de Âncora: 1× por sessão alivia 1 Estresse ao interagir com PJ ou PNJ Âncora."
            ]
        }
    ],

    GERADOR_LOCAL_IMPROVISO: {
        estadosAmbiente: [
            "Saqueado às pressas, com gavetas reviradas e estantes tombadas.",
            "Silencioso demais, coberto por poeira grossa e janelas vedadas.",
            "Inundado parcialmente por goteiras ou cano estourado.",
            "Marcas recentes de fogueira apagada e cobertores improvisados.",
            "Portas reforçadas por tábuas e cadeados arrombados por dentro.",
            "Vidros estilhaçados por toda a entrada e cheiro metálico no ar.",
            "Energia de emergência piscando em intervalos irregulares."
        ],
        detalhesSensoriais: [
            "Cheiro forte de mofo, água parada e óleo queimado.",
            "Arranhados fracos vindos de uma sala trancada nos fundos.",
            "Rádio chiando em frequência vazia sobre um balcão empoeirado.",
            "Fotografias de família espalhadas no chão com pegadas secas por cima.",
            "Vento assobiando por uma veneziana solta e batendo metal com metal.",
            "Manchas escuras secas seguindo até uma escadaria sem luz.",
            "Goteira constante marcando o silêncio como um relógio."
        ],
        complicacoes: [
            "Um errante preso atrás de móveis cai com barulho se a porta abrir.",
            "O piso está frágil e pode ceder ou ranger alto durante a travessia.",
            "Há sinais frescos de outro grupo observando a região.",
            "Armadilha improvisada com latas e arame cruzando o corredor.",
            "Um enxame pequeno vagueia próximo à saída principal.",
            "A única rota alternativa está bloqueada por escombros pesados."
        ],
        achadosPlausiveis: [
            "Duas latas esquecidas no fundo de um armário alto.",
            "Ferramentas manuais enferrujadas, mas ainda utilizáveis.",
            "Caixa de primeiros socorros parcialmente aberta.",
            "Garrafas de água lacradas sob o balcão.",
            "Algumas munições soltas dentro de uma jaqueta velha.",
            "Um mapa rabiscado indicando um atalho ou depósito próximo.",
            "Combustível restante em um galão meio cheio."
        ]
    }
};
