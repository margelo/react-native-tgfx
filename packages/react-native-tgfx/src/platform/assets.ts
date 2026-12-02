import { Image } from 'react-native'

export function resolveAssetSource(
  source: number
): { uri?: string } | undefined {
  return Image.resolveAssetSource(source) ?? undefined
}
