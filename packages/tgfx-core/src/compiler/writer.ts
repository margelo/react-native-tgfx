'worklet'

import type { NodeHandle } from '../imperative'
import {
  isSharedValue,
  resolveNumber,
  resolveValue,
  type MaybeSharedValue,
} from './values'

/**
 * Writer for the binary draw-program the native engine consumes.
 *
 * The program is a flat `Float64Array` written in tree preorder, so compiling a
 * scene is a run of stores into one reused buffer - no intermediate objects and
 * no JSON. Strings (path data, text, image sources, shader source) are rare and
 * variable-width, so they travel beside the buffer in a string table and the
 * buffer holds their indices.
 *
 * Layout, in words:
 *
 *     [0] VERSION
 *     [1] total word count
 *     [2] first word of the slot-patch table
 *     [3..] node stream
 *     [patch table] count, then (wordIndex, slotIndex) pairs
 *
 * A field backed by a Reanimated SharedValue is written as 0 and recorded in the
 * patch table, so the engine knows which words to resolve against the live value
 * array each frame.
 *
 * After the numeric patch table sits the string-patch table (a count, then
 * (wordIndex, stringSlot) pairs): words whose string-table index is resolved
 * against the live string array pushed with `setStringValues`.
 */
// Every version and what it broke: docs/wire-format.md.
export const SCENE_VERSION = 31

/**
 * Encode a string table as a delta against the one the engine already holds:
 * element 0 is the number of leading entries it keeps, the rest replaces
 * everything after them. Entries carry the payloads that scale with content
 * rather than node count - path data, text, shader source - and they are
 * byte-identical across commits, so re-sending them costs a Nitro marshal, a
 * UTF-8 conversion and a full hash scan per commit for nothing. Images are not
 * among them: they travel as an integer handle.
 * Decoded by applyStringTable() in cpp/Scene/SceneStrings.hpp.
 */
export function packStringTable(prev: string[], next: string[]): string[] {
  let kept = 0
  while (
    kept < prev.length &&
    kept < next.length &&
    prev[kept] === next[kept]
  ) {
    kept++
  }
  const packed: string[] = [String(kept)]
  for (let i = kept; i < next.length; i++) {
    packed.push(next[i] as string)
  }
  return packed
}

export const Kind = {
  Group: 0,
  Rect: 1,
  RRect: 2,
  Oval: 3,
  Circle: 4,
  Line: 5,
  Path: 6,
  Image: 7,
  Text: 8,
  Fill: 9,
  TextPath: 10,
  CameraFrame: 11,
  Glyphs: 12,
  GroupLayer: 13,
  Mask: 14,
  Atlas: 15,
  Vertices: 16,
  Backdrop: 17,
  /// Retained deltas only: a child that is its own chunk, named by the id that follows.
  Ref: 18,
} as const

const HEADER_WORDS = 3

/// A retained delta's own header: version, total words, flags, chunk count.
const DELTA_HEADER_WORDS = 4
/// Per chunk: id, body words, patch pairs, string-patch pairs, first string, string count.
const CHUNK_HEADER_WORDS = 6
/** Delta flag: drop every chunk the engine holds before reading this one. */
export const DELTA_RESET = 1
/** The id of the chunk that lists the root nodes. */
export const ROOT_CHUNK = 0

/// What a freed slot holds until the next value takes it. Frozen, so a worklet
/// capture cannot redefine its key; falsy, so a mapper finds nothing to listen to.
const HOLE = Object.freeze({ value: 0 }) as MaybeSharedValue<unknown>
const STRING_HOLE = Object.freeze({ value: '' }) as MaybeSharedValue<string>

