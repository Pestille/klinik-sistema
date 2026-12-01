-- Estrutura do banco do Klinov (Turso/libSQL) — cópia da produção em 01/12/2026.
-- Só estrutura (tabelas e índices), nenhum dado. As mudanças posteriores ficam em lib/migrations.js.
-- Para conferir o código contra esta estrutura: node scripts/conferir-sql.js

CREATE TABLE agenda_bloqueios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER, data TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL, titulo TEXT NOT NULL, observacao TEXT, bloqueia INTEGER DEFAULT 1, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE agenda_categorias (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, cor TEXT NOT NULL, ordem INTEGER DEFAULT 0, ativo INTEGER DEFAULT 1);

CREATE TABLE agenda_online_links (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, criado_em TEXT DEFAULT (datetime('now')), criado_por TEXT);

CREATE TABLE agenda_online_profissionais (clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, ativo INTEGER DEFAULT 0, duracao_min INTEGER DEFAULT 30, PRIMARY KEY (clinica_id, profissional_id));

CREATE TABLE agendamento_marcadores (clinica_id INTEGER NOT NULL, agendamento_id INTEGER NOT NULL, marcador_id INTEGER NOT NULL, PRIMARY KEY(clinica_id, agendamento_id, marcador_id));

CREATE TABLE agendamento_procedimentos (clinica_id INTEGER NOT NULL, agendamento_id INTEGER NOT NULL, orcamento_item_id INTEGER NOT NULL, PRIMARY KEY(clinica_id, agendamento_id, orcamento_item_id));

CREATE TABLE agendamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clinicorp_id TEXT UNIQUE,
        paciente_id INTEGER,
        profissional_id INTEGER,
        data_hora TEXT NOT NULL,
        duracao_minutos INTEGER DEFAULT 30,
        tipo TEXT,
        status TEXT DEFAULT 'agendado',
        procedimento TEXT,
        valor REAL,
        observacoes TEXT,
        criado_em TEXT DEFAULT (datetime('now')),
        atualizado_em TEXT DEFAULT (datetime('now')),
        sincronizado_em TEXT, hora_fim TEXT, paciente_nome TEXT, paciente_telefone TEXT, profissional_nome TEXT, clinica_id INTEGER, categoria_id INTEGER, primeira_consulta INTEGER DEFAULT 0, serie_id TEXT, criado_por_nome TEXT, confirmacao_envio TEXT, alerta_envio TEXT, canal_envio TEXT, chegada_em TEXT, origem TEXT, cadeira_id INTEGER,
        FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
        FOREIGN KEY (profissional_id) REFERENCES profissionais(id)
    );

CREATE TABLE alertas_retorno (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, data_retorno TEXT NOT NULL, motivo TEXT, status TEXT DEFAULT 'pendente', agendamento_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE anamnese_links (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), expira_em TEXT NOT NULL, usado_em TEXT);

CREATE TABLE anamnese_perguntas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, pergunta TEXT NOT NULL, tipo TEXT DEFAULT 'YES_NO', sequencia INTEGER, ativo INTEGER DEFAULT 1, alerta INTEGER DEFAULT 0);

CREATE TABLE anamnese_respostas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, pergunta_id INTEGER, pergunta_texto TEXT, resposta TEXT, descricao TEXT, data_preenchimento TEXT DEFAULT (datetime('now')), preenchido_por TEXT);

CREATE TABLE anexos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, entidade TEXT NOT NULL, ref_id INTEGER NOT NULL, nome TEXT, mime TEXT, tamanho INTEGER, dados TEXT NOT NULL, comprovante INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT);

CREATE TABLE assinaturas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, ref_id INTEGER NOT NULL, titulo TEXT, conteudo TEXT, conteudo_hash TEXT, token TEXT NOT NULL UNIQUE, status TEXT DEFAULT 'pendente', tentativas INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT, expira_em TEXT, assinado_em TEXT, assinatura_nome TEXT, assinatura_img TEXT, ip TEXT, user_agent TEXT, verificacao TEXT);

CREATE TABLE auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, usuario_id INTEGER, usuario_nome TEXT, acao TEXT NOT NULL, detalhe TEXT, ip TEXT, criado_em TEXT DEFAULT (datetime('now')), operacao TEXT, registro TEXT, rota TEXT, paciente_id INTEGER, registro_id INTEGER);

CREATE TABLE cadeiras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, ativo INTEGER DEFAULT 1, ordem INTEGER DEFAULT 0, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE caixa_movimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, sessao_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, usuario_nome TEXT, criado_em TEXT, estornado_em TEXT, estornado_por_nome TEXT, estorno_motivo TEXT);

CREATE TABLE caixa_sessoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, aberto_em TEXT NOT NULL, aberto_por_id INTEGER, aberto_por_nome TEXT, saldo_inicial REAL DEFAULT 0, fechado_em TEXT, fechado_por_id INTEGER, fechado_por_nome TEXT, esperado REAL, contado REAL, diferenca REAL, observacao TEXT, resumo_json TEXT, status TEXT DEFAULT 'aberto', bloqueado INTEGER DEFAULT 0, bloqueado_em TEXT, bloqueado_por_id INTEGER, bloqueado_por_nome TEXT, bloqueio_motivo TEXT);

CREATE TABLE campanhas (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL, segmento TEXT NOT NULL, filtro_json TEXT, assunto TEXT, template TEXT NOT NULL, status TEXT DEFAULT 'rascunho', agendada_para TEXT, total_destinatarios INTEGER DEFAULT 0, total_enviados INTEGER DEFAULT 0, total_erros INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER);

