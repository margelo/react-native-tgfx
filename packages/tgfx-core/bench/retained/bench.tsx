// JS-thread cost of a commit, whole programs against retained deltas, and the
// fixtures the native bench (cpp/tests/RetainedBench.cpp) replays.
//
//   bun run bench/retained/bench.tsx [outDir]
//
// Runs on the host's JavaScriptCore, which is not Hermes: read the ratios, not
// the absolute times. `BUN_JSC_useJIT=0` takes the JIT away, which is closer.
import React, { type ReactElement } from 'react'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixture, Runner, type Commit, type Frame, type Mode } from './harness'
import {
  Chart,
  flatChildren,
  Mixed,
  MIXED_ITEMS,
  START,
  TextHeavy,
  type SceneState,
} from './scenes'

interface Scenario {
  name: string
  what: string
  /** The element for a state, or null for the reconciler-free path. */
  scene: ((state: SceneState) => ReactElement) | null
  /** The state for commit `i`, counted from 1; commit 0 is START. */
  step: (i: number) => SceneState
}

const SCENARIOS: Scenario[] = [
  {
    name: 'mixed-select',
    what: '2,000 nodes, selection moves (2 leaves change)',
    scene: (state) => <Mixed state={state} />,
    step: (i) => ({ ...START, hot: (i * 37) % MIXED_ITEMS }),
  },
  {
    name: 'mixed-noop',
    what: '2,000 nodes, parent re-renders, nothing drawn changes',
    scene: (state) => <Mixed state={state} />,
    step: (i) => ({ ...START, rev: i }),
  },
  {
    name: 'mixed-append',
    what: '2,000 nodes, one item added or removed',
    scene: (state) => <Mixed state={state} />,
    step: (i) => ({ ...START, extra: i % 2 }),
  },
  {
    name: 'mixed-all',
    what: '2,000 nodes, every shape changes colour (worst case)',
    scene: (state) => <Mixed state={state} />,
    step: (i) => ({ ...START, tint: i }),
  },
  {
    name: 'text-heavy',
    what: '600 paragraphs, one highlight bar moves',
    scene: (state) => <TextHeavy state={state} />,
    step: (i) => ({ ...START, hot: i }),
  },
  {
    name: 'chart-pan',
    what: '1,800-node recorded chart, crosshair moves',
    scene: (state) => <Chart state={state} />,
    step: (i) => ({ ...START, hot: i }),
  },
  {
    name: 'direct-select',
    what: '2,000 plain shapes (no reconciler), selection moves',
    scene: null,
    step: (i) => ({ ...START, hot: (i * 37) % 2000 }),
  },
]

function frame(scenario: Scenario, i: number): Frame {
  const state = i === 0 ? START : scenario.step(i)
  return scenario.scene != null
    ? { element: scenario.scene(state) }
    : { children: flatChildren(state) }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

function bytes(commit: Commit): number {
  let total = commit.words.byteLength
  for (const s of commit.strings) {
    total += s.length
  }
  return total
}

function time(scenario: Scenario, mode: Mode, warmup: number, runs: number) {
  const runner = new Runner(mode)
  runner.commit(frame(scenario, 0))
  const total: number[] = []
  const compile: number[] = []
  const size: number[] = []
  for (let i = 1; i <= warmup + runs; i++) {
    const ms = runner.commit(frame(scenario, i))
    if (i > warmup) {
      total.push(ms)
      compile.push(runner.compileMs)
      size.push(runner.last == null ? 0 : bytes(runner.last))
    }
  }
  runner.root.unmount()
  return {
    total: median(total),
    compile: median(compile),
    bytes: median(size),
  }
}

const out = process.argv[2]
const jit = process.env.BUN_JSC_useJIT === '0' ? 'JIT off' : 'JIT on'
const warmup = jit === 'JIT off' ? 10 : 40
const runs = jit === 'JIT off' ? 60 : 300
const rows: Record<string, unknown>[] = []
const only = process.argv[3]
for (const scenario of SCENARIOS) {
  if (only != null && !scenario.name.includes(only)) {
    continue
  }
  const modes: Mode[] =
    scenario.scene == null
      ? ['flat', 'retained']
      : ['flat', 'retained-shallow', 'retained']
  for (const mode of modes) {
    const r = time(scenario, mode, warmup, runs)
    rows.push({
      'scenario': scenario.name,
      mode,
      'commit ms': r.total.toFixed(3),
      'compile ms': r.compile.toFixed(3),
      'bytes sent': Math.round(r.bytes),
    })
  }
  if (out != null) {
    mkdirSync(out, { recursive: true })
    writeFileSync(
      join(out, `${scenario.name}.bin`),
      fixture((i) => frame(scenario, i), 40)
    )
  }
}
console.log(
  `JS commit cost, median of ${runs} commits, bun ${Bun.version}, ${jit}`
)
console.table(rows)
if (out != null) {
  writeFileSync(
    join(out, `js-${jit.replace(' ', '-')}.json`),
    JSON.stringify(rows, null, 2)
  )
}