export class SceneWriter {
  private words = new Float64Array(4096)
  private n = HEADER_WORDS
  private readonly patches: number[] = []
  private readonly stringPatches: number[] = []
  readonly strings: string[] = []
  private readonly stringIds = new Map<string, number>()
  readonly values: MaybeSharedValue<unknown>[] = []
  readonly stringValues: MaybeSharedValue<string>[] = []
  readonly refs: NodeHandle[] = []
  /// Where each handled node sits in the drawn tree, so a native hit can be named.
  readonly refPaths: { path: number[]; ref: NodeHandle }[] = []
  readonly pathStack: number[] = []
  /// Slot values the driver last pushed, by SharedValue: a commit snapshots an
  /// animating value from here instead of reading it across runtimes.
  known: Map<object, number> | null = null
  /// The literal written for each resolved slot, so the next commit can reuse it.
  readonly literals: number[] = []
  /// Set when a UI-thread driver pushes every slot right after this commit: a
  /// mutable with no known value then keeps its fallback instead of a read that
  /// may hop to the UI runtime, and `unresolved` says the view must wait.
  deferUnknown = false
  unresolved = false
  reseed = true
  private readonly slots = new Map<object, number>()
  private readonly stringSlots = new Map<object, number>()
  /**
   * Retained mode: slots outlive a compile. A chunk the engine keeps holds the
   * slot indices it was read with, so a value keeps its index for as long as
   * any chunk draws from it, and the table is edited rather than rebuilt.
   */
  retained = false
  /// The retained compile in progress (a RetainedScene), where its writers can reach it.
  scene: unknown = null
  /// What patch word indices are relative to: 0, or the open chunk's first body word.
  private base = 0
  private chunkAt = -1
  private stringBase = 0
  private chunkCount = 0
  private chunkSeq = 0
  /// The slots the open chunk reads, once each; handed to whoever closes it.
  private chunkSlots: number[] = []
  private chunkStringSlots: number[] = []
  private readonly slotSeen: number[] = []
  private readonly stringSlotSeen: number[] = []
  private readonly slotRefs: number[] = []
  private readonly stringSlotRefs: number[] = []
  private readonly freeSlots: number[] = []
  private readonly freeStringSlots: number[] = []

  reset(): void {
    this.n = HEADER_WORDS
    this.base = 0
    this.stringBase = 0
    this.patches.length = 0
    this.stringPatches.length = 0
    this.strings.length = 0
    this.stringIds.clear()
    this.values.length = 0
    this.literals.length = 0
    this.unresolved = false
    this.stringValues.length = 0
    this.refs.length = 0
    this.refPaths.length = 0
    this.pathStack.length = 0
    this.slots.clear()
    this.stringSlots.clear()
  }

  /** Start a retained delta: everything a compile scratches, nothing a chunk still relies on. */
  resetDelta(): void {
    this.n = DELTA_HEADER_WORDS
    this.patches.length = 0
    this.stringPatches.length = 0
    this.strings.length = 0
    this.stringIds.clear()
    this.literals.length = 0
    this.unresolved = false
    this.refs.length = 0
    this.refPaths.length = 0
    this.pathStack.length = 0
    this.chunkCount = 0
    this.base = 0
  }

  /** Forget the retained slot tables, for a writer going back to whole programs. */
  dropSlots(): void {
    this.values.length = 0
    this.stringValues.length = 0
    this.slots.clear()
    this.stringSlots.clear()
    this.slotRefs.length = 0
    this.stringSlotRefs.length = 0
    this.freeSlots.length = 0
    this.freeStringSlots.length = 0
    this.slotSeen.length = 0
    this.stringSlotSeen.length = 0
  }

  /**
   * Open a chunk: one node's words, with its drawable children written as
   * `Kind.Ref` pairs rather than inline. Its patch tables and strings are its
   * own - word indices count from the chunk's first body word and string words
   * index only the strings this chunk interned - so the engine can keep the
   * chunk, and re-read it, without the commit it arrived in.
   */
  beginChunk(): void {
    this.chunkAt = this.n
    for (let i = 0; i < CHUNK_HEADER_WORDS; i++) {
      this.push(0)
    }
    this.base = this.n
    this.stringBase = this.strings.length
    this.stringIds.clear()
    this.chunkSeq++
    this.chunkSlots = []
    this.chunkStringSlots = []
  }

