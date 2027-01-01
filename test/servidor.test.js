"use strict";
// Testes do servidor de relatório (servidor-relatorio.js): cada teste inicia o servidor
// numa pasta temporária, com o Firebird simulado de test/mock-firebird, e confere o
// comportamento pela API HTTP (auxiliares em test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/servidor.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { hojeISO, horaHaMin, esperar, montarPasta, gravarEstado, lerSqlLog, iniciarServidor } = require("./apoio");

test("servidor: somente leitura — nenhuma escrita no banco; hora corrigida só na tela, com linha de base", { timeout: 60000 }, async (t) => {
    // As vendas do teste são "N minutos atrás" com a data de HOJE: perto da
    // meia-noite elas cairiam no dia anterior (e virariam hora no futuro).
    // Só usa os casos que cabem no dia de hoje.
    const agoraT = new Date(), minHoje = agoraT.getHours() * 60 + agoraT.getMinutes();
    if (minHoje < 35) { t.skip("logo após a meia-noite: os casos de 30 min atrás não cabem no dia"); return; }
    const comGerenciais = minHoje >= 205; // 700 (2h30) e 701 (3h20) só cabem a partir das 03:25
    const dir = montarPasta({}, {
        nfce: [{ numero: "100", hora: horaHaMin(30) }, { numero: "101", hora: horaHaMin(0.2) }]
    });
    const srv = await iniciarServidor(dir);
    const cacheHoras = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "hora-fixada-cache.json"), "utf8")); } catch (_) { return {}; } };
    const k = n => hojeISO() + "|" + n;
    const hhmm = v => !!v && /^\d{2}:\d{2}$/.test(v.hora);
    try {
        // Linha de base (1ª geração após ligar): o que já existe só é registrado.
        for (let t = 0; t < 100 && !cacheHoras()[k("101")]; t++) await esperar(100);
        let c = cacheHoras();
        assert.strictEqual(c[k("100")] && c[k("100")].hora, "OK", "venda de 30 min atrás que já existia ao ligar NÃO pode ser corrigida");
        assert.strictEqual(c[k("101")] && c[k("101")].hora, "OK");

        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        st.nfce.find(r => r.numero === "101").hora = horaHaMin(20);          // já vista → nunca corrigir
        st.nfce.push({ numero: "102", hora: horaHaMin(10) });                  // nova e velha → corrigir na tela
        st.nfce.push({ numero: "103", hora: horaHaMin(0.1) });                 // nova e recente → aceitar
        if (comGerenciais) {
            st.nfce.push({ numero: "700", hora: horaHaMin(150), modelo: 99 }); // gerencial 2h30 → corrigir (janela 3 h)
            st.nfce.push({ numero: "701", hora: horaHaMin(200), modelo: 99 }); // gerencial 3h20 → fora da janela
        }
        gravarEstado(dir, st);
        for (let t = 0; t < 100 && !cacheHoras()[k("102")]; t++) await esperar(100);
        await esperar(500);

        c = cacheHoras();
        assert.ok(hhmm(c[k("102")]), "102 (nova, 10 min atrás) deveria ter a hora fixada na tela");
        if (comGerenciais) assert.ok(hhmm(c[k("700")]), "gerencial 700 (2h30 atrás) deveria ter a hora fixada na tela");
        assert.strictEqual(c[k("101")].hora, "OK", "101 já tinha sido vista — não muda");
        assert.strictEqual(c[k("103")] && c[k("103")].hora, "OK", "103 é recente — aceita como está");
        if (comGerenciais) assert.strictEqual(c[k("701")], undefined, "701 está fora da janela — ignorada");

        const log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8");
        assert.match(log, /Hora corrigida na tela \(banco não alterado\)/);
        assert.match(log, /Índices: NFCE\.DATA, PAGAMENT\.DATA — ok/, "deveria conferir os índices no catálogo");
        // Log categorizado (v2.15.4): toda linha leva [CATEGORIA] após o horário.
        const semCategoria = log.split("\n").filter(l => l.trim() && !/^\[\d\d-\d\d-\d{4}\] \[\d\d:\d\d:\d\d\] \[[A-Z]+\] /.test(l));
        assert.deepStrictEqual(semCategoria, [], "linhas sem categoria no relatorio.log");
        assert.match(log, /\] \[SERVIDOR\] === Servidor iniciado/);
        assert.match(log, /\] \[BANCO\] Índices: /);
        assert.match(log, /\] \[FASTPOLL\] FastPoll: modo completo/);
        assert.match(log, /\] \[VENDAS\] Hora corrigida na tela/);
        assert.match(log, /FastPoll: modo completo em consulta única \(NFCE, PAGAMENT\) — todas as tabelas com índice/, "todas com índice: consulta única");
        assert.match(log, /FastPoll: consulta única \(NFCE, PAGAMENT\) ~\d+ ms → a cada ~\d+ ms/, "deveria registrar o tempo medido da consulta");
        const sql = lerSqlLog(dir);
        assert.ok(!/UPDATE/.test(sql), "nenhum UPDATE pode chegar ao banco:\n" + sql);
        assert.ok(!/TX_ESCRITA/.test(sql), "toda transação deve ser SOMENTE LEITURA:\n" + sql.split("\n").filter(l => /TX_ESCRITA/.test(l)).slice(0, 5).join("\n"));
    } finally { srv.parar(); }
});

test("servidor: validações das rotas HTTP", { timeout: 60000 }, async () => {
    const dir = montarPasta();
    const srv = await iniciarServidor(dir);
    try {
        const post = (rota, corpo) => fetch(srv.base + rota, { method: "POST", headers: { "Content-Type": "application/json" }, body: corpo });

        assert.strictEqual((await post("/api/config", "null")).status, 400);

        const rCfg = await post("/api/config", JSON.stringify({ proibidos: [1, {}, null, " ok ", "ok"], teclasPersonalizadas: [{ tecla: "F3", acao: "limpar" }, { tecla: "", comando: "x" }, 5] }));
        assert.strictEqual(rCfg.status, 200);
        const cfg = await (await fetch(srv.base + "/api/config")).json();
        assert.deepStrictEqual(cfg.proibidos, ["ok"]);
        assert.deepStrictEqual(cfg.teclasPersonalizadas, [{ tecla: "F3", comando: "", acao: "limpar" }]);

        await post("/api/log-error", JSON.stringify({ msg: "x\n[01-01-2026] [10:00:00] FORJADO", stack: "a\nb" }));
        await esperar(600);
        const log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8");
        assert.ok(!/\n\[01-01-2026\] \[10:00:00\] FORJADO/.test(log), "linha forjada entrou no log");

        const rPer = await fetch(srv.base + "/periodo?i=2026-02-30&f=2026-03-01", { redirect: "manual" });
        assert.strictEqual(rPer.status, 302);
        assert.strictEqual((await fetch(srv.base + "/api/navigate/periodo/2026-02-30/2026-03-01")).status, 400);
        assert.strictEqual((await fetch(srv.base + "/api/navigate/hash/periodo")).status, 200);
        assert.strictEqual((await fetch(srv.base + "/api/navigate/foco")).status, 200);

        // Janela de correção de horário: padrão 180, limites 5–720, alterável pela API.
        assert.strictEqual(cfg.janelaCorrecaoHoraMin, 180);
        assert.strictEqual((await post("/api/config", JSON.stringify({ janelaCorrecaoHoraMin: 1000 }))).status, 400);
        assert.strictEqual((await post("/api/config", JSON.stringify({ janelaCorrecaoHoraMin: 240 }))).status, 200);
        assert.strictEqual((await (await fetch(srv.base + "/api/config")).json()).janelaCorrecaoHoraMin, 240);
        assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).janelaCorrecaoHoraMin, 240);
    } finally { srv.parar(); }
});

