"use strict";
// Testes do gerador de relatório (gerar-relatorio-html.js): cada teste monta uma pasta
// temporária com o gerador e o Firebird simulado de test/mock-firebird (auxiliares em
// test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/gerador.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { hojeISO, horaHaMin, montarPasta, gravarEstado, gerar, lerSqlLog } = require("./apoio");

test("gerador: teclas de atalho com </script> saem escapadas (sem XSS)", () => {
    const dir = montarPasta({ teclasPersonalizadas: [{ tecla: "F2", comando: "</script><script>window.__X=1</script>", acao: "" }] });
    const html = gerar(dir);
    assert.ok(!html.includes("<script>window.__X=1</script>"), "payload apareceu cru no HTML");
    assert.ok(html.includes("\\u003c/script>"), "escape \\u003c não encontrado");
});

test("gerador: com o config.json vazio, com erro, em uso ou apagado, vale a cópia config.json.bak e os itens proibidos continuam ocultos", () => {
    const base = { appName: "LOJA TESTE", proibidos: ["TERMO OCULTO"], toastDuration: 7000, limitesDesconto: { padraoPct: 5, grupos: [] }, pinAcesso: "4321", fbPass: "senha-secreta" };
    const casos = [["vazio", ""], ["zerado", "\0".repeat(80)], ["cortado", "{\"appName\": \"OUTRA\", \"fbPass\": \"senha-se"], ["null", "null"], ["lista", "[1]"], ["em uso", "pasta"], ["apagado", null]];
    const dir = montarPasta(base), arq = path.join(dir, "config.json"), bom = fs.readFileSync(arq);
    const por = (alvo, conteudo) => { fs.rmSync(alvo, { recursive: true, force: true }); if (conteudo === "pasta") fs.mkdirSync(alvo); else if (conteudo !== null) fs.writeFileSync(alvo, conteudo); };
    const conferir = (html, caso) => {
        assert.ok(html.includes("\"proibidosServidor\":[\"TERMO OCULTO\"]"), caso + ": a lista de proibidos é a da loja");
        assert.ok(html.includes("LOJA TESTE"), caso + ": o nome também");
    };
    conferir(gerar(dir), "íntegro");
    fs.writeFileSync(arq + ".bak", bom);
    for (const [caso, conteudo] of casos) {
        por(arq, conteudo);
        const r = { avisos: "" };
        conferir(gerar(dir, r), caso);
        assert.match(r.avisos, /config\.json com problema \([^)]+\) — em uso a cópia config\.json\.bak/, caso);
        assert.ok(!/senha-|4321/.test(r.avisos), caso + ": o aviso não cita o conteúdo do arquivo");
        if (conteudo === "pasta") assert.ok(fs.statSync(arq).isDirectory()); else assert.strictEqual(fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : null, conteudo, caso + ": o gerador só lê");
    }
    // Entende o arquivo como o servidor: UTF-16 do Bloco de Notas e número com zero à esquerda.
    fs.rmSync(arq + ".bak");
    for (const texto of [Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(bom.toString("utf8"), "utf16le")]), Buffer.from("\uFEFF" + bom.toString("utf8").replace(/"porta": 7734/, "\"porta\": 07734"))]) {
        por(arq, texto);
        const r = { avisos: "" };
        conferir(gerar(dir, r), "formato do Windows");
        assert.doesNotMatch(r.avisos, /config\.json/);
    }
    // Sem nenhum dos dois, o relatório sai com os valores padrão, e o motivo fica registrado, sem trechos do arquivo.
    por(arq, casos[2][1]);
    const r = { avisos: "" };
    assert.ok(gerar(dir, r).includes("\"proibidosServidor\":[]"));
    assert.match(r.avisos, /config\.json não pôde ser usado \(vazio ou com erro de formato; cópia config\.json\.bak: não encontrado\)/);
    assert.ok(!/senha-/.test(r.avisos));
});

test("gerador: hora-fixada-cache.json preserva entradas gravadas por outro processo", () => {
    const dir = montarPasta({}, { nfce: [{ numero: "200", hora: horaHaMin(10) }, { numero: "201", hora: horaHaMin(1) }] });
    const chaveServidor = hojeISO() + "|999";
    fs.writeFileSync(path.join(dir, "hora-fixada-cache.json"), JSON.stringify({ [chaveServidor]: { tipo: "gerencial", hora: "OK" } }));
    gerar(dir);
    const cache = JSON.parse(fs.readFileSync(path.join(dir, "hora-fixada-cache.json"), "utf8"));
    assert.deepStrictEqual(cache[chaveServidor], { tipo: "gerencial", hora: "OK" }, "entrada do servidor foi apagada");
    assert.strictEqual(cache[hojeISO() + "|201"].hora, "OK", "venda dentro da tolerância deveria ser marcada OK");
    assert.match(cache[hojeISO() + "|200"].hora, /^\d{2}:\d{2}$/, "venda fora da tolerância deveria ter hora fixada");
});

