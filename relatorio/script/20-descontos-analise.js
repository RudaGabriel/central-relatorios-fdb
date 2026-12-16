/* relatorio/script/20-descontos-analise.js — Central de Relatórios FDB · script do relatório clássico: análise de descontos acima do permitido por grupo (trecho comum com os painéis).
   @version 1.4.0
     1.4.0 - 2026-12-16 - Lista de grupos vazia: quadro "Detalhes técnicos do banco" com as colunas e tabelas vistas e botão para copiar; com grupos, informa de onde vêm.
     1.2.0 - 2026-12-10 - Sem a lista do banco, o editor não deixa mais digitar um grupo novo (botão Adicionar desativado); os grupos já salvos continuam editáveis.
     1.1.0 - 2026-12-10 - Lista de grupos vinda do banco: o editor mostra o motivo e as colunas e tabelas parecidas quando a lista fica vazia.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── Descontos acima do permitido, por grupo de itens (v3.43.0) ───────────────────────────────
// Política (config.json → "limitesDesconto", editada em Configurações):
//   { padraoPct: número ou null, grupos: [ { nome, maxPct } ] }
// O nome do grupo é um dos grupos de produto cadastrados no banco do PDV (a lista vem em DADOS.gruposProduto e o
// grupo de cada item em itensDetalhe[].grupo). Um item pertence ao grupo de mesmo nome (sem acento e sem diferença
// de maiúsculas). O item fora de qualquer grupo usa padraoPct (null = sem limite). Quem tem desconto maior que o limite do grupo é "acima do permitido".
// De onde vem o desconto de cada item (o PDV grava o desconto como uma linha própria, de valor negativo):
//   - a linha de desconto logo abaixo de um item vale para esse item;
//   - a linha no fim da venda (com 2 ou mais itens) ou antes do primeiro item vale para TODOS os itens,
//     na mesma proporção (o mesmo % sobre o valor de cada um).
// O % de cada item é o desconto dividido pelo valor do item, sem o desconto. Só leitura: nada vai ao banco.
let _dgGrupos = [];
let _dgPadrao = null;
let _dgVersao = 0;
const _dgNum = v => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
};
const _dgPct2 = n => Math.round(Number(n || 0) * 100) / 100;
const _dgFmtPct = n => String(Math.round(Number(n || 0) * 10) / 10).replace(".", ",");
const _dgNorm = s => normP(String(s == null ? "" : s));
const _dgConfigurar = lim => {
    const grupos = [];
    let padrao = null;
    if (lim && typeof lim === "object" && !Array.isArray(lim)) {
        const p = _dgNum(lim.padraoPct);
        padrao = (p !== null && p >= 0 && p <= 100) ? p : null;
        (Array.isArray(lim.grupos) ? lim.grupos : []).forEach(g => {
            if (!g || typeof g !== "object") return;
            const nome = String(g.nome == null ? "" : g.nome).trim().slice(0, 80);
            const max = _dgNum(g.maxPct);
            if (!nome || max === null || max < 0 || max > 100) return;
            grupos.push({ nome: nome, chave: _dgNorm(nome), maxPct: max });
        });
    }
    _dgGrupos = grupos; _dgPadrao = padrao; _dgVersao++;
};
const _dgAtivo = () => _dgGrupos.length > 0 || _dgPadrao !== null;
// Grupo do item: o grupo de produto do banco (nome igual, sem acento e sem diferença de maiúsculas).
const _dgGrupoDe = (desc, grupoBanco) => {
    const gb = _dgNorm(grupoBanco);
    if (gb) { for (const g of _dgGrupos) { if (g.chave === gb) return g; } }
    return null;
};
const _dgAnalisar = v => {
    if (!v || !_dgAtivo()) return null;
    if (v._dgV === _dgVersao) return v._dg;
    const det = (Array.isArray(v.itensDetalhe) ? v.itensDetalhe : []).filter(i => i && !i.cancelado);
    const prods = [], ajustes = [];
    let _indeterminado = false;   // item sem valor (não é linha de desconto): o desconto não pode ser repartido com segurança
    det.forEach((it, idx) => {
        const val = (it.total !== null && it.total !== undefined && Number.isFinite(Number(it.total))) ? Number(it.total) : null;
        const ehDesc = val !== null ? val < 0 : /\bDESCONTO\b/.test(_dgNorm(it.desc));
        if (val === null && !ehDesc) _indeterminado = true;
        if (ehDesc) { if (val !== null && val < 0) ajustes.push({ valor: -val, apos: prods.length }); }
        else if (val !== null && val > 0) prods.push({ idx: idx, desc: String(it.desc == null ? "" : it.desc).trim(), grupoBanco: String(it.grupo == null ? "" : it.grupo), qtd: String(it.qtd == null ? "" : it.qtd), bruto: val, proprio: 0, geral: 0 });
    });
    let itens = [];
    if (prods.length && ajustes.length && !_indeterminado) {
        const somaBruto = prods.reduce((a, p) => a + p.bruto, 0);
        let geralTotal = 0;
        ajustes.forEach(a => {
            if (a.apos === 0 || (a.apos === prods.length && prods.length >= 2)) geralTotal += a.valor;
            else prods[a.apos - 1].proprio += a.valor;
        });
        itens = prods.map(p => {
            const valor = p.proprio + (somaBruto > 0 ? geralTotal * p.bruto / somaBruto : 0);
            const pct = p.bruto > 0 ? valor / p.bruto * 100 : 0;
            const g = _dgGrupoDe(p.desc, p.grupoBanco);
            const max = g ? g.maxPct : _dgPadrao;
            const acima = valor > 0 && max !== null && _dgPct2(pct) > _dgPct2(max);
            return { idx: p.idx, desc: p.desc, qtd: p.qtd, bruto: p.bruto, valor: valor, pct: pct, grupo: g ? g.nome : "Demais itens", max: max, acima: acima,
                     excesso: acima ? Math.round((valor - p.bruto * max / 100) * 100) / 100 : 0 };
        });
    }
    const acima = itens.filter(i => i.acima);
    const res = { itens: itens, acima: acima, temAcima: acima.length > 0 };
    v._dgV = _dgVersao; v._dg = res;
    return res;
};
// Vendas da lista atual com algum item acima do permitido (a mais recente primeiro, como a lista).
const _dgTodas = () => {
    if (!_dgAtivo()) return [];
    const lista = [];
    (Array.isArray(DADOS.vendas) ? DADOS.vendas : []).forEach(v => { const a = _dgAnalisar(v); if (a && a.temAcima) lista.push({ venda: v, an: a }); });
    lista.sort((x, y) => (String(y.venda._dtKey || "") + " " + String(y.venda.hora || "")).localeCompare(String(x.venda._dtKey || "") + " " + String(x.venda.hora || "")));
    return lista;
};
const _dgResumo = () => {
    const lista = _dgTodas(), porVend = new Map();
    let itens = 0, excesso = 0;
    lista.forEach(e => {
        itens += e.an.acima.length;
        e.an.acima.forEach(i => { excesso += i.excesso; });
        const nome = String(e.venda.vendedor || "(sem vendedor)");
        porVend.set(nome, (porVend.get(nome) || 0) + 1);
    });
    return { lista: lista, vendas: lista.length, itens: itens, excesso: Math.round(excesso * 100) / 100,
             porVendedor: [...porVend.entries()].map(a => ({ nome: a[0], qtd: a[1] })).sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome, "pt-BR")) };
};
// Quantas vendas da lista têm item acima do permitido (barato: usa a análise já guardada em cada venda).
const _dgContar = () => {
    if (!_dgAtivo()) return 0;
    let n = 0;
    (Array.isArray(DADOS.vendas) ? DADOS.vendas : []).forEach(v => { const a = _dgAnalisar(v); if (a && a.temAcima) n++; });
    return n;
};
// Mostra o botão "Descontos" só quando há vendas acima do permitido (no clássico; sem o botão, nada acontece).
const _dgAtualizarBotao = () => {
    const b = document.getElementById("btnDescontos");
    if (!b) return;
    const n = _dgContar();
    b.style.display = n > 0 ? "" : "none";
    const bd = document.getElementById("badgeDescontos");
    if (bd) bd.textContent = n > 0 ? "(" + n + ")" : "";
};
// Texto de um item acima do permitido: "RACAO PREMIUM 15 KG — grupo Rações: 60% de desconto (limite 10%)".
const _dgTextoItem = i => i.desc + " — " + (i.grupo === "Demais itens" ? "demais itens" : "grupo " + i.grupo) + ": " + _dgFmtPct(i.pct) + "% de desconto (limite " + _dgFmtPct(i.max) + "%)";
const _dgTip = an => an && an.temAcima ? "Desconto acima do permitido\n" + an.acima.map(_dgTextoItem).join("\n") : "";
const _dgSvg = tam => '<svg class="dgIco" width="' + tam + '" height="' + tam + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
// Editor da política (usado nas janelas de configurações do clássico e dos painéis). Monta os campos em
// "raiz" e devolve { coletar() }: { ok: true, valor } ou { ok: false, erro, foco } (campo com problema).
// op.grupos = nomes dos grupos de produto que o banco devolveu: o nome do grupo vira uma lista para escolher. Sem
// essa lista (banco que não informa o grupo), não é possível adicionar grupo novo: só os já salvos continuam editáveis.
// As classes dgEd, dgIntro, dgLista, dgGrupo, dgLinha, dgCampo, dgRot, dgPad e dgAdd são estilizadas por
// quem usa; classeInput e classeBotao deixam o editor com a mesma aparência dos demais campos.
const _DG_MAX_GRUPOS = 40;
// Frase de diagnóstico para a lista de grupos vazia: o motivo e os nomes de coluna e de tabela parecidos com grupo.
const _dgTextoDiag = d => {
    if (!d || typeof d !== "object") return "";
    const lst = v => (Array.isArray(v) ? v : []).map(x => String(x)).filter(Boolean).slice(0, 12).join(", ");
    const partes = [];
    if (d.motivo) partes.push(" (" + String(d.motivo).slice(0, 200) + ")");
    const cols = lst(d.colunas), tabs = lst(d.tabelas);
    return partes.join("") + (cols || tabs ? " [" + (cols ? "colunas parecidas em ESTOQUE: " + cols : "") + (cols && tabs ? "; " : "") + (tabs ? "tabelas parecidas: " + tabs : "") + "]" : "");
};
// Detalhes técnicos para a lista de grupos vazia (v1.4.0): tudo o que o sistema viu no banco, só nomes de coluna e de tabela
// (nunca dados), em texto simples para o usuário copiar e enviar ao suporte.
const _dgTextoDetalhes = d => {
    if (!d || typeof d !== "object") return "";
    const lst = (v, n) => (Array.isArray(v) ? v : []).map(x => String(x)).filter(Boolean).slice(0, n);
    const linhas = [];
    if (d.motivo) linhas.push("Motivo: " + String(d.motivo).slice(0, 300));
    const ce = lst(d.colunasEstoque, 150);
    if (ce.length) linhas.push("Colunas da tabela ESTOQUE (" + ce.length + "): " + ce.join(", "));
    const cand = (Array.isArray(d.candidatas) ? d.candidatas : []).slice(0, 12);
    if (cand.length) {
        linhas.push("Tabelas com nome parecido com grupo (" + cand.length + "):");
        cand.forEach(c => linhas.push("  " + String(c && c.tabela || "") + ": " + lst(c && c.colunas, 30).join(", ")));
    } else if (lst(d.tabelas, 12).length) linhas.push("Tabelas com nome parecido com grupo: " + lst(d.tabelas, 12).join(", "));
    const tt = lst(d.todasTabelas, 150);
    if (tt.length) linhas.push("Todas as tabelas do banco (" + tt.length + "): " + tt.join(", "));
    return linhas.join("\n");
};
const _dgEditor = (raiz, lim, op) => {
    op = op || {};
    const cInp = op.classeInput || "input", cBtn = op.classeBotao || "btn";
    const opcoes = [], vistosOp = new Set();
    (Array.isArray(op.grupos) ? op.grupos : []).forEach(n => { const t = String(n == null ? "" : n).replace(/\s+/g, " ").trim(), k = _dgNorm(t); if (t && !vistosOp.has(k)) { vistosOp.add(k); opcoes.push(t); } });
    const comLista = opcoes.length > 0;
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const campo = (rotulo, input, cls) => { const l = el("label", "dgCampo" + (cls ? " " + cls : "")); l.appendChild(el("span", "dgRot", rotulo)); l.appendChild(input); return l; };
    const entrada = (tipo, valor, max, ph, rot) => { const i = el("input", cInp); i.type = tipo; i.value = valor == null ? "" : String(valor); if (max) i.maxLength = max; if (ph) i.placeholder = ph; i.autocomplete = "off"; i.spellcheck = false; if (rot) i.setAttribute("aria-label", rot); return i; };
    // Lista de escolha do grupo: os grupos do sistema; um nome já salvo que não esteja na lista continua escolhível.
    const seletor = atual => {
        const sel = el("select", cInp); sel.setAttribute("aria-label", "Grupo de produtos");
        const o0 = el("option", null, "Escolha o grupo…"); o0.value = ""; sel.appendChild(o0);
        const todos = opcoes.slice();
        // Nome salvo que só difere de uma opção por acento ou maiúscula: seleciona a opção do sistema.
        const igual = atual ? opcoes.find(n => _dgNorm(n) === _dgNorm(atual)) : null;
        if (igual) atual = igual;
        else if (atual && !vistosOp.has(_dgNorm(atual))) todos.unshift(atual);
        todos.forEach(n => { const o = el("option", null, vistosOp.has(_dgNorm(n)) ? n : n + " (não está na lista do sistema)"); o.value = n; sel.appendChild(o); });
        sel.value = atual || "";
        return sel;
    };
    const gruposIni = (lim && Array.isArray(lim.grupos)) ? lim.grupos : [];
    raiz.innerHTML = "";
    raiz.classList.add("dgEd");
    raiz.appendChild(el("div", "dgIntro", (comLista
        ? "Escolha os grupos de produtos do sistema" + (op.fonte ? " (lidos da " + String(op.fonte).slice(0, 200) + ")" : "") + " e defina o desconto máximo permitido de cada um. "
        : "O sistema não encontrou os grupos de produtos no banco" + _dgTextoDiag(op.diagnostico) + ". Por isso não é possível adicionar grupos: o nome do grupo só pode ser escolhido na lista do banco. Os grupos já salvos continuam editáveis. ")
        + "Se um item de uma venda tiver desconto maior que o limite do grupo dele, a venda aparece na área Descontos e ganha um alerta. O desconto lançado logo abaixo de um item vale para esse item; o lançado no fim da venda (com 2 ou mais itens) vale para todos, na mesma proporção."));
    const textoDet = comLista ? "" : _dgTextoDetalhes(op.diagnostico);
    if (textoDet) {
        const det = el("details", "dgDet"), sum = el("summary", null, "Detalhes técnicos do banco (para enviar ao suporte)");
        const pre = el("pre", "dgDetTxt", textoDet); pre.tabIndex = 0;
        const bcp = el("button", cBtn + " dgDetCopiar", "Copiar detalhes"); bcp.type = "button";
        const aviso = el("span", "dgDetAviso"); aviso.setAttribute("role", "status");
        bcp.addEventListener("click", () => {
            const ok = () => { aviso.textContent = "Detalhes copiados."; setTimeout(() => { aviso.textContent = ""; }, 3000); };
            const falha = () => { aviso.textContent = "Não foi possível copiar; selecione o texto acima e copie."; };
            const alternativo = () => { try { const ta = document.createElement("textarea"); ta.value = textoDet; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); const r = document.execCommand("copy"); document.body.removeChild(ta); r ? ok() : falha(); } catch (_) { falha(); } };
            try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(textoDet).then(ok, alternativo); else alternativo(); } catch (_) { alternativo(); }
        });
        const barra = el("div", "dgDetBarra"); barra.appendChild(bcp); barra.appendChild(aviso);
        det.appendChild(sum); det.appendChild(pre); det.appendChild(barra);
        raiz.appendChild(det);
    }
    const lista = el("div", "dgLista");
    raiz.appendChild(lista);
    const linhas = [];
    const add = el("button", cBtn + " dgAdd", "Adicionar grupo"); add.type = "button";
    if (!comLista) add.title = "Indisponível: o banco não informou os grupos de produto.";
    const renumerar = () => { linhas.forEach((l, i) => { l.titulo.textContent = "Grupo " + (i + 1); }); add.disabled = !comLista || linhas.length >= _DG_MAX_GRUPOS; };
    const novaLinha = g => {
        g = g || {};
        const card = el("div", "dgGrupo");
        const cab = el("div", "dgLinha");
        const titulo = el("span", "dgTit");
        const rem = el("button", cBtn + " dgRem", "Remover"); rem.type = "button"; rem.setAttribute("aria-label", "Remover este grupo");
        cab.appendChild(titulo); cab.appendChild(rem);
        const nome = comLista ? seletor(g.nome) : entrada("text", g.nome, 80, "ex.: Rações", "Nome do grupo");
        const max = entrada("text", g.maxPct, 6, "ex.: 10", "Desconto máximo (%)"); max.inputMode = "decimal";
        const lin2 = el("div", "dgLinha");
        lin2.appendChild(campo(comLista ? "Grupo de produtos" : "Nome do grupo", nome, "dgNome"));
        lin2.appendChild(campo("Desconto máximo (%)", max, "dgMax"));
        card.appendChild(cab); card.appendChild(lin2);
        const reg = { card: card, titulo: titulo, nome: nome, max: max };
        rem.addEventListener("click", () => { const i = linhas.indexOf(reg); if (i >= 0) linhas.splice(i, 1); card.remove(); renumerar(); });
        linhas.push(reg); lista.appendChild(card); renumerar();
        return reg;
    };
    gruposIni.slice(0, _DG_MAX_GRUPOS).forEach(g => novaLinha(g));
    add.addEventListener("click", () => { const r = novaLinha({}); r.nome.focus(); });
    raiz.appendChild(add);
    const pad = entrada("text", lim && lim.padraoPct != null ? lim.padraoPct : "", 6, "vazio = sem limite", "Desconto máximo dos demais itens (%)"); pad.inputMode = "decimal";
    const padBox = el("div", "dgPad");
    padBox.appendChild(campo("Demais itens, fora dos grupos: desconto máximo (%)", pad));
    raiz.appendChild(padBox);
    const coletar = () => {
        const falha = (erro, foco) => ({ ok: false, erro: erro, foco: foco });
        const saida = { padraoPct: null, grupos: [] }, nomes = new Set();
        const vp = String(pad.value || "").trim();
        if (vp) { const n = _dgNum(vp); if (n === null || n < 0 || n > 100) return falha("O limite dos demais itens deve ser um número de 0 a 100.", pad); saida.padraoPct = _dgPct2(n); }
        for (let i = 0; i < linhas.length; i++) {
            const l = linhas[i], rot = "Grupo " + (i + 1);
            const nome = String(l.nome.value || "").replace(/\s+/g, " ").trim();
            if (!nome) return falha(rot + (comLista ? ": escolha o grupo de produtos." : ": informe o nome do grupo."), l.nome);
            const chave = _dgNorm(nome);
            if (nomes.has(chave)) return falha("O grupo \"" + nome + "\" já está na lista.", l.nome);
            nomes.add(chave);
            const n = _dgNum(l.max.value);
            if (n === null || n < 0 || n > 100) return falha(rot + " (" + nome + "): o desconto máximo deve ser um número de 0 a 100.", l.max);
            saida.grupos.push({ nome: nome, maxPct: _dgPct2(n) });
        }
        return { ok: true, valor: saida };
    };
    return { coletar: coletar };
};
_dgConfigurar(DADOS.limitesDesconto);
/* ==/BUSCA-COMUM== */

