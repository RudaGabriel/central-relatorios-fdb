"use strict";
/**
 * atualizador.js
 * @version 1.0.1
 * @author Ruda Gabriel
 * @description Atualização automática da Central de Relatórios FDB: procura no GitHub uma versão nova do sistema,
 *              baixa o pacote, confere e substitui os arquivos na própria pasta de uso. Não depende de nenhuma
 *              biblioteca. Nunca toca no banco de dados nem nos arquivos criados pelo sistema (config.json e as cópias dele,
 *              relatorio.log, ícones, fotos, chave do PIN, sessões de administrador, caches).
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.1 - 2027-01-01 - A cópia do config.json e as sessões de administrador entram na lista de arquivos que nunca são substituídos.
 */

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const https = require("node:https");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const cp = require("node:child_process");

const REPOSITORIO = "RudaGabriel/central-relatorios-fdb";
const RAMO = "main";
const AGENTE = "central-relatorios-fdb-atualizador";

// ── Endereços ─────────────────────────────────────────────────────────────────
// Só o GitHub (HTTPS). Os testes apontam para um servidor local por variável de ambiente; qualquer outro endereço é ignorado.
const SEGUROS = [/^https:\/\/api\.github\.com$/, /^https:\/\/codeload\.github\.com$/, /^http:\/\/127\.0\.0\.1:\d+$/, /^http:\/\/localhost:\d+$/];
const baseSegura = (valor, padrao) => { const v = String(valor || "").replace(/\/+$/, ""); return v && SEGUROS.some(r => r.test(v)) ? v : padrao; };
const enderecos = () => ({
    api: baseSegura(process.env.FDB_ATU_API, "https://api.github.com"),
    zip: baseSegura(process.env.FDB_ATU_ZIP, "https://codeload.github.com")
});
const HOSTS_REDIRECIONAMENTO = /^(?:codeload\.github\.com|github\.com|api\.github\.com|127\.0\.0\.1|localhost)$/;

// ── Limites ───────────────────────────────────────────────────────────────────
const LIMITE_RESPOSTA_JSON = 1024 * 1024;           // 1 MB
const LIMITE_PACOTE = 80 * 1024 * 1024;             // 80 MB (zip)
const LIMITE_DESCOMPACTADO = 160 * 1024 * 1024;     // 160 MB no total
const LIMITE_ENTRADAS = 8000;
const TEMPO_PEDIDO_MS = 60 * 1000;

// ── O que é "do sistema" (substituído) e o que nunca é tocado ────────────────
const PROTEGIDOS = new Set(["config.json", "config.json.bak", "config.json.corrompido", "relatorio.log", "hora-fixada-cache.json", "preferencias-aparelhos.json", "autoteste-estado.json",
    "grupos-descoberta.json", "atualizacao-estado.json", "favicon.png", "logo-painel.png", "pin-segredo.key", "pin-sessoes.json"]);
const PASTAS_DO_SISTEMA = ["relatorio/", "paineis/"];
const RAIZ_DO_SISTEMA = /^(?:[A-Za-z0-9_][A-Za-z0-9_.\-]*\.(?:js|ps1|bat|vbs|json|md)|LICENSE)$/;
const ESSENCIAIS = ["servidor-relatorio.js", "gerar-relatorio-html.js"];
const EXTENSOES_REMOVIVEIS = /\.(?:js|css|html|json)$/i;   // arquivos de relatorio/ e paineis/ que sumiram do pacote novo são removidos (senão scripts antigos continuariam sendo carregados)

const EXCLUIDOS = new Set(["CLAUDE.md"]);   // instruções do repositório para o assistente de código: não servem para o uso
const ehDoSistema = rel => {
    if (!rel || rel.includes("\\") || rel.startsWith("/") || rel.split("/").some(p => p === ".." || p === "." || p === "")) return false;
    if (PROTEGIDOS.has(path.posix.basename(rel)) || EXCLUIDOS.has(rel)) return false;
    if (PASTAS_DO_SISTEMA.some(p => rel.startsWith(p))) return !/(^|\/)\./.test(rel);
    return !rel.includes("/") && RAIZ_DO_SISTEMA.test(rel);
};

