/* relatorio/script/55-renderizacao.js — Central de Relatórios FDB · script do relatório clássico: motor de renderização assíncrona da tabela.
   @version 1.3.0
     1.3.0 - 2026-12-25 - o topo (com busca, tipo ou vendedor) e o "Total por vendedor" (com busca ou tipo) acompanham o filtro; subtítulo com o total completo desde o início; mensagem quando nada é encontrado.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Motor de renderização assíncrona ────────────────────────────────────────
// Filtro pré-calculado por render (não por item), chunks via setTimeout(0)
// para liberar o event loop entre fatias — elimina travamento em datasets grandes.
// ────────────────────────────────────────────────────────────────────────────
let _renderGen = 0;
// Modo leve (v3.10.0): fatias menores — o navegador volta a responder entre elas
// mais vezes, sem "congelar" a tela de um aparelho fraco num relatório grande.
const _modoLeve = () => document.documentElement.getAttribute("data-perf") === "leve";
const _chunkFirst = () => _modoLeve() ? 40 : 80;  // primeira fatia — síncrona, resposta imediata
const _chunkRest  = () => _modoLeve() ? 50 : 120; // fatias seguintes — agendadas via _sched

// Scheduler: setTimeout(0) libera o event loop entre fatias (melhor que RAF para datasets grandes).
// Em Chrome 94+ usa scheduler.postTask com prioridade "background" para ainda mais eficiência.
const _sched = typeof scheduler !== "undefined" && scheduler.postTask
    ? (fn) => scheduler.postTask(fn, { priority: "background" })
    : (fn) => setTimeout(fn, 0);

// _limparTabelas/_updateCount: standalone — evita recriar closures em cada keypress.
const _limparTabelas = (tb, cards) => {
    if (tb)    tb.innerHTML = "";
    if (cards) cards.innerHTML = "";
};

// Topo (quantidades e totais): com busca, tipo ou vendedor, mostra os valores do filtro; sem filtro, os do dia.
let _topoFiltrado = false;
const _topoDoFiltro = (lista) => {
    const filtrando = !!String(qAtual || "").trim() || tipoBusca !== "todos" || !!vendAtual;
    if (!filtrando && !_topoFiltrado) return;
    _topoFiltrado = filtrando;
    document.querySelectorAll(".top .badge").forEach(b => { if (b.querySelector("#tQtdGer, #tDiaSel")) b.classList.toggle("doFiltro", filtrando); });
    if (!filtrando) { _atualizarCabecalho(); return; }
    const q = { 99: 0, 65: 0, 55: 0 }, v = { 99: 0, 65: 0, 55: 0 }; let total = 0;
    for (const x of lista) { const m = Number(x.modelo || 0); total += Number(x.total || 0); if (m in q) { q[m]++; v[m] += Number(x.total || 0); } }
    const por = (id, t) => { const e = qs(id); if (e) e.textContent = t; };
    por("#tQtdGer", q[99]); por("#tQtdNfce", q[65]); por("#tQtdNfe", q[55]);
    por("#tDiaSel", fmt(total)); por("#tDiaGer", fmt(v[99])); por("#tDiaNfce", fmt(v[65])); por("#tDiaNfe", fmt(v[55]));
};
// Busca ou filtro sem resultado: a lista diz isso, em vez de ficar em branco.
const _avisarListaVazia = (n) => {
    const tb = qs("#tb"), cards = qs("#cards"), texto = DADOS.vendas.length ? "Nenhuma venda encontrada para esta busca ou filtro." : "Ainda não há vendas.";
    if (n) return;
    if (tb) tb.innerHTML = '<tr class="semVendas"><td colspan="7">' + texto + '</td></tr>';
    if (cards) cards.innerHTML = '<p class="semVendas">' + texto + '</p>';
};
const _updateCount = (total_filtradas, soma_total, completo) => {
    const _countEl = qs("#count"); if (!_countEl) return;
    const q2 = String(qAtual || "").trim();
    let txt;
    if (somaSel && somaSel.modo === "ate") {
        txt = total_filtradas + " vendas ― soma " + fmt(soma_total) + " ― até " + fmt(somaSel.alvo);
    } else if (somaSel && q2.startsWith("=")) {
        txt = total_filtradas + " vendas ― soma " + fmt(soma_total) + " ― alvo " + fmt(somaSel.alvo) + (somaSel.tol ? (" ± " + fmt(somaSel.tol)) : "");
    } else {
        txt = total_filtradas + " vendas ― " + fmt(soma_total);
    }
    if (!completo && total_filtradas < DADOS.vendas.length) {
        const restante = DADOS.vendas.length - total_filtradas;
        txt += "  <span style='font-size:12px;opacity:.55;font-weight:400'>(" + total_filtradas + " carregadas, " + restante + " restantes\u2026)</span>";
    }
    _countEl.innerHTML = txt;
};

// Valores grandes (v1.2.0): a coluna do total reserva a largura do maior valor da lista (a largura fixa cortava o total, sem aviso, a partir de R$ 100 mil).
const _ajustarLarguraTotal = () => {
    let n = 0;
    try { for (const v of (DADOS.vendas || [])) { const t = fmt(v.total || 0).length; if (t > n) n = t; } } catch (_) { n = 0; }
    document.documentElement.style.setProperty("--wtot", n > 12 ? Math.ceil(n * 8.8 + 16) + "px" : "");
};
const renderTabela = () => {
    _ajustarLarguraTotal();
    const tb    = qs("#tb");
    const cards = qs("#cards");

    // ── Contexto de filtro calculado UMA vez — não por item ──────────────────
    const raw = String(qAtual || "").trim();
    const ctx = _construirCtxFiltro(raw, vendAtual);

    // ── Atualiza UI de estado (vendedor, contador etc.) ──────────────────────
    const tipoTxt = tipoBusca === "gerencial" ? "Gerencial" : tipoBusca === "nfce" ? "NFC-e" : tipoBusca === "nfe" ? "NF-e" : "Todos";
    qs("#sub").textContent = (vendAtual ? ("Vendedor: " + vendAtual) : "Todos os vendedores") + " • Tipo: " + tipoTxt;
    const vtxt = vendAtual || "Todos";
    qs("#vendSel").textContent = vtxt; qs("#vendSel").setAttribute("data-tip", vtxt);
    const vt = qs("#vendTopTxt"); if (vt) vt.textContent = vtxt;
    const bv = qs("#btnVend");
    if (bv) bv.setAttribute("data-tip", vendAtual ? "Filtrado: " + vendAtual : "Filtrar por vendedor");

    const gen = ++_renderGen; // cancela renders anteriores pendentes
    try { _dshAgendar(); } catch (e) {} // painel detalhado acompanha os mesmos filtros

    // ── Filtra de forma não-bloqueante: fatias de CHUNK_FIRST ────────────────
    // Para datasets pequenos (<= 2×CHUNK_FIRST) faz tudo de uma vez (síncrono).
    // Para datasets grandes, faz a primeira fatia síncrona (para o usuário ver
    // resultado imediato) e agenda o restante com setTimeout(0).
    const dados = DADOS.vendas;
    const total_itens = dados.length;

    const filtradas = [];
    let soma = 0, idx = 0;
    let hTb = "", hCards = "";
    // Fase 1 síncrona: varre todo o array até encontrar CHUNK_FIRST matches (sem limite artificial)
    const CHUNK_FIRST = _chunkFirst(), CHUNK_REST = _chunkRest();
    while (idx < total_itens && filtradas.length < CHUNK_FIRST) {
        const x = dados[idx];
        if (passaFiltroFast(x, idx, ctx)) {
            filtradas.push({ x, i: idx });
            hTb    += _buildRowTb(x);
            hCards += _buildRowCard(x);
            soma   += Number(x.total || 0);
        }
        idx++;
    }

    _limparTabelas(tb, cards);
    if (tb)    tb.innerHTML    = hTb;
    if (cards) cards.innerHTML = hCards;


    // O subtítulo mostra de imediato o total de TODAS as vendas do filtro, e não só o das linhas já desenhadas.
    let nTotal = filtradas.length, sTotal = soma;
    const doFiltro = filtradas.map(o => o.x);
    for (let i = idx; i < total_itens; i++) if (passaFiltroFast(dados[i], i, ctx)) { nTotal++; sTotal += Number(dados[i].total || 0); doFiltro.push(dados[i]); }
    _topoDoFiltro(doFiltro);
    _updateCount(nTotal, sTotal, true);
    _avisarListaVazia(nTotal);
    renderResumoVend();

    // Se já varreu tudo na fase 1, finaliza
    if (idx >= total_itens) return;

    // Fase 2 — continua filtrando e appendando em fatias assíncronas
    const appendFatia = (fromIdx) => {
        if (gen !== _renderGen) return;

        let hTb2 = "", hCards2 = "", added = 0;
        let i2 = fromIdx;
        while (i2 < total_itens && added < CHUNK_REST) {
            const x = dados[i2];
            if (passaFiltroFast(x, i2, ctx)) {
                filtradas.push({ x, i: i2 });
                hTb2    += _buildRowTb(x);
                hCards2 += _buildRowCard(x);
                soma    += Number(x.total || 0);
                added++;
            }
            i2++;
        }

        if (added > 0) {
            if (tb)    tb.insertAdjacentHTML("beforeend", hTb2);
            if (cards) cards.insertAdjacentHTML("beforeend", hCards2);
        }


        if (i2 < total_itens) _sched(() => appendFatia(i2));
    };

    _sched(() => appendFatia(idx));
};

const atualizarSelecaoVendedores=()=>{
    const listaEl = qs("#lista"); if (!listaEl) return;
    listaEl.querySelectorAll('.item').forEach(el => {
        const nome = el.querySelector('.nome')?.textContent;
        if((!vendAtual && nome === "Todos") || (vendAtual && nome === vendAtual)) el.classList.add('sel');
        else el.classList.remove('sel');
    });
};

const renderLista=()=>{
    const base=DADOS.vendas.filter(tipoLinhaOk);
    const porVend=new Map();
    let qtdBase=0,totalBase=0;
    for(const x of base){
        const nome=String(x&&x.vendedor||"").trim()||"(sem vendedor)";
        if(!porVend.has(nome))porVend.set(nome,{vendedor:nome,qtd:0,total:0});
        const it=porVend.get(nome);
        it.qtd++; it.total+=Number(x&&x.total||0);
        qtdBase++; totalBase+=Number(x&&x.total||0);
    }
    const vendedores=[...porVend.values()].sort((a,b)=>a.vendedor.localeCompare(b.vendedor,"pt-BR",{sensitivity:"base"}));
    const mk=(root,apos,filtro)=>{
        if(!root)return;
        root.innerHTML="";
        const f=String(filtro||"").trim().toLowerCase();
        const add=(nome,qtd,total,sel,click)=>{
            const div=document.createElement("div");
            div.className="item"+(sel?" sel":"");
            div.addEventListener("click",()=>{_movTransicao(()=>{click();if(apos)apos(); atualizarSelecaoVendedores();});});
            div.innerHTML='<div class="nome" data-tip="'+esc(nome)+'">'+esc(nome)+'</div><div class="meta"><div class="qtd">Vendas: '+qtd+'</div><div class="tot">'+esc(fmt(total))+'</div></div>';
            root.appendChild(div);
        };
        add("Todos",qtdBase,totalBase,!vendAtual,()=>{vendAtual="";_invalidarCtxCache();calcSomaSel();renderTabela();});
        for(const v of vendedores){
            if(f&&rmAcento(String(v.vendedor||"")).toLowerCase().indexOf(rmAcento(f))<0)continue;
            add(v.vendedor,v.qtd,v.total,vendAtual===v.vendedor,()=>{vendAtual=v.vendedor;_invalidarCtxCache();calcSomaSel();renderTabela();});
        }
    };
    mk(qs("#lista"),null,"");
    mk(qs("#listaVend"),fecharVendedores,vendFiltro);
};

const renderResumoVend=()=>{
    const el=qs("#vendResumo"); if(!el)return;
    let head=el.querySelector(".sb-head");
    if(!head){ head=document.createElement("div"); head.className="sb-head"; head.innerHTML='<div class="sb-title">Total por vendedor</div>'; el.prepend(head); }
    let body=el.querySelector(".sbResumoBody");
    if(!body){ body=document.createElement("div"); body.className="sbResumoBody"; el.appendChild(body); }
    // Com busca ou tipo escolhido, a soma acompanha o filtro (o vendedor marcado não entra: os demais seguem à vista).
    const filtrando=!!String(qAtual||"").trim()||tipoBusca!=="todos"; // o vendedor marcado não filtra esta soma
    head.firstElementChild.textContent=filtrando?"Total por vendedor (filtro)":"Total por vendedor";
    let arr=Array.isArray(DADOS.vendTotaisDia)?DADOS.vendTotaisDia:[];
    if(filtrando){
        const ctx=_construirCtxFiltro(String(qAtual||"").trim(),""), soma=new Map();
        DADOS.vendas.forEach((x,i)=>{ if(!passaFiltroFast(x,i,ctx))return; const n=String(x.vendedor||"").trim()||"(sem vendedor)", o=soma.get(n)||{vendedor:n,geral:0,qtd:0}; o.geral+=Number(x.total||0); o.qtd++; soma.set(n,o); });
        arr=[...soma.values()].sort((a,b)=>b.geral-a.geral);
    }
    if(!arr.length){body.innerHTML='<div style="opacity:.75;padding:6px 2px">'+(filtrando?"Nenhuma venda no filtro":"Sem dados hoje")+'</div>';return;}
    let h="";
    for(const x of arr){
        const nome=String(x&&x.vendedor||"").trim()||"(sem vendedor)";
        const g=Number(x&&x.gerencial||0)||0, n=Number(x&&x.nfce||0)||0, t=(Number(x&&x.geral||0)||0)|| (g+n);
        const dica=filtrando?x.qtd+" venda(s) no filtro":"Gerencial: "+fmt(g)+" · NFC-e: "+fmt(n);
        h+='<div class="rv" data-tip="'+esc(dica)+'"><div class="n">'+esc(nome)+':</div><div class="v">'+esc(fmt(t))+'</div></div>';
    }
    body.innerHTML=h;
};
