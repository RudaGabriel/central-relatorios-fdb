"use strict";
// Testes de acesso ao servidor: compressão gzip das respostas e PIN de acesso opcional
// (pinAcesso no config.json). O PIN só vale para quem acessa pela rede; por isso os testes
// de PIN usam o IP de rede desta máquina (o servidor escuta em 0.0.0.0 quando há um).
// Sem IP de rede (máquina isolada), esses testes são pulados, com o motivo.
// Uso: npm test (todos os arquivos) ou node --test test/acesso.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const os = require("node:os");
const http = require("node:http");
const zlib = require("node:zlib");
const fs = require("node:fs");
const path = require("node:path");
const { montarPasta, iniciarServidor, esperar } = require("./apoio");

const ipRede = (Object.values(os.networkInterfaces()).flat().find(a => a && a.family === "IPv4" && !a.internal) || {}).address || "";
const portaDe = base => Number(String(base).split(":").pop());

// Pedido HTTP simples; descompacta quando a resposta vem com gzip.
function pedir(host, porta, caminho, opcoes) {
    const o = Object.assign({ metodo: "GET", corpo: null, cab: {} }, opcoes || {});
    return new Promise((ok, erro) => {
        const r = http.request({ host, port: porta, path: caminho, method: o.metodo, headers: Object.assign({ "Accept-Encoding": "gzip" }, o.cab) }, res => {
            const partes = [];
            res.on("data", c => partes.push(c));
            res.on("end", () => {
                const bruto = Buffer.concat(partes);
                const gz = res.headers["content-encoding"] === "gzip";
                ok({ st: res.statusCode, h: res.headers, gz, tam: bruto.length, txt: (gz ? zlib.gunzipSync(bruto) : bruto).toString("utf8") });
            });
        });
        r.on("error", erro);
        if (o.corpo) r.write(o.corpo);
        r.end();
    });
}
const formulario = { "Content-Type": "application/x-www-form-urlencoded" };

test("servidor: respostas de texto com gzip só quando o navegador aceita (páginas pequenas e JSON curto seguem iguais)", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const p = portaDe(srv.base);
        let r = await pedir("127.0.0.1", p, "/painel/relevo/");
        assert.strictEqual(r.st, 200);
        assert.ok(r.gz, "painel com gzip");
        assert.ok(r.tam < r.txt.length / 2, "gzip reduz a página: " + r.tam + " de " + r.txt.length + " bytes");
        assert.match(r.h.vary || "", /Accept-Encoding/i, "Vary: Accept-Encoding");
        r = await pedir("127.0.0.1", p, "/painel/relevo/", { cab: { "Accept-Encoding": "identity" } });
        assert.ok(r.st === 200 && !r.gz, "sem gzip quando o navegador não aceita");
        r = await pedir("127.0.0.1", p, "/painel/relevo/", { cab: { "Accept-Encoding": "gzip;q=0, deflate" } });
        assert.ok(r.st === 200 && !r.gz, "gzip;q=0 recusa a compressão");
        r = await pedir("127.0.0.1", p, "/painel/relevo/", { cab: { "Accept-Encoding": "br, *;q=0.5" } });
        assert.ok(r.st === 200 && r.gz, "o curinga * aceita gzip");
        r = await pedir("127.0.0.1", p, "/api/db-status");
        assert.ok(r.st === 200 && !r.gz, "JSON curto sai sem compressão");
        JSON.parse(r.txt);
    } finally { srv.parar(); }
});

test("servidor: sem pinAcesso, o acesso pela rede continua livre (como antes)", { skip: ipRede ? false : "sem IP de rede nesta máquina" }, async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const r = await pedir(ipRede, portaDe(srv.base), "/api/db-status");
        assert.strictEqual(r.st, 200);
    } finally { srv.parar(); }
});

