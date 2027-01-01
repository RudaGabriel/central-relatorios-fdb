# Changelog — Central de Relatórios FDB

Histórico completo de versões de cada arquivo do projeto, da mais recente para a mais antiga.
Cada arquivo traz no cabeçalho só a entrada da **versão atual**; o histórico completo fica aqui.

Versões em uso hoje:

| Arquivo | Versão |
|---|---|
| [`servidor-relatorio.js`](#servidor-relatoriojs) | 2.47.1 |
| [`escolher-banco.js`](#escolher-bancojs) | 1.0.0 |
| [`atualizador.js`](#atualizadorjs) | 1.0.1 |
| [`gerar-relatorio-html.js`](#gerar-relatorio-htmljs) | 3.51.1 |
| [`api.ps1`](#apips1) | 1.8.3 |
| [`iniciar-tray.ps1`](#iniciar-trayps1) | 1.10.1 |
| [`instalar-na-inicializacao.bat`](#instalar-na-inicializacaobat) | 1.18.1 |
| [`_config-instalador.js`](#_config-instaladorjs) | 1.1.0 |
| [`_criar-tarefa.ps1`](#_criar-tarefaps1) | 1.3.1 |
| [`bootstrap.vbs`](#bootstrapvbs) | removido |
| [`launcher.vbs`](#launchervbs) | 1.0.2 |
| [`remover-inicializacao.bat`](#remover-inicializacaobat) | 1.0.3 |
| [`_remover-inicializacao.ps1`](#_remover-inicializacaops1) | 1.3.1 |
| [`_instalar-node.ps1`](#_instalar-nodeps1) | 1.3.1 |
| [`node-firebird.bat`](#node-firebirdbat) | 1.2.1 |
| [`gerar_relatorio_do_dia.bat`](#gerar_relatorio_do_diabat) | 1.4.4 |
| [`gerar_relatorio_por_data.bat`](#gerar_relatorio_por_databat) | 1.5.2 |
| [`gerar_relatorio_intervalo.bat`](#gerar_relatorio_intervalobat) | 1.5.2 |
| [`test/executar-testes.bat`](#testexecutar-testesbat) | 1.1.1 |
| [`relatorio/estilo.css`](#relatorio-pasta-do-relatório-clássico) | 1.13.1 |
| [`relatorio/pagina.html`](#relatorio-pasta-do-relatório-clássico) | 1.1.2 |
| [`relatorio/script/NN-nome.js`](#relatorio-pasta-do-relatório-clássico) (24 arquivos; `20-descontos-analise.js` em 1.4.4, `55-renderizacao.js` em 1.3.1, `23-pin.js` em 1.1.0, `60-paineis-e-hud.js` em 1.2.0, `90-qr-code.js` em 1.1.0, `45-busca-filtros.js` em 1.2.0, `70-ajuda-e-importacao.js` em 1.1.1, `92-configuracoes.js` em 1.5.0, `94-recarga-e-celular.js` em 1.3.1, `10-opcoes-da-tela.js` em 1.0.2, `50-copia.js` em 1.0.1, `80-atualizar-sem-recarregar.js` em 1.0.2, `85-atalhos.js` em 1.0.2, `30-duplicatas.js` em 1.0.1, `40-preferencias.js` em 1.1.0, `65-recarregar-mudancas.js` em 1.0.1, `75-botoes-e-interface.js` em 1.0.3, `00-base.js` em 1.1.0, os demais em 1.0.0) | 1.0.0 |
| [`paineis/temas.json`](#paineis-pasta-dos-painéis-de-tela-única) | 1.2.0 |
| [`paineis/motor.js`](#paineis-pasta-dos-painéis-de-tela-única) | 1.7.1 |
| [`paineis/painel.js`](#paineis-pasta-dos-painéis-de-tela-única) | 1.18.0 |
| [`paineis/base.css`](#paineis-pasta-dos-painéis-de-tela-única) | 1.18.0 |
| [`paineis/comum.css`](#paineis-pasta-dos-painéis-de-tela-única) | 1.1.1 |
| [`paineis/corpo.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.5.0 |
| [`paineis/relevo.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.4.3 |
| [`paineis/relevo-escuro.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.4.3 |
| [`paineis/comando.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.4.4 |
| [`paineis/vidro.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.4.4 |
| [`paineis/nitido.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.4.4 |
| [`paineis/administrativo.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.7.6 |
| [`paineis/operacional.html`](#paineis-pasta-dos-painéis-de-tela-única) | 1.3.0 |

---

## `servidor-relatorio.js`

### 2.47.1 — 2027-01-01

- **Uma falha passageira não desconecta os administradores.** Se o `pin-sessoes.json` existia e não podia ser lido no instante em que o servidor ligava (antivírus, cópia de segurança, pasta de rede), ele era substituído por uma lista nova, e todos os administradores precisavam digitar o PIN novamente. Agora o arquivo nunca é regravado nessa situação:
  - até a leitura funcionar, os códigos já entregues ficam suspensos, porque algum deles pode ter sido cancelado; a leitura é repetida a cada pedido de um administrador, no máximo uma vez por segundo, e então todos voltam a valer, sem digitar nada;
  - quem digita o PIN nesse intervalo entra normalmente e continua conectado; **Sair** e a troca do PIN feitos nele são acrescentados ao arquivo quando ele volta;
  - um arquivo com erro ou que desapareceu continua exigindo o PIN de todos, como antes.
- **Exceção do túnel restrita a este computador.** Com o PIN de acesso ligado, um domínio fora de `enderecosPermitidos` só é aceito quando o túnel ou proxy está instalado no próprio computador do servidor. Antes, bastava a um aparelho da rede enviar o cabeçalho `X-Forwarded-For` para escapar da conferência do endereço. Túnel em outro computador: inclua o domínio em `enderecosPermitidos`.
- **Acentos no caminho do banco.** Ao escolher, pelo botão *Procurar*, um banco em uma pasta como `Automação`, aparecia "Arquivo não encontrado", porque o caminho chegava ao servidor com os acentos trocados.

### 2.47.0 — 2027-01-01

**Configurações protegidas contra perda e acesso mais seguro pela rede.**

- **`config.json` nunca mais é regravado sem os dados.** Uma falha de leitura, um arquivo vazio ou um JSON com erro era tratado como instalação nova: ao ligar, o servidor regravava o arquivo só com o IP da máquina, o nome da loja, o PIN e o banco se perdiam e o acesso pela rede ficava sem PIN. Agora:
  - só a falta do arquivo e da cópia vale como instalação nova, e toda gravação parte de um conteúdo válido;
  - a gravação é confirmada no disco e conferida antes de o arquivo ser trocado, e a cópia `config.json.bak` é refeita ao ligar e a cada gravação;
  - com o arquivo vazio, com erro ou apagado, as configurações voltam da cópia, e o arquivo com erro fica guardado em `config.json.corrompido`;
  - sem cópia válida, nada é gravado e o acesso pela rede fica suspenso (resposta 503), porque o PIN não pode ser conferido. O computador do servidor continua funcionando, o motivo vai para o log, e o acesso volta em até 15 segundos depois de o arquivo ser corrigido;
  - um arquivo salvo em UTF-16 pelo Bloco de Notas é aceito e convertido para UTF-8.
- **Limite de tentativas do PIN sem contorno.** O limite por aparelho e o somado de todos os aparelhos valem também para envios simultâneos, no PIN de usuário e no de administrador. O endereço para onde a página volta depois do PIN nunca é uma rota da API, e a chave dos aparelhos (`pin-segredo.key`) que não pôde ser lida não é mais substituída.
- **Endereço conferido (religação de DNS).** O servidor só atende pelo IP, pelo nome do computador, por nomes sem ponto ou de rede interna (`.local` e semelhantes), pelo Tailscale e pelos domínios da nova chave `enderecosPermitidos` do `config.json` (aceita `*.exemplo.com`). Por túnel ou proxy com o PIN de acesso ligado, qualquer domínio continua aceito.
- **Comandos não acionáveis por outro site.** `/api/encerrar`, `/api/restart`, `/api/abrir-picker-fdb` e `/api/navigate/...` exigem a prova de que partiram do sistema: o cabeçalho `X-Cliente`, uma página deste servidor ou um programa que não é navegador. Em http pela rede, o navegador não informa a origem, e outro site conseguia acioná-los. A bandeja de uma versão anterior, que continua aberta durante a atualização automática, segue aceita. Digitados no navegador pelo IP, os comandos são recusados; por `localhost`, continuam aceitos.
- **Sessão de administrador por aparelho.** Cada um recebe um código próprio, válido por um ano. **Sair do modo administrador** cancela o código daquele aparelho, mesmo que tenha sido copiado, sem afetar os outros; trocar o PIN cancela todos. Quem já tinha entrado continua conectado e recebe a sessão nova ao abrir uma página (o código antigo é aceito por 60 dias). Os códigos cancelados ficam em `pin-sessoes.json`.
- **Limites por aparelho.** No máximo 40 telas em tempo real por endereço (200 no total) e 10 erros de tela por minuto no log (30 no total), para um aparelho com defeito não prejudicar os outros.
- `/api/info` só informa o nome do computador, o processo, a pasta e o banco a quem pode gerir o servidor.
- Se o banco escolhido não puder ser gravado no `config.json`, o log avisa que será preciso escolhê-lo novamente.

### 2.46.0 — 2026-12-30

- **PIN de administrador** (`pinAdmin`, de 6 a 12 dígitos, diferente do PIN de usuário): o aparelho que entra com ele passa por todos os caminhos antes restritos ao computador do servidor (configurações, banco de dados, atualização automática, ícone, logo, fotos, gestão do servidor e os próprios PINs), inclusive pelo Tailscale e por túnel. Os PINs nunca são devolvidos. Nova rota `/sair-admin`. Sem `pinAdmin`, nada muda.

### 2.45.6 — 2026-12-25

- "Atualizar" e "Gerar por período" no relatório clássico continuam no clássico, mesmo com um painel escolhido como início.

Servidor.

### 2.45.5 — 2026-12-24

- O selo de atualização ganha animação própria de entrada e de saída, e a bolinha verde pulsa discretamente.
- Os avisos passam a aparecer no topo da tela, ao centro.

### 2.45.4 — 2026-12-24

- O selo **auto** / **ao vivo** aparece com animação no canto inferior esquerdo e, após 3 segundos, recolhe-se em uma bolinha verde, sem cobrir os textos.

### 2.45.3 — 2026-12-24

- O selo **auto** / **ao vivo** volta ao canto inferior esquerdo, no fim da barra lateral: aparece com cor forte e, após 3 segundos, fica semitransparente. Em telas sem a barra lateral, fica fixo no mesmo canto; no celular, continua oculto.

### 2.45.2 — 2026-12-23

- O selo **auto** / **ao vivo** passa para o canto do título da tabela no computador e no tablet, sem cobrir as vendas.

### 2.45.1 — 2026-12-23

- O selo de atualização automática usa o balão próprio do sistema, e a página *Selecionar banco* deixa de usar o `title` nativo do navegador.

### 2.45.0 — 2026-12-23

- **PIN de acesso nas Configurações.** Só o computador do servidor define, troca ou remove o PIN (`/api/pin`); vale na hora, sem reiniciar. A seção não aparece nos outros aparelhos, o campo começa sempre vazio e o PIN nunca é devolvido pelo servidor nem escrito no log.
- **Onde pedir** (`pinEscopo`): em todos os aparelhos da rede (como antes) ou só no acesso de fora (Tailscale, proxy ou internet).

### 2.44.0 — 2026-12-18

- **O banco em uso passa a ser o de atividade mais recente.** Antes, o servidor adotava o primeiro arquivo de banco que existisse nos locais conhecidos (e, com o endereço do Firebird salvo, ainda dava preferência ao arquivo local); uma cópia parada (resto de migração, cópia de segurança, instalação antiga) abre e responde, mas com preços, estoque e vendas antigos, sem nenhum erro. Agora, quando há mais de um candidato (o `fdbPath` escolhido pelo usuário e os arquivos existentes), cada um é aberto só para leitura, a data mais recente das vendas é medida pelo catálogo (módulo `escolher-banco.js`) e vale o mais novo, desde que passe da tolerância de 2 dias (`toleranciaFrescorDias`); dentro dela, vale o primeiro. Sem data em nenhum banco, ou com um candidato só, nada muda (o primeiro que abre vale e nada a mais é aberto). O `--fdb` informado na linha de comando nunca é trocado.
- Registra no log a data de cada banco, a coluna medida (`NFCE.DATA`, por exemplo) e a escolha; bancos que não abrem (senha, servidor desligado) entram no log e são pulados, sem testar outros caminhos do mesmo servidor inacessível. Limites: 10 bancos que abrem, 45 s no total mais 30 s extras.
- Rota nova `GET /api/fdb-atividade` (só no computador do servidor): última atividade de cada banco conhecido, o mais recente marcado e um aviso quando o banco em uso está parado; a página *Selecionar banco* mostra a data de cada arquivo.
- Opções novas no `config.json`: `colunaFrescor` (`TABELA.COLUNA`, preferência sobre a descoberta) e `toleranciaFrescorDias` (padrão 2).
- Testes novos em `test/banco.test.js` (11) e o Firebird simulado ganha o catálogo e o MAX da data por arquivo.

### 2.43.0 — 2026-12-17

- **Atualização automática.** O servidor passa a procurar no GitHub uma versão nova do sistema (padrão: uma vez por dia; opções de 1 hora, 6 horas, 12 horas, 1 dia, 3 dias e 7 dias) e, por padrão, a instala sem perguntar na própria pasta de uso e reinicia (a bandeja o inicia de novo). Primeira procura 3 minutos após ligar; depois, uma conferência a cada 15 minutos para ver se o intervalo configurado já passou. O trabalho em si fica no novo `atualizador.js`.
- Rotas novas, só no computador do servidor (recusadas pelo Tailscale, por proxy e por origem externa): `GET /api/atualizacao` (situação), `POST /api/atualizacao/config` (valida o intervalo; grava em `config.json` → `atualizacao`), `POST /api/atualizacao/verificar` ("Procurar agora": instala se a procura e a instalação automáticas estiverem ligadas) e `POST /api/atualizacao/instalar`.
- Pasta de desenvolvimento (com `.git`) nunca instala: só procura. Se o `atualizador.js` não existir na pasta, o servidor funciona normalmente e as rotas respondem 503.
- Os trechos do editor (`relatorio/script/22-atualizacao.js`) são exportados aos painéis em `window.BUSCA.atualizacao`.
- Testes novos em `test/atualizacao.test.js` (9) e `test/paineis.test.js` (1); a variável `FDB_ATU_AGENDADOR=0` desliga o agendador nos testes.

### 2.42.0 — 2026-12-17

- **A compressão gzip não para mais o servidor.** O relatório inteiro (cerca de 1,4 MB sem compressão num dia movimentado) era comprimido de forma síncrona a cada pedido, e cada venda recarrega todas as telas ao mesmo tempo. Agora a compressão é assíncrona e as últimas 8 respostas comprimidas (até 16 MB) ficam em memória, pela soma de verificação do conteúdo. Medido com 750 vendas e 10 pedidos simultâneos de painel: a latência de `/api/db-status` durante a compressão passou de 89,5 ms (mediana), 99,9 ms (p95) e 106 ms (máximo) para 10,5 ms, 21,4 ms e 31 ms.
- **Abrir um painel não lê mais os 22 scripts do disco a cada vez:** o texto dos scripts só é lido quando algum arquivo muda (a verificação continua pela data dos arquivos).
- **Teto de 60 caminhos distintos por aparelho** no resumo de conexões (o restante conta em "(outras)"); antes qualquer caminho pedido virava uma chave que só crescia enquanto o aparelho estivesse ativo.
- Teste novo: pedidos simultâneos recebem a mesma página comprimida e o servidor segue respondendo.

### 2.41.6 — 2026-12-11

- **O tempo real (SSE) volta a funcionar nos navegadores.** Quando o navegador aceitava gzip (todos aceitam), o invólucro de compressão retinha os cabeçalhos e o `flushHeaders()` soltava a resposta de `/api/events` sem `Content-Type`; com `nosniff`, o `EventSource` recusava o fluxo ("MIME type text/plain") e as telas dependiam só da consulta periódica. Agora o fluxo de eventos nunca é comprimido nem retido e o `flushHeaders()` libera os cabeçalhos pendentes. Medido no Chromium: o erro de console sumiu e as mensagens do fluxo chegam em todas as telas.
- **A consulta periódica do relatório clássico não empilha pedidos.** Com rede lenta ou servidor ocupado, `/api/status` (padrão: a cada 100 ms) abria um pedido novo sem esperar o anterior. Agora só abre outro quando o anterior termina ou passam 8 s. O intervalo configurado (`pollInterval`) não mudou.
- Testes novos em `test/acesso.test.js`: cabeçalhos do fluxo de eventos com `Accept-Encoding: gzip` e trava da consulta periódica.

### 2.41.5 — 2026-12-11

- **Segurança: User-Agent hostil não trava mais o servidor.** A expressão regular que descobre o modelo do aparelho Android tinha tempo cúbico: um User-Agent de 6,4 KB (um único pedido de qualquer aparelho da rede, antes mesmo da checagem do PIN) travava o servidor por 82 segundos, e um de 12 KB por mais de 10 minutos. O texto passa a ser limitado a 300 caracteres antes de qualquer expressão regular (também no que fica guardado do aparelho) e a expressão deixou de ter trechos sobrepostos. Teste novo em `test/acesso.test.js`, com quatro User-Agents hostis (limite de 100 ms) e um legítimo.

### 2.41.4 — 2026-12-11

- **Descontos por grupo sem palavras da descrição.** A chave `limitesDesconto` do `config.json` passa a ter só `nome` e `maxPct` por grupo; o campo `termos` deixa de ser lido e, se vier de uma configuração antiga, é descartado ao salvar. O limite de 60 palavras por grupo foi removido.

### 2.41.3 — 2026-12-10

- Textos das páginas próprias do servidor (aviso, detalhe do status e rodapé) passam de 11 px para 12 px, o mínimo do projeto.

### 2.41.2 — 2026-12-10

- A dica do selo de atualização automática passa a ter a acentuação correta ("Auto-atualização ativa").

### 2.41.1 — 2026-12-10

- Os trechos da busca compartilhados com os painéis (`==BUSCA-COMUM==`) passam a ser lidos dos arquivos de `relatorio/script` (o script do relatório saiu do gerador), na mesma ordem em que o gerador os junta. As páginas servidas ficam idênticas às de antes. Se a pasta faltar, o log avisa e os painéis usam a busca simples (antes, o recuo era silencioso).

### 2.41.0 — 2026-12-10

- **Níveis de acesso:** a gestão do servidor (`/api/restart`, `/api/encerrar`, `/api/log`, `/api/dispositivos`, `/api/programas` e `/api/programas/abrir`) fica restrita ao computador do servidor e à rede local. Quem chega pelo Tailscale continua vendo o relatório e o status, mas recebe 403 nessas rotas, com a orientação de como liberar. Antes, qualquer aparelho do Tailscale, inclusive os de pessoas com a máquina compartilhada, podia reiniciar ou encerrar o servidor e ler o log.
- **Nova opção `gestaoViaTailscale`** (`config.json`, padrão `false`): ligada, o Tailscale volta a ter a gestão do servidor, como antes. Lida ao iniciar. A recusa é registrada no log.
- `/api/programas` (a lista de programas e caminhos) passa a exigir o mesmo nível.
- Teste novo com os quatro cenários (Tailscale padrão, Tailscale liberado, rede local e internet), usando a variável de ambiente `RELATORIO_TESTE_IP`, exclusiva dos testes.

### 2.40.1 — 2026-12-10

- **Teto de telas:** no máximo 200 telas conectadas ao mesmo tempo no fluxo em tempo real (`/api/events`); acima disso, resposta 503 com `Retry-After`, e o navegador tenta de novo no intervalo informado.
- Os botões de fechar dos avisos injetados nas páginas passam a usar ícone SVG (antes, o símbolo de texto), e o multiplicador das linhas do log usa "x".
- Mensagens e comentários em linguagem formal ("novamente" no lugar de "de novo").

### 2.40.0 — 2026-12-10

- **Virada de dia:** passa a ser vigiada por uma conferência a cada 30 s (antes, um único temporizador até a meia-noite, que se perdia se o relógio do Windows fosse ajustado ou o computador voltasse de uma suspensão); o reinício dos controles do dia acontece uma só vez.
- **`/api/itens-detalhe`:** no máximo 4 consultas simultâneas, cada uma com conexão própria ao banco; o excedente recebe 429 com `Retry-After: 1` e a vaga é liberada ao terminar, expirar (8 s) ou o navegador desistir.
- **Menos tráfego:** a foto do vendedor e a logo dos painéis passam a levar `ETag`; o navegador que já tem a mesma versão recebe 304, sem corpo.
- Testes novos: teto de consultas e ETag da logo.

### 2.39.1 — 2026-12-10

- O selo "ao vivo" injetado nas páginas fica oculto para leitores de tela (é apenas decorativo).

### 2.39.0 — 2026-12-10

- **Dispositivo do próprio computador:** o servidor passa a reconhecer os endereços atuais das placas de rede da máquina (lidos do sistema, com cache de 15 s), e não só o endereço registrado na inicialização; trocas de IP e do endereço do Tailscale deixam de tratar o próprio computador como outro dispositivo.
- **PIN:** o endereço de retorno após o PIN rejeita caracteres de controle; há um limite global de 60 tentativas erradas por janela (resposta 429), que impede contornar o limite por IP com muitos endereços; ao exceder 1.000 registros, só os 200 mais antigos são descartados (antes, todos).
- **Atualização do dia:** `/atualizar` não apaga o relatório de hoje enquanto ele está sendo gerado ou interrompido.
- **Período:** o intervalo máximo é de 366 dias em `/periodo` (resposta 400 com mensagem) e em `/atualizar` (volta para `/periodo`).
- Testes novos em `test/acesso.test.js` (período acima do limite e retorno com caractere de controle).

### 2.38.0 — 2026-12-10

- **Segurança do ícone:** o campo livre de ícone só aceita arquivo `.png`, `.ico` ou `.jpg` dentro da pasta do sistema, com assinatura de imagem conferida ao gravar e a cada leitura; o `config.json` e qualquer arquivo que não seja imagem são recusados e nunca servidos (antes, apontar o ícone para o `config.json` o entregava a quem abrisse `/favicon.png`, mesmo sem o PIN).
- **Segurança contra outros sites:** requisições que mudam o estado (todo POST e as rotas `/atualizar`, `/api/restart`, `/api/encerrar`, `/api/abrir-picker-fdb` e `/api/navigate/*`) são recusadas com 403 quando o navegador as marca como vindas de outro site (`Sec-Fetch-Site: cross-site`) ou com `Origin` diferente do endereço do servidor.
- **Seletor do `.FDB`:** só o computador do servidor pode abri-lo; o nome e o ícone do sistema passam por variáveis de ambiente do processo, não mais montados dentro do script (nomes com apóstrofo ou aspas tipográficas já quebravam o seletor).
- Todas as respostas levam `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` e `Referrer-Policy: same-origin`.
- Testes de abuso novos em `test/acesso.test.js` (origem externa e ícone malicioso).

### 2.37.2 — 2026-12-10

- O selo "servidor ao vivo" exibido nas páginas passa a usar fonte de 12 px e cores com contraste mínimo de 4,5:1.

### 2.37.1 — 2026-12-09

- O nome do grupo de desconto aceita até 80 caracteres (antes, 40), o mesmo limite da lista de grupos do sistema; nomes longos escolhidos na lista deixavam de casar com os itens.

### 2.37.0 — 2026-12-09

**Limites de desconto por grupo de produto.**

- Nova chave `limitesDesconto` no `config.json`: `{ "padraoPct": número ou vazio, "grupos": [ { "nome": "Rações", "maxPct": 10 } ] }`. O `nome` é um grupo de produto do banco do PDV; `termos` (palavras da descrição do item) é opcional e só serve para banco que não informa o grupo. A chave é lida e gravada por `/api/config` (só pelo computador do servidor) e validada antes de gravar: nome obrigatório e sem repetição, limites de 0 a 100 (até 2 casas), no máximo 40 grupos e 60 palavras por grupo, até 60 caracteres cada. Pedido inválido é recusado inteiro (400, com o motivo) e nada é gravado; `null` limpa a política.
- O código de análise e o editor, que ficam no gerador, passam a ser embutidos nos painéis (`window.BUSCA.descontos`), como a busca e as duplicatas.

### 2.36.0 — 2026-12-04

**Atualizar também no período.**

- `/atualizar?i=AAAA-MM-DD&f=AAAA-MM-DD` descarta só o relatório guardado daquele período e volta para ele, que é gerado novamente com os dados atuais do banco. Sem parâmetros, continua refazendo o relatório de hoje.
- Uma geração do período já em andamento é mantida (os dados dela já são novos), sem disparar outra. Datas inválidas ou fora de ordem levam ao formulário de período.

### 2.35.2 — 2026-12-04

**Nome do banco discreto e `config.json` fora do repositório.**

- Telas, mensagens e comentários citam o banco como `xxx.FDB`; o nome real do arquivo e as pastas de instalação ficam só na lista que procura o banco (`_fdbCandidatos`).
- A página de seleção do banco deixou de mostrar uma lista fixa de pastas de instalação. Agora mostra só os bancos encontrados neste computador, nos mesmos locais da busca automática, e esconde a seção quando não há nenhum. O exemplo do campo passou a ser `C:\Pasta do PDV\xxx.FDB`.
- O `config.json` saiu do repositório: o servidor já funcionava sem ele e o cria no primeiro início. Assim, copiar uma versão nova por cima da pasta não apaga as configurações da loja, e o instalador volta a perguntar o nome da loja numa instalação nova (antes, o `"appName": "Relatorios"` do arquivo de fábrica fazia a pergunta ser pulada).

### 2.35.1 — 2026-12-04

**Correções de segurança e compatibilidade (revisão do PR anterior).**

- O cookie do PIN de acesso era assinado com uma chave previsível (o caminho da pasta). Com um PIN de 4 dígitos, dava para calcular os cookies de todos os PINs e testá-los direto nas rotas, sem passar pelo limite de tentativas da página `/entrar`. Agora a chave são 32 bytes aleatórios guardados em `pin-segredo.key` (criado na primeira vez, fora do git). Os aparelhos continuam reconhecidos depois de reiniciar; apagar o arquivo pede o PIN novamente em todos. Quem já tinha digitado o PIN precisa digitá-lo mais uma vez.
- A compressão passa a respeitar os pesos do `Accept-Encoding`: `gzip;q=0` recusa o gzip, e o curinga `*` vale quando não há `gzip` na lista.

### 2.35.0 — 2026-12-04

**PIN de acesso opcional.** Com `pinAcesso` preenchido no `config.json` (de 4 a 12 dígitos), cada celular ou computador da rede digita o PIN uma vez, na página `/entrar`, e passa a ser reconhecido por um cookie protegido (`HttpOnly`, válido por um ano ou até o PIN mudar). O computador do servidor nunca pede o PIN, para a bandeja e os scripts continuarem funcionando; um pedido que chega por túnel ou proxy conta como rede. Depois de 10 tentativas erradas, o IP fica bloqueado por 10 minutos. Um PIN preenchido de forma inválida bloqueia o acesso pela rede e a página explica o motivo, em vez de deixar o sistema aberto. Sem `pinAcesso`, nada muda.

**Menos dados e menos bateria no celular.**

- Respostas de texto (HTML, JSON, JavaScript, CSS e SVG) com 1 KB ou mais saem compactadas com gzip quando o navegador aceita. Num painel de teste, a página passou de 271 KB para 81 KB. Respostas em fluxo (SSE), imagens e respostas pequenas seguem como antes.
- Com a aba oculta (celular com a tela apagada, outra aba aberta), o relatório clássico consulta o servidor no máximo a cada 5 segundos. Visível, o ritmo continua o do `pollInterval`.

**Correção.** Com o driver `node-firebird` 0.x, a transação de leitura era montada só com o isolamento (`[15, 17]`), sem o byte de versão nem o modo somente leitura, e o Firebird a recusava. Agora vai completa: versão, somente leitura, sem espera, READ COMMITTED e rec_version. Os drivers 1.x e 2.x já recebiam a transação certa e não mudam.

### 2.34.0 — 2026-11-18

**Ferramentas do relatório clássico para os painéis.** A busca compartilhada com os painéis (`window.BUSCA`) passa a incluir as cópias (`copia`), os coringas da busca (`ajuda`), as duplicatas com as escolhas salvas (`duplicatas`) e a conferência da tela do auto-teste (`autoteste`), com o mesmo código do relatório clássico.

### 2.33.0 — 2026-11-18

**Formato dos proibidos para os painéis.** A busca compartilhada com os painéis (`window.BUSCA`) passa a incluir o mesmo formato da lista de proibidos do relatório clássico (`formatar`) e o limite de termos (`maxProibidos`), usados pela janela de configurações dos painéis.

### 2.32.0 — 2026-11-17

**Versão do servidor para os painéis.** A página de cada painel recebe a versão do servidor (`FDB_TEMAS.srv`). Assim o painel sabe quando o servidor em execução ainda é o anterior e avisa que é preciso reiniciá-lo para usar uma função nova.

### 2.31.0 — 2026-11-17

**Fotos dos vendedores e ajustes na página de configurações.**

- **Fotos dos vendedores** (usadas pelos painéis):
  - ficam na pasta `fotos-vendedores`, com um índice por nome do vendedor (sem acentos e em maiúsculas);
  - rotas: `GET /api/fotos-vendedores` (lista), `GET /foto-vendedor/<id>.jpg` (a foto), `POST /api/foto-vendedor?nome=...` (JPEG ou PNG, até 1 MB) e `POST /api/remover-foto-vendedor?nome=...`;
  - a troca e a remoção funcionam só no computador do servidor, como o logo; as telas abertas recebem o aviso e atualizam as fotos.
- **Página de configurações:** os campos lado a lado ficam alinhados mesmo quando um rótulo ocupa duas linhas, e os campos numéricos não mostram mais as setas do navegador (apareciam só em um deles). O texto do nome do sistema cita também o cabeçalho dos painéis.

### 2.30.0 — 2026-11-17

**Falha do gerador não derruba a tela.**

- **Problema (visto numa instalação em pasta de rede):** por cerca de 30 segundos, o Node não conseguiu ler o `gerar-relatorio-html.js` na pasta de rede ("Cannot find module"). Cada falha trocava o relatório guardado pela mensagem de erro, então as telas que recarregavam mostravam "Erro ao gerar o relatório". A mensagem ainda dizia "Verifique se o Firebird está rodando", embora o banco estivesse normal. O log recebeu 24 cópias do mesmo erro.
- **Agora:**
  - no relatório de hoje, a tela continua com os **últimos dados bons** e o servidor tenta novamente após 2, 5, 10, 20 e depois a cada 30 segundos, além das gerações pedidas pelas vendas novas;
  - quando o problema é a pasta do sistema, o log diz exatamente isso ("Não foi possível ler o gerador… a pasta pode estar momentaneamente inacessível"), sem culpar o banco;
  - o erro completo do Node aparece só na primeira falha da sequência; depois, uma linha a cada 10 falhas;
  - quando volta a funcionar, o log registra "Geração do relatório voltou a funcionar depois de N falhas".
- Sem relatório bom guardado (primeira geração do dia ou relatório de período), a página de erro continua aparecendo, agora com a mensagem correta.

### 2.29.0 — 2026-11-17

**Ícones em SVG.** O selo de recarga (auto ou ao vivo) e o aviso "Há vendas novas", injetados no relatório clássico, passam a usar ícones SVG no lugar dos símbolos de texto. O aviso de correção de horário perdeu o emoji do relógio.

### 2.28.0 — 2026-11-16

**Logo próprio dos painéis, sem alterar o ícone do sistema.**

- Novo arquivo `logo-painel.png`, separado do `favicon.png`. O ícone do sistema (aba do navegador, relatório clássico e bandeja) nunca é alterado pela troca do logo.
- `GET /logo-painel.png`: o logo próprio; sem ele, o `favicon.png`; sem nenhum dos dois, 404 (o painel mostra "FDB"). Sem cache longo: a troca aparece no próximo carregamento.
- `POST /api/upload-logo`: grava o logo (PNG, ICO ou JPEG, até 2 MB, gravação atômica). `POST /api/remover-logo`: volta a usar o ícone do sistema. As duas rotas funcionam só no computador do servidor, como o envio do ícone.

### 2.27.0 — 2026-11-13

**Painéis de tela única com a busca, os proibidos e o nome da loja do relatório clássico.**

- **Mesma busca do relatório clássico:** o servidor copia do `gerar-relatorio-html.js` os trechos marcados com `==BUSCA-COMUM==` (busca, sintaxe e proibidos) e os entrega aos painéis como `window.BUSCA`. Fonte única: não há cópia do código no projeto, e qualquer melhoria na busca do clássico vale também nos painéis. Sem os marcadores, o painel usa a busca simples.
- **Preferências do aparelho:** a página do painel recebe as mesmas preferências do aparelho que o relatório clássico (proibidos e duração dos avisos).
- **Nome da loja:** o `appName` do `config.json` aparece no título da aba e no cabeçalho de cada painel, com os caracteres especiais escapados. Sem nome declarado, aparece "Central de Relatórios FDB".
- **Duração dos avisos:** o `toastDuration` do `config.json` também vale nos painéis.

### 2.26.1 — 2026-11-13

**Novo nome do projeto: Central de Relatórios FDB.** O rodapé da página de configurações passa a mostrar "Central de Relatórios FDB — criado e mantido por Ruda Gabriel". Nenhuma outra mudança.

### 2.26.0 — 2026-11-13

**Painéis de tela única: nova categoria de temas (`/painel/<id>/`).**

As demos de layout viraram parte do sistema. Cada painel é montado pelo servidor a partir da pasta `paineis` do projeto:

- `/painel/<id>/` entrega o painel pronto (estilos e scripts embutidos), só para os ids listados em `paineis/temas.json`. Nada fora dessa lista ou fora da pasta é entregue.
- O painel lê o relatório de hoje (`/`) ou o do período (`/periodo?i=&f=`, quando a página traz `?i=` e `?f=`), sempre somente leitura, e atualiza ao vivo (`/api/events`).
- `/painel/` (sem id) abre o painel escolhido neste navegador, ou o padrão. `/painel/<id>` sem a barra final leva para `/painel/<id>/` e mantém o período.
- `/api/temas` passa a listar as duas categorias: os 7 temas clássicos, como antes, e os painéis, cada um com o campo `categoria` (`classico` ou `painel`). `/api/navigate/tema/<id>` (e o `api.ps1 tema`) aceita também um painel.
- As rotas provisórias `/demos` e `/demos/...` passam a levar para `/painel/` (301), e a pasta `demos` deixa de ser usada.
- Sem a pasta `paineis`, a página explica o que fazer, e `/api/temas` lista só os temas clássicos.

Testes novos: rotas dos painéis, catálogo completo e prévias dos temas clássicos iguais às cores do gerador (33 testes).

### 2.25.0 — 2026-11-13

**Demos de layout com os dados reais (`/demos/`).**

Nova rota para testar propostas de layout com as vendas reais do dia. Ela entrega **somente** os arquivos da pasta `demos` do sistema (estáticos, somente leitura) e segue estas regras:

- Só entrega extensões permitidas: html, js, css, json, imagens e fontes.
- Não sai da pasta: `..`, barras codificadas, caminhos absolutos e caracteres nulos são recusados com 400.
- Arquivos maiores que 8 MB não são entregues.
- `/demos` leva para `/demos/`, e a pasta de uma demo sem a barra no fim leva para a pasta.
- Sem a pasta `demos`, mostra uma página explicando onde colocá-la.

As demos leem o relatório de hoje (`/`) e recebem as atualizações ao vivo (`/api/events`), como o relatório. Não há nenhuma rota nova que leia o banco. Teste novo (31 testes).

### 2.24.5 — 2026-11-12

**Mensagens do log em linguagem formal.** "procurando de novo e tentando outra vez" passou a ser "nova busca e nova tentativa", e "até alguém salvar de novo" passou a ser "até que as preferências sejam salvas novamente". Nenhuma mudança de comportamento.

### 2.24.4 — 2026-11-12

**QR code do IP do Tailscale.** `/qr.svg?externo=ip` gera o QR do IP do Tailscale (`externo=1` continua gerando o do nome). Usado pelos cartões da aba *Fora da loja* do relatório 3.31.0.

### 2.24.3 — 2026-11-12

**Projeto autônomo e neutro; créditos do autor explícitos.**

Saíram as menções a outros projetos e ao fabricante do PDV (o sistema de origem passa a ser chamado de "PDV"). Ficaram só o nome do arquivo do banco (`xxx.FDB`) e as pastas de instalação, necessários para achar o banco sozinho. A página `/config` mostra no rodapé "Relatórios FDB — criado e mantido por Ruda Gabriel". Nenhuma mudança de comportamento.


### 2.24.2 — 2026-11-05

**Tela piscando (recarregando sem parar) em aparelho com o relógio atrasado.**

Para saber se havia dados novos, a página comparava o horário da última mudança (relógio do **servidor**) com o horário em que foi carregada (relógio do **aparelho**). Num celular com o relógio alguns segundos atrasado, toda mudança recente parecia "mais nova" que a página. Ela recarregava a cada consulta até a diferença passar: depois de "Servidor reiniciando..." ou de cada venda, a tela piscava por ~15 s. Reproduzido com o relógio 15 s atrasado: **uma venda nova causava 64 recargas; agora causa 1**.

O `/api/status` passou a informar o horário do servidor (`agora`), e a página mede a diferença entre os relógios e compara tudo no relógio do servidor. Teste novo cobre o caso (30 testes).

Também: o aviso enviado às telas (bandeja/`api.ps1`) e os avisos de correção de horário ganharam a barra de tempo restante.


### 2.24.1 — 2026-11-05

**Textos mais formais e com acentuação correta.**

A página de configurações (`/config`) estava inteira sem acentos ("Configuracoes", "Duracao do toast"). Ela foi revisada junto com o seletor de período, as páginas de carregamento e de erro, os avisos de queda do servidor e as mensagens de erro da API, em linguagem formal. Os rótulos ficaram mais claros: "Intervalo de verificação" no lugar de "Intervalo de polling" e "Duração dos avisos" no lugar de "Duração do toast". Nenhuma mudança de comportamento.


### 2.24.0 — 2026-11-04 12:00

**Estabilidade do gerador e comandos da bandeja.**

- **"Erro ao gerar relatório — Falha ao iniciar node: spawn ...\\node.exe ENOENT".** O gerador era sempre aberto pelo mesmo caminho do `node.exe` que iniciou o servidor. Se o Node.js fosse atualizado ou reinstalado com o servidor ligado, esse caminho deixava de existir e todo relatório falhava até reiniciar.
  - Agora o servidor confere o caminho e, se ele sumiu, procura o Node nas pastas de instalação e no PATH (só no disco do sistema). Depois **tenta novamente sozinho**, e a tela continua em "gerando...".
  - Se mesmo assim não achar, a mensagem diz o que fazer: reiniciar pela bandeja ou rodar o instalador.
- **Comandos da bandeja em telas sem o modal.** Em telas como a página de período antiga ou a de carregamento, "Editar configurações" e "Gerar por período" eram ignorados em silêncio. Agora levam para `/config` ou para `/#periodo`, e o relatório abre a janela sozinho ao chegar com `#periodo` ou `#config`. A tela de carregamento também obedece a "navegar" e "configurações".
- **`/config` volta para a tela de origem** (`?voltar=`), com o botão "Voltar para a tela anterior". Só aceita caminhos deste servidor: nunca outro site (`//`, `\\`, esquema), espaços, aspas ou a própria `/config`.
- Mais threads de E/S para o Node (`UV_THREADPOOL_SIZE=16`): uma leitura de arquivo ou DNS lenta não segura o resto.
- Teste novo para o "Voltar" (29 testes).

### 2.23.1 — 2026-10-30 01:00

**"Recarregar relatório ao detectar mudanças" ligado agora recarrega de verdade.**

- Com a opção **ligada**, a recarga automática a cada venda é como um F5: busca, filtro de tipo e de vendedor, rolagem e janelas abertas são limpos (`__antesRecarga({limpar:true})`). Antes, a busca, os filtros e a rolagem voltavam como estavam, e a opção parecia não fazer efeito.
- A recarga **forçada** continua mantendo o estado: quando o servidor volta depois de uma queda e no botão "Atualizar" do aviso.
- Com a opção **desligada**, nada muda: a venda entra sem recarregar e tudo fica como está.

### 2.23.0 — 2026-10-29 12:00

**Fora da loja pelo nome do Tailscale (MagicDNS).**

- O endereço "fora da loja" (QR code, `/qr`, `/api/qr`) passa a usar o **nome** desta máquina no Tailscale, ex.: `http://pc-loja.tailxxxx.ts.net:7734/`, no lugar do IP `100.x.y.z`.
  - **O nome é fixo.** Ele é formado pelo nome da máquina mais o nome da rede (tailnet) e só muda se alguém renomear um dos dois no painel do Tailscale, ou se a máquina for removida e adicionada novamente.
  - O IP continua aceito e aparece como alternativa.
- **Como o nome é descoberto:**
  - `tailscale status --json` (campo `Self.DNSName`), procurando o programa no PATH e na pasta padrão de instalação;
  - se falhar, DNS reverso no resolvedor do Tailscale (`100.100.100.100`);
  - sem MagicDNS ou sem Tailscale, continua o IP.
  - Só leitura: nada é alterado no Tailscale.
  - Fica em cache por 10 min (1 min em caso de falha) e nunca segura um pedido por mais de 6 s.
  - Na partida, o log registra o endereço (`[REDE] Tailscale: endereço fora da loja ...`).
- `/api/qr` ganhou os campos `externoNome` e `externoIP`; `externo` agora é o endereço com o nome, quando houver.
- **Preferências mantidas ao trocar do IP para o nome:** para o navegador, nome e IP são sites diferentes, então o cookie do aparelho não vai junto. Um aparelho do Tailscale (IP fixo e único) que chega sem cookie recebe de volta o mesmo identificador e continua com apelido e preferências.

### 2.22.0 — 2026-10-28 22:00

**Recarga desligada: a venda nova entra do mesmo jeito.**

- Com "Recarregar relatório ao detectar mudanças" desligado, a venda nova não fica mais só no aviso "Há vendas novas". A página troca os dados no lugar (`window.__atualizarSemRecarregar`, do gerador 3.26.0+), sem recarregar. O aviso continua só como reserva, se essa troca falhar ou com um gerador antigo.
- O selo do canto mostra "↻ ao vivo" (desligado) ou "↻ auto" (ligado).

### 2.21.0 — 2026-10-28 21:00

**Apelido do aparelho.**

- Cada aparelho pode ganhar um apelido (ex.: "Celular do Caixa 1"). Ele é guardado em `preferencias-aparelhos.json`, no campo `apelido`, com até 40 caracteres e sem caracteres de controle, aspas ou `< >`. O nome real descoberto na rede (Bonjour/NetBIOS/DNS) não muda.
- O apelido aparece no log (`"Celular do Caixa 1" — iphone-xr (100.103.59.92)`), em `/api/config` (`aparelho.apelido`) e em `/api/dispositivos` (`apelido`).
- O próprio aparelho define o apelido em "Minhas preferências", e o computador do servidor pode definir ao editar o aparelho (`apelido` no POST de `/api/config`; vazio tira o apelido).
- "Voltar ao padrão do servidor" e "Aplicar a todos os aparelhos" mantêm o apelido, porque ele não é preferência do relatório.

### 2.20.0 — 2026-10-28 18:00

**Acesso de qualquer lugar (Tailscale) e recarga automática opcional.**

- **Fora da loja com o Tailscale.** O Tailscale cria uma rede privada e criptografada entre a máquina da loja e o celular (cada um com o app, na mesma conta), sem abrir porta no roteador e sem expor nada à internet.
  - Os endereços dele (`100.64.0.0/10` e `fd7a:115c:a1e0::/48`) passam a valer como rede local.
  - O IP do Tailscale desta máquina conta como o próprio computador do servidor.
  - O IP do Tailscale nunca vira o "IP da loja" (`maquinaIP`) nem entra na busca do banco pela rede.
- `/qr` ganhou a seção **"Fora da loja"**: mostra o QR code do endereço do Tailscale, ou o passo a passo para ativar. `/api/qr` traz o campo `externo`, e `/qr.svg?externo=1` gera a imagem.
- **Segurança com túnel ou proxy** (cloudflared, ngrok, proxy reverso nesta máquina): um pedido com `X-Forwarded-For`, `Forwarded`, `CF-Connecting-IP`, `X-Real-IP` ou `True-Client-IP` chega de `127.0.0.1`, mas vem da internet. Ele nunca é tratado como o computador do servidor nem como rede local. Antes, ganharia acesso total.
- **Correção na página `/config`:** ela exigia intervalo mínimo de 200 ms, mas o servidor aceita a partir de 100 ms e a própria página diz "De 100 ms". Salvar 100 dava "Intervalo mínimo é 200 ms". Agora usa os mesmos limites do servidor (100 a 60000).
- **Recarga automática respeita o aparelho.** Com a opção desligada (gerador 3.23.0+), a página não recarrega sozinha. Aparece o aviso fixo "Há vendas novas" com o botão **Atualizar** (e × para ocultar). O selo vira "manual".
  - Religar a opção com venda pendente atualiza na hora.
  - A volta do servidor depois de uma queda continua recarregando sempre.

### 2.19.1 — 2026-10-24 02:30

**Lista padrão do servidor para importar.**

- `/api/proibidos-servidor`: devolve os termos proibidos do padrão do servidor (`config.json`), para um aparelho importar para a lista dele.

### 2.19.0 — 2026-10-24 01:30

**Preferências por aparelho.**

- Cada aparelho da rede (celular, outro computador) tem as **suas** preferências: duração dos avisos, termos proibidos e teclas de atalho. Quando um muda, os outros não são afetados. Aparelho sem preferência própria segue o padrão do servidor.
- Guardadas em `preferencias-aparelhos.json` na pasta do sistema (nunca no banco; o arquivo não é versionado). O aparelho é reconhecido por um cookie próprio (`fdb_ap`, só um identificador aleatório); quem não guarda cookie (ex.: `api.ps1`), pelo IP.
- Só o **computador do servidor** (onde estão o launcher e o `servidor-relatorio.js`) muda o padrão de todos e as configurações do sistema (nome, intervalo, linhas do log, janela de correção, ícone) e troca o banco. De outro aparelho, esses campos são ignorados (e o ícone e o banco respondem 403).
- O computador do servidor edita ou restaura as preferências de qualquer aparelho (`/api/config?aparelho=<chave>`, `{restaurar:true}`) e pode aplicar o padrão a todos (`aplicarTodos`). As telas do aparelho afetado recebem um aviso `prefs` pelo SSE e atualizam na hora.
- A página de cada aparelho já vem com as preferências dele (`window.__APARELHO__`), sem mostrar o padrão antes. `/api/proibidos` e a nova `/api/preferencias` respondem por aparelho. `/api/dispositivos` (só para o computador do servidor) traz a chave e as preferências próprias de cada um.
- "Editar configurações" (bandeja/`api.ps1`) abre o modal só nas telas do computador do servidor — antes abria também nos celulares.
- Todos os registros vão para o log na categoria `[CONFIG]`, dizendo qual aparelho mudou o quê.

### 2.18.0 — 2026-10-23 22:00

**QR code para abrir no celular.**

- Gerador de QR code próprio, sem biblioteca e sem internet (modo byte UTF-8, correção nível M, versões 1 a 10, máscara pela menor penalidade — conferido módulo a módulo com uma biblioteca de referência e lido por um leitor de verdade).
- `/qr`: página com o QR code grande, o endereço e "Copiar endereço" — para mostrar na tela e escanear com o celular. `/qr.svg`: só a imagem. `/api/qr`: o endereço em texto.
- O endereço é sempre o IP desta máquina na rede (`http://IP:porta/`), nunca `localhost` — o celular precisa estar no mesmo Wi-Fi.

### 2.17.0 — 2026-10-23 16:30

**Dispositivos conectados no log; recarregamento sem piscar.**

- Nova categoria de log `[CONEXAO]`: cada celular ou computador da rede que abre o relatório aparece com tipo, modelo, sistema e navegador, IP e o **nome do aparelho**. O navegador não envia o nome de "Ajustes → Geral → Sobre"; o servidor pergunta ao próprio aparelho pela rede — Bonjour/mDNS (iPhone, iPad, Mac e muitos Android; no iPhone o nome local vem do nome em "Sobre", ex.: "iPhone do Caixa" → `iPhone-do-Caixa`), NetBIOS (computadores Windows) e, como reserva, o DNS do roteador. Busca em paralelo, até ~1,6 s, com cache de 10 min.
- Cada rota acessada pelo aparelho (página e `/api`) vira uma linha com método, rota, resultado e tempo (`[API]` para `/api`). As chamadas automáticas (status, pronto, events, db-status, hora-usuario) não geram uma linha cada: entram num resumo a cada 10 min. Telas em tempo real (SSE) abertas/fechadas são registradas; fechar e reabrir em até 8 s (o recarregamento automático a cada venda) só conta no resumo. Sem atividade por 3 min e sem tela aberta: "Dispositivo saiu", com tempo conectado e rotas. A própria máquina do servidor fica de fora; o `api.ps1` aparece com o nome do computador que ele envia.
- `/api/dispositivos` (só rede local): aparelhos com o relatório aberto agora.
- O recarregamento automático chama `window.__antesRecarga` (gerador 3.19.0+) antes de recarregar: a tela volta no mesmo ponto e com os mesmos filtros, sem piscar.
- Nada disso lê ou grava no banco.

### 2.16.0 — 2026-10-22 16:00

**Controle remoto pelo api.ps1.**

- `/api/temas` e `/api/navigate/tema/ID`: troca o tema das telas abertas (SSE "tema"; a página aplica e salva, como a escolha no menu). Lista lida do próprio gerador.
- `/api/navigate/aviso` (POST `{msg, segundos}`): aviso em destaque em todas as telas.
- `/api/navigate/recarregar`: recarrega todas as telas abertas.
- `/api/info`: versões, máquina, banco, memória, tempo ligado e abas conectadas.
- `/api/log?linhas=N&filtro=texto`: últimas linhas do relatorio.log (só rede local).
- `/api/programas` e `/api/programas/abrir` (POST `{nome}`): abre na máquina do servidor um programa da lista `programas` do config.json LOCAL (+ "Pasta do sistema" e "Log do servidor"). Pela rede só se escolhe um nome — nunca caminho ou comando livre — e a lista não pode ser alterada pela API. Só rede local.

### 2.15.6 — 2026-10-16 19:30

**Acentos dos itens no modal de detalhes.**

- /api/itens-detalhe lê a DESCRICAO do ALTERACA como bytes (CHARACTER SET OCTETS) e decodifica no Node: UTF-8 válido como está, senão Windows-1252. Coluna sem charset (NONE) com acento chegava com o caractere U+FFFD. Firebird que recusar a conversão: a consulta é refeita do jeito antigo.

### 2.15.5 — 2026-10-07 23:00

**Correções da varredura de bugs.**

- pollStatus (reserva) comparava vendas+pagamentos (400) com o total da geração, que conta só vendas (201): ao ligar dava sempre "Dados alterados: vendas 400 > 201 → regerando", e gravava a soma no status que a tela compara (recarga à toa). Agora tem linha de base própria e não grava qt/total; regenera pelo mesmo caminho do fast-poll (sem apagar a geração em curso). A 1ª linha de base do fast-poll gera uma vez em silêncio — cobre a venda feita entre a 1ª geração e ela.
- Fast-poll: watchdog e callbacks de um ciclo anterior (troca de banco, reconexão) não derrubam mais a conexão nova; a parte complementar (sem índice) tem prazo maior que 2 s e conta para "saudável".
- Parar o polling descarta a venda pendente; ciclo do pollStatus de um banco anterior não grava nada.
- Somente leitura: se a versão do node-firebird não puder ser lida, a transação continua readOnly (antes caía na forma de lista, que no driver 1.x/2.x vira transação de ESCRITA com espera).
- Log: stack de várias linhas — cada linha física leva data, hora e categoria; data e hora do mesmo instante; poda ao ligar; erros da tela limitados a 30/min.
- pollInterval 100–60000 ms e maxLogLines 100–100000 (sem teto, um valor enorme virava setInterval de 1 ms ou log sem limite); GET /api/config devolve os valores efetivos.
- /periodo: no máximo 3 períodos gerando ao mesmo tempo.
- Cache de hora só é regravado na saída se havia gravação pendente.

### 2.15.4 — 2026-10-07 22:00

**Log categorizado e cache de hora sem sobrescrever.**

- Toda linha do relatorio.log leva a categoria logo após o horário: [VENDAS], [FASTPOLL], [BANCO], [GERADOR], [SERVIDOR], [API], [NAVEGADOR], [CONFIG], [REDE], [DEBUG], [SISTEMA] — além de [TRAY], [INSTALL] e [REMOVER], que já existiam. Etiquetas antigas no meio da mensagem ([BROWSER-ERROR], [FDB Manual]...) viraram categoria. console.error/warn e exceções não tratadas também ganham horário e categoria. A leitura das mensagens únicas do dia aceita os dois formatos.
- hora-fixada-cache.json: o disco prevalece sobre a cópia em memória do servidor (lida no boot) — senão um reinício apagaria a "situacao" (cancelada/convertida) que o gerador v3.8.0 grava.

### 2.15.3 — 2026-10-07 21:00

**Um refresh também na exclusão e na conversão em NFC-e.**

- Log da loja: venda excluída ainda dava 2 refresh (a venda sai, depois o pagamento) e gerencial convertido em NFC-e dava 3 (some do gerencial e fica "aguardando autorização", vira NFC-e, muda o pagamento). A espera passou a valer para QUALQUER mudança de quantidade (entrou ou saiu: espera o pagamento, até 1,5 s) e para NFC-e aguardando autorização (espera a autorização, até 8 s); a outra parte é sempre lida uma vez antes de gerar. Uma geração por movimento.

### 2.15.2 — 2026-10-07 20:00

**Um refresh por venda (não dois).**

- O caixa grava a venda (NFCE) e o pagamento (PAGAMENT) em transações separadas. A parte rápida via a venda e gerava; a complementar via o pagamento ~1 s depois e gerava novamente: DOIS refresh por venda (log da loja: "Gerencial: vendas 36 → 37" e, 1 s depois, "Pagamentos: 38 → 39", cada um com "→ regerando"). Agora a mudança da parte rápida fica pendente: a complementar roda na hora e, se é venda nova, é relida até o pagamento aparecer (no máximo 1,5 s); então UMA geração com tudo, e uma linha só no log. Outras mudanças esperam uma leitura.

### 2.15.1 — 2026-10-07 19:00

**/api/status com a contagem por tipo desde o início.**

- g/nfc/nf (Gerencial, NFC-e, NF-e) ficavam -1 até a 1ª conferência do pollStatus — com o fast-poll completo saudável, até 10 s depois de ligar. Agora o fast-poll também preenche (mesma regra: sem canceladas, total > 0), a cada leitura da NFCE.

### 2.15.0 — 2026-10-07 18:00

**Fast-poll dividido pelos ÍNDICES do banco.**

- A sondagem lê no catálogo (só leitura, mesma conexão, em sequência) quais colunas de data têm índice: NFCE.DATA, PAGAMENT.DATA e VENDAS.SAIDAD/EMISSAO. Tabelas COM índice vão para a consulta rápida (no máximo 1/4 do tempo do banco); SEM índice, para a complementar (1/12, entre 250 ms e 30 s) — juntas, o mesmo teto de 1/3. Se todas têm índice (ou nenhuma tem) não há o que separar: consulta única, como antes. Na loja (índice só em NFCE.DATA), reproduzido num Firebird 3 com 300 mil vendas: venda nova detectada em ~327 ms em vez de ~730 ms; troca de forma de pagamento em ~780 ms.
- Log mostra as tabelas e o ritmo de cada parte; o aviso de índices sai da própria sondagem (sem a conexão extra de antes).
- pollStatus (reserva) a cada 10 s enquanto o fast-poll completo está saudável — ele também percorre tabelas sem índice.
- Corrigido: consulta medida em 0 ms era tratada como "não medida" e o tempo nunca aparecia no log.

### 2.14.0 — 2026-10-07 16:30

**Somente leitura, detecção mais rápida e segura.**

- SOMENTE LEITURA: o sistema nunca mais escreve no banco. Removidos os UPDATE de correção de horário (nfce/pagament/gerencial); duas travas em toda conexão (_somenteLeitura): só SELECT/WITH sai para o banco e toda transação é read-only (isc_tpb_read, sem espera) — o Firebird recusa escrita. O node-firebird abria transação de ESCRITA por padrão. Verificado no MON$TRANSACTIONS de um Firebird 3: 100% read-only.
- Correção de horário só na TELA, decidida pelo gerador e guardada no hora-fixada-cache.json; linha de base (--linha-de-base) ao ligar, reconectar e trocar de banco; correções avisadas no log e na tela. Sem as correções próprias, o pollStatus abre 2 a 3 conexões a menos por segundo.
- Detecção (COMMIT → aviso no navegador ~314 → ~140 ms): conclusão antecipada pelo aviso "@@RELATORIO_PRONTO@@"; gerador pré-aquecido; fast-poll ADAPTATIVO (a partir de 15 ms, no máximo 1/3 do tempo do banco; medido com 300 mil vendas: ~45 ms com índice, ~3 s sem); pollStatus 2 → 1 s com a mesma folga e sem regerar em dobro; polling de reserva do navegador 200 → 100 ms.
- Rajada de vendas: a geração em curso não é mais cancelada — termina, atualiza a tela, e uma nova começa em seguida (antes, com vendas a cada < ~150 ms, a tela só atualizava quando o movimento parava).
- Índices: confere no catálogo (só leitura, conexão própria) se NFCE.DATA, PAGAMENT.DATA e VENDAS.SAIDAD têm índice e registra no log "Índices: ... ok" ou "AVISO índices: sem índice em ...". Tempo da consulta do fast-poll sempre registrado na 1ª medição.

### 2.13.0 — 2026-10-07 14:30

**Detecção e atualização no menor tempo possível.**

Medido num Firebird 3 local (COMMIT no banco → aviso SSE no navegador): ~314 ms → ~140 ms.
- Conclusão antecipada: o gerador avisa "@@RELATORIO_PRONTO@@" assim que grava o HTML; o servidor avisa o navegador nesse instante, sem esperar o fechamento das conexões do filho com o Firebird (~100 ms).
- Gerador pré-aquecido: um processo reserva fica com o Node e o node-firebird carregados (~45 ms) e recebe a ordem pela entrada padrão; só então carrega o gerador, que lê config/data/hora na hora. Reposto a cada uso, descartado ao encerrar; qualquer problema → spawn normal.
- Fast-poll ADAPTATIVO: a partir de 15 ms, mas o próximo ciclo só começa após 3× o tempo médio da consulta — nunca ocupa mais de ~1/3 do tempo do Firebird (o mesmo banco do caixa). Medido com 300 mil vendas: ~45 ms com índice em DATA; sem índice a consulta leva ~1 s e o ciclo vai a 3 s, com aviso no log (antes, a 50 ms fixos, consultava sem parar).
- pollStatus: 2 s → 1 s, com a mesma folga de 1/3; não regera novamente o que o fast-poll completo já regerou (antes: geração e recarga de tela em dobro a cada venda).
- Polling de reserva do navegador: padrão 200 → 100 ms (mínimo 100).

### 2.12.0 — 2026-10-07 11:00

**Fast-poll com detecção completa por tipo.**

A consulta antiga somava tudo (gerencial + NFC-e + NF-e + pagamentos) em uma quantidade e um total, e era cega para mudanças que se compensam.
- Quantidade, total e ASSINATURA (soma de MOD(HASH(...))) por tipo: Gerencial (99), NFC-e (65), NF-e (55) e outros; canceladas; NFC-e aguardando autorização; vendas sem vendedor.
- Pagamentos: quantidade, total, assinatura de pedido|caixa|forma|valor de todas as linhas do dia (troca Dinheiro → PIX agora é detectada).
- NF-e da tabela VENDAS (antes fora do fast-poll): quantidade, total, assinatura e canceladas.
- Detecta: venda que muda de tipo com o mesmo valor, troca de vendedor, valores que sobem numa venda e descem em outra, troca de forma de pagamento. Log por tipo com sentido e diferença (↑/↓).
- Uma varredura por tabela (antes 3 a 4 na NFCE e 2 na PAGAMENT); 6 ms num Firebird 3 de teste.
- HORA fora da assinatura: a correção de horário do próprio servidor não dispara regeneração extra.
- Montada a partir das colunas reais (sondadas uma vez por banco, com timeout) e testada ao conectar. Banco que não aceita a consulta (sem HASH, coluna diferente) fica no modo básico; se ela passar a falhar depois, o servidor testa a básica na mesma conexão e, se esta funciona, muda para o modo básico em vez de entrar em laço de reconexão.

### 2.11.0 — 2026-10-05 22:30

**Encerramento com mensagem clara.**

Antes, ao encerrar (tray, Ctrl+C, /api/restart, queda), nada avisava: o log não registrava e o relatório aberto ficava parado na tela como se estivesse funcionando.
- Encerramento único (_encerrarServidor): registra "=== Servidor encerrado: motivo ===" no relatorio.log, avisa as abas abertas por SSE, mata os subprocessos e sai. Usado por Ctrl+C/SIGTERM/SIGBREAK/SIGHUP, /api/restart e pela nova rota /api/encerrar (chamada pelo tray).
- Saídas fora desse caminho registram "Servidor finalizado (código N)".
- Relatório aberto: faixa fixa no topo "Servidor de relatórios encerrado" / "Servidor reiniciando..." / "Sem conexão com o servidor" (conexão perdida por mais de 4 s); a página recarrega sozinha quando o servidor volta.

### 2.10.0 — 2026-10-05 21:45

**Janela de correção de horário das gerenciais configurável ("janelaCorrecaoHoraMin" no config.json, editável em /config e no modal do relatório).**

Padrão passa de 1 h para 3 h (180 min); aceita 5 a 720 min e vale sem reiniciar. Perto da meia-noite a janela agora é recortada em 00:00 em vez de suspender as correções (com 3 h, ficariam desligadas de 00:00 a 03:00).

### 2.9.1 — 2026-10-05 17:30

**Chave do hora-fixada-cache.json no mesmo formato do gerador ("YYYY-MM-DD|numero" sem zeros à esquerda).**

Antes o servidor gravava o número cru do banco ("061449") e o gerador "61449" — a mesma venda podia ter duas entradas. A busca confere os dois formatos, então entradas antigas continuam valendo (nenhuma gerencial é corrigida novamente na atualização). Testes automáticos em test/ (npm test).

### 2.9.0 — 2026-10-05 16:24

**Revisão completa (corretude, segurança, desempenho).**

- CRÍTICO: _corrigirHorariosVelhos reescrevia no banco a hora de TODAS as NFC-e/pagamentos do dia a cada reinício (Set volátil vazio) e deslocava toda venda nova em ~1 min (qualquer venda vira "velha" 1 min depois). Agora usa regra de "primeira visão": a 1ª varredura após boot/troca de banco só registra o que já existe (linha de base) e apenas documentos que APARECEM já com hora velha são corrigidos.
- hora-fixada-cache.json: gravação passa a mesclar com o disco (servidor e gerador sobrescreviam as entradas um do outro).
- Gerações supersedidas: timeout/erro de uma geração antiga não sobrescreve mais o cache nem agenda retentativa sobre a geração nova.
- Troca de banco (/api/salvar-fdb) e reset de cache matam as gerações em voo; banco salvo sem conexão agora reconecta sozinho em segundo plano (antes ficava parado até reiniciar o servidor).
- Credenciais: lidas de config.json (fbUser/fbPass, antes ignoradas) e repassadas ao gerador por variável de ambiente, não mais por argumento de linha de comando (visível na lista de processos).
- Segurança: JSON embutido em <script> escapado (XSS em /config), teclasPersonalizadas/proibidos validados em /api/config, /api/log-error saneado contra injeção de linhas no log, seletor de FDB com uma única instância por vez, validação de data de calendário em /periodo.
- Rotas /api/navigate/hash/{config|periodo} e /api/navigate/foco, que o tray já chamava mas não existiam (menu "Gerar por período" não fazia nada com aba aberta).
- Desempenho: agendarRegen deixa de criar um processo Node a cada ~0,5 s sem nenhuma mudança; regera de imediato só sem HTML válido e, com HTML válido, a cada _REGEN_SEGURANCA_MS (mudanças reais continuam sendo detectadas em ~50 ms pelo fast-poll).
- Logger: fila de linhas pendentes limitada se o disco falhar.
- Removido código morto (agoraAjustado).

### 2.8.5 — 2026-09-23

**RECONCILIACAO/AVISO RECONCILIACAO agora sempre vão pro relatorio.log.**

- CAUSA: o roteador de stdout do filho (gerar-relatorio-html.js) só gravava linhas iniciadas por ">", "OK:", "Conectando em:" ou "Conectado!" — e mesmo essas só via logDebug() (exige logDebug:true no config.json) e só na 1ª geração do dia (_queryLogsHoje). As linhas "RECONCILIACAO: ..."/"AVISO RECONCILIACAO: ..." (fusão automática Gerencial→NF-e por valor idêntico, introduzida no gerador v2.7.7+) caíam nesse buffer e eram descartadas silenciosamente — nunca apareciam no log, em nenhuma configuração.
- Corrigido: essas duas linhas agora são reconhecidas antes do filtro de rotina e gravadas via logTs() (sempre registra, independente de logDebug/_queryLogsHoje) — é evento de negócio que afeta o total do dia, não ruído de performance.

### 2.8.4 — 2026-08-08 07:00

**Versões do servidor E do gerador na linha de início do log.**

- A marca de início passa a terminar com "Servidor vX.Y.Z | Gerador vX.Y.Z". Os dois arquivos são atualizados juntos com frequência, e uma combinação incompatível já causou sintomas confusos antes (o marcador "CANCELADA" aparecendo na coluna de hora quando só o servidor tinha sido trocado). Ver as duas versões lado a lado na abertura do log torna esse desencontro imediato de identificar.
- A versão do gerador é lida do @version no cabeçalho do próprio arquivo (só os primeiros 600 caracteres). Leitura de arquivo em vez de require(): o gerador é um script executável que abre conexão com o banco ao ser carregado, não um módulo. Se o arquivo faltar ou não for legível, registra "ausente" em vez de impedir o boot.

---

## `escolher-banco.js`

Escolha do banco pela atividade mais recente. Sem dependências; só leitura (SELECT).

### 1.0.0 — 2026-12-18

**Primeira versão.** `lerFrescor` mede a data mais recente de atividade de um banco: tenta as tabelas de movimento do PDV (vendas, pagamentos e itens) e, se nenhuma existir, descobre pelo catálogo a tabela cujas colunas mais se parecem com as de uma tabela de movimento; só colunas `DATE` e `TIMESTAMP` contam, pontuadas pelo nome (venda, saída, movimento, emissão e o próprio nome `DATA` primeiro; alteração e atualização depois; cadastro e compra só sem nada melhor; vencimento, validade, previsão, nascimento e agendamento nunca). Consulta `SELECT MAX("COLUNA") ... WHERE "COLUNA" <= CURRENT_DATE + 2` (ignora datas no futuro distante), com nomes entre aspas e prazo de 12 s por consulta, e devolve 0 diante de qualquer falha ou dúvida. `melhorQueAbre` testa os candidatos na ordem de preferência: o primeiro que abre sem data vale; com data, compara até 10 bancos (60 s extras) e só troca com diferença maior que a tolerância (2 dias), pulando servidor inacessível.

---

## `atualizador.js`

Atualização automática: procura no GitHub, baixa o pacote, confere e troca os arquivos da pasta de uso. Sem dependências; também roda em linha de comando (`node atualizador.js [--procurar]`).

### 1.0.1 — 2027-01-01

- `config.json.bak`, `config.json.corrompido` e `pin-sessoes.json`, criados pelo sistema, entram na lista de arquivos que nunca são substituídos.

### 1.0.0 — 2026-12-17

**Primeira versão.** Consulta só `api.github.com` e `codeload.github.com` (HTTPS; redirecionamentos só para o GitHub), com limites de tempo e de tamanho. Leitor de zip próprio (deflate e armazenado, soma de verificação de cada arquivo, proteção contra caminhos fora da pasta, limites de quantidade e de tamanho). Troca somente os arquivos do sistema (programas da raiz, `relatorio/` e `paineis/`) e nunca toca em `config.json`, `relatorio.log`, caches, ícones, fotos, chave do PIN nem no estado da própria atualização. Antes de instalar, confere os arquivos essenciais, a sintaxe (`node --check`) e se as bibliotecas do `package.json` não mudaram; guarda uma cópia em `atualizacao/copia-AAAAMMDD-HHMMSS` (as três últimas), repete a troca de arquivos em uso (Windows) e desfaz tudo se algo falhar. Remove os arquivos de `relatorio/` e `paineis/` que não existem mais no pacote. Commit só de documentação ou de testes marca a versão como vista sem reiniciar o servidor. Estado em `atualizacao-estado.json`.

---

## `gerar-relatorio-html.js`

Gerador do relatório.

### 3.51.1 — 2027-01-01

- **Itens proibidos continuam ocultos quando o `config.json` tem um problema.** Com o arquivo vazio, com erro ou em uso por outro programa, o relatório era gerado com os valores padrão: os termos de `proibidos` voltavam a aparecer e o nome da loja, os limites de desconto e as teclas de atalho se perdiam naquela geração. Agora a leitura é repetida por instantes e, se não der certo, vale a cópia `config.json.bak`, a mesma que o servidor usa.
- O arquivo é entendido como no servidor: UTF-16 (Bloco de Notas) e número com zero à esquerda também são aceitos.
- O aviso no `relatorio.log` informa o motivo e nunca cita o conteúdo do arquivo, que guarda o PIN e a senha do banco.

### 3.51.0 — 2026-12-23

- **Venda convertida mantém a hora da venda.** Ao converter uma gerencial em NFC-e ou NF-e no mesmo dia, a venda passa a mostrar a hora da gerencial (a já corrigida pelo sistema, quando houver), e não a da conversão. A lista e o pico de vendas deixam de ser deslocados. Gerencial de outro dia: continua valendo a hora da nota.

### 3.50.1 — 2026-12-23

- **Período em ordem.** A lista de um relatório por período passa a ordenar por data e depois pela hora (antes, só pela hora: vendas de ontem à noite ficavam acima das de hoje).

### 3.50.0 — 2026-12-23

- **Grupos de produto pelo nome.** Há bancos em que `ESTOQUE` guarda o **nome** do grupo (coluna `NOME`) e a tabela `GRUPO` não tem código; a procura automática só ligava por código e a lista ficava vazia. Agora o nome também serve de ligação (sem diferenciar maiúsculas), as colunas de nome sugestivo são testadas primeiro e a procura já guardada é refeita.

### 3.49.0 — 2026-12-16

**Tabela de grupos achada sozinha.** Em bancos cuja tabela `ESTOQUE` não tem nenhuma coluna com nome de grupo (o auto-teste mostrava "84 de 84 itens sem grupo"), o gerador procura uma tabela de grupos (nome parecido com grupo, categoria, departamento, seção, setor, família, classe ou linha) e a coluna de `ESTOQUE`, de qualquer nome, cujos valores batem com a chave dessa tabela (pelo menos 80 %); os nomes passam a vir dessa tabela, na lista e no grupo de cada item. Só consultas de leitura, com nomes validados e limite de tempo; o resultado fica em `grupos-descoberta.json` (12 horas quando acha, 20 minutos quando não acha), para não repetir a procura a cada venda. Quando não acha, o diagnóstico traz todas as colunas de `ESTOQUE`, todas as tabelas e as colunas das tabelas candidatas (só nomes). Teste novo com o cache e com um nome de tabela inseguro no cache.

### 3.48.0 — 2026-12-11

**Grupo do item só pelo banco.** O gerador deixa de aceitar palavras da descrição na política de descontos: o grupo de cada item vem apenas do cadastro de produtos do banco. Item sem grupo continua gerando o alerta ITENS_SEM_GRUPO, e o limite por grupo não o alcança (valem só os limites dos demais itens, se houver).

### 3.47.0 — 2026-12-10

**Descontos por grupo sem digitar o grupo.** Quando a coluna de grupo do banco guarda só códigos e a tabela com os nomes não é encontrada, a lista passa a oferecer "Grupo <código>" para escolher (antes a lista ficava vazia e o editor pedia o nome digitado). O item da venda usa o mesmo rótulo, então a análise de descontos continua funcionando.

- Colunas fiscais com nome parecido (`GRUPO_ICMS`, tributação, `NCM`, `CST`, `CFOP`) nunca são tomadas como grupo de produto.
- Tabelas de nomes com `SECO` no nome (ex.: seções) também são reconhecidas.
- Somente consultas de leitura.

### 3.46.0 — 2026-12-10

**Grupos de produto vindos do banco.** Em Descontos por grupo, a lista de escolha passa a mostrar as categorias que o banco devolve, em vez de exigir que o grupo seja digitado.

- Reconhece outras colunas de grupo na tabela de produtos (`NOMEGRUPO`, `CATEGORIA`, `DEPARTAMENTO`, `SECAO`, `SETOR`, `FAMILIA`, `SUBGRUPO` e, na falta delas, qualquer coluna de nome parecido).
- Quando a coluna guarda só códigos numéricos, procura a tabela com os nomes e traduz tanto a lista quanto o grupo de cada item. Sem a tabela de nomes, a lista fica vazia (nunca mostra números).
- Com a lista vazia, informa o motivo e as colunas e tabelas parecidas que encontrou (`gruposDiag` nos dados), exibido na janela de configurações.
- Somente consultas de leitura (`SELECT`), como antes.

### 3.45.0 — 2026-12-10

**Divisão do gerador, fase 2 (parte 1).** O script do navegador (cerca de 5.300 linhas) sai do código e passa a ficar em `relatorio/script`, em arquivos `NN-nome.js` que o gerador junta em ordem de nome, em um único `<script>`; os cinco valores do dia (duração do aviso, teclas personalizadas, temas e painéis) entram por marcadores `__GERADOR_NOME__` (nomes válidos em JavaScript, para o lint conferir a sintaxe).

- A página gerada é idêntica à de antes, byte a byte (`npm run comparar`).
- Se a pasta `relatorio/script` faltar ou estiver vazia, a geração informa o motivo em vez de entregar uma página sem script.

### 3.44.0 — 2026-12-10

**Divisão do gerador, fase 1.** O CSS e o HTML fixo do relatório saem de dentro do código e passam a ficar na pasta `relatorio/` (`estilo.css` e `pagina.html`), ao lado do gerador; o `gerar-relatorio-html.js` as lê a cada geração e troca os marcadores `{{NOME}}` pelos valores do dia (nome da loja, data, versão, dados e listas de temas).

- A página gerada é idêntica à de antes, byte a byte (conferido com `npm run comparar`, que compara o relatório e as páginas servidas, inclusive os sete painéis).
- Se um arquivo da pasta `relatorio/` faltar, a geração informa qual é e orienta a manter a pasta ao lado do gerador, em vez de entregar uma página incompleta.

### 3.43.7 — 2026-12-10

- Comentários em linguagem formal ("novamente" no lugar de "de novo"); nenhuma mudança de comportamento.

### 3.43.6 — 2026-12-10

- **Acessibilidade do relatório clássico:** nenhuma fonte fica abaixo de 12 px (antes havia de 9 a 11 px; o texto dos gráficos SVG segue a escala do desenho; o cabeçalho da tabela ganhou espaçamento menor entre letras para que "Hora / Cliente" não seja cortado); o botão de fechar do aviso ganha o nome "Fechar aviso" e os avisos passam a ser anunciados por leitores de tela.

### 3.43.5 — 2026-12-10

**Descontos: venda certa na janela e aviso de itens sem grupo.**

- A janela **Descontos acima do permitido** do relatório clássico identificava a venda pela posição na lista; depois de **Atualizar** (sem recarregar), o clique podia abrir outra venda e a janela continuava mostrando os dados antigos. Agora cada cartão usa uma chave estável (tipo, número, caixa, data e hora) e a janela aberta se redesenha com os dados novos (se a venda saiu da lista, o cartão some). Os painéis de tela única já redesenhavam a janela e não mudam.
- Com limites por grupo configurados, o gerador conta os itens que ficaram **sem grupo de produto** (tabela de produtos sem a coluna do grupo ou do código, falha de leitura, ou produto não cadastrado) e avisa no `relatorio.log` (`AVISO GRUPOS`) e no auto-teste (`ITENS_SEM_GRUPO`), dizendo o motivo.
- Testes: o Firebird simulado deixa de normalizar zeros à esquerda ao ligar item e grupo (agora só acerta se o gerador enviar o código como está no banco) e registra `SQL_DESCONHECIDO` quando recebe uma consulta que não conhece; novo teste do aviso de itens sem grupo.

### 3.43.4 — 2026-12-10

**Acessibilidade do relatório clássico.**

- Contraste mínimo de 4,5:1 no texto da quantidade de itens e nos temas Índigo, HUD, Âmbar e Brasa.
- Foco visível (contorno) em todo controle acionado pelo teclado; tabelas, listas e janelas com rolagem passam a ser alcançáveis pelo teclado.
- Título principal da página, região principal e descrição da página (`meta description`) para leitores de tela e buscadores; o botão Descontos ganha nome acessível mais curto.
- O tamanho das fontes e a altura dos botões no celular não mudam.

### 3.43.3 — 2026-12-09

- Celular: os botões do topo (Ajuda, Descontos, Atualizar, Tema, Por período e Configurações) ficam três por linha, preenchendo a largura (sem espaços vazios nas laterais e sem botão sozinho), e a contagem de vendas (abaixo do título da lista) alinha com a borda esquerda do título.

### 3.43.2 — 2026-12-09

- Janela Descontos sem rolagem lateral em telas de 320 px: o total da venda passa a ocupar duas colunas na linha do vendedor.

### 3.43.1 — 2026-12-09

- Nome do grupo de desconto de até 80 caracteres, como na lista do sistema.
- Item sem valor na venda: o desconto não é repartido, e nenhum alerta é emitido (antes, o item vizinho podia ser acusado sem motivo).
- A leitura dos grupos continua nos demais lotes de códigos quando um lote falha.
- A ordem das vendas na área Descontos considera a data e a hora; a busca do grupo tenta o código como vendido e sem zeros à esquerda.
- Janela Descontos no celular: percentual, grupo e excesso em linhas próprias, sem sobreposição; total à direita e colunas fixas.
- Editor: um grupo já salvo sem palavras não impede mais o salvamento das demais configurações, e o nome salvo que difere da lista só por acento ou maiúscula é selecionado na lista.

### 3.43.0 — 2026-12-09

**Descontos acima do permitido, por grupo de produto.**

- **Configuração:** em Configurações → *Descontos por grupo*, o nome do grupo é escolhido numa lista com os grupos de produto que o próprio banco do PDV devolveu (não é digitado), com o desconto máximo de cada um e, opcionalmente, um limite para os demais itens. Se o banco não informar os grupos, o campo vira texto e aparecem as palavras da descrição que identificam os itens do grupo.
- **Leitura do banco (somente `SELECT`):** a lista de grupos vem da tabela de produtos (primeira coluna encontrada entre `GRUPO`, `GRUPOPRODUTO`, `GRUPO_PRODUTO`, `CATEGORIA`, `DEPARTAMENTO`, `SECAO` e `SETOR`), e, com limites configurados, o grupo de cada item vendido é achado pelo código do produto, só dos produtos que aparecem nas vendas, em lotes. Banco sem a tabela ou sem a coluna, ou consulta recusada: a lista fica vazia, um aviso (`AVISO GRUPOS`) vai para o log e o relatório sai igual.
- **Regra:** o desconto lançado logo abaixo de um item vale para ele; o lançado no fim da venda (com 2 ou mais itens) ou antes do primeiro item vale para todos, na mesma proporção. O % é o desconto sobre o valor do item sem desconto; passou do limite do grupo (depois de arredondar a 2 casas) está acima do permitido, e exatamente no limite é permitido.
- **Na tela:** botão *Descontos* no topo (só aparece quando há venda acima do limite, com a quantidade); ícone de alerta na venda (lista e cartões do celular, com os itens na dica); faixa de aviso no detalhe, com o item marcado; e a área *Descontos acima do permitido*, que reúne todas as vendas assim (mais recente primeiro), com filtro por vendedor, o desconto de cada item, o limite e quanto passou. Clicar numa venda abre o detalhe.
- **Sem corte nos botões da lista:** os botões acima da tabela (Limpar filtros, Copiar tudo etc.) mantêm o tamanho e a fileira rola, em vez de encolher e cortar o texto; no celular de 320 px, a barra de baixo (Copiar, Vendas, Mais) também cabe sem corte.

### 3.42.0 — 2026-12-09

**Tablet na horizontal: a lista de vendas não fica mais espremida.**

- Em telas de 921 a 1366 px de largura e até 900 px de altura (tablets na horizontal e notebooks pequenos), o topo da página e o título da lista ficam mais compactos, a lateral dos vendedores fica um pouco mais estreita e a coluna do vendedor deixa de quebrar o nome em duas linhas (cada linha ficava com o dobro da altura). Em 1024 x 768, as linhas visíveis passaram de 8 para 14 e a lista ganhou cerca de 60 px de largura. Em telas altas e no celular, nada muda.
- Inclui a correção do detalhe da venda (abaixo).

### 3.41.1 — 2026-12-09

**Detalhe da venda: desconto não é mais cortado no celular.**

- No detalhe de uma venda, o valor do desconto com percentual (por exemplo, "−R$ 150,00 (60%)") aparecia cortado ("−R$ 150,00 (60%"). A coluna de preço tinha uma largura que não comportava o texto, e uma regra da tabela principal (largura de 80 px na 3ª coluna) também atingia essa coluna. Agora ela cresce conforme o valor, com no mínimo 120 px.
- No celular, o recuo de 78 px da descrição do item passa a 8 px: em telas estreitas (320 a 360 px) ele empurrava o preço para fora da janela. O nome do item ganha espaço (continua com reticências e a dica quando é longo). No computador, nada muda.

### 3.41.0 — 2026-12-04

**Atualizar no período e novas ações de atalho.**

- No relatório de período, o botão **Atualizar** refaz o próprio período (antes, levava ao relatório de hoje). A dica do botão passa a ser "Ler o banco novamente e atualizar este relatório".
- Duas ações novas para as teclas de atalho: **Atualizar os dados** e **Abrir no celular (QR code)**, que valem também nos painéis.

### 3.40.1 — 2026-12-04

Sem mudança na tela.

- **Correção:** com o driver `node-firebird` 0.x, a transação de leitura ia só com o isolamento (`[15, 17]`), sem o byte de versão nem o modo somente leitura, e o Firebird a recusava. Agora vai completa (versão, somente leitura, sem espera, READ COMMITTED e rec_version). Os drivers 1.x e 2.x não mudam.
- **Sem duplicação:** o texto de busca de cada venda passa a sair de uma função única (`textoBusca`), usada pela lista e pelo painel de duplicatas, e a regra de "vendedor conhecido" das reconciliações de documentos fiscais passa a ser uma só. O resultado é o mesmo de antes.

### 3.40.0 — 2026-11-30

**Teto da soma (`@5000`).** A busca aceita um limite para a soma das vendas filtradas. Entram as maiores vendas que cabem no limite, sem passar dele, na mesma ordem do `=151` (maiores primeiro, enquanto a soma couber). Os demais filtros (tipo, vendedor, colchetes, `+termos` e valor por venda) valem antes do limite. O sinal escolhido foi o `@`, porque o `<` já é usado na comparação de valor por venda. Exemplos:

- `>150+gerencial@5000`: vendas acima de 150 do tipo gerencial, até o total de 5000.
- `>150+gerencial+@5000`: o mesmo, com o limite separado por `+`.
- Com mais de um limite, vale o menor. Vendas de valor zero ou negativo não entram na seleção.
- A linha de resumo mostra a soma e o limite: `N vendas — soma R$ X — até R$ 5.000,00`.

**Correções.**

- `=1000@500` (soma exata com `@`) deixou de ser lido como `=1000500`. Agora não traz vendas.
- `>150@0` deixou de ser lido como `>1500`: o `@` sem um limite válido é tratado como texto.

### 3.39.1 — 2026-11-30

**Textos da ajuda de horário.** O exemplo do coringa `0*:4*` deixa de sugerir um intervalo contínuo. Ele pega só os minutos 40 a 49 de cada hora, das 00 às 09, e não todos os horários entre 00:40 e 09:49. A ajuda (Coringas) passa a usar os horários 00:40, 03:49 e 09:45 como exemplo. A busca não muda.

### 3.39.0 — 2026-11-30

**Busca por horário.** A busca do relatório clássico e dos painéis de tela única passa a entender o horário da venda (campo `hora`). Os formatos vão no campo de busca, sempre com dois-pontos, para não se confundirem com valores:

- `08:26`: horário exato. `9:35` é o mesmo que `09:35` (hora ou minuto com um dígito vale com zero à frente).
- `0*:4*` e `1?:00`: coringas no horário (`*` para qualquer quantidade de dígitos, `?` para um dígito).
- `08:00-12:00`: faixa de horários, inclusive. Se o início for depois do fim, a faixa passa da meia-noite (`22:00-02:00`).
- `>14:00`, `>=14:00`, `<14:00` e `<=14:00`: depois, a partir, antes ou até o horário.
- `-08:26` e `[08:26]`: excluem as vendas desse horário.
- `08:` (só a hora, enquanto o minuto ainda está sendo digitado): mostra a hora inteira.
- `hora:14` e `hora:14*` filtram só pela hora, em qualquer minuto; `hora:08:26` aceita o horário completo.
- A ajuda (Coringas) ganha a seção "Horário (HH:MM)".

**Correções.**

- `hora:08` deixou de trazer também as vendas do minuto 08 (por exemplo, 09:08). Antes a busca procurava o texto no horário e não respeitava a hora.
- `>=100` (e os demais `>=` sem um segundo `=`) voltou a trazer vendas. Antes caía na busca de soma e não mostrava nenhuma.
- Horários com comparação ou faixa deixaram de ser lidos como valor numérico: `>14:00` era lido como "maior que 1400" e `08:00-12:00` como a faixa de 800 a 1200.

Fora essas correções, as buscas de valor, de texto, com `+`, `|`, `[proibidos]` e de tipo continuam iguais.

### 3.38.0 — 2026-11-18

**Código das ferramentas compartilhado com os painéis.** O texto das cópias (`textoCopiaLista`, `textoCopiaGerencial`), a lista de coringas da busca (`AJUDA_CORINGAS`), as duplicatas e a conferência da tela do auto-teste passam a ser trechos compartilhados com os painéis de tela única; o relatório clássico usa o mesmo código e não muda. Na ajuda, "Rádio ao lado da busca" passa a se chamar "Tipo ao lado da busca". O endereço `/?cfgAparelho=` (bandeja → Dispositivos → Configurações do aparelho) passa a abrir no painel escolhido sem perder o aparelho.

### 3.37.0 — 2026-11-18

**Formato dos proibidos compartilhado.** O trecho que ajusta a lista de proibidos (um termo por linha, separadores, marcadores, aspas e repetidos) passa a ser compartilhado com os painéis de tela única, que usam o mesmo ajuste na janela de configurações. Nada muda no relatório clássico.

### 3.36.0 — 2026-11-17

**Janela "Gerar por período" centralizada no celular.**

- No celular, a janela de escolha do período deixa de ficar presa à parte de baixo da tela e passa a aparecer centralizada, como no computador.

### 3.35.0 — 2026-11-17

**Ícones em SVG e acentuação.**

- Painel Duplicatas e Auto-teste: as bolinhas de situação (confirmado, provável, crítico, aviso) e a marca de "Escolha aplicada" passam a ser ícones SVG. O aviso do Auto-teste diz "Crítico:" em vez de usar um símbolo.
- Item novo em Configurações: a marca ao lado do nome passa a ser um ícone SVG (máscara no CSS).
- Ações das teclas de atalho: a lista (campo de seleção, que não aceita ícones) fica só com o texto, sem marcadores.
- O título do formulário passa a ser "Gerar por período", com acento.

### 3.34.0 — 2026-11-16

**Conversões em nota fiscal.**

- **Problema:** o painel "Conversões em nota fiscal" usava a lista de duplicatas, que só registra a gerencial que continua ativa na tabela. Numa conversão normal o PDV marca a gerencial como convertida (`CANC='T'`), e ela era descartada antes. A lista ficava vazia mesmo com a conversão feita.
- **Correção:** nova lista `conversoes` nos dados do relatório, com cada NFC-e/NF-e válida cuja coluna GERENCIAL aponta para uma gerencial e as gerenciais marcadas como convertidas sem documento vinculado. Cada item traz a hora, o caixa, o vendedor e o total (o do documento ou, enquanto a SEFAZ não autoriza, o da gerencial).
- Somente leitura dos dados já consultados: os totais, a supressão de duplicatas e o painel Duplicatas do relatório clássico não mudam.

### 3.33.0 — 2026-11-13

**Gerencial "Finalizada - Aguardando Documento Fiscal" volta a aparecer como venda gerencial.**

- **Problema:** enquanto o documento fiscal não é emitido, o PDV grava a venda gerencial com `TOTAL = 0`. O gerador descartava essa linha e o pagamento ficava sem venda, o que o fazia aparecer como **Recebimento**, sem itens, sem caixa e sem hora corretos. Esse "recebimento" também passava no filtro Gerencial e no `[proibidos]`.
- **Correção:** quando o pagamento sem venda tem itens lançados (ALTERACA) e corresponde a uma gerencial de total zero do mesmo dia, ele volta a ser a venda gerencial, com hora, caixa, vendedor, cliente e natureza da própria venda. O total continua sendo a soma dos itens, como em toda gerencial. Pagamentos sem itens continuam como Recebimento.
- **Busca compartilhada:** os trechos da busca e dos proibidos ficam marcados com `==BUSCA-COMUM==`, para que o servidor os reaproveite nos painéis de tela única (fonte única). Nenhuma mudança de comportamento no relatório.

### 3.32.1 — 2026-11-13

**Novo nome do projeto: Central de Relatórios FDB.** O rodapé de Configurações passa a mostrar "Central de Relatórios FDB — criado e mantido por Ruda Gabriel". Nenhuma outra mudança.

### 3.32.0 — 2026-11-13

**Menu Tema com duas categorias: temas clássicos e painéis de tela única.**

- Os 7 temas de sempre continuam iguais: mesmos ids, nomes, ordem e cores. Agora ficam sob o título "Temas clássicos".
- Nova seção "Painéis de tela única", com miniaturas do layout de cada painel. A lista vem de `paineis/temas.json`.
- Ao escolher um painel, ele passa a abrir no lugar do relatório de hoje e do relatório de período. A escolha fica salva neste navegador.
- Escolher um tema clássico volta ao relatório clássico. Isso vale também para o tema clássico que já está na tela.
- `?classico=1` abre o relatório clássico sem trocar a escolha (atalho "Clássico" dos painéis, para acessar as configurações e as demais opções).
- O menu mostra qual painel está escolhido para abrir no início.
- A troca remota de tema (`api.ps1 tema`) também leva ao painel.
- O arquivo de relatório aberto direto do disco (sem o servidor) continua sempre no clássico.
- Sem a pasta `paineis`, a categoria não aparece.

### 3.31.0 — 2026-11-12

**"Nesta tela" recolhida e QR "Fora da loja" com domínio e IP.**

- **Configurações:** a seção **Nesta tela** (visualização, desempenho, atualização e tamanho do texto) agora começa **recolhida**, para a janela abrir direto nos campos principais. O título vira um botão com seta: um clique expande, outro recolhe (acessível pelo teclado, com `aria-expanded`).
- **Abrir no celular → Fora da loja:** em vez de um endereço só, com o IP escondido no texto de ajuda, mostra **dois cartões**: **Nome do Tailscale (fixo)** e **IP do Tailscale**, cada um com o seu botão de copiar. O cartão destacado é o do QR code; tocar no outro troca o QR para aquele endereço (copiar não troca). Sem MagicDNS, aparece só o IP, com a dica para ativar o MagicDNS.
- **QR code:** se a imagem de uma aba falhar, só ela é escondida. Antes, a caixa era substituída e o QR da outra aba não voltava mais.

### 3.30.2 — 2026-11-12

**Projeto autônomo e neutro; créditos do autor explícitos.**

Saíram as menções a outros projetos e ao fabricante do PDV (o sistema de origem passa a ser chamado de "PDV"). Ficaram só o nome do arquivo do banco (`xxx.FDB`) e as pastas de instalação, necessários para achar o banco sozinho. A janela de Configurações do relatório mostra no rodapé "Relatórios FDB — criado e mantido por Ruda Gabriel". Nenhuma mudança de comportamento.


### 3.30.1 — 2026-11-09

**X de limpar a busca alinhado.**

No modo Leve, ao passar o mouse sobre o X de limpar a busca, ele descia 12 px e ficava sobre a borda do campo. A causa era o botão ser centralizado com `transform: translateY(-50%)`, que a regra do modo Leve (`.btn:hover { transform: none !important }`) anulava. Agora ele é centralizado sem `transform` (`top: 0; bottom: 0; margin: auto`). Conferido no Playwright, no computador e no celular, nos modos Leve e Completo.

### 3.30.0 — 2026-11-05

**Avisos (toasts) com barra de tempo restante em todos os modos.**

A barrinha que mostra quando o aviso vai sumir ficava escondida no modo Leve (ativado sozinho em aparelhos mais fracos e com "reduzir movimento"). Agora ela é animada pela Web Animations API, que as regras do modo Leve não desligam, e ficou um pouco mais visível (4 px, com trilho de fundo). Em navegador sem essa API, cai na animação CSS de antes.


### 3.29.1 — 2026-11-05

**Textos mais formais.**

Avisos (toasts), dicas do menu Tema, ajuda de coringas (sem os selos "NOVO"; "OR/AND" virou "OU/E"), janela do QR code, configurações e proibidos foram revisados, com expressões como "volta sozinho", "dá para" e "novamente" substituídas por linguagem formal. Nenhuma mudança de comportamento.


### 3.29.0 — 2026-11-04

**Copiar: venda com duas ou mais formas de pagamento mostra o valor de cada uma.**

Antes saía `067427	356,50	CREDITO | DEBITO` (só o total). Agora sai `067427	175,00 CREDITO | 181,50 DEBITO`, na ordem da coluna Pagamentos — em *Copiar tudo*, *Sem dinheiro*, *Copiar + itens* e nos botões de cópia do modal da venda. Venda com uma forma só, NF-e (mostra a natureza) ou sem valores por forma continuam no formato de antes.

### 3.28.1 — 2026-10-30 01:00

- `window.__antesRecarga({limpar:true})` guarda só o necessário para a tela nova não piscar (sem busca, filtros, vendedor ou rolagem). A página volta limpa e com a busca vazia, mesmo se o navegador tentar devolver o texto.
- O texto da opção explica os dois modos:
  - **Ligado:** recarrega como F5 e limpa tudo.
  - **Desligado:** as vendas entram sem recarregar e tudo fica como está.

### 3.28.0 — 2026-10-29 16:00

**Botões do mesmo tamanho.**

- Cabeçalho da janela da venda (*Só gerencial*, *Sem itens*, *Com itens*, *Fechar*): todos os botões visíveis ficam com a largura do maior, no computador e no celular. Se um botão some (venda sem gerencial, sem itens), os outros se ajustam ao maior dos que restaram. Nunca passa da largura da janela.

### 3.27.0 — 2026-10-29 12:00

- Janela "Abrir no celular" → **Fora da loja**:
  - mostra o QR code e o endereço com o **nome fixo** do Tailscale, e o IP como alternativa;
  - sem MagicDNS, sugere ativá-lo no painel.

### 3.26.2 — 2026-10-29 10:00

**Botões de importar proibidos lado a lado.**

- "Importar do servidor" e "Juntar com os do servidor" ficam sempre lado a lado e dividem a largura. No celular, o texto quebra dentro do botão em vez de um botão cair para baixo do outro. Em telas de até 400 px, aparecem só "Importar" e "Juntar"; a dica de cada botão continua explicando o que ele faz.
- Antes, uma regra do modal de Configurações (`flex: none` nos botões de linhas flexíveis) impedia os dois de dividir a largura.
- README revisto por inteiro:
  - badges de versão (servidor, gerador e a bandeja, que é novo), de testes e de tecnologias novas (Tailscale, WinForms);
  - seções novas: "Acesso fora da loja (Tailscale)", "Preferências de cada aparelho" e "Tecnologias e bibliotecas";
  - "Uso no dia a dia", rotas da API, segurança, testes e solução de problemas atualizados.
- Novo `CLAUDE.md` com as regras do projeto. Entre elas: o README é atualizado em toda mudança.

### 3.26.1 — 2026-10-28 23:00

**Exemplos neutros.**

- Placeholder do apelido: "ex.: Celular do Caixa 1".
- Ajuda de busca: `vendedor:FULANO`, `vend:BELTRANO*`, `cli:FULANO*`.
- Comentários do código: vendedor A/B e "cliente identificado".
- Também ficaram neutros:
  - README e CHANGELOG ("iPhone do Caixa", "Atendente Número 1", VENDEDOR A/B);
  - os testes (vendedores "VENDEDOR A…D", produtos genéricos no lugar de marcas);
  - comentários do servidor e do `bootstrap.vbs`.
- Mantida a autoria (`@author`, "Desenvolvido por", `package.json`).

### 3.26.0 — 2026-10-28 22:00

**Vendas novas entram sem recarregar a página.**

- Com "Recarregar relatório ao detectar mudanças" desligado, cada venda nova aparece sozinha, como sempre; só a página não recarrega.
  - O relatório novo é buscado em segundo plano, e só os dados são trocados: vendas, duplicatas (com as escolhas salvas), quantidades, totais, vendedores, painel detalhado e "Gerado em".
  - Filtros, busca, rolagem, janelas abertas (inclusive a de detalhes de uma venda) e o painel ficam exatamente como estão.
  - Se o relatório novo ainda estiver sendo gerado, espera e tenta novamente. Várias vendas seguidas são agrupadas numa atualização.
- A preparação dos dados virou funções reutilizáveis, que rodam na carga e a cada atualização: `_prepararDados`, `_indexarVendas`, `_dupLerListas`/`_dupAplicarSalvas`/`_dupAtualizarBotao` e `_atualizarCabecalho`.
- Textos da opção atualizados: "Desligado: as vendas novas continuam entrando sozinhas, mas a página não recarrega".

### 3.25.0 — 2026-10-28 21:00

**"Nome deste aparelho" em Minhas preferências.**

- Novo campo no topo de "Minhas preferências" para dar um apelido ao aparelho (ex.: "Celular do Caixa 1"). O texto explica que o nome real (ex.: "iphone-xr") não muda. Salvar só o apelido também funciona.
- O campo aparece também quando o computador do servidor edita um aparelho. A lista de aparelhos conectados no modal mostra o apelido.

### 3.24.1 — 2026-10-28 20:00

**Correção no celular (Configurações).**

- "Duração das mensagens de aviso" aparecia com o campo espremido (vazio) e o botão "Padrão (5s)" passando da borda. A regra de duas colunas da 3.24.0 valia também no celular; agora vale só no computador, e no celular o rótulo fica em cima e o campo embaixo.
- Os botões "Importar do servidor" e "Juntar com os do servidor" dividem a largura por igual.

### 3.24.0 — 2026-10-28 19:00

**Menu Tema só com os temas.**

- O botão **Tema** agora mostra só os temas de cores.
- Visualização, Desempenho, Atualização ("Recarregar relatório ao detectar mudanças") e Tamanho do texto foram para **Configurações**, na seção **"Nesta tela"**, no topo. Lá, valem na hora, sem precisar salvar, e só neste aparelho. A seção funciona no computador e no celular e não aparece quando o computador do servidor edita as preferências de outro aparelho.
- Modal de Configurações reorganizado no computador e no celular:
  - mais largo (640 px), com "Fechar" sempre à direita do título;
  - campos simples em duas colunas alinhadas (rótulo | campo);
  - seções grandes na largura toda: Nesta tela, ícone, proibidos, teclas e aparelhos. Antes ficavam espremidas na coluna do rótulo; a lista de aparelhos aparecia minúscula.
- Teclas de atalho em blocos alinhados: tecla, Gravar, comando e × numa linha, com a ação embaixo. No celular, o comando e a ação ocupam a largura toda. Antes os campos caíam desencontrados um embaixo do outro.

### 3.23.0 — 2026-10-28 18:00

**"Recarregar relatório ao detectar mudanças" e QR code fora da loja.**

- Menu **Tema → Atualização** ganhou a caixa **"Recarregar relatório ao detectar mudanças"**. É ligada por padrão e vale só para este aparelho (`fdb_recarga_auto`).
  - Desligada, a página não recarrega sozinha: filtros, busca, rolagem, painel e janelas abertas ficam como estão.
  - Quando entra venda, aparece "Há vendas novas" com o botão Atualizar. Ao atualizar, busca e filtros são restaurados como na recarga automática.
- Janela **"Abrir no celular"** ganhou duas abas: **Na loja (Wi-Fi)** e **Fora da loja**. A segunda mostra o QR code do endereço do Tailscale, ou o passo a passo para ativar.

### 3.22.1 — 2026-10-24 02:30

**Termos proibidos: importar do servidor.**

- Em "Minhas preferências" (e quando o computador do servidor edita um aparelho) e no editor "Proibidos" de um aparelho da rede, há dois botões:
  - **Importar do servidor**: troca a lista do aparelho pela lista padrão do servidor.
  - **Juntar com os do servidor**: acrescenta só os termos que faltam, sem repetir (maiúsculas e minúsculas contam como iguais).
- Nenhum dos dois salva sozinho. A pessoa confere a lista e clica em Salvar. Os avisos dizem quantos termos entraram, quando a lista já está igual e quando o servidor não tem termos.
- O editor "Proibidos" diz se a lista vale só para este aparelho ou é o padrão de todos.

### 3.22.0 — 2026-10-24 01:30

**Preferências por aparelho.**

- Num aparelho da rede, "Configurações" vira **"Minhas preferências"**: duração dos avisos, proibidos e teclas de atalho, que valem só para ele. Só vai o que foi mexido, e o resto continua seguindo o padrão do servidor. Mostra o que é próprio e tem o botão "Voltar ao padrão do servidor". Nome, intervalo, log, janela e ícone ficam ocultos, porque só o computador do servidor altera.
- No computador do servidor: o modal edita o **padrão de todos** e traz "Aplicar a TODOS os aparelhos" e a lista dos aparelhos conectados para editar as preferências de cada um. `/?cfgAparelho=<chave>` abre direto nas preferências de um aparelho; a bandeja usa isso.
- As preferências do aparelho vêm embutidas na página, sem "piscar" o padrão, e são aplicadas ao vivo quando mudam (aviso `prefs`), inclusive em outra aba do mesmo aparelho.
- A lista de proibidos de um aparelho vale mesmo vazia (antes, uma lista limpa no servidor não chegava às telas).

### 3.21.1 — 2026-10-23 23:30

**Lista até o fim da tela no modo detalhado; voltar ao topo no celular.**

- Modo detalhado: com o painel de gráficos minimizado, a lista ocupa exatamente o espaço até o rodapé (antes sobrava uma faixa vazia embaixo, principalmente com o texto reduzido — o zoom também encolhia a altura de 78% da tela). Com o painel aberto, a lista continua com 78% da tela e cresce se sobrar espaço.
- Celular: botão redondo pequeno "voltar ao topo" (36 px, levemente translúcido) acima da barra de baixo, no canto direito; aparece só depois de descer cerca de 1,2 tela e volta suave ao topo (instantâneo no modo leve). No computador não aparece.
- Testes: `config.json` de fábrica conferido pela versão do git (o da pasta de uma loja instalada tem o nome e o banco dela); gravação do estado simulado tenta novamente quando o Windows recusa o rename (EPERM) por o arquivo estar em leitura.

### 3.21.0 — 2026-10-23 22:00

**QR code para o celular; tamanho do texto no computador.**

- Botão **Celular** no topo (só no computador): abre uma janela com o QR code do endereço desta máquina na rede, o endereço e "Copiar endereço". Aponte a câmera do celular e o relatório abre.
- Menu Tema → **Tamanho do texto** agora também no computador (A− / Padrão / A+, de 80% a 140%), salvo separado do tamanho do celular. A página continua ocupando a tela inteira (a altura é compensada) e as janelas nunca passam da tela.

### 3.20.0 — 2026-10-23 21:30

**Animações de saída (modo Completo).**

- Antes só havia animações de entrada (menu Tema, avisos e dicas já tinham saída). Agora:
  - **Janelas** (venda, ajuda, duplicatas, configurações, período, Copiar/Mais/Vendedores no celular): ao fechar, a caixa encolhe e esmaece; no celular, desce de volta. Antes só o fundo escurecido sumia e a caixa desaparecia de uma vez.
  - **Lista de vendas e painel detalhado**: ao filtrar por vendedor, tipo ou busca, limpar filtros, minimizar/restaurar cartões ou trocar a visualização, o conteúdo antigo sai deslizando e esmaecendo enquanto o novo entra com a cascata. Usa a transição nativa do navegador (Chrome/Edge 111+, Safari 18+); sem ela, a troca acontece direto, como antes.
- Modo Leve e recarregamento automático (venda nova) continuam sem animação.

### 3.19.0 — 2026-10-23 16:30

**Recarregamento automático sem piscar.**

- Quando entra, muda ou sai uma venda, a tela recarrega sozinha. Antes, todas as animações de entrada rodavam novamente (a tela inteira "piscava"), os valores contavam desde zero, a rolagem voltava ao topo e os filtros se perdiam. Agora a página guarda antes de recarregar a posição na lista, a busca, o tipo e o vendedor; a nova aparece direto — sem animações de entrada nem contagem — no mesmo ponto da lista (rolagem da página no celular, da tabela ou do painel no PC) e com os mesmos filtros. Se a pessoa tocar ou rolar enquanto a posição é reaplicada, o ajuste para na hora.
- As animações continuam normais ao abrir a página, filtrar, abrir janelas etc. Precisa do servidor 2.17.0+.

### 3.18.0 — 2026-10-23 15:30

**Celular: uma linha só, totais em pares e tamanho do texto.**

- Tudo adaptável: badges do topo, título e contagem da tabela e os dados de cada venda tentam ficar numa linha só — se o texto não cabe, a letra diminui (até um mínimo legível); só se nem assim couber, volta ao tamanho normal e quebra linha. Medições em lote, sem travar a lista.
- Badges de totais e de quantidades: cada par "Nome: valor" (Total, Gerencial, NFC-e, NF-e) fica inteiro e lado a lado, sem o "―"; quando falta espaço, o par inteiro desce — nunca separa o nome do valor.
- Menu Tema → **Tamanho do texto** (aparece só no celular): A− / Padrão / A+, de 80% a 140%, salvo no aparelho. Aumenta a página, as janelas e a barra de baixo (esta até 120%); o menu fica parado enquanto se ajusta. Filtros por tipo deslizam para o lado quando não cabem.
- No computador nada muda.

### 3.17.0 — 2026-10-22 23:00

**Celular: visual compacto.**

- Seguindo o modelo enviado: badges do topo empilhados na largura toda (texto à esquerda), botões do topo centralizados, título da tabela justificado, cartões de venda mais densos (padding e fontes menores — número, total, dados e itens), com os dados da venda cabendo numa linha, e barra de baixo mais baixa (botões de 40 px).
- No computador nada muda.

### 3.16.1 — 2026-10-22 22:45

**Celular: selo "↻ auto" e títulos do painel.**

- O selo "↻ auto" fica oculto no celular — não havia canto livre e ele cobria as vendas e os cartões. A atualização automática continua ligada; no computador o selo continua aparecendo.
- Painel detalhado no celular: o texto extra do título ("pico 16h", "clique para filtrar"…) vai inteiro para a linha de baixo, em vez de ser cortado ("p.."); o botão de minimizar fica no canto.

### 3.16.0 — 2026-10-22 22:30

**Celular: barra de baixo e janelas.**

- Barra de baixo: o botão "+ Itens" virou **Vendas**, que rola até a lista de vendas do dia; o botão **Copiar** abre um mini modal com todas as opções de cópia (tudo, tudo + itens, sem dinheiro, só gerencial). O "Mais" fica com proibidos, vendedores, ajuda e limpar filtros.
- Janelas no celular: cabeçalho compacto com "Fechar" ao lado do título e campos empilhados (rótulo em cima, campo na largura toda) — Configurações e Gerar por período não passam mais da borda nem rolam para o lado.
- Em qualquer tela, a coluna de valores das linhas de rótulo/valor (`.kv`) pode encolher (`minmax(0, 1fr)`), em vez de empurrar a janela para fora.

### 3.15.0 — 2026-10-22 22:00

**Celular: página rola inteira.**

- Até 680 px de largura (celular), a página rola inteira — antes o topo e o cabeçalho da tabela ficavam presos e as vendas rolavam numa faixa estreita entre eles e a barra de baixo.
- A fileira de botões do cabeçalho da tabela fica oculta no celular (cortada pela largura); as mesmas ações estão em "Mais", na barra de baixo.
- O fim da lista e o selo "↻ auto" ficam acima da barra de baixo; a barra respeita a área do gesto do iPhone; com uma janela aberta (venda, ajuda, duplicatas), o fundo não rola.
- No computador nada muda.

### 3.14.0 — 2026-10-22 21:30

**Menu Tema auto-ajustável.**

- O menu Tema (`#tmMenu`) mede o espaço disponível na janela e, se não couber, se compacta em níveis: mais colunas (2 linhas de temas), prévias mais baixas, sem as dicas, espaçamentos menores e, no último nível, alarga para todos os temas ficarem numa linha só. Reajusta ao redimensionar a janela.
- Testado de 1920×1080 até 1100×420 sem rolagem; a rolagem interna fica só como último recurso em janelas ainda menores.

### 3.13.1 — 2026-10-22 21:00

**Chips de itens sem corte.**

- A caixa dos chips de itens (`.tdItemsWrap`) não corta mais o conteúdo: o chip que sobe e cresce ao passar o mouse (modo Completo) aparece inteiro, e nenhum chip some quando a venda tem itens + "+N mais" + desconto + duplicata — a linha cresce para caber.

### 3.13.0 — 2026-10-22 20:30

**Novo tema "Brasa Noturna".**

- Painel grafite sobre fundo azul-noite com brasas laranja nas bordas, cards com reflexo quente no canto, títulos em caixa alta e abas sublinhadas em laranja.
- No painel detalhado: linhas, barras e anéis laranja com brilho; barras do gráfico "acesas" por dentro e etiqueta do pico escura com borda clara. O brilho fica desligado no modo Leve.

### 3.12.0 — 2026-10-22 19:30

**Movimento no modo Completo.**

- Desempenho "Completo": entrada animada do topo, barra lateral, tabela e linhas (em cascata), modais com efeito "pop", botões/chips/itens com transição de mola, onda ao clicar, valores em R$ que "contam" até o número novo, painel detalhado redesenhando arcos/linhas ao trocar filtro e transição suave de cores ao trocar o tema.
- Escolher "Completo" manualmente vale mesmo com "reduzir movimento" do sistema; no modo Leve (ou automático em aparelho fraco) nada disso roda.

### 3.11.0 — 2026-10-22 18:00

**Visualização detalhada: painel com gráficos.**

- Menu Tema → "Visualização": Simplificada (como antes, só a tabela) ou Detalhada — painel acima da tabela no estilo dos painéis profissionais: cartões de indicadores (faturamento com minigráfico, ticket médio e maior venda, anéis de Gerencial/NFC-e/NF-e, vendedor destaque), gráfico combinado (área = faturamento, barras = nº de vendas, por hora ou por dia no período, com o pico marcado), rosca por tipo, ranking de vendedores, formas de pagamento e produtos mais vendidos.
- Segue os filtros da tela (vendedor, tipo e busca). Clique no ranking filtra o vendedor; clique num tipo (cartão ou legenda) filtra o tipo. Tooltips nos pontos, barras e fatias.
- Gráficos em SVG feitos no próprio relatório (sem biblioteca externa — funciona sem internet), com a paleta de cada tema; animação só na primeira montagem e nenhuma no modo leve. No celular, 2 colunas.
- Tema HUD Ciano com desenho próprio (estilo painel de controle): anéis grossos de porcentagem, barras sólidas com linhas-guia verticais, linha tracejada do faturamento acumulado com marcadores vazados, tabela por hora com faixas e vendedores em anéis com a porcentagem numa caixa. Trocar o tema redesenha o painel na hora.
- Botão SVG de minimizar/restaurar em cada painel e "Minimizar painel"/"Restaurar todos" no topo; fica salvo no navegador.

### 3.10.0 — 2026-10-22 17:00

**Modo leve para aparelhos fracos; tela de celular sem corte.**

- Modo leve automático para computadores, notebooks e celulares fracos: sem animações de entrada, desfoque, sombras pesadas, brilho de texto nem fundo fixo; transições de 80 ms; tabela desenhada em fatias menores. O visual do tema continua o mesmo.
- Detecção: hardware informado pelo navegador (memória/núcleos, celular com pouca memória), economia de dados, "reduzir movimento" do sistema e um teste rápido de processamento após o carregamento (mediana de 3 rodadas > 14 ms; PC atual ≈ 4 ms). O resultado fica salvo por 7 dias: a página já abre leve, sem trocar no meio.
- Menu Tema → "Desempenho": Automático (padrão) / Completo / Leve, com o motivo.
- Celular: a área da tabela passava da tela (botões alargavam a coluna) e cortava o valor das vendas. Coluna limitada em `minmax(0, 1fr)`.

### 3.9.1 — 2026-10-22 16:00

**Tema trocado à distância.**

- `window.__aplicarTema`: o servidor (api.ps1 → SSE "tema") troca o tema da tela, que fica salvo no navegador e marcado no menu; um aviso informa quem está na tela.

### 3.9.0 — 2026-10-22 15:00

**Temas de estilo no lugar dos temas que só mudavam a cor.**

- Saíram os 14 temas que só trocavam a cor. Ficam "Escuro" e "Claro" e entram 4 temas de ESTILO, que mudam também a forma (cantos, bordas, brilho, fundo, cards, tabela e lista de vendedores):
  - **HUD Ciano** — painel futurista azul-marinho, linhas ciano com brilho, cantos retos.
  - **Índigo Neon** — índigo arredondado, lateral mais clara, destaques em degradê e pílulas.
  - **Executivo** — grafite corporativo denso, títulos em caixa alta, destaque laranja.
  - **Âmbar Vidro** — vidro escuro com brilhos âmbar nos cantos e cards bem arredondados.
- Quem usava um tema removido passa sozinho para "Claro" (se era um tema claro) ou "Escuro" (os demais), e a troca fica salva. Menu de temas em 3 colunas, com prévia de cada estilo.

### 3.8.7 — 2026-10-17 15:00

**Rastro da escolha no painel Duplicatas; badge do total nunca estoura.**

- Painel Duplicatas: a opção escolhida fica marcada como escolhida e "Escolha aplicada: …", o par pisca e um aviso confirma. Trocar a escolha de um par já decidido aplica na hora (a página recarrega e reabre o painel no par). Na tabela, a venda que ficou ganha o chip "Duplicata: <documento> oculta" (ou "também aparece"), com o porquê no tooltip; clicar no chip abre o painel com o par destacado.
- Badge #bDiaBrk ainda estourava: a verificação só rodava quando a largura da barra mudava, e a fonte web chegando depois do carregamento alargava o texto sem novo ajuste. Agora o próprio CSS garante: sem espaço, os badges descem de linha e o total quebra por dentro em último caso. O ajuste por etapas (oculta hora, encolhe o botão de vendedor, compacta) também reage a mudança de conteúdo e ao fim do carregamento das fontes.
- Filtros "NFC-e"/"NF-e" não quebram mais em duas linhas quando o espaço aperta, e a caixa de busca não some mais (sumia perto de 1100 px): tem largura mínima e, sem espaço, os botões descem para a linha de baixo.

### 3.8.6 — 2026-10-16 20:30

**NFC-e com desconto reemitida como NF-e; badge do total na tela.**

- NFC-e 125636 × NF-e 000307 continuavam as duas na lista: a NFC-e tem a linha "Desconto de 5%" (item de valor negativo) e a NF-e não, então as listas de itens nunca eram iguais. A comparação agora usa só PRODUTOS (descontos/acréscimos fora), em todas as reconciliações e no auto-teste. A hora deixou de ser critério (a da NF-e é a de saída) e cliente também (NFC-e traz CPF/"consumidor"). A NF-e sempre prevalece.
- Badge #bDiaBrk estourava para fora do monitor: a grade da página (.app) sem coluna definida crescia até a largura do conteúdo e o excesso era cortado. Coluna travada em minmax(0, 1fr) e ajuste em etapas aplicadas de uma vez (sem piscar): oculta hora, encolhe o botão de vendedor, badges compactos, quebra de linha dos badges e, por último, quebra dentro do próprio total. Testado de 1920 a 390 px.

### 3.8.5 — 2026-10-16 19:30

**Nomes com acento saem certos ("Atendente Número 1").**

- O PDV grava nomes em colunas sem charset (NONE) com bytes Windows-1252; pedidos como texto numa conexão UTF8, o "í" chegava como U+FFFD ("N�mero"). Vendedor, cliente, natureza, status, formas de pagamento e descrição dos itens (NFCE, ALTERACA, PAGAMENT, VENDAS, ITENS001) agora são lidos como bytes (CHARACTER SET OCTETS) e decodificados no Node: UTF-8 válido como está, senão Windows-1252 (latin1 se o Node não tiver ICU completo). Testado no Firebird 3 com node-firebird 1.1.9, 1.1.10, 2.0.0 e 2.18.2 e colunas NONE/UTF8/WIN1252.
- Firebird que recusar a conversão: a consulta é refeita do jeito antigo (aviso "AVISO TEXTO" no log) — a geração nunca cai por causa disso.

### 3.8.4 — 2026-10-16 18:00

**NFC-e reemitida como NF-e conta uma vez só.**

- NFC-e 125636 (vendedor A, crédito) e NF-e 000307 (cliente, sem vendedor), ambas de R$ 453,35 com os mesmos 3 itens, eram somadas — a venda aparecia em dobro no total. Nova reconciliação NFC-e → NF-e: mesma data, mesmo valor e a MESMA lista de itens (os dois lados com itens), sem vendedores ou clientes diferentes, NF-e não anterior à NFC-e. A NF-e prevalece e herda vendedor, hora e formas de pagamento que não tiver; a NFC-e vira "convertida" no hora-fixada-cache.json.
- Painel Duplicatas também lista esses pares: "Manter apenas NF-e" (padrão), "Manter as duas", "Manter apenas a NFC-e" e "Perguntar depois".

### 3.8.3 — 2026-10-08 19:30

**Gerencial convertida sai sozinha; escolha por par no painel Duplicatas.**

- A reconciliação gerencial → NF-e comparava o NFCE.TOTAL/HORA BRUTOS da gerencial, mas o total exibido vem dos itens do ALTERACA (ou do PAGAMENT): o auto-teste via o par (gerencial 062418 × NF-e 000306, R$ 1215,51, mesmo vendedor) e a gerencial continuava na tela e na soma. Nova reconciliação FINAL sobre as linhas já calculadas, com o mesmo critério do auto-teste (mesma data, mesmo valor, documento 0–20 min depois, vendedores não diferentes) mais uma trava: com itens dos dois lados, precisa haver ao menos um item em comum (a mesma trava vale no aviso POSSIVEL_DUPLICIDADE). Cada documento absorve no máximo 1 gerencial; documento com vínculo pela coluna GERENCIAL fica de fora. Vale para NFC-e e NF-e. O documento fiscal sempre prevalece: herda pagamento, itens, vendedor e cliente que não tiver; a gerencial vira "convertida" no hora-fixada-cache.json.
- Painel Duplicatas (fallback de dúvida), por par: "Manter apenas NF-e/NFC-e" (padrão), "Manter as duas", "Manter apenas a gerencial" e "Perguntar depois". Escolha salva no navegador; totais do dia e por vendedor acompanham; pares já decididos aparecem no painel para trocar a escolha (vale na próxima atualização).

### 3.8.2 — 2026-10-08 09:00

**Vendedores diferentes não são a mesma venda.**

- O aviso POSSIVEL_DUPLICIDADE (gerencial × NFC-e/NF-e de mesmo valor, até 20 min depois) comparava só valor e horário: gerencial 063538 (VENDEDOR A) × NFC-e 125319 (VENDEDOR B) era apontada como possível duplicidade. Agora, se os DOIS vendedores são conhecidos e diferentes, o par é descartado. Vendedor vazio, "?" ou "(aguardando autorização)" — a NFC-e convertida só ganha vendedor depois da SEFAZ — não descarta.
- A mesma regra vale na reconciliação gerencial → NF-e da tabela VENDAS, que absorve a gerencial e muda o total do dia: com vendedores diferentes, não absorve.

### 3.8.1 — 2026-10-07 23:00

**Correções da varredura de bugs.**

- Situação no hora-fixada-cache.json: venda que vai para a tela é sempre "ativa", mesmo que outra linha com a mesma chave esteja cancelada (número repetido, NFC-e ainda sem número próprio); conversão reconhecida por QUALQUER número da gerencial (mesmo critério da tela) e antes do cancelamento (o PDV pode marcar a origem com 'S' ao converter); NF-e da tabela VENDAS cancelada também ganha a situação; número de "convertidaEm" sempre sem zeros à esquerda.
- Somente leitura: se a versão do node-firebird não puder ser lida (pacote que bloqueia o package.json), a transação continua readOnly — antes caía na forma de lista, que no driver 1.x/2.x vira transação de ESCRITA com espera.

### 3.8.0 — 2026-10-07 22:00

**Situação da venda no hora-fixada-cache.json.**

- Venda que já tinha hora fixada e depois foi CANCELADA ou CONVERTIDA (gerencial → NFC-e/NF-e) continuava no arquivo como ativa. Agora a entrada ganha "situacao": "cancelada" | "convertida" e, na conversão, "convertidaEm": {tipo, numero} do documento fiscal (vínculo GERENCIAL da NFCE, ou a reconciliação com a NF-e da tabela VENDAS). Voltou a ficar ativa → os campos saem. A hora fixada nunca muda; só entradas que já existem são atualizadas; o arquivo só é regravado quando algo mudou.

### 3.7.0 — 2026-10-07 16:30

**Somente leitura e correção de horário só na tela.**

- Duas travas em toda conexão (_somenteLeitura, bloco idêntico ao do servidor): só SELECT/WITH sai para o banco e toda transação é read-only, READ COMMITTED com rec_version e sem espera. Antes passava ISOLATION_READ_UNCOMMITTED, que no node-firebird 1.x abria transação de ESCRITA com espera.
- --linha-de-base (enviado pelo servidor ao ligar/reconectar/trocar de banco): venda de hoje ainda sem decisão de hora é registrada como está (só hora no futuro é ajustada) — evita "corrigir" vendas legítimas ao ligar no meio do dia.
- Correções feitas na geração são informadas ao servidor ("@@CORRECOES_HORA@@") para log e aviso na tela. Aviso "@@RELATORIO_PRONTO@@" ao gravar o HTML (o servidor avisa o navegador sem esperar o fechamento das conexões). Polling padrão 100 ms.

### 3.6.0 — 2026-10-07 14:30

**Aviso de pronto.**

assim que o HTML e o cache de horas estão gravados, imprime a linha "@@RELATORIO_PRONTO@@". O servidor (v2.13.0+) conclui a geração e avisa o navegador nesse instante, sem esperar o fechamento das conexões com o Firebird (~100 ms). Configurações: intervalo de polling padrão 100 ms (mínimo 100). Com servidor antigo a linha é ignorada e tudo segue como antes.

### 3.5.0 — 2026-10-06 16:00

**Volta o chip de desconto na coluna Itens (tinha se perdido numa atualização).**

depois dos 3 itens e do "+N mais…", a venda com desconto ganha o chip vermelho "tdItemChip tdItemDesc" com o texto "Desconto de 10% (−R$ 7,50)", cortado com reticências quando não couber na célula. Ao passar o mouse mostra o detalhamento (valor e % do desconto, soma dos itens, total com desconto e cada linha de desconto); o clique abre o modal normalmente. Mesma regra do modal: item com valor negativo é desconto, % sobre a soma dos itens positivos. Percentual abaixo de 1% aparece com uma casa (0,5%) no chip e no modal, que antes arredondava para 1%. Altura máxima da célula de itens ampliada para caber o chip.

### 3.4.0 — 2026-10-06 11:30

**Termos proibidos.**

contador de termos adicionados (com quantos são filtros de valor e aviso acima do limite de 500) nos dois editores (Configurações e "Editar lista de proibidos"). O formato da caixa é detectado e, se não for "um termo por linha", ajustado automaticamente ao colar, ao sair do campo e ao salvar: separados por vírgula, ponto e vírgula, tabulação ou barra vertical, lista JSON, marcadores ("- ", "1. "), aspas, espaços extras e repetidos (sem diferenciar acento/maiúsculas). Vírgula entre dígitos é decimal ("AGUA 1,5L", ">100=6578,96") e nunca separa termos.

### 3.3.1 — 2026-10-05 22:00

**Padrão de fábrica sem dados de loja.**

a lista padrão de "proibidos" (marcas fixas de uma loja específica, aplicada automaticamente em toda instalação nova e sempre que a lista do usuário ficava vazia) passa a ser vazia — "Restaurar padrão" agora limpa a lista. Exemplo do campo de nome trocado para "ex: Minha Loja".

### 3.3.0 — 2026-10-05 21:45

**Janela de correção de horário configurável.**

lida de "janelaCorrecaoHoraMin" no config.json (mesma chave do servidor), padrão 180 min (3 horas) em vez de 1 hora fixa, limites de 5 a 720 min. Novo campo "Janela de correção de horário (min)" no modal de configurações, com botão "Padrão (3h)".

### 3.2.2 — 2026-10-05 21:30

**Mescla da v3.2.1 (16 temas, data junto da hora no detalhe e demais recursos) com as correções que já estavam no GitHub (v2.9.2).**

escape de JSON em <script> contra XSS (_jsonParaScript), mescla do hora-fixada-cache.json gravando só as chaves alteradas, credenciais por variável de ambiente (RELATORIO_FB_USER/RELATORIO_FB_PASS do servidor e FIREBIRD_USER/ FIREBIRD_PASSWORD da v3.2.1), atalhos Delete/Insert/CapsLock+P sem agir dentro de campos de texto, e linhas de duplicata reconstituídas com _idx/_busca (clique e busca funcionam nelas).

### 2.9.2 — 2026-10-05 17:30

**Atalhos de proibidos (Delete → [-proibidos], Insert / CapsLock+P → [proibidos]) deixam de agir dentro de campos de texto.**

a tecla Delete não apagava mais nada na busca, na lista de proibidos e nas configurações, e digitar "P" com CapsLock ligado em qualquer campo aplicava o filtro. Na busca, o Delete só vira atalho quando não há nada à frente do cursor. Cliques automáticos do atalho protegidos contra elemento ausente.

### 2.9.1 — 2026-10-05 17:05

**Mescla da v2.9.0 (painel "Duplicatas" com decisão do usuário) com a revisão de segurança e concorrência feita sobre a v2.7.9.**

- XSS: __TECLAS_PERSONALIZADAS__ e o JSON de dados passam por _jsonParaScript (escape de "</script>", U+2028, U+2029); modal de configurações escapa caminho do favicon e nome do sistema.
- hora-fixada-cache.json: grava só as chaves alteradas nesta execução, mesclando com o disco (não apaga entradas do servidor/outras gerações).
- Credenciais por variável de ambiente RELATORIO_FB_USER/RELATORIO_FB_PASS; aviso de credencial de fábrica só quando é de fato SYSDBA/masterkey.
- Painel "Duplicatas" (v2.9.0) preservado, com 2 correções: qs("#...", el) ignorava o modal ainda fora da página → TypeError que impedia o relatório inteiro de renderizar quando havia duplicata pendente; linhas reconstituídas ("manter") sem _idx/_busca → clique e busca não funcionavam nelas; fechar() usado antes de declarado.

### 2.8.0 — 2026-10-05 16:24

**Revisão completa (segurança e concorrência).**

- XSS: __TECLAS_PERSONALIZADAS__ era embutido em <script> com JSON.stringify puro — um comando de atalho contendo "</script>" executava código em todo relatório aberto. Agora usa o mesmo escape do JSON de dados (_jsonParaScript).
- XSS: modal de configurações inseria o caminho do favicon e o nome do sistema no HTML sem escapar "<" e "&".
- hora-fixada-cache.json: a gravação passa a reler o disco e mesclar só as chaves alteradas nesta execução — antes sobrescrevia o arquivo inteiro com a cópia lida no início e apagava as entradas gravadas nesse meio-tempo pelo servidor ou por outra geração.
- Credenciais: aceitas por variável de ambiente RELATORIO_FB_USER / RELATORIO_FB_PASS (o servidor não as passa mais na linha de comando); o aviso de credencial de fábrica só aparece quando elas são de fato SYSDBA/masterkey.

### 2.7.9 — 2026-09-23

**Reativa fusão automática Gerencial→NF-e por valor idêntico, a pedido do usuário (regra de negócio.**

gerenciais do filtro [proibidos] são convertidas manualmente por fora do fluxo integrado, então nunca terão vínculo de coluna — valor idêntico no mesmo dia é o sinal correto e deve sempre prevalecer).
- A v2.7.8 tinha rebaixado essa reconciliação para somente aviso, por causa do risco de colisão (R$118,75 é preço de produto comum e se repete no dia). Reativada agora com trava adicional: cada NF-e só pode absorver NO MÁXIMO 1 gerencial — gerenciais candidatas ao mesmo valor são processadas em ordem de horário e casadas uma de cada vez, nunca duas desaparecendo em cima do mesmo documento. Com mais de uma NF-e candidata para a mesma gerencial, escolhe a mais próxima em horário. Tudo fica registrado via "RECONCILIACAO: ..." no console para auditoria.
- Mantém a v2.7.8 (vínculo real via coluna GERENCIAL para o caso Gerencial→NFC-e, sem qualquer heurística) e a v2.7.6 (descarta NF-e com STATUS de rejeição da SEFAZ antes de virar candidata).

### 2.7.5 — 2026-08-08 02:30

**Nova regra de hora fixa (definida pelo usuário), agora idêntica nos dois lados.**

- TOLERANCIA_RELOGIO_MIN passou de 1,5 para 3 min e MAXIMO_ATRASO_MIN de 18 para 60 min. Nenhum dos dois batia com a regra pedida, e o segundo também não batia com a janela usada pelo servidor — havia uma faixa em que um lado corrigia e o outro não, fazendo a venda parecer "pular" de horário conforme quem processou por último.
- Regra final: futuro -> corrige para a hora atual; até 3 min atrás -> aceita como está (marca OK); de 3 min a 1 hora atrás -> corrige para a hora atual; mais de 1 hora atrás -> ignora.
- Verificado por simulação em toda a faixa (+5, 0, -3, -3.1, -30, -60, -61, -90 min): cada intervalo cai na ação correta.

---

## `api.ps1`

Cliente de linha de comando.

### 1.8.3 — 2027-01-01

- **Porta do `config.json` respeitada.** Aberto pelo menu da bandeja (*Ferramentas → Cliente da API*) ou por um script com `powershell -File`, o cliente procurava o `config.json` na raiz do disco, não o encontrava e usava sempre a porta padrão 7734: em uma loja com outra porta, todos os comandos falhavam. A causa é uma limitação do Windows PowerShell 5.1, que só informa a pasta do script depois de ler os parâmetros.
- **PIN de acesso ligado:** no computador do servidor, todos os comandos eram recusados (HTTP 401), porque o cliente chegava pelo endereço da rede gravado no `config.json`. Agora ele usa o endereço local, onde o PIN não é pedido, como a bandeja, e abre o navegador em `localhost`, como os atalhos. Em outro computador, a mensagem explica que o comando deve ser executado no computador do servidor.
- **Motivo das recusas:** no Windows PowerShell 5.1, aparecia só o código HTTP, sem o texto enviado pelo servidor. A mensagem do `restart` recusado, que descrevia regras de versões antigas, deu lugar a esse texto.
- Funciona também em pasta com colchetes no nome, inclusive ao abrir o navegador.

### 1.8.2 — 2026-12-10

- Mensagens em linguagem formal ("novamente" no lugar de "de novo").

### 1.8.1 — 2026-12-04

**Funciona sem `config.json`.**

- O `config.json` passou a ser criado pelo próprio sistema e não vem mais no repositório. Sem ele, sem a chave `porta` ou com o arquivo ilegível, o cliente usa a porta padrão 7734 e avisa, em vez de parar com erro.
- A opção 8 cita o banco como `xxx.FDB`.

### 1.8.0 — 2026-10-23 16:30

**Dispositivos conectados.**

- Opção 37 / `-Endpoint dispositivos`: celulares e computadores da rede com o relatório aberto agora — tipo, modelo, sistema, navegador, IP, nome do aparelho, telas abertas e rotas acessadas (servidor 2.17.0+).

### 1.7.0 — 2026-10-22 20:30

**Ajuda e "cancelar e voltar".**

- Menu: `H` (ou `help`, `ajuda`, `?`) lista todos os comandos novamente; Enter vazio só pede a opção novamente. Modo direto: `.\api.ps1 -Endpoint help`.
- Opções 30 (tema) e 36 (abrir-programa): item "0. Cancelar e voltar ao menu" (0 ou Enter voltam ao menu).
- Na 36, confirmação S/N antes de abrir o programa na máquina do servidor; qualquer outra resposta cancela.

### 1.6.0 — 2026-10-22 16:00

**Controle remoto.**

- Novos: `temas`, `tema` (troca o tema das telas abertas), `aviso` (mensagem em todas as telas), `recarregar-abas`, `info` (versões, máquina, banco, memória), `log` (últimas linhas do relatorio.log com filtro e cores), `programas` e `abrir-programa` (abre na máquina do servidor um programa da lista `programas` do config.json de lá). Menu: opções 29 a 36.

### 1.5.1 — 2026-10-07 22:30

**Correcoes da varredura de bugs.**

- Menu: "continue" dentro de um switch age sobre o SWITCH, nao sobre o laco - cancelar a opcao 21 ou deixar a 7 em branco seguia para o comando e mostrava um erro em seguida. Laco rotulado (continue menu).
- "encerrar": confirmacao SIM igual no menu e no modo direto (maiusculas); textos dizem que, com o icone da bandeja ativo, o servidor e' religado em ate ~10 s.

### 1.5.0 — 2026-10-07 19:00

**IP desta maquina e rotas que faltavam.**

- Cabecalho do menu mostra o nome e o IP DESTA maquina (a que abriu o api.ps1): o IP e' o da placa de rede usada para chegar ao servidor (nao um IP qualquer de VPN/VirtualBox); avisa quando esta maquina e' a propria maquina do servidor. Opcao 20 lista todos os IPs.
- Novas opcoes para rotas do servidor que existiam e nao estavam no menu: encerrar (desligar o servidor, com confirmacao), foco (trazer a aba do relatorio para frente), modal-config / modal-periodo (abrir essas janelas na aba aberta), atualizar (forcar nova geracao do relatorio de hoje), itens-venda (itens de uma venda: data + numero), abrir-navegador e abrir-periodo (abrir o relatorio NESTA maquina).
- status: quando algum valor vem -1 ("ainda nao lido"), a resposta traz um campo "obs" explicando (servidor 2.15.1+ preenche a contagem por tipo logo na primeira leitura do fast-poll).
- Erros HTTP mostram tambem o motivo enviado pelo servidor (antes so' "500 (Internal Server Error)", sem dizer o que falhou).

### 1.4.0 — 2026-10-05 16:24

**Revisao completa.**

- Invoke-ApiCall repetia (com espera exponencial) ate' respostas 4xx do servidor - erros definitivos como 400/403/404, que nunca mudam numa nova tentativa. Agora 4xx falha na hora com "HTTP <codigo>"; so' falhas de rede e 5xx sao repetidas.
- PowerShell 7: falha de conexao chega como HttpRequestException (nao WebException) e era rotulada "Erro:" - o fallback do "restart" (iniciar via launcher.vbs quando o servidor esta fora do ar) nunca disparava. Agora as duas formas sao reconhecidas como "Falha de rede".
- sse-test consultava /api/sse-clients (JSON comum), nao o fluxo SSE. Agora conecta de fato em /api/events e le a primeira linha do fluxo.

### 1.3.1 — 2026-08-12 21:30

**Revisao no eixo precisao (etapa 5/6).**

- upload-favicon: validava so' a existencia do caminho e ja chamava ReadAllBytes, que le o arquivo INTEIRO de uma vez. Apontar por engano para um video ou ISO travaria a maquina tentando alocar tudo em RAM. Agora confere antes: nao pode ser pasta, nao pode estar vazio, tem que caber no limite de 2 MB do servidor e a extensao precisa ser PNG/ICO/ JPG. A validacao real continua no servidor (bytes magicos); esta e' um aviso amigavel e uma protecao contra upload longo fadado a falhar.
- navigate-periodo: qualquer texto era interpolado direto na URL. Erro de digitacao so' viraria erro no servidor, com mensagem generica, e um valor com barra ou ".." alteraria o caminho da requisicao. Agora exige AAAA-MM-DD, confirma que a data existe no calendario e que a inicial nao e' posterior a final.

---

## `iniciar-tray.ps1`

Ícone da bandeja.

### 1.10.1 — 2027-01-01

- **Pasta com colchetes no nome:** em uma pasta como `Relatorios [loja]`, a bandeja não encontrava o `servidor-relatorio.js`, esperava 30 minutos por ele, não gravava nada no `relatorio.log` e terminava com erro. O PowerShell lia os colchetes como curinga. Aberta por um atalho `.bat` nessa pasta, ela também não abria o navegador, o log nem nenhum outro programa, sem avisar.
- **"&" no nome do sistema ou de um programa da lista:** o menu mostra "Loja & Cia"; antes, o sinal desaparecia.
- **Nome do sistema com mais de 63 letras:** o texto que aparece com o mouse sobre o ícone ficava vazio; agora mostra o começo do nome.
- **Pasta com apóstrofo no nome**, como `Loja d'Oeste`: a conferência da inicialização automática não avisa mais, por engano, que a tarefa abre um `launcher.vbs` que não existe.

### 1.10.0 — 2027-01-01

- **Cópia das configurações:** com o `config.json` ausente, vazio, com erro ou em uso por outro programa, a bandeja tenta novamente por instantes e depois usa a cópia `config.json.bak`, como o servidor. Antes, ela ficava com a porta padrão: em uma loja com outra porta, não encontrava o servidor e o reiniciava sem parar.
- Os comandos enviados ao servidor levam o cabeçalho `X-Cliente: Bandeja`, que os distingue dos pedidos de outros sites.

### 1.9.3 — 2026-12-10

- Mensagens do log em linguagem formal ("novamente" no lugar de "de novo").

### 1.9.2 — 2026-11-17

**Sem símbolos de texto.** O status no topo do menu ("No ar · banco conectado" ou "Servidor fora do ar") perdeu a bolinha; a cor do texto continua indicando o estado.

### 1.9.1 — 2026-11-16

**Diagnóstico da inicialização automática sem falso alarme.** A tarefa de outra pasta (por exemplo, outro sistema instalado no mesmo computador) só gera aviso quando nenhuma tarefa abre a pasta deste sistema. Quando a inicialização deste sistema está configurada, as demais tarefas aparecem apenas como informação, com a observação de que não interferem.

### 1.9.0 — 2026-11-16

**Diagnóstico da inicialização automática no `relatorio.log`.**

Cerca de 30 segundos depois de abrir, a bandeja consulta o Agendador de Tarefas e a pasta Inicializar e grava no `relatorio.log` (linhas `[TRAY] Inicializacao automatica: ...`):

- a tarefa encontrada, com o estado, o usuário, os gatilhos, a última execução e o resultado dela;
- **avisos** quando o sistema não vai iniciar com o Windows para quem está usando o computador:
  - a tarefa é de outro usuário;
  - a tarefa abre o sistema de outra pasta;
  - o `launcher.vbs` da tarefa não existe mais;
  - a tarefa está desabilitada;
  - não há tarefa nem atalho de inicialização.

Somente leitura: nada é criado, alterado ou apagado.

### 1.8.4 — 2026-11-13

**Novo nome do projeto: Central de Relatórios FDB.** *Ferramentas → Informações do sistema* termina com "Central de Relatórios FDB - criado e mantido por Ruda Gabriel". O arquivo continua 100% ASCII, com os acentos como `\uXXXX`.

### 1.8.3 — 2026-11-12

**Projeto autônomo e neutro; créditos do autor explícitos.**

Saíram as menções a outros projetos e ao fabricante do PDV (o sistema de origem passa a ser chamado de "PDV"). Ficaram só o nome do arquivo do banco (`xxx.FDB`) e as pastas de instalação, necessários para achar o banco sozinho. *Ferramentas → Informações do sistema* termina com "Relatórios FDB - criado e mantido por Ruda Gabriel". Nenhuma mudança de comportamento.


### 1.8.2 — 2026-11-05

**"Sair" mostra uma notificação em vez da caixa com OK.**

Ao encerrar o servidor pela bandeja, aparece uma notificação perto do relógio ("Servidor encerrado"), sem precisar clicar em OK. O ícone continua visível por 6 s para a notificação aparecer inteira e então some. O verificador do banco é parado para nenhum outro aviso substituir o de encerramento, e um segundo clique em "Sair" nesse intervalo é ignorado.

### 1.8.1 — 2026-11-05

**Mensagens da bandeja mais formais e com acentos.**

Janelas de erro e balões ("Nao foi possivel...", "Atencao", "Duplo clique para abrir") passaram a ter acentuação correta e linguagem formal. O arquivo continua 100% ASCII: os acentos vão como `\uXXXX`, convertidos por `L()` ou, nas mensagens anteriores à definição de `L()`, por `[regex]::Unescape`. Nenhuma mudança de comportamento.


### 1.8.0 — 2026-11-04 12:00

**Ícone da bandeja com transparência e mais threads de E/S.**

- **Ícone da bandeja sem bordas pretas.** O ícone era convertido com `Bitmap.GetHicon()`, que descarta a transparência suave e fazia o Windows pintar a borda de preto. Agora é montado como um `.ico` de verdade (32 bits com canal alfa) em vários tamanhos (16 a 64 px), e o Windows escolhe o certo para o DPI da tela. Vale para o ícone padrão e para o `favicon.png` personalizado, que também mantém a proporção.
- O servidor é iniciado com mais threads de E/S (`UV_THREADPOOL_SIZE=16`).

### 1.7.1 — 2026-11-04 10:00

**O servidor volta a iniciar sozinho com o Windows.**

- Na 1.7.0, a porta passou a ser testada só por conexão, com 2 s de espera. No Windows, uma porta **fechada** demora cerca de 2 s para recusar a conexão.
  - Ao ligar o computador, a porta saía "incerta", e a bandeja registrava "Porta ja estava ocupada ao iniciar - assumindo servidor ja rodando" sem iniciar o servidor.
  - O vigia também não iniciava em porta incerta. Só "Reiniciar servidor" resolvia.
- Agora a porta é testada pela lista do próprio Windows de quem está escutando (`GetActiveTcpListeners`): a resposta é imediata, sem tempo de espera e sem precisar de administrador. A conexão fica só como reserva, com 3 s.
- Rede de segurança: se a porta continuar "incerta" por 3 checagens seguidas (~30 s) com o servidor fora do ar, o vigia inicia o servidor mesmo assim. Se outro servidor já ocupa a porta, o novo só se encerra.

### 1.7.0 — 2026-10-30 10:00

**Fim dos reinícios falsos do servidor em máquina lenta.**

O vigia (watchdog) da bandeja reiniciava o servidor sem necessidade, a cada minuto ou a cada poucos segundos, quando a máquina estava carregada. Havia três causas:

- **Porta "sem resposta" contada como livre.** Com a máquina lenta, o teste de porta (0,5 s) não recebia resposta, e o vigia achava que o servidor não existia e abria **outro**. Esse outro se encerrava na hora ("porta já em uso") e o aviso "Servidor reiniciado automaticamente" se repetia **a cada 10 s**.
  - Correção: agora o teste tem três estados (livre, ocupada, incerto) e espera 2 s. "Incerto" nunca abre outro servidor.
- **Checagem de vida apertada demais.** Eram 0,5 s para conectar e 3 s para o HTTP, via `Invoke-WebRequest`, que consulta o proxy do Windows a cada chamada. Com 3 falhas (~30 s), o servidor era morto mesmo estando só lento.
  - Correção: agora são 2 s para conectar e 6 s para responder (`HttpWebRequest` sem proxy), e o reinício só acontece depois de **6 checagens seguidas (~60 s)** sem resposta.
- **Sem diagnóstico.** Agora o log registra:
  - o motivo de cada falha da checagem ("porta sem resposta", "sem resposta HTTP em N ms");
  - quando o servidor volta a responder;
  - quando o Node termina, o **código de saída** e quanto tempo ficou no ar.
- **Freio contra quedas em sequência:** se o servidor cair 3 vezes logo depois de iniciar (menos de 30 s no ar), a bandeja espera 1 minuto antes de tentar novamente e avisa uma vez, em vez de reiniciar sem parar.

### 1.6.1 — 2026-10-28 21:00

- Dispositivos conectados: a coluna "Nome do aparelho" mostra o apelido, com o nome real entre parênteses (ex.: `Celular do Caixa 1 (iphone-xr)`).

### 1.6.0 — 2026-10-24 01:30

**Preferências por aparelho na janela "Dispositivos conectados".**

- Nova coluna **Preferências**: "padrão do servidor" ou "próprias: …".
- Botão **"Configurações do aparelho..."** (ou duplo clique): abre o relatório nesta máquina já com as preferências daquele aparelho para editar. Botão **"Voltar ao padrão"** apaga as preferências próprias dele, com confirmação.
- Rodapé refeito com layout automático. Os botões apareciam cortados e sem texto com a escala da tela em 125%/150%.
- A seleção da lista é mantida entre as atualizações automáticas (a cada 5 s).
- "Editar configurações..." abre o navegador quando nenhuma tela desta máquina recebe o pedido (os celulares não recebem mais).

### 1.5.2 — 2026-10-23 23:30

**Cabeçalho do menu sem corte.**

- Status ("No ar · banco conectado") e contagem ("1 tela aberta · 0 aparelhos na rede") em duas linhas, e a largura do menu é recalculada depois de atualizar o texto — antes a linha única saía cortada.

### 1.5.1 — 2026-10-23 22:00

**QR code.**

- Novo item **Abrir no celular (QR code)...**: abre a página `/qr` do servidor, com o QR code do endereço desta máquina na rede, para escanear com o celular.

### 1.5.0 — 2026-10-23 21:00

**Menu completo, com ícones.**

- Todas as opções, em grupos:
  - cabeçalho com o nome do sistema e status ao vivo (servidor no ar, banco conectado, telas abertas, aparelhos na rede);
  - **Abrir relatório** e **Abrir em nova aba do navegador**;
  - **Atualizar dados de hoje** e **Gerar por período...**;
  - **Telas abertas** (submenu): trazer o relatório para frente, recarregar todas as telas, enviar aviso para as telas, tema das telas (lista lida do servidor);
  - **Dispositivos conectados...** — janela com nome do aparelho, IP, tipo, sistema, navegador, telas, horários, requisições e rotas; atualiza a cada 5 s;
  - **Configurações** (submenu): editar configurações, selecionar banco (FDB), status do banco de dados;
  - **Ferramentas** (submenu): informações do sistema, copiar endereço de acesso (para abrir em outro PC ou celular), abrir pasta do sistema, abrir o log, acompanhar o log ao vivo, cliente da API (`api.ps1`), programas (lista do `config.json`);
  - **Reiniciar servidor** e **Sair** (como antes).
- Ícones vetoriais coloridos — os mesmos SVG (Lucide) do relatório, desenhados por um leitor de SVG embutido (C# compatível com o PowerShell 5.1), nítidos em qualquer escala de tela; menu com fundo branco, destaque azul-claro e textos com acento (o arquivo continua 100% ASCII). Sem `favicon.png`, a bandeja usa um ícone próprio em vez do genérico do Windows.
- Se o visual não puder ser montado (C# bloqueado na máquina, por exemplo), o menu funciona igual, só sem ícones — registrado no log como aviso.

### 1.4.1 — 2026-10-07 22:30

**Correcoes da varredura de bugs.**

- Mutex abandonado (tray anterior morto sem liberar) era tratado como "outra instancia rodando" e o icone nao subia mais; agora e' adquirido.
- "Reiniciar servidor" so' anuncia sucesso se o processo novo continua vivo apos 2 s (antes bastava o Start retornar, mesmo com a porta ocupada).
- Data e hora do log tiradas do MESMO instante (virada da meia-noite).

### 1.4.0 — 2026-10-05 22:30

**Encerramento com mensagem clara.**

"Sair" e "Reiniciar servidor" matavam o processo direto (taskkill /F): o servidor nao tinha chance de registrar nada no log nem avisar as telas abertas, e o icone simplesmente sumia. Agora o tray pede o encerramento ordenado (/api/encerrar - servidor registra no relatorio.log e mostra o aviso "Servidor encerrado" nos relatorios abertos), espera ate 5 s e so' entao usa taskkill como ultimo recurso. Ao sair, mostra uma janela confirmando que o servidor foi encerrado e como inicia-lo novamente.

### 1.3.0 — 2026-10-05 16:24

**Credenciais do Firebird repassadas ao servidor por variavel de ambiente (RELATORIO_FB_USER / RELATORIO_FB_PASS) em vez de "--user X --pass Y" na linha de comando.**

a linha de comando de qualquer processo e' visivel a todos os usuarios da maquina (Gerenciador de Tarefas, wmic), e uma senha com espaco quebrava os argumentos (ia sem aspas). servidor-relatorio.js v2.9.0+ le essas variaveis.

### 1.2.4 — 2026-08-12 21:30

**Revisao no eixo precisao (etapa 5/6).**

- "Sair" usava Kill(), que encerra APENAS o processo do servidor. Os subprocessos criados por ele (geracoes de relatorio em andamento) continuavam vivos, orfaos, segurando conexao com o Firebird e invisiveis para quem acabou de sair do sistema. Trocado por taskkill /F /T, que derruba a arvore inteira -- exatamente o que o "Reiniciar servidor" ja fazia neste mesmo arquivo. A divergencia entre os dois caminhos era descuido, nao intencao.
- O encerramento manual passou a ser registrado no log.

---

## `instalar-na-inicializacao.bat`

Instalador da inicialização automática.

### 1.18.1 — 2027-01-01

Correções encontradas ao executar o instalador em um Windows de verdade, pelo GitHub Actions.

- **Pasta com parênteses no nome:** em uma pasta como `central-relatorios (1)`, nome comum quando o arquivo é baixado duas vezes, a janela fechava sem instalar nada.
- **Permissão de Administrador em pasta com "&" ou colchetes no nome, ou com parênteses em um caminho sem nenhum espaço**, como `C:\relatorios(1)`: depois de aceito o pedido de permissão, a janela nova fechava em seguida, sem instalar nada. O Windows descarta as aspas do caminho ao abrir um `.bat` com essa permissão; agora, quem a recebe é o Prompt de Comando, que abre o instalador com o caminho completo.
- **Pasta de rede:** cada execução deixava no Windows mais uma unidade temporária (`Z:`, `Y:` etc.) apontando para a pasta do sistema. Ela é devolvida em seguida.
- **Nome do sistema com barra, dois pontos, aspas ou outro sinal que o Windows recusa em nome de arquivo** (`\ / : * ? " < > |`): em uma "Loja 24/7", a tarefa agendada não era criada, e a instalação parava antes de liberar a porta e de ligar o servidor. Na tarefa, no atalho e no firewall, cada sinal vira um traço ("Loja 24-7"); na tela, o nome não muda.
- **Nome do sistema com colchetes**, como "Loja [Centro]": a tarefa agendada completa é mantida (`_criar-tarefa.ps1` 1.3.1), e a básica, usada quando a completa não pode ser criada, recebe os ajustes de bateria e de limite de tempo.
- **Pasta com apóstrofo no nome**, como `Loja d'Oeste`: quando a tarefa completa não podia ser criada, a básica era criada sem erro, mas não abria o sistema, porque o `schtasks` do Windows lê o apóstrofo como aspas. Nesse caso, o instalador usa o atalho na pasta Inicializar.
- **Respostas enviadas por outro programa** chegam às perguntas: o comando que ajusta a acentuação da janela as descartava.
- As mensagens sobre a instalação do Node.js citam o arquivo de registro que existe (`%TEMP%\node-install-log.txt`). Com a permissão recusada, a orientação é executar o instalador novamente e responder *Sim*.

### 1.18.0 — 2027-01-01

- **Acesso pelo Tailscale garantido.** Desde a 1.17.0, a porta fica liberada só em redes privadas e de domínio. O Windows pode marcar a rede do Tailscale como pública, e quem acessa por ele ficaria de fora. O instalador passa a criar uma segunda regra, para a mesma porta, só para os endereços do Tailscale (`100.64.0.0/10`) e em qualquer tipo de rede; a rede de um hotel ou café continua sem acesso. A regra é refeita a cada instalação, mesmo que o nome do sistema ou a porta tenha mudado, e sai com o `remover-inicializacao.bat`.
- O aviso de rede marcada como pública não considera mais a rede do próprio Tailscale e informa que o acesso por ele continua.
- **Falha do auxiliar com mensagem própria.** Quando o `_config-instalador.js` não conseguia ser executado (antivírus, Node.js com defeito, disco cheio), a mensagem culpava o `config.json`, que podia estar íntegro, e sugeria renomeá-lo. Agora ela informa o código da falha e o que conferir. Nos dois casos, nada é alterado.

### 1.17.0 — 2027-01-01

**Configurações preservadas e firewall fechado em redes públicas.**

- **`config.json` com problema:** com o arquivo vazio ou com erro, o nome era pedido novamente e o arquivo era regravado só com nome e porta, sem o PIN, o banco e a senha do Firebird. A leitura e a gravação passam para o auxiliar `_config-instalador.js`, com as regras do servidor: vale a cópia `config.json.bak` e, sem ela, o instalador para, explica o que fazer e não altera nada.
- **Nome da instalação nova:** o nome era gravado por um script temporário montado dentro de um bloco entre parênteses, com parênteses sem escape. O `cmd` os interpreta como o fim do bloco, o que pode interromper a instalação logo depois de o nome ser digitado. Esse trecho deixou de existir.
- **Firewall só em redes privadas e de domínio:** antes, a porta ficava liberada em qualquer rede, inclusive na de um hotel ou café. A regra antiga é substituída, assim como as que este instalador criou para a mesma porta com outro nome do sistema. **Efeito:** em uma rede marcada como pública no Windows (o mais comum em redes novas), os outros aparelhos não abrem o relatório até ela ser marcada como privada; o instalador avisa e mostra o caminho. Quem já instalou só passa para a regra nova ao executar o instalador novamente.
- Ao final, recomenda definir um PIN de acesso, que continua desligado por padrão.

### 1.16.2 — 2026-12-10

- Comentário em linguagem formal ("novamente" no lugar de "de novo"); nenhuma mudança de comportamento.

### 1.16.1 — 2026-12-04

O `node-firebird` passa a ser instalado na versão fixa **2.21.0**, a mesma do `package.json` e do `node-firebird.bat`, com `--no-save` para não alterar arquivos da pasta. Antes, quando o módulo faltava, era instalada a versão mais nova do momento. Quando o módulo já existe, a instalação continua sendo pulada.

### 1.16.0 — 2026-11-16

**A tarefa passa a ser do usuário que usa o computador.**

- **Problema:** o instalador roda como Administrador. Quando o pedido de permissão do Windows (UAC) era respondido com **outra conta** (por exemplo, um usuário comum digitando a senha de um administrador), a tarefa agendada ficava registrada para essa conta de administrador. No logon do usuário da loja ela não disparava, e o sistema precisava ser aberto manualmente.
- **Correção:**
  - a tarefa, completa ou básica, é registrada para o usuário da sessão aberta no computador (o dono do `explorer.exe` dessa sessão), com o auxílio do `_criar-tarefa.ps1` 1.3.0;
  - sem o auxiliar, continua a conta da janela, como antes;
  - o usuário escolhido aparece na tela e no `relatorio.log` (`[INSTALL] Usuario da tarefa: ...`).
- Quem já instalou nessa situação precisa executar o instalador novamente.

### 1.15.2 — 2026-11-05

**Bandeja aberta sem Administrador.**

O instalador roda elevado e, no fim, abria o `launcher.vbs` direto, então a bandeja e o servidor herdavam o privilégio de Administrador. Por isso o removedor, sem UAC, dizia "Nenhum processo do relatório estava em execução". Agora a bandeja é iniciada pela própria tarefa agendada (`schtasks /run`, que roda como usuário comum) ou, sem tarefa, pelo Explorer, que também abre sem elevação.


### 1.15.1 — 2026-11-05

**Inicialização sem janela.**

O resumo final explica a ação da tarefa (montada pelo `_criar-tarefa.ps1` 1.2.0, sem a janela do PowerShell).


### 1.15.0 — 2026-11-04

**Sem bootstrap.vbs (falso positivo do Defender).**

O `bootstrap.vbs` saiu do projeto: nada mais é copiado para `%LOCALAPPDATA%`; a pasta `RelatoriosBootstrap` antiga é apagada (por nome, e a pasta só se ficar vazia). A tarefa completa espera o `launcher.vbs` na rede; a tarefa básica (`schtasks`) e o atalho da pasta Inicializar abrem o `launcher.vbs` direto.

### 1.14.1 — 2026-10-29

**Primeira instalação do Node.js.**

- Num computador sem Node, a 1ª execução parava em "Node.js não foi instalado corretamente" e só a 2ª funcionava: o `PATH` da janela era relido só do sistema e sem expandir variáveis (`%SystemRoot%`), e o PATH do usuário ficava de fora. Agora procura nas pastas conhecidas do Node, relê o PATH do sistema e do usuário (expandidos) e espera até 30 s pelo instalador do Node terminar.
- Cria `%APPDATA%\npm` antes do `npm install` (num Node recém-instalado o npm falhava com `ENOENT`).

### 1.14.0 — 2026-10-29

**Microsoft Defender e o bootstrap.**

- `launcher.path` gravado em UTF-16 (por variável de ambiente, sem escape): o `bootstrap.vbs` 1.2.0 lê direto, sem `ADODB.Stream` (o Defender acusava a versão anterior como `Trojan:Script/ObfusScript.A!ml`).
- Confere o bootstrap novamente 2 s depois da cópia (o antivírus apaga em seguida) e, se ele sumiu, explica a causa e como restaurar.
- Alternativa sem tarefa agendada: atalho `.lnk` na pasta Inicializar (em vez de um `.vbs` gerado, outro padrão que antivírus costuma bloquear).

### 1.13.1 — 2026-10-07 22:30

**Acentos (nome e caminhos).**

- O nome do sistema ia para o config.json por um .ps1 temporario gravado em UTF-8 (chcp 65001) que o PowerShell 5.1 le como ANSI: "Farmacia" com acento virava lixo. Agora nome e caminho vao por variavel de ambiente (Unicode, sem escape).
- O atalho da pasta Inicializar (alternativa a tarefa) gravava o caminho do bootstrap em UTF-8 dentro de um .vbs, que o wscript le como ANSI: perfil com acento nunca iniciava. Agora o .vbs monta o caminho na hora com %%LOCALAPPDATA%%. O bootstrap.vbs v1.1.0 le o launcher.path em UTF-8.
- Removido o rotulo :bootstrap_ok duplicado ("Bootstrap criado" saia 2x).

### 1.13.0 — 2026-10-07 10:00

**Tarefa agendada com a configuracao completa (via _criar-tarefa.ps1, ao lado deste .bat).**

dispara "Ao fazer logon" de qualquer usuario E "Ao inicializar"; nenhuma condicao (ocioso, energia AC, reativar, rede); executa por demanda, executa assim que possivel se a inicializacao foi perdida, reinicia a cada 1 min ate 99x em caso de falha, sem limite de tempo, forca a interrupcao e nunca inicia uma segunda instancia. Sem o auxiliar (ou se ele falhar), cria a tarefa basica pelo schtasks como antes. NOVO ARQUIVO NECESSARIO: _criar-tarefa.ps1 na pasta do sistema.

### 1.12.0 — 2026-10-06 16:30

**Tarefa agendada roda IMEDIATAMENTE no logon (inclusive no logon automatico logo apos ligar o computador).**

removido o atraso de 2 min (/delay 0002:00). A espera pela pasta de rede continua garantida pelo bootstrap.vbs (ate 30 min). Alem disso a tarefa deixa de ter os padroes do schtasks que podiam segura-la: "so iniciar na energia AC" (notebook na bateria nunca iniciava), "parar se passar para bateria" e limite de execucao de 72 h.

### 1.11.2 — 2026-10-06 10:00

**A mensagem final indica o remover-inicializacao.bat (remove tarefa, atalho, registro e bootstrap) em vez do comando schtasks, que so' apagava a tarefa.**

### 1.11.1 — 2026-10-05 17:30

**O nome do sistema perdia TODOS os espacos ("Loja Silva" virava "LojaSilva") no titulo, no nome da tarefa agendada, do atalho e da regra de firewall.**

o "!APP_NAME: =!" que so' deveria TESTAR se o nome estava vazio sobrescrevia a propria variavel. Agora o teste usa uma variavel separada, e a tarefa/atalho/regra com o nome antigo (sem espacos) sao removidos para nao ficarem duplicados.

### 1.11.0 — 2026-08-12 22:30

**bootstrap.vbs deixou de ser GERADO e passou a ser COPIADO.**

- Gerar o arquivo linha a linha com "echo" exigia escapar ( ) & < > e conviver com as regras de expansao do cmd. Falhou de tres formas diferentes em producao: bloco fechando cedo (arquivo pela metade e codigo aparecendo na tela), BOM que o wscript recusa (800A0408) e escapes vazando ("Erro de sintaxe" na linha 6, 800A03EA -- o erro apontava o caractere 54 de uma linha que so' deveria ter 52).
- Agora bootstrap.vbs e' arquivo do projeto, versionado como qualquer outro, e o instalador so' faz "copy". Copiar nao tem escape, nem expansao, nem encoding a definir -- elimina a classe inteira de falhas.
- O caminho do launcher (unico dado dinamico) vai em "launcher.path", arquivo texto de uma linha gravado com um echo simples ao lado do bootstrap, que o le em tempo de execucao.
- Removido o bloco de fallback do CMD (21 linhas): era codigo morto que reproduzia a mesma geracao fragil.
- launcher.path tambem e' apagado junto com o bootstrap antigo.
- NOVO ARQUIVO NECESSARIO: bootstrap.vbs deve estar na pasta do sistema.

---

## `_config-instalador.js`

Auxiliar do instalador (leitura e gravação do `config.json`).

### 1.1.0 — 2027-01-01

- Nova ação `nome-arquivo`: devolve o nome do sistema sem os sinais que o Windows recusa em nome de arquivo e de tarefa agendada. O instalador a usa para a tarefa, o atalho e as regras do firewall.
- As ações `nome` e `porta` passam a servir também aos atalhos `gerar_relatorio_*.bat`.

### 1.0.0 — 2027-01-01

**Primeira versão.** Informa ao instalador o nome do sistema e a porta e grava o nome digitado, com as mesmas regras do servidor: uma configuração que não pode ser usada nunca é regravada só com nome e porta. Vale a cópia `config.json.bak`; sem ela, nada é alterado e o instalador para. A gravação é feita em um arquivo temporário, confirmada no disco e só então trocada. As mensagens nunca citam o conteúdo do arquivo.

---

## `_criar-tarefa.ps1`

Auxiliar do instalador (tarefa agendada).

### 1.3.1 — 2027-01-01

- **Nome do sistema com colchetes**, como "Loja [Centro]": a tarefa completa era criada, mas a conferência não a encontrava, porque o PowerShell lia os colchetes como curinga, e o instalador a trocava pela tarefa básica, que só dispara no logon.

### 1.3.0 — 2026-11-16

**Tarefa do usuário da sessão, e não da janela elevada.**

- A tarefa usa o usuário informado em `-Usuario` ou, sem ele, o dono do `explorer.exe` da sessão em que o instalador está rodando. Só se nenhum dos dois for encontrado usa a conta da janela.
- Quando a janela elevada é de outra conta, a tela avisa e informa para qual usuário a tarefa foi criada.
- O resumo final mostra o usuário gravado na tarefa.
- Novo parâmetro `-SoUsuario`: apenas informa o usuário da sessão. O instalador o usa também na tarefa básica do `schtasks`.

### 1.2.0 — 2026-11-05

**Inicialização 100% silenciosa.**

O `powershell -WindowStyle Hidden` da 1.1.0 ainda mostrava uma janela preta por um instante no logon (o console é criado antes de ser escondido). Agora:

- **Pasta local (disco fixo):** a tarefa abre `wscript.exe //B //Nologo "launcher.vbs"` direto. Não aparece nenhuma janela e não há espera, porque o disco local está sempre pronto.
- **Pasta de rede, unidade mapeada ou desconhecida:** a espera de até 30 min roda dentro de `conhost.exe --headless`, um console sem janela (Windows 10 1809 ou mais novo). Em Windows mais antigo, continua o PowerShell oculto.

A mensagem do instalador informa qual dos dois modos foi usado.


### 1.1.0 — 2026-11-04

**A tarefa espera a rede sozinha (sem bootstrap.vbs).**

A ação da tarefa agora é o PowerShell oculto, que espera até 30 min (120 × 15 s) o `launcher.vbs` aparecer e o abre pelo `wscript`. O comando termina com o marcador `#RelatoriosAguardaRede`, que o removedor usa para reconhecê-lo. Parâmetro `-Bootstrap` trocado por `-Launcher` (caminho absoluto, sem `%`; apóstrofo escapado).

### 1.0.0 — 2026-10-07 10:00

**Primeira versao.**

---

## `bootstrap.vbs`

Bootstrap do logon.

### Removido — 2026-11-04

**Arquivo excluído do projeto.**

Mesmo simplificado, o Microsoft Defender continuava acusando o arquivo (`Trojan:Script/Sabsik.FL.A!ml`, falso positivo do modelo de aprendizado de máquina) no `.zip` baixado do GitHub. A espera pela pasta de rede passou para a própria tarefa agendada (`_criar-tarefa.ps1` 1.1.0) e o instalador 1.15.0 apaga a cópia antiga em `%LOCALAPPDATA%\RelatoriosBootstrap`.

### 1.2.0 — 2026-10-29

**Código simplificado e legível (Microsoft Defender).**

O Defender classificava a versão anterior como `Trojan:Script/ObfusScript.A!ml` (falso positivo do modelo de aprendizado de máquina) e apagava o arquivo do `.zip` e da cópia do instalador. Reescrito sem `ADODB.Stream`, sem montar texto com `Chr`/`ChrW`, sem `On Error Resume Next` geral e sem abrir o launcher em janela oculta. Mesmo comportamento: espera até 30 min pela pasta do sistema e abre o `launcher.vbs`. O `launcher.path` agora é lido em UTF-16 (gravado pelo instalador 1.14.0) ou ANSI (versões antigas).

### 1.1.0 — 2026-10-07 22:30

**launcher.path lido em UTF-8.**

O instalador roda com "chcp 65001" e grava o arquivo em UTF-8; aqui ele era lido como ANSI, e um caminho com acento (C:\Relatorios com acento, perfil "Usuário" com acento) nunca era encontrado: o servidor nao subia no logon. Le em UTF-8 (ADODB.Stream) e, se o arquivo nao existir assim, tenta tambem a leitura antiga (ANSI) - cobre launcher.path gravado por versoes anteriores.

### 1.0.0 — 2026-08-12 22:30

**Criado como arquivo estatico do projeto, substituindo a geracao dinamica por echo em instalar-na-inicializacao.bat.**

---

## `launcher.vbs`

Launcher.

### 1.0.2 — 2026-11-12

**Comentários atualizados.** O cabeçalho ainda citava o `bootstrap.vbs`, que saiu do projeto na 1.15.0 do instalador. Agora descreve a cadeia atual: a tarefa agendada abre o `launcher.vbs` direto e, em pasta de rede, espera até 30 min por ele. Nenhuma mudança de código.


### 1.0.1 — 2026-08-07 20:35

**Etapa 4/6 (eixo precisao).**

Removidos todos os caracteres nao-ASCII (travessao e seta, que estavam apenas em comentarios). Mesma classe de risco ja corrigida nos .ps1 e .bat do projeto: wscript.exe le arquivos .vbs sem BOM usando a code page do sistema, e bytes multi-byte de UTF-8 podem ser reinterpretados de forma incorreta, corrompendo o parsing do script a partir dali. Arquivo agora 100% ASCII, como todo o resto do projeto.

---

## `remover-inicializacao.bat`

Removedor da inicialização automática.

### 1.0.3 — 2027-01-01

- **Pasta com parênteses no nome:** em uma pasta como `central-relatorios (1)`, a janela fechava sem remover nada.
- **Sem resposta, termina:** aberto por outro programa, sem ninguém para responder, o removedor repetia a pergunta sem parar. Agora, depois de 5 tentativas sem S nem N, ele termina sem remover nada e informa isso (código de saída 1).
- A resposta enviada por outro programa chega à pergunta: o comando que ajusta a acentuação da janela a descartava.

### 1.0.2 — 2027-01-01

- Texto atualizado: a regra de firewall do Tailscale também é removida; a da rede local continua.

### 1.0.1 — 2026-11-12

**Texto atualizado.** A lista do que é removido dizia "bootstrap local" como se ainda existisse. Agora diz "pasta antiga `%LOCALAPPDATA%\RelatoriosBootstrap`, se existir" (só existe em instalações anteriores à 1.15.0 do instalador). Nenhuma mudança de comportamento.


### 1.0.0 — 2026-10-06 10:00

**Primeira versao.**

Mantem CRLF e somente ASCII - edite com editor que preserve CRLF.

---

## `_remover-inicializacao.ps1`

Auxiliar do removedor.

### 1.3.1 — 2027-01-01

- Reconhece a tarefa agendada e a regra de firewall de um sistema com sinais que o Windows recusa em nome de arquivo, como "Loja 24/7", criadas pelo instalador com um traço no lugar de cada um.
- Remove a tarefa agendada de um sistema com colchetes no nome, como "Loja [Centro]": antes, ela não era encontrada.
- Em pasta com colchetes no nome, as linhas `[REMOVER]` voltam a ser gravadas no `relatorio.log` da própria pasta, e o pedido de permissão de Administrador funciona.
- Com alguma pendência, a mensagem final orienta a executar novamente e aceitar o pedido de permissão do Windows.

### 1.3.0 — 2027-01-01

- **Remove a regra de firewall do Tailscale**, criada pelo instalador a partir da versão 1.18.0. Ela é reconhecida pelo nome, com a porta ou o nome do sistema da própria pasta, para não afetar outra instalação no mesmo computador. A regra da rede local continua, como antes.

### 1.2.2 — 2027-01-01

- O pedido de encerramento leva o cabeçalho `X-Cliente`, que o distingue dos pedidos de outros sites.
- Com o `config.json` vazio ou com erro, o nome e a porta vêm da cópia `config.json.bak`.

### 1.2.1 — 2026-12-10

- Mensagem em linguagem formal ("novamente" no lugar de "de novo").

### 1.2.0 — 2026-11-05

**Processos abertos como Administrador e avisos mais claros.**

- Se, depois de encerrar os processos, o servidor ainda responde na porta, ou se existe `node.exe` cuja linha de comando não pode ser lida (processo elevado), a parte de processos vai para a etapa com permissão de Administrador (UAC).
- O que depende de Administrador aparece como `[ADMIN] … será feito com permissão de Administrador`, e não mais como `[FALHA]`.
- A mesma tarefa não aparece duas vezes, e as mensagens do Windows não trazem mais a linha em branco extra.


### 1.1.0 — 2026-11-04

**Reconhece a espera embutida na tarefa.**

Tarefas, atalhos e o PowerShell que aguarda a rede com o marcador `#RelatoriosAguardaRede` também são removidos/encerrados (antes do launcher, para não religar o tray no meio da remoção). A pasta antiga `RelatoriosBootstrap` continua sendo limpa.

### 1.0.1 — 2026-10-07 22:30

**Data e hora do log do MESMO instante.**

### 1.0.0 — 2026-10-06 10:00

**Primeira versao.**

---

## `_instalar-node.ps1`

Instalador do Node.js.

### 1.3.1 — 2027-01-01

- **Pasta com colchetes no nome:** em uma pasta como `Relatorios [loja]`, o pedido de permissão de Administrador e a instalação falhavam, porque o PowerShell lê a pasta atual como curinga ao abrir um programa. O nome do sistema volta a aparecer no título da janela.

### 1.3.0 — 2026-10-05 16:24

**Revisao completa.**

- Integridade: o MSI baixado era executado como Administrador sem nenhuma verificacao. Agora o SHA-256 e' conferido contra o SHASUMS256.txt oficial da mesma versao; sem acesso a ele, exige assinatura digital (Authenticode) valida do arquivo.
- Auto-elevacao: a instancia nao elevada sempre saia com codigo 0, mesmo quando a elevada falhava - os .bat seguiam como se o Node estivesse instalado. Agora o codigo de saida da instancia elevada e' repassado.
- Node.js 20 (fim de suporte em abril/2026) trocado pela LTS 22.22.0.
- Read-Host protegido: os .bat chamam este script com -NonInteractive, onde Read-Host lanca erro em vez de esperar o ENTER.

### 1.2.1 — 2026-08-07 15:30

**Prevencao (causa raiz encontrada em iniciar-tray.ps1, mesma familia de risco).**

- Havia um travessao Unicode dentro de um Write-Log real (nao em comentario) na secao de download do MSI. Windows PowerShell 5.1 nao assume UTF-8 por padrao para .ps1 sem BOM - pode reinterpretar bytes multi-byte incorretamente e corromper o parsing do script a partir dali. Removidos todos os caracteres nao-ASCII do arquivo; agora 100% ASCII. Ver changelog de iniciar-tray.ps1 v1.2.2 para o caso concreto que motivou essa checagem em todos os .ps1 do projeto.

---

## `node-firebird.bat`

Instalador do node-firebird.

### 1.2.1 — 2027-01-01

- O título da janela mostra o nome do sistema também em pasta com apóstrofo no nome.
- **Pasta de rede aberta pelo endereço** (`\\servidor\pasta`, sem uma letra de unidade): o módulo era instalado na pasta do Windows, ou a instalação falhava por falta de permissão. Agora ele vai para a pasta do sistema.

### 1.2.0 — 2026-12-04

O `node-firebird` passa a ser instalado na versão fixa **2.21.0**, a mesma declarada no `package.json` e no `package-lock.json`, com `--no-save` para não alterar arquivos da pasta. Antes, cada instalação recebia a versão mais nova disponível no momento. Quando o módulo já existe, a instalação continua sendo pulada; as máquinas que já funcionam não são atualizadas à força.

### 1.1.1 — 2026-08-08 05:10

**Quebras de linha convertidas para CRLF, a convencao correta do Windows.**

Estes arquivos estavam com LF puro; funcionavam porque so' usam "goto", mas "call :label" quebra nesse formato (ver instalar-na-inicializacao.bat v1.8.1). Padronizado em todo o projeto para evitar a armadilha em edicoes futuras. Se for editar, use um editor que preserve CRLF.

---

## `gerar_relatorio_do_dia.bat`

Atalho: relatório do dia.

### 1.4.4 — 2027-01-01

- **Pasta com parênteses no nome:** em uma pasta como `central-relatorios (1)` e com o servidor desligado, a janela fechava sem abrir o relatório.
- **Pasta com apóstrofo no nome:** a porta e o nome do `config.json` não eram lidos, e o atalho procurava o servidor na porta padrão 7734.
- A porta e o nome passam a ser lidos pelo auxiliar `_config-instalador.js`, com as regras do servidor: com o `config.json` vazio, com erro ou em uso, vale a cópia `config.json.bak`.
- **Pasta de rede aberta pelo endereço** (`\\servidor\pasta`, sem uma letra de unidade): o atalho parava em "node-firebird instalado mas não reconhecido", porque o Prompt de Comando não usa um endereço desses como pasta atual.

### 1.4.3 — 2026-12-04

O `node-firebird` passa a ser instalado na versão fixa **2.21.0**, a mesma do `package.json` e do `node-firebird.bat`, com `--no-save` para não alterar arquivos da pasta. Antes, quando o módulo faltava, era instalada a versão mais nova do momento. Quando o módulo já existe, a instalação continua sendo pulada.

### 1.4.2 — 2026-10-05 16:24

**"echo" sem ponto apos instalar o node-firebird imprimia "ECHO is off." / "ECHO desativado." na tela; trocado por "echo." (linha em branco, como no resto do arquivo).**

Mantem CRLF - edite com editor que preserve CRLF.

### 1.4.1 — 2026-08-08 05:10

**Quebras de linha convertidas para CRLF, a convencao correta do Windows.**

Estes arquivos estavam com LF puro; funcionavam porque so' usam "goto", mas "call :label" quebra nesse formato (ver instalar-na-inicializacao.bat v1.8.1). Padronizado em todo o projeto para evitar a armadilha em edicoes futuras. Se for editar, use um editor que preserve CRLF.

---

## `gerar_relatorio_por_data.bat`

Atalho: relatório por data.

### 1.5.2 — 2027-01-01

- **Pasta com parênteses no nome:** em uma pasta como `central-relatorios (1)` e com o servidor desligado, a janela fechava sem abrir o relatório.
- **Pasta com apóstrofo no nome:** a porta e o nome do `config.json` não eram lidos, e o atalho procurava o servidor na porta padrão 7734.
- A porta e o nome passam a ser lidos pelo auxiliar `_config-instalador.js`, com as regras do servidor: com o `config.json` vazio, com erro ou em uso, vale a cópia `config.json.bak`.
- **Usuário do Windows com apóstrofo no nome**, como `D'Ávila`: o servidor ligava, mas o relatório não abria. O endereço passava por um arquivo na pasta temporária, que fica dentro da pasta do usuário; agora o navegador o recebe diretamente.
- Com o `launcher.vbs` ausente, o atalho termina depois do aviso, em vez de abrir uma página que não responde.
- **Pasta de rede aberta pelo endereço** (`\\servidor\pasta`, sem uma letra de unidade): o atalho parava em "node-firebird instalado mas não reconhecido", porque o Prompt de Comando não usa um endereço desses como pasta atual.
- A data enviada por outro programa chega à pergunta: o comando que ajusta a acentuação da janela a descartava.

### 1.5.1 — 2026-12-04

O `node-firebird` passa a ser instalado na versão fixa **2.21.0**, a mesma do `package.json` e do `node-firebird.bat`, com `--no-save` para não alterar arquivos da pasta. Antes, quando o módulo faltava, era instalada a versão mais nova do momento. Quando o módulo já existe, a instalação continua sendo pulada.

### 1.5.0 — 2026-10-05 16:24

**Ano padrao obtido via PowerShell.**

"wmic" foi removido do Windows 11 24H2+, e sem ele o ano ficava com lixo (nao vazio), passando pelo "if not defined". Ano com 2 digitos (ex: 01/03/26) agora vira 2026, e o ano tambem e' validado (2000-2099) antes de montar a URL. Mantem CRLF - edite com editor que preserve CRLF.

### 1.4.1 — 2026-08-08 05:10

**Quebras de linha convertidas para CRLF, a convencao correta do Windows.**

Estes arquivos estavam com LF puro; funcionavam porque so' usam "goto", mas "call :label" quebra nesse formato (ver instalar-na-inicializacao.bat v1.8.1). Padronizado em todo o projeto para evitar a armadilha em edicoes futuras. Se for editar, use um editor que preserve CRLF.

---

## `gerar_relatorio_intervalo.bat`

Atalho: relatório por intervalo.

### 1.5.2 — 2027-01-01

- **Pasta com parênteses no nome:** em uma pasta como `central-relatorios (1)` e com o servidor desligado, a janela fechava sem abrir o relatório.
- **Pasta com apóstrofo no nome:** a porta e o nome do `config.json` não eram lidos, e o atalho procurava o servidor na porta padrão 7734.
- A porta e o nome passam a ser lidos pelo auxiliar `_config-instalador.js`, com as regras do servidor: com o `config.json` vazio, com erro ou em uso, vale a cópia `config.json.bak`.
- **Usuário do Windows com apóstrofo no nome**, como `D'Ávila`: o servidor ligava, mas o relatório não abria. O endereço passava por um arquivo na pasta temporária, que fica dentro da pasta do usuário; agora o navegador o recebe diretamente.
- Com o `launcher.vbs` ausente, o atalho termina depois do aviso, em vez de abrir uma página que não responde.
- **Pasta de rede aberta pelo endereço** (`\\servidor\pasta`, sem uma letra de unidade): o atalho parava em "node-firebird instalado mas não reconhecido", porque o Prompt de Comando não usa um endereço desses como pasta atual.
- As datas enviadas por outro programa chegam às perguntas: o comando que ajusta a acentuação da janela as descartava.

### 1.5.1 — 2026-12-04

O `node-firebird` passa a ser instalado na versão fixa **2.21.0**, a mesma do `package.json` e do `node-firebird.bat`, com `--no-save` para não alterar arquivos da pasta. Antes, quando o módulo faltava, era instalada a versão mais nova do momento. Quando o módulo já existe, a instalação continua sendo pulada.

### 1.5.0 — 2026-10-05 16:24

**Ano padrao obtido via PowerShell.**

"wmic" foi removido do Windows 11 24H2+, e sem ele o ano ficava com lixo (nao vazio), passando pelo "if not defined". Ano com 2 digitos (ex: 01/03/26) agora vira 2026, e o ano tambem e' validado (2000-2099) antes de montar a URL. Mantem CRLF - edite com editor que preserve CRLF.

### 1.4.1 — 2026-08-08 05:10

**Quebras de linha convertidas para CRLF, a convencao correta do Windows.**

Estes arquivos estavam com LF puro; funcionavam porque so' usam "goto", mas "call :label" quebra nesse formato (ver instalar-na-inicializacao.bat v1.8.1). Padronizado em todo o projeto para evitar a armadilha em edicoes futuras. Se for editar, use um editor que preserve CRLF.

---

## `test/executar-testes.bat`

Atalho do Windows para rodar os testes automáticos (`npm test`) com o Firebird simulado.

### 1.1.1 — 2027-01-01

- Funciona em pasta com parênteses no nome, como `central-relatorios (1)`.

### 1.1.0 — 2026-12-04

Os testes foram divididos em vários arquivos (`test/*.test.js`, com os auxiliares em `test/apoio.js`). O atalho roda todos, um arquivo por vez (`--test-concurrency=1`), e passa a exigir o Node.js 22 ou superior, o mesmo que o instalador instala. Mantém CRLF.

### 1.0.0 — 2026-10-05 22:15

**Primeira versão.** Substitui o antigo `bateria-de-testes.bat`, que só funcionava de dentro da pasta `test`, não conferia o Node.js e não mostrava o resumo de aprovados e reprovados nem devolvia código de saída. Agora usa o executor de testes do Node (`node --test`). Mantém CRLF.

---

## `relatorio/` (pasta do relatório clássico)

Partes fixas do relatório clássico, lidas pelo `gerar-relatorio-html.js` a cada geração. O cabeçalho de versão de cada arquivo não vai para a página.

- `estilo.css`: todo o CSS do relatório (temas, tabelas, janelas, impressão e celular).
- `pagina.html`: o HTML fixo (cabeçalho, barras, tabelas e janelas), com marcadores `{{NOME}}` que o gerador preenche.
- `script/`: o script do navegador, em módulos por assunto `NN-nome.js` (juntados em ordem de nome), com marcadores `__GERADOR_NOME__`.

### 1.24.0 — 2026-12-30

- `script/23-pin.js` 1.1.0 e `script/92-configuracoes.js` 1.5.0: campos do PIN de administrador e botões para entrar e sair do modo administrador.

### 1.23.1 — 2026-12-30

- **Topo e soma por vendedor como antes** (`script/55-renderizacao.js` 1.3.1, `estilo.css` 1.13.1): as quantidades e os totais do topo e o "Total por vendedor" voltam a mostrar o dia inteiro, sem borda de destaque e sem o sufixo "(filtro)". O subtítulo da lista continua a mostrar o total da busca.
- **Coluna Tipo centralizada:** a coluna Vendedor passa a ter a largura do maior nome, e a coluna Tipo fica no meio do espaço entre Vendedor e Número.

### 1.23.0 — 2026-12-25

- `estilo.css` 1.13.0: Texto ampliado sem cortes: títulos das colunas em duas linhas, ações da lista quebram de linha, "Fechar" à direita, balões e menu Tema acompanham o tamanho, cartões da visão Detalhada sem reticências e mensagem de lista vazia.
- `script/20-descontos-analise.js` 1.4.4: Excesso de desconto menor que um centavo deixa de gerar alerta.
- `script/55-renderizacao.js` 1.3.0: o topo (com busca, tipo ou vendedor) e o "Total por vendedor" (com busca ou tipo) acompanham o filtro; subtítulo com o total completo desde o início; mensagem quando nada é encontrado.
- `script/60-paineis-e-hud.js` 1.2.0: O tamanho do texto é aplicado até onde a tela comporta; formas de pagamento com acento.
- `script/80-atualizar-sem-recarregar.js` 1.0.2: Refaz o ajuste do tamanho do texto depois de atualizar os dados.
- `script/85-atalhos.js` 1.0.2: "Atualizar" e "Gerar por período" continuam no relatório clássico.
- `script/94-recarga-e-celular.js` 1.3.1: Ajuste do topo disponível para a mudança do tamanho do texto.

### 1.22.0 — 2026-12-24

- **Botões do topo sem piscar** (`00-base.js` 1.1.0, `94-recarga-e-celular.js` 1.3.0, `92-configuracoes.js` 1.4.2, `75-botoes-e-interface.js` 1.0.3, `10-opcoes-da-tela.js` 1.0.2, `estilo.css` 1.12.1): no modo leve, a medição ocorria antes de o tamanho mudar, o texto dos botões alternava e o botão Configurações descia de linha.

### 1.21.0 — 2026-12-24

- **Avisos no topo, ao centro** (`40-preferencias.js` 1.1.0, `estilo.css` 1.12.0).
- **Botões em dois passos** (`94-recarga-e-celular.js` 1.2.0): sem espaço, primeiro Ajuda, Descontos e Auto-teste ficam só com o ícone; depois, os demais.
- **Selo de atualização** com animação própria de entrada e de saída e pulso discreto.

### 1.20.0 — 2026-12-24

- **Botões do topo sem descer de linha** (`estilo.css` 1.11.0, `94-recarga-e-celular.js` 1.1.0): quando não couberem, ficam só com o ícone e o contador; o balão de cada um explica a função.
- **Selo de atualização** que se recolhe em uma bolinha verde.

### 1.19.0 — 2026-12-24

- **Botões do topo na linha da busca** (`estilo.css` 1.10.0): como era antes, a busca, os tipos e os botões dividem a mesma linha; os botões que não couberem descem alinhados à direita. O título da tabela deixa de reservar espaço para o selo de atualização.

### 1.18.0 — 2026-12-24

- **Itens empilhados novamente** (`estilo.css` 1.9.0): na tabela, cada item volta a ocupar a largura da coluna, um abaixo do outro, em uma única linha; o nome que não couber termina em reticências e aparece completo no balão.
- **Botões do topo à direita:** no computador, a fileira de botões (atualizar, celular, tema etc.) passa a ficar alinhada à direita.

### 1.17.0 — 2026-12-23

- O tipo selecionado tem o mesmo preenchimento sólido nos sete temas.
- Tema claro: selo de desconto com contraste mínimo de 4,5:1.
- Nome do vendedor na lateral em até duas linhas, sem corte.
- Telas de 1101 a 1500 px: busca e tipos em uma linha, sem botão isolado.

### 1.16.0 — 2026-12-23

- Período: a data aparece junto da hora na lista e nos cartões.
- Busca: `nfc-e`, `nfce`, `nf-e`, `nfe` e `tipo:nfce` passam a achar pelo tipo do documento (o `-e` não é mais lido como exclusão), também em colchetes.
- Busca: `/15/` acha 15,00, 115,90 e 151,30; `=151` procura uma combinação que some exatamente o valor.
- A NF-e aparece em `[proibidos]`; **Sem dinheiro** também retira "Dinheiro NFC-e", inclusive em venda com mais de uma forma.
- Desconto com fração mostra as casas (5,02%); no detalhe, a linha de desconto fica abaixo do item e sem quantidade.
- Formas de pagamento com o mesmo padrão e com acento; "1 único".
- Telas médias: busca e tipos na mesma linha, itens lado a lado, exemplo curto na busca, tipos em partes iguais, tema claro com o tipo selecionado destacado, avisos no canto inferior e nomes longos de itens sem corte.
- **Débito** e **Crédito** com acento na tela (a busca e a cópia seguem iguais).
- Cabeçalhos **Hora / Cliente** e **Forma / Natureza** quebram em duas linhas em vez de serem cortados.
- **Gerar por período** com data final anterior à inicial mostra o aviso dentro da janela.

### 1.15.0 — 2026-12-23

`pagina.html`, `script/10-opcoes-da-tela.js`, `script/20-descontos-analise.js`, `script/55-renderizacao.js` e `script/92-configuracoes.js`: todas as dicas passam a usar o balão próprio do sistema (`data-tip`), sem o `title` nativo do navegador. Teste novo impede que ele volte.

### 1.14.0 — 2026-12-23

`estilo.css` (1.6.2): o contorno de foco dos botões acima da lista (**Limpar filtros**, **Copiar tudo** e os demais) deixa de ser cortado pela faixa que os contém. `script/75-botoes-e-interface.js` (1.0.1): **Limpar filtros** acionado logo após digitar não deixa mais a busca antiga voltar.

### 1.13.0 — 2026-12-23

`script/23-pin.js` (novo, 1.0.0, trecho comum com os painéis) e `script/92-configuracoes.js` (1.4.0): seção **PIN de acesso** nas Configurações, só no computador do servidor.

### 1.12.0 — 2026-12-23

`estilo.css` (1.6.1) e `script/55-renderizacao.js` (1.2.1): o nome longo do vendedor escolhido fica em uma linha com reticências, sem cobrir o título "Vendedores" nem a lista. `script/20-descontos-analise.js` (1.4.1): **Adicionar grupo** nasce desativado quando o banco não informa os grupos (antes abria um campo de texto livre).

### 1.11.0 — 2026-12-18

**"Cartão" na busca vale para Crédito e Débito.** `script/45-busca-filtros.js` (1.1.0) e `script/70-ajuda-e-importacao.js` (1.1.0): o termo `cartao` (também `cartão`, `cartoes`, `cartões`, `cartao credito`, `cartao debito`, `pag:cartao`, dentro de `A|B`, de colchetes e de frase) passa a casar as vendas pagas em **Crédito ou Débito**: sem o `-` inclui, com o `-` (ou `[cartao]`) exclui. Antes o termo só achava o texto "cartao" em algum campo (por exemplo, um item), porque o nome da forma de pagamento chega sem a palavra "cartão". O sentido antigo continua valendo (o apelido só acrescenta vendas, nada some), "CREDIARIO" não é confundido com "CREDITO" e a lista de ajuda (Coringas, no clássico e nos painéis) ganha a linha do `cartao`. Teste novo em `test/busca.test.js`.

### 1.10.0 — 2026-12-17

**Atualização automática nas Configurações.** `script/22-atualizacao.js` (novo, 1.0.0, trecho comum com os painéis), `script/92-configuracoes.js` (1.3.0) e `estilo.css` (1.6.0): nova seção **Atualização automática** (só no computador do servidor) com ligar/desligar a procura, intervalo (padrão: 1 dia), instalar automaticamente, situação (versão instalada, última procura, versão encontrada) e os botões **Procurar agora** e **Instalar agora**; cada mudança é salva na hora.

### 1.9.0 — 2026-12-17

**Valores grandes na lista do clássico.** `estilo.css` (1.5.0) e `script/55-renderizacao.js` (1.2.0): a coluna do total passa a ter a largura do maior valor da lista. Antes, a largura fixa de 108 px **cortava o total sem aviso** (sem reticências) a partir de R$ 100 mil por venda; um relatório de período passa disso com facilidade.

### 1.8.0 — 2026-12-16

**Teclado e pequenos acertos do clássico.** `pagina.html` (1.1.0): 11 botões que eram `div` (Limpar filtros, Copiar tudo, Copiar + itens, Sem dinheiro, Só gerencial, Proibidos e os botões Fechar das janelas) viram `button`: antes o teclado (Tab, Enter e Espaço) não os alcançava, e o leitor de tela não os anunciava como botões (o axe não acusa esse caso). As janelas ganham nome acessível (`aria-labelledby`) e os campos de busca de vendas e de vendedor ganham `aria-label`. `estilo.css` (1.4.0) e `script/55-renderizacao.js` (1.1.0): na lista de vendedores, o nome longo vira reticências (com o nome completo na dica) e nunca encosta no valor; `script/90-qr-code.js` (1.1.0) e `estilo.css`: em "Abrir no celular", fora da loja e sem o Tailscale, os passos numerados ficam alinhados à esquerda (antes saíam centralizados).

### 1.7.0 — 2026-12-16

**Detalhes técnicos na lista de grupos vazia.** `script/20-descontos-analise.js` (1.4.0): quando o banco não informa os grupos, o editor traz o quadro "Detalhes técnicos do banco" (colunas de `ESTOQUE`, tabelas parecidas com grupo e suas colunas, todas as tabelas; só nomes) com o botão "Copiar detalhes"; quando há grupos, informa de onde vêm. `script/92-configuracoes.js` (1.2.0) repassa a origem dos grupos e `estilo.css` (1.2.0) estiliza o quadro e iguala a altura da lista de grupos e do campo de desconto (46 px).

### 1.6.0 — 2026-12-11

**Descontos por grupo sem palavras da descrição.** `script/20-descontos-analise.js` (1.3.0): o editor deixa de ter o campo "Palavras da descrição"; cada grupo traz só o grupo de produtos (lista do banco) e o desconto máximo, e o item é alcançado apenas pelo grupo cadastrado no banco.

### 1.5.0 — 2026-12-10

**Gráficos legíveis no celular.** `script/60-paineis-e-hud.js` (1.1.0) desenha os gráficos do painel detalhado e do tema HUD na largura real do cartão (e de novo ao girar o celular ou redimensionar a janela); antes, o desenho encolhia junto com o texto e os números dos eixos ficavam com cerca de 4 px no celular. A margem esquerda acompanha o maior valor do eixo, sem cortar "R$ 1,0 mil", e os rótulos das horas se espaçam conforme a largura. `estilo.css` (1.1.0): textos dos gráficos, anéis e roscas com 12 px no mínimo.

### 1.4.0 — 2026-12-10

**Descontos por grupo.** `script/20-descontos-analise.js` (1.2.0): sem a lista de grupos do banco, o editor deixa de aceitar um grupo digitado (o botão Adicionar grupo fica desativado e a janela explica o motivo); os grupos já salvos continuam editáveis. Os demais módulos não mudam.

### 1.3.0 — 2026-12-10

**Descontos por grupo.** `script/20-descontos-analise.js` e `script/92-configuracoes.js` (1.1.0) exibem, no editor sem lista, o motivo de o banco não ter devolvido os grupos e as colunas e tabelas parecidas. Os demais módulos não mudam.

### 1.2.0 — 2026-12-10

**Script dividido em módulos por assunto.** O `script/00-cliente.js` vira 22 arquivos `NN-nome.js` (base, temas, opções da tela, busca, descontos, proibidos, duplicatas, preferências, cópia, renderização, painéis, recarga, ajuda, botões, atualização no lugar, atalhos, QR code, configurações, recarga sem piscar e auto-teste), todos 1.0.0 e cada um com sintaxe válida por conta própria; juntos, na ordem do nome, dão exatamente o script de antes (conferido com `npm run comparar`).

- Única diferença na página gerada: um comentário do script que dizia "no `<style>`" passa a dizer "em relatorio/estilo.css" (o estilo saiu do código na versão 1.0.0 da pasta).

### 1.1.0 — 2026-12-10

**Script do navegador.** Nova subpasta `script/` com os arquivos `NN-nome.js` do script do relatório (na época `00-cliente.js` 1.0.0, tirado do `gerar-relatorio-html.js` 3.44.0 sem nenhuma alteração). Os arquivos são juntados em ordem de nome; o servidor lê os mesmos arquivos para os trechos da busca dos painéis. `estilo.css` e `pagina.html` não mudam.

### 1.0.0 — 2026-12-10

**Criação.** O conteúdo vem do `gerar-relatorio-html.js` 3.43.7, sem nenhuma alteração (divisão do gerador, fase 1).

## `paineis/` (pasta dos painéis de tela única)

Categoria de temas própria, separada dos temas clássicos. O servidor monta cada painel em `/painel/<id>/` juntando estes arquivos:

- `temas.json`: catálogo da categoria (ids, nomes, descrições, cores das miniaturas), o painel padrão e as cores dos temas clássicos usadas nas miniaturas do menu.
- `motor.js`: lê os dados reais (somente leitura), atualiza ao vivo e decide o modo de desempenho.
- `painel.js`: indicadores, painéis, tabela, detalhe da venda, abas do celular e menu Tema.
- `base.css` e `comum.css`: estrutura comum.
- `corpo.html`: blocos da tela.
- Um `.html` por painel, com cores e disposição próprias.

### 1.32.0 — 2026-12-30

- `painel.js` 1.18.0: Configurações com a seção "Administrador" nos aparelhos da rede (entrar e sair do modo administrador).

### 1.31.0 — 2026-12-25

- `motor.js` 1.7.1: Novo clique em "Por tipo" desfaz o filtro; durante a primeira carga, a lista informa que está carregando e os valores ficam em branco.
- `painel.js` 1.17.0: Tamanho do texto limitado ao que a tela comporta; avisos abaixo do topo; última venda e conversões acompanham a busca.
- `base.css` 1.18.0: Colunas com rolagem no texto ampliado e posição dos avisos abaixo do topo.

### 1.30.0 — 2026-12-24

- **Valores grandes** (`painel.js` 1.16.1, `comum.css` 1.1.1): o ajuste de tamanho é medido sem transições.

### 1.29.0 — 2026-12-24

- **Avisos no topo, ao centro** (`base.css` 1.17.0).

### 1.28.0 — 2026-12-23

- O cartão Vendedores acompanha a busca e os demais filtros.
- Nomes de vendedor, cliente e forma de pagamento, além dos títulos das colunas, quebram em vez de serem cortados.
- Desconto inferior a 0,1% aparece como <0,1%.
- Conversões sem horário não reservam a coluna de hora.
- Botões de ícone com 32 px e nomes acessíveis.
- Avisos no canto inferior direito, acima das barras do rodapé.

### 1.27.0 — 2026-12-23

- Período: ordenação por data e hora, data na lista e no detalhe da venda.
- Menu **Tema** sempre dentro da tela.
- Aviso dentro da janela quando a data final é anterior à inicial.
- Conversão de gerencial em nota não é mais anunciada como **Venda nova**.
- Telas estreitas: nomes inteiros em Por tipo, Formas de pagamento, Caixas e Produtos (quantidade e percentual no balão).
- **Maior venda** reajusta o tamanho do valor quando o cartão muda de largura.
- Contadores do dock acima dos ícones; botões de desempenho centralizados; número de conversões sem corte.

### 1.26.0 — 2026-12-23

`painel.js` 1.15.0: a janela **Editar configurações** ganha a seção **PIN de acesso** (só no computador do servidor).

### 1.25.0 — 2026-12-23

`painel.js` 1.14.0, `base.css` 1.15.0, `operacional.html` 1.2.0 e `administrativo.html` 1.7.6:

- **Celular:** os painéis de Resumo, Pagamentos e Equipe deixam de ser achatados ou sobrepostos; cada um tem a altura do conteúdo e a aba rola.
- **Duplicatas:** o selo, o aviso e o menu contam só as que aguardam decisão; conversão de gerencial em nota não é pendência.
- **Detalhe da venda:** o **Total** vem logo depois dos itens e do desconto, e a seção **Formas de pagamento** fica abaixo dele.
- **Por tipo, formas de pagamento e caixas:** quantidade, valor e percentual em colunas alinhadas.
- **Administrativo (1181 a 1359 px):** Vendedores desce por duas linhas; Por tipo e Conversões ficam abaixo, com as conversões no tamanho padrão.

### 1.24.0 — 2026-12-17

**Atualização automática nas Configurações dos painéis.** (1.24.0 é a versão da pasta; `painel.js` 1.13.0 e `base.css` 1.14.8.) A janela **Editar configurações** ganha o campo **Atualização automática**, o mesmo editor do relatório clássico (só no computador do servidor), com o estilo `.atuEd` e derivados.

### 1.23.16 — 2026-12-17

**Valores grandes nos painéis.** (1.23.16 é a versão da pasta; `painel.js` 1.12.0, `base.css` 1.14.7 e `operacional.html` 1.1.2.) A coluna do total da lista (92 px) e a dos totais dos produtos (70 px) cortavam, com reticências, valores a partir de R$ 100 mil, e os indicadores de 15 caracteres (por exemplo, "R$ 1.237.362,69") eram cortados entre 1280 e 1440 px. Agora a última coluna das grades da lista e a dos produtos têm a largura do maior valor (`max(<mínimo>, var(--wtot))`, medida pelo script), e os indicadores reduzem a fonte, em passos de 1 px até 12 px, até o valor caber; o ajuste é refeito a cada texto novo (a contagem animada) e ao redimensionar a janela. Conferido no Chromium com uma venda de R$ 1.234.567,89, no clássico e nos 6 painéis, em 1366 e 1920 px e no celular: nenhum valor cortado.

### 1.23.15 — 2026-12-16

**Cockpit nas telas médias: grade única de quatro colunas.** (1.23.15 é a versão da pasta; `operacional.html` 1.1.1.) A versão anterior subia o painel Vendedores só até a faixa dos indicadores, onde cabiam apenas dois vendedores. Agora indicadores e listas formam uma grade só: **Vendedores** ocupa a coluna da direita, do alto dos indicadores até a primeira linha das listas (cabem vários vendedores); **Por tipo** e **Caixas** descem até o fim da tela; **Conversões em nota fiscal** fica na coluna do meio (em vez de ocupar a largura toda, com espaço vazio); *Produtos mais vendidos* e *Formas de pagamento* ficam acima dela. A lista de vendas segue à esquerda. O script passou a só juntar os dois blocos e marcar as telas médias; nada é movido de lugar.

### 1.23.14 — 2026-12-16

**Cockpit nas telas médias e ajustes dos painéis.** (1.23.14 é a versão da pasta; `operacional.html` 1.1.0, `administrativo.html` 1.7.5, `relevo.html` e `relevo-escuro.html` 1.4.3, `comando.html`, `vidro.html` e `nitido.html` 1.4.4 e `base.css` 1.14.6.)

- **Vendedores sobe para junto dos indicadores** (de 1000 a 1359 px, e até 1591 px com o painel lateral; o arranjo final está em 1.23.15). *Ticket médio*, *Itens vendidos*, *Maior venda* e *Média por hora* ocupam uma linha cada, sem espaço vazio (a altura da faixa vem dos indicadores; a lista de vendedores rola por dentro), e a grade abaixo fica com Produtos mais vendidos, Por tipo, Formas de pagamento, Caixas e Conversões (esta, em largura dupla); as colunas da direita passam a ter de 250 a 320 px, para os nomes não serem cortados. Em telas baixas (até 800 px), o pico de vendas do cartão do total sai, para a faixa não crescer.
- **Dica nos gráficos do Total vendido:** ao passar o mouse na barra de tipos de documento e nas barras por hora (e no minigráfico do resumo do dia, no painel lateral), uma dica estilizada mostra o nome, o valor, a quantidade de vendas e a participação no total (antes só havia a dica nativa do navegador, com pouca informação).
- **Painel lateral:** o botão *Tema* abria o menu e o fechava no mesmo clique (o clique original chegava ao fechamento de menus); agora o clique é repassado depois do original. A dica do dock deixa de aparecer, fora de lugar, ao clicar em Minimizar/Restaurar com o mouse (só aparece por foco de teclado ou ao passar o mouse).
- **Administrativo (1181 a 1359 px):** três colunas, com Vendas por hora, Caixas e Vendedores na linha de cima (a altura do gráfico cai de 200 para 168 px) e a coluna de apoio (Por tipo, Conversões e Formas de pagamento) com a altura de duas linhas. Antes, o card Caixas se sobrepunha a Formas de pagamento, que ficava reduzido a uma tira.
- **Contraste e foco (auditoria de CSS):** o texto de botões e chips selecionados (`.edBtn.on`, `.dgChip.on`) usava branco fixo, que ficava invisível sobre o destaque claro dos temas escuros (1,04 a 2,6:1); passa a usar `--on-ac`, definido em todos os temas. A busca passa a mostrar o foco do teclado em todos os temas (4 não tinham).
- **Desempenho** (*Automático*, *Completo*, *Leve*) passa a ser um botão para cada opção, alinhados à esquerda, ao centro e à direita; o título das janelas logo abaixo de um botão de ação (por exemplo, "Aguardando decisão" em Duplicatas) ganha um respiro.

### 1.23.13 — 2026-12-16

**Detalhes técnicos na lista de grupos vazia.** (1.23.13 é a versão da pasta; `painel.js` 1.11.6 e `base.css` 1.14.5.) O editor de descontos dos painéis passa a receber de onde vêm os grupos do banco e, sem lista, o quadro "Detalhes técnicos do banco" com o botão "Copiar detalhes" (o mesmo do relatório clássico).

### 1.23.12 — 2026-12-11

**Painéis sem saltos na abertura.** (1.23.12 é a versão da pasta; `base.css` 1.14.4, `comando.html`, `vidro.html` e `nitido.html` 1.4.3, `administrativo.html` 1.7.4 e `operacional.html` 1.0.9.) Os indicadores e o rodapé nasciam vazios e eram preenchidos só depois do carregamento dos dados, empurrando a grade para baixo duas vezes (deslocamento cumulativo de layout, o CLS, de 0,18 a 0,30 no computador; o Lighthouse marcava de 87 a 92 em desempenho por isso).

- `base.css` reserva a altura dos indicadores (`--kpiH`, ajustada em cada painel: 78, 76, 80, 81 e 91 px) e do rodapé (29 px), inclusive durante o preenchimento, para a altura nunca encolher e crescer de novo.
- No Cockpit operacional a altura dos indicadores varia de 112 a 320 px conforme a tela, então a reserva fica abaixo da real (`clamp(100px, 20vh, 280px)`), sem deixar vazio.
- Medido no Chromium, computador 1440×900 e 1366×768: CLS de 0,19–0,30 para 0,03–0,07 nos sete painéis. No tablet e no celular continua em 0,00.

### 1.23.11 — 2026-12-10

**Cockpit operacional sem rolar a tela.** (1.23.11 é a versão da pasta; `operacional.html` 1.0.8.) Nos tamanhos médios (de 821 a 1359 px de largura, e até 1591 px com o painel lateral), a grade deixava de caber e a tela inteira rolava. Agora a lista de vendas fica à esquerda e os seis painéis em duas colunas de três linhas, tudo na altura da tela; a rolagem fica só dentro das listas (vendas, vendedores, produtos, pagamentos, caixas). O dock flutuante passa a ter o seu espaço reservado embaixo e não cobre mais a lista nem os painéis. Com a lista estreita, saem as colunas Itens (e Tipo, se ainda faltar espaço), para hora, vendedor, desconto e total caberem sem rolar para o lado. Os demais arquivos não mudam.

### 1.23.10 — 2026-12-10

**Descontos por grupo.** (1.23.10 é a versão da pasta; `painel.js` 1.11.5.) O editor de descontos dos painéis recebe o diagnóstico dos grupos de produto e informa o motivo quando o banco não devolve a lista. Os demais arquivos não mudam.

### 1.23.9 — 2026-12-10

**Manutenção.** (1.23.9 é a versão da pasta; `painel.js` 1.11.4, só um comentário em linguagem formal. Os demais arquivos não mudam.)

### 1.23.8 — 2026-12-10

**Acessibilidade do Administrativo.** (1.23.8 é a versão da pasta; `administrativo.html` 1.7.3 e `painel.js` 1.11.3. Os demais arquivos não mudam.)

- O resumo da página vira uma região nomeada; em telas baixas, no tablet e no celular, o título principal passa a ser um `h1` oculto só visualmente, dentro do topo (antes a página ficava sem título principal).
- As listas com rolagem (Caixas, Vendedores etc.) recebem foco de teclado quando de fato rolam, e a conferência acontece logo depois de cada redesenho.
- Nova medição (axe, 5 tamanhos, claro e escuro): Relevo, Relevo escuro, Comando, Vidro, Nítido, Administrativo e Cockpit operacional sem violações.

### 1.23.7 — 2026-12-10

**Rosca em todos os tamanhos.** (1.23.7 é a versão da pasta; `operacional.html` 1.0.7 e o teste. Os demais arquivos não mudam.)

- As roscas de **Por tipo** e **Formas de pagamento** deixam de depender da largura da tela e passam a depender da largura do próprio cartão (container query): com 290 px ou mais de conteúdo, a rosca completa (com o total) fica ao lado da lista e as barras dão lugar a ela; em cartão mais estreito (notebook, com ou sem painel lateral), uma **mini rosca** aparece no canto do título, só com as fatias, e a lista de barras continua inteira.
- No celular, a rosca segue na aba Pagamentos e na aba Resumo.

### 1.23.6 — 2026-12-10

**Painel lateral: anel de atualização, linhas compactas, tela cheia e comandos (Ctrl+K).** (1.23.6 é a versão da pasta; `operacional.html` 1.0.6, `scripts/capturas.js` e o teste. Os demais arquivos não mudam.)

- **Anel de atualização** no bloco "Exibição": mostra há quantos segundos o painel leu os dados pela última vez (valor lido do próprio painel, nada inventado); fica âmbar e passa a "Sem atualizar" após 2 minutos; em período escolhido, mostra "Período fixo".
- **Linhas compactas:** botão que reduz a altura das linhas da lista de vendas (de 36 para 28 px); a escolha fica salva neste aparelho e vale em qualquer navegação.
- **Tela cheia:** botão que alterna o modo de tela cheia do navegador (escondido onde o aparelho não oferece).
- **Paleta de comandos (Ctrl+K ou Cmd+K):** busca por texto entre períodos, atualizar, modo claro e escuro, configurações, linhas compactas, tela cheia, painel lateral, busca e os principais vendedores; setas navegam, Enter executa e Esc fecha. Vale também na navegação em dock.
- Cartão Conversões: os rótulos passam a "Sem nota" e "Com nota", que cabem sem corte em todas as larguras.
- Nova captura `painel-operacional-comandos.png`.

### 1.23.5 — 2026-12-10

**Painel lateral mais completo e recolhível.** (1.23.5 é a versão da pasta; `operacional.html` 1.0.5, `scripts/capturas.js` e o teste. Os demais arquivos não mudam.)

- **Período rápido** (*Hoje*, *Ontem*, *7 dias*, *Mês*): troca o período com um clique, usando o mesmo intervalo (`?i=&f=`) do botão do calendário; o período atual aparece marcado.
- **Resumo do dia** (ou do período): total, número de vendas, ticket médio e minigráfico por hora, sempre visíveis no painel lateral.
- **Vendedores no menu:** os três primeiros, com barra de participação; o clique filtra a lista de vendas e o item fica marcado.
- **Painel recolhível:** um botão ao lado da marca recolhe o painel lateral para uma coluna só de ícones (com selos e etiqueta ao passar o mouse) e o expande novamente; a escolha fica guardada (`fdb_oper_lat`) e vale antes do primeiro desenho, sem piscar.
- Correção: a coluna *Cliente / natureza* procurava as linhas no lugar errado e nunca era ocultada quando vazia; agora é.
- Novas capturas: painel lateral recolhido e painel lateral no modo escuro.

### 1.23.4 — 2026-12-10

**Menos espaços vazios no Cockpit operacional.** (1.23.4 é a versão da pasta; `operacional.html` 1.0.4. Os demais arquivos não mudam.)

- **Ao lado do total vendido** (telas largas): painel de ritmo com a última hora de vendas, o intervalo médio entre vendas e a maior pausa. O valor do total se ajusta para nunca ser coberto.
- **Rodapé em cada indicador** (telas largas e altas): ticket médio (menor venda e mediana), itens (maior venda em itens e vendas de 1 item), maior venda (parte do total e segunda maior), média por hora (horas com venda e hora mais fraca), última venda (venda anterior e intervalo) e documento fiscal (vendas com e sem nota).
- **Tabela de vendas:** a coluna *Cliente / natureza* some quando todas as linhas estão vazias (o espaço vai para os itens); *Hora*, *Tipo*, *Nº*, *Cx* e *Cliente* ficam centralizados; a coluna *Tipo* é mais larga (a etiqueta *NFC-e* não é mais cortada); *Desc.*, *Pagamento* e *Total* ficam mais próximas.
- **Conversões em nota fiscal:** o cartão mantém o tamanho e, sem nenhuma conversão registrada, mostra a situação real das gerenciais: valor com e sem nota fiscal (barra e percentuais) e as maiores gerenciais ainda sem nota. Tudo vem do banco; nada é inventado.

### 1.23.3 — 2026-12-10

**Rosca também em Por tipo; cartões sem espaço sobrando.** (1.23.3 é a versão da pasta; `operacional.html` 1.0.3. Os demais arquivos não mudam.)

- O cartão *Por tipo* ganha a mesma rosca das *Formas de pagamento* (fatias nas cores de cada tipo e o total no centro), nas mesmas telas: largas e celular.
- Em telas largas, a linha de *Por tipo* e *Formas de pagamento* passa a ter a altura do próprio conteúdo; o espaço que sobrava vai para *Vendedores* e *Produtos mais vendidos*, que mostram mais linhas.
- A rosca é montada por uma única rotina para os dois cartões.

### 1.23.2 — 2026-12-10

**Cartão do total vendido com mais detalhes.** (1.23.2 é a versão da pasta; `operacional.html` 1.0.2. Os demais arquivos não mudam.)

- O cartão azul do total deixa de ficar vazio: abaixo do valor, que continua grande e sempre inteiro, aparecem o **pico de vendas** (hora, valor e quantidade de vendas, com um minigráfico por hora que destaca a barra do pico), a **composição por tipo de documento** (barra segmentada com valor e percentual de cada tipo) e a **primeira e a última venda** do período.
- Os detalhes são calculados da própria lista filtrada, acompanham os filtros e somem quando não há vendas.
- Em telas baixas os detalhes se recolhem por etapas (a legenda e a linha de primeira e última venda primeiro; depois o pico e a barra), para o valor do total nunca ser coberto.
- O valor do total passa a ter tamanho máximo de 60 px e os indicadores ganham altura mínima proporcional à tela.

### 1.23.1 — 2026-12-10

**Dock e painel lateral nas cores do tema; grupos do painel lateral expansíveis.** (1.23.1 é a versão da pasta; `operacional.html` 1.0.1. Os demais arquivos não mudam.)

- O dock e o painel lateral usam as cores do tema: superfície clara no modo claro e azul-marinho no modo escuro. O dock ganha uma borda azul de 2 px (`--dkbdk`), própria dele, para se destacar do conteúdo; o item ativo continua em azul.
- **Grupos expansíveis no painel lateral:** *Documentos*, *Conferências*, *Ferramentas* e *Ajustes* abrem e fecham pelo título (botão com `aria-expanded`); o item ativo continua visível, o título de um grupo fechado mostra o total de alertas em um selo e a escolha fica guardada (`fdb_oper_grupos`). Na trilha de ícones (tablets) e no celular os grupos não se aplicam.
- Retirado o cartão *Vendas por hora* deste painel: a lista de vendas sobe e ocupa o espaço (nos painéis lateral e em tablets, as listas da direita passam a ter a altura do próprio conteúdo e a área rola).
- Novas capturas: painel lateral com grupos recolhidos e modo escuro com o dock.
- Novos tokens de cor (`--dkhv`, `--dkln`, `--dkfo`) para destaque ao passar o mouse, divisórias e anel de foco em cada modo.

### 1.23.0 — 2026-12-10

**Novo painel: Cockpit operacional.** (1.23.0 é a versão da pasta; `operacional.html` 1.0.0 e `temas.json` 1.2.0. Os demais arquivos não mudam.)

- Sétimo painel de tela única, de visual sóbrio e alta leitura: o total do dia em destaque num cartão azul, indicadores e listas em cartões de filete fino, azul como cor de destaque e verde, âmbar e vermelho apenas para indicar situações.
- Navegação à escolha do usuário, pelos dois botões do cabeçalho: **dock** flutuante (padrão) ou **painel lateral** (coluna à esquerda, com os grupos *Documentos*, *Conferências* e *Ferramentas*). Em tablets o painel lateral vira uma trilha de ícones; no celular a navegação é uma faixa rolável sob o cabeçalho. A escolha fica guardada neste aparelho (`fdb_oper_nav`).
- Contagens ao vivo e **faixa de alertas** no alto (descontos acima do limite e conversões em nota fiscal a conferir), cada uma levando à janela já existente.
- Indicadores com ícone em quadro colorido; botão de período (data com calendário) e botão Atualizar em azul no cabeçalho; no painel lateral, bloco da marca no alto, título "Painel de vendas" com a hora da última atualização e, no rodapé, a situação da conexão com o PDV (`xxx.FDB`); em telas largas, rosca em *Formas de pagamento*.
- **Dock somente com ícones**, com efeito de lupa magnética: ao aproximar o mouse, o ícone cresce e empurra os vizinhos, e uma etiqueta mostra o texto completo e a contagem (também aparece ao navegar pelo teclado). Os números dos documentos ficam em selos sobre os ícones. No painel lateral compacto (tablets) a mesma etiqueta aparece ao lado do ícone.
- O azul do botão Atualizar passa a ser o do cartão do total; o dock e o painel lateral mantêm o azul-marinho. Cores dos tipos de documento e do gráfico *Vendas por hora*: azul, azul-turquesa, violeta e âmbar, validadas quanto à distinção entre cores (inclusive para daltonismo) e ao contraste.
- Corrigido o cartão de vendas, que ficava com 2 px de largura no celular.
- **Dock flutuante e minimizável:** o dock não reserva mais uma faixa no fim da tela (a grade ocupa toda a altura e o dock flutua por cima, centralizado). O botão da extremidade o reduz a uma pílula pequena e o restaura; a escolha fica guardada neste aparelho (`fdb_oper_dock`). Em telas de 821 a 1000 px o dock se compacta para caber sem rolagem lateral.
- **Mais opções no dock e no painel lateral:** Copiar e Atualizar (novos) e o grupo *Ajustes* (modo claro ou escuro, trocar de painel, configurações e o relatório clássico). No modo escuro o dock, o painel lateral e o cartão do total usam um azul mais profundo e compatível com o fundo.
- Corrigido o filtro de documentos do dock (Gerencial, NFC-e e NF-e) e a situação "PDV conectado" do painel lateral, que agora acompanha também as quedas de conexão.
- Celular: rodapé da lista alinhado (contagem à esquerda, soma à direita, hora da atualização embaixo); telas deitadas e baixas mostram a lista de vendas no alto. A auditoria de layout passa a ignorar textos só para leitores de tela.
- Listas que rolam passam a ter o fim desvanecido e podem ser percorridas pelo teclado.
- Modo claro ou escuro com preferência própria deste painel (`fdb_oper_modo`).
- Todos os dados, a busca, o botão Atualizar e as janelas vêm do código comum; o painel só mostra o que o banco informa.
- Auditoria de layout (`scripts/auditar-layout.js`) e capturas (`scripts/capturas.js`) passam a incluir o novo painel, nas duas posições da navegação.

### 1.22.0 — 2026-12-10

**Acessibilidade e leitura nos painéis.** (1.22.0 é a versão da pasta; `base.css` 1.14.3, `painel.js` 1.11.2, `corpo.html` 1.4.1, `relevo.html`, `relevo-escuro.html`, `comando.html`, `vidro.html` e `nitido.html` 1.4.2 e `administrativo.html` 1.7.2.)

- Nenhuma fonte fica abaixo de 12 px (antes havia de 9 a 11,5 px).
- Todas as cores de texto passam a ter contraste mínimo de 4,5:1 nos temas claros e escuros, incluindo o vermelho dos descontos (novo `--dsc` por tema), o verde "ao vivo" e o âmbar dos rótulos.
- Foco visível em todos os controles e rolagem por teclado nas regiões que de fato rolam.
- Título principal, menus e regiões com nomes acessíveis; descrição da página em cada painel.
- Celular: botões, abas e campos com altura mínima de 44 px para o toque.
- Em tablets entre 821 e 980 px, o painel Comando ajusta o espaçamento da barra do topo e não gera mais rolagem lateral.

### 1.21.0 — 2026-12-09

**Conversões em nota fiscal de volta no tablet.** (1.21.0 é a versão da pasta; `relevo.html`, `relevo-escuro.html`, `comando.html`, `vidro.html` e `nitido.html` 1.4.1 e `administrativo.html` 1.7.1. `base.css` 1.14.2. Os demais arquivos da pasta não mudam.)

- A janela *Descontos* dos painéis cabe em telas de 320 px, sem rolagem lateral.
- O painel *Conversões em nota fiscal* havia sido escondido, por engano, nos tablets (até 1359 px de largura) para dar espaço à lista de vendas. Ele volta a aparecer, logo abaixo de *Por tipo*; só os *Produtos mais vendidos* continuam fora nessas larguras. Nos temas em grade, a coluna da direita passa a rolar, e nenhum painel fica espremido.

### 1.20.0 — 2026-12-09

**Janela Descontos legível no celular.** (1.20.0 é a versão da pasta; `painel.js` 1.11.1 e `base.css` 1.14.1. Os demais arquivos da pasta não mudam.)

- O resumo (quantidade de vendas, de itens e valor excedido) agora aparece no alto da janela *Descontos acima do permitido* dos painéis; antes o subtítulo não era criado.

- Na janela *Descontos acima do permitido* do painel, em telas estreitas, o percentual, o limite e o valor excedido de cada item ficavam um sobre o outro; agora ocupam linhas próprias, alinhadas à direita. A auditoria de layout (`npm run layout`) passou a conferir também esse tipo de sobreposição.
- As capturas do README foram refeitas e ganharam duas novas: a janela de descontos no relatório clássico e no painel (celular). O `scripts/capturas.js` passou a incluir vendas com desconto e a política de exemplo.

### 1.19.0 — 2026-12-09

**Descontos acima do permitido nos painéis e ajustes de encaixe.** (1.19.0 é a versão da pasta; `painel.js` 1.11.0, `motor.js` 1.6.1, `base.css` 1.14.0 e `corpo.html` 1.4.0. Os demais arquivos da pasta não mudam.)

- **Itens repetidos:** quando uma venda tem duas linhas com a mesma descrição e só uma passa do limite, apenas essa linha é marcada no detalhe.
- **Ordem da área Descontos:** as vendas ficam da mais recente para a mais antiga considerando a data e a hora (antes, só a hora).
- **Código do produto com zeros à esquerda:** a busca do grupo no cadastro tenta o código como vendido e sem os zeros.
- Os mesmos recursos do relatório clássico: ícone de alerta na linha da venda, faixa de aviso e item marcado no detalhe, botão *Descontos* no topo da lista de vendas (só com resultado; também em Configurações → Ferramentas), janela com todas as vendas acima do limite (com filtro por vendedor) e a seção *Descontos por grupo* em Editar configurações, com a lista de grupos do sistema.
- **Cabeçalho que cabe na tela:** entre 821 e 1180 px, o botão Atualizar fica só com o ícone e a busca cede espaço; antes, em tablets e celulares deitados, a barra do topo passava de 5 a 65 px da largura da tela e criava rolagem lateral.
- **Lista de vendas estreita:** em lista de até 520 px (tablet em pé ou celular deitado com a coluna lateral), as colunas ficam mais justas e o total não é cortado.
- **Botões da lista de vendas:** com o botão *Descontos* visível, os nomes dos botões somem (ficam só os ícones) em lista de até 680 px, em vez de 560 px, para a fileira não ser cortada.

### 1.18.0 — 2026-12-09

**Tablet na horizontal.** (1.18.0 é a versão da pasta; `relevo.html`, `relevo-escuro.html`, `comando.html`, `vidro.html` e `nitido.html` 1.4.0; `administrativo.html` 1.7.0. Os demais arquivos da pasta não mudam.)

- **Relevo, Relevo escuro, Central de comando, Vidro e Nítido:** o layout de duas colunas (lista de vendas à esquerda, em toda a altura, e as listas de apoio à direita) passa a valer até 1359 px de largura, e não só até 1180 px. Com três colunas, a lista de vendas ficava com cerca de 540 px em um tablet de 1194 px, perdia o nome do vendedor ("VENDED…") e escondia as colunas de número e pagamento; agora fica com cerca de 850 px e mostra tudo. Entre 1181 e 1359 px, os sete indicadores continuam visíveis (só os painéis Produtos mais vendidos e Conversões em nota fiscal saem para dar espaço, como já ocorria abaixo de 1180 px). Acima de 1360 px, nada muda.
- **Administrativo:** o mesmo layout de duas colunas entre 1181 e 1359 px (a lista tinha cerca de 500 px de largura) e, em telas baixas (até 900 px de altura), o título "Visão geral" sai e os indicadores e o gráfico ocupam menos altura. A lista de vendas ganhou de 80 a 130 px de altura (em 1024 x 768, de 339 para 428 px).

### 1.17.0 — 2026-12-04

**Botão Atualizar e os demais recursos do relatório clássico nos painéis.** (1.17.0 é a versão da pasta; `painel.js` 1.10.0, `motor.js` 1.6.0, `base.css` 1.13.0. Os demais arquivos da pasta não mudam.)

- **Atualizar** na barra do topo de todos os painéis, antes de Configurações: lê o banco novamente e traz os dados sem recarregar a página (filtros, busca e rolagem ficam como estão). No painel de período, refaz o próprio período. O ícone gira até os dados novos chegarem; no celular, fica só o ícone. Em Configurações → Ferramentas, "Atualizar os dados" passa a aparecer também no período.
- **Avisos de correção de horário** ("Horário corrigido na tela"), como no clássico.
- **Conferência de reserva pelo `/api/status`** a cada 2,5 s (5 s com a aba oculta): a venda nova aparece mesmo quando a rede não deixa passar a conexão em tempo real. Antes, nesse caso, a reserva era de um minuto.
- **Servidor fora do ar:** depois de 4 s sem resposta, a faixa "Sem conexão com o servidor de relatórios" aparece; quando o servidor volta, a faixa some e os dados são buscados na hora. A reconexão da conexão em tempo real também passa a buscar as vendas do intervalo, em vez de esperar a próxima venda.
- **Erros da tela** vão para o `relatorio.log` (`[NAVEGADOR]`, com o prefixo `[painel]`), no máximo 20 por página; erros de extensões do navegador são ignorados.
- **Teclas de atalho:** ações Atualizar os dados e Abrir no celular (QR code).

### 1.16.0 — 2026-11-30

**Busca por horário nos painéis.** (1.16.0 é a versão da pasta; `painel.js` 1.9.2. Os demais arquivos da pasta não mudam.)

- A busca dos painéis usa a mesma regra de horário do relatório clássico (`08:26`, `9:35`, `0*:4*`, `08:00-12:00`, `>14:00`, `-08:26`, `hora:14`), porque o trecho compartilhado é o mesmo. Nenhum código próprio.
- O subtítulo da janela Coringas menciona horário.

### 1.15.0 — 2026-11-19

**Topo da lista de vendas sem cortes.** (1.15.0 é a versão da pasta; `base.css` 1.12.0, `painel.js` 1.9.1, `administrativo.html` 1.6.1.)

- Com filtros ativos ou lista estreita, os botões Copiar, Coringas, Proibidos e Limpar filtros ficam só com o ícone (o nome continua na dica), em vez de "Limpar filtros" ser cortado à direita.
- Os botões ficam sempre alinhados à direita, também quando a dica de navegação some.
- As etiquetas de filtro ficam em uma linha: tipo, vendedor, pagamento e caixa inteiros; a da busca é encurtada com reticências, com o texto completo na dica.
- O botão de remover de cada etiqueta passa a ser um ícone SVG, em vez do símbolo de texto.

### 1.14.0 — 2026-11-18

**Todas as ferramentas do relatório clássico nos painéis.** (1.14.0 é a versão da pasta; `painel.js` 1.9.0, `motor.js` 1.5.0, `base.css` 1.11.0, `corpo.html` 1.3.0.)

- **Copiar** e **Coringas** no topo da lista de vendas: as quatro cópias do clássico (tudo, tudo + itens, sem dinheiro e só gerencial), com a busca e os filtros atuais, e a mesma lista de coringas.
- **Detalhe da venda:** cópias da venda (Só gerencial, Sem itens e Com itens) e, na venda que faz parte de uma duplicata, o aviso com o botão Abrir Duplicatas.
- **Configurações → Ferramentas:** Gerar por período (e Voltar para hoje), Atualizar os dados de hoje, Abrir no celular (QR code na loja e fora dela, com nome ou IP do Tailscale), Duplicatas e Auto-teste.
- **Duplicatas** com as mesmas escolhas do clássico, salvas no navegador e válidas nos dois; a janela abre ao carregar quando há duplicata pendente, e a venda envolvida ganha a etiqueta Duplicata na lista.
- **Auto-teste:** verificações do servidor e conferência da tela, com aviso quando surge um alerta novo.
- **Atalhos Insert, CapsLock + P e Delete** (`[proibidos]` e `[-proibidos]`), e **todas as ações das teclas de atalho** passam a funcionar no painel.
- **Bandeja:** Configurações e Gerar por período abrem as janelas no painel aberto; Dispositivos → Configurações do aparelho abre as preferências do aparelho no painel.
- O botão de fechar do detalhe da venda passa a usar ícone SVG.

### 1.13.0 — 2026-11-18

**Todas as configurações do relatório clássico nos painéis.** (1.13.0 é a versão da pasta.)

- **Janela de configurações** (`painel.js` 1.8.0, `base.css` 1.10.0): em Configurações, **Editar configurações** (no computador do servidor) ou **Minhas preferências** (nos aparelhos da rede) abre, no próprio painel, a mesma janela do relatório clássico, com os mesmos campos e as mesmas regras:
  - no computador do servidor: nome do sistema, intervalo de atualização, linhas do log, janela de correção de horário, ícone do sistema (favicon), duração dos avisos, termos proibidos, teclas de atalho e aparelhos da rede (aplicar o padrão a todos ou editar as preferências de um aparelho conectado);
  - num aparelho da rede: apelido, duração dos avisos, termos proibidos (com Importar do servidor e Juntar com os do servidor), teclas de atalho e Voltar ao padrão do servidor; só o que mudou é enviado.
- A janela fica centralizada também no celular; no celular, cada atalho ocupa três linhas (tecla e botões, comando e ação).
- Enquanto a janela está aberta, a página não é recarregada por venda nova, para não perder o que está sendo digitado.
- **Teclas de atalho nos painéis** (`painel.js` 1.8.0, `motor.js` 1.4.0): a tecla coloca o comando na busca e executa a ação escolhida (limpar filtros, editar proibidos, filtrar por vendedor, menu e troca de tema, tipo da venda). As ações sem equivalente no painel (copiar, ajuda de coringas e gerar por período) aparecem marcadas como "só no relatório clássico"; nelas, a tecla aplica só o comando e um aviso informa isso. As teclas são atualizadas quando as preferências mudam em outro aparelho.
- **Administrativo** (`administrativo.html` 1.6.0): o item Configurações da barra lateral abre a mesma janela, em vez da página `/config`.

### 1.12.0 — 2026-11-18

**Lista de vendas alinhada no celular.** (1.12.0 é a versão da pasta.) A hora passa a ficar centralizada na coluna: o PDV grava algumas vendas só com hora e minuto, e assim "18:52" e "18:54:04" ficam alinhadas pelo centro. O rodapé da lista (quantidade de vendas, soma e ticket) fica centralizado, e "Atualizado às" ocupa uma linha própria, também centralizada; com valores muito grandes, as linhas extras continuam centralizadas (`base.css` 1.9.0).

### 1.11.0 — 2026-11-17

**Lista de vendas alinhada.** (1.11.0 é a versão da pasta.) Hora, tipo, número e caixa passam a ficar centralizados (título e conteúdo), como desconto e pagamento; o título Itens também fica centralizado sobre a coluna; o total fica à direita e vendedor, cliente e itens à esquerda (`base.css` 1.8.0). No celular, a hora continua à esquerda.

**Correção:** a foto ampliada do vendedor aparecia com a dica do navegador ("Clique para trocar ou remover a foto") por cima; o texto fica só dentro da caixa da foto (`painel.js` 1.7.1).

### 1.10.0 — 2026-11-17

**Foto ampliada e aviso de reinício.** (1.10.0 é a versão da pasta.)

- **Foto do vendedor ampliada** (`painel.js` 1.7.0, `base.css` 1.7.0): ao passar o mouse sobre um avatar com foto, a foto aparece grande junto da seta, com o nome do vendedor.
- **Colunas da direita juntas** (`base.css` 1.7.0): Desc., Pagamento e Total têm largura fixa e ficam lado a lado à direita, cada uma centralizada; o espaço que sobra vai para a coluna Itens, em vez de afastar essas colunas.
- **Aviso de reinício:** os arquivos dos painéis são lidos do disco a cada abertura. Logo depois de uma atualização, a tela nova pode estar rodando com o servidor antigo, que ainda não conhece as rotas novas, e a foto falhava com "Não foi possível salvar a foto". Agora a foto e o logo avisam, antes de abrir a escolha do arquivo, que o servidor precisa ser reiniciado (bandeja → Reiniciar servidor). Uma resposta fora do formato esperado mostra a mesma orientação.

### 1.9.0 — 2026-11-17

**Rodapé da lista igual em todos os painéis.** (1.9.0 é a versão da pasta.) O espaçamento do rodapé da lista de vendas do Administrativo (7 px em cima, 16 px nas laterais e 5 px embaixo) passa a valer em todos os painéis (`base.css` 1.6.0).

### 1.8.0 — 2026-11-17

**Dicas junto da seta do mouse.** (1.8.0 é a versão da pasta.) As dicas personalizadas (`painel.js` 1.6.0) abrem logo abaixo e à direita da seta do mouse, em vez de centralizadas embaixo do elemento. Perto da borda da tela, viram para o outro lado e nunca saem da tela, inclusive com o texto ampliado. Pelo teclado (Tab), continuam junto do elemento focado.

### 1.7.0 — 2026-11-17

**Busca com botão de limpar, Pagamento mais perto do Total e fotos dos vendedores.** (1.7.0 é a versão da pasta.)

- **Fotos dos vendedores** (`painel.js` 1.5.0, `base.css` 1.5.0, `motor.js` 1.3.0): clicar no avatar (as iniciais) escolhe uma foto. O navegador recorta em quadrado, com o enquadramento puxado para cima (onde costuma estar o rosto), reduz para 256×256 e salva como JPEG leve. Com foto, o clique oferece Trocar foto ou Remover foto. Clicar no nome continua filtrando pelo vendedor.
- **Dicas de itens e de pagamento** com um item (ou uma forma) por linha, com o valor.
- **Várias formas de pagamento** aparecem como a primeira e "+1", "+2"… (todas, com os valores, ficam na dica), sem cortar as etiquetas.

- **Botão X na busca** (`painel.js` 1.5.0, `base.css` 1.5.0): com texto no campo, aparece um X no lugar do atalho "/". Ele limpa a busca e a lista. Também aparece e some quando a busca muda por Proibidos, Limpar filtros ou Esc.
- **Coluna Pagamento mais estreita** (`base.css` 1.5.0): fica mais perto do Total, e os Itens ganham o espaço.

### 1.6.0 — 2026-11-17

**Rodapé do Administrativo.** (1.6.0 é a versão da pasta.) No Administrativo (`administrativo.html` 1.5.0), o rodapé da lista passa a ter 7 px em cima, 16 px nas laterais e 5 px embaixo.

### 1.5.0 — 2026-11-17

**Ícones em SVG em todos os painéis.** (1.5.0 é a versão da pasta; a versão de cada arquivo está entre parênteses e na tabela do início.)

- Nenhum emoji nem símbolo de texto usado como ícone:
  - abas do celular (Resumo, Vendas, Pagamentos e Equipe) e dica de navegação da lista (`corpo.html` 1.2.0);
  - lupa da busca nos temas Relevo, Relevo escuro, Vidro e Nítido (1.3.0);
  - ordenação da tabela e "Todos" dos vendedores (`painel.js` 1.4.0);
  - tema escolhido no menu Tema e setas dos links de Configurações (`base.css` 1.4.0);
  - marcadores dos títulos e do "ao vivo" na Central de comando (1.3.0) e no menu lateral do Administrativo (1.4.0).
- Todos os ícones seguem o padrão do projeto: traço, `viewBox` 24×24 e a cor do texto.

### 1.4.0 — 2026-11-16

**Coluna de desconto, dicas personalizadas e nova disposição do Administrativo.** (1.4.0 é a versão da pasta; a versão de cada arquivo está entre parênteses e na tabela do início.)

- **Coluna "Desc."** (`painel.js` 1.3.0, `base.css` 1.3.0): o percentual de desconto sai do fim dos itens e ganha coluna própria, centralizada, entre Itens e Pagamento. Clicar no título ordena pelo desconto.
- **Pagamento centralizado** na lista (título e etiquetas).
- **Dicas personalizadas** (`painel.js` 1.3.0, `base.css` 1.3.0): todas as dicas que usavam a dica padrão do navegador (atributo `title`) passam a aparecer numa caixa própria, nas cores do tema, sempre dentro da tela. Também aparecem ao focar com Tab; botões só com ícone mantêm o texto como nome acessível.
- **Administrativo** (`administrativo.html` 1.3.0):
  - **Caixas** fica ao lado de "Vendas por hora", na linha de cima (o gráfico ficou mais estreito); cada caixa mostra nome e total na 1ª linha e vendas e percentual na 2ª;
  - **Vendedores** mais alto e **Produtos mais vendidos** menor;
  - coluna da direita: **Por tipo**, **Formas de pagamento** (todas as formas, sem rolagem) e **Conversões em nota fiscal**, que fica com toda a altura que sobra. Em telas baixas, a coluna rola em vez de espremer os painéis;
  - rodapé da lista só com 7 px em cima (sem espaço nas laterais nem embaixo).
- **Rodapé da lista nos demais temas** volta ao espaçamento original (6 px em cima e embaixo, 10 px nas laterais): o ajuste da versão anterior era só para o Administrativo.

### 1.3.0 — 2026-11-16

**Ajustes de uso nos painéis.** (1.3.0 é a versão da pasta; a versão de cada arquivo está entre parênteses e na tabela do início.)

- **Logo próprio dos painéis** (`painel.js` 1.2.0, `base.css` 1.2.0, todos os temas 1.2.0):
  - o logo preenche o quadro inteiro, sem bordas;
  - clicar no logo (ou **Configurações → Sistema → Trocar o logo**) escolhe uma imagem PNG, JPEG ou ICO de até 2 MB;
  - a troca vale **só para o logo dos painéis**, em todos os aparelhos. O ícone do sistema (`favicon.png`) não muda;
  - **Logo padrão** volta a usar o ícone do sistema. Só no computador do servidor.
- **Conversões em nota fiscal** (`painel.js` 1.2.0, com o gerador 3.34.0): passam a aparecer, inclusive as gerenciais que o PDV marca como convertidas; o texto ficou mais curto para não cortar o número da nota.
- **Desconto** (`motor.js` 1.2.0, `painel.js` 1.2.0):
  - a linha de desconto fica no fim dos itens e não entra na quantidade, nas linhas do detalhe nem em "Produtos mais vendidos";
  - na lista, uma etiqueta mostra o percentual de desconto (ex.: −5%), com o valor ao passar o mouse;
  - o detalhe da venda mostra o desconto (percentual e valor).
- **Detalhe da venda:** o título "Pagamento" fica centralizado, cada forma de pagamento centralizada e com o valor à direita; o total fica à esquerda, com o valor à direita.
- **Gráfico de horas:** dica personalizada ao passar o mouse ou tocar numa barra (vendas, total, ticket médio, parte do dia e divisão por tipo), sempre dentro da tela.
- **Configurações:** Desempenho e Tamanho do texto ocupam a largura do menu, com os botões à esquerda, no centro e à direita.
- **Busca** com toda a largura livre do cabeçalho.
- **Vendedores com mais espaço** que os produtos mais vendidos (no celular, na aba Equipe, e no computador).
- **Rodapé da lista:** sem espaço embaixo e com 7 px em cima. O espaço das laterais foi mantido porque, sem ele, o texto encostava na borda ou era cortado pelo canto arredondado da lista.

### 1.2.0 — 2026-11-13

**Painéis completos, no padrão do relatório clássico.** (1.2.0 é a versão da pasta; a versão de cada arquivo está entre parênteses e na tabela do início.)

- **Busca e proibidos iguais aos do clássico** (`motor.js` 1.1.0): a mesma sintaxe (`-termo`, `a+b`, `a|b`, `>300`, `10-100`, `=500`, `"frase exata"`, `caixa 4`, `vendedor b`, `[proibidos]`, `[-proibidos]`), com os mesmos resultados do relatório clássico.
- **Botões no topo da lista de vendas** (`corpo.html` 1.1.0, `painel.js` 1.1.0):
  - **Proibidos:** liga e desliga o filtro `[proibidos]`, que oculta as vendas com itens da lista de proibidos;
  - **Limpar filtros:** zera a busca, o tipo, o vendedor, o pagamento, o caixa e a ordenação, como o "Limpar tudo" do clássico;
  - no celular aparecem só os ícones.
- **Configurações → Nesta tela** (`painel.js` 1.1.0), com as mesmas chaves do clássico:
  - **Atualização:** ligada (padrão), recarrega a página como F5 a cada venda nova; desligada, as vendas novas entram sem recarregar;
  - **Tamanho do texto:** de 80% a 140%, separado para computador e celular.
- **Caixas do maior para o menor**, como os demais blocos.
- **Avisos no padrão do clássico** (`base.css` 1.1.0, `comum.css` 1.1.0 e todos os temas 1.1.0): sem repetição, com botão fechar e barra de tempo, nas cores de cada tema.
- **Barras de rolagem nas cores do tema**, e a lista de vendas nunca rola para o lado (`base.css` 1.1.0).
- **Logo e nome da loja** (todos os temas 1.1.0): a logo usa o `favicon.png` da pasta do sistema (sem o arquivo, aparece "FDB") e o nome declarado em `appName` aparece no cabeçalho e no título. No Administrativo, com o menu lateral recolhido, o nome passa para o cabeçalho.
- **Correção:** os cliques nos chips de filtro (×) não tinham efeito, porque o atributo `data-aba` do `<body>` capturava o clique (`painel.js` 1.1.0).

### 1.1.0 — 2026-11-13

**Novo painel "Administrativo" e o desempenho dentro de Configurações.**

- **Administrativo** (`administrativo.html` 1.0.0; `temas.json` 1.1.0):
  - **Visual:** neutro e moderno, com cartões de borda fina e ícone no canto, vendedores com avatar e cores em tons de cinza;
  - **Menu lateral:**
    - filtros por tipo, com a contagem de cada um;
    - consulta por período, relatório clássico, modo claro ou escuro e configurações do sistema;
    - no computador, recolhe em ícones (a escolha fica salva); em tablet e celular, abre por cima;
  - **Modo claro ou escuro:** botão de sol e lua no cabeçalho e no menu lateral; sem escolha, segue o modo do aparelho;
  - tudo cabe na tela e só a lista de vendas rola, com as mesmas abas no celular.
- **Desempenho fora do cabeçalho** (todos os painéis, 1.0.2):
  - o controle Automático, Completo ou Leve sai do cabeçalho e vai para o novo botão **Configurações → Nesta tela → Desempenho**, como no relatório clássico;
  - o mesmo botão leva às **configurações do sistema** (que voltam para o painel) e ao **relatório clássico**;
  - o link "Clássico" do cabeçalho foi incorporado a ele.
- **Cabeçalho no celular:** nome, Tema e Configurações cabem na mesma linha, também em aparelhos de 360 px. No Central de comando, o relógio do cabeçalho se esconde até 420 px de largura; a hora da atualização continua no rodapé da lista.
- **Filtro por tipo:** escolher um tipo (no cabeçalho, no menu lateral ou no painel "Por tipo") marca todos os botões desse tipo (`motor.js` 1.0.2).
- `corpo.html` e `comum.css` não mudaram (continuam 1.0.1).

### 1.0.1 — 2026-11-13

**Novo nome do projeto: Central de Relatórios FDB.** O nome passa a aparecer no título da aba e no cabeçalho de cada painel, e também no cabeçalho de cada arquivo da pasta. No painel Central de comando, o cabeçalho fica "Central de Relatórios FDB // Comando", para não repetir "Central"; abaixo de 1700 px de largura, o complemento "// Comando" sai para o nome caber inteiro. O cabeçalho foi ajustado para o nome mais longo: no computador, o nome não encolhe nem quebra e a busca cede espaço; os botões de tipo não quebram mais em duas linhas. No Nítido, abaixo de 1440 px, a data fica embaixo do nome, e no Comando o espaçamento das letras diminui no celular. O arquivo `temas.json` não mudou (continua 1.0.0).

### 1.0.0 — 2026-11-13

**Primeira versão: cinco painéis de tela única.** São eles: Relevo, Relevo escuro, Central de comando, Vidro e Nítido.

Em todos, tudo cabe na tela e só a tabela de vendas rola, com estes elementos:

- **Indicadores**: total, ticket médio, itens, maior venda, média por hora, última venda e participação fiscal.
- **Painéis**:
  - por tipo;
  - formas de pagamento e caixas, que filtram ao clicar;
  - ranking de vendedores, com a divisão por tipo;
  - vendas por hora, por tipo;
  - produtos mais vendidos;
  - conversões em nota fiscal.
- **Tabela compacta**: colunas ordenáveis, valor por forma de pagamento, rodapé com soma e ticket, navegação pelo teclado e detalhe da venda.
- **Celular**: abas Resumo, Vendas, Pagamentos e Equipe.
- **Desempenho**: modos Automático, Completo e Leve, compartilhados com o relatório.
- **Menu Tema**: as duas categorias e o atalho para o relatório clássico.
