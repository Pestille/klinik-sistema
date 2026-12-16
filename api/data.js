// Prévia de teste visual (dados inventados). Não toca em banco nenhum.
const F = require('./fixture.json')
module.exports = (req, res) => {
  const q = req.query || {}
  const d = /^\d{4}-\d{2}-\d{2}$/.test(q.data || '') ? q.data : '2026-12-16'
  const out = F[d] || Object.assign({}, F['2026-12-16'], { data: d, agenda: [], bloqueios: [] })
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(Object.assign({}, out, { hoje: '2026-12-16' })))
}
