# Klinik Sistema — Guia de Design Frontend


## Antes de qualquer tarefa: fatos validados da Klinik

Leia o arquivo [KLINIK-FATOS.md](KLINIK-FATOS.md) (horário, **recesso de 21/12/2026 a 03/01/2027**, valores, regras de comunicação e privacidade). Ele resume as decisões já tomadas pelo Rafael em outras conversas; não pergunte de novo o que já está lá. Se tiver acesso ao Google Drive, a fonte da verdade é a central dos agentes (pasta "central dos agentes", arquivo `central-AAAA-MM-DD.md` mais recente, ignorando os "substituido-…"); em caso de diferença, vale a central.

## Stack
HTML estático + CSS inline + Vercel Serverless Node.js + Turso DB (libSQL).
Sem bundler, sem framework JS.

Arquivos principais em `public/`:
- `index.html` — landing page comercial (servida em `/`)
- `app.html` — sistema completo com login (servido em `/app` via rewrite)
- `politica-privacidade.html`, `termos-de-uso.html` — páginas legais

## Isolamento multi-tenant (obrigatório)

Todas as tabelas que contêm dados clínicos ou operacionais **devem** ter uma coluna `clinica_id INTEGER` e **toda query** (SELECT/UPDATE/DELETE) deve incluir `AND clinica_id=?` com o `clinica_id` vindo de `auth.clinica_id` (setado pelo `middleware.authenticateRequest`).

- Tabelas filhas (como `orcamento_itens`, `odontograma`, `conciliacao_itens`) também carregam `clinica_id` — não confie só no JOIN pelo pai. É defesa em profundidade contra vazamento entre tenants.
- Migrations de `clinica_id` são aplicadas em `api/data.js` no bloco `_tenantColsChecked` (ALTER TABLE + backfill a partir do pai). Ao adicionar nova tabela filha, **inclua ela nesse bloco**.
- Nunca faça `WHERE id=?` sem acompanhar de `AND clinica_id=?` se o `id` vier do body/query do request.

## Banco de Dados (Turso) — Backup 20/03/2026
Dados importados do Clinicorp e agora autônomos. O sistema opera 100% a partir do Turso.

| Tabela | Registros | Descrição |
|---|---|---|
| pacientes | 1.112 | Cadastro completo com nome, CPF, telefone, email, nascimento |
| agendamentos | 4.845 | Com profissional_id, paciente_nome, hora_fim, status |
| pagamentos | 1.104 | Formas, bandeiras, parcelas, treatment_id, titular, checkout |
| procedimentos | 688 | 5 tabelas de preço (PARTICULAR, PREVIDENT, etc.) |
| financeiro | 71 | Recibos com valor e data_pagamento |
| profissionais | 8 | Com CPF, email, telefone, CRO, especialidade |
| usuarios | 1 | Sistema de autenticação próprio |

**Antes de gravar qualquer mudança:** rode `npm run conferir` (sintaxe de todo o JavaScript, inclusive os `<script>` do `app.html`, e depois o SQL). Um erro de sintaxe num arquivo de `public/` derruba a tela inteira e só aparece no navegador.

**Sobre o SQL:** `npm run conferir-sql`. Ele monta um banco em memória com `klinik_schema.sql` (cópia da estrutura de produção, 01/12/2026) + `lib/migrations.js` e aponta tabela ou coluna inexistente. Coluna nova entra sempre por uma migration nova em `lib/migrations.js` — nunca por rota `-migrate` chamada à mão (foi assim que cadastro de profissional e emissão de recibo quebraram em produção).

**API Clinicorp desconectada.** Dados do Clinicorp servem apenas como base histórica.
Todas as novas operações (cadastros, agendamentos, financeiro) são feitas diretamente no Turso.

---

## Visual Klinov 2 (dez/2026) — vale para toda tela nova ou alterada

A pele do sistema está em `public/tema.css` (carregado por último) e o comportamento do menu e da tela Início em `public/tema.js`. Tela nova usa as variáveis abaixo, nunca cor fixa. O design system de referência é o artefato "Klinov" no Claude.

### Paleta (variáveis CSS)

