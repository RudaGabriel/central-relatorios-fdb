<p align="center">
  <img src="docs/capturas/banner.png" alt="Central de Relatórios FDB: vendas do PDV em tempo real, com o painel aberto no computador e no celular" width="100%">
</p>

<h1 align="center">
  <img src="docs/marca/icone.svg" alt="" width="40" height="40" align="top">
  Central de Relatórios FDB
</h1>

<p align="center">
  Relatórios de vendas do PDV em tempo real, para lojas com banco Firebird. No computador e no celular, na loja ou de qualquer lugar.
</p>

<p align="center">
  <img alt="servidor: v2.47.1" src="https://img.shields.io/badge/servidor-v2.47.1-2563EB?style=flat">
  <img alt="gerador: v3.51.1" src="https://img.shields.io/badge/gerador-v3.51.1-2563EB?style=flat">
  <img alt="bandeja: v1.10.0" src="https://img.shields.io/badge/bandeja-v1.10.0-2563EB?style=flat">
  <img alt="testes: 144 passando" src="https://img.shields.io/badge/testes-144%20passando-22C55E?style=flat">
  <img alt="plataforma: Windows 10 | 11" src="https://img.shields.io/badge/plataforma-Windows%2010%20%7C%2011-0078D4?style=flat">
  <img alt="banco: somente leitura" src="https://img.shields.io/badge/banco-somente%20leitura-DC2626?style=flat">
  <a href="LICENSE"><img alt="licença: proprietária" src="https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-6B7280?style=flat"></a>
</p>

<p align="center">
  <img alt="Node.js: 18+" src="https://img.shields.io/badge/Node.js-18%2B-339933?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="JavaScript: ES2022" src="https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=flat&logo=javascript&logoColor=black">
  <img alt="HTML5" src="https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white">
  <img alt="CSS" src="https://img.shields.io/badge/CSS-1572B6?style=flat&logo=css&logoColor=white">
  <img alt="Firebird: banco do PDV" src="https://img.shields.io/badge/Firebird-banco%20do%20PDV-B71C1C?style=flat">
  <img alt="node-firebird: 2.21.0" src="https://img.shields.io/badge/node--firebird-2.21.0-CB3837?style=flat&logo=npm&logoColor=white">
  <img alt="PowerShell: 5.1" src="https://img.shields.io/badge/PowerShell-5.1-012456?style=flat">
  <img alt="WinForms: bandeja" src="https://img.shields.io/badge/WinForms-bandeja%20do%20Windows-512BD4?style=flat&logo=dotnet&logoColor=white">
  <img alt="SSE: tempo real" src="https://img.shields.io/badge/SSE-tempo%20real-7C3AED?style=flat">
  <img alt="SVG: gráficos e ícones" src="https://img.shields.io/badge/SVG-gr%C3%A1ficos%20e%20%C3%ADcones-FFB13B?style=flat&logo=svg&logoColor=black">
  <img alt="Lucide: ícones" src="https://img.shields.io/badge/Lucide-%C3%ADcones-F56565?style=flat&logo=lucide&logoColor=white">
  <img alt="QR code: gerador próprio" src="https://img.shields.io/badge/QR%20code-gerador%20pr%C3%B3prio-111827?style=flat">
  <img alt="Tailscale: acesso de qualquer lugar" src="https://img.shields.io/badge/Tailscale-acesso%20de%20qualquer%20lugar-242424?style=flat&logo=tailscale&logoColor=white">
  <img alt="node:test" src="https://img.shields.io/badge/node%3Atest-testes%20nativos-5FA04E?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="Playwright: capturas" src="https://img.shields.io/badge/Playwright-capturas-2EAD33?style=flat">
  <img alt="Atualização automática: GitHub" src="https://img.shields.io/badge/Atualiza%C3%A7%C3%A3o-autom%C3%A1tica%20pelo%20GitHub-181717?style=flat&logo=github&logoColor=white">
  <img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub%20Actions-testes%20e%20lint-2088FF?style=flat&logo=githubactions&logoColor=white">
</p>

O PDV da loja guarda as vendas num banco Firebird (`xxx.FDB`), mas não mostra, em tempo real e num só lugar, quanto cada vendedor vendeu, em qual forma de pagamento e o que saiu em documento fiscal. A Central de Relatórios FDB **lê** esse banco, sem nunca alterá-lo, e publica na rede da loja um relatório que se atualiza automaticamente a cada venda, cancelamento ou autorização da SEFAZ, com **Gerencial, NFC-e e NF-e** por vendedor, forma de pagamento e item.

Ela roda em segundo plano no Windows, com ícone na bandeja: inicia com o computador, se recupera de quedas e abre pelo navegador em qualquer computador ou celular da loja, ou de fora dela, pelo Tailscale.

<p align="center">
  <img src="docs/capturas/classico-pc.png" alt="Relatório clássico no computador, com a lista de vendas do dia, os totais por tipo e por vendedor" width="100%">
</p>

## Capturas de tela

| Painel de tela única (Relevo) | No celular |
|---|---|
| ![Painel de tela única Relevo, com indicadores, vendas por hora, ranking de vendedores e a lista de vendas](docs/capturas/painel-pc.png) | <img src="docs/capturas/painel-celular.png" alt="Painel Relevo no celular, com as abas Resumo, Vendas, Pagamentos e Equipe" width="260"> |

| Painel Cockpit operacional (navegação em dock) | Painel Cockpit operacional (navegação em painel lateral) |
|---|---|
| ![Painel Cockpit operacional com a navegação em dock, o total do dia em destaque, faixa de alertas e lista de vendas](docs/capturas/painel-operacional.png) | ![Painel Cockpit operacional com a navegação em painel lateral, dividida em documentos, conferências e ferramentas](docs/capturas/painel-operacional-lateral.png) |

| Cockpit operacional: painel lateral com grupos recolhidos | Cockpit operacional: modo escuro com o dock |
|---|---|
| ![Painel Cockpit operacional com o painel lateral de grupos recolhidos, mostrando só o título de cada grupo e o selo de alertas](docs/capturas/painel-operacional-grupos.png) | ![Painel Cockpit operacional no modo escuro, com o dock em azul-marinho e borda azul](docs/capturas/painel-operacional-escuro.png) |

| Cockpit operacional: painel lateral recolhido | Cockpit operacional: painel lateral no modo escuro, com período rápido e resumo |
|---|---|
| ![Painel Cockpit operacional com o painel lateral recolhido, mostrando só os ícones, os selos e a situação do PDV](docs/capturas/painel-operacional-recolhido.png) | ![Painel Cockpit operacional no modo escuro com o painel lateral expandido, mostrando o período rápido, o resumo do dia e os vendedores](docs/capturas/painel-operacional-lateral-escuro.png) |

| Cockpit operacional: paleta de comandos (Ctrl+K) |
|---|
| ![Painel Cockpit operacional com a paleta de comandos aberta por Ctrl+K, listando atalhos de período, modo, tela cheia e vendedores](docs/capturas/painel-operacional-comandos.png) |

| Cockpit operacional em tela média (1280 px): Vendedores na coluna da direita e dica nos gráficos do total |
|---|
| ![Painel Cockpit operacional em tela de 1280 px, com o painel Vendedores na coluna da direita, cartões de indicadores de uma linha e a dica da barra de vendas por hora do cartão do total](docs/capturas/painel-operacional-medio.png) |

| Busca com coringas | Relatório clássico no celular | PIN de acesso (opcional) |
|---|---|---|
| ![Janela de ajuda com os coringas da busca: exclusões por colchetes e filtros por valor](docs/capturas/busca-coringas.png) | <img src="docs/capturas/classico-celular.png" alt="Relatório clássico no celular, com cartões compactos e a barra fixa de ações" width="220"> | <img src="docs/capturas/pin.png" alt="Página para digitar o PIN de acesso, exibida aos aparelhos da rede quando o PIN está ligado" width="220"> |

| Descontos acima do permitido (clássico) | Descontos no painel (celular) |
|---|---|
| ![Janela com as vendas que passaram do desconto máximo do grupo, com o percentual aplicado, o limite e o valor excedido](docs/capturas/descontos-classico.png) | <img src="docs/capturas/descontos-painel.png" alt="Painel Relevo no celular, com a janela de descontos acima do permitido aberta" width="260"> |

| PIN de usuário e PIN de administrador definidos nas Configurações |
|---|
| <img src="docs/capturas/pin-configuracoes.png" alt="Janela Editar configurações na seção PIN de acesso, com os campos do PIN de usuário e do PIN de administrador vazios, a escolha de onde pedir o PIN e os botões de salvar e remover" width="520"> |

| Entrada com o PIN de administrador |
|---|
| <img src="docs/capturas/pin-administrador.png" alt="Página que pede o PIN de administrador para liberar o aparelho, com o campo preenchido por pontos e o botão Entrar" width="360"> |

| Descontos por grupo: o grupo é escolhido na lista do banco |
|---|
| <img src="docs/capturas/descontos-grupos.png" alt="Janela Editar configurações com o campo Grupo de produtos como lista de escolha e o desconto máximo de cada grupo" width="520"> |

| Busca "cartao": só as vendas pagas em Crédito ou Débito |
|---|
| <img src="docs/capturas/busca-cartao.png" alt="Relatório clássico com a palavra cartao na busca: a lista mostra só as vendas pagas em crédito ou débito, com o total delas no cabeçalho da lista" width="100%"> |

| Atualização automática: intervalo da procura, instalação automática e botões Procurar agora e Instalar agora |
|---|
| <img src="docs/capturas/atualizacao.png" alt="Janela Editar configurações na seção Atualização automática, com o intervalo da procura, a instalação automática, a versão instalada, o aviso de versão nova e os botões Procurar agora e Instalar agora" width="520"> |

As capturas usam dados fictícios e são geradas pelo próprio projeto (`npm run capturas`).

<a id="recursos"></a>
## Recursos

