// lib/bonus-meta.js — Bônus por meta de venda dos dentistas
// Klinov — Campo Grande, MS
//
// Regra (planos de remuneração da clínica):
//  - Conta só venda PARTICULAR: orçamento de tabela particular aprovado no mês, para o
//    profissional do orçamento. Convênio não conta. Valor = total do orçamento menos desconto.
//  - Desaprovação (total ou parcial) desconta no mês em que acontece.
//  - O bônus é por gatilho: a venda do mês cai numa faixa e recebe o valor da faixa; acima da
//    última faixa soma `incremento` a cada `passo` vendido. Abaixo da meta, zero.
//  - Prêmios por constância: bateu a meta em todos os meses do trimestre/semestre/ano =
//    percentual sobre a soma dos bônus mensais daquele período.
//  - Presença, NPS e permanência não são calculados aqui: o dono confere antes de pagar.

function r2(v) { return Math.round((Number(v) || 0) * 100) / 100 }
function dia(s) { return String(s || '').slice(0, 10) }
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim() }

async function linhas(client, sql, args) {
    try { return (await client.execute({ sql: sql, args: args || [] })).rows }
    catch (e) { if (/no such table|no such column/i.test(e.message || '')) return []; throw e }
}

// Tabelas que contam como venda particular: tipo 'particular' no cadastro de tabelas
// e as antigas do Clinicorp que começam com PARTICULAR (ex.: PARTICULAR2).
async function tabelasParticulares(client, clinica_id) {
    var rs = await linhas(client, "SELECT nome FROM precos_tabelas WHERE clinica_id=? AND tipo='particular'", [clinica_id])
    var set = {}
    rs.forEach(function (r) { set[norm(r.nome)] = true })
    return function (t) { var n = norm(t || 'PARTICULAR'); return !!set[n] || /^PARTICULAR/.test(n) }
}

// Garante que todo orçamento aprovado tem a linha de venda (data da aprovação).
// Pega também os que entraram pelo espelho do Clinicorp, que não passam pela rota.
async function sincronizarVendas(client, clinica_id, orcamento_id) {
    var filtro = orcamento_id ? ' AND o.id=?' : ''
    var args = [clinica_id].concat(orcamento_id ? [orcamento_id] : [])
    await client.execute({
        sql: "INSERT INTO vendas_registro(clinica_id, orcamento_id, profissional_id, tabela_preco, tipo, valor, data, obs) " +
            "SELECT o.clinica_id, o.id, o.profissional_id, o.tabela_preco, 'aprovacao', ROUND(COALESCE(o.valor_total,0) - COALESCE(o.desconto,0), 2), substr(o.data_aprovacao,1,10), NULL " +
            "FROM orcamentos o WHERE o.clinica_id=? AND o.status IN ('aprovado','desaprovado') AND o.data_aprovacao IS NOT NULL AND o.data_aprovacao<>''" + filtro +
            " AND NOT EXISTS (SELECT 1 FROM vendas_registro v WHERE v.clinica_id=o.clinica_id AND v.orcamento_id=o.id AND v.tipo='aprovacao')",
        args: args
    })
}

// Desaprovação: grava o estorno (valor negativo) no mês em que acontece.
async function registrarEstorno(client, clinica_id, orc, valor, data, obs) {
    if (!(Number(valor) > 0)) return
    await sincronizarVendas(client, clinica_id, orc.id)
    await client.execute({
        sql: "INSERT INTO vendas_registro(clinica_id, orcamento_id, profissional_id, tabela_preco, tipo, valor, data, obs) VALUES(?,?,?,?,?,?,?,?)",
        args: [clinica_id, orc.id, orc.profissional_id || null, orc.tabela_preco || null, 'estorno', -r2(valor), dia(data), String(obs || '').slice(0, 300)]
    })
}

function faixasDe(cfg) {
    var f = cfg.faixas
    if (typeof f === 'string') { try { f = JSON.parse(f) } catch (e) { f = [] } }
    return (Array.isArray(f) ? f : []).map(function (x) { return [Number(x[0]) || 0, Number(x[1]) || 0] })
        .filter(function (x) { return x[0] > 0 }).sort(function (a, b) { return a[0] - b[0] })
}

// Bônus do mês pela venda. Devolve { bonus, faixa, proximo_gatilho, falta }
function bonusDaVenda(venda, cfg) {
    var fx = faixasDe(cfg), meta = Number(cfg.meta) || 0, v = Number(venda) || 0
    var passo = Number(cfg.passo) || 0, inc = Number(cfg.incremento) || 0
    var bonus = 0, faixa = null, prox = null
    if (v >= meta) {
        for (var i = 0; i < fx.length; i++) if (v >= fx[i][0]) { bonus = fx[i][1]; faixa = fx[i][0] }
        var ult = fx.length ? fx[fx.length - 1] : null
        if (ult && v >= ult[0] && passo > 0 && inc > 0) {
            var n = Math.floor((v - ult[0]) / passo + 1e-9)
            bonus = ult[1] + n * inc
            faixa = ult[0] + n * passo
        }
    }
    for (var j = 0; j < fx.length; j++) if (fx[j][0] > v) { prox = fx[j][0]; break }
    if (prox === null && fx.length && passo > 0 && inc > 0) {
        var u = fx[fx.length - 1]
        prox = v < u[0] ? u[0] : u[0] + (Math.floor((v - u[0]) / passo + 1e-9) + 1) * passo
    }
    if (prox !== null && prox < meta) prox = meta
    return { bonus: r2(bonus), faixa: faixa, proximo_gatilho: prox, falta: prox !== null ? r2(prox - v) : null }
}

