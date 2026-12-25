/* relatorio/script/94-recarga-e-celular.js — Central de Relatórios FDB · script do relatório clássico: recarga sem piscar e uma linha só no celular.
   @version 1.3.0
     1.3.0 - 2026-12-24 - Medição do layout sem transições (os botões do topo deixam de piscar).
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── RECARREGAMENTO SEM PISCAR (v3.19.0) ─────────────────────────────────────
// Antes de recarregar sozinha (venda nova), a página guarda rolagem e filtros; a nova
// os aplica antes do 1º desenho (filtros) e logo depois (rolagem, quando a lista já
// tem altura). Chamado pelo script do servidor (window.__antesRecarga).
// v3.27.1: { limpar: true } (recarga automática com "Recarregar relatório ao detectar
// mudanças" LIGADO) guarda só o necessário para não piscar — a página volta limpa, como
// um F5: sem busca, filtro de tipo/vendedor, rolagem nem janelas abertas.
window.__antesRecarga = (opcoes) => {
    try {
        if (opcoes && opcoes.limpar) {
            sessionStorage.setItem("__recarga_auto__", JSON.stringify({ ts: Date.now(), url: location.pathname + location.search, limpo: true }));
            return;
        }
        const tb = document.querySelector("table");
        sessionStorage.setItem("__recarga_auto__", JSON.stringify({
            ts: Date.now(), url: location.pathname + location.search,
            y: Math.round(window.scrollY || 0), tabela: tb ? Math.round(tb.scrollTop || 0) : 0,
            // posição DENTRO da lista (o topo pode mudar de altura na tela nova)
            lista: (() => { const tw = document.querySelector(".tableWrap"); return tw ? Math.round(-tw.getBoundingClientRect().top) : null; })(),
            conteudo: (() => { const c = document.querySelector(".content"); return c ? Math.round(c.scrollTop || 0) : 0; })(),
            q: String((qs("#q") || {}).value || ""), tipo: tipoBusca, vend: vendAtual
        }));
    } catch (e) {}
};
const _recInfo = window.__recargaInfo || null;
if (_recInfo && _recInfo.limpo) {
    // Recarga "limpa": garante a busca vazia mesmo se o navegador tentar devolver o texto.
    try { if (qs("#q")) qs("#q").value = ""; } catch (e) {}
} else if (_recInfo) {
    try {
        const rq = String(_recInfo.q || "").slice(0, 500);
        if (rq && qs("#q")) { qs("#q").value = rq; qAtual = rq.trim(); qInc = parseBusca(qAtual).inc; }
        const rt = String(_recInfo.tipo || "todos");
        const rb = document.querySelector('input[name="tipoBusca"][value="' + rt.replace(/[^a-z0-9-]/gi, "") + '"]');
        if (rb && rt !== "todos") { rb.checked = true; tipoBusca = rt; }
        const rv = String(_recInfo.vend || "");
        if (rv && DADOS.vendas.some(x => x && x.vendedor === rv)) vendAtual = rv;
        _invalidarCtxCache(); calcSomaSel();
    } catch (e) {}
}
renderTudo();
fixHead();
if (_recInfo) {
    try { _atualizarXLimpar(); } catch (e) {}
    // A lista é desenhada em fatias e o topo ainda se ajusta (letra/linhas): reaplica a
    // posição a cada quadro por 1,5 s — relativa ao início da lista, não absoluta. Se a
    // pessoa tocar/rolar nesse meio-tempo, para na hora (nunca briga com o dedo).
    const t0 = Date.now();
    let mexeu = false;
    const parar = () => { mexeu = true; };
    ["touchstart", "wheel", "pointerdown", "keydown"].forEach(ev => window.addEventListener(ev, parar, { passive: true, once: true, capture: true }));
    const rolar = () => {
        if (mexeu) return;
        try {
            const tb = document.querySelector("table"), ct = document.querySelector(".content"), tw = document.querySelector(".tableWrap");
            if (typeof _recInfo.lista === "number" && _recInfo.lista > 0 && tw) {
                const alvo = Math.round(tw.getBoundingClientRect().top + window.scrollY + _recInfo.lista);
                if (Math.abs(window.scrollY - alvo) > 1) window.scrollTo(0, alvo);
            } else if (_recInfo.y > 0 && Math.abs(window.scrollY - _recInfo.y) > 1) window.scrollTo(0, _recInfo.y);
            if (tb && _recInfo.tabela > 0 && Math.abs(tb.scrollTop - _recInfo.tabela) > 1) tb.scrollTop = _recInfo.tabela;
            if (ct && _recInfo.conteudo > 0 && Math.abs(ct.scrollTop - _recInfo.conteudo) > 1) ct.scrollTop = _recInfo.conteudo;
        } catch (e) { return; }
        if (Date.now() - t0 < 1500) requestAnimationFrame(rolar);
    };
    requestAnimationFrame(rolar);
    // Tirar o atributo faria o navegador disparar AGORA as animações de entrada de tudo
    // que já está na tela (piscaria aos 1,5 s). Então os elementos atuais ficam com
    // animação desligada no próprio elemento; os que surgirem depois (lista refeita ao
    // filtrar, painel) animam normal. Janelas e menu ficam de fora (abrem com animação).
    setTimeout(() => {
        try {
            // (durante o atributo toda animação lê "none", então não dá para escolher pelo
            // estilo calculado: vale para tudo dentro da página; janelas/menu/avisos ficam fora de .app)
            document.querySelectorAll(".app, .app *").forEach(el => { el.style.animation = "none"; });
        } catch (e) {}
        document.documentElement.removeAttribute("data-recarga");
    }, 1500);
}
// div.top agora existe (criado por renderTudo).
// Chama iniciar() de forma síncrona: observador registrado +
// executarVerificacao() disparada imediatamente com layout já computado.
if (typeof window.__nc_iniciarResize === "function") {
    window.__nc_iniciarResize();
    delete window.__nc_iniciarResize;
}
// ── UMA LINHA SÓ NO CELULAR (v3.18.0) ───────────────────────────────────────
// Até 680 px: badges do topo, título e contagem da tabela e os dados de cada venda
// tentam ficar numa linha só — se o texto não cabe, a letra diminui (até um mínimo);
// só se nem assim couber, volta ao tamanho normal e quebra linha. Leituras e escritas
// de layout em lote (2-3 cálculos por rodada, não um por elemento). No PC, desfaz tudo.
(() => {
    const MQ = window.matchMedia ? window.matchMedia("(max-width: 680px)") : null;
    const alvosFixos = () => Array.prototype.slice.call(document.querySelectorAll(".top .badges > .badge, .tableTitle, #count"));
    const MIN = (el) => el.classList.contains("tableTitle") ? 11 : 8.5;
    const transborda = (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 0.5;
    const desfazer = (els) => els.forEach(el => { if (el.hasAttribute("data-linha")) { el.style.fontSize = ""; el.style.whiteSpace = ""; el.removeAttribute("data-linha"); } });
    const ajustar = (els) => {
        els = els.filter(el => el && el.isConnected && el.offsetParent !== null);
        if (!els.length) return;
        els.forEach(el => { el.style.fontSize = ""; el.style.whiteSpace = "nowrap"; el.setAttribute("data-linha", "1"); });
        const base = els.map(el => parseFloat(getComputedStyle(el).fontSize) || 12);
        const med = els.map(el => [el.scrollWidth, el.clientWidth]);
        const tam = els.map((el, i) => {
            const sw = med[i][0], cw = med[i][1];
            if (!(cw > 0) || sw <= cw + 0.5) return 0;
            return Math.max(MIN(el), Math.floor(base[i] * cw / sw * 10) / 10);
        });
        els.forEach((el, i) => { if (tam[i]) el.style.fontSize = tam[i] + "px"; });
        // 2ª tentativa (arredondamentos, espaçamento entre letras): meio pixel a menos.
        const quase = els.map((el, i) => tam[i] && transborda(el) && tam[i] - 0.5 >= MIN(el));
        els.forEach((el, i) => { if (quase[i]) el.style.fontSize = (tam[i] - 0.5) + "px"; });
        // Nem no mínimo coube: tamanho normal e quebra de linha.
        const naoCabe = els.map(el => transborda(el));
        els.forEach((el, i) => { if (naoCabe[i]) { el.style.fontSize = ""; el.style.whiteSpace = "normal"; } });
    };
    const ehCelular = () => !!(MQ && MQ.matches);
    let rafTudo = 0, rafCards = 0, obs = null;
    // As escritas do próprio ajuste (style dos badges) também viram "mutação": descarta
    // esses avisos logo depois, senão o observador chamaria o ajuste em laço.
    const descartarProprios = () => { try { if (obs) obs.takeRecords(); } catch (_) {} };
    const tudo = () => {
        if (rafTudo) return;
        rafTudo = requestAnimationFrame(() => {
            rafTudo = 0;
            try {
                const cards = Array.prototype.slice.call(document.querySelectorAll("#cards .cardMeta, #cards .cardPay"));
                if (!ehCelular()) desfazer(alvosFixos().concat(cards));
                else { const els = alvosFixos().concat(cards); medirSemTransicao(els, () => ajustar(els)); }
            } catch (_) { /* cosmético — nunca derruba a página */ }
            descartarProprios();
        });
    };
    // Cartões novos (a lista é desenhada em fatias): só os que ainda não foram ajustados.
    const novosCards = () => {
        if (rafCards || !ehCelular()) return;
        rafCards = requestAnimationFrame(() => {
            rafCards = 0;
            try { const els = Array.prototype.slice.call(document.querySelectorAll("#cards .cardMeta:not([data-linha]), #cards .cardPay:not([data-linha])")); medirSemTransicao(els, () => ajustar(els)); } catch (_) {}
        });
    };
    try {
        const cardsEl = document.getElementById("cards");
        if (cardsEl) new MutationObserver(novosCards).observe(cardsEl, { childList: true });
        obs = new MutationObserver((lista) => {
            // Mudanças de estilo nos próprios badges vêm dos ajustes de layout (este e o
            // antigo do topo, que oculta a hora) — reagir a elas criaria um laço entre os
            // dois. Textos e as partes do total aparecendo/sumindo, sim, pedem novo ajuste.
            if (lista.some(r => r.type !== "attributes" || !(r.target.classList && r.target.classList.contains("badge")))) tudo();
        });
        const badges = document.querySelector(".top .badges"); if (badges) obs.observe(badges, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["style"] });
        const sub = document.getElementById("sub"); if (sub) obs.observe(sub, { childList: true, characterData: true, subtree: true });
        const cnt = document.getElementById("count"); if (cnt) obs.observe(cnt, { childList: true, characterData: true, subtree: true });
        window.addEventListener("resize", tudo, { passive: true });
        if (MQ && MQ.addEventListener) MQ.addEventListener("change", tudo);
        try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(tudo).catch(() => {}); } catch (_) {}
        window.__linhaUnica = tudo;
        tudo(); setTimeout(tudo, 600);
    } catch (_) {}
})();

