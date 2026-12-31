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
const { spawn } = require("node:child_process");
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
});

test("config.json corrigido com o servidor ligado: o acesso pela rede volta com o PIN; apagar o arquivo não libera nada", async () => {
    const srv = await ligarCom({ "config.json": TEXTO_CORTADO, "config.json.bak": null }, { RELATORIO_TESTE_RELER_MS: "150" });
    try {
        const estado = async () => (await pedir(srv, "/api/db-status", { cab: FORA })).st;
        assert.strictEqual(await estado(), 503);
        fs.rmSync(path.join(srv.dir, "config.json"));
        await esperar(700);
        assert.strictEqual(await estado(), 503, "arquivo apagado com o servidor ligado não abre a rede");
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
