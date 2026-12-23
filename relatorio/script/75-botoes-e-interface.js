/* relatorio/script/75-botoes-e-interface.js — Central de Relatórios FDB · script do relatório clássico: editor de proibidos, cabeçalho, busca e botões das ações.
   @version 1.0.1
     1.0.1 - 2026-12-23 - Limpar filtros logo após digitar não deixa mais a busca antiga voltar.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Botões do mesmo tamanho (v3.28.0) ─────────────────────────────────────
// No cabeçalho da janela da venda (Só gerencial / Sem itens / Com itens / Fechar)
// todos os botões VISÍVEIS ficam com a largura do maior. Refeito quando um botão
// aparece/some, quando a janela abre (clique/tecla), no redimensionar e quando as
// fontes terminam de carregar. Nunca passa da largura do grupo.
(function () {
    var SEL = ".mBtns";
    var obs = null, pend = false;
    var ajustar = function () {
        document.querySelectorAll(SEL).forEach(function (g) {
            var bs = Array.prototype.filter.call(g.children, function (b) { return b.classList && b.classList.contains("btn"); });
            bs.forEach(function (b) { b.style.minWidth = ""; });
            var vis = bs.filter(function (b) { return b.offsetParent !== null && b.offsetWidth > 0; });
            if (vis.length < 2) return;
            var maior = 0;
            vis.forEach(function (b) { maior = Math.max(maior, b.getBoundingClientRect().width); });
            var limite = g.clientWidth || maior;
            var w = Math.min(Math.ceil(maior), limite);
            vis.forEach(function (b) { b.style.minWidth = w + "px"; });
        });
    };
    var ligar = function () {
        if (!obs) return;
        document.querySelectorAll(SEL).forEach(function (g) { obs.observe(g, { attributes: true, attributeFilter: ["style", "class"], subtree: true, childList: true }); });
    };
    var agendar = function () {
        if (pend) return; pend = true;
        (window.requestAnimationFrame || setTimeout)(function () {
            pend = false;
            if (obs) obs.disconnect();      // as próprias mudanças de largura não disparam novamente
            try { ajustar(); } catch (e) {}
            ligar();
        });
    };
    try { if (window.MutationObserver) obs = new MutationObserver(agendar); } catch (e) { obs = null; }
    var iniciar = function () { ligar(); agendar(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
    window.addEventListener("resize", agendar);
    document.addEventListener("click", function () { setTimeout(agendar, 30); }, true);
    document.addEventListener("keyup", function () { setTimeout(agendar, 30); }, true);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendar); } catch (e) {}
    window.__igualarBotoes = agendar;
})();
const _importarProibidosServidor = (ta, formatar, modo, botoes) => {
    if (!ta) return;
    (botoes || []).forEach(b => { if (b) b.disabled = true; });
    const liberar = () => (botoes || []).forEach(b => { if (b) b.disabled = false; });
    _fetchJSON("/api/proibidos-servidor", {cache: "no-store"}).then(d => {
        liberar();
        const srv = (d && Array.isArray(d.proibidos)) ? d.proibidos.map(s => String(s).trim()).filter(Boolean) : null;
        if (!srv) { toast("Importar do servidor", (d && d.erro) || "Não foi possível ler a lista do servidor."); return; }
        if (!srv.length) { toast("Importar do servidor", "O servidor não tem termos proibidos no padrão."); return; }
        const atual = String(ta.value || "").split("\n").map(s => s.trim()).filter(Boolean);
        let nova, novos;
        if (modo === "juntar") {
            const tem = new Set(atual.map(s => s.toLowerCase()));
            const extra = srv.filter(s => { const k = s.toLowerCase(); if (tem.has(k)) return false; tem.add(k); return true; });
            nova = atual.concat(extra); novos = extra.length;
        } else {
            nova = srv.slice(); novos = srv.filter(s => !atual.some(a => a.toLowerCase() === s.toLowerCase())).length;
        }
        if (nova.join("\n") === atual.join("\n")) { toast("Importar do servidor", "A lista já está igual à do servidor."); return; }
        ta.value = nova.join("\n");
        try { if (typeof formatar === "function") formatar(); } catch (_) {}
        toast("Importar do servidor", (modo === "juntar" ? novos + " termo(s) acrescentado(s)" : srv.length + " termo(s) importado(s)") + " — confira a lista e clique em Salvar.");
    }).catch(e => { liberar(); toast("Importar do servidor", "Falha na conexão com o servidor" + (e && e.message ? ": " + e.message : ".")); });
};

const abrirEditorProibidos=()=>{
    // BUG MÉDIO CORRIGIDO: faltava esta guarda (os outros 2 modais dinâmicos,
    // __abrirModalPeriodo e __abrirModalConfig, já tinham). Sem ela, clicar no
    // botão várias vezes antes de fechar o modal anterior registrava um NOVO
    // listener "keydown" (Escape) no document a cada vez — como esse listener
    // só é removido quando a tecla Escape é pressionada, cliques repetidos
    // sem nunca apertar Escape acumulavam listeners indefinidamente (vazamento
    // de memória progressivo).
    if (document.getElementById("ovProib")) return;
    const bg=document.createElement("div"); bg.className="ov"; bg.id="ovProib"; bg.setAttribute("aria-hidden","false");
    const _prRemoto = !!(window.__APARELHO__ && window.__APARELHO__.servidor === false);
    bg.innerHTML='<div class="modal" role="dialog" aria-modal="true"><div class="mhead"><div><div class="mtitle">Proibidos</div><div class="msub">Um por linha — nome do produto a ocultar. Colou separado por vírgula, ponto e vírgula, tabulação ou em lista? O formato é ajustado automaticamente. '+(_prRemoto?'Válido somente para este aparelho.':'Salvo no servidor (config.json) — padrão de todos os aparelhos.')+'</div></div><div class="btn" id="prFechar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</div></div><div class="mbody"><textarea id="prTa" spellcheck="false" style="width:100%;height:260px;resize:vertical;border-radius:14px;border:1px solid var(--field-border);background:var(--field-bg);/*color:#e6eaf2;*/padding:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,&quot;Liberation Mono&quot;,&quot;Courier New&quot;,monospace;font-size:12px;outline:none"></textarea><div id="prCont" aria-live="polite" style="font-size:12px;color:var(--text-muted);min-height:18px;padding:4px 2px 0;line-height:1.4"></div>'+(_prRemoto?_BTN_IMPORTAR_PR("prImportar","prJuntar"):'')+'<div id="prMsg" style="font-size:12px;color:var(--text-muted);min-height:18px;padding:4px 0"></div><div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap"><div class="btn" id="prCancelar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.42"/></svg>Restaurar padrão</div><div class="btn" id="prSalvar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>Salvar</div></div></div></div>';
    document.body.appendChild(bg);
    // Fix de transição: className precisa entrar no DOM SEM "on" e ganhar a
    // classe depois (com reflow forçado no meio) — se "on" já vier junto no
    // className, o navegador nunca chega a pintar o estado opacity:0, então
    // não há "de onde" a transição partir e o overlay aparece sem fade (pop
    // instantâneo). Mesmo princípio já usado em _mostrar() para o .reveal.
    void bg.offsetWidth;
    bg.classList.add("on");
    const ta=qs("#prTa",bg);
    // Mostra entradas originais (não normalizadas) para preservar capitalização e filtros de valor
    ta.value=valoresProibidos.join("\n");
    const formatarPr=ligarEditorProibidos(ta,qs("#prCont",bg));
    const msg=qs("#prMsg",bg);
    const _prImp=qs("#prImportar",bg), _prJun=qs("#prJuntar",bg);
    if(_prImp)_prImp.addEventListener("click",()=>_importarProibidosServidor(ta,formatarPr,"substituir",[_prImp,_prJun]));
    if(_prJun)_prJun.addEventListener("click",()=>_importarProibidosServidor(ta,formatarPr,"juntar",[_prImp,_prJun]));
    // BUG FIX (auditoria v2.5.0 — LEAK): "fechar" só removia o elemento do DOM
    // (bg.remove()) mas NUNCA removia o listener "keydown" de Escape — esse
    // listener só se auto-removia quando a tecla Escape era efetivamente
    // pressionada. Fechar o modal por QUALQUER outro caminho (botão "Fechar",
    // "Salvar", ou clique fora do modal) deixava o listener permanentemente
    // registrado em document, retendo na memória a closure inteira do modal
    // (inclusive o nó "bg" já removido do DOM, que assim nunca podia ser
    // coletado pelo GC) — um vazamento a cada abertura/fechamento por esses
    // caminhos. Agora "fechar" remove o listener explicitamente, e é chamado
    // também a partir do Escape (em vez de duplicar a lógica de remoção).
    function escKey(e){ if(e.key==="Escape") fechar(); }
    const fechar=()=>{ document.removeEventListener("keydown",escKey); _fecharOverlayAnimado(bg); };
    qs("#prFechar",bg).addEventListener("click",fechar);
    qs("#prCancelar",bg).addEventListener("click",()=>{
        setProibidosUser(proibidosPadrao);
        _salvarProibidosServidor(proibidosPadrao);
        ta.value=proibidosPadrao.join("\n");
        formatarPr();
        renderTabela();
        toast("Proibidos","Lista padrão restaurada.");
    });
    qs("#prSalvar",bg).addEventListener("click",()=>{
        const lista=formatarPr();
        setProibidosUser(lista);
        if(msg)msg.textContent="Salvando...";
        _salvarProibidosServidor(lista, ()=>{
            if(msg)msg.textContent="Salvo.";
            setTimeout(()=>{if(msg)msg.textContent="";},2000);
        });
        fechar();
        renderTabela();
        toast("Proibidos","Lista atualizada.");
    });
    bg.addEventListener("click",e=>{if(e.target===bg)fechar();});
    document.addEventListener("keydown",escKey);
};

