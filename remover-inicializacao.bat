@echo off
setlocal enabledelayedexpansion
:: =========================================================
::  remover-inicializacao.bat                          v1.0.3
::  Autor: Ruda Gabriel
::  Desfaz o instalar-na-inicializacao.bat: remove TUDO o que
::  inicia o relatorio automaticamente no logon (tarefa agendada,
::  atalho na pasta Inicializar, chave Run do registro e a
::  pasta antiga %LOCALAPPDATA%\RelatoriosBootstrap, das versoes
::  anteriores do instalador), remove a regra de firewall do
::  Tailscale criada pelo instalador e pergunta se tambem deve
::  encerrar os processos do relatorio (servidor, icone da
::  bandeja e geracoes em andamento).
::
::  Nao apaga config.json, relatorio.log nem a regra de
::  firewall da rede local. Para reativar:
::  instalar-na-inicializacao.bat.
::
::  O trabalho e' feito por _remover-inicializacao.ps1 (mesma
::  pasta): so' pede Administrador (UAC) se algum item exigir.
::  Codigo de saida: 0 = tudo removido, 1 = sobrou pendencia.
::
::  (Historico completo das versoes: CHANGELOG.md no repositorio.)
::  CHANGELOG 1.0.3 - 2027-01-01 - Funciona em pasta com
::   parenteses no nome, como "Relatorios (1)"; sem uma resposta
::   valida, termina sem remover nada, em vez de repetir a pergunta
::   sem parar.
::   Mantem CRLF e somente ASCII - edite com editor que
::   preserve CRLF.
:: =========================================================

:: "<nul" (v1.0.3): o chcp le e descarta a entrada padrao, e a resposta
:: enviada por outro programa se perdia antes da pergunta.
chcp 65001 <nul >nul 2>&1
title Relatorios - Remover inicializacao automatica

:: pushd aceita pasta de rede (UNC), cd /d nao.
:: As mensagens usam !PASTA!: com %~dp0 fora de aspas, um ")" no nome da
:: pasta fechava o bloco antes da hora, e nada era executado (v1.0.3).
set "PASTA=%~dp0"
pushd "%~dp0" 2>nul
if errorlevel 1 (
    echo.
    echo ERRO: nao foi possivel acessar a pasta do script: !PASTA!
    echo.
    pause
    exit /b 1
)

if not exist "_remover-inicializacao.ps1" (
    echo.
    echo ERRO: _remover-inicializacao.ps1 nao encontrado em:
    echo   !PASTA!
    echo Copie a pasta completa do sistema e tente novamente.
    echo.
    popd
    pause
    exit /b 1
)

echo.
echo =======================================================
echo   Remover inicializacao automatica do relatorio
echo =======================================================
echo.
echo Sera removido tudo o que inicia o relatorio automaticamente
echo ao ligar o computador ou entrar no Windows:
echo   - tarefa agendada
echo   - atalho na pasta Inicializar e chave Run do registro
echo   - pasta antiga ^(%%LOCALAPPDATA%%\RelatoriosBootstrap^), se existir
echo A regra de firewall do Tailscale tambem sera removida.
echo.
echo Configuracoes ^(config.json^), log e regra de firewall da rede
echo local NAO sao apagados.
echo.

:: Pergunta repetida ate uma resposta valida, no maximo 5 vezes: aberto
:: por outro programa, sem ninguem para responder, o "set /p" volta vazio
:: na hora e a pergunta se repetia sem parar (v1.0.3). RESP e' zerada a
:: cada volta: "set /p" com ENTER vazio mantem o valor anterior.
set "_TENT=0"
:perguntar
set /a "_TENT+=1"
if !_TENT! gtr 5 goto :sem_resposta
set "RESP="
set /p "RESP=Deseja tambem ENCERRAR todos os processos do relatorio (servidor, icone da bandeja e geracoes em andamento)? [S/N]: "
if not defined RESP goto :perguntar
set "RESP=!RESP:"=!"
if /i "!RESP!"=="S"   goto :resp_sim
if /i "!RESP!"=="SIM" goto :resp_sim
if /i "!RESP!"=="N"   goto :resp_nao
if /i "!RESP!"=="NAO" goto :resp_nao
echo   Responda S ou N.
goto :perguntar

:sem_resposta
echo.
echo Nenhuma resposta valida ^(S ou N^): nada foi removido nem encerrado.
echo Execute este arquivo novamente quando quiser remover.
echo.
popd
pause
exit /b 1

:resp_sim
set "ARG_MATAR=-MatarProcessos"
echo.
echo Os processos do relatorio serao encerrados. Telas de relatorio
echo abertas mostrarao "Servidor de relatorios encerrado".
goto :executar

:resp_nao
set "ARG_MATAR="
echo.
echo Os processos em execucao serao mantidos.

:executar
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0_remover-inicializacao.ps1" !ARG_MATAR!
set "COD=!errorlevel!"

:: powershell ausente/bloqueado: errorlevel 9009 ou similar.
if !COD! gtr 1 (
    echo.
    echo ERRO: nao foi possivel executar o PowerShell ^(codigo !COD!^).
    echo Verifique se o PowerShell esta disponivel e nao bloqueado
    echo por politica e tente novamente.
    set "COD=1"
)

echo.
popd
pause
exit /b !COD!
