import { afterEach, expect, test } from 'bun:test'
import React, { type ReactElement } from 'react'
import { Group } from '../components/Group'
import { Circle, Rect, Text } from '../components/drawings'
import { Kind, ROOT_CHUNK, SCENE_VERSION } from '../compiler/writer'
import { directNodes, reuseNodes } from '../reconciler/directNodes'
import { propsEqual } from '../reconciler/propsEqual'
import { reconcilerOptions, TgfxRoot } from '../reconciler/Reconciler'
import type { Node } from '../reconciler/types'

interface Chunk {
  body: number[]
  patches: number[]
  strings: string[]
}

interface Delta {
  reset: boolean
  chunks: Map<number, Chunk>
  deleted: number[]
}

function decode(buffer: ArrayBuffer, strings: string[]): Delta {
  const words = new Float64Array(buffer)
  expect(words[0]).toBe(SCENE_VERSION)
  const total = words[1]!
  const chunks = new Map<number, Chunk>()
  let at = 4
  for (let i = 0; i < words[3]!; i++) {
    const id = words[at]!
    const body = words[at + 1]!
    const patches = words[at + 2]! * 2
    const stringPatches = words[at + 3]! * 2
    const firstString = words[at + 4]!
    const stringCount = words[at + 5]!
    at += 6
    chunks.set(id, {
      body: Array.from(words.subarray(at, at + body)),
      patches: Array.from(words.subarray(at + body, at + body + patches)),
      strings: strings.slice(firstString, firstString + stringCount),
    })
    at += body + patches + stringPatches
  }
  const deleted = Array.from(words.subarray(at + 1, at + 1 + words[at]!))
  expect(at + 1 + deleted.length).toBe(total)
  return { reset: (words[2]! & 1) === 1, chunks, deleted }
}

/** A retained canvas with no view: every delta it would have sent. */
class Harness {
  readonly deltas: Delta[] = []
  slots: unknown[] = []
  readonly root = new TgfxRoot((buffer, strings, values) => {
    this.slots = values.slice()
    if (!this.root.container.unchanged) {
      this.deltas.push(decode(buffer, strings))
    }
  })
  private prev: Node[] = []

  constructor() {
    this.root.container.setRetained(true)
  }

  render(element: ReactElement): Delta | undefined {
    const before = this.deltas.length
    this.root.renderSync(element)
    return this.deltas[before]
  }

  /** As `<Canvas>` commits plain host children, without the reconciler. */
  direct(children: ReactElement[]): Delta | undefined {
    const before = this.deltas.length
    this.prev = reuseNodes(directNodes(children)!, this.prev)
    this.root.setDirect(this.prev)
    return this.deltas[before]
  }

  /** The lineage id of the node at `path` in the committed tree. */
  id(...path: number[]): number {
    let node = this.root.container.root[path[0]!]!
    for (let i = 1; i < path.length; i++) {
      node = node.children[path[i]!]!
    }
    return node.id!
  }

  get held(): number {
    return this.root.container.retained!.entries.size
  }
}

afterEach(() => {
  reconcilerOptions.compareByValue = true
})

function Three({ middle = 'green' }: { middle?: string }): ReactElement {
  return (
    <Group transform={[{ translateX: 4 }]}>
      <Rect x={0} y={0} width={10} height={10} color="red" />
      <Rect x={20} y={0} width={10} height={10} color={middle} />
      <Circle cx={45} cy={5} r={5} color="blue" />
    </Group>
  )
}

test('the first commit sends every node once and asks for a reset', () => {
  const h = new Harness()
  const delta = h.render(<Three />)!

  expect(delta.reset).toBe(true)
  expect(delta.deleted).toEqual([])
  // The root list, the group and its three drawings.
  expect(delta.chunks.size).toBe(5)
  expect(h.held).toBe(5)
  expect(delta.chunks.get(ROOT_CHUNK)!.body).toEqual([1, Kind.Ref, h.id(0)])
})

test('children are written as references, never inline', () => {
  const h = new Harness()
  const delta = h.render(<Three />)!

  const group = delta.chunks.get(h.id(0))!.body
  const refs = [h.id(0, 0), h.id(0, 1), h.id(0, 2)]
  expect(group.slice(-6)).toEqual(refs.flatMap((id) => [Kind.Ref, id]))
  expect(group[0]).toBe(Kind.Group)
})

test('a changed leaf sends itself and the parents React cloned above it', () => {
  const h = new Harness()
  const first = h.render(<Three />)!
  const delta = h.render(<Three middle="black" />)!

  expect(delta.reset).toBe(false)
  // Persistence mode clones the path to the root; its siblings and the root list stay home.
  expect([...delta.chunks.keys()].sort()).toEqual([h.id(0), h.id(0, 1)].sort())
  expect(delta.deleted).toEqual([])
  // The parent's words did not change, which is what lets the engine skip it.
  expect(delta.chunks.get(h.id(0))).toEqual(first.chunks.get(h.id(0))!)
})

