/* relatorio/script/25-proibidos.js — Central de Relatórios FDB · script do relatório clássico: lista de proibidos e formatação (trecho comum com os painéis).
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const LS_KEY="__cupons_proibidos__";
// PADRÃO DE FÁBRICA (v3.3.1): vazio. Antes trazia uma lista fixa de marcas de
// uma loja específica, aplicada automaticamente em qualquer instalação nova
// (e sempre que a lista do usuário ficasse vazia). Cada loja agora cadastra os
// próprios termos em Configurações → Proibidos; "Restaurar padrão" limpa a lista.
const proibidosPadrao=[];
const PROIB_FIXOS=["DESCONTO","<CANCELADO>","CANCELADO", "ACRÉSCIMO", "ACR�SCIMO" ];
const PROIB_FIXOS_N=new Set(PROIB_FIXOS.map(normP));
const uniq=a=>[...new Set(a)];
const escRe=s=>String(s||"").replace(/[-/\\^$*+?.()|[\]{}]/g,"\\$&");

// Detecta se uma entrada proibida é um filtro de valor (ex: >100, <50, >=200, =7000>150)
const _reValorProib = /^(>=|<=|>|<)[0-9]/;
const _isValorProib = v => {
    const s = String(v||"").trim();
    return _reValorProib.test(s) || /^\d[\d.,]*$/.test(s);
};

// Verifica se um valor numérico bate com um filtro de valor de proibido
const _valorBateProib=(expr,total)=>{
    const s=String(expr||"").trim();
    // Suporte a combinações: ex "=7000>150" (soma alvo E valor mínimo)
    // ou ">100=6578,96" (maior que 100 E próximo de 6578,96)
    const partes=s.split(/(?=[>=<])/g).filter(Boolean);
    for(const p of partes){
        const r=valorOk(p,total);
        if(r!==true)return false;
    }
    return true;
};

const lerProibidos=()=>{
    // v3.2.0: try/catch — com o armazenamento bloqueado o acesso LANÇA erro e a página inteira (tabela
    // incluída) deixava de carregar; agora cai nos proibidos embutidos/padrão.
    let raw=""; try{ raw=String(localStorage.getItem(LS_KEY)||"").trim(); }catch(_){ raw=""; }
    if(!raw)return proibidosPadrao.slice();
    let arr=[];
    if(raw.startsWith("[")){
        try{ const p=JSON.parse(raw); arr=Array.isArray(p)?p.map(String):[]; }
        catch(_){ arr=raw.replace(/^\[|\]$/g,"").split(","); }
    }else{
        arr=raw.split(/\n|,/g);
    }
    const limpo=uniq(arr.map(s=>s.trim()).filter(Boolean));
    return limpo.length?limpo:proibidosPadrao.slice();
};

let valoresProibidos=lerProibidos();
// Separa proibidos textuais dos filtros de valor
let _proibTextos=[];
let _proibValores=[];
let reProibidos=null;
const _recompileProibidos=()=>{
    _proibTextos=valoresProibidos.filter(v=>!_isValorProib(v)).map(normP).filter(Boolean);
    _proibValores=valoresProibidos.filter(_isValorProib);
    reProibidos=_proibTextos.length?new RegExp(_proibTextos.map(escRe).join("|"),"i"):null;
};
_recompileProibidos();

const setProibidosUser=(lista)=>{
    const limpo=uniq((lista||[]).map(s=>s.trim()).filter(Boolean));
    try{ localStorage.setItem(LS_KEY,limpo.join('\n')); }catch(_){ /* sem armazenamento: vale só nesta sessão */ }
    valoresProibidos=limpo.length?limpo:proibidosPadrao.slice();
    _recompileProibidos();
};
/* ==/BUSCA-COMUM== */

