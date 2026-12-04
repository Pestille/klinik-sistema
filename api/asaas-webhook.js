// api/asaas-webhook.js — Webhook do Asaas para validação de saques e notificações
var crypto = require('crypto')
var { getClient } = require('../lib/db')

// Compara o header `asaas-access-token` enviado pela Asaas com o segredo
// configurado no painel Asaas (e aqui via env ASAAS_WEBHOOK_TOKEN).
// Sem esse check, qualquer um pode forjar um POST marcando cobrança como paga
// e creditando saldo na clínica.
function verifyAsaasToken(req) {
    var expected = process.env.ASAAS_WEBHOOK_TOKEN || ''
    if (!expected) return false
    var received = (req.headers && (req.headers['asaas-access-token'] || req.headers['Asaas-Access-Token'])) || ''
    if (typeof received !== 'string' || received.length !== expected.length) return false
    try {
        return crypto.timingSafeEqual(Buffer.from(received, 'utf8'), Buffer.from(expected, 'utf8'))
    } catch(e) {
        return false
    }
}

module.exports = async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Content-Type', 'application/json')
    if (req.method === 'OPTIONS') { res.status(200).end(); return }

    // Accept both GET (health check) and POST (webhook)
    if (req.method === 'GET') {
        return res.status(200).json({ status: 'ok', service: 'asaas-webhook' })
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' })
    }

    if (!verifyAsaasToken(req)) {
        console.error('[asaas-webhook] Rejeitado: token invalido ou ausente. Configure ASAAS_WEBHOOK_TOKEN no Vercel e no painel Asaas.')
        return res.status(401).json({ error: 'Unauthorized' })
    }

    try {
        var client = getClient()
        var body = req.body || {}
        var event = body.event || ''
        // Asaas pode enviar payment como objeto direto ou dentro de body
        var payment = body.payment || body || {}

        console.log('[asaas-webhook] Event:', event, 'Payment ID:', payment.id || 'N/A', 'Full body keys:', Object.keys(body).join(','))

        // ── VALIDAÇÃO DE SAQUE ──
        // Asaas envia POST para validar se o saque deve ser autorizado
        if (event === 'TRANSFER_PENDING' || event === 'TRANSFER_CREATED') {
            // Autoriza o saque
            return res.status(200).json({ authorized: true })
        }

        // ── PAGAMENTO RECEBIDO ──
        if (event === 'PAYMENT_RECEIVED' || event === 'PAYMENT_CONFIRMED') {
            var externalId = payment.id || ''
            if (externalId) {
                // Atualiza status da cobrança no banco
                var upd = await client.execute({
                    // "AND status!='pago'": o Asaas manda CONFIRMED e depois RECEIVED (e repete em caso de falha);
                    // sem isso, cada aviso somava o valor de novo no saldo
                    sql: "UPDATE cobrancas SET status='pago',data_pagamento=datetime('now','-4 hours'),updated_at=datetime('now') WHERE asaas_id=? AND COALESCE(status,'')<>'pago'",
                    args: [externalId]
                })
                // Se encontrou a cobrança, atualiza saldo da clínica
                if (upd.rowsAffected > 0) {
                    var cobR = await client.execute({ sql: "SELECT id,clinica_id,valor FROM cobrancas WHERE asaas_id=?", args: [externalId] })
                    if (cobR.rows.length) {
                        var cob = cobR.rows[0]
                        await client.execute({ sql: "UPDATE clinicas SET saldo=saldo+? WHERE id=?", args: [cob.valor, cob.clinica_id] })
                        // Cascade: mark linked parcela as paid
                        try {
                            var parcIds = (await client.execute({ sql: "SELECT id FROM parcelas_orcamento WHERE cobranca_id=? AND clinica_id=? AND status!='pago'", args: [cob.id, cob.clinica_id] })).rows.map(function (r) { return r.id })
                            var parcUpd = await client.execute({
                                sql: "UPDATE parcelas_orcamento SET status='pago', data_pagamento=datetime('now','-4 hours'), updated_at=datetime('now') WHERE cobranca_id=? AND status!='pago'",
                                args: [cob.id]
                            })
                            if (parcUpd.rowsAffected > 0) console.log('[asaas-webhook] Parcela baixada automaticamente via cobranca_id=' + cob.id)
                            for (var pi = 0; pi < parcIds.length; pi++) await require('../lib/comissoes').comissaoRecebimentoSegura(client, cob.clinica_id, parcIds[pi], new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10))
                        } catch(ep) { console.error('[asaas-webhook] Parcela cascade error:', ep.message) }
                        console.log('[asaas-webhook] Pagamento confirmado: R$' + cob.valor + ' clinica_id=' + cob.clinica_id)
                    }
                }
            }
            return res.status(200).json({ received: true })
        }

        // ── PAGAMENTO VENCIDO ──
        if (event === 'PAYMENT_OVERDUE') {
            var externalId2 = payment.id || ''
            if (externalId2) {
                await client.execute({
                    sql: "UPDATE cobrancas SET status='vencido',updated_at=datetime('now') WHERE asaas_id=? AND COALESCE(status,'pendente')='pendente'",
                    args: [externalId2]
                })
                // Cascade: mark linked parcela as overdue
                try {
                    var cobOv = await client.execute({ sql: "SELECT id FROM cobrancas WHERE asaas_id=?", args: [externalId2] })
                    if (cobOv.rows.length) {
                        await client.execute({
                            sql: "UPDATE parcelas_orcamento SET status='vencido', updated_at=datetime('now') WHERE cobranca_id=? AND status='pendente'",
                            args: [cobOv.rows[0].id]
                        })
                    }
                } catch(ep) { console.error('[asaas-webhook] Parcela overdue cascade error:', ep.message) }
            }
            return res.status(200).json({ received: true })
        }

        // ── PAGAMENTO CANCELADO / ESTORNADO ──
        if (event === 'PAYMENT_DELETED' || event === 'PAYMENT_REFUNDED' || event === 'PAYMENT_REFUND_IN_PROGRESS') {
            var externalId3 = payment.id || ''
            if (externalId3) {
                var cobEs = (await client.execute({ sql: "SELECT id,clinica_id,valor,status FROM cobrancas WHERE asaas_id=?", args: [externalId3] })).rows[0]
                if (cobEs && cobEs.status !== 'cancelado') {
                    await client.execute({ sql: "UPDATE cobrancas SET status='cancelado',updated_at=datetime('now') WHERE id=? AND clinica_id=?", args: [cobEs.id, cobEs.clinica_id] })
                    // Estorno de cobrança já paga: desfaz o crédito, reabre a parcela e cancela a comissão ainda não paga
                    if (cobEs.status === 'pago') {
                        try {
                            await client.execute({ sql: "UPDATE clinicas SET saldo=MAX(COALESCE(saldo,0)-?,0) WHERE id=?", args: [cobEs.valor, cobEs.clinica_id] })
                            var parcEs = (await client.execute({ sql: "SELECT id FROM parcelas_orcamento WHERE cobranca_id=? AND clinica_id=? AND status='pago'", args: [cobEs.id, cobEs.clinica_id] })).rows
                            for (var pe = 0; pe < parcEs.length; pe++) {
                                await client.execute({ sql: "UPDATE parcelas_orcamento SET status=CASE WHEN substr(data_vencimento,1,10)<date('now','-4 hours') THEN 'vencido' ELSE 'pendente' END, data_pagamento=NULL, updated_at=datetime('now') WHERE id=? AND clinica_id=?", args: [parcEs[pe].id, cobEs.clinica_id] })
                                await client.execute({ sql: "UPDATE comissoes_lancamentos SET status='cancelado' WHERE parcela_id=? AND clinica_id=? AND status IN ('pendente','aguardando')", args: [parcEs[pe].id, cobEs.clinica_id] })
                            }
                            console.log('[asaas-webhook] Estorno: cobranca_id=' + cobEs.id + ' parcelas reabertas=' + parcEs.length)
                        } catch (ee) { console.error('[asaas-webhook] Estorno cascade error:', ee.message) }
                    }
                }
            }
            return res.status(200).json({ received: true })
        }

        // Evento não tratado — aceita silenciosamente
        return res.status(200).json({ received: true, event: event })

    } catch (error) {
        console.error('[asaas-webhook] Error:', error.message)
        return res.status(500).json({ error: error.message })
    }
}
