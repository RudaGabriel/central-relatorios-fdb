/* relatorio/script/30-duplicatas.js — Central de Relatórios FDB · script do relatório clássico: duplicatas: análise, escolhas e janela.
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── Painel "Duplicatas" (v2.9.0; escolhas por par em v3.8.3) ─────────────
// Gerenciais que o gerador suprimiu automaticamente nesta geração (já
// convertidas em NFC-e/NF-e — vínculo pela coluna Gerencial ou reconciliação
// por data/valor/vendedor no lado Node.js) e NFC-e reemitidas como NF-e
// (mesma data/valor/itens — v3.8.4; nesse caso "gerencial" abaixo = a NFC-e). Por padrão o documento fiscal
// PREVALECE: a gerencial fica FORA da tabela e da soma. Como fallback de
// dúvida, o painel oferece por par (pedido do usuário):
//   • "Manter as duas"            — exibe e soma a gerencial E o documento.
//   • "Manter apenas NF-e/NFC-e"  — padrão: só o documento fiscal.
//   • "Manter apenas a gerencial" — o documento sai da tabela/soma e a
//      gerencial volta no lugar dele.
//   • "Perguntar depois"          — não decide nada; volta na próxima geração.
// As 3 escolhas ficam salvas em localStorage por par gerencial+documento.
// Ação GLOBAL "Manter todas as duplicatas": exibe e soma a gerencial de toda
// duplicata SEM escolha salva (nesta e nas próximas gerações), até desativar.
// Escolha específica do par vence a global. Um único modal para todas.
// LIMITAÇÃO: a gerencial reconstituída pela coluna Gerencial (confirmada)
// não tem o detalhamento de pagamento/itens — aparece com essa ressalva.
// A da reconciliação final (v3.8.3) traz pagamento e itens reais.
const LS_DUP_MANTER_TODAS = "__dup_manter_todas__";
const LS_DUP_OCULTO_PREFIXO = "__dup_oculto__::";   // legado (v2.9.0) = "fiscal"
const LS_DUP_ESCOLHA_PREFIXO = "__dup_escolha__::";
const SS_DUP_REABRIR = "__dup_reabrir__"; // sessionStorage: reabrir o painel após trocar uma escolha
const DUP_ESCOLHAS = ["todas", "fiscal", "gerencial"];
const _dupChaveItem = d => String(d.gerencial) + "::" + String(d.docNumero);
const _dupRotDoc = d => Number(d.docModelo) === 65 ? "NFC-e" : "NF-e";
// Documento absorvido: gerencial (padrão) ou NFC-e reemitida como NF-e (v3.8.4).
const _dupOrigemNfce = d => Number(d.origemModelo) === 65;
const _dupRotOrigem = d => _dupOrigemNfce(d) ? "NFC-e" : "Gerencial";
const _dupLerManterTodas = () => { try { return localStorage.getItem(LS_DUP_MANTER_TODAS) === "1"; } catch(e) { return false; } };
const _dupSalvarManterTodas = (v) => { try { if (v) localStorage.setItem(LS_DUP_MANTER_TODAS, "1"); else localStorage.removeItem(LS_DUP_MANTER_TODAS); } catch(e) {} };
const _dupLerEscolha = (d) => {
    try {
        const ch = _dupChaveItem(d);
        const v = localStorage.getItem(LS_DUP_ESCOLHA_PREFIXO + ch);
        if (DUP_ESCOLHAS.includes(v)) return v;
        if (localStorage.getItem(LS_DUP_OCULTO_PREFIXO + ch) === "1") return "fiscal";
    } catch(e) {}
    return null;
};
const _dupSalvarEscolha = (d, v) => {
    if (!DUP_ESCOLHAS.includes(v)) return;
    try {
        const ch = _dupChaveItem(d);
        localStorage.setItem(LS_DUP_ESCOLHA_PREFIXO + ch, v);
        localStorage.removeItem(LS_DUP_OCULTO_PREFIXO + ch);
    } catch(e) {}
};

let _dupConf = [], _dupProv = [], _dupTodas = [];
const _dupLerListas = () => {
    _dupConf = ((DADOS.duplicatas && Array.isArray(DADOS.duplicatas.confirmadas)) ? DADOS.duplicatas.confirmadas : []).map(d => ({...d, _tipo: "confirmado"}));
    _dupProv = ((DADOS.duplicatas && Array.isArray(DADOS.duplicatas.provaveis))   ? DADOS.duplicatas.provaveis   : []).map(d => ({...d, _tipo: "provavel"}));
    _dupTodas = [..._dupConf, ..._dupProv];
};
_dupLerListas();

// Reconstitui a linha da gerencial no formato de DADOS.vendas, para poder
// exibi-la e somá-la quando o usuário escolhe mantê-la.
const _dupSintetizarLinha = d => {
    const _temPag = d.formasValores && typeof d.formasValores === "object" && Object.keys(d.formasValores).length > 0;
    return {
        _dtKey: d.dt || DADOS.data,
        vendedor: d.vendedor || "",
        modelo: _dupOrigemNfce(d) ? 65 : 99,
        tipo: _dupOrigemNfce(d) ? "nfc-e" : "gerencial",
        numero: d.gerencial,
        caixa: d.caixa || "",
        hora: d.hora || "",
        cliente: d.cliente || "",
        natureza: d.natureza || "",
        total: Number(d.total || 0),
        pagamentos: _temPag && d.pagamentos ? String(d.pagamentos) : "Duplicata mantida manualmente — pagamento indisponível",
        itens: d.itens || "",
        itensDetalhe: Array.isArray(d.itensDetalhe) ? d.itensDetalhe : [],
        formasValores: _temPag ? {...d.formasValores} : {},
        is_recebimento: false,
        _duplicataMantida: true
    };
};

const _dupPrepararLinha = (linha, idx) => {
    linha._idx = idx;
    linha._busca = textoBusca(linha);
};

// Soma (sinal +1) ou subtrai (sinal -1) uma linha dos totais fixos
// (DADOS.totais/DADOS.totaisDia/DADOS.vendTotaisDia — não são recalculados a
// partir de DADOS.vendas; os badges de QUANTIDADE (#tQtdGer etc.) SÃO, então
// já ficam corretos sem ajuste extra).
const _dupCent = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const _dupAjustarTotais = (x, sinal) => {
    const v = Number(x && x.total || 0) * sinal;
    const m = Number(x && x.modelo || 0);
    const campo = m === 99 ? "gerencial" : m === 65 ? "nfce" : m === 55 ? "nfe" : null;
    if (DADOS.totais) {
        DADOS.totais.total = _dupCent(Number(DADOS.totais.total || 0) + v);
        DADOS.totais.qtd = Math.max(0, Number(DADOS.totais.qtd || 0) + sinal);
    }
    if (DADOS.totaisDia && DADOS.totaisDia.ok) {
        const td = DADOS.totaisDia;
        td.selecionado = _dupCent(Number(td.selecionado || 0) + v);
        td.geral       = _dupCent(Number(td.geral       || 0) + v);
        if (campo) {
            td[campo] = _dupCent(Number(td[campo] || 0) + v);
            td["qtd_" + campo] = Math.max(0, Number(td["qtd_" + campo] || 0) + sinal);
        }
    }
    // vendTotaisDia é a fonte real do painel "Vendedores"; DADOS.vendedores é só
    // um resumo derivado dela, então é resincronizado inteiro logo abaixo.
    if (Array.isArray(DADOS.vendTotaisDia)) {
        const nomeVend = (x && x.vendedor) || "";
        let vt = DADOS.vendTotaisDia.find(y => y.vendedor === nomeVend);
        if (!vt && sinal > 0) { vt = { vendedor: nomeVend, gerencial: 0, nfce: 0, nfe: 0, geral: 0, qtd: 0 }; DADOS.vendTotaisDia.push(vt); }
        if (vt) {
            if (campo) vt[campo] = _dupCent(Number(vt[campo] || 0) + v);
            vt.geral = _dupCent(Number(vt.geral || 0) + v);
            vt.qtd   = Math.max(0, Number(vt.qtd || 0) + sinal);
            if (vt.qtd === 0) DADOS.vendTotaisDia.splice(DADOS.vendTotaisDia.indexOf(vt), 1);
        }
        DADOS.vendTotaisDia.sort((a, b) => String(a.vendedor).localeCompare(String(b.vendedor), "pt-BR", { sensitivity: "base" }));
        if (Array.isArray(DADOS.vendedores)) {
            DADOS.vendedores = DADOS.vendTotaisDia.map(y => ({ vendedor: y.vendedor, qtd: y.qtd, total: y.geral }));
        }
    }
};

// Limpa o HTML em cache de uma linha (as caches são declaradas mais abaixo;
// na carga ainda estão em zona morta — e vazias —, por isso o try/catch).
const _dupLimparCacheLinha = (idx) => {
    try { _tdHtmlCache.delete(idx); } catch(e) {}
    try { _miniHtmlCache.delete(idx); } catch(e) {}
};

// "Manter as duas": a gerencial entra na tabela e na soma.
const _dupInjetarNaTabela = (d) => {
    const _linha = _dupSintetizarLinha(d);
    _dupPrepararLinha(_linha, DADOS.vendas.length);
    DADOS.vendas.push(_linha);
    _dupAjustarTotais(_linha, +1);
};

// Acha a linha do documento fiscal do par em DADOS.vendas (número sem zeros à
// esquerda, mesma data quando informada; modelo igual tem preferência porque a
// NFC-e pode ter sido reclassificada como NF-e no gerador).
const _dupAcharDoc = (d) => {
    const alvo = String(d.docNumero == null ? "" : d.docNumero).trim().replace(/^0+/, "");
    if (!alvo) return -1;
    let idxQualquer = -1;
    for (let i = 0; i < DADOS.vendas.length; i++) {
        const x = DADOS.vendas[i];
        if (!x || x.is_recebimento || x._duplicataMantida) continue;
        const m = Number(x.modelo || 0);
        if (m !== 65 && m !== 55) continue;
        if (d.dt && x._dtKey && x._dtKey !== d.dt) continue;
        if (String(x.numero == null ? "" : x.numero).trim().replace(/^0+/, "") !== alvo) continue;
        if (Number(d.docModelo) === m) return i;
        if (idxQualquer < 0) idxQualquer = i;
    }
    return idxQualquer;
};

// "Manter apenas a gerencial": a gerencial ocupa o lugar do documento (mesmo
// _idx — nenhuma outra linha muda de índice) e os totais trocam um pelo outro.
// Documento não encontrado (ex.: filtrado nesta geração): só entra a gerencial.
const _dupTrocarDocPelaGerencial = (d) => {
    const i = _dupAcharDoc(d);
    if (i < 0) { _dupInjetarNaTabela(d); return; }
    _dupAjustarTotais(DADOS.vendas[i], -1);
    const _linha = _dupSintetizarLinha(d);
    _dupPrepararLinha(_linha, i);
    DADOS.vendas[i] = _linha;
    _dupLimparCacheLinha(i);
    _dupAjustarTotais(_linha, +1);
};

// Aplica a escolha UMA vez por par nesta página (nunca soma/troca em dobro).
const _dupAplicar = (d, escolha) => {
    if (d._aplicada) return false;
    if (escolha === "todas") _dupInjetarNaTabela(d);
    else if (escolha === "gerencial") _dupTrocarDocPelaGerencial(d);
    d._aplicada = escolha;
    return escolha !== "fiscal";
};

// ── Aplica decisões já salvas (localStorage) ANTES de qualquer render ──
let _dupManterTodasAtivo = _dupLerManterTodas();
const _dupPendentes = [];
// Precedência: a escolha ESPECÍFICA do par vence a GERAL ("manter todas"). É a
// mesma regra do clique ao vivo em "Manter todas", que só atua sobre as
// pendentes — assim carga e clique nunca divergem.
const _dupAplicarSalvas = () => {
    _dupManterTodasAtivo = _dupLerManterTodas();
    _dupPendentes.length = 0;
    for (const d of _dupTodas) {
        const escSalva = _dupLerEscolha(d);
        if (escSalva) { _dupAplicar(d, escSalva); continue; }
        if (_dupManterTodasAtivo) { _dupAplicar(d, "todas"); continue; }
        _dupPendentes.push(d); // sem decisão — vai pro modal
    }
};
_dupAplicarSalvas();

// ── Rastro na tabela (v3.8.7) ──────────────────────────────────────────────
// A linha que ficou na tabela ganha um chip "Duplicata" dizendo qual documento
// do par foi ocultado (ou que os dois estão aparecendo) e por qual escolha —
// salva pelo usuário ou o padrão (documento final prevalece). Clicar no chip
// abre o painel Duplicatas já com o par destacado.
const _dupNum = v => String(v == null ? "" : v).trim().replace(/^0+/, "");
const _dupAcharOrigemMantida = (d) => {
    const alvo = _dupNum(d.gerencial);
    for (let i = 0; i < DADOS.vendas.length; i++) {
        const x = DADOS.vendas[i];
        if (x && x._duplicataMantida && _dupNum(x.numero) === alvo && (!d.dt || !x._dtKey || x._dtKey === d.dt)) return i;
    }
    return -1;
};
const _dupMarcarLinhas = () => {
    for (const x of DADOS.vendas) if (x && x._dupNota) { delete x._dupNota; }
    for (const d of _dupTodas) {
        const salva = _dupLerEscolha(d);
        const escolha = d._aplicada || salva || "fiscal";
        const porque = salva ? "escolha salva: " + (_DUP_ROTULO_ESCOLHA_CURTO[salva] ? _DUP_ROTULO_ESCOLHA_CURTO[salva](d) : salva)
            : (d._aplicada === "todas" ? "modo \"manter todas\"" : (_dupPendentes.includes(d) ? "padrão — aguardando sua escolha" : "padrão: o documento final prevalece"));
        const nota = (i, rotulo, texto) => {
            if (i < 0 || !DADOS.vendas[i]) return;
            DADOS.vendas[i]._dupNota = { rotulo, tip: texto + "\n(" + porque + ")\n\nClique para abrir o painel Duplicatas", chave: _dupChaveItem(d) };
        };
        const origem = _dupRotOrigem(d) + " " + d.gerencial, doc = _dupRotDoc(d) + " " + d.docNumero;
        if (escolha === "gerencial") {
            nota(_dupAcharOrigemMantida(d), "Duplicata: " + doc + " oculta", "Esta venda também foi emitida como " + doc + ", que está oculta.");
        } else if (escolha === "todas") {
            nota(_dupAcharDoc(d), "Duplicata: " + origem + " também aparece", "Mesma venda que " + origem + " — as duas estão na lista e na soma.");
            nota(_dupAcharOrigemMantida(d), "Duplicata: " + doc + " também aparece", "Mesma venda que " + doc + " — as duas estão na lista e na soma.");
        } else {
            nota(_dupAcharDoc(d), "Duplicata: " + origem + " oculta", "Esta venda também foi lançada como " + origem + ", que está oculta.");
        }
    }
    try { _tdHtmlCache.clear(); } catch (e) {}
    try { _miniHtmlCache.clear(); } catch (e) {}
    try { _dgAtualizarBotao(); } catch (e) {}   // a lista mudou: o botão Descontos acompanha
};
const _DUP_ROTULO_ESCOLHA_CURTO = {
    fiscal: d => "manter apenas " + _dupRotDoc(d),
    todas: () => "manter as duas",
    gerencial: d => "manter apenas a " + _dupRotOrigem(d)
};
_dupMarcarLinhas();

const _dupAtualizarBotao = () => {
    const btn = document.getElementById("btnDuplicatas");
    if (!btn) return;
    if (_dupTodas.length > 0) {
        btn.style.display = "";
        const badge = document.getElementById("badgeDuplicatas");
        if (badge) badge.textContent = "(" + _dupTodas.length + ")";
    } else {
        btn.style.display = "none";
    }
};
_dupAtualizarBotao();
/* ==/BUSCA-COMUM== */

