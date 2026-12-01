// scripts/conferir-sintaxe.js — confere a sintaxe de todo o JavaScript do projeto:
// arquivos de api/, lib/ e public/ e os <script> embutidos nas páginas HTML.
// Um parêntese a mais num arquivo de public/ derruba a tela inteira e só aparece
// no navegador; este passo pega antes de gravar.
//
// Uso: node scripts/conferir-sintaxe.js   (sai com código 1 se achar erro)
var fs = require('fs'), path = require('path'), vm = require('vm')
var RAIZ = path.join(__dirname, '..')

function arquivos(dir, ext) {
    return fs.readdirSync(dir, { withFileTypes: true }).reduce(function (l, e) {
        var p = path.join(dir, e.name)
        return l.concat(e.isDirectory() ? arquivos(p, ext) : ext.test(e.name) ? [p] : [])
    }, [])
}

var erros = [], total = 0
function conferir(codigo, nome) {
    total++
    try { new vm.Script(codigo, { filename: nome }) } catch (e) { erros.push(nome + ': ' + e.message) }
}

;['api', 'lib', 'public', 'scripts'].forEach(function (d) {
    arquivos(path.join(RAIZ, d), /\.js$/).forEach(function (f) { conferir(fs.readFileSync(f, 'utf8'), path.relative(RAIZ, f)) })
})
arquivos(path.join(RAIZ, 'public'), /\.html$/).forEach(function (f) {
    var html = fs.readFileSync(f, 'utf8'), re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g, m, n = 0
    while ((m = re.exec(html))) { n++; if (!/type=["']application\/(ld\+)?json/.test(m[0])) conferir(m[1], path.relative(RAIZ, f) + ' <script ' + n + '>') }
})

console.log(total + ' scripts conferidos, ' + erros.length + ' com erro de sintaxe')
erros.forEach(function (e) { console.log('  ' + e) })
process.exit(erros.length ? 1 : 0)
