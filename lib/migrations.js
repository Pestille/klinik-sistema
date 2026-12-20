// lib/migrations.js — Migrations versionadas do banco (Turso/libSQL)
// Klinov — Campo Grande, MS
//
// Cada migration roda uma única vez por banco e fica registrada em
// schema_migrations. Para mudar o schema, ADICIONE uma nova entrada no fim da
// lista (nunca edite uma já aplicada). Os statements devem ser idempotentes
// (CREATE ... IF NOT EXISTS); ALTER TABLE ADD COLUMN repetido é tolerado.

var MIGRATIONS = [
    {
        id: '2026-10-14-001-lixeira',
        up: [
            "CREATE TABLE IF NOT EXISTS lixeira (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tipo TEXT NOT NULL, tabela TEXT NOT NULL, registro_id INTEGER NOT NULL, descricao TEXT, dados_json TEXT NOT NULL, filhos_json TEXT, excluido_por INTEGER, excluido_por_nome TEXT, excluido_em TEXT DEFAULT (datetime('now')), restaurado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_lixeira_clinica ON lixeira(clinica_id, restaurado_em, excluido_em)"
        ]
    },
    {
        id: '2026-10-14-002-usuarios-token-redefinir',
        up: [
            "ALTER TABLE usuarios ADD COLUMN token_redefinir TEXT",
            "ALTER TABLE usuarios ADD COLUMN token_redefinir_expira TEXT"
        ]
    },
    {
        // As permissões passaram a ser checadas no servidor: a tabela precisa
        // existir mesmo em bancos onde permissoes-migrate nunca rodou.
        id: '2026-10-14-003-permissoes',
        up: [
            "CREATE TABLE IF NOT EXISTS permissoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, perfil TEXT NOT NULL, recurso TEXT NOT NULL, permitido INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')))"
        ]
    },
    {
        // Fase 2 — Agenda completa
        id: '2026-10-15-004-agenda',
        up: [
            "CREATE TABLE IF NOT EXISTS agenda_categorias (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, cor TEXT NOT NULL, ordem INTEGER DEFAULT 0, ativo INTEGER DEFAULT 1)",
            // Compromisso/bloqueio: profissional_id NULL = clínica inteira (feriado, agenda fechada)
            "CREATE TABLE IF NOT EXISTS agenda_bloqueios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER, data TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL, titulo TEXT NOT NULL, observacao TEXT, bloqueia INTEGER DEFAULT 1, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_agenda_bloqueios_data ON agenda_bloqueios(clinica_id, data)",
            // dia_semana 0=domingo … 6=sábado; vários intervalos por dia (ex.: manhã e tarde)
            "CREATE TABLE IF NOT EXISTS clinica_horarios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, dia_semana INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS profissional_horarios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, dia_semana INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS alertas_retorno (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, data_retorno TEXT NOT NULL, motivo TEXT, status TEXT DEFAULT 'pendente', agendamento_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_alertas_retorno ON alertas_retorno(clinica_id, status, data_retorno)",
            "CREATE TABLE IF NOT EXISTS lista_espera (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, preferencia TEXT, observacao TEXT, status TEXT DEFAULT 'aguardando', criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE agendamentos ADD COLUMN categoria_id INTEGER",
            "ALTER TABLE agendamentos ADD COLUMN primeira_consulta INTEGER DEFAULT 0",
            "ALTER TABLE agendamentos ADD COLUMN serie_id TEXT",
            "ALTER TABLE agendamentos ADD COLUMN criado_por_nome TEXT",
            "ALTER TABLE agendamentos ADD COLUMN confirmacao_envio TEXT",
            "ALTER TABLE agendamentos ADD COLUMN alerta_envio TEXT",
            "ALTER TABLE agendamentos ADD COLUMN canal_envio TEXT",
            "ALTER TABLE profissionais ADD COLUMN cor_agenda TEXT"
        ]
    },
    {
        // Fase 3 — Paciente e prontuário
        id: '2026-10-15-005-paciente',
        up: [
            "ALTER TABLE pacientes ADD COLUMN apelido TEXT",
            "ALTER TABLE pacientes ADD COLUMN rg TEXT",
            "ALTER TABLE pacientes ADD COLUMN fone_fixo TEXT",
            "ALTER TABLE pacientes ADD COLUMN observacoes TEXT",
            "ALTER TABLE pacientes ADD COLUMN profissao TEXT",
            "ALTER TABLE pacientes ADD COLUMN local_trabalho TEXT",
            "ALTER TABLE pacientes ADD COLUMN pai TEXT",
            "ALTER TABLE pacientes ADD COLUMN mae TEXT",
            "ALTER TABLE pacientes ADD COLUMN responsavel_nome TEXT",
            "ALTER TABLE pacientes ADD COLUMN responsavel_cpf TEXT",
            "ALTER TABLE pacientes ADD COLUMN indicado_por_id INTEGER",
            "ALTER TABLE pacientes ADD COLUMN indicado_por_nome TEXT",
            "ALTER TABLE pacientes ADD COLUMN sem_email INTEGER DEFAULT 0",
            "ALTER TABLE pacientes ADD COLUMN inativado_em TEXT",
            "CREATE TABLE IF NOT EXISTS paciente_notas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, texto TEXT NOT NULL, autor_id INTEGER, autor_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_paciente_notas ON paciente_notas(clinica_id, paciente_id)",
            "CREATE TABLE IF NOT EXISTS prontuario_evolucoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, data TEXT NOT NULL, dente TEXT, texto TEXT NOT NULL, proxima_consulta TEXT, autor_id INTEGER, autor_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), editado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_evolucoes ON prontuario_evolucoes(clinica_id, paciente_id, data)",
            // Modelos de documento (atestado, receituário, contrato…) com variáveis {{paciente.nome}}
            "CREATE TABLE IF NOT EXISTS documento_modelos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL, conteudo TEXT NOT NULL, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS documentos_emitidos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, modelo_id INTEGER, titulo TEXT NOT NULL, tipo TEXT, conteudo TEXT NOT NULL, profissional_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_documentos_emitidos ON documentos_emitidos(clinica_id, paciente_id)"
        ]
    },
    {
        // Colunas de pacientes que rotas antigas criavam sob demanda: a lista e o
        // cadastro novos leem todas, então garantimos que existam
        id: '2026-10-15-006-pacientes-colunas',
        up: ['ativo INTEGER DEFAULT 1', 'criado_em TEXT', 'whatsapp TEXT', 'email TEXT', 'cpf TEXT', 'telefone TEXT', 'data_nascimento TEXT', 'sexo TEXT',
            'estado_civil TEXT', 'como_conheceu TEXT', 'convenio TEXT', 'numero_convenio TEXT', 'alerta_medico TEXT', 'cep TEXT', 'endereco TEXT',
            'numero TEXT', 'complemento TEXT', 'bairro TEXT', 'cidade TEXT', 'uf TEXT', 'foto_url TEXT'
        ].map(function(c) { return "ALTER TABLE pacientes ADD COLUMN " + c })
    },
    {
        // Fase 4 — Orçamentos e tabelas de preço. O catálogo continua em tabela_precos
        // (uma linha por procedimento, ligada à tabela pelo nome, como as comissões);
        // precos_tabelas guarda o cadastro de cada tabela (tipo particular/convênio/próprio).
        id: '2026-10-15-007-orcamentos',
        up: [
            "CREATE TABLE IF NOT EXISTS tabela_precos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER DEFAULT 1, tabela TEXT NOT NULL, procedimento TEXT NOT NULL, especialidade TEXT, sessoes INTEGER DEFAULT 1, valor REAL DEFAULT 0, comissao REAL DEFAULT 0, codigo_interno TEXT)",
            "ALTER TABLE tabela_precos ADD COLUMN ativo INTEGER DEFAULT 1",
            "CREATE TABLE IF NOT EXISTS precos_tabelas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'particular', ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "INSERT INTO precos_tabelas(clinica_id,nome,tipo) SELECT t.clinica_id, t.tabela, CASE WHEN UPPER(t.tabela) LIKE '%SUL%AM%' OR UPPER(t.tabela) LIKE '%PREVIDENT%' OR UPPER(t.tabela) LIKE '%VIVENTERIS%' OR UPPER(t.tabela) LIKE '%CARE%PLUS%' OR UPPER(t.tabela) LIKE '%AESP%' OR UPPER(t.tabela) LIKE '%AMIL%' OR UPPER(t.tabela) LIKE '%UNIMED%' OR UPPER(t.tabela) LIKE '%ODONTOPREV%' OR UPPER(t.tabela) LIKE '%BRADESCO%' OR UPPER(t.tabela) LIKE '%METLIFE%' OR UPPER(t.tabela) LIKE '%CASSEMS%' OR UPPER(t.tabela) LIKE '%HAPVIDA%' THEN 'convenio' ELSE 'particular' END FROM (SELECT DISTINCT clinica_id, tabela FROM tabela_precos WHERE clinica_id IS NOT NULL AND tabela IS NOT NULL AND tabela<>'') t WHERE NOT EXISTS (SELECT 1 FROM precos_tabelas x WHERE x.clinica_id=t.clinica_id AND UPPER(x.nome)=UPPER(t.tabela))",
            "ALTER TABLE orcamento_itens ADD COLUMN faces TEXT",
            "ALTER TABLE orcamentos ADD COLUMN titulo TEXT",
            "ALTER TABLE orcamentos ADD COLUMN validade TEXT"
        ]
    },
    {
        // CRC: os cartões nascem dos eventos (falta, parcela vencida, orçamento
        // em aberto…) calculados na hora; aqui só fica o que a equipe fez com
        // eles (etapa, data de retorno) e o histórico de interações.
        id: '2026-10-16-008-crc',
        up: [
            "CREATE TABLE IF NOT EXISTS crc_cartoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, fila TEXT NOT NULL, chave TEXT NOT NULL, paciente_id INTEGER, paciente_nome TEXT, etapa TEXT NOT NULL, retornar_em TEXT, atualizado_em TEXT DEFAULT (datetime('now')), UNIQUE(clinica_id, fila, chave))",
            "CREATE TABLE IF NOT EXISTS crc_interacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, fila TEXT NOT NULL, chave TEXT, forma TEXT, etapa TEXT, detalhes TEXT, retornar_em TEXT, usuario_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_crc_interacoes_pac ON crc_interacoes(clinica_id, paciente_id)",
            "CREATE TABLE IF NOT EXISTS crc_filas (clinica_id INTEGER NOT NULL, fila TEXT NOT NULL, ativo INTEGER DEFAULT 1, PRIMARY KEY(clinica_id, fila))"
        ]
    },
    {
        // Financeiro: tabelas que o código já usava mas nunca criava em produção
        // (lancamentos, contas_pagar) + fornecedores e contas bancárias. A leitura
        // unificada do dinheiro fica em lib/rotas/financeiro.js (movimentos).
        id: '2026-10-17-009-financeiro',
        up: [
            "CREATE TABLE IF NOT EXISTS lancamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, data TEXT NOT NULL, hora TEXT, tipo TEXT NOT NULL, forma_pagamento TEXT, descricao TEXT, paciente_id INTEGER, paciente_nome TEXT, valor REAL NOT NULL DEFAULT 0, classificacao TEXT, categoria TEXT, status TEXT DEFAULT 'realizado', comprovante_url TEXT, profissional_id INTEGER, created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE lancamentos ADD COLUMN orcamento_id INTEGER",
            "ALTER TABLE lancamentos ADD COLUMN parcela_orcamento_id INTEGER",
            "ALTER TABLE lancamentos ADD COLUMN conta_pagar_id INTEGER",
            "ALTER TABLE lancamentos ADD COLUMN conta_id INTEGER",
            "ALTER TABLE lancamentos ADD COLUMN categoria_id INTEGER",
            "ALTER TABLE lancamentos ADD COLUMN criado_por_nome TEXT",
            "CREATE INDEX IF NOT EXISTS idx_lancamentos_data ON lancamentos(clinica_id, data)",
            "CREATE TABLE IF NOT EXISTS contas_pagar (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, descricao TEXT NOT NULL, fornecedor TEXT, valor REAL NOT NULL DEFAULT 0, vencimento TEXT NOT NULL, pagamento TEXT, classificacao TEXT, categoria TEXT, status TEXT DEFAULT 'aberta', recorrente INTEGER DEFAULT 0, comprovante_url TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE contas_pagar ADD COLUMN categoria_id INTEGER",
            "ALTER TABLE contas_pagar ADD COLUMN parcela_atual INTEGER DEFAULT 1",
            "ALTER TABLE contas_pagar ADD COLUMN total_parcelas INTEGER DEFAULT 1",
            "ALTER TABLE contas_pagar ADD COLUMN frequencia TEXT",
            "ALTER TABLE contas_pagar ADD COLUMN competencia TEXT",
            "ALTER TABLE contas_pagar ADD COLUMN conta_id INTEGER",
            "ALTER TABLE contas_pagar ADD COLUMN forma_pagamento TEXT",
            "ALTER TABLE contas_pagar ADD COLUMN fornecedor_id INTEGER",
            "ALTER TABLE contas_pagar ADD COLUMN observacoes TEXT",
            "CREATE INDEX IF NOT EXISTS idx_contas_pagar_venc ON contas_pagar(clinica_id, vencimento)",
            "CREATE TABLE IF NOT EXISTS fornecedores (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, documento TEXT, telefone TEXT, email TEXT, observacoes TEXT, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS contas_bancarias (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT DEFAULT 'corrente', banco TEXT, agencia TEXT, conta TEXT, saldo_inicial REAL DEFAULT 0, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS categorias_financeiras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, nome TEXT NOT NULL, classificacao TEXT NOT NULL, tipo TEXT NOT NULL, ativo INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS parcelas_orcamento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, orcamento_id INTEGER, paciente_id INTEGER, numero_parcela INTEGER NOT NULL, total_parcelas INTEGER NOT NULL, valor REAL NOT NULL, data_vencimento TEXT NOT NULL, data_pagamento TEXT, forma_pagamento TEXT, status TEXT DEFAULT 'pendente', tipo TEXT DEFAULT 'parcela', cobranca_id INTEGER, asaas_id TEXT, observacoes TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE parcelas_orcamento ADD COLUMN conta_id INTEGER"
        ]
    },
    {
        // Financeiro (parte 2): cheques e cartões a compensar, taxas por forma de
        // pagamento, multa/juros, repasse de convênio, conciliação OFX e régua de cobrança.
        id: '2026-10-18-010-financeiro-controles',
        up: [
            "CREATE TABLE IF NOT EXISTS recebiveis (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tipo TEXT NOT NULL, cartao_tipo TEXT, origem TEXT, origem_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, titular TEXT, cpf TEXT, banco TEXT, agencia TEXT, numero TEXT, bandeira TEXT, ultimos4 TEXT, autorizacao TEXT, parcela INTEGER DEFAULT 1, total_parcelas INTEGER DEFAULT 1, data_venda TEXT, vencimento TEXT, recebido_em TEXT, valor REAL NOT NULL DEFAULT 0, taxa REAL DEFAULT 0, valor_final REAL DEFAULT 0, status TEXT DEFAULT 'pendente', conta_id INTEGER, lancamento_id INTEGER, observacoes TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_recebiveis ON recebiveis(clinica_id, tipo, vencimento)",
            "CREATE TABLE IF NOT EXISTS taxas_pagamento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, forma TEXT NOT NULL, parcelas_de INTEGER DEFAULT 1, parcelas_ate INTEGER DEFAULT 1, percentual REAL DEFAULT 0, fixo REAL DEFAULT 0, prazo_dias INTEGER DEFAULT 30)",
            "CREATE TABLE IF NOT EXISTS taxas_config (clinica_id INTEGER PRIMARY KEY, multa_percent REAL DEFAULT 0, juros_mes_percent REAL DEFAULT 0, desconto_percent REAL DEFAULT 0, desconto_dias INTEGER DEFAULT 0)",
            "ALTER TABLE orcamento_itens ADD COLUMN guia TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN convenio_status TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN convenio_recebido_em TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN convenio_valor_recebido REAL",
            "ALTER TABLE orcamento_itens ADD COLUMN convenio_obs TEXT",
            "CREATE TABLE IF NOT EXISTS conciliacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, descricao TEXT, periodo_de TEXT, periodo_ate TEXT, status TEXT DEFAULT 'pendente', total_itens INTEGER DEFAULT 0, total_conciliados INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE conciliacoes ADD COLUMN conta_id INTEGER",
            "CREATE TABLE IF NOT EXISTS conciliacao_itens (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, conciliacao_id INTEGER, data TEXT, descricao TEXT, valor REAL, tipo TEXT, lancamento_id INTEGER, status TEXT DEFAULT 'pendente', created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE conciliacao_itens ADD COLUMN fitid TEXT",
            "ALTER TABLE conciliacao_itens ADD COLUMN movimento_id TEXT",
            "CREATE TABLE IF NOT EXISTS regua_regras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, dias INTEGER NOT NULL, canal TEXT NOT NULL, mensagem TEXT NOT NULL, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS regua_envios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, regra_id INTEGER NOT NULL, parcela_id INTEGER NOT NULL, canal TEXT, destino TEXT, status TEXT, erro TEXT, enviado_em TEXT DEFAULT (datetime('now')), UNIQUE(regra_id, parcela_id))"
        ]
    },
    {
        // Metas por clínica ou por profissional (referencia_id = profissional)
        id: '2026-10-19-011-metas',
        up: [
            "CREATE TABLE IF NOT EXISTS metas_config (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, tipo TEXT NOT NULL, valor REAL NOT NULL, data_inicio TEXT NOT NULL, data_fim TEXT NOT NULL, analise TEXT DEFAULT 'clinica', created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE metas_config ADD COLUMN analise TEXT DEFAULT 'clinica'",
            "ALTER TABLE metas_config ADD COLUMN referencia_id INTEGER",
            "ALTER TABLE metas_config ADD COLUMN referencia_nome TEXT",
            "UPDATE metas_config SET analise='clinica' WHERE analise IS NULL OR analise NOT IN ('clinica','profissional')"
        ]
    },
    {
        // Configurações: dados completos da clínica, preferências em cfg_json,
        // especialidades, permissões por usuário, auditoria e login em duas etapas.
        // Profissionais sem clínica (importação antiga) passam a ser da primeira
        // clínica, como no backfill de clinica_id feito no migrate-saas.
        id: '2026-10-20-012-configuracoes',
        up: [
            "ALTER TABLE clinicas ADD COLUMN telefone TEXT",
            "ALTER TABLE clinicas ADD COLUMN email TEXT",
            "ALTER TABLE clinicas ADD COLUMN cnpj TEXT",
            "ALTER TABLE clinicas ADD COLUMN razao_social TEXT",
            "ALTER TABLE clinicas ADD COLUMN endereco TEXT",
            "ALTER TABLE clinicas ADD COLUMN cidade TEXT",
            "ALTER TABLE clinicas ADD COLUMN estado TEXT",
            "ALTER TABLE clinicas ADD COLUMN cep TEXT",
            "ALTER TABLE clinicas ADD COLUMN numero TEXT",
            "ALTER TABLE clinicas ADD COLUMN bairro TEXT",
            "ALTER TABLE clinicas ADD COLUMN complemento TEXT",
            "ALTER TABLE clinicas ADD COLUMN foro TEXT",
            "ALTER TABLE clinicas ADD COLUMN logo TEXT",
            "ALTER TABLE clinicas ADD COLUMN resp_tecnico_nome TEXT",
            "ALTER TABLE clinicas ADD COLUMN resp_tecnico_cro TEXT",
            "ALTER TABLE clinicas ADD COLUMN cfg_json TEXT",
            "CREATE TABLE IF NOT EXISTS especialidades (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, ativo INTEGER DEFAULT 1)",
            "CREATE TABLE IF NOT EXISTS permissoes_usuario (clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, recurso TEXT NOT NULL, permitido INTEGER NOT NULL, PRIMARY KEY(usuario_id, recurso))",
            "CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, usuario_id INTEGER, usuario_nome TEXT, acao TEXT NOT NULL, detalhe TEXT, ip TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_auditoria ON auditoria(clinica_id, criado_em)",
            "ALTER TABLE usuarios ADD COLUMN profissional_id INTEGER",
            "ALTER TABLE usuarios ADD COLUMN email_pessoal TEXT",
            "ALTER TABLE usuarios ADD COLUMN telefone TEXT",
            "ALTER TABLE usuarios ADD COLUMN codigo_2fa TEXT",
            "ALTER TABLE usuarios ADD COLUMN codigo_2fa_expira TEXT",
            "ALTER TABLE usuarios ADD COLUMN codigo_2fa_tentativas INTEGER DEFAULT 0",
            "ALTER TABLE usuarios ADD COLUMN desafio_2fa TEXT",
            "ALTER TABLE profissionais ADD COLUMN ativo INTEGER DEFAULT 1",
            "ALTER TABLE profissionais ADD COLUMN whatsapp TEXT",
            "ALTER TABLE profissionais ADD COLUMN cor_agenda TEXT",
            "UPDATE profissionais SET clinica_id=(SELECT MIN(id) FROM clinicas) WHERE clinica_id IS NULL"
        ]
    },
    {
        // Colunas de cobrança/comunicação da clínica que antes só eram criadas por
        // rotas manuais (pagamentos-migrate) ou ALTERs espalhados no data.js
        id: '2026-10-20-013-clinicas-cobranca',
        up: [
            "ALTER TABLE clinicas ADD COLUMN documento_tipo TEXT",
            "ALTER TABLE clinicas ADD COLUMN documento_numero TEXT",
            "ALTER TABLE clinicas ADD COLUMN pix_tipo TEXT",
            "ALTER TABLE clinicas ADD COLUMN pix_chave TEXT",
            "ALTER TABLE clinicas ADD COLUMN banco_nome TEXT",
            "ALTER TABLE clinicas ADD COLUMN banco_agencia TEXT",
            "ALTER TABLE clinicas ADD COLUMN banco_conta TEXT",
            "ALTER TABLE clinicas ADD COLUMN asaas_api_key TEXT",
            "ALTER TABLE clinicas ADD COLUMN cfg_confirmacao_wa INTEGER DEFAULT 0",
            "ALTER TABLE clinicas ADD COLUMN cfg_confirmacao_email INTEGER DEFAULT 0",
            "ALTER TABLE clinicas ADD COLUMN cfg_aniversario INTEGER DEFAULT 0",
            "ALTER TABLE clinicas ADD COLUMN cfg_lembrete_retorno INTEGER DEFAULT 0",
            "ALTER TABLE clinicas ADD COLUMN cfg_cobranca_auto INTEGER DEFAULT 0"
        ]
    },
    {
        // Extras: estoque (produtos e movimentos), controle protético (kanban) e
        // situação manual das indicações (recompensa, arquivo). Tabelas novas para
        // não esbarrar nas antigas estoque/estoque_movimentacao, que nunca tiveram tela.
        id: '2026-10-21-014-extras',
        up: [
            "CREATE TABLE IF NOT EXISTS estoque_produtos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, categoria TEXT, unidade TEXT DEFAULT 'UN', codigo TEXT, quantidade REAL DEFAULT 0, minimo REAL DEFAULT 0, custo_medio REAL DEFAULT 0, fornecedor_id INTEGER, localizacao TEXT, validade TEXT, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS estoque_movimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, produto_id INTEGER NOT NULL, tipo TEXT NOT NULL, quantidade REAL NOT NULL, saldo REAL, custo_unitario REAL, motivo TEXT, lote TEXT, validade TEXT, paciente_id INTEGER, profissional_id INTEGER, conta_pagar_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_estoque_mov ON estoque_movimentos(clinica_id, produto_id)",
            "CREATE TABLE IF NOT EXISTS proteticos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, profissional_id INTEGER, profissional_nome TEXT, servico TEXT NOT NULL, dentes TEXT, cor TEXT, laboratorio_id INTEGER, laboratorio_nome TEXT, etapa TEXT DEFAULT 'pre_envio', data_envio TEXT, data_prevista TEXT, data_retorno TEXT, data_instalacao TEXT, valor REAL DEFAULT 0, observacoes TEXT, conta_pagar_id INTEGER, arquivado INTEGER DEFAULT 0, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_proteticos ON proteticos(clinica_id, etapa)",
            "CREATE TABLE IF NOT EXISTS indicacoes_status (clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, recompensa TEXT, recompensa_em TEXT, arquivado INTEGER DEFAULT 0, PRIMARY KEY(clinica_id, paciente_id))"
        ]
    },
    {
        // Extras parte 2: anamnese editável e enviada por link, check-in por QR e
        // lista de medicamentos do receituário. As tabelas de anamnese existiam só
        // pela rota anamnese-migrate; aqui passam a ser garantidas.
        id: '2026-10-22-015-publico',
        up: [
            "CREATE TABLE IF NOT EXISTS anamnese_perguntas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, pergunta TEXT NOT NULL, tipo TEXT DEFAULT 'YES_NO', sequencia INTEGER, ativo INTEGER DEFAULT 1)",
            "CREATE TABLE IF NOT EXISTS anamnese_respostas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, pergunta_id INTEGER, pergunta_texto TEXT, resposta TEXT, descricao TEXT, data_preenchimento TEXT DEFAULT (datetime('now')), preenchido_por TEXT)",
            "ALTER TABLE anamnese_perguntas ADD COLUMN alerta INTEGER DEFAULT 0",
            "CREATE TABLE IF NOT EXISTS anamnese_links (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), expira_em TEXT NOT NULL, usado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_anamnese_links ON anamnese_links(clinica_id, paciente_id)",
            "CREATE TABLE IF NOT EXISTS medicamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, apresentacao TEXT, quantidade TEXT, posologia TEXT, uso TEXT DEFAULT 'interno', ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS publico_tentativas (id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT, chave TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_publico_tent ON publico_tentativas(ip, chave, criado_em)",
            "ALTER TABLE clinicas ADD COLUMN checkin_token TEXT",
            "ALTER TABLE agendamentos ADD COLUMN chegada_em TEXT"
        ]
    },
    {
        // Lote 1 pós-auditoria: chat interno, notificações, marcadores da agenda,
        // exportação do Receita Saúde e código de validação dos documentos emitidos.
        id: '2026-10-23-016-equipe',
        up: [
            "CREATE TABLE IF NOT EXISTS chat_mensagens (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, de_id INTEGER NOT NULL, para_id INTEGER NOT NULL, texto TEXT NOT NULL, criado_em TEXT NOT NULL, lida_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_chat_para ON chat_mensagens(clinica_id, para_id, lida_em)",
            "CREATE INDEX IF NOT EXISTS idx_chat_conversa ON chat_mensagens(clinica_id, de_id, para_id)",
            "CREATE TABLE IF NOT EXISTS notif_visto (clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, visto_em TEXT, PRIMARY KEY(clinica_id, usuario_id))",
            "CREATE TABLE IF NOT EXISTS marcadores (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, cor TEXT, ativo INTEGER DEFAULT 1)",
            "CREATE TABLE IF NOT EXISTS agendamento_marcadores (clinica_id INTEGER NOT NULL, agendamento_id INTEGER NOT NULL, marcador_id INTEGER NOT NULL, PRIMARY KEY(clinica_id, agendamento_id, marcador_id))",
            "CREATE TABLE IF NOT EXISTS receita_saude_export (clinica_id INTEGER NOT NULL, mov_id TEXT NOT NULL, exportado_em TEXT, exportado_por TEXT, PRIMARY KEY(clinica_id, mov_id))",
            "ALTER TABLE documentos_emitidos ADD COLUMN codigo_validacao TEXT",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_codigo ON documentos_emitidos(codigo_validacao)"
        ]
    },
    {
        // Lote 2 pós-auditoria: assinatura eletrônica do paciente, crédito do paciente,
        // anexos (comprovantes de contas a pagar) e pastas de fotos. cobrancas e
        // documentos eram criadas só por rotas antigas; aqui ficam garantidas.
        id: '2026-10-24-017-assinaturas',
        up: [
            "CREATE TABLE IF NOT EXISTS assinaturas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, ref_id INTEGER NOT NULL, titulo TEXT, conteudo TEXT, conteudo_hash TEXT, token TEXT NOT NULL UNIQUE, status TEXT DEFAULT 'pendente', tentativas INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT, expira_em TEXT, assinado_em TEXT, assinatura_nome TEXT, assinatura_img TEXT, ip TEXT, user_agent TEXT, verificacao TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_assinaturas_ref ON assinaturas(clinica_id, tipo, ref_id)",
            "CREATE INDEX IF NOT EXISTS idx_assinaturas_pac ON assinaturas(clinica_id, paciente_id)",
            "CREATE TABLE IF NOT EXISTS cobrancas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, referencia TEXT, status TEXT DEFAULT 'pendente', data_vencimento TEXT, data_pagamento TEXT, boleto_url TEXT, boleto_codigo TEXT, pix_qrcode TEXT, pix_copia_cola TEXT, asaas_id TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS paciente_creditos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, forma TEXT, data TEXT, ref TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_paciente_creditos ON paciente_creditos(clinica_id, paciente_id)",
            "CREATE TABLE IF NOT EXISTS anexos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, entidade TEXT NOT NULL, ref_id INTEGER NOT NULL, nome TEXT, mime TEXT, tamanho INTEGER, dados TEXT NOT NULL, comprovante INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_anexos ON anexos(clinica_id, entidade, ref_id)",
            "CREATE TABLE IF NOT EXISTS documentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, tipo TEXT, nome TEXT, descricao TEXT, url TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE documentos ADD COLUMN descricao TEXT",
            "ALTER TABLE documentos ADD COLUMN pasta TEXT",
            "CREATE TABLE IF NOT EXISTS fotos_pastas (clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, nome TEXT NOT NULL, PRIMARY KEY(clinica_id, paciente_id, nome))"
        ]
    },
    {
        // Lote 3 pós-auditoria: funil de leads (CRM). Prefixo crm_ porque `leads` já é a tabela
        // dos cadastros da página de vendas do Klinov (api/signup.js)
        id: '2026-10-25-018-leads',
        up: [
            "CREATE TABLE IF NOT EXISTS crm_leads (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, telefone TEXT, email TEXT, origem TEXT, campanha TEXT, interesse TEXT, valor_estimado REAL DEFAULT 0, observacoes TEXT, etapa TEXT DEFAULT 'novo', perdido_motivo TEXT, paciente_id INTEGER, arquivado INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT, atualizado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_crm_leads ON crm_leads(clinica_id, etapa)",
            "CREATE TABLE IF NOT EXISTS crm_lead_interacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, lead_id INTEGER NOT NULL, tipo TEXT, texto TEXT, criado_por_nome TEXT, criado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_crm_lead_interacoes ON crm_lead_interacoes(clinica_id, lead_id)"
        ]
    },
    {
        // Lote 4 (baseado nos serviços do Clinicorp): caixa do dia, procedimentos no
        // agendamento, encargos na baixa, tarefas da equipe e preferência de contato
        id: '2026-10-26-019-operacao',
        up: [
            "CREATE TABLE IF NOT EXISTS caixa_sessoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, aberto_em TEXT NOT NULL, aberto_por_id INTEGER, aberto_por_nome TEXT, saldo_inicial REAL DEFAULT 0, fechado_em TEXT, fechado_por_id INTEGER, fechado_por_nome TEXT, esperado REAL, contado REAL, diferenca REAL, observacao TEXT, resumo_json TEXT, status TEXT DEFAULT 'aberto')",
            "CREATE INDEX IF NOT EXISTS idx_caixa_sessoes ON caixa_sessoes(clinica_id, status)",
            "CREATE TABLE IF NOT EXISTS caixa_movimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, sessao_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, usuario_nome TEXT, criado_em TEXT)",
            "CREATE TABLE IF NOT EXISTS agendamento_procedimentos (clinica_id INTEGER NOT NULL, agendamento_id INTEGER NOT NULL, orcamento_item_id INTEGER NOT NULL, PRIMARY KEY(clinica_id, agendamento_id, orcamento_item_id))",
            "CREATE TABLE IF NOT EXISTS tarefas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, titulo TEXT NOT NULL, descricao TEXT, responsavel_id INTEGER, responsavel_nome TEXT, prazo TEXT, prioridade TEXT DEFAULT 'normal', checklist_json TEXT, paciente_id INTEGER, status TEXT DEFAULT 'aberta', criado_por_id INTEGER, criado_por_nome TEXT, criado_em TEXT, concluida_em TEXT, concluida_por_nome TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_tarefas ON tarefas(clinica_id, status, responsavel_id)",
            "ALTER TABLE parcelas_orcamento ADD COLUMN valor_pago REAL",
            "ALTER TABLE parcelas_orcamento ADD COLUMN acrescimo REAL",
            "ALTER TABLE parcelas_orcamento ADD COLUMN desconto_baixa REAL",
            "ALTER TABLE pacientes ADD COLUMN aceita_marketing INTEGER DEFAULT 1",
            "ALTER TABLE pacientes ADD COLUMN canal_preferido TEXT"
        ]
    },
    {
        // Follow-up automático de orçamentos por WhatsApp (lib/followup/*).
        // Um registro por orçamento inscrito na régua; mensagens guardam a
        // conversa inteira (enviadas pela régua, pela IA, pela equipe e recebidas).
        id: '2026-10-26-001-followup-orcamentos',
        up: [
            "CREATE TABLE IF NOT EXISTS orcamento_followups (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, orcamento_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, telefone TEXT, fone_chave TEXT, valor REAL DEFAULT 0, categoria TEXT, base_data TEXT NOT NULL, etapa INTEGER DEFAULT 0, status TEXT DEFAULT 'ativo', regua_ativa INTEGER DEFAULT 1, ia_ativa INTEGER DEFAULT 1, teste INTEGER DEFAULT 0, objecao TEXT, motivo_perda TEXT, resumo_equipe TEXT, ultimo_envio TEXT, ultima_resposta TEXT, transferido_em TEXT, convertido_em TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')), atualizado_em TEXT DEFAULT (datetime('now','-4 hours')), UNIQUE(clinica_id, orcamento_id))",
            "CREATE INDEX IF NOT EXISTS idx_followups_status ON orcamento_followups(clinica_id, status)",
            "CREATE INDEX IF NOT EXISTS idx_followups_fone ON orcamento_followups(clinica_id, fone_chave)",
            "CREATE TABLE IF NOT EXISTS followup_mensagens (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, followup_id INTEGER NOT NULL, direcao TEXT NOT NULL, autor TEXT NOT NULL, etapa INTEGER, texto TEXT, wa_message_id TEXT, status TEXT, erro TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "CREATE INDEX IF NOT EXISTS idx_followup_msgs ON followup_mensagens(clinica_id, followup_id, id)",
            "CREATE INDEX IF NOT EXISTS idx_followup_msgs_wa ON followup_mensagens(wa_message_id)",
            // reenvio da Meta: a mesma mensagem recebida só entra uma vez (deduplicação atômica)
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_followup_msgs_entrada ON followup_mensagens(wa_message_id) WHERE direcao='entrada' AND wa_message_id IS NOT NULL"
        ]
    },
    {
        // Follow-up lendo o Clinicorp (lib/followup/clinicorp.js): orçamentos e
        // pacientes ligados pelo id de lá; consultas futuras numa tabela própria.
        id: '2026-10-27-001-followup-clinicorp',
        up: [
            "ALTER TABLE orcamentos ADD COLUMN clinicorp_id TEXT",
            "ALTER TABLE orcamentos ADD COLUMN clinicorp_alterado TEXT",
            "ALTER TABLE pacientes ADD COLUMN clinicorp_id TEXT",
            "CREATE INDEX IF NOT EXISTS idx_orcamentos_clinicorp ON orcamentos(clinica_id, clinicorp_id)",
            "CREATE INDEX IF NOT EXISTS idx_pacientes_clinicorp ON pacientes(clinica_id, clinicorp_id)",
            "CREATE TABLE IF NOT EXISTS followup_consultas (clinica_id INTEGER NOT NULL, clinicorp_paciente_id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(clinica_id, clinicorp_paciente_id))"
        ]
    },
    {
        // Link de pagamento (Asaas) enviado pela assistente do follow-up
        id: '2026-10-27-002-followup-pagamento',
        up: [
            "ALTER TABLE orcamento_followups ADD COLUMN pagamento_link TEXT",
            "ALTER TABLE orcamento_followups ADD COLUMN pagamento_info TEXT"
        ]
    },
    {
        // Comissão em valor fixo por procedimento, por profissional e tabela de preço
        id: '2026-11-05-020-comissao-procedimento',
        up: [
            "CREATE TABLE IF NOT EXISTS comissoes_procedimento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, tabela_preco TEXT NOT NULL DEFAULT 'TODAS', procedimento_nome TEXT NOT NULL, valor REAL NOT NULL DEFAULT 0, valido_desde TEXT, valido_ate TEXT, editado_por TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_comissoes_procedimento ON comissoes_procedimento(clinica_id, profissional_id)"
        ]
    },
    {
        // Agendamento online: link público da clínica e profissionais habilitados
        id: '2026-11-05-021-agenda-online',
        up: [
            "ALTER TABLE clinicas ADD COLUMN agenda_online_token TEXT",
            "ALTER TABLE agendamentos ADD COLUMN origem TEXT",
            "CREATE TABLE IF NOT EXISTS agenda_online_profissionais (clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, ativo INTEGER DEFAULT 0, duracao_min INTEGER DEFAULT 30, PRIMARY KEY (clinica_id, profissional_id))",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_clinicas_agenda_online_token ON clinicas(agenda_online_token)"
        ]
    },
    {
        // Planos Recorrentes, etapa 1: cadastro, adesões e mensalidades, sem cobrança automática
        id: '2026-11-05-022-planos-recorrentes',
        up: [
            "CREATE TABLE IF NOT EXISTS planos_recorrentes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, observacoes TEXT, tabela_preco TEXT, periodicidade TEXT DEFAULT 'mensal', intervalo_meses INTEGER DEFAULT 1, valor REAL NOT NULL, duracao_meses INTEGER, liberar_a_cada INTEGER DEFAULT 1, alerta_retorno INTEGER DEFAULT 1, ativo INTEGER DEFAULT 1, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_planos_rec_clinica ON planos_recorrentes(clinica_id, ativo)",
            "CREATE TABLE IF NOT EXISTS plano_procedimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, procedimento_nome TEXT NOT NULL)",
            "CREATE INDEX IF NOT EXISTS idx_plano_proc ON plano_procedimentos(clinica_id, plano_id)",
            "CREATE TABLE IF NOT EXISTS paciente_planos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, valor REAL NOT NULL, intervalo_meses INTEGER NOT NULL, duracao_meses INTEGER, liberar_a_cada INTEGER DEFAULT 1, data_inicio TEXT NOT NULL, status TEXT DEFAULT 'ativo', cancelado_em TEXT, motivo_cancelamento TEXT, observacoes TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_paciente_planos ON paciente_planos(clinica_id, paciente_id)",
            "CREATE INDEX IF NOT EXISTS idx_paciente_planos_plano ON paciente_planos(clinica_id, plano_id)",
            "CREATE TABLE IF NOT EXISTS plano_parcelas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, numero INTEGER NOT NULL, vencimento TEXT NOT NULL, valor REAL NOT NULL, status TEXT DEFAULT 'pendente', data_pagamento TEXT, forma_pagamento TEXT, conta_id INTEGER, valor_pago REAL, acrescimo REAL DEFAULT 0, desconto_baixa REAL DEFAULT 0, baixado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_plano_parcelas_num ON plano_parcelas(clinica_id, paciente_plano_id, numero)",
            "CREATE INDEX IF NOT EXISTS idx_plano_parcelas_venc ON plano_parcelas(clinica_id, status, vencimento)",
            "CREATE INDEX IF NOT EXISTS idx_plano_parcelas_pag ON plano_parcelas(clinica_id, data_pagamento)",
            "CREATE TABLE IF NOT EXISTS plano_usos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, procedimento_nome TEXT NOT NULL, data TEXT NOT NULL, observacoes TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_plano_usos ON plano_usos(clinica_id, paciente_plano_id)"
        ]
    },
    {
        // Comissão no recebimento: regra com aprovação, desconto de taxas e de
        // imposto; o lançamento guarda a parcela que o gerou.
        id: '2026-11-05-023-comissao-recebimento',
        up: [
            "CREATE TABLE IF NOT EXISTS comissoes_config (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, profissional_id INTEGER, tabela_preco TEXT DEFAULT 'PARTICULAR', momento TEXT, tipo TEXT, valor REAL DEFAULT 0, valido_desde TEXT, valido_ate TEXT, editado_por TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE TABLE IF NOT EXISTS comissoes_lancamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, profissional_id INTEGER, profissional_nome TEXT, orcamento_id INTEGER, orcamento_item_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, procedimento_nome TEXT, tabela_preco TEXT, momento TEXT, tipo TEXT, valor_base REAL, percentual REAL, valor_comissao REAL, status TEXT DEFAULT 'pendente', data_referencia TEXT, data_pagamento TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "ALTER TABLE comissoes_config ADD COLUMN requer_aprovacao INTEGER DEFAULT 0",
            "ALTER TABLE comissoes_config ADD COLUMN descontar_taxas INTEGER DEFAULT 0",
            "ALTER TABLE comissoes_config ADD COLUMN imposto_pct REAL DEFAULT 0",
            "ALTER TABLE comissoes_lancamentos ADD COLUMN parcela_id INTEGER",
            "CREATE INDEX IF NOT EXISTS idx_com_lanc_parcela ON comissoes_lancamentos(clinica_id, parcela_id)"
        ]
    },
    {
        // Cadeiras (consultórios) escolhidas no agendamento; caixa com trava,
        // estorno de movimentação e ajuste de saldo
        id: '2026-11-05-024-cadeiras-caixa',
        up: [
            "CREATE TABLE IF NOT EXISTS cadeiras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, ativo INTEGER DEFAULT 1, ordem INTEGER DEFAULT 0, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_cadeiras_clinica ON cadeiras(clinica_id, ativo)",
            "ALTER TABLE agendamentos ADD COLUMN cadeira_id INTEGER",
            "ALTER TABLE caixa_sessoes ADD COLUMN bloqueado INTEGER DEFAULT 0",
            "ALTER TABLE caixa_sessoes ADD COLUMN bloqueado_em TEXT",
            "ALTER TABLE caixa_sessoes ADD COLUMN bloqueado_por_id INTEGER",
            "ALTER TABLE caixa_sessoes ADD COLUMN bloqueado_por_nome TEXT",
            "ALTER TABLE caixa_sessoes ADD COLUMN bloqueio_motivo TEXT",
            "ALTER TABLE caixa_movimentos ADD COLUMN estornado_em TEXT",
            "ALTER TABLE caixa_movimentos ADD COLUMN estornado_por_nome TEXT",
            "ALTER TABLE caixa_movimentos ADD COLUMN estorno_motivo TEXT"
        ]
    },
    {
        // Fichas de especialidade (ortodontia, implante) e as visitas de acompanhamento
        id: '2026-11-05-025-fichas-especialidade',
        up: [
            "CREATE TABLE IF NOT EXISTS fichas_especialidade (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, status TEXT DEFAULT 'avaliacao', profissional_id INTEGER, data_inicio TEXT, dados_json TEXT, criado_por_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_fichas_esp_pac ON fichas_especialidade(clinica_id, paciente_id)",
            "CREATE INDEX IF NOT EXISTS idx_fichas_esp_tipo ON fichas_especialidade(clinica_id, tipo, status)",
            "CREATE TABLE IF NOT EXISTS ficha_esp_visitas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, ficha_id INTEGER NOT NULL, data TEXT NOT NULL, descricao TEXT, profissional_id INTEGER, usuario_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_ficha_esp_visitas ON ficha_esp_visitas(clinica_id, ficha_id, data)"
        ]
    },
    {
        // Autorizar ou negar execução de procedimento de convênio (Em análise → Autorizado / Negado)
        id: '2026-11-06-026-autorizacao-execucao',
        up: [
            "ALTER TABLE orcamento_itens ADD COLUMN autorizacao TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN autorizacao_em TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN autorizacao_por TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN autorizacao_obs TEXT",
            "ALTER TABLE precos_tabelas ADD COLUMN exige_autorizacao INTEGER DEFAULT 1"
        ]
    },
    {
        // Link de agendamento online do paciente (válido 24h, um por paciente)
        id: '2026-11-06-027-agenda-online-link-paciente',
        up: [
            "CREATE TABLE IF NOT EXISTS agenda_online_links (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, criado_em TEXT DEFAULT (datetime('now')), criado_por TEXT)",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_ao_links_pac ON agenda_online_links(clinica_id, paciente_id)"
        ]
    },
    {
        // Comissão como no Clinicorp: Comissão Plano, por especialidade, no check out e data do cartão
        id: '2026-11-06-028-comissao-plano-especialidade',
        up: [
            "ALTER TABLE comissoes_config ADD COLUMN percentual_plano REAL",
            "ALTER TABLE comissoes_config ADD COLUMN data_pagamento_cartao INTEGER DEFAULT 0",
            "CREATE TABLE IF NOT EXISTS comissoes_especialidade (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, config_id INTEGER NOT NULL, especialidade TEXT NOT NULL, geral_pct REAL, plano_pct REAL, editado_por TEXT, criado_em TEXT DEFAULT (datetime('now')))",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_com_esp ON comissoes_especialidade(clinica_id, config_id, especialidade)"
        ]
    },
    {
        // Plano Próprio (Clinicorp): cobrança por pessoa mensal ou valor total, taxa de adesão,
        // juros por atraso, liberação dos procedimentos, faixas por quantidade de pessoas,
        // titular e dependentes na adesão.
        id: '2026-11-06-029-plano-proprio',
        up: [
            "ALTER TABLE planos_recorrentes ADD COLUMN tipo TEXT DEFAULT 'recorrente'",
            "ALTER TABLE planos_recorrentes ADD COLUMN modo_cobranca TEXT DEFAULT 'mensal'",
            "ALTER TABLE planos_recorrentes ADD COLUMN taxa_adesao INTEGER DEFAULT 0",
            "ALTER TABLE planos_recorrentes ADD COLUMN valor_taxa REAL",
            "ALTER TABLE planos_recorrentes ADD COLUMN juros_atraso INTEGER DEFAULT 0",
            "ALTER TABLE planos_recorrentes ADD COLUMN liberacao TEXT",
            "ALTER TABLE paciente_planos ADD COLUMN pessoas INTEGER DEFAULT 1",
            "ALTER TABLE paciente_planos ADD COLUMN incluir_titular INTEGER DEFAULT 1",
            "ALTER TABLE paciente_planos ADD COLUMN valor_taxa REAL",
            "ALTER TABLE paciente_planos ADD COLUMN forma_pagamento TEXT DEFAULT 'aberto'",
            "ALTER TABLE paciente_planos ADD COLUMN vendedor_id INTEGER",
            "ALTER TABLE paciente_planos ADD COLUMN profissional_id INTEGER",
            "ALTER TABLE paciente_planos ADD COLUMN liberacao TEXT",
            "CREATE TABLE IF NOT EXISTS plano_faixas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, a_partir_de INTEGER NOT NULL, valor REAL NOT NULL)",
            "CREATE INDEX IF NOT EXISTS idx_plano_faixas ON plano_faixas(clinica_id, plano_id)",
            "CREATE TABLE IF NOT EXISTS plano_dependentes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, incluido_em TEXT)",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_plano_dep ON plano_dependentes(clinica_id, paciente_plano_id, paciente_id)",
            "CREATE INDEX IF NOT EXISTS idx_plano_dep_pac ON plano_dependentes(clinica_id, paciente_id)"
        ]
    },
    {
        // Relatório Ações Usuários (Clinicorp): toda escrita registra operação
        // (I/U/D), tipo de registro, rota e paciente em auditoria.
        id: '2026-11-06-030-acoes-usuarios',
        up: [
            "ALTER TABLE auditoria ADD COLUMN operacao TEXT",
            "ALTER TABLE auditoria ADD COLUMN registro TEXT",
            "ALTER TABLE auditoria ADD COLUMN rota TEXT",
            "ALTER TABLE auditoria ADD COLUMN paciente_id INTEGER",
            "ALTER TABLE auditoria ADD COLUMN registro_id INTEGER",
            "CREATE INDEX IF NOT EXISTS idx_auditoria_op ON auditoria(clinica_id, operacao, criado_em)"
        ]
    },
    {
        // Retorno do procedimento (Clinicorp: ReturnTime em meses, IndicatedAction,
        // GenerateReturnAlert) no cadastro do procedimento e na execução, para o
        // relatório "Procedimentos Vencidos"; e nota fiscal externa no pagamento.
        id: '2026-11-06-031-retorno-procedimento',
        up: [
            "ALTER TABLE tabela_precos ADD COLUMN retorno_meses INTEGER",
            "ALTER TABLE tabela_precos ADD COLUMN acao_indicada TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN retorno_meses INTEGER",
            "ALTER TABLE orcamento_itens ADD COLUMN data_retorno TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN acao_indicada TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN obs_execucao TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN prox_consulta TEXT",
            "CREATE INDEX IF NOT EXISTS idx_oi_retorno ON orcamento_itens(clinica_id, data_retorno)",
            "CREATE TABLE IF NOT EXISTS notas_externas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, origem TEXT, origem_id INTEGER, paciente_id INTEGER, data_pagamento TEXT, numero TEXT, chave_acesso TEXT, observacoes TEXT, forma_pagamento TEXT, valor REAL, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "CREATE INDEX IF NOT EXISTS idx_notas_externas ON notas_externas(clinica_id, data_pagamento)"
        ]
    },
    {
        // Insumos do procedimento (Clinicorp: kit de produtos do procedimento, baixado do
        // estoque na execução) — base do relatório "Insumos Consumidos"
        id: '2026-11-06-032-insumos-procedimento',
        up: [
            "CREATE TABLE IF NOT EXISTS procedimento_insumos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tabela_preco_id INTEGER NOT NULL, produto_id INTEGER NOT NULL, quantidade REAL NOT NULL DEFAULT 1)",
            "CREATE INDEX IF NOT EXISTS idx_proc_insumos ON procedimento_insumos(clinica_id, tabela_preco_id)",
            "ALTER TABLE estoque_movimentos ADD COLUMN orcamento_item_id INTEGER",
            "CREATE INDEX IF NOT EXISTS idx_estoque_mov_item ON estoque_movimentos(clinica_id, orcamento_item_id)"
        ]
    },
    {
        // Controle de Voucher (Clinicorp): modelos, códigos, venda e uso no orçamento
        id: '2026-11-06-033-vouchers',
        up: [
            "CREATE TABLE IF NOT EXISTS vouchers (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'desconto', desconto_tipo TEXT DEFAULT 'percent', desconto_percent REAL DEFAULT 0, desconto_valor REAL DEFAULT 0, valor REAL DEFAULT 0, procedimentos TEXT, validade_dias INTEGER, reutilizavel INTEGER DEFAULT 0, limite_codigos INTEGER, exige_pagamento INTEGER DEFAULT 0, preco_venda REAL DEFAULT 0, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "CREATE TABLE IF NOT EXISTS voucher_codigos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, voucher_id INTEGER NOT NULL, codigo TEXT NOT NULL, validade TEXT, status TEXT DEFAULT 'disponivel', exige_pagamento INTEGER DEFAULT 0, comprador_paciente_id INTEGER, comprador_nome TEXT, valor_venda REAL, pago INTEGER DEFAULT 0, venda_em TEXT, usado_em TEXT, usado_orcamento_id INTEGER, usado_por_nome TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_voucher_cod ON voucher_codigos(clinica_id, codigo)",
            "ALTER TABLE orcamentos ADD COLUMN voucher_codigo TEXT",
            "ALTER TABLE orcamentos ADD COLUMN voucher_nome TEXT"
        ]
    },
    {
        // Oportunidade de orçamentos (Clinicorp: Agrupar Oportunidades) + procedimentos excluídos/ordem
        id: '2026-11-06-034-oportunidade-itens',
        up: [
            "CREATE TABLE IF NOT EXISTS oportunidades (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "ALTER TABLE orcamentos ADD COLUMN oportunidade_id INTEGER",
            "ALTER TABLE orcamento_itens ADD COLUMN excluido INTEGER DEFAULT 0",
            "ALTER TABLE orcamento_itens ADD COLUMN excluido_em TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN ordem INTEGER",
            "CREATE INDEX IF NOT EXISTS idx_orc_oportunidade ON orcamentos(clinica_id, oportunidade_id)"
        ]
    },
    {
        // Marcadores (tags) nas fotos do paciente (Clinicorp: "Adicionar Marcador")
        id: '2026-11-06-035-foto-marcadores',
        up: [
            "ALTER TABLE documentos ADD COLUMN marcadores TEXT"
        ]
    },
    {
        // Áudio gravado na evolução clínica (Clinicorp: gravação no registro do atendimento)
        id: '2026-11-06-036-evolucao-audio',
        up: [
            "ALTER TABLE prontuario_evolucoes ADD COLUMN audio TEXT"
        ]
    },
    {
        // Estoque: quantidade "Em Uso" por produto (Clinicorp: Em Uso / Consumir / Devolver ao Estoque / Descartar)
        id: '2026-11-06-037-estoque-em-uso',
        up: [
            "ALTER TABLE estoque_produtos ADD COLUMN em_uso REAL DEFAULT 0"
        ]
    },
    {
        // Colunas e tabelas que só eram criadas por rotas "-migrate" chamadas à mão
        // e por isso nunca chegaram ao banco de produção (conferido contra a
        // estrutura real em 01/12/2026). Sem elas: emitir recibo falhava e o
        // registro de atividades era descartado em silêncio.
        id: '2026-12-01-041-colunas-faltantes',
        up: [
            "ALTER TABLE receitas_saude ADD COLUMN tipo TEXT DEFAULT 'recibo'",
            "ALTER TABLE pacientes ADD COLUMN outros_telefones TEXT",
            "ALTER TABLE usuarios ADD COLUMN token_confirmacao TEXT",
            "ALTER TABLE usuarios ADD COLUMN token_confirmacao_expira TEXT",
            "CREATE TABLE IF NOT EXISTS activity_log (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, usuario_id INTEGER, acao TEXT NOT NULL, detalhes TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_activity_log_clinica ON activity_log(clinica_id, created_at)"
        ]
    },
    {
        // Assinatura do profissional (imagem pequena, data URL) usada nos documentos emitidos
        id: '2026-12-01-042-profissional-assinatura',
        up: [
            "ALTER TABLE profissionais ADD COLUMN assinatura TEXT"
        ]
    },
    {
        // Numeração automática de prontuário (Configurações › Prontuário › Geral)
        id: '2026-12-02-043-numero-prontuario',
        up: [
            "ALTER TABLE pacientes ADD COLUMN numero_prontuario INTEGER",
            "CREATE INDEX IF NOT EXISTS idx_pac_prontuario ON pacientes(clinica_id, numero_prontuario)"
        ]
    },
    {
        // Configurações › Prontuário › Geral: sessões de procedimento e tempo de execução
        id: '2026-12-03-044-sessoes-tempo-execucao',
        up: [
            "ALTER TABLE orcamento_itens ADD COLUMN sessoes_total INTEGER",
            "ALTER TABLE orcamento_itens ADD COLUMN sessoes_feitas INTEGER DEFAULT 0",
            "ALTER TABLE orcamento_itens ADD COLUMN tempo_execucao_min INTEGER",
            "CREATE TABLE IF NOT EXISTS procedimento_sessoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, orcamento_item_id INTEGER NOT NULL, numero INTEGER NOT NULL, data TEXT NOT NULL, profissional_id INTEGER, profissional_nome TEXT, tempo_min INTEGER, obs TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')))",
            "CREATE INDEX IF NOT EXISTS idx_proc_sessoes_item ON procedimento_sessoes(clinica_id, orcamento_item_id)"
        ]
    },
    {
        // Espelho diário do Clinicorp: registro de cada rodada (só contagens, sem dado de paciente)
        id: '2026-12-04-045-clinicorp-espelho-log',
        up: [
            "CREATE TABLE IF NOT EXISTS clinicorp_espelho_log (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, executado_em TEXT NOT NULL, resumo_json TEXT)",
            "CREATE INDEX IF NOT EXISTS idx_espelho_log_clinica ON clinicorp_espelho_log(clinica_id, executado_em)"
        ]
    },
    {
        // Caixa Real (contas da PJ e dos sócios) importado do dashboard da Klinik.
        // Uma linha por clínica; só o usuário que importou lê (lib/rotas/painel.js).
        id: '2026-12-14-046-caixa-real',
        up: [
            "CREATE TABLE IF NOT EXISTS caixa_real (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, dados TEXT NOT NULL, atualizado_em TEXT DEFAULT (datetime('now')), UNIQUE(clinica_id))"
        ]
    },
    {
        // Migração do Clinicorp (20/12/2026): campos que existem lá e não tinham lugar aqui.
        // Escolaridade do paciente, observação de cada item do orçamento, motivo/quem/quando
        // do cancelamento da consulta e os dados do cartão de cada parcela recebida.
        id: '2026-12-20-047-campos-clinicorp',
        up: [
            "ALTER TABLE pacientes ADD COLUMN escolaridade TEXT",
            "ALTER TABLE orcamento_itens ADD COLUMN observacao TEXT",
            "ALTER TABLE agendamentos ADD COLUMN motivo_cancelamento TEXT",
            "ALTER TABLE agendamentos ADD COLUMN cancelado_em TEXT",
            "ALTER TABLE agendamentos ADD COLUMN cancelado_por TEXT",
            "ALTER TABLE parcelas_orcamento ADD COLUMN bandeira TEXT",
            "ALTER TABLE parcelas_orcamento ADD COLUMN titular TEXT",
            "ALTER TABLE parcelas_orcamento ADD COLUMN titular_cpf TEXT",
            "ALTER TABLE parcelas_orcamento ADD COLUMN parcelas_cartao INTEGER"
        ]
    },
    {
        // Remuneração dos dentistas (20/12/2026): valor de indicação na tabela de valor fixo
        // (vale quando o paciente foi trazido pela própria dentista), o campo do paciente que
        // diz qual dentista o trouxe, o bônus por meta de venda e o registro das vendas
        // (aprovação e estorno, cada um no seu mês) que o bônus usa.
        id: '2026-12-20-048-bonus-meta',
        up: [
            "ALTER TABLE comissoes_procedimento ADD COLUMN valor_indicacao REAL",
            "ALTER TABLE pacientes ADD COLUMN indicado_por_profissional_id INTEGER",
            "CREATE TABLE IF NOT EXISTS bonus_meta_config (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, meta REAL NOT NULL, faixas TEXT NOT NULL, passo REAL, incremento REAL, trimestral_pct REAL, semestral_pct REAL, anual_pct REAL, valido_desde TEXT, valido_ate TEXT, observacao TEXT, editado_por TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_bonus_meta_config ON bonus_meta_config(clinica_id, profissional_id)",
            "CREATE TABLE IF NOT EXISTS vendas_registro (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, orcamento_id INTEGER NOT NULL, profissional_id INTEGER, tabela_preco TEXT, tipo TEXT NOT NULL, valor REAL NOT NULL, data TEXT NOT NULL, obs TEXT, created_at TEXT DEFAULT (datetime('now')))",
            "CREATE INDEX IF NOT EXISTS idx_vendas_registro ON vendas_registro(clinica_id, profissional_id, data)",
            "CREATE INDEX IF NOT EXISTS idx_vendas_registro_orc ON vendas_registro(clinica_id, orcamento_id, tipo)"
        ]
    }
]

