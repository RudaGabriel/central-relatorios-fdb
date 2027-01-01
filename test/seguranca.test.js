"use strict";
// Testes de segurança e de configuração (v2.47.0): config.json protegido contra perda, limite de tentativas do PIN com envios
// simultâneos, endereço digitado (religação de DNS), comandos acionados por outro site, sessões de administrador, limites por
// aparelho e arquivos do Windows. A "rede" é simulada nesta máquina: X-Forwarded-For (túnel), RELATORIO_TESTE_IP (rede local ou
// Tailscale) ou outro endereço 127.0.0.x de origem (vários aparelhos). Nada sai de 127.0.0.1.
// Uso: npm test (todos os arquivos) ou node --test test/seguranca.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { montarPasta, iniciarServidor, ambiente, portaLivre, esperar, RAIZ_PROJETO } = require("./apoio");

const FORA = { "X-Forwarded-For": "203.0.113.5" };   // chega por um túnel: vale como rede, nunca como o computador do servidor
const FORMULARIO = { "Content-Type": "application/x-www-form-urlencoded" };
const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const BANDEJA_ANTIGA = "Mozilla/5.0 (Windows NT; Windows NT 10.0; pt-BR) WindowsPowerShell/5.1.19041.3031";
const portaDe = srv => Number(String(srv.base).split(":").pop());
const ler = (dir, nome) => fs.readFileSync(path.join(dir, nome), "utf8");
const existe = (dir, nome) => fs.existsSync(path.join(dir, nome));
const lerLog = async dir => { await esperar(700); return ler(dir, "relatorio.log"); };   // o log é gravado em lotes

// Pedido HTTP simples para 127.0.0.1. "de" é o endereço de origem (127.0.0.x), para simular outro aparelho.
function pedir(srv, caminho, opcoes) {
    const o = Object.assign({ metodo: "GET", corpo: null, cab: {} }, opcoes || {});
    return new Promise((ok, erro) => {
        const r = http.request({ host: "127.0.0.1", port: portaDe(srv), path: caminho, method: o.metodo, headers: o.cab, localAddress: o.de, agent: false }, res => {
            let txt = "";
            res.setEncoding("utf8");
            res.on("data", c => { txt += c; });
            res.on("end", () => ok({ st: res.statusCode, h: res.headers, txt }));
        });
        r.on("error", erro);
        if (o.corpo) r.write(o.corpo);
        r.end();
    });
}
const json = (srv, caminho, corpo, cab) => pedir(srv, caminho, { metodo: "POST", corpo: JSON.stringify(corpo), cab: Object.assign({ "Content-Type": "application/json" }, cab || {}) });
const cookieDe = r => String((r.h["set-cookie"] || [""])[0]).split(";")[0];

// Liga o servidor sem tocar no config.json (iniciarServidor o regrava com a porta): "arquivos" é o que a pasta contém, com o nome
// e o conteúdo de cada um; null apaga o arquivo e "pasta" cria uma pasta com o nome dele (leitura impossível, em qualquer sistema).
async function ligarCom(arquivos, env, dirPronto) {
    const dir = dirPronto || montarPasta();
    for (const [nome, conteudo] of Object.entries(arquivos)) {
        const alvo = path.join(dir, nome);
        fs.rmSync(alvo, { recursive: true, force: true });
        if (conteudo === "pasta") fs.mkdirSync(alvo);
        else if (conteudo !== null) fs.writeFileSync(alvo, conteudo);
    }
    const porta = await portaLivre();
    const proc = spawn(process.execPath, ["servidor-relatorio.js", "--no-browser", "--porta", String(porta)],
        { cwd: dir, env: Object.assign(ambiente(dir), env || {}), stdio: "ignore" });
    const srv = { dir, proc, base: "http://127.0.0.1:" + porta, parar: () => { try { proc.kill(); } catch (_) {} } };
    for (let i = 0; i < 60; i++) { try { await pedir(srv, "/api/db-status"); return srv; } catch (_) { await esperar(200); } }
    srv.parar();
    throw new Error("o servidor não ligou");
}
const CONFIG_BOM = { appName: "LOJA TESTE", pinAcesso: "4321", fbHost: "127.0.0.1", fbPass: "senha-secreta", proibidos: ["TERMO"], limitesDesconto: { padraoPct: 5, grupos: [] }, chaveDesconhecida: { a: [1, 2] } };
const TEXTO_BOM = JSON.stringify(CONFIG_BOM, null, 2);
const TEXTO_CORTADO = TEXTO_BOM.slice(0, TEXTO_BOM.indexOf("senha-secreta") + 6);
const semIp = o => { const c = Object.assign({}, o); delete c.maquinaIP; return c; };   // o servidor acrescenta o próprio endereço

// ── config.json ─────────────────────────────────────────────────────────────

test("config.json antigo (sem cópia) ou ausente: o servidor liga, mantém os dados e cria a cópia", async () => {
    let srv = await ligarCom({ "config.json": TEXTO_BOM, "config.json.bak": null });
    try {
        assert.deepStrictEqual(semIp(JSON.parse(ler(srv.dir, "config.json"))), CONFIG_BOM, "nada se perde ao ligar");
        assert.deepStrictEqual(semIp(JSON.parse(ler(srv.dir, "config.json.bak"))), CONFIG_BOM, "cópia criada na primeira vez");
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 401, "o PIN vale");
    } finally { srv.parar(); }
    srv = await ligarCom({ "config.json": null, "config.json.bak": null });
    try {
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 200, "instalação nova: rede liberada, como antes");
        assert.strictEqual((await json(srv, "/api/config", { appName: "LOJA NOVA" })).st, 200);
        for (const nome of ["config.json", "config.json.bak"]) assert.strictEqual(JSON.parse(ler(srv.dir, nome)).appName, "LOJA NOVA", nome);
    } finally { srv.parar(); }
});

test("config.json vazio, cortado ou sem um objeto, sem cópia: nada é regravado e só o computador do servidor é atendido", async () => {
    const casos = { "vazio": "", "só espaços": " \r\n ", "zerado pela queda de energia": "\0".repeat(200), "cortado": TEXTO_CORTADO, "null": "null", "lista": "[1]", "texto": "\"x\"" };
    for (const [nome, conteudo] of Object.entries(casos)) {
        const srv = await ligarCom({ "config.json": conteudo, "config.json.bak": null });
        try {
            assert.strictEqual((await pedir(srv, "/api/db-status")).st, 200, nome + ": o computador do servidor continua funcionando");
            const api = await pedir(srv, "/api/db-status", { cab: FORA });
            assert.strictEqual(api.st, 503, nome + ": a rede não entra sem o PIN ser conferido");
            assert.match(JSON.parse(api.txt).erro, /suspenso/);
            for (const rota of ["/", "/entrar", "/periodo?i=2026-01-01&f=2026-01-02", "/api/events", "/api/config"]) assert.strictEqual((await pedir(srv, rota, { cab: FORA })).st, 503, nome + ": " + rota);
            const salvar = await json(srv, "/api/config", { toastDuration: 7000 });
            assert.strictEqual(salvar.st, 500, nome + ": salvar pela tela é recusado");
            assert.match(JSON.parse(salvar.txt).erro, /Nada foi gravado/);
            assert.strictEqual((await json(srv, "/api/pin", { pin: "9999" })).st, 500, nome + ": o PIN também não é gravado");
            assert.strictEqual((await json(srv, "/api/atualizacao/config", { ativa: false })).st, 500, nome + ": nem a atualização automática");
            assert.strictEqual(ler(srv.dir, "config.json"), conteudo, nome + ": o arquivo fica exatamente como estava");
            assert.ok(!existe(srv.dir, "config.json.bak"), nome + ": não se cria cópia de um arquivo com erro");
            const log = await lerLog(srv.dir);
            assert.match(log, /ERRO: o config\.json não pôde ser usado/, nome + ": aviso no log");
            assert.match(log, /Acesso pela rede recusado/, nome);
            assert.ok(!/4321|senha-/.test(log), nome + ": o conteúdo do arquivo não vai para o log");
        } finally { srv.parar(); }
    }
});

test("config.json vazio, cortado ou apagado, com cópia: as configurações e o PIN voltam, e o arquivo com erro é guardado", async () => {
    for (const [nome, conteudo] of Object.entries({ "vazio": "", "cortado": TEXTO_CORTADO, "apagado": null })) {
        const srv = await ligarCom({ "config.json": conteudo, "config.json.bak": TEXTO_BOM });
        try {
            assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 401, nome + ": o PIN continua valendo");
            assert.deepStrictEqual(semIp(JSON.parse(ler(srv.dir, "config.json"))), CONFIG_BOM, nome + ": nada se perdeu");
            assert.strictEqual(JSON.parse((await pedir(srv, "/api/config")).txt).appName, "LOJA TESTE", nome);
            if (conteudo) assert.strictEqual(ler(srv.dir, "config.json.corrompido"), conteudo, "o arquivo com erro é guardado");
            else assert.ok(!existe(srv.dir, "config.json.corrompido"), nome + ": não há o que guardar");
            const log = await lerLog(srv.dir);
            assert.match(log, /recuperadas da cópia config\.json\.bak/, nome);
            assert.ok(!/4321|senha-/.test(log), nome + ": sem segredos no log");
        } finally { srv.parar(); }
    }
});

test("config.json que não pode ser lido: usa a cópia sem tocar no arquivo; sem cópia, a rede fica suspensa", async () => {
    let srv = await ligarCom({ "config.json": "pasta", "config.json.bak": TEXTO_BOM });
    try {
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 401, "o PIN da cópia vale");
        assert.strictEqual((await json(srv, "/api/config", { toastDuration: 7000 })).st, 500, "não grava sobre o que não conseguiu ler");
        assert.ok(fs.statSync(path.join(srv.dir, "config.json")).isDirectory(), "o arquivo não foi alterado");
        assert.strictEqual(ler(srv.dir, "config.json.bak"), TEXTO_BOM, "a cópia não foi alterada");
        assert.match(await lerLog(srv.dir), /não pôde ser lido \(falha de leitura: EISDIR\)/);
    } finally { srv.parar(); }
    srv = await ligarCom({ "config.json": "pasta", "config.json.bak": "{" });
    try {
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 503);
        assert.strictEqual((await pedir(srv, "/api/db-status")).st, 200);
    } finally { srv.parar(); }
    // Sem o arquivo, mas com uma cópia que não serve: havia uma configuração, e pode haver um PIN. Não é uma instalação nova.
    srv = await ligarCom({ "config.json": null, "config.json.bak": "{\"appName\": \"LO" });
    try {
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 503, "a rede não entra sem o PIN ser conferido");
        assert.strictEqual((await pedir(srv, "/api/db-status")).st, 200);
        assert.strictEqual((await json(srv, "/api/config", { toastDuration: 7000 })).st, 500);
        assert.ok(!existe(srv.dir, "config.json"), "não se cria um arquivo novo, sem o PIN");
        assert.strictEqual(ler(srv.dir, "config.json.bak"), "{\"appName\": \"LO", "a cópia fica como estava");
    } finally { srv.parar(); }
});

