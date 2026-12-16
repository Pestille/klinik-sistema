// api/isis-telefone-webhook.js — Recado das ligações atendidas pela Isis (ElevenLabs)
//
// Ao fim de cada ligação, a ElevenLabs envia aqui o resultado da análise
// ("post_call_transcription"): resumo, campos coletados (nome, motivo,
// particular/convênio, período, urgência, como conheceu...) e a avaliação.
// Este endpoint transforma isso em um e-mail para a recepção.
//
// Variáveis na Vercel:
//   ELEVENLABS_WEBHOOK_SECRET   segredo HMAC mostrado pela ElevenLabs ao criar o webhook (obrigatório para aceitar)
//   ISIS_TELEFONE_EMAIL         destino do recado (padrão: contato@klinikodontologia.com.br)
//   ISIS_TELEFONE_AGENT_ID      opcional: só aceita ligações deste agente
//   ISIS_WEBHOOK_SIGNATURE_MODE "log" libera temporariamente quando a assinatura não confere (só para diagnóstico)
//   RESEND_API_KEY / RESEND_FROM_EMAIL  (já usados pelo sistema para e-mail)
//
// Não grava nada no banco e não fala com paciente: só lê o aviso e manda o e-mail.
var crypto = require('crypto')

var DESTINO_PADRAO = 'contato@klinikodontologia.com.br'
var TOLERANCIA_SEG = 30 * 60

function lerStream(req) {
    return new Promise(function (resolve) {
        if (!req || typeof req.on !== 'function' || !req.readable || req.readableEnded) return resolve(null)
        var partes = [], fim = false
        var t = setTimeout(function () { if (!fim) { fim = true; resolve(null) } }, 1500)
        req.on('data', function (c) { partes.push(Buffer.isBuffer(c) ? c : Buffer.from(c)) })
        req.on('end', function () { if (!fim) { fim = true; clearTimeout(t); resolve(partes.length ? Buffer.concat(partes).toString('utf8') : null) } })
        req.on('error', function () { if (!fim) { fim = true; clearTimeout(t); resolve(null) } })
    })
}
async function corpoBruto(req) {
    var s = await lerStream(req)
    if (s) return s
    if (typeof req.body === 'string') return req.body
    if (Buffer.isBuffer(req.body)) return req.body.toString('utf8')
    return null
}

// Cabeçalho "ElevenLabs-Signature: t=<unix>,v0=<hex>"; hash = HMAC-SHA256(segredo, "<t>.<corpo>")
function assinaturaOk(segredo, cabecalho, textos) {
    var partes = {}
    String(cabecalho || '').split(',').forEach(function (p) {
        var i = p.indexOf('=')
        if (i > 0) partes[p.slice(0, i).trim()] = p.slice(i + 1).trim()
    })
    var t = parseInt(partes.t, 10)
    var v0 = String(partes.v0 || '')
    if (!t || !/^[0-9a-f]{64}$/i.test(v0)) return false
    if (Math.abs(Math.floor(Date.now() / 1000) - t) > TOLERANCIA_SEG) return false
    return textos.some(function (txt) {
        if (!txt) return false
        var h = crypto.createHmac('sha256', segredo).update(t + '.' + txt, 'utf8').digest('hex')
        return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(v0.toLowerCase(), 'hex'))
    })
}

function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function foneBr(n) {
    var d = String(n || '').replace(/\D/g, '')
    if (d.indexOf('55') === 0 && d.length >= 12) d = d.slice(2)
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7)
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6)
    return String(n || '')
}

function dataHoraCG(unix) {
    var d = unix ? new Date(unix * 1000) : new Date()
    try {
        return d.toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' ') }
}

var ROTULO_CATEGORIA = {
    agendar_avaliacao: 'Quer agendar avaliação',
    remarcar_ou_desmarcar: 'Remarcar ou desmarcar',
    duvida_informacao: 'Dúvida / informação',
    convenio: 'Convênio',
    urgencia_dor: 'Urgência / dor',
    pos_procedimento: 'Pós-procedimento',
    reclamacao: 'Reclamação',
    financeiro: 'Financeiro',
    recado_para_equipe: 'Recado para a equipe',
    fornecedor_ou_outro: 'Fornecedor / outro'
}
var ROTULO_TIPO = { particular: 'Particular', convenio: 'Convênio', nao_informado: '—' }
var ROTULO_SIMNAO = { sim: 'Sim', nao: 'Não', nao_informado: '—' }
var ROTULO_ORIGEM = {
    instagram: 'Instagram', facebook: 'Facebook', google: 'Google', indicacao: 'Indicação', convenio: 'Convênio',
    passou_na_frente: 'Passou na frente', site: 'Site', ja_paciente: 'Já é paciente', outro: 'Outro', nao_informado: '—'
}

