"use strict";
// Verificação em um Windows de verdade: instala o sistema com o instalar-na-inicializacao.bat, usa a bandeja, os atalhos, o
// servidor e o api.ps1 como em uma loja e remove a inicialização com o remover-inicializacao.bat. Cria tarefa agendada, regras de
// firewall e processos no computador em que é executada; por isso só funciona na máquina descartável do GitHub (job "windows" de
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
// Pastas com os sinais que o cmd e o PowerShell leem como parte do comando: acento, espaço, apóstrofo, "&", colchetes e parênteses.
const PASTA = path.join(BASE, "Relatórios d'Água & Cia [nova] (1)"), PASTA_MENU = path.join(BASE, "Loja d'Oeste & Cia [centro] (2)"), PASTA_ERRO = path.join(BASE, "Relatórios (1)");
const TEMPORARIA = path.join(BASE, "Usuário D'Ávila (1)");   // a pasta temporária fica dentro da pasta do usuário do Windows
const NOME = "Loja d'Água & Cia (Centro)", OUTRO_NOME = "Mercado São João 24/7 [A]", OUTRO_NO_WINDOWS = "Mercado São João 24-7 [A]";
const PIN = "4321", FORA = { "X-Forwarded-For": "203.0.113.5" };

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
    "[pscustomobject]@{ nome = $_.TaskName; acao = (@($_.Actions | ForEach-Object { \"$($_.Execute) $($_.Arguments)\" }) -join ' | '); nivel = \"$($_.Principal.RunLevel) $($_.Principal.LogonType)\";" +
    "disparo = (@($_.Triggers | ForEach-Object { $_.CimClass.CimClassName -replace '^MSFT_Task|Trigger$', '' }) -join ' e '); opcoes = \"$($_.Settings.RestartCount)x $($_.Settings.ExecutionTimeLimit) $($_.Settings.DisallowStartIfOnBatteries)\" } }");
// Tarefa com a configuração completa: ao entrar no Windows e ao ligar, sem janela, sem elevação, sem limite de tempo e também na bateria.
const tarefaCompleta = (nome, dir) => ({ nome: nome + " - Relatorios", acao: "wscript.exe //B //Nologo \"" + path.join(dir, "launcher.vbs") + "\"", nivel: "Limited Interactive", disparo: "Logon e Boot", opcoes: "99x PT0S False" });
// Processos em execução com estes nomes cuja linha de comando combina com a expressão; sem argumentos, os do sistema, de qualquer pasta.
const processos = (nomes, linha) => lista("Get-CimInstance Win32_Process | Where-Object { $_.Name -match $env:NOMES -and $_.CommandLine -match $env:LINHA } | " +
    "ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; nome = $_.Name; sessao = $_.SessionId; linha = $_.CommandLine } }",
    { NOMES: "^(" + (nomes || "node|powershell|wscript") + ")\\.exe$", LINHA: linha || "servidor-relatorio\\.js|iniciar-tray\\.ps1|launcher\\.vbs" });
const encerrar = pid => spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)], { windowsHide: true });
function encerrarTudo() {   // a bandeja primeiro: ela religa o servidor
    for (const p of processos().sort((x, y) => (x.nome === "node.exe") - (y.nome === "node.exe"))) encerrar(p.pid);
}
// Tarefas e regras de firewall criadas pelo instalador.
const desfazer = () => ps("Get-ScheduledTask | Where-Object { $_.TaskName -like '*Relatorios' } | Unregister-ScheduledTask -Confirm:$false; Get-NetFirewallRule -DisplayName '* - Relatorios*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule");
const fecharNavegador = () => spawnSync("taskkill", ["/F", "/T", "/IM", "msedge.exe"], { windowsHide: true });   // só este teste o abre nesta máquina

const ler = (dir, nome) => fs.readFileSync(path.join(dir, nome), "utf8");
const lerLog = dir => { try { return ler(dir, "relatorio.log"); } catch (_) { return "(sem relatorio.log)"; } };
const fimDoLog = dir => "\n--- fim do relatorio.log ---\n" + lerLog(dir).split(/\r?\n/).slice(-45).join("\n");
// Repete a consulta até ela devolver algo verdadeiro; devolve o último resultado.
async function ate(segundos, consulta) {
    let r = null;
    for (const fim = Date.now() + segundos * 1000; Date.now() < fim; await esperar(300)) { try { r = await consulta(); if (r) return r; } catch (_) { r = null; } }
    return r;
}
// Espera o relatorio.log conter o texto (ele é gravado em lotes); devolve o log.
async function esperarLog(dir, regex, segundos) {
    assert.ok(await ate(segundos || 15, () => regex.test(lerLog(dir))), "o relatorio.log não registrou " + regex + fimDoLog(dir));
    return lerLog(dir);
}

function pedir(porta, caminho, { metodo = "GET", corpo, cab = {}, espera = 5000 } = {}) {
    return new Promise((ok, erro) => {
        const r = http.request({ host: "127.0.0.1", port: porta, path: caminho, method: metodo, headers: cab, agent: false, timeout: espera }, res => {
            let txt = "";
            res.setEncoding("utf8");
            res.on("data", c => { txt += c; });
            res.on("end", () => ok({ st: res.statusCode, txt }));
        });
        r.on("timeout", () => r.destroy(new Error("sem resposta em " + espera / 1000 + " s")));
        r.on("error", erro);
        r.end(corpo);
    });
}
const json = async (porta, caminho, opcoes) => JSON.parse((await pedir(porta, caminho, opcoes)).txt);
const ligarPin = async porta => assert.strictEqual((await pedir(porta, "/api/pin", { metodo: "POST", corpo: JSON.stringify({ pin: PIN }), cab: { "Content-Type": "application/json" } })).st, 200, "PIN ligado");
// Espera o servidor responder na porta; com "outroQue", só vale um processo diferente (servidor reiniciado). Devolve o /api/info.
const servidorNoAr = (porta, segundos, outroQue) => ate(segundos, async () => { const i = await json(porta, "/api/info"); return i.pid !== outroQue && i; });
// Servidor aberto sem a bandeja, com o Firebird simulado: a porta vem do config.json (ou da cópia dele).
async function ligarServidor(dir, porta) {
    const proc = spawn(process.execPath, ["servidor-relatorio.js", "--no-browser"], { cwd: dir, env: ambiente(dir), stdio: "ignore" });
    if (await servidorNoAr(porta, 30)) return proc;
    proc.kill();
    assert.fail("o servidor não ligou" + fimDoLog(dir));
}

// Executa um .bat na pasta dele, como no duplo clique, com as respostas em um ARQUIVO na entrada padrão (com um pipe, o "set /p"
// pode consumir mais de uma linha) e com tempo limite. O que apareceu na janela fica no log do GitHub.
let execucoes = 0;
async function bat(nome, respostas, { dir = PASTA, limite = 240, env } = {}) {
    const n = ++execucoes, entrada = path.join(BASE, "entrada-" + n + ".txt"), saida = path.join(BASE, "saida-" + n + ".txt");
    fs.mkdirSync(TEMPORARIA, { recursive: true });
    fs.writeFileSync(entrada, respostas.map(r => r + "\r\n").join(""));
    const variaveis = Object.assign({}, process.env, { TEMP: TEMPORARIA, TMP: TEMPORARIA }, env);
    delete variaveis.NODE_TEST_CONTEXT;   // com ela, o "node --test" do executar-testes.bat não executaria nenhum teste
    const e = fs.openSync(entrada, "r"), s = fs.openSync(saida, "w"), inicio = Date.now();
    const p = spawn("cmd.exe", ["/d", "/s", "/c", "\"\"" + path.join(dir, nome) + "\"\""], { cwd: dir, stdio: [e, s, s], windowsVerbatimArguments: true, windowsHide: true, env: variaveis });
    fs.closeSync(e); fs.closeSync(s);
    const codigo = await new Promise(ok => {
        const t = setTimeout(() => { encerrar(p.pid); ok("tempo esgotado"); }, limite * 1000);
        p.once("error", er => { clearTimeout(t); ok(er.message); });
        p.once("exit", c => { clearTimeout(t); ok(c); });
    });
    const txt = fs.readFileSync(saida, "utf8"), linhas = txt.split(/\r?\n/).map(l => l.length > 300 ? l.slice(0, 300) + "(" + (l.length - 300) + " caracteres omitidos)" : l);
    console.log("===== " + nome + " | respostas: " + JSON.stringify(respostas) + " | código: " + codigo + " | " + Math.round((Date.now() - inicio) / 1000) + " s\n" +
        (linhas.length > 150 ? linhas.slice(0, 60).concat("(" + (linhas.length - 60) + " linhas omitidas)") : linhas).join("\n") + "\n=====");
    return { codigo, txt };
}
// O cmd avisa em inglês nesta máquina quando um arquivo .bat tem um erro que ele percebe.
const COM_ERRO = /\bERRO\b|\[AVISO\]|AVISO:|was unexpected|not recognized|syntax of the command|cannot find/i;
// Abre o launcher.vbs na pasta dele, como no duplo clique e nos atalhos.
const abrirSistema = dir => assert.strictEqual(spawnSync("wscript.exe", [path.join(dir, "launcher.vbs")], { cwd: dir, timeout: 30000 }).status, 0, "launcher.vbs em " + dir);

