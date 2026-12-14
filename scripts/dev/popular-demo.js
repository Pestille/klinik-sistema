// scripts/dev/popular-demo.js — enche o banco LOCAL de teste com uma clínica de
// demonstração (nomes e números inventados) para ver as telas cheias e tirar prints.
// Nunca toca no banco real: recusa qualquer URL que não seja file:.
//
// Uso: node scripts/dev/criar-banco.js /tmp/klinov-dev.db
//      node scripts/dev/popular-demo.js /tmp/klinov-dev.db
var path = require('path')
var createClient = require('@libsql/client').createClient
var arq = process.argv[2]
if (!arq || /^(libsql|https?|wss?):/i.test(arq)) { console.error('Informe o caminho de um arquivo .db local'); process.exit(1) }

// gerador previsível (mesma demo a cada execução)
var seed = 42
function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
function pick(a) { return a[Math.floor(rnd() * a.length)] }
function int(a, b) { return a + Math.floor(rnd() * (b - a + 1)) }
function pad(n) { return String(n).padStart(2, '0') }
// "hoje" no fuso de Campo Grande
var agora = new Date(Date.now() - 4 * 3600e3)
function dia(offset) { var d = new Date(agora.getTime() + offset * 864e5); return d.toISOString().slice(0, 10) }
function diaSemana(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay() }

var NOMES = ['Ana', 'Beatriz', 'Bruno', 'Camila', 'Carlos', 'Daniela', 'Eduardo', 'Fernanda', 'Gabriel', 'Helena', 'Igor', 'Isabela', 'João', 'Juliana', 'Larissa', 'Lucas', 'Luiza', 'Marcos', 'Mariana', 'Mateus', 'Natália', 'Otávio', 'Paula', 'Pedro', 'Rafaela', 'Renato', 'Sabrina', 'Thiago', 'Valéria', 'Vinícius', 'Yasmin', 'Rodrigo', 'Letícia', 'André', 'Clara', 'Diego', 'Elisa', 'Felipe', 'Giovana', 'Henrique', 'Lívia', 'Murilo', 'Priscila', 'Sérgio', 'Tatiana', 'Vitória', 'Alice', 'Caio', 'Débora', 'Enzo']
var SOBRE = ['Almeida', 'Barbosa', 'Cardoso', 'Duarte', 'Esteves', 'Ferraz', 'Gomes', 'Hartmann', 'Ishikawa', 'Junqueira', 'Lacerda', 'Moreira', 'Nogueira', 'Oliveira', 'Pacheco', 'Queiroz', 'Rezende', 'Siqueira', 'Teixeira', 'Valente', 'Xavier', 'Zanetti', 'Brandão', 'Coelho', 'Fontana', 'Matos', 'Prado', 'Rocha', 'Serra', 'Vidal']
var PROFS = [
  ['Dra. Helena Duarte', 'Clínica geral', '#1f7a5c'],
  ['Dr. Rafael Moreira', 'Implantodontia', '#2f6fd1'],
  ['Dra. Camila Rezende', 'Ortodontia', '#c2410c'],
  ['Dr. Thiago Lacerda', 'Endodontia', '#7c3aed'],
  ['Dra. Juliana Prado', 'Odontopediatria', '#db2777'],
  ['Dra. Larissa Serra', 'Periodontia', '#0e7490']
]
var PROC = [['Avaliação', 0], ['Profilaxia', 180], ['Restauração em resina', 320], ['Clareamento', 1200], ['Tratamento de canal', 980], ['Implante', 3600], ['Manutenção ortodôntica', 220], ['Extração', 350], ['Coroa em porcelana', 2400], ['Raspagem', 420], ['Faceta em resina', 650], ['Alinhadores', 8900]]
var CATEG = [['Avaliação', '#2f6fd1'], ['Retorno', '#1f7a5c'], ['Procedimento', '#c2410c'], ['Urgência', '#dc2626'], ['Manutenção', '#7c3aed']]
var ORIGENS = ['Instagram', 'Google', 'Indicação', 'Facebook', 'Fachada', 'Site']