test("config.json corrigido com o servidor ligado: o acesso pela rede volta com o PIN; apagar o arquivo não libera nada", async () => {
    const srv = await ligarCom({ "config.json": TEXTO_CORTADO, "config.json.bak": null }, { RELATORIO_TESTE_RELER_MS: "150" });
    try {
        const estado = async () => (await pedir(srv, "/api/db-status", { cab: FORA })).st;
        assert.strictEqual(await estado(), 503);
        fs.rmSync(path.join(srv.dir, "config.json"));
        await esperar(700);
        assert.strictEqual(await estado(), 503, "arquivo apagado com o servidor ligado não abre a rede");
        // Um editor pode apagar o arquivo por um instante ao salvar: gravar nessa hora recomeçaria do zero e liberaria a rede sem o PIN.
        for (const [rota, corpo] of [["/api/config", { toastDuration: 7000 }], ["/api/pin", { escopo: "todos" }], ["/api/atualizacao/config", { ativa: false }]])
            assert.strictEqual((await json(srv, rota, corpo)).st, 500, rota + ": nada é gravado no lugar do arquivo que sumiu");
        await esperar(400);
        assert.ok(!existe(srv.dir, "config.json"), "não se cria um arquivo novo, sem o PIN");
        assert.strictEqual(await estado(), 503, "a rede continua suspensa");
        fs.writeFileSync(path.join(srv.dir, "config.json"), TEXTO_BOM);
        for (let i = 0; i < 30 && await estado() === 503; i++) await esperar(100);
        assert.strictEqual(await estado(), 401, "corrigido: volta a atender, pedindo o PIN");
        assert.strictEqual((await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=4321", cab: Object.assign({}, FORA, FORMULARIO) })).st, 303);
        assert.strictEqual(ler(srv.dir, "config.json.bak"), TEXTO_BOM, "a cópia passa a existir");
        assert.match(await lerLog(srv.dir), /config\.json lido com sucesso: acesso pela rede liberado, com o PIN de acesso/);
    } finally { srv.parar(); }
});

test("config.json estragado com o servidor ligado: salvar pela tela preserva tudo o que já existia", async () => {
    const srv = await ligarCom({ "config.json": TEXTO_BOM, "config.json.bak": null });
    try {
        const atual = () => semIp(JSON.parse(ler(srv.dir, "config.json")));
        // Com a cópia; depois, com os dois arquivos estragados (vale o que o servidor já tinha lido).
        for (const [nome, estragar] of [["só o arquivo", ["config.json"]], ["o arquivo e a cópia", ["config.json", "config.json.bak"]]]) {
            for (const f of estragar) fs.writeFileSync(path.join(srv.dir, f), "{\"appName\": \"LO");
            const r = await json(srv, "/api/config", { toastDuration: 7000 });
            assert.strictEqual(r.st, 200, nome + ": " + r.txt);
            assert.deepStrictEqual(atual(), Object.assign({}, CONFIG_BOM, { toastDuration: 7000 }), nome);
            assert.deepStrictEqual(semIp(JSON.parse(ler(srv.dir, "config.json.bak"))), atual(), nome + ": cópia refeita");
        }
        // Arquivo apagado com o servidor ligado: o PIN não se perde ao gravar outra opção.
        fs.rmSync(path.join(srv.dir, "config.json"));
        assert.strictEqual((await json(srv, "/api/config", { toastDuration: 8000 })).st, 200);
        assert.strictEqual(atual().pinAcesso, "4321");
        assert.strictEqual(atual().toastDuration, 8000);
        assert.deepStrictEqual(fs.readdirSync(srv.dir).filter(f => /\.tmp\d*$/.test(f)), [], "nenhum temporário fica para trás");
    } finally { srv.parar(); }
});

test("config.json com número iniciado por zero ou salvo em UTF-16 (Windows) continua sendo aceito, sem alterar os textos", async () => {
    let srv = await ligarCom({ "config.json": "{\"pollInterval\": 0250, \"appName\": \"LOJA 1: 08:05\", \"pinAcesso\": \"0123\"}", "config.json.bak": null });
    try {
        const c = JSON.parse((await pedir(srv, "/api/config")).txt);
        assert.strictEqual(c.pollInterval, 250);
        assert.strictEqual(c.appName, "LOJA 1: 08:05", "o texto entre aspas não é tocado");
        assert.strictEqual((await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=0123", cab: Object.assign({}, FORA, FORMULARIO) })).st, 303);
        assert.strictEqual(JSON.parse(ler(srv.dir, "config.json.bak")).appName, "LOJA 1: 08:05", "a cópia já fica com JSON válido");
    } finally { srv.parar(); }
    srv = await ligarCom({ "config.json": Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(TEXTO_BOM.replace("LOJA TESTE", "LOJA SÃO"), "utf16le")]), "config.json.bak": null });
    try {
        assert.strictEqual(JSON.parse((await pedir(srv, "/api/config")).txt).appName, "LOJA SÃO");
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 401);
        // O gerador só entende UTF-8: o arquivo é convertido na primeira gravação (ao ligar, quando há placa de rede).
        if (/maquinaIP detectado e salvo/.test(await lerLog(srv.dir))) assert.strictEqual(JSON.parse(ler(srv.dir, "config.json")).appName, "LOJA SÃO", "convertido ao ligar");
        assert.strictEqual((await json(srv, "/api/config", { toastDuration: 7000 })).st, 200);
        for (const nome of ["config.json", "config.json.bak"]) assert.deepStrictEqual(semIp(JSON.parse(ler(srv.dir, nome))), Object.assign({}, CONFIG_BOM, { appName: "LOJA SÃO", toastDuration: 7000 }), nome);
    } finally { srv.parar(); }
});

test("gravação do config.json: confirma no disco, insiste quando o Windows segura o arquivo e nunca esvazia o original com o disco cheio", () => {
    const fonte = ler(RAIZ_PROJETO, "servidor-relatorio.js");
    const ini = fonte.indexOf("var _dormirMs ="), fim = fonte.indexOf("// MAX_LOG_LINES é sobrescrito");
    assert.ok(ini > 0 && fim > ini, "trecho de _gravarArquivoAtomico não encontrado");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relatorio-grava-")), alvo = path.join(dir, "config.json");
    const preparar = trocas => {
        fs.writeFileSync(alvo, "ORIGINAL");
        const chamadas = [];
        const falso = Object.assign({}, fs, { fsyncSync: fd => { chamadas.push("fsync"); return fs.fsyncSync(fd); } }, trocas(chamadas));
        return { gravar: new Function("_fs", fonte.slice(ini, fim) + "; return _gravarArquivoAtomico;")(falso), chamadas };
    };
    const falha = codigo => { const e = new Error(codigo); e.code = codigo; throw e; };
    try {
        let t = preparar(() => ({}));
        assert.strictEqual(t.gravar(alvo, "NOVO", true), true);
        assert.deepStrictEqual(t.chamadas, ["fsync"], "os dados são confirmados no disco antes de trocar o arquivo");
        assert.strictEqual(ler(dir, "config.json"), "NOVO");
        // Antivírus segura o arquivo por um instante: a troca é repetida, sem escrita direta.
        t = preparar(c => ({ renameSync: (a, b) => { c.push("rename"); if (c.filter(x => x === "rename").length < 3) falha("EPERM"); fs.renameSync(a, b); } }));
        assert.strictEqual(t.gravar(alvo, "NOVO", true), true);
        assert.deepStrictEqual(t.chamadas, ["fsync", "rename", "rename", "rename"]);
        // Disco cheio, na escrita ou na confirmação: o original fica inteiro.
        for (const troca of [{ writeFileSync: () => falha("ENOSPC") }, { fsyncSync: () => falha("EIO") }]) {
            t = preparar(() => troca);
            assert.strictEqual(t.gravar(alvo, "NOVO", true), false);
            assert.strictEqual(ler(dir, "config.json"), "ORIGINAL", "o arquivo bom não foi tocado");
        }
        assert.deepStrictEqual(fs.readdirSync(dir), ["config.json"], "nenhum temporário fica para trás");
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ── Limite de tentativas do PIN ─────────────────────────────────────────────

// Envia os PINs ao mesmo tempo: todos os pedidos chegam antes de qualquer corpo terminar.
async function entrarJuntos(srv, pins, opcoes) {
    const o = opcoes || {};
    const envios = pins.map((pin, i) => {
        const corpo = "pin=" + pin + (o.admin ? "&admin=1" : "");
        let r;
        const resposta = new Promise((ok, erro) => {
            r = http.request({ host: "127.0.0.1", port: portaDe(srv), path: "/entrar", method: "POST", agent: false, localAddress: o.de ? o.de(i) : undefined,
                headers: Object.assign({ "Content-Length": corpo.length }, FORA, FORMULARIO) }, res => { res.resume(); res.on("end", () => ok(res.statusCode)); });
            r.on("error", erro);
        });
        r.write(corpo.slice(0, 5));
        return { resposta, terminar: () => r.end(corpo.slice(5)) };
    });
    await esperar(600);
    envios.forEach(e => e.terminar());
    const st = await Promise.all(envios.map(e => e.resposta));
    return st.reduce((soma, c) => { soma[c] = (soma[c] || 0) + 1; return soma; }, {});
}

test("PIN: envios simultâneos não contornam o limite por aparelho, nem no PIN de usuário nem no de administrador", async () => {
    for (const admin of [false, true]) {
        const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321", pinAdmin: "987654" }));
        try {
            const errados = Array.from({ length: 40 }, (_, i) => String(100000 + i));
            assert.deepStrictEqual(await entrarJuntos(srv, errados, { admin }), { 401: 10, 429: 30 }, "só 10 PINs são avaliados");
            assert.deepStrictEqual(await entrarJuntos(srv, [admin ? "987654" : "4321"], { admin }), { 429: 1 }, "bloqueado, nem o certo entra");
        } finally { srv.parar(); }
    }
});

test("PIN: envios simultâneos também não contornam o limite somado de todos os aparelhos", async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321" }));
    try {
        // 10 aparelhos com 9 erros cada (nenhum chega ao limite próprio): a soma para em 60.
        const errados = Array.from({ length: 90 }, () => "0000");
        assert.deepStrictEqual(await entrarJuntos(srv, errados, { de: i => "127.0.0." + (10 + i % 10) }), { 401: 60, 429: 30 });
    } finally { srv.parar(); }
});

test("PIN: quem acerta não gasta tentativas, mesmo com muitos aparelhos entrando ao mesmo tempo", async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321", pinAdmin: "987654" }));
    try {
        assert.deepStrictEqual(await entrarJuntos(srv, Array.from({ length: 70 }, () => "4321")), { 303: 70 });
        assert.deepStrictEqual(await entrarJuntos(srv, Array.from({ length: 20 }, () => "987654"), { admin: true }), { 303: 20 });
        assert.deepStrictEqual(await entrarJuntos(srv, ["0000", "0000", "4321", "4321"]), { 303: 2, 401: 2 }, "erros abaixo do limite não travam os acertos");
    } finally { srv.parar(); }
});

test("PIN e configurações: o endereço de volta nunca é uma rota da API, escrita de qualquer forma", async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321" }));
    try {
        const entrar = async volta => (await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=4321&volta=" + encodeURIComponent(volta), cab: Object.assign({}, FORA, FORMULARIO) })).h.location;
        const voltar = async v => /data-voltar="([^"]*)"/.exec((await pedir(srv, "/config?voltar=" + encodeURIComponent(v))).txt)[1].replace(/&amp;/g, "&");
        for (const v of ["/api/encerrar", "/API/encerrar", "/api", "/x/../api/restart", "/%2e%2e/api/encerrar", "/./api/navigate/hoje?x=1", "//api/encerrar", "/\\api/encerrar", "/x/..//api/encerrar", "http://site-externo.exemplo/", "//site-externo.exemplo/", "/\tapi/encerrar"]) {
            assert.strictEqual(await entrar(v), "/", "PIN: " + v);
            assert.strictEqual(await voltar(v), "/", "configurações: " + v);
        }
        for (const v of ["/", "/periodo?i=2026-01-01&f=2026-01-31", "/apigee", "/painel/exemplo/?x=/api/encerrar"]) {
            assert.strictEqual(await entrar(v), v, "PIN: " + v);
            assert.strictEqual(await voltar(v), v, "configurações: " + v);
        }
        // O link pronto de outro site também não leva o comando para dentro do formulário.
        const pagina = await pedir(srv, "/entrar?volta=" + encodeURIComponent("/api/encerrar"), { cab: FORA });
        assert.match(pagina.txt, /name="volta" value="\/"/);
    } finally { srv.parar(); }
});