// ── Configuração ──────────────────────────────────────────────────────────────
const INTERVALOS_HORAS = [1, 6, 12, 24, 72, 168];
const normalizarConfig = bruto => {
    const c = bruto && typeof bruto === "object" ? bruto : {};
    const h = Number(c.intervaloHoras);
    return {
        ativa: c.ativa === undefined ? true : c.ativa === true,
        intervaloHoras: INTERVALOS_HORAS.includes(h) ? h : 24,
        automatica: c.automatica === undefined ? true : c.automatica === true
    };
};

// ── Arquivo de estado (criado pelo sistema, fora do git) ─────────────────────
const arquivoEstado = dir => path.join(dir, "atualizacao-estado.json");
const lerEstado = dir => {
    try {
        const e = JSON.parse(fs.readFileSync(arquivoEstado(dir), "utf8").replace(/^\uFEFF/, ""));
        return e && typeof e === "object" ? e : {};
    } catch (_) { return {}; }
};
const gravarEstado = (dir, estado) => {
    const destino = arquivoEstado(dir), tmp = destino + ".tmp";
    try { fs.writeFileSync(tmp, JSON.stringify(estado, null, 2), "utf8"); fs.renameSync(tmp, destino); return true; }
    catch (_) { try { fs.unlinkSync(tmp); } catch (_2) { /* sem arquivo temporário */ } return false; }
};

// ── Rede ──────────────────────────────────────────────────────────────────────
const pedir = (url, opcoes) => new Promise((resolve, reject) => {
    const o = Object.assign({ limite: LIMITE_RESPOSTA_JSON, tempo: TEMPO_PEDIDO_MS, redirecionamentos: 4, cabecalhos: {} }, opcoes || {});
    let u;
    try { u = new URL(url); } catch (e) { return reject(new Error("Endereço inválido.")); }
    const cliente = u.protocol === "https:" ? https : (u.protocol === "http:" ? http : null);
    if (!cliente || (u.protocol === "http:" && !/^(?:127\.0\.0\.1|localhost)$/.test(u.hostname))) return reject(new Error("Só é permitido HTTPS (GitHub)."));
    const req = cliente.get(u, { headers: Object.assign({ "User-Agent": AGENTE, "Accept": "application/vnd.github+json, application/octet-stream, */*" }, o.cabecalhos), timeout: o.tempo }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            if (o.redirecionamentos <= 0) return reject(new Error("Redirecionamentos demais."));
            let prox;
            try { prox = new URL(res.headers.location, u); } catch (_) { return reject(new Error("Redirecionamento inválido.")); }
            if (!HOSTS_REDIRECIONAMENTO.test(prox.hostname)) return reject(new Error("Redirecionamento para endereço não permitido."));
            return pedir(prox.toString(), Object.assign({}, o, { redirecionamentos: o.redirecionamentos - 1 })).then(resolve, reject);
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error("O GitHub respondeu " + res.statusCode + (res.statusCode === 403 || res.statusCode === 429 ? " (limite de consultas; tente mais tarde)." : "."))); }
        const declarado = Number(res.headers["content-length"]);
        if (Number.isFinite(declarado) && declarado > o.limite) { res.resume(); return reject(new Error("Resposta maior que o limite permitido.")); }
        const partes = []; let total = 0;
        res.on("data", c => { total += c.length; if (total > o.limite) { req.destroy(new Error("Resposta maior que o limite permitido.")); return; } partes.push(c); });
        res.on("end", () => resolve(Buffer.concat(partes)));
        res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("Tempo esgotado ao falar com o GitHub.")));
    req.on("error", e => reject(e && e.message ? e : new Error("Falha de rede.")));
});

