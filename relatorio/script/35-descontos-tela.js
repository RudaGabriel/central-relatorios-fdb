/* relatorio/script/35-descontos-tela.js — Central de Relatórios FDB · script do relatório clássico: descontos: área dedicada e janela.
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Descontos acima do permitido (v3.43.0): área dedicada ─────────────────────────────────────────────
// Reúne todas as vendas da lista com algum item acima do limite do grupo (política em Configurações). O botão
// "Descontos" do topo só aparece quando há resultado; cada venda tem o alerta na lista e no detalhe.
const abrirDescontos = () => {
    if (document.getElementById("ovDesc")) return;   // guarda contra abertura dupla
    const bg = document.createElement("div"); bg.className = "ov"; bg.id = "ovDesc"; bg.setAttribute("aria-hidden", "false");
    const escKey = e => { if (e.key === "Escape") fechar(); };
    const fechar = () => { document.removeEventListener("keydown", escKey); _fecharOverlayAnimado(bg); };
    let filtro = "";   // vendedor escolhido ("" = todos)
    const cartao = e => {
        const v = e.venda;
        return '<div class="dgSale" role="button" tabindex="0" data-chave="' + esc(_chaveVenda(v)) + '">'
            + '<div class="dgSaleHead"><span class="dgTipo">' + esc(_tipoLabel(v)) + '</span><span class="mono dgNum">#' + esc(v.numero || "") + '</span>'
            + '<span class="mono dgHora">' + esc(String(v.hora || "").substring(0, 5)) + '</span><span class="dgVend">' + esc(v.vendedor || "") + '</span>'
            + '<span class="mono dgTot">' + esc(fmt(v.total || 0)) + '</span></div>'
            + '<ul class="dgItens">' + e.an.acima.map(i => '<li>' + _dgSvg(13) + '<span class="dgItDesc">' + esc(i.desc) + '</span><span class="dgGrp">' + esc(i.grupo) + '</span>'
                + '<span class="mono dgPct">' + esc(_dgFmtPct(i.pct)) + '% <small>(limite ' + esc(_dgFmtPct(i.max)) + '%)</small></span>'
                + '<span class="mono dgExc">excede ' + esc(fmt(i.excesso)) + '</span></li>').join("") + '</ul></div>';
    };
    const render = () => {
        const r = _dgResumo();
        if (!r.vendas) { fechar(); return; }   // nada mais acima do permitido (a lista mudou)
        if (filtro && !r.porVendedor.some(x => x.nome === filtro)) filtro = "";
        const lista = r.lista.filter(e => !filtro || String(e.venda.vendedor || "(sem vendedor)") === filtro);
        const chips = r.porVendedor.length > 1
            ? '<div class="dgChips" role="group" aria-label="Filtrar por vendedor"><button type="button" class="dgChip' + (!filtro ? ' on' : '') + '" data-v="">Todos (' + r.vendas + ')</button>'
                + r.porVendedor.map(x => '<button type="button" class="dgChip' + (filtro === x.nome ? ' on' : '') + '" data-v="' + esc(x.nome) + '">' + esc(x.nome) + ' (' + x.qtd + ')</button>').join("") + '</div>'
            : "";
        bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="mhead"><div style="flex:1 1 240px;min-width:0"><div class="mtitle">Descontos acima do permitido</div>'
            + '<div class="msub">' + r.vendas + (r.vendas === 1 ? ' venda' : ' vendas') + ' com ' + r.itens + (r.itens === 1 ? ' item' : ' itens') + ' acima do limite do grupo. Desconto a mais que o permitido: ' + esc(fmt(r.excesso)) + '. Clique numa venda para ver os detalhes.</div></div>'
            + '<button class="btn" id="dgFechar" type="button"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</button></div>'
            + '<div class="mbody dgCorpo">' + chips + '<div class="dgLista">' + lista.map(cartao).join("") + '</div></div></div>';
        bg.querySelector("#dgFechar").addEventListener("click", fechar);
    };
    const abrirVenda = el => {
        // Pela chave estável: depois de uma atualização no lugar, a posição (_idx) pode apontar para outra venda.
        const chave = el.getAttribute("data-chave") || "";
        const v = DADOS.vendas.find(x => _chaveVenda(x) === chave);
        if (!v) { render(); return; }   // a venda saiu da lista nesta atualização: redesenha a janela
        fechar();
        setTimeout(() => abrirModal(v), 120);   // a janela da venda abre assim que esta termina de sair
    };
    bg.addEventListener("click", e => {
        if (e.target === bg) { fechar(); return; }
        const ch = e.target.closest ? e.target.closest(".dgChip") : null;
        if (ch) { filtro = ch.getAttribute("data-v") || ""; render(); return; }
        const c = e.target.closest ? e.target.closest(".dgSale") : null;
        if (c) abrirVenda(c);
    });
    bg.addEventListener("keydown", e => {
        if ((e.key === "Enter" || e.key === " ") && e.target && e.target.classList && e.target.classList.contains("dgSale")) { e.preventDefault(); abrirVenda(e.target); }
    });
    bg._render = render;   // a atualização no lugar redesenha a janela aberta
    render();
    if (!document.getElementById("ovDesc") && bg.querySelector(".modal")) {
        document.body.appendChild(bg);
        void bg.offsetWidth;          // força reflow p/ a transição de opacidade rodar
        bg.classList.add("on");
        document.addEventListener("keydown", escKey);
    }
};
{ const _bd = document.getElementById("btnDescontos"); if (_bd) _bd.addEventListener("click", abrirDescontos); }
_dgAtualizarBotao();
{ const _b = document.getElementById("btnDuplicatas"); if (_b) _b.addEventListener("click", () => abrirDuplicatas(_dupPendentes)); }
// Chip "Duplicata" da tabela abre o painel com o par destacado (captura: não
// deixa o clique seguir para a linha, que abriria o modal da venda).
document.addEventListener("click", (e) => {
    const chip = e.target && e.target.closest ? e.target.closest(".tdItemDup") : null;
    if (!chip) return;
    e.preventDefault(); e.stopPropagation();
    abrirDuplicatas(_dupPendentes, chip.getAttribute("data-dup") || "");
}, true);
// Volta de uma troca de escolha (recarga): reabre o painel no par e confirma.
let _dupReabrir = null;
try { _dupReabrir = JSON.parse(sessionStorage.getItem(SS_DUP_REABRIR) || "null"); sessionStorage.removeItem(SS_DUP_REABRIR); } catch (e) { _dupReabrir = null; }
if (_dupReabrir && _dupReabrir.chave) {
    abrirDuplicatas(_dupPendentes, _dupReabrir.chave);
    setTimeout(() => { try { toast("Duplicatas", "Escolha aplicada: " + String(_dupReabrir.msg || "") + "."); } catch (e) {} }, 0);
} else
// Abre automaticamente se houver duplicata pendente de decisão nesta geração —
// pedido explícito: "peça uma ação do usuário" (não fica só esperando clique no botão).
// Usa a MESMA referência de array em ambos os pontos de abertura — decisões
// tomadas aqui (ex.: "perguntar depois") ficam refletidas se o usuário
// reabrir pelo botão na mesma sessão, em vez de mostrar itens já tratados.
if (_dupPendentes.length > 0) abrirDuplicatas(_dupPendentes);

const __ncToastMsgs=new Set();
// Inicializa __TOAST_MS com o valor embutido na geração do HTML (config.json → toastDuracao).
// Pode ser sobrescrito pelo modal de configurações sem recarregar a página.
window.__TOAST_MS = (typeof __TOAST_DURACAO__==="number" && __TOAST_DURACAO__>=500) ? __TOAST_DURACAO__ : 5000;
// Teclas de atalho — inicializadas do HTML embutido; atualizadas in-place ao salvar configurações.
window.__teclasPersonalizadas = (typeof __TECLAS_PERSONALIZADAS__!=="undefined" && Array.isArray(__TECLAS_PERSONALIZADAS__)) ? __TECLAS_PERSONALIZADAS__ : [];
