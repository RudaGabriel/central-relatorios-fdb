/* relatorio/script/40-preferencias.js — Central de Relatórios FDB · script do relatório clássico: preferências deste aparelho, avisos (toast) e itens da venda na tabela.
   @version 1.1.0
     1.1.0 - 2026-12-24 - Avisos no topo, ao centro.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Preferências deste aparelho (v3.22.0) ───────────────────────────────────
// Cada aparelho da rede tem as suas (duração dos avisos, proibidos, teclas de
// atalho): o servidor injeta window.__APARELHO__ com as dele já resolvidas (as
// próprias por cima do padrão do servidor). Sem servidor (arquivo aberto direto),
// valem as embutidas, como antes. Aviso "prefs" pelo SSE → __aplicarPrefs relê.
const _aplicarPrefsObj = (pf, comLista) => {
    if (!pf || typeof pf !== "object") return false;
    const td = parseInt(pf.toastDuration, 10);
    if (td >= 500 && td <= 60000) window.__TOAST_MS = td;
    if (Array.isArray(pf.teclasPersonalizadas)) window.__teclasPersonalizadas = pf.teclasPersonalizadas.filter(t => t && t.tecla && (t.comando || t.acao));
    if (comLista && Array.isArray(pf.proibidos)) {
        const nova = pf.proibidos.map(String), antes = valoresProibidos.join("\n");
        setProibidosUser(nova);
        return valoresProibidos.join("\n") !== antes;
    }
    return false;
};
try { if (window.__APARELHO__ && window.__APARELHO__.prefs) _aplicarPrefsObj(window.__APARELHO__.prefs, false); } catch (_) {}
window.__aplicarPrefs = () => {
    _fetchJSON("/api/preferencias", {cache: "no-store"}).then(d => {
        if (!d || !d.ok) return;
        if (_aplicarPrefsObj(d.prefs, true)) { try { renderTabela(); } catch (_) {} }
    }).catch(() => {});
};
const showToast=msg=>{
    if(!msg||__ncToastMsgs.has(msg))return;
    __ncToastMsgs.add(msg);
    if(!document.getElementById("__nc_toast_css")){
        const st=document.createElement("style");
        st.id="__nc_toast_css";
        st.textContent=".__nc_toast_box{position:fixed;top:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:min(440px,calc(100vw - 24px));z-index:2147483647!important;display:flex;flex-direction:column;gap:10px;pointer-events:none} .__nc_toast{pointer-events:auto;background:var(--bg-panel);border:1px solid var(--border-focus);box-shadow:var(--shadow-lg);color:var(--text-main);border-radius:var(--radius-md);padding:12px 34px 12px 14px;font-family:'Inter',sans-serif;font-weight:600;font-size:13px;opacity:0;transform:translateY(-10px);transition:opacity .22s ease,transform .22s ease;overflow:hidden;position:relative} .__nc_toast.__on{opacity:1;transform:translateY(0)} .__nc_toast_x{position:absolute;top:10px;right:10px;width:20px;height:20px;border-radius:10px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-weight:bold} .__nc_toast_x:hover{color:var(--text-main);background:var(--border)} .__nc_toast_track{position:absolute;left:0;bottom:0;height:4px;width:100%;background:var(--border)} .__nc_toast_bar{position:absolute;left:0;bottom:0;height:4px;width:100%;background:linear-gradient(90deg,var(--accent),#0ea5e9);transform-origin:left;transform:scaleX(1)} @keyframes __nc_toast_bar_anim{to{transform:scaleX(0)}} @media (max-width:680px){.__nc_toast_box{top:calc(12px + env(safe-area-inset-top,0px))}}";
        document.head.appendChild(st);
    }
    let box=qs(".__nc_toast_box");
    if(!box){box=document.createElement("div");box.className="__nc_toast_box";box.setAttribute("role","status");box.setAttribute("aria-live","polite");document.body.appendChild(box);}
    const el=document.createElement("div");
    el.className="__nc_toast";
    const durMs=Math.max(500,Number(window.__TOAST_MS)||5000);
    const _escT=s=>String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    el.innerHTML='<div>'+_escT(msg)+'</div><button type="button" class="__nc_toast_x" aria-label="Fechar aviso"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button><div class="__nc_toast_track"></div><div class="__nc_toast_bar"></div>';
    // SUAVIZAÇÃO (ajuste solicitado): "rm" chamava el.remove() imediatamente
    // — o toast tinha transition de opacity/transform declarada no CSS, mas
    // nunca chegava a tocar, porque o elemento saía da árvore de renderização
    // no mesmo instante em que a classe "__on" seria removida. Agora primeiro
    // dispara o fade/slide de saída (remove "__on") e só remove o elemento
    // do DOM depois que a transição termina (220ms = duração declarada no
    // CSS acima). Guarda contra dupla execução: "rm" é chamada tanto pelo
    // botão de fechar quanto pelo setTimeout de duração — sem a guarda, um
    // clique manual antes do tempo expirar agendaria a remoção duas vezes.
    let _rmChamado = false;
    const rm=()=>{
        if(_rmChamado || !el.isConnected)return;
        _rmChamado = true;
        el.classList.remove("__on");
        setTimeout(()=>{ try{el.remove();}catch(_){} __ncToastMsgs.delete(msg); }, 220);
    };
    el.querySelector("button").addEventListener("click",rm);
    box.appendChild(el);
    requestAnimationFrame(()=>el.classList.add("__on"));
    // v3.30.0: barra de tempo restante em TODOS os modos. Pela Web Animations
    // API, que as regras "animation-duration: 0.001ms !important" do modo Leve
    // e do "reduzir movimento" não alcançam (antes a barra sumia nesses modos).
    // Navegador sem element.animate: cai na animação CSS de antes.
    const bar=el.querySelector(".__nc_toast_bar");
    if(bar){
        try{ bar.animate([{transform:"scaleX(1)"},{transform:"scaleX(0)"}],{duration:durMs,easing:"linear",fill:"forwards"}); }
        catch(_){ bar.style.animation="__nc_toast_bar_anim "+durMs+"ms linear forwards"; }
    }
    setTimeout(rm,durMs);
};
const toast=(titulo,desc)=>{ showToast(titulo&&desc?(titulo+" — "+desc):(titulo||desc)); };

/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const limparItensVisuais=it=>{
    const s=String(it||"");
    if(!s)return"";
    const linhas=s.split(/\n+/g).map(p=>String(p||"").trim()).filter(Boolean);
    const lim=[];
    for(let p of linhas){
        p=p.replace(/^⤷\s*/,"").replace(/^╰┈/,"").trim();
        let linha=p.replace(/^\s+/,"");
        const mm=linha.match(/^(\d+[\d,]*x)\s*(.*)$/i);
        if(mm)linha=(mm[1]+" "+(mm[2]||"")).trim();
        const base=normP(linha.replace(/^\d+[\d,]*x\s*/i,"").trim());
        if(PROIB_FIXOS_N.has(base))continue;
        lim.push("⤷ "+linha);
    }
    return lim.join("\n");
};
/* ==/BUSCA-COMUM== */

