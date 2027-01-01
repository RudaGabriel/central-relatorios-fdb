"use strict";
/**
 * _config-instalador.js
 * @version 1.1.0
 * @author Ruda Gabriel
 * @description Auxiliar dos arquivos .bat (não precisa ser executado diretamente): lê do config.json o nome do sistema e a
 *              porta e grava o nome informado na instalação. Segue as regras do servidor: um config.json que existe
 *              e não pode ser usado (vazio, com erro ou em uso) nunca é regravado só com nome e porta, porque guarda também o
 *              PIN, o banco e a senha do Firebird; vale a cópia config.json.bak e, sem ela, nada é alterado.
 *              Uso: node _config-instalador.js nome | porta | gravar-nome | nome-arquivo. Os dois últimos recebem o nome na
 *              variável de ambiente REL_NOVO_NOME; "nome-arquivo" o devolve sem os caracteres que o Windows recusa em nome de
 *              arquivo e de tarefa agendada.
 *              Código de saída: 0 = certo; 2 = instalação nova (sem config.json nem cópia); 3 = há uma configuração, mas não
 *              pode ser usada; 1 = outra falha. O motivo sai na tela e nunca cita o conteúdo do arquivo.
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.1.0 - 2027-01-01 - Nova ação "nome-arquivo", para a tarefa agendada, o atalho e o firewall de um sistema com nome como
 *                        "Loja 24/7"; "nome" e "porta" passam a servir também aos atalhos gerar_relatorio_*.bat.
 */

const fs = require("fs");
const path = require("path");

const CONFIG = path.join(__dirname, "config.json"), COPIA = CONFIG + ".bak";
const PORTA_PADRAO = 7734;
const TENTATIVAS = 5, ESPERA_MS = 150;   // antivírus e outros programas soltam o arquivo em instantes
const dormir = ms => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

// Mesma interpretação do servidor (_interpretarJson): aceita UTF-16 e número com zero à esquerda ("porta": 07734).
const interpretar = buf => {
    const texto = buf.toString(buf[0] === 0xFF && buf[1] === 0xFE ? "utf16le" : "utf8").replace(/^\uFEFF/, "").trim();
    let obj;
    try { obj = JSON.parse(texto); }
    catch (_) { obj = JSON.parse(texto.replace(/"(?:[^"\\]|\\.)*"|(:\s*)0+(\d)/g, (m, sep, dig) => sep === undefined ? m : sep + dig)); }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("o conteúdo não é um objeto JSON");
    return obj;
};

// estado: "ok", "ausente", "invalido" (vazio ou com erro) ou "ilegivel" (em uso ou sem permissão).
const ler = arquivo => {
    let r = null;
    for (let i = 0; i < TENTATIVAS; i++) {
        if (i) dormir(ESPERA_MS);
        try { return { estado: "ok", obj: interpretar(fs.readFileSync(arquivo)) }; }
        catch (e) {
            // Pasta de rede fora do ar também responde "não existe": só vale se a própria pasta do sistema responder.
            if (e.code === "ENOENT" && fs.existsSync(__filename)) return { estado: "ausente", erro: "arquivo não encontrado" };
            r = e.code ? { estado: "ilegivel", erro: "falha de leitura: " + e.code } : { estado: "invalido", erro: "arquivo vazio ou com erro de formato" };
        }
    }
    return r;
};

// Grava num arquivo temporário, confirma no disco e troca: uma queda no meio não deixa o config.json pela metade.
const gravar = obj => {
    const tmp = CONFIG + ".tmp" + process.pid;
    try {
        const fd = fs.openSync(tmp, "w");
        try { fs.writeFileSync(fd, JSON.stringify(obj, null, 2), "utf8"); try { fs.fsyncSync(fd); } catch (e) { if (/^(EIO|ENOSPC|EDQUOT)$/.test(e.code)) throw e; } }   // há pastas de rede sem fsync
        finally { fs.closeSync(fd); }
        for (let i = 1; ; i++) {
            try { fs.renameSync(tmp, CONFIG); return; }
            catch (e) { if (i >= TENTATIVAS) throw e; dormir(ESPERA_MS); }
        }
    } catch (e) { try { fs.unlinkSync(tmp); } catch (_) { /* sem temporário */ } throw e; }
};

const textoLimpo = v => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim();

// Nome para a tarefa agendada, o atalho e as regras do firewall: o Windows recusa estes caracteres em nome de arquivo e de tarefa.
const nomeDeArquivo = v => textoLimpo(v).replace(/[\\/:*?"<>|]/g, "-");

const principal = acao => {
    if (acao === "nome-arquivo") { process.stdout.write(nomeDeArquivo(process.env.REL_NOVO_NOME)); return 0; }
    const atual = ler(CONFIG), copia = atual.estado === "ok" ? null : ler(COPIA);
    const obj = atual.obj || copia.obj || null;
    const nova = !obj && atual.estado === "ausente" && copia.estado === "ausente";   // instalação nova, como no servidor
    if (acao === "porta") {
        const p = parseInt(obj && obj.porta, 10);
        process.stdout.write(String(p > 0 && p < 65536 ? p : PORTA_PADRAO));
        return 0;
    }
    if (acao !== "nome" && acao !== "gravar-nome") { console.error("Uso: node _config-instalador.js nome | porta | gravar-nome | nome-arquivo"); return 1; }
    if (!obj && !nova) { console.error("config.json: " + atual.erro + "; cópia config.json.bak: " + copia.erro + "."); return 3; }
    if (acao === "nome") {
        if (atual.estado !== "ok" && obj) console.error("AVISO: config.json com problema (" + atual.erro + "); em uso a cópia config.json.bak.");
        process.stdout.write(textoLimpo(obj && obj.appName));
        return nova ? 2 : 0;
    }
    const nome = textoLimpo(process.env.REL_NOVO_NOME);
    if (!nome) { console.error("Nome do sistema não informado (REL_NOVO_NOME)."); return 1; }
    if (atual.estado === "ilegivel") { console.error("config.json: " + atual.erro + ". Nada foi gravado."); return 3; }   // pode estar íntegro, só em uso
    if (atual.estado === "invalido") { try { if (fs.statSync(CONFIG).size > 0) fs.copyFileSync(CONFIG, CONFIG + ".corrompido"); } catch (_) { /* as configurações já vêm da cópia válida */ } }
    const novo = Object.assign({}, obj || {}, { appName: nome });
    if (novo.porta === undefined) novo.porta = PORTA_PADRAO;
    gravar(novo);
    return 0;
};

if (require.main === module) {
    try { process.exitCode = principal(process.argv[2]); }
    catch (e) { console.error("Falha ao " + (process.argv[2] === "gravar-nome" ? "gravar" : "ler") + " o config.json: " + (e && e.code || "erro inesperado") + "."); process.exitCode = 1; }
}
module.exports = { interpretar };   // só para os testes, que comparam com a interpretação do servidor
