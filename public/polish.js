// public/polish.js — micro-interações globais do Klinov
// 1) window.toast(msg, tipo): avisos não bloqueantes (vários módulos já chamam
//    toast() quando ela existe, com fallback para alert).
// 2) Paleta de comando (Ctrl+K): pular para qualquer módulo ou paciente.
// 3) Marca o item ativo da sidebar conforme a navegação.
;(function () {
  'use strict'

  // ── Toasts ──────────────────────────────────────────────────────
  function caixaToasts() {
    var c = document.getElementById('pl-toasts')
    if (!c) { c = document.createElement('div'); c.id = 'pl-toasts'; document.body.appendChild(c) }
    return c
  }
  window.toast = function (msg, tipo) {
    if (!msg) return
    var t = document.createElement('div')
    t.className = 'pl-toast' + (tipo === 'erro' ? ' erro' : tipo === 'aviso' ? ' aviso' : '')
    t.innerHTML = '<span class="pl-t-dot"></span><span></span>'
    t.lastChild.textContent = String(msg)
    caixaToasts().appendChild(t)
    setTimeout(function () { t.classList.add('saindo'); setTimeout(function () { t.remove() }, 220) }, 3800)
    t.onclick = function () { t.remove() }
  }

  // ── Sidebar: marca o módulo ativo ───────────────────────────────
  function marcarSidebar(id) {
    document.querySelectorAll('.sidebar-item').forEach(function (it) {
      var m = (it.getAttribute('onclick') || '').match(/nav\('([^']+)'\)/)
      it.classList.toggle('ativo', !!m && m[1] === id)
    })
  }
  if (typeof window.nav === 'function') {
    var navOriginal = window.nav
    window.nav = function (id) { marcarSidebar(id); return navOriginal.apply(this, arguments) }
  }

  // ── Paleta de comando (Ctrl+K) ──────────────────────────────────
  var P = { aberta: false, sel: 0, itens: [], timer: null, seq: 0 }

  function modulos() {
    var lista = []
    document.querySelectorAll('.sidebar-item, .sidebar-home').forEach(function (it) {
      var m = (it.getAttribute('onclick') || '').match(/nav\('([^']+)'\)/)
      if (m) lista.push({ tipo: 'modulo', id: m[1], nome: it.textContent.trim() })
    })
    var vistos = {}
    return lista.filter(function (x) { if (vistos[x.id]) return false; vistos[x.id] = 1; return true })
  }

  function montar() {
    if (document.getElementById('pl-cmd-ov')) return
    var ov = document.createElement('div')
    ov.id = 'pl-cmd-ov'
    ov.innerHTML = '<div id="pl-cmd">' +
      '<input id="pl-cmd-in" placeholder="Para onde? Módulo ou nome do paciente…" autocomplete="off">' +
      '<div id="pl-cmd-lista"></div>' +
      '<div id="pl-cmd-rodape"><span><span class="pl-kbd">↑</span> <span class="pl-kbd">↓</span> navegar</span>' +
      '<span><span class="pl-kbd">Enter</span> abrir</span><span><span class="pl-kbd">Esc</span> fechar</span></div></div>'
    document.body.appendChild(ov)
    ov.onmousedown = function (e) { if (e.target === ov) fechar() }
    var inp = document.getElementById('pl-cmd-in')
    inp.oninput = function () { buscar(inp.value) }
    inp.onkeydown = function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); mover(1) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1) }
      else if (e.key === 'Enter') { e.preventDefault(); abrirSel() }
      else if (e.key === 'Escape') fechar()
    }
  }

  function abrir() {
    montar()
    P.aberta = true
    document.getElementById('pl-cmd-ov').classList.add('open')
    var inp = document.getElementById('pl-cmd-in')
    inp.value = ''
    buscar('')
    setTimeout(function () { inp.focus() }, 30)
  }
  function fechar() {
    P.aberta = false
    var ov = document.getElementById('pl-cmd-ov')
    if (ov) ov.classList.remove('open')
  }

  function desenhar() {
    var box = document.getElementById('pl-cmd-lista')
    if (!box) return
    if (!P.itens.length) { box.innerHTML = '<div class="pl-cmd-sec" style="padding:16px 12px">Nada encontrado</div>'; return }
    var html = '', secAtual = ''
    P.itens.forEach(function (it, i) {
      var sec = it.tipo === 'modulo' ? 'Módulos' : 'Pacientes'
      if (sec !== secAtual) { html += '<div class="pl-cmd-sec">' + sec + '</div>'; secAtual = sec }
      html += '<div class="pl-cmd-item' + (i === P.sel ? ' sel' : '') + '" data-i="' + i + '">' +
        '<span>' + escHtml(it.nome) + '</span>' +
        (it.sub ? '<span class="pl-cmd-sub">' + escHtml(it.sub) + '</span>' : '') + '</div>'
    })
    box.innerHTML = html
    box.querySelectorAll('.pl-cmd-item').forEach(function (n) {
      n.onclick = function () { P.sel = +n.getAttribute('data-i'); abrirSel() }
      n.onmousemove = function () { var i = +n.getAttribute('data-i'); if (P.sel !== i) { P.sel = i; desenhar() } }
    })
    var sel = box.querySelector('.pl-cmd-item.sel')
    if (sel) sel.scrollIntoView({ block: 'nearest' })
  }

  function mover(d) {
    if (!P.itens.length) return
    P.sel = (P.sel + d + P.itens.length) % P.itens.length
    desenhar()
  }

  function abrirSel() {
    var it = P.itens[P.sel]
    if (!it) return
    fechar()
    if (it.tipo === 'modulo' && typeof nav === 'function') nav(it.id)
    if (it.tipo === 'paciente' && typeof abrirProntuario === 'function') abrirProntuario('', it.id)
  }

  function buscar(q) {
    q = String(q || '').trim()
    var ql = q.toLowerCase()
    var mods = modulos().filter(function (m) { return !ql || m.nome.toLowerCase().indexOf(ql) >= 0 })
    P.itens = mods.slice(0, ql ? 5 : 9)
    P.sel = 0
    desenhar()
    clearTimeout(P.timer)
    if (ql.length < 2 || typeof apiData !== 'function') return
    var seq = ++P.seq
    P.timer = setTimeout(function () {
      apiData('busca', { q: q }).then(function (d) {
        if (seq !== P.seq || !P.aberta) return
        var pacs = (d && (d.pacientes || d.data)) || []
        P.itens = P.itens.filter(function (x) { return x.tipo === 'modulo' }).concat(
          pacs.slice(0, 8).map(function (p) {
            return { tipo: 'paciente', id: p.id, nome: p.nome, sub: p.telefone || p.whatsapp || '' }
          }))
        if (P.sel >= P.itens.length) P.sel = 0
        desenhar()
      }).catch(function () {})
    }, 250)
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault()
      P.aberta ? fechar() : abrir()
    }
  })

  // Dica visual no campo de busca do topo
  function dicaAtalho() {
    var sb = document.querySelector('.search-bar')
    if (!sb || document.getElementById('pl-atalho-busca')) return
    var d = document.createElement('span')
    d.id = 'pl-atalho-busca'
    d.innerHTML = '<span class="pl-kbd">Ctrl</span><span class="pl-kbd">K</span>'
    sb.appendChild(d)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', dicaAtalho)
  else dicaAtalho()
  // ── Texto clicável vira botão ───────────────────────────────────
  // Regra de tela do Klinov: nada de frase/palavra solta que abre algo ao clicar;
  // toda ação é um botão. Em vez de reescrever cada tela, este passo acha os
  // textos com cara de link (azul ou sublinhado, sem borda nem fundo) e dá a eles
  // aparência e comportamento de botão. Linhas de tabela, abas, menu e calendário
  // ficam de fora.
  var FORA = '#sidebar,#topbar,nav,table,[class*="tab"],[class*="cal"],[class*="chip"],.kc-drop,.user-menu-dd,.search-dropdown,#pl-cmd,.kl-btn-texto,button'
  function pareceLink(e) {
    if (e.tagName !== 'A' && e.tagName !== 'SPAN') return false
    if (e.classList.contains('kl-btn-texto') || e.closest(FORA)) return false
    var clicavel = e.hasAttribute('onclick') || (e.tagName === 'A' && (e.getAttribute('href') || '#').charAt(0) === '#') || e.hasAttribute('data-opo-edit')
    var cs = getComputedStyle(e)
    if (!clicavel && cs.cursor !== 'pointer') return false
    if (e.children.length > 1 || (e.children.length === 1 && e.children[0].tagName !== 'svg')) return false
    var t = (e.textContent || '').trim()
    if (t.length < 2 || t.length > 48) return false
    if (parseFloat(cs.borderTopWidth) > 0 || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent')) return false
    // "azul de link" em qualquer tom (as telas usam mais de um) ou texto sublinhado
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(cs.color) || [0, 0, 0, 0]
    var azul = +m[3] > 150 && +m[3] > +m[1] + 60 && +m[3] > +m[2] + 30
    return azul || /underline/.test(cs.textDecorationLine || cs.textDecoration || '')
  }
  function abotoar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return
    var lista = raiz.querySelectorAll('a,span')
    for (var i = 0; i < lista.length; i++) {
      var e = lista[i]
      if (!pareceLink(e)) continue
      e.classList.add('kl-btn-texto')
      e.setAttribute('role', 'button')
      if (!e.hasAttribute('tabindex')) e.setAttribute('tabindex', '0')
    }
  }
  document.addEventListener('keydown', function (ev) {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.classList && ev.target.classList.contains('kl-btn-texto')) { ev.preventDefault(); ev.target.click() }
  })
  // ── Botões com estilo escrito à mão: mesmas medidas em todo o sistema ──
  // Mais de 150 botões definiam tamanho, fonte e canto por conta própria (64 combinações).
  // Aqui só as medidas são padronizadas (normal ou pequeno); cor e fundo ficam como estão,
  // porque várias telas trocam a cor do botão para indicar seleção.
  var FORA_BT = '#sidebar,#topbar,.odont-dentition,.odont-proc-page,[class*="cal"],[class*="chip"],[class*="tab"],.dp-nav,.kc-drop,.user-menu-dd,#pl-cmd,.oc-menu'
  var JA_PADRAO = /(^|\s)(btn|ag-btn-novo|pdt-btn-outline|pdt-btn-fill|pdt-icon-btn|icon-btn|oc-ic|oc-menu-i|modal-close|ctrl-listar|ctrl-expand|login-btn|dp-nav-btn|kl-bt|kl-btn-texto)(\s|$)/
  function padronizar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return
    var lista = raiz.querySelectorAll('button[style]')
    for (var i = 0; i < lista.length; i++) {
      var b = lista[i]
      if (JA_PADRAO.test(b.className || '') || b.closest(FORA_BT)) continue
      var t = (b.textContent || '').trim()
      if (t.length < 2 || !/[A-Za-zÀ-ú]/.test(t)) continue // só ícone ou símbolo
      var st = b.style, cs = getComputedStyle(b)
      if (cs.position === 'absolute' || cs.position === 'fixed') continue
      var semFundo = (cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent') && parseFloat(cs.borderTopWidth) === 0
      if (semFundo) {
        // texto clicável ("Baixa", "Cobrar"): vira botão pequeno contornado
        var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(cs.color) || [0, 0, 0, 0]
        b.classList.add('kl-btn-texto'); if (+m[1] > 150 && +m[2] < 90 && +m[3] < 90) b.classList.add('perigo')
        continue
      }
      var pequeno = parseFloat(st.fontSize || cs.fontSize) <= 12 || parseFloat(cs.paddingTop) <= 6
      b.classList.add('kl-bt'); if (pequeno) b.classList.add('kl-bt-p')
    }
  }

  var filaBotoes = [], agendado = false
  function processarFila() { agendado = false; var f = filaBotoes; filaBotoes = []; f.forEach(function (n) { abotoar(n); padronizar(n) }) }
  function iniciarBotoes() {
    abotoar(document.body); padronizar(document.body)
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) {
        var n = muts[i].addedNodes[j]
        if (n.nodeType === 1) filaBotoes.push(n.parentNode && n.parentNode.nodeType === 1 ? n.parentNode : n)
      }
      if (filaBotoes.length && !agendado) { agendado = true; requestAnimationFrame(processarFila) }
    }).observe(document.body, { childList: true, subtree: true })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarBotoes); else iniciarBotoes()

  // ── Novidades do sistema (rodapé do menu) ───────────────────────
  // O que mudou no Klinov, da mais recente para a mais antiga. Ao publicar algo
  // que o usuário percebe, acrescente uma linha no topo.
  var NOVIDADES = [
    ['03/12/2026', 'Minha conta (no menu do usuário): plano, cobranças, planos e serviços, termos, integrações e suporte. Dashboard analítico com filtros por mês e ano.'],
    ['03/12/2026', 'Novo visual: odontograma com três vistas por arcada e painel de procedimentos; orçamento com campos em grade e itens em cartões; relatórios com menu por categoria; menu do usuário com atalhos de suporte e tutoriais.'],
    ['03/12/2026', 'Visual: botões com o mesmo tamanho em todas as telas. Orçamentos em colunas (status, data, tratamento, responsável e valor) com as ações no menu ⋮. Odontograma com a vista oclusal e as faces de cada dente.'],
    ['03/12/2026', 'Ficha › Financeiro: cada tratamento mostra as 4 etapas (Lançamento, Check-out, Pagamento e Recebimento). Contas a receber: opção "Exibir lançamentos sem check-out".'],
    ['03/12/2026', 'Configurações › Prontuário › Geral: sessões de procedimento e registro de tempo de execução. Configurações › Relatórios: contas do DRE por categoria.'],
    ['03/12/2026', 'Dashboard: parcelamento médio por profissional. Relatórios: Marcadores também no grupo Geral.'],
    ['02/12/2026', 'Agenda: preferência "Mostrar horário de almoço" — desligada, o intervalo entre os turnos some da grade.'],
    ['02/12/2026', 'CRC: anexe imagem ou PDF ao registrar uma interação. Contas a pagar: lista de contas recorrentes. Novo relatório de confirmações e alertas enviados.'],
    ['02/12/2026', 'Dashboard: novos gráficos de notas e recibos emitidos, oportunidades × vendas realizadas e parcelamento médio.'],
    ['02/12/2026', 'Configurações: Caixa (senha nas operações e formas aceitas), Prontuário › Geral (numeração automática), Relatórios (IR, CSLL e saldo inicial) e Assinatura eletrônica.'],
    ['01/12/2026', 'Relatório "Todos lançamentos" (Financeiro): vendas, parcelas, contas a pagar e conta corrente numa lista só.'],
    ['01/12/2026', 'Agenda: novas preferências — mostrar lista de espera, visualização detalhada na semana e modo conforto.'],
    ['01/12/2026', 'Profissional › Assinatura: envie a imagem da assinatura para sair nos documentos emitidos.'],
    ['01/12/2026', 'Odontograma: "+ Adicionar procedimento" abre o orçamento já com o dente escolhido.'],
    ['01/12/2026', 'Orçamentos: Aprovar, Desaprovar e Enviar por e-mail direto da lista.'],
    ['01/12/2026', 'Parcelas: escolha a data do 1º vencimento ao gerar as parcelas.'],
    ['01/12/2026', 'Clínica nova já começa com a tabela Particular e 137 procedimentos para preencher os valores.'],
    ['01/12/2026', 'Correções: cadastro de profissional, emissão de recibo, exportação de procedimentos e lista de pacientes inativos.']
  ]
  window.abrirNovidades = function () {
    var velho = document.getElementById('pl-nov-ov'); if (velho) velho.remove()
    var ov = document.createElement('div'); ov.id = 'pl-nov-ov'
    ov.innerHTML = '<div id="pl-nov"><div class="pl-nov-h"><span>Novidades do sistema</span><button type="button" class="btn" id="pl-nov-x">Fechar</button></div><div class="pl-nov-b"></div></div>'
    var corpo = ov.querySelector('.pl-nov-b')
    NOVIDADES.forEach(function (n) {
      var linha = document.createElement('div'); linha.className = 'pl-nov-i'
      var d = document.createElement('small'); d.textContent = n[0]
      var t = document.createElement('div'); t.textContent = n[1]
      linha.appendChild(d); linha.appendChild(t); corpo.appendChild(linha)
    })
    document.body.appendChild(ov)
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove() })
    ov.querySelector('#pl-nov-x').onclick = function () { ov.remove() }
  }

  // ── Confirmação de senha (campo mascarado) ───────────────────────
  // window.pedirSenha(mensagem) → Promise com a senha digitada ou null se cancelar.
  window.pedirSenha = function (mensagem) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.id = 'pl-senha-ov'
      ov.innerHTML = '<div id="pl-senha"><div class="pl-nov-h" style="font-size:20px"><span>Confirmar senha</span></div><div style="padding:20px 24px">' +
        '<div id="pl-senha-msg" style="font-size:14px;color:var(--text2);line-height:1.5;margin-bottom:16px"></div>' +
        '<label for="pl-senha-in" style="display:block;font-size:12px;font-weight:500;color:var(--text3);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px">Sua senha</label>' +
        '<input type="password" id="pl-senha-in" autocomplete="current-password" style="width:100%;box-sizing:border-box;border:1.5px solid var(--border);border-radius:6px;padding:9px 12px;font-size:14px;color:var(--text);background:var(--surface);outline:none">' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px"><button type="button" class="btn" id="pl-senha-c">Cancelar</button><button type="button" class="btn btn-orange" id="pl-senha-ok">Confirmar</button></div></div></div>'
      ov.querySelector('#pl-senha-msg').textContent = mensagem || 'Confirme sua senha para continuar.'
      document.body.appendChild(ov)
      var inp = ov.querySelector('#pl-senha-in')
      function fim(val) { ov.remove(); resolve(val) }
      ov.querySelector('#pl-senha-c').onclick = function () { fim(null) }
      ov.querySelector('#pl-senha-ok').onclick = function () { fim(inp.value || null) }
      inp.onkeydown = function (e) { if (e.key === 'Enter') fim(inp.value || null); if (e.key === 'Escape') fim(null) }
      setTimeout(function () { inp.focus() }, 30)
    })
  }

})()