const numQtd=s=>{
    s=String(s||"").trim().replace(/\s+/g,"").replace(/\./g,"").replace(",",".");
    const n=Number(s);
    return Number.isFinite(n)?n:0;
};
const fmtQtdUI=n=>{
    const v=Number(n||0);
    if(!Number.isFinite(v)||v<=0)return"1";
    const r=Math.round(v);
    if(Math.abs(v-r)<1e-9)return String(r);
    let s=v.toFixed(3).replace(/0+$/,"").replace(/\.$/,"");
    return s.replace(".",",");
};

const agruparItensUI=it=>{
    const t=String(limparItensVisuais(it)||"").trim();
    if(!t)return{total:0,unicos:0,itens:[]};
    const linhas=t.split(/\n+/g).map(s=>String(s||"").replace(/^⤷\s*/,"").trim()).filter(Boolean);
    let total=0;
    const mp=new Map();
    for(let l of linhas){
        if(!l||l==="…"||l==="...")continue;
        let nome=l;
        let qtd=1;
        const mm=l.match(/^(\d+(?:[.,]\d+)?)x\s*(.*)$/i);
        if(mm){
            qtd=numQtd(mm[1]);
            nome=String(mm[2]||"").trim()||nome;
            if(!qtd)qtd=1;
        }
        // GRANEL é vendido por peso/medida — conta como 1 unidade no total
        // independentemente da quantidade decimal (ex: 1,045x GRANEL conta como 1)
        const isGranel=/granel/i.test(nome);
        total += isGranel ? 1 : qtd;
        const k=normP(nome);
        if(!k)continue;
        if(!mp.has(k))mp.set(k,{nome:nome,qtd:0});
        mp.get(k).qtd+=qtd;
    }
    const itens=[...mp.values()].sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR",{sensitivity:"base"})).map(o=>({nome:o.nome,qtd:fmtQtdUI(o.qtd)+"x"}));
    return{total:fmtQtdUI(total),unicos:itens.length,itens:itens};
};

