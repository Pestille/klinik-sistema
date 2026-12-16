// Prévia de teste visual: entrada falsa, sem banco.
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  const a = (req.query || {}).action
  if (a === 'login') return res.end(JSON.stringify({ success: true, token: 'demo', usuario: { nome: 'Helena Duarte' } }))
  res.end(JSON.stringify({ success: true }))
}
