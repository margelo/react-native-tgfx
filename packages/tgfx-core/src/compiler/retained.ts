'worklet'

import { isNodeHandle, nodeInternals } from '../imperative'
import { NodeType, type Node } from '../reconciler/types'
import {
  KIND_OF,
  ROOT_CTX,
  writeCameraFrame,
  writeDrawing,
  writeGroup,
  writeMask,
  type CompileCtx,
  type CompileResult,
} from './compile'
import type { PaintInput } from './paint'
import { DELTA_RESET, Kind, ROOT_CHUNK, type SceneWriter } from './writer'

/**
 * Retained compile.
 *
 * `compileScene` writes the whole tree on every commit and the engine reads
 * the whole program back. Here each drawable node is a chunk of its own, with
 * its children written as references, and the engine keeps what it compiled
 * from each one. A commit then carries only the chunks that changed: the
 * engine re-reads those and leaves every other node - its parsed path, its
 * shaped text, its recorded picture - exactly as it was.
 *
 * What makes a chunk unchanged is the node object. The reconciler runs in
 * persistence mode, so a node that did not change is the same object as last
 * commit, and so is everything under it; `reuseNodes` gives the reconciler-free
 * path the same property. An unchanged node under an unchanged inherited paint
 * is skipped without being looked at, subtree included.
 */

/** What the compiler remembers about a chunk the engine holds. */
interface Entry {
  /** The node last written, or null to force the next visit to write it again. */
  node: Node | null
  /** The inherited paint and opacity it was written under, which are baked into its words. */
  ctx: CompileCtx
  /** Child chunk ids, in the order written. */
  kids: number[]
  slots: number[]
  stringSlots: number[]
  parent: number
  /** The commit that last listed this chunk under its parent. */
  seen: number
  /** Written on every commit: an imperative handle can change it with no new node. */
  hot: boolean
  /** How many chunks below this one are hot, so an unchanged subtree still gets walked to them. */
  hotBelow: number
}

const NONE: number[] = []

/** The compiler's side of a retained canvas: which chunks the engine holds. */
// Declared before the class: this file is a worklet file, where a function is
// captured by value when its user is defined, so nothing here may be used before
// its own definition.
function newEntry(parent: number): Entry {
  return {
    node: null,
    ctx: ROOT_CTX,
    kids: NONE,
    slots: NONE,
    stringSlots: NONE,
    parent,
    seen: 0,
    hot: false,
    hotBelow: 0,
  }
}

export class RetainedScene {
  readonly entries = new Map<number, Entry>()
  commit = 0
  /** Chunk ids start above the root's. */
  nextId = ROOT_CHUNK + 1
  /** The next delta tells the engine to drop what it holds first. */
  reset = true
  /** The last commit changed nothing, so there is nothing to send. */
  empty = false
  /** The root list as last sent: an unchanged commit is recognised by it alone. */
  rootWords = new Float64Array(0)
  // Scratch for one compile.
  current = ROOT_CHUNK
  kids: number[] = []
  readonly deleted: number[] = []
  readonly queue: Job[] = []

  constructor() {
    this.entries.set(ROOT_CHUNK, newEntry(-1))
  }

  /**
   * Send everything again on the next commit - a new native view holds nothing.
   * Lineage ids and value slots are kept, so the animation driver's slot table
   * does not move under it.
   */
  resync(): void {
    this.reset = true
    this.rootWords = new Float64Array(0)
    for (const entry of this.entries.values()) {
      entry.node = null
    }
  }
}

interface Job {
  node: Node
  id: number
  ctx: CompileCtx
  path: number[]
  /** False for an unchanged chunk that is only walked to reach the hot ones below it. */
  write: boolean
}

function samePaint(a: PaintInput, b: PaintInput): boolean {
  if (a === b) {
    return true
  }
  for (const key in a) {
    if (a[key as keyof PaintInput] !== b[key as keyof PaintInput]) {
      return false
    }
  }
  for (const key in b) {
    if (!(key in a)) {
      return false
    }
  }
  return true
}

/**
 * Whether a chunk written under `a` reads the same under `b`. Field by field:
 * a group that was itself re-written merges a fresh paint object for its
 * children even when nothing in it moved.
 */
