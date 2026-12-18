"use strict";
/**
 * escolher-banco.js
 * @version 1.0.0
 * @author Ruda Gabriel
 * @description Escolhe o banco em uso quando mais de um arquivo de banco abre: vale o de atividade mais recente, medida pela
 *              data mais nova registrada nos próprios dados (última venda, última movimentação, última alteração), descoberta
 *              pelo catálogo do Firebird. Só leitura (SELECT) e nenhuma dependência. Nunca lança erro: sem como medir, o
 *              resultado é 0 e vale o comportamento de sempre (o primeiro banco que abre).
 * @changelog
 *   (Histórico completo das versões: CHANGELOG.md no repositório.)
 *   1.0.0 - 2026-12-18 - Primeira versão: medida do "frescor" do banco (lerFrescor) e escolha do mais recente entre os que abrem (melhorQueAbre).
 */

const TOLERANCIA_FRESCOR_MS = 2 * 86400000;      // diferença mínima para trocar de banco (configurável)
const PRAZO_CONSULTA_MS = 12000;                 // prazo de cada consulta do catálogo ou do MAX
const MARCO_MINIMO_MS = Date.UTC(1990, 0, 1);    // datas anteriores a 1990 são descartadas
// Tabelas de movimento do PDV, na ordem em que são tentadas (a primeira com coluna de data vale); sem nenhuma delas,
// a tabela é descoberta pelo catálogo (escolherTabela).
const TABELAS_CONHECIDAS = ["NFCE", "VENDAS", "PAGAMENT", "ALTERACA"];
const TIPOS_DATA = [12, 35];                     // DATE e TIMESTAMP (em dialeto 1, DATE já vem como TIMESTAMP)

