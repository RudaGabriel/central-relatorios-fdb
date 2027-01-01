"use strict";
// Verificação em um Windows de verdade: instala o sistema com o instalar-na-inicializacao.bat, usa a bandeja, o servidor e o
// api.ps1 como em uma loja e remove a inicialização com o remover-inicializacao.bat. Cria tarefa agendada, regras de firewall e
// processos no computador em que é executada; por isso só funciona na máquina descartável do GitHub (job "windows" de
// .github/workflows/testes.yml) e não faz parte do "npm test".
// Uso: npm run test:windows
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { montarPasta, ambiente, gerar, portaLivre, esperar, RAIZ_PROJETO } = require("../apoio");

if (process.platform !== "win32" || process.env.GITHUB_ACTIONS !== "true") {
    throw new Error("Esta verificação instala e remove o sistema no computador em que é executada (tarefa agendada, firewall e processos). Ela só é permitida na máquina descartável do GitHub Actions.");
}

const PS = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");   // o 5.1, que acompanha o Windows
const BASE = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "relatorio-windows-"));
const PASTA = path.join(BASE, "Relatórios da loja"), PASTA_PAR = path.join(BASE, "Relatórios (1)");
const NOME = "Loja d'Água & Cia (Centro)", OUTRO_NOME = "Mercado São João";
const PIN = "4321";

// ── Auxiliares ──────────────────────────────────────────────────────────────

// Os mesmos arquivos que a atualização automática entrega às lojas, com o conteúdo exato do repositório.
const arquivosDoSistema = (() => {
    const { ehDoSistema } = require(path.join(RAIZ_PROJETO, "atualizador.js"));
    const r = spawnSync("git", ["ls-files", "-z"], { cwd: RAIZ_PROJETO, encoding: "utf8" });
    return String(r.stdout || "").split("\0").filter(f => f && ehDoSistema(f));
})();
function copiarSistema(dir, bancoSimulado) {
    assert.ok(arquivosDoSistema.includes("instalar-na-inicializacao.bat"), "lista de arquivos do sistema");
    for (const f of arquivosDoSistema) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.copyFileSync(path.join(RAIZ_PROJETO, f), path.join(dir, f));
    }
    if (bancoSimulado) fs.cpSync(path.join(RAIZ_PROJETO, "test", "mock-firebird"), path.join(dir, "node_modules", "node-firebird"), { recursive: true });
    // A procura por versão nova começa 3 minutos depois de o servidor ligar: aqui, fica para amanhã.
    fs.writeFileSync(path.join(dir, "atualizacao-estado.json"), JSON.stringify({ ultimaVerificacao: new Date().toISOString() }));
    return dir;
}

// Comando no Windows PowerShell 5.1; devolve o que ele escreveu.
function ps(comando, env) {
    const texto = "$ProgressPreference='SilentlyContinue';$ErrorActionPreference='Stop';[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)\n" + comando;
    const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(texto, "utf16le").toString("base64")],
        { encoding: "utf8", windowsHide: true, timeout: 180000, maxBuffer: 64 * 1024 * 1024, env: Object.assign({}, process.env, env) });
    assert.strictEqual(r.status, 0, "PowerShell: " + (r.error || "") + "\n" + r.stdout + r.stderr);
    return r.stdout.trim();
}
const lista = (comando, env) => JSON.parse(ps("ConvertTo-Json -Compress -Depth 4 -InputObject @(" + comando + ")", env) || "[]");

const regras = () => lista("Get-NetFirewallRule -DisplayName '* - Relatorios*' -ErrorAction SilentlyContinue | Sort-Object DisplayName | ForEach-Object {" +
    "$p = $_ | Get-NetFirewallPortFilter; $a = $_ | Get-NetFirewallAddressFilter;" +
    "[pscustomobject]@{ nome = $_.DisplayName; regra = \"$($_.Enabled) $($_.Direction) $($_.Action)\"; perfil = \"$($_.Profile)\"; porta = \"$($p.Protocol) $($p.LocalPort)\"; remoto = \"$($a.RemoteAddress)\" } }");
