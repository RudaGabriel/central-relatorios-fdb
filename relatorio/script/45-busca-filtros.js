/* relatorio/script/45-busca-filtros.js — Central de Relatórios FDB · script do relatório clássico: filtros da busca: horário, coringas, campos e soma (trecho comum com os painéis).
   @version 1.1.0
     1.1.0 - 2026-12-18 - "cartao" (também cartão, cartoes, cartões, cartao credito, cartao debito) vale para as formas Crédito e Débito: inclui ou, com "-", exclui.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const semWS=s=>{
    let o="";
    for(const ch of String(s||"")){
        const c=ch.charCodeAt(0);
        if((c>32&&c!==160)||ch===","||ch==="."||ch==="-"||ch==="+"||ch==="*"||ch==="/"||ch==="?"||ch==="="||((ch>="0"&&ch<="9")))o+=ch;
    }
    return o;
};
const soNumeroBr=raw=>{
    let t=semWS(raw||"").toUpperCase();
    if(t.startsWith("R$"))t=t.slice(2);
    let x="";
    for(const ch of t)if((ch>="0"&&ch<="9")||ch===","||ch==="."||ch==="-")x+=ch;
    if(!x)return null;
    if(x.indexOf(",")>=0){ x=x.split(".").join("").replace(",","."); }
    else{ const p=x.split("."); if(p.length>1){ const l=p[p.length-1]||""; if(p.length>2||l.length===3)x=p.join(""); } }
    const n=Number(x); return Number.isFinite(n)?n:null;
};
const limparPadraoValor=p=>{ let o=""; for(const ch of semWS(p)){ if((ch>="0"&&ch<="9")||ch==="*"||ch==="/"||ch==="?"||ch===","||ch===".")o+=ch; } return o.split(".").join(""); };
const temDigito=s=>{ for(const ch of s)if(ch>="0"&&ch<="9")return true; return false; };

// ── HORÁRIO DA VENDA (campo hora: HH:MM ou HH:MM:SS) ─────────────────────────
// O termo de horário sempre tem ":" (para não virar valor numérico: 9:35 não é 935).
//   08:26             → exatamente 08:26
//   9:35              → 09:35 (hora ou minuto com um dígito vale com zero à frente)
//   0*:4*             → hora que começa com 0 e minuto que começa com 4 (ex.: 00:40, 03:49, 09:45)
//   1?:00             → ? vale um dígito (10:00 a 19:00 em ponto)
//   08:               → só a hora 08, qualquer minuto (enquanto se digita o minuto)
//   08:00-12:00       → faixa, inclusive; se o início for depois do fim, passa da meia-noite
//   >14:00 >=14:00    → depois / a partir do horário (também < e <=)
//   hora:14           → no campo hora:, só a hora (qualquer minuto); hora:08:26 também vale
const _reHoraOp     = /^(>=?|<=?)(\d{1,2}):(\d{1,2})$/;
const _reHoraFaixa  = /^(\d{1,2}):(\d{1,2})-(\d{1,2}):(\d{1,2})$/;
const _reHoraPartes = /^([0-9*?]{1,2})(:([0-9*?]{0,2}))?$/;
const _reParteHora  = Object.create(null);
// Uma parte (hora ou minuto) do termo contra os dois dígitos da venda.
const _casaParteHora = (p, s) => {
    let re = _reParteHora[p];
    if (!re) {
        const base = p.length === 1 ? (p === "?" ? "0?" : (/^\d$/.test(p) ? "0" + p : p)) : p;
        re = _reParteHora[p] = new RegExp("^" + base.replace(/\?/g, "\\d").replace(/\*/g, "\\d*") + "$");
    }
    return re.test(s);
};
// true se o termo tem forma de horário. exigeDoisPontos: sem ":" (ex.: "14") não é horário.
const _ehTermoHorario = (t, exigeDoisPontos) => {
    const s = String(t || "").trim();
    if (_reHoraOp.test(s) || _reHoraFaixa.test(s)) return true;
    const p = _reHoraPartes.exec(s);
    return !!p && (!exigeDoisPontos || p[2] !== undefined);
};
// Hora da venda como partes; null quando a venda não tem horário válido.
const _horaDaVenda = x => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(x && x.hora || "").trim());
    return m ? { h: m[1].padStart(2, "0"), m: m[2], min: Number(m[1]) * 60 + Number(m[2]) } : null;
};
// true/false para um termo de horário contra a venda x; null se o termo não for de horário.
const _casaHorario = (termo, x, exigeDoisPontos) => {
    const t = String(termo || "").trim();
    if (!_ehTermoHorario(t, exigeDoisPontos)) return null;
    const v = _horaDaVenda(x);
    if (!v) return false; // venda sem horário nunca casa
    const op = _reHoraOp.exec(t), fx = _reHoraFaixa.exec(t);
    const horaValida = (h, m) => Number(h) <= 23 && Number(m) <= 59; // horário impossível (ex.: 14:75) nunca casa
    if (fx) {
        if (!horaValida(fx[1], fx[2]) || !horaValida(fx[3], fx[4])) return false;
        const a = Number(fx[1]) * 60 + Number(fx[2]), b = Number(fx[3]) * 60 + Number(fx[4]);
        return a <= b ? (v.min >= a && v.min <= b) : (v.min >= a || v.min <= b);
    }
    if (op) {
        if (!horaValida(op[2], op[3])) return false;
        const lim = Number(op[2]) * 60 + Number(op[3]);
        if (op[1] === ">") return v.min > lim;
        if (op[1] === ">=") return v.min >= lim;
        if (op[1] === "<") return v.min < lim;
        return v.min <= lim;
    }
    const p = _reHoraPartes.exec(t);
    return _casaParteHora(p[1], v.h) && (!p[3] || _casaParteHora(p[3], v.m));
};