test("gerador: hora-fixada-cache.json registra venda cancelada e gerencial convertida", () => {
    const dir = montarPasta({}, { nfce: [
        { numero: "300", hora: horaHaMin(10), modelo: 99 },
        { numero: "301", hora: horaHaMin(10), modelo: 99 }
    ] });
    const lerCache = () => JSON.parse(fs.readFileSync(path.join(dir, "hora-fixada-cache.json"), "utf8"));
    const alterar = fn => { const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8")); fn(st); fs.writeFileSync(path.join(dir, "estado.json"), JSON.stringify(st)); };
    const k300 = hojeISO() + "|300", k301 = hojeISO() + "|301";
    gerar(dir);
    const hora300 = lerCache()[k300].hora;
    assert.match(hora300, /^\d{2}:\d{2}$/, "gerencial ativa ganha hora fixada");
    assert.strictEqual(lerCache()[k300].situacao, undefined, "ativa: sem situação");

    // 300 cancelada; 301 convertida na NFC-e 125000 (linha nova aponta para ela).
    alterar(st => {
        st.nfce[0].canc = "S";
        st.nfce[1].canc = "T";
        st.nfce.push({ numero: "125000", hora: horaHaMin(1), modelo: 65, gerencial: "301" });
    });
    gerar(dir);
    let c = lerCache();
    assert.deepStrictEqual(c[k300], { tipo: "gerencial", hora: hora300, situacao: "cancelada" }, "cancelada, mesma hora");
    assert.strictEqual(c[k301].situacao, "convertida");
    assert.deepStrictEqual(c[k301].convertidaEm, { tipo: "nfce", numero: "125000" });

    // v3.8.1: gerencial marcada 'S' MAS com documento fiscal apontando para ela
    // = convertida (o vínculo prevalece); número repetido com uma linha
    // cancelada e outra ativa = ativa (é a que está na tela).
    alterar(st => {
        st.nfce.push({ numero: "302", hora: horaHaMin(10), modelo: 99 });
        st.nfce.push({ numero: "303", hora: horaHaMin(10), modelo: 65, total: 20 });
    });
    gerar(dir);
    alterar(st => {
        st.nfce.find(r => r.numero === "302").canc = "S";
        st.nfce.push({ numero: "125001", hora: horaHaMin(1), modelo: 65, gerencial: "302" });
        st.nfce.push({ numero: "303", hora: horaHaMin(10), modelo: 65, total: 20, canc: "S" });
    });
    gerar(dir);
    c = lerCache();
    assert.strictEqual(c[hojeISO() + "|302"].situacao, "convertida", "vínculo GERENCIAL prevalece sobre o 'S'");
    assert.deepStrictEqual(c[hojeISO() + "|302"].convertidaEm, { tipo: "nfce", numero: "125001" });
    assert.strictEqual(c[hojeISO() + "|303"].situacao, undefined, "a 303 ativa está na tela — não pode virar cancelada");

    // 300 volta a ficar ativa: a situação sai, a hora continua a mesma.
    alterar(st => { st.nfce[0].canc = "N"; });
    gerar(dir);
    c = lerCache();
    assert.deepStrictEqual(c[k300], { tipo: "gerencial", hora: hora300 });
    assert.strictEqual(c[k301].situacao, "convertida", "a outra não muda");
});

test("gerador: janela de correção de horário — padrão 3 h e valor configurado", (t) => {
    // Venda de 2 h atrás com a data de hoje: antes das 02:05 ela cairia no dia anterior.
    const agoraT = new Date();
    if (agoraT.getHours() * 60 + agoraT.getMinutes() < 125) { t.skip("antes das 02:05 a venda de 2 h atrás não cabe no dia"); return; }
    // Venda com hora 2 h atrás: dentro da janela padrão (180 min) → hora fixada;
    // com janela configurada em 60 min → fora da janela, nenhuma entrada no cache.
    const estado = { nfce: [{ numero: "400", hora: horaHaMin(120) }] };
    const chave = hojeISO() + "|400";

    const dirPadrao = montarPasta({}, estado);
    gerar(dirPadrao);
    const cachePadrao = JSON.parse(fs.readFileSync(path.join(dirPadrao, "hora-fixada-cache.json"), "utf8"));
    assert.ok(cachePadrao[chave] && /^\d{2}:\d{2}$/.test(cachePadrao[chave].hora), "com o padrão de 3 h a venda de 2 h atrás deveria ser fixada");

    const dir60 = montarPasta({ janelaCorrecaoHoraMin: 60 }, estado);
    gerar(dir60);
    let cache60 = {};
    try { cache60 = JSON.parse(fs.readFileSync(path.join(dir60, "hora-fixada-cache.json"), "utf8")); } catch (_) {}
    assert.strictEqual(cache60[chave], undefined, "com janela de 60 min a venda de 2 h atrás deveria ser ignorada");
});

test("gerador: aviso de possível duplicidade ignora gerencial e NFC-e de vendedores diferentes", () => {
    // Caso real: gerencial 063538 (VENDEDOR A) × NFC-e 125319 (VENDEDOR B), mesmo
    // valor e 5 min depois — são duas vendas, não uma convertida.
    const codigos = estado => {
        const html = gerar(montarPasta({}, estado));
        const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
        return ((dados.autoteste && dados.autoteste.achados) || []).map(a => a.codigo);
    };
    const venda = (vg, vn) => ({ nfce: [
        { numero: "63538", hora: "10:00:00", modelo: 99, total: 19, vendedor: vg },
        { numero: "125319", hora: "10:05:00", modelo: 65, total: 19, vendedor: vn }
    ] });
    assert.ok(!codigos(venda("VENDEDOR A", "VENDEDOR B")).includes("POSSIVEL_DUPLICIDADE"), "vendedores diferentes: não é duplicidade");
    // v3.8.3: mesmo vendedor (ou NFC-e ainda sem vendedor) = conversão — a
    // reconciliação final resolve sozinha e o aviso não sobra.
    assert.ok(!codigos(venda("VENDEDOR A", "VENDEDOR A")).includes("POSSIVEL_DUPLICIDADE"), "mesmo vendedor: absorvida, sem aviso pendente");
    assert.ok(!codigos(venda("VENDEDOR A", "")).includes("POSSIVEL_DUPLICIDADE"), "NFC-e sem vendedor: absorvida, sem aviso pendente");
    // Itens dos dois lados sem nenhum em comum: são duas vendas — nem absorve, nem avisa.
    const comItens = venda("VENDEDOR A", "VENDEDOR A");
    comItens.alt = [{ pedido: "63538", desc: "CANETA AZUL", qtd: 1, total: 19 }, { pedido: "125319", desc: "CADERNO", qtd: 1, total: 19 }];
    const htmlItens = gerar(montarPasta({}, comItens));
    const dItens = JSON.parse(htmlItens.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.strictEqual(dItens.vendas.length, 2, "itens diferentes: as duas vendas ficam");
    assert.ok(!dItens.autoteste.achados.some(a => a.codigo === "POSSIVEL_DUPLICIDADE"), "itens diferentes: não é duplicidade");
});

test("gerador: visualização detalhada (painel com gráficos) e modo leve vêm no relatório", () => {
    const html = gerar(montarPasta({}, { nfce: [{ numero: "500", hora: "10:00:00", modelo: 65, total: 30 }], pagGer: [{ numero: "500", forma: "03 PIX", valor: 30 }] }));
    assert.match(html, /<div class="dash" id="dash"/, "contêiner do painel");
    assert.match(html, /class="tmPerfOp tmVisOp"[^>]*data-vis="detalhada"/, "opção Detalhada no menu Tema");
    assert.match(html, /localStorage\.getItem\("fdb_vis"\)/, "visualização decidida no <head>");
    assert.match(html, /window\.__perfDecidir/, "modo leve decidido no <head>");
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(dados.vendas[0].formasValores && dados.vendas[0].formasValores.PIX === 30, "forma de pagamento chega ao painel");
});

const _minDoDia = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
test("gerador: gerencial sem total (aguardando documento fiscal) com pagamento e itens é venda gerencial, não recebimento",
    { skip: _minDoDia() < 8 ? "logo depois da meia-noite (precisa de uma hora de hoje fora da janela de correção)" : false }, () => {
    // Hora de hoje até 30 min atrás (logo depois da meia-noite, menos) com janela de correção de 5 min:
    // a correção automática de horário (gerencial recente passa a usar a hora atual) não interfere.
    const horaA = horaHaMin(Math.min(30, _minDoDia() - 6));
    const dir = montarPasta({ janelaCorrecaoHoraMin: 5 }, {
        nfce: [
            // A: "Finalizada - Aguardando Documento Fiscal" — o PDV grava TOTAL = 0 até emitir a nota
            { numero: "900", hora: horaA, modelo: 99, total: 0, vendedor: "VENDEDOR A", caixa: "64", cliente: "FULANO" },
            // B: total 0 com pagamento, mas sem itens — continua recebimento
            { numero: "901", hora: "11:10:00", modelo: 99, total: 0, vendedor: "VENDEDOR B" },
            // C: total 0 sem pagamento (venda aberta) — não aparece
            { numero: "902", hora: "11:20:00", modelo: 99, total: 0, vendedor: "VENDEDOR C" },
            // D: gerencial comum
            { numero: "903", hora: "11:30:00", modelo: 99, total: 20, vendedor: "VENDEDOR A" }
        ],
        pagGer: [
            { numero: "900", forma: "04 Cartao CREDITO", valor: 99 },
            { numero: "901", forma: "03 PIX", valor: 50 },
            { numero: "903", forma: "01 DINHEIRO", valor: 20 }
        ],
        alt: [
            { pedido: "900", desc: "PRODUTO DE TESTE 75MG", qtd: 1, total: 99 },
            { pedido: "903", desc: "OUTRO PRODUTO", qtd: 1, total: 20 }
        ]
    });
    const html = gerar(dir);
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const v = n => dados.vendas.find(x => String(x.numero).replace(/^0+/, "") === n);
    const a = v("900");
    assert.ok(a, "venda 900 presente");
    assert.strictEqual(a.tipo, "gerencial", "aguardando documento fiscal é gerencial");
    assert.strictEqual(a.is_recebimento, false);
    assert.strictEqual(a.total, 99);
    assert.strictEqual(a.caixa, "064", "caixa da própria linha");
    assert.strictEqual(String(a.hora).slice(0, 5), horaA.slice(0, 5), "hora da própria linha");
    assert.strictEqual(a.cliente, "FULANO");
    assert.ok(Array.isArray(a.itensDetalhe) && a.itensDetalhe.length === 1, "itens da venda");
    assert.doesNotMatch(String(a.itens), /Recebimento/);
    const b = v("901");
    assert.ok(b && b.tipo === "recebimento" && b.is_recebimento === true, "sem itens continua recebimento");
    assert.ok(!v("902"), "gerencial sem total e sem pagamento (aberta) não aparece");
    assert.strictEqual(Math.round(dados.totais.total * 100) / 100, 169, "total do dia igual ao de antes (99 + 50 + 20)");
    assert.strictEqual(dados.totais.qtd, 3);
});

test("gerador: duplicata gerencial→NFC-e vai para o painel e sai da tabela", () => {
    const dir = montarPasta({}, { nfce: [
        { numero: "300", hora: "10:00", modelo: 99 },
        { numero: "301", hora: "10:05", modelo: 65, gerencial: "300" }
    ] });
    const html = gerar(dir);
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.strictEqual(dados.duplicatas.confirmadas.length, 1);
    assert.strictEqual(dados.duplicatas.confirmadas[0].gerencial, "300");
    assert.ok(!dados.vendas.some(v => v.numero === "300" || v.numero === "000300"), "gerencial absorvida continuou na tabela");
});

test("gerador: gerencial convertida sem vínculo é absorvida pelo documento fiscal usando os valores FINAIS", (t) => {
    // Horas logo após a meia-noite, para nunca ficarem no futuro (hora futura é sempre corrigida para a atual).
    const agora = new Date();
    if (agora.getHours() * 60 + agora.getMinutes() < 12) { t.skip("logo após a meia-noite: as vendas do teste ainda estariam dentro da janela de correção"); return; }
    // Caso real (v3.8.3): o NFCE.TOTAL bruto da gerencial (1000) difere do total
    // final (itens do ALTERACA = 1215,51) — a 1ª reconciliação não via o par,
    // só o auto-teste. Agora o documento fiscal prevalece automaticamente.
    // Janela de correção de 5 min: com a padrão (180 min), uma das duas vendas do par podia ganhar a hora
    // atual e a outra não, desfazendo o par em certos horários do dia.
    const dir = montarPasta({ janelaCorrecaoHoraMin: 5 }, {
        nfce: [
            { numero: "62418", hora: "00:00:00", modelo: 99, total: 1000, vendedor: "VENDEDOR A" },
            { numero: "306", hora: "00:03:00", modelo: 65, total: 1215.51, vendedor: "VENDEDOR A" },
            // Mesmo valor e janela, vendedores diferentes: duas vendas — fica tudo.
            { numero: "63538", hora: "00:01:00", modelo: 99, total: 19, vendedor: "VENDEDOR A" },
            { numero: "125319", hora: "00:04:00", modelo: 65, total: 19, vendedor: "VENDEDOR B" }
        ],
        alt: [
            { pedido: "62418", desc: "PRODUTO A", qtd: 1, total: 1000 },
            { pedido: "62418", desc: "PRODUTO B", qtd: 1, total: 215.51 }
        ]
    });
    const html = gerar(dir);
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const num = v => String(v.numero).replace(/^0+/, "");
    assert.ok(!dados.vendas.some(v => num(v) === "62418"), "gerencial convertida continuou na tabela");
    const doc = dados.vendas.find(v => num(v) === "306");
    assert.ok(doc, "o documento fiscal tem que continuar");
    assert.ok(Math.abs(doc.total - 1215.51) < 0.001);
    assert.strictEqual(String(doc.hora).substring(0, 5), "00:00", "a venda convertida mantém a hora da gerencial");
    const par = dados.duplicatas.provaveis.find(d => String(d.gerencial).replace(/^0+/, "") === "62418");
    assert.ok(par, "o par vai para o painel Duplicatas");
    assert.strictEqual(String(par.docNumero).replace(/^0+/, ""), "306");
    assert.strictEqual(par.docModelo, 65);
    assert.ok(Math.abs(par.total - 1215.51) < 0.001, "total do par = total final da gerencial");
    assert.ok(Array.isArray(par.itensDetalhe) && par.itensDetalhe.length === 2, "itens da gerencial seguem no par (para \"manter apenas a gerencial\")");
    assert.ok(Math.abs(dados.totaisDia.geral - (1215.51 + 19 + 19)) < 0.001, "a venda não pode ser contada duas vezes");
    assert.ok(dados.vendas.some(v => num(v) === "63538") && dados.vendas.some(v => num(v) === "125319"), "vendedores diferentes: as duas vendas ficam");
    assert.ok(dados.autoteste && Array.isArray(dados.autoteste.achados), "auto-teste presente no relatório");
    assert.ok(!dados.autoteste.achados.some(a => a.codigo === "POSSIVEL_DUPLICIDADE"), "par já resolvido não pode continuar no aviso do auto-teste");
});

test("gerador: gerencial absorvida pelos valores finais vira \"convertida\" no hora-fixada-cache.json", (t) => {
    const agoraT = new Date(), minHoje = agoraT.getHours() * 60 + agoraT.getMinutes();
    if (minHoje < 15) { t.skip("logo após a meia-noite: o caso de 10 min atrás não cabe no dia"); return; }
    const dir = montarPasta({}, {
        nfce: [{ numero: "62418", hora: horaHaMin(10), modelo: 99, total: 1000 }],
        alt: [{ pedido: "62418", desc: "PRODUTO A", qtd: 1, total: 1215.51 }]
    });
    const lerCache = () => JSON.parse(fs.readFileSync(path.join(dir, "hora-fixada-cache.json"), "utf8"));
    const k = hojeISO() + "|62418";
    gerar(dir);
    assert.ok(lerCache()[k], "gerencial ativa ganha hora fixada");
    const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
    st.nfce.push({ numero: "306", hora: horaHaMin(5), modelo: 65, total: 1215.51 });
    gravarEstado(dir, st);
    gerar(dir);
    const ent = lerCache()[k];
    assert.strictEqual(ent.situacao, "convertida");
    assert.deepStrictEqual(ent.convertidaEm, { tipo: "nfce", numero: "306" });
});

test("gerador: NFC-e reemitida como NF-e (mesmos itens e valor) conta uma vez só e a NF-e prevalece", () => {
    // Caso real (v3.8.4): NFC-e 125636 (VENDEDOR C, 16:17) e NF-e 000307 (cliente,
    // sem vendedor) com os mesmos 3 itens e R$ 453,35 — eram somadas as duas.
    const itens = p => [
        { pedido: p, desc: "RACAO CAES HIPOALERGENICA 10KG", qtd: 1, total: 300 },
        { pedido: p, desc: "ANTIPULGAS 0,2MG", qtd: 1, total: 53.35 },
        { pedido: p, desc: "ANTIBIOTICO 50MG COMPRIMIDOS", qtd: 1, total: 100 }
    ];
    const dir = montarPasta({}, {
        nfce: [
            { numero: "125636", hora: "16:17:00", modelo: 65, total: 453.35, vendedor: "VENDEDOR C" },
            // Hora da NF-e (saída) ANTES da NFC-e: não pode impedir (v3.8.6).
            { numero: "307", hora: "08:00:00", modelo: 55, total: 453.35, vendedor: "" },
            // Mesmo valor, itens diferentes: duas vendas — ficam as duas.
            { numero: "125700", hora: "16:30:00", modelo: 65, total: 80, vendedor: "VENDEDOR D" },
            { numero: "308", hora: "16:40:00", modelo: 55, total: 80, vendedor: "" }
        ],
        // A NFC-e tem a linha de desconto (5%); a NF-e não — v3.8.6 ignora descontos.
        alt: [...itens("125636"), { pedido: "125636", desc: "DESCONTO", qtd: 1, total: -21.65 }, ...itens("307"),
            { pedido: "125700", desc: "COLEIRA", qtd: 1, total: 80 },
            { pedido: "308", desc: "SHAMPOO", qtd: 1, total: 80 }]
    });
    const html = gerar(dir);
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const num = v => String(v.numero).replace(/^0+/, "");
    assert.ok(!dados.vendas.some(v => num(v) === "125636"), "NFC-e reemitida continuou na tabela");
    const nfe = dados.vendas.find(v => num(v) === "307");
    assert.ok(nfe && nfe.modelo === 55, "a NF-e tem que continuar");
    assert.strictEqual(nfe.vendedor, "VENDEDOR C", "NF-e sem vendedor herda o da NFC-e");
    assert.ok(Math.abs(dados.totaisDia.geral - (453.35 + 80 + 80)) < 0.001, "a venda não pode ser contada duas vezes");
    assert.ok(dados.vendas.some(v => num(v) === "125700") && dados.vendas.some(v => num(v) === "308"), "itens diferentes: as duas ficam");
    const par = dados.duplicatas.provaveis.find(d => num({ numero: d.gerencial }) === "125636");
    assert.ok(par, "o par vai para o painel Duplicatas");
    assert.strictEqual(par.origemModelo, 65);
    assert.strictEqual(par.docModelo, 55);
    assert.strictEqual(num({ numero: par.docNumero }), "307");
});

test("gerador: nome com acento em coluna sem charset sai certo (lido como bytes)", () => {
    // Caso real (v3.8.5): "Atendente Número 1" aparecia como "Atendente N\uFFFDmero 1".
    const estado = { nfce: [{ numero: "500", hora: "10:00:00", modelo: 65, total: 30, vendedor: "ATENDENTE NÚMERO 1" }] };
    const ler = html => JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const d1 = ler(gerar(montarPasta({}, estado)));
    assert.strictEqual(d1.vendas[0].vendedor, "ATENDENTE NÚMERO 1");
    // Firebird que recusa OCTETS: a geração não cai, só volta ao comportamento antigo.
    const d2 = ler(gerar(montarPasta({}, Object.assign({ semOctets: true }, estado))));
    assert.strictEqual(d2.vendas.length, 1, "a venda continua no relatório");
    assert.strictEqual(d2.vendas[0].vendedor, "ATENDENTE N\uFFFDMERO 1");
});

test("gerador: proibidos colados em outro formato viram um termo por linha", () => {
    const html = gerar(montarPasta());
    // Executa a funcao do proprio HTML gerado, com as dependencias minimas dela.
    const ini = html.indexOf("const PROIB_MAX="), fim = html.indexOf("// Liga contador");
    assert.ok(ini > 0 && fim > ini, "formatarProibidos nao encontrada no HTML");
    const deps = 'const rmAcento=v=>String(v||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");' +
        'const normP=v=>rmAcento(v).trim().toUpperCase().replace(/\\s+/g," ");' +
        'const _isValorProib=v=>{const s=String(v||"").trim();return /^(>=|<=|>|<)[0-9]/.test(s)||/^\\d[\\d.,]*$/.test(s);};';
    const formatar = new Function(deps + html.slice(ini, fim) + "return formatarProibidos;")();
    const casos = [
        ["SUCO\nCHA", ["SUCO", "CHA"], false],
        ["SUCO, CHA;CAFE\tLEITE | MEL", ["SUCO", "CHA", "CAFE", "LEITE", "MEL"], true],
        ['["SUCO","suco","CHA"]', ["SUCO", "CHA"], true],
        ['- "CHA"\n1. CHÁ\n2) AGUA   1,5L', ["CHA", "AGUA 1,5L"], true],
        [">100=6578,96\n6578,96", [">100=6578,96", "6578,96"], false],
        ["", [], false]
    ];
    for (const [entrada, lista, alterado] of casos) {
        const r = formatar(entrada);
        assert.deepStrictEqual(r.lista, lista, "lista de " + JSON.stringify(entrada));
        assert.strictEqual(r.alterado, alterado, "alterado de " + JSON.stringify(entrada));
        assert.strictEqual(r.texto, lista.join("\n"));
    }
    const grande = formatar(Array.from({ length: 510 }, (_, i) => "T" + i).join(","));
    assert.strictEqual(grande.excedente, 10, "acima de 500 termos deveria sinalizar o excedente");
});

test("gerador: venda com desconto ganha o chip vermelho com o percentual", () => {
    const dir = montarPasta({}, {
        nfce: [{ numero: "101", hora: "10:00:00" }, { numero: "102", hora: "10:05:00" }],
        alt: [
            { pedido: "101", desc: "REFRIGERANTE", qtd: 2, total: 20 }, { pedido: "101", desc: "PAO", qtd: 5, total: 5 },
            { pedido: "101", desc: "LEITE", qtd: 1, total: 6 }, { pedido: "101", desc: "CAFE", qtd: 1, total: 19 },
            { pedido: "101", desc: "DESCONTO", qtd: 1, total: -5 },
            { pedido: "102", desc: "AGUA", qtd: 1, total: 3 }
        ]
    });
    const html = gerar(dir);
    const ini = html.indexOf("const _fmtPctDesc="), fim = html.indexOf("const itensTdHTML=");
    assert.ok(ini > 0 && fim > ini, "descontoVenda nao encontrada no HTML");
    const deps = 'const fmt=v=>"R$ "+Number(v).toFixed(2).replace(".",",");' +
        'const normP=v=>String(v||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").trim().toUpperCase();';
    const descontoVenda = new Function(deps + html.slice(ini, fim) + "return descontoVenda;")();
    const dados = JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const v101 = dados.vendas.find(v => /101$/.test(v.numero)), v102 = dados.vendas.find(v => /102$/.test(v.numero));
    const d = descontoVenda(v101);
    assert.ok(d, "venda 101 deveria ter desconto");
    assert.strictEqual(d.rotulo, "Desconto de 10% (\u2212R$ 5,00)", "5 de 50 = 10%");
    assert.match(d.tip, /Desconto de 10% \(\u2212R\$ 5,00\)/);
    assert.match(d.tip, /Total com desconto: R\$ 45,00/);
    assert.strictEqual(descontoVenda(v102), null, "venda sem desconto nao ganha chip");
    assert.strictEqual(descontoVenda({ itensDetalhe: [{ desc: "X", total: 200 }, { desc: "DESCONTO", total: -1 }] }).rotulo, "Desconto de 0,5% (\u2212R$ 1,00)");
    assert.ok(html.includes('class="tdItemChip tdItemDesc"'), "chip com a classe tdItemDesc ausente no HTML");
});

test("gerador: detalhe da venda — coluna de preço sem largura fixa (desconto com percentual não é cortado no celular)", () => {
    const html = gerar(montarPasta());
    const regra = (html.match(/\.itensDetalheList td\.ipreco \{([^}]*)\}/) || [])[1] || "";
    assert.ok(regra, "regra da coluna de preço ausente");
    assert.match(regra, /\bwidth:\s*auto\b/, "o width:auto anula o width:80px da 3ª coluna da tabela principal");
    assert.match(regra, /\bflex:\s*0 0 auto\b/, "a coluna não encolhe");
    assert.doesNotMatch(regra, /(^|[;\s])width:\s*\d+px/, "nenhuma largura fixa em px");
    const cel = (html.match(/@media \(max-width: 680px\) \{ \.itensDetalheList td\.idesc \{([^}]*)\}/) || [])[1] || "";
    assert.match(cel, /padding-left:\s*8px/, "no celular o recuo da descrição cede espaço ao preço");
});

// ── Descontos acima do permitido, por grupo de itens ─────────────────────────────────────────────────
const dadosDoHtml = html => JSON.parse(html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test("gerador: descontos por grupo — desconto do item, desconto geral proporcional, limite exato, grupo do banco", () => {
    const html = gerar(montarPasta());
    const ini = html.indexOf("// ── Descontos acima do permitido, por grupo de itens"), fim = html.indexOf("_dgConfigurar(DADOS.limitesDesconto);", ini);
    assert.ok(ini > 0 && fim > ini, "bloco de descontos por grupo ausente no HTML");
    const deps = 'const rmAcento=s=>String(s||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");' +
        'const normP=v=>rmAcento(v).trim().toUpperCase().replace(/\\s+/g," ");';
    const DADOS = { vendas: [] };
    const M = new Function("DADOS", deps + html.slice(ini, fim) + "return {_dgConfigurar,_dgAnalisar,_dgTodas,_dgResumo,_dgTip,_dgAtivo,_dgContar};")(DADOS);
    const it = (desc, total, qtd = "1", extra = {}) => Object.assign({ desc, total, qtd }, extra);
    const venda = (itens, o = {}) => Object.assign({ vendedor: "VENDEDOR A", hora: "10:00", itensDetalhe: itens }, o);
    // Política vazia: nada a avaliar.
    M._dgConfigurar({ padraoPct: null, grupos: [] });
    assert.strictEqual(M._dgAtivo(), false); assert.strictEqual(M._dgAnalisar(venda([it("RACAO", 100), it("DESCONTO", -90)])), null);
    // Grupo do banco (nome igual, sem acento nem diferença de maiúsculas); item sem grupo do banco não entra em nenhum grupo.
    M._dgConfigurar({ grupos: [{ nome: "Rações", maxPct: 10 }, { nome: "Serviços", maxPct: 20 }] });
    let a = M._dgAnalisar(venda([it("PRODUTO QUALQUER", 250, "10", { grupo: "RAÇÕES" }), it("DESCONTO", -150)]));
    assert.ok(a.temAcima && a.acima.length === 1 && Math.round(a.acima[0].pct) === 60 && a.acima[0].grupo === "Rações" && a.acima[0].max === 10, "60% num grupo de 10%");
    assert.strictEqual(a.acima[0].excesso, 125, "desconto a mais que o permitido: 150 - 10% de 250");
    a = M._dgAnalisar(venda([it("BANHO E TOSA", 100), it("DESCONTO", -30)]));
    assert.strictEqual(a.temAcima, false, "sem o grupo do banco, a descrição do item não define o grupo");
    a = M._dgAnalisar(venda([it("BANHO E TOSA", 100, "1", { grupo: "Serviços" }), it("DESCONTO", -30)]));
    assert.strictEqual(a.itens[0].grupo, "Serviços"); assert.strictEqual(a.temAcima, true, "grupo do banco: 30% > 20%");
    // O desconto logo abaixo de um item vale só para ele; no fim da venda (2+ itens) vale para todos, na mesma proporção.
    a = M._dgAnalisar(venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", -20), it("B", 100, "1", { grupo: "Serviços" })]));
    assert.deepStrictEqual(a.itens.map(i => i.pct), [20, 0]); assert.deepStrictEqual(a.acima.map(i => i.desc), ["A"]);
    a = M._dgAnalisar(venda([it("A", 300, "1", { grupo: "Rações" }), it("B", 100, "1", { grupo: "Serviços" }), it("DESCONTO", -40)]));
    assert.deepStrictEqual(a.itens.map(i => i.valor), [30, 10]); assert.deepStrictEqual(a.itens.map(i => i.pct), [10, 10]); assert.strictEqual(a.temAcima, false, "10% no limite de 10% é permitido");
    // Limite exato é permitido; passou do limite (depois de arredondar a 2 casas) não é.
    assert.strictEqual(M._dgAnalisar(venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", -10)])).temAcima, false);
    assert.strictEqual(M._dgAnalisar(venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", -10.5)])).temAcima, true);
    assert.strictEqual(M._dgAnalisar(venda([it("A", 1000, "1", { grupo: "Rações" }), it("DESCONTO", -100.04)])).temAcima, false, "10,004% conta como 10,00%");
    // Item cancelado e linha DESCONTO sem valor não contam; item fora dos grupos só tem limite se houver padraoPct.
    assert.strictEqual(M._dgAnalisar(venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", -50, "1", { cancelado: true })])).temAcima, false);
    assert.strictEqual(M._dgAnalisar(venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", null)])).temAcima, false);
    assert.strictEqual(M._dgAnalisar(venda([it("OUTRO", 100, "1", { grupo: "Outros" }), it("DESCONTO", -50)])).temAcima, false);
    M._dgConfigurar({ padraoPct: 5, grupos: [{ nome: "Rações", maxPct: 10 }] });
    a = M._dgAnalisar(venda([it("OUTRO", 100, "1", { grupo: "Outros" }), it("DESCONTO", -50)]));
    assert.ok(a.temAcima && a.acima[0].grupo === "Demais itens" && a.acima[0].max === 5);
    // Política inválida é descartada; a análise acompanha a política nova (cache por versão).
    M._dgConfigurar({ padraoPct: "abc", grupos: [{ nome: "", maxPct: 5 }, { nome: "B", maxPct: 150 }, null, "x"] }); assert.strictEqual(M._dgAtivo(), false);
    const v = venda([it("A", 100, "1", { grupo: "Rações" }), it("DESCONTO", -20)]);
    M._dgConfigurar({ grupos: [{ nome: "Rações", maxPct: 10 }] }); assert.strictEqual(M._dgAnalisar(v).temAcima, true);
    M._dgConfigurar({ grupos: [{ nome: "Rações", maxPct: 50 }] }); assert.strictEqual(M._dgAnalisar(v).temAcima, false);
    // Lista (mais recente primeiro), resumo por vendedor e texto da dica.
    M._dgConfigurar({ grupos: [{ nome: "Rações", maxPct: 10 }] });
    DADOS.vendas = [venda([it("RACAO PREMIUM 15 KG", 100, "1", { grupo: "Rações" }), it("DESCONTO", -30)], { hora: "09:00", vendedor: "B" }),
        venda([it("RACAO PREMIUM 15 KG", 100, "1", { grupo: "Rações" }), it("DESCONTO", -40)], { hora: "11:00", vendedor: "A" }), venda([it("RACAO", 100, "1", { grupo: "Rações" })], { hora: "12:00" })];
    const r = M._dgResumo();
    assert.strictEqual(r.vendas, 2); assert.strictEqual(M._dgContar(), 2); assert.strictEqual(r.lista[0].venda.hora, "11:00"); assert.strictEqual(r.excesso, 50);
    assert.deepStrictEqual(r.porVendedor.map(x => x.nome), ["A", "B"]);
    assert.ok(M._dgTip(r.lista[0].an).startsWith("Desconto acima do permitido\nRACAO PREMIUM 15 KG — grupo Rações: 40% de desconto (limite 10%)"));
});

test("gerador: itens sem grupo de produto geram aviso (auto-teste) quando há limites por grupo; sem limites, não há aviso", () => {
    const base = { nfce: [{ numero: "101", hora: "10:00:00", total: 100 }],
        alt: [{ pedido: "101", desc: "RACAO PREMIUM 15 KG", qtd: 10, total: 250, codigo: "00123" }, { pedido: "101", desc: "BRINQUEDO", qtd: 1, total: 30, codigo: "555" }] };
    const politica = { limitesDesconto: { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }] } };
    const codigos = d => ((d.autoteste && d.autoteste.achados) || []).map(a => a.codigo);
    // O código "555" não existe no cadastro: 1 de 2 itens fica sem grupo.
    let dir = montarPasta(politica, Object.assign({ estoque: [{ codigo: "123", grupo: "Rações" }] }, base));
    let d = dadosDoHtml(gerar(dir));
    const ach = d.autoteste.achados.find(a => a.codigo === "ITENS_SEM_GRUPO");
    assert.ok(ach && /1 de 2 item/.test(ach.msg), "avisa quantos itens ficaram sem grupo: " + JSON.stringify(ach));
    assert.ok(!/SQL_DESCONHECIDO/.test(lerSqlLog(dir)), "o gerador só usa consultas que o simulador conhece");
    // Banco sem a tabela de produtos: avisa também, dizendo o motivo.
    d = dadosDoHtml(gerar(montarPasta(politica, base)));
    const ach2 = d.autoteste.achados.find(a => a.codigo === "ITENS_SEM_GRUPO");
    assert.ok(ach2 && /tabela ESTOQUE não foi encontrada/.test(ach2.msg), "motivo: " + JSON.stringify(ach2));
    // Todos com grupo, ou sem limites configurados: nenhum aviso.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoque: [{ codigo: "123", grupo: "Rações" }, { codigo: "555", grupo: "Brinquedos" }] }, base))));
    assert.ok(!codigos(d).includes("ITENS_SEM_GRUPO"));
    d = dadosDoHtml(gerar(montarPasta({}, Object.assign({ estoque: [{ codigo: "123", grupo: "Rações" }] }, base))));
    assert.ok(!codigos(d).includes("ITENS_SEM_GRUPO"));
});

test("gerador: grupos de produto vêm do banco (lista e grupo de cada item); sem a tabela ou com falha, o relatório segue igual", () => {
    const base = { nfce: [{ numero: "101", hora: "10:00:00", total: 100 }],
        alt: [{ pedido: "101", desc: "RACAO PREMIUM 15 KG", qtd: 10, total: 250, codigo: "00123" }, { pedido: "101", desc: "DESCONTO", qtd: 1, total: -150 }, { pedido: "101", desc: "BRINQUEDO", qtd: 1, total: 30, codigo: "777" }] };
    const politica = { limitesDesconto: { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }] } };
    // Com a tabela de produtos: lista ordenada e sem repetição; grupo achado pelo código (sem zeros à esquerda); o código não vai ao relatório.
    let d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoque: [{ codigo: "123", grupo: "Rações" }, { codigo: "777", grupo: "Brinquedos" }, { codigo: "9", grupo: "Higiene e Beleza" }, { codigo: "10", grupo: "Rações" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Brinquedos", "Higiene e Beleza", "Rações"]);
    const itens = d.vendas[0].itensDetalhe;
    assert.strictEqual(itens[0].grupo, "Rações"); assert.strictEqual(itens.find(i => i.desc === "BRINQUEDO").grupo, "Brinquedos");
    assert.ok(!itens.some(i => "cod" in i), "o código do produto não vai ao relatório");
    assert.deepStrictEqual(d.limitesDesconto, { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }] });
    // Sem política: só a lista (o grupo de cada item não é consultado).
    d = dadosDoHtml(gerar(montarPasta({}, Object.assign({ estoque: [{ codigo: "123", grupo: "Rações" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Rações"]); assert.ok(!d.vendas[0].itensDetalhe.some(i => i.grupo));
    // Banco sem a tabela de produtos, ou que recusa a consulta: lista vazia e relatório normal.
    for (const extra of [{}, { estoque: [{ codigo: "123", grupo: "Rações" }], estoqueFalha: true }]) {
        d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({}, extra, base))));
        assert.deepStrictEqual(d.gruposProduto, []); assert.strictEqual(d.vendas.length, 1); assert.ok(!d.vendas[0].itensDetalhe.some(i => i.grupo));
    }
    // Acento em coluna sem charset (bytes) sai certo.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoque: [{ codigo: "123", grupo: "Ração Úmida" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Ração Úmida"]);
});

test("gerador: grupos de produto — outra coluna de grupo, código numérico com tabela de nomes e diagnóstico quando nada é encontrado", () => {
    const base = { nfce: [{ numero: "101", hora: "10:00:00", total: 100 }],
        alt: [{ pedido: "101", desc: "RACAO PREMIUM", qtd: 1, total: 250, codigo: "00123" }, { pedido: "101", desc: "BRINQUEDO", qtd: 1, total: 30, codigo: "555" }] };
    const politica = { limitesDesconto: { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }] } };
    // 1) Coluna com outro nome (FAMILIA): o gerador a reconhece pelo nome parecido.
    let d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "FAMILIA"],
        estoque: [{ codigo: "123", grupo: "Rações" }, { codigo: "555", grupo: "Brinquedos" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Brinquedos", "Rações"]); assert.strictEqual(d.gruposDiag, null, "sem diagnóstico quando há grupos");
    assert.ok(d.vendas[0].itensDetalhe.some(i => i.grupo === "Rações"), "grupo do item achado pela coluna FAMILIA");
    // 2) Coluna só com códigos (IDGRUPO) e tabela GRUPOS com os nomes: a lista e o grupo dos itens saem com os nomes.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "IDGRUPO"],
        estoque: [{ codigo: "123", grupo: "7" }, { codigo: "555", grupo: "8" }],
        tabelasExtras: { GRUPOS: { colunas: ["ID", "NOME"], linhas: [{ k: 7, n: "Rações" }, { k: 8, n: "Brinquedos" }] } } }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Brinquedos", "Rações"]);
    assert.ok(d.vendas[0].itensDetalhe.some(i => i.grupo === "Rações"), "o grupo do item vem pelo nome, não pelo código");
    // 3) Códigos sem tabela de nomes: a lista oferece "Grupo <código>" para escolher e o item usa o mesmo rótulo.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "IDGRUPO"],
        estoque: [{ codigo: "123", grupo: "7" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Grupo 7"]);
    assert.ok(d.vendas[0].itensDetalhe.some(i => i.grupo === "Grupo 7"), "o item usa o mesmo rótulo da lista");
    // 3b) Coluna fiscal com nome parecido (GRUPO_ICMS) não é grupo de produto.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "GRUPO_ICMS"],
        estoque: [{ codigo: "123", grupo: "18" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, []);
    // 4) Sem nenhuma coluna parecida com grupo: o diagnóstico diz isso.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO"], estoque: [{ codigo: "123", grupo: "Rações" }] }, base))));
    assert.deepStrictEqual(d.gruposProduto, []); assert.match(d.gruposDiag.motivo, /não tem coluna de grupo/);
});

test("gerador: grupos de produto — tabela de grupos achada sozinha quando ESTOQUE não tem coluna com nome de grupo", () => {
    // Banco real sem coluna "GRUPO" em ESTOQUE: a coluna de vínculo tem outro nome (CLASSIF) e os nomes ficam na tabela GRUPOS.
    const base = { nfce: [{ numero: "101", hora: "10:00:00", total: 100 }],
        alt: [{ pedido: "101", desc: "RACAO PREMIUM", qtd: 1, total: 250, codigo: "123" }, { pedido: "101", desc: "BRINQUEDO", qtd: 1, total: 30, codigo: "555" }] };
    const politica = { limitesDesconto: { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }] } };
    let d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "CLASSIF"],
        estoque: [{ codigo: "123", grupo: "07" }, { codigo: "555", grupo: "8" }],
        tabelasExtras: { GRUPOS: { colunas: ["CODIGO", "NOME"], linhas: [{ k: 7, n: "Rações" }, { k: 8, n: "Brinquedos" }, { k: 9, n: "Sem uso" }] } } }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Brinquedos", "Rações"]);
    assert.strictEqual(d.gruposDiag, null, "sem diagnóstico quando os grupos foram achados");
    assert.match(d.gruposFonte, /tabela GRUPOS .*coluna CLASSIF/, "a janela informa de onde saem os grupos");
    assert.ok(d.vendas[0].itensDetalhe.some(i => i.grupo === "Rações"), "o grupo do item vem pelo nome, ligado pela coluna CLASSIF");
    // Banco em que ESTOQUE guarda o NOME do grupo (coluna NOME) e a tabela GRUPO não tem código: a ligação é pelo próprio nome.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "NOME"],
        estoque: [{ codigo: "123", grupo: "RAÇÕES" }, { codigo: "555", grupo: "Brinquedos" }],
        tabelasExtras: { GRUPO: { colunas: ["FOTO", "DESTINO", "REGISTRO", "NOME"], linhas: [{ k: 1, n: "Rações" }, { k: 2, n: "Brinquedos" }] } } }, base))));
    assert.deepStrictEqual(d.gruposProduto, ["Brinquedos", "Rações"]);
    assert.match(d.gruposFonte, /tabela GRUPO .*coluna NOME/);
    assert.ok(d.vendas[0].itensDetalhe.some(i => i.grupo === "Rações"), "o grupo do item vem pelo nome (maiúsculas não diferenciam)");
    // Tabela de grupos que não casa com nenhuma coluna de ESTOQUE (valores de outro tipo de código): não vira grupo e o diagnóstico mostra tudo.
    d = dadosDoHtml(gerar(montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "CLASSIF"],
        estoque: [{ codigo: "123", grupo: "AAA" }],
        tabelasExtras: { GRUPOS: { colunas: ["CODIGO", "NOME"], linhas: [{ k: 7, n: "Rações" }] } } }, base))));
    assert.deepStrictEqual(d.gruposProduto, []);
    assert.deepStrictEqual(d.gruposDiag.colunasEstoque, ["CODIGO", "DESCRICAO", "CLASSIF"]);
    assert.ok(d.gruposDiag.todasTabelas.includes("GRUPOS") && d.gruposDiag.todasTabelas.includes("ESTOQUE"));
    assert.deepStrictEqual(d.gruposDiag.candidatas, [{ tabela: "GRUPOS", colunas: ["CODIGO", "NOME"] }]);
    assert.match(d.gruposDiag.motivo, /nenhuma tabela de grupos foi ligada/);
    // Segunda geração na mesma pasta: o resultado vem de grupos-descoberta.json (sem varrer ESTOQUE de novo) e é o mesmo.
    const dirC = montarPasta(politica, Object.assign({ estoqueColunas: ["CODIGO", "DESCRICAO", "CLASSIF"],
        estoque: [{ codigo: "123", grupo: "07" }, { codigo: "555", grupo: "8" }],
        tabelasExtras: { GRUPOS: { colunas: ["CODIGO", "NOME"], linhas: [{ k: 7, n: "Rações" }, { k: 8, n: "Brinquedos" }] } } }, base));
    const d1 = dadosDoHtml(gerar(dirC));
    const arq = path.join(dirC, "grupos-descoberta.json");
    assert.ok(fs.existsSync(arq), "o resultado da procura fica em grupos-descoberta.json");
    const cache = JSON.parse(fs.readFileSync(arq, "utf8"));
    assert.deepStrictEqual(cache.achado, { campo: "CLASSIF", tabela: "GRUPOS", chave: "CODIGO", nome: "NOME" });
    const d2 = dadosDoHtml(gerar(dirC));
    assert.deepStrictEqual(d2.gruposProduto, d1.gruposProduto); assert.strictEqual(d2.gruposFonte, d1.gruposFonte);
    // Cache com nome de tabela inseguro é ignorado (e refeito), sem derrubar a geração.
    fs.writeFileSync(arq, JSON.stringify({ em: Date.now(), assinatura: "CLASSIF,CODIGO,DESCRICAO", achado: { campo: "CLASSIF", tabela: "GRUPOS; drop table X", chave: "CODIGO", nome: "NOME" } }));
    assert.deepStrictEqual(dadosDoHtml(gerar(dirC)).gruposProduto, ["Brinquedos", "Rações"]);
});

