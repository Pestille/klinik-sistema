// Clica em cada botão/elemento com ação de um estado da tela e registra erros.
// uso: node monkey.js <nome> <hash> [seletorDeAbaTexto ...]   ex.: node monkey.js pront '#/paciente/1'
const { chromium } = require('playwright'); const fs = require('fs')
const [nome, hash, ...abas] = process.argv.slice(2)
const SKIP = /excluir|inativar|^sair$|apagar|remover|logout|imprimir|print|baixar|exportar|download/i
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage()
  let errs = []
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 240)) })
  p.on('pageerror', e => errs.push('pageerror: ' + String(e.message).slice(0, 240)))
  p.on('response', async r => { const u = r.url().replace('http://localhost:3000', ''); if (r.status() >= 500 || r.status() === 404 || r.status() === 400) errs.push('http ' + r.status() + ' ' + u.slice(0, 120)); else if (u.startsWith('/api/')) { try { const j = await r.json(); if (j && j.success === false && /SQLITE|no such|undefined|null|Cannot|is not/i.test(j.error || '')) errs.push('api ' + u.slice(0, 90) + ' → ' + String(j.error).slice(0, 160)) } catch (e) {} } })
  p.on('dialog', d => { if (/SQLITE|undefined|Cannot|is not a function|Erro interno/i.test(d.message())) errs.push('dialog: ' + d.message().slice(0, 200)); d.dismiss().catch(() => {}) })
  await ctx.addInitScript(t => { try { localStorage.setItem('klinov_token', t) } catch (e) {} }, fs.readFileSync(__dirname + '/token', 'utf8').trim())
  const estado = async () => { await p.goto('about:blank'); await p.goto('http://localhost:3000/app' + hash); await p.waitForTimeout(1400); for (const a of abas) { await p.locator('.page.active').getByText(a, { exact: true }).first().click({ timeout: 4000 }).catch(() => errs.push('ABA NAO ACHADA: ' + a)); await p.waitForTimeout(700) } }
  const cands = () => p.evaluate(() => { const act = document.querySelector('.page.active'); if (!act) return []; const vis = e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden' }; return [...act.querySelectorAll('button,[onclick],a[href^="#"],select')].filter(vis).map((e, i) => ({ i, tag: e.tagName, t: (e.innerText || e.title || e.getAttribute('aria-label') || e.id || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 40), oc: (e.getAttribute('onclick') || '').slice(0, 50) })) })
  await estado(); const lista = await cands(); const res = []; const vistos = new Set()
  console.log(nome, 'candidatos', lista.length)
  for (const c of lista) {
    const chave = c.t + '|' + c.oc.replace(/\d+/g, 'N'); if (vistos.has(chave) || SKIP.test(c.t) || SKIP.test(c.oc) || c.tag === 'SELECT') continue; vistos.add(chave)
    errs = []; await estado()
    const ok = await p.evaluate(i => { const act = document.querySelector('.page.active'); const vis = e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden' }; const e = [...act.querySelectorAll('button,[onclick],a[href^="#"],select')].filter(vis)[i]; if (!e) return false; e.click(); return true }, c.i).catch(e => { errs.push('click: ' + e.message.slice(0, 100)); return false })
    await p.waitForTimeout(900)
    const depois = await p.evaluate(() => { const v = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 80 && r.height > 60 && cs.display !== 'none' && cs.visibility !== 'hidden' && (cs.position === 'fixed') && +cs.zIndex >= 50 }; const m = [...document.querySelectorAll('body *')].filter(v).filter(e => !/topbar|sidebar/.test(e.id)); return { page: (document.querySelector('.page.active') || {}).id, hash: location.hash, modal: m.slice(0, 2).map(e => (e.id || e.className || '').toString().slice(0, 40) + ': ' + e.innerText.replace(/\s+/g, ' ').slice(0, 90)) } })
    // dentro de modal aberto: clicar nos botões "seguros" de aba, para ver se quebram
    res.push({ c: c.t, oc: c.oc, ok, depois, errs: [...new Set(errs)] })
  }
  const comErro = res.filter(r => r.errs.length); const semEfeito = res.filter(r => !r.errs.length && !r.depois.modal.length && r.depois.hash === hash)
  fs.writeFileSync(__dirname + '/monkey-' + nome + '.json', JSON.stringify(res, null, 1))
  console.log('testados', res.length, 'com erro', comErro.length); comErro.forEach(r => console.log(' ✗', JSON.stringify(r.c), r.oc, '\n    ' + r.errs.join('\n    ')))
  await b.close()
})()