test("servidor: controle remoto — temas, tema e aviso nas abas, info, log e programas", { timeout: 60000 }, async () => {
    const marca = path.join(os.tmpdir(), "prog-aberto-" + process.pid + "-" + Date.now() + ".txt");
    const dir = montarPasta({ programas: [
        { nome: "Teste Node", caminho: process.execPath, args: ["-e", "require('fs').writeFileSync(" + JSON.stringify(marca) + ",'ok')"] },
        { nome: "Inexistente", caminho: "/caminho/que/nao/existe.exe" }
    ] });
    const srv = await iniciarServidor(dir);
    const ctrl = new AbortController();
    try {
        const post = (rota, corpo) => fetch(srv.base + rota, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
        // Temas vêm do próprio gerador (fonte única).
        const t = await (await fetch(srv.base + "/api/temas")).json();
        assert.ok(t.temas.some(x => x.id === "hud") && t.temas.some(x => x.id === "light"), "lista de temas lida do gerador");
        assert.strictEqual((await fetch(srv.base + "/api/navigate/tema/nao-existe")).status, 400);

        // Uma "aba" conectada por SSE recebe o tema e o aviso.
        const sse = await fetch(srv.base + "/api/events", { signal: ctrl.signal });
        const leitor = sse.body.getReader();
        let recebido = "";
        const ler = (async () => { try { for (;;) { const { value, done } = await leitor.read(); if (done) break; recebido += Buffer.from(value).toString("utf8"); } } catch (_) {} })();
        await esperar(300);
        const rt = await (await fetch(srv.base + "/api/navigate/tema/hud")).json();
        assert.strictEqual(rt.ok, true); assert.ok(rt.clients >= 1);
        assert.strictEqual((await post("/api/navigate/aviso", { msg: "" })).status, 400);
        const ra = await (await post("/api/navigate/aviso", { msg: "Fechamento às 18h\n", segundos: 5 })).json();
        assert.strictEqual(ra.ok, true);
        for (let i = 0; i < 20 && !/"type":"aviso"/.test(recebido); i++) await esperar(100);
        assert.match(recebido, /"type":"tema","id":"hud"/);
        assert.match(recebido, /"type":"aviso","msg":"Fechamento às 18h","segundos":5/);

        const info = await (await fetch(srv.base + "/api/info")).json();
        assert.ok(info.ok && /^v\d+\.\d+\.\d+$/.test(info.servidor) && info.gerador && info.node);

        await esperar(300);
        const lg = await (await fetch(srv.base + "/api/log?linhas=5&filtro=aviso")).json();
        assert.ok(lg.ok && lg.linhas.length >= 1 && lg.linhas.every(l => /aviso/i.test(l)));

        // Programas: só os do config.json local (+ 2 fixos); pela rede, só pelo nome.
        const pr = await (await fetch(srv.base + "/api/programas")).json();
        const nomes = pr.programas.map(p => p.nome);
        assert.ok(nomes.includes("Pasta do sistema") && nomes.includes("Log do servidor") && nomes.includes("Teste Node"));
        assert.strictEqual(pr.programas.find(p => p.nome === "Inexistente").existe, false);
        assert.strictEqual((await post("/api/programas/abrir", { nome: "Inexistente" })).status, 404);
        assert.strictEqual((await post("/api/programas/abrir", { nome: "calc" })).status, 404);
        const ab = await post("/api/programas/abrir", { nome: "teste node" });
        assert.strictEqual(ab.status, 200);
        for (let i = 0; i < 30 && !fs.existsSync(marca); i++) await esperar(100);
        assert.ok(fs.existsSync(marca), "o programa da lista foi aberto");
        // A lista não pode ser alterada pela rede (o /api/config ignora "programas").
        await post("/api/config", { programas: [{ nome: "X", caminho: "/bin/sh" }] });
        const cfgDisco = JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
        assert.ok(!cfgDisco.programas.some(p => p.nome === "X"), "/api/config não pode cadastrar programas");
        ctrl.abort(); await ler;
    } finally { try { ctrl.abort(); } catch (_) {} try { fs.unlinkSync(marca); } catch (_) {} srv.parar(); }
});

test("servidor: preferências por aparelho — uma não afeta a outra; só o computador do servidor muda para todos", async () => {
    const dir = montarPasta({ toastDuration: 5000, proibidos: [] }, { nfce: [{ numero: "500", hora: horaHaMin(5) }] });
    const json = r => r.json();
    const cfgDisco = () => JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
    const prefsDisco = () => JSON.parse(fs.readFileSync(path.join(dir, "preferencias-aparelhos.json"), "utf8")).aparelhos;
    // 1ª parte: localhost tratado como aparelho da rede (RELATORIO_DISP_LOCAL=1).
    let srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    let A, B;
    try {
        const cookieDe = async () => {
            const r = await fetch(srv.base + "/api/db-status");
            const m = String(r.headers.get("set-cookie") || "").match(/fdb_ap=([a-f0-9]{32})/);
            assert.ok(m, "aparelho novo deveria ganhar o cookie fdb_ap");
            return "fdb_ap=" + m[1];
        };
        A = await cookieDe(); B = await cookieDe();
        assert.notStrictEqual(A, B, "cada aparelho tem o seu identificador");
        const com = (c, extra) => Object.assign({ headers: Object.assign({ Cookie: c, "Content-Type": "application/json" }, (extra && extra.headers) || {}) }, extra || {}, { headers: Object.assign({ Cookie: c, "Content-Type": "application/json" }, (extra && extra.headers) || {}) });
        const r1 = await fetch(srv.base + "/api/config", com(A, { method: "POST", body: JSON.stringify({ toastDuration: 9000, proibidos: ["RACAO"], appName: "Invasor", pollInterval: 900 }) })).then(json);
        assert.strictEqual(r1.ok, true); assert.strictEqual(r1.escopo, "aparelho");
        assert.ok(r1.ignorados.includes("appName") && r1.ignorados.includes("pollInterval"), "configurações do sistema ignoradas para aparelho");
        const cA = await fetch(srv.base + "/api/config", com(A)).then(json);
        assert.strictEqual(cA.servidor, false); assert.strictEqual(cA.toastDuration, 9000); assert.deepStrictEqual(cA.proibidos, ["RACAO"]);
        assert.strictEqual(cA.appName, "Teste", "nome do sistema não muda por aparelho");
        const cB = await fetch(srv.base + "/api/config", com(B)).then(json);
        assert.strictEqual(cB.toastDuration, 5000, "o outro aparelho continua no padrão"); assert.deepStrictEqual(cB.proibidos, []);
        assert.strictEqual(cfgDisco().appName, "Teste"); assert.deepStrictEqual(cfgDisco().proibidos, [], "config.json não muda por aparelho");
        assert.strictEqual(cfgDisco().pollInterval, 200);
        // proibidos pelo editor da página (POST /api/proibidos) também só dele
        assert.strictEqual((await fetch(srv.base + "/api/proibidos", com(B, { method: "POST", body: JSON.stringify(["GRANEL"]) })).then(json)).escopo, "aparelho");
        assert.deepStrictEqual((await fetch(srv.base + "/api/proibidos", com(A)).then(json)).proibidos, ["RACAO"]);
        const pB = await fetch(srv.base + "/api/proibidos", com(B)).then(json);
        assert.deepStrictEqual(pB.proibidos, ["GRANEL"]); assert.strictEqual(pB.efetivo, true);
        assert.deepStrictEqual(cfgDisco().proibidos, []);
        assert.deepStrictEqual((await fetch(srv.base + "/api/proibidos-servidor", com(A)).then(json)).proibidos, [], "lista padrão do servidor (para importar)");
        // banco e ícone: só no computador do servidor
        assert.strictEqual((await fetch(srv.base + "/api/salvar-fdb", com(A, { method: "POST", body: JSON.stringify({ caminho: "C:\\x.fdb" }) }))).status, 403);
        assert.strictEqual((await fetch(srv.base + "/api/upload-favicon", com(A, { method: "POST", body: "x" }))).status, 403);
        // a página do aparelho já vem com as preferências dele
        let html = "";
        for (let i = 0; i < 60 && !html.includes("window.__APARELHO__="); i++) { html = await fetch(srv.base + "/", com(A)).then(r => r.text()); if (!html.includes("window.__APARELHO__=")) await esperar(250); }
        assert.match(html, /window\.__APARELHO__=\{"servidor":false,"prefs":\{"toastDuration":9000,"proibidos":\["RACAO"\]/);
        // apelido do aparelho: só dele, limpo de caracteres perigosos, sem virar "preferência própria"
        const rAp = await fetch(srv.base + "/api/config", com(A, { method: "POST", body: JSON.stringify({ apelido: '  Celular do <b>Caixa 1</b>  ' }) })).then(json);
        assert.strictEqual(rAp.ok, true); assert.deepStrictEqual(rAp.alterados, ["apelido"]);
        assert.strictEqual((await fetch(srv.base + "/api/config", com(A)).then(json)).aparelho.apelido, "Celular do b Caixa 1 /b");
        assert.strictEqual((await fetch(srv.base + "/api/config", com(B)).then(json)).aparelho.apelido, "", "o outro aparelho não ganha o apelido");
        assert.strictEqual((await fetch(srv.base + "/api/config", com(A, { method: "POST", body: JSON.stringify({ apelido: "Celular do Caixa 1" }) })).then(json)).ok, true);
        const pf = await fetch(srv.base + "/api/preferencias", com(B)).then(json);
        assert.deepStrictEqual(pf.prefs.proibidos, ["GRANEL"]); assert.strictEqual(pf.personalizado.toastDuration, false);
    } finally { srv.parar(); }
    await esperar(300);
    // 2ª parte: o computador do servidor (localhost) edita um aparelho e muda para todos.
    srv = await iniciarServidor(dir);
    try {
        const idA = A.split("=")[1], idB = B.split("=")[1];
        const post = (rota, corpo) => fetch(srv.base + rota, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then(json);
        const c = await fetch(srv.base + "/api/config").then(json);
        assert.strictEqual(c.servidor, true); assert.strictEqual(c.escopo, "servidor"); assert.strictEqual(c.toastDuration, 5000);
        const e = await post("/api/config?aparelho=" + idA, { toastDuration: 7000 });
        assert.strictEqual(e.ok, true); assert.strictEqual(e.escopo, "aparelho");
        assert.strictEqual(prefsDisco()[idA].prefs.toastDuration, 7000); assert.deepStrictEqual(prefsDisco()[idA].prefs.proibidos, ["RACAO"]);
        const vA = await fetch(srv.base + "/api/config?aparelho=" + idA).then(json);
        assert.strictEqual(vA.escopo, "aparelho-editado"); assert.strictEqual(vA.toastDuration, 7000); assert.strictEqual(vA.personalizado.proibidos, true);
        assert.strictEqual((await fetch(srv.base + "/api/config?aparelho=..%2Fx")).status, 400, "chave de aparelho inválida");
        assert.strictEqual(vA.aparelho.apelido, "Celular do Caixa 1", "o computador do servidor vê o apelido");
        assert.strictEqual((await post("/api/config?aparelho=" + idA, { restaurar: true })).ok, true);
        assert.deepStrictEqual(prefsDisco()[idA].prefs, {}, "restaurar apaga as preferências do aparelho");
        assert.strictEqual(prefsDisco()[idA].apelido, "Celular do Caixa 1", "restaurar mantém o apelido");
        assert.strictEqual((await post("/api/config?aparelho=" + idA, { apelido: "" })).ok, true);
        assert.strictEqual(prefsDisco()[idA], undefined, "sem apelido e sem preferências, o aparelho sai do arquivo");
        // padrão novo aplicado a todos: B perde a lista própria
        assert.strictEqual((await post("/api/config", { toastDuration: 6000, proibidos: ["PADRAO"], aplicarTodos: true })).ok, true);
        assert.strictEqual(cfgDisco().toastDuration, 6000); assert.deepStrictEqual(cfgDisco().proibidos, ["PADRAO"]);
        const vB = await fetch(srv.base + "/api/config?aparelho=" + idB).then(json);
        assert.strictEqual(vB.toastDuration, 6000); assert.deepStrictEqual(vB.proibidos, ["PADRAO"]);
        assert.deepStrictEqual((await fetch(srv.base + "/api/proibidos-servidor").then(json)).proibidos, ["PADRAO"]); assert.strictEqual(vB.personalizado.proibidos, false);
    } finally { srv.parar(); }
});

test("servidor: acesso de fora — túnel/proxy nunca vale como o computador do servidor; /api/qr traz o endereço externo", async () => {
    const dir = montarPasta({}, { nfce: [{ numero: "600", hora: horaHaMin(5) }] });
    const srv = await iniciarServidor(dir);
    try {
        const local = await fetch(srv.base + "/api/config").then(r => r.json());
        assert.strictEqual(local.servidor, true, "localhost sem proxy = computador do servidor");
        for (const h of [{ "X-Forwarded-For": "203.0.113.9" }, { "CF-Connecting-IP": "203.0.113.9" }, { "Forwarded": "for=203.0.113.9" }, { "X-Real-IP": "203.0.113.9" }]) {
            const c = await fetch(srv.base + "/api/config", { headers: h }).then(r => r.json());
            assert.strictEqual(c.servidor, false, "via proxy (" + Object.keys(h)[0] + ") não é o computador do servidor");
            assert.strictEqual((await fetch(srv.base + "/api/dispositivos", { headers: h })).status, 403, "via proxy não é rede local");
            const sv = await fetch(srv.base + "/api/salvar-fdb", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, h), body: JSON.stringify({ caminho: "C:\\x.fdb" }) });
            assert.strictEqual(sv.status, 403, "via proxy não troca o banco");
        }
        const q = await fetch(srv.base + "/api/qr").then(r => r.json());
        assert.ok(q.ok && /^http:\/\//.test(q.url) && "externo" in q, "/api/qr traz url e externo (Tailscale ou null)");
        const pg = await fetch(srv.base + "/qr").then(r => r.text());
        assert.match(pg, /Fora da loja/);
    } finally { srv.parar(); }
});

test("servidor: /config volta para a tela de origem só dentro deste servidor; tela de carregamento obedece a bandeja", async () => {
    const dir = montarPasta({}, { nfce: [{ numero: "700", hora: horaHaMin(5) }] });
    const srv = await iniciarServidor(dir);
    try {
        const voltar = async q => { const h = await fetch(srv.base + "/config" + q).then(r => r.text()); const m = h.match(/data-voltar="([^"]*)"/); return m ? m[1] : null; };
        assert.strictEqual(await voltar(""), "/");
        assert.strictEqual(await voltar("?voltar=" + encodeURIComponent("/periodo?i=2026-10-01&f=2026-10-02")), "/periodo?i=2026-10-01&amp;f=2026-10-02");
        for (const ruim of ["//evil.example/x", "https://evil.example", "\\\\evil\\x", "/a b", "/x\"onmouseover=\"alert(1)", "/config", "/config?voltar=/"]) {
            assert.strictEqual(await voltar("?voltar=" + encodeURIComponent(ruim)), "/", "voltar recusado: " + ruim);
        }
        const h = await fetch(srv.base + "/config?voltar=" + encodeURIComponent("/periodo")).then(r => r.text());
        assert.match(h, /Voltar para a tela anterior/);
    } finally { srv.parar(); }
});

test("servidor: dispositivos conectados — log com tipo, IP e nome, rotas, telas e /api/dispositivos", { timeout: 60000 }, async () => {
    const dir = montarPasta();
    // RELATORIO_DISP_LOCAL=1: trata 127.0.0.1 como um aparelho da rede (só para o teste).
    const srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    const h = { "User-Agent": UA };
    const ctrl = new AbortController();
    try {
        assert.strictEqual((await fetch(srv.base + "/api/temas", { headers: h })).status, 200);
        for (let i = 0; i < 3; i++) await fetch(srv.base + "/api/status", { headers: h });
        const sse = await fetch(srv.base + "/api/events", { headers: h, signal: ctrl.signal });
        const leitor = sse.body.getReader(); const ler = (async () => { try { for (;;) { const { done } = await leitor.read(); if (done) break; } } catch (_) {} })();
        await esperar(2200);   // nome do aparelho: até ~1,6 s procurando
        const lst = await (await fetch(srv.base + "/api/dispositivos", { headers: h })).json();
        assert.strictEqual(lst.ok, true);
        const d = lst.dispositivos.find(x => x.ip === "127.0.0.1");
        assert.ok(d, "o aparelho aparece em /api/dispositivos");
        assert.strictEqual(d.tipo, "Celular"); assert.strictEqual(d.modelo, "iPhone");
        assert.strictEqual(d.sistema, "iOS 17.5"); assert.strictEqual(d.navegador, "Safari 17.5");
        assert.strictEqual(d.telasAbertas, 1);
        assert.strictEqual(d.rotas["/api/temas"], 1, "rota contada");
        assert.ok(!("/api/status" in d.rotas), "batimento não entra nas rotas (vai para o resumo)");
        // Recarregamento da tela (fecha e reabre em < 8 s) não gera "fechada"/"aberta":
        // uma 2ª tela abre e fecha logo; depois a 1ª fecha de verdade (a linha sai após 8 s).
        const abrirTela = async (c) => { const r = await fetch(srv.base + "/api/events", { headers: h, signal: c.signal }); r.body.getReader().read().catch(() => {}); };
        const ctrl2 = new AbortController(), ctrl3 = new AbortController();
        await abrirTela(ctrl2); await esperar(300);             // 2ª tela: "aberta" (agora: 2)
        ctrl2.abort(); await esperar(300);                      // fecha…
        await abrirTela(ctrl3); await esperar(300);             // …e reabre logo: recarregamento
        ctrl.abort(); ctrl3.abort(); await ler; await esperar(9000);
        const log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8");
        assert.strictEqual((log.match(/Tela aberta \(tempo real\)/g) || []).length, 2, "a reabertura rápida conta como recarregamento");
        assert.match(log, /\[CONEXAO\] Novo dispositivo conectado: Celular iPhone \(iOS 17\.5, Safari 17\.5\) \| IP 127\.0\.0\.1 \| nome: /);
        assert.match(log, /\[API\] API: GET \/api\/temas ← (?:[^\s←—][^←—]* \()?127\.0\.0\.1\)? → 200 \(\d+ ms\)/);
        assert.match(log, /\[CONEXAO\] Tela aberta \(tempo real\) em (?:[^\s←—][^←—]* \()?127\.0\.0\.1\)? — telas abertas agora: 1/);
        assert.match(log, /\[CONEXAO\] Tela fechada em (?:[^\s←—][^←—]* \()?127\.0\.0\.1\)? — telas abertas agora: 0/);
        assert.ok(log.indexOf("Novo dispositivo conectado") < log.indexOf("API: GET /api/temas"), "a linha do aparelho vem antes das rotas dele");
        assert.ok(!/API: GET \/api\/status/.test(log), "batimento não gera uma linha por chamada");
    } finally { try { ctrl.abort(); } catch (_) {} srv.parar(); }
});

test("servidor: encerramento ordenado registra no log, avisa as abas e sai com código 0", { timeout: 60000 }, async () => {
    const dir = montarPasta();
    const srv = await iniciarServidor(dir);
    let codigo = null;
    const saiu = new Promise(r => srv.proc.once("exit", c => { codigo = c; r(); }));
    try {
        // Conecta no fluxo SSE para receber o aviso de encerramento.
        const controle = new AbortController();
        const sse = await fetch(srv.base + "/api/events", { signal: controle.signal });
        const leitor = sse.body.getReader();
        let recebido = "";
        const lendo = (async () => { try { for (;;) { const { value, done } = await leitor.read(); if (done) break; recebido += Buffer.from(value).toString("utf8"); } } catch (_) {} })();

        // Antes de encerrar (v2.15.5): pollStatus rodando sem nenhuma venda nova;
        // erro da tela com várias linhas; pollInterval/maxLogLines fora da faixa.
        await esperar(4000);
        await fetch(srv.base + "/api/log-error", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ msg: "erro de teste", stack: "linha A\nlinha B\nlinha C" }) });
        const rc = await fetch(srv.base + "/api/config", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pollInterval: 500000000, maxLogLines: 999999999 }) });
        assert.ok(rc.status < 500, "config fora da faixa não pode derrubar a rota");
        const cfgEf = await (await fetch(srv.base + "/api/config")).json();
        assert.ok(cfgEf.pollInterval >= 100 && cfgEf.pollInterval <= 60000, "pollInterval efetivo fora da faixa: " + cfgEf.pollInterval);
        assert.ok(cfgEf.maxLogLines >= 100 && cfgEf.maxLogLines <= 100000, "maxLogLines efetivo fora da faixa: " + cfgEf.maxLogLines);

        const r = await fetch(srv.base + "/api/encerrar?origem=teste-automatico");
        assert.strictEqual(r.status, 200);
        await Promise.race([saiu, esperar(8000)]);
        controle.abort(); await lendo;

        assert.strictEqual(codigo, 0, "o servidor deveria sair com código 0");
        assert.match(recebido, /"type":"encerrando"/, "as abas deveriam receber o aviso de encerramento");
        const log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8");
        assert.match(log, /=== Servidor encerrado: encerramento solicitado por teste-automatico ===/);
        assert.ok(!/Dados alterados/.test(log), "sem venda nova, a verificação de reserva não pode acusar mudança (vendas+pagamentos × vendas):\n" + log);
        const semCat = log.split("\n").filter(l => l.trim() && !/^\[\d\d-\d\d-\d{4}\] \[\d\d:\d\d:\d\d\] \[[A-Z]+\] /.test(l));
        assert.deepStrictEqual(semCat, [], "toda linha física (inclusive stack de várias linhas) leva data, hora e categoria");
        assert.match(log, /\[NAVEGADOR\]     \| linha B/, "linhas de continuação do stack");
    } finally { srv.parar(); }
});