function valor(dc, campo) {
    var r = dc && dc[campo]
    if (!r) return ''
    var v = r.value
    if (v === null || v === undefined) return ''
    return v
}

function montarRecado(d) {
    var meta = d.metadata || {}
    var tel = meta.phone_call || {}
    var an = d.analysis || {}
    var dc = an.data_collection_results || {}
    var aval = an.evaluation_criteria_results || {}

    var nome = String(valor(dc, 'nome') || '').trim()
    var categoria = String(valor(dc, 'categoria') || '')
    var urgenteV = valor(dc, 'urgente')
    var urgente = urgenteV === true || String(urgenteV).toLowerCase() === 'true' || categoria === 'urgencia_dor' || categoria === 'reclamacao' || categoria === 'pos_procedimento'
    var foneOrigem = tel.external_number || ''
    var foneRetorno = String(valor(dc, 'telefone_retorno') || '').trim()
    var tipo = String(valor(dc, 'tipo_atendimento') || 'nao_informado')
    var convNome = String(valor(dc, 'convenio_nome') || '').trim()
    var indicado = String(valor(dc, 'indicado_por') || '').trim()
    var origem = String(valor(dc, 'como_conheceu') || 'nao_informado')

    var falas = (d.transcript || []).filter(function (m) { return m && m.role === 'user' && String(m.message || '').trim() })
    var semFala = falas.length === 0

    var catTxt = ROTULO_CATEGORIA[categoria] || (categoria ? categoria : 'Sem categoria')
    var quem = nome || (foneOrigem ? foneBr(foneOrigem) : 'pessoa não identificada')
    var assunto = (urgente ? 'URGENTE — ' : '') + 'Ligação: ' + quem + ' · ' + catTxt + ' (' + dataHoraCG(meta.start_time_unix_secs) + ')'
    if (semFala) assunto = 'Ligação sem fala: ' + (foneOrigem ? foneBr(foneOrigem) : 'número oculto') + ' (' + dataHoraCG(meta.start_time_unix_secs) + ')'

    var linhas = [
        ['Nome', nome || '—'],
        ['Telefone que ligou', foneOrigem ? foneBr(foneOrigem) : 'número oculto'],
        ['Telefone para retorno', foneRetorno ? foneBr(foneRetorno) : 'o mesmo que ligou'],
        ['Particular ou convênio', (ROTULO_TIPO[tipo] || tipo) + (convNome ? ' — ' + convNome : '')],
        ['Já é paciente', ROTULO_SIMNAO[String(valor(dc, 'ja_paciente') || 'nao_informado')] || '—'],
        ['Motivo', valor(dc, 'motivo') || '—'],
        ['Categoria', catTxt],
        ['Melhor período', valor(dc, 'periodo_preferido') || '—'],
        ['Como conheceu', (ROTULO_ORIGEM[origem] || origem) + (indicado ? ' (indicação de ' + indicado + ')' : '')],
        ['Próximo passo', valor(dc, 'proximo_passo') || '—']
    ]

    var avisos = []
    Object.keys(aval).forEach(function (k) {
        var r = aval[k] || {}
        if (String(r.result || '').toLowerCase() === 'failure') {
            avisos.push((k === 'regras_respeitadas' ? 'A Isis pode ter saído das regras nesta ligação' : k === 'recado_completo' ? 'Recado incompleto: confira a conversa' : k) + (r.rationale ? ': ' + r.rationale : ''))
        }
    })

    var linkConversa = d.conversation_id ? 'https://elevenlabs.io/app/agents/history/' + encodeURIComponent(d.conversation_id) : ''
    var duracao = meta.call_duration_secs ? Math.round(meta.call_duration_secs) + ' s' : '—'

    var html = '<div style="font-family:Roboto,Arial,sans-serif;font-size:14px;color:#424242;line-height:1.5">'
    if (urgente && !semFala) html += '<p style="background:#FFF3E0;color:#E65100;padding:8px 12px;border-radius:4px;font-weight:500">URGENTE: retornar o quanto antes.</p>'
    if (semFala) html += '<p style="background:#F5F5F5;padding:8px 12px;border-radius:4px">A pessoa ligou mas não falou nada (ou o áudio não chegou). Se o número aparecer abaixo, vale retornar.</p>'
    html += '<table style="border-collapse:collapse;font-size:14px">'
    linhas.forEach(function (l) {
        html += '<tr><td style="padding:6px 16px 6px 0;color:#757575;vertical-align:top;white-space:nowrap">' + esc(l[0]) + '</td><td style="padding:6px 0;color:#1A1A1A">' + esc(l[1]) + '</td></tr>'
    })
    html += '</table>'
    if (an.transcript_summary) html += '<p style="margin-top:16px"><b>Resumo da ligação</b><br>' + esc(an.transcript_summary) + '</p>'
    if (avisos.length) html += '<p style="margin-top:16px;color:#C62828"><b>Conferir</b><br>' + avisos.map(esc).join('<br>') + '</p>'
    html += '<p style="margin-top:16px;font-size:12px;color:#757575">Duração: ' + esc(duracao) + ' · Atendida pela Isis no número ' + esc(foneBr(tel.agent_number || '')) +
        (linkConversa ? ' · <a href="' + esc(linkConversa) + '" style="color:#1565C0">ouvir e ler a conversa na ElevenLabs</a>' : '') + '</p>'
    html += '<p style="font-size:12px;color:#757575">A Isis não agenda nem confirma horário: quem retorna e agenda é a recepção.</p></div>'

    return { assunto: assunto, html: html }
}

