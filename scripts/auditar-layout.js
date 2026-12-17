"use strict";
// Auditoria de layout: mede, em 25 tamanhos de tela (celulares, tablets e computadores, em pé e deitados) e nas 7 telas
// (relatório clássico e 6 painéis), se a função "Descontos acima do permitido" fica encaixada e alinhada.
// Uso: npm run layout   (ou: node scripts/auditar-layout.js [--tamanho texto] [--pagina id] [--json arquivo])
//   --tamanho texto   só os tamanhos cujo nome contém o texto (ex.: cel-, tab-, pc-, 1194x834)
//   --pagina id       só uma tela (classico, relevo, relevo-escuro, comando, vidro, nitido, administrativo, operacional)
//   --json arquivo    grava a lista de problemas em um arquivo JSON
// Para cada tamanho e tela, abre a lista, a janela Descontos, o detalhe da venda e o editor da política e confere: rolagem
// lateral da página, janela dentro da tela, elementos cortados ou fora da área, textos cortados sem reticências, sobreposição
// entre elementos vizinhos, colunas desalinhadas entre as linhas, ícones fora do centro vertical e alvos de toque pequenos.
// Usa dados fictícios (nomes longos, valores grandes, várias linhas acima do limite) em um servidor temporário com o Firebird
// simulado de test/mock-firebird. Requisitos: Node.js 22 ou superior e o Playwright já instalado (não é dependência do projeto:
// "npm install --no-save playwright" e "npx playwright install chromium"). Não altera nenhum arquivo do projeto.
// Código de saída: 0 = nenhum problema; 1 = ao menos um problema ou erro de execução.
const fs = require("node:fs");
const a = require("../test/apoio");
let chromium;
try { ({ chromium } = require("playwright")); } catch (e) {
    console.error("O Playwright não está instalado nesta máquina. Instale-o sem alterar o package.json (\"npm install --no-save playwright\") e instale também o navegador (\"npx playwright install chromium\").");
    process.exit(1);
}
const argumento = nome => { const i = process.argv.indexOf(nome); return i >= 0 && process.argv[i + 1] ? String(process.argv[i + 1]) : ""; };
const SAIDA = argumento("--json"), FV = argumento("--tamanho"), FP = argumento("--pagina");

const VIEWPORTS = [
  // celulares em pé
  ["cel-320x568", 320, 568], ["cel-360x640", 360, 640], ["cel-375x667", 375, 667], ["cel-390x844", 390, 844], ["cel-412x915", 412, 915], ["cel-430x932", 430, 932],
  // celulares deitados
  ["cel-667x375", 667, 375], ["cel-844x390", 844, 390], ["cel-915x412", 915, 412],
  // tablets em pé
  ["tab-768x1024", 768, 1024], ["tab-820x1180", 820, 1180], ["tab-834x1194", 834, 1194], ["tab-1024x1366", 1024, 1366],
  // tablets deitados
  ["tab-1024x768", 1024, 768], ["tab-1133x744", 1133, 744], ["tab-1180x820", 1180, 820], ["tab-1194x834", 1194, 834], ["tab-1280x800", 1280, 800], ["tab-1366x1024", 1366, 1024],
  // computadores
  ["pc-1280x720", 1280, 720], ["pc-1366x768", 1366, 768], ["pc-1440x900", 1440, 900], ["pc-1536x864", 1536, 864], ["pc-1920x1080", 1920, 1080], ["pc-2560x1440", 2560, 1440]
].filter(v => !FV || v[0].includes(FV));
const PAGINAS = [
  ["classico", "/?classico=1"], ["relevo", "/painel/relevo/"], ["relevo-escuro", "/painel/relevo-escuro/"], ["comando", "/painel/comando/"],
  ["vidro", "/painel/vidro/"], ["nitido", "/painel/nitido/"], ["administrativo", "/painel/administrativo/"],
  ["operacional", "/painel/operacional/"]
].filter(p => !FP || p[0] === FP);

