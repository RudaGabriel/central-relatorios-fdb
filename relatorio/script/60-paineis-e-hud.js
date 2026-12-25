/* relatorio/script/60-paineis-e-hud.js — Central de Relatórios FDB · script do relatório clássico: movimento, painel detalhado, HUD e painéis minimizáveis.
   @version 1.2.0
     1.2.0 - 2026-12-25 - O tamanho do texto é aplicado até onde a tela comporta; formas de pagamento com acento.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── MOVIMENTO (v3.12.0) — só no modo de desempenho "Completo" ───────────────
const _movLigado = () => document.documentElement.getAttribute("data-perf") === "completo" && !document.documentElement.hasAttribute("data-recarga");
// SAÍDA ANIMADA (v3.20.0): troca de conteúdo (filtro, limpar, painel) com o recurso
// nativo de transição do navegador — o conteúdo antigo sai (desliza e esmaece) enquanto
// o novo entra. Só no modo Completo; sem o recurso (navegador antigo), no Leve ou no
// recarregamento automático, a troca acontece direto, igual antes. Nunca deixa de
// executar fn (nem em erro).
const _movTransicao = (fn) => {
    if (!_movLigado() || typeof document.startViewTransition !== "function") { fn(); return; }
    let feito = false;
    const rodar = () => { if (feito) return; feito = true; fn(); };
    try { document.startViewTransition(() => { try { rodar(); } catch (e) { console.error(e); } }); }
    catch (e) { rodar(); }
};
// Onda de toque: nasce no ponto do clique e se espalha.
document.addEventListener("pointerdown", (e) => {
    if (!_movLigado() || e.button > 0) return;
    const alvo = e.target && e.target.closest ? e.target.closest(".btn, .tmPerfOp, .dshTopoBtn, .radioBusca .radio, .item") : null;
    if (!alvo) return;
    try {
        const r = alvo.getBoundingClientRect();
        const o = document.createElement("span");
        o.className = "movOnda";
        o.style.left = (e.clientX - r.left) + "px";
        o.style.top = (e.clientY - r.top) + "px";
        o.style.width = Math.max(r.width, r.height) * 2.4 + "px";
        alvo.appendChild(o);
        setTimeout(() => { try { o.remove(); } catch (er) {} }, 650);
    } catch (er) {}
}, { passive: true });
// Números contando até o valor (R$ e inteiros). Guarda o último valor de cada
// elemento: ao mudar o filtro, o número desliza do valor antigo para o novo.
const _movUltimos = new Map();
const _movLerValor = (txt) => {
    const t = String(txt || "").trim();
    if (!/^R\$\s*-?[\d.]+,\d{2}$/.test(t)) return null;
    return Number(t.replace(/[^\d,-]/g, "").replace(",", "."));
};
const _movContar = (el, chave) => {
    const final = _movLerValor(el.textContent);
    if (final === null || !Number.isFinite(final)) return;
    const ini = _movUltimos.has(chave) ? _movUltimos.get(chave) : 0;
    _movUltimos.set(chave, final);
    if (!_movLigado() || Math.abs(final - ini) < 0.005) return;
    const dur = 750, t0 = performance.now(), fim = el.textContent;
    const passo = (agora) => {
        if (!el.isConnected) return;
        const p = Math.min(1, (agora - t0) / dur), k = 1 - Math.pow(1 - p, 3);
        el.textContent = p >= 1 ? fim : fmt(ini + (final - ini) * k);
        if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
};
const _movContarPainel = (el) => {
    el.querySelectorAll(".dshVal, .hudGrande, .hudAnelV, .dshLegIt .dshV").forEach((v, i) => {
        const card = v.closest(".dshCard");
        _movContar(v, "dash:" + (card ? card.getAttribute("data-k") : "") + ":" + i);
    });
};
// Total do topo conta na abertura.
setTimeout(() => { try { const t = document.getElementById("tDiaSel"); if (t) _movContar(t, "topo"); } catch (e) {} }, 120);
// Troca de tema com transição de cores.
const _movTrocaTema = () => {
    if (!_movLigado()) return;
    const h = document.documentElement;
    h.classList.add("movTema");
    clearTimeout(_movTrocaTema._t);
    _movTrocaTema._t = setTimeout(() => h.classList.remove("movTema"), 650);
};
// ── PAINEL DETALHADO (v3.11.0) ───────────────────────────────────────────────
// Indicadores e gráficos SVG feitos aqui mesmo (sem biblioteca externa — o
// relatório funciona sem internet). Acompanham os filtros da tela (vendedor,
// tipo e busca): usam exatamente as vendas que a tabela mostra. Só são
// montados com a visualização "Detalhada" ligada (menu Tema → Visualização).
const _dshVisivel = () => document.documentElement.getAttribute("data-vis") === "detalhada";
const _dshNum = v => { const n = Number(String(v == null ? "" : v).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const _dshPct = (v, t) => t > 0 ? v / t * 100 : 0;
const _dshPctTxt = p => (p >= 10 || p === 0 ? Math.round(p) : Math.round(p * 10) / 10).toString().replace(".", ",") + "%";
const _dshCompacto = v => {
    const a = Math.abs(v);
    if (a >= 1e6) return "R$ " + (v / 1e6).toFixed(1).replace(".", ",") + " mi";
    if (a >= 1e4) return "R$ " + Math.round(v / 1e3) + " mil";
    if (a >= 1e3) return "R$ " + (v / 1e3).toFixed(1).replace(".", ",") + " mil";
    return "R$ " + Math.round(v);
};
const _DSH_TIPOS = [
    { modelo: 99, nome: "Gerencial", radio: "gerencial", cor: "var(--dsh-1)" },
    { modelo: 65, nome: "NFC-e",     radio: "nfce",      cor: "var(--dsh-2)" },
    { modelo: 55, nome: "NF-e",      radio: "nfe",       cor: "var(--dsh-3)" }
];
const _DSH_CORES = ["var(--dsh-1)", "var(--dsh-2)", "var(--dsh-3)", "var(--dsh-4)", "var(--dsh-5)", "var(--dsh-6)"];

// Anel de porcentagem (KPI).
const _dshAnel = (pct, cor, tam) => {
    const t = tam || 58, r = t / 2 - 4, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
    return '<svg class="dshRing" width="' + t + '" height="' + t + '" viewBox="0 0 ' + t + ' ' + t + '" aria-hidden="true">'
        + '<circle cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" fill="none" stroke="var(--line-soft)" stroke-width="6"/>'
        + '<circle class="dshArco" cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" fill="none" stroke="' + cor + '" stroke-width="6" stroke-linecap="round"'
        + ' stroke-dasharray="' + (c * p / 100).toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 ' + t / 2 + ' ' + t / 2 + ')"/>'
        + '<text class="dshRingTxt" x="50%" y="50%" text-anchor="middle" dominant-baseline="central">' + esc(_dshPctTxt(p)) + '</text></svg>';
};

// Curva suave (Catmull-Rom → Bézier) por uma lista de pontos.
const _dshCurva = (pts, yMin, yMax) => {
    const lim = (y) => (yMin === undefined ? y : Math.max(yMin, Math.min(yMax, y)));
    if (!pts.length) return "";
    if (pts.length === 1) return "M" + pts[0][0] + "," + pts[0][1];
    let d = "M" + pts[0][0].toFixed(1) + "," + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = lim(p1[1] + (p2[1] - p0[1]) / 6);
        const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = lim(p2[1] - (p3[1] - p1[1]) / 6);
        d += " C" + c1x.toFixed(1) + "," + c1y.toFixed(1) + " " + c2x.toFixed(1) + "," + c2y.toFixed(1) + " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
    }
    return d;
};

// Minigráfico (KPI de faturamento).
const _dshSpark = (vals) => {
    if (vals.length < 2) return "";
    const W = 200, H = 34, mx = Math.max(...vals, 1);
    const pts = vals.map((v, i) => [i * W / (vals.length - 1), H - 3 - (v / mx) * (H - 8)]);
    const linha = _dshCurva(pts, 2, H - 3);
    return '<svg class="dshSpark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">'
        + '<defs><linearGradient id="dshSpG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>'
        + '<path class="dshArea" d="' + linha + ' L' + W + ',' + H + ' L0,' + H + ' Z" fill="url(#dshSpG)"/>'
        + '<path class="dshLinha" d="' + linha + '" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
};

// Gráfico combinado: barras = quantidade de vendas, área/linha = faturamento.
// Gráficos de linha e barras: W é a largura real do cartão (em px), para o texto não encolher junto com o desenho no
// celular; o primeiro desenho usa a largura padrão e _dshAjustarGraficos refaz com a largura medida.
const _dshSaltoRot = (n, iw, larg) => Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / larg))));
const _dshCombo = (bk, W0) => {
    if (!bk.length) return '<div class="dshVazio">Sem horários para montar o gráfico.</div>';
    const maxV = Math.max(...bk.map(b => b.valor), 1), maxQ = Math.max(...bk.map(b => b.qtd), 1);
    // Margem esquerda do tamanho do maior valor do eixo (texto de 12 px: cerca de 7 px por caractere).
    const _rotV = [0, 1, 2, 3, 4].map(k => _dshCompacto(maxV * k / 4)), mLmin = Math.max(...(_rotV.map(t => String(t).length))) * 7 + 12;
    const W = W0 || 760, H = 250, mL = Math.max(54, mLmin), mR = 34, mT = 30, mB = 26, iw = W - mL - mR, ih = H - mT - mB;
    const passo = iw / bk.length, bw = Math.max(4, Math.min(28, passo * 0.5));
    let g = "";
    for (let k = 0; k <= 4; k++) {
        const y = mT + ih - ih * k / 4;
        g += '<line class="dshGrade" x1="' + mL + '" x2="' + (W - mR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>'
            + '<text x="' + (mL - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end">' + esc(_rotV[k]) + '</text>'
            + '<text x="' + (W - mR + 6) + '" y="' + (y + 3).toFixed(1) + '">' + Math.round(maxQ * k / 4) + '</text>';
    }
    let barras = "", rotulos = "";
    const salto = _dshSaltoRot(bk.length, iw, 46);
    const pts = bk.map((b, i) => {
        const cx = mL + passo * i + passo / 2;
        const bh = ih * b.qtd / maxQ;
        if (b.qtd > 0) barras += '<rect class="dshCol" x="' + (cx - bw / 2).toFixed(1) + '" y="' + (mT + ih - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="var(--dsh-2)" fill-opacity=".38" style="animation-delay:' + (i * 25) + 'ms" data-tip="' + esc(b.rot + ": " + b.qtd + " venda(s) · " + fmt(b.valor)) + '"/>';
        if (i % salto === 0) rotulos += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(b.rot) + '</text>';
        return [cx, mT + ih - ih * b.valor / maxV];
    });
    const linha = _dshCurva(pts, mT, mT + ih);
    let pontos = "";
    let iPico = 0; bk.forEach((b, i) => { if (b.valor > bk[iPico].valor) iPico = i; });
    pts.forEach((p, i) => { pontos += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (i === iPico ? 5 : 3) + '" fill="var(--bg-panel)" stroke="var(--accent)" stroke-width="2" data-tip="' + esc(bk[i].rot + ": " + fmt(bk[i].valor) + " em " + bk[i].qtd + " venda(s)") + '"/>'; });
    const pp = pts[iPico], txtPico = "Pico " + _dshCompacto(bk[iPico].valor);
    const lw = txtPico.length * 7.4 + 14, lx = Math.max(mL, Math.min(W - mR - lw, pp[0] - lw / 2)), ly = Math.max(2, pp[1] - 30);
    return '<svg class="dshSvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Faturamento e quantidade de vendas">'
        + '<defs><linearGradient id="dshArG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".38"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>'
        + g + barras
        + '<path class="dshArea" d="' + linha + ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + (mT + ih) + ' L' + pts[0][0].toFixed(1) + ',' + (mT + ih) + ' Z" fill="url(#dshArG)"/>'
        + '<path class="dshLinha" d="' + linha + '" fill="none" stroke="var(--accent)" stroke-width="2.5"/>'
        + pontos + rotulos
        + (bk[iPico].valor > 0 ? '<g class="dshPico"><rect x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" width="' + lw.toFixed(1) + '" height="18" rx="4"/><text x="' + (lx + lw / 2).toFixed(1) + '" y="' + (ly + 12.5).toFixed(1) + '" text-anchor="middle">' + esc(txtPico) + '</text></g>' : '')
        + '</svg>';
};

// Rosca com legenda (tipos e formas de pagamento).
const _dshRosca = (segs, centroV, centroS) => {
    const tot = segs.reduce((a, s) => a + s.valor, 0);
    if (!(tot > 0)) return '<div class="dshVazio">Sem valores no filtro atual.</div>';
    const T = 150, r = 56, c = 2 * Math.PI * r;
    let acc = 0, arcos = "";
    segs.forEach((s) => {
        const f = s.valor / tot;
        if (f <= 0) return;
        const vis = Math.max(0, c * f - (segs.length > 1 ? 2 : 0));
        arcos += '<circle class="dshArco" cx="' + T / 2 + '" cy="' + T / 2 + '" r="' + r + '" fill="none" stroke="' + s.cor + '" stroke-width="18"'
            + ' stroke-dasharray="' + vis.toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-c * acc).toFixed(2) + '" transform="rotate(-90 ' + T / 2 + ' ' + T / 2 + ')"'
            + ' data-tip="' + esc(s.nome + ": " + fmt(s.valor) + " (" + _dshPctTxt(f * 100) + ")") + '"/>';
        acc += f;
    });
    let leg = "";
    segs.forEach(s => {
        leg += '<div class="dshLegIt"' + (s.tipo ? ' data-tipo="' + esc(s.tipo) + '" data-tip="Filtrar a tabela por ' + esc(s.nome) + '"' : '') + '>'
            + '<span class="dshDot" style="background:' + s.cor + '"></span><span class="dshNome">' + esc(s.nome) + '</span>'
            + '<span class="dshV">' + esc(fmt(s.valor)) + '</span><span class="dshP">' + esc(_dshPctTxt(_dshPct(s.valor, tot))) + '</span></div>';
    });
    return '<div class="dshRosca"><svg viewBox="0 0 ' + T + ' ' + T + '" aria-hidden="true">'
        + '<circle cx="' + T / 2 + '" cy="' + T / 2 + '" r="' + r + '" fill="none" stroke="var(--line-soft)" stroke-width="18"/>' + arcos
        + '<text class="dshRoscaV" x="50%" y="47%" text-anchor="middle">' + esc(centroV) + '</text>'
        + '<text class="dshRoscaS" x="50%" y="60%" text-anchor="middle">' + esc(centroS) + '</text></svg>'
        + '<div class="dshLeg">' + leg + '</div></div>';
};

// Barras horizontais (ranking de vendedores, produtos).
const _dshBarras = (itens, opc) => {
    if (!itens.length) return '<div class="dshVazio">' + esc((opc && opc.vazio) || "Sem dados no filtro atual.") + '</div>';
    const mx = Math.max(...itens.map(i => i.valor), 1);
    return '<div class="dshBarras">' + itens.map((it, k) =>
        '<div class="dshBarra' + (it.vend !== undefined ? ' dshClic' : '') + (it.sel ? ' dshSel' : '') + '"' + (it.vend !== undefined ? ' data-vend="' + esc(it.vend) + '"' : '') + ' data-tip="' + esc(it.tip || it.nome) + '">'
        + '<span class="dshNome">' + esc(it.nome) + '</span>'
        + '<span class="dshTrilho"><span class="dshEnch" style="display:block;width:' + Math.max(2, it.valor / mx * 100).toFixed(1) + '%;animation-delay:' + (k * 40) + 'ms;' + (it.cor ? 'background:' + it.cor : '') + '"></span></span>'
        + '<span class="dshV">' + esc(it.txt) + (it.extra ? '<small>' + esc(it.extra) + '</small>' : '') + '</span></div>'
    ).join("") + '</div>';
};

// Agrega as vendas do filtro atual.
const _dshDados = () => {
    const rows = DADOS.vendas.filter((x, i) => passaFiltro(x, i));
    const r = { rows, total: 0, qtd: rows.length, tipos: new Map(), vend: new Map(), formas: new Map(), prod: new Map(), dias: new Set(), maior: null };
    for (const x of rows) {
        const v = _dshNum(x.total);
        r.total += v;
        const m = Number(x.modelo || 0);
        const t = r.tipos.get(m) || { valor: 0, qtd: 0 }; t.valor += v; t.qtd++; r.tipos.set(m, t);
        const nv = String(x.vendedor || "").trim() || "(sem vendedor)";
        const vv = r.vend.get(nv) || { valor: 0, qtd: 0 }; vv.valor += v; vv.qtd++; r.vend.set(nv, vv);
        if (!r.maior || v > _dshNum(r.maior.total)) r.maior = x;
        if (x._dtKey) r.dias.add(x._dtKey);
        const fv = x.formasValores && typeof x.formasValores === "object" ? Object.entries(x.formasValores).filter(e => _dshNum(e[1]) > 0) : [];
        if (fv.length) { for (const [f, val] of fv) { const nf = String(f || "").trim().toUpperCase() || "OUTRAS"; r.formas.set(nf, (r.formas.get(nf) || 0) + _dshNum(val)); } }
        else if (v > 0) r.formas.set("NÃO IDENTIFICADA", (r.formas.get("NÃO IDENTIFICADA") || 0) + v);
        for (const it of (Array.isArray(x.itensDetalhe) ? x.itensDetalhe : [])) {
            if (!it || it.cancelado) continue;
            const d = String(it.desc || "").trim(); const tv = it.total === null || it.total === undefined ? null : _dshNum(it.total);
            if (!d || (tv !== null && tv < 0) || /\bDESCONTO\b|\bACR[EÉ]SCIMO\b/i.test(d)) continue;
            const p = r.prod.get(d) || { valor: 0, qtd: 0, temValor: false };
            p.qtd += _dshNum(it.qtd) || 1; if (tv !== null) { p.valor += tv; p.temValor = true; }
            r.prod.set(d, p);
        }
    }
    // Faturamento/quantidade por hora (um dia) ou por dia (período).
    const bk = [];
    if (r.dias.size > 1) {
        const mp = new Map();
        for (const x of rows) { const k = x._dtKey || "?"; const b = mp.get(k) || { valor: 0, qtd: 0 }; b.valor += _dshNum(x.total); b.qtd++; mp.set(k, b); }
        [...mp.keys()].filter(k => k !== "?").sort().forEach(k => { const p = k.split("-"); bk.push({ rot: (p[2] || "") + "/" + (p[1] || ""), valor: mp.get(k).valor, qtd: mp.get(k).qtd }); });
        r.porDia = true;
    } else {
        const hs = new Array(24).fill(null).map(() => ({ valor: 0, qtd: 0 }));
        let hMin = 24, hMax = -1;
        for (const x of rows) {
            const m = String(x.hora || "").match(/^(\d{1,2}):/); if (!m) continue;
            const h = Math.min(23, parseInt(m[1], 10)); hs[h].valor += _dshNum(x.total); hs[h].qtd++;
            hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
        }
        for (let h = hMin; h <= hMax; h++) bk.push({ rot: String(h).padStart(2, "0") + "h", valor: hs[h].valor, qtd: hs[h].qtd });
    }
    r.bk = bk;
    return r;
};

// ── Painel no estilo HUD (tema "HUD Ciano") — v3.11.0 ───────────────────────
// Mesmos dados, desenho próprio inspirado em painéis de controle futuristas:
// anéis grossos de porcentagem, barras sólidas com linhas-guia verticais, linha
// tracejada com marcadores vazados, tabela de estatísticas com faixas e
// vendedores em anéis com a porcentagem numa caixa.
const _hudAnel = (pct, tam, rot) => {
    const t = tam || 104, r = t / 2 - 8, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
    return '<svg class="hudAnel" width="' + t + '" height="' + t + '" viewBox="0 0 ' + t + ' ' + t + '" aria-hidden="true">'
        + '<circle cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" fill="none" stroke="#dbeafe" stroke-opacity=".88" stroke-width="7"/>'
        + '<circle class="dshArco" cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" fill="none" stroke="var(--accent)" stroke-width="9"'
        + ' stroke-dasharray="' + (c * p / 100).toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 ' + t / 2 + ' ' + t / 2 + ')"/>'
        + '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="hudAnelTxt">' + esc(rot || _dshPctTxt(p)) + '</text></svg>';
};
const _hudBarras = (bk, W0) => {
    if (!bk.length) return '<div class="dshVazio">Sem horários para montar o gráfico.</div>';
    const W = W0 || 760, H = 240, mL = 16, mR = 34, mT = 14, mB = 26, iw = W - mL - mR, ih = H - mT - mB;
    const maxQ = Math.max(...bk.map(b => b.qtd), 1), passo = iw / bk.length, bw = Math.max(6, Math.min(56, passo * 0.62));
    let g = "";
    for (let k = 0; k <= 3; k++) {
        const y = mT + ih - ih * k / 3;
        g += '<line x1="' + mL + '" x2="' + (W - mR) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="rgba(219,234,254,.14)"/>'
            + '<text x="' + (W - mR + 6) + '" y="' + (y + 3).toFixed(1) + '" class="hudMini">' + Math.round(maxQ * k / 3) + '</text>';
    }
    let corpo = "";
    const salto = _dshSaltoRot(bk.length, iw, 46);
    bk.forEach((b, i) => {
        const cx = mL + passo * i + passo / 2, bh = ih * b.qtd / maxQ;
        corpo += '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + mT + '" y2="' + (mT + ih) + '" stroke="rgba(219,234,254,.28)"/>';
        if (b.qtd > 0) corpo += '<rect class="dshCol" x="' + (cx - bw / 2).toFixed(1) + '" y="' + (mT + ih - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="var(--accent)" style="animation-delay:' + (i * 30) + 'ms" data-tip="' + esc(b.rot + ": " + b.qtd + " venda(s) · " + fmt(b.valor)) + '"/>';
        if (i % salto === 0) corpo += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="hudEixo">' + esc(b.rot) + '</text>';
    });
    return '<svg class="dshSvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Vendas por hora">' + g + corpo
        + '<line x1="' + mL + '" x2="' + (W - mR) + '" y1="' + (mT + ih) + '" y2="' + (mT + ih) + '" stroke="rgba(219,234,254,.55)"/></svg>';
};
const _hudLinha = (bk, W0) => {
    if (bk.length < 2) return '<div class="dshVazio">Poucos horários para a linha.</div>';
    const W = W0 || 520, H = 230, mL = 44, mR = 14, mT = 18, mB = 26, iw = W - mL - mR, ih = H - mT - mB;
    let acc = 0; const acum = bk.map(b => (acc += b.valor));
    const mx = Math.max(acc, 1);
    let g = "";
    for (let k = 1; k <= 10; k++) {
        if (k % 2) continue;
        const y = mT + ih - ih * k / 10;
        g += '<text x="' + (mL - 8) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" class="hudMini">' + (k * 10) + '%</text>';
    }
    const pts = acum.map((v, i) => [mL + iw * i / (bk.length - 1), mT + ih - ih * v / mx]);
    let marc = "";
    const salto = _dshSaltoRot(bk.length, iw, 64);
    pts.forEach((p, i) => {
        if (i % salto === 0 || i === pts.length - 1) {
            marc += '<line x1="' + p[0].toFixed(1) + '" x2="' + p[0].toFixed(1) + '" y1="' + mT + '" y2="' + (mT + ih) + '" stroke="rgba(219,234,254,.22)" stroke-dasharray="3 4"/>'
                + '<text x="' + p[0].toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="hudEixo">' + esc(bk[i].rot) + '</text>';
        }
        marc += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4.5" fill="#0a1626" stroke="#dbeafe" stroke-width="1.6" data-tip="' + esc("Até " + bk[i].rot + ": " + fmt(acum[i]) + " (" + _dshPctTxt(_dshPct(acum[i], mx)) + " do dia)") + '"/>';
    });
    return '<svg class="dshSvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Faturamento acumulado">'
        + '<line x1="' + mL + '" x2="' + mL + '" y1="' + (mT - 6) + '" y2="' + (mT + ih) + '" stroke="rgba(219,234,254,.55)"/>'
        + '<line x1="' + mL + '" x2="' + (W - mR) + '" y1="' + (mT + ih) + '" y2="' + (mT + ih) + '" stroke="rgba(219,234,254,.55)"/>'
        + g + '<path class="dshLinha" d="' + pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ") + '" fill="none" stroke="#9cc6e8" stroke-width="2.6" stroke-dasharray="14 7" stroke-linecap="round"/>' + marc + '</svg>';
};
const _hudRender = (d, el) => {
    const tot = d.total, ticket = d.qtd ? tot / d.qtd : 0;
    const vendArr = [...d.vend.entries()].map(([nome, o]) => ({ nome, ...o })).sort((a, b) => b.valor - a.valor);
    const top = vendArr[0];
    let h = "";
    // Anéis de participação + resumo
    h += '<div class="dshCard dshW4 hudAneis"><div class="dshTit">Participação no faturamento</div><div class="hudAneisLin">';
    for (const tp of _DSH_TIPOS) {
        const o = d.tipos.get(tp.modelo) || { valor: 0, qtd: 0 };
        h += '<div class="hudAnelIt" data-tipo="' + tp.radio + '" data-tip="' + esc(tp.nome + ": " + fmt(o.valor) + " em " + o.qtd + " venda(s) — clique para filtrar") + '">' + _hudAnel(_dshPct(o.valor, tot)) + '<div class="hudAnelNome">' + tp.nome + '</div><div class="hudAnelV">' + esc(fmt(o.valor)) + '</div></div>';
    }
    h += '<div class="hudAnelIt" data-tip="' + esc(top ? top.nome + ": " + fmt(top.valor) : "") + '">' + _hudAnel(top ? _dshPct(top.valor, tot) : 0) + '<div class="hudAnelNome">Destaque</div><div class="hudAnelV">' + esc(top ? top.nome : "—") + '</div></div>';
    h += '</div></div>';
    h += '<div class="dshCard dshW2 hudResumo"><div class="dshTit">Estatísticas do filtro</div>'
        + '<div class="hudGrande">' + esc(fmt(tot)) + '</div><div class="hudLinhaTxt">' + d.qtd + ' venda(s) · ticket médio <b>' + esc(fmt(ticket)) + '</b></div>'
        + (d.maior ? '<div class="hudLinhaTxt">Maior venda <b>' + esc(fmt(_dshNum(d.maior.total))) + '</b> · ' + esc(_tipoLabel(d.maior) + " " + (d.maior.numero || "")) + '</div>' : '')
        + _dshSpark(d.bk.map(b => b.valor)) + '</div>';
    // Barras sólidas + tabela por hora
    h += '<div class="dshCard dshW4"><div class="dshTit">' + (d.porDia ? "Vendas por dia" : "Vendas por hora") + '<span class="dshExtra">nº de vendas</span></div>' + _dshGraf(W => _hudBarras(d.bk, W), 760) + '</div>';
    const linhasTab = d.bk.filter(b => b.qtd > 0).slice(-8).reverse();
    h += '<div class="dshCard dshW2"><div class="dshTit">' + (d.porDia ? "Por dia" : "Por hora") + '<span class="dshExtra">mais recentes</span></div>'
        + (linhasTab.length ? '<div class="hudTab">' + linhasTab.map(b => '<div class="hudTabLin"><span>' + esc(b.rot) + '</span><span>' + b.qtd + ' venda(s)</span><b>' + esc(fmt(b.valor)) + '</b></div>').join("") + '</div>' : '<div class="dshVazio">Sem vendas.</div>') + '</div>';
    // Linha acumulada + rosca de pagamentos + vendedores
    h += '<div class="dshCard dshW3"><div class="dshTit">Faturamento acumulado<span class="dshExtra">% do total ao longo do ' + (d.porDia ? "período" : "dia") + '</span></div>' + _dshGraf(W => _hudLinha(d.bk, W), 520) + '</div>';
    const formas = [...d.formas.entries()].sort((a, b) => b[1] - a[1]);
    const segs = formas.slice(0, 5).map(([n, v], i) => ({ nome: _NOMES_FORMA[n] || (n.charAt(0) + n.slice(1).toLowerCase()), valor: v, cor: ["#22d3ee", "#7dd3fc", "#bae6fd", "#0ea5e9", "#e0f2fe"][i] }));
    if (formas.length > 5) segs.push({ nome: "Outras", valor: formas.slice(5).reduce((a, f) => a + f[1], 0), cor: "#38bdf8" });
    h += '<div class="dshCard dshW3 hudPag"><div class="dshTit">Formas de pagamento</div>' + _dshRosca(segs, _dshCompacto(formas.reduce((a, f) => a + f[1], 0)), "PAGO") + '</div>';
    h += '<div class="dshCard dshW6"><div class="dshTit">Vendedores<span class="dshExtra">clique para filtrar</span></div><div class="hudVends">'
        + (vendArr.length ? vendArr.slice(0, 8).map(v => '<div class="hudVend dshBarra' + (v.nome !== "(sem vendedor)" ? ' dshClic' : '') + (vendAtual && v.nome === vendAtual ? ' dshSel' : '') + '" data-vend="' + esc(v.nome === "(sem vendedor)" ? "" : v.nome) + '" data-tip="' + esc(v.nome + ": " + fmt(v.valor) + " em " + v.qtd + " venda(s)") + '">'
            + '<span class="hudCaixa">' + esc(_dshPctTxt(_dshPct(v.valor, tot))) + '</span>' + _hudAnel(_dshPct(v.valor, tot), 74, String(v.qtd)) + '<span class="hudVendNome">' + esc(v.nome) + '</span><span class="hudVendV">' + esc(fmt(v.valor)) + '</span></div>').join("") : '<div class="dshVazio">Sem vendedores.</div>')
        + '</div></div>';
    el.innerHTML = h;
};
// ── Minimizar / restaurar painéis (v3.11.0) ─────────────────────────────────
// Botão SVG no título de cada painel; barra no topo com "minimizar tudo". Estado
// salvo no navegador (por título do painel) — sobrevive às atualizações.
const LS_DASH_MIN = "fdb_dash_min", LS_DASH_TUDO = "fdb_dash_tudo";
const _SVG_MIN = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const _SVG_REST = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><line x1="4" y1="9" x2="20" y2="9"/></svg>';
const _dshMinLer = () => { try { const a = JSON.parse(localStorage.getItem(LS_DASH_MIN) || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, 60) : []; } catch (e) { return []; } };
const _dshMinSalvar = (a) => { try { localStorage.setItem(LS_DASH_MIN, JSON.stringify(a.slice(0, 60))); } catch (e) {} };
const _dshTudoMin = () => { try { return localStorage.getItem(LS_DASH_TUDO) === "1"; } catch (e) { return false; } };
const _dshChave = (card) => {
    const t = card.querySelector(".dshTit");
    const txt = t ? (t.childNodes[0] && t.childNodes[0].nodeType === 3 ? t.childNodes[0].nodeValue : t.textContent) : "";
    return rmAcento(String(txt || "").trim().toLowerCase()).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "painel";
};
const _dshBotao = (min, rotulo) => '<button type="button" class="dshMinBtn" aria-pressed="' + (min ? "true" : "false") + '" data-tip="' + (min ? "Restaurar " : "Minimizar ") + esc(rotulo) + '" aria-label="' + (min ? "Restaurar " : "Minimizar ") + esc(rotulo) + '">' + (min ? _SVG_REST : _SVG_MIN) + '</button>';
const _dshDecorar = (el) => {
    const mins = _dshMinLer();
    const tudo = _dshTudoMin();
    el.classList.toggle("dshTudoMin", tudo);
    el.querySelectorAll(".dshCard").forEach(card => {
        const k = _dshChave(card);
        card.setAttribute("data-k", k);
        const min = mins.indexOf(k) >= 0;
        card.classList.toggle("dshMin", min);
        const tit = card.querySelector(".dshTit");
        if (tit && !tit.querySelector(".dshMinBtn")) tit.insertAdjacentHTML("beforeend", _dshBotao(min, "painel"));
    });
    const qtdMin = el.querySelectorAll(".dshCard.dshMin").length;
    el.insertAdjacentHTML("afterbegin", '<div class="dshTopo"><span class="dshTopoTit">Painel detalhado</span>'
        + (qtdMin && !tudo ? '<span class="dshTopoInfo">' + qtdMin + ' painel(is) minimizado(s)</span>' : '')
        + '<button type="button" class="dshTopoBtn" data-acao="' + (tudo ? "restaurar-tudo" : "minimizar-tudo") + '">' + (tudo ? _SVG_REST + "Restaurar painel" : _SVG_MIN + "Minimizar painel") + '</button>'
        + (qtdMin && !tudo ? '<button type="button" class="dshTopoBtn" data-acao="restaurar-cards">' + _SVG_REST + 'Restaurar todos</button>' : '')
        + '</div>');
};
const _dshMinAlternar = (card) => {
    const k = card.getAttribute("data-k"); if (!k) return;
    const mins = _dshMinLer(); const i = mins.indexOf(k);
    if (i >= 0) mins.splice(i, 1); else mins.push(k);
    _dshMinSalvar(mins);
    _dshRender();
};
document.addEventListener("click", (e) => {
    const alvo = e.target && e.target.closest ? e.target : null;
    if (!alvo || !alvo.closest("#dash")) return;
    const bMin = alvo.closest(".dshMinBtn");
    if (bMin) { e.stopPropagation(); const card = bMin.closest(".dshCard"); if (card) _movTransicao(() => _dshMinAlternar(card)); return; }
    const bTopo = alvo.closest(".dshTopoBtn");
    if (bTopo) {
        e.stopPropagation();
        const ac = bTopo.getAttribute("data-acao");
        if (ac === "minimizar-tudo") { try { localStorage.setItem(LS_DASH_TUDO, "1"); } catch (er) {} }
        else if (ac === "restaurar-tudo") { try { localStorage.removeItem(LS_DASH_TUDO); } catch (er) {} }
        else if (ac === "restaurar-cards") _dshMinSalvar([]);
        _movTransicao(() => _dshRender());
    }
}, true);
let _dshTimer = 0, _dshPrimeira = !document.documentElement.hasAttribute("data-recarga"), _dshUltChave = "";
// Registro dos gráficos do último desenho: cada um é refeito com a largura real do cartão (texto sempre em 12 px ou mais).
let _dshGrafs = [];
const _dshGraf = (fn, W) => { _dshGrafs.push({ fn: fn, W: W }); return '<div class="dshGraf" data-g="' + (_dshGrafs.length - 1) + '">' + fn(W) + '</div>'; };
const _dshAjustarGraficos = (el) => {
    el.querySelectorAll(".dshGraf[data-g]").forEach(box => {
        const g = _dshGrafs[+box.getAttribute("data-g")];
        const w = Math.round(box.clientWidth || 0);
        if (!g || !(w > 0)) return;
        const W = Math.max(240, Math.min(1600, w));
        if (Math.abs(W - g.W) < 8) return;
        try { box.innerHTML = g.fn(W); g.W = W; } catch (e) { /* mantém o desenho padrão */ }
    });
};
const _dshRender = () => {
    _dshGrafs = [];
    const el = document.getElementById("dash");
    if (!el || !_dshVisivel()) return;
    let d;
    try { d = _dshDados(); } catch (e) { el.innerHTML = '<div class="dshCard dshW6"><div class="dshVazio">Não foi possível montar o painel: ' + esc(e.message) + '</div></div>'; return; }
    const _chaveFiltro = vendAtual + "|" + tipoBusca;
    if (_dshUltChave !== _chaveFiltro) { if (_dshUltChave && typeof _movLigado === "function" && _movLigado()) _dshPrimeira = true; _dshUltChave = _chaveFiltro; }
    if (document.documentElement.getAttribute("data-theme") === "hud") {
        el.classList.toggle("dshAnim", _dshPrimeira);
        _hudRender(d, el);
        _dshAjustarGraficos(el);
        _dshDecorar(el);
        try { _movContarPainel(el); } catch (e) {}
        _dshPrimeira = false;
        return;
    }
    const tot = d.total;
    const ticket = d.qtd ? tot / d.qtd : 0;
    const vendArr = [...d.vend.entries()].map(([nome, o]) => ({ nome, ...o })).sort((a, b) => b.valor - a.valor);
    const top = vendArr[0];
    const pico = d.bk.reduce((a, b) => (!a || b.valor > a.valor ? b : a), null);
    let h = "";
    // KPIs
    h += '<div class="dshCard dshKpi"><div class="dshTit">Faturamento' + (pico && pico.valor > 0 ? '<span class="dshExtra">pico ' + esc(pico.rot) + '</span>' : '') + '</div>'
        + '<div class="dshVal" data-tip="' + esc(fmt(tot)) + '">' + esc(fmt(tot)) + '</div><div class="dshSub"><b>' + d.qtd + '</b> venda(s)</div>' + _dshSpark(d.bk.map(b => b.valor)) + '</div>';
    h += '<div class="dshCard dshKpi"><div class="dshTit">Ticket médio</div><div class="dshVal">' + esc(fmt(ticket)) + '</div>'
        + (d.maior ? '<div class="dshSub" data-tip="Maior venda: ' + esc(_tipoLabel(d.maior) + " " + (d.maior.numero || "") + " · " + (d.maior.vendedor || "")) + '">Maior: <b>' + esc(fmt(_dshNum(d.maior.total))) + '</b> · ' + esc(String(d.maior.numero || "")) + '</div>' : '<div class="dshSub">—</div>') + '</div>';
    for (const tp of _DSH_TIPOS) {
        const o = d.tipos.get(tp.modelo) || { valor: 0, qtd: 0 };
        h += '<div class="dshCard dshKpi" data-tipo="' + tp.radio + '" data-tip="Filtrar a tabela por ' + tp.nome + '" style="cursor:pointer"><div class="dshTit">' + tp.nome + '</div>'
            + '<div class="dshVal">' + esc(fmt(o.valor)) + '</div>'
            + '<div class="dshKpiLin">' + _dshAnel(_dshPct(o.valor, tot), tp.cor, 46) + '<div class="dshSub"><b>' + o.qtd + '</b> venda(s)<br>do total do filtro</div></div></div>';
    }
    h += '<div class="dshCard dshKpi"><div class="dshTit">Destaque</div>'
        + (top ? '<div class="dshVal" style="font-size:clamp(13px,1.05vw,17px)" data-tip="' + esc(top.nome) + '">' + esc(top.nome) + '</div>'
            + '<div class="dshKpiLin">' + _dshAnel(_dshPct(top.valor, tot), "var(--dsh-4)", 46) + '<div class="dshSub"><b>' + esc(fmt(top.valor)) + '</b><br>' + top.qtd + ' venda(s)</div></div>' : '<div class="dshSub">—</div>') + '</div>';
    // Gráfico combinado + rosca por tipo
    h += '<div class="dshCard dshW4"><div class="dshTit">' + (d.porDia ? "Faturamento e vendas por dia" : "Faturamento e vendas por hora")
        + '<span class="dshExtra">área: faturamento · barras: nº de vendas</span></div>' + _dshGraf(W => _dshCombo(d.bk, W), 760) + '</div>';
    h += '<div class="dshCard dshW2"><div class="dshTit">Participação por tipo</div>'
        + _dshRosca(_DSH_TIPOS.map(tp => ({ nome: tp.nome, valor: (d.tipos.get(tp.modelo) || { valor: 0 }).valor, cor: tp.cor, tipo: tp.radio })).filter(s => s.valor > 0), _dshCompacto(tot), "TOTAL") + '</div>';
    // Ranking, formas, produtos
    h += '<div class="dshCard dshW2"><div class="dshTit">Ranking de vendedores<span class="dshExtra">clique para filtrar</span></div>'
        + _dshBarras(vendArr.slice(0, 8).map(v => ({ nome: v.nome, valor: v.valor, txt: fmt(v.valor), extra: _dshPctTxt(_dshPct(v.valor, tot)), vend: v.nome === "(sem vendedor)" ? "" : v.nome, sel: vendAtual && v.nome === vendAtual, tip: v.nome + ": " + fmt(v.valor) + " em " + v.qtd + " venda(s)" }))) + '</div>';
    const formas = [...d.formas.entries()].sort((a, b) => b[1] - a[1]);
    const formasSeg = formas.slice(0, 5).map(([n, v], i) => ({ nome: _NOMES_FORMA[n] || (n.charAt(0) + n.slice(1).toLowerCase()), valor: v, cor: _DSH_CORES[i] }));
    if (formas.length > 5) formasSeg.push({ nome: "Outras", valor: formas.slice(5).reduce((a, f) => a + f[1], 0), cor: "var(--dsh-6)" });
    const totFormas = formas.reduce((a, f) => a + f[1], 0);
    h += '<div class="dshCard dshW2"><div class="dshTit">Formas de pagamento</div>' + _dshRosca(formasSeg, _dshCompacto(totFormas), "PAGO") + '</div>';
    const prods = [...d.prod.entries()].map(([nome, o]) => ({ nome, ...o })).sort((a, b) => (b.temValor || a.temValor ? b.valor - a.valor : 0) || b.qtd - a.qtd).slice(0, 8);
    const qtdTxt = q => (Math.round(q * 100) / 100).toString().replace(".", ",");
    h += '<div class="dshCard dshW2"><div class="dshTit">Produtos mais vendidos</div>'
        + _dshBarras(prods.map((p, i) => ({ nome: p.nome, valor: p.temValor ? p.valor : p.qtd, txt: p.temValor ? fmt(p.valor) : qtdTxt(p.qtd) + " un.", extra: p.temValor ? qtdTxt(p.qtd) + " un." : "", cor: "linear-gradient(90deg, var(--dsh-2), var(--dsh-1))", tip: p.nome + ": " + qtdTxt(p.qtd) + " un." + (p.temValor ? " · " + fmt(p.valor) : "") })), { vazio: "Sem detalhe de itens nas vendas do filtro." }) + '</div>';
    el.classList.toggle("dshAnim", _dshPrimeira);
    el.innerHTML = h;
    _dshAjustarGraficos(el);
    _dshDecorar(el);
    try { _movContarPainel(el); } catch (e) {}
    _dshPrimeira = false;
};
// Mudou a largura da tela (girar o celular, redimensionar a janela): refaz só os gráficos, na nova largura.
let _dshTimerLarg = 0;
window.addEventListener("resize", () => {
    clearTimeout(_dshTimerLarg);
    _dshTimerLarg = setTimeout(() => { try { const el = document.getElementById("dash"); if (el && _dshVisivel()) _dshAjustarGraficos(el); } catch (e) {} }, 150);
}, { passive: true });
const _dshAgendar = () => {
    if (!_dshVisivel()) return;
    clearTimeout(_dshTimer);
    _dshTimer = setTimeout(() => { try { _dshRender(); } catch (e) {} }, 60);
};
// Cliques: vendedor do ranking filtra a tabela; tipo (KPI/legenda) marca o filtro de tipo.
document.addEventListener("click", (e) => {
    const alvo = e.target && e.target.closest ? e.target : null;
    if (!alvo || !alvo.closest("#dash")) return;
    const bv = alvo.closest(".dshBarra[data-vend]");
    if (bv) {
        const nome = bv.getAttribute("data-vend") || "";
        _movTransicao(() => {
            vendAtual = vendAtual === nome ? "" : nome;
            _invalidarCtxCache(); calcSomaSel(); renderTabela(); atualizarSelecaoVendedores();
        });
        return;
    }
    const bt = alvo.closest("[data-tipo]");
    if (bt) {
        const tp = bt.getAttribute("data-tipo");
        const rb = document.querySelector('input[name="tipoBusca"][value="' + (tipoBusca === tp ? "todos" : tp) + '"]');
        if (rb) { rb.checked = true; rb.dispatchEvent(new Event("change", { bubbles: true })); }
    }
});
// Visualização (menu Tema): "simplificada" (padrão) ou "detalhada".
const _visPref = () => document.documentElement.getAttribute("data-vis") === "detalhada" ? "detalhada" : "simplificada";
const _visEscolher = (v) => _movTransicao(() => _visAplicar(v));
const _visAplicar = (v) => {
    const val = v === "detalhada" ? "detalhada" : "simplificada";
    try { localStorage.setItem("fdb_vis", val); } catch (e) {}
    document.documentElement.setAttribute("data-vis", val);
    if (val === "detalhada") { _dshPrimeira = true; _dshRender(); }
    else { const el = document.getElementById("dash"); if (el) el.innerHTML = ""; }
    try { _visMarcarMenu(); } catch (e) {}
    try { window.dispatchEvent(new Event("resize")); } catch (e) {}
    try { toast("Visualização", val === "detalhada" ? "Detalhada — painel com gráficos acima da tabela." : "Simplificada — somente a tabela."); } catch (e) {}
};
// Tamanho do texto no celular (menu Tema): 80% a 140%, de 10 em 10. Salvo no aparelho.
const ZOOM_NIVEIS = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4];
// Celular e computador guardam o tamanho separado (fdb_zoom_mob / fdb_zoom_pc).
const _zoomEhCel = () => { try { return window.matchMedia("(max-width: 680px)").matches; } catch (e) { return false; } };
const _zoomVar = () => _zoomEhCel() ? "--zoom-mob" : "--zoom-pc";
const _zoomChave = () => _zoomEhCel() ? "fdb_zoom_mob" : "fdb_zoom_pc";
// Escolha guardada neste aparelho. O valor aplicado pode ser menor: ver _zoomAjustar.
const _zoomAtual = () => { let v = 1; try { v = parseFloat(localStorage.getItem(_zoomChave())); } catch (e) {} return ZOOM_NIVEIS.indexOf(v) >= 0 ? v : 1; };
let _zoomEfetivo = 1;
// TAMANHO DO TEXTO ATÉ ONDE A TELA COMPORTA (computador): o zoom amplia a página, mas o layout continua calculado
// para a largura inteira; acima de 100%, colunas se sobrepunham e botões saíam da tela. Lista o que está cortado.
const _zoomProblemas = () => {
    const p = new Set();
    document.querySelectorAll(".tableWrap thead th").forEach((th, i) => { if (th.offsetParent && th.scrollWidth > th.clientWidth + 1) p.add("th" + i); });
    const itens = document.querySelector(".tableWrap thead th:last-child");
    if (itens && itens.offsetParent && itens.getBoundingClientRect().width < 170) p.add("itens");
    const tabela = document.querySelector(".tableWrap table");
    for (let el = tabela && tabela.parentElement, n = 0; el && n < 2; el = el.parentElement, n++) if (el.scrollWidth > el.clientWidth + 1) p.add("rolagem" + n);
    if (tabela && tabela.parentElement.getBoundingClientRect().height < 200) p.add("altura");
    const limpar = document.getElementById("limparTabela"), acoes = limpar && limpar.parentElement;
    if (acoes && acoes.scrollWidth > acoes.clientWidth + 1) p.add("acoes");
    const fila = document.querySelector(".top .right");
    if (fila) {
        const meios = [...fila.children].filter(e => e.offsetParent).map(e => e.offsetTop + e.offsetHeight / 2);
        if (meios.length > 1 && Math.max(...meios) - Math.min(...meios) > 20) p.add("linhas");
    }
    document.querySelectorAll(".dshKpi .dshVal, .dshKpi .dshTit").forEach((e, i) => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) p.add("cartao" + i); });
    return p;
};
const _zoomAjustar = () => {
    if (_zoomEhCel()) { _zoomEfetivo = _zoomAtual(); return; }
    const escolhido = _zoomAtual(), h = document.documentElement.style;
    const aplicar = (z) => {
        if (z === 1) h.removeProperty("--zoom-pc"); else h.setProperty("--zoom-pc", String(z));
        if (typeof window.__ajustarTopo === "function") window.__ajustarTopo();
    };
    medirSemTransicao([document.querySelector(".app")], () => {
        let z = escolhido;
        if (escolhido > 1) {
            aplicar(1);
            const base = _zoomProblemas(); // o que já acontece em 100% não é motivo para reduzir
            for (;;) {
                aplicar(z);
                if (z <= 1 || [..._zoomProblemas()].every(k => base.has(k))) break;
                z = Math.max(1, Math.round((z - 0.05) * 100) / 100);
            }
        } else aplicar(z);
        _zoomEfetivo = z;
    });
    _zoomMarcarMenu();
};
let _zoomEspera = 0;
const _zoomAgendar = () => { clearTimeout(_zoomEspera); _zoomEspera = setTimeout(() => { try { _zoomAjustar(); } catch (e) { /* aparência: nunca derruba a página */ } }, 120); };
window.__zoomAjustar = _zoomAgendar;
window.addEventListener("resize", _zoomAgendar, { passive: true });
window.addEventListener("load", _zoomAgendar);
try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(_zoomAgendar).catch(() => {}); } catch (e) {}
_zoomAgendar();
const _zoomPasso = (dir) => {
    const i = ZOOM_NIVEIS.indexOf(_zoomAtual());
    const novo = dir === 0 ? 1 : ZOOM_NIVEIS[Math.max(0, Math.min(ZOOM_NIVEIS.length - 1, (i < 0 ? 2 : i) + (dir > 0 ? 1 : -1)))];
    const cel = _zoomEhCel(), chave = _zoomChave(), vr = _zoomVar(), h = document.documentElement.style;
    try { if (novo === 1) localStorage.removeItem(chave); else localStorage.setItem(chave, String(novo)); } catch (e) {}
    if (novo === 1) { h.removeProperty(vr); if (cel) h.removeProperty("--zoom-bar"); }
    else { h.setProperty(vr, String(novo)); if (cel) h.setProperty("--zoom-bar", String(Math.min(novo, 1.2))); }
    _zoomMarcarMenu();
    // Sem disparar "resize": o menu fica parado sob o dedo (A+ / A− várias vezes seguidas);
    // só os textos de "uma linha só" são reajustados ao novo tamanho.
    try { if (typeof window.__linhaUnica === "function") window.__linhaUnica(); } catch (e) {}
    try {
        _zoomAjustar();
        if (!cel && _zoomEfetivo < novo) toast("Tamanho do texto", "Limitado a " + Math.round(_zoomEfetivo * 100) + "% nesta tela, para nada ficar cortado.");
    } catch (e) {}
};
const _zoomMarcarMenu = () => {
    const m = document.getElementById("cfgTela"); if (!m) return;
    const z = _zoomAtual();
    const est = m.querySelector(".tmZoomEstado"); if (est) est.textContent = Math.round(z * 100) + "%" + (!_zoomEhCel() && _zoomEfetivo < z ? " (nesta tela: " + Math.round(_zoomEfetivo * 100) + "%)" : "");
    m.querySelectorAll(".tmZoomOp").forEach(b => {
        const d = parseInt(b.getAttribute("data-zoom"), 10) || 0;
        b.disabled = (d < 0 && z <= ZOOM_NIVEIS[0]) || (d > 0 && z >= ZOOM_NIVEIS[ZOOM_NIVEIS.length - 1]);
        if (d === 0) b.setAttribute("aria-pressed", z === 1 ? "true" : "false");
    });
};
