param(
    [int]$Port = 3000
)

$ErrorActionPreference = "Stop"
$Root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))

# Se Node.js ou Python 3 estiverem disponiveis, prefere eles (com suporte completo WebSocket + Sala de Espera)
if (Get-Command node -ErrorAction SilentlyContinue) {
    Start-Process "http://localhost:$Port/"
    & node (Join-Path $Root "server\server.js")
    exit $LASTEXITCODE
}

$ipsLocais = @()
try {
    $ipsLocais = @(
        [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
        Where-Object {
            $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
            -not $_.IPAddressToString.StartsWith("127.") -and
            -not $_.IPAddressToString.StartsWith("169.254.")
        } |
        ForEach-Object { $_.IPAddressToString } |
        Select-Object -Unique
    )
} catch {
    $ipsLocais = @()
}

# Fallback HTTP + WebSocket RFC 6455 em C# (.NET Framework embutido no Windows)
$csharp = @"
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

public class TwdLanWsServer {
    private readonly string _root;
    private readonly string _storageFile;
    private readonly int _port;
    private readonly string[] _ips;
    private TcpListener _listener;
    private readonly object _stateLock = new object();
    private readonly JavaScriptSerializer _json = new JavaScriptSerializer() { MaxJsonLength = 64 * 1024 * 1024 };

    private Dictionary<string, object> _campanha;
    private WsConn _gmConn;
    private readonly Dictionary<string, PendingPlayer> _espera = new Dictionary<string, PendingPlayer>();
    private readonly Dictionary<string, ApprovedPlayer> _jogadores = new Dictionary<string, ApprovedPlayer>();

    private static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".js", "application/javascript; charset=utf-8" }, { ".json", "application/json; charset=utf-8" },
        { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" },
        { ".webp", "image/webp" }, { ".svg", "image/svg+xml" }, { ".ico", "image/x-icon" }
    };

    class WsConn {
        public TcpClient Client; public NetworkStream Stream; public bool Open = true;
        public string Role = "lobby"; public string PlayerId = "";
        private readonly object _wLock = new object();
        public void SendText(string txt) {
            if (!Open) return;
            var data = Encoding.UTF8.GetBytes(txt);
            var ms = new MemoryStream();
            ms.WriteByte(0x81);
            if (data.Length < 126) { ms.WriteByte((byte)data.Length); }
            else if (data.Length < 65536) { ms.WriteByte(126); ms.WriteByte((byte)(data.Length >> 8)); ms.WriteByte((byte)(data.Length & 0xFF)); }
            else {
                ms.WriteByte(127);
                long l = data.Length;
                for (int i = 7; i >= 0; i--) ms.WriteByte((byte)((l >> (i * 8)) & 0xFF));
            }
            ms.Write(data, 0, data.Length);
            var frame = ms.ToArray();
            lock (_wLock) { try { Stream.Write(frame, 0, frame.Length); Stream.Flush(); } catch { Open = false; } }
        }
        public void Close() { Open = false; try { Client.Close(); } catch { } }
    }
    class PendingPlayer { public string PlayerId, Nome, PjSolicitadoId; public long SolicitadoEm; public WsConn Conn; }
    class ApprovedPlayer { public string PlayerId, Nome, PjVinculadoId; public WsConn Conn; }

    public TwdLanWsServer(string root, int port, string[] ips) {
        _root = Path.GetFullPath(root);
        _port = port;
        _ips = ips ?? new string[0];
        _storageFile = Path.Combine(_root, "server", "storage", "campanha.json");
        LoadDisk();
    }

    private void LoadDisk() {
        try {
            if (File.Exists(_storageFile)) {
                var obj = _json.Deserialize<Dictionary<string, object>>(File.ReadAllText(_storageFile, Encoding.UTF8));
                if (obj != null && obj.ContainsKey("refugio") && obj.ContainsKey("viagens")) _campanha = obj;
            }
        } catch { }
    }
    private void SaveDisk() {
        if (_campanha == null) return;
        try {
            Directory.CreateDirectory(Path.GetDirectoryName(_storageFile));
            _campanha["atualizadoEm"] = DateTime.UtcNow.ToString("o");
            File.WriteAllText(_storageFile, _json.Serialize(_campanha), Encoding.UTF8);
        } catch { }
    }

    private string Str(Dictionary<string, object> d, string k) {
        object v; return (d != null && d.TryGetValue(k, out v) && v != null) ? v.ToString() : "";
    }
    private Dictionary<string, object> Dict(object o) { return o as Dictionary<string, object>; }
    private List<object> ListObj(object o) {
        if (o is List<object>) return (List<object>)o;
        if (o is object[]) return new List<object>((object[])o);
        return null;
    }
    private Dictionary<string, object> CloneDict(Dictionary<string, object> d) {
        if (d == null) return new Dictionary<string, object>();
        return _json.Deserialize<Dictionary<string, object>>(_json.Serialize(d)) ?? new Dictionary<string, object>();
    }

    private Dictionary<string, object> SanitizeState(Dictionary<string, object> src, string pjVinculadoId = "", string playerId = "") {
        if (src == null) return null;
        var clone = _json.Deserialize<Dictionary<string, object>>(_json.Serialize(src));
        clone.Remove("notasMestre");
        clone.Remove("filaAprovacoes");
        clone.Remove("refugiosExternos");

        var idsOcultos = new HashSet<string>();
        var pjsOrig = src.ContainsKey("personagens") ? ListObj(src["personagens"]) : null;
        if (pjsOrig != null) foreach (var pO in pjsOrig) {
            var pd = Dict(pO);
            if (pd != null && Str(pd, "visibilidade") == "mestre" && Str(pd, "id") != "") idsOcultos.Add(Str(pd, "id"));
        }

        var pjsLista = ListObj(clone.ContainsKey("personagens") ? clone["personagens"] : null);
        if (pjsLista != null) {
            var outPjs = new List<object>();
            foreach (var pO in pjsLista) {
                var p = Dict(pO);
                if (p != null && Str(p, "visibilidade") != "mestre") {
                    if (Str(p, "segredoPnjVisibilidade") != "todos") {
                        p.Remove("segredoPnj");
                        p["segredoPnjVisibilidade"] = "mestre";
                    }
                    p["vinculoRefugio"] = Str(p, "vinculoRefugio") == "principal" ? "principal" : "nenhum";
                    outPjs.Add(p);
                }
            }
            clone["personagens"] = outPjs;
        }
        var histLista = ListObj(clone.ContainsKey("historicoSessao") ? clone["historicoSessao"] : null);
        if (histLista != null) {
            var outH = new List<object>();
            foreach (var hO in histLista) {
                var h = Dict(hO);
                if (h != null && Str(h, "visibilidade") != "mestre") outH.Add(h);
            }
            clone["historicoSessao"] = outH;
        }
        var evtLista = ListObj(clone.ContainsKey("eventosNarrativos") ? clone["eventosNarrativos"] : null);
        if (evtLista != null) {
            var outE = new List<object>();
            foreach (var eO in evtLista) {
                var e = Dict(eO);
                if (e != null && Str(e, "visibilidade") != "mestre") outE.Add(e);
            }
            clone["eventosNarrativos"] = outE;
        }
        var handLista = ListObj(clone.ContainsKey("pistasHandouts") ? clone["pistasHandouts"] : null);
        if (handLista != null) {
            var outP = new List<object>();
            foreach (var hO in handLista) {
                var h = Dict(hO);
                if (h == null) continue;
                if (Str(h, "destinatarioTipo") == "todos" ||
                    (pjVinculadoId != "" && Str(h, "destinatarioPjId") == pjVinculadoId) ||
                    (playerId != "" && Str(h, "destinatarioPlayerId") == playerId)) {
                    outP.Add(h);
                }
            }
            clone["pistasHandouts"] = outP;
        }
        var susLista = ListObj(clone.ContainsKey("sussurros") ? clone["sussurros"] : null);
        if (susLista != null) {
            var outS = new List<object>();
            foreach (var sO in susLista) {
                var s = Dict(sO);
                if (s == null) continue;
                if ((playerId != "" && Str(s, "canalPlayerId") == playerId) ||
                    (pjVinculadoId != "" && Str(s, "canalPjId") == pjVinculadoId)) {
                    outS.Add(s);
                }
            }
            clone["sussurros"] = outS;
        }
        var ofrLista = ListObj(clone.ContainsKey("ofertasItensPendentes") ? clone["ofertasItensPendentes"] : null);
        if (ofrLista != null) {
            var outO = new List<object>();
            foreach (var oO in ofrLista) {
                var o = Dict(oO);
                if (o == null) continue;
                if ((pjVinculadoId != "" && (Str(o, "destinatarioPjId") == pjVinculadoId || Str(o, "remetentePjId") == pjVinculadoId)) ||
                    (playerId != "" && Str(o, "destinatarioPlayerId") == playerId)) {
                    outO.Add(o);
                }
            }
            clone["ofertasItensPendentes"] = outO;
        }
        var refObj = Dict(clone.ContainsKey("refugio") ? clone["refugio"] : null);
        if (refObj != null) {
            var itens = ListObj(refObj.ContainsKey("itensRefugio") ? refObj["itensRefugio"] : null);
            if (itens != null) {
                var outItens = new List<object>();
                foreach (var itO in itens) {
                    var it = Dict(itO);
                    if (it != null && Str(it, "visibilidade") != "mestre") { it["visibilidade"] = "todos"; outItens.Add(it); }
                }
                refObj["itensRefugio"] = outItens;
            }
            var pnjs = ListObj(refObj.ContainsKey("pnjs") ? refObj["pnjs"] : null);
            if (pnjs != null) {
                var outPnjs = new List<object>();
                foreach (var pO in pnjs) {
                    var p = Dict(pO);
                    if (p != null && Str(p, "visibilidade") != "mestre") {
                        string vr = Str(p, "vinculoRefugio");
                        if (!string.IsNullOrEmpty(vr) && vr != "principal") continue;
                        p["visibilidade"] = "todos";
                        p["vinculoRefugio"] = "principal";
                        if (Str(p, "segredosVisibilidade") != "todos") {
                            p.Remove("problemasSecretos"); p.Remove("motivacaoOculta"); p.Remove("historicoReal");
                            p["segredosVisibilidade"] = "mestre";
                        }
                        outPnjs.Add(p);
                    }
                }
                refObj["pnjs"] = outPnjs;
            }
        }
        var viaObj = Dict(clone.ContainsKey("viagens") ? clone["viagens"] : null);
        if (viaObj != null) {
            var mks = ListObj(viaObj.ContainsKey("marcadoresMapa") ? viaObj["marcadoresMapa"] : null);
            if (mks != null) {
                var outMks = new List<object>();
                foreach (var mO in mks) {
                    var m = Dict(mO);
                    if (m != null && Str(m, "visibilidade") != "mestre") { m["visibilidade"] = "todos"; outMks.Add(m); }
                }
                viaObj["marcadoresMapa"] = outMks;
            }
            var regs = ListObj(viaObj.ContainsKey("registros") ? viaObj["registros"] : null);
            if (regs != null) {
                var outRegs = new List<object>();
                foreach (var rO in regs) {
                    var r = Dict(rO);
                    if (r != null && Str(r, "visibilidade") != "mestre") {
                        r["visibilidade"] = "todos";
                        if (Str(r, "comentarioSecretoVisibilidade") != "todos") {
                            r.Remove("comentarioSecreto"); r["comentarioSecretoVisibilidade"] = "mestre";
                        }
                        outRegs.Add(r);
                    }
                }
                viaObj["registros"] = outRegs;
            }
        }
        return clone;
    }

    private void NotifyGm() {
        if (_gmConn == null || !_gmConn.Open) return;
        var w = new List<object>();
        foreach (var p in _espera.Values) w.Add(new Dictionary<string, object> { { "playerId", p.PlayerId }, { "nome", p.Nome }, { "pjSolicitadoId", p.PjSolicitadoId }, { "solicitadoEm", p.SolicitadoEm } });
        var j = new List<object>();
        foreach (var a in _jogadores.Values) j.Add(new Dictionary<string, object> { { "playerId", a.PlayerId }, { "nome", a.Nome }, { "pjVinculadoId", a.PjVinculadoId }, { "conectado", a.Conn != null && a.Conn.Open } });
        _gmConn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "WAITING_ROOM_UPDATE" }, { "salaEspera", w }, { "jogadores", j } }));
    }

    private bool SetPath(Dictionary<string, object> target, string path, object value) {
        var parts = path.Split(new[] { '.' }, StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0) return false;
        Dictionary<string, object> cur = target;
        for (int i = 0; i < parts.Length - 1; i++) {
            if (!cur.ContainsKey(parts[i]) || !(cur[parts[i]] is Dictionary<string, object>)) cur[parts[i]] = new Dictionary<string, object>();
            cur = (Dictionary<string, object>)cur[parts[i]];
        }
        cur[parts[parts.Length - 1]] = value;
        return true;
    }

    private object GetPath(Dictionary<string, object> target, string path) {
        object cur = target;
        foreach (var p in path.Split(new[] { '.' }, StringSplitOptions.RemoveEmptyEntries)) {
            var d = cur as Dictionary<string, object>;
            if (d == null || !d.ContainsKey(p)) return null;
            cur = d[p];
        }
        return cur;
    }

    private bool InsertItemInPj(Dictionary<string, object> pj, Dictionary<string, object> item, string ofertaId) {
        if (pj == null || item == null) return false;
        string nome = Str(item, "nome").Trim();
        if (string.IsNullOrEmpty(nome)) return false;
        string tipo = Str(item, "tipo"); if (string.IsNullOrEmpty(tipo)) tipo = "equipamento";
        string oid = string.IsNullOrEmpty(ofertaId) ? Str(item, "_ofertaId") : ofertaId;
        string esp = item.ContainsKey("espacos") && item["espacos"] != null && item["espacos"].ToString() != "" ? item["espacos"].ToString() : "1";

        string key = tipo == "arma" ? "armas" : (tipo == "armadura" ? "armaduras" : "equipamentos");
        var lista = pj.ContainsKey(key) ? (ListObj(pj[key]) ?? new List<object>()) : new List<object>();

        if (!string.IsNullOrEmpty(oid)) {
            foreach (var kChk in new[] { "armas", "armaduras", "equipamentos" }) {
                var lChk = pj.ContainsKey(kChk) ? ListObj(pj[kChk]) : null;
                if (lChk != null) foreach (var xO in lChk) { var xd = Dict(xO); if (xd != null && Str(xd, "_ofertaId") == oid) return true; }
            }
        }

        Dictionary<string, object> novo;
        if (tipo == "arma") {
            int mun = 0; int.TryParse(Str(item, "municao"), out mun); if (mun < 0) mun = 0;
            novo = new Dictionary<string, object> { { "nome", nome }, { "dano", Str(item, "dano") }, { "bonus", Str(item, "bonus") }, { "alcance", Str(item, "alcance") }, { "espacos", esp }, { "municao", mun } };
        } else if (tipo == "armadura") {
            string pen = item.ContainsKey("penalidade") && item["penalidade"] != null && item["penalidade"].ToString() != "" ? item["penalidade"].ToString() : "0";
            novo = new Dictionary<string, object> { { "nome", nome }, { "protecao", Str(item, "protecao") }, { "penalidade", pen }, { "espacos", esp } };
        } else {
            novo = new Dictionary<string, object> { { "origem", Str(item, "origem") }, { "nome", nome }, { "bonus", Str(item, "bonus") }, { "espacos", esp } };
        }
        if (!string.IsNullOrEmpty(oid)) novo["_ofertaId"] = oid;

        int idxVazio = lista.FindIndex(r => { var rd = Dict(r); return rd == null || string.IsNullOrWhiteSpace(Str(rd, "nome")); });
        if (idxVazio >= 0) lista[idxVazio] = novo; else lista.Add(novo);
        pj[key] = lista;
        pj["atualizadoEm"] = DateTime.UtcNow.ToString("o");
        return true;
    }

    private void SyncAll() {
        if (_campanha == null) return;
        if (_gmConn != null && _gmConn.Open)
            _gmConn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "FULL_SYNC" }, { "campanha", _campanha }, { "timestamp", DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() } }));
        foreach (var jog in _jogadores.Values) if (jog.Conn != null && jog.Conn.Open)
            jog.Conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "FULL_SYNC" }, { "pjVinculadoId", jog.PjVinculadoId }, { "campanha", SanitizeState(_campanha, jog.PjVinculadoId, jog.PlayerId) }, { "timestamp", DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() } }));
    }

    private void BroadcastPatch(Dictionary<string, object> patch, string excludePid) {
        string ent = Str(patch, "entidade");
        string cam = Str(patch, "caminho");
        if (ent == "notasMestre" || cam == "notasMestre" || cam.StartsWith("notasMestre.") ||
            ent == "filaAprovacoes" || cam == "filaAprovacoes" ||
            ent == "refugiosExternos" || cam == "refugiosExternos" || cam.StartsWith("refugiosExternos.")) return;
        foreach (var jog in _jogadores.Values) {
            if (jog.PlayerId == excludePid || jog.Conn == null || !jog.Conn.Open) continue;
            var clean = SanitizeState(_campanha, jog.PjVinculadoId, jog.PlayerId);
            var outP = _json.Deserialize<Dictionary<string, object>>(_json.Serialize(patch));
            if (ent == "personagem" && cam != "__DELETE__") {
                var pjs = _campanha != null && _campanha.ContainsKey("personagens") ? ListObj(_campanha["personagens"]) : null;
                var alvo = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == Str(patch, "id"))) : null;
                if (alvo != null && Str(alvo, "visibilidade") == "mestre") {
                    outP["caminho"] = "__DELETE__"; outP["valor"] = null;
                } else {
                    var vd = outP.ContainsKey("valor") ? Dict(outP["valor"]) : null;
                    if (vd != null && (cam == "*" || cam == "__ADD__")) {
                        if (Str(vd, "segredoPnjVisibilidade") != "todos") vd.Remove("segredoPnj");
                        vd["vinculoRefugio"] = Str(vd, "vinculoRefugio") == "principal" ? "principal" : "nenhum";
                    } else if (cam == "vinculoRefugio") {
                        outP["valor"] = Str(outP, "valor") == "principal" ? "principal" : "nenhum";
                    }
                }
            } else if (ent == "campanha") outP["valor"] = cam == "*" ? (object)clean : GetPath(clean, cam);
            else if (ent == "refugio" || ent == "viagens") {
                var sec = Dict(clean.ContainsKey(ent) ? clean[ent] : null);
                outP["valor"] = cam == "*" ? (object)sec : (sec != null ? GetPath(sec, cam) : null);
            }
            jog.Conn.SendText(_json.Serialize(outP));
        }
    }

    private bool IsBlankDefaultCampaign(Dictionary<string, object> c) {
        if (c == null) return true;
        var pjs = c.ContainsKey("personagens") ? ListObj(c["personagens"]) : null;
        if (pjs != null && pjs.Count > 0) return false;
        var refObj = c.ContainsKey("refugio") ? Dict(c["refugio"]) : null;
        var projs = refObj != null && refObj.ContainsKey("projetosAtuais") ? ListObj(refObj["projetosAtuais"]) : null;
        if (projs != null && projs.Count > 0) return false;
        var viaObj = c.ContainsKey("viagens") ? Dict(c["viagens"]) : null;
        var regs = viaObj != null && viaObj.ContainsKey("registros") ? ListObj(viaObj["registros"]) : null;
        if (regs != null && regs.Count > 0) return false;
        return true;
    }

    private List<object> MergeVisibleWithSecrets(List<object> existentes, List<object> recebidos, string[] camposSecretos, string flagSegredo, bool preservarExternos) {
        var antiga = existentes ?? new List<object>();
        var nova = recebidos ?? new List<object>();
        var ocultos = new List<object>();
        var idsOcultos = new HashSet<string>();
        var mapaAntigo = new Dictionary<string, Dictionary<string, object>>();
        foreach (var xO in antiga) {
            var x = Dict(xO);
            if (x == null) continue;
            string xId = Str(x, "id");
            if (!string.IsNullOrEmpty(xId)) mapaAntigo[xId] = x;
            string vr = Str(x, "vinculoRefugio");
            bool ehExt = preservarExternos && !string.IsNullOrEmpty(vr) && vr != "principal";
            if (Str(x, "visibilidade") == "mestre" || ehExt) {
                ocultos.Add(x);
                if (!string.IsNullOrEmpty(xId)) idsOcultos.Add(xId);
            }
        }
        var outList = new List<object>();
        foreach (var nO in nova) {
            var n = Dict(nO);
            if (n == null || Str(n, "visibilidade") == "mestre") continue;
            string nId = Str(n, "id");
            if (!string.IsNullOrEmpty(nId) && idsOcultos.Contains(nId)) continue;
            var copia = CloneDict(n);
            copia["visibilidade"] = "todos";
            Dictionary<string, object> antigo;
            if (!string.IsNullOrEmpty(nId) && mapaAntigo.TryGetValue(nId, out antigo) && camposSecretos != null && camposSecretos.Length > 0) {
                string segVis = Str(antigo, flagSegredo) == "todos" ? "todos" : "mestre";
                if (segVis == "mestre") {
                    foreach (var cs in camposSecretos) {
                        if (antigo.ContainsKey(cs)) copia[cs] = antigo[cs];
                    }
                    copia[flagSegredo] = "mestre";
                }
            }
            outList.Add(copia);
        }
        foreach (var o in ocultos) outList.Add(o);
        return outList;
    }

    private void ProcessMsg(WsConn conn, string text) {
        Dictionary<string, object> msg;
        try { msg = _json.Deserialize<Dictionary<string, object>>(text); } catch { return; }
        if (msg == null) return;
        string tipo = Str(msg, "tipo");
        string urlJog = _ips.Length > 0 ? "http://" + _ips[0] + ":" + _port + "/?entrar=lan" : "http://localhost:" + _port + "/?entrar=lan";

        lock (_stateLock) {
            if (tipo == "GM_AUTH") {
                conn.Role = "gm"; conn.PlayerId = "gm"; _gmConn = conn;
                bool tinhaDisco = _campanha != null;
                bool usouDisco = false;
                var env = Dict(msg.ContainsKey("campanha") ? msg["campanha"] : null);
                bool prefer = msg.ContainsKey("preferirDisco") && Convert.ToBoolean(msg["preferirDisco"]);
                if (prefer && _campanha != null) {
                    usouDisco = true;
                } else if (env != null) {
                    bool mesma = _campanha != null && !string.IsNullOrEmpty(Str(_campanha, "campanhaId")) && Str(_campanha, "campanhaId") == Str(env, "campanhaId");
                    string tsDisco = _campanha != null ? Str(_campanha, "atualizadoEm") : "";
                    string tsEnv = Str(env, "atualizadoEm");
                    bool discoMaisNovo = mesma && string.CompareOrdinal(tsDisco, tsEnv) > 0;
                    if (_campanha == null || (!IsBlankDefaultCampaign(env) && !discoMaisNovo)) {
                        _campanha = env; SaveDisk();
                    } else if (discoMaisNovo) {
                        usouDisco = true;
                    }
                }
                var w = new List<object>();
                foreach (var p in _espera.Values) w.Add(new Dictionary<string, object> { { "playerId", p.PlayerId }, { "nome", p.Nome }, { "pjSolicitadoId", p.PjSolicitadoId }, { "solicitadoEm", p.SolicitadoEm } });
                var j = new List<object>();
                foreach (var a in _jogadores.Values) j.Add(new Dictionary<string, object> { { "playerId", a.PlayerId }, { "nome", a.Nome }, { "pjVinculadoId", a.PjVinculadoId }, { "conectado", a.Conn != null && a.Conn.Open } });
                conn.SendText(_json.Serialize(new Dictionary<string, object> {
                    { "tipo", "GM_READY" }, { "ips", _ips }, { "port", _port }, { "urlJogadores", urlJog },
                    { "usouDisco", usouDisco || (tinhaDisco && (env == null || IsBlankDefaultCampaign(env))) },
                    { "campanha", _campanha }, { "salaEspera", w }, { "jogadores", j }
                }));
                return;
            }
            if (tipo == "LOBBY_HELLO") {
                string pid = Str(msg, "playerId");
                conn.PlayerId = pid;
                ApprovedPlayer jog;
                if (_jogadores.TryGetValue(pid, out jog)) {
                    jog.Conn = conn; conn.Role = "player";
                    conn.SendText(_json.Serialize(new Dictionary<string, object> {
                        { "tipo", "JOIN_APPROVED" }, { "playerId", pid }, { "nome", jog.Nome },
                        { "pjVinculadoId", jog.PjVinculadoId }, { "campanha", SanitizeState(_campanha, jog.PjVinculadoId, pid) }
                    }));
                    NotifyGm();
                    return;
                }
                var pjsOut = new List<object>();
                bool trancarPnjs = _campanha == null || !_campanha.ContainsKey("trancarSelecaoPnjs") || Convert.ToBoolean(_campanha["trancarSelecaoPnjs"]);
                var pjs = _campanha != null ? ListObj(_campanha.ContainsKey("personagens") ? _campanha["personagens"] : null) : null;
                if (pjs != null) foreach (var pO in pjs) {
                    var p = Dict(pO); if (p == null) continue;
                    if (Str(p, "visibilidade") == "mestre") continue;
                    if (p.ContainsKey("selecaoBloqueada") && Convert.ToBoolean(p["selecaoBloqueada"])) continue;
                    if (Str(p, "tipoPersonagem") == "pnj" && trancarPnjs) continue;
                    var idf = p.ContainsKey("identificacao") ? Dict(p["identificacao"]) : null;
                    pjsOut.Add(new Dictionary<string, object> { { "id", Str(p, "id") }, { "nome", Str(idf, "nome") }, { "arquetipo", Str(idf, "arquetipo") } });
                }
                conn.SendText(_json.Serialize(new Dictionary<string, object> {
                    { "tipo", "LOBBY_INFO" }, { "nomeCampanha", _campanha != null ? Str(_campanha, "nomeCampanha") : "Campanha TWD RPG" },
                    { "pjsDisponiveis", pjsOut }, { "aguardandoAprovacao", _espera.ContainsKey(pid) }
                }));
                return;
            }
            if (tipo == "JOIN_REQUEST") {
                string pid = Str(msg, "playerId"); string nome = Str(msg, "nome"); if (string.IsNullOrEmpty(nome)) nome = "Jogador";
                string pjSol = Str(msg, "pjSolicitadoId");
                bool forcar = msg.ContainsKey("forcarSalaEspera") && Convert.ToBoolean(msg["forcarSalaEspera"]);
                conn.PlayerId = pid;
                ApprovedPlayer jaAprov;
                if (_jogadores.TryGetValue(pid, out jaAprov)) {
                    if (!forcar && (!string.IsNullOrEmpty(jaAprov.PjVinculadoId) || string.IsNullOrEmpty(pjSol))) {
                        jaAprov.Conn = conn; jaAprov.Nome = nome; conn.Role = "player";
                        conn.SendText(_json.Serialize(new Dictionary<string, object> {
                            { "tipo", "JOIN_APPROVED" }, { "playerId", pid }, { "nome", jaAprov.Nome },
                            { "pjVinculadoId", jaAprov.PjVinculadoId }, { "campanha", SanitizeState(_campanha, jaAprov.PjVinculadoId, pid) }
                        }));
                        NotifyGm();
                        return;
                    }
                    _jogadores.Remove(pid);
                }
                _espera[pid] = new PendingPlayer { PlayerId = pid, Nome = nome, PjSolicitadoId = pjSol, SolicitadoEm = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), Conn = conn };
                conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "JOIN_WAITING" }, { "playerId", pid }, { "nome", nome } }));
                NotifyGm();
                return;
            }
            if (tipo == "GM_APPROVE" && conn.Role == "gm") {
                string pid = Str(msg, "playerId"); string pjId = Str(msg, "pjVinculadoId");
                var campEnv = Dict(msg.ContainsKey("campanha") ? msg["campanha"] : null);
                if (campEnv != null) { _campanha = campEnv; SaveDisk(); }
                PendingPlayer pend;
                if (!_espera.TryGetValue(pid, out pend)) return;
                _espera.Remove(pid);
                var reg = new ApprovedPlayer { PlayerId = pid, Nome = pend.Nome, PjVinculadoId = pjId, Conn = pend.Conn };
                _jogadores[pid] = reg;
                if (pend.Conn != null) {
                    pend.Conn.Role = "player"; pend.Conn.PlayerId = pid;
                    pend.Conn.SendText(_json.Serialize(new Dictionary<string, object> {
                        { "tipo", "JOIN_APPROVED" }, { "playerId", pid }, { "nome", reg.Nome },
                        { "pjVinculadoId", pjId }, { "campanha", SanitizeState(_campanha, pjId, pid) }
                    }));
                }
                NotifyGm();
                return;
            }
            if (tipo == "GM_SET_PJ" && conn.Role == "gm") {
                string pid = Str(msg, "playerId"); string pjId = Str(msg, "pjVinculadoId");
                var campEnv = Dict(msg.ContainsKey("campanha") ? msg["campanha"] : null);
                if (campEnv != null) { _campanha = campEnv; SaveDisk(); }
                ApprovedPlayer jog;
                if (_jogadores.TryGetValue(pid, out jog)) {
                    jog.PjVinculadoId = pjId;
                    if (jog.Conn != null && jog.Conn.Open) {
                        jog.Conn.SendText(_json.Serialize(new Dictionary<string, object> {
                            { "tipo", "FULL_SYNC" }, { "pjVinculadoId", pjId },
                            { "campanha", SanitizeState(_campanha, pjId, pid) },
                            { "timestamp", DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() }
                        }));
                    }
                    NotifyGm();
                }
                return;
            }
            if (tipo == "GM_REJECT" && conn.Role == "gm") {
                string pid = Str(msg, "playerId");
                PendingPlayer pend;
                if (_espera.TryGetValue(pid, out pend)) {
                    _espera.Remove(pid);
                    if (pend.Conn != null) pend.Conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "JOIN_REJECTED" }, { "motivo", "O Mestre recusou a entrada." } }));
                }
                NotifyGm();
                return;
            }
            if (tipo == "GM_KICK" && conn.Role == "gm") {
                string pid = Str(msg, "playerId");
                ApprovedPlayer jog;
                if (_jogadores.TryGetValue(pid, out jog)) {
                    _jogadores.Remove(pid);
                    if (jog.Conn != null) { jog.Conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "KICKED" }, { "motivo", "Desconectado pelo Mestre." } })); jog.Conn.Close(); }
                }
                NotifyGm();
                return;
            }
            if (tipo == "GM_FULL_SYNC" && conn.Role == "gm") {
                var c = Dict(msg.ContainsKey("campanha") ? msg["campanha"] : null);
                if (c != null) {
                    _campanha = c; SaveDisk();
                    SyncAll();
                }
                return;
            }
            if (tipo == "REQUEST_SYNC" && _campanha != null) {
                if (conn.Role == "gm") conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "FULL_SYNC" }, { "campanha", _campanha } }));
                else if (conn.Role == "player") {
                    ApprovedPlayer jog;
                    string pjIdReq = _jogadores.TryGetValue(conn.PlayerId, out jog) ? jog.PjVinculadoId : "";
                    conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "FULL_SYNC" }, { "pjVinculadoId", pjIdReq }, { "campanha", SanitizeState(_campanha, pjIdReq, conn.PlayerId) } }));
                }
                return;
            }
            if (tipo == "CLIENT_EVENT" && conn.Role == "player" && _campanha != null) {
                ApprovedPlayer jog;
                if (!_jogadores.TryGetValue(conn.PlayerId, out jog)) return;
                string acao = Str(msg, "acao");
                var dados = Dict(msg.ContainsKey("dados") ? msg["dados"] : null) ?? new Dictionary<string, object>();
                long nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                string hora = DateTime.Now.ToString("HH:mm");
                int diaAtual = _campanha.ContainsKey("diaAtual") ? Convert.ToInt32(_campanha["diaAtual"]) : 1;

                if (acao == "ROLL_LOG") {
                    var hist = _campanha.ContainsKey("historicoSessao") ? (ListObj(_campanha["historicoSessao"]) ?? new List<object>()) : new List<object>();
                    hist.Add(new Dictionary<string, object> {
                        { "id", "log-" + nowMs }, { "timestamp", nowMs }, { "hora", hora }, { "dia", diaAtual },
                        { "categoria", string.IsNullOrEmpty(Str(dados, "categoria")) ? "rolagem" : Str(dados, "categoria") },
                        { "autor", jog.Nome }, { "texto", Str(dados, "texto") },
                        { "destaque", dados.ContainsKey("destaque") && Convert.ToBoolean(dados["destaque"]) }, { "visibilidade", "todos" }
                    });
                    _campanha["historicoSessao"] = hist; SaveDisk(); SyncAll();
                } else if (acao == "WHISPER_SEND") {
                    string txt = Str(dados, "texto").Trim();
                    if (!string.IsNullOrEmpty(txt)) {
                        var sus = _campanha.ContainsKey("sussurros") ? (ListObj(_campanha["sussurros"]) ?? new List<object>()) : new List<object>();
                        sus.Add(new Dictionary<string, object> {
                            { "id", "sus-" + nowMs }, { "timestamp", nowMs }, { "hora", hora }, { "dePapel", "jogador" },
                            { "deNome", jog.Nome }, { "canalPlayerId", jog.PlayerId }, { "canalPjId", jog.PjVinculadoId }, { "canalNome", jog.Nome }, { "texto", txt }
                        });
                        _campanha["sussurros"] = sus; SaveDisk(); SyncAll();
                    }
                } else if (acao == "REFUGE_DEPOSIT_ITEM") {
                    string pjId = !string.IsNullOrEmpty(jog.PjVinculadoId) ? jog.PjVinculadoId : Str(dados, "pjId");
                    bool coletiva = _campanha.ContainsKey("edicaoColetiva") && Convert.ToBoolean(_campanha["edicaoColetiva"]);
                    if (!coletiva && (string.IsNullOrEmpty(jog.PjVinculadoId) || pjId != jog.PjVinculadoId)) {
                        conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Voce so pode guardar itens do seu proprio personagem." } }));
                        return;
                    }
                    var pjs = ListObj(_campanha.ContainsKey("personagens") ? _campanha["personagens"] : null);
                    var pj = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == pjId)) : null;
                    if (pj == null || Str(pj, "visibilidade") == "mestre") {
                        conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Personagem indisponivel para guardar item." } }));
                        return;
                    }
                    var itemObj = Dict(dados.ContainsKey("item") ? dados["item"] : null) ?? new Dictionary<string, object>();
                    string tipoIt = Str(itemObj, "tipo"); if (string.IsNullOrEmpty(tipoIt)) tipoIt = Str(dados, "tipo"); if (string.IsNullOrEmpty(tipoIt)) tipoIt = "equipamento";
                    string nomeIt = Str(itemObj, "nome").Trim();
                    if (string.IsNullOrEmpty(nomeIt)) return;
                    string ak = tipoIt == "arma" ? "armas" : (tipoIt == "armadura" ? "armaduras" : "equipamentos");
                    var arr = pj.ContainsKey(ak) ? ListObj(pj[ak]) : null;
                    if (arr == null) { conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Item nao encontrado na ficha para guardar." } })); return; }
                    string oid = Str(itemObj, "_ofertaId"); if (string.IsNullOrEmpty(oid)) oid = Str(dados, "_ofertaId");
                    int ix = !string.IsNullOrEmpty(oid) ? arr.FindIndex(x => Str(Dict(x), "_ofertaId") == oid) : -1;
                    if (ix < 0) ix = arr.FindIndex(x => Str(Dict(x), "nome").Trim() == nomeIt);
                    if (ix < 0) { conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Item nao encontrado na ficha para guardar." } })); return; }
                    var removido = Dict(arr[ix]);
                    arr.RemoveAt(ix);
                    pj[ak] = arr;
                    var origem = removido != null ? CloneDict(removido) : new Dictionary<string, object>();
                    foreach (var kv in itemObj) origem[kv.Key] = kv.Value;
                    origem["tipo"] = tipoIt;
                    var refObj = Dict(_campanha.ContainsKey("refugio") ? _campanha["refugio"] : null);
                    if (refObj == null) { refObj = new Dictionary<string, object>(); _campanha["refugio"] = refObj; }
                    var refItens = refObj.ContainsKey("itensRefugio") ? (ListObj(refObj["itensRefugio"]) ?? new List<object>()) : new List<object>();
                    string cat = Str(dados, "categoria"); if (string.IsNullOrEmpty(cat)) cat = "Geral";
                    string loc = Str(dados, "local"); if (string.IsNullOrEmpty(loc)) loc = tipoIt == "arma" ? "Arsenal" : "Deposito Geral";
                    refItens.Add(new Dictionary<string, object> {
                        { "id", "item-" + nowMs }, { "nome", nomeIt }, { "categoria", cat }, { "quantidade", 1 },
                        { "local", loc }, { "observacoes", Str(dados, "observacoes") }, { "visibilidade", "todos" }, { "dadosOrigem", origem }
                    });
                    refObj["itensRefugio"] = refItens;
                    var hist = _campanha.ContainsKey("historicoSessao") ? (ListObj(_campanha["historicoSessao"]) ?? new List<object>()) : new List<object>();
                    hist.Add(new Dictionary<string, object> {
                        { "id", "log-" + nowMs }, { "timestamp", nowMs }, { "hora", hora }, { "dia", diaAtual },
                        { "categoria", "item" }, { "autor", jog.Nome }, { "texto", jog.Nome + " guardou \"" + nomeIt + "\" no estoque do Refugio." },
                        { "destaque", false }, { "visibilidade", "todos" }
                    });
                    _campanha["historicoSessao"] = hist;
                    conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "\"" + nomeIt + "\" guardado no estoque do Refugio!" } }));
                    SaveDisk(); SyncAll();
                } else if (acao == "REFUGE_WITHDRAW_REQUEST") {
                    string itemId = Str(dados, "itemId"); string itemNome = Str(dados, "itemNome");
                    string pjId = !string.IsNullOrEmpty(jog.PjVinculadoId) ? jog.PjVinculadoId : Str(dados, "pjId");
                    int qtd = 1; int.TryParse(Str(dados, "quantidade"), out qtd); if (qtd < 1) qtd = 1;
                    var gov = Dict(_campanha.ContainsKey("governanca") ? _campanha["governanca"] : null);
                    var exg = gov != null ? Dict(gov.ContainsKey("exigirAprovacao") ? gov["exigirAprovacao"] : null) : null;
                    bool livre = gov != null && gov.ContainsKey("liberacaoLivre") && Convert.ToBoolean(gov["liberacaoLivre"]);
                    bool exigeRet = !livre && exg != null && exg.ContainsKey("retiradaEstoqueRefugio") && Convert.ToBoolean(exg["retiradaEstoqueRefugio"]);
                    if (exigeRet) {
                        var fila = _campanha.ContainsKey("filaAprovacoes") ? (ListObj(_campanha["filaAprovacoes"]) ?? new List<object>()) : new List<object>();
                        fila.Add(new Dictionary<string, object> {
                            { "id", "apr-" + nowMs }, { "ts", nowMs }, { "categoria", "retiradaEstoqueRefugio" },
                            { "playerId", jog.PlayerId }, { "jogadorNome", jog.Nome }, { "pjId", pjId }, { "pjNome", jog.Nome },
                            { "itemId", itemId }, { "quantidade", qtd }, { "resumo", "Retirar \"" + itemNome + "\" do estoque do Refugio" }
                        });
                        _campanha["filaAprovacoes"] = fila;
                        conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Pedido de retirada de \"" + itemNome + "\" enviado ao Mestre." } }));
                        SaveDisk(); SyncAll();
                    } else {
                        var refObj = Dict(_campanha.ContainsKey("refugio") ? _campanha["refugio"] : null);
                        var itens = refObj != null && refObj.ContainsKey("itensRefugio") ? ListObj(refObj["itensRefugio"]) : null;
                        var pjs = ListObj(_campanha.ContainsKey("personagens") ? _campanha["personagens"] : null);
                        var it = itens != null ? Dict(itens.Find(x => Str(Dict(x), "id") == itemId)) : null;
                        var pj = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == pjId)) : null;
                        if (it != null && pj != null) {
                            var orig = it.ContainsKey("dadosOrigem") ? Dict(it["dadosOrigem"]) : null;
                            if (orig == null) orig = new Dictionary<string, object> { { "tipo", "equipamento" }, { "nome", Str(it, "nome") }, { "bonus", "" }, { "espacos", "1" } };
                            InsertItemInPj(pj, orig, "ret-" + nowMs);
                            int atualQ = 1; int.TryParse(Str(it, "quantidade"), out atualQ);
                            if (qtd >= atualQ) itens.RemoveAll(x => Str(Dict(x), "id") == itemId); else it["quantidade"] = atualQ - qtd;
                            refObj["itensRefugio"] = itens;
                            SaveDisk(); SyncAll();
                        }
                    }
                } else if (acao == "TRADE_OFFER_CREATE") {
                    string remId = !string.IsNullOrEmpty(jog.PjVinculadoId) ? jog.PjVinculadoId : Str(dados, "remetentePjId");
                    string destId = Str(dados, "destinatarioPjId");
                    string destNome = Str(dados, "destinatarioNome"); if (string.IsNullOrEmpty(destNome)) destNome = "PJ";
                    var itemObj = Dict(dados.ContainsKey("item") ? dados["item"] : null) ?? new Dictionary<string, object>();
                    string itemTipo = Str(dados, "itemTipo"); if (string.IsNullOrEmpty(itemTipo)) itemTipo = "equipamento";
                    string msgNar = Str(dados, "mensagemNarrativa");
                    var gov = Dict(_campanha.ContainsKey("governanca") ? _campanha["governanca"] : null);
                    var exg = gov != null ? Dict(gov.ContainsKey("exigirAprovacao") ? gov["exigirAprovacao"] : null) : null;
                    bool livre = gov != null && gov.ContainsKey("liberacaoLivre") && Convert.ToBoolean(gov["liberacaoLivre"]);
                    bool exigeTr = !livre && exg != null && exg.ContainsKey("trocasJogadores") && Convert.ToBoolean(exg["trocasJogadores"]);
                    if (exigeTr) {
                        var fila = _campanha.ContainsKey("filaAprovacoes") ? (ListObj(_campanha["filaAprovacoes"]) ?? new List<object>()) : new List<object>();
                        fila.Add(new Dictionary<string, object> {
                            { "id", "apr-" + nowMs }, { "ts", nowMs }, { "categoria", "trocasJogadores" },
                            { "playerId", jog.PlayerId }, { "jogadorNome", jog.Nome }, { "remetentePjId", remId },
                            { "destinatarioPjId", destId }, { "destinatarioNome", destNome }, { "itemTipo", itemTipo },
                            { "item", itemObj }, { "mensagemNarrativa", msgNar }, { "resumo", "Troca de \"" + Str(itemObj, "nome") + "\" -> " + destNome }
                        });
                        _campanha["filaAprovacoes"] = fila;
                        conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "NOTICE" }, { "mensagem", "Proposta de troca enviada para aprovacao do Mestre." } }));
                    } else {
                        var pjs = ListObj(_campanha.ContainsKey("personagens") ? _campanha["personagens"] : null);
                        var remPj = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == remId)) : null;
                        if (remPj != null) {
                            string ak = itemTipo == "arma" ? "armas" : (itemTipo == "armadura" ? "armaduras" : "equipamentos");
                            var arr = remPj.ContainsKey(ak) ? ListObj(remPj[ak]) : null;
                            if (arr != null) {
                                int ix = arr.FindIndex(x => Str(Dict(x), "nome").Trim() == Str(itemObj, "nome").Trim());
                                if (ix >= 0) { arr.RemoveAt(ix); remPj[ak] = arr; }
                            }
                        }
                        var ofrs = _campanha.ContainsKey("ofertasItensPendentes") ? (ListObj(_campanha["ofertasItensPendentes"]) ?? new List<object>()) : new List<object>();
                        ofrs.Add(new Dictionary<string, object> {
                            { "id", "ofr-" + nowMs }, { "timestamp", nowMs }, { "dia", diaAtual }, { "origemTipo", "jogador" },
                            { "remetenteNome", jog.Nome }, { "remetentePjId", remId }, { "destinatarioPjId", destId },
                            { "destinatarioPlayerId", "" }, { "destinatarioNome", destNome }, { "item", itemObj }, { "mensagemNarrativa", msgNar }
                        });
                        _campanha["ofertasItensPendentes"] = ofrs;
                    }
                    SaveDisk(); SyncAll();
                } else if (acao == "ITEM_OFFER_RESPOND") {
                    string oid = Str(dados, "ofertaId");
                    bool aceitar = dados.ContainsKey("aceitar") && Convert.ToBoolean(dados["aceitar"]);
                    var ofrs = _campanha.ContainsKey("ofertasItensPendentes") ? ListObj(_campanha["ofertasItensPendentes"]) : null;
                    if (ofrs != null) {
                        int idxO = ofrs.FindIndex(o => Str(Dict(o), "id") == oid);
                        if (idxO >= 0) {
                            var ofr = Dict(ofrs[idxO]); ofrs.RemoveAt(idxO); _campanha["ofertasItensPendentes"] = ofrs;
                            var item = Dict(ofr.ContainsKey("item") ? ofr["item"] : null) ?? new Dictionary<string, object>();
                            var pjs = ListObj(_campanha.ContainsKey("personagens") ? _campanha["personagens"] : null);
                            var pjDest = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == Str(ofr, "destinatarioPjId"))) : null;
                            if (pjDest != null) {
                                var rl = pjDest.ContainsKey("ultimasOfertasRespondidas") ? (ListObj(pjDest["ultimasOfertasRespondidas"]) ?? new List<object>()) : new List<object>();
                                if (!rl.Exists(r => Str(Dict(r), "id") == oid)) { rl.Add(new Dictionary<string, object> { { "id", oid }, { "aceito", aceitar }, { "ts", nowMs } }); pjDest["ultimasOfertasRespondidas"] = rl; }
                            }
                            if (aceitar && pjDest != null) InsertItemInPj(pjDest, item, oid);
                            else if (!aceitar && Str(ofr, "origemTipo") == "jogador" && !string.IsNullOrEmpty(Str(ofr, "remetentePjId"))) {
                                var pjRem = pjs != null ? Dict(pjs.Find(x => Str(Dict(x), "id") == Str(ofr, "remetentePjId"))) : null;
                                if (pjRem != null) InsertItemInPj(pjRem, item, oid + "-devolvido");
                            }
                            SaveDisk(); SyncAll();
                        }
                    }
                }
                return;
            }
            if (tipo == "PATCH" && _campanha != null) {
                string ent = Str(msg, "entidade"); string id = Str(msg, "id"); string cam = Str(msg, "caminho");
                object val = msg.ContainsKey("valor") ? msg["valor"] : null;
                if (conn.Role == "gm") {
                    if (ent == "campanha") { if (cam == "*" && val is Dictionary<string, object>) _campanha = (Dictionary<string, object>)val; else SetPath(_campanha, cam, val); }
                    else if (ent == "notasMestre") { SetPath(_campanha, "notasMestre." + cam, val); }
                    else if (ent == "refugiosExternos") { if (cam == "*") _campanha["refugiosExternos"] = val; }
                    else if (ent == "refugio" || ent == "viagens") {
                        var sec = Dict(_campanha.ContainsKey(ent) ? _campanha[ent] : null);
                        if (cam == "*") _campanha[ent] = val; else if (sec != null) SetPath(sec, cam, val);
                    } else if (ent == "personagem") {
                        var pjs = ListObj(_campanha["personagens"]) ?? new List<object>();
                        int idx = pjs.FindIndex(p => Str(Dict(p), "id") == id);
                        if (cam == "__ADD__") { if (idx >= 0) pjs[idx] = val; else pjs.Add(val); _campanha["personagens"] = pjs; }
                        else if (cam == "__DELETE__") { if (idx >= 0) pjs.RemoveAt(idx); _campanha["personagens"] = pjs; }
                        else if (idx >= 0) { if (cam == "*") pjs[idx] = val; else SetPath(Dict(pjs[idx]), cam, val); _campanha["personagens"] = pjs; }
                    }
                    SaveDisk();
                    BroadcastPatch(msg, "");
                } else if (conn.Role == "player") {
                    ApprovedPlayer jog;
                    if (!_jogadores.TryGetValue(conn.PlayerId, out jog)) return;
                    bool coletiva = _campanha.ContainsKey("edicaoColetiva") && Convert.ToBoolean(_campanha["edicaoColetiva"]);
                    if (ent == "personagem") {
                        bool ok = (cam != "__DELETE__" && (coletiva || (jog.PjVinculadoId != "" && id == jog.PjVinculadoId)));
                        if (!ok) { conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "ERROR" }, { "mensagem", "Sem permissao para editar este recurso." } })); return; }
                        var pjs = ListObj(_campanha["personagens"]) ?? new List<object>();
                        int idx = pjs.FindIndex(p => Str(Dict(p), "id") == id);
                        string[] gmFields = new[] { "visibilidade", "vinculoRefugio", "selecaoBloqueada", "segredoPnj", "segredoPnjVisibilidade" };
                        if (cam == "__ADD__" && coletiva && val is Dictionary<string, object>) {
                            var novoPj = CloneDict((Dictionary<string, object>)val);
                            novoPj["visibilidade"] = "todos";
                            if (idx >= 0) pjs[idx] = novoPj; else pjs.Add(novoPj);
                            _campanha["personagens"] = pjs;
                            SaveDisk();
                            if (_gmConn != null && _gmConn.Open) _gmConn.SendText(text);
                            BroadcastPatch(msg, jog.PlayerId);
                        } else if (idx >= 0) {
                            var antPj = Dict(pjs[idx]);
                            if (Str(antPj, "visibilidade") == "mestre") return;
                            bool blockedField = false;
                            foreach (var gf in gmFields) if (cam == gf || cam.StartsWith(gf + ".")) blockedField = true;
                            if (blockedField) return;
                            if (cam == "*" && val is Dictionary<string, object>) {
                                var novoPj = (Dictionary<string, object>)val;
                                foreach (var gf in gmFields) if (antPj.ContainsKey(gf)) novoPj[gf] = antPj[gf];
                                pjs[idx] = novoPj;
                            } else if (cam == "*") pjs[idx] = val; else SetPath(antPj, cam, val);
                            _campanha["personagens"] = pjs;
                            SaveDisk();
                            if (_gmConn != null && _gmConn.Open) _gmConn.SendText(text);
                            BroadcastPatch(msg, jog.PlayerId);
                        }
                    } else if ((ent == "refugio" || ent == "viagens") && coletiva) {
                        if (ent == "viagens" && (cam == "marcadoresMapa" || cam == "*")) {
                            List<object> chkLista = cam == "marcadoresMapa" ? ListObj(val) : ListObj(Dict(val) != null && Dict(val).ContainsKey("marcadoresMapa") ? Dict(val)["marcadoresMapa"] : null);
                            if (chkLista != null && chkLista.Exists(m => Str(Dict(m), "visibilidade") == "mestre")) {
                                conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "ERROR" }, { "mensagem", "Apenas o Mestre pode definir marcadores confidenciais." } }));
                                return;
                            }
                        }
                        var sec = Dict(_campanha.ContainsKey(ent) ? _campanha[ent] : null) ?? new Dictionary<string, object>();
                        if (ent == "refugio") {
                            if (cam == "itensRefugio") sec["itensRefugio"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("itensRefugio") ? sec["itensRefugio"] : null), ListObj(val), null, "", false);
                            else if (cam == "pnjs") sec["pnjs"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("pnjs") ? sec["pnjs"] : null), ListObj(val), new[] { "problemasSecretos", "motivacaoOculta", "historicoReal" }, "segredosVisibilidade", true);
                            else if (cam == "*" && val is Dictionary<string, object>) {
                                var nSec = CloneDict((Dictionary<string, object>)val);
                                nSec["itensRefugio"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("itensRefugio") ? sec["itensRefugio"] : null), ListObj(nSec.ContainsKey("itensRefugio") ? nSec["itensRefugio"] : null), null, "", false);
                                nSec["pnjs"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("pnjs") ? sec["pnjs"] : null), ListObj(nSec.ContainsKey("pnjs") ? nSec["pnjs"] : null), new[] { "problemasSecretos", "motivacaoOculta", "historicoReal" }, "segredosVisibilidade", true);
                                foreach (var kv in nSec) sec[kv.Key] = kv.Value;
                            } else SetPath(sec, cam, val);
                        } else {
                            if (cam == "marcadoresMapa") sec["marcadoresMapa"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("marcadoresMapa") ? sec["marcadoresMapa"] : null), ListObj(val), null, "", false);
                            else if (cam == "registros") sec["registros"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("registros") ? sec["registros"] : null), ListObj(val), new[] { "comentarioSecreto" }, "comentarioSecretoVisibilidade", false);
                            else if (cam == "*" && val is Dictionary<string, object>) {
                                var nSec = CloneDict((Dictionary<string, object>)val);
                                nSec["marcadoresMapa"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("marcadoresMapa") ? sec["marcadoresMapa"] : null), ListObj(nSec.ContainsKey("marcadoresMapa") ? nSec["marcadoresMapa"] : null), null, "", false);
                                nSec["registros"] = MergeVisibleWithSecrets(ListObj(sec.ContainsKey("registros") ? sec["registros"] : null), ListObj(nSec.ContainsKey("registros") ? nSec["registros"] : null), new[] { "comentarioSecreto" }, "comentarioSecretoVisibilidade", false);
                                foreach (var kv in nSec) sec[kv.Key] = kv.Value;
                            } else SetPath(sec, cam, val);
                        }
                        _campanha[ent] = sec;
                        SaveDisk();
                        if (_gmConn != null && _gmConn.Open) _gmConn.SendText(text);
                        BroadcastPatch(msg, jog.PlayerId);
                    } else {
                        conn.SendText(_json.Serialize(new Dictionary<string, object> { { "tipo", "ERROR" }, { "mensagem", "Sem permissao para editar este recurso." } }));
                    }
                }
            }
        }
    }

    private void SendHttp(NetworkStream s, int code, string reason, string ct, byte[] body) {
        var hdr = Encoding.ASCII.GetBytes("HTTP/1.1 " + code + " " + reason + "\r\nContent-Type: " + ct + "\r\nContent-Length: " + body.Length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
        s.Write(hdr, 0, hdr.Length); s.Write(body, 0, body.Length); s.Flush();
    }

    private byte[] ReadExact(NetworkStream s, int n) {
        var buf = new byte[n]; int read = 0;
        while (read < n) { int r = s.Read(buf, read, n - read); if (r <= 0) return null; read += r; }
        return buf;
    }

    private void HandleClient(TcpClient client) {
        try {
            client.ReceiveTimeout = 10000;
            var stream = client.GetStream();
            var rawHdr = new MemoryStream();
            int b;
            while ((b = stream.ReadByte()) != -1) {
                rawHdr.WriteByte((byte)b);
                if (rawHdr.Length >= 4) {
                    var arr = rawHdr.GetBuffer(); long len = rawHdr.Length;
                    if (arr[len - 4] == '\r' && arr[len - 3] == '\n' && arr[len - 2] == '\r' && arr[len - 1] == '\n') break;
                }
                if (rawHdr.Length > 65536) return;
            }
            var lines = Encoding.ASCII.GetString(rawHdr.ToArray()).Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries);
            if (lines.Length == 0) return;
            var parts = lines[0].Split(' ');
            string target = parts.Length >= 2 ? parts[1] : "/";
            var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 1; i < lines.Length; i++) {
                int idx = lines[i].IndexOf(':');
                if (idx > 0) headers[lines[i].Substring(0, idx).Trim()] = lines[i].Substring(idx + 1).Trim();
            }
            string pathname = Uri.UnescapeDataString(target.Split('?')[0]);

            string upg;
            if (headers.TryGetValue("Upgrade", out upg) && upg.Equals("websocket", StringComparison.OrdinalIgnoreCase) && pathname == "/ws") {
                string key = headers["Sec-WebSocket-Key"];
                string accept = Convert.ToBase64String(SHA1.Create().ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
                var resp = Encoding.ASCII.GetBytes("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
                stream.Write(resp, 0, resp.Length); stream.Flush();
                client.ReceiveTimeout = 0;
                var wc = new WsConn { Client = client, Stream = stream };
                var frag = new MemoryStream();
                while (wc.Open) {
                    var h = ReadExact(stream, 2); if (h == null) break;
                    bool fin = (h[0] & 0x80) != 0; int op = h[0] & 0x0F; bool masked = (h[1] & 0x80) != 0;
                    long plen = h[1] & 0x7F;
                    if (plen == 126) { var e = ReadExact(stream, 2); plen = (e[0] << 8) | e[1]; }
                    else if (plen == 127) { var e = ReadExact(stream, 8); plen = 0; for (int i = 0; i < 8; i++) plen = (plen << 8) | e[i]; }
                    var mask = masked ? ReadExact(stream, 4) : null;
                    var data = plen > 0 ? ReadExact(stream, (int)plen) : new byte[0];
                    if (masked && mask != null) for (int i = 0; i < data.Length; i++) data[i] ^= mask[i & 3];
                    if (op == 0x08) break;
                    if (op == 0x09) { var pong = new byte[data.Length + 2]; pong[0] = 0x8A; pong[1] = (byte)data.Length; Buffer.BlockCopy(data, 0, pong, 2, data.Length); stream.Write(pong, 0, pong.Length); continue; }
                    if (op == 0x01 || op == 0x00) {
                        if (op == 0x01) frag.SetLength(0);
                        frag.Write(data, 0, data.Length);
                        if (fin) { ProcessMsg(wc, Encoding.UTF8.GetString(frag.ToArray())); frag.SetLength(0); }
                    }
                }
                wc.Open = false;
                lock (_stateLock) {
                    if (wc == _gmConn) _gmConn = null;
                    else if (wc.PlayerId != "" && _jogadores.ContainsKey(wc.PlayerId) && _jogadores[wc.PlayerId].Conn == wc) { _jogadores[wc.PlayerId].Conn = null; NotifyGm(); }
                    else if (wc.PlayerId != "" && _espera.ContainsKey(wc.PlayerId)) { _espera.Remove(wc.PlayerId); NotifyGm(); }
                }
                return;
            }

            if (pathname == "/__lan_info") {
                string urlJog = _ips.Length > 0 ? "http://" + _ips[0] + ":" + _port + "/?entrar=lan" : "http://localhost:" + _port + "/?entrar=lan";
                var body = Encoding.UTF8.GetBytes(_json.Serialize(new Dictionary<string, object> {
                    { "ativo", true }, { "modo", "lan-ws" }, { "engine", "powershell-rfc6455" },
                    { "ips", _ips }, { "port", _port }, { "urlJogadores", urlJog }, { "temCampanhaSalva", _campanha != null }
                }));
                SendHttp(stream, 200, "OK", "application/json; charset=utf-8", body);
                return;
            }

            string rel = string.IsNullOrEmpty(pathname) || pathname == "/" ? "index.html" : pathname.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            string full = Path.GetFullPath(Path.Combine(_root, rel));
            string storDir = Path.Combine(_root, "server", "storage");
            if (!full.StartsWith(_root, StringComparison.OrdinalIgnoreCase) || full.StartsWith(storDir, StringComparison.OrdinalIgnoreCase)) {
                SendHttp(stream, 403, "Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Acesso negado"));
            } else if (File.Exists(full)) {
                string ext = Path.GetExtension(full); string ct; if (!Mime.TryGetValue(ext, out ct)) ct = "application/octet-stream";
                SendHttp(stream, 200, "OK", ct, File.ReadAllBytes(full));
            } else {
                SendHttp(stream, 404, "Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Nao encontrado"));
            }
        } catch { } finally { try { client.Close(); } catch { } }
    }

    public void Start() {
        _listener = new TcpListener(IPAddress.Any, _port);
        _listener.Start();
        while (true) {
            var client = _listener.AcceptTcpClient();
            ThreadPool.QueueUserWorkItem(_ => HandleClient(client));
        }
    }
}
"@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies "System.Web.Extensions"