const semAcentoMaiusculo = s => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
// Nome sem acento, em maiúsculas e sem separadores (_, -, espaço): "dt_ultima-venda" e "DTULTIMAVENDA" valem o mesmo.
const compacto = s => semAcentoMaiusculo(s).replace(/[^A-Z0-9]/g, "");
const aspas = nome => '"' + String(nome).replace(/"/g, '""') + '"';

// ── Pontuação das colunas de data pelo nome ───────────────────────────────────
// Por trechos do nome, não por nomes inteiros. Datas que apontam para o futuro ou para o passado remoto ficam de fora.
const TRECHOS_EXCLUIDOS = ["VENC", "VALID", "EXPIR", "PRAZO", "PREVIS", "NASC", "AGEND", "DUE", "BIRTH"];
const TRECHOS_P1 = ["VENDA", "VEND", "SAIDA", "SALE", "SOLD", "MOVIMENTO", "MOV", "EMISSAO"];
const TRECHOS_P2 = ["ALTER", "ATUALIZ", "MODIFIC", "UPDATE", "CHANGE", "ULTIMA", "ULT", "LAST", "RECENTE"];
const TRECHOS_P3 = ["COMPRA", "ENTRADA", "CADASTRO", "CRIAC", "CREATED"];
// Nome só de data (DATA, DT, DATE...): numa tabela de movimento (como as vendas) é a data do próprio registro; vale como prioridade 1.
const SO_DATA = /^(DATA|DT|DTA|DATE|DATAHORA|DTHORA|DATAREG|DATAREGISTRO)\d{0,2}$/;

// 1 (melhor), 2 ou 3 (só se não houver melhor); 0 = não serve (excluída ou sem relação com atividade).
const prioridadeDaColuna = nome => {
    const c = compacto(nome);
    if (!c || TRECHOS_EXCLUIDOS.some(t => c.indexOf(t) >= 0)) return 0;
    if (SO_DATA.test(c) || TRECHOS_P1.some(t => c.indexOf(t) >= 0)) return 1;
    if (TRECHOS_P2.some(t => c.indexOf(t) >= 0)) return 2;
    if (TRECHOS_P3.some(t => c.indexOf(t) >= 0)) return 3;
    return 0;
};

const ehTipoData = tp => TIPOS_DATA.indexOf(Number(tp)) >= 0;

// Escolhe no máximo duas colunas de data (de prioridades diferentes, se houver). colunas = [{ nome, tp }];
// opcoes.coluna (opcional, escolhida à mão pelo administrador) tem preferência, se for uma coluna de data da tabela.
const escolherColunasDeData = (colunas, opcoes) => {
    const o = opcoes || {};
    const datas = (Array.isArray(colunas) ? colunas : []).filter(c => c && c.nome && ehTipoData(c.tp));
    if (!datas.length) return [];
    if (o.coluna) {
        const pedida = compacto(o.coluna);
        const achada = datas.find(c => compacto(c.nome) === pedida);
        if (achada) return [achada.nome];
    }
    const pontuadas = datas.map(c => ({ nome: String(c.nome).trim(), p: prioridadeDaColuna(c.nome) })).filter(c => c.p > 0)
        .sort((a, b) => a.p - b.p || (a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : 0));
    if (!pontuadas.length) return [];
    const melhorP = pontuadas[0].p;
    const uteis = melhorP < 3 ? pontuadas.filter(c => c.p < 3) : pontuadas;   // prioridade 3 só quando não há nada melhor
    const escolhidas = [uteis[0]];
    const outra = uteis.find(c => c.p !== uteis[0].p) || uteis[1];
    if (outra) escolhidas.push(outra);
    return escolhidas.map(c => c.nome);
};

// Palavras que uma tabela de movimento do PDV costuma ter (usadas só quando nenhuma tabela conhecida existe).
const PALAVRAS_ESPERADAS = ["TOTAL", "VALOR", "NUMERO", "PEDIDO", "VENDEDOR", "CAIXA", "FORMA", "QUANTIDADE", "DESCRICAO", "PRECO", "CODIGO", "HORA", "CLIENTE",
    "AMOUNT", "PRICE", "QTY", "SELLER", "ORDER", "PAYMENT", "CUSTOMER", "ITEM"];

// mapa = { TABELA: [{ nome, tp }] }. Primeiro as tabelas conhecidas; depois, pelo catálogo, a tabela cujas colunas mais se
// parecem com as de uma tabela de movimento. Devolve o nome da tabela ou "" (sem como decidir).
const escolherTabela = (mapa, opcoes) => {
    const o = opcoes || {};
    const m = mapa && typeof mapa === "object" ? mapa : {};
    const nomes = Object.keys(m);
    if (o.tabela) {
        const pedida = nomes.find(n => compacto(n) === compacto(o.tabela));
        if (pedida && escolherColunasDeData(m[pedida], { coluna: o.coluna }).length) return pedida;
    }
    for (const t of TABELAS_CONHECIDAS) {
        const n = nomes.find(x => compacto(x) === t);
        if (n && escolherColunasDeData(m[n]).length) return n;
    }
    if (o.semDescoberta) return "";
    let melhor = "", melhorPontos = 0;
    for (const n of nomes.slice().sort()) {
        const cols = m[n] || [];
        if (!escolherColunasDeData(cols).length) continue;
        const nomesCols = cols.map(c => compacto(c.nome));
        const pontos = PALAVRAS_ESPERADAS.filter(p => nomesCols.some(c => c.indexOf(p) >= 0)).length;
        if (pontos >= 4 && pontos > melhorPontos) { melhor = n; melhorPontos = pontos; }
    }
    return melhor;
};

// ── Leitura do catálogo e do MAX ──────────────────────────────────────────────
const campo = (linha, nome) => {
    if (!linha || typeof linha !== "object") return undefined;
    for (const k of [nome, nome.toUpperCase(), nome.toLowerCase()]) if (k in linha) return linha[k];
    return undefined;
};
const texto = v => (Buffer.isBuffer(v) ? v.toString("latin1") : String(v == null ? "" : v)).trim();

const COLUNAS_SQL = "SELECT TRIM(rf.RDB$RELATION_NAME) AS T, TRIM(rf.RDB$FIELD_NAME) AS C, f.RDB$FIELD_TYPE AS TP " +
    "FROM RDB$RELATION_FIELDS rf JOIN RDB$FIELDS f ON f.RDB$FIELD_NAME = rf.RDB$FIELD_SOURCE ";
// Só as tabelas citadas (nomes fixos do projeto ou o nome conferido pelo regex abaixo: nunca texto livre).
const sqlColunasDe = tabelas => COLUNAS_SQL + "WHERE rf.RDB$RELATION_NAME IN (" + tabelas.map(t => "'" + t + "'").join(",") + ")";
// Todas as tabelas de usuário (não são visões nem do sistema): só quando nenhuma tabela conhecida existe.
const SQL_COLUNAS_TODAS = COLUNAS_SQL + "JOIN RDB$RELATIONS r ON r.RDB$RELATION_NAME = rf.RDB$RELATION_NAME " +
    "WHERE COALESCE(r.RDB$SYSTEM_FLAG, 0) = 0 AND r.RDB$VIEW_BLR IS NULL";

const montarMapa = linhas => {
    const mapa = {};
    for (const l of (Array.isArray(linhas) ? linhas : [])) {
        const t = texto(campo(l, "T")), c = texto(campo(l, "C"));
        if (!t || !c) continue;
        (mapa[t] = mapa[t] || []).push({ nome: c, tp: Number(campo(l, "TP")) });
    }
    return mapa;
};

const paraMs = v => {
    if (v instanceof Date) return v.getTime();
    if (v == null || v === "") return NaN;
    return Date.parse(String(v));
};

const comPrazo = (promessa, ms) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Prazo esgotado (" + Math.round(ms / 1000) + " s)")), ms);
    Promise.resolve(promessa).then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
});

