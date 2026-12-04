"use strict";
// Verificação estática do projeto (lint) em Node puro, sem nenhuma dependência.
// Uso: npm run lint   (ou: node scripts/lint.js)
// Somente leitura: o script nunca altera nenhum arquivo do projeto.
// Código de saída: 0 = nenhum problema; 1 = ao menos um problema (ou não foi possível
// listar os arquivos versionados).
//
// Todas as verificações valem para os arquivos versionados (lista de "git ls-files"):
//  1. sintaxe: todo arquivo .js passa em "node --check";
//  2. ASCII: os arquivos do Windows (api.ps1, iniciar-tray.ps1, _criar-tarefa.ps1,
//     _instalar-node.ps1, _remover-inicializacao.ps1, launcher.vbs e todo .bat) não têm
//     nenhum byte acima de 127 (acentos entram como \uXXXX ou ficam sem acento);
//  3. CRLF: todo .bat e todo .vbs termina cada linha com CRLF (nenhum LF sozinho);
//  4. emoji: nenhum arquivo de texto (.js, .md, .html, .css, .json, .ps1, .bat, .vbs)
//     contém emoji (faixas U+1F300 a U+1FAFF, U+2600 a U+27BF, U+2B50, U+2705 e U+274C);
//  5. config.json versionado com fbUser e fbPass vazios (evita enviar a senha do banco
//     por engano; o valor encontrado nunca é exibido).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const RAIZ = path.resolve(__dirname, "..");

// Arquivos do Windows que precisam ser 100% ASCII, além de todo .bat e .vbs versionado.
const ARQUIVOS_ASCII = ["api.ps1", "iniciar-tray.ps1", "_criar-tarefa.ps1", "_instalar-node.ps1", "_remover-inicializacao.ps1", "launcher.vbs"];
// Extensões dos arquivos de texto conferidos quanto a emojis.
const EXTENSOES_TEXTO = [".js", ".md", ".html", ".css", ".json", ".ps1", ".bat", ".vbs"];
// Faixas de emoji escritas como \u{...}: assim este arquivo não contém nenhum e não acusa a si mesmo.
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{274C}]/u;
// Quantos locais de cada arquivo aparecem na mensagem (o restante vira "e mais N").
const MAX_LOCAIS = 5;

const problemas = [];
const avisos = [];
const feitas = { sintaxe: 0, ascii: 0, crlf: 0, emoji: 0, config: 0 };

const problema = (tipo, texto) => problemas.push("[" + tipo + "] " + texto);
const caminho = f => path.join(RAIZ, f);
const extensao = f => path.extname(f).toLowerCase();
const existe = f => { try { return fs.statSync(caminho(f)).isFile(); } catch (_) { return false; } };
const trecho = (s, n) => { const t = String(s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 3) + "..." : t; };
const hex = n => n.toString(16).toUpperCase().padStart(4, "0");
const locais = lista => lista.slice(0, MAX_LOCAIS).join(", ") + (lista.length > MAX_LOCAIS ? " e mais " + (lista.length - MAX_LOCAIS) : "");

// Lê o arquivo; se não der, registra o problema (sem derrubar o script) e devolve null.
function ler(f, tipo, codificacao) {
    try { return fs.readFileSync(caminho(f), codificacao); }
    catch (e) { problema(tipo, f + ": não foi possível ler o arquivo (" + e.message + ")"); return null; }
}

function listarVersionados() {
    const r = spawnSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (r.error) {
        throw new Error(r.error.code === "ENOENT"
            ? "o git não foi encontrado; instale o git (ou ajuste o PATH) para listar os arquivos versionados"
            : "não foi possível executar o git: " + r.error.message);
    }
    if (r.status !== 0) {
        throw new Error("\"git ls-files\" falhou (" + (trecho(r.stderr, 200) || "código " + r.status) + "); execute o lint dentro do repositório do projeto");
    }
    return String(r.stdout).split("\0").filter(Boolean);
}

// Resumo de um erro de "node --check": linha do erro e mensagem (sem a pilha do Node).
function resumoSintaxe(saida) {
    const l = String(saida || "").split(/\r?\n/);
    const local = (l.find(x => /:\d+$/.test(x)) || "").match(/:(\d+)$/);
    const erro = l.find(x => /^[A-Za-z]*Error: /.test(x)) || l.find(x => x.trim()) || "erro desconhecido";
    return (local ? "linha " + local[1] + ": " : "") + trecho(erro, 160);
}

function verificarSintaxe(arquivos) {
    for (const f of arquivos.filter(a => extensao(a) === ".js")) {
        feitas.sintaxe++;
        const r = spawnSync(process.execPath, ["--check", f], { cwd: RAIZ, encoding: "utf8", timeout: 60000 });
        if (r.error) problema("sintaxe", f + ": não foi possível executar o \"node --check\" (" + r.error.message + ")");
        else if (r.status !== 0) problema("sintaxe", f + ": " + resumoSintaxe(r.stderr) + " (conferido com \"node --check\")");
    }
}