const itensMiniHTML=(it,grande)=>{
    const g=agruparItensUI(it);
    if(!g.itens.length)return"";
    let chips="";
    for(const x of g.itens)chips+='<span class="itensChip"><span class="itensQtd mono">'+esc(x.qtd)+'</span>'+esc(x.nome)+'</span>';
    return '<div class="itensMini'+(grande?' big':'')+'"><div class="itensMiniHead mono"><span class="sub">'+esc(g.total+" total • "+g.unicos+(g.unicos===1?" único":" únicos"))+'</span></div><div class="itensChips">'+chips+'</div></div>';
};
const MAX_ITENS_TD = 3; // Máximo de chips visíveis na célula da tabela

// Desconto da venda (v3.5.0): mesma regra do modal de detalhes — linhas de
// item com valor negativo são desconto e o % é sobre a soma dos itens
// positivos. Linha "DESCONTO" sem valor (banco sem coluna de preço) ainda
// conta como desconto, só que sem %. null = venda sem desconto.
const _fmtPctDesc=p=>{
    if(!(p>0))return"0";
    // Com fração, mostra a casa decimal (5,3%; 5,02%): arredondar para "5%" esconderia que passou do limite de 5%.
    if(p>=1){const c=Math.round(p*100)/100,u=Math.round(p*10)/10;return String(Number.isInteger(c)?c:(Number.isInteger(u)?c:u)).replace(".",",");}
    const d=Math.round(p*10)/10;
    return d>0?String(d).replace(".",","):"<0,1";
};
const descontoVenda=x=>{
    const det=(x&&Array.isArray(x.itensDetalhe)?x.itensDetalhe:[]).filter(i=>i&&!i.cancelado);
    if(!det.length)return null;
    const temValor=i=>i.total!==null&&i.total!==undefined&&Number.isFinite(Number(i.total));
    const linhas=det.filter(i=>temValor(i)?Number(i.total)<0:/\bDESCONTO\b/.test(normP(i.desc)));
    if(!linhas.length)return null;
    const somaPositiva=det.reduce((a,i)=>temValor(i)&&Number(i.total)>0?a+Number(i.total):a,0);
    const valor=linhas.reduce((a,i)=>temValor(i)?a+Math.abs(Number(i.total)):a,0);
    const pct=(somaPositiva>0&&valor>0)?valor/somaPositiva*100:null;
    // Texto completo no chip; se não couber, a própria .tdItemChip corta com "…".
    const rotulo=pct!==null?"Desconto de "+_fmtPctDesc(pct)+"% (−"+fmt(valor)+")":"Desconto";
    const tip=[];
    if(pct!==null){
        tip.push("Desconto de "+_fmtPctDesc(pct)+"% (−"+fmt(valor)+")");
        tip.push("Itens: "+fmt(somaPositiva));
        tip.push("Total com desconto: "+fmt(somaPositiva-valor));
    }else{
        tip.push("Venda com desconto (valor não registrado no banco)");
    }
    tip.push("");
    for(const i of linhas){
        const q=String(i.qtd||"").trim();
        const nome=(q&&q!=="1"?q+"x ":"")+String(i.desc||"DESCONTO").trim();
        if(temValor(i)){
            const v=Math.abs(Number(i.total));
            tip.push(nome+": −"+fmt(v)+(somaPositiva>0?" ("+_fmtPctDesc(v/somaPositiva*100)+"%)":""));
        }else tip.push(nome);
    }
    tip.push("");
    tip.push("Clique para ver todos os itens");
    return{rotulo,tip:tip.join("\n"),valor,pct};
};

