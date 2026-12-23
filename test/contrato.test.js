"use strict";
// Testes de contrato entre o servidor e o gerador de relatório (gerar-relatorio-html.js).
// O servidor lê do gerador, por leitura de texto, a versão (@version), a lista de temas
// (TEMAS_RELATORIO) e os trechos da busca compartilhados com os painéis (==BUSCA-COMUM==);
// quando uma dessas leituras falha, o servidor recua em silêncio (lista reserva de temas, painéis
// com a busca simples). Estes testes fazem a falha aparecer em voz alta, e conferem que todo
// script entregue ao navegador tem sintaxe válida (um erro ali só apareceria na tela do usuário).
// Eles valem também para uma divisão do gerador em vários arquivos: conferem o resultado final.
// Uso: npm test (todos os arquivos) ou node --test test/contrato.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { RAIZ_PROJETO, hojeISO, ambiente, montarPasta, gerar, iniciarServidor } = require("./apoio");

// Todos os blocos <script> sem "src" de um HTML (os com src não têm código embutido).
function scriptsDoHtml(html) {
    const achados = [];
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html))) {
        if (/\bsrc\s*=/i.test(m[1])) continue;
        if (/\btype\s*=\s*["']?(?!text\/javascript|module)/i.test(m[1])) continue; // JSON de dados etc.
        if (m[2].trim()) achados.push({ atributos: m[1].trim(), codigo: m[2] });
    }
    return achados;
}

// Falha com o nome da página e a mensagem do erro de sintaxe (sem executar nada).
function conferirSintaxe(rotulo, html) {
    const scripts = scriptsDoHtml(html);
    assert.ok(scripts.length > 0, rotulo + ": nenhum <script> encontrado");
    scripts.forEach((s, i) => {
        try { new vm.Script(s.codigo, { filename: rotulo + "#script" + (i + 1) }); }
        catch (e) { assert.fail(rotulo + ": erro de sintaxe no <script> " + (i + 1) + ": " + e.message); }
    });
    return scripts.length;
}

test("contrato: o gerador traz o @version nos primeiros 600 bytes, igual ao SCRIPT_VERSION", () => {
    const txt = fs.readFileSync(path.join(RAIZ_PROJETO, "gerar-relatorio-html.js"), "utf8");
    const m = txt.slice(0, 600).match(/@version\s+(\d+\.\d+\.\d+)/);
    assert.ok(m, "@version não encontrado nos primeiros 600 bytes do gerador (o servidor lê a versão dali)");
    const v = txt.match(/const SCRIPT_VERSION = "(\d+\.\d+\.\d+)"/);
    assert.ok(v, "SCRIPT_VERSION não encontrado no gerador");
    assert.strictEqual(v[1], m[1], "SCRIPT_VERSION e @version do cabeçalho precisam ser iguais");
});

test("contrato: o servidor encontra os temas e a busca comum e todo script servido tem sintaxe válida", async () => {
    const dir = montarPasta({ appName: "Loja Exemplo" }, { nfce: [], pag: [], ger: [] });
    // 1) Relatório gerado: sintaxe e presença dos trechos que o servidor reaproveita.
    const html = gerar(dir);
    conferirSintaxe("relatório gerado", html);
    assert.ok((html.match(/==BUSCA-COMUM==/g) || []).length >= 4, "o relatório gerado perdeu os trechos ==BUSCA-COMUM==");
    const srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    try {
        // 2) Temas: a lista do servidor precisa ter os temas clássicos além dos painéis (não a reserva de 2).
        const r = await fetch(srv.base + "/api/temas");
        assert.strictEqual(r.status, 200, "/api/temas respondeu " + r.status);
        const j = await r.json();
        const classicos = j.temas.filter(t => t.categoria === "classico");
        assert.ok(classicos.length > 2, "o servidor não leu o TEMAS_RELATORIO do gerador (caiu na lista reserva de " + classicos.length + ")");
        assert.ok(classicos.some(t => t.id === "ultra-dark") && classicos.some(t => t.id === "light"), "temas básicos ausentes");
        const paineis = j.temas.filter(t => t.categoria === "painel");
        assert.ok(paineis.length >= 7, "painéis ausentes na lista de temas (" + paineis.length + ")");
        // 3) Páginas servidas: o relatório e cada painel (com a busca comum embutida).
        const pagina = async rota => {
            for (let i = 0; i < 40; i++) {
                const resp = await fetch(srv.base + rota);
                const t = await resp.text();
                if (resp.status === 200) return t;
                await new Promise(ok => setTimeout(ok, 250));
            }
            assert.fail("a página " + rota + " não respondeu 200");
        };
        conferirSintaxe("página /", await pagina("/"));
        for (const p of paineis) {
            const corpo = await pagina("/painel/" + p.id + "/");
            conferirSintaxe("painel " + p.id, corpo);
            assert.ok(/window\.BUSCA\s*=\s*\{\s*pronto:\s*true/.test(corpo),
                "o painel " + p.id + " ficou sem a busca comum (o servidor não achou os trechos ==BUSCA-COMUM== do gerador)");
        }
    } finally { srv.parar(); }
});

test("contrato: sem uma parte da pasta relatorio/ a geração falha com mensagem clara (não entrega página incompleta)", () => {
    const { spawnSync } = require("node:child_process");
    for (const falta of ["pagina.html", "estilo.css", "script"]) {
        const dir = montarPasta({}, { nfce: [], pag: [], ger: [] });
        const alvo = path.join(dir, "relatorio", falta);
        assert.ok(fs.existsSync(alvo), "relatorio/" + falta + " deveria ter sido copiado para a pasta de teste");
        fs.rmSync(alvo, { recursive: true });
        const saida = path.join(dir, "saida.html");
        const r = spawnSync(process.execPath, ["gerar-relatorio-html.js", "--fdb", "127.0.0.1:/tmp/teste.fdb", "--data", hojeISO(), "--saida", saida],
            { cwd: dir, env: ambiente(dir), encoding: "utf8", timeout: 60000 });
        const texto = String(r.stdout) + String(r.stderr);
        assert.ok(texto.includes("relatorio/" + falta), "a mensagem não cita relatorio/" + falta + ":\n" + texto.slice(0, 600));
        assert.ok(!fs.existsSync(saida), "não deveria gravar um relatório quando falta relatorio/" + falta);
    }
});

test("contrato: sem relatorio/script o servidor avisa no log e os painéis seguem com a busca simples", async () => {
    const dir = montarPasta({}, { nfce: [], pag: [], ger: [] });
    fs.rmSync(path.join(dir, "relatorio", "script"), { recursive: true });
    const srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    try {
        let corpo = "";
        for (let i = 0; i < 40; i++) {
            const r = await fetch(srv.base + "/painel/relevo/");
            corpo = await r.text();
            if (r.status === 200) break;
            await new Promise(ok => setTimeout(ok, 250));
        }
        assert.ok(corpo.length > 1000, "o painel não respondeu");
        assert.ok(!/window\.BUSCA\s*=\s*\{\s*pronto:\s*true/.test(corpo), "sem os trechos da busca o painel não deveria declarar a busca comum");
        let log = "";
        for (let i = 0; i < 20 && !/AVISO: não foi possível ler relatorio\/script/.test(log); i++) {
            await new Promise(ok => setTimeout(ok, 200));
            try { log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { log = ""; }
        }
        assert.match(log, /AVISO: não foi possível ler relatorio\/script/, "o servidor deveria avisar no log");
    } finally { srv.parar(); }
});

test("contrato: cada arquivo de relatorio/script tem nome NN-nome.js, cabeçalho com @version, sintaxe válida e trechos da busca fechados nele", () => {
    const pasta = path.join(RAIZ_PROJETO, "relatorio", "script");
    const todos = fs.readdirSync(pasta);
    const nomes = todos.filter(n => /^\d{2}-[a-z0-9-]+\.js$/.test(n));
    assert.deepStrictEqual(todos.filter(n => !nomes.includes(n)), [], "arquivos fora do padrão NN-nome.js (o gerador e o servidor os ignoram)");
    assert.ok(nomes.length >= 2, "o script do relatório deveria estar dividido em módulos");
    assert.strictEqual(new Set(nomes.map(n => n.slice(0, 2))).size, nomes.length, "prefixos numéricos repetidos (a ordem ficaria ambígua)");
    let abertos = 0;
    for (const n of nomes.slice().sort()) {
        const txt = fs.readFileSync(path.join(pasta, n), "utf8");
        assert.match(txt.slice(0, 600), /^\/\*[\s\S]*@version \d+\.\d+\.\d+/, n + ": sem cabeçalho com @version");
        try { new vm.Script(txt, { filename: n }); } catch (e) { assert.fail(n + ": erro de sintaxe: " + e.message); }
        const a = (txt.match(/\/\* ==BUSCA-COMUM==/g) || []).length, f = (txt.match(/\/\* ==\/BUSCA-COMUM== \*\//g) || []).length;
        assert.strictEqual(a, f, n + ": trecho da busca aberto e não fechado no mesmo arquivo (" + a + " aberturas, " + f + " fechamentos)");
        abertos += a;
    }
    assert.ok(abertos >= 4, "trechos da busca esperados em relatorio/script: " + abertos);
});

test("contrato: o relatório clássico usa o balão próprio (data-tip), nunca o title nativo do navegador", () => {
    const fs = require("node:fs"), path = require("node:path"), { RAIZ_PROJETO } = require("./apoio");
    const pasta = path.join(RAIZ_PROJETO, "relatorio");
    const arquivos = [path.join(pasta, "pagina.html"), ...fs.readdirSync(path.join(pasta, "script")).map(n => path.join(pasta, "script", n)), path.join(RAIZ_PROJETO, "servidor-relatorio.js"), path.join(RAIZ_PROJETO, "gerar-relatorio-html.js")];
    for (const a of arquivos) {
        const achado = /<[a-z][^<>]*\stitle=|\.title\s*=[^=]|setAttribute\(\s*["']title["']/.exec(fs.readFileSync(a, "utf8").replace(/document\.title/g, "documentoTitulo"));
        assert.ok(!achado, path.basename(a) + " usa o title nativo: " + (achado && achado[0].slice(0, 80)));
    }
});