const ultimaVersao = async () => {
    const corpo = await pedir(enderecos().api + "/repos/" + REPOSITORIO + "/commits/" + RAMO);
    let j;
    try { j = JSON.parse(corpo.toString("utf8")); } catch (_) { throw new Error("Resposta inesperada do GitHub."); }
    const sha = String(j && j.sha || "");
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Resposta inesperada do GitHub (código da versão).");
    const c = (j.commit && j.commit.committer) || {};
    return { sha, data: String(c.date || "").slice(0, 25), mensagem: String(j.commit && j.commit.message || "").split("\n")[0].slice(0, 160) };
};
const baixarPacote = sha => {
    if (!/^[0-9a-f]{40}$/.test(String(sha))) return Promise.reject(new Error("Código de versão inválido."));
    return pedir(enderecos().zip + "/" + REPOSITORIO + "/zip/" + sha, { limite: LIMITE_PACOTE });
};

// ── Leitura de zip (sem bibliotecas) ─────────────────────────────────────────
const TABELA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = TABELA_CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

// Devolve [{ nome, dados }] sem a pasta raiz do pacote (o GitHub coloca tudo dentro de "<repositório>-<código>/").
const lerZip = buf => {
    if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error("Pacote inválido (pequeno demais).");
    let fim = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) { if (buf.readUInt32LE(i) === 0x06054b50) { fim = i; break; } }
    if (fim < 0) throw new Error("Pacote inválido (zip sem diretório central).");
    const n = buf.readUInt16LE(fim + 10), tamDir = buf.readUInt32LE(fim + 12), iniDir = buf.readUInt32LE(fim + 16);
    if (n > LIMITE_ENTRADAS) throw new Error("Pacote com arquivos demais.");
    if (n === 0xFFFF || tamDir === 0xFFFFFFFF || iniDir === 0xFFFFFFFF) throw new Error("Pacote zip64 não é suportado.");
    if (iniDir + tamDir > buf.length) throw new Error("Pacote inválido (diretório central fora do arquivo).");
    const saida = []; let pos = iniDir, totalDescompactado = 0, raiz = null;
    for (let i = 0; i < n; i++) {
        if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) throw new Error("Pacote inválido (entrada " + i + ").");
        const flags = buf.readUInt16LE(pos + 8), metodo = buf.readUInt16LE(pos + 10), crc = buf.readUInt32LE(pos + 16);
        const tc = buf.readUInt32LE(pos + 20), tu = buf.readUInt32LE(pos + 24);
        const nl = buf.readUInt16LE(pos + 28), el = buf.readUInt16LE(pos + 30), cl = buf.readUInt16LE(pos + 32), desloc = buf.readUInt32LE(pos + 42);
        const nome = buf.slice(pos + 46, pos + 46 + nl).toString((flags & 0x800) ? "utf8" : "latin1");
        pos += 46 + nl + el + cl;
        if (nome.endsWith("/")) continue;
        if (flags & 1) throw new Error("Pacote criptografado não é suportado.");
        const partes = nome.split("/");
        if (nome.includes("\\") || nome.startsWith("/") || partes.some(p => p === ".." || p === "")) throw new Error("Pacote com caminho inseguro: " + nome.slice(0, 80));
        if (raiz === null) raiz = partes[0];
        if (partes[0] !== raiz || partes.length < 2) continue;   // fora da pasta raiz (não deveria existir)
        totalDescompactado += tu;
        if (tu > LIMITE_DESCOMPACTADO || totalDescompactado > LIMITE_DESCOMPACTADO) throw new Error("Pacote descompactado grande demais.");
        if (desloc + 30 > buf.length || buf.readUInt32LE(desloc) !== 0x04034b50) throw new Error("Pacote inválido (cabeçalho local de " + nome.slice(0, 60) + ").");
        const ini = desloc + 30 + buf.readUInt16LE(desloc + 26) + buf.readUInt16LE(desloc + 28);
        if (ini + tc > buf.length) throw new Error("Pacote inválido (dados fora do arquivo).");
        const bruto = buf.slice(ini, ini + tc);
        let dados;
        if (metodo === 0) dados = bruto;
        else if (metodo === 8) dados = zlib.inflateRawSync(bruto, { maxOutputLength: Math.max(tu, 1) });
        else throw new Error("Método de compressão não suportado no pacote.");
        if (dados.length !== tu) throw new Error("Pacote corrompido (tamanho de " + nome.slice(0, 60) + ").");
        if (crc32(dados) !== crc) throw new Error("Pacote corrompido (soma de verificação de " + nome.slice(0, 60) + ").");
        saida.push({ nome: partes.slice(1).join("/"), dados });
    }
    return saida;
};

