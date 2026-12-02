import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

const app = join(import.meta.dir, '..')
const source = join(app, '../example/src/assets')
const output = join(app, 'tests/assets.generated.ts')
const extensions = new Set(['.jpg', '.mp4', '.png', '.svg', '.ttf', '.webp'])

const files = new Map<string, string>()
for (const directory of [source, join(source, 'fonts')]) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (!statSync(path).isFile() || !extensions.has(extname(name))) continue
    if (files.has(name)) throw new Error(`Two assets are named ${name}.`)
    files.set(name, path)
  }
}

const names = [...files.keys()].sort()
const entries = names.map((name) => {
  const data = readFileSync(files.get(name)!).toString('base64')
  return `  '${name}':\n    '${data}',\n`
})
writeFileSync(output, `export const ASSETS = {\n${entries.join('')}} as const\n`)
console.log(`Wrote ${names.length} assets to ${output}`)
