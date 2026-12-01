# Testar o Klinov localmente (sem tocar em produção)

Tudo aqui usa um banco SQLite local com a **estrutura** de produção e **dados fictícios**.

```bash
npm install
node scripts/dev/criar-banco.js /tmp/klinov-dev.db
TURSO_DATABASE_URL=file:/tmp/klinov-dev.db TURSO_AUTH_TOKEN=local node scripts/dev/servidor-local.js "$PWD" 3000
```

Abra http://localhost:3000/app e entre com `admin@teste.local` / `Teste@12345`.

- `servidor-local.js` imita a Vercel (arquivos de `public/` + funções de `api/`) e grava em
  `sqlerr.log`, na pasta do script, todo erro de SQL — inclusive os que o código engole.
- `varrer-telas.js` abre cada módulo com o Playwright e lista erros de console, de rede e de API.
- `clicar-tudo.js <nome> '#/rota' [aba]` clica em cada botão de uma tela e registra o que quebra.
  Os dois leem o token de sessão de um arquivo `token` na mesma pasta (o valor de
  `localStorage.klinov_token` depois do login).
- `npm run conferir-sql` confere todo o SQL do código contra a estrutura do banco.
- `testar-formularios.js casos/loteN.js` abre cada formulário da lista, preenche todos os campos,
  envia e relata o que o servidor respondeu (e qualquer erro de SQL). Os lotes em `casos/` cobrem
  agenda, CRC, CRM, estoque, protético, metas, usuários, financeiro, configurações e prontuário.
