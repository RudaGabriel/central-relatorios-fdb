"use strict";
// TEMPORÁRIO: confirma, com os comandos das versões anteriores, os defeitos em pasta com colchetes e em pasta de rede aberta pelo endereço.
const test = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { esperar, RAIZ_PROJETO } = require("../apoio");

test("diagnóstico: comandos das versões anteriores em pasta com colchetes e em pasta de rede", { timeout: 300000 }, async () => {
    const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "diagnostico-"));
    const ps = (comando, env, cwd) => {
        const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", comando], { encoding: "utf8", env: Object.assign({}, process.env, env), cwd, windowsHide: true, timeout: 60000 });
        return { codigo: r.status, saida: (r.stdout + r.stderr).replace(/\s+/g, " ").slice(0, 600) };
    };
    const dir = path.join(base, "Loja [centro]"), bat = path.join(dir, "marca.bat"), marca = path.join(dir, "aberto.txt");
    fs.mkdirSync(dir);
    fs.writeFileSync(bat, "@echo off\r\necho aberto> \"%~dp0aberto.txt\"\r\n");
    const abriu = async r => { for (let i = 0; i < 20 && !fs.existsSync(marca); i++) await esperar(250); const ok = fs.existsSync(marca); fs.rmSync(marca, { force: true }); return Object.assign({ abriu: ok }, r); };
    console.log("colchetes: " + JSON.stringify({
        elevacaoAnterior: await abriu(ps("Start-Process -FilePath '" + bat + "' -WorkingDirectory '" + dir + "\\' -Verb RunAs", {}, base)),
        programaNaPasta: ps("Start-Process cmd.exe -ArgumentList '/c exit 0' -WindowStyle Hidden -Wait; 'seguiu'", {}, dir),
        programaDepoisDoSetLocation: ps("Set-Location -LiteralPath $env:SystemRoot; Start-Process cmd.exe -ArgumentList '/c exit 0' -WindowStyle Hidden -Wait; 'seguiu'", {}, dir)
    }, null, 1));
    const sistema = path.join(base, "sistema"), rede = "\\\\localhost\\diagnostico-teste\\sistema";
    fs.cpSync(path.join(RAIZ_PROJETO, "test", "mock-firebird"), path.join(sistema, "node_modules", "node-firebird"), { recursive: true });
    for (const f of ["gerar_relatorio_do_dia.bat", "node-firebird.bat", "_config-instalador.js"]) {
        const texto = fs.readFileSync(path.join(RAIZ_PROJETO, f), "utf8");
        fs.writeFileSync(path.join(sistema, f), f.endsWith(".bat") ? texto.replace(/require\(require\.resolve\('node-firebird',\{paths:\[process\.env\.PASTA\]\}\)\)/g, "require('node-firebird')").replace(f === "node-firebird.bat" ? /\r\n(?:pushd "%~dp0"|popd)(?=\r\n)/g : /$^/, "") : texto);
    }
    console.log("compartilhamento: " + JSON.stringify(ps("New-SmbShare -Name 'diagnostico-teste' -Path $env:RAIZ -FullAccess \"$env:USERDOMAIN\\$env:USERNAME\" | Out-Null", { RAIZ: base })));
    for (const f of ["gerar_relatorio_do_dia.bat", "node-firebird.bat"]) {
        if (f === "node-firebird.bat") fs.rmSync(path.join(sistema, "node_modules"), { recursive: true, force: true });
        const r = spawnSync("cmd.exe", ["/d", "/s", "/c", "\"\"" + path.join(rede, f) + "\"\""], { cwd: rede, windowsVerbatimArguments: true, encoding: "utf8", input: "\r\n", timeout: 120000 });
        console.log(f + " pelo endereço da rede, versão anterior: " + JSON.stringify({ codigo: r.status, saida: (r.stdout + r.stderr).slice(-1200), naPastaDoWindows: fs.existsSync(path.join(process.env.SystemRoot, "node_modules", "node-firebird")), naPastaDoSistema: fs.existsSync(path.join(sistema, "node_modules", "node-firebird")) }, null, 1));
    }
    ps("Remove-SmbShare -Name 'diagnostico-teste' -Force");
    try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) { /* a máquina é descartada em seguida */ }
});
