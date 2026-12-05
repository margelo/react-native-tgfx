import { expect, mock, test } from 'bun:test'

// No startMapper: what NitroUI, and React Native without Reanimated, look like.
mock.module('react-native-reanimated', () => ({}))

const { rect } = await import('../elements')
const { createHandle } = await import('../imperative')
const { Scene } = await import('../scene')

/**
 * A target that resolves value slots the way TgfxRenderer and AnimF do: the last
 * push survives setScene, and a patched word reads `values[slot]` when it is there.
 */
function nativeLike() {
  let words: number[] = []
  let values: number[] = []
  return {
    target: {
      setScene: (buffer: ArrayBuffer) => {
        const all = new Float64Array(buffer)
        words = Array.from(all.subarray(0, all[1]))
      },
      setValues: (next: number[]) => {
        values = next.slice()
      },
      setStringValues: () => {},
    },
    /** Every patched word, as the program carries it and as it would be drawn. */
    patched: () => {
      const start = words[2]!
      const literal: number[] = []
      const drawn: number[] = []
      for (let i = 0; i < words[start]!; i++) {
        const at = words[start + 1 + i * 2]!
        const slot = words[start + 2 + i * 2]!
        literal.push(words[at]!)
        drawn.push(slot < values.length ? values[slot]! : words[at]!)
      }
      return { literal, drawn }
    },
  }
}

function twoBoxes() {
  const first = createHandle()
  const second = createHandle()
  const a = rect({ ref: first, x: 1, y: 2, width: 3, height: 4 })
  const b = rect({ ref: second, x: 11, y: 12, width: 13, height: 14 })
  const native = nativeLike()
  const scene = Scene.create()
  scene.attach(native.target)
  scene.add(a)
  scene.add(b)
  scene.flush()
  return { scene, native, a, b, first, second }
}

test('a first write that adds a slot keeps earlier writes in place', () => {
  const { native, first, second } = twoBoxes()
  second.set({ x: 50 })
  // `opacity` has no slot yet, so this re-encodes and moves the second box's slots up.
  first.set({ opacity: 0.5 })
  const { literal, drawn } = native.patched()
  expect(drawn).toEqual(literal)
})

test('removing a node does not hand its values to the next one', () => {
  const { scene, native, a, second } = twoBoxes()
  second.set({ x: 50 })
  scene.remove(a)
  scene.flush()
  const { literal, drawn } = native.patched()
  expect(drawn).toEqual(literal)
})
