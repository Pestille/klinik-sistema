// lib/rotas/painel.js — Painel do dono (dez/2026)
// Klinov — Campo Grande, MS
//
// Os mesmos indicadores do dashboard executivo da Klinik, calculados com os dados
// do próprio Klinov, para qualquer clínica: meta e ritmo do mês, resumo do período,
// saúde do negócio (0–100), o que fazer agora, financeiro, comercial, agenda e
// faltas, dentistas e pacientes (RFV).
//
// E o Caixa Real: o caixa_real.json do dashboard da Klinik (contas da PJ e dos
// sócios), importado pelo dono e lido SÓ pelo usuário que importou. Nenhum outro
// usuário, nem admin, enxerga — decisão do Rafael em 14/12/2026.

function hojeCG() { return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10) }
function r2(n) { return Math.round((Number(n) || 0) * 100) / 100 }
function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0 }
function addMes(ym, k) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + k; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0') }
function diasUteis(ini, fim) { // seg–sex, intervalo fechado
    var n = 0, d = new Date(ini + 'T12:00:00Z'), f = new Date(fim + 'T12:00:00Z')
    while (d <= f) { var w = d.getUTCDay(); if (w && w < 6) n++; d.setUTCDate(d.getUTCDate() + 1) }
    return n
}
function fimMes(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10) }
function primeiroNome(n) { var p = String(n || '').trim().split(/\s+/); return p.length > 1 && /^dra?\.?$/i.test(p[0]) ? p[0] + ' ' + p[1] : (p[0] || '') }

async function rows(client, sql, args) {
    try { return (await client.execute({ sql: sql, args: args || [] })).rows }
    catch (e) { if (/no such (table|column)/i.test(e.message || '')) return []; throw e }
}

var ATENDIDO = "('atendido','em_atendimento','finalizado','concluido')"
var FALTOU = "('faltou')"