const consultaPareceValor=raw=>{
    const s=String(raw||"").trim();
    if(!s||s.startsWith("="))return false;
    if(/@\d/.test(s))return false; // "@" com número que não virou teto (ex.: @0): fica como texto, nunca como valor
    if(_ehTermoHorario(s,true))return false; // horário (08:26, >14:00, 08:00-12:00) nunca é valor
    const sx=semWS(s).toUpperCase();
    if(!sx)return false;
    if(sx.startsWith(">=")||sx.startsWith("<=")||sx.startsWith(">")||sx.startsWith("<"))return true;
    if(sx.startsWith("R$")||sx.indexOf(",")>=0)return true;
    if((sx.indexOf("*")>=0||sx.indexOf("/")>=0||sx.indexOf("?")>=0)&&temDigito(sx))return true;
    const dash=sx.indexOf("-");
    if(dash>0&&dash<sx.length-1&&temDigito(sx))return true;
    if(/^\d+$/.test(sx)&&sx[0]!=="0"&&sx.length<=4)return true;
    return false;
};

// Teto da soma (@N): "@" + valor, fora de aspas, até o fim, "+", espaço ou ")". Colado (gerencial@5000)
// ou separado (+@5000). Com mais de um, vale o menor. Valor zero ou inválido não é teto (fica como texto).
const extrairTeto=s=>{
    let texto="", teto=null, emAspas=false;
    for(let i=0;i<s.length;i++){
        const ch=s[i];
        if(ch==='"'){ emAspas=!emAspas; texto+=ch; continue; }
        if(!emAspas&&ch==="@"){
            const m=s.slice(i+1).match(/^([0-9][0-9.,]*)(?=$|[+\s)])/);
            const v=m?soNumeroBr(m[1]):null;
            if(v!==null&&v>0){ teto=teto===null?v:Math.min(teto,v); i+=m[1].length; continue; }
        }
        texto+=ch;
    }
    return{texto,teto};
};
const parseBusca=raw=>{
    let s=String(raw||"").trim().replace(/\[1p\]/gi,"[proibidos]").replace(/\[-p\]/gi,"[-proibidos]");
    // Buscas de soma (=ALVO, >MIN=ALVO) não recebem teto: nelas o "@" não é reconhecido.
    let teto=null;
    if(!/^=|^>=?[\d,.]+=\d/.test(s)){ const _t=extrairTeto(s); s=_t.texto; teto=_t.teto; }
    if(!s)return{inc:"",ign:[],proibidos:false,proibidosModo:0,teto};
    let inc=s,ign=[],proibidos=false,proibidosModo=0,temColchetes=false,mm;
    const rx=/\[([^\]]*)\]/g;
    const pushTerm=t=>{
        t=String(t||"").trim().replace(/^"+|"+$/g,""); if(!t)return;
        const n=normP(t);
        if(n==="PROIBIDOS"){proibidos=true;proibidosModo=1;return;}
        if(n==="-PROIBIDOS"){proibidos=false;proibidosModo=2;return;}
        let modo="inc"; if(t[0]==="~"){modo="cont";t=t.slice(1).trim();}else if(t[0]==="="){modo="eq";t=t.slice(1).trim();}
        t=normP(t); if(t)ign.push({modo,t});
    };
    while((mm=rx.exec(s))){ temColchetes=true; for(const p of String(mm[1]||"").split(","))pushTerm(p); }
    const sl=s.toLowerCase(); if(sl.indexOf("[-proibidos]")>=0){proibidos=false;proibidosModo=2;}else if(sl.indexOf("[proibidos]")>=0){proibidos=true;proibidosModo=1;}
    if(temColchetes||proibidosModo)inc=inc.replace(/\[[^\]]*\]/g," ").trim();
    const m=inc.match(/^(.*)\((.*)\)\s*$/);
    if(m){ inc=String(m[1]||"").trim(); for(const p of String(m[2]||"").split(","))pushTerm(p); }
    return{inc:inc.trim(),ign,proibidos,proibidosModo,teto};
};