function isAlreadyApplied(e) {
    return /duplicate column|already exists/i.test((e && e.message) || '')
}

// Nunca lança: uma migration com problema não pode derrubar todas as rotas.
// ALTER em tabela que ainda não existe deixa a migration pendente (tenta de novo
// no próximo cold start); outros erros são logados e interrompem a fila.
async function runMigrations(client) {
    if (global._klinovMigrated) return
    try {
        await client.execute("CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, aplicada_em TEXT DEFAULT (datetime('now')))")
        var done = await client.execute("SELECT id FROM schema_migrations")
        var applied = {}
        done.rows.forEach(function(r) { applied[r.id] = true })
        var tudoAplicado = true

        for (var i = 0; i < MIGRATIONS.length; i++) {
            var m = MIGRATIONS[i]
            if (applied[m.id]) continue
            var pendente = false
            for (var j = 0; j < m.up.length; j++) {
                try { await client.execute(m.up[j]) }
                catch (e) {
                    if (isAlreadyApplied(e)) continue
                    if (/^ALTER TABLE/i.test(m.up[j]) && /no such table/i.test(e.message || '')) { pendente = true; continue }
                    console.error('[migrations] ' + m.id + ' falhou: ' + e.message)
                    return
                }
            }
            if (pendente) { tudoAplicado = false; continue }
            await client.execute({ sql: "INSERT OR IGNORE INTO schema_migrations(id) VALUES(?)", args: [m.id] })
        }
        if (tudoAplicado) global._klinovMigrated = true
    } catch (e) {
        console.error('[migrations] erro: ' + e.message)
    }
}

module.exports = { runMigrations, MIGRATIONS }
