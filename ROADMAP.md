# ROADMAP — TWD RPG Mesa Digital

Auxiliador de mesa presencial para **The Walking Dead Universe RPG**, focado em **imersao** e **praticidade** durante a sessao — pensado para notebooks e celulares proprios em LAN ou modo Solo/Offline, com suporte opcional a segunda tela e futura publicacao no GitHub.

---

## Fase 1 — Base da Mesa Presencial (Atual)

- [x] **1.1 Nevoa de Guerra ligada ao item Mapa no Inventario**
  - Sem o item Mapa, o jogador ve apenas o setor do Refugio e setores ja revelados/visitados (com o restante coberto por nevoa).
  - Com um item que revela mapa no inventario (ex.: *Livro de mapas*, *Mapa Rodoviario (Virginia)*, *Mapa Rodoviario (Georgia)* ou qualquer item contendo "mapa"/"atlas"), o mapa rodoviario completo aparece — mas marcadores de perigo/registros so ficam visiveis em setores revelados/explorados.
  - Opcao de **Mapa na parede do Refugio** (revela a visao para quem esta na base).
  - **Compartilhamento de visao ("Mostrar Mapa")** entre jogadores proximos (mesmo setor/expedicao ou ambos no Refugio), com encerramento automatico ao se separarem.
  - Tres modos de permissao para o Mestre: **Com Aprovacao do Mestre**, **Automatico por Proximidade** e **Manual (So Mestre)**.
  - Sanitizacao real no servidor (`js/core/permissions.js`): dados de setores nao revelados nunca sao enviados ao cliente.
- [x] **1.2 Mixer de Audio em Camadas, Fade Suave e Audio Centralizado**
  - Ate 4 loops de ambiencia simultaneos com controle de volume individual por camada.
  - Transicoes suaves (`fade-in` / `fade-out`) ao ligar, desligar ou trocar camadas e presets.
  - Modo **Audio Centralizado** (ativo por padrao): toca loops e SFX apenas no PC do Mestre para evitar eco em mesas presenciais.
- [x] **1.3 Presets de Cena (Combo em 1 Clique)**
  - Salva combinacoes prontas de *Imagem/Spotlight + Clima Animado + Camadas de Audio + Nivel de Ameaca Global*.
  - Botao de captura rapida do estado atual da cena e disparo instantaneo em 1 clique no Escudo do Mestre.

---

## Fase 2 — Praticidade & Drama de Campanha

- [ ] **Quadro simples de Cena / Encontro** (sem grid tatico): anotar inimigos/Horda, alcance, vida rapida e cobertura.
- [ ] **Cola rapida de regras pesquisavel** no Escudo do Mestre (faixas de alcance, cobertura, fogo/explosoes, Horda, recuperacao e dificuldades).
- [ ] **Gerador de improviso narrativo de local**: estado do ambiente, detalhe sensorial marcante, complicacao potencial e achado plausivel.
- [ ] **Memorial dos Caidos ("Os que Ficaram para Tras")**: arquivar PJs/PNJs mortos com foto P&B, dia da morte, local, causa e epitafio.
- [ ] **Teia visual de Ancoras (SVG)**: mapa visual conectando relacionamentos, postura de PNJs e status (vivo/ferido/morto).
- [ ] **Resumo de fim de sessao ("No Episodio Anterior...")**: card consolidado por dia com marcos do Log e nota curta do Mestre.
- [ ] **Diario pessoal na ficha + Busca/Filtro no Log da Sessao**.
- [ ] **Preferencia "Sempre Abrir em Dados Fisicos"** no Rolador Hibrido para mesas presenciais.
- [ ] **Botoes rapidos `−` / `+` de municao e suprimentos + Tags temporarias** na ficha (ex.: *Encharcado*, *Sem cobertura*, *De vigia*).
- [ ] **Modo "Bolso" compacto no celular** para acesso rapido com uma mao.

---

## Fase 3 — Segunda Tela / TV (`/tela`)

- [ ] **Rota dedicada `/tela`** limpa (sem menus, fichas nem segredos do Mestre), exibindo Spotlight com clima animado, PNJs em cena, Relogio Global, Nivel de Ameaca e Timer Proporcional.
- [ ] **Tela de Abertura e Pausa da Sessao** (titulo da campanha, dia atual, imagem de fundo e modo escuro discreto).
- [ ] **Transmissao de Radio ao vivo** (revelacao gradual de handout de radio com audio opcional).
- [ ] **Ponto central de audio** opcional diretamente na `/tela` (TV ou caixa Bluetooth da mesa).

---

## Fase 4 — Publicacao no GitHub & Portabilidade

- [ ] **Mapas customizados**: upload de qualquer mapa/cidade com nome e grade configuravel.
- [ ] **Multiplas campanhas + Campanha de Demonstracao** (1 clique para testar).
- [ ] **PWA instalavel no celular** (`manifest.json` + icones para tela cheia sem barra do navegador).
- [ ] **Backup completo portatil**: exportar/importar campanha junto com imagens e audios de `server/uploads/`.
- [ ] **Higiene e licenca para repositorio publico**: `.gitignore` (`server/storage/`, `server/uploads/`, `server/node_modules/`), `LICENSE` (MIT), aviso de projeto nao-oficial feito por fa e revisao de copyright de assets/textos.
- [ ] **Estrutura pronta para traducao (PT-BR / EN)**.
