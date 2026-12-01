// scripts/dev/criar-banco.js — cria um banco SQLite local de teste com a estrutura
// de produção (klinik_schema.sql), marca as migrations como aplicadas e cria uma
// clínica e um administrador fictícios. Nunca toca no banco real.
//
// Uso: node scripts/dev/criar-banco.js /caminho/dev.db
var fs = require('fs'), path = require('path'), bcrypt = require('bcryptjs')
var createClient = require('@libsql/client').createClient
var RAIZ = path.join(__dirname, '..', '..')
var arq = process.argv[2]
if (!arq) { console.error('Informe o caminho do arquivo .db'); process.exit(1) }

async function main() {
    try { fs.unlinkSync(arq) } catch (e) {}
    var c = createClient({ url: 'file:' + arq })
    var partes = fs.readFileSync(path.join(RAIZ, 'klinik_schema.sql'), 'utf8').replace(/^--.*$/gm, '').split(/;\s*\n/).map(function (s) { return s.trim() }).filter(Boolean)
    for (var i = 0; i < partes.length; i++) await c.execute(partes[i])
    // As migrations até 040 já estão na estrutura copiada; as seguintes rodam sozinhas no primeiro acesso
    var migs = require(path.join(RAIZ, 'lib/migrations.js')).MIGRATIONS
    for (var m = 0; m < migs.length; m++) if (migs[m].id < '2026-12-01') await c.execute({ sql: "INSERT OR IGNORE INTO schema_migrations(id) VALUES(?)", args: [migs[m].id] })
    var fim = new Date(Date.now() + 365 * 864e5).toISOString()
    var cl = await c.execute({ sql: "INSERT INTO clinicas(nome,plano,plano_inicio,plano_fim,status_pagamento) VALUES(?,?,?,?,?)", args: ['Clínica Teste', 'trial', new Date().toISOString(), fim, 'ativo'] })
    await c.execute({ sql: "INSERT INTO usuarios(clinica_id,nome,email,senha_hash,perfil,ativo,deve_redefinir) VALUES(?,?,?,?,?,1,0)", args: [Number(cl.lastInsertRowid), 'Admin Teste', 'admin@teste.local', bcrypt.hashSync('Teste@12345', 10), 'admin'] })
    console.log('Banco criado em ' + arq + ' — login admin@teste.local / Teste@12345 (dados fictícios)')
}
main().catch(function (e) { console.error(e); process.exit(1) })
