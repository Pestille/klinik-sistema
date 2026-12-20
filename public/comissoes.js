// public/comissoes.js — Comissão em valor fixo por procedimento (aba de comissão do profissional)
// Klinov — Campo Grande, MS
;(function () {
  'use strict'

  function esc(s) { return escHtml(s == null ? '' : s) }
  function val(id) { var e = document.getElementById(id); return e ? e.value : '' }
  var INPUT = 'width:100%;box-sizing:border-box;border:1.5px solid var(--border);border-radius:6px;padding:9px 12px;font-size:14px;color:var(--text);background:var(--surface);outline:none'
  var LABEL = 'display:block;font-size:12px;font-weight:500;color:var(--text3);margin-bottom:4px'

  window.renderComissaoProcedimento = async function (raiz, profId, tabelas) {
    var box = document.createElement('div')
    box.style.marginTop = '32px'
    raiz.appendChild(box)

    async function carregar() {
      try {
        var d = await apiData('comissoes-procedimento', { profissional_id: profId })
        desenhar(d.regras || [])
      } catch (e) { box.innerHTML = '<div style="color:var(--red)">' + esc(e.message) + '</div>' }
    }

    function desenhar(regras) {
      var linhas = regras.map(function (r) {
        return '<tr><td>' + esc(r.procedimento_nome) + '</td><td>' + esc(r.tabela_preco) + '</td>' +
          '<td style="text-align:right;font-variant-numeric:tabular-nums">' + esc(fmtBrl(r.valor)) + '</td>' +
          '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (r.valor_indicacao !== null && r.valor_indicacao !== undefined && r.valor_indicacao !== '' ? esc(fmtBrl(r.valor_indicacao)) : '—') + '</td>' +
          '<td>' + (r.valido_desde ? esc(fmtDt(r.valido_desde)) : '—') + '</td><td>' + (r.valido_ate ? esc(fmtDt(r.valido_ate)) : '—') + '</td>' +
          '<td><button data-excluir="' + Number(r.id) + '" style="background:transparent;color:var(--red);border:1px solid var(--red);border-radius:4px;padding:3px 8px;font-size:11px;cursor:pointer">Excluir</button></td></tr>'
      }).join('')
      box.innerHTML =
        '<div style="font-size:16px;font-weight:500;color:var(--text);margin-bottom:4px">Valor fixo por procedimento</div>' +
        '<div style="font-size:12px;color:var(--text3);margin-bottom:16px">Pago na execução e tem prioridade sobre a regra geral. Valor zero significa que o procedimento não gera comissão. "Indicação" vale quando o paciente foi trazido pelo próprio profissional (campo "Trazido por dentista" na ficha do paciente).</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr 1fr auto;gap:12px;align-items:end;margin-bottom:16px">' +
          '<div><label style="' + LABEL + '" for="cp-nome">Procedimento</label><input id="cp-nome" maxlength="200" style="' + INPUT + '"></div>' +
          '<div><label style="' + LABEL + '" for="cp-tabela">Tabela</label><select id="cp-tabela" style="' + INPUT + '">' + tabelas.map(function (t) { return '<option' + (t === 'TODAS' ? ' selected' : '') + '>' + esc(t) + '</option>' }).join('') + '</select></div>' +
          '<div><label style="' + LABEL + '" for="cp-valor">Valor (R$)</label><input id="cp-valor" type="number" min="0" step="0.01" style="' + INPUT + '"></div>' +
          '<div><label style="' + LABEL + '" for="cp-ind">Indicação (R$)</label><input id="cp-ind" type="number" min="0" step="0.01" placeholder="Igual" style="' + INPUT + '"></div>' +
          '<div><label style="' + LABEL + '" for="cp-desde">Válido desde</label><input id="cp-desde" type="date" style="' + INPUT + '"></div>' +
          '<div><label style="' + LABEL + '" for="cp-ate">Válido até</label><input id="cp-ate" type="date" style="' + INPUT + '"></div>' +
          '<button id="cp-add" style="background:var(--orange);color:#fff;border:none;border-radius:6px;padding:10px 20px;font-size:13px;font-weight:500;cursor:pointer">Adicionar</button>' +
        '</div>' +
        '<div id="cp-erro" style="color:var(--red);font-size:13px;margin-bottom:8px"></div>' +
        (regras.length
          ? '<table class="tbl" style="width:100%"><thead><tr><th>Procedimento</th><th>Tabela</th><th style="text-align:right">Valor</th><th style="text-align:right">Indicação</th><th>Válido desde</th><th>Válido até</th><th></th></tr></thead><tbody>' + linhas + '</tbody></table>'
          : '<div style="text-align:center;padding:24px;color:var(--text3)">Nenhum valor fixo cadastrado.</div>')

      document.getElementById('cp-add').onclick = async function () {
        var erro = document.getElementById('cp-erro'), nome = val('cp-nome').trim(), valor = val('cp-valor')
        erro.textContent = ''
        if (!nome || valor === '') { erro.textContent = 'Informe o procedimento e o valor.'; return }
        var r = await apiPost('comissoes-procedimento', { profissional_id: profId, procedimento_nome: nome, tabela_preco: val('cp-tabela'), valor: parseFloat(valor), valor_indicacao: val('cp-ind'), valido_desde: val('cp-desde'), valido_ate: val('cp-ate') })
        if (r.success) carregar(); else erro.textContent = r.error || 'Não foi possível salvar.'
      }
      box.querySelectorAll('[data-excluir]').forEach(function (b) {
        b.onclick = async function () {
          if (!confirm('Excluir este valor fixo?')) return
          await apiPost('comissoes-procedimento', { action: 'delete', id: Number(b.getAttribute('data-excluir')) })
          carregar()
        }
      })
    }

    carregar()
  }

  // ── Bônus por meta de venda ──────────────────────────────────────
  var FAIXAS_PADRAO = '30000=500\n40000=1100\n50000=1700\n60000=2200\n70000=2700\n80000=3200\n90000=3600\n100000=4000\n110000=4400'

  function lerFaixas(txt) {
    return String(txt || '').split(/\n+/).map(function (l) {
      var m = l.replace(/\s/g, '').split('=')
      return m.length === 2 ? [parseFloat(m[0].replace(',', '.')), parseFloat(m[1].replace(',', '.'))] : null
    }).filter(function (x) { return x && x[0] > 0 && x[1] >= 0 })
  }
  function mesNome(ym) { var n = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; return n[parseInt(ym.slice(5, 7)) - 1] + '/' + ym.slice(0, 4) }

  window.renderBonusMeta = async function (raiz, profId) {
    var box = document.createElement('div')
    box.style.marginTop = '32px'
    raiz.appendChild(box)
    var hoje = new Date(), ano = hoje.getFullYear() < 2027 ? 2027 : hoje.getFullYear(), formAberto = false

    async function carregar() {
      try {
        var d = await apiData('bonus-meta', { profissional_id: profId, ano: ano })
        desenhar(d.resultado || { configs: [], meses: [], premios: [] })
      } catch (e) { box.innerHTML = '<div style="font-size:16px;font-weight:500;margin-bottom:8px">Bônus por meta de venda</div><div style="color:var(--red)">' + esc(e.message) + '</div>' }
    }

    function regraTxt(c) {
      var fx = []
      try { fx = typeof c.faixas === 'string' ? JSON.parse(c.faixas) : c.faixas } catch (e) {}
      return '<div style="font-size:13px;color:var(--text2);line-height:1.6">Meta do mês: <b>' + esc(fmtBrl(c.meta)) + '</b> em venda particular aprovada.<br>' +
        'Faixas: ' + (fx || []).map(function (f) { return 'a partir de ' + esc(fmtBrl(f[0])) + ' = ' + esc(fmtBrl(f[1])) }).join(' · ') +
        (Number(c.incremento) > 0 && Number(c.passo) > 0 ? '<br>Acima da última faixa: + ' + esc(fmtBrl(c.incremento)) + ' a cada ' + esc(fmtBrl(c.passo)) : '') +
        '<br>Prêmios (sobre a soma dos bônus mensais, só se bater a meta em todos os meses): trimestre ' + (Number(c.trimestral_pct) || 0) + '% · semestre ' + (Number(c.semestral_pct) || 0) + '% · ano ' + (Number(c.anual_pct) || 0) + '%' +
        '<br>Vigência: ' + (c.valido_desde ? esc(fmtDt(c.valido_desde)) : 'sempre') + (c.valido_ate ? ' até ' + esc(fmtDt(c.valido_ate)) : '') +
        (c.observacao ? '<br>' + esc(c.observacao) : '') + '</div>'
    }

    function desenhar(r) {
      var cfgs = r.configs || []
      var anos = []; for (var a = 2026; a <= Math.max(2028, hoje.getFullYear() + 1); a++) anos.push(a)
      var h = '<div style="font-size:16px;font-weight:500;color:var(--text);margin-bottom:4px">Bônus por meta de venda</div>' +
        '<div style="font-size:12px;color:var(--text3);margin-bottom:16px">Conta só orçamento particular aprovado no mês com este profissional no orçamento (total menos desconto). Desaprovação desconta no mês em que acontece. Presença, NPS e permanência na parceria não são calculados: confira antes de pagar.</div>'
      if (cfgs.length) {
        h += cfgs.map(function (c) {
          return '<div style="border:1px solid var(--border);border-radius:8px;padding:14px 16px;margin-bottom:10px;display:flex;gap:16px;align-items:flex-start;justify-content:space-between">' + regraTxt(c) +
            '<button data-bm-excluir="' + Number(c.id) + '" style="background:transparent;color:var(--red);border:1px solid var(--red);border-radius:4px;padding:3px 8px;font-size:11px;cursor:pointer;white-space:nowrap">Excluir</button></div>'
        }).join('')
      } else {
        h += '<div style="color:var(--text3);font-size:13px;margin-bottom:10px">Nenhuma regra de bônus cadastrada para este profissional.</div>'
      }
      h += '<button id="bm-novo" style="background:transparent;color:var(--brand-2,#0B6B4F);border:1px solid var(--brand-2,#0B6B4F);border-radius:6px;padding:8px 14px;font-size:13px;cursor:pointer;margin-bottom:16px">' + (formAberto ? 'Fechar cadastro' : 'Cadastrar regra de bônus') + '</button>'
      if (formAberto) {
        h += '<div style="border:1px solid var(--border);border-radius:8px;padding:16px;margin-bottom:16px">' +
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px">' +
            '<div><label style="' + LABEL + '" for="bm-meta">Meta do mês (R$)</label><input id="bm-meta" type="number" min="0" step="0.01" value="30000" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-passo">Acima da última faixa: a cada (R$)</label><input id="bm-passo" type="number" min="0" step="0.01" value="10000" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-inc">soma ao bônus (R$)</label><input id="bm-inc" type="number" min="0" step="0.01" value="400" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-tri">Prêmio trimestral (%)</label><input id="bm-tri" type="number" min="0" step="0.01" value="10" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-sem">Prêmio semestral (%)</label><input id="bm-sem" type="number" min="0" step="0.01" value="15" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-anu">Prêmio anual (%)</label><input id="bm-anu" type="number" min="0" step="0.01" value="25" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-desde">Válido desde</label><input id="bm-desde" type="date" style="' + INPUT + '"></div>' +
            '<div><label style="' + LABEL + '" for="bm-ate">Válido até</label><input id="bm-ate" type="date" style="' + INPUT + '"></div>' +
          '</div>' +
          '<div style="margin-bottom:12px"><label style="' + LABEL + '" for="bm-faixas">Faixas: uma por linha, "vendeu a partir de = bônus"</label><textarea id="bm-faixas" rows="6" style="' + INPUT + ';font-variant-numeric:tabular-nums">' + FAIXAS_PADRAO + '</textarea></div>' +
          '<div style="margin-bottom:12px"><label style="' + LABEL + '" for="bm-obs">Observação</label><input id="bm-obs" maxlength="500" style="' + INPUT + '"></div>' +
          '<div id="bm-erro" style="color:var(--red);font-size:13px;margin-bottom:8px"></div>' +
          '<button id="bm-salvar" style="background:var(--cta,#CF4A0C);color:#fff;border:none;border-radius:6px;padding:10px 20px;font-size:13px;font-weight:500;cursor:pointer">Salvar regra</button></div>'
      }
      h += '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><label style="font-size:13px;color:var(--text2)" for="bm-ano">Resultado do ano</label><select id="bm-ano" style="' + INPUT + ';width:auto">' + anos.map(function (a) { return '<option' + (a === ano ? ' selected' : '') + '>' + a + '</option>' }).join('') + '</select></div>'
      var ms = (r.meses || []).filter(function (m) { return m.com_regra || m.venda })
      if (ms.length) {
        h += '<table class="tbl" style="width:100%;margin-bottom:16px"><thead><tr><th>Mês</th><th style="text-align:right">Vendido (particular)</th><th style="text-align:right">Desaprovado</th><th style="text-align:right">Líquido</th><th>Meta</th><th style="text-align:right">Bônus</th><th>Próximo gatilho</th><th>Pagar em</th></tr></thead><tbody>' +
          ms.map(function (m) {
            var st = !m.com_regra ? '<span style="color:var(--text3)">sem regra</span>' : m.bateu ? '<span class="badge badge-green">Bateu</span>' : '<span class="badge badge-orange">Não bateu</span>'
            return '<tr><td>' + mesNome(m.mes) + '</td><td style="text-align:right;font-variant-numeric:tabular-nums">' + esc(fmtBrl(m.aprovado)) + '</td><td style="text-align:right;font-variant-numeric:tabular-nums">' + (m.estornado ? esc(fmtBrl(m.estornado)) : '—') + '</td>' +
              '<td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">' + esc(fmtBrl(m.venda)) + '</td><td>' + st + '</td>' +
              '<td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">' + (m.com_regra ? esc(fmtBrl(m.bonus)) : '—') + '</td>' +
              '<td style="font-size:12px;color:var(--text3)">' + (m.com_regra && m.proximo_gatilho ? esc(fmtBrl(m.proximo_gatilho)) + ' (faltam ' + esc(fmtBrl(m.falta)) + ')' : '—') + '</td>' +
              '<td style="font-size:12px;color:var(--text3)">' + (m.com_regra && m.bonus ? esc(fmtDt(m.pagar_em)) : '—') + '</td></tr>'
          }).join('') + '</tbody></table>'
      } else {
        h += '<div style="color:var(--text3);font-size:13px;margin-bottom:16px">Sem venda particular nem regra neste ano.</div>'
      }
      if ((r.premios || []).length) {
        h += '<table class="tbl" style="width:100%;margin-bottom:8px"><thead><tr><th>Prêmio por constância</th><th>Meses com meta batida</th><th style="text-align:right">Soma dos bônus</th><th style="text-align:right">Prêmio</th><th>Pagar em</th></tr></thead><tbody>' +
          r.premios.map(function (p) {
            return '<tr><td>' + esc(p.nome) + ' (' + p.pct + '%)</td><td>' + p.meses_batidos + ' de ' + p.meses + '</td><td style="text-align:right;font-variant-numeric:tabular-nums">' + esc(fmtBrl(p.soma_bonus)) + '</td>' +
              '<td style="text-align:right;font-variant-numeric:tabular-nums;font-weight:600">' + (p.ganhou ? esc(fmtBrl(p.valor)) : '—') + '</td><td style="font-size:12px;color:var(--text3)">' + (p.ganhou ? esc(fmtDt(p.pagar_em)) : '—') + '</td></tr>'
          }).join('') + '</tbody></table>' +
          '<div style="font-size:13px;color:var(--text2)">Total do ano até agora (bônus + prêmios): <b>' + esc(fmtBrl(r.total)) + '</b></div>'
      }
      box.innerHTML = h

      document.getElementById('bm-novo').onclick = function () { formAberto = !formAberto; desenhar(r) }
      document.getElementById('bm-ano').onchange = function () { ano = parseInt(this.value); carregar() }
      box.querySelectorAll('[data-bm-excluir]').forEach(function (b) {
        b.onclick = async function () {
          if (!confirm('Excluir esta regra de bônus?')) return
          await apiPost('bonus-meta', { action: 'delete', id: Number(b.getAttribute('data-bm-excluir')) })
          carregar()
        }
      })
      if (formAberto) document.getElementById('bm-salvar').onclick = async function () {
        var erro = document.getElementById('bm-erro'), fx = lerFaixas(val('bm-faixas'))
        erro.textContent = ''
        if (!(parseFloat(val('bm-meta')) > 0)) { erro.textContent = 'Informe a meta do mês.'; return }
        if (!fx.length) { erro.textContent = 'Informe as faixas no formato 30000=500, uma por linha.'; return }
        var res = await apiPost('bonus-meta', { profissional_id: profId, meta: parseFloat(val('bm-meta')), faixas: fx, passo: val('bm-passo'), incremento: val('bm-inc'),
          trimestral_pct: val('bm-tri'), semestral_pct: val('bm-sem'), anual_pct: val('bm-anu'), valido_desde: val('bm-desde'), valido_ate: val('bm-ate'), observacao: val('bm-obs') })
        if (res.success) { formAberto = false; carregar() } else erro.textContent = res.error || 'Não foi possível salvar.'
      }
    }

    carregar()
  }
})()
