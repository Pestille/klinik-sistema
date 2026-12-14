// painel.js — Painel do dono (dez/2026)
// Os indicadores do dashboard executivo da Klinik dentro do Klinov, calculados com
// os dados da própria clínica (rota painel-dono). Cada número vem com o que ele
// significa e o que fazer; cada alerta tem um botão que leva à tela certa.
// Aba Caixa Real: só aparece para o usuário que importou o caixa_real.json.
(function () {
  'use strict'
  function el(id) { return document.getElementById(id) }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function brl(v, dec) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 }) }
  function brlK(v) { v = Number(v) || 0; return Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v) }
  function n(v) { return (Number(v) || 0).toLocaleString('pt-BR') }
  function p(v) { return (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' }
  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  function mesRot(ym) { return MES[+ym.slice(5, 7) - 1] + '/' + ym.slice(2, 4) }
  function mesLongo(ym) { return new Date(ym + '-15T12:00:00Z').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) }
  function ic(path) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>' }

  var P = { meses: 12, aba: 'hoje', d: null, cx: null, graficos: [] }
  var ABAS = [['hoje', 'Hoje'], ['geral', 'Visão geral'], ['financeiro', 'Financeiro'], ['comercial', 'Comercial'], ['jornada', 'Jornada do paciente'], ['agenda', 'Agenda e faltas'], ['dentistas', 'Dentistas'], ['pacientes', 'Pacientes'], ['caixa', 'Caixa Real']]

  // ── estrutura da página ───────────────────────────────────────────────
  function loadPainelDono() {
    var pg = el('p-painel'); if (!pg) return
    if (!el('pd-corpo')) {
      pg.innerHTML = '<div class="pd">' +
        '<div class="pd-topo"><div><div class="gpage-title">Painel do dono</div><div class="gpage-sub">Os números que mostram como a clínica está e o que fazer para melhorar.</div></div>' +
        '<div class="pd-filtro"><label for="pd-meses">Período</label><select id="pd-meses" class="ag-in"><option value="1">Mês passado</option><option value="3">Últimos 3 meses</option><option value="6">Últimos 6 meses</option><option value="12" selected>Últimos 12 meses</option></select>' +
        '<button class="btn" id="pd-atualizar">Atualizar</button></div></div>' +
        '<div class="pd-abas" id="pd-abas" role="tablist"></div><div id="pd-corpo"></div></div>'
      el('pd-meses').onchange = function () { P.meses = +this.value; carregar() }
      el('pd-atualizar').onclick = carregar
    }
    carregar()
  }

  async function carregar() {
    var c = el('pd-corpo'); if (!c) return
    c.innerHTML = '<div class="pd-grade4">' + [0, 1, 2, 3].map(function () { return '<div class="pd-card"><div class="ini-sk" style="width:50%"></div><div class="ini-sk"></div><div class="ini-sk" style="width:70%"></div></div>' }).join('') + '</div>'
    try {
      var r = await apiData('painel-dono', { meses: P.meses })
      P.d = r.data
    } catch (e) { c.innerHTML = '<div class="ag-err">' + esc(e.message) + '</div>'; return }
    desenharAbas(); mostrar()
  }

  function desenharAbas() {
    var cx = P.d.caixa_real || {}
    var lista = ABAS.filter(function (a) { return a[0] !== 'caixa' || cx.meu || cx.pode_importar })
    if (P.aba === 'caixa' && !(cx.meu || cx.pode_importar)) P.aba = 'hoje'
    el('pd-abas').innerHTML = lista.map(function (a) { return '<button role="tab" class="pd-aba' + (P.aba === a[0] ? ' on' : '') + '" data-a="' + a[0] + '">' + a[1] + (a[0] === 'caixa' ? ' <span class="pd-cad">' + ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') + '</span>' : '') + '</button>' }).join('')
    el('pd-abas').querySelectorAll('.pd-aba').forEach(function (b) { b.onclick = function () { P.aba = this.getAttribute('data-a'); desenharAbas(); mostrar() } })
  }

  function limparGraficos() { P.graficos.forEach(function (g) { try { g.destroy() } catch (e) {} }); P.graficos = [] }
  function mostrar() {
    limparGraficos()
    var c = el('pd-corpo'), d = P.d
    var f = { hoje: hoje, jornada: jornadaAba, geral: geral, financeiro: financeiro, comercial: comercial, agenda: agenda, dentistas: dentistas, pacientes: pacientes, caixa: caixa }[P.aba] || geral
    c.innerHTML = (P.aba === 'hoje' || P.aba === 'jornada' ? '' : '<div class="pd-periodo">' + esc(d.periodo.rotulo) + ': ' + esc(mesLongo(d.periodo.de)) + (d.periodo.de !== d.periodo.ate ? ' a ' + esc(mesLongo(d.periodo.ate)) : '') + '. O mês corrente aparece à parte, em "Meta do mês".</div>') + f(d)
    c.querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function () { irPara(JSON.parse(this.getAttribute('data-ir'))) } })
    setTimeout(function () { graficos(d) }, 0)
    if (P.aba === 'caixa') ligarCaixa()
  }

  function irPara(alvo) {
    if (!alvo) return
    nav(alvo.alvo)
    if (alvo.fila) setTimeout(function () { if (window.abrirFilaCrc) window.abrirFilaCrc(alvo.fila) }, 400)
    if (alvo.inativos) setTimeout(function () { var b = document.querySelector('#p-crc [data-inativos]'); if (b) b.click() }, 500)
    if (alvo.sub) setTimeout(function () { if (window.finNavTo) window.finNavTo(alvo.sub) }, 300)
  }

  // ── peças ─────────────────────────────────────────────────────────────
  // kpi: rótulo, valor, linha de apoio, explicação (o que é / o que fazer), tom
  function kpi(rot, val, apoio, exp, tom) {
    return '<div class="pd-card pd-kpi ' + (tom || '') + '"><div class="pd-kpi-r">' + esc(rot) + '</div><div class="pd-kpi-v">' + val + '</div>' + (apoio ? '<div class="pd-kpi-a">' + apoio + '</div>' : '') + (exp ? '<div class="pd-exp">' + exp + '</div>' : '') + '</div>'
  }
  function caixa_(titulo, sub, corpo, acao) {
    return '<div class="pd-card pd-box"><div class="pd-box-h"><div><div class="pd-box-t">' + titulo + '</div>' + (sub ? '<div class="pd-box-s">' + sub + '</div>' : '') + '</div>' + (acao || '') + '</div>' + corpo + '</div>'
  }
  function botao(txt, alvo, cta) { return '<button class="btn btn-sm' + (cta ? ' pd-cta' : '') + '" data-ir=\'' + esc(JSON.stringify(alvo)) + '\'>' + esc(txt) + '</button>' }
  function tomV(v, bom, ruim, inverso) { if (v == null) return ''; return inverso ? (v <= bom ? 'ok' : v >= ruim ? 'ruim' : 'aten') : (v >= bom ? 'ok' : v <= ruim ? 'ruim' : 'aten') }


  // ── Hoje (placar do dia, como o OKR do painel da Klinik) ──────────────
  function dm(x) { return x.slice(8) + '/' + x.slice(5, 7) }
  var DSEMF = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
  function dsem(x) { return DSEMF[new Date(x + 'T12:00:00').getDay()] }
  function hoje(d) {
    var pl = d.placar, m = d.mes_atual, ah = pl.agenda_hoje, am = pl.agenda_amanha, g = pl.grandes_abertos
    var principal
    if (m.meta && m.falta <= 0) principal = '<div class="pd-card pd-hoje ok"><div class="pd-kpi-r">Meta do mês</div><div class="pd-hoje-v">' + brl(m.vendas) + ' <small>de ' + brl(m.meta) + '</small></div><div class="pd-hoje-t"><b>Meta do mês batida.</b> Tudo o que entrar agora é acima da meta.</div></div>'
    else if (m.meta && pl.hoje_util) {
      var alvo = pl.meta_hoje || 0, f = alvo ? Math.min(100, pl.vendas_hoje / alvo * 100) : 0, t = f >= 100 ? 'ok' : f >= 60 ? 'aten' : 'ruim'
      principal = '<div class="pd-card pd-hoje ' + t + '"><div class="pd-kpi-r">Meta de vendas de hoje · ' + dsem(pl.hoje) + ' ' + dm(pl.hoje) + '</div><div class="pd-hoje-v">' + brl(pl.vendas_hoje) + ' <small>de ' + brl(alvo) + '</small></div>' +
        '<div class="pd-trilho"><i style="width:' + f.toFixed(1) + '%"></i></div>' +
        '<div class="pd-hoje-t">' + (pl.vendas_hoje >= alvo ? '<b>Meta de hoje batida.</b> ' : 'Faltam <b>' + brl(alvo - pl.vendas_hoje) + '</b> hoje. ') + 'Para bater o mês: <b>' + brl(m.por_dia) + ' por dia útil</b> nos ' + m.dias_restantes + ' dia(s) útil(eis) que restam.</div>' +
        '<div class="pd-exp"><b>Como é calculado:</b> o que falta da meta do mês dividido pelos dias úteis que restam, contando hoje. Muda a cada venda aprovada.</div></div>'
    } else principal = '<div class="pd-card pd-hoje"><div class="pd-kpi-r">Vendas de hoje</div><div class="pd-hoje-v">' + brl(pl.vendas_hoje) + '</div><div class="pd-hoje-t">' + (m.meta ? 'Hoje não é dia útil.' : 'Sem meta de vendas para este mês: cadastre em Metas para ver quanto vender por dia.') + '</div>' + (m.meta ? '' : '<div style="margin-top:10px">' + botao('Cadastrar meta', { alvo: 'metas' }, true) + '</div>') + '</div>'
    var nsHoje = ah.atendidos + ah.faltas ? Math.round(ah.faltas / (ah.atendidos + ah.faltas) * 100) : null
    var falta = am.meta ? Math.max(0, am.meta - am.marcados) : 0, semConf = am.marcados - am.confirmados
    var cards = '<div class="pd-grade3">' +
      kpi('Agenda de hoje', n(ah.marcados) + ' consultas', n(ah.atendidos) + ' atendidas até agora · ' + n(ah.faltas) + ' falta(s)', nsHoje != null && nsHoje > 15 ? '<b>O que fazer:</b> as faltas de hoje passam de 15%. Ligue para quem ainda vem à tarde.' : '<b>O que é:</b> consultas marcadas para hoje, sem as desmarcadas.', nsHoje != null && nsHoje > 15 ? 'ruim' : 'neutro') +
      kpi('Agenda de ' + dsem(pl.amanha) + ' ' + dm(pl.amanha), n(am.marcados) + ' consultas', (am.meta ? 'meta ' + am.meta + ' por dia · ' : '') + n(am.confirmados) + ' confirmadas', falta ? '<b>O que fazer:</b> faltam <b>' + falta + ' encaixes</b>. Ofereça os horários livres a quem tem orçamento em aberto.' : semConf ? '<b>O que fazer:</b> confirme hoje as ' + semConf + ' consultas que ainda não responderam.' : '<b>Tudo confirmado.</b>', falta ? 'aten' : semConf ? 'aten' : 'ok') +
      kpi('Orçamentos acima de R$ 2 mil em aberto', n(g.n), 'dos últimos 60 dias · ' + brlK(g.valor), g.n ? '<b>Foco de vendas:</b> é aqui que está o maior dinheiro na mesa. ' + (m.meta && m.por_dia ? 'Fechar <b>' + Math.max(1, Math.ceil(m.por_dia / Math.max(2000, g.valor / g.n))) + ' por dia</b> cobre a meta diária.' : 'Ligue primeiro para os de maior valor.') : '<b>Nenhum grande orçamento parado.</b>', g.n ? 'aten' : 'ok') +
      '</div>'
    var botoes = '<div class="pd-botoes">' + botao('Abrir orçamentos em aberto', { alvo: 'crc', fila: 'orcamentos_abertos' }, true) + botao('Confirmar consultas', { alvo: 'confirmacoes' }) + botao('Ver a agenda', { alvo: 'agenda' }) + '</div>'
    return principal + cards + botoes + blocoAcoes(d)
  }

  // ── Jornada do paciente (como a aba Jornada do painel da Klinik) ───────
  function jornadaAba(d) {
    var a = d.jornada.atual, b = d.jornada.anterior
    function var_(x, y, inv, fmt) {
      if (y == null || x == null) return ''
      var dif = x - y; if (!dif) return '<span class="pd-var">igual ao mês anterior</span>'
      var bom = inv ? dif < 0 : dif > 0
      return '<span class="pd-var ' + (bom ? 'ok' : 'ruim') + '">' + (dif > 0 ? '+' : '−') + fmt(Math.abs(dif)) + ' vs ' + esc(mesRot(b.mes)) + '</span>'
    }
    function etapa(titulo, itens, fazer) {
      return '<div class="pd-card pd-etapa"><div class="pd-etapa-t">' + titulo + '</div>' + itens.map(function (i) { return '<div class="pd-etapa-i"><span>' + i[0] + '</span><b>' + i[1] + '</b>' + (i[2] || '') + '</div>' }).join('') + '<div class="pd-exp"><b>O que fazer:</b> ' + fazer + '</div></div>'
    }
    function np(v) { return n(v) } function pp(v) { return (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' pontos' }
    return '<div class="pd-periodo">' + esc(mesLongo(a.mes)) + (a.parcial ? ' até hoje, comparado com os mesmos ' + d.jornada.ate_dia + ' primeiros dias de ' + esc(mesLongo(b.mes)) : ', comparado com ' + esc(mesLongo(b.mes))) + '. Do primeiro contato ao paciente que volta.</div>' +
      '<div class="pd-jornada">' +
      etapa('1 · Marketing', [['Leads novos (CRM)', n(a.leads), var_(a.leads, b.leads, false, np)]], 'registre todo contato novo no CRM com a origem, para saber qual canal traz paciente.') +
      etapa('2 · Primeira consulta', [['Primeiras consultas', n(a.primeiras), var_(a.primeiras, b.primeiras, false, np)], ['De lead para consulta', a.lead_consulta == null ? '—' : p(a.lead_consulta), var_(a.lead_consulta, b.lead_consulta, false, pp)]], 'responda o lead no mesmo dia e já ofereça dois horários de avaliação.') +
      etapa('3 · Vendas', [['Novos clientes', n(a.novos_clientes), var_(a.novos_clientes, b.novos_clientes, false, np)], ['Primeira consulta que fechou', p(a.conversao), var_(a.conversao, b.conversao, false, pp)], ['Ticket do novo cliente', brl(a.ticket), var_(a.ticket, b.ticket, false, brlK)]], 'ligue em até 48 h para quem passou pela avaliação e não fechou.') +
      etapa('4 · Pós-venda', [['Vendas para quem já era cliente', brl(a.expansao), var_(a.expansao, b.expansao, false, brlK)], ['Voltaram (atendidos há 7–12 meses)', p(a.retorno), var_(a.retorno, b.retorno, false, pp)]], 'agende o retorno antes de o paciente sair e apresente a próxima fase do tratamento.') +
      '</div>' +
      '<div class="pd-exp pd-exp-solta"><b>Como é calculado:</b> primeira consulta = paciente atendido no mês sem atendimento nos 11 meses anteriores. Novo cliente = primeiro orçamento aprovado. Vendas para quem já era cliente = aprovados de quem já tinha aprovado antes. Voltaram = dos atendidos há 7 a 12 meses, quantos foram atendidos de novo nos últimos 6 meses.</div>' +
      '<div class="pd-botoes">' + botao('Abrir o CRM', { alvo: 'crm' }) + botao('Abrir orçamentos em aberto', { alvo: 'crc', fila: 'orcamentos_abertos' }, true) + '</div>'
  }

  // ── Visão geral ───────────────────────────────────────────────────────
  function blocoMeta(d) {
    var m = d.mes_atual
    if (!m.meta) return caixa_('Meta do mês', mesLongo(m.mes), '<div class="pd-vazio">Nenhuma meta de vendas cadastrada para este mês. Com a meta, o painel mostra se o mês está no ritmo e quanto falta vender por dia.</div><div style="padding:0 20px 18px">' + botao('Cadastrar meta', { alvo: 'metas' }, true) + '</div>')
    var feito = Math.min(100, m.vendas / m.meta * 100), deveria = Math.min(100, m.esperado / m.meta * 100)
    var t = m.ritmo == null ? '' : m.ritmo >= 100 ? 'ok' : m.ritmo >= 80 ? 'aten' : 'ruim'
    var selo = m.ritmo == null ? '' : '<span class="pd-selo ' + t + '">' + (m.ritmo >= 100 ? 'No ritmo' : m.ritmo >= 80 ? 'Um pouco abaixo do ritmo' : 'Abaixo do ritmo') + '</span>'
    return '<div class="pd-card pd-meta"><div class="pd-meta-h"><div><div class="pd-kpi-r">Vendas de ' + esc(mesLongo(m.mes)) + ' (orçamentos aprovados)</div><div class="pd-meta-v">' + brl(m.vendas) + '</div></div>' + selo + '</div>' +
      '<div class="pd-trilho"><i style="width:' + feito.toFixed(1) + '%"></i><b style="left:' + deveria.toFixed(1) + '%" title="Onde deveria estar hoje"></b></div>' +
      '<div class="pd-meta-g">' +
        '<div><span>Meta</span><b>' + brl(m.meta) + '</b></div>' +
        '<div><span>Falta vender</span><b>' + brl(m.falta) + '</b></div>' +
        '<div><span>Precisa por dia útil</span><b>' + brl(m.por_dia) + '</b><small>' + m.dias_restantes + ' dia(s) útil(eis) restante(s)</small></div>' +
        '<div><span>Ritmo</span><b>' + (m.ritmo == null ? '—' : m.ritmo + '%') + '</b><small>do que deveria ter até hoje</small></div>' +
        '<div><span>Projeção do mês</span><b>' + brl(m.projecao) + '</b><small>no ritmo atual</small></div>' +
      '</div>' +
      '<div class="pd-exp"><b>Como ler:</b> a barra verde é o que já foi vendido; o traço é onde deveria estar hoje para bater a meta (' + m.dias_passados + ' de ' + m.dias_uteis + ' dias úteis). ' +
      (m.ritmo != null && m.ritmo < 100 ? '<b>O que fazer:</b> retome os orçamentos em aberto, do maior para o menor valor, até chegar a ' + brl(m.por_dia) + ' por dia.' : '<b>O que fazer:</b> mantenha o ritmo; confirme as consultas de avaliação para não perder vendas.') + '</div></div>'
  }

  function blocoSaude(d) {
    var s = d.saude, t = s.nota >= 75 ? 'ok' : s.nota >= 50 ? 'aten' : 'ruim'
    var partes = [['Sobra depois das despesas', s.partes.sobra, '35%', 'Vai a 100 quando sobram 25% ou mais da receita.'], ['Conversão de orçamentos', s.partes.conversao, '20%', '100 com 80% dos orçamentos aprovados; 0 com 40%.'], ['Meta de vendas', s.partes.meta, '25%', 'Quanto da meta foi atingido, em média, nos meses do período.'], ['Comparecimento', s.partes.comparecimento, '20%', '100 com até 10% de faltas; 0 com 30% ou mais.']]
    return '<div class="pd-card pd-saude"><div class="pd-box-t">Saúde do negócio</div><div class="pd-box-s">Uma nota de 0 a 100 que junta quatro sinais</div>' +
      '<div class="pd-nota ' + t + '"><b>' + s.nota + '</b><span>' + esc(s.rotulo) + '</span></div>' +
      partes.map(function (x) { return '<div class="pd-parte"><div class="pd-parte-h"><span>' + x[0] + ' <em>peso ' + x[2] + '</em></span><b>' + (x[1] == null ? 'sem meta' : x[1] + ' pts') + '</b></div><div class="pd-mini"><i class="' + tomV(x[1], 75, 50) + '" style="width:' + (x[1] || 0) + '%"></i></div><div class="pd-parte-e">' + x[3] + '</div></div>' }).join('') +
      '</div>'
  }

  function blocoAcoes(d) {
    if (!d.acoes.length) return caixa_('O que fazer agora', 'Nada pedindo atenção urgente', '<div class="pd-vazio">Os indicadores estão dentro do esperado. Siga acompanhando a meta do mês e as confirmações.</div>')
    var NIV = { alto: 'Urgente', medio: 'Importante', baixo: 'Sugestão' }
    return caixa_('O que fazer agora', 'Os pontos que mais pesam no resultado, em ordem de prioridade', '<div class="pd-acoes">' + d.acoes.map(function (a) {
      return '<div class="pd-acao ' + a.nivel + '"><div class="pd-acao-t"><span class="pd-niv">' + NIV[a.nivel] + '</span>' + esc(a.titulo) + '</div><div class="pd-acao-p"><b>Por quê:</b> ' + esc(a.porque) + '</div><div class="pd-acao-p"><b>O que fazer:</b> ' + esc(a.fazer) + '</div>' + (a.botao ? '<div>' + botao(a.botao.texto, a.botao, a.nivel === 'alto') + '</div>' : '') + '</div>'
    }).join('') + '</div>')
  }

  function geral(d) {
    var r = d.resumo
    return '<div class="pd-g2">' + blocoMeta(d) + blocoSaude(d) + '</div>' +
      blocoAcoes(d) +
      '<div class="pd-secao">Resumo do período</div><div class="pd-grade4">' +
        kpi('Receita (caixa)', brl(r.receita), 'Média de ' + brlK(r.receita / d.periodo.meses) + ' por mês', '<b>O que é:</b> dinheiro que entrou no caixa. <b>Para crescer:</b> cobre as parcelas vencidas e converta mais orçamentos.') +
        kpi('Despesas', brl(r.despesas), r.divida ? 'Inclui ' + brlK(r.divida) + ' de parcelas de empréstimo' : 'Tudo que saiu do caixa', '<b>O que é:</b> tudo que foi pago no período. <b>Fique de olho:</b> nas 3 maiores categorias, na aba Financeiro.', 'neutro') +
        kpi('Sobra depois de tudo', brl(r.sobra), p(r.margem) + ' da receita', '<b>O que é:</b> receita menos todas as despesas' + (r.divida ? ', inclusive empréstimos' : '') + '. <b>Saudável:</b> 15% ou mais.', tomV(r.margem, 15, 5)) +
        kpi('Resultado da operação', brl(r.resultado_operacional), p(r.margem_operacional) + ' da receita, sem empréstimos', '<b>O que é:</b> quanto a clínica gera antes de pagar dívidas. Mostra se o negócio em si se paga.', tomV(r.margem_operacional, 25, 10)) +
        kpi('Vendas (orçamentos aprovados)', brl(r.vendas), 'Média de ' + brlK(r.vendas_media) + ' por mês · ticket ' + brlK(r.ticket), '<b>O que é:</b> valor dos tratamentos fechados. Vira receita conforme as parcelas são pagas.') +
        kpi('Conversão de orçamentos', p(r.conversao), n(r.orcamentos.aprovado) + ' aprovados de ' + n(r.orcamentos.total) + ' · ' + n(r.orcamentos.aberto) + ' em aberto', '<b>O que é:</b> quantos orçamentos viram tratamento. <b>Meta:</b> 60% ou mais. <b>Para subir:</b> retorno em até 48 h depois da avaliação.', tomV(r.conversao, 60, 45)) +
        kpi('Faltas (no-show)', p(r.noshow), n(r.faltas) + ' faltas em ' + n(r.atendimentos + r.faltas) + ' consultas', '<b>O que é:</b> consultas marcadas em que o paciente não veio. <b>Saudável:</b> até 15%. <b>Para baixar:</b> confirmação na véspera.', tomV(r.noshow, 15, 20, true)) +
        kpi('Atendimentos', n(r.atendimentos), 'Média de ' + n(Math.round(r.atendimentos / d.periodo.meses)) + ' por mês', '<b>O que é:</b> consultas realizadas. Compare com a capacidade das cadeiras para ver espaço livre na agenda.', 'neutro') +
      '</div>' +
      '<div class="pd-g2">' + caixa_('Receita e despesa por mês', 'O último mês é parcial (até hoje)', '<div class="pd-graf"><canvas id="pd-c-recdesp"></canvas></div><div class="pd-exp"><b>Como ler:</b> quando a linha laranja (despesa) passa da barra verde (receita), o mês fechou no vermelho.</div>') + blocoEquilibrio(d) + '</div>'
  }

  function blocoEquilibrio(d) {
    var e = d.equilibrio
    return caixa_('Ponto de equilíbrio e próximos meses', 'Média dos últimos 6 meses fechados', '<div class="pd-eq">' +
      '<div class="pd-eq-l"><span>Despesa da operação por mês</span><b>' + brl(e.despesa_operacao) + '</b></div>' +
      '<div class="pd-eq-l"><span>Despesa com parcelas de empréstimo</span><b>' + brl(e.com_parcelas) + '</b></div>' +
      '<div class="pd-eq-l"><span>Receita média por mês</span><b>' + brl(e.receita_media) + '</b></div>' +
      '<div class="pd-eq-l ' + (e.folga >= 0 ? 'ok' : 'ruim') + '"><span>' + (e.folga >= 0 ? 'Folga acima do equilíbrio' : 'Falta para empatar') + '</span><b>' + brl(Math.abs(e.folga)) + '</b></div>' +
      '<div class="pd-mini" style="margin:6px 0 4px"><i class="' + (e.cobertura >= 110 ? 'ok' : e.cobertura >= 100 ? 'aten' : 'ruim') + '" style="width:' + Math.min(100, (e.cobertura || 0) / 1.5) + '%"></i></div>' +
      '<div class="pd-parte-e">A receita cobre ' + (e.cobertura == null ? '—' : e.cobertura + '%') + ' das despesas. Abaixo de 100%, a clínica gasta mais do que recebe.</div></div>' +
      '<div class="pd-prox">' + d.proximos.map(function (x) { return '<div><span>' + esc(mesRot(x.mes)) + '</span><b class="' + (x.sobra >= 0 ? 'pos' : 'neg') + '">' + (x.sobra >= 0 ? '+' : '−') + brlK(Math.abs(x.sobra)) + '</b><small>se repetir a média</small></div>' }).join('') + '</div>')
  }

  // ── Financeiro ────────────────────────────────────────────────────────
  function financeiro(d) {
    var r = d.resumo, tot = d.categorias.reduce(function (s, c) { return s + c.valor }, 0) || 1
    var linhas = d.serie.map(function (m) { var s = m.receita - m.despesa; return '<tr><td>' + esc(mesRot(m.mes)) + (m.parcial ? ' <em class="pd-parc">parcial</em>' : '') + '</td><td class="num">' + brl(m.receita) + '</td><td class="num">' + brl(m.despesa) + '</td><td class="num">' + brl(m.divida) + '</td><td class="num ' + (s >= 0 ? 'pos' : 'neg') + '">' + brl(s) + '</td><td class="num">' + (m.receita ? p(s / m.receita * 100) : '—') + '</td></tr>' }).join('')
    return '<div class="pd-grade4">' +
      kpi('Receita', brl(r.receita), '', '<b>O que é:</b> entradas no caixa do período.') +
      kpi('Despesas', brl(r.despesas), '', '<b>O que é:</b> todas as saídas, inclusive parcelas de empréstimo.', 'neutro') +
      kpi('Parcelas de empréstimo', brl(r.divida), r.receita ? p(r.divida / r.receita * 100) + ' da receita' : '', '<b>O que é:</b> saídas nas categorias de empréstimo, financiamento ou dívida. <b>Fique de olho:</b> acima de 15% da receita aperta o caixa.', tomV(r.receita ? r.divida / r.receita * 100 : 0, 10, 15, true)) +
      kpi('Sobra', brl(r.sobra), p(r.margem) + ' da receita', '<b>Saudável:</b> 15% ou mais.', tomV(r.margem, 15, 5)) +
      '</div><div class="pd-g2">' +
      caixa_('Para onde vai o dinheiro', 'As maiores categorias de despesa no período', '<div class="pd-cats">' + d.categorias.map(function (c) { return '<div class="pd-cat"><span>' + esc(c.nome) + '</span><b>' + brl(c.valor) + '</b><em>' + p(c.pct) + '</em><div class="pd-mini"><i style="width:' + (c.valor / d.categorias[0].valor * 100).toFixed(1) + '%"></i></div></div>' }).join('') + '</div><div class="pd-exp"><b>O que fazer:</b> as três primeiras costumam somar mais da metade das despesas. É nelas que uma renegociação faz diferença.</div>', botao('Contas a pagar', { alvo: 'financeiro', sub: 'contaspagar' })) +
      caixa_('Receita, despesa e sobra por mês', '', '<div class="pd-graf"><canvas id="pd-c-recdesp"></canvas></div>') +
      '</div>' + caixa_('Mês a mês', '', '<div class="pd-tw"><table class="pd-tab"><thead><tr><th>Mês</th><th class="num">Receita</th><th class="num">Despesa</th><th class="num">Empréstimos</th><th class="num">Sobra</th><th class="num">Margem</th></tr></thead><tbody>' + linhas + '</tbody></table></div>', botao('Fluxo de caixa', { alvo: 'financeiro', sub: 'fluxocaixa' }))
  }

  // ── Comercial ─────────────────────────────────────────────────────────
  function comercial(d) {
    var r = d.resumo, o = r.orcamentos
    return '<div class="pd-grade4">' +
      kpi('Vendas no período', brl(r.vendas), 'Média de ' + brlK(r.vendas_media) + ' por mês', '<b>O que é:</b> soma dos orçamentos aprovados.') +
      kpi('Ticket médio', brl(r.ticket), 'por orçamento aprovado', '<b>O que é:</b> valor médio de cada tratamento fechado. <b>Para subir:</b> apresente o plano completo, não só a urgência.', 'neutro') +
      kpi('Conversão', p(r.conversao), n(o.aprovado) + ' aprovados · ' + n(o.reprovado) + ' recusados', '<b>Meta:</b> 60% ou mais. <b>Para subir:</b> retorno em até 48 h e opções de parcelamento.', tomV(r.conversao, 60, 45)) +
      kpi('Em aberto', brl(o.vAberto), n(o.aberto) + ' orçamentos esperando resposta', '<b>O que é:</b> dinheiro na mesa. Cada orçamento retomado pode virar venda ainda este mês.', o.aberto ? 'aten' : 'ok') +
      '</div>' + blocoMeta(d) +
      caixa_('Vendas por mês', 'Orçamentos aprovados, comparados com a meta', '<div class="pd-graf"><canvas id="pd-c-vendas"></canvas></div><div class="pd-exp"><b>Como ler:</b> barras abaixo da linha da meta são meses que não bateram. Veja se coincidem com meses de muitas faltas (aba Agenda e faltas).</div>', botao('Retomar orçamentos em aberto', { alvo: 'crc', fila: 'orcamentos_abertos' }, true))
  }

  // ── Agenda e faltas ───────────────────────────────────────────────────
  function agenda(d) {
    var r = d.resumo, pior = d.semana.slice().sort(function (a, b) { return b.taxa - a.taxa })[0]
    var perda = r.atendimentos ? r.faltas * (r.receita / r.atendimentos) : 0
    return '<div class="pd-grade4">' +
      kpi('Atendimentos', n(r.atendimentos), '', '<b>O que é:</b> consultas realizadas no período.', 'neutro') +
      kpi('Faltas', n(r.faltas), p(r.noshow) + ' das consultas', '<b>Saudável:</b> até 15%.', tomV(r.noshow, 15, 20, true)) +
      kpi('Agenda que não virou receita', brlK(perda), 'estimativa', '<b>Como é calculado:</b> faltas × receita média por atendimento. É um teto: parte das faltas é remarcada.', perda ? 'aten' : 'ok') +
      kpi('Pior dia para faltas', pior ? esc(pior.dia) : '—', pior ? p(pior.taxa) + ' de faltas' : '', '<b>O que fazer:</b> reforce a confirmação das consultas desse dia e evite encaixar avaliações novas nele.', 'neutro') +
      '</div><div class="pd-g2">' +
      caixa_('Atendimentos e faltas por mês', '', '<div class="pd-graf"><canvas id="pd-c-agenda"></canvas></div>') +
      caixa_('Faltas por dia da semana', 'Quanto maior a barra, mais faltas', '<div class="pd-graf"><canvas id="pd-c-semana"></canvas></div><div class="pd-exp"><b>O que fazer:</b> confirme pelo WhatsApp na véspera e no dia; quem não responder recebe uma ligação.</div>', botao('Abrir confirmações', { alvo: 'confirmacoes' }, true)) +
      '</div>'
  }

  // ── Dentistas ─────────────────────────────────────────────────────────
  function dentistas(d) {
    if (!d.dentistas.length) return caixa_('Dentistas', '', '<div class="pd-vazio">Sem atendimentos no período.</div>')
    var linhas = d.dentistas.map(function (x) { return '<tr><td class="nome">' + esc(x.nome) + '</td><td class="num">' + n(x.atendimentos) + '</td><td class="num">' + brl(x.vendas) + '</td><td class="num">' + p(x.share) + '</td><td class="num"><span class="pd-pill ' + tomV(x.conversao, 60, 45) + '">' + p(x.conversao) + '</span></td><td class="num"><span class="pd-pill ' + tomV(x.noshow, 15, 20, true) + '">' + p(x.noshow) + '</span></td></tr>' }).join('')
    return caixa_('Produção por dentista', 'Só o primeiro nome, como em todo relatório', '<div class="pd-tw"><table class="pd-tab"><thead><tr><th>Dentista</th><th class="num">Atendimentos</th><th class="num">Vendas</th><th class="num">% das vendas</th><th class="num">Conversão</th><th class="num">Faltas</th></tr></thead><tbody>' + linhas + '</tbody></table></div>' +
      '<div class="pd-exp"><b>Como ler:</b> conversão é quanto dos orçamentos do dentista virou tratamento (meta 60%); faltas é a taxa de no-show da agenda dele (saudável até 15%). <b>O que fazer:</b> quem converte pouco pode precisar de apoio na apresentação do plano; quem tem muitas faltas precisa de confirmação reforçada.</div>') +
      caixa_('Vendas por dentista', '', '<div class="pd-graf"><canvas id="pd-c-dent"></canvas></div>')
  }

  // ── Pacientes (RFV) ───────────────────────────────────────────────────
  function pacientes(d) {
    var s = d.pacientes.segmentos
    var SEG = [
      ['campeoes', 'Campeões', 'Vêm sempre e estão entre os que mais pagaram.', 'Peça indicação e ofereça o Klinik Club ou plano da clínica.', null, 'ok'],
      ['fieis', 'Frequentes', 'Voltaram nos últimos 6 meses.', 'Mantenha o retorno semestral agendado antes de saírem da clínica.', null, ''],
      ['novos', 'Novos', 'Primeira consulta nos últimos 90 dias.', 'Garanta o retorno e apresente o plano de tratamento completo.', null, ''],
      ['em_risco', 'Em risco', 'Sem voltar há 6 a 12 meses.', 'Convide para uma revisão agora: é o grupo mais fácil de recuperar.', { alvo: 'crc', inativos: true }, 'aten'],
      ['inativos', 'Inativos', 'Sem voltar há mais de 1 ano.', 'Campanha de reativação com uma condição para a volta.', { alvo: 'crc', inativos: true }, 'ruim']]
    return '<div class="pd-exp pd-exp-solta"><b>Como funciona:</b> cada paciente atendido entra num grupo pela data da última visita, pela frequência e pelo valor que já pagou (RFV). Total de ' + n(d.pacientes.total) + ' pacientes com atendimento.</div>' +
      '<div class="pd-segs">' + SEG.map(function (g) { return '<div class="pd-card pd-seg ' + g[5] + '"><div class="pd-kpi-r">' + g[1] + '</div><div class="pd-kpi-v">' + n(s[g[0]]) + '</div><div class="pd-kpi-a">' + g[2] + '</div><div class="pd-exp"><b>O que fazer:</b> ' + g[3] + '</div>' + (g[4] && s[g[0]] ? '<div style="margin-top:10px">' + botao('Abrir no CRC', g[4]) + '</div>' : '') + '</div>' }).join('') + '</div>' +
      (d.pacientes.valor_em_risco ? '<div class="fg-alerta" style="margin-top:16px"><div><b>' + brl(d.pacientes.valor_em_risco) + ' já foram pagos nos últimos 2 anos pelos pacientes em risco.</b> Trazer parte deles de volta é mais barato que conquistar paciente novo.</div></div>' : '') +
      caixa_('Pacientes novos por mês', 'Primeira consulta realizada no mês', '<div class="pd-graf"><canvas id="pd-c-novos"></canvas></div>')
  }

  // ── Caixa Real ────────────────────────────────────────────────────────
  function caixa(d) {
    var cx = d.caixa_real || {}
    var imp = '<div class="pd-imp"><input type="file" id="pd-cx-arq" accept=".json,application/json" hidden><button class="btn" id="pd-cx-bt">' + (cx.meu ? 'Atualizar caixa_real.json' : 'Importar caixa_real.json') + '</button><span>Só você vê esta aba. O arquivo fica guardado na sua conta e nenhum outro usuário, nem administrador, tem acesso.</span></div>'
    if (!cx.meu) return caixa_('Caixa Real', 'A visão de caixa de verdade: conta PJ, contas e cartões dos sócios', '<div class="pd-vazio">Importe o arquivo caixa_real.json do dashboard da Klinik para ver o Caixa Real aqui.</div>' + imp)
    return '<div id="pd-cx">' + caixa_('Caixa Real', 'Carregando…', '<div class="ini-sk" style="margin:20px"></div>') + '</div>'
  }
  async function ligarCaixa() {
    var bt = el('pd-cx-bt'), arq = el('pd-cx-arq')
    function ligarImport() {
      var bt = el('pd-cx-bt'), arq = el('pd-cx-arq'); if (!bt) return
      bt.onclick = function () { arq.click() }
      arq.onchange = async function () {
        var f = this.files[0]; if (!f) return
        bt.disabled = true; bt.textContent = 'Importando…'
        try { var txt = await f.text(); var rr = await apiPost('caixa-real', { dados: txt }); if (!rr || !rr.success) throw new Error((rr && rr.error) || 'Não foi possível importar'); P.d.caixa_real = { meu: true }; P.cx = null; mostrar() }
        catch (e) { bt.disabled = false; bt.textContent = 'Importar caixa_real.json'; alert(e.message) }
      }
    }
    ligarImport()
    if (!(P.d.caixa_real || {}).meu) return
    try {
      if (!P.cx) P.cx = await apiData('caixa-real')
      var box = el('pd-cx'); if (!box) return
      box.innerHTML = desenharCaixa(P.cx.data, P.cx.atualizado_em) + '<div class="pd-imp"><input type="file" id="pd-cx-arq" accept=".json,application/json" hidden><button class="btn" id="pd-cx-bt">Atualizar caixa_real.json</button><span>Só você vê esta aba.</span></div>'
      ligarImport()
    } catch (e) { var b2 = el('pd-cx'); if (b2) b2.innerHTML = '<div class="ag-err">' + esc(e.message) + '</div>' }
  }
  function desenharCaixa(X, quando) {
    var meses = Object.keys(X.by_month || {}).sort()
    var cats = {}
    meses.forEach(function (m) { Object.keys(X.by_month[m]).forEach(function (c) { cats[c] = (cats[c] || 0) + (Number(X.by_month[m][c]) || 0) }) })
    var ordem = Object.keys(cats).filter(function (c) { return cats[c] }).sort(function (a, b) { return cats[b] - cats[a] })
    var tot = function (m) { return Object.keys(X.by_month[m]).reduce(function (s, c) { return s + (Number(X.by_month[m][c]) || 0) }, 0) }
    var cab = '<tr><th>Categoria</th>' + meses.map(function (m) { return '<th class="num">' + esc(mesRot(m)) + '</th>' }).join('') + '</tr>'
    var lin = ordem.map(function (c) { return '<tr><td>' + esc(c) + '</td>' + meses.map(function (m) { return '<td class="num">' + brl(X.by_month[m][c] || 0) + '</td>' }).join('') + '</tr>' }).join('')
    var linhaT = '<tr class="pd-tot"><td>Total de saídas</td>' + meses.map(function (m) { return '<td class="num">' + brl(tot(m)) + '</td>' }).join('') + '</tr>'
    function serieLinha(rot, obj, exp) {
      if (!obj) return ''
      return '<tr><td>' + esc(rot) + (exp ? '<div class="pd-parte-e">' + esc(exp) + '</div>' : '') + '</td>' + meses.map(function (m) { return '<td class="num">' + (obj[m] == null ? '—' : brl(obj[m])) + '</td>' }).join('') + '</tr>'
    }
    var fluxo = serieLinha('Entradas registradas (Clinicorp)', X.clinicorp_income) + serieLinha('Despesas registradas (Clinicorp)', X.clinicorp_expenses) +
      serieLinha('Transferências para a sócia', X.transfers_to_partner, 'Não é despesa nem retirada sozinha: parte pagou contas da própria clínica.') +
      serieLinha('Pago pela sócia em contas da clínica', X.partner_paid_clinic) + serieLinha('Retirada (o que sobrou para a sócia)', X.withdrawal) +
      serieLinha('Pacientes que pagaram na conta pessoal', X.patients_paid_personal_account)
    var div = X.debt && typeof X.debt === 'object' ? Object.keys(X.debt).filter(function (k) { return typeof X.debt[k] === 'number' }).map(function (k) { return '<div class="pd-eq-l"><span>' + esc(k.replace(/_/g, ' ')) + '</span><b>' + brl(X.debt[k]) + '</b></div>' }).join('') : ''
    return caixa_('Caixa Real · saídas por categoria', (X.note ? esc(X.note) + ' · ' : '') + 'Importado em ' + esc(String(quando || '').slice(0, 16).replace('T', ' ')), '<div class="pd-tw"><table class="pd-tab">' + cab + lin + linhaT + '</table></div>') +
      (fluxo ? caixa_('Movimento entre clínica e sócia', 'Por mês, conforme o caixa_real.json', '<div class="pd-tw"><table class="pd-tab">' + cab.replace('Categoria', 'Linha') + fluxo + '</table></div><div class="pd-exp"><b>Como ler:</b> a transferência para a sócia só vira retirada depois de descontar o que ela pagou de contas da clínica (regime misto).</div>') : '') +
      (div ? caixa_('Dívidas', 'Valores do arquivo', '<div class="pd-eq">' + div + '</div>') : '')
  }

  // ── gráficos ──────────────────────────────────────────────────────────
  function grafico(id, cfg) { var c = el(id); if (!c || !window.Chart) return; P.graficos.push(new Chart(c, cfg)) }
  function graficos(d) {
    var lab = d.serie.map(function (m) { return mesRot(m.mes) + (m.parcial ? '*' : '') })
    var reais = { ticks: { callback: function (v) { return brlK(v) } }, grid: { color: '#EEF2F0' } }
    var base = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + (c.dataset.yAxisID === 'q' || c.dataset.qtd ? n(c.raw) : brl(c.raw)) } } } } }
    grafico('pd-c-recdesp', { type: 'bar', data: { labels: lab, datasets: [
      { label: 'Receita', data: d.serie.map(function (m) { return m.receita }), backgroundColor: '#12805C', borderRadius: 6, order: 2 },
      { label: 'Despesa', type: 'line', data: d.serie.map(function (m) { return m.despesa }), borderColor: '#F06A1D', backgroundColor: '#F06A1D', pointRadius: 3, tension: .3, order: 1 },
      { label: 'Sobra', type: 'line', data: d.serie.map(function (m) { return m.receita - m.despesa }), borderColor: '#2563EB', backgroundColor: '#2563EB', borderDash: [5, 4], pointRadius: 0, tension: .3, order: 0 }] }, options: Object.assign({}, base, { scales: { y: reais, x: { grid: { display: false } } } }) })
    var meta = d.mes_atual.meta
    grafico('pd-c-vendas', { type: 'bar', data: { labels: lab, datasets: [{ label: 'Vendas', data: d.serie.map(function (m) { return m.vendas }), backgroundColor: d.serie.map(function (m) { return meta && m.vendas >= meta ? '#12805C' : '#86D6AE' }), borderRadius: 6 }].concat(meta ? [{ label: 'Meta', type: 'line', data: d.serie.map(function () { return meta }), borderColor: '#CF4A0C', borderDash: [6, 4], pointRadius: 0 }] : []) }, options: Object.assign({}, base, { scales: { y: reais, x: { grid: { display: false } } } }) })
    grafico('pd-c-agenda', { type: 'bar', data: { labels: lab, datasets: [{ label: 'Atendidos', qtd: 1, data: d.serie.map(function (m) { return m.atendidos }), backgroundColor: '#12805C', borderRadius: 6, stack: 's' }, { label: 'Faltas', qtd: 1, data: d.serie.map(function (m) { return m.faltas }), backgroundColor: '#E04848', borderRadius: 6, stack: 's' }] }, options: Object.assign({}, base, { scales: { y: { stacked: true, grid: { color: '#EEF2F0' } }, x: { stacked: true, grid: { display: false } } } }) })
    grafico('pd-c-semana', { type: 'bar', data: { labels: d.semana.map(function (x) { return x.dia }), datasets: [{ label: '% de faltas', qtd: 1, data: d.semana.map(function (x) { return x.taxa }), backgroundColor: d.semana.map(function (x) { return x.taxa > 15 ? '#E04848' : x.taxa > 10 ? '#F59E0B' : '#86D6AE' }), borderRadius: 6 }] }, options: Object.assign({}, base, { plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return p(c.raw) + ' de faltas' } } } }, scales: { y: { ticks: { callback: function (v) { return v + '%' } }, grid: { color: '#EEF2F0' } }, x: { grid: { display: false } } } }) })
    grafico('pd-c-dent', { type: 'bar', data: { labels: d.dentistas.map(function (x) { return x.nome }), datasets: [{ label: 'Vendas', data: d.dentistas.map(function (x) { return x.vendas }), backgroundColor: '#12805C', borderRadius: 6 }] }, options: Object.assign({}, base, { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: reais, y: { grid: { display: false } } } }) })
    grafico('pd-c-novos', { type: 'bar', data: { labels: lab, datasets: [{ label: 'Pacientes novos', qtd: 1, data: d.serie.map(function (m) { return m.novos }), backgroundColor: '#2563EB', borderRadius: 6 }] }, options: Object.assign({}, base, { plugins: { legend: { display: false } }, scales: { y: { grid: { color: '#EEF2F0' }, ticks: { precision: 0 } }, x: { grid: { display: false } } } }) })
  }

  window.loadPainelDono = loadPainelDono
})()
