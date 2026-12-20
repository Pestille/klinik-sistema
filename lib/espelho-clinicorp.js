// lib/espelho-clinicorp.js — Espelho do Clinicorp no Klinov (via API pública).
//
// O Clinicorp segue sendo o sistema em uso na clínica; aqui o Klinov copia o que
// a API entrega: agenda, orçamentos (com procedimentos) e parcelas/pagamentos.
// Regra combinada com o Rafael (04/12/2026): VALE O CLINICORP — registro que veio
// de lá é atualizado quando muda lá; registro criado só no Klinov nunca é tocado
// (só mexemos em linhas presentes em clinicorp_import_map).
//
// Idempotente: a chave é clinicorp_import_map (entidade, origem → destino), a mesma
// usada pela rota sync-clinicorp. Origens:
//   paciente = PatientId · profissional = PersonId · agendamento = id
//   orcamento = TreatmentId · orcamento_item = TreatmentId:Sequence:n · parcela = id
//
// A API NÃO entrega: lista de pacientes, anamnese, evoluções, odontograma,
// documentos/arquivos, contas a pagar, comissões e estoque.

var HOST = 'https://api.clinicorp.com/rest/v1/'

// Tabelas de preço do assinante (PriceListId → nome usado no Klinov)
var TABELAS = {
    '6741999532113921': 'PARTICULAR', '6294289044733953': 'PARTICULAR', '5464401335156736': 'PARTICULAR2',
    '5047753931882496': 'SULAMÉRICA', '4974440584970240': 'VIVENTERIS', '5283995936227328': 'Particular',
    '5308778042884097': 'CARE PLUS', '5723780961796096': 'Particular', '4960832465928192': 'Lista Ortodontia',
    '4668455921975296': 'PREVIDENT'
}
var STATUS_AGENDA = { CONFIRMED: 'confirmado', ARRIVED: 'em_espera', CALL: 'em_espera', IN_SESSION: 'em_atendimento', CHECKOUT: 'atendido', MISSED: 'faltou', LATE: 'agendado', PENDING_MATERIAL: 'agendado' }
var STATUS_ORC = { OPEN: 'aberto', FOLLOWUP: 'aberto', APPROVED: 'aprovado', REJECTED: 'reprovado', REJECTED_OPPORTUNITY: 'reprovado' }

function configurado() { return !!(process.env.CLINICORP_USUARIO && process.env.CLINICORP_TOKEN) }

async function buscar(endpoint, params) {
    var q = Object.assign({ subscriber_id: process.env.CLINICORP_SUB || process.env.CLINICORP_USUARIO || '' }, params || {})
    var qs = Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]) }).join('&')
    var r = await fetch(HOST + endpoint + '?' + qs, {
        headers: { Authorization: 'Basic ' + Buffer.from(process.env.CLINICORP_USUARIO + ':' + process.env.CLINICORP_TOKEN).toString('base64') },
        signal: AbortSignal.timeout(45000)
    })
    if (r.status !== 200) throw new Error('Clinicorp ' + endpoint + ' respondeu ' + r.status)
    return r.json()
}

// ── datas ────────────────────────────────────────────────────────────────────
function p2(n) { return (n < 10 ? '0' : '') + n }
function atomica(n) { var s = String(n || ''); return /^\d{8}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) : null }
// Instante ISO (UTC) → horário de Campo Grande (UTC-4, sem horário de verão)
function local(iso) {
    if (!iso) return null
    var d = new Date(iso); if (isNaN(d)) return null
    d = new Date(d.getTime() - 4 * 3600 * 1000)
    return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds())
}
function dia(iso) { var l = local(iso); return l ? l.slice(0, 10) : null }
function hoje() { return local(new Date().toISOString()).slice(0, 10) }
function agora() { return local(new Date().toISOString()) }
function minutos(a, b) {
    var x = /^(\d\d):(\d\d)/.exec(a || ''), y = /^(\d\d):(\d\d)/.exec(b || '')
    if (!x || !y) return 30
    var m = (Number(y[1]) * 60 + Number(y[2])) - (Number(x[1]) * 60 + Number(x[2]))
    return m > 0 ? m : 30
}
// "9:00" → "09:00"
function hora(t) { var m = /^(\d{1,2}):(\d\d)/.exec(String(t || '')); return m ? (m[1].length < 2 ? '0' : '') + m[1] + ':' + m[2] : null }
function fone(t) { var d = String(t || '').replace(/\D/g, ''); if (d.length >= 12 && d.slice(0, 2) === '55') d = d.slice(2); return d || null }
function txt(v) { v = (v == null ? '' : String(v)).trim(); return v || null }
function num(v) { v = Number(v); return isFinite(v) ? Math.round(v * 100) / 100 : 0 }
function igual(a, b) {
    if (a == null) a = ''; if (b == null) b = ''
    if (typeof a === 'number' || typeof b === 'number') return Math.abs(Number(a) - Number(b)) < 0.005
    return String(a) === String(b)
}

