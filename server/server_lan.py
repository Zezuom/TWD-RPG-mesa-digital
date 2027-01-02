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
import secrets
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
BACKUPS_DIR = STORAGE_DIR / "backups"
UPLOADS_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_CATEGORIAS = ("cenarios", "pnjs", "audio", "itens")
UPLOAD_MIMES_IMAGEM = {
    "image/webp": ".webp",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
}
UPLOAD_MIMES_AUDIO = {
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/ogg": ".ogg",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/webm": ".webm",
    "audio/aac": ".aac",
    "audio/flac": ".flac",
    "audio/opus": ".ogg",
}
EXTENSOES_IMAGEM = {".webp", ".jpg", ".jpeg", ".png", ".gif"}
EXTENSOES_AUDIO = {".mp3", ".ogg", ".wav", ".m4a", ".webm", ".aac", ".flac", ".opus"}
GM_UPLOAD_TOKEN = secrets.token_hex(24)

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
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".opus": "audio/ogg",
}


def garantir_diretorios_uploads():
    for cat in UPLOAD_CATEGORIAS:
        (UPLOADS_DIR / cat).mkdir(parents=True, exist_ok=True)


garantir_diretorios_uploads()


def coletar_urls_uploads_referenciados(camp):
    refs = set()
    rx = re.compile(r"/uploads/(cenarios|pnjs|audio|itens)/([a-zA-Z0-9._-]+)")
    visitados = set()

    def _visitar(val):
        if isinstance(val, str):
            for m in rx.finditer(val):
                refs.add(f"/uploads/{m.group(1)}/{m.group(2)}")
            return
        if not isinstance(val, (dict, list)):
            return
        oid = id(val)
        if oid in visitados:
            return
        visitados.add(oid)
        if isinstance(val, list):
            for it in val:
                _visitar(it)
        else:
            for v in val.values():
                _visitar(v)

    if camp:
        _visitar(camp)
    return refs


