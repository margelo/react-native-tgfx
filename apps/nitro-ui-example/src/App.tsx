import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'nitro-ui-core'
import { Application, Text, View } from 'nitro-ui-renderer'
import { runAll, setMount, type Summary, type TestResult } from '../harness'
import '../tests'
import { CACHE_DIR, files, writeAssets } from '../tests/files'
import { Gallery } from './Gallery'
import { reloadCheck } from './reloadCheck'

const MARKER = `${CACHE_DIR}/reload-marker.txt`

let started = false

function line(result: TestResult): string {
  const fields = [`status=${result.status}`, `suite=${JSON.stringify(result.suite)}`, `title=${JSON.stringify(result.title)}`, `ms=${result.ms}`]
  if (result.message !== undefined) fields.push(`message=${JSON.stringify(result.message)}`)
  return `TGFX_TEST ${fields.join(' ')}`
}

function count(summary: Summary, result: TestResult): void {
  summary.total += 1
  summary[result.status] += 1
  console.log(line(result))
}

interface Mounted {
  element: ReactNode
  token: number
}

export function App() {
  const [mounted, setMounted] = useState<Mounted>({ element: null, token: 0 })
  const [status, setStatus] = useState('starting')
  const [finished, setFinished] = useState(false)
  const waiting = useRef<{ token: number; resolve: () => void } | undefined>(undefined)

  useEffect(() => {
    const pending = waiting.current
    if (pending !== undefined && pending.token === mounted.token) {
      waiting.current = undefined
      pending.resolve()
    }
  }, [mounted])

  useEffect(() => {
    let token = 0
    setMount((element) => {
      token += 1
      const next = token
      return new Promise<void>((resolve) => {
        waiting.current = { token: next, resolve: resolve }
        setMounted({ element: element, token: next })
      })
    })

    async function run(): Promise<void> {
      const carried = files.readText(MARKER)
      if (carried !== '') {
        files.remove(MARKER)
        const [total = 0, passed = 0, failed = 0, skipped = 0] = carried.split(',').map(Number)
        const summary: Summary = { total: total, passed: passed, failed: failed, skipped: skipped }
        count(summary, await reloadCheck())
        console.log(`TGFX_TESTS total=${summary.total} passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped}`)
        setStatus(`TGFX_TESTS total=${summary.total} passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped}`)
        setFinished(true)
        return
      }
      console.log(`TGFX_START platform=${Platform.OS} directory=${CACHE_DIR}`)
      writeAssets()
      let done = 0
      const summary = await runAll((result) => {
        console.log(line(result))
        done += 1
        if (done % 5 === 0) setStatus(`running: ${done} tests`)
      })
      console.log(`TGFX_SUITES total=${summary.total} passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped}`)
      files.writeText('reload-marker.txt', `${summary.total},${summary.passed},${summary.failed},${summary.skipped}`)
      setStatus('reloading the runtime')
      setTimeout(() => Application.reloadRuntime(), 500)
    }

    if (!started) {
      started = true
      run().catch((error: unknown) => {
        console.log(`TGFX_CRASH ${String(error)}`)
        setStatus(`crashed: ${String(error)}`)
      })
    }
  }, [])

  if (finished) return <Gallery status={status} />
  return (
    <View layout={{ flex: 1, paddingTop: 64, paddingLeft: 16 }} style={{ background: 0xffffffff }}>
      <View layout={{ width: 200, height: 200 }}>{mounted.element}</View>
      <Text layout={{ marginTop: 16 }}>{status}</Text>
    </View>
  )
}
