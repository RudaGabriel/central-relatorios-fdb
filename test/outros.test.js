"use strict";
// Testes transversais: padrão de fábrica (arquivos criados pelo sistema), bloqueio de escrita no banco,
// arquivos do Windows, conversões gerencial → NFC-e com o logo dos painéis e ausência de
// emojis (auxiliares em test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/outros.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { RAIZ_PROJETO, montarPasta, gerar, iniciarServidor } = require("./apoio");

test("padrão de fábrica: arquivos criados pelo sistema fora do repositório e gerador funcionando sem config.json", t => {
    // config.json (e as cópias dele), relatorio.log, caches, preferências, ícones, fotos, a chave do PIN e as
    // sessões de administrador são criados pelo próprio sistema na pasta de instalação: guardam dados da loja (nome, banco,
    // IP, senha do Firebird) e nunca vêm no repositório. Assim, copiar uma versão nova por cima
    // da pasta não apaga as configurações da loja.
    const criados = ["config.json", "config.json.bak", "config.json.corrompido", "relatorio.log", "hora-fixada-cache.json", "preferencias-aparelhos.json",
        "favicon.png", "logo-painel.png", "pin-segredo.key", "pin-sessoes.json", "fotos-vendedores/", "autoteste-estado.json", "grupos-descoberta.json",
        "atualizacao-estado.json", "atualizacao/"];
    const ignorados = fs.readFileSync(path.join(RAIZ_PROJETO, ".gitignore"), "utf8").split(/\r?\n/).map(l => l.trim());
    for (const f of criados) assert.ok(ignorados.includes(f), f + " deveria estar no .gitignore");
    const g = spawnSync("git", ["ls-files", "--", ...criados.map(f => f.replace(/\/$/, ""))], { cwd: RAIZ_PROJETO, encoding: "utf8", timeout: 15000 });
    if (g.error || g.status !== 0) {
        t.diagnostic("git indisponível ou pasta fora do repositório: arquivos versionados não conferidos.");
    } else {
        assert.strictEqual(g.stdout.trim(), "", "arquivos criados pelo sistema estão versionados:\n" + g.stdout);
    }
    // Primeira execução: sem config.json (nem hora-fixada-cache.json), o gerador usa os padrões.
    const dir = montarPasta();
    fs.unlinkSync(path.join(dir, "config.json"));
    const html = gerar(dir);
    assert.ok(html.includes("const proibidosPadrao=[];"), "a lista padrão de proibidos deveria vir vazia");
    assert.ok(!fs.existsSync(path.join(dir, "config.json")), "o gerador não cria o config.json (só o servidor grava)");
});

