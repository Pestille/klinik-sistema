const cfg = (t, extra) => Object.assign({ nome: 'Config › ' + t, hash: '#/configuracoes', abrir: [t], pagina: true, enviar: '^salvar$' }, extra || {})
module.exports = [
  cfg('Dados da clínica', { abrir: [], enviar: '^salvar dados$' }), cfg('Cobrança e Asaas', { valores: { 'cb-asaas': '' } }), cfg('Personalização'), cfg('Geral'), cfg('Confirmações e lembretes'), cfg('Bloqueios'), cfg('Regras de orçamento'), cfg('Recibos'), cfg('Segurança e acesso'), cfg('Agendamento online'),
  { nome: 'Config › Especialidades › Adicionar', hash: '#/configuracoes', abrir: ['Especialidades'], pagina: true, enviar: '^adicionar$' },
  { nome: 'Config › Anamnese › Adicionar pergunta', hash: '#/configuracoes', abrir: ['Questionário de anamnese'], pagina: true, enviar: '^adicionar$' },
  { nome: 'Config › Vouchers › Criar', hash: '#/configuracoes', abrir: ['Vouchers', 'Criar Voucher'], valores: { 'vc-dval': '10', 'vc-nome': 'Voucher teste' } },
  { nome: 'Config › Auditoria › Listar', hash: '#/configuracoes', abrir: ['Auditoria'], pagina: true, enviar: '^listar$' },
  { nome: 'Config › Administração de dados › Listar', hash: '#/configuracoes', abrir: ['Administração de dados'], pagina: true, enviar: '^listar$' },
  { nome: 'Fornecedores › Novo fornecedor', hash: '#/financeiro', abrir: ['Contas a Pagar', 'Fornecedores', '+ Novo fornecedor'] },
  { nome: 'Contas bancárias › Nova conta', hash: '#/financeiro', abrir: ['Conta Corrente', 'Contas bancárias', '+ Nova conta'] },
]
