// public/celular.js — Klinov no celular (dez/2026)
// Tela /celular: agenda do dia e metas do dentista, só leitura. Usa a mesma sessão
// do Klinov (localStorage.klinov_token) e uma rota só: /api/data?r=celular.
;(function () {
  'use strict'
  var TOKEN = 'klinov_token', ULTIMO = 'klinov_celular_ultimo', PROF = 'klinov_celular_prof'
  var DIAS_C = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  var DIAS_L = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  var UNIDADE = { agendamentos: ['agendamento', 'agendamentos'], primeiras: ['primeira consulta', 'primeiras consultas'], faltas: ['falta', 'faltas'], novos_pacientes: ['paciente novo', 'pacientes novos'] }
  var SELO_STATUS = { confirmado: 'verde', atendido: 'verde', realizado: 'verde', em_atendimento: 'azul', em_espera: 'laranja', atrasado: 'vermelho', faltou: 'vermelho', nao_confirmado: 'vermelho', solicitado: 'laranja' }

  var S = { dados: null, data: null, aba: 'agenda', carregando: false, aberto: {}, desafio: null, inatMin: 30, instalar: null }

  function $(id) { return document.getElementById(id) }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function mostrar(id, sim) { $(id).classList.toggle('oculto', !sim) }
  function iniciais(n) { return String(n || '').split(/\s+/).filter(function (x) { return x && !/^dra?\.?$/i.test(x) }).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase() }).join('') || '?' }
  function hojeLocal() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  function addDias(ymd, n) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
  function dObj(ymd) { return new Date(ymd + 'T12:00:00Z') }
  function dataBR(ymd) { return ymd.slice(8, 10) + '/' + ymd.slice(5, 7) }
  function moeda(v) { return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) }
  function num(v) { return (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) }

  // ── sessão ──────────────────────────────────────────────────────
  function token() { return localStorage.getItem(TOKEN) }
  function marcarAtividade() { try { localStorage.setItem(ULTIMO, String(Date.now())) } catch (e) {} }
  function inativoDemais() {
    var u = Number(localStorage.getItem(ULTIMO)) || 0
    return u && Date.now() - u > S.inatMin * 60000
  }
  function sair(semAviso) {
    var t = token()
    if (t) fetch('/api/auth?action=logout', { headers: { Authorization: 'Bearer ' + t } }).catch(function () {})
    localStorage.removeItem(TOKEN)
    S.dados = null
    fecharMenu()
    mostrar('app', false); mostrar('entrada', true); mostrar('ent-passo1', true); mostrar('ent-passo2', false)
    $('ent-senha').value = ''
    $('ent-erro').textContent = semAviso ? '' : ''
  }

  async function api(params) {
    var qs = Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== '' }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]) }).join('&')
    var r = await fetch('/api/data?r=celular' + (qs ? '&' + qs : ''), { headers: { Authorization: 'Bearer ' + token() } })
    if (r.status === 401) { sair(); throw new Error('sessao') }
    var j = await r.json().catch(function () { return {} })
    if (!r.ok || !j.success) throw new Error(j.error || 'HTTP ' + r.status)
    return j
  }

  // ── entrada ─────────────────────────────────────────────────────
  async function entrar() {
    var email = $('ent-usuario').value.trim(), senha = $('ent-senha').value
    var err = $('ent-erro'), bt = $('ent-bt')
    err.textContent = ''
    if (!email || !senha) { err.textContent = 'Preencha usuário e senha'; return }
    bt.disabled = true; bt.textContent = 'Entrando...'
    try {
      var d = await (await fetch('/api/auth?action=login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, senha: senha }) })).json()
      if (d.success && d.precisa_codigo) {
        S.desafio = d.desafio
        $('ent-codigo-sub').textContent = 'Enviamos um código de 6 dígitos para ' + (d.email || 'o seu e-mail') + '.'
        mostrar('ent-passo1', false); mostrar('ent-passo2', true); $('ent-codigo').value = ''; $('ent-codigo').focus()
      } else if (d.success && d.deve_redefinir) {
        err.innerHTML = 'Você precisa criar uma senha nova antes. <a href="/app" style="color:inherit;font-weight:600">Abra o Klinov completo</a> para isso.'
      } else if (d.success && d.token) {
        localStorage.setItem(TOKEN, d.token); marcarAtividade(); iniciarApp()
      } else err.textContent = d.error || 'Não foi possível entrar'
    } catch (e) { err.textContent = 'Sem conexão. Tente de novo.' }
    bt.disabled = false; bt.textContent = 'Entrar'
  }
  async function enviarCodigo() {
    var cod = String($('ent-codigo').value).replace(/\D/g, ''), err = $('ent-codigo-erro'), bt = $('ent-codigo-bt')
    err.textContent = ''
    if (cod.length !== 6) { err.textContent = 'Digite os 6 dígitos'; return }
    bt.disabled = true
    try {
      var r = await (await fetch('/api/auth?action=verificar-codigo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ desafio: S.desafio, codigo: cod }) })).json()
      if (r.success && r.token) { localStorage.setItem(TOKEN, r.token); marcarAtividade(); iniciarApp() }
      else { err.textContent = r.error || 'Código incorreto'; if (r.expirado) setTimeout(function () { mostrar('ent-passo2', false); mostrar('ent-passo1', true) }, 1500) }
    } catch (e) { err.textContent = 'Sem conexão. Tente de novo.' }
    bt.disabled = false
  }

  // ── app ─────────────────────────────────────────────────────────
  function iniciarApp() {
    mostrar('entrada', false); mostrar('app', true)
    S.data = S.data || hojeLocal()
    carregar()
  }

  function erroRede(msg) {
    var e = $('erro-rede'); e.textContent = msg; mostrar('erro-rede', true)
    clearTimeout(erroRede.t); erroRede.t = setTimeout(function () { mostrar('erro-rede', false) }, 4000)
  }

  async function carregar() {
    if (S.carregando) return
    S.carregando = true
    if (!S.dados) $('ag-lista').innerHTML = '<div class="esq"></div><div class="esq"></div><div class="esq"></div>'
    try {
      var d = await api({ data: S.data, profissional_id: localStorage.getItem(PROF) || '' })
      S.dados = d; S.data = d.data; S.inatMin = Number(d.inatividade_min) || 30
      desenhar()
    } catch (e) {
      if (e.message !== 'sessao') erroRede(e.message === 'Failed to fetch' ? 'Sem conexão. Puxe para atualizar quando voltar.' : 'Não deu para carregar: ' + e.message)
      if (!S.dados) $('ag-lista').innerHTML = ''
    }
    S.carregando = false
  }

  function desenhar() {
    var d = S.dados
    var p = d.profissional
    $('topo-prof').textContent = p ? p.nome : (d.usuario.nome || 'Klinov')
    $('topo-clinica').textContent = p && p.especialidade ? p.especialidade + ' · ' + d.clinica : d.clinica
    $('bt-menu').textContent = iniciais(d.usuario.nome)
    $('m-nome').textContent = d.usuario.nome; $('m-clinica').textContent = d.clinica

    mostrar('escolha', d.pode_escolher)
    if (d.pode_escolher) {
      $('sel-prof').innerHTML = '<option value="">Escolha o profissional</option>' + d.profissionais.map(function (x) { return '<option value="' + x.id + '"' + (p && p.id === x.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>' }).join('')
    }
    desenharAgenda(); desenharMetas()
  }

  function semProfissional() {
    var d = S.dados
    if (d.pode_escolher) return '<div class="vazio"><b>Escolha o profissional</b>Use a lista no alto da tela para ver a agenda e as metas de um dentista.</div>'
    if (!d.vinculado) return '<div class="vazio"><b>Seu usuário não está ligado a um profissional</b>Peça ao administrador para ligar em Configurações › Usuários › Profissional vinculado.</div>'
    return '<div class="vazio"><b>Profissional não encontrado</b>O profissional ligado ao seu usuário não está mais ativo.</div>'
  }

  function desenharAgenda() {
    var d = S.dados, data = S.data, hoje = d.hoje
    var dt = dObj(data)
    var rel = data === hoje ? 'Hoje' : data === addDias(hoje, 1) ? 'Amanhã' : data === addDias(hoje, -1) ? 'Ontem' : ''
    var diaMes = dt.getUTCDate() + ' de ' + MESES[dt.getUTCMonth()], sem = DIAS_L[dt.getUTCDay()]
    $('ag-titulo').innerHTML = rel ? esc(rel) + '<small>' + esc(sem + ', ' + diaMes) + '</small>' : esc(sem.charAt(0).toUpperCase() + sem.slice(1)) + '<small>' + esc(diaMes) + '</small>'
    mostrar('bt-hoje', data !== hoje)

    // semana
    var seg = addDias(data, -((dt.getUTCDay() + 6) % 7)), cont = {}
    ;(d.semana || []).forEach(function (x) { cont[x.data] = x.n })
    var h = '<button class="seta" data-semana="-7" aria-label="Semana anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>'
    for (var i = 0; i < 7; i++) {
      var di = addDias(seg, i), o = dObj(di)
      h += '<button class="dia' + (di === data ? ' sel' : '') + (di === hoje ? ' hoje' : '') + '" data-dia="' + di + '" aria-label="' + esc(DIAS_L[o.getUTCDay()] + ' ' + o.getUTCDate()) + '"><span class="ds">' + DIAS_C[o.getUTCDay()] + '</span><span class="dn">' + o.getUTCDate() + '</span><span class="dq">' + (d.profissional && d.pode_agenda && cont[di] ? cont[di] : '') + '</span></button>'
    }
    h += '<button class="seta" data-semana="7" aria-label="Próxima semana"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>'
    $('semana').innerHTML = h

    var lista = $('ag-lista'), res = $('ag-resumo')
    if (!d.profissional) { res.textContent = ''; lista.innerHTML = semProfissional(); return }
    if (!d.pode_agenda) { res.textContent = ''; lista.innerHTML = '<div class="vazio"><b>Sem acesso à agenda</b>Seu perfil não tem permissão para ver a agenda.</div>'; return }

    var ativos = d.agenda.filter(function (a) { return !a.inativo })
    var prim = ativos.filter(function (a) { return a.primeira }).length
    res.textContent = ativos.length ? ativos.length + (ativos.length === 1 ? ' paciente' : ' pacientes') + (prim ? ' · ' + prim + (prim === 1 ? ' primeira consulta' : ' primeiras consultas') : '') + (ativos.length ? ' · das ' + ativos[0].ini + ' às ' + ativos[ativos.length - 1].fim : '') : ''

    var itens = d.agenda.map(function (a) { return { t: 'a', ini: a.ini, a: a } }).concat((d.bloqueios || []).map(function (b) { return { t: 'b', ini: b.ini, b: b } }))
    itens.sort(function (x, y) { return x.ini < y.ini ? -1 : x.ini > y.ini ? 1 : (x.t === 'b' ? -1 : 1) })
    if (!itens.length) { lista.innerHTML = '<div class="vazio"><b>Nenhum paciente neste dia</b>Quando a recepção marcar, aparece aqui.</div>'; return }

    lista.innerHTML = itens.map(function (it) {
      if (it.t === 'b') {
        var b = it.b
        return '<div class="cartao bloqueio"><span class="faixa"></span><div class="hora"><b>' + esc(b.ini) + '</b><small>' + esc(b.fim) + '</small></div><div class="corpo"><div class="pac">' + esc(b.titulo) + '</div><div class="det">' + (b.clinica_toda ? 'Agenda da clínica fechada' : 'Horário bloqueado') + '</div></div></div>'
      }
      var a = it.a
      var det = [a.procedimento, a.categoria && a.categoria !== a.procedimento ? a.categoria : '', a.cadeira].filter(Boolean).join(' · ')
      var selos = '<span class="selo ' + (SELO_STATUS[a.status] || '') + '">' + esc(a.status_rot) + '</span>' + (a.primeira ? '<span class="selo ambar">1ª consulta</span>' : '')
      var aberto = S.aberto[a.id] && a.obs
      return '<button class="cartao' + (a.inativo ? ' inativo' : '') + '" data-ag="' + a.id + '"' + (a.obs ? ' aria-expanded="' + (aberto ? 'true' : 'false') + '"' : '') + '><span class="faixa"' + (a.cor ? ' style="background:' + a.cor + '"' : '') + '></span>' +
        '<div class="hora"><b>' + esc(a.ini) + '</b><small>' + esc(a.fim) + '</small></div>' +
        '<div class="corpo"><div class="pac">' + esc(a.paciente) + '</div>' + (det ? '<div class="det">' + esc(det) + '</div>' : '') +
        '<div class="selos">' + selos + (a.obs && !aberto ? '<span class="selo">Ver observação</span>' : '') + '</div>' +
        (aberto ? '<div class="obs">' + esc(a.obs) + '</div>' : '') + '</div></button>'
    }).join('')
  }

  function desenharMetas() {
    var d = S.dados, box = $('metas-lista')
    var hoje = dObj(d.hoje)
    $('metas-cab').innerHTML = (d.vinculado ? 'Minhas metas' : 'Metas') + '<small>' + esc(d.profissional ? d.profissional.nome + ' · ' : '') + 'situação até hoje, ' + hoje.getUTCDate() + ' de ' + MESES[hoje.getUTCMonth()] + '</small>'
    if (!d.profissional) { box.innerHTML = semProfissional(); return }
    if (!d.pode_metas) { box.innerHTML = '<div class="vazio"><b>Sem acesso às metas</b>Seu perfil não tem permissão para ver metas.</div>'; return }
    if (!d.metas.length) { box.innerHTML = '<div class="vazio"><b>Nenhuma meta para este período</b>Quando o administrador cadastrar uma meta sua em Metas, ela aparece aqui.</div>'; return }
    box.innerHTML = d.metas.map(function (m) {
      var f = m.moeda ? moeda : function (v) { return Math.round(Number(v) || 0).toLocaleString('pt-BR') }
      var un = UNIDADE[m.tipo]
      function qtd(v) { v = Math.round(Number(v) || 0); return m.moeda || !un ? f(v) : v.toLocaleString('pt-BR') + ' ' + (v === 1 ? un[0] : un[1]) }
      var pctBarra = Math.max(0, Math.min(100, m.percentual || 0)), marca = Math.max(0, Math.min(100, m.valor ? m.esperado / m.valor * 100 : 0))
      var sit = { atingida: ['Meta atingida', 'verde'], ok: [m.inversa ? 'Dentro do limite' : 'No ritmo', 'verde'], atencao: [m.inversa ? 'Perto do limite' : 'Abaixo do ritmo', 'laranja'], estourou: ['Passou do limite', 'vermelho'], nao_iniciada: ['Ainda não começou', ''] }[m.situacao] || [m.situacao, '']
      var falta = Math.max(0, m.valor - m.alcancado)
      var frase
      if (m.inversa) frase = m.alcancado > m.valor ? 'Passou ' + qtd(m.alcancado - m.valor) + ' do limite.' : falta < 1 ? 'Chegou no limite.' : 'Até o limite, ' + (Math.round(falta) === 1 ? 'cabe mais ' : 'cabem mais ') + qtd(falta) + '.'
      else if (m.alcancado >= m.valor) frase = 'Você já passou a meta em ' + qtd(m.alcancado - m.valor) + '.'
      else if (m.situacao === 'nao_iniciada') frase = 'O período começa em ' + dataBR(m.data_inicio) + '.'
      else {
        var diasRest = Math.max(1, Math.round((dObj(m.data_fim) - hoje) / 864e5) + 1)
        frase = (m.moeda || Math.round(falta) !== 1 ? 'Faltam ' : 'Falta ') + qtd(falta) + (m.encerrada ? '.' : ' em ' + diasRest + (diasRest === 1 ? ' dia' : ' dias') + (m.moeda ? ', cerca de ' + moeda(falta / diasRest) + ' por dia.' : '.'))
      }
      return '<div class="meta"><div class="meta-l1"><div class="meta-nome">' + esc(m.tipo_nome) + '<div class="meta-per">' + dataBR(m.data_inicio) + ' a ' + dataBR(m.data_fim) + '</div></div><span class="selo ' + sit[1] + '">' + esc(sit[0]) + '</span></div>' +
        '<div class="meta-pct">' + num(m.percentual) + '%<small>' + f(m.alcancado) + ' de ' + f(m.valor) + '</small></div>' +
        '<div class="barra" role="img" aria-label="' + num(m.percentual) + '% da meta"><i class="' + (m.situacao === 'atencao' ? 'atencao' : m.situacao === 'estourou' ? 'estourou' : '') + '" style="width:' + pctBarra + '%"></i>' + (m.encerrada || m.situacao === 'nao_iniciada' ? '' : '<em style="left:calc(' + marca + '% - 1px)"></em>') + '</div>' +
        '<div class="barra-leg"><span>' + (m.encerrada || m.situacao === 'nao_iniciada' ? '' : (m.inversa ? 'O traço é o limite para hoje' : 'O traço mostra onde deveria estar hoje')) + '</span><span>' + m.tempo + '% do período</span></div>' +
        '<div class="meta-nums"><div><span>' + (m.inversa ? 'Limite até hoje' : 'Esperado até hoje') + '</span><b>' + f(m.esperado) + '</b></div><div><span>No ritmo atual, fecha em</span><b>' + f(m.projecao) + '</b></div></div>' +
        '<div class="meta-frase">' + esc(frase) + '</div></div>'
    }).join('')
  }

  // ── abas, menu, gestos ──────────────────────────────────────────
  function aba(qual) {
    S.aba = qual
    mostrar('aba-agenda', qual === 'agenda'); mostrar('aba-meta', qual === 'meta')
    $('tab-agenda').classList.toggle('ativo', qual === 'agenda'); $('tab-meta').classList.toggle('ativo', qual === 'meta')
    window.scrollTo(0, 0)
  }
  function abrirMenu() {
    mostrar('menu-fundo', true); mostrar('menu', true)
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
    mostrar('m-instalar', !instalado && (!!S.instalar || ios))
    mostrar('m-dica-ios', false)
    requestAnimationFrame(function () { $('menu-fundo').classList.add('aberto'); $('menu').classList.add('aberto') })
  }
  function fecharMenu() {
    $('menu-fundo').classList.remove('aberto'); $('menu').classList.remove('aberto')
    setTimeout(function () { mostrar('menu-fundo', false); mostrar('menu', false) }, 150)
  }
  function irPara(data) { S.data = data; S.aberto = {}; carregar() }

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.instalar = e })

  document.addEventListener('DOMContentLoaded', function () {
    $('ent-bt').onclick = entrar
    $('ent-senha').onkeydown = $('ent-usuario').onkeydown = function (e) { if (e.key === 'Enter') entrar() }
    $('ent-codigo-bt').onclick = enviarCodigo
    $('ent-codigo').onkeydown = function (e) { if (e.key === 'Enter') enviarCodigo() }
    $('ent-voltar').onclick = function (e) { e.preventDefault(); mostrar('ent-passo2', false); mostrar('ent-passo1', true) }

    $('tab-agenda').onclick = function () { aba('agenda') }
    $('tab-meta').onclick = function () { aba('meta') }
    $('bt-hoje').onclick = function () { irPara(S.dados ? S.dados.hoje : hojeLocal()) }
    $('bt-atualizar').onclick = function () { carregar() }
    $('bt-menu').onclick = abrirMenu
    $('menu-fundo').onclick = fecharMenu
    $('m-sair').onclick = function () { sair() }
    $('m-fechar').onclick = fecharMenu
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('menu').classList.contains('oculto')) fecharMenu() })
    $('m-instalar').onclick = function () {
      if (S.instalar) { S.instalar.prompt(); S.instalar.userChoice.then(function () { S.instalar = null; fecharMenu() }) }
      else mostrar('m-dica-ios', true)
    }
    $('sel-prof').onchange = function () { localStorage.setItem(PROF, this.value); S.aberto = {}; carregar() }

    $('semana').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return
      if (b.dataset.dia) irPara(b.dataset.dia)
      else if (b.dataset.semana) irPara(addDias(S.data, +b.dataset.semana))
    }
    $('ag-lista').onclick = function (e) {
      var c = e.target.closest('[data-ag]'); if (!c) return
      var id = c.dataset.ag; S.aberto[id] = !S.aberto[id]; desenharAgenda()
    }
    // deslizar para o lado troca o dia
    var x0 = null, y0 = null
    $('aba-agenda').addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY }, { passive: true })
    $('aba-agenda').addEventListener('touchend', function (e) {
      if (x0 == null) return
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && S.data) irPara(addDias(S.data, dx < 0 ? 1 : -1))
    }, { passive: true })

    ;['click', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, marcarAtividade, { passive: true }) })
    // ao voltar para o app: sai se ficou parado além do limite da clínica; senão atualiza
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || !token()) return
      if (inativoDemais()) return sair()
      marcarAtividade(); if (S.dados) carregar()
    })

    if (token() && !inativoDemais()) { marcarAtividade(); iniciarApp() }
    else { if (token()) sair(); else mostrar('entrada', true) }
  })
})()
