"use strict";
// Diagnóstico temporário, só para o GitHub Actions: o que consome a entrada padrão de um .bat, nomes de tarefa e navegador.
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { spawnSync, spawn } = require("child_process");
if (process.platform !== "win32" || process.env.GITHUB_ACTIONS !== "true") throw new Error("só na máquina descartável do GitHub");
const RAIZ = path.join(__dirname, "..", "..");
const BASE = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "diag-"));
const PS = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
let n = 0;
function rodar(titulo, linhas, entrada, semChcp) {
    const id = ++n, arq = path.join(BASE, "c" + id + ".bat"), ent = path.join(BASE, "e" + id + ".txt"), sai = path.join(BASE, "s" + id + ".txt");
    fs.writeFileSync(arq, ["@echo off", "setlocal enabledelayedexpansion"].concat(semChcp ? [] : ["chcp 65001 <nul >nul 2>&1"], linhas).join("\r\n") + "\r\n");
    fs.writeFileSync(ent, entrada === undefined ? "UM\r\nDOIS\r\nTRES\r\n" : entrada);
    const e = fs.openSync(ent, "r"), s = fs.openSync(sai, "w");
    const r = spawnSync("cmd.exe", ["/d", "/s", "/c", "\"\"" + arq + "\"\""], { cwd: BASE, stdio: [e, s, s], windowsVerbatimArguments: true, timeout: 90000 });
    fs.closeSync(e); fs.closeSync(s);
    console.log("## " + titulo + " | código " + r.status + (r.error ? " " + r.error.message : "") + "\n   " + fs.readFileSync(sai, "utf8").trim().split(/\r?\n/).join("\n   "));
}
const LE = ["set \"Z=\"", "set /p Z=", "echo 1: [!Z!]", "set \"Z=\"", "set /p Z=", "echo 2: [!Z!]"];
const aux = path.join(RAIZ, "_config-instalador.js");
const vazio = path.join(BASE, "vazio.txt");
rodar("sem chcp", LE, undefined, true);
rodar("chcp 65001 >nul", ["chcp 65001 >nul 2>&1"].concat(LE), undefined, true);
rodar("chcp 65001 <nul >nul", LE);
const moldes = {
    "net session": ["net session >nul 2>&1"],
    "node --version": ["node --version >nul 2>&1"],
    "for /f node": ["for /f \"tokens=*\" %%V in ('node --version 2^>nul') do echo Node.js: %%V"],
    "node -e require": ["node -e \"require('node-firebird')\" >nul 2>&1"],
    "npm --version": ["call npm --version >nul 2>&1"],
    "npm install": ["call npm install node-firebird@2.21.0 --no-save --prefer-offline >nul 2>&1"],
    "auxiliar": ["node \"" + aux + "\" nome > \"" + path.join(BASE, "t.txt") + "\""],
    "set /p de arquivo vazio": ["set /p A= < \"" + vazio + "\""],
    "bloco, arquivo vazio": ["set \"T=" + vazio + "\"", "if exist \"!T!\" ( set /p A= < \"!T!\" & del \"!T!\" >nul 2>&1 )"],
    "powershell -Command": ["powershell -NoProfile -Command \"exit 0\""],
    "powershell -File": ["powershell -NoProfile -ExecutionPolicy Bypass -NonInteractive -File \"" + path.join(RAIZ, "_criar-tarefa.ps1") + "\" -SoUsuario"],
    "netsh": ["netsh advfirewall firewall show rule name=\"nenhuma\" >nul 2>&1"],
    "schtasks": ["schtasks /query /tn \"nenhuma\" >nul 2>&1"],
    "timeout": ["timeout /t 1 /nobreak >nul", "echo nivel !errorlevel!"],
    "title": ["title teste"],
    "pause": ["pause"]
};
for (const [t, l] of Object.entries(moldes)) { fs.writeFileSync(vazio, ""); rodar(t, l.concat(LE)); }
for (const nome of ["Loja d'Água & Cia (Centro)", "Mercado São João", "Loja! 100%", "Loja \"A\" | B"]) rodar("nome " + nome, LE, nome + "\r\nDOIS\r\n");
for (const nome of ["Loja 24/7", "Loja: Centro", "Loja * Centro", "Loja ? Centro", "Loja \"A B\" C", "Loja 50%", "Loja [A]", "Loja | B"]) {
    rodar("schtasks e netsh: " + nome, ["set /p N=", "set \"T=!N! - Relatorios\"", "echo [!T!]", "schtasks /create /tn \"!T!\" /tr \"wscript.exe //B x\" /sc ONLOGON /f <nul 2>&1", "echo nivel !errorlevel!", "schtasks /delete /tn \"!T!\" /f 2>&1",
        "netsh advfirewall firewall add rule name=\"!T!\" dir=in action=allow protocol=TCP localport=7799 2>&1", "netsh advfirewall firewall delete rule name=\"!T!\" 2>&1"], nome + "\r\n");
}
// Curingas no nome da regra.
const ps = comando => { const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from("$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)\n" + comando, "utf16le").toString("base64")], { encoding: "utf8", timeout: 90000 }); return (r.stdout + r.stderr).trim(); };
console.log("## curingas\n" + ps(`
$t = 'Loja [A] - Relatorios (porta 7799)'; [void](New-NetFirewallRule -DisplayName $t -Direction Inbound -Action Allow -Protocol TCP -LocalPort 7799)
'direto: ' + @(Get-NetFirewallRule -DisplayName $t -ErrorAction SilentlyContinue).Count
'escape: ' + @(Get-NetFirewallRule -DisplayName ([WildcardPattern]::Escape('Loja [A]') + ' - Relatorios (porta *)') -ErrorAction SilentlyContinue).Count
'filtro: ' + @(Get-NetFirewallRule -DisplayName '* - Relatorios*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName.StartsWith('Loja [A] - Relatorios (porta ') }).Count
Get-NetFirewallRule -DisplayName '* - Relatorios*' | Remove-NetFirewallRule`));
// O navegador padrão abre mesmo um endereço local pelo "start"?
(async () => {
    const pedidos = [], srv = http.createServer((q, r) => { pedidos.push(Math.round((Date.now() - t0) / 100) / 10 + "s " + q.method + " " + q.url + " " + q.headers["user-agent"]); r.end("<title>x</title>ok"); });
    await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
    const t0 = Date.now();
    spawn("cmd.exe", ["/d", "/c", "start \"\" \"http://localhost:" + srv.address().port + "/\""], { windowsVerbatimArguments: true });
    for (let i = 0; i < 60 && !pedidos.length; i++) await new Promise(ok => setTimeout(ok, 500));
    await new Promise(ok => setTimeout(ok, 2000));
    console.log("## start http\n   " + (pedidos.join("\n   ") || "nenhum pedido em 30 s") + "\n" + ps("Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Select-Object -First 3 | ForEach-Object { $_.CommandLine }; 'processos msedge: ' + @(Get-Process msedge -ErrorAction SilentlyContinue).Count"));
    spawnSync("taskkill", ["/F", "/IM", "msedge.exe"]);
    srv.closeAllConnections(); srv.close();
})();
