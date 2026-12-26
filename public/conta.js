// public/conta.js — Minha conta: visão geral, termos, integrações e suporte.
// O sistema não está sendo comercializado: plano, cobranças e planos e serviços ficam ocultos.
// Para voltar a exibir, defina window.KLINOV_VENDA = true antes deste script.
// Substitui a escolha de plano por janela de texto do navegador. Os valores dos planos não
// aparecem aqui: o preço em vigor é o do checkout (Stripe), que é a fonte da cobrança.
;(function () {
  'use strict'
  var CT = { secao: 'geral', status: null, cfg: null, pend: null }
  function el(id) { return document.getElementById(id) }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function br(d) { d = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '' }
  function ic(d) { return '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>' }
  function usuario() { return (typeof KLINOV_USER !== 'undefined' && KLINOV_USER) || {} }
  function admin() { return usuario().perfil === 'admin' }

  var I = {
    geral: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm6 12H6v-1c0-2 4-3.1 6-3.1s6 1.1 6 3.1v1z',
    cobrancas: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
    planos: 'M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z',
    termos: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
    integracoes: 'M6.99 11 3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
    suporte: 'M12 1a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2a7 7 0 0 1 14 0v2h-4v8h4v1h-7v2h6c1.66 0 3-1.34 3-3V10a9 9 0 0 0-9-9z'
  }
  var VENDA = !!window.KLINOV_VENDA
  var MENU = [['geral', 'Visão geral da conta'], ['cobrancas', 'Histórico de cobranças'], ['planos', 'Planos e serviços'], ['termos', 'Contratos e termos'], ['integracoes', 'Acesso externo e integrações'], ['suporte', 'Suporte']]
    .filter(function (m) { return VENDA || (m[0] !== 'cobrancas' && m[0] !== 'planos') })
  var NOME_PLANO = { trial: 'Teste gratuito', basico: 'Básico', profissional: 'Profissional', premium: 'Premium' }
  // Mesma descrição da página comercial (public/index.html)
  var PLANOS = [
    ['basico', 'Básico', 'Para clínicas iniciantes', ['Até 3 profissionais', 'Agenda completa', 'Prontuário digital', 'Orçamentos', 'Financeiro básico', 'Suporte por e-mail']],
    ['profissional', 'Profissional', 'Para clínicas em crescimento', ['Profissionais ilimitados', 'Tudo do Básico', 'WhatsApp automático', 'Comissões', 'DRE e relatórios', 'Suporte prioritário']],
    ['premium', 'Premium', 'Para redes e franquias', ['Multi-clínica', 'Tudo do Profissional', 'Conciliação bancária', 'Permissões avançadas', 'Onboarding dedicado', 'Suporte via WhatsApp']]
  ]

  async function billing(acao, corpo) {
    var r = await fetch('/api/billing?action=' + acao, corpo ? { method: 'POST', headers: _apiHeaders(), body: JSON.stringify(corpo) } : { headers: _apiHeaders() })
    return r.json()
  }
  async function carregar() {
    if (VENDA && !CT.status) CT.status = await billing('status').catch(function (e) { return { success: false, error: e.message } })
    if (!CT.cfg && admin()) CT.cfg = await apiData('clinica-config', {}).catch(function () { return null })
  }
  function aviso(msg) { var a = el('ct-aviso'); if (a) { a.textContent = msg || ''; a.hidden = !msg } }
  async function irPara(acao, corpo, btn) {
    if (!admin()) return aviso('Só o administrador da clínica pode alterar a assinatura.')
    if (btn) btn.disabled = true
    aviso('')
    var d = await billing(acao, corpo || {}).catch(function (e) { return { success: false, error: e.message } })
    if (d.success && d.url) { window.location.href = d.url; return }
    if (btn) btn.disabled = false
    aviso(/STRIPE|Price ID/i.test(d.error || '') ? 'A página de pagamento não está disponível agora. Fale com o suporte.' : (d.error || 'Não foi possível abrir a página de pagamento. Tente de novo ou fale com o suporte.'))
  }

  function saudacao() { var h = new Date().getHours(); return h < 12 ? 'Bom dia!' : h < 18 ? 'Boa tarde!' : 'Boa noite!' }
  function cabecalho(sec) { var m = MENU.filter(function (x) { return x[0] === sec })[0]; return '<div class="ct-cab"><span class="ct-cab-i">' + ic(I[sec]) + '</span><h2>' + m[1] + '</h2></div><div class="ag-err" id="ct-aviso" role="alert" hidden></div>' }

  var SECOES = {
    geral: function () {
      var s = CT.status || {}, u = usuario(), c = (CT.cfg && CT.cfg.dados) || {}
      var primeiro = String(u.nome || '').split(/\s+/)[0] || ''
      var plano = NOME_PLANO[s.plano] || s.plano || '—'
      var situacao = s.is_trial ? (s.trial_expired ? ['Teste encerrado', 'err'] : ['Em teste', 'pend']) : (s.status_pagamento === 'ativo' ? ['Ativo', 'ok'] : [s.status_pagamento || '—', 'pend'])
      return cabecalho('geral') +
        '<div class="ct-ola"><div class="ct-ola-i" aria-hidden="true"><svg width="72" height="72" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg></div>' +
          '<div><div class="ct-ola-t">Olá' + (primeiro ? ' ' + esc(primeiro.toUpperCase()) : '') + ', <span>' + saudacao() + '</span></div><div class="ct-ola-barra"></div>' +
          '<div class="ct-ola-s">Precisando conferir ou editar alguma informação da sua conta?</div><div class="ct-ola-p">Aqui é o seu lugar.</div></div></div>' +
        (!VENDA ? '' : '<div class="ct-sub"><span class="ct-cab-i">' + ic('M20 18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z') + '</span><h3>Seu plano</h3></div>' +
        (s.success === false ? '<div class="ag-err">' + esc(s.error || 'Não foi possível consultar a assinatura.') + '</div>' :
        '<div class="ct-plano"><div class="ct-plano-n"><div class="ct-plano-nome">' + esc(plano) + '</div><span class="pc-badge ' + situacao[1] + '">' + esc(situacao[0]) + '</span>' +
            '<button type="button" class="btn btn-sm" data-ir="planos" style="margin-top:12px">Saiba mais sobre os planos</button></div>' +
          '<div><div class="ct-rot">' + (s.is_trial ? 'Fim do teste' : 'Vigência') + '</div><div class="ct-val">' + (s.is_trial ? (br(s.plano_fim) || 'Sem data definida') : ((br(s.plano_inicio) ? 'Desde ' + br(s.plano_inicio) : '—') + (br(s.plano_fim) ? ' · até ' + br(s.plano_fim) : ''))) + '</div>' +
            (s.has_stripe && admin() ? '<button type="button" class="btn btn-sm" data-portal style="margin-top:8px">Ver cobranças</button>' : '') + '</div>' +
          '<div><div class="ct-rot">Forma de pagamento</div><div class="ct-val">' + (s.has_stripe ? 'Cadastrada na página de pagamento' : 'Nenhuma cadastrada') + '</div>' +
            (admin() ? (s.has_stripe ? '<button type="button" class="btn btn-sm" data-portal style="margin-top:8px">Atualizar</button>' : '<button type="button" class="ag-btn-novo" data-ir="planos" style="margin-top:8px">Escolher plano</button>') : '') + '</div></div>')) +
        '<div class="ct-sub"><span class="ct-cab-i">' + ic(I.geral) + '</span><h3>Titular</h3></div>' +
        '<div class="ct-titular"><div><div class="ct-rot">Clínica</div><div class="ct-val">' + esc(c.nome || '—') + '</div></div><div><div class="ct-rot">CNPJ / CPF</div><div class="ct-val">' + esc(c.cnpj || c.documento_numero || '—') + '</div></div>' +
          '<div><div class="ct-rot">Usuário</div><div class="ct-val">' + esc(u.nome || '—') + '</div></div><div><div class="ct-rot">E-mail</div><div class="ct-val">' + esc(u.email || '—') + '</div></div></div>' +
        (admin() ? '<div style="margin-top:12px"><button type="button" class="btn" data-cfg="clinica-dados">Editar dados da clínica</button></div>' : '')
    },
    cobrancas: function () {
      var s = CT.status || {}
      return cabecalho('cobrancas') + '<p class="ct-txt">As faturas, os recibos e a forma de pagamento da assinatura ficam na página segura de pagamento.</p>' +
        (!admin() ? '<div class="pc-vazio">Só o administrador da clínica vê as cobranças da assinatura.</div>' :
          s.has_stripe ? '<button type="button" class="ag-btn-novo" data-portal>Abrir histórico de cobranças</button>' :
          '<div class="pc-vazio">Ainda não há cobranças: a clínica não tem uma assinatura paga.</div><div style="margin-top:12px"><button type="button" class="ag-btn-novo" data-ir="planos">Ver planos</button></div>')
    },
    planos: function () {
      var s = CT.status || {}
      return cabecalho('planos') + '<p class="ct-txt">O valor de cada plano aparece na página de pagamento, antes de você confirmar.</p><div class="ct-planos">' +
        PLANOS.map(function (p) {
          var atual = s.plano === p[0]
          return '<div class="ct-pl' + (atual ? ' atual' : '') + '"><div class="ct-pl-n">' + p[1] + '</div><div class="ct-pl-d">' + p[2] + '</div>' +
            (atual ? '<button type="button" class="btn" disabled>Plano atual</button>' : '<button type="button" class="ag-btn-novo" data-plano="' + p[0] + '"' + (admin() ? '' : ' disabled') + '>Selecionar</button>') +
            '<div class="ct-pl-inc">Inclui</div><ul>' + p[3].map(function (f) { return '<li>' + ic('M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z') + '<span>' + esc(f) + '</span></li>' }).join('') + '</ul></div>'
        }).join('') + '</div>' + (admin() ? '' : '<p class="ag-hint">Só o administrador da clínica pode trocar de plano.</p>')
    },
    termos: function () {
      return cabecalho('termos') + '<p class="ct-txt">Documentos que regem o uso do Klinov pela clínica.</p><div class="ct-lista">' +
        '<a class="ct-item" href="/termos-de-uso.html" target="_blank" rel="noopener">' + ic(I.termos) + '<span><b>Termos de uso</b><small>Condições de uso do sistema</small></span></a>' +
        '<a class="ct-item" href="/politica-privacidade.html" target="_blank" rel="noopener">' + ic(I.termos) + '<span><b>Política de privacidade</b><small>Como os dados são tratados (LGPD)</small></span></a></div>'
    },
    integracoes: function () {
      var INT = [['WhatsApp', 'Confirmações, lembretes e mensagens automáticas', 'agenda-mensagens'], ['Asaas', 'Boleto, PIX e cartão para cobrar os pacientes', 'clinica-cobranca'], ['Agendamento online', 'Link para o paciente marcar consulta pela internet', 'agenda-online'], ['Check-in por QR Code', 'Cartaz para a recepção registrar a chegada', 'agenda-checkin']]
      return cabecalho('integracoes') + '<p class="ct-txt">Serviços de fora ligados ao sistema. Cada um é configurado na sua própria tela.</p><div class="ct-lista">' +
        INT.map(function (x) { return '<div class="ct-item">' + ic(I.integracoes) + '<span><b>' + x[0] + '</b><small>' + x[1] + '</small></span>' + (admin() ? '<button type="button" class="btn btn-sm" data-cfg="' + x[2] + '">Configurar</button>' : '') + '</div>' }).join('') + '</div>'
    },
    suporte: function () {
      return cabecalho('suporte') + '<p class="ct-txt">Escreva para <b>contato@dovex.com.br</b> ou veja os tutoriais do sistema.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="ag-btn-novo" data-sup>Falar com o suporte</button><button type="button" class="btn" data-tut>Tutoriais em vídeo</button></div>'
    }
  }

  function desenhar() {
    var pg = el('p-conta'); if (!pg) return
    pg.innerHTML = '<div class="ct-wrap"><nav class="ct-menu" aria-label="Minha conta">' + MENU.map(function (m) {
      return '<button type="button" class="ct-mi' + (CT.secao === m[0] ? ' on' : '') + '" data-sec="' + m[0] + '"' + (CT.secao === m[0] ? ' aria-current="page"' : '') + '>' + ic(I[m[0]]) + '<span>' + m[1] + '</span></button>'
    }).join('') + '</nav><section class="ct-main" id="ct-main">' + SECOES[CT.secao]() + '</section></div>'
    pg.querySelectorAll('[data-sec]').forEach(function (b) { b.onclick = function () { abrir(this.getAttribute('data-sec')) } })
    pg.querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { abrir(this.getAttribute('data-ir')) } })
    pg.querySelectorAll('[data-portal]').forEach(function (b) { b.onclick = function () { irPara('portal', {}, this) } })
    pg.querySelectorAll('[data-plano]').forEach(function (b) { b.onclick = function () { irPara('checkout', { plano: this.getAttribute('data-plano') }, this) } })
    pg.querySelectorAll('[data-cfg]').forEach(function (b) { b.onclick = function () { location.hash = '#/configuracoes/' + this.getAttribute('data-cfg') } })
    pg.querySelectorAll('[data-sup]').forEach(function (b) { b.onclick = function () { if (window.userMenuAtalho) userMenuAtalho('Suporte') } })
    pg.querySelectorAll('[data-tut]').forEach(function (b) { b.onclick = function () { nav('tutoriais') } })
  }
  function existe(sec) { return MENU.some(function (m) { return m[0] === sec }) }
  function abrir(sec) { CT.secao = existe(sec) ? sec : 'geral'; if (typeof setRouteHash === 'function') setRouteHash('conta/' + CT.secao); desenhar() }

  window.loadConta = async function (sec) {
    var pg = el('p-conta'); if (!pg) return
    var h = (location.hash || '').replace(/^#\/?/, '').split('/')
    sec = sec || CT.pend; CT.pend = null
    CT.secao = existe(sec) ? sec : (h[0] === 'conta' && existe(h[1]) ? h[1] : 'geral')
    pg.innerHTML = '<div class="ct-wrap"><div class="fn-sk" style="height:320px;flex:1"></div></div>'
    CT.status = null
    await carregar(); desenhar()
  }
  // Antes era um prompt() do navegador com a lista de planos
  window.openUpgrade = function () { CT.pend = VENDA ? 'planos' : 'geral'; nav('conta'); if (VENDA && typeof setRouteHash === 'function') setRouteHash('conta/planos') }
})()
