// api/whatsapp-webhook.js — Webhook do WhatsApp para receber respostas dos pacientes
var { getClient } = require('../lib/db')
var followupAgente = require('../lib/followup/agente')
var { runMigrations } = require('../lib/migrations')
var crypto = require('crypto')

// Assinatura da Meta (X-Hub-Signature-256 = HMAC-SHA256 do corpo com o App
// Secret). Só é exigida quando WHATSAPP_APP_SECRET está configurado. Lê o corpo
// bruto quando ainda disponível; senão reconstrói o JSON nos formatos que a Meta
// usa (unicode escapado, com/sem barra escapada).
// Corpo exatamente como a Meta enviou: lê o stream se ainda não foi consumido
// (com limite de tempo), senão usa string/Buffer já disponível.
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
function candidatos(body) {
    var j = JSON.stringify(body)
    var u = j.replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4) })
    return [j, u, u.replace(/\//g, '\\/')]
}
function assinaturaOk(segredo, assinatura, textos) {
    var esperado = String(assinatura || '').replace(/^sha256=/, '')
    if (!/^[0-9a-f]{64}$/i.test(esperado)) return false
    return textos.some(function (t) {
        var h = crypto.createHmac('sha256', segredo).update(t, 'utf8').digest('hex')
        return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(esperado.toLowerCase(), 'hex'))
    })
}

// Token da API do WhatsApp do número (cadastro da clínica no banco ou variável da Vercel).
async function tokenDoNumero(phoneId) {
    var waToken = ''
    try {
        var r0 = await getClient().execute({ sql: "SELECT whatsapp_token FROM clinicas WHERE whatsapp_phone_id=? LIMIT 1", args: [phoneId] })
        if (r0.rows.length) waToken = r0.rows[0].whatsapp_token || ''
    } catch (e) {}
    if (!waToken && phoneId === (process.env.WHATSAPP_PHONE_ID || '')) waToken = process.env.WHATSAPP_TOKEN || ''
    return waToken
}

// Áudio do paciente → texto (ElevenLabs Speech-to-Text). O áudio só passa pelo serviço para
// ser transcrito e não é guardado; quem guarda é o site, e só o texto. Sem a variável
// ELEVENLABS_API_KEY na Vercel, devolve erro e o site pede para a pessoa escrever.
async function transcreverAudio(mediaId, phoneId) {
    var chave = String(process.env.ELEVENLABS_API_KEY || '').trim()
    if (!chave) return { erro: 'transcricao desligada (sem ELEVENLABS_API_KEY)' }
    var waToken = await tokenDoNumero(phoneId)
    if (!waToken) return { erro: 'sem token do WhatsApp para baixar o audio' }
    var ctrl = new AbortController()
    var t = setTimeout(function () { ctrl.abort() }, 40000)
    try {
        var r1 = await fetch('https://graph.facebook.com/v23.0/' + encodeURIComponent(mediaId), { headers: { 'Authorization': 'Bearer ' + waToken }, signal: ctrl.signal })
        var meta = await r1.json().catch(function () { return {} })
        if (!r1.ok || !meta.url) return { erro: 'Meta nao entregou o audio (HTTP ' + r1.status + ')' }
        var r2 = await fetch(meta.url, { headers: { 'Authorization': 'Bearer ' + waToken }, signal: ctrl.signal })
        if (!r2.ok) return { erro: 'download do audio HTTP ' + r2.status }
        var bytes = Buffer.from(await r2.arrayBuffer())
        if (bytes.length > 20 * 1024 * 1024) return { erro: 'audio grande demais' }
        var tipo = String(meta.mime_type || 'audio/ogg').split(';')[0]
        var form = new FormData()
        form.append('model_id', String(process.env.ELEVENLABS_STT_MODEL || 'scribe_v1').trim())
        form.append('language_code', 'por')
        form.append('tag_audio_events', 'false')
        form.append('file', new Blob([bytes], { type: tipo }), 'audio.' + (tipo.split('/')[1] || 'ogg'))
        var r3 = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': chave }, body: form, signal: ctrl.signal })
        var j = await r3.json().catch(function () { return {} })
        if (!r3.ok) return { erro: 'ElevenLabs HTTP ' + r3.status + ' ' + JSON.stringify(j.detail || j).slice(0, 150) }
        var texto = String(j.text || '').replace(/\s+/g, ' ').trim()
        if (!texto) return { erro: 'audio sem fala reconhecida' }
        return { texto: texto.slice(0, 2000) }
    } catch (e) {
        return { erro: e.name === 'AbortError' ? 'transcricao demorou demais' : e.message }
    } finally { clearTimeout(t) }
}

