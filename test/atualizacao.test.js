"use strict";
// Testes da atualização automática (atualizador.js): leitura de zip, o que é "do sistema", verificação, instalação com
// cópia de segurança e desfazer em caso de falha. O GitHub é simulado por um servidor local (nada sai da máquina).
// Uso: npm test (todos os arquivos) ou node --test test/atualizacao.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const zlib = require("node:zlib");
const { RAIZ_PROJETO } = require("./apoio");

const atu = require(path.join(RAIZ_PROJETO, "atualizador.js"));

// Monta um zip no formato do GitHub (tudo dentro de uma pasta raiz). "metodo": 8 = deflate, 0 = armazenado.
function montarZip(arquivos, opcoes) {
    const o = Object.assign({ raiz: "projeto-abc123", metodo: 8, corromperCrc: false }, opcoes || {});
    const locais = [], centrais = []; let desloc = 0;
    for (const [nome, conteudo] of Object.entries(arquivos)) {
        const dados = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, "utf8");
        const comp = o.metodo === 8 ? zlib.deflateRawSync(dados) : dados;
        const nomeBuf = Buffer.from(o.raiz ? o.raiz + "/" + nome : nome, "utf8");
        const crc = (atu.crc32(dados) ^ (o.corromperCrc ? 1 : 0)) >>> 0;
        const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x800, 6); lh.writeUInt16LE(o.metodo, 8);
        lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(dados.length, 22); lh.writeUInt16LE(nomeBuf.length, 26);
        const local = Buffer.concat([lh, nomeBuf, comp]);
        const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x800, 8); ch.writeUInt16LE(o.metodo, 10);
        ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(dados.length, 24); ch.writeUInt16LE(nomeBuf.length, 28); ch.writeUInt32LE(desloc, 42);
        locais.push(local); centrais.push(Buffer.concat([ch, nomeBuf])); desloc += local.length;
    }
    const dir = Buffer.concat(centrais), eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(centrais.length, 8); eocd.writeUInt16LE(centrais.length, 10); eocd.writeUInt32LE(dir.length, 12); eocd.writeUInt32LE(desloc, 16);
    return Buffer.concat([...locais, dir, eocd]);
}

// Servidor que imita o GitHub: /repos/<repo>/commits/main e /<repo>/zip/<sha>.
async function iniciarGitHubFalso(estado) {
    const pedidos = [];
    const srv = http.createServer((req, res) => {
        pedidos.push(req.url);
        if (/\/commits\/main$/.test(req.url)) { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ sha: estado.sha, commit: { message: "Versão de teste\n\ncorpo", committer: { date: "2026-12-17T10:00:00Z" } } })); }
        if (/\/zip\/[0-9a-f]{40}$/.test(req.url)) { res.writeHead(200, { "Content-Type": "application/zip" }); return res.end(estado.zip); }
        res.writeHead(404); res.end();
    });
    await new Promise(r => srv.listen(0, "127.0.0.1", r));
    const base = "http://127.0.0.1:" + srv.address().port;
    process.env.FDB_ATU_API = base; process.env.FDB_ATU_ZIP = base;
    return { pedidos, parar: () => { delete process.env.FDB_ATU_API; delete process.env.FDB_ATU_ZIP; srv.close(); } };
}

const pastaDeUso = arquivos => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "atualizacao-teste-"));
    for (const [n, c] of Object.entries(arquivos)) { const f = path.join(d, ...n.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); }
    return d;
};
const SHA1 = "a".repeat(40), SHA2 = "b".repeat(40), SHA3 = "c".repeat(40);
const pacote = (extra, sobrescreve) => Object.assign({
    "servidor-relatorio.js": 'const SERVER_VERSION = "9.9.9";\nmodule.exports = 1;\n',
    "gerar-relatorio-html.js": 'const SCRIPT_VERSION = "8.8.8";\n',
    "atualizador.js": "// atualizador\n",
    "package.json": JSON.stringify({ name: "x", dependencies: { "node-firebird": "2.21.0" } }),
    "relatorio/estilo.css": "body{}\n", "relatorio/script/10-a.js": "var a=1;\n", "paineis/painel.js": "var p=1;\n",
    "README.md": "# leia-me\n", "docs/capturas/a.png": "png", "test/x.test.js": "// teste\n", "CLAUDE.md": "regras"
}, extra || {}, sobrescreve || {});
const usoAntigo = () => pastaDeUso({
    "servidor-relatorio.js": 'const SERVER_VERSION = "1.0.0";\n', "gerar-relatorio-html.js": 'const SCRIPT_VERSION = "1.0.0";\n',
    "package.json": JSON.stringify({ name: "x", dependencies: { "node-firebird": "2.21.0" } }),
    "relatorio/estilo.css": "velho\n", "relatorio/script/10-a.js": "var a=0;\n", "relatorio/script/99-sumiu.js": "var sumiu=1;\n",
    "config.json": '{"fbPass":"segredo"}', "config.json.bak": '{"fbPass":"segredo"}', "relatorio.log": "log", "pin-segredo.key": "chave", "pin-sessoes.json": '{"revogadas":{}}', "favicon.png": "icone"
});

