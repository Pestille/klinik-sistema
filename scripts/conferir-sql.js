// scripts/conferir-sql.js — confere o SQL do código contra a estrutura do banco.
//
// Monta um banco em memória com klinik_schema.sql + lib/migrations.js e prepara
// (EXPLAIN) cada comando SQL escrito por extenso em api/ e lib/. Aponta tabela
// ou coluna que não existe — o tipo de erro que só aparece em produção quando
// alguém clica no botão (ex.: cadastro de profissional, dez/2026).
//
// Uso: node scripts/conferir-sql.js      (sai com código 1 se achar problema)
var fs = require('fs'), path = require('path')
var createClient = require('@libsql/client').createClient
var RAIZ = path.join(__dirname, '..')

// Tabelas antigas, usadas só dentro de try/catch com alternativa
var IGNORAR = /no such table: (tabelas_preco_itens|estoque_movimentacao|planos_convenio)/

function arquivos(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).reduce(function (l, e) {
        var p = path.join(dir, e.name)
        return l.concat(e.isDirectory() ? arquivos(p) : /\.js$/.test(e.name) ? [p] : [])
    }, [])
}

async function main() {
    var c = createClient({ url: ':memory:' })
    var schema = fs.readFileSync(path.join(RAIZ, 'klinik_schema.sql'), 'utf8').replace(/^--.*$/gm, '')
    var partes = schema.split(/;\s*\n/).map(function (s) { return s.trim() }).filter(Boolean)
    for (var i = 0; i < partes.length; i++) await c.execute(partes[i])
    var migs = require(path.join(RAIZ, 'lib/migrations.js')).MIGRATIONS
    for (var m = 0; m < migs.length; m++) for (var j = 0; j < migs[m].up.length; j++) {
        try { await c.execute(migs[m].up[j]) } catch (e) { if (!/duplicate column|already exists/.test(e.message)) console.log('migration ' + migs[m].id + ': ' + e.message) }
    }
    var problemas = [], total = 0
    var fontes = arquivos(path.join(RAIZ, 'api')).concat(arquivos(path.join(RAIZ, 'lib'))).filter(function (f) { return !/migrations\.js$/.test(f) })
    for (var f = 0; f < fontes.length; f++) {
        var linhas = fs.readFileSync(fontes[f], 'utf8').split('\n')
        for (var n = 0; n < linhas.length; n++) {
            var re = /(["'])((?:SELECT|INSERT|UPDATE|DELETE)\s(?:\\.|(?!\1).)*)\1/g, x
            while ((x = re.exec(linhas[n]))) {
                var depois = linhas[n].slice(x.index + x[0].length).trimStart(), antes = linhas[n].slice(0, x.index).trimEnd()
                if (depois.charAt(0) === '+' || antes.slice(-1) === '+') continue // SQL montado em partes: não dá para preparar
                var sql = x[2].replace(/\\(["'])/g, '$1'); total++
                try { await c.execute({ sql: 'EXPLAIN ' + sql, args: new Array((sql.match(/\?/g) || []).length).fill(null) }) }
                catch (e) {
                    if (/no such (column|table)|has no column named/.test(e.message) && !IGNORAR.test(e.message)) {
                        problemas.push(path.relative(RAIZ, fontes[f]) + ':' + (n + 1) + '  ' + e.message.replace('SQLITE_ERROR: ', ''))
                    }
                }
            }
        }
    }
    console.log(total + ' comandos SQL conferidos, ' + problemas.length + ' com problema')
    problemas.forEach(function (p) { console.log('  ' + p) })
    process.exit(problemas.length ? 1 : 0)
}
main().catch(function (e) { console.error(e); process.exit(2) })
