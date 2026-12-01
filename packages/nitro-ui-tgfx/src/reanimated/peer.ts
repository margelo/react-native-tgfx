import type {
  Reanimated,
  Synchronizable,
  Worklets,
} from '../../core/src/reanimated/types'

export type { Reanimated, Synchronizable, Worklets }

export function reanimated(): Reanimated {
  return {}
}

export function reanimatedInstalled(): boolean {
  return false
}

export function requireReanimated(
  feature: string,
  names: (keyof Reanimated)[]
): Reanimated {
  throw new Error(
    `[tgfx] ${feature} needs react-native-reanimated, which NitroUI does not support yet: it uses ${names.join(', ')}.`
  )
}

export function worklets(): Worklets {
  return {}
}
