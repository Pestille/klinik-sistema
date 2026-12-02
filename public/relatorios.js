// public/relatorios.js — Relatórios, metas e dashboard analítico (Fase 7)
// Klinov — Campo Grande, MS
//
// Substitui as telas antigas do app.html: Relatórios (#/relatorios[/id]),
// Metas (loadMetas) e Dashboard analítico (loadAnalytics). Os relatórios vêm
// prontos do servidor (relatorios-catalogo / relatorio) e a tela é genérica.
;(function () {
  'use strict'

  // Paleta categórica validada (azul, laranja, verde, vermelho) — sempre com legenda
  var COR = { azul: '#1565C0', laranja: '#E65100', verde: '#2E7D52', vermelho: '#C62828', cinza: '#BDBDBD' }
  var RL = { catalogo: null, atual: null, f: {}, dados: null, aberta: {} }

  function el(id) { return document.getElementById(id) }
  function esc(s) { return escHtml(s == null ? '' : s) }
  function moeda(v) { var n = Number(v || 0); return (n < 0 ? '- ' : '') + 'R$ ' + Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') }
  function numero(v) { return Number(v || 0).toLocaleString('pt-BR') }
  function pctf(v) { return String(Math.round(Number(v || 0) * 10) / 10).replace('.', ',') + '%' }
  function br(d) { if (!d) return ''; var p = String(d).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : d }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  function fmt(v, tipo) {
    if (v == null || v === '') return tipo === 'moeda' || tipo === 'num' ? '' : '—'
    if (tipo === 'moeda') return moeda(v)
    if (tipo === 'num') return numero(v)
    if (tipo === 'pct') return pctf(v)
    if (tipo === 'data') return br(v)
    return String(v)
  }
  function isAdmin() { return (KLINOV_USER && KLINOV_USER.perfil === 'admin') || ST.perfil === 'admin' }
  function pode(r) { return isAdmin() || !ST.permissoes || ST.permissoes[r] === 1 }
  function faixas() {
    var h = new Date(), y = h.getFullYear(), m = h.getMonth()
    return [['mes', 'Este mês', ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))], ['mes_passado', 'Mês passado', ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))],
      ['3m', 'Últimos 3 meses', ymd(new Date(y, m - 2, 1)), ymd(new Date(y, m + 1, 0))], ['ano', 'Este ano', y + '-01-01', y + '-12-31'], ['ano_passado', 'Ano passado', (y - 1) + '-01-01', (y - 1) + '-12-31']]
  }

  // ════════════════════════════════════════════════════════════════
  // RELATÓRIOS
  // ════════════════════════════════════════════════════════════════
  async function abrirRelatorios(id) {
    var pg = el('p-relatorios'); if (!pg) return
    if (!RL.catalogo) {
      pg.innerHTML = '<div class="gpage-header"><div><div class="gpage-title">Relatórios</div></div></div><div class="gpage-body"><div class="fn-sk"></div></div>'
      var d = await apiData('relatorios-catalogo', {}).catch(function (e) { return { success: false, error: e.message } })
      if (!d.success) { pg.innerHTML = '<div class="gpage-body"><div class="ag-err">' + esc(d.error || 'Erro') + '</div></div>'; return }
      RL.catalogo = d
    }
    var cat = RL.catalogo
    if (!id) { var p = (location.hash || '').replace(/^#\/?/, '').split('/'); if (p[0] === 'relatorios' && p[1]) id = p[1] }
    var atual = cat.relatorios.filter(function (r) { return r.id === id })[0] || null
    RL.atual = atual
    if (atual) RL.aberta[atual.cat] = true
    var ICONE = { 'Agendamentos': 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10zM5 8V6h14v2H5z', 'Estoque': 'M20 8h-3V4H7v4H4a2 2 0 0 0-2 2v10h20V10a2 2 0 0 0-2-2zM9 6h6v2H9V6zm11 12H4v-8h16v8z', 'Financeiro': 'M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z', 'Geral': 'M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z', 'Pacientes': 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z', 'Tratamentos': 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z' }
    var cats = cat.categorias.slice().sort(function (a, b) { return a.localeCompare(b, 'pt-BR') })
    pg.innerHTML = '<div class="rl-wrap"><aside class="rl-menu" id="rl-menu"><div class="rl-menu-h">Relatórios</div>' +
      cats.map(function (c) {
        var rs = cat.relatorios.filter(function (r) { return r.cat === c })
        if (!rs.length) return ''
        return '<div class="rl-cat' + (RL.aberta[c] ? ' aberta' : '') + '"><button type="button" class="rl-cat-h" data-cat="' + esc(c) + '" aria-expanded="' + (RL.aberta[c] ? 'true' : 'false') + '"><svg class="rl-cat-i" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + (ICONE[c] || ICONE.Geral) + '"/></svg><b>' + esc(c) + '</b><svg class="rl-seta" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z"/></svg></button><div class="rl-cat-b">' +
          rs.map(function (r) { return '<a class="rl-item' + (atual && atual.id === r.id ? ' on' : '') + '" data-rel="' + r.id + '">' + esc(r.nome) + '</a>' }).join('') + '</div></div>'
      }).join('') + '</aside><section class="rl-main" id="rl-main"></section></div>'
    pg.querySelectorAll('[data-cat]').forEach(function (h) { h.onclick = function () { var c = this.getAttribute('data-cat'); RL.aberta[c] = !RL.aberta[c]; this.parentNode.classList.toggle('aberta'); this.setAttribute('aria-expanded', RL.aberta[c] ? 'true' : 'false') } })
    pg.querySelectorAll('[data-rel]').forEach(function (a) { a.onclick = function () { var rid = this.getAttribute('data-rel'); if (typeof setRouteHash === 'function') setRouteHash('relatorios/' + rid); abrirRelatorios(rid) } })
    if (!atual) {
      el('rl-main').innerHTML = '<div class="rl-topo"><span class="gpage-title">Relatórios</span><span class="gpage-sub">Acompanhe métricas com relatórios da clínica.</span></div>' +
        '<div class="rl-vazio"><svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="46" fill="var(--orange-light)"/><rect x="24" y="30" width="30" height="40" rx="4" fill="#fff" stroke="var(--orange)" stroke-width="2.5"/><rect x="42" y="24" width="30" height="40" rx="4" fill="#fff" stroke="var(--orange)" stroke-width="2.5"/><path d="M49 52v-8M56 52V40M63 52v-5" stroke="var(--orange)" stroke-width="3" stroke-linecap="round"/><path d="M30 60h18M30 54h8" stroke="var(--orange)" stroke-width="2.5" stroke-linecap="round"/></svg>' +
        '<div class="rl-vazio-t">Aqui você encontra os relatórios da sua clínica.</div><div class="rl-vazio-s">Para explorar os dados do seu negócio, selecione um relatório ao lado.</div></div>'
      return
    }
    desenharFiltros(atual)
  }

  async function desenharFiltros(r) {
    var F = RL.f[r.id] = RL.f[r.id] || { faixa: 'mes', de: faixas()[0][2], ate: faixas()[0][3], profissional_id: '', status: '', dias_min: r.id === 'tr-orto-controle' ? 60 : 180 }
    var profs = []
    if (r.filtros.indexOf('profissional') >= 0) { try { profs = ((await apiData('profissionais')).data || []).filter(function (p) { return p.ativo !== 0 }) } catch (e) {} }
    var STATUS = {
      status_agenda: [['', 'Todas'], ['agendado', 'Agendado'], ['confirmado', 'Confirmado'], ['atendido', 'Atendido'], ['faltou', 'Faltou'], ['desmarcado', 'Desmarcado']],
      status_conta: [['', 'Todas'], ['aberta', 'Em aberto'], ['paga', 'Pagas']],
      status_orcamento: [['', 'Todas'], ['aberto', 'Em aberto'], ['aprovado', 'Aprovado'], ['reprovado', 'Reprovado'], ['desaprovado', 'Desaprovado']],
      status_parcela: [['', 'Todas'], ['vencido', 'Vencidas'], ['a_vencer', 'A vencer'], ['pago', 'Pagas']],
      status_orto: [['', r.id === 'tr-orto-controle' ? 'Em tratamento' : 'Todas'], ['avaliacao', 'Em avaliação'], ['tratamento', 'Em tratamento'], ['suspenso', 'Suspenso'], ['finalizado', 'Finalizado']],
      status_etapa: [['', 'Todas'], ['prevista', 'Previstas'], ['atrasada', 'Atrasadas'], ['feita', 'Feitas']],
      status_plano: [['', 'Todos'], ['aberto', 'Em Aberto'], ['pago', 'Pago'], ['vencido', 'Vencido'], ['cancelado', 'Cancelado']]
    }
    var stKey = r.filtros.filter(function (x) { return STATUS[x] })[0]
    el('rl-main').innerHTML = '<div class="fn-head"><div><div class="gpage-title">' + esc(r.nome) + '</div><div class="gpage-sub">' + esc(r.cat) + ' · ' + esc(r.desc) + '</div></div>' +
      '<div class="fn-acoes rl-acoes"><button class="btn" id="rl-print" disabled>Imprimir</button><button class="btn" id="rl-csv" disabled>Exportar</button></div></div>' +
      '<div class="fn-filtros">' +
        (r.filtros.indexOf('periodo') >= 0 ? '<div class="ag-f"><label>' + esc(r.rotulo_periodo || 'Período') + '</label><select class="ag-in" id="rl-faixa">' + faixas().map(function (x) { return '<option value="' + x[0] + '"' + (F.faixa === x[0] ? ' selected' : '') + '>' + x[1] + '</option>' }).join('') + '<option value="custom"' + (F.faixa === 'custom' ? ' selected' : '') + '>Personalizado</option></select></div>' +
          '<div class="ag-f"><label>De</label><input class="ag-in" type="date" id="rl-de" value="' + F.de + '"></div><div class="ag-f"><label>Até</label><input class="ag-in" type="date" id="rl-ate" value="' + F.ate + '"></div>' : '') +
        (r.filtros.indexOf('profissional') >= 0 ? '<div class="ag-f"><label>Profissional</label><select class="ag-in" id="rl-prof"><option value="">Todos</option>' + profs.map(function (p) { return '<option value="' + p.id + '"' + (String(F.profissional_id) === String(p.id) ? ' selected' : '') + '>' + esc(p.nome) + '</option>' }).join('') + '</select></div>' : '') +
        (stKey ? '<div class="ag-f"><label>Situação</label><select class="ag-in" id="rl-st">' + STATUS[stKey].map(function (x) { return '<option value="' + x[0] + '"' + (F.status === x[0] ? ' selected' : '') + '>' + x[1] + '</option>' }).join('') + '</select></div>' : '') +
        (r.selects || []).map(function (sx) { return '<div class="ag-f"><label for="rl-x-' + sx.k + '">' + esc(sx.rotulo) + '</label><select class="ag-in" id="rl-x-' + sx.k + '">' + sx.opcoes.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String((F.x || {})[sx.k] == null ? sx.opcoes[0][0] : F.x[sx.k]) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>' }).join('') + '</select></div>' }).join('') +
        (r.filtros.indexOf('dias_min') >= 0 ? '<div class="ag-f"><label>Sem vir há pelo menos (dias)</label><input class="ag-in" type="number" min="0" id="rl-dias" value="' + F.dias_min + '"></div>' : '') +
        '<div class="ag-f fn-f-btn"><label>&nbsp;</label><button class="btn btn-primary" id="rl-ok">Listar</button></div></div>' +
      '<div id="rl-res"><div class="pc-vazio" style="padding:40px 0">Ajuste os filtros e clique em Listar.</div></div>'
    if (el('rl-faixa')) el('rl-faixa').onchange = function () { var x = faixas().filter(function (k) { return k[0] === el('rl-faixa').value })[0]; if (x) { el('rl-de').value = x[2]; el('rl-ate').value = x[3] } }
    ;['rl-de', 'rl-ate'].forEach(function (i) { if (el(i)) el(i).onchange = function () { el('rl-faixa').value = 'custom' } })
    el('rl-ok').onclick = function () {
      if (el('rl-faixa')) { F.faixa = el('rl-faixa').value; F.de = el('rl-de').value; F.ate = el('rl-ate').value }
      if (el('rl-prof')) F.profissional_id = el('rl-prof').value
      if (el('rl-st')) F.status = el('rl-st').value
      if (el('rl-dias')) F.dias_min = el('rl-dias').value
      F.x = {}; (r.selects || []).forEach(function (sx) { F.x[sx.k] = el('rl-x-' + sx.k).value })
      listar(r, F)
    }
    listar(r, F)
  }

  async function listar(r, F) {
    var res = el('rl-res'); if (!res) return
    res.innerHTML = '<div class="fn-sk"></div><div class="fn-sk" style="height:220px"></div>'
    var d = await apiData('relatorio', Object.assign({ id: r.id, de: F.de, ate: F.ate, profissional_id: F.profissional_id, status: F.status, dias_min: F.dias_min }, F.x || {})).catch(function (e) { return { success: false, error: e.message } })
    if (RL.atual !== r || !el('rl-res')) return
    if (!d.success) { res.innerHTML = '<div class="ag-err">' + esc(d.error || 'Erro') + '</div>'; return }
    RL.dados = d
    var cols = d.colunas || [], linhas = d.linhas || []
    var g = grafico(d)
    res.innerHTML = '<div class="rl-periodo">' + (r.filtros.indexOf('periodo') >= 0 ? (r.rotulo_periodo || 'Período') + ': ' + br(d.de) + ' a ' + br(d.ate) + ' · ' : '') + numero(linhas.length) + ' linha(s)' + (d.cortado ? ' (mostrando as 5.000 primeiras)' : '') + '</div>' +
      (d.resumo && d.resumo.length ? '<div class="fn-kpis rl-kpis">' + d.resumo.map(function (k) { return '<div class="pc-box fn-kpi"><div class="pc-box-h" style="margin-bottom:8px">' + esc(k.rotulo) + '</div><div class="fn-kpi-v">' + fmt(k.valor, k.tipo) + '</div></div>' }).join('') + '</div>' : '') +
      g +
      (linhas.length ? '<div class="pc-box" style="padding:0"><div class="oc-scroll"><table class="pc-tbl rl-tbl"><thead><tr>' + cols.map(function (c) { return '<th' + (/moeda|num|pct/.test(c.tipo) ? ' style="text-align:right"' : '') + '>' + esc(c.t) + '</th>' }).join('') + '</tr></thead><tbody>' +
        linhas.map(function (l) { return '<tr' + (l._destaque ? ' class="rl-dest"' : '') + '>' + cols.map(function (c, ci) { return celula(l, c, ci === 0 ? l._nivel : null) }).join('') + '</tr>' }).join('') + '</tbody>' +
        (d.totais ? '<tfoot><tr>' + cols.map(function (c, i) { return i === 0 ? '<td><b>Total</b></td>' : '<td' + (/moeda|num|pct/.test(c.tipo) ? ' class="fn-num"' : '') + '><b>' + (d.totais[c.k] != null ? fmt(d.totais[c.k], c.tipo) : '') + '</b></td>' }).join('') + '</tr></tfoot>' : '') +
        '</table></div></div>' : '<div class="pc-vazio" style="padding:40px 0">Nada encontrado com esses filtros.</div>')
    res.querySelectorAll('[data-pac]').forEach(function (a) { a.onclick = function () { abrirProntuario('', +this.getAttribute('data-pac')) } })
    el('rl-csv').disabled = !linhas.length; el('rl-print').disabled = !linhas.length
    el('rl-csv').onclick = function () { exportar(r, d) }
    el('rl-print').onclick = function () { imprimir(r, d) }
  }
  // Situações viram badges coloridos (verde = concluído, laranja = pendente,
  // vermelho = problema, cinza = neutro), em qualquer relatório
  var BADGE_OK = /^(atendido|pago|paga|aprovado|confirmado|ativo|recebido|conclu|remarcou|sim|dentro)/i
  var BADGE_ERR = /^(faltou|falta|vencid|inadimpl|glosado|reprovado|cancelad|desmarcad|erro|nao |não |atras)/i
  var BADGE_PEND = /^(pendente|em espera|em atendimento|em an[aá]lise|aguard|faturado|aberto|parcial|solicitado)/i
  function badgeSituacao(v) {
    var t = String(v == null ? '' : v).trim()
    if (!t || t === '—') return null
    var cls = BADGE_OK.test(t) ? 'ok' : BADGE_ERR.test(t) ? 'err' : BADGE_PEND.test(t) ? 'pend' : 'off'
    return '<span class="pc-badge ' + cls + '">' + esc(t) + '</span>'
  }
  function celula(l, c, nivel) {
    var v = l[c.k], num = /moeda|num|pct/.test(c.tipo)
    if (l._limpo && (v == null || v === '')) return '<td></td>'
    if (nivel != null) return '<td style="padding-left:' + (16 + nivel * 16) + 'px;white-space:nowrap">' + esc(fmt(v, c.tipo)) + '</td>'
    if (c.tipo === 'paciente') return '<td>' + (l.paciente_id ? '<a class="fn-pac" data-pac="' + l.paciente_id + '">' + esc(v || 'Paciente') + '</a>' : esc(v || '—')) + '</td>'
    if (/^(situa[cç][aã]o|status)$/i.test(c.t || '') && c.tipo !== 'moeda') {
      var bg = badgeSituacao(fmt(v, c.tipo))
      if (bg) return '<td>' + bg + '</td>'
    }
    return '<td' + (num ? ' class="fn-num' + (c.tipo === 'moeda' && Number(v) < 0 ? ' rl-neg' : '') + '"' : '') + '>' + esc(fmt(v, c.tipo)) + '</td>'
  }
  function grafico(d) {
    if (!d.grafico) return ''
    var dados = d.grafico.dados || (d.linhas || []).map(function (l) { return { rotulo: l[d.grafico.rotulo], valor: Number(l[d.grafico.valor]) || 0 } })
    dados = dados.filter(function (x) { return x.valor }).slice(0, 12)
    if (dados.length < 2) return ''
    var col = (d.colunas || []).filter(function (c) { return c.k === d.grafico.valor })[0], tipo = col ? col.tipo : 'num'
    var max = Math.max.apply(null, dados.map(function (x) { return Math.abs(x.valor) })) || 1
    return '<div class="pc-box rl-graf"><div class="pc-box-h">' + esc(col ? col.t : 'Total') + '</div>' + dados.map(function (x) {
      return '<div class="rl-bar"><span title="' + esc(x.rotulo) + '">' + esc(x.rotulo) + '</span><div class="rl-bar-t"><i style="width:' + Math.max(1, Math.round(Math.abs(x.valor) / max * 100)) + '%"' + (x.valor < 0 ? ' class="neg"' : '') + '></i></div><b>' + fmt(x.valor, tipo) + '</b></div>'
    }).join('') + '</div>'
  }
  function exportar(r, d) {
    var cols = d.colunas
    var linhas = [cols.map(function (c) { return c.t })].concat(d.linhas.map(function (l) { return cols.map(function (c) { var v = l[c.k]; return /moeda|num|pct/.test(c.tipo) && v !== '' && v != null ? String(v).replace('.', ',') : c.tipo === 'data' ? br(v) : (v == null ? '' : v) }) }))
    var csv = '﻿' + linhas.map(function (l) { return l.map(function (v) { v = String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v }).join(';') }).join('\r\n')
    var a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = r.id + '-' + d.de + '-a-' + d.ate + '.csv'
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 500)
  }
  function imprimir(r, d) {
    var w = window.open('', '_blank'); if (!w) return alert('Permita pop-ups para imprimir.')
    var cols = d.colunas
    w.document.write('<html><head><title>' + esc(r.nome) + '</title><style>@page{margin:1.2cm;size:landscape}body{font-family:Roboto,Arial,sans-serif;color:#212121;font-size:11px}h1{font-size:16px;margin:0 0 4px;color:#1B5E3B}.sub{color:#757575;margin-bottom:12px}' +
      '.k{display:inline-block;margin:0 16px 8px 0}.k b{display:block;font-size:14px}table{width:100%;border-collapse:collapse}th{text-align:left;font-size:10px;text-transform:uppercase;color:#757575;border-bottom:2px solid #E0E0E0;padding:4px}td{padding:4px;border-bottom:1px solid #EEE}.n{text-align:right;white-space:nowrap}tfoot td{border-top:2px solid #E0E0E0;font-weight:600}</style></head><body>' +
      '<h1>' + esc(r.nome) + '</h1><div class="sub">' + esc(r.cat) + ' · ' + (r.filtros.indexOf('periodo') >= 0 ? (r.rotulo_periodo || 'Período') + ' ' + br(d.de) + ' a ' + br(d.ate) + ' · ' : '') + 'emitido em ' + new Date().toLocaleString('pt-BR') + '</div>' +
      (d.resumo || []).map(function (k) { return '<span class="k">' + esc(k.rotulo) + '<b>' + fmt(k.valor, k.tipo) + '</b></span>' }).join('') +
      '<table><thead><tr>' + cols.map(function (c) { return '<th' + (/moeda|num|pct/.test(c.tipo) ? ' class="n"' : '') + '>' + esc(c.t) + '</th>' }).join('') + '</tr></thead><tbody>' +
      d.linhas.map(function (l) { return '<tr>' + cols.map(function (c) { return '<td' + (/moeda|num|pct/.test(c.tipo) ? ' class="n"' : '') + '>' + esc(fmt(l[c.k], c.tipo === 'paciente' ? 'texto' : c.tipo)) + '</td>' }).join('') + '</tr>' }).join('') + '</tbody>' +
      (d.totais ? '<tfoot><tr>' + cols.map(function (c, i) { return '<td' + (/moeda|num|pct/.test(c.tipo) ? ' class="n"' : '') + '>' + (i === 0 ? 'Total' : d.totais[c.k] != null ? fmt(d.totais[c.k], c.tipo) : '') + '</td>' }).join('') + '</tr></tfoot>' : '') + '</table></body></html>')
    w.document.close(); w.focus(); setTimeout(function () { w.print() }, 250)
  }

  // ════════════════════════════════════════════════════════════════
  // METAS
  // ════════════════════════════════════════════════════════════════
  var MT = { aba: 'ver', periodo: 'vigentes', tipo: '' }
  var SIT_META = { atingida: ['Atingida', 'ok'], ok: ['No ritmo', 'ok'], atencao: ['Abaixo do esperado', 'err'], estourou: ['Acima do limite', 'err'], nao_iniciada: ['Não iniciada', 'off'] }
  async function loadMetas() {
    var pg = el('p-metas'); if (!pg) return
    var podeEditar = pode('metas.editar')
    var ano = new Date().getFullYear()
    pg.innerHTML = '<div class="gpage-header"><div><div class="gpage-title">Metas</div><div class="gpage-sub">Metas da clínica e de cada profissional, com o ritmo esperado até hoje.</div></div>' +
      (podeEditar ? '<div class="flex"><button class="ag-btn-novo" id="mt-nova">+ Nova meta</button></div>' : '') + '</div>' +
      '<div class="gpage-body"><div class="ag-tabs" style="margin-bottom:16px"><div class="ag-tab' + (MT.aba === 'ver' ? ' on' : '') + '" data-aba="ver">Visualizar metas</div><div class="ag-tab' + (MT.aba === 'config' ? ' on' : '') + '" data-aba="config">Configuração de metas</div></div><div id="mt-c"></div></div>'
    pg.querySelectorAll('[data-aba]').forEach(function (t) { t.onclick = function () { MT.aba = this.getAttribute('data-aba'); loadMetas() } })
    if (el('mt-nova')) el('mt-nova').onclick = function () { editarMeta(null) }
    if (MT.aba === 'config') return metasConfig(podeEditar)
    var c = el('mt-c')
    c.innerHTML = '<div class="fn-filtros"><div class="ag-f"><label>Período</label><select class="ag-in" id="mt-per"><option value="vigentes">Vigentes hoje</option><option value="' + ano + '">Ano ' + ano + '</option><option value="' + (ano - 1) + '">Ano ' + (ano - 1) + '</option><option value="">Todas</option></select></div>' +
      '<div class="ag-f"><label>Tipo</label><select class="ag-in" id="mt-tipo"><option value="">Todos</option></select></div><div class="ag-f fn-f-btn"><label>&nbsp;</label><button class="btn btn-primary" id="mt-ok">Visualizar</button></div></div><div id="mt-res">' + '<div class="fn-sk"></div>' + '</div>'
    el('mt-per').value = MT.periodo
    var cfg = await apiData('metas-config', {}).catch(function () { return { tipos: [] } })
    el('mt-tipo').innerHTML = '<option value="">Todos</option>' + (cfg.tipos || []).map(function (t) { return '<option value="' + t.id + '"' + (MT.tipo === t.id ? ' selected' : '') + '>' + esc(t.nome) + '</option>' }).join('')
    el('mt-ok').onclick = function () { MT.periodo = el('mt-per').value; MT.tipo = el('mt-tipo').value; loadMetas() }
    var d = await apiData('metas-visualizar', { periodo: MT.periodo, tipo: MT.tipo }).catch(function (e) { return { success: false, error: e.message } })
    var res = el('mt-res'); if (!res) return
    if (!d.success) { res.innerHTML = '<div class="ag-err">' + esc(d.error || 'Erro') + '</div>'; return }
    if (!d.metas.length) { res.innerHTML = '<div class="pc-vazio" style="padding:40px 0">Nenhuma meta neste período.' + (podeEditar ? ' Use "+ Nova meta".' : '') + '</div>'; return }
    var grupos = { clinica: [], profissional: [] }
    d.metas.forEach(function (m) { grupos[m.analise === 'profissional' ? 'profissional' : 'clinica'].push(m) })
    res.innerHTML = ['clinica', 'profissional'].filter(function (k) { return grupos[k].length }).map(function (k) {
      return '<div class="pc-box-h" style="margin-top:8px">' + (k === 'clinica' ? 'Clínica' : 'Por profissional') + '</div><div class="mt-grade">' + grupos[k].map(cardMeta).join('') + '</div>'
    }).join('')
  }
  function valorMeta(m, v) { return m.moeda ? moeda(v) : numero(Math.round(v)) }
  function cardMeta(m) {
    var s = m.inversa && m.situacao === 'atencao' ? ['Acima do ritmo', 'err'] : m.inversa && m.situacao === 'ok' ? ['Dentro do limite', 'ok'] : (SIT_META[m.situacao] || SIT_META.ok), larg = Math.min(100, m.percentual), esp = m.valor ? Math.min(100, m.esperado / m.valor * 100) : 0
    var corBarra = m.inversa ? (m.situacao === 'ok' ? 'ok' : 'err') : (m.situacao === 'atencao' ? 'err' : 'ok')
    return '<div class="pc-box mt-card"><div class="mt-card-h"><div><b>' + esc(m.tipo_nome) + '</b><div class="ag-hint" style="margin:2px 0 0">' + (m.referencia_nome ? esc(m.referencia_nome) + ' · ' : '') + br(m.data_inicio) + ' a ' + br(m.data_fim) + '</div></div><span class="pc-badge ' + s[1] + '">' + (m.encerrada && m.situacao !== 'atingida' && !m.inversa ? 'Não atingida' : s[0]) + '</span></div>' +
      '<div class="mt-nums"><div><small>' + (m.inversa ? 'Ocorridas' : 'Alcançado') + '</small><b>' + valorMeta(m, m.alcancado) + '</b></div><div><small>' + (m.inversa ? 'Limite' : 'Meta') + '</small><b>' + valorMeta(m, m.valor) + '</b></div><div><small>' + (m.inversa ? 'do limite' : 'Atingido') + '</small><b>' + pctf(m.percentual) + '</b></div></div>' +
      '<div class="mt-barra" title="Marca = esperado até hoje (' + m.tempo + '% do período)"><i class="' + corBarra + '" style="width:' + larg + '%"></i><em style="left:' + esp + '%"></em></div>' +
      '<div class="ag-hint" style="margin:8px 0 0">' + (m.encerrada ? 'Período encerrado.' : m.situacao === 'nao_iniciada' ? 'Começa em ' + br(m.data_inicio) + '.' : 'Esperado até hoje: ' + valorMeta(m, m.esperado) + ' · projeção para o fim: ' + valorMeta(m, m.projecao) + '.') + '</div></div>'
  }
  async function metasConfig(podeEditar) {
    var d = await apiData('metas-config', {}).catch(function (e) { return { success: false, error: e.message } })
    var c = el('mt-c'); if (!c) return
    if (!d.success) { c.innerHTML = '<div class="ag-err">' + esc(d.error || 'Erro') + '</div>'; return }
    var tipos = {}; d.tipos.forEach(function (t) { tipos[t.id] = t })
    c.innerHTML = d.metas.length ? '<div class="pc-box" style="padding:0"><div class="oc-scroll"><table class="pc-tbl"><thead><tr><th>Tipo</th><th>Análise</th><th>De</th><th>Até</th><th style="text-align:right">Meta</th><th></th></tr></thead><tbody>' +
      d.metas.map(function (m) { var t = tipos[m.tipo] || { nome: m.tipo }; return '<tr><td>' + esc(t.nome) + '</td><td>' + (m.analise === 'profissional' ? esc(m.referencia_nome || 'Profissional') : 'Clínica') + '</td><td>' + br(m.data_inicio) + '</td><td>' + br(m.data_fim) + '</td><td class="fn-num">' + (t.moeda ? moeda(m.valor) : numero(m.valor)) + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' + (podeEditar ? '<button class="btn btn-sm" data-ed="' + m.id + '">Editar</button> <button class="btn btn-sm" data-rm="' + m.id + '" style="color:var(--red)">Excluir</button>' : '') + '</td></tr>' }).join('') + '</tbody></table></div></div>'
      : '<div class="pc-vazio" style="padding:40px 0">Nenhuma meta configurada.</div>'
    c.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { editarMeta(d.metas.filter(function (m) { return m.id === +b.getAttribute('data-ed') })[0], d.tipos) } })
    c.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = async function () { if (!confirm('Excluir esta meta? Ela vai para a Administração de Dados.')) return; var r = await apiPost('metas-config', { action: 'delete', id: +b.getAttribute('data-rm') }); if (!r.success) return alert(r.error); loadMetas() } })
  }
  async function editarMeta(m, tipos) {
    if (!tipos) tipos = (await apiData('metas-config', {})).tipos || []
    var profs = []
    try { profs = ((await apiData('profissionais')).data || []).filter(function (p) { return p.ativo !== 0 }) } catch (e) {}
    m = m || {}
    var h = new Date(), ini = m.data_inicio || ymd(new Date(h.getFullYear(), h.getMonth(), 1)), fim = m.data_fim || ymd(new Date(h.getFullYear(), h.getMonth() + 1, 0))
    var ov = el('mt-modal-ov')
    if (!ov) { ov = document.createElement('div'); ov.id = 'mt-modal-ov'; ov.className = 'ag-modal-ov'; ov.style.zIndex = '10010'; document.body.appendChild(ov) }
    ov.innerHTML = '<div class="ag-modal" style="max-width:560px"><div class="ag-modal-h"><h3>' + (m.id ? 'Editar meta' : 'Nova meta') + '</h3><button class="ag-ico" id="mm-x">✕</button></div><div class="ag-modal-b"><div id="mm-err"></div>' +
      '<div class="ag-f"><label>Tipo</label><select class="ag-in" id="mm-tipo">' + tipos.map(function (t) { return '<option value="' + t.id + '"' + (m.tipo === t.id ? ' selected' : '') + '>' + esc(t.nome) + '</option>' }).join('') + '</select></div>' +
      '<div class="ag-row c2"><div class="ag-f"><label>Análise</label><select class="ag-in" id="mm-an"><option value="clinica">Clínica toda</option><option value="profissional"' + (m.analise === 'profissional' ? ' selected' : '') + '>Por profissional</option></select></div>' +
      '<div class="ag-f" id="mm-prof-box"><label>Profissional</label><select class="ag-in" id="mm-prof">' + profs.map(function (p) { return '<option value="' + p.id + '"' + (m.referencia_id === p.id ? ' selected' : '') + '>' + esc(p.nome) + '</option>' }).join('') + '</select></div></div>' +
      '<div class="ag-row c3"><div class="ag-f"><label>De</label><input class="ag-in" type="date" id="mm-de" value="' + ini + '"></div><div class="ag-f"><label>Até</label><input class="ag-in" type="date" id="mm-ate" value="' + fim + '"></div>' +
      '<div class="ag-f"><label id="mm-vrot">Meta</label><input class="ag-in" id="mm-valor" inputmode="decimal" value="' + (m.valor != null ? String(m.valor).replace('.', ',') : '') + '"></div></div>' +
      '<p class="ag-hint" id="mm-hint"></p></div><div class="ag-modal-f"><button class="btn" id="mm-c">Cancelar</button><button class="ag-btn-novo" id="mm-ok">Salvar</button></div></div>'
    ov.classList.add('open')
    function fechar() { ov.classList.remove('open'); ov.innerHTML = '' }
    function ajustar() {
      var t = tipos.filter(function (x) { return x.id === el('mm-tipo').value })[0] || {}
      if (!t.prof) el('mm-an').value = 'clinica'
      el('mm-an').disabled = !t.prof
      el('mm-prof-box').style.visibility = el('mm-an').value === 'profissional' ? 'visible' : 'hidden'
      el('mm-vrot').textContent = t.inversa ? 'Limite máximo' : t.moeda ? 'Meta (R$)' : 'Meta (quantidade)'
      el('mm-hint').textContent = t.inversa ? 'Para faltas, o número é um teto: a meta vai bem enquanto as faltas ficam abaixo do esperado para a data.' : t.id === 'recebimentos' ? 'Recebimentos da clínica: todo o dinheiro que entrou. Por profissional: parcelas pagas dos tratamentos dele.' : t.id === 'producao' ? 'Valor dos procedimentos marcados como executados (particular + convênio).' : ''
    }
    el('mm-tipo').onchange = ajustar; el('mm-an').onchange = ajustar; ajustar()
    el('mm-x').onclick = fechar; el('mm-c').onclick = fechar
    ov.onmousedown = function (e) { if (e.target === ov) fechar() }
    el('mm-ok').onclick = async function () {
      var r = await apiPost('metas-config', { id: m.id, tipo: el('mm-tipo').value, analise: el('mm-an').value, referencia_id: el('mm-prof').value, data_inicio: el('mm-de').value, data_fim: el('mm-ate').value, valor: el('mm-valor').value })
      if (!r.success) { el('mm-err').innerHTML = '<div class="ag-err">' + esc(r.error || 'Erro') + '</div>'; return }
      fechar(); loadMetas()
    }
  }

  // ════════════════════════════════════════════════════════════════
  // DASHBOARD ANALÍTICO
  // ════════════════════════════════════════════════════════════════
  var DA = { mes: '', meses: 3, charts: [] }
  function limparCharts() { DA.charts.forEach(function (c) { try { c.destroy() } catch (e) {} }); DA.charts = [] }
  function chart(id, cfg) {
    var cv = el(id); if (!cv || typeof Chart === 'undefined') return
    cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: { size: 11 } } }, tooltip: { callbacks: {} } },
      scales: { x: { grid: { display: false }, ticks: { font: { size: 11 } } }, y: { beginAtZero: true, grid: { color: '#F0F0F0' }, ticks: { font: { size: 11 }, precision: 0 } } } }, cfg.options || {})
    DA.charts.push(new Chart(cv, cfg))
  }
  function serie(rot, dados, cor, extra) { return Object.assign({ label: rot, data: dados, backgroundColor: cor, borderColor: cor, borderRadius: 4, borderSkipped: 'bottom', maxBarThickness: 28, categoryPercentage: 0.7, barPercentage: 0.9 }, extra || {}) }
  function linha(rot, dados, cor) { return { type: 'line', label: rot, data: dados, borderColor: cor, backgroundColor: cor, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, tension: 0.2 } }
  function moedaTicks() { return { y: { beginAtZero: true, grid: { color: '#F0F0F0' }, ticks: { font: { size: 11 }, callback: function (v) { return Math.abs(v) >= 1000 ? 'R$ ' + String(Math.round(v / 100) / 10).replace('.', ',') + ' mil' : 'R$ ' + v } } }, x: { grid: { display: false }, ticks: { font: { size: 11 } } } } }
  function tipMoeda() { return { label: function (c) { return c.dataset.label + ': ' + moeda(c.parsed.y != null ? c.parsed.y : c.parsed) } } }

  async function loadAnalytics() {
    var pg = el('p-dashboard'); if (!pg) return
    if (!DA.mes) DA.mes = ymd(new Date()).slice(0, 7)
    var MESES_N = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
    var anoRef = +DA.mes.slice(0, 4), mesRef = +DA.mes.slice(5, 7), anoHoje = new Date().getFullYear(), anos = []
    for (var an = anoHoje; an >= anoHoje - 6; an--) anos.push(an)
    if (anos.indexOf(anoRef) < 0) anos.push(anoRef)
    var tres = DA.meses === 3
    pg.innerHTML = '<div class="da-topo"><span class="da-topo-i" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z"/></svg></span><div><div class="da-topo-t">Dashboard Analítico</div><div class="gpage-sub">Acompanhe os indicadores financeiros, operacionais e de vendas da clínica.</div></div></div>' +
      '<div class="da-filtro"><div class="ag-f"><label>Filtrar por</label><div class="da-seg" role="group" aria-label="Filtrar por"><button type="button" id="da-seg-3" class="' + (tres ? 'on' : '') + '" aria-pressed="' + tres + '">Últimos 3 meses</button><button type="button" id="da-seg-p" class="' + (tres ? '' : 'on') + '" aria-pressed="' + !tres + '">Selecionar período</button></div></div>' +
      '<div class="ag-f"><label for="da-mes-n">Mês de referência</label><select class="ag-in" id="da-mes-n">' + MESES_N.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (mesRef === i + 1 ? ' selected' : '') + '>' + m + '</option>' }).join('') + '</select></div>' +
      '<div class="ag-f"><label for="da-ano">Ano</label><select class="ag-in" id="da-ano">' + anos.map(function (y) { return '<option' + (y === anoRef ? ' selected' : '') + '>' + y + '</option>' }).join('') + '</select></div>' +
      '<div class="ag-f" id="da-n-w"' + (tres ? ' hidden' : '') + '><label for="da-n">Período</label><select class="ag-in" id="da-n">' + [[1, 'Só o mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']].map(function (x) { return '<option value="' + x[0] + '"' + (DA.meses === x[0] ? ' selected' : '') + '>' + x[1] + '</option>' }).join('') + '</select></div>' +
      '<div class="ag-f"><label>&nbsp;</label><button class="ag-btn-novo" id="da-ok">Listar</button></div></div>' +
      '<div class="gpage-body" style="padding:0 24px 24px" id="da-body"><div class="fn-sk"></div><div class="fn-sk" style="height:300px"></div></div>'
    function lerFiltro() { DA.mes = el('da-ano').value + '-' + ('0' + el('da-mes-n').value).slice(-2); DA.meses = el('da-seg-3').classList.contains('on') ? 3 : +el('da-n').value }
    el('da-ok').onclick = function () { lerFiltro(); loadAnalytics() }
    el('da-seg-3').onclick = function () { this.classList.add('on'); el('da-seg-p').classList.remove('on'); lerFiltro(); loadAnalytics() }
    el('da-seg-p').onclick = function () { this.classList.add('on'); this.setAttribute('aria-pressed', 'true'); el('da-seg-3').classList.remove('on'); el('da-seg-3').setAttribute('aria-pressed', 'false'); el('da-n-w').hidden = false; if (+el('da-n').value === 3) el('da-n').value = '6' }
    var d = await apiData('analitico', { mes: DA.mes, meses: DA.meses, parc_prof: DA.parcProf || '' }).catch(function (e) { return { success: false, error: e.message } })
    var b = el('da-body'); if (!b) return
    if (!d.success) { b.innerHTML = '<div class="ag-err">' + esc(d.error || 'Erro') + '</div>'; return }
    limparCharts()
    var L = d.meses.map(function (m) { return m.rotulo }), last = d.meses.length - 1, ip = d.inadimplencia_ref
    function card(id, titulo, sub, extra) { return '<div class="pc-box da-card"><div class="pc-box-h" style="margin-bottom:4px">' + titulo + '</div><div class="ag-hint" style="margin:0 0 8px">' + (sub || '') + '</div>' + (extra || '<div class="da-cv"><canvas id="' + id + '"></canvas></div>') + '</div>' }
    var orcRef = d.orcamentos[last]
    var profsDash = (typeof ST !== 'undefined' && ST.profissionais) || []
    b.innerHTML = (d.oportunidade.qtd ? '<div class="da-insight"><div><b>Oportunidade parada:</b> ' + d.oportunidade.qtd + ' orçamento(s) em aberto nos últimos 30 dias, somando ' + moeda(d.oportunidade.valor) + '.</div><button class="btn btn-sm" id="da-crc">Ver no CRC</button></div>' : '') +
      '<div class="da-grade">' +
      card('da-fluxo', 'Fluxo de Caixa (R$)', 'Entradas, saídas e resultado (regime de caixa)') +
      card('da-docs', 'Emissão de Notas Fiscais e Recibos (R$)', 'Valor emitido por mês') +
      card('da-inad', 'Análise de Inadimplência', 'Parcelas que vencem em ' + d.meses[last].rotulo + ': ' + moeda(ip.pago + ip.inadimplente + ip.a_vencer)) +
      card('da-prev', 'Entrada, Previsão e Inadimplência (R$)', 'Parcelas de tratamento por mês de vencimento') +
      card('da-oport', 'Oportunidades de vendas e vendas realizadas', 'Orçamentos apresentados × aprovados · conversão no mês: ' + pctf(orcRef.conversao)) +
      card('da-parc', 'Parcelamento médio', 'Tratamentos aprovados no mês: ' + (d.parcelamento ? d.parcelamento[last].pagamentos + ' · média de ' + String(d.parcelamento[last].media).replace('.', ',') + ' parcela(s)' : '—'),
        '<select class="ag-in" id="da-parc-prof" aria-label="Profissional do parcelamento médio" style="width:auto;margin-bottom:8px"><option value="">Todos os profissionais</option>' + profsDash.map(function (p) { return '<option value="' + p.id + '"' + (String(DA.parcProf || '') === String(p.id) ? ' selected' : '') + '>' + esc(p.nome || p.name || '') + '</option>' }).join('') + '</select><div class="da-cv"><canvas id="da-parc"></canvas></div>') +
      card('da-desm', 'Agendamentos Desmarcados', 'Taxa no mês: ' + pctf(d.agenda[last].taxa_desm)) +
      card('da-faltas', 'Faltas no Agendamento Total', 'Taxa no mês: ' + pctf(d.agenda[last].taxa_falta)) +
      card('da-prim', 'Faltas na Primeira Consulta', 'Taxa de falta na 1ª no mês: ' + pctf(d.agenda[last].taxa_falta_primeira)) +
      card('da-cat', 'Categorias mais agendadas', 'No período', d.categorias.length ? barrasHtml(d.categorias.map(function (x) { return [x.nome, x.total] }), numero) : '<div class="pc-vazio">Sem agendamentos.</div>') +
      card('da-ocup', 'Ocupação da agenda', 'Horas agendadas ÷ horas de atendimento cadastradas', d.ocupacao ? null : '<div class="pc-vazio" style="padding:24px 0">Cadastre os horários de atendimento (Configurações › Agenda) para medir a ocupação.</div>') +
      card('da-esp', 'Vendas por especialidade', 'Tratamentos aprovados no período', d.especialidades.length ? barrasHtml(d.especialidades.map(function (x) { return [x.nome, x.valor] }), moeda) : '<div class="pc-vazio">Sem vendas no período.</div>') +
      '</div>' +
      '<div class="pc-box-h" style="margin-top:24px">Orçamentos e conversão</div><div class="da-orc">' + d.orcamentos.map(function (o, i) {
        return '<div class="pc-box"><div class="pc-box-h" style="margin-bottom:8px">' + d.meses[i].rotulo + '</div>' + [['Aprovados', o.aprovados, o.valor_aprovado], ['Em aberto', o.abertos, o.valor_aberto], ['Reprovados', o.reprovados, o.valor_reprovado], ['Total', o.total, o.valor_total]].map(function (x) { return '<div class="fn-lin"><span>' + x[0] + ' (' + x[1] + ')</span><b>' + moeda(x[2]) + '</b></div>' }).join('') +
          '<div class="fn-sep"></div><div class="fn-lin"><span>Conversão</span><b>' + pctf(o.conversao) + '</b></div><div class="fn-lin"><span>Ticket médio</span><b>' + moeda(o.ticket) + '</b></div><div class="fn-lin"><span>Parcelamento médio</span><b>' + (o.parcelas_media ? String(o.parcelas_media).replace('.', ',') + 'x' : '—') + '</b></div></div>'
      }).join('') + '</div>' +
      '<div class="pc-box-h" style="margin-top:24px">Metas da clínica em ' + d.meses[last].rotulo + '</div>' +
      (d.metas.length ? '<div class="mt-grade">' + d.metas.map(cardMeta).join('') + '</div>' : '<div class="pc-vazio">Nenhuma meta da clínica cobre este mês. <a class="fn-pac" id="da-metas">Configurar metas</a></div>')
    if (el('da-crc')) el('da-crc').onclick = function () { if (window.abrirFilaCrc) { nav('crc'); abrirFilaCrc('orcamentos_abertos') } }
    if (el('da-metas')) el('da-metas').onclick = function () { nav('metas') }
    if (el('da-parc-prof')) el('da-parc-prof').onchange = function () { DA.parcProf = this.value; loadAnalytics() }

    chart('da-fluxo', { type: 'bar', data: { labels: L, datasets: [serie('Entradas', d.fluxo.map(function (x) { return x.entradas }), COR.verde), serie('Saídas', d.fluxo.map(function (x) { return x.saidas }), COR.vermelho), linha('Resultado', d.fluxo.map(function (x) { return x.resultado }), COR.azul)] }, options: { scales: moedaTicks(), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: tipMoeda() } } } })
    chart('da-inad', { type: 'doughnut', data: { labels: ['Pago', 'Inadimplente', 'A vencer'], datasets: [{ data: [ip.pago, ip.inadimplente, ip.a_vencer], backgroundColor: [COR.verde, COR.vermelho, COR.azul], borderColor: '#fff', borderWidth: 2 }] },
      options: { scales: {}, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 }, generateLabels: function (ch) { var ds = ch.data.datasets[0], tot = ds.data.reduce(function (s, v) { return s + v }, 0) || 1; return ch.data.labels.map(function (l, i) { return { text: l + ' ' + moeda(ds.data[i]) + ' (' + Math.round(ds.data[i] / tot * 100) + '%)', fillStyle: ds.backgroundColor[i], strokeStyle: ds.backgroundColor[i], index: i } }) } } }, tooltip: { callbacks: { label: function (c) { return c.label + ': ' + moeda(c.parsed) } } } } } })
    chart('da-prev', { type: 'bar', data: { labels: L, datasets: [serie('Previsto', d.parcelas.map(function (x) { return x.previsto }), COR.azul), serie('Recebido', d.parcelas.map(function (x) { return x.pago }), COR.verde), serie('Inadimplente', d.parcelas.map(function (x) { return x.inadimplente }), COR.vermelho)] }, options: { scales: moedaTicks(), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: tipMoeda() } } } })
    if (d.documentos) chart('da-docs', { type: 'bar', data: { labels: L, datasets: [serie('Recibos', d.documentos.map(function (x) { return x.recibos }), COR.verde), serie('NFS-e', d.documentos.map(function (x) { return x.nfse }), COR.azul), serie('Nota fiscal externa', d.documentos.map(function (x) { return x.externas }), COR.laranja)] }, options: { scales: moedaTicks(), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: tipMoeda() } } } })
    chart('da-oport', { type: 'bar', data: { labels: L, datasets: [serie('Oportunidades', d.orcamentos.map(function (x) { return x.valor_total }), COR.azul), serie('Vendas realizadas', d.orcamentos.map(function (x) { return x.valor_aprovado }), COR.verde)] }, options: { scales: moedaTicks(), plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: tipMoeda() } } } })
    if (d.parcelamento) chart('da-parc', { type: 'bar', data: { labels: L, datasets: [serie('Tratamentos aprovados', d.parcelamento.map(function (x) { return x.pagamentos }), COR.azul), serie('Parcelas', d.parcelamento.map(function (x) { return x.parcelas }), COR.laranja), linha('Média de parcelas', d.parcelamento.map(function (x) { return x.media }), COR.verde)] } })
    chart('da-desm', { type: 'bar', data: { labels: L, datasets: [serie('Agendamentos', d.agenda.map(function (x) { return x.total + x.desmarcados }), COR.azul), serie('Desmarcados', d.agenda.map(function (x) { return x.desmarcados }), COR.laranja)] } })
    chart('da-faltas', { type: 'bar', data: { labels: L, datasets: [serie('Agendamentos', d.agenda.map(function (x) { return x.total }), COR.azul), serie('Faltas', d.agenda.map(function (x) { return x.faltas }), COR.vermelho)] } })
    chart('da-prim', { type: 'bar', data: { labels: L, datasets: [serie('Primeiras consultas', d.agenda.map(function (x) { return x.primeiras }), COR.azul), serie('Faltas na 1ª', d.agenda.map(function (x) { return x.faltas_primeiras }), COR.vermelho)] } })
    if (d.ocupacao) chart('da-ocup', { type: 'bar', data: { labels: L, datasets: [serie('Ocupação', d.ocupacao.map(function (x) { return x.taxa }), COR.azul)] }, options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { var o = d.ocupacao[c.dataIndex]; return pctf(o.taxa) + ' · ' + o.agendado_h + 'h de ' + o.disponivel_h + 'h' } } } }, scales: { y: { beginAtZero: true, suggestedMax: 100, grid: { color: '#F0F0F0' }, ticks: { callback: function (v) { return v + '%' }, font: { size: 11 } } }, x: { grid: { display: false } } } } })
  }
  function barrasHtml(lista, f) {
    var max = Math.max.apply(null, lista.map(function (x) { return x[1] })) || 1
    return lista.map(function (x) { return '<div class="rl-bar"><span title="' + esc(x[0]) + '">' + esc(x[0]) + '</span><div class="rl-bar-t"><i style="width:' + Math.max(1, Math.round(x[1] / max * 100)) + '%"></i></div><b>' + f(x[1]) + '</b></div>' }).join('')
  }

  window.loadRelatoriosNovo = abrirRelatorios
  window.renderRelatorios = function () {} // tela antiga (chamada pelo loadDashboard) foi substituída
  window.loadMetas = loadMetas
  window.loadAnalytics = loadAnalytics
})()
