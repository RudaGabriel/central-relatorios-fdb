/* relatorio/script/00-base.js — Central de Relatórios FDB · script do relatório clássico: constantes, dados da página, formatação e funções de apoio da tela.
   @version 1.1.0
     1.1.0 - 2026-12-24 - Medição do layout sem transições (os botões do topo deixam de piscar).
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// Mede o layout com as transições desligadas nos elementos informados. No modo leve, todo elemento ganha uma transição
// curta; sem isto, a medição feita logo após uma mudança ainda enxergava o tamanho anterior (os botões do topo piscavam).
function medirSemTransicao(elementos, fn) {
    const els = Array.prototype.filter.call(elementos, Boolean);
    els.forEach(el => el.classList.add("medindo"));
    try { return fn(); }
    finally {
        void document.documentElement.offsetHeight; // aplica o estado final antes de religar as transições
        els.forEach(el => el.classList.remove("medindo"));
    }
}
const qs = s => document.querySelector(s);
// SUAVIZAÇÃO (ajuste solicitado): fecha um overlay dinâmico (criado via
// document.createElement, ao contrário de #ov/#ovVend/#ovAcoes que já
// existem no HTML e só trocam de classe) tocando a animação de saída ANTES
// de remover o elemento do DOM. Sem isso, "bg.remove()" tirava o elemento
// da árvore de renderização no mesmo frame em que a transição de opacity
// começaria — o overlay simplesmente sumia, sem nenhum fade (o CSS nunca
// tinha tempo de tocar). 160ms = duração de saída declarada em ".ov" (CSS);
// mantenha os dois em sincronia se algum dia mudar um dos dois.
const DURACAO_FECHAR_OVERLAY_MS = 160;
const _fecharOverlayAnimado = (el) => {
    if (!el) return;
    el.classList.remove("on");
    // Modo Completo: a caixa encolhe antes de sumir (saída de 0,26 s, ver MOVIMENTO no CSS).
    const completo = document.documentElement.getAttribute("data-perf") === "completo";
    setTimeout(() => { try { el.remove(); } catch(_) {} }, completo ? 300 : DURACAO_FECHAR_OVERLAY_MS);
};
// Duração do toast (ms) — lida do config.json no momento da geração
const __TOAST_DURACAO__ = __GERADOR_TOAST_DURACAO__;
// Teclas de atalho personalizadas — lidas do config.json no momento da geração
const __TECLAS_PERSONALIZADAS__ = __GERADOR_TECLAS_JSON__;
// Envia erros JS ao servidor para registro em relatorio.log
// ── Tooltip customizado ─────────────────────────────────────────────────────
// Substitui o tooltip nativo do browser (feio, sem estilo) por um flutuante
// moderno. Usa [data-tip] como atributo de dados — não polui o title nativo.
// Funciona com delegação no document: sem listeners por elemento.
(function(){
    var _tip = null, _tid = 0, _cur = null;

    function _create(){
        if (_tip) return;
        _tip = document.createElement("div");
        _tip.id = "__tip";
        document.body.appendChild(_tip);
    }

    function _show(el, txt){
        _create();
        _tip.textContent = txt;
        _tip.style.display = "block";
        _tip.classList.remove("on");

        // Posiciona abaixo/acima do elemento sem sair da viewport
        var r   = el.getBoundingClientRect();
        var vw  = window.innerWidth;
        var vh  = window.innerHeight;
        var tw  = Math.min(280, vw - 24);
        _tip.style.maxWidth = tw + "px";

        // Calcula posição X (centralizado no elemento, dentro da viewport)
        var left = r.left + r.width / 2 - _tip.offsetWidth / 2;
        left = Math.max(12, Math.min(left, vw - _tip.offsetWidth - 12));

        // Prefere abaixo; se não cabe, vai acima
        var top;
        var below = r.bottom + 8;
        if (below + _tip.offsetHeight < vh - 12) {
            top = below;
        } else {
            top = r.top - _tip.offsetHeight - 8;
        }
        top = Math.max(8, top);

        _tip.style.left = left + "px";
        _tip.style.top  = top  + "px";

        // Anima entrada
        requestAnimationFrame(function(){ _tip.classList.add("on"); });
    }

    function _hide(){
        if (!_tip) return;
        _tip.classList.remove("on");
    }

    // Encontra o ancestral mais próximo com [data-tip]
    function _find(target){
        var el = target;
        while (el && el !== document.body){
            if (el.hasAttribute && el.hasAttribute("data-tip")) return el;
            el = el.parentElement;
        }
        return null;
    }

    document.addEventListener("mouseover", function(e){
        var el = _find(e.target);
        if (!el || el === _cur) return;
        var tipTxt = el.getAttribute("data-tip");
        if (!tipTxt) return; // data-tip vazio ou ausente — não exibe tooltip
        _cur = el;
        clearTimeout(_tid);
        _tid = setTimeout(function(){ _show(el, tipTxt); }, 400);
    }, true);

    document.addEventListener("mouseout", function(e){
        var el = _find(e.target);
        if (!el) return;
        // Só oculta se o mouse saiu de fato (não foi para filho)
        if (el.contains(e.relatedTarget)) return;
        _cur = null;
        clearTimeout(_tid);
        _hide();
    }, true);

    // Teclado e scroll ocultam o tooltip
    document.addEventListener("keydown",  function(){ clearTimeout(_tid); _hide(); _cur = null; }, true);
    document.addEventListener("scroll",   function(){ clearTimeout(_tid); _hide(); _cur = null; }, true);
    document.addEventListener("mousedown",function(){ clearTimeout(_tid); _hide(); _cur = null; }, true);
})();
// ────────────────────────────────────────────────────────────────────────────

// RUÍDO FIX (v2.6.7): estes dois handlers capturam TUDO que falha na página —
// inclusive erros de EXTENSÕES DO NAVEGADOR, que rodam no mesmo contexto mas
// não têm relação nenhuma com este sistema. Caso real observado no
// relatorio.log do usuário: uma extensão do Chrome falhando ~1x por segundo
// gerou 1360 das 1478 linhas do log (92%), com um POST por segundo, e
// empurrou para fora toda informação de diagnóstico útil pela rotação do
// arquivo. Não dá para consertar o bug de uma extensão de terceiros, então o
// certo é não registrar o que não é nosso. A detecção olha o stack e a origem
// atrás dos esquemas de extensão dos navegadores (chrome/moz/safari/ms-browser).
// Continua registrando normalmente qualquer erro vindo da própria página.
const _ehErroDeExtensao = (texto) => /(?:chrome|moz|safari|ms-browser)-extension:\/\//i.test(String(texto || ""));

window.onerror=function(msg,src,line,col,err){
  try{
    var _stack = err&&err.stack?String(err.stack):'';
    if(_ehErroDeExtensao(_stack)||_ehErroDeExtensao(src))return;
    fetch('/api/log-error',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({msg:String(msg),src:String(src||''),line:line,col:col,stack:_stack})});}catch(_){}
};
window.onunhandledrejection=function(ev){
  try{
    var r=ev&&ev.reason;
    var _stack = r&&r.stack?String(r.stack):'';
    if(_ehErroDeExtensao(_stack))return;
    fetch('/api/log-error',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({msg:'UnhandledRejection: '+String(r&&r.message||r),stack:_stack})});}catch(_){}
};
const dadosEl = qs("#dados");
let DADOS;
if (dadosEl) {
  try {
    DADOS = JSON.parse(dadosEl.textContent || "{}");
  } catch(e) {
    // LOGA os primeiros caracteres para inspecionar o que veio!
    console.error("Erro no parse do bloco <script id='dados'>:", (dadosEl.textContent||"").slice(0,80));
    throw e;
  }
} else {
  DADOS = {};
}
// Preparação dos dados (v3.26.0: função — roda na carga e novamente a cada atualização
// sem recarregar a página, ver __atualizarSemRecarregar).
const _prepararDados = (D) => {
    if(!Array.isArray(D.vendas))D.vendas=[];
    if(!Array.isArray(D.vendedores))D.vendedores=[];
    if(!Array.isArray(D.vendTotaisDia))D.vendTotaisDia=[];

    // ── Dedup cliente: pares modelo=99 ("Dinheiro NF-e") + modelo=55 mesmo número ──
    // O Node.js agrupa por chave exata — se o número vem zerado de um lado e sem zeros
    // do outro, os dois chegam ao cliente separados. Corrige aqui antes de renderizar.
    {
      const _nfeMap = new Map(); // numero normalizado → índice da entrada modelo=55
      D.vendas.forEach((v, i) => {
        if (Number(v?.modelo) === 55 && !v.is_recebimento) {
          const _n = String(v.numero || "").replace(/^0+/, "") || "0";
          _nfeMap.set(_n, i);
        }
      });
      const _remover = new Set();
      D.vendas.forEach((v, i) => {
        if (Number(v?.modelo) !== 99) return;
        const _pag = String(v.pagamentos || "").toLowerCase();
        if (!_pag.includes("nf-e") && !_pag.includes("nfe")) return;
        const _n = String(v.numero || "").replace(/^0+/, "") || "0";
        const iReal = _nfeMap.get(_n);
        if (iReal !== undefined && iReal !== i) {
          // Mescla dados úteis do stub (99) na entrada real (55)
          const real = D.vendas[iReal];
          if (!real.vendedor || real.vendedor === "(sem vendedor)" || real.vendedor === "?") {
            if (v.vendedor && v.vendedor !== "(sem vendedor)" && v.vendedor !== "?") real.vendedor = v.vendedor;
          }
          _remover.add(i);
        }
      });
      if (_remover.size > 0) {
        D.vendas = D.vendas.filter((_, i) => !_remover.has(i));
      }
    }

    if(!D.totais||typeof D.totais!=="object")D.totais={qtd:D.vendas.length,total:D.vendas.reduce((a,b)=>a+Number(b?.total||0),0)};
    if(typeof D.totais.qtd!=="number")D.totais.qtd=D.vendas.length;
    if(typeof D.totais.total!=="number")D.totais.total=D.vendas.reduce((a,b)=>a+Number(b?.total||0),0);
    return D;
};
_prepararDados(DADOS);

const fmt=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(v||0));
// Valor sem símbolo de moeda — usado na exibição de formas no modal
const fmtN=v=>new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(v||0));
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const fmtCopia=v=>new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false}).format(Number(v||0));
/* ==/BUSCA-COMUM== */
// "2026-05-19" (ou "2026-05-19T10:00") -> "19/05/26" (dd/mm/aa). Vazio se a data faltar ou não for válida:
// quem usa decide o que mostrar — nunca se inventa uma data.
const _dataCurta=iso=>{
    const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso==null?"":iso));
    if(!m)return "";
    const mes=Number(m[2]),dia=Number(m[3]);
    if(mes<1||mes>12||dia<1||dia>31)return "";
    return m[3]+"/"+m[2]+"/"+m[1].slice(2);
};
// ATENÇÃO — espelha escHtml() do lado servidor (procure por "const escHtml"
// no topo do arquivo, dentro da função Node.js). Duplicação intencional —
// runtimes diferentes (navegador aqui, Node.js lá). Mudou um, muda o outro.
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

// _fetchJSON — wrapper compartilhado para todo fetch()+.json() do arquivo.
// ANTES: cada chamada fazia .then(r=>r.json()) direto, sem checar r.ok — uma
// resposta HTTP de erro (500, 502 etc.) só era pega INDIRETAMENTE se o corpo
// não fosse JSON válido (cai no .catch por acidente, não por checagem
// explícita). Uma resposta de erro que APESAR de tudo devolvesse um JSON
// válido (ex: {} de um proxy/gateway) passaria como se fosse sucesso.
const _fetchJSON = (url, opts) => fetch(url, opts).then(r => {
    if (!r.ok) throw new Error("HTTP " + r.status + " em " + url);
    return r.json();
});