  /** Close the open chunk under `id`; returns the value and string slots it reads. */
  endChunk(id: number): { slots: number[]; stringSlots: number[] } {
    const body = this.n - this.base
    const patchPairs = this.patches.length / 2
    for (let i = 0; i < this.patches.length; i++) {
      this.push(this.patches[i]!)
    }
    const stringPatchPairs = this.stringPatches.length / 2
    for (let i = 0; i < this.stringPatches.length; i++) {
      this.push(this.stringPatches[i]!)
    }
    // After the pushes: one of them may have grown `words` into a new array.
    const at = this.chunkAt
    this.words[at] = id
    this.words[at + 1] = body
    this.words[at + 2] = patchPairs
    this.words[at + 3] = stringPatchPairs
    this.words[at + 4] = this.stringBase
    this.words[at + 5] = this.strings.length - this.stringBase
    this.patches.length = 0
    this.stringPatches.length = 0
    this.chunkCount++
    this.chunkAt = -1
    this.base = 0
    return { slots: this.chunkSlots, stringSlots: this.chunkStringSlots }
  }

  /** Take the open chunk back out of the delta: the engine already holds these words. */
  abandonChunk(): void {
    this.n = this.chunkAt
    this.patches.length = 0
    this.stringPatches.length = 0
    this.strings.length = this.stringBase
    this.chunkAt = -1
    this.base = 0
  }

  /** The open chunk's body so far, for a caller that wants to compare it. */
  chunkBody(): Float64Array {
    return this.words.subarray(this.base, this.n)
  }

  chunks(): number {
    return this.chunkCount
  }

  /** Close a retained delta: the ids the engine should drop, then the header. */
  finishDelta(flags: number, deleted: readonly number[]): ArrayBuffer {
    this.push(deleted.length)
    for (let i = 0; i < deleted.length; i++) {
      this.push(deleted[i]!)
    }
    this.words[0] = SCENE_VERSION
    this.words[1] = this.n
    this.words[2] = flags
    this.words[3] = this.chunkCount
    return this.words.buffer as ArrayBuffer
  }

