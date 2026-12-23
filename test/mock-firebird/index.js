"use strict";
// Firebird simulado para os testes automáticos (substitui "node-firebird").
// O estado do "banco" vem de estado.json na pasta de trabalho do teste e cada
// UPDATE/geração é registrado em sql.log — os testes leem esses dois arquivos.
// Só responde às consultas que o servidor e o gerador realmente fazem; as
// demais devolvem lista vazia.
const fs = require("fs");
const path = require("path");

const RAIZ = process.env.MOCK_FB_DIR || process.cwd();
const ESTADO = path.join(RAIZ, "estado.json");
const LOG = path.join(RAIZ, "sql.log");

const lerEstado = () => {
    try { return JSON.parse(fs.readFileSync(ESTADO, "utf8")); }
    catch (_) { return { nfce: [], pag: [], ger: [] }; }
};
const registrar = linha => { try { fs.appendFileSync(LOG, linha + "\n"); } catch (_) {} };
const hojeUTC = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };

function query(sql, params, cb, banco) {
    const st = lerEstado();
    const s = String(sql).replace(/\s+/g, " ").trim();
    setImmediate(() => {
        try {
            // Escolha do banco pela atividade (servidor 2.44.0): catálogo das tabelas de movimento e MAX da data de cada coluna.
            // estado.bancos = { "<caminho do banco>": { diasParado: N } }: dias sem atividade desse "arquivo" (a conexão guarda qual
            // arquivo foi aberto). Sem a entrada, o banco abre, mas sem nenhuma coluna de data (frescor 0).
            if (/AS TP FROM RDB\$RELATION_FIELDS/i.test(s)) {
                const b = (st.bancos || {})[banco];
                const cols = [{ T: "NFCE", C: "TOTAL", TP: 8 }, { T: "NFCE", C: "NUMERONF", TP: 37 }, { T: "NFCE", C: "VENDEDOR", TP: 37 }];
                return cb(null, b ? cols.concat([{ T: "NFCE", C: "DATA", TP: 12 }, { T: "NFCE", C: "VENCIMENTO", TP: 12 }, { T: "PAGAMENT", C: "DATA", TP: 12 }]) : cols);
            }
            {
                const mMax = /^SELECT MAX\("(\w+)"\) AS M FROM "(\w+)"/i.exec(s);
                if (mMax) {
                    registrar("FRESCOR " + mMax[2] + "." + mMax[1] + " :: " + banco);
                    const b = (st.bancos || {})[banco];
                    if (!b || mMax[1] === "VENCIMENTO") return cb(null, [{ M: null }]);
                    const d = hojeUTC(); d.setUTCDate(d.getUTCDate() - Number(b.diasParado || 0));
                    return cb(null, [{ M: d }]);
                }
            }
            if (/^UPDATE/i.test(s)) { registrar("UPDATE " + JSON.stringify(params) + " :: " + s.slice(0, 40)); return cb(null, []); }
            if (/AS VELHA FROM nfce/i.test(s))     return cb(null, (st.nfce || []).filter(r => (r.modelo || 65) !== 99).map(r => ({ NUMERO: r.numero, VELHA: r.hora < params[0] ? 1 : 0 })));
            if (/AS VELHA FROM pagament/i.test(s)) return cb(null, (st.pag || []).map(r => ({ NUMERO: r.numero, VELHA: r.hora < params[0] ? 1 : 0 })));
            // Aplica o mesmo filtro de janela do SQL real:
            // hora > agora (futuro) OU (hora >= início da janela E hora < agora).
            // params: [dh, dh, horaAtual, horaLimiteJanela, horaAtual]
            if (/AS HORA_VAL/.test(s)) return cb(null, (st.ger || [])
                .filter(r => r.hora > params[2] || (r.hora >= params[3] && r.hora < params[4]))
                .map(r => ({ NUMERO: r.numero, HORA_VAL: r.hora, CANC: "N", TOT: 10 })));
            // (antes do esquema: esta consulta também cita RDB$RELATION_NAME IN (...))
            // Índices (catálogo): estado.semIndice=true simula banco sem nenhum
            // índice; estado.indices=["NFCE.DATA", ...] só os listados.
            if (/RDB\$INDEX_SEGMENTS/.test(s)) {
                if (st.semIndice) return cb(null, []);
                const lista = st.indices || ["NFCE.DATA", "PAGAMENT.DATA", "VENDAS.SAIDAD"];
                return cb(null, lista.map(x => ({ T: x.split(".")[0], C: x.split(".")[1] })));
            }
            // Fast-poll completo (servidor v2.12.0): esquema das tabelas e a consulta
            // por tipo com assinatura. estado.semHash=true simula um Firebird que
            // recusa a consulta completa (o servidor deve cair no modo básico).
            if (/RDB\$RELATION_NAME\) IN \('NFCE','PAGAMENT','VENDAS'\)/.test(s)) {
                const esq = {
                    NFCE: ["DATA", "TOTAL", "NUMERONF", "GERENCIAL", "CAIXA", "VENDEDOR", "MODELO", "CANCELADO", "HORA"],
                    PAGAMENT: ["DATA", "VALOR", "PEDIDO", "FORMA", "CAIXA"],
                    VENDAS: st.vendas ? ["SAIDAD", "NUMERONF", "TOTAL", "MODELO", "VENDEDOR"] : []
                };
                const linhas = [];
                Object.keys(esq).forEach(t => esq[t].forEach(c => linhas.push({ T: t, C: c })));
                return cb(null, linhas);
            }
            // Servidor v2.15.0+: a consulta pode trazer qualquer combinação das
            // tabelas (NFCE tem G_SIG, PAGAMENT tem PAG_SIG, VENDAS tem NFV_SIG) —
            // devolve só os campos das tabelas consultadas.
            if (/\bG_SIG|PAG_SIG|NFV_SIG/.test(s)) {
                if (st.semHash) return cb(new Error("Function unknown: HASH"));
                const h = txt => { let x = 0; for (const ch of String(txt)) x = (x * 31 + ch.charCodeAt(0)) % 1000003; return x; };
                const o = {};
                const tipo = m => m === 99 ? "G" : m === 65 ? "NFC" : m === 55 ? "NF" : "OUT";
                ["G", "NFC", "NF", "OUT"].forEach(t => { o[t + "_QT"] = 0; o[t + "_TOT"] = 0; o[t + "_SIG"] = 0; });
                o.N_CANC = 0; o.N_PEND = 0; o.N_SVEND = 0;
                for (const r of st.nfce || []) {
                    const m = r.modelo || 65, v = r.total === undefined ? 10 : r.total, canc = r.cancelado ? 1 : 0;
                    const vend = r.vendedor === undefined ? "ANA" : r.vendedor;
                    o.N_CANC += canc;
                    if (!canc && v > 0) {
                        const t = tipo(m);
                        o[t + "_QT"]++; o[t + "_TOT"] += v;
                        o[t + "_SIG"] += h([r.numero, r.gerencial || "", "1", v, vend, m].join("|"));
                        if (!vend) o.N_SVEND++;
                    } else if (!canc && (m === 65 || m === 55)) o.N_PEND++;
                }
                const pag = st.pag || [];
                o.PAG_QT = pag.length; o.PAG_TOT = pag.reduce((a, r) => a + (r.valor || 10), 0); o.PAG_N = pag.length;
                o.PAG_SIG = pag.reduce((a, r) => a + h([r.numero, "1", r.forma || "01 DINHEIRO", r.valor || 10].join("|")), 0);
                o.PAG_SFORMA = 0;
                const vd = st.vendas || [];
                o.NFV_QT = vd.length; o.NFV_TOT = vd.reduce((a, r) => a + (r.total || 10), 0);
                o.NFV_SIG = vd.reduce((a, r) => a + h([r.numero, r.total || 10, r.vendedor || ""].join("|")), 0); o.NFV_CANC = 0;
                const temN = /\bG_SIG/.test(s), temP = /PAG_SIG/.test(s), temV = /NFV_SIG/.test(s);
                Object.keys(o).forEach(k => {
                    const tab = /^PAG_/.test(k) ? temP : /^NFV_/.test(k) ? temV : temN;
                    if (!tab) delete o[k];
                });
                return cb(null, [o]);
            }
            if (/FP_QT/.test(s)) return cb(null, [{ FP_QT: (st.nfce || []).length, FP_TOT: (st.nfce || []).length * 10, FP_PEND: 0, FP_SVEND: 0, FP_SFORMA: 0 }]);
            if (/QT_G/.test(s))  return cb(null, [{ QT_G: 0, TOT_G: 0, QT_NFC: (st.nfce || []).length, TOT_NFC: (st.nfce || []).length * 10, QT_NF: 0, TOT_NF: 0, QT_PAG: 0, TOT_PAG: 0 }]);
            if (/rdb\$relation_fields rf/i.test(s) && params[0] === "NFCE")
                return cb(null, ["NUMERONF", "GERENCIAL", "HORA", "CANCELADO", "MODELO", "VENDEDOR"].map(c => ({ C: c })));
            // ALTERACA (itens das vendas): estado.alt = [{ pedido, desc, qtd, total }].
            // "pedido" e' o numero (ou gerencial) da venda em estado.nfce.
            if (/rdb\$relation_fields rf/i.test(s) && params[0] === "ALTERACA")
                return cb(null, ["DATA", "PEDIDO", "CAIXA", "DESCRICAO", "QUANTIDADE", "TOTAL", "ITEM"].concat((st.alt || []).some(r => r.codigo !== undefined) ? ["CODIGO"] : []).map(c => ({ C: c })));
            // ESTOQUE (produtos): estado.estoque = [{ codigo, grupo }] (sem ele, a tabela "não existe").
            // estado.estoqueFalha=true: a consulta do grupo dos itens é recusada (a geração deve seguir).
            // Colunas de uma tabela: só ESTOQUE tem esquema simulado; as demais tabelas voltam sem colunas (como se não existissem).
            // estado.estoqueColunas = ["CODIGO", ...]: colunas de ESTOQUE diferentes das padrão (testa outros nomes de coluna de grupo).
            // estado.tabelasExtras = { NOME: { colunas: [...], linhas: [{ k, n }] } }: tabelas de apoio (nomes dos grupos por código).
            if (/rdb\$relation_fields rf/i.test(s)) {
                if (st.tabelasExtras && st.tabelasExtras[params[0]]) return cb(null, st.tabelasExtras[params[0]].colunas.map(c => ({ C: c })));
                return cb(null, params[0] === "ESTOQUE" && st.estoque ? (st.estoqueColunas || ["CODIGO", "DESCRICAO", "GRUPO"]).map(c => ({ C: c })) : []);
            }
            if (/from rdb\$relations/i.test(s))
                return cb(null, Object.keys(st.tabelasExtras || {}).concat(["ESTOQUE", "NFCE"]).map(t => ({ T: t })));
            {
                const mLk = /as LK, .* as LN from (\w+)/i.exec(s);
                // Chave igual ao nome (ligação pelo nome do grupo): o valor da chave é o próprio nome.
                const porNome = mLk && /trim\((\w+)\)[^,]* as LK, [^]*?trim\(\1\)[^,]* as LN/i.test(s);
                if (mLk) {
                    const t = st.tabelasExtras && st.tabelasExtras[String(mLk[1]).toUpperCase()];
                    return cb(t ? null : new Error("Table unknown: " + mLk[1]), t ? t.linhas.map(r => ({ LK: porNome ? (/character set octets/i.test(s) ? Buffer.from(String(r.n), "latin1") : String(r.n)) : String(r.k), LN: /character set octets/i.test(s) ? Buffer.from(String(r.n), "latin1") : String(r.n) })) : undefined);
                }
            }
            // Procura da tabela de grupos (gerador 3.49.0): valores distintos de uma coluna qualquer de ESTOQUE. O mock devolve os
            // valores de "grupo" de estado.estoque para as colunas declaradas em estoqueColunas (exceto CODIGO e DESCRICAO).
            {
                const mCol = /select first 2001 distinct (?:cast\()?trim\((\w+)\)[^,]*? as GRP from ESTOQUE/i.exec(s);
                if (mCol) {
                    if (st.estoqueFalha) return cb(new Error("Table unknown: ESTOQUE"));
                    const cols = st.estoqueColunas || ["CODIGO", "DESCRICAO", "GRUPO"];
                    const col = String(mCol[1]).toUpperCase();
                    if (!cols.includes(col) || col === "CODIGO" || col === "DESCRICAO") return cb(null, []);
                    return cb(null, [...new Set((st.estoque || []).map(r => r.grupo).filter(Boolean))].map(g => ({ GRP: String(g) })));
                }
            }
            if (/select distinct .* as GRP from ESTOQUE/i.test(s)) {
                if (st.estoqueFalha) return cb(new Error("Table unknown: ESTOQUE"));
                const _g = v => (/character set octets/i.test(s) ? Buffer.from(String(v), "latin1") : String(v));
                return cb(null, [...new Set((st.estoque || []).map(r => r.grupo).filter(Boolean))].map(g => ({ GRP: _g(g) })));
            }
            if (/as COD, .* as GRP from ESTOQUE where CODIGO in/i.test(s)) {
                if (st.estoqueFalha) return cb(new Error("Table unknown: ESTOQUE"));
                registrar("ESTOQUE " + JSON.stringify(params));
                const _g = v => (/character set octets/i.test(s) ? Buffer.from(String(v), "latin1") : String(v));
                return cb(null, (st.estoque || []).filter(r => params.some(c => String(r.codigo) === String(c))).map(r => ({ COD: String(r.codigo), GRP: _g(r.grupo) })));
            }
            if (/from ALTERACA where DATA between/i.test(s))
                return cb(null, (st.alt || []).map(r => ({
                    DATA: hojeUTC(), PED: String(r.pedido), CX: r.caixa || "1", DESCRICAO: r.desc, QUANTIDADE: r.qtd || 1,
                    VENDEDOR_ALT: null, HORA_ALT: "", TOTAL_ITEM: r.total === undefined ? null : r.total,
                    COD_ITEM: r.codigo === undefined ? null : String(r.codigo)
                })));
            // PAGAMENT da geração: estado.pagGer = [{ numero, forma: "03 PIX", valor }] (separado
            // de estado.pag, que é só do fast-poll, para não mudar os testes antigos).
            if (/from pagament p\s+where p\.data between/i.test(s))
                return cb(null, (st.pagGer || []).map(r => {
                    const f = String(r.forma || "01 DINHEIRO");
                    return { DATA: hojeUTC(), PEDIDO: String(r.numero), VENDEDOR: r.vendedor || null, VALOR: r.valor === undefined ? 10 : r.valor,
                        FORMA_PREF: f.slice(0, 2), FORMA_NOME: /^\d{2} /.test(f) ? f.slice(3).trim() : f };
                }));
            if (/from nfce n where n.data between/i.test(s)) {
                registrar("GERACAO");
                // Coluna sem charset (NONE) com bytes Windows-1252, como no PDV:
                // pedida como OCTETS chega como Buffer (bytes crus); pedida como texto,
                // o acento vira U+FFFD. estado.semOctets simula um Firebird que recusa
                // a conversão para OCTETS.
                const _octets = /character set octets/i.test(s);
                if (_octets && st.semOctets) return cb(new Error("Malformed string"));
                const _texto = v => (v == null ? v : _octets ? Buffer.from(String(v), "latin1") : String(v).replace(/[^\x00-\x7F]/g, "\uFFFD"));
                // estado.atrasoGeracaoMs: simula banco lento na consulta da geração.
                const _resp = (st.nfce || []).map(r => ({
                    // r.canc: "S" = cancelada, "T" = gerencial convertida (vínculo na coluna
                    // GERENCIAL da NFC-e/NF-e nova, r.gerencial).
                    DATA: hojeUTC(), MODELO: r.modelo || 65, TOTAL: r.total === undefined ? 10 : r.total, CAIXA: r.caixa || "1", VENDEDOR_NFCE: _texto(r.vendedor === undefined ? "ANA" : r.vendedor),
                    // r.caixa, r.cliente e r.nat (opcionais): caixa, cliente e natureza da operação.
                    CANC: r.canc || "N", SIT: "", EMI: "", HORA: r.hora, CLI_NOME: _texto(r.cliente || ""), NAT_OP: _texto(r.nat || ""),
                    VAL_NUMERONF: r.numero, VAL_GERENCIAL: r.gerencial || null
                }));
                return st.atrasoGeracaoMs ? setTimeout(() => cb(null, _resp), st.atrasoGeracaoMs) : cb(null, _resp);
            }
            registrar("SQL_DESCONHECIDO " + s.replace(/\s+/g, " ").slice(0, 160));   // o mock não conhece esta consulta: devolve vazio, mas deixa rastro
            return cb(null, []);
        } catch (e) { cb(e); }
    });
}