test("servidor: fast-poll completo detecta mudanças que não alteram quantidade nem total geral", { timeout: 90000 }, async () => {
    // Como na loja real: índice só em NFCE.DATA → NFCE na parte rápida,
    // PAGAMENT na complementar.
    const dir = montarPasta({}, {
        indices: ["NFCE.DATA"],
        nfce: [{ numero: "101", hora: horaHaMin(0.1), vendedor: "VENDEDOR D", modelo: 65 }],
        pag:  [{ numero: "101", hora: horaHaMin(0.1) }]
    });
    const srv = await iniciarServidor(dir);
    const log = () => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } };
    const geracoes = () => lerSqlLog(dir).split("\n").filter(l => l === "GERACAO").length;
    const alterar = fn => { const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8")); fn(st); gravarEstado(dir, st); };
    // Espera pela condição (até 10 s) em vez de um tempo fixo: com a máquina
    // ocupada a geração pode demorar mais, e o teste não deve depender disso.
    const etapa = async (fn, padrao, msg) => {
        const g0 = geracoes();
        alterar(fn);
        for (let t = 0; t < 100 && !(padrao.test(log()) && geracoes() > g0); t++) await esperar(100);
        assert.match(log(), padrao, msg + "\n" + log().split("\n").filter(l => /FastPoll/.test(l)).join("\n"));
        assert.ok(geracoes() > g0, msg + ": deveria regerar o relatório");
    };
    try {
        await esperar(7000);
        assert.match(log(), /FastPoll: modo completo/, "deveria entrar no modo completo");
        // /api/status: contagem por tipo preenchida pelo fast-poll (antes ficava -1
        // até a 1ª conferência do pollStatus).
        const st0 = await (await fetch(srv.base + "/api/status")).json();
        assert.deepStrictEqual({ g: st0.g, nfc: st0.nfc, nf: st0.nf },
            { g: { qt: 0, tot: 0 }, nfc: { qt: 1, tot: 10 }, nf: { qt: 0, tot: 0 } }, "contagem por tipo no /api/status");
        assert.match(log(), /AVISO índices: sem índice em PAGAMENT\.DATA —/, "deveria avisar só o que falta");
        assert.match(log(), /duas partes pelos índices — rápida: NFCE \(com índice\) \| complementar: PAGAMENT \(sem índice/, "deveria dividir pelos índices");
        assert.match(log(), /FastPoll: consulta rápida \(NFCE, com índice\) ~\d+ ms → a cada ~\d+ ms \| complementar \(PAGAMENT, sem índice\) ~\d+ ms/, "deveria medir as duas partes separadamente");
        await etapa(st => { st.nfce[0].vendedor = "BIA"; },
            /FastPoll: NFC-e: venda alterada/, "troca de vendedor (mesma quantidade e total)");
        await etapa(st => { st.nfce[0].modelo = 99; },
            /Gerencial: vendas 0 → 1 \(↑ \+1\).*NFC-e: vendas 1 → 0 \(↓ -1\)/, "venda mudou de NFC-e para gerencial (mesmo valor)");
        await etapa(st => { st.pag[0].forma = "05 PIX"; },
            /Pagamentos: forma ou valor alterado/, "troca de forma de pagamento");
        await etapa(st => { st.nfce[0].total = 15; },
            /Gerencial: total R\$ 10,00 → R\$ 15,00 \(↑ \+R\$ 5,00\)/, "aumento de valor");
        await etapa(st => { st.nfce[0].total = 12; },
            /Gerencial: total R\$ 15,00 → R\$ 12,00 \(↓ −R\$ 3,00\)/, "redução de valor");
    } finally { srv.parar(); }
});