test("atualizador: leitura de zip (deflate e armazenado), soma de verificação e caminhos inseguros", () => {
    for (const metodo of [8, 0]) {
        const lista = atu.lerZip(montarZip({ "a.txt": "olá mundo", "pasta/b.js": "x".repeat(5000) }, { metodo }));
        assert.deepStrictEqual(lista.map(a => a.nome).sort(), ["a.txt", "pasta/b.js"]);
        assert.strictEqual(lista.find(a => a.nome === "a.txt").dados.toString("utf8"), "olá mundo");
    }
    assert.throws(() => atu.lerZip(montarZip({ "a.txt": "conteudo" }, { corromperCrc: true })), /soma de verificação/);
    assert.throws(() => atu.lerZip(montarZip({ "../fora.txt": "x" }, { raiz: "r" })), /inseguro/);
    assert.throws(() => atu.lerZip(Buffer.from("isto não é um zip de verdade, só texto qualquer")), /inválido/);
});

test("atualizador: o que é do sistema (substituído) e o que nunca é tocado", () => {
    for (const ok of ["servidor-relatorio.js", "gerar-relatorio-html.js", "atualizador.js", "relatorio/estilo.css", "relatorio/script/10-a.js", "paineis/painel.js", "api.ps1", "iniciar-tray.ps1", "launcher.vbs", "package.json", "README.md", "LICENSE", "instalar-na-inicializacao.bat", "_config-instalador.js"])
        assert.ok(atu.ehDoSistema(ok), ok + " é do sistema");
    for (const nao of ["config.json", "config.json.bak", "config.json.corrompido", "relatorio.log", "pin-segredo.key", "pin-sessoes.json", "favicon.png", "logo-painel.png", "hora-fixada-cache.json", "atualizacao-estado.json", "paineis/config.json",
        "docs/capturas/a.png", "test/x.test.js", "scripts/lint.js", ".github/workflows/testes.yml", ".gitignore", "CLAUDE.md", "../fora.js", "relatorio/../x.js", "/etc/passwd", "a\\b.js", "fotos-vendedores/a.png"])
        assert.ok(!atu.ehDoSistema(nao), nao + " nunca é tocado");
});

test("atualizador: configuração (padrão: ligada, uma vez por dia, instalação automática) e vencimento da verificação", () => {
    assert.deepStrictEqual(atu.normalizarConfig(undefined), { ativa: true, intervaloHoras: 24, automatica: true });
    assert.deepStrictEqual(atu.normalizarConfig({ ativa: false, intervaloHoras: 6, automatica: false }), { ativa: false, intervaloHoras: 6, automatica: false });
    assert.strictEqual(atu.normalizarConfig({ intervaloHoras: 5 }).intervaloHoras, 24, "intervalo fora da lista volta ao padrão");
    assert.strictEqual(atu.normalizarConfig({ ativa: "sim" }).ativa, false, "só true liga");
    const agora = Date.parse("2026-12-17T12:00:00Z");
    assert.strictEqual(atu.vencida({}, {}, agora), true, "nunca verificou");
    assert.strictEqual(atu.vencida({ ultimaVerificacao: "2026-12-17T11:00:00Z" }, {}, agora), false, "1 h atrás, intervalo de 24 h");
    assert.strictEqual(atu.vencida({ ultimaVerificacao: "2026-12-16T11:00:00Z" }, {}, agora), true, "25 h atrás");
    assert.strictEqual(atu.vencida({ ultimaVerificacao: "2026-12-17T05:00:00Z" }, { intervaloHoras: 6 }, agora), true);
    assert.strictEqual(atu.vencida({}, { ativa: false }, agora), false, "desligada nunca vence");
    assert.strictEqual(atu.vencida({ ultimaVerificacao: "2027-01-01T00:00:00Z" }, {}, agora), true, "relógio voltou: verifica");
});