const regraDaRede = (nome, porta) => ({ nome: nome + " - Relatorios (porta " + porta + ")", regra: "True Inbound Allow", perfil: "Domain, Private", porta: "TCP " + porta, remoto: "Any" });
const regraDoTailscale = (nome, porta) => ({ nome: nome + " - Relatorios pelo Tailscale (porta " + porta + ")", regra: "True Inbound Allow", perfil: "Any", porta: "TCP " + porta, remoto: "100.64.0.0/255.192.0.0" });
const tarefas = () => lista("Get-ScheduledTask | Where-Object { $_.TaskName -like '*Relatorios' } | Sort-Object TaskName | ForEach-Object {" +
    "[pscustomobject]@{ nome = $_.TaskName; acao = (@($_.Actions | ForEach-Object { \"$($_.Execute) $($_.Arguments)\" }) -join ' | '); nivel = \"$($_.Principal.RunLevel) $($_.Principal.LogonType)\" } }");
// Processos do sistema em execução, de qualquer pasta: a linha de comando cita os arquivos dele.
const processos = () => lista("Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(node|powershell|wscript)\\.exe$' -and $_.CommandLine -match 'servidor-relatorio\\.js|iniciar-tray\\.ps1|launcher\\.vbs' } | " +
    "ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; nome = $_.Name; sessao = $_.SessionId; linha = $_.CommandLine } }");
const encerrar = pid => spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)], { windowsHide: true });
function encerrarTudo() {   // a bandeja primeiro: ela religa o servidor
    for (const p of processos().sort((x, y) => (x.nome === "node.exe") - (y.nome === "node.exe"))) encerrar(p.pid);
}

const ler = (dir, nome) => fs.readFileSync(path.join(dir, nome), "utf8");
const lerLog = dir => { try { return ler(dir, "relatorio.log"); } catch (_) { return "(sem relatorio.log)"; } };
const fimDoLog = dir => "\n--- fim do relatorio.log ---\n" + lerLog(dir).split(/\r?\n/).slice(-45).join("\n");
// Espera o relatorio.log conter o texto (ele é gravado em lotes); devolve o log.
async function esperarLog(dir, regex, segundos) {
    for (const fim = Date.now() + (segundos || 15) * 1000; Date.now() < fim; await esperar(400)) if (regex.test(lerLog(dir))) return lerLog(dir);
    assert.fail("o relatorio.log não registrou " + regex + fimDoLog(dir));
}

function pedir(porta, caminho, { metodo = "GET", corpo, cab = {} } = {}) {
    return new Promise((ok, erro) => {
        const r = http.request({ host: "127.0.0.1", port: porta, path: caminho, method: metodo, headers: cab, agent: false, timeout: 5000 }, res => {
            let txt = "";
            res.setEncoding("utf8");
            res.on("data", c => { txt += c; });
            res.on("end", () => ok({ st: res.statusCode, txt }));
        });
        r.on("timeout", () => r.destroy(new Error("sem resposta em 5 s")));
        r.on("error", erro);
        r.end(corpo);
    });
}
// Espera o servidor responder na porta; com "outroQue", só vale um processo diferente (servidor reiniciado). Devolve o /api/info.
async function servidorNoAr(porta, segundos, outroQue) {
    for (const fim = Date.now() + segundos * 1000; Date.now() < fim; await esperar(400)) {
        try {
            const r = await pedir(porta, "/api/info");
            if (r.st === 200 && JSON.parse(r.txt).pid !== outroQue) return JSON.parse(r.txt);
        } catch (_) { /* ainda não responde */ }
    }
    return null;
}

