import type { MaybeSharedValue } from '../compiler/values'

export interface Frame {
  timeSinceFirstFrame: number
}

/** The Reanimated bindings this package uses. Each is absent when it is not installed. */
export interface Reanimated {
  makeMutable?: <T>(value: T) => MaybeSharedValue<T>
  runOnJS?: <A extends unknown[]>(
    fn: (...args: A) => void
  ) => (...args: A) => void
  startMapper?: (worklet: () => void, deps: unknown[]) => number
  stopMapper?: (id: number) => void
  useSharedValue?: <T>(initial: T) => MaybeSharedValue<T>
  useFrameCallback?: (cb: (frame: Frame) => void) => unknown
}

export interface Synchronizable<T> {
  getBlocking(): T
  setBlocking(value: T): void
}

export interface Worklets {
  scheduleOnRN?: <A extends unknown[]>(
    fn: (...a: A) => void,
    ...args: A
  ) => void
  scheduleOnUI?: (worklet: () => void) => void
  createSynchronizable?: <T>(initial: T) => Synchronizable<T>
}
