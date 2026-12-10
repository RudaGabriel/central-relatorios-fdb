/* relatorio/script/05-temas-desempenho.js — Central de Relatórios FDB · script do relatório clássico: temas de cores e modo de desempenho.
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Temas de cores ───────────────────────────────────────────────────────────
// A lista (id, nome, grupo) vem do servidor — TEMAS_RELATORIO, no topo do gerar-relatorio-html.js —
// e é a MESMA que valida o tema salvo no <head>. O CSS de cada id é o bloco [data-theme="id"].
const TEMAS = (function(){ var t = __GERADOR_TEMAS_JSON__; return Array.isArray(t) ? t : []; })();
const TEMA_PADRAO = "ultra-dark";
const TEMAS_LEGADOS_CLAROS = (function(){ var t = __GERADOR_TEMAS_CLAROS_JSON__; return Array.isArray(t) ? t : []; })();
const _temaPorId = (id) => { for (let i = 0; i < TEMAS.length; i++) { if (TEMAS[i].id === id) return TEMAS[i]; } return null; };
// Painéis de tela única (v3.32.0): categoria separada. Escolher um painel salva "fdb_painel" e
// abre /painel/<id>/; escolher um tema clássico apaga essa escolha.
const PAINEIS = (function(){ var t = __GERADOR_PAINEIS_JSON__; return Array.isArray(t) ? t : []; })();
const _painelPorId = (id) => { for (let i = 0; i < PAINEIS.length; i++) { if (PAINEIS[i].id === id) return PAINEIS[i]; } return null; };
const _painelSalvo = () => {
    let p = "";
    try { p = localStorage.getItem("fdb_painel") || ""; } catch (e) {}
    if (!p) { try { p = decodeURIComponent((document.cookie.match(/(?:^|;\s*)fdb_painel=([^;]+)/) || [])[1] || ""); } catch (e) {} }
    return _painelPorId(p) ? p : "";
};
const _limparPainel = () => {
    try { localStorage.removeItem("fdb_painel"); } catch (e) {}
    try { document.cookie = "fdb_painel=;path=/;max-age=0;SameSite=Strict"; } catch (e) {}
};
const _irPainel = (id) => {
    const p = _painelPorId(id);
    if (!p || !/^https?:$/.test(location.protocol)) { try { toast("Painéis", "Os painéis de tela única abrem pelo servidor do relatório (endereço http)."); } catch (e) {} return false; }
    try { localStorage.setItem("fdb_painel", p.id); } catch (e) {}
    try { document.cookie = "fdb_painel=" + encodeURIComponent(p.id) + ";path=/;max-age=31536000;SameSite=Strict"; } catch (e) {}
    let qs = "";
    try { const q = new URLSearchParams(location.search), i = q.get("i") || "", f = q.get("f") || ""; if (location.pathname === "/periodo" && /^\d{4}-\d{2}-\d{2}$/.test(i) && /^\d{4}-\d{2}-\d{2}$/.test(f)) qs = "?i=" + i + "&f=" + f; } catch (e) {}
    location.assign("/painel/" + encodeURIComponent(p.id) + "/" + qs);
    return true;
};
// Tema salvo: localStorage primeiro, cookie como reserva (o cookie vale para qualquer porta do mesmo
// host; o localStorage não). try/catch em cada leitura: com armazenamento bloqueado o acesso LANÇA erro.
const _lerTemaSalvo = () => {
    let t = "";
    try { t = localStorage.getItem("fdb_theme") || ""; } catch(e) {}
    if (!t) { try { t = (document.cookie.match(/(?:^|;\s*)fdb_theme=([^;]+)/) || [])[1] || ""; } catch(e) {} }
    if (_temaPorId(t)) return t;
    return TEMAS_LEGADOS_CLAROS.indexOf(t) >= 0 ? "light" : TEMA_PADRAO;
};
// O que está NA TELA (atributo do <html>) é a verdade — não o que está salvo.
const _temaAtual = () => {
    const a = document.documentElement.getAttribute("data-theme");
    return _temaPorId(a) ? a : TEMA_PADRAO;
};
const _salvarTema = (t) => {
    try { if (typeof _movTrocaTema === "function") _movTrocaTema(); } catch (e) {}
    setTimeout(() => { try { if (typeof _dshAgendar === "function") { _dshPrimeira = true; _dshAgendar(); } } catch (e) {} }, 0);
    try { localStorage.setItem("fdb_theme", t); } catch(e) {}
    try { document.cookie = "fdb_theme=" + t + ";path=/;max-age=31536000;SameSite=Strict"; } catch(e) {}
    document.documentElement.setAttribute("data-theme", t);
    _limparPainel();
};
// Troca remota (api.ps1 → servidor → SSE "tema"): aplica, salva e avisa quem está na tela.
window.__aplicarTema = (id) => {
    if (_painelPorId(id)) return _irPainel(id);
    const t = _temaPorId(id);
    if (!t) return false;
    _salvarTema(t.id);
    try { _tmMarcarAtual(); _tmAtualizarBotao(); } catch (e) {}
    setTimeout(() => { try { toast("Tema", "Tema alterado para " + t.nome + "."); } catch (e) {} }, 0);
    return true;
};
// ── Desempenho: modo leve (v3.10.0) ─────────────────────────────────────────
// Preferência em localStorage "fdb_perf": "auto" (padrão), "completo" ou "leve".
// No automático, além do que o <head> já decide (hardware, economia de dados,
// "reduzir movimento", medição salva), um teste rápido de processamento roda
// depois do carregamento: mediana de 3 rodadas acima de PERF_LIMITE_MS (máquina
// atual ≈ 3–5 ms; aparelho fraco ≥ 15 ms) liga o modo leve e guarda o resultado
// por 7 dias — nas próximas visitas a página já abre leve, sem trocar no meio.
// Independe do tamanho do relatório (um período longo demora até em PC bom).
const PERF_LIMITE_MS = 14;
const _perfPref = () => { try { const v = localStorage.getItem("fdb_perf"); return v === "leve" || v === "completo" ? v : "auto"; } catch (e) { return "auto"; } };
const _perfEhLeve = () => document.documentElement.getAttribute("data-perf") === "leve";
const _PERF_MOTIVOS = { escolhido: "escolhido por você", medido: "aparelho com baixo desempenho", hardware: "aparelho com pouca memória/processador", "economia de dados": "economia de dados ativa", sistema: "\"reduzir movimento\" ligado no sistema" };
const _perfEstadoTxt = () => {
    const pref = _perfPref();
    const leve = _perfEhLeve();
    const mot = document.documentElement.getAttribute("data-perf-motivo") || "";
    if (pref === "leve") return "Leve (escolhido)";
    if (pref === "completo") return "Completo (escolhido)";
    return "Automático — " + (leve ? "leve: " + (_PERF_MOTIVOS[mot] || mot || "aparelho mais lento") : "completo");
};
const _perfBench = () => {
    const t0 = performance.now();
    let a = 0; const arr = [];
    for (let i = 0; i < 120000; i++) { a += Math.sqrt(i) * Math.sin(i); if ((i & 63) === 0) arr.push(String(a).slice(0, 6)); }
    arr.sort();
    return performance.now() - t0;
};
const _perfMedir = () => {
    if (_perfPref() !== "auto" || _perfEhLeve()) return;
    if (document.hidden) { document.addEventListener("visibilitychange", function _v() { if (!document.hidden) { document.removeEventListener("visibilitychange", _v); setTimeout(_perfMedir, 1500); } }); return; }
    let ms;
    try { const r = [_perfBench(), _perfBench(), _perfBench()].sort((x, y) => x - y); ms = r[1]; } catch (e) { return; }
    const leve = ms > PERF_LIMITE_MS;
    try { localStorage.setItem("fdb_perf_auto", JSON.stringify({ v: leve ? "leve" : "completo", ts: Date.now(), ms: Math.round(ms * 10) / 10 })); } catch (e) {}
    if (leve && _perfPref() === "auto" && !_perfEhLeve()) {
        document.documentElement.setAttribute("data-perf", "leve");
        document.documentElement.setAttribute("data-perf-motivo", "medido");
        try { toast("Modo leve", "Este aparelho tem desempenho limitado; por isso, animações e efeitos foram reduzidos. Para alterar, acesse Configurações → Nesta tela → Desempenho."); } catch (e) {}
        try { _perfMarcarMenu(); } catch (e) {}
    }
};
const _perfEscolher = (v) => {
    // "Automático" escolhido novamente: descarta a medição guardada e mede agora.
    try { if (v === "auto") { localStorage.removeItem("fdb_perf"); localStorage.removeItem("fdb_perf_auto"); } else localStorage.setItem("fdb_perf", v); } catch (e) {}
    if (typeof window.__perfDecidir === "function") window.__perfDecidir();
    else document.documentElement.setAttribute("data-perf", v === "leve" ? "leve" : "completo");
    if (v === "auto") setTimeout(_perfMedir, 50);
    try { _perfMarcarMenu(); } catch (e) {}
    try { window.dispatchEvent(new Event("resize")); } catch (e) {}
    try { toast("Desempenho", _perfEstadoTxt() + "."); } catch (e) {}
};
// Menu Tema → seção "Desempenho": marca a opção atual e o estado efetivo.
