// lib/rotas/celular.js — Klinov no celular (dez/2026)
// Klinov — Campo Grande, MS
//
// Uma rota só, de leitura, para a tela /celular: a agenda do dia do dentista e as
// metas dele, em uma chamada. Pedido do Rafael (16/12/2026): no celular, por
// enquanto, só agenda e meta de cada dentista; o resto fica no computador.
//
// Quem vê o quê:
// - usuário ligado a um profissional (Configurações › Usuários › Profissional
//   vinculado) vê só a própria agenda e as próprias metas;
// - usuário sem vínculo (admin, recepção) escolhe o profissional, se o perfil dele
//   já vê a agenda no computador.
// As permissões são as mesmas do sistema: agenda.visualizar_classificacao para a
// agenda e metas.acessar para as metas. Toda query filtra clinica_id.

var rel = require('./relatorios')
var permissoes = require('../permissoes')

var DATA_RE = /^\d{4}-\d{2}-\d{2}$/
var STATUS = {
    agendado: 'Agendado', confirmado: 'Confirmado', em_espera: 'Em espera', em_atendimento: 'Em atendimento',
    atendido: 'Atendido', realizado: 'Atendido', atrasado: 'Atrasado', faltou: 'Faltou', desmarcado: 'Desmarcado',
    cancelado: 'Desmarcado', nao_confirmado: 'Não confirmado', solicitado: 'Aguardando aprovação'
}

function hojeCG() { return new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10) }
function addDias(ymd, n) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
function diaSemana(ymd) { return new Date(ymd + 'T12:00:00Z').getUTCDay() }

async function tentar(client, sql, args) {
    try { return (await client.execute({ sql: sql, args: args || [] })).rows }
    catch (e) { if (/no such (table|column)/i.test(e.message || '')) return []; throw e }
}

function hhmm(s) { var m = /(\d{2}):(\d{2})/.exec(String(s || '')); return m ? m[1] + ':' + m[2] : '' }
function fimPadrao(ini, dur) {
    var p = ini.split(':'), t = (+p[0]) * 60 + (+p[1]) + (Number(dur) || 30)
    return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
}