async function painel(client, cid, meses) {
    var hoje = hojeCG(), mesAtual = hoje.slice(0, 7)
    meses = [1, 3, 6, 12].indexOf(+meses) >= 0 ? +meses : 12
    // período = últimos N meses FECHADOS + o mês corrente aparece à parte (meta e ritmo)
    var ate = addMes(mesAtual, -1), de = addMes(ate, -(meses - 1))
    var lista = []; for (var k = 0; k < meses; k++) lista.push(addMes(de, k))
    var dIni = de + '-01', dFim = fimMes(ate)

    // ── caixa (lançamentos) ─────────────────────────────────────────────
    var fin = await rows(client, "SELECT substr(data,1,7) m, tipo, COALESCE(categoria,classificacao,'Sem categoria') cat, SUM(valor) v FROM lancamentos WHERE clinica_id=? AND data BETWEEN ? AND ? AND COALESCE(status,'realizado')<>'cancelado' GROUP BY m, tipo, cat", [cid, addMes(de, -6) + '-01', fimMes(mesAtual)])
    var rec = {}, desp = {}, divida = {}, cats = {}
    fin.forEach(function (x) {
        var v = Number(x.v) || 0
        if (x.tipo === 'entrada') rec[x.m] = (rec[x.m] || 0) + v
        else if (x.tipo === 'saida') {
            desp[x.m] = (desp[x.m] || 0) + v
            if (/empr[eé]stimo|financiamento|d[ií]vida/i.test(x.cat)) divida[x.m] = (divida[x.m] || 0) + v
            if (x.m >= de && x.m <= ate) cats[x.cat] = (cats[x.cat] || 0) + v
        }
    })

    // ── vendas (orçamentos aprovados) e conversão ───────────────────────
    var vend = await rows(client, "SELECT substr(COALESCE(data_aprovacao,updated_at),1,7) m, COUNT(*) n, SUM(valor_total) v FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,updated_at),1,10) >= ? GROUP BY m", [cid, addMes(de, -6) + '-01'])
    var vendas = {}, vendasN = {}
    vend.forEach(function (x) { vendas[x.m] = Number(x.v) || 0; vendasN[x.m] = Number(x.n) || 0 })
    var orcSt = await rows(client, "SELECT status, COUNT(*) n, SUM(valor_total) v FROM orcamentos WHERE clinica_id=? AND substr(COALESCE(data_criacao,created_at),1,10) BETWEEN ? AND ? GROUP BY status", [cid, dIni, dFim])
    var orc = { aprovado: 0, reprovado: 0, aberto: 0, vAberto: 0, total: 0 }
    orcSt.forEach(function (x) { var n = Number(x.n) || 0; orc.total += n; if (x.status === 'aprovado') orc.aprovado = n; else if (x.status === 'reprovado' || x.status === 'cancelado') orc.reprovado += n; else { orc.aberto += n; orc.vAberto += Number(x.v) || 0 } })
    var conv = pct(orc.aprovado, orc.aprovado + orc.reprovado + orc.aberto)

    // ── agenda: atendidos e faltas ──────────────────────────────────────
    var ag = await rows(client, "SELECT substr(data_hora,1,7) m, SUM(CASE WHEN status IN " + ATENDIDO + " THEN 1 ELSE 0 END) at, SUM(CASE WHEN status IN " + FALTOU + " THEN 1 ELSE 0 END) fa FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? GROUP BY m", [cid, addMes(de, -6) + '-01', fimMes(mesAtual)])
    var atend = {}, faltas = {}
    ag.forEach(function (x) { atend[x.m] = Number(x.at) || 0; faltas[x.m] = Number(x.fa) || 0 })

    // ── soma do período ─────────────────────────────────────────────────
    function soma(o) { return lista.reduce(function (s, m) { return s + (o[m] || 0) }, 0) }
    var tRec = soma(rec), tDesp = soma(desp), tDiv = soma(divida), tVend = soma(vendas), tAt = soma(atend), tFa = soma(faltas)
    var tDespOp = tDesp - tDiv, resOp = tRec - tDespOp, sobra = tRec - tDesp
    var noshow = pct(tFa, tAt + tFa)
    var margem = pct(sobra, tRec), margemOp = pct(resOp, tRec)

    // ── meta e ritmo do mês corrente ────────────────────────────────────
    var metaR = await rows(client, "SELECT valor FROM metas_config WHERE clinica_id=? AND tipo='vendas' AND COALESCE(analise,'clinica')='clinica' AND data_inicio<=? AND data_fim>=? ORDER BY id DESC LIMIT 1", [cid, hoje, hoje])
    var meta = metaR[0] ? Number(metaR[0].valor) : 0
    var duTot = diasUteis(mesAtual + '-01', fimMes(mesAtual)), duPass = diasUteis(mesAtual + '-01', hoje), duRest = Math.max(0, duTot - duPass)
    var vMes = vendas[mesAtual] || 0, esperado = meta * (duTot ? duPass / duTot : 0)
    var ritmo = esperado ? Math.round(vMes / esperado * 100) : null
    var projecao = duPass ? r2(vMes / duPass * duTot) : 0
    // metas por mês fechado (para a nota de atingimento)
    var metasR = await rows(client, "SELECT valor, data_inicio, data_fim FROM metas_config WHERE clinica_id=? AND tipo='vendas' AND COALESCE(analise,'clinica')='clinica'", [cid])
    var ating = []
    lista.forEach(function (m) { var mm = metasR.filter(function (x) { return x.data_inicio <= m + '-28' && x.data_fim >= m + '-01' })[0]; if (mm && Number(mm.valor)) ating.push(Math.min(150, (vendas[m] || 0) / Number(mm.valor) * 100)) })
    var atingMedio = ating.length ? Math.round(ating.reduce(function (a, b) { return a + b }, 0) / ating.length) : null

    // ── saúde do negócio (mesma conta do dashboard da Klinik) ───────────
    var sMargem = Math.round(Math.max(0, Math.min(100, margem * 4)))
    var sConv = Math.round(Math.max(0, Math.min(100, (conv - 40) * 2.5)))
    var sMeta = atingMedio == null ? null : Math.round(Math.min(100, atingMedio))
    var sFaltas = Math.round(Math.max(0, Math.min(100, (30 - noshow) * 5)))
    var saude = sMeta == null ? Math.round((sMargem * .35 + sConv * .2 + sFaltas * .2) / .75) : Math.round(sMargem * .35 + sConv * .2 + sMeta * .25 + sFaltas * .2)

    // ── dentistas ───────────────────────────────────────────────────────
    var dAg = await rows(client, "SELECT profissional_id id, MAX(profissional_nome) nome, SUM(CASE WHEN status IN " + ATENDIDO + " THEN 1 ELSE 0 END) at, SUM(CASE WHEN status IN " + FALTOU + " THEN 1 ELSE 0 END) fa FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND profissional_id IS NOT NULL GROUP BY profissional_id", [cid, dIni, dFim])
    var dVe = await rows(client, "SELECT profissional_id id, COUNT(*) n, SUM(valor_total) v FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,updated_at),1,10) BETWEEN ? AND ? GROUP BY profissional_id", [cid, dIni, dFim])
    var dOr = await rows(client, "SELECT profissional_id id, COUNT(*) n, SUM(CASE WHEN status='aprovado' THEN 1 ELSE 0 END) ap FROM orcamentos WHERE clinica_id=? AND substr(COALESCE(data_criacao,created_at),1,10) BETWEEN ? AND ? GROUP BY profissional_id", [cid, dIni, dFim])
    var dent = {}
    dAg.forEach(function (x) { dent[x.id] = { nome: primeiroNome(x.nome) || 'Profissional', at: Number(x.at) || 0, fa: Number(x.fa) || 0, vendas: 0, nv: 0, orc: 0, ap: 0 } })
    dVe.forEach(function (x) { if (!dent[x.id]) return; dent[x.id].vendas = Number(x.v) || 0; dent[x.id].nv = Number(x.n) || 0 })
    dOr.forEach(function (x) { if (!dent[x.id]) return; dent[x.id].orc = Number(x.n) || 0; dent[x.id].ap = Number(x.ap) || 0 })
    var dentistas = Object.keys(dent).map(function (id) { var d = dent[id]; return { nome: d.nome, atendimentos: d.at, faltas: d.fa, noshow: pct(d.fa, d.at + d.fa), vendas: r2(d.vendas), conversao: pct(d.ap, d.orc), share: pct(d.vendas, tVend) } })
        .filter(function (d) { return d.atendimentos + d.faltas > 0 }).sort(function (a, b) { return b.vendas - a.vendas || b.atendimentos - a.atendimentos })

    // ── faltas por dia da semana ────────────────────────────────────────
    var wd = await rows(client, "SELECT strftime('%w', substr(data_hora,1,10)) w, SUM(CASE WHEN status IN " + ATENDIDO + " THEN 1 ELSE 0 END) at, SUM(CASE WHEN status IN " + FALTOU + " THEN 1 ELSE 0 END) fa FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? GROUP BY w", [cid, dIni, dFim])
    var WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
    var semana = wd.map(function (x) { return { dia: WD[+x.w], w: +x.w, atendidos: Number(x.at) || 0, faltas: Number(x.fa) || 0, taxa: pct(Number(x.fa) || 0, (Number(x.at) || 0) + (Number(x.fa) || 0)) } })
        .filter(function (x) { return x.atendidos + x.faltas > 0 }).sort(function (a, b) { return ((a.w + 6) % 7) - ((b.w + 6) % 7) })

    // ── pacientes (RFV) ─────────────────────────────────────────────────
    var rfvR = await rows(client, "SELECT a.paciente_id id, MAX(substr(a.data_hora,1,10)) ult, COUNT(*) freq, MIN(substr(a.data_hora,1,10)) pri FROM agendamentos a WHERE a.clinica_id=? AND a.status IN " + ATENDIDO + " AND a.paciente_id IS NOT NULL GROUP BY a.paciente_id", [cid])
    var valR = await rows(client, "SELECT paciente_id id, SUM(valor) v FROM lancamentos WHERE clinica_id=? AND tipo='entrada' AND paciente_id IS NOT NULL AND data >= ? GROUP BY paciente_id", [cid, addMes(mesAtual, -24) + '-01'])
    var val = {}; valR.forEach(function (x) { val[x.id] = Number(x.v) || 0 })
    var hojeMs = Date.parse(hoje + 'T12:00:00Z')
    var seg = { campeoes: 0, fieis: 0, novos: 0, em_risco: 0, inativos: 0 }, vRisco = 0
    var valores = Object.keys(val).map(function (k) { return val[k] }).sort(function (a, b) { return a - b })
    var p75 = valores.length ? valores[Math.floor(valores.length * .75)] : 0
    rfvR.forEach(function (x) {
        var dias = (hojeMs - Date.parse(x.ult + 'T12:00:00Z')) / 864e5, f = Number(x.freq) || 0, v = val[x.id] || 0
        if (dias > 365) seg.inativos++
        else if (dias > 180) { seg.em_risco++; vRisco += v }
        else if ((hojeMs - Date.parse(x.pri + 'T12:00:00Z')) / 864e5 <= 90) seg.novos++
        else if (f >= 4 && v >= p75 && p75 > 0) seg.campeoes++
        else seg.fieis++
    })
    var novosMes = {}
    rfvR.forEach(function (x) { var m = String(x.pri).slice(0, 7); novosMes[m] = (novosMes[m] || 0) + 1 })

    // ── projeção 3 meses (média dos 6 últimos fechados) ─────────────────
    var ult6 = []; for (var k2 = 6; k2 >= 1; k2--) ult6.push(addMes(mesAtual, -k2))
    var mRec = ult6.reduce(function (s, m) { return s + (rec[m] || 0) }, 0) / 6, mDesp = ult6.reduce(function (s, m) { return s + (desp[m] || 0) }, 0) / 6
    var mDiv = ult6.reduce(function (s, m) { return s + (divida[m] || 0) }, 0) / 6
    var proximos = [1, 2, 3].map(function (k) { return { mes: addMes(mesAtual, k - 1), receita: r2(mRec), despesa: r2(mDesp), sobra: r2(mRec - mDesp) } })
    var equilibrio = { despesa_operacao: r2(mDesp - mDiv), com_parcelas: r2(mDesp), receita_media: r2(mRec), folga: r2(mRec - mDesp), cobertura: mDesp ? Math.round(mRec / mDesp * 100) : null }

    // ── o que fazer agora (cada alerta com o porquê e um botão) ─────────
    var acoes = []
    if (meta && ritmo != null && ritmo < 90) acoes.push({ nivel: ritmo < 70 ? 'alto' : 'medio', titulo: 'Vendas do mês em ' + ritmo + '% do ritmo da meta', porque: 'Para bater ' + brl(meta) + ' faltam ' + brl(Math.max(0, meta - vMes)) + ' em ' + duRest + ' dia(s) útil(eis): ' + brl(duRest ? Math.max(0, meta - vMes) / duRest : 0) + ' por dia.', fazer: 'Retome os orçamentos em aberto, começando pelos de maior valor.', botao: { texto: 'Abrir orçamentos em aberto', alvo: 'crc', fila: 'orcamentos_abertos' } })
    if (noshow > 15) acoes.push({ nivel: noshow > 20 ? 'alto' : 'medio', titulo: 'Faltas em ' + noshow + '% das consultas', porque: 'O saudável é até 15%. No período foram ' + tFa + ' faltas' + (tAt ? ', cerca de ' + brl(tFa * (tRec / Math.max(tAt, 1))) + ' de agenda que não virou receita' : '') + '.', fazer: 'Confirme todas as consultas na véspera e remarque quem faltou.', botao: { texto: 'Abrir confirmações', alvo: 'confirmacoes' } })
    if (orc.aberto > 0 && conv < 60) acoes.push({ nivel: conv < 45 ? 'alto' : 'medio', titulo: 'Conversão de orçamentos em ' + conv + '%', porque: orc.aberto + ' orçamento(s) do período seguem em aberto, somando ' + brl(orc.vAberto) + '.', fazer: 'Ligue ou mande mensagem para cada um nesta semana e ofereça a forma de pagamento que cabe no bolso.', botao: { texto: 'Abrir a fila de orçamentos', alvo: 'crc', fila: 'orcamentos_abertos' } })
    if (tRec && margem < 15) acoes.push({ nivel: margem < 5 ? 'alto' : 'medio', titulo: 'Sobra de ' + margem + '% da receita', porque: 'Depois de pagar todas as despesas' + (tDiv ? ' e as parcelas de empréstimo' : '') + ', sobram ' + brl(sobra) + ' no período. O saudável é a partir de 15%.', fazer: 'Revise as 3 maiores despesas (aba Financeiro) e veja o que dá para renegociar.', botao: { texto: 'Ver contas a pagar', alvo: 'financeiro', sub: 'contaspagar' } })
    if (seg.em_risco > 0) acoes.push({ nivel: 'medio', titulo: seg.em_risco + ' pacientes sem voltar há mais de 6 meses', porque: 'Eles já foram atendidos e pagaram ' + brl(vRisco) + ' nos últimos 2 anos. Quanto mais tempo passa, mais difícil é trazer de volta.', fazer: 'Convide para uma revisão ou limpeza.', botao: { texto: 'Abrir pacientes inativos no CRC', alvo: 'crc', inativos: true } })
    if (!meta) acoes.push({ nivel: 'baixo', titulo: 'Sem meta de vendas para este mês', porque: 'Sem meta não dá para medir o ritmo nem saber se o mês vai fechar bem.', fazer: 'Cadastre a meta de vendas da clínica.', botao: { texto: 'Cadastrar meta', alvo: 'metas' } })

    // ── placar de hoje (vem do OKR do painel da Klinik) ────────────────────
    function proxUtil(d) { var x = new Date(d + 'T12:00:00Z'); do { x.setUTCDate(x.getUTCDate() + 1) } while (x.getUTCDay() === 0 || x.getUTCDay() === 6); return x.toISOString().slice(0, 10) }
    var amanha = proxUtil(hoje)
    var agHoje = (await rows(client, "SELECT COUNT(*) n, SUM(CASE WHEN status IN " + ATENDIDO + " THEN 1 ELSE 0 END) at, SUM(CASE WHEN status IN " + FALTOU + " THEN 1 ELSE 0 END) fa FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10)=? AND COALESCE(status,'') NOT IN ('cancelado','desmarcado')", [cid, hoje]))[0] || {}
    var agAm = (await rows(client, "SELECT COUNT(*) n, SUM(CASE WHEN status='confirmado' THEN 1 ELSE 0 END) c FROM agendamentos WHERE clinica_id=? AND substr(data_hora,1,10)=? AND COALESCE(status,'') NOT IN ('cancelado','desmarcado')", [cid, amanha]))[0] || {}
    var vHoje = (await rows(client, "SELECT COALESCE(SUM(valor_total),0) v, COUNT(*) n FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,updated_at),1,10)=?", [cid, hoje]))[0] || {}
    var grandes = (await rows(client, "SELECT COUNT(*) n, COALESCE(SUM(valor_total),0) v FROM orcamentos WHERE clinica_id=? AND COALESCE(status,'aberto') NOT IN ('aprovado','reprovado','cancelado') AND valor_total>=2000 AND substr(COALESCE(data_criacao,created_at),1,10)>=?", [cid, new Date(Date.parse(hoje + 'T12:00:00Z') - 60 * 864e5).toISOString().slice(0, 10)]))[0] || {}
    var metaAgR = await rows(client, "SELECT valor FROM metas_config WHERE clinica_id=? AND tipo='agendamentos' AND COALESCE(analise,'clinica')='clinica' AND data_inicio<=? AND data_fim>=? ORDER BY id DESC LIMIT 1", [cid, hoje, hoje])
    var metaAgDia = metaAgR[0] && duTot ? Math.round(Number(metaAgR[0].valor) / duTot) : null
    var dHoje = new Date(hoje + 'T12:00:00Z').getUTCDay(), hojeUtil = dHoje > 0 && dHoje < 6
    var placar = {
        hoje: hoje, hoje_util: hojeUtil, amanha: amanha,
        vendas_hoje: r2(vHoje.v), aprovados_hoje: Number(vHoje.n) || 0,
        meta_hoje: meta ? r2(Math.max(0, meta - vMes + (Number(vHoje.v) || 0)) / Math.max(1, duRest + (hojeUtil ? 1 : 0))) : null,
        agenda_hoje: { marcados: Number(agHoje.n) || 0, atendidos: Number(agHoje.at) || 0, faltas: Number(agHoje.fa) || 0 },
        agenda_amanha: { marcados: Number(agAm.n) || 0, confirmados: Number(agAm.c) || 0, meta: metaAgDia },
        grandes_abertos: { n: Number(grandes.n) || 0, valor: r2(grandes.v) }
    }

    // ── jornada do paciente no mês (vem da aba Jornada do painel da Klinik) ──
    async function jornada(ym, ateDia) {
        var a = ym + '-01', b = ym === mesAtual ? hoje : fimMes(ym)
        if (ateDia) b = [b, ym + '-' + ateDia].sort()[0]
        var a11 = addMes(ym, -11) + '-01', a6 = addMes(ym, -5) + '-01'
        var leads = (await rows(client, "SELECT COUNT(*) n FROM crm_leads WHERE clinica_id=? AND substr(criado_em,1,10) BETWEEN ? AND ?", [cid, a, b]))[0] || {}
        var prim = await rows(client, "SELECT DISTINCT paciente_id id FROM agendamentos x WHERE clinica_id=? AND status IN " + ATENDIDO + " AND substr(data_hora,1,10) BETWEEN ? AND ? AND paciente_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agendamentos y WHERE y.clinica_id=x.clinica_id AND y.paciente_id=x.paciente_id AND y.status IN " + ATENDIDO + " AND substr(y.data_hora,1,10) BETWEEN ? AND ?)", [cid, a, b, a11, addMes(ym, -1) + '-31'])
        var primIds = prim.map(function (x) { return x.id })
        var aprov = await rows(client, "SELECT paciente_id id, SUM(valor_total) v FROM orcamentos x WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,updated_at),1,10) BETWEEN ? AND ? AND paciente_id IS NOT NULL GROUP BY paciente_id", [cid, a, b])
        var antes = await rows(client, "SELECT DISTINCT paciente_id id FROM orcamentos WHERE clinica_id=? AND status='aprovado' AND substr(COALESCE(data_aprovacao,updated_at),1,10) < ? AND paciente_id IS NOT NULL", [cid, a])
        var jaAprovou = {}; antes.forEach(function (x) { jaAprovou[x.id] = 1 })
        var novos = aprov.filter(function (x) { return !jaAprovou[x.id] }), exp = aprov.filter(function (x) { return jaAprovou[x.id] })
        var vNovos = novos.reduce(function (s, x) { return s + (Number(x.v) || 0) }, 0), vExp = exp.reduce(function (s, x) { return s + (Number(x.v) || 0) }, 0)
        var aprovIds = {}; aprov.forEach(function (x) { aprovIds[x.id] = 1 })
        var primConv = primIds.filter(function (id) { return aprovIds[id] }).length
        var ret = (await rows(client, "SELECT COUNT(*) n, SUM(CASE WHEN EXISTS (SELECT 1 FROM agendamentos y WHERE y.clinica_id=z.c AND y.paciente_id=z.id AND y.status IN " + ATENDIDO + " AND substr(y.data_hora,1,10) BETWEEN ? AND ?) THEN 1 ELSE 0 END) v FROM (SELECT DISTINCT clinica_id c, paciente_id id FROM agendamentos WHERE clinica_id=? AND status IN " + ATENDIDO + " AND substr(data_hora,1,10) BETWEEN ? AND ? AND paciente_id IS NOT NULL) z", [a6, b, cid, addMes(ym, -12) + '-01', fimMes(addMes(ym, -7))]))[0] || {}
        return {
            mes: ym, parcial: ym === mesAtual,
            leads: Number(leads.n) || 0,
            primeiras: primIds.length,
            lead_consulta: Number(leads.n) ? pct(primIds.length, Number(leads.n)) : null,
            novos_clientes: novos.length, conversao: pct(primConv, primIds.length),
            ticket: novos.length ? r2(vNovos / novos.length) : 0, vendas_novos: r2(vNovos),
            expansao: r2(vExp), expansao_n: exp.length,
            retorno: pct(Number(ret.v) || 0, Number(ret.n) || 0), retorno_base: Number(ret.n) || 0
        }
    }
    var jorn = { atual: await jornada(mesAtual), anterior: await jornada(addMes(mesAtual, -1), hoje.slice(8, 10)), ate_dia: +hoje.slice(8, 10) }

    return {
        periodo: { de: de, ate: ate, meses: meses, rotulo: meses === 1 ? 'Mês passado' : 'Últimos ' + meses + ' meses fechados' },
        mes_atual: { mes: mesAtual, meta: meta, vendas: r2(vMes), esperado: r2(esperado), ritmo: ritmo, projecao: projecao, dias_uteis: duTot, dias_passados: duPass, dias_restantes: duRest, falta: r2(Math.max(0, meta - vMes)), por_dia: r2(duRest ? Math.max(0, meta - vMes) / duRest : 0), receita: r2(rec[mesAtual] || 0) },
        resumo: { receita: r2(tRec), despesas: r2(tDesp), despesas_operacao: r2(tDespOp), divida: r2(tDiv), resultado_operacional: r2(resOp), sobra: r2(sobra), margem: margem, margem_operacional: margemOp, vendas: r2(tVend), vendas_media: r2(tVend / meses), ticket: r2(tVend / Math.max(1, soma(vendasN))), conversao: conv, orcamentos: orc, atendimentos: tAt, faltas: tFa, noshow: noshow },
        saude: { nota: saude, partes: { sobra: sMargem, conversao: sConv, meta: sMeta, comparecimento: sFaltas }, rotulo: saude >= 75 ? 'Bom' : saude >= 50 ? 'Atenção' : 'Crítico' },
        acoes: acoes,
        placar: placar,
        jornada: jorn,
        serie: lista.concat([mesAtual]).map(function (m) { return { mes: m, receita: r2(rec[m] || 0), despesa: r2(desp[m] || 0), divida: r2(divida[m] || 0), vendas: r2(vendas[m] || 0), atendidos: atend[m] || 0, faltas: faltas[m] || 0, novos: novosMes[m] || 0, parcial: m === mesAtual } }),
        categorias: Object.keys(cats).map(function (k) { return { nome: k, valor: r2(cats[k]), pct: pct(cats[k], tDesp) } }).sort(function (a, b) { return b.valor - a.valor }).slice(0, 12),
        dentistas: dentistas, semana: semana,
        pacientes: { segmentos: seg, valor_em_risco: r2(vRisco), total: rfvR.length },
        proximos: proximos, equilibrio: equilibrio
    }
}
function brl(v) { return 'R$ ' + Math.round(Number(v) || 0).toLocaleString('pt-BR') }