// Executa um .bat com as respostas em um ARQUIVO na entrada padrão (com um pipe, o "set /p" pode consumir mais de uma linha) e
// com tempo limite. O que apareceu na janela fica no log do GitHub.
let execucoes = 0;
async function bat(nome, respostas, { dir = PASTA, limite = 240, env } = {}) {
    const n = ++execucoes, entrada = path.join(BASE, "entrada-" + n + ".txt"), saida = path.join(BASE, "saida-" + n + ".txt");
    fs.writeFileSync(entrada, respostas.map(r => r + "\r\n").join(""));
    const e = fs.openSync(entrada, "r"), s = fs.openSync(saida, "w"), inicio = Date.now();
    const p = spawn("cmd.exe", ["/d", "/s", "/c", "\"\"" + path.join(dir, nome) + "\"\""],
        { cwd: BASE, stdio: [e, s, s], windowsVerbatimArguments: true, windowsHide: true, env: Object.assign({}, process.env, env) });
    fs.closeSync(e); fs.closeSync(s);
    const codigo = await new Promise(ok => {
        const t = setTimeout(() => { encerrar(p.pid); ok("tempo esgotado"); }, limite * 1000);
        p.once("error", er => { clearTimeout(t); ok(er.message); });
        p.once("exit", c => { clearTimeout(t); ok(c); });
    });
    const txt = fs.readFileSync(saida, "utf8"), linhas = txt.split(/\r?\n/);
    console.log("===== " + nome + " | respostas: " + JSON.stringify(respostas) + " | código: " + codigo + " | " + Math.round((Date.now() - inicio) / 1000) + " s\n" +
        (linhas.length > 150 ? linhas.slice(0, 60).concat("(" + (linhas.length - 60) + " linhas omitidas)") : linhas).join("\n") + "\n=====");
    return { codigo, txt };
}

// api.ps1 pela linha de comando, como em um script da loja. O endereço vem do config.json (maquinaIP), como no uso normal.
function api(...args) {
    const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(PASTA, "api.ps1"), "-Endpoint"].concat(args),
        { encoding: "utf8", windowsHide: true, timeout: 120000, cwd: BASE });
    const txt = r.stdout + r.stderr, i = r.stdout.search(/^\{\r?$/m);
    let json = null;
    try { json = JSON.parse(r.stdout.slice(i)); } catch (_) { /* sem JSON na resposta */ }
    return { codigo: r.status, txt, json };
}

// Funções da bandeja, retiradas do próprio iniciar-tray.ps1, executadas contra o servidor (o menu depende de cliques).
const FUNCOES_DA_BANDEJA = `
$ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $env:PASTA 'iniciar-tray.ps1'), [ref]$null, [ref]$null)
foreach ($f in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) { . ([scriptblock]::Create($f.Extent.Text)) }
foreach ($a in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$CABECALHO' }, $false)) { . ([scriptblock]::Create($a.Extent.Text)) }
$ErrorActionPreference = 'SilentlyContinue'
$DIR = $env:PASTA; $LOG_PATH = Join-Path $DIR 'relatorio.log'; $cfgPath = Join-Path $DIR 'config.json'
$PORT = [int]$env:PORTA; $ADDR = "http://localhost:$PORT"; $ADDR_LOCAL = "http://127.0.0.1:$PORT"; $script:nodeProc = $null
`;
const bandeja = (acao, porta, dir) => ps(FUNCOES_DA_BANDEJA + acao, { PASTA: dir || PASTA, PORTA: String(porta) });

// Abre o arquivo sem permitir nenhum outro acesso, como um antivírus ou uma cópia de segurança fazem, até soltar() ser chamado.
async function travar(arquivo) {
    const p = spawn(PS, ["-NoProfile", "-NonInteractive", "-Command", "$f=[IO.File]::Open($env:ARQUIVO,'Open','ReadWrite','None');[Console]::Out.WriteLine('travado');[void][Console]::In.ReadLine();$f.Close()"],
        { stdio: ["pipe", "pipe", "inherit"], windowsHide: true, env: Object.assign({}, process.env, { ARQUIVO: arquivo }) });
    const saiu = new Promise(ok => p.once("exit", ok));
    await Promise.race([new Promise(ok => p.stdout.once("data", ok)), saiu.then(() => { throw new Error("não foi possível travar " + path.basename(arquivo)); })]);
    assert.throws(() => fs.readFileSync(arquivo), /EBUSY|EPERM|EACCES/, "o arquivo está mesmo em uso");
    return { soltar: async () => { p.stdin.end("\n"); await saiu; } };
}