test("PIN: a chave dos aparelhos que não pôde ser lida nunca é trocada no disco", async () => {
    const fonte = ler(RAIZ_PROJETO, "servidor-relatorio.js");
    const ini = fonte.indexOf("var _pinLerSegredo ="), fim = fonte.indexOf("// Onde o PIN é pedido (v2.45.0)");
    assert.ok(ini > 0 && fim > ini, "trecho de _pinLerSegredo não encontrado");
    const chave = "ab".repeat(32), falha = codigo => { const e = new Error(codigo); e.code = codigo; throw e; };
    const executar = leitura => {
        const gravadas = [], avisos = []; let n = 0;
        const fsFalso = { readFileSync: () => leitura(++n), existsSync: () => true };
        const lerSegredo = new Function("fs", "path", "require", "_dormirMs", "_gravarArquivoAtomico", "logTs", "__dirname", "__filename", fonte.slice(ini, fim) + "; return _pinLerSegredo;")(
            fsFalso, path, require, () => {}, (arq, txt) => { gravadas.push(txt.trim()); return true; }, m => avisos.push(m), "/pasta", "/pasta/servidor.js");
        return { lida: lerSegredo(), gravadas, avisos };
    };
    let r = executar(n => n < 4 ? falha("EBUSY") : chave + "\n");
    assert.deepStrictEqual([r.lida, r.gravadas, r.avisos], [chave, [], []], "falha passageira: a mesma chave, sem gravar");
    r = executar(() => falha("EBUSY"));
    assert.match(r.lida, /^[a-f0-9]{64}$/, "o servidor continua protegido com uma chave provisória");
    assert.deepStrictEqual(r.gravadas, [], "o arquivo que existe não é substituído");
    assert.match(r.avisos.join(), /não foi possível ler o arquivo pin-segredo\.key \(EBUSY\)/);
    for (const leitura of [() => falha("ENOENT"), () => "conteúdo inválido"]) {
        r = executar(leitura);
        assert.deepStrictEqual(r.gravadas, [r.lida], "ausente ou inválida: a chave nova é gravada");
    }
    // O servidor de verdade: liga, pede o PIN e aceita quem acerta.
    const srv = await ligarCom({ "config.json": TEXTO_BOM, "pin-segredo.key": "pasta" });
    try {
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: FORA })).st, 401);
        const entrou = await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=4321", cab: Object.assign({}, FORA, FORMULARIO) });
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: Object.assign({ Cookie: cookieDe(entrou) }, FORA) })).st, 200);
        assert.match(await lerLog(srv.dir), /não foi possível ler o arquivo pin-segredo\.key/);
    } finally { srv.parar(); }
});

// ── Endereço digitado (Host) ────────────────────────────────────────────────

test("endereço: IP, nome do computador, nomes sem ponto, .local, Tailscale e a lista do config.json são aceitos; os demais, recusados", async () => {
    const srv = await iniciarServidor(montarPasta({ appName: "LOJA SECRETA", enderecosPermitidos: ["https://relatorios.loja.exemplo:8443/", "*.rede.exemplo"] }));
    try {
        const com = (host, caminho, cab) => pedir(srv, caminho || "/api/db-status", { cab: Object.assign({ Host: host }, cab || {}) });
        for (const host of ["localhost:7734", "127.0.0.1", "192.168.0.10:7734", "100.64.0.9:7734", "[::1]:7734", "[fd7a:115c:a1e0::1]", os.hostname(), os.hostname().toUpperCase() + ":7734", "caixa01", "CAIXA01:7734",
            "caixa01.local", "caixa01.local.", "caixa01.lan:7734", "pc-loja.tailabc12.ts.net:7734", "PC-LOJA.tailabc12.ts.net", "relatorios.loja.exemplo:8443", "filial.rede.exemplo"]) {
            assert.strictEqual((await com(host)).st, 200, host + " deve ser aceito");
        }
        const recusados = ["site-externo.exemplo", "site-externo.exemplo:7734", "127.0.0.1.site.exemplo", "192.168.0.10.site.exemplo", "localhost.site.exemplo", "caixa01.site.exemplo", os.hostname() + ".site.exemplo",
            "pc.ts.net.exemplo", "xts.net", "xlocal.exemplo", "rede.exemplo", "outro.loja.exemplo", "xrelatorios.loja.exemplo"];
        for (const host of recusados) {
            const r = await com(host);
            assert.strictEqual(r.st, 403, host + " deve ser recusado");
            assert.match(JSON.parse(r.txt).erro, /enderecosPermitidos/, "a recusa diz como liberar");
        }
        // Página: texto claro, sem o nome da loja nem do computador (o site estranho consegue ler esta resposta).
        const pagina = await com("site-externo.exemplo", "/");
        assert.strictEqual(pagina.st, 403);
        assert.match(pagina.h["content-type"], /text\/html/);
        assert.match(pagina.txt, /Endereço não reconhecido/);
        assert.ok(!pagina.txt.includes("LOJA SECRETA") && !pagina.txt.includes(os.hostname() + "<"), "nada sobre a loja");
        for (const rota of ["/entrar", "/favicon.png", "/api/config", "/api/encerrar", "/periodo"]) assert.strictEqual((await com("site-externo.exemplo", rota, { Origin: "http://site-externo.exemplo", "Sec-Fetch-Site": "same-origin", "X-Cliente": "Tela" })).st, 403, rota);
        // Cabeçalho de túnel inventado pela página não abre exceção quando não há PIN.
        assert.strictEqual((await com("site-externo.exemplo", "/api/db-status", FORA)).st, 403);
    } finally { srv.parar(); }
});

test("endereço: as recusas aparecem no log uma vez por endereço, sem enchê-lo", async () => {
    const dir = montarPasta();
    const srv = await iniciarServidor(dir);
    try {
        for (let i = 0; i < 30; i++) await pedir(srv, "/api/db-status", { cab: { Host: "insistente.exemplo" } });
        for (let i = 0; i < 60; i++) await pedir(srv, "/api/db-status", { cab: { Host: "variado" + i + ".exemplo" } });
        const log = await lerLog(dir);
        assert.strictEqual(log.split("(insistente.exemplo)").length - 1, 1, "uma linha por endereço");
        assert.match(log, /\[SEGURANCA\] Acesso recusado: endereço não reconhecido/);
        assert.ok(log.split("endereço não reconhecido").length - 1 <= 20, "endereços variados também têm limite");
    } finally { srv.parar(); }
});

test("endereço: domínio próprio por túnel continua funcionando com o PIN ligado, porque o PIN já protege", async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321" }));
    try {
        const tunel = Object.assign({ Host: "loja.exemplo.com" }, FORA);
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: tunel })).st, 401, "pede o PIN");
        const r = await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=4321", cab: Object.assign({}, tunel, FORMULARIO) });
        assert.strictEqual(r.st, 303);
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: Object.assign({ Cookie: cookieDe(r) }, tunel) })).st, 200);
        // Sem os cabeçalhos do túnel (página estranha no próprio computador do servidor, que não pede PIN): recusado.
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: { Host: "loja.exemplo.com" } })).st, 403);
        assert.strictEqual((await pedir(srv, "/api/db-status", { cab: { Host: "loja.exemplo.com", Cookie: cookieDe(r) } })).st, 403);
    } finally { srv.parar(); }
});

test("endereço: com o PIN ligado, um aparelho da rede não escapa da conferência enviando X-Forwarded-For", async () => {
    for (const origem of ["192.168.77.5", "100.64.0.9", "203.0.113.9"]) {   // rede local, Tailscale e internet
        const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321" }), { RELATORIO_TESTE_IP: origem });
        try {
            for (const marca of ["X-Forwarded-For", "Forwarded", "X-Real-IP", "X-Forwarded-Host", "CF-Connecting-IP"]) {
                for (const caminho of ["/api/db-status", "/entrar"]) {
                    const r = await pedir(srv, caminho, { cab: { Host: "site-externo.exemplo", [marca]: "127.0.0.1" } });
                    assert.strictEqual(r.st, 403, origem + " com " + marca + " em " + caminho);
                }
            }
            assert.match((await pedir(srv, "/api/db-status", { cab: Object.assign({ Host: "site-externo.exemplo" }, FORA) })).txt, /Endereço não reconhecido/);
            // Pelo endereço do servidor, o mesmo aparelho continua entrando com o PIN.
            const host = { Host: "192.168.77.1:7734" };
            assert.strictEqual((await pedir(srv, "/api/db-status", { cab: Object.assign({}, host, FORA) })).st, 401, "pede o PIN");
            const entrou = await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=4321", cab: Object.assign({}, host, FORA, FORMULARIO) });
            assert.strictEqual((await pedir(srv, "/api/db-status", { cab: Object.assign({ Cookie: cookieDe(entrou) }, host, FORA) })).st, 200);
        } finally { srv.parar(); }
    }
});