const _salvarProibidosServidor=(lista, cb)=>{
    _fetchJSON('/api/proibidos',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(lista)
    }).then(d=>{if(cb)cb(d);}).catch(e=>{console.error("Erro ao salvar proibidos no servidor:",e);if(cb)cb(null);});
};

// Exibe elemento com animação reveal (1 segundo)
// displayVal: valor CSS de display a aplicar (default "inline")
// Reutilizável para qualquer elemento — remove a classe após a animação para não bloquear re-trigger
const _mostrar=(el,displayVal)=>{
    if(!el)return;
    const dv=displayVal||"inline";
    if(el.style.display===dv)return; // já visível — não re-anima
    el.classList.remove("reveal");
    el.style.display=dv;
    // Força reflow para garantir que a classe seja reaplicada mesmo se o display não mudou
    void el.offsetWidth;
    el.classList.add("reveal");
    const limpar=()=>{ el.classList.remove("reveal"); el.removeEventListener("animationend",limpar); };
    el.addEventListener("animationend",limpar,{once:true});
};
const _ocultar=(el)=>{ if(!el)return; el.style.display="none"; el.classList.remove("reveal"); };

// Cabeçalho (quantidades, totais e filtros por tipo) — v3.26.0: função, roda na carga e
// a cada atualização sem recarregar.
const _atualizarCabecalho = () => {
    // Contagens reais por modelo — fonte primária e confiável para visibilidade dos badges
    const _cntGer  = DADOS.vendas.filter(x=>Number(x&&x.modelo||0)===99).length;
    const _cntNfce = DADOS.vendas.filter(x=>Number(x&&x.modelo||0)===65).length;
    const _cntNfe  = DADOS.vendas.filter(x=>Number(x&&x.modelo||0)===55).length;
    const elQG=qs("#tQtdGer");    if(elQG)   elQG.textContent  = _cntGer;
    const elQN=qs("#tQtdNfce");   if(elQN)   elQN.textContent  = _cntNfce;
    const elQNfe=qs("#tQtdNfe");  if(elQNfe) elQNfe.textContent= _cntNfe;
    const td=DADOS.totaisDia;
    {
        const b        = qs("#bDiaBrk");
        const mini     = qs("#tDiaBrkMini");
        // Badges de quantidade: exibe somente se houver vendas daquele tipo nos dados
        const badgeNfce= qs("#badgeQtdNfce");
        const badgeNfe = qs("#badgeNfe");
        const nfceMini = qs("#tDiaNfceMini");
        const nfeMini  = qs("#tDiaNfeMini");
        // Visibilidade baseada em contagem real (independente de totaisDia.ok)
        if(badgeNfce) { _cntNfce>0 ? _mostrar(badgeNfce,"inline") : _ocultar(badgeNfce); }
        if(badgeNfe)  { _cntNfe>0  ? _mostrar(badgeNfe,"inline")  : _ocultar(badgeNfe);  }
        if(nfceMini)  { _cntNfce>0 ? _mostrar(nfceMini,"inline")  : _ocultar(nfceMini);  }
        if(nfeMini)   { _cntNfe>0  ? _mostrar(nfeMini,"inline")   : _ocultar(nfeMini);   }
        if(td&&td.ok){
            qs("#tDiaSel").textContent  = fmt(td.selecionado||0);
            qs("#tDiaGer").textContent  = fmt(td.gerencial||0);
            if(qs("#tDiaNfce")) qs("#tDiaNfce").textContent = fmt(td.nfce||0);
            if(qs("#tDiaNfe"))  qs("#tDiaNfe").textContent  = fmt(td.nfe||0);
            // Só mostra o breakdown (mini) quando há mais de um tipo de documento com valor
            const _tiposComValor = [(td.gerencial||0)>0,(td.nfce||0)>0,(td.nfe||0)>0].filter(Boolean).length;
            if(mini) { _tiposComValor > 1 ? _mostrar(mini,"inline") : _ocultar(mini); }
            if(!Number(td.selecionado||0)){ _ocultar(b); } else { _mostrar(b,"inline-flex"); }
        }else{
            qs("#tDiaSel").textContent = fmt(DADOS.totais.total||0);
            if(mini) _ocultar(mini);
            if(b) _mostrar(b,"inline-flex");
        }
    }
    // Mostra/oculta radios conforme tipos presentes nos dados.
    // Se houver apenas um tipo, oculta o container inteiro (não faz sentido filtrar).
    // Se houver mais de um, exibe apenas os radios dos tipos presentes + "Todos".
    {
        const temGer  = DADOS.vendas.some(x=>Number(x&&x.modelo||0)===99);
        const temNfce = DADOS.vendas.some(x=>Number(x&&x.modelo||0)===65);
        const temNfe  = DADOS.vendas.some(x=>Number(x&&x.modelo||0)===55);
        const tiposPresentes = [temGer, temNfce, temNfe].filter(Boolean).length;
        const radioBox = qs("#radioBusca");
        const rGer   = qs("#radioLblGer");
        const rNfce  = qs("#radioLblNfce");
        const rNfe   = qs("#radioLblNfe");
        if (tiposPresentes <= 1) {
            // Apenas um tipo — esconde o seletor inteiro
            if (radioBox) _ocultar(radioBox);
        } else {
            // Múltiplos tipos — exibe o container e apenas os radios presentes
            if (radioBox) { radioBox.style.display = ""; }
            if (rGer)  temGer  ? _mostrar(rGer,"")  : _ocultar(rGer);
            if (rNfce) temNfce ? _mostrar(rNfce,"") : _ocultar(rNfce);
            if (rNfe)  temNfe  ? _mostrar(rNfe,"")  : _ocultar(rNfe);
        }
    }
};
_atualizarCabecalho();