async function enviarEmail(para, assunto, html) {
    var rk = String(process.env.RESEND_API_KEY || '').trim()
    if (!rk) { console.error('[isis-tel] RESEND_API_KEY ausente: recado não enviado'); return false }
    var r
    try {
        r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + rk, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'noreply@klinov.com.br', to: [para], subject: assunto, html: html })
        })
    } catch (e) {
        console.error('[isis-tel] Resend sem resposta: ' + e.message)
        return false
    }
    if (!r.ok) {
        var txt = ''
        try { txt = await r.text() } catch (e) {}
        console.error('[isis-tel] Resend HTTP ' + r.status + ': ' + txt.slice(0, 300))
        return false
    }
    return true
}

module.exports = async function handler(req, res) {
    res.setHeader('Content-Type', 'application/json')
    if (req.method === 'GET') return res.status(200).json({ ok: true, servico: 'isis-telefone-webhook' })
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    var segredo = String(process.env.ELEVENLABS_WEBHOOK_SECRET || '').trim()
    var modoLog = String(process.env.ISIS_WEBHOOK_SIGNATURE_MODE || '').trim() === 'log'
    var bruto = await corpoBruto(req)
    var corpo = null
    if (bruto) { try { corpo = JSON.parse(bruto) } catch (e) {} }
    if (!corpo) corpo = (req.body && typeof req.body === 'object') ? req.body : {}

    if (!segredo) {
        console.error('[isis-tel] ELEVENLABS_WEBHOOK_SECRET ausente: requisição recusada')
        return res.status(503).json({ error: 'Webhook sem segredo configurado' })
    }
    var cab = req.headers['elevenlabs-signature'] || req.headers['ElevenLabs-Signature']
    var candidatos = [bruto, JSON.stringify(corpo)]
    if (!assinaturaOk(segredo, cab, candidatos)) {
        if (!modoLog) {
            console.error('[isis-tel] Assinatura inválida (corpo bruto ' + (bruto ? 'lido' : 'indisponível') + ')')
            return res.status(401).json({ error: 'Assinatura invalida' })
        }
        console.warn('[isis-tel] Assinatura inválida, processando por estar em modo log')
    }

    try {
        if (corpo.type !== 'post_call_transcription') return res.status(200).json({ ok: true, ignorado: corpo.type || 'sem tipo' })
        var d = corpo.data || {}
        var agenteOk = String(process.env.ISIS_TELEFONE_AGENT_ID || '').trim()
        if (agenteOk && d.agent_id !== agenteOk) return res.status(200).json({ ok: true, ignorado: 'outro agente' })

        var rec = montarRecado(d)
        var destino = String(process.env.ISIS_TELEFONE_EMAIL || DESTINO_PADRAO).trim()
        var enviado = await enviarEmail(destino, rec.assunto, rec.html)
        console.log('[isis-tel] conversa ' + (d.conversation_id || '?') + ': e-mail ' + (enviado ? 'enviado' : 'FALHOU'))
        // Sem e-mail, responde erro para a ElevenLabs tentar de novo (reenvio ligado no webhook)
        if (!enviado) return res.status(502).json({ ok: false, email: false })
        return res.status(200).json({ ok: true, email: true })
    } catch (e) {
        console.error('[isis-tel] erro:', e.message)
        return res.status(200).json({ ok: false })
    }
}

module.exports.montarRecado = montarRecado
module.exports.assinaturaOk = assinaturaOk