  /** Count one more chunk reading each of these slots. */
  retainSlots(slots: readonly number[], stringSlots: readonly number[]): void {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!
      this.slotRefs[slot] = (this.slotRefs[slot] ?? 0) + 1
    }
    for (let i = 0; i < stringSlots.length; i++) {
      const slot = stringSlots[i]!
      this.stringSlotRefs[slot] = (this.stringSlotRefs[slot] ?? 0) + 1
    }
  }

  /** Count one chunk fewer; a slot nothing reads is freed for the next value. */
  releaseSlots(slots: readonly number[], stringSlots: readonly number[]): void {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!
      const left = (this.slotRefs[slot] ?? 0) - 1
      this.slotRefs[slot] = left
      if (left <= 0) {
        this.slots.delete(this.values[slot] as object)
        this.values[slot] = HOLE
        this.freeSlots.push(slot)
      }
    }
    for (let i = 0; i < stringSlots.length; i++) {
      const slot = stringSlots[i]!
      const left = (this.stringSlotRefs[slot] ?? 0) - 1
      this.stringSlotRefs[slot] = left
      if (left <= 0) {
        this.stringSlots.delete(this.stringValues[slot] as object)
        this.stringValues[slot] = STRING_HOLE
        this.freeStringSlots.push(slot)
      }
    }
    // Trailing holes go, so a scene that stopped animating pushes nothing.
    while (
      this.values.length > 0 &&
      this.values[this.values.length - 1] === HOLE
    ) {
      this.values.pop()
    }
    while (
      this.stringValues.length > 0 &&
      this.stringValues[this.stringValues.length - 1] === STRING_HOLE
    ) {
      this.stringValues.pop()
    }
  }

  push(value: number): void {
    if (this.n === this.words.length) {
      const grown = new Float64Array(this.words.length * 2)
      grown.set(this.words)
      this.words = grown
    }
    this.words[this.n++] = value
  }

  pushAnim(value: unknown, fallback = 0): void {
    if (isSharedValue(value)) {
      const slot = this.slot(value)
      this.patches.push(this.n - this.base, slot)
      const known = this.known?.get(value as object)
      if (known !== undefined) {
        this.literals[slot] ??= known
        this.push(known)
        return
      }
      if (
        this.deferUnknown &&
        typeof (value as { modify?: unknown }).modify === 'function'
      ) {
        this.unresolved = true
        this.push(fallback)
        return
      }
      // The literal is what native resolves against until the first setValues.
      const literal = resolveNumber(value, fallback)
      this.literals[slot] ??= literal
      this.push(literal)
      return
    }
    const n = Number(value ?? fallback)
    this.push(Number.isFinite(n) ? n : fallback)
  }

  reserve(): number {
    const at = this.n
    this.push(0)
    return at
  }

  patch(at: number, value: number): void {
    this.words[at] = value
  }

  pushString(value: string): void {
    let index = this.stringIds.get(value)
    if (index === undefined) {
      // A chunk's indices are its own, so they count from its first string.
      index = this.strings.length - this.stringBase
      this.strings.push(value)
      this.stringIds.set(value, index)
    }
    this.push(index)
  }

  /**
   * A string word that may be live: a SharedValue string gets a string slot the
   * engine resolves against `setStringValues` pushes; a plain value is interned
   * as usual. The literal written is the current value, so the program draws
   * correctly before the first push.
   */
  pushStringAnim(value: unknown): void {
    if (isSharedValue(value)) {
      this.stringPatches.push(this.n - this.base, this.stringSlot(value))
      this.pushString(String(resolveValue(value) ?? ''))
      return
    }
    this.pushString(String(value ?? ''))
  }

  hasSlot(value: MaybeSharedValue<unknown>): boolean {
    return this.slots.has(value as object)
  }

  hasStringSlot(value: MaybeSharedValue<unknown>): boolean {
    return this.stringSlots.has(value as object)
  }

  private slot(sv: MaybeSharedValue<unknown>): number {
    let index = this.slots.get(sv as object)
    if (index === undefined) {
      index = this.values.length
      // A freed slot first, so the table stays as long as its busiest moment.
      while (this.freeSlots.length > 0) {
        const free = this.freeSlots.pop()!
        if (free < this.values.length && this.values[free] === HOLE) {
          index = free
          break
        }
      }
      this.values[index] = sv
      this.slots.set(sv as object, index)
    }
    if (this.retained && this.slotSeen[index] !== this.chunkSeq) {
      this.slotSeen[index] = this.chunkSeq
      this.chunkSlots.push(index)
    }
    return index
  }

  private stringSlot(sv: MaybeSharedValue<unknown>): number {
    let index = this.stringSlots.get(sv as object)
    if (index === undefined) {
      index = this.stringValues.length
      while (this.freeStringSlots.length > 0) {
        const free = this.freeStringSlots.pop()!
        if (
          free < this.stringValues.length &&
          this.stringValues[free] === STRING_HOLE
        ) {
          index = free
          break
        }
      }
      this.stringValues[index] = sv as MaybeSharedValue<string>
      this.stringSlots.set(sv as object, index)
    }
    if (this.retained && this.stringSlotSeen[index] !== this.chunkSeq) {
      this.stringSlotSeen[index] = this.chunkSeq
      this.chunkStringSlots.push(index)
    }
    return index
  }

  finish(): ArrayBuffer {
    const patchStart = this.n
    this.push(this.patches.length / 2)
    for (const value of this.patches) {
      this.push(value)
    }
    this.push(this.stringPatches.length / 2)
    for (const value of this.stringPatches) {
      this.push(value)
    }
    this.words[0] = SCENE_VERSION
    this.words[1] = this.n
    this.words[2] = patchStart
    return this.words.buffer as ArrayBuffer
  }
}