test('a re-render that draws the same thing commits nothing', () => {
  const h = new Harness()
  h.render(<Three />)

  // A fresh transform array and fresh element objects, equal by value.
  expect(h.render(<Three />)).toBeUndefined()
})

test('without value comparison a fresh array re-sends its node but not its children', () => {
  reconcilerOptions.compareByValue = false
  const h = new Harness()
  h.render(<Three />)
  const delta = h.render(<Three />)!

  expect([...delta.chunks.keys()]).toEqual([h.id(0)])
})

test('a removed subtree is dropped, children included', () => {
  const h = new Harness()
  h.render(
    <Group>
      <Three key="three" />
      <Rect key="kept" x={0} y={40} width={5} height={5} color="red" />
    </Group>
  )
  const gone = [h.id(0, 0), h.id(0, 0, 0), h.id(0, 0, 1), h.id(0, 0, 2)]
  const delta = h.render(
    <Group>
      <Rect key="kept" x={0} y={40} width={5} height={5} color="red" />
    </Group>
  )!

  expect([...delta.deleted].sort()).toEqual([...gone].sort())
  // Only the parent that lost a child is written again.
  expect([...delta.chunks.keys()]).toEqual([h.id(0)])
  expect(h.held).toBe(3)
})

test('an inherited paint is baked into the children, so changing it rewrites them', () => {
  const scene = (color: string): ReactElement => (
    <Group color={color}>
      <Rect x={0} y={0} width={10} height={10} />
      <Rect x={20} y={0} width={10} height={10} color="blue" />
    </Group>
  )
  const h = new Harness()
  h.render(scene('red'))
  const delta = h.render(scene('green'))!

  expect([...delta.chunks.keys()].sort()).toEqual(
    [h.id(0), h.id(0, 0), h.id(0, 1)].sort()
  )
})

test('a keyed reorder re-sends the parent list alone', () => {
  const stable = (order: string[]): ReactElement => (
    <Group>
      {order.map((key) => (
        <Rect key={key} x={0} y={0} width={4} height={4} color={key} />
      ))}
    </Group>
  )
  const h = new Harness()
  h.render(stable(['red', 'green', 'blue']))
  const ids = [h.id(0, 0), h.id(0, 1), h.id(0, 2)]
  const delta = h.render(stable(['blue', 'red', 'green']))!

  expect([...delta.chunks.keys()]).toEqual([h.id(0)])
  expect(delta.deleted).toEqual([])
  expect([h.id(0, 0), h.id(0, 1), h.id(0, 2)]).toEqual([
    ids[2]!,
    ids[0]!,
    ids[1]!,
  ])
})

test('a string is sent with the chunk that reads it and no other', () => {
  const scene = (label: string): ReactElement => (
    <Group>
      <Text x={0} y={10} text={label} fontSize={12} />
      <Text x={0} y={30} text="unchanged" fontSize={12} />
    </Group>
  )
  const h = new Harness()
  h.render(scene('one'))
  const delta = h.render(scene('two'))!

  expect([...delta.chunks.keys()].sort()).toEqual([h.id(0), h.id(0, 0)].sort())
  const strings = delta.chunks.get(h.id(0, 0))!.strings
  expect(strings).toContain('two')
  expect(strings).not.toContain('unchanged')
})

function shared(value: number) {
  return { value, _isReanimatedSharedValue: true } as unknown as number
}

test('an animated value keeps its slot while other nodes come and go', () => {
  const a = shared(1)
  const b = shared(2)
  const scene = (withFirst: boolean): ReactElement => (
    <Group>
      {withFirst ? (
        <Rect key="a" x={a} y={0} width={4} height={4} color="red" />
      ) : null}
      <Rect key="b" x={b} y={0} width={4} height={4} color="red" />
    </Group>
  )
  const h = new Harness()
  h.render(scene(true))
  const slot = h.slots.indexOf(b)
  expect(slot).toBeGreaterThanOrEqual(0)
  expect(h.slots.indexOf(a)).toBeGreaterThanOrEqual(0)

  const delta = h.render(scene(false))!
  // The survivor was not re-sent, so the slot its words name must not have moved.
  expect(delta.chunks.has(h.id(0, 0))).toBe(false)
  expect(h.slots.indexOf(b)).toBe(slot)
  expect(h.slots.indexOf(a)).toBe(-1)
})

test('a freed slot goes to the next value that needs one', () => {
  const a = shared(1)
  const b = shared(2)
  const c = shared(3)
  const scene = (key: string, first: number): ReactElement => (
    <Group>
      <Rect key={key} x={first} y={0} width={4} height={4} />
      <Rect key="b" x={b} y={0} width={4} height={4} />
    </Group>
  )
  const h = new Harness()
  h.render(scene('a', a))
  const freed = h.slots.indexOf(a)
  // Another key: the first node leaves and a new one arrives.
  h.render(scene('c', c))

  expect(h.slots.indexOf(c)).toBe(freed)
  expect(h.slots.length).toBe(2)
})