// ── mapa de/para ─────────────────────────────────────────────────────────────
async function mapaDe(client, cid, entidade, origens) {
    var out = {}, lista = Object.keys(origens.reduce(function (o, k) { if (k != null && k !== '') o[String(k)] = 1; return o }, {}))
    for (var i = 0; i < lista.length; i += 400) {
        var f = lista.slice(i, i + 400)
        var r = await client.execute({ sql: "SELECT origem, destino FROM clinicorp_import_map WHERE clinica_id=? AND entidade=? AND origem IN (" + f.map(function () { return '?' }).join(',') + ")", args: [cid, entidade].concat(f) })
        for (var j = 0; j < r.rows.length; j++) out[r.rows[j].origem] = Number(r.rows[j].destino)
    }
    return out
}
function stMapa(cid, entidade, origem, destino) {
    return { sql: "INSERT OR REPLACE INTO clinicorp_import_map (entidade, origem, destino, clinica_id, importado_em) VALUES (?,?,?,?,?)", args: [entidade, String(origem), destino, cid, agora()] }
}
async function linhas(client, cid, tabela, colunas, ids) {
    var out = {}
    for (var i = 0; i < ids.length; i += 400) {
        var f = ids.slice(i, i + 400)
        var r = await client.execute({ sql: "SELECT id," + colunas.join(',') + " FROM " + tabela + " WHERE clinica_id=? AND id IN (" + f.map(function () { return '?' }).join(',') + ")", args: [cid].concat(f) })
        for (var j = 0; j < r.rows.length; j++) out[Number(r.rows[j].id)] = r.rows[j]
    }
    return out
}
// Tira do mapa (em memória) o que aponta para linha que não existe mais: volta a ser tratado como novo
function soVivos(mp, atual) { Object.keys(mp).forEach(function (k) { if (!atual[mp[k]]) delete mp[k] }) }
async function emLotes(client, sts) {
    var res = []
    for (var i = 0; i < sts.length; i += 80) res = res.concat(await client.batch(sts.slice(i, i + 80), 'write'))
    return res
}
// Insere `novos` ([{ origem, dados }]) e registra o mapa. Devolve { origem: id }.
async function inserir(client, cid, tabela, entidade, novos) {
    var out = {}
    if (!novos.length) return out
    var sts = novos.map(function (n) {
        var ks = Object.keys(n.dados)
        return { sql: "INSERT INTO " + tabela + " (" + ks.join(',') + ",clinica_id) VALUES (" + ks.map(function () { return '?' }).join(',') + ",?)", args: ks.map(function (k) { return n.dados[k] === undefined ? null : n.dados[k] }).concat([cid]) }
    })
    var res = await emLotes(client, sts)
    var mp = []
    for (var i = 0; i < novos.length; i++) { var id = Number(res[i].lastInsertRowid); out[String(novos[i].origem)] = id; mp.push(stMapa(cid, entidade, novos[i].origem, id)) }
    await emLotes(client, mp)
    return out
}
var NAO_APAGA = { profissional_id: 1, profissional_nome: 1, observacoes: 1, tipo: 1, dente: 1, faces: 1, guia: 1, procedimento_codigo: 1, procedimento_nome: 1, paciente_id: 1, hora_fim: 1 }
// Atualiza só o que mudou. `pares` = [{ id, dados }]; `atual` = linhas(). Devolve nº de linhas alteradas.
async function atualizar(client, cid, tabela, pares, atual, carimbo) {
    var sts = []
    pares.forEach(function (p) {
        var a = atual[p.id]; if (!a) return
        var ks = Object.keys(p.dados).filter(function (k) {
            // vazio na origem não apaga o que já está preenchido aqui (profissional, observação, dente...)
            if ((p.dados[k] == null || p.dados[k] === '') && NAO_APAGA[k] && a[k] != null && a[k] !== '') return false
            if (typeof a[k] === 'string' && typeof p.dados[k] === 'string' && a[k].trim() === p.dados[k].trim()) return false
            return !igual(a[k], p.dados[k])
        })
        if (!ks.length) return
        var set = ks.map(function (k) { return k + '=?' }), args = ks.map(function (k) { return p.dados[k] === undefined ? null : p.dados[k] })
        if (carimbo) { set.push(carimbo + '=?'); args.push(agora()) }
        sts.push({ sql: "UPDATE " + tabela + " SET " + set.join(',') + " WHERE id=? AND clinica_id=?", args: args.concat([p.id, cid]) })
    })
    await emLotes(client, sts)
    return sts.length
}

// ── contexto (profissionais) ─────────────────────────────────────────────────
async function contexto(client, cid) {
    var m = await client.execute({ sql: "SELECT m.origem, p.id, p.nome FROM clinicorp_import_map m JOIN profissionais p ON p.id=m.destino AND p.clinica_id=m.clinica_id WHERE m.clinica_id=? AND m.entidade='profissional'", args: [cid] })
    var prof = {}
    m.rows.forEach(function (r) { prof[r.origem] = { id: Number(r.id), nome: r.nome } })
    return { prof: prof }
}