// ── Preparar, conferir e instalar ────────────────────────────────────────────
const hash = buf => crypto.createHash("sha256").update(buf).digest("hex");
const lerOpcional = arq => { try { return fs.readFileSync(arq); } catch (_) { return null; } };
const dormir = ms => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_) { const f = Date.now() + ms; while (Date.now() < f) { /* espera curta */ } } };
const versaoDe = (texto, nome) => { const m = new RegExp(nome + "\\s*=\\s*[\"']([0-9]+\\.[0-9]+\\.[0-9]+)[\"']").exec(String(texto || "")); return m ? m[1] : ""; };
const versaoNoCabecalho = texto => { const m = /@version\s+([0-9]+\.[0-9]+\.[0-9]+)/.exec(String(texto || "").slice(0, 1500)); return m ? m[1] : ""; };

// Lista os arquivos do pacote que são do sistema e o que muda em relação à pasta de uso.
const compararComPasta = (dir, arquivos) => {
    const sistema = arquivos.filter(a => ehDoSistema(a.nome));
    const mudados = [], iguais = [];
    for (const a of sistema) {
        const atual = lerOpcional(path.join(dir, ...a.nome.split("/")));
        (atual && atual.equals(a.dados) ? iguais : mudados).push(a);
    }
    const novos = new Set(sistema.map(a => a.nome)), sobrando = [];
    const varrer = (rel) => {
        let itens = [];
        try { itens = fs.readdirSync(path.join(dir, ...rel.split("/")), { withFileTypes: true }); } catch (_) { return; }
        for (const d of itens) {
            const r = rel + "/" + d.name;
            if (d.isDirectory()) varrer(r);
            else if (EXTENSOES_REMOVIVEIS.test(d.name) && !novos.has(r) && ehDoSistema(r)) sobrando.push(r);
        }
    };
    PASTAS_DO_SISTEMA.forEach(p => varrer(p.replace(/\/$/, "")));
    return { sistema, mudados, iguais, sobrando };
};

const dependenciasDe = buf => { try { const j = JSON.parse(String(buf).replace(/^\uFEFF/, "")); return JSON.stringify(j.dependencies || {}); } catch (_) { return ""; } };

// Confere o pacote antes de instalar: arquivos essenciais, sintaxe dos scripts principais e dependências iguais às instaladas.
const conferirPacote = (dir, plano, aoConferirSintaxe) => {
    const por = n => plano.sistema.find(a => a.nome === n);
    for (const n of ESSENCIAIS) if (!por(n)) throw new Error("O pacote não traz o arquivo " + n + ".");
    const dNovo = por("package.json") ? dependenciasDe(por("package.json").dados) : "", dAtual = lerOpcional(path.join(dir, "package.json"));
    if (dNovo && dAtual && dependenciasDe(dAtual) !== dNovo) throw new Error("Esta versão pede outras bibliotecas (package.json). Faça a atualização manual: baixe o pacote e rode npm install.");
    const verificar = aoConferirSintaxe || ((nome, dados) => {
        const tmp = path.join(require("node:os").tmpdir(), "fdb-atu-" + process.pid + "-" + Date.now() + "-" + path.basename(nome));
        try {
            fs.writeFileSync(tmp, dados);
            const r = cp.spawnSync(process.execPath, ["--check", tmp], { encoding: "utf8", timeout: 30000, windowsHide: true });
            if (r.error) return "";                       // sem como conferir: segue (o teste de partida acontece no reinício)
            return r.status === 0 ? "" : String(r.stderr || "erro de sintaxe").split("\n").slice(0, 3).join(" ").slice(0, 300);
        } finally { try { fs.unlinkSync(tmp); } catch (_) { /* arquivo temporário */ } }
    });
    for (const n of ESSENCIAIS.concat(plano.mudados.filter(a => /^atualizador\.js$/.test(a.nome)).map(a => a.nome))) {
        const a = por(n); if (!a) continue;
        const erro = verificar(n, a.dados);
        if (erro) throw new Error("O arquivo " + n + " da versão nova tem erro de sintaxe: " + erro);
    }
};