// ── Dados de teste: nomes longos, valores grandes e várias linhas acima do limite ─────────────────────
const nfce = [], alt = [], estoque = [];
const venda = (n, minAtras, vend, itens, total) => {
  nfce.push({ numero: String(71900 + n), hora: a.horaHaMin(minAtras), total, vendedor: vend });
  itens.forEach(it => { alt.push({ pedido: String(71900 + n), desc: it[0], qtd: it[1], total: it[2], codigo: it[3] }); });
};
venda(1, 90, "VENDEDOR COM NOME MUITO LONGO PARA TESTAR O CORTE", [["RACAO SUPER PREMIUM PARA CAES ADULTOS DE RACAS GRANDES SABOR CARNE E ARROZ 15 KG", 10, 10345.67, "1"], ["DESCONTO", 1, -3000], ["BRINQUEDO DE BORRACHA RESISTENTE MORDEDOR GRANDE", 2, 2000, "2"], ["DESCONTO", 1, -500]], 8845.67);
venda(2, 80, "VENDEDOR A", [["PETISCO SABOR ATUM", 10, 250, "3"], ["DESCONTO", 1, -150]], 100);
venda(3, 70, "VENDEDOR B", [["RACAO PREMIUM", 1, 200, "4"], ["DESCONTO", 1, -30], ["BANHO E TOSA", 1, 20, "5"]], 190);
venda(4, 60, "VENDEDOR B", [["PRODUTO LIVRE", 2, 300, "99"]], 300);
venda(5, 50, "VENDEDOR C", [["RACAO A", 1, 100, "1"], ["RACAO B", 1, 100, "1"], ["RACAO C", 1, 100, "1"], ["RACAO D", 1, 100, "1"], ["RACAO E", 1, 100, "1"], ["DESCONTO", 1, -60]], 440);
venda(6, 40, "VENDEDOR D", [["BOLA TENIS", 1, 100, "2"], ["DESCONTO", 1, -10]], 90);
venda(7, 30, "VENDEDOR A", [["RACAO FILHOTE", 1, 50, "1"], ["DESCONTO", 1, -20]], 30);
venda(8, 20, "VENDEDOR E", [["SERVICO", 1, 80, "5"]], 80);
[["1", "Rações"], ["2", "Brinquedos"], ["3", "Rações"], ["4", "Rações"], ["5", "Serviços"], ["99", "Outros"]].forEach(([codigo, grupo]) => estoque.push({ codigo, grupo }));
const POLITICA = { padraoPct: null, grupos: [{ nome: "Rações", maxPct: 10 }, { nome: "Brinquedos", maxPct: 5 }] };