// Garante que todo PatientId citado exista em pacientes (cria o mínimo: nome e contato).
// `pessoas` = { PatientId: { nome, telefone, email } }. Devolve { PatientId: paciente_id }.
async function garantirPacientes(client, cid, pessoas, resumo) {
    var ids = Object.keys(pessoas)
    var mp = await mapaDe(client, cid, 'paciente', ids)
    var faltam = ids.filter(function (i) { return mp[i] == null })
    if (!faltam.length) return mp
    // adota quem já existe pelo clinicorp_id (criado por sincronização antiga, fora do mapa)
    for (var i = 0; i < faltam.length; i += 400) {
        var f = faltam.slice(i, i + 400)
        var r = await client.execute({ sql: "SELECT id, clinicorp_id FROM pacientes WHERE clinica_id=? AND clinicorp_id IN (" + f.map(function () { return '?' }).join(',') + ")", args: [cid].concat(f) })
        var ad = []
        r.rows.forEach(function (x) { mp[String(x.clinicorp_id)] = Number(x.id); ad.push(stMapa(cid, 'paciente', x.clinicorp_id, Number(x.id))) })
        await emLotes(client, ad)
    }
    var novos = faltam.filter(function (i) { return mp[i] == null && txt(pessoas[i].nome) }).map(function (i) {
        var p = pessoas[i]
        return { origem: i, dados: { clinicorp_id: String(i), nome: txt(p.nome), telefone: fone(p.telefone), whatsapp: fone(p.telefone), email: txt(p.email), ativo: 1, criado_em: agora(), atualizado_em: agora(), sincronizado_em: agora() } }
    })
    var ins = await inserir(client, cid, 'pacientes', 'paciente', novos)
    Object.keys(ins).forEach(function (k) { mp[k] = ins[k] })
    resumo.pacientes_novos = (resumo.pacientes_novos || 0) + novos.length
    resumo.pacientes_novos_ids = (resumo.pacientes_novos_ids || []).concat(novos.map(function (n) { return n.origem }))
    return mp
}

// ── AGENDA ───────────────────────────────────────────────────────────────────
function statusAgenda(a, tipos) {
    if (a.Canceled || a.Deleted) return 'desmarcado'
    var t = tipos[String(a.StatusId)]
    if (t && STATUS_AGENDA[t]) return STATUS_AGENDA[t]
    return a.PatientConfirm ? 'confirmado' : 'agendado'
}
function diaAgenda(a) { return atomica(a.AtomicDate) || dia(a.date) }
// `tipos` = { StatusId: Type } (de appointment/status_list)
async function aplicarAgenda(client, cid, itens, tipos, ctx, resumo) {
    var ags = itens.filter(function (a) { return (a.ItemType || 'APPOINTMENT') === 'APPOINTMENT' && a.id && a.Patient_PersonId && diaAgenda(a) && hora(a.fromTime) })
    resumo.agenda_lidos = (resumo.agenda_lidos || 0) + ags.length
    var mp = await mapaDe(client, cid, 'agendamento', ags.map(function (a) { return a.id }))
    var pessoas = {}
    ags.forEach(function (a) { if (!(a.Deleted && mp[String(a.id)] == null)) pessoas[String(a.Patient_PersonId)] = { nome: a.PatientName, telefone: a.MobilePhone, email: a.Email } })
    var pac = await garantirPacientes(client, cid, pessoas, resumo)
    var cols = ['paciente_id', 'profissional_id', 'profissional_nome', 'data_hora', 'duracao_minutos', 'hora_fim', 'tipo', 'status', 'observacoes']
    var atual = await linhas(client, cid, 'agendamentos', cols, Object.keys(mp).map(function (k) { return mp[k] }))
    soVivos(mp, atual)
    var novos = [], pares = []
    ags.forEach(function (a) {
        var pr = ctx.prof[String(a.Dentist_PersonId)] || {}
        var d = {
            paciente_id: pac[String(a.Patient_PersonId)] || null, profissional_id: pr.id || null, profissional_nome: pr.nome || null,
            data_hora: diaAgenda(a) + ' ' + hora(a.fromTime), duracao_minutos: minutos(hora(a.fromTime), hora(a.toTime)), hora_fim: hora(a.toTime),
            tipo: txt(a.CategoryDescription), status: statusAgenda(a, tipos), observacoes: txt(a.Notes)
        }
        var id = mp[String(a.id)]
        if (id != null) { pares.push({ id: id, dados: d }); return }
        if (a.Deleted || !d.paciente_id) return
        novos.push({ origem: a.id, dados: Object.assign({ clinicorp_id: String(a.id), paciente_nome: txt(a.PatientName), paciente_telefone: fone(a.MobilePhone), primeira_consulta: a.FirstAppointment ? 1 : 0, criado_por_nome: txt(a.CreateUserName), criado_em: local(a.CreateDate) || agora(), atualizado_em: agora(), sincronizado_em: agora() }, d) })
    })
    await inserir(client, cid, 'agendamentos', 'agendamento', novos)
    resumo.agenda_novos = (resumo.agenda_novos || 0) + novos.length
    resumo.agenda_atualizados = (resumo.agenda_atualizados || 0) + await atualizar(client, cid, 'agendamentos', pares, atual, 'sincronizado_em')
}