const isDig=ch=>ch>="0"&&ch<="9";
const matchInicioFull=(pat,full)=>{
    const p=limparPadraoValor(pat); if(!p||!temDigito(p))return false;
    const s=String(full||""), comma=s.indexOf(",");
    const memo=new Map();
    const rec=(pi,si)=>{
        const key=pi+"|"+si; if(memo.has(key))return memo.get(key);
        if(pi>=p.length)return true; if(si>=s.length)return false;
        const ch=p[pi]; let ok=false;
        if(ch==="*"){
            let k=si; if(k<s.length&&(isDig(s[k])||s[k]===",")){ for(;k<s.length&&(isDig(s[k])||s[k]===",");k++)if(rec(pi+1,k+1)){ok=true;break;} }
        }else if(ch==="/"){
            if(!(comma>=0&&si>=comma)){ if(si<s.length&&isDig(s[si])){ let end=si; for(;end<s.length&&isDig(s[end])&&(comma<0||end<comma);end++){} for(let e=si+1;e<=end;e++)if(rec(pi+1,e)){ok=true;break;} } }
        }else if(ch==="?"){
            if(isDig(s[si])&&(comma<0||si<comma))ok=rec(pi+1,si+1);
        }else if(isDig(ch)||ch===","){
            if(s[si]===ch)ok=rec(pi+1,si+1);
        }else ok=rec(pi+1,si);
        memo.set(key,ok); return ok;
    };
    return rec(0,0);
};
const matchDentroInteiro=(pat,inteiro)=>{
    const p=limparPadraoValor(pat); if(!p||!temDigito(p))return false;
    let toks=""; for(const ch of p)if(isDig(ch)||ch==="/"||ch==="?")toks+=ch; if(!toks)return false;
    const s=String(inteiro||""); const memo=new Map();
    const rec=(pi,si)=>{
        const key=pi+"|"+si; if(memo.has(key))return memo.get(key);
        if(pi>=toks.length)return true;
        const ch=toks[pi]; let ok=false;
        const ponta=ch==="/"&&(pi===0||pi===toks.length-1);   // /15/ acha 115 e 151: nas pontas, "/" pode não consumir dígito
        if(si>=s.length&&!ponta)return false;
        if(ch==="/"){ let end=si; for(;end<s.length&&isDig(s[end]);end++){} for(let e=ponta?si:si+1;e<=end;e++)if(rec(pi+1,e)){ok=true;break;} }
        else if(ch==="?"){ ok=isDig(s[si])?rec(pi+1,si+1):false; }
        else{ ok=s[si]===ch?rec(pi+1,si+1):false; }
        memo.set(key,ok); return ok;
    };
    for(let start=0;start<s.length;start++)if(rec(0,start))return true;
    return false;
};

// ── GLOB TEXTUAL (busca no haystack completo, SEM âncoras) ───────────────
// * = qualquer sequência de chars em qualquer posição do texto normalizado.
// Exemplos (entrada já em normP):
//   "RACAO*"   → regex /RACAO.*/   — contém "RACAO" seguido de qq coisa
//   "*RACAO"   → regex /.*RACAO/   — contém qq coisa seguida de "RACAO"
//   "R*CAO"    → regex /R.*CAO/    — "R…CAO" em qualquer posição
//   "*RACAO*"  → regex /.*RACAO.*/ — mesmo efeito que ~RACAO (substring)
const matchGlobTxt = (pat, hay) => {
    if (!pat) return true;
    if (!hay)  return false;
    if (pat.indexOf("*") < 0) return hay.indexOf(pat) >= 0;
    const regStr = pat.split("*").map(p => escRe(p)).join(".*");
    try { return new RegExp(regStr).test(hay); } catch(e) { return false; }
};

// ── GLOB ANCORADO (^início…fim$) — para busca em campo específico ────────
// "RACAO*"   → /^RACAO.*$/ — campo começa com "RACAO"
// "*RACAO"   → /^.*RACAO$/ — campo termina com "RACAO"
// "*RACAO*"  → /^.*RACAO.*$/ — campo contém "RACAO"
const matchGlobAncorado = (pat, campo) => {
    if (!pat)   return campo === "";
    if (!campo) return pat === "*" || pat.replace(/\*/g, "") === "";
    if (pat.indexOf("*") < 0) return campo.indexOf(pat) >= 0;
    const regStr = "^" + pat.split("*").map(p => escRe(p)).join(".*") + "$";
    try { return new RegExp(regStr).test(campo); } catch(e) { return false; }
};

// ── BUSCA POR CAMPO ESPECÍFICO — sintaxe campo:valor ─────────────────────
// Aliases reconhecidos:
//   vendedor / vend    → x.vendedor
//   caixa    / cx      → x.caixa
//   numero   / num     → x.numero
//   item     / itens   → x.itens
//   cliente  / cli     → x.cliente
//   pagamento/ pag / forma → x.pagamentos
//   hora               → x.hora
//   natureza / nat     → x.natureza
//   tipo               → x.tipo  (gerencial | nfce | nfe)
// Suporta glob no valor: item:*RACAO* , vendedor:FULANO* , hora:14*
// Retorna true/false, ou null se o alias não for reconhecido (cai busca geral).
const _CAMPO_ALIAS = {
    vendedor:"vendedor", vend:"vendedor",
    caixa:"caixa",       cx:"caixa",
    numero:"numero",     num:"numero",
    item:"itens",        itens:"itens",
    cliente:"cliente",   cli:"cliente",
    pagamento:"pagamentos", pag:"pagamentos", forma:"pagamentos",
    hora:"hora",
    natureza:"natureza", nat:"natureza",
    tipo:"tipo"
};
const matchCampo = (alias, valor, x) => {
    const chave = _CAMPO_ALIAS[String(alias || "").toLowerCase()];
    if (!chave) return null; // alias desconhecido → busca geral
    // hora: aceita a hora (hora:14, hora:14*) ou o horário (hora:08:26, hora:>14:00, hora:08:00-12:00)
    if (chave === "hora") { const rh = _casaHorario(String(valor || "").trim(), x, false); if (rh !== null) return rh; }
    const v = normP(String(valor || ""));
    const c = normP(String(x[chave] || ""));
    if (chave === "tipo") return matchGlobAncorado(v.replace(/-/g, ""), c.replace(/-/g, ""));   // tipo:nfce e tipo:nfc-e
    return matchGlobAncorado(v, c);
};

