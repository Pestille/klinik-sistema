const cfg = (t, extra) => Object.assign({ nome: 'Config › ' + t, hash: '#/configuracoes', abrir: [t], pagina: true, enviar: '^salvar$' }, extra || {})
const marca = (id, on) => async p => { await p.evaluate(({ id, on }) => { const e = document.getElementById(id); if (e.checked !== on) e.click() }, { id, on }) }
module.exports = [
  cfg('Caixa', { antesDeEnviar: async p => { await marca('cx-sen', true)(p); await marca('cx-f5', false)(p); await marca('cx-f6', false)(p) } }),
  cfg('Relatórios', { valores: { 'rl-ir': '15', 'rl-cs': '9', 'rl-mi': '1000' } }),
  { nome: 'Config › Prontuário › Geral', hash: '#/configuracoes/pront-geral', abrir: [], pagina: true, enviar: '^salvar$', antesDeEnviar: marca('pg-num', true) },
  cfg('Assinatura eletrônica', { valores: { 'as-dias': '10' }, antesDeEnviar: marca('as-pres', false) }),
]