// PATH com um "net.exe" que, na primeira vez, responde como se a conta não tivesse a permissão de Administrador; nas seguintes, chama o do Windows.
function semPermissao() {
    const dir = path.join(BASE, "sem permissao");
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(path.join(dir, "net.exe"))) ps("Add-Type -TypeDefinition $env:FONTE -OutputAssembly (Join-Path $env:DIR 'net.exe') -OutputType ConsoleApplication", { DIR: dir, FONTE:
        "using System; using System.Diagnostics; using System.IO; class Net { static int Main(string[] a) { string primeira = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, \"primeira\");" +
        "if (File.Exists(primeira)) { File.Delete(primeira); return 2; } ProcessStartInfo i = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, \"net.exe\"), String.Join(\" \", a));" +
        "i.UseShellExecute = false; using (Process p = Process.Start(i)) { p.WaitForExit(); return p.ExitCode; } } }" });
    fs.writeFileSync(path.join(dir, "primeira"), "");
    return dir + ";" + process.env.PATH;
}
// Sem a permissão, o instalador a pede ao Windows, que nesta máquina aceita sem perguntar, e continua em outra janela, com o
// próprio console. Espera essa janela terminar, confere que ela ficou aberta com o resultado e a fecha. "dir" é a pasta pelo caminho local.
async function instalarEmOutraJanela(nome, dir, porta, pastaDoBat) {
    const concluidas = () => (lerLog(dir).match(/\[INSTALL\] Instalacao concluida/g) || []).length, antes = concluidas();
    const r = await bat("instalar-na-inicializacao.bat", [], { dir: pastaDoBat || dir, env: { PATH: semPermissao() } });
    assert.ok(r.codigo === 0 && r.txt.includes("Uma nova janela elevada foi aberta - pode fechar esta."), nome + ": o instalador pediu a permissão" + fimDoLog(dir));
    assert.ok(await ate(120, () => concluidas() > antes), nome + ": a janela nova terminou a instalação" + fimDoLog(dir));
    const info = await servidorNoAr(porta, 90), abertas = processos("cmd", "instalar-na-inicializacao\\.bat");
    assert.ok(info, nome + ": o sistema foi ligado" + fimDoLog(dir));
    assert.strictEqual(abertas.length, 1, nome + ": a janela nova espera uma tecla: " + JSON.stringify(abertas));
    const tela = (await verConsole(abertas[0].pid, "Pronto! O icone aparecera na bandeja em instantes.")).texto;
    encerrar(abertas[0].pid);
    return { r, info, tela };
}

// api.ps1 pela linha de comando, na pasta dele, como em um script da loja. O endereço vem do config.json (porta e maquinaIP), como no uso normal.
const api = (...args) => apiEm(PASTA, ...args);
function apiEm(dir, ...args) {
    const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "api.ps1"), "-Endpoint"].concat(args),
        { encoding: "utf8", windowsHide: true, timeout: 120000, cwd: dir });
    const txt = r.stdout + r.stderr, i = r.stdout.search(/^\{\r?$/m);
    let resposta = null;
    try { resposta = JSON.parse(r.stdout.slice(i)); } catch (_) { /* sem JSON na resposta */ }
    return { codigo: r.status, txt, json: resposta };
}

// Abre o arquivo sem permitir nenhum outro acesso, como um antivírus ou uma cópia de segurança fazem, até soltar() ser chamado.
async function travar(arquivo) {
    const p = spawn(PS, ["-NoProfile", "-NonInteractive", "-Command", "$f=[IO.File]::Open($env:ARQUIVO,'Open','ReadWrite','None');[Console]::Out.WriteLine('travado');[void][Console]::In.ReadLine();$f.Close()"],
        { stdio: ["pipe", "pipe", "inherit"], windowsHide: true, env: Object.assign({}, process.env, { ARQUIVO: arquivo }) });
    const saiu = new Promise(ok => p.once("exit", ok));
    await Promise.race([new Promise(ok => p.stdout.once("data", ok)), saiu.then(() => { throw new Error("não foi possível travar " + path.basename(arquivo)); })]);
    assert.throws(() => fs.readFileSync(arquivo), /EBUSY|EPERM|EACCES/, "o arquivo está mesmo em uso");
    return { soltar: async () => { p.stdin.end("\n"); await saiu; } };
}

// ── Menu da bandeja, janelas e telas abertas ────────────────────────────────

// A bandeja de verdade, com um acréscimo antes de ela começar a esperar os cliques: um relógio abre o menu, clica no item pedido
// pelo teste e responde o que apareceu e os erros que a bandeja não mostra. As mensagens com um único botão "OK" são anotadas, em
// vez de ficarem na tela à espera de alguém.
const CLIQUES = `
$script:avisosDoTeste = New-Object System.Collections.ArrayList
function Show-Mensagem([string]$Texto, [string]$Titulo, [string]$Icone = "Information") { [void]$script:avisosDoTeste.Add("$Titulo | $Texto") }
function Show-Balao([string]$Titulo, [string]$Texto, [string]$Tipo = "Info", [int]$Ms = 3500) { [void]$script:avisosDoTeste.Add("$Titulo | $Texto") }
$script:relogioDoTeste = New-Object System.Windows.Forms.Timer
$script:relogioDoTeste.Interval = 100
$script:relogioDoTeste.Add_Tick({
    $pedido = Join-Path $DIR 'clique.json'
    if (-not [System.IO.File]::Exists($pedido)) { return }
    $script:relogioDoTeste.Stop()
    $r = @{ clicou = $false; cabecalho = @(); menu = @(); avisos = @(); erros = @() }
    try {
        $caminho = @(([System.IO.File]::ReadAllText($pedido) | ConvertFrom-Json).caminho)
        [System.IO.File]::Delete($pedido)
        $script:avisosDoTeste.Clear(); $Error.Clear()
        $menu.Show(20, 20)
        $r.cabecalho = @($cabTitulo, $cabStatus, $cabContagem | ForEach-Object { $_.AccessibilityObject.Name })
        $itens = $menu.Items; $item = $null
        for ($n = 0; $n -lt $caminho.Count; $n++) {
            $r.menu = @($itens | ForEach-Object { $_.Text }); $item = $null
            foreach ($i in $itens) { if ($i.Text -ceq $caminho[$n]) { $item = $i; break } }
            if (-not $item) { break }
            if ($n -lt $caminho.Count - 1) { $item.ShowDropDown(); $itens = $item.DropDownItems }
        }
        if ($item) { $r.clicou = [bool]$item.Enabled; $item.PerformClick() }
        $menu.Close()
    } catch { $r.erros += "$_" }
    $r.avisos = @($script:avisosDoTeste)
    $r.erros += @($Error | ForEach-Object { "$($_.InvocationInfo.ScriptLineNumber): $_" })
    $parcial = Join-Path $DIR 'clicado.tmp'
    [System.IO.File]::WriteAllText($parcial, (ConvertTo-Json $r -Compress -Depth 4))
    [System.IO.File]::Move($parcial, (Join-Path $DIR 'clicado.json'))
    $script:relogioDoTeste.Start()
})
$script:relogioDoTeste.Start()
`;
function prepararCliques(dir) {
    const arq = path.join(dir, "iniciar-tray.ps1"), original = fs.readFileSync(arq, "utf8"), ultimo = /^\[System\.Windows\.Forms\.Application\]::Run\(\)$/gm;
    assert.strictEqual((original.match(ultimo) || []).length, 1, "a bandeja espera os cliques em um único ponto");
    fs.writeFileSync(path.join(dir, "cliques.ps1"), CLIQUES);
    fs.writeFileSync(arq, original.replace(ultimo, ". (Join-Path $DIR 'cliques.ps1')\n$&"));
    return () => fs.writeFileSync(arq, original);
}
async function clicar(dir, ...caminho) {
    const pedido = path.join(dir, "clique.json"), resposta = path.join(dir, "clicado.json");
    fs.rmSync(resposta, { force: true });
    fs.writeFileSync(pedido + ".tmp", JSON.stringify({ caminho })); fs.renameSync(pedido + ".tmp", pedido);
    const r = await ate(60, () => fs.existsSync(resposta) && JSON.parse(fs.readFileSync(resposta, "utf8")));
    assert.ok(r, caminho.join(" > ") + ": a bandeja não respondeu" + fimDoLog(dir));
    console.log("clique: " + caminho.join(" > ") + " | " + JSON.stringify(r));
    assert.ok(r.clicou, caminho.join(" > ") + ": item ausente ou desativado");
    assert.deepStrictEqual(r.erros, [], caminho.join(" > ") + ": erros que a bandeja não mostra");
    return r;
}

