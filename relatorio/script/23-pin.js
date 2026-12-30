/* relatorio/script/23-pin.js — Central de Relatórios FDB · script do relatório clássico: editor do PIN de acesso (trecho comum com os painéis).
   @version 1.1.0
     1.1.0 - 2026-12-30 - PIN de administrador (definir, trocar e remover) e botões para entrar ou sair do modo administrador.
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── PIN de acesso (v2.45.0): editor da janela de Configurações do clássico e da dos painéis ───────────────
// Só o computador do servidor e o administrador usam /api/pin. O servidor nunca devolve o PIN: o campo começa sempre vazio.
const _pinEditor = (raiz, op) => {
    op = op || {};
    const cInp = op.classeInput || "input", cBtn = op.classeBotao || "btn";
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    raiz.innerHTML = "";
    raiz.classList.add("atuEd");
    raiz.appendChild(el("div", "atuIntro", "Com um PIN, cada aparelho precisa digitá-lo uma vez para abrir os relatórios. O computador que transmite para a rede nunca pede o PIN. Os PINs são alterados nele ou em um aparelho que tenha entrado com o PIN de administrador. Trocar um PIN faz os aparelhos digitarem o novo."));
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
    const statusAdm = el("div", "atuStatus");
    const pinAdm = el("input", cInp); pinAdm.type = "password"; pinAdm.inputMode = "numeric"; pinAdm.maxLength = 12; pinAdm.autocomplete = "new-password"; pinAdm.placeholder = "6 a 12 dígitos"; pinAdm.setAttribute("aria-label", "Novo PIN de administrador");
    const barraAdm = el("div", "atuBotoes");
    const bSalvarAdm = el("button", cBtn, "Salvar PIN de administrador"); bSalvarAdm.type = "button";
    const bRemoverAdm = el("button", cBtn, "Remover PIN de administrador"); bRemoverAdm.type = "button"; bRemoverAdm.style.display = "none";
    barraAdm.appendChild(bSalvarAdm); barraAdm.appendChild(bRemoverAdm);
    const introAdm = el("div", "atuIntro", "PIN de administrador: o aparelho que entrar com ele pode fazer tudo o que o computador do servidor faz (configurações, banco de dados, atualização e os próprios PINs).");
    [status, campo("Novo PIN", pin), campo("Pedir o PIN", sel), barra, introAdm, statusAdm, campo("Novo PIN de administrador", pinAdm), barraAdm, msg].forEach(x => raiz.appendChild(x));
    const botoes = [bSalvar, bRemover, bSalvarAdm, bRemoverAdm];
    let definido = false, ocupado = false;
    const avisar = (txt, erro) => { msg.textContent = txt || ""; msg.classList.toggle("atuErro", !!erro); };
    const desenhar = d => {
        definido = !!d.definido;
        sel.value = definido && d.escopo !== "fora" ? "todos" : "fora";   // sem PIN, sugere só o acesso de fora
        status.textContent = definido ? (d.valido === false ? "PIN inválido no config.json: o acesso pela rede está bloqueado. Defina um novo." : "PIN ligado.") : "Sem PIN.";
        bRemover.style.display = definido ? "" : "none";
        const a = d.admin || {};
        statusAdm.textContent = a.definido ? (a.valido === false ? "PIN de administrador inválido no config.json: defina um novo." : "PIN de administrador ligado.") : "Sem PIN de administrador.";
        bRemoverAdm.style.display = a.definido ? "" : "none";
    };
    const chamar = corpo => fetch("/api/pin", { method: corpo ? "POST" : "GET", cache: "no-store", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined })
        .then(r => r.json().catch(() => ({ ok: false, erro: "Resposta inesperada do servidor." })));
    const enviar = (corpo, feito) => {
        if (ocupado) return;
        ocupado = true; botoes.forEach(b => { b.disabled = true; }); avisar("Salvando…");
        chamar(corpo).then(j => { if (j.ok) { pin.value = ""; pinAdm.value = ""; desenhar(j); avisar(feito); } else avisar(j.erro || "Não foi possível salvar.", true); }, () => avisar("Sem conexão com o servidor.", true))
            .then(() => { ocupado = false; botoes.forEach(b => { b.disabled = false; }); });
    };
    bSalvar.addEventListener("click", () => {
        const v = pin.value.trim();
        if (v && !/^\d{4,12}$/.test(v)) { avisar("Use de 4 a 12 dígitos.", true); pin.focus(); return; }
        if (!v && !definido) { avisar("Digite o PIN.", true); pin.focus(); return; }
        enviar(v ? { pin: v, escopo: sel.value } : { escopo: sel.value }, "Salvo.");
    });
    bRemover.addEventListener("click", () => { if (window.confirm("Remover o PIN? Os aparelhos da rede passam a abrir sem PIN.")) enviar({ remover: true }, "PIN removido."); });
    bSalvarAdm.addEventListener("click", () => {
        const v = pinAdm.value.trim();
        if (!/^\d{6,12}$/.test(v)) { avisar("O PIN de administrador usa de 6 a 12 dígitos.", true); pinAdm.focus(); return; }
        enviar({ pinAdmin: v }, "PIN de administrador salvo.");
    });
    bRemoverAdm.addEventListener("click", () => { if (window.confirm("Remover o PIN de administrador? Os aparelhos que entraram com ele voltam ao acesso comum.")) enviar({ removerAdmin: true }, "PIN de administrador removido."); });
    chamar(null).then(j => { if (j.ok) desenhar(j); else raiz.style.display = "none"; }, () => avisar("Sem conexão com o servidor.", true));
};
// Nos aparelhos da rede: "Entrar como administrador" ou "Sair do modo administrador" (dados em window.__APARELHO__).
const _temAcessoAdmin = () => { const a = window.__APARELHO__; return !!(a && (a.admin || (a.temAdmin && !a.servidor))); };
const _pinAcessoAdmin = (raiz, op) => {
    if (!raiz || !_temAcessoAdmin()) return;
    const admin = !!window.__APARELHO__.admin;
    const barra = document.createElement("div"); barra.className = "atuBotoes";
    const b = document.createElement("button"); b.type = "button"; b.className = (op && op.classeBotao) || "btn";
    b.textContent = admin ? "Sair do modo administrador" : "Entrar como administrador";
    b.addEventListener("click", () => {
        if (!admin) { location.href = "/entrar?admin=1&volta=" + encodeURIComponent(location.pathname + location.search); return; }
        b.disabled = true;
        fetch("/sair-admin", { method: "POST", cache: "no-store", credentials: "same-origin" })
            .then(r => { if (!r.ok) throw new Error(); location.reload(); })
            .catch(() => { b.disabled = false; b.textContent = "Sem conexão. Tentar novamente"; });
    });
    barra.appendChild(b); raiz.innerHTML = ""; raiz.appendChild(barra);
};
/* ==/BUSCA-COMUM== */
