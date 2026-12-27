// Random scenes under random edits, compiled as whole programs and as retained
// deltas. cpp/tests/RetainedBench.cpp draws every commit from both and fails
// on the first pixel that differs.
//
//   bun run bench/retained/fuzz.tsx <outDir> [seeds] [commits]
import React, { type ReactElement } from 'react'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Group } from '../../src/components/Group'
import { Mask } from '../../src/components/Mask'
import {
  Circle,
  Line,
  Path,
  Rect,
  RoundedRect,
  Text,
} from '../../src/components/drawings'
import { fixture, type Frame } from './harness'

type Kind =
  | 'group'
  | 'mask'
  | 'rect'
  | 'rrect'
  | 'circle'
  | 'path'
  | 'text'
  | 'line'

interface Spec {
  id: number
  kind: Kind
  x: number
  y: number
  /** Picks the colour and, on a group, which of its options are on. */
  c: number
  /** Stands in for a SharedValue: a position some variants read instead of `x`. */
  live: Live
  /** And an opacity, for the groups that animate theirs. */
  fade: Live
  kids: Spec[]
}

interface Live {
  value: number
  _isReanimatedSharedValue: true
}

function live(value: number): Live {
  return { value, _isReanimatedSharedValue: true }
}

/** A prop that is a literal in most variants of a node and animated in the rest. */
function at(spec: Spec, literal: number): number {
  return spec.c % 6 === 1 ? (spec.live as unknown as number) : literal
}

const LEAVES: Kind[] = ['rect', 'rrect', 'circle', 'path', 'text', 'line']
const COLORS = [
  '#2f6fed',
  '#e5484d',
  '#30a46c',
  '#f5a524',
  '#8e4ec6',
  '#111111',
]

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class Scene {
  readonly roots: Spec[] = []
  private nextId = 1
  constructor(private readonly rand: () => number) {
    for (let i = 0; i < 14; i++) {
      this.roots.push(this.make(0))
    }
  }

  private int(below: number): number {
    return Math.floor(this.rand() * below)
  }

  private make(depth: number): Spec {
    const container = depth < 3 && this.rand() < (depth === 0 ? 0.8 : 0.3)
    const kind: Kind = container
      ? this.rand() < 0.15
        ? 'mask'
        : 'group'
      : LEAVES[this.int(LEAVES.length)]!
    const spec: Spec = {
      id: this.nextId++,
      kind,
      x: this.int(depth === 0 ? 800 : 160),
      y: this.int(depth === 0 ? 800 : 160),
      c: this.int(1 << 16),
      live: live(this.int(160)),
      fade: live(0.5),
      kids: [],
    }
    if (container) {
      const count = 1 + this.int(6)
      for (let i = 0; i < count; i++) {
        spec.kids.push(this.make(depth + 1))
      }
    }
    return spec
  }

  /** Every list a node can sit in, with how deep it is. */
  private lists(): { list: Spec[]; depth: number }[] {
    const out = [{ list: this.roots, depth: 0 }]
    const walk = (spec: Spec, depth: number) => {
      if (spec.kind === 'group' || spec.kind === 'mask') {
        out.push({ list: spec.kids, depth })
        for (const kid of spec.kids) {
          walk(kid, depth + 1)
        }
      }
    }
    for (const root of this.roots) {
      walk(root, 1)
    }
    return out
  }

  private all(): Spec[] {
    const out: Spec[] = []
    const walk = (spec: Spec) => {
      out.push(spec)
      spec.kids.forEach(walk)
    }
    this.roots.forEach(walk)
    return out
  }

  /** Move some of the animated values, as a frame of animation would, with no render. */
  tick(): void {
    for (const spec of this.all()) {
      if (this.rand() < 0.3) {
        spec.live.value = this.int(160)
        spec.fade.value = 0.2 + this.rand() * 0.8
      }
    }
  }

  edit(): void {
    const lists = this.lists()
    const pick = lists[this.int(lists.length)]!
    const everything = this.all()
    const any = everything[this.int(everything.length)]!
    switch (this.int(11)) {
      case 0:
      case 1:
        // A prop: a colour, a group's options, an inherited paint.
        any.c = this.int(1 << 16)
        break
      case 2:
        any.x = this.int(800)
        any.y = this.int(800)
        break
      case 3:
      case 8:
      case 9:
        pick.list.splice(
          this.int(pick.list.length + 1),
          0,
          this.make(Math.min(pick.depth, 3))
        )
        break
      case 4:
        if (pick.list.length > 0 && everything.length > 8) {
          pick.list.splice(this.int(pick.list.length), 1)
        }
        break
      case 5:
        // Reorder under one parent: the same keys in another order.
        if (pick.list.length > 1) {
          const [moved] = pick.list.splice(this.int(pick.list.length), 1)
          pick.list.splice(this.int(pick.list.length + 1), 0, moved!)
        }
        break
      case 6: {
        // To another parent: the old node goes, a new one comes.
        const to = lists[this.int(lists.length)]!
        if (pick.list.length > 0 && to.list !== pick.list) {
          const [moved] = pick.list.splice(this.int(pick.list.length), 1)
          const inside = (spec: Spec): boolean =>
            spec.kids === to.list || spec.kids.some(inside)
          if (inside(moved!)) {
            pick.list.push(moved!)
          } else {
            to.list.push(moved!)
          }
        }
        break
      }
      case 7:
        // A container becomes a leaf or the other way: same key, new type.
        any.kind = LEAVES[this.int(LEAVES.length)]!
        any.kids = []
        break
      default:
        // Nothing: a re-render that draws the same thing.
        break
    }
  }

  element(): ReactElement {
    return <Group>{this.roots.map((root) => render(root, true))}</Group>
  }
}