CREATE TABLE categorias_financeiras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, nome TEXT NOT NULL, classificacao TEXT NOT NULL, tipo TEXT NOT NULL, ativo INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE chat_mensagens (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, de_id INTEGER NOT NULL, para_id INTEGER NOT NULL, texto TEXT NOT NULL, criado_em TEXT NOT NULL, lida_em TEXT);

CREATE TABLE clinica_horarios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, dia_semana INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL);

CREATE TABLE clinicas (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, cnpj TEXT, cidade TEXT, estado TEXT, criado_em TEXT DEFAULT (datetime('now')), plano TEXT DEFAULT 'trial', plano_inicio TEXT, plano_fim TEXT, stripe_customer_id TEXT, status_pagamento TEXT DEFAULT 'ativo', documento_tipo TEXT, documento_numero TEXT, razao_social TEXT, endereco TEXT, cep TEXT, pix_tipo TEXT, pix_chave TEXT, banco_nome TEXT, banco_agencia TEXT, banco_conta TEXT, asaas_api_key TEXT, saldo REAL DEFAULT 0, whatsapp_token TEXT, whatsapp_phone_id TEXT, whatsapp_template TEXT, resend_api_key TEXT, resend_from_email TEXT, cfg_confirmacao_wa INTEGER DEFAULT 0, cfg_confirmacao_email INTEGER DEFAULT 0, cfg_aniversario INTEGER DEFAULT 0, cfg_lembrete_retorno INTEGER DEFAULT 0, cfg_cobranca_auto INTEGER DEFAULT 0, telefone TEXT, email TEXT, numero TEXT, bairro TEXT, complemento TEXT, foro TEXT, logo TEXT, resp_tecnico_nome TEXT, resp_tecnico_cro TEXT, cfg_json TEXT, checkin_token TEXT, agenda_online_token TEXT);

CREATE TABLE clinicorp_import_map (entidade TEXT NOT NULL, origem TEXT NOT NULL, destino INTEGER NOT NULL, clinica_id INTEGER, importado_em TEXT, PRIMARY KEY(entidade, origem));

CREATE TABLE cobrancas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, referencia TEXT, status TEXT DEFAULT 'pendente', data_vencimento TEXT, data_pagamento TEXT, boleto_url TEXT, boleto_codigo TEXT, pix_qrcode TEXT, pix_copia_cola TEXT, asaas_id TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), invoice_url TEXT, parcelas INTEGER DEFAULT 1);

CREATE TABLE comissoes_config (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, profissional_id INTEGER, tabela_preco TEXT DEFAULT 'PARTICULAR', momento TEXT NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, valido_desde TEXT, valido_ate TEXT, editado_por TEXT, created_at TEXT DEFAULT (datetime('now')), requer_aprovacao INTEGER DEFAULT 0, descontar_taxas INTEGER DEFAULT 0, imposto_pct REAL DEFAULT 0, percentual_plano REAL, data_pagamento_cartao INTEGER DEFAULT 0);

CREATE TABLE comissoes_especialidade (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, config_id INTEGER NOT NULL, especialidade TEXT NOT NULL, geral_pct REAL, plano_pct REAL, editado_por TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE comissoes_lancamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, profissional_id INTEGER, profissional_nome TEXT, orcamento_id INTEGER, orcamento_item_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, procedimento_nome TEXT, tabela_preco TEXT, momento TEXT, tipo TEXT, valor_base REAL, percentual REAL, valor_comissao REAL, status TEXT DEFAULT 'pendente', data_referencia TEXT, data_pagamento TEXT, created_at TEXT DEFAULT (datetime('now')), parcela_id INTEGER);

CREATE TABLE comissoes_procedimento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, tabela_preco TEXT NOT NULL DEFAULT 'TODAS', procedimento_nome TEXT NOT NULL, valor REAL NOT NULL DEFAULT 0, valido_desde TEXT, valido_ate TEXT, editado_por TEXT, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE conciliacao_itens (id INTEGER PRIMARY KEY AUTOINCREMENT, conciliacao_id INTEGER, data TEXT, descricao TEXT, valor REAL, tipo TEXT, lancamento_id INTEGER, status TEXT DEFAULT 'pendente', created_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER, fitid TEXT, movimento_id TEXT);

CREATE TABLE conciliacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, descricao TEXT, periodo_de TEXT, periodo_ate TEXT, status TEXT DEFAULT 'pendente', total_itens INTEGER DEFAULT 0, total_conciliados INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), conta_id INTEGER);

CREATE TABLE contas_bancarias (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT DEFAULT 'corrente', banco TEXT, agencia TEXT, conta TEXT, saldo_inicial REAL DEFAULT 0, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE contas_pagar (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, descricao TEXT NOT NULL, fornecedor TEXT, valor REAL NOT NULL DEFAULT 0, vencimento TEXT NOT NULL, pagamento TEXT, classificacao TEXT, categoria TEXT, status TEXT DEFAULT 'aberta', recorrente INTEGER DEFAULT 0, comprovante_url TEXT, created_at TEXT DEFAULT (datetime('now')), categoria_id INTEGER, parcela_atual INTEGER DEFAULT 1, total_parcelas INTEGER DEFAULT 1, frequencia TEXT, competencia TEXT, conta_id INTEGER, forma_pagamento TEXT, fornecedor_id INTEGER, observacoes TEXT);

CREATE TABLE crc_cartoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, fila TEXT NOT NULL, chave TEXT NOT NULL, paciente_id INTEGER, paciente_nome TEXT, etapa TEXT NOT NULL, retornar_em TEXT, atualizado_em TEXT DEFAULT (datetime('now')), UNIQUE(clinica_id, fila, chave));

