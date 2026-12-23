/* relatorio/script/70-ajuda-e-importacao.js — Central de Relatórios FDB · script do relatório clássico: ajuda dos coringas e importação de proibidos.
   @version 1.1.0
     1.1.0 - 2026-12-18 - Ajuda do apelido "cartao" (Crédito e Débito).
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// Coringas da busca (fonte única, também usada pelos painéis de tela única): [termo, explicação];
// termo vazio = título de seção.
const AJUDA_CORINGAS=[
    ["","Exclusão por colchetes"],
    ["[proibidos] ou [1p]","Use Insert ou Caps+P para adicionar [proibidos] — oculta vendas com itens proibidos"],
    ["[-proibidos] ou [-p]","Use Delete para adicionar [-proibidos] — mostra SOMENTE vendas com itens proibidos"],
    ["[a,~b,=c]","Exclui termos da lista: a=token, ~b=contém (substring), =c=exato. Separe por vírgula. Ex: [granel,~entrega,=pix]"],
    ["","Filtro por valor numérico"],
    ["> ou >=","Maior que / Maior ou igual. Ex: >100  Ex com exclusão: >100-pix-debito"],
    ["< ou <=","Menor que / Menor ou igual. Ex: <150  Ex com exclusão: <150-granel"],
    ["100-200","Intervalo de valores (de 100 até 200, inclusive)"],
    ["=151 ou =151*5","Combinação de vendas que somam até 151. Com tolerância: =151*5 (±5)"],
    ["","Teto da soma"],
    ["@5000","Entram as maiores vendas filtradas que somam até 5000, sem passar do limite. Pode vir colado (>150+gerencial@5000) ou separado por + (>150+gerencial+@5000). Vendas de valor zero ou negativo não entram."],
    ["","Coringas numéricos (parte inteira)"],
    ["*","1 ou mais dígitos e/ou vírgula — corresponde ao início do valor. Ex: 15* → 15,00 / 150,00 / 1500,00"],
    ["/","Dígitos quaisquer antes da vírgula (no começo e no fim do padrão, pode não haver nenhum). Ex: /15/ → 15,00 / 115,90 / 2150,00"],
    ["?","Exatamente 1 dígito na parte inteira. Ex: 1?0 → 100 / 110 / 190 (dentro do inteiro)"],
    ["","Coringas textuais"],
    ["palavra*","Começa com — ex.: RACAO* encontra RACAO PREMIUM, RACAO GATO etc."],
    ["*palavra","Termina com — ex.: *GATO encontra RACAO GATO, ALIMENTO GATO etc."],
    ["*palavra*","Contém (equivalente a ~palavra) — ex: *RACAO* encontra qualquer item com RACAO"],
    ["p*lavra","Curinga livre — * corresponde a qualquer sequência. Ex.: R*CAO encontra RACAO, RAÇÃO, RAT CAO etc."],
    ["","OU entre termos"],
    ["A|B","Mostra vendas que contenham A OU B. Ex: dinheiro|pix  Ex: >100+debito|credito"],
    ["A|B|C","Mais de dois termos. Ex.: granel|entrega|desconto (funciona na inclusão e na exclusão)"],
    ["","Campo específico"],
    ["vendedor:NOME","Filtra pelo vendedor exato (ou com curinga). Ex: vendedor:FULANO  vend:BELTRANO*"],
    ["item:PRODUTO","Filtra por item comprado. Ex: item:*RACAO*  item:GRANEL"],
    ["caixa:001","Filtra pelo caixa. Aliases: cx:1  caixa:001"],
    ["numero:123","Filtra pelo número do cupom/NF. Alias: num:123"],
    ["cliente:NOME","Filtra pelo nome do cliente. Alias: cli:FULANO*"],
    ["hora:14","Filtra pela hora, em qualquer minuto. Ex: hora:14*  hora:08  (também aceita horário: hora:08:26)"],
    ["pag:PIX","Filtra pela forma de pagamento. Aliases: pagamento:DINHEIRO  forma:CREDITO"],
    ["cartao","Vendas pagas em cartão (Crédito ou Débito). Também vale cartão, cartoes, cartao credito e cartao debito. Ex: cartao  -cartao  >100-cartao  cartao|pix  pag:cartao"],
    ["nat:VENDA","Filtra pela natureza da operação. Alias: natureza:*VENDA*"],
    ["tipo:ger","Filtra pelo tipo de documento. Valores: ger / nfce / nfe"],
    ["","Horário (HH:MM)"],
    ["08:26","Horário exato. Ex: 08:26 encontra as vendas feitas às 08:26"],
    ["9:35","Hora ou minuto com um dígito vale com zero à frente. Ex: 9:35 é o mesmo que 09:35"],
    ["0*:4*","Coringas no horário. Ex: 0*:4* são as vendas da hora que começa com 0 e minuto que começa com 4 (ex.: 00:40, 03:49, 09:45)"],
    ["1?:00","? vale um dígito. Ex: 1?:00 são as vendas das 10:00 às 19:00 em ponto"],
    ["08:00-12:00","Faixa de horários, inclusive. Se o início for depois do fim, a faixa passa da meia-noite. Ex: 22:00-02:00"],
    [">14:00 ou >=14:00","Depois do horário, ou a partir dele. Também < e <=. Ex: >=14:00"],
    ["-08:26 ou [08:26]","Exclui as vendas desse horário. Ex: -08:26  [0*:4*]"],
    ["","Frase exata"],
    ['"ração gato"',"Busca a frase inteira no texto da venda (vendedor, itens, pagamento etc.)"],
    ['"ND CAES"+>50',"Combina a frase exata com outros filtros usando +"],
    ["","Combinações (E, com +)"],
    ["+ (opcional)","Múltiplos filtros: a venda deve atender a todos (E). Ex: >50+dinheiro+-entrega"],
    ["A-B-C","Inclusão A com exclusões B e C (sem +). Ex: dinheiro-pix-cartao"],
    ["> ou < + exclusão","Ex: >100-pix-credito  <200-granel-gerencia-cartao"],
    ["Tipo ao lado da busca","Escolha Todos, Gerencial, NFC-e ou NF-e para restringir a pesquisa ao tipo"]
];
/* ==/BUSCA-COMUM== */
const abrirAjuda=()=>{
    linhaAtual=null;
    const b=qs("#copiarModal");if(b)b.style.display="none";const b1=qs("#copiarModalGer");if(b1)b1.style.display="none";const b2=qs("#copiarModalSemItens");if(b2)b2.style.display="none";
    qs("#mTitulo").textContent="Coringas disponíveis";
    qs("#mSub").textContent="Use no campo de busca para filtrar por valor, horário e/ou excluir termos.";
    const body=qs("#mBody"); body.innerHTML="";
    const _escM=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    for(const [k,v] of AJUDA_CORINGAS){
        const d=document.createElement('div');
        if(!k){ d.className='kv kvSep'; d.innerHTML='<div class="k" style="opacity:.5;font-size:12px;letter-spacing:.06em;text-transform:uppercase">'+_escM(v)+'</div><div class="v"></div>'; }
        else { d.className='kv'; d.innerHTML='<div class="k">'+_escM(k)+'</div><div class="v">'+_escM(v)+'</div>'; }
        body.appendChild(d);
    }
    qs("#ov").classList.add("on"); qs("#ov").setAttribute("aria-hidden","false");
};

