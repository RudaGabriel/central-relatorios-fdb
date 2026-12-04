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
const { montarPasta, iniciarServidor } = require("./apoio");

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
