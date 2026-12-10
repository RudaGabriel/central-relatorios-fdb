"use strict";
// Comparação da saída do gerador entre uma versão anterior do projeto e a versão atual.
// Uso: npm run comparar [-- <referência-do-git>]   (padrão: origin/main; se não existir, main)
//
// Serve de prova nas mudanças que só reorganizam o código (por exemplo, dividir o
// gerar-relatorio-html.js em arquivos menores): o relatório gerado e as páginas servidas
// precisam sair idênticos, byte a byte. Não guarda nenhum arquivo de referência no
// repositório: a versão anterior é lida do próprio git ("git show <ref>:<arquivo>").
//
// Como funciona:
//  1. monta duas instalações de teste (com o Firebird simulado de test/mock-firebird), uma
//     com os arquivos do ponto de referência e outra com os arquivos da pasta atual, ambas
//     com os mesmos dados de exemplo (os mesmos das capturas, sem nenhum dado real);
//  2. gera o relatório clássico nas duas e compara o HTML;
//  3. sobe o servidor de cada uma e compara a página do relatório e as páginas de todos os
//     painéis de tela única servidas por ele.
// Só diferem, e são desconsiderados: o carimbo de geração (gerado_ts), a hora de geração e a
// versões do gerador e do servidor (que sobem a cada mudança).
// Somente leitura: nada é gravado no projeto e nada é gravado no banco (que aqui é simulado).
// Código de saída: 0 = idêntico; 1 = diferença (ou erro).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { RAIZ_PROJETO, montarPasta, gerar, iniciarServidor } = require("../test/apoio");
const { montarEstado } = require("./capturas");

// Arquivos e pastas que formam a instalação (o restante do repositório não influi na saída).
const PARTES = /^(servidor-relatorio\.js|gerar-relatorio-html\.js|paineis\/|relatorio\/)/;

function git(args, opcoes) {
    const r = spawnSync("git", args, Object.assign({ cwd: RAIZ_PROJETO, maxBuffer: 256 * 1024 * 1024 }, opcoes || {}));
    if (r.error) throw new Error("não foi possível executar o git: " + r.error.message);
    return r;
}

function escolherReferencia(pedida) {
    const candidatas = pedida ? [pedida] : ["origin/main", "main"];
    for (const c of candidatas) if (git(["rev-parse", "--verify", "--quiet", c + "^{commit}"]).status === 0) return c;
    throw new Error("referência do git não encontrada (" + candidatas.join(", ") + "); informe uma: npm run comparar -- <referência>");
}

// Extrai do git, para uma pasta temporária, os arquivos da instalação no ponto de referência.
function extrairReferencia(ref) {
    const lista = git(["ls-tree", "-r", "-z", "--name-only", ref]);
    if (lista.status !== 0) throw new Error("git ls-tree falhou: " + String(lista.stderr).trim());
    const arquivos = String(lista.stdout).split("\0").filter(f => PARTES.test(f));
    if (!arquivos.includes("servidor-relatorio.js") || !arquivos.includes("gerar-relatorio-html.js")) {
        throw new Error("a referência \"" + ref + "\" não contém o servidor e o gerador");
    }
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "relatorio-ref-"));
    for (const f of arquivos) {
        const conteudo = git(["show", ref + ":" + f]);
        if (conteudo.status !== 0) throw new Error("git show falhou para " + f + ": " + String(conteudo.stderr).trim());
        const destino = path.join(raiz, f);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        fs.writeFileSync(destino, conteudo.stdout);
    }
    return raiz;
}

const versaoDe = (raiz, arquivo) => {
    const cab = fs.readFileSync(path.join(raiz, arquivo), "utf8").slice(0, 600);
    const m = cab.match(/@version\s+(\d+\.\d+\.\d+)/);
    if (!m) throw new Error(arquivo + " de " + raiz + " não tem @version nos primeiros 600 bytes");
    return m[1];
};
const versaoDoGerador = raiz => versaoDe(raiz, "gerar-relatorio-html.js");
const versaoDoServidor = raiz => versaoDe(raiz, "servidor-relatorio.js");