test('a resync sends everything again under the same ids and slots', () => {
  const b = shared(2)
  const scene = (
    <Group>
      <Rect x={b} y={0} width={4} height={4} />
      <Circle cx={5} cy={5} r={5} />
    </Group>
  )
  const h = new Harness()
  const first = h.render(scene)!
  const slot = h.slots.indexOf(b)

  h.root.container.resync()
  h.root.container.recompile()
  const again = h.deltas.at(-1)!

  expect(again.reset).toBe(true)
  expect([...again.chunks.keys()].sort()).toEqual(
    [...first.chunks.keys()].sort()
  )
  expect(again.chunks.get(h.id(0, 0))).toEqual(first.chunks.get(h.id(0, 0))!)
  expect(h.slots.indexOf(b)).toBe(slot)
})

test('what the compiler holds tracks the tree through many edits', () => {
  const h = new Harness()
  let seed = 7
  const rand = (below: number) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed % below
  }
  const count = (nodes: Node[]): number =>
    nodes.reduce((n, node) => n + 1 + count(node.children), 0)
  for (let step = 0; step < 60; step++) {
    const groups = 1 + rand(5)
    h.render(
      <Group>
        {Array.from({ length: groups }, (_, g) => (
          <Group key={g} transform={[{ translateX: g * 10 }]}>
            {Array.from({ length: rand(6) }, (_unused, i) => (
              <Rect key={i} x={i} y={rand(3)} width={4} height={4} />
            ))}
          </Group>
        ))}
      </Group>
    )
    expect(h.held).toBe(count(h.root.container.root) + 1)
  }
})

test('the reconciler-free path keeps identity for what did not change', () => {
  const shapes = (hot: number): ReactElement[] =>
    [0, 1, 2, 3].map((k) => (
      <Rect
        key={k}
        x={k * 10}
        y={0}
        width={8}
        height={8}
        color={k === hot ? 'black' : 'red'}
      />
    ))
  const h = new Harness()
  const first = h.direct(shapes(0))!
  expect(first.chunks.size).toBe(5)

  const delta = h.direct(shapes(2))!
  expect([...delta.chunks.keys()].sort()).toEqual([h.id(0), h.id(2)].sort())

  // The same again: nothing to send, and the listener is told so.
  expect(h.direct(shapes(2))).toBeUndefined()
  expect(h.root.container.unchanged).toBe(true)
})

test('reuseNodes returns the previous list itself when nothing changed', () => {
  const build = () =>
    directNodes([
      <Group key="g" transform={[{ translateX: 1 }]}>
        <Rect x={0} y={0} width={1} height={1} />
      </Group>,
    ])!
  const prev = build()
  expect(reuseNodes(build(), prev)).toBe(prev)
})

test('reuseNodes follows keys through a reorder and starts a new lineage on a new type', () => {
  const prev = directNodes([
    <Rect key="a" x={0} y={0} width={1} height={1} />,
    <Rect key="b" x={1} y={0} width={1} height={1} />,
  ])!
  prev[0]!.id = 11
  prev[1]!.id = 12
  const next = reuseNodes(
    directNodes([
      <Rect key="b" x={1} y={0} width={1} height={1} />,
      <Circle key="a" cx={0} cy={0} r={1} />,
    ])!,
    prev
  )

  expect(next[0]).toBe(prev[1]!)
  expect(next[1]!.id).toBe(0)
})

test('props compare by value through arrays and plain objects', () => {
  expect(
    propsEqual(
      { transform: [{ translateX: 1 }, { rotate: 2 }], clip: { x: 0, y: 0 } },
      { transform: [{ translateX: 1 }, { rotate: 2 }], clip: { x: 0, y: 0 } }
    )
  ).toBe(true)
  expect(
    propsEqual(
      { transform: [{ translateX: 1 }] },
      { transform: [{ translateX: 2 }] }
    )
  ).toBe(false)
  expect(propsEqual({ a: [1, 2] }, { a: [1, 2, 3] })).toBe(false)
  expect(propsEqual({ a: { x: 1 } }, { a: { x: 1, y: 2 } })).toBe(false)
  expect(propsEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false)
})

test('props that are not plain data compare by identity', () => {
  const value = { value: 1, _isReanimatedSharedValue: true }
  expect(propsEqual({ x: value }, { x: value })).toBe(true)
  // Two SharedValues holding the same number are still two animations.
  expect(
    propsEqual(
      { x: value },
      { x: { value: 1, _isReanimatedSharedValue: true } }
    )
  ).toBe(false)
  expect(
    propsEqual({ v: new Float32Array([1]) }, { v: new Float32Array([1]) })
  ).toBe(false)
  expect(propsEqual({ f: () => 1 }, { f: () => 1 })).toBe(false)
})

test('children are left to the reconciler, and NaN equals itself', () => {
  expect(propsEqual({ x: 1, children: [1] }, { x: 1, children: [2] })).toBe(
    true
  )
  expect(propsEqual({ x: NaN }, { x: NaN })).toBe(true)
})

test('a value too large to be worth walking counts as changed', () => {
  const big = () => Array.from({ length: 500 }, (_, i) => i)
  expect(propsEqual({ points: big() }, { points: big() })).toBe(false)
})