test("servidor: venda e pagamento gravados em momentos diferentes geram UM refresh só", { timeout: 60000 }, async () => {
    // Como no caixa real: a venda (NFCE) é gravada e o pagamento (PAGAMENT) vem
    // numa transação separada um pouco depois. Antes: dois "→ regerando".
    const dir = montarPasta({}, {
        indices: ["NFCE.DATA"],
        nfce: [{ numero: "101", hora: horaHaMin(0.1) }],
        pag:  [{ numero: "101", hora: horaHaMin(0.1) }]
    });
    const srv = await iniciarServidor(dir);
    const log = () => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } };
    const geracoes = () => lerSqlLog(dir).split("\n").filter(l => l === "GERACAO").length;
    const alterar = fn => { const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8")); fn(st); gravarEstado(dir, st); };
    const regerando = () => (log().match(/FastPoll: .*→ regerando\./g) || []).length;
    try {
        for (let t = 0; t < 100 && !/consulta rápida \(NFCE, com índice\)/.test(log()); t++) await esperar(100);
        await esperar(1500);
        const g0 = geracoes(), r0 = regerando();
        alterar(st => { st.nfce.push({ numero: "102", hora: horaHaMin(0.1) }); });
        await esperar(400);
        alterar(st => { st.pag.push({ numero: "102", hora: horaHaMin(0.1) }); });
        await esperar(4000);
        const linhas = log().split("\n").filter(l => /FastPoll: .*→ regerando\./.test(l)).slice(r0);
        assert.strictEqual(linhas.length, 1, "deveria haver UMA detecção (venda + pagamento juntos):\n" + linhas.join("\n"));
        assert.match(linhas[0], /vendas 1 → 2 .*Pagamentos: 1 → 2/, "a linha deve trazer a venda e o pagamento");
        assert.match(linhas[0], /\] \[VENDAS\] FastPoll: /, "detecção de venda na categoria [VENDAS]");
        assert.strictEqual(geracoes() - g0, 1, "deveria gerar o relatório UMA vez");

        // Venda EXCLUÍDA: a venda sai e o pagamento sai 400 ms depois → um refresh.
        const g2 = geracoes(), r2 = regerando();
        alterar(st => { st.nfce = st.nfce.filter(r => r.numero !== "102"); });
        await esperar(400);
        alterar(st => { st.pag = st.pag.filter(r => r.numero !== "102"); });
        await esperar(4000);
        const lx = log().split("\n").filter(l => /FastPoll: .*→ regerando\./.test(l)).slice(r2);
        assert.strictEqual(lx.length, 1, "exclusão: uma detecção (venda + pagamento):\n" + lx.join("\n"));
        assert.match(lx[0], /vendas 2 → 1 .*Pagamentos: 2 → 1/);
        assert.strictEqual(geracoes() - g2, 1, "exclusão: uma geração");

        // Gerencial CONVERTIDO em NFC-e (como no caixa): some do gerencial e fica
        // "aguardando autorização" (total 0) ~1,5 s, vira NFC-e autorizada e, logo
        // depois, a forma do pagamento muda → antes 3 refresh, agora UM.
        alterar(st => { st.nfce.push({ numero: "103", hora: horaHaMin(0.1), modelo: 99, total: 20 }); st.pag.push({ numero: "103", hora: horaHaMin(0.1), valor: 20 }); });
        await esperar(4000);
        const g3 = geracoes(), r3 = regerando();
        alterar(st => { const v = st.nfce.find(r => r.numero === "103"); v.modelo = 65; v.total = 0; });
        await esperar(1500);
        alterar(st => { st.nfce.find(r => r.numero === "103").total = 20; });
        await esperar(300);
        alterar(st => { st.pag.find(r => r.numero === "103").forma = "05 PIX"; });
        await esperar(4000);
        const lc = log().split("\n").filter(l => /FastPoll: .*→ regerando\./.test(l)).slice(r3);
        assert.strictEqual(lc.length, 1, "conversão em NFC-e: uma detecção:\n" + lc.join("\n"));
        assert.match(lc[0], /Gerencial: vendas 1 → 0 .*NFC-e: vendas 1 → 2 .*Pagamentos: forma ou valor alterado/);
        assert.strictEqual(geracoes() - g3, 1, "conversão em NFC-e: uma geração");

        // Mudança que não traz pagamento (troca de vendedor): gera logo, uma vez.
        const g1 = geracoes(), r1 = regerando();
        alterar(st => { st.nfce[0].vendedor = "BIA"; });
        for (let t = 0; t < 40 && regerando() === r1; t++) await esperar(50);
        assert.strictEqual(regerando() - r1, 1, "troca de vendedor: uma detecção");
        await esperar(1500);
        assert.strictEqual(geracoes() - g1, 1, "troca de vendedor: uma geração");
    } finally { srv.parar(); }
});

