/* relatorio/script/92-configuracoes.js — Central de Relatórios FDB · script do relatório clássico: janela de configurações.
   @version 1.5.0
     1.5.0 - 2026-12-30 - Seção "Administrador" nos aparelhos da rede (entrar e sair do modo administrador).
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── Modal de configurações (acionado via botão Editar configurações ou tray → SSE navigate-hash:config) ───
// v3.22.0 — preferências por aparelho: num aparelho da rede o modal vira "Minhas
// preferências" (duração dos avisos, proibidos e teclas — só dele); no computador do
// servidor edita o padrão de todos e, com { aparelho: chave }, as de um aparelho.
var __abrirModalConfig = function(opcoes) {
    if (document.getElementById("ovConfig")) return;
    var _op = (opcoes && typeof opcoes === "object" && !opcoes.type) ? opcoes : {};
    var _alvo = typeof _op.aparelho === "string" ? _op.aparelho : "";
    var _bg = document.createElement("div");
    _bg.className = "ov sheet";
    _bg.id = "ovConfig";
    _bg.setAttribute("aria-hidden", "false");

    // BUG FIX (auditoria v2.5.0 — LEAK): mesma classe de vazamento corrigida nos
    // modais Proibidos e Período — ver comentário detalhado em
    // abrirEditorProibidos(). Aqui o listener de Escape só é criado dentro do
    // .then() assíncrono (depois que /api/config responde), então guardamos a
    // referência numa variável do escopo externo para que _fechar (definido
    // antes disso) consiga removê-lo também.
    var _escCfgHandler = null;
    var _fechar = function() {
        if (_escCfgHandler) { document.removeEventListener("keydown", _escCfgHandler); _escCfgHandler = null; }
        _fecharOverlayAnimado(document.getElementById("ovConfig"));
    };

    // Carrega valores atuais do servidor antes de montar o HTML
    _fetchJSON("/api/config" + (_alvo ? "?aparelho=" + encodeURIComponent(_alvo) : ""), {cache: "no-store"})
    .catch(function(){ return {}; })
    .then(function(cfg) {
        cfg = (cfg && typeof cfg === "object") ? cfg : {};
        var _apPag = window.__APARELHO__ || null;
        var _remoto = cfg.servidor === false || (cfg.servidor === undefined && !!_apPag && _apPag.servidor === false);
        if (_remoto) _alvo = "";                         // aparelho da rede só edita as dele
        var _soPrefs = _remoto || !!_alvo;
        var _pers = (cfg.personalizado && typeof cfg.personalizado === "object") ? cfg.personalizado : {};
        var _rotPers = { toastDuration: "duração dos avisos", proibidos: "termos proibidos", teclasPersonalizadas: "teclas de atalho" };
        var _listaPers = Object.keys(_rotPers).filter(function(k){ return _pers[k]; }).map(function(k){ return _rotPers[k]; });
        var _apTxt = cfg.aparelho && cfg.aparelho.texto ? String(cfg.aparelho.texto) : "";
        var _escondeSrv = _soPrefs ? ' style="display:none"' : '';
        // XSS FIX (v2.8.0): valores do servidor entram no HTML abaixo — escapados
        // com esc() (& < > "), não só aspas.
        var _pn  = esc(String(cfg.appName  || ""));
        var _pi  = parseInt(cfg.pollInterval || 100, 10);
        var _ml  = parseInt(cfg.maxLogLines  || 1000, 10);
        var _fv  = String(cfg.favicon        || "");
        var _td  = parseInt(cfg.toastDuration || 5000, 10);
        var _jh  = parseInt(cfg.janelaCorrecaoHoraMin || 180, 10);
        var _prArr = Array.isArray(cfg.proibidos) ? cfg.proibidos : [];

        // Aplica a duração de toast imediatamente ao abrir o modal (só se forem as
        // preferências desta própria tela — não as de outro aparelho).
        if (!_alvo) window.__TOAST_MS = Math.max(500, _td);

        _bg.innerHTML =
          '<div class="modal cfgModal" role="dialog" aria-modal="true">' +
            '<div class="mhead">' +
              '<div>' +
                '<div class="mtitle">' + (_alvo ? 'Preferências do aparelho' : (_remoto ? 'Minhas preferências' : 'Editar configurações')) + '</div>' +
                '<div class="msub">' + (_alvo
                    ? 'Aparelho: <b>' + esc(_apTxt || "?") + '</b> — valem só para ele; aplicadas na tela dele na hora.'
                    : (_remoto
                        ? 'Válidas somente para este aparelho' + (_apTxt ? ' (' + esc(_apTxt) + ')' : '') + ' — os outros não são afetados. Nome, intervalo, log, janela de correção e ícone só podem ser alterados no computador do servidor ou como administrador.'
                        : 'Padrão de todos os aparelhos (cada um pode ter as suas preferências). Avançado: config.json.')) + '</div>' +
                (_soPrefs ? '<div class="msub" id="cfgPersInfo" style="margin-top:4px">' + (_listaPers.length ? 'Próprias: ' + esc(_listaPers.join(", ")) + '.' : 'Seguindo o padrão do servidor.') + '</div>' : '') +
              '</div>' +
              '<button class="btn" id="cfgFechar" type="button"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</button>' +
            '</div>' +
            '<div class="mbody" style="gap:14px;padding-bottom:24px">' +
              // Apelido do aparelho (v3.25.0): só para reconhecer na lista e no log.
              (_soPrefs
                ? '<div class="kv" style="flex-direction:column;gap:8px">' +
                    '<div class="k">' + (_alvo ? 'Nome do aparelho' : 'Nome deste aparelho') + ' <span style="font-weight:400;text-transform:none;letter-spacing:0">(apelido para reconhecer na lista de aparelhos e no log' + (cfg.aparelho && cfg.aparelho.nome ? ' — o nome real "' + esc(cfg.aparelho.nome) + '" não muda' : ' — não muda o nome real do aparelho') + ')</span></div>' +
                    '<input type="text" id="cfgApelido" class="input" maxlength="40" autocomplete="off" placeholder="ex.: Celular do Caixa 1" value="' + esc(String((cfg.aparelho && cfg.aparelho.apelido) || "")) + '">' +
                  '</div>'
                : '') +
              (_alvo ? '' :
              '<div class="kv" id="cfgTela" style="flex-direction:column;align-items:stretch;gap:0">' +
                '<button type="button" class="k cfgTelaTgl" id="cfgTelaTgl" aria-expanded="false" aria-controls="cfgTelaCorpo">' +
                  '<svg class="cfgTelaSeta" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg>' +
                  '<span class="cfgTelaTxt">Nesta tela <span style="font-weight:400;text-transform:none;letter-spacing:0">(somente neste aparelho — aplicado imediatamente, sem necessidade de salvar; clique para abrir)</span></span>' +
                '</button>' +
                '<div id="cfgTelaCorpo" hidden>' + _htmlPrefsTela() + '</div>' +
              '</div>') +
              '<div class="kv"' + _escondeSrv + '>' +
                '<div class="k">Nome do sistema</div>' +
                '<input type="text" id="cfgAppName" value="' + _pn + '" class="input" placeholder="ex: Minha Loja" style="flex:1">' +
              '</div>' +
              '<div class="kv"' + _escondeSrv + '>' +
                '<div class="k">Intervalo de atualização automática (ms)</div>' +
                '<input type="number" id="cfgPollInterval" value="' + _pi + '" min="100" step="50" class="input" style="flex:1">' +
              '</div>' +
              '<div class="kv"' + _escondeSrv + '>' +
                '<div class="k">Máx. linhas de log interno</div>' +
                '<input type="number" id="cfgMaxLogLines" value="' + _ml + '" min="100" step="100" class="input" style="flex:1">' +
              '</div>' +
              '<div class="kv">' +
                '<div class="k">Duração das mensagens de aviso (ms)</div>' +
                '<div style="display:flex;gap:8px;align-items:center;flex:1">' +
                  '<input type="number" id="cfgToastDuracao" value="' + _td + '" min="500" max="30000" step="500" class="input" style="flex:1">' +
                  '<button class="btn" type="button" id="cfgToastReset" data-tip="Restaurar duração padrão (5 segundos)" style="white-space:nowrap"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.42"/></svg>Padrão (5s)</button>' +
                '</div>' +
              '</div>' +
              '<div class="kv"' + _escondeSrv + '>' +
                '<div class="k" data-tip="Gerenciais com hora no futuro ou entre 3 min e este tempo atrás passam a usar a hora atual; mais antigas são ignoradas.">Janela de correção de horário (min)</div>' +
                '<div style="display:flex;gap:8px;align-items:center;flex:1">' +
                  '<input type="number" id="cfgJanelaHora" value="' + _jh + '" min="5" max="720" step="5" class="input" style="flex:1">' +
                  '<button class="btn" type="button" id="cfgJanelaReset" data-tip="Restaurar janela padrão (3 horas)" style="white-space:nowrap"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.42"/></svg>Padrão (3h)</button>' +
                '</div>' +
              '</div>' +
              '<div class="kv" style="flex-direction:column;gap:8px' + (_soPrefs ? ';display:none' : '') + '">' +
                '<div class="k">Ícone (favicon)</div>' +
                '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
                  '<input type="text" id="cfgFaviconPath" value="' + esc(_fv) + '" class="input" placeholder="Caminho do arquivo ou vazio para padrão" style="flex:1;min-width:0">' +
                  '<button class="btn" type="button" id="cfgFaviconPick" data-tip="Selecionar arquivo de imagem do computador"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Procurar</button>' +
                  '<input type="file" id="cfgFaviconFile" accept=".png,.ico,.jpg,.jpeg" style="display:none">' +
                '</div>' +
                '<div id="cfgFaviconInfo" style="font-size:12px;color:var(--text-muted);padding-left:2px">' +
                  (_fv ? 'Atual: ' + esc(_fv) : 'Usando favicon.png padrão da pasta do sistema') +
                '</div>' +
              '</div>' +
              '<div class="kv" style="flex-direction:column;gap:8px">' +
                '<div class="k">Termos proibidos <span style="font-weight:400;text-transform:none;letter-spacing:0">(um por linha — oculta as vendas com esses produtos; listas coladas em outro formato são ajustadas automaticamente)</span></div>' +
                '<textarea id="cfgProibidos" spellcheck="false" style="width:100%;min-height:130px;resize:vertical;border-radius:var(--radius-md);border:1px solid var(--border);background:var(--bg-app);color:var(--text-main);padding:10px 12px;font-family:ui-monospace,Consolas,monospace;font-size:12px;outline:none;transition:border-color .15s"></textarea>' +
                '<div id="cfgProibCont" aria-live="polite" style="font-size:12px;color:var(--text-muted);min-height:18px;padding:4px 2px 0;line-height:1.4"></div>' +
                (_soPrefs ? _BTN_IMPORTAR_PR("cfgPrImportar", "cfgPrJuntar") : '') +
              '</div>' +
              '<div class="kv" id="cfgDescontos" style="flex-direction:column;gap:8px' + (_soPrefs ? ';display:none' : '') + '">' +
                '<div class="k">Descontos por grupo <span style="font-weight:400;text-transform:none;letter-spacing:0">(define o desconto máximo de cada grupo de produtos; as vendas acima do limite ganham um alerta e aparecem na área Descontos)</span></div>' +
                '<div id="cfgDgRaiz"></div>' +
              '</div>' +
              (typeof _temAcessoAdmin === "function" && _temAcessoAdmin() ? '<div class="kv" style="flex-direction:column;gap:8px"><div class="k">Administrador</div><div id="cfgAdmRaiz"></div></div>' : '') +
              '<div class="kv" id="cfgPin" style="flex-direction:column;gap:8px' + (_soPrefs ? ';display:none' : '') + '">' +
                '<div class="k">PIN de acesso <span style="font-weight:400;text-transform:none;letter-spacing:0">(protege o acesso pela rede de fora ou de todos os aparelhos; alterado no computador do servidor ou pelo administrador)</span></div>' +
                '<div id="cfgPinRaiz"></div>' +
              '</div>' +
              '<div class="kv" id="cfgAtualizacao" style="flex-direction:column;gap:8px' + (_soPrefs ? ';display:none' : '') + '">' +
                '<div class="k">Atualização automática <span style="font-weight:400;text-transform:none;letter-spacing:0">(procura uma versão nova do sistema e instala em segundo plano, sem perguntar; só no computador do servidor ou como administrador)</span></div>' +
                '<div id="cfgAtuRaiz"></div>' +
              '</div>' +
              '<div class="kv" style="flex-direction:column;gap:8px">' +
                '<div class="k">Teclas de atalho <span style="font-weight:400;text-transform:none;letter-spacing:0">(tecla → executa comando na caixa de busca)</span></div>' +
                '<div style="font-size:12px;color:var(--text-muted);padding-left:2px;line-height:1.5">Suporta F1–F12, Insert, Delete, Home, End, PageUp, PageDown e combinações Ctrl+ / Alt+.<br>Clique em "Gravar tecla" e pressione a tecla desejada. O comando aceita todos os coringas.</div>' +
                '<div id="cfgTeclasLista" style="display:flex;flex-direction:column;gap:8px"></div>' +
                '<button class="btn" type="button" id="cfgAddTecla" style="align-self:flex-start"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Adicionar atalho</button>' +
              '</div>' +
              (_soPrefs
                ? '<button class="btn" type="button" id="cfgRestaurarAp"' + (_listaPers.length ? '' : ' disabled') + ' style="align-self:flex-start"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.42"/></svg>Voltar ao padrão do servidor</button>'
                : '<div class="kv" style="flex-direction:column;gap:8px">' +
                    '<div class="k">Aparelhos da rede</div>' +
                    '<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.4;cursor:pointer"><input type="checkbox" id="cfgAplicarTodos" style="margin-top:2px">Aplicar duração dos avisos, proibidos e teclas a TODOS os aparelhos (apaga as preferências próprias deles)</label>' +
                    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="cfgApSel" class="input" style="flex:1;min-width:0;cursor:pointer"><option value="">Editar as preferências de um aparelho conectado...</option></select>' +
                    '<button class="btn" type="button" id="cfgApEditar" disabled>Editar</button></div>' +
                  '</div>') +
              '<div id="cfgStatus" style="display:none;text-align:center;padding:8px 0;font-size:13px;color:var(--text-muted)">Salvando...</div>' +
              '<button class="btn" id="cfgSalvar" type="button" style="width:100%;min-height:48px;height:auto;padding:12px 18px;font-size:15px;font-weight:700;white-space:normal;line-height:1.3;gap:10px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>' + (_soPrefs ? 'Salvar preferências' : 'Salvar configurações') + '</button>' +
              '<div style="text-align:center;font-size:12px;color:var(--text-muted);margin-top:12px;opacity:.85">Central de Relatórios FDB — criado e mantido por Ruda Gabriel</div>' +
            '</div>' +
          '</div>';

        document.body.appendChild(_bg);

        // Limites de desconto por grupo (v3.43.0): só no computador do servidor (vale para todos os aparelhos).
        var _dgEd = null;
        if (!_soPrefs) {
            try { _dgEd = _dgEditor(document.getElementById("cfgDgRaiz"), cfg.limitesDesconto, { classeInput: "input", classeBotao: "btn", grupos: DADOS.gruposProduto, diagnostico: DADOS.gruposDiag, fonte: DADOS.gruposFonte }); }
            catch (_eDg) { _dgEd = null; }
            // PIN de acesso (v2.45.0): só no computador do servidor.
            try { if (typeof _pinEditor === "function") _pinEditor(document.getElementById("cfgPinRaiz"), { classeInput: "input", classeBotao: "btn" }); } catch (_ePin) { /* a janela segue sem a seção */ }
            // Atualização automática (v2.43.0): só no computador do servidor.
            try { if (typeof _atuEditor === "function") _atuEditor(document.getElementById("cfgAtuRaiz"), { classeInput: "input", classeBotao: "btn" }); } catch (_eAtu) { /* a janela segue sem a seção */ }
        }

        try { if (typeof _pinAcessoAdmin === "function") _pinAcessoAdmin(document.getElementById("cfgAdmRaiz"), { classeBotao: "btn" }); } catch (_eAdm) { /* a janela segue sem a seção */ }

        // Opções da tela (visualização, desempenho, atualização, texto) — v3.24.0
        _ligarPrefsTela(document.getElementById("cfgTela"));
        // v3.31.0: "Nesta tela" abre recolhida; o título expande/recolhe.
        (function(){
            var tgl = document.getElementById("cfgTelaTgl"), corpo = document.getElementById("cfgTelaCorpo");
            if (!tgl || !corpo) return;
            tgl.addEventListener("click", function() {
                var abrir = tgl.getAttribute("aria-expanded") !== "true";
                tgl.setAttribute("aria-expanded", abrir ? "true" : "false");
                corpo.hidden = !abrir;
            });
        })();

        // Popula textarea de proibidos
        document.getElementById("cfgProibidos").value = _prArr.join("\n");

        // Estilo focus na textarea
        var _ta = document.getElementById("cfgProibidos");
        _ta.addEventListener("focus", function(){ _ta.style.borderColor = "var(--accent)"; });
        _ta.addEventListener("blur",  function(){ _ta.style.borderColor = "var(--border)"; });
        // Contador de termos + ajuste automático do formato (um por linha).
        var _formatarCfgPr = ligarEditorProibidos(_ta, document.getElementById("cfgProibCont"));
        var _cfgImp = document.getElementById("cfgPrImportar"), _cfgJun = document.getElementById("cfgPrJuntar");
        if (_cfgImp) _cfgImp.addEventListener("click", function(){ _importarProibidosServidor(_ta, _formatarCfgPr, "substituir", [_cfgImp, _cfgJun]); });
        if (_cfgJun) _cfgJun.addEventListener("click", function(){ _importarProibidosServidor(_ta, _formatarCfgPr, "juntar", [_cfgImp, _cfgJun]); });

        // ── Teclas de atalho ──────────────────────────────────────────────────
        var _teclasArr = Array.isArray(cfg.teclasPersonalizadas)
            ? cfg.teclasPersonalizadas.map(function(t){ return {tecla:String(t.tecla||""),comando:String(t.comando||""),acao:String(t.acao||"")}; })
            : (Array.isArray(window.__teclasPersonalizadas) ? window.__teclasPersonalizadas.map(function(t){ return {tecla:String(t.tecla||""),comando:String(t.comando||""),acao:String(t.acao||"")}; }) : []);


        // Para as preferências de aparelho só vai o que MUDOU (v3.22.0): o que não foi
        // mexido continua seguindo o padrão do servidor.
        var _normTeclas = function(a) { return JSON.stringify((a || []).filter(function(t){ return t && t.tecla && (t.comando || t.acao); }).map(function(t){ return [String(t.tecla), String(t.comando || ""), String(t.acao || "")]; })); };
        var _teclasOrig = _normTeclas(_teclasArr);
        var _prOrig = JSON.stringify(_prArr.map(String));
        var _apelidoOrig = String((cfg.aparelho && cfg.aparelho.apelido) || "").trim();

        var _teclaValida = function(k, ctrl, alt) {
            if (!k) return false;
            var fn = /^F\d+$/.test(k);
            var esp = ["Insert","Delete","Home","End","PageUp","PageDown"].indexOf(k) >= 0;
            if (fn || esp) return true;
            // Ctrl ou Alt com qualquer tecla imprimível (1 char) ou Enter/Tab/Space etc.
            if (ctrl || alt) return k.length >= 1;
            return false;
        };

        var _renderTeclaRow = function(i) {
            var t = _teclasArr[i];
            var row = document.createElement("div");
            row.className = "cfgTeclaLin";
            row.setAttribute("data-tecla-idx", i);

            var inpTecla = document.createElement("input");
            inpTecla.className = "input";
            inpTecla.readOnly = true;
            inpTecla.placeholder = "Clique → pressione";
            inpTecla.value = t.tecla || "";
            inpTecla.className = "input cfgTecla";
            inpTecla.setAttribute("data-tip", "Clique aqui e pressione a tecla de atalho");

            var btnGravar = document.createElement("button");
            btnGravar.className = "btn";
            btnGravar.type = "button";
            btnGravar.textContent = "Gravar tecla";
            btnGravar.classList.add("cfgTeclaGravar");

            var inpCmd = document.createElement("input");
            inpCmd.className = "input";
            inpCmd.placeholder = "ex: [-proibidos,dinheiro]>150";
            inpCmd.value = t.comando || "";
            inpCmd.className = "input cfgTeclaCmd";
            inpCmd.setAttribute("data-tip", "Comando executado na caixa de busca ao pressionar a tecla (opcional se houver ação)");

            var selAcao = document.createElement("select");
            selAcao.className = "input";
            selAcao.className = "input cfgTeclaAcao";
            selAcao.setAttribute("data-tip", "Ação opcional disparada antes do comando");
            ACOES_DISPONIVEIS.forEach(function(a) {
                var opt = document.createElement("option");
                opt.value = a.value; opt.textContent = a.label;
                if ((t.acao || "") === a.value) opt.selected = true;
                selAcao.appendChild(opt);
            });
            selAcao.addEventListener("change", function() {
                if (_teclasArr[i]) _teclasArr[i].acao = selAcao.value;
            });

            var btnRem = document.createElement("button");
            btnRem.className = "btn";
            btnRem.type = "button";
            btnRem.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
            btnRem.setAttribute("data-tip", "Remover este atalho");
            btnRem.classList.add("cfgTeclaRem");

            // Atualiza teclasArr ao editar comando
            inpCmd.addEventListener("input", function() {
                if (_teclasArr[i]) _teclasArr[i].comando = inpCmd.value;
            });

            // Captura tecla pressionada
            var _capturando = false;
            var _stopCapture = function(cancel) {
                _capturando = false;
                btnGravar.textContent = "Gravar tecla";
                btnGravar.style.background = "";
                inpTecla.style.borderColor = "var(--border)";
                if (cancel && _teclasArr[i]) inpTecla.value = _teclasArr[i].tecla || "";
            };
            var _onKey = function(ev) {
                // Ignora modificadores sozinhos
                if (["Control","Alt","Shift","Meta"].indexOf(ev.key) >= 0) return;
                ev.preventDefault();
                ev.stopPropagation();
                var _k = String(ev.key || "");
                var _ctrl = ev.ctrlKey; var _alt = ev.altKey;
                if (!_teclaValida(_k, _ctrl, _alt)) {
                    toast("Tecla inválida", "Use F1–F12, Ins, Del, Home, End, PgUp, PgDn ou Ctrl/Alt+tecla.");
                    _stopCapture(true);
                    document.removeEventListener("keydown", _onKey, true);
                    return;
                }
                var _teclaStr = (_ctrl?"Ctrl+":"") + (_alt?"Alt+":"") + _k;
                // Verifica duplicata
                var _dup = false;
                for (var _d=0; _d<_teclasArr.length; _d++) {
                    if (_d !== i && String(_teclasArr[_d].tecla||"").toLowerCase() === _teclaStr.toLowerCase()) { _dup=true; break; }
                }
                if (_dup) { toast("Tecla já usada", _teclaStr + " já está atribuída a outro atalho."); _stopCapture(true); document.removeEventListener("keydown",_onKey,true); return; }
                inpTecla.value = _teclaStr;
                if (_teclasArr[i]) _teclasArr[i].tecla = _teclaStr;
                _stopCapture(false);
                document.removeEventListener("keydown", _onKey, true);
            };

            btnGravar.addEventListener("click", function() {
                if (_capturando) { _stopCapture(true); document.removeEventListener("keydown",_onKey,true); return; }
                _capturando = true;
                btnGravar.textContent = "Aguardando...";
                btnGravar.style.background = "var(--accent)";
                inpTecla.style.borderColor = "var(--accent)";
                inpTecla.value = "";
                document.addEventListener("keydown", _onKey, true);
                // Cancela se clicar fora
                setTimeout(function(){ if(_capturando){ _stopCapture(true); document.removeEventListener("keydown",_onKey,true); } }, 8000);
            });

            btnRem.addEventListener("click", function() {
                _teclasArr.splice(i, 1);
                _renderTeclaLista();
            });

            row.appendChild(inpTecla);
            row.appendChild(btnGravar);
            row.appendChild(inpCmd);
            row.appendChild(selAcao);
            row.appendChild(btnRem);
            return row;
        };

        var _renderTeclaLista = function() {
            var lista = document.getElementById("cfgTeclasLista");
            if (!lista) return;
            lista.innerHTML = "";
            for (var _ti=0; _ti<_teclasArr.length; _ti++) {
                lista.appendChild(_renderTeclaRow(_ti));
            }
        };
        _renderTeclaLista();

        document.getElementById("cfgAddTecla").addEventListener("click", function() {
            _teclasArr.push({tecla:"", comando:"", acao:""});
            _renderTeclaLista();
            // Foca o botão gravar da linha recém-adicionada
            var lista = document.getElementById("cfgTeclasLista");
            if (lista) {
                var btns = lista.querySelectorAll("button");
                if (btns.length >= 2) btns[btns.length-2].click();
            }
        });

        // Botão restaurar padrão do toast
        var _jReset = document.getElementById("cfgJanelaReset");
        if (_jReset) _jReset.addEventListener("click", function() {
            document.getElementById("cfgJanelaHora").value = 180;
        });
        document.getElementById("cfgToastReset").addEventListener("click", function() {
            document.getElementById("cfgToastDuracao").value = 5000;
        });

        // Botão fechar
        document.getElementById("cfgFechar").addEventListener("click", _fechar);
        _bg.addEventListener("click", function(e){ if (e.target === _bg) _fechar(); });
        _escCfgHandler = function(e){ if (e.key === "Escape") _fechar(); };
        document.addEventListener("keydown", _escCfgHandler);

        // File picker de favicon
        var MAX_FAVICON_BYTES = 2 * 1024 * 1024; // 2MB — favicon não precisa ser maior que isso
        var _fileInp = document.getElementById("cfgFaviconFile");
        document.getElementById("cfgFaviconPick").addEventListener("click", function(){
            if (!_soPrefs) _fileInp.click();
        });
        // Preferências de aparelho (v3.22.0): voltar ao padrão do servidor; no
        // computador do servidor, escolher um aparelho conectado para editar.
        var _restAp = document.getElementById("cfgRestaurarAp");
        if (_restAp) _restAp.addEventListener("click", function() {
            _restAp.disabled = true;
            _fetchJSON("/api/config" + (_alvo ? "?aparelho=" + encodeURIComponent(_alvo) : ""), {
                method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({restaurar: true})
            }).then(function(d) {
                if (d && d.ok) {
                    if (!_alvo && typeof window.__aplicarPrefs === "function") window.__aplicarPrefs();
                    toast("Preferências", _alvo ? "O aparelho voltou ao padrão do servidor." : "Este aparelho voltou ao padrão do servidor.");
                    _fechar();
                } else { _restAp.disabled = false; toast("Erro", (d && d.erro) || "Falha desconhecida."); }
            }).catch(function(e) { _restAp.disabled = false; toast("Erro de rede", e.message || "Falha na conexão com o servidor."); });
        });
        var _apSel = document.getElementById("cfgApSel"), _apEd = document.getElementById("cfgApEditar");
        if (_apSel && _apEd) {
            _fetchJSON("/api/dispositivos", {cache: "no-store"}).then(function(d) {
                var lista = (d && Array.isArray(d.dispositivos)) ? d.dispositivos.filter(function(x){ return x && x.chavePreferencias; }) : [];
                if (!lista.length) { _apSel.options[0].textContent = "Nenhum aparelho conectado agora"; return; }
                lista.forEach(function(x) {
                    var o = document.createElement("option");
                    o.value = String(x.chavePreferencias);
                    o.textContent = (x.apelido ? "“" + x.apelido + "” — " : "") + (x.nome ? x.nome + " — " : "") + x.ip + " — " + [x.tipo, x.modelo].filter(Boolean).join(" ") +
                        (Array.isArray(x.preferenciasProprias) && x.preferenciasProprias.length ? " (próprias: " + x.preferenciasProprias.join(", ") + ")" : " (padrão)");
                    _apSel.appendChild(o);
                });
            }).catch(function(){ _apSel.options[0].textContent = "Não foi possível listar os aparelhos"; });
            _apSel.addEventListener("change", function(){ _apEd.disabled = !_apSel.value; });
            _apEd.addEventListener("click", function() {
                var ch = _apSel.value; if (!ch) return;
                _fechar();
                setTimeout(function(){ __abrirModalConfig({aparelho: ch}); }, 360);
            });
        }
        _fileInp.addEventListener("change", function(){
            var f = _fileInp.files && _fileInp.files[0];
            if (!f) return;
            var _info = document.getElementById("cfgFaviconInfo");
            // Validação de tamanho ANTES de ler o arquivo — evita travar a aba
            // lendo um ArrayBuffer enorme e sobrecarregar o upload sem necessidade.
            if (f.size > MAX_FAVICON_BYTES) {
                _fileInp.value = "";
                if (_info) _info.textContent = "Arquivo muito grande (" + Math.round(f.size/1024) + " KB) — máximo permitido: " + Math.round(MAX_FAVICON_BYTES/1024) + " KB.";
                toast("Ícone muito grande", "Escolha um arquivo de até " + Math.round(MAX_FAVICON_BYTES/1024) + " KB.");
                return;
            }
            if (_info) _info.textContent = "Arquivo selecionado: " + f.name + " (" + Math.round(f.size/1024) + " KB) — será enviado ao salvar.";
            document.getElementById("cfgFaviconPath").value = "";
        });

        // Salvar
        document.getElementById("cfgSalvar").addEventListener("click", function() {
            var _btn = document.getElementById("cfgSalvar");
            var _st  = document.getElementById("cfgStatus");
            var _aplTodosEl = document.getElementById("cfgAplicarTodos");
            var aplTodos = !_soPrefs && !!(_aplTodosEl && _aplTodosEl.checked);
            var an   = String(document.getElementById("cfgAppName").value     || "").trim();
            var pi   = parseInt(document.getElementById("cfgPollInterval").value, 10) || 100;
            var ml   = parseInt(document.getElementById("cfgMaxLogLines").value, 10)  || 1000;
            var td   = parseInt(document.getElementById("cfgToastDuracao").value, 10) || 5000;
            var jh   = parseInt(document.getElementById("cfgJanelaHora").value, 10);
            var fv   = String(document.getElementById("cfgFaviconPath").value || "").trim();
            var pr   = _formatarCfgPr();
            var favFile = !_soPrefs && _fileInp.files && _fileInp.files[0];
            var _dgVal = null;
            if (_dgEd) {
                var _dgR = _dgEd.coletar();
                if (!_dgR.ok) { toast("Erro", _dgR.erro); try { _dgR.foco.focus(); } catch (_eF) {} return; }
                _dgVal = _dgR.valor;
            }

            if (!_soPrefs && !an) { toast("Erro", "O nome do sistema não pode estar vazio."); return; }
            if (!_soPrefs && pi < 100) { toast("Erro", "O intervalo mínimo é de 100 ms."); return; }
            if (!_soPrefs && ml < 100) { toast("Erro", "O log deve ter, no mínimo, 100 linhas."); return; }
            if (td < 500 || td > 60000) { toast("Erro", "A duração dos avisos deve estar entre 500 e 60.000 ms."); return; }
            if (!_soPrefs && !(jh >= 5 && jh <= 720)) { toast("Erro", "A janela de correção de horário deve estar entre 5 e 720 minutos."); return; }

            _btn.disabled = true; _btn.textContent = "Salvando...";
            if (_st) _st.style.display = "block";

            var _doSave = function() {
                var _corpo = _soPrefs ? {} : {appName: an, pollInterval: pi, maxLogLines: ml, favicon: fv, toastDuration: td, janelaCorrecaoHoraMin: jh, proibidos: pr, teclasPersonalizadas: _teclasArr, aplicarTodos: aplTodos};
                if (_dgVal) _corpo.limitesDesconto = _dgVal;
                if (_soPrefs) {
                    var _apEl = document.getElementById("cfgApelido");
                    var _apVal = _apEl ? String(_apEl.value || "").replace(/\s+/g, " ").trim().slice(0, 40) : _apelidoOrig;
                    if (_apVal !== _apelidoOrig) _corpo.apelido = _apVal;
                    if (td !== _td) _corpo.toastDuration = td;
                    if (JSON.stringify(pr.map(String)) !== _prOrig) _corpo.proibidos = pr;
                    if (_normTeclas(_teclasArr) !== _teclasOrig) _corpo.teclasPersonalizadas = _teclasArr;
                    if (!Object.keys(_corpo).length) {
                        if (_st) _st.style.display = "none";
                        _btn.disabled = false; _btn.textContent = "Salvar preferências";
                        toast("Preferências", "Nada foi alterado.");
                        _fechar();
                        return;
                    }
                }
                _fetchJSON("/api/config" + (_alvo ? "?aparelho=" + encodeURIComponent(_alvo) : ""), {
                    method: "POST",
                    headers: {"Content-Type": "application/json"},
                    body: JSON.stringify(_corpo)
                })
                .then(function(d){
                    if (_st) _st.style.display = "none";
                    _btn.disabled = false; _btn.textContent = _soPrefs ? "Salvar preferências" : "Salvar configurações";
                    if (d.ok) {
                        if (!_alvo) {
                            // Aplica duração imediatamente
                            window.__TOAST_MS = Math.max(500, td);
                            // Aplica teclas de atalho imediatamente (sem recarregar)
                            window.__teclasPersonalizadas = _teclasArr.filter(function(t){ return t.tecla && (t.comando || t.acao); });
                        }
                        if (_remoto) {
                            // Sem regerar o relatório (vale só aqui): aplica a lista na hora.
                            if (_corpo.proibidos) { try { setProibidosUser(pr); renderTabela(); } catch (_e) {} }
                            toast("Preferências salvas", _corpo.apelido !== undefined && Object.keys(_corpo).length === 1 ? (_corpo.apelido ? "Este aparelho agora se chama “" + _corpo.apelido + "”." : "Apelido removido.") : "Valem só para este aparelho.");
                        } else if (_alvo) {
                            toast("Preferências do aparelho salvas", "As alterações já foram aplicadas na tela do aparelho.");
                        } else {
                            toast("Configurações salvas", aplTodos ? "Padrão aplicado a todos os aparelhos. O relatório será atualizado em breve." : "O relatório será atualizado em breve.");
                        }
                        _fechar();
                    } else {
                        toast("Erro ao salvar", d.erro || "Falha desconhecida.");
                    }
                })
                .catch(function(e){
                    if (_st) _st.style.display = "none";
                    _btn.disabled = false; _btn.textContent = _soPrefs ? "Salvar preferências" : "Salvar configurações";
                    toast("Erro de rede", e.message || "Falha na conexão com o servidor.");
                });
            };

            if (favFile) {
                var _reader = new FileReader();
                _reader.onload = function(ev) {
                    var ab = ev.target.result;
                    _fetchJSON("/api/upload-favicon", {
                        method: "POST",
                        headers: {"Content-Type": "application/octet-stream"},
                        body: ab
                    })
                    .then(function(d){
                        if (d.ok) {
                            fv = "";
                        } else {
                            toast("Aviso — ícone", d.erro || "Falha no upload, usando ícone anterior.");
                        }
                        _doSave();
                    })
                    .catch(function(){
                        toast("Aviso — ícone", "Não foi possível enviar o ícone; as demais configurações serão salvas.");
                        _doSave();
                    });
                };
                _reader.readAsArrayBuffer(favFile);
            } else {
                _doSave();
            }
        });
    });

    // Mostra spinner enquanto carrega
    _bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true" style="max-width:480px;min-height:200px;align-items:center;justify-content:center;display:flex"><div class="msub" style="text-align:center;padding:40px">Carregando configurações...</div></div>';
    document.body.appendChild(_bg);
    // Fix de transição (mesmo princípio dos modais Proibidos e Por período):
    // "on" só depois do reflow, senão o overlay aparece sem fade — aqui é
    // ainda mais perceptível porque é a PRIMEIRA coisa que o usuário vê
    // (o spinner "Carregando configurações...").
    void _bg.offsetWidth;
    _bg.classList.add("on");
    _bg.addEventListener("click", function(e){ if (e.target === _bg) _fechar(); });
};

