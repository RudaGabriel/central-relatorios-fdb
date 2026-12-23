"use strict";
// Testes da busca da tela: os trechos ==BUSCA-COMUM== do script do relatório são executados no módulo
// vm do Node, sem navegador e sem banco (auxiliares em test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/busca.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { scriptDoRelatorio } = require("./apoio");

test("busca: horário (08:26, 9:35, 0*:4*, 1?:00, faixas, >14:00, exclusões e hora:) sem mudar comparações de valor", () => {
    // Mesmo método do servidor: carrega os trechos ==BUSCA-COMUM== do script do relatório e roda a busca real.
    const fonte = scriptDoRelatorio();
    const blocos = [...fonte.matchAll(/\/\* ==BUSCA-COMUM==[^\n]*\n([\s\S]*?)\/\* ==\/BUSCA-COMUM== \*\//g)].map(m => m[1]);
    assert.ok(blocos.length >= 4, "trechos compartilhados da busca encontrados");
    const vm = require("node:vm"), mem = {};
    const ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
    const js = "(function(){\nvar DADOS = { vendas: [] };\n" + blocos.join("\n") +
        "\nwindow.__T = { ajuda: AJUDA_CORINGAS, indexar: function(d){ DADOS = d; _indexarVendas(); },\n" +
        " ctx: function(q){ tipoBusca = 'todos'; vendAtual = ''; qAtual = String(q || ''); qInc = parseBusca(qAtual).inc;\n" +
        "   var c = _construirCtxFiltro(qAtual, ''); if (c.ehSoma) { somaKey = ''; calcSomaSel(); } return c; },\n" +
        " passa: function(x, i, c){ return passaFiltroFast(x, i, c); } };\n})();";
    vm.createContext(ctx); vm.runInContext(js, ctx);
    const T = ctx.window.__T;
    // [numero, hora, total, pagamento] — inclui uma venda sem horário e uma com minuto 08 (09:08) para o hora:08
    const linhas = [
        ["1", "08:26:10", 50, "DINHEIRO"], ["2", "08:27:00", 120, "DINHEIRO"], ["3", "09:35:00", 300, "DINHEIRO"],
        ["4", "00:40:00", 15, "DINHEIRO"], ["5", "09:49:00", 1450, "DINHEIRO"], ["6", "10:00:00", 200, "DINHEIRO"],
        ["7", "14:05:00", 500, "DINHEIRO"], ["8", "23:10:00", 60, "DINHEIRO"], ["9", "01:30:00", 70, "DINHEIRO"],
        ["10", "", 80, "DINHEIRO"], ["11", "12:00:00", 90, "DINHEIRO"], ["12", "14:00:00", 1500, "DINHEIRO"],
        ["13", "13:59:00", 1600, "DINHEIRO"], ["14", "08:20:00", 40, "PIX"], ["15", "09:08:00", 33, "DINHEIRO"]
    ];
    const dados = linhas.map(([numero, hora, total, pag]) => ({
        numero, hora, total, vendedor: "A", tipo: "", pagamentos: pag, itens: "", caixa: "001",
        cliente: "", natureza: "", modelo: 99, is_recebimento: false, dt: "2026-11-30", _dtKey: "2026-11-30"
    }));
    T.indexar({ vendas: dados });
    const ids = q => { const c = T.ctx(q); return dados.filter((x, i) => T.passa(x, i, c)).map(x => x.numero); };
    const exp = (q, esperado) => assert.deepStrictEqual(ids(q), esperado, "busca: " + q);

    // Horário exato e com um dígito (9:35 = 09:35)
    exp("08:26", ["1"]);
    exp("9:35", ["3"]);
    // Coringas no horário: hora que começa com 0 e minuto que começa com 4 (inclui 09:49)
    exp("0*:4*", ["4", "5"]);
    exp("1?:00", ["6", "11", "12"]);
    // Faixas, inclusive; faixa que passa da meia-noite
    exp("08:00-12:00", ["1", "2", "3", "5", "6", "11", "14", "15"]);
    exp("22:00-02:00", ["4", "8", "9"]);
    // Hora digitada sem o minuto ainda
    exp("08:", ["1", "2", "14"]);
    // Comparações de horário (estritas, e com = quando há =)
    exp(">14:00", ["7", "8"]);
    exp(">=14:00", ["7", "8", "12"]);
    exp(">14:0", ["7", "8"]);
    exp("<=08:26", ["1", "4", "9", "14"]);
    // Minutos com um dígito e horário impossível (14:75 nunca casa)
    exp("08:0-12:0", ["1", "2", "3", "5", "6", "11", "14", "15"]);
    exp(">14:75", []);
    exp("14:75", []);
    // Modo "~" antes do horário não vira valor numérico
    exp("~08:26", ["1"]);
    // OU entre horários
    exp("08:26|09:35", ["1", "3"]);
    // Faixa com exclusão de termo
    exp("08:00-12:00-pix", ["1", "2", "3", "5", "6", "11", "15"]);
    // Exclusões de horário: colchetes e hífen
    exp("[08:26]", ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"]);
    exp("-08:26", ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"]);
    exp("[0*:4*]", ["1", "2", "3", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"]);
    // Campo hora: — só a hora (sem casar com o minuto), com horário completo e com coringa
    exp("hora:14", ["7", "12"]);
    exp("hora:08", ["1", "2", "14"]);
    exp("hora:14*", ["7", "12"]);
    exp("hora:08:26", ["1"]);
    exp("hora:>14:00", ["7", "8"]);
    // Venda sem horário nunca casa com horário, mas continua na lista quando só há exclusão de horário
    assert.ok(!ids("08:00-12:00").includes("10"), "venda sem horário fora da faixa");
    assert.ok(ids("[0*:4*]").includes("10"), "venda sem horário continua com a exclusão de horário");
    // Comparações de valor (sem ":") continuam iguais; >=100 voltou a trazer vendas
    exp(">=100", ["2", "3", "5", "6", "7", "12", "13"]);
    exp(">100", ["2", "3", "5", "6", "7", "12", "13"]);
    exp("100-200", ["2", "6"]);
    exp("1?0", ["2", "12", "13"]);
    // Coringas de horário na ajuda (Ajuda e Coringas dos painéis usam esta lista)
    const termosAjuda = T.ajuda.map(([t]) => t);
    for (const t of ["08:26", "9:35", "0*:4*", "1?:00", "08:00-12:00", ">14:00 ou >=14:00", "-08:26 ou [08:26]"]) {
        assert.ok(termosAjuda.includes(t), "coringa de horário na ajuda: " + t);
    }
    assert.ok(T.ajuda.some(([t, d]) => t === "" && d === "Horário (HH:MM)"), "seção Horário na ajuda");
});

test("busca: \"cartao\" (cartão, cartoes, cartões...) vale para Crédito e Débito — inclui, ou exclui com \"-\" e colchetes", () => {
    const fonte = scriptDoRelatorio();
    const blocos = [...fonte.matchAll(/\/\* ==BUSCA-COMUM==[^\n]*\n([\s\S]*?)\/\* ==\/BUSCA-COMUM== \*\//g)].map(m => m[1]);
    const vm = require("node:vm"), mem = {};
    const ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
    const js = "(function(){\nvar DADOS = { vendas: [] };\n" + blocos.join("\n") +
        "\nwindow.__T = { ajuda: AJUDA_CORINGAS, indexar: function(d){ DADOS = d; _indexarVendas(); },\n" +
        " ctx: function(q){ tipoBusca = 'todos'; vendAtual = ''; qAtual = String(q || ''); qInc = parseBusca(qAtual).inc;\n" +
        "   var c = _construirCtxFiltro(qAtual, ''); if (c.ehSoma) { somaKey = ''; calcSomaSel(); } return c; },\n" +
        " passa: function(x, i, c){ return passaFiltroFast(x, i, c); } };\n})();";
    vm.createContext(ctx); vm.runInContext(js, ctx);
    const T = ctx.window.__T;
    // [numero, total, pagamentos, itens]: "r" = item cujo nome tem a palavra "cartão" (sentido antigo da busca).
    const linhas = [
        ["cre", 150, "CREDITO", "PRODUTO A"], ["deb", 90, "DEBITO", "PRODUTO A"], ["pix", 200, "PIX", "PRODUTO A"],
        ["din", 120, "DINHEIRO", "PRODUTO A"], ["mix", 300, "CREDITO | PIX", "PRODUTO A"], ["crd", 80, "CREDIARIO", "PRODUTO A"],
        ["r", 60, "DINHEIRO", "CARTAO DE VISITA"], ["ag", 70, "aguardando autorização", "PRODUTO A"], ["dbm", 130, "DEBITO | DINHEIRO", "PRODUTO A"]
    ];
    const dados = linhas.map(([numero, total, pag, itens]) => ({
        numero, hora: "10:00:00", total, vendedor: "A", tipo: "", pagamentos: pag, itens, caixa: "001",
        cliente: "", natureza: "", modelo: 99, is_recebimento: false, dt: "2026-12-18", _dtKey: "2026-12-18"
    }));
    T.indexar({ vendas: dados });
    const ids = q => { const c = T.ctx(q); return dados.filter((x, i) => T.passa(x, i, c)).map(x => x.numero); };
    const exp = (q, esperado) => assert.deepStrictEqual(ids(q), esperado, "busca: " + q);
    const cartao = ["cre", "deb", "mix", "r", "dbm"];                 // Crédito, Débito e o item que cita "cartão" (sentido antigo)
    // Inclusão: todas as grafias valem o mesmo; CREDIARIO e o aguardando autorização não entram.
    for (const q of ["cartao", "cartão", "CARTAO", "Cartão", "\"cartao\""]) exp(q, cartao);
    exp("~cartao", ["cre", "deb", "mix", "dbm"]); exp(">0+=cartao", ["cre", "deb", "mix", "r", "dbm"]); exp(">0+~cartao", ["cre", "deb", "mix", "r", "dbm"]);
    // No plural não há sentido antigo (nenhum item se chama "cartões"): só as formas de pagamento.
    for (const q of ["cartoes", "cartões", "CARTÕES"]) exp(q, ["cre", "deb", "mix", "dbm"]);
    // No campo de pagamento, só as formas (o item que cita "cartão" não entra).
    for (const q of ["pag:cartao", "forma:cartão", "pagamento:CARTAO"]) exp(q, ["cre", "deb", "mix", "dbm"]);
    // Só crédito ou só débito.
    exp("cartao credito", ["cre", "mix"]); exp("cartão de crédito", ["cre", "mix"]); exp("\"cartao de debito\"", ["deb", "dbm"]); exp("cartao debito", ["deb", "dbm"]);
    // Exclusão: "-cartao", "[cartao]" e "A-cartao" escondem as vendas pagas em Crédito ou Débito (e o item que cita "cartão", como antes).
    const semCartao = ["pix", "din", "crd", "ag"];
    exp("-cartao", semCartao); exp("-cartão", semCartao); exp("[cartao]", semCartao);
    exp("-cartoes", ["pix", "din", "crd", "r", "ag"]);
    exp("-cartao credito", ["deb", "pix", "din", "crd", "r", "ag", "dbm"]);
    // Combinações: valor, OR, exclusão embutida, outro termo e frase.
    exp(">100+cartao", ["cre", "mix", "dbm"]);
    exp("cartao|pix", ["cre", "deb", "pix", "mix", "r", "dbm"]);
    exp("pix|cartao", ["cre", "deb", "pix", "mix", "r", "dbm"]);
    exp("cartao-pix", ["cre", "deb", "r", "dbm"]);                  // inclui cartão, exclui Pix (o "mix" tem Pix)
    exp("-cartao+-pix", ["din", "crd", "ag"]);
    exp("dinheiro-cartao", ["din"]);
    exp("cartao+dinheiro", ["r", "dbm"]);
    // Termos parecidos que NÃO são o apelido seguem como antes.
    exp("cart", ["r"]);   // pedaço de palavra: só o texto, como sempre
     exp("credito", ["cre", "mix"]); exp("debito", ["deb", "dbm"]); exp("crediario", ["crd"]);
    // A ajuda explica o apelido.
    assert.ok(T.ajuda.some(([t, d]) => t === "cartao" && /Cr[ée]dito/.test(d) && /D[ée]bito/.test(d)), "ajuda do apelido cartao");
});

test("busca: teto da soma (@5000) — as maiores vendas filtradas que cabem no limite, depois dos filtros comuns", () => {
    // Mesmo método do servidor: carrega os trechos ==BUSCA-COMUM== do script do relatório e roda a busca real.
    const fonte = scriptDoRelatorio();
    const blocos = [...fonte.matchAll(/\/\* ==BUSCA-COMUM==[^\n]*\n([\s\S]*?)\/\* ==\/BUSCA-COMUM== \*\//g)].map(m => m[1]);
    const vm = require("node:vm"), mem = {};
    const ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
    const js = "(function(){\nvar DADOS = { vendas: [] };\n" + blocos.join("\n") +
        "\nwindow.__T = { indexar: function(d){ DADOS = d; _indexarVendas(); },\n" +
        " ctx: function(q){ tipoBusca = 'todos'; vendAtual = ''; qAtual = String(q || ''); qInc = parseBusca(qAtual).inc;\n" +
        "   var c = _construirCtxFiltro(qAtual, ''); if (c.ehSoma) { somaKey = ''; calcSomaSel(); } return c; },\n" +
        " passa: function(x, i, c){ return passaFiltroFast(x, i, c); } };\n})();";
    vm.createContext(ctx); vm.runInContext(js, ctx);
    const T = ctx.window.__T;
    // [numero, total, tipo, pagamento] na ordem de DADOS: a, b, c, d, e, f, g
    const linhas = [
        ["a", 400, "gerencial", "DINHEIRO"], ["b", 250, "gerencial", "PIX"], ["c", 180, "gerencial", "DINHEIRO"],
        ["d", 120, "gerencial", "PIX"], ["e", 90, "gerencial", "DINHEIRO"], ["f", 600, "nfce", "PIX"], ["g", 160, "gerencial", "PIX"]
    ];
    const dados = linhas.map(([numero, total, tipo, pag]) => ({
        numero, hora: "10:00:00", total, vendedor: "A", tipo, pagamentos: pag, itens: "", caixa: "001",
        cliente: "", natureza: "", modelo: tipo === "nfce" ? 65 : 99, is_recebimento: false, dt: "2026-11-30", _dtKey: "2026-11-30"
    }));
    T.indexar({ vendas: dados });
    const ids = q => { const c = T.ctx(q); return dados.filter((x, i) => T.passa(x, i, c)).map(x => x.numero); };
    const exp = (q, esperado) => assert.deepStrictEqual(ids(q), esperado, "busca: " + q);

    // Regressões: comparação por venda, soma exata e soma até o alvo seguem iguais
    exp(">150", ["a", "b", "c", "f", "g"]);
    exp("<150", ["d", "e"]);
    exp("100-200", ["c", "d", "g"]);
    exp("=400", ["a"]);
    exp("=1000", ["a", "f"]);
    // Maiores primeiro, enquanto a soma couber: f (600) + a (400) = 1000
    exp(">150@1000", ["a", "f"]);
    exp(">150@700", ["f"]);
    exp(">150@599", ["a", "c"]);
    exp(">150@599,99", ["a", "c"]);
    exp(">150@1.000", ["a", "f"]);
    // Filtros comuns antes do teto: valor por venda, tipo, exclusão de colchetes
    exp(">150+gerencial@1000", ["a", "b", "c", "g"]);
    exp(">150+gerencial@500", ["a"]);
    exp(">150[dinheiro]@1000", ["b", "f"]);
    exp("tipo:ger@100000", ["a", "b", "c", "d", "e", "g"]);
    // Teto sozinho; teto menor que todas as vendas; teto maior que o total
    exp("@700", ["e", "f"]);
    exp("@10", []);
    exp("@100000", ["a", "b", "c", "d", "e", "f", "g"]);
    // Teto separado por +; com dois tetos, vale o menor
    exp(">150+@599", ["a", "c"]);
    exp(">150@1000+@599", ["a", "c"]);
    // Sem número válido o "@" continua texto; com "=" (soma exata) ele não vira teto
    exp("@abc", []);
    exp(">150@0", []);
    exp("=1000@500", []);
});

test("busca: nfc-e e nf-e não são exclusão, tipo:nfce, /15/, soma exata por combinação e NF-e nos filtros de proibidos", () => {
    const fonte = scriptDoRelatorio();
    const blocos = [...fonte.matchAll(/\/\* ==BUSCA-COMUM==[^\n]*\n([\s\S]*?)\/\* ==\/BUSCA-COMUM== \*\//g)].map(m => m[1]);
    const vm = require("node:vm"), mem = {};
    const ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
    const js = "(function(){\nvar DADOS = { vendas: [] };\n" + blocos.join("\n") +
        "\nwindow.__T = { indexar: function(d){ DADOS = d; _indexarVendas(); },\n" +
        " ctx: function(q){ tipoBusca = 'todos'; vendAtual = ''; somaKey = ''; qAtual = String(q || ''); qInc = parseBusca(qAtual).inc;\n" +
        "   var c = _construirCtxFiltro(qAtual, ''); if (c.ehSoma) { calcSomaSel(); } return c; },\n" +
        " passa: function(x, i, c){ return passaFiltroFast(x, i, c); }, dinheiro: function(x){ return temDinheiro(x); } };\n})();";
    vm.createContext(ctx); vm.runInContext(js, ctx);
    const T = ctx.window.__T;
    const venda = (numero, total, modelo, tipo, itens, pag) => ({ numero, hora: "10:00:00", total, vendedor: "A", tipo, pagamentos: pag || "PIX", itens: itens || "", caixa: "001",
        cliente: "", natureza: "", modelo, is_recebimento: false, dt: "2026-12-23", _dtKey: "2026-12-23" });
    const dados = [venda("g1", 150, 99, "gerencial", "ENFEITE"), venda("c1", 118, 65, "nfc-e"), venda("c2", 33, 65, "nfc-e"), venda("e1", 115, 55, "nf-e"), venda("g2", 151.3, 99, "gerencial")];
    T.indexar({ vendas: dados });
    const ids = q => { const c = T.ctx(q); return dados.filter((x, i) => T.passa(x, i, c)).map(x => x.numero); };
    const exp = (q, esperado) => assert.deepStrictEqual(ids(q), esperado, "busca: " + q);
    for (const q of ["nfc-e", "nfce", "NFC-e", "tipo:nfce", "tipo:nfc-e"]) exp(q, ["c1", "c2"]);
    for (const q of ["nf-e", "nfe", "tipo:nfe"]) exp(q, ["e1"]);
    exp("-nfc-e", ["g1", "e1", "g2"]); exp("nfc-e+>100", ["c1"]); exp("tipo:ger", ["g1", "g2"]);
    exp("/15/", ["g1", "e1", "g2"]);
    exp("=151", ["c1", "c2"]);
    exp("[proibidos]", ["g1", "c1", "c2", "e1", "g2"]); exp("[-proibidos]", []);
    assert.ok(T.dinheiro({ pagamentos: "Dinheiro NFC-e" }) && T.dinheiro({ pagamentos: "PIX | DINHEIRO" }) && !T.dinheiro({ pagamentos: "PIX" }), "sem dinheiro reconhece Dinheiro NFC-e");
});

test("busca: tipo de documento dentro de colchetes e em OU, percentual de desconto e soma sem combinação em período grande", () => {
    const fonte = scriptDoRelatorio();
    const blocos = [...fonte.matchAll(/\/\* ==BUSCA-COMUM==[^\n]*\n([\s\S]*?)\/\* ==\/BUSCA-COMUM== \*\//g)].map(m => m[1]);
    const vm = require("node:vm"), ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
    vm.createContext(ctx);
    vm.runInContext("(function(){\nvar DADOS = { vendas: [] };\n" + blocos.join("\n") +
        "\nwindow.__T = { indexar: function(d){ DADOS = d; _indexarVendas(); }, soma: _somaExata,\n" +
        " ids: function(q){ tipoBusca='todos'; vendAtual=''; somaKey=''; qAtual=q; qInc=parseBusca(q).inc; var c=_construirCtxFiltro(q,''); return DADOS.vendas.filter(function(x,i){ return passaFiltroFast(x,i,c); }).map(function(x){ return x.numero; }); } };\n})();", ctx);
    const T = ctx.window.__T;
    const v = (numero, modelo, tipo) => ({ numero, hora: "10:00:00", total: 10, vendedor: "A", tipo, pagamentos: "PIX", itens: "", caixa: "001", cliente: "", natureza: "", modelo, dt: "2026-12-23", _dtKey: "2026-12-23" });
    T.indexar({ vendas: [v("g", 99, "gerencial"), v("c", 65, "nfc-e"), v("e", 55, "nf-e")] });
    assert.deepStrictEqual([...T.ids("[nfc-e]")], ["g", "e"]);
    assert.deepStrictEqual([...T.ids("[nfe]")], ["g", "c"]);
    assert.deepStrictEqual([...T.ids("nfc-e|nf-e")], ["c", "e"]);
    vm.runInContext("window.__pct=" + /const _fmtPctDesc=(p=>\{[\s\S]*?\n\});/.exec(fonte)[1], ctx);
    assert.deepStrictEqual([5, 5.02, 5.3, 5.49, 12, 11.76].map(ctx.window.__pct), ["5", "5,02", "5,3", "5,5", "12", "11,8"]);
    const itens = Array.from({ length: 3000 }, (_, i) => ({ i, v: 2 * (i % 700) + 10 }));
    const t = Date.now();
    T.soma(itens, 29999.99, 0);
    assert.ok(Date.now() - t < 3000, "soma impossível não congela a tela");
});