test("servidor: PIN de acesso pela rede (página /entrar, cookie, PIN errado, volta segura, bloqueio após 10 erros)", { skip: ipRede ? false : "sem IP de rede nesta máquina" }, async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "4321" }));
    try {
        const p = portaDe(srv.base), H = ipRede;
        // O computador do servidor nunca pede o PIN; pelo túnel/proxy, pede.
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/db-status")).st, 200, "loopback sem PIN");
        assert.strictEqual((await pedir("127.0.0.1", p, "/painel/relevo/", { cab: { "X-Forwarded-For": "203.0.113.5" } })).st, 303, "proxy pede o PIN");
        // Pela rede, sem cookie: página vai para /entrar; API recebe 401.
        let r = await pedir(H, p, "/painel/relevo/");
        assert.strictEqual(r.st, 303);
        assert.strictEqual(r.h.location, "/entrar?volta=%2Fpainel%2Frelevo%2F");
        assert.strictEqual((await pedir(H, p, "/api/db-status")).st, 401);
        r = await pedir(H, p, "/entrar?volta=%2Fpainel%2Frelevo%2F");
        assert.ok(r.st === 200 && /name="pin"/.test(r.txt), "formulário do PIN");
        // PIN errado; destino externo é trocado por "/".
        r = await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=0000&volta=%2Fpainel%2Frelevo%2F", cab: formulario });
        assert.ok(r.st === 401 && /PIN incorreto/.test(r.txt), "PIN errado");
        r = await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=4321&volta=%2F%2Fexterno.exemplo", cab: formulario });
        assert.strictEqual(r.h.location, "/", "volta para fora do servidor é recusada");
        r = await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=4321&volta=%2F%09%2Fexterno.exemplo", cab: formulario });
        assert.strictEqual(r.h.location, "/", "volta com caractere de controle (TAB) é recusada");
        // PIN certo: cookie HttpOnly e volta ao painel; com o cookie, entra.
        r = await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=4321&volta=%2Fpainel%2Frelevo%2F", cab: formulario });
        const ck = String((r.h["set-cookie"] || [""])[0]);
        assert.ok(r.st === 303 && r.h.location === "/painel/relevo/", "PIN certo volta ao painel");
        assert.match(ck, /HttpOnly/);
        assert.strictEqual((await pedir(H, p, "/painel/relevo/", { cab: { Cookie: ck.split(";")[0] } })).st, 200, "com o cookie, entra");
        assert.strictEqual((await pedir(H, p, "/api/db-status", { cab: { Cookie: "fdb_pin=" + "0".repeat(64) } })).st, 401, "cookie falso");
        // Bloqueio temporário: depois de 10 erros, nem o PIN certo entra.
        for (let i = 0; i < 10; i++) await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=1111", cab: formulario });
        assert.strictEqual((await pedir(H, p, "/entrar", { metodo: "POST", corpo: "pin=4321", cab: formulario })).st, 429);
    } finally { srv.parar(); }
});

test("servidor: pinAcesso inválido bloqueia a rede e explica o motivo (o computador do servidor continua entrando)", { skip: ipRede ? false : "sem IP de rede nesta máquina" }, async () => {
    const srv = await iniciarServidor(montarPasta({ pinAcesso: "12" }));
    try {
        const p = portaDe(srv.base);
        const r = await pedir(ipRede, p, "/entrar");
        assert.ok(r.st === 200 && /inválida/.test(r.txt), "a página explica");
        assert.strictEqual((await pedir(ipRede, p, "/api/db-status")).st, 401, "rede bloqueada");
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/db-status")).st, 200, "loopback continua");
    } finally { srv.parar(); }
});