// ── Verificações executadas no navegador ──────────────────────────────────────────────────────────
function medir(cfg) {
  const out = [];
  const add = (tipo, msg) => out.push(tipo + ": " + msg);
  const raiz = document.querySelector(cfg.raiz);
  if (!raiz) { add("ausente", "raiz " + cfg.raiz + " não encontrada"); return out; }
  const R = raiz.getBoundingClientRect();
  const nome = e => (e.id ? "#" + e.id : "") + "." + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\s+/).slice(0, 2).join(".");
  const vw = innerWidth, vh = innerHeight;
  const vis = e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  // 1) rolagem lateral da página
  const docW = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (docW > vw + 1) add("rolagem-lateral", "a página tem " + docW + "px de largura para uma tela de " + vw + "px");
  // 2) a janela cabe na tela
  if (cfg.janela) {
    const J = document.querySelector(cfg.janela);
    if (J) { const r = J.getBoundingClientRect(); if (r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5) add("janela-fora-da-tela", nome(J) + " em " + Math.round(r.left) + "," + Math.round(r.top) + " a " + Math.round(r.right) + "," + Math.round(r.bottom) + " (tela " + vw + "x" + vh + ")"); }
  }
  // 3) elementos fora da área de conteúdo, textos cortados e rolagem interna indevida
  // Textos só para leitores de tela (caixa de 1 px, cortada de propósito) não entram nas medições.
  const oculto = e => { const r = e.getBoundingClientRect(); return r.width <= 1.5 && r.height <= 1.5; };
  const todos = [raiz, ...raiz.querySelectorAll("*")].filter(e => vis(e) && !oculto(e));
  todos.forEach(e => {
    if (e.closest("svg") && e.tagName !== "svg") return;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    // clip: o ancestral rolável/oculto mais próximo
    let anc = e.parentElement, clip = null;
    while (anc && anc !== document.body) { const o = getComputedStyle(anc); if (o.display !== "contents" && /(hidden|auto|scroll|clip)/.test(o.overflowX)) { clip = anc; break; } anc = anc.parentElement; }   // display:contents não tem caixa e não corta nada
    if (clip && e !== raiz && getComputedStyle(clip).textOverflow !== "ellipsis" && !cfg.ignorar.some(q => clip.matches(q) || e.matches(q))) {
      const c = clip.getBoundingClientRect(), pad = 1.5;
      if (/(hidden|clip)/.test(getComputedStyle(clip).overflowX) && !/(auto|scroll)/.test(getComputedStyle(clip).overflowX) && (r.right > c.right + pad || r.left < c.left - pad) && !e.closest("[data-aceita-corte]"))
        add("cortado-pelo-contêiner", nome(e) + " passa " + Math.round(Math.max(r.right - c.right, c.left - r.left)) + "px de " + nome(clip));
    }
    const rolaX = e.scrollWidth - e.clientWidth;
    if (rolaX > 1.5 && cs.overflowX !== "visible" && !/(auto|scroll)/.test(cs.overflowX) && cs.textOverflow !== "ellipsis" && e.clientWidth > 0 && !cfg.ignorar.some(s => e.matches(s)))
      add("texto-cortado", nome(e) + " tem " + e.scrollWidth + "px de conteúdo em " + e.clientWidth + "px");
    if (/(auto|scroll)/.test(cs.overflowX) && rolaX > 1.5 && cfg.semRolagemX.some(s => e.matches(s))) add("rolagem-lateral-interna", nome(e) + " rola " + rolaX + "px na horizontal");
    if (cs.textOverflow === "ellipsis" && rolaX > 1.5 && cfg.contarReticencias) out.push("info-reticencias: " + nome(e) + " (" + (e.textContent || "").trim().slice(0, 30) + ")");
  });
  // 4) sobreposição entre irmãos de contêineres de linha
  cfg.linhas.forEach(sel => {
    raiz.querySelectorAll(sel).forEach(c => {
      const f = [...c.children].filter(vis);
      for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
        const A = f[i].getBoundingClientRect(), B = f[j].getBoundingClientRect();
        const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
        if (ix > 2 && iy > 2) add("sobreposição", nome(c) + ": " + nome(f[i]) + " e " + nome(f[j]) + " (" + Math.round(ix) + "x" + Math.round(iy) + "px)");
      }
    });
  });
  // 5) alinhamento entre linhas: mesma coluna = mesma posição (centro nas centralizadas, borda direita nos valores, borda esquerda nos textos)
  (cfg.colunas || []).forEach(c => {
    const grupos = new Map();
    raiz.querySelectorAll(c.sel).forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect(); const chave = Math.round(r.width) + "|" + (c.agrupaPor ? c.agrupaPor(e) : ""); (grupos.get("g") || grupos.set("g", []).get("g")).push({ e, r }); });
    const lista = grupos.get("g") || [];
    if (lista.length < 2) return;
    const ref = c.modo === "centro" ? l => (l.r.left + l.r.right) / 2 : c.modo === "direita" ? l => l.r.right : l => l.r.left;
    const vals = lista.map(ref), min = Math.min(...vals), max = Math.max(...vals);
    if (max - min > 1.5) add("desalinhado", c.nome + ": posições entre " + Math.round(min) + " e " + Math.round(max) + "px (" + lista.length + " linhas)");
  });
  // 6) ícones centralizados na vertical em relação ao texto vizinho
  (cfg.icones || []).forEach(p => {
    raiz.querySelectorAll(p.ico).forEach(ic => {
      if (!vis(ic)) return;
      const lin = ic.closest(p.linha); if (!lin) return;
      const alvo = lin.querySelector(p.texto); if (!alvo || !vis(alvo)) return;
      const A = ic.getBoundingClientRect(), B = alvo.getBoundingClientRect();
      const d = Math.abs((A.top + A.bottom) / 2 - (B.top + B.bottom) / 2);
      // texto de várias linhas: o ícone acompanha a primeira
      const lh = parseFloat(getComputedStyle(alvo).lineHeight) || 16, uma = B.height <= lh * 1.6;
      if (uma && d > 3) add("ícone-fora-do-centro", p.nome + ": " + d.toFixed(1) + "px de diferença na vertical");
    });
  });
  // 7) tamanho mínimo dos alvos de toque (celular e tablet)
  if (cfg.toque) (cfg.alvos || []).forEach(s => raiz.querySelectorAll(s).forEach(e => { if (!vis(e)) return; const r = e.getBoundingClientRect(); if (r.height < 28 || r.width < 28) add("alvo-pequeno", nome(e) + " " + Math.round(r.width) + "x" + Math.round(r.height) + "px"); }));
  return out;
}