// ── TIPO DE DOCUMENTO COMO TERMO ─────────────────────────────────────────
// "nfce", "nfc-e", "nfe" e "nf-e" valem pelo TIPO do documento (e não pelo texto: "nfe" também está em "ENFEITE").
const _modeloDoApelido = raw => {
    let t = String(raw == null ? "" : raw).trim();
    if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') t = t.slice(1, -1);
    else if (t[0] === "~" || t[0] === "=") t = t.slice(1).trim();
    const k = normP(t).replace(/-/g, "");
    return k === "NFCE" ? 65 : k === "NFE" ? 55 : null;
};

// ── APELIDO "CARTÃO" ─────────────────────────────────────────────────────
// "cartao", "cartão", "cartoes", "cartões" (e "cartao credito", "cartao de debito") valem para as formas de pagamento
// Crédito e Débito: "cartao" mostra as vendas pagas em cartão e "-cartao" (ou [cartao]) as esconde. O sentido antigo
// (o texto "cartao" em qualquer campo) continua valendo; o apelido só ACRESCENTA as vendas pagas em Crédito ou Débito.
// Funciona também em "pag:cartao", em "frase", em ~cartao, em =cartao e dentro de OR (cartao|pix).
const _APELIDOS_FORMA = {
    "CARTAO": ["CREDITO", "DEBITO"], "CARTOES": ["CREDITO", "DEBITO"],
    "CARTAO CREDITO": ["CREDITO"], "CARTAO DE CREDITO": ["CREDITO"], "CARTOES DE CREDITO": ["CREDITO"],
    "CARTAO DEBITO": ["DEBITO"], "CARTAO DE DEBITO": ["DEBITO"], "CARTOES DE DEBITO": ["DEBITO"]
};
// Formas de pagamento a que o termo se refere, ou null quando o termo não é um apelido.
const _formasDoApelido = raw => {
    let t = String(raw == null ? "" : raw).trim();
    if (!t) return null;
    const mc = /^(?:pagamento|pag|forma):(.*)$/i.exec(t);
    if (mc) t = mc[1].trim();
    if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') t = t.slice(1, -1);
    else if (t[0] === "~" || t[0] === "=") t = t.slice(1).trim();
    const k = normP(t);
    return Object.prototype.hasOwnProperty.call(_APELIDOS_FORMA, k) ? _APELIDOS_FORMA[k] : null;
};
// A venda foi paga em alguma das formas (comparação por palavra inteira: "CREDITO" não casa com "CREDIARIO").
const _vendaPagaEm = (x, formas) => {
    const palavras = normP(x && x.pagamentos || "").split(/[^A-Z0-9]+/);
    return formas.some(f => palavras.indexOf(f) >= 0);
};

// ── SPLIT RESPEITANDO ASPAS ───────────────────────────────────────────────
// Divide pelo separador sep, mas ignora separadores dentro de "…"
// Ex: splitRespeitandoAspas('"ração gato"+vendedor:fulano', '+')
//       → ['"ração gato"', 'vendedor:fulano']
const splitRespeitandoAspas = (str, sep) => {
    const parts = []; let cur = ""; let inQ = false;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === '"') { inQ = !inQ; cur += ch; }
        else if (!inQ && ch === sep) { parts.push(cur); cur = ""; }
        else { cur += ch; }
    }
    parts.push(cur);
    return parts;
};

// ── TESTE DE TERMO ÚNICO ─────────────────────────────────────────────────
// Avalia UM termo de inclusão/exclusão contra uma venda x.
// Ordem de avaliação (da mais específica para a mais geral):
//   1. OR  ( dinheiro|pix )
//   2. Frase exata  ( "ração gato" )
//   3. Prefixo de modo  ( ~cont , =exato )
//   4. Campo específico  ( vendedor:FULANO , item:*RACAO* )
//   4b. Horário         ( 08:26 , 0*:4* , >14:00 , 08:00-12:00 )
//   5. Valor numérico   ( >100 , 50-200 , 1* )
//   6. Glob textual     ( *RACAO* , RACAO* )
//   7. Exato / Contém / Token  (comportamento original)
// getHay/getToks são funções lazy para não computar quando desnecessário.
const _testTermBase = (raw, x, totalNum, getHay, getToks) => {
    const it0 = String(raw || "").trim(); if (!it0) return true;

    // 1. OR — qualquer sub-termo satisfazendo = true
    if (it0.indexOf("|") >= 0) {
        return it0.split("|").map(s => s.trim()).filter(Boolean)
            .some(p => _testTerm(p, x, totalNum, getHay, getToks));
    }

    // 2. FRASE EXATA entre aspas — busca no haystack completo normalizado
    if (it0.length >= 2 && it0[0] === '"' && it0[it0.length - 1] === '"') {
        const frase = normP(it0.slice(1, -1));
        if (!frase) return true;
        return getHay().indexOf(frase) >= 0;
    }

    // 3. Prefixo de modo: ~ = contém (substring), = = exato
    let modo = "tok", it = it0;
    if (it[0] === "~") { modo = "cont"; it = it.slice(1).trim(); }
    else if (it[0] === "=") { modo = "eq";   it = it.slice(1).trim(); }
    if (!it) return true;

    // 4. CAMPO:VALOR — ex: vendedor:FULANO, item:*RACAO*, hora:14, cx:001
    const cIdx = it.indexOf(":");
    if (cIdx > 0 && cIdx < it.length - 1 && /^[a-zA-Z]+$/.test(it.slice(0, cIdx))) {
        const r = matchCampo(it.slice(0, cIdx), it.slice(cIdx + 1).trim(), x);
        if (r !== null) return r; // null = alias desconhecido → cai para etapas abaixo
    }

    // 4b. HORÁRIO — só com ":" no termo (08:26, 9:35, 0*:4*, 08:00-12:00, >14:00)
    if (it.indexOf(":") >= 0) { const rh = _casaHorario(it, x, true); if (rh !== null) return rh; }

    // 5. VALOR NUMÉRICO (operadores >, <, >=, <=, R$, intervalo, coringa numérico)
    if (consultaPareceValor(it)) return valorOk(it, totalNum) === true;

    // 6. TEXTO — normaliza para comparação
    const term = normP(it); if (!term) return true;

    // 6a. GLOB TEXTUAL — * em termo não-numérico (ex: RACAO*, *CAO, R*CAO)
    if (term.indexOf("*") >= 0) return matchGlobTxt(term, getHay());

    // 7. EXATO (=), CONTÉM (~), TOKEN (padrão)
    if (modo === "eq") {
        const hay = getHay(); const toks = getToks();
        return hay === term || toks.includes(term)
            || normP(x.vendedor   || "") === term
            || normP(x.pagamentos || "") === term
            || normP(x.caixa      || "") === term
            || normP(x.numero     || "") === term
            || normP(String(x.total || "")) === term
            || normP(String(x.itens || "")) === term;
    }
    if (modo === "cont") return getHay().indexOf(term) >= 0;
    return getToks().includes(term); // tok padrão
};