test("somente leitura: servidor e gerador bloqueiam qualquer comando de escrita e usam transação read-only", async () => {
    const extrair = (arq, recuo) => {
        const src = fs.readFileSync(path.join(RAIZ_PROJETO, arq), "utf8");
        const i = src.indexOf("var _somenteLeitura = function"), j = src.indexOf("// =====", i + 50);
        assert.ok(i > 0 && j > i, "_somenteLeitura ausente em " + arq);
        return { txt: recuo ? src.slice(i, j).replace(/^ {4}/gm, "") : src.slice(i, j), fn: new Function("require", src.slice(i, j) + "; return _somenteLeitura;") };
    };
    const srv = extrair("servidor-relatorio.js", false), ger = extrair("gerar-relatorio-html.js", true);
    assert.strictEqual(srv.txt.trim(), ger.txt.trim(), "o bloco _somenteLeitura deve ser idêntico nos dois arquivos");
    for (const { fn } of [srv, ger]) {
        const txs = [], enviados = [];
        const tx = { query(sql, p, cb) { enviados.push(sql); cb(null, []); }, execute(sql, p, cb) { enviados.push(sql); cb(null, []); }, rollback(c) { if (c) c(); }, commit(c) { if (c) c(); } };
        const FB = { ISOLATION_READ_COMMITTED: [15, 18], attach(o, cb) { cb(null, { connection: { startTransaction(op, cb2) { txs.push(op); cb2(null, Object.assign({}, tx)); } }, query() { throw new Error("db.query original não pode ser usado"); } }); } };
        const req = m => m === "node-firebird/package.json" ? { version: "1.1.10" } : require(m);
        const RO = fn(req)(FB);
        const db = await new Promise(r => RO.attach({}, (e, d) => r(d)));
        const roda = sql => new Promise(r => db.query(sql, [], e => r(e)));
        for (const sql of ["UPDATE nfce SET hora='x'", "insert into t values (1)", "  DELETE FROM nfce", "/* x */ EXECUTE BLOCK AS BEGIN END",
                           "ALTER TABLE nfce ADD x INT", "MERGE INTO t USING s ON 1=1", "", "-- comentario\nUPDATE t SET a=1"]) {
            const e = await roda(sql);
            assert.ok(e && /somente leitura/.test(e.message), "deveria bloquear: " + JSON.stringify(sql));
        }
        for (const sql of ["SELECT 1 FROM RDB$DATABASE", "  select * from nfce", "WITH x AS (SELECT 1 FROM RDB$DATABASE) SELECT * FROM x", "/* c */ SELECT 1 FROM RDB$DATABASE"]) {
            assert.strictEqual(await roda(sql), null, "deveria permitir: " + sql);
        }
        assert.ok(!enviados.some(s => /update|insert|delete|alter|merge|execute/i.test(s)), "comando de escrita chegou ao driver: " + enviados.join(" | "));
        assert.ok(txs.length > 0 && txs.every(o => o && o.readOnly === true && o.wait === false), "toda transação deve ser readOnly e sem espera: " + JSON.stringify(txs));
        // rec_version (17), nunca no_rec_version (18): com 18 a leitura dá conflito ou trava
        // esperando o caixa terminar uma gravação.
        assert.ok(txs.every(o => JSON.stringify(o.isolation) === "[15,17]"), "isolamento deve ser read_committed + rec_version: " + JSON.stringify(txs[0]));
        // Transação explícita (como o gerador usa) também é forçada a somente leitura.
        await new Promise(r => db.transaction({ readOnly: false }, (e, t) => t.query("UPDATE x SET y=1", [], e2 => { assert.ok(e2); r(); })));
        assert.ok(txs.every(o => o.readOnly === true));
    }
});