// ── Comandos acionados por outro site ───────────────────────────────────────

test("comandos: outro site não os aciona em http pela rede (sem Sec-Fetch-Site); bandeja, api.ps1 e telas continuam funcionando", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const mesma = "http://127.0.0.1:" + portaDe(srv);
        const com = (rota, cab, metodo) => pedir(srv, rota, { metodo: metodo || "GET", cab });
        const comandos = ["/api/navigate/hoje", "/api/navigate/config", "/api/navigate/hash/periodo", "/api/navigate/hash/config", "/api/navigate/foco", "/api/navigate/selecionar-fdb",
            "/api/navigate/periodo/2026-01-01/2026-01-31", "/api/navigate/tema/ultra-dark", "/api/navigate/recarregar"];
        for (const rota of comandos) {
            for (const [caso, cab] of Object.entries({
                "navegador sem nenhuma indicação": { "User-Agent": NAVEGADOR },
                "página de outro site": { "User-Agent": NAVEGADOR, Referer: "http://site-externo.exemplo/pagina" },
                "outra porta do mesmo computador": { "User-Agent": NAVEGADOR, Referer: "http://127.0.0.1:1/" },
                "outro sistema no mesmo endereço": { "User-Agent": NAVEGADOR, "Sec-Fetch-Site": "same-site" },
                "outro site em https": { "User-Agent": NAVEGADOR, "Sec-Fetch-Site": "cross-site" },
                "origem externa com X-Cliente": { "User-Agent": NAVEGADOR, "X-Cliente": "Bandeja", Origin: "http://site-externo.exemplo" }
            })) assert.strictEqual((await com(rota, cab)).st, 403, rota + ": " + caso);
            for (const [caso, cab] of Object.entries({
                "bandeja nova e api.ps1": { "User-Agent": BANDEJA_ANTIGA, "X-Cliente": "Bandeja" },
                "bandeja antiga durante a atualização": { "User-Agent": BANDEJA_ANTIGA },
                "programa sem User-Agent": {},
                "tela do sistema": { "User-Agent": NAVEGADOR, "X-Cliente": "Tela" },
                "página deste servidor em http": { "User-Agent": NAVEGADOR, Referer: mesma + "/" },
                "página deste servidor em https ou localhost": { "User-Agent": NAVEGADOR, "Sec-Fetch-Site": "same-origin" },
                "endereço digitado no computador do servidor": { "User-Agent": NAVEGADOR, "Sec-Fetch-Site": "none" }
            })) assert.strictEqual((await com(rota, cab)).st, 200, rota + ": " + caso);
        }
        // Outras formas de escrever o mesmo caminho e o método HEAD não escapam da conferência.
        const externo = { "User-Agent": NAVEGADOR, "Sec-Fetch-Site": "cross-site" };
        for (const forma of ["//x/api/navigate/hoje", "/x/../api/navigate/hoje", "/./api/navigate/hoje?x=1", "http://qualquer/api/navigate/hoje", "/\\x/api/navigate/hoje"]) assert.strictEqual((await com(forma, externo)).st, 403, forma);
        assert.strictEqual((await com("/api/navigate/hoje", { "User-Agent": NAVEGADOR }, "HEAD")).st, 403, "HEAD");
        const aviso = cab => pedir(srv, "/api/navigate/aviso", { metodo: "POST", corpo: "{\"msg\":\"teste\"}", cab: Object.assign({ "Content-Type": "text/plain" }, cab) });
        assert.strictEqual((await aviso({ "User-Agent": NAVEGADOR })).st, 403);
        assert.strictEqual((await aviso({ "User-Agent": NAVEGADOR, "X-Cliente": "Bandeja" })).st, 200);
        // /atualizar é uma página comum (favoritos e botão Atualizar): só é recusada quando vem mesmo de outro site.
        assert.strictEqual((await com("/atualizar", { "User-Agent": NAVEGADOR })).st, 302);
        assert.strictEqual((await com("/atualizar", externo)).st, 403);
        assert.strictEqual((await com("//x/atualizar", externo)).st, 403);
    } finally { srv.parar(); }
});

test("comandos: encerrar, reiniciar e abrir o seletor não são acionados por outro site; a bandeja antiga encerra normalmente", async () => {
    for (const [rota, cab] of [["/api/encerrar?origem=tray", { "User-Agent": BANDEJA_ANTIGA }], ["/api/restart", { "User-Agent": BANDEJA_ANTIGA, "X-Cliente": "Bandeja" }]]) {
        const srv = await iniciarServidor(montarPasta());
        let codigo = null;
        srv.proc.on("exit", c => { codigo = c; });
        try {
            for (const alvo of ["/api/encerrar", "/api/restart", "/api/abrir-picker-fdb"]) {
                assert.strictEqual((await pedir(srv, alvo, { cab: { "User-Agent": NAVEGADOR } })).st, 403, alvo);
                assert.strictEqual((await pedir(srv, alvo, { cab: { "User-Agent": NAVEGADOR, Referer: "http://site-externo.exemplo/" } })).st, 403, alvo);
            }
            await esperar(1200);
            assert.strictEqual(codigo, null, "o servidor continua ligado");
            assert.strictEqual((await pedir(srv, rota, { cab })).st, 200, rota);
            for (let i = 0; i < 40 && codigo === null; i++) await esperar(100);
            assert.strictEqual(codigo, 0, rota + ": o servidor encerrou");
        } finally { srv.parar(); }
    }
});

// ── Limites por aparelho e informações ──────────────────────────────────────

test("registro de erros da tela: um aparelho com defeito não gasta o limite dos outros", async () => {
    const dir = montarPasta();
    const srv = await iniciarServidor(dir);
    try {
        const erro = (de, msg) => pedir(srv, "/api/log-error", { metodo: "POST", corpo: JSON.stringify({ msg }), de, cab: { "Content-Type": "application/json" } });
        for (let i = 0; i < 60; i++) assert.strictEqual((await erro("127.0.0.21", "DEFEITO-A")).st, 204);
        for (let i = 0; i < 4; i++) await erro("127.0.0.22", "DEFEITO-B");
        const log = await lerLog(dir);
        assert.strictEqual(log.split("DEFEITO-A").length - 1, 10, "10 por minuto do mesmo aparelho");
        assert.strictEqual(log.split("DEFEITO-B").length - 1, 4, "o outro aparelho continua registrando");
    } finally { srv.parar(); }
});

test("aparelhos: a marca que as telas enviam (X-Cliente: Tela) não vira nome do aparelho; a do api.ps1 continua valendo", async () => {
    const srv = await iniciarServidor(montarPasta(), { RELATORIO_DISP_LOCAL: "1" });
    try {
        await pedir(srv, "/api/db-status", { de: "127.0.0.41", cab: { "X-Cliente": "Tela", "User-Agent": NAVEGADOR } });
        await pedir(srv, "/api/db-status", { de: "127.0.0.42", cab: { "X-Cliente": "CAIXA-1/fulano" } });
        const lista = JSON.parse((await pedir(srv, "/api/dispositivos")).txt).dispositivos, de = ip => lista.find(d => d.ip === ip);
        assert.ok(de("127.0.0.41").nome !== "Tela" && de("127.0.0.41").nomeFonte !== "api.ps1", JSON.stringify(de("127.0.0.41")));
        assert.deepStrictEqual([de("127.0.0.42").nome, de("127.0.0.42").nomeFonte], ["CAIXA-1/fulano", "api.ps1"]);
    } finally { srv.parar(); }
});

test("/api/info: pasta, banco, nome do computador e processo só para quem pode gerir o servidor", async () => {
    const reservados = ["computador", "pid", "pasta", "banco"];
    const comuns = ["ok", "servidor", "gerador", "node", "sistema", "ligadoHa", "memoriaMB", "porta", "ip", "abasConectadas"];
    const dir = montarPasta();
    let srv = await iniciarServidor(dir);
    try {
        const tudo = JSON.parse((await pedir(srv, "/api/info")).txt);
        for (const k of comuns.concat(reservados)) assert.ok(k in tudo, "a bandeja recebe " + k);
        const r = await pedir(srv, "/api/info", { cab: FORA });
        for (const k of comuns) assert.ok(k in JSON.parse(r.txt), "a tela de fora continua recebendo " + k);
        for (const k of reservados) assert.ok(!(k in JSON.parse(r.txt)), k + " não vai para fora");
        assert.ok(!r.txt.includes(dir) && !r.txt.includes("teste.fdb"), "nenhum caminho na resposta");
    } finally { srv.parar(); }
    for (const [ip, vale] of [["100.64.0.9", false], ["192.168.77.5", true]]) {
        srv = await iniciarServidor(montarPasta(), { RELATORIO_TESTE_IP: ip });
        try { assert.strictEqual("pasta" in JSON.parse((await pedir(srv, "/api/info")).txt), vale, ip); } finally { srv.parar(); }
    }
});

test("telas em tempo real: no máximo 40 por endereço, sem impedir os outros aparelhos, e a vaga volta ao fechar", async () => {
    const srv = await iniciarServidor(montarPasta());
    const abertas = [];
    const abrir = de => new Promise((ok, erro) => {
        const r = http.get({ host: "127.0.0.1", port: portaDe(srv), path: "/api/events", localAddress: de, agent: false }, res => { res.on("error", () => {}); if (res.statusCode === 200) abertas.push(r); else res.resume(); ok(res.statusCode); });
        r.on("error", erro);
    });
    try {
        const st = await Promise.all(Array.from({ length: 45 }, () => abrir("127.0.0.31")));
        assert.strictEqual(st.filter(c => c === 200).length, 40);
        assert.strictEqual(st.filter(c => c === 503).length, 5);
        assert.strictEqual(await abrir("127.0.0.32"), 200, "outro aparelho continua conectando");
        abertas[0].on("error", () => {}); abertas[0].destroy();
        let volta = 503;
        for (let i = 0; i < 20 && volta !== 200; i++) { await esperar(100); volta = await abrir("127.0.0.31"); }
        assert.strictEqual(volta, 200, "a vaga é liberada");
    } finally { abertas.forEach(r => { r.on("error", () => {}); r.destroy(); }); srv.parar(); }
});

// ── Sessão de administrador ─────────────────────────────────────────────────