const itensTdHTML=(itensRaw,venda)=>{
    const t=String(limparItensVisuais(itensRaw)||"").trim();
    const desc=descontoVenda(venda);
    // Chip de desconto: vermelho, ao passar o mouse mostra o detalhamento; o
    // clique segue para a linha (abre o modal, como os demais chips).
    const chipDesc0=desc?'<span class="tdItemChip tdItemDesc" data-tip="'+esc(desc.tip)+'">'+esc(desc.rotulo)+'</span>':'';
    // Rastro do painel Duplicatas (v3.8.7): qual documento do par foi ocultado e por quê.
    const dupN=venda&&venda._dupNota;
    const chipDup=dupN?'<span class="tdItemChip tdItemDup" data-dup="'+esc(dupN.chave)+'" data-tip="'+esc(dupN.tip)+'">'+esc(dupN.rotulo)+'</span>':'';
    // Alerta de desconto acima do permitido (v3.43.0): só o ícone, com os itens na dica.
    const _anDg=_dgAnalisar(venda);
    const chipAlerta=(_anDg&&_anDg.temAcima)?'<span class="tdItemChip tdItemAlerta" role="img" aria-label="Desconto acima do permitido" data-tip="'+esc(_dgTip(_anDg)+"\n\nClique para ver todos os itens")+'">'+_dgSvg(13)+'</span>':'';
    const chipDesc=chipAlerta+chipDesc0+chipDup;
    if(!t)return chipDesc?{html:'<div class="tdItemsWrap">'+chipDesc+'</div>',title:""}:{html:"",title:""};
    const linhas=t.split(/\n+/g).map(s=>String(s||"").replace(/^⤷\s*/,"").trim()).filter(Boolean);
    const tituloPartes=[];
    // Monta chips — limita a MAX_ITENS_TD visíveis, resto mostrado no modal ao clicar
    let html='<div class="tdItemsWrap">';
    const visiveis = linhas.slice(0, MAX_ITENS_TD);
    const extras   = linhas.length - visiveis.length;
    for(const l of visiveis){
        const mm=l.match(/^(\d+(?:[,.]\d+)?)x\s+(.+)$/i);
        if(mm){
            const qtd=mm[1].replace(".",",");
            const nome=String(mm[2]||"").trim();
            html+='<span class="tdItemChip"'+(nome?' data-tip="'+esc(nome)+'"':'')+'>'+
                  '<span class="tdItemQtd mono">'+esc(qtd+"x")+'</span>'+esc(nome)+'</span>';
            tituloPartes.push(qtd+"x "+nome);
        }else{
            html+='<span class="tdItemChip">'+esc(l)+'</span>';
            tituloPartes.push(l);
        }
    }
    if(extras>0){
        // Chip de ellipsis — informa que há mais itens visíveis no modal
        html+='<span class="tdItemChip tdItemMais" data-tip="'+extras+' itens adicionais — clique para ver todos">+'+extras+' mais…</span>';
    }
    html+=chipDesc;
    html+='</div>';
    return{html,title:tituloPartes.join(" • ")};
};