test("windows: inicialização automática registrada para o usuário da sessão (não para a conta usada no UAC)", () => {
    const ler = f => fs.readFileSync(path.join(RAIZ_PROJETO, f), "utf8");
    for (const f of ["iniciar-tray.ps1", "_criar-tarefa.ps1", "_remover-inicializacao.ps1", "instalar-na-inicializacao.bat", "launcher.vbs", "api.ps1"]) {
        assert.ok(!/[^\x00-\x7F]/.test(ler(f)), f + " deve ser 100% ASCII");
    }
    const bat = ler("instalar-na-inicializacao.bat"), tarefa = ler("_criar-tarefa.ps1"), tray = ler("iniciar-tray.ps1");
    assert.ok(!/[^\r]\n/.test(bat), "instalar-na-inicializacao.bat em CRLF");
    // -SoUsuario é chamado sem -Nome/-Launcher: parâmetro obrigatório faria o PowerShell pedir digitação.
    assert.doesNotMatch(tarefa, /Mandatory\s*=\s*\$true/, "_criar-tarefa.ps1 sem parâmetros obrigatórios");
    assert.match(tarefa, /function Get-UsuarioDaSessao/);
    assert.match(tarefa, /Name='explorer\.exe' AND SessionId=\$sessao/, "dono do explorer.exe da mesma sessão");
    assert.match(tarefa, /\[switch\]\$SoUsuario/);
    assert.match(bat, /_criar-tarefa\.ps1" -SoUsuario/, "instalador descobre o usuário da sessão");
    assert.match(bat, /-Launcher "!LAUNCHER_PATH!" -Usuario "!USUARIO_TAREFA!"/, "tarefa completa com o usuário da sessão");
    assert.match(bat, /\/ru "!USUARIO_TAREFA!"/, "tarefa básica com o usuário da sessão");
    assert.doesNotMatch(bat, /\/ru "%USERNAME%"/, "nunca a conta da janela elevada");
    // Bandeja: diagnóstico somente leitura (não cria, altera nem apaga tarefas).
    assert.match(tray, /function Write-DiagnosticoInicio/);
    assert.doesNotMatch(tray, /(Register|Set|Unregister|Enable|Disable)-ScheduledTask|schtasks/, "bandeja só consulta o Agendador");
});

test("conversões gerencial → NFC-e (inclusive as marcadas como convertidas pelo PDV) e logo próprio dos painéis sem alterar o favicon", { timeout: 60000 }, async () => {
    const dir = montarPasta({}, {
        nfce: [
            // 500: o PDV marca a gerencial como convertida (CANC='T') e a NFC-e aponta para ela (coluna GERENCIAL)
            { numero: "500", hora: "10:00:00", modelo: 99, total: 150, vendedor: "VENDEDOR A", canc: "T" },
            { numero: "124500", hora: "10:02:00", modelo: 65, total: 150, vendedor: "VENDEDOR A", gerencial: "500" },
            // 501: marcada como convertida, sem documento vinculado
            { numero: "501", hora: "10:10:00", modelo: 99, total: 80, vendedor: "VENDEDOR B", canc: "T" },
            // 502: gerencial comum (não é conversão)
            { numero: "502", hora: "10:20:00", modelo: 99, total: 30, vendedor: "VENDEDOR B" }
        ],
        pagGer: [{ numero: "124500", forma: "03 PIX", valor: 150 }, { numero: "502", forma: "01 DINHEIRO", valor: 30 }]
    });
    const dados = JSON.parse(gerar(dir).match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(Array.isArray(dados.conversoes), "lista de conversões no relatório");
    const c500 = dados.conversoes.find(c => c.gerencial === "500");
    assert.ok(c500, "gerencial marcada como convertida entra na lista (antes ficava de fora)");
    assert.strictEqual(c500.docNumero, "124500"); assert.strictEqual(c500.docModelo, 65);
    assert.strictEqual(c500.total, 150); assert.strictEqual(c500.vendedor, "VENDEDOR A");
    const c501 = dados.conversoes.find(c => c.gerencial === "501");
    assert.ok(c501 && c501.docNumero === "", "convertida sem documento vinculado também aparece");
    assert.ok(!dados.conversoes.some(c => c.gerencial === "502"), "gerencial comum não é conversão");

    // Logo dos painéis: arquivo próprio; o favicon.png nunca é alterado.
    const PNG_FAV = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 1, 1]);
    const PNG_LOGO = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 2, 2, 2, 2]);
    fs.writeFileSync(path.join(dir, "favicon.png"), PNG_FAV);
    let srv = await iniciarServidor(dir);
    try {
        const bin = async u => { const r = await fetch(srv.base + u); return { s: r.status, b: Buffer.from(await r.arrayBuffer()) }; };
        let r = await bin("/logo-painel.png");
        assert.ok(r.s === 200 && r.b.equals(PNG_FAV), "sem logo próprio: mostra o ícone do sistema");
        let j = await fetch(srv.base + "/api/upload-logo", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: PNG_LOGO }).then(x => x.json());
        assert.strictEqual(j.ok, true);
        r = await bin("/logo-painel.png");
        assert.ok(r.s === 200 && r.b.equals(PNG_LOGO), "logo próprio servido");
        // ETag: o navegador que já tem a mesma versão recebe 304 sem corpo; com outra versão, recebe a nova.
        const respLogo = await fetch(srv.base + "/logo-painel.png");
        const etagLogo = respLogo.headers.get("etag"); await respLogo.arrayBuffer();
        assert.ok(/^"[0-9a-f]+"$/.test(etagLogo || ""), "a logo traz ETag");
        const r304 = await fetch(srv.base + "/logo-painel.png", { headers: { "If-None-Match": etagLogo } });
        assert.strictEqual(r304.status, 304, "mesma versão: 304 sem corpo");
        assert.strictEqual((await r304.arrayBuffer()).byteLength, 0);
        const rOutra = await fetch(srv.base + "/logo-painel.png", { headers: { "If-None-Match": '"outra-versao"' } });
        assert.strictEqual(rOutra.status, 200, "versão diferente: 200 com a imagem"); await rOutra.arrayBuffer();
        assert.ok(fs.readFileSync(path.join(dir, "favicon.png")).equals(PNG_FAV), "favicon.png NÃO foi alterado");
        assert.ok((await bin("/favicon.png")).b.equals(PNG_FAV), "o ícone do sistema continua o mesmo");
        const inv = await fetch(srv.base + "/api/upload-logo", { method: "POST", body: "isto nao e imagem" });
        assert.strictEqual(inv.status, 400, "arquivo que não é imagem é recusado");
        assert.ok(fs.readFileSync(path.join(dir, "logo-painel.png")).equals(PNG_LOGO), "logo anterior preservado");
        j = await fetch(srv.base + "/api/remover-logo", { method: "POST" }).then(x => x.json());
        assert.strictEqual(j.ok, true); assert.ok(!fs.existsSync(path.join(dir, "logo-painel.png")));
        assert.ok((await bin("/logo-painel.png")).b.equals(PNG_FAV), "sem o logo próprio, volta o ícone do sistema");
        fs.unlinkSync(path.join(dir, "favicon.png"));
        assert.strictEqual((await bin("/logo-painel.png")).s, 404, "sem logo nem ícone: 404 (o painel mostra FDB)");
    } finally { srv.parar(); }
    // Outro aparelho da rede não troca o logo.
    srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    try {
        assert.strictEqual((await fetch(srv.base + "/api/upload-logo", { method: "POST", body: PNG_LOGO })).status, 403);
        assert.strictEqual((await fetch(srv.base + "/api/remover-logo", { method: "POST" })).status, 403);
        assert.ok(!fs.existsSync(path.join(dir, "logo-painel.png")));
    } finally { srv.parar(); }
});

