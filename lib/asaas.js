// lib/asaas.js — Contato do paciente no cadastro de cliente do Asaas.
//
// A comunicação da cobrança (e-mail, SMS e os lembretes de vencimento) é feita pelo próprio
// Asaas, conforme as notificações configuradas na conta da clínica. O Klinov não envia link de
// pagamento por conta própria: só garante que o cliente no Asaas tenha e-mail e celular.

function contato(p) {
    p = p || {}
    var o = {}
    if (p.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.email).trim())) o.email = String(p.email).trim()
    var f = String(p.whatsapp || p.telefone || '').replace(/\D/g, '')
    if (f.length === 13 && f.slice(0, 2) === '55') f = f.slice(2)
    if (f.length === 11 || f.length === 10) o.mobilePhone = f
    return o
}

// Cliente que já existe no Asaas sem e-mail ou sem celular: completa o que falta, sem
// sobrescrever o que já está lá. Falha aqui não impede a cobrança.
async function completarContato(chave, cliente, paciente) {
    try {
        if (!cliente || !cliente.id) return false
        var c = contato(paciente), corpo = {}
        if (c.email && !cliente.email) corpo.email = c.email
        if (c.mobilePhone && !cliente.mobilePhone) corpo.mobilePhone = c.mobilePhone
        if (!Object.keys(corpo).length) return false
        var r = await fetch('https://api.asaas.com/v3/customers/' + encodeURIComponent(cliente.id), { method: 'PUT', headers: { 'access_token': chave, 'User-Agent': 'klinik-sistema', 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
        return r.ok
    } catch (e) { console.error('[asaas] completar contato:', e.message); return false }
}

module.exports = { contato: contato, completarContato: completarContato }