// ── BOTÕES DO TOPO SEM DESCER DE LINHA ──────────────────────────────────────
// Acima de 680 px, quando a busca, os tipos e os botões não cabem em uma linha, primeiro
// Ajuda, Descontos e Auto-teste ficam só com o ícone (e o contador); se ainda não couber,
// os demais botões também. O balão de cada um diz o que ele faz.
(() => {
    try {
        const topo = document.querySelector(".top"), fila = topo && topo.querySelector(".right");
        if (!fila) return;
        const quebrou = () => {
            const meios = [...fila.children].filter(e => e.offsetParent).map(e => e.offsetTop + e.offsetHeight / 2);
            return meios.length > 1 && Math.max(...meios) - Math.min(...meios) > 20;
        };
        const ajustar = () => medirSemTransicao([topo], () => {
            topo.classList.remove("compacto1", "compacto");
            if (window.innerWidth <= 680 || !quebrou()) return;
            topo.classList.add("compacto1");
            if (quebrou()) topo.classList.add("compacto");
        });
        window.__ajustarTopo = ajustar;
        let pendente = 0;
        const agendar = () => { if (!pendente) pendente = requestAnimationFrame(() => { pendente = 0; ajustar(); }); };
        // Auto-teste, Descontos e os contadores aparecem depois: a fileira é observada e ajustada antes do desenho da tela
        // (o ajuste só muda classes do topo, fora da fileira, e por isso não se chama novamente).
        new MutationObserver(ajustar).observe(fila, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["style"] });
        window.addEventListener("resize", agendar, { passive: true });
        try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendar).catch(() => {}); } catch (_) {}
        ajustar(); setTimeout(ajustar, 600);
    } catch (_) {}
})();
