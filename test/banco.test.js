"use strict";
// Testes da escolha do banco pela atividade mais recente (escolher-banco.js e a integração no servidor).
// O Firebird é simulado (test/mock-firebird): nada é gravado e nenhum banco real é aberto.
// Uso: npm test (todos os arquivos) ou node --test test/banco.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { RAIZ_PROJETO, montarPasta, iniciarServidor, esperar, lerSqlLog } = require("./apoio");

const eb = require(path.join(RAIZ_PROJETO, "escolher-banco.js"));
const DIA = 86400000;
const hoje = Date.now();

// Validador simulado: cada combo traz os dias sem atividade (ou um resultado pronto).
const validadorPor = (mapa, chamadas) => async (host, caminho) => {
    if (chamadas) chamadas.push(host + ":" + caminho);
    const r = mapa[host + ":" + caminho];
    if (r instanceof Error) throw r;
    if (typeof r === "function") return r();
    return r;
};
const aberto = dias => ({ ok: true, frescor: dias === null ? 0 : hoje - dias * DIA });
const combos = (...nomes) => nomes.map(n => ({ host: "127.0.0.1", caminho: n }));

test("banco: três bancos que abrem (47, 40 e 0 dias parados) — vale o de atividade mais recente, com registro no log", async () => {
    const linhas = [];
    const r = await eb.melhorQueAbre(combos("a", "b", "c"), validadorPor({ "127.0.0.1:a": aberto(47), "127.0.0.1:b": aberto(40), "127.0.0.1:c": aberto(0) }), { log: m => linhas.push(m) });
    assert.strictEqual(r.combo.caminho, "c");
    assert.strictEqual(r.trocou, true);
    assert.strictEqual(r.candidatos.length, 3);
    assert.ok(linhas.some(l => /Banco 127\.0\.0\.1:a — última atividade registrada em \d\d\/\d\d\/\d{4}\./.test(l)), "data de cada banco no log");
    assert.ok(linhas.some(l => /Entre 3 bancos que abrem, vale 127\.0\.0\.1:c \(dados mais recentes: /.test(l)), "escolha no log");
});

test("banco: tolerância — diferença de exatamente 2 dias mantém o primeiro, de 3 dias troca, e a tolerância é configurável", async () => {
    const dois = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": { ok: true, frescor: hoje - 2 * DIA }, "127.0.0.1:b": { ok: true, frescor: hoje } }));
    assert.strictEqual(dois.combo.caminho, "a", "2 dias de diferença: empate, vale o primeiro");
    const tres = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": aberto(3), "127.0.0.1:b": aberto(0) }));
    assert.strictEqual(tres.combo.caminho, "b", "3 dias de diferença: troca");
    const folgada = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": aberto(3), "127.0.0.1:b": aberto(0) }), { toleranciaMs: 7 * DIA });
    assert.strictEqual(folgada.combo.caminho, "a", "tolerância de 7 dias: o primeiro continua");
    const zero = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": aberto(1), "127.0.0.1:b": aberto(0) }), { toleranciaMs: 0 });
    assert.strictEqual(zero.combo.caminho, "b", "tolerância 0: qualquer diferença troca");
    // O mais novo que não passa da tolerância não vence o primeiro nem "empurra" a escolha para o meio.
    const meio = await eb.melhorQueAbre(combos("a", "b", "c"), validadorPor({ "127.0.0.1:a": aberto(5), "127.0.0.1:b": aberto(4), "127.0.0.1:c": aberto(0) }));
    assert.strictEqual(meio.combo.caminho, "c");
});

test("banco: sem como comparar (frescor 0, ausente, NaN ou negativo no primeiro que abre) — a validação roda uma só vez e vale o primeiro", async () => {
    for (const frescor of [0, undefined, NaN, -5, "texto"]) {
        const chamadas = [];
        const r = await eb.melhorQueAbre(combos("a", "b", "c"), validadorPor({ "127.0.0.1:a": { ok: true, frescor }, "127.0.0.1:b": aberto(0), "127.0.0.1:c": aberto(0) }, chamadas));
        assert.strictEqual(r.combo.caminho, "a", "frescor " + String(frescor));
        assert.deepStrictEqual(chamadas, ["127.0.0.1:a"], "uma só validação com frescor " + String(frescor));
        assert.strictEqual(r.trocou, false);
    }
    // O primeiro tem data e o segundo não: o segundo recebe 0 e nunca vence quem tem data.
    const r = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": aberto(30), "127.0.0.1:b": aberto(null) }));
    assert.strictEqual(r.combo.caminho, "a");
});

test("banco: falha de senha, servidor inacessível e exceção são puladas e voltam nas falhas; o servidor inacessível não é testado de novo", async () => {
    const chamadas = [];
    const lista = [{ host: "10.0.0.9", caminho: "x" }, { host: "10.0.0.9", caminho: "y" }, { host: "127.0.0.1", caminho: "senha" }, { host: "127.0.0.1", caminho: "erro" }, { host: "127.0.0.1", caminho: "bom" }];
    const r = await eb.melhorQueAbre(lista, validadorPor({
        "10.0.0.9:x": { ok: false, motivo: "ECONNREFUSED", inacessivel: true }, "10.0.0.9:y": aberto(0),
        "127.0.0.1:senha": { ok: false, motivo: "senha incorreta", auth: true }, "127.0.0.1:erro": new Error("explodiu"), "127.0.0.1:bom": aberto(1)
    }, chamadas));
    assert.strictEqual(r.combo.caminho, "bom");
    assert.deepStrictEqual(chamadas, ["10.0.0.9:x", "127.0.0.1:senha", "127.0.0.1:erro", "127.0.0.1:bom"], "10.0.0.9:y nunca é tentado");
    assert.deepStrictEqual(r.falhas.map(f => [f.caminho, f.auth, f.inacessivel]), [["x", false, true], ["senha", true, false], ["erro", false, false]]);
    assert.match(r.falhas[2].motivo, /explodiu/);
});

test("banco: nenhum abre devolve combo nulo; lista vazia, nula ou com itens inválidos não quebra", async () => {
    const r = await eb.melhorQueAbre(combos("a", "b"), validadorPor({ "127.0.0.1:a": { ok: false, motivo: "x" }, "127.0.0.1:b": { ok: false, motivo: "y" } }));
    assert.strictEqual(r.combo, null); assert.strictEqual(r.falhas.length, 2); assert.deepStrictEqual(r.candidatos, []);
    for (const entrada of [[], null, undefined, [null, undefined]]) {
        const v = await eb.melhorQueAbre(entrada, validadorPor({}));
        assert.strictEqual(v.combo, null);
    }
    // Resposta nula do validador também é falha, nunca erro fatal.
    const n = await eb.melhorQueAbre(combos("a"), async () => null);
    assert.strictEqual(n.combo, null); assert.strictEqual(n.falhas.length, 1);
});

test("banco: limites — no máximo 10 bancos que abrem e o tempo extra depois do primeiro", async () => {
    const chamadas = [];
    const muitos = Array.from({ length: 15 }, (_, i) => "b" + i);
    const mapa = {}; muitos.forEach((n, i) => { mapa["127.0.0.1:" + n] = aberto(i); });
    const r = await eb.melhorQueAbre(combos(...muitos), validadorPor(mapa, chamadas));
    assert.strictEqual(chamadas.length, 10, "para no 10º banco que abre");
    assert.strictEqual(r.candidatos.length, 10);
    assert.strictEqual(r.combo.caminho, "b0", "o primeiro é o mais recente");
    const c2 = [];
    const lentos = {}; ["a", "b", "c"].forEach(n => { lentos["127.0.0.1:" + n] = async () => { await esperar(60); return aberto(0); }; });
    const r2 = await eb.melhorQueAbre(combos("a", "b", "c"), validadorPor(lentos, c2), { extraMs: 40 });
    assert.ok(c2.length < 3 && c2.length >= 2, "o tempo extra de 40 ms corta a busca: " + c2.join(","));
    assert.ok(r2.combo);
    // Prazo total esgotado.
    const c3 = [];
    await eb.melhorQueAbre(combos("a", "b", "c"), validadorPor({ "127.0.0.1:a": async () => { await esperar(60); return { ok: false, motivo: "x" }; }, "127.0.0.1:b": aberto(0), "127.0.0.1:c": aberto(0) }, c3), { prazoMs: 30 });
    assert.deepStrictEqual(c3, ["127.0.0.1:a"], "passou do prazo: não testa os demais");
});

// Banco de mentira para o lerFrescor: esquema = { TABELA: [[coluna, tipo]] } e datas = { "TABELA.COLUNA": Date | null }.
const bancoDeMentira = (esquema, datas, extra) => {
    const sqls = [];
    const consultar = async sql => {
        sqls.push(sql);
        if (extra && extra.falhar) throw new Error("falha de leitura");
        if (/AS TP FROM RDB\$RELATION_FIELDS/i.test(sql)) {
            const todas = /COALESCE\(r\.RDB\$SYSTEM_FLAG/.test(sql);
            const lista = /IN \(([^)]*)\)/.exec(sql);
            const pedidas = lista ? lista[1].split(",").map(x => x.replace(/'/g, "").trim()) : null;
            const linhas = [];
            for (const [t, cols] of Object.entries(esquema)) {
                if (!todas && !(pedidas && pedidas.includes(t))) continue;
                for (const [c, tp] of cols) linhas.push({ T: t + "   ", C: c + "  ", TP: tp });
            }
            return linhas;
        }
        const m = /^SELECT MAX\("([^"]+)"\) AS M FROM "([^"]+)" WHERE "\1" <= CURRENT_DATE \+ 2$/.exec(sql);
        if (m) { const v = datas[m[2] + "." + m[1]]; return [{ M: v === undefined ? null : v }]; }
        throw new Error("consulta inesperada: " + sql);
    };
    return { consultar, sqls };
};
const dataDe = dias => new Date(hoje - dias * DIA);

test("banco: lerFrescor com o esquema do PDV (NFCE.DATA) e com outros esquemas, em português e inglês, com e sem acento", async () => {
    // 1) Esquema do PDV: a data da própria venda (DATA) vale, mesmo sem trecho "venda" no nome; vencimento e coluna numérica são ignorados.
    let b = bancoDeMentira({ NFCE: [["NUMERONF", 37], ["TOTAL", 8], ["DATA", 12], ["VENCIMENTO", 12], ["ALTERADO", 8]], PAGAMENT: [["DATA", 12]] }, { "NFCE.DATA": dataDe(3), "NFCE.VENCIMENTO": new Date(hoje + 400 * DIA) });
    let r = await eb.lerFrescor(b.consultar);
    assert.strictEqual(r.coluna, "NFCE.DATA"); assert.strictEqual(r.frescor, dataDe(3).getTime());
    assert.ok(b.sqls.every(s => /^SELECT /.test(s)), "só SELECT");
    assert.ok(b.sqls.filter(s => /MAX\(/.test(s)).every(s => /<= CURRENT_DATE \+ 2$/.test(s)), "ignora datas no futuro distante");
    assert.ok(!b.sqls.some(s => /VENCIMENTO/.test(s.replace(/WHERE rf\..*$/, ""))), "a coluna de vencimento nunca é consultada");
    // 2) Duas colunas de prioridades diferentes: vale a maior data entre as duas melhores.
    b = bancoDeMentira({ NFCE: [["DT_ULTIMA_VENDA", 35], ["DT_ALTERACAO", 35], ["DT_CADASTRO", 35]] }, { "NFCE.DT_ULTIMA_VENDA": dataDe(10), "NFCE.DT_ALTERACAO": dataDe(2), "NFCE.DT_CADASTRO": dataDe(0) });
    r = await eb.lerFrescor(b.consultar);
    assert.strictEqual(r.frescor, dataDe(2).getTime()); assert.strictEqual(r.coluna, "NFCE.DT_ALTERACAO");
    assert.ok(!b.sqls.some(s => /DT_CADASTRO"/.test(s)), "prioridade 3 (cadastro) só entra sem nada melhor");
    // 3) Tabela desconhecida, pelo catálogo (nomes em português com acento e em inglês).
    for (const [tabela, cols, colunaData] of [
        ["MOVIMENTO_LOJA", [["NUMERO", 37], ["TOTAL", 8], ["VALOR", 8], ["VENDEDOR", 37], ["CAIXA", 37], ["DT_VENDA", 35], ["DT_VENC", 12], ["DT_ALTERADO", 8]], "DT_VENDA"],
        ["SALES", [["ORDER_NO", 37], ["AMOUNT", 8], ["PRICE", 8], ["SELLER", 37], ["PAYMENT", 37], ["SALE_DATE", 12], ["BIRTH_DATE", 12], ["LAST_UPDATE", 35]], "SALE_DATE"],
        ["Saídas", [["NÚMERO", 37], ["TOTAL", 8], ["VALOR", 8], ["VENDEDOR", 37], ["Data da Saída", 12]], "Data da Saída"]
    ]) {
        b = bancoDeMentira({ [tabela]: cols, CLIENTES: [["NOME", 37], ["DATA_NASC", 12]] }, { [tabela + "." + colunaData]: dataDe(4) });
        r = await eb.lerFrescor(b.consultar);
        assert.strictEqual(r.coluna, tabela + "." + colunaData, "esquema " + tabela);
        assert.strictEqual(r.frescor, dataDe(4).getTime());
    }
});

test("banco: lerFrescor devolve 0, sem lançar erro, quando não há como saber", async () => {
    const casos = {
        "sem coluna de data": bancoDeMentira({ NFCE: [["TOTAL", 8], ["DATA", 8]] }, {}),
        "só coluna de vencimento": bancoDeMentira({ NFCE: [["VENCIMENTO", 12]] }, { "NFCE.VENCIMENTO": dataDe(0) }),
        "tabela vazia (MAX nulo)": bancoDeMentira({ NFCE: [["DATA", 12]] }, {}),
        "tabela desconhecida e sem parecidas": bancoDeMentira({ CLIENTES: [["NOME", 37], ["DATA", 12]] }, { "CLIENTES.DATA": dataDe(0) }),
        "data antes de 1990": bancoDeMentira({ NFCE: [["DATA", 12]] }, { "NFCE.DATA": new Date(Date.UTC(1980, 0, 1)) }),
        "falha de leitura": bancoDeMentira({ NFCE: [["DATA", 12]] }, {}, { falhar: true }),
        "banco vazio": bancoDeMentira({}, {})
    };
    for (const [nome, b] of Object.entries(casos)) {
        const r = await eb.lerFrescor(b.consultar);
        assert.strictEqual(r.frescor, 0, nome);
        assert.ok(b.sqls.every(s => /^SELECT /.test(s)), nome + ": só SELECT");
    }
    // Consulta que lança de forma síncrona, que nunca responde (prazo) e entrada inválida.
    assert.strictEqual((await eb.lerFrescor(() => { throw new Error("x"); })).frescor, 0);
    const t0 = Date.now();
    assert.strictEqual((await eb.lerFrescor(() => new Promise(() => {}), { prazoConsultaMs: 40 })).frescor, 0);
    assert.ok(Date.now() - t0 < 2000, "o prazo corta a espera");
    assert.strictEqual((await eb.lerFrescor(null)).frescor, 0);
    assert.strictEqual((await eb.lerFrescor(undefined, null)).frescor, 0);
});

test("banco: colunaFrescor (escolhida à mão) tem preferência e só aceita nomes simples; o nome das colunas vai sempre entre aspas", async () => {
    const esquema = { NFCE: [["DATA", 12], ["DT_ALTERACAO", 12]], OUTRA: [["DATA_MOV", 12], ["TOTAL", 8]] };
    let b = bancoDeMentira(esquema, { "NFCE.DATA": dataDe(9), "NFCE.DT_ALTERACAO": dataDe(1) });
    let r = await eb.lerFrescor(b.consultar, { colunaFrescor: "NFCE.DATA" });
    assert.strictEqual(r.coluna, "NFCE.DATA"); assert.strictEqual(r.frescor, dataDe(9).getTime(), "só a coluna escolhida é medida");
    assert.strictEqual(b.sqls.filter(s => /MAX\(/.test(s)).length, 1);
    r = await eb.lerFrescor(bancoDeMentira(esquema, { "NFCE.DATA": dataDe(9), "NFCE.DT_ALTERACAO": dataDe(1) }).consultar, { colunaFrescor: "dt_alteracao" });
    assert.strictEqual(r.coluna, "NFCE.DT_ALTERACAO", "só o nome da coluna também vale (sem diferenciar maiúsculas)");
    b = bancoDeMentira(esquema, { "OUTRA.DATA_MOV": dataDe(2), "NFCE.DATA": dataDe(9) });
    r = await eb.lerFrescor(b.consultar, { colunaFrescor: "OUTRA.DATA_MOV" });
    assert.strictEqual(r.coluna, "OUTRA.DATA_MOV", "tabela escolhida à mão fora da lista conhecida");
    // Nome com aspas, ponto e vírgula ou espaços é ignorado (nunca entra na consulta): vale a descoberta automática.
    b = bancoDeMentira(esquema, { "NFCE.DATA": dataDe(9), "NFCE.DT_ALTERACAO": dataDe(1) });
    r = await eb.lerFrescor(b.consultar, { colunaFrescor: 'DATA"; DROP TABLE NFCE; --' });
    assert.strictEqual(r.coluna, "NFCE.DT_ALTERACAO");
    assert.ok(b.sqls.every(s => !/DROP/i.test(s)));
    assert.deepStrictEqual(eb.lerColunaManual("nfce.data"), { tabela: "NFCE", coluna: "DATA" });
    assert.deepStrictEqual(eb.lerColunaManual("a b"), { tabela: "", coluna: "" });
    // Aspas dentro do nome vindo do catálogo são dobradas.
    b = bancoDeMentira({ NFCE: [['DT"VENDA', 12]] }, { 'NFCE.DT"VENDA': dataDe(1) });
    await eb.lerFrescor(b.consultar);
    assert.ok(b.sqls.some(s => s.includes('MAX("DT""VENDA")')), "aspas escapadas");
});

// ── Integração com o servidor (Firebird simulado) ──────────────────────────────────────────────────
// Os locais conhecidos do banco vêm de ProgramFiles(x86), ProgramFiles e ProgramData: aqui apontam para pastas de teste.
const montarBancosLocais = () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "bancos-teste-"));
    const env = { "ProgramFiles(x86)": path.join(raiz, "a"), ProgramFiles: path.join(raiz, "b"), ProgramData: path.join(raiz, "c") };
    env.ProgramW6432 = env.ProgramFiles;   // ao abrir um processo de 64 bits, o Windows copia esta variável para ProgramFiles
    const antigo = env["ProgramFiles(x86)"] + "\\SmallSoft\\Small Commerce\\SMALL.FDB", novo = env.ProgramFiles + "\\SmallSoft\\Small Commerce\\SMALL.FDB";
    for (const f of [antigo, novo]) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ""); }
    return { raiz, env, antigo, novo };
};
const esperarLog = async (dir, regex, ms) => {
    const fim = Date.now() + (ms || 20000);
    while (Date.now() < fim) {
        let t = ""; try { t = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { /* ainda sem log */ }
        if (regex.test(t)) return t;
        await esperar(150);
    }
    return (() => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } })();
};

test("servidor: com dois bancos que abrem, adota o de atividade mais recente (a cópia parada vem primeiro na ordem de preferência)", { timeout: 90000 }, async () => {
    const b = montarBancosLocais();
    const dir = montarPasta({ fdbPath: "" }, { bancos: { [b.antigo]: { diasParado: 47 }, [b.novo]: { diasParado: 0 } } });
    const srv = await iniciarServidor(dir, b.env);
    try {
        const log = await esperarLog(dir, /Banco configurado: /);
        assert.ok(log.includes("Banco configurado: 127.0.0.1:" + b.novo), "adotou o banco mais recente:\n" + log.slice(-1500));
        assert.match(log, /Banco escolhido pela atividade mais recente: 127\.0\.0\.1:/);
        assert.match(log, /Entre 2 bancos que abrem, vale /);
        assert.match(log, /última atividade registrada em \d\d\/\d\d\/\d{4} \(coluna NFCE\.DATA\)/, "a coluna medida aparece no log");
        const sql = lerSqlLog(dir);
        assert.ok(!/TX_ESCRITA|UPDATE|INSERT|DELETE/.test(sql), "nenhuma escrita no banco:\n" + sql);
        assert.ok(/FRESCOR NFCE\.DATA/.test(sql) && !/FRESCOR NFCE\.VENCIMENTO/.test(sql), "mediu a data da venda e nunca o vencimento");
        // Rota da página de seleção: data de cada banco, o mais recente marcado, e recusa fora do computador do servidor.
        const r = await (await fetch(srv.base + "/api/fdb-atividade")).json();
        assert.strictEqual(r.ok, true);
        const porCaminho = Object.fromEntries(r.bancos.map(x => [x.caminho, x]));
        assert.strictEqual(porCaminho[b.novo].maisRecente, true); assert.ok(!porCaminho[b.antigo].maisRecente);
        assert.match(porCaminho[b.novo].frescorTexto, /^\d\d\/\d\d\/\d{4}$/);
        assert.strictEqual(r.atual.caminho, b.novo);
        assert.strictEqual((await fetch(srv.base + "/api/fdb-atividade", { headers: { "X-Forwarded-For": "203.0.113.5" } })).status, 403);
        assert.strictEqual(r.aviso, "", "o banco em uso é o mais recente: sem aviso");
        // Escolhendo à mão a cópia parada, a página de seleção avisa que há dados mais recentes em outro banco (o resultado guardado é refeito).
        const salvar = await (await fetch(srv.base + "/api/salvar-fdb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caminho: b.antigo }) })).json();
        assert.strictEqual(salvar.ok, true, JSON.stringify(salvar));
        const r2 = await (await fetch(srv.base + "/api/fdb-atividade")).json();
        assert.strictEqual(r2.atual.caminho, b.antigo);
        assert.match(r2.aviso, /última atividade em \d\d\/\d\d\/\d{4}, mas .* tem dados mais recentes \(\d\d\/\d\d\/\d{4}\)/);
    } finally { srv.parar(); fs.rmSync(b.raiz, { recursive: true, force: true }); }
});

test("servidor: sem datas nos bancos, ou dentro da tolerância, continua com o primeiro que abre; toleranciaFrescorDias é respeitada", { timeout: 120000 }, async () => {
    const rodar = async (config, estadoBancos) => {
        const b = montarBancosLocais();
        const dir = montarPasta(Object.assign({ fdbPath: "" }, config), { bancos: estadoBancos(b) });
        const srv = await iniciarServidor(dir, b.env);
        try { const log = await esperarLog(dir, /Banco configurado: /); return { log, b, dir }; }
        finally { srv.parar(); fs.rmSync(b.raiz, { recursive: true, force: true }); }
    };
    // Sem nenhuma data (bancos sem colunas de data): vale o primeiro e o segundo nem é aberto.
    let r = await rodar({}, () => ({}));
    assert.ok(r.log.includes("Banco configurado: 127.0.0.1:" + r.b.antigo), "sem datas: o primeiro");
    assert.doesNotMatch(r.log, /Banco escolhido pela atividade/);
    // Diferença de 3 dias com tolerância de 5 dias (config.json): o primeiro continua.
    r = await rodar({ toleranciaFrescorDias: 5 }, b => ({ [b.antigo]: { diasParado: 3 }, [b.novo]: { diasParado: 0 } }));
    assert.ok(r.log.includes("Banco configurado: 127.0.0.1:" + r.b.antigo), "dentro da tolerância configurada");
    // Valor inválido de tolerância volta ao padrão de 2 dias: 3 dias de diferença troca.
    r = await rodar({ toleranciaFrescorDias: "abc" }, b => ({ [b.antigo]: { diasParado: 3 }, [b.novo]: { diasParado: 0 } }));
    assert.ok(r.log.includes("Banco configurado: 127.0.0.1:" + r.b.novo), "tolerância inválida: padrão de 2 dias");
});