test("servidor: chave do cookie do PIN é secreta e aleatória (sobrevive ao reinício; outra instalação com o mesmo PIN não entra)", { skip: ipRede ? false : "sem IP de rede nesta máquina" }, async () => {
    const entrar = async (srv) => {
        const r = await pedir(ipRede, portaDe(srv.base), "/entrar", { metodo: "POST", corpo: "pin=4321", cab: formulario });
        assert.strictEqual(r.st, 303);
        return String((r.h["set-cookie"] || [""])[0]).split(";")[0];
    };
    const dirA = montarPasta({ pinAcesso: "4321" }), dirB = montarPasta({ pinAcesso: "4321" });
    let srvA = await iniciarServidor(dirA);
    let ckA;
    try {
        ckA = await entrar(srvA);
        const chave = fs.readFileSync(path.join(dirA, "pin-segredo.key"), "utf8").trim();
        assert.match(chave, /^[a-f0-9]{64}$/, "pin-segredo.key com 32 bytes aleatórios");
    } finally { srvA.parar(); }
    // Reinício na mesma pasta: o cookie continua valendo.
    srvA = await iniciarServidor(dirA);
    try {
        assert.strictEqual((await pedir(ipRede, portaDe(srvA.base), "/api/db-status", { cab: { Cookie: ckA } })).st, 200, "cookie vale depois do reinício");
    } finally { srvA.parar(); }
    // Outra instalação, mesmo PIN: o cookie da primeira não serve, e os cookies são diferentes.
    const srvB = await iniciarServidor(dirB);
    try {
        assert.strictEqual((await pedir(ipRede, portaDe(srvB.base), "/api/db-status", { cab: { Cookie: ckA } })).st, 401, "cookie de outra instalação é recusado");
        assert.notStrictEqual(await entrar(srvB), ckA, "mesmo PIN gera cookie diferente em outra instalação");
    } finally { srvB.parar(); }
});

