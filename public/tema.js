// tema.js — visual Klinov 2: menu lateral fixo (com modo compacto), item ativo
// no menu e a tela Início com o resumo do dia (agenda, números e sugestões).
// Só lê rotas que já existem: agenda-view, dashboard, fin-fluxo, crc-filas, profissionais.
(function () {
  'use strict'
  function el(id) { return document.getElementById(id) }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  var DESK = window.matchMedia('(min-width:1200px)')

  // ── Menu lateral ────────────────────────────────────────────
  try { if (localStorage.getItem('klinov_sb_mini') === '1') document.body.classList.add('sb-mini') } catch (e) {}
  var toggleOrig = window.toggleSidebar
  window.toggleSidebar = function () { if (DESK.matches) return; return toggleOrig && toggleOrig.apply(this, arguments) }
  var mb = el('menu-btn')
  if (mb) mb.onclick = function () {
    if (DESK.matches) {
      var on = document.body.classList.toggle('sb-mini')
      try { localStorage.setItem('klinov_sb_mini', on ? '1' : '0') } catch (e) {}
    } else if (toggleOrig) toggleOrig()
  }
  var ICO_EXTRA = {
    caixa: '<rect x="3" y="7.5" width="18" height="12" rx="2.5"/><path d="M7.5 7.5V5.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v2M3 12.5h18"/>',
    tarefas: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="m8 9 1.5 1.5L12.5 7.5M8 15.5l1.5 1.5 3-3M15 9h1.5M15 15.5h1.5"/>',
    _: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>'
  }
  var LUGAR = { caixa: 'financeiro', tarefas: 'confirmacoes' }
  function arrumarMenu() {
    document.querySelectorAll('#sidebar .sidebar-item').forEach(function (it) {
      var pg = it.getAttribute('data-page') || ((/nav\('([^']+)'\)/.exec(it.getAttribute('onclick') || '') || [])[1])
      if (!it.getAttribute('data-page') && pg) it.setAttribute('data-page', pg)
      if (!it.querySelector('svg')) {
        var txt = it.textContent.trim()
        it.innerHTML = '<svg class="sb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICO_EXTRA[pg] || ICO_EXTRA._) + '</svg><span>' + esc(txt) + '</span>'
        var alvo = LUGAR[pg] && document.querySelector('#sb-modulos .sidebar-item[data-page="' + LUGAR[pg] + '"]')
        if (alvo && it.parentNode && it.parentNode.id === 'sb-modulos') alvo.insertAdjacentElement('afterend', it)
      }
      var s = it.querySelector('span'); if (s) it.title = s.textContent
    })
  }
  arrumarMenu()
  var sbm = el('sb-modulos'); if (sbm && window.MutationObserver) new MutationObserver(function () { arrumarMenu() }).observe(sbm, { childList: true })
  // cor da clínica (Configurações › Tema) passa para o menu lateral; a barra fica branca
  var tb = el('topbar')
  function corTema() { var c = tb && tb.style.background; if (c) document.documentElement.style.setProperty('--sb-tema', c) }
  if (tb && window.MutationObserver) new MutationObserver(corTema).observe(tb, { attributes: true, attributeFilter: ['style'] })
  corTema()
  function marcarAtivo(id) {
    document.querySelectorAll('#sidebar .sidebar-item').forEach(function (it) {
      var p = it.getAttribute('data-page') || ((/nav\('([^']+)'\)/.exec(it.getAttribute('onclick') || '') || [])[1])
      it.classList.toggle('active', p === id); it.classList.toggle('ativo', p === id)
    })
  }
  if (typeof window.nav === 'function') {
    var navOrig = window.nav
    window.nav = function (id) {
      var r = navOrig.apply(this, arguments)
      marcarAtivo(id)
      if (id === 'home') renderInicio()
      if (id === 'financeiro') finResumo()
      return r
    }
  }

  if (typeof window.abrirProntuario === 'function') {
    var prOrig = window.abrirProntuario
    window.abrirProntuario = function () { var r = prOrig.apply(this, arguments); marcarAtivo('pacientes'); return r }
  }

  if (typeof window.finTab === 'function') {
    var ftOrig = window.finTab
    window.finTab = function (id) { var r = ftOrig.apply(this, arguments); if (id === 'geral') finResumo(); return r }
  }
  // ── Financeiro › Geral: resumo do mês ───────────────────────
  async function finResumo() {
    var box = el('fin-geral-resumo'); if (!box) return
    var h = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10)
    var d = null
    try { d = await apiData('fin-fluxo', { mes: +h.slice(5, 7), ano: +h.slice(0, 4) }) } catch (e) {}
    if (!d || !d.totais) { box.innerHTML = ''; return }
    var T = d.totais, f = function (v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
    var mes = new Date(h + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long' })
    var k = function (c, t, v, sub, alvo) { return '<div class="fg-k ' + c + '"' + (alvo ? ' onclick="finNavTo(\'' + alvo + '\')"' : '') + '><span>' + t + '</span><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' }
    var html = '<div class="fg-ks">' + k('ent', 'Entradas em ' + mes, f(T.entradas), 'Recebido no caixa', 'fluxocaixa') + k('sai', 'Saídas em ' + mes, f(T.saidas), 'Pago no mês', 'fluxocaixa') +
      k('sal', 'Saldo do mês', f(T.saldo), 'Previsto até o fim: ' + f(T.saldo_previsto), 'fluxocaixa') + k('rec', 'A receber no mês', f(T.a_receber), 'A pagar: ' + f(T.a_pagar), 'contasreceber') + '</div>'
    if (T.atrasado_receber > 0) html += '<div class="fg-alerta">' + IC.alerta + '<div><b>' + f(T.atrasado_receber) + ' em parcelas atrasadas de meses anteriores.</b> Uma mensagem de lembrete hoje ajuda a recuperar esse valor.</div><button class="ini-link" onclick="finNavTo(\'contasreceber\')">Ver contas a receber</button></div>'
    box.innerHTML = html
  }

  // ── Ícones ──────────────────────────────────────────────────
  function ic(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>' }
  var IC = {
    cal: ic('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
    din: ic('<rect x="2.5" y="5.5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M16 15h2.5"/>'),
    graf: ic('<path d="M3.5 20.5h17"/><path d="M6 16l4-5 3.5 3L19 7"/>'),
    doc: ic('<path d="M14.5 3.5H7A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V8.5z"/><path d="M14.5 3.5v5h5M8.5 13h7M8.5 16.5h5"/>'),
    mais: ic('<path d="M12 5v14M5 12h14"/>'),
    user: ic('<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-3.6 4-5.5 8-5.5s7.2 1.9 8 5.5"/>'),
    sino: ic('<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    bolo: ic('<path d="M4 20.5h16v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z"/><path d="M4 16c2 1 3 1 4 0s3-1 4 0 3 1 4 0 3-1 4 0M12 12.5V9M12 6.5c-.8 0-1.3-.7-1-1.5L12 3l1 2c.3.8-.2 1.5-1 1.5z"/>'),
    x: ic('<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>'),
    rel: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    alerta: ic('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/>'),
    ret: ic('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4.5H8"/>'),
    trat: ic('<path d="M9 3.5h6M10 3.5v5L5 17.5a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3L14 8.5v-5"/><path d="M7.5 14h9"/>'),
    seta: ic('<path d="m9 6 6 6-6 6"/>')
  }
  var SUG = {
    sem_confirmacao: { ic: IC.sino, cor: ['#FFF1E6', '#CF4A0C'], t: 'consultas sem confirmação', d: 'Confirme pelo WhatsApp e evite horários vazios.' },
    aniversariantes: { ic: IC.bolo, cor: ['#FDE7F3', '#BE185D'], t: 'aniversariantes', d: 'Mande os parabéns e aproveite para convidar para uma revisão.' },
    cancelamentos: { ic: IC.x, cor: ['#FEE2E2', '#B91C1C'], t: 'desmarcações para remarcar', d: 'Pacientes que desmarcaram e ainda não voltaram para a agenda.' },
    faltas: { ic: IC.rel, cor: ['#FEE2E2', '#B91C1C'], t: 'faltas sem remarcação', d: 'Um contato hoje recupera o horário e o tratamento.' },
    faltas_primeira: { ic: IC.user, cor: ['#E0EAFF', '#1D4ED8'], t: 'faltas na primeira consulta', d: 'Novos pacientes que não vieram: ofereça outro horário.' },
    inadimplencia: { ic: IC.din, cor: ['#FEF3C7', '#92400E'], t: 'pacientes com parcela vencida', d: 'Lembre com cuidado e ofereça a forma de pagamento mais fácil.' },
    orcamentos_abertos: { ic: IC.doc, cor: ['#E7F4EE', '#0B6B4F'], t: 'orçamentos em aberto', d: 'Retome a conversa com quem ainda não aprovou.' },
    tratamento_sem_agendamento: { ic: IC.trat, cor: ['#EDE7FE', '#6D28D9'], t: 'tratamentos sem próxima consulta', d: 'Procedimentos aprovados que ainda não estão na agenda.' },
    alerta_retorno: { ic: IC.ret, cor: ['#E0F2F1', '#0F766E'], t: 'retornos para agendar', d: 'Revisões e manutenções previstas para estes dias.' }
  }
  SUG.followup = { ic: ic('<path d="M20 12a8 8 0 0 1-11.7 7.1L4 20.5l1.4-4.2A8 8 0 1 1 20 12z"/><path d="M8.5 11h7M8.5 14h4"/>'), cor: ['#E0F2F1', '#0F766E'] }
  SUG.inativos = { ic: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.3 3.2-5 6.5-5s5.9 1.7 6.5 5"/><path d="M16.5 8.5h5"/>'), cor: ['#F1F5F4', '#475569'] }
  window.KLINOV_SUG = SUG
  var MODS = [['agenda', 'Agenda', IC.cal], ['pacientes', 'Pacientes', IC.user], ['financeiro', 'Financeiro', IC.din], ['crc', 'CRC', IC.sino], ['relatorios', 'Relatórios', IC.graf], ['dashboard', 'Dashboard', IC.graf]]
  var CORES = ['#0B6B4F', '#2563EB', '#CF4A0C', '#7C3AED', '#DB2777', '#0E7490', '#B45309', '#475569']
  var STROT = { agendado: 'A confirmar', confirmado: 'Confirmado', em_espera: 'Na recepção', em_atendimento: 'Em atendimento', atendido: 'Atendido', atrasado: 'Atrasado', faltou: 'Faltou', desmarcado: 'Desmarcado', cancelado: 'Cancelado' }

  function hojeISO() { var d = new Date(Date.now() - 4 * 3600e3); return d.toISOString().slice(0, 10) }
  function brl(v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }
  function hora(dt) { return String(dt || '').slice(11, 16) }
  function saudacao() { var h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }
  function primeiroNome() { var n = (window.KLINOV_USER && KLINOV_USER.nome) || ''; n = n.trim().split(/\s+/)[0] || ''; return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : '' }
  async function pega(rota, p) { try { var d = await apiData(rota, p || {}); return d && d.success !== false ? d : null } catch (e) { return null } }

  var INI = { filtro: 'todos', dados: null, carregando: false }

  function esqueleto() {
    var sk = '<div class="ini-sk" style="width:60%"></div><div class="ini-sk"></div><div class="ini-sk" style="width:80%"></div>'
    return '<div class="ini">' + topo() +
      '<div class="ini-kpis">' + [0, 1, 2, 3].map(function () { return '<div class="ini-kpi">' + sk + '</div>' }).join('') + '</div>' +
      '<div class="ini-grade"><div class="ini-box">' + sk + sk + '</div><div class="ini-box">' + sk + '</div></div></div>'
  }
  function topo() {
    var dt = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); dt = dt.charAt(0).toUpperCase() + dt.slice(1)
    var nome = primeiroNome()
    return '<div class="ini-topo"><div><div class="ini-data">' + esc(dt) + '</div><div class="ini-ola">' + saudacao() + (nome ? ', ' + esc(nome) : '') + '</div>' +
      '<div class="ini-sub">Este é o resumo da clínica hoje: agenda, números do mês e o que vale a pena fazer agora.</div></div>' +
      '<div class="ini-acoes"><button class="ini-bt" onclick="nav(\'pacientes\')">' + IC.user + 'Pacientes</button>' +
      '<button class="ini-bt cta" id="ini-novo-ag">' + IC.mais + 'Novo agendamento</button></div></div>'
  }

  async function renderInicio() {
    var pg = el('p-home'); if (!pg || !window.KLINOV_USER) return
    if (!pg.querySelector('.ini')) pg.innerHTML = esqueleto()
    if (INI.carregando) return
    INI.carregando = true
    var hoje = hojeISO(), mes = +hoje.slice(5, 7), ano = +hoje.slice(0, 4)
    var mesAnt = mes === 1 ? 12 : mes - 1, anoAnt = mes === 1 ? ano - 1 : ano
    var r = await Promise.all([pega('agenda-view', { data: hoje }), pega('dashboard'), pega('fin-fluxo', { mes: mes, ano: ano }), pega('fin-fluxo', { mes: mesAnt, ano: anoAnt }), pega('crc-filas'), pega('profissionais')])
    INI.carregando = false
    INI.dados = { ag: r[0], dash: r[1], fin: r[2], finAnt: r[3], crc: r[4], profs: r[5], hoje: hoje }
    desenhar()
  }

  function corProf(id) {
    var d = INI.dados, lista = (d.profs && d.profs.data) || (d.ag && d.ag.profissionais) || []
    for (var i = 0; i < lista.length; i++) if (String(lista[i].id) === String(id)) return lista[i].cor_agenda || CORES[i % CORES.length]
    return '#8A9590'
  }

  function kpis() {
    var d = INI.dados, ags = ((d.ag && d.ag.agendamentos) || []).filter(function (a) { return a.status !== 'desmarcado' && a.status !== 'cancelado' })
    var conf = ags.filter(function (a) { return ['confirmado', 'em_espera', 'em_atendimento', 'atendido'].indexOf(a.status) >= 0 }).length
    var pend = ags.filter(function (a) { return a.status === 'agendado' }).length
    var pct = ags.length ? Math.round(conf / ags.length * 100) : 0
    var k1 = '<div class="ini-kpi" onclick="nav(\'agenda\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.cal + '</span>Consultas hoje</div>' +
      '<div class="ini-kpi-v">' + ags.length + '</div><div class="ini-kpi-t">' + conf + ' confirmadas' + (pend ? ' · ' + pend + ' a confirmar' : '') + '</div>' +
      '<div class="ini-barra" title="' + pct + '% confirmadas"><i style="width:' + pct + '%"></i></div></div>'

    var k2
    if (d.fin && d.fin.totais) {
      var ent = d.fin.totais.entradas, dia = +d.hoje.slice(8), antAte = 0
      if (d.finAnt && d.finAnt.dias) d.finAnt.dias.forEach(function (x) { if (x.dia <= dia) antAte += Number(x.entradas) || 0 })
      var vari = antAte ? Math.round((ent - antAte) / antAte * 100) : null
      k2 = '<div class="ini-kpi lar sp" onclick="nav(\'financeiro\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.din + '</span>Recebido no mês</div>' +
        '<div class="ini-kpi-v">' + brl(ent) + '</div><div class="ini-kpi-t">' + (vari == null ? 'Entradas registradas no caixa' : '<span class="' + (vari >= 0 ? 'ini-up' : 'ini-down') + '">' + (vari >= 0 ? '▲ ' : '▼ ') + Math.abs(vari) + '%</span> vs. mês passado') + '</div>' + spark((function () { var ac = 0; return (d.fin.dias || []).filter(function (x) { return x.dia <= dia }).map(function (x) { ac += Number(x.entradas) || 0; return ac }) })(), '#CF4A0C') + '</div>'
    } else k2 = '<div class="ini-kpi lar" onclick="nav(\'financeiro\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.din + '</span>Financeiro</div><div class="ini-kpi-v">—</div><div class="ini-kpi-t">Abra o financeiro para ver o mês</div></div>'

    var k3
    var res = d.dash && d.dash.resumo, serie = serieMeses()
    if (res) {
      var vals = serie.map(function (x) { return Number(x.total) || 0 }), ant = vals.length > 1 ? vals[vals.length - 2] : 0
      k3 = '<div class="ini-kpi azul sp" onclick="nav(\'relatorios\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.graf + '</span>Consultas no mês</div>' +
        '<div class="ini-kpi-v">' + (res.agendamentos_mes || 0) + '</div><div class="ini-kpi-t">' + (ant ? 'Mês passado: ' + ant + ' consultas' : 'Agendadas e realizadas') + '</div>' + spark(vals, '#2563EB') + '</div>'
    } else k3 = '<div class="ini-kpi azul" onclick="nav(\'agenda\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.graf + '</span>Consultas no mês</div><div class="ini-kpi-v">—</div><div class="ini-kpi-t">Sem acesso ao resumo</div></div>'

    var orc = 0, retomar = 0
    ;((d.crc && d.crc.filas) || []).forEach(function (f) { if (f.id === 'orcamentos_abertos') orc = f.total || 0; if (f.ativo && f.total) retomar += f.total })
    var k4 = '<div class="ini-kpi roxo" onclick="nav(\'crc\')"><div class="ini-kpi-h"><span class="ini-kpi-ic">' + IC.sino + '</span>Contatos sugeridos</div>' +
      '<div class="ini-kpi-v">' + retomar + '</div><div class="ini-kpi-t">' + (orc ? orc + ' com orçamento em aberto' : 'Pacientes para contatar hoje') + '</div></div>'
    return '<div class="ini-kpis">' + k1 + k2 + k3 + k4 + '</div>'
  }

  function serieMeses() {
    var mesAtual = INI.dados.hoje.slice(0, 7)
    return ((INI.dados.dash && INI.dados.dash.agendamentos_por_mes) || []).filter(function (x) { return String(x.mes) <= mesAtual }).slice(-6)
  }
  function spark(vals, cor) {
    if (!vals || vals.length < 2) return ''
    var w = 96, h = 34, max = Math.max.apply(null, vals) || 1, min = Math.min.apply(null, vals)
    var pts = vals.map(function (v, i) { return [i / (vals.length - 1) * w, h - 3 - (v - min) / ((max - min) || 1) * (h - 6)] })
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1) }).join(' ')
    var gid = 'sg' + cor.slice(1)
    return '<svg class="ini-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + cor + '" stop-opacity=".22"/><stop offset="1" stop-color="' + cor + '" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + line + ' L' + w + ' ' + h + ' L0 ' + h + 'Z" fill="url(#' + gid + ')"/><path d="' + line + '" fill="none" stroke="' + cor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  }

  function agendaHoje() {
    var d = INI.dados, todos = ((d.ag && d.ag.agendamentos) || []).slice().sort(function (a, b) { return String(a.data_hora).localeCompare(String(b.data_hora)) })
    var profs = {}
    todos.forEach(function (a) { if (a.profissional_id) profs[a.profissional_id] = profs[a.profissional_id] || { nome: a.profissional_nome || 'Profissional', n: 0 }; if (a.profissional_id) profs[a.profissional_id].n++ })
    var chips = '<div class="ini-filtros"><button class="ini-fil' + (INI.filtro === 'todos' ? ' on' : '') + '" data-f="todos">Todos<b>' + todos.length + '</b></button>' +
      Object.keys(profs).map(function (id) { var nm = profs[id].nome.replace(/^(Dra?\.)\s+/, '$1 ').split(' ').slice(0, 2).join(' '); return '<button class="ini-fil' + (String(INI.filtro) === id ? ' on' : '') + '" data-f="' + id + '"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + corProf(id) + ';margin-right:6px"></span>' + esc(nm) + '<b>' + profs[id].n + '</b></button>' }).join('') + '</div>'
    var lista = INI.filtro === 'todos' ? todos : todos.filter(function (a) { return String(a.profissional_id) === String(INI.filtro) })
    var agora = new Date(Date.now() - 4 * 3600e3).toISOString().slice(11, 16), marcou = false
    var itens = lista.map(function (a) {
      var h = hora(a.data_hora), passou = h < agora && ['atendido', 'faltou', 'desmarcado'].indexOf(a.status) >= 0, linha = ''
      if (!marcou && h >= agora) { marcou = true; linha = '<div class="ini-agora">Agora · ' + agora + '</div>' }
      var st = a.status || 'agendado'
      return linha + '<div class="ini-ag-i' + (passou ? ' passou' : '') + '" data-ag="' + esc(a.id) + '">' +
        '<div class="ini-ag-h">' + esc(h) + '<small>' + esc(a.hora_fim ? 'até ' + String(a.hora_fim).slice(0, 5) : '') + '</small></div>' +
        '<span class="ini-ag-cor" style="background:' + corProf(a.profissional_id) + '"></span>' +
        '<div style="min-width:0"><div class="ini-ag-n">' + esc(a.paciente_nome || 'Paciente') + '</div><div class="ini-ag-p">' + esc([a.procedimento || a.tipo, a.profissional_nome].filter(Boolean).join(' · ')) + '</div></div>' +
        '<span class="ini-st ' + esc(st) + '">' + esc(STROT[st] || st) + '</span></div>'
    }).join('')
    var vazio = '<div class="ini-vazio"><b>Agenda livre hoje</b>Nenhuma consulta marcada' + (INI.filtro === 'todos' ? '' : ' para este profissional') + '. Que tal preencher com os contatos sugeridos ao lado?</div>'
    return '<div class="ini-box"><div class="ini-box-h"><div><div class="ini-box-t">Agenda de hoje</div><div class="ini-box-s">Clique em uma consulta para abrir a agenda</div></div><button class="ini-link" onclick="nav(\'agenda\')">Ver agenda completa</button></div>' +
      (todos.length ? chips : '') + '<div class="ini-ag">' + (itens || vazio) + '</div></div>'
  }

  function sugestoes() {
    var d = INI.dados, filas = ((d.crc && d.crc.filas) || []).filter(function (f) { return f.ativo !== false && f.total > 0 && SUG[f.id] })
    filas.sort(function (a, b) { return Object.keys(SUG).indexOf(a.id) - Object.keys(SUG).indexOf(b.id) })
    var corpo = filas.slice(0, 6).map(function (f) {
      var s = SUG[f.id]
      return '<div class="ini-sug-i" data-fila="' + esc(f.id) + '"><span class="ini-sug-ic" style="background:' + s.cor[0] + ';color:' + s.cor[1] + '">' + s.ic + '</span>' +
        '<div style="min-width:0"><div class="ini-sug-t">' + f.total + ' ' + esc(s.t) + '</div><div class="ini-sug-d">' + esc(s.d) + '</div></div>' +
        '<div><span class="ini-sug-go">Resolver ›</span></div></div>'
    }).join('')
    if (!d.crc) corpo = '<div class="ini-vazio">As sugestões aparecem para quem tem acesso ao CRC.</div>'
    else if (!corpo) corpo = '<div class="ini-vazio"><b>Tudo em dia</b>Nenhum paciente esperando contato agora.</div>'
    return '<div class="ini-box"><div class="ini-box-h"><div><div class="ini-box-t">Sugestões para hoje</div><div class="ini-box-s">Quem contatar para manter a agenda cheia</div></div><button class="ini-link" onclick="nav(\'crc\')">Abrir CRC</button></div><div class="ini-sug">' + corpo + '</div></div>'
  }

  function grafico() {
    var serie = serieMeses()
    if (serie.length < 2) return ''
    var W = 520, H = 190, pl = 8, pb = 26, pt = 18, n = serie.length, max = Math.max.apply(null, serie.map(function (x) { return Number(x.total) || 0 })) || 1
    var bw = (W - pl * 2) / n, MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
    var bars = serie.map(function (x, i) {
      var v = Number(x.total) || 0, bh = (H - pb - pt) * v / max, xx = pl + i * bw + bw * .2, yy = H - pb - bh, ult = i === n - 1
      return '<rect x="' + xx.toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + (bw * .6).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="6" fill="' + (ult ? '#0B6B4F' : '#CDEBDD') + '"/>' +
        '<text x="' + (xx + bw * .3).toFixed(1) + '" y="' + (yy - 6).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + (ult ? '#0F1F1A' : '#5F6B66') + '">' + v + '</text>' +
        '<text x="' + (xx + bw * .3).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#5F6B66">' + MES[(+String(x.mes).slice(5, 7) || 1) - 1] + '</text>'
    }).join('')
    return '<div class="ini-box"><div class="ini-box-h"><div><div class="ini-box-t">Consultas por mês</div><div class="ini-box-s">Últimos ' + n + ' meses</div></div><button class="ini-link" onclick="nav(\'relatorios\')">Relatórios</button></div>' +
      '<div class="ini-graf"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Consultas por mês">' + bars + '</svg></div></div>'
  }

  function atalhos() {
    return '<div class="ini-box"><div class="ini-box-h"><div class="ini-box-t">Acesso rápido</div></div><div class="ini-mods">' +
      MODS.map(function (m) { return '<div class="ini-mod" onclick="nav(\'' + m[0] + '\')"><span class="ini-mod-ic">' + m[2] + '</span><span class="ini-mod-t">' + m[1] + '</span></div>' }).join('') + '</div></div>'
  }

  function desenhar() {
    var pg = el('p-home'); if (!pg || !INI.dados) return
    pg.innerHTML = '<div class="ini">' + topo() + kpis() + '<div class="ini-grade"><div class="ini-col">' + agendaHoje() + '</div><div class="ini-col">' + sugestoes() + grafico() + atalhos() + '</div></div></div>'
    pg.querySelectorAll('.ini-fil').forEach(function (b) { b.onclick = function () { INI.filtro = this.getAttribute('data-f'); desenhar() } })
    pg.querySelectorAll('[data-ag]').forEach(function (it) { it.onclick = function () { nav('agenda') } })
    pg.querySelectorAll('[data-fila]').forEach(function (it) { it.onclick = function () { var f = this.getAttribute('data-fila'); nav('crc'); setTimeout(function () { if (window.abrirFilaCrc) window.abrirFilaCrc(f) }, 350) } })
    var ag = pg.querySelector('.ini-ag'), ag0 = pg.querySelector('.ini-agora')
    if (ag && ag0) ag.scrollTop = Math.max(0, ag0.offsetTop - ag.offsetTop - 120)
    var nb = el('ini-novo-ag'); if (nb) nb.onclick = function () { if (window.openNovaConsulta) window.openNovaConsulta(); else nav('agenda') }
  }
  window.renderInicio = renderInicio

  // ── Gráficos (Chart.js): mesma fonte e paleta do tema ───────
  function temaGraficos() {
    if (!window.Chart || Chart._klinovTema) return
    Chart._klinovTema = true
    var MAPA = {
      '#2E7D32': '#12805C', '#2E7D52': '#12805C', '#43A047': '#12805C', '#4CAF50': '#34B27B', '#1B5E3B': '#0B6B4F', '#034030': '#0B6B4F', '#66BB6A': '#34B27B', '#81C784': '#86D6AE', '#A5D6A7': '#CDEBDD',
      '#E65100': '#F06A1D', '#FF6D00': '#FF8A3D', '#F57C00': '#F06A1D', '#FF9800': '#FFA94D', '#FFB74D': '#FFC48A',
      '#1976D2': '#2563EB', '#1565C0': '#2563EB', '#2196F3': '#3B82F6', '#64B5F6': '#93C5FD', '#42A5F5': '#60A5FA',
      '#D32F2F': '#E04848', '#C62828': '#E04848', '#F44336': '#EF6B6B', '#E53935': '#E04848',
      '#9C27B0': '#8B5CF6', '#7B1FA2': '#7C3AED', '#00695C': '#0F766E', '#9E9E9E': '#A3AEA9', '#757575': '#7C8883', '#E0E0E0': '#E3E8E6'
    }
    function troca(c) { if (typeof c !== 'string') return Array.isArray(c) ? c.map(troca) : c; var k = c.trim().toUpperCase(); return MAPA[k] || c }
    try {
      Chart.defaults.font.family = "'Inter', system-ui, sans-serif"
      Chart.defaults.font.size = 12
      Chart.defaults.color = '#5F6B66'
      Chart.defaults.borderColor = '#EEF2F0'
      Chart.defaults.plugins.legend.labels.usePointStyle = true
      Chart.defaults.plugins.legend.labels.boxWidth = 8
      Chart.defaults.plugins.legend.labels.boxHeight = 8
      Chart.defaults.plugins.tooltip.backgroundColor = '#0F1F1A'
      Chart.defaults.plugins.tooltip.padding = 10
      Chart.defaults.plugins.tooltip.cornerRadius = 8
      Chart.defaults.plugins.tooltip.titleFont = { weight: '600' }
      Chart.defaults.elements.bar.borderRadius = 6
      Chart.defaults.elements.line.tension = .35
      Chart.defaults.elements.line.borderWidth = 2.5
      Chart.defaults.elements.point.radius = 3
      Chart.defaults.elements.arc.borderWidth = 2
      Chart.register({ id: 'klinovPaleta', beforeUpdate: function (ch) {
        ((ch.config.data && ch.config.data.datasets) || []).forEach(function (ds) {
          ['backgroundColor', 'borderColor', 'pointBackgroundColor', 'hoverBackgroundColor'].forEach(function (k) { if (ds[k]) ds[k] = troca(ds[k]) })
          if (ch.config.type === 'bar' && ds.borderRadius == null) ds.borderRadius = 6
          if (ch.config.type === 'bar' && ds.maxBarThickness == null) ds.maxBarThickness = 36
        })
      } })
    } catch (e) {}
  }
  temaGraficos()
  window.addEventListener('load', temaGraficos)

  // primeira abertura: espera o login terminar e a tela Início estar ativa
  var tent = 0
  var t = setInterval(function () {
    tent++
    if (window.KLINOV_USER && el('p-home') && el('p-home').classList.contains('active')) { clearInterval(t); marcarAtivo('home'); renderInicio() }
    else if (window.KLINOV_USER && window.curPage && window.curPage !== 'home') { clearInterval(t); marcarAtivo(window.curPage) }
    else if (tent > 600) clearInterval(t)
  }, 100)
})()