```css
--brand:#034030;   /* verde-floresta da marca: menu lateral, títulos de marca */
--brand-2:#0B6B4F; /* verde de ação: links, foco, botão secundário (alias --green) */
--brand-3:#12805C; /* verde vivo: gráficos, barras de progresso, borda de foco */
--brand-soft:#E7F4EE; --brand-mint:#CDEBDD; /* fundos de estado positivo */
--cta:#CF4A0C;     /* laranja do botão principal (texto branco 4,5:1). alias --orange */
--cta-hover:#B93F00; --cta-soft:#FFF1E6;
--accent:#FF7A1A;  /* só detalhe: ponto do logo, item ativo do menu, linha "agora" */
--bg:#F4F6F5; --surface:#FFFFFF; --surface2:#F8FAF9;
--text:#0F1F1A; --text2:#3D4A45; --text3:#5F6B66;   /* text3 passa 4,5:1 sobre bg */
--border:#E3E8E6; --border2:#EEF2F0;
--blue:#2563EB; --red:#DC2626; --amber:#B45309; --purple:#7C3AED; --teal:#0F766E;
```

### Tipografia

**Inter** (arquivo próprio em `public/fonts/inter-var-latin.woff2`, sem Google Fonts).

| Uso | Tamanho | Peso |
|---|---|---|
| Título de página | 22px (`.gpage-title`) / 28px na saudação do Início | 650–700, `letter-spacing:-.02em` |
| Título de card | 15px | 650 |
| Corpo | 13.5–14px | 400 |
| Número de KPI | 30px | 700, `tabular-nums`, `letter-spacing:-.035em` |
| Rótulo / cabeçalho de tabela | 11–11.5px CAIXA ALTA | 600, `letter-spacing:.06em` |

### Forma

- Raios: `--r-md` 8px (botões, campos), `--r-lg` 12px (cards), `--r-xl` 16px (modais); selos de status em pílula (999px).
- Sombras: `--shadow` (cards), `--shadow2` (hover), `--shadow-lg` (modais e menus). Foco: `--ring`.
- Espaçamento em múltiplos de 4px; padding de card 18–20px; gap entre cards 16–18px; margem de página 28px.

### Estrutura

- Menu lateral verde fixo a partir de 1200px (ícone + nome, grupos Atendimento, Gestão, Clínica, Sistema); o botão ☰ deixa o menu compacto. Abaixo de 1200px vira gaveta. Item novo no menu: `<div class="sidebar-item" data-page="x" onclick="nav('x');toggleSidebar()">` com `<svg class="sb-ico">` + `<span>`.
- Barra superior branca. A cor escolhida pela clínica em Configurações › Tema vai para o menu lateral.
- Tela Pacientes = só o campo de busca (decisão do Rafael, 14/12/2026): nada de lista de pacientes ao abrir; os resultados aparecem quando a pessoa digita e Enter abre a ficha do primeiro.
- Painel do dono (Gestão › Painel do dono, `public/painel.js` + rota `painel-dono` em `lib/rotas/painel.js`, dez/2026) = os indicadores do dashboard executivo e do painel da Klinik calculados com os dados do próprio Klinov (abas Hoje, Visão geral, Financeiro, Comercial, Jornada do paciente, Agenda e faltas, Dentistas, Pacientes). Regra: todo número vem com o que é e o que fazer; todo alerta tem um botão para a tela certa. A aba Caixa Real só aparece para o usuário que importou o `caixa_real.json` (rota `caixa-real`, nem outro admin vê). Nunca grave dados do Caixa Real neste repositório (é público).
- Tela Início = resumo do dia (agenda de hoje, números do mês, sugestões do CRC, consultas por mês). Só lê rotas existentes.

### Regras

1. Botão principal sempre `--cta`; um por tela.
2. Status em pílula suave (fundo claro + texto escuro da mesma cor), nunca texto branco sobre cor clara.
3. Ícones SVG de traço (1.7–1.8px), nunca emoji na interface.
4. Gráficos Chart.js herdam fonte e paleta pelo plugin `klinovPaleta` de `tema.js`.
5. Transições 80–150ms com `ease`; nada acima de 300ms.
6. Sem gradiente azul-roxo, sem sombra pesada em card, sem tipografia heroica fora do Início e do login.
7. Texto com contraste mínimo de 4,5:1 (3:1 para texto ≥ 24px).

### Demonstração e prints

`node scripts/dev/criar-banco.js /tmp/klinov-dev.db && node scripts/dev/popular-demo.js /tmp/klinov-dev.db` monta a "Clínica Modelo" com dados inventados (6 profissionais, 240 pacientes, agenda, orçamentos, financeiro e CRM) para testar telas cheias e tirar prints de venda. Só funciona com arquivo local.