function sameCtx(a: CompileCtx, b: CompileCtx): boolean {
  return a === b || (a.opacity === b.opacity && samePaint(a.paint, b.paint))
}

function addHot(scene: RetainedScene, from: number, by: number): void {
  let at = from
  while (at >= 0) {
    const entry = scene.entries.get(at)
    if (entry === undefined) {
      return
    }
    entry.hotBelow += by
    at = entry.parent
  }
}

/** Forget a chunk and everything under it, and queue the ids for the engine to drop. */
function release(scene: RetainedScene, w: SceneWriter, root: number): void {
  const top = scene.entries.get(root)
  if (top === undefined) {
    return
  }
  const lost = (top.hot ? 1 : 0) + top.hotBelow
  if (lost > 0) {
    addHot(scene, top.parent, -lost)
  }
  const stack = [root]
  while (stack.length > 0) {
    const id = stack.pop()!
    const entry = scene.entries.get(id)
    if (entry === undefined) {
      continue
    }
    scene.entries.delete(id)
    scene.deleted.push(id)
    w.releaseSlots(entry.slots, entry.stringSlots)
    for (let i = 0; i < entry.kids.length; i++) {
      stack.push(entry.kids[i]!)
    }
  }
}

/** One child of the chunk being written or walked: note it, and queue it if it needs a visit. */
function visit(
  scene: RetainedScene,
  w: SceneWriter,
  node: Node,
  ctx: CompileCtx | null,
  index: number
): number {
  let id = node.id ?? 0
  if (id === 0) {
    id = scene.nextId++
    node.id = id
  }
  let entry = scene.entries.get(id)
  if (entry === undefined) {
    entry = newEntry(scene.current)
    scene.entries.set(id, entry)
  } else if (entry.seen === scene.commit && entry.parent !== scene.current) {
    // One node object in two places: the second gets a lineage of its own.
    id = scene.nextId++
    entry = newEntry(scene.current)
    scene.entries.set(id, entry)
  }
  entry.seen = scene.commit
  entry.parent = scene.current
  // A walk has no context of its own to offer: the chunk's stands.
  const under = ctx ?? entry.ctx
  const unchanged =
    entry.node === node && !entry.hot && sameCtx(entry.ctx, under)
  if (!unchanged || entry.hotBelow > 0) {
    scene.queue.push({
      node,
      id,
      ctx: under,
      path: [...w.pathStack, index],
      write: !unchanged,
    })
  }
  return id
}

/// The recursive edge compile.ts's writers take: each drawable child becomes a
/// reference, and its own chunk is written later if it changed.
function writeRefs(w: SceneWriter, nodes: Node[], ctx: CompileCtx): number {
  const scene = w.scene as RetainedScene
  let count = 0
  for (const node of nodes) {
    if (KIND_OF[node.type] === undefined) {
      continue
    }
    const id = visit(scene, w, node, ctx, count)
    w.push(Kind.Ref)
    w.push(id)
    scene.kids.push(id)
    count++
  }
  return count
}

function walkList(scene: RetainedScene, w: SceneWriter, nodes: Node[]): void {
  let count = 0
  for (const node of nodes) {
    if (KIND_OF[node.type] === undefined) {
      continue
    }
    visit(scene, w, node, null, count)
    count++
  }
}

/** An unchanged chunk's children, visited under the contexts they already hold. */
function walk(scene: RetainedScene, w: SceneWriter, job: Job): void {
  const node = job.node
  scene.current = job.id
  w.pathStack.length = 0
  for (let i = 0; i < job.path.length; i++) {
    w.pathStack.push(job.path[i]!)
  }
  if (node.type === NodeType.Mask) {
    // The same two lists, in the same order and under the same path prefix, as writeMask.
    const source = node.children.find((c) => c.type === NodeType.MaskSource)
    w.pathStack.push(-1)
    walkList(scene, w, source?.children ?? [])
    w.pathStack.pop()
    walkList(
      scene,
      w,
      node.children.filter((c) => c.type !== NodeType.MaskSource)
    )
    return
  }
  walkList(scene, w, node.children)
}