CREATE TABLE crc_filas (clinica_id INTEGER NOT NULL, fila TEXT NOT NULL, ativo INTEGER DEFAULT 1, PRIMARY KEY(clinica_id, fila));

CREATE TABLE crc_interacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, fila TEXT NOT NULL, chave TEXT, forma TEXT, etapa TEXT, detalhes TEXT, retornar_em TEXT, usuario_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE crm_lead_interacoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, lead_id INTEGER NOT NULL, tipo TEXT, texto TEXT, criado_por_nome TEXT, criado_em TEXT);

CREATE TABLE crm_leads (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, telefone TEXT, email TEXT, origem TEXT, campanha TEXT, interesse TEXT, valor_estimado REAL DEFAULT 0, observacoes TEXT, etapa TEXT DEFAULT 'novo', perdido_motivo TEXT, paciente_id INTEGER, arquivado INTEGER DEFAULT 0, criado_por_nome TEXT, criado_em TEXT, atualizado_em TEXT);

CREATE TABLE documento_modelos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL, conteudo TEXT NOT NULL, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE documentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, tipo TEXT, nome TEXT, descricao TEXT, url TEXT, created_at TEXT DEFAULT (datetime('now')), pasta TEXT, marcadores TEXT);

CREATE TABLE documentos_emitidos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, modelo_id INTEGER, titulo TEXT NOT NULL, tipo TEXT, conteudo TEXT NOT NULL, profissional_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), codigo_validacao TEXT);

CREATE TABLE envios (id INTEGER PRIMARY KEY AUTOINCREMENT, campanha_id INTEGER, paciente_id INTEGER, canal TEXT NOT NULL, destinatario TEXT, mensagem_final TEXT, status TEXT DEFAULT 'pendente', erro_msg TEXT, enviado_em TEXT, created_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER);

CREATE TABLE especialidades (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, ativo INTEGER DEFAULT 1);

CREATE TABLE estoque_movimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, produto_id INTEGER NOT NULL, tipo TEXT NOT NULL, quantidade REAL NOT NULL, saldo REAL, custo_unitario REAL, motivo TEXT, lote TEXT, validade TEXT, paciente_id INTEGER, profissional_id INTEGER, conta_pagar_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), orcamento_item_id INTEGER);

CREATE TABLE estoque_produtos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, categoria TEXT, unidade TEXT DEFAULT 'UN', codigo TEXT, quantidade REAL DEFAULT 0, minimo REAL DEFAULT 0, custo_medio REAL DEFAULT 0, fornecedor_id INTEGER, localizacao TEXT, validade TEXT, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')), em_uso REAL DEFAULT 0);

CREATE TABLE ficha_esp_visitas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, ficha_id INTEGER NOT NULL, data TEXT NOT NULL, descricao TEXT, profissional_id INTEGER, usuario_id INTEGER, usuario_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE fichas_especialidade (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, status TEXT DEFAULT 'avaliacao', profissional_id INTEGER, data_inicio TEXT, dados_json TEXT, criado_por_id INTEGER, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT);

CREATE TABLE financeiro (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clinicorp_id TEXT UNIQUE,
        paciente_id INTEGER,
        tratamento_id INTEGER,
        tipo TEXT NOT NULL,
        descricao TEXT,
        valor REAL NOT NULL,
        data_vencimento TEXT,
        data_pagamento TEXT,
        forma_pagamento TEXT,
        status TEXT DEFAULT 'pendente',
        criado_em TEXT DEFAULT (datetime('now')),
        atualizado_em TEXT DEFAULT (datetime('now')),
        sincronizado_em TEXT, clinica_id INTEGER,
        FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
        FOREIGN KEY (tratamento_id) REFERENCES tratamentos(id)
    );

CREATE TABLE followup_consultas (clinica_id INTEGER NOT NULL, clinicorp_paciente_id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(clinica_id, clinicorp_paciente_id));