// Remove o que muda a cada geração: carimbo, hora e as versões do gerador e do servidor.
function normalizar(texto, versoes) {
    return String(texto)
        .split(versoes.gerador).join("<VERSAO-GERADOR>")
        .split(versoes.servidor).join("<VERSAO-SERVIDOR>")
        .replace(/gerado_ts"?\s*:\s*\d+/g, "gerado_ts:<TS>")
        .replace(/\b\d{13}\b/g, "<TS>")
        .replace(/\b\d{2}:\d{2}:\d{2}\b/g, "<HORA>");
}

// Descreve a primeira diferença entre dois textos, com um pedaço de cada lado.
function primeiraDiferenca(a, b) {
    const la = a.split("\n"), lb = b.split("\n");
    let primeira = -1, total = 0;
    for (let i = 0; i < Math.max(la.length, lb.length); i++) {
        if (la[i] !== lb[i]) { total++; if (primeira < 0) primeira = i; }
    }
    if (primeira < 0) return "tamanhos diferentes";
    const corte = t => JSON.stringify(String(t === undefined ? "(fim do arquivo)" : t).slice(0, 160));
    return "linha " + (primeira + 1) + " (" + total + " linha(s) diferem no total; " + la.length + " antes e " + lb.length + " agora):\n    antes : " + corte(la[primeira]) + "\n    agora : " + corte(lb[primeira]);
}

async function buscar(base, rota) {
    for (let i = 0; i < 40; i++) {
        try {
            const r = await fetch(base + rota, { redirect: "manual" });
            const t = await r.text();
            // Enquanto o primeiro relatório é gerado, o servidor responde uma página de espera.
            if (r.status === 200 && !/Gerando relat|data-aguardando/i.test(t.slice(0, 4000))) return { status: r.status, texto: t };
            if (r.status !== 200 && r.status !== 202 && r.status !== 503) return { status: r.status, texto: t };
        } catch (_) { /* servidor ainda subindo */ }
        await new Promise(r => setTimeout(r, 250));
    }
    return { status: 0, texto: "" };
}

async function principal() {
    const ref = escolherReferencia(process.argv[2]);
    const raizRef = extrairReferencia(ref);
    const estado = montarEstado();
    const config = { appName: "Loja Exemplo" };
    const pastas = [];
    const falhas = [];
    const servidores = [];
    try {
        const dirAntes = montarPasta(config, estado, raizRef);
        const dirAgora = montarPasta(config, estado, RAIZ_PROJETO);
        pastas.push(dirAntes, dirAgora);
        const vAntes = { gerador: versaoDoGerador(raizRef), servidor: versaoDoServidor(raizRef) };
        const vAgora = { gerador: versaoDoGerador(RAIZ_PROJETO), servidor: versaoDoServidor(RAIZ_PROJETO) };
        console.log("comparar: referência " + ref + " (gerador " + vAntes.gerador + ", servidor " + vAntes.servidor + ") contra a pasta atual (gerador " + vAgora.gerador + ", servidor " + vAgora.servidor + ")");

        const comparar = (rotulo, antes, agora) => {
            const a = normalizar(antes, vAntes), b = normalizar(agora, vAgora);
            if (!a || !b) { falhas.push(rotulo + ": conteúdo vazio (antes " + a.length + " bytes, agora " + b.length + " bytes)"); return; }
            if (a === b) console.log("  igual     " + rotulo + " (" + b.length + " caracteres)");
            else { falhas.push(rotulo + ": diferente em " + primeiraDiferenca(a, b)); console.log("  DIFERENTE " + rotulo); }
        };

        // 1) HTML gerado diretamente pelo gerador.
        comparar("relatório gerado (gerador)", gerar(dirAntes), gerar(dirAgora));

        // 2) Páginas servidas (relatório e painéis).
        const sAntes = await iniciarServidor(dirAntes, { RELATORIO_DISP_LOCAL: "1" });
        servidores.push(sAntes);
        const sAgora = await iniciarServidor(dirAgora, { RELATORIO_DISP_LOCAL: "1" });
        servidores.push(sAgora);
        const catalogo = JSON.parse(fs.readFileSync(path.join(RAIZ_PROJETO, "paineis", "temas.json"), "utf8").replace(/^﻿/, ""));
        const rotas = ["/"].concat((catalogo.paineis || []).map(p => "/painel/" + p.id + "/"));
        for (const rota of rotas) {
            const [x, y] = await Promise.all([buscar(sAntes.base, rota), buscar(sAgora.base, rota)]);
            if (x.status !== y.status) { falhas.push("página " + rota + ": status " + x.status + " antes e " + y.status + " agora"); console.log("  DIFERENTE página " + rota); continue; }
            if (x.status !== 200) { falhas.push("página " + rota + ": o servidor respondeu " + x.status + " nas duas versões"); console.log("  ERRO      página " + rota); continue; }
            comparar("página servida " + rota, x.texto, y.texto);
        }
    } finally {
        for (const s of servidores) { try { s.parar(); } catch (_) { /* já encerrado */ } }
        for (const d of pastas.concat([raizRef])) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) { /* arquivo em uso no Windows */ } }
    }
    if (falhas.length) {
        console.log("\ncomparar: " + falhas.length + " diferença(s):");
        falhas.forEach(f => console.log("  - " + f));
        process.exitCode = 1;
    } else console.log("\ncomparar: saída idêntica à da referência.");
}

principal().catch(e => { console.error("comparar: ERRO: " + String((e && e.message) || e)); process.exit(1); });
