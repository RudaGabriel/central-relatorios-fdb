/* relatorio/script/85-atalhos.js — Central de Relatórios FDB · script do relatório clássico: ações vinculáveis e teclas de atalho personalizadas.
   @version 1.0.1
     1.0.1 - 2026-12-23 - Aviso dentro da janela de período quando a data final é anterior à inicial.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── AÇÕES VINCULÁVEIS A TECLAS DE ATALHO ──────────────────────────────
const ACOES_DISPONIVEIS = [
    { value: "",                          label: "(nenhuma — só executa o comando)" },
    { value: "click:#aCopiarTudo",        label: "Copiar tudo" },
    { value: "click:#aCopiarTudoItens",   label: "Copiar tudo + itens" },
    { value: "click:#aCopiarSemDinheiro", label: "Copiar sem dinheiro" },
    { value: "click:#aCopiarGerencial",   label: "Copiar só gerencial" },
    { value: "click:#aProibidos",         label: "Editar proibidos" },
    { value: "click:#aVendedores",        label: "Filtrar por vendedor" },
    { value: "click:#aAjuda",             label: "Ajuda de coringas" },
    { value: "click:#aLimpar",            label: "Limpar filtros" },
    { value: "click:#btnTema",            label: "Abrir menu de temas" },
    { value: "tema:proximo",              label: "Próximo tema (alternar)" },
    { value: "tema:anterior",             label: "Tema anterior" },
    { value: "click:#btnModalPeriodo",    label: "Gerar por período" },
    { value: "click:#atualizar",          label: "Atualizar os dados" },
    { value: "click:#btnCelular",         label: "Abrir no celular (QR code)" },
    { value: "radio:tipoBusca:todos",     label: "Tipo: Todos" },
    { value: "radio:tipoBusca:gerencial", label: "Tipo: Gerencial" },
    { value: "radio:tipoBusca:nfce",      label: "Tipo: NFC-e" },
    { value: "radio:tipoBusca:nfe",       label: "Tipo: NF-e" }
];
const _executarAcao = (v) => {
    v = String(v || "").trim(); if (!v) return;
    const sep = v.indexOf(":"); if (sep < 0) return;
    const tipo = v.slice(0, sep), resto = v.slice(sep + 1);
    // try/catch defensivo: "acao" normalmente só vem do <select> controlado
    // (ACOES_DISPONIVEIS), mas também é lido de config.json — que pode ser
    // editado manualmente no servidor. Um valor malformado aqui não deve
    // derrubar o handler global de keydown (que trataria TODAS as teclas
    // de atalho personalizadas, não só esta).
    try {
        if (tipo === "click") { const el = qs(resto); if (el) el.click(); }
        else if (tipo === "tema") {
            if (resto === "proximo") _ciclarTema(1);
            else if (resto === "anterior") _ciclarTema(-1);
        }
        else if (tipo === "radio") {
            const pts = resto.split(":"); if (pts.length < 2) return;
            const el = document.querySelector('input[name="' + pts[0] + '"][value="' + pts[1] + '"]');
            if (el) { el.checked = true; el.dispatchEvent(new Event("change", {bubbles:true})); }
        } else if (tipo === "checkbox") {
            const el = qs(resto);
            if (el && el.type === "checkbox") { el.checked = !el.checked; el.dispatchEvent(new Event("change", {bubbles:true})); }
        }
    } catch (e) {
        console.warn("[teclas personalizadas] falha ao executar ação \"" + v + "\":", e && e.message);
    }
};

// ── Teclas de atalho personalizadas ──────────────────────────────────────────
// Cada entrada em window.__teclasPersonalizadas: { tecla: "F2", comando: "[-proibidos]>150" }
// A tecla pode ser qualquer e.key (F1-F12, Insert, Delete, Home, End, PageUp, PageDown, etc.)
// ou combinação Ctrl+tecla / Alt+tecla (ex: "Ctrl+F2", "Alt+Delete").
// O comando é inserido integralmente na caixa de busca e executado.
document.addEventListener("keydown", function _tpHandler(e) {
    var _tp = window.__teclasPersonalizadas;
    if (!Array.isArray(_tp) || !_tp.length) return;
    // Não dispara se o foco está em input/textarea que NÃO seja a caixa de busca
    var _ae = document.activeElement;
    if (_ae && _ae.id !== "q" && (_ae.tagName === "INPUT" || _ae.tagName === "TEXTAREA" || _ae.isContentEditable)) return;
    // Monta string da tecla pressionada com modificadores
    var _k = String(e.key || "");
    var _teclaAtual = (_k.startsWith("F") && /^F\d+$/.test(_k)) || ["Insert","Delete","Home","End","PageUp","PageDown"].indexOf(_k)>=0
        ? (e.ctrlKey?"Ctrl+":"") + (e.altKey?"Alt+":"") + _k
        : (e.ctrlKey && !e.altKey ? "Ctrl+" + _k : (e.altKey && !e.ctrlKey ? "Alt+" + _k : null));
    if (!_teclaAtual) return;
    var _entrada = null;
    for (var _i=0; _i<_tp.length; _i++) {
        if (String(_tp[_i].tecla||"").trim().toLowerCase() === _teclaAtual.toLowerCase()) { _entrada=_tp[_i]; break; }
    }
    if (!_entrada) return;
    e.preventDefault();
    var inp = qs("#q"); if (!inp) return;
    _executarAcao(_entrada.acao);
    var _cmd = String(_entrada.comando || "").trim();
    inp.value = _cmd;
    qAtual = _cmd;
    _invalidarCtxCache();
    var p = parseBusca(qAtual); qInc=p.inc;
    calcSomaSel(); renderTabela(); _atualizarXLimpar();
    var _temAcao = !!String(_entrada.acao || "").trim();
    toast("Atalho " + String(_entrada.tecla||""), _cmd || (_temAcao ? "Ação executada." : "Busca limpa."));
});

// Atualizar: no relatório de período, refaz o próprio período (/atualizar?i=&f=, servidor 2.36.0+);
// nos demais, o de hoje.
qs("#atualizar")?.addEventListener("click", () => {
    let destino = "/atualizar";
    try {
        const p = new URLSearchParams(location.search), i = p.get("i") || "", f = p.get("f") || "", ok = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
        if (location.pathname === "/periodo" && ok(i) && ok(f)) destino = "/atualizar?i=" + encodeURIComponent(i) + "&f=" + encodeURIComponent(f);
        if (p.get("classico") === "1") destino += (destino.indexOf("?") >= 0 ? "&" : "?") + "classico=1"; // continua no clássico
    } catch (_) {}
    window.location.href = destino;
});

qs("#btnModalPeriodo")?.addEventListener("click", () => {
    __abrirModalPeriodo();
});

var __abrirModalPeriodo = function() {
    if (document.getElementById("ovPeriodo")) return;
    var _hoje = new Date();
    var _p = function(n) { return String(n).padStart(2, "0"); };
    var _hojeISO = _hoje.getFullYear() + "-" + _p(_hoje.getMonth()+1) + "-" + _p(_hoje.getDate());
    var _bg = document.createElement("div");
    // Sem a classe "sheet": no celular a janela fica centralizada na tela,
    // e não presa à parte de baixo.
    _bg.className = "ov";
    _bg.id = "ovPeriodo";
    _bg.setAttribute("aria-hidden", "false");
    _bg.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" style="max-width:420px">' +
          '<div class="mhead">' +
            '<div>' +
              '<div class="mtitle">Gerar por período</div>' +
              '<div class="msub">Informe o intervalo de datas desejado</div>' +
            '</div>' +
            '<button class="btn" id="perFechar" type="button"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</button>' +
          '</div>' +
          '<div class="mbody" style="gap:16px;padding-bottom:24px">' +
            '<div class="kv">' +
              '<div class="k">Data inicial</div>' +
              '<input type="date" id="perInicio" value="' + _hojeISO + '" class="input" style="flex:1">' +
            '</div>' +
            '<div class="kv">' +
              '<div class="k">Data final</div>' +
              '<input type="date" id="perFim" value="' + _hojeISO + '" class="input" style="flex:1">' +
            '</div>' +
            '<div id="perErro" role="alert" style="display:none;padding:9px 12px;border:1px solid currentColor;border-radius:8px;font-size:13px;line-height:1.4;color:var(--danger,#e55)"></div>' +
            '<div id="perStatus" style="display:none;text-align:center;padding:8px 0;font-size:13px;color:var(--text-muted)">Gerando relatorio, aguarde...</div>' +
            '<button class="btn" id="perGerar" type="button" style="width:100%;min-height:48px;height:auto;padding:12px 18px;font-size:15px;font-weight:700;white-space:normal;line-height:1.3;gap:10px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>Gerar relatório</button>' +
          '</div>' +
        '</div>';
    document.body.appendChild(_bg);
    // Fix de transição (mesmo princípio do modal Proibidos): "on" só depois
    // do reflow, senão o overlay aparece sem fade.
    void _bg.offsetWidth;
    _bg.classList.add("on");
    // BUG FIX (auditoria v2.5.0 — LEAK): mesma classe de vazamento corrigida no
    // modal Proibidos — ver comentário detalhado em abrirEditorProibidos().
    // _fechar agora remove o listener "keydown" de Escape explicitamente, em
    // vez de depender de o usuário pressionar Escape para isso acontecer.
    function _escPer(e) { if (e.key === "Escape") _fechar(); }
    var _fechar = function() { document.removeEventListener("keydown", _escPer); _fecharOverlayAnimado(_bg); };
    document.getElementById("perFechar").addEventListener("click", _fechar);
    _bg.addEventListener("click", function(e) { if (e.target === _bg) _fechar(); });
    document.addEventListener("keydown", _escPer);
    document.getElementById("perGerar").addEventListener("click", function() {
        var inicio = document.getElementById("perInicio").value;
        var fim    = document.getElementById("perFim").value;
        var _recusa = (!inicio || !fim) ? "Informe as duas datas." : (inicio > fim ? "A data final não pode ser anterior à data inicial." : "");
        var _av = document.getElementById("perErro");
        _av.textContent = _recusa; _av.style.display = _recusa ? "block" : "none";
        if (_recusa) return;
        var _st  = document.getElementById("perStatus");
        var _btn = document.getElementById("perGerar");
        if (_st)  _st.style.display = "block";
        if (_btn) { _btn.disabled = true; _btn.textContent = "Gerando..."; }
        window.location.href = "/periodo?i=" + encodeURIComponent(inicio) + "&f=" + encodeURIComponent(fim) + (/[?&]classico=1(&|$)/.test(location.search) ? "&classico=1" : "");
    });
};