// Termo de inclusão/exclusão: o apelido "cartão" (Crédito ou Débito) soma-se ao teste de sempre (superconjunto: nada deixa de ser achado).
const _testTerm = (raw, x, totalNum, getHay, getToks) => {
    const modelo = _modeloDoApelido(raw);
    if (modelo !== null) return Number(x && x.modelo || 0) === modelo;
    const formas = _formasDoApelido(raw);
    if (formas && _vendaPagaEm(x, formas)) return true;
    return _testTermBase(raw, x, totalNum, getHay, getToks);
};

const valorOk=(q,total)=>{
    if(!Number.isFinite(total))return null;
    const raw=String(q||"").trim(); if(!raw)return null;
    const sx=semWS(raw).toUpperCase(); if(!sx||sx.startsWith("="))return null;
    const temCoringa=(sx.indexOf("*")>=0||sx.indexOf("/")>=0||sx.indexOf("?")>=0)&&temDigito(sx);
    const tStr=fmtCopia(total); const full=tStr, inteiro=full.split(",")[0]||full;
    if(temCoringa){
        const partes=sx.split("+").map(p=>p.trim()).filter(Boolean);
        for(const p of partes){
            if(p.indexOf("*")>=0){ if(matchInicioFull(p,full))return true; }
            else{ if(matchDentroInteiro(p,inteiro))return true; }
        }
        return false;
    }
    if(!temDigito(sx))return null;
    const ops=[">=","<=",">","<"];
    for(const op of ops)if(sx.startsWith(op)){
        const n=soNumeroBr(sx.slice(op.length)); if(n===null)return null;
        if(op===">")return total>n; if(op==="<")return total<n;
        if(op===">=")return total>=n; return total<=n;
    }
    const dash=sx.indexOf("-");
    if(dash>0&&dash<sx.length-1){
        const a=soNumeroBr(sx.slice(0,dash)), b=soNumeroBr(sx.slice(dash+1));
        if(a===null||b===null)return null;
        return total>=Math.min(a,b)&&total<=Math.max(a,b);
    }
    let qv=sx.startsWith("R$")?sx.slice(2):sx;
    qv=qv.replace(/[.,]/g,""); const tv=tStr.replace(/[.,]/g,"");
    if(!qv)return null; return tv.indexOf(qv)>=0;
};

const parseSomaQuery=raw=>{
    const s=semWS(String(raw||""));
    if(s.indexOf("@")>=0)return null; // o teto (@N) não se combina com a soma (=ALVO): sem resultado, em vez de número errado
    if(!s.startsWith("=")&&!s.match(/^(>=?)\d/))return null;
    // Suporta =ALVO>MIN ou =ALVO>=MIN: soma exata alvo com filtro mínimo por venda
    const mComMin=s.match(/^=([0-9,.]+)(>=?)([0-9,.]+)$/);
    if(mComMin){
        const alvo=soNumeroBr(mComMin[1]); if(alvo===null)return null;
        const minVal=soNumeroBr(mComMin[3]); if(minVal===null)return null;
        return{alvo, tol:0, minPorVenda:minVal, minOp:mComMin[2]};
    }
    // Suporta >MIN=ALVO ou >=MIN=ALVO (ordem invertida — equivalente ao anterior)
    // Ex: ">50=1200" → minPorVenda=50, alvo=1200
    const mMinFirst=s.match(/^(>=?)(\d[0-9,.]*)=(\d[0-9,.]*)$/);
    if(mMinFirst){
        const minVal=soNumeroBr(mMinFirst[2]); if(minVal===null)return null;
        const alvo=soNumeroBr(mMinFirst[3]);   if(alvo===null)return null;
        return{alvo, tol:0, minPorVenda:minVal, minOp:mMinFirst[1]};
    }
    if(!s.startsWith("="))return null;
    const body=s.slice(1); if(!body||body==="*")return null;
    const parts=body.split("*");
    const alvo=soNumeroBr(parts[0]); if(alvo===null)return null;
    const tol=parts.length>1?(soNumeroBr(parts[1])??0):0;
    return{alvo,tol,minPorVenda:null,minOp:null};
};