test("período: a lista ordena pelo dia (mais recente primeiro) e só depois pela hora", () => {
    const fs2 = require("node:fs"), path2 = require("node:path");
    const fonte = fs2.readFileSync(path2.join(__dirname, "..", "gerar-relatorio-html.js"), "utf8");
    const corpo = /const _ordemDaLista = (\(a, b\) => \{[\s\S]*?\});\r?\n/.exec(fonte)[1];
    const linhas = [{ _dtKey: "2026-12-22", hora: "18:00:00" }, { _dtKey: "2026-12-23", hora: "08:00:00" }, { _dtKey: "2026-12-23", hora: "09:00:00" }];
    linhas.sort(new Function("return " + corpo)());
    assert.deepStrictEqual(linhas.map(l => l._dtKey.slice(8) + " " + l.hora.slice(0, 2)), ["23 09", "23 08", "22 18"]);
});

test("gerador: venda convertida mantém a hora da gerencial (vínculo do banco e hora já fixada)", () => {
    // Horários no começo do dia: nunca ficam no futuro, seja qual for a hora do teste.
    const dir = montarPasta({ janelaCorrecaoHoraMin: 5 }, {
        nfce: [
            { numero: "400", hora: "00:00:01", modelo: 99, total: 10, canc: "T" },
            { numero: "126000", hora: horaHaMin(1), modelo: 65, total: 10, gerencial: "400" },
            { numero: "401", hora: "00:00:30", modelo: 99, total: 20, canc: "T" },
            { numero: "126001", hora: horaHaMin(1), modelo: 65, total: 20, gerencial: "401" },
            { numero: "126002", hora: horaHaMin(1), modelo: 65, total: 30 }
        ]
    });
    // A gerencial 401 já tinha a hora corrigida pelo sistema: a corrigida é a que vale.
    fs.writeFileSync(path.join(dir, "hora-fixada-cache.json"), JSON.stringify({ [hojeISO() + "|401"]: { tipo: "gerencial", hora: "00:05" } }));
    const dados = JSON.parse(gerar(dir).match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const hora = n => String((dados.vendas.find(v => String(v.numero).replace(/^0+/, "") === n) || {}).hora || "").substring(0, 5);
    assert.strictEqual(hora("126000"), "00:00", "hora da gerencial, não a da conversão");
    assert.strictEqual(hora("126001"), "00:05", "hora fixada da gerencial");
    const ordem = dados.vendas.map(v => String(v.hora));
    assert.deepStrictEqual(ordem, [...ordem].sort().reverse(), "lista ordenada pela hora exibida");
    const cache = JSON.parse(fs.readFileSync(path.join(dir, "hora-fixada-cache.json"), "utf8"));
    assert.ok(cache[hojeISO() + "|126000"], "a venda convertida continua registrada no cache de hora");
    assert.notStrictEqual(hora("126002"), "", "nota sem gerencial de origem mantém a própria hora");
});

test("gerador: gerencial de mesmo valor perto da hora da venda convertida continua na lista", () => {
    const dir = montarPasta({ janelaCorrecaoHoraMin: 5 }, {
        nfce: [
            { numero: "500", hora: "00:00:20", modelo: 99, total: 50, canc: "T", vendedor: "VENDEDOR A" },
            { numero: "127000", hora: "00:30:00", modelo: 65, total: 50, gerencial: "500", vendedor: "VENDEDOR A" },
            { numero: "501", hora: "00:00:10", modelo: 99, total: 50, vendedor: "VENDEDOR A" }
        ]
    });
    const dados = JSON.parse(gerar(dir).match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const numeros = dados.vendas.map(v => String(v.numero).replace(/^0+/, "")).sort();
    assert.deepStrictEqual(numeros, ["127000", "501"]);
    assert.ok(Math.abs(dados.totaisDia.geral - 100) < 0.001);
    assert.ok(!dados.autoteste.achados.some(a => a.codigo === "POSSIVEL_DUPLICIDADE"));
});
