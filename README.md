# The Walking Dead Universe RPG — Gerenciador de Campanha

Aplicação web offline-first e LAN para gerenciar personagens, refúgio, viagens/mapas, cenários com clima animado, soundboard personalizado e Escudo do Mestre em mesas de **The Walking Dead Universe RPG**.

## Como iniciar

### Modo Mesa LAN (Wi-Fi Local — Recomendado)
- **Windows:** execute `iniciar-mesa-lan.bat`
- **Linux / macOS:** execute `./iniciar-mesa-lan.sh`
- **Manual (qualquer SO com Node.js):**
  ```bash
  node server/server.js
  ```
Abra `http://localhost:3000` no PC do Mestre e use o QR Code em **Conexão (LAN / P2P)** para os jogadores entrarem pelo mesmo Wi-Fi.

### Modo Solo / Offline
Abra `index.html` diretamente no navegador (ou pelo servidor LAN). Os dados são salvos automaticamente no `IndexedDB` do navegador, com opção de exportação/importação `.json` e auto-save em arquivo local (Chrome/Edge).

## Estrutura de pastas

```text
.
├── index.html                  # Página principal da campanha
├── iniciar-mesa-lan.bat        # Inicializador LAN para Windows (Node / Python / PowerShell)
├── iniciar-mesa-lan.sh         # Inicializador LAN para Linux / macOS
├── README.md                   # Este guia rápido
├── assets/
│   ├── css/
│   │   └── style.css           # Estilos (tema claro, escuro e impressão A4)
│   └── imagens/
│       ├── logo.png
│       ├── zumbis.png
│       ├── mapa-virginia.jpg
│       ├── mapa-georgia.jpg
│       └── icones/             # 23 ícones SVG temáticos padrão
├── data/                       # Catálogos e tabelas de regras do sistema
├── js/
│   ├── app.js                  # Orquestrador global e navegação
│   ├── core/
│   │   ├── db.js               # Persistência (IndexedDB, JSON e reset de cache)
│   │   └── permissions.js      # Permissões e sanitização real (Mestre vs. Jogador)
│   ├── sync/
│   │   ├── lan-ws.js           # Cliente WebSocket LAN
│   │   ├── sync-manager.js     # Gerenciador unificado de sincronização
│   │   ├── sync-webrtc.js      # WebRTC manual 100% offline
│   │   └── webrtc-curto.js     # WebRTC com código curto
│   ├── modulos/                # Regras, relógio, cenários, mesa, fichas, refúgio, viagem, escudo, imersão, ajuda
│   └── utils/                  # Diagnóstico, ícones SVG, imagens, QR signaling e tooltips
└── server/
    ├── server.js               # Servidor LAN principal (Node.js)
    ├── server_lan.py           # Fallback LAN em Python 3
    ├── servidor-lan.ps1        # Fallback LAN em PowerShell / .NET
    ├── package.json
    ├── storage/                # Criado em tempo de uso (campanha.json e backups/)
    └── uploads/                # Mídias enviadas pelo Mestre (cenarios/, pnjs/, audio/)
```

## Resetar saves e cache

Para apagar completamente saves de campanha, personagens, backups, mídias enviadas e cache do navegador e começar do zero:

1. Acesse **Escudo -> Mesa & Preparo -> Administração da Campanha**.
2. Clique em **Resetar Tudo (Limpar Saves e Cache)** e confirme.