test("servidor: requisições de outro site são recusadas (403) e as do próprio site seguem normais", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const p = portaDe(srv.base);
        const mesma = "http://127.0.0.1:" + p;
        // Cabeçalhos de proteção em toda resposta.
        let r = await pedir("127.0.0.1", p, "/api/db-status");
        assert.strictEqual(r.st, 200);
        assert.strictEqual(r.h["x-content-type-options"], "nosniff");
        assert.strictEqual(r.h["x-frame-options"], "SAMEORIGIN");
        assert.strictEqual(r.h["referrer-policy"], "same-origin");
        // Rotas que agem (mesmo por GET) e todo POST: recusadas quando o navegador diz que vêm de fora.
        for (const rota of ["/atualizar", "/api/restart", "/api/encerrar", "/api/abrir-picker-fdb", "/api/navigate/hoje"]) {
            r = await pedir("127.0.0.1", p, rota, { cab: { "Sec-Fetch-Site": "cross-site" } });
            assert.strictEqual(r.st, 403, rota + " com Sec-Fetch-Site cross-site");
            r = await pedir("127.0.0.1", p, rota, { cab: { Origin: "http://site-externo.exemplo" } });
            assert.strictEqual(r.st, 403, rota + " com Origin externo");
        }
        r = await pedir("127.0.0.1", p, "/api/config", { metodo: "POST", corpo: "{}", cab: { Origin: "null", "Content-Type": "application/json" } });
        assert.strictEqual(r.st, 403, "POST com Origin null");
        r = await pedir("127.0.0.1", p, "/api/config", { metodo: "POST", corpo: "{}", cab: { Origin: "http://evil.exemplo:" + p, "Content-Type": "application/json" } });
        assert.strictEqual(r.st, 403, "POST de outro host");
        // Leitura comum não é afetada, e o mesmo site passa.
        r = await pedir("127.0.0.1", p, "/api/db-status", { cab: { "Sec-Fetch-Site": "cross-site" } });
        assert.strictEqual(r.st, 200, "leitura simples continua liberada");
        r = await pedir("127.0.0.1", p, "/api/config", { metodo: "POST", corpo: "{}", cab: { Origin: mesma, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" } });
        assert.notStrictEqual(r.st, 403, "POST do próprio site não é recusado");
    } finally { srv.parar(); }
});

test("servidor: o ícone livre só aceita imagem (nunca config.json ou outro arquivo) e nada que não seja imagem é servido", async () => {
    const dir = montarPasta();
    const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    fs.writeFileSync(path.join(dir, "favicon.png"), PNG);
    fs.writeFileSync(path.join(dir, "falso.png"), "fbUser=SYSDBA fbPass=segredo");
    fs.writeFileSync(path.join(dir, "ok.png"), PNG);
    const srv = await iniciarServidor(dir);
    try {
        const p = portaDe(srv.base);
        const salvar = fav => pedir("127.0.0.1", p, "/api/config", { metodo: "POST", corpo: JSON.stringify({ favicon: fav }), cab: { "Content-Type": "application/json" } });
        const ler = async () => { const r = await fetch(srv.base + "/favicon.png"); return { st: r.status, buf: Buffer.from(await r.arrayBuffer()) }; };
        for (const ruim of ["config.json", "./config.json", "falso.png", "servidor-relatorio.js", "../fora.png", "\\\\host\\share\\x.png"]) {
            const r = await salvar(ruim);
            assert.ok(r.st >= 400 || /"ok":\s*false/.test(r.txt) || /rejeit|permit|inválid|precisa/i.test(r.txt), "recusa " + ruim + ": " + r.txt.slice(0, 120));
            const l = await ler();
            assert.ok(l.st !== 200 || !/SYSDBA|segredo|fbPass/.test(l.buf.toString("utf8")), "nunca serve o conteúdo de " + ruim);
        }
        const bom = await salvar("ok.png");
        assert.ok(bom.st < 400, "imagem válida na pasta é aceita: " + bom.txt.slice(0, 120));
        const l = await ler();
        assert.strictEqual(l.st, 200);
        assert.ok(l.buf.equals(PNG), "serve a imagem configurada");
        // Arquivo trocado depois por conteúdo que não é imagem: deixa de ser servido.
        fs.writeFileSync(path.join(dir, "ok.png"), "fbUser=SYSDBA fbPass=segredo");
        const futuro = new Date(Date.now() + 5000); fs.utimesSync(path.join(dir, "ok.png"), futuro, futuro);
        const l2 = await ler();
        assert.ok(l2.st === 204 || !/SYSDBA|segredo/.test(l2.buf.toString("utf8")), "conteúdo que não é imagem não é servido");
    } finally { srv.parar(); }
});

test("servidor: período acima de 366 dias é recusado (sem gerar nada) e período dentro do limite segue normal", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const p = portaDe(srv.base);
        let r = await pedir("127.0.0.1", p, "/periodo?i=2020-01-01&f=2026-12-10");
        assert.strictEqual(r.st, 400);
        assert.match(r.txt, /Período muito longo/);
        assert.match(r.txt, /366 dias/);
        r = await pedir("127.0.0.1", p, "/atualizar?i=2020-01-01&f=2026-12-10");
        assert.strictEqual(r.st, 302);
        assert.strictEqual(r.h.location, "/periodo", "atualizar um período longo volta ao formulário");
        // Exatamente 366 dias (ano bissexto): vale. Data inexistente: continua indo ao formulário.
        r = await pedir("127.0.0.1", p, "/periodo?i=2024-01-01&f=2024-12-31");
        assert.ok(r.st === 200 || r.st === 302, "366 dias é aceito: " + r.st);
        assert.notStrictEqual(r.st, 400);
        r = await pedir("127.0.0.1", p, "/periodo?i=2026-02-30&f=2026-03-01");
        assert.strictEqual(r.st, 302);
    } finally { srv.parar(); }
});

test("servidor: /api/itens-detalhe tem teto de consultas simultâneas (429) e libera a vaga ao terminar", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        await new Promise(r => setTimeout(r, 3000));   // conexão com o banco simulado
        const hoje = new Date().toISOString().slice(0, 10);
        const um = () => fetch(srv.base + "/api/itens-detalhe?data=" + hoje + "&chave=1").then(r => r.status);
        const lote = await Promise.all(Array.from({ length: 12 }, um));
        assert.ok(lote.every(c => c === 200 || c === 429), "só 200 ou 429: " + lote);
        assert.ok(lote.includes(429), "o excedente recebe 429: " + lote);
        const depois = [];
        for (let i = 0; i < 6; i++) depois.push(await um());
        assert.ok(depois.every(c => c === 200), "as vagas são liberadas: " + depois);
    } finally { srv.parar(); }
});