test("atualizador: procurar, instalar com cópia de segurança, manter config e segredos, remover scripts que sumiram", async () => {
    const github = await iniciarGitHubFalso({ sha: SHA1, zip: montarZip(pacote()) });
    const dir = usoAntigo();
    try {
        // 1) Procurar (sem instalar): aponta o que há de novo e não toca em nada.
        let r = await atu.verificar({ dir, instalar: false });
        assert.strictEqual(r.resultado, "disponivel");
        assert.strictEqual(r.encontrado.servidor, "9.9.9"); assert.strictEqual(r.encontrado.gerador, "8.8.8");
        assert.match(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8"), /1\.0\.0/, "nada foi trocado ainda");
        assert.strictEqual(atu.lerEstado(dir).resultado, "disponivel");
        // 2) Instalar.
        r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "atualizado"); assert.strictEqual(r.reiniciar, true);
        assert.match(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8"), /9\.9\.9/);
        assert.strictEqual(fs.readFileSync(path.join(dir, "relatorio", "estilo.css"), "utf8"), "body{}\n");
        assert.ok(fs.existsSync(path.join(dir, "paineis", "painel.js")), "arquivo novo criado");
        assert.ok(fs.existsSync(path.join(dir, "atualizador.js")));
        assert.ok(!fs.existsSync(path.join(dir, "relatorio", "script", "99-sumiu.js")), "script que saiu do pacote é removido (senão continuaria sendo carregado)");
        // Nunca toca no que é da loja, nem baixa o que não é do sistema.
        assert.strictEqual(fs.readFileSync(path.join(dir, "config.json"), "utf8"), '{"fbPass":"segredo"}');
        for (const f of ["config.json.bak", "relatorio.log", "pin-segredo.key", "pin-sessoes.json", "favicon.png"]) assert.ok(fs.existsSync(path.join(dir, f)), f + " preservado");
        assert.ok(!fs.existsSync(path.join(dir, "docs")) && !fs.existsSync(path.join(dir, "test")) && !fs.existsSync(path.join(dir, "CLAUDE.md")), "docs, testes e instruções não vêm");
        // Cópia de segurança dos arquivos substituídos e removidos.
        const copias = fs.readdirSync(path.join(dir, "atualizacao")).filter(n => /^copia-/.test(n));
        assert.strictEqual(copias.length, 1);
        assert.match(fs.readFileSync(path.join(dir, "atualizacao", copias[0], "servidor-relatorio.js"), "utf8"), /1\.0\.0/);
        assert.ok(fs.existsSync(path.join(dir, "atualizacao", copias[0], "relatorio", "script", "99-sumiu.js")));
        const e = atu.lerEstado(dir);
        assert.strictEqual(e.shaInstalado, SHA1); assert.strictEqual(e.resultado, "atualizado"); assert.strictEqual(e.versaoInstalada.servidor, "9.9.9");
        // 3) Mesmo código: em dia, sem baixar o pacote de novo.
        const antes = github.pedidos.filter(u => /\/zip\//.test(u)).length;
        r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "em-dia");
        assert.strictEqual(github.pedidos.filter(u => /\/zip\//.test(u)).length, antes, "não baixa de novo quando o código é o mesmo");
    } finally { github.parar(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("atualizador: código novo só com documentação ou testes não troca nada nem pede reinício", async () => {
    const estado = { sha: SHA1, zip: montarZip(pacote()) };
    const github = await iniciarGitHubFalso(estado);
    const dir = usoAntigo();
    try {
        assert.strictEqual((await atu.verificar({ dir, instalar: true })).resultado, "atualizado");
        estado.sha = SHA2; estado.zip = montarZip(pacote({ "docs/capturas/nova.png": "x", "test/novo.test.js": "// t\n" }));
        const r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "em-dia"); assert.ok(r.semMudancas, "nada do sistema mudou");
        assert.ok(!r.reiniciar);
        assert.strictEqual(atu.lerEstado(dir).shaInstalado, SHA2, "o novo código passa a ser o instalado");
    } finally { github.parar(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("atualizador: pacote com erro de sintaxe, outras bibliotecas ou arquivos faltando é recusado e nada muda", async () => {
    const estado = { sha: SHA1, zip: null };
    const github = await iniciarGitHubFalso(estado);
    const dir = usoAntigo();
    try {
        const intacto = () => /1\.0\.0/.test(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8")) && !fs.existsSync(path.join(dir, "paineis"));
        estado.zip = montarZip(pacote({}, { "servidor-relatorio.js": "const SERVER_VERSION = \"9.9.9\";\nfunction (" }));
        let r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "erro"); assert.match(r.mensagem, /erro de sintaxe/); assert.ok(intacto());
        estado.zip = montarZip(pacote({}, { "package.json": JSON.stringify({ dependencies: { "node-firebird": "9.0.0" } }) }));
        r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "erro"); assert.match(r.mensagem, /outras bibliotecas/); assert.ok(intacto());
        const semGerador = pacote(); delete semGerador["gerar-relatorio-html.js"];
        estado.zip = montarZip(semGerador);
        r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "erro"); assert.match(r.mensagem, /não traz o arquivo/); assert.ok(intacto());
        assert.strictEqual(atu.lerEstado(dir).resultado, "erro"); assert.ok(atu.lerEstado(dir).erro);
        estado.zip = Buffer.from("PK nao e um zip"); r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "erro");
    } finally { github.parar(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("atualizador: falha no meio da troca desfaz tudo (os arquivos anteriores voltam)", async () => {
    const github = await iniciarGitHubFalso({ sha: SHA3, zip: montarZip(pacote()) });
    const dir = usoAntigo();
    try {
        // Um caminho que o pacote novo precisa gravar já existe como PASTA: a gravação falha depois de outros arquivos já terem sido trocados.
        fs.rmSync(path.join(dir, "relatorio", "script", "10-a.js")); fs.mkdirSync(path.join(dir, "relatorio", "script", "10-a.js", "dentro"), { recursive: true });
        const antes = fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8");
        const r = await atu.verificar({ dir, instalar: true });
        assert.strictEqual(r.resultado, "erro"); assert.match(r.mensagem, /desfeita/);
        assert.strictEqual(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8"), antes, "arquivo já trocado voltou ao que era");
        assert.strictEqual(fs.readFileSync(path.join(dir, "relatorio", "estilo.css"), "utf8"), "velho\n");
        assert.ok(fs.existsSync(path.join(dir, "relatorio", "script", "99-sumiu.js")), "arquivo a remover continua lá");
    } finally { github.parar(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("atualizador: só fala com o GitHub (endereço de teste só em 127.0.0.1) e recusa redirecionamento para outro lugar", async () => {
    process.env.FDB_ATU_API = "https://exemplo.invalido"; process.env.FDB_ATU_ZIP = "http://192.168.0.5:9";
    try { assert.deepStrictEqual(atu.enderecos(), { api: "https://api.github.com", zip: "https://codeload.github.com" }, "endereços fora do GitHub (ou de 127.0.0.1) são ignorados"); }
    finally { delete process.env.FDB_ATU_API; delete process.env.FDB_ATU_ZIP; }
    process.env.FDB_ATU_API = "http://127.0.0.1:5555";
    try { assert.strictEqual(atu.enderecos().api, "http://127.0.0.1:5555"); } finally { delete process.env.FDB_ATU_API; }
    const alvo = http.createServer((q, r) => { r.writeHead(302, { Location: "https://exemplo-malicioso.test/x" }); r.end(); });
    await new Promise(r => alvo.listen(0, "127.0.0.1", r));
    try { await assert.rejects(atu.pedir("http://127.0.0.1:" + alvo.address().port + "/"), /não permitido/); } finally { alvo.close(); }
    await assert.rejects(atu.pedir("http://exemplo.com/x"), /HTTPS/);
    await assert.rejects(atu.pedir("ftp://exemplo.com/x"), /HTTPS/);
});

test("servidor: rotas da atualização automática — padrão, configuração, procurar agora, instalar em segundo plano e reinício", { timeout: 90000 }, async () => {
    const { montarPasta, iniciarServidor } = require("./apoio");
    const github = await iniciarGitHubFalso({ sha: SHA1, zip: montarZip(pacote()) });
    const dir = montarPasta();
    const srv = await iniciarServidor(dir, { FDB_ATU_API: process.env.FDB_ATU_API, FDB_ATU_ZIP: process.env.FDB_ATU_ZIP });
    const chamar = (metodo, caminho, corpo, cab) => new Promise((ok, erro) => {
        const u = new URL(srv.base + caminho);
        const r = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: metodo, headers: Object.assign({ "Content-Type": "application/json" }, cab || {}) }, res => {
            const p = []; res.on("data", c => p.push(c)); res.on("end", () => { let j = null; try { j = JSON.parse(Buffer.concat(p).toString("utf8")); } catch (_) { /* sem JSON */ } ok({ st: res.statusCode, j }); });
        });
        r.on("error", erro); if (corpo) r.write(JSON.stringify(corpo)); r.end();
    });
    try {
        // Padrão: ligada, uma vez por dia, instalando automaticamente.
        let r = await chamar("GET", "/api/atualizacao");
        assert.strictEqual(r.st, 200);
        assert.deepStrictEqual(r.j.config, { ativa: true, intervaloHoras: 24, automatica: true });
        assert.deepStrictEqual(r.j.intervalos, [1, 6, 12, 24, 72, 168]);
        assert.match(r.j.atual.servidor, /^\d+\.\d+\.\d+$/);
        // Fora do computador do servidor (proxy) e de outro site: recusado.
        assert.strictEqual((await chamar("GET", "/api/atualizacao", null, { "X-Forwarded-For": "203.0.113.5" })).st, 403);
        assert.strictEqual((await chamar("POST", "/api/atualizacao/config", { ativa: false }, { Origin: "http://site-de-fora.example" })).st, 403);
        // Configuração: valida o intervalo e grava no config.json.
        assert.strictEqual((await chamar("POST", "/api/atualizacao/config", { intervaloHoras: 5 })).st, 400);
        r = await chamar("POST", "/api/atualizacao/config", { intervaloHoras: 6, automatica: false });
        assert.strictEqual(r.st, 200); assert.deepStrictEqual(r.j.config, { ativa: true, intervaloHoras: 6, automatica: false });
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).atualizacao, { ativa: true, intervaloHoras: 6, automatica: false });
        // Procura automática desligada: "Procurar agora" só procura, mesmo com a instalação automática marcada.
        await chamar("POST", "/api/atualizacao/config", { ativa: false, automatica: true });
        r = await chamar("POST", "/api/atualizacao/verificar", {});
        assert.strictEqual(r.j.resultado, "disponivel"); assert.ok(!/9\.9\.9/.test(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8")), "com a procura desligada nada é instalado");
        await chamar("POST", "/api/atualizacao/config", { ativa: true, automatica: false });
        // Procurar agora, sem instalação automática: só avisa que há versão nova.
        r = await chamar("POST", "/api/atualizacao/verificar", {});
        assert.strictEqual(r.st, 200); assert.strictEqual(r.j.resultado, "disponivel"); assert.strictEqual(r.j.estado.encontrado.servidor, "9.9.9");
        assert.ok(!/9\.9\.9/.test(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8")), "nada foi instalado");
        // Instalar: troca os arquivos na mesma pasta e o servidor reinicia (sai; o tray o inicia de novo).
        r = await chamar("POST", "/api/atualizacao/instalar", {});
        assert.strictEqual(r.st, 200); assert.strictEqual(r.j.resultado, "atualizado"); assert.strictEqual(r.j.reiniciando, true);
        assert.match(fs.readFileSync(path.join(dir, "servidor-relatorio.js"), "utf8"), /9\.9\.9/);
        assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).atualizacao, { ativa: true, intervaloHoras: 6, automatica: false }, "a configuração continua igual");
        let caiu = false;
        for (let i = 0; i < 40 && !caiu; i++) { await new Promise(x => setTimeout(x, 250)); caiu = await chamar("GET", "/api/db-status").then(() => false, () => true); }
        assert.ok(caiu, "o servidor encerra para reiniciar com os arquivos novos");
    } finally { github.parar(); try { srv.parar(); } catch (_) { /* já encerrado */ } }
});