test("servidor: fast-poll põe na parte rápida a tabela que TEM índice (mesmo que não seja a NFCE)", { timeout: 60000 }, async () => {
    const dir = montarPasta({}, {
        indices: ["PAGAMENT.DATA"],
        nfce: [{ numero: "101", hora: horaHaMin(0.1) }],
        pag:  [{ numero: "101", hora: horaHaMin(0.1) }]
    });
    const srv = await iniciarServidor(dir);
    const log = () => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } };
    const alterar = fn => { const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8")); fn(st); gravarEstado(dir, st); };
    const aguardar = async re => { for (let t = 0; t < 100 && !re.test(log()); t++) await esperar(100); };
    try {
        await aguardar(/consulta rápida \(PAGAMENT, com índice\)/);
        assert.match(log(), /AVISO índices: sem índice em NFCE\.DATA —/);
        assert.match(log(), /duas partes pelos índices — rápida: PAGAMENT \(com índice\) \| complementar: NFCE \(sem índice/);
        alterar(st => { st.pag[0].forma = "05 PIX"; });
        await aguardar(/Pagamentos: forma ou valor alterado/);
        assert.match(log(), /Pagamentos: forma ou valor alterado/, "mudança na parte rápida (PAGAMENT)");
        alterar(st => { st.nfce.push({ numero: "102", hora: horaHaMin(0.1) }); });
        await aguardar(/vendas 1 → 2/);
        assert.match(log(), /vendas 1 → 2 \(↑ \+1\)/, "mudança na parte complementar (NFCE) também é detectada");
    } finally { srv.parar(); }
});

