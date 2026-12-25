/* relatorio/script/80-atualizar-sem-recarregar.js — Central de Relatórios FDB · script do relatório clássico: atualização no lugar, sem recarregar a página.
   @version 1.0.1
     1.0.1 - 2026-12-23 - Atualização sem recarregar também refaz a exibição da data por período.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Atualizar sem recarregar (v3.26.0) ─────────────────────────────────────
// Com "Recarregar relatório ao detectar mudanças" DESLIGADO, venda nova continua
// entrando sozinha — só que sem recarregar a página: busca a página nova em segundo
// plano, troca só os dados e redesenha. Filtros, busca, rolagem, painel e janelas
// abertas ficam como estão. Chamada pelo script do servidor no lugar do reload.
(function(){
    let rodando = false, deNovo = false;
    const pegarDados = async () => {
        for (let t = 0; t < 12; t++) {
            const r = await fetch(location.pathname + location.search, { cache: "no-store", credentials: "same-origin" });
            if (!r.ok) throw new Error("HTTP " + r.status);
            const doc = new DOMParser().parseFromString(await r.text(), "text/html");
            const el = doc.getElementById("dados");
            if (el) return { dados: JSON.parse(el.textContent || "{}"), doc };
            await new Promise(res => setTimeout(res, 700));   // ainda gerando ("Gerando relatório...")
        }
        throw new Error("o relatório novo não ficou pronto a tempo");
    };
    const aplicar = (novo, doc) => {
        _prepararDados(novo);
        DADOS = novo;
        _indexarVendas();
        _dgConfigurar(DADOS.limitesDesconto);   // a política vem junto com os dados de cada geração
        _dupLerListas(); _dupAplicarSalvas(); _dupMarcarLinhas(); _dupAtualizarBotao();
        _atualizarCabecalho();
        try {   // "Gerado em" do relatório novo
            const g = doc.querySelectorAll(".badgeHora"), a = document.querySelectorAll(".badgeHora");
            a.forEach((el, i) => { if (g[i]) el.textContent = g[i].textContent; });
        } catch (_) {}
        _tdHtmlCache.clear(); _miniHtmlCache.clear(); _variosDiasCache = null;
        _invalidarCtxCache(); _passaFiltroKeyCache = "";
        somaKey = ""; calcSomaSel();
        renderTudo();
        try { const od = document.getElementById("ovDesc"); if (od && typeof od._render === "function") od._render(); } catch (_) {}   // janela Descontos aberta: dados novos
        try { if (_dshVisivel()) _dshRender(); } catch (_) {}
        try { if (typeof window.__linhaUnica === "function") window.__linhaUnica(); } catch (_) {}
        try { if (typeof window.__zoomAjustar === "function") window.__zoomAjustar(); } catch (_) {}
    };
    window.__atualizarSemRecarregar = async () => {
        if (rodando) { deNovo = true; return true; }
        rodando = true;
        try {
            const r = await pegarDados();
            aplicar(r.dados, r.doc);
            return true;
        } catch (e) {
            console.warn("[atualizar sem recarregar] " + (e && e.message || e));
            return false;
        } finally {
            rodando = false;
            if (deNovo) { deNovo = false; setTimeout(() => { window.__atualizarSemRecarregar(); }, 250); }
        }
    };
})();

// Voltar ao topo no celular (v3.21.1): aparece depois de descer ~1,2 tela (mínimo 500px).
(function(){
    const bt=qs("#btnTopo"); if(!bt)return;
    const mq=window.matchMedia("(max-width:680px)");
    let pend=false, vis=false;
    const atualizar=()=>{
        pend=false;
        const y=window.scrollY||document.documentElement.scrollTop||0;
        const mostrar=mq.matches && y>Math.max(500,window.innerHeight*1.2);
        if(mostrar===vis)return; vis=mostrar;
        bt.classList.toggle("vis",mostrar);
        bt.setAttribute("aria-hidden",mostrar?"false":"true");
        bt.tabIndex=mostrar?0:-1;
    };
    const agendar=()=>{ if(pend)return; pend=true; requestAnimationFrame(atualizar); };
    window.addEventListener("scroll",agendar,{passive:true});
    window.addEventListener("resize",agendar);
    bt.addEventListener("click",()=>{
        const leve=document.documentElement.getAttribute("data-perf")==="leve";
        try{ window.scrollTo({top:0,behavior:leve?"auto":"smooth"}); }catch(e){ window.scrollTo(0,0); }
    });
    atualizar();
})();
const vendQ=qs("#vendQ");if(vendQ)vendQ.addEventListener("input",e=>{vendFiltro=String(e.target.value||"");renderLista();});
const btnVend=qs("#btnVend");if(btnVend)btnVend.addEventListener("click",()=>{renderLista();abrirVendedores();});
const vendFechar=qs("#vendFechar");if(vendFechar)vendFechar.addEventListener("click",fecharVendedores);
const ovVend=qs("#ovVend");if(ovVend)ovVend.addEventListener("click",e=>{if(e.target===ovVend)fecharVendedores();});

qs("#copiarModal").addEventListener("click",()=>{if(!linhaAtual)return;copiarTexto((linhaAtual.vendedor||"(sem vendedor)")+":\n"+linhaCopiaItens(linhaAtual));toast("Copiado","Linha (com itens).");});
qs("#copiarModalGer").addEventListener("click",()=>{if(!linhaAtual)return;copiarTexto(String(linhaAtual.numero||""));toast("Copiado","Somente gerencial.");});
qs("#copiarModalSemItens").addEventListener("click",()=>{if(!linhaAtual)return;copiarTexto((linhaAtual.vendedor||"(sem vendedor)")+":\n"+linhaCopiaSemItens(linhaAtual));toast("Copiado","Linha (sem itens).");});
qs("#fechar").addEventListener("click",fecharModal);
qs("#ov").addEventListener("click",e=>{if(e.target===qs("#ov"))fecharModal();});

document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){
        const ovc=qs("#ovCopiar");if(ovc&&ovc.classList.contains("on")){fecharCopiar();return;}
        const ova=qs("#ovAcoes");if(ova&&ova.classList.contains("on")){fecharAcoes();return;}
        const ovv=qs("#ovVend");if(ovv&&ovv.classList.contains("on")){fecharVendedores();return;}
        fecharModal();
    }
});

// Atalhos de proibidos: Delete → [-proibidos], Insert / CapsLock+P → [proibidos].
// BUG FIX (v2.9.2): o atalho era capturado na página INTEIRA, inclusive dentro
// de campos de texto — com preventDefault, a tecla Delete deixava de apagar
// (na busca, na lista de proibidos, nas configurações) e digitar "P" com
// CapsLock ligado em qualquer campo disparava o filtro em vez de escrever a
// letra. Agora: fora de campos de texto funciona como antes; dentro da busca
// (#q) o Delete só vira atalho quando não há nada à frente do cursor para
// apagar, e CapsLock+P digita normalmente; nos demais campos, nunca dispara.
const _ehCampoEditavel = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ""));
// Cliques de conveniência do atalho (aba Gerencial + vendedor "Todos") —
// protegidos: elemento ausente não pode derrubar o handler.
const _atalhoSelecionarGerencialTodos = () => {
    try { const r = document.querySelector(".radio#radioLblGer"); if (r) r.click(); } catch(_) {}
    try {
        const n = document.evaluate("//div[@id='lista']//div[contains(@class, 'item')]//div[contains(@class, 'nome') and normalize-space()='Todos']",
            document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
        if (n) n.click();
    } catch(_) {}
};
document.addEventListener("keydown",e=>{
    const k=String(e.key||""); const isInsert=k==="Insert"; const isCapsP=(k.toLowerCase()==="p"&&e.getModifierState&&e.getModifierState("CapsLock")); const isDelete=k==="Delete";
    if(!isInsert&&!isCapsP&&!isDelete)return;
    if(e.ctrlKey||e.altKey||e.metaKey)return; // combinações ficam para as teclas personalizadas
    const alvo=e.target;
    if(_ehCampoEditavel(alvo)){
        if(alvo.id!=="q")return;
        if(isCapsP)return; // digitação normal de "P" na busca
        if(isDelete){
            const tam=String(alvo.value||"").length;
            const semSelecao=alvo.selectionStart===alvo.selectionEnd;
            if(!(semSelecao&&alvo.selectionEnd>=tam))return; // há o que apagar: Delete normal
        }
    }
    e.preventDefault(); const inp=qs("#q"); if(!inp)return;
    let v=String(inp.value||"");
    if(isDelete){
        if(v.toLowerCase().indexOf("[-proibidos]")<0)v=(v+" [-proibidos]").trim();
        inp.value=v; qAtual=v.trim(); const p=parseBusca(qAtual); qInc=p.inc; calcSomaSel(); renderTabela(); _atualizarXLimpar(); toast("Filtro","Filtro [-proibidos] aplicado.");
        _atalhoSelecionarGerencialTodos();
    }else{
        if(k==="Insert") _atalhoSelecionarGerencialTodos();
        if(v.toLowerCase().indexOf("[proibidos]")<0)v=(v+" [proibidos]").trim();
        inp.value=v; qAtual=v.trim(); const p=parseBusca(qAtual); qInc=p.inc; calcSomaSel(); renderTabela(); _atualizarXLimpar(); toast("Filtro","Filtro [proibidos] aplicado.");
    }
});