async function dados(client, auth, q) {
    var cid = auth.clinica_id
    var hoje = hojeCG()
    var data = DATA_RE.test(q.data || '') ? q.data : hoje

    var u = (await tentar(client, "SELECT id, nome, profissional_id FROM usuarios WHERE id=? AND clinica_id=?", [auth.usuario_id, cid]))[0] || {}
    var vinculado = Number(u.profissional_id) || null
    var podeAgenda = await permissoes.pode(client, auth, 'agenda.visualizar_classificacao')
    var podeMetas = await permissoes.pode(client, auth, 'metas.acessar')
    var podeEscolher = !vinculado && podeAgenda

    var profs = await tentar(client, "SELECT id, nome, especialidade, cor_agenda FROM profissionais WHERE clinica_id=? AND COALESCE(ativo,1)=1 ORDER BY nome", [cid])
    var profId = vinculado
    if (!profId && podeEscolher) {
        var pedido = parseInt(q.profissional_id, 10) || null
        profId = pedido && profs.some(function (p) { return Number(p.id) === pedido }) ? pedido : null
    }
    var prof = null
    if (profId) {
        prof = (await tentar(client, "SELECT id, nome, especialidade, cor_agenda FROM profissionais WHERE id=? AND clinica_id=?", [profId, cid]))[0] || null
        if (!prof) profId = null
    }

    var cli = (await tentar(client, "SELECT nome FROM clinicas WHERE id=?", [cid]))[0] || {}
    var inat = 30
    try { inat = Number((await require('../config').lerCfg(client, cid)).seguranca.inatividade_min) || 30 } catch (e) {}
    var out = {
        hoje: hoje, data: data, clinica: cli.nome || '', inatividade_min: inat,
        usuario: { nome: u.nome || auth.nome || '' },
        vinculado: !!vinculado, pode_escolher: podeEscolher, pode_agenda: podeAgenda, pode_metas: podeMetas,
        profissionais: podeEscolher ? profs.map(function (p) { return { id: p.id, nome: p.nome } }) : [],
        profissional: prof ? { id: prof.id, nome: prof.nome, especialidade: prof.especialidade || '', cor: prof.cor_agenda || '' } : null,
        semana: [], agenda: [], bloqueios: [], metas: []
    }
    if (!prof) return out

    // ── Agenda: o dia pedido + a contagem da semana (seg a dom) ─────────
    if (podeAgenda) {
        var seg = addDias(data, -((diaSemana(data) + 6) % 7)), dom = addDias(seg, 6)
        var cont = {}
        ;(await tentar(client, "SELECT substr(data_hora,1,10) d, COUNT(*) n FROM agendamentos WHERE clinica_id=? AND profissional_id=? AND substr(data_hora,1,10) BETWEEN ? AND ? AND COALESCE(status,'') NOT IN ('desmarcado','cancelado') GROUP BY substr(data_hora,1,10)", [cid, profId, seg, dom]))
            .forEach(function (x) { cont[x.d] = Number(x.n) || 0 })
        for (var i = 0; i < 7; i++) { var d = addDias(seg, i); out.semana.push({ data: d, n: cont[d] || 0 }) }

        var ags = await tentar(client,
            "SELECT a.id, a.data_hora, a.hora_fim, a.duracao_minutos, a.status, a.procedimento, a.tipo, a.primeira_consulta, a.observacoes, " +
            "COALESCE(p.nome, a.paciente_nome) paciente, c.nome categoria, c.cor cor, ca.nome cadeira " +
            "FROM agendamentos a " +
            "LEFT JOIN pacientes p ON p.id=a.paciente_id AND p.clinica_id=a.clinica_id " +
            "LEFT JOIN agenda_categorias c ON c.id=a.categoria_id AND c.clinica_id=a.clinica_id " +
            "LEFT JOIN cadeiras ca ON ca.id=a.cadeira_id AND ca.clinica_id=a.clinica_id " +
            "WHERE a.clinica_id=? AND a.profissional_id=? AND substr(a.data_hora,1,10)=? ORDER BY a.data_hora, a.id", [cid, profId, data])
        out.agenda = ags.map(function (a) {
            var ini = hhmm(String(a.data_hora).slice(11)) || '00:00'
            var st = String(a.status || 'agendado')
            return {
                id: a.id, ini: ini, fim: hhmm(a.hora_fim) || fimPadrao(ini, a.duracao_minutos),
                paciente: a.paciente || 'Paciente sem nome', procedimento: a.procedimento || a.tipo || '',
                categoria: a.categoria || '', cor: /^#[0-9A-Fa-f]{6}$/.test(a.cor || '') ? a.cor : '',
                cadeira: a.cadeira || '', status: st, status_rot: STATUS[st] || st,
                primeira: Number(a.primeira_consulta) === 1, obs: String(a.observacoes || '').slice(0, 280),
                inativo: /^(desmarcado|cancelado)$/.test(st)
            }
        })
        out.bloqueios = (await tentar(client, "SELECT id, hora_inicio, hora_fim, titulo, profissional_id FROM agenda_bloqueios WHERE clinica_id=? AND data=? AND (profissional_id IS NULL OR profissional_id=?) ORDER BY hora_inicio", [cid, data, profId]))
            .map(function (b) { return { id: b.id, ini: hhmm(b.hora_inicio), fim: hhmm(b.hora_fim), titulo: b.titulo || 'Bloqueio', clinica_toda: b.profissional_id == null } })
    }

    // ── Metas do profissional vigentes hoje ─────────────────────────────
    if (podeMetas) {
        var ms = await tentar(client, "SELECT * FROM metas_config WHERE clinica_id=? AND analise='profissional' AND referencia_id=? AND data_inicio<=? AND data_fim>=? ORDER BY data_fim, id", [cid, profId, hoje, hoje])
        for (var k = 0; k < ms.length; k++) {
            var m = ms[k], t = rel.TIPOS_META[m.tipo] || {}
            var v = await rel.alcancado(client, cid, m.tipo, m.data_inicio, m.data_fim, profId)
            out.metas.push(Object.assign({ id: m.id, tipo: m.tipo, tipo_nome: t.nome || m.tipo, moeda: !!t.moeda, inversa: !!t.inversa, valor: Number(m.valor), data_inicio: m.data_inicio, data_fim: m.data_fim }, rel.avaliar(m, v, hoje)))
        }
    }
    return out
}

async function handle(route, ctx) {
    if (route !== 'celular') return false
    if (ctx.req.method !== 'GET') { ctx.res.status(405).json({ success: false, error: 'Use GET' }); return true }
    var out = await dados(ctx.client, ctx.auth, ctx.q || {})
    ctx.res.status(200).json(Object.assign({ success: true }, out))
    return true
}

module.exports = { handle, dados }
