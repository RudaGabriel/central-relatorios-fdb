# Regras do projeto (para o assistente de código)

- **Idioma:** sempre pt-BR — respostas, código, comentários, mensagens de commit e PR.
- **Somente leitura no banco:** o projeto nunca escreve no Firebird. Só SELECT/WITH,
  transação `readOnly`. Nada de UPDATE/INSERT/DELETE, índices ou mudar o banco para
  read-only — a trava vale só para as conexões deste projeto, nunca para o PDV.
- **Código à prova de erros:** antes de entregar, procurar bugs e cenários de erro no
  próprio diff (entradas inválidas, rede caindo, Windows, celular) e corrigir.
- **Changelog:** o cabeçalho de cada arquivo traz só a entrada da versão atual (mais a
  linha "Histórico completo das versões: CHANGELOG.md no repositório."). O histórico
  completo fica no `CHANGELOG.md`: nova entrada no topo da seção do arquivo e tabela de
  versões atualizada. Toda mudança de código sobe a versão do arquivo.
- **README sempre atualizado:** toda mudança que o usuário perceba (recurso novo, tela,
  opção, rota, arquivo, dependência, versão, quantidade de testes) atualiza o `README.md`
  no mesmo PR — badges de versão/testes, badges de bibliotecas e tecnologias novas, a
  seção "Tecnologias e bibliotecas", "Uso", rotas da API e solução de problemas. Tudo
  explicado de forma clara para quem não é técnico. Os badges de tecnologias e bibliotecas
  ficam sempre no topo do README, junto dos badges de versão (nunca dentro da seção
  "Tecnologias e bibliotecas", que traz só o texto e a tabela).
- **Exemplos neutros:** placeholders, exemplos, testes e documentação sem nomes de
  pessoas, clientes, lojas ou marcas (ex.: "Celular do Caixa 1", VENDEDOR A, FULANO).
- **Projeto autônomo:** sem menções a outros projetos nem citações de terceiros; o
  sistema de origem é chamado de "PDV". O nome real do arquivo do banco e as pastas de
  instalação ficam só no código que procura o banco (`_fdbCandidatos` no servidor); em
  telas, mensagens, comentários, README, CHANGELOG, commits e PRs o banco é citado como
  `xxx.FDB`. Os únicos
  créditos são do autor, Ruda Gabriel (README, `LICENSE`, `package.json`, cabeçalhos).
- **Informações sempre atuais:** a cada mudança, procurar e corrigir no projeto
  inteiro o que ficou desatualizado — README (badges, versões, contagem de testes,
  lista de arquivos, rotas da API, opções do `config.json`, solução de problemas),
  tabela e seções do `CHANGELOG.md` (todo arquivo versionado tem linha e seção),
  cabeçalhos de versão, `SCRIPT_VERSION`/`SERVER_VERSION`, comentários que citem
  arquivos, funções ou comportamentos que não existem mais, mensagens na tela e no
  log. Nada pode descrever o sistema como ele era antes.
- **Ortografia e tom formal:** em toda mudança, revisar a ortografia, a acentuação,
  a pontuação e a concordância de todos os textos tocados (tela, avisos, mensagens de
  erro, log, bandeja, README, CHANGELOG, comentários, commits e PRs). O tom deve ser
  formal, em português do Brasil: sem gírias nem expressões coloquiais ("pra", "tá",
  "dá pra", "de novo", "sozinho" no sentido de "automaticamente"). O que não estiver
  formal é reescrito formalmente no mesmo PR. Nos arquivos ASCII do Windows, os acentos
  vão como `\uXXXX` (tray) — nunca texto sem acento na tela.
- **Sem emojis — ícones em SVG:** nenhum emoji, emoticon ou símbolo de texto usado como
  ícone (lupa, engrenagem, marca de confirmação, bolinha, setas de menu, sol e lua, três
  barras, somatório, triângulos de ordenação etc.) no projeto — tela, avisos, menus, README, CHANGELOG,
  commits e PRs. Na tela, use ícones SVG no padrão do projeto (traço, `viewBox="0 0 24 24"`,
  `stroke="currentColor"`, traço 2, pontas arredondadas; no CSS, máscara com SVG). Onde SVG
  não é possível (`<option>`, bandeja do Windows, log), use só texto. Setas em frases
  ("Configurações → Nesta tela") e no log continuam permitidas.