// Imita o node-firebird 1.x: db.connection.startTransaction(opções, cb). Toda
// transação que NÃO for somente leitura (readOnly) é registrada em sql.log como
// "TX_ESCRITA" — os testes exigem que isso nunca aconteça.
const novaTransacao = (opcoes, banco) => {
    const ro = !!(opcoes && typeof opcoes === "object" && !Array.isArray(opcoes) && opcoes.readOnly);
    if (!ro) registrar("TX_ESCRITA " + JSON.stringify(opcoes));
    const consulta = (sql, params, cb) => query(sql, params, cb, banco);
    return { query: consulta, execute: consulta, commit(c) { if (c) c(); }, rollback(c) { if (c) c(); } };
};
const novaConexao = banco => {
    const connection = { startTransaction(opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = null; } setImmediate(() => cb(null, novaTransacao(opcoes, banco))); } };
    return {
        connection,
        // db.query direto (sem transação explícita) = transação padrão de ESCRITA no driver real.
        query(sql, params, cb) { registrar("TX_ESCRITA db.query"); return query(sql, params, cb, banco); },
        detach(cb) { if (cb) cb(); },
        transaction(opcoes, cb) { connection.startTransaction(opcoes, cb); }
    };
};

module.exports = {
    attach(opts, cb) {
        const esperada = process.env.MOCK_SENHA || "masterkey";
        if (opts.password !== esperada) return setImmediate(() => cb(new Error("senha incorreta")));
        if (/offline/.test(String(opts.database)) && !fs.existsSync(path.join(RAIZ, "online.flag")))
            return setImmediate(() => cb(new Error("offline")));
        setImmediate(() => cb(null, novaConexao(String(opts.database))));
    },
    ISOLATION_READ_UNCOMMITTED: [15, 17],
    ISOLATION_READ_COMMITTED: [15, 18],
    ISOLATION_READ_COMMITTED_READ_ONLY: [15, 18]
};