test("administrador: Sair cancela só a sessão daquele aparelho, mesmo copiada, e continua cancelada depois de reiniciar", async () => {
    const dir = montarPasta({ pinAcesso: "4321", pinAdmin: "987654" });
    let srv = await iniciarServidor(dir);
    const rota = async (ck, caminho, metodo) => pedir(srv, caminho || "/api/pin", { metodo: metodo || "GET", cab: Object.assign({ Cookie: ck }, FORA) });
    const entrar = async () => cookieDe(await pedir(srv, "/entrar", { metodo: "POST", corpo: "pin=987654", cab: Object.assign({}, FORA, FORMULARIO) }));
    let a, b;
    try {
        a = await entrar(); b = await entrar();
        assert.notStrictEqual(a, b, "cada aparelho tem a própria sessão");
        assert.strictEqual((await rota(a)).st, 200);
        const sair = await rota(a, "/sair-admin", "POST");
        assert.match(String(sair.h["set-cookie"]), /fdb_adm=;.*Max-Age=0/);
        assert.strictEqual((await rota(a)).st, 401, "o código copiado deixa de valer");
        assert.strictEqual((await rota(b)).st, 200, "o outro administrador continua conectado");
        // Validade e assinatura não podem ser alteradas no próprio código.
        const [id, ate, sinal] = b.split("=")[1].split(".");
        for (const falso of [[id, String(+ate + 1), sinal], [a.split("=")[1].split(".")[0], ate, sinal], [id, ate, "0".repeat(64)], [id, ate, ""]]) assert.strictEqual((await rota("fdb_adm=" + falso.join("."))).st, 401);
        assert.ok(!ler(dir, "pin-sessoes.json").includes(sinal), "o arquivo não guarda códigos válidos");
    } finally { srv.parar(); }
    await esperar(300);
    srv = await iniciarServidor(dir);
    try {
        assert.strictEqual((await rota(a)).st, 401, "continua cancelada depois de reiniciar");
        assert.strictEqual((await rota(b)).st, 200, "a outra sobrevive ao reinício");
        // Trocar o PIN cancela todas; voltar ao PIN antigo não as ressuscita.
        const trocar = pin => json(srv, "/api/pin", { pinAdmin: pin });
        assert.strictEqual((await trocar("112233")).st, 200);
        assert.strictEqual((await rota(b)).st, 401);
        assert.strictEqual((await trocar("987654")).st, 200);
        assert.strictEqual((await rota(b)).st, 401, "a sessão antiga não volta com o PIN antigo");
        assert.strictEqual((await rota(await entrar())).st, 200);
    } finally { srv.parar(); }
});

test("administrador: quem entrou antes da atualização continua conectado e recebe a sessão nova ao abrir uma página", async () => {
    const dir = montarPasta({ pinAcesso: "4321", pinAdmin: "987654" });
    const chave = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(path.join(dir, "pin-segredo.key"), chave + "\n");
    const assinar = texto => crypto.createHmac("sha256", chave).update(texto).digest("hex");
    const antigo = "fdb_adm=" + assinar("admin:987654");
    let srv = await iniciarServidor(dir);
    const rota = (ck, caminho) => pedir(srv, caminho || "/api/pin", { cab: Object.assign({ Cookie: ck }, FORA) });
    try {
        const api = await rota(antigo);
        assert.strictEqual(api.st, 200, "o código antigo ainda vale");
        const pagina = await rota(antigo, "/config");
        const cookies = pagina.h["set-cookie"] || [];
        const novo = String(cookies.find(c => c.startsWith("fdb_adm=")) || "").split(";")[0];
        assert.match(novo, /^fdb_adm=[a-f0-9]{32}\.\d+\.[a-f0-9]{64}$/, "sessão nova");
        assert.ok(cookies.some(c => c.startsWith("fdb_ap=")), "o cookie do aparelho não é perdido: " + cookies);
        assert.strictEqual((await rota(novo)).st, 200);
        assert.ok(!((await rota(novo, "/config")).h["set-cookie"] || []).some(c => c.startsWith("fdb_adm=")), "a sessão nova não é trocada a cada página");
        // Sessão vencida: assinada corretamente, mas fora da validade.
        const id = "ab".repeat(16), ontem = Date.now() - 86400000;
        assert.strictEqual((await rota("fdb_adm=" + id + "." + ontem + "." + assinar("sessao:0:" + id + ":" + ontem + ":987654"))).st, 401, "vencida");
    } finally { srv.parar(); }
    // Passado o prazo de adaptação, o código antigo (igual em todos os aparelhos) deixa de valer.
    await esperar(300);
    const sessoes = JSON.parse(ler(dir, "pin-sessoes.json"));
    assert.ok(sessoes.legadoAte > Date.now() + 50 * 86400000 && sessoes.legadoAte < Date.now() + 70 * 86400000, "prazo de cerca de 60 dias");
    fs.writeFileSync(path.join(dir, "pin-sessoes.json"), JSON.stringify(Object.assign(sessoes, { legadoAte: Date.now() - 1000 })));
    srv = await iniciarServidor(dir);
    try { assert.strictEqual((await rota(antigo)).st, 401); } finally { srv.parar(); }
    // Lista de sessões estragada: por segurança, todos digitam o PIN novamente, e o servidor liga.
    await esperar(300);
    fs.writeFileSync(path.join(dir, "pin-sessoes.json"), "{\"gera");
    srv = await iniciarServidor(dir);
    try {
        assert.strictEqual((await rota(antigo)).st, 401);
        assert.match(await lerLog(dir), /pin-sessoes\.json não pôde ser usado/);
    } finally { srv.parar(); }
});

// Servidor com uma lista de sessões real em pin-sessoes.json; depois, o arquivo é trocado por uma pasta (leitura impossível).
async function comSessoesIlegiveis() {
    const dir = montarPasta({ pinAcesso: "4321", pinAdmin: "987654" }), arq = path.join(dir, "pin-sessoes.json");
    const t = { dir, arq, srv: await iniciarServidor(dir) };
    t.rota = (ck, caminho, metodo) => pedir(t.srv, caminho || "/api/pin", { metodo: metodo || "GET", cab: Object.assign({ Cookie: ck }, FORA) });
    t.entrar = async pin => cookieDe(await pedir(t.srv, "/entrar", { metodo: "POST", corpo: "pin=" + (pin || "987654"), cab: Object.assign({}, FORA, FORMULARIO) }));
    t.sair = async (ck, pin) => assert.strictEqual((await t.rota([pin, ck].filter(Boolean).join("; "), "/sair-admin", "POST")).st, 200);
    t.ids = () => Object.keys(JSON.parse(ler(dir, "pin-sessoes.json")).revogadas).sort();
    t.id = ck => ck.split("=")[1].split(".")[0];
    try {
        t.a = await t.entrar(); t.b = await t.entrar(); t.cancelada = await t.entrar();
        await t.sair(t.cancelada);
    } finally { t.srv.parar(); }
    await esperar(300);
    t.texto = ler(dir, "pin-sessoes.json");
    assert.deepStrictEqual(t.ids(), [t.id(t.cancelada)]);
    fs.unlinkSync(arq); fs.mkdirSync(arq);
    t.srv = await iniciarServidor(dir);
    // O arquivo volta a poder ser lido; o servidor tenta no máximo uma vez por segundo.
    t.voltar = async conteudo => { fs.rmdirSync(arq); if (conteudo !== null) fs.writeFileSync(arq, conteudo === undefined ? t.texto : conteudo); await esperar(1100); };
    return t;
}

test("administrador: pin-sessoes.json que não pôde ser lido ao ligar não é regravado, e ninguém precisa digitar o PIN novamente", async () => {
    const t = await comSessoesIlegiveis();
    let provisoria, definitiva;
    try {
        for (const ck of [t.a, t.b, t.cancelada]) assert.strictEqual((await t.rota(ck)).st, 401, "sem a lista, nenhum código antigo é aceito: pode ter sido cancelado");
        assert.ok(fs.statSync(t.arq).isDirectory(), "o arquivo não é substituído");
        const log = await lerLog(t.dir);
        assert.match(log, /pin-sessoes\.json não pôde ser lido \(falha de leitura: \w+\) e não foi alterado/);
        assert.doesNotMatch(log, /precisarão digitar o PIN novamente/);
        // Enquanto isso, o PIN continua funcionando, e "Sair" também.
        provisoria = await t.entrar();
        assert.strictEqual((await t.rota(provisoria)).st, 200, "quem digita o PIN entra");
        const outra = await t.entrar();
        await t.sair(outra);
        assert.strictEqual((await t.rota(outra)).st, 401);
        await t.sair(t.b, await t.entrar("4321"));   // o código ainda não pode ser conferido, mas o encerramento fica anotado
        assert.ok(fs.statSync(t.arq).isDirectory() && !fs.readdirSync(t.arq).length, "nada é gravado enquanto isso");

        await t.voltar();
        assert.strictEqual((await t.rota(t.a)).st, 200, "volta a ser aceito, sem digitar o PIN");
        assert.strictEqual((await t.rota(t.cancelada)).st, 401, "o que já tinha sido cancelado continua cancelado");
        assert.strictEqual((await t.rota(t.b)).st, 401, "o encerrado no intervalo também");
        assert.strictEqual((await t.rota(outra)).st, 401);
        assert.deepStrictEqual(t.ids(), [t.cancelada, t.b, outra].map(t.id).sort());
        assert.strictEqual(JSON.parse(ler(t.dir, "pin-sessoes.json")).geracao, JSON.parse(t.texto).geracao, "a geração é a mesma");
        assert.match(await lerLog(t.dir), /pin-sessoes\.json lido com sucesso/);
        // Quem entrou no intervalo continua conectado e recebe a sessão definitiva ao abrir uma página.
        const novo = ((await t.rota(provisoria, "/config")).h["set-cookie"] || []).find(c => c.startsWith("fdb_adm="));
        assert.ok(novo, "sessão definitiva no lugar da provisória");
        definitiva = novo.split(";")[0];
        assert.ok(!((await t.rota(definitiva, "/config")).h["set-cookie"] || []).some(c => c.startsWith("fdb_adm=")), "trocada uma vez só");
    } finally { t.srv.parar(); }
    await esperar(300);
    t.srv = await iniciarServidor(t.dir);
    try {
        for (const [ck, st] of [[t.a, 200], [definitiva, 200], [t.b, 401], [t.cancelada, 401]]) assert.strictEqual((await t.rota(ck)).st, st, "depois de reiniciar");
    } finally { t.srv.parar(); }
});

