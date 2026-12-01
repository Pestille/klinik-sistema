// Testador genérico de formulários: abre, preenche tudo, envia e relata.
// uso: node form.js casos.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path')
const casos = require(path.resolve(process.argv[2])); const BASE = 'http://localhost:3000'
const topo = () => { const v = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 200 && r.height > 100 && cs.position === 'fixed' && +cs.zIndex >= 50 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 }; const xs = [...document.querySelectorAll('body *')].filter(v).filter(e => !/sidebar|topbar|pl-toasts|kc-/.test(e.id)); return xs[xs.length - 1] || null }
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addInitScript(t => { try { localStorage.setItem('klinov_token', t) } catch (e) {} }, fs.readFileSync(__dirname + '/token', 'utf8').trim())
  const p = await ctx.newPage(); let ev = []
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) ev.push('console: ' + m.text().slice(0, 200)) })
  p.on('pageerror', e => ev.push('pageerror: ' + String(e.message).slice(0, 160) + ' @' + String(e.stack || '').split('\n')[1]))
  p.on('response', async r => { const u = r.url().replace(BASE, ''); if (!u.startsWith('/api/')) return; let j = null; try { j = await r.json() } catch (e) {} ; if (r.status() >= 400 || (j && j.success === false && !/Asaas API Key/.test(j.error || ''))) ev.push((r.request().method() === 'POST' ? 'POST ' : 'GET ') + r.status() + ' ' + u.slice(0, 70) + ' → ' + String(j && j.error).slice(0, 140)); else if (r.request().method() === 'POST') ev.push('ok POST ' + u.slice(0, 60)) })
  p.on('dialog', d => { ev.push('dialog ' + d.type() + ': ' + d.message().slice(0, 160)); d.accept('Teste').catch(() => {}) })
  for (const c of casos) {
    ev = []; const sqlAntes = fs.existsSync(__dirname + '/sqlerr.log') ? fs.readFileSync(__dirname + '/sqlerr.log', 'utf8').length : 0
    let falha = ''; const TP = c.pagina ? '(() => document.querySelector(".page.active"))' : '(' + topo.toString() + ')'
    try {
      await p.goto('about:blank'); await p.goto(BASE + '/app' + c.hash); await p.waitForTimeout(1500)
      for (const t of c.abrir || []) {
        if (typeof t === 'function') { await t(p) } else if (t.startsWith('js:')) { await p.evaluate(t.slice(3)) } else {
          const ok = await p.evaluate(({ t, topoSrc }) => { const topo = eval(topoSrc); const raiz = topo() || document.querySelector('.page.active') || document.body; const vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 }; const norm = s => s.replace(/\s+/g, ' ').trim(); let alvo = [...raiz.querySelectorAll('button,a,[onclick],[role=button],.kl-btn-texto,[class*=tab],[class*=card],div,span,li')].filter(vis).filter(e => norm(e.innerText || e.textContent || '') === t || (e.title || '') === t); if (!alvo.length) alvo = [...document.querySelectorAll('button,a,[onclick],[role=button],div,span,li')].filter(vis).filter(e => norm(e.innerText || '') === t); if (!alvo.length) return false; alvo.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length); alvo[0].click(); return true }, { t, topoSrc: TP })
          if (!ok) throw new Error('não achei "' + t + '"')
        }
        await p.waitForTimeout(800)
      }
      const antes = await p.evaluate(topoSrc => { const m = eval(topoSrc)(); if (!m) return null; return { id: m.id || String(m.className).slice(0, 30), campos: [...m.querySelectorAll('input,select,textarea')].filter(e => e.getBoundingClientRect().width > 0 && !e.disabled && !e.readOnly).map(e => (e.id || e.name || e.placeholder || e.type || '?')), botoes: [...m.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.innerText.trim()).filter(Boolean) } }, TP)
      if (!antes) throw new Error('nenhuma janela abriu')
      // preencher
      const pacs = p.locator('input:visible').filter({ has: p.locator('xpath=self::*[contains(translate(@placeholder,"PACIENTE","paciente"),"paciente")]') })
      const hoje = new Date().toISOString().slice(0, 10)
      await p.evaluate(({ topoSrc, hoje, extra }) => { const m = eval(topoSrc)(); const set = (e, v) => { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value'); d && d.set ? d.set.call(e, v) : (e.value = v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) }
        for (const e of m.querySelectorAll('input,select,textarea')) { if (e.getBoundingClientRect().width === 0 || e.disabled || e.readOnly) continue; const k = (e.id + ' ' + e.name + ' ' + (e.placeholder || '')).toLowerCase(); if (extra && extra[e.id] !== undefined) { set(e, extra[e.id]); continue }
          if (e.tagName === 'SELECT') { if (e.selectedIndex <= 0 && e.options.length > 1 && !e.value) { e.selectedIndex = 1; e.dispatchEvent(new Event('change', { bubbles: true })) } continue }
          if (e.type === 'checkbox' || e.type === 'radio' || e.type === 'file' || e.type === 'color' || e.type === 'hidden') continue
          if (e.value) continue
          if (/paciente/.test(k)) continue
          if (/busca|pesquis|search|filtro/.test(k)) continue
          if (e.type === 'date') set(e, hoje); else if (e.type === 'time') set(e, '10:00'); else if (e.type === 'number' || /valor|preco|preço|quant|qtd|meta|percent|taxa|saldo|estoque|minimo|mínimo|parcel|dias|meses/.test(k)) set(e, '10'); else if (e.type === 'email' || /e-?mail/.test(k)) set(e, 'teste@teste.local'); else if (e.type === 'tel' || /telefone|celular|whats|fone/.test(k)) set(e, '(67) 99999-0000'); else if (/cpf/.test(k)) set(e, '529.982.247-25'); else if (/cnpj/.test(k)) set(e, '11.222.333/0001-81'); else if (/cep/.test(k)) set(e, '79002-390'); else set(e, 'Teste automático') } }, { topoSrc: TP, hoje, extra: c.valores || null })
      // campo de paciente com busca
      const pq = await p.evaluate(topoSrc => { const m = eval(topoSrc)(); const e = [...m.querySelectorAll('input')].find(e => e.getBoundingClientRect().width > 0 && /paciente/i.test(e.placeholder + e.id) && !e.value); if (e) { e.setAttribute('data-tpac', '1'); return true } return false }, TP)
      if (pq) { await p.fill('[data-tpac]', 'Carlos'); await p.waitForTimeout(1000); await p.evaluate(() => { const c = [...document.querySelectorAll('div,li,span,a')].filter(e => e.getBoundingClientRect().width > 0 && e.children.length <= 3 && /CARLOS FICT/i.test(e.textContent) && !e.closest('.page')); const a = c.sort((x, y) => x.querySelectorAll('*').length - y.querySelectorAll('*').length)[0]; a && a.click() }); await p.waitForTimeout(400) }
      if (c.antesDeEnviar) await c.antesDeEnviar(p)
      const enviado = await p.evaluate(({ topoSrc, re }) => { const m = eval(topoSrc)(); const bs = [...m.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0 && !e.disabled); const alvo = bs.filter(b => new RegExp(re, 'i').test(b.innerText.trim())).pop(); if (!alvo) return null; alvo.click(); return alvo.innerText.trim() }, { topoSrc: TP, re: c.enviar || '^(\\+ )?(salvar|confirmar|adicionar|criar|cadastrar|ok|gravar|incluir|lançar|registrar|abrir caixa|enviar|agendar|gerar|concluir)' })
      await p.waitForTimeout(1600)
      const depois = await p.evaluate(topoSrc => { const m = eval(topoSrc)(); return m ? (m.id || String(m.className).slice(0, 30)) + ' :: ' + ([...m.querySelectorAll('[class*=err],[id*=err],[style*="C62828"],[style*="var(--red)"]')].map(e => e.innerText.trim()).filter(Boolean).join(' / ').slice(0, 200) || m.innerText.replace(/\s+/g, ' ').slice(0, 90)) : 'fechou' }, TP)
      console.log('\n■ ' + c.nome + '\n  campos(' + antes.campos.length + '): ' + antes.campos.join(', ').slice(0, 330) + '\n  botão usado: ' + enviado + ' | depois: ' + depois)
    } catch (e) { falha = String(e.message).split('\n')[0].slice(0, 200); console.log('\n■ ' + c.nome + '\n  ✗ NÃO EXECUTADO: ' + falha); await p.screenshot({ path: __dirname + '/shots/form-' + c.nome.replace(/[^a-z0-9]/gi, '_') + '.png' }) }
    const sql = fs.existsSync(__dirname + '/sqlerr.log') ? fs.readFileSync(__dirname + '/sqlerr.log', 'utf8').slice(sqlAntes).split('\n').filter(l => l && !/tabelas_preco_itens|estoque_movimentacao|planos_convenio/.test(l)) : []
    ;[...new Set(ev)].forEach(e => console.log('  ' + (e.startsWith('ok') ? '·' : '!') + ' ' + e)); sql.forEach(l => console.log('  !! SQL ' + l.slice(0, 300)))
  }
  await b.close()
})()