// As janelas que o sistema abre, lidas e respondidas por um pequeno programa compilado no começo do teste. Uso:
//   ver <título>: o processo, o título, as classes e o texto de cada parte da janela (no título, "*" no fim vale por qualquer final);
//   apertar <título> <botão> <número do campo> <texto>: escreve o texto, se houver um, e aperta o botão (pelo nome ou pelo número);
//   fechar <título>: recusa ou fecha a janela;
//   todas: o título de cada janela aberta;
//   console <processo> <teclas>: digita as teclas ("~" é Enter) e devolve o título e o texto do console dele.
const JANELAS = path.join(BASE, "janelas.exe"), FONTE_JANELAS = String.raw`
using System; using System.Collections.Generic; using System.ComponentModel; using System.IO; using System.Runtime.InteropServices; using System.Text;
static class Janelas {
    delegate bool Visita(IntPtr janela, IntPtr nada);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visita v, IntPtr nada);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr janela, Visita v, IntPtr nada);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr janela);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, out uint processo);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr janela, uint mensagem, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr janela, StringBuilder texto, int maximo);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr janela, StringBuilder texto, int maximo);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Ler(IntPtr janela, uint mensagem, IntPtr w, StringBuilder texto, uint modo, uint espera, out IntPtr resposta);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Gravar(IntPtr janela, uint mensagem, IntPtr w, string texto, uint modo, uint espera, out IntPtr resposta);

    class Parte { public IntPtr Janela; public string Classe, Texto; public int Id; }
    static string Classe(IntPtr j) { StringBuilder s = new StringBuilder(260); GetClassName(j, s, 260); return s.ToString(); }
    static string Titulo(IntPtr j) { StringBuilder s = new StringBuilder(600); GetWindowText(j, s, 600); return s.ToString(); }
    static string Texto(IntPtr j) {
        IntPtr n;
        if (Ler(j, 0x000E, IntPtr.Zero, null, 2, 3000, out n) == IntPtr.Zero || n == IntPtr.Zero) return "";   // WM_GETTEXTLENGTH
        StringBuilder s = new StringBuilder((int)n + 1);
        Ler(j, 0x000D, (IntPtr)((int)n + 1), s, 2, 5000, out n);                                               // WM_GETTEXT
        return s.ToString();
    }
    static IntPtr Achar(string titulo) {
        IntPtr achada = IntPtr.Zero; bool comeco = titulo.EndsWith("*"); string t = titulo.TrimEnd('*');
        EnumWindows(delegate(IntPtr j, IntPtr nada) {
            string a = IsWindowVisible(j) ? Titulo(j) : "";
            if (a != "" && (comeco ? a.StartsWith(t, StringComparison.Ordinal) : a == t)) achada = j;
            return achada == IntPtr.Zero;
        }, IntPtr.Zero);
        return achada;
    }
    static List<string> Todas() {
        List<string> r = new List<string>();
        EnumWindows(delegate(IntPtr j, IntPtr nada) { if (IsWindowVisible(j) && Titulo(j) != "") r.Add(Titulo(j)); return true; }, IntPtr.Zero);
        return r;
    }
    static List<Parte> Partes(IntPtr janela) {
        List<Parte> r = new List<Parte>();
        EnumChildWindows(janela, delegate(IntPtr j, IntPtr nada) { r.Add(new Parte { Janela = j, Classe = Classe(j).ToUpperInvariant(), Texto = Texto(j), Id = GetDlgCtrlID(j) }); return true; }, IntPtr.Zero);
        return r;
    }
    static string Lista(List<Parte> partes) { return String.Join("; ", partes.ConvertAll(p => p.Classe + " " + p.Id + " '" + p.Texto + "'").ToArray()); }
    static void Apertar(IntPtr janela, string botao, string campo, string texto) {
        List<Parte> partes = Partes(janela);
        if (texto != "") {
            Parte c = partes.Find(p => p.Classe.Contains("EDIT") && (campo == "" || p.Id.ToString() == campo));
            IntPtr r;
            if (c == null || Gravar(c.Janela, 0x000C, IntPtr.Zero, texto, 2, 5000, out r) == IntPtr.Zero) throw new Exception("campo ausente entre: " + Lista(partes));   // WM_SETTEXT
        }
        Parte b = partes.Find(p => p.Classe.Contains("BUTTON") && (p.Texto.Replace("&", "") == botao || p.Id.ToString() == botao));
        if (b == null) throw new Exception("botao ausente entre: " + Lista(partes));
        if (Classe(janela) == "#32770") PostMessage(janela, 0x0111, (IntPtr)b.Id, b.Janela);   // caixa de mensagem e seletor de arquivos: WM_COMMAND
        else PostMessage(b.Janela, 0x00F5, IntPtr.Zero, IntPtr.Zero);                          // janelas do sistema: BM_CLICK
    }
    static void Fechar(IntPtr janela) {
        if (Classe(janela) == "#32770") foreach (int resposta in new int[] { 7, 2 }) PostMessage(janela, 0x0111, (IntPtr)resposta, IntPtr.Zero);   // Nao e Cancelar
        else PostMessage(janela, 0x0010, IntPtr.Zero, IntPtr.Zero);                                                                           // WM_CLOSE
    }

    [StructLayout(LayoutKind.Sequential)] struct Ponto { public short X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct Tela { public Ponto Tamanho, Cursor; public short Cores, Esquerda, Topo, Direita, Base; public Ponto Maximo; }
    [StructLayout(LayoutKind.Explicit)] struct Tecla {
        [FieldOffset(0)] public ushort Tipo; [FieldOffset(4)] public int Descida; [FieldOffset(8)] public ushort Vezes; [FieldOffset(10)] public ushort Codigo;
        [FieldOffset(12)] public ushort Posicao; [FieldOffset(14)] public ushort Letra; [FieldOffset(16)] public uint Estado;
    }
    [DllImport("kernel32.dll")] static extern bool FreeConsole();
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint processo);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFile(string nome, uint acesso, uint partilha, IntPtr seguranca, uint modo, uint atributos, IntPtr modelo);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetConsoleScreenBufferInfo(IntPtr console, out Tela tela);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool ReadConsoleOutputCharacter(IntPtr console, [Out] char[] texto, uint quantas, Ponto inicio, out uint lidas);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool WriteConsoleInputW(IntPtr console, Tecla[] teclas, uint quantas, out uint gravadas);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetConsoleTitle(StringBuilder titulo, uint maximo);
    static void LerConsole(uint processo, string teclas, List<string> r) {
        FreeConsole();
        if (!AttachConsole(processo)) throw new Win32Exception();
        IntPtr entrada = CreateFile("CONIN$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero), saida = CreateFile("CONOUT$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        uint n; Tela tela; StringBuilder titulo = new StringBuilder(600), texto = new StringBuilder();
        foreach (char c in teclas) {
            Tecla[] t = new Tecla[2];
            for (int i = 0; i < 2; i++) { t[i].Tipo = 1; t[i].Descida = 1 - i; t[i].Vezes = 1; t[i].Codigo = (ushort)(c == '~' ? 13 : 0); t[i].Letra = c == '~' ? '\r' : c; }
            if (!WriteConsoleInputW(entrada, t, 2, out n)) throw new Win32Exception();
        }
        if (!GetConsoleScreenBufferInfo(saida, out tela)) throw new Win32Exception();
        for (int y = Math.Max(0, tela.Cursor.Y - 200); y <= tela.Cursor.Y; y++) {
            char[] linha = new char[tela.Tamanho.X]; Ponto p; p.X = 0; p.Y = (short)y;
            if (!ReadConsoleOutputCharacter(saida, linha, (uint)linha.Length, p, out n)) throw new Win32Exception();
            texto.Append(new string(linha, 0, (int)n).TrimEnd()).Append('\n');
        }
        GetConsoleTitle(titulo, 600);
        r.Add(titulo.ToString()); r.Add(texto.ToString());
    }

    static int Main(string[] a) {
        Stream resposta = Console.OpenStandardOutput(); TextWriter erros = Console.Error;   // antes de trocar de console
        try {
            List<string> r = new List<string>();
            if (a[0] == "console") LerConsole(uint.Parse(a[1]), a[2], r);
            else if (a[0] == "todas") r = Todas();
            else {
                IntPtr j = Achar(a[1]); uint processo;
                if (j == IntPtr.Zero) return 2;
                GetWindowThreadProcessId(j, out processo);
                r.Add(processo.ToString()); r.Add(Titulo(j));
                if (a[0] == "ver") { List<Parte> partes = Partes(j); r.Add(String.Join(" ", partes.ConvertAll(p => p.Classe).ToArray())); foreach (Parte p in partes) if (p.Texto != "") r.Add(p.Texto); }
                else if (a[0] == "apertar") Apertar(j, a[2], a[3], a[4]);
                else Fechar(j);
            }
            byte[] b = new UTF8Encoding(false).GetBytes(String.Join("\0", r.ToArray()));
            resposta.Write(b, 0, b.Length); resposta.Flush();
            return 0;
        } catch (Exception e) { erros.WriteLine(e.Message); return 1; }
    }
}
`;
// Devolve a lista de respostas, ou null se a janela não existir.
function janelas(...args) {
    const r = spawnSync(JANELAS, args.map(String), { encoding: "utf8", windowsHide: true, timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
    if (r.status === 2) return null;
    if (r.status !== 0) throw new Error("janelas.exe " + args.join(" | ") + ": " + (r.error || "") + r.stderr);
    return r.stdout.split("\0");
}
// Espera a janela mostrar um texto que combine com a expressão; devolve o processo e o texto dela.
async function janela(titulo, texto) {
    let vista = null;
    const pronta = await ate(30, () => {
        try { const r = janelas("ver", titulo); vista = r && { pid: +r[0], titulo: r[1], classes: r[2], texto: r.slice(3).join("\n") }; } catch (e) { vista = { erro: e.message, texto: "" }; }
        return vista && texto.test(vista.texto);
    });
    console.log("janela: " + JSON.stringify(vista).slice(0, 900));
    assert.ok(pronta, "a janela \"" + titulo + "\" não mostrou " + texto + ". Abertas: " + JSON.stringify(janelas("todas")));
    return vista;
}
// Clique que abre uma janela à espera de uma resposta: confere o texto dela, responde e devolve o resultado do clique.
async function clicarEResponder(dir, caminho, titulo, texto, botao, escrever) {
    const clique = clicar(dir, ...caminho);
    clique.catch(() => {});
    try { await janela(titulo, texto); janelas("apertar", titulo, botao, "", escrever || ""); } catch (e) { try { janelas("fechar", titulo); } catch (_) { /* vale o primeiro erro */ } throw e; }
    return clique;
}
// Espera o console do processo mostrar o texto; devolve o título e o texto dele. A comparação não conta os espaços, porque o
// console quebra as linhas na largura da janela.
async function verConsole(pid, texto) {
    const junto = s => s.replace(/\s+/g, "");
    let visto = null, erro = "";
    const pronto = await ate(40, () => { try { visto = janelas("console", pid, ""); } catch (e) { erro = e.message; } return visto && junto(visto[1]).includes(junto(texto)); });
    console.log("console de " + pid + ": " + JSON.stringify(visto && [visto[0], visto[1].slice(-1500)]) + " " + erro);
    assert.ok(pronto, "o console não mostrou: " + texto + " " + erro);
    return { titulo: visto[0], texto: visto[1] };
}
// Espera abrir o programa com esta linha de comando; devolve o processo.
async function aberto(nome, linha) {
    const p = await ate(20, () => { const l = processos(nome, linha); return l.length && l; });
    assert.ok(p && p.length === 1, nome + " com " + linha + ": " + JSON.stringify(p));
    return p[0].pid;
}
// Pastas abertas no Explorer; fecha a indicada, se houver.
const pastasAbertas = fechar => lista("(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { try { $p = $_.Document.Folder.Self.Path; if ($p -eq $env:FECHAR) { $_.Quit() }; $p } catch {} }", { FECHAR: fechar || "" });

// Tela aberta no computador do servidor, sem navegador: a mesma conexão de eventos que o relatório mantém com o servidor.
async function abrirTela(porta) {
    const eventos = [], recargas = [];   // o servidor também pede a recarga por conta própria, quando o relatório do dia fica pronto
    const req = http.get({ host: "127.0.0.1", port: porta, path: "/api/events", agent: false });
    await new Promise((ok, erro) => {
        req.on("error", erro);
        req.once("response", res => {
            let resto = "";
            res.setEncoding("utf8").on("error", () => {});   // o servidor pode ser encerrado com a tela aberta
            res.on("data", c => {
                const partes = (resto + c).split("\n\n"); resto = partes.pop();
                for (const p of partes) { const m = /^data: (.*)$/m.exec(p), e = m && JSON.parse(m[1]); if (e) (e.type === "reload" ? recargas : eventos).push(e); }
            });
            ok();
        });
    });
    // Eventos recebidos desde a última consulta, depois de chegarem pelo menos "quantos".
    const novos = async quantos => { await ate(5, () => eventos.length >= quantos); return eventos.splice(0); };
    assert.strictEqual((await novos(1))[0].type, "connected");
    return { novos, recargas, fechar: () => req.destroy() };
}

test.before(() => {
    const d = JSON.parse(ps("ConvertTo-Json -Compress @{ windows = (Get-CimInstance Win32_OperatingSystem).Caption; build = [Environment]::OSVersion.Version.ToString(); ps = $PSVersionTable.PSVersion.ToString(); " +
        "usuario = \"$env:USERDOMAIN\\$env:USERNAME\"; sessao = [System.Diagnostics.Process]::GetCurrentProcess().SessionId; interativo = [Environment]::UserInteractive; explorer = @(Get-Process explorer -ErrorAction SilentlyContinue).Count }"));
    console.log("Ambiente: " + JSON.stringify(d) + " | Node " + process.version + " | pasta " + BASE);
    assert.match(d.ps, /^5\.1\./);
    ps("Add-Type -TypeDefinition $env:FONTE -OutputAssembly $env:DESTINO -OutputType ConsoleApplication -IgnoreWarnings", { FONTE: FONTE_JANELAS, DESTINO: JANELAS });
});
test.after(() => {
    encerrarTudo();
    fecharNavegador();
    desfazer();
    try { fs.rmSync(BASE, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (_) { /* a máquina é descartada em seguida */ }
});

// ── Arquivos em uso por outro programa ──────────────────────────────────────

test("arquivos em uso: com o config.json travado por outro programa, o gerador, o servidor e o instalador usam a cópia e não o alteram", async () => {
    const porta = await portaLivre(), dir = montarPasta({ appName: "LOJA TESTE", porta, proibidos: ["TERMO OCULTO"], pinAcesso: PIN }), arq = path.join(dir, "config.json");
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
        proc = await ligarServidor(dir, porta);
        assert.strictEqual((await pedir(porta, "/api/db-status", { cab: FORA })).st, 401, "o PIN da cópia vale");
        await trava.soltar(); trava = null;
        assert.strictEqual(JSON.parse(fs.readFileSync(arq, "utf8")).pinAcesso, PIN, "o arquivo não perdeu nada");
        // Sem a cópia, o instalador para, e nada é gravado.
        proc.kill(); await esperar(500);
        fs.rmSync(arq + ".bak");
        const antes = fs.readFileSync(arq);
        trava = await travar(arq);
        assert.strictEqual(auxiliar().status, 3);
        await trava.soltar(); trava = null;
        assert.ok(fs.readFileSync(arq).equals(antes));
    } finally { if (trava) await trava.soltar(); if (proc) proc.kill(); }
});

test("arquivos em uso: com o pin-sessoes.json travado ao ligar, os administradores voltam a ser aceitos sem digitar o PIN", async () => {
    const porta = await portaLivre(), dir = montarPasta({ porta, pinAcesso: PIN, pinAdmin: "987654" }), arq = path.join(dir, "pin-sessoes.json");
    const acesso = ck => pedir(porta, "/api/pin", { cab: Object.assign({ Cookie: ck }, FORA) }).then(r => r.st);
    let proc = await ligarServidor(dir, porta), trava = null;
    try {
        const cookie = await new Promise((ok, erro) => {
            const r = http.request({ host: "127.0.0.1", port: porta, path: "/entrar", method: "POST", agent: false, headers: Object.assign({ "Content-Type": "application/x-www-form-urlencoded" }, FORA) },
                res => { res.resume(); ok(String((res.headers["set-cookie"] || [""])[0]).split(";")[0]); });
            r.on("error", erro); r.end("pin=987654");
        });
        assert.strictEqual(await acesso(cookie), 200);
        proc.kill(); await esperar(500);
        const texto = fs.readFileSync(arq, "utf8");
        trava = await travar(arq);
        proc = await ligarServidor(dir, porta);
        assert.strictEqual(await acesso(cookie), 401, "sem a lista, nenhum código antigo é aceito");
        await esperarLog(dir, /pin-sessoes\.json não pôde ser lido \(falha de leitura: E\w+\) e não foi alterado/);
        await trava.soltar(); trava = null;
        assert.strictEqual(fs.readFileSync(arq, "utf8"), texto, "o arquivo continua como estava");
        await esperar(1100);
        assert.strictEqual(await acesso(cookie), 200, "volta a ser aceito, sem digitar o PIN");
    } finally { if (trava) await trava.soltar(); proc.kill(); }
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
            abrirSistema(dir);
            const info = await servidorNoAr(c.porta, 60);
            assert.ok(info, c.caso + ": o servidor não respondeu na porta " + c.porta + fimDoLog(dir));
            assert.strictEqual(info.pasta, dir, c.caso);
            const log = await esperarLog(dir, /\[TRAY\] Servidor respondendo na porta \d+/, 30);
            assert.match(log, new RegExp("\\[TRAY\\] Tray iniciando \\| App: " + (c.nome || "Relatorios") + " \\| Porta: " + c.porta), c.caso + ": a bandeja leu o mesmo que o servidor");
            assert.strictEqual((await pedir(c.porta, "/api/db-status", { cab: FORA })).st, c.suspensa ? 503 : c.pin ? 401 : 200, c.caso + ": acesso pela rede" + fimDoLog(dir));
            if (c.suspensa) assert.strictEqual(fs.readFileSync(arq, "utf8"), c.config, c.caso + ": o arquivo não é alterado");
            else {
                const salvo = JSON.parse(fs.readFileSync(arq, "utf8"));
                if (c.nome) assert.deepStrictEqual([salvo.appName, salvo.porta, salvo.pinAcesso], [c.nome, c.porta, c.pin ? PIN : undefined], c.caso + ": nada se perdeu");
            }
        } finally { encerrarTudo(); }
    }
});

// ── Menu da bandeja e atalhos ───────────────────────────────────────────────

// Loja com o PIN ligado, porta própria e um programa no menu. O banco é o simulado.
function montarLojaDoMenu() {
    if (fs.existsSync(PASTA_MENU)) return;
    copiarSistema(PASTA_MENU, true);
    fs.writeFileSync(path.join(PASTA_MENU, "gravar.js"), "require('fs').writeFileSync(__filename + '.txt', process.argv[2]);");
    fs.writeFileSync(path.join(PASTA_MENU, "config.json"), JSON.stringify({ appName: NOME, porta: 7743, pinAcesso: PIN, fbHost: "127.0.0.1", fdbPath: "C:\\Dados do PDV\\xxx.FDB",
        programas: [{ nome: "Vendas & Estoque", caminho: process.execPath, args: [path.join(PASTA_MENU, "gravar.js"), "aberto pela bandeja"] }] }, null, 2));
}

test("bandeja: cada opção do menu funciona com o PIN ligado, em uma pasta com sinais no nome", { timeout: 900000 }, async t => {
    montarLojaDoMenu();
    const dir = PASTA_MENU, porta = 7743, restaurar = prepararCliques(dir), foco = { type: "foco" }, telas = async () => (await json(porta, "/api/sse-clients")).clients;
    let tela = null;
    try {
        abrirSistema(dir);
        let info = await servidorNoAr(porta, 60);
        assert.ok(info, "o servidor não respondeu" + fimDoLog(dir));
        assert.strictEqual((await pedir(porta, "/api/db-status", { cab: FORA })).st, 401, "o PIN está ligado");
        await ate(20, async () => (await json(porta, "/api/db-status")).ok);

        await t.test("sem nenhuma tela aberta, a bandeja abre o navegador", async () => {
            try {
                const r = await clicar(dir, "Atualizar dados de hoje");
                assert.deepStrictEqual(r.cabecalho, [NOME, "No ar · banco conectado", "0 telas abertas · 0 aparelhos na rede"]);
                assert.ok(await ate(60, async () => await telas() === 1), "o navegador abriu o relatório" + fimDoLog(dir));
                await clicar(dir, "Abrir em nova aba do navegador");
                assert.ok(await ate(60, async () => await telas() === 2), "mais uma tela" + fimDoLog(dir));
                await clicar(dir, "Abrir no celular (QR code)...");
                assert.ok(await ate(60, () => janelas("todas").some(j => j.startsWith(NOME + " — abrir no celular"))), "a página do QR code. Abertas: " + JSON.stringify(janelas("todas")));
            } finally { fecharNavegador(); }
            assert.ok(await ate(20, async () => await telas() === 0), "a tela fechada deixa de ser contada");
        });

        tela = await abrirTela(porta);
        await t.test("com uma tela aberta, os pedidos vão para ela", async () => {
            const temas = (await json(porta, "/api/temas")).temas, tema = temas[temas.length - 1];
            let r = null;
            for (const [caminho, eventos, avisos] of [
                [["Abrir relatório"], [{ type: "navigate", url: "/" }], []],
                [["Atualizar dados de hoje"], [{ type: "navigate", url: "/" }, foco], []],
                [["Gerar por período..."], [{ type: "navigate-hash", hash: "periodo" }, foco], []],
                [["Telas abertas", "Trazer o relatório para frente"], [foco], []],
                [["Telas abertas", "Tema das telas", tema.nome], [{ type: "tema", id: tema.id, nome: tema.nome }], [NOME + " | Tema “" + tema.nome + "” aplicado em 1 tela."]],
                [["Configurações", "Editar configurações..."], [{ type: "navigate-hash", hash: "config" }, foco], []]
            ]) {
                r = await clicar(dir, ...caminho);
                assert.deepStrictEqual([await tela.novos(eventos.length), r.avisos], [eventos, avisos], caminho.join(" > "));
            }
            assert.strictEqual(r.cabecalho[2], "1 tela aberta · 0 aparelhos na rede");
            tela.recargas.length = 0;
            r = await clicar(dir, "Telas abertas", "Recarregar todas as telas");
            assert.ok(await ate(5, () => tela.recargas.length), "a tela recebeu o pedido");
            assert.deepStrictEqual(r.avisos, [NOME + " | Recarregando 1 tela."]);
        });

        await t.test("informações, endereço e programas", async () => {
            let r = await clicar(dir, "Configurações", "Status do banco de dados...");
            assert.deepStrictEqual(r.avisos, [NOME + " | Banco de dados (Firebird)\n\nEstado: Conectado (somente leitura).\nServidor do banco: 127.0.0.1\nArquivo: C:\\Dados do PDV\\xxx.FDB"]);
            r = await clicar(dir, "Ferramentas", "Informações do sistema...");
            for (const trecho of [NOME + " - Informações | Servidor: " + info.servidor, "Gerador: " + info.gerador, "Telas abertas: 1", "Pasta: " + dir]) assert.ok(r.avisos[0].includes(trecho), trecho);
            r = await clicar(dir, "Ferramentas", "Copiar endereço de acesso");
            const endereco = (/Copiado: (http:\/\/[\d.]+:7743)\n/.exec(r.avisos[0]) || [])[1];
            assert.ok(endereco, JSON.stringify(r.avisos));
            assert.strictEqual(ps("Get-Clipboard"), endereco);
            r = await clicar(dir, "Ferramentas", "Programas", "Vendas && Estoque");   // no menu, "&&" aparece como "&"
            assert.deepStrictEqual(r.avisos, []);
            assert.ok(await ate(20, () => fs.existsSync(path.join(dir, "gravar.js.txt"))), "o programa do config.json foi aberto" + fimDoLog(dir));
            assert.strictEqual(ler(dir, "gravar.js.txt"), "aberto pela bandeja");
        });

        await t.test("pasta do sistema, log no Bloco de Notas e log ao vivo", async () => {
            await clicar(dir, "Ferramentas", "Abrir pasta do sistema");
            assert.ok(await ate(30, () => pastasAbertas(dir).includes(dir)), "a pasta foi aberta: " + JSON.stringify(pastasAbertas()));
            await clicar(dir, "Ferramentas", "Abrir o log (relatorio.log)");
            encerrar((await janela("relatorio.log - *", /\[TRAY\] Tray iniciando \| App: Loja d'Água & Cia \(Centro\) \| Porta: 7743/)).pid);
            await clicar(dir, "Ferramentas", "Acompanhar o log ao vivo");
            const pid = await aberto("powershell", "log ao vivo");
            await verConsole(pid, lerLog(dir).trim().split(/\r?\n/).pop());   // o fim do log já aparece ao abrir
            fs.appendFileSync(path.join(dir, "relatorio.log"), "linha gravada com o log aberto: acentuação\r\n");
            assert.strictEqual((await verConsole(pid, "linha gravada com o log aberto: acentuação")).titulo, NOME + " - log ao vivo");
            encerrar(pid);
        });

        await t.test("menu do api.ps1", async () => {
            await clicar(dir, "Ferramentas", "Cliente da API (api.ps1)");
            const pid = await aberto("powershell", "\\\\api\\.ps1");
            assert.strictEqual((await verConsole(pid, "Selecione a operacao (H = listar comandos):")).titulo, NOME + " - Cliente API");
            janelas("console", pid, "33~");   // info
            await verConsole(pid, "\"pid\": " + info.pid + ",");
            encerrar(pid);
        });

        await t.test("janelas: dispositivos, aviso para as telas e troca do banco", async () => {
            const dispositivos = NOME + " - Dispositivos conectados";
            await clicar(dir, "Dispositivos conectados...");
            await janela(dispositivos, /^0 aparelhos na rede — atualizado às \d\d:\d\d:\d\d \(esta máquina não aparece\)$/m);
            janelas("apertar", dispositivos, "Fechar", "", "");
            assert.ok(await ate(10, () => janelas("ver", dispositivos) === null), "o botão fecha a janela");
            const r = await clicarEResponder(dir, ["Telas abertas", "Enviar aviso para as telas..."], NOME + " - Enviar aviso", /^Mensagem que vai aparecer em destaque em todas as telas abertas/m, "OK", "Atenção: a loja fecha às 18 h");
            assert.deepStrictEqual([await tela.novos(1), r.avisos], [[{ type: "aviso", msg: "Atenção: a loja fecha às 18 h", segundos: 15 }], [NOME + " | Aviso enviado para 1 tela."]]);
            await clicarEResponder(dir, ["Configurações", "Selecionar banco (FDB)..."], NOME + " - Selecionar banco", /^O banco de dados atual está conectado e em funcionamento\./m, "6");   // 6 = Sim
            assert.deepStrictEqual(await tela.novos(1), [{ type: "navigate", url: "/selecionar-fdb" }]);
        });

        await t.test("seletor de arquivos: o caminho escolhido chega com os acentos", async () => {
            const banco = path.join(BASE, "Automação & Dados (1)", "xxx.FDB"), titulo = NOME + " — Selecionar banco de dados (.fdb)";
            fs.mkdirSync(path.dirname(banco), { recursive: true }); fs.writeFileSync(banco, "");
            let resposta = null;
            pedir(porta, "/api/abrir-picker-fdb", { cab: { "X-Cliente": "Tela" }, espera: 120000 }).then(r => { resposta = JSON.parse(r.txt); }, e => { resposta = e.message; });
            // O campo "Nome do arquivo" tem o número 1148, e o botão Abrir, o 1. Até a janela ficar pronta, a resposta é repetida.
            await ate(60, async () => { if (!resposta && janelas("apertar", titulo, "1", "1148", banco)) await esperar(2000); return resposta; });
            assert.deepStrictEqual(resposta, { ok: true, caminho: banco }, "janela: " + JSON.stringify(janelas("ver", titulo)));
        });

        await t.test("reiniciar e sair: saída ordenada, com aviso às telas", async () => {
            await clicar(dir, "Reiniciar servidor");
            assert.deepStrictEqual(await tela.novos(1), [{ type: "encerrando", reiniciando: true }]);
            const novo = await servidorNoAr(porta, 30, info.pid);
            assert.ok(novo, "o servidor voltou" + fimDoLog(dir));
            info = novo;
            assert.match(await esperarLog(dir, /reinício solicitado por bandeja/), /Servidor reiniciado manualmente com sucesso/);
            tela.fechar(); tela = await abrirTela(porta);
            const r = await clicar(dir, "Sair");
            assert.match(r.avisos[0], /Servidor encerrado \| O servidor de relatórios foi encerrado\./);
            assert.deepStrictEqual(await tela.novos(1), [{ type: "encerrando", reiniciando: false }]);
            assert.ok(await ate(30, () => processos().length === 0), "a bandeja e o servidor terminam: " + JSON.stringify(processos()) + fimDoLog(dir));
            assert.match(lerLog(dir), /\[TRAY\] Servidor encerrado pela bandeja \(ordenado\)/);
        });
    } finally { if (tela) tela.fechar(); encerrarTudo(); fecharNavegador(); restaurar(); }
});

test("atalhos: o do dia, o por data e o por intervalo ligam o sistema e abrem o navegador; o node-firebird.bat e o executar-testes.bat terminam certo", { timeout: 400000 }, async () => {
    montarLojaDoMenu();
    const dir = PASTA_MENU, porta = 7743, telas = async () => (await json(porta, "/api/sse-clients")).clients;
    const pronto = async (i, f) => (await json(porta, "/pronto?k=" + encodeURIComponent(i + "|" + f))).pronto;   // só consulta: quem pede o relatório é o navegador
    try {
        // Sem o launcher.vbs, cada atalho avisa e termina, em vez de abrir uma página que não responde.
        const launcher = path.join(dir, "launcher.vbs");
        fs.renameSync(launcher, launcher + ".guardado");
        for (const [nome, respostas] of [["gerar_relatorio_do_dia.bat", []], ["gerar_relatorio_por_data.bat", ["15/1"]], ["gerar_relatorio_intervalo.bat", ["1/1", "31/1"]]]) {
            const r = await bat(nome, respostas, { dir });
            assert.deepStrictEqual([r.codigo, r.txt.includes("ERRO: launcher.vbs nao encontrado em:"), r.txt.includes("  " + dir + "\\")], [1, true, true], nome);
        }
        fs.renameSync(launcher + ".guardado", launcher);

        let r = await bat("gerar_relatorio_do_dia.bat", [], { dir });
        assert.strictEqual(r.codigo, 0);
        assert.doesNotMatch(r.txt, COM_ERRO);
        assert.ok(await servidorNoAr(porta, 10), "o atalho ligou o servidor na porta do config.json" + fimDoLog(dir));
        assert.ok(await ate(60, async () => await telas() >= 1), "o navegador abriu o relatório do dia" + fimDoLog(dir));
        r = await bat("gerar_relatorio_por_data.bat", ["15/1/2026"], { dir });
        assert.deepStrictEqual([r.codigo, /Data: 15\/01\/2026/.test(r.txt), COM_ERRO.test(r.txt)], [0, true, false]);
        assert.ok(await ate(60, () => pronto("2026-01-15", "2026-01-15")), "o navegador pediu o relatório da data" + fimDoLog(dir));
        r = await bat("gerar_relatorio_intervalo.bat", ["1-1-2026", "31/01/26"], { dir });
        assert.deepStrictEqual([r.codigo, /Periodo: 01\/01\/2026 ate 31\/01\/2026/.test(r.txt), COM_ERRO.test(r.txt)], [0, true, false]);
        assert.ok(await ate(60, () => pronto("2026-01-01", "2026-01-31")), "o navegador pediu o relatório do período" + fimDoLog(dir));
        for (const [nome, respostas] of [["gerar_relatorio_por_data.bat", ["31/13"]], ["gerar_relatorio_intervalo.bat", ["1/1", "abc"]]]) {
            r = await bat(nome, respostas, { dir });
            assert.deepStrictEqual([r.codigo, /Data invalida\./.test(r.txt)], [1, true], nome);
        }
        fecharNavegador();
        assert.ok(await ate(20, async () => await telas() === 0), "a tela fechada deixa de ser contada");
        r = apiEm(dir, "abrir-navegador");
        assert.ok(r.codigo === 0 && r.json.msg.includes("http://localhost:" + porta + "/"), r.txt);
        assert.ok(await ate(60, async () => await telas() >= 1), "o api.ps1 abriu o relatório no navegador, sem pedir o PIN" + fimDoLog(dir));

        r = await bat("node-firebird.bat", [], { dir });
        assert.deepStrictEqual([r.codigo, /\[OK\] Modulo node-firebird ja esta instalado\./.test(r.txt)], [0, true]);
        fs.mkdirSync(path.join(dir, "test"), { recursive: true });
        fs.copyFileSync(path.join(RAIZ_PROJETO, "test", "executar-testes.bat"), path.join(dir, "test", "executar-testes.bat"));
        fs.writeFileSync(path.join(dir, "test", "apoio.js"), "");
        for (const [valor, codigo, aviso] of [[1, 0, "[OK] Todos os testes passaram."], [2, 1, "[FALHA] Um ou mais testes falharam"]]) {
            fs.writeFileSync(path.join(dir, "test", "um.test.js"), "require('node:test')('um', () => require('node:assert').strictEqual(1, " + valor + "));");
            r = await bat("test\\executar-testes.bat", [], { dir });
            assert.deepStrictEqual([r.codigo, r.txt.includes(aviso), r.txt.includes("Pasta: " + dir)], [codigo, true, true]);
        }
    } finally { encerrarTudo(); fecharNavegador(); }
});

// ── Instalador ──────────────────────────────────────────────────────────────

test("instalador: auxiliar com falha ou config.json sem condição de uso têm mensagens próprias, e nada é alterado", { timeout: 300000 }, async () => {
    const dir = copiarSistema(PASTA_ERRO, true);
    const cfg = path.join(dir, "config.json"), aux = path.join(dir, "_config-instalador.js"), original = fs.readFileSync(aux), cortado = "{\"appName\": \"LOJA\", \"pinAcesso\": \"43";
    fs.writeFileSync(cfg, cortado);
    let r = await bat("instalar-na-inicializacao.bat", [], { dir });
    assert.strictEqual(r.codigo, 1);
    assert.match(r.txt, /ERRO: o config\.json nao pode ser usado/);
    assert.doesNotMatch(r.txt, /nao foi possivel conferir|"43|pinAcesso/);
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

test("instalador: sem o _criar-tarefa.ps1, usa a tarefa básica ou, com apóstrofo na pasta ou sem o Agendador, um atalho na pasta Inicializar; o removedor os apaga", { timeout: 600000 }, async () => {
    montarLojaDoMenu();
    copiarSistema(PASTA_ERRO, true);
    fs.rmSync(path.join(PASTA_ERRO, "config.json.bak"), { force: true });
    fs.writeFileSync(path.join(PASTA_ERRO, "config.json"), JSON.stringify({ appName: OUTRO_NOME, porta: 7745 }));
    for (const dir of [PASTA_ERRO, PASTA_MENU]) fs.rmSync(path.join(dir, "_criar-tarefa.ps1"), { force: true });
    const falso = path.join(BASE, "sem agendador");   // um schtasks.exe que recusa tudo
    fs.mkdirSync(falso);
    ps("Add-Type -TypeDefinition 'class Falso { static int Main() { return 1; } }' -OutputAssembly (Join-Path $env:FALSO 'schtasks.exe') -OutputType ConsoleApplication", { FALSO: falso });
    const inicializar = path.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
    fs.mkdirSync(inicializar, { recursive: true });
    const atalhos = () => lista("Get-ChildItem -LiteralPath (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs\\Startup') -Filter '*Relatorios.lnk' | ForEach-Object { $a = (New-Object -ComObject WScript.Shell).CreateShortcut($_.FullName);" +
        "[pscustomobject]@{ nome = $_.Name; alvo = \"$($a.TargetPath) $($a.Arguments)\".ToLower() } }");
    try {
        for (const [caso, dir, porta, nome, env] of [["tarefa básica", PASTA_ERRO, 7745, OUTRO_NO_WINDOWS], ["apóstrofo na pasta", PASTA_MENU, 7743, NOME], ["sem o Agendador", PASTA_ERRO, 7745, OUTRO_NO_WINDOWS, { PATH: falso + ";" + process.env.PATH }]]) {
            const basica = caso === "tarefa básica", launcher = "\"" + path.join(dir, "launcher.vbs") + "\"";
            let r = await bat("instalar-na-inicializacao.bat", [], { dir, env });
            assert.strictEqual(r.codigo, 0, caso + fimDoLog(dir));
            assert.match(r.txt, basica ? /\[OK\] Tarefa ajustada: inicia tambem na bateria e sem limite de tempo\./ : /Tarefa agendada nao criada\. Usando um atalho na pasta Inicializar/, caso);
            assert.doesNotMatch(r.txt, COM_ERRO, caso);
            assert.deepStrictEqual(tarefas(), basica ? [{ nome: nome + " - Relatorios", acao: "wscript.exe " + launcher, nivel: "Limited Interactive", disparo: "Logon", opcoes: "0x PT0S False" }] : [], caso);
            assert.deepStrictEqual(atalhos(), basica ? [] : [{ nome: nome + " Relatorios.lnk", alvo: (path.join(process.env.SystemRoot, "System32", "wscript.exe") + " " + launcher).toLowerCase() }], caso);
            assert.ok(await servidorNoAr(porta, 60), caso + ": o instalador ligou o sistema" + fimDoLog(dir));
            r = await bat("remover-inicializacao.bat", ["S"], { dir });
            assert.strictEqual(r.codigo, 0, caso + fimDoLog(dir));
            assert.deepStrictEqual([tarefas(), atalhos(), processos()], [[], [], []], caso);
        }
    } finally {
        encerrarTudo();
        for (const f of fs.readdirSync(inicializar)) if (/Relatorios\.lnk$/.test(f)) fs.rmSync(path.join(inicializar, f));
        desfazer();
    }
});

// O sistema pode ficar em uma pasta de rede, aberta por uma letra (R:). Aqui, ela é uma pasta compartilhada desta mesma máquina.
test("instalador: em uma pasta de rede, a janela nova usa o endereço da rede, a tarefa espera por ela, os atalhos abrem por ele, e o removedor encerra tudo", { timeout: 600000 }, async () => {
    const raiz = path.join(BASE, "rede"), dir = copiarSistema(path.join(raiz, "Relatórios [rede] (1)"), true), nome = "Loja da Rede", porta = 7746;
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ appName: nome, porta }));
    ps("New-SmbShare -Name 'relatorios-teste' -Path $env:RAIZ -FullAccess \"$env:USERDOMAIN\\$env:USERNAME\" | Out-Null", { RAIZ: raiz });
    const unidades = () => lista("Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=4' | ForEach-Object { \"$($_.DeviceID) $($_.ProviderName)\" }"), rede = "\\\\localhost\\relatorios-teste";
    try {
        const u = spawnSync("net", ["use", "R:", rede, "/persistent:no"], { encoding: "utf8" });
        assert.strictEqual(u.status, 0, u.stdout + u.stderr);
        const pelaLetra = path.join("R:\\", path.basename(dir)), pelaRede = path.join(rede, path.basename(dir));
        const { r, info, tela } = await instalarEmOutraJanela("pasta de rede", dir, porta, pelaLetra);
        assert.ok(r.txt.includes("Pasta em unidade de rede - elevando via UNC: " + rede), "o endereço da rede");
        assert.doesNotMatch(tela, COM_ERRO);
        assert.strictEqual(info.pasta, pelaRede);
        const t = tarefas();
        assert.strictEqual(t.length, 1, JSON.stringify(t));
        assert.ok(t[0].nome === nome + " - Relatorios" && t[0].acao.includes("#RelatoriosAguardaRede") && t[0].acao.includes(pelaRede), JSON.stringify(t));
        assert.deepStrictEqual(regras(), [regraDaRede(nome, porta), regraDoTailscale(nome, porta)]);
        // Aberto pelo endereço da rede, e não pela letra, o cmd fica na pasta do Windows.
        for (const [atalho, respostas] of [["gerar_relatorio_do_dia.bat", []], ["gerar_relatorio_por_data.bat", ["15/1/2026"]], ["gerar_relatorio_intervalo.bat", ["1/1/2026", "2/1/2026"]], ["node-firebird.bat", []]]) {
            const a = await bat(atalho, respostas, { dir: pelaRede });
            assert.deepStrictEqual([a.codigo, COM_ERRO.test(a.txt), /Instalando/.test(a.txt)], [0, false, false], atalho);
        }
        const semModulo = copiarSistema(path.join(raiz, "Sem o módulo (2)")), m = await bat("node-firebird.bat", [], { dir: path.join(rede, path.basename(semModulo)) });
        assert.ok(m.codigo === 0 && fs.existsSync(path.join(semModulo, "node_modules", "node-firebird", "package.json")), "o módulo é instalado na pasta do sistema");
        assert.deepStrictEqual(unidades(), ["R: " + rede], "nenhuma unidade temporária fica no Windows");
        const s = await bat("remover-inicializacao.bat", ["S"], { dir: pelaLetra });
        assert.strictEqual(s.codigo, 0, fimDoLog(dir));
        assert.deepStrictEqual([tarefas(), processos()], [[], []]);
    } finally {
        encerrarTudo(); fecharNavegador(); desfazer();
        for (const u of unidades()) spawnSync("net", ["use", u.slice(0, 2), "/delete", "/y"]);
        ps("Get-SmbShare -Name 'relatorios-teste' -ErrorAction SilentlyContinue | Remove-SmbShare -Force");
    }
});

test("instalador: instalação nova pede o nome, libera o firewall, cria a tarefa e deixa a bandeja e o servidor ligados", { timeout: 400000 }, async () => {
    copiarSistema(PASTA);   // sem o node-firebird: o próprio instalador o instala
    const r = await bat("instalar-na-inicializacao.bat", [NOME]);
    assert.strictEqual(r.codigo, 0, fimDoLog(PASTA));
    for (const trecho of ["[OK] node-firebird pronto.", "Sistema: " + NOME, "Sucesso!", "[OK] Porta 7734 liberada em redes privadas e de dominio.", "[OK] Porta 7734 liberada para o Tailscale em qualquer tipo de rede.",
        "Pronto! O icone aparecera na bandeja em instantes.", "Recomendado: defina um PIN de acesso"]) assert.ok(r.txt.includes(trecho), "a janela mostra: " + trecho);
    assert.doesNotMatch(r.txt, COM_ERRO);
    assert.deepStrictEqual(regras(), [regraDaRede(NOME, 7734), regraDoTailscale(NOME, 7734)]);
    assert.deepStrictEqual(tarefas(), [tarefaCompleta(NOME, PASTA)]);
    const info = await servidorNoAr(7734, 90);
    assert.ok(info, "a tarefa agendada abriu a bandeja, e a bandeja ligou o servidor: " + JSON.stringify(processos()) + fimDoLog(PASTA));
    assert.strictEqual(info.pasta, PASTA);
    const cfg = JSON.parse(ler(PASTA, "config.json"));
    assert.deepStrictEqual([cfg.appName, cfg.porta], [NOME, 7734]);
    const log = await esperarLog(PASTA, /\[TRAY\] Servidor respondendo na porta 7734/, 30);
    for (const trecho of ["[INSTALL] Firewall: porta 7734 liberada em redes privadas e de dominio.", "[INSTALL] Firewall: porta 7734 liberada para o Tailscale (100.64.0.0/10) em qualquer tipo de rede.",
        "[INSTALL] Instalacao concluida - iniciando servidor via launcher.", "[TRAY] Tray iniciando | App: " + NOME + " | Porta: 7734"]) assert.ok(log.includes(trecho), trecho + fimDoLog(PASTA));
});

// ── api.ps1 e a vigia da bandeja, com o sistema instalado ───────────────────

test("api.ps1: com o PIN ligado, consulta, navega, reinicia e encerra o servidor; a bandeja o liga novamente", { timeout: 300000 }, async () => {
    let info = await servidorNoAr(7734, 30);
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    await ligarPin(7734);
    let r = api("info");
    assert.ok(r.codigo === 0 && r.json && r.json.pid === info.pid, r.txt);
    for (const comando of ["status", "config", "navigate-hoje", "navigate-config", "foco", "recarregar-abas"]) { r = api(comando); assert.strictEqual(r.codigo, 0, comando + ":\n" + r.txt); }
    r = api("encerrar", "-Payload", "NAO");
    assert.ok(r.codigo === 1 && /Cancelado/.test(r.txt), r.txt);
    r = api("tema", "-Payload", "inexistente");
    assert.ok(r.codigo === 1 && /HTTP 400 - .* \| servidor: Tema desconhecido: inexistente\./.test(r.txt), "o motivo enviado pelo servidor aparece:\n" + r.txt);
    // De outro computador, o servidor pede o PIN. Aqui, uma ponte leva o pedido até ele pelo IP da rede.
    const ponte = spawn(process.execPath, ["-e", "const n = require('net'), ip = process.argv[1]; n.createServer(a => { const b = n.connect(7734, ip); a.on('error', () => b.destroy()).pipe(b).on('error', () => a.destroy()).pipe(a); }).listen(7799, '127.0.0.1');", info.ip], { stdio: "ignore", windowsHide: true });
    try {
        const cfgPonte = path.join(BASE, "ponte.json");
        fs.writeFileSync(cfgPonte, "{\"porta\": 7799}");
        assert.ok(await ate(20, async () => (await pedir(7799, "/api/status")).st === 401), "pelo IP da rede, o servidor pede o PIN");
        for (const [comando, codigo] of [["status", 401], ["restart", 401], ["atualizar", 303]]) {
            r = api(comando, "-MaquinaIP", "127.0.0.1", "-ConfigPath", cfgPonte);
            assert.ok(r.codigo === 1 && r.txt.includes("HTTP " + codigo + " - o servidor pede o PIN de acesso, que o api.ps1 nao envia. Execute o api.ps1 no computador do servidor"), comando + ":\n" + r.txt);
        }
    } finally { ponte.kill(); }
    assert.strictEqual((await servidorNoAr(7734, 10)).pid, info.pid, "nenhuma recusa afetou o servidor");
    for (const [comando, motivo] of [[["restart"], /reinício solicitado via API/], [["encerrar", "-Payload", "SIM"], /encerramento solicitado por api\.ps1 em /]]) {
        r = api(...comando);
        assert.ok(r.codigo === 0 && r.json && r.json.ok === true, comando[0] + ":\n" + r.txt);
        const novo = await servidorNoAr(7734, 60, info.pid);
        assert.ok(novo, comando[0] + ": a bandeja liga o servidor novamente" + fimDoLog(PASTA));
        assert.match(await esperarLog(PASTA, motivo), motivo);
        info = novo;
    }
    assert.match(lerLog(PASTA), /\[TRAY\] AVISO: O processo do servidor terminou \(codigo de saida 0, /);
});

test("bandeja: outro site não encerra o servidor, e um servidor derrubado volta", { timeout: 300000 }, async () => {
    const info = await servidorNoAr(7734, 30);
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    const site = await pedir(7734, "/api/encerrar", { cab: { "Sec-Fetch-Site": "cross-site", "User-Agent": "Mozilla/5.0" } });
    assert.strictEqual(site.st, 403, "pedido de outro site");
    assert.strictEqual((await servidorNoAr(7734, 10)).pid, info.pid);
    process.kill(info.pid);
    // Depois de três saídas em menos de 30 s no ar (contando as do teste anterior), a bandeja espera 1 min antes de ligá-lo.
    assert.ok(await servidorNoAr(7734, 110, info.pid), "volta depois de derrubado" + fimDoLog(PASTA));
    assert.strictEqual(processos("node", "servidor-relatorio\\.js").length, 1, "um único servidor");
});

// ── Instalação repetida e remoção ───────────────────────────────────────────

test("instalador: executado novamente, com outro nome e depois com outra porta e sem a permissão de Administrador, troca as regras do firewall sem perguntar nada", { timeout: 500000 }, async () => {
    encerrarTudo();
    const cfg = path.join(PASTA, "config.json"), gravar = o => fs.writeFileSync(cfg, JSON.stringify(Object.assign(JSON.parse(fs.readFileSync(cfg, "utf8")), o), null, 2));
    // Regra de uma versão antiga, aberta em qualquer rede, com o nome anterior.
    spawnSync("netsh", ["advfirewall", "firewall", "add", "rule", "name=" + NOME + " - Relatorios (porta 7734)", "dir=in", "action=allow", "protocol=TCP", "localport=7734"]);
    gravar({ appName: OUTRO_NOME });
    let r = await bat("instalar-na-inicializacao.bat", []);
    assert.strictEqual(r.codigo, 0);
    assert.doesNotMatch(r.txt, /Nome do sistema:/);
    assert.doesNotMatch(r.txt, COM_ERRO);
    assert.ok(r.txt.includes("Sistema: " + OUTRO_NOME), "na janela, o nome aparece como foi digitado");
    assert.deepStrictEqual(regras(), [regraDaRede(OUTRO_NO_WINDOWS, 7734), regraDoTailscale(OUTRO_NO_WINDOWS, 7734)], "só as regras com o nome atual");
    assert.ok(tarefas().some(t => JSON.stringify(t) === JSON.stringify(tarefaCompleta(OUTRO_NO_WINDOWS, PASTA))), JSON.stringify(tarefas()));
    assert.ok(await servidorNoAr(7734, 90), "ligado novamente" + fimDoLog(PASTA));
    encerrarTudo();
    gravar({ porta: 7750 });
    const { tela } = await instalarEmOutraJanela("porta nova", PASTA, 7750);
    assert.doesNotMatch(tela, /Nome do sistema:/);
    assert.doesNotMatch(tela, COM_ERRO);
    assert.deepStrictEqual(regras().filter(x => /Tailscale/.test(x.nome)), [regraDoTailscale(OUTRO_NO_WINDOWS, 7750)], "a do Tailscale acompanha a porta");
    const c = JSON.parse(fs.readFileSync(cfg, "utf8"));
    assert.deepStrictEqual([c.appName, c.porta, c.pinAcesso], [OUTRO_NOME, 7750, PIN], "o PIN e as demais configurações continuam");
    r = api("info");
    assert.ok(r.codigo === 0 && r.json && r.json.porta === 7750, "o api.ps1 usa a porta do config.json:\n" + r.txt);
});

test("removedor: sem resposta, não remove nada; com N, mantém os processos; com S, encerra tudo; as configurações ficam", { timeout: 400000 }, async () => {
    const info = await servidorNoAr(7750, 30), antes = regras();
    assert.ok(info, "servidor da instalação" + fimDoLog(PASTA));
    let r = await bat("remover-inicializacao.bat", [], { limite: 30 });
    assert.strictEqual(r.codigo, 1, "termina sem uma resposta, em vez de repetir a pergunta para sempre");
    assert.match(r.txt, /nada foi removido nem encerrado\./);
    assert.ok(tarefas().length >= 1, "a tarefa continua");
    assert.deepStrictEqual(regras(), antes);
    // Meio minuto depois de abrir, a bandeja confere se o sistema inicia com o Windows.
    await esperarLog(PASTA, /\[TRAY\] Inicializacao automatica: tarefa 'Mercado São João 24-7 \[A\] - Relatorios' - estado /, 45);
    assert.doesNotMatch(lerLog(PASTA), /AVISO: Inicializacao automatica/, "a bandeja reconhece a tarefa desta pasta");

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