/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── Formato da lista de proibidos (v3.4.0) ──────────────────────────────────
// Formato aceito: UM termo por linha. Listas coladas de outros lugares chegam
// em formatos diversos (separadas por vírgula, ponto e vírgula, tabulação ou
// barra vertical, como lista JSON, com marcadores "- " / "1. ", entre aspas,
// com espaços sobrando ou repetidas) — aqui são detectadas e convertidas.
// Vírgula ENTRE DÍGITOS é decimal ("AGUA 1,5L", ">100=6578,96") e nunca separa
// termos. Limites iguais aos do servidor (_sanitizarProibidos).
const PROIB_MAX=500, PROIB_MAX_TAM=200;
const formatarProibidos=texto=>{
    const motivos=new Set();
    let bruto=String(texto==null?"":texto).replace(/\r\n?/g,"\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u00A0\u200B\uFEFF]/g," ");
    let partes=null;
    const t=bruto.trim();
    // Lista JSON: ["A","B"] (só se for JSON válido de strings/números).
    if(t.charAt(0)==="["&&t.charAt(t.length-1)==="]"){
        try{
            const arr=JSON.parse(t);
            if(Array.isArray(arr)&&arr.every(v=>typeof v==="string"||typeof v==="number")){ partes=arr.map(String); motivos.add("lista JSON"); }
        }catch(_){}
        if(!partes&&t.indexOf("\n")<0){ bruto=t.slice(1,-1); motivos.add("colchetes"); }
    }
    if(!partes){
        partes=[];
        bruto.split("\n").forEach(linha=>{
            let l=linha;
            if(/;/.test(l)){ motivos.add("ponto e vírgula"); }
            if(/\t/.test(l)){ motivos.add("tabulação"); l=l.replace(/\t+/g,";"); }
            if(/\|/.test(l)){ motivos.add("barra vertical"); l=l.replace(/\|/g,";"); }
            l.split(";").forEach(seg=>{
                // Mascara a vírgula decimal (\u0001 nunca sobra: controles já foram limpos).
                const m=seg.replace(/(\d),(?=\d)/g,"$1\u0001");
                if(m.indexOf(",")>=0){ motivos.add("vírgula"); m.split(",").forEach(x=>partes.push(x.replace(/\u0001/g,","))); }
                else partes.push(seg);
            });
        });
    }
    const lista=[], vistos=new Set();
    let duplicados=0, longos=0;
    for(const p0 of partes){
        let s=String(p0).trim();
        if(!s)continue;
        const semMarc=s.replace(/^(?:[-*•·▪►]|\d{1,3}[.)])\s+/,"");
        if(semMarc!==s){ motivos.add("marcadores"); s=semMarc.trim(); }
        const semAsp=s.replace(/^(["'“”‘’\x60])(.*)\1$/,"$2").replace(/^[“‘](.*)[”’]$/,"$1");
        if(semAsp!==s){ motivos.add("aspas"); s=semAsp.trim(); }
        if(/\s{2,}/.test(s)){ motivos.add("espaços extras"); s=s.replace(/\s+/g," "); }
        if(!s)continue;
        if(s.length>PROIB_MAX_TAM){ s=s.slice(0,PROIB_MAX_TAM).trim(); longos++; }
        // Repetido = mesmo termo sem acento/maiúsculas (é assim que o filtro compara).
        const chave=_isValorProib(s)?"V:"+s.replace(/\s+/g,""):"T:"+normP(s);
        if(vistos.has(chave)){ duplicados++; continue; }
        vistos.add(chave); lista.push(s);
    }
    if(duplicados)motivos.add(duplicados+(duplicados===1?" repetido removido":" repetidos removidos"));
    if(longos)motivos.add(longos+(longos===1?" termo cortado":" termos cortados")+" em "+PROIB_MAX_TAM+" caracteres");
    const formatado=lista.join("\n");
    // Linhas vazias/espaços nas pontas: ajusta sem alarde (não é "formato errado").
    const alterado=formatado!==String(texto==null?"":texto).replace(/\r\n?/g,"\n").replace(/\s+$/,"");
    return {lista, texto:formatado, alterado, motivos:[...motivos],
            valores:lista.filter(_isValorProib).length, excedente:Math.max(0,lista.length-PROIB_MAX)};
};
/* ==/BUSCA-COMUM== */
// Liga contador + formatação automática a uma textarea de proibidos.
// Conta a cada tecla; formata ao colar e ao sair do campo (formatar durante a
// digitação moveria o cursor). Devolve a função que formata e retorna a lista.
const ligarEditorProibidos=(ta,elCont)=>{
    if(!ta)return ()=>[];
    let aviso="";
    const pintar=(r)=>{
        if(!elCont)return;
        const n=r.lista.length;
        let txt=n===0?"Nenhum termo adicionado":(n===1?"1 termo adicionado":n+" termos adicionados");
        if(r.valores)txt+=" ("+r.valores+(r.valores===1?" filtro":" filtros")+" de valor)";
        let cor="var(--text-muted)";
        if(r.excedente){ txt+=" — limite de "+PROIB_MAX+": os "+r.excedente+" últimos não serão salvos"; cor="var(--danger)"; }
        else if(aviso){ txt+=" — "+aviso; cor="var(--success)"; }
        else if(r.alterado&&r.motivos.length){ txt+=" — formato será ajustado ao sair do campo"; cor="var(--st-warn)"; }
        elCont.textContent=txt; elCont.style.color=cor;
    };
    const aplicar=()=>{
        const r=formatarProibidos(ta.value);
        if(r.alterado){
            ta.value=r.texto;
            aviso=r.motivos.length?"formato ajustado automaticamente ("+r.motivos.join(", ")+")":"";
        }
        pintar(r);
        return r.lista.slice(0,PROIB_MAX);
    };
    ta.addEventListener("input",()=>{ aviso=""; pintar(formatarProibidos(ta.value)); });
    ta.addEventListener("paste",()=>{ setTimeout(aplicar,0); });
    ta.addEventListener("blur",aplicar);
    aplicar();
    return aplicar;
};

// Aplica proibidos embutidos na geração IMEDIATAMENTE (sem flash), depois
// sincroniza com o servidor para pegar atualizações feitas após a geração.
(function _syncProibidos(){
    // 1. Estado inicial — proibidos embutidos no HTML no momento da geração
    const _embutidos = DADOS && Array.isArray(DADOS.proibidosServidor) ? DADOS.proibidosServidor : [];
    // v3.22.0: com o servidor, a lista DESTE aparelho já vem na página (window.__APARELHO__)
    // e vale mesmo vazia (ele pode ter limpado a dele); senão, a embutida, como antes.
    let _doAparelho = null;
    try { const ap = window.__APARELHO__; if (ap && ap.prefs && Array.isArray(ap.prefs.proibidos)) _doAparelho = ap.prefs.proibidos.map(String); } catch (_) {}
    if (_doAparelho) {
        setProibidosUser(_doAparelho);
    } else if (_embutidos.length) {
        setProibidosUser(_embutidos);
    }
    // 2. Sincroniza com o servidor (pega atualizações posteriores à geração)
    try{
        _fetchJSON('/api/proibidos',{cache:'no-store'})
        .then(d=>{
            if(Array.isArray(d.proibidos)&&(d.efetivo===true||d.proibidos.length)){
                const antes=valoresProibidos.join("\n");
                setProibidosUser(d.proibidos);
                if(valoresProibidos.join("\n")!==antes){ try{ renderTabela(); }catch(_){} }
            }
        }).catch(()=>{});
    }catch(e){}
})();