/**
 * `top` marks a root: only those take an opacity. Two in one chain with one
 * animated is the case the compiler warns about and freezes at whichever
 * commit last wrote the node, which is every commit for a whole program and
 * only that node's own for a retained one - so the two would rightly differ.
 */
function render(spec: Spec, top = false): ReactElement {
  const fill = spec.c % 3 === 0 ? undefined : COLORS[spec.c % COLORS.length]
  const { x, y } = spec
  switch (spec.kind) {
    case 'group':
      return (
        <Group
          key={spec.id}
          transform={[{ translateX: x }, { translateY: y }]}
          color={
            spec.c % 5 === 0 ? COLORS[(spec.c >> 3) % COLORS.length] : undefined
          }
          opacity={
            !top
              ? undefined
              : spec.c % 8 === 0
                ? (spec.fade as unknown as number)
                : spec.c % 4 === 0
                  ? 0.6
                  : undefined
          }
          picture={spec.c % 7 === 0}
          layer={spec.c % 11 === 0}
          clip={
            spec.c % 13 === 0
              ? { x: 0, y: 0, width: 140, height: 140, r: 12 }
              : undefined
          }
        >
          {spec.kids.map((kid) => render(kid))}
        </Group>
      )
    case 'mask':
      return (
        <Group key={spec.id} transform={[{ translateX: x }, { translateY: y }]}>
          <Mask
            mode={spec.c % 2 === 0 ? 'alpha' : 'luminance'}
            mask={
              <Circle cx={80} cy={80} r={40 + (spec.c % 40)} color="#ffffff" />
            }
          >
            {spec.kids.map((kid) => render(kid))}
          </Mask>
        </Group>
      )
    case 'rect':
      return (
        <Rect
          key={spec.id}
          x={at(spec, x)}
          y={y}
          width={40}
          height={24}
          color={fill}
        />
      )
    case 'rrect':
      return (
        <RoundedRect
          key={spec.id}
          x={at(spec, x)}
          y={y}
          width={40}
          height={24}
          r={6}
          color={fill}
        />
      )
    case 'circle':
      return (
        <Circle
          key={spec.id}
          cx={at(spec, x)}
          cy={y}
          r={14}
          color={fill}
          style={spec.c % 2 === 0 ? 'stroke' : 'fill'}
          strokeWidth={3}
        />
      )
    case 'path':
      return (
        <Path
          key={spec.id}
          path={`M${x} ${y} C${x + 20} ${y - 20} ${x + 40} ${y + 20} ${x + 60} ${y} L${x + 60} ${y + 20} L${x} ${y + 20} Z`}
          color={fill}
        />
      )
    case 'text':
      return (
        <Text
          key={spec.id}
          x={at(spec, x)}
          y={y}
          text={`node ${spec.id} ${spec.c}`}
          fontSize={14}
          color={fill}
        />
      )
    default:
      return (
        <Line
          key={spec.id}
          x1={x}
          y1={y}
          x2={x + 50}
          y2={y}
          color={fill}
          strokeWidth={3}
        />
      )
  }
}

const out = process.argv[2]
if (out == null) {
  throw new Error('usage: fuzz.tsx <outDir> [seeds] [commits]')
}
const seeds = Number(process.argv[3] ?? 6)
const commits = Number(process.argv[4] ?? 120)
mkdirSync(out, { recursive: true })
for (let seed = 1; seed <= seeds; seed++) {
  const rand = mulberry(seed * 7919)
  const scene = new Scene(rand)
  const frames = (i: number): Frame => {
    if (i > 0) {
      const edits = 1 + Math.floor(rand() * 3)
      for (let e = 0; e < edits; e++) {
        scene.edit()
      }
      scene.tick()
    }
    return { element: scene.element() }
  }
  writeFileSync(join(out, `fuzz-${seed}.bin`), fixture(frames, commits))
}
console.log(`wrote ${seeds} fuzz fixtures of ${commits} commits to ${out}`)