function vigenteNoMes(cfg, ym) {
    var ini = ym + '-01', fim = ym + '-31'
    if (cfg.valido_desde && dia(cfg.valido_desde) > fim) return false
    if (cfg.valido_ate && dia(cfg.valido_ate) < ini) return false
    return true
}

function configDoMes(cfgs, ym) {
    var v = cfgs.filter(function (c) { return vigenteNoMes(c, ym) })
    v.sort(function (a, b) { return dia(b.valido_desde).localeCompare(dia(a.valido_desde)) || (Number(b.id) || 0) - (Number(a.id) || 0) })
    return v[0] || null
}

function pad(n) { return (n < 10 ? '0' : '') + n }

// Último dia útil (seg–sex) de janeiro do ano informado
function ultimoDiaUtilJaneiro(ano) {
    for (var d = 31; d > 0; d--) { var w = new Date(Date.UTC(ano, 0, d)).getUTCDay(); if (w !== 0 && w !== 6) return ano + '-01-' + pad(d) }
}
function dia20(ano, mes) { while (mes > 12) { mes -= 12; ano++ } return ano + '-' + pad(mes) + '-20' }

// Resultado do ano para um profissional.
async function resultadoAno(client, clinica_id, profissional_id, ano) {
    ano = parseInt(ano) || new Date().getFullYear()
    var cfgs = await linhas(client, "SELECT * FROM bonus_meta_config WHERE clinica_id=? AND profissional_id=?", [clinica_id, profissional_id])
    await sincronizarVendas(client, clinica_id)
    var ehPart = await tabelasParticulares(client, clinica_id)
    var vs = await linhas(client, "SELECT v.tipo, v.valor, v.data, v.tabela_preco, v.orcamento_id, COALESCE(o.titulo,'') titulo, COALESCE(o.voucher_nome,'') voucher FROM vendas_registro v LEFT JOIN orcamentos o ON o.id=v.orcamento_id AND o.clinica_id=v.clinica_id WHERE v.clinica_id=? AND v.profissional_id=? AND v.data>=? AND v.data<=?",
        [clinica_id, profissional_id, ano + '-01-01', ano + '-12-31'])
    var porMes = {}
    vs.forEach(function (v) {
        if (!ehPart(v.tabela_preco)) return
        if (/CLUB/.test(norm(v.titulo + ' ' + v.voucher))) return
        var ym = dia(v.data).slice(0, 7)
        var m = porMes[ym] || (porMes[ym] = { aprovado: 0, estornado: 0, orcamentos: 0 })
        if (v.tipo === 'estorno') m.estornado += Number(v.valor) || 0
        else { m.aprovado += Number(v.valor) || 0; m.orcamentos++ }
    })
    var meses = []
    for (var i = 1; i <= 12; i++) {
        var ym = ano + '-' + pad(i), cfg = configDoMes(cfgs, ym), m = porMes[ym] || { aprovado: 0, estornado: 0, orcamentos: 0 }
        var venda = r2(m.aprovado + m.estornado)
        var b = cfg ? bonusDaVenda(venda, cfg) : { bonus: 0, faixa: null, proximo_gatilho: null, falta: null }
        meses.push({ mes: ym, com_regra: !!cfg, meta: cfg ? Number(cfg.meta) : null, aprovado: r2(m.aprovado), estornado: r2(m.estornado), orcamentos: m.orcamentos, venda: venda,
            bateu: !!cfg && venda >= Number(cfg.meta), bonus: b.bonus, faixa: b.faixa, proximo_gatilho: b.proximo_gatilho, falta: b.falta, pagar_em: dia20(ano, i + 1) })
    }
    var premios = []
    function premio(nome, ini, fim, campo, pagarEm) {
        var ms = meses.slice(ini - 1, fim), cfg = configDoMes(cfgs, ano + '-' + pad(fim))
        var pct = cfg ? Number(cfg[campo]) || 0 : 0
        if (!pct) return
        var todos = ms.every(function (m) { return m.bateu })
        var soma = r2(ms.reduce(function (s, m) { return s + m.bonus }, 0))
        premios.push({ nome: nome, de: ano + '-' + pad(ini), ate: ano + '-' + pad(fim), pct: pct, meses_batidos: ms.filter(function (m) { return m.bateu }).length, meses: ms.length,
            soma_bonus: soma, valor: todos ? r2(soma * pct / 100) : 0, ganhou: todos, pagar_em: pagarEm })
    }
    premio('1º trimestre', 1, 3, 'trimestral_pct', dia20(ano, 5))
    premio('2º trimestre', 4, 6, 'trimestral_pct', dia20(ano, 8))
    premio('3º trimestre', 7, 9, 'trimestral_pct', dia20(ano, 11))
    premio('4º trimestre', 10, 12, 'trimestral_pct', dia20(ano, 14))
    premio('1º semestre', 1, 6, 'semestral_pct', dia20(ano, 7))
    premio('2º semestre', 7, 12, 'semestral_pct', dia20(ano, 13))
    premio('Ano', 1, 12, 'anual_pct', ultimoDiaUtilJaneiro(ano + 1))
    var total = r2(meses.reduce(function (s, m) { return s + m.bonus }, 0) + premios.reduce(function (s, p) { return s + p.valor }, 0))
    return { ano: ano, configs: cfgs, meses: meses, premios: premios, total: total }
}

module.exports = { sincronizarVendas, registrarEstorno, bonusDaVenda, resultadoAno, faixasDe, ultimoDiaUtilJaneiro }
