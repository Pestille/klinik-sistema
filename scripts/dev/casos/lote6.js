const pr = (aba, extra) => Object.assign({ hash: '#/paciente/1' }, extra, { abrir: [aba].concat((extra && extra.abrir) || []) })
module.exports = [
  pr('Financeiro', { nome: 'Prontuário › Adicionar crédito', abrir: ['+ Adicionar crédito'], valores: { 'l2-v': '50' } }),
  pr('Financeiro', { nome: 'Prontuário › Lançamento avulso', abrir: ['+ Novo'], valores: { 'l2-v': '80', 'l2-ds': 'Urgência teste' } }),
  pr('Recibos', { nome: 'Prontuário › + Recibo', abrir: ['+ Recibo'], antesDeEnviar: async p => { await p.selectOption('#rec-prof', { index: 1 }); } }),
  { nome: 'Estoque › Entrada', hash: '#/estoque', abrir: ['js:(document.querySelector(".page.active [title*=ntrada], .page.active [title*=oviment]")||{click(){}}).click()'], valores: { 'mv-q': '5', 'mv-cu': '2' } },
  { nome: 'Usuários › Novo usuário (login com acento)', hash: '#/usuarios', abrir: ['+ Novo Usuário'], antesDeEnviar: async p => { await p.fill('#usr-f-usuario', ''); await p.type('#usr-f-usuario', 'José Antônio'); await p.fill('#usr-f-email', 'jose@teste.local'); console.log('  login digitado virou:', await p.inputValue('#usr-f-usuario')) } },
]