let vendAtual="",vendFiltro="",qAtual="",qInc="",tipoBusca="todos",linhaAtual=null,somaSel=null,somaKey="";
const tipoLinhaOk=x=>{
    if(tipoBusca==="todos")return true;
    const m=Number(x&&x.modelo||0);
    if(tipoBusca==="gerencial")return m===99;
    if(tipoBusca==="nfce")    return m===65;
    if(tipoBusca==="nfe")     return m===55;
    return true;
};
const vendaTemProibido=x=>{
    // NF-e (modelo 55) não participa do filtro de proibidos — é documento fiscal diferente
    if(Number(x&&x.modelo||0)===55) return false;
    const total=Number(x&&x.total||0);
    if(reProibidos&&reProibidos.test(String(x?.itens||"")))return true;
    if(_proibValores.length){
        for(const expr of _proibValores){if(_valorBateProib(expr,total))return true;}
    }
    return false;
};

// Teto da soma (@N): entram as maiores vendas filtradas que cabem no limite (mesma ordem do =ALVO).
const calcTetoSel=teto=>{
    const chave="@"+teto+"|"+qAtual+"|"+vendAtual+"|"+tipoBusca;
    if(chave===somaKey&&somaSel&&somaSel.modo==="ate")return;
    somaKey=chave;
    // Candidatos: passam nos filtros comuns (tipo, vendedor, colchetes, +termos e valor por venda).
    // O contexto sai sem o teto e fora do cache da lista (_passaFiltroCtxCache), que segue valendo para a tela.
    const ctxC=_construirCtxFiltro(qAtual,vendAtual,true);
    const itens=[];
    for(let i=0;i<DADOS.vendas.length;i++){
        const x=DADOS.vendas[i];
        const v=Number(x.total||0); if(!Number.isFinite(v)||v<=0)continue;
        if(passaFiltroFast(x,i,ctxC))itens.push({i,v});
    }
    itens.sort((a,b)=>b.v-a.v);
    const sel=new Set(); let soma=0; const lim=teto+0.005;
    for(const it of itens)if(soma+it.v<=lim){soma+=it.v;sel.add(it.i);}
    somaSel={alvo:teto,tol:0,soma,sel,modo:"ate"};
};
// Combinação de vendas que soma o alvo: primeiro um par; depois, qualquer quantidade (em centavos). Sem combinação exata,
// devolve a maior soma que não passe de alvo+tolerância; null quando o alvo é grande demais para a procura completa.
const _somaExata=(itens,alvo,tol)=>{
    const alvoC=Math.round(alvo*100), tetoC=Math.round((alvo+tol)*100);
    if(!(alvoC>0))return null;
    const c=itens.map(it=>Math.round(it.v*100)), visto=new Map();
    for(let i=0;i<c.length;i++){ const j=visto.get(alvoC-c[i]); if(j!==undefined)return [itens[j],itens[i]]; visto.set(c[i],i); }
    if(tetoC>3000000)return null;
    const de=new Int32Array(tetoC+1); de[0]=-1;   // de[s] = índice (+1) da última venda usada para chegar à soma s
    let maior=0, passos=0;                          // passos: limite para a tela não congelar em períodos grandes
    for(let i=0;i<c.length&&!de[alvoC]&&passos<5e7;i++){
        const v=c[i]; if(v<=0||v>tetoC)continue;
        const topo=Math.min(tetoC,maior+v);
        for(let s=topo;s>=v;s--)if(!de[s]&&de[s-v]){ de[s]=i+1; if(s>maior)maior=s; }
        passos+=topo-v+1;
    }
    let s=de[alvoC]?alvoC:tetoC; while(s>0&&!de[s])s--;
    const sel=[]; while(s>0){ const i=de[s]-1; sel.push(itens[i]); s-=c[i]; }
    return sel.length?sel:null;
};
const calcSomaSel=()=>{
    const tetoQ=parseBusca(qAtual).teto;
    if(tetoQ!==null){ calcTetoSel(tetoQ); return; }
    const p=parseSomaQuery(qInc||qAtual);
    if(!p){somaSel=null;somaKey="";return;}
    const key=(vendAtual||"")+"|"+p.alvo+"|"+p.tol+"|"+(p.minPorVenda||"");
    if(key===somaKey&&somaSel)return;
    somaKey=key;
    const itens=[];
    for(let i=0;i<DADOS.vendas.length;i++){
        const x=DADOS.vendas[i];
        if(!tipoLinhaOk(x)||(vendAtual&&x.vendedor!==vendAtual))continue;
        const v=Number(x.total||0); if(!Number.isFinite(v)||v<=0)continue;
        // Filtra por valor mínimo por venda quando especificado (ex: =2200>150)
        if(p.minPorVenda!==null){
            const op=p.minOp||">";
            if(op===">="&&v<p.minPorVenda)continue;
            if(op===">"&&v<=p.minPorVenda)continue;
        }
        itens.push({i,v});
    }
    itens.sort((a,b)=>b.v-a.v);
    const sel=new Set(); let soma=0;
    const ex=itens.find(it=>Math.abs(it.v-p.alvo)<0.005);
    if(ex){sel.add(ex.i);soma=ex.v;}
    else{
        const achado=_somaExata(itens,p.alvo,p.tol);
        if(achado){ for(const it of achado){soma+=it.v;sel.add(it.i);} }
        else{ const lim=p.alvo+p.tol+0.005; for(const it of itens)if(soma+it.v<=lim){soma+=it.v;sel.add(it.i);} }
    }
    somaSel={alvo:p.alvo,tol:p.tol,soma,sel};
};