test("servidor: pelo Tailscale só se vê o relatório; a gestão do servidor exige \"gestaoViaTailscale\" (rede local e internet seguem as regras)", async () => {
    const gestao = ["/api/log?linhas=1", "/api/programas", "/api/dispositivos", "/api/restart", "/api/encerrar"];
    // 1) Tailscale com a configuração padrão: relatório e status abertos, gestão recusada com a orientação.
    let srv = await iniciarServidor(montarPasta(), { RELATORIO_TESTE_IP: "100.64.0.9" });
    try {
        const p = portaDe(srv.base);
        for (const rota of gestao) {
            const r = await pedir("127.0.0.1", p, rota);
            assert.strictEqual(r.st, 403, rota + " pelo Tailscale deve ser recusada: " + r.st);
            assert.match(r.txt, /gestaoViaTailscale/, rota + ": a recusa orienta como liberar");
        }
        const lista = await pedir("127.0.0.1", p, "/api/programas/abrir", { metodo: "POST", corpo: JSON.stringify({ nome: "x" }), cab: { "Content-Type": "application/json" } });
        assert.strictEqual(lista.st, 403, "abrir programa pelo Tailscale também é recusado");
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/status")).st, 200, "o status segue aberto");
    } finally { srv.parar(); }
    // 2) Com "gestaoViaTailscale": true a gestão é liberada (só leitura aqui, para não encerrar o servidor de teste).
    const dir = montarPasta();
    const cfgArq = path.join(dir, "config.json");
    fs.writeFileSync(cfgArq, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(cfgArq, "utf8")), { gestaoViaTailscale: true }), null, 2));
    srv = await iniciarServidor(dir, { RELATORIO_TESTE_IP: "100.64.0.9" });
    try {
        const p = portaDe(srv.base);
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/log?linhas=1")).st, 200, "liberado pelo config");
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/programas")).st, 200);
    } finally { srv.parar(); }
    // 3) Rede local comum: gestão liberada, sem exigir nada do Tailscale.
    srv = await iniciarServidor(montarPasta(), { RELATORIO_TESTE_IP: "192.168.77.5" });
    try {
        const p = portaDe(srv.base);
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/log?linhas=1")).st, 200, "rede local mantém a gestão");
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/programas")).st, 200);
    } finally { srv.parar(); }
    // 4) Internet (fora da rede local): recusada, e sem a dica do Tailscale. Só confiável com IP de rede na máquina.
    if (ipRede) {
        srv = await iniciarServidor(montarPasta(), { RELATORIO_TESTE_IP: "8.8.8.8" });
        try {
            const r = await pedir("127.0.0.1", portaDe(srv.base), "/api/log?linhas=1");
            assert.strictEqual(r.st, 403);
            assert.doesNotMatch(r.txt, /gestaoViaTailscale/);
        } finally { srv.parar(); }
    }
});

test("User-Agent hostil não trava o servidor (descrição do aparelho com tempo limitado)", () => {
    // O servidor descreve o aparelho pelo User-Agent antes mesmo do PIN. Uma expressão regular de
    // tempo cúbico deixava um único pedido de poucos KB travar o processo por minutos (v2.41.5).
    const fonte = fs.readFileSync(path.join(__dirname, "..", "servidor-relatorio.js"), "utf8");
    const ini = fonte.indexOf("var _UA_MAX_CHARS"), fim = fonte.indexOf("var _dispLimparNome");
    assert.ok(ini > 0 && fim > ini, "trecho de _dispDescrever não encontrado");
    const descrever = new Function(fonte.slice(ini, fim) + "; return _dispDescrever;")();
    const hostis = [
        "Android;" + " ".repeat(15000) + "x",
        "Android;" + " ;".repeat(7000),
        "Android; " + "a".repeat(15000),
        "Mozilla/5.0 (Linux; Android 13; " + " ".repeat(15000) + "Build/X"
    ];
    for (const ua of hostis) {
        const t0 = process.hrtime.bigint();
        const r = descrever(ua);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.ok(ms < 100, "User-Agent de " + ua.length + " caracteres levou " + ms.toFixed(0) + " ms");
        assert.ok(r && typeof r.texto === "string", "a descrição deve continuar sendo devolvida");
    }
    // Um User-Agent legítimo continua sendo reconhecido.
    const ok = descrever("Mozilla/5.0 (Linux; Android 13; Aparelho X Build/TP1A) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36");
    assert.strictEqual(ok.tipo, "Celular");
    assert.strictEqual(ok.modelo, "Aparelho X");
    assert.strictEqual(ok.so, "Android 13");
    assert.strictEqual(ok.navegador, "Chrome 120");
});