(async () => {
  const d = a.montarPasta({ limitesDesconto: POLITICA }, { nfce, alt, estoque });
  const srv = await a.iniciarServidor(d);
  // espera a geração com os grupos
  for (let i = 0; i < 60; i++) { const t = await (await fetch(srv.base + "/")).text(); if (/"grupo":"Rações"/.test(t)) break; await a.esperar(400); }
  const b = await chromium.launch();
  const problemas = []; const cob = { janelaVendas: 0, janelaItens: 0, detalhe: 0, editor: 0, estados: 0 };
  const CFG_BASE = { ignorar: ["#btnVend", ".luz", ".so-completo", ".vd-s", ".vd", ".tdItemChip", ".itensChip", "td", ".c-itens", ".c-it", ".lv>span", "[class^='c-']", ".k", ".v", ".kv", "h3", ".tbAc button"], semRolagemX: [".dgCorpo", ".mbody", ".edCorpo", ".dgLista", ".dgSale", ".itensDetalheScroll", ".det"], linhas: [".dgSaleHead", ".dgItens li", ".dgLinha"], contarReticencias: false };
  for (const [vn, w, h] of VIEWPORTS) {
    const toque = w < 1100 || h < 700 && w < 1000;
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: toque, hasTouch: toque, deviceScaleFactor: 1 });
    await c.addInitScript(() => { try { localStorage.setItem("fdb_recarga_auto", "0"); localStorage.setItem("fdb_perf", "completo"); } catch (e) {} });
    for (const [pn, url] of PAGINAS) {
      const classico = pn === "classico";
      const reg = (estado, lista) => lista.filter(x => !x.startsWith("info-")).forEach(x => problemas.push({ vp: vn, pagina: pn, estado, problema: x }));
      const p = await c.newPage();
      const erros = []; p.on("pageerror", e => erros.push(String(e.message).slice(0, 160)));
      try {
        await p.goto(srv.base + url);
        await p.waitForSelector(classico ? "tbody tr, #cards > *" : "#feed [data-id]", { state: "attached", timeout: 25000 });
        await a.esperar(700);
        const idBtn = classico ? "#btnDescontos" : "#btnDesc";
        // A) lista
        const mA = await p.evaluate(medir, { ...CFG_BASE, raiz: "body", toque,
          colunas: [], icones: [{ nome: "alerta na lista", ico: ".tdItemAlerta svg, .dgAl svg, .cardAlerta svg", linha: ".tdItemsWrap, .lv, .cardHead", texto: ".tdItemDesc, .c-it, .cardNum" }], alvos: [idBtn] });
        reg("lista", mA);
        const btnOk = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return "ausente"; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (e.hidden || cs.display === "none") return "oculto"; return (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) ? "fora da tela " + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.right) + "," + Math.round(r.bottom) : "ok"; }, idBtn);
        if (btnOk !== "ok") problemas.push({ vp: vn, pagina: pn, estado: "lista", problema: "botão Descontos: " + btnOk });
        const nAlertas = await p.evaluate(() => document.querySelectorAll(".tdItemAlerta, #feed .dgAl, .cardAlerta").length);
        if (nAlertas < 4) problemas.push({ vp: vn, pagina: pn, estado: "lista", problema: "alertas visíveis na lista: " + nAlertas + " (esperado 6 vendas acima do limite; a lista pode estar virtualizada)" });
        // B) janela Descontos
        if (btnOk === "ok") {
          await p.locator(idBtn).click({ timeout: 8000 });
          await p.waitForSelector(classico ? "#ovDesc.on .dgSale" : "#jDesc .dgSale", { timeout: 8000 });
          await a.esperar(450);
          const mB = await p.evaluate(medir, { ...CFG_BASE, raiz: classico ? "#ovDesc .modal" : "#jDesc .edJan", janela: classico ? "#ovDesc .modal" : "#jDesc .edJan", toque,
            colunas: [{ nome: "tipo", sel: ".dgSaleHead .dgTipo", modo: "centro" }, { nome: "número", sel: ".dgSaleHead .dgNum", modo: "centro" }, { nome: "hora", sel: ".dgSaleHead .dgHora", modo: "centro" }, { nome: "vendedor", sel: ".dgSaleHead .dgVend", modo: "esquerda" }, { nome: "total", sel: ".dgSaleHead .dgTot", modo: "direita" },
              { nome: "item", sel: ".dgItens .dgItDesc", modo: "esquerda" }, { nome: "grupo", sel: ".dgItens .dgGrp", modo: "centro" }, { nome: "percentual", sel: ".dgItens .dgPct", modo: "centro" }, { nome: "excesso", sel: ".dgItens .dgExc", modo: "direita" }],
            icones: [{ nome: "ícone do item", ico: ".dgItens li .dgIco", linha: "li", texto: ".dgItDesc" }], alvos: [".dgChip", ".dgSale"], contarReticencias: true });
          reg("janela", +(/(\d+)x\d+$/.exec(vn) || [])[1] <= 680 ? mB.filter(x => !/^desalinhado: (grupo|percentual)/.test(x)) : mB);   // até 680 px o grupo e o percentual ficam em colunas próprias (esquerda e direita), de propósito cob.janelaVendas += await p.locator(classico ? "#ovDesc .dgSale" : "#jDesc .dgSale").count(); cob.janelaItens += await p.locator(classico ? "#ovDesc .dgItens li" : "#jDesc .dgItens li").count(); cob.estados++;
          // Sobreposição entre os elementos de uma mesma linha de item (um texto por cima do outro).
          const sobre = await p.evaluate(() => {
            let n = 0;
            document.querySelectorAll(".dgItens li").forEach(li => {
              const r = Array.from(li.children).map(c => c.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
              for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
                if (Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left) > 1 && Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top) > 1) n++;
              }
            });
            return n;
          });
          if (sobre) problemas.push({ vp: vn, pagina: pn, estado: "janela", problema: "textos sobrepostos nas linhas de item: " + sobre });
          // C) detalhe da venda
          await p.locator(classico ? "#ovDesc .dgSale" : "#jDesc .dgSale").first().click();
          await p.waitForSelector(classico ? "#ov.on .dgNota" : "#ov.on .dt-dg", { timeout: 8000 });
          await a.esperar(600);
          const mC = await p.evaluate(medir, { ...CFG_BASE, raiz: classico ? "#ov .modal" : "#ov .det", janela: classico ? "#ov .modal" : "#ov .det", toque,
            icones: [{ nome: "ícone da faixa", ico: ".dgNota > svg, .dt-dg > svg", linha: ".dgNota, .dt-dg", texto: "b" }], alvos: [classico ? "#ov .btn" : "#ov .fechar"], ignorar: [...CFG_BASE.ignorar, ".idesc", ".ipreco", ".iqtd"] });
          reg("detalhe", mC); cob.detalhe += await p.locator(classico ? "#ov .dgNota" : "#ov .dt-dg").count();
          await p.keyboard.press("Escape"); await a.esperar(400);
          if (classico) { await p.evaluate(() => { const o = document.getElementById("ov"); if (o) o.classList.remove("on"); }); }
        }
        // D) editor da política em Configurações
        if (classico) await p.evaluate(() => window.__abrirModalConfig && window.__abrirModalConfig());
        else { await p.evaluate(() => { const o = document.getElementById("ov"); if (o) { o.className = ""; o.innerHTML = ""; } }); await p.locator("#btnCfg").click({ timeout: 8000 }); await a.esperar(250); await p.locator("#cfgMenu [data-ed-abrir]").first().click({ timeout: 8000 }); }
        await p.waitForSelector(classico ? "#cfgDgRaiz .dgGrupo" : "#edDgRaiz .dgGrupo", { timeout: 10000 });
        await a.esperar(450);
        await p.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: "center" }), classico ? "#cfgDgRaiz" : "#edDgRaiz");
        await a.esperar(250);
        const mD = await p.evaluate(medir, { ...CFG_BASE, raiz: classico ? "#cfgDgRaiz" : "#edDgRaiz", janela: classico ? "#ovConfig .modal" : ".edJan", toque, linhas: [".dgLinha"],
          colunas: [{ nome: "nome do grupo", sel: ".dgNome select, .dgNome input", modo: "esquerda" }], alvos: [".dgRem", ".dgAdd", "select", "input"], ignorar: [...CFG_BASE.ignorar, "option", "select", "input"] });
        reg("editor", mD); cob.editor += await p.locator(classico ? "#cfgDgRaiz .dgGrupo" : "#edDgRaiz .dgGrupo").count();
      } catch (e) {
        problemas.push({ vp: vn, pagina: pn, estado: "execução", problema: String(e.message).split("\n").filter(l => /locator|intercepts|waiting for|Timeout/.test(l)).slice(0, 4).join(" | ").replace(/\u001b\[[0-9;]*m/g, "").slice(0, 420) });
      }
      erros.forEach(m => problemas.push({ vp: vn, pagina: pn, estado: "console", problema: "erro de JavaScript: " + m }));
      await p.close();
    }
    await c.close();
    console.log(vn, "feito;", problemas.length, "problemas até agora");
  }
  await b.close(); srv.parar();
  if (SAIDA) fs.writeFileSync(SAIDA, JSON.stringify(problemas, null, 1));
  const porTipo = {};
  problemas.forEach(p => { const k = p.estado + " | " + p.problema.split(":")[0]; porTipo[k] = (porTipo[k] || 0) + 1; });
  console.log("Estados medidos (tamanho x tela):", cob.estados, "| cartões na janela:", cob.janelaVendas, "| itens:", cob.janelaItens, "| detalhes:", cob.detalhe, "| grupos no editor:", cob.editor);
  console.log("Problemas encontrados:", problemas.length);
  Object.keys(porTipo).sort().forEach(k => console.log("  " + porTipo[k] + "x " + k));
  problemas.slice(0, 40).forEach(p => console.log("  - " + p.pagina + " @ " + p.vp + " [" + p.estado + "] " + p.problema));
  process.exitCode = problemas.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
