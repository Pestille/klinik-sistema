// Servidor local que imita a Vercel: estáticos de public/ + funções de api/
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url')
const ROOT = process.argv[2], PORT = +process.argv[3] || 3000
// registra TODO erro de SQL, inclusive os que o código engole (tentar/try-catch)
{ const db = require(path.join(ROOT, 'lib/db.js')); const c = db.getClient(); const ex = c.execute.bind(c); c.execute = async function (a) { try { return await ex(a) } catch (e) { if (!/duplicate column|already exists/.test(e.message)) fs.appendFileSync(__dirname + '/sqlerr.log', 'SQLERR [' + (global.__rota || '?') + '] ' + e.message + ' :: ' + String(a && a.sql || a).replace(/\s+/g, ' ').slice(0, 260) + '\n'); throw e } } }
const vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.txt': 'text/plain', '.xml': 'application/xml' }
http.createServer(async (req, res) => {
  let u = url.parse(req.url, true)
  for (const r of vj.rewrites || []) if (u.pathname === r.source) u = url.parse(r.destination + (u.search ? (r.destination.includes('?') ? '&' + u.search.slice(1) : u.search) : ''), true)
  if (u.pathname.startsWith('/api/')) {
    const f = path.join(ROOT, 'api', u.pathname.slice(5).replace(/[^a-z0-9-]/gi, '') + '.js')
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('{}') }
    const chunks = []; for await (const c of req) chunks.push(c)
    const raw = Buffer.concat(chunks)
    req.query = u.query; req.body = undefined; global.__rota = u.pathname.slice(5) + ':' + (u.query.r || u.query.action || '') + (u.query.id ? '#' + u.query.id : '') + (u.query.rel ? '/' + u.query.rel : '')
    const ct = req.headers['content-type'] || ''
    if (raw.length) { if (ct.includes('json')) { try { req.body = JSON.parse(raw.toString()) } catch (e) { req.body = {} } } else req.body = raw.toString() }
    res.status = c => { res.statusCode = c; return res }
    res.json = o => { if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res }
    res.send = o => { if (typeof o === 'object' && !Buffer.isBuffer(o)) return res.json(o); res.end(o); return res }
    res.redirect = (a, b) => { res.writeHead(typeof a === 'number' ? a : 302, { Location: b || a }); res.end() }
    try { const h = require(f); await (h.default || h)(req, res) } catch (e) { console.error('[api erro]', u.pathname, u.search, e); if (!res.writableEnded) { res.statusCode = 500; res.end(JSON.stringify({ success: false, error: String(e.message) })) } }
    return
  }
  let p = path.join(ROOT, 'public', decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname))
  if (!p.startsWith(path.join(ROOT, 'public'))) { res.writeHead(403); return res.end() }
  if (!fs.existsSync(p) && fs.existsSync(p + '.html')) p += '.html'
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('not found') }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res)
}).listen(PORT, () => console.log('ok ' + PORT))
