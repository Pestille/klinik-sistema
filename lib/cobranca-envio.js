// lib/cobranca-envio.js — Envio do link de pagamento ao paciente por WhatsApp e e-mail.
//
// WhatsApp: mensagem iniciada pela clínica só é entregue pela Meta com MODELO aprovado.
// O nome do modelo vem de WHATSAPP_TEMPLATE_PAGAMENTO (corpo com 4 variáveis: nome, valor,
// vencimento e link). Sem modelo, tenta texto livre — que a Meta só entrega se o paciente
// escreveu para a clínica nas últimas 24 horas — e devolve o motivo quando não sai.
// E-mail: layout institucional com os dados da clínica (nome, contato, endereço e RT).
// Nada aqui falha em silêncio: o resultado de cada canal volta para a tela.

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
function moeda(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') }
function dataBr(d) { d = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '' }
function primeiroNome(n) { var p = String(n || '').trim().split(/\s+/)[0] || ''; return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '' }
function soDigitos(s) { return String(s || '').replace(/\D/g, '') }
function foneBr(s) { var d = soDigitos(s); if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7); if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6); return String(s || '') }
var FORMA = { pix: 'PIX', boleto: 'Boleto', credito: 'Cartão de crédito', debito: 'Cartão de débito' }

async function dadosClinica(client, clinica_id) {
    try {
        return (await client.execute({ sql: "SELECT nome, razao_social, telefone, email, endereco, numero, bairro, cidade, estado, cep, resp_tecnico_nome, resp_tecnico_cro, whatsapp_token, whatsapp_phone_id, resend_api_key, resend_from_email FROM clinicas WHERE id=?", args: [clinica_id] })).rows[0] || {}
    } catch (e) { return {} }
}

