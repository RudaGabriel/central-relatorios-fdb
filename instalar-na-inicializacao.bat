@echo off
setlocal enabledelayedexpansion
:: "<nul" (v1.18.1): o chcp le e descarta a entrada padrao. Sem isto, as respostas
:: enviadas por outro programa se perdiam antes da primeira pergunta.
chcp 65001 <nul >nul 2>&1

:: ---------------------------------------------------------------------------
:: PASTA DO SCRIPT (v1.9.0)
:: "cd /d" nao aceita UNC (\\servidor\pasta) como diretorio atual. "pushd"
:: aceita: cria uma unidade temporaria automaticamente. Em caminho local se
:: comporta como cd. Aqui, ele so' confere o acesso a pasta: o popd devolve a
:: unidade, que o cmd nao apaga ao fechar (v1.18.1: cada instalacao em pasta de
:: rede deixava mais uma). Dai em diante, todos os caminhos sao completos.
:: PASTA (v1.18.1): as mensagens usam "!PASTA!", nunca %~dp0 fora de aspas. O
:: cmd le o texto de %~dp0 como parte do comando, e um ")" no nome da pasta,
:: como em "Relatorios (1)", fechava o bloco abaixo antes da hora: o instalador
:: terminava sem fazer nada.
:: ---------------------------------------------------------------------------
set "PASTA=%~dp0"
pushd "%~dp0" 2>nul
if errorlevel 1 (
    echo.
    echo ERRO: nao foi possivel acessar a pasta do script: !PASTA!
    echo.
    pause
    exit /b 1
)
popd

:: ---------------------------------------------------------------------------
:: LOG (v1.9.0) - mesmo relatorio.log do servidor e do tray, e agora no MESMO
:: formato deles: [DD-MM-AAAA] [HH:MM:SS]. Antes usava %DATE% %TIME% crus, que
:: saiam como "11/08/2026 13:49:19,17" - fora do padrao e com centesimos.
:: _LD: %DATE% pode vir como "11/08/2026" ou "qua, 11/08/2026" conforme o
:: Windows, entao pega os 10 ultimos caracteres e troca "/" por "-".
:: _LT: %TIME% vem "13:49:19,17" (e com espaco a esquerda antes das 10h);
:: troca espaco por zero e corta em 8 caracteres.
:: ---------------------------------------------------------------------------
:: LOG DE EMERGENCIA (v1.10.2): o log principal fica na pasta do script, que
:: pode estar numa unidade de rede inacessivel para a instancia ELEVADA --
:: exatamente o cenario que estamos diagnosticando. Nesse caso a falha nao
:: deixava rastro nenhum, mascarando a causa. Testa a gravacao: se a pasta
:: nao aceitar escrita, cai para %TEMP%, que sempre existe e e' local.
set "LOGF=%~dp0relatorio.log"
copy /y nul "%~dp0_wtest.tmp" >nul 2>&1
if exist "%~dp0_wtest.tmp" (del /f /q "%~dp0_wtest.tmp" >nul 2>&1) else (set "LOGF=%TEMP%\relatorio-install.log")
set "_LD=%DATE%"
set "_LD=!_LD:~-10!"
set "_LD=!_LD:/=-!"
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
set "LOGP=[!_LD!] [!_LT!] [INSTALL]"
>>"%LOGF%" echo !LOGP! === iniciado - usuario=%USERNAME% maquina=%COMPUTERNAME% pasta=!PASTA! ===

:: ---------------------------------------------------------------------------
:: AUTO-ELEVACAO (ajuste solicitado): varios passos deste script exigem
:: privilegios de Administrador (regra de firewall, schtasks em algumas
:: configuracoes de conta) - sem isso, esses passos falhavam com avisos
:: confusos, exigindo que o usuario soubesse de antemao que precisava clicar
:: em "Executar como administrador" antes mesmo de abrir o arquivo.
:: "net session" so' retorna sucesso quando ja elevado (truque classico e
:: confiavel para checar elevacao em batch, sem depender de nenhuma
:: ferramenta externa). Se nao estiver elevado, relanca este MESMO script
:: (%~f0 = caminho completo dele) via UAC e encerra a instancia atual - mas
:: so' encerra se a elevacao realmente abriu uma nova janela; se o usuario
:: cancelar o prompt do UAC ou ele estiver bloqueado por politica, continua
:: rodando sem privilegios (mesmo comportamento de fallback de antes).
:: ---------------------------------------------------------------------------
:: BUG FIX (v1.5.0): este comentario PRECISA ficar FORA do bloco "if (...)"
:: abaixo. Em batch, "::" nao e' comentario de verdade - e' um rotulo
:: malformado, e rotulo DENTRO de bloco entre parenteses quebra o parsing do
:: bloco inteiro, fazendo o cmd abortar e a janela fechar sozinha. Foi
:: exatamente o que a v1.4.0 causou ao colocar comentarios "::" dentro do
:: bloco de auto-elevacao. Dentro de blocos, use "rem" (nunca "::").
::
:: Nova janela (v1.18.1): quem abre o .bat e' o cmd.exe, com o caminho entre
:: aspas dobradas. Quando a permissao e' pedida para o proprio .bat, o Windows o
:: abre com cmd /C "caminho"; com & no nome da pasta, ou com ( ) em um caminho
:: sem nenhum espaco, o cmd descarta essas aspas, e a janela nova fechava em
:: seguida, sem instalar nada. O caminho vai ao PowerShell por variavel de
:: ambiente, sem nada a escapar. A pasta de trabalho e' a do Windows, porque o
:: Start-Process le colchetes como curinga.
net session >nul 2>&1
if %errorlevel% equ 0 goto :ja_elevado