// ── COMPROMISSOS E BLOQUEIOS DA AGENDA ───────────────────────────────────────
// Itens ASSIGN/EVENT do appointment/list (sem paciente) → agenda_bloqueios.
// `janela` = { de, ate } quando a lista cobre o período inteiro: aí o bloqueio
// espelhado que sumiu do Clinicorp nesse período é apagado aqui também.
async function aplicarBloqueios(client, cid, itens, ctx, resumo, janela) {
    var bl = itens.filter(function (a) { return (a.ItemType === 'ASSIGN' || a.ItemType === 'EVENT') && a.id && diaAgenda(a) && !a.Deleted && !a.Canceled })
    // compromisso repetido usa o mesmo id em vários dias: a chave é id + dia
    function ch(a) { return a.id + ':' + diaAgenda(a) }
    var mp = await mapaDe(client, cid, 'bloqueio', bl.map(ch))
    var cols = ['profissional_id', 'data', 'hora_inicio', 'hora_fim', 'titulo', 'observacao']
    var atual = await linhas(client, cid, 'agenda_bloqueios', cols, Object.keys(mp).map(function (k) { return mp[k] }))
    soVivos(mp, atual)
    var novos = [], pares = [], vistos = {}
    bl.forEach(function (a) {
        var pr = ctx.prof[String(a.Dentist_PersonId || (a.ScheduleToType === 'PROFESSIONAL' ? a.ScheduleToId : ''))] || {}
        var dia0 = !!a.AllDay || !hora(a.fromTime)
        var d = { profissional_id: pr.id || null, data: diaAgenda(a), hora_inicio: dia0 ? '00:00' : hora(a.fromTime), hora_fim: dia0 ? '23:59' : (hora(a.toTime) || hora(a.fromTime)), titulo: txt(a.Name) || 'Compromisso', observacao: txt(a.Notes) }
        if (vistos[ch(a)]) return
        vistos[ch(a)] = 1
        var id = mp[ch(a)]
        if (id != null) pares.push({ id: id, dados: d })
        else novos.push({ origem: ch(a), dados: Object.assign({ bloqueia: 1, criado_por_nome: 'Clinicorp', criado_em: local(a.z_Inserted_Date) || agora() }, d) })
    })
    await inserir(client, cid, 'agenda_bloqueios', 'bloqueio', novos)
    resumo.bloqueios_novos = (resumo.bloqueios_novos || 0) + novos.length
    resumo.bloqueios_atualizados = (resumo.bloqueios_atualizados || 0) + await atualizar(client, cid, 'agenda_bloqueios', pares, atual, null)
    if (janela && janela.de && janela.ate) {
        var r = await client.execute({ sql: "SELECT m.origem, b.id FROM clinicorp_import_map m JOIN agenda_bloqueios b ON b.id=m.destino AND b.clinica_id=m.clinica_id WHERE m.clinica_id=? AND m.entidade='bloqueio' AND b.data BETWEEN ? AND ?", args: [cid, janela.de, janela.ate] })
        var fora = r.rows.filter(function (x) { return !vistos[String(x.origem)] }), sts = []
        fora.forEach(function (x) {
            sts.push({ sql: "DELETE FROM agenda_bloqueios WHERE id=? AND clinica_id=?", args: [Number(x.id), cid] })
            sts.push({ sql: "DELETE FROM clinicorp_import_map WHERE clinica_id=? AND entidade='bloqueio' AND origem=?", args: [cid, String(x.origem)] })
        })
        await emLotes(client, sts)
        resumo.bloqueios_removidos = (resumo.bloqueios_removidos || 0) + fora.length
    }
}

