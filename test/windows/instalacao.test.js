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

// Executa um .bat com as respostas em um ARQUIVO na entrada padrão (com um pipe, o "set /p" pode consumir mais de uma linha) e
// com tempo limite. O que apareceu na janela fica no log do GitHub.
let execucoes = 0;
async function bat(nome, respostas, { dir = PASTA, limite = 240, env } = {}) {
    const n = ++execucoes, entrada = path.join(BASE, "entrada-" + n + ".txt"), saida = path.join(BASE, "saida-" + n + ".txt");
    fs.mkdirSync(TEMPORARIA, { recursive: true });
    fs.writeFileSync(entrada, respostas.map(r => r + "\r\n").join(""));
    const e = fs.openSync(entrada, "r"), s = fs.openSync(saida, "w"), inicio = Date.now();
    const p = spawn("cmd.exe", ["/d", "/s", "/c", "\"\"" + path.join(dir, nome) + "\"\""],
        { cwd: BASE, stdio: [e, s, s], windowsVerbatimArguments: true, windowsHide: true, env: Object.assign({}, process.env, { TEMP: TEMPORARIA, TMP: TEMPORARIA }, env) });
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

// api.ps1 pela linha de comando, como em um script da loja. O endereço vem do config.json (porta e maquinaIP), como no uso normal.
const api = (...args) => apiEm(PASTA, ...args);
function apiEm(dir, ...args) {
    const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(dir, "api.ps1"), "-Endpoint"].concat(args),
        { encoding: "utf8", windowsHide: true, timeout: 120000, cwd: BASE });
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

// Janela do Windows à espera de uma resposta: escreve o texto, se houver um, e aperta o botão (pelo nome ou pelo número dele).
// Devolve o texto da janela.
const JANELA = `
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace Teste -Name Janela -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string classe, string titulo);'
$h = [IntPtr]::Zero
for ($i = 0; $i -lt 150 -and $h -eq [IntPtr]::Zero; $i++) { $h = [Teste.Janela]::FindWindow([NullString]::Value, $env:JANELA); if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 200 } }
if ($h -eq [IntPtr]::Zero) { throw "a janela '$env:JANELA' nao apareceu" }
Start-Sleep -Milliseconds 500
$tudo = @([System.Windows.Automation.AutomationElement]::FromHandle($h).FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition))
if ($env:TEXTO) {
    $campo = @($tudo | Where-Object { $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Edit -and (-not $env:CAMPO -or $_.Current.AutomationId -eq $env:CAMPO) })[0]
    $campo.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($env:TEXTO)
}
$botao = @($tudo | Where-Object { $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button -and ($_.Current.Name -eq $env:BOTAO -or $_.Current.AutomationId -eq $env:BOTAO) })[0]
if (-not $botao) { throw ("botao nao encontrado entre: " + (@($tudo | ForEach-Object { "$($_.Current.ControlType.ProgrammaticName) '$($_.Current.Name)' $($_.Current.AutomationId)" }) -join '; ')) }
($tudo | Where-Object { $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Text } | ForEach-Object { $_.Current.Name }) -join ' '
$botao.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
`;
const responder = (janela, botao, texto, campo) => ps(JANELA, { JANELA: janela, BOTAO: botao, TEXTO: texto || "", CAMPO: campo || "" });
// O que se lê em uma janela de texto (Prompt, Bloco de Notas) cujo título contém o trecho, e o processo dela.
const LEITURA = `
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$p = $null
for ($i = 0; $i -lt 100 -and -not $p; $i++) { $p = @(Get-Process | Where-Object { $_.MainWindowTitle.Contains($env:JANELA) })[0]; if (-not $p) { Start-Sleep -Milliseconds 200 } }
if (-not $p) { throw "a janela '$env:JANELA' nao apareceu" }
Start-Sleep -Seconds 3
$padrao = [System.Windows.Automation.TextPattern]::Pattern; $texto = @()
foreach ($e in [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle).FindAll('Subtree', [System.Windows.Automation.Condition]::TrueCondition)) {
    if (@($e.GetSupportedPatterns()) -contains $padrao) { $texto += $e.GetCurrentPattern($padrao).DocumentRange.GetText(20000) }
}
ConvertTo-Json -Compress @{ pid = $p.Id; nome = $p.ProcessName; titulo = $p.MainWindowTitle; texto = (($texto -join ' ') -replace '\\s+', ' ') }
`;
function lerJanela(titulo) {
    const j = JSON.parse(ps(LEITURA, { JANELA: titulo }));
    console.log("janela: " + j.nome + " | " + j.titulo + " | " + j.texto.slice(0, 600));
    return j;
}