test.before(() => {
    const d = JSON.parse(ps("ConvertTo-Json -Compress @{ windows = (Get-CimInstance Win32_OperatingSystem).Caption; build = [Environment]::OSVersion.Version.ToString(); ps = $PSVersionTable.PSVersion.ToString(); " +
        "usuario = \"$env:USERDOMAIN\\$env:USERNAME\"; sessao = [System.Diagnostics.Process]::GetCurrentProcess().SessionId; interativo = [Environment]::UserInteractive; explorer = @(Get-Process explorer -ErrorAction SilentlyContinue).Count }"));
    console.log("Ambiente: " + JSON.stringify(d) + " | Node " + process.version + " | pasta " + PASTA);
    assert.match(d.ps, /^5\.1\./);
});
test.after(() => {
    encerrarTudo();
    ps("Get-ScheduledTask | Where-Object { $_.TaskName -like '*Relatorios' } | Unregister-ScheduledTask -Confirm:$false; Get-NetFirewallRule -DisplayName '* - Relatorios*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule");
    try { fs.rmSync(BASE, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (_) { /* a máquina é descartada em seguida */ }
});

// ── Arquivos em uso por outro programa ──────────────────────────────────────

test("arquivos em uso: com o config.json travado por outro programa, o gerador, o servidor e o instalador usam a cópia e não o alteram", async () => {
    const dir = montarPasta({ appName: "LOJA TESTE", proibidos: ["TERMO OCULTO"], pinAcesso: PIN }), arq = path.join(dir, "config.json"), porta = await portaLivre();
    copiarSistema(dir);
    const texto = fs.readFileSync(arq, "utf8"), auxiliar = () => spawnSync(process.execPath, [path.join(dir, "_config-instalador.js"), "nome"], { encoding: "utf8" });
    fs.writeFileSync(arq + ".bak", texto);
    let trava = await travar(arq), proc = null;
    try {
        const r = { avisos: "" };
        assert.ok(gerar(dir, r).includes("\"proibidosServidor\":[\"TERMO OCULTO\"]"), "os itens proibidos continuam ocultos");
        assert.match(r.avisos, /config\.json com problema \(falha de leitura: E\w+\) — em uso a cópia config\.json\.bak/);
        const a = auxiliar();
        assert.deepStrictEqual([a.status, a.stdout], [0, "LOJA TESTE"], a.stderr);
        proc = spawn(process.execPath, ["servidor-relatorio.js", "--no-browser", "--porta", String(porta)], { cwd: dir, env: ambiente(dir), stdio: "ignore" });
        assert.ok(await servidorNoAr(porta, 30), "o servidor liga" + fimDoLog(dir));
        assert.strictEqual((await pedir(porta, "/api/db-status", { cab: { "X-Forwarded-For": "203.0.113.5" } })).st, 401, "o PIN da cópia vale");
        await trava.soltar(); trava = null;
        assert.strictEqual(JSON.parse(fs.readFileSync(arq, "utf8")).pinAcesso, PIN, "o arquivo não perdeu nada");
        // Sem a cópia, o instalador para, e nada é gravado.
        fs.rmSync(arq + ".bak");
        const antes = fs.readFileSync(arq);
        trava = await travar(arq);
        assert.strictEqual(auxiliar().status, 3);
        await trava.soltar(); trava = null;
        assert.ok(fs.readFileSync(arq).equals(antes));
    } finally { if (trava) await trava.soltar(); if (proc) proc.kill(); }
});

test("arquivos em uso: com o pin-sessoes.json travado ao ligar, os administradores voltam a ser aceitos sem digitar o PIN", async () => {
    const dir = montarPasta({ pinAcesso: PIN, pinAdmin: "987654" }), arq = path.join(dir, "pin-sessoes.json");
    const fora = { "X-Forwarded-For": "203.0.113.5" };
    const ligar = async () => {
        const porta = await portaLivre(), proc = spawn(process.execPath, ["servidor-relatorio.js", "--no-browser", "--porta", String(porta)], { cwd: dir, env: ambiente(dir), stdio: "ignore" });
        assert.ok(await servidorNoAr(porta, 30), "o servidor liga" + fimDoLog(dir));
        return { porta, proc };
    };
    const acesso = (srv, ck) => pedir(srv.porta, "/api/pin", { cab: Object.assign({ Cookie: ck }, fora) }).then(r => r.st);
    let srv = await ligar(), trava = null;
    try {
        const cookie = await new Promise((ok, erro) => {
            const r = http.request({ host: "127.0.0.1", port: srv.porta, path: "/entrar", method: "POST", agent: false, headers: Object.assign({ "Content-Type": "application/x-www-form-urlencoded" }, fora) },
                res => { res.resume(); ok(String((res.headers["set-cookie"] || [""])[0]).split(";")[0]); });
            r.on("error", erro); r.end("pin=987654");
        });
        assert.strictEqual(await acesso(srv, cookie), 200);
        srv.proc.kill(); await esperar(500);
        const texto = fs.readFileSync(arq, "utf8");
        trava = await travar(arq);
        srv = await ligar();
        assert.strictEqual(await acesso(srv, cookie), 401, "sem a lista, nenhum código antigo é aceito");
        await esperarLog(dir, /pin-sessoes\.json não pôde ser lido \(falha de leitura: E\w+\) e não foi alterado/);
        await trava.soltar(); trava = null;
        assert.strictEqual(fs.readFileSync(arq, "utf8"), texto, "o arquivo continua como estava");
        await esperar(1100);
        assert.strictEqual(await acesso(srv, cookie), 200, "volta a ser aceito, sem digitar o PIN");
    } finally { if (trava) await trava.soltar(); srv.proc.kill(); }
});

// ── Bandeja e servidor com cada estado do config.json ───────────────────────

test("bandeja e servidor: pelo launcher.vbs, ligam na porta certa com o config.json ausente, antigo, vazio ou com erro", { timeout: 400000 }, async () => {
    const bom = { appName: "LOJA SÃO JOSÉ", porta: 7741, pinAcesso: PIN, proibidos: ["TERMO"], fbHost: "127.0.0.1" };
    const texto = JSON.stringify(bom, null, 2), antigo = "\uFEFF" + JSON.stringify({ appName: bom.appName, porta: 7742, pollInterval: 1000 }, null, 4).replace(/\n/g, "\r\n");
    const casos = [
        { caso: "ausente", porta: 7734 },
        { caso: "antigo", config: antigo, porta: 7742, nome: bom.appName },
        { caso: "vazio, com cópia", config: "", copia: texto, porta: 7741, nome: bom.appName, pin: true },
        { caso: "com erro, com cópia", config: texto.slice(0, 60), copia: texto, porta: 7741, nome: bom.appName, pin: true },
        { caso: "com erro, sem cópia", config: texto.slice(0, 60), porta: 7734, suspensa: true }
    ];
    for (const c of casos) {
        const dir = copiarSistema(path.join(BASE, "estado " + casos.indexOf(c)), true), arq = path.join(dir, "config.json");
        if (c.config !== undefined) fs.writeFileSync(arq, c.config);
        if (c.copia) fs.writeFileSync(arq + ".bak", c.copia);
        try {
            const r = spawnSync("wscript.exe", [path.join(dir, "launcher.vbs")], { timeout: 30000 });
            assert.strictEqual(r.status, 0, c.caso + ": launcher.vbs");
            const info = await servidorNoAr(c.porta, 60);
            assert.ok(info, c.caso + ": o servidor não respondeu na porta " + c.porta + fimDoLog(dir));
            assert.strictEqual(info.pasta, dir, c.caso);
            const log = await esperarLog(dir, /\[TRAY\] Servidor respondendo na porta \d+/, 30);
            assert.match(log, new RegExp("\\[TRAY\\] Tray iniciando \\| App: " + (c.nome || "Relatorios") + " \\| Porta: " + c.porta), c.caso + ": a bandeja leu o mesmo que o servidor");
            const rede = await pedir(c.porta, "/api/db-status", { cab: { "X-Forwarded-For": "203.0.113.5", Host: "127.0.0.1" } });
            assert.strictEqual(rede.st, c.suspensa ? 503 : c.pin ? 401 : 200, c.caso + ": acesso pela rede" + fimDoLog(dir));
            if (c.suspensa) assert.strictEqual(fs.readFileSync(arq, "utf8"), c.config, c.caso + ": o arquivo não é alterado");
            else {
                const salvo = JSON.parse(fs.readFileSync(arq, "utf8"));
                if (c.nome) assert.deepStrictEqual([salvo.appName, salvo.porta, salvo.pinAcesso], [c.nome, c.porta, c.pin ? PIN : undefined], c.caso + ": nada se perdeu");
            }
        } finally { encerrarTudo(); }
    }
});

// ── Instalador ──────────────────────────────────────────────────────────────

test("instalador: auxiliar com falha ou config.json sem condição de uso têm mensagens próprias, e nada é alterado", { timeout: 300000 }, async () => {
    const dir = copiarSistema(PASTA_PAR, true);
    const cfg = path.join(dir, "config.json"), aux = path.join(dir, "_config-instalador.js"), original = fs.readFileSync(aux), cortado = "{\"appName\": \"LOJA\", \"pinAcesso\": \"43";
    fs.writeFileSync(cfg, cortado);
    let r = await bat("instalar-na-inicializacao.bat", [], { dir });
    assert.strictEqual(r.codigo, 1);
    assert.match(r.txt, /ERRO: o config\.json nao pode ser usado/);
    assert.doesNotMatch(r.txt, /nao foi possivel conferir|43/);
    fs.writeFileSync(aux, "process.exit(7);\n");
    r = await bat("instalar-na-inicializacao.bat", [], { dir });
    fs.writeFileSync(aux, original);
    assert.strictEqual(r.codigo, 1);
    assert.match(r.txt, /ERRO: nao foi possivel conferir as configuracoes \(codigo 7\)\./);
    assert.doesNotMatch(r.txt, /o config\.json nao pode ser usado/);
    assert.match(lerLog(dir), /\[INSTALL\] ERRO: o auxiliar _config-instalador\.js falhou \(codigo 7\)/);
    assert.strictEqual(fs.readFileSync(cfg, "utf8"), cortado);
    assert.deepStrictEqual([regras(), tarefas(), processos()], [[], [], []], "sem firewall, tarefa nem processo");
});

test("instalador: instalação nova pede o nome, libera o firewall, cria a tarefa e deixa a bandeja e o servidor ligados", { timeout: 400000 }, async () => {
    copiarSistema(PASTA);   // sem o node-firebird: o próprio instalador o instala
    const r = await bat("instalar-na-inicializacao.bat", [NOME]);
    assert.strictEqual(r.codigo, 0, fimDoLog(PASTA));
    for (const trecho of ["[OK] node-firebird pronto.", "Sistema: " + NOME, "Sucesso!", "[OK] Porta 7734 liberada em redes privadas e de dominio.", "[OK] Porta 7734 liberada para o Tailscale em qualquer tipo de rede.",
        "Pronto! O icone aparecera na bandeja em instantes.", "Recomendado: defina um PIN de acesso"]) assert.ok(r.txt.includes(trecho), "a janela mostra: " + trecho);
    assert.doesNotMatch(r.txt, /\bERRO\b|\[AVISO\]|AVISO:|was unexpected|not recognized|syntax/i);
    assert.deepStrictEqual(regras(), [regraDaRede(NOME, 7734), regraDoTailscale(NOME, 7734)]);
    assert.deepStrictEqual(tarefas(), [{ nome: NOME + " - Relatorios", acao: "wscript.exe //B //Nologo \"" + path.join(PASTA, "launcher.vbs") + "\"", nivel: "Limited Interactive" }]);
    const info = await servidorNoAr(7734, 90);
    assert.ok(info, "a tarefa agendada abriu a bandeja, e a bandeja ligou o servidor: " + JSON.stringify(processos()) + fimDoLog(PASTA));
    assert.strictEqual(info.pasta, PASTA);
    const cfg = JSON.parse(ler(PASTA, "config.json"));
    assert.deepStrictEqual([cfg.appName, cfg.porta], [NOME, 7734]);
    const log = await esperarLog(PASTA, /\[TRAY\] Servidor respondendo na porta 7734/, 30);
    for (const trecho of ["[INSTALL] Firewall: porta 7734 liberada em redes privadas e de dominio.", "[INSTALL] Firewall: porta 7734 liberada para o Tailscale (100.64.0.0/10) em qualquer tipo de rede.",
        "[INSTALL] Instalacao concluida - iniciando servidor via launcher.", "[TRAY] Tray iniciando | App: " + NOME + " | Porta: 7734"]) assert.ok(log.includes(trecho), trecho + fimDoLog(PASTA));
});

// ── Bandeja e api.ps1 nas rotas protegidas ──────────────────────────────────

test("api.ps1: consulta, navega, reinicia e encerra o servidor; a bandeja o liga novamente", { timeout: 300000 }, async () => {
    let info = await servidorNoAr(7734, 30);
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    let r = api("info");
    assert.ok(r.codigo === 0 && r.json && r.json.pid === info.pid, r.txt);
    for (const comando of ["status", "config", "navigate-hoje", "navigate-config", "foco", "recarregar-abas"]) { r = api(comando); assert.strictEqual(r.codigo, 0, comando + ":\n" + r.txt); }
    r = api("encerrar", "-Payload", "NAO");
    assert.ok(r.codigo === 1 && /Cancelado/.test(r.txt), r.txt);
    for (const [comando, motivo] of [[["restart"], /reinício solicitado via API/], [["encerrar", "-Payload", "SIM"], /encerramento solicitado por api\.ps1 em /]]) {
        r = api(...comando);
        assert.ok(r.codigo === 0 && r.json && r.json.ok === true, comando[0] + ":\n" + r.txt);
        const novo = await servidorNoAr(7734, 60, info.pid);
        assert.ok(novo, comando[0] + ": a bandeja liga o servidor novamente" + fimDoLog(PASTA));
        assert.match(await esperarLog(PASTA, motivo), motivo);
        info = novo;
    }
    assert.match(lerLog(PASTA), /\[TRAY\] O processo do servidor terminou \(codigo de saida 0, /);
});

test("bandeja: os comandos são aceitos com o PIN ligado, outro site é recusado e um servidor derrubado volta", { timeout: 300000 }, async () => {
    let info = await servidorNoAr(7734, 30);
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    const pin = await pedir(7734, "/api/pin", { metodo: "POST", corpo: JSON.stringify({ pinAcesso: PIN }), cab: { "Content-Type": "application/json" } });
    assert.strictEqual(pin.st, 200, pin.txt);
    assert.strictEqual(api("navigate-hoje").codigo, 0, "api.ps1 no computador do servidor, com o PIN ligado");
    const estado = JSON.parse(bandeja("ConvertTo-Json -Compress @{ porta = (Get-EstadoPorta -Porta $PORT); ativo = (Test-ServidorAtivo); telas = (Get-SseClients); foco = (Invoke-Api '/api/navigate/foco').ok;" +
        "aviso = (Invoke-Api '/api/navigate/aviso' -Metodo POST -Corpo @{ msg = [regex]::Unescape('Aten\\u00e7\\u00e3o'); segundos = 5 }).ok; erro = $script:ultimoErroApi; nome = (Read-Config).appName }", 7734));
    assert.deepStrictEqual(estado, { porta: "ocupada", ativo: true, telas: 0, foco: true, aviso: true, erro: "", nome: NOME });
    const site = await pedir(7734, "/api/encerrar", { cab: { "Sec-Fetch-Site": "cross-site", "User-Agent": "Mozilla/5.0" } });
    assert.strictEqual(site.st, 403, "pedido de outro site");
    assert.strictEqual((await servidorNoAr(7734, 10)).pid, info.pid);
    // "Reiniciar servidor" do menu: o pedido da bandeja é aceito, e o servidor sai de forma ordenada.
    assert.strictEqual(bandeja("Stop-ServidorOrdenado -Reiniciar", 7734), "ordenado");
    let novo = await servidorNoAr(7734, 60, info.pid);
    assert.ok(novo, "volta depois do reinício" + fimDoLog(PASTA));
    await esperarLog(PASTA, /reinício solicitado por bandeja/);
    // Processo derrubado: a vigia da bandeja o liga novamente.
    info = novo;
    process.kill(info.pid);
    novo = await servidorNoAr(7734, 60, info.pid);
    assert.ok(novo, "volta depois de derrubado" + fimDoLog(PASTA));
    assert.strictEqual(processos().filter(p => p.nome === "node.exe").length, 1, "um único servidor");
});

// ── Instalação repetida e remoção ───────────────────────────────────────────

test("instalador: executado novamente, com outro nome e depois outra porta, troca as regras do firewall sem perguntar nada", { timeout: 400000 }, async () => {
    encerrarTudo();
    const cfg = path.join(PASTA, "config.json"), gravar = o => fs.writeFileSync(cfg, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(cfg, "utf8")), o), null, 2));
    // Regra de uma versão antiga, aberta em qualquer rede, com o nome anterior.
    spawnSync("netsh", ["advfirewall", "firewall", "add", "rule", "name=" + NOME + " - Relatorios (porta 7734)", "dir=in", "action=allow", "protocol=TCP", "localport=7734"]);
    gravar({ appName: OUTRO_NOME });
    let r = await bat("instalar-na-inicializacao.bat", []);
    assert.strictEqual(r.codigo, 0);
    assert.doesNotMatch(r.txt, /Nome do sistema:/);
    assert.deepStrictEqual(regras(), [regraDaRede(OUTRO_NOME, 7734), regraDoTailscale(OUTRO_NOME, 7734)], "só as regras com o nome atual");
    assert.ok(await servidorNoAr(7734, 90), "ligado novamente" + fimDoLog(PASTA));
    encerrarTudo();
    gravar({ porta: 7750 });
    r = await bat("instalar-na-inicializacao.bat", []);
    assert.strictEqual(r.codigo, 0);
    assert.deepStrictEqual(regras().filter(x => /Tailscale/.test(x.nome)), [regraDoTailscale(OUTRO_NOME, 7750)], "a do Tailscale acompanha a porta");
    assert.ok(await servidorNoAr(7750, 90), "ligado na porta nova" + fimDoLog(PASTA));
    const c = JSON.parse(fs.readFileSync(cfg, "utf8"));
    assert.deepStrictEqual([c.appName, c.porta, c.pinAcesso], [OUTRO_NOME, 7750, PIN], "o PIN e as demais configurações continuam");
});