// Repasse das mensagens do número de orçamentos para o site da Klinik (jornada de
// orçamentos com a Isis). Só roda se as 3 variáveis estiverem na Vercel; o token
// nunca fica no código. Não altera nada do processamento normal abaixo.
// Áudio vai com a transcrição (klinik_transcricao) ou o motivo da falha (klinik_audio_erro).
async function repassarOrcamentos(body) {
    var url = String(process.env.ORC_FORWARD_URL || '').trim()
    var token = String(process.env.ORC_FORWARD_TOKEN || '').trim()
    var phoneId = String(process.env.ORC_FORWARD_PHONE_ID || '').trim()
    if (!url || !token || !phoneId) return
    var changes = []
    ;(body.entry || []).forEach(function (en) {
        (en.changes || []).forEach(function (ch) {
            var v = ch.value || {}
            if (v.metadata && String(v.metadata.phone_number_id) === phoneId && (v.messages || []).length) changes.push(JSON.parse(JSON.stringify(ch)))
        })
    })
    if (!changes.length) return
    for (var a = 0; a < changes.length; a++) {
        var msgs = (changes[a].value || {}).messages || []
        for (var b = 0; b < msgs.length; b++) {
            if (msgs[b].type !== 'audio' || !msgs[b].audio || !msgs[b].audio.id) continue
            var tr = await transcreverAudio(msgs[b].audio.id, phoneId)
            if (tr.texto) msgs[b].klinik_transcricao = tr.texto
            else msgs[b].klinik_audio_erro = tr.erro
            console.log('[wa-webhook] audio de orcamentos: ' + (tr.texto ? 'transcrito (' + tr.texto.length + ' caracteres)' : 'falhou: ' + tr.erro))
        }
    }
    var ctrl = new AbortController()
    var t = setTimeout(function () { ctrl.abort() }, 8000)
    try {
        var r = await fetch(url, {
            method: 'POST', signal: ctrl.signal,
            headers: { 'Content-Type': 'application/json', 'X-Klinik-Token': token },
            body: JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: changes }] })
        })
        console.log('[wa-webhook] repasse orcamentos: HTTP ' + r.status)
    } catch (e) {
        console.error('[wa-webhook] repasse orcamentos falhou:', e.message)
    } finally { clearTimeout(t) }
}

// Envio de resposta da jornada de orçamentos (Isis no site da Klinik). A conversa é
// controlada por este app na Meta, então a resposta precisa sair por aqui.
// Autenticado pelo mesmo ORC_FORWARD_TOKEN; só envia texto pelo número de orçamentos.
async function enviarRespostaOrcamento(req, res) {
    var token = String(process.env.ORC_FORWARD_TOKEN || '').trim()
    var phoneId = String(process.env.ORC_FORWARD_PHONE_ID || '').trim()
    var recebido = String(req.headers['x-klinik-token'] || '')
    if (!token || !phoneId || recebido.length !== token.length ||
        !crypto.timingSafeEqual(Buffer.from(recebido), Buffer.from(token))) {
        return res.status(403).json({ ok: false })
    }
    var b = typeof req.body === 'object' && req.body ? req.body : {}
    if (typeof req.body === 'string') { try { b = JSON.parse(req.body) } catch (e) {} }
    var to = String(b.to || '').replace(/\D/g, '')
    var texto = String(b.texto || '').slice(0, 4000)
    if (to.length < 12 || !texto) return res.status(422).json({ ok: false, erro: 'dados' })
    var waToken = await tokenDoNumero(phoneId)
    if (!waToken) return res.status(500).json({ ok: false, erro: 'sem token do WhatsApp para o numero' })
    var r = await fetch('https://graph.facebook.com/v23.0/' + phoneId + '/messages', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + waToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'text', text: { body: texto } })
    })
    var j = await r.json().catch(function () { return {} })
    if (!r.ok) console.error('[wa-webhook] resposta orcamentos HTTP ' + r.status + ': ' + JSON.stringify(j.error || j).slice(0, 300))
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, http: r.status, erro: r.ok ? null : (j.error && j.error.message) || null })
}