test("servidor: sem suporte à consulta completa, o fast-poll segue no modo básico", { timeout: 60000 }, async () => {
    const dir = montarPasta({}, { semHash: true, semIndice: true, nfce: [{ numero: "101", hora: horaHaMin(0.1) }] });
    const srv = await iniciarServidor(dir);
    const log = () => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } };
    try {
        // O fast-poll só começa alguns segundos depois de o servidor iniciar: aguarda a mensagem (até 30 s), em vez de uma espera fixa
        // que falhava em máquina lenta.
        const aguardar = async regex => { for (let i = 0; i < 150 && !regex.test(log()); i++) await esperar(200); };
        await aguardar(/consulta completa indisponível neste banco .*modo básico/);
        await aguardar(/AVISO índices: sem índice em NFCE\.DATA, PAGAMENT\.DATA/);
        assert.match(log(), /consulta completa indisponível neste banco .*modo básico/);
        assert.match(log(), /AVISO índices: sem índice em NFCE\.DATA, PAGAMENT\.DATA/, "deveria avisar a falta de índice");
        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        st.nfce.push({ numero: "102", hora: horaHaMin(0.1) });
        gravarEstado(dir, st);
        await aguardar(/FastPoll: vendas 2 > 1/);
        assert.match(log(), /FastPoll: vendas 2 > 1/, "o modo básico ainda deve detectar venda nova");
    } finally { srv.parar(); }
});

test("servidor: gerador pré-aquecido fica pronto e não sobra processo ao encerrar", { timeout: 60000 }, async () => {
    const dir = montarPasta({}, { nfce: [{ numero: "101", hora: horaHaMin(0.1) }] });
    const srv = await iniciarServidor(dir);
    // Linhas de comando em execução: "ps" no Linux e no macOS; no Windows, a lista de processos do próprio sistema.
    const listar = process.platform === "win32"
        ? ["powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | ForEach-Object { $_.CommandLine }"]]
        : ["ps", ["-eo", "pid,args"]];
    const reservas = () => {
        const r = spawnSync(listar[0], listar[1], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
        assert.ok(r.status === 0 && r.stdout.includes("node"), "não foi possível listar os processos: " + (r.error || r.stderr));   // o próprio teste está na lista
        return r.stdout.split("\n").filter(l => l.includes("node-firebird") && l.includes(dir));
    };
    try {
        await esperar(4000);
        assert.ok(reservas().length >= 1, "deveria haver um gerador pré-aquecido esperando a ordem");
        // Uma venda nova usa a reserva e uma nova é preparada em seguida.
        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        st.nfce.push({ numero: "102", hora: horaHaMin(0.1) });
        gravarEstado(dir, st);
        await esperar(3000);
        assert.strictEqual(reservas().length, 1, "deveria repor exatamente uma reserva");
        const r = await fetch(srv.base + "/api/encerrar?origem=teste");
        assert.strictEqual(r.status, 200);
        await esperar(2500);
        assert.strictEqual(reservas().length, 0, "nenhum gerador pode sobrar depois de encerrar:\n" + reservas().join("\n"));
    } finally { srv.parar(); }
});

test("servidor: rajada de vendas sem pausa — a tela continua atualizando (geração não é cancelada)", { timeout: 60000 }, async () => {
    // Geração de 300 ms (banco lento) e uma alteração a cada 60 ms: antes, cada
    // alteração cancelava a geração em curso e nenhuma terminava até a rajada parar.
    const dir = montarPasta({}, { atrasoGeracaoMs: 300, nfce: [{ numero: "101", hora: horaHaMin(0.1), total: 10 }] });
    const srv = await iniciarServidor(dir);
    const http = require("node:http");
    let recargas = 0;
    const req = http.get(srv.base + "/api/events", res => { res.setEncoding("utf8"); res.on("data", d => { recargas += (d.match(/"type":"reload"/g) || []).length; }); });
    try {
        await esperar(6000);
        recargas = 0;
        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        const fimRajada = Date.now() + 3000;
        let v = 10;
        while (Date.now() < fimRajada) {               // uma alteração a cada 60 ms, sem parar
            st.nfce[0].total = ++v;
            gravarEstado(dir, st);
            await esperar(60);
        }
        const durante = recargas;
        await esperar(2500);
        assert.ok(durante >= 3, "a tela deveria atualizar várias vezes DURANTE a rajada (atualizou " + durante + "x)");
        assert.ok(recargas > durante || durante > 0, "deveria haver atualização final após a rajada");
        const log = fs.readFileSync(path.join(dir, "relatorio.log"), "utf8");
        assert.ok(!/superada por/.test(log), "nenhuma geração deveria ser cancelada/superada pelo fast-poll");
    } finally { req.destroy(); srv.parar(); }
});

