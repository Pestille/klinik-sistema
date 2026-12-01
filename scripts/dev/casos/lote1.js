module.exports = [
  { nome: 'Agenda › Novo compromisso', hash: '#/agenda', abrir: ['+ Novo ▼', 'Novo compromisso'] },
  { nome: 'Agenda › Alerta de retorno', hash: '#/agenda', abrir: ['+ Novo ▼', 'Alerta de retorno'] },
  { nome: 'Agenda › Lista de espera (+ Novo)', hash: '#/agenda', abrir: ['js:[...document.querySelectorAll("#p-agenda .ag-sec-h a")].pop().click()'] },
  { nome: 'Estoque › Adicionar produto', hash: '#/estoque', abrir: ['+ Adicionar produto'] },
  { nome: 'Protético › Adicionar serviço', hash: '#/protético', abrir: ['+ Adicionar serviço'] },
  { nome: 'Indicação › Nova', hash: '#/indicacao', abrir: ['+ Nova indicação'] },
  { nome: 'CRM › Novo lead', hash: '#/crm', abrir: ['+ Novo lead'] },
  { nome: 'Metas › Adicionar meta', hash: '#/metas', abrir: ['Configuração de Metas', '+ Adicionar meta'] },
  { nome: 'Planos › Novo plano', hash: '#/planos', abrir: ['+ Novo plano'] },
]