const abrirVendedores=()=>{
    const ov=qs("#ovVend"); if(!ov)return;
    ov.classList.add("on"); ov.setAttribute("aria-hidden","false"); vendFiltro="";
    const q=qs("#vendQ"); if(q){q.value="";if(!window.matchMedia("(max-width:680px)").matches)q.focus();}
};
const fecharVendedores=()=>{ const ov=qs("#ovVend"); if(ov){ov.classList.remove("on"); ov.setAttribute("aria-hidden","true");} vendFiltro=""; const q=qs("#vendQ"); if(q)q.value=""; };
const abrirAcoes=()=>{ const ov=qs("#ovAcoes"); if(ov){ov.classList.add("on"); ov.setAttribute("aria-hidden","false");} };
const fecharAcoes=()=>{ const ov=qs("#ovAcoes"); if(ov){ov.classList.remove("on"); ov.setAttribute("aria-hidden","true");} };
// Mini modal "Copiar" (v3.16.0) — botão Copiar da barra do celular.
const abrirCopiar=()=>{ const ov=qs("#ovCopiar"); if(ov){ov.classList.add("on"); ov.setAttribute("aria-hidden","false");} };
const fecharCopiar=()=>{ const ov=qs("#ovCopiar"); if(ov){ov.classList.remove("on"); ov.setAttribute("aria-hidden","true");} };
// Botão Vendas (v3.16.0): rola até o início da lista de vendas (suave, salvo no modo Leve).
const irParaVendas=()=>{
    const alvo=qs(".tableWrap")||qs("#cards"); if(!alvo)return;
    const leve=document.documentElement.getAttribute("data-perf")==="leve";
    try{ alvo.scrollIntoView({behavior:leve?"auto":"smooth",block:"start"}); }catch(e){ alvo.scrollIntoView(true); }
};

// ── Importar proibidos do servidor (v3.22.1) ────────────────────────────────
// Num aparelho com lista própria: traz a lista padrão do servidor para o editor.
// "substituir" troca a lista; "juntar" acrescenta só os termos que faltam. Não
// salva sozinho — a pessoa confere e clica em Salvar.
const _BTN_IMPORTAR_PR = (id1, id2) =>
    '<div class="prImpBtns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">'
    + '<button class="btn" type="button" id="' + id1 + '" data-tip="Troca a lista deste aparelho pela lista padrão do servidor"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Importar<span class="prImpExtra"> do servidor</span></span></button>'
    + '<button class="btn" type="button" id="' + id2 + '" data-tip="Acrescenta à lista deste aparelho os termos do servidor que ainda não estão nela"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Juntar<span class="prImpExtra"> com os do servidor</span></span></button>'
    + '</div>';