- **Tempo real.** Venda nova aparece na tela em cerca de 0,3 s, sem apertar nada. O servidor percebe vendas, cancelamentos, trocas de vendedor ou de pagamento e autorizações de NFC-e, e avisa as telas abertas na hora.
- **Hoje, uma data ou um período.** Totais por tipo e por vendedor, detalhe de cada venda (itens, descontos, pagamentos, cliente, natureza e hora) e reconciliação automática: uma gerencial convertida em NFC-e ou NF-e não é contada duas vezes e, quando convertida no mesmo dia, mantém a hora da gerencial; NF-e rejeitada pela SEFAZ é descartada.
- **Dois jeitos de ver.** Sete **temas clássicos** (a tabela completa, com visualização simples ou detalhada com gráficos) e sete **painéis de tela única**, em que tudo cabe numa tela e só a lista de vendas rola. Veja [Painéis](#paineis).
- **Busca poderosa.** Filtros por valor, intervalo, soma de vendas, teto da soma (`@5000`), horário, campo, "ou", "e" e exclusões, que podem ser combinados. Veja [Busca e filtros](#busca).
- **Computador e celular.** Layout próprio para cada tela. O celular abre o relatório com um QR code, e as páginas saem compactadas (gzip) para gastar menos dados.
- **De qualquer lugar.** Pelo Tailscale (gratuito), no 4G ou em outro Wi-Fi, sem abrir porta no roteador e sem expor nada na internet. Veja [Acesso fora da loja](#fora).
- **Cada aparelho do seu jeito.** Avisos, termos proibidos, teclas de atalho, apelido e opções de tela são guardados por aparelho; só o computador do servidor (ou o administrador) muda o padrão de todos.
- **Controle de descontos por grupo.** Você escolhe os grupos de produto do sistema e o desconto máximo de cada um; a venda com item acima do limite ganha um alerta e entra numa área só dela (botão **Descontos**, que só aparece quando há resultado). Veja [Descontos acima do permitido](#descontos).
- **Somente leitura, de verdade.** Nenhum `INSERT`, `UPDATE` ou `DELETE`: duas travas independentes impedem qualquer escrita no banco do caixa. Veja [Segurança](#leitura).
- **PIN de acesso opcional (recomendado).** Vem desligado e, sem ele, qualquer aparelho ligado à rede da loja abre o relatório. É definido em Configurações → *PIN de acesso*, no computador do servidor ou pelo administrador. O **PIN de administrador** (opcional) libera para o aparelho tudo o que o computador do servidor faz. Pode valer para todos os aparelhos da rede ou só para o acesso de fora (Tailscale ou internet); cada aparelho digita uma vez e o computador do servidor nunca pede.
- **Configurações protegidas contra perda.** O `config.json` tem uma cópia de segurança automática: se o arquivo ficar vazio ou com erro (queda de energia, edição interrompida), o nome da loja, o PIN e o banco voltam da cópia.
- **Lê o banco certo.** Se a máquina guarda mais de um arquivo de banco (o do PDV e cópias paradas, de uma migração ou de uma cópia de segurança), o sistema compara a data da última venda de cada um e usa o de atividade mais recente, em vez de ficar com o primeiro que abre. Veja [Qual banco o sistema lê](#qual-banco).
- **Fácil de ler e de usar.** Textos com contraste confortável, letras de no mínimo 12 px nos painéis, botões grandes o bastante para o toque no celular e navegação completa pelo teclado, com o foco sempre visível (leitores de tela também são atendidos).
- **Atualização automática.** O sistema procura no GitHub, uma vez por dia (você escolhe o intervalo), se há uma versão nova e, se houver, troca os arquivos da própria pasta e reinicia automaticamente, sem nada a fazer. Há também o botão **Procurar agora**. Veja [Atualização automática](#atualizacao).
- **Funciona sem internet.** Gráficos, ícones e QR code são gerados pelo próprio sistema; só a procura de atualizações usa a internet (e pode ser desligada).
- **Sempre no ar.** Inicialização automática, watchdog que reinicia o servidor se ele cair ou travar, reconexão automática com o banco e aviso na tela quando o servidor sai do ar.

<a id="instalacao"></a>
## Instalação

Requisitos: Windows 10 ou 11 e acesso ao Firebird do PDV (no mesmo computador ou na rede, porta 3050). O Node.js e o módulo `node-firebird` são instalados automaticamente.

1. **Copie a pasta do sistema** para o computador que vai servir os relatórios (pode ser uma pasta de rede).
2. **Execute `instalar-na-inicializacao.bat`** com duplo clique. Ele pede permissão de administrador, instala o que faltar, pergunta o nome da loja, libera a porta 7734 no firewall (em redes privadas e de domínio; em qualquer outra, só para o Tailscale), cria a inicialização automática e liga o servidor.
3. **Abra o relatório:** duplo clique no ícone da bandeja ou `http://localhost:7734`.
4. **Defina um PIN de acesso (recomendado):** no computador do servidor, em *Configurações → PIN de acesso*. Ele vem desligado e, sem ele, qualquer aparelho ligado à rede da loja abre o relatório.

<a id="rede-publica"></a>
> **Rede marcada como pública no Windows:** o Windows costuma marcar redes novas como públicas e, nesse caso, os outros computadores e celulares não abrem o relatório; o instalador avisa quando isso acontece. Se for a rede da loja, abra, no computador do servidor, *Configurações do Windows → Rede e Internet → Propriedades* da rede em uso e, em *Tipo de perfil de rede*, escolha **Rede privada**. Deixe como públicas as redes de hotéis, aeroportos e cafés: nelas, o relatório fica fechado para os outros aparelhos. Quem instalou uma versão anterior tem a porta liberada em qualquer rede até executar o instalador novamente. O acesso pelo [Tailscale](#fora) não depende desse ajuste: o instalador cria para ele uma regra de firewall própria, que vale em qualquer tipo de rede e só para os endereços do Tailscale (`100.64.0.0/10`).

Banco com senha própria? Defina `fbUser` e `fbPass` no `config.json` (veja [Configuração](#configuracao)). Para só experimentar, sem inicialização automática, execute `gerar_relatorio_do_dia.bat`.

<details>
<summary><b>O que a inicialização automática faz</b></summary>

A tarefa é do **usuário que está usando o computador** (mesmo quando a permissão de administrador é dada com outra conta) e dispara **ao fazer logon** e **ao ligar o computador**, sem condições de ociosidade, energia ou rede, inclusive em notebook na bateria. Se falhar, tenta novamente a cada minuto (até 99 vezes), não tem limite de tempo, nunca abre uma segunda cópia e espera até 30 minutos pela pasta de rede e pelo banco. Nada aparece na tela ao ligar o computador: com o sistema numa pasta local, a tarefa abre o `launcher.vbs` diretamente; numa pasta de rede, a própria tarefa espera a pasta ficar disponível, em segundo plano. Ao instalar, a pasta antiga `%LOCALAPPDATA%\RelatoriosBootstrap` (de versões anteriores) é apagada.

</details>

<details>
<summary><b>Remover a inicialização automática</b></summary>

Execute **`remover-inicializacao.bat`**. Ele remove a tarefa agendada (com qualquer nome, inclusive de versões antigas), o atalho na pasta Inicializar, as entradas `Run` do registro, a pasta antiga `%LOCALAPPDATA%\RelatoriosBootstrap`, a espera pela rede em andamento e a regra de firewall do Tailscale. Antes, pergunta se deve **encerrar os processos do relatório**: **S** encerra o servidor de forma ordenada (as telas abertas mostram "Servidor de relatórios encerrado"); **N** deixa o servidor ligado até você sair pela bandeja ou reiniciar o computador.

Só são tocados processos `node`, `powershell`, `wscript` e `cscript` que citam arquivos do sistema; um editor com um desses arquivos aberto nunca é encerrado. O UAC só é pedido se algum item exigir. Não são apagados o `config.json`, os logs, o cache nem a regra de firewall da rede local. Para reativar, execute o instalador novamente.

</details>

<a id="uso"></a>
## Uso

| Para… | Faça isto |
|---|---|
| Ver as vendas de hoje | Duplo clique no ícone da bandeja, `gerar_relatorio_do_dia.bat` ou `http://IP:7734/` |
| Abrir no celular | Botão **Celular** no topo (mostra um QR code). Nos painéis: **Configurações → Ferramentas → Abrir no celular**. Na bandeja: *Abrir no celular (QR code)* |
| Abrir fora da loja (4G, outro Wi-Fi) | **Celular → Fora da loja**, com o Tailscale (veja [Acesso fora da loja](#fora)) |
| Ver uma data | `gerar_relatorio_por_data.bat` (aceita `D/M`, `DD/MM` ou `DD/MM/AA[AA]`) |
| Ver um período | Botão **Por período**, `gerar_relatorio_intervalo.bat` ou `http://IP:7734/periodo` |
| Forçar a atualização (ler o banco novamente) | Botão **Atualizar** no topo (no clássico e nos painéis; num período, refaz o próprio período) ou bandeja → *Atualizar dados de hoje* |
| Trocar o tema ou usar um painel de tela única | Botão **Tema**: **Temas clássicos** ou **Painéis de tela única** |
| Abrir o relatório clássico sem trocar o painel escolhido | No painel, **Configurações → Abrir o relatório clássico**, ou `http://IP:7734/?classico=1` |
| Mudar visualização, desempenho, recarga ou tamanho do texto | **Configurações → Nesta tela** (vale na hora, só neste aparelho) |
| Dar um nome ao aparelho ou mudar avisos, proibidos e teclas só dele | **Configurações → Minhas preferências** (veja [Aparelhos](#aparelhos)) |
| Ocultar as vendas com itens proibidos | Botão **Proibidos** ou a tecla `Insert` |
| Tirar todos os filtros | Botão **Limpar filtros** |
| Ver as vendas com desconto acima do permitido | Botão **Descontos** (só aparece quando há venda assim) ou o ícone de alerta na venda. Os limites ficam em **Configurações → Descontos por grupo** (veja [Descontos acima do permitido](#descontos)) |
| Procurar uma versão nova do sistema | **Configurações → Atualização automática → Procurar agora** (só no computador do servidor); veja [Atualização automática](#atualizacao) |
| Trocar o banco ou ver a data da última venda de cada banco | Bandeja → *Configurações → Selecionar banco (FDB)*, ou `http://IP:7734/selecionar-fdb` (a lista mostra a última atividade registrada em cada arquivo e marca o mais recente) |
| Configurar o sistema | Botão **Configurações** no computador do servidor, ou `http://IP:7734/config` |
| Ver quem está conectado ou editar um aparelho | Bandeja → *Dispositivos conectados* |
| Reiniciar o servidor | Bandeja → *Reiniciar servidor*, ou `api.ps1 -Endpoint restart` |

### Atalhos de teclado

Fora dos campos de texto:

| Tecla | Ação |
|---|---|
| `Insert` ou `CapsLock`+`P` | Acrescenta `[proibidos]` à busca: oculta as vendas com itens proibidos |
| `Delete` | Acrescenta `[-proibidos]`: mostra **só** as vendas com itens proibidos |
| `Esc` | Fecha as janelas |
| `↑` `↓`, `Enter` e `/` (painéis) | Escolhem a linha, abrem o detalhe da venda e vão para a busca |
| Personalizadas | **Configurações → Teclas de atalho**: F1 a F12, Insert, Delete, Home, End, PageUp, PageDown e combinações com Ctrl e Alt. A tecla coloca um comando na busca e pode executar uma ação (copiar, coringas, período, atualizar, abrir no celular, limpar, trocar o tema etc.) |

<a id="descontos"></a>
## Descontos acima do permitido

Para saber quando um vendedor deu mais desconto do que o permitido, você define o limite de cada **grupo de produtos** e o sistema avisa quando um item passa dele.

1. Abra **Configurações** (no computador do servidor) e vá em **Descontos por grupo**. Toque em **Adicionar grupo**, **escolha o grupo na lista** (são os grupos de produto cadastrados no sistema do PDV, trazidos do banco) e informe o **desconto máximo, em %**. Repita para outros grupos. Em **Demais itens**, se quiser, defina um limite para os produtos que não estão em nenhum grupo da lista (vazio = sem limite). Depois, **Salvar configurações**.
2. Quando uma venda tiver um item com desconto maior que o limite do grupo dele, ela ganha um **ícone de alerta** na lista (e no cartão do celular). Passe o mouse (ou segure o dedo) no ícone para ver quais itens passaram.
3. O botão **Descontos**, no topo, só aparece quando há alguma venda assim (e mostra quantas). Ele abre a área **Descontos acima do permitido**: todas as vendas com item acima do limite, da mais recente para a mais antiga, com o item, o grupo, o desconto dado, o limite e quanto passou. É possível filtrar por vendedor; ao clicar numa venda, abrem-se os detalhes, onde o item aparece marcado.

Como o desconto de cada item é calculado: o PDV guarda o desconto numa linha própria. A linha logo abaixo de um item vale para **esse** item; a linha no fim da venda (com 2 ou mais itens) vale para **todos**, na mesma proporção. O percentual é o desconto dividido pelo valor do item sem desconto; **exatamente no limite é permitido**.

> Os grupos de produto são lidos do banco só com consulta de leitura: o sistema procura na tabela de produtos a coluna do grupo (pelo nome, também variações como categoria, departamento, seção, setor ou família) e, se ela guardar só códigos, procura a tabela com os nomes (grupos, categorias etc.); sem essa tabela, a lista oferece "Grupo 12", "Grupo 15" e assim por diante. Quando a tabela de produtos não tem nenhuma coluna com nome de grupo, o sistema procura automaticamente uma tabela de grupos (nome parecido com grupo, categoria, departamento, seção, setor, família, classe ou linha) e a coluna de produtos, de qualquer nome, cujos valores batem com a chave dessa tabela (ou com o próprio nome do grupo, quando o banco não usa código); a janela informa de onde saem os grupos, e o resultado fica guardado em `grupos-descoberta.json` para não repetir a procura a cada venda. O grupo é sempre escolhido na lista do banco, nunca digitado. Se o banco não informar nenhum grupo, o botão **Adicionar grupo** fica desativado e a janela explica o motivo e traz o quadro **Detalhes técnicos do banco**, com as colunas, as tabelas e o botão **Copiar detalhes** (só nomes, nunca dados); os grupos já salvos continuam editáveis. Quando há limites configurados e algum item fica sem grupo (banco sem a coluna do grupo, produto não cadastrado ou falha de leitura), o sistema avisa no auto-teste e no `relatorio.log`; esses itens não são alcançados pelo limite por grupo (valem só os limites dos demais itens, se houver). Veja também [Solução de problemas](#problemas).

<a id="busca"></a>
## Busca e filtros

A caixa de busca aceita filtros que podem ser combinados; a lista completa fica no botão **Ajuda** (janela **Coringas**). Os botões **Todos / Gerencial / NFC-e / NF-e** restringem o tipo. Horários usam dois-pontos (`08:26`, `9:35`, `0*:4*`, `08:00-12:00`); sem os dois-pontos, o texto não é reconhecido como horário e a busca o trata como valor em reais ou como texto comum. A busca dos [painéis](#paineis) é a mesma, com os mesmos resultados.

| Coringa | Significado | Exemplo |
|---|---|---|
| `>` `>=` `<` `<=` | Valor maior / menor | `>100`, `<150-granel` |
| `100-200` | Intervalo de valores | `50-80` |
| `=151` / `=151*5` | Vendas que somam o alvo: o sistema procura a combinação exata (com tolerância); sem ela, mostra a maior soma abaixo do alvo | `=151*5` |
| `@5000` | Teto da soma: entram as maiores vendas filtradas que somam até 5000, sem passar do limite. Pode vir colado ou separado por `+` | `>150+gerencial@5000` |
| `*` `/` `?` | Padrões de dígitos no valor (a `/` nas pontas também aceita nenhum dígito) | `15*`, `/15/`, `1?0` |
| `palavra*` · `*palavra` · `*palavra*` | Começa / termina / contém | `RACAO*`, `*GATO` |
| `A\|B` | Ou | `dinheiro\|pix` |
| `+` | E | `>50+dinheiro+-entrega` |
| `-termo` | Exclui | `dinheiro-cartao`, `>100-pix` |
| `nfce` · `nfe` | Vendas pelo tipo do documento; também vale `nfc-e`, `nf-e`, `tipo:nfce` e `tipo:ger` | `nfce+>100`, `-nfe` |
| `cartao` | Vendas pagas em cartão, isto é, em **Crédito ou Débito**; também vale `cartão`, `cartoes`, `cartões`, `cartao credito` e `cartao debito`. Sem o `-` inclui; com o `-` (ou `[cartao]`) exclui | `cartao`, `-cartao`, `>100-cartao`, `cartao\|pix`, `pag:cartao` |
| `[a,~b,=c]` | Lista de exclusão (token, contém, exato) | `[granel,~entrega,=pix]` |
| `[proibidos]` / `[-proibidos]` | Oculta / isola vendas com itens proibidos | `[-p]` |
| `08:26` · `9:35` | Horário exato (hora ou minuto com um dígito vale com zero: `9:35` é `09:35`) | `08:26` |
| `0*:4*` · `1?:00` | Coringas no horário (`*` para qualquer quantidade de dígitos, `?` para um) | `0*:4*` (ex.: 00:40, 03:49, 09:45) |
| `08:00-12:00` | Faixa de horários, inclusive (se o início for depois do fim, passa da meia-noite) | `22:00-02:00` |
| `>14:00` · `>=14:00` · `<14:00` · `<=14:00` | Depois, a partir, antes ou até um horário | `>14:00` |
| `-08:26` · `[08:26]` | Exclui as vendas de um horário | `[0*:4*]` |
| `vendedor:` `item:` `caixa:` `numero:` `cliente:` `hora:` `pag:` `nat:` `tipo:` | Por campo (`hora:14` = só a hora; `hora:08:26` = horário completo) | `vend:FULANO`, `hora:08:26`, `tipo:nfce` |

<a id="paineis"></a>
## Painéis de tela única

Uma categoria de temas própria, separada dos temas clássicos: em vez de mudar só as cores, cada painel muda o layout inteiro. Tudo cabe numa tela e **só a lista de vendas rola**, com os mesmos dados do relatório, ao vivo e somente leitura. Ao abrir, a tela não "pula": os indicadores e o rodapé já têm o espaço reservado antes de os dados chegarem. Para escolher, abra **Tema → Painéis de tela única**; o relatório de hoje e o de período passam a abrir no painel escolhido (a escolha fica salva no navegador). Para voltar, escolha um tema em **Temas clássicos**.

| Painel | Estilo |
|---|---|
| **Relevo** | Claro e macio, em relevo: painéis que saltam da tela e tabela afundada |
| **Relevo escuro** | O mesmo relevo em tons de grafite, confortável para a noite |
| **Central de comando** | Escuro e técnico: linhas finas, cantos de mira e números em destaque |
| **Vidro** | Painéis de vidro fosco sobre um fundo de luzes suaves |
| **Nítido** | Claro e plano: linhas finas e tipografia precisa, com o máximo de linhas na tela |
| **Administrativo** | Neutro e moderno: menu lateral que recolhe, cartões discretos, vendedores com avatar e modo claro ou escuro (sem escolha, segue o aparelho) |
| **Cockpit operacional** | Sóbrio e de alta leitura, em azul (o mesmo do botão Atualizar), com o dock e o painel lateral nas cores do tema (claros no modo claro e em azul-marinho no modo escuro) e uma borda azul própria no dock, com verde, âmbar e vermelho nos estados: total do dia em destaque, cartões em mosaico, navegação à sua escolha (dock flutuante ou painel lateral), contagens ao vivo, faixa de alertas e modo claro ou escuro |

Em todos eles:

- **Indicadores:** total vendido, ticket médio, itens vendidos, maior venda (vendedor e hora), média por hora, última venda e quanto saiu em documento fiscal.
- **Tabela compacta de vendas:** hora com segundos, tipo, número, caixa, vendedor, cliente ou natureza, itens, desconto (percentual, com o valor na dica), pagamento e total. Clique no título da coluna para ordenar; o rodapé mostra quantidade, soma e ticket do que está na lista.
- **Painéis em volta:** por tipo, formas de pagamento e caixas (um clique filtra a tabela), ranking de vendedores (que acompanha a busca e os demais filtros), vendas por hora (com o pico em destaque e uma dica por barra), produtos mais vendidos e conversões em nota fiscal.
- **As mesmas ferramentas do relatório clássico:** botão **Atualizar** no topo (lê o banco novamente sem recarregar a página; o ícone gira até os dados chegarem), busca com todos os coringas, **Copiar** (tudo, com itens, sem dinheiro, só gerencial), **Coringas**, **Proibidos**, **Limpar filtros**, teclas de atalho, **Gerar por período**, **Abrir no celular**, **Duplicatas**, **Auto-teste** e **Descontos** (ícone de alerta na venda, botão que só aparece com resultado e a mesma área do clássico).
- **Sempre em dia, como o clássico:** além da conexão em tempo real, o painel confere o servidor a cada 2,5 segundos (venda nova aparece mesmo em redes que bloqueiam o tempo real), mostra os avisos de correção de horário, exibe uma faixa quando o servidor sai do ar e busca os dados assim que ele volta. Erros da tela vão para o `relatorio.log`.
- **Detalhe da venda:** tipo, número, caixa, hora, vendedor, cliente, natureza, itens, desconto e cada forma de pagamento com o valor, além das cópias da venda.
- **Logo e fotos:** o logo dos painéis e as fotos dos vendedores (no Administrativo) são trocados com um clique, no computador do servidor. O ícone do sistema (`favicon.png`) não muda.
- **Leitura e acessibilidade:** fontes de no mínimo 12 px, contraste de cores de no mínimo 4,5 para 1, foco visível ao navegar com a tecla Tab, listas com rolagem alcançáveis pelo teclado e botões com pelo menos 44 px de altura no celular.
- **No celular:** abas **Resumo**, **Vendas**, **Pagamentos** e **Equipe**, cada uma cabendo na tela.
- **No tablet na horizontal:** a lista de vendas fica à esquerda, em toda a altura, com os indicadores em cima e as listas de apoio à direita (a coluna rola; "Conversões em nota fiscal" fica sempre visível, logo abaixo de "Por tipo"); assim ela mostra o nome do vendedor e as colunas de número e pagamento mesmo em tablets de 1194 a 1359 pixels de largura.
- **Configurações:** **Nesta tela** (desempenho, atualização, tamanho do texto), **Editar configurações** ou **Minhas preferências**, **Ferramentas**, **Abrir o relatório clássico** e **Trocar o logo**.

**Cockpit operacional, em detalhes:** nas telas médias (de 1000 a 1359 px, e até 1591 px com o painel lateral), o painel **Vendedores** ocupa a coluna da direita, do alto dos indicadores até a primeira linha das listas (cabem vários vendedores); *Por tipo* e *Caixas* descem até o fim da tela e *Conversões em nota fiscal* fica na coluna do meio; *Ticket médio*, *Itens vendidos*, *Maior venda* e *Média por hora* ocupam uma linha cada, sem cartões altos e vazios. Ao passar o mouse na barra de tipos de documento e nas barras por hora do cartão do total (e no minigráfico do resumo do dia, no painel lateral), uma dica mostra o valor, a quantidade de vendas e a participação no total. Em **Configurações → Desempenho**, *Automático*, *Completo* e *Leve* são botões separados (à esquerda, ao centro e à direita). No computador e no tablet deitado, tudo cabe na altura da tela, sem rolar a página: a rolagem fica só dentro das listas (vendas, vendedores, produtos, pagamentos e caixas), e o dock flutuante tem o seu espaço reservado embaixo, sem cobrir nada. o total do dia aparece grande, num cartão azul, com os demais indicadores ao lado; abaixo do valor, o cartão mostra o pico de vendas (hora, valor e quantidade, com um minigráfico por hora), a composição por tipo de documento e a primeira e a última venda, e esses detalhes se recolhem em telas baixas para nunca cobrir o total; verde, âmbar e vermelho aparecem só para indicar situações (tipo de documento, atenção e descontos). A navegação reúne tudo o que a loja usa no dia a dia e pode ficar em dois lugares, à sua escolha, pelos dois botões do cabeçalho: o **dock** (uma barra flutuante na parte de baixo da tela) ou o **painel lateral** (uma coluna à esquerda). A escolha fica guardada neste aparelho. No painel lateral, cada grupo (*Documentos*, *Conferências*, *Ferramentas* e *Ajustes*) abre e fecha com um clique no título; o item ativo continua visível e, quando um grupo fechado tem alertas, o título mostra o total em um selo vermelho. Essa escolha também fica guardada. Logo abaixo da marca, o painel lateral traz o **período rápido** (*Hoje*, *Ontem*, *7 dias* e *Mês*, sem abrir o calendário) e o **resumo do dia** (total, número de vendas, ticket médio e as vendas por hora); entre as conferências e as ferramentas ficam os **três primeiros vendedores**, e um clique em um deles filtra a lista de vendas. O botão com a seta, ao lado da marca, **recolhe** o painel para uma coluna só de ícones (e o expande novamente); a escolha fica guardada neste aparelho. Em *Documentos*, um clique mostra só gerencial, NFC-e ou NF-e, com a contagem de cada um. Em *Conferências* ficam os descontos acima do limite (selo vermelho), as duplicatas (selo âmbar) e os termos proibidos. Em *Ferramentas* ficam o período, o QR code para abrir no celular, os coringas da busca, o auto-teste e o relatório clássico. Quando há algo a conferir, uma **faixa de alertas** no alto avisa (descontos acima do limite e conversões em nota fiscal) e leva direto à janela correspondente. No computador o painel lateral mostra os nomes; em tablets ele vira uma trilha de ícones; no celular a navegação é sempre uma faixa rolável sob o cabeçalho. Os indicadores têm um ícone em quadro colorido, o período fica num botão com calendário ao lado da busca e, no painel lateral, aparecem a marca da loja no alto, a hora da última atualização e, no rodapé, a situação da conexão com o PDV. Em telas largas, o cartão do total mostra ao lado o ritmo das vendas (última hora, intervalo médio e maior pausa) e cada indicador ganha um rodapé com detalhes (por exemplo, menor venda e mediana). Na tabela de vendas, a coluna *Cliente / natureza* some quando está vazia, as colunas curtas ficam centralizadas e a etiqueta do tipo cabe inteira. Em *Conversões em nota fiscal*, quando não há conversões, o cartão mostra quanto do total ainda está sem nota fiscal (gerencial) e as maiores gerenciais a converter, sempre com dados do banco. O dock flutua sobre o painel, sem ocupar uma faixa própria, e pode ser minimizado (botão na extremidade da barra) e restaurado quando for preciso; a escolha fica guardada neste aparelho. Além dos documentos, conferências e ferramentas, ele traz os ajustes: modo claro ou escuro, trocar de painel e configurações. No modo dock, a barra mostra só ícones: ao aproximar o mouse, o ícone cresce como na barra de tarefas do Windows e uma etiqueta exibe o nome completo e a contagem. Os tipos de documento usam azul, azul-turquesa, violeta e âmbar, escolhidos para serem distinguidos mesmo por quem não enxerga bem as cores. O gráfico de vendas por hora não faz parte deste painel: a lista de vendas ocupa o espaço dele, no alto da área de listas. O painel só mostra o que o banco informa: nada é inventado. No painel lateral, o bloco **Exibição** traz o **anel de atualização** (há quantos segundos o painel leu os dados; fica âmbar após 2 minutos), o botão de **linhas compactas** (a escolha fica salva neste aparelho) e o de **tela cheia**. **Ctrl+K** (ou Cmd+K) abre a **paleta de comandos**: digite para achar períodos, atualizar, modo claro e escuro, configurações, busca ou um vendedor; setas navegam, Enter executa e Esc fecha (vale também na navegação em dock). As roscas de **Por tipo** e **Formas de pagamento** aparecem em qualquer tamanho de tela: completas, com o total no centro, quando o cartão é largo; em cartões estreitos (notebook), uma mini rosca fica no canto do título.

Endereço direto de cada painel: `http://localhost:7734/painel/relevo/` (troque `relevo` por `relevo-escuro`, `comando`, `vidro`, `nitido`, `administrativo` ou `operacional`); para um período, acrescente `?i=2026-11-01&f=2026-11-13`. O arquivo de relatório aberto direto do disco, gerado pelos `.bat`, continua sempre no layout clássico.

<a id="celular"></a>
## Celular e rede da loja

- **Abrir no celular:** clique em **Celular** no topo do relatório (ou na bandeja → *Abrir no celular*) e aponte a câmera para o QR code. O celular precisa estar no **mesmo Wi-Fi**; o endereço é o IP da máquina na rede (`http://IP:7734/`).
- **Layout próprio:** a página rola inteira, com cartões compactos e uma barra fixa com **Copiar**, **Vendas** e **Mais**.
- **Quem está conectado:** cada aparelho que abre o relatório aparece no log (`[CONEXAO]`) e na janela *Dispositivos conectados* da bandeja, com tipo, modelo, sistema, navegador, IP, **nome do aparelho** (e o apelido, se houver), preferências e páginas acessadas.
- **PIN de acesso (opcional):** com `pinAcesso` preenchido no `config.json`, cada celular ou computador da rede pede o PIN na primeira vez e depois lembra dele. O computador do servidor nunca pede. Há também o **PIN de administrador** (`pinAdmin`, de 6 a 12 dígitos): quem entra com ele (Configurações → *Entrar como administrador*, ou o endereço `/entrar?admin=1`) altera configurações, banco de dados, atualização e PINs pela rede; **Sair do modo administrador** encerra esse acesso no aparelho de forma definitiva: mesmo um código copiado dele deixa de valer, e os outros administradores continuam conectados. Entregue esse PIN somente a quem cuida do sistema.
- **Menos dados e bateria:** as páginas saem compactadas (gzip) e, com a aba em segundo plano, o relatório consulta o servidor no máximo a cada 5 segundos.

<details>
<summary><b>Como o nome do aparelho é descoberto</b></summary>

O navegador não envia o nome configurado no aparelho; o servidor pergunta ao próprio aparelho pela rede: **Bonjour/mDNS** (iPhone, iPad, Mac e muitos Android), **NetBIOS** (computadores Windows) e, como reserva, o **DNS do roteador**. Sem resposta (rede de visitantes, roteador que bloqueia o Bonjour), aparece "não informado pelo aparelho".

```
[CONEXAO] Novo dispositivo conectado: Celular iPhone (iOS 17.5, Safari 17.5) | IP 192.168.1.50 | nome: Celular-do-Caixa-1 (Bonjour)
[CONEXAO] Acesso: GET / ← Celular-do-Caixa-1 (192.168.1.50) → 200 (3 ms)
[CONEXAO] Dispositivo saiu: Celular-do-Caixa-1 (192.168.1.50) — conectado das 16:20 às 16:49 (30 min) | rotas: / ×5, /api/itens-venda ×2
```

</details>

<a id="fora"></a>
## Acesso fora da loja (Tailscale)

Para abrir o relatório no 4G ou em outro Wi-Fi, use o **Tailscale** (gratuito). Ele cria uma rede **privada e criptografada** só entre os seus aparelhos: não abre porta no roteador e o relatório não fica exposto na internet.

1. **No computador do servidor:** instale o Tailscale (<https://tailscale.com/download>) e entre com uma conta (Google, Microsoft ou Apple). No ícone dele, ative **Preferences → Run unattended**. No painel <https://login.tailscale.com/admin/machines>, abra o menu do computador da loja e escolha **Disable key expiry**, para que ele não se desconecte depois de 180 dias.
2. **No celular:** instale o app **Tailscale**, entre com a **mesma conta**, permita a configuração de VPN e deixe-o ligado.
3. **No relatório:** **Celular → Fora da loja** (ou bandeja → *Abrir no celular*) e escaneie o QR code. O endereço usa o **nome fixo** da máquina no Tailscale, por exemplo `http://pc-loja.tailxxxx.ts.net:7734/`; o IP `http://100.x.y.z:7734/` também funciona.

O nome (MagicDNS) e o IP `100.x` só mudam se alguém renomear a máquina ou a rede no painel, ou se a máquina for removida e adicionada novamente; pode salvar nos favoritos. Não é preciso reiniciar o servidor nem mexer no roteador: o sistema detecta o Tailscale automaticamente.

<a id="compartilhar"></a>
<details>
<summary><b>Liberar o acesso para outra pessoa (sem passar o seu e-mail)</b></summary>

Use o **compartilhamento de máquina** do Tailscale: a pessoa entra com a conta **dela** e você libera **só o computador da loja**. Ela não entra na sua conta, não vê seus outros aparelhos, e o acesso pode ser retirado a qualquer momento.

1. **A outra pessoa** instala o app **Tailscale** no celular e entra com a conta dela.
2. **Você**, no painel <https://login.tailscale.com/admin/machines>, abre o menu do computador da loja, escolhe **Share…** e **Copy share link** (ou convida pelo e-mail dela), e envia o link.
3. **Ela abre o link** já logada na conta dela e toca em **Accept**.
4. **Ela acessa** pelo mesmo endereço: `http://pc-loja.tailxxxx.ts.net:7734`.

Para retirar o acesso, remova o compartilhamento no mesmo menu. No relatório, ela é um aparelho como os outros: tem preferências e apelido próprios e **não** muda configurações do sistema, banco nem ícone. Pelo Tailscale ela também **não** reinicia nem encerra o servidor, não lê o log, não lista aparelhos nem abre programas (veja `gestaoViaTailscale` na tabela de opções). Não use **Invite users** para isso: o convidado entra na **sua** rede e pode ver todos os seus aparelhos.

</details>

> Túneis públicos (cloudflared, ngrok) deixam o endereço aberto na internet e não são recomendados. Se usar um, quem chega por ele é tratado como aparelho externo e precisa do PIN, quando ele está ligado; com o PIN desligado, ou com o túnel instalado em outro computador, o domínio dele só é aceito se estiver em `enderecosPermitidos` (veja [Configuração](#configuracao)).

<a id="aparelhos"></a>
## Preferências de cada aparelho

Cada celular ou computador tem as **suas** preferências; quando um muda, os outros não são afetados.

| Onde | O quê |
|---|---|
| **Configurações → Nesta tela** | Visualização, desempenho, recarregar ou não ao detectar mudanças e tamanho do texto (salvos no próprio navegador; o tamanho é aplicado até onde a tela comporta sem cortar nada, e o menu mostra o valor em uso) |
| **Configurações → Minhas preferências** | **Nome deste aparelho** (apelido, ex.: "Celular do Caixa 1"), duração dos avisos, termos proibidos (com **Importar do servidor** e **Juntar com os do servidor**) e teclas de atalho |

Só é guardado o que foi alterado; o resto segue o **padrão do servidor**, e **Voltar ao padrão do servidor** desfaz (o apelido fica). O **computador do servidor** (e o aparelho que entrou com o PIN de administrador) é o único que muda o padrão de todos, as configurações do sistema e o banco; ele também pode aplicar o padrão a todos os aparelhos e editar ou restaurar um aparelho conectado. As preferências ficam em `preferencias-aparelhos.json`, na pasta do sistema, e cada aparelho é reconhecido por um cookie com um código aleatório (`fdb_ap`).

<a id="qual-banco"></a>
## Qual banco o sistema lê

Algumas máquinas guardam **mais de um arquivo de banco**: o que o PDV usa e cópias paradas (restos de uma migração, cópias de segurança, uma instalação antiga). A cópia parada abre normalmente e tem as mesmas tabelas, mas os preços, o estoque e as vendas estão antigos, sem nenhum aviso de erro.

Por isso, ao iniciar, quando há **mais de um banco candidato** (o escolhido por você, se houver, e os arquivos existentes nos locais conhecidos), o sistema:

1. abre cada candidato **só para leitura** e procura, pelo catálogo do próprio banco, a data mais recente registrada nas vendas (por padrão, a coluna de data da tabela de vendas; tabelas e colunas de vencimento ou de validade são ignoradas, assim como datas no futuro distante);
2. **usa o de atividade mais recente**, mas só troca de banco se a diferença passar de **2 dias**: dentro desse prazo vale o primeiro da lista, para um banco escolhido por você não trocar à toa;
3. registra no `relatorio.log` a data de cada banco, a coluna medida e a escolha (por exemplo, `Entre 2 bancos que abrem, vale 127.0.0.1:... (dados mais recentes: 17/12/2026)`).

Se o sistema não encontra nenhuma data (ou há um só candidato, o caso da maioria das lojas), **nada muda**: vale o primeiro banco que abre, como sempre, e nenhum arquivo a mais é aberto. A medição usa apenas consultas de leitura, nunca escreve no banco e nunca cria índices.

Ajustes opcionais no `config.json`, para quem precisar corrigir um caso que a descoberta automática não resolve:

| Chave | Padrão | Para que serve |
|---|---|---|
| `colunaFrescor` | `""` | Coluna que indica a atividade do banco, no formato `TABELA.COLUNA` (por exemplo, `NFCE.DATA`) ou só `COLUNA`; tem preferência sobre a descoberta automática |
| `toleranciaFrescorDias` | `2` | Diferença mínima, em dias, para trocar de banco (de 0 a 365) |

Na página **Selecionar banco** (`/selecionar-fdb`), cada arquivo encontrado neste computador mostra a data da última atividade e o mais recente vem marcado; se o banco em uso estiver parado e outro tiver dados novos, a página avisa. Quem já usa uma cópia parada **não precisa fazer nada**: ao atualizar o sistema e reiniciar o servidor, a comparação roda sozinha.

<a id="atualizacao"></a>
## Atualização automática

Quando sai uma versão nova do sistema, ela chega à pasta de uso sem que ninguém precise baixar nem copiar arquivos. O sistema procura a versão nova no GitHub (o repositório do projeto), baixa o pacote, confere se ele está íntegro e **troca os arquivos na mesma pasta onde o sistema já roda**; em seguida o servidor reinicia (cerca de 10 segundos) e as telas abertas recarregam automaticamente.

Em **Configurações → Atualização automática** (no computador do servidor ou como administrador, tanto no relatório clássico quanto nos painéis):

| Opção | Padrão | O que faz |
|---|---|---|
| **Procurar atualizações automaticamente** | Ligada | Liga ou desliga a procura periódica |
| **Procurar a cada** | 1 dia | 1 hora, 6 horas, 12 horas, 1 dia, 3 dias ou 7 dias |
| **Instalar automaticamente, sem perguntar** | Ligada | Instala assim que encontra; desligada, a tela só avisa que há versão nova e o botão **Instalar agora** aparece |
| **Procurar agora** | (botão) | Procura na hora; com a instalação automática ligada, instala se houver versão nova |
| **Instalar agora** | (botão) | Instala a versão nova encontrada (aparece só quando há uma) |

Como a troca é feita com segurança:

- **Nunca toca no banco do PDV, no `config.json` e na cópia dele, no `relatorio.log`, nas fotos, nos ícones, na chave do PIN, nas sessões de administrador nem nos caches**: as configurações da loja continuam como estão.
- **Antes de trocar, guarda uma cópia** dos arquivos substituídos em `atualizacao/copia-AAAAMMDD-HHMMSS` (as três últimas ficam guardadas). Se algo falhar no meio, os arquivos voltam ao que eram.
- **Só instala um pacote íntegro:** confere a soma de verificação de cada arquivo, a sintaxe dos programas e a lista de bibliotecas; qualquer problema cancela a troca e fica registrado no `relatorio.log`.
- **Só fala com o GitHub**, por conexão segura, e não envia nenhum dado da loja: só pergunta qual é a versão mais recente e baixa o pacote.
- **Pasta de desenvolvimento (com `.git`)** nunca instala automaticamente: use o próprio git.
- **Mudanças só de documentação ou de testes** não reiniciam o servidor.

O estado da última procura fica em `atualizacao-estado.json` (criado pelo sistema, fora do git). Quem ainda usa uma versão **anterior à 2.43.0** não tem essa tela e precisa da primeira atualização manual: copie a pasta nova por cima da antiga (como sempre) ou, só com o arquivo `atualizador.js` colocado na pasta do sistema, abra o Prompt de Comando nessa pasta e rode `node atualizador.js` (ele instala a versão nova; depois, reinicie o servidor pela bandeja). A partir daí, as próximas versões chegam automaticamente. Para só procurar, sem instalar, use `node atualizador.js --procurar`.

<a id="configuracao"></a>
## Configuração

O `config.json` não vem com o sistema: ele é criado automaticamente na pasta do sistema no primeiro início (o instalador já grava nele o nome da loja) e guarda os dados desta loja. Por isso, copiar uma versão nova por cima da pasta não apaga as configurações. A maior parte pode ser editada na própria tela (**Configurações**), no computador do servidor; para editar à mão, crie o arquivo se ele ainda não existir. As chaves:

| Chave | Padrão | Para que serve |
|---|---|---|
| `appName` | `"Relatorios"` | Nome da loja no título, na bandeja, nas janelas e no cabeçalho dos painéis |
| `porta` | `7734` | Porta HTTP |
| `fdbPath` / `fbHost` | automático | Caminho do `xxx.FDB` e host do Firebird (salvos ao encontrar o banco) |
| `fbUser` / `fbPass` | `SYSDBA` / `masterkey` | Credenciais do Firebird (passadas por variável de ambiente, nunca pela linha de comando) |
| `pinAcesso` | `""` | PIN de acesso opcional, de 4 a 12 dígitos. Vazio: sem PIN. Com PIN, cada aparelho digita o PIN uma vez; o computador do servidor não precisa. Defina em Configurações → *PIN de acesso* (vale na hora); editado direto neste arquivo, vale ao reiniciar |
| `pinEscopo` | `"todos"` | Onde o PIN é pedido: `"todos"` os aparelhos da rede ou `"fora"` (só Tailscale, proxy ou internet) |
| `pinAdmin` | `""` | PIN de administrador, de 6 a 12 dígitos e diferente do `pinAcesso`. O aparelho que entra com ele faz tudo o que o computador do servidor faz. Vazio: desligado. Vale na hora quando definido pela tela |
| `enderecosPermitidos` | `[]` | Domínios próprios pelos quais o relatório pode ser aberto, por exemplo `["relatorios.exemplo.com", "*.exemplo.com"]`. Não é necessário para o IP, o nome do computador, nomes sem ponto, `.local` e Tailscale (`.ts.net`), que já são aceitos, nem para um túnel instalado no próprio computador do servidor, com o PIN de acesso ligado. Lido ao iniciar: reinicie o servidor depois de mudar |
| `gestaoViaTailscale` | `false` | Libera a **gestão do servidor** (reiniciar, encerrar, ler o log, listar aparelhos e abrir programas) para quem acessa pelo Tailscale. Desligado, quem chega pelo Tailscale vê o relatório, mas não gere o servidor (o computador do servidor e a rede local não são afetados). Lido ao iniciar: reinicie o servidor depois de mudar. |
| `maquinaIP` | automático | IP desta máquina na rede (atualizado a cada início) |
| `pollInterval` | `100` | Verificação de reserva do navegador (ms, mínimo 100). Com a aba oculta, no máximo uma verificação a cada 5 s |
| `spawnTimeoutMs` | `120000` | Tempo máximo de geração (30 s a 600 s); aumente para períodos longos |
| `toastDuration` | `5000` | Duração dos avisos na tela (ms); cada aparelho pode ter a sua |
| `janelaCorrecaoHoraMin` | `180` | Janela da correção de horário, de 5 a 720 min ([detalhes](#horario)) |
| `maxLogLines` / `logDebug` | `5000` / `false` | Tamanho do `relatorio.log` / detalhes de rotina |
| `favicon` | `""` | Ícone personalizado: arquivo `.png`, `.ico` ou `.jpg` da pasta do sistema (qualquer outro tipo é recusado) |
| `proibidos` | `[]` | Termos do filtro de proibidos; cada aparelho pode ter a sua lista |
| `limitesDesconto` | `{ "padraoPct": vazio, "grupos": [] }` | Limites de desconto por grupo de produto, editados em Configurações → *Descontos por grupo* (no computador do servidor ou como administrador; vale para todos os aparelhos). Cada grupo tem `nome` (grupo do sistema), `maxPct` (0 a 100) |
| `teclasPersonalizadas` | `[]` | Atalhos: `{ "tecla": "F2", "comando": "[-proibidos]>150", "acao": "" }`; cada aparelho pode ter os seus |
| `atualizacao` | `{ "ativa": true, "intervaloHoras": 24, "automatica": true }` | Atualização automática, editada em Configurações → *Atualização automática* (no computador do servidor ou como administrador): liga/desliga a procura, intervalo (1, 6, 12, 24, 72 ou 168 horas) e instalação automática. Veja [Atualização automática](#atualizacao) |
| `colunaFrescor` · `toleranciaFrescorDias` | `""` · `2` | Ajustes da escolha do banco pela atividade mais recente (opcionais). Veja [Qual banco o sistema lê](#qual-banco) |
| `programas` | `[]` | Programas que a bandeja e o `api.ps1` podem abrir: `{ "nome": "Sistema do PDV", "caminho": "C:\\PDV\\PDV.exe", "args": "" }` (só editável neste arquivo) |

O sistema cria e mantém automaticamente, fora do banco: `config.json`, `config.json.bak` (cópia de segurança do anterior), `config.json.corrompido` (o arquivo com erro, guardado quando a cópia entra no lugar dele), `hora-fixada-cache.json`, `preferencias-aparelhos.json`, `autoteste-estado.json`, `grupos-descoberta.json`, `atualizacao-estado.json`, `atualizacao/` (cópias de segurança da última troca de arquivos), `relatorio.log`, `favicon.png`, `logo-painel.png`, `fotos-vendedores/`, `pin-segredo.key` (chave do PIN de acesso) e `pin-sessoes.json` (sessões de administrador encerradas). Nenhum deles vai para o git.

Se o `config.json` ficar vazio, com erro ou for apagado, o servidor e o gerador do relatório usam a cópia `config.json.bak`, e o motivo vai para o `relatorio.log`. Sem uma cópia válida, nada é regravado: o computador do servidor continua funcionando, e o acesso pela rede fica suspenso até o arquivo ser corrigido, porque o PIN não pode ser conferido. Para começar do zero, apague o `config.json` **e** o `config.json.bak` com o servidor encerrado.

<a id="leitura"></a>
## Segurança e privacidade

O sistema **nunca escreve no banco do PDV**: nenhum `UPDATE`, `INSERT`, `DELETE` ou alteração de estrutura. São duas travas, no servidor e no gerador:

1. **Comando:** só sai para o banco SQL que começa com `SELECT` ou `WITH`; qualquer outro é recusado antes.
2. **Transação:** toda leitura roda numa transação **somente leitura** do Firebird (READ COMMITTED, sem espera). Mesmo que um comando de escrita escapasse, o próprio Firebird o recusaria.

Verificado num Firebird 3 em uso: milhares de transações observadas em `MON$TRANSACTIONS`, **todas somente leitura**. O sistema também **não cria índices**: se faltarem, o log diz o que pedir ao suporte do PDV. A leitura dos grupos de produto (para os [limites de desconto](#descontos)) também é só `SELECT`.

**Os dados ficam na loja.** Não há servidor externo, análise de uso nem rastreamento: o relatório é servido pelo computador da loja, e o acesso de fora passa só pela rede privada do Tailscale. A única conexão com a internet feita pelo próprio sistema é a procura de atualizações no GitHub, que não envia dado nenhum da loja e pode ser desligada em *Configurações → Atualização automática*.

<details>
<summary><b>Demais proteções</b></summary>

- Senha do Firebird por **variável de ambiente** (não aparece na lista de processos).
- **Outros sites não comandam o servidor:** pedidos que mudam algo (atualizar, reiniciar, encerrar, trocar configurações, abrir o seletor do banco) são recusados quando vêm de outro site. Os comandos (encerrar, reiniciar, abrir o seletor e controlar as telas abertas) exigem ainda a prova de que partiram do sistema: uma tela deste servidor ou o cabeçalho `X-Cliente`, enviado pela bandeja e pelo `api.ps1`. O seletor do banco só abre no computador do servidor, e o ícone livre só aceita imagem (nunca o `config.json`).
- **Endereço conferido:** o servidor só responde quando é aberto pelo IP, pelo nome do computador, por nomes sem ponto, `.local` ou Tailscale e pelos domínios de `enderecosPermitidos` (por um túnel instalado no computador do servidor, o PIN de acesso ligado também basta). Assim, um site mal-intencionado não consegue passar-se pelo endereço do servidor para ler o relatório pelo navegador de alguém da loja.
- **PIN de acesso** opcional: cookie protegido (`HttpOnly`, assinado com uma chave secreta aleatória em `pin-segredo.key`), bloqueio de 10 minutos após 10 tentativas erradas (mesmo que sejam enviadas todas ao mesmo tempo) e comparação em tempo constante. Um PIN preenchido de forma inválida bloqueia o acesso pela rede, em vez de deixá-lo aberto.
- **Sessão de administrador por aparelho:** cada um recebe um código próprio, válido por um ano. *Sair do modo administrador* cancela só o daquele aparelho, e trocar o PIN de administrador cancela todos. Se a lista de sessões encerradas (`pin-sessoes.json`) não puder ser lida por instantes, ela não é alterada, e os administradores continuam conectados assim que a leitura funcionar.
- **Limites de uso:** o PIN tem também um limite global de tentativas erradas (vale para todos os endereços juntos); cada relatório por período aceita no máximo **366 dias**, até **200 telas** podem ficar conectadas ao mesmo tempo (**40** por endereço) e cada aparelho registra até 10 erros de tela por minuto no log.
- Proteção contra **XSS**: JSON embutido e textos do usuário são escapados.
- Validação de todas as entradas da API (listas, datas, tamanhos e caminhos de ícone restritos à pasta) e log sem quebras de linha forjáveis.
- Reinício remoto, leitura do log, lista de dispositivos e abertura de programas **só do computador do servidor e da rede local**; quem chega pelo **Tailscale** só os usa com `gestaoViaTailscale` ligado no `config.json`. Pela rede, só se escolhe **um nome** da lista de programas do `config.json`, nunca um caminho ou comando livre.
- Configurações do sistema, troca do banco e do ícone **só no computador do servidor ou com o PIN de administrador**.
- O **PIN de administrador** vale pela rede local, pelo Tailscale e por túnel; o limite de tentativas é o mesmo do PIN de usuário. Sem HTTPS, o PIN trafega sem criptografia em redes que não sejam o Tailscale.
- Pedido que chega por **túnel ou proxy** (`X-Forwarded-For`, `CF-Connecting-IP` etc.) nunca é tratado como o computador do servidor nem como rede local.
- Gravação **atômica** de `config.json`, cache de horas e relatórios. O `config.json` é também confirmado no disco, tem uma cópia de segurança (`config.json.bak`) e nunca é regravado a partir de um conteúdo vazio ou com erro.
- **Porta liberada só em redes privadas e de domínio:** em redes públicas, o firewall do Windows continua fechado para os outros aparelhos, exceto para quem chega pelo Tailscale (veja [Instalação](#rede-publica)).
- O instalador do Node.js confere o **SHA-256** oficial (ou a assinatura digital) antes de executar, e o `node-firebird` é instalado numa versão fixa.

</details>

> Quando a largura da tela não comporta a busca e os botões em uma linha, primeiro os botões Ajuda, Descontos e Auto-teste do relatório clássico ficam só com o ícone e, se necessário, os demais; passe o ponteiro sobre cada um para ver o que ele faz.

> Ao abrir o relatório de hoje, o selo **auto** (ou **ao vivo**) aparece no canto inferior esquerdo e depois se recolhe em uma bolinha verde, que pulsa discretamente, sinal de que a atualização automática está ativa. Os avisos aparecem no topo da tela, ao centro.

<a id="horario"></a>
<details>
<summary><b>Correção automática de horário (só na tela)</b></summary>

Relógios de PDV adiantados ou atrasados embaralham a ordem do relatório. O sistema corrige **só na tela**; o banco nunca é alterado.

| Situação | Regra |
|---|---|
| **Venda nova** | Hora no futuro, ou entre 3 min e a janela de correção atrás: exibida com a hora em que apareceu. Até 3 min: aceita. Mais antiga que a janela: mantida. Padrão: **3 horas**. |
| **Venda que já existia** ao ligar ou reconectar | Exibida como está (só a hora no futuro é ajustada). |
| **Venda convertida** | Gerencial convertida em NFC-e ou NF-e no mesmo dia mantém a hora da gerencial, e não a da conversão. |
| **Exibição** | A hora decidida fica em `hora-fixada-cache.json` (fora do banco), para a venda não mudar de posição. |

A janela fica em *Configurações → Janela de correção de horário* ou em `janelaCorrecaoHoraMin` (5 a 720 min) e vale na hora. Perto da meia-noite, começa às 00:00.

</details>

<a id="api"></a>
## API e linha de comando

Tudo responde na porta configurada (padrão `7734`). O **`api.ps1`** (PowerShell) dá acesso a todas as rotas, com menu interativo, na própria máquina ou em outro computador da rede. Com o PIN de acesso ligado, ele funciona no computador do servidor, onde o PIN não é pedido; em outro computador, os comandos são recusados. Os comandos (`/api/encerrar`, `/api/restart`, `/api/abrir-picker-fdb` e `/api/navigate/...`) são recusados quando digitados no navegador pelo IP: em programas próprios, envie o cabeçalho `X-Cliente` com o nome do programa.

```powershell
.\api.ps1                                   # menu interativo (H = listar comandos)
.\api.ps1 -Endpoint status                  # vendas e total do dia
.\api.ps1 -Endpoint dispositivos            # quem está com o relatório aberto
.\api.ps1 -Endpoint aviso -Payload "Fechamento às 18h"
.\api.ps1 -Endpoint tema -Payload vidro     # troca o tema das telas abertas (clássico ou painel)
.\api.ps1 -Endpoint log -Payload @{ linhas = 100; filtro = "ERRO" }
.\api.ps1 -Endpoint restart -MaquinaIP 192.168.1.50
```

<details>
<summary><b>Todas as rotas HTTP</b></summary>

| Rota | Método | Descrição |
|---|---|---|
| `/` | GET | Relatório de hoje |
| `/periodo?i=AAAA-MM-DD&f=AAAA-MM-DD` | GET | Relatório de um período de até 366 dias (sem parâmetros: formulário) |
| `/atualizar` | GET | Descarta o relatório de hoje guardado e gera novamente; com `?i=AAAA-MM-DD&f=AAAA-MM-DD`, faz o mesmo só com aquele período e volta para ele |
| `/painel/ID/` | GET | Painel de tela única `ID` (`relevo`, `relevo-escuro`, `comando`, `vidro`, `nitido`, `administrativo`, `operacional`), com os dados de hoje; `?i=AAAA-MM-DD&f=AAAA-MM-DD` para um período. `/painel/` abre o painel escolhido no navegador; as rotas antigas `/demos/...` levam para `/painel/` |
| `/config` · `/selecionar-fdb` | GET | Páginas de configurações e de seleção do banco |
| `/qr` · `/qr.svg` · `/api/qr` | GET | QR code do endereço desta máquina na rede (página, imagem, texto); `/qr.svg?externo=1` (nome) ou `?externo=ip` (IP) e os campos `externo`/`externoNome`/`externoIP` de `/api/qr` = endereço do Tailscale |
| `/pronto?k=CHAVE` | GET | Estado de uma geração em andamento |
| `/entrar` | GET/POST | Página do PIN de acesso (só quando `pinAcesso` está preenchido) |
| `/api/status` | GET | Quantidade e total do dia, por tipo, avisos de correção, momento da última mudança (`changeTs`) e horário do servidor (`agora`) |
| `/api/db-status` | GET | Estado da conexão com o banco |
| `/api/events` | GET | Fluxo SSE (tempo real) |
| `/api/config` · `/api/proibidos` | GET/POST | Lê e salva configurações / lista de proibidos. De outro aparelho: só as preferências dele. Do computador do servidor: o padrão (`aplicarTodos`), ou um aparelho com `?aparelho=CHAVE` (`restaurar`, `apelido`) |
| `/api/preferencias` | GET | Preferências efetivas de quem pede (as do aparelho por cima do padrão) |
| `/api/proibidos-servidor` | GET | Lista padrão de proibidos do servidor (para "Importar do servidor") |
| `/api/salvar-fdb` | POST | (No computador do servidor ou como administrador) define o banco: `{ "caminho": "C:\\...\\xxx.FDB" }` ou `"IP:C:\\...\\xxx.FDB"` |
| `/api/abrir-picker-fdb` | GET | Abre o seletor de arquivos do Windows na máquina servidora |
| `/api/upload-favicon` | POST | (No computador do servidor ou como administrador) envia um ícone PNG/ICO/JPEG (até 2 MB) |
| `/logo-painel.png` | GET | Logo dos painéis (o logo próprio; sem ele, o ícone do sistema) |
| `/api/fotos-vendedores` | GET | Lista das fotos dos vendedores (nome do vendedor e endereço da foto) |
| `/foto-vendedor/ID.jpg` | GET | Foto de um vendedor |
| `/api/foto-vendedor?nome=...` · `/api/remover-foto-vendedor?nome=...` | POST | (No computador do servidor ou como administrador) salva (JPEG/PNG, até 1 MB) ou remove a foto de um vendedor |
| `/api/upload-logo` · `/api/remover-logo` | POST | (No computador do servidor ou como administrador) troca ou remove o logo dos painéis (PNG/ICO/JPEG, até 2 MB); o ícone do sistema não muda |
| `/api/navigate/hoje` · `/config` · `/selecionar-fdb` · `/periodo/INI/FIM` · `/hash/{config\|periodo}` · `/foco` · `/recarregar` | GET | Comandam as telas abertas via SSE |
| `/api/navigate/tema/ID` · `/api/temas` | GET | Troca o tema das telas abertas (tema clássico ou painel) / lista os temas das duas categorias, cada um com o campo `categoria` (`classico` ou `painel`) |
| `/api/navigate/aviso` | POST | Aviso nas telas abertas: `{ "msg": "texto", "segundos": 12 }` |
| `/api/sse-clients` | GET | Número de telas conectadas |
| `/api/itens-detalhe?data=AAAA-MM-DD&chave=PEDIDO` | GET | Itens de uma venda (descrição, quantidade, total e se foi cancelado), consultados no banco ao abrir o detalhe; no máximo 4 consultas ao mesmo tempo (acima disso, resposta 429 para tentar novamente em instantes) |
| `/api/atualizacao` | GET | (No computador do servidor ou como administrador) situação da atualização automática: configuração, versão instalada, última procura e versão encontrada |
| `/api/atualizacao/config` · `/verificar` · `/instalar` | POST | (No computador do servidor ou como administrador) salva a configuração (`{ "ativa": true, "intervaloHoras": 24, "automatica": true }`), procura agora (instala se a instalação automática estiver ligada) ou instala a versão encontrada |
| `/api/fdb-atividade` | GET | (No computador do servidor ou como administrador) última atividade registrada em cada banco conhecido (o em uso, o escolhido por você e os dos locais conhecidos), com o mais recente marcado e um aviso quando o banco em uso está parado |
| `/api/pin` | GET/POST | (No computador do servidor ou como administrador) situação dos PINs e gravação: `{ "pin": "1234", "escopo": "fora" }`, `{ "pinAdmin": "123456" }`, `{ "remover": true }` ou `{ "removerAdmin": true }`. Os PINs nunca são devolvidos |
| `/sair-admin` | POST | Encerra o modo administrador no aparelho e cancela a sessão dele |
| `/api/info` | GET | Versões, memória e tempo ligado; para quem pode gerir o servidor, também o nome do computador, o processo, a pasta do sistema e o banco |
| `/api/log?linhas=N&filtro=texto` | GET | Últimas linhas do `relatorio.log` (rede local; pelo Tailscale, só com `gestaoViaTailscale`) |
| `/api/dispositivos` | GET | Aparelhos com o relatório aberto: nome, apelido, IP, tipo e rotas; para o computador do servidor e o administrador, também a chave e as preferências próprias (rede local; pelo Tailscale, só com `gestaoViaTailscale`) |
| `/api/programas` · `/api/programas/abrir` | GET/POST | Lista / abre um programa da lista do `config.json` (rede local; pelo Tailscale, só com `gestaoViaTailscale`) |
| `/api/restart` · `/api/encerrar` | GET | Reinicia / encerra de forma ordenada (rede local; pelo Tailscale, só com `gestaoViaTailscale`) |
| `/api/log-error` · `/api/hora-usuario` | POST | Uso interno do navegador (`/api/log-error`: até 10 registros por minuto de cada aparelho e 30 no total) |

No `status`, `-1` significa "ainda não lido do banco", e a resposta traz `obs` explicando. O `api.ps1` repete a chamada automaticamente em falha de rede ou erro 5xx e mostra o motivo enviado pelo servidor.

</details>

## Logs e diagnóstico

Tudo vai para o **`relatorio.log`**, na pasta do sistema, no formato `[DD-MM-AAAA] [HH:MM:SS] [CATEGORIA] mensagem`. Pela bandeja: *Ferramentas → Abrir o log* ou *Acompanhar o log ao vivo*.

| Categoria | O que registra |
|---|---|
| `[VENDAS]` | Venda nova, alterada, excluída ou convertida; hora corrigida |
| `[FASTPOLL]` | Detecção rápida: modo, ritmo, virada de dia |
| `[BANCO]` | Conexão com o Firebird, caminho do FDB, índices |
| `[GERADOR]` | Geração do relatório |
| `[SERVIDOR]` | Início, parada e reinício |
| `[CONEXAO]` / `[API]` | Aparelhos da rede (nome, IP, rotas) / chamadas `/api` de outros aparelhos |
| `[NAVEGADOR]` | Erros enviados pela tela do relatório |
| `[CONFIG]` · `[REDE]` | Configurações, ícone e preferências de cada aparelho · IP da máquina |
| `[TRAY]` · `[INSTALL]` · `[REMOVER]` | Bandeja, instalador e removedor |
| `[DEBUG]` · `[SISTEMA]` | Detalhes (com `"logDebug": true`) · demais mensagens |

```
[07-10-2026] [08:00:01] [SERVIDOR] === Servidor iniciado 07/10/2026 === Servidor v2.45.5 | Gerador v3.51.0
[07-10-2026] [08:00:06] [BANCO] Índices: NFCE.DATA, PAGAMENT.DATA — ok (consultas rápidas).
[07-10-2026] [12:43:31] [VENDAS] FastPoll: Gerencial: vendas 30 → 31 (↑ +1) ... → regerando.
```

## Como funciona

```
 Windows (logon)
   └─ Tarefa agendada (espera a rede) ──> launcher.vbs ──> iniciar-tray.ps1   (bandeja + watchdog)
                                                            └──> node servidor-relatorio.js
                                                                  ├─ fast-poll ──────┐
                                                                  ├─ verificação     ├──> Firebird (xxx.FDB) — SOMENTE LEITURA
                                                                  └─ node gerar-relatorio-html.js ─┘
 Navegador (computador ou celular da rede ou via Tailscale) <── HTTP :7734 + SSE
```

```
atualizador.js            Atualização automática: procura a versão nova no GitHub, confere o pacote e troca os
                          arquivos da pasta (com cópia de segurança). Também roda em linha de comando.
escolher-banco.js         Escolha do banco pela atividade mais recente (data da última venda), só com leitura.
servidor-relatorio.js     Servidor HTTP/SSE: detecta o banco, monitora as mudanças (fast-poll), mantém o
                          cache e as gerações, os aparelhos e suas preferências, o PIN, o Tailscale e o QR code.
gerar-relatorio-html.js   Subprocesso que consulta o Firebird e monta o relatório: consultas, cálculos e
                          a montagem da página com as partes da pasta relatorio/.
relatorio/                Partes fixas do relatório clássico: estilo.css (todo o CSS), pagina.html (o HTML) e
                          script/ (o script da tela em módulos por assunto, NN-nome.js, juntados em ordem de nome;
                          a busca compartilhada com os painéis fica neles).
                          Precisam ficar ao lado do gerar-relatorio-html.js.
paineis/                  Painéis de tela única: temas.json (lista), motor.js e painel.js (dados e tela),
                          base.css e comum.css, corpo.html e um .html por painel. O servidor monta /painel/ID/.
iniciar-tray.ps1          Ícone na bandeja, menu, watchdog e janela Dispositivos conectados.
launcher.vbs              Inicia a bandeja de forma oculta.
instalar-na-inicializacao.bat · _criar-tarefa.ps1 · _config-instalador.js
                          Inicialização automática, firewall e nome do sistema.
remover-inicializacao.bat · _remover-inicializacao.ps1
                          Desfazem a inicialização automática.
gerar_relatorio_do_dia.bat · _por_data.bat · _intervalo.bat
                          Abrem o relatório (iniciam o servidor se preciso).
api.ps1                   Cliente de linha de comando da API.
_instalar-node.ps1 · node-firebird.bat
                          Instalam o Node.js e o node-firebird (versão fixa).
test/                     Testes automáticos por assunto, auxiliares (apoio.js), executar-testes.bat, o
                          Firebird simulado (mock-firebird/) e a verificação em um Windows de verdade
                          (windows/), feita só nas máquinas do GitHub.
scripts/                  lint.js (verificação estática), capturas.js (imagens deste README), auditar-layout.js (alinhamento e encaixe em todos os tamanhos de tela) e comparar.js (compara a saída com a de outra versão).
docs/                     Capturas de tela e ícone do projeto.
CHANGELOG.md              Histórico completo de versões de cada arquivo.
```

<details>
<summary><b>A detecção em tempo real, por dentro</b></summary>

- **Fast-poll** a partir de 15 ms numa conexão persistente, adaptativo (nunca ocupa mais de um terço do tempo do banco do caixa) e separado por tipo (Gerencial, NFC-e e NF-e, inclusive a NF-e gravada só em `VENDAS`). Detecta venda nova e cancelamento, total que sobe ou desce, venda que muda de tipo, troca de vendedor, de número ou de forma de pagamento e NFC-e autorizada.
- **Dividido pelos índices:** as tabelas com índice na data vão para a consulta rápida; as sem índice, para uma complementar mais espaçada. Exemplo: `FastPoll: consulta rápida (NFCE, com índice) ~13 ms → a cada ~52 ms | complementar (PAGAMENT, VENDAS, sem índice) ~269 ms → a cada ~3228 ms`.
- **Gerador pré-aquecido** (Node e driver já carregados) e aviso de "HTML pronto" sem esperar o fechamento das conexões.
- **Uma geração por movimento:** a geração espera o pagamento da venda (até 1,5 s) e a autorização da NFC-e convertida (até 8 s) e gera uma vez só, com tudo.
- **Tempo até a tela atualizar:** cerca de 140 ms do registro no banco ao aviso no navegador (Firebird 3 local).
- **Navegador:** atualização por SSE (Server-Sent Events), com polling HTTP de reserva e faixa de aviso quando o servidor cai e volta.

</details>

## Tecnologias e bibliotecas

Uma única biblioteca externa em produção; o resto é do próprio Node.js, do Windows ou feito no projeto, por isso funciona sem internet.

| Parte | Tecnologia | Para quê |
|---|---|---|
| Servidor e gerador | **Node.js 18+** (módulos nativos `http`, `child_process`, `fs`, `crypto`, `dns`, `dgram`, `net`, `os`, `zlib`) | Servidor HTTP/SSE, compressão gzip, geração em subprocesso, cookies dos aparelhos e do PIN, nome dos aparelhos (mDNS/NetBIOS/DNS) e detecção do banco na rede |
| Banco | **[node-firebird](https://www.npmjs.com/package/node-firebird)** 2.21.0, com a versão fixada no `package.json` e no `package-lock.json` e instalada automaticamente | Leitura do Firebird do PDV, só em transações somente leitura |
| Tela do relatório | **HTML5, CSS e JavaScript** puros, sem framework | Interface, temas, busca, painel detalhado e atualização sem recarregar |
| Atualização automática | **GitHub** (API pública e pacote do ramo principal), conexão **HTTPS** do Node.js e **leitor de zip próprio** (sem biblioteca) | Procurar e instalar a versão nova na própria pasta, com cópia de segurança |
| Tempo real | **SSE** (Server-Sent Events) e polling HTTP de reserva | Aviso de venda nova em menos de um segundo |
| Gráficos e ícones | **SVG** gerado pelo próprio sistema; ícones no estilo **Lucide** embutidos | Painel detalhado, botões e menu da bandeja |
| QR code | **Gerador próprio** (ISO/IEC 18004, correção M) | QR do endereço na loja e fora dela |
| Bandeja do Windows | **PowerShell 5.1**, **WinForms/.NET** (com trechos em C#) e **VBScript** | Ícone, menu, watchdog, janela *Dispositivos conectados* e inicialização automática |
| Acesso de fora (opcional) | **[Tailscale](https://tailscale.com)** (aplicativo externo, gratuito) | Rede privada entre a loja e os celulares, sem nada exposto na internet |
| Testes e capturas | **`node:test`** (nativo, Node.js 22+), Firebird simulado em `test/mock-firebird` e **[Playwright](https://playwright.dev)** (só para gerar as capturas e auditar o layout) | `npm test`, sem banco real; `npm run capturas`; `npm run layout` |
| Lint e automação | **`scripts/lint.js`** (Node puro) e **[GitHub Actions](https://github.com/features/actions)** | `npm run lint`; lint e testes a cada envio ao GitHub, no Linux e no Windows |

## Limitações conhecidas

- **Windows no computador do servidor.** A bandeja, a inicialização automática e os instaladores são do Windows (10 ou 11). Os aparelhos que abrem o relatório podem ser de qualquer sistema, pelo navegador.
- **Somente o banco do PDV em Firebird.** O sistema lê as tabelas `NFCE`, `VENDAS` e `PAGAMENT` do banco do PDV (`xxx.FDB`); outros bancos não são compatíveis.
- **Sem índice na data, a detecção fica mais espaçada.** As tabelas sem índice entram numa consulta complementar mais lenta; o log diz quais índices pedir ao suporte do PDV, porque o sistema não altera o banco.
- **Painéis só pelo servidor.** O arquivo de relatório aberto direto do disco, gerado pelos `.bat`, fica sempre no layout clássico.
- **O nome do aparelho depende da rede.** Em redes de visitantes ou com Bonjour bloqueado, o aparelho aparece como "não informado pelo aparelho".
- **O PIN escrito diretamente no `config.json` é lido ao iniciar.** Definido pela tela, vale na hora; no arquivo, só depois de reiniciar o servidor.

<a id="problemas"></a>
## Solução de problemas

| Sintoma | O que fazer |
|---|---|
| "Banco de dados não encontrado" | Escolha o `xxx.FDB` na página ou pela bandeja; confira se o Firebird está rodando (porta 3050) |
| "Falha ao conectar" / senha incorreta | Ajuste `fbUser` e `fbPass` no `config.json`, encerre o sistema pela bandeja e abra-o novamente (a bandeja lê a senha e a porta ao abrir) |
| O relatório mostra vendas, preços ou estoque antigos, como se o sistema lesse uma cópia parada | O sistema compara a última venda de cada banco encontrado e usa o mais recente (veja [Qual banco o sistema lê](#qual-banco)); confira no `relatorio.log` as linhas `última atividade registrada em` e `Banco escolhido pela atividade mais recente`, ou abra a página *Selecionar banco*. Se o banco certo estiver em outra pasta, escolha-o ali, ou ajuste `colunaFrescor` / `toleranciaFrescorDias` no `config.json` |
| Outro computador ou celular não abre | Está no mesmo Wi-Fi ou rede? A porta 7734 está liberada no firewall (execute o instalador novamente e aceite o pedido de permissão do Windows)? No computador do servidor, a rede da loja precisa estar marcada como **Rede privada** ([como fazer](#rede-publica)). Confira o IP em *Ferramentas → Informações* |
| A página diz "Endereço não reconhecido" | O relatório foi aberto por um domínio que o servidor não conhece. Use o IP ou o nome do computador; se o domínio for seu, inclua-o em `enderecosPermitidos` no `config.json` e reinicie o servidor (por um túnel instalado no próprio computador do servidor, ligar o PIN de acesso também resolve) |
| A página diz "Acesso pela rede suspenso" | O `config.json` está vazio ou com erro e não há cópia válida, por isso o PIN não pode ser conferido. Veja o motivo no `relatorio.log` e corrija o arquivo na pasta do sistema, no computador do servidor: o acesso volta em até 15 segundos, sem reiniciar |
| Um comando digitado no navegador responde "origem externa ou não comprovada" | É a proteção contra comandos enviados por outros sites. Use a bandeja, o `api.ps1` ou, em programas próprios, o cabeçalho `X-Cliente` |
| O instalador para e diz que o `config.json` não pode ser usado | O arquivo está vazio, com erro ou aberto em outro programa, e não há cópia válida. Nada foi alterado: siga as opções mostradas na janela (tentar novamente, corrigir o arquivo ou começar do zero) |
| O instalador para e diz que não foi possível conferir as configurações | A falha foi no Node.js ou no arquivo `_config-instalador.js` (antivírus, arquivo ausente ou disco cheio), e não no `config.json`. Nada foi alterado: execute o instalador novamente e, se o erro continuar, copie novamente os arquivos do sistema para a pasta |
| O celular não abre fora da loja | O app Tailscale está ligado e na mesma conta? No computador, o Tailscale está conectado (*Run unattended*)? Use o QR da aba *Fora da loja*; se o nome não abrir, tente o IP mostrado logo abaixo e confira se o MagicDNS está ligado no painel. Se o relatório abre no próprio computador, mas não pelo Tailscale, execute o instalador novamente: ele refaz a regra do firewall para o Tailscale |
| O celular ou outro computador pede um PIN | O `pinAcesso` está preenchido no `config.json`: digite o PIN (pergunte a quem administra o sistema). Para tirar o PIN, deixe `"pinAcesso": ""` e reinicie o servidor pela bandeja |
| Esqueci o PIN de administrador | No computador do servidor, abra Configurações → *PIN de acesso* e defina um novo (ou remova) |
| Quero que todos os aparelhos digitem o PIN novamente | Apague o `pin-segredo.key` da pasta do sistema e reinicie o servidor (ou troque o PIN) |
| A página do PIN diz que ele está configurado de forma inválida | Use de 4 a 12 dígitos em `pinAcesso` no `config.json` e reinicie o servidor |
| Um aparelho mostra avisos ou proibidos diferentes dos outros | Ele tem preferências próprias: *Minhas preferências → Voltar ao padrão do servidor*, ou bandeja → *Dispositivos conectados → Voltar ao padrão* |
| A atualização automática diz "Falha na última procura" | O computador do servidor precisa de internet e de acesso a `api.github.com` e `codeload.github.com` (firewall ou antivírus podem bloquear). Veja o motivo exato no `relatorio.log` (linhas `[ATUALIZACAO]`) e use **Procurar agora** para tentar novamente. O sistema segue funcionando normalmente na versão atual |
| Quero desligar a atualização automática ou só ser avisado | *Configurações → Atualização automática*: desmarque **Procurar atualizações automaticamente** (desliga) ou **Instalar automaticamente, sem perguntar** (só avisa e deixa o botão **Instalar agora**) |
| Uma atualização deu problema e quero voltar à versão anterior | Pare o servidor (bandeja → *Encerrar*), copie o conteúdo da pasta `atualizacao/copia-...` mais recente de volta para a pasta do sistema (mesmos caminhos) e inicie-o novamente. O `config.json` não é alterado pela atualização |
| Quero que a página não recarregue a cada venda | *Configurações → Nesta tela → Atualização*: desligue "Recarregar relatório ao detectar mudanças" (as vendas continuam entrando) |
| Quero que a tela volte limpa a cada venda | *Configurações → Nesta tela → Atualização*: ligue "Recarregar relatório ao detectar mudanças" (funciona como F5) |
| O relatório sempre abre num painel e eu quero o de sempre | Em **Tema**, escolha um tema em **Temas clássicos** (ou abra `/?classico=1` só desta vez) |
| Ao abrir um painel aparece "Painéis indisponíveis" ou "Painel incompleto" | Falta a pasta `paineis` (ou parte dela) na pasta do sistema. Baixe o projeto novamente e copie a pasta `paineis` inteira para o lado do `servidor-relatorio.js`. Enquanto isso, o relatório clássico continua em `http://localhost:7734/?classico=1` |
| No log aparecem "Cannot find module … gerar-relatorio-html.js" ou "Não foi possível ler o gerador" | A pasta do sistema (geralmente uma pasta de rede) ficou inacessível por alguns instantes. A tela continua com os últimos dados e o servidor tenta novamente até a pasta voltar (o log registra "voltou a funcionar"). Se acontecer com frequência, confira a rede até esse computador ou instale o sistema numa pasta local |
| No log aparece "Não foi possível ler \"relatorio/pagina.html\"" (ou \"relatorio/estilo.css\" ou \"relatorio/script\") | A pasta `relatorio`, que traz as partes fixas do relatório, não está ao lado do `gerar-relatorio-html.js` (por exemplo, só o gerador foi copiado numa atualização manual). Copie a pasta `relatorio` inteira para a pasta do sistema e gere o relatório novamente |
| Ao trocar a foto de um vendedor ou o logo aparece "O servidor precisa ser reiniciado para ativar esta função" | Os arquivos foram atualizados, mas o servidor em execução ainda é o anterior. Na bandeja do computador do servidor, clique em **Reiniciar servidor** e tente novamente |
| "Erro ao gerar relatório — Falha ao iniciar node … ENOENT" | O Node.js foi atualizado com o servidor ligado. O servidor localiza o Node novamente e tenta outra vez; se ainda aparecer, use *Reiniciar servidor* na bandeja ou execute o instalador |
| O sistema não inicia com o Windows | Abra o sistema uma vez e, depois de 30 segundos, procure no `relatorio.log` as linhas `[TRAY] Inicializacao automatica:`. Elas mostram a tarefa encontrada e o motivo (tarefa de outro usuário, de outra pasta, desabilitada ou nenhuma). Em todos os casos, execute `instalar-na-inicializacao.bat` novamente **nesta pasta** e veja a linha `[INSTALL] Usuario da tarefa:` |
| O servidor reinicia a todo momento | Veja no `relatorio.log` as linhas `[TRAY]`: "demorou a responder" (máquina sobrecarregada; o servidor só é reiniciado após cerca de 60 s sem resposta) ou "o processo do servidor terminou (código de saída …)" (as linhas `[SERVIDOR]` logo antes mostram o motivo) |
| Em Descontos por grupo a lista de grupos está vazia e o botão Adicionar grupo está desativado | O banco não informou os grupos de produto: confira no `relatorio.log` a linha `AVISO GRUPOS`. O sistema procura a coluna do grupo na tabela de produtos (`GRUPO`, `GRUPOPRODUTO`, `GRUPO_PRODUTO`, `NOMEGRUPO`, `CATEGORIA`, `DEPARTAMENTO`, `SECAO`, `SETOR`, `FAMILIA`, `SUBGRUPO` ou qualquer coluna de nome parecido) e, quando ela guarda só números, a tabela com os nomes. O sistema também procura automaticamente uma tabela de grupos e a coluna de produtos que a liga (resultado guardado por 12 horas, ou por 20 minutos quando nada é achado). A própria janela mostra o motivo e o quadro **Detalhes técnicos do banco**: clique em **Copiar detalhes** e envie o texto (só nomes de colunas e tabelas) para o ajuste. Os grupos já salvos continuam valendo. |
| O botão Descontos não aparece | Ele só aparece quando há venda com item acima do limite. Confira se há limites salvos em Configurações e se os itens da venda têm desconto (a linha de desconto do PDV) |
| Relatório de período longo não termina | Aumente `spawnTimeoutMs` (até 600000) |
| Qualquer outro problema | O `relatorio.log` registra erros, avisos e a versão em uso |

<details>
<summary><b>Problemas resolvidos em versões anteriores</b></summary>

| Sintoma | O que fazer |
|---|---|
| Uma venda gerencial "Finalizada - Aguardando Documento Fiscal" aparece como **Recebimento** | Atualize o `gerar-relatorio-html.js` para a 3.33.0 ou mais nova |
| O painel "Conversões em nota fiscal" fica vazio depois de converter uma gerencial | Atualize o `gerar-relatorio-html.js` para a 3.34.0 ou mais nova |
| A tela pisca ou recarrega várias vezes seguidas (principalmente no celular) | Atualize o `servidor-relatorio.js` para a 2.24.2 ou mais nova |
| Ao ligar o computador, o relatório fica fora do ar até "Reiniciar servidor" | Atualize o `iniciar-tray.ps1` para a 1.7.1 ou mais nova |
| O log aponta a tarefa de outro sistema como problema da inicialização | Atualize o `iniciar-tray.ps1` para a 1.9.1 ou mais nova |
| Uma janela preta do PowerShell aparece ao ligar o computador | Execute `instalar-na-inicializacao.bat` novamente (versão 1.15.1 ou mais nova) |
| Instalação nova: "Node.js não foi instalado corretamente" na primeira vez | Corrigido no instalador 1.14.1; se ainda acontecer, execute o instalador novamente |
| O removedor mostra `[ADMIN] … será feito com permissão de Administrador` | É normal: aceite o pedido do Windows (UAC) e a remoção é concluída |
| O sistema continua iniciando após a remoção | Execute `remover-inicializacao.bat` novamente, aceite o pedido de permissão do Windows, se ele aparecer, e veja no `relatorio.log` as linhas `[REMOVER]` |
| O instalador, o removedor ou um atalho `.bat` abre e fecha em seguida, sem fazer nada | Acontecia em pasta com parênteses no nome, como `central-relatorios (1)`, comum quando o arquivo é baixado duas vezes. Atualize o sistema (instalador 1.18.1, removedor 1.0.3 e atalhos 1.4.4 e 1.5.2, ou mais novos) |
| O pedido de permissão do Windows é aceito, mas a janela nova do instalador fecha em seguida, e nada é instalado | Acontecia em pasta com `&` ou colchetes no nome, ou com parênteses em um caminho sem nenhum espaço. Atualize o sistema (instalador 1.18.1 ou mais novo) e execute o instalador com **duplo clique**: com `&` no nome da pasta, ou com parênteses em um caminho sem nenhum espaço, a opção *Executar como administrador* do próprio Windows continua a fechar em seguida |
| Um atalho `.bat` aberto pelo endereço da rede (`\\servidor\pasta`) diz que o node-firebird foi instalado, mas não reconhecido | Atualize os atalhos para a 1.4.4 e a 1.5.2, ou mais novas |
| O Windows mostra unidades de rede (`Z:`, `Y:` etc.) que ninguém criou, com a pasta do sistema | O instalador deixava uma a cada execução em pasta de rede. Atualize o sistema (instalador 1.18.1 ou mais novo) e, no Explorador de Arquivos, clique nelas com o botão direito e escolha *Desconectar* |
| O ícone da bandeja não aparece, e o `relatorio.log` não mostra nenhuma linha `[TRAY]` | Acontecia em pasta com colchetes no nome, como `Relatórios [loja]`. Atualize o `iniciar-tray.ps1` para a 1.10.1 ou mais nova |
| A tarefa agendada não é criada, ou só na versão básica, em um sistema com sinais no nome, como "Loja 24/7" ou "Loja [Centro]" | Execute `instalar-na-inicializacao.bat` novamente (versão 1.18.1 ou mais nova) |
| O atalho por data ou por intervalo liga o servidor, mas não abre o relatório | Acontecia quando o nome do usuário do Windows tinha apóstrofo. Atualize os atalhos para a 1.5.2 ou mais nova |
| O `api.ps1` responde "HTTP 401" no próprio computador do servidor | Acontecia com o PIN de acesso ligado. Atualize o `api.ps1` para a 1.8.3 ou mais nova |
| No seletor de arquivos do Windows, o banco é escolhido e aparece "Arquivo não encontrado" | Acontecia em pasta com acento no nome. Atualize o `servidor-relatorio.js` para a 2.47.1 ou mais nova |
| O antivírus acusa o `bootstrap.vbs` | Era um falso positivo com um arquivo de versões antigas, que não existe mais: baixe o projeto novamente e execute `instalar-na-inicializacao.bat` |

</details>

## Desenvolvimento

Os testes rodam **sem Firebird real**: um banco simulado em `test/mock-firebird` responde às consultas.

```bash
npm test          # 144 testes (Node.js 22 ou superior)
npm run lint      # verificação estática, sem dependências
npm run layout    # confere alinhamento e encaixe em 25 tamanhos de tela (celular, tablet e computador)
npm run comparar  # compara o relatório e as páginas gerados agora com os de outra versão do projeto (padrão: a main do GitHub); serve de prova nas mudanças que só reorganizam o código
npm run capturas  # refaz as imagens deste README com dados fictícios (requer o Playwright: npm install --no-save playwright && npx playwright install chromium)
```

- **Testes** em `test/`, separados por assunto (`gerador`, `servidor`, `busca`, `paineis`, `acesso`, `seguranca`, `atualizacao`, `banco`, `contrato` e `outros`), com os auxiliares em `test/apoio.js`; rodam um arquivo por vez. No Windows, há também o atalho `test\executar-testes.bat`. Os 144 testes cobrem a garantia de somente leitura, a proteção do `config.json` contra perda (no servidor, no gerador e no instalador), o limite de tentativas do PIN com envios simultâneos, o endereço digitado, os comandos enviados por outros sites, as sessões de administrador, a atualização numa rajada de vendas, XSS, o cache e a correção de horário, as duplicatas e as conversões em nota fiscal, os dispositivos e as preferências por aparelho, o controle remoto, a validação das rotas, a proteção contra túnel e proxy, a inicialização automática, o logo e as fotos dos painéis, a ausência de emojis, a tela com os últimos dados quando a pasta de rede oscila, a busca (horário e teto da soma), a compressão gzip (inclusive com pedidos simultâneos), o PIN de acesso, a recusa de requisições de outros sites, o limite de tempo para um User-Agent hostil, o fluxo de eventos em tempo real com gzip, a recusa de ícone que não seja imagem e de períodos acima de 366 dias, o teto de consultas simultâneas dos itens da venda, os níveis de acesso pelo Tailscale, os painéis de tela única (inclusive o Cockpit nas telas médias e os valores de dinheiro grandes), o botão Atualizar (hoje e período), o detalhe da venda no celular, o layout do tablet na horizontal, os limites de desconto por grupo (análise, grupos lidos do banco, tabela de grupos localizada automaticamente, aviso de itens sem grupo e validação) e o contrato entre o servidor e o gerador (versão, lista de temas, busca dos painéis e sintaxe de todos os scripts entregues ao navegador). Alguns testes de horário são pulados de propósito logo depois da meia-noite.
- **Lint** (`scripts/lint.js`): sintaxe de todo JavaScript, arquivos do Windows 100% ASCII, CRLF nos `.bat` e `.vbs`, ausência de emojis e nenhum arquivo criado automaticamente pelo sistema (`config.json` e as cópias dele, logs, caches, ícones, fotos, chave do PIN, sessões de administrador) dentro do repositório.
- **Automação:** a cada envio ao GitHub, o lint e os testes rodam no GitHub Actions (`.github/workflows/testes.yml`), com permissão somente de leitura no repositório, em duas máquinas: uma Linux e uma Windows.
- **Verificação em um Windows de verdade** (`test/windows/`, pelo comando `npm run test:windows`): na máquina Windows, além do lint e dos testes, o GitHub confere a sintaxe dos `.ps1` no Windows PowerShell 5.1 e usa o sistema como uma loja usaria: executa o instalador, com e sem a permissão de administrador, em pasta local e de rede, confere as regras do firewall, a tarefa agendada e o atalho de inicialização, clica em cada opção do menu da bandeja e responde às janelas dela, abre os atalhos do dia, por data e por intervalo no navegador, usa o `api.ps1`, liga o servidor com o `config.json` ausente, antigo, vazio, com erro e em uso por outro programa e, no fim, executa o removedor. As pastas, o usuário e o nome do sistema têm acentos, apóstrofo, `&`, colchetes e parênteses. Como instala e remove o sistema de verdade, o comando se recusa a rodar fora do GitHub.
- **Histórico:** cada arquivo traz no cabeçalho só a versão atual; o histórico completo fica no [`CHANGELOG.md`](CHANGELOG.md).
- **Regras do projeto** para o assistente de código ficam no `CLAUDE.md`, e os agentes e a skill de verificação, em `.claude/`.

## Autoria e licença

A Central de Relatórios FDB foi criada, desenvolvida e é mantida por **Ruda Gabriel**: concepção, regras de negócio, código, testes e manutenção. É um projeto próprio e independente, sem vínculo com o fabricante do PDV cujo banco ele lê; as bibliotecas e os serviços citados em *Tecnologias e bibliotecas* são apenas ferramentas usadas.

© 2026 Ruda Gabriel. Todos os direitos reservados. Veja [`LICENSE`](LICENSE).
