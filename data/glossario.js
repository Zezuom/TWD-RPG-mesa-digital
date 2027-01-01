/* =====================================
   GLOSSÁRIO CONTEXTUAL DE REGRAS — TWD UNIVERSE RPG
   Descrições claras em Português (pt-BR) para Tooltips (hover desktop / toque mobile).
===================================== */

window.TWDCampanha = window.TWDCampanha || {};

window.TWDCampanha.glossario = {
    // 4 Atributos
    "attr-vigor": {
        titulo: "Vigor (Atributo)",
        texto: "Mede força física, resistência e fôlego do sobrevivente. Somado às perícias Força, Combate Próximo e Tolerância. Também define sua capacidade máxima de Sobrecarga (Vigor + 2)."
    },
    "attr-agilidade": {
        titulo: "Agilidade (Atributo)",
        texto: "Mede coordenação motora, reflexos e rapidez. Somado às perícias Mobilidade, Combate à Distância e Furtividade."
    },
    "attr-perspicacia": {
        titulo: "Perspicácia (Atributo)",
        texto: "Mede raciocínio, atenção aos detalhes e conhecimento prático. Somado às perícias Reconhecimento, Sobrevivência e Tecnologia."
    },
    "attr-empatia": {
        titulo: "Empatia (Atributo)",
        texto: "Mede carisma, leitura emocional e capacidade de cuidado humano. Somado às perícias Liderança, Manipulação e Medicina."
    },

    // 12 Perícias
    "pericia-forca": {
        titulo: "Força (Vigor)",
        texto: "Erguer peso, arrombar portas, empurrar barricadas ou vencer disputas de força bruta. Role quando o desafio exigir esforço físico direto."
    },
    "pericia-combate-proximo": {
        titulo: "Combate Próximo (Vigor)",
        texto: "Atacar e se defender corpo a corpo com facas, tacos, machados ou mãos nuas. Role em brigas diretas e contra errantes próximos."
    },
    "pericia-tolerancia": {
        titulo: "Tolerância (Vigor)",
        texto: "Suportar dor, frio, fome, venenos, doenças ou exaustão. Role quando o corpo for levado ao limite físico."
    },
    "pericia-mobilidade": {
        titulo: "Mobilidade (Agilidade)",
        texto: "Correr, escalar cercas, saltar obstáculos, fugir de hordas ou dirigir veículos sob pressão."
    },
    "pericia-combate-distancia": {
        titulo: "Combate à Distância (Agilidade)",
        texto: "Disparar armas de fogo, arcos, bestas ou arremessar objetos com precisão contra alvos afastados."
    },
    "pericia-furtividade": {
        titulo: "Furtividade (Agilidade)",
        texto: "Se esconder, andar sem fazer barulho ou passar despercebido por errantes e patrulhas inimigas."
    },
    "pericia-reconhecimento": {
        titulo: "Reconhecimento (Perspicácia)",
        texto: "Observar o ambiente, notar emboscadas, encontrar pistas, saquear locais ou vigiar o horizonte."
    },
    "pericia-sobrevivencia": {
        titulo: "Sobrevivência (Perspicácia)",
        texto: "Orientar-se no mapa, rastrear, conseguir água e comida, improvisar abrigo e guiar viagens em campo aberto."
    },
    "pericia-tecnologia": {
        titulo: "Tecnologia (Perspicácia)",
        texto: "Consertar motores, rádios, geradores, arrombar fechaduras mecânicas e construir equipamentos ou fortificações."
    },
    "pericia-lideranca": {
        titulo: "Liderança (Empatia)",
        texto: "Inspirar aliados, acalmar pânico coletivo, dar ordens sob fogo ou manter a moral do refúgio firme."
    },
    "pericia-manipulacao": {
        titulo: "Manipulação (Empatia)",
        texto: "Persuadir, negociar trocas, intimidar, blefar ou convencer outros sobreviventes a agir conforme seus interesses."
    },
    "pericia-medicina": {
        titulo: "Medicina (Empatia)",
        texto: "Estancar sangramentos, tratar lesões críticas, cuidar de doentes e estabilizar sobreviventes incapacitados."
    },

    // Vida e Lesões Críticas
    "vida-geral": {
        titulo: "Estados de Vida (0 a 3)",
        texto: "Cada ponto de dano reduz um nível de Vida: 3 (Ileso) → 2 (Machucado) → 1 (Surrado) → 0 (Incapacitado). Ao chegar a 0, role imediatamente uma Lesão Crítica (d66)."
    },
    "vida-ileso": {
        titulo: "3 — Ileso",
        texto: "Sem ferimentos ativos. O personagem age normalmente, sem penalidades de saúde."
    },
    "vida-machucado": {
        titulo: "2 — Machucado",
        texto: "Ferimentos leves ou escoriações. O personagem ainda está funcional, mas mais próximo do colapso."
    },
    "vida-surrado": {
        titulo: "1 — Surrado",
        texto: "Bastante ferido e no limite. Qualquer novo dano derruba o personagem para Incapacitado (0)."
    },
    "vida-incapacitado": {
        titulo: "0 — Incapacitado (Quebrado)",
        texto: "O sobrevivente cai incapaz de agir normalmente até ser estabilizado. Role imediatamente 1d66 na tabela de Lesões Críticas."
    },
    "lesoes-criticas": {
        titulo: "Lesões Críticas (d66)",
        texto: "Ferimentos graves e duradouros sofridos ao chegar em Vida 0. Algumas são letais se não tratadas com Medicina dentro do tempo limite indicado."
    },

    // Estresse, Pânico, Forçar e Âncoras
    "estresse": {
        titulo: "Estresse e Dados de Estresse",
        texto: "Representa medo, trauma e pressão mental. Cada ponto adiciona 1 Dado de Estresse (vermelho) às rolagens. Um resultado 6 conta como sucesso, mas um 1 ativa o Dado de Errante (Pânico / Fazer Besteira)."
    },
    "dados-estresse": {
        titulo: "Dados de Estresse",
        texto: "Dados extras vermelhos rolados junto aos Dados Base. Ajudam a acertar (6), mas se qualquer Dado de Estresse cair 1, você sofre complicação / chama atenção de errantes e NÃO pode forçar a rolagem."
    },
    "forcar-rolagem": {
        titulo: "Forçar Rolagem (+1 Estresse)",
        texto: "Se falhar (nenhum 6) e nenhum Dado de Estresse tiver caído 1, você pode rerrolar os dados que não são 6 ao custo de ganhar +1 ponto de Estresse."
    },
    "panico": {
        titulo: "Pânico / Fazer Besteira",
        texto: "Quando um Dado de Estresse cai 1, o personagem entra em choque, faz barulho, gasta munição, erra o aliado ou atrai errantes. O Mestre define a complicação ou rola na tabela de Fazer Besteira."
    },
    "ancoras": {
        titulo: "Âncoras (PJ e PNJ)",
        texto: "Pessoas que mantêm sua sanidade no apocalipse. Interagir significativamente com sua Âncora ajuda a recuperar pontos de Estresse."
    },
    "experiencia": {
        titulo: "Experiência (XP)",
        texto: "Pontos ganhos ao final das sessões para melhorar Perícias ou adquirir novos Talentos conforme as regras do livro."
    },

    // Sobrecarga e Inventário
    "sobrecarga": {
        titulo: "Cálculo de Sobrecarga",
        texto: "Capacidade máxima = Vigor + 2 (ou Vigor + 3 com o talento Carregador). Cada equipamento, arma ou armadura ocupa Espaços. Acima do limite, o sobrevivente fica Sobrecarregado e sofre penalidade em testes físicos e de viagem."
    },
    "equipamento-armazenado": {
        titulo: "Equipamento Armazenado",
        texto: "Itens guardados fora da mochila (carros, cabanas, esconderijos). Ao preencher a coordenada (ex: virginia:H8), um ícone [icone:mapa-estoque] aparece no setor correspondente do Mapa."
    },
    "itens-minusculos": {
        titulo: "Itens Minúsculos",
        texto: "Objetos muito pequenos (isqueiro, chave, pilhas, aliança, bilhete) que não ocupam espaços de Sobrecarga."
    },

    // Refúgio e Projetos
    "relogio-campanha": {
        titulo: "Relógio Global da Campanha",
        texto: "Controla o dia atual da história. Clicar em '+1 Dia' (apenas Mestre) reduz automaticamente em 1 o prazo restante de todos os Projetos Atuais do Refúgio e atualiza a data sugerida no Registro de Viagem."
    },
    "refugio-capacidade": {
        titulo: "Nível de Capacidade (0–6)",
        texto: "Indica o tamanho da infraestrutura do Refúgio e quantos sobreviventes ele comporta confortavelmente. Ultrapassar a capacidade máxima gera alerta de superlotação e problemas."
    },
    "refugio-defesa": {
        titulo: "Nível de Defesa (0–6)",
        texto: "Representa muros, barricadas, vigias e rotas de fuga contra ataques de errantes e facções hostis. Projetos como Muro ou Torre de Vigia aumentam este nível."
    },
    "refugio-limite-projetos": {
        titulo: "Limite de Projetos",
        texto: "Quantidade máxima de melhorias comportadas pela estrutura (ex.: Fazenda, Delegacia, Escola). No modo 'Atuais + Concluídos', cada projeto construído ocupa permanentemente um espaço."
    },
    "refugio-projetos": {
        titulo: "Projetos do Refúgio",
        texto: "Obras e rotinas de longo prazo (horta, gerador, enfermaria, posto avançado). Aloque sobreviventes com talentos úteis para bônus e acompanhe o prazo em dias pelo Relógio Global."
    },
    "refugio-recursos": {
        titulo: "Recursos Críticos da Base",
        texto: "Estoques coletivos de Rações, Água, Combustível, Munição e Materiais consumidos pelo grupo durante a sobrevivência e na conclusão de projetos."
    },

    // Mapa e Viagens
    "ameaca-mapa": {
        titulo: "Nível de Ameaça do Setor (0 a 6)",
        texto: "0: Seguro • 1: Muito Baixa • 2: Baixa • 3: Moderada • 4: Alta • 5: Muito Alta • 6: Horda / Crítica. Quanto maior o número, maior a presença e o perigo de errantes ou inimigos na área."
    },
    "terreno-mapa": {
        titulo: "Tipos de Terreno no Mapa",
        texto: "Área Populada (mais saque, maior risco de errantes), Floresta (boa cobertura e caça), Estrada (viagem rápida, exposta), Rio/Lago (barreira e fonte de água), Montanha / Misto (deslocamento difícil)."
    },
    "rota-expedicao": {
        titulo: "Rota SVG e Marcadores",
        texto: "Traça automaticamente o caminho percorrido pelos registros de viagem no mapa. Ícones: [icone:mapa-refugio] Refúgio, [icone:mapa-posto] Posto Avançado, [icone:mapa-posicao] Posição Atual, [icone:mapa-estoque] Estoque Externo, [icone:mapa-faccao] Facção, [icone:mapa-emboscada] Emboscada, [icone:mapa-pdi] Ponto de Interesse."
    }
};
