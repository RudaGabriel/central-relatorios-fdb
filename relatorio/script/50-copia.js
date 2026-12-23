/* relatorio/script/50-copia.js — Central de Relatórios FDB · script do relatório clássico: texto das cópias da lista (trecho comum com os painéis).
   @version 1.0.1
     1.0.1 - 2026-12-23 - Data na lista por período; Débito e Crédito com acento na tela.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const limparPagamentoCopia=p=>String(p||"").split("|").map(s=>s.trim().replace(/^cartao(?: +|$)/i,"").trim()).filter(Boolean).join(" | ");
const formasDe=x=>limparPagamentoCopia(x.pagamentos||"").split("|").map(s=>normP(s)).filter(Boolean);
const temDinheiro=x=>formasDe(x).some(f=>/(^|[^A-Z])DINHEIRO([^A-Z]|$)/.test(f));   // inclui "Dinheiro NFC-e"
// v3.29.0: venda com 2+ formas de pagamento -> cada forma com o próprio valor,
// na ordem da coluna Pagamentos: "175,00 CREDITO | 181,50 DEBITO". Mesmo
// critério do modal (formasValores com 2+ valores > 0; NF-e fica como está,
// mostra a natureza). Nome da forma igual ao da tela; sem valores confiáveis
// devolve "" e a cópia segue no formato antigo (total + formas).
const formasComValorCopia=x=>{
    if(!x||x.modelo===55)return "";
    const fv=x.formasValores&&typeof x.formasValores==="object"?x.formasValores:null;
    if(!fv)return "";
    const ent=Object.entries(fv).map(([f,v])=>[limparPagamentoCopia(f)||String(f||"").trim(),Number(v)]).filter(([f,v])=>f&&isFinite(v)&&v>0);
    if(ent.length<2)return "";
    const nomes=limparPagamentoCopia(x.pagamentos||"").split("|").map(s=>s.trim()).filter(Boolean);
    const pos=f=>{const k=normP(f);const i=nomes.findIndex(n=>normP(n)===k);return i<0?999:i;};
    ent.sort((a,b)=>pos(a[0])-pos(b[0]));
    return ent.map(([f,v])=>{const i=pos(f);return fmtCopia(v)+" "+(i<999?nomes[i]:f);}).join(" | ");
};

const linhaCopiaItens=x=>{
    const t=String(limparItensVisuais(x?.itens)||"").trim();
    let itens="";
    if(t){
        const linhas=t.split(/\n+/g).map(s=>String(s||"").replace(/^⤷\s*/,"").trim()).filter(Boolean);
        const seen=new Set(), out=[];
        for(let l of linhas){ l=l.replace(/^\d+[\d,]*x\s*/i,"").trim(); if(!l||l==="…"||l==="...")continue; const k=normP(l); if(!k||seen.has(k))continue; seen.add(k); out.push(l); }
        itens=out.join("╰─╮");
    }
    const fvc=formasComValorCopia(x);
    if(fvc)return String(x?.numero||"")+"\t"+fvc+"\t"+(itens||"");
    const forma=limparPagamentoCopia(x?.pagamentos||""), parts=forma.split("|").map(s=>normP(s)).filter(Boolean);
    const extraTab=(parts.includes("DEBITO")||parts.includes("PIX")||parts.includes("DINHEIRO"))?"\t":"";
    return String(x?.numero||"")+"\t"+fmtCopia(x?.total||0)+"\t"+forma+"\t"+extraTab+(itens||"");
};

