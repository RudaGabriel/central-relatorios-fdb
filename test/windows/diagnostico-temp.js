"use strict";
// Diagnóstico temporário, só para o GitHub Actions: comportamento do cmd, do PowerShell 5.1 e do Agendador de Tarefas.
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
if (process.platform !== "win32" || process.env.GITHUB_ACTIONS !== "true") throw new Error("só na máquina descartável do GitHub");
const RAIZ = path.join(__dirname, "..", "..");
const BASE = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "diag-"));
const PS = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
let n = 0;
function rodar(titulo, linhas, entrada) {
    const id = ++n, arq = path.join(BASE, "c" + id + ".bat"), ent = path.join(BASE, "e" + id + ".txt"), sai = path.join(BASE, "s" + id + ".txt");
    fs.writeFileSync(arq, ["@echo off", "setlocal enabledelayedexpansion", "chcp 65001 >nul 2>&1"].concat(linhas).join("\r\n") + "\r\n");
    fs.writeFileSync(ent, entrada === undefined ? "UM\r\nDOIS\r\nTRES\r\n" : entrada);
    const e = fs.openSync(ent, "r"), s = fs.openSync(sai, "w");
    const r = spawnSync("cmd.exe", ["/d", "/s", "/c", "\"\"" + arq + "\"\""], { cwd: BASE, stdio: [e, s, s], windowsVerbatimArguments: true, timeout: 90000 });
    fs.closeSync(e); fs.closeSync(s);
    console.log("## " + titulo + " | código " + r.status + (r.error ? " " + r.error.message : "") + "\n   " + fs.readFileSync(sai, "utf8").trim().split(/\r?\n/).join("\n   "));
}
const LE = ["set \"Z=\"", "set /p Z=", "echo 1: [!Z!]", "set \"Z=\"", "set /p Z=", "echo 2: [!Z!]"];
const aux = path.join(RAIZ, "_config-instalador.js");
const vazio = path.join(BASE, "vazio.txt"), cheio = path.join(BASE, "cheio.txt");
const moldes = {
    "nada": [],
    "net session": ["net session >nul 2>&1"],
    "node --version": ["node --version >nul 2>&1"],
    "for /f node": ["for /f \"tokens=*\" %%V in ('node --version 2^>nul') do echo Node.js: %%V"],
    "node -e require": ["node -e \"require('node-firebird')\" >nul 2>&1"],
    "pushd e popd": ["pushd \"%~dp0\"", "popd"],
    "npm --version": ["call npm --version >nul 2>&1"],
    "npm install": ["call npm install node-firebird@2.21.0 --no-save --prefer-offline >nul 2>&1"],
    "npm install <nul": ["call npm install node-firebird@2.21.0 --no-save --prefer-offline <nul >nul 2>&1"],
    "auxiliar": ["node \"" + aux + "\" nome > \"" + path.join(BASE, "t.txt") + "\""],
    "set /p de arquivo vazio": ["set /p A= < \"" + vazio + "\""],
    "set /p de arquivo com texto": ["set /p A= < \"" + cheio + "\"", "echo A=[!A!]"],
    "bloco, arquivo vazio": ["set \"T=" + vazio + "\"", "if exist \"!T!\" ( set /p A= < \"!T!\" & del \"!T!\" >nul 2>&1 )"],
    "bloco, arquivo com texto": ["set \"T=" + cheio + "\"", "if exist \"!T!\" ( set /p A= < \"!T!\" & del \"!T!\" >nul 2>&1 )", "echo A=[!A!]"],
    "powershell -Command": ["powershell -NoProfile -Command \"exit 0\""],
    "title": ["title teste"]
};
for (const [t, l] of Object.entries(moldes)) {
    fs.writeFileSync(vazio, ""); fs.writeFileSync(cheio, "ARQ\r\nARQ2\r\n");
    rodar(t, l.concat(LE));
}
for (const nome of ["Loja Central", "Loja d'Água & Cia (Centro)", "Mercado São João", "Água", "Açaí", "Loja Á", "ÁÁÁÁ"]) rodar("nome " + nome, LE, nome + "\r\nDOIS\r\n");
rodar("nome com 1252", LE, Buffer.from("Loja d'\xC1gua\r\nDOIS\r\n", "latin1"));

