import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { imports } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const lib = join(root, 'lib')
const aliases = Object.entries(imports)
  .filter(([key]) => !key.includes('*'))
  .map(([key, target]) => [key, join(lib, target.replace(/\.tsx?$/, ''))])

function files(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name)
    if (entry.isDirectory()) return files(child)
    return /\.(js|d\.ts)$/.test(entry.name) ? [child] : []
  })
}

for (const file of files(lib)) {
  const source = readFileSync(file, 'utf8')
  let output = source
  for (const [alias, target] of aliases) {
    let specifier = relative(dirname(file), target).split(sep).join('/')
    if (!specifier.startsWith('.')) specifier = `./${specifier}`
    output = output.replaceAll(`'${alias}'`, `'${specifier}'`).replaceAll(`"${alias}"`, `"${specifier}"`)
  }
  if (output !== source) writeFileSync(file, output)
}
