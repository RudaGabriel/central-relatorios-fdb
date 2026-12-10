/* relatorio/script/15-busca-texto.js — Central de Relatórios FDB · script do relatório clássico: texto de busca de cada venda (trecho comum com os painéis).
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const rmAcento=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const normP=v=>rmAcento(v).trim().toUpperCase().replace(/\s+/g," ");
// Texto de busca de uma venda: vendedor, tipo, pagamentos, itens, caixa, número, cliente e natureza
// (nesta ordem), sem acento e em minúsculas. Cliente e natureza entram para a pesquisa full-text.
// Fonte única, usada em _indexarVendas e em _dupPrepararLinha, para que as duas nunca divirjam.
// Deve ser declarada antes da primeira chamada de _indexarVendas(): uma constante não pode ser usada antes da declaração.
const textoBusca=x=>rmAcento((x.vendedor||"")+" "+(x.tipo||"")+" "+(x.pagamentos||"")+" "+(x.itens||"")+" "+(x.caixa||"")+" "+(x.numero||"")+" "+(x.cliente||"")+" "+(x.natureza||"")).toLowerCase();

// Chave estável de uma venda (v3.43.5): não muda quando a lista é atualizada no lugar, ao contrário do
// _idx (posição na lista). A janela Descontos a usa para abrir sempre a venda que o cartão mostra.
const _chaveVenda = x => [Number(x.modelo || 0) + (x.is_recebimento ? "r" : ""), String(x.numero == null ? "" : x.numero).replace(/^0+(?=\d)/, ""), x.caixa || "", x._dtKey || "", String(x.hora || "").substring(0, 8)].join("|");
const _indexarVendas = () => { for(let i=0; i<DADOS.vendas.length; i++){
    const x = DADOS.vendas[i];
    x._idx = i;
    x._busca = textoBusca(x);
} };
_indexarVendas();
/* ==/BUSCA-COMUM== */

