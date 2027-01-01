"use strict";
// Auxiliares compartilhados pelos testes automáticos (node:test). Este arquivo não tem
// testes: eles ficam em test/*.test.js (gerador, servidor, busca, paineis e outros).
// Cada teste monta uma pasta temporária com o servidor e o gerador de relatório mais o
// Firebird simulado de test/mock-firebird, de modo que nada depende de um banco real.
// Uso: npm test
// Observação: perto da meia-noite os testes de correção de horário podem
// falhar de propósito (o servidor ignora correções no 1º minuto do dia); até as
// 02:05 (horário local) o teste da janela de correção se pula por conta própria.
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, spawnSync } = require("node:child_process");

const RAIZ_PROJETO = path.join(__dirname, "..");
const SENHA = "senha-de-teste";

const pad = n => String(n).padStart(2, "0");
const hojeISO = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const horaHaMin = m => { const d = new Date(Date.now() - m * 60000); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(":"); };
const esperar = ms => new Promise(r => setTimeout(r, ms));

const sortearPorta = () => new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
});
// Nunca uma porta com "4321" (34321, 43210...): é o PIN usado nos testes, que conferem se ele não aparece no log, onde a porta aparece.
const portaLivre = async () => { let p; do p = await sortearPorta(); while (String(p).includes("4321")); return p; };

// "raiz" (opcional): pasta de onde copiar o servidor, o gerador e as pastas de apoio (usada pelo "npm run comparar"
// para montar a instalação de outra versão do projeto); por padrão, o próprio projeto.
function montarPasta(config, estado, raiz) {
    const origem = raiz || RAIZ_PROJETO;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relatorio-teste-"));
    for (const f of ["servidor-relatorio.js", "gerar-relatorio-html.js", "atualizador.js", "escolher-banco.js"]) { if (fs.existsSync(path.join(origem, f))) fs.copyFileSync(path.join(origem, f), path.join(dir, f)); }
    for (const sub of ["paineis", "relatorio"]) {
        if (fs.existsSync(path.join(origem, sub))) fs.cpSync(path.join(origem, sub), path.join(dir, sub), { recursive: true });
    }
    const mock = path.join(dir, "node_modules", "node-firebird");
    fs.mkdirSync(mock, { recursive: true });
    fs.copyFileSync(path.join(__dirname, "mock-firebird", "index.js"), path.join(mock, "index.js"));
    fs.copyFileSync(path.join(__dirname, "mock-firebird", "package.json"), path.join(mock, "package.json"));
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(Object.assign({
        appName: "Teste", porta: 7734, pollInterval: 200, fbHost: "127.0.0.1", fdbPath: "/tmp/teste.fdb",
        proibidos: [], maxLogLines: 5000, logDebug: false, toastDuration: 5000, spawnTimeoutMs: 120000, teclasPersonalizadas: []
    }, config || {}), null, 2));
    fs.writeFileSync(path.join(dir, "estado.json"), JSON.stringify(Object.assign({ nfce: [], pag: [], ger: [] }, estado || {})));
    return dir;
}
// Grava o estado do "banco" de forma atômica (arquivo temporário + rename): o
// fast-poll lê o estado a cada ~15 ms e, com writeFileSync direto, podia pegar
// o arquivo no meio da escrita (vazio) e ver uma venda "sumir" e voltar.
// No Windows o rename falha com EPERM/EBUSY/EACCES enquanto o servidor está lendo o
// arquivo naquele instante: tenta novamente por até ~2 s antes de desistir.
const gravarEstado = (dir, st) => {
    const tmp = path.join(dir, "estado.json.tmp");
    fs.writeFileSync(tmp, JSON.stringify(st));
    const espera = new Int32Array(new SharedArrayBuffer(4));
    for (let i = 0; ; i++) {
        try { fs.renameSync(tmp, path.join(dir, "estado.json")); return; } catch (e) {
            if (!["EPERM", "EBUSY", "EACCES"].includes(e.code) || i >= 200) throw e;
            Atomics.wait(espera, 0, 0, 10);
        }
    }
};
const ambiente = dir => Object.assign({}, process.env, { MOCK_SENHA: SENHA, RELATORIO_FB_PASS: SENHA, MOCK_FB_DIR: dir, FDB_ATU_AGENDADOR: "0" });
const lerSqlLog = dir => { try { return fs.readFileSync(path.join(dir, "sql.log"), "utf8"); } catch (_) { return ""; } };

// "r" (opcional) recebe em r.avisos o que o gerador escreveu na saída de erros (no uso normal, vai para o relatorio.log).
function gerar(dir, r0) {
    const saida = path.join(dir, "saida.html");
    const r = spawnSync(process.execPath, ["gerar-relatorio-html.js", "--fdb", "127.0.0.1:/tmp/teste.fdb", "--data", hojeISO(), "--saida", saida],
        { cwd: dir, env: ambiente(dir), encoding: "utf8", timeout: 60000 });
    assert.strictEqual(r.status, 0, "gerador saiu com erro:\n" + r.stdout + r.stderr);
    if (r0) r0.avisos = r.stderr;
    return fs.readFileSync(saida, "utf8");
}

async function iniciarServidor(dir, envExtra) {
    const porta = await portaLivre();
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8"));
    cfg.porta = porta;
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg, null, 2));
    const proc = spawn(process.execPath, ["servidor-relatorio.js", "--no-browser"], { cwd: dir, env: Object.assign(ambiente(dir), envExtra || {}), stdio: "ignore" });
    const base = "http://127.0.0.1:" + porta;
    for (let i = 0; i < 50; i++) { try { await fetch(base + "/api/db-status"); break; } catch (_) { await esperar(200); } }
    return { proc, base, parar: () => { try { proc.kill(); } catch (_) {} } };
}

// Script do navegador do relatório clássico: os arquivos NN-nome.js de relatorio/script, em ordem de nome (a mesma
// regra do gerador e do servidor). Serve aos testes que executam trechos do script (como a busca) fora do navegador.
function scriptDoRelatorio() {
    const pasta = path.join(RAIZ_PROJETO, "relatorio", "script");
    const nomes = fs.readdirSync(pasta).filter(n => /^\d{2}-[a-z0-9-]+\.js$/.test(n)).sort();
    assert.ok(nomes.length > 0, "relatorio/script sem arquivos NN-nome.js");
    return nomes.map(n => fs.readFileSync(path.join(pasta, n), "utf8")).join("");
}

module.exports = {
    scriptDoRelatorio, RAIZ_PROJETO, SENHA, pad, hojeISO, horaHaMin, esperar, portaLivre, montarPasta, gravarEstado, ambiente, lerSqlLog, gerar, iniciarServidor
};