module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')

    // GET: verificação do webhook (Meta envia challenge)
    if (req.method === 'GET') {
        var mode = (req.query || {})['hub.mode']
        var token = (req.query || {})['hub.verify_token']
        var challenge = (req.query || {})['hub.challenge']
        var verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'klinov_verify_2026'
        if (mode === 'subscribe' && token === verifyToken) {
            console.log('[wa-webhook] Verificacao OK')
            return res.status(200).send(challenge)
        }
        return res.status(403).json({ error: 'Token invalido' })
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' })
    }

    if (req.headers['x-klinik-token']) return enviarRespostaOrcamento(req, res)

    // Padrão: assinatura inválida é RECUSADA (auditoria 08/11/2026 — em modo
    // "log" qualquer POST forjado confirmava/desmarcava consultas e acionava o
    // follow-up). Se as respostas de pacientes pararem de ser processadas,
    // confira o WHATSAPP_APP_SECRET; para liberar temporariamente, setar
    // WHATSAPP_SIGNATURE_MODE=log.
    var segredo = String(process.env.WHATSAPP_APP_SECRET || '').trim()
    var exigir = String(process.env.WHATSAPP_SIGNATURE_MODE || '').trim() !== 'log'
    var corpoLido = null
    if (segredo) {
        var bruto = await corpoBruto(req)
        if (bruto) { try { corpoLido = JSON.parse(bruto) } catch (e) {} }
        if (!corpoLido) corpoLido = typeof req.body === 'object' && req.body ? req.body : {}
        var okBruto = !!bruto && assinaturaOk(segredo, req.headers['x-hub-signature-256'], [bruto])
        if (!okBruto && !assinaturaOk(segredo, req.headers['x-hub-signature-256'], candidatos(corpoLido))) {
            if (exigir) {
                console.error('[wa-webhook] Assinatura invalida: requisicao ignorada (corpo bruto ' + (bruto ? 'lido' : 'indisponivel') + ')')
                return res.status(401).json({ error: 'Assinatura invalida' })
            }
            console.warn('[wa-webhook] Assinatura invalida (modo log: processando mesmo assim; confira se WHATSAPP_APP_SECRET e a chave do app que envia o webhook)')
        } else {
            console.log('[wa-webhook] Assinatura OK (' + (okBruto ? 'corpo bruto' : 'corpo reconstruido') + ')')
        }
    }

    try {
        var client = getClient()
        await runMigrations(client) // garante as tabelas do follow-up mesmo antes de alguém abrir o sistema
        var body = corpoLido || (typeof req.body === 'string' ? (function () { try { return JSON.parse(req.body) } catch (e) { return {} } })() : (req.body || {}))

        await repassarOrcamentos(body)

        // Meta envia dentro de entry[].changes[].value
        var entries = body.entry || []
        for (var ei = 0; ei < entries.length; ei++) {
            var changes = entries[ei].changes || []
            for (var ci = 0; ci < changes.length; ci++) {
                var value = changes[ci].value || {}
                var messages = value.messages || []

                // Status de entrega das mensagens do follow-up (enviado → entregue → lido)
                var statuses = value.statuses || []
                for (var si = 0; si < statuses.length; si++) {
                    var stx = statuses[si]
                    if (!stx.id || ['delivered', 'read', 'failed'].indexOf(stx.status) < 0) continue
                    try {
                        var stNome = stx.status === 'delivered' ? 'entregue' : stx.status === 'read' ? 'lido' : 'erro'
                        var stErro = stx.status === 'failed' && stx.errors && stx.errors[0] ? String(stx.errors[0].title || stx.errors[0].message || '').slice(0, 300) : null
                        // nunca rebaixa: lido não volta para entregue
                        await client.execute({ sql: "UPDATE followup_mensagens SET status=?, erro=COALESCE(?,erro) WHERE wa_message_id=? AND direcao='saida' AND NOT (status='lido' AND ?='entregue')", args: [stNome, stErro, stx.id, stNome] })
                    } catch(e) {}
                }
                var waPhoneIdRecv = (value.metadata && value.metadata.phone_number_id) || ''

                // Identify clinic by WhatsApp phone_id
                var clinicaWa = null
                if (waPhoneIdRecv) {
                    try {
                        var cliR = await client.execute({ sql: "SELECT id, whatsapp_token, whatsapp_phone_id FROM clinicas WHERE whatsapp_phone_id=? LIMIT 1", args: [waPhoneIdRecv] })
                        if (cliR.rows.length) clinicaWa = cliR.rows[0]
                    } catch(e) {}
                }
                // Fallback to env var phone_id
                if (!clinicaWa && waPhoneIdRecv === (process.env.WHATSAPP_PHONE_ID || '')) {
                    clinicaWa = { id: 1, whatsapp_token: process.env.WHATSAPP_TOKEN || '', whatsapp_phone_id: waPhoneIdRecv }
                }

                // phone_number_id desconhecido: descarta. Sem clínica identificada,
                // a busca de agendamentos rodava SEM filtro de clinica_id — um POST
                // forjado podia confirmar/desmarcar consultas de qualquer tenant.
                if (!clinicaWa) {
                    console.warn('[wa-webhook] phone_number_id desconhecido (' + waPhoneIdRecv + '): evento ignorado')
                    continue
                }

                for (var mi = 0; mi < messages.length; mi++) {
                    var msg = messages[mi]
                    var from = msg.from || '' // número do paciente (5567999647973)
                    var msgType = msg.type || ''
                    var resposta = ''

                    // Quick Reply button response
                    if (msgType === 'button') {
                        resposta = (msg.button && msg.button.text) || ''
                    }
                    // Interactive button response
                    else if (msgType === 'interactive') {
                        resposta = (msg.interactive && msg.interactive.button_reply && msg.interactive.button_reply.title) || ''
                    }
                    // Text response
                    else if (msgType === 'text') {
                        resposta = (msg.text && msg.text.body) || ''
                    }

                    if (!resposta) continue
                    var respostaLower = resposta.toLowerCase().trim()

                    console.log('[wa-webhook] De: ' + from + ' Resposta: ' + resposta + ' Tipo: ' + msgType)

                    // Normaliza telefone para busca (remove 55 se necessário)
                    var telBusca = from.replace(/\D/g, '')
                    var telVariantes = [telBusca]
                    if (telBusca.startsWith('55')) telVariantes.push(telBusca.slice(2))
                    // Adiciona variantes com/sem 9
                    telVariantes.forEach(function(t) {
                        if (t.length === 11 && t[2] === '9') telVariantes.push(t.slice(0, 2) + t.slice(3))
                        if (t.length === 10) telVariantes.push(t.slice(0, 2) + '9' + t.slice(2))
                    })

                    // Busca agendamento pendente do paciente para amanhã ou hoje
                    var agFound = null
                    for (var ti = 0; ti < telVariantes.length; ti++) {
                        var telLike = '%' + telVariantes[ti].slice(-8) + '%' // últimos 8 dígitos
                        var agClinicaId = clinicaWa ? clinicaWa.id : null
                        var agSql = "SELECT a.id, a.status, a.data_hora, a.paciente_id, a.clinica_id, COALESCE(p.nome, a.paciente_nome) as paciente_nome FROM agendamentos a LEFT JOIN pacientes p ON p.id=a.paciente_id WHERE (p.telefone LIKE ? OR a.paciente_telefone LIKE ?) AND DATE(a.data_hora) >= DATE('now') AND DATE(a.data_hora) <= DATE('now', '+2 days') AND a.status NOT IN ('cancelado','realizado')"
                        var agArgs = [telLike, telLike]
                        if (agClinicaId) { agSql += " AND a.clinica_id=?"; agArgs.push(agClinicaId) }
                        agSql += " ORDER BY a.data_hora ASC LIMIT 1"
                        var agR = await client.execute({ sql: agSql, args: agArgs })
                        if (agR.rows.length) { agFound = agR.rows[0]; break }
                    }

                    // Follow-up de orçamentos (lib/followup/agente.js). "Sim"/"não" soltos
                    // ficam com a confirmação de consulta SÓ quando há consulta pendente
                    // e o paciente não respondeu diretamente a uma mensagem do follow-up.
                    try {
                        var ehConfirmacao = /^(sim|yes|confirmo|quick reply|não|nao|no)$/.test(respostaLower)
                        var tratouFu = await followupAgente.processarEntrada(client, {
                            from: from, msgId: msg.id || null, contextId: (msg.context && msg.context.id) || null,
                            tipo: msgType, texto: resposta, clinicaId: clinicaWa ? clinicaWa.id : null, somenteContexto: ehConfirmacao && !!agFound
                        })
                        if (tratouFu) continue
                    } catch(e) { console.error('[wa-webhook] follow-up:', e.message) }

                    if (!agFound) {
                        console.log('[wa-webhook] Agendamento nao encontrado para tel=' + from)
                        continue
                    }

                    var waToken = (clinicaWa && clinicaWa.whatsapp_token) || process.env.WHATSAPP_TOKEN || ''
                    var waPhoneId = (clinicaWa && clinicaWa.whatsapp_phone_id) || process.env.WHATSAPP_PHONE_ID || ''

                    // Paciente respondeu SIM
                    if (respostaLower === 'sim' || respostaLower === 'yes' || respostaLower === 'confirmo' || respostaLower === 'quick reply') {
                        // Atualiza status do agendamento para confirmado
                        await client.execute({
                            sql: "UPDATE agendamentos SET status='confirmado', atualizado_em=datetime('now') WHERE id=?",
                            args: [agFound.id]
                        })
                        console.log('[wa-webhook] Agendamento #' + agFound.id + ' CONFIRMADO por ' + from)

                        // Envia mensagem de agradecimento
                        if (waToken && waPhoneId) {
                            try {
                                await fetch('https://graph.facebook.com/v23.0/' + waPhoneId + '/messages', {
                                    method: 'POST',
                                    headers: { 'Authorization': 'Bearer ' + waToken, 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ messaging_product: 'whatsapp', to: from, type: 'text', text: { body: 'Obrigado pela confirmacao, ' + (agFound.paciente_nome || '').split(' ')[0] + '! Ate breve! ✅' } })
                                })
                            } catch(e) {}
                        }
                    }
                    // Paciente respondeu NÃO
                    else if (respostaLower === 'não' || respostaLower === 'nao' || respostaLower === 'no') {
                        // Atualiza status para "nao_confirmado"
                        await client.execute({
                            sql: "UPDATE agendamentos SET status='nao_confirmado', atualizado_em=datetime('now') WHERE id=?",
                            args: [agFound.id]
                        })
                        console.log('[wa-webhook] Agendamento #' + agFound.id + ' NAO CONFIRMADO por ' + from)

                        // Envia mensagem de reagendamento
                        if (waToken && waPhoneId) {
                            try {
                                await fetch('https://graph.facebook.com/v23.0/' + waPhoneId + '/messages', {
                                    method: 'POST',
                                    headers: { 'Authorization': 'Bearer ' + waToken, 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ messaging_product: 'whatsapp', to: from, type: 'text', text: { body: 'Obrigado por avisar, ' + (agFound.paciente_nome || '').split(' ')[0] + '. Nos preparamos para esse momento e um reagendamento esta sujeito a disponibilidade de horarios. Em breve nos entraremos em contato com voce. 📋' } })
                                })
                            } catch(e) {}
                        }
                    }

                    // Registra no log
                    try {
                        await client.execute({
                            sql: "INSERT INTO activity_log(clinica_id, usuario_id, acao, detalhes, created_at) VALUES((SELECT clinica_id FROM agendamentos WHERE id=?), NULL, 'whatsapp_resposta', ?, datetime('now'))",
                            args: [agFound.id, 'Paciente ' + (agFound.paciente_nome || '') + ' respondeu "' + resposta + '" para agendamento #' + agFound.id + ' (tel: ' + from + ')']
                        })
                    } catch(e) {}
                }
            }
        }

        return res.status(200).json({ received: true })
    } catch (error) {
        console.error('[wa-webhook] Error:', error.message)
        return res.status(200).json({ received: true }) // Always return 200 to Meta
    }
}
