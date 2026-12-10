/* relatorio/script/96-auto-teste.js — Central de Relatórios FDB · script do relatório clássico: auto-teste no navegador.
   @version 1.0.0
     1.0.0 - 2026-12-10 - Trecho tirado do script único (divisão do gerador, fase 2, parte 2); o conteúdo é o mesmo de antes.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
// ── AUTO-TESTE no navegador (v3.1.0) ─────────────────────────────────────
// Junta o resultado do auto-teste do servidor (DADOS.autoteste, calculado na geração) com
// uma conferência do que ESTÁ NA TELA agora — que pode diferir do servidor depois das
// decisões do painel "Duplicatas" (linhas reconstituídas + totais ajustados à mão).
// Sem ação do usuário: avisa por caixa de mensagem (toast) só quando o conjunto de alertas
// muda, e mantém o botão "Auto-teste" para rever a lista a qualquer momento.
// Nunca pode derrubar o relatório: tudo em try/catch.
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
const LS_AUTOTESTE_VISTO = "__autoteste_visto__::";
const executarAutoTesteCliente = () => {
    const achados = [];
    const vendas = Array.isArray(DADOS.vendas) ? DADOS.vendas : [];
    const fmtR = n => "R$ " + Number(n || 0).toFixed(2).replace(".", ",");
    const tol = 0.005;
    const soma = vendas.reduce((a, v) => a + (Number(v && v.total) || 0), 0);
    const totais = DADOS.totais || {};
    if (Math.abs(Number(totais.total || 0) - soma) > tol) {
        achados.push({ nivel: "critico", codigo: "TOTAL_DIA_DIVERGE_NAVEGADOR",
            msg: "Na tela, o total do dia (" + fmtR(totais.total) + ") não bate com a soma das vendas listadas (" + fmtR(soma) + ")." });
    }
    const td = DADOS.totaisDia;
    if (td && td.ok) {
        const porTipo = Number(td.gerencial || 0) + Number(td.nfce || 0) + Number(td.nfe || 0);
        if (Math.abs(porTipo - soma) > tol) {
            achados.push({ nivel: "critico", codigo: "TOTAL_TIPO_DIVERGE_NAVEGADOR",
                msg: "Na tela, Gerencial + NFC-e + NF-e (" + fmtR(porTipo) + ") não bate com a soma das vendas (" + fmtR(soma) + ")." });
        }
    }
    const porVend = Array.isArray(DADOS.vendTotaisDia) ? DADOS.vendTotaisDia : [];
    const somaVend = porVend.reduce((a, x) => a + (Number(x && x.geral) || 0), 0);
    if (porVend.length && Math.abs(somaVend - soma) > tol) {
        achados.push({ nivel: "critico", codigo: "TOTAL_VENDEDOR_DIVERGE_NAVEGADOR",
            msg: "Na tela, a soma por vendedor (" + fmtR(somaVend) + ") não bate com a soma das vendas (" + fmtR(soma) + ")." });
    }
    const vistos = new Set(), repetidos = [];
    for (const v of vendas) {
        const chave = String(v && v.tipo) + "|" + String((v && v.numero) || "").replace(/^0+/, "") + "|" + String((v && v._dtKey) || "");
        if (vistos.has(chave)) repetidos.push(v.tipo + " " + v.numero); else vistos.add(chave);
    }
    if (repetidos.length) {
        achados.push({ nivel: "critico", codigo: "DOCUMENTO_REPETIDO_NAVEGADOR",
            msg: "Na tela, documento listado mais de uma vez: " + repetidos.slice(0, 5).join(", ") + "." });
    }
    return achados;
};
/* ==/BUSCA-COMUM== */

const abrirAutoTeste = (todos, verificacoes) => {
    if (document.getElementById("ovAuto")) return; // guarda contra abertura dupla
    const bg = document.createElement("div"); bg.className = "ov"; bg.id = "ovAuto"; bg.setAttribute("aria-hidden", "false");
    // fechar/escKey ANTES de qualquer uso; consultas escopadas em bg (o bg só entra no
    // documento depois de montado) — mesma ordem do painel de Duplicatas.
    const escKey = e => { if (e.key === "Escape") fechar(); };
    const fechar = () => { document.removeEventListener("keydown", escKey); _fecharOverlayAnimado(bg); };
    const cor = { critico: "var(--st-crit)", aviso: "var(--st-warn)", info: "var(--st-info)" };
    const rotulo = { critico: "crítico", aviso: "aviso", info: "informativo" };
    const ordem = { critico: 0, aviso: 1, info: 2 };
    const itens = todos.slice().sort((a, b) => (ordem[a.nivel] - ordem[b.nivel]));
    const linha = a => '<div style="padding:9px 10px;border-bottom:1px solid var(--line-soft);font-size:13px">'
        + '<span style="color:' + (cor[a.nivel] || cor.info) + '"><svg width="8" height="8" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:0;margin-right:5px"><circle cx="12" cy="12" r="10" fill="currentColor"/></svg>' + esc(rotulo[a.nivel] || a.nivel) + '</span> '
        + '<b>' + esc(a.codigo) + '</b> <span style="opacity:.55">(' + esc(a.origem) + ')</span>'
        + '<div style="margin-top:3px;opacity:.9">' + esc(a.msg) + '</div></div>';
    const corpo = itens.length === 0
        ? '<div style="padding:16px;opacity:.75;font-size:13px">Nenhum problema encontrado nesta geração.</div>'
        : itens.map(linha).join("");
    bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><div class="mhead"><div><div class="mtitle">Auto-teste</div>'
        + '<div class="msub">' + esc(verificacoes) + ' verificações no servidor + conferência da tela. Executado automaticamente a cada atualização.</div></div>'
        + '<div class="btn" id="autoFechar"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>Fechar</div></div>'
        + '<div class="mbody" style="max-height:60vh;overflow:auto;padding-top:0">' + corpo + '</div></div>';
    bg.querySelector("#autoFechar").addEventListener("click", fechar);
    bg.addEventListener("click", e => { if (e.target === bg) fechar(); });
    document.body.appendChild(bg);
    void bg.offsetWidth;
    bg.classList.add("on");
    document.addEventListener("keydown", escKey);
};