// c: { valor, vencimento, tipo, descricao, link, pix_copia_cola, parcelas }
function montarEmail(clinica, paciente, c) {
    var nomeClinica = clinica.nome || 'Clínica', nome = primeiroNome(paciente.nome)
    var endereco = [[clinica.endereco, clinica.numero].filter(Boolean).join(', '), clinica.bairro, [clinica.cidade, clinica.estado].filter(Boolean).join('/')].filter(Boolean).join(' · ')
    var foneD = soDigitos(clinica.telefone), wa = foneD.length >= 10 ? 'https://wa.me/' + (foneD.length <= 11 ? '55' : '') + foneD : ''
    var parc = c.tipo === 'credito' && Number(c.parcelas) > 1 ? ' em até ' + Number(c.parcelas) + 'x' : ''
    function linha(rot, val) { return val ? '<tr><td style="padding:8px 0;font-size:13px;color:#757575;border-bottom:1px solid #F0F0F0">' + rot + '</td><td align="right" style="padding:8px 0;font-size:14px;color:#1A1A1A;border-bottom:1px solid #F0F0F0">' + val + '</td></tr>' : '' }
    var assunto = nomeClinica + ' — link para pagamento' + (dataBr(c.vencimento) ? ' (vencimento ' + dataBr(c.vencimento) + ')' : '')
    var html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(assunto) + '</title></head>' +
        '<body style="margin:0;padding:0;background:#F5F5F5;font-family:Roboto,Arial,Helvetica,sans-serif;color:#424242">' +
        '<div style="display:none;max-height:0;overflow:hidden">Link para pagamento de ' + esc(moeda(c.valor)) + ' na ' + esc(nomeClinica) + '.</div>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5"><tr><td align="center" style="padding:24px 12px">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E0E0E0;border-radius:8px">' +
        '<tr><td style="background:#034030;border-radius:8px 8px 0 0;padding:20px 24px;font-size:20px;font-weight:500;color:#FFFFFF;line-height:1.2">' + esc(nomeClinica) + '</td></tr>' +
        '<tr><td style="padding:24px 24px 8px">' +
            '<p style="margin:0 0 12px;font-size:16px;color:#1A1A1A">Olá' + (nome ? ', ' + esc(nome) : '') + '.</p>' +
            '<p style="margin:0 0 20px;font-size:14px;line-height:1.5">Segue o link para o pagamento referente ao seu atendimento na ' + esc(nomeClinica) + '.</p>' +
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px">' +
                linha('Referente a', esc(c.descricao || 'Atendimento odontológico')) +
                linha('Valor', '<b>' + esc(moeda(c.valor)) + '</b>') +
                linha('Vencimento', esc(dataBr(c.vencimento))) +
                linha('Forma de pagamento', esc((FORMA[c.tipo] || '') + parc)) +
            '</table>' +
            '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 24px"><tr><td style="background:#E65100;border-radius:6px"><a href="' + esc(c.link) + '" style="display:inline-block;padding:12px 28px;font-size:14px;font-weight:500;color:#FFFFFF;text-decoration:none">Pagar agora</a></td></tr></table>' +
            (c.pix_copia_cola ? '<p style="margin:0 0 6px;font-size:13px;color:#757575">PIX copia e cola</p><p style="margin:0 0 24px;padding:12px;background:#FAFAFA;border:1px solid #E0E0E0;border-radius:6px;font-size:12px;line-height:1.5;word-break:break-all;color:#1A1A1A">' + esc(c.pix_copia_cola) + '</p>' : '') +
            '<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#757575">Se o botão não abrir, copie e cole este endereço no navegador:<br><a href="' + esc(c.link) + '" style="color:#1565C0;word-break:break-all">' + esc(c.link) + '</a></p>' +
            '<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#757575">Se você já fez este pagamento, desconsidere esta mensagem.' + (wa || clinica.telefone ? ' Em caso de dúvida, fale com a recepção' + (clinica.telefone ? ' pelo ' + (wa ? '<a href="' + wa + '" style="color:#1565C0">' + esc(foneBr(clinica.telefone)) + '</a>' : esc(foneBr(clinica.telefone))) : '') + '.' : '') + '</p>' +
        '</td></tr>' +
        '<tr><td style="padding:16px 24px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #E0E0E0;padding-top:16px;font-size:12px;line-height:1.6;color:#757575">' +
            '<b style="color:#424242">' + esc(clinica.razao_social || nomeClinica) + '</b>' +
            (endereco ? '<br>' + esc(endereco) : '') +
            (clinica.resp_tecnico_nome ? '<br>Responsável técnico: ' + esc(clinica.resp_tecnico_nome) + (clinica.resp_tecnico_cro ? ' · ' + esc(clinica.resp_tecnico_cro) : '') : '') +
            '<br>Mensagem automática sobre um pagamento. O pagamento é processado pelo Asaas.' +
        '</td></tr></table></td></tr></table></td></tr></table></body></html>'
    var texto = 'Olá' + (nome ? ', ' + nome : '') + '.\n\nSegue o link para o pagamento referente ao seu atendimento na ' + nomeClinica + '.\n\n' +
        'Referente a: ' + (c.descricao || 'Atendimento odontológico') + '\nValor: ' + moeda(c.valor) + (dataBr(c.vencimento) ? '\nVencimento: ' + dataBr(c.vencimento) : '') + '\n\nPagar: ' + c.link +
        '\n\nSe você já fez este pagamento, desconsidere esta mensagem.' + (clinica.telefone ? ' Dúvidas: ' + foneBr(clinica.telefone) + '.' : '') + '\n\n' + (clinica.razao_social || nomeClinica) + (endereco ? '\n' + endereco : '')
    return { assunto: assunto, html: html, texto: texto }
}

function textoWhatsApp(clinica, paciente, c) {
    var nome = primeiroNome(paciente.nome)
    return 'Olá' + (nome ? ', ' + nome : '') + '! Aqui é da ' + (clinica.nome || 'clínica') + '. Segue o link para pagamento de ' + moeda(c.valor) + (dataBr(c.vencimento) ? ', com vencimento em ' + dataBr(c.vencimento) : '') + ': ' + c.link + '\n\nSe já pagou, desconsidere esta mensagem.'
}