let debounceBusca;
qs("#q").addEventListener("input",e=>{
    clearTimeout(debounceBusca);
    const n = DADOS.vendas.length;
    // Delay cresce com o volume: <200 dados=100ms, <500=200ms, <2000=300ms, ≥2000=450ms
    const delay = n > 2000 ? 450 : n > 500 ? 300 : n > 200 ? 200 : 100;
    const valor = String(e.target.value||"");
    debounceBusca = setTimeout(() => _movTransicao(() => {
        qAtual=valor.trim();
        _invalidarCtxCache();
        const p=parseBusca(qAtual); qInc=p.inc;
        calcSomaSel();
        renderTabela();
    }), delay);
});

document.querySelectorAll('input[name="tipoBusca"]').forEach(el=>el.addEventListener("change",e=>{ const _tpNovo=String(e.target&&e.target.value||"todos"); _movTransicao(()=>{
    tipoBusca=_tpNovo;
    _invalidarCtxCache();
    // Se o vendedor selecionado não existe no novo tipo, limpa a seleção
    if(tipoBusca!=="todos"&&vendAtual&&!DADOS.vendas.some(x=>tipoLinhaOk(x)&&x.vendedor===vendAtual)){
        vendAtual=""; _invalidarCtxCache(); atualizarSelecaoVendedores();
    }
    calcSomaSel(); renderTabela();
}); }));
// A digitação que ainda espera o intervalo é cancelada antes: sem isso, a busca recém-limpa voltava a ser aplicada.
const _fnLimpar=()=>(clearTimeout(debounceBusca),_movTransicao(()=>{vendAtual="";qAtual="";qInc="";tipoBusca="todos";_invalidarCtxCache();qs("#q").value="";const rb=qs('input[name="tipoBusca"][value="todos"]');if(rb)rb.checked=true;calcSomaSel();renderTabela();atualizarSelecaoVendedores();_atualizarXLimpar();toast("Filtro removido","Exibindo todas as vendas.");}));
qs("#limpar").addEventListener("click",_fnLimpar);
const _btnLimTab=qs("#limparTabela");if(_btnLimTab)_btnLimTab.addEventListener("click",_fnLimpar);