const carimbo = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); };

const trocarArquivo = (destino, dados) => {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    const tmp = destino + ".novo";
    let ultimoErro = null;
    for (let t = 0; t < 6; t++) {
        try { fs.writeFileSync(tmp, dados); fs.renameSync(tmp, destino); return; }
        catch (e) { ultimoErro = e; try { fs.unlinkSync(tmp); } catch (_) { /* sem temporário */ } if (!/EBUSY|EPERM|EACCES/.test(String(e && e.code))) break; dormir(400); }
    }
    throw ultimoErro || new Error("Não foi possível gravar " + destino);
};

// Copia o que vai ser trocado/removido, troca os arquivos e, se algo essencial falhar, volta tudo como estava.
const instalarPlano = (dir, plano) => {
    const pasta = path.join(dir, "atualizacao", "copia-" + carimbo());
    const guardar = rel => { const o = path.join(dir, ...rel.split("/")); let arq = false; try { arq = fs.statSync(o).isFile(); } catch (_) { arq = false; } if (arq) { const d = path.join(pasta, ...rel.split("/")); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(o, d); } };
    plano.mudados.forEach(a => guardar(a.nome)); plano.sobrando.forEach(guardar);
    const feitos = [], avisos = [];
    try {
        for (const a of plano.mudados) {
            const essencial = ESSENCIAIS.includes(a.nome) || PASTAS_DO_SISTEMA.some(p => a.nome.startsWith(p)) || a.nome === "atualizador.js" || a.nome === "package.json";
            try { trocarArquivo(path.join(dir, ...a.nome.split("/")), a.dados); feitos.push(a.nome); }
            catch (e) { if (essencial) throw e; avisos.push(a.nome + " (em uso; fica para a próxima atualização)"); }
        }
        for (const rel of plano.sobrando) { try { fs.unlinkSync(path.join(dir, ...rel.split("/"))); feitos.push(rel); } catch (e) { throw e; } }
    } catch (erro) {
        // Desfazer: devolve os arquivos já trocados e recria os removidos.
        for (const rel of feitos) {
            const c = path.join(pasta, ...rel.split("/")), o = path.join(dir, ...rel.split("/"));
            try { if (fs.existsSync(c)) trocarArquivo(o, fs.readFileSync(c)); else fs.unlinkSync(o); } catch (_) { /* melhor esforço */ }
        }
        throw new Error("A instalação foi desfeita (" + String(erro && erro.message || erro).slice(0, 160) + "). Os arquivos anteriores foram mantidos.");
    }
    // Mantém só as 3 cópias mais recentes.
    try {
        const base = path.join(dir, "atualizacao");
        const copias = fs.readdirSync(base).filter(n => /^copia-\d{8}-\d{6}$/.test(n)).sort();
        copias.slice(0, Math.max(0, copias.length - 3)).forEach(n => fs.rmSync(path.join(base, n), { recursive: true, force: true }));
    } catch (_) { /* limpeza opcional */ }
    return { pasta, trocados: feitos.length, avisos };
};

// ── Verificação completa ─────────────────────────────────────────────────────
let _ocupado = false;
const emAndamento = () => _ocupado;