/** Swap in a re-written chunk's children and slots, dropping what it no longer names. */
function settle(
  scene: RetainedScene,
  w: SceneWriter,
  entry: Entry,
  slots: number[],
  stringSlots: number[]
): void {
  const before = entry.kids
  entry.kids = scene.kids
  for (let i = 0; i < before.length; i++) {
    const kid = scene.entries.get(before[i]!)
    // Its parent was just written and did not list it, so it left the tree.
    if (kid !== undefined && kid.seen !== scene.commit) {
      release(scene, w, before[i]!)
    }
  }
  // Retain before release: a slot both lists name must not touch zero in between.
  w.retainSlots(slots, stringSlots)
  w.releaseSlots(entry.slots, entry.stringSlots)
  entry.slots = slots
  entry.stringSlots = stringSlots
}

function write(scene: RetainedScene, w: SceneWriter, job: Job): void {
  const entry = scene.entries.get(job.id)!
  scene.current = job.id
  scene.kids = []
  w.pathStack.length = 0
  for (let i = 0; i < job.path.length; i++) {
    w.pathStack.push(job.path[i]!)
  }
  const refsBefore = w.refs.length
  w.beginChunk()
  let node = job.node
  const kind = KIND_OF[node.type]!
  // A `ref` can have written props since the last commit, and they sit over the element's.
  const ref = node.props.ref
  if (isNodeHandle(ref)) {
    w.refs.push(ref)
    w.refPaths.push({ path: job.path, ref })
    node = nodeInternals(ref).apply(node, w.reseed, w)
  }
  if (kind === Kind.Mask) {
    writeMask(w, node, job.ctx, writeRefs)
  } else if (kind === Kind.Group) {
    writeGroup(w, node, job.ctx, writeRefs)
  } else if (kind === Kind.CameraFrame) {
    writeCameraFrame(w, node, job.ctx, writeRefs)
  } else {
    writeDrawing(w, node, job.ctx, kind)
  }
  const { slots, stringSlots } = w.endChunk(job.id)
  settle(scene, w, entry, slots, stringSlots)
  entry.node = job.node
  entry.ctx = job.ctx
  // A handle on the node, or on a gradient or filter inside it, registered itself while it was written.
  const hot = w.refs.length > refsBefore
  if (hot !== entry.hot) {
    entry.hot = hot
    addHot(scene, entry.parent, hot ? 1 : -1)
  }
}

function sameWords(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

/**
 * Compile the changed part of a tree into a delta for
 * `TgfxView.setRetainedScene`. The result has `compileScene`'s shape: `values`
 * and `stringValues` are the whole slot tables, which outlive the commit, and
 * `buffer`/`strings` carry only the chunks written this time.
 */
export function compileRetained(
  roots: Node[],
  w: SceneWriter,
  scene: RetainedScene,
  reseed = true
): CompileResult {
  w.resetDelta()
  w.reseed = reseed
  w.scene = scene
  scene.commit++
  scene.deleted.length = 0
  scene.queue.length = 0

  // The root list is a chunk like any other: its body is a count and that many references.
  const root = scene.entries.get(ROOT_CHUNK)!
  scene.current = ROOT_CHUNK
  scene.kids = []
  w.beginChunk()
  const countAt = w.reserve()
  w.patch(countAt, writeRefs(w, roots, ROOT_CTX))
  const rootWords = w.chunkBody()
  const rootMoved = scene.reset || !sameWords(rootWords, scene.rootWords)
  if (rootMoved) {
    scene.rootWords = rootWords.slice()
    w.endChunk(ROOT_CHUNK)
  } else {
    // The same children in the same order: the engine's copy of the list stands.
    w.abandonChunk()
  }
  // The root list reads no slots; this drops the children it no longer names.
  settle(scene, w, root, NONE, NONE)

  // Last in, first out: a parent is always written before anything under it.
  while (scene.queue.length > 0) {
    const job = scene.queue.pop()!
    if (job.write) {
      write(scene, w, job)
    } else {
      walk(scene, w, job)
    }
  }

  const reset = scene.reset
  scene.reset = false
  scene.empty = !reset && w.chunks() === 0 && scene.deleted.length === 0
  return {
    buffer: w.finishDelta(reset ? DELTA_RESET : 0, scene.deleted),
    strings: w.strings,
    values: w.values,
    stringValues: w.stringValues,
    refs: w.refs,
    refPaths: w.refPaths,
  }
}