CREATE TABLE followup_mensagens (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, followup_id INTEGER NOT NULL, direcao TEXT NOT NULL, autor TEXT NOT NULL, etapa INTEGER, texto TEXT, wa_message_id TEXT, status TEXT, erro TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')));

CREATE TABLE fornecedores (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, documento TEXT, telefone TEXT, email TEXT, observacoes TEXT, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE fotos_pastas (clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, nome TEXT NOT NULL, PRIMARY KEY(clinica_id, paciente_id, nome));

CREATE TABLE indicacoes_status (clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, recompensa TEXT, recompensa_em TEXT, arquivado INTEGER DEFAULT 0, PRIMARY KEY(clinica_id, paciente_id));

CREATE TABLE lancamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, data TEXT NOT NULL, hora TEXT, tipo TEXT NOT NULL, forma_pagamento TEXT, descricao TEXT, paciente_id INTEGER, paciente_nome TEXT, valor REAL NOT NULL DEFAULT 0, classificacao TEXT, categoria TEXT, status TEXT DEFAULT 'realizado', comprovante_url TEXT, profissional_id INTEGER, created_at TEXT DEFAULT (datetime('now')), orcamento_id INTEGER, parcela_orcamento_id INTEGER, conta_pagar_id INTEGER, conta_id INTEGER, categoria_id INTEGER, criado_por_nome TEXT);

CREATE TABLE leads (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT, email TEXT, whatsapp TEXT, clinica TEXT, mensagem TEXT, ip TEXT, origem TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE lista_espera (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, preferencia TEXT, observacao TEXT, status TEXT DEFAULT 'aguardando', criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE lixeira (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tipo TEXT NOT NULL, tabela TEXT NOT NULL, registro_id INTEGER NOT NULL, descricao TEXT, dados_json TEXT NOT NULL, filhos_json TEXT, excluido_por INTEGER, excluido_por_nome TEXT, excluido_em TEXT DEFAULT (datetime('now')), restaurado_em TEXT);

CREATE TABLE marcadores (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, cor TEXT, ativo INTEGER DEFAULT 1);

CREATE TABLE medicamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, apresentacao TEXT, quantidade TEXT, posologia TEXT, uso TEXT DEFAULT 'interno', ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE metas_config (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, tipo TEXT NOT NULL, valor REAL NOT NULL, data_inicio TEXT NOT NULL, data_fim TEXT NOT NULL, analise TEXT DEFAULT 'clinica', created_at TEXT DEFAULT (datetime('now')), referencia_id INTEGER, referencia_nome TEXT);

CREATE TABLE notas_externas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, origem TEXT, origem_id INTEGER, paciente_id INTEGER, data_pagamento TEXT, numero TEXT, chave_acesso TEXT, observacoes TEXT, forma_pagamento TEXT, valor REAL, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')));

CREATE TABLE notif_visto (clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, visto_em TEXT, PRIMARY KEY(clinica_id, usuario_id));

CREATE TABLE odontograma (id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER REFERENCES pacientes(id), dente INTEGER NOT NULL, status TEXT DEFAULT 'saudavel', cor TEXT, observacao TEXT, updated_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER);

CREATE TABLE oportunidades (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, criado_em TEXT DEFAULT (datetime('now','-4 hours')));

CREATE TABLE orcamento_followups (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, orcamento_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, telefone TEXT, fone_chave TEXT, valor REAL DEFAULT 0, categoria TEXT, base_data TEXT NOT NULL, etapa INTEGER DEFAULT 0, status TEXT DEFAULT 'ativo', regua_ativa INTEGER DEFAULT 1, ia_ativa INTEGER DEFAULT 1, teste INTEGER DEFAULT 0, objecao TEXT, motivo_perda TEXT, resumo_equipe TEXT, ultimo_envio TEXT, ultima_resposta TEXT, transferido_em TEXT, convertido_em TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')), atualizado_em TEXT DEFAULT (datetime('now','-4 hours')), pagamento_link TEXT, pagamento_info TEXT, UNIQUE(clinica_id, orcamento_id));

CREATE TABLE orcamento_itens (id INTEGER PRIMARY KEY AUTOINCREMENT, orcamento_id INTEGER REFERENCES orcamentos(id), procedimento_codigo TEXT, procedimento_nome TEXT, dente TEXT, regiao TEXT, profissional_id INTEGER, profissional_nome TEXT, valor_unitario REAL DEFAULT 0, valor_plano REAL DEFAULT 0, quantidade INTEGER DEFAULT 1, executado INTEGER DEFAULT 0, data_execucao TEXT, created_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER, faces TEXT, guia TEXT, convenio_status TEXT, convenio_recebido_em TEXT, convenio_valor_recebido REAL, convenio_obs TEXT, autorizacao TEXT, autorizacao_em TEXT, autorizacao_por TEXT, autorizacao_obs TEXT, retorno_meses INTEGER, data_retorno TEXT, acao_indicada TEXT, obs_execucao TEXT, prox_consulta TEXT, excluido INTEGER DEFAULT 0, excluido_em TEXT, ordem INTEGER);

CREATE TABLE orcamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, profissional_id INTEGER, profissional_nome TEXT, data_criacao TEXT DEFAULT (datetime('now')), observacoes TEXT, tabela_preco TEXT DEFAULT 'PARTICULAR', status TEXT DEFAULT 'aberto', aprovado_por TEXT, data_aprovacao TEXT, motivo_reprovacao TEXT, forma_pagamento TEXT, tipo_pagamento TEXT DEFAULT 'valor_total', parcelas INTEGER DEFAULT 1, desconto REAL DEFAULT 0, valor_total REAL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), entrada_valor REAL DEFAULT 0, entrada_forma TEXT, dia_vencimento INTEGER DEFAULT 10, titulo TEXT, validade TEXT, clinicorp_id TEXT, clinicorp_alterado TEXT, voucher_codigo TEXT, voucher_nome TEXT, oportunidade_id INTEGER);

CREATE TABLE paciente_creditos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, tipo TEXT NOT NULL, valor REAL NOT NULL, descricao TEXT, forma TEXT, data TEXT, ref TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE paciente_notas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, texto TEXT NOT NULL, autor_id INTEGER, autor_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE paciente_planos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, valor REAL NOT NULL, intervalo_meses INTEGER NOT NULL, duracao_meses INTEGER, liberar_a_cada INTEGER DEFAULT 1, data_inicio TEXT NOT NULL, status TEXT DEFAULT 'ativo', cancelado_em TEXT, motivo_cancelamento TEXT, observacoes TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT, pessoas INTEGER DEFAULT 1, incluir_titular INTEGER DEFAULT 1, valor_taxa REAL, forma_pagamento TEXT DEFAULT 'aberto', vendedor_id INTEGER, profissional_id INTEGER, liberacao TEXT);

CREATE TABLE pacientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clinicorp_id TEXT UNIQUE,
        nome TEXT NOT NULL,
        cpf TEXT,
        telefone TEXT,
        email TEXT,
        data_nascimento TEXT,
        genero TEXT,
        endereco TEXT,
        cidade TEXT,
        estado TEXT,
        cep TEXT,
        convenio TEXT,
        observacoes TEXT,
        ativo INTEGER DEFAULT 1,
        criado_em TEXT DEFAULT (datetime('now')),
        atualizado_em TEXT DEFAULT (datetime('now')),
        sincronizado_em TEXT
    , como_conheceu TEXT, whatsapp TEXT, sexo TEXT, estado_civil TEXT, bairro TEXT, alerta_medico TEXT, numero_convenio TEXT, rg TEXT, clinica_id INTEGER, foto_url TEXT, apelido TEXT, fone_fixo TEXT, profissao TEXT, local_trabalho TEXT, pai TEXT, mae TEXT, responsavel_nome TEXT, responsavel_cpf TEXT, indicado_por_id INTEGER, indicado_por_nome TEXT, sem_email INTEGER DEFAULT 0, inativado_em TEXT, numero TEXT, complemento TEXT, uf TEXT, aceita_marketing INTEGER DEFAULT 1, canal_preferido TEXT);