// ── Caixa Real (só o usuário que importou) ───────────────────────────────
async function garantirTabela(client) {
    await client.execute("CREATE TABLE IF NOT EXISTS caixa_real (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, dados TEXT NOT NULL, atualizado_em TEXT DEFAULT (datetime('now')), UNIQUE(clinica_id))")
}

async function handle(route, ctx) {
    var client = ctx.client, cid = ctx.clinica_id, auth = ctx.auth, res = ctx.res, req = ctx.req
    if (route === 'painel-dono') {
        var d = await painel(client, cid, ctx.q.meses)
        await garantirTabela(client)
        var cx = (await client.execute({ sql: "SELECT usuario_id, atualizado_em FROM caixa_real WHERE clinica_id=?", args: [cid] })).rows[0]
        d.caixa_real = cx ? { meu: Number(cx.usuario_id) === Number(auth.usuario_id), atualizado_em: Number(cx.usuario_id) === Number(auth.usuario_id) ? cx.atualizado_em : null } : { meu: false, pode_importar: auth.perfil === 'admin' }
        res.status(200).json({ success: true, data: d })
        return true
    }
    if (route === 'caixa-real') {
        await garantirTabela(client)
        var row = (await client.execute({ sql: "SELECT usuario_id, dados, atualizado_em FROM caixa_real WHERE clinica_id=?", args: [cid] })).rows[0]
        if (req.method === 'POST') {
            if (auth.perfil !== 'admin') { res.status(403).json({ success: false, error: 'Só o dono da clínica pode importar o Caixa Real' }); return true }
            if (row && Number(row.usuario_id) !== Number(auth.usuario_id)) { res.status(403).json({ success: false, error: 'O Caixa Real desta clínica pertence a outro usuário' }); return true }
            var b = req.body || {}, txt = typeof b.dados === 'string' ? b.dados : JSON.stringify(b.dados || null)
            if (!txt || txt.length > 2000000) { res.status(400).json({ success: false, error: 'Arquivo vazio ou grande demais' }); return true }
            var j; try { j = JSON.parse(txt) } catch (e) { res.status(400).json({ success: false, error: 'O arquivo não é um JSON válido' }); return true }
            if (!j || typeof j !== 'object' || !j.by_month) { res.status(400).json({ success: false, error: 'Este não parece o caixa_real.json do dashboard (falta by_month)' }); return true }
            await client.execute({ sql: "INSERT INTO caixa_real(clinica_id, usuario_id, dados, atualizado_em) VALUES(?,?,?,datetime('now')) ON CONFLICT(clinica_id) DO UPDATE SET dados=excluded.dados, atualizado_em=excluded.atualizado_em", args: [cid, auth.usuario_id, txt] })
            res.status(200).json({ success: true })
            return true
        }
        if (!row || Number(row.usuario_id) !== Number(auth.usuario_id)) { res.status(403).json({ success: false, error: 'Sem acesso ao Caixa Real' }); return true }
        res.status(200).json({ success: true, data: JSON.parse(row.dados), atualizado_em: row.atualizado_em })
        return true
    }
    return false
}

module.exports = { handle: handle, painel: painel }
