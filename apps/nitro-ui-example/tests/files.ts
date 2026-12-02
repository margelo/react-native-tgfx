import { TestFiles } from '../Modules/TestFiles/src'
import { ASSETS } from './assets.generated'

export const files = new TestFiles()

export const CACHE_DIR = files.directory

export type AssetName = keyof typeof ASSETS

export function asset(name: AssetName): string {
  return `${CACHE_DIR}/${name}`
}

export function assetBase64(name: AssetName): string {
  return ASSETS[name]
}

export function writeAssets(): void {
  for (const [name, base64] of Object.entries(ASSETS)) files.writeBase64(name, base64)
}