test("administrador: com pin-sessoes.json ilegível, a troca do PIN cancela as sessões anteriores, e um arquivo perdido não é aceito como novo", async () => {
    let t = await comSessoesIlegiveis();
    try {
        const local = pin => json(t.srv, "/api/pin", { pinAdmin: pin });
        assert.strictEqual((await local("112233")).st, 200);
        assert.strictEqual((await local("987654")).st, 200, "volta ao PIN antigo");
        const nova = await t.entrar();
        await t.voltar();
        assert.strictEqual((await t.rota(t.a)).st, 401, "a sessão anterior à troca não volta com o PIN antigo");
        assert.strictEqual((await t.rota(nova)).st, 200, "a de depois da troca continua");
        const lista = JSON.parse(ler(t.dir, "pin-sessoes.json"));
        assert.deepStrictEqual([lista.geracao, lista.legadoAte, lista.provisoria], [JSON.parse(t.texto).geracao + 1, 0, undefined]);
    } finally { t.srv.parar(); }
    for (const conteudo of ["{\"gera", null]) {   // voltou com erro ou sumiu: não há como saber quais foram encerradas
        t = await comSessoesIlegiveis();
        try {
            const nova = await t.entrar();
            await t.voltar(conteudo);
            assert.strictEqual((await t.rota(t.a)).st, 401);
            assert.strictEqual((await t.rota(nova)).st, 200, "quem acabou de digitar o PIN continua conectado");
            assert.strictEqual(JSON.parse(ler(t.dir, "pin-sessoes.json")).legadoAte, 0, "nem o código antigo é aceito");
            assert.match(await lerLog(t.dir), /pin-sessoes\.json não pôde ser usado; os administradores precisarão digitar o PIN novamente/);
        } finally { t.srv.parar(); }
    }
});

// ── Instalador, arquivos do Windows e listas ────────────────────────────────

// Executa o auxiliar do instalador de verdade, numa pasta só dele.
const auxiliar = (dir, acao, nome) => new Promise((ok, falha) => {
    const p = spawn(process.execPath, [path.join(dir, "_config-instalador.js"), acao], { env: Object.assign({}, process.env, { REL_NOVO_NOME: nome || "" }) });
    const r = { st: null, saida: "", erro: "" };
    p.stdout.setEncoding("utf8").on("data", t => { r.saida += t; });
    p.stderr.setEncoding("utf8").on("data", t => { r.erro += t; });
    p.on("error", falha);
    p.on("close", st => { r.st = st; ok(r); });
});
function pastaDoInstalador(arquivos) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relatorio-instala-"));
    fs.copyFileSync(path.join(RAIZ_PROJETO, "_config-instalador.js"), path.join(dir, "_config-instalador.js"));
    for (const [nome, conteudo] of Object.entries(arquivos || {})) { if (conteudo === "pasta") fs.mkdirSync(path.join(dir, nome)); else fs.writeFileSync(path.join(dir, nome), conteudo); }
    return dir;
}

test("instalador: config.json vazio, com erro ou em uso nunca é regravado só com nome e porta", async () => {
    const casos = { "vazio": "", "só espaços": " \r\n ", "zerado pela queda de energia": "\0".repeat(200), "cortado": TEXTO_CORTADO, "null": "null", "lista": "[1]", "em uso": "pasta" };
    await Promise.all(Object.entries(casos).map(async ([caso, conteudo]) => {
        const intacto = dir => conteudo === "pasta" ? fs.statSync(path.join(dir, "config.json")).isDirectory() : ler(dir, "config.json") === conteudo;
        // Sem cópia: o instalador para (código 3) e nada é criado nem alterado.
        let dir = pastaDoInstalador({ "config.json": conteudo });
        for (const acao of ["nome", "gravar-nome"]) {
            const r = await auxiliar(dir, acao, "LOJA NOVA");
            assert.strictEqual(r.st, 3, caso + ": " + acao);
            assert.match(r.erro, /config\.json/);
            assert.ok(!/4321|senha-/.test(r.erro + r.saida), caso + ": o conteúdo do arquivo não aparece na tela");
        }
        assert.ok(intacto(dir), caso + ": o arquivo fica exatamente como estava");
        assert.strictEqual((await auxiliar(dir, "porta")).saida, "7734", caso + ": sem nada legível, vale a porta padrão");
        assert.deepStrictEqual(fs.readdirSync(dir).sort(), ["_config-instalador.js", "config.json"], caso + ": nada é criado");
        // Com cópia: o nome e a porta vêm dela, e a instalação segue sem gravar nada.
        dir = pastaDoInstalador({ "config.json": conteudo, "config.json.bak": JSON.stringify(Object.assign({}, CONFIG_BOM, { porta: 8081 })) });
        const r = await auxiliar(dir, "nome");
        assert.deepStrictEqual([r.st, r.saida], [0, "LOJA TESTE"], caso);
        assert.strictEqual((await auxiliar(dir, "porta")).saida, "8081", caso);
        assert.ok(intacto(dir), caso + ": ler não altera o arquivo");
        // Cópia sem nome: o nome informado entra nela, com o PIN e as demais configurações.
        const semNome = Object.assign({}, CONFIG_BOM, { porta: 8081 }); delete semNome.appName;
        fs.writeFileSync(path.join(dir, "config.json.bak"), JSON.stringify(semNome));
        const vazio = await auxiliar(dir, "nome");
        assert.deepStrictEqual([vazio.st, vazio.saida], [0, ""], caso + ": o instalador pede o nome");
        const gravou = await auxiliar(dir, "gravar-nome", "LOJA NOVA");
        if (conteudo === "pasta") { assert.strictEqual(gravou.st, 3, "em uso: pode estar íntegro, não se grava por cima"); assert.ok(intacto(dir)); return; }
        assert.strictEqual(gravou.st, 0, caso + ": " + gravou.erro);
        assert.deepStrictEqual(JSON.parse(ler(dir, "config.json")), Object.assign({}, semNome, { appName: "LOJA NOVA" }), caso + ": nada se perde");
        if (conteudo) assert.strictEqual(ler(dir, "config.json.corrompido"), conteudo, caso + ": o arquivo com erro é guardado");
    }));
});

test("instalador: config.json apagado com uma cópia que não serve não é uma instalação nova", async () => {
    const dir = pastaDoInstalador({ "config.json.bak": TEXTO_CORTADO });
    for (const acao of ["nome", "gravar-nome"]) {
        const r = await auxiliar(dir, acao, "LOJA NOVA");
        assert.strictEqual(r.st, 3, acao);
        assert.match(r.erro, /cópia config\.json\.bak: arquivo vazio ou com erro/);
    }
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ["_config-instalador.js", "config.json.bak"], "nada é criado");
    assert.strictEqual(ler(dir, "config.json.bak"), TEXTO_CORTADO, "nem alterado");
});

test("instalador: instalação nova e nomes com acento, apóstrofo e símbolos; o nome acrescentado preserva as configurações", async () => {
    for (const nome of ["LOJA SÃO JOÃO", "BAR D'OESTE", "A & B (MATRIZ) 100% \"X\" ^!"]) {
        const dir = pastaDoInstalador();
        assert.deepStrictEqual([(await auxiliar(dir, "nome")).st, (await auxiliar(dir, "porta")).saida], [2, "7734"], "instalação nova: o nome é pedido");
        assert.strictEqual((await auxiliar(dir, "gravar-nome", nome)).st, 0);
        assert.deepStrictEqual(JSON.parse(ler(dir, "config.json")), { appName: nome, porta: 7734 });
        const r = await auxiliar(dir, "nome");
        assert.deepStrictEqual([r.st, r.saida, r.erro], [0, nome, ""]);
        assert.deepStrictEqual(fs.readdirSync(dir).sort(), ["_config-instalador.js", "config.json"], "nenhum temporário fica para trás");
    }
    // Nome para a tarefa agendada, o atalho e o firewall: só saem os sinais que o Windows recusa em nome de arquivo.
    for (const [nome, vale] of [["Loja 24/7", "Loja 24-7"], ["A\\B: \"C\" <D>|E* F?", "A-B- -C- -D--E- F-"], [" LOJA D'ÁGUA! 100% (1) [A] & B ", "LOJA D'ÁGUA! 100% (1) [A] & B"], ["", ""]]) {
        const r = await auxiliar(pastaDoInstalador(), "nome-arquivo", nome);
        assert.deepStrictEqual([r.st, r.saida, r.erro], [0, vale, ""], nome);
    }
    const semNome = Object.assign({}, CONFIG_BOM, { porta: 8080, appName: "  " });
    const dir = pastaDoInstalador({ "config.json": JSON.stringify(semNome) });
    const r = await auxiliar(dir, "nome");
    assert.deepStrictEqual([r.st, r.saida], [0, ""], "o nome é pedido");
    assert.strictEqual((await auxiliar(dir, "gravar-nome", "")).st, 1, "nome vazio não é gravado");
    assert.strictEqual((await auxiliar(dir, "gravar-nome", "LOJA NOVA")).st, 0);
    assert.deepStrictEqual(JSON.parse(ler(dir, "config.json")), Object.assign({}, semNome, { appName: "LOJA NOVA" }));
    assert.strictEqual((await auxiliar(dir, "outra-coisa")).st, 1);
    for (const [porta, vale] of [[0, "7734"], [70000, "7734"], ["8090", "8090"], ["abc", "7734"]]) {
        fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ porta }));
        assert.strictEqual((await auxiliar(dir, "porta")).saida, vale, "porta " + porta);
    }
});

test("instalador: entende o config.json exatamente como o servidor", () => {
    const fonte = ler(RAIZ_PROJETO, "servidor-relatorio.js");
    const ini = fonte.indexOf("var _interpretarJson ="), fim = fonte.indexOf("// Lê o config.json, a cópia dele ou a lista de sessões.");
    assert.ok(ini > 0 && fim > ini, "trecho de _interpretarJson não encontrado");
    const doServidor = new Function(fonte.slice(ini, fim) + "; return _interpretarJson;")();
    const { interpretar } = require("../_config-instalador.js");
    const utf16 = t => Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(t, "utf16le")]);
    const entradas = [TEXTO_BOM, "\uFEFF" + TEXTO_BOM, "{\"porta\": 07734, \"appName\": \"LOJA 1: 08:05\"}", "{}", "", " ", "\0\0", "null", "[1]", "3", "\"x\"", TEXTO_CORTADO, "{'a':1}"].map(t => Buffer.from(t)).concat([utf16(TEXTO_BOM), utf16("")]);
    for (const buf of entradas) {
        const tentar = f => { try { return f(); } catch (_) { return "recusado"; } };
        const ehUtf16 = buf[0] === 0xFF && buf[1] === 0xFE;
        assert.deepStrictEqual(tentar(() => interpretar(buf)), tentar(() => doServidor(buf.toString(ehUtf16 ? "utf16le" : "utf8")).obj), JSON.stringify(buf.toString().slice(0, 60)));
    }
});

