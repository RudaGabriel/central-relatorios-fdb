"use strict";
// Gera as imagens do README em docs/capturas/ (PNG) a partir de dados de exemplo neutros.
// Uso: npm run capturas   (ou: node scripts/capturas.js)
//
// Requisitos: Node.js 22 ou superior e o Playwright já instalado nesta máquina. O script apenas o
// carrega com require("playwright"): não baixa navegadores e não altera o package.json.
//
// Como funciona:
//  1. monta uma pasta temporária com o servidor, o gerador e o Firebird simulado de test/mock-firebird
//     (os mesmos auxiliares de test/apoio.js usados pelos testes) e grava ali as vendas de exemplo,
//     sempre com horários recentes de hoje (horaHaMin), para o relatório mantê-los sem correção;
//  2. sobe o servidor e abre as telas no Chromium, com a recarga automática desligada e o desempenho
//     fixado em "completo", para o resultado não depender do computador que executa o script;
//  3. espera a tela estabilizar (animações concluídas e duas capturas seguidas idênticas) e grava o PNG;
//  4. regrava cada PNG sem perdas (ver regravarPng), para reduzir o tamanho do arquivo; o script
//     avisa quando alguma imagem passa de 600 KB (1 KB = 1024 bytes);
//  5. encerra os servidores e apaga as pastas temporárias, mesmo que algo falhe.
//
// Imagens geradas (docs/capturas/): classico-pc, classico-celular, painel-pc, painel-celular, painel-operacional, painel-operacional-lateral, painel-operacional-grupos, painel-operacional-escuro, painel-operacional-recolhido, painel-operacional-medio, painel-operacional-lateral-escuro, painel-operacional-comandos,
// busca-coringas, busca-cartao, descontos-classico, descontos-painel, descontos-grupos, atualizacao, pin-configuracoes, pin, pin-administrador e banner. O ícone do banner é lido de docs/marca/icone.svg.
// Os dados são fictícios (Loja Exemplo, VENDEDOR A a C, PRODUTO A...); nada vem de um banco real.
// Os únicos arquivos gravados no projeto ficam em docs/capturas/. A captura do PIN só é feita
// quando a máquina tem endereço IP de rede (o PIN vale apenas para acessos pela rede).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { RAIZ_PROJETO, horaHaMin, esperar, montarPasta, iniciarServidor } = require("../test/apoio");

const PASTA_SAIDA = path.join(RAIZ_PROJETO, "docs", "capturas");
const ARQUIVO_ICONE = path.join(RAIZ_PROJETO, "docs", "marca", "icone.svg");
const LIMITE_KB = 600;                   // tamanho máximo desejado de cada PNG (KB de 1024 bytes); acima disso, só avisa
const MINUTO_INICIAL_DO_DIA = 35;        // antes das 00:35 as vendas de exemplo não cabem no dia de hoje
const NOME_LOJA = "Loja Exemplo";
const PIN_EXEMPLO = "4321";
const TELA_PC = { width: 1366, height: 768 };
const ESCALA_PC = 2;                     // deviceScaleFactor no computador (o celular usa o do Pixel 5)
const MARGEM_AJUDA = 40;                 // px de cada lado da janela "Coringas" no recorte da imagem
const MARGEM_PIN = 48;                   // px em volta do formulário do PIN no recorte da imagem
const TEMPO_RELATORIO_MS = 60000;        // prazo para o servidor gerar o relatório de exemplo