// ── ORÇAMENTOS + ITENS ───────────────────────────────────────────────────────
function chavesItens(o) {
    var vistos = {}
    return (o.ProcedureList || []).map(function (i) { var s = String(i.Sequence == null ? 0 : i.Sequence); var n = vistos[s] || 0; vistos[s] = n + 1; return o.TreatmentId + ':' + s + ':' + n })
}
function dadosItem(i, ctx, ordem) {
    var pr = ctx.prof[String(i.Dentist_PersonId)] || {}, plano = i.BillType === 'CLAIM'
    return {
        procedimento_codigo: txt(i.Procedure_CharacteristicId), procedimento_nome: txt(i.OperationDescription) || 'Procedimento', dente: txt(i.Tooth), faces: txt(i.Surface),
        profissional_id: pr.id || null, profissional_nome: pr.nome || txt(i.DentistName),
        valor_unitario: plano ? 0 : num(i.FinalAmount != null ? i.FinalAmount : i.Amount), valor_plano: plano ? num(i.Amount) : 0,
        executado: i.Executed ? 1 : 0, data_execucao: i.Executed ? (dia(i.ExecutedDate) || null) : null, guia: txt(i.ClaimNumber), ordem: ordem
    }
}
async function aplicarOrcamentos(client, cid, orcs, ctx, resumo) {
    // um registro por tratamento (se vier repetido, fica o de alteração mais recente)
    var porT = {}
    orcs.forEach(function (o) { if (!o.TreatmentId || !o.PatientId) return; var k = String(o.TreatmentId); if (!porT[k] || String(o.LastChange_Date || '') > String(porT[k].LastChange_Date || '')) porT[k] = o })
    var lista = Object.keys(porT).map(function (k) { return porT[k] })
    resumo.orc_lidos = (resumo.orc_lidos || 0) + lista.length
    var mp = await mapaDe(client, cid, 'orcamento', lista.map(function (o) { return o.TreatmentId }))
    // A sincronização do follow-up (lib/followup/clinicorp.js) grava orçamentos pelo
    // clinicorp_id, sem passar pelo mapa: quem ainda não está no mapa mas já existe
    // por esse id é adotado, para não nascer uma segunda cópia.
    var soltos = lista.filter(function (o) { return mp[String(o.TreatmentId)] == null })
    if (soltos.length) {
        var cand = {}; soltos.forEach(function (o) { cand[String(o.TreatmentId)] = String(o.TreatmentId); cand[String(o.id)] = String(o.TreatmentId) })
        var cks = Object.keys(cand), adotaO = []
        for (var c = 0; c < cks.length; c += 400) {
            var fc = cks.slice(c, c + 400)
            var rc = await client.execute({ sql: "SELECT id, clinicorp_id FROM orcamentos WHERE clinica_id=? AND clinicorp_id IN (" + fc.map(function () { return '?' }).join(',') + ") ORDER BY id DESC", args: [cid].concat(fc) })
            rc.rows.forEach(function (x) { var t = cand[String(x.clinicorp_id)]; if (t) mp[t] = Number(x.id) })
        }
        soltos.forEach(function (o) { var t = String(o.TreatmentId); if (mp[t] != null) adotaO.push(stMapa(cid, 'orcamento', t, mp[t])) })
        await emLotes(client, adotaO)
        resumo.orc_adotados = (resumo.orc_adotados || 0) + adotaO.length
    }
    var pessoas = {}
    lista.forEach(function (o) { pessoas[String(o.PatientId)] = { nome: o.PatientName, telefone: o.PatientMobilePhone } })
    var pac = await garantirPacientes(client, cid, pessoas, resumo)
    var atual = await linhas(client, cid, 'orcamentos', ['status', 'data_aprovacao', 'valor_total', 'profissional_id', 'profissional_nome', 'desconto'], Object.keys(mp).map(function (k) { return mp[k] }))
    soVivos(mp, atual)
    var novos = [], pares = []
    lista.forEach(function (o) {
        var pr = ctx.prof[String(o.ProfessionalId)] || {}, its = o.ProcedureList || []
        // Total do paciente: sem item de convênio vale o total do Clinicorp (já com o
        // desconto negociado); com convênio, soma só a parte particular.
        var temPlano = its.some(function (i) { return i.BillType === 'CLAIM' })
        var total = (!temPlano && o.Amount != null) ? num(o.Amount) : num(its.filter(function (i) { return i.BillType !== 'CLAIM' }).reduce(function (s, i) { return s + Number(i.FinalAmount != null ? i.FinalAmount : i.Amount || 0) }, 0))
        var st = STATUS_ORC[o.Status] || 'aberto'
        var d = { status: st, data_aprovacao: st === 'aprovado' ? (local(o.ApprovedDate) || local(o.Date)) : null, valor_total: total, profissional_id: pr.id || null, profissional_nome: pr.nome || txt(o.ProfessionalName) }
        var id = mp[String(o.TreatmentId)]
        if (id != null) {
            // aprovado nos dois lados: mantém a data de aprovação que já está gravada
            if (atual[id] && st === 'aprovado' && atual[id].status === 'aprovado' && atual[id].data_aprovacao) delete d.data_aprovacao
            // "cancelado" só existe no Klinov: foi decisão tomada aqui, não é desfeita pelo espelho
            if (atual[id] && atual[id].status === 'cancelado') { delete d.status; delete d.data_aprovacao }
            // orçamento com desconto lançado: o total daqui já considera o desconto
            if (atual[id] && Number(atual[id].desconto) > 0) delete d.valor_total
            pares.push({ id: id, dados: d }); return
        }
        if (!pac[String(o.PatientId)]) return
        var tab = null
        for (var x = 0; x < its.length && !tab; x++) tab = TABELAS[String(its[x].PriceListId)] || null
        if (!tab && its.length && its.every(function (i) { return i.BillType !== 'CLAIM' })) tab = 'PARTICULAR'
        var criado = local(o.CreateDate) || agora()
        novos.push({ origem: o.TreatmentId, dados: Object.assign({ paciente_id: pac[String(o.PatientId)], data_criacao: criado, created_at: criado, updated_at: agora(), observacoes: txt(o.Notes), tabela_preco: tab, tipo_pagamento: 'valor_total', parcelas: 1, desconto: 0, entrada_valor: 0, clinicorp_id: String(o.id) }, d) })
    })
    var ins = await inserir(client, cid, 'orcamentos', 'orcamento', novos)
    Object.keys(ins).forEach(function (k) { mp[k] = ins[k] })
    resumo.orc_novos = (resumo.orc_novos || 0) + novos.length
    resumo.orc_atualizados = (resumo.orc_atualizados || 0) + await atualizar(client, cid, 'orcamentos', pares, atual, 'updated_at')

    // itens
    var todos = []
    lista.forEach(function (o) {
        var oid = mp[String(o.TreatmentId)]; if (oid == null) return
        var ch = chavesItens(o)
        ;(o.ProcedureList || []).forEach(function (i, n) { todos.push({ chave: ch[n], orcamento_id: oid, criado: local(i.CreateDate || o.CreateDate) || agora(), dados: dadosItem(i, ctx, n) }) })
    })
    var mi = await mapaDe(client, cid, 'orcamento_item', todos.map(function (t) { return t.chave }))
    var colsI = ['procedimento_codigo', 'procedimento_nome', 'dente', 'faces', 'profissional_id', 'profissional_nome', 'valor_unitario', 'valor_plano', 'executado', 'data_execucao', 'guia']
    // item apagado por fora (ex.: regravação antiga do follow-up) volta a ser tratado como sem mapa
    soVivos(mi, await linhas(client, cid, 'orcamento_itens', ['orcamento_id'], Object.keys(mi).map(function (k) { return mi[k] })))
    // Orçamento que já existia mas tem item sem mapa (importações antigas gravaram
    // itens sem registrar a chave): adota o item existente em vez de duplicar.
    var recem = {}; Object.keys(ins).forEach(function (k) { recem[ins[k]] = 1 })
    var orfaos = todos.filter(function (t) { return mi[t.chave] == null && !recem[t.orcamento_id] }), livres = {}
    if (orfaos.length) {
        var usados = {}; Object.keys(mi).forEach(function (k) { usados[mi[k]] = 1 })
        var oids = Object.keys(orfaos.reduce(function (o, t) { o[t.orcamento_id] = 1; return o }, {})).map(Number)
        for (var q = 0; q < oids.length; q += 400) {
            var fq = oids.slice(q, q + 400)
            var rq = await client.execute({ sql: "SELECT id, orcamento_id, procedimento_codigo, procedimento_nome, dente FROM orcamento_itens WHERE clinica_id=? AND orcamento_id IN (" + fq.map(function () { return '?' }).join(',') + ") ORDER BY id", args: [cid].concat(fq) })
            rq.rows.forEach(function (x) { if (!usados[Number(x.id)]) (livres[Number(x.orcamento_id)] = livres[Number(x.orcamento_id)] || []).push(x) })
        }
        var adota = []
        orfaos.forEach(function (t) {
            var l = livres[t.orcamento_id] || []
            for (var z = 0; z < l.length; z++) {
                if (l[z]._usado) continue
                var mesmoDente = String(l[z].dente || '') === String(t.dados.dente || '')
                // item gravado pelo follow-up não tem código: casa pelo nome do procedimento
                var casa = l[z].procedimento_codigo ? (String(l[z].procedimento_codigo) === String(t.dados.procedimento_codigo || '') && mesmoDente)
                    : (String(l[z].procedimento_nome || '').trim().toLowerCase() === String(t.dados.procedimento_nome || '').trim().toLowerCase() && (mesmoDente || !l[z].dente))
                if (!casa) continue
                l[z]._usado = 1; mi[t.chave] = Number(l[z].id); adota.push(stMapa(cid, 'orcamento_item', t.chave, Number(l[z].id))); break
            }
        })
        await emLotes(client, adota)
        resumo.itens_adotados = (resumo.itens_adotados || 0) + adota.length
    }
    var atualI = await linhas(client, cid, 'orcamento_itens', colsI, Object.keys(mi).map(function (k) { return mi[k] }))
    var novosI = [], paresI = []
    todos.forEach(function (t) {
        var id = mi[t.chave]
        if (id != null) {
            var d = Object.assign({}, t.dados); delete d.ordem
            // execução registrada no Klinov com data não é apagada por falta de data na origem
            if (d.executado && !d.data_execucao) delete d.data_execucao
            // mesmo dia gravado em outro formato ("2025-02-01 04:00:00") não é mudança
            if (d.data_execucao && atualI[id] && String(atualI[id].data_execucao || '').slice(0, 10) === d.data_execucao) delete d.data_execucao
            paresI.push({ id: id, dados: d })
        } else {
            // orçamento antigo que ainda tem item sem identificação: não arrisca duplicar
            if (!recem[t.orcamento_id] && (livres[t.orcamento_id] || []).some(function (x) { return !x._usado })) { resumo.itens_em_duvida = (resumo.itens_em_duvida || 0) + 1; return }
            novosI.push({ origem: t.chave, dados: Object.assign({ orcamento_id: t.orcamento_id, quantidade: 1, excluido: 0, created_at: t.criado }, t.dados) })
        }
    })
    await inserir(client, cid, 'orcamento_itens', 'orcamento_item', novosI)
    resumo.itens_novos = (resumo.itens_novos || 0) + novosI.length
    resumo.itens_atualizados = (resumo.itens_atualizados || 0) + await atualizar(client, cid, 'orcamento_itens', paresI, atualI, null)
}