CREATE TABLE pagamentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinicorp_id TEXT UNIQUE, paciente_id INTEGER, paciente_nome TEXT, valor REAL, forma_pagamento TEXT, tipo TEXT, bandeira TEXT, parcelas INTEGER, data_pagamento TEXT, data_vencimento TEXT, data_recebimento TEXT, data_checkout TEXT, confirmado INTEGER DEFAULT 0, cancelado INTEGER DEFAULT 0, descricao TEXT, treatment_id TEXT, criado_em TEXT, atualizado_em TEXT, titular TEXT, titular_cpf TEXT, pagador_email TEXT, data_confirmacao TEXT, tipo_pessoa TEXT, clinica_id INTEGER);

CREATE TABLE parcelas_orcamento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, orcamento_id INTEGER, paciente_id INTEGER, numero_parcela INTEGER NOT NULL, total_parcelas INTEGER NOT NULL, valor REAL NOT NULL, data_vencimento TEXT NOT NULL, data_pagamento TEXT, forma_pagamento TEXT, status TEXT DEFAULT 'pendente', tipo TEXT DEFAULT 'parcela', cobranca_id INTEGER, asaas_id TEXT, observacoes TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), conta_id INTEGER, valor_pago REAL, acrescimo REAL, desconto_baixa REAL);

CREATE TABLE permissoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, perfil TEXT NOT NULL, recurso TEXT NOT NULL, permitido INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE permissoes_usuario (clinica_id INTEGER NOT NULL, usuario_id INTEGER NOT NULL, recurso TEXT NOT NULL, permitido INTEGER NOT NULL, PRIMARY KEY(usuario_id, recurso));

CREATE TABLE plano_dependentes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, incluido_em TEXT);

CREATE TABLE plano_faixas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, a_partir_de INTEGER NOT NULL, valor REAL NOT NULL);

CREATE TABLE plano_parcelas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, numero INTEGER NOT NULL, vencimento TEXT NOT NULL, valor REAL NOT NULL, status TEXT DEFAULT 'pendente', data_pagamento TEXT, forma_pagamento TEXT, conta_id INTEGER, valor_pago REAL, acrescimo REAL DEFAULT 0, desconto_baixa REAL DEFAULT 0, baixado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE plano_procedimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, plano_id INTEGER NOT NULL, procedimento_nome TEXT NOT NULL);

CREATE TABLE plano_usos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_plano_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, procedimento_nome TEXT NOT NULL, data TEXT NOT NULL, observacoes TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE planos_recorrentes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, observacoes TEXT, tabela_preco TEXT, periodicidade TEXT DEFAULT 'mensal', intervalo_meses INTEGER DEFAULT 1, valor REAL NOT NULL, duracao_meses INTEGER, liberar_a_cada INTEGER DEFAULT 1, alerta_retorno INTEGER DEFAULT 1, ativo INTEGER DEFAULT 1, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT, tipo TEXT DEFAULT 'recorrente', modo_cobranca TEXT DEFAULT 'mensal', taxa_adesao INTEGER DEFAULT 0, valor_taxa REAL, juros_atraso INTEGER DEFAULT 0, liberacao TEXT);

CREATE TABLE precos_tabelas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'particular', ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')), exige_autorizacao INTEGER DEFAULT 1);

CREATE TABLE procedimento_insumos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tabela_preco_id INTEGER NOT NULL, produto_id INTEGER NOT NULL, quantidade REAL NOT NULL DEFAULT 1);

CREATE TABLE procedimentos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinicorp_id TEXT UNIQUE, tabela_preco TEXT, codigo TEXT, descricao TEXT NOT NULL, valor REAL DEFAULT 0, ativo INTEGER DEFAULT 1, criado_em TEXT, atualizado_em TEXT, clinica_id INTEGER);

CREATE TABLE profissionais (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clinicorp_id TEXT UNIQUE,
        nome TEXT NOT NULL,
        cro TEXT,
        especialidade TEXT,
        telefone TEXT,
        email TEXT,
        ativo INTEGER DEFAULT 1,
        criado_em TEXT DEFAULT (datetime('now')),
        atualizado_em TEXT DEFAULT (datetime('now'))
    , cpf TEXT, clinica_id INTEGER, rg TEXT, sexo TEXT, estado_civil TEXT, data_nascimento TEXT, endereco TEXT, numero TEXT, bairro TEXT, cidade TEXT, uf TEXT, cep TEXT, complemento TEXT, cro_uf TEXT, cor_agenda TEXT, whatsapp TEXT);

CREATE TABLE profissional_horarios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, profissional_id INTEGER NOT NULL, dia_semana INTEGER NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL);

CREATE TABLE prontuario_evolucoes (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER NOT NULL, profissional_id INTEGER, data TEXT NOT NULL, dente TEXT, texto TEXT NOT NULL, proxima_consulta TEXT, autor_id INTEGER, autor_nome TEXT, criado_em TEXT DEFAULT (datetime('now')), editado_em TEXT, audio TEXT);

