import { chmodSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync, watch } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const core = join(root, 'packages', 'tgfx-core')
const frameworks = ['react-native-tgfx', 'nitro-ui-tgfx']
const skipped = ['bench', 'cpp/tests', 'cpp/third_party/tgfx', 'docs', 'scripts', 'node_modules', 'build', 'tsconfig.json']
const kept = ['cpp/third_party/tgfx/include', 'cpp/third_party/tgfx/LICENSE.txt']

function normalized(path) {
  return path.split(sep).join('/')
}

function included(path) {
  if (path === '') return true
  if (kept.some((entry) => path === entry || path.startsWith(`${entry}/`) || entry.startsWith(`${path}/`))) return true
  return !skipped.some((entry) => path === entry || path.startsWith(`${entry}/`))
}

function sourceFiles(directory, prefix = '') {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (!included(path)) continue
    if (entry.isDirectory()) files.push(...sourceFiles(join(directory, entry.name), path))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

function targetFiles(directory, prefix = '') {
  if (!existsSync(directory)) return []
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) files.push(...targetFiles(join(directory, entry.name), path))
    else files.push(path)
  }
  return files
}

function remove(file) {
  if (!existsSync(file)) return
  if (lstatSync(file).isDirectory()) {
    for (const path of targetFiles(file)) remove(join(file, path))
    rmSync(file, { recursive: true, force: true })
    return
  }
  chmodSync(file, 0o644)
  rmSync(file, { force: true })
}

function copy(path, target) {
  const from = join(core, path)
  const to = join(target, path)
  const source = statSync(from)
  if (existsSync(to)) {
    const current = lstatSync(to)
    if (current.isFile() && current.size === source.size && Math.abs(current.mtimeMs - source.mtimeMs) < 1) return
    remove(to)
  }
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to, constants.COPYFILE_FICLONE)
  utimesSync(to, source.atime, source.mtime)
  chmodSync(to, source.mode & 0o555)
}

function prune(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const child = join(directory, entry.name)
    prune(child)
    if (readdirSync(child).length === 0) rmSync(child, { recursive: true })
  }
}

function syncAll() {
  const files = sourceFiles(core)
  const wanted = new Set(files)
  for (const framework of frameworks) {
    const target = join(root, 'packages', framework, 'core')
    mkdirSync(target, { recursive: true })
    for (const path of targetFiles(target)) if (!wanted.has(path)) remove(join(target, path))
    for (const path of files) copy(path, target)
    prune(target)
  }
}

function syncPath(path) {
  for (const framework of frameworks) {
    const target = join(root, 'packages', framework, 'core')
    const from = join(core, path)
    const to = join(target, path)
    if (!existsSync(from)) {
      remove(to)
    } else if (statSync(from).isDirectory()) {
      if (existsSync(to) && !lstatSync(to).isDirectory()) remove(to)
      for (const file of sourceFiles(from, path)) copy(file, target)
    } else if (statSync(from).isFile()) {
      copy(path, target)
    }
  }
}

if (!existsSync(core)) throw new Error(`${core} does not exist`)
syncAll()
if (process.argv.includes('--watch')) {
  const pending = new Set()
  let timer
  watch(core, { recursive: true }, (_event, name) => {
    if (name == null) return
    const path = normalized(name.toString())
    if (!included(path)) return
    pending.add(path)
    clearTimeout(timer)
    timer = setTimeout(() => {
      const paths = [...pending]
      pending.clear()
      for (const changed of paths) {
        try {
          syncPath(changed)
        } catch (error) {
          console.error(`tgfx-core: could not sync ${changed}: ${error.message}`)
        }
      }
      console.log(`tgfx-core synced ${paths.length} path(s) at ${new Date().toLocaleTimeString()}`)
    }, 100)
  })
  console.log('Watching packages/tgfx-core')
}
