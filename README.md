# The Walking Dead Universe RPG — Mesa Digital

Aplicação web **offline-first**, **PWA instalável** e **LAN/WebRTC** para auxiliar mesas presenciais e remotas de **The Walking Dead Universe RPG**.

> **Aviso:** Este é um projeto **não-oficial, sem fins lucrativos, feito por fã** para uso em mesa. *The Walking Dead* e *The Walking Dead Universe RPG* pertencem aos seus respectivos detentores de direitos (Skybound Entertainment / AMC / Free League Publishing). Os usuários são responsáveis pelos arquivos de mídia (imagens, mapas e áudios) que adicionarem localmente em `server/uploads/` ou no navegador.

## Principais Recursos

- **Fichas de Personagens & PNJs**: atributos, perícias, talentos, rolagens híbridas (digital e dados físicos, com opção *Sempre abrir em Dados Físicos*), suprimentos pessoais, condições/tags temporárias, diário pessoal, seção dedicada de **Veículos**, **Lesões Críticas d66** com contagem regressiva fatal (`limite`) e recuperação no relógio/timer.
- **Inventário Visual & Catálogo Dinâmico**: cards ilustrados e tabela compacta lado a lado, empilhamento (`quantidade` com `xN` e sobrecarga automática `qtd × espaços`), recarga de armas usando caixas de munição da mochila, botão **Consumir / Usar** para alimentos e remédios, editor dinâmico do catálogo (365+ itens) com propagação opcional às fichas existentes. Consulte também [GUIA_IMAGENS_ITENS.md](GUIA_IMAGENS_ITENS.md).
- **Refúgio, Garagem & Memorial**: projetos com avanço à meia-noite, recursos/estoque com transferência e IDs únicos por linha, **Garagem & Frota** (combustível, integridade, 40 peças do catálogo, ocupantes e carga), **Refúgios Externos** (secretos do Mestre) e **Memorial dos Caídos** (retrato em P&B, causa e epitáfio).
- **Mapas & Névoa de Guerra**: mapas oficiais (*South West Virginia* e *North East Georgia*), **Mapas Customizados** com grade configurável (`4–26 × 4–20`), **Névoa de Guerra por setor** (com compartilhamento por proximidade ou aprovação do Mestre) e galeria de cenários com pinos e clima animado.
- **Escudo do Mestre & Tático**: Relógio Global em horas, **Timer Proporcional** com alerta sonoro configurável (Soundboard ou bipe), **Mixer Multicamadas** (até 4 loops + SFX) & Presets de Cena, **Quadro Tático de Cena, Encontro & Enxame**, **Paleta de Comando Rápido (`Ctrl+K`)**, **Crônica Pós-Sessão** (exportação `.md`), **Cola Rápida de Regras**, **Gerador de Local (Improviso)**, **Teia Visual de Âncoras (SVG)** e **Alertas de Âncora** (PJs e PNJs).
- **Segunda Tela / TV da Mesa (`/tela` ou `?tela=mesa`)**: rota limpa somente leitura para TV ou tablet central, com cenário/spotlight + clima animado em canvas, PNJs em cena, timer, mini-mapa, **Tela de Abertura e Pausa**, **Transmissão de Rádio ao vivo** (com chiado opcional) e opção de tocar o áudio centralizado diretamente na TV.
- **Portabilidade, PWA & i18n**: exportação/importação de **Pacote Portátil** (`.json` com mídias de `/uploads/...` embutidas), **Limpeza de Uploads Órfãos**, **Múltiplas Campanhas + Campanha de Demonstração**, **Modo Bolso** para celular, **PWA instalável** (`manifest.json` + `sw.js`) e base de tradução **PT-BR / EN** (`js/utils/i18n.js`).

## Como iniciar

### Modo Mesa LAN (Wi-Fi Local — Recomendado)
- **Windows:** execute `iniciar-mesa-lan.bat`
- **Linux / macOS:** execute `./iniciar-mesa-lan.sh` (tenta `node`, faz fallback automático para `python3`)
- **Manual (Node.js):**
  ```bash
  node server/server.js
  ```
Abra `http://localhost:3000` no PC do Mestre e use o QR Code em **Conexão (LAN / P2P)** para os jogadores entrarem pelo mesmo Wi-Fi. Para a TV da mesa, abra `http://<IP-DO-MESTRE>:3000/tela`.

### Comparativo dos Motores de Servidor LAN

| Motor | Arquivo | Status | Recursos |
| --- | --- | --- | --- |
| **Node.js** | `server/server.js` | **Recomendado** | Completo: WebSocket, Segunda Tela (`/tela`), uploads, `/api/autosave`, `/api/reset`, `/api/uploads/orfaos`, Timer Proporcional com lesões, Névoa de Guerra por setor e todos os `CLIENT_EVENT`. |
| **Python 3** | `server/server_lan.py` | **Fallback completo** | Mesma paridade funcional do `server.js` usando apenas a stdlib do Python 3 (zero dependências). |
| **PowerShell** | `server/servidor-lan.ps1` | Fallback básico | Contingência Windows para sync essencial (sem uploads, Timer Proporcional ou Névoa de Guerra por setor). |

### Modo Solo / Offline
Abra `index.html` diretamente no navegador (ou pelo servidor LAN). Os dados ficam salvos no `IndexedDB`, com suporte a **Múltiplas Campanhas**, **Campanha de Demonstração** e exportação/importação `.json` portátil.

## Licença

Distribuído sob a licença **MIT** — veja [LICENSE](LICENSE).