// ── Dados de exemplo ─────────────────────────────────────────────────────────────────────
// Catálogo fictício: descrição -> preço unitário.
const CATALOGO = {
    "PRODUTO A": 24.9, "PRODUTO B": 39.9, "PRODUTO C": 12.5, "PRODUTO D": 89,
    "RACAO 15 KG": 189.9, "RACAO 3 KG": 49.9, "ACESSORIO A": 34.9, "ACESSORIO B": 19.9,
    "SERVICO A": 60, "SERVICO B": 85, "SERVICO C": 120
};
// Política de descontos de exemplo (Editar configurações > Descontos por grupo): o grupo de cada item vem do cadastro
// de produtos do banco (o Firebird simulado informa o código de cada item e o grupo desse código).
const LIMITES_DESCONTO = {
    padraoPct: null,
    grupos: [
        { nome: "RACOES", maxPct: 10 },
        { nome: "SERVICOS", maxPct: 20 }
    ]
};
// Vendas do dia, da mais antiga para a mais recente:
// [minutos atrás, modelo (99 = gerencial, 65 = NFC-e), vendedor, caixa, cliente, itens, pagamentos]
// itens = [descrição, quantidade] ou [descrição, quantidade, total da linha] (o terceiro valor serve para
// as linhas de "DESCONTO", sempre negativas); pagamentos = [forma, valor], e a forma sem valor recebe o restante.
// As formas seguem o padrão do PDV ("04 Cartao CREDITO"): o sistema remove o código e o "Cartao".
// Os totais são todos diferentes, para o auto-teste não apontar possível duplicidade.
const VENDAS = [
    [168.20, 99, "VENDEDOR A", "1", "", [["RACAO 15 KG", 1]], [["03 PIX"]]],
    [160.78, 65, "VENDEDOR B", "2", "", [["PRODUTO A", 2], ["PRODUTO C", 1]], [["01 DINHEIRO"]]],
    [152.08, 99, "VENDEDOR C", "1", "", [["SERVICO A", 1], ["ACESSORIO B", 1]], [["04 Cartao CREDITO"]]],
    [145.55, 99, "VENDEDOR A", "3", "", [["PRODUTO D", 1]], [["03 PIX"]]],
    [138.97, 65, "VENDEDOR A", "2", "CLIENTE A", [["RACAO 3 KG", 2]], [["05 Cartao DEBITO"]]],
    [131.35, 99, "VENDEDOR B", "1", "", [["PRODUTO B", 1], ["ACESSORIO A", 1]], [["03 PIX"]]],
    [124.67, 65, "VENDEDOR C", "3", "", [["SERVICO B", 1]], [["04 Cartao CREDITO"]]],
    [116.15, 99, "VENDEDOR A", "1", "", [["RACAO 15 KG", 2]], [["03 PIX", 200], ["04 Cartao CREDITO"]]],
    [108.87, 99, "VENDEDOR B", "2", "", [["PRODUTO C", 3], ["PRODUTO A", 1]], [["01 DINHEIRO"]]],
    [99.45, 65, "VENDEDOR C", "1", "", [["ACESSORIO A", 2]], [["05 Cartao DEBITO"]]],
    [91.23, 99, "VENDEDOR A", "3", "", [["SERVICO C", 1], ["PRODUTO B", 1]], [["03 PIX"]]],
    [83.73, 99, "VENDEDOR B", "1", "", [["RACAO 3 KG", 1]], [["01 DINHEIRO"]]],
    [74.05, 65, "VENDEDOR A", "2", "CLIENTE B", [["PRODUTO D", 2]], [["04 Cartao CREDITO"]]],
    [66.60, 99, "VENDEDOR C", "3", "", [["PRODUTO A", 1], ["ACESSORIO B", 2]], [["03 PIX"]]],
    [58.32, 99, "VENDEDOR B", "1", "", [["SERVICO A", 2]], [["03 PIX"]]],
    [49.92, 65, "VENDEDOR B", "2", "", [["RACAO 15 KG", 1], ["PRODUTO C", 2]], [["05 Cartao DEBITO"]]],
    [41.50, 99, "VENDEDOR A", "1", "", [["PRODUTO B", 2]], [["01 DINHEIRO"]]],
    [33.12, 99, "VENDEDOR C", "3", "", [["SERVICO B", 1], ["ACESSORIO A", 1]], [["04 Cartao CREDITO"]]],
    [24.82, 65, "VENDEDOR A", "2", "CLIENTE C", [["ACESSORIO B", 1], ["PRODUTO A", 3]], [["03 PIX"]]],
    [15.40, 99, "VENDEDOR B", "1", "", [["RACAO 3 KG", 3]], [["03 PIX"]]],
    [8.63, 99, "VENDEDOR C", "3", "", [["PRODUTO D", 1], ["PRODUTO C", 1]], [["01 DINHEIRO"]]],
    [4.27, 65, "VENDEDOR A", "2", "", [["SERVICO C", 1], ["ACESSORIO B", 1]], [["04 Cartao CREDITO"]]],
    // Vendas com desconto: a 1ª e a 2ª passam do limite do grupo RACOES (10%); a 3ª fica dentro do limite de SERVICOS (20%).
    [28.40, 99, "VENDEDOR B", "1", "", [["RACAO 15 KG", 1], ["DESCONTO", 1, -40]], [["03 PIX"]]],
    [19.65, 65, "VENDEDOR A", "2", "", [["RACAO 3 KG", 2], ["PRODUTO C", 1], ["DESCONTO", 1, -18]], [["05 Cartao DEBITO"]]],
    [11.18, 99, "VENDEDOR C", "3", "", [["SERVICO B", 1], ["DESCONTO", 1, -10]], [["01 DINHEIRO"]]]
];

const arredondar = n => Math.round(n * 100) / 100;
const kb = bytes => Math.round(bytes / 1024);   // KB = 1024 bytes, como o Windows e o Linux mostram

// As vendas precisam ser de hoje: perto da meia-noite, "N minutos atrás" cairia no dia anterior e a
// hora viraria futuro. Quando o dia ainda é curto, os intervalos são reduzidos na mesma proporção.
function escalaDoDia() {
    const agora = new Date();
    const minutosDoDia = agora.getHours() * 60 + agora.getMinutes();
    if (minutosDoDia < MINUTO_INICIAL_DO_DIA) {
        throw new Error("Perto da meia-noite os horários de exemplo não cabem no dia de hoje (as vendas precisam ser de hoje). Execute o script a partir das 00:35.");
    }
    // Sobra uma folga de 3 minutos entre a venda mais antiga e a meia-noite.
    return Math.min(1, (minutosDoDia - 3) / Math.max(...VENDAS.map(v => v[0])));
}

// Código e grupo de cada item de exemplo (o grupo sai do início da descrição).
const codigoDoItem = desc => desc === "DESCONTO" ? "DESC" : "P" + (Object.keys(CATALOGO).indexOf(desc) + 1);
const grupoDoItem = desc => /^RACAO/.test(desc) ? "RACOES" : /^SERVICO/.test(desc) ? "SERVICOS" : /^ACESSORIO/.test(desc) ? "ACESSORIOS" : "PRODUTOS";

// Estado do Firebird simulado (estado.json): nfce = vendas, pagGer = pagamentos e alt = itens.
function montarEstado() {
    const escala = escalaDoDia();
    const nfce = [], pagGer = [], alt = [];
    let gerencial = 31200, fiscal = 8840;
    for (const [minutos, modelo, vendedor, caixa, cliente, itens, pagamentos] of VENDAS) {
        const numero = String(modelo === 99 ? ++gerencial : ++fiscal);
        const linhas = itens.map(([desc, qtd, fixo]) => {
            if (fixo === undefined && !(CATALOGO[desc] > 0)) throw new Error("item sem preço no catálogo de exemplo: " + desc);
            return { pedido: numero, codigo: codigoDoItem(desc), desc, qtd, total: fixo !== undefined ? fixo : arredondar(CATALOGO[desc] * qtd), caixa };
        });
        const total = arredondar(linhas.reduce((soma, l) => soma + l.total, 0));
        nfce.push({ numero, hora: horaHaMin(minutos * escala), modelo, total, vendedor, caixa, cliente });
        alt.push(...linhas);
        let restante = total;
        pagamentos.forEach(([forma, valor], i) => {
            const v = i === pagamentos.length - 1 ? arredondar(restante) : valor;
            if (!(v > 0)) throw new Error("pagamento de exemplo inválido na venda " + numero);
            restante = arredondar(restante - v);
            pagGer.push({ numero, forma, valor: v, vendedor });
        });
    }
    // Cadastro de produtos de exemplo: um código por item, com o grupo (alimenta a análise de descontos e o editor).
    const estoque = Object.keys(CATALOGO).concat("DESCONTO").map(desc => ({ codigo: codigoDoItem(desc), grupo: grupoDoItem(desc) }));
    return { nfce, pagGer, alt, estoque };
}

