# ROADMAP — TWD RPG Mesa Digital

Planejamento vivo do auxiliador de mesa presencial para **The Walking Dead Universe RPG**, focado em **imersão**, **praticidade** e **estabilidade** durante a sessão (LAN, WebRTC e Solo/Offline).

> Contém apenas pendências ativas (bugs mapeados, lacunas em sistemas existentes e próximas funcionalidades). Itens já concluídos foram removidos.

---

## Etapa 1 — Extermínio de Bugs & Estabilidade

### Prioridade Alta
- [x] **`B1` — Corrigir perda de unidades na retirada parcial (`qtd > 1`) do Estoque do Refúgio para PJ**
  - Em `js/app.js`, `js/core/permissions.js` e `js/modulos/escudo.js`, transferir `qtd > 1` subtrai `qtd` do estoque do Refúgio, mas insere apenas `1` unidade na ficha do PJ. Ajustar para transferir todas as unidades (ou empilhar com quantidade, integrado a `F2`).
- [x] **`B2` — Avançar recuperação de Lesões Críticas durante o Timer Proporcional**
  - Em `server/server.js` e `js/modulos/relogio.js`, chamar a redução de `minutosRestantes` das `lesoesAtivas` à medida que os minutos do jogo avançam pelo Timer Proporcional (hoje só avança nos botões manuais do relógio).

### Prioridade Média
- [x] **`B3` — Remover bloco duplicado/aninhado dentro de `REFUGE_WITHDRAW_REQUEST`**
  - Em `js/core/permissions.js`, limpar os 8 handlers aninhados por engano no fim de `REFUGE_WITHDRAW_REQUEST` e retornar aviso claro caso o item já tenha sido retirado por outro jogador.
- [x] **`B4` — Passar `campanha` na checagem de Mapas Personalizados ao compartilhar visão e listar PJs**
  - Em `js/core/permissions.js` (`MAP_SHARE_REQUEST`) e `js/modulos/viagem.js`, passar `campanha` como 3º argumento de `pjPossuiItemMapa(pj, mapa, campanha)` para que itens dinâmicos criados pelo Mestre com `revelaMapa` (sem a palavra `"mapa"` no nome) possam ser compartilhados e exibam `[Tem Mapa]`.
- [x] **`B5` — Garantir identificador único por linha/instância ao guardar no Refúgio ou trocar itens repetidos**
  - Em `js/core/permissions.js`, `js/modulos/personagens.js` e `js/modulos/escudo.js`, atribuir um ID único por item equipado para evitar que a remoção por nome (`findIndex`) afete a primeira arma/equipamento homônimo em vez do card exato clicado.
- [x] **`B6` — Corrigir `peerId` inicial e vínculo de `SET_PJ` no modo `WebRTC 100% Offline`**
  - Em `js/sync/sync-webrtc.js`, passar `peerId` em `sanitizarEstadoParaJogador` logo no `dc.onopen` (liberando sussurros/handouts endereçados por `playerId` no primeiro sync) e propagar `pjVinculadoId` no `FULL_SYNC` após `SET_PJ`.

### Prioridade Baixa & Higiene de Código
- [x] **`B7` — Usar `resolverItemCatalogo` (suporte a `aliases`) no autopreenchimento da Tabela Compacta de Armas e re-renderizar Cards em armas vinculadas**
  - Em `js/modulos/personagens.js`, permitir que apelidos (`"sniper"`, `"molotov"`, `"machete"`) autopreencham atributos direto na tabela de Armas e atualizar imediatamente os Cards Ilustrados quando um equipamento inserir `armaVinculada`.
- [x] **`B8` — Remover event listeners órfãos de IDs antigos da UI**
  - Limpar bindings mortos em `js/app.js` e `js/modulos/relogio.js` (`#btn-dia-menos`, `#btn-dia-mais`, `#input-dia-atual`), `js/modulos/imersao.js` (`#btn-ameaca-menos`, `#btn-ameaca-mais`) e `js/modulos/escudo.js` (`#escudo-btn-conexoes`, `#escudo-btn-sussurros`).
- [x] **`B9` — Limpar arquivos físicos órfãos em `server/uploads/`**
  - Remover do disco (ou oferecer coleta de lixo segura, junto a `M7`) imagens e áudios de `server/uploads/{cenarios,pnjs,audio,itens}/` que não estejam mais referenciados na campanha.
- [x] **`B10` — Criar `.gitignore` na raiz para proteger saves e uploads locais**
  - Ignorar `server/storage/*.json`, `server/storage/backups/`, arquivos de mídia em `server/uploads/*` (preservando `.gitkeep`), `server/__pycache__/` e `node_modules/`.
- [x] **`B11` — Revisar alerta sonoro sintético do Timer Proporcional**
  - Em `js/modulos/relogio.js`, substituir ou tornar opcional o bipe via `AudioContext.createOscillator()`, permitindo escolher um efeito sonoro real do Soundboard ao encerrar o timer.

