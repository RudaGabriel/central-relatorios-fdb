/* paineis/painel.js — Central de Relatórios FDB · conteúdo comum dos painéis de tela única.
 * @version 1.18.0
 *   1.18.0 - 2026-12-30 - Configurações: seção "Administrador" nos aparelhos da rede.
 * Histórico completo das versões: CHANGELOG.md no repositório.
 * Usa o motor (ENG) para os dados reais e o ao vivo. Cada tema só posiciona e estiliza os blocos
 * (ids): #kpis, #tipos, #pagtos, #caixas, #horas, #produtos, #conv, #vends, #cab, #feed, #rod,
 * #filtros, os botões [data-aba] e os botões #btnTema, #btnAtualizar (criado aqui) e #btnCfg. */
(function(){
  "use strict";
  const cfg = window.PAINEL_CFG || {};
  const COR = Object.assign({"Gerencial": "#f59e0b", "NFC-e": "#3b82f6", "NF-e": "#8b5cf6", "Recebimento": "#14b8a6"}, cfg.cores || {});
  const SIG = {"Gerencial": "GER", "NFC-e": "NFC-e", "NF-e": "NF-e", "Recebimento": "REC"};
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const ext = {pg: null, cx: null}; let ignora = null;          // filtros extras (forma de pagamento e caixa)
  const ord = {k: "hora", d: -1};                               // ordenação da tabela
  const E = () => window.ENG;
  // Descontos acima do permitido (v1.11.0): a análise e o editor vêm do código compartilhado com o clássico
  // (window.BUSCA.descontos). Servidor antigo, sem ele: nada aparece e o restante segue igual.
  const en0 = () => window.ENG;
  const DG = () => (window.BUSCA && window.BUSCA.descontos) || null;
  const PIN = () => (window.BUSCA && window.BUSCA.pin) || null;   // editor do PIN de acesso (servidor 2.45.0 ou mais novo)
  const ATU = () => (window.BUSCA && window.BUSCA.atualizacao) || null;   // editor da atualização automática (servidor 2.43.0 ou mais novo)
  const dgContar = () => { const D = DG(); try { return D && D.ativo() ? D.contar() : 0; } catch (e) { return 0; } };
  const dgAn = x => { const D = DG(); try { return D && x && x.raw ? D.analisar(x.raw) : null; } catch (e) { return null; } };
  // Ícones SVG (traço, no padrão do projeto) — nada de emojis ou símbolos de texto na tela (regra do projeto).
  const ICO = p => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICO_BAIXO = ICO('<path d="m6 9 6 6 6-6"/>'), ICO_CIMA = ICO('<path d="m18 15-6-6-6 6"/>');
  const ICO_SOMA = ICO('<path d="M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2"/>');
  const num = v => Number(v || 0).toLocaleString("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const int = v => Math.round(Number(v) || 0).toLocaleString("pt-BR");
  const pct = (a, b) => b ? (a / b * 100) : 0;
  const pctTxt = p => (Math.round(p * 10) / 10).toLocaleString("pt-BR", {minimumFractionDigits: 1, maximumFractionDigits: 1}) + "%";
  const qtd = q => (Math.round(Number(q) * 1000) / 1000).toLocaleString("pt-BR");
  // v1.2.0: linhas de desconto/acréscimo (i.aj, marcadas pelo motor) não são produto: ficam fora das contagens.
  const prods = x => x.itens.filter(i => !i.aj);
  const qProd = x => prods(x).reduce((s, i) => s + (Number(i.q) || 0), 0);
  // Percentual do desconto como no relatório clássico: inteiro a partir de 1%, uma casa abaixo disso.
  const pctDesc = p => p >= 1 ? String(Number.isInteger(Math.round(p * 100) / 100) || Number.isInteger(Math.round(p * 10) / 10) ? Math.round(p * 100) / 100 : Math.round(p * 10) / 10).replace(".", ",") : (Math.round(p * 10) / 10 > 0 ? String(Math.round(p * 10) / 10).replace(".", ",") : "<0,1");
  // Abaixo de 0,1% o selo mostra só "<0,1%" (o sinal de menos junto do "<" confundia).
  const selo = p => (p < 0.05 ? "" : "−") + pctDesc(p) + "%";
  const descTxt = d => d.pct != null ? "Desconto de " + pctDesc(d.pct) + "% (−" + E().fmt(d.valor) + ")" : "Venda com desconto (valor não registrado no banco)";

  // ── Formas de pagamento (nomes padronizados) ────────────────────────────────
  const NOMES = {PIX: "Pix", DINHEIRO: "Dinheiro", CREDITO: "Crédito", DEBITO: "Débito", BOLETO: "Boleto", CHEQUE: "Cheque", PRAZO: "A prazo", CREDIARIO: "Crediário", VALE: "Vale"};
  function nomeForma(k){
    const n = E().norm(k).toUpperCase().replace(/^\d+\s*/, "").replace(/\s+/g, " ").trim();
    for (const c of Object.keys(NOMES)) if (n.includes(c)) return NOMES[c];
    const t = String(k || "").replace(/^\d+\s*/, "").trim().toLowerCase();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Outros";
  }
  function formasDe(x){
    const out = new Map(), fv = x.fv || {};
    Object.keys(fv).forEach(k => { const v = Number(fv[k]) || 0, n = nomeForma(k); out.set(n, (out.get(n) || 0) + v); });
    if (!out.size) { const ps = String(x.pg || "").split(/[,/+;]| e /).map(s => s.trim()).filter(Boolean);
      if (ps.length === 1) out.set(nomeForma(ps[0]), x.tot); else if (ps.length) ps.forEach(p => out.set(nomeForma(p), null)); else out.set("Não informado", x.tot); }
    return Array.from(out, ([k, v]) => ({k, v}));
  }
  // Relatório com mais de um dia (período): a lista mostra a data junto da hora.
  const variosDias = () => { const d = E().dados && E().dados.vendas; if (!d || d._dias === undefined) { if (!d) return false; d._dias = new Set(d.map(v => v._dtKey || "")).size > 1; } return d._dias; };
  const diaMes = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.slice(8) + "/" + iso.slice(5, 7) : "";
  const vendaMin = x => { const p = String(x.seg || x.h).split(":").map(Number); return (p[0] || 0) * 60 + (p[1] || 0); };

  // ── Lista com os filtros atuais (opcionalmente ignorando um filtro extra) ───
  function lista(semFiltro){ ignora = semFiltro || null; try { return E().filtradas(); } finally { ignora = null; } }

  // ── Esqueletos (montados uma vez, antes do primeiro desenho) ────────────────
  const COLS = [["hora", "Hora"], ["tipo", "Tipo"], ["numero", "Nº"], ["caixa", "Cx"], ["vendedor", "Vendedor"], ["cliente", "Cliente / natureza"], ["itens", "Itens"], ["desc", "Desc."], ["pag", "Pagamento"], ["total", "Total"]];
  function esqueletos(){
    const k = $("#kpis");
    if (k) k.innerHTML = [
      ["Total vendido", '<b data-n="total"></b>', '<span data-n="qt"></span>'],
      ["Ticket médio", '<b data-n="ticket"></b>', '<span id="k-tk2"></span>'],
      ["Itens vendidos", '<b id="k-it"></b>', '<span id="k-it2"></span>'],
      ["Maior venda", '<b id="k-mx"></b>', '<span id="k-mx2"></span>'],
      ["Média por hora", '<b id="k-hr"></b>', '<span id="k-hr2"></span>'],
      ["Última venda", '<b id="k-ul"></b>', '<span id="k-ul2"></span>'],
      ["Documento fiscal", '<b id="k-fi"></b>', '<span id="k-fi2"></span>']
    ].map(([t, b, s], i) => `<div class="kp kp${i + 1}"><small>${t}</small>${b}${s}</div>`).join("");
    const c = $("#cab");
    if (c) c.innerHTML = COLS.map(([k2, t]) => k2 === "pag" ? `<span class="c-${k2}">${t}</span>` : `<button type="button" class="c-${k2}" data-ord="${k2}">${t}<i></i></button>`).join("");
    marcaOrd();
  }
  function marcaOrd(){ $$("[data-ord]").forEach(b => { const on = b.dataset.ord === ord.k; b.classList.toggle("on", on); const i = b.querySelector("i"); if (i) i.innerHTML = on ? (ord.d < 0 ? ICO_BAIXO : ICO_CIMA) : ""; }); }

  // ── Linha da tabela ─────────────────────────────────────────────────────────
  function card(x){
    const en = E(), es = en.esc, q = qProd(x);
    const itTxt = i => i.aj ? i.d + (i.tot != null ? " " + num(i.tot) : "") : qtd(i.q) + "× " + i.d;
    const it = x.itens.map(itTxt).join(" · ");
    // Dica dos itens e do pagamento (v1.5.0): um item (ou uma forma de pagamento) por linha.
    const itDica = x.itens.map(i => itTxt(i) + (!i.aj && i.tot != null ? " — " + num(i.tot) : "")).join("\n");
    const pgDica = formasDe(x).map(f => f.k + (f.v != null ? " — " + en.fmt(f.v) : "")).join("\n");
    const dsc = x.dsc ? `<em class="c-dsc mn" title="${es(descTxt(x.dsc))}">${x.dsc.pct != null ? es(selo(x.dsc.pct)) : "desc."}</em>` : "";
    const fs = formasDe(x);
    const cli = x.cli || x.nat || "";
    const an = dgAn(x), al = an && an.temAcima ? `<i class="dgAl" role="img" aria-label="Desconto acima do permitido" title="${es(DG().tip(an))}">${DG().svg(13)}</i>` : "";
    return `<div class="lv${x.novo ? " novo" : ""}${x.rec ? " rec" : ""}" style="--c:${COR[x.t] || "#94a3b8"}">` +
      `<span class="c-hora mn${variosDias() ? " c-dh" : ""}">${variosDias() ? `<small>${es(diaMes(x.dt))}</small>${es(x.h)}` : es(x.seg || x.h)}</span>` +
      `<span class="c-tipo"><i class="tg">${es(SIG[x.t] || x.t)}</i></span>` +
      `<span class="c-numero mn">${es(x.n)}</span>` +
      `<span class="c-caixa mn">${es(x.cx || "—")}</span>` +
      `<span class="c-vendedor" title="${es(x.vend)}">${es(x.vend)}</span>` +
      `<span class="c-cliente${cli ? "" : " vz"}" title="${es(cli)}">${es(cli || "—")}</span>` +
      `<span class="c-itens" title="${es(itDica || it)}"><b class="mn">${qtd(q)}</b><span class="c-it">${es(it || "—")}</span>${al}${x.raw && x.raw._dupNota ? `<i class="dupChip" data-dup="${es(x.raw._dupNota.chave || "")}" title="${es(x.raw._dupNota.tip || "")}">Duplicata</i>` : ""}</span>` +
      `<span class="c-desc">${dsc}</span>` +
      // Várias formas: a primeira e "+N" (todas, com os valores, ficam na dica), para caberem sem corte.
      `<span class="c-pag" title="${es(pgDica)}">${fs.length ? `<i>${es(fs[0].k)}</i>` + (fs.length > 1 ? `<i class="pgMais mn">+${fs.length - 1}</i>` : "") : ""}</span>` +
      `<span class="c-total mn">${num(x.tot)}</span></div>`;
  }

  // ── Vendedor (linha do ranking) ─────────────────────────────────────────────
  const AV = ["#e542a3", "#1f7aec", "#d16b00", "#00a884", "#7f66ff", "#c4532c", "#027eb5", "#a62c71", "#0f766e", "#b45309"];
  const corAv = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV[h % AV.length]; };
  // ── Fotos dos vendedores (v1.5.0) ──────────────────────────────────────────
  // Clicar no avatar (as iniciais) escolhe uma foto. O navegador já converte: recorta em quadrado
  // (com o enquadramento puxado para cima, onde costuma estar o rosto), reduz para 256×256 e envia
  // como JPEG leve. As fotos valem para todos os aparelhos e só são trocadas no computador do servidor.
  let fotos = {}, fotoIn = null, fotoAlvo = "", fotoMenu = null;
  // v1.7.0: as funções novas dependem de rotas do servidor. Os arquivos dos painéis são lidos do disco a
  // cada abertura, então, logo depois de uma atualização, a tela nova pode estar rodando com o servidor
  // antigo (ainda não reiniciado). A versão do servidor chega em FDB_TEMAS.srv (servidor 2.32.0+).
  const MSG_REINICIAR = "O servidor precisa ser reiniciado para ativar esta função: na bandeja do computador do servidor, clique em Reiniciar servidor.";
  const verNum = v => String(v || "").split(".").map(n => parseInt(n, 10) || 0).reduce((a, n, i) => a + n * Math.pow(1000, 2 - i), 0);
  const servidorTem = min => { const v = window.FDB_TEMAS && window.FDB_TEMAS.srv; return !!v && verNum(v) >= verNum(min); };
  // Mensagem de uma resposta com erro: a do servidor; sem resposta no formato esperado (rota inexistente
  // no servidor antigo), pede para reiniciar.
  const erroDe = (r, j, padrao) => (j && j.erro) ? j.erro : (!j || r.status === 404 || r.status === 405) ? MSG_REINICIAR : padrao;
  const normVend = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim().slice(0, 120);
  function avatar(nome){
    const es = E().esc;
    if (!nome) return `<span class="vd-av" style="--av:var(--ac)">${ICO_SOMA}</span>`;
    const url = fotos[normVend(nome)];
    const dica = url ? "Clique para trocar ou remover a foto" : "Clique para colocar a foto do vendedor";
    return `<span class="vd-av${url ? " comFoto" : ""}" data-foto-vend="${es(nome)}" role="button" tabindex="0" title="${dica}" style="--av:${corAv(nome)}">` +
      (url ? `<img src="${es(url)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove('comFoto');this.remove()">` : "") +
      `<b>${es(iniciais(nome))}</b></span>`;
  }
  async function carregarFotos(){
    try { const r = await fetch("/api/fotos-vendedores", {cache: "no-store", credentials: "same-origin"}); const j = await r.json(); fotos = (j && j.ok && j.fotos && typeof j.fotos === "object") ? j.fotos : {}; }
    catch (e) { return; }
    try { E().render(); } catch (e) {}
  }
  function fecharFotoMenu(){ if (fotoMenu) { fotoMenu.remove(); fotoMenu = null; } }
  function abrirFotoMenu(av, nome){
    fecharFotoMenu();
    fotoMenu = document.createElement("div"); fotoMenu.className = "fotoMenu"; fotoMenu.setAttribute("role", "menu");
    fotoMenu.innerHTML = `<button type="button" data-fm="trocar" role="menuitem">Trocar foto</button><button type="button" data-fm="remover" role="menuitem">Remover foto</button>`;
    document.body.appendChild(fotoMenu);
    const z = zLer(), r = av.getBoundingClientRect(), w = fotoMenu.offsetWidth * z, a = fotoMenu.offsetHeight * z;
    let x = Math.max(8, Math.min(r.left, innerWidth - w - 8)), y = r.bottom + 6; if (y + a > innerHeight - 8) y = Math.max(8, r.top - a - 6);
    fotoMenu.style.left = Math.round(x / z) + "px"; fotoMenu.style.top = Math.round(y / z) + "px";
    fotoMenu.addEventListener("click", e => { const b = e.target.closest("[data-fm]"); if (!b) return; e.stopPropagation(); fecharFotoMenu(); if (b.dataset.fm === "trocar") escolherFoto(nome); else removerFoto(nome); });
    const f = fotoMenu.querySelector("button"); if (f) f.focus({preventScroll: true});
  }
  function escolherFoto(nome){
    fotoAlvo = nome;
    if (!fotoIn) {
      fotoIn = document.createElement("input"); fotoIn.type = "file"; fotoIn.accept = "image/*"; fotoIn.hidden = true;
      fotoIn.addEventListener("change", () => { const f = fotoIn.files && fotoIn.files[0]; fotoIn.value = ""; if (f && fotoAlvo) enviarFoto(fotoAlvo, f); });
      document.body.appendChild(fotoIn);
    }
    fotoIn.click();
  }
  // Recorta em quadrado (puxado para cima) e reduz para 256×256 em JPEG. Devolve um Blob ou null.
  function converterFoto(arq){
    return new Promise(ok => {
      const url = URL.createObjectURL(arq), img = new Image();
      img.onload = () => {
        try {
          const L = 256, w = img.naturalWidth, h = img.naturalHeight, lado = Math.min(w, h);
          if (!lado) { URL.revokeObjectURL(url); ok(null); return; }
          const sx = (w - lado) / 2, sy = h > w ? (h - lado) * 0.3 : 0;
          const c = document.createElement("canvas"); c.width = L; c.height = L;
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, L, L);
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
          g.drawImage(img, sx, sy, lado, lado, 0, 0, L, L);
          URL.revokeObjectURL(url);
          c.toBlob(b => ok(b && b.size ? b : null), "image/jpeg", 0.86);
        } catch (e) { URL.revokeObjectURL(url); ok(null); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); ok(null); };
      img.src = url;
    });
  }
  async function enviarFoto(nome, arq){
    const en = E();
    if (!/^image\//.test(arq.type || "image/")) { en.toast("<b>Foto</b> · Escolha um arquivo de imagem."); return; }
    if (arq.size > 25 * 1024 * 1024) { en.toast("<b>Foto</b> · Imagem muito grande (máximo de 25 MB)."); return; }
    const blob = await converterFoto(arq);
    if (!blob) { en.toast("<b>Foto</b> · Não foi possível abrir esta imagem. Use uma foto JPEG ou PNG."); return; }
    let r = null, j = null;
    try { r = await fetch("/api/foto-vendedor?nome=" + encodeURIComponent(nome), {method: "POST", headers: {"Content-Type": "application/octet-stream"}, body: blob, credentials: "same-origin"}); } catch (e) { r = null; }
    if (!r) { en.toast("<b>Foto</b> · Sem conexão com o servidor. Tente novamente."); return; }
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || !j.ok) { en.toast("<b>Foto</b> · " + en.esc(erroDe(r, j, "Não foi possível salvar a foto."))); return; }
    if (j.foto) fotos[normVend(nome)] = j.foto;
    en.render(); en.toast("<b>Foto</b> · Foto de " + en.esc(nome) + " atualizada.");
  }
  async function removerFoto(nome){
    const en = E(); let r = null, j = null;
    try { r = await fetch("/api/remover-foto-vendedor?nome=" + encodeURIComponent(nome), {method: "POST", credentials: "same-origin"}); } catch (e) { r = null; }
    if (!r) { en.toast("<b>Foto</b> · Sem conexão com o servidor. Tente novamente."); return; }
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || !j.ok) { en.toast("<b>Foto</b> · " + en.esc(erroDe(r, j, "Não foi possível remover a foto."))); return; }
    delete fotos[normVend(nome)]; en.render(); en.toast("<b>Foto</b> · Foto de " + en.esc(nome) + " removida.");
  }
  // Foto ampliada ao passar o mouse sobre um avatar com foto (v1.7.0), junto da seta, com o nome.
  let fotoZoom = null, fotoZoomAlvo = null;
  function zoomFoto(av, cx, cy){
    dicaPrep(av); // tira o title: sem a dica do navegador por cima da foto ampliada
    const img = av.querySelector("img"); if (!img || !img.complete || !img.naturalWidth) return;
    if (!fotoZoom) { fotoZoom = document.createElement("div"); fotoZoom.id = "fotoZoom"; fotoZoom.setAttribute("aria-hidden", "true"); fotoZoom.innerHTML = "<img alt=''><b></b><small>Clique para trocar ou remover a foto</small>"; document.body.appendChild(fotoZoom); }
    if (fotoZoomAlvo !== av) { fotoZoom.querySelector("img").src = img.src; fotoZoom.querySelector("b").textContent = av.dataset.fotoVend || ""; fotoZoomAlvo = av; }
    fotoZoom.classList.add("on");
    const z = zLer(), w = fotoZoom.offsetWidth * z, a = fotoZoom.offsetHeight * z;
    let x = cx + 14, y = cy + 18;
    if (x + w > innerWidth - 8) x = cx - w - 10;
    if (y + a > innerHeight - 8) y = cy - a - 10;
    x = Math.max(8, Math.min(x, innerWidth - w - 8)); y = Math.max(8, Math.min(y, innerHeight - a - 8));
    fotoZoom.style.left = Math.round(x / z) + "px"; fotoZoom.style.top = Math.round(y / z) + "px";
  }
  function zoomFotoFechar(){ if (fotoZoom) fotoZoom.classList.remove("on"); fotoZoomAlvo = null; }
  function cliqueAvatar(av){
    zoomFotoFechar();
    const nome = av.dataset.fotoVend || ""; if (!nome) return;
    if (!servidorTem("2.31.0")) { E().toast("<b>Foto</b> · " + E().esc(MSG_REINICIAR)); return; }
    if (fotos[normVend(nome)]) abrirFotoMenu(av, nome); else escolherFoto(nome);
  }

  const iniciais = s => { const p = String(s || "").replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : (p[0] || "?").slice(0, 2)).toUpperCase(); };
  let porVend = {};
  function calcVend(lista){
    porVend = {};
    const tp = E().st.tipo; // mesma base do ranking do motor (só o filtro de tipo)
    (lista || E().vendas.filter(x => tp === "todos" || x.t === tp)).forEach(x => { const o = porVend[x.vend] || (porVend[x.vend] = {}); o[x.t] = (o[x.t] || 0) + x.tot; });
  }
  function vend(v, on, tot, k, lista){
    if (k === -1) calcVend(lista);
    const en = E(), es = en.esc, p = v.v ? pct(v.tot, tot) : 100, tk = v.q ? v.tot / v.q : 0;
    const sp = v.v ? (porVend[v.v] || {}) : null;
    const barra = sp ? en.T.concat(["Recebimento"]).filter(t => sp[t]).map(t => `<i style="width:${pct(sp[t], v.tot || 1).toFixed(2)}%;background:${COR[t]}" title="${t}: ${es(en.fmt(sp[t]))}"></i>`).join("") : `<i style="width:100%"></i>`;
    return `<div class="vd${on ? " on" : ""}" data-vend="${v.v ? es(v.v) : ""}" title="${v.v ? es(v.v) : "Todos os vendedores"}">` +
      `<span class="vd-r mn">${v.v ? k + 1 : ICO_SOMA}</span>${avatar(v.v)}<span class="vd-n">${v.v ? es(v.v) : "Todos"}</span>` +
      `<span class="vd-t mn">${num(v.tot)}</span><span class="vd-p mn">${v.v ? pctTxt(p) : "100%"}</span>` +
      `<span class="vd-s">${en.pl(v.q)} · ticket <b class="mn">${num(tk)}</b></span><span class="vd-b">${barra}</span></div>`;
  }

  // ── Painéis ─────────────────────────────────────────────────────────────────
  function barraLinha(attr, on, cor, nome, q, tot, p, extra){
    return `<div class="br${on ? " on" : ""}"${attr} data-tip="${E().esc(String(nome).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&") + ": " + q + " · " + num(tot) + " · " + pctTxt(p))}" style="--c:${cor}"><span class="br-n">${nome}</span><span class="br-q mn">${q}</span><span class="br-t mn">${num(tot)}</span><span class="br-p mn">${pctTxt(p)}</span><span class="br-b"><i style="width:${Math.max(0, Math.min(100, p)).toFixed(2)}%"></i></span>${extra || ""}</div>`;
  }
  function pTipos(l){
    const el = $("#tipos"); if (!el) return; const en = E(), tot = l.reduce((s, x) => s + x.tot, 0), g = {};
    l.forEach(x => { const o = g[x.t] || (g[x.t] = {q: 0, t: 0}); o.q++; o.t += x.tot; });
    const tipos = en.T.concat(Object.keys(g).filter(t => !en.T.includes(t)));
    el.innerHTML = tipos.map(t => { const o = g[t] || {q: 0, t: 0};
      return barraLinha(` data-tipo="${en.esc(t)}"`, en.st.tipo === t, COR[t] || "#94a3b8", en.esc(t), o.q, o.t, pct(o.t, tot)); }).join("");
  }
  function pPagtos(){
    const el = $("#pagtos"); if (!el) return; const l = lista("pg"), g = new Map(); let tot = 0, semValor = 0;
    l.forEach(x => formasDe(x).forEach(f => { const o = g.get(f.k) || {q: 0, t: 0}; o.q++; if (f.v != null) { o.t += f.v; tot += f.v; } else semValor++; g.set(f.k, o); }));
    const arr = Array.from(g, ([k, o]) => ({k, ...o})).sort((a, b) => b.t - a.t || b.q - a.q);
    const PAL = cfg.paleta || ["#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#ef4444", "#84cc16"];
    el.innerHTML = arr.length ? arr.map((o, i) => barraLinha(` data-pg="${E().esc(o.k)}" title="Filtrar: ${E().esc(o.k)}"`, ext.pg === o.k, PAL[i % PAL.length], E().esc(o.k), o.q, o.t, pct(o.t, tot))).join("") +
      (semValor ? `<div class="obs">${semValor} pagamento(s) com várias formas sem o valor de cada uma.</div>` : "") : `<div class="obs">Sem pagamentos.</div>`;
  }
  function pCaixas(){
    const el = $("#caixas"); if (!el) return; const l = lista("cx"), g = {}; let tot = 0;
    l.forEach(x => { const k = x.cx || "—"; const o = g[k] || (g[k] = {q: 0, t: 0}); o.q++; o.t += x.tot; tot += x.tot; });
    const arr = Object.keys(g).map(k => ({k, ...g[k]})).sort((a, b) => b.t - a.t || b.q - a.q || String(a.k).localeCompare(String(b.k), "pt-BR"));
    el.innerHTML = arr.length ? arr.map(o => barraLinha(` data-cx="${E().esc(o.k)}" title="Filtrar: caixa ${E().esc(o.k)}"`, ext.cx === o.k, cfg.corCaixa || "#64748b", "Caixa " + E().esc(o.k), o.q, o.t, pct(o.t, tot))).join("") : `<div class="obs">Sem vendas.</div>`;
  }
  // Dados do gráfico de horas guardados para a dica personalizada (v1.2.0).
  let horasDados = {g: {}, tot: 0};
  function pHoras(l){
    const el = $("#horas"); if (!el) return; const en = E(), hs = en.resumo(en.vendas).horas, g = {};
    l.forEach(x => { const h = x.h.slice(0, 2); const o = g[h] || (g[h] = {}); o[x.t] = (o[x.t] || 0) + x.tot; o["q" + x.t] = (o["q" + x.t] || 0) + 1; o._ = (o._ || 0) + x.tot; o.q = (o.q || 0) + 1; });
    horasDados = {g, tot: l.reduce((s, x) => s + x.tot, 0)}; hrAtual = null; // a próxima passada do mouse redesenha a dica
    const mx = Math.max(1, ...hs.map(h => (g[h] || {})._ || 0)), agora = String(new Date().getHours()).padStart(2, "0");
    let pico = null; hs.forEach(h => { if (g[h] && (!pico || g[h]._ > g[pico]._)) pico = h; });
    el.innerHTML = `<div class="hr-g">${hs.map(h => { const o = g[h] || {};
      const seg = en.T.concat(["Recebimento"]).filter(t => o[t]).map(t => `<i style="height:${(o[t] / mx * 100).toFixed(2)}%;background:${COR[t]}"></i>`).join("");
      return `<div class="hr-c${h === agora ? " ag" : ""}${h === pico ? " pk" : ""}" data-h="${h}" aria-label="${h}h · ${o.q || 0} venda(s) · ${en.esc(en.fmt(o._ || 0))}"><div class="hr-s">${seg}</div><small>${h}</small></div>`; }).join("")}</div>` +
      `<div class="hr-l">${pico ? `Pico: <b>${pico}h</b> · <b class="mn">${num(g[pico]._)}</b> em ${g[pico].q} venda(s)` : "Sem vendas no período."}</div>`;
  }
  function pProdutos(l){
    const el = $("#produtos"); if (!el) return; const g = new Map();
    l.forEach(x => prods(x).forEach(i => { const k = String(i.d || "").trim() || "(sem descrição)"; const o = g.get(k) || {q: 0, t: 0, semT: false}; o.q += Number(i.q) || 0; if (i.tot != null) o.t += i.tot; else o.semT = true; g.set(k, o); }));
    const arr = Array.from(g, ([k, o]) => ({k, ...o})).sort((a, b) => b.t - a.t || b.q - a.q).slice(0, cfg.topProdutos || 12), mx = Math.max(1, ...arr.map(o => o.t || 0));
    el.innerHTML = arr.length ? arr.map((o, i) => `<div class="pd" title="${E().esc(o.k)}"><span class="pd-r mn">${i + 1}</span><span class="pd-n">${E().esc(o.k)}</span><span class="pd-q mn">${qtd(o.q)} un</span><span class="pd-t mn">${o.t ? num(o.t) : "—"}</span><span class="pd-b"><i style="width:${(o.t / mx * 100).toFixed(2)}%"></i></span></div>`).join("") : `<div class="obs">Sem itens.</div>`;
  }
  function pConv(){
    const el = $("#conv"); if (!el) return; const en = E(), d = (en.dados && en.dados.duplicatas) || {};
    // v1.2.0: conversões vinculadas pelo banco (gerador 3.34.0+), inclusive as gerenciais que o PDV marca como
    // convertidas; as prováveis (reconciliação por valor) vêm das duplicatas. Gerador antigo: só as duplicatas.
    const conv = en.dados && Array.isArray(en.dados.conversoes) ? en.dados.conversoes : null;
    const semZ = v => String(v || "").replace(/^0+/, "");
    let cf = conv || (Array.isArray(d.confirmadas) ? d.confirmadas : []);
    const jaTem = new Set(cf.map(o => semZ(o.gerencial)));
    let pv = (Array.isArray(d.provaveis) ? d.provaveis : []).filter(o => !jaTem.has(semZ(o.gerencial)));
    // Com busca ou filtro, ficam só as conversões cujo documento está na lista.
    const filtrando = !!listaKpis && listaKpis.length < en.vendas.length;
    if (filtrando) {
      const nums = new Set(listaKpis.map(x => semZ(x.n)));
      cf = cf.filter(o => nums.has(semZ(o.docNumero)) || nums.has(semZ(o.gerencial)));
      pv = pv.filter(o => nums.has(semZ(o.docNumero)) || nums.has(semZ(o.gerencial)));
    }
    const lin = (o, tipo) => `<div class="cv ${tipo}"><span class="mn">${en.esc(String(o.hora || "").slice(0, 5) || "—")}</span><span title="Gerencial ${en.esc(o.gerencial || "—")} convertida em ${o.docNumero ? (Number(o.docModelo) === 55 ? "NF-e" : "NFC-e") + " " + en.esc(o.docNumero) : "documento fiscal"}"><b class="mn">${en.esc(o.gerencial || "—")}</b> → ${o.docNumero ? (Number(o.docModelo) === 55 ? "NF-e" : "NFC-e") + ` <b class="mn">${en.esc(o.docNumero)}</b>` : "nota fiscal"}</span><span class="mn">${o.total != null ? num(o.total) : ""}</span><em>Gerencial · ${tipo === "cf" ? "confirmada" : "provável"}</em></div>`;
    const n = cf.length + pv.length, cont = $("#conv-n"); if (cont) cont.textContent = n ? String(n) : "";
    el.classList.toggle("semHora", n > 0 && !cf.concat(pv).some(o => o.hora));
    el.innerHTML = n ? cf.map(o => lin(o, "cf")).join("") + pv.map(o => lin(o, "pv")).join("") : `<div class="obs">${filtrando ? "Nenhuma conversão entre as vendas deste filtro." : "Nenhuma gerencial convertida em nota hoje (nada contado em dobro)."}</div>`;
  }
  function pKpis(l){
    const en = E(); if (!$("#kpis")) return;
    const it = l.reduce((s, x) => s + qProd(x), 0), tot = l.reduce((s, x) => s + x.tot, 0);
    const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
    en.numero($("#k-it"), it, v => qtd(Math.round(v * 1000) / 1000)); set("#k-it2", l.length ? qtd(Math.round(it / l.length * 10) / 10) + " por venda" : "—");
    set("#k-tk2", l.length ? "em " + en.pl(l.length) : "—");
    const mx = l.reduce((m, x) => !m || x.tot > m.tot ? x : m, null);
    en.numero($("#k-mx"), mx ? mx.tot : 0); set("#k-mx2", mx ? mx.vend + " · " + mx.h : "—");
    const hs = new Set(l.map(x => x.h.slice(0, 2))).size;
    en.numero($("#k-hr"), hs ? tot / hs : 0); set("#k-hr2", hs ? (l.length / hs).toLocaleString("pt-BR", {maximumFractionDigits: 1}) + " vendas/h em " + hs + " h" : "—");
    const fi = l.filter(x => x.t === "NFC-e" || x.t === "NF-e").reduce((s, x) => s + x.tot, 0);
    set("#k-fi", pctTxt(pct(fi, tot))); set("#k-fi2", en.fmt(fi));
    listaKpis = l; ultima(); pConv(); // a última venda e as conversões acompanham a busca e os filtros
  }
  let listaKpis = null;
  // Num relatório por período, o dia vale antes da hora.
  function ultima(){
    const en = E(), l = listaKpis || en.vendas, quando = x => x.dt + " " + x.seg, v = l.reduce((m, x) => !m || quando(x) > quando(m) ? x : m, null), b = $("#k-ul"), s = $("#k-ul2"); if (!b) return;
    if (!v) { b.textContent = "—"; if (s) s.textContent = "nenhuma ainda"; return; }
    const hoje = en.dados && en.dados.data, d = new Date(), iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const m = d.getHours() * 60 + d.getMinutes() - vendaMin(v);
    b.textContent = hoje && hoje !== iso ? v.h : m < 1 ? "agora" : m < 60 ? "há " + m + " min" : "há " + Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0");
    if (s) s.textContent = v.vend + " · " + en.fmt(v.tot);
  }
  function pRodape(lst){
    const en = E(), es = en.esc, tot = lst.reduce((s, x) => s + x.tot, 0), r = $("#rod");
    if (r) r.innerHTML = `<span><b class="mn">${lst.length}</b> ${lst.length === 1 ? "venda" : "vendas"} na lista</span><span>Soma <b class="mn">${es(en.fmt(tot))}</b></span><span>Ticket <b class="mn">${es(en.fmt(lst.length ? tot / lst.length : 0))}</b></span><span class="rod-at">Atualizado às <b class="mn" id="rod-h"></b></span>`;
    const h = $("#rod-h"); if (h) { const t = en.dados && en.dados.gerado_ts ? new Date(en.dados.gerado_ts) : new Date(); h.textContent = t.toLocaleTimeString("pt-BR"); }
    const f = $("#filtros"); if (!f) return; const ch = [];
    if (en.st.tipo !== "todos") ch.push(["tipo", "Tipo: " + en.st.tipo]);
    if (en.st.vend) ch.push(["vend", "Vendedor: " + en.st.vend]);
    if (ext.pg) ch.push(["pg", "Pagamento: " + ext.pg]);
    if (ext.cx) ch.push(["cx", "Caixa " + ext.cx]);
    if (en.st.q.trim()) ch.push(["q", "Busca: " + en.st.q.trim()]);
    f.innerHTML = ch.length ? ch.map(([k, t]) => `<button type="button" data-limpa="${k}" title="${es("Remover este filtro: " + t)}"><span>${es(t)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>`).join("") : "";
    f.classList.toggle("vazio", !ch.length);
    const bl = $("#btnLimpar"); if (bl) { bl.disabled = !ch.length && ord.k === "hora" && ord.d === -1; }
    const bp = $("#btnProib"); if (bp) bp.setAttribute("aria-pressed", PROIB_RE.test(en.st.q) ? "true" : "false");
    buscaX();
  }

  // ── Dica do gráfico de horas (v1.2.0) ───────────────────────────────────────
  // Ao passar o mouse (ou tocar) numa barra: hora, vendas, total, parte do dia, ticket médio e a
  // divisão por tipo. Uma só caixa, reaproveitada; posicionada dentro da tela (com o zoom do texto).
  let hrTip = null, hrAtual = null;
  function hrDica(h){
    const en = E(), es = en.esc, o = horasDados.g[h] || {}, q = o.q || 0, t = o._ || 0;
    const tipos = en.T.concat(["Recebimento"]).filter(k => o[k]);
    return `<div class="ht-h"><b>${es(h)}h</b> às ${es(h)}h59</div>` +
      `<div class="ht-l"><span>Vendas</span><b class="mn">${q}</b></div>` +
      `<div class="ht-l"><span>Total</span><b class="mn">${es(en.fmt(t))}</b></div>` +
      (q ? `<div class="ht-l"><span>Ticket médio</span><b class="mn">${es(en.fmt(t / q))}</b></div>` : "") +
      (horasDados.tot > 0 && t > 0 ? `<div class="ht-l"><span>Parte do total</span><b class="mn">${pctTxt(pct(t, horasDados.tot))}</b></div>` : "") +
      (tipos.length ? `<div class="ht-s">${tipos.map(k => `<div class="ht-t"><i style="background:${COR[k] || "#94a3b8"}"></i><span>${es(k)} <em>${o["q" + k] || 0}</em></span><b class="mn">${num(o[k])}</b></div>`).join("")}</div>` : `<div class="ht-v">Sem vendas nesta hora.</div>`);
  }
  function hrMostrar(c, cx, cy){
    if (!hrTip) { hrTip = document.createElement("div"); hrTip.id = "hrTip"; hrTip.setAttribute("role", "tooltip"); document.body.appendChild(hrTip); }
    const h = c.dataset.h; if (!h) return;
    if (hrAtual !== h) { hrTip.innerHTML = hrDica(h); hrAtual = h; }
    hrTip.classList.add("on");
    // O texto pode estar com zoom (Tamanho do texto): as coordenadas da tela são divididas por ele.
    const z = zLer(), w = hrTip.offsetWidth * z, a = hrTip.offsetHeight * z;
    let x = cx + 14, y = cy - a - 12;
    if (x + w > innerWidth - 8) x = cx - w - 14;
    if (x < 8) x = 8;
    if (y < 8) y = cy + 18;
    if (y + a > innerHeight - 8) y = Math.max(8, innerHeight - a - 8);
    hrTip.style.left = Math.round(x / z) + "px"; hrTip.style.top = Math.round(y / z) + "px";
  }
  function hrEsconder(){ if (hrTip) hrTip.classList.remove("on"); hrAtual = null; }

  // ── Dicas personalizadas (v1.3.0) ───────────────────────────────────────────
  // Todo atributo title dos painéis vira uma dica própria (mesmo visual da dica do gráfico de horas),
  // no lugar da dica padrão do navegador: ao passar o mouse, o title passa para data-tip (o navegador não
  // mostra mais a dele) e a caixa aparece junto do elemento, sempre dentro da tela. Teclado: aparece ao
  // focar com Tab. Elementos só com ícone mantêm o texto como nome acessível (aria-label).
  let dicaEl = null, dicaAlvo = null, dicaTm = 0;
  function dicaPrep(el){
    const t = el.getAttribute("title");
    if (t !== null) {
      if (t.trim()) { el.dataset.tip = t; if (!el.hasAttribute("aria-label") && !el.textContent.trim()) el.setAttribute("aria-label", t); }
      el.removeAttribute("title");
    }
    return el.dataset.tip || "";
  }
  function dicaMostrar(el){
    const txt = dicaPrep(el); if (!txt || !el.isConnected) return;
    if (!dicaEl) { dicaEl = document.createElement("div"); dicaEl.id = "dica"; dicaEl.setAttribute("role", "tooltip"); document.body.appendChild(dicaEl); }
    dicaEl.textContent = txt; dicaEl.classList.add("on");
    const z = zLer(), r = el.getBoundingClientRect(), w = dicaEl.offsetWidth * z, a = dicaEl.offsetHeight * z;
    let x, y;
    if (dicaPonteiro) {
      // v1.6.0: junto da seta do mouse (abaixo e à direita da ponta); perto da borda, vira para o outro lado.
      x = dicaPonteiro.x + 12; y = dicaPonteiro.y + 20;
      if (x + w > innerWidth - 8) x = dicaPonteiro.x - w - 8;
      if (y + a > innerHeight - 8) y = dicaPonteiro.y - a - 10;
    } else {
      // Teclado (Tab): junto do elemento focado.
      x = r.left + r.width / 2 - w / 2; y = r.bottom + 8;
      if (y + a > innerHeight - 8) y = r.top - a - 8;
    }
    y = Math.max(8, Math.min(y, innerHeight - a - 8));
    x = Math.max(8, Math.min(x, innerWidth - w - 8));
    dicaEl.style.left = Math.round(x / z) + "px"; dicaEl.style.top = Math.round(y / z) + "px";
  }
  function dicaEsconder(){ clearTimeout(dicaTm); dicaAlvo = null; if (dicaEl) dicaEl.classList.remove("on"); }
  // Posição da seta do mouse (null = aberta pelo teclado).
  let dicaPonteiro = null;
  function dicaAgendar(el, ms, ponto){
    if (ponto !== undefined) dicaPonteiro = ponto;
    if (el === dicaAlvo) return;
    dicaEsconder();
    if (!el || !dicaPrep(el)) return;
    dicaAlvo = el; dicaTm = setTimeout(() => { if (dicaAlvo === el) dicaMostrar(el); }, ms);
  }

  // ── Detalhe da venda ────────────────────────────────────────────────────────
  // Detalhe da venda: os dados e, no fim, as cópias da venda (como no clássico) e o aviso de duplicata.
  function detail(x){ return detalheBase(x) + detalheExtra(x); }
  function detalheExtra(x){
    const es = E().esc, B = window.BUSCA, r = x.raw; if (!r) return "";
    const nota = r._dupNota ? `<div class="dt-dup"><span title="${es(r._dupNota.tip || "")}">${es(r._dupNota.rotulo || "Duplicata")}</span><button type="button" class="dupChip" data-dup="${es(r._dupNota.chave || "")}">Abrir Duplicatas</button></div>` : "";
    if (!B || !B.copia) return nota;
    const bt = (m, t) => `<button type="button" data-cp="${m}" data-id="${es(x.id)}">${ICO_COPIA}${t}</button>`;
    return nota + `<div class="dt-cp">${B.copia.ehGerencial(r) ? bt("ger", "Só gerencial") : ""}${bt("sem", "Sem itens")}${bt("itens", "Com itens")}</div>`;
  }
  function detalheBase(x){
    const en = E(), es = en.esc, fs = formasDe(x), q = qProd(x), nl = prods(x).length;
    const info = [["Tipo", x.t], ["Número", x.n], ["Caixa", x.cx || "—"], ["Data", /^\d{4}-\d{2}-\d{2}$/.test(x.dt || "") ? diaMes(x.dt) + "/" + x.dt.slice(0, 4) : "—"], ["Hora", x.seg || x.h], ["Vendedor", x.vend], ["Cliente", x.cli || "—"], ["Natureza", x.nat || "—"], ["Itens", qtd(q) + " un em " + nl + " linha" + (nl === 1 ? "" : "s")]];
    if (x.dsc) info.push(["Desconto", x.dsc.pct != null ? pctDesc(x.dsc.pct) + "% (−" + en.fmt(x.dsc.valor) + ")" : "sem valor registrado"]);
    // Desconto acima do permitido: faixa no alto e marca nas linhas dos itens.
    const an = dgAn(x), acima = an && an.temAcima ? an.acima : [], marcados = new Set(acima.map(i => i.idx));
    const faixa = acima.length ? `<div class="dt-dg" role="alert">${DG().svg(18)}<div><b>Desconto acima do permitido</b><ul>${acima.map(i => `<li>${es(DG().textoItem(i))}</li>`).join("")}</ul></div></div>` : "";
    return `<div class="dt-k" style="--c:${COR[x.t] || "#94a3b8"}"><i class="tg">${es(SIG[x.t] || x.t)}</i> Nº ${es(x.n)} · ${es(x.seg || x.h)}</div><h2 class="mn">${es(en.fmt(x.tot))}</h2>` + faixa +
      `<div class="dt-g">${info.map(([a, b]) => `<div><small>${a}</small><span>${es(b)}</span></div>`).join("")}</div>` +
      `<div class="dt-s">Itens</div><div class="dt-t">${x.itens.length ? x.itens.map(i => i.aj ? `<div class="dt-p dt-aj"><span>${es(i.d)}</span><b class="mn">${i.tot != null ? num(i.tot) : "—"}</b></div>` : `<div${marcados.has(i.di) ? ' class="dt-ac"' : ""}><span class="mn">${qtd(i.q)}×</span><span>${marcados.has(i.di) ? `<i class="dgAl" title="Desconto acima do permitido">${DG().svg(12)}</i>` : ""}${es(i.d)}</span><b class="mn">${i.tot != null ? num(i.tot) : "—"}</b></div>`).join("") : `<div class="dt-p"><span>Sem itens.</span><b></b></div>`}<div class="dt-p dt-tot"><span>Total</span><b class="mn">${num(x.tot)}</b></div></div>` +
      `<div class="dt-s dt-sc">Formas de pagamento</div><div class="dt-t">${fs.map(f => `<div class="dt-pg"><span>${es(f.k)}</span><b class="mn">${f.v != null ? num(f.v) : "—"}</b></div>`).join("")}</div>`;
  }

  // ── Ordenação e filtros extras ──────────────────────────────────────────────
  function ordenar(l){
    const k = ord.k, d = ord.d, nq = qProd;
    const val = {hora: x => x.dt + " " + x.seg, total: x => x.tot, vendedor: x => x.vend, tipo: x => x.t, numero: x => Number(x.n) || 0, caixa: x => x.cx, cliente: x => x.cli || x.nat, itens: nq, desc: x => x.dsc ? (x.dsc.pct != null ? x.dsc.pct : 0.0001) : 0}[k] || (x => x.dt + " " + x.seg);
    return l.sort((a, b) => { const A = val(a), B = val(b); const c = typeof A === "number" && typeof B === "number" ? A - B : String(A).localeCompare(String(B), "pt-BR"); return c ? c * d : (a.dt + a.seg < b.dt + b.seg ? 1 : -1); });
  }
  function filtroExtra(x){
    if (ext.pg && ignora !== "pg" && !formasDe(x).some(f => f.k === ext.pg)) return false;
    if (ext.cx && ignora !== "cx" && (x.cx || "—") !== ext.cx) return false;
    return true;
  }

  // ── Proibidos: o mesmo filtro [proibidos] do relatório clássico (oculta as vendas com
  // itens da lista de proibidos; NF-e não entra). O botão liga e desliga o termo na busca.
  const PROIB_RE = /\[(proibidos|1p)\]/i;
  function alternarProibidos(){
    const q = $("#q"); if (!q) return; const en = E();
    const lista = window.BUSCA && BUSCA.lista ? BUSCA.lista() : [];
    if (!PROIB_RE.test(q.value) && !lista.length) { en.toast("<b>Proibidos</b> · Nenhum termo proibido cadastrado. Cadastre em Configurações → " + en.esc(rotEdCfg()) + " → Termos proibidos."); return; }
    q.value = PROIB_RE.test(q.value) ? q.value.replace(/\s*\[(proibidos|1p)\]\s*/ig, " ").trim() : (q.value.trim() + " [proibidos]").trim();
    en.st.q = q.value; en.render();
    en.toast(PROIB_RE.test(q.value) ? "<b>Proibidos</b> · Vendas com itens proibidos ocultas." : "<b>Proibidos</b> · Filtro removido.");
  }

  // ── Logo personalizado (v1.2.0) ─────────────────────────────────────────────
  // Clicar no logo escolhe uma imagem (PNG, JPEG ou ICO, até 2 MB) que vira o logo DOS PAINÉIS
  // (arquivo logo-painel.png, servido em /logo-painel.png). O favicon.png — ícone do sistema, da aba
  // e da bandeja — NÃO é alterado. A troca vale para todos os aparelhos e só é aceita no computador
  // do servidor; nos outros aparelhos o aviso explica o motivo. Configurações → Sistema também
  // permite voltar a usar o ícone do sistema como logo.
  let logoIn = null;
  function escolherLogo(){
    if (!servidorTem("2.28.0")) { E().toast("<b>Logo</b> · " + E().esc(MSG_REINICIAR)); return; }
    if (!logoIn) {
      logoIn = document.createElement("input"); logoIn.type = "file"; logoIn.hidden = true;
      logoIn.accept = "image/png,image/jpeg,image/x-icon,image/vnd.microsoft.icon,.png,.jpg,.jpeg,.ico";
      logoIn.addEventListener("change", () => { const f = logoIn.files && logoIn.files[0]; logoIn.value = ""; if (f) enviarLogo(f); });
      document.body.appendChild(logoIn);
    }
    logoIn.click();
  }
  async function enviarLogo(f){
    const en = E();
    if (!f.size) { en.toast("<b>Logo</b> · O arquivo escolhido está vazio."); return; }
    if (f.size > 2 * 1024 * 1024) { en.toast("<b>Logo</b> · Arquivo muito grande (máximo de 2 MB)."); return; }
    let r = null, j = null;
    try { r = await fetch("/api/upload-logo", {method: "POST", headers: {"Content-Type": "application/octet-stream"}, body: f, credentials: "same-origin"}); } catch (e) { r = null; }
    if (!r) { en.toast("<b>Logo</b> · Sem conexão com o servidor. Tente novamente."); return; }
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || !j.ok) { en.toast("<b>Logo</b> · " + en.esc(erroDe(r, j, "Não foi possível trocar o logo."))); return; }
    atualizarLogos(); en.toast("<b>Logo</b> · Logo do painel atualizado. O ícone do sistema não foi alterado.");
  }
  async function logoPadrao(){
    const en = E(); let r = null, j = null;
    try { r = await fetch("/api/remover-logo", {method: "POST", credentials: "same-origin"}); } catch (e) { r = null; }
    if (!r) { en.toast("<b>Logo</b> · Sem conexão com o servidor. Tente novamente."); return; }
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || !j.ok) { en.toast("<b>Logo</b> · " + en.esc(erroDe(r, j, "Não foi possível alterar o logo."))); return; }
    atualizarLogos(); en.toast("<b>Logo</b> · O painel voltou a usar o ícone do sistema como logo.");
  }
  function atualizarLogos(){
    const v = "/logo-painel.png?v=" + Date.now();
    $$(".logo").forEach(l => {
      let i = l.querySelector("img");
      if (!i) { i = document.createElement("img"); i.alt = ""; l.appendChild(i); }
      i.onerror = () => { l.classList.add("semImg"); i.remove(); };
      l.classList.remove("semImg"); i.src = v;
    });
  }
  function prepararLogos(){
    $$(".logo").forEach(l => { l.setAttribute("role", "button"); l.tabIndex = 0; l.title = "Clique para trocar o logo"; l.setAttribute("aria-label", "Trocar o logo"); });
  }

  // ── Botão de limpar a busca (v1.5.0) ────────────────────────────────────────
  // Com texto na busca, aparece um X (no lugar do atalho "/") que limpa o campo e a lista. Também
  // acompanha as mudanças feitas por Proibidos, Limpar filtros e Esc (pRodape chama buscaX()).
  function buscaX(){
    const q = $("#q"); if (!q) return;
    const lb = q.closest(".busca") || q.parentNode; if (lb) lb.classList.toggle("temQ", !!q.value);
  }
  function prepararBusca(){
    const q = $("#q"); if (!q) return;
    const lb = q.closest(".busca") || q.parentNode; if (!lb || lb.querySelector(".buscaX")) return;
    const x = document.createElement("button");
    x.type = "button"; x.className = "buscaX"; x.title = "Limpar a busca"; x.setAttribute("aria-label", "Limpar a busca");
    x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
    const kbd = lb.querySelector("kbd"); if (kbd) lb.insertBefore(x, kbd); else lb.appendChild(x);
    x.addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      q.value = ""; E().st.q = ""; E().render(); buscaX(); q.focus({preventScroll: true});
    });
    q.addEventListener("input", buscaX);
    buscaX();
  }

  // ── Interação ───────────────────────────────────────────────────────────────
  function aba(n){ document.body.dataset.aba = n; $$("button[data-aba]").forEach(b => b.classList.toggle("on", b.dataset.aba === n)); try { sessionStorage.setItem("fdb_aba", n); } catch (e) {} }
  function intro(){
    esqueletos(); temaInit();
    let a = "vendas"; try { a = sessionStorage.getItem("fdb_aba") || "vendas"; } catch (e) {}
    if (!["resumo", "vendas", "pagtos", "equipe"].includes(a)) a = "vendas"; aba(a); prepararLogos(); prepararBusca();
    document.addEventListener("click", e => {
      const o = e.target.closest("[data-ord]"); if (o) { const k = o.dataset.ord; if (ord.k === k) ord.d = -ord.d; else { ord.k = k; ord.d = (k === "vendedor" || k === "tipo" || k === "cliente") ? 1 : -1; } marcaOrd(); E().render(); return; }
      const p = e.target.closest("[data-pg]"); if (p) { ext.pg = ext.pg === p.dataset.pg ? null : p.dataset.pg; E().render(); return; }
      const c = e.target.closest("[data-cx]"); if (c) { ext.cx = ext.cx === c.dataset.cx ? null : c.dataset.cx; E().render(); return; }
      const ab = e.target.closest("button[data-aba]"); if (ab) { aba(ab.dataset.aba); return; }
      const l = e.target.closest("[data-limpa]"); if (l) { const k = l.dataset.limpa, q = $("#q");
        if (k === "tipo" || k === "tudo") { const b = $('[data-tipo="todos"]'); if (b) b.click(); }
        if (k === "vend" || k === "tudo") { const b = $('#vends [data-vend=""]'); if (b) b.click(); else E().st.vend = null; }
        if (k === "pg" || k === "tudo") ext.pg = null;
        if (k === "cx" || k === "tudo") ext.cx = null;
        if ((k === "q" || k === "tudo") && q) { q.value = ""; E().st.q = ""; }
        if (k === "tudo") { ord.k = "hora"; ord.d = -1; marcaOrd(); if (q) q.focus({preventScroll: true}); }
        E().render(); return; }
      const pb = e.target.closest("#btnProib"); if (pb) { alternarProibidos(); return; }
      if (e.target.closest(".logo")) { escolherLogo(); return; }
    });
    // Dica do gráfico de horas: mouse (passar por cima) e toque (tocar na barra; tocar fora fecha).
    document.addEventListener("pointermove", e => { if (e.pointerType === "touch") return; const c = e.target.closest && e.target.closest(".hr-c"); if (c) hrMostrar(c, e.clientX, e.clientY); else if (hrAtual) hrEsconder(); }, {passive: true});
    document.addEventListener("pointerdown", e => { if (e.pointerType !== "touch") return; const c = e.target.closest && e.target.closest(".hr-c"); if (c) hrMostrar(c, e.clientX, e.clientY); else hrEsconder(); }, {passive: true});
    document.addEventListener("scroll", hrEsconder, {passive: true, capture: true});
    // Avatar do vendedor: escolhe a foto sem filtrar pela pessoa (captura, antes do clique da linha).
    document.addEventListener("click", e => {
      const av = e.target.closest && e.target.closest(".vd-av[data-foto-vend]");
      if (av) { e.preventDefault(); e.stopPropagation(); cliqueAvatar(av); return; }
      if (fotoMenu && !fotoMenu.contains(e.target)) fecharFotoMenu();
    }, true);
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && fotoMenu) { fecharFotoMenu(); return; }
      const av = document.activeElement && document.activeElement.closest && document.activeElement.closest(".vd-av[data-foto-vend]");
      if (av && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); cliqueAvatar(av); }
    }, true);
    carregarFotos();
    // Dicas personalizadas no lugar do title do navegador (mouse e teclado).
    // Avatar com foto: a foto ampliada substitui a dica de texto.
    document.addEventListener("pointermove", e => {
      if (e.pointerType === "touch") return;
      const av = e.target.closest && e.target.closest(".vd-av.comFoto");
      if (av) { dicaEsconder(); zoomFoto(av, e.clientX, e.clientY); } else if (fotoZoomAlvo) zoomFotoFechar();
    }, {passive: true});
    document.addEventListener("scroll", zoomFotoFechar, {passive: true, capture: true});
    document.addEventListener("pointerover", e => { if (e.pointerType === "touch") return; const avF = e.target.closest && e.target.closest(".vd-av.comFoto"); if (avF) { dicaPrep(avF); return; } dicaAgendar(e.target.closest ? e.target.closest("[title],[data-tip]") : null, 380, {x: e.clientX, y: e.clientY}); }, {passive: true});
    // A seta continua andando até a dica abrir: ela abre onde a seta estiver nesse momento.
    document.addEventListener("pointermove", e => { if (e.pointerType !== "touch" && dicaAlvo && dicaPonteiro && !(dicaEl && dicaEl.classList.contains("on"))) dicaPonteiro = {x: e.clientX, y: e.clientY}; }, {passive: true});
    document.addEventListener("focusin", e => { const el = e.target.closest && e.target.closest("[title],[data-tip]"); if (el && el.matches(":focus-visible")) dicaAgendar(el, 120, null); });
    document.addEventListener("focusout", dicaEsconder);
    document.addEventListener("pointerdown", dicaEsconder, {passive: true});
    document.addEventListener("keydown", e => { if (e.key === "Escape") dicaEsconder(); });
    document.addEventListener("scroll", dicaEsconder, {passive: true, capture: true});
    // Teclado: ↑ ↓ escolhem a linha, Enter abre, / vai para a busca, Esc limpa a busca.
    let sel = -1; const linhas = () => $$("#feed .lv:not([data-saindo])");
    document.addEventListener("keydown", e => {
      if ($("#ov.on") || edAberta() || janelaAberta() || (menu && menu.classList.contains("on")) || (cfgM && cfgM.classList.contains("on"))) return; const q = $("#q");
      if ((e.key === "Enter" || e.key === " ") && document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("logo")) { e.preventDefault(); escolherLogo(); return; }
      if (e.key === "/" && document.activeElement !== q && q) { e.preventDefault(); q.focus(); q.select(); return; }
      if (e.key === "Escape" && document.activeElement === q && q.value) { q.value = ""; E().st.q = ""; E().render(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
      const r = linhas(); if (!r.length) return;
      if (e.key === "Enter") { if (sel >= 0 && r[sel] && document.activeElement !== q) { e.preventDefault(); r[sel].click(); } return; }
      e.preventDefault(); sel = Math.max(0, Math.min(r.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      r.forEach((x, i) => x.classList.toggle("sel", i === sel)); r[sel].scrollIntoView({block: "nearest"});
    });
    setInterval(ultima, 30000);
  }
  // Valores grandes (v1.12.0): o total da lista e os totais dos produtos reservam a largura do maior valor, e os indicadores reduzem a fonte
  // até o valor caber (antes eram cortados, com reticências, a partir de R$ 100 mil; um período de um mês passa disso com facilidade).
  function ajustarNumeros(){
    // Sem transições durante a medição (modo leve), para que o tamanho lido seja o final.
    const medidos = document.querySelectorAll("#feed .c-total, #produtos .pd-t, #kpis .kp b");
    medidos.forEach(e => e.classList.add("medindo"));
    try {
      const raiz = document.documentElement.style, maior = sel => {
        let m = 0, corta = false;
        document.querySelectorAll(sel).forEach(e => { if (e.scrollWidth > m) m = e.scrollWidth; if (e.scrollWidth > e.clientWidth + 1) corta = true; });
        return corta ? Math.ceil(m + 10) + "px" : "";
      };
      raiz.setProperty("--wtot", ""); raiz.setProperty("--wpd", "");
      raiz.setProperty("--wtot", maior("#feed .c-total"));
      raiz.setProperty("--wpd", maior("#produtos .pd-t"));
      document.querySelectorAll("#kpis .kp b").forEach(b => {
        b.style.fontSize = "";
        let tam = parseFloat(getComputedStyle(b).fontSize) || 20, n = 0;
        while (b.scrollWidth > b.clientWidth + 1 && tam > 12 && n++ < 12) { tam -= 1; b.style.fontSize = tam + "px"; }
      });
    } catch (e) { /* ajuste só de aparência: nunca atrapalha o painel */ }
    finally {
      void document.documentElement.offsetHeight;
      medidos.forEach(e => e.classList.remove("medindo"));
    }
  }
  let ajusteQuadro = 0;
  const agendarAjuste = () => { if (ajusteQuadro) return; ajusteQuadro = requestAnimationFrame(() => { ajusteQuadro = 0; ajustarNumeros(); }); };
  addEventListener("resize", agendarAjuste);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(agendarAjuste, () => {});
  if (typeof ResizeObserver === "function" && $("#kpis")) new ResizeObserver(agendarAjuste).observe($("#kpis"));
  // Os indicadores contam o valor de baixo para cima ao mudar: a cada texto novo, o ajuste é refeito (no mesmo quadro, sem piscar).
  const kpisAj = document.getElementById("kpis");
  if (kpisAj && window.MutationObserver) new MutationObserver(agendarAjuste).observe(kpisAj, {childList: true, subtree: true, characterData: true});
  function after(){
    const l = lista(); pKpis(l); pTipos(l); pPagtos(); pCaixas(); pHoras(l); pProdutos(l); pConv(); pRodape(l);
    if (cfg.after) cfg.after(l);
    ajustarNumeros();
  }
  // ── Menu Tema: duas categorias (painéis de tela única e temas clássicos) ─────
  // A lista vem do servidor (window.FDB_TEMAS): paineis/temas.json + temas clássicos do gerador.
  // Escolher um painel salva "fdb_painel" (o relatório "/" passa a abrir nele); escolher um tema
  // clássico salva "fdb_theme", apaga "fdb_painel" e volta ao relatório clássico.
  const TM = (function(){ const t = window.FDB_TEMAS || {}; return {atual: String(t.atual || ""), paineis: Array.isArray(t.paineis) ? t.paineis : [], classicos: Array.isArray(t.classicos) ? t.classicos : []}; })();
  const cookie = (k, v, s) => { try { document.cookie = k + "=" + encodeURIComponent(v) + ";path=/;max-age=" + s + ";SameSite=Strict"; } catch (e) {} };
  const fonte = () => (E() && E().FONTE) || "/";
  const consulta = () => { const f = fonte(), i = f.indexOf("?"); return i >= 0 ? f.slice(i) : ""; };
  const urlClassico = () => fonte() + (fonte().indexOf("?") >= 0 ? "&" : "?") + "classico=1";
  const ehPainel = id => TM.paineis.some(p => p.id === id), ehClassico = id => TM.classicos.some(c => c.id === id);
  function salvarPainel(id){ try { localStorage.setItem("fdb_painel", id); } catch (e) {} cookie("fdb_painel", id, 31536000); }
  function irPainel(id){ salvarPainel(id); location.assign("/painel/" + encodeURIComponent(id) + "/" + consulta()); }
  function irClassico(id){
    try { localStorage.setItem("fdb_theme", id); } catch (e) {} cookie("fdb_theme", id, 31536000);
    try { localStorage.removeItem("fdb_painel"); } catch (e) {} cookie("fdb_painel", "", 0);
    location.assign(fonte());
  }
  function aplicarTema(id, remoto){
    if (ehPainel(id)) { if (id === TM.atual) { if (remoto) E().toast("<b>Tema</b> · este painel já está em uso."); return true; } irPainel(id); return true; }
    if (ehClassico(id)) { irClassico(id); return true; }
    return false;
  }
  window.PAINEL_TEMA = {aplicar: aplicarTema};
  const corOk = c => /^#[0-9a-f]{3,8}$/i.test(String(c || "")) ? c : "#888";
  function prevPainel(p){
    const c = p.prev || {}, bg = corOk(c.bg), pn = corOk(c.pn), ac = corOk(c.ac), tx = corOk(c.tx), ln = corOk(c.ln || c.tx);
    const lin = n => Array.from({length: n}, () => `<i style="background:${tx}"></i>`).join("");
    return `<span class="tmP tmPp" style="background:${bg};color:${tx}"><span class="tmPh" style="background:${pn};border-color:${ln}"><i style="background:${ac}"></i></span>` +
      `<span class="tmPk">${[0, 1, 2, 3].map(k => `<i style="background:${pn};border-color:${ln}">${k ? "" : `<b style="background:${ac}"></b>`}</i>`).join("")}</span>` +
      `<span class="tmPc"><i style="background:${pn};border-color:${ln}">${lin(3)}</i><i class="tmPt" style="background:${pn};border-color:${ln}">${lin(6)}</i><i style="background:${pn};border-color:${ln}">${lin(3)}</i></span></span>`;
  }
  function prevClassico(t){
    const c = t.prev || {}, bg = corOk(c.bg), pn = corOk(c.pn), ac = corOk(c.ac), tx = corOk(c.tx);
    return `<span class="tmP tmPcl" style="background:${bg};color:${tx}"><span class="tmPs" style="background:${pn}"><b>Aa</b><i style="background:${tx}"></i><i style="background:${ac}"></i></span>` +
      `<span class="tmPl">${[0, 1, 2].map(k => `<span${k === 1 ? ` style="background:${pn}"` : ""}><em style="background:${ac}"></em><i style="background:${tx}"></i></span>`).join("")}</span></span>`;
  }
  let menu = null;
  function fecharMenu(){ if (!menu) return; menu.classList.remove("on"); const b = $("#btnTema"); if (b) b.setAttribute("aria-expanded", "false"); }
  function abrirMenu(){
    const b = $("#btnTema"); if (!b) return; fecharCfg();
    if (!menu) {
      menu = document.createElement("div"); menu.id = "tmMenu"; menu.className = "tmMenu"; menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", "Escolher tema");
      const es = E().esc, atualNome = (TM.paineis.find(p => p.id === TM.atual) || {}).nome || "";
      menu.innerHTML =
        `<div class="tmSec"><div class="tmCab"><b>Painéis de tela única</b><span>Tudo em uma tela; só a lista de vendas rola.</span></div><div class="tmGrade">` +
        TM.paineis.map(p => `<button type="button" class="tmCard" role="menuitemradio" aria-checked="${p.id === TM.atual}" data-tema-id="${es(p.id)}" title="${es(p.descricao || p.nome)}">${prevPainel(p)}<span class="tmNome">${es(p.nome)}</span></button>`).join("") +
        `</div></div><div class="tmSec"><div class="tmCab"><b>Temas clássicos</b><span>O relatório completo, com a tabela detalhada, o QR code e as ferramentas de cópia.</span></div><div class="tmGrade">` +
        TM.classicos.map(t => `<button type="button" class="tmCard" role="menuitemradio" aria-checked="false" data-tema-id="${es(t.id)}">${prevClassico(t)}<span class="tmNome">${es(t.nome)}</span></button>`).join("") +
        `</div></div><div class="tmPe"><span>Em uso: <b>${es(atualNome)}</b></span><a href="${es(urlClassico())}">Abrir o relatório clássico sem trocar o tema</a></div>`;
      document.body.appendChild(menu);
      menu.addEventListener("click", e => { const c = e.target.closest("[data-tema-id]"); if (!c) return; const id = c.dataset.temaId; fecharMenu(); if (id !== TM.atual) aplicarTema(id, false); });
    }
    posMenu(menu, b);
    menu.classList.add("on"); b.setAttribute("aria-expanded", "true");
    const sel = menu.querySelector('[aria-checked="true"]') || menu.querySelector(".tmCard"); if (sel) sel.focus({preventScroll: true});
  }
  // ── Configurações do painel: como no relatório clássico, desempenho, atualização e tamanho do texto
  // ficam em Configurações → Nesta tela. O menu também abre a janela "Editar configurações" /
  // "Minhas preferências" (abrirEdCfg, abaixo), o relatório clássico e a troca do logo.
  let cfgM = null;
  // Rótulo da janela de configurações: no computador do servidor edita o padrão de todos; nos
  // aparelhos da rede, só as preferências do próprio aparelho.
  const rotEdCfg = () => { const a = window.__APARELHO__; return a && a.servidor === false ? "Minhas preferências" : "Editar configurações"; };
  const PERF_EST = () => { const en = E(), pref = en.perfPref ? en.perfPref() : "auto", lv = en.leve();
    return pref === "leve" ? "Leve (escolhido)" : pref === "completo" ? "Completo (escolhido)" : "Automático — " + (lv ? "leve" : "completo"); };
  // Tamanho do texto: 80% a 140%, salvo separado no celular e no computador (mesmas chaves
  // do relatório clássico: fdb_zoom_mob / fdb_zoom_pc).
  const ZOOM = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4];
  const zCel = () => { try { return matchMedia("(max-width: 680px)").matches; } catch (e) { return false; } };
  const zChave = () => zCel() ? "fdb_zoom_mob" : "fdb_zoom_pc";
  // Escolha guardada neste aparelho; o valor aplicado (zLer) para onde a tela ainda comporta o texto sem cortes.
  function zEscolhido(){ let v = 1; try { v = parseFloat(localStorage.getItem(zChave())); } catch (e) {} return ZOOM.indexOf(v) >= 0 ? v : 1; }
  let zEfetivo = null;
  function zLer(){ return zEfetivo === null ? zEscolhido() : zEfetivo; }
  function zPor(z){
    const h = document.documentElement;
    if (z === 1) h.style.removeProperty("--zoom"); else h.style.setProperty("--zoom", String(z));
    h.toggleAttribute("data-texto-ampliado", z > 1); // as colunas laterais passam a rolar (base.css)
    ajustarNumeros();
  }
  // O que está cortado, fora da tela ou sobreposto no tamanho aplicado.
  function zProblemas(){
    const p = new Set(), larg = document.documentElement.clientWidth || innerWidth;
    const visivel = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
    if (document.documentElement.scrollWidth > larg + 1) p.add("pagina");
    document.querySelectorAll(".top button, header button, #dock button").forEach((b, i) => {
      const r = visivel(b); if (!r) return;
      let rola = false; for (let a = b.parentElement; a && a !== document.body; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowX)) { rola = true; break; }
      if (!rola && (r.right > larg + 1 || r.left < -1)) p.add("botao" + i);
    });
    const lista = $("#feed") && $("#feed").closest(".tb-sc"), rl = lista && visivel(lista);
    if (lista && lista.offsetParent && (!rl || rl.height < (zCel() ? 120 : 200))) p.add("lista");
    // Primeira venda da lista: hora abreviada ou vendedor espremido (nome partido no meio).
    const linha = $("#feed > *");
    if (linha) {
      const hora = linha.querySelector(".c-hora"), vend = linha.querySelector(".c-vendedor");
      if (hora && hora.scrollWidth > hora.clientWidth + 1) p.add("hora");
      if (vend && vend.offsetParent && vend.clientWidth < 84) p.add("vendedor");
    }
    document.querySelectorAll("#kpis b").forEach((b, i) => { if (b.offsetParent && b.scrollWidth > b.clientWidth + 1) p.add("kpi" + i); });
    const secoes = [...document.querySelectorAll("section")].filter(e => e.offsetParent && visivel(e));
    // Só a parte à vista conta: o que está recortado por uma coluna com rolagem não cobre nada.
    const aVista = e => {
      let {top, right, bottom, left} = e.getBoundingClientRect();
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        if (getComputedStyle(a).overflowY === "visible") continue;
        const c = a.getBoundingClientRect();
        top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); left = Math.max(left, c.left); right = Math.min(right, c.right);
      }
      return {top, right, bottom, left};
    };
    secoes.forEach((e, i) => {
      const a = aVista(e);
      if (e.scrollHeight > e.clientHeight + 4 && !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) p.add("corte" + i);
      if (a.right > larg + 1) p.add("fora" + i);
      secoes.forEach((o, j) => {
        if (j <= i || e.contains(o) || o.contains(e)) return;
        const c = aVista(o);
        if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 4 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 4) p.add("sobre" + i + "-" + j);
      });
    });
    return p;
  }
  function zAplicar(){
    const escolhido = zEscolhido();
    const medidos = [document.body];
    medidos.forEach(e => e.classList.add("medindo"));
    try {
      let z = escolhido;
      if (escolhido > 1) {
        zPor(1);
        const base = zProblemas(); // o que já acontece em 100% não é motivo para reduzir
        for (;;) {
          zPor(z);
          if (z <= 1 || [...zProblemas()].every(k => base.has(k))) break;
          z = Math.max(1, Math.round((z - 0.05) * 100) / 100);
        }
      } else zPor(z);
      zEfetivo = z;
      setTimeout(posAvisos, 0);
    } finally {
      void document.documentElement.offsetHeight;
      medidos.forEach(e => e.classList.remove("medindo"));
    }
    cfgEstado();
  }
  let zEspera = 0;
  const zAgendar = () => { clearTimeout(zEspera); zEspera = setTimeout(() => { try { zAplicar(); } catch (e) { /* aparência: nunca atrapalha o painel */ } }, 120); };
  function zPasso(d){
    const at = zEscolhido(), i = ZOOM.indexOf(at), n = d === 0 ? 1 : ZOOM[Math.max(0, Math.min(ZOOM.length - 1, (i < 0 ? 2 : i) + (d > 0 ? 1 : -1)))];
    try { if (n === 1) localStorage.removeItem(zChave()); else localStorage.setItem(zChave(), String(n)); } catch (e) {}
    zAplicar(); if (cfgM && cfgM.classList.contains("on")) posMenu(cfgM, $("#btnCfg"));
    if (zLer() < n) E().toast("<b>Tamanho do texto</b> · limitado a " + Math.round(zLer() * 100) + "% nesta tela, para nada ficar cortado.");
  }
  if (zEscolhido() !== 1) document.documentElement.style.setProperty("--zoom", String(zEscolhido())); // já no 1º desenho
  zAgendar(); addEventListener("resize", zAgendar);
  // Avisos logo abaixo do topo, sem cobrir a busca nem os botões de tipo.
  function posAvisos(){ const t = document.querySelector(".top, body > header"), b = t ? t.getBoundingClientRect().bottom : 0; if (b > 0 && b < innerHeight / 2) document.documentElement.style.setProperty("--toasts-topo", Math.round(b / zLer() + 8) + "px"); }
  addEventListener("resize", () => setTimeout(posAvisos, 200)); setTimeout(posAvisos, 600);
  // Os dados chegam depois (e mudam ao vivo): o tamanho é conferido de novo quando os indicadores e a lista mudam.
  if (typeof MutationObserver === "function") {
    const zObs = new MutationObserver(() => { if (zEscolhido() > 1) zAgendar(); });
    ["#kpis", "#feed"].forEach(s => { const e = $(s); if (e) zObs.observe(e, {childList: true}); });
    addEventListener("click", ev => { if (zEscolhido() > 1 && ev.target.closest && ev.target.closest("[role=tab], #dock, .nav")) zAgendar(); });
  }
  // Atualização: mesma opção do relatório clássico ("fdb_recarga_auto"; ligada por padrão).
  const recLigada = () => { try { return localStorage.getItem("fdb_recarga_auto") !== "0"; } catch (e) { return true; } };
  function cfgEstado(){
    if (!cfgM) return;
    const e = cfgM.querySelector(".cfgEst"); if (e) e.textContent = PERF_EST();
    const r = cfgM.querySelector("#cfgRec"); if (r) r.checked = recLigada();
    const re = cfgM.querySelector(".cfgRecEst"); if (re) re.textContent = recLigada() ? "Automática" : "Manual";
    const z = zEscolhido(), ze = cfgM.querySelector(".cfgZEst"); if (ze) ze.textContent = Math.round(z * 100) + "%" + (zLer() < z ? " (nesta tela: " + Math.round(zLer() * 100) + "%)" : "");
    cfgM.querySelectorAll("[data-z]").forEach(b => { const d = Number(b.dataset.z); b.disabled = (d < 0 && z <= ZOOM[0]) || (d > 0 && z >= ZOOM[ZOOM.length - 1]); if (!d) b.setAttribute("aria-pressed", z === 1 ? "true" : "false"); });
  }
  function fecharCfg(){ if (!cfgM) return; cfgM.classList.remove("on"); const b = $("#btnCfg"); if (b) b.setAttribute("aria-expanded", "false"); }
  function montarCfg(){
    if (cfgM) return cfgM;
    const es = E().esc;
    cfgM = document.createElement("div"); cfgM.id = "cfgMenu"; cfgM.className = "tmMenu cfgMenu"; cfgM.setAttribute("role", "dialog"); cfgM.setAttribute("aria-label", "Configurações");
    cfgM.innerHTML =
      `<div class="tmSec"><div class="tmCab"><b>Nesta tela</b><span>Vale só para este aparelho.</span></div>` +
      `<div class="cfgLin"><div class="cfgRot"><b>Desempenho</b><span class="cfgEst"></span></div><div data-perf-ctl></div>` +
      `<p class="cfgDica">Leve: sem animações, desfoque nem sombras pesadas — indicado para computadores, notebooks e celulares de menor desempenho. A opção Automático identifica o aparelho e escolhe o modo adequado.</p></div>` +
      `<div class="cfgLin"><div class="cfgRot"><b>Atualização</b><span class="cfgRecEst"></span></div><label class="cfgChk"><input type="checkbox" id="cfgRec"><span>Recarregar o painel ao detectar mudanças</span></label>` +
      `<p class="cfgDica">Ligado: a cada nova venda, a página é recarregada como no F5 — a busca, os filtros e as janelas abertas são limpos. Desligado: as novas vendas são incluídas automaticamente, sem recarregar — filtros, busca e rolagem são mantidos.</p></div>` +
      `<div class="cfgLin"><div class="cfgRot"><b>Tamanho do texto</b><span class="cfgZEst"></span></div><div class="cfgZ" role="group" aria-label="Tamanho do texto"><button type="button" data-z="-1" aria-label="Diminuir o texto">A−</button><button type="button" data-z="0" aria-label="Tamanho padrão">Padrão</button><button type="button" data-z="1" aria-label="Aumentar o texto">A+</button></div>` +
      `<p class="cfgDica">Os mesmos ajustes do relatório clássico, válidos somente para este aparelho.</p></div></div>` +
      `<div class="tmSec"><div class="tmCab"><b>Ferramentas</b><span>As mesmas do relatório clássico.</span></div><div class="cfgLinks cfgFer"></div></div>` +
      `<div class="tmSec"><div class="tmCab"><b>Sistema</b></div><div class="cfgLinks">` +
      `<button type="button" data-ed-abrir>${es(rotEdCfg())}</button><a class="cfgCl" href="${es(urlClassico())}">Abrir o relatório clássico</a>` +
      `<div class="cfgLogo" title="O logo vale só para os painéis e só pode ser trocado no computador do servidor ou como administrador. O ícone do sistema (aba e bandeja) não muda.">` +
      `<button type="button" data-logo="trocar">Trocar o logo</button><button type="button" data-logo="padrao">Logo padrão</button></div></div></div>`;
    document.body.appendChild(cfgM);
    cfgM.addEventListener("click", e => { const z = e.target.closest("[data-z]"); if (z) { e.stopPropagation(); zPasso(Number(z.dataset.z)); return; }
      const lg = e.target.closest("[data-logo]"); if (lg) { e.stopPropagation(); fecharCfg(); if (lg.dataset.logo === "trocar") escolherLogo(); else logoPadrao(); } });
    cfgM.querySelector("#cfgRec").addEventListener("change", e => {
      try { localStorage.setItem("fdb_recarga_auto", e.target.checked ? "1" : "0"); } catch (er) {}
      cfgEstado(); E().toast(e.target.checked ? "<b>Atualização</b> · A cada nova venda, a página será recarregada e os filtros serão limpos (como no F5)." : "<b>Atualização</b> · As novas vendas continuarão sendo incluídas, sem recarregar a página.");
    });
    E().perfCtl(); cfgEstado();
    return cfgM;
  }
  function posMenu(m, b){
    if (!m || !b) return;
    const z = zLer(), r = b.getBoundingClientRect(), estreito = innerWidth <= 820;
    m.style.top = Math.round((r.bottom + 8) / z) + "px";
    m.style.width = estreito ? "auto" : "";
    m.style.maxHeight = Math.round(Math.max(200, innerHeight - r.bottom - 20) / z) + "px";
    if (estreito) { m.style.left = m.style.right = Math.round(8 / z) + "px"; return; }
    // Alinhado à direita do botão, mas sempre inteiro dentro da tela (botão à esquerda não joga o menu para fora).
    const larg = m.offsetWidth * z;
    m.style.right = "auto";
    m.style.left = Math.round(Math.max(8, Math.min(r.right - larg, innerWidth - larg - 8)) / z) + "px";
  }
  function abrirCfg(){
    const b = $("#btnCfg"); if (!b) return; fecharMenu();
    montarCfg(); const fer = cfgM.querySelector(".cfgFer"); if (fer) fer.innerHTML = ferramentasHtml(); posMenu(cfgM, b); cfgEstado(); cfgM.classList.add("on"); b.setAttribute("aria-expanded", "true");
    const f = cfgM.querySelector('[aria-pressed="true"]') || cfgM.querySelector("button,a"); if (f) f.focus({preventScroll: true});
  }
  function cfgInit(){
    const b = $("#btnCfg"); if (!b) return;
    b.addEventListener("click", e => { e.stopPropagation(); if (cfgM && cfgM.classList.contains("on")) fecharCfg(); else abrirCfg(); });
    document.addEventListener("click", e => { if (cfgM && cfgM.classList.contains("on") && !cfgM.contains(e.target) && !e.target.closest("[data-perf-op]")) fecharCfg(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && cfgM && cfgM.classList.contains("on")) { e.stopPropagation(); fecharCfg(); b.focus(); } }, true);
    addEventListener("resize", fecharCfg);
  }

  // ── Editar configurações (v1.8.0): a mesma janela do relatório clássico ────────────────
  // Três modos, como no clássico: no computador do servidor, o padrão de todos (nome do
  // sistema, intervalo, log, janela de correção, ícone do sistema, avisos, proibidos, teclas e
  // aparelhos da rede); num aparelho da rede, "Minhas preferências" (apelido, avisos, proibidos
  // e teclas, só dele); e, no servidor, as preferências de um aparelho escolhido na lista.
  // Rotas usadas (as mesmas do clássico): /api/config, /api/dispositivos,
  // /api/proibidos-servidor e /api/upload-favicon. O logo dos painéis continua separado
  // (Configurações → Trocar o logo) e nunca altera o ícone do sistema.
  // Ações das teclas: os valores são os mesmos do relatório clássico (a lista é compartilhada
  // no config.json); todas têm o equivalente no painel (acaoPainel).
  const ACOES = [
    {v: "", r: "(nenhuma — só executa o comando)"},
    {v: "click:#aCopiarTudo", r: "Copiar tudo"}, {v: "click:#aCopiarTudoItens", r: "Copiar tudo + itens"},
    {v: "click:#aCopiarSemDinheiro", r: "Copiar sem dinheiro"}, {v: "click:#aCopiarGerencial", r: "Copiar só gerencial"},
    {v: "click:#aProibidos", r: "Editar proibidos"}, {v: "click:#aVendedores", r: "Filtrar por vendedor"},
    {v: "click:#aAjuda", r: "Ajuda de coringas"}, {v: "click:#aLimpar", r: "Limpar filtros"},
    {v: "click:#btnTema", r: "Abrir menu de temas"}, {v: "tema:proximo", r: "Próximo tema (alternar)"},
    {v: "tema:anterior", r: "Tema anterior"}, {v: "click:#btnModalPeriodo", r: "Gerar por período"},
    {v: "click:#atualizar", r: "Atualizar os dados"}, {v: "click:#btnCelular", r: "Abrir no celular (QR code)"},
    {v: "radio:tipoBusca:todos", r: "Tipo: Todos"}, {v: "radio:tipoBusca:gerencial", r: "Tipo: Gerencial"},
    {v: "radio:tipoBusca:nfce", r: "Tipo: NFC-e"}, {v: "radio:tipoBusca:nfe", r: "Tipo: NF-e"}
  ];
  const TIPO_ACAO = {todos: "todos", gerencial: "Gerencial", nfce: "NFC-e", nfe: "NF-e"};
  const rotAcao = v => { const a = ACOES.find(x => x.v === v); return a ? a.r : v; };
  // Teclas aceitas (as mesmas do clássico): F1 a F12, Insert, Delete, Home, End, PageUp,
  // PageDown e Ctrl/Alt com qualquer tecla.
  const TECLAS_ESP = ["Insert", "Delete", "Home", "End", "PageUp", "PageDown"];
  const teclaValida = (k, ctrl, alt) => !!k && (/^F\d+$/.test(k) || TECLAS_ESP.indexOf(k) >= 0 || ((ctrl || alt) && k.length >= 1));
  const teclaDoEvento = e => { const k = String(e.key || "");
    if (/^F\d+$/.test(k) || TECLAS_ESP.indexOf(k) >= 0) return (e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + k;
    return e.ctrlKey && !e.altKey ? "Ctrl+" + k : (e.altKey && !e.ctrlKey ? "Alt+" + k : null); };
  const teclasOk = l => (Array.isArray(l) ? l : []).filter(t => t && typeof t === "object" && String(t.tecla || "").trim() && (String(t.comando || "") || String(t.acao || "")))
    .map(t => ({tecla: String(t.tecla).trim(), comando: String(t.comando || ""), acao: String(t.acao || "").trim()}));
  let teclas = []; try { const a = window.__APARELHO__; if (a && a.prefs) teclas = teclasOk(a.prefs.teclasPersonalizadas); } catch (e) {}
  // Formato da lista de proibidos: o mesmo do clássico (window.BUSCA.formatar); com um servidor
  // antigo, que não envia o formatador, uma versão simples (um termo por linha, sem repetidos).
  const PROIB_MAX = () => (window.BUSCA && Number(BUSCA.maxProibidos)) || 500;
  function formatarPr(txt){
    try { if (window.BUSCA && typeof BUSCA.formatar === "function") { const r = BUSCA.formatar(txt); if (r && Array.isArray(r.lista)) return r; } } catch (e) {}
    const vistos = new Set(), lista = [];
    String(txt == null ? "" : txt).replace(/\r\n?/g, "\n").split("\n").forEach(l => { const s = l.replace(/\s+/g, " ").trim().slice(0, 200); const k = s.toLowerCase(); if (s && !vistos.has(k)) { vistos.add(k); lista.push(s); } });
    const texto = lista.join("\n");
    return {lista, texto, alterado: texto !== String(txt == null ? "" : txt).replace(/\r\n?/g, "\n").replace(/\s+$/, ""), motivos: [], valores: 0, excedente: Math.max(0, lista.length - PROIB_MAX())};
  }
  async function jsonDe(url, op){
    const r = await fetch(url, Object.assign({cache: "no-store", credentials: "same-origin"}, op || {}));
    let j = null; try { j = await r.json(); } catch (e) {}
    return {r, j};
  }
  const ICO_X = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const ICO_VOLTA = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.42"/></svg>';
  const ICO_PASTA = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const ICO_MAIS = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const ICO_BAIXAR = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const ICO_COPIA = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICO_CAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  const ICO_OK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const ICO_SALVAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
  let edOv = null, edFecharFn = null, edCapturando = false;
  const edAberta = () => !!(edOv && edOv.isConnected);
  function edFechar(){ if (edFecharFn) edFecharFn(); }
  async function abrirEdCfg(alvoIn, foco){
    if (edAberta()) return;
    fecharCfg(); fecharMenu();
    const en = E(), es = en.esc, toast = t => en.toast(t);
    let alvo = typeof alvoIn === "string" ? alvoIn : "";
    edOv = document.createElement("div"); edOv.id = "edCfg"; edOv.className = "edOv on";
    edOv.innerHTML = '<div class="edJan edCarr" role="dialog" aria-modal="true" aria-label="Configurações"><p>Carregando configurações…</p></div>';
    document.body.appendChild(edOv);
    const anterior = document.activeElement;
    let escH = null;
    edFecharFn = () => {
      if (escH) document.removeEventListener("keydown", escH, true);
      edCapturando = false; edFecharFn = null;
      const ov = edOv; edOv = null; if (ov) ov.remove();
      try { if (anterior && anterior.focus && anterior.isConnected) anterior.focus({preventScroll: true}); } catch (e) {}
    };
    escH = e => { if (e.key === "Escape" && !edCapturando) { e.preventDefault(); e.stopPropagation(); edFechar(); } };
    document.addEventListener("keydown", escH, true);
    edOv.addEventListener("click", e => { if (e.target === edOv) edFechar(); });
    let c = {};
    try { const {j} = await jsonDe("/api/config" + (alvo ? "?aparelho=" + encodeURIComponent(alvo) : "")); c = j && typeof j === "object" ? j : {}; } catch (e) { c = {}; }
    if (!edOv) return;                                    // fechada enquanto carregava
    if (!Object.keys(c).length) { edOv.querySelector(".edJan").innerHTML = '<p>Não foi possível carregar as configurações. Verifique a conexão com o servidor e tente novamente.</p><button type="button" class="edBtn" data-ed="fechar">' + ICO_X + 'Fechar</button>';
      edOv.querySelector('[data-ed="fechar"]').addEventListener("click", edFechar); return; }
    const ap = window.__APARELHO__ || null;
    const remoto = c.servidor === false || (c.servidor === undefined && !!ap && ap.servidor === false);
    if (remoto) alvo = "";                               // aparelho da rede só edita as dele
    const soPrefs = remoto || !!alvo;
    const pers = c.personalizado && typeof c.personalizado === "object" ? c.personalizado : {};
    const ROT_PERS = {toastDuration: "duração dos avisos", proibidos: "termos proibidos", teclasPersonalizadas: "teclas de atalho"};
    const listaPers = Object.keys(ROT_PERS).filter(k => pers[k]).map(k => ROT_PERS[k]);
    const apTxt = c.aparelho && c.aparelho.texto ? String(c.aparelho.texto) : "";
    const int0 = (v, p) => { const n = parseInt(v, 10); return isFinite(n) ? n : p; };
    const td0 = int0(c.toastDuration, 5000), jh0 = int0(c.janelaCorrecaoHoraMin, 180);
    const pr0 = (Array.isArray(c.proibidos) ? c.proibidos : []).map(String);
    let tl = teclasOk(Array.isArray(c.teclasPersonalizadas) ? c.teclasPersonalizadas : (alvo ? [] : teclas));
    const normT = a => JSON.stringify(teclasOk(a).map(t => [t.tecla, t.comando, t.acao]));
    const tl0 = normT(tl), apelido0 = String((c.aparelho && c.aparelho.apelido) || "").trim();
    const titulo = alvo ? "Preferências do aparelho" : (remoto ? "Minhas preferências" : "Editar configurações");
    const sub = alvo ? "Aparelho: <b>" + es(apTxt || "?") + "</b> — valem só para ele e são aplicadas na tela dele imediatamente."
      : remoto ? "Válidas somente para este aparelho" + (apTxt ? " (" + es(apTxt) + ")" : "") + " — os outros não são afetados. Nome do sistema, intervalo, log, janela de correção e ícone só podem ser alterados no computador do servidor ou como administrador."
      : "Padrão de todos os aparelhos (cada um pode ter as suas preferências). Avançado: config.json.";
    const campo = (rot, html, extra) => `<div class="edCampo"${extra || ""}><label class="edRot">${rot}</label>${html}</div>`;
    const nota = t => ` <span class="edNota">${t}</span>`;
    const srvCampos = soPrefs ? "" :
      campo("Nome do sistema", `<input type="text" id="edAppName" class="edIn" maxlength="80" placeholder="ex.: Minha Loja" value="${es(c.appName || "")}">`) +
      `<div class="edPar">` +
      campo("Intervalo de atualização automática (ms)", `<input type="number" id="edPoll" class="edIn" min="100" step="50" value="${int0(c.pollInterval, 100)}">`) +
      campo("Máx. linhas de log interno", `<input type="number" id="edLog" class="edIn" min="100" step="100" value="${int0(c.maxLogLines, 1000)}">`) + `</div>` +
      campo(`Janela de correção de horário (min)${nota("gerenciais com hora no futuro ou entre 3 min e este tempo atrás passam a usar a hora atual; mais antigas são ignoradas")}`,
        `<div class="edLinha"><input type="number" id="edJanela" class="edIn" min="5" max="720" step="5" value="${jh0}"><button type="button" class="edBtn" data-ed="janPadrao" title="Restaurar a janela padrão (3 horas)">${ICO_VOLTA}Padrão (3h)</button></div>`) +
      campo(`Ícone do sistema (favicon)${nota("aba do navegador e bandeja; o logo dos painéis é trocado à parte, em Configurações → Trocar o logo")}`,
        `<div class="edLinha"><input type="text" id="edFav" class="edIn" placeholder="Caminho do arquivo ou vazio para o padrão" value="${es(c.favicon || "")}"><button type="button" class="edBtn" data-ed="favEscolher" title="Selecionar um arquivo de imagem do computador">${ICO_PASTA}Procurar</button><input type="file" id="edFavArq" accept=".png,.ico,.jpg,.jpeg" hidden></div>` +
        `<div class="edInfo" id="edFavInfo">${c.favicon ? "Atual: " + es(c.favicon) : "Usando o favicon.png padrão da pasta do sistema."}</div>`);
    edOv.innerHTML = `<div class="edJan" role="dialog" aria-modal="true" aria-labelledby="edTit">` +
      `<div class="edCab"><div class="edCabTx"><h2 id="edTit">${titulo}</h2><p class="edSub">${sub}</p>` +
      (soPrefs ? `<p class="edSub" id="edPers">${listaPers.length ? "Próprias: " + es(listaPers.join(", ")) + "." : "Seguindo o padrão do servidor."}</p>` : "") +
      `</div><button type="button" class="edBtn" data-ed="fechar">${ICO_X}Fechar</button></div>` +
      `<div class="edCorpo">` +
      (soPrefs ? campo(`${alvo ? "Nome do aparelho" : "Nome deste aparelho"}${nota("apelido para reconhecer na lista de aparelhos e no log" + (c.aparelho && c.aparelho.nome ? " — o nome real “" + es(c.aparelho.nome) + "” não muda" : " — não muda o nome real do aparelho"))}`,
        `<input type="text" id="edApelido" class="edIn" maxlength="40" autocomplete="off" placeholder="ex.: Celular do Caixa 1" value="${es(apelido0)}">`) : "") +
      srvCampos +
      campo("Duração das mensagens de aviso (ms)", `<div class="edLinha"><input type="number" id="edToast" class="edIn" min="500" max="60000" step="500" value="${td0}"><button type="button" class="edBtn" data-ed="toastPadrao" title="Restaurar a duração padrão (5 segundos)">${ICO_VOLTA}Padrão (5s)</button></div>`) +
      campo(`Termos proibidos${nota("um por linha — oculta as vendas com esses produtos; listas coladas em outro formato são ajustadas automaticamente")}`,
        `<textarea id="edProib" class="edIn edTa" spellcheck="false"></textarea><div class="edInfo" id="edProibCont" aria-live="polite"></div>` +
        (soPrefs ? `<div class="edLinha edLinhaE"><button type="button" class="edBtn" data-ed="prImportar" title="Troca a lista deste aparelho pela lista padrão do servidor">${ICO_BAIXAR}Importar do servidor</button><button type="button" class="edBtn" data-ed="prJuntar" title="Acrescenta à lista deste aparelho os termos do servidor que ainda não estão nela">${ICO_MAIS}Juntar com os do servidor</button></div>` : ""), ' id="edCampoProib"') +
      campo(`Teclas de atalho${nota("tecla → executa o comando na caixa de busca")}`,
        `<div class="edInfo">Aceita F1 a F12, Insert, Delete, Home, End, PageUp, PageDown e combinações com Ctrl e Alt. Clique em “Gravar tecla” e pressione a tecla desejada. O comando aceita todos os coringas da busca.</div>` +
        `<div id="edTeclas" class="edTeclas"></div><div class="edLinha edLinhaE"><button type="button" class="edBtn" data-ed="teclaNova">${ICO_MAIS}Adicionar atalho</button></div>`) +
      (soPrefs || !DG() ? "" : campo(`Descontos por grupo${nota("desconto máximo de cada grupo de produtos do sistema; as vendas acima do limite ganham um alerta e aparecem na área Descontos")}`, `<div id="edDgRaiz"></div>`)) +
      (PIN() && PIN().mostrarAcesso && PIN().mostrarAcesso() ? campo("Administrador", `<div id="edAdmRaiz"></div>`) : "") +
      (soPrefs || !PIN() ? "" : campo(`PIN de acesso${nota("protege o acesso pela rede; alterado no computador do servidor ou pelo administrador")}`, `<div id="edPinRaiz"></div>`)) +
      (soPrefs || !ATU() ? "" : campo(`Atualização automática${nota("procura uma versão nova do sistema e instala em segundo plano, sem perguntar; só no computador do servidor ou como administrador")}`, `<div id="edAtuRaiz"></div>`)) +
      (soPrefs
        ? `<div class="edLinha edLinhaE"><button type="button" class="edBtn" data-ed="restaurar"${listaPers.length ? "" : " disabled"}>${ICO_VOLTA}Voltar ao padrão do servidor</button></div>`
        : campo("Aparelhos da rede", `<label class="edChk"><input type="checkbox" id="edTodos"><span>Aplicar a duração dos avisos, os proibidos e as teclas a TODOS os aparelhos (apaga as preferências próprias deles)</span></label>` +
          `<div class="edLinha"><select id="edApSel" class="edIn"><option value="">Editar as preferências de um aparelho conectado…</option></select><button type="button" class="edBtn" data-ed="apEditar" disabled>Editar</button></div>`)) +
      `</div><div class="edPe"><button type="button" class="edBtn edSalvar" data-ed="salvar">${ICO_SALVAR}<span>${soPrefs ? "Salvar preferências" : "Salvar configurações"}</span></button>` +
      `<div class="edAutor">Central de Relatórios FDB — criado e mantido por Ruda Gabriel</div></div></div>`;
    const J = s => edOv.querySelector(s);
    // Descontos por grupo: a lista de grupos é a que o banco devolveu na última geração do relatório.
    if (PIN() && PIN().acesso && J("#edAdmRaiz")) { try { PIN().acesso(J("#edAdmRaiz"), {classeBotao: "edBtn"}); } catch (e) { /* a janela segue sem a seção */ } }
    if (!soPrefs && PIN() && J("#edPinRaiz")) { try { PIN().editor(J("#edPinRaiz"), {classeInput: "edIn", classeBotao: "edBtn"}); } catch (e) { /* a janela segue sem a seção */ } }
    if (!soPrefs && ATU() && J("#edAtuRaiz")) { try { ATU().editor(J("#edAtuRaiz"), {classeInput: "edIn", classeBotao: "edBtn"}); } catch (e) { /* a janela segue sem a seção */ } }
    let dgEd = null;
    if (!soPrefs && DG() && J("#edDgRaiz")) {
      try { dgEd = DG().editor(J("#edDgRaiz"), c.limitesDesconto, {classeInput: "edIn", classeBotao: "edBtn", grupos: (en0() && en0().dados && en0().dados.gruposProduto) || [], diagnostico: (en0() && en0().dados && en0().dados.gruposDiag) || null, fonte: (en0() && en0().dados && en0().dados.gruposFonte) || ""}); } catch (e) { dgEd = null; }
    }
    // Proibidos: contador e ajuste do formato ao colar e ao sair do campo (como no clássico).
    const ta = J("#edProib"), cont = J("#edProibCont"); ta.value = pr0.join("\n");
    let prAviso = "";
    const prPintar = r => { const n = r.lista.length;
      let t = n === 0 ? "Nenhum termo adicionado" : (n === 1 ? "1 termo adicionado" : n + " termos adicionados"); let cls = "";
      if (r.valores) t += " (" + r.valores + (r.valores === 1 ? " filtro" : " filtros") + " de valor)";
      if (r.excedente) { t += " — limite de " + PROIB_MAX() + ": os " + r.excedente + " últimos não serão salvos"; cls = "edErro"; }
      else if (prAviso) { t += " — " + prAviso; cls = "edOk"; }
      else if (r.alterado && r.motivos && r.motivos.length) { t += " — o formato será ajustado ao sair do campo"; cls = "edAtencao"; }
      cont.textContent = t; cont.className = "edInfo " + cls; };
    const prAplicar = () => { const r = formatarPr(ta.value); if (r.alterado) { ta.value = r.texto; prAviso = r.motivos && r.motivos.length ? "formato ajustado automaticamente (" + r.motivos.join(", ") + ")" : ""; } prPintar(r); return r.lista.slice(0, PROIB_MAX()); };
    ta.addEventListener("input", () => { prAviso = ""; prPintar(formatarPr(ta.value)); });
    ta.addEventListener("paste", () => setTimeout(prAplicar, 0));
    ta.addEventListener("blur", prAplicar);
    prAplicar();
    async function importarPr(modo){
      const bs = [J('[data-ed="prImportar"]'), J('[data-ed="prJuntar"]')]; bs.forEach(b => { if (b) b.disabled = true; });
      try {
        const {j} = await jsonDe("/api/proibidos-servidor");
        const srv = j && Array.isArray(j.proibidos) ? j.proibidos.map(s => String(s).trim()).filter(Boolean) : null;
        if (!srv) { toast("<b>Importar do servidor</b> · " + es((j && j.erro) || "Não foi possível ler a lista do servidor.")); return; }
        if (!srv.length) { toast("<b>Importar do servidor</b> · O servidor não tem termos proibidos no padrão."); return; }
        const atual = String(ta.value || "").split("\n").map(s => s.trim()).filter(Boolean); let nova, novos;
        if (modo === "juntar") { const tem = new Set(atual.map(s => s.toLowerCase())); const extra = srv.filter(s => { const k = s.toLowerCase(); if (tem.has(k)) return false; tem.add(k); return true; }); nova = atual.concat(extra); novos = extra.length; }
        else { nova = srv.slice(); novos = srv.filter(s => !atual.some(a => a.toLowerCase() === s.toLowerCase())).length; }
        if (nova.join("\n") === atual.join("\n")) { toast("<b>Importar do servidor</b> · A lista já está igual à do servidor."); return; }
        ta.value = nova.join("\n"); prAplicar();
        toast("<b>Importar do servidor</b> · " + (modo === "juntar" ? novos + (novos === 1 ? " termo acrescentado" : " termos acrescentados") : srv.length + (srv.length === 1 ? " termo importado" : " termos importados")) + ". Confira a lista e clique em Salvar.");
      } catch (e) { toast("<b>Importar do servidor</b> · Falha na conexão com o servidor."); }
      finally { bs.forEach(b => { if (b) b.disabled = false; }); }
    }
    // Teclas de atalho: tecla gravada, comando, ação e remover.
    const lstT = J("#edTeclas");
    let pararCaptura = null;
    function linhasTeclas(){
      if (pararCaptura) pararCaptura(true);
      lstT.innerHTML = tl.length ? "" : '<div class="edInfo">Nenhum atalho cadastrado.</div>';
      tl.forEach((t, i) => {
        const row = document.createElement("div"); row.className = "edTecla";
        const conhecida = ACOES.some(a => a.v === t.acao);
        const opts = ACOES.map(a => `<option value="${es(a.v)}"${a.v === t.acao ? " selected" : ""}>${es(a.r)}</option>`).join("") +
          (conhecida ? "" : `<option value="${es(t.acao)}" selected>${es("Ação não reconhecida: " + t.acao)}</option>`);
        row.innerHTML = `<input type="text" class="edIn edTk" readonly placeholder="Clique em Gravar" value="${es(t.tecla)}" title="Tecla de atalho" aria-label="Tecla de atalho">` +
          `<button type="button" class="edBtn edGrav">Gravar tecla</button>` +
          `<input type="text" class="edIn edCmd" maxlength="500" placeholder="ex.: [-proibidos,dinheiro]>150" value="${es(t.comando)}" title="Comando executado na caixa de busca ao pressionar a tecla (opcional se houver ação)" aria-label="Comando">` +
          `<select class="edIn edAc" title="Ação opcional disparada antes do comando" aria-label="Ação">${opts}</select>` +
          `<button type="button" class="edBtn edRem" title="Remover este atalho" aria-label="Remover este atalho">${ICO_X}</button>`;
        const tk = row.querySelector(".edTk"), gr = row.querySelector(".edGrav");
        row.querySelector(".edCmd").addEventListener("input", e => { t.comando = e.target.value; });
        row.querySelector(".edAc").addEventListener("change", e => { t.acao = e.target.value; });
        row.querySelector(".edRem").addEventListener("click", () => { tl.splice(i, 1); linhasTeclas(); });
        gr.addEventListener("click", () => {
          if (pararCaptura) { const era = pararCaptura.row === row; pararCaptura(true); if (era) return; }
          let tm = 0;
          const onKey = ev => {
            if (["Control", "Alt", "Shift", "Meta"].indexOf(ev.key) >= 0) return;
            ev.preventDefault(); ev.stopPropagation();
            if (ev.key === "Escape" && !ev.ctrlKey && !ev.altKey) { parar(true); return; }
            const k = String(ev.key || "");
            if (!teclaValida(k, ev.ctrlKey, ev.altKey)) { toast("<b>Tecla inválida</b> · Use F1 a F12, Insert, Delete, Home, End, PageUp, PageDown ou Ctrl/Alt com outra tecla."); parar(true); return; }
            const s = (ev.ctrlKey ? "Ctrl+" : "") + (ev.altKey ? "Alt+" : "") + k;
            if (tl.some((o, j) => j !== i && String(o.tecla || "").toLowerCase() === s.toLowerCase())) { toast("<b>Tecla já usada</b> · " + es(s) + " já está atribuída a outro atalho."); parar(true); return; }
            t.tecla = s; tk.value = s; parar(false);
          };
          const parar = cancel => { document.removeEventListener("keydown", onKey, true); clearTimeout(tm); edCapturando = false; pararCaptura = null;
            gr.textContent = "Gravar tecla"; gr.classList.remove("on"); tk.classList.remove("on"); if (cancel) tk.value = t.tecla || ""; };
          parar.row = row; pararCaptura = parar; edCapturando = true;
          gr.textContent = "Aguardando…"; gr.classList.add("on"); tk.classList.add("on"); tk.value = "";
          document.addEventListener("keydown", onKey, true);
          tm = setTimeout(() => parar(true), 8000);
        });
        lstT.appendChild(row);
      });
    }
    linhasTeclas();
    // Aparelhos da rede (só no computador do servidor).
    const apSel = J("#edApSel"), apEd = J('[data-ed="apEditar"]');
    if (apSel && apEd) {
      jsonDe("/api/dispositivos").then(({j}) => {
        if (!apSel.isConnected) return;
        const l = j && Array.isArray(j.dispositivos) ? j.dispositivos.filter(x => x && x.chavePreferencias) : [];
        if (!l.length) { apSel.options[0].textContent = "Nenhum aparelho conectado agora"; return; }
        l.forEach(x => { const o = document.createElement("option"); o.value = String(x.chavePreferencias);
          o.textContent = (x.apelido ? "“" + x.apelido + "” — " : "") + (x.nome ? x.nome + " — " : "") + (x.ip || "") + " — " + [x.tipo, x.modelo].filter(Boolean).join(" ") +
            (Array.isArray(x.preferenciasProprias) && x.preferenciasProprias.length ? " (próprias: " + x.preferenciasProprias.join(", ") + ")" : " (padrão)");
          apSel.appendChild(o); });
      }).catch(() => { if (apSel.isConnected) apSel.options[0].textContent = "Não foi possível listar os aparelhos"; });
      apSel.addEventListener("change", () => { apEd.disabled = !apSel.value; });
    }
    // Ícone do sistema: arquivo escolhido é enviado ao salvar (até 2 MB, como no clássico).
    const MAX_FAV = 2 * 1024 * 1024, favArq = J("#edFavArq");
    if (favArq) favArq.addEventListener("change", () => {
      const f = favArq.files && favArq.files[0], info = J("#edFavInfo"); if (!f) return;
      if (f.size > MAX_FAV) { favArq.value = ""; info.textContent = "Arquivo muito grande (" + Math.round(f.size / 1024) + " KB) — máximo permitido: " + Math.round(MAX_FAV / 1024) + " KB."; toast("<b>Ícone muito grande</b> · Escolha um arquivo de até " + Math.round(MAX_FAV / 1024) + " KB."); return; }
      info.textContent = "Arquivo selecionado: " + f.name + " (" + Math.round(f.size / 1024) + " KB) — será enviado ao salvar."; J("#edFav").value = "";
    });
    const btnSalvar = J('[data-ed="salvar"]'), rotSalvar = soPrefs ? "Salvar preferências" : "Salvar configurações";
    const ocupado = (sim, txt) => { btnSalvar.disabled = sim; btnSalvar.querySelector("span").textContent = sim ? (txt || "Salvando…") : rotSalvar; };
    async function salvar(){
      if (pararCaptura) pararCaptura(true);
      const v = id => { const el = J(id); return el ? String(el.value || "").trim() : ""; };
      const td = parseInt(v("#edToast"), 10), pr = prAplicar();
      if (!(td >= 500 && td <= 60000)) { toast("<b>Erro</b> · A duração dos avisos deve estar entre 500 e 60.000 ms."); return; }
      const semTecla = tl.filter(t => !String(t.tecla || "").trim() && (t.comando || t.acao)).length;
      let corpo = {};
      if (!soPrefs) {
        const an = v("#edAppName"), pi = parseInt(v("#edPoll"), 10), ml = parseInt(v("#edLog"), 10), jh = parseInt(v("#edJanela"), 10);
        if (!an) { toast("<b>Erro</b> · O nome do sistema não pode estar vazio."); return; }
        if (!(pi >= 100)) { toast("<b>Erro</b> · O intervalo mínimo é de 100 ms."); return; }
        if (!(ml >= 100)) { toast("<b>Erro</b> · O log deve ter, no mínimo, 100 linhas."); return; }
        if (!(jh >= 5 && jh <= 720)) { toast("<b>Erro</b> · A janela de correção de horário deve estar entre 5 e 720 minutos."); return; }
        let dgVal = null;
        if (dgEd) { const rd = dgEd.coletar(); if (!rd.ok) { toast("<b>Erro</b> · " + es(rd.erro)); try { rd.foco.focus(); } catch (e) {} return; } dgVal = rd.valor; }
        corpo = {appName: an, pollInterval: pi, maxLogLines: ml, favicon: v("#edFav"), toastDuration: td, janelaCorrecaoHoraMin: jh, proibidos: pr, teclasPersonalizadas: teclasOk(tl), aplicarTodos: !!(J("#edTodos") && J("#edTodos").checked)};
        if (dgVal) corpo.limitesDesconto = dgVal;
      } else {
        const apv = J("#edApelido") ? String(J("#edApelido").value || "").replace(/\s+/g, " ").trim().slice(0, 40) : apelido0;
        if (apv !== apelido0) corpo.apelido = apv;
        if (td !== td0) corpo.toastDuration = td;
        if (JSON.stringify(pr.map(String)) !== JSON.stringify(pr0)) corpo.proibidos = pr;
        if (normT(tl) !== tl0) corpo.teclasPersonalizadas = teclasOk(tl);
        if (!Object.keys(corpo).length) { toast("<b>Preferências</b> · Nada foi alterado."); edFechar(); return; }
      }
      ocupado(true);
      try {
        const f = !soPrefs && favArq && favArq.files && favArq.files[0];
        if (f) {
          ocupado(true, "Enviando o ícone…");
          try { const {j} = await jsonDe("/api/upload-favicon", {method: "POST", headers: {"Content-Type": "application/octet-stream"}, body: await f.arrayBuffer()});
            if (j && j.ok) corpo.favicon = ""; else toast("<b>Aviso — ícone</b> · " + es((j && j.erro) || "Falha no envio; o ícone anterior será mantido."));
          } catch (e) { toast("<b>Aviso — ícone</b> · Não foi possível enviar o ícone; as demais configurações serão salvas."); }
          ocupado(true);
        }
        const {r, j} = await jsonDe("/api/config" + (alvo ? "?aparelho=" + encodeURIComponent(alvo) : ""), {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(corpo)});
        if (!j || !j.ok) { ocupado(false); toast("<b>Erro ao salvar</b> · " + es(erroDe(r, j, "Falha desconhecida."))); return; }
        if (!alvo) {
          if (corpo.toastDuration !== undefined) window.__TOAST_MS = Math.max(500, td);
          if (corpo.teclasPersonalizadas !== undefined) teclas = teclasOk(corpo.teclasPersonalizadas);
          if (corpo.proibidos !== undefined && window.BUSCA) { const antes = BUSCA.lista().join("\n"); BUSCA.proibidos(pr); if (BUSCA.lista().join("\n") !== antes) E().render(); }
          if (corpo.limitesDesconto !== undefined && DG()) { try { DG().configurar(corpo.limitesDesconto); E().render(); atualizarDescontos(); } catch (e) {} }
        }
        const aviso = semTecla ? " " + semTecla + (semTecla === 1 ? " atalho sem tecla gravada foi descartado." : " atalhos sem tecla gravada foram descartados.") : "";
        if (remoto) toast("<b>Preferências salvas</b> · " + (corpo.apelido !== undefined && Object.keys(corpo).length === 1 ? (corpo.apelido ? "Este aparelho agora se chama “" + es(corpo.apelido) + "”." : "Apelido removido.") : "Valem só para este aparelho.") + aviso);
        else if (alvo) toast("<b>Preferências do aparelho salvas</b> · As alterações já foram aplicadas na tela do aparelho." + aviso);
        else toast("<b>Configurações salvas</b> · " + (corpo.aplicarTodos ? "Padrão aplicado a todos os aparelhos. " : "") + "O relatório será atualizado em breve." + aviso);
        edFechar();
      } catch (e) { ocupado(false); toast("<b>Erro de rede</b> · Falha na conexão com o servidor."); }
    }
    async function restaurar(){
      const b = J('[data-ed="restaurar"]'); if (b) b.disabled = true;
      try { const {r, j} = await jsonDe("/api/config" + (alvo ? "?aparelho=" + encodeURIComponent(alvo) : ""), {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({restaurar: true})});
        if (j && j.ok) { if (!alvo) aplicarPrefsTela(); toast("<b>Preferências</b> · " + (alvo ? "O aparelho voltou ao padrão do servidor." : "Este aparelho voltou ao padrão do servidor.")); edFechar(); }
        else { if (b) b.disabled = false; toast("<b>Erro</b> · " + es(erroDe(r, j, "Falha desconhecida."))); }
      } catch (e) { if (b) b.disabled = false; toast("<b>Erro de rede</b> · Falha na conexão com o servidor."); }
    }
    edOv.querySelector(".edJan").addEventListener("click", e => {
      const b = e.target.closest("[data-ed]"); if (!b || b.disabled) return; const a = b.dataset.ed;
      if (a === "fechar") edFechar();
      else if (a === "salvar") salvar();
      else if (a === "restaurar") restaurar();
      else if (a === "toastPadrao") J("#edToast").value = 5000;
      else if (a === "janPadrao") J("#edJanela").value = 180;
      else if (a === "favEscolher") { if (favArq) favArq.click(); }
      else if (a === "prImportar") importarPr("substituir");
      else if (a === "prJuntar") importarPr("juntar");
      else if (a === "teclaNova") { tl.push({tecla: "", comando: "", acao: ""}); linhasTeclas(); const g = lstT.querySelectorAll(".edGrav"); if (g.length) g[g.length - 1].click(); }
      else if (a === "apEditar") { const ch = apSel && apSel.value; if (!ch) return; edFechar(); setTimeout(() => abrirEdCfg(ch), 60); }
    });
    if (foco === "proibidos") { const cp = J("#edCampoProib"); if (cp) cp.scrollIntoView({block: "start"}); ta.focus({preventScroll: true}); }
    else { const f = J("#edApelido") || J("#edAppName") || J('[data-ed="fechar"]'); if (f) f.focus({preventScroll: true}); }
  }
  // Preferências deste aparelho mudaram (salvas aqui ou pelo computador do servidor):
  // relê as teclas de atalho (o motor relê a duração dos avisos e os proibidos).
  function aplicarPrefsTela(){
    fetch("/api/preferencias", {cache: "no-store", credentials: "same-origin"}).then(r => r.json()).then(d => {
      if (d && d.ok && d.prefs && Array.isArray(d.prefs.teclasPersonalizadas)) teclas = teclasOk(d.prefs.teclasPersonalizadas);
    }).catch(() => {});
  }
  // Ação da tecla no painel (valores do relatório clássico). Devolve false só para um valor
  // desconhecido (config.json editado à mão).
  const COPIA_ACAO = {"click:#aCopiarTudo": "tudo", "click:#aCopiarTudoItens": "itens", "click:#aCopiarSemDinheiro": "semDinheiro", "click:#aCopiarGerencial": "gerencial"};
  function acaoPainel(v){
    v = String(v || "").trim(); if (!v) return true;
    if (COPIA_ACAO[v]) { copiar(COPIA_ACAO[v]); return true; }
    if (v === "click:#aAjuda") { abrirAjuda(); return true; }
    if (v === "click:#btnModalPeriodo") { abrirPeriodo(); return true; }
    if (v === "click:#atualizar") { atualizar(); return true; }
    if (v === "click:#btnCelular") { abrirQr(); return true; }
    if (v === "click:#aLimpar") { const b = $("#btnLimpar"); if (b && !b.disabled) b.click(); return true; }
    if (v === "click:#aProibidos") { abrirEdCfg("", "proibidos"); return true; }
    if (v === "click:#btnTema") { abrirMenu(); return true; }
    if (v === "tema:proximo" || v === "tema:anterior") {
      const l = TM.paineis; if (l.length < 2) return true;
      const i = Math.max(0, l.findIndex(p => p.id === TM.atual)), n = l[(i + (v === "tema:proximo" ? 1 : -1) + l.length) % l.length];
      if (n && n.id !== TM.atual) irPainel(n.id); return true;
    }
    if (v === "click:#aVendedores") { const ab = $('[data-aba="equipe"]'); if (ab && innerWidth <= 820) ab.click(); const vb = $("#vends"); if (vb) vb.scrollIntoView({block: "nearest"}); return true; }
    const m = /^radio:tipoBusca:(\w+)$/.exec(v);
    if (m && TIPO_ACAO[m[1]]) { const b = $('.seg [data-tipo="' + TIPO_ACAO[m[1]] + '"]') || $('[data-tipo="' + TIPO_ACAO[m[1]] + '"]'); if (b) b.click(); return true; }
    return false;
  }
  function teclasInit(){
    document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-ed-abrir]"); if (!b) return; e.preventDefault(); e.stopPropagation(); abrirEdCfg(""); });
    document.addEventListener("keydown", e => {
      if (!teclas.length || edAberta() || janelaAberta() || e.repeat) return;
      const ae = document.activeElement;
      if (ae && ae.id !== "q" && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT" || ae.isContentEditable)) return;
      const s = teclaDoEvento(e); if (!s) return;
      const t = teclas.find(x => x.tecla.toLowerCase() === s.toLowerCase()); if (!t) return;
      e.preventDefault(); e.stopPropagation();
      const en = E(), es = en.esc, okAcao = acaoPainel(t.acao), cmd = String(t.comando || "").trim();
      if (cmd || okAcao) { const q = $("#q"); if (q) { q.value = cmd; en.st.q = cmd; en.render(); try { q.dispatchEvent(new Event("input", {bubbles: true})); } catch (er) {} } }
      // Como no clássico, a busca sempre recebe o comando (vazio limpa a busca); a única exceção é a ação
      // que o painel não tem, para não apagar a busca sem fazer nada.
      en.toast("<b>Atalho " + es(t.tecla) + "</b> · " + (cmd ? es(cmd) : (t.acao ? (okAcao ? "Ação executada." : "") : "Busca limpa.")) +
        (okAcao ? "" : (cmd ? " " : "") + "A ação “" + es(rotAcao(t.acao)) + "” não é reconhecida."));
    }, true);
  }

  // ── Ferramentas do relatório clássico (v1.9.0) ──────────────────────────────────────────
  // Copiar (tudo, com itens, sem dinheiro, só gerencial e a venda aberta), coringas da busca,
  // gerar por período, abrir no celular (QR code), atualizar, duplicatas e auto-teste — com o
  // mesmo texto, as mesmas regras e as mesmas escolhas salvas do relatório clássico (o servidor
  // embute a lógica dele em window.BUSCA). Servidor antigo, sem essas funções: avisa para reiniciar.
  const janelas = [];
  const janelaAberta = () => janelas.length > 0;
  // Janela no padrão dos painéis (a mesma da janela de configurações): título, texto, corpo e rodapé.
  function janela(o){
    if (document.getElementById(o.id)) return null;
    fecharCfg(); fecharMenu();
    const ov = document.createElement("div"); ov.id = o.id; ov.className = "edOv on";
    ov.innerHTML = `<div class="edJan${o.cls ? " " + o.cls : ""}" role="dialog" aria-modal="true" aria-labelledby="${o.id}T">` +
      `<div class="edCab"><div class="edCabTx"><h2 id="${o.id}T">${o.titulo}</h2>${o.sub !== undefined ? `<p class="edSub">${o.sub}</p>` : ""}</div>` +
      `<button type="button" class="edBtn" data-j="fechar">${ICO_X}Fechar</button></div>` +
      `<div class="edCorpo">${o.corpo || ""}</div>${o.pe ? `<div class="edPe">${o.pe}</div>` : ""}</div>`;
    document.body.appendChild(ov); janelas.push(ov);
    const antes = document.activeElement;
    const esc = e => { if (e.key === "Escape" && janelas[janelas.length - 1] === ov) { e.preventDefault(); e.stopPropagation(); fechar(); } };
    function fechar(){
      document.removeEventListener("keydown", esc, true);
      const i = janelas.indexOf(ov); if (i >= 0) janelas.splice(i, 1);
      ov.remove(); if (o.aoFechar) try { o.aoFechar(); } catch (e) {}
      try { if (antes && antes.focus && antes.isConnected) antes.focus({preventScroll: true}); } catch (e) {}
    }
    document.addEventListener("keydown", esc, true);
    ov.addEventListener("click", e => { if (e.target === ov) fechar(); });
    ov.querySelector('[data-j="fechar"]').addEventListener("click", fechar);
    const f = ov.querySelector(o.foco || '[data-j="fechar"]'); if (f) try { f.focus({preventScroll: true}); } catch (e) {}
    return {ov, fechar, J: s => ov.querySelector(s)};
  }
  const semRecurso = nome => { E().toast("<b>" + E().esc(nome) + "</b> · " + E().esc(MSG_REINICIAR)); };
  // Área de transferência: a API do navegador só existe em endereço seguro (https ou localhost);
  // pelo IP da rede usa a cópia clássica (textarea + execCommand), como no relatório clássico.
  function copiarTexto(txt){
    const reserva = () => { try {
      const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      document.body.appendChild(ta); ta.focus({preventScroll: true}); ta.select(); ta.setSelectionRange(0, ta.value.length);
      document.execCommand("copy"); ta.remove(); } catch (e) {} };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(reserva); else reserva(); } catch (e) { reserva(); }
  }
  // Vendas da lista (com busca, tipo, vendedor, pagamento e caixa), na ordem do relatório.
  const vendasDaLista = () => E().filtradas().filter(x => x.raw).sort((a, b) => a.ri - b.ri).map(x => x.raw);
  const vendSel = () => { const v = E().st.vend; return v && v !== "(sem vendedor)" ? v : ""; };
  const COPIAS = {
    tudo: {r: "Copiar tudo", ok: "Conteúdo completo (com dinheiro)."},
    itens: {r: "Copiar tudo + itens", ok: "Conteúdo completo + itens."},
    semDinheiro: {r: "Copiar sem dinheiro", ok: "Vendas em dinheiro não incluídas."},
    gerencial: {r: "Copiar só gerencial", ok: "Somente os números das gerenciais."}
  };
  function copiar(modo){
    const B = window.BUSCA, en = E(); if (!B || !B.copia) { semRecurso("Copiar"); return; }
    let l = vendasDaLista(), txt = "";
    if (modo === "semDinheiro") l = l.filter(x => !B.copia.temDinheiro(x));
    if (modo === "gerencial") txt = B.copia.gerencial(l, vendSel());
    else txt = B.copia.texto(l, modo === "itens", vendSel());
    if (!txt) { en.toast("<b>Copiar</b> · Nenhuma venda " + (modo === "gerencial" ? "gerencial " : "") + "na lista para copiar."); return; }
    copiarTexto(txt); en.toast("<b>Copiado</b> · " + COPIAS[modo].ok);
  }
  function abrirCopiar(){
    const j = janela({id: "jCopiar", titulo: "Copiar", sub: "Vendas da lista (com a busca e os filtros atuais) para a área de transferência.",
      corpo: `<div class="edAcoes">${Object.keys(COPIAS).map(k => `<button type="button" class="edBtn edAcao" data-copia="${k}">${ICO_COPIA}${COPIAS[k].r}</button>`).join("")}</div>`, foco: "[data-copia]"});
    if (!j) return;
    j.ov.addEventListener("click", e => { const b = e.target.closest("[data-copia]"); if (!b) return; j.fechar(); copiar(b.dataset.copia); });
  }
  // Copiar a venda aberta no detalhe: com itens, sem itens ou só o número da gerencial.
  function copiarVenda(id, modo){
    const B = window.BUSCA, en = E(); if (!B || !B.copia) { semRecurso("Copiar"); return; }
    const x = en.vendas.find(v => v.id === id); if (!x || !x.raw) return;
    if (modo === "ger") { copiarTexto(String(x.raw.numero || "")); en.toast("<b>Copiado</b> · Somente gerencial."); return; }
    copiarTexto((x.raw.vendedor || "(sem vendedor)") + ":\n" + B.copia.linha(x.raw, modo === "itens"));
    en.toast("<b>Copiado</b> · " + (modo === "itens" ? "Linha (com itens)." : "Linha (sem itens)."));
  }
  // Coringas da busca (a mesma lista do relatório clássico).
  function abrirAjuda(){
    const B = window.BUSCA, es = E().esc; if (!B || !Array.isArray(B.ajuda)) { semRecurso("Coringas"); return; }
    janela({id: "jAjuda", titulo: "Coringas disponíveis", sub: "Use no campo de busca para filtrar por valor, horário e/ou excluir termos.", cls: "edLarga",
      corpo: `<div class="edAjuda">${B.ajuda.map(([k, v]) => k ? `<div class="edAjL"><code>${es(k)}</code><span>${es(v)}</span></div>` : `<div class="edAjS">${es(v)}</div>`).join("")}</div>`});
  }
  // Gerar por período: abre este mesmo painel com o intervalo (?i=&f=), como o clássico abre /periodo.
  function abrirPeriodo(){
    const p = n => String(n).padStart(2, "0"), d = new Date(), hoje = d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
    const q = new URLSearchParams(location.search), ok = v => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
    const i0 = ok(q.get("i")) ? q.get("i") : hoje, f0 = ok(q.get("f")) ? q.get("f") : hoje;
    const j = janela({id: "jPeriodo", titulo: "Gerar por período", sub: "Informe o intervalo de datas desejado.", cls: "edEstreita",
      corpo: `<div class="edCampo"><label class="edRot" for="jPerI">Data inicial</label><input type="date" id="jPerI" class="edIn" value="${i0}" max="${hoje}"></div>` +
        `<div class="edCampo"><label class="edRot" for="jPerF">Data final</label><input type="date" id="jPerF" class="edIn" value="${f0}" max="${hoje}"></div>` +
        `<div class="edErro" id="jPerE" role="alert" hidden></div>` +
        (ok(q.get("i")) ? `<div class="edLinha edLinhaE"><button type="button" class="edBtn" data-per="hoje">${ICO_VOLTA}Voltar para hoje</button></div>` : ""),
      pe: `<button type="button" class="edBtn edSalvar" data-per="gerar">${ICO_CAL}<span>Gerar relatório</span></button>`, foco: "#jPerI"});
    if (!j) return;
    const base = "/painel/" + encodeURIComponent(TM.atual || "") + "/";
    j.ov.addEventListener("click", e => {
      const b = e.target.closest("[data-per]"); if (!b) return;
      if (b.dataset.per === "hoje") { location.assign(base); return; }
      const ini = j.J("#jPerI").value, fim = j.J("#jPerF").value;
      const recusa = !ok(ini) || !ok(fim) ? "Informe as duas datas." : ini > fim ? "A data final não pode ser anterior à data inicial." : fim > hoje ? "A data final não pode ser posterior a hoje." : "";
      const av = j.J("#jPerE"); av.textContent = recusa; av.hidden = !recusa;
      if (recusa) return;
      b.disabled = true; b.querySelector("span").textContent = "Gerando o relatório…";
      location.assign(ini === hoje && fim === hoje ? base : base + "?i=" + ini + "&f=" + fim);
    });
  }
  // Abrir no celular: o mesmo QR code do clássico (na loja e, com o Tailscale, fora da loja).
  function abrirQr(){
    const j = janela({id: "jQr", titulo: "Abrir no celular", sub: "Aponte a câmera do celular para o código.", cls: "edEstreita",
      corpo: `<div class="cfgZ edQrAbas" role="tablist" aria-label="Onde o celular está"><button type="button" role="tab" data-qr="loja" aria-pressed="true">Na loja (Wi-Fi)</button><button type="button" role="tab" data-qr="fora" aria-pressed="false">Fora da loja</button></div>` +
        `<div class="cfgZ edQrAbas" id="jQrTs" role="group" aria-label="Endereço do Tailscale" hidden><button type="button" data-qr-ts="1" aria-pressed="true">Nome (fixo)</button><button type="button" data-qr-ts="ip" aria-pressed="false">IP</button></div>` +
        `<div class="edQr"><img id="jQrImg" alt="QR code do endereço do relatório" src="/qr.svg?t=${Date.now()}"></div>` +
        `<div class="edQrUrl mn" id="jQrUrl">${E().esc(location.origin + "/")}</div>` +
        `<button type="button" class="edBtn edAcao" data-qr="copiar">${ICO_COPIA}Copiar o endereço</button>` +
        `<p class="edInfo" id="jQrDica"></p>`});
    if (!j) return;
    const DICA_LOJA = "O celular precisa estar no <b>mesmo Wi-Fi</b> desta máquina. Também é possível digitar o endereço no navegador do celular.";
    const DICA_FORA = "Funciona em qualquer lugar (4G, outro Wi-Fi) com o app <b>Tailscale</b> ligado no celular, na <b>mesma conta</b> desta máquina. Rede privada e criptografada: somente os seus aparelhos têm acesso.";
    const DICA_SEM = "<b>Para acessar fora da loja:</b> instale o <b>Tailscale</b> nesta máquina e no celular e entre com a <b>mesma conta</b> nos dois; depois, abra esta janela novamente.";
    const dados = {url: location.origin + "/", externo: null, nome: null, ip: null};
    let ts = "1";   // fora da loja: QR do nome do Tailscale (fixo) ou do IP
    const img = j.J("#jQrImg");
    img.addEventListener("error", () => { img.style.display = "none"; j.J("#jQrDica").textContent = "Não foi possível gerar o QR code. Verifique se o servidor está em execução."; });
    img.addEventListener("load", () => { img.style.display = ""; });
    let aba = "loja";
    const mostrar = a => { aba = a;
      j.ov.querySelectorAll('[data-qr="loja"],[data-qr="fora"]').forEach(b => b.setAttribute("aria-pressed", b.dataset.qr === a ? "true" : "false"));
      const dois = a === "fora" && !!(dados.nome && dados.ip), tsBox = j.J("#jQrTs");
      tsBox.hidden = !dois; if (!dois) ts = dados.nome || !dados.ip ? "1" : "ip";
      tsBox.querySelectorAll("[data-qr-ts]").forEach(b => b.setAttribute("aria-pressed", b.dataset.qrTs === ts ? "true" : "false"));
      const end = a === "fora" ? (ts === "ip" ? (dados.ip || dados.externo) : dados.externo) : dados.url;
      j.J(".edQr").style.display = end ? "" : "none"; j.J("#jQrUrl").textContent = end || ""; j.J('[data-qr="copiar"]').style.display = end ? "" : "none";
      if (end) img.src = "/qr.svg?" + (a === "fora" ? "externo=" + ts + "&" : "") + "t=" + Date.now();
      j.J("#jQrDica").innerHTML = a === "fora" ? (end ? DICA_FORA : DICA_SEM) : DICA_LOJA; };
    mostrar("loja");
    jsonDe("/api/qr").then(({j: r}) => { if (r && r.url) dados.url = String(r.url); dados.externo = r && r.externo ? String(r.externo) : null;
      dados.nome = r && r.externoNome ? String(r.externoNome) : null; dados.ip = r && r.externoIP ? String(r.externoIP) : null; if (j.ov.isConnected) mostrar(aba); }).catch(() => {});
    j.ov.addEventListener("click", e => { const t = e.target.closest("[data-qr-ts]"); if (t) { ts = t.dataset.qrTs === "ip" ? "ip" : "1"; mostrar("fora"); return; }
      const b = e.target.closest("[data-qr]"); if (!b) return;
      if (b.dataset.qr === "copiar") { const u = j.J("#jQrUrl").textContent; if (u) { copiarTexto(u); E().toast("<b>Copiado</b> · Endereço do relatório: " + E().esc(u)); } }
      else mostrar(b.dataset.qr); });
  }
  // ── Atualizar (v1.10.0): lê o banco novamente, como o botão Atualizar do relatório clássico ──
  // Hoje: /atualizar descarta o relatório de hoje guardado no servidor; período: /atualizar?i=&f=
  // (servidor 2.36.0+) descarta só aquele período. Depois, o motor busca os dados novos sem
  // recarregar a página (filtros, busca e rolagem ficam como estão). O botão fica girando até a
  // carga terminar (PAINEL.carregou), com limite de 90 s.
  const ehPeriodo = () => (E().FONTE || "/").indexOf("/periodo?") === 0;
  let atualizando = 0;
  function atualizarFim(){
    atualizando = 0; const b = $("#btnAtualizar");
    if (b) { b.disabled = false; b.classList.remove("girando"); b.removeAttribute("aria-busy"); }
  }
  async function atualizar(){
    const en = E(); if (!en) return;
    if (atualizando && Date.now() - atualizando < 90000) return;
    atualizando = Date.now(); const b = $("#btnAtualizar"), meu = atualizando;
    if (b) { b.disabled = true; b.classList.add("girando"); b.setAttribute("aria-busy", "true"); }
    const per = ehPeriodo(), url = per ? "/atualizar" + en.FONTE.slice("/periodo".length) : "/atualizar";
    let ok = true;
    try { const r = await fetch(url, {cache: "no-store", credentials: "same-origin", redirect: "manual"}); ok = r.type === "opaqueredirect" || r.ok || (r.status >= 300 && r.status < 400); }
    catch (e) { ok = false; }
    if (!ok) { atualizarFim(); en.toast("<b>Atualizar</b> · Falha na conexão com o servidor. Tente novamente."); return; }
    en.toast("<b>Atualizar</b> · " + (per ? "Atualizando os dados do período…" : "Atualizando os dados de hoje…"));
    en.recarregarDados();
    setTimeout(() => { if (atualizando === meu) atualizarFim(); }, 90000);
  }
  const ICO_ATU = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';
  // O botão entra na barra do topo de todos os painéis, logo antes de Configurações.
  function botaoAtualizar(){
    if ($("#btnAtualizar")) return;
    const cfgB = $("#btnCfg"), nav = (cfgB && cfgB.parentNode) || $(".top .lk") || $(".lk"); if (!nav) return;
    const b = document.createElement("button"); b.type = "button"; b.id = "btnAtualizar";
    b.title = ehPeriodo() ? "Atualizar os dados deste período (lê o banco novamente)" : "Atualizar os dados de hoje (lê o banco novamente)";
    b.setAttribute("aria-label", "Atualizar os dados");
    b.innerHTML = ICO_ATU + '<span class="lkTxt">Atualizar</span>';
    b.addEventListener("click", e => { e.stopPropagation(); atualizar(); });
    nav.insertBefore(b, cfgB && cfgB.parentNode === nav ? cfgB : null);
  }
  // ── Descontos acima do permitido (v1.11.0) ──────────────────────────────────────────────
  // Botão "Descontos" no topo da lista de vendas (só quando há vendas acima do limite do grupo) e a janela que
  // reúne todas elas; o alerta na linha e no detalhe vem de dgAn(). A política é editada em Editar configurações.
  let dgRender = null;
  function atualizarDescontos(){
    const D = DG(), b = $("#btnDesc"); let n = 0;
    try { n = D && D.ativo() ? D.contar() : 0; } catch (e) { n = 0; }
    if (b) { b.hidden = n === 0; const i = b.querySelector("i"); if (i) i.textContent = n ? "(" + n + ")" : ""; }
    if (dgRender) dgRender();
  }
  function abrirDescontos(){
    const D = DG(), en = E(), es = en.esc;
    if (!D) { semRecurso("Descontos"); return; }
    if (!D.ativo() || !D.contar()) { en.toast("<b>Descontos</b> · Nenhuma venda com item acima do desconto permitido."); return; }
    let lista = [], filtro = "";
    const j = janela({id: "jDesc", titulo: "Descontos acima do permitido", sub: "", corpo: '<div id="jDgCorpo" class="dgCorpo"></div>', aoFechar: () => { dgRender = null; }});
    if (!j) return;
    const cartao = (e, k) => {
      const v = e.venda, x = en.vendas.find(y => y.raw === v);
      return `<div class="dgSale" role="button" tabindex="0" data-k="${k}">` +
        `<div class="dgSaleHead"><span class="dgTipo"><i class="tg" style="--c:${COR[x ? x.t : ""] || "#94a3b8"}">${es(SIG[x ? x.t : ""] || (x ? x.t : ""))}</i></span><span class="mn dgNum">${es(v.numero || "")}</span>` +
        `<span class="mn dgHora">${es(String(v.hora || "").slice(0, 5))}</span><span class="dgVend">${es(v.vendedor || "")}</span><span class="mn dgTot">${es(en.fmt(v.total || 0))}</span></div>` +
        `<ul class="dgItens">${e.an.acima.map(i => `<li>${D.svg(13)}<span class="dgItDesc">${es(i.desc)}</span><span class="dgGrp">${es(i.grupo)}</span>` +
          `<span class="mn dgPct">${es(D.fmtPct(i.pct))}% <small>(limite ${es(D.fmtPct(i.max))}%)</small></span><span class="mn dgExc">excede ${es(en.fmt(i.excesso))}</span></li>`).join("")}</ul></div>`;
    };
    const render = () => {
      const r = D.resumo();
      if (!r.vendas) { j.fechar(); return; }
      if (filtro && !r.porVendedor.some(x => x.nome === filtro)) filtro = "";
      lista = r.lista.filter(e => !filtro || String(e.venda.vendedor || "(sem vendedor)") === filtro);
      const sub = j.J(".edSub"); if (sub) sub.textContent = r.vendas + (r.vendas === 1 ? " venda" : " vendas") + " com " + r.itens + (r.itens === 1 ? " item" : " itens") + " acima do limite do grupo. Desconto a mais que o permitido: " + en.fmt(r.excesso) + ". Clique numa venda para ver os detalhes.";
      const chips = r.porVendedor.length > 1 ? `<div class="dgChips" role="group" aria-label="Filtrar por vendedor"><button type="button" class="dgChip${filtro ? "" : " on"}" data-v="">Todos (${r.vendas})</button>` +
        r.porVendedor.map(x => `<button type="button" class="dgChip${filtro === x.nome ? " on" : ""}" data-v="${es(x.nome)}">${es(x.nome)} (${x.qtd})</button>`).join("") + `</div>` : "";
      j.J("#jDgCorpo").innerHTML = chips + `<div class="dgLista">${lista.map(cartao).join("")}</div>`;
    };
    const abrirVenda = el => {
      const e = lista[Number(el.getAttribute("data-k"))], x = e && en.vendas.find(y => y.raw === e.venda); if (!x) return;
      j.fechar(); setTimeout(() => en.abrir(x.id, null), 80);
    };
    j.ov.addEventListener("click", e => {
      const ch = e.target.closest && e.target.closest(".dgChip"); if (ch) { filtro = ch.getAttribute("data-v") || ""; render(); return; }
      const c = e.target.closest && e.target.closest(".dgSale"); if (c) abrirVenda(c);
    });
    j.ov.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("dgSale")) { e.preventDefault(); abrirVenda(e.target); } });
    dgRender = render; render();
  }
  // ── Duplicatas: as mesmas escolhas (salvas neste navegador) do relatório clássico ────────
  const ROT_ESC = {fiscal: d => "manter apenas " + window.BUSCA.duplicatas.rotDoc(d), todas: () => "manter as duas", gerencial: d => "manter apenas a " + window.BUSCA.duplicatas.rotOrigem(d)};
  let dupDepois = new Set(), dupAuto = false, dupRender = null;
  const dupLista = () => { const D = window.BUSCA && BUSCA.duplicatas; return D ? {todas: D.todas(), pend: D.pendentes().filter(d => !dupDepois.has(D.chave(d)) && !D.escolha(d))} : {todas: [], pend: []}; };
  function abrirDuplicatas(destaque){
    const B = window.BUSCA, D = B && B.duplicatas, en = E(), es = en.esc; if (!D) { semRecurso("Duplicatas"); return; }
    const j = janela({id: "jDup", titulo: "Duplicatas", sub: "Gerenciais convertidas em NFC-e/NF-e e NFC-e reemitidas como NF-e. Por padrão, o documento final prevalece (a origem fica fora da lista e da soma).", cls: "edLarga", corpo: '<div id="jDupC"></div>'});
    if (!j) return;
    const linha = (d, decidida) => {
      const doc = D.rotDoc(d), origem = D.rotOrigem(d), atual = decidida ? D.escolha(d) : null;
      const motivo = d.criterio === "itens" ? "mesmo valor/data e mesmos itens" + (d.diffMin != null ? ", +" + d.diffMin + " min" : "") : "mesmo valor/data/vendedor" + (d.diffMin != null ? ", +" + d.diffMin + " min" : "");
      const bt = (esc_, txt) => `<button type="button" class="edBtn${atual === esc_ ? " on" : ""}" data-dup-esc="${esc_}"${atual === esc_ ? ' aria-pressed="true"' : ""}>${atual === esc_ ? ICO_OK : ""}${es(txt)}</button>`;
      return `<div class="edDup" data-chave="${es(D.chave(d))}" data-dec="${decidida ? 1 : 0}">` +
        `<div class="edDupT"><i class="edDupN ${d._tipo === "confirmado" ? "edOkB" : "edAtB"}">${d._tipo === "confirmado" ? "confirmado" : "provável"}</i>` +
        `<b>${es(origem + " " + d.gerencial)}</b> → <b>${es(doc + " " + d.docNumero)}</b>` +
        (Number(d.total) > 0 ? ` <span class="edInfo">${es(en.fmt(Number(d.total)))}${d.vendedor ? " · " + es(d.vendedor) : ""}</span>` : "") + `</div>` +
        `<div class="edInfo">${es(motivo)}${atual ? " · escolha salva: " + es(ROT_ESC[atual](d)) : ""}</div>` +
        `<div class="edLinha edLinhaE">${bt("fiscal", "Manter apenas " + doc)}${bt("todas", "Manter as duas")}${bt("gerencial", "Manter apenas a " + origem)}` +
        (decidida ? "" : `<button type="button" class="edBtn" data-dup-esc="depois">Perguntar depois</button>`) + `</div></div>`;
    };
    const render = () => {
      const {todas, pend} = dupLista(), mt = D.manterTodas();
      const dec = todas.filter(d => D.escolha(d));
      j.J("#jDupC").innerHTML = `<button type="button" class="edBtn edAcao" data-dup-todas>${mt ? "Desativar “manter todas”" : "Manter todas as duplicatas"}</button>` +
        `<div class="edRot">Aguardando decisão (${pend.length})</div>` +
        (pend.length ? pend.map(d => linha(d, false)).join("") : `<p class="edInfo">Nenhuma duplicata pendente de decisão.${mt ? " O modo “manter todas” está ativo: toda duplicata sem escolha salva é exibida e somada automaticamente." : ""}</p>`) +
        (dec.length ? `<div class="edRot">Já decididas (${dec.length}) — clique em outra opção para trocar</div>` + dec.map(d => linha(d, true)).join("") : "");
      if (destaque) { const el = [...j.ov.querySelectorAll(".edDup")].find(x => x.dataset.chave === destaque); if (el) { el.scrollIntoView({block: "nearest"}); el.classList.add("edDestaque"); } destaque = ""; }
    };
    render(); dupRender = () => { if (j.ov.isConnected) render(); else dupRender = null; };
    j.ov.addEventListener("click", e => {
      const t = e.target.closest("[data-dup-todas]");
      if (t) { const ligar = !D.manterTodas(); D.manterTodas(ligar); en.recarregarDados(); setTimeout(render, 400);
        en.toast("<b>Duplicatas</b> · " + (ligar ? "Todas as duplicatas sem escolha salva passam a ser exibidas e somadas." : "Modo “manter todas” desativado.")); return; }
      const b = e.target.closest("[data-dup-esc]"); if (!b) return;
      const item = b.closest(".edDup"), ch = item && item.dataset.chave, d = D.todas().find(x => D.chave(x) === ch); if (!d) return;
      const esc_ = b.dataset.dupEsc;
      if (esc_ === "depois") { dupDepois.add(ch); render(); return; }
      if (D.escolha(d) === esc_) return;
      D.salvar(d, esc_); en.recarregarDados();
      en.toast("<b>Duplicatas</b> · Escolha aplicada: " + es(ROT_ESC[esc_](d)) + ".");
      setTimeout(() => { if (j.ov.isConnected) { destaque = ch; render(); } }, 500);
    });
  }
  // ── Auto-teste: o resultado do servidor + a conferência da tela (mesmas regras do clássico) ──
  let autoTodos = [], autoVerif = 0;
  function autoCalcular(dados){
    const B = window.BUSCA, A = B && B.autoteste;
    const srv = dados && dados.autoteste && Array.isArray(dados.autoteste.achados) ? dados.autoteste.achados : [];
    autoVerif = (dados && dados.autoteste && Number(dados.autoteste.verificacoes)) || 0;
    let tela = []; try { tela = A ? A.tela() : []; } catch (e) { tela = []; }
    autoTodos = srv.map(a => ({nivel: a.nivel, codigo: a.codigo, msg: a.msg, origem: "servidor"})).concat(tela.map(a => ({nivel: a.nivel, codigo: a.codigo, msg: a.msg, origem: "navegador"})));
    const alertas = autoTodos.filter(a => a.nivel !== "info");
    // Aviso só quando o conjunto de alertas muda (mesma memória do relatório clássico).
    if (!A) return;
    const chave = A.chaveVisto + String((dados && dados.data) || ""), assin = alertas.map(a => a.codigo + ":" + a.msg).join("|");
    let ant = null; try { ant = localStorage.getItem(chave); } catch (e) {}
    if (!alertas.length) { try { localStorage.removeItem(chave); } catch (e) {} return; }
    if (ant === assin) return;
    try { localStorage.setItem(chave, assin); } catch (e) {}
    const crit = alertas.filter(a => a.nivel === "critico").length;
    const txt = alertas.length === 1 ? (crit ? "Crítico: " : "") + alertas[0].msg : alertas.length + " alertas (" + crit + " crítico(s)). Abra Configurações → Auto-teste para ver.";
    E().toast("<b>Auto-teste</b> · " + E().esc(txt.length > 220 ? txt.slice(0, 217) + "…" : txt));
  }
  function abrirAutoteste(){
    const es = E().esc, ord = {critico: 0, aviso: 1, info: 2}, rot = {critico: "crítico", aviso: "aviso", info: "informativo"};
    const itens = autoTodos.slice().sort((a, b) => (ord[a.nivel] || 2) - (ord[b.nivel] || 2));
    janela({id: "jAuto", titulo: "Auto-teste", sub: es(autoVerif) + " verificações no servidor + conferência da tela. Executado automaticamente a cada atualização.", cls: "edLarga",
      corpo: itens.length ? itens.map(a => `<div class="edDup"><div class="edDupT"><i class="edDupN ${a.nivel === "critico" ? "edErB" : a.nivel === "aviso" ? "edAtB" : "edInB"}">${es(rot[a.nivel] || a.nivel)}</i><b>${es(a.codigo)}</b> <span class="edInfo">(${es(a.origem)})</span></div><div>${es(a.msg)}</div></div>`).join("")
        : '<p class="edInfo">Nenhum problema encontrado nesta geração.</p>'});
  }
  // Itens da seção Ferramentas (menu Configurações), com as contagens atuais.
  function ferramentasHtml(){
    const es = E().esc, dup = dupLista(), al = autoTodos.filter(a => a.nivel !== "info").length;
    const per = /[?&]i=\d{4}-\d{2}-\d{2}/.test(location.search);
    return `<button type="button" data-fer="periodo">Gerar por período</button>` +
      `<button type="button" data-fer="atualizar">${per ? "Atualizar os dados do período" : "Atualizar os dados de hoje"}</button>` +
      (per ? `<button type="button" data-fer="hoje">Voltar para hoje</button>` : "") +
      `<button type="button" data-fer="qr" class="cfgSoPc">Abrir no celular (QR code)</button>` +
      (dgContar() ? `<button type="button" data-fer="desc">Descontos acima do permitido (${es(dgContar())})</button>` : "") +
      (dup.todas.length ? `<button type="button" data-fer="dup">Duplicatas${dup.pend.length ? " (" + es(dup.pend.length) + " pendente" + (dup.pend.length === 1 ? "" : "s") + ")" : ""}</button>` : "") +
      `<button type="button" data-fer="auto">Auto-teste${al ? " (" + es(al) + (al === 1 ? " alerta" : " alertas") + ")" : ""}</button>`;
  }
  function acaoFerramenta(a){
    if (a === "periodo") abrirPeriodo(); else if (a === "hoje") location.assign("/painel/" + encodeURIComponent(TM.atual || "") + "/");
    else if (a === "atualizar") atualizar(); else if (a === "qr") abrirQr(); else if (a === "dup") abrirDuplicatas(""); else if (a === "auto") abrirAutoteste(); else if (a === "desc") abrirDescontos();
  }
  // Dados novos (motor): auto-teste e, na primeira carga, as duplicatas pendentes (como no clássico).
  function carregou(dados){
    if (atualizando) atualizarFim();
    atualizarDescontos();
    autoCalcular(dados);
    if (dupRender) dupRender();
    if (!dupAuto) { dupAuto = true; if (dupLista().pend.length && !edAberta() && !janelaAberta() && !$("#ov.on")) setTimeout(() => abrirDuplicatas(""), 600); }
    const f = cfgM && cfgM.querySelector(".cfgFer"); if (f) f.innerHTML = ferramentasHtml();
  }
  // Bandeja → Configurações / Gerar por período (SSE navigate-hash), e ?cfgAparelho= (Dispositivos).
  function hash(h){ if (h === "config") abrirEdCfg(""); else if (h === "periodo") abrirPeriodo(); }
  function ferramentasInit(){
    document.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest("[data-fer],[data-tb],[data-cp],.dupChip"); if (!b) return;
      if (b.matches(".dupChip")) { e.preventDefault(); e.stopPropagation(); abrirDuplicatas(b.dataset.dup || ""); return; }
      e.preventDefault(); e.stopPropagation();
      if (b.dataset.fer) { fecharCfg(); acaoFerramenta(b.dataset.fer); }
      else if (b.dataset.tb === "copiar") abrirCopiar(); else if (b.dataset.tb === "ajuda") abrirAjuda(); else if (b.dataset.tb === "descontos") abrirDescontos();
      else if (b.dataset.cp) copiarVenda(b.dataset.id || "", b.dataset.cp);
    }, true);
    // Insert ou CapsLock+P: [proibidos]; Delete: [-proibidos] — com o tipo Gerencial e todos os
    // vendedores, como no relatório clássico. Na busca, o Delete só vira atalho no fim do texto.
    document.addEventListener("keydown", e => {
      const k = String(e.key || ""), ins = k === "Insert", del = k === "Delete", capsP = k.toLowerCase() === "p" && e.getModifierState && e.getModifierState("CapsLock");
      if (!ins && !del && !capsP) return;
      if (e.ctrlKey || e.altKey || e.metaKey || edAberta() || janelaAberta() || $("#ov.on")) return;
      if (teclas.some(t => t.tecla.toLowerCase() === k.toLowerCase())) return;   // tecla personalizada tem prioridade
      const al = e.target, q = $("#q"); if (!q) return;
      if (al && (al.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(al.tagName || ""))) {
        if (al !== q || capsP) return;
        if (del && !(q.selectionStart === q.selectionEnd && q.selectionEnd >= String(q.value || "").length)) return;
      }
      e.preventDefault();
      const en = E(), termo = del ? "[-proibidos]" : "[proibidos]";
      let v = String(q.value || "").replace(del ? /\s*\[(proibidos|1p)\]\s*/ig : /\s*\[-(proibidos|p)\]\s*/ig, " ").trim();
      if (v.toLowerCase().indexOf(termo) < 0) v = (v + " " + termo).trim();
      if (!capsP) { en.st.vend = null; const g = $('.seg [data-tipo="Gerencial"]') || $('[data-tipo="Gerencial"]'); if (g) g.click(); }
      q.value = v; en.st.q = v; en.render(); try { q.dispatchEvent(new Event("input", {bubbles: true})); } catch (er) {}
      en.toast("<b>Filtro</b> · Filtro " + termo + " aplicado.");
    });
    // Bandeja → Dispositivos → Configurações do aparelho (/?cfgAparelho=CHAVE, no computador do servidor).
    try { const u = new URL(location.href), ch = u.searchParams.get("cfgAparelho");
      if (ch) { u.searchParams.delete("cfgAparelho"); try { history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch (e) {}
        const ap = window.__APARELHO__; if (/^([a-f0-9]{32}|ip:[0-9A-Za-z.:%-]{2,60})$/.test(ch) && !(ap && ap.servidor === false)) setTimeout(() => abrirEdCfg(ch), 500); }
    } catch (e) {}
  }

  function temaInit(){
    if (TM.atual && ehPainel(TM.atual)) salvarPainel(TM.atual); // o painel aberto passa a ser o escolhido
    cfgInit(); teclasInit(); ferramentasInit(); botaoAtualizar();
    const b = $("#btnTema"); if (!b) return;
    b.addEventListener("click", e => { e.stopPropagation(); if (menu && menu.classList.contains("on")) fecharMenu(); else abrirMenu(); });
    document.addEventListener("click", e => { if (menu && menu.classList.contains("on") && !menu.contains(e.target)) fecharMenu(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && menu && menu.classList.contains("on")) { e.stopPropagation(); fecharMenu(); b.focus(); } }, true);
    addEventListener("resize", fecharMenu);
  }

  // Regiões com rolagem recebem foco de teclado (WCAG 2.1.1); só quando de fato rolam, para não criar paradas inúteis.
  (() => {
    const alvos = Array.from(document.querySelectorAll(".tb-sc, .col.esq, .col.dir, #produtos, .lst"));
    if (!alvos.length) return;
    const marcar = () => alvos.forEach(e => {
      const rola = e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY);
      if (rola) { if (!e.hasAttribute("tabindex")) e.setAttribute("tabindex", "0"); }
      else if (e.getAttribute("tabindex") === "0") e.removeAttribute("tabindex");
    });
    if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(marcar); alvos.forEach(e => { ro.observe(e); if (e.firstElementChild) ro.observe(e.firstElementChild); }); }
    addEventListener("resize", marcar); setTimeout(marcar, 600); setInterval(marcar, 4000);
    // Redesenho do conteúdo (novas vendas, troca de aba): confere novamente no quadro seguinte, sem esperar o intervalo.
    if (typeof MutationObserver === "function") {
      let agendado = false;
      const mo = new MutationObserver(() => { if (agendado) return; agendado = true; requestAnimationFrame(() => { agendado = false; marcar(); }); });
      alvos.forEach(e => mo.observe(e, { childList: true, subtree: true }));
    }
  })();

  window.PAINEL = {fotosMudaram: carregarFotos, prefsMudaram: aplicarPrefsTela, recarregar: () => recLigada() && !edAberta() && !janelaAberta(), carregou, hash, limite: 400, card, vend, detail, ordenar, filtroExtra, intro, after, perfMudou: l => { cfgEstado(); if (cfg.perfMudou) cfg.perfMudou(l); }};
})();
