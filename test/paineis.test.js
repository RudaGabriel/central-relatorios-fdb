"use strict";
// Testes dos painéis de tela única (pasta paineis/): rotas do servidor, catálogo de temas
// e menu Tema do gerador (auxiliares em test/apoio.js).
// Uso: npm test (todos os arquivos) ou node --test test/paineis.test.js (somente este).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { RAIZ_PROJETO, montarPasta, gerar, iniciarServidor } = require("./apoio");

test("servidor: painéis de tela única — /painel/<id>/ só da lista; /demos leva para /painel/; temas nas duas categorias", { timeout: 60000 }, async () => {
    const dir = montarPasta();
    const srv = await iniciarServidor(dir);
    try {
        const get = (u) => fetch(srv.base + u, { redirect: "manual" });
        const cat = JSON.parse(fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "temas.json"), "utf8"));
        for (const p of cat.paineis) {
            const r = await get("/painel/" + p.id + "/");
            assert.strictEqual(r.status, 200, "painel " + p.id);
            const html = await r.text();
            assert.doesNotMatch(html, /<!--(COMUM|CORPO|MOTOR)-->/, "marcadores substituídos em " + p.id);
            assert.match(html, /window\.FDB_TEMAS=\{"atual":"/, "lista de temas embutida em " + p.id);
            const info = JSON.parse(html.match(/window\.FDB_TEMAS=(\{[\s\S]*?\});<\/script>/)[1]);
            assert.strictEqual(info.atual, p.id);
            assert.match(String(info.srv), /^\d+\.\d+\.\d+$/, "versão do servidor para os painéis (avisar quando é preciso reiniciar)");
            assert.deepStrictEqual(info.classicos.map(t => t.id), ["ultra-dark", "light", "hud", "indigo", "executivo", "ambar", "brasa"], "temas clássicos intactos");
            assert.strictEqual(info.paineis.length, cat.paineis.length);
            assert.match(html, /id="btnTema"/); assert.match(html, /id="btnCfg"/, "botão Configurações em " + p.id);
            const cab = (html.match(/<header class="top[^"]*">[\s\S]*?<\/header>/) || [""])[0];
            assert.ok(cab.length > 0, "cabeçalho encontrado em " + p.id);
            assert.doesNotMatch(cab, /data-perf-ctl/, "desempenho fora do cabeçalho (fica em Configurações) em " + p.id);
            assert.strictEqual(r.headers.get("cache-control"), "no-store");
        }
        let r = await get("/painel/relevo");
        assert.strictEqual(r.status, 302, "sem barra no fim redireciona"); assert.match(r.headers.get("location") || "", /\/painel\/relevo\/$/);
        r = await get("/painel/relevo?i=2026-01-01&f=2026-01-02");
        assert.match(r.headers.get("location") || "", /\/painel\/relevo\/\?i=2026-01-01&f=2026-01-02$/, "o período é mantido");
        r = await get("/painel/nao-existe/"); assert.strictEqual(r.status, 404);
        r = await get("/painel/..%2Fconfig.json"); assert.strictEqual(r.status, 404, "nada fora da lista é entregue");
        r = await get("/painel/"); assert.strictEqual(r.status, 200); assert.match(await r.text(), /fdb_painel/, "sem id: abre o painel salvo");
        r = await get("/demos/"); assert.strictEqual(r.status, 301); assert.match(r.headers.get("location") || "", /\/painel\/$/);
        r = await get("/demos/01-aurora/"); assert.strictEqual(r.status, 301);
        // /api/temas: os 7 clássicos (como antes) + os painéis, cada um com a categoria.
        const t = await (await fetch(srv.base + "/api/temas")).json();
        assert.deepStrictEqual(t.temas.filter(x => x.categoria === "classico").map(x => x.id), ["ultra-dark", "light", "hud", "indigo", "executivo", "ambar", "brasa"]);
        assert.deepStrictEqual(t.temas.filter(x => x.categoria === "painel").map(x => x.id), cat.paineis.map(p => p.id));
        const rt = await (await fetch(srv.base + "/api/navigate/tema/vidro")).json();
        assert.strictEqual(rt.ok, true, "tema remoto aceita um painel");
    } finally { srv.parar(); }
    // Sem a pasta "paineis": explica em vez de quebrar.
    const dir2 = montarPasta();
    fs.rmSync(path.join(dir2, "paineis"), { recursive: true, force: true });
    const srv2 = await iniciarServidor(dir2);
    try {
        const r = await fetch(srv2.base + "/painel/relevo/", { redirect: "manual" });
        assert.strictEqual(r.status, 404); assert.match(await r.text(), /Painéis indisponíveis/);
        const t = await (await fetch(srv2.base + "/api/temas")).json();
        assert.ok(t.temas.length === 7 && t.temas.every(x => x.categoria === "classico"), "só os temas clássicos");
    } finally { srv2.parar(); }
});

test("servidor: painéis usam a MESMA busca e os mesmos proibidos do relatório clássico; nome da loja escapado", { timeout: 60000 }, async () => {
    const dir = montarPasta({ appName: "Loja & <Teste>", proibidos: ["AREIA"] }, {
        nfce: [
            { numero: "700", hora: "10:00:00", modelo: 99, total: 40, vendedor: "VENDEDOR A" },
            { numero: "701", hora: "10:10:00", modelo: 65, total: 120, vendedor: "VENDEDOR B" },
            { numero: "702", hora: "10:20:00", modelo: 99, total: 15, vendedor: "VENDEDOR A" },
            // Aguardando documento fiscal (TOTAL 0 com pagamento e itens): gerencial, não recebimento
            { numero: "703", hora: "10:30:00", modelo: 99, total: 0, vendedor: "VENDEDOR B" },
            { numero: "704", hora: "10:40:00", modelo: 99, total: 0, vendedor: "VENDEDOR B" }
        ],
        pagGer: [
            { numero: "700", forma: "03 PIX", valor: 40 },
            { numero: "701", forma: "01 DINHEIRO", valor: 120 },
            { numero: "702", forma: "03 PIX", valor: 15 },
            { numero: "703", forma: "04 Cartao CREDITO", valor: 99 },
            { numero: "704", forma: "03 PIX", valor: 30 }
        ],
        alt: [
            { pedido: "700", desc: "RACAO PREMIUM 10KG", qtd: 1, total: 40 },
            { pedido: "702", desc: "AREIA SANITARIA 4KG", qtd: 1, total: 15 },
            { pedido: "703", desc: "PRODUTO DE TESTE 75MG", qtd: 1, total: 99 }
        ]
    });
    const dados = JSON.parse(gerar(dir).match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const srv = await iniciarServidor(dir);
    try {
        const html = await (await fetch(srv.base + "/painel/relevo/")).text();
        assert.doesNotMatch(html, /__NOME_LOJA__/, "marcador do nome da loja substituído");
        assert.match(html, /<b[^>]*>Loja &amp; &lt;Teste&gt;<\/b>/, "nome da loja declarado e escapado no cabeçalho");
        assert.match(html, /<img src="\/logo-painel\.png"/, "logo dos painéis (logo próprio; sem ele, o ícone do sistema)");
        const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes("window.BUSCA = {"));
        assert.ok(js, "busca do relatório clássico embutida no painel");
        const vm = require("node:vm"), mem = {};
        const ctx = { window: {}, console, document: { getElementById: () => null }, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } } };
        vm.createContext(ctx); vm.runInContext(js, ctx);
        const B = ctx.window.BUSCA;
        B.indexar(dados); B.proibidos(["AREIA"]);
        assert.deepStrictEqual([...B.lista()], ["AREIA"]);
        // Janela "Editar configurações" dos painéis: mesmo formato de proibidos do clássico e teclas de atalho.
        const fp = B.formatar("A; B\nA\n- C");
        assert.deepStrictEqual([...fp.lista], ["A", "B", "C"], "formato dos proibidos igual ao do clássico (separadores, repetidos e marcadores)");
        assert.strictEqual(B.maxProibidos, 500, "limite de proibidos igual ao do servidor");
        assert.match(html, /function abrirEdCfg\(/, "janela de configurações no painel");
        assert.match(html, /function teclasInit\(/, "teclas de atalho no painel");
        // Ferramentas do clássico nos painéis: cópias, coringas, duplicatas e auto-teste com o mesmo código.
        assert.ok(B.copia && B.duplicatas && B.autoteste && Array.isArray(B.ajuda) && B.ajuda.length > 20, "ferramentas expostas na busca dos painéis");
        const txtCopia = B.copia.texto(dados.vendas.filter(v => /^0*70[01]$/.test(String(v.numero))), false, "");
        assert.match(txtCopia, /:\n/, "cópia agrupada por vendedor");
        assert.match(html, /function abrirDuplicatas\(/); assert.match(html, /function abrirPeriodo\(/); assert.match(html, /function abrirQr\(/);
        const conta = (q, tipo) => { const c = B.ctx(q, tipo || "todos", ""); return dados.vendas.filter((v, i) => B.passa(v, i, c)).length; };
        const nums = (q, tipo) => { const c = B.ctx(q, tipo || "todos", ""); return dados.vendas.filter((v, k) => B.passa(v, k, c)).map(v => String(v.numero).replace(/^0+/, "")).sort(); };
        assert.strictEqual(conta(""), 5, "sem busca: todas");
        assert.strictEqual(conta("racao"), 1, "termo do item");
        assert.strictEqual(conta("-racao"), 4, "exclusão");
        assert.strictEqual(conta(">100"), 1, "valor maior que");
        assert.deepStrictEqual(nums("[proibidos]"), ["700", "701", "703", "704"], "[proibidos] oculta só a venda com item proibido");
        assert.deepStrictEqual(nums("[-proibidos]"), ["702"], "[-proibidos] isola a venda com item proibido");
        // Aguardando documento fiscal (703): aparece como Gerencial de R$ 99,00, não como recebimento.
        const v703 = dados.vendas.find(v => /^0*703$/.test(String(v.numero)));
        assert.ok(v703 && v703.tipo === "gerencial" && v703.total === 99, "703 é venda gerencial");
        assert.deepStrictEqual(nums("[proibidos]", "Gerencial"), ["700", "703", "704"], "[proibidos] + Gerencial (o recebimento 704 continua no filtro Gerencial, como no clássico)");
    } finally { srv.parar(); }
});

test("paineis: Atualização automática — editor compartilhado com o clássico, nas Configurações dos dois", async () => {
    const ler = a => fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", a), "utf8");
    const js = ler("painel.js"), css = ler("base.css");
    for (const trecho of ["ATU()", "window.BUSCA.atualizacao", "edAtuRaiz", "ATU().editor("]) assert.ok(js.includes(trecho), "painel.js deveria conter " + trecho);
    const classes = [".atuEd", ".atuIntro", ".atuLinha", ".atuCampo", ".atuRot", ".atuStatus", ".atuBotoes", ".atuMsg"];
    for (const c of classes) assert.ok(css.includes(c), "base.css deveria conter " + c);
    const estiloClassico = fs.readFileSync(path.join(RAIZ_PROJETO, "relatorio", "estilo.css"), "utf8");
    for (const c of classes) assert.ok(estiloClassico.includes(c), "estilo.css deveria conter " + c);
    // O clássico traz a seção nas Configurações; o texto não pode citar o repositório nem outros projetos.
    const html = gerar(montarPasta());
    for (const texto of ['id="cfgAtualizacao"', 'id="cfgAtuRaiz"', "Procurar atualizações automaticamente", "Procurar a cada", "Procurar agora", "Instalar agora"]) assert.ok(html.includes(texto), "o clássico deveria ter: " + texto);
    // Nos painéis, o editor chega por window.BUSCA.atualizacao (servidor 2.43.0 ou mais novo).
    const srv = await iniciarServidor(montarPasta());
    try {
        const pagina = await (await fetch(srv.base + "/painel/relevo/")).text();
        const bloco = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(x => x.includes("window.BUSCA = {"));
        assert.ok(bloco, "busca embutida no painel");
        assert.match(bloco, /atualizacao: \(typeof _atuEditor === "function"\)/, "editor exportado para os painéis");
        assert.ok(bloco.includes("const _atuEditor = "), "o editor vai junto da busca");
        assert.ok(!bloco.includes("${") && !/<\/script/i.test(bloco), "o trecho embutido não pode ter interpolação nem fechar o script");
    } finally { srv.parar(); }
});

test("gerador: menu Tema com duas categorias — temas clássicos intactos e painéis de tela única", () => {
    const html = gerar(montarPasta({}, { nfce: [{ numero: "500", hora: "10:00:00", modelo: 65, total: 30 }], pagGer: [{ numero: "500", forma: "03 PIX", valor: 30 }] }));
    const cat = JSON.parse(fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "temas.json"), "utf8"));
    assert.match(html, /var TEMAS_VALIDOS = \["ultra-dark","light","hud","indigo","executivo","ambar","brasa"\]/, "lista dos temas clássicos sem mudança");
    assert.ok(html.includes("var PAINEIS = " + JSON.stringify(cat.paineis.map(p => p.id))), "ids dos painéis no <head>");
    assert.match(html, /classico=1/, "?classico=1 abre o clássico sem trocar a escolha");
    assert.match(html, /location\.protocol/, "só redireciona quando aberto pelo servidor");
    assert.match(html, /Temas clássicos/); assert.match(html, /Painéis de tela única/);
    // Sem a pasta "paineis" (relatório gerado fora do sistema), a categoria some e nada redireciona.
    const dir = montarPasta({}, { nfce: [{ numero: "501", hora: "10:00:00", modelo: 65, total: 30 }], pagGer: [{ numero: "501", forma: "03 PIX", valor: 30 }] });
    fs.rmSync(path.join(dir, "paineis"), { recursive: true, force: true });
    assert.ok(gerar(dir).includes("var PAINEIS = [];"), "sem painéis, lista vazia");
});

test("paineis: catálogo completo e prévias dos temas clássicos iguais às cores do gerador", () => {
    const pasta = path.join(RAIZ_PROJETO, "paineis");
    const cat = JSON.parse(fs.readFileSync(path.join(pasta, "temas.json"), "utf8"));
    assert.ok(cat.paineis.some(p => p.id === cat.padrao), "padrão está na lista");
    for (const p of cat.paineis) {
        assert.match(p.id, /^[a-z0-9-]{1,40}$/);
        const pg = fs.readFileSync(path.join(pasta, p.id + ".html"), "utf8");
        for (const m of ["<!--COMUM-->", "<!--CORPO-->", "<!--MOTOR-->"]) assert.strictEqual(pg.split(m).length - 1, 1, m + " uma vez em " + p.id);
    }
    for (const a of ["motor.js", "painel.js"]) assert.doesNotMatch(fs.readFileSync(path.join(pasta, a), "utf8"), /<\/script/i, a + " não fecha a tag");
    for (const a of ["comum.css", "base.css"]) assert.doesNotMatch(fs.readFileSync(path.join(pasta, a), "utf8"), /<\/style/i, a + " não fecha a tag");
    // O CSS do relatório clássico (temas e cores) fica em relatorio/estilo.css.
    const ger = fs.readFileSync(path.join(RAIZ_PROJETO, "relatorio", "estilo.css"), "utf8");
    const mapa = { bg: "--bg-app", pn: "--bg-panel", ac: "--accent", tx: "--text-main" };
    for (const id of ["ultra-dark", "light", "hud", "indigo", "executivo", "ambar", "brasa"]) {
        const prev = cat.previasClassicos[id];
        assert.ok(prev, "prévia do tema " + id);
        const blocos = [...ger.matchAll(new RegExp('\\[data-theme="' + id + '"\\][^{]*\\{([^}]*)\\}', "g"))].map(m => m[1]);
        for (const [k, v] of Object.entries(mapa)) {
            const achado = blocos.map(b => (b.match(new RegExp(v + "\\s*:\\s*([^;]+);")) || [])[1]).find(Boolean);
            assert.strictEqual(String(prev[k]).toLowerCase(), String(achado || "").trim().toLowerCase(), id + " " + v);
        }
    }
});

test("servidor: Atualizar — /atualizar refaz hoje ou só o período pedido; painéis com o botão e a conferência do clássico", { timeout: 90000 }, async () => {
    const { hojeISO, horaHaMin, esperar, gravarEstado } = require("./apoio");
    const dir = montarPasta({}, { nfce: [{ numero: "101", hora: horaHaMin(30), total: 10 }] });
    const srv = await iniciarServidor(dir);
    try {
        const get = (u) => fetch(srv.base + u, { redirect: "manual" });
        const H = hojeISO();
        // Redirecionamentos e validação das datas.
        let r = await get("/atualizar"); assert.strictEqual(r.status, 302); assert.strictEqual(r.headers.get("location"), "/");
        r = await get("/atualizar?i=2026-01-01&f=2026-01-02"); assert.strictEqual(r.status, 302);
        assert.strictEqual(r.headers.get("location"), "/periodo?i=2026-01-01&f=2026-01-02", "volta para o mesmo período");
        r = await get("/atualizar?i=2026-01-05"); assert.strictEqual(r.headers.get("location"), "/periodo?i=2026-01-05&f=2026-01-05", "só o início: um dia");
        for (const ruim of ["/atualizar?i=2026-02-30&f=2026-03-01", "/atualizar?i=2026-03-02&f=2026-03-01", "/atualizar?i=x&f=y", "/atualizar?i=%3Cscript%3E"]) {
            r = await get(ruim); assert.strictEqual(r.status, 302, ruim); assert.strictEqual(r.headers.get("location"), "/periodo", "data inválida vai ao formulário: " + ruim);
        }
        // O período fica guardado no servidor; só o Atualizar faz ler o banco novamente.
        const dadosPeriodo = async () => {
            for (let i = 0; i < 80; i++) {
                const t = await (await get("/periodo?i=" + H + "&f=" + H)).text();
                const m = t.match(/<script id="dados" type="application\/json">([\s\S]*?)<\/script>/);
                if (m) return m[1];
                await esperar(250);
            }
            throw new Error("o relatório do período não ficou pronto");
        };
        assert.match(await dadosPeriodo(), /"numero":"0*101"/);
        const st = JSON.parse(fs.readFileSync(path.join(dir, "estado.json"), "utf8"));
        st.nfce[0].total = 77.77; gravarEstado(dir, st);
        await esperar(600);
        assert.doesNotMatch(await dadosPeriodo(), /77\.77/, "sem Atualizar, o período guardado continua o mesmo");
        r = await get("/atualizar?i=" + H + "&f=" + H); assert.strictEqual(r.status, 302);
        let novo = "";
        for (let i = 0; i < 40 && !/77\.77/.test(novo); i++) { novo = await dadosPeriodo(); if (!/77\.77/.test(novo)) await esperar(250); }
        assert.match(novo, /77\.77/, "depois do Atualizar, o período traz os dados novos do banco");
        // Painéis: botão Atualizar, ação de atalho, avisos de correção, reserva pelo /api/status e erros no log.
        const html = await (await get("/painel/relevo/")).text();
        for (const trecho of ["btnAtualizar", "function atualizar()", '"click:#atualizar"', '"click:#btnCelular"', "/api/status", "d.correcoes", "/api/log-error", "@keyframes atuGira"]) {
            assert.ok(html.includes(trecho), "painel deveria conter " + trecho);
        }
    } finally { srv.parar(); }
});

test("paineis: tablet na horizontal — duas colunas até 1359 px com a lista de vendas à esquerda; clássico compacto (a lista não fica espremida)", () => {
    const ler = id => fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", id + ".html"), "utf8");
    // Painéis em grade: com três colunas a lista ficava com cerca de 540 px entre 1181 e 1359 px.
    for (const id of ["relevo", "relevo-escuro", "comando", "vidro", "nitido"]) {
        const css = ler(id);
        const duas = css.match(/@media \(max-width:1359px\)\{(\.grade\{grid-template-columns:minmax\(0,1fr\) 300px;[^}]*\}[^@]*)\}/);
        assert.ok(duas, id + ": bloco de duas colunas até 1359 px ausente");
        assert.match(duas[1], /\.cx-tab\{grid-row:1\/3/, id + ": a lista de vendas ocupa as duas linhas, à esquerda");
        assert.match(duas[1], /\.cx-prod\{display:none\}/, id + ": só os produtos mais vendidos saem para dar espaço");
        assert.doesNotMatch(duas[1], /\.cx-conv\{display:none\}/, id + ": as conversões em nota fiscal continuam visíveis no tablet");
        assert.match(duas[1], /\.cx-conv\{order:-1\}/, id + ": as conversões em nota fiscal ficam logo abaixo de Por tipo");
        // Indicadores e busca só encolhem de 1180 px para baixo (entre 1181 e 1359 px os 7 indicadores cabem).
        assert.match(css, /@media \(max-width:1180px\)\{\.busca\{width:200px\}#kpis\{grid-template-columns:repeat\(4,/, id + ": 4 indicadores só até 1180 px");
        assert.ok(css.indexOf("@media (min-width:1600px)") < css.indexOf("@media (max-width:1359px)"), id + ": a regra de tablet vem depois da de tela grande");
    }
    // Administrativo: lista à esquerda abaixo do gráfico e mais altura em telas baixas (depois do bloco de 1180 px, para valer).
    const adm = ler("administrativo");
    assert.match(adm, /@media \(min-width:1181px\) and \(max-width:1359px\)\{\s*\.grade\{[^}]*grid-template-areas:"hr cx vend" "tab tab vend" "tab tab esq"/, "administrativo: de 1181 a 1359 px, Vendas por hora e Caixas em cima, Vendedores descendo por duas linhas e a lista de vendas em duas colunas de largura (não espremida)");
    const alto = adm.indexOf("@media (min-width:821px) and (max-width:1359px) and (max-height:900px){");
    assert.ok(alto > adm.indexOf("@media (max-width:1180px){"), "administrativo: o ajuste de altura vem depois do bloco de 1180 px");
    assert.match(adm.slice(alto, alto + 400), /\.tt\{display:none\}\.tt1\{display:block;position:absolute/, "administrativo: o título sai da vista (e o h1 oculto assume para leitores de tela) em telas baixas");
    // Clássico: topo e título da lista compactos e vendedor em uma linha, só em tablet (921 a 1366 px, até 900 px de altura).
    const html = gerar(montarPasta());
    const bloco = (html.match(/@media \(min-width: 921px\) and \(max-width: 1366px\) and \(max-height: 900px\) \{([\s\S]*?)\n\}/) || [])[1] || "";
    assert.ok(bloco, "clássico: bloco de tablet ausente");
    assert.match(bloco, /tbody td:nth-child\(1\) \{ white-space: nowrap; text-overflow: ellipsis; \}/, "clássico: nome do vendedor em uma linha");
    assert.match(bloco, /\.tableTop \{ padding: 10px 16px;/, "clássico: título da lista compacto");
});

test("paineis: Descontos acima do permitido — botão escondido até haver resultado, análise do clássico compartilhada e editor com a lista de grupos do sistema", () => {
    const ler = a => fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", a), "utf8");
    const corpo = ler("corpo.html"), js = ler("painel.js"), css = ler("base.css");
    assert.match(corpo, /id="btnDesc"[^>]*data-tb="descontos"[^>]*\bhidden\b/, "o botão nasce escondido (só aparece com resultado)");
    for (const trecho of ["abrirDescontos", "window.BUSCA.descontos", "DG().editor(", "gruposProduto", "limitesDesconto", 'class="dgAl"', "dt-dg", 'data-fer="desc"']) assert.ok(js.includes(trecho), "painel.js deveria conter " + trecho);
    for (const trecho of [".dgSale", ".dgSaleHead", ".dgAl", ".dt-dg", ".tbAc button[hidden]", ".dgEd"]) assert.ok(css.includes(trecho), "base.css deveria conter " + trecho);
    // O editor (compartilhado) mostra uma lista com os grupos do sistema; sem a lista, não se adiciona grupo novo.
    const html = gerar(montarPasta());
    for (const texto of ["Escolha o grupo…", "Escolha os grupos de produtos do sistema", "O sistema não encontrou os grupos de produtos no banco", "não está na lista do sistema"]) assert.ok(html.includes(texto), "o editor deveria ter o texto: " + texto);
    assert.ok(html.includes('id="btnDescontos"') && /id="btnDescontos"[^>]*style="display:none"/.test(html), "o botão do clássico nasce escondido");
});

test("painel Cockpit operacional: navegação em dock ou painel lateral, ações existentes e alertas acessíveis", () => {
    const ler = (n) => fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", n), "utf8");
    const op = ler("operacional.html");
    // Grupos de ações (documentos, conferências, ferramentas): os mesmos no dock e no painel lateral.
    for (const g of ["Documentos", "Conferências", "Ferramentas"]) {
        assert.ok(op.includes('<span class="dkTn">' + g + "</span>"), "grupo " + g + " na navegação");
    }
    // O usuário escolhe a posição da navegação, e a escolha é lida antes do primeiro desenho.
    assert.ok(op.includes('data-nav="dock"') && op.includes('data-nav="lateral"'), "botões de posição da navegação");
    assert.ok(op.includes('fdb_oper_nav') && op.includes('html[data-nav="lateral"]'), "preferência e estilo do painel lateral");
    // Todo botão de ação usa uma ação que o painel.js realmente trata (nada de botão morto).
    const painel = ler("painel.js");
    for (const m of op.matchAll(/data-fer="([a-z]+)"/g)) {
        assert.ok(painel.includes('a === "' + m[1] + '"'), "ação tratada pelo painel.js: " + m[1]);
    }
    for (const m of op.matchAll(/data-tb="([a-z]+)"/g)) {
        assert.ok(painel.includes('dataset.tb === "' + m[1] + '"'), "ferramenta tratada pelo painel.js: " + m[1]);
    }
    // Os elementos que a navegação aciona ou lê existem no corpo comum.
    const corpo = ler("corpo.html");
    for (const id of ["btnProib", "btnDesc", "conv-n", "vends"]) assert.ok(corpo.includes('id="' + id + '"'), "corpo.html tem #" + id);
    // Acessibilidade: um único título principal, faixa de alertas anunciada e preferências próprias (sem misturar com o Administrativo).
    assert.strictEqual((op.match(/<h1[ >]/g) || []).length, 1, "um único h1");
    assert.ok(/id="alertas" role="status"/.test(op), "alertas anunciados aos leitores de tela");
    assert.ok(op.includes("fdb_oper_modo") && !op.includes("fdb_admin_") && !op.includes("fdb_oper_menu"), "chaves de preferência próprias");
    // Dock só com ícones: lupa magnética e etiqueta com o texto completo; o nome acessível continua no texto oculto de cada botão.
    assert.ok(op.includes("function ligarDock") && op.includes("dkTip"), "etiqueta do dock");
    assert.ok(!/<button[^>]*class="dk[ "][^>]*>(?:(?!<\/button>).)*<svg(?:(?!<\/button>).)*<\/svg><\/button>/s.test(op), "todo botão do dock tem texto (nome acessível)");
    for (const k of ["todos", "Gerencial", "NFC-e", "NF-e"]) assert.ok(op.includes('data-tipo="' + k + '"'), "botão de documento filtra pelo atributo data-tipo: " + k);
    assert.ok(op.includes("fdb_oper_grupos") && op.includes("aria-expanded"), "grupos do painel lateral expansíveis, com a escolha guardada");
    assert.ok(op.includes("fdb_oper_dock") && op.includes("dkMin"), "dock minimizável com preferência guardada");
    assert.ok(op.includes("function extras()") && op.includes("Pico de vendas") && op.includes("Detalhes do total vendido"), "cartão do total com pico de vendas, composição por tipo e primeira e última venda");
    assert.ok(op.includes(".cx-tipos") && op.includes("#tipos"), "rosca também no cartão Por tipo");
    assert.ok(op.includes("function extras2()") && op.includes("sem-cli") && op.includes("Maiores gerenciais sem nota"), "ritmo, rodapés dos indicadores, coluna Cliente oculta e conversões com dados reais");
    assert.ok(op.includes("fdb_oper_lat") && op.includes("function lateralExtras()") && op.includes("dkPr") && op.includes("#feed .lv"), "painel lateral com período rápido, resumo, vendedores e recolhimento; coluna Cliente lê o #feed");
    assert.ok(op.includes("fdb_oper_dens") && op.includes("function abrirComandos()") && op.includes("function anelAtualizar()") && op.includes("function alternarTelaCheia()") && op.includes("dkPal"), "painel lateral com anel de atualização, linhas compactas, tela cheia e paleta de comandos (Ctrl+K)");
    assert.ok(op.includes("@container (min-width:290px)") && op.includes("@container (max-width:289px)"), "rosca em todos os tamanhos: completa em cartão largo e mini rosca em cartão estreito");
    assert.ok(op.includes("data-dica") && !op.includes('setAttribute("data-tip"'), "não reutiliza o atributo data-tip do painel.js");
    // Catálogo: o painel consta com cores de miniatura completas.
    const cat = JSON.parse(ler("temas.json")), p = cat.paineis.find((x) => x.id === "operacional");
    assert.ok(p && p.nome === "Cockpit operacional", "painel no catálogo");
    for (const k of ["bg", "pn", "ac", "tx", "ln"]) assert.match(p.prev[k], /^#[0-9a-f]{6}$/i, "cor " + k);
});

test("painel Cockpit operacional: Vendedores sobe para a faixa dos indicadores nas telas médias, dica nos gráficos do Total e botão Tema do painel lateral", () => {
    const op = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "operacional.html"), "utf8");
    // Telas médias: o script marca html.cx-medio e junta indicadores e grade numa grade só; Vendedores ocupa a coluna da direita
    // (do alto dos indicadores até a primeira linha das listas), Por tipo e Caixas descem até o fim e Conversões fica na coluna do meio.
    assert.match(op, /className="area"/, "grade única das telas médias");
    assert.match(op, /html\.classList\.toggle\("cx-medio"/, "marca as telas médias");
    assert.match(op, /html\.cx-medio \.area\{[^}]*grid-template-areas:"k1 k2 k3 vend" "k1 k4 k5 vend" "tab tab prod vend" "tab tab pag tipos" "tab tab conv cx"/, "Vendedores na coluna da direita, do alto até a primeira linha das listas");
    assert.match(op, /html\.cx-medio #kpis,html\.cx-medio \.grade\{display:contents\}/, "indicadores e grade viram células da grade única");
    // Os gráficos do Total (barra de tipos e barras por hora) trazem os valores na dica, sem o title nativo.
    assert.match(op, /data-dica2=/, "dados da dica dos gráficos do Total");
    assert.ok(!op.includes("title=\"'+esc(h)+'h") && !op.includes("title=\"'+esc(n)+'\""), "sem title nativo nos gráficos do Total e do resumo do dia");
    assert.match(op, /className="kTip"/, "elemento da dica");
    // O clique do dock no Tema/Configurações é repassado depois do clique original (senão o menu abria e fechava em seguida).
    assert.match(op, /setTimeout\(\(\)=>el\.click\(\),0\)/, "clique repassado depois do original");
    // Desempenho: um botão para cada opção, lado a lado, todos com o texto centralizado.
    const base = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "base.css"), "utf8");
    assert.match(base, /#cfgMenu \[data-perf-ctl\] button\{justify-content:center\}/);
});

test("valores grandes em dinheiro: o total da lista e os totais dos produtos reservam a largura e os indicadores reduzem a fonte", () => {
    const base = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "base.css"), "utf8");
    const oper = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "operacional.html"), "utf8");
    const painel = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "painel.js"), "utf8");
    const classico = fs.readFileSync(path.join(RAIZ_PROJETO, "relatorio", "estilo.css"), "utf8");
    // A última coluna das grades da lista (o total) nunca é menor que o maior valor: max(<mínimo>, var(--wtot)).
    for (const [nome, css] of [["base.css", base], ["operacional.html", oper]]) {
        const defs = css.match(/--cols:[^;}"]*/g) || [];
        assert.ok(defs.length > 0, nome + ": grades da lista");
        for (const d of defs) assert.match(d, /max\(\d+px,var\(--wtot,0px\)\)$/, nome + ": a última trilha reserva o maior total — " + d);
    }
    assert.match(base, /\.pd\{[^}]*max\(70px,var\(--wpd,0px\)\)/, "totais dos produtos");
    assert.match(painel, /function ajustarNumeros\(\)/, "script do ajuste");
    assert.match(painel, /"--wtot"/); assert.match(painel, /"--wpd"/);
    assert.match(painel, /new MutationObserver\(agendarAjuste\)\.observe\(kpisAj/, "refaz o ajuste quando o indicador muda (contagem animada)");
    assert.match(classico, /tbody td:nth-child\(5\) \{ width: max\(108px, var\(--wtot, 0px\)\);/, "clássico: coluna do total");
    const render = fs.readFileSync(path.join(RAIZ_PROJETO, "relatorio", "script", "55-renderizacao.js"), "utf8");
    assert.match(render, /_ajustarLarguraTotal\(\);/, "clássico: largura calculada a cada renderização");
});

test("painéis: desconto ínfimo aparece como <0,1% e o ranking de vendedores acompanha a busca", () => {
  const painel = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "painel.js"), "utf8");
  const trecho = painel.match(/const pctDesc = [^\n]+\n[\s\S]*?const selo = [^\n]+/);
  assert.ok(trecho, "funções pctDesc e selo");
  const selo = new Function(trecho[0] + "\nreturn selo;")();
  assert.strictEqual(selo(0.01), "<0,1%");
  assert.strictEqual(selo(0.07), "−0,1%");
  assert.strictEqual(selo(5.02), "−5,02%");
  const motor = fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "motor.js"), "utf8");
  assert.match(motor, /const base = resumo\(doFiltro\)/);
});