// Confere um .bat como o cmd o lê: dentro de um bloco "( )", um ")" sem "^" num echo fecha o bloco antes da hora, e um rótulo
// (ou um comentário "::") o quebra; todo goto precisa de um rótulo, e de um só. O caminho da pasta é lido como parte do comando:
// fora de aspas, um ")" ou um "&" no nome dela o corta; entre aspas simples, um apóstrofo. O chcp descarta a entrada padrão.
function defeitosDoBat(texto) {
    const defeitos = [], rotulos = {}, destinos = new Set();
    let nivel = 0;
    texto.split(/\r?\n/).forEach((linha, i) => {
        const limpa = linha.replace(/"[^"]*"/g, '""').replace(/\^[()]/g, "").trim(), onde = " na linha " + (i + 1) + ": " + linha.trim().slice(0, 80);
        if (limpa.startsWith(":")) {
            if (nivel) defeitos.push("rótulo ou comentário :: dentro de bloco" + onde);
            const r = /^:([a-z_]+)/i.exec(limpa);
            if (r) rotulos[r[1]] = (rotulos[r[1]] || 0) + 1;
            return;
        }
        if (/^rem\b/i.test(limpa)) return;
        const semAspas = linha.replace(/"[^"]*"/g, '""').replace(/%%/g, "");
        if (/%~[a-z]*[pf][a-z]*0|%CD%/i.test(semAspas) || (nivel && /%(?:TE?MP|(?:LOCAL)?APPDATA|USERPROFILE|ProgramFiles[^%]*)%/i.test(semAspas))) defeitos.push("caminho sem aspas" + onde);
        // As variáveis terminadas em _PS já têm o apóstrofo dobrado, como o PowerShell exige.
        if (/'%(?:~[a-z]*[pf][a-z]*0|CD%)/i.test(linha) || /'!(?!\w*_PS!)\w*(?:TE?MP|PASTA|DIR|PATH|ARQ|NAME|NOME)\w*!'/i.test(linha)) defeitos.push("caminho entre aspas simples" + onde);
        if (/^chcp\b/i.test(limpa) && !/<nul\b/.test(limpa)) defeitos.push("chcp sem <nul" + onde);
        for (const g of limpa.matchAll(/\b(?:goto|call) :([a-z_]+)/gi)) destinos.add(g[1]);
        if (/^(?:>>""\s*)?echo\b/i.test(limpa)) { if (nivel && limpa.includes(")")) defeitos.push("parêntese sem ^" + onde); return; }
        for (const c of limpa) { if (c === "(") nivel++; else if (c === ")" && --nivel < 0) { defeitos.push("parêntese a mais" + onde); nivel = 0; } }
    });
    if (nivel) defeitos.push("bloco sem fechamento");
    for (const r of new Set([...destinos, ...Object.keys(rotulos)])) if (rotulos[r] !== 1) defeitos.push("rótulo :" + r + " aparece " + (rotulos[r] || 0) + " vez(es)");
    return defeitos;
}

test("windows: instalador com firewall só em redes privadas e de domínio e, em qualquer rede, só para o Tailscale; PIN recomendado e blocos que o cmd entende", () => {
    for (const f of fs.readdirSync(RAIZ_PROJETO).filter(n => n.endsWith(".bat")).concat("test/executar-testes.bat")) assert.deepStrictEqual(defeitosDoBat(ler(RAIZ_PROJETO, f)), [], f);
    assert.strictEqual(defeitosDoBat("if 1==1 (\r\n  echo f(x)\r\n  :: nota\r\n)\r\ngoto :sumiu\r\n").length, 3, "o próprio conferidor acusa os três defeitos");
    assert.strictEqual(defeitosDoBat("chcp 65001 >nul\r\necho %~dp0\r\nif 1==1 (\r\n  echo %TEMP%\r\n)\r\npowershell \"Get-Content '%~dp0a'; Start-Process '!PASTA_PS!'\"\r\npowershell \"Get-Content '!_TMPURL!'\"\r\necho \"%~dp0\" %~nx0 %%TEMP%% %TEMP%\r\n").length, 5, "e os cinco do caminho e do chcp");
    const bat = ler(RAIZ_PROJETO, "instalar-na-inicializacao.bat");
    const regras = bat.match(/firewall add rule[^\r\n]*/g) || [];
    assert.strictEqual(regras.length, 4, "as duas regras e o comando sugerido na mensagem de erro de cada uma");
    for (const r of regras) {
        if (r.includes("!FW_TAIL!")) assert.match(r, /^firewall add rule name="!FW_TAIL!" dir=in action=allow protocol=TCP localport=!PORTA! remoteip=100\.64\.0\.0\/10 profile=any/);
        else assert.match(r, /^firewall add rule name="!FW_NOME!" dir=in action=allow protocol=TCP localport=!PORTA! profile=private,domain/);
    }
    assert.strictEqual(regras.filter(r => r.includes("!FW_TAIL!")).length, 2);
    for (const regra of ["FW_NOME", "FW_TAIL"]) {
        const apaga = bat.indexOf("firewall delete rule name=\"!" + regra + "!\""), cria = bat.indexOf("firewall add rule name=\"!" + regra + "!\"");
        assert.ok(apaga > 0 && apaga < cria, regra + ": a regra anterior sai antes de a nova entrar");
    }
    // A regra do Tailscale tem nome próprio, é atualizada se o nome do sistema ou a porta mudar e é a única que o removedor apaga.
    const meio = " - Relatorios pelo Tailscale (porta ", remover = ler(RAIZ_PROJETO, "_remover-inicializacao.ps1");
    assert.ok(bat.includes("set \"FW_TAIL=!APP_ARQ!" + meio + "!PORTA!)\""));
    assert.ok(bat.includes("'*" + meio + "!PORTA!)',([WildcardPattern]::Escape($env:APP_ARQ) + '" + meio + "*)')"), "nome ou porta anteriores");
    assert.ok(remover.includes("$meio = '" + meio + "'"), "o removedor usa o mesmo nome");
    assert.strictEqual((remover.match(/Get-NetFirewallRule|netsh/g) || []).length, 1, "a regra da rede local não é tocada");
    assert.ok(remover.indexOf("\nRemove-RegraTailscale") > remover.indexOf("\nRemove-TarefasAgendadas") && remover.indexOf("\nRemove-RegraTailscale") < remover.indexOf("# INSTANCIA ELEVADA"), "também na etapa com Administrador");
    assert.match(bat, /rede marcada como PUBLICA/, "avisa o efeito em rede marcada como pública");
    assert.match(bat, /-notlike '\*Tailscale\*'/, "a rede do próprio Tailscale não provoca o aviso");
    assert.match(bat, /Recomendado: defina um PIN de acesso/);
    // O config.json só é lido e gravado pelo auxiliar; sem poder usá-lo, a instalação para antes de pedir o nome.
    assert.doesNotMatch(bat, /ConvertTo-Json|ConvertFrom-Json|WriteAllText|Set-Content/);
    const ordem = ["nome > \"!_TMP!\"", "set \"CFG_ESTADO=!errorlevel!\"", "if \"!CFG_ESTADO!\"==\"0\" goto :config_lido", "if \"!CFG_ESTADO!\"==\"2\" goto :pedir_nome", "if not \"!CFG_ESTADO!\"==\"3\" goto :auxiliar_falhou",
        "ERRO: o config.json nao pode ser usado", "exit /b 1\r\n\r\n:auxiliar_falhou", "ERRO: nao foi possivel conferir as configuracoes ^(codigo !CFG_ESTADO!^)", "nao no config.json. Nada foi alterado.", "exit /b 1\r\n\r\n:config_lido", ":pedir_nome\r\n", "gravar-nome"];
    let pos = 0;
    for (const trecho of ordem) { const p = bat.indexOf(trecho, pos); assert.ok(p > 0, "fora de ordem ou ausente: " + trecho); pos = p; }
    // Tarefa, atalho e regras usam o nome sem os sinais que o Windows recusa; o removedor faz a mesma troca do auxiliar.
    for (const trecho of ["set \"TASK_NAME=!APP_ARQ! - Relatorios\"", "set \"SHORTCUT=!STARTUP!\\!APP_ARQ! Relatorios.lnk\"", "set \"FW_NOME=!APP_ARQ! - Relatorios (porta !PORTA!)\""]) assert.ok(bat.indexOf(trecho) > bat.indexOf("nome-arquivo > \"!_TMP!\""), trecho);
    const sinais = "[\\\\/:*?\"<>|]";
    assert.ok(ler(RAIZ_PROJETO, "_config-instalador.js").includes(".replace(/" + sinais + "/g, \"-\")") && remover.includes("$APP_ARQ = $APP_NAME -replace '" + sinais + "', '-'"));
    assert.ok(remover.includes("StartsWith(\"$APP_ARQ$meio\")"));
});

test("windows: o removedor desiste de perguntar depois de 5 tentativas, sem remover nada; os .ps1 e os .bat encontram a própria pasta com colchetes no nome ou na rede", () => {
    const bat = ler(RAIZ_PROJETO, "remover-inicializacao.bat");
    let pos = 0;
    for (const trecho of ["set \"_TENT=0\"\r\n:perguntar\r\nset /a \"_TENT+=1\"\r\nif !_TENT! gtr 5 goto :sem_resposta\r\nset \"RESP=\"\r\n", "goto :perguntar\r\n\r\n:sem_resposta\r\n", "nada foi removido", "exit /b 1\r\n\r\n:resp_sim", "_remover-inicializacao.ps1\""]) {
        const p = bat.indexOf(trecho, pos);
        assert.ok(p > 0, "fora de ordem ou ausente: " + trecho);
        pos = p;
    }
    for (const f of fs.readdirSync(RAIZ_PROJETO).filter(n => n.endsWith(".ps1"))) {
        const codigo = ler(RAIZ_PROJETO, f).replace(/<#[^]*?#>/g, "").split(/\r?\n/).filter(l => !/^\s*#/.test(l)).join("\n");
        // No Windows PowerShell 5.1 aberto com -File, $PSScriptRoot ainda está vazio no valor padrão de um parâmetro.
        assert.doesNotMatch((/^param\([^]*?^\)/m.exec(codigo) || [""])[0], /PSScriptRoot/, f + ": pasta do script no param");
        // Sem -LiteralPath, colchetes no nome da pasta são lidos como curinga (no _instalar-node.ps1, só o config.json fica nela).
        for (const m of codigo.match(/\b(?:Test-Path|(?:Add|Get|Set)-Content|Get-(?:Child)?Item|Copy-Item|Remove-Item) .*/g) || []) if (f !== "_instalar-node.ps1" || m.includes("$__cfgPath")) assert.match(m, /^\S+ -LiteralPath /, f);
        // O Start-Process faz o mesmo com a pasta atual: antes dele, o script passa para a do Windows, ou cada chamada a informa.
        if (/Start-Process/.test(codigo)) assert.ok(/^Set-Location -LiteralPath \$env:SystemRoot$/m.test(codigo) || !/Start-Process (?!@AbrirEm )/.test(codigo), f + ": pasta atual do Start-Process");
    }
    assert.ok(ler(RAIZ_PROJETO, "api.ps1").includes("if ([string]::IsNullOrWhiteSpace($ConfigPath)) { $ConfigPath = Join-Path $PSScriptRoot \"config.json\" }"));
    // Aberto pelo endereço de uma pasta de rede (\\servidor\pasta), o cmd fica na pasta do Windows: o módulo é procurado na do sistema, e a unidade temporária do pushd é devolvida.
    const procura = "require(require.resolve('node-firebird',{paths:[process.env.PASTA]}))", comModulo = montarPasta(), semModulo = fs.mkdtempSync(path.join(os.tmpdir(), "sem-modulo-"));
    const arquivos = ["gerar_relatorio_do_dia.bat", "gerar_relatorio_intervalo.bat", "gerar_relatorio_por_data.bat", "instalar-na-inicializacao.bat", "node-firebird.bat"];
    for (const f of arquivos) {
        const linhas = ler(RAIZ_PROJETO, f).split(/\r?\n/).filter(l => !/^\s*::/.test(l)), quantas = r => linhas.filter(l => r.test(l)).length;
        assert.deepStrictEqual(linhas.filter(l => l.includes("'node-firebird'")), Array(2).fill("node -e \"" + procura + "\" >nul 2>&1"), f);
        assert.ok(linhas.includes("set \"PASTA=%~dp0\""), f);
        assert.ok(quantas(/^pushd /) > 0 && quantas(/^ *popd$/) > quantas(/^pushd /), f + ": popd em cada saída");
    }
    for (const [pasta, codigo] of [[comModulo, 0], [semModulo, 1]]) assert.strictEqual(spawnSync(process.execPath, ["-e", procura], { cwd: os.tmpdir(), env: Object.assign({}, process.env, { PASTA: pasta + path.sep }) }).status, codigo);
});

test("windows: nomes com colchetes, apóstrofo, \"&\" e acentos na tarefa agendada, nos atalhos, no menu da bandeja e no seletor de banco", () => {
    const [instalar, criar, remover, bandeja, servidor] = ["instalar-na-inicializacao.bat", "_criar-tarefa.ps1", "_remover-inicializacao.ps1", "iniciar-tray.ps1", "servidor-relatorio.js"].map(f => ler(RAIZ_PROJETO, f));
    // Em Get- e Unregister-ScheduledTask, -TaskName lê colchetes como curinga: a tarefa é comparada pelo nome exato.
    for (const texto of [instalar, criar, remover, bandeja]) assert.doesNotMatch(texto, /\b(?:Get|Set|Unregister)-ScheduledTask(?:Info)?\b[^|\r\n]* -TaskName\b/);
    assert.ok(criar.includes("Where-Object { $_.TaskName -eq $Nome }") && instalar.includes("Where-Object { $_.TaskName -eq $env:TASK_NAME }") && remover.includes("$t | Unregister-ScheduledTask "));
    // A permissão de Administrador é pedida para o cmd.exe, que abre o .bat com o caminho entre aspas dobradas, em qualquer pasta.
    assert.deepStrictEqual(instalar.match(/\$aspas=.*Start-Process .*/g), ["$aspas=[string][char]34*2;Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\\cmd.exe') -ArgumentList ('/d /s /c '+$aspas+$env:SELF_PATH+$aspas) -WorkingDirectory $env:SystemRoot -Verb RunAs\" 2>nul"]);
    assert.strictEqual(instalar.split("Start-Process -").length, 2, "e em nenhum outro lugar");
    // O registro da instalação do Node.js citado nas mensagens é o que o auxiliar grava.
    const registro = /^\$LOG_FILE *= *"\$env:TEMP\\([\w.-]+)"/m.exec(ler(RAIZ_PROJETO, "_instalar-node.ps1"))[1];
    assert.deepStrictEqual(instalar.match(/%TEMP%\\\w*node[\w.-]+/g), ["%TEMP%\\" + registro, "%TEMP%\\" + registro]);
    // O schtasks lê o apóstrofo do caminho como aspas: nessa pasta, em vez da tarefa básica, vale o atalho.
    assert.match(instalar, /\r\nif not "!LAUNCHER_PATH:'=!"=="!LAUNCHER_PATH!" goto :tarefa_falhou\r\necho   Criando tarefa basica pelo schtasks/);
    // Os atalhos abrem o endereço direto, sem arquivo temporário, e só depois de ligar o servidor.
    for (const [nome, fim] of [["por_data", "!ISO!"], ["intervalo", "!ISO_F!"]]) {
        const bat = ler(RAIZ_PROJETO, "gerar_relatorio_" + nome + ".bat");
        assert.match(bat, /\r\ncall :iniciar_servidor\r\nif %errorlevel% neq 0 exit \/b 1\r\n/, nome);
        assert.ok(bat.includes("\r\nstart \"\" \"http://localhost:!PORTA!/periodo?i=!ISO" + (nome === "intervalo" ? "_I" : "") + "!&f=" + fim + "\"\r\nexit /b 0\r\n"), nome);
        assert.doesNotMatch(bat, /%TEMP%|Set-Content/, nome);
    }
    // No menu do Windows, "&" só aparece dobrado; o texto do ícone aceita no máximo 63 letras.
    assert.ok(bandeja.includes("$cabTitulo.Text = $APP_NAME.Replace('&', '&&')") && bandeja.includes("ToolStripMenuItem(([string]$pg.nome).Replace('&', '&&'))"));
    assert.ok(bandeja.includes("$tray.Text    = $APP_NAME.Substring(0, [Math]::Min(63, $APP_NAME.Length))"));
    // Caminho lido da ação da tarefa: o da pasta local, o da tarefa básica e o da espera pela pasta de rede, com o apóstrofo dobrado.
    const padrao = new RegExp(/\[regex\]::Match\(\$acao, '((?:[^']|'')+)', /.exec(bandeja)[1].replace(/''/g, "'"), "i");
    for (const [acao, caminho] of [["wscript.exe //B //Nologo \"C:\\Loja d'Oeste (1)\\launcher.vbs\"", "C:\\Loja d'Oeste (1)\\launcher.vbs"], ["wscript.exe \"D:\\Loja\\Launcher.vbs\"", "D:\\Loja\\Launcher.vbs"],
        ["conhost.exe --headless powershell.exe -Command \"$p='\\\\SERVIDOR\\Loja d''Oeste\\launcher.vbs';for($i=0;$i -lt 120;$i++){if(Test-Path -LiteralPath $p){& wscript.exe $p;exit 0}}\"", "\\\\SERVIDOR\\Loja d'Oeste\\launcher.vbs"]]) {
        const m = padrao.exec(acao);
        assert.strictEqual(m && (m[1] || m[2].replace(/''/g, "'")), caminho);
    }
    // O caminho escolhido no seletor chega em UTF-8, sem passar pela página de código do Windows.
    const seletor = servidor.slice(servidor.indexOf("var abrirPickerFdbWindows"), servidor.indexOf("var _aplicandoFdb"));
    assert.ok(seletor.includes("[System.Text.Encoding]::UTF8.GetBytes($d.FileName)") && seletor.includes("proc.stdout.setEncoding(\"utf8\")") && !seletor.includes("Write-Output $d.FileName"));
});

test("windows: bandeja, removedor e api.ps1 identificam-se em todo comando e usam a cópia do config.json", () => {
    const comando = /\/api\/(?:encerrar|restart|abrir-picker-fdb|navigate\/)/;
    for (const f of fs.readdirSync(RAIZ_PROJETO).filter(n => /\.(ps1|bat|vbs)$/.test(n))) {
        ler(RAIZ_PROJETO, f).split(/\r?\n/).forEach((linha, i) => {
            if (/^\s*(#|::|rem\b|')/i.test(linha) || !comando.test(linha)) return;
            assert.match(linha, /-Headers (?:\$CABECALHO|@\{ 'X-Cliente')|Invoke-Api |Invoke-ApiCall /, f + ":" + (i + 1) + ": comando sem X-Cliente");
        });
    }
    const tray = ler(RAIZ_PROJETO, "iniciar-tray.ps1"), remover = ler(RAIZ_PROJETO, "_remover-inicializacao.ps1"), api = ler(RAIZ_PROJETO, "api.ps1");
    assert.match(tray, /\$CABECALHO\s*=\s*@\{ 'X-Cliente' = 'Bandeja' \}/);
    assert.match(tray, /Headers = \$CABECALHO/, "Invoke-Api também");
    assert.match(api, /Headers = @\{[^}]*"X-Cliente"/, "Invoke-ApiCall também");
    // No computador do servidor, o api.ps1 chega por 127.0.0.1, onde o PIN não é pedido; o endereço é montado em um único lugar.
    assert.match(api, /if \(\$i\.mesmaMaquinaDoServidor\) \{ \$pedidos = '127\.0\.0\.1'; \$navegador = 'localhost' \}/);
    assert.deepStrictEqual(api.match(/"http:\/\/\$\{\w+\}/g), ["\"http://${pedidos}", "\"http://${navegador}"]);
    // As respostas do servidor não informam o tamanho: no PowerShell 5.1, o motivo da recusa só existe na resposta da exceção.
    for (const [nome, texto] of [["bandeja", tray], ["api.ps1", api]]) assert.match(texto, /GetResponseStream\(\), \[System\.Text\.Encoding\]::UTF8\)/, nome + ": mostra o motivo");
    for (const [nome, texto] of [["bandeja", tray], ["removedor", remover]]) assert.match(texto, /config\.json\.bak|\$cfgPath\.bak/, nome + ": usa a cópia");
    assert.strictEqual((tray.match(/ReadAllText\(\$cfgPath/g) || []).length, 0, "a bandeja lê o config.json só por Read-Config");
});

test("os arquivos novos criados pelo sistema estão no .gitignore, no lint e na lista que a atualização nunca toca; o GitHub Actions só lê", () => {
    const atu = require("../atualizador.js");
    const ignorados = ler(RAIZ_PROJETO, ".gitignore").split(/\r?\n/), lint = ler(RAIZ_PROJETO, "scripts/lint.js");
    for (const f of ["config.json.bak", "config.json.corrompido", "pin-sessoes.json"]) {
        assert.ok(ignorados.includes(f), f + " no .gitignore");
        assert.ok(lint.includes("\"" + f + "\""), f + " no lint");
        assert.ok(!atu.ehDoSistema(f), f + " nunca é trocado pela atualização");
    }
    assert.ok(atu.ehDoSistema("_config-instalador.js"), "o auxiliar do instalador chega pela atualização automática");
    assert.match(ler(RAIZ_PROJETO, ".github/workflows/testes.yml"), /^permissions:\r?\n  contents: read\r?$/m);
});