// opcoes: { dir, instalar: boolean }. Devolve { resultado, ... } e grava o estado. Resultados: "em-dia", "disponivel", "atualizado", "erro".
const verificar = async (opcoes) => {
    const dir = opcoes.dir;
    if (_ocupado) return { resultado: "ocupado", mensagem: "Já existe uma verificação em andamento." };
    _ocupado = true;
    const estado = lerEstado(dir), agora = new Date().toISOString();
    try {
        const ultima = await ultimaVersao();
        estado.ultimaVerificacao = agora;
        if (estado.shaInstalado === ultima.sha) {
            Object.assign(estado, { resultado: "em-dia", encontrado: null, erro: "" });
            gravarEstado(dir, estado);
            return { resultado: "em-dia", ultima };
        }
        // Código diferente: baixa o pacote e compara o conteúdo (commits só de documentação ou testes não trocam nada nem reiniciam).
        const arquivos = lerZip(await baixarPacote(ultima.sha));
        const plano = compararComPasta(dir, arquivos);
        if (!plano.mudados.length && !plano.sobrando.length) {
            Object.assign(estado, { shaInstalado: ultima.sha, resultado: "em-dia", encontrado: null, erro: "" });
            gravarEstado(dir, estado);
            return { resultado: "em-dia", ultima, semMudancas: true };
        }
        const novoServidor = versaoDe((plano.sistema.find(a => a.nome === "servidor-relatorio.js") || {}).dados, "SERVER_VERSION");
        const novoGerador = versaoDe((plano.sistema.find(a => a.nome === "gerar-relatorio-html.js") || {}).dados, "SCRIPT_VERSION");
        const encontrado = Object.assign({}, ultima, { servidor: novoServidor, gerador: novoGerador, arquivos: plano.mudados.length + plano.sobrando.length });
        if (!opcoes.instalar) {
            Object.assign(estado, { resultado: "disponivel", encontrado, erro: "" });
            gravarEstado(dir, estado);
            return { resultado: "disponivel", ultima, encontrado };
        }
        conferirPacote(dir, plano);
        const r = instalarPlano(dir, plano);
        Object.assign(estado, { shaInstalado: ultima.sha, resultado: "atualizado", encontrado: null, erro: "", ultimaInstalacao: agora,
            versaoInstalada: { servidor: novoServidor, gerador: novoGerador }, copia: path.basename(r.pasta), avisos: r.avisos });
        gravarEstado(dir, estado);
        return { resultado: "atualizado", ultima, encontrado, instalacao: r, reiniciar: true };
    } catch (e) {
        estado.ultimaVerificacao = agora; estado.resultado = "erro"; estado.erro = String(e && e.message || e).slice(0, 300);
        gravarEstado(dir, estado);
        return { resultado: "erro", mensagem: estado.erro };
    } finally { _ocupado = false; }
};

// Já passou o intervalo desde a última verificação?
const vencida = (estado, config, agora) => {
    const c = normalizarConfig(config);
    if (!c.ativa) return false;
    const t = Date.parse(estado && estado.ultimaVerificacao || "");
    if (!Number.isFinite(t)) return true;
    const decorrido = (agora === undefined ? Date.now() : agora) - t;
    return decorrido < 0 ? true : decorrido >= c.intervaloHoras * 3600 * 1000;
};

// ── Uso pela linha de comando: node atualizador.js [--procurar] ──────────────
// Sem opção, procura e instala (o servidor precisa ser reiniciado depois; pelo programa, o reinício é automático).
if (require.main === module) {
    const dir = __dirname, soProcurar = process.argv.includes("--procurar");
    verificar({ dir, instalar: !soProcurar }).then(r => {
        const msg = { "em-dia": "O sistema já está na versão mais recente.", "disponivel": "Há uma versão nova disponível.", "atualizado": "Atualização instalada. Reinicie o servidor (bandeja → Reiniciar servidor).", "erro": "Falha: " + (r.mensagem || ""), "ocupado": r.mensagem };
        console.log(msg[r.resultado] || r.resultado);
        process.exit(r.resultado === "erro" ? 1 : 0);
    });
}

module.exports = { REPOSITORIO, RAMO, INTERVALOS_HORAS, enderecos, ehDoSistema, normalizarConfig, lerEstado, gravarEstado, pedir, ultimaVersao, baixarPacote, lerZip, crc32,
    compararComPasta, conferirPacote, instalarPlano, verificar, vencida, emAndamento, versaoDe, versaoNoCabecalho, hash };
