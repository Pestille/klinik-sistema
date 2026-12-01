// lib/rotas/relatorios.js — Relatórios e metas (Fase 7)
// Klinov — Campo Grande, MS
//
// handle(route, ctx) devolve true quando respondeu. Toda query filtra clinica_id.
//
// Relatórios: um catálogo (RELATORIOS) em que cada item declara categoria, filtros
// e uma função que devolve { resumo, colunas, linhas, totais }. A tela é única e
// genérica (public/relatorios.js): lista por categoria, filtros, tabela,
// impressão e CSV. Dinheiro vem de movimentos() (lib/rotas/financeiro.js).
//
// Metas: metas_config por clínica ou por profissional, com tipos calculados em
// alcancado() — o mesmo cálculo serve a tela de metas e o dashboard analítico.

var fin = require('./financeiro')
var permissoes = require('../permissoes')
var DATA_RE = /^\d{4}-\d{2}-\d{2}$/
var DESM = "('desmarcado','cancelado')"
var ATEND = "('atendido','realizado','em_atendimento')"

function hojeCG() { return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10) }
function addDias(ymd, n) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
function difDias(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000) }
function r2(v) { return Math.round((Number(v) || 0) * 100) / 100 }
function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0 }
function ultimoDia(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }
function mesesEntre(de, ate) { var out = [], y = +de.slice(0, 4), m = +de.slice(5, 7); while ((y + '-' + String(m).padStart(2, '0')) <= ate.slice(0, 7) && out.length < 36) { out.push(y + '-' + String(m).padStart(2, '0')); m++; if (m > 12) { m = 1; y++ } } return out }
var NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
function rotMes(ym) { return NOMES_MES[+ym.slice(5, 7) - 1] + '/' + ym.slice(2, 4) }
function nasc(s) { s = String(s || ''); if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s.slice(6) + '-' + s.slice(3, 5) + '-' + s.slice(0, 2); return DATA_RE.test(s.slice(0, 10)) ? s.slice(0, 10) : null }
function idade(n, ref) { var d = nasc(n); if (!d) return null; var a = +ref.slice(0, 4) - +d.slice(0, 4); if (ref.slice(5) < d.slice(5)) a--; return a >= 0 && a < 130 ? a : null }

async function tentar(client, sql, args) {
    try { return (await client.execute({ sql: sql, args: args || [] })).rows }
    catch (e) { if (/no such (table|column)/i.test(e.message || '')) return []; throw e }
}

// Filtros comuns: de/ate (padrão mês corrente), profissional
function filtros(q) {
    var h = hojeCG()
    var de = DATA_RE.test(q.de || '') ? q.de : h.slice(0, 8) + '01'
    var ate = DATA_RE.test(q.ate || '') ? q.ate : ultimoDia(h.slice(0, 7))
    if (ate < de) { var t = de; de = ate; ate = t }
    if (difDias(de, ate) > 1100) de = addDias(ate, -1100)
    return { de: de, ate: ate, hoje: h, prof: parseInt(q.profissional_id, 10) || null, status: q.status || '', q: String(q.q || '').trim() }
}
function C(k, t, tipo) { return { k: k, t: t, tipo: tipo || 'texto' } }
function soma(linhas, k) { return r2(linhas.reduce(function (s, l) { return s + (Number(l[k]) || 0) }, 0)) }

var SEL_AG = "SELECT a.id, a.data_hora, a.hora_fim, a.status, a.tipo, a.procedimento, a.primeira_consulta, a.paciente_id, COALESCE(p.nome,a.paciente_nome) paciente, COALESCE(p.whatsapp,p.telefone) telefone, a.profissional_id, COALESCE(pr.nome,a.profissional_nome) profissional, COALESCE(c.nome,a.tipo) categoria FROM agendamentos a LEFT JOIN pacientes p ON p.id=a.paciente_id AND p.clinica_id=a.clinica_id LEFT JOIN profissionais pr ON pr.id=a.profissional_id AND pr.clinica_id=a.clinica_id LEFT JOIN agenda_categorias c ON c.id=a.categoria_id AND c.clinica_id=a.clinica_id WHERE a.clinica_id=? AND substr(a.data_hora,1,10) BETWEEN ? AND ?"
var STATUS_NOME = { agendado: 'Agendado', confirmado: 'Confirmado', em_espera: 'Em espera', em_atendimento: 'Em atendimento', atendido: 'Atendido', realizado: 'Atendido', atrasado: 'Atrasado', faltou: 'Faltou', desmarcado: 'Desmarcado', cancelado: 'Desmarcado', nao_confirmado: 'Não confirmado' }
async function agendamentos(client, cid, f, extra, args) {
    var sql = SEL_AG + (f.prof ? ' AND a.profissional_id=?' : '') + (extra || '') + ' ORDER BY a.data_hora LIMIT 5000'
    var rows = await tentar(client, sql, [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []).concat(args || []))
    return rows.map(function (a) { return { id: a.id, data: String(a.data_hora).slice(0, 10), hora: String(a.data_hora).slice(11, 16), paciente_id: a.paciente_id, paciente: a.paciente, telefone: a.telefone, profissional: a.profissional || '—', profissional_id: a.profissional_id, categoria: a.categoria || a.procedimento || '—', procedimento: a.procedimento || '', status: STATUS_NOME[a.status] || a.status || 'Agendado', status_id: a.status || 'agendado', primeira: Number(a.primeira_consulta) === 1 } })
}
function agrupar(lista, chave, campos) {
    var m = {}
    lista.forEach(function (x) { var k = typeof chave === 'function' ? chave(x) : x[chave]; k = k == null || k === '' ? '—' : k; m[k] = m[k] || { chave: k, n: 0 }; m[k].n++; (campos || []).forEach(function (c) { m[k][c[0]] = (m[k][c[0]] || 0) + c[1](x) }) })
    return Object.keys(m).map(function (k) { return m[k] }).sort(function (a, b) { return b.n - a.n })
}

// ════════════════════════════════════════════════════════════════
// CATÁLOGO
// ════════════════════════════════════════════════════════════════
var CATS = ['Agendamentos', 'Financeiro', 'Pacientes', 'Tratamentos', 'Estoque', 'Geral']
var R = []
function rel(id, cat, nome, desc, opts, run) { R.push({ id: id, cat: cat, nome: nome, desc: desc, filtros: opts.filtros || ['periodo'], perm: opts.perm || null, selects: opts.selects || null, rotulo_periodo: opts.rotulo_periodo || null, run: run }) }

// ── Agendamentos ──────────────────────────────────────────────────
rel('ag-geral', 'Agendamentos', 'Geral', 'Todos os agendamentos do período com situação, categoria e profissional.', { filtros: ['periodo', 'profissional', 'status_agenda'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f, f.status ? (f.status === 'desmarcado' ? ' AND a.status IN ' + DESM : ' AND a.status=?') : '', f.status && f.status !== 'desmarcado' ? [f.status] : [])
    var desm = l.filter(function (x) { return /desmarcado|cancelado/.test(x.status_id) }).length, falt = l.filter(function (x) { return x.status_id === 'faltou' }).length, at = l.filter(function (x) { return /atendido|realizado|em_atendimento/.test(x.status_id) }).length
    return { resumo: [['Agendamentos', l.length, 'num'], ['Atendidos', at, 'num'], ['Faltas', falt, 'num'], ['Desmarcados', desm, 'num'], ['Taxa de falta', pct(falt, l.length - desm), 'pct']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('profissional', 'Profissional'), C('categoria', 'Categoria'), C('status', 'Situação')], linhas: l }
})
rel('ag-desmarcacoes', 'Agendamentos', 'Desmarcações', 'Consultas desmarcadas no período e se o paciente já remarcou.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f, ' AND a.status IN ' + DESM)
    var fut = {}
    ;(await tentar(c, "SELECT DISTINCT paciente_id FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10)>=? AND COALESCE(status,'') NOT IN ('desmarcado','cancelado','faltou')", [cid, f.hoje])).forEach(function (x) { fut[x.paciente_id] = 1 })
    l.forEach(function (x) { x.remarcou = fut[x.paciente_id] ? 'Sim' : 'Não' })
    return { resumo: [['Desmarcações', l.length, 'num'], ['Já remarcaram', l.filter(function (x) { return x.remarcou === 'Sim' }).length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('profissional', 'Profissional'), C('categoria', 'Categoria'), C('remarcou', 'Remarcou')], linhas: l }
})
rel('ag-faltas', 'Agendamentos', 'Faltas', 'Pacientes que faltaram no período.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f, " AND a.status='faltou'")
    var tot = (await tentar(c, "SELECT COUNT(*) n FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND COALESCE(status,'') NOT IN " + DESM + (f.prof ? ' AND profissional_id=?' : ''), [cid, f.de, f.ate].concat(f.prof ? [f.prof] : [])))[0]
    return { resumo: [['Faltas', l.length, 'num'], ['Taxa de falta', pct(l.length, tot ? Number(tot.n) : 0), 'pct']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('profissional', 'Profissional'), C('categoria', 'Categoria')], linhas: l }
})
rel('ag-primeira', 'Agendamentos', 'Primeira consulta', 'Primeiras consultas do período, comparecimento e se viraram orçamento aprovado.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f, " AND (a.primeira_consulta=1 OR NOT EXISTS (SELECT 1 FROM agendamentos a2 WHERE a2.clinica_id=a.clinica_id AND a2.paciente_id=a.paciente_id AND a2.data_hora<a.data_hora AND COALESCE(a2.status,'') NOT IN ('desmarcado','cancelado','faltou'))) AND a.paciente_id IS NOT NULL")
    var aprov = {}
    ;(await tentar(c, "SELECT DISTINCT paciente_id FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,data_criacao),1,10)>=?", [cid, f.de])).forEach(function (x) { aprov[x.paciente_id] = 1 })
    l = l.filter(function (x) { return !/desmarcado|cancelado/.test(x.status_id) })
    l.forEach(function (x) { x.converteu = aprov[x.paciente_id] ? 'Sim' : 'Não' })
    var falt = l.filter(function (x) { return x.status_id === 'faltou' }).length, conv = l.filter(function (x) { return x.converteu === 'Sim' }).length
    return { resumo: [['Primeiras consultas', l.length, 'num'], ['Faltas na 1ª', falt, 'num'], ['Viraram tratamento', conv, 'num'], ['Conversão', pct(conv, l.length - falt), 'pct']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('profissional', 'Profissional'), C('status', 'Situação'), C('converteu', 'Orçamento aprovado')], linhas: l }
})
rel('ag-categoria', 'Agendamentos', 'Categoria', 'Quantidade de agendamentos por categoria, com faltas e desmarcações.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f)
    var g = agrupar(l, 'categoria', [['faltas', function (x) { return x.status_id === 'faltou' ? 1 : 0 }], ['desm', function (x) { return /desmarcado|cancelado/.test(x.status_id) ? 1 : 0 }]])
    var linhas = g.map(function (x) { return { categoria: x.chave, total: x.n, perc: pct(x.n, l.length), faltas: x.faltas, desmarcados: x.desm } })
    return { grafico: { tipo: 'barras', rotulo: 'categoria', valor: 'total' }, colunas: [C('categoria', 'Categoria'), C('total', 'Agendamentos', 'num'), C('perc', '% do total', 'pct'), C('faltas', 'Faltas', 'num'), C('desmarcados', 'Desmarcados', 'num')], linhas: linhas, totais: { total: l.length, faltas: soma(linhas, 'faltas'), desmarcados: soma(linhas, 'desmarcados') } }
})
rel('ag-profissional', 'Agendamentos', 'Por profissional', 'Agenda de cada profissional: atendidos, faltas, desmarcações e taxa de falta.', { filtros: ['periodo'] }, async function (c, cid, f) {
    var l = await agendamentos(c, cid, f)
    var g = agrupar(l, 'profissional', [['at', function (x) { return /atendido|realizado|em_atendimento/.test(x.status_id) ? 1 : 0 }], ['fa', function (x) { return x.status_id === 'faltou' ? 1 : 0 }], ['de', function (x) { return /desmarcado|cancelado/.test(x.status_id) ? 1 : 0 }], ['pr', function (x) { return x.primeira ? 1 : 0 }]])
    var linhas = g.map(function (x) { return { profissional: x.chave, total: x.n, atendidos: x.at, faltas: x.fa, desmarcados: x.de, primeiras: x.pr, taxa_falta: pct(x.fa, x.n - x.de) } })
    return { grafico: { tipo: 'barras', rotulo: 'profissional', valor: 'total' }, colunas: [C('profissional', 'Profissional'), C('total', 'Agendamentos', 'num'), C('atendidos', 'Atendidos', 'num'), C('faltas', 'Faltas', 'num'), C('desmarcados', 'Desmarcados', 'num'), C('primeiras', '1ª consulta', 'num'), C('taxa_falta', 'Taxa de falta', 'pct')], linhas: linhas,
        totais: { total: l.length, atendidos: soma(linhas, 'atendidos'), faltas: soma(linhas, 'faltas'), desmarcados: soma(linhas, 'desmarcados'), primeiras: soma(linhas, 'primeiras') } }
})
rel('ag-alertas', 'Agendamentos', 'Alertas de retorno', 'Retornos previstos no período e se já foram agendados.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT ar.*, p.nome paciente, COALESCE(p.whatsapp,p.telefone) telefone, pr.nome profissional FROM alertas_retorno ar LEFT JOIN pacientes p ON p.id=ar.paciente_id AND p.clinica_id=ar.clinica_id LEFT JOIN profissionais pr ON pr.id=ar.profissional_id AND pr.clinica_id=ar.clinica_id WHERE ar.clinica_id=? AND ar.data_retorno BETWEEN ? AND ?" + (f.prof ? ' AND ar.profissional_id=?' : '') + " ORDER BY ar.data_retorno", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { return { data: x.data_retorno, paciente_id: x.paciente_id, paciente: x.paciente, telefone: x.telefone, profissional: x.profissional || '—', motivo: x.motivo || '', situacao: x.status === 'agendado' || x.agendamento_id ? 'Agendado' : x.data_retorno < f.hoje ? 'Atrasado' : 'Pendente' } })
    return { resumo: [['Alertas', l.length, 'num'], ['Agendados', l.filter(function (x) { return x.situacao === 'Agendado' }).length, 'num'], ['Atrasados', l.filter(function (x) { return x.situacao === 'Atrasado' }).length, 'num']],
        colunas: [C('data', 'Retorno previsto', 'data'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('profissional', 'Profissional'), C('motivo', 'Motivo'), C('situacao', 'Situação')], linhas: l }
})