test("removedor: sem resposta, não remove nada; com N, mantém os processos; com S, encerra tudo; as configurações ficam", { timeout: 400000 }, async () => {
    const info = await servidorNoAr(7750, 30), antes = regras();
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    let r = await bat("remover-inicializacao.bat", [], { limite: 30 });
    assert.strictEqual(r.codigo, 1, "termina sozinho, sem repetir a pergunta para sempre");
    assert.ok(tarefas().length >= 1, "a tarefa continua");
    assert.deepStrictEqual(regras(), antes);

    r = await bat("remover-inicializacao.bat", ["talvez", "N"]);
    assert.strictEqual(r.codigo, 0, fimDoLog(PASTA));
    assert.match(r.txt, /Responda S ou N\./);
    assert.match(r.txt, /Inicializacao automatica REMOVIDA\./);
    assert.deepStrictEqual(tarefas(), []);
    assert.deepStrictEqual(regras(), antes.filter(x => !/Tailscale/.test(x.nome)), "sai só a regra do Tailscale");
    assert.strictEqual((await servidorNoAr(7750, 10)).pid, info.pid, "o servidor continua ligado");

    const config = ler(PASTA, "config.json");
    r = await bat("remover-inicializacao.bat", ["S"]);
    assert.strictEqual(r.codigo, 0, fimDoLog(PASTA));
    assert.match(r.txt, /Nenhum processo do relatorio ficou em execucao\./);
    assert.match(r.txt, /Nenhuma regra do Tailscale criada pelo instalador\./);
    assert.deepStrictEqual(processos(), []);
    assert.strictEqual(ler(PASTA, "config.json"), config, "as configurações ficam");
    assert.match(lerLog(PASTA), /encerramento solicitado por remover-inicializacao/, "saída ordenada");
    r = await bat("remover-inicializacao.bat", ["S"]);
    assert.strictEqual(r.codigo, 0, "sem nada a remover");
});