// _construirCtxFiltro — monta o contexto de filtro UMA vez por busca.
// ANTES: renderTabela() e passaFiltro() duplicavam a montagem do objeto ctx
// (DRY), e passaFiltroFast() reprocessava _qs/_ehSoma/parts/incParts/excParts
// a CADA item da tabela — mas esses valores dependem só da query atual (ctx.q),
// não do item — ou seja, para um dia com 3000 vendas e uma busca com "+"/OR/
// campo:, o MESMO parsing de texto rodava 3000 vezes seguidas produzindo
// sempre o mesmo resultado. Hoisting: computa uma vez aqui, reusa por item.
const _construirCtxFiltro = (rawQuery, vend, semTeto) => {
    const p = parseBusca(rawQuery);
    const q = String(p.inc || "").trim();
    const ctx = {
        tipoOk: tipoLinhaOk,
        vend: vend,
        pm: p.proibidosModo || 0,
        ign: p.ign || [],
        q,
        ehSoma: false,
        teto: null,
        incParts: [],
        excParts: []
    };
    // Teto da soma (@N): a lista mostra só a seleção de calcSomaSel; semTeto = contexto dos candidatos.
    if (!semTeto && p.teto !== null) { ctx.teto = p.teto; ctx.ehSoma = true; return ctx; }
    if (!q) return ctx;

    // ── Detecta query de soma/combinação (=VALOR , =VALOR*TOL , >MIN=ALVO) ──
    // Soma: "=ALVO" ou ">MIN=ALVO". Um ">=N" sem segundo "=" é comparação de valor (antes caía aqui e não trazia nenhuma venda).
    const _qs = semWS(q);
    ctx.ehSoma = _qs.startsWith("=")
        || /^>=?[\d,.]+=\d/.test(_qs);
    if (ctx.ehSoma) return ctx; // soma não usa incParts/excParts

    // ── Divide por + respeitando "frases entre aspas" ────────────────────
    // O hífen de "nfc-e" e "nf-e" faz parte do nome: não é o sinal de exclusão.
    const qTipos = q.replace(/(^|[^a-z0-9])nf(c?)-e(?![a-z0-9])/gi, "$1nf$2e");
    const parts = splitRespeitandoAspas(qTipos, "+").map(v => String(v || "").trim()).filter(Boolean);
    const incParts = [], excParts = [];
    for (const part of parts) {
        if (part[0] === "-" && part.length > 1) {
            // Exclusão explícita: -termo
            excParts.push(part.slice(1).trim());
        } else {
            // Verifica inline "-" separador de exclusão (ex: "dinheiro-cartao")
            // Ignora "-" dentro de aspas e antes de dígito (operadores numéricos)
            let splitIdx = -1;
            let inQ2 = false;
            for (let ci = 1; ci < part.length; ci++) {
                if (part[ci] === '"') { inQ2 = !inQ2; continue; }
                if (!inQ2 && part[ci] === "-" && !/\d/.test(part[ci + 1] || "")) {
                    splitIdx = ci; break;
                }
            }
            if (splitIdx > 0) {
                const base = part.slice(0, splitIdx).trim();
                const rest = part.slice(splitIdx + 1);
                if (base) incParts.push(base);
                for (const ex of rest.split("-").map(s => s.trim()).filter(Boolean)) excParts.push(ex);
            } else {
                incParts.push(part);
            }
        }
    }
    ctx.incParts = incParts;
    ctx.excParts = excParts;
    return ctx;
};