Write-Host "==========================================================" -ForegroundColor DarkYellow
Write-Host "  THE WALKING DEAD UNIVERSE RPG — SERVIDOR LOCAL LAN" -ForegroundColor Yellow
Write-Host "  Motor WebSocket: PowerShell / .NET (RFC 6455)" -ForegroundColor DarkGray
Write-Host "  [AVISO] Fallback basico de contingencia: uploads, Timer Proporcional e Nevoa de Guerra por setor requerem Node.js (server.js) ou Python 3 (server_lan.py)." -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor DarkYellow
Write-Host "  Mestre (este PC):     http://localhost:$Port/" -ForegroundColor Green
if ($ipsLocais.Count -gt 0) {
    Write-Host "  Jogadores (Wi-Fi):" -ForegroundColor Cyan
    foreach ($ip in $ipsLocais) {
        Write-Host "    http://${ip}:$Port/?entrar=lan" -ForegroundColor White
    }
}
Write-Host "  Persistência:         $Root\server\storage\campanha.json" -ForegroundColor DarkGray
Write-Host "  Pressione Ctrl+C para encerrar." -ForegroundColor DarkGray
Write-Host "==========================================================" -ForegroundColor DarkYellow

Start-Process "http://localhost:$Port/"
try {
    $srv = New-Object TwdLanWsServer($Root, $Port, [string[]]$ipsLocais)
    $srv.Start()
} catch {
    if ($_.Exception.Message -match "apenas uma utiliza|already in use|AddressAlreadyInUse|10048") {
        Write-Host "[TWD RPG] A porta $Port ja esta em uso (o servidor pode ja estar aberto em outra janela)." -ForegroundColor Yellow
        Write-Host "Abra http://localhost:$Port/ no navegador." -ForegroundColor White
    } else {
        Write-Host "[TWD RPG] Erro ao iniciar servidor LAN: $($_.Exception.Message)" -ForegroundColor Red
    }
}