test("servidor: o fluxo de eventos (/api/events) chega com os cabeçalhos corretos mesmo quando o navegador aceita gzip", async () => {
    // Regressão (v2.41.6): o invólucro de compressão retinha o writeHead e o flushHeaders() soltava a resposta
    // sem Content-Type. Com X-Content-Type-Options: nosniff, o EventSource do navegador recusava o fluxo.
    const srv = await iniciarServidor(montarPasta());
    try {
        const p = portaDe(srv.base);
        for (const cab of [{ "Accept-Encoding": "gzip, deflate, br" }, { "Accept-Encoding": "gzip", Accept: "text/event-stream" }]) {
            const h = await new Promise((ok, erro) => {
                const r = http.get({ host: "127.0.0.1", port: p, path: "/api/events", headers: cab }, res => {
                    const base = { st: res.statusCode, h: res.headers, txt: "" };
                    res.setEncoding("utf8");
                    res.once("data", c => { base.txt = c; res.destroy(); ok(base); });
                });
                r.on("error", erro);
                r.setTimeout(5000, () => { r.destroy(new Error("sem resposta do fluxo de eventos")); });
            });
            assert.strictEqual(h.st, 200);
            assert.match(h.h["content-type"] || "", /^text\/event-stream/, "Content-Type do fluxo de eventos: " + JSON.stringify(cab));
            assert.match(h.h["cache-control"] || "", /no-cache/);
            assert.ok(!h.h["content-encoding"], "o fluxo de eventos não deve ser comprimido");
            assert.match(h.txt, /connected/);
        }
    } finally { srv.parar(); }
});

test("relatório clássico: a consulta periódica de /api/status não empilha pedidos em andamento", async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        // Enquanto o primeiro relatório não fica pronto, "/" mostra a página de espera, que não faz essa consulta.
        let r = null;
        for (let i = 0; i < 150; i++) { r = await pedir("127.0.0.1", portaDe(srv.base), "/"); if (r.txt.includes("auto-reload ativo")) break; await esperar(200); }
        assert.strictEqual(r.st, 200);
        assert.ok(r.txt.includes("var _pollVoo=0;var _poll=function(){"), "trava do pedido em andamento ausente");
        assert.ok(r.txt.includes("_pollVoo=0;});};"), "a trava precisa ser liberada ao fim de cada consulta");
    } finally { srv.parar(); }
});

test("servidor: gzip assíncrono — pedidos simultâneos recebem a mesma página comprimida e o servidor segue respondendo", async () => {
    // v2.42.0: a compressão não para mais o servidor e repete a resposta já comprimida (memória das últimas 8).
    const srv = await iniciarServidor(montarPasta());
    try {
        const p = portaDe(srv.base);
        const [paginas, estados] = await Promise.all([
            Promise.all(Array.from({ length: 12 }, () => pedir("127.0.0.1", p, "/painel/relevo/"))),
            Promise.all(Array.from({ length: 12 }, () => pedir("127.0.0.1", p, "/api/db-status")))
        ]);
        for (const r of paginas) { assert.strictEqual(r.st, 200); assert.ok(r.gz, "painel comprimido"); assert.match(r.h.vary || "", /Accept-Encoding/i); }
        assert.ok(paginas.every(r => r.txt === paginas[0].txt), "todas as respostas têm o mesmo conteúdo");
        assert.ok(estados.every(r => r.st === 200));
        const outra = await pedir("127.0.0.1", p, "/painel/relevo/");   // vem da memória
        assert.ok(outra.gz && outra.txt === paginas[0].txt);
    } finally { srv.parar(); }
});