test("sem emojis nem símbolos de texto como ícone (os ícones da tela são SVG)", () => {
    const arqs = ["gerar-relatorio-html.js", "servidor-relatorio.js", "iniciar-tray.ps1", "api.ps1", "README.md", "CHANGELOG.md", "CLAUDE.md"]
        .concat(fs.readdirSync(path.join(RAIZ_PROJETO, "paineis")).map(f => "paineis/" + f));
    // Emojis, símbolos diversos (sol, lua, engrenagem, marcas), formas geométricas (bolinhas, triângulos, setas de
    // menu), seletor de variação e o somatório; também escritos como \uXXXX (bandeja e trechos injetados).
    const proibido = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{25A0}-\u{25FF}\u{2300}-\u{23FF}\u{FE0F}\u{2211}]|\\u(?:25[a-f][0-9a-f]|2[67][0-9a-f]{2}|21bb|2211)/iu;
    const achados = [];
    for (const f of arqs) {
        fs.readFileSync(path.join(RAIZ_PROJETO, f), "utf8").split("\n").forEach((l, i) => {
            // Exceção: expressão regular que reconhece marcadores de lista em texto colado (não aparece na tela).
            if (/semMarc=/.test(l)) return;
            if (proibido.test(l)) achados.push(f + ":" + (i + 1) + ": " + l.trim().slice(0, 100));
        });
    }
    assert.deepStrictEqual(achados, [], "emoji ou símbolo de texto encontrado");
});
