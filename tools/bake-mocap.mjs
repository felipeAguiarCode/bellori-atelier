// Converts BVH files into the compact takes shipped with the page.
// node tools/bake-mocap.mjs "Name=file.bvh@from-to" ...
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const bundle = await build({ entryPoints: ['src/mocap.ts'], bundle: true, format: 'esm', write: false })
const { bake, pack } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
)
const takes = process.argv.slice(2).map((arg) => {
  const [, name, file, from = '0', to = 'Infinity'] = arg.match(/^([^=]+)=(.+?)(?:@([\d.]+)-([\d.]+))?$/)
  const take = bake(readFileSync(file, 'utf8'), name, +from, +to)
  console.log(name, '·', (take.frames / 30).toFixed(1) + ' s')
  return pack(take)
})
writeFileSync('assets/mocap.json', JSON.stringify(takes))