// ── Financeiro ────────────────────────────────────────────────────
rel('fin-conta-corrente', 'Financeiro', 'Conta corrente', 'Todas as entradas e saídas do período (regime de caixa).', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var mv = await fin.movimentos(c, cid, f.de, f.ate)
    var l = mv.map(function (m) { return { data: m.data, tipo: m.tipo === 'entrada' ? 'Entrada' : 'Saída', forma: m.forma, descricao: m.descricao, paciente_id: m.paciente_id, paciente: m.paciente_nome || '', categoria: m.categoria || m.classificacao || '', valor: m.tipo === 'entrada' ? m.valor : -m.valor } })
    var ent = soma(l.filter(function (x) { return x.valor > 0 }), 'valor'), sai = -soma(l.filter(function (x) { return x.valor < 0 }), 'valor')
    return { resumo: [['Entradas', ent, 'moeda'], ['Saídas', sai, 'moeda'], ['Saldo', r2(ent - sai), 'moeda']], colunas: [C('data', 'Data', 'data'), C('tipo', 'Tipo'), C('forma', 'Forma'), C('descricao', 'Descrição'), C('paciente', 'Paciente', 'paciente'), C('categoria', 'Categoria'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: r2(ent - sai) } }
})
rel('fin-caixa', 'Financeiro', 'Caixa por forma de pagamento', 'Entradas e saídas do período agrupadas por forma de pagamento.', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var mv = await fin.movimentos(c, cid, f.de, f.ate)
    var g = agrupar(mv, 'forma', [['ent', function (m) { return m.tipo === 'entrada' ? m.valor : 0 }], ['sai', function (m) { return m.tipo === 'saida' ? m.valor : 0 }]])
    var l = g.map(function (x) { return { forma: x.chave, qtd: x.n, entradas: r2(x.ent), saidas: r2(x.sai), saldo: r2(x.ent - x.sai) } }).sort(function (a, b) { return b.entradas - a.entradas })
    return { grafico: { tipo: 'barras', rotulo: 'forma', valor: 'entradas' }, colunas: [C('forma', 'Forma'), C('qtd', 'Transações', 'num'), C('entradas', 'Entradas', 'moeda'), C('saidas', 'Saídas', 'moeda'), C('saldo', 'Saldo', 'moeda')], linhas: l, totais: { qtd: soma(l, 'qtd'), entradas: soma(l, 'entradas'), saidas: soma(l, 'saidas'), saldo: soma(l, 'saldo') } }
})
rel('fin-fluxo', 'Financeiro', 'Fluxo financeiro mensal', 'Entradas, saídas, resultado e saldo acumulado mês a mês.', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var mv = await fin.movimentos(c, cid, f.de.slice(0, 8) + '01', ultimoDia(f.ate.slice(0, 7)))
    // Configurações › Relatórios: saldo de partida do acumulado
    var ac = Number((await require('../config').lerCfg(c, cid)).relatorios.montante_inicial) || 0
    var l = mesesEntre(f.de, f.ate).map(function (ym) {
        var e = 0, s = 0
        mv.forEach(function (m) { if (m.data.slice(0, 7) === ym) { if (m.tipo === 'entrada') e += m.valor; else s += m.valor } })
        ac += e - s
        return { mes: rotMes(ym), entradas: r2(e), saidas: r2(s), resultado: r2(e - s), acumulado: r2(ac) }
    })
    return { grafico: { tipo: 'barras', rotulo: 'mes', valor: 'resultado' }, colunas: [C('mes', 'Mês'), C('entradas', 'Entradas', 'moeda'), C('saidas', 'Saídas', 'moeda'), C('resultado', 'Resultado', 'moeda'), C('acumulado', 'Acumulado', 'moeda')], linhas: l, totais: { entradas: soma(l, 'entradas'), saidas: soma(l, 'saidas'), resultado: soma(l, 'resultado') } }
})
rel('fin-dre', 'Financeiro', 'DRE', 'Demonstrativo de resultado por mês, com análise vertical (% da receita).', { perm: 'financeiro.dre' }, async function (c, cid, f) {
    var meses = mesesEntre(f.de, f.ate), mv = await fin.movimentos(c, cid, meses[0] + '-01', ultimoDia(meses[meses.length - 1]))
    var contas = [['receita', '(+) Receita bruta'], ['impostos', '(−) Impostos'], ['liquida', '(=) Receita líquida'], ['fixos', '(−) Custos fixos'], ['variaveis', '(−) Custos variáveis'], ['marketing', '(−) Marketing'], ['outras', '(−) Outras despesas'], ['operacional', '(=) Resultado operacional'], ['invest', '(−) Investimentos'], ['final', '(=) Resultado final']]
    var cfgRel = (await require('../config').lerCfg(c, cid)).relatorios, dreMapa = cfgRel.dre_mapa || {}
    var por = {}
    meses.concat(['total']).forEach(function (ym) { por[ym] = { receita: 0, impostos: 0, fixos: 0, variaveis: 0, marketing: 0, outras: 0, invest: 0 } })
    mv.forEach(function (m) {
        var ym = m.data.slice(0, 7); if (!por[ym]) return
        var k = m.tipo === 'entrada' ? 'receita' : { 'Impostos': 'impostos', 'Custo Fixo': 'fixos', 'Custo Variável': 'variaveis', 'Marketing': 'marketing', 'Investimento': 'invest' }[m.classificacao] || 'outras'
        // Configurações › Relatórios: categoria da despesa apontada para outra linha do DRE
        var kMapa = m.tipo === 'entrada' ? null : dreMapa[String(m.categoria || '').trim().toLowerCase()]
        if (kMapa === 'ignorar') return
        if (kMapa && por[ym][kMapa] !== undefined) k = kMapa
        por[ym][k] += m.valor; por.total[k] += m.valor
    })
    Object.keys(por).forEach(function (ym) { var p = por[ym]; p.liquida = p.receita - p.impostos; p.operacional = p.liquida - p.fixos - p.variaveis - p.marketing - p.outras; p.final = p.operacional - p.invest })
    // Configurações › Relatórios: provisão de IR e CSLL sobre o resultado positivo
    var irP = Number(cfgRel.ir_pct) || 0, csP = Number(cfgRel.csll_pct) || 0
    if (irP > 0 || csP > 0) {
        Object.keys(por).forEach(function (ym) { var p = por[ym], base = Math.max(p.final, 0); p.ir = base * irP / 100; p.csll = base * csP / 100; p.lucro = p.final - p.ir - p.csll })
        contas = contas.concat([['ir', '(−) Provisão IR (' + irP + '%)'], ['csll', '(−) Provisão CSLL (' + csP + '%)'], ['lucro', '(=) Lucro líquido']])
    }
    var cols = [C('conta', 'Conta')].concat(meses.map(function (ym) { return C(ym, rotMes(ym), 'moeda') })).concat([C('total', 'Total', 'moeda'), C('av', 'AV %', 'pct')])
    var l = contas.map(function (ct) { var o = { conta: ct[1], _destaque: /^\(=\)/.test(ct[1]) }; meses.forEach(function (ym) { o[ym] = r2(por[ym][ct[0]]) }); o.total = r2(por.total[ct[0]]); o.av = pct(Math.abs(o.total), por.total.receita); return o })
    return { colunas: cols, linhas: l, resumo: [['Receita bruta', r2(por.total.receita), 'moeda'], ['Resultado final', r2(por.total.final), 'moeda'], ['Margem', pct(por.total.final, por.total.receita), 'pct']] }
})
rel('fin-contas-pagar', 'Financeiro', 'Contas a pagar', 'Contas com vencimento no período, pagas e em aberto.', { perm: 'financeiro.contas', filtros: ['periodo', 'status_conta'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT * FROM contas_pagar WHERE clinica_id=? AND status<>'cancelada' AND substr(vencimento,1,10) BETWEEN ? AND ?" + (f.status === 'paga' ? " AND status='paga'" : f.status === 'aberta' ? " AND status<>'paga'" : '') + " ORDER BY vencimento", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { vencimento: String(x.vencimento).slice(0, 10), descricao: x.descricao, fornecedor: x.fornecedor || '', tipo: x.classificacao || '', categoria: x.categoria || '', pagamento: x.pagamento ? String(x.pagamento).slice(0, 10) : '', situacao: x.status === 'paga' ? 'Paga' : String(x.vencimento).slice(0, 10) < f.hoje ? 'Vencida' : 'Aberta', valor: r2(x.valor) } })
    return { resumo: [['Total', soma(l, 'valor'), 'moeda'], ['Pago', soma(l.filter(function (x) { return x.situacao === 'Paga' }), 'valor'), 'moeda'], ['Vencido', soma(l.filter(function (x) { return x.situacao === 'Vencida' }), 'valor'), 'moeda']],
        colunas: [C('vencimento', 'Vencimento', 'data'), C('descricao', 'Descrição'), C('fornecedor', 'Fornecedor'), C('tipo', 'Tipo'), C('categoria', 'Categoria'), C('situacao', 'Situação'), C('pagamento', 'Pago em', 'data'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
rel('fin-recibos', 'Financeiro', 'Recebimentos por paciente', 'Tudo o que cada paciente pagou no período (base para recibos e Receita Saúde).', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var mv = (await fin.movimentos(c, cid, f.de, f.ate)).filter(function (m) { return m.tipo === 'entrada' && (m.paciente_id || m.paciente_nome) })
    var g = agrupar(mv, function (m) { return (m.paciente_id || '') + '|' + (m.paciente_nome || '') }, [['v', function (m) { return m.valor }]])
    var cpf = {}
    ;(await tentar(c, "SELECT id, cpf FROM pacientes WHERE clinica_id=?", [cid])).forEach(function (p) { cpf[p.id] = p.cpf })
    var l = g.map(function (x) { var p = x.chave.split('|'); return { paciente_id: +p[0] || null, paciente: p.slice(1).join('|'), cpf: cpf[p[0]] || '', pagamentos: x.n, valor: r2(x.v) } }).sort(function (a, b) { return b.valor - a.valor })
    return { colunas: [C('paciente', 'Paciente', 'paciente'), C('cpf', 'CPF'), C('pagamentos', 'Pagamentos', 'num'), C('valor', 'Total pago', 'moeda')], linhas: l, totais: { pagamentos: soma(l, 'pagamentos'), valor: soma(l, 'valor') } }
})
rel('fin-comissoes', 'Financeiro', 'Pagamentos e comissões', 'Comissões geradas no período por profissional, pagas e pendentes.', { perm: 'financeiro.comissoes', filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT profissional_id, profissional_nome, status, COUNT(*) n, SUM(valor_comissao) v FROM comissoes_lancamentos WHERE clinica_id=? AND substr(data_referencia,1,10) BETWEEN ? AND ? AND status<>'cancelado'" + (f.prof ? ' AND profissional_id=?' : '') + " GROUP BY profissional_id, profissional_nome, status", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var m = {}
    rows.forEach(function (x) { var k = x.profissional_nome || '—'; m[k] = m[k] || { profissional: k, qtd: 0, pago: 0, pendente: 0 }; m[k].qtd += Number(x.n); m[k][x.status === 'pago' ? 'pago' : 'pendente'] += Number(x.v) || 0 })
    var l = Object.keys(m).map(function (k) { var o = m[k]; o.pago = r2(o.pago); o.pendente = r2(o.pendente); o.total = r2(o.pago + o.pendente); return o }).sort(function (a, b) { return b.total - a.total })
    return { colunas: [C('profissional', 'Profissional'), C('qtd', 'Comissões', 'num'), C('pago', 'Pago', 'moeda'), C('pendente', 'A pagar', 'moeda'), C('total', 'Total', 'moeda')], linhas: l, totais: { qtd: soma(l, 'qtd'), pago: soma(l, 'pago'), pendente: soma(l, 'pendente'), total: soma(l, 'total') } }
})
rel('fin-lancamentos', 'Financeiro', 'Lançamentos manuais', 'Lançamentos feitos à mão na conta corrente, com quem lançou.', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT l.*, cb.nome conta FROM lancamentos l LEFT JOIN contas_bancarias cb ON cb.id=l.conta_id AND cb.clinica_id=l.clinica_id WHERE l.clinica_id=? AND substr(l.data,1,10) BETWEEN ? AND ? ORDER BY l.data, l.id", [cid, f.de, f.ate])
    var l = rows.map(function (x) { var s = /sa[ií]da|estorno/i.test(x.tipo || ''); return { data: String(x.data).slice(0, 10), tipo: x.tipo, descricao: x.descricao || '', categoria: x.categoria || '', conta: x.conta || 'Caixa geral', criado_por: x.criado_por_nome || '', valor: s ? -r2(x.valor) : r2(x.valor) } })
    return { colunas: [C('data', 'Data', 'data'), C('tipo', 'Tipo'), C('descricao', 'Descrição'), C('categoria', 'Categoria'), C('conta', 'Conta'), C('criado_por', 'Lançado por'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})

// Clinicorp: Financeiro › "Todos lançamentos" — tudo o que foi lançado no período,
// de qualquer origem: vendas (tratamentos aprovados), parcelas, contas a pagar e
// lançamentos da conta corrente.
rel('fin-todos-lancamentos', 'Financeiro', 'Todos lançamentos', 'Vendas, parcelas, contas a pagar e lançamentos da conta corrente no período, numa lista só.', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var l = []
    var vendas = await tentar(c, "SELECT o.id, substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) dt, o.titulo, o.valor_total, o.desconto, o.paciente_id, p.nome paciente FROM orcamentos o LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE o.clinica_id=? AND o.status='aprovado' AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ?", [cid, f.de, f.ate])
    vendas.forEach(function (x) { l.push({ data: x.dt, origem: 'Venda', descricao: (x.titulo || 'Tratamento') + ' · orçamento #' + x.id, paciente_id: x.paciente_id, nome: x.paciente || '', forma: '', situacao: 'Aprovado', valor: r2((Number(x.valor_total) || 0) - (Number(x.desconto) || 0)) }) })
    var parc = await tentar(c, "SELECT x.*, p.nome paciente FROM parcelas_orcamento x LEFT JOIN pacientes p ON p.id=x.paciente_id AND p.clinica_id=x.clinica_id WHERE x.clinica_id=? AND substr(x.data_vencimento,1,10) BETWEEN ? AND ? AND COALESCE(x.status,'')<>'cancelado'", [cid, f.de, f.ate])
    parc.forEach(function (x) { var pago = x.status === 'pago'; l.push({ data: String(x.data_vencimento).slice(0, 10), origem: 'Parcela', descricao: (x.tipo === 'entrada' ? 'Entrada' : 'Parcela ' + x.numero_parcela + '/' + x.total_parcelas) + ' · orçamento #' + x.orcamento_id, paciente_id: x.paciente_id, nome: x.paciente || '', forma: x.forma_pagamento || '', situacao: pago ? 'Recebido' : (String(x.data_vencimento).slice(0, 10) < hojeCG() ? 'Vencido' : 'A receber'), valor: r2(pago && Number(x.valor_pago) ? x.valor_pago : x.valor) }) })
    var pagar = await tentar(c, "SELECT * FROM contas_pagar WHERE clinica_id=? AND substr(vencimento,1,10) BETWEEN ? AND ? AND COALESCE(status,'')<>'cancelado'", [cid, f.de, f.ate])
    pagar.forEach(function (x) { var pg = /pag|realiz/i.test(x.status || ''); l.push({ data: String(x.vencimento).slice(0, 10), origem: 'Conta a pagar', descricao: x.descricao || '', paciente_id: null, nome: x.fornecedor || '', forma: x.forma_pagamento || '', situacao: pg ? 'Pago' : (String(x.vencimento).slice(0, 10) < hojeCG() ? 'Vencido' : 'A pagar'), valor: -r2(x.valor) }) })
    var lanc = await tentar(c, "SELECT * FROM lancamentos WHERE clinica_id=? AND substr(data,1,10) BETWEEN ? AND ? AND parcela_orcamento_id IS NULL AND conta_pagar_id IS NULL", [cid, f.de, f.ate])
    lanc.forEach(function (x) { var sd = /sa[ií]da|estorno|despesa/i.test(x.tipo || ''); l.push({ data: String(x.data).slice(0, 10), origem: 'Conta corrente', descricao: x.descricao || '', paciente_id: x.paciente_id, nome: x.paciente_nome || '', forma: x.forma_pagamento || '', situacao: sd ? 'Saída' : 'Entrada', valor: sd ? -r2(x.valor) : r2(x.valor) }) })
    l.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0 })
    function tot(o) { return soma(l.filter(function (x) { return x.origem === o }), 'valor') }
    return { resumo: [['Vendas', tot('Venda'), 'moeda'], ['Parcelas', tot('Parcela'), 'moeda'], ['Contas a pagar', tot('Conta a pagar'), 'moeda'], ['Conta corrente', tot('Conta corrente'), 'moeda']],
        colunas: [C('data', 'Data', 'data'), C('origem', 'Origem'), C('descricao', 'Descrição'), C('nome', 'Paciente / fornecedor'), C('forma', 'Forma'), C('situacao', 'Situação'), C('valor', 'Valor', 'moeda')], linhas: l }
})

// ── Pacientes ─────────────────────────────────────────────────────
rel('pac-novos', 'Pacientes', 'Novos pacientes', 'Pacientes cadastrados no período e como conheceram a clínica.', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT id, nome, COALESCE(whatsapp,telefone) telefone, como_conheceu, indicado_por_nome, substr(COALESCE(criado_em,''),1,10) cad FROM pacientes WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ? ORDER BY criado_em", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { data: x.cad, paciente_id: x.id, paciente: x.nome, telefone: x.telefone || '', origem: x.como_conheceu || 'Não informado', indicado_por: x.indicado_por_nome || '' } })
    return { grafico: { tipo: 'barras', dados: agrupar(l, 'origem').map(function (x) { return { rotulo: x.chave, valor: x.n } }) }, resumo: [['Novos pacientes', l.length, 'num']],
        colunas: [C('data', 'Cadastro', 'data'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('origem', 'Como conheceu'), C('indicado_por', 'Indicado por')], linhas: l }
})
rel('pac-aniversariantes', 'Pacientes', 'Aniversariantes', 'Pacientes ativos que fazem aniversário no período.', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT id, nome, COALESCE(whatsapp,telefone) telefone, email, data_nascimento FROM pacientes WHERE clinica_id=? AND COALESCE(ativo,1)=1 AND data_nascimento IS NOT NULL AND data_nascimento<>''", [cid])
    var l = []
    rows.forEach(function (p) {
        var n = nasc(p.data_nascimento); if (!n) return
        for (var y = +f.de.slice(0, 4); y <= +f.ate.slice(0, 4); y++) { var d = y + n.slice(4); if (d >= f.de && d <= f.ate) l.push({ data: d, paciente_id: p.id, paciente: p.nome, idade: y - +n.slice(0, 4), telefone: p.telefone || '', email: p.email || '' }) }
    })
    l.sort(function (a, b) { return a.data.localeCompare(b.data) })
    return { resumo: [['Aniversariantes', l.length, 'num']], colunas: [C('data', 'Aniversário', 'data'), C('paciente', 'Paciente', 'paciente'), C('idade', 'Fará', 'num'), C('telefone', 'Telefone'), C('email', 'E-mail')], linhas: l.slice(0, 3000) }
})
rel('pac-faixa-etaria', 'Pacientes', 'Faixa etária', 'Distribuição dos pacientes ativos por idade e sexo.', { filtros: [] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT data_nascimento, sexo FROM pacientes WHERE clinica_id=? AND COALESCE(ativo,1)=1", [cid])
    var faixas = [['0 a 12', 0, 12], ['13 a 17', 13, 17], ['18 a 29', 18, 29], ['30 a 39', 30, 39], ['40 a 49', 40, 49], ['50 a 59', 50, 59], ['60 a 69', 60, 69], ['70 ou mais', 70, 200]]
    var l = faixas.map(function (fx) { return { faixa: fx[0], feminino: 0, masculino: 0, outro: 0, total: 0 } }).concat([{ faixa: 'Sem data de nascimento', feminino: 0, masculino: 0, outro: 0, total: 0 }])
    rows.forEach(function (p) {
        var i = idade(p.data_nascimento, f.hoje), k = /^f/i.test(p.sexo || '') ? 'feminino' : /^m/i.test(p.sexo || '') ? 'masculino' : 'outro'
        var ix = i == null ? l.length - 1 : faixas.findIndex(function (fx) { return i >= fx[1] && i <= fx[2] })
        l[ix][k]++; l[ix].total++
    })
    l.forEach(function (x) { x.perc = pct(x.total, rows.length) })
    return { grafico: { tipo: 'barras', rotulo: 'faixa', valor: 'total' }, colunas: [C('faixa', 'Faixa etária'), C('feminino', 'Feminino', 'num'), C('masculino', 'Masculino', 'num'), C('outro', 'Não informado', 'num'), C('total', 'Total', 'num'), C('perc', '%', 'pct')], linhas: l, totais: { feminino: soma(l, 'feminino'), masculino: soma(l, 'masculino'), outro: soma(l, 'outro'), total: rows.length } }
})
rel('pac-localizacao', 'Pacientes', 'Localização', 'Pacientes ativos por cidade e bairro.', { filtros: [] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT COALESCE(NULLIF(TRIM(cidade),''),'Não informada') cidade, COALESCE(NULLIF(TRIM(bairro),''),'Não informado') bairro, COUNT(*) n FROM pacientes WHERE clinica_id=? AND COALESCE(ativo,1)=1 GROUP BY 1,2 ORDER BY n DESC LIMIT 500", [cid])
    var tot = rows.reduce(function (s, x) { return s + Number(x.n) }, 0)
    var l = rows.map(function (x) { return { cidade: x.cidade, bairro: x.bairro, pacientes: Number(x.n), perc: pct(Number(x.n), tot) } })
    return { colunas: [C('cidade', 'Cidade'), C('bairro', 'Bairro'), C('pacientes', 'Pacientes', 'num'), C('perc', '%', 'pct')], linhas: l, totais: { pacientes: tot } }
})
rel('pac-indicacoes', 'Pacientes', 'Origem e indicações', 'Como os pacientes conheceram a clínica e quem mais indicou (cadastros no período).', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT COALESCE(NULLIF(TRIM(como_conheceu),''),'Não informado') origem, indicado_por_nome FROM pacientes WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ?", [cid, f.de, f.ate])
    var g = agrupar(rows, 'origem')
    var ind = agrupar(rows.filter(function (x) { return x.indicado_por_nome }), 'indicado_por_nome').slice(0, 10)
    return { grafico: { tipo: 'barras', dados: g.map(function (x) { return { rotulo: x.chave, valor: x.n } }) }, resumo: ind.map(function (x) { return ['Indicou: ' + x.chave, x.n, 'num'] }).slice(0, 4),
        colunas: [C('origem', 'Como conheceu'), C('pacientes', 'Pacientes', 'num'), C('perc', '%', 'pct')], linhas: g.map(function (x) { return { origem: x.chave, pacientes: x.n, perc: pct(x.n, rows.length) } }), totais: { pacientes: rows.length } }
})
rel('pac-orcamentos', 'Pacientes', 'Orçamentos', 'Orçamentos criados no período, situação e valor.', { filtros: ['periodo', 'profissional', 'status_orcamento'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT o.*, p.nome paciente FROM orcamentos o LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE o.clinica_id=? AND substr(o.data_criacao,1,10) BETWEEN ? AND ?" + (f.prof ? ' AND o.profissional_id=?' : '') + (f.status ? ' AND COALESCE(o.status,\'aberto\')=?' : '') + " ORDER BY o.data_criacao", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []).concat(f.status ? [f.status] : []))
    var SN = { aberto: 'Em aberto', aprovado: 'Aprovado', reprovado: 'Reprovado', desaprovado: 'Desaprovado' }
    var l = rows.map(function (o) { return { data: String(o.data_criacao).slice(0, 10), paciente_id: o.paciente_id, paciente: o.paciente || '', titulo: o.titulo || 'Orçamento #' + o.id, profissional: o.profissional_nome || '', tabela: o.tabela_preco || '', situacao: SN[o.status || 'aberto'] || o.status, valor: r2((Number(o.valor_total) || 0) - (Number(o.desconto) || 0)) } })
    var ap = l.filter(function (x) { return x.situacao === 'Aprovado' })
    return { resumo: [['Orçamentos', l.length, 'num'], ['Valor orçado', soma(l, 'valor'), 'moeda'], ['Aprovado', soma(ap, 'valor'), 'moeda'], ['Conversão (valor)', pct(soma(ap, 'valor'), soma(l, 'valor')), 'pct']],
        colunas: [C('data', 'Data', 'data'), C('paciente', 'Paciente', 'paciente'), C('titulo', 'Tratamento'), C('profissional', 'Profissional'), C('tabela', 'Tabela'), C('situacao', 'Situação'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
rel('pac-oportunidades', 'Pacientes', 'Oportunidades e conversão', 'Por mês: orçamentos apresentados, aprovados, conversão e ticket médio.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT substr(data_criacao,1,7) ym, COALESCE(status,'aberto') st, COUNT(*) n, SUM(valor_total-COALESCE(desconto,0)) v FROM orcamentos WHERE clinica_id=? AND substr(data_criacao,1,10) BETWEEN ? AND ?" + (f.prof ? ' AND profissional_id=?' : '') + " GROUP BY 1,2", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = mesesEntre(f.de, f.ate).map(function (ym) {
        var o = { mes: rotMes(ym), qtd: 0, valor: 0, aprovados: 0, valor_aprovado: 0, abertos: 0, reprovados: 0 }
        rows.filter(function (x) { return x.ym === ym }).forEach(function (x) { var n = Number(x.n), v = Number(x.v) || 0; o.qtd += n; o.valor += v; if (x.st === 'aprovado') { o.aprovados += n; o.valor_aprovado += v } else if (x.st === 'aberto') o.abertos += n; else o.reprovados += n })
        o.valor = r2(o.valor); o.valor_aprovado = r2(o.valor_aprovado); o.conversao = pct(o.aprovados, o.qtd); o.ticket = o.aprovados ? r2(o.valor_aprovado / o.aprovados) : 0
        return o
    })
    return { grafico: { tipo: 'barras', rotulo: 'mes', valor: 'valor_aprovado' }, colunas: [C('mes', 'Mês'), C('qtd', 'Orçamentos', 'num'), C('valor', 'Valor orçado', 'moeda'), C('aprovados', 'Aprovados', 'num'), C('valor_aprovado', 'Valor aprovado', 'moeda'), C('abertos', 'Em aberto', 'num'), C('reprovados', 'Reprovados', 'num'), C('conversao', 'Conversão', 'pct'), C('ticket', 'Ticket médio', 'moeda')], linhas: l,
        totais: { qtd: soma(l, 'qtd'), valor: soma(l, 'valor'), aprovados: soma(l, 'aprovados'), valor_aprovado: soma(l, 'valor_aprovado'), abertos: soma(l, 'abertos'), reprovados: soma(l, 'reprovados'), conversao: pct(soma(l, 'aprovados'), soma(l, 'qtd')) } }
})
rel('pac-cobranca', 'Pacientes', 'Cobrança e pagamentos', 'Parcelas de tratamento com vencimento no período: pagas, a vencer e vencidas, por paciente.', { perm: 'financeiro.acessar', filtros: ['periodo', 'status_parcela'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT po.*, p.nome paciente, COALESCE(p.whatsapp,p.telefone) telefone FROM parcelas_orcamento po LEFT JOIN pacientes p ON p.id=po.paciente_id AND p.clinica_id=po.clinica_id WHERE po.clinica_id=? AND po.status IN ('pendente','vencido','pago') AND substr(po.data_vencimento,1,10) BETWEEN ? AND ? ORDER BY po.data_vencimento", [cid, f.de, f.ate])
    var l = rows.map(function (x) { var v = String(x.data_vencimento).slice(0, 10); return { vencimento: v, paciente_id: x.paciente_id, paciente: x.paciente || '', telefone: x.telefone || '', parcela: x.numero_parcela + '/' + x.total_parcelas, situacao: x.status === 'pago' ? 'Paga' : v < f.hoje ? 'Vencida' : 'A vencer', dias_atraso: x.status !== 'pago' && v < f.hoje ? difDias(v, f.hoje) : '', pagamento: x.data_pagamento ? String(x.data_pagamento).slice(0, 10) : '', valor: r2(x.valor) } })
    if (f.status) l = l.filter(function (x) { return x.situacao === { pago: 'Paga', vencido: 'Vencida', a_vencer: 'A vencer' }[f.status] })
    var venc = l.filter(function (x) { return x.situacao === 'Vencida' })
    return { resumo: [['Pago', soma(l.filter(function (x) { return x.situacao === 'Paga' }), 'valor'), 'moeda'], ['A vencer', soma(l.filter(function (x) { return x.situacao === 'A vencer' }), 'valor'), 'moeda'], ['Vencido', soma(venc, 'valor'), 'moeda'], ['Inadimplência', pct(soma(venc, 'valor'), soma(l, 'valor')), 'pct']],
        colunas: [C('vencimento', 'Vencimento', 'data'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('parcela', 'Parcela'), C('situacao', 'Situação'), C('dias_atraso', 'Dias em atraso', 'num'), C('pagamento', 'Pago em', 'data'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
rel('pac-convenios', 'Pacientes', 'Planos / convênios', 'Pacientes com orçamento em tabela de convênio e valor coberto pelo plano.', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT o.tabela_preco convenio, COUNT(DISTINCT o.paciente_id) pacientes, COUNT(DISTINCT o.id) orcamentos, COALESCE(SUM(oi.valor_plano*COALESCE(oi.quantidade,1)),0) plano FROM orcamentos o JOIN precos_tabelas pt ON pt.clinica_id=o.clinica_id AND UPPER(pt.nome)=UPPER(o.tabela_preco) AND pt.tipo='convenio' LEFT JOIN orcamento_itens oi ON oi.orcamento_id=o.id AND oi.clinica_id=o.clinica_id WHERE o.clinica_id=? AND substr(o.data_criacao,1,10) BETWEEN ? AND ? GROUP BY o.tabela_preco ORDER BY pacientes DESC", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { convenio: x.convenio, pacientes: Number(x.pacientes), orcamentos: Number(x.orcamentos), plano: r2(x.plano) } })
    return { colunas: [C('convenio', 'Convênio'), C('pacientes', 'Pacientes', 'num'), C('orcamentos', 'Orçamentos', 'num'), C('plano', 'Coberto pelo plano', 'moeda')], linhas: l, totais: { pacientes: soma(l, 'pacientes'), orcamentos: soma(l, 'orcamentos'), plano: soma(l, 'plano') } }
})
rel('pac-ultimo', 'Pacientes', 'Último agendamento', 'Pacientes ativos e há quantos dias vieram pela última vez (para reativação).', { filtros: ['dias_min'] }, async function (c, cid, f, q) {
    var min = Math.max(parseInt(q.dias_min, 10) || 180, 0)
    var rows = await tentar(c, "SELECT p.id, p.nome, COALESCE(p.whatsapp,p.telefone) telefone, MAX(substr(a.data_hora,1,10)) ultima FROM pacientes p LEFT JOIN agendamentos a ON a.paciente_id=p.id AND a.clinica_id=p.clinica_id AND COALESCE(a.status,'') NOT IN ('desmarcado','cancelado','faltou') AND substr(a.data_hora,1,10)<=? WHERE p.clinica_id=? AND COALESCE(p.ativo,1)=1 GROUP BY p.id HAVING ultima IS NULL OR ultima<=? ORDER BY ultima LIMIT 3000", [f.hoje, cid, addDias(f.hoje, -min)])
    var fut = {}
    ;(await tentar(c, "SELECT DISTINCT paciente_id FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10)>? AND COALESCE(status,'') NOT IN ('desmarcado','cancelado')", [cid, f.hoje])).forEach(function (x) { fut[x.paciente_id] = 1 })
    var l = rows.filter(function (x) { return !fut[x.id] }).map(function (x) { return { paciente_id: x.id, paciente: x.nome, telefone: x.telefone || '', ultima: x.ultima || '', dias: x.ultima ? difDias(x.ultima, f.hoje) : '' } })
    return { resumo: [['Pacientes sem vir há ' + min + '+ dias', l.length, 'num']], colunas: [C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('ultima', 'Último atendimento', 'data'), C('dias', 'Dias sem vir', 'num')], linhas: l }
})
rel('pac-regua', 'Pacientes', 'Alertas da régua de cobrança', 'Lembretes de pagamento enviados no período e o resultado.', { perm: 'financeiro.acessar' }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT e.*, r.dias, p.nome paciente, po.paciente_id, po.valor, po.data_vencimento, po.status pst FROM regua_envios e LEFT JOIN regua_regras r ON r.id=e.regra_id AND r.clinica_id=e.clinica_id LEFT JOIN parcelas_orcamento po ON po.id=e.parcela_id AND po.clinica_id=e.clinica_id LEFT JOIN pacientes p ON p.id=po.paciente_id AND p.clinica_id=e.clinica_id WHERE e.clinica_id=? AND substr(e.enviado_em,1,10) BETWEEN ? AND ? ORDER BY e.id", [cid, f.de, f.ate])
    var SN = { enviado: 'Enviado', erro: 'Erro', sem_destino: 'Sem contato', sem_template: 'Sem modelo', sem_canal: 'Sem canal' }
    var l = rows.map(function (x) { return { data: String(x.enviado_em).slice(0, 10), paciente_id: x.paciente_id, paciente: x.paciente || '', regra: x.dias == null ? '—' : x.dias === 0 ? 'No vencimento' : Math.abs(x.dias) + ' dia(s) ' + (x.dias < 0 ? 'antes' : 'depois'), canal: x.canal === 'email' ? 'E-mail' : 'WhatsApp', situacao: SN[x.status] || x.status, pagou: x.pst === 'pago' ? 'Sim' : 'Não', valor: r2(x.valor) } })
    var env = l.filter(function (x) { return x.situacao === 'Enviado' })
    return { resumo: [['Enviados', env.length, 'num'], ['Pagaram depois', env.filter(function (x) { return x.pagou === 'Sim' }).length, 'num'], ['Falharam', l.length - env.length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('paciente', 'Paciente', 'paciente'), C('regra', 'Lembrete'), C('canal', 'Canal'), C('situacao', 'Situação'), C('pagou', 'Parcela paga'), C('valor', 'Valor', 'moeda')], linhas: l }
})

// ── Tratamentos ───────────────────────────────────────────────────
rel('tr-faturamento', 'Tratamentos', 'Faturamento (vendas)', 'Tratamentos aprovados no período por profissional: valor vendido, desconto e ticket médio.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT COALESCE(profissional_nome,'—') profissional, COUNT(*) n, SUM(valor_total) bruto, SUM(COALESCE(desconto,0)) desconto FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,data_criacao),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND profissional_id=?' : '') + " GROUP BY 1 ORDER BY bruto DESC", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { var liq = (Number(x.bruto) || 0) - (Number(x.desconto) || 0); return { profissional: x.profissional, tratamentos: Number(x.n), bruto: r2(x.bruto), desconto: r2(x.desconto), liquido: r2(liq), ticket: x.n ? r2(liq / x.n) : 0 } })
    return { grafico: { tipo: 'barras', rotulo: 'profissional', valor: 'liquido' }, resumo: [['Vendido', soma(l, 'liquido'), 'moeda'], ['Tratamentos', soma(l, 'tratamentos'), 'num'], ['Ticket médio', soma(l, 'tratamentos') ? r2(soma(l, 'liquido') / soma(l, 'tratamentos')) : 0, 'moeda']],
        colunas: [C('profissional', 'Profissional'), C('tratamentos', 'Tratamentos', 'num'), C('bruto', 'Valor bruto', 'moeda'), C('desconto', 'Descontos', 'moeda'), C('liquido', 'Vendido', 'moeda'), C('ticket', 'Ticket médio', 'moeda')], linhas: l,
        totais: { tratamentos: soma(l, 'tratamentos'), bruto: soma(l, 'bruto'), desconto: soma(l, 'desconto'), liquido: soma(l, 'liquido') } }
})
var SEL_IT = "SELECT oi.*, o.paciente_id, o.status ost, o.data_aprovacao, o.tabela_preco, p.nome paciente FROM orcamento_itens oi JOIN orcamentos o ON o.id=oi.orcamento_id AND o.clinica_id=oi.clinica_id LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE oi.clinica_id=?"
function itemLinha(x) { var q = Number(x.quantidade) || 1; return { paciente_id: x.paciente_id, paciente: x.paciente || '', procedimento: x.procedimento_nome || '', dente: [x.dente, x.faces ? '(' + x.faces + ')' : ''].filter(Boolean).join(' '), profissional: x.profissional_nome || '', tabela: x.tabela_preco || '', particular: r2((Number(x.valor_unitario) || 0) * q), plano: r2((Number(x.valor_plano) || 0) * q) } }
rel('tr-executados', 'Tratamentos', 'Procedimentos executados', 'Procedimentos marcados como executados no período (produção clínica).', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, SEL_IT + " AND COALESCE(oi.executado,0)=1 AND substr(oi.data_execucao,1,10) BETWEEN ? AND ?" + (f.prof ? ' AND oi.profissional_id=?' : '') + " ORDER BY oi.data_execucao", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { return Object.assign({ data: String(x.data_execucao).slice(0, 10), tempo: Number(x.tempo_execucao_min) || 0 }, itemLinha(x)) })
    // Tempo de execução (Configurações › Prontuário › Geral): a coluna só aparece quando há registro
    var temTempo = l.some(function (x) { return x.tempo > 0 })
    return { resumo: [['Procedimentos', l.length, 'num'], ['Produção particular', soma(l, 'particular'), 'moeda'], ['Produção convênio', soma(l, 'plano'), 'moeda']].concat(temTempo ? [['Tempo total (min)', soma(l, 'tempo'), 'num']] : []),
        colunas: [C('data', 'Execução', 'data'), C('paciente', 'Paciente', 'paciente'), C('procedimento', 'Procedimento'), C('dente', 'Dente'), C('profissional', 'Profissional')].concat(temTempo ? [C('tempo', 'Tempo (min)', 'num')] : []).concat([C('particular', 'Particular', 'moeda'), C('plano', 'Convênio', 'moeda')]), linhas: l, totais: Object.assign({ particular: soma(l, 'particular'), plano: soma(l, 'plano') }, temTempo ? { tempo: soma(l, 'tempo') } : {}) }
})
rel('tr-producao', 'Tratamentos', 'Produção por profissional', 'Valor executado por profissional no período (particular + convênio).', { filtros: ['periodo'] }, async function (c, cid, f) {
    var rows = await tentar(c, SEL_IT + " AND COALESCE(oi.executado,0)=1 AND substr(oi.data_execucao,1,10) BETWEEN ? AND ?", [cid, f.de, f.ate])
    var g = agrupar(rows.map(itemLinha), function (x) { return x.profissional || '—' }, [['p', function (x) { return x.particular }], ['c', function (x) { return x.plano }]])
    var l = g.map(function (x) { return { profissional: x.chave, procedimentos: x.n, particular: r2(x.p), plano: r2(x.c), total: r2(x.p + x.c) } }).sort(function (a, b) { return b.total - a.total })
    return { grafico: { tipo: 'barras', rotulo: 'profissional', valor: 'total' }, colunas: [C('profissional', 'Profissional'), C('procedimentos', 'Procedimentos', 'num'), C('particular', 'Particular', 'moeda'), C('plano', 'Convênio', 'moeda'), C('total', 'Total', 'moeda')], linhas: l,
        totais: { procedimentos: soma(l, 'procedimentos'), particular: soma(l, 'particular'), plano: soma(l, 'plano'), total: soma(l, 'total') } }
})
rel('tr-nao-executados', 'Tratamentos', 'Procedimentos não executados', 'Procedimentos de tratamentos aprovados (no período) que ainda não foram feitos.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, SEL_IT + " AND o.status='aprovado' AND COALESCE(oi.executado,0)=0 AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND oi.profissional_id=?' : '') + " ORDER BY o.data_aprovacao", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { var a = String(x.data_aprovacao || '').slice(0, 10); return Object.assign({ aprovado: a, dias: a ? difDias(a, f.hoje) : '' }, itemLinha(x)) })
    return { resumo: [['Procedimentos pendentes', l.length, 'num'], ['Valor a executar', r2(soma(l, 'particular') + soma(l, 'plano')), 'moeda']],
        colunas: [C('aprovado', 'Aprovado em', 'data'), C('dias', 'Dias', 'num'), C('paciente', 'Paciente', 'paciente'), C('procedimento', 'Procedimento'), C('dente', 'Dente'), C('profissional', 'Profissional'), C('particular', 'Particular', 'moeda'), C('plano', 'Convênio', 'moeda')], linhas: l, totais: { particular: soma(l, 'particular'), plano: soma(l, 'plano') } }
})
rel('tr-em-aberto', 'Tratamentos', 'Tratamentos em aberto', 'Tratamentos aprovados com procedimentos a executar: progresso e próxima consulta.', { filtros: ['profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT o.id, o.titulo, o.paciente_id, o.profissional_nome, o.data_aprovacao, p.nome paciente, COUNT(oi.id) itens, SUM(CASE WHEN COALESCE(oi.executado,0)=1 THEN 1 ELSE 0 END) feitos, SUM(CASE WHEN COALESCE(oi.executado,0)=0 THEN (COALESCE(oi.valor_unitario,0)+COALESCE(oi.valor_plano,0))*COALESCE(oi.quantidade,1) ELSE 0 END) restante FROM orcamentos o JOIN orcamento_itens oi ON oi.orcamento_id=o.id AND oi.clinica_id=o.clinica_id LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE o.clinica_id=? AND o.status='aprovado'" + (f.prof ? ' AND o.profissional_id=?' : '') + " GROUP BY o.id HAVING feitos<itens ORDER BY o.data_aprovacao LIMIT 3000", [cid].concat(f.prof ? [f.prof] : []))
    var prox = {}
    ;(await tentar(c, "SELECT paciente_id, MIN(substr(data_hora,1,10)) d FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10)>=? AND COALESCE(status,'') NOT IN ('desmarcado','cancelado','faltou') GROUP BY paciente_id", [cid, f.hoje])).forEach(function (x) { prox[x.paciente_id] = x.d })
    var l = rows.map(function (x) { return { aprovado: String(x.data_aprovacao || '').slice(0, 10), paciente_id: x.paciente_id, paciente: x.paciente || '', tratamento: x.titulo || 'Orçamento #' + x.id, profissional: x.profissional_nome || '', progresso: Number(x.feitos) + '/' + Number(x.itens), restante: r2(x.restante), proxima: prox[x.paciente_id] || '' } })
    return { resumo: [['Tratamentos em aberto', l.length, 'num'], ['Sem consulta marcada', l.filter(function (x) { return !x.proxima }).length, 'num'], ['Valor a executar', soma(l, 'restante'), 'moeda']],
        colunas: [C('aprovado', 'Aprovado em', 'data'), C('paciente', 'Paciente', 'paciente'), C('tratamento', 'Tratamento'), C('profissional', 'Profissional'), C('progresso', 'Executados'), C('restante', 'A executar', 'moeda'), C('proxima', 'Próxima consulta', 'data')], linhas: l, totais: { restante: soma(l, 'restante') } }
})
rel('tr-procedimentos', 'Tratamentos', 'Procedimentos mais vendidos', 'Ranking dos procedimentos nos tratamentos aprovados do período.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, SEL_IT + " AND o.status='aprovado' AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND oi.profissional_id=?' : ''), [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var g = agrupar(rows.map(itemLinha), 'procedimento', [['q', function () { return 1 }], ['v', function (x) { return x.particular + x.plano }]])
    var l = g.map(function (x) { return { procedimento: x.chave, quantidade: x.n, valor: r2(x.v), medio: r2(x.v / x.n) } }).sort(function (a, b) { return b.valor - a.valor })
    return { grafico: { tipo: 'barras', rotulo: 'procedimento', valor: 'valor' }, colunas: [C('procedimento', 'Procedimento'), C('quantidade', 'Quantidade', 'num'), C('valor', 'Valor vendido', 'moeda'), C('medio', 'Valor médio', 'moeda')], linhas: l, totais: { quantidade: soma(l, 'quantidade'), valor: soma(l, 'valor') } }
})

// ── Geral ─────────────────────────────────────────────────────────
rel('ger-mensagens', 'Geral', 'Mensagens enviadas', 'Confirmações, campanhas e avisos enviados por e-mail e WhatsApp no período.', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT e.*, p.nome paciente FROM envios e LEFT JOIN pacientes p ON p.id=e.paciente_id AND p.clinica_id=e.clinica_id WHERE e.clinica_id=? AND substr(e.enviado_em,1,10) BETWEEN ? AND ? ORDER BY e.id DESC LIMIT 5000", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { data: String(x.enviado_em).slice(0, 10), hora: String(x.enviado_em).slice(11, 16), paciente_id: x.paciente_id, paciente: x.paciente || '', canal: x.canal === 'email' ? 'E-mail' : 'WhatsApp', destino: x.destinatario || '', situacao: x.status === 'enviado' ? 'Enviado' : 'Erro', mensagem: String(x.mensagem_final || '').slice(0, 120) } })
    return { resumo: [['Mensagens', l.length, 'num'], ['WhatsApp', l.filter(function (x) { return x.canal === 'WhatsApp' }).length, 'num'], ['E-mail', l.filter(function (x) { return x.canal === 'E-mail' }).length, 'num'], ['Com erro', l.filter(function (x) { return x.situacao === 'Erro' }).length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('canal', 'Canal'), C('destino', 'Destino'), C('situacao', 'Situação'), C('mensagem', 'Mensagem')], linhas: l }
})
// Clinicorp: Geral › "Mensagens de confirmações e alertas enviadas" — o que saiu sozinho
// (confirmação, lembrete, aniversário, retorno), sem as campanhas de marketing.
rel('ger-confirmacoes', 'Geral', 'Mensagens de confirmações e alertas enviadas', 'Confirmações de consulta, lembretes e alertas automáticos enviados no período (sem as campanhas).', {}, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT e.*, p.nome paciente FROM envios e LEFT JOIN pacientes p ON p.id=e.paciente_id AND p.clinica_id=e.clinica_id WHERE e.clinica_id=? AND e.campanha_id IS NULL AND substr(e.enviado_em,1,10) BETWEEN ? AND ? ORDER BY e.id DESC LIMIT 5000", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { data: String(x.enviado_em).slice(0, 10), hora: String(x.enviado_em).slice(11, 16), paciente_id: x.paciente_id, paciente: x.paciente || '', canal: x.canal === 'email' ? 'E-mail' : 'WhatsApp', destino: x.destinatario || '', situacao: x.status === 'enviado' ? 'Enviado' : 'Erro', erro: x.status === 'enviado' ? '' : String(x.erro_msg || '').slice(0, 80), mensagem: String(x.mensagem_final || '').slice(0, 120) } })
    return { resumo: [['Mensagens', l.length, 'num'], ['WhatsApp', l.filter(function (x) { return x.canal === 'WhatsApp' }).length, 'num'], ['E-mail', l.filter(function (x) { return x.canal === 'E-mail' }).length, 'num'], ['Com erro', l.filter(function (x) { return x.situacao === 'Erro' }).length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('canal', 'Canal'), C('destino', 'Destino'), C('situacao', 'Situação'), C('erro', 'Motivo do erro'), C('mensagem', 'Mensagem')], linhas: l }
})
rel('ger-acessos', 'Geral', 'Acessos por usuário', 'Usuários da clínica, perfil e último acesso.', { filtros: [], perm: 'usuarios.acessar' }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT nome, email, perfil, ativo, ultimo_login FROM usuarios WHERE clinica_id=? ORDER BY ultimo_login DESC", [cid])
    var l = rows.map(function (x) { return { nome: x.nome || '', perfil: x.perfil || '', situacao: x.ativo === 0 ? 'Inativo' : 'Ativo', ultimo: x.ultimo_login ? String(x.ultimo_login).slice(0, 16).replace('T', ' ') : 'Nunca', dias: x.ultimo_login ? difDias(String(x.ultimo_login).slice(0, 10), f.hoje) : '' } })
    return { colunas: [C('nome', 'Usuário'), C('perfil', 'Perfil'), C('situacao', 'Situação'), C('ultimo', 'Último acesso'), C('dias', 'Dias sem acessar', 'num')], linhas: l }
})
rel('ger-exclusoes', 'Geral', 'Exclusões (auditoria)', 'Registros excluídos no período, por quem e se já foram restaurados.', { perm: 'configuracoes.editar' }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT * FROM lixeira WHERE clinica_id=? AND substr(excluido_em,1,10) BETWEEN ? AND ? ORDER BY id DESC LIMIT 3000", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { data: String(x.excluido_em).slice(0, 16), tipo: x.tipo, descricao: x.descricao || '', por: x.excluido_por_nome || '', restaurado: x.restaurado_em ? 'Sim' : 'Não' } })
    return { colunas: [C('data', 'Excluído em'), C('tipo', 'Tipo'), C('descricao', 'Registro'), C('por', 'Por'), C('restaurado', 'Restaurado')], linhas: l }
})

// ── Relatórios acrescentados após a auditoria (lote 1) ────────────
async function relMarcadores(c, cid, f) {
    var marc = {}
    ;(await tentar(c, "SELECT id, nome FROM marcadores WHERE clinica_id=?", [cid])).forEach(function (m) { marc[m.id] = m.nome })
    var am = {}
    ;(await tentar(c, "SELECT am.agendamento_id, am.marcador_id FROM agendamento_marcadores am JOIN agendamentos a ON a.id=am.agendamento_id AND a.clinica_id=am.clinica_id WHERE am.clinica_id=? AND DATE(a.data_hora) BETWEEN ? AND ?", [cid, f.de, f.ate])).forEach(function (r) { (am[r.agendamento_id] = am[r.agendamento_id] || []).push(marc[r.marcador_id] || '—') })
    var l = (await agendamentos(c, cid, f)).filter(function (a) { return am[a.id] }).map(function (a) { return Object.assign({}, a, { marcadores: am[a.id].sort().join(', ') }) })
    var cont = {}
    l.forEach(function (a) { am[a.id].forEach(function (n) { cont[n] = (cont[n] || 0) + 1 }) })
    var g = Object.keys(cont).sort(function (x, y) { return cont[y] - cont[x] }).map(function (k) { return { marcador: k, n: cont[k] } })
    return { grafico: g.length ? { tipo: 'barras', dados: g.map(function (x) { return { rotulo: x.marcador, valor: x.n } }) } : null, resumo: [['Agendamentos marcados', l.length, 'num']].concat(g.slice(0, 3).map(function (x) { return [x.marcador, x.n, 'num'] })),
        colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('paciente', 'Paciente', 'paciente'), C('profissional', 'Profissional'), C('marcadores', 'Marcadores'), C('status', 'Situação')], linhas: l }
}
rel('ag-marcadores', 'Agendamentos', 'Marcadores', 'Agendamentos do período com marcadores (etiquetas) e quantos de cada.', { filtros: ['periodo', 'profissional'] }, relMarcadores)
// Clinicorp lista o mesmo relatório também no grupo Geral
rel('ger-marcadores', 'Geral', 'Marcadores', 'Agendamentos do período com marcadores (etiquetas) e quantos de cada.', { filtros: ['periodo', 'profissional'] }, relMarcadores)
rel('ag-conversoes', 'Agendamentos', 'Conversões sem agendamento', 'Tratamentos aprovados no período cujo paciente não tem consulta marcada desde a aprovação.', { filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT o.id, o.paciente_id, p.nome paciente, COALESCE(p.whatsapp,p.telefone) telefone, COALESCE(o.profissional_nome,'') profissional, substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) aprovado, o.valor_total - COALESCE(o.desconto,0) valor, (SELECT MAX(substr(a.data_hora,1,10)) FROM agendamentos a WHERE a.clinica_id=o.clinica_id AND a.paciente_id=o.paciente_id AND COALESCE(a.status,'') NOT IN ('cancelado','desmarcado','faltou')) ultimo FROM orcamentos o LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE o.clinica_id=? AND o.status='aprovado' AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND o.profissional_id=?' : '') + " ORDER BY aprovado", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.filter(function (x) { return !x.ultimo || x.ultimo < x.aprovado }).map(function (x) { return { aprovado: x.aprovado, paciente_id: x.paciente_id, paciente: x.paciente || '', telefone: x.telefone || '', profissional: x.profissional || '—', valor: r2(x.valor), ultimo: x.ultimo || '', dias: difDias(x.aprovado, f.hoje) } })
    return { resumo: [['Tratamentos sem agendamento', l.length, 'num'], ['Valor parado', soma(l, 'valor'), 'moeda'], ['Aprovados no período', rows.length, 'num']],
        colunas: [C('aprovado', 'Aprovado em', 'data'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('profissional', 'Profissional'), C('valor', 'Valor', 'moeda'), C('ultimo', 'Último agendamento', 'data'), C('dias', 'Dias sem agendar', 'num')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
rel('est-controle', 'Estoque', 'Controle de estoque', 'Posição atual de cada produto e o que entrou e saiu no período.', { perm: 'estoque.acessar' }, async function (c, cid, f) {
    var ps = await tentar(c, "SELECT * FROM estoque_produtos WHERE clinica_id=? AND ativo=1 ORDER BY nome", [cid])
    var mv = {}
    ;(await tentar(c, "SELECT produto_id, tipo, SUM(quantidade) q FROM estoque_movimentos WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ? GROUP BY produto_id, tipo", [cid, f.de, f.ate])).forEach(function (m) { mv[m.produto_id] = mv[m.produto_id] || {}; mv[m.produto_id][m.tipo] = Number(m.q) })
    var l = ps.map(function (p) {
        var q = Number(p.quantidade) || 0, min = Number(p.minimo) || 0, m = mv[p.id] || {}
        var sit = q <= 0 ? 'Zerado' : (min && q <= min ? 'Repor' : 'Em estoque')
        if (p.validade && p.validade < f.hoje) sit = 'Vencido'
        return { produto: p.nome, categoria: p.categoria || '', unidade: p.unidade || 'UN', quantidade: q, minimo: min, entradas: m.entrada || 0, saidas: m.saida || 0, custo: r2(p.custo_medio), valor: r2(q * (Number(p.custo_medio) || 0)), validade: p.validade || '', situacao: sit }
    })
    return { resumo: [['Produtos', l.length, 'num'], ['Valor em estoque', soma(l, 'valor'), 'moeda'], ['Para repor', l.filter(function (x) { return x.situacao === 'Repor' || x.situacao === 'Zerado' }).length, 'num']],
        colunas: [C('produto', 'Produto'), C('categoria', 'Categoria'), C('unidade', 'Un.'), C('quantidade', 'Quantidade', 'num'), C('minimo', 'Mínimo', 'num'), C('entradas', 'Entradas no período', 'num'), C('saidas', 'Saídas no período', 'num'), C('custo', 'Custo médio', 'moeda'), C('valor', 'Valor', 'moeda'), C('validade', 'Validade', 'data'), C('situacao', 'Situação')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
// ── Fichas de especialidade (lib/rotas/fichas.js) ───────────────
var fichas = require('./fichas')
function fichasDe(c, cid, tipo, f, extra, args) {
    return fichas.carregarFichas(c, cid, "AND f.tipo=?" + (f.prof ? " AND f.profissional_id=?" : "") + (extra || ''), [tipo].concat(f.prof ? [f.prof] : []).concat(args || [])).catch(function (e) { if (/no such table/i.test(e.message || '')) return []; throw e })
}
async function nomesPacientes(c, cid, lista) {
    var ids = lista.map(function (x) { return Number(x.paciente_id) }).filter(function (v, i, a) { return a.indexOf(v) === i })
    var m = {}
    for (var i = 0; i < ids.length; i += 400) {
        var lote = ids.slice(i, i + 400)
        ;(await tentar(c, "SELECT id, nome, COALESCE(whatsapp,telefone) telefone FROM pacientes WHERE clinica_id=? AND id IN (" + lote.map(function () { return '?' }).join(',') + ")", [cid].concat(lote))).forEach(function (p) { m[p.id] = p })
    }
    return m
}
var ETAPA_NOME = {}; fichas.ETAPAS.forEach(function (e) { ETAPA_NOME[e[0]] = e[1] })
rel('tr-orto-controle', 'Tratamentos', 'Controle de ortodontia', 'Pacientes de ortodontia há um tempo sem vir à clínica (última manutenção ou atendimento).', { perm: 'pacientes.prontuario', filtros: ['profissional', 'status_orto', 'dias_min'] }, async function (c, cid, f, q) {
    var dm = parseInt(q.dias_min, 10), min = isNaN(dm) ? 60 : Math.max(dm, 0)
    var l = await fichasDe(c, cid, 'ortodontia', f, " AND f.status=?", [fichas.STATUS[f.status] ? f.status : 'tratamento'])
    var pac = await nomesPacientes(c, cid, l)
    // Último atendimento na agenda conta como comparecimento, mesmo sem a manutenção anotada na ficha
    var ultAg = {}
    if (l.length) (await tentar(c, "SELECT paciente_id, MAX(substr(data_hora,1,10)) d FROM agendamentos WHERE clinica_id=? AND status IN " + ATEND + " AND substr(data_hora,1,10)<=? GROUP BY paciente_id", [cid, f.hoje])).forEach(function (a) { ultAg[a.paciente_id] = a.d })
    var linhas = l.map(function (x) {
        var ult = [x.ultima_visita, ultAg[x.paciente_id]].filter(Boolean).sort().pop() || null
        var p = pac[x.paciente_id] || {}
        return { paciente_id: x.paciente_id, paciente: p.nome || '—', telefone: p.telefone || '', profissional: x.profissional_nome || '—', filosofia: fichas.FILOSOFIAS[x.dados.filosofia] || '—', inicio: x.data_inicio, ultima: ult, dias: ult ? difDias(ult, f.hoje) : null, proxima: x.proxima_manutencao || null }
    }).filter(function (x) { return x.dias === null || x.dias >= min }).sort(function (a, b) { return (b.dias === null ? 1e9 : b.dias) - (a.dias === null ? 1e9 : a.dias) })
    return { resumo: [['Pacientes', linhas.length, 'num'], ['Nunca vieram após o início', linhas.filter(function (x) { return !x.ultima }).length, 'num']],
        colunas: [C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('profissional', 'Profissional'), C('filosofia', 'Aparelho'), C('inicio', 'Início', 'data'), C('ultima', 'Última visita', 'data'), C('dias', 'Dias sem vir', 'num'), C('proxima', 'Manutenção prevista', 'data')], linhas: linhas }
})
rel('tr-orto-tratamentos', 'Tratamentos', 'Tratamentos ortodônticos', 'Fichas de ortodontia iniciadas no período, por situação.', { perm: 'pacientes.prontuario', filtros: ['periodo', 'profissional', 'status_orto'] }, async function (c, cid, f) {
    var l = await fichasDe(c, cid, 'ortodontia', f, " AND f.data_inicio BETWEEN ? AND ?" + (fichas.STATUS[f.status] ? " AND f.status=?" : ''), [f.de, f.ate].concat(fichas.STATUS[f.status] ? [f.status] : []))
    var pac = await nomesPacientes(c, cid, l)
    var linhas = l.map(function (x) { return { paciente_id: x.paciente_id, paciente: (pac[x.paciente_id] || {}).nome || '—', profissional: x.profissional_nome || '—', filosofia: fichas.FILOSOFIAS[x.dados.filosofia] || '—', inicio: x.data_inicio, previsao: x.dados.previsao_termino || null, visitas: x.visitas.length, status: fichas.STATUS[x.status] || x.status } })
    var por = agrupar(linhas, 'status')
    return { resumo: [['Tratamentos', linhas.length, 'num']].concat(por.map(function (g) { return [g.chave, g.n, 'num'] })),
        colunas: [C('paciente', 'Paciente', 'paciente'), C('profissional', 'Profissional'), C('filosofia', 'Aparelho'), C('inicio', 'Início', 'data'), C('previsao', 'Previsão de término', 'data'), C('visitas', 'Manutenções', 'num'), C('status', 'Situação')], linhas: linhas }
})
rel('tr-implantes-etapas', 'Tratamentos', 'Implantes em tratamento', 'Etapas de implante (planejamento, cirurgia, reabertura, protético, finalização) previstas ou feitas no período.', { perm: 'pacientes.prontuario', filtros: ['periodo', 'profissional', 'status_etapa'] }, async function (c, cid, f) {
    var l = await fichasDe(c, cid, 'implante', f, " AND f.status<>'suspenso'")
    var pac = await nomesPacientes(c, cid, l), linhas = []
    l.forEach(function (x) {
        (x.dados.implantes || []).forEach(function (i) {
            fichas.ETAPAS.forEach(function (e) {
                var et = i.etapas[e[0]] || {}, quando = et.executada || et.prevista
                if (!quando || quando < f.de || quando > f.ate) return
                var sit = et.executada ? 'feita' : (et.prevista < f.hoje ? 'atrasada' : 'prevista')
                if (f.status && f.status !== sit) return
                linhas.push({ paciente_id: x.paciente_id, paciente: (pac[x.paciente_id] || {}).nome || '—', profissional: x.profissional_nome || '—', dente: i.dente, implante: [i.marca, i.modelo].filter(Boolean).join(' ') || '—', etapa: e[1], data: quando, situacao: sit === 'feita' ? 'Feita' : sit === 'atrasada' ? 'Atrasada' : 'Prevista' })
            })
        })
    })
    linhas.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0 })
    return { resumo: [['Etapas', linhas.length, 'num'], ['Feitas', linhas.filter(function (x) { return x.situacao === 'Feita' }).length, 'num'], ['Atrasadas', linhas.filter(function (x) { return x.situacao === 'Atrasada' }).length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('paciente', 'Paciente', 'paciente'), C('dente', 'Dente'), C('implante', 'Implante'), C('etapa', 'Etapa'), C('situacao', 'Situação'), C('profissional', 'Profissional')], linhas: linhas }
})
rel('tr-implantes-estatistica', 'Tratamentos', 'Estatística de implantes', 'Implantes das fichas iniciadas no período pela etapa em que estão agora.', { perm: 'pacientes.prontuario', filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var l = await fichasDe(c, cid, 'implante', f, " AND f.data_inicio BETWEEN ? AND ?", [f.de, f.ate])
    var cont = {}, total = 0
    fichas.ETAPAS.forEach(function (e) { cont[e[0]] = 0 }); cont.concluido = 0
    l.forEach(function (x) { (x.dados.implantes || []).forEach(function (i) { cont[i.etapa_atual || 'concluido']++; total++ }) })
    var linhas = fichas.ETAPAS.map(function (e) { return { etapa: e[1], implantes: cont[e[0]], pct: pct(cont[e[0]], total) } }).concat([{ etapa: 'Concluídos', implantes: cont.concluido, pct: pct(cont.concluido, total) }])
    return { grafico: { tipo: 'barras', rotulo: 'etapa', valor: 'implantes' }, resumo: [['Fichas', l.length, 'num'], ['Implantes', total, 'num'], ['Concluídos', cont.concluido, 'num']],
        colunas: [C('etapa', 'Etapa atual'), C('implantes', 'Implantes', 'num'), C('pct', '% do total', 'pct')], linhas: linhas }
})

rel('tr-protetico', 'Tratamentos', 'Controle protético', 'Trabalhos de laboratório criados no período: etapa, prazos e valor.', { perm: 'protetico.acessar', filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var ET = { pre_envio: 'Pré-envio', laboratorio: 'No laboratório', retorno: 'Retornou à clínica', agendamento: 'Agendar paciente', instalado: 'Instalado' }
    var rows = await tentar(c, "SELECT * FROM proteticos WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ?" + (f.prof ? ' AND profissional_id=?' : '') + " ORDER BY criado_em", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { var atr = x.etapa === 'laboratorio' && x.data_prevista && x.data_prevista < f.hoje; return { criado: String(x.criado_em).slice(0, 10), paciente_id: x.paciente_id, paciente: x.paciente_nome || '', servico: x.servico, laboratorio: x.laboratorio_nome || '—', profissional: x.profissional_nome || '—', etapa: ET[x.etapa] || x.etapa, envio: x.data_envio || '', previsto: x.data_prevista || '', retorno: x.data_retorno || '', instalado: x.data_instalacao || '', atrasado: atr ? 'Sim' : '', valor: r2(x.valor) } })
    return { resumo: [['Trabalhos', l.length, 'num'], ['Instalados', l.filter(function (x) { return x.instalado }).length, 'num'], ['Atrasados', l.filter(function (x) { return x.atrasado }).length, 'num'], ['Custo de laboratório', soma(l, 'valor'), 'moeda']],
        colunas: [C('criado', 'Criado em', 'data'), C('paciente', 'Paciente', 'paciente'), C('servico', 'Serviço'), C('laboratorio', 'Laboratório'), C('profissional', 'Profissional'), C('etapa', 'Etapa'), C('envio', 'Envio', 'data'), C('previsto', 'Retorno previsto', 'data'), C('retorno', 'Retornou', 'data'), C('instalado', 'Instalado', 'data'), C('atrasado', 'Atrasado'), C('valor', 'Valor', 'moeda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})
rel('pac-parciais', 'Pacientes', 'Pagamentos parciais', 'Tratamentos aprovados no período que já receberam parte do valor e ainda têm saldo.', { perm: 'financeiro.acessar', filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT o.id, o.paciente_id, p.nome paciente, COALESCE(p.whatsapp,p.telefone) telefone, COALESCE(o.profissional_nome,'') profissional, substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) aprovado, SUM(po.valor) total, SUM(CASE WHEN po.status='pago' THEN po.valor ELSE 0 END) pago, SUM(CASE WHEN po.status<>'pago' AND po.data_vencimento<? THEN po.valor ELSE 0 END) vencido FROM orcamentos o JOIN parcelas_orcamento po ON po.orcamento_id=o.id AND po.clinica_id=o.clinica_id LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=o.clinica_id WHERE o.clinica_id=? AND o.status='aprovado' AND COALESCE(po.status,'')<>'cancelado' AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND o.profissional_id=?' : '') + " GROUP BY o.id ORDER BY aprovado", [f.hoje, cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.filter(function (x) { return Number(x.pago) > 0 && Number(x.total) - Number(x.pago) > 0.009 }).map(function (x) { return { aprovado: x.aprovado, paciente_id: x.paciente_id, paciente: x.paciente || '', telefone: x.telefone || '', profissional: x.profissional || '—', orcamento: '#' + x.id, total: r2(x.total), pago: r2(x.pago), saldo: r2(x.total - x.pago), vencido: r2(x.vencido), pct: pct(Number(x.pago), Number(x.total)) } })
    return { resumo: [['Tratamentos', l.length, 'num'], ['Recebido', soma(l, 'pago'), 'moeda'], ['Saldo a receber', soma(l, 'saldo'), 'moeda'], ['Já vencido', soma(l, 'vencido'), 'moeda']],
        colunas: [C('aprovado', 'Aprovado em', 'data'), C('paciente', 'Paciente', 'paciente'), C('telefone', 'Telefone'), C('orcamento', 'Orçamento'), C('total', 'Total', 'moeda'), C('pago', 'Pago', 'moeda'), C('pct', '% pago', 'pct'), C('saldo', 'Saldo', 'moeda'), C('vencido', 'Vencido', 'moeda')], linhas: l, totais: { total: soma(l, 'total'), pago: soma(l, 'pago'), saldo: soma(l, 'saldo'), vencido: soma(l, 'vencido') } }
})

rel('pac-leads', 'Pacientes', 'Leads (CRM)', 'Leads que chegaram no período por origem e campanha, com a etapa atual e a conversão.', { perm: 'crm.acessar' }, async function (c, cid, f) {
    var ET = { novo: 'Novo lead', contato: 'Em contato', avaliacao: 'Avaliação agendada', orcamento: 'Orçamento apresentado', fechado: 'Tratamento fechado', perdido: 'Perdido' }
    var rows = await tentar(c, "SELECT * FROM crm_leads WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ? ORDER BY criado_em", [cid, f.de, f.ate])
    var l = rows.map(function (x) { return { data: String(x.criado_em).slice(0, 10), nome: x.nome, telefone: x.telefone || '', origem: x.origem || 'Outros', campanha: x.campanha || '', etapa: ET[x.etapa] || x.etapa, valor: r2(x.valor_estimado), motivo: x.perdido_motivo || '', paciente_id: x.paciente_id || null } })
    var fech = l.filter(function (x) { return x.etapa === ET.fechado }).length, perd = l.filter(function (x) { return x.etapa === ET.perdido }).length
    var g = agrupar(l, 'origem')
    return { grafico: g.length ? { tipo: 'barras', dados: g.map(function (x) { return { rotulo: x.chave, valor: x.n } }) } : null,
        resumo: [['Leads', l.length, 'num'], ['Fechados', fech, 'num'], ['Perdidos', perd, 'num'], ['Conversão', pct(fech, fech + perd), 'pct']],
        colunas: [C('data', 'Chegou em', 'data'), C('nome', 'Nome'), C('telefone', 'Telefone'), C('origem', 'Origem'), C('campanha', 'Campanha'), C('etapa', 'Etapa'), C('valor', 'Valor estimado', 'moeda'), C('motivo', 'Motivo da perda')], linhas: l, totais: { valor: soma(l, 'valor') } }
})

// ════════════════════════════════════════════════════════════════
// METAS
// ════════════════════════════════════════════════════════════════
var TIPOS_META = {
    vendas: { nome: 'Vendas (tratamentos aprovados)', moeda: true, prof: true },
    recebimentos: { nome: 'Recebimentos', moeda: true, prof: true },
    producao: { nome: 'Produção (procedimentos executados)', moeda: true, prof: true },
    agendamentos: { nome: 'Agendamentos', prof: true },
    primeiras: { nome: 'Primeiras consultas', prof: true },
    novos_pacientes: { nome: 'Novos pacientes' },
    faltas: { nome: 'Faltas (limite máximo)', inversa: true, prof: true }
}
async function alcancado(c, cid, tipo, de, ate, prof) {
    var P = prof ? [prof] : []
    function um(rows) { return rows.length ? Number(rows[0].v) || 0 : 0 }
    if (tipo === 'vendas') return r2(um(await tentar(c, "SELECT SUM(valor_total-COALESCE(desconto,0)) v FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,data_criacao),1,10) BETWEEN ? AND ?" + (prof ? ' AND profissional_id=?' : ''), [cid, de, ate].concat(P))))
    if (tipo === 'recebimentos') {
        if (!prof) return r2((await fin.movimentos(c, cid, de, ate)).filter(function (m) { return m.tipo === 'entrada' }).reduce(function (s, m) { return s + m.valor }, 0))
        return r2(um(await tentar(c, "SELECT SUM(po.valor) v FROM parcelas_orcamento po JOIN orcamentos o ON o.id=po.orcamento_id AND o.clinica_id=po.clinica_id WHERE po.clinica_id=? AND po.status='pago' AND substr(po.data_pagamento,1,10) BETWEEN ? AND ? AND o.profissional_id=?", [cid, de, ate, prof])))
    }
    if (tipo === 'producao') return r2(um(await tentar(c, "SELECT SUM((COALESCE(valor_unitario,0)+COALESCE(valor_plano,0))*COALESCE(quantidade,1)) v FROM orcamento_itens WHERE clinica_id=? AND COALESCE(executado,0)=1 AND substr(data_execucao,1,10) BETWEEN ? AND ?" + (prof ? ' AND profissional_id=?' : ''), [cid, de, ate].concat(P))))
    if (tipo === 'agendamentos') return um(await tentar(c, "SELECT COUNT(*) v FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND COALESCE(status,'') NOT IN " + DESM + (prof ? ' AND profissional_id=?' : ''), [cid, de, ate].concat(P)))
    if (tipo === 'primeiras') return um(await tentar(c, "SELECT COUNT(*) v FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND primeira_consulta=1 AND COALESCE(status,'') NOT IN " + DESM + (prof ? ' AND profissional_id=?' : ''), [cid, de, ate].concat(P)))
    if (tipo === 'faltas') return um(await tentar(c, "SELECT COUNT(*) v FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND status='faltou'" + (prof ? ' AND profissional_id=?' : ''), [cid, de, ate].concat(P)))
    if (tipo === 'novos_pacientes') return um(await tentar(c, "SELECT COUNT(*) v FROM pacientes WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ?", [cid, de, ate]))
    return 0
}
// Situação da meta: % atingido, esperado até hoje (proporcional ao tempo) e projeção
function avaliar(m, valor, hoje) {
    var total = Math.max(difDias(m.data_inicio, m.data_fim) + 1, 1)
    var passados = hoje < m.data_inicio ? 0 : hoje > m.data_fim ? total : difDias(m.data_inicio, hoje) + 1
    var frac = passados / total, esperado = r2(Number(m.valor) * frac), proj = passados ? r2(valor / passados * total) : 0
    var inversa = TIPOS_META[m.tipo] && TIPOS_META[m.tipo].inversa
    var p = pct(valor, Number(m.valor))
    var situacao = passados === 0 ? 'nao_iniciada' : inversa ? (valor > Number(m.valor) ? 'estourou' : valor > esperado ? 'atencao' : 'ok') : (valor >= Number(m.valor) ? 'atingida' : valor >= esperado * 0.95 ? 'ok' : 'atencao')
    return { alcancado: valor, percentual: p, esperado: esperado, projecao: proj, tempo: Math.round(frac * 100), situacao: situacao, encerrada: hoje > m.data_fim }
}


// ── Relatórios do Clinicorp: Recibos, Planos, Caixa, Ações Usuários ─────
rel('fin-recibos-emitidos', 'Financeiro', 'Recibos', 'Recibos emitidos no período, com beneficiário, responsável, profissional e valor.', { perm: 'pacientes.recibos', filtros: ['periodo', 'profissional'] }, async function (c, cid, f) {
    var rows = await tentar(c, "SELECT r.*, p.nome pac_nome, p.cpf pac_cpf, p.responsavel_nome, p.responsavel_cpf FROM receitas_saude r LEFT JOIN pacientes p ON p.id=r.paciente_id AND p.clinica_id=r.clinica_id WHERE r.clinica_id=? AND COALESCE(r.tipo,'recibo')='recibo' AND substr(COALESCE(NULLIF(r.data_emissao,''),r.created_at),1,10) BETWEEN ? AND ?" + (f.prof ? ' AND r.profissional_id=?' : '') + " ORDER BY COALESCE(NULLIF(r.data_emissao,''),r.created_at), r.id", [cid, f.de, f.ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) {
        var exc = x.status === 'cancelado' || x.status === 'excluido'
        return { data: String(x.data_emissao || x.created_at || '').slice(0, 10), numero: x.numero_recibo || '', paciente_id: x.paciente_id, beneficiario: x.nome_paciente || x.pac_nome || '', cpf: x.cpf_paciente || x.pac_cpf || '', responsavel: x.responsavel_nome || '', cpf_responsavel: x.responsavel_cpf || '',
            profissional: x.nome_profissional || 'Sem Profissional', cpf_profissional: x.cpf_profissional || '', valor: r2(x.valor), situacao: exc ? 'Excluído' : (x.status === 'emitido' ? 'Emitido' : 'Rascunho'), _exc: exc }
    })
    var validos = l.filter(function (x) { return !x._exc })
    return { resumo: [['Valor total', soma(validos, 'valor'), 'moeda'], ['Recibos', validos.length, 'num']],
        colunas: [C('data', 'Data', 'data'), C('numero', 'Número'), C('beneficiario', 'Beneficiário', 'paciente'), C('cpf', 'CPF'), C('responsavel', 'Responsável'), C('cpf_responsavel', 'CPF Responsável'), C('profissional', 'Profissional'), C('cpf_profissional', 'CPF Profissional'), C('valor', 'Valor', 'moeda'), C('situacao', 'Situação')],
        linhas: l, totais: { valor: soma(validos, 'valor') } }
})

rel('tr-procedimentos-vencidos', 'Tratamentos', 'Procedimentos Vencidos', 'Procedimentos executados cuja data de retorno já passou.', { perm: 'pacientes.ficha_clinica', filtros: ['periodo', 'profissional'], rotulo_periodo: 'Retorno em' }, async function (c, cid, f) {
    // As duas pontas do período são limitadas a hoje: o retorno sempre já passou
    var de = f.de > f.hoje ? f.hoje : f.de, ate = f.ate > f.hoje ? f.hoje : f.ate
    var rows = await tentar(c, "SELECT oi.id, oi.data_retorno, oi.data_execucao, oi.procedimento_nome, oi.dente, oi.acao_indicada, oi.profissional_nome, o.paciente_id, p.nome paciente FROM orcamento_itens oi JOIN orcamentos o ON o.id=oi.orcamento_id AND o.clinica_id=oi.clinica_id LEFT JOIN pacientes p ON p.id=o.paciente_id AND p.clinica_id=oi.clinica_id WHERE oi.clinica_id=? AND COALESCE(oi.executado,0)=1 AND oi.data_retorno IS NOT NULL AND oi.data_retorno BETWEEN ? AND ?" + (f.prof ? ' AND oi.profissional_id=?' : '') + " ORDER BY oi.data_retorno, oi.id", [cid, de, ate].concat(f.prof ? [f.prof] : []))
    var l = rows.map(function (x) { return { retorno: x.data_retorno, paciente_id: x.paciente_id, paciente: x.paciente || '', procedimento: (x.procedimento_nome || '') + (x.dente ? ' · ' + x.dente : ''), execucao: String(x.data_execucao || '').slice(0, 10), acao: x.acao_indicada || '', profissional: x.profissional_nome || '' } })
    return { de: de, ate: ate, resumo: [['Procedimentos vencidos', l.length, 'num']],
        colunas: [C('retorno', 'Data de Retorno', 'data'), C('paciente', 'Paciente', 'paciente'), C('procedimento', 'Procedimento'), C('execucao', 'Data de Execução', 'data'), C('acao', 'Ação Indicada'), C('profissional', 'Profissional')], linhas: l }
})

rel('fin-notas-externas', 'Financeiro', 'Notas Fiscais Externas', 'Notas fiscais externas emitidas no período, com chave de acesso, número, forma de pagamento e valor.', { perm: 'financeiro.acessar', filtros: ['periodo'] }, async function (c, cid, f) {
    var ate = f.ate > f.hoje ? f.hoje : f.ate
    var rows = await tentar(c, "SELECT n.*, p.nome paciente FROM notas_externas n LEFT JOIN pacientes p ON p.id=n.paciente_id AND p.clinica_id=n.clinica_id WHERE n.clinica_id=? AND n.data_pagamento BETWEEN ? AND ? ORDER BY n.data_pagamento, n.id", [cid, f.de, ate])
    var l = rows.map(function (x) { return { data: x.data_pagamento, chave: x.chave_acesso || '', numero: x.numero || '', paciente_id: x.paciente_id, paciente: x.paciente || '', valor: r2(x.valor), forma: x.forma_pagamento || '', obs: x.observacoes || '' } })
    return { ate: ate, resumo: [['Notas', l.length, 'num'], ['Valor', soma(l, 'valor'), 'moeda']],
        colunas: [C('data', 'Data de Pagamento', 'data'), C('chave', 'Chave de Acesso'), C('numero', 'Número'), C('paciente', 'Paciente', 'paciente'), C('valor', 'Valor', 'moeda'), C('forma', 'Forma de Pagamento'), C('obs', 'Observações')], linhas: l }
})

rel('est-insumos-consumidos', 'Estoque', 'Insumos Consumidos', 'Acompanhe os insumos utilizados em cada procedimento realizado.', { filtros: ['periodo', 'profissional'],
    selects: [{ k: 'paciente_id', rotulo: 'Paciente', opcoes: async function (c, cid) { return [['', 'Todos']].concat((await tentar(c, "SELECT DISTINCT p.id, p.nome FROM estoque_movimentos m JOIN pacientes p ON p.id=m.paciente_id AND p.clinica_id=m.clinica_id WHERE m.clinica_id=? AND m.orcamento_item_id IS NOT NULL ORDER BY p.nome", [cid])).map(function (p) { return [String(p.id), p.nome] })) } }]
}, async function (c, cid, f, q) {
    var w = ["oi.clinica_id=?", "COALESCE(oi.executado,0)=1", "substr(oi.data_execucao,1,10) BETWEEN ? AND ?"], a = [cid, f.de, f.ate]
    if (f.prof) { w.push("oi.profissional_id=?"); a.push(f.prof) }
    if (parseInt(q.paciente_id, 10)) { w.push("o.paciente_id=?"); a.push(parseInt(q.paciente_id, 10)) }
    var rows = await tentar(c, "SELECT oi.id item_id, oi.data_execucao, oi.procedimento_nome, oi.dente, oi.profissional_nome, o.paciente_id, pa.nome paciente, ep.nome produto, ep.unidade, m.quantidade, m.lote, m.validade FROM estoque_movimentos m " +
        "JOIN orcamento_itens oi ON oi.id=m.orcamento_item_id AND oi.clinica_id=m.clinica_id JOIN orcamentos o ON o.id=oi.orcamento_id AND o.clinica_id=oi.clinica_id LEFT JOIN pacientes pa ON pa.id=o.paciente_id AND pa.clinica_id=oi.clinica_id " +
        "JOIN estoque_produtos ep ON ep.id=m.produto_id AND ep.clinica_id=m.clinica_id WHERE m.clinica_id=? AND m.tipo='saida' AND " + w.join(' AND ') + " ORDER BY oi.data_execucao, oi.id, ep.nome", [cid].concat(a))
    var por = {}, ordem = []
    rows.forEach(function (x) {
        var k = x.item_id
        if (!por[k]) { por[k] = { data: String(x.data_execucao || '').slice(0, 10), paciente_id: x.paciente_id, paciente: x.paciente || '', procedimento: (x.procedimento_nome || '') + (x.dente ? ' · ' + x.dente : ''), profissional: x.profissional_nome || 'Sem Profissional', itens: 0, consumidos: 0, _l: [] }; ordem.push(k) }
        var r = por[k]; r.itens++; r.consumidos = Math.round((r.consumidos + (Number(x.quantidade) || 0)) * 1000) / 1000
        r._l.push(x.produto + ' — ' + String(x.quantidade).replace('.', ',') + ' ' + (x.unidade || 'UN') + (x.lote ? ' · Lote: ' + x.lote : '') + (x.validade ? ' · Data de Validade: ' + String(x.validade).slice(0, 10).split('-').reverse().join('/') : ''))
    })
    var l = ordem.map(function (k) { var r = por[k]; r.insumos = r._l.join(' | '); delete r._l; return r })
    return { resumo: [['Procedimentos', l.length, 'num'], ['Insumos', soma(l, 'itens'), 'num'], ['Insumos Consumidos', Math.round(soma(l, 'consumidos') * 1000) / 1000, 'num']],
        colunas: [C('data', 'Data', 'data'), C('paciente', 'Paciente', 'paciente'), C('procedimento', 'Procedimento'), C('profissional', 'Profissional'), C('consumidos', 'Insumos Consumidos', 'num'), C('insumos', 'Insumo · Quantidade · Lote · Data de Validade')], linhas: l }
})

rel('fin-balancete', 'Financeiro', 'Balancete', 'Saldos por conta do plano de contas e os lançamentos de entrada e saída do período.', { perm: 'financeiro.acessar', filtros: ['periodo'] }, async function (c, cid, f) {
    // Plano de contas montado a partir das categorias: 1 Receitas › categoria; 2 Despesas › classificação › categoria.
    // Estornos ficam de fora (Clinicorp: exclude_reversed). Saldo da conta = próprios lançamentos + saldo das filhas.
    var mv = (await fin.movimentos(c, cid, f.de, f.ate)).filter(function (m) { return !m.estorno && (m.tipo === 'entrada' || m.tipo === 'saida') })
    var raiz = { filhos: {} }
    function no(pai, nome) { return pai.filhos[nome] = pai.filhos[nome] || { nome: nome, filhos: {}, lanc: [] } }
    mv.forEach(function (m) {
        var alvo
        if (m.tipo === 'entrada') alvo = no(no(raiz, 'Receitas'), m.categoria || (m.classificacao && m.classificacao !== 'Receita' ? m.classificacao : 'Outras receitas'))
        else alvo = no(no(no(raiz, 'Despesas'), m.classificacao && m.classificacao !== 'Receita' ? m.classificacao : 'Outros'), m.categoria || 'Sem categoria')
        alvo.lanc.push(m)
    })
    var l = [], nContas = 0
    function saldo(n) { var s = n.lanc.reduce(function (a, m) { return a + (m.tipo === 'entrada' ? m.valor : -m.valor) }, 0); Object.keys(n.filhos).forEach(function (k) { s += saldo(n.filhos[k]) }); return n.saldo = r2(s) }
    function andar(n, numero, nivel) {
        nContas++
        l.push({ _destaque: true, _limpo: true, _nivel: nivel, conta: numero + ' ' + n.nome, saldo: n.saldo })
        n.lanc.sort(function (a, b) { return (a.data + a.hora).localeCompare(b.data + b.hora) }).forEach(function (m) {
            l.push({ _limpo: true, _nivel: nivel + 1, conta: '', data: m.data, hora: m.hora || '', tipo: m.tipo === 'entrada' ? 'E' : 'S', descricao: (m.descricao || '') + (m.paciente_nome ? ' · ' + m.paciente_nome : ''), paciente_id: null,
                entrada: m.tipo === 'entrada' ? m.valor : null, saida: m.tipo === 'saida' ? m.valor : null })
        })
        Object.keys(n.filhos).sort(function (a, b) { return a.localeCompare(b, 'pt-BR') }).forEach(function (k, i) { andar(n.filhos[k], numero + '.' + String(i + 1).padStart(2, '0'), nivel + 1) })
    }
    ;['Receitas', 'Despesas'].forEach(function (k, i) { if (raiz.filhos[k]) { saldo(raiz.filhos[k]); andar(raiz.filhos[k], String(i + 1), 0) } })
    var ent = r2(mv.filter(function (m) { return m.tipo === 'entrada' }).reduce(function (a, m) { return a + m.valor }, 0)), sai = r2(mv.filter(function (m) { return m.tipo === 'saida' }).reduce(function (a, m) { return a + m.valor }, 0))
    return { resumo: [['Contas', nContas, 'num'], ['Entradas', ent, 'moeda'], ['Saídas', sai, 'moeda'], ['Saldo', r2(ent - sai), 'moeda']],
        colunas: [C('conta', 'Conta'), C('data', 'Data', 'data'), C('hora', 'Hora'), C('tipo', 'Tipo'), C('descricao', 'Descrição'), C('entrada', 'Entrada', 'moeda'), C('saida', 'Saída', 'moeda'), C('saldo', 'Saldo', 'moeda')], linhas: l,
        totais: { entrada: ent, saida: sai, saldo: r2(ent - sai) } }
})

rel('pac-planos', 'Pacientes', 'Planos', 'Parcelas dos planos lançadas no período, com o estado da cobrança de cada uma.', { perm: 'financeiro.planos', filtros: ['periodo', 'status_plano'],
    selects: [{ k: 'tipo', rotulo: 'Tipo de plano', opcoes: [['', 'Todos'], ['proprio', 'Próprio'], ['recorrente', 'Recorrente']] },
        { k: 'plano_id', rotulo: 'Nome do plano', opcoes: async function (c, cid) { return [['', 'Todos']].concat((await tentar(c, "SELECT id, nome FROM planos_recorrentes WHERE clinica_id=? ORDER BY nome", [cid])).map(function (p) { return [String(p.id), p.nome] })) } },
        { k: 'vendedor_id', rotulo: 'Vendedor', opcoes: async function (c, cid) { return [['', 'Todos']].concat((await tentar(c, "SELECT id, nome FROM profissionais WHERE clinica_id=? AND COALESCE(ativo,1)=1 ORDER BY nome", [cid])).map(function (p) { return [String(p.id), p.nome] })) } }]
}, async function (c, cid, f, q) {
    var w = ["x.clinica_id=?", "substr(x.vencimento,1,10) BETWEEN ? AND ?"], a = [cid, f.de, f.ate]
    if (q.tipo === 'proprio' || q.tipo === 'recorrente') { w.push("COALESCE(pl.tipo,'recorrente')=?"); a.push(q.tipo) }
    if (parseInt(q.plano_id, 10)) { w.push("pl.id=?"); a.push(parseInt(q.plano_id, 10)) }
    if (parseInt(q.vendedor_id, 10)) { w.push("ad.vendedor_id=?"); a.push(parseInt(q.vendedor_id, 10)) }
    var rows = await tentar(c, "SELECT x.id, x.numero, x.vencimento, x.valor, x.valor_pago, x.status, x.data_pagamento, pl.nome plano, COALESCE(pl.tipo,'recorrente') tipo, ad.paciente_id, COALESCE(p.nome,'') paciente, COALESCE(ad.forma_pagamento,'aberto') forma, v.nome vendedor FROM plano_parcelas x " +
        "JOIN paciente_planos ad ON ad.id=x.paciente_plano_id AND ad.clinica_id=x.clinica_id JOIN planos_recorrentes pl ON pl.id=ad.plano_id AND pl.clinica_id=x.clinica_id LEFT JOIN pacientes p ON p.id=ad.paciente_id AND p.clinica_id=x.clinica_id LEFT JOIN profissionais v ON v.id=ad.vendedor_id AND v.clinica_id=x.clinica_id WHERE " + w.join(' AND ') + " ORDER BY x.vencimento DESC, x.id DESC", a)
    var FORMA = { aberto: 'Lançamento em aberto', boleto: 'Boleto', cartao: 'Cartão de Crédito', link: 'Cartão de Crédito' }
    var l = rows.map(function (x) {
        var st = x.status === 'cancelado' ? 'cancelado' : x.status === 'pago' ? 'pago' : String(x.vencimento).slice(0, 10) < f.hoje ? 'vencido' : 'aberto'
        return { lancamento: String(x.vencimento).slice(0, 10), tipo_plano: x.tipo === 'proprio' ? 'Próprio' : 'Recorrente', _tipo: x.tipo, plano: x.plano, parcela: Number(x.numero) === 0 ? 'Taxa de adesão' : String(x.numero), paciente_id: x.paciente_id, paciente: x.paciente,
            status: { aberto: 'Em Aberto', pago: 'Pago', vencido: 'Vencido', cancelado: 'Cancelado' }[st], _st: st, valor: r2(x.valor),
            pagamento: st === 'pago' ? 'Recebido em ' + String(x.data_pagamento || '').slice(8, 10) + '/' + String(x.data_pagamento || '').slice(5, 7) + '/' + String(x.data_pagamento || '').slice(0, 4) : st === 'cancelado' ? '—' : 'Aguardando Pagamento',
            forma: FORMA[x.forma] || x.forma, vendedor: x.vendedor || '' }
    })
    if (f.status) l = l.filter(function (x) { return x._st === f.status })
    var res = []
    ;['proprio', 'recorrente'].forEach(function (tp) {
        var g = l.filter(function (x) { return x._tipo === tp && x._st !== 'cancelado' })
        if (!g.length && q.tipo !== tp) return
        var nome = tp === 'proprio' ? 'Plano Próprio' : 'Plano Recorrente'
        res.push([nome + ' — total (' + g.length + ' parcela' + (g.length === 1 ? '' : 's') + ')', soma(g, 'valor'), 'moeda'])
        res.push([nome + ' — pago', soma(g.filter(function (x) { return x._st === 'pago' }), 'valor'), 'moeda'])
        res.push([nome + ' — em aberto', soma(g.filter(function (x) { return x._st === 'aberto' }), 'valor'), 'moeda'])
        res.push([nome + ' — vencido', soma(g.filter(function (x) { return x._st === 'vencido' }), 'valor'), 'moeda'])
    })
    return { resumo: res, colunas: [C('lancamento', 'Lançamento', 'data'), C('tipo_plano', 'Tipo de plano'), C('plano', 'Nome do plano'), C('parcela', 'Parcela'), C('paciente', 'Paciente', 'paciente'), C('status', 'Status'), C('valor', 'Valor', 'moeda'), C('pagamento', 'Pagamento'), C('forma', 'Forma de Pagamento'), C('vendedor', 'Vendedor')],
        linhas: l, totais: { valor: soma(l.filter(function (x) { return x._st !== 'cancelado' }), 'valor') } }
})

rel('fin-caixa-sessoes', 'Financeiro', 'Caixa', 'Caixas do período, por data de abertura ou de fechamento, com o movimento por forma de pagamento.', { perm: 'financeiro.acessar', filtros: ['periodo'],
    selects: [{ k: 'tipo', rotulo: 'Tipo', opcoes: [['abertura', 'Por Abertura'], ['fechamento', 'Por Fechamento']] }]
}, async function (c, cid, f, q) {
    var col = q.tipo === 'fechamento' ? 'fechado_em' : 'aberto_em'
    var rows = await tentar(c, "SELECT * FROM caixa_sessoes WHERE clinica_id=? AND substr(" + col + ",1,10) BETWEEN ? AND ? ORDER BY " + col, [cid, f.de, f.ate])
    var resumoCaixa = require('./operacao').resumoCaixa
    var FORMAS = [['Dinheiro', 'dinheiro'], ['Cheque', 'cheque'], ['Cartão de crédito', 'credito'], ['Cartão de débito', 'debito'], ['PIX', 'pix'], ['Transferência', 'transferencia'], ['Boleto', 'boleto']]
    var l = []
    for (var i = 0; i < rows.length; i++) {
        var s = rows[i], rs = null
        try { rs = s.resumo_json ? JSON.parse(s.resumo_json) : null } catch (e) { rs = null }
        if (!rs && s.status === 'aberto') rs = await resumoCaixa(c, cid, s)
        rs = rs || { por_forma: [] }
        var pf = {}; (rs.por_forma || []).forEach(function (x) { pf[String(x.forma).toLowerCase()] = Number(x.valor) || 0 })
        var o = { aberto_em: String(s.aberto_em || '').slice(0, 16).replace('T', ' '), fechado_em: s.fechado_em ? String(s.fechado_em).slice(0, 16).replace('T', ' ') : 'Aberto', caixa: s.aberto_por_nome || '—', fechado_por: s.fechado_por_nome || '',
            saldo_inicial: r2(s.saldo_inicial), retirada: r2((rs.sangrias || 0)), esperado: s.esperado != null ? r2(s.esperado) : r2(rs.esperado), contado: s.contado != null ? r2(s.contado) : null, diferenca: s.diferenca != null ? r2(s.diferenca) : null }
        FORMAS.forEach(function (fm) {
            var k = fm[0].toLowerCase(), v = pf[k] || 0
            if (fm[1] === 'dinheiro') v = r2((rs.entradas_dinheiro || 0) - (rs.saidas_dinheiro || 0))
            o[fm[1]] = r2(v)
        })
        l.push(o)
    }
    var cols = [C('aberto_em', 'Aberto em'), C('fechado_em', 'Fechado em'), C('caixa', 'Caixa'), C('fechado_por', 'Fechado por'), C('saldo_inicial', 'Saldo Inicial', 'moeda')]
    var tot = { saldo_inicial: soma(l, 'saldo_inicial') }, resumo = []
    FORMAS.forEach(function (fm) {
        var t = soma(l, fm[1]); tot[fm[1]] = t
        if (fm[1] === 'dinheiro' || fm[1] === 'cheque' || fm[1] === 'credito' || fm[1] === 'debito' || t) { cols.push(C(fm[1], fm[0], 'moeda')); if (t) resumo.push([fm[0], t, 'moeda']) }
    })
    cols.push(C('retirada', 'Retirada', 'moeda'), C('esperado', 'Esperado', 'moeda'), C('contado', 'Contado', 'moeda'), C('diferenca', 'Diferença', 'moeda'))
    tot.retirada = soma(l, 'retirada'); tot.diferenca = soma(l, 'diferenca')
    return { resumo: resumo, colunas: cols, linhas: l, totais: tot }
})

var REGISTRO_NOME = { paciente: 'Paciente', profissional: 'Profissional', lancamento: 'Lançamento', agendamento: 'Agendamento', plano_tratamento: 'Plano de Tratamento', parcela: 'Parcela', exportacao: 'Exportação de dados', campanha: 'Campanha', crc: 'Atividades CRC', meta: 'Meta', plano: 'Plano', estoque: 'Estoque', configuracao: 'Configuração', usuario: 'Usuário', ficha: 'Ficha Clínica', documento: 'Documento' }
rel('ger-acoes-usuarios', 'Geral', 'Ações Usuários', 'Auditoria das ações dos usuários no período — criações, edições e exclusões por módulo.', { perm: 'usuarios.acessar', filtros: ['periodo'],
    selects: [{ k: 'usuario_id', rotulo: 'Usuário', opcoes: async function (c, cid) { return [['', 'Todos']].concat((await tentar(c, "SELECT id, nome FROM usuarios WHERE clinica_id=? ORDER BY nome", [cid])).map(function (u) { return [String(u.id), u.nome || ('Usuário ' + u.id)] })) } }]
}, async function (c, cid, f, q) {
    var uid = parseInt(q.usuario_id, 10) || null
    var rows = await tentar(c, "SELECT a.*, p.nome pac_nome, u.id uid_ok FROM auditoria a LEFT JOIN pacientes p ON p.id=a.paciente_id AND p.clinica_id=a.clinica_id LEFT JOIN usuarios u ON u.id=a.usuario_id AND u.clinica_id=a.clinica_id WHERE a.clinica_id=? AND a.operacao IS NOT NULL AND substr(a.criado_em,1,10) BETWEEN ? AND ?" + (uid ? ' AND a.usuario_id=?' : '') + " ORDER BY a.criado_em DESC, a.id DESC LIMIT 5000", [cid, f.de, f.ate].concat(uid ? [uid] : []))
    var OP = { I: 'Criação', U: 'Edição', D: 'Exclusão' }
    var l = rows.map(function (x) {
        return { data: String(x.criado_em).slice(0, 10), hora: String(x.criado_em).slice(11, 16), acao: OP[x.operacao] || x.operacao, registro: REGISTRO_NOME[x.registro] || x.registro || '', paciente_id: x.paciente_id || null,
            referencia: x.pac_nome || x.detalhe || '', usuario: (x.usuario_nome || '—') + (x.usuario_id && !x.uid_ok ? ' (Excluído)' : '') }
    })
    var g = agrupar(l, 'acao')
    return { resumo: g.map(function (x) { return [x.chave, x.n, 'num'] }), colunas: [C('data', 'Data', 'data'), C('hora', 'Hora'), C('acao', 'Ação'), C('registro', 'Registro'), C('referencia', 'Referência', 'paciente'), C('usuario', 'Usuário')], linhas: l }
})

async function handle(route, ctx) {
    var req = ctx.req, res = ctx.res, q = ctx.q, client = ctx.client, auth = ctx.auth, clinica_id = ctx.clinica_id
    var b = req.body || {}
    function json(status, obj) { res.status(status).json(obj); return true }

    if (route === 'relatorios-catalogo') {
        var lista = []
        for (var i = 0; i < R.length; i++) if (!R[i].perm || await permissoes.pode(client, auth, R[i].perm)) {
            var sel = null
            if (R[i].selects) {
                sel = []
                for (var si = 0; si < R[i].selects.length; si++) { var sx = R[i].selects[si]; sel.push({ k: sx.k, rotulo: sx.rotulo, opcoes: typeof sx.opcoes === 'function' ? await sx.opcoes(client, clinica_id) : sx.opcoes }) }
            }
            lista.push({ id: R[i].id, cat: R[i].cat, nome: R[i].nome, desc: R[i].desc, filtros: R[i].filtros, selects: sel, rotulo_periodo: R[i].rotulo_periodo })
        }
        return json(200, { success: true, categorias: CATS, relatorios: lista })
    }

    if (route === 'relatorio') {
        var r = R.filter(function (x) { return x.id === q.id })[0]
        if (!r) return json(404, { success: false, error: 'Relatório não encontrado' })
        if (r.perm && !(await permissoes.pode(client, auth, r.perm))) return json(403, { success: false, error: 'Seu perfil não tem acesso a este relatório' })
        var f = filtros(q)
        var out = await r.run(client, clinica_id, f, q)
        if (out.linhas && out.linhas.length > 5000) { out.linhas = out.linhas.slice(0, 5000); out.cortado = true }
        if (out.resumo) out.resumo = out.resumo.map(function (x) { return { rotulo: x[0], valor: x[1], tipo: x[2] } })
        return json(200, Object.assign({ success: true, relatorio: { id: r.id, cat: r.cat, nome: r.nome, desc: r.desc }, de: f.de, ate: f.ate }, out))
    }

    // ── Metas ─────────────────────────────────────────────────────
    if (route === 'metas-config') {
        if (req.method === 'POST') {
            if (b.action === 'delete') {
                var lix = require('../lixeira')
                var ok = await lix.moverParaLixeira(client, auth, 'meta', parseInt(b.id, 10) || 0)
                return ok ? json(200, { success: true }) : json(404, { success: false, error: 'Meta não encontrada' })
            }
            if (!TIPOS_META[b.tipo]) return json(400, { success: false, error: 'Tipo de meta inválido' })
            var valor = Number(String(b.valor || '').replace(/\./g, '').replace(',', '.'))
            if (!(valor > 0)) return json(400, { success: false, error: 'Informe o valor da meta' })
            if (!DATA_RE.test(b.data_inicio || '') || !DATA_RE.test(b.data_fim || '') || b.data_fim < b.data_inicio) return json(400, { success: false, error: 'Período inválido' })
            var analise = b.analise === 'profissional' ? 'profissional' : 'clinica', ref = null, refNome = null
            if (analise === 'profissional') {
                if (!TIPOS_META[b.tipo].prof) return json(400, { success: false, error: 'Esta meta só existe para a clínica toda' })
                var pr = (await client.execute({ sql: "SELECT id, nome FROM profissionais WHERE id=? AND clinica_id=?", args: [b.referencia_id, clinica_id] })).rows[0]
                if (!pr) return json(400, { success: false, error: 'Escolha o profissional' })
                ref = pr.id; refNome = pr.nome
            }
            var args = [b.tipo, Math.round(valor * 100) / 100, b.data_inicio, b.data_fim, analise, ref, refNome]
            if (b.id) {
                var up = await client.execute({ sql: "UPDATE metas_config SET tipo=?, valor=?, data_inicio=?, data_fim=?, analise=?, referencia_id=?, referencia_nome=? WHERE id=? AND clinica_id=?", args: args.concat([b.id, clinica_id]) })
                return up.rowsAffected ? json(200, { success: true, id: b.id }) : json(404, { success: false, error: 'Meta não encontrada' })
            }
            var ins = await client.execute({ sql: "INSERT INTO metas_config(tipo,valor,data_inicio,data_fim,analise,referencia_id,referencia_nome,clinica_id) VALUES(?,?,?,?,?,?,?,?)", args: args.concat([clinica_id]) })
            return json(200, { success: true, id: Number(ins.lastInsertRowid) })
        }
        var ms = (await client.execute({ sql: "SELECT * FROM metas_config WHERE clinica_id=? ORDER BY data_inicio DESC, id DESC", args: [clinica_id] })).rows
        return json(200, { success: true, metas: ms, tipos: Object.keys(TIPOS_META).map(function (k) { return Object.assign({ id: k }, TIPOS_META[k]) }) })
    }

    if (route === 'metas-visualizar') {
        var hoje = hojeCG(), w = ['clinica_id=?'], a = [clinica_id]
        if (q.tipo) { w.push('tipo=?'); a.push(q.tipo) }
        if (q.periodo === 'vigentes') { w.push('data_fim>=? AND data_inicio<=?'); a.push(hoje, hoje) }
        else if (/^\d{4}$/.test(q.periodo || '')) { w.push("substr(data_inicio,1,4)<=? AND substr(data_fim,1,4)>=?"); a.push(q.periodo, q.periodo) }
        else if (/^\d{4}-\d{2}$/.test(q.periodo || '')) { w.push("substr(data_inicio,1,7)<=? AND substr(data_fim,1,7)>=?"); a.push(q.periodo, q.periodo) }
        var metas = (await client.execute({ sql: "SELECT * FROM metas_config WHERE " + w.join(' AND ') + " ORDER BY data_inicio DESC, id DESC LIMIT 200", args: a })).rows
        var out2 = []
        for (var k = 0; k < metas.length; k++) {
            var m = metas[k]
            var v = await alcancado(client, clinica_id, m.tipo, m.data_inicio, m.data_fim, m.analise === 'profissional' ? m.referencia_id : null)
            out2.push(Object.assign({ id: m.id, tipo: m.tipo, tipo_nome: (TIPOS_META[m.tipo] || {}).nome || m.tipo, moeda: !!(TIPOS_META[m.tipo] || {}).moeda, inversa: !!(TIPOS_META[m.tipo] || {}).inversa, valor: Number(m.valor), data_inicio: m.data_inicio, data_fim: m.data_fim, analise: m.analise || 'clinica', referencia_id: m.referencia_id, referencia_nome: m.referencia_nome }, avaliar(m, v, hoje)))
        }
        return json(200, { success: true, hoje: hoje, metas: out2 })
    }

    if (route === 'analitico') return json(200, Object.assign({ success: true }, await analitico(client, clinica_id, q)))

    return false
}

// ════════════════════════════════════════════════════════════════
// DASHBOARD ANALÍTICO — mês de referência e os anteriores
// ════════════════════════════════════════════════════════════════
function minutos(h) { var p = String(h || '').split(':'); return p.length >= 2 ? +p[0] * 60 + +p[1] : null }
async function analitico(c, cid, q) {
    var hoje = hojeCG(), ref = /^\d{4}-\d{2}$/.test(q.mes || '') ? q.mes : hoje.slice(0, 7), n = Math.min(Math.max(parseInt(q.meses, 10) || 3, 1), 12)
    var meses = []
    for (var i = n - 1; i >= 0; i--) { var y = +ref.slice(0, 4), m = +ref.slice(5, 7) - i; while (m < 1) { m += 12; y-- } meses.push(y + '-' + String(m).padStart(2, '0')) }
    var de = meses[0] + '-01', ate = ultimoDia(ref)
    var out = { ref: ref, meses: meses.map(function (ym) { return { ym: ym, rotulo: rotMes(ym) } }) }

    // Fluxo de caixa
    var mv = await fin.movimentos(c, cid, de, ate)
    out.fluxo = meses.map(function (ym) { var e = 0, s = 0; mv.forEach(function (x) { if (x.data.slice(0, 7) === ym) { if (x.tipo === 'entrada') e += x.valor; else s += x.valor } }); return { entradas: r2(e), saidas: r2(s), resultado: r2(e - s) } })

    // Parcelas: previsto x recebido x inadimplência (por vencimento)
    var parc = await tentar(c, "SELECT substr(data_vencimento,1,7) ym, status, SUM(valor) v FROM parcelas_orcamento WHERE clinica_id=? AND substr(data_vencimento,1,10) BETWEEN ? AND ? AND status IN ('pendente','vencido','pago') GROUP BY 1,2", [cid, de, ate])
    out.parcelas = meses.map(function (ym) {
        var o = { previsto: 0, pago: 0, inadimplente: 0, a_vencer: 0 }
        parc.filter(function (x) { return x.ym === ym }).forEach(function (x) { var v = Number(x.v) || 0; o.previsto += v; if (x.status === 'pago') o.pago += v; else if (ultimoDia(ym) < hoje || x.status === 'vencido') o.inadimplente += v; else o.a_vencer += v })
        Object.keys(o).forEach(function (k) { o[k] = r2(o[k]) }); o.taxa = pct(o.inadimplente, o.previsto); return o
    })
    // inadimplência do mês de referência considerando vencimento até hoje
    var refP = await tentar(c, "SELECT status, CASE WHEN substr(data_vencimento,1,10)<? THEN 1 ELSE 0 END venc, SUM(valor) v FROM parcelas_orcamento WHERE clinica_id=? AND substr(data_vencimento,1,7)=? AND status IN ('pendente','vencido','pago') GROUP BY 1,2", [hoje, cid, ref])
    var ip = { pago: 0, inadimplente: 0, a_vencer: 0 }
    refP.forEach(function (x) { var v = Number(x.v) || 0; if (x.status === 'pago') ip.pago += v; else if (Number(x.venc)) ip.inadimplente += v; else ip.a_vencer += v })
    Object.keys(ip).forEach(function (k) { ip[k] = r2(ip[k]) })
    out.inadimplencia_ref = ip

    // Agenda
    var ag = await tentar(c, "SELECT substr(data_hora,1,7) ym, COALESCE(status,'agendado') st, COALESCE(primeira_consulta,0) pr, COUNT(*) n FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? GROUP BY 1,2,3", [cid, de, ate])
    out.agenda = meses.map(function (ym) {
        var o = { total: 0, desmarcados: 0, faltas: 0, primeiras: 0, faltas_primeiras: 0 }
        ag.filter(function (x) { return x.ym === ym }).forEach(function (x) { var k = Number(x.n); if (/desmarcado|cancelado/.test(x.st)) { o.desmarcados += k; return } o.total += k; if (x.st === 'faltou') o.faltas += k; if (Number(x.pr) === 1) { o.primeiras += k; if (x.st === 'faltou') o.faltas_primeiras += k } })
        o.taxa_desm = pct(o.desmarcados, o.total + o.desmarcados); o.taxa_falta = pct(o.faltas, o.total); o.taxa_falta_primeira = pct(o.faltas_primeiras, o.primeiras)
        return o
    })
    var cats = await tentar(c, "SELECT COALESCE(ac.nome, NULLIF(a.tipo,''), 'Sem categoria') nome, COUNT(*) n FROM agendamentos a LEFT JOIN agenda_categorias ac ON ac.id=a.categoria_id AND ac.clinica_id=a.clinica_id WHERE a.clinica_id=? AND substr(a.data_hora,1,10) BETWEEN ? AND ? AND COALESCE(a.status,'') NOT IN " + DESM + " GROUP BY 1 ORDER BY n DESC LIMIT 8", [cid, de, ate])
    out.categorias = cats.map(function (x) { return { nome: x.nome, total: Number(x.n) } })

    // Ocupação: minutos agendados ÷ minutos de atendimento disponíveis (horários cadastrados)
    var hp = await tentar(c, "SELECT ph.profissional_id, ph.dia_semana, ph.hora_inicio, ph.hora_fim FROM profissional_horarios ph JOIN profissionais p ON p.id=ph.profissional_id AND p.clinica_id=ph.clinica_id WHERE ph.clinica_id=? AND COALESCE(p.ativo,1)=1", [cid])
    if (!hp.length) {
        var hc = await tentar(c, "SELECT dia_semana, hora_inicio, hora_fim FROM clinica_horarios WHERE clinica_id=?", [cid])
        var np = await tentar(c, "SELECT COUNT(*) n FROM profissionais WHERE clinica_id=? AND COALESCE(ativo,1)=1", [cid])
        var nprof = np.length ? Number(np[0].n) : 0
        hc.forEach(function (h) { for (var k = 0; k < nprof; k++) hp.push({ profissional_id: k, dia_semana: h.dia_semana, hora_inicio: h.hora_inicio, hora_fim: h.hora_fim }) })
    }
    if (hp.length) {
        var porDow = {}
        hp.forEach(function (h) { var mi = minutos(h.hora_fim) - minutos(h.hora_inicio); if (mi > 0) porDow[h.dia_semana] = (porDow[h.dia_semana] || 0) + mi })
        var oc = await tentar(c, "SELECT substr(data_hora,1,7) ym, substr(data_hora,12,5) ini, hora_fim FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND COALESCE(status,'') NOT IN " + DESM, [cid, de, ate])
        out.ocupacao = meses.map(function (ym) {
            var disp = 0
            for (var d = ym + '-01'; d <= ultimoDia(ym); d = addDias(d, 1)) disp += porDow[new Date(d + 'T12:00:00Z').getUTCDay()] || 0
            var usado = 0
            oc.forEach(function (x) { if (x.ym !== ym) return; var a = minutos(x.ini), f = minutos(x.hora_fim); usado += a != null && f != null && f > a ? f - a : 30 })
            return { disponivel_h: Math.round(disp / 60), agendado_h: Math.round(usado / 60), taxa: pct(usado, disp) }
        })
    } else out.ocupacao = null

    // Orçamentos e conversão, parcelamento médio
    var orc = await tentar(c, "SELECT substr(data_criacao,1,7) ym, COALESCE(status,'aberto') st, COUNT(*) n, SUM(valor_total-COALESCE(desconto,0)) v, AVG(COALESCE(parcelas,1)) parc FROM orcamentos WHERE clinica_id=? AND substr(data_criacao,1,10) BETWEEN ? AND ? GROUP BY 1,2", [cid, de, ate])
    out.orcamentos = meses.map(function (ym) {
        var o = { total: 0, valor_total: 0, aprovados: 0, valor_aprovado: 0, abertos: 0, valor_aberto: 0, reprovados: 0, valor_reprovado: 0, parcelas_media: 0 }
        orc.filter(function (x) { return x.ym === ym }).forEach(function (x) {
            var k = Number(x.n), v = Number(x.v) || 0; o.total += k; o.valor_total += v
            if (x.st === 'aprovado') { o.aprovados += k; o.valor_aprovado += v; o.parcelas_media = Math.round((Number(x.parc) || 1) * 10) / 10 }
            else if (x.st === 'aberto') { o.abertos += k; o.valor_aberto += v } else { o.reprovados += k; o.valor_reprovado += v }
        })
        ;['valor_total', 'valor_aprovado', 'valor_aberto', 'valor_reprovado'].forEach(function (k) { o[k] = r2(o[k]) })
        o.conversao = pct(o.aprovados, o.total); o.ticket = o.aprovados ? r2(o.valor_aprovado / o.aprovados) : 0
        return o
    })

    // Vendas por especialidade (itens dos tratamentos aprovados, especialidade da tabela de preços)
    var esp = await tentar(c, "SELECT COALESCE(NULLIF((SELECT tp.especialidade FROM tabela_precos tp WHERE tp.clinica_id=oi.clinica_id AND UPPER(tp.procedimento)=UPPER(oi.procedimento_nome) AND COALESCE(tp.especialidade,'')<>'' LIMIT 1),''),'Sem especialidade') esp, SUM((COALESCE(oi.valor_unitario,0)+COALESCE(oi.valor_plano,0))*COALESCE(oi.quantidade,1)) v FROM orcamento_itens oi JOIN orcamentos o ON o.id=oi.orcamento_id AND o.clinica_id=oi.clinica_id WHERE oi.clinica_id=? AND o.status='aprovado' AND substr(COALESCE(o.data_aprovacao,o.data_criacao),1,10) BETWEEN ? AND ? GROUP BY 1 ORDER BY v DESC LIMIT 8", [cid, de, ate])
    out.especialidades = esp.map(function (x) { return { nome: x.esp, valor: r2(x.v) } })

    // Metas da clínica que cobrem o mês de referência
    var mt = await tentar(c, "SELECT * FROM metas_config WHERE clinica_id=? AND COALESCE(analise,'clinica')='clinica' AND data_inicio<=? AND data_fim>=? ORDER BY tipo", [cid, ultimoDia(ref), ref + '-01'])
    out.metas = []
    for (var j = 0; j < mt.length; j++) {
        var v = await alcancado(c, cid, mt[j].tipo, mt[j].data_inicio, mt[j].data_fim, null)
        out.metas.push(Object.assign({ tipo: mt[j].tipo, tipo_nome: (TIPOS_META[mt[j].tipo] || {}).nome || mt[j].tipo, moeda: !!(TIPOS_META[mt[j].tipo] || {}).moeda, inversa: !!(TIPOS_META[mt[j].tipo] || {}).inversa, valor: Number(mt[j].valor), data_inicio: mt[j].data_inicio, data_fim: mt[j].data_fim }, avaliar(mt[j], v, hoje)))
    }

    // Emissão de notas e recibos por mês (R$): recibos, NFS-e e notas fiscais externas
    var docs = await tentar(c, "SELECT substr(COALESCE(NULLIF(data_emissao,''),created_at),1,7) ym, COALESCE(tipo,'recibo') tp, SUM(valor) v FROM receitas_saude WHERE clinica_id=? AND COALESCE(status,'') NOT IN ('cancelado','excluido') AND substr(COALESCE(NULLIF(data_emissao,''),created_at),1,10) BETWEEN ? AND ? GROUP BY 1,2", [cid, de, ate])
    var ext = await tentar(c, "SELECT substr(data_pagamento,1,7) ym, SUM(valor) v FROM notas_externas WHERE clinica_id=? AND substr(data_pagamento,1,10) BETWEEN ? AND ? GROUP BY 1", [cid, de, ate])
    out.documentos = meses.map(function (ym) {
        var o = { recibos: 0, nfse: 0, externas: 0 }
        docs.forEach(function (x) { if (x.ym === ym) { if (x.tp === 'nfse') o.nfse += Number(x.v) || 0; else o.recibos += Number(x.v) || 0 } })
        ext.forEach(function (x) { if (x.ym === ym) o.externas += Number(x.v) || 0 })
        Object.keys(o).forEach(function (k) { o[k] = r2(o[k]) }); return o
    })

    // Parcelamento médio dos tratamentos aprovados (pela data de aprovação)
    var pmProf = parseInt(q.parc_prof, 10) || 0
    var pm = await tentar(c, "SELECT substr(COALESCE(data_aprovacao,data_criacao),1,7) ym, COUNT(*) n, SUM(COALESCE(NULLIF(parcelas,0),1)) p FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,data_criacao),1,10) BETWEEN ? AND ?" + (pmProf ? ' AND profissional_id=?' : '') + " GROUP BY 1", [cid, de, ate].concat(pmProf ? [pmProf] : []))
    out.parcelamento = meses.map(function (ym) {
        var x = pm.filter(function (r) { return r.ym === ym })[0] || { n: 0, p: 0 }, n = Number(x.n) || 0, pp = Number(x.p) || 0
        return { pagamentos: n, parcelas: pp, media: n ? Math.round(pp / n * 10) / 10 : 0 }
    })

    // Oportunidade parada: orçamentos em aberto dos últimos 30 dias
    var op = (await tentar(c, "SELECT COUNT(*) n, COALESCE(SUM(valor_total-COALESCE(desconto,0)),0) v FROM orcamentos WHERE clinica_id=? AND COALESCE(status,'aberto')='aberto' AND substr(data_criacao,1,10)>=?", [cid, addDias(hoje, -30)]))[0] || { n: 0, v: 0 }
    out.oportunidade = { qtd: Number(op.n) || 0, valor: r2(op.v) }
    return out
}

module.exports = { handle, alcancado, TIPOS_META, RELATORIOS: R, avaliar, analitico }
