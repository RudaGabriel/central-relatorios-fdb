/* relatorio/script/90-qr-code.js — Central de Relatórios FDB · script do relatório clássico: qR code para abrir no celular.
   @version 1.1.0
     1.1.0 - 2026-12-16 - Fora da loja, sem Tailscale: os passos numerados ficam alinhados à esquerda.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── QR code para abrir no celular (v3.21.0) ────────────────────────────────
// Imagem e endereço vêm do servidor (/qr.svg e /api/qr): sempre o IP desta máquina na
// rede, nunca "localhost" (que no celular apontaria para o próprio celular).
var __abrirModalQr = function() {
    if (document.getElementById("ovQr")) return;
    var _bg = document.createElement("div");
    _bg.className = "ov sheet"; _bg.id = "ovQr"; _bg.setAttribute("aria-hidden", "false");
    _bg.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-label="Abrir no celular" style="max-width:400px">' +
          '<div class="mhead"><div><div class="mtitle">Abrir no celular</div>' +
          '<div class="msub">Aponte a câmera do celular para o código.</div></div>' +
          '<button class="btn" id="qrFechar" type="button"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</button></div>' +
          '<div class="mbody" style="gap:12px;padding:16px 18px 20px">' +
            // v3.23.0: "Fora da loja" = endereço do Tailscale (rede privada; funciona no 4G/outro Wi-Fi).
            '<div class="tmPerfOps qrAbas" role="tablist" aria-label="Onde o celular está">' +
              '<button type="button" class="tmPerfOp qrAba" role="tab" data-aba="loja" aria-checked="true">Na loja (Wi-Fi)</button>' +
              '<button type="button" class="tmPerfOp qrAba" role="tab" data-aba="fora" aria-checked="false">Fora da loja</button>' +
            '</div>' +
            '<div class="qrCaixa"><img id="qrImg" alt="QR code do endereço do relatório" src="/qr.svg?t=' + Date.now() + '"></div>' +
            '<div class="qrUrl" id="qrUrl">…</div>' +
            '<div class="qrCampos" id="qrCampos" style="display:none">' +
              '<div class="qrCampo" id="qrCampoDom" role="button" tabindex="0" aria-pressed="true" data-qr="1">' +
                '<div class="qrCampoTxt"><div class="qrRot">Nome do Tailscale (fixo)</div><div class="qrEnd" id="qrDom"></div></div>' +
                '<button class="btn qrCop" id="qrCopDom" type="button" aria-label="Copiar o nome" data-tip="Copiar o nome"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>' +
              '<div class="qrCampo" id="qrCampoIp" role="button" tabindex="0" aria-pressed="false" data-qr="ip">' +
                '<div class="qrCampoTxt"><div class="qrRot">IP do Tailscale</div><div class="qrEnd" id="qrIp"></div></div>' +
                '<button class="btn qrCop" id="qrCopIp" type="button" aria-label="Copiar o IP" data-tip="Copiar o IP"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>' +
            '</div>' +
            '<button class="btn" id="qrCopiar" type="button" style="width:100%;justify-content:center;min-height:42px"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copiar endereço</button>' +
            '<div class="qrDica" id="qrDica">O celular precisa estar no <b>mesmo Wi-Fi</b> desta máquina. Também é possível digitar o endereço no navegador do celular.</div>' +
          '</div>' +
        '</div>';
    document.body.appendChild(_bg);
    void _bg.offsetWidth;
    _bg.classList.add("on");
    function _escQr(e) { if (e.key === "Escape") _fechar(); }
    var _fechar = function() { document.removeEventListener("keydown", _escQr); _fecharOverlayAnimado(_bg); };
    document.getElementById("qrFechar").addEventListener("click", _fechar);
    _bg.addEventListener("click", function(e) { if (e.target === _bg) _fechar(); });
    document.addEventListener("keydown", _escQr);
    var _img = document.getElementById("qrImg");
    // v3.31.0: a falha esconde só a imagem (antes trocava o conteúdo da caixa e o QR da
    // outra aba não voltava mais).
    _img.addEventListener("error", function() {
        var cx = _img.parentNode; if (!cx) return;
        _img.style.display = "none";
        var m = cx.querySelector(".qrErro");
        if (!m) { m = document.createElement("div"); m.className = "qrDica qrErro"; m.style.padding = "90px 10px"; m.textContent = "Não foi possível gerar o QR code. Verifique se o servidor está em execução."; cx.appendChild(m); }
        m.style.display = "";
    });
    _img.addEventListener("load", function() {
        _img.style.display = "";
        var m = _img.parentNode && _img.parentNode.querySelector(".qrErro"); if (m) m.style.display = "none";
    });
    var _qrDados = { url: location.origin + "/", externo: null, externoNome: null, externoIP: null };
    var _DICA_LOJA = 'O celular precisa estar no <b>mesmo Wi-Fi</b> desta máquina. Também é possível digitar o endereço no navegador do celular.';
    var _DICA_FORA = 'Funciona em qualquer lugar (4G, outro Wi-Fi) com o app <b>Tailscale</b> ligado no celular, na <b>mesma conta</b> desta máquina. Rede privada e criptografada — somente os seus aparelhos têm acesso.';
    var _DICA_SEM_TS = '<b>Para acessar fora da loja:</b><br>1. Instale o <b>Tailscale</b> nesta máquina (tailscale.com/download) e entre com uma conta.<br>2. Instale o app <b>Tailscale</b> no celular e entre com a <b>mesma conta</b>.<br>3. Abra esta janela novamente: será exibido o QR code para acesso de qualquer lugar.<br>Gratuito, criptografado e sem necessidade de abrir portas no roteador.';
    var _abaQr = "loja", _qrSel = "1";
    var _mostrarAba = function(aba) {
        _abaQr = aba;
        _bg.querySelectorAll(".qrAba").forEach(function(b) { b.setAttribute("aria-checked", b.getAttribute("data-aba") === aba ? "true" : "false"); });
        var u = document.getElementById("qrUrl"), d = document.getElementById("qrDica"), cx = _img.parentNode, cp = document.getElementById("qrCopiar");
        var fora = aba === "fora", end = fora ? _qrDados.externo : _qrDados.url;
        if (cx) cx.style.display = end ? "" : "none";
        // v3.31.0: fora da loja, dois campos (domínio e IP), cada um com o seu "copiar".
        var dom = fora && _qrDados.externoNome ? _qrDados.externo : "";
        var ip = fora ? (_qrDados.externoIP || (_qrDados.externoNome ? "" : _qrDados.externo) || "") : "";
        var campos = document.getElementById("qrCampos");
        var usaCampos = fora && !!(dom || ip);
        if (campos) campos.style.display = usaCampos ? "" : "none";
        var cDom = document.getElementById("qrCampoDom"), cIp = document.getElementById("qrCampoIp");
        if (cDom) cDom.style.display = dom ? "" : "none";
        if (cIp) cIp.style.display = ip ? "" : "none";
        var tDom = document.getElementById("qrDom"), tIp = document.getElementById("qrIp");
        if (tDom) tDom.textContent = dom; if (tIp) tIp.textContent = ip;
        if (u) { u.style.display = (end && !usaCampos) ? "" : "none"; u.textContent = end || ""; }
        if (cp) cp.style.display = (end && !usaCampos) ? "" : "none";
        // Fora da loja: o QR é do cartão selecionado (nome, por padrão; sem nome, o IP).
        if (fora && usaCampos) { if (!dom) _qrSel = "ip"; else if (!ip) _qrSel = "1"; }
        if (cDom) cDom.setAttribute("aria-pressed", fora && _qrSel === "1" ? "true" : "false");
        if (cIp) cIp.setAttribute("aria-pressed", fora && _qrSel === "ip" ? "true" : "false");
        if (end) _img.src = "/qr.svg?" + (fora ? "externo=" + (usaCampos ? _qrSel : "1") + "&" : "") + "t=" + Date.now();
        if (d) d.classList.toggle("qrPassos", !!(fora && !end));   // instruções numeradas ficam alinhadas à esquerda
        if (d) d.innerHTML = fora
            ? (end ? _DICA_FORA + (_qrDados.externoNome
                ? '<br><br>Toque num dos endereços para trocar o QR code. O <b>nome</b> é fixo (não muda); o <b>IP</b> também funciona.'
                : '<br><br>Dica: ative o <b>MagicDNS</b> no painel do Tailscale para ter um nome fixo no lugar do IP.') : _DICA_SEM_TS)
            : _DICA_LOJA;
    };
    _bg.querySelectorAll(".qrAba").forEach(function(b) { b.addEventListener("click", function() { _mostrarAba(b.getAttribute("data-aba")); }); });
    _fetchJSON("/api/qr", {cache: "no-store"}).then(function(r) {
        if (r && r.url) _qrDados.url = r.url;
        _qrDados.externo = (r && r.externo) ? String(r.externo) : null;
        _qrDados.externoNome = (r && r.externoNome) ? String(r.externoNome) : null;
        _qrDados.externoIP = (r && r.externoIP) ? String(r.externoIP) : null;
        var u = document.getElementById("qrUrl"); if (u && _abaQr === "loja") u.textContent = _qrDados.url;
    }).catch(function() { var u = document.getElementById("qrUrl"); if (u) u.textContent = location.origin + "/"; });
    document.getElementById("qrCopiar").addEventListener("click", function() {
        var u = document.getElementById("qrUrl"); if (!u || !u.textContent) return;
        copiarTexto(u.textContent); toast("Copiado", "Endereço do relatório: " + u.textContent);
    });
    [["qrCopDom", "qrDom", "Nome do Tailscale"], ["qrCopIp", "qrIp", "IP do Tailscale"]].forEach(function(c) {
        var b = document.getElementById(c[0]); if (!b) return;
        b.addEventListener("click", function(ev) {
            ev.stopPropagation(); // copiar não troca o QR
            var t = document.getElementById(c[1]); if (!t || !t.textContent) return;
            copiarTexto(t.textContent); toast("Copiado", c[2] + ": " + t.textContent);
        });
    });
    // Clicar (ou Enter/Espaço) no cartão troca o QR code para aquele endereço.
    _bg.querySelectorAll(".qrCampo").forEach(function(c) {
        var escolher = function() { _qrSel = c.getAttribute("data-qr") === "ip" ? "ip" : "1"; _mostrarAba("fora"); };
        c.addEventListener("click", escolher);
        c.addEventListener("keydown", function(ev) { if (ev.target === c && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); escolher(); } });
    });
};

