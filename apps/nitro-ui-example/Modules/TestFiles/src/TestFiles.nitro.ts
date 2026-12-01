import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/TestFiles'

@iOS({ language: 'swift', implementation: { className: 'HybridTestFiles' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridTestFiles' } })
export declare class TestFiles extends HybridObject {
  public constructor()

  readonly directory: string

  writeBase64(name: string, base64: string): string

  writeText(name: string, contents: string): string

  readText(path: string): string

  size(path: string): number

  remove(path: string): void

  recreateActivity(): void

  setRootInWindow(inWindow: boolean): void
}
