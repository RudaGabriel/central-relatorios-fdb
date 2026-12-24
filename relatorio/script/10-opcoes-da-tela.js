/* relatorio/script/10-opcoes-da-tela.js — Central de Relatórios FDB · script do relatório clássico: opções da tela e menu Tema.
   @version 1.0.2
     1.0.2 - 2026-12-24 - Medição do layout sem transições (os botões do topo deixam de piscar).
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Opções da tela (v3.24.0) ────────────────────────────────────────────────
// Visualização, desempenho, atualização e tamanho do texto: antes no menu Tema,
// agora em Configurações → "Nesta tela" (o menu Tema ficou só com os temas).
// Valem na hora e só para este aparelho (localStorage).
const _htmlPrefsTela = () => '<div class="tmPerf"><div class="tmHead tmPerfHead"><span class="tmTitulo">Visualização</span></div>'
        +   '<div class="tmPerfOps" role="radiogroup" aria-label="Visualização">'
        +     '<button type="button" class="tmPerfOp tmVisOp" role="radio" data-vis="simplificada">Simplificada</button>'
        +     '<button type="button" class="tmPerfOp tmVisOp" role="radio" data-vis="detalhada">Detalhada</button>'
        +   '</div>'
        +   '<div class="tmPerfDica">Detalhada: indicadores e gráficos (faturamento por hora, tipos, vendedores, pagamentos e produtos) acima da tabela, seguindo os filtros.</div>'
        + '</div>'
        + '<div class="tmPerf"><div class="tmHead tmPerfHead"><span class="tmTitulo">Desempenho</span><span class="tmAtual tmPerfEstado"></span></div>'
        +   '<div class="tmPerfOps" role="radiogroup" aria-label="Desempenho">'
        +     '<button type="button" class="tmPerfOp" role="radio" data-perf="auto">Automático</button>'
        +     '<button type="button" class="tmPerfOp" role="radio" data-perf="completo">Completo</button>'
        +     '<button type="button" class="tmPerfOp" role="radio" data-perf="leve">Leve</button>'
        +   '</div>'
        +   '<div class="tmPerfDica">Leve: sem animações, desfoque nem sombras pesadas — indicado para computadores, notebooks e celulares de menor desempenho. A opção Automático identifica o aparelho e escolhe o modo adequado.</div>'
        + '</div>'
        + '<div class="tmPerf"><div class="tmHead tmPerfHead"><span class="tmTitulo">Atualização</span><span class="tmAtual tmRecEstado"></span></div>'
        +   '<label class="tmRecLbl"><input type="checkbox" id="tmRecAuto"><span>Recarregar relatório ao detectar mudanças</span></label>'
        +   '<div class="tmPerfDica">Ligado: a cada nova venda, a página é recarregada como no F5 — a busca, os filtros e as janelas abertas são limpos e a página volta ao topo. Desligado: as novas vendas são incluídas automaticamente, sem recarregar — filtros, busca, rolagem e janelas abertas são mantidos. Válido somente para este aparelho.</div>'
        + '</div>'
        + '<div class="tmPerf tmZoom"><div class="tmHead tmPerfHead"><span class="tmTitulo">Tamanho do texto</span><span class="tmAtual tmZoomEstado"></span></div>'
        +   '<div class="tmPerfOps tmZoomOps" role="group" aria-label="Tamanho do texto">'
        +     '<button type="button" class="tmPerfOp tmZoomOp" data-zoom="-1" aria-label="Diminuir o texto">A−</button>'
        +     '<button type="button" class="tmPerfOp tmZoomOp" data-zoom="0" aria-label="Tamanho padrão">Padrão</button>'
        +     '<button type="button" class="tmPerfOp tmZoomOp" data-zoom="1" aria-label="Aumentar o texto">A+</button>'
        +   '</div>'
        + '</div>';
const _ligarPrefsTela = (raiz) => {
    if (!raiz) return;
    raiz.addEventListener("click", (e) => {
        const alvo = e.target;
        const oz = alvo && alvo.closest ? alvo.closest(".tmZoomOp") : null;
        if (oz && raiz.contains(oz)) { _zoomPasso(parseInt(oz.getAttribute("data-zoom"), 10) || 0); return; }
        const ov = alvo && alvo.closest ? alvo.closest(".tmVisOp") : null;
        if (ov && raiz.contains(ov)) { _visEscolher(ov.getAttribute("data-vis")); return; }
        const op = alvo && alvo.closest ? alvo.closest(".tmPerfOp[data-perf]") : null;
        if (op && raiz.contains(op)) { _perfEscolher(op.getAttribute("data-perf")); return; }
    });
    const cb = raiz.querySelector("#tmRecAuto");
    if (cb) cb.addEventListener("change", () => _recEscolher(cb.checked));
    _perfMarcarMenu(); _visMarcarMenu(); _zoomMarcarMenu(); _recMarcarMenu();
};
const _perfMarcarMenu = () => {
    const m = document.getElementById("cfgTela");
    if (!m) return;
    const pref = _perfPref();
    m.querySelectorAll(".tmPerfOp:not(.tmVisOp)").forEach(b => b.setAttribute("aria-checked", b.getAttribute("data-perf") === pref ? "true" : "false"));
    const est = m.querySelector(".tmPerfEstado");
    if (est) est.textContent = _perfEstadoTxt();
};
if (document.readyState === "complete") setTimeout(_perfMedir, 2500);
else window.addEventListener("load", () => setTimeout(_perfMedir, 2500), { once: true });

// Se o script do <head> falhou/foi bloqueado, o atributo pode estar ausente ou inválido: sincroniza.
if (!_temaPorId(document.documentElement.getAttribute("data-theme"))) {
    document.documentElement.setAttribute("data-theme", _lerTemaSalvo());
}
const btnTema = qs("#btnTema");
let _tmMenu = null;
let _tmAberto = false;
const _tmNomeAtual = () => { const t = _temaPorId(_temaAtual()); return t ? t.nome : ""; };

// Botão: aria-expanded + tooltip. Com o menu aberto o tooltip fica em branco (o tooltip flutuante
// apareceria por cima do menu se o mouse saísse e voltasse ao botão); fechado, mostra o tema atual.
const _tmAtualizarBotao = () => {
    if (!btnTema) return;
    btnTema.setAttribute("aria-expanded", _tmAberto ? "true" : "false");
    btnTema.setAttribute("data-tip", _tmAberto ? "" : "Escolher tema de cores — atual: " + _tmNomeAtual());
};
const _tmMarcarAtual = () => {
    if (!_tmMenu) return;
    const atual = _temaAtual();
    const cards = _tmMenu.querySelectorAll(".tmCard");
    for (let i = 0; i < cards.length; i++) {
        cards[i].setAttribute("aria-checked", cards[i].getAttribute("data-tema") === atual ? "true" : "false");
    }
    const lbl = _tmMenu.querySelector(".tmAtual");
    const ps = _painelSalvo();
    if (lbl) lbl.textContent = "Atual: " + _tmNomeAtual() + (ps ? " · início: painel " + ((_painelPorId(ps) || {}).nome || "") : "");
    const pcs = _tmMenu.querySelectorAll(".tmCardP");
    for (let i = 0; i < pcs.length; i++) pcs[i].classList.toggle("tmEhSalvo", pcs[i].getAttribute("data-painel") === ps);
};
const _tmConstruir = () => {
    if (_tmMenu && _tmMenu.isConnected) return _tmMenu;
    _tmMenu = null;
    // Prévia: o span .tmPrev leva o data-theme do tema — as variáveis CSS dentro dele são as do tema.
    const linhaPrev = '<span class="tmPRow"><span class="tmPDot"></span><span class="tmPLn"></span><span class="tmPVal"></span></span>';
    const cardHtml = (t) =>
        '<button type="button" class="tmCard" role="menuitemradio" aria-checked="false" tabindex="-1" data-tema="' + esc(t.id) + '">'
        + '<span class="tmPrev" data-theme="' + esc(t.id) + '" aria-hidden="true">'
        +   '<span class="tmPSide"><span class="tmPAa">Aa</span><span class="tmPMuted"></span><span class="tmPPill"></span></span>'
        +   '<span class="tmPMain">' + linhaPrev + linhaPrev.replace('class="tmPRow"', 'class="tmPRow tmPHov"') + linhaPrev + '</span>'
        + '</span>'
        + '<span class="tmFoot"><span class="tmName">' + esc(t.nome) + '</span>'
        + '<svg class="tmCheck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></span>'
        + '</button>';
    const m = document.createElement("div");
    m.id = "tmMenu"; m.className = "tmMenu";
    // Painéis de tela única (v3.32.0): categoria separada, com miniatura do layout nas cores do painel.
    const cor = (c) => /^#[0-9a-f]{3,8}$/i.test(String(c || "")) ? c : "#888";
    const cardPainel = (p) => {
        const c = p.prev || {}, bg = cor(c.bg), pn = cor(c.pn), ac = cor(c.ac), tx = cor(c.tx), ln = cor(c.ln || c.tx);
        const bl = (cls, n) => '<span class="' + cls + '" style="background:' + pn + ';border-color:' + ln + '">' + new Array(n + 1).join('<i style="background:' + tx + '"></i>') + '</span>';
        return '<button type="button" class="tmCard tmCardP" role="menuitemradio" aria-checked="false" tabindex="-1" data-painel="' + esc(p.id) + '" data-tip="' + esc(p.descricao || p.nome) + '">'
            + '<span class="tmPrev tmPrevP" aria-hidden="true" style="background:' + bg + ';border-color:' + ln + '">'
            +   '<span class="tmPPh" style="background:' + pn + ';border-color:' + ln + '"><i style="background:' + ac + '"></i></span>'
            +   '<span class="tmPPk">' + ['<b style="background:' + ac + '"></b>', '', '', ''].map(x => '<span style="background:' + pn + ';border-color:' + ln + '">' + x + '</span>').join("") + '</span>'
            +   '<span class="tmPPc">' + bl("", 3) + bl("tmPPt", 6) + bl("", 3) + '</span>'
            + '</span>'
            + '<span class="tmFoot"><span class="tmName">' + esc(p.nome) + '</span><span class="tmSalvo">no início</span></span>'
            + '</button>';
    };
    m.innerHTML = '<div class="tmHead"><span class="tmTitulo">Tema</span><span class="tmAtual"></span></div>'
        + (PAINEIS.length ? '<div class="tmCat"><b>Temas clássicos</b><span>O relatório completo, com todas as opções e configurações.</span></div>' : '')
        + '<div class="tmGrid" role="menu" aria-label="Temas de cores">' + TEMAS.map(cardHtml).join("") + '</div>'
        + (PAINEIS.length ? '<div class="tmCat tmCatP"><b>Painéis de tela única</b><span>Tudo em uma tela; só a lista de vendas rola.</span></div>'
            + '<div class="tmGrid tmGridP" role="menu" aria-label="Painéis de tela única">' + PAINEIS.map(cardPainel).join("") + '</div>' : '');
    m.addEventListener("click", (e) => {
        const alvo = e.target;
        const c = alvo && alvo.closest ? alvo.closest(".tmCard") : null;
        if (!c || !m.contains(c)) return;
        if (c.hasAttribute("data-painel")) { _tmFechar(true); _irPainel(c.getAttribute("data-painel")); return; }
        _escolherTema(c.getAttribute("data-tema"));
        _tmFechar(true);
    });
    document.body.appendChild(m);
    _tmMenu = m;
    _tmMarcarAtual();
    return m;
};
// Posição: abaixo do botão, borda direita alinhada com a dele e sempre dentro da janela; se abaixo
// não cabe (janela baixa) e acima tem mais espaço, abre para cima. Altura limitada, com rolagem interna.
const _tmPosicionar = () => {
    if (!_tmMenu || !btnTema) return;
    const vw = document.documentElement.clientWidth || window.innerWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const margem = 12;
    const larg = Math.max(160, Math.min(700, vw - margem * 2));
    const r = btnTema.getBoundingClientRect();
    const semAncora = !(r.width > 0 || r.height > 0);
    let left = semAncora ? vw - larg - margem : r.right - larg;
    left = Math.max(margem, Math.min(left, vw - larg - margem));
    const baseTop = semAncora ? 56 : r.bottom;
    const abaixo = vh - baseTop - margem - 8;
    const acima = semAncora ? 0 : r.top - margem - 8;
    _tmMenu.style.width = larg + "px";
    _tmMenu.style.left = left + "px";
    if (abaixo >= 300 || abaixo >= acima) {
        _tmMenu.style.top = (baseTop + 8) + "px";
        _tmMenu.style.bottom = "auto";
        _tmMenu.style.maxHeight = Math.max(160, abaixo) + "px";
        _tmMenu.style.transformOrigin = "top right";
    } else {
        _tmMenu.style.top = "auto";
        _tmMenu.style.bottom = (vh - r.top + 8) + "px";
        _tmMenu.style.maxHeight = Math.max(160, acima) + "px";
        _tmMenu.style.transformOrigin = "bottom right";
    }
    _tmAjustar(parseFloat(_tmMenu.style.maxHeight) || 0, larg);
};
// Auto-ajuste (v3.14.0): mede o conteúdo e, se passar da altura disponível, sobe o nível de
// compactação (CSS .tmMenu[data-compacto]) até caber — sem rolagem. Colunas: no nível 1-3,
// as necessárias para 2 linhas de temas; no 4, todos numa linha só (se a largura permitir).
// Cada nível só é aplicado se as colunas couberem na largura (cartão de no mínimo ~92 px).
const _tmAjustar = (disp, larg) => medirSemTransicao(_tmMenu ? _tmMenu.children : [], () => {
    const m = _tmMenu; if (!m) return;
    const grid = m.querySelector(".tmGrid");
    const n = grid ? grid.children.length : 0;
    m.removeAttribute("data-compacto");
    m.style.removeProperty("--tm-cols");
    if (!(disp > 0) || !n) return;
    const cabe = () => m.scrollHeight <= disp + 1;
    if (cabe()) return;
    const util = Math.max(0, larg - 30);
    const colsMax = Math.max(1, Math.floor((util + 8) / (92 + 8)));
    const cols2Linhas = Math.min(colsMax, Math.max(3, Math.ceil(n / 2)));
    const colsUmaLinha = Math.min(colsMax, n);
    for (let nivel = 1; nivel <= 4; nivel++) {
        m.setAttribute("data-compacto", String(nivel));
        let cols = nivel === 4 ? colsUmaLinha : cols2Linhas;
        if (nivel === 4 && cols < n) {
            // Último nível: alarga o menu (mantendo a borda direita) para os temas caberem numa linha.
            const vw = document.documentElement.clientWidth || window.innerWidth || 0;
            const novaLarg = Math.min(Math.max(160, vw - 24), n * 100 + 22);
            if (novaLarg > larg) {
                const dir = (parseFloat(m.style.left) || 0) + larg;
                m.style.width = novaLarg + "px";
                m.style.left = Math.max(12, Math.min(dir - novaLarg, vw - novaLarg - 12)) + "px";
                cols = Math.min(n, Math.max(1, Math.floor((novaLarg - 30 + 8) / 100)));
            }
        }
        m.style.setProperty("--tm-cols", String(cols));
        if (cabe()) return;
    }
    // Nem o nível 4 coube (janela muito baixa): fica no mais compacto, com rolagem interna.
});
const _tmAbrir = () => {
    if (_tmAberto) return;
    _tmConstruir();
    _tmMarcarAtual();
    _perfMarcarMenu();
    _visMarcarMenu();
    _zoomMarcarMenu();
    _recMarcarMenu();
    _tmAberto = true;
    _tmAtualizarBotao();
    _tmPosicionar();
    _tmMenu.classList.add("on");
    void _tmMenu.offsetWidth;
    const alvo = _tmMenu.querySelector('.tmCard[aria-checked="true"]') || _tmMenu.querySelector(".tmCard");
    if (alvo) { try { alvo.focus(); } catch(e) {} }
};
const _tmFechar = (devolverFoco) => {
    if (!_tmAberto) return;
    _tmAberto = false;
    if (_tmMenu) _tmMenu.classList.remove("on");
    _tmAtualizarBotao();
    if (devolverFoco && btnTema) { try { btnTema.focus(); } catch(e) {} }
};
// Aplica um tema (salva, marca no menu, avisa). Id inválido ou já ativo: não faz nada.
const _escolherTema = (id) => {
    const t = _temaPorId(id);
    if (!t) return false;
    // Mesmo tema clássico já na tela, mas com um painel escolhido: volta a valer o clássico.
    if (id === _temaAtual()) {
        if (!_painelSalvo()) return false;
        _limparPainel(); _tmMarcarAtual();
        toast("Tema alterado", t.nome + " (relatório clássico)");
        return true;
    }
    _salvarTema(id);
    _tmMarcarAtual();
    _tmAtualizarBotao();
    toast("Tema alterado", t.nome);
    return true;
};
// Próximo/anterior na ordem da lista (usado pelas ações de atalho "tema:proximo" / "tema:anterior").
const _ciclarTema = (delta) => {
    const n = TEMAS.length;
    if (!n) return;
    const atual = _temaAtual();
    let i = 0;
    for (let k = 0; k < n; k++) { if (TEMAS[k].id === atual) { i = k; break; } }
    _escolherTema(TEMAS[(((i + delta) % n) + n) % n].id);
};
// Vizinho de cima/baixo na grade (pelas posições reais na tela — funciona com 2 ou 3 colunas).
const _tmVizinhoVertical = (cards, atual, dir) => {
    const ra = atual.getBoundingClientRect();
    let melhor = null, melhorD = Infinity;
    for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (c === atual) continue;
        const r = c.getBoundingClientRect();
        const dy = dir > 0 ? r.top - ra.top : ra.top - r.top;
        if (dy < ra.height / 2) continue;
        const dx = Math.abs((r.left + r.width / 2) - (ra.left + ra.width / 2));
        const d = dy * 4 + dx;
        if (d < melhorD) { melhorD = d; melhor = c; }
    }
    return melhor;
};
if (btnTema) {
    btnTema.addEventListener("click", () => { if (_tmAberto) _tmFechar(false); else _tmAbrir(); });
    _tmAtualizarBotao();
}
// Fora do menu e do botão: fecha (pointerdown em captura — pega mouse, toque e caneta).
document.addEventListener("pointerdown", (e) => {
    if (!_tmAberto) return;
    const alvo = e.target;
    if (_tmMenu && _tmMenu.contains(alvo)) return;
    if (btnTema && btnTema.contains(alvo)) return;
    _tmFechar(false);
}, true);
// Teclado (captura, só com o menu aberto): Esc fecha SÓ o menu (stopPropagation impede o Esc global de
// fechar também um modal); Tab fecha e segue; setas/Home/End movem o foco; Enter/Espaço = clique nativo.
document.addEventListener("keydown", (e) => {
    if (!_tmAberto || !_tmMenu) return;
    const k = e.key;
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); _tmFechar(true); return; }
    if (k === "Tab") { _tmFechar(true); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (k !== "ArrowRight" && k !== "ArrowLeft" && k !== "ArrowDown" && k !== "ArrowUp" && k !== "Home" && k !== "End") return;
    const cards = Array.prototype.slice.call(_tmMenu.querySelectorAll(".tmCard"));
    const n = cards.length;
    if (!n) return;
    e.preventDefault();
    const i = cards.indexOf(document.activeElement);
    let alvo = null;
    if (k === "Home") alvo = cards[0];
    else if (k === "End") alvo = cards[n - 1];
    else if (i < 0) alvo = _tmMenu.querySelector('.tmCard[aria-checked="true"]') || cards[0];
    else if (k === "ArrowRight") alvo = cards[(i + 1) % n];
    else if (k === "ArrowLeft") alvo = cards[(i - 1 + n) % n];
    else alvo = _tmVizinhoVertical(cards, cards[i], k === "ArrowDown" ? 1 : -1) || cards[i];
    if (alvo) { try { alvo.focus(); } catch(err) {} }
}, true);
let _tmRaf = 0;
window.addEventListener("resize", () => {
    if (!_tmAberto || _tmRaf) return;
    _tmRaf = requestAnimationFrame(() => { _tmRaf = 0; if (_tmAberto) _tmPosicionar(); });
});