test("servidor: aparelho com o relógio atrasado não recarrega sem parar (changeTs no relógio do servidor)", { timeout: 60000 }, async () => {
    // v2.24.2: changeTs (relógio do servidor) era comparado com o Date.now() do
    // aparelho. Um celular 15 s atrasado recarregava dezenas de vezes depois de
    // cada geração ("tela piscando"). Roda o script de recarga da página num
    // ambiente simulado, com o relógio do aparelho 15 s atrás, e conta as recargas.
    const dir = montarPasta({}, { nfce: [{ numero: "700", hora: horaHaMin(5), modelo: 65, total: 10 }] });
    const srv = await iniciarServidor(dir);
    try {
        let html = "";
        for (let t = 0; t < 150; t++) {
            html = await fetch(srv.base + "/").then(r => r.text());
            if (html.includes("auto-reload ativo")) break;
            await esperar(200);
        }
        const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
        const codigo = scripts.find(s => s.includes("auto-reload ativo"));
        assert.ok(codigo, "script de recarga automática não encontrado na página");
        const st = await fetch(srv.base + "/api/status").then(r => r.json());

        // Ambiente mínimo do navegador, com o relógio 15 s ATRASADO.
        const vm = require("node:vm");
        let recargas = 0, poll = null;
        const elem = () => ({ style: {}, setAttribute() {}, appendChild() {}, removeChild() {}, addEventListener() {}, classList: { add() {}, remove() {} } });
        const RealDate = Date;
        class DataAtrasada extends RealDate { static now() { return RealDate.now() - 15000; } }
        const sandbox = {
            Date: DataAtrasada, Math, JSON, Promise, Number, String, isFinite, console: { log() {} },
            localStorage: { getItem() { return null; }, setItem() {} },
            document: { cookie: "", body: elem(), documentElement: elem(), createElement: elem, getElementById: () => null, querySelector: () => null, addEventListener() {} },
            location: { href: "/", hash: "", pathname: "/", search: "", replace() { recargas++; }, assign() { recargas++; } },
            history: { replaceState() {} },
            EventSource: function () { return { close() {} }; },
            setTimeout: () => 0, setInterval: (fn) => { if (!poll) poll = fn; return 0; },
            fetch: (u, o) => fetch(srv.base + u, o),
            addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false })
        };
        sandbox.window = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(codigo, sandbox);
        assert.ok(typeof poll === "function", "poll HTTP não foi agendado");
        // Página recém-carregada: uma venda nova faz o servidor regerar (changeTs novo).
        const est = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        est.nfce.push({ numero: "701", hora: horaHaMin(0), modelo: 65, total: 20 });
        gravarEstado(dir, est);
        let mudou = false;
        for (let t = 0; t < 100 && !mudou; t++) {
            const s2 = await fetch(srv.base + "/api/status").then(r => r.json());
            mudou = s2.changeTs > st.changeTs; if (!mudou) await esperar(200);
        }
        assert.ok(mudou, "o servidor deveria registrar a mudança (changeTs)");
        // Várias consultas seguidas: deve recarregar UMA vez, não a cada consulta.
        for (let i = 0; i < 12; i++) { poll(); await esperar(150); }
        assert.strictEqual(recargas, 1, "deveria recarregar uma única vez (antes: a cada consulta, por ~15 s)");
        const stFim = await fetch(srv.base + "/api/status").then(r => r.json());
        assert.ok(typeof stFim.agora === "number" && Math.abs(stFim.agora - Date.now()) < 5000, "/api/status deveria trazer o horário do servidor (agora)");
    } finally { srv.parar(); }
});

test("servidor: gerador ilegível por alguns segundos (pasta de rede) — a tela continua com os últimos dados e a geração se recupera", { timeout: 90000 }, async () => {
    const dir = montarPasta({}, {
        nfce: [{ numero: "800", hora: horaHaMin(20), modelo: 99, total: 40, vendedor: "VENDEDOR A" }],
        pagGer: [{ numero: "800", forma: "03 PIX", valor: 40 }]
    });
    const srv = await iniciarServidor(dir);
    const lerLog = () => { try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8"); } catch (_) { return ""; } };
    const dadosDe = html => { const m = html.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/); return m ? JSON.parse(m[1]) : null; };
    const pagina = async () => { const r = await fetch(srv.base + "/"); return { status: r.status, html: await r.text() }; };
    try {
        let d = null;
        for (let i = 0; i < 120 && !d; i++) { d = dadosDe((await pagina()).html); if (!d) await esperar(250); }
        assert.ok(d && d.totais.qtd === 1, "relatório inicial com 1 venda");
        // A pasta "some": o Node não consegue ler o gerador. Uma venda nova pede outra geração.
        const gerador = path.join(dir, "gerar-relatorio-html.js"), fora = gerador + ".fora";
        fs.renameSync(gerador, fora);
        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        st.nfce.push({ numero: "801", hora: horaHaMin(1), modelo: 99, total: 25, vendedor: "VENDEDOR B" });
        st.pagGer.push({ numero: "801", forma: "01 DINHEIRO", valor: 25 });
        gravarEstado(dir, st);
        for (let i = 0; i < 120 && !/Não foi possível ler o gerador/.test(lerLog()); i++) await esperar(250);
        assert.match(lerLog(), /Não foi possível ler o gerador \(gerar-relatorio-html\.js\) na pasta do sistema/, "mensagem clara no log");
        assert.doesNotMatch(lerLog(), /Verifique se o Firebird está rodando/, "não culpa o banco");
        for (let i = 0; i < 3; i++) {
            const p = await pagina();
            assert.strictEqual(p.status, 200, "a tela não mostra a página de erro");
            const dd = dadosDe(p.html);
            if (dd) assert.strictEqual(dd.totais.qtd, 1, "últimos dados bons");
            await esperar(300);
        }
        // A pasta volta: a nova tentativa gera novamente, com a venda nova.
        fs.renameSync(fora, gerador);
        let d2 = null;
        for (let i = 0; i < 200; i++) { const dd = dadosDe((await pagina()).html); if (dd && dd.totais.qtd === 2) { d2 = dd; break; } await esperar(250); }
        assert.ok(d2, "a geração voltou a funcionar e trouxe a venda nova");
        // O servidor grava o log em lotes: espera a linha da recuperação chegar ao arquivo.
        for (let i = 0; i < 40 && !/Geração do relatório voltou a funcionar/.test(lerLog()); i++) await esperar(250);
        assert.match(lerLog(), /Geração do relatório voltou a funcionar depois de \d+ falha/);
        const rastros = (lerLog().match(/Cannot find module/g) || []).length;
        assert.ok(rastros <= 2, "o erro completo do Node não se repete a cada tentativa (" + rastros + ")");
    } finally { srv.parar(); }
});