test("servidor: PIN definido pela tela só no computador do servidor, sem devolver o PIN, e pedido só no acesso de fora", async () => {
    const dir = montarPasta({});
    const srv = await iniciarServidor(dir);
    const enviar = (corpo, cab) => fetch(srv.base + "/api/pin", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, cab || {}), body: JSON.stringify(corpo) });
    try {
        assert.strictEqual((await fetch(srv.base + "/api/pin", { headers: { "X-Forwarded-For": "203.0.113.5" } })).status, 403, "fora do computador do servidor: recusado");
        assert.strictEqual((await enviar({ pin: "1234" }, { "X-Forwarded-For": "203.0.113.5" })).status, 403);
        assert.strictEqual((await enviar({ pin: "12" })).status, 400);
        assert.strictEqual((await enviar({ pin: "1234", escopo: "outro" })).status, 400);
        const texto = await (await enviar({ pin: "4321", escopo: "fora" })).text();
        assert.ok(!texto.includes("4321"), "o PIN nunca é devolvido");
        assert.deepStrictEqual(JSON.parse(texto), { ok: true, definido: true, valido: true, escopo: "fora", admin: { definido: false, valido: true } });
        const cfg = JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
        assert.strictEqual(cfg.pinAcesso, "4321"); assert.strictEqual(cfg.pinEscopo, "fora");
        assert.strictEqual((await fetch(srv.base + "/api/db-status", { headers: { "X-Forwarded-For": "203.0.113.5" } })).status, 401, "de fora pede o PIN, sem reiniciar");
        if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ipRede)) {
            const r = await fetch("http://" + ipRede + ":" + portaDe(srv.base) + "/api/db-status").catch(() => null);
            if (r) assert.strictEqual(r.status, 200, "só no acesso de fora: a rede local entra sem PIN");
        }
        assert.ok(!fs.readFileSync(path.join(dir, "relatorio.log"), "utf8").includes("4321"), "o PIN não vai para o log");
        assert.strictEqual((await (await enviar({ remover: true })).json()).definido, false);
        assert.strictEqual((await fetch(srv.base + "/api/db-status", { headers: { "X-Forwarded-For": "203.0.113.5" } })).status, 200, "sem PIN, livre de novo");
    } finally { srv.parar(); }
});