const fixHead=()=>{
    const tbl=qs("table"); if(!tbl)return;
    const thead=tbl.querySelector("thead"); if(!thead)return;
    const sync=()=>{const sbw=tbl.offsetWidth-tbl.clientWidth;tbl.style.setProperty("--sbw",(sbw>0?sbw:0)+"px");thead.style.transform="translateX("+(-tbl.scrollLeft)+"px)";};
    tbl.addEventListener("scroll",sync,{passive:true}); window.addEventListener("resize",sync,{passive:true}); sync();
};
/**
 * Correção Sequencial Anti-Loop para #bDiaBrk
 * Gatilho: Mudança de clientWidth em div.top
 * Padrão: Formal | Pt-BR | Zero Flickering
 */
(() => {
    'use strict';
    const $ = (s) => document.querySelector(s);
    // GARANTIA (v3.8.7): o CSS já impede o estouro sozinho — .badges quebra
    // de linha quando falta espaço e o próprio total quebra por dentro em
    // último caso (ver .badges/#bDiaBrk em relatorio/estilo.css). Este bloco só tenta
    // manter tudo em UMA linha antes de deixar quebrar: oculta a hora,
    // encolhe o botão de vendedor e compacta os badges, nessa ordem.
    //
    // "Precisa de ajuste" = o total saiu da tela OU desceu para outra linha.
    const precisaAjuste = (el) => {
        if (!el || el.offsetParent === null) return false;
        const r = el.getBoundingClientRect();
        const larg = document.documentElement.clientWidth || window.innerWidth;
        if (r.right > larg + 0.5 || r.left < -0.5) return true;
        const primeiro = el.parentElement && el.parentElement.querySelector(".badge");
        if (primeiro && primeiro !== el) {
            const r0 = primeiro.getBoundingClientRect();
            if (r0.height > 0 && r.top > r0.top + 4) return true;      // desceu para a linha de baixo
            if (r0.height > 0 && r.height > r0.height * 1.5) return true; // quebrou o próprio texto
        }
        return false;
    };

    // Etapas, da mais leve para a mais forte. A cada verificação tudo é
    // desfeito e reaplicado SÓ até caber — as leituras de layout são
    // síncronas e o navegador só pinta no fim: sem piscada, sem vai-e-volta.
    const etapas = [
        () => { const bh = $("div.badge.badgeHora:not(.badgeGeradoMobile)"); if (bh) bh.style.display = "none"; },
        () => { const vb = $(".vendBtn"); if (vb) vb.style.maxWidth = "110px"; },
        () => { const vb = $(".vendBtn"); if (vb) vb.style.maxWidth = "85px"; },
        () => {
            const vb = $(".vendBtn"); if (vb) vb.style.maxWidth = "0";
            const icon = $("span.vendIcon"); if (icon) icon.style.transform = "translateX(4px)";
        },
        () => { const t = $("div.top"); if (t) t.classList.add("badgesCompactos"); }
    ];
    const restaurar = () => {
        const bh = $("div.badge.badgeHora:not(.badgeGeradoMobile)"); if (bh) bh.style.display = "";
        const vb = $(".vendBtn"); if (vb) vb.style.maxWidth = "";
        const icon = $("span.vendIcon"); if (icon) icon.style.transform = "";
        const t = $("div.top"); if (t) t.classList.remove("badgesCompactos");
    };

    let verificando = false;
    const executarVerificacao = () => {
        const alvo = $("#bDiaBrk");
        if (!alvo || verificando) return;
        verificando = true;
        try {
            medirSemTransicao([$("div.top")], () => {
                restaurar();
                for (const etapa of etapas) {
                    if (!precisaAjuste(alvo)) break;
                    etapa();
                }
            });
        } catch (_) { /* layout é cosmético — nunca derruba a página */ }
        finally { verificando = false; }
    };

    // Agenda UMA verificação por quadro, venha de onde vier o gatilho.
    let agendado = 0;
    const agendar = () => {
        if (agendado) return;
        agendado = requestAnimationFrame(() => { agendado = 0; executarVerificacao(); });
    };

    // Gatilhos: largura da barra, tamanho/conteúdo do próprio total (valores
    // que mudam depois), fontes web terminando de carregar (alargam o texto
    // depois do "load" — causa do estouro que sobrava na v3.8.6) e resize.
    const observador = new ResizeObserver(() => { if (!verificando) agendar(); });
    const mutacoes = new MutationObserver(agendar);
    const iniciar = () => {
        const topDiv = $("div.top");
        const alvo = $("#bDiaBrk");
        if (!topDiv) return;
        observador.disconnect();
        observador.observe(topDiv);
        mutacoes.disconnect();
        if (alvo) mutacoes.observe(alvo, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["style"] });
        executarVerificacao();
        try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendar).catch(() => {}); } catch (_) {}
        try { if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", agendar); } catch (_) {}
    };

    window.addEventListener("resize", agendar, { passive: true });

    // O <script> fica no fim do <body>: se tudo já estava em cache, o "load"
    // já passou — checa readyState antes de anexar o listener.
    if (document.readyState === "complete") {
        agendar();
    } else {
        window.addEventListener("load", agendar, { passive: true, once: true });
    }
    // Rede de segurança: algumas fontes/estilos chegam depois de tudo isso.
    setTimeout(agendar, 1500);

    // NÃO chama iniciar() aqui — renderTudo() ainda não rodou,
    // então div.top não existe no DOM e a chamada seria silenciosa.
    // Expõe a função para ser chamada logo abaixo, após o DOM estar pronto.
    window.__nc_iniciarResize = iniciar;
})();