const _DUP_ROTULO_ESCOLHA = { todas: "manter as duas", fiscal: "manter apenas o documento final", gerencial: "manter apenas o documento de origem" };

const abrirDuplicatas=(itens, destaque)=>{
    if (document.getElementById("ovDup")) return; // guarda contra abertura dupla
    const bg=document.createElement("div"); bg.className="ov"; bg.id="ovDup"; bg.setAttribute("aria-hidden","false");

    // Ordem importa: fechar/escKey são definidos ANTES de qualquer render(), porque o
    // render() liga handlers que leem "fechar" na hora (const em zona morta lançaria
    // ReferenceError). Todas as consultas são ESCOPADAS em bg (bg.querySelector) — o
    // qs() global ignora o 2º argumento e o bg só entra no documento depois do render.
    const escKey=(e)=>{ if(e.key==="Escape") fechar(); };
    const fechar=()=>{ document.removeEventListener("keydown",escKey); _fecharOverlayAnimado(bg); };

    // Pares que já têm escolha salva — listados à parte para poder REVER a escolha.
    const decididas = () => _dupTodas.filter(d => !itens.includes(d) && _dupLerEscolha(d));

    const linhaItem = (d, decidida) => {
        const doc = _dupRotDoc(d);
        const origem = _dupRotOrigem(d);
        const _motivo = d.criterio === "itens"
            ? 'mesmo valor/data e mesmos itens'+(d.diffMin != null ? ', +'+esc(d.diffMin)+'min' : '')
            : 'mesmo valor/data/vendedor, +'+esc(d.diffMin)+'min';
        const rotulo = d._tipo === "confirmado"
            ? '<span style="color:var(--st-ok)"><svg width="8" height="8" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:0;margin-right:5px"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>confirmado</span> — '+origem+' <b>'+esc(d.gerencial)+'</b> → '+doc+' <b>'+esc(d.docNumero)+'</b> <span style="opacity:.6">(vínculo direto pela coluna Gerencial)</span>'
            : '<span style="color:var(--st-warn)"><svg width="8" height="8" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:0;margin-right:5px"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>provável</span> — '+origem+' <b>'+esc(d.gerencial)+'</b> → '+doc+' <b>'+esc(d.docNumero)+'</b> <span style="opacity:.6">('+_motivo+(d.ambiguo?', havia mais de uma candidata':'')+')</span>';
        const valor = Number(d.total || 0) > 0 ? ' <span style="opacity:.75">'+esc(Number(d.total).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}))+(d.vendedor?' · '+esc(d.vendedor):'')+'</span>' : '';
        const atual = decidida ? _dupLerEscolha(d) : null;
        const botao = (cls, txt, escolha) => atual===escolha
            ? '<div class="btn '+cls+' dupEscolhido" aria-pressed="true" style="font-size:12px;padding:4px 10px"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-1px;margin-right:4px"><path d="M20 6 9 17l-5-5"/></svg>'+txt+'</div>'
            : '<div class="btn '+cls+'" style="font-size:12px;padding:4px 10px">'+txt+'</div>';
        return '<div class="dupItem" data-chave="'+esc(_dupChaveItem(d))+'" style="padding:10px;border-bottom:1px solid var(--line-soft);font-size:13px">'
            + '<div style="margin-bottom:6px">'+rotulo+valor+'</div>'
            + (atual ? '<div class="dupEscolhaTxt"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-1px;margin-right:4px"><path d="M20 6 9 17l-5-5"/></svg>Escolha aplicada: <b>'+esc(_DUP_ROTULO_ESCOLHA_CURTO[atual] ? _DUP_ROTULO_ESCOLHA_CURTO[atual](d) : atual)+'</b></div>' : '')
            + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
            + botao("dupBtnFiscal", "Manter apenas "+doc, "fiscal")
            + botao("dupBtnTodas1", "Manter as duas", "todas")
            + botao("dupBtnGer", "Manter apenas a "+origem, "gerencial")
            + (decidida ? '' : '<div class="btn dupBtnDepois" style="font-size:12px;padding:4px 10px">Perguntar depois</div>')
            + '</div></div>';
    };

    const render=()=>{
        const listaDec = decididas();
        const corpoPend = itens.length === 0
            ? '<div style="padding:16px;opacity:.7;font-size:13px">Nenhuma duplicata pendente de decisão.'
              + (_dupManterTodasAtivo ? '<br><br>Modo <b>"manter todas"</b> está ativo — toda duplicata sem escolha salva é exibida e somada automaticamente.' : '')
              + '</div>'
            : itens.map(d => linhaItem(d, false)).join("");
        const corpoDec = listaDec.length === 0 ? '' :
            '<div style="padding:10px 10px 4px;font-size:12px;font-weight:700;opacity:.7">Já decididas — clique em outra opção para trocar (a página recarrega já com a nova escolha)</div>'
            + listaDec.map(d => linhaItem(d, true)).join("");
        const txtManterTodas = _dupManterTodasAtivo ? 'Desativar "manter todas"' : "Manter todas as duplicatas";
        bg.innerHTML='<div class="modal" role="dialog" aria-modal="true"><div class="mhead"><div><div class="mtitle">Duplicatas</div><div class="msub">Gerenciais convertidas em NFC-e/NF-e e NFC-e reemitidas como NF-e — por padrão só o documento final fica. Escolha o que fazer com cada par.</div></div><div class="btn" id="dupFechar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</div></div>'
            + '<div class="mbody" style="padding-bottom:0">'
            + '<div class="btn" id="dupBtnTodas" style="margin-bottom:10px;width:100%;justify-content:center">'+txtManterTodas+'</div>'
            + '</div>'
            + '<div class="mbody" id="dupLista" style="max-height:50vh;overflow:auto;padding-top:0">'+corpoPend+corpoDec+'</div></div>';

        bg.querySelector("#dupFechar").addEventListener("click",fechar);

        bg.querySelector("#dupBtnTodas").addEventListener("click", () => {
            const ligar = !_dupManterTodasAtivo;
            _dupSalvarManterTodas(ligar);
            _dupManterTodasAtivo = ligar;
            if (ligar) {
                // Só as pendentes entram: as que têm escolha salva seguem a escolha
                // (decisão específica vence a geral — ver laço de carga).
                for (const d of itens) _dupAplicar(d, "todas");
                itens.length = 0;
                renderTabela();
            }
            render();
            toast("Duplicatas", ligar ? "Todas as duplicatas sem escolha salva passam a ser exibidas." : "Modo \"manter todas\" desativado — válido a partir da próxima atualização do relatório.");
        });

        // Liga os botões de escolha de cada item (pendente: aplica já; decidida:
        // salva e vale na próxima atualização — desfazer a troca ao vivo exigiria
        // reconstituir linhas que a página não tem).
        const ligarEscolhas = (lista, decidida) => {
            const els = [...bg.querySelectorAll("#dupLista .dupItem")].filter(el => (el.dataset.dec === "1") === decidida);
            els.forEach((el, i) => {
                const d = lista[i];
                if (!d) return;
                const escolher = (escolha) => {
                    const rot = _DUP_ROTULO_ESCOLHA_CURTO[escolha] ? _DUP_ROTULO_ESCOLHA_CURTO[escolha](d) : escolha;
                    if (decidida) {
                        const antes = _dupLerEscolha(d);
                        if (antes === escolha) return; // já é a escolha atual
                        _dupSalvarEscolha(d, escolha);
                        // Desfazer a troca anterior ao vivo exigiria reconstituir linhas que a
                        // página não tem: recarrega e reabre o painel com o par destacado — as
                        // escolhas salvas são aplicadas na carga, do mesmo jeito de sempre.
                        try { sessionStorage.setItem(SS_DUP_REABRIR, JSON.stringify({ chave: _dupChaveItem(d), msg: rot })); } catch (e) {}
                        location.reload();
                        return;
                    }
                    _dupSalvarEscolha(d, escolha);
                    _dupAplicar(d, escolha);
                    const pos = itens.indexOf(d);
                    if (pos >= 0) itens.splice(pos, 1);
                    _dupMarcarLinhas();
                    renderTabela();
                    render();
                    _dupDestacar(_dupChaveItem(d));
                    toast("Duplicatas", "Escolha aplicada: " + rot + ".");
                };
                const b1 = el.querySelector(".dupBtnFiscal"); if (b1) b1.addEventListener("click", () => escolher("fiscal"));
                const b2 = el.querySelector(".dupBtnTodas1"); if (b2) b2.addEventListener("click", () => escolher("todas"));
                const b3 = el.querySelector(".dupBtnGer");    if (b3) b3.addEventListener("click", () => escolher("gerencial"));
                const b4 = el.querySelector(".dupBtnDepois");
                if (b4) b4.addEventListener("click", () => {
                    const pos = itens.indexOf(d);
                    if (pos >= 0) itens.splice(pos, 1); // some do modal SEM salvar decisão — volta a perguntar na próxima geração
                    if (itens.length === 0 && decididas().length === 0) { fechar(); return; }
                    render();
                });
            });
        };
        // Marca cada item com o grupo (pendente/decidida) na mesma ordem do HTML.
        const _todosEls = [...bg.querySelectorAll("#dupLista .dupItem")];
        _todosEls.forEach((el, i) => { el.dataset.dec = i < itens.length ? "0" : "1"; });
        ligarEscolhas(itens.slice(), false);
        ligarEscolhas(listaDec, true);
    };

    // Clique FORA do conteúdo fecha. Ligado uma única vez: o render() só troca o
    // innerHTML interno e não recria o próprio bg, então o listener sobrevive.
    bg.addEventListener("click",e=>{ if(e.target===bg) fechar(); });

    // Destaca (rola até e pisca) o par recém-decidido — rastro visual da escolha.
    const _dupDestacar = (chave) => {
        if (!chave) return;
        const el = [...bg.querySelectorAll("#dupLista .dupItem")].find(x => x.dataset.chave === chave);
        if (!el) return;
        try { el.scrollIntoView({ block: "nearest" }); } catch (e) {}
        el.classList.remove("dupDestaque"); void el.offsetWidth; el.classList.add("dupDestaque");
    };

    render();
    document.body.appendChild(bg);
    void bg.offsetWidth;          // força reflow p/ a transição de opacidade rodar
    bg.classList.add("on");
    document.addEventListener("keydown",escKey);
    if (destaque) _dupDestacar(destaque);
};