// Linha de cópia sem itens — igual a linhaCopiaItens mas omite a coluna de itens
const linhaCopiaSemItens=x=>{
    const fvc=formasComValorCopia(x);
    if(fvc)return String(x?.numero||"")+"\t"+fvc;
    const forma=limparPagamentoCopia(x?.pagamentos||"");
    const parts=forma.split("|").map(s=>normP(s)).filter(Boolean);
    const extraTab=(parts.includes("DEBITO")||parts.includes("PIX")||parts.includes("DINHEIRO"))?"\t":"";
    return String(x?.numero||"")+"\t"+fmtCopia(x?.total||0)+"\t"+forma+"\t"+extraTab;
};
// Texto de cópia a partir de uma lista já filtrada (usado aqui e nos painéis de tela única):
// agrupado por vendedor (em ordem alfabética) ou, com um vendedor escolhido, só o bloco dele.
// comItens: cada linha com os itens (linhaCopiaItens); sem: número, total e pagamento.
const textoCopiaLista=(filtradas,comItens,vend)=>{
    const montarBloco=(nome,arr)=>{
        let out=nome+":\n";
        for(const x of arr){
            if(comItens){ out+=linhaCopiaItens(x)+"\n"; continue; }
            const fvc=formasComValorCopia(x);
            out+=String(x.numero||"")+"\t"+(fvc||(fmtCopia(x.total||0)+"\t"+limparPagamentoCopia(x.pagamentos||"")))+"\n";
        }
        return out.trim();
    };
    if(vend)return montarBloco(vend,filtradas);
    const map=new Map();
    for(const x of filtradas){ const v=x.vendedor||"(sem vendedor)"; if(!map.has(v))map.set(v,[]); map.get(v).push(x); }
    const vendes=[...map.keys()].sort((a,b)=>a.localeCompare(b,"pt-BR",{sensitivity:"base"}));
    let out=""; for(const v of vendes)out+=montarBloco(v,map.get(v))+"\n\n";
    return out.trim();
};
// Gerencial real: modelo 99 + número começa com 0 (padStart de gerencial) + NÃO é recebimento avulso.
const ehGerencialReal=x=>Number(x&&x.modelo||0)===99&&!x.is_recebimento&&String(x&&x.numero||"").startsWith("0");
// "Copiar só gerencial": só os números das gerenciais, agrupados por vendedor.
const textoCopiaGerencial=(filtradas,vend)=>{
    let out="";
    if(vend){ out+=vend+":\n"; for(const x of filtradas)out+=String(x.numero||"")+"\n"; }
    else{
        const map=new Map();
        for(const x of filtradas){ const v=x.vendedor||"(sem vendedor)"; if(!map.has(v))map.set(v,[]); map.get(v).push(x); }
        const vendes=[...map.keys()].sort((a,b)=>a.localeCompare(b,"pt-BR",{sensitivity:"base"}));
        for(const v of vendes){ out+=v+":\n"; for(const x of map.get(v))out+=String(x.numero||"")+"\n"; out+="\n"; }
    }
    return out.trim();
};
/* ==/BUSCA-COMUM== */

const montarTextoCopia=(ignorarDinheiro,ignorarProibidos)=>{
    const filtradas=DADOS.vendas.filter((x,i)=>passaFiltro(x,i)).filter(x=>(!ignorarDinheiro||!temDinheiro(x))&&(!ignorarProibidos||!vendaTemProibido(x)));
    return textoCopiaLista(filtradas,false,vendAtual);
};
const montarTextoCopiaItens=(ignorarDinheiro,ignorarProibidos)=>{
    const filtradas=DADOS.vendas.filter((x,i)=>passaFiltro(x,i)).filter(x=>(!ignorarDinheiro||!temDinheiro(x))&&(!ignorarProibidos||!vendaTemProibido(x)));
    return textoCopiaLista(filtradas,true,vendAtual);
};

const copiarTexto=txt=>{
    const fallback=()=>{
        const ta=document.createElement("textarea"); ta.value=txt; ta.setAttribute("readonly","");
        ta.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
        document.body.appendChild(ta); if(ta.focus)ta.focus({preventScroll:true}); ta.select(); ta.setSelectionRange(0,ta.value.length);
        document.execCommand("copy"); ta.remove();
    };
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).catch(fallback); else fallback();
};

