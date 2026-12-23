/* relatorio/script/23-pin.js — Central de Relatórios FDB · script do relatório clássico: editor do PIN de acesso (trecho comum com os painéis).
   @version 1.0.0
     1.0.0 - 2026-12-23 - Novo: definir, trocar ou remover o PIN e escolher onde ele é pedido; só no computador do servidor.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── PIN de acesso (v2.45.0): editor da janela de Configurações do clássico e da dos painéis ───────────────
// Só o computador do servidor usa /api/pin. O servidor nunca devolve o PIN: o campo começa sempre vazio.
const _pinEditor = (raiz, op) => {
    op = op || {};
    const cInp = op.classeInput || "input", cBtn = op.classeBotao || "btn";
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    raiz.innerHTML = "";
    raiz.classList.add("atuEd");
    raiz.appendChild(el("div", "atuIntro", "Com um PIN, cada aparelho precisa digitá-lo uma vez para abrir os relatórios. Este computador, que transmite para a rede, nunca pede o PIN e é o único que pode alterá-lo. Trocar o PIN faz todos os aparelhos digitarem o novo."));
    const status = el("div", "atuStatus"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const campo = (rotulo, ctl) => { const l = el("label", "atuCampo"); l.appendChild(el("span", "atuRot", rotulo)); l.appendChild(ctl); return l; };
    const pin = el("input", cInp); pin.type = "password"; pin.inputMode = "numeric"; pin.maxLength = 12; pin.autocomplete = "new-password"; pin.placeholder = "4 a 12 dígitos"; pin.value = ""; pin.setAttribute("aria-label", "Novo PIN de acesso");
    const sel = el("select", cInp); sel.setAttribute("aria-label", "Onde pedir o PIN");
    [["fora", "Só no acesso de fora (Tailscale ou internet)"], ["todos", "Em todos os aparelhos da rede"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; sel.appendChild(o); });
    const barra = el("div", "atuBotoes");
    const bSalvar = el("button", cBtn, "Salvar PIN"); bSalvar.type = "button";
    const bRemover = el("button", cBtn, "Remover PIN"); bRemover.type = "button"; bRemover.style.display = "none";
    barra.appendChild(bSalvar); barra.appendChild(bRemover);
    const msg = el("div", "atuMsg"); msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite");
    [status, campo("Novo PIN", pin), campo("Pedir o PIN", sel), barra, msg].forEach(x => raiz.appendChild(x));
    let definido = false, ocupado = false;
    const avisar = (txt, erro) => { msg.textContent = txt || ""; msg.classList.toggle("atuErro", !!erro); };
    const desenhar = d => {
        definido = !!d.definido;
        sel.value = definido && d.escopo !== "fora" ? "todos" : "fora";   // sem PIN, sugere só o acesso de fora
        status.textContent = definido ? (d.valido === false ? "PIN inválido no config.json: o acesso pela rede está bloqueado. Defina um novo." : "PIN ligado.") : "Sem PIN.";
        bRemover.style.display = definido ? "" : "none";
    };
    const chamar = corpo => fetch("/api/pin", { method: corpo ? "POST" : "GET", cache: "no-store", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined })
        .then(r => r.json().catch(() => ({ ok: false, erro: "Resposta inesperada do servidor." })));
    const enviar = (corpo, feito) => {
        if (ocupado) return;
        ocupado = true; bSalvar.disabled = bRemover.disabled = true; avisar("Salvando…");
        chamar(corpo).then(j => { if (j.ok) { pin.value = ""; desenhar(j); avisar(feito); } else avisar(j.erro || "Não foi possível salvar.", true); }, () => avisar("Sem conexão com o servidor.", true))
            .then(() => { ocupado = false; bSalvar.disabled = bRemover.disabled = false; });
    };
    bSalvar.addEventListener("click", () => {
        const v = pin.value.trim();
        if (v && !/^\d{4,12}$/.test(v)) { avisar("Use de 4 a 12 dígitos.", true); pin.focus(); return; }
        if (!v && !definido) { avisar("Digite o PIN.", true); pin.focus(); return; }
        enviar(v ? { pin: v, escopo: sel.value } : { escopo: sel.value }, "Salvo.");
    });
    bRemover.addEventListener("click", () => { if (window.confirm("Remover o PIN? Os aparelhos da rede passam a abrir sem PIN.")) enviar({ remover: true }, "PIN removido."); });
    chamar(null).then(j => { if (j.ok) desenhar(j); else raiz.style.display = "none"; }, () => avisar("Sem conexão com o servidor.", true));
};
/* ==/BUSCA-COMUM== */