- **Dicas na tela:** usar sempre o balão próprio do sistema (`data-tip` no relatório clássico; nos painéis, o
  `painel.js` converte para ele), nunca o `title` nativo do navegador.
- **Alinhamento:** o usuário sente conforto ao ver tudo alinhado. Em tabelas, listas e
  painéis: rótulos curtos e etiquetas centralizados (título e conteúdo da coluna), valores em
  dinheiro à direita, textos longos à esquerda; colunas da direita juntas, sem espaços vazios
  entre elas (o espaço que sobra vai para a coluna de texto). Nada desalinhado entre linhas,
  colunas ou campos lado a lado.
- **Arquivos criados pelo sistema fora do git:** `config.json`, `relatorio.log`, caches,
  preferências, ícones, fotos e `pin-segredo.key` são criados na instalação e ficam no
  `.gitignore`; nunca são versionados (o lint acusa). O código funciona sem eles.
- **Arquivos do Windows:** `iniciar-tray.ps1`, `api.ps1` e os `.vbs` ficam 100% ASCII
  (acentos no tray como `\uXXXX`, convertidos por `L()`); preservar BOM/CRLF onde existir.
- **Antes de entregar:** `npm test` verde; validar no navegador (Playwright) o que
  mudou na tela, no computador, no tablet (em pé e deitado) e no celular. Mudou a tela:
  `npm run layout` (alinhamento e encaixe em 25 tamanhos) sem problemas.
- **Capturas sempre atualizadas (pedido do dono do repositório):** toda mudança que o usuário veja na tela
  (recurso novo ou correção visual) refaz as imagens do README com `npm run capturas` no mesmo PR; recurso
  novo ganha captura própria em `scripts/capturas.js` (dados de exemplo neutros) e entra na seção "Capturas
  de tela" do README. Conferir cada imagem gerada a olho antes de entregar.
- **Pull requests:** depois de abrir o PR e com os testes verdes, **fazer o merge
  automaticamente** (pedido do dono do repositório) — não esperar aprovação manual.

## Ciclo de verificação

Antes de entregar qualquer tarefa: 1) rode os testes e o lint; 2) releia o que mudou e compare com o pedido; 3) se algo falhar, corrija e verifique novamente; 4) só entregue quando tudo passar, com um resumo do que foi conferido.

O lint é `npm run lint` (`scripts/lint.js`, sem dependências): sintaxe de todo JavaScript, arquivos do Windows 100% ASCII, CRLF nos `.bat`/`.vbs`, ausência de emojis e nenhum arquivo criado automaticamente pelo sistema (`config.json`, logs, caches, ícones, fotos, chave do PIN) versionado. Os testes são `npm test` (Node.js 22+), divididos por assunto em `test/*.test.js`. Os dois rodam também no GitHub a cada envio (`.github/workflows/testes.yml`).

## Delegação entre modelos (pedido do dono do repositório)

Divida o trabalho pelo grau de raciocínio que cada parte exige:

- **Tarefas simples** (busca, leitura, troca de texto, contagem, checagem mecânica): delegue ao `executor` (Haiku).
- **Tarefas médias** (exigem algum raciocínio, mas não planejamento amplo): delegue ao `executor-medio` (Sonnet). Revisões somente leitura vão ao `revisor` (Sonnet).
- **Tarefas que exigem mais raciocínio** (planejamento, arquitetura, investigação de causa, decisões de desenho, consolidação final): ficam com o Opus, o agente principal.

Rode em paralelo o que for independente. O Opus confere o resultado de cada agente antes de entregar. Em auditorias ou tarefas somente leitura, diga aos agentes, de forma explícita, que não alterem nada. Os agentes e a skill estão em:

- `.claude/agents/executor.md`: executa uma tarefa pequena e bem definida (modelo Haiku);
- `.claude/agents/executor-medio.md`: executa uma tarefa de complexidade média (modelo Sonnet);
- `.claude/agents/revisor.md`: revisa o trabalho feito por outros agentes, apenas lendo (modelo Sonnet);
- `.claude/skills/verificar/SKILL.md`: o ciclo de verificação acima, em passos.