// ── PNG sem perdas ───────────────────────────────────────────────────────────────────────
// O Chromium grava o PNG com compressão rápida e, em telas com degradês e sombras suaves, o arquivo
// fica bem maior do que o necessário. regravarPng decodifica as linhas, grava todas sem filtro e
// comprime com o zlib no nível 9: nenhum pixel muda. Se o formato for diferente do esperado, se a
// conferência dos pixels falhar ou se o resultado não for menor, o PNG original é mantido.
const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TABELA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
})();
const crc32 = buf => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = TABELA_CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function lerBlocosPng(buf) {
    if (buf.length < 8 || !buf.subarray(0, 8).equals(ASSINATURA_PNG)) throw new Error("o arquivo não é um PNG");
    const blocos = [];
    let p = 8;
    while (p + 12 <= buf.length) {
        const tam = buf.readUInt32BE(p), tipo = buf.toString("latin1", p + 4, p + 8);
        if (p + 12 + tam > buf.length) throw new Error("PNG incompleto");
        blocos.push({ tipo, dados: buf.subarray(p + 8, p + 8 + tam) });
        p += 12 + tam;
        if (tipo === "IEND") break;
    }
    if (!blocos.length || blocos[0].tipo !== "IHDR" || blocos[blocos.length - 1].tipo !== "IEND") throw new Error("estrutura de PNG inesperada");
    return blocos;
}

// Devolve as linhas da imagem já sem filtro (pixels em sequência, RGB ou RGBA de 8 bits).
function decodificarPng(blocos) {
    const ihdr = blocos[0].dados;
    const largura = ihdr.readUInt32BE(0), altura = ihdr.readUInt32BE(4);
    const profundidade = ihdr[8], tipoCor = ihdr[9], entrelacado = ihdr[12];
    if (profundidade !== 8 || (tipoCor !== 2 && tipoCor !== 6) || entrelacado !== 0) throw new Error("formato de PNG não suportado pela regravação");
    const bpp = tipoCor === 6 ? 4 : 3, tam = largura * bpp;
    const filtrado = zlib.inflateSync(Buffer.concat(blocos.filter(b => b.tipo === "IDAT").map(b => b.dados)));
    if (filtrado.length !== (tam + 1) * altura) throw new Error("tamanho inesperado dos dados da imagem");
    const cru = Buffer.alloc(tam * altura);
    for (let y = 0; y < altura; y++) {
        const filtro = filtrado[y * (tam + 1)], ini = y * (tam + 1) + 1, o = y * tam, anterior = o - tam;
        for (let i = 0; i < tam; i++) {
            const x = filtrado[ini + i];
            const esq = i >= bpp ? cru[o + i - bpp] : 0;
            const cima = y > 0 ? cru[anterior + i] : 0;
            const cimaEsq = y > 0 && i >= bpp ? cru[anterior + i - bpp] : 0;
            let v;
            if (filtro === 0) v = x;
            else if (filtro === 1) v = x + esq;
            else if (filtro === 2) v = x + cima;
            else if (filtro === 3) v = x + ((esq + cima) >> 1);
            else if (filtro === 4) {
                const p = esq + cima - cimaEsq, pa = Math.abs(p - esq), pb = Math.abs(p - cima), pc = Math.abs(p - cimaEsq);
                v = x + (pa <= pb && pa <= pc ? esq : pb <= pc ? cima : cimaEsq);
            } else throw new Error("filtro de PNG desconhecido: " + filtro);
            cru[o + i] = v & 255;
        }
    }
    return { largura, altura, tam, cru };
}

function regravarPng(original) {
    const blocos = lerBlocosPng(original);
    const imagem = decodificarPng(blocos);
    const semFiltro = Buffer.alloc((imagem.tam + 1) * imagem.altura); // o byte inicial de cada linha (filtro 0) já é zero
    for (let y = 0; y < imagem.altura; y++) imagem.cru.copy(semFiltro, y * (imagem.tam + 1) + 1, y * imagem.tam, (y + 1) * imagem.tam);
    const comprimido = zlib.deflateSync(semFiltro, { level: 9 });
    const bloco = (tipo, dados) => {
        const cabecalho = Buffer.alloc(4), rodape = Buffer.alloc(4), nome = Buffer.from(tipo, "latin1");
        cabecalho.writeUInt32BE(dados.length);
        rodape.writeUInt32BE(crc32(Buffer.concat([nome, dados])));
        return Buffer.concat([cabecalho, nome, dados, rodape]);
    };
    const partes = [ASSINATURA_PNG];
    let idat = false;
    for (const b of blocos) {
        if (b.tipo !== "IDAT") partes.push(bloco(b.tipo, b.dados));
        else if (!idat) { partes.push(bloco("IDAT", comprimido)); idat = true; }
    }
    const novo = Buffer.concat(partes);
    // Conferência: o arquivo novo, decodificado novamente, tem de ter exatamente os mesmos pixels.
    const conferido = decodificarPng(lerBlocosPng(novo));
    if (conferido.largura !== imagem.largura || conferido.altura !== imagem.altura || !conferido.cru.equals(imagem.cru)) {
        throw new Error("a conferência dos pixels da imagem regravada falhou");
    }
    return novo.length < original.length ? novo : original;
}

const dimensoesPng = buf => ({ largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) });

// ── Navegador ────────────────────────────────────────────────────────────────────────────
// A recarga automática fica desligada (a tela não é recarregada durante a captura) e o desempenho
// fixo em "completo": no modo automático o celular emulado cairia no modo "leve" conforme o
// número de núcleos do computador, e a imagem mudaria de uma máquina para outra.
const prepararPreferencias = () => {
    try { localStorage.setItem("fdb_recarga_auto", "0"); localStorage.setItem("fdb_perf", "completo"); } catch (e) { /* sem armazenamento: segue com o padrão */ }
};

