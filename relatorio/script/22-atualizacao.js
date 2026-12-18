/* relatorio/script/22-atualizacao.js — Central de Relatórios FDB · script do relatório clássico: editor da atualização automática (trecho comum com os painéis).
   @version 1.0.0
     1.0.0 - 2026-12-17 - Novo: liga ou desliga a procura, escolhe o intervalo (padrão: um dia), "Procurar agora" e "Instalar agora".
   Os arquivos de relatorio/script são juntados em ordem de nome. Histórico completo das versões: CHANGELOG.md no repositório.
   Este cabeçalho não vai para a página. */
/* ==BUSCA-COMUM== (trecho compartilhado com os painéis de tela única: o servidor o embute em /painel/<id>/; manter sem interpolação do template) */
// ── Atualização automática (v2.43.0): editor usado na janela de Configurações do clássico e na dos painéis ───────────────
// Fala com /api/atualizacao (só o computador do servidor). Quem monta a janela escolhe as classes dos campos e dos botões (classeInput, classeBotao).
const _ATU_ROTULOS_INTERVALO = { 1: "1 hora", 6: "6 horas", 12: "12 horas", 24: "1 dia (padrão)", 72: "3 dias", 168: "7 dias" };
const _atuDataBR = iso => {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "";
    const p = n => String(n).padStart(2, "0");
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " às " + p(d.getHours()) + ":" + p(d.getMinutes());
};
// Texto de situação a partir do que o servidor devolveu (função pura, sem DOM).
const _atuTextoStatus = dados => {
    const d = dados || {}, e = d.estado || {}, a = d.atual || {}, linhas = [];
    linhas.push("Versão instalada: servidor v" + (a.servidor || "?") + ", gerador v" + (a.gerador || "?") + ".");
    const quando = _atuDataBR(e.ultimaVerificacao);
    if (e.resultado === "erro" && e.erro) linhas.push("Falha na última procura" + (quando ? " (" + quando + ")" : "") + ": " + e.erro);
    else if (e.encontrado) linhas.push("Há uma versão nova" + (e.encontrado.servidor ? " (servidor v" + e.encontrado.servidor + ", gerador v" + (e.encontrado.gerador || "?") + ")" : "") + (e.encontrado.mensagem ? ": " + e.encontrado.mensagem : "") + ".");
    else if (quando) linhas.push("Última procura: " + quando + " — o sistema está na versão mais recente.");
    else linhas.push("Ainda não houve nenhuma procura.");
    if (e.ultimaInstalacao) linhas.push("Última instalação: " + _atuDataBR(e.ultimaInstalacao) + ".");
    if (d.desenvolvimento) linhas.push("Esta pasta é uma cópia de desenvolvimento (git): a instalação automática fica desligada; use o git para atualizar.");
    return linhas;
};
const _atuEditor = (raiz, op) => {
    op = op || {};
    const cInp = op.classeInput || "input", cBtn = op.classeBotao || "btn";
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    raiz.innerHTML = "";
    raiz.classList.add("atuEd");
    raiz.appendChild(el("div", "atuIntro", "O sistema procura, no GitHub, uma versão nova e, ao encontrá-la, substitui os arquivos desta pasta e reinicia automaticamente (cerca de 10 segundos). As configurações, os registros, os ícones e a chave do PIN nunca são alterados, e uma cópia dos arquivos trocados fica na pasta \"atualizacao\"."));
    const linhaCheck = (rotulo) => { const l = el("label", "atuLinha"); const c = el("input"); c.type = "checkbox"; l.appendChild(c); l.appendChild(el("span", null, rotulo)); return { l, c }; };
    const ativa = linhaCheck("Procurar atualizações automaticamente");
    const campo = el("label", "atuCampo"); campo.appendChild(el("span", "atuRot", "Procurar a cada"));
    const sel = el("select", cInp); sel.setAttribute("aria-label", "Intervalo da procura de atualizações");
    campo.appendChild(sel);
    const auto = linhaCheck("Instalar automaticamente, sem perguntar (o servidor reinicia em seguida)");
    const status = el("div", "atuStatus"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const msg = el("div", "atuMsg"); msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite");
    const barra = el("div", "atuBotoes");
    const ico = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>';
    const bProc = el("button", cBtn + " atuProcurar"); bProc.type = "button"; bProc.innerHTML = ico + "Procurar agora";
    const bInst = el("button", cBtn + " atuInstalar"); bInst.type = "button"; bInst.textContent = "Instalar agora"; bInst.style.display = "none";
    barra.appendChild(bProc); barra.appendChild(bInst);
    [ativa.l, campo, auto.l, status, barra, msg].forEach(x => raiz.appendChild(x));
    let atual = null, ocupado = false;
    const chamar = (metodo, sub, corpo) => fetch("/api/atualizacao" + sub, { method: metodo, cache: "no-store", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: metodo === "POST" ? JSON.stringify(corpo || {}) : undefined })
        .then(r => r.json().catch(() => ({ ok: false, erro: "Resposta inesperada do servidor." })).then(j => { if (!r.ok && !j.erro) j.erro = "O servidor respondeu " + r.status + "."; return j; }));
    const desenhar = dados => {
        atual = dados;
        const c = dados.config || {};
        ativa.c.checked = c.ativa !== false;
        sel.innerHTML = "";
        (dados.intervalos || [24]).forEach(h => { const o = el("option", null, _ATU_ROTULOS_INTERVALO[h] || (h + " horas")); o.value = String(h); sel.appendChild(o); });
        sel.value = String(c.intervaloHoras || 24);
        auto.c.checked = c.automatica !== false && !dados.desenvolvimento;
        sel.disabled = !ativa.c.checked; auto.c.disabled = !ativa.c.checked || !!dados.desenvolvimento;
        status.textContent = ""; _atuTextoStatus(dados).forEach(t => status.appendChild(el("div", null, t)));
        bInst.style.display = (dados.estado && dados.estado.encontrado && !dados.desenvolvimento) ? "" : "none";
        bProc.disabled = bInst.disabled = ocupado;
    };
    const avisar = (txt, erro) => { msg.textContent = txt || ""; msg.classList.toggle("atuErro", !!erro); };
    const salvar = () => {
        const corpo = { ativa: ativa.c.checked, intervaloHoras: Number(sel.value), automatica: auto.c.checked };
        chamar("POST", "/config", corpo).then(j => { if (j.ok) { desenhar(j); avisar("Salvo."); } else avisar(j.erro || "Não foi possível salvar.", true); }, () => avisar("Sem conexão com o servidor.", true));
    };
    [ativa.c, sel, auto.c].forEach(c => c.addEventListener("change", salvar));
    const executar = (sub, rotuloOcupado) => {
        if (ocupado) return;
        ocupado = true; bProc.disabled = bInst.disabled = true; avisar(rotuloOcupado);
        chamar("POST", sub, {}).then(j => {
            ocupado = false;
            if (!j.ok && j.erro) { avisar(j.erro, true); if (atual) desenhar(atual); return; }
            desenhar(j);
            if (j.resultado === "atualizado") avisar("Atualização instalada. O servidor reinicia em instantes e esta tela recarrega automaticamente.");
            else if (j.resultado === "disponivel") avisar("Há uma versão nova. Use \"Instalar agora\" para instalar.");
            else if (j.resultado === "em-dia") avisar("O sistema já está na versão mais recente.");
            else if (j.resultado === "erro") avisar(j.mensagem || "Falha ao procurar a atualização.", true);
            else avisar(j.mensagem || "");
        }, () => { ocupado = false; avisar("Sem conexão com o servidor.", true); if (atual) desenhar(atual); });
    };
    bProc.addEventListener("click", () => executar("/verificar", auto.c.checked && ativa.c.checked ? "Procurando e, se houver versão nova, instalando…" : "Procurando…"));
    bInst.addEventListener("click", () => executar("/instalar", "Instalando…"));
    avisar("Carregando…");
    chamar("GET", "").then(j => { if (j.ok) { desenhar(j); avisar(""); } else avisar(j.erro || "Não foi possível ler a situação da atualização.", true); }, () => avisar("Sem conexão com o servidor.", true));
    return { recarregar: () => chamar("GET", "").then(j => { if (j.ok) desenhar(j); }) };
};
/* ==/BUSCA-COMUM== */