CREATE TABLE proteticos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, paciente_id INTEGER, paciente_nome TEXT, profissional_id INTEGER, profissional_nome TEXT, servico TEXT NOT NULL, dentes TEXT, cor TEXT, laboratorio_id INTEGER, laboratorio_nome TEXT, etapa TEXT DEFAULT 'pre_envio', data_envio TEXT, data_prevista TEXT, data_retorno TEXT, data_instalacao TEXT, valor REAL DEFAULT 0, observacoes TEXT, conta_pagar_id INTEGER, arquivado INTEGER DEFAULT 0, criado_em TEXT DEFAULT (datetime('now')), atualizado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE publico_tentativas (id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT, chave TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE recebiveis (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tipo TEXT NOT NULL, cartao_tipo TEXT, origem TEXT, origem_id INTEGER, paciente_id INTEGER, paciente_nome TEXT, titular TEXT, cpf TEXT, banco TEXT, agencia TEXT, numero TEXT, bandeira TEXT, ultimos4 TEXT, autorizacao TEXT, parcela INTEGER DEFAULT 1, total_parcelas INTEGER DEFAULT 1, data_venda TEXT, vencimento TEXT, recebido_em TEXT, valor REAL NOT NULL DEFAULT 0, taxa REAL DEFAULT 0, valor_final REAL DEFAULT 0, status TEXT DEFAULT 'pendente', conta_id INTEGER, lancamento_id INTEGER, observacoes TEXT, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE receita_saude_export (clinica_id INTEGER NOT NULL, mov_id TEXT NOT NULL, exportado_em TEXT, exportado_por TEXT, PRIMARY KEY(clinica_id, mov_id));

CREATE TABLE receitas_saude (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, paciente_id INTEGER, profissional_id INTEGER, orcamento_id INTEGER, valor REAL NOT NULL, data_emissao TEXT, numero_recibo TEXT, cpf_paciente TEXT, nome_paciente TEXT, cpf_profissional TEXT, nome_profissional TEXT, cro_profissional TEXT, descricao_servico TEXT, status TEXT DEFAULT 'rascunho', created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE regua_envios (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, regra_id INTEGER NOT NULL, parcela_id INTEGER NOT NULL, canal TEXT, destino TEXT, status TEXT, erro TEXT, enviado_em TEXT DEFAULT (datetime('now')), UNIQUE(regra_id, parcela_id));

CREATE TABLE regua_regras (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, dias INTEGER NOT NULL, canal TEXT NOT NULL, mensagem TEXT NOT NULL, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE saques (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER, valor REAL NOT NULL, taxa REAL DEFAULT 0, valor_liquido REAL, status TEXT DEFAULT 'pendente', banco_dados TEXT, created_at TEXT DEFAULT (datetime('now')), processado_em TEXT);

CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, aplicada_em TEXT DEFAULT (datetime('now')));

CREATE TABLE sessoes (id INTEGER PRIMARY KEY AUTOINCREMENT, usuario_id INTEGER, token TEXT UNIQUE NOT NULL, criado_em TEXT DEFAULT (datetime('now')), expira_em TEXT);

CREATE TABLE sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tabela TEXT NOT NULL,
        operacao TEXT NOT NULL,
        registros_processados INTEGER DEFAULT 0,
        registros_erros INTEGER DEFAULT 0,
        detalhes TEXT,
        iniciado_em TEXT DEFAULT (datetime('now')),
        finalizado_em TEXT
    );

CREATE TABLE tabela_precos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER DEFAULT 1, tabela TEXT NOT NULL, procedimento TEXT NOT NULL, especialidade TEXT, sessoes INTEGER DEFAULT 1, valor REAL DEFAULT 0, comissao REAL DEFAULT 0, codigo_interno TEXT, ativo INTEGER DEFAULT 1, retorno_meses INTEGER, acao_indicada TEXT);

CREATE TABLE tarefas (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, titulo TEXT NOT NULL, descricao TEXT, responsavel_id INTEGER, responsavel_nome TEXT, prazo TEXT, prioridade TEXT DEFAULT 'normal', checklist_json TEXT, paciente_id INTEGER, status TEXT DEFAULT 'aberta', criado_por_id INTEGER, criado_por_nome TEXT, criado_em TEXT, concluida_em TEXT, concluida_por_nome TEXT);

CREATE TABLE taxas_config (clinica_id INTEGER PRIMARY KEY, multa_percent REAL DEFAULT 0, juros_mes_percent REAL DEFAULT 0, desconto_percent REAL DEFAULT 0, desconto_dias INTEGER DEFAULT 0);

CREATE TABLE taxas_pagamento (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, forma TEXT NOT NULL, parcelas_de INTEGER DEFAULT 1, parcelas_ate INTEGER DEFAULT 1, percentual REAL DEFAULT 0, fixo REAL DEFAULT 0, prazo_dias INTEGER DEFAULT 30);

CREATE TABLE templates_marketing (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, tipo TEXT NOT NULL, nome TEXT NOT NULL, assunto TEXT, conteudo TEXT, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')));

CREATE TABLE templates_mensagem (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, tipo TEXT NOT NULL, assunto TEXT, corpo TEXT NOT NULL, ativo INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), clinica_id INTEGER);

CREATE TABLE tratamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        clinicorp_id TEXT UNIQUE,
        paciente_id INTEGER,
        profissional_id INTEGER,
        descricao TEXT,
        procedimentos TEXT,
        valor_total REAL,
        valor_pago REAL DEFAULT 0,
        status TEXT DEFAULT 'pendente',
        data_inicio TEXT,
        data_previsao TEXT,
        criado_em TEXT DEFAULT (datetime('now')),
        atualizado_em TEXT DEFAULT (datetime('now')),
        sincronizado_em TEXT,
        FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
        FOREIGN KEY (profissional_id) REFERENCES profissionais(id)
    );