// Visibilidade do botão de limpar (X, em SVG) dentro do campo de busca — aparece só quando há conteúdo no campo
const _atualizarXLimpar = () => {
    const btnX = qs("#limpar");
    const qEl  = qs("#q");
    if (!btnX || !qEl) return;
    const temConteudo = String(qEl.value || "").length > 0;
    if (temConteudo) btnX.classList.add("visivel");
    else             btnX.classList.remove("visivel");
};
qs("#q").addEventListener("input", _atualizarXLimpar);
// Estado inicial (pode haver valor pré-preenchido)
_atualizarXLimpar();
qs("#ajuda").addEventListener("click",abrirAjuda);
const btnPro=qs("#proibidos");if(btnPro)btnPro.addEventListener("click",()=>{const inp=qs("#q");if(!inp)return;let v=String(inp.value||"");if(v.toLowerCase().indexOf("[proibidos]")<0)v=(v+" [proibidos]").trim();inp.value=v;qAtual=v.trim();_invalidarCtxCache();const p=parseBusca(qAtual);qInc=p.inc;calcSomaSel();renderTabela();_atualizarXLimpar();toast("Filtro","Filtro [proibidos] aplicado.");});

qs("#copiarTudo").addEventListener("click",()=>{copiarTexto(montarTextoCopia(false,false));toast("Copiado","Conteúdo completo (com dinheiro).");});
qs("#copiarTudoItens").addEventListener("click",()=>{copiarTexto(montarTextoCopiaItens(false,false));toast("Copiado","Conteúdo completo + itens.");});
qs("#copiarSemDinheiro").addEventListener("click",()=>{copiarTexto(montarTextoCopia(true,false));toast("Copiado","Vendas em dinheiro não incluídas.");});
qs("#copiarGerencial").addEventListener("click",()=>{
    const filtradas=DADOS.vendas.map((x,i)=>({x,i})).filter(o=>ehGerencialReal(o.x)&&passaFiltro(o.x,o.i)).map(o=>o.x);
    copiarTexto(textoCopiaGerencial(filtradas,vendAtual)); toast("Copiado","Somente os números das gerenciais.");
});