echo Solicitando privilegios de Administrador...
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Nao elevado - solicitando UAC a partir de !PASTA!%~nx0

:: CAUSA RAIZ do "eleva e fecha no ato" nas maquinas de rede: a pasta esta
:: numa unidade MAPEADA (ex: H:\outros\Relatorios). Mapeamentos sao por
:: sessao de logon e a elevacao cria OUTRA sessao, entao "H:" nao existe
:: para o Administrador -- a instancia elevada nao consegue nem LER o
:: proprio .bat e morre antes da primeira linha.
:: Solucao: descobrir o UNC real da unidade e elevar usando ELE.
:: BUG FIX (v1.10.1): este trecho estava DENTRO do bloco "if (...)" da
:: elevacao. Num bloco entre parenteses o cmd expande as variaveis de uma
:: vez so', entao o valor lido pelo "for /f" so' ficaria visivel no ciclo
:: seguinte -- UNCBASE chegava SEMPRE vazia e a conversao para UNC nunca
:: acontecia. O relatorio.log confirmou: a linha "Unidade mapeada ...
:: resolvida para UNC" nunca aparecia, mesmo com a pasta em H:.
:: Agora esta fora de qualquer bloco, onde a expansao e' imediata.
set "SELF_PATH=%~f0"
set "UNCBASE="
:: BUG FIX (v1.10.2): a versao anterior usava -Filter com aspas DUPLAS
:: escapadas (\") dentro dos crases do for /f. Esse escape e' interpretado
:: de formas diferentes por cmd e powershell e o comando nao devolvia nada,
:: entao UNCBASE ficava vazia e a conversao para UNC nunca acontecia -- o
:: log confirmou (linha "Unidade mapeada ... resolvida" nunca aparecia).
:: Agora usa Where-Object com aspas SIMPLES apenas: sem aspas duplas
:: internas, nao ha o que escapar.
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "(Get-CimInstance Win32_LogicalDisk ^| Where-Object DeviceID -eq '%~d0').ProviderName" 2^>nul`) do set "UNCBASE=%%U"

:: Metodo 2 (independente do PowerShell): "net use" lista as unidades de
:: rede e o UNC de cada uma. Roda so' se o metodo acima nao devolveu nada,
:: cobrindo maquinas com PowerShell restrito por politica. O token 2 e' a
:: letra e o 3 e' o caminho remoto na saida de "net use".
if defined UNCBASE goto :unc_ok
for /f "usebackq tokens=2,3" %%A in (`net use 2^>nul`) do if /i "%%A"=="%~d0" set "UNCBASE=%%B"
:unc_ok

if not defined UNCBASE goto :sem_unc
set "SELF_PATH=!UNCBASE!%~pnx0"
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Unidade mapeada %~d0 resolvida para UNC: !UNCBASE!
echo   Pasta em unidade de rede - elevando via UNC: !UNCBASE!
:sem_unc

powershell -NoProfile -Command "$aspas=[string][char]34*2;Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\cmd.exe') -ArgumentList ('/d /s /c '+$aspas+$env:SELF_PATH+$aspas) -WorkingDirectory $env:SystemRoot -Verb RunAs" 2>nul
if errorlevel 1 goto :sem_elevacao
echo Uma nova janela elevada foi aberta - pode fechar esta.
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] UAC aceito - instancia elevada aberta; encerrando esta.
exit /b 0

:sem_elevacao
echo.
echo AVISO: nao foi possivel elevar automaticamente ^(UAC cancelado ou
echo bloqueado por politica^). Continuando SEM Administrador - firewall
echo e/ou tarefa agendada podem falhar. Para evitar, execute este arquivo
echo novamente e responda Sim ao pedido de permissao do Windows.
echo.
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] AVISO: elevacao recusada/bloqueada - seguindo sem Administrador.
timeout /t 5 >nul

:ja_elevado

:: =========================================================
:: instalar-na-inicializacao.bat                       v1.18.1
::  Autor: Ruda Gabriel
:: Configura o servidor para iniciar automaticamente no logon.
::
:: (Historico completo das versoes: CHANGELOG.md no repositorio.)
:: CHANGELOG 1.18.1 - 2027-01-01 - Funciona em pasta com parenteses no nome, como o
::   "(1)" que o navegador acrescenta a um arquivo baixado duas vezes: antes, o
::   instalador terminava sem fazer nada. Tambem com & ou colchetes, a janela
::   aberta com a permissao de Administrador continua a instalacao. Aceita nome do
::   sistema com barra, dois pontos ou aspas ("Loja 24/7"), que o Agendador de
::   Tarefas recusava, e respostas enviadas por outro programa. Em pasta com
::   apostrofo no nome, a tarefa basica, que nao abria o sistema, da lugar a um
::   atalho. Em pasta de rede, nao deixa mais uma unidade temporaria no Windows.
::
:: =========================================================

echo.
echo =======================================================
echo   Configurar Inicializacao Automatica
echo =======================================================
echo.
echo Configura o servidor para iniciar automaticamente ao fazer login.
echo A tarefa agendada aguarda ate 30 min pelo servidor na rede
echo antes de lanca-lo.
echo.

:: ---------------------------------------------------------------------------
:: 1. Verifica / instala Node.js
:: ---------------------------------------------------------------------------
:verificar_node
node --version >nul 2>&1
if %errorlevel% equ 0 goto :node_ok

echo Node.js nao encontrado. Instalando silenciosamente...
echo (acompanhe em %TEMP%\node-install-log.txt)
echo.

powershell -NoProfile -ExecutionPolicy Bypass -NonInteractive ^
    -File "%~dp0_instalar-node.ps1"

:: Atualiza o PATH desta janela (v1.14.1). Na primeira instalacao o Node
:: acabou de entrar no PATH do sistema, mas esta janela ainda tem o antigo:
:: antes so' o PATH "Machine" era relido, sem expandir %%SystemRoot%% e sem o
:: PATH do usuario (winget pode instalar so' para o usuario) - e o instalador
:: parava em "Node.js nao foi instalado corretamente" ate ser aberto novamente.
:: Agora: pastas conhecidas do Node primeiro, depois Machine + User
:: expandidos, e ate 30 s de espera (o instalador do Node termina de gravar
:: os arquivos alguns segundos depois de devolver o controle).
set "_NODE_TENT=0"
set "_PATH_BASE=!PATH!"
:node_path
:: Recomeca do PATH original a cada volta (sem acumular repeticoes).
set "PATH=!_PATH_BASE!"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;!PATH!"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;!PATH!"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;!PATH!"
for /f "usebackq tokens=*" %%P in (`powershell -NoProfile -Command "[Environment]::ExpandEnvironmentVariables([Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'))"`) do set "PATH=!PATH!;%%P"
node --version >nul 2>&1
if %errorlevel% equ 0 goto :node_ok
set /a _NODE_TENT+=1
if !_NODE_TENT! geq 6 goto :node_falhou
echo Aguardando o Node.js terminar de instalar... ^(!_NODE_TENT!/5^)
timeout /t 5 /nobreak >nul
goto :node_path

:node_falhou

echo.
echo ERRO: Node.js nao foi instalado corretamente.
echo Verifique: %TEMP%\node-install-log.txt
echo Ou instale em: https://nodejs.org
echo.
pause
exit /b 1

:node_ok
for /f "tokens=*" %%V in ('node --version 2^>nul') do echo Node.js: %%V
echo.

:: ---------------------------------------------------------------------------
:: 2. Verifica / instala modulo node-firebird
:: ---------------------------------------------------------------------------
node -e "require(require.resolve('node-firebird',{paths:[process.env.PASTA]}))" >nul 2>&1
if %errorlevel% equ 0 goto :modulos_ok

echo Modulo node-firebird nao encontrado. Instalando...
pushd "%~dp0"
:: v1.14.1: num Node recem-instalado a pasta do npm do usuario ainda nao
:: existe, e o npm falha com "ENOENT ... AppData\Roaming\npm".
if not exist "%APPDATA%\npm" md "%APPDATA%\npm" >nul 2>&1

call npm install node-firebird@2.21.0 --no-save --prefer-offline >nul 2>&1
if %errorlevel% neq 0 (
    call npm install node-firebird@2.21.0 --no-save
    if !errorlevel! neq 0 (
        echo.
        echo ERRO: Falha ao instalar node-firebird.
        echo Execute node-firebird.bat como Administrador e tente novamente.
        echo.
        popd
        pause
        exit /b 1
    )
)
popd

node -e "require(require.resolve('node-firebird',{paths:[process.env.PASTA]}))" >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo ERRO: node-firebird instalado mas nao reconhecido nesta sessao.
    echo Feche e reabra o terminal e tente novamente.
    echo.
    pause
    exit /b 1
)
echo [OK] node-firebird pronto.
echo.

:modulos_ok

:: ---------------------------------------------------------------------------
:: 3. Le appName do config.json
::    v1.17.0: a leitura e a gravacao ficam no auxiliar _config-instalador.js (o
::    Node.js ja foi conferido acima), com as mesmas regras do servidor. O
::    config.json guarda tambem o PIN, o banco e a senha do Firebird: antes, com
::    o arquivo vazio ou com erro, o nome era pedido novamente e o arquivo era
::    regravado so' com nome e porta. Agora vale a copia config.json.bak e, sem
::    ela, nada e' alterado.
::    CFG_ESTADO: 0 = lido; 2 = instalacao nova; 3 = ha uma configuracao, mas nao
::    pode ser usada; outro = o auxiliar ou o Node.js falhou (v1.18.0), e nada se
::    sabe do config.json: antes, a mensagem culpava o arquivo, que podia estar
::    integro, e sugeria renomea-lo.
:: ---------------------------------------------------------------------------
set "CFG_AUX=%~dp0_config-instalador.js"
set "_TMP=%TEMP%\_relcfg_%RANDOM%.txt"
set "APP_NAME="

if not exist "!CFG_AUX!" (
    echo.
    echo ERRO: falta o arquivo _config-instalador.js na pasta do sistema.
    echo Copie a pasta do sistema inteira e execute este instalador novamente.
    echo.
    pause
    exit /b 1
)
node "!CFG_AUX!" nome > "!_TMP!"
set "CFG_ESTADO=!errorlevel!"
if exist "!_TMP!" ( set /p APP_NAME= < "!_TMP!" & del "!_TMP!" >nul 2>&1 )
rem Nome sem espacos: usado so' para testar se o nome esta vazio e para
rem limpar tarefa/atalho/regra de firewall criados por versoes anteriores.
rem Substituicao so' com a variavel definida: em variavel indefinida o cmd
rem devolve o texto literal da expressao em vez de vazio.
set "APP_NAME_LEGADO="
if defined APP_NAME set "APP_NAME_LEGADO=!APP_NAME: =!"

if "!CFG_ESTADO!"=="0" goto :config_lido
if "!CFG_ESTADO!"=="2" goto :pedir_nome
if not "!CFG_ESTADO!"=="3" goto :auxiliar_falhou

echo.
echo ERRO: o config.json nao pode ser usado, e nao ha uma copia valida
echo ^(config.json.bak^). Nada foi alterado, para nao perder o PIN, o banco e
echo as demais configuracoes. O que fazer:
echo.
echo   1. Execute este instalador novamente: outro programa podia estar usando
echo      o arquivo naquele instante.
echo   2. Se o erro continuar, corrija o config.json no Bloco de Notas.
echo   3. Para comecar do zero, renomeie o config.json e o config.json.bak, se
echo      existirem, e execute este instalador novamente.
echo.
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] ERRO: config.json nao pode ser usado e nao ha copia valida - instalacao interrompida, nada foi alterado.
pause
exit /b 1

:auxiliar_falhou
echo.
echo ERRO: nao foi possivel conferir as configuracoes ^(codigo !CFG_ESTADO!^).
echo A falha foi ao executar o auxiliar _config-instalador.js pelo Node.js, e
echo nao no config.json. Nada foi alterado. O que fazer:
echo.
echo   1. Execute este instalador novamente: o antivirus pode ter interrompido o
echo      Node.js naquele instante.
echo   2. Se o erro continuar, copie novamente os arquivos do sistema para esta
echo      pasta. O config.json nao vem com eles e nao e' substituido.
echo   3. Confira se ha espaco livre no disco e se o Node.js funciona: no Prompt
echo      de Comando, node --version deve mostrar a versao 18 ou superior.
echo.
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] ERRO: o auxiliar _config-instalador.js falhou ^(codigo !CFG_ESTADO!^) - instalacao interrompida, nada foi alterado.
pause
exit /b 1

:config_lido
if defined APP_NAME_LEGADO goto :nome_ok

:pedir_nome
echo Voce ainda nao configurou o nome do sistema.
echo Exemplos: Farmacia Central, Loja Silva, Mercado XYZ
echo.
set "NOVO_NOME="
set /p NOVO_NOME=Nome do sistema: 
if "!NOVO_NOME!"=="" set "NOVO_NOME=Relatorios"

:: O nome vai ao auxiliar por VARIAVEL DE AMBIENTE (v1.13.1): apostrofo e
:: acento chegam inteiros, sem nada a escapar.
set "REL_NOVO_NOME=!NOVO_NOME!"
node "!CFG_AUX!" gravar-nome
if errorlevel 1 (
    echo.
    echo AVISO: nao foi possivel salvar o nome no config.json automaticamente.
    echo O sistema vai continuar com o nome "!NOVO_NOME!" apenas nesta sessao -
    echo informe-o depois em Configuracoes, no computador do servidor.
    echo.
)
set "APP_NAME=!NOVO_NOME!"
echo.

:nome_ok
title !APP_NAME! - Configurar Inicializacao Automatica
echo Sistema: !APP_NAME!
echo.

:: v1.18.1: APP_ARQ e' o nome usado na tarefa agendada, no atalho e no firewall.
:: O Windows recusa \ / : * ? " < > | em nome de tarefa e de arquivo: em uma
:: "Loja 24/7", a instalacao parava antes de liberar a porta e de ligar o
:: servidor. O auxiliar troca cada um por um traco; na tela, o nome nao muda.
set "APP_ARQ=!APP_NAME!"
set "REL_NOVO_NOME=!APP_NAME!"
node "!CFG_AUX!" nome-arquivo > "!_TMP!" 2>nul
if exist "!_TMP!" ( set /p APP_ARQ= < "!_TMP!" & del "!_TMP!" >nul 2>&1 )

:: ---------------------------------------------------------------------------
:: 4. Caminho do launcher na rede
::    A espera pela pasta de rede (ate 30 min) fica na propria tarefa
::    agendada (v1.15.0) - ver _criar-tarefa.ps1.
:: ---------------------------------------------------------------------------
set "LAUNCHER_PATH=%~dp0launcher.vbs"
:: PRECISAO FIX (v1.4.0): avisa (sem abortar) se o launcher.vbs nao estiver
:: presente. Aqui NAO e' erro fatal de proposito: a tarefa aguarda ate 30 min
:: o launcher aparecer, justamente porque %~dp0 pode ser uma pasta de REDE
:: ainda nao montada no momento da instalacao. Mas se o arquivo simplesmente
:: nao existe (instalacao incompleta), o usuario terminaria a instalacao
:: achando que deu tudo certo e descobriria a falha so' no proximo logon.
if not exist "!LAUNCHER_PATH!" (
    echo.
    echo AVISO: launcher.vbs nao foi encontrado em:
    echo   !LAUNCHER_PATH!
    echo.
    echo Se essa pasta e' de REDE e ainda nao esta montada, pode ignorar -
    echo a tarefa aguarda ate 30 min por ele no logon.
    echo Caso contrario, a instalacao esta incompleta e o servidor NAO vai
    echo iniciar automaticamente: copie o launcher.vbs para essa pasta.
    echo.
    timeout /t 8 >nul
)
set "TASK_NAME=!APP_ARQ! - Relatorios"

:: ---------------------------------------------------------------------------
:: LIMPEZA DO BOOTSTRAP ANTIGO (v1.15.0)
:: Versoes ate a 1.14.x copiavam bootstrap.vbs + launcher.path para
:: %%LOCALAPPDATA%%\RelatoriosBootstrap. Nao sao mais usados: apaga por NOME
:: (nunca com curinga) e a pasta so' se ficar vazia. Falha aqui nao impede a
:: instalacao - a tarefa nova nao aponta mais para eles.
:: ---------------------------------------------------------------------------
set "BOOTSTRAP_DIR=%LOCALAPPDATA%\RelatoriosBootstrap"
if not exist "!BOOTSTRAP_DIR!\" goto :bootstrap_limpo
if exist "!BOOTSTRAP_DIR!\bootstrap.vbs" del /f /q "!BOOTSTRAP_DIR!\bootstrap.vbs" >nul 2>&1
if exist "!BOOTSTRAP_DIR!\launcher.path" del /f /q "!BOOTSTRAP_DIR!\launcher.path" >nul 2>&1
rd "!BOOTSTRAP_DIR!" >nul 2>&1
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
if exist "!BOOTSTRAP_DIR!\bootstrap.vbs" (
    echo AVISO: o bootstrap.vbs antigo nao pode ser apagado ^(em uso^):
    echo   !BOOTSTRAP_DIR!\bootstrap.vbs
    echo Ele nao e' mais usado - pode apaga-lo depois, na mao.
    >>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] AVISO: bootstrap.vbs antigo nao pode ser apagado.
) else (
    echo Bootstrap antigo removido ^(nao e' mais necessario^).
    >>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Bootstrap antigo removido de %%LOCALAPPDATA%%.
)
:bootstrap_limpo
echo.

:: ---------------------------------------------------------------------------
:: 5. Registra a tarefa agendada
::    - v1.15.0: a acao e' o PowerShell oculto, que espera o launcher.vbs
::      aparecer na rede (tenta na hora e repete por ate 30 min) e o abre.
::      Nunca falha com "arquivo nao encontrado" (powershell.exe e' local).
::    - v1.13.0: configuracao completa por _criar-tarefa.ps1 - "Ao fazer
::      logon" (qualquer usuario) + "Ao inicializar", sem condicoes,
::      reinicio a cada 1 min ate 99x, sem limite de tempo, uma instancia so'.
::      Roda como o usuario, "somente quando conectado": o icone da bandeja
::      precisa da area de trabalho.
::    - Se o auxiliar nao existir ou falhar: tarefa basica pelo schtasks
::      (so' no logon) + ajuste de bateria/limite, como na v1.12.0.
:: ---------------------------------------------------------------------------
:: v1.16.0: usuario da tarefa = quem esta usando o computador (dono do
:: explorer.exe desta sessao), e nao a conta usada para responder ao UAC.
:: Sem o auxiliar ou se ele falhar, fica a conta desta janela, como antes.
set "USUARIO_TAREFA="
if exist "%~dp0_criar-tarefa.ps1" for /f "usebackq delims=" %%U in (`powershell -NoProfile -ExecutionPolicy Bypass -NonInteractive -File "%~dp0_criar-tarefa.ps1" -SoUsuario 2^>nul`) do set "USUARIO_TAREFA=%%U"
if not defined USUARIO_TAREFA set "USUARIO_TAREFA=%USERDOMAIN%\%USERNAME%"
if "%USERDOMAIN%"=="" if "!USUARIO_TAREFA!"=="\%USERNAME%" set "USUARIO_TAREFA=%USERNAME%"
echo Usuario da tarefa: !USUARIO_TAREFA!
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Usuario da tarefa: !USUARIO_TAREFA! ^(conta desta janela: %USERDOMAIN%\%USERNAME%^)

schtasks /delete /tn "!TASK_NAME!" /f >nul 2>&1
if defined APP_NAME_LEGADO if not "!APP_NAME_LEGADO!"=="!APP_NAME!" schtasks /delete /tn "!APP_NAME_LEGADO! - Relatorios" /f >nul 2>&1

set "TAREFA_OK="
if not exist "%~dp0_criar-tarefa.ps1" goto :tarefa_schtasks
echo Criando tarefa agendada...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0_criar-tarefa.ps1" -Nome "!TASK_NAME!" -Launcher "!LAUNCHER_PATH!" -Usuario "!USUARIO_TAREFA!"
if errorlevel 1 goto :tarefa_schtasks
set "TAREFA_OK=completa"
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Tarefa criada: logon de qualquer usuario + inicializacao, sem condicoes, reinicio 1 min x99, sem limite.
goto :tarefa_criada

:tarefa_schtasks
:: v1.18.1: o schtasks le o apostrofo do comando como aspas. Em uma pasta como
:: "Loja d'Oeste", a tarefa era criada sem erro, mas nunca achava o launcher.vbs.
:: Nesse caso vale o atalho da pasta Inicializar, que aceita qualquer caminho.
if not "!LAUNCHER_PATH:'=!"=="!LAUNCHER_PATH!" goto :tarefa_falhou
echo   Criando tarefa basica pelo schtasks ^(somente no logon^)...
:: Tarefa basica abre o launcher direto (o schtasks limita o comando a 261
:: caracteres, curto demais para a espera). Se a pasta de rede ainda nao
:: estiver montada no logon, abra o relatorio pelo atalho uma vez.
schtasks /create /tn "!TASK_NAME!" ^
    /tr "wscript.exe \"!LAUNCHER_PATH!\"" ^
    /sc ONLOGON /ru "!USUARIO_TAREFA!" /it /rl LIMITED /f <nul >nul 2>&1
if errorlevel 1 goto :tarefa_falhou
call :ajustar_tarefa
set "TAREFA_OK=basica"

:tarefa_criada
echo.
echo =======================================================
echo   Sucesso^^!
echo =======================================================
echo.
echo   Cadeia de inicializacao:
if "!TAREFA_OK!"=="completa" (
    echo     1. Tarefa agendada ao fazer logon e ao inicializar ^(imediata^)
) else (
    echo     1. Tarefa agendada no logon ^(imediata, sem atraso^)
)
if "!TAREFA_OK!"=="completa" (
    echo     2. A tarefa abre o launcher.vbs sem nenhuma janela ^(pasta de rede: aguarda ate 30 min^)
) else (
    echo     2. Tarefa basica: abre o launcher.vbs direto, sem esperar a rede
)
echo     3. launcher.vbs lanca iniciar-tray.ps1 ^(oculto^)
echo     4. iniciar-tray.ps1 aguarda ate 30 min pelo servidor-relatorio.js
echo     5. servidor-relatorio.js aguarda ate 30 min pelo banco Firebird
echo.
echo   Launcher ^(a tarefa abre este^):
echo     !LAUNCHER_PATH!
echo.
echo   Para remover: execute remover-inicializacao.bat
echo.
goto :iniciar_agora

:tarefa_falhou
:: Fallback: atalho .lnk na pasta Inicializar (v1.14.0: antes era um .vbs
:: gerado, outro padrao que antivirus costuma bloquear). O atalho abre o
:: launcher.vbs pelo wscript (v1.15.0: sem bootstrap). Caminhos por variavel
:: de ambiente: Unicode e sem escape.
echo   Tarefa agendada nao criada. Usando um atalho na pasta Inicializar...
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=!STARTUP!\!APP_ARQ! Relatorios.lnk"

rem LIMPEZA: remove atalhos anteriores (.lnk e o .vbs antigo) antes de recriar,
rem para a checagem "if exist" abaixo nunca confirmar olhando o arquivo errado.
if exist "!SHORTCUT!" del /f /q "!SHORTCUT!" >nul 2>&1
if exist "!STARTUP!\!APP_ARQ! Relatorios.vbs" del /f /q "!STARTUP!\!APP_ARQ! Relatorios.vbs" >nul 2>&1
if defined APP_NAME_LEGADO if not "!APP_NAME_LEGADO!"=="!APP_NAME!" del /f /q "!STARTUP!\!APP_NAME_LEGADO! Relatorios.vbs" "!STARTUP!\!APP_NAME_LEGADO! Relatorios.lnk" >nul 2>&1

powershell -NoProfile -Command "try{$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:SHORTCUT);$s.TargetPath=(Join-Path $env:SystemRoot 'System32\wscript.exe');$s.Arguments=[char]34+$env:LAUNCHER_PATH+[char]34;$s.WorkingDirectory=(Split-Path -Parent $env:LAUNCHER_PATH);$s.Save();exit 0}catch{exit 1}" >nul 2>&1

if exist "!SHORTCUT!" (
    echo   Atalho criado em:
    echo     !SHORTCUT!
    echo.
) else (
    echo ERRO: Nao foi possivel configurar a inicializacao automatica.
    echo Tente executar como Administrador.
    pause
    exit /b 1
)

:iniciar_agora
:: BUG FIX (v1.6.0): este bloco ficava ANTES do label :iniciar_agora, e a
:: linha "goto :iniciar_agora" do caminho de sucesso do schtasks pulava por
:: cima dele. Ou seja: quando a tarefa agendada era criada com sucesso -- o
:: caminho NORMAL -- o firewall nunca era configurado. Movido para dentro do
:: label, garantindo que os dois caminhos (schtasks e fallback) passem aqui.
:: ---------------------------------------------------------------------------
:: 6. Libera a porta do servidor no Firewall do Windows
::    Sem isso, outros computadores da rede local nao conseguem abrir o
::    relatorio nem falar com a API (api.ps1).
::    v1.17.0: so' em redes privadas e de dominio. Antes a regra valia em
::    todos os perfis: um notebook ligado a uma rede publica (hotel,
::    aeroporto, cafe) deixava o relatorio aberto para quem estivesse nela.
::    A regra antiga, de mesmo nome, e' apagada e recriada aqui.
::    Efeito: o Windows costuma marcar redes novas como publicas. Enquanto a
::    rede da loja estiver assim, os outros aparelhos nao abrem o relatorio;
::    por isso o aviso logo abaixo, com o caminho para marca-la como privada.
::    v1.18.0: segunda regra, para a mesma porta, so' para os enderecos do
::    Tailscale (100.64.0.0/10) e em qualquer tipo de rede. O Windows pode marcar
::    a rede do Tailscale como publica, e a primeira regra deixaria de fora quem
::    acessa por ele. A rede do hotel ou do cafe continua sem acesso. Esta regra
::    sai com o remover-inicializacao.bat.
:: ---------------------------------------------------------------------------
set "PORTA=7734"
for /f "usebackq delims=" %%P in (`node "%~dp0_config-instalador.js" porta 2^>nul`) do set "PORTA=%%P"

echo Liberando porta !PORTA! no Firewall do Windows...
set "FW_NOME=!APP_ARQ! - Relatorios (porta !PORTA!)"
set "FW_TAIL=!APP_ARQ! - Relatorios pelo Tailscale (porta !PORTA!)"
netsh advfirewall firewall delete rule name="!FW_NOME!" >nul 2>&1
netsh advfirewall firewall delete rule name="!FW_TAIL!" >nul 2>&1
if defined APP_NAME_LEGADO if not "!APP_NAME_LEGADO!"=="!APP_NAME!" netsh advfirewall firewall delete rule name="!APP_NAME_LEGADO! - Relatorios (porta !PORTA!)" >nul 2>&1
:: Regras desta porta criadas por este instalador com outro nome do sistema (o
:: nome mudou depois) continuariam valendo em qualquer rede: tambem saem. A do
:: Tailscale sai ainda quando foi a porta que mudou. Escape: colchetes no nome do
:: sistema seriam lidos como curinga.
powershell -NoProfile -Command "Get-NetFirewallRule -DisplayName '* - Relatorios (porta !PORTA!)','* - Relatorios pelo Tailscale (porta !PORTA!)',([WildcardPattern]::Escape($env:APP_ARQ) + ' - Relatorios pelo Tailscale (porta *)') -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue" >nul 2>&1
netsh advfirewall firewall add rule name="!FW_NOME!" dir=in action=allow protocol=TCP localport=!PORTA! profile=private,domain >nul 2>&1
if %errorlevel% equ 0 (
    echo   [OK] Porta !PORTA! liberada em redes privadas e de dominio.
    set "_LT=%TIME: =0%"
    set "_LT=!_LT:~0,8!"
    >>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Firewall: porta !PORTA! liberada em redes privadas e de dominio.
) else (
    echo   [AVISO] Nao foi possivel configurar o firewall automaticamente
    echo   ^(normalmente exige execucao como Administrador^). Outros
    echo   computadores da rede podem nao conseguir acessar o relatorio ate
    echo   isso ser resolvido. Para liberar manualmente, execute como
    echo   Administrador:
    echo     netsh advfirewall firewall add rule name="!FW_NOME!" dir=in action=allow protocol=TCP localport=!PORTA! profile=private,domain
)
netsh advfirewall firewall add rule name="!FW_TAIL!" dir=in action=allow protocol=TCP localport=!PORTA! remoteip=100.64.0.0/10 profile=any >nul 2>&1
if %errorlevel% equ 0 (
    echo   [OK] Porta !PORTA! liberada para o Tailscale em qualquer tipo de rede.
    set "_LT=%TIME: =0%"
    set "_LT=!_LT:~0,8!"
    >>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Firewall: porta !PORTA! liberada para o Tailscale ^(100.64.0.0/10^) em qualquer tipo de rede.
) else (
    echo   [AVISO] A regra do firewall para o Tailscale nao foi criada. Se o
    echo   relatorio nao abrir por ele, execute como Administrador:
    echo     netsh advfirewall firewall add rule name="!FW_TAIL!" dir=in action=allow protocol=TCP localport=!PORTA! remoteip=100.64.0.0/10 profile=any
)
:: Confere se alguma rede em uso esta marcada como publica (codigo 5 = sim), sem
:: contar a do Tailscale, que tem a propria regra. Se o Windows nao souber
:: responder, fica so' a orientacao geral.
powershell -NoProfile -Command "try{if(@(Get-NetConnectionProfile -ErrorAction Stop | Where-Object { $_.NetworkCategory -eq 'Public' -and $_.InterfaceAlias -notlike '*Tailscale*' }).Count -gt 0){exit 5}else{exit 0}}catch{exit 1}" >nul 2>&1
if "!errorlevel!"=="5" (
    echo.
    echo   [ATENCAO] Este computador esta em uma rede marcada como PUBLICA, como
    echo   o Windows costuma fazer em redes novas. Nela, os outros computadores e
    echo   celulares NAO abrem o relatorio, a nao ser pelo Tailscale. Se e' a rede
    echo   da loja, abra as Configuracoes do Windows, Rede e Internet, Propriedades
    echo   da rede e, em Tipo de perfil de rede, escolha Rede privada.
    set "_LT=%TIME: =0%"
    set "_LT=!_LT:~0,8!"
    >>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] AVISO: ha uma rede marcada como publica; nela os outros aparelhos so' acessam pelo Tailscale, ate marca-la como privada.
) else (
    echo   Em redes marcadas como publicas no Windows, so' o Tailscale tem acesso.
)
echo.

set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Instalacao concluida - iniciando servidor via launcher.
echo Iniciando servidor agora...
:: v1.15.2: esta janela costuma estar ELEVADA (UAC aceito no inicio). Abrir o
:: launcher daqui faria a bandeja e o servidor rodarem como Administrador.
:: Com Administrador: dispara a propria tarefa agendada (roda como usuario
:: comum, sem elevacao) ou, sem tarefa, abre pelo Explorer (que usa a sessao
:: normal do usuario). Sem Administrador: abre direto, como sempre.
set "_INICIOU="
net session >nul 2>&1
if errorlevel 1 (
    wscript.exe "!LAUNCHER_PATH!"
    set "_INICIOU=1"
)
if not defined _INICIOU if defined TAREFA_OK (
    schtasks /run /tn "!TASK_NAME!" >nul 2>&1
    if not errorlevel 1 set "_INICIOU=1"
)
if not defined _INICIOU (
    explorer.exe "!LAUNCHER_PATH!"
    set "_INICIOU=1"
)
echo.
echo Pronto^^! O icone aparecera na bandeja em instantes.
echo.
echo   Recomendado: defina um PIN de acesso em Configuracoes, na secao PIN de
echo   acesso. Ele vem desligado e, sem ele, qualquer aparelho ligado a rede da
echo   loja abre o relatorio.
echo.
pause
exit /b 0

:: ---------------------------------------------------------------------------
:: AJUSTE DA TAREFA (v1.12.0) - subrotina chamada logo apos o schtasks /create.
:: O schtasks cria a tarefa com padroes que podem impedir a execucao imediata:
:: "iniciar somente na energia AC" (notebook na bateria nunca iniciava),
:: "parar se passar para bateria" e limite de 72 h. Ajustados via
:: ScheduledTasks; se o modulo nao existir ou falhar, a tarefa continua
:: valendo, so' com esses padroes - por isso e' aviso, nunca erro.
:: Fora de bloco "( )" de proposito: aqui a expansao e o errorlevel sao
:: imediatos, e comentarios "::" sao seguros.
:: ---------------------------------------------------------------------------
:ajustar_tarefa
powershell -NoProfile -ExecutionPolicy Bypass -Command "try{$t=@(Get-ScheduledTask -TaskPath '\' -ErrorAction Stop | Where-Object { $_.TaskName -eq $env:TASK_NAME })[0]; if(-not $t){exit 1}; $t.Settings.DisallowStartIfOnBatteries=$false; $t.Settings.StopIfGoingOnBatteries=$false; $t.Settings.ExecutionTimeLimit='PT0S'; Set-ScheduledTask -InputObject $t -ErrorAction Stop | Out-Null; exit 0}catch{exit 1}" >nul 2>&1
set "_LT=%TIME: =0%"
set "_LT=!_LT:~0,8!"
if errorlevel 1 goto :ajustar_tarefa_falhou
echo   [OK] Tarefa ajustada: inicia tambem na bateria e sem limite de tempo.
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] Tarefa criada sem atraso no logon e ajustada ^(bateria/sem limite^).
exit /b 0

:ajustar_tarefa_falhou
echo   [AVISO] Nao foi possivel ajustar as opcoes de energia da tarefa.
echo   Em notebook na bateria ela pode nao iniciar: no Agendador de
echo   Tarefas, aba Condicoes, desmarque "Iniciar somente se o computador
echo   estiver ligado na energia AC".
>>"%LOGF%" echo [!_LD!] [!_LT!] [INSTALL] AVISO: tarefa criada sem atraso, mas ajuste de bateria/limite falhou.
exit /b 0
