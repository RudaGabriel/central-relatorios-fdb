/**
 * gerar-relatorio-html.js
 * @version 3.51.1
 * @author Ruda Gabriel
 * @description Gerador de relatório HTML (subprocesso spawnado pelo servidor). SOMENTE LEITURA.
 * @changelog (único, exclusivo desta versão — sem acumular histórico de versões anteriores)
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   3.51.1 - 2027-01-01 - Com o config.json vazio, com erro ou em uso por outro programa, vale a cópia config.json.bak: os itens
 *                         proibidos continuam ocultos.
 */

(function() {
    // Mantida em sincronia manual com @version no header do arquivo.
    // Embutida no HTML gerado (comentário + atributo data-*) para rastreabilidade:
    // suporte técnico consegue identificar qual versão do script gerou um relatório
    // específico sem precisar abrir o gerar-relatorio-html.js.
    const SCRIPT_VERSION = "3.51.1";
    // Lista-mestra dos temas. id = valor de data-theme no HTML e de "fdb_theme" salvo no navegador;
    // ordem = ordem no menu e no "próximo tema". O CSS de cada id é o bloco [data-theme="id"] do relatorio/estilo.css
    // (variáveis) mais, nos temas de estilo, as regras html[data-theme="id"] (forma: cantos, bordas,
    // brilho, fundo, cards). "ultra-dark" e "light" mantêm o id: há quem tenha a escolha salva.
    // v3.9.0: saíram os temas que só trocavam a cor; quem usava um deles cai no Escuro ou no Claro
    // (TEMAS_LEGADOS_CLAROS decide qual).
    const TEMAS_RELATORIO = [
        { id: "ultra-dark", nome: "Escuro",      grupo: "basico" },
        { id: "light",      nome: "Claro",       grupo: "basico" },
        { id: "hud",        nome: "HUD Ciano",   grupo: "estilo" },
        { id: "indigo",     nome: "Índigo Neon", grupo: "estilo" },
        { id: "executivo",  nome: "Executivo",   grupo: "estilo" },
        { id: "ambar",      nome: "Âmbar Vidro", grupo: "estilo" },
        { id: "brasa",      nome: "Brasa Noturna", grupo: "estilo" }
    ];
    const TEMAS_LEGADOS_CLAROS = ["solarized-light", "paper", "mint", "lavender", "sky"];
    // PAINÉIS DE TELA ÚNICA (v3.32.0): categoria de temas própria, separada da lista acima.
    // Fonte única: paineis/temas.json (o servidor monta cada painel em /painel/<id>/). Sem a
    // pasta (relatório gerado fora do sistema), a categoria simplesmente não aparece.
    const PAINEIS_TEMAS = (function () {
        try {
            const _fsP = require("fs"), _ptP = require("path");
            const j = JSON.parse(_fsP.readFileSync(_ptP.join(__dirname, "paineis", "temas.json"), "utf8").replace(/^\uFEFF/, ""));
            return (Array.isArray(j && j.paineis) ? j.paineis : [])
                .filter(p => p && /^[a-z0-9-]{1,40}$/.test(String(p.id || "")) && typeof p.nome === "string" && p.nome.trim())
                .map(p => ({ id: p.id, nome: String(p.nome).slice(0, 60), descricao: String(p.descricao || "").slice(0, 200), prev: (p.prev && typeof p.prev === "object") ? p.prev : {} }));
        } catch (e) { return []; }
    })();
    // ===== SOMENTE LEITURA (v2.14.0) ============================================
    // O sistema NUNCA escreve no banco do PDV. Duas travas, em toda
    // conexão aberta por este processo (bloco idêntico no servidor e no gerador):
    //  1. Comando: só passa SQL que começa com SELECT ou WITH; qualquer outro
    //     (UPDATE, INSERT, DELETE, EXECUTE, ALTER...) é recusado ANTES de chegar
    //     ao Firebird.
    //  2. Transação: toda consulta roda numa transação SOMENTE LEITURA (isc_tpb_read),
    //     READ COMMITTED com rec_version e sem espera — o próprio Firebird recusa
    //     qualquer escrita (inclusive por procedure chamada num SELECT) e a leitura
    //     nunca fica esperando transação aberta do caixa.
    // Vale SÓ para as conexões abertas por este projeto: é uma opção da transação
    // que o próprio projeto inicia — o banco, os PDVs e as conexões deles não são
    // afetados e continuam gravando normalmente (testado num Firebird 3). O banco
    // NÃO é colocado em modo somente leitura.
    // O padrão do node-firebird (db.query) abria transação de ESCRITA, com ESPERA e
    // "no_rec_version": com o caixa no meio de uma gravação, a leitura ficava
    // TRAVADA até ele confirmar (medido: ~3 s). Atenção aos nomes do driver:
    // ISOLATION_READ_COMMITTED = read_committed + NO_rec_version (dá conflito);
    // o certo é read_committed (15) + rec_version (17), escrito aqui por número.
    var _somenteLeitura = function(FB) {
        if (!FB || FB.__somenteLeitura) return FB;
        // Versão do driver: pelo package.json do módulo e, se o pacote bloquear
        // esse caminho (campo "exports" em versões futuras), lendo o arquivo do disco.
        var maior = NaN;
        try { maior = parseInt(String(require("node-firebird/package.json").version).split(".")[0], 10); } catch (_) {}
        if (!(maior >= 0)) {
            try {
                var _fsV = require("fs"), _pV = require("path"), _dV = _pV.dirname(require.resolve("node-firebird"));
                for (var _iV = 0; _iV < 6 && !(maior >= 0); _iV++) {
                    try {
                        var _pkV = JSON.parse(_fsV.readFileSync(_pV.join(_dV, "package.json"), "utf8"));
                        if (_pkV && _pkV.name === "node-firebird") maior = parseInt(String(_pkV.version).split(".")[0], 10);
                    } catch (_) {}
                    _dV = _pV.dirname(_dV);
                }
            } catch (_) {}
        }
        // node-firebird 1.x aceita objeto de opções; versões antigas só a lista de isolamento.
        var ISO_REC_VERSION = [15, 17]; // isc_tpb_read_committed + isc_tpb_rec_version
        // Lista só no 0.x CONFIRMADO. No 1.x uma lista vira transação de ESCRITA com
        // espera (readOnly:false, wait:true) — por isso versão desconhecida usa o objeto.
        // 0.x: a lista É o TPB inteiro (o driver não acrescenta nada): isc_tpb_version3 (3), isc_tpb_read (8),
        // isc_tpb_nowait (7), read_committed (15), rec_version (17). Sem o 3 e o 8 a transação era recusada.
        var TX = maior === 0 ? [3, 8, 7].concat(ISO_REC_VERSION) : { isolation: ISO_REC_VERSION, readOnly: true, wait: false };
        var SQL_LEITURA = /^\s*(?:(?:--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*(select|with)\b/i;
        var recusar = function(sql, cb) {
            var cmd = String(sql || "").trim().split(/\s+/)[0] || "(vazio)";
            var e = new Error("Bloqueado: o sistema é somente leitura — comando " + cmd.toUpperCase() + " não é enviado ao banco.");
            if (typeof cb === "function") setImmediate(function() { cb(e); });
            return e;
        };
        var blindarTx = function(tx) {
            ["query", "execute"].forEach(function(m) {
                var orig = tx[m];
                if (typeof orig !== "function") return;
                tx[m] = function(sql, params, cb) {
                    if (!SQL_LEITURA.test(String(sql || ""))) return recusar(sql, typeof params === "function" ? params : cb);
                    // Repassa TODOS os argumentos: query() chama execute() com um 4º
                    // (opções como asObject) que não pode se perder.
                    return orig.apply(tx, arguments);
                };
            });
            return tx;
        };
        var blindarDb = function(db) {
            if (!db || db.__somenteLeitura) return db;
            db.__somenteLeitura = true;
            // Vai direto na conexão: Database.transaction chama this.startTransaction,
            // que é substituído aqui — chamar o original de Database entraria em laço.
            var conn = db.connection;
            db.transaction = db.startTransaction = function(_opcoesIgnoradas, cb) {
                if (typeof _opcoesIgnoradas === "function") cb = _opcoesIgnoradas;
                conn.startTransaction(TX, function(err, tx) { cb(err, tx ? blindarTx(tx) : tx); });
                return db;
            };
            db.query = db.execute = function(sql, params, cb) {
                if (typeof params === "function") { cb = params; params = []; }
                if (!SQL_LEITURA.test(String(sql || ""))) return recusar(sql, cb);
                db.transaction(null, function(errTx, tx) {
                    if (errTx) { if (cb) cb(errTx); return; }
                    tx.query(sql, params || [], function(e, rows) {
                        // Leitura pura: rollback encerra a transação sem custo de commit.
                        try { tx.rollback(function() {}); } catch (_) {}
                        if (cb) cb(e || null, rows);
                    });
                });
                return db;
            };
            return db;
        };
        var api = Object.create(FB);
        api.__somenteLeitura = true;
        api.attach = function(opts, cb) {
            return FB.attach(opts, function(err, db) { cb(err, db ? blindarDb(db) : db); });
        };
        return api;
    };
    // ===========================================================================
    const Firebird = _somenteLeitura(require("node-firebird"));
    const fs = require("node:fs");
    const process = require("node:process");
    const args = process.argv.slice(2);
    const pegar = k => {
        const i = args.indexOf(k);
        return i >= 0 && i + 1 < args.length ? String(args[i + 1] || "").trim() : "";
    };
    const fdbRaw = pegar("--fdb");
    const dataSingular = pegar("--data");
    const dataInicioRaw = dataSingular || pegar("--data-inicio");
    const dataFimRaw = dataSingular || pegar("--data-fim");

    const parseISO = (s) => {
        const str = String(s || "").trim();
        let m;
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (m) return `${m[3]}-${m[2]}-${m[1]}`;
        return str;
    };

    // Valida não só o FORMATO (regex) mas também se representa uma data de
    // calendário real — ex: "2026-02-30" bate no regex mas não existe.
    // BUG CORRIGIDO: antes, uma string que não batesse em NENHUM formato
    // reconhecido (ex: "amanha", digitação errada) era retornada inalterada
    // por parseISO() e passava incólume pela checagem "!dataInicioISO" (pois
    // é uma string não-vazia). Isso propagava para new Date(...).getTime(),
    // virava NaN, contaminava _diasIntervalo/_tGlobal, e o setTimeout do
    // watchdog (linha ~155) disparava com delay NaN — que o Node/browser
    // tratam como 0ms — derrubando o processo quase instantaneamente com uma
    // mensagem enganosa de "Tempo limite excedido", quando o problema real
    // era um argumento de data inválido.
    const isDataValidaISO = (iso) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
        const [ano, mes, dia] = iso.split("-").map(Number);
        const d = new Date(Date.UTC(ano, mes - 1, dia));
        // Round-trip: se o JS "normalizou" (ex: dia 30 de fevereiro virou março),
        // os componentes não batem mais — detecta datas de calendário inválidas.
        return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
    };

    const dataInicioISO = parseISO(dataInicioRaw);
    const dataFimISO = parseISO(dataFimRaw);

    const saida = pegar("--saida");
    // Credenciais: --user/--pass (uso manual) > variáveis de ambiente (fora da
    // linha de comando, que é visível na lista de processos do SO) > padrão de
    // fábrica. Aceita as duas convenções: RELATORIO_FB_USER/RELATORIO_FB_PASS
    // (repassadas pelo servidor-relatorio.js) e FIREBIRD_USER/FIREBIRD_PASSWORD.
    const _envUsuario = String(process.env.RELATORIO_FB_USER || process.env.FIREBIRD_USER || "").trim();
    const _envSenha   = String(process.env.RELATORIO_FB_PASS || process.env.FIREBIRD_PASSWORD || "");
    const usuario = pegar("--user") || _envUsuario || "SYSDBA";
    const senha   = pegar("--pass") || _envSenha   || "masterkey";
    // Aviso de segurança: SYSDBA/masterkey são as credenciais de fábrica do
    // Firebird — se o banco de produção nunca teve a senha trocada, isso
    // conecta com privilégios de DBA completos. Só avisa quando é o caso e a
    // senha não veio do servidor (ele mesmo já registra esse aviso uma vez —
    // repetir a cada geração enchia o log).
    if (usuario.toUpperCase() === "SYSDBA" && senha === "masterkey" && !_envSenha) {
        console.warn("[AVISO] Usando credenciais padrão do Firebird (SYSDBA/masterkey). Se o banco de produção usa outras, defina fbUser/fbPass no config.json.");
    }
    const FIREBIRD_PORT = 3050; // porta padrão Firebird — única fonte da verdade

    if (!fdbRaw || !dataInicioISO || !dataFimISO || !saida) {
        console.log("Uso:\nnode gerar-relatorio-html.js --fdb 192.168.1.100:C:\\Banco.fdb --data 2026-03-01 --saida out.html");
        process.exit(1);
    }
    // Validação explícita de calendário — falha cedo e com mensagem clara,
    // em vez de deixar o erro se manifestar como timeout enganoso mais tarde.
    if (!isDataValidaISO(dataInicioISO) || !isDataValidaISO(dataFimISO)) {
        console.log("ERRO: data inválida. Use --data AAAA-MM-DD ou DD/MM/AAAA (ex: --data 2026-03-01 ou --data 01/03/2026).");
        console.log("  --data-inicio recebido: " + JSON.stringify(dataInicioRaw) + " -> interpretado como: " + JSON.stringify(dataInicioISO));
        console.log("  --data-fim    recebido: " + JSON.stringify(dataFimRaw)    + " -> interpretado como: " + JSON.stringify(dataFimISO));
        process.exit(1);
    }
    if (dataInicioISO > dataFimISO) {
        console.log("ERRO: --data-inicio (" + dataInicioISO + ") é posterior a --data-fim (" + dataFimISO + "). Inverta o intervalo.");
        process.exit(1);
    }

    // === LÊ CONFIG (proibidos + appName) ===
    // v3.51.1: as regras são as do servidor (_interpretarJson) e do _config-instalador.js. Com o config.json vazio, com erro ou em uso por
    // outro programa, vale a cópia config.json.bak; antes, o relatório saía com os valores padrão e mostrava os itens proibidos.
    // O aviso vai para o relatorio.log e nunca cita o conteúdo do arquivo, que guarda o PIN e a senha do banco.
    const pathConfig = require("node:path").join(__dirname, "config.json");
    const interpretarConfig = buf => {
        const texto = buf.toString(buf[0] === 0xFF && buf[1] === 0xFE ? "utf16le" : "utf8").replace(/^\uFEFF/, "").trim();
        let obj;
        try { obj = JSON.parse(texto); }
        catch (_) { obj = JSON.parse(texto.replace(/"(?:[^"\\]|\\.)*"|(:\s*)0+(\d)/g, (m, sep, dig) => sep === undefined ? m : sep + dig)); }
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("o conteúdo não é um objeto JSON");
        return obj;
    };
    const lerConfig = () => {
        const motivos = [];
        for (const arquivo of [pathConfig, pathConfig + ".bak"]) {
            let motivo = "";
            for (let i = 0; i < 3 && motivo !== "não encontrado"; i++) {
                if (i) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);   // antivírus e outros programas soltam o arquivo em instantes
                try {
                    const obj = interpretarConfig(fs.readFileSync(arquivo));
                    if (motivos.length) console.warn("[AVISO] config.json com problema (" + motivos[0] + ") — em uso a cópia config.json.bak.");
                    return obj;
                } catch (e) { motivo = e.code === "ENOENT" ? "não encontrado" : e.code ? "falha de leitura: " + e.code : "vazio ou com erro de formato"; }
            }
            motivos.push(motivo);
        }
        console.warn("[AVISO] config.json não pôde ser usado (" + motivos[0] + "; cópia config.json.bak: " + motivos[1] + ") — usando valores padrão.");
        return {};
    };
    let cfgProibidos             = [];
    let cfgAppName               = "Relatorios"; // default igual ao servidor — evita título "Relatório  YYYY-MM-DD" (espaço duplo) quando config.json não tem appName
    let cfgToastDuracao          = 5000;
    // Janela de correção de horário (min) — mesma chave e mesmos limites de
    // servidor-relatorio.js ("janelaCorrecaoHoraMin"); padrão 180 (3 horas).
    let cfgJanelaHoraMin         = 180;
    let cfgTeclasPersonalizadas  = [];
    // Limites de desconto por grupo de itens (v3.43.0): { padraoPct, grupos: [{ nome, maxPct }] }.
    // O servidor já grava o formato validado; aqui só se descarta o que estiver fora do formato.
    let cfgLimitesDesconto       = { padraoPct: null, grupos: [] };
    try {
        const c = lerConfig();
        if (Array.isArray(c.proibidos))            cfgProibidos    = c.proibidos;
        if (c.appName && String(c.appName).trim()) cfgAppName      = String(c.appName).trim();
        const _td = parseInt(c.toastDuration, 10); if (_td >= 500) cfgToastDuracao = _td;
        const _jh = parseInt(c.janelaCorrecaoHoraMin, 10); if (_jh >= 5 && _jh <= 720) cfgJanelaHoraMin = _jh;
        if (Array.isArray(c.teclasPersonalizadas)) cfgTeclasPersonalizadas = c.teclasPersonalizadas.filter(
            t => t && typeof t.tecla === "string" && (typeof t.comando === "string" || typeof t.acao === "string")
        );
        const _ld = c.limitesDesconto;
        if (_ld && typeof _ld === "object" && !Array.isArray(_ld)) {
            const _pct = v => { if (v === null || v === undefined || v === "") return null; const n = Number(String(v).replace(",", ".")); return (Number.isFinite(n) && n >= 0 && n <= 100) ? n : null; };
            cfgLimitesDesconto = {
                padraoPct: _pct(_ld.padraoPct),
                grupos: (Array.isArray(_ld.grupos) ? _ld.grupos : []).slice(0, 40).map(g => ({
                    nome: String(g && g.nome != null ? g.nome : "").trim().slice(0, 80),
                    maxPct: _pct(g && g.maxPct)
                })).filter(g => g.nome && g.maxPct !== null)
            };
        }
    } catch(e) {
        console.warn("[AVISO] config.json com valores inesperados (" + (e.message || e) + ") — usando valores padrão.");
    }

    // === LÓGICA DE IDENTIFICAÇÃO DE REDE DO FIREBIRD ===
    let host = "127.0.0.1";
    let dbPath = fdbRaw;
    const matchIP = fdbRaw.match(/^([0-9.]+|[a-zA-Z0-9_-]+):([a-zA-Z]:\\.*|\/.*)/);
    if (matchIP) {
        host = matchIP[1];
        dbPath = matchIP[2];
    }

    // ATENÇÃO — duplicação INTENCIONAL: esta função é logicamente idêntica a
    // `esc()` definida no lado cliente (dentro do template `html`, procure por
    // "const esc="). Não dá para compartilhar o código entre os dois porque
    // um roda em Node.js (montagem do relatório) e o outro no navegador
    // (dentro do HTML gerado) — são runtimes diferentes sem módulo compartilhado
    // neste formato de arquivo único. Se um dia mudar a lógica de escape aqui,
    // replique a mudança em `esc()` também.
    const escHtml = s => String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    // JSON seguro para embutir em <script>: escapa "<" (impede "</script>"
    // fechar o bloco) e U+2028/U+2029 (quebram literais em JS antigo).
    // Fonte única — usada para os dados do relatório e para as teclas de atalho.
    const _jsonParaScript = v => JSON.stringify(v === undefined ? null : v)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");

    // Partes fixas do relatório (CSS e HTML), guardadas na pasta "relatorio" ao lado deste arquivo
    // (estilo.css e pagina.html). Só mudam de lugar: o que sai no navegador é o mesmo de antes.
    // No pagina.html, cada {{NOME}} é trocado pelo valor de mesmo nome em "valores" (e {{ESTILO}}
    // pelo estilo.css) em uma só passada, de modo que um valor que contenha chaves duplas nunca é
    // lido como marcador. Marcador sem valor, ou valor sem marcador, interrompe a geração com uma
    // mensagem clara, em vez de entregar uma página incompleta.
    const PASTA_RELATORIO = require("node:path").join(__dirname, "relatorio");
    const lerParteRelatorio = nome => {
        let texto;
        try { texto = fs.readFileSync(require("node:path").join(PASTA_RELATORIO, nome), "utf8"); }
        catch (e) {
            throw new Error("Não foi possível ler \"relatorio/" + nome + "\" (" + e.message + "). A pasta \"relatorio\" precisa ficar ao lado do gerar-relatorio-html.js.");
        }
        // Retira o BOM e o cabeçalho de versão (primeiro comentário, quando traz @version): não fazem parte da página.
        texto = texto.replace(/^\uFEFF/, "");
        const cab = texto.match(/^(\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)\r?\n/);
        return cab && cab[1].includes("@version") ? texto.slice(cab[0].length) : texto;
    };
    // "formato" diz como o marcador se escreve: {{NOME}} no HTML e __GERADOR_NOME__ nos scripts (nome válido em JavaScript).
    const trocarMarcadores = (texto, partes, rotulo, formato) => {
        const usados = new Set();
        const regex = formato === "js" ? /\b__GERADOR_([A-Z0-9_]+?)__\b/g : /\{\{([A-Z0-9_]+)\}\}/g;
        const escrito = nome => formato === "js" ? "__GERADOR_" + nome + "__" : "{{" + nome + "}}";
        const pronto = texto.replace(regex, (m, nome) => {
            if (!Object.prototype.hasOwnProperty.call(partes, nome) || partes[nome] === undefined) {
                throw new Error("O marcador " + escrito(nome) + " de " + rotulo + " não tem valor no gerador.");
            }
            usados.add(nome);
            return String(partes[nome]);
        });
        const sobrando = Object.keys(partes).filter(k => !usados.has(k));
        if (sobrando.length) throw new Error(rotulo + " não usa o(s) marcador(es): " + sobrando.map(escrito).join(", ") + ".");
        return pronto;
    };
    const montarPaginaFixa = valores =>
        trocarMarcadores(lerParteRelatorio("pagina.html"), Object.assign({ ESTILO: lerParteRelatorio("estilo.css") }, valores), "relatorio/pagina.html", "html");
    // Script do navegador: os arquivos NN-nome.js de relatorio/script, em ordem de nome, são juntados em um só
    // (a ordem é a da execução na página; o servidor usa a mesma regra para ler os trechos da busca).
    const montarScriptCliente = valores => {
        let nomes;
        try { nomes = fs.readdirSync(require("node:path").join(PASTA_RELATORIO, "script")).filter(n => /^\d{2}-[a-z0-9-]+\.js$/.test(n)).sort(); }
        catch (e) { throw new Error("Não foi possível listar \"relatorio/script\" (" + e.message + "). A pasta \"relatorio\" precisa ficar ao lado do gerar-relatorio-html.js."); }
        if (!nomes.length) throw new Error("A pasta \"relatorio/script\" não tem nenhum arquivo NN-nome.js do script do relatório.");
        return trocarMarcadores(nomes.map(n => lerParteRelatorio("script/" + n)).join(""), valores, "relatorio/script", "js");
    };

    // Texto vindo do banco como bytes crus (CHARACTER SET OCTETS — ver _txt): o
    // PDV grava nomes em colunas sem charset (NONE) com bytes Windows-1252;
    // pedidos como texto, o "í" chegava trocado pelo caractere de substituição U+FFFD. UTF-8
    // válido é usado como está (coluna declarada UTF8); senão, Windows-1252.
    // Node sem ICU completo não tem windows-1252: cai em latin1 (mesmos acentos).
    const _decUtf8Estrito = (() => { try { return new TextDecoder("utf-8", { fatal: true }); } catch (_) { return null; } })();
    const _decWin1252 = (() => { try { return new TextDecoder("windows-1252"); } catch (_) { return null; } })();
    const decoder = {
        decode(buf) {
            if (_decUtf8Estrito) { try { return _decUtf8Estrito.decode(buf); } catch (_) { /* não é UTF-8 */ } }
            if (_decWin1252) { try { return _decWin1252.decode(buf); } catch (_) { /* segue */ } }
            return Buffer.from(buf).toString("latin1");
        }
    };

    // Limpeza em "melhor esforço" (detach de conexão, remoção de arquivo temporário):
    // usada SÓ onde uma falha secundária não pode mascarar o erro principal que já
    // está sendo reportado ao operador. Nomear o padrão evita catch vazio espalhado
    // e deixa a intenção explícita em cada ponto de uso.
    const tentarSilencioso = (fn) => { try { return fn(); } catch (_) { return undefined; } };

    // Soma de valores monetários em ponto flutuante acumula resíduo (ex.:
    // 444.28999999999996). Arredonda para centavos antes de gravar no JSON.
    const arredondarCentavos = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

    // Nomes de coluna descobertos no schema (rdb$relation_fields) são interpolados
    // em SQL. Não são entrada do usuário, mas aceitar só identificadores simples
    // não-quotados é defesa em profundidade: um nome exótico é descartado em vez
    // de virar fragmento de SQL.
    const IDENTIFICADOR_SQL_SEGURO = /^[A-Z_][A-Z0-9_$]*$/;

    // <AUTOTESTE-INICIO>
    // ── AUTO-TESTE (v3.1.0) ──────────────────────────────────────────────────────
    // Roda a CADA geração, sem ação do usuário, sobre o resultado final já montado, e só
    // se manifesta quando acha algo (log + caixa de mensagem no relatório). Nunca derruba
    // a geração: qualquer exceção interna vira o achado AUTOTESTE_FALHOU.
    // Transforma em verificação permanente os defeitos já vistos neste sistema: total que
    // não fecha, venda contada duas vezes, NF-e que some, leitura do banco que falha em
    // silêncio. Bloco autônomo (sem dependência externa) para poder ser testado isolado.
    const executarAutoTeste = (ctx) => {
        const TOLERANCIA_CENTAVO = 0.005;
        const achados = [];
        let verificacoes = 0;
        const alertar = (nivel, codigo, msg) => { achados.push({ nivel, codigo, msg }); };
        const verificar = (ok, nivel, codigo, msg) => { verificacoes++; if (!ok) alertar(nivel, codigo, msg); };
        const reais = (v) => "R$ " + Number(v || 0).toFixed(2).replace(".", ",");
        const semZeros = (n) => String(n == null ? "" : n).trim().replace(/^0+/, "");
        const lista = (itens, max) => itens.slice(0, max).join(", ") + (itens.length > max ? " e mais " + (itens.length - max) : "");
        const minutos = (h) => {
            const m = String(h || "").trim().match(/^(\d{1,2}):(\d{2})/);
            return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
        };
        // Vendedores diferentes = vendas diferentes (v3.8.2). Só vale quando os DOIS
        // são conhecidos: vazio, "?" e rótulos como "(aguardando autorização)" — a
        // NFC-e convertida chega sem vendedor até a SEFAZ autorizar — não descartam.
        const vendedoresDiferentes = (a, b) => {
            const norm = (v) => String(v == null ? "" : v).trim().toUpperCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
            const x = norm(a), y = norm(b);
            const conhecido = (v) => v !== "" && v !== "?" && !v.startsWith("(");
            return conhecido(x) && conhecido(y) && x !== y;
        };
        // Itens dos DOIS lados e nenhum em comum = vendas diferentes (v3.8.3) — mesma
        // regra da reconciliação final do gerador (descrição normalizada, 20 caracteres).
        const itensIncompativeis = (a, b) => {
            const descs = (l) => new Set((Array.isArray(l && l.itensDetalhe) ? l.itensDetalhe : [])
                .filter((it) => it && !(Number.isFinite(Number(it.total)) && it.total !== null && Number(it.total) < 0))
                .map((it) => String(it.desc || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                    .toUpperCase().replace(/\s+/g, " ").trim().slice(0, 20))
                .filter((d) => d && !/\b(DESCONTO|ACRESCIMO)\b/.test(d)));
            const x = descs(a), y = descs(b);
            if (x.size === 0 || y.size === 0) return false;
            for (const d of x) if (y.has(d)) return false;
            return true;
        };

        const linhas = Array.isArray(ctx.linhas) ? ctx.linhas : [];
        const totais = ctx.totais || {};
        const totaisDia = ctx.totaisDia || {};
        const porVendedor = Array.isArray(ctx.vendTotaisDia) ? ctx.vendTotaisDia : [];
        const dup = ctx.duplicatas || {};
        const falhasLeitura = Array.isArray(ctx.falhasLeitura) ? ctx.falhasLeitura : [];
        const semGrupo = ctx.semGrupo || { itens: 0, semGrupo: 0, motivo: "" };
        const nfeRejeitadas = Array.isArray(ctx.nfeRejeitadas) ? ctx.nfeRejeitadas : [];
        const dedupAmbiguos = Array.isArray(ctx.dedupAmbiguos) ? ctx.dedupAmbiguos : [];
        const dedupFundidas = Array.isArray(ctx.dedupFundidas) ? ctx.dedupFundidas : [];
        const toleranciaMin = Number.isFinite(ctx.toleranciaMinutos) ? ctx.toleranciaMinutos : 20;

        try {
            // 1) Leitura do banco: falha aqui é silenciosa na geração (o relatório sai, só que incompleto).
            verificacoes++;
            for (const f of falhasLeitura) {
                alertar("critico", "LEITURA_FALHOU", "Falha ao ler " + f.fonte + " (" + f.detalhe + "): parte das vendas pode estar faltando e o total do dia pode estar abaixo do real.");
            }

            // 1b) Itens sem grupo de produto: o controle de desconto por grupo não os alcança.
            verificar(!(semGrupo.semGrupo > 0), "aviso", "ITENS_SEM_GRUPO",
                semGrupo.semGrupo + " de " + semGrupo.itens + " item(ns) sem grupo de produto" + (semGrupo.motivo ? " (" + semGrupo.motivo + ")" : "") + ": o limite por grupo não os alcança (valem só os demais itens, se houver limite para eles).");

            // 2) Valores e totais que precisam fechar.
            const invalidas = linhas.filter((l) => !Number.isFinite(Number(l.total)) || Number(l.total) <= 0);
            verificar(invalidas.length === 0, "critico", "VALOR_INVALIDO",
                invalidas.length + " venda(s) com valor inválido ou zerado: " + lista(invalidas.map((l) => l.tipo + " " + l.numero), 5) + ".");
            const soma = linhas.reduce((a, l) => a + (Number(l.total) || 0), 0);
            verificar(Math.abs(Number(totais.total || 0) - soma) <= TOLERANCIA_CENTAVO, "critico", "TOTAL_DIA_DIVERGE",
                "O total do dia (" + reais(totais.total) + ") não bate com a soma das vendas listadas (" + reais(soma) + ").");
            verificar(Number(totais.qtd) === linhas.length, "critico", "QTD_DIVERGE",
                "A quantidade de vendas (" + totais.qtd + ") não bate com as linhas listadas (" + linhas.length + ").");
            if (totaisDia.ok) {
                const porTipo = Number(totaisDia.gerencial || 0) + Number(totaisDia.nfce || 0) + Number(totaisDia.nfe || 0);
                verificar(Math.abs(porTipo - soma) <= TOLERANCIA_CENTAVO, "critico", "TOTAL_TIPO_DIVERGE",
                    "Gerencial + NFC-e + NF-e (" + reais(porTipo) + ") não bate com a soma das vendas (" + reais(soma) + ").");
                const qtdTipos = Number(totaisDia.qtd_gerencial || 0) + Number(totaisDia.qtd_nfce || 0) + Number(totaisDia.qtd_nfe || 0);
                verificar(qtdTipos === linhas.length, "critico", "QTD_TIPO_DIVERGE",
                    "A contagem por tipo (" + qtdTipos + ") não bate com as linhas listadas (" + linhas.length + ").");
            }
            const somaVendedores = porVendedor.reduce((a, v) => a + (Number(v.geral) || 0), 0);
            verificar(Math.abs(somaVendedores - soma) <= TOLERANCIA_CENTAVO, "critico", "TOTAL_VENDEDOR_DIVERGE",
                "A soma por vendedor (" + reais(somaVendedores) + ") não bate com a soma das vendas (" + reais(soma) + ").");
            // Exato de propósito: 444.28999999999996 difere de 444.29 por ~4e-14, então qualquer
            // tolerância "folgada" deixaria passar justamente o resíduo que se quer pegar.
            const totalDia = Number(totais.total || 0);
            verificar(totalDia === Math.round(totalDia * 100) / 100, "aviso", "RESIDUO_FLUTUANTE",
                "O total do dia tem resíduo de ponto flutuante (" + totais.total + ").");

            // 3) Duplicidade: a mesma venda contada duas vezes.
            const vistos = new Set();
            const repetidos = [];
            for (const l of linhas) {
                const chave = l.tipo + "|" + semZeros(l.numero) + "|" + (l._dtKey || "");
                if (vistos.has(chave)) repetidos.push(l.tipo + " " + l.numero); else vistos.add(chave);
            }
            verificar(repetidos.length === 0, "critico", "DOCUMENTO_REPETIDO",
                "Documento listado mais de uma vez: " + lista(repetidos, 5) + ".");

            const suprimidas = new Set([].concat(dup.confirmadas || [], dup.provaveis || [])
                .map((d) => semZeros(d.gerencial)).filter(Boolean));
            const fantasmas = linhas.filter((l) => l.tipo === "recebimento" && suprimidas.has(semZeros(l.numero)));
            verificar(fantasmas.length === 0, "critico", "RECEBIMENTO_FANTASMA",
                "Gerencial já convertida voltou como recebimento e está sendo contada em dobro: " + lista(fantasmas.map((l) => l.numero + " (" + reais(l.total) + ")"), 5) + ".");
            const reaparecidas = linhas.filter((l) => l.tipo === "gerencial" && suprimidas.has(semZeros(l.numero)));
            verificar(reaparecidas.length === 0, "critico", "GERENCIAL_SUPRIMIDA_NA_LISTA",
                "Gerencial marcada como convertida continua na lista: " + lista(reaparecidas.map((l) => l.numero), 5) + ".");

            // Gerencial e NFC-e/NF-e de mesmo valor, emitida logo depois, que a reconciliação não ligou.
            const docsFiscais = linhas.filter((l) => l.tipo === "nfc-e" || l.tipo === "nf-e");
            const usados = new Set();
            const pares = [];
            for (const g of linhas.filter((l) => l.tipo === "gerencial")) {
                const gm = minutos(g.hora);
                if (gm === null) continue;
                for (let i = 0; i < docsFiscais.length; i++) {
                    const d = docsFiscais[i];
                    const dm = minutos(d.hora);
                    if (d.temGerencial || usados.has(i) || dm === null || d._dtKey !== g._dtKey) continue;
                    if (Math.abs(Number(d.total) - Number(g.total)) > 0.01 || dm - gm < 0 || dm - gm > toleranciaMin) continue;
                    if (vendedoresDiferentes(g.vendedor, d.vendedor)) continue; // ex.: VENDEDOR A × VENDEDOR B — vendas distintas
                    if (itensIncompativeis(g, d)) continue; // itens sem nada em comum — vendas distintas
                    usados.add(i);
                    pares.push("gerencial " + g.numero + " × " + d.tipo + " " + d.numero + " (" + reais(g.total) + ")");
                    break;
                }
            }
            verificar(pares.length === 0, "aviso", "POSSIVEL_DUPLICIDADE",
                pares.length + " possível(is) duplicidade(s) Gerencial × NFC-e/NF-e (mesmo valor, até " + toleranciaMin + " min depois): " + lista(pares, 4) + ". Confira se a gerencial já foi convertida.");

            verificar(dedupAmbiguos.length === 0, "info", "NFE_MESMO_VALOR",
                dedupAmbiguos.length + " grupo(s) de NF-e com mesmo valor e data mantidos separados (" + lista(dedupAmbiguos.map((g) => g.join(" / ")), 3) + "): confira se alguma é duplicada.");

            verificar(dedupFundidas.length === 0, "info", "NFE_FUNDIDA",
                dedupFundidas.length + " NF-e fundida(s) por virem das duas tabelas com números diferentes (" + lista(dedupFundidas.map((f) => f.de + " → " + f.para + " " + reais(f.total)), 3) + ").");

            // 4) Situação fiscal que o operador precisa saber.
            verificar(nfeRejeitadas.length === 0, "aviso", "NFE_REJEITADA",
                nfeRejeitadas.length + " NF-e rejeitada(s) pela SEFAZ fora do relatório: " + lista(nfeRejeitadas.map((r) => r.numero + " (" + reais(r.total) + ")"), 4) + ". Reemita ou confira a venda.");
        } catch (erroInterno) {
            alertar("aviso", "AUTOTESTE_FALHOU", "O auto-teste não conseguiu terminar: " + String((erroInterno && erroInterno.message) || erroInterno));
        }
        return { verificacoes, achados };
    };
    // <AUTOTESTE-FIM>

    // Registra o resultado no log SÓ quando muda (uma geração acontece a cada venda nova;
    // repetir o mesmo alerta em cada uma empurraria o que importa para fora do relatorio.log).
    // O estado fica num arquivo ao lado do script; falha de leitura/gravação é tolerada —
    // o pior caso é repetir uma linha de log.
    const registrarAutoTeste = (resultado, opcoes) => {
        const MAX_CHAVES_ESTADO = 30;
        const arquivoEstado = require("node:path").join(__dirname, "autoteste-estado.json");
        const alertas = resultado.achados.filter((a) => a.nivel !== "info");
        const assinatura = alertas.map((a) => a.codigo + ":" + a.msg).join("|");
        const estado = Object.create(null);
        tentarSilencioso(() => {
            const bruto = JSON.parse(fs.readFileSync(arquivoEstado, "utf8").replace(/^\uFEFF/, ""));
            if (bruto && typeof bruto === "object") {
                for (const [k, v] of Object.entries(bruto)) if (typeof v === "string") estado[k] = v;
            }
        });
        const anterior = estado[opcoes.chave];
        const mudou = anterior === undefined ? assinatura !== "" : anterior !== assinatura;
        if (mudou) {
            if (alertas.length) {
                for (const a of alertas) console.log("AUTOTESTE [" + a.nivel.toUpperCase() + "] " + a.codigo + ": " + a.msg);
            } else {
                console.log("AUTOTESTE: normalizado — nenhum alerta (" + resultado.verificacoes + " verificações).");
            }
            delete estado[opcoes.chave];
            estado[opcoes.chave] = assinatura;
            const chaves = Object.keys(estado);
            for (const k of chaves.slice(0, Math.max(0, chaves.length - MAX_CHAVES_ESTADO))) delete estado[k];
            const tmp = arquivoEstado + ".tmp";
            tentarSilencioso(() => {
                fs.writeFileSync(tmp, JSON.stringify(estado, null, 2), "utf8");
                fs.renameSync(tmp, arquivoEstado);
            });
        } else if (opcoes.debug) {
            console.log("AUTOTESTE: " + resultado.verificacoes + " verificações, " + alertas.length + " alerta(s) (sem mudança desde a última geração).");
        }
        if (opcoes.debug) {
            for (const a of resultado.achados.filter((x) => x.nivel === "info")) console.log("AUTOTESTE [INFO] " + a.codigo + ": " + a.msg);
        }
    };

    // Número de NF-e para exibição: NUMERONF de 12 dígitos = 9 do número + 3 da série.
    const numeroNfeParaExibir = (bruto) => {
        const raw = String(bruto || "").trim();
        if (/^\d{12}$/.test(raw)) {
            const n = parseInt(raw.substring(0, 9), 10);
            return isNaN(n) ? raw : String(n).padStart(6, "0");
        }
        const semZero = raw.replace(/^0+/, "");
        return semZero ? semZero.padStart(6, "0") : raw;
    };

    // Converte campo de data do Firebird (pode chegar como Date JS ou string) para ISO YYYY-MM-DD.
    // node-firebird retorna campos DATE como objetos Date cujo .toString() é "Wed Apr 08 2026…",
    // quebrando o teste /^\d{4}-\d{2}-\d{2}$/. Usando getUTC* evitamos shift de fuso horário.
    // _pad2: helper único — elimina 5 redefinições de `const p = n => ...`
    const _pad2 = n => String(n).padStart(2, "0");

    const toISO = (val) => {
        if (!val) return "";
        if (val instanceof Date) {
            return `${val.getUTCFullYear()}-${_pad2(val.getUTCMonth()+1)}-${_pad2(val.getUTCDate())}`;
        }
        const s = String(val).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;                     // já ISO
        if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.substring(0, 10);    // ISO com hora
        const d = new Date(s);                                             // fallback: parsear
        if (!isNaN(d.getTime())) {
            return `${d.getUTCFullYear()}-${_pad2(d.getUTCMonth()+1)}-${_pad2(d.getUTCDate())}`;
        }
        return s.substring(0, 10);
    };


    // Escalona timeouts conforme o intervalo solicitado — períodos grandes (ex: 1/4–15/4)
    // precisam de muito mais tempo para ALTERACA/PAGAMENT/ITENS001 com centenas de registros.
    // Fórmula: 60s por dia (global) / 45s por dia (query), mínimo 90s/80s, máximo 15min/10min.
    const _diasIntervalo = Math.max(1, Math.round(
        (new Date(dataFimISO).getTime() - new Date(dataInicioISO).getTime()) / 86400000
    ) + 1);
    // CONTRATO: aceita --timeout do servidor para sincronizar o tempo máximo de
    // execução deste processo filho. Se não fornecido, calcula pelo intervalo de
    // datas (comportamento anterior). Garante que o filho nunca exceda o timeout
    // configurado no servidor (com margem de 5s para o filho reportar erro antes).
    const _timeoutCli   = parseInt(pegar("--timeout") || "0", 10);
    const _tGlobalCalc   = Math.min(Math.max(90000, _diasIntervalo * 60000), 900000);
    const _tGlobal = (_timeoutCli >= 30000) ? Math.min(_timeoutCli - 5000, _tGlobalCalc) : _tGlobalCalc;
    const _tQuery  = Math.min(Math.max(80000, _diasIntervalo * 45000), Math.round(_tGlobal * 0.85));

    // Timeout global
    const _globalTimeout = setTimeout(() => {
        const minutos = Math.round(_tGlobal / 60000);
        console.log(`\nERRO: Tempo limite excedido (${minutos} min). O banco de dados nao respondeu.`);
        console.log("Verifique se o Firebird esta rodando em " + host + ":" + FIREBIRD_PORT + " e se o arquivo FDB existe:");
        console.log("  " + dbPath);
        process.exit(1);
    }, _tGlobal);
    _globalTimeout.unref(); // nao impede o processo de terminar normalmente se tudo der certo

	// Transação explícita SOMENTE LEITURA, READ COMMITTED com rec_version e sem
	// espera (ver _somenteLeitura, no topo): o relatório nunca escreve no banco e
	// nunca fica esperando transações abertas do PDV. (Antes passava
	// ISOLATION_READ_UNCOMMITTED, que no node-firebird 1.x abre transação de
	// ESCRITA com espera — o oposto do que este comentário prometia.)
	// Aceita timeoutMs opcional — usado para escalonar por intervalo de datas.
	// Campo de texto exibido na tela, pedido como BYTES (OCTETS): o driver devolve
	// Buffer em qualquer versão (1.x/2.x) e "decoder" acima escolhe a codificação.
	// Pedido como texto, uma coluna NONE com "í" Windows-1252 chega já estragada.
	// Cast DIRETO para OCTETS (cabe até 4 bytes/char): um cast intermediário para
	// varchar sem charset faz o Firebird 3 recusar coluna NONE ("Malformed string").
	// Testado com node-firebird 1.1.9, 2.0.0 e 2.18.2 e colunas NONE/UTF8/WIN1252.
	const _txt = (expr, tam) => `cast(${expr} as varchar(${tam * 4}) character set octets)`;
	// Firebird que recusar a conversão para OCTETS: a consulta é refeita sem ela
	// (comportamento anterior) e as próximas já saem sem — nunca derruba a geração.
	const _RE_OCTETS = / character set octets/gi;
	const _RE_ERRO_OCTETS = /octets|transliterat|character set|charset|malformed|conversion|truncation|arithmetic/i;
	let _octetsRecusado = false;
	const query = (db, sql, params, timeoutMs) => {
		const _temOctets = typeof sql === "string" && _RE_OCTETS.test(sql);
		_RE_OCTETS.lastIndex = 0;
		if (_temOctets && _octetsRecusado) sql = sql.replace(_RE_OCTETS, "");
		return _queryBase(db, sql, params, timeoutMs).then((r) => {
			if (!r.e || !_temOctets || _octetsRecusado || !_RE_ERRO_OCTETS.test(String(r.e.message || r.e))) return r;
			_octetsRecusado = true;
			console.log("AVISO TEXTO: o banco recusou ler texto como bytes (" + String(r.e.message || r.e).slice(0, 160) + ") — seguindo com a leitura antiga (acentos podem sair errados).");
			return _queryBase(db, sql.replace(_RE_OCTETS, ""), params, timeoutMs);
		});
	};
	const _queryBase = (db, sql, params, timeoutMs) => new Promise((resolve, reject) => {
		const _qt = setTimeout(() => {
			const seg = Math.round((timeoutMs || _tQuery) / 1000);
			reject(new Error(`Timeout na query apos ${seg}s. Conexao pode estar travada.`));
		}, timeoutMs || _tQuery);
		db.transaction(null, (errTx, tx) => {
			if (errTx) {
				clearTimeout(_qt);
				return resolve({ e: errTx, rows: [] });
			}
			tx.query(sql, params || [], (e, rows) => {
				clearTimeout(_qt);
				tx.rollback(() => {}); // leitura pura: rollback libera sem overhead de commit
				if (rows) {
					for (let i = 0; i < rows.length; i++) {
						for (const key of Object.keys(rows[i])) {
							if (Buffer.isBuffer(rows[i][key])) {
								rows[i][key] = decoder.decode(rows[i][key]);
							}
						}
					}
				}
				resolve({ e, rows: rows || [] });
			});
		});
	});
	
	const parseBR = (iso, raw) => {
		let m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
		if (m) return `${m[3]}/${m[2]}/${m[1]}`;
		m = String(raw || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
		if (m) return `${m[1]}/${m[2]}/${m[3]}`;
		return String(raw || iso || "");
	};
	
	const dataInicioBR = parseBR(dataInicioISO, dataInicioRaw);
	const dataFimBR = parseBR(dataFimISO, dataFimRaw);
	const dataBR = dataInicioISO === dataFimISO ? dataInicioBR : `${dataInicioBR} até ${dataFimBR}`;

	const _agora         = new Date();
	const horaGeradaBR   = `${_pad2(_agora.getHours())}:${_pad2(_agora.getMinutes())}`;
	const _hojeISO       = `${_agora.getFullYear()}-${_pad2(_agora.getMonth()+1)}-${_pad2(_agora.getDate())}`;
	const diaMesGeradaBR = `${_pad2(_agora.getDate())}/${_pad2(_agora.getMonth()+1)}`;
	const ano2           = String(_agora.getFullYear()).slice(-2);

	const TOLERANCIA_RELOGIO_MIN = 3;    // ate 3 min atrasado -> aceita como esta (OK)
	// REGRA DE HORA FIXA (v2.7.5) — alinhada com servidor-relatorio.js v2.7.7 e
	// com a regra descrita pelo usuário:
	//   hora acima da atual (futuro)      -> corrige para a hora atual
	//   ate 3 min atras                    -> aceita como esta (marca OK)
	//   entre 3 min e a janela atras       -> corrige para a hora atual
	//   mais antigo que a janela           -> ignora (fora da janela)
	// A janela é configurável (v3.3.0): "janelaCorrecaoHoraMin" no config.json,
	// padrão 180 min (3 horas) — antes era fixa em 1 hora.
	// Antes eram 1,5 min de tolerancia e 18 min de janela, valores que nao
	// batiam nem com a regra pedida nem com a janela usada pelo servidor.
	const MAXIMO_ATRASO_MIN      = cfgJanelaHoraMin; // janela: mais antigo que isso -> ignora
	// LINHA DE BASE (v3.7.0): o servidor passa --linha-de-base na 1ª geração do dia
	// após ligar, reconectar ou trocar de banco. Nela, venda de hoje que ainda não
	// está no cache é só REGISTRADA como está (OK) — não dá para saber se a hora
	// dela estava errada quando chegou. Só hora no futuro continua corrigida.
	// Sem isso, ligar o servidor no meio do dia "corrigia" para a hora atual
	// todas as vendas legítimas das últimas horas. A correção é só na tela:
	// nada é gravado no banco (ver _somenteLeitura).
	const _LINHA_DE_BASE = args.includes("--linha-de-base");
	// Correções feitas nesta geração — o servidor mostra o aviso na tela.
	const _correcoesHora = [];

	// ── CACHE DE HORAS DO PDV ─────────────────────────────────────────────────
	// Quando uma venda de hoje tem hora futura (relógio do PDV adiantado), capamos
	// à hora atual. O problema: a cada atualização do relatório a hora avança,
	// fazendo a venda flutuar para o topo da lista. Para evitar isso, persistimos
	// a PRIMEIRA hora capada em um arquivo JSON — todas as execuções seguintes
	// reutilizam essa hora fixada, mantendo a venda em posição estável.
	// Entradas de dias anteriores são descartadas automaticamente na gravação.
	//
	// FORMATO FIX (ajuste solicitado — ordenação + bug de gerenciais ignorados):
	// o valor era antes uma STRING solta ("OK" ou "HH:MM"). servidor-relatorio.js
	// (correção de gerencial via poll) gravava a marca de tolerância como "ok"
	// minúsculo, enquanto esta comparação abaixo (`_cached === "OK"`) exigia
	// maiúsculo exato — toda venda gerencial marcada como "tolerável" pelo
	// servidor era lida aqui como se "ok" fosse a PRÓPRIA HORA da venda,
	// corrompendo a hora exibida e efetivamente perdendo a correção daquela
	// venda dali em diante (o sintoma relatado: "gerenciais ignorados").
	// Também não havia como ordenar o arquivo por tipo (nfc-e antes de
	// gerencial) sem essa informação. Agora o valor é {tipo, hora}, e
	// _ordenarHoraCache() (chamada sempre antes de salvar) reordena as
	// chaves do objeto nessa ordem — nfc-e, nf-e, gerencial, ascendente por
	// hora dentro de cada grupo — refletida diretamente no arquivo em disco.
	// Compatibilidade: entradas antigas (string solta) continuam sendo lidas
	// corretamente por _normalizarEntradaHoraCache; não é necessário migrar
	// o arquivo manualmente. ESPELHA servidor-relatorio.js (procure por
	// "HORA_CACHE_OK" lá) — duplicado de propósito, um processo de longa
	// duração e um subprocesso descartável não compartilham módulo.
	const HORA_CACHE_OK = "OK";
	const _normalizarEntradaHoraCache = (bruto) => {
		if (bruto && typeof bruto === "object" && !Array.isArray(bruto)) {
			const horaObj = String(bruto.hora == null ? "" : bruto.hora).trim();
			return {
				tipo: String(bruto.tipo || "desconhecido"),
				hora: horaObj.toUpperCase() === HORA_CACHE_OK ? HORA_CACHE_OK : horaObj
			};
		}
		const s = String(bruto == null ? "" : bruto).trim();
		return { tipo: "desconhecido", hora: s.toUpperCase() === HORA_CACHE_OK ? HORA_CACHE_OK : s };
	};
	// Ordem pedida (v2.6.5): gerencial primeiro, depois nfc-e, por último nf-e.
	const _HORA_CACHE_TIPO_RANK = { gerencial: 0, nfce: 1, nfe: 2 };
	// Extrai o número do documento a partir da chave "YYYY-MM-DD|numero".
	// Retorna null se não conseguir parsear como inteiro (chave em formato
	// inesperado) — nesse caso o desempate final por string cuida do resto.
	const _numeroDaChaveHoraCache = (chave) => {
		const partes = String(chave).split("|");
		const n = parseInt(partes.length > 1 ? partes[1] : chave, 10);
		return isNaN(n) ? null : n;
	};
	const _ordenarHoraCache = (cacheObj) => {
		const chaves = Object.keys(cacheObj);
		chaves.sort((a, b) => {
			const ea = _normalizarEntradaHoraCache(cacheObj[a]);
			const eb = _normalizarEntradaHoraCache(cacheObj[b]);
			const ra = _HORA_CACHE_TIPO_RANK.hasOwnProperty(ea.tipo) ? _HORA_CACHE_TIPO_RANK[ea.tipo] : 99;
			const rb = _HORA_CACHE_TIPO_RANK.hasOwnProperty(eb.tipo) ? _HORA_CACHE_TIPO_RANK[eb.tipo] : 99;
			if (ra !== rb) return ra - rb;
			// AJUSTE (v2.6.5): dentro do mesmo tipo, ordem DECRESCENTE por número
			// do documento (do maior para o menor) — o mais recente primeiro, já
			// que o número é sequencial por natureza.
			const na = _numeroDaChaveHoraCache(a);
			const nb = _numeroDaChaveHoraCache(b);
			if (na !== null && nb !== null && na !== nb) return nb - na;
			return a < b ? 1 : (a > b ? -1 : 0); // desempate final determinístico (também decrescente)
		});
		const ordenado = Object.create(null);
		chaves.forEach((k) => { ordenado[k] = cacheObj[k]; });
		return ordenado;
	};

	const _horaCacheFile = require("node:path").join(__dirname, "hora-fixada-cache.json");
	// Object.create(null): sem protótipo — imune a prototype pollution
	let _horaCache = Object.create(null);
	try {
		const _rawHC = fs.readFileSync(_horaCacheFile, "utf8").replace(/^\uFEFF/, "");
		const _parsedHC = JSON.parse(_rawHC);
		// Mantém somente entradas de hoje — purga dias anteriores.
		// FORMATO FIX: aceita tanto string solta (formato antigo) quanto
		// {tipo,hora} (formato novo) — a checagem anterior (`typeof val ===
		// "string"`) descartava silenciosamente qualquer entrada gravada no
		// formato novo por servidor-relatorio.js, tornando aquelas correções
		// de gerencial invisíveis para este processo.
		if (_parsedHC && typeof _parsedHC === "object") {
			for (const [k, val] of Object.entries(_parsedHC)) {
				if (typeof k === "string" && k.startsWith(_hojeISO + "|") && (typeof val === "string" || (val && typeof val === "object"))) {
					_horaCache[k] = val;
				}
			}
		}
	} catch(e) {
		// ENOENT (arquivo ainda não existe) é o caso normal na primeira execução
		// do dia — não merece aviso. Qualquer outro erro (JSON corrompido,
		// permissão negada etc.) é silenciosamente ignorado no fluxo (o cache
		// é só uma otimização, não é crítico), mas o operador merece saber que
		// o cache de hora fixada não pôde ser lido, para investigar se as
		// vendas do dia começarem a "flutuar" de posição a cada atualização.
		if (e && e.code !== "ENOENT") {
			console.warn("[AVISO] hora-fixada-cache.json não pôde ser lido (" + (e.message || e) + ") — cache de hora fixada será reconstruído do zero.");
		}
	}
	// Chaves criadas/alteradas NESTA execução — só elas são gravadas no fim
	// (ver a mescla com o disco antes da gravação).
	const _horaChavesAlteradas = new Set();
	// Situação de cada venda do dia (ver "SITUAÇÃO NO hora-fixada-cache.json"):
	// chave -> null (ativa) | {situacao: "cancelada"|"convertida", convertidaEm?}.
	const _horaSituacoes = new Map();
	const _definirHoraCache = (chave, valor) => {
		_horaCache[chave] = valor;
		_horaChavesAlteradas.add(chave);
	};
	// ──────────────────────────────────────────────────────────────────────────

	let _dbRef = null;
	process.on("unhandledRejection", (reason) => {
		clearTimeout(_globalTimeout);
		console.log("\nERRO inesperado: " + String((reason && reason.message) || reason));
		tentarSilencioso(() => { if (_dbRef) { _dbRef.detach(); _dbRef = null; } });
		process.exit(1);
	});

	const rodar = async () => {
		const opts = {
			host: host,
			port: FIREBIRD_PORT,
			database: dbPath,
			user: usuario,
			password: senha,
			role: null,
			pageSize: 4096,
			charset: "UTF8",
			// READ COMMITTED: lê dados confirmados no momento da query, sem
			// montar snapshot — essencial para não travar ao consultar dados
			// do dia atual enquanto o PDV está gravando ativamente.
			isolation: Firebird.ISOLATION_READ_COMMITTED
		};
		

			// ── runConn: abre conexão Firebird, executa asyncFn, fecha. ─────────────────
			// Nunca rejeita: resolve com { e, rows:[] } em qualquer erro — erros críticos
			// checados após Promise.all. Timeout de 10s no attach previne que uma conexão
			// travada segure o Promise.all indefinidamente (ex: banco reiniciando).
			const runConn = asyncFn => new Promise(resolve => {
				let _settled = false;
				const _settle = r => { if (!_settled) { _settled = true; resolve(r); } };
				const _attachWd = setTimeout(() => {
					_settle({ e: new Error("runConn attach timeout 10s"), rows: [] });
				}, 10000);
				try {
					Firebird.attach(opts, async (e2, db2) => {
						clearTimeout(_attachWd);
						if (e2) { _settle({ e: e2, rows: [] }); return; }
						try {
							const r = await asyncFn(db2);
							tentarSilencioso(() => db2.detach());
							_settle(r);
						} catch (eRun) {
							tentarSilencioso(() => db2.detach());
							_settle({ e: eRun, rows: [] });
						}
					});
				} catch(syncErr) {
					clearTimeout(_attachWd);
					_settle({ e: syncErr, rows: [] });
				}
			});

		console.log(`Conectando em: Host: ${host} | Banco: ${dbPath}`);

		Firebird.attach(opts, async function(err, db) {
			if (err) {
				clearTimeout(_globalTimeout);
				console.log("Falha ao conectar: " + String(err.message || err));
				console.log("Verifique se o Firebird esta rodando em " + host + ":" + FIREBIRD_PORT);
				process.exit(1);
			}
			_dbRef = db;
			console.log("Conectado! Executando consultas...");
			const _t0 = Date.now();
			// LOG FIX (v2.6.8): a cronometragem por etapa só é impressa quando o
			// servidor passa "--debug" (ele repassa o logDebug do config.json).
			// São 7 linhas POR GERAÇÃO — e uma geração acontece a cada venda nova.
			// Numa loja em movimento isso domina o relatorio.log e empurra para
			// fora a informação que de fato importa, pela rotação do arquivo.
			// Continua disponível para investigar desempenho: basta ligar
			// "logDebug": true no config.json.
			const _DEBUG_LOG = process.argv.includes("--debug");
			const tick = label => { if (_DEBUG_LOG) console.log(`  >> ${label}: ${Date.now() - _t0}ms acumulado`); };
			const camposCache = new Map();
			const camposTabela = async nome => {
				const n = String(nome || "").trim().toUpperCase();
				if (camposCache.has(n)) return camposCache.get(n);
				const rr = await query(db, "select trim(rf.rdb$field_name) as C from rdb$relation_fields rf where trim(rf.rdb$relation_name)=?", [n]);
				const set = new Set();
				if (!rr.e && rr.rows)
					for (const r of rr.rows) {
						const c = String(r.C ?? "").trim().toUpperCase();
						if (c && IDENTIFICADOR_SQL_SEGURO.test(c)) set.add(c);
					}
				camposCache.set(n, set);
				return set;
			};
			const camposNfce = await camposTabela("NFCE");
			const validCols = ["NUMERONF", "CONTROLE", "GERENCIAL", "PEDIDO"].filter(c => camposNfce.has(c));
			const colsSelect = validCols.length > 0 ? ", " + validCols.map(c => `cast(n.${c} as varchar(30)) as VAL_${c}`).join(", ") : "";
			const campoVendedorNfce = camposNfce.has("VENDEDOR") ? _txt("n.VENDEDOR", 60) : "cast(null as varchar(60))";
			const campoCaixa = camposNfce.has("CAIXA") ? "CAIXA" : (camposNfce.has("NUMCAIXA") ? "NUMCAIXA" : "null");
			const selCaixa = campoCaixa !== "null" ? `cast(n.${campoCaixa} as varchar(20))` : `cast('' as varchar(20))`;

			const campoCancelado = camposNfce.has("CANCELADO") ? "cast(n.CANCELADO as varchar(1))" : "'N'";
			const campoSituacao  = camposNfce.has("SITUACAO")  ? "cast(n.SITUACAO as varchar(1))"  : "''";
			const campoEmissao   = camposNfce.has("EMISSAO")   ? "cast(n.EMISSAO as varchar(1))"   : "''";

			let colHoraReal = Array.from(camposNfce).find(c => c.includes("HORA") || c === "HR");
			const campoHora = colHoraReal
				? `cast(n.${colHoraReal} as varchar(8))`
				: `substring(cast(n.data as varchar(24)) from 12 for 5)`;

			// Campo nome do cliente (NF-e) — tenta nomes comuns
			const _clienteCandidatos = ["NOMECLIENTE","CLIENTE","NOME_CLIENTE","NOMECLI","RAZAOSOCIAL","RAZAO_SOCIAL","NOMEDESTINATARIO"];
			const campoClienteNome = _clienteCandidatos.find(c => camposNfce.has(c)) || null;
			const selClienteNome   = campoClienteNome ? _txt(`n.${campoClienteNome}`, 80) : `cast('' as varchar(80))`;

			// Campo natureza da operação (NF-e)
			const _naturezaCandidatos = ["NATUREZA","NATOP","NATUREZA_OP","NAT_OP","NATOPERACAO","NATUREZAOP"];
			const campoNaturezaOp = _naturezaCandidatos.find(c => camposNfce.has(c)) || null;
			const selNaturezaOp   = campoNaturezaOp ? _txt(`n.${campoNaturezaOp}`, 60) : `cast('' as varchar(60))`;

			const nfceSql = `
			select
			  n.data as DATA,
			  coalesce(n.modelo, 65) as MODELO,
			  n.total as TOTAL,
			  ${selCaixa} as CAIXA,
			  ${campoVendedorNfce} as VENDEDOR_NFCE,
			  ${campoCancelado} as CANC,
			  ${campoSituacao} as SIT,
			  ${campoEmissao} as EMI,
			  ${campoHora} as HORA,
			  ${selClienteNome} as CLI_NOME,
			  ${selNaturezaOp}  as NAT_OP
			  ${colsSelect}
			from nfce n
			where n.data between cast(? as date) and cast(? as date)
			  and coalesce(n.modelo, 65) in (99, 65, 55)
			`;
			const camposAlt = await camposTabela("ALTERACA");
			const campoVendAlt  = camposAlt.has("VENDEDOR")  ? _txt("VENDEDOR", 60)  : "cast(null as varchar(60))";
			const campoHoraAlt  = camposAlt.has("HORA")      ? "cast(HORA as varchar(8))"        : "cast('' as varchar(8))";
			// Campo de total por item: preferência TOTAL > PRECO (×QUANTIDADE) > null
			const campoTotalAlt = camposAlt.has("TOTAL")
				? "cast(TOTAL as double precision)"
				: camposAlt.has("PRECO")
					? "cast(PRECO as double precision) * cast(coalesce(QUANTIDADE,1) as double precision)"
					: "cast(null as double precision)";
			// Flag: se não há campo de preço disponível, não tenta somar
			const _temPrecoAlt = camposAlt.has("TOTAL") || camposAlt.has("PRECO");

			const fmtQtd = v => {
				const n = Number(v || 0);
				if (!Number.isFinite(n)) return "0";
				const r = Math.round(n);
				if (Math.abs(n - r) < 1e-9) return String(r);
				let s = String(n);
				if (s.indexOf("e") >= 0 || s.indexOf("E") >= 0) s = n.toFixed(4);
				s = s.replace(/0+$/, "").replace(/\.$/, "");
				return s.replace(".", ",");
			};

			const altSql = `
			select DATA, cast(PEDIDO as varchar(30)) as PED, cast(CAIXA as varchar(10)) as CX,
			       ${_txt("DESCRICAO", 400)} as DESCRICAO, QUANTIDADE, ${campoVendAlt} as VENDEDOR_ALT, ${campoHoraAlt} as HORA_ALT,
			       ${campoTotalAlt} as TOTAL_ITEM,
			       ${camposAlt.has("CODIGO") ? "cast(CODIGO as varchar(40))" : "cast(null as varchar(40))"} as COD_ITEM
			from ALTERACA
			where DATA between cast(? as date) and cast(? as date)
			order by DATA, PEDIDO, ITEM
			`;
			// pagSql UNIFICADO — retorna linhas brutas sem GROUP BY nem list().
			// Uma única varredura da tabela substitui dois queries separados:
			//   (a) forma='00' + valor<0  → _tot00Map (total real gravado pelo PDV)
			//   (b) demais formas + valor>0 → mapVendas extension (pagamentos reais)
			// Elimina totalSql como conexão paralela separada: menos attach overhead,
			// sem GROUP BY nem list() no Firebird → query mais rápida (~60-75ms vs 112ms).
			// Inclui forma='00' (antes excluída); exclui apenas '13' (Troco).
			const pagSql = `
			select
			  p.data as DATA,
			  cast(p.pedido as varchar(30)) as PEDIDO,
			  ${_txt("p.vendedor", 200)} as VENDEDOR,
			  cast(p.valor as double precision) as VALOR,
			  substring(trim(p.forma) from 1 for 2) as FORMA_PREF,
			  ${_txt(`trim(iif(
			    substring(trim(p.forma) from 1 for 2) between '00' and '99'
			    and substring(trim(p.forma) from 3 for 1) = ' ',
			    trim(substring(trim(p.forma) from 4)),
			    trim(p.forma)
			  ))`, 200)} as FORMA_NOME
			from pagament p
			where p.data between cast(? as date) and cast(? as date)
			  and p.valor is not null
			  and substring(p.forma from 1 for 2) <> '13'
			order by p.data, p.pedido
			`;
			// ── Inicia 2 conexões paralelas ─────────────────────────────────────────────
			// pagSql inclui '00' (tot real) → totalSql removido, de 3 conexões para 2.
			// ALTERACA: schema feito acima (~2ms) → altSql já construído → inicia agora.
			const _pPag = runConn(d2 => query(d2, pagSql, [dataInicioISO, dataFimISO]));
			const _pAlt = runConn(d2 => query(d2, altSql, [dataInicioISO, dataFimISO]));

			tick("inicio queries");
			const rNfce = await query(db, nfceSql, [dataInicioISO, dataFimISO]);
			tick("NFCE pronta");
			if (rNfce.e) {
				// PRECISÃO FIX (v2.6.4): detach() sem try/catch ANTES do console.log
				// engolia a mensagem de erro — se o detach lançasse (cenário provável,
				// já que a query acabou de falhar e a conexão pode estar morta), o
				// usuário recebia um stack trace cru em vez da causa real do problema.
				tentarSilencioso(() => db.detach());
				console.log("Erro na consulta NFCE: " + String(rNfce.e.message || rNfce.e));
				process.exit(1);
			}

			const mapVendas = new Map();
			const idIndex   = new Map();

			// VELOCIDADE FIX (v2.7.2): antes de descartar as linhas convertidas
			// (CANC='T'), guarda os dados de identificação delas. Quando o PDV
			// converte uma gerencial em NFC-e, a linha nova (modelo 65)
			// nasce com VENDEDOR, HORA e NATUREZA VAZIOS e só é preenchida quando
			// a autorização volta da SEFAZ — o que pode demorar. Como a v2.7.1
			// passou a exibir essas vendas imediatamente (o dinheiro já entrou no
			// caixa), elas ficavam com "(sem vendedor)" e "não identificado" até
			// lá. A gerencial de origem, que está sendo descartada aqui, JÁ TEM
			// todos esses dados — e a coluna GERENCIAL da linha nova aponta
			// exatamente para ela. Este mapa permite herdar essa identificação na
			// hora, em vez de esperar a SEFAZ.
			const _origemConvertida = new Map(); // numero da gerencial -> {vendedor, hora, natureza, cliente}
			for (const n of rNfce.rows) {
				if (n.CANC !== 'T') continue;
				for (const c of validCols) {
					const val = String(n["VAL_" + c] || "").trim().replace(/^0+/, "");
					if (!val || _origemConvertida.has(val)) continue;
					_origemConvertida.set(val, {
						vendedor: String(n.VENDEDOR_NFCE || "").trim(),
						hora:     String(n.HORA || "").trim(),
						natureza: String(n.NAT_OP || "").trim(),
						cliente:  String(n.CLI_NOME || "").trim()
					});
				}
			}

			// BUG REAL (v2.7.8) — caso 061449 → NFC-e 124242, confirmado na tela nativa
			// do PDV: a coluna GERENCIAL da linha 124242 (modelo 65) aponta
			// explicitamente para 061449, mas a gerencial de origem NÃO estava com
			// CANC='T' (só o loop acima, que exige CANC='T', preenche
			// _origemConvertida — e só serve pra HERDAR vendedor/hora, nunca pra
			// SUPRIMIR a gerencial duplicada). Resultado: 061449 continuava sendo
			// listada como venda própria, em cima da NFC-e que já é a mesma venda.
			//
			// Corrigido: monta um conjunto de números de gerencial que JÁ TÊM um
			// documento fiscal válido (modelo 65/55, não cancelado/rejeitado)
			// apontando pra eles via GERENCIAL — usando o vínculo direto do banco,
			// SEM depender do CANC da própria gerencial estar certo. Isso é uma
			// referência de chave real (não heurística de data/valor — ver aviso
			// na reconciliação por VENDAS logo abaixo, que É heurística e foi
			// rebaixada a apenas registrar aviso, por causa deste mesmo caso).
			// Duplicatas: gerenciais absorvidas por documento fiscal, coletadas para
			// exibir no painel "Duplicatas" do relatório (auditoria/transparência —
			// não muda o comportamento de supressão em si, só registra o que foi
			// suprimido/fundido nesta geração).
			const _duplicatasConfirmadas = [];
			const _duplicatasProvaveis = [];
			// Alimentam o auto-teste (executarAutoTeste) com o que a geração vê e o resultado final não mostra.
			const _nfeRejeitadas = [];  // NF-e rejeitadas pela SEFAZ deixadas de fora
			const _falhasLeitura = [];  // leituras do banco que falharam sem derrubar a geração
			const _semGrupo = { itens: 0, semGrupo: 0, motivo: "" };  // v3.43.5: itens sem grupo de produto (limites de desconto não valem para eles)
			const _dedupAmbiguos = [];  // grupos de NF-e de mesmo valor/data mantidos separados
			const _dedupFundidas = [];   // NF-e fundidas por virem das duas tabelas com números diferentes

			const _gerenciaisAbsorvidasPorDocFiscal = new Map(); // gerencial (id) -> {docNumero, docModelo}
			// Chaves "dt|número" de documentos fiscais que JÁ têm vínculo pela coluna
			// GERENCIAL — não entram na reconciliação final por valor (v3.8.3).
			const _docsComVinculo = new Set();
			if (validCols.includes("GERENCIAL")) {
				for (const n of rNfce.rows) {
					const _modeloDoc = Number(n.MODELO || 0);
					if (_modeloDoc !== 65 && _modeloDoc !== 55) continue; // só documento fiscal válido conta
					if (n.CANC === 'S' || n.CANC === 'T' || n.SIT === 'C' || n.EMI === 'C') continue; // o próprio doc não pode estar cancelado/rejeitado
					const _gVal = String(n.VAL_GERENCIAL || "").trim().replace(/^0+/, "");
					if (_gVal) {
						const _dtDoc = toISO(n.DATA);
						for (const c of validCols) {
							const _idDoc = String(n["VAL_" + c] || "").trim().replace(/^0+/, "");
							if (_idDoc && _idDoc !== _gVal) _docsComVinculo.add(_dtDoc + "|" + _idDoc);
						}
					}
					if (!_gVal || _gerenciaisAbsorvidasPorDocFiscal.has(_gVal)) continue;
					const _docNumero = validCols.map(c => String(n["VAL_" + c] || "").trim().replace(/^0+/, "")).find(v => v && v !== _gVal) || "?";
					_gerenciaisAbsorvidasPorDocFiscal.set(_gVal, { docNumero: _docNumero, docModelo: _modeloDoc });
				}
			}

			// CONVERSÕES GERENCIAL → DOCUMENTO FISCAL (v3.34.0), para o painel "Conversões em
			// nota fiscal" dos painéis de tela única. As duplicatas acima só registram a
			// gerencial que continua na tabela como ativa; numa conversão normal o PDV marca
			// a gerencial como convertida (CANC='T') e ela é descartada antes — a lista ficava
			// vazia mesmo com a conversão feita. Aqui entram: (1) cada NFC-e/NF-e válida cuja
			// coluna GERENCIAL aponta para uma gerencial (vínculo do próprio banco) e (2) as
			// gerenciais marcadas como convertidas sem documento vinculado. Só leitura dos
			// dados já consultados; não muda totais, supressão nem duplicatas.
			const _conversoes = [];
			{
				const _semZeros = v => String(v || "").trim().replace(/^0+/, "");
				const _cxConv = v => { let s = String(v ?? "").trim(); if (/^\d{1,2}$/.test(s)) s = s.padStart(3, "0"); return s; };
				const _gerPorId = new Map(); // "dt|id" -> linha da gerencial (modelo 99)
				for (const n of rNfce.rows) {
					if (Number(n.MODELO || 0) !== 99) continue;
					for (const c of validCols) { const v = _semZeros(n["VAL_" + c]); const k = toISO(n.DATA) + "|" + v; if (v && !_gerPorId.has(k)) _gerPorId.set(k, n); }
				}
				const _vistas = new Set();
				const _addConv = (gId, g, doc, docNumero, docModelo) => {
					const dt = toISO((g || doc).DATA), ch = dt + "|" + gId;
					if (_vistas.has(ch)) return; _vistas.add(ch);
					const totD = doc ? Number(doc.TOTAL || 0) : 0, totG = g ? Number(g.TOTAL || 0) : 0;
					_conversoes.push({
						gerencial: gId, docNumero: docNumero || "", docModelo: docModelo || 0, dt,
						hora: String((g && g.HORA) || (doc && doc.HORA) || "").trim(),
						caixa: _cxConv(g ? g.CAIXA : doc.CAIXA),
						vendedor: String((g && g.VENDEDOR_NFCE) || (doc && doc.VENDEDOR_NFCE) || "").trim(),
						// O documento pode estar sem total enquanto a SEFAZ não autoriza: usa o da gerencial.
						total: totD > 0 ? totD : (totG > 0 ? totG : null)
					});
				};
				if (validCols.includes("GERENCIAL")) {
					for (const n of rNfce.rows) {
						const _m = Number(n.MODELO || 0);
						if (_m !== 65 && _m !== 55) continue;
						if (n.CANC === 'S' || n.CANC === 'T' || n.SIT === 'C' || n.EMI === 'C') continue;
						const _g = _semZeros(n.VAL_GERENCIAL); if (!_g) continue;
						const _num = validCols.map(c => _semZeros(n["VAL_" + c])).find(v => v && v !== _g) || "";
						_addConv(_g, _gerPorId.get(toISO(n.DATA) + "|" + _g) || null, n, _num, _m);
					}
				}
				for (const n of rNfce.rows) {
					if (Number(n.MODELO || 0) !== 99 || n.CANC !== 'T') continue;
					const _id = validCols.map(c => _semZeros(n["VAL_" + c])).find(Boolean); if (!_id) continue;
					_addConv(_id, n, null, "", 0);
				}
				_conversoes.sort((a, b) => (b.dt + " " + b.hora).localeCompare(a.dt + " " + a.hora));
			}

			// SITUAÇÃO NO hora-fixada-cache.json (v3.8.0): a venda que já tinha hora
			// fixada e depois foi CANCELADA ou CONVERTIDA (gerencial → NFC-e/NF-e)
			// continuava no arquivo como se estivesse ativa. Aqui cada linha do dia
			// diz a situação da SUA chave (data|número próprio = ids[0], a mesma
			// chave do cache); a gravação no fim só atualiza chaves que já existem.
			const _tipoDoModelo = (m) => m === 65 ? "nfce" : m === 55 ? "nfe" : m === 99 ? "gerencial" : "desconhecido";
			const _situacaoCache = _horaSituacoes;
			for (const n of rNfce.rows) {
				const _idsL = validCols.map(c => String(n["VAL_" + c] || "").trim().replace(/^0+/, "")).filter(Boolean);
				const _idPr = _idsL[0];
				if (!_idPr) continue;
				const _ch = toISO(n.DATA) + "|" + _idPr;
				const _mod = Number(n.MODELO || 65);
				// Mesmo critério do laço principal: gerencial com documento fiscal
				// válido apontando para QUALQUER um dos seus números.
				const _dest = _mod === 99 ? _idsL.map(i => _gerenciaisAbsorvidasPorDocFiscal.get(i)).find(Boolean) : null;
				let _sit = null;
				// O vínculo GERENCIAL (documento válido) vem primeiro: o PDV pode marcar
				// a gerencial de origem como cancelada ('S') ao converter.
				if (_dest || n.CANC === 'T') {
					_sit = { situacao: "convertida" };
					if (_dest) _sit.convertidaEm = { tipo: _tipoDoModelo(_dest.docModelo), numero: String(_dest.docNumero) };
				} else if (n.CANC === 'S' || n.SIT === 'C' || n.EMI === 'C') {
					_sit = { situacao: "cancelada" };
				}
				// Mais de uma linha com a mesma chave: cancelada/convertida prevalece.
				if (!_situacaoCache.has(_ch) || _sit) _situacaoCache.set(_ch, _sit);
			}

			// v3.33.0: gerenciais (modelo 99) SEM TOTAL na tabela nfce continuam descartadas aqui
			// (abertas ou canceladas), mas os dados delas ficam guardados: quando um pagamento
			// e itens apontam para o mesmo número, é uma venda real "Finalizada - Aguardando
			// Documento Fiscal" (o PDV deixa TOTAL = 0 até emitir a nota) — ver o Pass 2 e a
			// reclassificação logo depois dos itens do ALTERACA.
			const _gerenciaisTotalZero = new Map(); // "dt|numero" → {hora, caixa, vendedor, cliente, natureza}
			// VENDA CONVERTIDA (v3.51.0): a hora da venda é a da gerencial, não a da emissão da nota.
			// Sem isso, a conversão feita horas depois deslocava a venda na lista e no pico de vendas.
			const _horaGerencialPorId = new Map(); // "dt|numero" → {hora, chave do cache de hora}
			for (const n of rNfce.rows) {
				if (Number(n.MODELO || 0) !== 99 || !String(n.HORA || "").trim()) continue;
				const _idsG = validCols.map(c => String(n["VAL_" + c] || "").trim().replace(/^0+/, "")).filter(Boolean);
				const _origem = { hora: String(n.HORA).trim(), chave: toISO(n.DATA) + "|" + _idsG[0] };
				for (const id of _idsG) {
					const k = toISO(n.DATA) + "|" + id;
					if (!_horaGerencialPorId.has(k)) _horaGerencialPorId.set(k, _origem);
				}
			}
			for (const n of rNfce.rows) {
				if (n.CANC === 'S' || n.CANC === 'T' || n.SIT === 'C' || n.EMI === 'C') continue; 
				const totalNum = Number(n.TOTAL || 0);
				// CAUSA RAIZ (v2.7.1) do "venda convertida aparecendo como Gerencial":
				// aqui havia "if (totalNum <= 0) continue;", que DESCARTAVA a nota
				// antes mesmo de ela entrar em mapVendas/idIndex.
				// Uma gerencial convertida em NFC-e gera, na tabela nfce, uma linha
				// modelo 65 com a coluna GERENCIAL preenchida — mas com TOTAL, STATUS
				// e chave ainda VAZIOS enquanto a autorização não volta da SEFAZ.
				// Descartada aqui, essa linha não existia no idIndex; o pagamento
				// correspondente não encontrava a venda e caía no "else" do Pass 2,
				// que fabrica um registro-fantasma com modelo 99 — exatamente a
				// "venda Gerencial" com número da faixa da NFC-e que aparecia na tela.
				//
				// CORREÇÃO DO ESCOPO (v2.7.4): o relaxamento acima vale APENAS para
				// documento fiscal (modelo 65/NFC-e e 55/NF-e), que é o único que
				// espera autorização da SEFAZ. A v2.7.1 relaxou para TODO modelo, e
				// isso trouxe de volta gerenciais (modelo 99) sem total que o filtro
				// original corretamente escondia — as ABERTAS (venda ainda em
				// andamento no caixa) e as CANCELADAS cujo status não está refletido
				// na coluna "cancelado" lida aqui. Elas reapareciam na lista com
				// total vindo dos itens do ALTERACA e, pior, rotuladas como
				// "aguardando autorização", conceito que não existe para gerencial.
				// Gerencial sem total volta a ser descartada, como antes.
				const _modeloLinha = Number(n.MODELO || 65);
				const _ehDocFiscal = _modeloLinha === 65 || _modeloLinha === 55;
				if (totalNum <= 0 && !_ehDocFiscal) {
					if (_modeloLinha === 99) {
						let _cxZ = String(n.CAIXA ?? "").trim();
						if (/^\d+$/.test(_cxZ) && _cxZ.length > 0 && _cxZ.length < 3) _cxZ = _cxZ.padStart(3, "0");
						const _dadosZ = { hora: String(n.HORA || "").trim(), caixa: _cxZ, vendedor: String(n.VENDEDOR_NFCE || "").trim(),
							cliente: String(n.CLI_NOME || "").trim(), natureza: String(n.NAT_OP || "").trim() };
						for (const c of validCols) {
							const idZ = String(n["VAL_" + c] || "").trim().replace(/^0+/, "");
							if (idZ) _gerenciaisTotalZero.set(toISO(n.DATA) + "|" + idZ, _dadosZ);
						}
					}
					continue;
				}

				const ids = [];
				for (const c of validCols) {
					const val = String(n["VAL_" + c] || "").trim().replace(/^0+/, "");
					if (val && !ids.includes(val)) ids.push(val);
				}
				if (ids.length === 0) continue;

				// Gerencial (modelo 99) já convertida em documento fiscal válido, mesmo
				// que a própria linha da gerencial não esteja com CANC='T' — ver
				// comentário completo em _gerenciaisAbsorvidasPorDocFiscal acima.
				// Restrito a modelo 99 de propósito: um documento fiscal nunca deve
				// ser descartado por essa checagem, só a gerencial de origem.
				if (_modeloLinha === 99) {
					const _docAbsorvente = ids.map(id => _gerenciaisAbsorvidasPorDocFiscal.get(id)).find(Boolean);
					if (_docAbsorvente) {
						_duplicatasConfirmadas.push({
							gerencial: ids[0], docNumero: _docAbsorvente.docNumero, docModelo: _docAbsorvente.docModelo,
							// Campos extras (v2.9.0) — permitem ao cliente reconstituir a linha
							// da gerencial na tabela se o usuário escolher "manter" no painel
							// Duplicatas, sem precisar refazer os joins de PAGAMENT/ITENS.
							dt: toISO(n.DATA), hora: String(n.HORA || "").trim(),
							caixa: String(n.CAIXA || "").trim(),
							vendedor: String(n.VENDEDOR_NFCE || "").trim(),
							cliente: String(n.CLI_NOME || "").trim(),
							natureza: String(n.NAT_OP || "").trim(),
							total: totalNum
						});
						continue;
					}
				}

				const primaryId = ids[0];
				// toISO() normaliza Date JS e strings para YYYY-MM-DD
				// evita mismatch quando NFCE.data é TIMESTAMP e PAGAMENT.data é DATE
				const dt = toISO(n.DATA);
				const key = dt + "|" + primaryId;

				let caixa = String(n.CAIXA ?? "").trim();
				if (/^\d+$/.test(caixa) && caixa.length > 0 && caixa.length < 3) caixa = caixa.padStart(3, "0");

				// Herda identificação da gerencial de origem enquanto a NFC-e ainda
				// não foi autorizada (ver _origemConvertida acima). Só preenche o que
				// está VAZIO — dado já vindo da própria linha fiscal sempre prevalece.
				let _vendedorNf = String(n.VENDEDOR_NFCE || "").trim();
				let _horaNf     = String(n.HORA || "").trim();
				let _natNf      = String(n.NAT_OP || "").trim();
				let _cliNf      = String(n.CLI_NOME || "").trim();
				if (!_vendedorNf || !_horaNf || !_natNf) {
					for (const id of ids) {
						const _org = _origemConvertida.get(id);
						if (!_org) continue;
						if (!_vendedorNf && _org.vendedor) _vendedorNf = _org.vendedor;
						if (!_horaNf     && _org.hora)     _horaNf     = _org.hora;
						if (!_natNf      && _org.natureza) _natNf      = _org.natureza;
						if (!_cliNf      && _org.cliente)  _cliNf      = _org.cliente;
						break;
					}
				}

				mapVendas.set(key, {
					_dtKey: dt,
					vendedor: _vendedorNf,
					modelo: Number(n.MODELO || 65),
					numero: primaryId,
					caixa: caixa,
					hora: _horaNf,
					// Só pelo vínculo do próprio banco (coluna GERENCIAL) e no mesmo dia.
					origem_gerencial: _ehDocFiscal ? (_horaGerencialPorId.get(dt + "|" + String(n.VAL_GERENCIAL || "").trim().replace(/^0+/, "")) || null) : null,
					cliente: _cliNf,
					natureza: _natNf,
					total_nfce: totalNum,
					total_pag: 0,
					formas: [],
					// Marca a venda cuja NFC-e/NF-e ainda não foi autorizada pela SEFAZ
					// (TOTAL/STATUS/chave vazios na tabela nfce). Usado para exibir
					// um rótulo explicativo no lugar de "(sem vendedor)" / "não
					// identificado" enquanto os dados fiscais não chegam.
					// Restrito a documento fiscal de propósito: gerencial (modelo 99)
					// nunca passa por autorização da SEFAZ, então nunca deve receber
					// esse rótulo (ver correção de escopo acima).
					pendente_autorizacao: totalNum <= 0 && _ehDocFiscal,
					_fonte: "nfce" // usado só pela deduplicação de NF-e (ver "DEDUPLICAÇÃO NF-e")
				});

				for (const id of ids) idIndex.set(dt + "|" + id, key);
			}

			// ── VENDAS: NF-e modelo 55 ────────────────────────────────────────
			// Inserido ANTES do PAGAMENT para que idIndex tenha NSU→key
			// quando PAGAMENT tentar linkar (PAGAMENT.PEDIDO = VENDAS.NSU stripped).
			const _vendaNfeKey = new Map();
			// Reconciliação heurística Gerencial↔NF-e (v2.7.7) — populada abaixo,
			// consumida logo após o try/catch desta seção. Ver comentário completo
			// no ponto de uso.
			const _novasNfeParaReconciliar = [];
			const _aliasesGerencialAbsorvida = new Set(); // chaves "dt|pedido" cujo ALTERACA deve ser ignorado
			function _horaParaMinutos(h) {
				const s = String(h || "").trim();
				const m = s.match(/^(\d{1,2}):(\d{2})/);
				if (!m) return null;
				const hh = parseInt(m[1], 10), mm = parseInt(m[2], 10);
				if (isNaN(hh) || isNaN(mm)) return null;
				return hh * 60 + mm;
			}
			try {
				const _camV = await camposTabela("VENDAS");
				if (_camV.size > 0 && _camV.has("NUMERONF") && _camV.has("TOTAL")) {
					const _cVd  = _camV.has("SAIDAD")      ? "cast(v.SAIDAD as date)"           : "cast(v.EMISSAO as date)";
					const _cVv  = _camV.has("VENDEDOR")    ? _txt("v.VENDEDOR", 60)            : "cast(null as varchar(60))";
					const _cVc  = _camV.has("CLIENTE")     ? _txt("v.CLIENTE", 80)             : "cast('' as varchar(80))";
					const _cVop = _camV.has("OPERACAO")    ? _txt("v.OPERACAO", 60)            : "cast('' as varchar(60))";
					const _cVh  = _camV.has("SAIDAH")      ? "cast(v.SAIDAH as varchar(8))"     : "cast('' as varchar(8))";
					const _cVn  = _camV.has("NSU")         ? "cast(v.NSU as varchar(20))"       : "cast(null as varchar(20))";
					const _cVm  = _camV.has("MODELO")      ? "cast(v.MODELO as varchar(5))"     : "'55'";
					const _cVcc = _camV.has("DATA_CANCEL") ? "v.DATA_CANCEL"                    : "cast(null as date)";
					// NF-e REJEITADA pela SEFAZ (STATUS tipo "Rejeicao: ...", sem protocolo de
					// autorização) não é uma venda válida — quem continua valendo é a Gerencial
					// de origem, que nunca deixou de ser o documento da venda. Sem este filtro,
					// a rejeitada era contada JUNTO com a Gerencial (duplicidade + total inflado).
					// Coluna lida condicionalmente (camposTabela) para não quebrar em bases
					// onde STATUS não exista; filtro final é feito em JS abaixo (evita
					// depender de função de acentuação do Firebird na cláusula WHERE).
					const _cVstat = _camV.has("STATUS") ? _txt("v.STATUS", 200) : "cast(null as varchar(200))";
					const _rV = await query(db, `
						SELECT ${_cVd}  as DATA_V,
						       cast(v.NUMERONF as varchar(30)) as NF_NUM,
						       v.TOTAL  as TOTAL_V,
						       ${_cVv}  as VEND_V,
						       ${_cVc}  as CLI_V,
						       ${_cVop} as OP_V,
						       ${_cVh}  as HORA_V,
						       ${_cVn}  as NSU_V,
						       ${_cVcc} as CANCEL_V,
						       ${_cVstat} as STATUS_V
						FROM VENDAS v
						WHERE ${_cVd} BETWEEN cast(? as date) AND cast(? as date)
						  AND ${_cVm} = '55'
						  AND v.TOTAL > 0
					`, [dataInicioISO, dataFimISO]);
					tick("VENDAS NF-e");
					if (_rV.e) _falhasLeitura.push({ fonte: "VENDAS (NF-e)", detalhe: String(_rV.e.message || _rV.e) });
					if (!_rV.e && _rV.rows) {
						for (const vr of _rV.rows) {
							const _vTotal = Number(vr.TOTAL_V || 0);
							if (_vTotal <= 0) continue;
							// NF-e cancelada (antes filtrada no SQL): fica fora do relatório
							// como sempre, e a entrada dela no cache de hora ganha a situação.
							if (vr.CANCEL_V) {
								const _dtC = toISO(vr.DATA_V);
								const _nfC = String(vr.NF_NUM || "").trim();
								if (_dtC && _nfC) {
									_situacaoCache.set(_dtC + "|" + numeroNfeParaExibir(_nfC), { situacao: "cancelada" });
									_situacaoCache.set(_dtC + "|" + (_nfC.replace(/^0+/, "") || _nfC), { situacao: "cancelada" });
								}
								continue;
							}
							// Descarta NF-e rejeitada pela SEFAZ (ex.: "Rejeicao: Informado Cupom
							// Fiscal referenciado") — comparação em maiúsculas e sem acento para
							// cobrir "Rejeição"/"Rejeicao" e variações de charset do Firebird.
							const _statusNorm = String(vr.STATUS_V || "")
								.toUpperCase()
								.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
							if (_statusNorm.startsWith("REJEI")) {
								_nfeRejeitadas.push({ numero: numeroNfeParaExibir(vr.NF_NUM), total: _vTotal, status: String(vr.STATUS_V || "").trim() });
								continue;
							}
							const _nfRaw = String(vr.NF_NUM || "").trim();
							const _nfExib = numeroNfeParaExibir(_nfRaw);
							// SAIDAD via cast(…as date) pode retornar objeto Date JS cujo
						// .toString() é "Wed Apr 08 2026…" — usar toISO() garante YYYY-MM-DD.
						const _dtV = toISO(vr.DATA_V);
							if (!_dtV || !/^\d{4}-\d{2}-\d{2}$/.test(_dtV)) continue;
							const _keyV = _dtV + "|" + _nfExib;
							// Chave stripped (sem zeros à esquerda) — usada pelo PAGAMENT e às vezes
							// pela tabela NFCE. Sem este alias PAGAMENT cria linha duplicada de
							// "Recebimento de Título / Conta" para o mesmo cupom NF-e.
							const _nfStripped = _nfRaw.replace(/^0+/, "") || _nfRaw;
							const _keyStripped = _dtV + "|" + _nfStripped;

							// Caso A: NFCE já cadastrou esta NF-e com a chave stripped → mescla
							if (mapVendas.has(_keyStripped)) {
								const _ex = mapVendas.get(_keyStripped);
								if (!_ex.cliente)  _ex.cliente  = String(vr.CLI_V  || "").trim();
								if (!_ex.natureza) _ex.natureza = String(vr.OP_V   || "").trim();
								if ((!_ex.vendedor || _ex.vendedor === "?") && String(vr.VEND_V || "").trim())
									_ex.vendedor = String(vr.VEND_V).trim();
								// SAIDAH = hora de fechamento/lançamento real da venda (≠ hora de abertura do NFCE)
								const _hV = String(vr.HORA_V || "").trim().substring(0, 5);
								if (_hV && !_ex.horaFech) _ex.horaFech = _hV;
								idIndex.set(_keyV, _keyStripped);
								_vendaNfeKey.set(_nfRaw, _keyStripped);
								continue;
							}
							if (mapVendas.has(_keyV)) continue;
							const _nsuStr = String(vr.NSU_V || "").trim().replace(/^0+/, "");
							mapVendas.set(_keyV, {
								_dtKey: _dtV, vendedor: String(vr.VEND_V || "").trim(),
								modelo: 55, numero: _nfExib, caixa: "",
								hora: String(vr.HORA_V || "").trim().substring(0, 8),
								cliente: String(vr.CLI_V || "").trim(),
								natureza: String(vr.OP_V || "").trim(),
								total_nfce: _vTotal, total_pag: 0, formas: [],
								_fonte: "vendas" // usado só pela deduplicação de NF-e
							});
							idIndex.set(_keyV, _keyV);
							// Alias stripped → chave principal: PAGAMENT busca com número sem zeros
							if (_keyStripped !== _keyV) idIndex.set(_keyStripped, _keyV);
							if (_nsuStr) idIndex.set(_dtV + "|" + _nsuStr, _keyV);
							_vendaNfeKey.set(_nfRaw, _keyV);
							// Candidata para reconciliação heurística Gerencial↔NF-e (ver abaixo,
							// logo após este bloco try/catch) — NF-e AUTORIZADA (já filtramos
							// rejeitada acima) que não achou par direto na tabela nfce. Pode ser
							// o destino de uma Gerencial convertida sem nenhum vínculo gravado
							// no banco (schema desta versão do PDV não grava referência
							// cupom↔NF-e em nenhuma coluna nem no XML — confirmado em diagnóstico).
							_novasNfeParaReconciliar.push({ key: _keyV, dt: _dtV, total: _vTotal, horaMin: _horaParaMinutos(vr.HORA_V) });
						}
					}
				}
			} catch(eV) { console.log("AVISO VENDAS: " + eV.message); _falhasLeitura.push({ fonte: "VENDAS (NF-e)", detalhe: String(eV.message || eV) }); }

			// ── Reconciliação Gerencial → NF-e sem vínculo no banco (v2.7.9) ──────────
			// CONTEXTO: para conversão Gerencial→NFC-e (mesma tabela nfce) existe vínculo
			// AUTORITATIVO — a coluna GERENCIAL (ver _gerenciaisAbsorvidasPorDocFiscal
			// acima, v2.7.8) — que resolve o caso sem qualquer chute.
			// Para conversão Gerencial→NF-e (modelo 55, tabela VENDAS externa) o schema
			// deste PDV não grava vínculo nenhum — nem coluna, nem referência no XML.
			// REGRA DE NEGÓCIO (definida pelo usuário, v2.7.9): essas gerenciais são as
			// mesmas usadas pela automação do filtro [proibidos] (marcas da lista em
			// proibidosPadrao) — convertidas manualmente por fora do fluxo integrado, por
			// isso nunca terão vínculo de coluna. Nesse caso específico, valor idêntico no
			// mesmo dia é o sinal correto e deve SEMPRE prevalecer: a NF-e é mantida, a
			// Gerencial é suprimida.
			// TRAVA DE SEGURANÇA mantida (evita o problema que quase aconteceu — R$118,75
			// é preço de produto comum e se repete no dia): cada NF-e só pode absorver NO
			// MÁXIMO 1 gerencial. Com várias gerenciais candidatas ao mesmo valor, casa a
			// mais próxima em horário com cada NF-e disponível, uma de cada vez, e nunca
			// deixa duas gerenciais desaparecerem em cima do mesmo documento.
			const TOLERANCIA_VALOR = 0.01;      // R$ — mesma régua de arredondamento do resto do sistema
			const TOLERANCIA_MINUTOS = 20;      // janela de emissão da NF-e após o fechamento da gerencial
			// Vendedores diferentes = vendas diferentes (v3.8.2). Só vale quando os DOIS
			// são conhecidos: vazio, "?" e rótulos como "(aguardando autorização)" — a
			// NFC-e convertida chega sem vendedor até a SEFAZ autorizar — não descartam.
			const _vendedoresDiferentes = (a, b) => {
			    const norm = (v) => String(v == null ? "" : v).trim().toUpperCase()
			        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
			    const x = norm(a), y = norm(b);
			    const conhecido = (v) => v !== "" && v !== "?" && !v.startsWith("(");
			    return conhecido(x) && conhecido(y) && x !== y;
			};
			// Vendedor conhecido: nome efetivamente informado. Vazio, "?" e rótulos entre parênteses
			// (como "(aguardando autorização)") não contam. As duas reconciliações finais (Gerencial →
			// NFC-e/NF-e e NFC-e → NF-e) usam esta função para herdar o vendedor somente quando o
			// documento fiscal não tiver um vendedor conhecido.
			const _vendConhecido = (v) => { const t = String(v || "").trim(); return t !== "" && t !== "?" && !t.startsWith("("); };
			// Documentos (chave do mapVendas) que já absorveram 1 gerencial nesta
			// reconciliação — a passada final (v3.8.3) não os usa novamente.
			const _docsQueAbsorveram = new Set();
			if (_novasNfeParaReconciliar.length > 0) {
				const _nfeJaAbsorveu = new Set(); // key da NF-e -> já usada, não pode absorver 2ª gerencial
				// Ordena gerenciais por horário para casar de forma determinística
				// (mais cedo primeiro) quando há disputa pela mesma NF-e.
				const _gerenciais99 = [];
				for (const [gerKey, gerVenda] of mapVendas) {
					if (gerVenda.modelo !== 99) continue;
					const gerHoraMin = _horaParaMinutos(gerVenda.hora);
					if (gerHoraMin === null) continue;
					_gerenciais99.push({ gerKey, gerVenda, gerHoraMin });
				}
				_gerenciais99.sort((a, b) => a.gerHoraMin - b.gerHoraMin);

				for (const { gerKey, gerVenda, gerHoraMin } of _gerenciais99) {
					const candidatas = _novasNfeParaReconciliar.filter(c => {
						if (_nfeJaAbsorveu.has(c.key)) return false; // já usada por outra gerencial
						// Mesma data/valor mas vendedores diferentes: são duas vendas — absorver
						// a gerencial tiraria uma venda real do total do dia.
						const _alvoC = mapVendas.get(c.key);
						if (_alvoC && _vendedoresDiferentes(gerVenda.vendedor, _alvoC.vendedor)) return false;
						if (c.dt !== gerVenda._dtKey) return false;
						if (Math.abs(c.total - gerVenda.total_nfce) > TOLERANCIA_VALOR) return false;
						if (c.horaMin === null) return false;
						const diff = c.horaMin - gerHoraMin; // NF-e sempre emitida DEPOIS do fechamento
						return diff >= 0 && diff <= TOLERANCIA_MINUTOS;
					});
					if (candidatas.length === 0) continue;
					// Mais de uma disponível: escolhe a mais próxima em horário (menor diff).
					candidatas.sort((a, b) => (a.horaMin - gerHoraMin) - (b.horaMin - gerHoraMin));
					const escolhida = candidatas[0];
					const alvo = mapVendas.get(escolhida.key);
					if (!alvo) continue;
					// Herda identificação da gerencial só onde a NF-e ainda estiver vazia —
					// dado fiscal já presente na NF-e sempre prevalece.
					if (!alvo.vendedor && gerVenda.vendedor) alvo.vendedor = gerVenda.vendedor;
					if (!alvo.cliente  && gerVenda.cliente)  alvo.cliente  = gerVenda.cliente;
					alvo._gerencialOrigemNumero = gerVenda.numero;
					if (!alvo.origem_gerencial && gerVenda.hora) alvo.origem_gerencial = { hora: gerVenda.hora, chave: gerKey };
					_nfeJaAbsorveu.add(escolhida.key);
					_docsQueAbsorveram.add(escolhida.key);
					// CORREÇÃO (v3.0.0) — recebimento duplicado: antes, o idIndex da gerencial
					// era apagado. Os pagamentos dela (PAGAMENT) deixavam de achar a venda e o
					// Pass 2 criava um "recebimento fantasma" (modelo 99, is_recebimento) com o
					// valor cheio — a mesma venda contada duas vezes no total do dia. Agora
					// TODOS os aliases que apontavam para a gerencial passam a apontar para a
					// NF-e: o pagamento é absorvido por ela. Os itens do ALTERACA dessa
					// gerencial são descartados (_aliasesGerencialAbsorvida) porque a NF-e já
					// traz os próprios itens via ITENS001 — senão apareceriam em dobro.
					for (const [alias, alvoKey] of [...idIndex.entries()]) {
						if (alvoKey === gerKey) { idIndex.set(alias, escolhida.key); _aliasesGerencialAbsorvida.add(alias); }
					}
					mapVendas.delete(gerKey);
					_situacaoCache.set(gerKey, { situacao: "convertida", convertidaEm: { tipo: "nfe", numero: String(alvo.numero).replace(/^0+/, "") || String(alvo.numero) } });
					const _obs = candidatas.length > 1 ? ` (${candidatas.length} candidatas disponíveis, escolhida a mais próxima)` : "";
					console.log(`RECONCILIACAO: Gerencial ${gerVenda.numero} absorvida pela NF-e ${alvo.numero} (mesma data/valor, ${escolhida.horaMin - gerHoraMin}min depois)${_obs}.`);
					_duplicatasProvaveis.push({
						gerencial: gerVenda.numero, docNumero: alvo.numero, docModelo: 55, diffMin: escolhida.horaMin - gerHoraMin,
						ambiguo: candidatas.length > 1,
						// Campos extras (v2.9.0) — ver comentário em _duplicatasConfirmadas.push acima.
						dt: gerVenda._dtKey, hora: gerVenda.hora, caixa: gerVenda.caixa,
						vendedor: gerVenda.vendedor, cliente: gerVenda.cliente,
						natureza: gerVenda.natureza, total: gerVenda.total_nfce
					});
				}
			}

			// ── Aguarda as 2 queries paralelas ──────────────────────────────────────────
			// Main conn já terminou NFCE+VENDAS; PAGAMENT é o bottleneck (~70ms sem GROUP BY).
			const [rPag, rrAlt] = await Promise.all([_pPag, _pAlt]);
			tick("queries paralelas prontas");
			if (rPag.e) {
				// PRECISÃO FIX (v2.6.4): mesmo caso do detach em rNfce acima — sem o
				// try/catch, uma falha ao encerrar a conexão escondia a mensagem que
				// explica por que a consulta PAGAMENT falhou.
				tentarSilencioso(() => db.detach());
				console.log("Erro na consulta PAGAMENT: " + String(rPag.e.message || rPag.e));
				process.exit(1);
			}
			// ── Processa linhas brutas de pagament em dois passes ────────────────────────
			// Pass 1: separa forma='00' (tot real) das demais, agrupando por data+pedido.
			// Pass 2: insere grupos no mapVendas.
			// Substitui GROUP BY + list() no SQL pelo JS (mais rápido no total).
			const _tot00Sums  = new Map(); // key → abs(sum(valor)) para forma='00'
			const _pagGroups  = new Map(); // key → {ped, vendedor, total, formas, formasValores}
			for (const p of rPag.rows) {
				const dt        = toISO(p.DATA);
				const ped0      = String(p.PEDIDO  || "").trim().replace(/^0+/, "");
				const valor     = Number(p.VALOR   || 0);
				const formaPref = String(p.FORMA_PREF || "").trim();
				// Para pedido vazio inclui vendedor na chave, replicando o GROUP BY
				// (data, pedido, vendedor) do SQL original — mantém avulsos separados por vendedor.
				const key0      = ped0 ? (dt + "|" + ped0) : (dt + "||v:" + String(p.VENDEDOR || "").trim());

				if (formaPref === "00" && valor < 0) {
					// Entrada de total real (balanceador negativo do PDV)
					_tot00Sums.set(key0, (_tot00Sums.get(key0) || 0) + Math.abs(valor));
					continue;
				}
				if (valor <= 0) continue;

				const formaNomeRaw = String(p.FORMA_NOME || "").trim();
				const formaNome    = formaNomeRaw.replace(/^cartao(?: +|$)/i, "").trim() || formaNomeRaw;
				const vendPag      = String(p.VENDEDOR   || "").trim();

				if (!_pagGroups.has(key0)) {
					_pagGroups.set(key0, { ped: ped0, vendedor: vendPag, total: 0,
					                       formas: [], formasValores: new Map() });
				}
				const grp = _pagGroups.get(key0);
				grp.total += valor;
				grp.formas.push(formaNome);
				grp.formasValores.set(formaNome, (grp.formasValores.get(formaNome) || 0) + valor);
				if (!grp.vendedor && vendPag) grp.vendedor = vendPag;
			}

			// Mapa: "YYYY-MM-DD|pedStripped" → total real (abs do '00')
			const _tot00Map = new Map();
			for (const [k, v] of _tot00Sums) { if (v > 0) _tot00Map.set(k, v); }

			// ── Pass 2: insere grupos no mapVendas ───────────────────────────────────────
			let contadorAvulso = 0;
			for (const [key0, grp] of _pagGroups) {
				const dt    = key0.split("|")[0];
				let   ped   = grp.ped;
				const valor = grp.total;
				if (valor <= 0) continue;

				if (!ped) { contadorAvulso++; ped = "REC-" + contadorAvulso; }
				const searchKey  = dt + "|" + ped;
				const primaryKey = idIndex.get(key0) || idIndex.get(searchKey);

				if (primaryKey && mapVendas.has(primaryKey)) {
					const v = mapVendas.get(primaryKey);
					v.total_pag += valor;
					v.formas.push(...grp.formas);
					if (!v.formasValores) v.formasValores = new Map();
					for (const [f, fv] of grp.formasValores)
						v.formasValores.set(f, (v.formasValores.get(f) || 0) + fv);
					if (v.modelo !== 55 && grp.vendedor && grp.vendedor !== "?") v.vendedor = grp.vendedor;
				} else {
					mapVendas.set(searchKey, {
						_dtKey: dt, vendedor: grp.vendedor, modelo: 99, numero: ped, caixa: "",
						total_nfce: 0, total_pag: valor, formas: grp.formas,
						formasValores: grp.formasValores, is_recebimento: true,
						// v3.33.0: número de uma gerencial sem total (ver _gerenciaisTotalZero)
						_gerZero: _gerenciaisTotalZero.get(searchKey) || null
					});
					idIndex.set(searchKey, searchKey);
				}
			}

			// ── RECONCILIAÇÃO: recebimento-fantasma de venda CONVERTIDA ─────────
			// (v2.7.0) Quando uma gerencial é CONVERTIDA em NFC-e/NF-e, os
			// pagamentos passam a apontar para o número do documento fiscal. Se o
			// casamento do Pass 2 falhar (idIndex não encontra a venda por
			// key0/searchKey), o "else" acima cria um registro-fantasma com
			// modelo 99 + is_recebimento — que aparecia na tela como uma venda à
			// parte, com o número da faixa da NFC-e (ex: 122158) e "Recebimento de
			// Título / Conta" nos itens. Pior que o visual: como
			// finalTotal = total_nfce > 0 ? total_nfce : total_pag, o fantasma
			// entrava no total do dia com o valor cheio, DUPLICANDO uma venda que
			// o documento fiscal já contabilizava.
			// Aqui esses fantasmas são reconciliados: se existir um documento
			// fiscal real de MESMO DIA e MESMO NÚMERO, o fantasma é absorvido por
			// ele (formas de pagamento preservadas) e removido da lista.
			// Seguro nos dois cenários possíveis:
			//   - documento fiscal existe  → fantasma some, valor contado uma vez;
			//   - não existe (recebimento avulso de verdade, sem conversão) → o
			//     registro é mantido intacto, nada é perdido.
			// A comparação normaliza zeros à esquerda porque numeração gerencial é
			// zero-padded e a fiscal não.
			{
				const _normNum = n => String(n || "").trim().replace(/^0+/, "");
				const _fiscalPorNumero = new Map(); // "dt|numero" → chave da venda real
				for (const [k, v] of mapVendas.entries()) {
					if (v.is_recebimento) continue;
					const n = _normNum(v.numero);
					if (!n) continue;
					_fiscalPorNumero.set((v._dtKey || "") + "|" + n, k);
				}
				let _absorvidos = 0;
				for (const [k, v] of [...mapVendas.entries()]) {
					if (!v.is_recebimento) continue;
					const n = _normNum(v.numero);
					if (!n) continue;
					const kAlvo = _fiscalPorNumero.get((v._dtKey || "") + "|" + n);
					if (!kAlvo || kAlvo === k) continue;
					const alvo = mapVendas.get(kAlvo);
					if (!alvo) continue;
					// Absorve o pagamento no documento fiscal. Quando o fiscal já tem
					// total_nfce > 0, somar total_pag é inócuo (finalTotal prefere
					// total_nfce); quando não tem, é justamente o que dá o valor certo.
					alvo.total_pag = (alvo.total_pag || 0) + (v.total_pag || 0);
					if (v.formas && v.formas.length) alvo.formas.push(...v.formas);
					if (v.formasValores) {
						if (!alvo.formasValores) alvo.formasValores = new Map();
						for (const [f, fv] of v.formasValores)
							alvo.formasValores.set(f, (alvo.formasValores.get(f) || 0) + fv);
					}
					mapVendas.delete(k);
					_absorvidos++;
				}
				if (_absorvidos && _DEBUG_LOG) {
					console.log(`  >> reconciliacao: ${_absorvidos} recebimento(s) de venda convertida absorvido(s) pelo documento fiscal`);
				}
			}


			const altMap      = new Map();
			const vendAltMap  = new Map();
			const horaAltMap  = new Map();
			const altTotalMap = new Map(); // soma itens não-cancelados (total real)
			const altItensMap = new Map(); // detalhes completos: {desc,qtd,total,cancelado}

			if (rrAlt.e) _falhasLeitura.push({ fonte: "ALTERACA (itens das gerenciais)", detalhe: String(rrAlt.e.message || rrAlt.e) });
			if (!rrAlt.e && rrAlt.rows && rrAlt.rows.length) {
				for (const row of rrAlt.rows) {
					const ped = String(row.PED ?? "").trim().replace(/^0+/, "");
					if (!ped) continue;

					const searchKey  = toISO(row.DATA) + "|" + ped;
					if (_aliasesGerencialAbsorvida.has(searchKey)) continue; // itens vêm do ITENS001 da NF-e que absorveu a gerencial
					const primaryKey = idIndex.get(searchKey) || searchKey;

					const vAlt = String(row.VENDEDOR_ALT || "").trim();
					if (vAlt && vAlt !== "?" && !vendAltMap.has(primaryKey)) vendAltMap.set(primaryKey, vAlt);

					const hAlt = String(row.HORA_ALT || "").trim();
					if (hAlt && !horaAltMap.has(primaryKey)) horaAltMap.set(primaryKey, hAlt);

					const desc        = String(row.DESCRICAO || "").trim();
					const isCancelado = /cancelad/i.test(desc) || desc === "<CANCELADO>";
					const qtd         = fmtQtd(row.QUANTIDADE);
					const itemTotal   = (_temPrecoAlt && row.TOTAL_ITEM !== null && row.TOTAL_ITEM !== undefined)
						? Number(row.TOTAL_ITEM) : null;

					// Acumula total real (excluindo cancelados)
					if (!isCancelado && itemTotal !== null && Number.isFinite(itemTotal)) {
						altTotalMap.set(primaryKey, (altTotalMap.get(primaryKey) || 0) + itemTotal);
					}

					if (!desc) continue;

					// altItensMap — apenas itens não-cancelados (cancelados ignorados globalmente)
					if (!isCancelado) {
						if (!altItensMap.has(primaryKey)) altItensMap.set(primaryKey, []);
						const _itemAlt = {
							desc,
							qtd,
							total: (itemTotal !== null && Number.isFinite(itemTotal)) ? itemTotal : null,
							cancelado: false
						};
						const _codAlt = String(row.COD_ITEM ?? "").trim();
						if (_codAlt) _itemAlt.cod = _codAlt;   // só para achar o grupo do produto; sai antes do JSON (ver "Grupos de produto")
						altItensMap.get(primaryKey).push(_itemAlt);
					}

					// altMap (string) — chips e busca: também exclui cancelados
					if (!isCancelado) {
						if (!altMap.has(primaryKey)) altMap.set(primaryKey, []);
						altMap.get(primaryKey).push(qtd + "x " + desc);
					}
				}
			}

			// ── v3.33.0: gerencial "Finalizada - Aguardando Documento Fiscal" ─────
			// O PDV grava TOTAL = 0 na tabela nfce até emitir a nota; o pagamento existe e os
			// itens também. Antes isso aparecia como "Recebimento de Título / Conta" (tipo
			// Recebimento, com hora/caixa errados). Agora, com itens não cancelados, volta a ser
			// a venda gerencial, com hora, caixa e cliente da própria linha. O total não muda
			// (o de gerencial já vem da soma dos itens). Sem itens, continua recebimento.
			for (const [kZ, vZ] of mapVendas.entries()) {
				if (!vZ.is_recebimento || !vZ._gerZero) continue;
				const itsZ = altItensMap.get(kZ);
				if (!itsZ || !itsZ.length) { delete vZ._gerZero; continue; }
				const gZ = vZ._gerZero;
				vZ.is_recebimento = false;
				if (gZ.hora) vZ.hora = gZ.hora;
				if (gZ.caixa) vZ.caixa = gZ.caixa;
				if ((!vZ.vendedor || vZ.vendedor === "?") && gZ.vendedor) vZ.vendedor = gZ.vendedor;
				if (gZ.cliente) vZ.cliente = gZ.cliente;
				if (gZ.natureza) vZ.natureza = gZ.natureza;
				delete vZ._gerZero;
				if (_DEBUG_LOG) console.log("  >> gerencial " + vZ.numero + " sem total na nfce (aguardando documento fiscal) reconhecida pelo pagamento e pelos itens");
			}

			// ── ITENS001: itens das NF-e ────────────────────────────────────
			try {
				if (_vendaNfeKey && _vendaNfeKey.size > 0) {
					const _camI = await camposTabela("ITENS001");
					if (_camI.has("NUMERONF") && _camI.has("DESCRICAO")) {
						const _cIq  = _camI.has("QUANTIDADE") ? "cast(i.QUANTIDADE as double precision)" : "1";
						// Campo de preço: TOTAL > PRECO*QTD > UNITARIO*QTD > null
						const _cIp  = _camI.has("TOTAL")     ? "cast(i.TOTAL as double precision)"
						            : _camI.has("PRECO")     ? "cast(i.PRECO as double precision) * " + (_camI.has("QUANTIDADE") ? "cast(i.QUANTIDADE as double precision)" : "1")
						            : _camI.has("UNITARIO") ? "cast(i.UNITARIO as double precision) * " + (_camI.has("QUANTIDADE") ? "cast(i.QUANTIDADE as double precision)" : "1")
						            : "cast(null as double precision)";
						const _rI = await query(db, `
							SELECT cast(i.NUMERONF as varchar(30)) as NF_I,
							       ${_txt("i.DESCRICAO", 120)} as DESC_I,
							       ${_cIq} as QTD_I,
							       ${_cIp} as PRECO_I,
							       ${_camI.has("CODIGO") ? "cast(i.CODIGO as varchar(40))" : "cast(null as varchar(40))"} as COD_I
							FROM ITENS001 i
							INNER JOIN VENDAS v ON v.NUMERONF = i.NUMERONF
							WHERE cast(v.SAIDAD as date) BETWEEN cast(? as date) AND cast(? as date)
							  AND cast(v.MODELO as varchar(5)) = '55'
							  AND v.TOTAL > 0
						`, [dataInicioISO, dataFimISO]);
						tick("ITENS001");
						if (_rI.e) _falhasLeitura.push({ fonte: "ITENS001 (itens das NF-e)", detalhe: String(_rI.e.message || _rI.e) });
						if (!_rI.e && _rI.rows) {
							for (const it of _rI.rows) {
								const _nfI   = String(it.NF_I   || "").trim();
								const _descI = String(it.DESC_I || "").trim();
								if (!_descI) continue;
								const _keyI  = _vendaNfeKey.get(_nfI);
								if (!_keyI) continue;
								const _qtdI  = fmtQtd(it.QTD_I || 1);
								const _precoI = (it.PRECO_I !== null && it.PRECO_I !== undefined)
								? Number(it.PRECO_I) : null;
								// altMap (string) — chips e busca
								if (!altMap.has(_keyI)) altMap.set(_keyI, []);
								altMap.get(_keyI).push(_qtdI + "x " + _descI);
								// altItensMap — detalhes com preço para o modal
								if (!altItensMap.has(_keyI)) altItensMap.set(_keyI, []);
								const _itemNfe = {
									desc: _descI, qtd: _qtdI,
									total: (_precoI !== null && Number.isFinite(_precoI)) ? _precoI : null,
									cancelado: false
								};
								const _codNfe = String(it.COD_I ?? "").trim();
								if (_codNfe) _itemNfe.cod = _codNfe;
								altItensMap.get(_keyI).push(_itemNfe);
							}
						}
					}
				}
			} catch(eI) { console.log("AVISO ITENS001: " + eI.message); _falhasLeitura.push({ fonte: "ITENS001 (itens das NF-e)", detalhe: String(eI.message || eI) }); }

			// ── Grupos de produto (v3.43.0): só SELECT, e nunca derruba a geração ───────────────────────────
			// 1) a lista dos grupos cadastrados no banco (ESTOQUE), para escolher em Configurações → Descontos por grupo;
			// 2) com limites por grupo configurados, o grupo de cada item vendido, achado pelo código do produto
			//    (consulta só dos códigos que aparecem nas vendas, em lotes, pela chave da tabela de produtos).
			// Banco sem a tabela ou sem a coluna de grupo: a lista sai vazia e o relatório segue igual.
			let gruposProduto = [];
			let _motivoSemGrupo = "";
			// Diagnóstico mostrado em Configurações quando a lista fica vazia (só nomes de coluna e de tabela, nunca dados).
			const gruposDiag = { coluna: "", motivo: "", colunas: [], tabelas: [], colunasEstoque: [], todasTabelas: [], candidatas: [], fonte: "" };
			let _mapaGrp = null;   // código do grupo -> nome, quando o vínculo é por código (coluna de ESTOQUE ou tabela de grupos)
			let _fonteGrp = "";    // de onde saem os grupos (texto para a janela de Configurações)
			const _normCod = c => String(c).trim().replace(/^0+(?=\d)/, "");
			// Chave de comparação entre ESTOQUE e a tabela de grupos: serve tanto para código quanto para o nome do grupo (maiúsculas e espaços não diferenciam).
			const _chave = c => _normCod(c).replace(/\s+/g, " ").toUpperCase();
			// v3.49.0: banco cuja tabela ESTOQUE não tem coluna com nome de grupo. Procura uma tabela de grupos (nome parecido com
			// grupo, categoria, departamento, seção, setor, família, classe ou linha) e a coluna de ESTOQUE, de qualquer nome, cujos
			// valores batem com a chave dessa tabela (pelo menos 80 %). Só SELECT; nomes de colunas e tabelas vêm do próprio banco
			// (validados por IDENTIFICADOR_SQL_SEGURO) e há um limite de tempo, para nunca atrasar a geração.
			// Com "dica" (resultado de uma geração anterior, guardado em grupos-descoberta.json), só relê os nomes da tabela de grupos.
			const _descobrirGrupoPorTabela = async (camEst, diag, dica) => {
				const inicio = Date.now(), LIMITE_MS = 6000, estourou = () => Date.now() - inicio > LIMITE_MS;
				if (dica) {
					const t = String(dica.tabela || ""), k = String(dica.chave || ""), n = String(dica.nome || ""), c = String(dica.campo || "");
					if (![t, k, n, c].every(x => IDENTIFICADOR_SQL_SEGURO.test(x)) || !camEst.has(c)) return null;
					const cs = await camposTabela(t);
					if (!cs.has(k) || !cs.has(n)) return null;
					const rl = await query(db, `select first 5000 ${_txt("trim(" + k + ")", 80)} as LK, ${_txt("trim(" + n + ")", 80)} as LN from ${t}`, []);
					if (rl.e || !rl.rows || !rl.rows.length) return null;
					const m = new Map();
					for (const r of rl.rows) { const nome = String(r.LN ?? "").replace(/\s+/g, " ").trim().slice(0, 80), ch = _chave(r.LK ?? ""); if (ch && nome) m.set(ch, nome); }
					return m.size ? { campo: c, mapa: m, tabela: t, chave: k, nome: n } : null;
				}
				const RE_TAB = /GRU|GRP|CATEG|DEPART|DPTO|SECAO|SECO|SETOR|FAMIL|CLASSE|LINHA/;
				const RE_CHAVE = /^(ID|COD|CODIGO)$|^(ID|COD)[A-Z0-9_]*$|(ID|COD|CODIGO)$/;
				const RE_NOME = /^(NOME|DESCRICAO|DESC|DESCR|DENOMINACAO|GRUPO|TITULO)$|NOME|DESCR/;
				const RE_IGNORA = /^(CODIGO|DESCRICAO)$|PRECO|VALOR|CUSTO|QTD|QUANT|SALDO|DATA|HORA|NCM|CST|CFOP|ICMS|BARRA|EAN|OBS|LUCRO|MARGEM|PESO|ALIQ/;
				const rt = await query(db, "select trim(rdb$relation_name) as T from rdb$relations where coalesce(rdb$system_flag,0)=0 and rdb$view_blr is null", []);
				if (rt.e) return null;
				const todas = (rt.rows || []).map(r => String(r.T ?? "").trim().toUpperCase()).filter(t => IDENTIFICADOR_SQL_SEGURO.test(t));
				diag.todasTabelas = todas.slice(0, 150);
				const candidatas = todas.filter(t => RE_TAB.test(t) && t !== "ESTOQUE").slice(0, 12);
				diag.tabelas = candidatas;
				const fontes = [];
				for (const t of candidatas) {
					if (estourou()) break;
					const cs = [...(await camposTabela(t))];
					diag.candidatas.push({ tabela: t, colunas: cs.slice(0, 30) });
					const n = cs.find(c => RE_NOME.test(c) && !RE_CHAVE.test(c)) || cs.find(c => RE_NOME.test(c));
					if (!n) continue;
					// Chaves possíveis: colunas de código e, por último, o próprio nome (há bancos em que ESTOQUE guarda o NOME do grupo, sem código).
					for (const k of cs.filter(c => RE_CHAVE.test(c) && c !== n).slice(0, 3).concat(n)) {
						if (estourou()) break;
						const rl = await query(db, `select first 5000 ${_txt("trim(" + k + ")", 80)} as LK, ${_txt("trim(" + n + ")", 80)} as LN from ${t}`, []);
						if (rl.e || !rl.rows || !rl.rows.length) continue;
						const m = new Map();
						for (const r of rl.rows) { const nome = String(r.LN ?? "").replace(/\s+/g, " ").trim().slice(0, 80), ch = _chave(r.LK ?? ""); if (ch && nome) m.set(ch, nome); }
						if (m.size) fontes.push({ t, k, n, mapa: m });
					}
				}
				if (!fontes.length) return null;
				let melhor = null;
				// Colunas com nome sugestivo primeiro, para não estourar o tempo antes de chegar nelas.
				const RE_PREF = /GRU|GRP|CATEG|DEPART|SETOR|FAMIL|SECAO|^NOME$/;
				const colunasEst = [...camEst].filter(x => !RE_IGNORA.test(x));
				colunasEst.sort((a, b) => Number(RE_PREF.test(b)) - Number(RE_PREF.test(a)));
				for (const c of colunasEst.slice(0, 80)) {
					if (estourou()) break;
					const rv = await query(db, `select first 2001 distinct ${_txt("trim(" + c + ")", 80)} as GRP from ESTOQUE where ${c} is not null`, []);
					if (rv.e || !rv.rows || !rv.rows.length || rv.rows.length > 2000) continue;
					const vals = new Set(rv.rows.map(r => _chave(r.GRP ?? "")).filter(Boolean));
					if (!vals.size) continue;
					for (const f of fontes) {
						let ok = 0;
						for (const v of vals) if (f.mapa.has(v)) ok++;
						const razao = ok / vals.size;
						if (ok < 1 || razao < 0.8) continue;
						const pontos = razao * 100 + (/GRU|GRP/.test(f.t) ? 10 : 0) + (/GRU|GRP|CATEG|DEPART|SETOR|FAMIL/.test(c) ? 5 : 0) + Math.min(ok, 50) / 50;
						if (!melhor || pontos > melhor.pontos) melhor = { pontos, campo: c, mapa: f.mapa, tabela: f.t, chave: f.k, nome: f.n };
					}
				}
				return melhor;
			};
			try {
				const _camEst = await camposTabela("ESTOQUE");
				gruposDiag.colunasEstoque = [..._camEst].slice(0, 150);
				const _RE_GRUPO = /GRUP|CATEG|DEPART|SECAO|SECO|SETOR|FAMIL/;
				const _RE_FISCAL = /ICMS|TRIB|FISC|NCM|CST|CFOP/;   // colunas fiscais com nome parecido com grupo (ex.: GRUPO_ICMS) nunca servem de grupo de produto
				gruposDiag.colunas = [..._camEst].filter(c => _RE_GRUPO.test(c)).slice(0, 12);
				// Nomes conhecidos primeiro; depois, a primeira coluna cujo nome lembra grupo, categoria, departamento, seção, setor ou família.
				let _campoGrp = ["GRUPO", "GRUPOPRODUTO", "GRUPO_PRODUTO", "NOMEGRUPO", "NOME_GRUPO", "CATEGORIA", "DEPARTAMENTO", "SECAO", "SETOR", "FAMILIA", "SUBGRUPO"].find(c => _camEst.has(c)) || gruposDiag.colunas.find(c => !_RE_FISCAL.test(c));
				if (!_campoGrp && _camEst.size && _camEst.has("CODIGO")) {
					try {
						// A procura varre colunas de ESTOQUE; como o gerador roda a cada venda, o resultado fica em grupos-descoberta.json
						// (achou: vale 12 h; não achou: 20 min; muda de assinatura se as colunas de ESTOQUE mudarem).
						const _arqDesc = require("node:path").join(__dirname, "grupos-descoberta.json");
						const _assin = "v2|" + [..._camEst].sort().join(",");   // "v2": a ligação pelo nome do grupo refaz a procura já guardada
						let _cacheD = null;
						try { _cacheD = JSON.parse(require("node:fs").readFileSync(_arqDesc, "utf8")); } catch (_) { _cacheD = null; }
						const _idade = _cacheD && Number.isFinite(_cacheD.em) ? Date.now() - _cacheD.em : Infinity;
						let _achado = null, _usouCache = false;
						if (_cacheD && _cacheD.assinatura === _assin && _cacheD.achado && _idade >= 0 && _idade < 12 * 3600 * 1000) {
							_achado = await _descobrirGrupoPorTabela(_camEst, gruposDiag, _cacheD.achado);
							_usouCache = !!_achado;
						} else if (_cacheD && _cacheD.assinatura === _assin && !_cacheD.achado && _idade >= 0 && _idade < 20 * 60 * 1000 && _cacheD.diag) {
							for (const k of ["tabelas", "todasTabelas", "candidatas"]) if (Array.isArray(_cacheD.diag[k])) gruposDiag[k] = _cacheD.diag[k];
							_usouCache = true;
						}
						if (!_usouCache) {
							_achado = await _descobrirGrupoPorTabela(_camEst, gruposDiag);
							tentarSilencioso(() => {
								const _tmpD = _arqDesc + ".tmp";
								const _obj = { em: Date.now(), assinatura: _assin, achado: _achado ? { campo: _achado.campo, tabela: _achado.tabela, chave: _achado.chave, nome: _achado.nome } : null,
									diag: _achado ? null : { tabelas: gruposDiag.tabelas, todasTabelas: gruposDiag.todasTabelas, candidatas: gruposDiag.candidatas } };
								require("node:fs").writeFileSync(_tmpD, JSON.stringify(_obj), "utf8");
								require("node:fs").renameSync(_tmpD, _arqDesc);
							});
						}
						if (_achado) {
							_campoGrp = _achado.campo; _mapaGrp = _achado.mapa;
							_fonteGrp = "tabela " + _achado.tabela + " (chave " + _achado.chave + ", nome " + _achado.nome + "), ligada pela coluna " + _achado.campo + " de ESTOQUE";
							console.log("GRUPOS: os grupos de produto saem da " + _fonteGrp + ".");
						}
					} catch (eDesc) { console.log("AVISO GRUPOS: a procura da tabela de grupos falhou (" + String((eDesc && eDesc.message) || eDesc).slice(0, 120) + ")."); }
				}
				if (!_camEst.size) _motivoSemGrupo = "a tabela ESTOQUE não foi encontrada ou não tem colunas legíveis";
				else if (!_campoGrp) _motivoSemGrupo = "a tabela ESTOQUE não tem coluna de grupo de produto e nenhuma tabela de grupos foi ligada aos produtos";
				else if (!_camEst.has("CODIGO")) _motivoSemGrupo = "a tabela ESTOQUE não tem a coluna CODIGO para ligar o item ao grupo";
				gruposDiag.coluna = _campoGrp || "";
				if (_campoGrp) {
					const _selGrp = _txt("trim(" + _campoGrp + ")", 80);
					const _rGrp = await query(db, `select distinct ${_selGrp} as GRP from ESTOQUE where ${_campoGrp} is not null`, []);
					if (_rGrp.e) { _motivoSemGrupo = "a consulta dos grupos foi recusada pelo banco"; console.log("AVISO GRUPOS: não foi possível listar os grupos de produto (" + String(_rGrp.e.message || _rGrp.e).slice(0, 160) + ")."); }
					else {
						const _brutos = [];
						for (const r of _rGrp.rows || []) { const g = String(r.GRP ?? "").replace(/\s+/g, " ").trim().slice(0, 80); if (g) _brutos.push(g); }
						// Coluna só com números: são códigos de grupo; os nomes ficam em outra tabela (GRUPOS, CATEGORIAS etc.).
						if (!_mapaGrp && _brutos.length && _brutos.every(g => /^\d+$/.test(g))) {
							try {
								const _rt = await query(db, "select trim(rdb$relation_name) as T from rdb$relations where coalesce(rdb$system_flag,0)=0 and rdb$view_blr is null", []);
								const _tabs = (_rt.rows || []).map(r => String(r.T ?? "").trim().toUpperCase()).filter(t => IDENTIFICADOR_SQL_SEGURO.test(t) && _RE_GRUPO.test(t) && t !== "ESTOQUE");
								gruposDiag.tabelas = _tabs.slice(0, 12);
								for (const t of _tabs) {
									const cs = await camposTabela(t);
									const k = ["ID", "CODIGO", "COD", "IDGRUPO", "CODGRUPO", "ID_GRUPO", "COD_GRUPO"].find(c => cs.has(c));
									const n = ["NOME", "DESCRICAO", "GRUPO", "NOMEGRUPO", "NOME_GRUPO", "DESCRICAOGRUPO", "DESCR", "CATEGORIA"].find(c => cs.has(c));
									if (!k || !n) continue;
									const _rl = await query(db, `select cast(${k} as varchar(40)) as LK, ${_txt("trim(" + n + ")", 80)} as LN from ${t}`, []);
									if (_rl.e || !_rl.rows || !_rl.rows.length) continue;
									const m = new Map();
									for (const r of _rl.rows) { const nome = String(r.LN ?? "").replace(/\s+/g, " ").trim().slice(0, 80); if (nome) m.set(_chave(r.LK), nome); }
									if (_brutos.some(g => m.has(_chave(g)))) { _mapaGrp = m; break; }
								}
							} catch (eTab) { console.log("AVISO GRUPOS: não foi possível procurar a tabela com os nomes dos grupos (" + String((eTab && eTab.message) || eTab).slice(0, 120) + ")."); }
							if (!_mapaGrp) console.log("AVISO GRUPOS: a coluna " + _campoGrp + " guarda só códigos numéricos e a tabela com os nomes dos grupos não foi encontrada; a lista mostra \"Grupo <código>\".");
						}
						// Sem a tabela de nomes, o código vira "Grupo 12": o usuário escolhe na lista em vez de digitar.
						const _nomeGrp = g => _mapaGrp ? (_mapaGrp.get(_chave(g)) || "") : (/^\d+$/.test(g) ? "Grupo " + _normCod(g) : g);
												const _vistosGrp = new Set();
						for (const b of _brutos) {
							const g = _nomeGrp(b);
							if (g && !_vistosGrp.has(g.toUpperCase())) { _vistosGrp.add(g.toUpperCase()); gruposProduto.push(g); }
						}
						gruposProduto.sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
						gruposProduto = gruposProduto.slice(0, 500);
						if (!_brutos.length && !_motivoSemGrupo) _motivoSemGrupo = "a coluna " + _campoGrp + " da tabela ESTOQUE está vazia";
					}
					if (cfgLimitesDesconto.grupos.length && _camEst.has("CODIGO")) {
						const _codigos = new Set();
						for (const lista of altItensMap.values()) for (const it of lista) if (it.cod) { _codigos.add(_normCod(it.cod)); _codigos.add(String(it.cod).trim()); }
						const _porCodigo = new Map(), _lista = [..._codigos];
						for (let k = 0; k < _lista.length; k += 80) {
							const parte = _lista.slice(k, k + 80);
							const _rc = await query(db, `select cast(CODIGO as varchar(40)) as COD, ${_selGrp} as GRP from ESTOQUE where CODIGO in (${parte.map(() => "?").join(",")})`, parte);
							if (_rc.e) { console.log("AVISO GRUPOS: não foi possível ler o grupo de parte dos produtos (" + String(_rc.e.message || _rc.e).slice(0, 160) + ")."); continue; }
							for (const r of _rc.rows || []) { let g = String(r.GRP ?? "").replace(/\s+/g, " ").trim(); if (g && _mapaGrp) g = _mapaGrp.get(_chave(g)) || g; else if (g && /^\d+$/.test(g)) g = "Grupo " + _normCod(g); if (g) _porCodigo.set(_normCod(r.COD), g); }
						}
						for (const lista of altItensMap.values()) for (const it of lista) { const g = it.cod ? _porCodigo.get(_normCod(it.cod)) : null; if (g) it.grupo = g; }
					}
				}
			} catch (eGrp) { console.log("AVISO GRUPOS: " + (eGrp && eGrp.message || eGrp)); _motivoSemGrupo = "a leitura dos grupos de produto falhou (" + String(eGrp && eGrp.message || eGrp).slice(0, 120) + ")"; }
			gruposDiag.motivo = gruposProduto.length ? "" : (_motivoSemGrupo || "nenhum grupo de produto cadastrado foi encontrado");
			gruposDiag.fonte = _fonteGrp;
			// v3.43.5: com limites de desconto configurados, conta os itens que ficaram sem grupo e avisa (log e auto-teste),
			// em vez de simplesmente não alertar nenhum desconto desses itens.
			if (cfgLimitesDesconto.grupos.length) {
				for (const lista of altItensMap.values()) for (const it of lista) { _semGrupo.itens++; if (!it.grupo) _semGrupo.semGrupo++; }
				_semGrupo.motivo = _motivoSemGrupo;
				if (_semGrupo.semGrupo > 0) console.log("AVISO GRUPOS: " + _semGrupo.semGrupo + " de " + _semGrupo.itens + " item(ns) ficaram sem grupo de produto" + (_motivoSemGrupo ? " (" + _motivoSemGrupo + ")" : "") + "; o limite por grupo não os alcança (valem só os demais itens, se houver limite para eles).");
			}
			for (const lista of altItensMap.values()) for (const it of lista) delete it.cod;   // o código não vai para o relatório

			// ── DEDUPLICAÇÃO NF-e ──────────────────────────────────────────────
			// Problema: NFCE e VENDAS podem gerar duas entradas para a mesma NF-e
			// quando os números não batem exatamente após normalização de zeros.
			// Estratégia: agrupar entradas modelo=55 por (data + total arredondado),
			// e quando há par com mesmo total, mesclar a menos completa na mais
			// completa (mais campos preenchidos = ganha), removendo a duplicada.
			// Entradas is_recebimento nunca participam da deduplicação.
			{
				const _nfe55 = [];
				for (const [k, v] of mapVendas.entries()) {
					if (v.modelo === 55 && !v.is_recebimento) _nfe55.push([k, v]);
				}
				// Agrupa por data + total arredondado (centavos)
				const _grpNfe = new Map();
				for (const [k, v] of _nfe55) {
					const _gk = (v._dtKey||"") + "|" + Math.round((v.total_nfce||v.total_pag||0)*100);
					if (!_grpNfe.has(_gk)) _grpNfe.set(_gk, []);
					_grpNfe.get(_gk).push([k, v]);
				}
				for (const [, pares] of _grpNfe.entries()) {
					if (pares.length < 2) continue;
					// CORREÇÃO (v3.0.0) — perda de venda: antes, QUALQUER grupo de NF-e com
					// mesma data + mesmo valor era fundido num único registro. Duas NF-e
					// DISTINTAS com o mesmo total no dia (comum em varejo: produto de preço
					// fixo, ex.: R$ 90,00 vendido duas vezes, clientes e horários diferentes)
					// viravam uma só, e o valor da outra sumia do total do dia. A fusão só é
					// legítima para o caso que este bloco foi criado para resolver: a MESMA
					// NF-e vinda de duas fontes (tabela nfce + tabela VENDAS) com números que
					// não casam. Portanto só funde o par 1-para-1 {1 da nfce, 1 de VENDAS};
					// qualquer outro arranjo é ambíguo e NADA é removido.
					const _daNfce   = pares.filter(([, pv]) => pv._fonte === "nfce").length;
					const _daVendas = pares.filter(([, pv]) => pv._fonte === "vendas").length;
					if (pares.length !== 2 || _daNfce !== 1 || _daVendas !== 1) {
						_dedupAmbiguos.push(pares.map(([k]) => k));
						console.log("AVISO DEDUP NF-e: " + pares.length + " NF-e com mesma data/valor (" + pares.map(([k]) => k).join(", ") + ") — mantidas separadas: não há como provar que são o mesmo documento.");
						continue;
					}
					// Pontua cada entrada: +1 por campo preenchido relevante
					const pontos = pares.map(([k, v]) =>
						(v.cliente  ? 2 : 0) +
						(v.natureza ? 2 : 0) +
						(v.hora     ? 1 : 0) +
						(v.vendedor && v.vendedor !== "?" ? 1 : 0) +
						(v.formas && v.formas.length > 0 ? 1 : 0)
					);
					// Ordena: mais completo primeiro
					const ordenados = pares.map((p, i) => ({p, pt: pontos[i]}))
						.sort((a, b) => b.pt - a.pt);
					const [principal] = ordenados[0].p;
					const pvPrincipal = mapVendas.get(principal);
					// Mescla dados dos duplicados para o principal e remove os extras
					for (let di = 1; di < ordenados.length; di++) {
						const [kDup, vDup] = ordenados[di].p;
						if (!pvPrincipal.cliente  && vDup.cliente)  pvPrincipal.cliente  = vDup.cliente;
						if (!pvPrincipal.natureza && vDup.natureza) pvPrincipal.natureza = vDup.natureza;
						if (!pvPrincipal.hora     && vDup.hora)     pvPrincipal.hora     = vDup.hora;
						if ((!pvPrincipal.vendedor || pvPrincipal.vendedor === "?") && vDup.vendedor && vDup.vendedor !== "?")
							pvPrincipal.vendedor = vDup.vendedor;
						if (vDup.formas && vDup.formas.length > 0)
							pvPrincipal.formas.push(...vDup.formas);
						// Propaga valores por forma do duplicado
						if (vDup.formasValores) {
							if (!pvPrincipal.formasValores) pvPrincipal.formasValores = new Map();
							for (const [f, fv] of vDup.formasValores)
								pvPrincipal.formasValores.set(f, (pvPrincipal.formasValores.get(f) || 0) + fv);
						}
						// Transfere itens do altMap se o principal não tem
						if (!altMap.has(principal) && altMap.has(kDup))
							altMap.set(principal, [...(altMap.get(kDup) || [])]); // spread: sem array compartilhado
						_dedupFundidas.push({ de: kDup, para: principal, total: vDup.total_nfce || vDup.total_pag || 0 });
						console.log("DEDUP NF-e: mesclado " + kDup + " → " + principal);
						mapVendas.delete(kDup);
					}
				}
			}

			// Venda que vai para a tela é ATIVA no cache de hora, mesmo que outra linha
			// com a mesma chave (número repetido, NFC-e ainda sem número próprio)
			// esteja cancelada/convertida. "Recebimento" (pagamento sem venda) não
			// conta: sobra de uma gerencial cancelada não a faz parecer ativa.
			for (const [k, v] of mapVendas) if (!v.is_recebimento && _situacaoCache.get(k)) _situacaoCache.set(k, null);

			const linhas = [];
			const _chaveLinha = new Map(); // linha -> chave do mapVendas ("dt|número"), uso interno
			const _linhasComHoraGerencial = new Set(); // documentos que já mostram a hora da gerencial


			// _normForma fora do loop — evita recriar a função a cada iteração
			const _normForma = s => String(s || "").replace(/^cartao(?: +|$)/i, "").trim();
			for (const [key, v] of mapVendas.entries()) {
				// Para Gerencial (modelo 99): o total SEMPRE vem da soma real dos itens
				// do ALTERACA (exclui cancelados) quando disponível — é o valor cobrado
				// após todas as alterações/cancelamentos de itens. total_nfce pode refletir
				// o valor original da abertura do cupom, ANTES de alterações.
				// Fallback 1: abs('00 Total') do PAGAMENT, se maior que o atual.
				// Fallback 2: total_nfce (campo da tabela NFCE), como último recurso.
				// NFC-e (65) e NF-e (55) têm total_nfce confiável — não corrigidos aqui.
				if (v.modelo === 99) {
					const _tAlt = altTotalMap.get(key);
					const _t00  = _tot00Map.get(key);
					if (_tAlt && _tAlt > 0) {
						// Soma de itens ALTERACA é sempre preferida — é o valor real cobrado
						v.total_nfce = 0;
						v.total_pag  = _tAlt;
					} else {
						// Sem itens com preço no ALTERACA — tenta abs('00') do PAGAMENT
						const _base = v.total_nfce > 0 ? v.total_nfce : v.total_pag;
						if (_t00 && _t00 > _base) {
							v.total_nfce = 0;
							v.total_pag  = _t00;
						}
						// Caso contrário, mantém total_nfce (campo da tabela)
					}
				}
				let finalTotal = v.total_nfce > 0 ? v.total_nfce : v.total_pag;
				if (finalTotal <= 0) continue;

				let finalVendedor = v.vendedor;
				if (!finalVendedor || finalVendedor === "?") finalVendedor = vendAltMap.get(key) || "";
				// RÓTULO (v2.7.3): quando a NFC-e ainda não foi autorizada pela SEFAZ,
				// "(sem vendedor)" dá a entender que a informação não existe — quando
				// na verdade ela só ainda não chegou. Um rótulo explícito evita que o
				// operador ache que a venda está com problema ou incompleta.
				if (!finalVendedor || finalVendedor === "?") {
					finalVendedor = v.pendente_autorizacao ? "(aguardando autorização)" : "(sem vendedor)";
				}


				let numeroDisplay = v.numero;
				if (/^\d+$/.test(numeroDisplay) && numeroDisplay.length < 6) numeroDisplay = numeroDisplay.padStart(6, "0");

				let tItens = "";
				if (v.is_recebimento) {
					tItens = "⤷ Recebimento de Título / Conta";
				} else {
					const arrItens = altMap.get(key);
					if (arrItens && arrItens.length) {
						tItens = arrItens.map(i => "⤷ " + i).join("\n");
					}
				}

				let finalHora = v.hora || horaAltMap.get(key) || "";

				// ── Correção de relógio do PDV ────────────────────────────────────────
				// Regra (v2.7.5), igual nos dois lados do sistema:
				//   diffMin > 0            → futuro    : corrige para a hora atual
				//   0 ≥ diff ≥ −3min       → range ok  : aceita como está, grava OK no cache
				//   −3min > diff ≥ −60min  → corrigível: corrige para a hora atual
				//   diff < −60min          → ignorado  : fora da janela, sem ação
				// A janela de 1 hora casa com _HORA_GERENCIAL_JANELA_MS de
				// servidor-relatorio.js — se os dois divergirem, existe uma faixa em
				// que um lado corrige e o outro não, e a venda parece "pular" de
				// horário conforme quem processou por último.
				// Venda convertida: vale a hora da gerencial (a já fixada no cache, quando houver). Hora
				// no futuro sem hora fixada não é aproveitada e segue a regra de relógio abaixo.
				let _horaOrigem = "";
				if (v.origem_gerencial && v.modelo !== 99) {
					const _bruto = v._dtKey === _hojeISO ? _horaCache[v.origem_gerencial.chave] : undefined;
					const _fixada = _bruto !== undefined ? _normalizarEntradaHoraCache(_bruto) : null;
					const _temFixada = !!(_fixada && /^\d{2}:\d{2}/.test(_fixada.hora));
					const _h = _temFixada ? _fixada.hora : String(v.origem_gerencial.hora || "");
					if (/^\d{2}:\d{2}/.test(_h) && (_temFixada || v._dtKey !== _hojeISO || _h.substring(0, 5) <= horaGeradaBR)) _horaOrigem = _h;
				}
				if (_horaOrigem) {
					finalHora = _horaOrigem;
					// A venda continua registrada no cache de hora (sem buraco na numeração).
					if (v._dtKey === _hojeISO && _horaCache[key] === undefined) {
						_definirHoraCache(key, { tipo: _tipoDoModelo(v.modelo), hora: HORA_CACHE_OK });
					}
				}

				if (!_horaOrigem && finalHora && v._dtKey === _hojeISO) {
					const _hh5 = String(finalHora).substring(0, 5);
					if (/^\d{2}:\d{2}$/.test(_hh5)) {
						const _toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
						const _diffMin = _toMin(_hh5) - _toMin(horaGeradaBR);
						// FORMATO FIX: _horaCache guarda {tipo,hora} (ou string solta legada)
						// — ver _normalizarEntradaHoraCache. "tipo" identifica a categoria da
						// venda (nfc-e/nf-e/gerencial) para permitir ordenar o arquivo do
						// cache por categoria ao salvar (_ordenarHoraCache).
						const _cachedRaw = _horaCache[key];
						const _cached = _cachedRaw !== undefined ? _normalizarEntradaHoraCache(_cachedRaw) : null;
						const _tipoVenda = v.modelo === 65 ? "nfce" : v.modelo === 55 ? "nfe" : v.modelo === 99 ? "gerencial" : "desconhecido";
						// MIGRAÇÃO (v2.6.5): entradas gravadas por versões anteriores são
						// strings soltas ("HH:MM" / "OK"), sem o campo "tipo". Elas continuam
						// sendo lidas corretamente (_normalizarEntradaHoraCache trata os dois
						// formatos), mas nunca eram reescritas — porque, uma vez que a chave
						// existe, os ramos abaixo só a consultam, nunca a atualizam. Resultado:
						// o arquivo ficava misturado (metade string, metade objeto) até a
						// virada do dia purgar as antigas, e as legadas caíam no fim da
						// ordenação por serem "desconhecido". Aqui a entrada legada é
						// promovida ao formato novo aproveitando o tipo real desta venda, que
						// só este ponto do código conhece (v.modelo). O valor da hora é
						// preservado exatamente como estava — a migração é só de formato,
						// nunca altera o horário já fixado.
						if (_cached && _cached.tipo === "desconhecido" && _tipoVenda !== "desconhecido") {
							_definirHoraCache(key, { tipo: _tipoVenda, hora: _cached.hora });
							_cached.tipo = _tipoVenda;
						}
						if (_cached && _cached.hora === HORA_CACHE_OK) {
							/* range ok verificado — usa hora original sem reverificação */
						} else if (_cached && /^\d{2}:\d{2}/.test(_cached.hora)) {
							// PRECISÃO FIX (v2.6.6): antes bastava "_cached.hora" ser truthy
							// para o valor virar a hora exibida. Isso quebra assim que o cache
							// ganha qualquer MARCADOR que não seja horário — como o
							// "CANCELADA" introduzido em servidor-relatorio.js v2.7.0 para
							// registrar gerenciais canceladas/convertidas sem deixar buraco na
							// numeração: a tela mostraria literalmente "CANCELADA" na coluna de
							// hora. Exigir o formato HH:MM é uma regra genérica — protege
							// contra este e qualquer marcador futuro, sem precisar listar cada
							// um aqui.
							finalHora = _cached.hora;
						} else if (_cached && _cached.hora && _cached.hora !== HORA_CACHE_OK) {
							/* marcador não-horário (ex: CANCELADA) — mantém a hora original da venda */
						} else if (_diffMin > 0) {
							_correcoesHora.push({ tipo: _tipoVenda, numero: v.numero, de: _hh5, para: horaGeradaBR });
							finalHora = horaGeradaBR; _definirHoraCache(key, { tipo: _tipoVenda, hora: horaGeradaBR });
						} else if (_diffMin >= -TOLERANCIA_RELOGIO_MIN || _LINHA_DE_BASE) {
							_definirHoraCache(key, { tipo: _tipoVenda, hora: HORA_CACHE_OK });
						} else if (_diffMin >= -MAXIMO_ATRASO_MIN) {
							_correcoesHora.push({ tipo: _tipoVenda, numero: v.numero, de: _hh5, para: horaGeradaBR });
							finalHora = horaGeradaBR; _definirHoraCache(key, { tipo: _tipoVenda, hora: horaGeradaBR });
						}
						// else: diff < −MAXIMO_ATRASO_MIN → ignora silenciosamente
					}
				}

				// TIPO FIX (v2.6.9): antes o tipo exibido vinha SÓ do modelo, então
				// qualquer registro com modelo 99 aparecia como "Gerencial". Depois
				// de CONVERTER uma gerencial em NFC-e/NF-e, o recebimento que sobra
				// (is_recebimento) continuava com modelo 99 e era mostrado como mais
				// uma venda "Gerencial" — mas com número da faixa da NFC-e (ex:
				// 122156) e itens "Recebimento de Título / Conta". O resultado era
				// confuso: vendas que já viraram documento fiscal reaparecendo como
				// gerenciais na lista, inflando a contagem do tipo.
				// O projeto JÁ tinha a definição correta de "gerencial real" — em
				// #copiarGerencial: modelo 99 + NÃO is_recebimento + número zero-
				// padded. Ela só não estava sendo aplicada à coluna TIPO da tabela.
				// Agora está, para que a tela e o botão de copiar concordem.
				const _ehGerencialReal = v.modelo === 99 && !v.is_recebimento;
				const tipoStr = v.modelo === 65 ? "nfc-e"
					: v.modelo === 99 ? (_ehGerencialReal ? "gerencial" : "recebimento")
					: "nf-e";
				// RÓTULO (v2.7.3): mesmo raciocínio do vendedor — enquanto a NFC-e não
				// é autorizada, "não identificado" sugere dado ausente/errado, quando
				// é apenas dado que ainda não chegou da SEFAZ.
				const _semFormaLabel = v.pendente_autorizacao ? "aguardando autorização" : "não identificado";
				const finalPagsDisplay = v.modelo === 55
					? (v.natureza || (v.formas.length > 0 ? [...new Set(v.formas)].map(_normForma).filter(Boolean).join(" | ") : _semFormaLabel))
					: (v.formas.length > 0 ? [...new Set(v.formas)].map(_normForma).filter(Boolean).join(" | ") : _semFormaLabel);

				linhas.push({
					_dtKey: v._dtKey,
					vendedor: finalVendedor,
					modelo: v.modelo,
					tipo: tipoStr,
					numero: numeroDisplay,
					caixa: v.caixa,
					hora: finalHora,
					cliente: v.cliente || "",
					natureza: v.natureza || "",
					total: finalTotal,
					pagamentos: finalPagsDisplay,
					itens: tItens,
					// Detalhes por item com preço — exibido no modal
					itensDetalhe: altItensMap.get(key) || [],
					// Valores por forma de pagamento { PIX: 100.50, Dinheiro: 39.50 }
					// Keys normalizadas: "Cartao DEBITO" → "DEBITO"
					formasValores: v.formasValores
						? Object.fromEntries(
							[...v.formasValores.entries()].reduce((acc, [f, fv]) => {
								const fn = String(f).replace(/^cartao(?: +|$)/i, "").trim() || f;
								acc.set(fn, (acc.get(fn) || 0) + fv);
								return acc;
							}, new Map())
						  )
						: {},
					// Preservado para impedir reclassificação indevida como NF-e
					is_recebimento: !!v.is_recebimento,
					// Documento que já tem a sua gerencial: o auto-teste não procura outro par para ele.
					temGerencial: _docsComVinculo.has(key) || _docsQueAbsorveram.has(key)
				});
				_chaveLinha.set(linhas[linhas.length - 1], key);
				if (_horaOrigem) _linhasComHoraGerencial.add(linhas[linhas.length - 1]);
			}
			
			const _ordemDaLista = (a, b) => {
				// Num período, primeiro o dia (mais recente no alto); depois a hora.
				const dA = String(a._dtKey || ""), dB = String(b._dtKey || "");
				if (dA > dB) return -1; if (dA < dB) return 1;
				const hA = String(a.hora || "");
				const hB = String(b.hora || "");
				if (hA > hB) return -1; if (hA < hB) return 1;
				const vA = a.vendedor.toLowerCase(), vB = b.vendedor.toLowerCase();
				if (vA < vB) return -1; if (vA > vB) return 1;
				if (a.modelo < b.modelo) return -1; if (a.modelo > b.modelo) return 1;
				if (a.numero > b.numero) return -1; if (a.numero < b.numero) return 1;
				return 0;
			};
			linhas.sort(_ordemDaLista);

			// Reclassifica como NF-e (55) entradas com modelo incorreto no banco.
			//
			// Casos cobertos:
			//   A) MODELO=55 no banco → já correto, pula.
			//   B) MODELO=NULL→coalesce→65 (NFC-e) OU MODELO=99 (Gerencial)
			//      com campo natureza preenchido → NF-e sem MODELO correto.
			//   C) Qualquer modelo com forma de pagamento contendo variante de "NF-e"
			//      (NF-E, NFE, NF/E, NF.E, NF E) → NF-e declarada na forma.
			//
			// Não restringe por x.modelo===99 — MODELO=NULL chega como 65 via coalesce.
			const _reNfe = /\bNF[-.\s]?E\b/i;
			for (const x of linhas) {
				if (x.modelo === 55) continue; // já correto — pula
				// Recebimentos de PAGAMENT sem vínculo não são NF-e — forma "Dinheiro NF-e"
				// é apenas o nome da forma de pagamento, não indica que é uma NF-e nova.
				if (x.is_recebimento) continue;

				// Caso B: natureza preenchida (campo exclusivo de NF-e)
				if (x.natureza && String(x.natureza).trim()) {
					x.modelo = 55;
					x.tipo   = "nf-e";
					if (!x.pagamentos || x.pagamentos === "NÃO DECLARADO") {
						x.pagamentos = String(x.natureza).trim();
					}
					continue;
				}

				// Caso C: forma menciona NF-e em qualquer variante
				// Normaliza tokens (remove hifens/pontos) para cobrir: NF-E, NFE, NF.E, NF/E
				const _formaBruta = String(x.pagamentos || "");
				const _tokensNorm = _formaBruta
					.split(/[\s|,/]+/)
					.map(s => s.trim().toUpperCase().replace(/[-.]/g, ""))
					.filter(Boolean);
				if (_reNfe.test(_formaBruta) || _tokensNorm.includes("NFE")) {
					x.modelo = 55;
					x.tipo   = "nf-e";
				}
			}

			// ── Reconciliação FINAL Gerencial → NFC-e/NF-e (v3.8.3) ──────────────────
			// A reconciliação acima roda antes de PAGAMENT/ALTERACA e compara o
			// NFCE.TOTAL/NFCE.HORA BRUTOS da gerencial. Só que o total exibido da
			// gerencial vem da soma dos itens do ALTERACA (ou do PAGAMENT) e a hora
			// pode vir do ALTERACA: o auto-teste (que olha o resultado final) via o
			// par e a reconciliação não — caso real: gerencial 062418 × NF-e 000306,
			// R$ 1215,51, mesmo vendedor, convertida no PDV e ainda listada aqui.
			// Esta passada aplica o MESMO critério do auto-teste às LINHAS FINAIS:
			// mesma data, mesmo valor (±0,01), documento fiscal emitido 0–20 min
			// DEPOIS, vendedores não diferentes. Travas mantidas: cada documento
			// absorve no máximo 1 gerencial (a mais cedo vence; empate de candidatos
			// fica marcado como ambíguo) e documento que já tem vínculo pela coluna
			// GERENCIAL ou já absorveu uma gerencial não entra. O documento fiscal
			// SEMPRE prevalece; a gerencial sai da lista e da soma e vai para o painel
			// Duplicatas, onde o usuário pode escolher manter as duas ou só a gerencial.
			{
				const _ehDocFiscal = (l) => (l.modelo === 65 || l.modelo === 55) && !l.is_recebimento;
				const _docsLivres = linhas.filter((l) => {
					if (!_ehDocFiscal(l)) return false;
					const k = _chaveLinha.get(l);
					return !_docsComVinculo.has(k) && !_docsQueAbsorveram.has(k);
				});
				const _gersFinais = linhas
					.filter((l) => l.modelo === 99 && !l.is_recebimento && Number(l.total) > 0)
					.map((l) => ({ l, m: _horaParaMinutos(l.hora) }))
					.filter((g) => g.m !== null)
					.sort((a, b) => a.m - b.m);
				// Rótulos que o gerador usa quando NÃO há forma de pagamento conhecida.
				const _semForma = (p) => {
					const t = String(p || "").trim().toLowerCase();
					return t === "" || t === "não identificado" || t === "aguardando autorização" || t === "não declarado";
				};
				// Itens normalizados (descrição sem acento, maiúscula, 20 primeiros caracteres —
				// ALTERACA e ITENS001 podem truncar diferente). Os DOIS lados com itens e
				// NENHUM em comum = vendas diferentes, mesmo com valor/vendedor/horário iguais.
				const _descsItens = (l) => new Set((Array.isArray(l.itensDetalhe) ? l.itensDetalhe : [])
					.filter((it) => it && !(Number.isFinite(Number(it.total)) && it.total !== null && Number(it.total) < 0))
					.map((it) => String(it.desc || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
						.toUpperCase().replace(/\s+/g, " ").trim().slice(0, 20))
					.filter((d) => d && !/\b(DESCONTO|ACRESCIMO)\b/.test(d)));
				const _itensIncompativeis = (a, b) => {
					const x = _descsItens(a), y = _descsItens(b);
					if (x.size === 0 || y.size === 0) return false;
					for (const dsc of x) if (y.has(dsc)) return false;
					return true;
				};
				const _remover = new Set();
				const _docUsado = new Set();
				for (const { l: g, m: gm } of _gersFinais) {
					const _cands = [];
					for (const d of _docsLivres) {
						if (_docUsado.has(d)) continue;
						if (d._dtKey !== g._dtKey) continue;
						if (Math.abs(Number(d.total) - Number(g.total)) > TOLERANCIA_VALOR) continue;
						const dm = _horaParaMinutos(d.hora);
						if (dm === null) continue;
						const diff = dm - gm; // documento fiscal sempre emitido DEPOIS da gerencial
						if (diff < 0 || diff > TOLERANCIA_MINUTOS) continue;
						if (_vendedoresDiferentes(g.vendedor, d.vendedor)) continue;
						if (_itensIncompativeis(g, d)) continue;
						_cands.push({ d, diff });
					}
					if (_cands.length === 0) continue;
					_cands.sort((a, b) => a.diff - b.diff);
					const { d, diff } = _cands[0];
					_docUsado.add(d);
					_remover.add(g);
					if (_horaParaMinutos(g.hora) !== null) { d.hora = g.hora; _linhasComHoraGerencial.add(d); }
					d.temGerencial = true;
					// Dado fiscal presente no documento prevalece; da gerencial só entra
					// o que o documento não tem (vendedor, cliente, pagamento, itens).
					if (!_vendConhecido(d.vendedor) && _vendConhecido(g.vendedor)) d.vendedor = g.vendedor;
					if (!String(d.cliente || "").trim() && g.cliente) d.cliente = g.cliente;
					const _docTemForma = d.formasValores && Object.keys(d.formasValores).length > 0;
					if (!_docTemForma && g.formasValores && Object.keys(g.formasValores).length > 0) {
						d.formasValores = { ...g.formasValores };
						if (_semForma(d.pagamentos) && !_semForma(g.pagamentos)) d.pagamentos = g.pagamentos;
					}
					if ((!Array.isArray(d.itensDetalhe) || d.itensDetalhe.length === 0) && Array.isArray(g.itensDetalhe) && g.itensDetalhe.length > 0) {
						d.itensDetalhe = g.itensDetalhe.slice();
						if (!d.itens && g.itens) d.itens = g.itens;
					}
					const _gerKey = _chaveLinha.get(g);
					const _numDoc = String(d.numero || "").replace(/^0+/, "") || String(d.numero || "");
					if (_gerKey) _situacaoCache.set(_gerKey, { situacao: "convertida", convertidaEm: { tipo: _tipoDoModelo(d.modelo), numero: _numDoc } });
					const _rotDoc = d.modelo === 65 ? "NFC-e" : "NF-e";
					const _obs = _cands.length > 1 ? ` (${_cands.length} candidatas, escolhida a mais próxima)` : "";
					console.log(`RECONCILIACAO: Gerencial ${g.numero} absorvida pela ${_rotDoc} ${d.numero} (valores finais: mesma data/valor/vendedor, ${diff}min depois)${_obs}.`);
					_duplicatasProvaveis.push({
						gerencial: g.numero, docNumero: d.numero, docModelo: d.modelo, diffMin: diff,
						ambiguo: _cands.length > 1,
						dt: g._dtKey, hora: g.hora, caixa: g.caixa,
						vendedor: g.vendedor, cliente: g.cliente,
						natureza: g.natureza, total: g.total,
						// Pagamento/itens reais da gerencial — permitem ao painel Duplicatas
						// reconstituí-la completa se o usuário escolher mantê-la.
						pagamentos: g.pagamentos, formasValores: g.formasValores || {},
						itens: g.itens, itensDetalhe: Array.isArray(g.itensDetalhe) ? g.itensDetalhe : []
					});
				}
				if (_remover.size > 0) {
					for (let i = linhas.length - 1; i >= 0; i--) if (_remover.has(linhas[i])) linhas.splice(i, 1);
				}
			}

			// ── NFC-e reemitida como NF-e (v3.8.4) ───────────────────────────────────
			// Caso real: NFC-e 125636 (vendedor A, 16:17, crédito, R$ 453,35) e NF-e 000307
			// (cliente identificado, sem vendedor, R$ 453,35) com os MESMOS 3 itens — o cliente
			// pediu nota com nome/CPF e a venda foi refeita como NF-e. As duas eram
			// somadas. Diferente da gerencial, aqui os DOIS são documentos fiscais e a
			// emissão da NF-e pode ser bem depois; por isso a régua é mais forte:
			// mesma data, mesmo valor (±0,01) e a MESMA lista de itens (descrição
			// normalizada, com repetição; os dois lados precisam ter itens). Não pode
			// haver vendedores diferentes (cliente não é critério: a NFC-e costuma
			// trazer CPF/"consumidor" e a NF-e o nome completo). A
			// hora NÃO é critério (v3.8.6): a da NF-e é a de saída, que pode ser
			// anterior à emissão. Descontos/acréscimos não contam como item. Cada
			// NF-e absorve no máximo 1 NFC-e (a de horário mais próximo). A NF-e
			// prevalece e herda vendedor, hora e formas de pagamento que não tiver; a
			// NFC-e vai para o painel Duplicatas (manter as duas / só uma delas).
			{
				const _normTxt = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[̀-ͯ]/g, "")
					.toUpperCase().replace(/\s+/g, " ").trim();
				// Só PRODUTOS entram na comparação: linha de desconto/acréscimo (valor
				// negativo ou descrição DESCONTO/ACRESCIMO) existe na NFC-e e não na NF-e
				// — caso real 125636 × 000307 (desconto de 5%) não casava por causa dela.
				const _ehProduto = (it) => {
					if (!it) return false;
					if (it.total !== null && it.total !== undefined && Number.isFinite(Number(it.total)) && Number(it.total) < 0) return false;
					return !/\b(DESCONTO|ACRESCIMO)\b/.test(_normTxt(it.desc));
				};
				const _assinaturaItens = (l) => (Array.isArray(l.itensDetalhe) ? l.itensDetalhe : [])
					.filter(_ehProduto)
					.map((it) => _normTxt(it.desc).slice(0, 20)).filter(Boolean).sort().join("\u0001");
				const _nfces = linhas.filter((l) => l.modelo === 65 && !l.is_recebimento && Number(l.total) > 0)
					.map((l) => ({ l, ass: _assinaturaItens(l), m: _horaParaMinutos(l.hora) }))
					.filter((x) => x.ass !== "")
					.sort((a, b) => (a.m === null ? 1e9 : a.m) - (b.m === null ? 1e9 : b.m));
				const _nfes = linhas.filter((l) => l.modelo === 55 && !l.is_recebimento && Number(l.total) > 0)
					.map((l) => ({ l, ass: _assinaturaItens(l), m: _horaParaMinutos(l.hora) }))
					.filter((x) => x.ass !== "");
				const _removerNfce = new Set();
				const _nfeUsada = new Set();
				for (const n of _nfces) {
					const _cands = [];
					for (const e of _nfes) {
						if (_nfeUsada.has(e.l)) continue;
						if (e.l._dtKey !== n.l._dtKey) continue;
						if (Math.abs(Number(e.l.total) - Number(n.l.total)) > TOLERANCIA_VALOR) continue;
						if (e.ass !== n.ass) continue;
						if (_vendedoresDiferentes(n.l.vendedor, e.l.vendedor)) continue;
						_cands.push({ e, diff: (n.m !== null && e.m !== null) ? e.m - n.m : null });
					}
					if (_cands.length === 0) continue;
					// Mais próxima em horário primeiro; sem hora vai para o fim.
					_cands.sort((a, b) => (a.diff === null ? 1e9 : a.diff) - (b.diff === null ? 1e9 : b.diff));
					const { e, diff } = _cands[0];
					const doc = e.l, nf = n.l;
					_nfeUsada.add(doc);
					_removerNfce.add(nf);
					if (!_vendConhecido(doc.vendedor) && _vendConhecido(nf.vendedor)) doc.vendedor = nf.vendedor;
					if (!String(doc.cliente || "").trim() && nf.cliente) doc.cliente = nf.cliente;
					// NFC-e que veio de gerencial: a NF-e herda a hora da venda original.
					if (nf.hora && (_horaParaMinutos(doc.hora) === null || (_linhasComHoraGerencial.has(nf) && !_linhasComHoraGerencial.has(doc)))) doc.hora = nf.hora;
					const _docTemForma = doc.formasValores && Object.keys(doc.formasValores).length > 0;
					if (!_docTemForma && nf.formasValores && Object.keys(nf.formasValores).length > 0) doc.formasValores = { ...nf.formasValores };
					const _nfceKey = _chaveLinha.get(nf);
					const _numDoc = String(doc.numero || "").replace(/^0+/, "") || String(doc.numero || "");
					if (_nfceKey) _situacaoCache.set(_nfceKey, { situacao: "convertida", convertidaEm: { tipo: "nfe", numero: _numDoc } });
					// Gerencial que esta NFC-e já tinha absorvido passa a apontar para a NF-e
					// (senão "manter apenas a gerencial" procuraria uma NFC-e que saiu).
					const _numNf = String(nf.numero || "").replace(/^0+/, "");
					for (const dp of _duplicatasProvaveis.concat(_duplicatasConfirmadas)) {
						if (Number(dp.docModelo) === 65 && String(dp.docNumero || "").replace(/^0+/, "") === _numNf && (!dp.dt || dp.dt === nf._dtKey)) {
							dp.docNumero = doc.numero; dp.docModelo = 55;
						}
					}
					const _obs = _cands.length > 1 ? ` (${_cands.length} candidatas, escolhida a mais próxima)` : "";
					console.log(`RECONCILIACAO: NFC-e ${nf.numero} absorvida pela NF-e ${doc.numero} (mesma data/valor/itens${diff !== null ? ", " + diff + "min depois" : ""})${_obs}.`);
					_duplicatasProvaveis.push({
						gerencial: nf.numero, origemModelo: 65, docNumero: doc.numero, docModelo: 55,
						diffMin: diff, ambiguo: _cands.length > 1, criterio: "itens",
						dt: nf._dtKey, hora: nf.hora, caixa: nf.caixa,
						vendedor: nf.vendedor, cliente: nf.cliente,
						natureza: nf.natureza, total: nf.total,
						pagamentos: nf.pagamentos, formasValores: nf.formasValores || {},
						itens: nf.itens, itensDetalhe: Array.isArray(nf.itensDetalhe) ? nf.itensDetalhe : []
					});
				}
				if (_removerNfce.size > 0) {
					for (let i = linhas.length - 1; i >= 0; i--) if (_removerNfce.has(linhas[i])) linhas.splice(i, 1);
				}
			}

			const totaisDia = { ok: true, gerencial: 0, nfce: 0, nfe: 0, geral: 0, selecionado: 0, qtd_gerencial: 0, qtd_nfce: 0, qtd_nfe: 0, modelos: [] };
			const mpVend = new Map();

			// As reconciliações finais podem trocar a hora de um documento: a lista é reordenada.
			linhas.sort(_ordemDaLista);

			for (const x of linhas) {
				if (!mpVend.has(x.vendedor)) {
					mpVend.set(x.vendedor, { vendedor: x.vendedor, gerencial: 0, nfce: 0, nfe: 0, geral: 0, qtd: 0 });
				}
				const v = mpVend.get(x.vendedor);
				v.qtd++;
				v.geral += x.total;
				if (x.modelo === 99)      v.gerencial += x.total;
				else if (x.modelo === 65) v.nfce      += x.total;
				else if (x.modelo === 55) v.nfe       += x.total;

				totaisDia.geral += x.total;
				if (x.modelo === 99)      { totaisDia.gerencial += x.total; totaisDia.qtd_gerencial++; }
				else if (x.modelo === 65) { totaisDia.nfce      += x.total; totaisDia.qtd_nfce++; }
				else if (x.modelo === 55) { totaisDia.nfe       += x.total; totaisDia.qtd_nfe++; }
			}

			for (const campo of ["gerencial", "nfce", "nfe", "geral"]) {
				totaisDia[campo] = arredondarCentavos(totaisDia[campo]);
				for (const vt of mpVend.values()) vt[campo] = arredondarCentavos(vt[campo]);
			}
			totaisDia.selecionado = totaisDia.geral;
			if (totaisDia.gerencial > 0) totaisDia.modelos.push({modelo: 99, total: totaisDia.gerencial});
			if (totaisDia.nfce      > 0) totaisDia.modelos.push({modelo: 65, total: totaisDia.nfce});
			if (totaisDia.nfe       > 0) totaisDia.modelos.push({modelo: 55, total: totaisDia.nfe});

			const vendTotaisDia = [...mpVend.values()].sort((a, b) => a.vendedor.localeCompare(b.vendedor, "pt-BR", { sensitivity: "base" }));
			// vendedores derivado de vendTotaisDia (já ordenado) — sem 2º spread+sort
			const vendedores = vendTotaisDia.map(v => ({ vendedor: v.vendedor, qtd: v.qtd, total: v.geral }));

			const totalGeral = totaisDia.geral;
			const qtdGeral = linhas.length;

			// ── AUTO-TESTE: roda sobre o resultado final, nunca derruba a geração ──────────
			let _resultadoAutoTeste;
			try {
				_resultadoAutoTeste = executarAutoTeste({
					linhas, totais: { qtd: qtdGeral, total: totalGeral }, totaisDia, vendTotaisDia,
					duplicatas: { confirmadas: _duplicatasConfirmadas, provaveis: _duplicatasProvaveis },
					nfeRejeitadas: _nfeRejeitadas, falhasLeitura: _falhasLeitura, semGrupo: _semGrupo, dedupAmbiguos: _dedupAmbiguos, dedupFundidas: _dedupFundidas,
					toleranciaMinutos: TOLERANCIA_MINUTOS
				});
			} catch (eAuto) {
				_resultadoAutoTeste = { verificacoes: 0, achados: [{ nivel: "aviso", codigo: "AUTOTESTE_FALHOU", msg: "O auto-teste não conseguiu rodar: " + String((eAuto && eAuto.message) || eAuto) }] };
			}
			tentarSilencioso(() => registrarAutoTeste(_resultadoAutoTeste, { chave: dataInicioISO + "|" + dataFimISO, debug: _DEBUG_LOG }));
			const dados = {
				data: dataInicioISO === dataFimISO ? dataInicioISO : `${dataInicioISO} a ${dataFimISO}`,
				gerado_ts: Date.now(),
				totais: { qtd: qtdGeral, total: totalGeral },
				vendedores,
				vendTotaisDia,
				vendas: linhas,
				totaisDia,
				// Proibidos embutidos no HTML para eliminar o "flash" na primeira
				// renderização — o browser usa este valor imediatamente sem esperar
				// o fetch /api/proibidos (que ainda é feito para pegar updates posteriores).
				proibidosServidor: cfgProibidos,
				// Limites de desconto por grupo (config.json → limitesDesconto): o navegador marca as vendas
				// com itens acima do permitido e junta todas na área "Descontos".
				limitesDesconto: cfgLimitesDesconto,
				// Grupos de produto cadastrados no banco (ESTOQUE), para escolher em Configurações → Descontos por grupo.
				gruposProduto: gruposProduto,
				// Com a lista vazia, o motivo e os nomes de coluna e de tabela parecidos com grupo (Configurações explica ao usuário).
				gruposDiag: gruposProduto.length ? null : gruposDiag, gruposFonte: gruposProduto.length ? _fonteGrp : "",
				// Duplicatas Gerencial↔documento fiscal suprimidas/fundidas nesta geração
				// (ver painel "Duplicatas" no HTML) — puramente informativo/auditoria,
				// não afeta o cálculo já feito acima.
				duplicatas: { confirmadas: _duplicatasConfirmadas, provaveis: _duplicatasProvaveis },
				// Gerenciais convertidas em NFC-e/NF-e (v3.34.0) — painel "Conversões em nota fiscal".
				conversoes: _conversoes,
				// Resultado do auto-teste desta geração — o navegador mostra botão + caixa de mensagem se houver alerta.
				autoteste: { versao: SCRIPT_VERSION, verificacoes: _resultadoAutoTeste.verificacoes, achados: _resultadoAutoTeste.achados }
			};
			const dadosJSON = _jsonParaScript(dados);
			tick("JSON montado — gerando HTML...");
			// Lista de temas embutida no HTML (mesmo escape do dadosJSON: "<" vira \u003c).
			const temasJSON = JSON.stringify(TEMAS_RELATORIO).replace(/</g, "\\u003c");
			const temasIdsJSON = JSON.stringify(TEMAS_RELATORIO.map(t => t.id)).replace(/</g, "\\u003c");
			const temasClarosJSON = JSON.stringify(TEMAS_LEGADOS_CLAROS).replace(/</g, "\\u003c");
			const paineisJSON = JSON.stringify(PAINEIS_TEMAS).replace(/</g, "\\u003c");
			const paineisIdsJSON = JSON.stringify(PAINEIS_TEMAS.map(p => p.id)).replace(/</g, "\\u003c");
			const html = montarPaginaFixa({
				VERSAO: SCRIPT_VERSION, NOME_LOJA: escHtml(cfgAppName), DATA_BR: escHtml(dataBR),
				PAINEIS_IDS_JSON: paineisIdsJSON, TEMAS_IDS_JSON: temasIdsJSON, TEMAS_CLAROS_JSON: temasClarosJSON,
				DIA_MES_GERADA: escHtml(diaMesGeradaBR), ANO2: ano2, HORA_GERADA: escHtml(horaGeradaBR), DADOS_JSON: dadosJSON
			}) + "<script>\n" + montarScriptCliente({
				TOAST_DURACAO: cfgToastDuracao, TECLAS_JSON: _jsonParaScript(cfgTeclasPersonalizadas),
				TEMAS_JSON: temasJSON, TEMAS_CLAROS_JSON: temasClarosJSON, PAINEIS_JSON: paineisJSON
			}) + "</script>\n</body></html>";
// PRECISÃO FIX (v2.6.4): gravação atômica do HTML (arquivo temporário +
// rename) em vez de writeFileSync direto no destino. Motivo concreto: o
// fast-poll de servidor-relatorio.js MATA gerações em andamento de propósito
// (kill-and-restart) sempre que chega venda nova durante uma geração — é o
// comportamento normal em horário de movimento, não uma exceção rara. Com
// escrita direta, um kill que caísse no meio do writeFileSync deixava o
// arquivo de destino truncado no disco. O rename é atômico no nível do
// sistema de arquivos, então o destino nunca existe pela metade: ou é o
// HTML anterior (íntegro), ou o novo (íntegro). O tmp leva o PID no nome
// para nunca colidir com outra geração rodando em paralelo (relatórios de
// período são gerados em processos separados e simultâneos).
try {
    const _tmpSaida = saida + ".tmp" + process.pid;
    try {
        fs.writeFileSync(_tmpSaida, html, "utf8");
        fs.renameSync(_tmpSaida, saida);
    } catch (eAtomico) {
        // Fallback: se o rename falhar (destino travado por antivírus/indexador
        // do Windows, ou tmp e destino em volumes diferentes), grava direto —
        // melhor um relatório gravado de forma não-atômica que nenhum.
        tentarSilencioso(() => { if (fs.existsSync(_tmpSaida)) fs.unlinkSync(_tmpSaida); });
        fs.writeFileSync(saida, html, "utf8");
    }
} catch (eWrite) {
    clearTimeout(_globalTimeout); _dbRef = null;
    tentarSilencioso(() => db.detach());
    console.log("ERRO ao gravar '" + saida + "': " + eWrite.message);
    process.exit(1);
}
    tick("arquivo gravado");

    // Persiste cache de horas fixadas somente quando houve nova entrada,
    // evitando escrita desnecessária em disco a cada execução.
    if (_horaChavesAlteradas.size > 0 || _horaSituacoes.size > 0) {
        try {
            // CONCORRÊNCIA FIX (v2.8.0): este arquivo é gravado também pelo
            // servidor e por outras gerações rodando em paralelo. Antes, aqui
            // se gravava _horaCache INTEIRO — a cópia lida no início desta
            // execução — apagando qualquer entrada gravada por outro processo
            // nesse intervalo. Agora relê o disco (estado mais recente), mantém
            // só o dia atual e aplica apenas as chaves que ESTA execução criou
            // ou migrou. Se outro processo já gravou a mesma chave no formato
            // novo ({tipo,hora}), a dele prevalece: a hora fixada é a da
            // primeira visão, e reescrevê-la faria a venda "pular" de horário.
            let _disco = {};
            try {
                const _rawDisco = fs.readFileSync(_horaCacheFile, "utf8").replace(/^\uFEFF/, "");
                const _pDisco = JSON.parse(_rawDisco);
                if (_pDisco && typeof _pDisco === "object" && !Array.isArray(_pDisco)) _disco = _pDisco;
            } catch (_) { /* ausente/corrompido: começa só com as chaves desta execução */ }
            const _final = Object.create(null);
            for (const [k, val] of Object.entries(_disco)) {
                if (k.startsWith(_hojeISO + "|")) _final[k] = val;
            }
            for (const k of _horaChavesAlteradas) {
                const _atual = _final[k];
                const _discoTemFormatoNovo = _atual && typeof _atual === "object" && !Array.isArray(_atual);
                if (!_discoTemFormatoNovo) _final[k] = _horaCache[k];
            }
            // SITUAÇÃO (v3.8.0): venda com hora fixada que foi cancelada ou
            // convertida (gerencial → NFC-e/NF-e) ganha "situacao" (e
            // "convertidaEm"); se voltou a ficar ativa, os campos saem. A hora
            // fixada nunca muda aqui. Só chaves que já existem no arquivo.
            let _mudouSituacao = false;
            for (const [k, sit] of _horaSituacoes) {
                const _ent = _final[k];
                if (_ent === undefined) continue;
                const _obj = (_ent && typeof _ent === "object" && !Array.isArray(_ent))
                    ? Object.assign({}, _ent) : _normalizarEntradaHoraCache(_ent);
                const _antes = JSON.stringify([_obj.situacao || null, _obj.convertidaEm || null]);
                if (sit) {
                    _obj.situacao = sit.situacao;
                    if (sit.convertidaEm) _obj.convertidaEm = sit.convertidaEm; else delete _obj.convertidaEm;
                } else {
                    delete _obj.situacao; delete _obj.convertidaEm;
                }
                if (JSON.stringify([_obj.situacao || null, _obj.convertidaEm || null]) !== _antes) {
                    _final[k] = _obj; _mudouSituacao = true;
                }
            }
            if (_horaChavesAlteradas.size === 0 && !_mudouSituacao) throw { semMudanca: true };
            // ORDENAÇÃO: reordena por tipo/número antes de gravar — ver
            // comentário completo em _ordenarHoraCache, acima.
            const _json = JSON.stringify(_ordenarHoraCache(_final), null, 2);
            // Gravação atômica (tmp + rename): este processo pode levar kill do
            // fast-poll no meio da escrita; o arquivo nunca fica pela metade.
            const _tmpCache = _horaCacheFile + ".tmp" + process.pid;
            try {
                fs.writeFileSync(_tmpCache, _json, "utf8");
                fs.renameSync(_tmpCache, _horaCacheFile);
            } catch (eAtomicoCache) {
                tentarSilencioso(() => { if (fs.existsSync(_tmpCache)) fs.unlinkSync(_tmpCache); });
                fs.writeFileSync(_horaCacheFile, _json, "utf8");
            }
        } catch (e) {
            // {semMudanca:true}: nada novo para gravar (nem hora nem situação).
            if (!(e && e.semMudanca)) console.warn("Aviso: não foi possível salvar hora-fixada-cache.json —", e && e.message);
        }
    }

    // Aviso de pronto (v3.6.0): HTML e cache de horas já estão gravados. O
    // servidor conclui a geração e avisa o navegador NESTE momento, sem esperar
    // o fechamento das conexões abaixo (~100 ms). Linha exata, sozinha.
    if (_correcoesHora.length) {
        tentarSilencioso(() => process.stdout.write("@@CORRECOES_HORA@@" + JSON.stringify(_correcoesHora.slice(0, 200)) + "\n"));
    }
    tentarSilencioso(() => process.stdout.write("@@RELATORIO_PRONTO@@\n"));
    clearTimeout(_globalTimeout);
    _dbRef = null;
    // PRECISÃO FIX (v2.6.4): detach() sem try/catch AQUI, no caminho de
    // SUCESSO, era capaz de transformar uma geração bem-sucedida em falha.
    // Neste ponto o HTML já foi gravado em disco e o cache de hora já foi
    // salvo — só falta encerrar a conexão. Se detach() lançasse (conexão já
    // derrubada pelo servidor Firebird, rede caindo no exato momento, etc.),
    // a exceção subia para o .catch() de rodar(), que imprime "ERRO FATAL" e
    // faz process.exit(1). Como servidor-relatorio.js detecta falha por
    // "code !== 0", ele descartava um relatório PERFEITO e mandava regerar,
    // até 5 vezes (MAX_TENTATIVAS_SPAWN) — desperdício puro, e o usuário
    // esperando por algo que já estava pronto. Fechar a conexão é
    // best-effort: o processo encerra logo em seguida e o SO libera o socket
    // de qualquer forma.
    tentarSilencioso(() => db.detach());
    console.log("OK: " + saida);
    });
    };
    rodar().catch(e => {
        clearTimeout(_globalTimeout);
        console.log("ERRO FATAL em rodar(): " + String(e && e.message || e));
        tentarSilencioso(() => { if (_dbRef) { _dbRef.detach(); _dbRef = null; } });
        process.exit(1);
    });
})();