// ── PARCELAS / PAGAMENTOS ────────────────────────────────────────────────────
function forma(p) {
    var f = String(p.PaymentForm || '').toLowerCase(), t = String(p.Type || '')
    if (/boleto/.test(f) || /BOLETO/.test(t)) return 'boleto'
    if (/cr[eé]dito/.test(f) || /CREDIT_CARD/.test(t)) return 'credito'
    if (/d[eé]bito/.test(f) || /DEBIT_CARD/.test(t)) return 'debito'
    if (/pix/.test(f) || /PIX/.test(t)) return 'pix'
    // No Clinicorp da Klinik, a forma 4813031090683904 é "Transferência" (é a que gera "Confirmação Transferência");
    // o tipo vem como OTHER, igual ao dinheiro, então sem esta checagem a transferência virava "dinheiro".
    if (/transf/.test(f) || String(p.PaymentForm_CharacteristicId || '') === '4813031090683904') return 'transferencia'
    return 'dinheiro'
}
async function aplicarPagamentos(client, cid, pags, resumo) {
    var porId = {}
    pags.forEach(function (p) { if (p.id && (p.PersonType || 'PATIENT') === 'PATIENT' && p.PatientId && p.TreatmentId) porId[String(p.id)] = p })
    var lista = Object.keys(porId).map(function (k) { return porId[k] })
    resumo.parcelas_lidas = (resumo.parcelas_lidas || 0) + lista.length
    var mp = await mapaDe(client, cid, 'parcela', lista.map(function (p) { return p.id }))
    var mo = await mapaDe(client, cid, 'orcamento', lista.map(function (p) { return p.TreatmentId }))
    var pessoas = {}
    lista.forEach(function (p) { if (mp[String(p.id)] == null && mo[String(p.TreatmentId)] != null) pessoas[String(p.PatientId)] = { nome: p.PatientName, telefone: p.PayerPhone, email: p.PayerEmail } })
    var pac = await garantirPacientes(client, cid, pessoas, resumo)
    var cols = ['numero_parcela', 'total_parcelas', 'valor', 'data_vencimento', 'data_pagamento', 'forma_pagamento', 'status', 'valor_pago', 'acrescimo']
    var atual = await linhas(client, cid, 'parcelas_orcamento', cols, Object.keys(mp).map(function (k) { return mp[k] }))
    soVivos(mp, atual)
    var hj = hoje(), novos = [], pares = [], semOrc = 0
    lista.forEach(function (p) {
        var venc = atomica(p.DueDateAtomic) || dia(p.DueDate) || dia(p.PostDate)
        var pago = !!p.PaymentReceived && !p.Canceled
        // Juros de atraso pagos (boleto): no Clinicorp o Amount já vem com eles. No Klinov: valor = parcela, acréscimo = juros, valor pago = soma.
        var juros = pago ? Math.round((num(p.PaidInterestAmount) || 0) * 100) / 100 : 0
        var d = {
            numero_parcela: Number(p.InstallmentNumber) || 1, total_parcelas: Math.max(Number(p.InstallmentsCount) || 1, Number(p.InstallmentNumber) || 1), valor: Math.round((num(p.Amount) - juros) * 100) / 100, acrescimo: juros > 0 ? juros : null,
            data_vencimento: venc, data_pagamento: pago ? (atomica(p.ConfirmedDateAtomic) || atomica(p.ReceivedDateAtomic) || dia(p.PaymentDate) || venc) : null,
            forma_pagamento: forma(p), status: p.Canceled ? 'cancelado' : pago ? 'pago' : (venc && venc < hj ? 'vencido' : 'pendente'), valor_pago: pago ? num(p.Amount) : null
        }
        var id = mp[String(p.id)]
        if (id != null) { pares.push({ id: id, dados: d }); return }
        var oid = mo[String(p.TreatmentId)]
        if (oid == null || !pac[String(p.PatientId)]) { semOrc++; return }
        var criado = local(p.CheckOutDate || p.PostDate) || agora()
        novos.push({ origem: p.id, dados: Object.assign({ orcamento_id: oid, paciente_id: pac[String(p.PatientId)], tipo: 'parcela', observacoes: 'Importado do Clinicorp', created_at: criado, updated_at: agora() }, d) })
    })
    await inserir(client, cid, 'parcelas_orcamento', 'parcela', novos)
    resumo.parcelas_novas = (resumo.parcelas_novas || 0) + novos.length
    resumo.parcelas_sem_orcamento = (resumo.parcelas_sem_orcamento || 0) + semOrc
    resumo.parcelas_atualizadas = (resumo.parcelas_atualizadas || 0) + await atualizar(client, cid, 'parcelas_orcamento', pares, atual, 'updated_at')
}

