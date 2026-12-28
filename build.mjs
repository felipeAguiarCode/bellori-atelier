import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const data = (path) => readFileSync(path).toString('base64')
const out = process.env.OUT || 'dist'
mkdirSync(out, { recursive: true })
const result = await build({
  entryPoints: ['src/main.ts'],
  target: 'es2022',
  platform: 'browser',
  format: 'iife',
  bundle: true,
  minify: true,
  write: false,
  loader: { '.webp': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl' },
  legalComments: 'inline',
})
let fonts = ''
for (const [name, weight, style] of [
  ['cormorant-garamond', 500, 'normal'],
  ['cormorant-garamond', 500, 'italic'],
  ['manrope', 600, 'normal'],
]) {
  const src = data(
    'node_modules/@fontsource/' + name + '/files/' + name + '-latin-' + weight + '-' + style + '.woff2',
  )
  fonts +=
    '@font-face{font-family:' +
    name +
    ';font-weight:' +
    weight +
    ';font-style:' +
    style +
    ';src:url(data:font/woff2;base64,' +
    src +
    ') format("woff2")}'
}
const licenses = readdirSync('licenses')
  .map((file) => file + '\n' + read('licenses/' + file))
  .join('\n\n')
const html = read('src/page.html')
  .replace('/*STYLES*/', () => fonts + read('src/style.css'))
  .replace('/*BUNDLE*/', () => result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  .replace('<!--LICENSES-->', () => '<!--\n' + licenses.replaceAll('--', '- -') + '\n-->')
writeFileSync(out + '/bellori.html', html)