test("servidor: fotos dos vendedores — salva, lista, serve, recusa formato inválido, remove e só no computador do servidor", { timeout: 60000 }, async () => {
    const dir = montarPasta();
    const JPG = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(64, 7)]);
    let srv = await iniciarServidor(dir);
    try {
        const nome = "Vendedor Ação  Teste";
        let j = await fetch(srv.base + "/api/foto-vendedor?nome=" + encodeURIComponent(nome), { method: "POST", body: JPG }).then(r => r.json());
        assert.strictEqual(j.ok, true); assert.match(j.foto, /^\/foto-vendedor\/[a-f0-9]{16}\.jpg\?v=\d+$/);
        const lista = await fetch(srv.base + "/api/fotos-vendedores").then(r => r.json());
        assert.strictEqual(lista.fotos["VENDEDOR ACAO TESTE"], j.foto, "nome normalizado (sem acento, maiúsculas, espaços únicos)");
        const r = await fetch(srv.base + j.foto);
        assert.strictEqual(r.status, 200); assert.ok(Buffer.from(await r.arrayBuffer()).equals(JPG));
        assert.strictEqual((await fetch(srv.base + "/api/foto-vendedor?nome=X", { method: "POST", body: "nao e imagem" })).status, 400);
        assert.strictEqual((await fetch(srv.base + "/api/foto-vendedor", { method: "POST", body: JPG })).status, 400, "sem o nome do vendedor");
        assert.strictEqual((await fetch(srv.base + "/foto-vendedor/../../config.json")).status !== 200, true, "nada fora da pasta das fotos");
        j = await fetch(srv.base + "/api/remover-foto-vendedor?nome=" + encodeURIComponent("VENDEDOR ACAO TESTE"), { method: "POST" }).then(x => x.json());
        assert.strictEqual(j.ok, true);
        assert.deepStrictEqual((await fetch(srv.base + "/api/fotos-vendedores").then(x => x.json())).fotos, {});
        assert.ok(!fs.readdirSync(path.join(dir, "fotos-vendedores")).some(f => f.endsWith(".jpg")), "arquivo apagado");
    } finally { srv.parar(); }
    srv = await iniciarServidor(dir, { RELATORIO_DISP_LOCAL: "1" });
    try {
        assert.strictEqual((await fetch(srv.base + "/api/foto-vendedor?nome=X", { method: "POST", body: JPG })).status, 403);
        assert.strictEqual((await fetch(srv.base + "/api/remover-foto-vendedor?nome=X", { method: "POST" })).status, 403);
    } finally { srv.parar(); }
});

test("servidor: limites de desconto por grupo — validação e gravação em /api/config, política nos dados do relatório e só pelo computador do servidor", { timeout: 90000 }, async () => {
    const dir = montarPasta({}, { nfce: [{ numero: "101", hora: horaHaMin(5), total: 100 }],
        alt: [{ pedido: "101", desc: "RACAO PREMIUM 15 KG", qtd: 10, total: 250, codigo: "1" }, { pedido: "101", desc: "DESCONTO", qtd: 1, total: -150 }], estoque: [{ codigo: "1", grupo: "Rações" }] });
    const srv = await iniciarServidor(dir);
    try {
        const post = async c => { const r = await fetch(srv.base + "/api/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) }); return { st: r.status, j: await r.json() }; };
        const lerCfg = () => JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
        assert.deepStrictEqual((await (await fetch(srv.base + "/api/config")).json()).limitesDesconto, { padraoPct: null, grupos: [] }, "padrão: sem limites");
        const g = (nome, maxPct, termos) => ({ nome, maxPct, termos });   // "termos" (de configurações antigas) é aceito e descartado
        const ruins = [{ limitesDesconto: "x" }, { limitesDesconto: [] }, { limitesDesconto: { grupos: "x" } }, { limitesDesconto: { grupos: [g("", 5, [])] } },
            { limitesDesconto: { grupos: [g("A", 101, [])] } }, { limitesDesconto: { grupos: [g("A", -1, [])] } }, { limitesDesconto: { grupos: [g("A", "abc", [])] } },
            { limitesDesconto: { grupos: [g("A", 5, []), g("á", 5, []), g("a", 5, [])] } },
            { limitesDesconto: { padraoPct: "abc", grupos: [] } }, { limitesDesconto: { grupos: Array.from({ length: 41 }, (_, i) => g("G" + i, 5, [])) } }, { limitesDesconto: { grupos: [null] } }];
        for (const c of ruins) { const r = await post(c); assert.strictEqual(r.st, 400, JSON.stringify(c).slice(0, 90)); assert.strictEqual(r.j.ok, false); assert.ok(r.j.erro); }
        assert.strictEqual(lerCfg().limitesDesconto, undefined, "recusa não grava nada");
        // Válido: nome sem espaços sobrando e limite com até 2 casas; "termos" de configurações antigas é descartado.
        let r = await post({ appName: "Teste2", limitesDesconto: { padraoPct: "7,5", grupos: [g("  Rações  ", "10", ["racao", " petisco ", "RACAO", "", "atum\nx"]), g("Serviços", 20.456, "banho, tosa"), g("Brinquedos", 5, undefined)] } });
        assert.strictEqual(r.st, 200, JSON.stringify(r.j));
        assert.deepStrictEqual(lerCfg().limitesDesconto, { padraoPct: 7.5, grupos: [{ nome: "Rações", maxPct: 10 }, { nome: "Serviços", maxPct: 20.46 }, { nome: "Brinquedos", maxPct: 5 }] });
        r = await post({ limitesDesconto: null }); assert.strictEqual(r.st, 200);
        assert.deepStrictEqual(lerCfg().limitesDesconto, { padraoPct: null, grupos: [] }, "null limpa a política");
        // A nova geração leva a política e os grupos aos dados do relatório.
        await post({ limitesDesconto: { grupos: [g("Rações", 10, [])] } });
        let dados = null;
        for (let i = 0; i < 60 && !dados; i++) {
            const t = await (await fetch(srv.base + "/")).text(), m = t.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/);
            if (m) { const j = JSON.parse(m[1]); if (j.limitesDesconto && j.limitesDesconto.grupos.length && j.vendas[0] && j.vendas[0].itensDetalhe.some(x => x.grupo)) dados = j; }
            if (!dados) await esperar(300);
        }
        assert.ok(dados, "dados com a política e o grupo dos itens");
        assert.deepStrictEqual(dados.gruposProduto, ["Rações"]);
        // O painel recebe a análise (window.BUSCA.descontos) e o botão Descontos, escondido até haver resultado.
        const painel = await (await fetch(srv.base + "/painel/relevo/")).text();
        assert.match(painel, /descontos: \(typeof _dgAnalisar === "function"\)/); assert.match(painel, /id="btnDesc"[^>]*\bhidden\b/);
        // Outro aparelho (túnel/proxy) não muda a política do sistema.
        const rp = await fetch(srv.base + "/api/config", { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.9" }, body: JSON.stringify({ limitesDesconto: { padraoPct: 1, grupos: [] } }) });
        assert.strictEqual(lerCfg().limitesDesconto.padraoPct, null, "só o computador do servidor altera os limites (" + rp.status + ")");
    } finally { srv.parar(); }
});

test("servidor: \"Atualizar\" no relatório clássico continua no clássico", { timeout: 60000 }, async () => {
    const srv = await iniciarServidor(montarPasta());
    try {
        const destino = async caminho => (await fetch(srv.base + caminho, { redirect: "manual" })).headers.get("location") || "";
        assert.match(await destino("/atualizar?classico=1"), /classico=1/);
        assert.doesNotMatch(await destino("/atualizar"), /classico=1/);
    } finally { await srv.parar(); }
});