def listar_arquivos_orfaos_uploads(camp):
    refs = coletar_urls_uploads_referenciados(camp)
    orfaos = []
    for cat in UPLOAD_CATEGORIAS:
        d = UPLOADS_DIR / cat
        if not d.exists():
            continue
        for fp in sorted(d.iterdir()):
            if not fp.is_file() or fp.name == ".gitkeep":
                continue
            url = f"/uploads/{cat}/{fp.name}"
            if url not in refs:
                try:
                    tam = fp.stat().st_size
                except OSError:
                    tam = 0
                orfaos.append({"categoria": cat, "arquivo": fp.name, "url": url, "path": fp, "tamanho": tam})
    return orfaos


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
    clone.pop("quadroTatico", None)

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

    if isinstance(clone.get("encontrosEmCena"), list):
        clone["encontrosEmCena"] = [
            e for e in clone["encontrosEmCena"]
            if isinstance(e, dict) and e.get("visibilidade") != "mestre"
        ]

    if isinstance(clone.get("cenariosSetores"), dict):
        cen_limpos = {}
        for chave, lista in clone["cenariosSetores"].items():
            if not isinstance(lista, list):
                continue
            vis = []
            for c in lista:
                if not isinstance(c, dict) or c.get("visibilidade") == "mestre":
                    continue
                cc = copy.deepcopy(c)
                if isinstance(cc.get("pinos"), list):
                    cc["pinos"] = [p for p in cc["pinos"] if isinstance(p, dict) and p.get("visibilidade") != "mestre"]
                vis.append(cc)
            if vis:
                cen_limpos[chave] = vis
        clone["cenariosSetores"] = cen_limpos

    sp = clone.get("spotlight")
    if isinstance(sp, dict) and sp.get("ativo"):
        dest = sp.get("destinatarios") or "todos"
        if dest != "todos" and (not pj_id or dest != pj_id):
            clone["spotlight"] = {"ativo": False, "id": "", "tipo": "cenario", "titulo": "", "subtitulo": "", "imagemUrl": "", "clima": "limpo", "pinos": [], "destinatarios": "todos", "atualizadoEm": 0}

    anot_pnjs = clone.get("anotacoesPnjs")
    if isinstance(anot_pnjs, dict):
        anot_limpo = {}
        for pnj_id, mapa_notas in anot_pnjs.items():
            if not isinstance(mapa_notas, dict):
                continue
            filtrado = {
                k: v for k, v in mapa_notas.items()
                if isinstance(v, dict) and ((pj_id and v.get("pjId") == pj_id) or (player_id and v.get("playerId") == player_id))
            }
            if filtrado:
                anot_limpo[pnj_id] = filtrado
        clone["anotacoesPnjs"] = anot_limpo

    via = clone.get("viagens")
    if isinstance(via, dict):
        if isinstance(via.get("expedicaoAtual"), list) and ids_ocultos:
            via["expedicaoAtual"] = [eid for eid in via["expedicaoAtual"] if eid not in ids_ocultos]

        nv = via.get("nevoaGuerra")
        if isinstance(nv, dict) and nv.get("ativa"):
            setores_rev = nv.get("setoresRevelados") if isinstance(nv.get("setoresRevelados"), dict) else {}
            comps = nv.get("compartilhamentosAtivos") if isinstance(nv.get("compartilhamentosAtivos"), list) else []
            peds = nv.get("pedidosCompartilhamento") if isinstance(nv.get("pedidosCompartilhamento"), list) else []

            def _pj_tem_mapa(pj_obj, mapa_id):
                if not isinstance(pj_obj, dict):
                    return False
                itens = list(pj_obj.get("equipamentos") or []) + list(pj_obj.get("armas") or []) + list(pj_obj.get("armaduras") or [])
                customs = ((estado.get("catalogoPersonalizado") or {}).get("itensAdicionados") or [])
                for it in itens:
                    if not isinstance(it, dict):
                        continue
                    nome = str(it.get("nome") or "").strip().lower()
                    if not nome:
                        continue
                    revela = it.get("revelaMapa") or ""
                    if not revela:
                        for c_it in customs:
                            if isinstance(c_it, dict) and str(c_it.get("nome") or "").strip().lower() == nome:
                                revela = c_it.get("revelaMapa") or ""
                                break
                    if revela == "todos" or revela == mapa_id:
                        return True
                    if "mapa" in nome:
                        if mapa_id == "georgia" and ("georgia" in nome or "geórgia" in nome):
                            return True
                        if mapa_id == "virginia" and ("virginia" in nome or "virgínia" in nome):
                            return True
                        if "georgia" not in nome and "geórgia" not in nome and "virginia" not in nome and "virgínia" not in nome:
                            return True
                return False

            pj_atual = next((p for p in (estado.get("personagens") or []) if isinstance(p, dict) and p.get("id") == pj_id), None)

            def _tem_acesso_mapa(mapa_id):
                if pj_atual and _pj_tem_mapa(pj_atual, mapa_id):
                    return True
                if nv.get("mapaNaBase") and pj_atual and not pj_atual.get("statusExpedicao"):
                    return True
                for c in comps:
                    if not isinstance(c, dict):
                        continue
                    if c.get("paraPjId") == pj_id and c.get("mapa") in (mapa_id, "todos"):
                        return True
                return False

            acesso_v = _tem_acesso_mapa("virginia")
            acesso_g = _tem_acesso_mapa("georgia")
            rev_v = set(setores_rev.get("virginia") or []) if acesso_v else set()
            rev_g = set(setores_rev.get("georgia") or []) if acesso_g else set()
            via["nevoaGuerra"] = {
                "ativa": True,
                "modoCompartilhamento": nv.get("modoCompartilhamento") or "aprovacao",
                "mapaNaBase": bool(nv.get("mapaNaBase")),
                "setoresRevelados": {"virginia": sorted(rev_v), "georgia": sorted(rev_g)},
                "compartilhamentosAtivos": [c for c in comps if isinstance(c, dict) and pj_id and (c.get("dePjId") == pj_id or c.get("paraPjId") == pj_id)],
                "pedidosCompartilhamento": [p for p in peds if isinstance(p, dict) and pj_id and (p.get("dePjId") == pj_id or p.get("paraPjId") == pj_id)],
            }
            if isinstance(via.get("marcadoresMapa"), list):
                via["marcadoresMapa"] = [
                    {**m, "visibilidade": "todos"}
                    for m in via["marcadoresMapa"]
                    if isinstance(m, dict) and m.get("visibilidade") != "mestre"
                    and str(m.get("coordenada") or "").upper() in (rev_g if m.get("mapa") == "georgia" else rev_v)
                ]
            if isinstance(via.get("registros"), list):
                limpos = []
                for r in via["registros"]:
                    if not isinstance(r, dict) or r.get("visibilidade") == "mestre":
                        continue
                    setor_r = str(r.get("coordenada") or "").upper()
                    if setor_r not in (rev_g if r.get("mapa") == "georgia" else rev_v):
                        continue
                    rc = {**r, "visibilidade": "todos"}
                    if rc.get("comentarioSecretoVisibilidade") != "todos":
                        for c in CAMPOS_SECRETOS_REGISTRO:
                            rc.pop(c, None)
                        rc["comentarioSecretoVisibilidade"] = "mestre"
                    limpos.append(rc)
                via["registros"] = limpos
        else:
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
        self.telas = set()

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
        if self.telas and self.campanha:
            limpo_t = sanitizar_patch_para_jogador(patch, self.campanha, "", "__display__")
            if limpo_t is not None:
                for tcli in list(self.telas):
                    if tcli and tcli.aberto:
                        tcli.enviar_json(limpo_t)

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
        if self.telas and self.campanha:
            payload_t = sanitizar_estado_para_jogador(self.campanha, "", "__display__")
            for tcli in list(self.telas):
                if tcli and tcli.aberto:
                    tcli.enviar_json({"tipo": "FULL_SYNC", "campanha": payload_t, "timestamp": int(time.time() * 1000)})

    def _inserir_item_pj(self, pj, item, oferta_id="", qtd_override=None):
        if not isinstance(pj, dict) or not isinstance(item, dict):
            return False
        nome = str(item.get("nome") or "").strip()
        if not nome:
            return False
        armas = pj.setdefault("armas", [])
        armaduras = pj.setdefault("armaduras", [])
        equips = pj.setdefault("equipamentos", [])
        veiculos = pj.setdefault("veiculos", [])
        oid = str(oferta_id or item.get("_ofertaId") or "")
        if oid:
            for lst in (armas, armaduras, equips, veiculos):
                if any(isinstance(x, dict) and (x.get("_ofertaId") == oid or str(x.get("_ofertaId") or "").startswith(oid + "#")) for x in lst):
                    return True

        def _colocar(lista, novo):
            idx_v = next((i for i, r in enumerate(lista) if not isinstance(r, dict) or not str(r.get("nome") or "").strip()), -1)
            if idx_v >= 0:
                lista[idx_v] = novo
            else:
                lista.append(novo)

        try:
            qtd = max(1, int(qtd_override if qtd_override is not None else (item.get("quantidade") or 1)))
        except Exception:
            qtd = 1

        esp = str(item.get("espacos") if item.get("espacos") not in (None, "") else "1")
        t = item.get("tipo") or "equipamento"
        if t == "veiculo" or item.get("subcategoria") == "Veículos" or item.get("categoria") == "veiculo":
            for i in range(qtd):
                oid_i = (f"{oid}#{i}" if qtd > 1 else oid) if oid else ""
                novo = {
                    "id": f"inv-{int(time.time()*1000)}-{secrets.token_hex(2)}",
                    "nome": nome,
                    "bonus": str(item.get("bonus") or ""),
                    "espacos": esp,
                    "observacoes": str(item.get("observacoes") or ""),
                }
                if oid_i:
                    novo["_ofertaId"] = oid_i
                veiculos.append(novo)
        elif t == "arma":
            for i in range(qtd):
                oid_i = (f"{oid}#{i}" if qtd > 1 else oid) if oid else ""
                try:
                    mun = max(0, int(item.get("municao") or 0))
                except Exception:
                    mun = 0
                novo = {
                    "id": f"inv-{int(time.time()*1000)}-{secrets.token_hex(2)}",
                    "nome": nome,
                    "dano": str(item.get("dano") or ""),
                    "bonus": str(item.get("bonus") or ""),
                    "alcance": str(item.get("alcance") or ""),
                    "espacos": esp,
                    "municao": mun,
                }
                if oid_i:
                    novo["_ofertaId"] = oid_i
                _colocar(armas, novo)
        elif t == "armadura":
            for i in range(qtd):
                oid_i = (f"{oid}#{i}" if qtd > 1 else oid) if oid else ""
                novo = {
                    "id": f"inv-{int(time.time()*1000)}-{secrets.token_hex(2)}",
                    "nome": nome,
                    "protecao": str(item.get("protecao") or ""),
                    "penalidade": str(item.get("penalidade") if item.get("penalidade") not in (None, "") else "0"),
                    "espacos": esp,
                }
                if oid_i:
                    novo["_ofertaId"] = oid_i
                _colocar(armaduras, novo)
        else:
            norm_nome = nome.lower()
            bonus_l = str(item.get("bonus") or "").strip()
            try:
                esp_num = float(esp.replace(",", "."))
            except Exception:
                esp_num = 0.0
            existente = None
            for x in equips:
                if not isinstance(x, dict) or not str(x.get("nome") or "").strip():
                    continue
                try:
                    x_esp = float(str(x.get("espacos") or "0").replace(",", "."))
                except Exception:
                    x_esp = 0.0
                if str(x.get("nome") or "").strip().lower() == norm_nome and str(x.get("bonus") or "").strip() == bonus_l and abs(x_esp - esp_num) < 0.0001:
                    existente = x
                    break
            if existente is not None:
                existente["id"] = existente.get("id") or f"inv-{int(time.time()*1000)}-{secrets.token_hex(2)}"
                existente["quantidade"] = max(1, int(existente.get("quantidade") or 1)) + qtd
                if oid:
                    existente["_ofertaId"] = oid
            else:
                novo = {
                    "id": f"inv-{int(time.time()*1000)}-{secrets.token_hex(2)}",
                    "origem": str(item.get("origem") or ""),
                    "nome": nome,
                    "bonus": str(item.get("bonus") or ""),
                    "espacos": esp,
                    "quantidade": qtd,
                }
                if oid:
                    novo["_ofertaId"] = oid
                _colocar(equips, novo)
        pj["atualizadoEm"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        return True

    def _transmitir_todos(self, obj):
        if self.gm_client and self.gm_client.aberto:
            self.gm_client.enviar_json(obj)
        for jog in list(self.jogadores.values()):
            c = jog.get("client")
            if c and c.aberto:
                c.enviar_json(obj)
        for tcli in list(self.telas):
            if tcli and tcli.aberto:
                tcli.enviar_json(obj)

    def _calcular_timer(self, agora_ms=None):
        if not self.campanha:
            return None
        t = self.campanha.get("timerProporcional")
        if not isinstance(t, dict) or not t.get("ativo"):
            return None
        if agora_ms is None:
            agora_ms = int(time.time() * 1000)
        dur = max(1.0, float(t.get("duracaoRealSegundos") or 600))
        if t.get("pausado"):
            dec = max(0.0, float(t.get("tempoDecorridoBaseSeg") or 0))
        else:
            dec = max(0.0, float(t.get("tempoDecorridoBaseSeg") or 0) + (agora_ms - float(t.get("retomadoEmMs") or agora_ms)) / 1000.0)
        prog = max(0.0, min(1.0, dec / dur))
        rest = max(0.0, dur - dec)
        tot_ini = (max(1, int(t.get("diaInicial") or 1)) - 1) * 1440 + int(t.get("minutoInicial") or 0)
        tot_alvo = (max(1, int(t.get("diaAlvo") or 1)) - 1) * 1440 + int(t.get("minutoAlvo") or 0)
        tot_atual = round(tot_ini + (tot_alvo - tot_ini) * prog)
        return {"decorrido": dec, "progresso": prog, "restante": rest, "novoDia": max(1, (tot_atual // 1440) + 1), "novoMin": ((tot_atual % 1440) + 1440) % 1440}

    def _avancar_lesoes(self, delta_min):
        if not self.campanha or delta_min <= 0:
            return [], False
        alterados = []
        concluiu = False
        for pj in (self.campanha.get("personagens") or []):
            if not isinstance(pj, dict):
                continue
            lista = (pj.get("vida") or {}).get("lesoesAtivas")
            if not isinstance(lista, list) or not lista:
                continue
            mudou = False
            nome_pj = (pj.get("identificacao") or {}).get("nome") or "PJ"
            for les in lista:
                if not isinstance(les, dict) or les.get("morteImediata"):
                    continue
                if les.get("letal") and not les.get("estabilizada"):
                    lim_str = str(les.get("limite") or "")
                    base_lim = les.get("minutosLimiteRestantes")
                    if base_lim is None:
                        base_lim = 10 if re.search(r"minuto", lim_str, re.I) else (240 if re.search(r"hora", lim_str, re.I) else (2880 if re.search(r"dia", lim_str, re.I) else 0))
                    base_lim = float(base_lim or 0)
                    if base_lim <= 0:
                        continue
                    antes_lim = base_lim
                    les["minutosLimiteRestantes"] = max(0, base_lim - delta_min)
                    if les["minutosLimiteRestantes"] != antes_lim:
                        mudou = True
                    limiar = 5 if re.search(r"minuto", lim_str, re.I) else 60
                    if 0 < les["minutosLimiteRestantes"] <= limiar and not les.get("alertaFatalEmitido"):
                        les["alertaFatalEmitido"] = True
                        mudou = True
                        concluiu = True
                        self._add_log("vida", "Sistema", f"ALERTA FATAL: {nome_pj} precisa estabilizar \"{les.get('nome')}\" imediatamente!", True)
                    if antes_lim > 0 and les["minutosLimiteRestantes"] == 0:
                        pj.setdefault("vida", {})["morto"] = True
                        mudou = True
                        concluiu = True
                        self._add_log("vida", "Sistema", f"ÓBITO: {nome_pj} morreu por \"{les.get('nome')}\" (prazo fatal esgotado)!", True)
                    continue
                rest_r = float(les.get("minutosRestantes") or 0)
                if rest_r <= 0:
                    continue
                les["minutosRestantes"] = max(0, rest_r - delta_min)
                if les["minutosRestantes"] != rest_r:
                    mudou = True
                if rest_r > 0 and les["minutosRestantes"] == 0:
                    concluiu = True
                    self._add_log("vida", "Sistema", f"Lesão \"{les.get('nome')}\" de {nome_pj} completou o tempo de recuperação!", True)
            if mudou:
                alterados.append(pj)
        return alterados, concluiu

    def _avancar_projetos(self, dias):
        concluidos = []
        if not self.campanha or dias <= 0:
            return concluidos
        for pr in ((self.campanha.get("refugio") or {}).get("projetosAtuais") or []):
            if not isinstance(pr, dict):
                continue
            antes = int(pr.get("diasRestantes") or 0)
            pr["diasRestantes"] = max(0, antes - dias)
            if antes > 0 and pr["diasRestantes"] == 0:
                concluidos.append(pr.get("nome") or "Projeto sem nome")
        return concluidos

    def tick_timer(self):
        with self.lock:
            if not self.campanha:
                return
            t = self.campanha.get("timerProporcional")
            if not isinstance(t, dict) or not t.get("ativo") or t.get("pausado"):
                return
            calc = self._calcular_timer()
            if not calc:
                return
            dia_ant = max(1, int(self.campanha.get("diaAtual") or 1))
            min_ant = max(0, min(1439, int(self.campanha.get("horaMinutos") or 480)))
            delta_min = max(0, ((calc["novoDia"] - 1) * 1440 + calc["novoMin"]) - ((dia_ant - 1) * 1440 + min_ant))
            concluidos = self._avancar_projetos(calc["novoDia"] - dia_ant) if calc["novoDia"] > dia_ant else []
            self.campanha["diaAtual"] = calc["novoDia"]
            self.campanha["horaMinutos"] = calc["novoMin"]
            t["restanteRealSegundos"] = int(-(-calc["restante"] // 1))
            alterados, concl_les = self._avancar_lesoes(delta_min) if delta_min > 0 else ([], False)

            if calc["restante"] <= 0:
                t["ativo"] = False
                t["pausado"] = False
                t["restanteRealSegundos"] = 0
                t["concluidoEm"] = int(time.time() * 1000)
                dia_f = max(1, int(t.get("diaAlvo") or dia_ant))
                min_f = max(0, min(1439, int(t.get("minutoAlvo") or 0)))
                delta_f = max(0, ((dia_f - 1) * 1440 + min_f) - ((self.campanha["diaAtual"] - 1) * 1440 + self.campanha["horaMinutos"]))
                if dia_f > self.campanha["diaAtual"]:
                    concluidos.extend(self._avancar_projetos(dia_f - self.campanha["diaAtual"]))
                self.campanha["diaAtual"] = dia_f
                self.campanha["horaMinutos"] = min_f
                if delta_f > 0:
                    self._avancar_lesoes(delta_f)
                self._add_log("timer", "Sistema", f"Timer finalizado: \"{t.get('tituloEvento') or 'Evento'}\" (Dia {dia_f} - {min_f//60:02d}:{min_f%60:02d})", True)
                salvar_campanha_disco(self.campanha)
                self._transmitir_todos({
                    "tipo": "TIMER_FINISHED",
                    "tituloEvento": t.get("tituloEvento") or "Evento",
                    "diaAtual": dia_f,
                    "horaMinutos": min_f,
                    "tocarAlertaSonoro": t.get("tocarAlertaSonoro", True) is not False,
                    "alertaSomId": str(t.get("alertaSomId") or "bipe"),
                    "projetosProntos": concluidos,
                    "timerProporcional": t,
                })
                self._sync_todos()
                return

            if alterados:
                ts = int(time.time() * 1000)
                for pj in alterados:
                    p = {"tipo": "PATCH", "entidade": "personagem", "id": pj.get("id", ""), "caminho": "vida", "valor": pj.get("vida"), "timestamp": ts}
                    if self.gm_client and self.gm_client.aberto:
                        self.gm_client.enviar_json(p)
                    self._retransmitir_patch(p, "")
                if concl_les:
                    salvar_campanha_disco(self.campanha)
            if calc["novoDia"] > dia_ant:
                salvar_campanha_disco(self.campanha)
            self._transmitir_todos({
                "tipo": "TIMER_TICK",
                "diaAtual": self.campanha["diaAtual"],
                "horaMinutos": self.campanha["horaMinutos"],
                "timerProporcional": t,
                "cruzouMeiaNoite": calc["novoDia"] > dia_ant,
                "projetosProntos": concluidos,
            })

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
            ant_ativas = (pj_ant.get("vida") or {}).get("lesoesAtivas") or []
            nov_ativas = (proposto.get("vida") or {}).get("lesoesAtivas") or []
            removeu_ativa = isinstance(ant_ativas, list) and isinstance(nov_ativas, list) and len(nov_ativas) < len(ant_ativas)
            if (al and nl != al and len(nl) < len(al)) or removeu_ativa:
                sols.append({
                    **base,
                    "id": f"apr-{int(time.time()*1000)}-l",
                    "categoria": "curaLesoes",
                    "resumo": f"Cura/remoção de Lesão Crítica em {pj_nome}",
                    "caminho": "vida.lesoesAtivas" if removeu_ativa else "vida.lesoes",
                    "valorAntigo": ant_ativas if removeu_ativa else al,
                    "valorNovo": nov_ativas if removeu_ativa else nl,
                })
                if removeu_ativa:
                    permitido.setdefault("vida", {})["lesoesAtivas"] = copy.deepcopy(ant_ativas)
                else:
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
            if tipo == "DISPLAY_HELLO":
                cli.role = "display"
                cli.player_id = "__display__"
                self.telas.add(cli)
                cli.enviar_json({
                    "tipo": "FULL_SYNC",
                    "campanha": sanitizar_estado_para_jogador(self.campanha, "", "__display__") if self.campanha else None,
                    "timestamp": int(time.time() * 1000),
                })
                return

            if cli.role == "display":
                return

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
                    "gmUploadToken": GM_UPLOAD_TOKEN,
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

            if tipo in ("TIMER_START", "TIMER_PAUSE", "TIMER_RESUME", "TIMER_ADD_TIME", "TIMER_CANCEL") and cli.role == "gm" and self.campanha is not None:
                agora = int(time.time() * 1000)
                if tipo == "TIMER_START":
                    d_ini = max(1, int(msg.get("diaInicial") or self.campanha.get("diaAtual") or 1))
                    m_ini = max(0, min(1439, int(msg.get("minutoInicial") if msg.get("minutoInicial") is not None else (self.campanha.get("horaMinutos") or 480))))
                    d_alvo = max(1, int(msg.get("diaAlvo") or d_ini))
                    m_alvo = max(0, min(1439, int(msg.get("minutoAlvo") or 0)))
                    if ((d_alvo - 1) * 1440 + m_alvo) <= ((d_ini - 1) * 1440 + m_ini):
                        d_alvo = d_ini + 1
                    dur = max(1, int(msg.get("duracaoRealSegundos") or 600))
                    self.campanha["diaAtual"] = d_ini
                    self.campanha["horaMinutos"] = m_ini
                    self.campanha["timerProporcional"] = {
                        "ativo": True,
                        "pausado": False,
                        "tituloEvento": str(msg.get("tituloEvento") or "Contagem Regressiva").strip()[:80],
                        "duracaoRealSegundos": dur,
                        "restanteRealSegundos": dur,
                        "diaInicial": d_ini,
                        "minutoInicial": m_ini,
                        "diaAlvo": d_alvo,
                        "minutoAlvo": m_alvo,
                        "tempoDecorridoBaseSeg": 0,
                        "retomadoEmMs": agora,
                        "tocarAlertaSonoro": msg.get("tocarAlertaSonoro", True) is not False,
                        "alertaSomId": str(msg.get("alertaSomId") or "bipe"),
                        "concluidoEm": 0,
                    }
                elif tipo == "TIMER_PAUSE" and (self.campanha.get("timerProporcional") or {}).get("ativo"):
                    calc = self._calcular_timer(agora)
                    t_cur = self.campanha["timerProporcional"]
                    if calc:
                        dia_a = max(1, int(self.campanha.get("diaAtual") or 1))
                        min_a = max(0, min(1439, int(self.campanha.get("horaMinutos") or 480)))
                        delta_m = max(0, ((calc["novoDia"] - 1) * 1440 + calc["novoMin"]) - ((dia_a - 1) * 1440 + min_a))
                        t_cur["tempoDecorridoBaseSeg"] = calc["decorrido"]
                        t_cur["restanteRealSegundos"] = int(-(-calc["restante"] // 1))
                        self.campanha["diaAtual"] = calc["novoDia"]
                        self.campanha["horaMinutos"] = calc["novoMin"]
                        if delta_m > 0:
                            self._avancar_lesoes(delta_m)
                    t_cur["pausado"] = True
                elif tipo == "TIMER_RESUME" and (self.campanha.get("timerProporcional") or {}).get("ativo"):
                    t_cur = self.campanha["timerProporcional"]
                    t_cur["pausado"] = False
                    t_cur["retomadoEmMs"] = agora
                elif tipo == "TIMER_ADD_TIME" and (self.campanha.get("timerProporcional") or {}).get("ativo"):
                    extra = max(1, int(msg.get("segundos") or 60))
                    t_cur = self.campanha["timerProporcional"]
                    calc = self._calcular_timer(agora)
                    if calc:
                        dia_a = max(1, int(self.campanha.get("diaAtual") or 1))
                        min_a = max(0, min(1439, int(self.campanha.get("horaMinutos") or 480)))
                        delta_m = max(0, ((calc["novoDia"] - 1) * 1440 + calc["novoMin"]) - ((dia_a - 1) * 1440 + min_a))
                        t_cur["diaInicial"] = calc["novoDia"]
                        t_cur["minutoInicial"] = calc["novoMin"]
                        self.campanha["diaAtual"] = calc["novoDia"]
                        self.campanha["horaMinutos"] = calc["novoMin"]
                        t_cur["duracaoRealSegundos"] = max(1, calc["restante"] + extra)
                        t_cur["restanteRealSegundos"] = int(-(-t_cur["duracaoRealSegundos"] // 1))
                        t_cur["tempoDecorridoBaseSeg"] = 0
                        t_cur["retomadoEmMs"] = agora
                        if delta_m > 0:
                            self._avancar_lesoes(delta_m)
                    else:
                        t_cur["duracaoRealSegundos"] = max(1, float(t_cur.get("duracaoRealSegundos") or 60) + extra)
                        t_cur["restanteRealSegundos"] = int(-(-(float(t_cur.get("restanteRealSegundos") or 0) + extra) // 1))
                elif tipo == "TIMER_CANCEL":
                    t_cur = self.campanha.get("timerProporcional")
                    if isinstance(t_cur, dict):
                        t_cur["ativo"] = False
                        t_cur["pausado"] = False
                        t_cur["restanteRealSegundos"] = 0
                salvar_campanha_disco(self.campanha)
                self._transmitir_todos({
                    "tipo": "TIMER_TICK",
                    "diaAtual": self.campanha.get("diaAtual", 1),
                    "horaMinutos": self.campanha.get("horaMinutos", 480),
                    "timerProporcional": self.campanha.get("timerProporcional"),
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
                        if not pj_alvo:
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": "Vincule um personagem válido antes de retirar itens do Refúgio."})
                        elif not item_obj or max(0, int(item_obj.get("quantidade") or 0)) <= 0:
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": f"\"{item_nome}\" já foi retirado por outro jogador ou não está mais disponível no Refúgio."})
                        else:
                            origem = dict(item_obj.get("dadosOrigem") or {"tipo": "equipamento", "nome": item_obj.get("nome") or item_nome, "bonus": "", "espacos": "1"})
                            origem.pop("id", None)
                            origem.pop("_ofertaId", None)
                            atual_q = max(0, int(item_obj.get("quantidade") or 1))
                            qtd_ef = min(qtd, atual_q)
                            self._inserir_item_pj(pj_alvo, origem, f"ret-{int(time.time()*1000)}-{secrets.token_hex(2)}", qtd_ef)
                            if qtd_ef >= atual_q:
                                self.campanha["refugio"]["itensRefugio"] = [it for it in ref_itens if it.get("id") != item_id]
                            else:
                                item_obj["quantidade"] = atual_q - qtd_ef
                            suf = f" ({qtd_ef}x)" if qtd_ef > 1 else ""
                            self._add_log("item", jog["nome"], f"{jog['nome']} retirou \"{item_obj.get('nome') or item_nome}\"{suf} do estoque do Refúgio.")
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": f"\"{item_obj.get('nome') or item_nome}\"{suf} transferido para sua ficha!"})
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
                elif acao == "SIGNAL_TOGGLE":
                    sinais = self.campanha.setdefault("sinalizadoresMesa", {})
                    t_sig = "duvida" if dados.get("tipo") == "duvida" else "agir"
                    pj_v = str(jog.get("pjVinculadoId") or "")
                    chave = jog["playerId"] or pj_v or jog["nome"]
                    atual_s = sinais.get(chave)
                    if isinstance(atual_s, dict) and atual_s.get("tipo") == t_sig:
                        sinais.pop(chave, None)
                    else:
                        pj_obj = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == pj_v), None)
                        sinais[chave] = {
                            "playerId": jog["playerId"],
                            "pjId": pj_v,
                            "nome": jog["nome"],
                            "pjNome": ((pj_obj or {}).get("identificacao") or {}).get("nome") or jog["nome"],
                            "tipo": t_sig,
                            "ts": int(time.time() * 1000),
                        }
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "ROLL_REQUEST_SUBMIT":
                    req_id = str(dados.get("requestId") or "")
                    req = next((r for r in (self.campanha.get("solicitacoesTeste") or []) if isinstance(r, dict) and r.get("id") == req_id), None)
                    if req is not None:
                        alvo_pj = str(jog.get("pjVinculadoId") or dados.get("pjId") or "")
                        resps = req.setdefault("respostas", {})
                        suc = max(0, int(dados.get("sucessos") or 0))
                        err = max(0, int(dados.get("errantes") or 0))
                        resps[alvo_pj] = {
                            "pjId": alvo_pj,
                            "jogadorNome": jog["nome"],
                            "modo": "fisico" if dados.get("modo") == "fisico" else "digital",
                            "sucessos": suc,
                            "errantes": err,
                            "forcada": bool(dados.get("forcada")),
                            "ajudantes": list(dados.get("ajudantes") or []) if isinstance(dados.get("ajudantes"), list) else [],
                            "ts": int(time.time() * 1000),
                        }
                        self._add_log("rolagem", jog["nome"], f"[Teste Solicitado] {jog['nome']} — {req.get('titulo') or 'Teste'}: {suc} sucesso(s)" + (f" • {err} Errante(s)!" if err > 0 else ""), True)
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Resultado do teste enviado ao Mestre!"})
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                elif acao == "ROLL_ASSIST_OPEN":
                    ativas = self.campanha.setdefault("rolagensAtivas", [])
                    rid = str(dados.get("id") or f"rol-{int(time.time()*1000)}")
                    pj_v = str(jog.get("pjVinculadoId") or dados.get("pjId") or "")
                    ativas[:] = [r for r in ativas if isinstance(r, dict) and r.get("id") != rid and r.get("pjId") != pj_v]
                    ativas.append({"id": rid, "pjId": pj_v, "playerId": jog["playerId"], "pjNome": str(dados.get("pjNome") or jog["nome"]), "titulo": str(dados.get("titulo") or "Teste"), "ajudantes": [], "criadoEm": int(time.time() * 1000)})
                    if len(ativas) > 10:
                        del ativas[:-10]
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "ROLL_ASSIST_ADD":
                    rid = str(dados.get("rolagemId") or "")
                    rol = next((r for r in (self.campanha.get("rolagensAtivas") or []) if isinstance(r, dict) and r.get("id") == rid), None)
                    if rol is not None:
                        aj = rol.setdefault("ajudantes", [])
                        pj_v = str(jog.get("pjVinculadoId") or "")
                        pj_obj = next((p for p in (self.campanha.get("personagens") or []) if p.get("id") == pj_v), None)
                        nome_aj = ((pj_obj or {}).get("identificacao") or {}).get("nome") or jog["nome"]
                        ja = any((jog["playerId"] and a.get("playerId") == jog["playerId"]) or (pj_v and a.get("pjId") == pj_v) for a in aj if isinstance(a, dict))
                        if not ja and (not pj_v or rol.get("pjId") != pj_v):
                            aj.append({"playerId": jog["playerId"], "pjId": pj_v, "nome": nome_aj})
                            self._add_log("ajuda", jog["nome"], f"{nome_aj} prestou Ação de Ajuda (+1 dado) para {rol.get('pjNome')} em \"{rol.get('titulo')}\".", True)
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": f"Você está ajudando {rol.get('pjNome')} (+1 dado)!"})
                            salvar_campanha_disco(self.campanha)
                            self._sync_todos()
                elif acao == "ROLL_ASSIST_CLOSE":
                    rid = str(dados.get("rolagemId") or "")
                    self.campanha["rolagensAtivas"] = [r for r in (self.campanha.get("rolagensAtivas") or []) if isinstance(r, dict) and r.get("id") != rid]
                    salvar_campanha_disco(self.campanha)
                    self._sync_todos()
                elif acao == "ANCHOR_SCENE_USE":
                    pj_v = str(jog.get("pjVinculadoId") or dados.get("pjId") or "")
                    pj_alvo = next((p for p in (self.campanha.get("personagens") or []) if isinstance(p, dict) and p.get("id") == pj_v), None)
                    if not pj_alvo or pj_alvo.get("visibilidade") == "mestre":
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Personagem indisponível."})
                    elif pj_alvo.get("ancoraUsadaSessao"):
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Cena de Âncora já foi usada nesta sessão."})
                    else:
                        pj_alvo["ancoraUsadaSessao"] = True
                        rec = pj_alvo.setdefault("recursos", {"estresse": 0, "experiencia": 0})
                        rec["estresse"] = max(0, int(rec.get("estresse") or 0) - 1)
                        nome_pj = (pj_alvo.get("identificacao") or {}).get("nome") or jog["nome"]
                        self._add_log("ancora", jog["nome"], f"{nome_pj} usou Cena de Âncora e aliviou 1 Estresse.", True)
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Cena de Âncora usada! Estresse aliviado em 1."})
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                elif acao == "MURAL_UPDATE":
                    campo = dados.get("campo")
                    if campo in ("planosExpedicao", "prioridadesColeta", "notasFaccoes"):
                        mural = self.campanha.setdefault("muralGrupo", {"planosExpedicao": "", "prioridadesColeta": "", "notasFaccoes": "", "atualizadoPor": "", "atualizadoEm": 0})
                        mural[campo] = str(dados.get("valor") or "")[:6000]
                        mural["atualizadoPor"] = jog["nome"]
                        mural["atualizadoEm"] = int(time.time() * 1000)
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                elif acao == "PNJ_NOTE_SAVE":
                    pnj_id = str(dados.get("pnjId") or "").strip()
                    if pnj_id:
                        pj_v = str(jog.get("pjVinculadoId") or "")
                        chave = jog["playerId"] or pj_v or jog["nome"]
                        self.campanha.setdefault("anotacoesPnjs", {}).setdefault(pnj_id, {})[chave] = {
                            "playerId": jog["playerId"],
                            "pjId": pj_v,
                            "nome": jog["nome"],
                            "texto": str(dados.get("texto") or "")[:2000],
                            "atualizadoEm": int(time.time() * 1000),
                        }
                        salvar_campanha_disco(self.campanha)
                        self._sync_todos()
                elif acao == "MAP_SHARE_REQUEST":
                    nv = (self.campanha.get("viagens") or {}).get("nevoaGuerra")
                    if not isinstance(nv, dict) or not nv.get("ativa"):
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "A Névoa de Guerra não está ativa."})
                    else:
                        de_id = str(jog.get("pjVinculadoId") or dados.get("dePjId") or "")
                        para_id = str(dados.get("paraPjId") or "")
                        mapa = "georgia" if dados.get("mapa") == "georgia" else ("todos" if dados.get("mapa") == "todos" else "virginia")
                        pjs = self.campanha.get("personagens") or []
                        de_pj = next((p for p in pjs if isinstance(p, dict) and p.get("id") == de_id), None)
                        para_pj = next((p for p in pjs if isinstance(p, dict) and p.get("id") == para_id), None)
                        if not de_pj or not para_pj or de_id == para_id:
                            cli.enviar_json({"tipo": "NOTICE", "mensagem": "Selecione outro personagem válido para mostrar o mapa."})
                        else:
                            de_nome = (de_pj.get("identificacao") or {}).get("nome") or jog["nome"]
                            para_nome = (para_pj.get("identificacao") or {}).get("nome") or "Aliado"
                            if nv.get("modoCompartilhamento") == "mestre":
                                cli.enviar_json({"tipo": "NOTICE", "mensagem": "O Mestre está controlando a visão do mapa manualmente nesta cena."})
                            elif nv.get("modoCompartilhamento") == "proximidade":
                                comps = nv.setdefault("compartilhamentosAtivos", [])
                                if not any(c.get("dePjId") == de_id and c.get("paraPjId") == para_id and c.get("mapa") in (mapa, "todos") for c in comps if isinstance(c, dict)):
                                    comps.append({"id": f"mcomp-{int(time.time()*1000)}", "dePjId": de_id, "deNome": de_nome, "paraPjId": para_id, "paraNome": para_nome, "mapa": mapa, "origem": "jogador", "criadoEm": int(time.time() * 1000)})
                                    self._add_log("viagem", jog["nome"], f"{de_nome} mostrou o mapa para {para_nome}.", True)
                                cli.enviar_json({"tipo": "NOTICE", "mensagem": f"Mapa compartilhado com {para_nome}!"})
                                salvar_campanha_disco(self.campanha)
                                self._sync_todos()
                            else:
                                peds = nv.setdefault("pedidosCompartilhamento", [])
                                if not any(p.get("dePjId") == de_id and p.get("paraPjId") == para_id and p.get("mapa") == mapa for p in peds if isinstance(p, dict)):
                                    peds.append({"id": f"mped-{int(time.time()*1000)}", "dePjId": de_id, "deNome": de_nome, "paraPjId": para_id, "paraNome": para_nome, "mapa": mapa, "ts": int(time.time() * 1000)})
                                cli.enviar_json({"tipo": "NOTICE", "mensagem": f"Pedido enviado ao Mestre para mostrar o mapa a {para_nome}."})
                                salvar_campanha_disco(self.campanha)
                                self._sync_todos()
                elif acao == "MAP_SHARE_REVOKE":
                    nv = (self.campanha.get("viagens") or {}).get("nevoaGuerra")
                    if isinstance(nv, dict):
                        cid = str(dados.get("id") or "")
                        pj_v = str(jog.get("pjVinculadoId") or "")
                        if cid:
                            nv["compartilhamentosAtivos"] = [c for c in (nv.get("compartilhamentosAtivos") or []) if isinstance(c, dict) and c.get("id") != cid]
                            nv["pedidosCompartilhamento"] = [p for p in (nv.get("pedidosCompartilhamento") or []) if isinstance(p, dict) and p.get("id") != cid]
                        elif pj_v:
                            nv["compartilhamentosAtivos"] = [c for c in (nv.get("compartilhamentosAtivos") or []) if isinstance(c, dict) and c.get("dePjId") != pj_v and c.get("paraPjId") != pj_v]
                            nv["pedidosCompartilhamento"] = [p for p in (nv.get("pedidosCompartilhamento") or []) if isinstance(p, dict) and p.get("dePjId") != pj_v]
                        cli.enviar_json({"tipo": "NOTICE", "mensagem": "Compartilhamento de mapa encerrado."})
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
            if cli in self.telas:
                self.telas.discard(cli)
                return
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

        cab_bytes, body_inicio = bytes(buf).split(b"\r\n\r\n", 1)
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

        if pathname == "/api/autosave" and method == "POST":
            eh_local = addr[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")
            if not eh_local and headers.get("x-twd-gm-token", "") != GM_UPLOAD_TOKEN:
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Apenas o Mestre pode salvar."}).encode("utf-8"))
                return
            clen = int(headers.get("content-length") or 0)
            body_raw = b""
            if clen > 0:
                if clen > 15 * 1024 * 1024:
                    responder_http(conn, 413, "Payload Too Large", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Payload excede 15 MB."}).encode("utf-8"))
                    return
                # Já podemos ter lido parte no cabeçalho
                body_raw = body_inicio
                while len(body_raw) < clen:
                    chunk = conn.recv(min(65536, clen - len(body_raw)))
                    if not chunk:
                        break
                    body_raw += chunk
            try:
                obj = json.loads(body_raw.decode("utf-8"))
                if not isinstance(obj, dict) or "refugio" not in obj or "viagens" not in obj:
                    raise ValueError("Campanha inválida")
                with estado.lock:
                    estado.campanha = obj
                    salvar_campanha_disco(obj)
                responder_http(conn, 200, "OK", "application/json; charset=utf-8", json.dumps({"ok": True}).encode("utf-8"))
            except Exception as exc:
                responder_http(conn, 400, "Bad Request", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": str(exc)}).encode("utf-8"))
            return

        if pathname == "/api/reset" and method == "POST":
            eh_local = addr[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")
            if not eh_local and headers.get("x-twd-gm-token", "") != GM_UPLOAD_TOKEN:
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Apenas o Mestre pode resetar."}).encode("utf-8"))
                return
            try:
                if STORAGE_FILE.exists():
                    STORAGE_FILE.unlink()
                if BACKUPS_DIR.exists():
                    for bp in BACKUPS_DIR.glob("*.json"):
                        try:
                            bp.unlink()
                        except OSError:
                            pass
                for cat in UPLOAD_CATEGORIAS:
                    d = UPLOADS_DIR / cat
                    if not d.exists():
                        continue
                    for fp in d.iterdir():
                        if fp.is_file() and fp.name != ".gitkeep":
                            try:
                                fp.unlink()
                            except OSError:
                                pass
                with estado.lock:
                    estado.campanha = None
                responder_http(conn, 200, "OK", "application/json; charset=utf-8", json.dumps({"ok": True}).encode("utf-8"))
            except Exception as exc:
                responder_http(conn, 500, "Internal Server Error", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": str(exc)}).encode("utf-8"))
            return

        if pathname == "/api/upload" and method == "POST":
            eh_local = addr[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")
            if not eh_local and headers.get("x-twd-gm-token", "") != GM_UPLOAD_TOKEN:
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Apenas o Mestre pode enviar mídias."}).encode("utf-8"))
                return
            qs = urllib.parse.parse_qs(parsed.query)
            cat = str((qs.get("categoria") or [""])[0]).lower()
            if cat not in UPLOAD_CATEGORIAS:
                responder_http(conn, 400, "Bad Request", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Categoria de upload inválida."}).encode("utf-8"))
                return
            eh_audio = cat == "audio"
            limite = 20 * 1024 * 1024 if eh_audio else 10 * 1024 * 1024
            clen = int(headers.get("content-length") or 0)
            if clen <= 0 or clen > limite:
                responder_http(conn, 413 if clen > limite else 400, "Error", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Tamanho inválido."}).encode("utf-8"))
                return
            mime_raw = str(headers.get("content-type") or "").split(";")[0].strip().lower()
            nome_orig = re.sub(r"[^a-zA-Z0-9._-]", "-", str((qs.get("nome") or ["arquivo"])[0]))
            ext_orig = Path(nome_orig).suffix.lower()
            ext = (UPLOAD_MIMES_AUDIO.get(mime_raw) if eh_audio else UPLOAD_MIMES_IMAGEM.get(mime_raw)) or ""
            if not ext:
                if eh_audio and ext_orig in EXTENSOES_AUDIO:
                    ext = ext_orig
                elif not eh_audio and ext_orig in EXTENSOES_IMAGEM:
                    ext = ext_orig
            if not ext:
                responder_http(conn, 415, "Unsupported Media Type", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Formato não suportado."}).encode("utf-8"))
                return
            body_raw = body_inicio
            while len(body_raw) < clen:
                chunk = conn.recv(min(65536, clen - len(body_raw)))
                if not chunk:
                    break
                body_raw += chunk
            base_slug = re.sub(r"[^a-z0-9-]+", "-", Path(nome_orig).stem.lower()).strip("-")[:48] or "midia"
            nome_final = f"{base_slug}-{int(time.time()*1000)}{ext}"
            garantir_diretorios_uploads()
            dest = (UPLOADS_DIR / cat / nome_final).resolve()
            if not str(dest).startswith(str(UPLOADS_DIR.resolve())):
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Caminho inválido."}).encode("utf-8"))
                return
            dest.write_bytes(body_raw)
            responder_http(conn, 200, "OK", "application/json; charset=utf-8", json.dumps({"ok": True, "url": f"/uploads/{cat}/{nome_final}", "nome": nome_final, "tamanho": len(body_raw)}).encode("utf-8"))
            return

        if pathname == "/api/uploads/orfaos" and method == "GET":
            eh_local = addr[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")
            if not eh_local and headers.get("x-twd-gm-token", "") != GM_UPLOAD_TOKEN:
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Acesso negado."}).encode("utf-8"))
                return
            camp = estado.campanha or carregar_campanha_disco()
            if not camp:
                responder_http(conn, 400, "Bad Request", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Nenhuma campanha carregada."}).encode("utf-8"))
                return
            orfaos = listar_arquivos_orfaos_uploads(camp)
            bytes_total = sum(o["tamanho"] for o in orfaos)
            payload = {"ok": True, "total": len(orfaos), "bytesTotal": bytes_total, "arquivos": [{k: o[k] for k in ("categoria", "arquivo", "url", "tamanho")} for o in orfaos]}
            responder_http(conn, 200, "OK", "application/json; charset=utf-8", json.dumps(payload, ensure_ascii=False).encode("utf-8"))
            return

        if pathname == "/api/uploads/limpar-orfaos" and method == "POST":
            eh_local = addr[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")
            if not eh_local and headers.get("x-twd-gm-token", "") != GM_UPLOAD_TOKEN:
                responder_http(conn, 403, "Forbidden", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Acesso negado."}).encode("utf-8"))
                return
            camp = estado.campanha or carregar_campanha_disco()
            if not camp:
                responder_http(conn, 400, "Bad Request", "application/json; charset=utf-8", json.dumps({"ok": False, "erro": "Nenhuma campanha carregada."}).encode("utf-8"))
                return
            orfaos = listar_arquivos_orfaos_uploads(camp)
            removidos = []
            liberados = 0
            for o in orfaos:
                if o["arquivo"] == ".gitkeep":
                    continue
                try:
                    o["path"].unlink()
                    removidos.append(o["url"])
                    liberados += o["tamanho"]
                except OSError:
                    pass
            responder_http(conn, 200, "OK", "application/json; charset=utf-8", json.dumps({"ok": True, "totalRemovidos": len(removidos), "bytesLiberados": liberados, "removidos": removidos}).encode("utf-8"))
            return

        if pathname.startswith("/uploads/"):
            m_up = re.match(r"^/uploads/(cenarios|pnjs|audio|itens)/([a-zA-Z0-9._-]+)$", pathname)
            if not m_up:
                responder_http(conn, 403, "Forbidden", "text/plain; charset=utf-8", b"Acesso negado.")
                return
            arq_up = (UPLOADS_DIR / m_up.group(1) / m_up.group(2)).resolve()
            if not str(arq_up).startswith(str(UPLOADS_DIR.resolve())) or not arq_up.is_file():
                responder_http(conn, 404, "Not Found", "text/plain; charset=utf-8", b"Midia nao encontrada.")
                return
            ext_up = arq_up.suffix.lower()
            ct_up = MIME_TYPES.get(ext_up) or mimetypes.guess_type(str(arq_up))[0] or "application/octet-stream"
            responder_http(conn, 200, "OK", ct_up, arq_up.read_bytes())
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
        rel = "index.html" if pathname == "/" else ("tela.html" if pathname == "/tela" else pathname.lstrip("/"))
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

    def _loop_timer():
        while not ev.is_set():
            ev.wait(1.0)
            if ev.is_set():
                break
            try:
                estado.tick_timer()
            except Exception:
                pass

    t_timer = threading.Thread(target=_loop_timer, daemon=True)
    t_timer.start()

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