async function novaPagina(contexto) {
    const pagina = await contexto.newPage();
    pagina.setDefaultTimeout(30000);
    await pagina.addInitScript(prepararPreferencias);
    return pagina;
}

// Espera as animações finitas (transições da lista, entrada dos cartões) terminarem. As infinitas,
// como o indicador "ao vivo", são ignoradas.
async function aguardarAnimacoes(pagina) {
    await pagina.evaluate(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; });
    await pagina.waitForFunction(() => document.getAnimations().every(a => {
        const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
        return !t || t.iterations === Infinity || a.playState !== "running";
    }), null, { timeout: 15000 }).catch(() => { /* a conferência abaixo decide se a tela estabilizou */ });
}

// Captura a tela até duas imagens seguidas ficarem idênticas (tela estável). Se isso não acontecer
// em ~5 s, devolve a última captura e registra um aviso.
async function capturaEstavel(pagina, nome, avisos, recorte) {
    const opcoes = { type: "png", animations: "disabled", caret: "hide" };
    if (recorte) opcoes.clip = recorte;
    let anterior = await pagina.screenshot(opcoes);
    for (let i = 0; i < 12; i++) {
        await pagina.waitForTimeout(400);
        const atual = await pagina.screenshot(opcoes);
        if (atual.equals(anterior)) return atual;
        anterior = atual;
    }
    avisos.push(nome + ": a tela ainda mudava na última conferência; a captura pode ter pego uma transição.");
    return anterior;
}

// No celular, nenhuma tela pode ter rolagem lateral.
async function conferirRolagemLateral(pagina, nome, avisos) {
    const medidas = await pagina.evaluate(() => ({
        conteudo: Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0), janela: window.innerWidth
    }));
    if (medidas.conteudo > medidas.janela) avisos.push(nome + ": rolagem lateral no celular (conteúdo com " + medidas.conteudo + " px em uma janela de " + medidas.janela + " px).");
}

// ── Servidor ─────────────────────────────────────────────────────────────────────────────
function fimDoLog(dir) {
    try { return fs.readFileSync(path.join(dir, "relatorio.log"), "utf8").split("\n").filter(Boolean).slice(-15).join("\n"); } catch (_) { return "(sem relatorio.log)"; }
}

// Pede o relatório de hoje até o servidor terminar de gerá-lo; devolve os dados embutidos na página.
async function esperarRelatorio(srv, dir) {
    const fim = Date.now() + TEMPO_RELATORIO_MS;
    while (Date.now() < fim) {
        let html = "";
        try { html = await (await fetch(srv.base + "/", { signal: AbortSignal.timeout(10000) })).text(); } catch (_) { /* servidor ainda subindo ou ocupado: tenta outra vez */ }
        const m = /<script id="dados" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
        if (m) return JSON.parse(m[1]);
        await esperar(250);
    }
    throw new Error("o servidor não gerou o relatório de exemplo em " + TEMPO_RELATORIO_MS / 1000 + " s. Fim do relatorio.log:\n" + fimDoLog(dir));
}

// Confere se o relatório gerado reflete os dados de exemplo (nada corrigido, removido ou em alerta).
function conferirDados(dados, estado) {
    const avisos = [];
    const vendas = Array.isArray(dados.vendas) ? dados.vendas : [];
    if (vendas.length !== estado.nfce.length) avisos.push("o relatório trouxe " + vendas.length + " vendas, e o esperado eram " + estado.nfce.length + ".");
    const porNumero = new Map(vendas.map(v => [String(v.numero).replace(/^0+/, ""), v]));
    const horaDiferente = estado.nfce.filter(e => { const v = porNumero.get(e.numero); return !v || String(v.hora).slice(0, 5) !== e.hora.slice(0, 5); }).length;
    if (horaDiferente) avisos.push(horaDiferente + " venda(s) com horário diferente do definido (o servidor corrigiu ou removeu a venda).");
    const alertas = ((dados.autoteste && dados.autoteste.achados) || []).filter(a => a && a.nivel !== "info");
    if (alertas.length) avisos.push("o auto-teste apontou " + alertas.length + " alerta(s) (" + alertas.map(a => a.codigo).join(", ") + "); eles aparecem na tela.");
    return avisos;
}

function ipDeRede() {
    for (const lista of Object.values(os.networkInterfaces())) {
        for (const a of lista || []) if (a && (a.family === "IPv4" || a.family === 4) && !a.internal) return a.address;
    }
    return "";
}

