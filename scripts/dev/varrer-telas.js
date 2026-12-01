const { chromium } = require('playwright')
const PAGES = ['home','agenda','crc','crm','confirmacoes','protético','estoque','indicacao','financeiro','alinhadores','metas','pacientes','planos','portal','profissionais','relatorios','tutoriais','usuarios','configuracoes','dashboard']
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage()
  let cur = 'login'; const log = {}
  const add = (k, m) => { (log[cur] = log[cur] || {}); (log[cur][k] = log[cur][k] || []); if (!log[cur][k].includes(m)) log[cur][k].push(m) }
  p.on('console', m => { if (m.type() === 'error') add('console', m.text().slice(0, 200)) })
  p.on('pageerror', e => add('pageerror', String(e.message).slice(0, 200)))
  p.on('requestfailed', r => add('reqfail', r.url().replace('http://localhost:3000', '').slice(0, 120) + ' ' + (r.failure() || {}).errorText))
  p.on('response', async r => { const u = r.url().replace('http://localhost:3000', ''); if (r.status() >= 400) add('http', r.status() + ' ' + u.slice(0, 140)); else if (u.startsWith('/api/')) { try { const j = await r.json(); if (j && j.success === false) add('apifalse', u.slice(0, 100) + ' → ' + String(j.error).slice(0, 120)) } catch (e) {} } })
  p.on('dialog', d => { add('dialog', d.type() + ': ' + d.message().slice(0, 120)); d.dismiss().catch(() => {}) })
  await ctx.addInitScript(t => { try { localStorage.setItem('klinov_token', t) } catch (e) {} }, require('fs').readFileSync(__dirname + '/token', 'utf8').trim()); await p.goto('http://localhost:3000/app'); await p.waitForTimeout(2000)
  for (const pg of PAGES) {
    cur = pg
    await p.evaluate(x => window.nav(x), pg).catch(e => add('naverr', String(e.message).slice(0, 150)))
    await p.waitForTimeout(1800)
    const info = await p.evaluate(() => {
      const act = document.querySelector('.page.active'); if (!act) return { active: null }
      const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
      const els = [...act.querySelectorAll('button, .btn, [role=button]')].filter(vis)
      const dead = els.filter(e => !e.getAttribute('onclick') && !e.closest('[onclick]') && e.type !== 'submit').map(e => (e.textContent.trim() || e.title || e.className).slice(0, 40))
      return { active: act.id, buttons: els.length, semOnclick: [...new Set(dead)].slice(0, 25), texto: act.innerText.length }
    })
    log[cur] = Object.assign(log[cur] || {}, info)
    await p.screenshot({ path: __dirname + '/shots/' + pg.replace(/[^a-z]/g, '_') + '.png' })
  }
  console.log(JSON.stringify(log, null, 1)); await b.close()
})()