// Cache imutável de HTML de itens por _idx (os dados nunca mudam após o load)
const _tdHtmlCache  = new Map();
const _miniHtmlCache= new Map();
// TIPO FIX (v2.6.9): passou a receber a LINHA inteira, nao so o modelo.
// Motivo: um recebimento que sobra apos CONVERTER uma gerencial em NFC-e/NF-e
// continua com modelo 99 e era rotulado "Gerencial" na tabela, mesmo tendo
// numero da faixa da NFC-e e itens "Recebimento de Titulo / Conta". Usa a
// mesma definicao de "gerencial real" que #copiarGerencial ja usava, para
// que a tabela e o botao de copiar concordem entre si.
const _tipoLabel = x => {
    const m = Number(x && x.modelo || 0);
    if (m === 65) return "NFC-e";
    if (m === 55) return "NF-e";
    return (x && x.is_recebimento) ? "Recebimento" : "Gerencial";
};
// Mais de um dia na lista (período): a coluna de hora passa a mostrar também o dia.
let _variosDiasCache = null;
const _variosDias = () => { if (_variosDiasCache === null) _variosDiasCache = new Set(DADOS.vendas.map(v => v._dtKey || "")).size > 1; return _variosDiasCache; };
const _diaMes = x => /^\d{4}-\d{2}-\d{2}$/.test(x._dtKey || "") ? x._dtKey.slice(8) + "/" + x._dtKey.slice(5, 7) : "";
// Só para exibir: nomes das formas conhecidas com o mesmo padrão e com acento (a busca e a cópia seguem com o texto do banco).
const _NOMES_FORMA = { "CREDITO": "Crédito", "DEBITO": "Débito", "DINHEIRO": "Dinheiro", "PIX": "Pix", "BOLETO": "Boleto", "CHEQUE": "Cheque",
    "PRAZO": "A prazo", "A PRAZO": "A prazo", "CREDIARIO": "Crediário", "VALE": "Vale", "VENDA A VISTA": "Venda à vista", "VENDA A PRAZO": "Venda a prazo" };
const _acentoPag = s => String(s || "").split("|").map(p => { const t = p.trim(); return _NOMES_FORMA[normP(t)] || t; }).join(" | ");
const _buildRowTb = x => {
    if(!x) return "";
    if(!_tdHtmlCache.has(x._idx)){
        const itensInfo = itensTdHTML(x.itens, x);
        _tdHtmlCache.set(x._idx, itensInfo.html);
    }
    const iHtml = _tdHtmlCache.get(x._idx);
    const clienteTxt = (_variosDias() && _diaMes(x) ? _diaMes(x) + " " : "") + (x.cliente || (x.hora ? String(x.hora).substring(0,5) : ""));
    const clienteTitle = x.cliente || "";
    return '<tr data-idx="'+x._idx+'">'
        +'<td>'+esc(x.vendedor||"")+'</td>'
        +'<td>'+esc(_tipoLabel(x))+'</td>'
        +'<td class="mono">'+esc(x.numero||"")+'</td>'
        +'<td class="mono"'+(clienteTitle?' data-tip="'+esc(clienteTitle)+'"':'')+' style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:130px">'+esc(clienteTxt)+'</td>'
        +'<td class="mono">'+esc(fmt(x.total||0))+'</td>'
        +'<td class="mono">'+esc(_acentoPag(x.pagamentos))+'</td>'
        +'<td>'+iHtml+'</td>'
        +'</tr>';
};
const _buildRowCard = x => {
    if(!x) return "";
    if(!_miniHtmlCache.has(x._idx)){
        _miniHtmlCache.set(x._idx, itensMiniHTML(x.itens, false));
    }
    const iMini = _miniHtmlCache.get(x._idx);
    let meta = ""; if(!vendAtual) meta = String(x.vendedor||"");
    meta += (meta?" | ":"")+_tipoLabel(x);
    if(x.cliente) meta += (meta?" | ":"")+"Cliente: "+String(x.cliente).substring(0,30)+(x.cliente.length>30?"…":"");
    else if(x.hora) meta += (meta?" | ":"")+"Hora: "+(_variosDias()&&_diaMes(x)?_diaMes(x)+" ":"")+String(x.hora||"").substring(0,5);
    if(x.caixa)  meta += (meta?" | ":"")+"Caixa: "+String(x.caixa||"");
    const _anCard=_dgAnalisar(x);
    const _alertaCard=(_anCard&&_anCard.temAcima)?'<span class="cardAlerta" role="img" aria-label="Desconto acima do permitido" data-tip="'+esc(_dgTip(_anCard))+'">'+_dgSvg(15)+'</span>':'';
    return '<div class="cardRow" data-idx="'+x._idx+'">'
        +'<div class="cardHead"><div class="cardNum mono">#'+esc(x.numero||"")+_alertaCard+'</div>'
        +'<div class="cardTotal mono">'+esc(fmt(x.total||0))+'</div></div>'
        +(meta?('<div class="cardMeta mono">'+esc(meta)+'</div>'):"")
        +'<div class="cardPay mono">'+esc(_acentoPag(x.pagamentos))+'</div>'
        +iMini+'</div>';
};

