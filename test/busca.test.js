"use strict";
// Testes da busca da tela: os trechos ==BUSCA-COMUM== do gerador são executados no módulo
// vm do Node, sem navegador e sem banco (auxiliares em test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/busca.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("busca: horário (08:26, 9:35, 0*:4*, 1?:00, faixas, >14:00, exclusões e hora:) sem mudar comparações de valor", () => {
    // Mesmo método do servidor: carrega os trechos ==BUSCA-COMUM== do gerador e roda a busca real.
    const fonte = fs.readFileSync(path.join(__dirname, "..", "gerar-relatorio-html.js"), "utf8");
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

test("busca: teto da soma (@5000) — as maiores vendas filtradas que cabem no limite, depois dos filtros comuns", () => {
    // Mesmo método do servidor: carrega os trechos ==BUSCA-COMUM== do gerador e roda a busca real.
    const fonte = fs.readFileSync(path.join(__dirname, "..", "gerar-relatorio-html.js"), "utf8");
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