// "TABELA.COLUNA" ou só "COLUNA", escolhida à mão (config.json → colunaFrescor). Só aceita nomes simples.
const lerColunaManual = bruto => {
    const s = String(bruto == null ? "" : bruto).trim();
    if (!s) return { tabela: "", coluna: "" };
    const m = /^(?:([A-Za-z0-9_$]{1,63})\.)?([A-Za-z0-9_$]{1,63})$/.exec(s);
    return m ? { tabela: (m[1] || "").toUpperCase(), coluna: m[2].toUpperCase() } : { tabela: "", coluna: "" };
};

// Data mais recente de atividade do banco, em milissegundos (0 = sem como saber). consultar(sql) devolve uma promessa com as
// linhas (só SELECT). Nunca lança: qualquer falha ou dúvida devolve { frescor: 0 }.
// opcoes: colunaFrescor (opcional, "TABELA.COLUNA"), prazoConsultaMs.
const lerFrescor = async (consultar, opcoes) => {
    const o = opcoes || {};
    const vazio = { frescor: 0, coluna: "" };
    try {
        if (typeof consultar !== "function") return vazio;
        const prazo = o.prazoConsultaMs > 0 ? o.prazoConsultaMs : PRAZO_CONSULTA_MS;
        const manual = lerColunaManual(o.colunaFrescor);
        const tabelas = TABELAS_CONHECIDAS.concat(manual.tabela && TABELAS_CONHECIDAS.indexOf(manual.tabela) < 0 ? [manual.tabela] : []);
        let mapa = montarMapa(await comPrazo(consultar(sqlColunasDe(tabelas)), prazo));
        let tabela = escolherTabela(mapa, { tabela: manual.tabela, coluna: manual.coluna, semDescoberta: true });
        if (!tabela) {
            mapa = montarMapa(await comPrazo(consultar(SQL_COLUNAS_TODAS), prazo));
            tabela = escolherTabela(mapa, { tabela: manual.tabela, coluna: manual.coluna });
        }
        if (!tabela) return vazio;
        const colunas = escolherColunasDeData(mapa[tabela], { coluna: manual.coluna });
        let melhor = 0, onde = "";
        for (const nome of colunas) {
            try {
                const sql = "SELECT MAX(" + aspas(nome) + ") AS M FROM " + aspas(tabela) + " WHERE " + aspas(nome) + " <= CURRENT_DATE + 2";
                const linhas = await comPrazo(consultar(sql), prazo);
                const t = paraMs(campo((linhas || [])[0], "M"));
                if (isFinite(t) && t > MARCO_MINIMO_MS && t > melhor) { melhor = t; onde = tabela + "." + nome; }
            } catch (_) { /* esta coluna não respondeu: vale a outra */ }
        }
        return { frescor: melhor, coluna: onde };
    } catch (_) { return vazio; }
};

