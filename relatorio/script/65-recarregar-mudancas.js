/* relatorio/script/65-recarregar-mudancas.js — Central de Relatórios FDB · script do relatório clássico: recarregar ao detectar mudanças.
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Recarregar ao detectar mudanças (v3.23.0) ──────────────────────────────
// Por aparelho (localStorage). Desligado: o script do servidor mostra "Há vendas
// novas" + Atualizar em vez de recarregar (ver window.__recargaAutoDesligada no <head>).
const _recLigada = () => !(typeof window.__recargaAutoDesligada === "function" && window.__recargaAutoDesligada());
const _recMarcarMenu = () => {
    const m = document.getElementById("cfgTela"); if (!m) return;
    const lig = _recLigada();
    const cb = m.querySelector("#tmRecAuto"); if (cb) cb.checked = lig;
    const est = m.querySelector(".tmRecEstado"); if (est) est.textContent = lig ? "Automática" : "Manual";
};
const _recEscolher = (ligar) => {
    try { localStorage.setItem("fdb_recarga_auto", ligar ? "1" : "0"); } catch (e) {}
    _recMarcarMenu();
    toast("Atualização", ligar ? "A cada nova venda, a página será recarregada e os filtros e janelas serão limpos (como no F5)." : "As novas vendas continuarão sendo incluídas, sem recarregar a página.");
    try { if (typeof window.__srvRecargaMudou === "function") window.__srvRecargaMudou(!!ligar); } catch (e) {}
};
const _visMarcarMenu = () => {
    const m = document.getElementById("cfgTela"); if (!m) return;
    const v = _visPref();
    m.querySelectorAll(".tmVisOp").forEach(b => b.setAttribute("aria-checked", b.getAttribute("data-vis") === v ? "true" : "false"));
};
const renderTudo=()=>{
    renderTabela();
    // Sidebar e resumo são menos urgentes — adiados para não disputar o thread
    // com a renderização da tabela principal
    _sched(()=>{ renderLista(); renderResumoVend(); });
};

const abrirModal=x=>{
    linhaAtual=x;
    const tipoLabel=_tipoLabel(x);
    qs("#mTitulo").textContent=tipoLabel+" "+(x.numero||"");
    qs("#mSub").textContent="Vendedor: "+(x.vendedor||"")+(x.caixa?(" | Caixa: "+x.caixa):"")+(x.cliente?(" | Cliente: "+x.cliente):"");
    const body=qs("#mBody"); body.innerHTML="";

    // mk — cria um kv compacto; data-tip é aplicado depois via JS (só se truncar)
    const mk=(k,v,extra)=>{
        const d=document.createElement("div"); d.className="kv kvCompact";
        const _vs=String(v??"");
        // esc(k) por defesa em profundidade: hoje só recebe literais fixos
        // ("Tipo","Número" etc — nunca dado vindo do banco), mas escapar
        // sempre elimina o risco de alguém passar um valor dinâmico aqui no
        // futuro sem perceber que k não era escapado.
        d.innerHTML='<div class="k">'+esc(k)+'</div><div class="v mono'+(extra?" "+extra:"")+'" data-fullval="'+esc(_vs)+'">'+esc(_vs)+'</div>';
        return d;
    };

    // Grid 2 colunas para os campos de info da venda (Tipo, Número, Hora, Total, etc.)
    const kvGrid=document.createElement("div"); kvGrid.className="kvCompactGrid";
    kvGrid.appendChild(mk("Tipo", tipoLabel));
    kvGrid.appendChild(mk("Número", String(x.numero||"")));
    if(x.modelo===55&&x.cliente) kvGrid.appendChild(mk("Cliente", x.cliente));
    if(x.modelo===55&&x.natureza) kvGrid.appendChild(mk("Natureza", x.natureza));
    if(x.caixa) kvGrid.appendChild(mk("Caixa", String(x.caixa||"")));
    if(x.hora){
        // Hora + data do documento (ex.: "16:43 19/05/26"); sem data válida, só a hora.
        const _dtDoc=_dataCurta(x._dtKey);
        const _kvHora=mk("Hora", String(x.hora||"").substring(0,5)+(_dtDoc?" "+_dtDoc:""));
        _kvHora.classList.add("kvHora"); // no celular ocupa a linha inteira (ver CSS .kvHora)
        kvGrid.appendChild(_kvHora);
    }
    kvGrid.appendChild(mk("Total", fmt(x.total||0)));
    // Formas: se tiver valores por forma, exibe "PIX: R$ X | Dinheiro: R$ Y"
    const _fv = x.formasValores || {};
    const _fvEntries = Object.entries(_fv).filter(([,v]) => Number(v) > 0);
    const _formasStr = (_fvEntries.length > 1 && x.modelo !== 55)
        ? _fvEntries.map(([f, v]) => _acentoPag(f) + ": " + fmtN(v)).join("  |  ")
        : _acentoPag(x.pagamentos);
    kvGrid.appendChild(mk("Formas", _formasStr));
    // Desconto acima do permitido (v3.43.0): faixa no alto, com os itens e os limites dos grupos.
    const _anModal=_dgAnalisar(x);
    if(_anModal&&_anModal.temAcima){
        const _nota=document.createElement("div"); _nota.className="dgNota"; _nota.setAttribute("role","alert");
        _nota.innerHTML=_dgSvg(18)+'<div class="dgNotaTxt"><b>Desconto acima do permitido</b><ul>'+_anModal.acima.map(i=>'<li>'+esc(_dgTextoItem(i))+'</li>').join("")+'</ul></div>';
        body.appendChild(_nota);
    }
    body.appendChild(kvGrid);

    // kv de itens: ocupa o espaço restante com scroll interno + footer fixo (full width)
    const kv=document.createElement("div"); kv.className="kv kvItens kvCompact";
    kv.innerHTML='<div class="k">Itens</div><div class="v" style="overflow:hidden;min-height:0;display:flex;flex-direction:column;gap:0;"></div>';

    const _det = (x.itensDetalhe || []).filter(i => !i.cancelado);
    if (_det.length > 0) {
        let rows = "";
        let somaFinal = 0;
        let temPreco   = false;
        // Soma apenas os itens com valor positivo — base para calcular o % de cada desconto
        const somaPositiva = _det.reduce((acc, it) =>
            (it.total !== null && Number.isFinite(it.total) && it.total > 0)
                ? acc + it.total : acc, 0);
        const _marcaDg = new Set(((_anModal && _anModal.acima) || []).map(i => i.idx));
        // Desconto lançado antes do primeiro item aparece abaixo dele, sem quantidade (não é um item vendido).
        const _ordem = _det.map((it, i) => ({ it, i }));
        const _iItem = _ordem.findIndex(o => !(o.it.total !== null && o.it.total < 0));
        if (_iItem > 0) _ordem.splice(0, _iItem + 1, _ordem[_iItem], ..._ordem.slice(0, _iItem));
        for (const { it, i: _iDg } of _ordem) {
            const _linhaAcima = _marcaDg.has(_iDg);
            const _isDesc = it.total !== null && it.total < 0;
            if (it.total !== null && Number.isFinite(it.total)) { somaFinal += it.total; temPreco = true; }
            // Percentual de desconto relativo ao total dos itens positivos
            const _pctStr = (_isDesc && somaPositiva > 0)
                ? ' (' + _fmtPctDesc(Math.abs(it.total) / somaPositiva * 100) + '%)'
                : '';
            const _precoCell = it.total !== null
                ? '<td class="ipreco'+(_isDesc?' desc':'')+'">'+(_isDesc?'−':'')+fmt(Math.abs(it.total))+_pctStr+'</td>'
                : '<td class="ipreco" style="color:var(--text-muted)">—</td>';
            // data-tip NÃO é definido aqui — só será adicionado via JS se o texto realmente truncar
            rows += '<tr'+(_linhaAcima?' class="iacima"':'')+'>'
                + '<td class="iqtd">'+(_isDesc?'':esc(it.qtd)+'×')+'</td>'
                + '<td class="idesc" data-fulldesc="'+esc(it.desc)+'">'+(_linhaAcima?'<span class="dgIcoLinha" data-tip="Desconto acima do permitido">'+_dgSvg(12)+'</span>':'')+esc(it.desc)+'</td>'
                + _precoCell
                + '</tr>';
        }

        // Scroll container para as linhas dos itens
        const scrollDiv = document.createElement("div");
        scrollDiv.className = "itensDetalheScroll";
        const tbl = document.createElement("table");
        tbl.className = "itensDetalheList";
        tbl.innerHTML = '<tbody>'+rows+'</tbody>';
        scrollDiv.appendChild(tbl);
        kv.lastChild.appendChild(scrollDiv);

        // Footer sempre visível com o total — fora do scroll
        if (temPreco) {
            const footDiv = document.createElement("div");
            footDiv.className = "itensDetalheFoot";
            footDiv.innerHTML = '<span class="ilabel">Total dos itens</span><span class="itotal mono">'+fmt(somaFinal)+'</span>';
            kv.lastChild.appendChild(footDiv);
        }
    } else {
        const fb = document.createElement("div");
        fb.style.cssText = "color:var(--text-muted);font-size:12px;padding:8px 0";
        fb.textContent = x.is_recebimento ? "Recebimento de Título / Conta" : "Sem itens registrados";
        kv.lastChild.appendChild(fb);
    }
    body.appendChild(kv);

    // Oculta botão gerencial em NF-e
    const bGer=qs("#copiarModalGer");
    if(bGer) bGer.style.display=(x.modelo===99)?"flex":"none";
    const b=qs("#copiarModal"); if(b)b.style.display="flex";
    const b2=qs("#copiarModalSemItens"); if(b2)b2.style.display="flex";
    qs("#ov").classList.add("on"); qs("#ov").setAttribute("aria-hidden","false");

    // Após o layout ser calculado: aplica data-tip SOMENTE onde o texto realmente trunca.
    // Para .idesc (nome do item) e para .v (valores do kv compacto).
    // IMPORTANTE (fix de travada ao abrir): esse loop faz leituras de layout
    // (scrollWidth/clientWidth) para CADA item da venda. Se rodasse no MESMO
    // requestAnimationFrame em que a classe "on" acabou de ser aplicada, ele
    // bloquearia justamente o frame em que o navegador ia pintar a transição
    // de abertura do modal (fade do overlay + scaleIn) — quanto mais itens a
    // venda tiver, mais perceptível a travada. Usando um SEGUNDO rAF aninhado,
    // deixamos o navegador pintar o frame de abertura primeiro (sem bloqueio)
    // e só então, um frame depois, fazemos as leituras de layout — a
    // diferença é imperceptível para quem está vendo (ninguém passa o mouse
    // em <32ms), mas elimina o travamento visual no clique.
    requestAnimationFrame(()=>{
        requestAnimationFrame(()=>{
            // Nomes de itens da tabela — truncados quando a célula é estreita demais
            body.querySelectorAll('td.idesc[data-fulldesc]').forEach(td=>{
                const full=td.getAttribute('data-fulldesc');
                td.removeAttribute('data-fulldesc');
                if(td.scrollWidth > td.clientWidth + 1){
                    td.setAttribute('data-tip', full);
                }
            });
            // Valores dos kv compactos — truncados quando o texto não cabe na célula
            body.querySelectorAll('.kv.kvCompact .v[data-fullval]').forEach(el=>{
                const full=el.getAttribute('data-fullval');
                el.removeAttribute('data-fullval');
                if(el.scrollWidth > el.clientWidth + 1){
                    el.setAttribute('data-tip', full);
                }
            });
        });
    });
};

const handleModalClick = e => {
    const el = e.target.closest('[data-idx]');
    if(!el) return;
    const idx = Number(el.getAttribute('data-idx'));
    if(DADOS.vendas[idx]) abrirModal(DADOS.vendas[idx]);
};
const tbEl = qs("#tb"); if(tbEl) tbEl.addEventListener("click", handleModalClick);
const cardsEl = qs("#cards"); if(cardsEl) cardsEl.addEventListener("click", handleModalClick);

const fecharModal=()=>{
    qs("#ov").classList.remove("on"); qs("#ov").setAttribute("aria-hidden","true");
    const b=qs("#copiarModal");if(b)b.style.display="none";const b1=qs("#copiarModalGer");if(b1)b1.style.display="none";const b2=qs("#copiarModalSemItens");if(b2)b2.style.display="none";
    linhaAtual=null;
};

