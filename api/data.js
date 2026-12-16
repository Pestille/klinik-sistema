// Prévia de teste visual (dados inventados). Não toca em banco nenhum.
const F = require('./fixture.json')
module.exports = (req, res) => {
  const q = req.query || {}
  const d = /^\d{4}-\d{2}-\d{2}$/.test(q.data || '') ? q.data : '2026-12-16'
  let out = Object.assign({}, F[d] || Object.assign({}, F['2026-12-16'], { data: d, agenda: [], bloqueios: [] }), { hoje: '2026-12-16' })
  if (/admin/.test(req.headers.authorization || '')) {
    const profs = [{ id: 1, nome: 'Dra. Helena Duarte' }, { id: 2, nome: 'Dr. Rafael Moreira' }, { id: 3, nome: 'Dra. Camila Rezende' }]
    out = Object.assign(out, { usuario: { nome: 'Administrador' }, vinculado: false, pode_escolher: true, profissionais: profs })
    if (q.profissional_id !== '1') out = Object.assign(out, { profissional: null, agenda: [], bloqueios: [], metas: [], semana: [] })
  }
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(out))
}