CREATE TABLE usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, email TEXT UNIQUE NOT NULL, senha_hash TEXT, perfil TEXT DEFAULT 'recepcionista', ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now')), ultimo_login TEXT, deve_redefinir INTEGER DEFAULT 0, clinica_id INTEGER, token_ativacao TEXT, ativado INTEGER DEFAULT 0, token_ativacao_expira TEXT, token_reset TEXT, token_reset_expira TEXT, email_pessoal TEXT, token_redefinir TEXT, token_redefinir_expira TEXT, profissional_id INTEGER, telefone TEXT, codigo_2fa TEXT, codigo_2fa_expira TEXT, codigo_2fa_tentativas INTEGER DEFAULT 0, desafio_2fa TEXT, token_voz TEXT);

CREATE TABLE voucher_codigos (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, voucher_id INTEGER NOT NULL, codigo TEXT NOT NULL, validade TEXT, status TEXT DEFAULT 'disponivel', exige_pagamento INTEGER DEFAULT 0, comprador_paciente_id INTEGER, comprador_nome TEXT, valor_venda REAL, pago INTEGER DEFAULT 0, venda_em TEXT, usado_em TEXT, usado_orcamento_id INTEGER, usado_por_nome TEXT, criado_por_nome TEXT, criado_em TEXT DEFAULT (datetime('now','-4 hours')));

CREATE TABLE vouchers (id INTEGER PRIMARY KEY AUTOINCREMENT, clinica_id INTEGER NOT NULL, nome TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'desconto', desconto_tipo TEXT DEFAULT 'percent', desconto_percent REAL DEFAULT 0, desconto_valor REAL DEFAULT 0, valor REAL DEFAULT 0, procedimentos TEXT, validade_dias INTEGER, reutilizavel INTEGER DEFAULT 0, limite_codigos INTEGER, exige_pagamento INTEGER DEFAULT 0, preco_venda REAL DEFAULT 0, ativo INTEGER DEFAULT 1, criado_em TEXT DEFAULT (datetime('now','-4 hours')));

CREATE INDEX idx_agenda_bloqueios_data ON agenda_bloqueios(clinica_id, data);

CREATE INDEX idx_agendamentos_clinica ON agendamentos(clinica_id);

CREATE INDEX idx_agendamentos_data ON agendamentos(data_hora);

CREATE INDEX idx_agendamentos_paciente ON agendamentos(paciente_id);

CREATE INDEX idx_agendamentos_profissional ON agendamentos(profissional_id);

CREATE INDEX idx_agendamentos_status ON agendamentos(status);

CREATE INDEX idx_alertas_retorno ON alertas_retorno(clinica_id, status, data_retorno);

CREATE INDEX idx_anamnese_links ON anamnese_links(clinica_id, paciente_id);

CREATE INDEX idx_anexos ON anexos(clinica_id, entidade, ref_id);

CREATE UNIQUE INDEX idx_ao_links_pac ON agenda_online_links(clinica_id, paciente_id);

CREATE INDEX idx_assinaturas_pac ON assinaturas(clinica_id, paciente_id);

CREATE INDEX idx_assinaturas_ref ON assinaturas(clinica_id, tipo, ref_id);

CREATE INDEX idx_auditoria ON auditoria(clinica_id, criado_em);

CREATE INDEX idx_auditoria_op ON auditoria(clinica_id, operacao, criado_em);

CREATE INDEX idx_cadeiras_clinica ON cadeiras(clinica_id, ativo);

CREATE INDEX idx_caixa_sessoes ON caixa_sessoes(clinica_id, status);

CREATE INDEX idx_chat_conversa ON chat_mensagens(clinica_id, de_id, para_id);

CREATE INDEX idx_chat_para ON chat_mensagens(clinica_id, para_id, lida_em);

CREATE UNIQUE INDEX idx_clinicas_agenda_online_token ON clinicas(agenda_online_token);

CREATE INDEX idx_cobrancas_clinica ON cobrancas(clinica_id);

CREATE INDEX idx_cobrancas_paciente ON cobrancas(paciente_id);

CREATE INDEX idx_com_config_prof ON comissoes_config(profissional_id);

CREATE UNIQUE INDEX idx_com_esp ON comissoes_especialidade(clinica_id, config_id, especialidade);

CREATE INDEX idx_com_lanc_clinica ON comissoes_lancamentos(clinica_id);

CREATE INDEX idx_com_lanc_orc ON comissoes_lancamentos(orcamento_id);

CREATE INDEX idx_com_lanc_parcela ON comissoes_lancamentos(clinica_id, parcela_id);

CREATE INDEX idx_com_lanc_prof ON comissoes_lancamentos(profissional_id);

CREATE INDEX idx_comissoes_procedimento ON comissoes_procedimento(clinica_id, profissional_id);

CREATE INDEX idx_conc_clinica ON conciliacoes(clinica_id);

CREATE INDEX idx_conc_itens_conc ON conciliacao_itens(conciliacao_id);

CREATE INDEX idx_contas_pagar_venc ON contas_pagar(clinica_id, vencimento);

CREATE INDEX idx_crc_interacoes_pac ON crc_interacoes(clinica_id, paciente_id);

CREATE INDEX idx_crm_lead_interacoes ON crm_lead_interacoes(clinica_id, lead_id);

CREATE INDEX idx_crm_leads ON crm_leads(clinica_id, etapa);

CREATE UNIQUE INDEX idx_doc_codigo ON documentos_emitidos(codigo_validacao);

CREATE INDEX idx_documentos_emitidos ON documentos_emitidos(clinica_id, paciente_id);