---

## Etapa 2 — Ajustes & Lacunas em Features Existentes

- [x] **`F1` — Paridade dos servidores LAN de fallback (`server_lan.py` e `servidor-lan.ps1`) com `server.js`**
  - Sincronizar sanitização de Névoa de Guerra por setor, `encontrosEmCena`, `cenariosSetores`, `spotlight`, `anotacoesPnjs`, governança de `lesoesAtivas`, os 10 `CLIENT_EVENT` mais recentes, rotas `/api/upload`, `/api/itens-imagens`, `/api/autosave`, `/api/reset` e Timer Proporcional (ou documentar claramente o escopo reduzido do fallback caso Node.js seja o padrão recomendado).
- [x] **`F2` — Empilhamento (`quantidade`) no Inventário Pessoal de Equipamentos**
  - Permitir agrupar múltiplos itens idênticos (latas, munições, remédios, pregos) em um único card/linha com controle de quantidade (`xN`), calculando sobrecarga automaticamente como `quantidade × espaços`.
- [x] **`F3` — Integração opcional entre `Munição` da Arma e itens `Munições` da mochila**
  - Vincular opcionalmente o calibre de cada arma de fogo/arco às caixas de munição do catálogo (`Munição 9mm`, `Cartuchos calibre 12`, `Flechas`, etc.) com botão rápido de `"Recarregar"` descontando do inventário.
- [x] **`F4` — Botão `"Consumir / Usar"` nos cards de `Alimentos` e `Remédios`**
  - Ação direta no card ilustrado para consumir 1 unidade (reduzindo a pilha ou removendo o item), registrar automaticamente no **Log da Sessão** e, opcionalmente, atualizar `Rações`/`Água` nos suprimentos pessoais.
- [x] **`F5` — Contagem regressiva fatal (`limite`) para Lesões Críticas Letais não estabilizadas**
  - Enquanto `les.letal && !les.estabilizada`, rastrear o prazo restante de vida (`Minutos`, `Horas` ou `Dias` conforme `data/lesoes.js`) conforme o relógio avança e exibir alerta crítico ao Mestre e ao Jogador antes da morte do personagem.
- [x] **`F6` — Opção para propagar edições de atributos do Catálogo Dinâmico às fichas existentes**
  - No modal **Gerenciar Catálogo de Itens**, adicionar checkbox opcional *"Atualizar também os atributos deste item nas fichas que já o possuem"* (preservando armas customizadas individualmente quando desmarcado).
- [x] **`F7` — Separar `Veículos` da grade pessoal de `Equipamentos`**
  - Evitar que carros, caminhões e helicópteros fiquem misturados com itens de mochila na ficha individual, direcionando-os para uma seção dedicada ou para a Frota do Grupo (`M4`).
- [x] **`F8` — Portabilidade das mídias enviadas (`/uploads/...`) fora do PC local do Mestre**
  - Resolver referências quebradas de `/uploads/...` ao migrar a campanha de computador ou jogar via WebRTC remoto (integrado ao pacote de backup portátil `M7`).

---

## Etapa 3 — Praticidade na Mesa, Veículos & Drama de Campanha

- [x] **`M1` — Alerta automático de Âncora também entre PJs**
  - Disparar alerta na ficha do jogador quando seu **PJ Âncora** cair para `Vida 0 (Incapacitado)` ou sofrer uma Lesão Crítica (assim como já ocorre com PNJs Âncora).
- [x] **`M3` — Quadro Tático de Cena, Encontro & Enxame no Escudo do Mestre**
  - Painel enxuto (sem grid eletrônico) para rastrear **Enxames** (*Tamanho do Enxame* e *Nível de Ameaça*) e **Conflitos / Duelos** (inimigos em cena, iniciativa, vida rápida, cobertura e zonas de alcance: *Curto / Perto / Longe / Extremo*).
- [x] **`M4` — Garagem & Frota do Grupo integrada a `Peças de Veículos`, `Combustíveis` e `Itens Armazenados`**
  - Painel de veículos da expedição/Refúgio controlando tipo e nível de combustível, integridade/peças instaladas ou danificadas (usando as 40 peças do catálogo), ocupantes e carga no porta-malas.
- [x] **`M5` — Paleta de Comando Rápido do Mestre (`Ctrl+K`)**
  - Busca global instantânea para pesquisar qualquer um dos `365+` itens, PNJs, setores do mapa, lesões D66 ou Presets de Cena e executar ações em 1 atalho sem trocar de aba.
- [x] **`M6` — Resumo / Crônica Pós-Sessão ("Anteriormente em The Walking Dead...")**
  - Card consolidado por dia compilando automaticamente os marcos do `Log da Sessão` (setores explorados, itens consumidos, lesões críticas, projetos concluídos, encontros) com campo de nota curta do Mestre e exportação em Markdown.
