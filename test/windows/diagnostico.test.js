"use strict";
// TEMPORÁRIO: como o Windows abre um .bat com a permissão de Administrador, e o Start-Process, em pastas com sinais no nome.
const test = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { esperar, RAIZ_PROJETO } = require("../apoio");

test("diagnóstico: permissão de Administrador e Start-Process em pastas com sinais no nome", { timeout: 300000 }, async () => {
    const base = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "diagnostico-"));
    const ps = (comando, env, cwd) => {
        const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", comando], { encoding: "utf8", env: Object.assign({}, process.env, env), cwd, windowsHide: true, timeout: 60000 });
        return { codigo: r.status, saida: (r.stdout + r.stderr).replace(/\s+/g, " ").slice(0, 400) };
    };
    console.log("registro: " + JSON.stringify(ps("foreach ($v in 'open', 'runas') { $v + ' = ' + (Get-Item -LiteralPath \"Registry::HKEY_CLASSES_ROOT\\batfile\\shell\\$v\\command\").GetValue('') }; 'EnableLUA = ' + (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System').EnableLUA")));
    const novo = /^powershell -NoProfile -Command "(\$aspas=.*)" 2>nul\r?$/m.exec(fs.readFileSync(path.join(RAIZ_PROJETO, "instalar-na-inicializacao.bat"), "utf8"))[1];
    for (const nome of ["Loja 1", "Loja (1)", "Loja(1)", "Loja & Cia", "Loja [1]", "Loja d'Oeste"]) {
        const dir = path.join(base, nome), bat = path.join(dir, "marca.bat"), marca = path.join(dir, "aberto.txt"), aspas = s => "'" + s.replace(/'/g, "''") + "'";
        fs.mkdirSync(dir);
        fs.writeFileSync(bat, "@echo off\r\necho aberto> \"%~dp0aberto.txt\"\r\n");
        const abriu = async r => { for (let i = 0; i < 20 && !fs.existsSync(marca); i++) await esperar(250); const ok = fs.existsSync(marca); fs.rmSync(marca, { force: true }); return Object.assign({ abriu: ok }, r); };
        const r = {
            antes: await abriu(ps("Start-Process -FilePath " + aspas(bat) + " -WorkingDirectory " + aspas(dir + "\\") + " -Verb RunAs", {}, base)),
            antesSemPasta: await abriu(ps("Start-Process -FilePath " + aspas(bat) + " -Verb RunAs", {}, base)),
            agora: await abriu(ps(novo, { SELF_PATH: bat }, dir)),
            comoNoRegistro: await abriu((() => { const c = spawnSync("cmd.exe", ["/C", "\"" + bat + "\""], { windowsVerbatimArguments: true, encoding: "utf8", cwd: base }); return { codigo: c.status, saida: (c.stdout + c.stderr).trim() }; })()),
            naPasta: ps("Start-Process cmd.exe -ArgumentList '/c exit 0' -WindowStyle Hidden -Wait; 'seguiu'", {}, dir)
        };
        console.log("pasta \"" + nome + "\": " + JSON.stringify(r, null, 1));
    }
    try { fs.rmSync(base, { recursive: true, force: true }); } catch (_) { /* a máquina é descartada em seguida */ }
});