// Completa CPF e nascimento dos pacientes recém-criados (1 consulta por paciente; limite por rodada)
async function completarPacientes(client, cid, clinicorpIds, limite, resumo) {
    var feitos = 0
    for (var i = 0; i < clinicorpIds.length && feitos < limite; i++) {
        try {
            var p = await buscar('patient/get', { PatientId: clinicorpIds[i] })
            if (!p || !p.PatientId) continue
            var cpf = String(p.OtherDocumentId || '').replace(/\D/g, '') || null
            var nasc = p.BirthDate ? String(p.BirthDate).slice(0, 10) : null
            await client.execute({ sql: "UPDATE pacientes SET cpf=COALESCE(cpf,?), data_nascimento=COALESCE(data_nascimento,?), email=COALESCE(email,?), telefone=COALESCE(telefone,?) WHERE clinica_id=? AND clinicorp_id=?", args: [cpf, /^\d{4}-\d\d-\d\d$/.test(nasc || '') ? nasc : null, txt(p.Email), fone(p.Phone), cid, String(clinicorpIds[i])] })
            feitos++
        } catch (e) { break }
    }
    resumo.pacientes_completados = (resumo.pacientes_completados || 0) + feitos
}

function mais(dias) { return local(new Date(Date.now() + dias * 86400000).toISOString()).slice(0, 10) }