async function main() {
  var c = createClient({ url: 'file:' + arq })
  var cid = Number((await c.execute('SELECT id FROM clinicas ORDER BY id LIMIT 1')).rows[0].id)
  async function ins(t, o) { var k = Object.keys(o); var r = await c.execute({ sql: 'INSERT INTO ' + t + '(' + k.join(',') + ') VALUES(' + k.map(function () { return '?' }).join(',') + ')', args: k.map(function (x) { return o[x] === undefined ? null : o[x] }) }); return Number(r.lastInsertRowid) }

  await c.execute({ sql: "UPDATE clinicas SET nome='Clínica Modelo' WHERE id=?", args: [cid] })
  await c.execute({ sql: "UPDATE usuarios SET nome='Helena Duarte' WHERE clinica_id=?", args: [cid] })

  var cats = []
  for (var i = 0; i < CATEG.length; i++) cats.push(await ins('agenda_categorias', { clinica_id: cid, nome: CATEG[i][0], cor: CATEG[i][1], ordem: i, ativo: 1 }))
  for (var i = 1; i <= 4; i++) await ins('cadeiras', { clinica_id: cid, nome: 'Consultório ' + i, ativo: 1, ordem: i })

  var profs = []
  for (var i = 0; i < PROFS.length; i++) {
    var pid = await ins('profissionais', { clinica_id: cid, nome: PROFS[i][0], especialidade: PROFS[i][1], cro: 'CRO-MS ' + (4100 + i * 37), cro_uf: 'MS', ativo: 1, cor_agenda: PROFS[i][2], email: 'prof' + (i + 1) + '@clinicamodelo.local' })
    profs.push({ id: pid, nome: PROFS[i][0] })
    for (var d = 1; d <= 5; d++) await ins('profissional_horarios', { clinica_id: cid, profissional_id: pid, dia_semana: d, hora_inicio: '08:00', hora_fim: '18:00' })
  }

  // pacientes
  var pacs = []
  for (var i = 0; i < 240; i++) {
    var nome = pick(NOMES) + ' ' + pick(SOBRE) + (rnd() < .4 ? ' ' + pick(SOBRE) : '')
    var nasc = (1955 + int(0, 52)) + '-' + pad(int(1, 12)) + '-' + pad(int(1, 28))
    if (i < 4) nasc = (1980 + i * 7) + dia(-i).slice(4) // aniversariantes da semana
    var tel = '(67) 9' + int(8100, 9899) + '-' + int(1000, 9999)
    var criado = dia(-int(0, 720)) + ' 10:00:00'
    var id = await ins('pacientes', { clinica_id: cid, nome: nome, telefone: tel, whatsapp: tel, email: nome.split(' ')[0].toLowerCase().normalize('NFD').replace(/[^a-z]/g, '') + i + '@exemplo.local', data_nascimento: nasc, sexo: rnd() < .58 ? 'F' : 'M', cidade: 'Campo Grande', uf: 'MS', convenio: rnd() < .25 ? 'SulAmérica' : 'Particular', como_conheceu: pick(ORIGENS), ativo: 1, criado_em: criado })
    pacs.push({ id: id, nome: nome, tel: tel })
  }

  // agendamentos: 6 meses para trás e 3 semanas para frente
  var HORAS = ['08:00', '08:40', '09:20', '10:00', '10:40', '11:20', '13:30', '14:10', '14:50', '15:30', '16:10', '16:50', '17:20']
  var totalAg = 0
  for (var off = -400; off <= 21; off++) {
    var iso = dia(off), ds = diaSemana(iso)
    if (ds === 0 || ds === 6) continue
    for (var p = 0; p < profs.length; p++) {
      if (off < -180 && p > 1) continue // histórico antigo: só 2 profissionais
      var ocup = off === 0 ? .85 : off > 0 ? Math.max(.2, .8 - off * .03) : off < -180 ? .3 : .62
      for (var h = 0; h < HORAS.length; h++) {
        if (rnd() > ocup) continue
        var kNovo = int(0, 39), pac = off < -180 ? pacs[int(150, 239)] : (rnd() < .07 && off >= -200 + kNovo * 5) ? pacs[kNovo] : pacs[int(40, 199)], proc = pick(PROC), cat = pick(cats) // pacientes 0–39 chegam um a um nos últimos 200 dias
        var st
        if (off < 0) st = rnd() < .86 ? 'atendido' : rnd() < .5 ? 'faltou' : 'desmarcado'
        else if (off === 0) { var hh = +HORAS[h].slice(0, 2); st = hh < 11 ? 'atendido' : hh < 14 ? (rnd() < .5 ? 'em_atendimento' : 'em_espera') : (rnd() < .7 ? 'confirmado' : 'agendado') }
        else st = off <= 2 ? (rnd() < .55 ? 'confirmado' : 'agendado') : 'agendado'
        var fim = HORAS[h].slice(0, 3) + pad((+HORAS[h].slice(3) + 40) % 60)
        if (+HORAS[h].slice(3) + 40 >= 60) fim = pad(+HORAS[h].slice(0, 2) + 1) + ':' + pad((+HORAS[h].slice(3) + 40) % 60)
        await ins('agendamentos', { clinica_id: cid, paciente_id: pac.id, paciente_nome: pac.nome, paciente_telefone: pac.tel, profissional_id: profs[p].id, profissional_nome: profs[p].nome, data_hora: iso + ' ' + HORAS[h] + ':00', hora_fim: fim, duracao_minutos: 40, tipo: CATEG[cats.indexOf(cat)][0], categoria_id: cat, status: st, procedimento: proc[0], valor: proc[1], cadeira_id: (p % 4) + 1, primeira_consulta: proc[0] === 'Avaliação' ? 1 : 0, criado_por_nome: 'Recepção' })
        totalAg++
      }
    }
  }

  // orçamentos + parcelas
  var nOrc = 0
  for (var i = 0; i < 300; i++) {
    var pac = pick(pacs), pr = pick(profs), itens = int(1, 3), total = 0, its = []
    for (var k = 0; k < itens; k++) { var pc = pick(PROC.slice(1)); its.push(pc); total += pc[1] }
    var off0 = -int(1, 360), dc = dia(off0), sorte = rnd()
    var st = off0 > -45 ? (sorte < .55 ? 'aberto' : sorte < .9 ? 'aprovado' : 'reprovado') : (sorte < .12 ? 'aberto' : sorte < .72 ? 'aprovado' : 'reprovado')
    var oid = await ins('orcamentos', { clinica_id: cid, paciente_id: pac.id, profissional_id: pr.id, profissional_nome: pr.nome, data_criacao: dc + ' 10:00:00', created_at: dc + ' 10:00:00', status: st, valor_total: total, parcelas: st === 'aprovado' ? int(1, 6) : 1, titulo: its[0][0], forma_pagamento: pick(['Pix', 'Cartão de crédito', 'Boleto']), data_aprovacao: st === 'aprovado' ? dia(Math.min(0, off0 + int(0, 10))) : null })
    for (var k = 0; k < its.length; k++) await ins('orcamento_itens', { clinica_id: cid, orcamento_id: oid, procedimento_nome: its[k][0], profissional_id: pr.id, profissional_nome: pr.nome, valor_unitario: its[k][1], quantidade: 1, executado: st === 'aprovado' && rnd() < .5 ? 1 : 0, ordem: k })
    if (st === 'aprovado') {
      var np = int(1, 6)
      for (var n = 1; n <= np; n++) {
        var venc = dia(Math.min(60, off0 + n * 30)), pago = venc < dia(0) && rnd() < .85
        await ins('parcelas_orcamento', { clinica_id: cid, orcamento_id: oid, paciente_id: pac.id, numero_parcela: n, total_parcelas: np, valor: Math.round(total / np * 100) / 100, data_vencimento: venc, data_pagamento: pago ? venc : null, status: pago ? 'pago' : 'pendente', forma_pagamento: pago ? pick(['Pix', 'Cartão de crédito', 'Dinheiro']) : null })
      }
    }
    nOrc++
  }

  // financeiro (lançamentos do caixa): entradas e saídas dos últimos 6 meses
  var SAIDAS = [['Empréstimo bancário', 'Dívida', 8900], ['Aluguel', 'Custo fixo', 6800], ['Folha de pagamento', 'Custo fixo', 21500], ['Laboratório de prótese', 'Custo variável', 3200], ['Materiais odontológicos', 'Custo variável', 4100], ['Marketing digital', 'Marketing', 2400], ['Energia elétrica', 'Custo fixo', 1350], ['Software e sistemas', 'Custo fixo', 690]]
  var pagouMes = {}
  for (var off = -400; off <= 0; off++) {
    var iso = dia(off), ds = diaSemana(iso)
    if (ds === 0 || ds === 6) continue
    var n = int(3, 5)
    for (var k = 0; k < n; k++) {
      var pac = pick(pacs), pc = pick(PROC.slice(1))
      await ins('lancamentos', { clinica_id: cid, data: iso, hora: pad(int(8, 17)) + ':' + pad(int(0, 59)), tipo: 'entrada', forma_pagamento: pick(['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro']), descricao: pc[0], paciente_id: pac.id, paciente_nome: pac.nome, valor: Math.round(Math.min(pc[1], 2500) * (0.5 + rnd() * .6)), classificacao: 'Receita', categoria: 'Tratamentos', status: 'realizado', criado_por_nome: 'Recepção' })
    }
    if (!pagouMes[iso.slice(0, 7)] && +iso.slice(8) >= 5) { pagouMes[iso.slice(0, 7)] = 1; for (var s = 0; s < SAIDAS.length; s++) await ins('lancamentos', { clinica_id: cid, data: iso, hora: '09:00', tipo: 'saida', forma_pagamento: 'Pix', descricao: SAIDAS[s][0], valor: Math.round(SAIDAS[s][2] * (0.9 + rnd() * .2)), classificacao: SAIDAS[s][1], categoria: SAIDAS[s][0], status: 'realizado', criado_por_nome: 'Financeiro' }) }
  }
  for (var s = 0; s < SAIDAS.length; s++) await ins('contas_pagar', { clinica_id: cid, descricao: SAIDAS[s][0], fornecedor: SAIDAS[s][0] === 'Aluguel' ? 'Imobiliária Centro' : 'Fornecedor ' + (s + 1), valor: SAIDAS[s][2], vencimento: dia(int(1, 25)), classificacao: SAIDAS[s][1], categoria: SAIDAS[s][0], status: 'aberta' })

  // CRM: leads em várias etapas
  var ETAPAS = ['novo', 'novo', 'novo', 'contato', 'contato', 'avaliacao', 'avaliacao', 'orcamento', 'orcamento', 'fechado']
  for (var i = 0; i < 38; i++) {
    var nome = pick(NOMES) + ' ' + pick(SOBRE)
    await ins('crm_leads', { clinica_id: cid, nome: nome, telefone: '(67) 9' + int(8100, 9899) + '-' + int(1000, 9999), origem: pick(ORIGENS), campanha: pick(['Clareamento dezembro', 'Implantes', 'Alinhadores', '']), interesse: pick(['Implante', 'Clareamento', 'Alinhadores', 'Facetas', 'Avaliação']), valor_estimado: pick([1200, 2400, 3600, 6500, 8900]), etapa: ETAPAS[i % ETAPAS.length], criado_por_nome: 'Recepção', criado_em: dia(-int(0, 40)) + ' 09:00:00', atualizado_em: dia(-int(0, 5)) + ' 09:00:00' })
  }

  // estoque
  var EST = [['Resina composta A2', 'Restauração', 'UN', 14, 10, 89], ['Luva de procedimento M', 'Descartáveis', 'CX', 6, 12, 38], ['Anestésico lidocaína', 'Anestesia', 'CX', 9, 5, 112], ['Sugador descartável', 'Descartáveis', 'PCT', 22, 8, 19], ['Gel clareador 35%', 'Estética', 'UN', 3, 4, 145], ['Fio de sutura 4-0', 'Cirurgia', 'CX', 7, 3, 96], ['Máscara tripla', 'Descartáveis', 'CX', 18, 10, 24], ['Broca diamantada', 'Instrumental', 'UN', 31, 15, 12]]
  for (var i = 0; i < EST.length; i++) await ins('estoque_produtos', { clinica_id: cid, nome: EST[i][0], categoria: EST[i][1], unidade: EST[i][2], quantidade: EST[i][3], minimo: EST[i][4], custo_medio: EST[i][5], ativo: 1, validade: dia(int(30, 400)) })

  // alertas de retorno e lista de espera
  for (var i = 0; i < 6; i++) await ins('alertas_retorno', { clinica_id: cid, paciente_id: pick(pacs).id, profissional_id: pick(profs).id, data_retorno: dia(int(-3, 10)), motivo: pick(['Revisão semestral', 'Retorno pós-cirúrgico', 'Manutenção do aparelho']), status: 'pendente', criado_por_nome: 'Recepção' })
  for (var i = 0; i < 4; i++) await ins('lista_espera', { clinica_id: cid, paciente_id: pick(pacs).id, profissional_id: pick(profs).id, preferencia: pick(['Manhã', 'Tarde', 'Qualquer horário']), status: 'aguardando', criado_por_nome: 'Recepção' })

  // dados da clínica (fictícios)
  await c.execute({ sql: "UPDATE clinicas SET cnpj='00.000.000/0001-00', razao_social='Clínica Modelo Odontologia Ltda', cidade='Campo Grande', estado='MS', endereco='Av. Exemplo, 1000 — Centro', cep='79000-000' WHERE id=?", args: [cid] })

  // metas do mês (clínica e por profissional)
  var ini = dia(0).slice(0, 8) + '01', fimMes = new Date(Date.UTC(+ini.slice(0, 4), +ini.slice(5, 7), 0)).toISOString().slice(0, 10)
  var METAS = [['vendas', 60000], ['recebimentos', 150000], ['agendamentos', 1100], ['novos_pacientes', 40]]
  for (var i = 0; i < METAS.length; i++) await ins('metas_config', { clinica_id: cid, tipo: METAS[i][0], valor: METAS[i][1], data_inicio: ini, data_fim: fimMes, analise: 'clinica' })
  for (var k = 1; k <= 12; k++) { var dm = new Date(Date.UTC(+ini.slice(0, 4), +ini.slice(5, 7) - 1 - k, 1)), mi = dm.toISOString().slice(0, 10), mf = new Date(Date.UTC(dm.getUTCFullYear(), dm.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); await ins('metas_config', { clinica_id: cid, tipo: 'vendas', valor: 60000, data_inicio: mi, data_fim: mf, analise: 'clinica' }) }
  for (var p = 0; p < 3; p++) await ins('metas_config', { clinica_id: cid, tipo: 'vendas', valor: 10000 + p * 2000, data_inicio: ini, data_fim: fimMes, analise: 'profissional', referencia_id: profs[p].id, referencia_nome: profs[p].nome })

  // prótese em andamento
  var SERV = [['Coroa em porcelana', '#21'], ['Prótese parcial removível', 'Arcada superior'], ['Faceta em porcelana', '#11 #21'], ['Coroa sobre implante', '#36'], ['Placa miorrelaxante', 'Arcada inferior'], ['Prótese total', 'Arcada superior']]
  var ETP = ['pre_envio', 'laboratorio', 'laboratorio', 'retorno', 'agendamento', 'instalado']
  for (var i = 0; i < SERV.length; i++) { var pc = pick(pacs), pr = profs[i % 3]; await ins('proteticos', { clinica_id: cid, paciente_id: pc.id, paciente_nome: pc.nome, profissional_id: pr.id, profissional_nome: pr.nome, servico: SERV[i][0], dentes: SERV[i][1], cor: 'A2', laboratorio_nome: pick(['Laboratório Arte Dental', 'Prótese Pantanal']), etapa: ETP[i], data_envio: dia(-int(3, 15)), data_prevista: dia(int(1, 12)), valor: pick([380, 520, 750, 1100]) }) }

  // indicações: alguns pacientes indicados por outros
  for (var i = 0; i < 10; i++) { var a = pacs[10 + i], b2 = pacs[60 + i]; await c.execute({ sql: 'UPDATE pacientes SET indicado_por_id=?, indicado_por_nome=? WHERE id=?', args: [b2.id, b2.nome, a.id] }) }

  console.log('Demo pronta: ' + profs.length + ' profissionais, ' + pacs.length + ' pacientes, ' + totalAg + ' agendamentos, ' + nOrc + ' orçamentos.')
}
main().catch(function (e) { console.error(e); process.exit(1) })