CREATE INDEX idx_estoque_mov ON estoque_movimentos(clinica_id, produto_id);

CREATE INDEX idx_estoque_mov_item ON estoque_movimentos(clinica_id, orcamento_item_id);

CREATE INDEX idx_evolucoes ON prontuario_evolucoes(clinica_id, paciente_id, data);

CREATE INDEX idx_ficha_esp_visitas ON ficha_esp_visitas(clinica_id, ficha_id, data);

CREATE INDEX idx_fichas_esp_pac ON fichas_especialidade(clinica_id, paciente_id);

CREATE INDEX idx_fichas_esp_tipo ON fichas_especialidade(clinica_id, tipo, status);

CREATE INDEX idx_financeiro_clinica ON financeiro(clinica_id);

CREATE INDEX idx_financeiro_paciente ON financeiro(paciente_id);

CREATE INDEX idx_financeiro_status ON financeiro(status);

CREATE INDEX idx_financeiro_vencimento ON financeiro(data_vencimento);

CREATE INDEX idx_followup_msgs ON followup_mensagens(clinica_id, followup_id, id);

CREATE UNIQUE INDEX idx_followup_msgs_entrada ON followup_mensagens(wa_message_id) WHERE direcao='entrada' AND wa_message_id IS NOT NULL;

CREATE INDEX idx_followup_msgs_wa ON followup_mensagens(wa_message_id);

CREATE INDEX idx_followups_fone ON orcamento_followups(clinica_id, fone_chave);

CREATE INDEX idx_followups_status ON orcamento_followups(clinica_id, status);

CREATE INDEX idx_lancamentos_data ON lancamentos(clinica_id, data);

CREATE INDEX idx_lixeira_clinica ON lixeira(clinica_id, restaurado_em, excluido_em);

CREATE INDEX idx_notas_externas ON notas_externas(clinica_id, data_pagamento);

CREATE INDEX idx_oi_retorno ON orcamento_itens(clinica_id, data_retorno);

CREATE INDEX idx_orc_oportunidade ON orcamentos(clinica_id, oportunidade_id);

CREATE INDEX idx_orcamentos_clinicorp ON orcamentos(clinica_id, clinicorp_id);

CREATE INDEX idx_paciente_creditos ON paciente_creditos(clinica_id, paciente_id);

CREATE INDEX idx_paciente_notas ON paciente_notas(clinica_id, paciente_id);

CREATE INDEX idx_paciente_planos ON paciente_planos(clinica_id, paciente_id);

CREATE INDEX idx_paciente_planos_plano ON paciente_planos(clinica_id, plano_id);

CREATE INDEX idx_pacientes_clinica ON pacientes(clinica_id);

CREATE INDEX idx_pacientes_clinicorp ON pacientes(clinicorp_id);

CREATE INDEX idx_pacientes_cpf ON pacientes(cpf);

CREATE INDEX idx_pacientes_nome ON pacientes(nome);

CREATE INDEX idx_pagamentos_clinica ON pagamentos(clinica_id);

CREATE INDEX idx_parc_clinica ON parcelas_orcamento(clinica_id);

CREATE INDEX idx_parc_orc ON parcelas_orcamento(orcamento_id);

CREATE INDEX idx_parc_pac ON parcelas_orcamento(paciente_id);

CREATE INDEX idx_parc_status ON parcelas_orcamento(status);

CREATE INDEX idx_parc_venc ON parcelas_orcamento(data_vencimento);

CREATE UNIQUE INDEX idx_perm_perfil_recurso ON permissoes(clinica_id, perfil, recurso);

CREATE UNIQUE INDEX idx_plano_dep ON plano_dependentes(clinica_id, paciente_plano_id, paciente_id);

CREATE INDEX idx_plano_dep_pac ON plano_dependentes(clinica_id, paciente_id);

CREATE INDEX idx_plano_faixas ON plano_faixas(clinica_id, plano_id);

CREATE UNIQUE INDEX idx_plano_parcelas_num ON plano_parcelas(clinica_id, paciente_plano_id, numero);

CREATE INDEX idx_plano_parcelas_pag ON plano_parcelas(clinica_id, data_pagamento);

CREATE INDEX idx_plano_parcelas_venc ON plano_parcelas(clinica_id, status, vencimento);

CREATE INDEX idx_plano_proc ON plano_procedimentos(clinica_id, plano_id);

CREATE INDEX idx_plano_usos ON plano_usos(clinica_id, paciente_plano_id);

CREATE INDEX idx_planos_rec_clinica ON planos_recorrentes(clinica_id, ativo);

CREATE INDEX idx_proc_insumos ON procedimento_insumos(clinica_id, tabela_preco_id);

CREATE INDEX idx_procedimentos_clinica ON procedimentos(clinica_id);

CREATE INDEX idx_profissionais_clinica ON profissionais(clinica_id);

CREATE INDEX idx_proteticos ON proteticos(clinica_id, etapa);

CREATE INDEX idx_publico_tent ON publico_tentativas(ip, chave, criado_em);

CREATE INDEX idx_rec_saude_clinica ON receitas_saude(clinica_id);

CREATE INDEX idx_recebiveis ON recebiveis(clinica_id, tipo, vencimento);

CREATE INDEX idx_saques_clinica ON saques(clinica_id);

CREATE INDEX idx_tarefas ON tarefas(clinica_id, status, responsavel_id);

CREATE INDEX idx_tratamentos_paciente ON tratamentos(paciente_id);

CREATE INDEX idx_usuarios_clinica ON usuarios(clinica_id);

CREATE UNIQUE INDEX idx_voucher_cod ON voucher_codigos(clinica_id, codigo);