- [x] **Cola rápida de regras pesquisável no Escudo do Mestre**
  - Consulta imediata de faixas de alcance, cobertura, fogo/explosões, Horda/Enxame, recuperação, testes de Medicina e dificuldades.
- [x] **Gerador de improviso narrativo de local**
  - Sorteio rápido de estado do ambiente, detalhe sensorial marcante, complicação potencial e achado plausível para setores explorados.
- [x] **Memorial dos Caídos ("Os que Ficaram para Trás")**
  - Arquivar PJs e PNJs mortos com retrato em preto e branco, dia da morte, setor/local, causa e epitáfio, mantendo o histórico dramático da campanha sem poluir a lista ativa.
- [x] **Teia visual de Âncoras (SVG)**
  - Diagrama visual conectando relacionamentos entre PJs e PNJs, postura/confiança e estado vital (*vivo / ferido / desaparecido / morto*).
- [x] **Diário pessoal na ficha + Busca e Filtro no Log da Sessão**
  - Espaço de diário individual por sobrevivente e barra de busca/filtro por categoria e dia no Log da Sessão.
- [x] **Preferência "Sempre Abrir em Dados Físicos" no Rolador Híbrido**
  - Salvar a preferência por jogador/mesa para quem rola dados reais na mesa e usa o app apenas para calcular a parada e registrar sucessos/Errantes.
- [x] **Botões rápidos `−` / `+` de suprimentos pessoais + Tags temporárias na ficha**
  - Steppers ágeis para Rações/Água pessoais e etiquetas rápidas de condição situacional (ex.: *Encharcado*, *Sem cobertura*, *De vigia*, *Exausto*).
- [x] **Modo "Bolso" compacto no celular**
  - Layout enxuto para uso com uma mão no smartphone durante a sessão presencial (foco em Vida, Estresse, Perícias, Rolagem, Sinalizadores e Inventário).

---

## Etapa 4 — Segunda Tela / TV da Mesa (`/tela` ou `?tela=mesa`)

- [x] **`M2` — Rota dedicada de Segunda Tela limpa para TV, monitor ou tablet central**
  - Exibição sem menus de edição nem segredos do Mestre, combinando **Cenário/Spotlight com Clima Animado em Canvas**, **PNJs em Cena / Handouts**, **Relógio Global & Timer Proporcional**, **Nível de Ameaça / Enxame** e **Mapa na visão atual do grupo**.
- [x] **Tela de Abertura e Pausa da Sessão**
  - Cartela atmosférica com título da campanha, dia atual, imagem de fundo e modo escuro discreto para intervalos.
- [x] **Transmissão de Rádio ao vivo**
  - Revelação gradual de mensagens/handouts de rádio na tela da mesa com trilha ou chiado opcional.
- [x] **Ponto central de áudio opcional na Segunda Tela**
  - Permitir que o áudio centralizado da mesa toque diretamente no navegador aberto na TV/caixa de som principal, controlado remotamente pelo Escudo do Mestre.

---

## Etapa 5 — Portabilidade, Limpeza & Publicação no GitHub

- [x] **`M7` — Backup Completo Portátil (Campanha + Mídias) e Limpeza de Uploads Órfãos**
  - Exportar e importar a campanha empacotada junto com todas as imagens e áudios personalizados de `server/uploads/` (resolvendo `F8`) + botão na aba `Ajuda` para remover arquivos órfãos do disco (resolvendo `B9`).
- [x] **`M8` — Kit de Higiene, Documentação e Licença para Repositório Público**
  - Configurar `.gitignore` completo (resolvendo `B10`), atualizar `README.md` (incluindo Inventário Visual, Catálogo Dinâmico do Mestre, `GUIA_IMAGENS_ITENS.md`, Névoa de Guerra por Mapa, Mixer Multicamadas e Presets de Cena), aprimorar `iniciar-mesa-lan.sh` para Linux/macOS, adicionar `LICENSE` (MIT), aviso de projeto não-oficial feito por fã e revisão de direitos de assets/textos.
- [x] **Mapas customizados com grade configurável**
  - Upload de qualquer mapa regional ou planta de cidade pelo Mestre, definindo nome, colunas/linhas da grade e escala de setores.
- [x] **Múltiplas campanhas + Campanha de Demonstração**
  - Seletor para alternar entre diferentes mesas/campanhas salvas e botão de 1 clique para carregar uma campanha demonstrativa pronta para testar.
- [x] **PWA instalável no celular (`manifest.json`)**
  - Manifesto e ícones para adicionar à tela inicial do celular em modo tela cheia (sem barra de endereço do navegador).
- [x] **Estrutura pronta para tradução (`PT-BR` / `EN`)**
  - Separação de rótulos de interface e dados base para facilitar localização futura para a comunidade internacional.
