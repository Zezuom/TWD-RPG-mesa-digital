#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SERVIDOR LOCAL LAN (PYTHON 3 STDLIB — HTTP + WEBSOCKET RFC 6455)
Gerenciador de Campanha The Walking Dead Universe RPG
Fallback zero-dependências quando Node.js não está instalado no computador.
Implementa exatamente o mesmo protocolo de server/server.js:
  - /__lan_info
  - WebSocket /ws (GM_AUTH, LOBBY_HELLO, JOIN_REQUEST, GM_APPROVE, GM_REJECT,
    GM_SET_PJ, GM_KICK, GM_FULL_SYNC, REQUEST_SYNC, PATCH)
  - Sanitização REAL antes de enviar payloads para jogadores
  - Persistência automática em server/storage/campanha.json
"""

import argparse
import base64
import copy
import hashlib
import json
import mimetypes
import os
import re
import socket
import struct
import threading
import time
import urllib.parse
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = Path(__file__).resolve().parent / "storage"
STORAGE_FILE = STORAGE_DIR / "campanha.json"

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
CAMPOS_SECRETOS_PNJ = ("problemasSecretos", "motivacaoOculta", "historicoReal")
CAMPOS_SECRETOS_REGISTRO = ("comentarioSecreto",)

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


def detectar_ips_locais():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.append(ip)
        finally:
            s.close()
    except OSError:
        pass
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    return ips


def carregar_campanha_disco():
    try:
        if STORAGE_FILE.exists():
            data = json.loads(STORAGE_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict) and "refugio" in data and "viagens" in data:
                return data
    except Exception as exc:
        print(f"[LAN] Falha ao ler campanha.json: {exc}", flush=True)
    return None


def salvar_campanha_disco(camp):
    if not isinstance(camp, dict):
        return
    try:
        STORAGE_DIR.mkdir(parents=True, exist_ok=True)
        camp["atualizadoEm"] = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
        tmp = STORAGE_FILE.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(camp, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(STORAGE_FILE)
    except Exception as exc:
        print(f"[LAN] Falha ao salvar campanha.json: {exc}", flush=True)


def campanha_eh_padrao_vazia(camp):
    if not isinstance(camp, dict):
        return True
    ref = camp.get("refugio") or {}
    via = camp.get("viagens") or {}
    return (
        len(camp.get("personagens") or []) == 0
        and len(ref.get("itensRefugio") or []) == 0
        and len(ref.get("pnjs") or []) == 0
        and len(via.get("registros") or []) == 0
        and int(camp.get("diaAtual") or 1) == 1
    )


def sanitizar_estado_para_jogador(estado, pj_id="", player_id=""):
    if not isinstance(estado, dict):
        return estado
    clone = copy.deepcopy(estado)
    clone.pop("notasMestre", None)
    clone.pop("filaAprovacoes", None)
    clone.pop("refugiosExternos", None)

    ids_ocultos = {
        pj.get("id")
        for pj in (estado.get("personagens") or [])
        if isinstance(pj, dict) and pj.get("visibilidade") == "mestre" and pj.get("id")
    }

    if isinstance(clone.get("personagens"), list):
        pjs_limpos = []
        for pj in clone["personagens"]:
            if not isinstance(pj, dict) or pj.get("visibilidade") == "mestre":
                continue
            pc = copy.deepcopy(pj)
            if pc.get("segredoPnjVisibilidade") != "todos":
                pc.pop("segredoPnj", None)
                pc["segredoPnjVisibilidade"] = "mestre"
            pc["vinculoRefugio"] = "principal" if pc.get("vinculoRefugio") == "principal" else "nenhum"
            pjs_limpos.append(pc)
        clone["personagens"] = pjs_limpos

    if isinstance(clone.get("historicoSessao"), list):
        clone["historicoSessao"] = [h for h in clone["historicoSessao"] if isinstance(h, dict) and h.get("visibilidade") != "mestre"]
    if isinstance(clone.get("eventosNarrativos"), list):
        clone["eventosNarrativos"] = [e for e in clone["eventosNarrativos"] if isinstance(e, dict) and e.get("visibilidade") != "mestre"]

    if isinstance(clone.get("pistasHandouts"), list):
        clone["pistasHandouts"] = [
            h for h in clone["pistasHandouts"]
            if isinstance(h, dict) and (
                h.get("destinatarioTipo") == "todos"
                or (pj_id and h.get("destinatarioPjId") == pj_id)
                or (player_id and h.get("destinatarioPlayerId") == player_id)
            )
        ]

    if isinstance(clone.get("sussurros"), list):
        clone["sussurros"] = [
            s for s in clone["sussurros"]
            if isinstance(s, dict) and (
                (player_id and s.get("canalPlayerId") == player_id)
                or (pj_id and s.get("canalPjId") == pj_id)
            )
        ]

    if isinstance(clone.get("ofertasItensPendentes"), list):
        clone["ofertasItensPendentes"] = [
            o for o in clone["ofertasItensPendentes"]
            if isinstance(o, dict) and (
                (pj_id and (o.get("destinatarioPjId") == pj_id or o.get("remetentePjId") == pj_id))
                or (player_id and o.get("destinatarioPlayerId") == player_id)
            )
        ]

    ref = clone.get("refugio")
    if isinstance(ref, dict):
        if isinstance(ref.get("itensRefugio"), list):
            ref["itensRefugio"] = [
                {**it, "visibilidade": "todos"}
                for it in ref["itensRefugio"]
                if isinstance(it, dict) and it.get("visibilidade") != "mestre"
            ]
        if isinstance(ref.get("pnjs"), list):
            limpos = []
            for p in ref["pnjs"]:
                if not isinstance(p, dict) or p.get("visibilidade") == "mestre":
                    continue
                if (p.get("vinculoRefugio") or "principal") != "principal":
                    continue
                pc = {**p, "visibilidade": "todos", "vinculoRefugio": "principal"}
                if pc.get("segredosVisibilidade") != "todos":
                    for c in CAMPOS_SECRETOS_PNJ:
                        pc.pop(c, None)
                    pc["segredosVisibilidade"] = "mestre"
                limpos.append(pc)
            ref["pnjs"] = limpos
        if isinstance(ref.get("projetosAtuais"), list) and ids_ocultos:
            for pr in ref["projetosAtuais"]:
                if isinstance(pr, dict) and isinstance(pr.get("trabalhadoresIds"), list):
                    pr["trabalhadoresIds"] = [wid for wid in pr["trabalhadoresIds"] if wid not in ids_ocultos]

    via = clone.get("viagens")
    if isinstance(via, dict):
        if isinstance(via.get("expedicaoAtual"), list) and ids_ocultos:
            via["expedicaoAtual"] = [eid for eid in via["expedicaoAtual"] if eid not in ids_ocultos]
        if isinstance(via.get("marcadoresMapa"), list):
            via["marcadoresMapa"] = [
                {**m, "visibilidade": "todos"}
                for m in via["marcadoresMapa"]
                if isinstance(m, dict) and m.get("visibilidade") != "mestre"
            ]
        if isinstance(via.get("registros"), list):
            limpos = []
            for r in via["registros"]:
                if not isinstance(r, dict) or r.get("visibilidade") == "mestre":
                    continue
                rc = {**r, "visibilidade": "todos"}
                if rc.get("comentarioSecretoVisibilidade") != "todos":
                    for c in CAMPOS_SECRETOS_REGISTRO:
                        rc.pop(c, None)
                    rc["comentarioSecretoVisibilidade"] = "mestre"
                limpos.append(rc)
            via["registros"] = limpos

    return clone


def obter_por_caminho(obj, caminho):
    partes = [p for p in str(caminho or "").split(".") if p]
    cur = obj
    for p in partes:
        if isinstance(cur, dict) and p in cur:
            cur = cur[p]
        elif isinstance(cur, list) and p.isdigit() and int(p) < len(cur):
            cur = cur[int(p)]
        else:
            return None, False
    return cur, True


def sanitizar_patch_para_jogador(patch, camp_mestre, pj_id, player_id=""):
    if not isinstance(patch, dict):
        return None
    ent = patch.get("entidade") or ""
    cam = str(patch.get("caminho") or "")
    if (
        ent == "notasMestre" or cam == "notasMestre" or cam.startswith("notasMestre.")
        or ent == "filaAprovacoes" or cam == "filaAprovacoes" or cam.startswith("filaAprovacoes.")
        or ent == "refugiosExternos" or cam == "refugiosExternos" or cam.startswith("refugiosExternos.")
    ):
        return None

    copia = copy.deepcopy(patch)
    if camp_mestre and ent == "personagem" and cam != "__DELETE__":
        alvo = next((p for p in (camp_mestre.get("personagens") or []) if p.get("id") == patch.get("id")), None)
        if alvo and alvo.get("visibilidade") == "mestre":
            copia["caminho"] = "__DELETE__"
            copia["valor"] = None
            return copia
        if isinstance(copia.get("valor"), dict) and cam in ("*", "__ADD__"):
            if copia["valor"].get("segredoPnjVisibilidade") != "todos":
                copia["valor"].pop("segredoPnj", None)
            copia["valor"]["vinculoRefugio"] = "principal" if copia["valor"].get("vinculoRefugio") == "principal" else "nenhum"
        if cam == "segredoPnj" and alvo and alvo.get("segredoPnjVisibilidade") != "todos":
            return None
        if cam == "vinculoRefugio":
            copia["valor"] = "principal" if copia.get("valor") == "principal" else "nenhum"

    if camp_mestre and ent in ("campanha", "refugio", "viagens"):
        limpa = sanitizar_estado_para_jogador(camp_mestre, pj_id, player_id)
        if ent == "campanha":
            if cam == "*":
                copia["valor"] = limpa
            else:
                val, ok = obter_por_caminho(limpa, cam)
                if not ok:
                    return None
                copia["valor"] = val
        else:
            secao = limpa.get(ent) or {}
            if cam == "*":
                copia["valor"] = secao
            else:
                val, ok = obter_por_caminho(secao, cam)
                if not ok:
                    return None
                copia["valor"] = val
    return copia


def validar_escrita_jogador(patch, camp_atual, pj_id):
    if not isinstance(patch, dict) or not isinstance(camp_atual, dict):
        return False, "Patch inválido."
    ent = patch.get("entidade") or ""
    cam = str(patch.get("caminho") or "")
    coletiva = bool(camp_atual.get("edicaoColetiva"))

    if ent == "notasMestre" or cam == "notasMestre" or cam.startswith("notasMestre."):
        return False, "Anotações do Mestre são confidenciais."
    if ent == "refugiosExternos" or cam == "refugiosExternos" or cam.startswith("refugiosExternos."):
        return False, "Refúgios externos são exclusivos do Mestre."
    if ent == "campanha":
        return False, "Apenas o Mestre pode alterar configurações ou o relógio da campanha."

    if ent == "personagem":
        if cam == "__DELETE__":
            return False, "Apenas o Mestre pode excluir personagens."
        if cam == "__ADD__":
            return (True, "") if coletiva else (False, "Apenas o Mestre pode criar novos personagens.")
        campos_mestre = ("visibilidade", "vinculoRefugio", "selecaoBloqueada", "segredoPnj", "segredoPnjVisibilidade")
        if any(cam == c or cam.startswith(f"{c}.") for c in campos_mestre):
            return False, "Apenas o Mestre pode alterar visibilidade, vínculo de refúgio ou bloqueio de seleção."
        alvo = next((p for p in (camp_atual.get("personagens") or []) if isinstance(p, dict) and p.get("id") == patch.get("id")), None)
        if alvo and alvo.get("visibilidade") == "mestre":
            return False, "Este personagem está oculto pelo Mestre."
        if coletiva or (pj_id and patch.get("id") == pj_id):
            return True, ""
        return False, "Você só pode editar o seu personagem vinculado."

    if ent in ("refugio", "viagens"):
        if not coletiva:
            return False, "A edição coletiva de Refúgio/Mapa está desativada pelo Mestre."
        if ent == "viagens" and cam in ("marcadoresMapa", "*"):
            val = patch.get("valor")
            lista = val if cam == "marcadoresMapa" else (val.get("marcadoresMapa") if isinstance(val, dict) else [])
            if isinstance(lista, list) and any(isinstance(m, dict) and m.get("visibilidade") == "mestre" for m in lista):
                return False, "Apenas o Mestre pode definir marcadores confidenciais."
        return True, ""

    return False, f"Entidade não permitida: {ent}"


def definir_caminho(alvo, caminho, valor):
    partes = [p for p in str(caminho or "").split(".") if p]
    if not partes:
        return False
    cur = alvo
    for i, p in enumerate(partes[:-1]):
        prox = partes[i + 1]
        if isinstance(cur, dict):
            if p not in cur or not isinstance(cur[p], (dict, list)):
                cur[p] = [] if prox.isdigit() else {}
            cur = cur[p]
        elif isinstance(cur, list) and p.isdigit():
            idx = int(p)
            if idx >= len(cur):
                return False
            cur = cur[idx]
        else:
            return False
    ultimo = partes[-1]
    if isinstance(cur, dict):
        cur[ultimo] = valor
        return True
    if isinstance(cur, list) and ultimo.isdigit():
        idx = int(ultimo)
        if idx < len(cur):
            cur[idx] = valor
            return True
    return False


def mesclar_visiveis_com_secretos(existentes, recebidos, campos_secretos=(), flag_segredo="", preservar_externos=False):
    antiga = existentes if isinstance(existentes, list) else []
    nova = recebidos if isinstance(recebidos, list) else []
    ocultos = [
        x for x in antiga
        if isinstance(x, dict) and (
            x.get("visibilidade") == "mestre"
            or (preservar_externos and (x.get("vinculoRefugio") or "principal") != "principal")
        )
    ]
    ids_ocultos = {x["id"] for x in ocultos if x.get("id")}
    mapa_antigo = {x["id"]: x for x in antiga if isinstance(x, dict) and x.get("id")}

    publicos = []
    for item in nova:
        if not isinstance(item, dict) or item.get("visibilidade") == "mestre" or (item.get("id") in ids_ocultos):
            continue
        copia = copy.deepcopy(item)
        copia["visibilidade"] = "todos"
        ant = mapa_antigo.get(item.get("id"))
        if ant and campos_secretos and flag_segredo:
            if ant.get(flag_segredo) != "todos":
                for c in campos_secretos:
                    if c in ant:
                        copia[c] = ant[c]
                copia[flag_segredo] = "mestre"
        publicos.append(copia)
    return publicos + ocultos


def mesclar_patch_seguro_jogador(camp_mestre, patch):
    ent = patch.get("entidade") or ""
    cam = str(patch.get("caminho") or "*")
    val = patch.get("valor")

    if ent == "personagem":
        pjs = camp_mestre.setdefault("personagens", [])
        pid = patch.get("id")
        idx = next((i for i, p in enumerate(pjs) if p.get("id") == pid), -1)
        if cam == "__ADD__":
            novo_pj = copy.deepcopy(val) if isinstance(val, dict) else {}
            novo_pj["visibilidade"] = "todos"
            if idx >= 0:
                pjs[idx] = novo_pj
            else:
                pjs.append(novo_pj)
            return True
        if idx < 0:
            return False
        campos_mestre = ("visibilidade", "vinculoRefugio", "selecaoBloqueada", "segredoPnj", "segredoPnjVisibilidade")
        if any(cam == c or cam.startswith(f"{c}.") for c in campos_mestre):
            return False
        if cam == "*" and isinstance(val, dict):
            antigo = pjs[idx]
            mesclado = copy.deepcopy(val)
            for c in campos_mestre:
                if c in antigo:
                    mesclado[c] = antigo[c]
            pjs[idx] = mesclado
            return True
        return definir_caminho(pjs[idx], cam, copy.deepcopy(val))

    if ent == "refugio":
        ref = camp_mestre.setdefault("refugio", {})
        if cam == "itensRefugio":
            ref["itensRefugio"] = mesclar_visiveis_com_secretos(ref.get("itensRefugio"), val)
            return True
        if cam == "pnjs":
            ref["pnjs"] = mesclar_visiveis_com_secretos(ref.get("pnjs"), val, CAMPOS_SECRETOS_PNJ, "segredosVisibilidade", True)
            return True
        if cam == "*" and isinstance(val, dict):
            novo = copy.deepcopy(val)
            novo["itensRefugio"] = mesclar_visiveis_com_secretos(ref.get("itensRefugio"), novo.get("itensRefugio"))
            novo["pnjs"] = mesclar_visiveis_com_secretos(ref.get("pnjs"), novo.get("pnjs"), CAMPOS_SECRETOS_PNJ, "segredosVisibilidade", True)
            camp_mestre["refugio"] = {**ref, **novo}
            return True
        return definir_caminho(ref, cam, copy.deepcopy(val))

    if ent == "viagens":
        via = camp_mestre.setdefault("viagens", {})
        if cam == "marcadoresMapa":
            via["marcadoresMapa"] = mesclar_visiveis_com_secretos(via.get("marcadoresMapa"), val)
            return True
        if cam == "registros":
            via["registros"] = mesclar_visiveis_com_secretos(via.get("registros"), val, CAMPOS_SECRETOS_REGISTRO, "comentarioSecretoVisibilidade")
            return True
        if cam == "*" and isinstance(val, dict):
            novo = copy.deepcopy(val)
            novo["marcadoresMapa"] = mesclar_visiveis_com_secretos(via.get("marcadoresMapa"), novo.get("marcadoresMapa"))
            novo["registros"] = mesclar_visiveis_com_secretos(via.get("registros"), novo.get("registros"), CAMPOS_SECRETOS_REGISTRO, "comentarioSecretoVisibilidade")
            camp_mestre["viagens"] = {**via, **novo}
            return True
        return definir_caminho(via, cam, copy.deepcopy(val))

    return False


def aplicar_patch_mestre(camp_mestre, patch):
    ent = patch.get("entidade") or ""
    cam = str(patch.get("caminho") or "*")
    val = patch.get("valor")

    if ent == "campanha":
        if cam == "*" and isinstance(val, dict):
            camp_mestre.update(val)
            return True
        return definir_caminho(camp_mestre, cam, val)

    if ent == "notasMestre":
        if cam == "*" and isinstance(val, dict):
            camp_mestre["notasMestre"] = val
            return True
        return definir_caminho(camp_mestre.setdefault("notasMestre", {}), cam, val)

    if ent == "refugiosExternos":
        if cam == "*":
            camp_mestre["refugiosExternos"] = val if isinstance(val, list) else []
            return True
        return definir_caminho(camp_mestre.setdefault("refugiosExternos", []), cam, val)

    if ent == "personagem":
        pjs = camp_mestre.setdefault("personagens", [])
        pid = patch.get("id")
        idx = next((i for i, p in enumerate(pjs) if p.get("id") == pid), -1)
        if cam == "__ADD__":
            if idx >= 0:
                pjs[idx] = val
            else:
                pjs.append(val)
            return True
        if cam == "__DELETE__":
            if idx >= 0:
                pjs.pop(idx)
            return True
        if idx < 0:
            return False
        if cam == "*":
            pjs[idx] = val
            return True
        return definir_caminho(pjs[idx], cam, val)

    if ent in ("refugio", "viagens"):
        if cam == "*":
            camp_mestre[ent] = val
            return True
        return definir_caminho(camp_mestre.setdefault(ent, {}), cam, val)

    return False


class WsClient:
    def __init__(self, conn):
        self.conn = conn
        self.aberto = True
        self.lock = threading.Lock()
        self.role = "lobby"
        self.player_id = ""

    def enviar_json(self, obj):
        if not self.aberto:
            return False
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        length = len(payload)
        if length < 126:
            header = struct.pack("!BB", 0x81, length)
        elif length < 65536:
            header = struct.pack("!BBH", 0x81, 126, length)
        else:
            header = struct.pack("!BBQ", 0x81, 127, length)
        with self.lock:
            try:
                self.conn.sendall(header + payload)
                return True
            except OSError:
                self.aberto = False
                return False

    def fechar(self):
        self.aberto = False
        try:
            self.conn.sendall(b"\x88\x00")
        except OSError:
            pass
        try:
            self.conn.close()
        except OSError:
            pass


def recv_exact(conn, n):
    buf = bytearray()
    while len(buf) < n:
        chunk = conn.recv(n - len(buf))
        if not chunk:
            return None
        buf.extend(chunk)
    return bytes(buf)


def ler_frame_ws(conn):
    hdr = recv_exact(conn, 2)
    if not hdr:
        return None, None, False
    fin = (hdr[0] & 0x80) != 0
    opcode = hdr[0] & 0x0F
    masked = (hdr[1] & 0x80) != 0
    length = hdr[1] & 0x7F
    if length == 126:
        ext = recv_exact(conn, 2)
        if not ext:
            return None, None, False
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = recv_exact(conn, 8)
        if not ext:
            return None, None, False
        length = struct.unpack("!Q", ext)[0]
    mask = recv_exact(conn, 4) if masked else None
    payload = recv_exact(conn, length) if length > 0 else b""
    if payload is None:
        return None, None, False
    if masked and mask:
        payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
    return opcode, payload, fin


class EstadoSalaLAN:
    def __init__(self, port):
        self.port = port
        self.lock = threading.Lock()
        self.campanha = carregar_campanha_disco()
        self.gm_client = None
        self.sala_espera = {}
        self.jogadores = {}

    def _lista_espera(self):
        return [
            {
                "playerId": p["playerId"],
                "nome": p["nome"],
                "pjSolicitadoId": p.get("pjSolicitadoId", ""),
                "solicitadoEm": p["solicitadoEm"],
            }
            for p in self.sala_espera.values()
        ]

    def _lista_jogadores(self):
        return [
            {
                "playerId": j["playerId"],
                "nome": j["nome"],
                "pjVinculadoId": j.get("pjVinculadoId", ""),
                "conectado": bool(j.get("client") and j["client"].aberto),
            }
            for j in self.jogadores.values()
        ]

    def _personagem_elegivel(self, pj):
        if not isinstance(pj, dict):
            return False
        if pj.get("visibilidade") == "mestre":
            return False
        if pj.get("selecaoBloqueada"):
            return False
        trancar_pnjs = True if not self.campanha else self.campanha.get("trancarSelecaoPnjs", True) is not False
        if pj.get("tipoPersonagem") == "pnj" and trancar_pnjs:
            return False
        return True

    def _pjs_publicos(self):
        if not self.campanha:
            return []
        return [
            {
                "id": pj.get("id", ""),
                "nome": (pj.get("identificacao") or {}).get("nome") or "Sem nome",
                "arquetipo": (pj.get("identificacao") or {}).get("arquetipo") or "",
            }
            for pj in (self.campanha.get("personagens") or [])
            if self._personagem_elegivel(pj)
        ]

    def _notificar_gm(self):
        if self.gm_client and self.gm_client.aberto:
            self.gm_client.enviar_json({
                "tipo": "WAITING_ROOM_UPDATE",
                "salaEspera": self._lista_espera(),
                "jogadores": self._lista_jogadores(),
            })

    def _retransmitir_patch(self, patch, excluir_pid=""):
        for pid, jog in list(self.jogadores.items()):
            if pid == excluir_pid:
                continue
            cli = jog.get("client")
            if cli and cli.aberto and self.campanha:
                limpo = sanitizar_patch_para_jogador(patch, self.campanha, jog.get("pjVinculadoId", ""), pid)
                if limpo is not None:
                    cli.enviar_json(limpo)

    def _sync_todos(self):
        if self.gm_client and self.gm_client.aberto and self.campanha:
            self.gm_client.enviar_json({
                "tipo": "FULL_SYNC",
                "campanha": self.campanha,
                "timestamp": int(time.time() * 1000),
            })
        for pid, jog in list(self.jogadores.items()):
            cli = jog.get("client")
            if cli and cli.aberto and self.campanha:
                cli.enviar_json({
                    "tipo": "FULL_SYNC",
                    "pjVinculadoId": jog.get("pjVinculadoId", ""),
                    "campanha": sanitizar_estado_para_jogador(self.campanha, jog.get("pjVinculadoId", ""), pid),
                    "timestamp": int(time.time() * 1000),
                })

    def _inserir_item_pj(self, pj, item, oferta_id=""):
        if not isinstance(pj, dict) or not isinstance(item, dict):
            return False
        nome = str(item.get("nome") or "").strip()
        if not nome:
            return False
        armas = pj.setdefault("armas", [])
        armaduras = pj.setdefault("armaduras", [])
        equips = pj.setdefault("equipamentos", [])
        oid = str(oferta_id or item.get("_ofertaId") or "")
        if oid:
            for lst in (armas, armaduras, equips):
                if any(isinstance(x, dict) and x.get("_ofertaId") == oid for x in lst):
                    return True

        def _colocar(lista, novo):
            idx_v = next((i for i, r in enumerate(lista) if not isinstance(r, dict) or not str(r.get("nome") or "").strip()), -1)
            if idx_v >= 0:
                lista[idx_v] = novo
            else:
                lista.append(novo)

        esp = str(item.get("espacos") if item.get("espacos") not in (None, "") else "1")
        t = item.get("tipo") or "equipamento"
        if t == "arma":
            try:
                mun = max(0, int(item.get("municao") or 0))
            except Exception:
                mun = 0
            novo = {
                "nome": nome,
                "dano": str(item.get("dano") or ""),
                "bonus": str(item.get("bonus") or ""),
                "alcance": str(item.get("alcance") or ""),
                "espacos": esp,
                "municao": mun,
            }
            if oid:
                novo["_ofertaId"] = oid
            _colocar(armas, novo)
        elif t == "armadura":
            novo = {
                "nome": nome,
                "protecao": str(item.get("protecao") or ""),
                "penalidade": str(item.get("penalidade") if item.get("penalidade") not in (None, "") else "0"),
                "espacos": esp,
            }
            if oid:
                novo["_ofertaId"] = oid
            _colocar(armaduras, novo)
        else:
            novo = {
                "origem": str(item.get("origem") or ""),
                "nome": nome,
                "bonus": str(item.get("bonus") or ""),
                "espacos": esp,
            }
            if oid:
                novo["_ofertaId"] = oid
            _colocar(equips, novo)
        pj["atualizadoEm"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        return True

    def _add_log(self, categoria, autor, texto, destaque=False):
        if not self.campanha:
            return
        logs = self.campanha.setdefault("historicoSessao", [])
        logs.append({
            "id": f"log-{int(time.time()*1000)}-{len(logs)}",
            "timestamp": int(time.time() * 1000),
            "hora": time.strftime("%H:%M"),
            "dia": int(self.campanha.get("diaAtual") or 1),
            "categoria": categoria,
            "autor": autor,
            "texto": texto,
            "destaque": bool(destaque),
            "visibilidade": "todos",
        })
        if len(logs) > 150:
            del logs[:-150]

    def _avaliar_governanca(self, pj_ant, patch, jog):
        gov = self.campanha.get("governanca") or {}
        if gov.get("liberacaoLivre"):
            return False, None, []
        cfg = gov.get("exigirAprovacao") or {}
        cam = str(patch.get("caminho") or "*")
        if cam in ("__ADD__", "__DELETE__"):
            return False, None, []
        proposto = copy.deepcopy(pj_ant)
        if cam == "*" and isinstance(patch.get("valor"), dict):
            proposto.update(copy.deepcopy(patch["valor"]))
        else:
            definir_caminho(proposto, cam, copy.deepcopy(patch.get("valor")))
        permitido = copy.deepcopy(proposto)
        sols = []
        pj_nome = (pj_ant.get("identificacao") or {}).get("nome") or "PJ"
        base = {
            "ts": int(time.time() * 1000),
            "playerId": jog["playerId"],
            "jogadorNome": jog["nome"],
            "pjId": pj_ant.get("id", ""),
            "pjNome": pj_nome,
        }
        if cfg.get("atributosPericias"):
            if json.dumps(pj_ant.get("atributos") or {}, sort_keys=True) != json.dumps(proposto.get("atributos") or {}, sort_keys=True):
                sols.append({**base, "id": f"apr-{int(time.time()*1000)}-a", "categoria": "atributosPericias", "resumo": f"Alteração de Atributos em {pj_nome}", "caminho": "atributos", "valorAntigo": pj_ant.get("atributos"), "valorNovo": proposto.get("atributos")})
                permitido["atributos"] = copy.deepcopy(pj_ant.get("atributos") or {})
            if json.dumps(pj_ant.get("pericias") or {}, sort_keys=True) != json.dumps(proposto.get("pericias") or {}, sort_keys=True):
                sols.append({**base, "id": f"apr-{int(time.time()*1000)}-p", "categoria": "atributosPericias", "resumo": f"Alteração de Perícias em {pj_nome}", "caminho": "pericias", "valorAntigo": pj_ant.get("pericias"), "valorNovo": proposto.get("pericias")})
                permitido["pericias"] = copy.deepcopy(pj_ant.get("pericias") or {})
        if cfg.get("talentos"):
            if json.dumps((pj_ant.get("talentos") or {}).get("selecionados") or []) != json.dumps((proposto.get("talentos") or {}).get("selecionados") or []):
                sols.append({**base, "id": f"apr-{int(time.time()*1000)}-t", "categoria": "talentos", "resumo": f"Alteração de Talentos em {pj_nome}", "caminho": "talentos", "valorAntigo": pj_ant.get("talentos"), "valorNovo": proposto.get("talentos")})
                permitido["talentos"] = copy.deepcopy(pj_ant.get("talentos") or {"selecionados": [], "texto": ""})
        if cfg.get("experiencia"):
            ax = int((pj_ant.get("recursos") or {}).get("experiencia") or 0)
            nx = int((proposto.get("recursos") or {}).get("experiencia") or 0)
            if ax != nx:
                sols.append({**base, "id": f"apr-{int(time.time()*1000)}-x", "categoria": "experiencia", "resumo": f"XP de {pj_nome}: {ax} → {nx}", "caminho": "recursos.experiencia", "valorAntigo": ax, "valorNovo": nx})
                permitido.setdefault("recursos", {})["experiencia"] = ax
        if cfg.get("curaLesoes"):
            al = str((pj_ant.get("vida") or {}).get("lesoes") or "").strip()
            nl = str((proposto.get("vida") or {}).get("lesoes") or "").strip()
            if al and nl != al and len(nl) < len(al):
                sols.append({**base, "id": f"apr-{int(time.time()*1000)}-l", "categoria": "curaLesoes", "resumo": f"Cura/remoção de Lesão Crítica em {pj_nome}", "caminho": "vida.lesoes", "valorAntigo": al, "valorNovo": nl})
                permitido.setdefault("vida", {})["lesoes"] = (pj_ant.get("vida") or {}).get("lesoes") or ""
        return len(sols) > 0, permitido, sols

    def processar(self, cli, texto):
        try:
            msg = json.loads(texto)
        except Exception:
            return
        if not isinstance(msg, dict):
            return

        tipo = msg.get("tipo")
        ips = detectar_ips_locais()
        url_jog = f"http://{ips[0]}:{self.port}/?entrar=lan" if ips else f"http://localhost:{self.port}/?entrar=lan"

        with self.lock:
            if tipo == "GM_AUTH":
                cli.role = "gm"
                cli.player_id = "gm"
                self.gm_client = cli
                tinha_disco = self.campanha is not None
                usou_disco = False
                enviada = msg.get("campanha")
                preferir_disco = bool(msg.get("preferirDisco"))
                if preferir_disco and self.campanha:
                    usou_disco = True
                elif isinstance(enviada, dict):
                    mesma = (
                        self.campanha is not None
                        and self.campanha.get("campanhaId")
                        and enviada.get("campanhaId")
                        and self.campanha.get("campanhaId") == enviada.get("campanhaId")
                    )
                    ts_disco = str(self.campanha.get("atualizadoEm") or "") if self.campanha else ""
                    ts_env = str(enviada.get("atualizadoEm") or "")
                    if self.campanha is None or (not campanha_eh_padrao_vazia(enviada) and not (mesma and ts_disco > ts_env)):
                        self.campanha = enviada
                        salvar_campanha_disco(self.campanha)
                    elif mesma and ts_disco > ts_env:
                        usou_disco = True
                cli.enviar_json({
                    "tipo": "GM_READY",
                    "ips": ips,
                    "port": self.port,
                    "urlJogadores": url_jog,
                    "usouDisco": usou_disco or (tinha_disco and (not isinstance(enviada, dict) or campanha_eh_padrao_vazia(enviada))),
                    "campanha": self.campanha,
                    "salaEspera": self._lista_espera(),
                    "jogadores": self._lista_jogadores(),
                })
                return

            if tipo == "LOBBY_HELLO":
                pid = str(msg.get("playerId") or "")[:64]
                cli.player_id = pid
                if pid and pid in self.jogadores:
                    jog = self.jogadores[pid]
                    jog["client"] = cli
                    cli.role = "player"
                    cli.enviar_json({
                        "tipo": "JOIN_APPROVED",
                        "playerId": pid,
                        "nome": jog["nome"],
                        "pjVinculadoId": jog.get("pjVinculadoId", ""),
                        "campanha": sanitizar_estado_para_jogador(self.campanha, jog.get("pjVinculadoId", ""), pid) if self.campanha else None,
                    })
                    self._notificar_gm()
                    return
                cli.enviar_json({
                    "tipo": "LOBBY_INFO",
                    "nomeCampanha": (self.campanha or {}).get("nomeCampanha") or "Campanha TWD RPG",
                    "pjsDisponiveis": self._pjs_publicos(),
                    "aguardandoAprovacao": bool(pid and pid in self.sala_espera),
                })
                return

            if tipo == "JOIN_REQUEST":
                pid = str(msg.get("playerId") or f"jog-{int(time.time()*1000)}")[:64]
                nome = (str(msg.get("nome") or "Jogador").strip()[:40]) or "Jogador"
                pj_sol = str(msg.get("pjSolicitadoId") or "")
                if pj_sol and self.campanha:
                    pj_obj = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == pj_sol), None)
                    if not pj_obj or not self._personagem_elegivel(pj_obj):
                        pj_sol = ""
                cli.player_id = pid
                if pid in self.jogadores:
                    jog = self.jogadores[pid]
                    jog["client"] = cli
                    jog["nome"] = nome
                    pj_atual = jog.get("pjVinculadoId", "")
                    if not msg.get("forcarSalaEspera") and (pj_atual or not pj_sol):
                        cli.role = "player"
                        cli.enviar_json({
                            "tipo": "JOIN_APPROVED",
                            "playerId": pid,
                            "nome": jog["nome"],
                            "pjVinculadoId": pj_atual,
                            "campanha": sanitizar_estado_para_jogador(self.campanha, pj_atual, pid) if self.campanha else None,
                        })
                        self._notificar_gm()
                        return
                    self.jogadores.pop(pid, None)
                self.sala_espera[pid] = {
                    "playerId": pid,
                    "nome": nome,
                    "pjSolicitadoId": pj_sol,
                    "client": cli,
                    "solicitadoEm": int(time.time() * 1000),
                }
                cli.enviar_json({"tipo": "JOIN_WAITING", "playerId": pid, "nome": nome})
                self._notificar_gm()
                return

            if tipo == "GM_APPROVE" and cli.role == "gm":
                pid = str(msg.get("playerId") or "")
                pj_id = str(msg.get("pjVinculadoId") or "")
                camp_env = msg.get("campanha")
                if isinstance(camp_env, dict):
                    self.campanha = camp_env
                    salvar_campanha_disco(self.campanha)
                pend = self.sala_espera.pop(pid, None)
                if not pend:
                    return
                p_cli = pend.get("client")
                self.jogadores[pid] = {
                    "playerId": pid,
                    "nome": pend["nome"],
                    "pjVinculadoId": pj_id,
                    "client": p_cli,
                }
                if p_cli:
                    p_cli.role = "player"
                    p_cli.player_id = pid
                    p_cli.enviar_json({
                        "tipo": "JOIN_APPROVED",
                        "playerId": pid,
                        "nome": pend["nome"],
                        "pjVinculadoId": pj_id,
                        "campanha": sanitizar_estado_para_jogador(self.campanha, pj_id, pid) if self.campanha else None,
                    })
                self._notificar_gm()
                return

            if tipo == "GM_REJECT" and cli.role == "gm":
                pid = str(msg.get("playerId") or "")
                pend = self.sala_espera.pop(pid, None)
                if pend and pend.get("client"):
                    pend["client"].enviar_json({"tipo": "JOIN_REJECTED", "motivo": "O Mestre recusou o pedido de entrada."})
                self._notificar_gm()
                return

            if tipo == "GM_SET_PJ" and cli.role == "gm":
                pid = str(msg.get("playerId") or "")
                pj_id = str(msg.get("pjVinculadoId") or "")
                camp_env = msg.get("campanha")
                if isinstance(camp_env, dict):
                    self.campanha = camp_env
                    salvar_campanha_disco(self.campanha)
                jog = self.jogadores.get(pid)
                if jog:
                    jog["pjVinculadoId"] = pj_id
                    if jog.get("client"):
                        jog["client"].enviar_json({
                            "tipo": "FULL_SYNC",
                            "pjVinculadoId": pj_id,
                            "campanha": sanitizar_estado_para_jogador(self.campanha, pj_id, pid) if self.campanha else None,
                            "timestamp": int(time.time() * 1000),
                        })
                    self._notificar_gm()
                return

            if tipo == "GM_KICK" and cli.role == "gm":
                pid = str(msg.get("playerId") or "")
                jog = self.jogadores.pop(pid, None)
                if jog and jog.get("client"):
                    jog["client"].enviar_json({"tipo": "KICKED", "motivo": "Você foi desconectado da mesa pelo Mestre."})
                    jog["client"].fechar()
                self._notificar_gm()
                return

            if tipo == "GM_FULL_SYNC" and cli.role == "gm":
                camp = msg.get("campanha")
                if isinstance(camp, dict):
                    self.campanha = camp
                    salvar_campanha_disco(self.campanha)
                    for pid_j, jog in self.jogadores.items():
                        if jog.get("client") and jog["client"].aberto:
                            jog["client"].enviar_json({
                                "tipo": "FULL_SYNC",
                                "pjVinculadoId": jog.get("pjVinculadoId", ""),
                                "campanha": sanitizar_estado_para_jogador(self.campanha, jog.get("pjVinculadoId", ""), pid_j),
                                "timestamp": int(time.time() * 1000),
                            })
                return

            if tipo == "REQUEST_SYNC":
                if cli.role == "gm" and self.campanha:
                    cli.enviar_json({"tipo": "FULL_SYNC", "campanha": self.campanha, "timestamp": int(time.time() * 1000)})
                elif cli.role == "player" and self.campanha:
                    jog = self.jogadores.get(cli.player_id)
                    if jog:
                        cli.enviar_json({
                            "tipo": "FULL_SYNC",
                            "pjVinculadoId": jog.get("pjVinculadoId", ""),
                            "campanha": sanitizar_estado_para_jogador(self.campanha, jog.get("pjVinculadoId", ""), cli.player_id),
                            "timestamp": int(time.time() * 1000),
                        })
                return

            if tipo == "CLIENT_EVENT" and cli.role == "player" and self.campanha is not None:
                jog = self.jogadores.get(cli.player_id)
                if not jog:
                    return
                acao = msg.get("acao") or ""
                dados = msg.get("dados") if isinstance(msg.get("dados"), dict) else {}
                if acao == "ROLL_LOG":
                    self._add_log(str(dados.get("categoria") or "rolagem"), jog["nome"], str(dados.get("texto") or ""), bool(dados.get("destaque")))
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "WHISPER_SEND":
                    txt = str(dados.get("texto") or "").strip()
                    if txt:
                        sus = self.campanha.setdefault("sussurros", [])
                        sus.append({
                            "id": f"sus-{int(time.time()*1000)}",
                            "timestamp": int(time.time() * 1000),
                            "hora": time.strftime("%H:%M"),
                            "dePapel": "jogador",
                            "deNome": jog["nome"],
                            "canalPlayerId": jog["playerId"],
                            "canalPjId": jog.get("pjVinculadoId", ""),
                            "canalNome": jog["nome"],
                            "texto": txt,
                        })
                        if len(sus) > 200:
                            del sus[:-200]
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                elif acao == "REFUGE_DEPOSIT_ITEM":
                    pj_vinc = str(jog.get("pjVinculadoId") or "")
                    pj_id = pj_vinc or str(dados.get("pjId") or "")
                    coletiva = bool(self.campanha.get("edicaoColetiva"))
                    if not coletiva and (not pj_vinc or pj_id != pj_vinc):
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Você só pode guardar itens do seu próprio personagem."})
                        return
                    pj_alvo = next((p for p in (self.campanha.get("personagens") or []) if isinstance(p, dict) and p.get("id") == pj_id), None)
                    if not pj_alvo or pj_alvo.get("visibilidade") == "mestre":
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Personagem indisponível para guardar item."})
                        return
                    item_obj = dados.get("item") if isinstance(dados.get("item"), dict) else {}
                    tipo_it = str(item_obj.get("tipo") or dados.get("tipo") or "equipamento")
                    nome_it = str(item_obj.get("nome") or "").strip()
                    if not nome_it:
                        return
                    arr_k = "armas" if tipo_it == "arma" else ("armaduras" if tipo_it == "armadura" else "equipamentos")
                    arr = pj_alvo.get(arr_k) if isinstance(pj_alvo.get(arr_k), list) else []
                    oid = str(item_obj.get("_ofertaId") or dados.get("_ofertaId") or "")
                    idx = -1
                    if oid:
                        idx = next((i for i, x in enumerate(arr) if isinstance(x, dict) and str(x.get("_ofertaId") or "") == oid), -1)
                    if idx < 0:
                        idx = next((i for i, x in enumerate(arr) if isinstance(x, dict) and str(x.get("nome") or "").strip() == nome_it), -1)
                    if idx < 0:
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Item não encontrado na ficha para guardar."})
                        return
                    removido = arr.pop(idx)
                    pj_alvo[arr_k] = arr
                    origem = dict(removido) if isinstance(removido, dict) else {}
                    origem.update(item_obj)
                    origem["tipo"] = tipo_it
                    ref_itens = self.campanha.setdefault("refugio", {}).setdefault("itensRefugio", [])
                    ref_itens.append({
                        "id": f"item-{int(time.time()*1000)}",
                        "nome": nome_it,
                        "categoria": str(dados.get("categoria") or "Geral"),
                        "quantidade": 1,
                        "local": str(dados.get("local") or ("Arsenal" if tipo_it == "arma" else "Depósito Geral")),
                        "observacoes": str(dados.get("observacoes") or ""),
                        "visibilidade": "todos",
                        "dadosOrigem": origem,
                    })
                    self._add_log("item", jog["nome"], f"{jog['nome']} guardou \"{nome_it}\" no estoque do Refúgio.")
                    cli.enviar_json({"tipo": "NOTICE", "mensagem": f"\"{nome_it}\" guardado no estoque do Refúgio!"})
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "REFUGE_WITHDRAW_REQUEST":
                    item_id = str(dados.get("itemId") or "")
                    pj_id = jog.get("pjVinculadoId") or str(dados.get("pjId") or "")
                    item_nome = str(dados.get("itemNome") or "Item")
                    qtd = max(1, int(dados.get("quantidade") or 1))
                    gov = self.campanha.get("governanca") or {}
                    if not gov.get("liberacaoLivre") and (gov.get("exigirAprovacao") or {}).get("retiradaEstoqueRefugio"):
                        self.campanha.setdefault("filaAprovacoes", []).append({
                            "id": f"apr-{int(time.time()*1000)}",
                            "ts": int(time.time() * 1000),
                            "categoria": "retiradaEstoqueRefugio",
                            "playerId": jog["playerId"],
                            "jogadorNome": jog["nome"],
                            "pjId": pj_id,
                            "pjNome": jog["nome"],
                            "itemId": item_id,
                            "quantidade": qtd,
                            "resumo": f"Retirar \"{item_nome}\" do estoque do Refúgio",
                        })
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": f"Pedido de retirada de \"{item_nome}\" enviado ao Mestre."})
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                    else:
                        ref_itens = (self.campanha.get("refugio") or {}).get("itensRefugio") or []
                        item_obj = next((it for it in ref_itens if isinstance(it, dict) and it.get("id") == item_id), None)
                        pj_alvo = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == pj_id), None)
                        if item_obj and pj_alvo:
                            origem = item_obj.get("dadosOrigem") or {"tipo": "equipamento", "nome": item_obj.get("nome") or item_nome, "bonus": "", "espacos": "1"}
                            self._inserir_item_pj(pj_alvo, origem, f"ret-{int(time.time()*1000)}")
                            atual_q = max(0, int(item_obj.get("quantidade") or 1))
                            if qtd >= atual_q:
                                self.campanha["refugio"]["itensRefugio"] = [it for it in ref_itens if it.get("id") != item_id]
                            else:
                                item_obj["quantidade"] = atual_q - qtd
                            self._add_log("item", jog["nome"], f"{jog['nome']} retirou \"{item_obj.get('nome') or item_nome}\" do estoque do Refúgio.")
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": f"\"{item_obj.get('nome') or item_nome}\" transferido para sua ficha!"})
                            salvar_campanha_disco(self.campanha)
                            self._sync_todos()
                elif acao == "TRADE_OFFER_CREATE":
                    rem_id = jog.get("pjVinculadoId") or str(dados.get("remetentePjId") or "")
                    dest_id = str(dados.get("destinatarioPjId") or "")
                    item_obj = dados.get("item") if isinstance(dados.get("item"), dict) else {}
                    item_tipo = str(dados.get("itemTipo") or "equipamento")
                    dest_nome = str(dados.get("destinatarioNome") or "PJ")
                    gov = self.campanha.get("governanca") or {}
                    if not gov.get("liberacaoLivre") and (gov.get("exigirAprovacao") or {}).get("trocasJogadores"):
                        self.campanha.setdefault("filaAprovacoes", []).append({
                            "id": f"apr-{int(time.time()*1000)}",
                            "ts": int(time.time() * 1000),
                            "categoria": "trocasJogadores",
                            "playerId": jog["playerId"],
                            "jogadorNome": jog["nome"],
                            "remetentePjId": rem_id,
                            "destinatarioPjId": dest_id,
                            "destinatarioNome": dest_nome,
                            "itemTipo": item_tipo,
                            "item": item_obj,
                            "mensagemNarrativa": str(dados.get("mensagemNarrativa") or ""),
                            "resumo": f"Troca de \"{item_obj.get('nome', 'Item')}\" → {dest_nome}",
                        })
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Proposta de troca enviada para aprovação do Mestre."})
                    else:
                        rem_pj = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == rem_id), None)
                        if rem_pj:
                            arr_k = "armas" if item_tipo == "arma" else ("armaduras" if item_tipo == "armadura" else "equipamentos")
                            arr = rem_pj.get(arr_k) or []
                            idx = next((i for i, x in enumerate(arr) if (x.get("nome") or "").strip() == (item_obj.get("nome") or "").strip()), -1)
                            if idx >= 0:
                                arr.pop(idx)
                        self.campanha.setdefault("ofertasItensPendentes", []).append({
                            "id": f"ofr-{int(time.time()*1000)}",
                            "timestamp": int(time.time() * 1000),
                            "dia": int(self.campanha.get("diaAtual") or 1),
                            "origemTipo": "jogador",
                            "remetenteNome": jog["nome"],
                            "remetentePjId": rem_id,
                            "destinatarioPjId": dest_id,
                            "destinatarioPlayerId": "",
                            "destinatarioNome": dest_nome,
                            "item": item_obj,
                            "mensagemNarrativa": str(dados.get("mensagemNarrativa") or ""),
                        })
                        self._add_log("item", jog["nome"], f"Enviou oferta de \"{item_obj.get('nome', 'Item')}\" para {dest_nome}.")
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "ITEM_OFFER_RESPOND":
                    oid = str(dados.get("ofertaId") or "")
                    aceitar = bool(dados.get("aceitar"))
                    ofertas = self.campanha.get("ofertasItensPendentes") or []
                    idx = next((i for i, o in enumerate(ofertas) if o.get("id") == oid), -1)
                    if idx >= 0:
                        ofr = ofertas.pop(idx)
                        item = ofr.get("item") or {}
                        pj_dest = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == ofr.get("destinatarioPjId")), None)
                        if pj_dest is not None:
                            resp_list = pj_dest.setdefault("ultimasOfertasRespondidas", [])
                            if not any(isinstance(r, dict) and r.get("id") == oid for r in resp_list):
                                resp_list.append({"id": oid, "aceito": aceitar, "ts": int(time.time() * 1000)})
                                if len(resp_list) > 50:
                                    del resp_list[:-50]
                        if aceitar and pj_dest is not None:
                            self._inserir_item_pj(pj_dest, item, oid)
                        elif not aceitar and ofr.get("origemTipo") == "jogador" and ofr.get("remetentePjId"):
                            pj_rem = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == ofr.get("remetentePjId")), None)
                            if pj_rem is not None:
                                self._inserir_item_pj(pj_rem, item, f"{oid}-devolvido")
                        txt_log = f"{jog['nome']} aceitou \"{item.get('nome', 'Item')}\"." if aceitar else f"{jog['nome']} deixou \"{item.get('nome', 'Item')}\" para trás."
                        self._add_log("item", jog["nome"], txt_log, destaque=aceitar)
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                return

            if tipo == "PATCH" and self.campanha is not None:
                if cli.role == "gm":
                    if aplicar_patch_mestre(self.campanha, msg):
                        salvar_campanha_disco(self.campanha)
                        self._retransmitir_patch(msg, "")
                elif cli.role == "player":
                    jog = self.jogadores.get(cli.player_id)
                    if not jog:
                        return
                    ok, motivo = validar_escrita_jogador(msg, self.campanha, jog.get("pjVinculadoId", ""))
                    if not ok:
                        cli.enviar_json({"tipo": "ERROR", "mensagem": motivo})
                        return
                    # Interceptação de governança (anti-abuso) em edições de personagem
                    if msg.get("entidade") == "personagem":
                        pj_ant = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == msg.get("id")), None)
                        if pj_ant:
                            inter, pj_perm, sols = self._avaliar_governanca(pj_ant, msg, jog)
                            if inter:
                                pjs = self.campanha["personagens"]
                                i_pj = next(i for i, p in enumerate(pjs) if p.get("id") == pj_ant["id"])
                                pjs[i_pj] = pj_perm
                                self.campanha.setdefault("filaAprovacoes", []).extend(sols)
                                cli.enviar_json({"tipo": "NOTICE", "mensagem": f"{len(sols)} alteração(ões) enviada(s) para aprovação do Mestre."})
                                salvar_campanha_disco(self.campanha)
                                self._sync_todos()
                                return
                    if mesclar_patch_seguro_jogador(self.campanha, msg):
                        salvar_campanha_disco(self.campanha)
                        if self.gm_client and self.gm_client.aberto:
                            self.gm_client.enviar_json(msg)
                        self._retransmitir_patch(msg, cli.player_id)

    def desconectar(self, cli):
        with self.lock:
            if cli is self.gm_client:
                self.gm_client = None
            elif cli.player_id in self.jogadores and self.jogadores[cli.player_id].get("client") is cli:
                self.jogadores[cli.player_id]["client"] = None
                self._notificar_gm()
            elif cli.player_id in self.sala_espera and self.sala_espera[cli.player_id].get("client") is cli:
                self.sala_espera.pop(cli.player_id, None)
                self._notificar_gm()


def responder_http(conn, status, status_text, content_type, body):
    hdr = (
        f"HTTP/1.1 {status} {status_text}\r\n"
        f"Content-Type: {content_type}\r\n"
        f"Content-Length: {len(body)}\r\n"
        "Cache-Control: no-store\r\n"
        "Connection: close\r\n\r\n"
    ).encode("ascii")
    conn.sendall(hdr + body)


def atender_conexao(conn, addr, estado, allow_stop, stop_event):
    try:
        conn.settimeout(10.0)
        buf = bytearray()
        while b"\r\n\r\n" not in buf:
            chunk = conn.recv(4096)
            if not chunk:
                return
            buf.extend(chunk)
            if len(buf) > 65536:
                return

        cab_bytes, resto = bytes(buf).split(b"\r\n\r\n", 1)
        linhas = cab_bytes.decode("iso-8859-1").split("\r\n")
        if not linhas:
            return
        partes = linhas[0].split(" ")
        raw_target = partes[1] if len(partes) >= 2 else "/"
        headers = {}
        for ln in linhas[1:]:
            if ":" in ln:
                k, v = ln.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        pathname = urllib.parse.unquote(raw_target.split("?", 1)[0])

        # WebSocket Upgrade
        if headers.get("upgrade", "").lower() == "websocket" and pathname == "/ws":
            key = headers.get("sec-websocket-key")
            if not key:
                return
            accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode("ascii")).digest()).decode("ascii")
            resp = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode("ascii")
            conn.sendall(resp)
            conn.settimeout(None)
            cli = WsClient(conn)
            try:
                frag = bytearray()
                opcode_frag = 0
                while cli.aberto:
                    opcode, payload, fin = ler_frame_ws(conn)
                    if opcode is None:
                        break
                    if opcode == 0x08:  # close
                        break
                    if opcode == 0x09:  # ping -> pong
                        with cli.lock:
                            conn.sendall(struct.pack("!BB", 0x8A, len(payload)) + payload)
                        continue
                    if opcode == 0x0A:  # pong
                        continue
                    if opcode in (0x01, 0x00):
                        if opcode == 0x01:
                            frag = bytearray(payload)
                            opcode_frag = 0x01
                        else:
                            frag.extend(payload)
                        if fin and opcode_frag == 0x01:
                            texto = frag.decode("utf-8", errors="replace")
                            frag.clear()
                            opcode_frag = 0
                            estado.processar(cli, texto)
            finally:
                cli.aberto = False
                estado.desconectar(cli)
            return

        # Endpoints auxiliares HTTP
        if pathname == "/__lan_info":
            ips = detectar_ips_locais()
            url_jog = f"http://{ips[0]}:{estado.port}/?entrar=lan" if ips else f"http://localhost:{estado.port}/?entrar=lan"
            body = json.dumps({
                "ativo": True,
                "modo": "lan-ws",
                "engine": "python-rfc6455",
                "ips": ips,
                "port": estado.port,
                "urlJogadores": url_jog,
                "temCampanhaSalva": estado.campanha is not None,
            }, ensure_ascii=False).encode("utf-8")
            responder_http(conn, 200, "OK", "application/json; charset=utf-8", body)
            return

        if pathname == "/api/itens-imagens":
            itens_dir = ROOT_DIR / "assets" / "imagens" / "itens"
            exts_ok = {".png", ".webp", ".jpg", ".jpeg", ".gif", ".svg"}

            def normalizar_chave_img(s):
                import unicodedata
                txt = unicodedata.normalize("NFD", str(s or ""))
                txt = "".join(ch for ch in txt if unicodedata.category(ch) != "Mn").lower()
                txt = txt.replace("+", "-pos")
                txt = re.sub(r"(\w)-(\s|$)", r"\1-neg\2", txt)
                txt = re.sub(r"[^a-z0-9/]+", "-", txt)
                txt = re.sub(r"-+", "-", txt).replace("/-", "/").replace("-/", "/").strip("-")
                return txt

            arquivos = {}
            total_arquivos = 0
            if itens_dir.exists():
                for fp in sorted(itens_dir.rglob("*")):
                    if not fp.is_file() or fp.suffix.lower() not in exts_ok:
                        continue
                    total_arquivos += 1
                    rel_parts = fp.relative_to(itens_dir).parts
                    url_rel = "assets/imagens/itens/" + "/".join(rel_parts)
                    base = fp.stem
                    rel_sub = "/".join(rel_parts[:-1])
                    chave_slug = normalizar_chave_img(base)
                    import unicodedata
                    chave_limpa = re.sub(
                        r"\s+", " ",
                        "".join(ch for ch in unicodedata.normalize("NFD", base) if unicodedata.category(ch) != "Mn").lower()
                    ).strip()
                    if rel_sub:
                        sub_norm = normalizar_chave_img(rel_sub)
                        if chave_slug:
                            arquivos[f"{sub_norm}/{chave_slug}"] = url_rel
                        if chave_limpa:
                            arquivos[f"{sub_norm}/{chave_limpa}"] = url_rel
                    if chave_slug and chave_slug not in arquivos:
                        arquivos[chave_slug] = url_rel
                    if chave_limpa and chave_limpa not in arquivos:
                        arquivos[chave_limpa] = url_rel

            body = json.dumps({"ok": True, "total": total_arquivos, "arquivos": arquivos}, ensure_ascii=False).encode("utf-8")
            responder_http(conn, 200, "OK", "application/json; charset=utf-8", body)
            return

        if allow_stop and pathname == "/__stop" and addr[0] in ("127.0.0.1", "::1"):
            responder_http(conn, 200, "OK", "text/plain; charset=utf-8", b"stopping")
            stop_event.set()
            return

        # Arquivos estáticos
        rel = "index.html" if pathname == "/" else pathname.lstrip("/")
        full_path = (ROOT_DIR / rel).resolve()
        if not str(full_path).startswith(str(ROOT_DIR)) or str(full_path).startswith(str(STORAGE_DIR)):
            responder_http(conn, 403, "Forbidden", "text/plain; charset=utf-8", "Acesso negado.".encode("utf-8"))
            return
        if not full_path.is_file():
            responder_http(conn, 404, "Not Found", "text/plain; charset=utf-8", "Arquivo não encontrado.".encode("utf-8"))
            return
        ext = full_path.suffix.lower()
        ct = MIME_TYPES.get(ext) or mimetypes.guess_type(str(full_path))[0] or "application/octet-stream"
        responder_http(conn, 200, "OK", ct, full_path.read_bytes())
    except OSError:
        pass
    finally:
        try:
            conn.close()
        except OSError:
            pass


def iniciar_servidor(port=3000, abrir_navegador=True, allow_stop=False, stop_event=None):
    estado = EstadoSalaLAN(port)
    ev = stop_event or threading.Event()
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        srv.bind(("0.0.0.0", port))
    except OSError as exc:
        print(f"[TWD RPG] A porta {port} já está em uso (o servidor pode já estar aberto em outra janela).", flush=True)
        print(f"Detalhe: {exc}", flush=True)
        if abrir_navegador:
            try:
                webbrowser.open(f"http://localhost:{port}/")
            except Exception:
                pass
        return
    srv.listen(64)
    srv.settimeout(0.5)

    ips = detectar_ips_locais()
    print("==========================================================", flush=True)
    print("  THE WALKING DEAD UNIVERSE RPG — SERVIDOR LAN (PYTHON)", flush=True)
    print("==========================================================", flush=True)
    print(f"  Mestre (este PC): http://localhost:{port}/", flush=True)
    for ip in ips:
        print(f"  Jogadores (Wi-Fi): http://{ip}:{port}/?entrar=lan", flush=True)
    print(f"  Persistência: {STORAGE_FILE}", flush=True)
    print("==========================================================", flush=True)

    if abrir_navegador:
        try:
            webbrowser.open(f"http://localhost:{port}/")
        except Exception:
            pass

    try:
        while not ev.is_set():
            try:
                conn, addr = srv.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            t = threading.Thread(target=atender_conexao, args=(conn, addr, estado, allow_stop, ev), daemon=True)
            t.start()
    finally:
        srv.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Servidor Local LAN TWD RPG (HTTP + WebSocket)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 3000)))
    parser.add_argument("--storage", type=str, default="")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--allow-stop", action="store_true")
    args = parser.parse_args()
    if args.storage:
        STORAGE_FILE = Path(args.storage).resolve()
        STORAGE_DIR = STORAGE_FILE.parent
    iniciar_servidor(port=args.port, abrir_navegador=not args.no_browser, allow_stop=args.allow_stop)
