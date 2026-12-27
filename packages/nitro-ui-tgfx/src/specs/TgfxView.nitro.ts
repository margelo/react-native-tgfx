import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/TgfxView'
export * from '#nitro/TgfxSnapshot'

export interface TgfxViewProps {
  inHierarchy: boolean
  opaque: boolean
}

export interface NativeSnapshotOptions {
  format: string
  quality: number
  x: number
  y: number
  width: number
  height: number
  scale: number
}

export interface NativeSnapshot {
  data: ArrayBuffer
  width: number
  height: number
  format: string
}

export interface TgfxViewMethods {
  setScene(scene: ArrayBuffer, strings: string[], awaitValues?: boolean): void
  /** `<Canvas retained>`'s deltas. Absent on a native build that predates them. */
  setRetainedScene?(
    delta: ArrayBuffer,
    strings: string[],
    awaitValues?: boolean
  ): void
  invalidate(): void
  setValues(values: number[]): void
  bindValues(values: ArrayBuffer): void
  pushValues(): boolean
  setStringValues(indices: number[], values: string[]): void
  setViewport(viewport: number[]): void
  setColorSpace(colorSpace: string): void
  hitTest(x: number, y: number, precise: boolean): number[]
  snapshot(options: NativeSnapshotOptions): Promise<NativeSnapshot>
  save(path: string, options: NativeSnapshotOptions): Promise<void>
}

@iOS({ language: 'swift', allowMultipleImplementations: true })
@Android({ language: 'kotlin', allowMultipleImplementations: true })
export declare class TgfxSnapshot extends HybridObject {
  readonly width: number
  readonly height: number
  readonly format: string

  data(): ArrayBuffer
}

@iOS({ language: 'swift', implementation: { className: 'HybridTgfxView' } })
@Android({
  language: 'kotlin',
  implementation: { className: 'HybridTgfxView' },
})
export declare class TgfxView extends View implements TgfxViewProps {
  public constructor()

  inHierarchy: boolean
  opaque: boolean

  setScene(
    scene: () => ArrayBuffer,
    strings: string[],
    awaitValues?: boolean
  ): void
  setRetainedScene(
    delta: () => ArrayBuffer,
    strings: string[],
    awaitValues?: boolean
  ): void
  invalidate(): void
  setValues(values: number[]): void
  bindValues(values: () => ArrayBuffer): void
  pushValues(): boolean
  setStringValues(indices: number[], values: string[]): void
  setViewport(viewport: number[]): void
  setColorSpace(colorSpace: string): void
  hitTest(x: number, y: number, precise: boolean): number[]
  snapshot(options: NativeSnapshotOptions): Promise<TgfxSnapshot>
  save(path: string, options: NativeSnapshotOptions): Promise<void>
}
