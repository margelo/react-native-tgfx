// Shared by bench.tsx and fuzz.tsx: one canvas's worth of commits, compiled
// as whole programs or as retained deltas, and the fixture format
// cpp/tests/RetainedBench.cpp replays.
import type { ReactElement } from 'react'
import { directNodes, reuseNodes } from '../../src/reconciler/directNodes'
import { reconcilerOptions, TgfxRoot } from '../../src/reconciler/Reconciler'
import type { Node } from '../../src/reconciler/types'

export type Mode = 'flat' | 'retained-shallow' | 'retained'

export interface Commit {
  words: Float64Array
  strings: string[]
}

/** What a canvas is given for one commit: an element tree, or plain host children. */
export type Frame = { element: ReactElement } | { children: ReactElement[] }

export class Runner {
  readonly root: TgfxRoot
  last: Commit | null = null
  compileMs = 0
  /** The animated values behind each slot, as of the last commit. */
  slots: readonly { value: unknown }[] = []
  private prev: Node[] = []

  constructor(readonly mode: Mode) {
    this.root = new TgfxRoot((buffer, strings, values) => {
      this.slots = values as readonly { value: unknown }[]
      const all = new Float64Array(buffer)
      const used = all[1]!
      this.last = this.root.container.unchanged
        ? { words: new Float64Array(0), strings: [] }
        : { words: all.slice(0, used), strings: strings.slice() }
    })
    const container = this.root.container
    container.setRetained(mode !== 'flat')
    const redraw = container.redraw.bind(container)
    container.redraw = (fromReact?: boolean) => {
      const from = performance.now()
      redraw(fromReact)
      this.compileMs += performance.now() - from
    }
  }

  /** One commit, as `<Canvas>` makes it. Returns the JS time it took. */
  commit(frame: Frame): number {
    reconcilerOptions.compareByValue = this.mode === 'retained'
    this.compileMs = 0
    this.last = null
    const from = performance.now()
    if ('element' in frame) {
      this.root.renderSync(frame.element)
    } else {
      const direct = directNodes(frame.children)!
      this.prev = this.mode === 'flat' ? direct : reuseNodes(direct, this.prev)
      this.root.setDirect(this.prev)
    }
    return performance.now() - from
  }

  /** What the animation driver would push right now: one number per slot. */
  values(): Float64Array {
    const out = new Float64Array(this.slots.length)
    for (let i = 0; i < out.length; i++) {
      out[i] = Number(this.slots[i]!.value ?? 0)
    }
    return out
  }
}

const NOTHING = new Float64Array(0)

function putWords(parts: Buffer[], words: Float64Array): void {
  const head = Buffer.alloc(4)
  head.writeUInt32LE(words.length)
  parts.push(
    head,
    Buffer.from(words.buffer, words.byteOffset, words.byteLength)
  )
}

function putStrings(parts: Buffer[], strings: string[]): void {
  const head = Buffer.alloc(4)
  head.writeUInt32LE(strings.length)
  parts.push(head)
  for (const s of strings) {
    const body = Buffer.from(s, 'utf8')
    const size = Buffer.alloc(4)
    size.writeUInt32LE(body.length)
    parts.push(size, body)
  }
}

/** The same commits compiled both ways, for the engine to replay and compare. */
export function fixture(frames: (i: number) => Frame, commits: number): Buffer {
  const flat = new Runner('flat')
  const retained = new Runner('retained')
  const parts: Buffer[] = []
  const head = Buffer.alloc(8)
  head.writeUInt32LE(0x32524754)
  head.writeUInt32LE(commits + 1, 4)
  parts.push(head)
  for (let i = 0; i <= commits; i++) {
    const frame = frames(i)
    flat.commit(frame)
    retained.commit(frame)
    // No words: React found nothing to commit, so nothing reaches the engine.
    putWords(parts, flat.last?.words ?? NOTHING)
    putStrings(parts, flat.last?.strings ?? [])
    putWords(parts, flat.values())
    putWords(parts, retained.last?.words ?? NOTHING)
    putStrings(parts, retained.last?.strings ?? [])
    putWords(parts, retained.values())
  }
  flat.root.unmount()
  retained.root.unmount()
  return Buffer.concat(parts)
}