async function enviarWhatsApp(clinica, paciente, c) {
    var token = clinica.whatsapp_token || process.env.WHATSAPP_TOKEN || '', phoneId = clinica.whatsapp_phone_id || process.env.WHATSAPP_PHONE_ID || ''
    var fone = soDigitos(paciente.whatsapp || paciente.telefone)
    if (!fone || fone.length < 10) return { ok: false, motivo: 'Paciente sem celular cadastrado.' }
    if (!token || !phoneId) return { ok: false, motivo: 'WhatsApp da clínica não configurado.' }
    if (fone.length <= 11) fone = '55' + fone
    var modelo = process.env.WHATSAPP_TEMPLATE_PAGAMENTO || ''
    var corpo = modelo
        ? { messaging_product: 'whatsapp', to: fone, type: 'template', template: { name: modelo, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: [primeiroNome(paciente.nome) || 'paciente', moeda(c.valor), dataBr(c.vencimento) || 'hoje', c.link].map(function (t) { return { type: 'text', text: String(t) } }) }] } }
        : { messaging_product: 'whatsapp', to: fone, type: 'text', text: { body: textoWhatsApp(clinica, paciente, c), preview_url: true } }
    try {
        var r = await fetch('https://graph.facebook.com/v23.0/' + phoneId + '/messages', { method: 'POST', headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        var j = await r.json().catch(function () { return {} })
        if (r.ok && !j.error) return { ok: true, por: modelo ? 'modelo' : 'texto', aviso: modelo ? '' : 'Enviado como texto livre: a Meta só entrega se o paciente escreveu para a clínica nas últimas 24 horas. Para garantir a entrega, é preciso um modelo de mensagem aprovado.' }
        var cod = j.error && j.error.code, msg = (j.error && (j.error.error_data && j.error.error_data.details || j.error.message)) || ('erro ' + r.status)
        console.error('[cobranca-envio] WhatsApp recusado:', cod, msg)
        return { ok: false, motivo: !modelo && (cod === 131047 || cod === 131026 || cod === 470) ? 'A Meta só entrega mensagem livre a quem escreveu para a clínica nas últimas 24 horas. Falta um modelo de mensagem de pagamento aprovado.' : 'WhatsApp recusou o envio: ' + String(msg).slice(0, 200) }
    } catch (e) { return { ok: false, motivo: 'Falha ao falar com o WhatsApp: ' + e.message } }
}

async function enviarEmail(clinica, paciente, c) {
    var chave = clinica.resend_api_key || process.env.RESEND_API_KEY || '', de = clinica.resend_from_email || process.env.RESEND_FROM_EMAIL || 'noreply@klinov.com.br'
    if (!paciente.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(paciente.email)) return { ok: false, motivo: 'Paciente sem e-mail cadastrado.' }
    if (!chave) return { ok: false, motivo: 'Envio de e-mail não configurado.' }
    var m = montarEmail(clinica, paciente, c)
    var remetente = /</.test(de) ? de : (String(clinica.nome || 'Clínica').replace(/[<>"]/g, '') + ' <' + de + '>')
    try {
        var corpo = { from: remetente, to: [paciente.email], subject: m.assunto, html: m.html, text: m.texto }
        if (clinica.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clinica.email)) corpo.reply_to = clinica.email
        var r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Authorization': 'Bearer ' + chave, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        if (r.ok) return { ok: true }
        var t = (await r.text()).slice(0, 200)
        console.error('[cobranca-envio] E-mail recusado:', r.status, t)
        return { ok: false, motivo: 'O serviço de e-mail recusou o envio (' + r.status + ').' }
    } catch (e) { return { ok: false, motivo: 'Falha ao enviar o e-mail: ' + e.message } }
}

// Envia pelos dois canais e devolve o resultado de cada um
async function enviarLinkPagamento(client, clinica_id, paciente, c) {
    if (!c || !c.link) return { whatsapp: { ok: false, motivo: 'Cobrança sem link de pagamento.' }, email: { ok: false, motivo: 'Cobrança sem link de pagamento.' } }
    var clinica = await dadosClinica(client, clinica_id)
    var res = await Promise.all([enviarWhatsApp(clinica, paciente || {}, c), enviarEmail(clinica, paciente || {}, c)])
    return { whatsapp: res[0], email: res[1] }
}

module.exports = { enviarLinkPagamento: enviarLinkPagamento, montarEmail: montarEmail, textoWhatsApp: textoWhatsApp }