// Rodada diária: 6 consultas à API (o limite do Clinicorp é de 500 por hora).
// Cada etapa é independente: se uma falhar, as outras seguem e o erro fica no registro.
// A janela olha para trás desde a última rodada que deu certo (mínimo 12 dias,
// máximo 31, que é o limite do estimates/list), então dias sem rodar não deixam buraco.
async function rodarDiario(client, cid) {
    var resumo = { inicio: agora(), erros: [] }
    var atras = 12
    try {
        var u = await client.execute({ sql: "SELECT executado_em FROM clinicorp_espelho_log WHERE clinica_id=? AND resumo_json NOT LIKE '%\"erros\":[\"%' ORDER BY id DESC LIMIT 1", args: [cid] })
        if (u.rows.length) { var dd = Math.ceil((Date.now() - 4 * 3600 * 1000 - new Date(String(u.rows[0].executado_em).replace(' ', 'T') + 'Z').getTime()) / 86400000); if (dd + 5 > atras) atras = Math.min(31, dd + 5) }
        else atras = 31
    } catch (e) { atras = 31 }
    resumo.dias_para_tras = atras
    async function etapa(nome, fn) { try { await fn() } catch (e) { resumo.erros.push(nome + ': ' + String(e && e.message || e).slice(0, 160)) } }
    var ctx = await contexto(client, cid)
    await etapa('agenda', async function () {
        var st = await buscar('appointment/status_list', {})
        var tipos = {}; ((st && st.list) || []).forEach(function (s) { tipos[String(s.id)] = s.Type })
        var de = mais(-atras), ate = mais(120)
        var ag = await buscar('appointment/list', { from: de, to: ate, includeAssigns: 'X', includeCanceled: 'X', includeDeleted: 'X' })
        if (!Array.isArray(ag)) throw new Error('resposta inesperada')
        await aplicarAgenda(client, cid, ag, tipos, ctx, resumo)
        await aplicarBloqueios(client, cid, ag, ctx, resumo, { de: de, ate: ate })
    })
    await etapa('orcamentos', async function () {
        var orc = await buscar('estimates/list', { from: mais(-atras), to: mais(0) })
        if (!Array.isArray(orc)) throw new Error('resposta inesperada')
        await aplicarOrcamentos(client, cid, orc, ctx, resumo)
    })
    await etapa('parcelas', async function () {
        // lançados no período + recebidos no período (boleto antigo pago agora)
        var p1 = await buscar('payment/list', { from: mais(-atras), to: mais(0), date_type: 'postDate' })
        var p2b = await buscar('payment/list', { from: mais(-atras), to: mais(0) })
        await aplicarPagamentos(client, cid, (Array.isArray(p1) ? p1 : []).concat(Array.isArray(p2b) ? p2b : []), resumo)
    })
    await etapa('pacientes', async function () { await completarPacientes(client, cid, resumo.pacientes_novos_ids || [], 25, resumo) })
    delete resumo.pacientes_novos_ids
    resumo.fim = agora()
    try { await client.execute({ sql: "INSERT INTO clinicorp_espelho_log (clinica_id, executado_em, resumo_json) VALUES (?,?,?)", args: [cid, resumo.fim, JSON.stringify(resumo)] }) } catch (e) {}
    return resumo
}

module.exports = { configurado: configurado, buscar: buscar, contexto: contexto, aplicarAgenda: aplicarAgenda, aplicarOrcamentos: aplicarOrcamentos, aplicarPagamentos: aplicarPagamentos, aplicarBloqueios: aplicarBloqueios, completarPacientes: completarPacientes, rodarDiario: rodarDiario }