qs("#editarProibidos").addEventListener("click",abrirEditorProibidos);
const PH_DESK="Buscar... Excluir: -termo (1) ou [termo,~contém,=igual,proibidos,-proibidos] (múltiplos)  |  Valor: >100, 10-20, 12*3, 12/3, 12?  |  Múltiplos: +  |  Soma: =151 ou =151*2";
const PH_MOB="Buscar... (ex: >50+CARTAO+-VENDEDOR+[-proibidos])";
const ajustarPlaceholder=()=>{const q=qs("#q");if(!q)return;q.placeholder=window.matchMedia("(max-width:680px)").matches?PH_MOB:PH_DESK;};
ajustarPlaceholder(); window.addEventListener("resize",ajustarPlaceholder);

const clicar=sel=>{const el=qs(sel);if(el)el.dispatchEvent(new MouseEvent("click",{bubbles:true}));};
const acoes=qs("#acoes");if(acoes)acoes.addEventListener("click",function(){ __abrirModalConfig(); });
// Bandeja → Dispositivos → "Configurações do aparelho..." abre /?cfgAparelho=<chave>
// no computador do servidor: abre o modal já com as preferências daquele aparelho.
(function(){
    try{
        const u=new URL(location.href), ch=u.searchParams.get("cfgAparelho");
        if(!ch)return;
        u.searchParams.delete("cfgAparelho");
        try{ history.replaceState(history.state,"",u.pathname+(u.search||"")+u.hash); }catch(_){}
        if(!/^([a-f0-9]{32}|ip:[0-9A-Za-z.:%-]{2,60})$/.test(ch))return;
        if(window.__APARELHO__&&window.__APARELHO__.servidor===false)return;
        setTimeout(()=>{ __abrirModalConfig({aparelho:ch}); },400);
    }catch(_){}
})();
const btnCel=qs("#btnCelular");if(btnCel)btnCel.addEventListener("click",function(){ __abrirModalQr(); });
const acoesFechar=qs("#acoesFechar");if(acoesFechar)acoesFechar.addEventListener("click",fecharAcoes);
const ovA=qs("#ovAcoes");if(ovA)ovA.addEventListener("click",e=>{if(e.target===ovA)fecharAcoes();});
const copiarFechar=qs("#copiarFechar");if(copiarFechar)copiarFechar.addEventListener("click",fecharCopiar);
const ovC=qs("#ovCopiar");if(ovC)ovC.addEventListener("click",e=>{if(e.target===ovC)fecharCopiar();});
const a1=qs("#aCopiarTudo");if(a1)a1.addEventListener("click",()=>{clicar("#copiarTudo");fecharCopiar();});
const a2=qs("#aCopiarTudoItens");if(a2)a2.addEventListener("click",()=>{clicar("#copiarTudoItens");fecharCopiar();});
const a3=qs("#aCopiarSemDinheiro");if(a3)a3.addEventListener("click",()=>{clicar("#copiarSemDinheiro");fecharCopiar();});
const a4=qs("#aCopiarGerencial");if(a4)a4.addEventListener("click",()=>{clicar("#copiarGerencial");fecharCopiar();});
const a5=qs("#aProibidos");if(a5)a5.addEventListener("click",()=>{clicar("#editarProibidos");fecharAcoes();});
const a6=qs("#aVendedores");if(a6)a6.addEventListener("click",()=>{fecharAcoes();renderLista();abrirVendedores();});
const a7=qs("#aAjuda");if(a7)a7.addEventListener("click",()=>{fecharAcoes();abrirAjuda();});
const a8=qs("#aLimpar");if(a8)a8.addEventListener("click",()=>{_fnLimpar();fecharAcoes();});
const mb1=qs("#mbCopiar");if(mb1)mb1.addEventListener("click",abrirCopiar);
const mb2=qs("#mbVendas");if(mb2)mb2.addEventListener("click",irParaVendas);
const mb3=qs("#mbMais");if(mb3)mb3.addEventListener("click",abrirAcoes);