const iniciarAutoTeste = () => {
    const doServidor = (DADOS.autoteste && Array.isArray(DADOS.autoteste.achados)) ? DADOS.autoteste.achados : [];
    const verificacoes = (DADOS.autoteste && Number(DADOS.autoteste.verificacoes)) || 0;
    const doNavegador = executarAutoTesteCliente();
    const todos = doServidor.map(a => ({ nivel: a.nivel, codigo: a.codigo, msg: a.msg, origem: "servidor" }))
        .concat(doNavegador.map(a => ({ nivel: a.nivel, codigo: a.codigo, msg: a.msg, origem: "navegador" })));
    const alertas = todos.filter(a => a.nivel !== "info");
    const btn = document.getElementById("btnAutoteste");
    if (btn) {
        btn.addEventListener("click", () => abrirAutoTeste(todos, verificacoes));
        if (alertas.length) {
            btn.style.display = "";
            const temCritico = alertas.some(a => a.nivel === "critico");
            btn.style.color = temCritico ? "var(--st-crit)" : "var(--st-warn)";
            const badge = document.getElementById("badgeAutoteste");
            if (badge) badge.textContent = "(" + alertas.length + ")";
        }
    }
    // Aviso por caixa de mensagem só quando o conjunto de alertas MUDA (o relatório
    // recarrega a cada venda nova — repetir o toast a cada recarga seria ruído).
    let chaveVisto = LS_AUTOTESTE_VISTO + String(DADOS.data || "");
    const assinatura = alertas.map(a => a.codigo + ":" + a.msg).join("|");
    let anterior = null;
    try { anterior = localStorage.getItem(chaveVisto); } catch (e) { anterior = null; }
    if (!alertas.length) {
        try { localStorage.removeItem(chaveVisto); } catch (e) { /* sem storage: só perde a memória do aviso */ }
        return;
    }
    if (anterior === assinatura) return;
    try { localStorage.setItem(chaveVisto, assinatura); } catch (e) { /* idem */ }
    const crit = alertas.filter(a => a.nivel === "critico").length;
    const texto = alertas.length === 1
        ? (crit ? "Crítico: " : "") + alertas[0].msg
        : alertas.length + " alertas (" + crit + " crítico(s)) — abra o botão Auto-teste para ver";
    toast("Auto-teste", texto.length > 220 ? texto.slice(0, 217) + "..." : texto);
    // Problema visto SÓ no navegador não chega ao log do servidor sozinho: reporta uma vez.
    for (const a of doNavegador) {
        try {
            fetch("/api/log-error", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ msg: "AUTOTESTE(navegador) " + a.codigo + ": " + a.msg, src: String(location.pathname) }) }).catch(() => {});
        } catch (e) { /* relatório offline/sem fetch: sem log remoto */ }
    }
};
try { iniciarAutoTeste(); } catch (erroAutoTeste) { console.error("Auto-teste falhou (o relatório segue normal):", erroAutoTeste); }
// Regiões com rolagem recebem foco de teclado (WCAG 2.1.1); só quando de fato rolam.
(function () {
    var alvos = Array.prototype.slice.call(document.querySelectorAll("table, .btns, .mbody"));
    if (!alvos.length) return;
    function marcar() {
        alvos.forEach(function (e) {
            var rola = (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && /(auto|scroll)/.test(getComputedStyle(e).overflowY + getComputedStyle(e).overflowX);
            if (rola) { if (!e.hasAttribute("tabindex")) e.setAttribute("tabindex", "0"); }
            else if (e.getAttribute("tabindex") === "0") e.removeAttribute("tabindex");
        });
    }
    addEventListener("resize", marcar); setTimeout(marcar, 600); setInterval(marcar, 4000);
})();
