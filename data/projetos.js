/* =====================================
   BANCO DE PROJETOS — FICHA DE REFÚGIO (TWD RPG)
   43 projetos preservados integralmente e organizados por categoria
===================================== */

window.TWDRefugio = window.TWDRefugio || {};

window.TWDRefugio.categoriasProjetos = [
    "Saúde",
    "Alimentação",
    "Habitação e Comunidade",
    "Defesa e Segurança",
    "Energia e Infraestrutura",
    "Oficinas e Logística"
];

window.TWDRefugio.projetosDisponiveis = {

    // SAÚDE (01–06)
    "01. Enfermaria": {
        categoria: "Saúde",
        descricao: "Sala adaptada para atendimento de feridos, com macas, camas, medicamentos e materiais de primeiros socorros. Permite tratar ferimentos leves e manter pacientes em recuperação.",
        pessoas: 5,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    "02. Centro Cirúrgico": {
        categoria: "Saúde",
        descricao: "Sala preparada para procedimentos cirúrgicos de emergência, com iluminação, instrumentos esterilizados e equipamentos médicos.",
        pessoas: 8,
        prazo: "14 dias",
        prazoDias: 14,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    "03. Ala de Isolamento": {
        categoria: "Saúde",
        descricao: "Área separada para sobreviventes com doenças contagiosas, suspeitas de infecção ou condições que exijam observação.",
        pessoas: 5,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    "04. Farmácia": {
        categoria: "Saúde",
        descricao: "Local para armazenamento, organização e distribuição controlada de medicamentos, antibióticos e materiais hospitalares.",
        pessoas: 4,
        prazo: "6 dias",
        prazoDias: 6,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    "05. Laboratório": {
        categoria: "Saúde",
        descricao: "Instalação para análises de sangue, identificação de doenças, exames e pesquisas científicas. Pode futuramente permitir estudos sobre o vírus.",
        pessoas: 7,
        prazo: "18 dias",
        prazoDias: 18,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    "06. Banco de Sangue": {
        categoria: "Saúde",
        descricao: "Estrutura para coleta, identificação, armazenamento e utilização de sangue para transfusões.",
        pessoas: 5,
        prazo: "12 dias",
        prazoDias: 12,
        talentosUteis: ["Medicina de Emergência", "Cirurgião", "Coletor de Ervas"]
    },

    // ALIMENTAÇÃO (07–15)
    "07. Cozinha": {
        categoria: "Alimentação",
        descricao: "Instalação para preparação de refeições, armazenamento de utensílios e manipulação de alimentos.",
        pessoas: 5,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "08. Refeitório": {
        categoria: "Alimentação",
        descricao: "Ambiente coletivo para alimentação dos habitantes, permitindo organizar horários e distribuir refeições.",
        pessoas: 6,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "09. Horta": {
        categoria: "Alimentação",
        descricao: "Área de cultivo de vegetais, legumes e hortaliças para consumo interno.",
        pessoas: 5,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "10. Estufa Agrícola": {
        categoria: "Alimentação",
        descricao: "Estrutura protegida para cultivo de alimentos durante períodos de frio, chuva intensa ou condições climáticas desfavoráveis.",
        pessoas: 6,
        prazo: "12 dias",
        prazoDias: 12,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "11. Galinheiro": {
        categoria: "Alimentação",
        descricao: "Criação de galinhas para produção de ovos e carne, proporcionando uma fonte renovável de alimento.",
        pessoas: 4,
        prazo: "6 dias",
        prazoDias: 6,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "12. Curral": {
        categoria: "Alimentação",
        descricao: "Área cercada para criação de cabras, ovelhas ou outros animais domésticos.",
        pessoas: 6,
        prazo: "10 dias",
        prazoDias: 10,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "13. Despensa de Conservação": {
        categoria: "Alimentação",
        descricao: "Depósito destinado à conservação de alimentos não perecíveis, enlatados, grãos e mantimentos.",
        pessoas: 4,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "14. Defumador": {
        categoria: "Alimentação",
        descricao: "Instalação para defumação de carnes e outros alimentos, aumentando seu período de conservação.",
        pessoas: 3,
        prazo: "4 dias",
        prazoDias: 4,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    "15. Apiário": {
        categoria: "Alimentação",
        descricao: "Área de criação de abelhas para produção de mel e auxílio na polinização das plantações.",
        pessoas: 3,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Sobrevivência na Natureza", "Catador", "Duro na Queda"]
    },

    // HABITAÇÃO E COMUNIDADE (16–21, 41–42)
    "16. Alojamentos Coletivos": {
        categoria: "Habitação e Comunidade",
        descricao: "Construção de dormitórios com beliches, armários e espaço para acomodar diversos sobreviventes.",
        pessoas: 6,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "17. Alojamentos Individuais": {
        categoria: "Habitação e Comunidade",
        descricao: "Pequenas cabanas ou quartos individuais que proporcionam maior privacidade aos habitantes.",
        pessoas: 5,
        prazo: "12 dias",
        prazoDias: 12,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "18. Sala de Convivência": {
        categoria: "Habitação e Comunidade",
        descricao: "Ambiente de descanso e interação social, permitindo que os sobreviventes tenham momentos de lazer.",
        pessoas: 4,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "19. Escola": {
        categoria: "Habitação e Comunidade",
        descricao: "Espaço destinado à educação de crianças e adultos, preservando conhecimentos e ensinando habilidades básicas.",
        pessoas: 5,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "20. Biblioteca": {
        categoria: "Habitação e Comunidade",
        descricao: "Local para armazenamento de livros, manuais técnicos, mapas e materiais educativos.",
        pessoas: 4,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "21. Banheiros e Vestiários": {
        categoria: "Habitação e Comunidade",
        descricao: "Construção de instalações sanitárias e áreas de banho para os habitantes.",
        pessoas: 5,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "41. Lavanderia": {
        categoria: "Habitação e Comunidade",
        descricao: "Instalação para lavagem e secagem de roupas, lençóis e uniformes, contribuindo para a higiene coletiva.",
        pessoas: 4,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    "42. Memorial e Cemitério": {
        categoria: "Habitação e Comunidade",
        descricao: "Área destinada ao sepultamento dos mortos e à preservação da memória dos sobreviventes falecidos.",
        pessoas: 5,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Sobrevivência na Natureza", "Habilidoso", "Pastor", "Pregador", "Recrutador"]
    },

    // DEFESA E SEGURANÇA (22–29, 43)
    "22. Plataforma de Tiro": {
        categoria: "Defesa e Segurança",
        descricao: "Área destinada ao treinamento de pontaria e familiarização dos sobreviventes com armas de fogo.",
        pessoas: 5,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "23. Torre de Vigia": {
        categoria: "Defesa e Segurança",
        descricao: "Estrutura elevada que permite observar os arredores e identificar ameaças antes que se aproximem.",
        pessoas: 6,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "24. Muralha Perimetral": {
        categoria: "Defesa e Segurança",
        descricao: "Construção de barreiras ao redor do refúgio para dificultar invasões e impedir a entrada de errantes.",
        pessoas: 12,
        prazo: "25 dias",
        prazoDias: 25,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "25. Portão Reforçado": {
        categoria: "Defesa e Segurança",
        descricao: "Instalação de um portão resistente para controlar entradas e saídas do refúgio.",
        pessoas: 6,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "26. Posto de Guarda": {
        categoria: "Defesa e Segurança",
        descricao: "Instalação para os guardas responsáveis pela segurança das entradas e do perímetro.",
        pessoas: 4,
        prazo: "4 dias",
        prazoDias: 4,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "27. Arsenal": {
        categoria: "Defesa e Segurança",
        descricao: "Depósito protegido para armazenamento, inventário e distribuição controlada dos equipamentos de defesa.",
        pessoas: 4,
        prazo: "6 dias",
        prazoDias: 6,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "28. Sistema de Iluminação Perimetral": {
        categoria: "Defesa e Segurança",
        descricao: "Instalação de iluminação nas áreas externas para facilitar a vigilância durante a noite.",
        pessoas: 5,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "29. Barreiras Antiveículos": {
        categoria: "Defesa e Segurança",
        descricao: "Instalação de obstáculos físicos para impedir ou dificultar a aproximação de veículos não autorizados.",
        pessoas: 6,
        prazo: "6 dias",
        prazoDias: 6,
        talentosUteis: ["Atirador de Elite", "Fogo de Supressão", "Sempre Alerta", "Quebra-Crânios"]
    },

    "43. Canil": {
        categoria: "Defesa e Segurança",
        descricao: "Estrutura para abrigar cães, que podem auxiliar na vigilância, localização de pessoas e proteção do refúgio.",
        pessoas: 4,
        prazo: "6 dias",
        prazoDias: 6,
        talentosUteis: ["Companheiro Animal", "Sobrevivência na Natureza"]
    },

    // ENERGIA E INFRAESTRUTURA (30–32)
    "30. Central Geradora de Energia": {
        categoria: "Energia e Infraestrutura",
        descricao: "Instalação de geradores para fornecer energia elétrica aos principais setores do refúgio.",
        pessoas: 5,
        prazo: "10 dias",
        prazoDias: 10,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico"]
    },

    "31. Usina Solar": {
        categoria: "Energia e Infraestrutura",
        descricao: "Instalação de painéis fotovoltaicos para geração de energia renovável.",
        pessoas: 6,
        prazo: "14 dias",
        prazoDias: 14,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico"]
    },

    "32. Banco de Baterias": {
        categoria: "Energia e Infraestrutura",
        descricao: "Sistema para armazenar energia elétrica e manter equipamentos essenciais funcionando durante interrupções na geração.",
        pessoas: 4,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico"]
    },

    // OFICINAS E LOGÍSTICA (33–40)
    "33. Oficina Mecânica": {
        categoria: "Oficinas e Logística",
        descricao: "Espaço para manutenção de veículos, motores, geradores e equipamentos mecânicos.",
        pessoas: 5,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "34. Serralheria": {
        categoria: "Oficinas e Logística",
        descricao: "Oficina para fabricação e reparação de estruturas metálicas, portões, grades e ferramentas.",
        pessoas: 5,
        prazo: "10 dias",
        prazoDias: 10,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "35. Marcenaria": {
        categoria: "Oficinas e Logística",
        descricao: "Oficina para fabricação de móveis, portas, estruturas de madeira e reparos nas construções.",
        pessoas: 4,
        prazo: "7 dias",
        prazoDias: 7,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "36. Ateliê de Costura": {
        categoria: "Oficinas e Logística",
        descricao: "Local para reparação de roupas, fabricação de uniformes, cobertores e outros itens têxteis.",
        pessoas: 3,
        prazo: "5 dias",
        prazoDias: 5,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "37. Centro de Reciclagem": {
        categoria: "Oficinas e Logística",
        descricao: "Área destinada à separação e reaproveitamento de materiais como metal, plástico, vidro e madeira.",
        pessoas: 5,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "38. Garagem": {
        categoria: "Oficinas e Logística",
        descricao: "Construção protegida para guardar veículos, ferramentas e peças de reposição.",
        pessoas: 6,
        prazo: "10 dias",
        prazoDias: 10,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "39. Central de Comunicação": {
        categoria: "Oficinas e Logística",
        descricao: "Sala equipada com rádios e antenas para comunicação com outros grupos e refúgios distantes.",
        pessoas: 4,
        prazo: "8 dias",
        prazoDias: 8,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    },

    "40. Posto Avançado de Exploração": {
        categoria: "Oficinas e Logística",
        descricao: "Pequena instalação fora do refúgio principal, utilizada por equipes de reconhecimento para monitorar áreas próximas.",
        pessoas: 6,
        prazo: "10 dias",
        prazoDias: 10,
        talentosUteis: ["Habilidoso", "Conhecimento Tecnológico", "Catador"]
    }

};