function verificarAscii(arquivos) {
    const alvos = new Set(ARQUIVOS_ASCII);
    for (const f of arquivos) if ([".bat", ".vbs"].includes(extensao(f))) alvos.add(f);
    for (const f of alvos) {
        feitas.ascii++;
        if (!existe(f)) { problema("ascii", f + ": arquivo do Windows esperado não foi encontrado"); continue; }
        const b = ler(f, "ascii");
        if (!b) continue;
        let altos = 0, primeiro = -1;
        for (let i = 0; i < b.length; i++) if (b[i] > 127) { altos++; if (primeiro < 0) primeiro = i; }
        if (!altos) continue;
        let linha = 1, inicio = 0;
        for (let i = 0; i < primeiro; i++) if (b[i] === 10) { linha++; inicio = i + 1; }
        let fim = b.indexOf(10, primeiro);
        if (fim < 0) fim = b.length;
        const texto = trecho(b.toString("latin1", inicio, fim).replace(/[^\x20-\x7E]/g, "?"), 80);
        problema("ascii", f + ":" + linha + ":" + (primeiro - inicio + 1) + ": " + altos + " byte(s) acima de 127 (o primeiro é 0x" +
            b[primeiro].toString(16).toUpperCase() + "); o arquivo precisa ser 100% ASCII (acentos entram como \\uXXXX). Trecho: " + texto);
    }
}

function verificarCrlf(arquivos) {
    for (const f of arquivos.filter(a => [".bat", ".vbs"].includes(extensao(a)))) {
        feitas.crlf++;
        const b = ler(f, "crlf");
        if (!b) continue;
        const sozinhos = [];
        let linha = 1;
        for (let i = 0; i < b.length; i++) {
            if (b[i] !== 10) continue;
            if (i === 0 || b[i - 1] !== 13) sozinhos.push(linha);
            linha++;
        }
        if (sozinhos.length) {
            problema("crlf", f + ": " + sozinhos.length + " linha(s) sem CRLF (LF sozinho), nas linhas " + locais(sozinhos) +
                "; salve o arquivo com quebras de linha CRLF");
        }
    }
}

function verificarEmoji(arquivos) {
    for (const f of arquivos.filter(a => EXTENSOES_TEXTO.includes(extensao(a)))) {
        feitas.emoji++;
        const txt = ler(f, "emoji", "utf8");
        if (txt === null || !EMOJI.test(txt)) continue;
        const achados = [];
        txt.split("\n").forEach((l, i) => {
            const m = l.match(EMOJI);
            if (m) achados.push({ linha: i + 1, cod: "U+" + hex(m[0].codePointAt(0)), texto: trecho(l, 60) });
        });
        problema("emoji", f + ": emoji ou símbolo de texto como ícone em " + achados.length + " linha(s); use ícone SVG ou texto. Em " +
            locais(achados.map(a => "linha " + a.linha + " (" + a.cod + ")")) + ". Primeira ocorrência: " + achados[0].texto);
    }
}

function verificarConfig(arquivos) {
    if (!arquivos.includes("config.json")) {
        avisos.push("config.json não está versionado; a verificação de credenciais foi ignorada");
        return;
    }
    feitas.config++;
    const txt = ler("config.json", "config", "utf8");
    if (txt === null) return;
    let cfg;
    try { cfg = JSON.parse(txt.replace(/^﻿/, "")); }
    catch (e) { problema("config", "config.json: JSON inválido (" + e.message + "); não foi possível conferir fbUser e fbPass"); return; }
    if (cfg === null || typeof cfg !== "object" || Array.isArray(cfg)) {
        problema("config", "config.json: o conteúdo deveria ser um objeto JSON; não foi possível conferir fbUser e fbPass");
        return;
    }
    for (const campo of ["fbUser", "fbPass"]) {
        const v = cfg[campo];
        if (v !== undefined && v !== null && String(v) !== "") {
            problema("config", "config.json: " + campo + " está preenchido (o valor não é exibido); deixe o campo vazio antes de enviar o arquivo ao repositório");
        }
    }
}

function principal() {
    const versionados = listarVersionados();
    const presentes = versionados.filter(f => {
        if (existe(f)) return true;
        avisos.push(f + ": arquivo versionado não existe no disco (remoção ainda não registrada no git?); ignorado");
        return false;
    });
    console.log("lint: " + presentes.length + " arquivos versionados");
    verificarSintaxe(presentes);
    verificarAscii(presentes);
    verificarCrlf(presentes);
    verificarEmoji(presentes);
    verificarConfig(presentes);
}

try {
    principal();
} catch (e) {
    problema("geral", e.message);
}

for (const a of avisos) console.log("aviso: " + a);
for (const p of problemas) console.log("ERRO " + p);
const total = Object.keys(feitas).reduce((soma, k) => soma + feitas[k], 0);
console.log("  sintaxe (node --check): " + feitas.sintaxe + " | somente ASCII: " + feitas.ascii + " | CRLF: " + feitas.crlf +
    " | sem emoji: " + feitas.emoji + " | config.json sem credenciais: " + feitas.config);
console.log("lint: " + total + " verificações, " + problemas.length + (problemas.length === 1 ? " problema" : " problemas"));
process.exitCode = problemas.length ? 1 : 0;