// ── Escolha do banco ──────────────────────────────────────────────────────────
const dataCurta = ms => {
    const d = new Date(ms);
    if (!isFinite(d.getTime())) return "?";
    const p = n => String(n).padStart(2, "0");
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
};

// combos = [{ host, caminho }] já na ordem de preferência do projeto; validar(host, caminho) devolve (promessa)
// { ok, frescor, motivo, auth, inacessivel }. Regras:
//  - o primeiro que abrir com frescor 0 (sem como comparar) vale e a busca para (comportamento de sempre);
//  - com frescor > 0, continua testando os seguintes (no máximo maxCandidatos que abrem e extraMs a mais);
//  - vale o de maior frescor, mas só troca se a diferença passar da tolerância: dentro dela, vale o primeiro;
//  - servidor inacessível não é testado de novo; exceção na validação conta como falha.
// Devolve { combo, falhas, candidatos, trocou }.
const melhorQueAbre = async (combos, validar, opcoes) => {
    const o = opcoes || {};
    const limite = Date.now() + (o.prazoMs > 0 ? o.prazoMs : 90000);
    const maxCandidatos = o.maxCandidatos > 0 ? o.maxCandidatos : 10;
    const extraMs = o.extraMs > 0 ? o.extraMs : 60000;
    const tolerancia = o.toleranciaMs >= 0 ? o.toleranciaMs : TOLERANCIA_FRESCOR_MS;
    const log = typeof o.log === "function" ? o.log : null;
    const falhas = [], inacessiveis = new Set(), abertos = [];
    let limiteExtra = 0;
    for (const c of (Array.isArray(combos) ? combos : [])) {
        const agora = Date.now();
        if (agora > limite) break;
        if (abertos.length && agora > limiteExtra) break;
        if (!c || inacessiveis.has(c.host)) continue;
        let r = null;
        try { r = await validar(c.host, c.caminho); }
        catch (e) { r = { ok: false, motivo: String((e && e.message) || e) }; }
        if (r && r.ok) {
            const frescor = Number(r.frescor) > 0 ? Number(r.frescor) : 0;
            abertos.push({ combo: c, frescor, coluna: r.coluna || "" });
            if (log && frescor) log("Banco " + c.host + ":" + c.caminho + " — última atividade registrada em " + dataCurta(frescor) + (r.coluna ? " (coluna " + r.coluna + ")" : "") + ".");
            if (abertos.length === 1) {
                if (!frescor) break;                  // sem como comparar: o primeiro que abre vale
                limiteExtra = Date.now() + extraMs;
            }
            if (abertos.length >= maxCandidatos) break;
            continue;
        }
        if (r && r.inacessivel) inacessiveis.add(c.host);
        falhas.push({ host: c.host, caminho: c.caminho, motivo: (r && r.motivo) || "", auth: !!(r && r.auth), inacessivel: !!(r && r.inacessivel) });
    }
    if (!abertos.length) return { combo: null, falhas, candidatos: [], trocou: false };
    let melhor = abertos[0];
    for (const a of abertos) if (a.frescor - melhor.frescor > tolerancia) melhor = a;
    if (log && abertos.length > 1) {
        log("Entre " + abertos.length + " bancos que abrem, vale " + melhor.combo.host + ":" + melhor.combo.caminho +
            " (dados mais recentes: " + (melhor.frescor ? dataCurta(melhor.frescor) : "sem data") + ").");
    }
    return { combo: melhor.combo, falhas, candidatos: abertos, trocou: melhor !== abertos[0] };
};

module.exports = {
    TOLERANCIA_FRESCOR_MS, PRAZO_CONSULTA_MS, TABELAS_CONHECIDAS,
    compacto, prioridadeDaColuna, escolherColunasDeData, escolherTabela, lerColunaManual,
    lerFrescor, melhorQueAbre, dataCurta
};