// Nomes de tarefa aceitos.
const ps = comando => { const r = spawnSync(PS, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from("$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)\n" + comando, "utf16le").toString("base64")], { encoding: "utf8", timeout: 90000 }); return (r.stdout + r.stderr).trim(); };
console.log("## nomes de tarefa\n" + ps(`
foreach ($n in 'Loja 24/7','Loja: Centro','Loja * Centro','Loja ? Centro','Loja <A>','Loja | B','Loja "A" B','Loja \\ B','Loja.','Loja %PATH%','Loja 50%','Loja!','Loja^A','Loja, A; B','Loja [A]','Loja & Cia','Loja = A','Loja #1','Loja @ A') {
  $t = "$n - Relatorios"; $a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument '//B x'; $r1 = 'ok'; $r2 = ''
  try { [void](Register-ScheduledTask -TaskName $t -Action $a -Force -ErrorAction Stop) } catch { $r1 = ($_.Exception.Message -replace '\\s+', ' ') }
  $v = (@(Get-ScheduledTask | Where-Object { $_.Actions.Arguments -eq '//B x' } | ForEach-Object { $_.TaskPath + $_.TaskName }) -join ' ; ')
  Get-ScheduledTask | Where-Object { $_.Actions.Arguments -eq '//B x' } | Unregister-ScheduledTask -Confirm:$false
  $f = 'ok'; try { [void](New-NetFirewallRule -DisplayName $t -Direction Inbound -Action Allow -Protocol TCP -LocalPort 7799 -ErrorAction Stop); Get-NetFirewallRule -DisplayName $t | Remove-NetFirewallRule } catch { $f = $_.Exception.Message }
  Write-Output "$t => registro: $r1 | criada: $v | firewall: $f"
}`));
for (const nome of ["Loja 24/7", "Loja: Centro", "Loja * Centro", "Loja ? Centro", "Loja 50%", "Loja [A]", "Loja | B"]) {
    rodar("schtasks e netsh: " + nome, ["set /p N=", "set \"T=!N! - Relatorios\"", "schtasks /create /tn \"!T!\" /tr \"wscript.exe //B x\" /sc ONLOGON /f <nul 2>&1", "echo nivel !errorlevel!", "schtasks /delete /tn \"!T!\" /f 2>&1",
        "netsh advfirewall firewall add rule name=\"!T!\" dir=in action=allow protocol=TCP localport=7799 2>&1", "netsh advfirewall firewall delete rule name=\"!T!\" 2>&1"], nome + "\r\n");
}

// $PSScriptRoot no valor padrão de um parâmetro, com -File.
for (const [t, cab] of [["simples", ""], ["com CmdletBinding", "[CmdletBinding()]\r\n"], ["com ValidateSet", ""]]) {
    const arq = path.join(BASE, "param.ps1");
    fs.writeFileSync(arq, cab + "param([string]$C = \"$PSScriptRoot\\config.json\"" + (t === "com ValidateSet" ? ",[ValidateSet('a','b')][string]$E='a'" : "") + ")\r\nWrite-Output \"padrao=[$C] corpo=[$PSScriptRoot]\"\r\n");
    const r1 = spawnSync(PS, ["-NoProfile", "-File", arq], { encoding: "utf8" }), r2 = spawnSync(PS, ["-NoProfile", "-Command", "& '" + arq + "'"], { encoding: "utf8" });
    console.log("## PSScriptRoot " + t + "\n   -File: " + r1.stdout.trim() + "\n   -Command: " + r2.stdout.trim());
}
// Navegador padrão.
console.log("## navegador\n" + ps("reg query 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice' 2>&1 | Out-String; (Get-ItemProperty 'Registry::HKEY_CLASSES_ROOT\\http\\shell\\open\\command' -ErrorAction SilentlyContinue).'(default)'; Get-ChildItem 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }"));