// ── Banner ───────────────────────────────────────────────────────────────────────────────
// HTML montado aqui, sem fontes nem imagens externas: o ícone é o próprio docs/marca/icone.svg e as
// telas são as capturas desta mesma execução (painel-pc.png numa janela de navegador e
// painel-celular.png num celular), embutidas como data URI. À esquerda, a marca, o título, uma frase e
// quatro destaques com ícones SVG no padrão do projeto. Sem as capturas (falharam ou não existem),
// o banner sai só com o texto, centralizado.
const ICONES_BANNER = {
    raio: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    escudo: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    celular: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
    grade: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>'
};
const iconeBanner = nome => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONES_BANNER[nome] + "</svg>";
// Lê uma captura já gravada em docs/capturas/ como data URI (ou null, se não existir).
function imagemDoBanner(nome) {
    try { return "data:image/png;base64," + fs.readFileSync(path.join(PASTA_SAIDA, nome)).toString("base64"); } catch (_) { return null; }
}
function htmlDoBanner(svgIcone, imgPc, imgCelular) {
    const comTelas = !!(imgPc && imgCelular);
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Banner</title><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1280px;height:400px;overflow:hidden}
body{position:relative;color:#f8fafc;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  background:linear-gradient(120deg,#070c18 0%,#0b1426 45%,#10204a 100%)}
.texto{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.texto.lado{left:64px;width:470px}
.texto.centro{left:0;right:0;align-items:center;text-align:center}
.marca{display:flex;align-items:center;gap:12px;margin-bottom:22px}
.icone{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:#fff;box-shadow:0 8px 24px rgba(37,99,235,.35)}
.icone svg{width:28px;height:28px;display:block}
.marca span{font-size:13px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#93a7cc}
h1{font-size:44px;line-height:1.06;font-weight:750;letter-spacing:-.03em}
h1 em{font-style:normal;color:#7aa2ff}
p{margin-top:14px;font-size:17px;line-height:1.45;color:#a9b8d3;max-width:430px}
ul{list-style:none;display:grid;grid-template-columns:auto auto;gap:10px 22px;margin-top:22px;width:max-content}
li{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:550;color:#dbe4f5}
li svg{width:17px;height:17px;color:#7aa2ff;flex:none}
.janela{position:absolute;left:600px;top:62px;width:760px;border-radius:12px;overflow:hidden;background:#e9edf3;
  box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}
.barra{height:28px;background:#1c2436;display:flex;align-items:center;padding:0 12px}
.barra b{height:16px;width:280px;border-radius:8px;background:#2a344b;display:block;font-size:10px;font-weight:500;color:#8b9bbd;line-height:16px;padding-left:10px}
.janela img{display:block;width:100%}
.cel{position:absolute;left:545px;top:150px;width:150px;padding:6px;border-radius:26px;background:#0d1322;
  box-shadow:0 26px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.12)}
.cel img{display:block;width:100%;border-radius:20px}
</style></head><body>
<div class="texto ${comTelas ? "lado" : "centro"}">
 <div class="marca"><div class="icone">${svgIcone}</div><span>Relatórios do PDV</span></div>
 <h1>Central de Relatórios <em>FDB</em></h1>
 <p>Vendas do PDV em tempo real, por vendedor, pagamento e documento fiscal. No computador e no celular.</p>
 <ul><li>${iconeBanner("raio")}Tempo real</li><li>${iconeBanner("escudo")}Somente leitura</li><li>${iconeBanner("celular")}Computador e celular</li><li>${iconeBanner("grade")}Painéis de tela única</li></ul>
</div>
${comTelas ? `<div class="janela"><div class="barra"><b>localhost:7734/painel/relevo/</b></div><img src="${imgPc}" alt=""></div>
<div class="cel"><img src="${imgCelular}" alt=""></div>` : ""}
</body></html>`;
}

// ── Execução ─────────────────────────────────────────────────────────────────────────────
async function principal() {
    let playwright;
    try { playwright = require("playwright"); } catch (e) {
        throw new Error("o Playwright não está instalado nesta máquina (require(\"playwright\") falhou: " + e.message.split("\n")[0] + "). " +
            "Instale-o sem alterar o package.json (por exemplo, com \"npm install --no-save playwright\") e instale também o navegador Chromium dele (\"npx playwright install chromium\").");
    }
    if (!playwright.devices || !playwright.devices["Pixel 5"]) {
        throw new Error("o Playwright instalado não conhece o dispositivo \"Pixel 5\" (usado nas capturas do celular); atualize o Playwright.");
    }
    let svgIcone;
    try { svgIcone = fs.readFileSync(ARQUIVO_ICONE, "utf8").replace(/<\?xml[^>]*\?>\s*/i, ""); } catch (e) {
        throw new Error("não foi possível ler o ícone docs/marca/icone.svg (" + e.message + ")");
    }
    const estado = montarEstado();
    fs.mkdirSync(PASTA_SAIDA, { recursive: true });

    const avisos = [], falhas = [], gerados = [];
    const pastas = [], servidores = [];
    let navegador = null;
    const encerrar = () => servidores.forEach(s => s.parar());
    const limparPastas = () => {
        for (const dir of pastas) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* pasta ainda em uso no Windows: o sistema a limpa depois */ } }
    };
    const aoInterromper = () => { encerrar(); limparPastas(); process.exit(130); };
    process.on("SIGINT", aoInterromper);
    process.on("SIGTERM", aoInterromper);

    // Grava o PNG (regravado sem perdas) e registra o tamanho.
    const salvar = (nome, descricao, bruto) => {
        let final = bruto;
        try { final = regravarPng(bruto); } catch (e) { avisos.push(nome + ": não foi possível regravar o PNG sem perdas (" + e.message + "); mantido o original do navegador."); }
        fs.writeFileSync(path.join(PASTA_SAIDA, nome), final);
        const { largura, altura } = dimensoesPng(final);
        gerados.push({ nome, descricao, largura, altura, bytes: final.length, bytesNavegador: bruto.length });
        if (final.length > LIMITE_KB * 1024) avisos.push(nome + ": " + kb(final.length) + " KB, acima do limite de " + LIMITE_KB + " KB; reduza a altura do viewport ou recorte essa captura.");
    };
    // Executa uma captura isolando as falhas: uma imagem com problema não impede as outras.
    // A função devolve o PNG ou null quando a imagem foi dispensada de propósito (já com o aviso registrado).
    const capturar = async (nome, descricao, fazer) => {
        console.log("  " + nome + " ...");
        try {
            const bruto = await fazer();
            if (bruto) salvar(nome, descricao, bruto);
        } catch (e) { falhas.push(nome + ": " + String(e && e.message || e).split("\n")[0]); }
    };
    const contextoPc = () => navegador.newContext({ viewport: TELA_PC, deviceScaleFactor: ESCALA_PC, locale: "pt-BR" });
    const contextoCelular = () => navegador.newContext(Object.assign({}, playwright.devices["Pixel 5"], { locale: "pt-BR" }));

    try {
        console.log("Preparando os dados de exemplo e o servidor...");
        const dir = montarPasta({ appName: NOME_LOJA, limitesDesconto: LIMITES_DESCONTO }, estado);
        pastas.push(dir);
        // Situação da atualização automática para a captura "atualizacao.png": uma versão nova já encontrada (sem acessar a internet).
        fs.writeFileSync(path.join(dir, "atualizacao-estado.json"), JSON.stringify({
            ultimaVerificacao: "2026-12-17T12:00:00.000Z", resultado: "disponivel", erro: "",
            encontrado: { servidor: "9.9.0", gerador: "9.9.0", mensagem: "Versão de exemplo" }, avisos: []
        }));
        const srv = await iniciarServidor(dir);
        servidores.push(srv);
        const dados = await esperarRelatorio(srv, dir);
        avisos.push(...conferirDados(dados, estado));
        console.log("Servidor de exemplo em " + srv.base + " com " + estado.nfce.length + " vendas.");

        navegador = await playwright.chromium.launch();
        console.log("Tirando as capturas:");

        // Relatório clássico no computador (a lista de vendas do dia).
        const abrirClassico = async contexto => {
            const pagina = await novaPagina(contexto);
            await pagina.goto(srv.base + "/?classico=1", { waitUntil: "load" });
            await pagina.waitForFunction(() => document.querySelectorAll("tbody tr, #cards > *").length > 0);
            await aguardarAnimacoes(pagina);
            return pagina;
        };
        const abrirPainel = async contexto => {
            const pagina = await novaPagina(contexto);
            await pagina.goto(srv.base + "/painel/relevo/", { waitUntil: "load" });
            await pagina.waitForSelector("#feed [data-id]");
            await aguardarAnimacoes(pagina);
            return pagina;
        };

        await capturar("classico-pc.png", "Relatório clássico no computador (lista de vendas do dia)", async () => {
            const contexto = await contextoPc();
            try { return await capturaEstavel(await abrirClassico(contexto), "classico-pc.png", avisos); } finally { await contexto.close(); }
        });
        await capturar("classico-celular.png", "Relatório clássico no celular (Pixel 5)", async () => {
            const contexto = await contextoCelular();
            try {
                const pagina = await abrirClassico(contexto);
                await conferirRolagemLateral(pagina, "classico-celular.png", avisos);
                return await capturaEstavel(pagina, "classico-celular.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-pc.png", "Painel \"Relevo\" (tela única) no computador", async () => {
            const contexto = await contextoPc();
            try { return await capturaEstavel(await abrirPainel(contexto), "painel-pc.png", avisos); } finally { await contexto.close(); }
        });
        await capturar("painel-celular.png", "Painel \"Relevo\" (tela única) no celular (Pixel 5)", async () => {
            const contexto = await contextoCelular();
            try {
                const pagina = await abrirPainel(contexto);
                await conferirRolagemLateral(pagina, "painel-celular.png", avisos);
                return await capturaEstavel(pagina, "painel-celular.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional.png", "Painel \"Cockpit operacional\" no computador (navegação em dock e faixa de alertas)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "dock"); localStorage.setItem("fdb_oper_modo", "claro"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-lateral.png", "Painel \"Cockpit operacional\" no computador (navegação em painel lateral)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "lateral"); localStorage.setItem("fdb_oper_modo", "claro"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-lateral.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-grupos.png", "Painel \"Cockpit operacional\" com o painel lateral de grupos recolhidos (modo claro)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "lateral"); localStorage.setItem("fdb_oper_modo", "claro"); localStorage.setItem("fdb_oper_grupos", JSON.stringify(["Documentos", "Conferências", "Ferramentas"])); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-grupos.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-escuro.png", "Painel \"Cockpit operacional\" no modo escuro (navegação em dock)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "dock"); localStorage.setItem("fdb_oper_modo", "escuro"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-escuro.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-recolhido.png", "Painel \"Cockpit operacional\" com o painel lateral recolhido (só ícones, modo claro)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "lateral"); localStorage.setItem("fdb_oper_modo", "claro"); localStorage.setItem("fdb_oper_lat", "min"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-recolhido.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-medio.png", "Painel \"Cockpit operacional\" em tela média (1280 px): Vendedores na coluna da direita, do alto dos indicadores até a primeira linha das listas, e a dica do gráfico do Total ao passar o mouse", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1280, height: 863 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "dock"); localStorage.setItem("fdb_oper_modo", "claro"); } catch (e) { /* sem armazenamento */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector(".area .cx-vend");
                await aguardarAnimacoes(pagina);
                const barra = pagina.locator(".kp1 .spk i").nth(2);
                const caixa = await barra.boundingBox();
                if (caixa) { await pagina.mouse.move(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2); await pagina.waitForSelector(".kTip.on", { timeout: 3000 }).catch(() => {}); }
                return await capturaEstavel(pagina, "painel-operacional-medio.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-lateral-escuro.png", "Painel \"Cockpit operacional\" com o painel lateral expandido no modo escuro (período rápido, resumo e vendedores)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "lateral"); localStorage.setItem("fdb_oper_modo", "escuro"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-lateral-escuro.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("painel-operacional-comandos.png", "Painel \"Cockpit operacional\" com a paleta de comandos aberta por Ctrl+K (painel lateral expandido, modo claro)", async () => {
            const contexto = await navegador.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5, locale: "pt-BR" });
            try {
                await contexto.addInitScript(() => { try { localStorage.setItem("fdb_oper_nav", "lateral"); localStorage.setItem("fdb_oper_modo", "claro"); } catch (e) { /* sem armazenamento: o painel usa o padrão */ } });
                const pagina = await novaPagina(contexto);
                await pagina.goto(srv.base + "/painel/operacional/", { waitUntil: "load" });
                await pagina.waitForSelector("#feed [data-id]");
                await pagina.waitForSelector("#alertas button");
                await pagina.keyboard.press("Control+k");
                await pagina.waitForSelector("#dkPal.on #dkPalL li");
                await pagina.keyboard.type("vend");
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "painel-operacional-comandos.png", avisos);
            } finally { await contexto.close(); }
        });
        await capturar("busca-coringas.png", "Janela de ajuda \"Coringas\" da busca (recorte central da tela)", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirClassico(contexto);
                await pagina.click("#ajuda");
                await pagina.waitForSelector("#ov.on .modal", { state: "visible" });
                await pagina.waitForFunction(() => document.querySelectorAll("#mBody .kv").length > 0);
                await aguardarAnimacoes(pagina);
                // Recorte centralizado na janela (a tela inteira deixaria o texto pequeno no README).
                const caixa = await pagina.locator("#ov .modal").boundingBox();
                if (!caixa) throw new Error("a janela de ajuda não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - MARGEM_AJUDA));
                const largura = Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 2 * MARGEM_AJUDA));
                return await capturaEstavel(pagina, "busca-coringas.png", avisos, { x, y: 0, width: largura, height: TELA_PC.height });
            } finally { await contexto.close(); }
        });

        // Busca "cartao": mostra as vendas pagas em Crédito ou Débito (recorte do alto da tela, com a lista já filtrada).
        await capturar("busca-cartao.png", "Relatório clássico com a busca \"cartao\": só as vendas pagas em Crédito ou Débito (recorte do alto da tela)", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirClassico(contexto);
                await pagina.fill("#q", "cartao");
                await pagina.waitForFunction(() => {
                    const linhas = [...document.querySelectorAll("tbody tr")].filter(l => l.offsetParent !== null);
                    return linhas.length > 0 && linhas.every(l => /cr[eé]dito|d[eé]bito/i.test(l.textContent));
                }, null, { timeout: 8000 });
                await aguardarAnimacoes(pagina);
                return await capturaEstavel(pagina, "busca-cartao.png", avisos, { x: 0, y: 0, width: TELA_PC.width, height: 600 });
            } finally { await contexto.close(); }
        });

        // Área "Descontos acima do permitido": janela com as vendas acima do limite do grupo (recorte central).
        await capturar("descontos-classico.png", "Janela \"Descontos acima do permitido\" do relatório clássico (recorte central da tela)", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirClassico(contexto);
                await pagina.waitForSelector("#btnDescontos:not([hidden])", { timeout: 15000 });
                await pagina.click("#btnDescontos");
                await pagina.waitForSelector("#ovDesc .modal", { state: "visible" });
                await aguardarAnimacoes(pagina);
                const caixa = await pagina.locator("#ovDesc .modal").boundingBox();
                if (!caixa) throw new Error("a janela de descontos não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - MARGEM_AJUDA));
                const largura = Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 2 * MARGEM_AJUDA));
                return await capturaEstavel(pagina, "descontos-classico.png", avisos, { x, y: 0, width: largura, height: TELA_PC.height });
            } finally { await contexto.close(); }
        });
        // Editor "Descontos por grupo": o grupo é escolhido na lista que o banco devolve (nada é digitado).
        await capturar("descontos-grupos.png", "Janela \"Editar configurações\" do painel Relevo, com o grupo escolhido na lista do banco", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirPainel(contexto);
                await pagina.getByText(/^\s*Configurações\s*$/).first().click({ timeout: 8000 });
                await pagina.locator("[data-ed-abrir]").first().click({ timeout: 8000 });
                await pagina.waitForSelector(".dgEd select", { state: "visible", timeout: 8000 });
                await pagina.locator(".dgEd").scrollIntoViewIfNeeded();
                await aguardarAnimacoes(pagina);
                const caixa = await pagina.locator(".dgEd").boundingBox();
                if (!caixa) throw new Error("o editor de descontos não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - 48));
                const y = Math.max(0, Math.floor(caixa.y - 48));
                const largura = Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 96));
                const altura = Math.min(TELA_PC.height - y, Math.ceil(caixa.height + 96));
                return await capturaEstavel(pagina, "descontos-grupos.png", avisos, { x, y, width: largura, height: altura });
            } finally { await contexto.close(); }
        });
        // Editor "Atualização automática" (Configurações): intervalo, instalação automática, situação e botões.
        await capturar("atualizacao.png", "Janela \"Editar configurações\" do painel Relevo, na seção Atualização automática", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirPainel(contexto);
                await pagina.getByText(/^\s*Configurações\s*$/).first().click({ timeout: 8000 });
                await pagina.locator("[data-ed-abrir]").first().click({ timeout: 8000 });
                await pagina.waitForSelector("#edAtuRaiz .atuStatus", { state: "visible", timeout: 8000 });
                await pagina.waitForFunction(() => { const m = document.querySelector("#edAtuRaiz .atuMsg"); return m && m.textContent === ""; }, null, { timeout: 8000 });
                await pagina.locator("#edAtuRaiz").scrollIntoViewIfNeeded();
                await aguardarAnimacoes(pagina);
                const caixa = await pagina.locator("#edAtuRaiz").boundingBox();
                if (!caixa) throw new Error("o editor da atualização automática não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - 48));
                const y = Math.max(0, Math.floor(caixa.y - 64));
                const largura = Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 96));
                const altura = Math.min(TELA_PC.height - y, Math.ceil(caixa.height + 112));
                return await capturaEstavel(pagina, "atualizacao.png", avisos, { x, y, width: largura, height: altura });
            } finally { await contexto.close(); }
        });
        // Seção "PIN de acesso" (Configurações): só no computador do servidor; o campo nasce vazio.
        await capturar("pin-configuracoes.png", "Janela \"Editar configurações\" do painel Relevo, na seção PIN de acesso", async () => {
            const contexto = await contextoPc();
            try {
                const pagina = await abrirPainel(contexto);
                await pagina.setViewportSize({ width: TELA_PC.width, height: 1200 });   // a seção tem os dois PINs
                await pagina.getByText(/^\s*Configurações\s*$/).first().click({ timeout: 8000 });
                await pagina.locator("[data-ed-abrir]").first().click({ timeout: 8000 });
                await pagina.waitForFunction(() => { const s = document.querySelector("#edPinRaiz .atuStatus"); return s && s.textContent !== ""; }, null, { timeout: 8000 });
                await pagina.locator("#edPinRaiz").scrollIntoViewIfNeeded();
                await aguardarAnimacoes(pagina);
                const caixa = await pagina.locator("#edPinRaiz").boundingBox();
                if (!caixa) throw new Error("o editor do PIN não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - 48));
                const y = Math.max(0, Math.floor(caixa.y - 64));
                const largura = Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 96));
                const altura = Math.min(1200 - y, Math.ceil(caixa.height + 112));
                return await capturaEstavel(pagina, "pin-configuracoes.png", avisos, { x, y, width: largura, height: altura });
            } finally { await contexto.close(); }
        });
        await capturar("descontos-painel.png", "Painel \"Relevo\" com a janela \"Descontos acima do permitido\" aberta (celular)", async () => {
            const contexto = await contextoCelular();
            try {
                const pagina = await abrirPainel(contexto);
                await pagina.waitForSelector("#btnDesc:not([hidden])", { timeout: 15000 });
                await pagina.click("#btnDesc");
                await pagina.waitForSelector("#jDesc", { state: "visible" });
                await aguardarAnimacoes(pagina);
                await conferirRolagemLateral(pagina, "descontos-painel.png", avisos);
                return await capturaEstavel(pagina, "descontos-painel.png", avisos);
            } finally { await contexto.close(); }
        });

        // PIN de acesso: só aparece para quem entra pela rede; por isso usa o IP de rede da máquina
        // (e um segundo servidor, já com o PIN configurado). Sem IP de rede, a captura é pulada.
        await capturar("pin.png", "Página de PIN de acesso pela rede (recorte em volta do formulário)", async () => {
            const ip = ipDeRede();
            if (!ip) {
                avisos.push("pin.png não foi gerada: esta máquina não tem endereço IP de rede (o PIN só vale para acessos pela rede); o arquivo anterior, se existir, foi mantido.");
                return null;
            }
            const dirPin = montarPasta({ appName: NOME_LOJA, pinAcesso: PIN_EXEMPLO, pinAdmin: "987654" });
            pastas.push(dirPin);
            const srvPin = await iniciarServidor(dirPin);
            servidores.push(srvPin);
            const contexto = await contextoPc();
            try {
                const pagina = await novaPagina(contexto);
                await pagina.goto("http://" + ip + ":" + srvPin.base.split(":").pop() + "/entrar", { waitUntil: "load", timeout: 20000 });
                if (!(await pagina.locator("input[name=\"pin\"]").count())) throw new Error("o servidor não mostrou a página do PIN pelo endereço " + ip);
                await pagina.fill("input[name=\"pin\"]", PIN_EXEMPLO);   // o campo mostra só os pontos, nunca os dígitos
                await aguardarAnimacoes(pagina);
                const caixa = await pagina.locator("form").boundingBox();
                if (!caixa) throw new Error("o formulário do PIN não apareceu");
                const x = Math.max(0, Math.floor(caixa.x - MARGEM_PIN)), y = Math.max(0, Math.floor(caixa.y - MARGEM_PIN));
                const recorte = {
                    x, y,
                    width: Math.min(TELA_PC.width - x, Math.ceil(caixa.width + 2 * MARGEM_PIN)),
                    height: Math.min(TELA_PC.height - y, Math.ceil(caixa.height + 2 * MARGEM_PIN))
                };
                const imagem = await capturaEstavel(pagina, "pin.png", avisos, recorte);
                await capturar("pin-administrador.png", "Página para entrar com o PIN de administrador (recorte em volta do formulário)", async () => {
                    await pagina.goto("http://" + ip + ":" + srvPin.base.split(":").pop() + "/entrar?admin=1", { waitUntil: "load", timeout: 20000 });
                    await pagina.fill("input[name=\"pin\"]", "987654");
                    await aguardarAnimacoes(pagina);
                    return await capturaEstavel(pagina, "pin-administrador.png", avisos, recorte);
                });
                return imagem;
            } finally { await contexto.close(); }
        });

        // O banner usa as capturas do painel desta execução (por isso é a última imagem).
        await capturar("banner.png", "Banner do README (1280 x 400: marca, destaques e o painel no computador e no celular)", async () => {
            const imgPc = gerados.some(g => g.nome === "painel-pc.png") ? imagemDoBanner("painel-pc.png") : null;
            const imgCelular = gerados.some(g => g.nome === "painel-celular.png") ? imagemDoBanner("painel-celular.png") : null;
            if (!imgPc || !imgCelular) avisos.push("banner.png saiu só com o texto: as capturas do painel não foram geradas nesta execução.");
            const contexto = await navegador.newContext({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 2, locale: "pt-BR" });
            try {
                const pagina = await contexto.newPage();
                await pagina.setContent(htmlDoBanner(svgIcone, imgPc, imgCelular), { waitUntil: "load" });
                await pagina.waitForFunction(() => Array.from(document.images).every(i => i.complete && i.naturalWidth > 0));
                await pagina.evaluate(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; });
                return await capturaEstavel(pagina, "banner.png", avisos);
            } finally { await contexto.close(); }
        });
    } finally {
        // Sempre encerra o navegador e os servidores e apaga as pastas temporárias, mesmo após uma falha.
        if (navegador) await navegador.close().catch(() => {});
        encerrar();
        await esperar(500);
        limparPastas();
        process.removeListener("SIGINT", aoInterromper);
        process.removeListener("SIGTERM", aoInterromper);
    }

    // Resumo
    const largNome = Math.max(...gerados.map(g => g.nome.length), 7);
    console.log("\nArquivos gerados em " + path.relative(RAIZ_PROJETO, PASTA_SAIDA).split(path.sep).join("/") + "/:");
    for (const g of gerados) {
        console.log("  " + g.nome.padEnd(largNome) + "  " + (g.largura + " x " + g.altura).padEnd(11) + String(kb(g.bytes)).padStart(5) + " KB" +
            "  (do navegador: " + String(kb(g.bytesNavegador)).padStart(4) + " KB)  " + g.descricao);
    }
    if (avisos.length) { console.log("\nAvisos:"); avisos.forEach(a => console.log("  - " + a)); }
    if (falhas.length) { console.log("\nFalhas:"); falhas.forEach(f => console.log("  - " + f)); process.exitCode = 1; }
    else console.log("\nConcluído: " + gerados.length + " imagens.");
}

module.exports = { regravarPng, decodificarPng, lerBlocosPng, montarEstado };

if (require.main === module) {
    principal().catch(e => {
        console.error("\nERRO: " + String(e && e.message || e));
        process.exit(1);
    });
}