test("servidor: PIN de administrador libera os caminhos restritos; o PIN de usuário não libera", async () => {
    const dir = montarPasta({ pinAcesso: "4321", pinAdmin: "987654" });
    const srv = await iniciarServidor(dir);
    try {
        const p = portaDe(srv.base), fora = { "X-Forwarded-For": "203.0.113.5" };
        const pelaRede = (caminho, o) => pedir("127.0.0.1", p, caminho, Object.assign({}, o, { cab: Object.assign({}, fora, (o || {}).cab) }));
        const entrar = async pin => pelaRede("/entrar", { metodo: "POST", corpo: "pin=" + pin, cab: formulario });
        const usuario = String((await entrar("4321")).h["set-cookie"]).split(";")[0];
        const rAdm = await entrar("987654");
        const adm = String(rAdm.h["set-cookie"]).split(";")[0];
        assert.match(usuario, /^fdb_pin=/);
        assert.match(adm, /^fdb_adm=/);
        for (const rota of ["/api/pin", "/api/atualizacao", "/api/fdb-atividade", "/api/log"]) {
            assert.strictEqual((await pelaRede(rota, { cab: { Cookie: usuario } })).st, 403, "usuário: " + rota);
            assert.strictEqual((await pelaRede(rota, { cab: { Cookie: adm } })).st, 200, "administrador: " + rota);
        }
        // O cookie do usuário não vira o de administrador só trocando o nome.
        assert.strictEqual((await pelaRede("/api/pin", { cab: { Cookie: "fdb_adm=" + usuario.split("=")[1] } })).st, 401);
        // As configurações seguem coerentes: o administrador lê e grava o padrão do servidor.
        const cfg = JSON.parse((await pelaRede("/api/config", { cab: { Cookie: adm } })).txt);
        assert.notStrictEqual(cfg.servidor, false);
        assert.strictEqual(JSON.parse((await pelaRede("/api/config", { cab: { Cookie: usuario } })).txt).servidor, false);
        const texto = (await pelaRede("/api/config", { cab: { Cookie: adm } })).txt + (await pelaRede("/api/pin", { cab: { Cookie: adm } })).txt;
        assert.ok(!texto.includes("987654") && !texto.includes("4321"), "os PINs nunca são devolvidos");
        const rCfg = await pelaRede("/api/config", { metodo: "POST", corpo: JSON.stringify({ toastDuration: 7000 }), cab: { Cookie: adm, "Content-Type": "application/json" } });
        assert.strictEqual(rCfg.st, 200);
        assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).toastDuration, 7000, "o administrador grava o padrão do servidor");
        // No formulário de administrador, o PIN de usuário é recusado.
        const soAdm = await pedir("127.0.0.1", p, "/entrar", { metodo: "POST", corpo: "pin=4321&admin=1", cab: Object.assign({ "X-Forwarded-For": "203.0.113.9" }, formulario) });
        assert.ok(soAdm.st === 401 && /PIN de administrador/.test(soAdm.txt), "formulário de administrador");
        // O acerto do PIN de usuário não zera os erros: o PIN de administrador continua limitado.
        for (let i = 0; i < 9; i++) await entrar("000000");
        await entrar("4321");
        await entrar("000000");
        assert.strictEqual((await entrar("987654")).st, 429, "limite de tentativas mantido");
        // PINs iguais ou curtos são recusados; a troca pelo administrador mantém o aparelho conectado.
        const enviar = corpo => pelaRede("/api/pin", { metodo: "POST", corpo: JSON.stringify(corpo), cab: { Cookie: adm, "Content-Type": "application/json" } });
        assert.strictEqual((await enviar({ pinAdmin: "1234" })).st, 400);
        assert.strictEqual((await enviar({ pin: "987654" })).st, 400);
        const troca = await enviar({ pinAdmin: "112233" });
        const novo = String(troca.h["set-cookie"]).split(";")[0];
        assert.match(novo, /^fdb_adm=/);
        assert.strictEqual((await pelaRede("/api/pin", { cab: { Cookie: adm } })).st, 401, "cookie antigo perde a validade");
        assert.strictEqual((await pelaRede("/api/pin", { cab: { Cookie: novo } })).st, 200);
        const sair = await pelaRede("/sair-admin", { metodo: "POST", cab: { Cookie: novo } });
        assert.match(String(sair.h["set-cookie"]), /fdb_adm=;.*Max-Age=0/);
        const gravado = JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
        assert.strictEqual(gravado.pinAcesso, "4321", "trocar um PIN não apaga o outro");
    } finally { srv.parar(); }
});

test("servidor: só com PIN de administrador, a rede segue livre e /entrar libera o aparelho; PINs iguais não dão acesso", async () => {
    const fora = { "X-Forwarded-For": "203.0.113.5" };
    let srv = await iniciarServidor(montarPasta({ pinAdmin: "987654" }));
    try {
        const p = portaDe(srv.base);
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/db-status", { cab: fora })).st, 200);
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/pin", { cab: fora })).st, 403);
        const r = await pedir("127.0.0.1", p, "/entrar", { metodo: "POST", corpo: "pin=987654", cab: Object.assign({}, fora, formulario) });
        assert.strictEqual(r.st, 303);
        const adm = String(r.h["set-cookie"]).split(";")[0];
        assert.strictEqual((await pedir("127.0.0.1", p, "/api/pin", { cab: Object.assign({ Cookie: adm }, fora) })).st, 200);
    } finally { srv.parar(); }
    srv = await iniciarServidor(montarPasta({ pinAcesso: "987654", pinAdmin: "987654" }));
    try {
        const r = await pedir("127.0.0.1", portaDe(srv.base), "/entrar", { metodo: "POST", corpo: "pin=987654", cab: Object.assign({}, fora, formulario) });
        assert.match(String(r.h["set-cookie"]), /^fdb_pin=/);
    } finally { srv.parar(); }
});