const passaFiltroFast = (x, i, ctx) => {
    if (!ctx.tipoOk(x)) return false;
    if (ctx.vend && x.vendedor !== ctx.vend) return false;
    const pm = ctx.pm;
    if (pm === 2 && Number(x && x.modelo || 0) === 55) return false;   // NF-e não tem item proibido: aparece em [proibidos], nunca em [-proibidos]
    if (pm === 1 && vendaTemProibido(x)) return false;
    if (pm === 2 && !vendaTemProibido(x)) return false;

    const totalNum = Number(x.total || 0);
    // Lazy — só computa hayN e toks quando algum caminho precisar
    let _hay = "", _toks = null;
    const getHay  = () => { if (!_hay)  _hay  = normP(x._busca + " " + String(x.total || "")); return _hay; };
    const getToks = () => { if (!_toks) _toks = getHay().split(" ").filter(Boolean); return _toks; };

    // ── Exclusões de colchetes [a,~b,=c] ─────────────────────────────────
    const ign = ctx.ign;
    if (ign.length) {
        for (const o of ign) {
            const term = normP(o?.t || ""); if (!term) continue;
            const modeloIgn = _modeloDoApelido(o.t);   // [nfe] e [nfc-e] excluem pelo tipo do documento
            if (modeloIgn !== null) { if (Number(x.modelo || 0) === modeloIgn) return false; continue; }
            const formasIgn = _formasDoApelido(o.t);
            if (formasIgn && _vendaPagaEm(x, formasIgn)) return false;
            // Horário em colchetes ([08:26], [0*:4*], [08:00-12:00]) vale para qualquer modo
            if (term.indexOf(":") >= 0) {
                const rh = _casaHorario(term, x, true);
                if (rh !== null) { if (rh) return false; continue; }
            }
            if (o.modo === "eq") {
                if (getHay() === term || getToks().includes(term)
                    || normP(x.vendedor||"") === term || normP(x.pagamentos||"") === term
                    || normP(x.caixa||"")   === term || normP(x.numero||"")    === term
                    || normP(String(x.total||"")) === term || normP(String(x.itens||"")) === term
                ) return false;
            } else if (o.modo === "cont") {
                if (getHay().indexOf(term) >= 0) return false;
            } else {
                if (getToks().includes(term)) return false;
            }
        }
    }

    // ── Query de soma (=ALVO, >MIN=ALVO ou teto @N) já identificada em _construirCtxFiltro ──
    // Vem antes de "!ctx.q": o teto sozinho (@5000) tem a consulta vazia e não pode liberar todas as vendas.
    if (ctx.ehSoma) return !!(somaSel && somaSel.sel && somaSel.sel.has(i));

    if (!ctx.q) return true;

    // ── incParts/excParts já divididos em _construirCtxFiltro (uma vez
    // por busca, não por item) ────────────────────────────────────────────
    const incParts = ctx.incParts, excParts = ctx.excParts;

    // ── Avalia exclusões: qualquer exclusão que bater → rejeita a venda ──
    if (excParts.length) {
        for (const ex of excParts) {
            if (_testTerm(ex, x, totalNum, getHay, getToks) === true) return false;
        }
    }
    if (!incParts.length) return true;

    // ── Fast path: único termo sem features especiais ─────────────────────
    if (incParts.length === 1) {
        const q1 = String(incParts[0] || "").trim();
        // Atalho histórico "caixa NNN"
        if (/^caixa\s*\d{1,3}$/i.test(q1)) {
            const cx = q1.match(/^caixa\s*(\d{1,3})$/i);
            return cx ? String(x.caixa||"").padStart(3,"0") === String(cx[1]).padStart(3,"0") : false;
        }
        const modeloFP = _modeloDoApelido(q1);
        if (modeloFP !== null) return Number(x.modelo || 0) === modeloFP;
        // Apelido "cartão" (Crédito ou Débito): soma-se ao teste de sempre, que segue valendo logo abaixo.
        const formasFP = _formasDoApelido(q1);
        if (formasFP && _vendaPagaEm(x, formasFP)) return true;
        // Verifica se o termo usa features novas: OR, campo:, glob*, "frase"
        const cIdxFP = q1.indexOf(":");
        const temFeatureNova =
            q1.indexOf("|") >= 0 ||
            _ehTermoHorario(q1.replace(/^~\s*/, ""), true) ||
            (cIdxFP > 0 && /^[a-zA-Z]+$/.test(q1.slice(0, cIdxFP)) && !!_CAMPO_ALIAS[q1.slice(0, cIdxFP).toLowerCase()]) ||
            (q1.indexOf("*") >= 0 && !consultaPareceValor(q1)) ||
            (q1.length >= 2 && q1[0] === '"' && q1[q1.length - 1] === '"');
        if (!temFeatureNova) {
            // Fast path original: busca em _busca (string normalizada de todos os campos)
            const camposTxt = x._busca;
            const ql = rmAcento(q1).toLowerCase();
            if (camposTxt.indexOf(ql) >= 0) {
                if (consultaPareceValor(q1)) {
                    // Termo parece valor numérico: exige match em campo textual OU valor
                    return rmAcento(x.vendedor||"").toLowerCase().indexOf(ql) >= 0
                        || rmAcento(x.pagamentos||"").toLowerCase().indexOf(ql) >= 0
                        || rmAcento(x.itens||"").toLowerCase().indexOf(ql) >= 0
                        || rmAcento(x.caixa||"").toLowerCase().indexOf(ql) >= 0
                        || valorOk(q1, totalNum) === true;
                }
                return true;
            }
            return valorOk(q1, totalNum) === true;
        }
    }

    // ── Multi-part (AND): TODOS os incParts devem satisfazer ─────────────
    for (const inc of incParts) {
        if (_testTerm(inc, x, totalNum, getHay, getToks) !== true) return false;
    }
    return true;
};

// passaFiltro: wrapper com contexto montado a partir do estado global.
// Usado por montarTextoCopia e filtros de copiar.
// Cache de parseBusca: evita chamar parseBusca N vezes para a mesma busca.
// Chave COMPOSTA (busca + vendedor + tipo) — não depende de nenhum call site
// lembrar de chamar _invalidarCtxCache() manualmente. BUG CORRIGIDO: a versão
// anterior invalidava só por mudança no texto de busca; trocar de vendedor
// pela lista lateral SEM alterar o texto deixava o cache com o vendedor
// ANTERIOR, e as funções de Copiar (que passam por aqui) acabavam incluindo
// vendas de outros vendedores mesmo com a tabela na tela mostrando só o
// vendedor selecionado corretamente (que usa seu próprio ctx, sem cache).
let _passaFiltroCtxCache = null, _passaFiltroKeyCache = "";
const _invalidarCtxCache = () => { _passaFiltroCtxCache = null; };
const passaFiltro = (x, i) => {
    const raw = String(qAtual || "").trim();
    const key = raw + "|" + vendAtual + "|" + tipoBusca;
    if (key !== _passaFiltroKeyCache || !_passaFiltroCtxCache) {
        _passaFiltroKeyCache = key;
        _passaFiltroCtxCache = _construirCtxFiltro(raw, vendAtual);
    }
    return passaFiltroFast(x, i, _passaFiltroCtxCache);
};
/* ==/BUSCA-COMUM== */