// Tela aberta no computador do servidor, sem navegador: a mesma conexão de eventos que o relatório mantém com o servidor.
async function abrirTela(porta) {
    const eventos = [];
    const req = http.get({ host: "127.0.0.1", port: porta, path: "/api/events", agent: false });
    await new Promise((ok, erro) => {
        req.on("error", erro);
        req.once("response", res => {
            let resto = "";
            res.setEncoding("utf8").on("error", () => {});   // o servidor pode ser encerrado com a tela aberta
            res.on("data", c => {
                const partes = (resto + c).split("\n\n"); resto = partes.pop();
                for (const p of partes) { const m = /^data: (.*)$/m.exec(p); if (m) eventos.push(JSON.parse(m[1])); }
            });
            ok();
        });
    });
    // Eventos recebidos desde a última consulta, depois de chegarem pelo menos "quantos".
    const novos = async quantos => { await ate(5, () => eventos.length >= quantos); return eventos.splice(0); };
    assert.strictEqual((await novos(1))[0].type, "connected");
    return { novos, fechar: () => req.destroy() };
}

test.before(() => {
    const d = JSON.parse(ps("ConvertTo-Json -Compress @{ windows = (Get-CimInstance Win32_OperatingSystem).Caption; build = [Environment]::OSVersion.Version.ToString(); ps = $PSVersionTable.PSVersion.ToString(); " +
        "usuario = \"$env:USERDOMAIN\\$env:USERNAME\"; sessao = [System.Diagnostics.Process]::GetCurrentProcess().SessionId; interativo = [Environment]::UserInteractive; explorer = @(Get-Process explorer -ErrorAction SilentlyContinue).Count }"));
    console.log("Ambiente: " + JSON.stringify(d) + " | Node " + process.version + " | pasta " + BASE);
    assert.match(d.ps, /^5\.1\./);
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
            const r = spawnSync("wscript.exe", [path.join(dir, "launcher.vbs")], { timeout: 30000 });
            assert.strictEqual(r.status, 0, c.caso + ": launcher.vbs");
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

test("bandeja: cada opção do menu funciona com o PIN ligado, em uma pasta com sinais no nome", { timeout: 400000 }, async () => {
    montarLojaDoMenu();
    const dir = PASTA_MENU, porta = 7743, restaurar = prepararCliques(dir);
    let tela = null;
    try {
        assert.strictEqual(spawnSync("wscript.exe", [path.join(dir, "launcher.vbs")], { timeout: 30000 }).status, 0);
        let info = await servidorNoAr(porta, 60);
        assert.ok(info, "o servidor não respondeu" + fimDoLog(dir));
        assert.strictEqual((await pedir(porta, "/api/db-status", { cab: FORA })).st, 401, "o PIN está ligado");
        await ate(20, async () => (await json(porta, "/api/db-status")).ok);

        // Sem nenhuma tela aberta, a bandeja abre o navegador.
        let r = await clicar(dir, "Atualizar dados de hoje");
        assert.deepStrictEqual(r.cabecalho, [NOME, "No ar · banco conectado", "0 telas abertas · 0 aparelhos na rede"]);
        assert.ok(await ate(60, async () => (await json(porta, "/api/sse-clients")).clients >= 1), "o navegador abriu o relatório" + fimDoLog(dir));
        fecharNavegador();
        assert.ok(await ate(20, async () => (await json(porta, "/api/sse-clients")).clients === 0), "a tela fechada deixa de ser contada");

        // Com uma tela aberta, os pedidos vão para ela.
        tela = await abrirTela(porta);
        const foco = { type: "foco" }, temas = (await json(porta, "/api/temas")).temas, tema = temas[temas.length - 1];
        for (const [caminho, eventos, avisos] of [
            [["Abrir relatório"], [{ type: "navigate", url: "/" }], []],
            [["Atualizar dados de hoje"], [{ type: "navigate", url: "/" }, foco], []],
            [["Gerar por período..."], [{ type: "navigate-hash", hash: "periodo" }, foco], []],
            [["Telas abertas", "Trazer o relatório para frente"], [foco], []],
            [["Telas abertas", "Recarregar todas as telas"], [{ type: "reload" }], [NOME + " | Recarregando 1 tela."]],
            [["Telas abertas", "Tema das telas", tema.nome], [{ type: "tema", id: tema.id, nome: tema.nome }], [NOME + " | Tema “" + tema.nome + "” aplicado em 1 tela."]],
            [["Configurações", "Editar configurações..."], [{ type: "navigate-hash", hash: "config" }, foco], []]
        ]) {
            r = await clicar(dir, ...caminho);
            assert.deepStrictEqual([await tela.novos(eventos.length), r.avisos], [eventos, avisos], caminho.join(" > "));
        }
        assert.strictEqual(r.cabecalho[2], "1 tela aberta · 0 aparelhos na rede");

        r = await clicar(dir, "Configurações", "Status do banco de dados...");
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
        for (const [item, titulo, trecho] of [["Abrir o log (relatorio.log)", "relatorio.log - ", "[TRAY] Tray iniciando"], ["Acompanhar o log ao vivo", NOME + " - log ao vivo", "[TRAY] Tray iniciando"],
            ["Cliente da API (api.ps1)", NOME + " - Cliente API", "Servidor ativo: http://127.0.0.1:7743"]]) {
            await clicar(dir, "Ferramentas", item);
            const janela = lerJanela(titulo);
            encerrar(janela.pid);
            assert.ok(janela.texto.includes(trecho), item + ": " + JSON.stringify(janela));
        }
        await clicar(dir, "Dispositivos conectados...");
        assert.match(responder(NOME + " - Dispositivos conectados", "Fechar"), /^0 aparelhos na rede — atualizado às \d\d:\d\d:\d\d \(esta máquina não aparece\)$/);

        // Janelas que esperam uma resposta: o aviso para as telas, a pergunta antes de trocar o banco e o seletor de arquivos.
        let clique = clicar(dir, "Telas abertas", "Enviar aviso para as telas...");
        responder(NOME + " - Enviar aviso", "OK", "Atenção: a loja fecha às 18 h");
        r = await clique;
        assert.deepStrictEqual([await tela.novos(1), r.avisos], [[{ type: "aviso", msg: "Atenção: a loja fecha às 18 h", segundos: 15 }], [NOME + " | Aviso enviado para 1 tela."]]);
        clique = clicar(dir, "Configurações", "Selecionar banco (FDB)...");
        assert.match(responder(NOME + " - Selecionar banco", "Yes"), /O banco de dados atual está conectado e em funcionamento\./);
        await clique;
        assert.deepStrictEqual(await tela.novos(1), [{ type: "navigate", url: "/selecionar-fdb" }]);
        const banco = path.join(BASE, "Automação & Dados (1)", "xxx.FDB");
        fs.mkdirSync(path.dirname(banco), { recursive: true }); fs.writeFileSync(banco, "");
        const seletor = pedir(porta, "/api/abrir-picker-fdb", { cab: { "X-Cliente": "Tela" }, espera: 120000 });
        await esperar(500);   // o pedido sai antes de o teste esperar pela janela
        responder(NOME + " — Selecionar banco de dados (.fdb)", "1", banco, "1148");
        assert.deepStrictEqual(JSON.parse((await seletor).txt), { ok: true, caminho: banco }, "o caminho escolhido chega com os acentos");

        // Reiniciar e sair: saída ordenada, com aviso às telas.
        await clicar(dir, "Reiniciar servidor");
        assert.deepStrictEqual(await tela.novos(1), [{ type: "encerrando", reiniciando: true }]);
        const novo = await servidorNoAr(porta, 30, info.pid);
        assert.ok(novo, "o servidor voltou" + fimDoLog(dir));
        info = novo;
        assert.match(await esperarLog(dir, /reinício solicitado por bandeja/), /Servidor reiniciado manualmente com sucesso/);
        tela.fechar(); tela = await abrirTela(porta);
        r = await clicar(dir, "Sair");
        assert.match(r.avisos[0], /Servidor encerrado \| O servidor de relatórios foi encerrado\./);
        assert.deepStrictEqual(await tela.novos(1), [{ type: "encerrando", reiniciando: false }]);
        assert.ok(await ate(30, () => processos().length === 0), "a bandeja e o servidor terminam: " + JSON.stringify(processos()) + fimDoLog(dir));
        assert.match(lerLog(dir), /\[TRAY\] Servidor encerrado pela bandeja \(ordenado\)/);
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
    // TEMPORÁRIO: o que o schtasks grava quando o caminho tem apóstrofo.
    spawnSync("schtasks", ["/create", "/tn", "Diagnostico", "/tr", "wscript.exe \"C:\\Loja d'Oeste\\launcher.vbs\"", "/sc", "ONLOGON", "/it", "/f"]);
    console.log("diagnóstico schtasks: " + JSON.stringify(lista("Get-ScheduledTask -TaskName 'Diagnostico' | ForEach-Object { $_.Actions } | ForEach-Object { [pscustomobject]@{ programa = $_.Execute; argumentos = $_.Arguments } }")));
    spawnSync("schtasks", ["/delete", "/tn", "Diagnostico", "/f"]);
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

test("instalador: executado novamente, com outro nome e depois outra porta, troca as regras do firewall sem perguntar nada", { timeout: 400000 }, async () => {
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
    r = await bat("instalar-na-inicializacao.bat", []);
    assert.strictEqual(r.codigo, 0);
    assert.deepStrictEqual(regras().filter(x => /Tailscale/.test(x.nome)), [regraDoTailscale(OUTRO_NO_WINDOWS, 7750)], "a do Tailscale acompanha a porta");
    assert.ok(await servidorNoAr(7750, 90), "ligado na porta nova" + fimDoLog(PASTA));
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
