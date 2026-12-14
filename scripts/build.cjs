const fs = require('node:fs')
const path = require('node:path')
const esbuild = require('esbuild')

const root = path.resolve(__dirname, '..')
const read = (name, encoding = 'utf8') => fs.readFileSync(path.join(root, name), encoding)

// Inline the sound bank before bundling so the game also runs from a single local file.
const source = read('src/game.js').replace('@SOUND_BANK@', read('src/sounds.mp3', 'base64'))
const js = esbuild.buildSync({
  stdin: { contents: source, resolveDir: path.join(root, 'src'), sourcefile: 'game.js' },
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'inline',
  format: 'iife',
  target: 'es2020'
}).outputFiles[0].text

let html = read('src/ui.html').replace('@GAME', () => js.replaceAll('</script', '<\\/script'))
for (const [font, weight] of [['russo-one', 400], ['barlow-condensed', 700]]) {
  const dir = 'node_modules/@fontsource/' + font
  const data = read(dir + '/files/' + font + '-latin-' + weight + '-normal.woff2', 'base64')
  html = html.replace('@' + font, data) + '\n<!-- ' + read(dir + '/LICENSE') + ' -->'
}
html += '\n<!-- ' + read('node_modules/three/LICENSE') + ' -->'
fs.writeFileSync(path.join(root, 'index.html'), html)
