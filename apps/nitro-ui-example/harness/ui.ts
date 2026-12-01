export interface ElementReference {
  id: string
}

export interface Screenshot {
  data: Uint8Array
  width: number
  height: number
}

export interface Target {
  readRaw: () => Promise<Screenshot> | null
  savePng: (path: string) => Promise<void>
  press: (() => void) | undefined
}

const targets = new Map<string, Target>()

export function registerTarget(id: string, target: Target): () => void {
  targets.set(id, target)
  return () => {
    if (targets.get(id) === target) targets.delete(id)
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(() => resolve(), ms))

export const screen = {
  async findByTestId(id: string): Promise<ElementReference> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (targets.has(id)) return { id: id }
      await sleep(50)
    }
    throw new Error(`No element with testID "${id}" was mounted`)
  },

  queryByTestId(id: string): ElementReference | null {
    return targets.has(id) ? { id: id } : null
  },

  async screenshot(element: ElementReference): Promise<Screenshot | null> {
    const pending = targets.get(element.id)?.readRaw()
    return pending == null ? null : pending
  },

  async save(element: ElementReference, path: string): Promise<void> {
    const target = targets.get(element.id)
    if (target === undefined) throw new Error(`"${element.id}" went away before it was saved`)
    await target.savePng(path)
  },
}

export const userEvent = {
  async press(element: ElementReference): Promise<void> {
    const press = targets.get(element.id)?.press
    if (press === undefined) throw new Error(`"${element.id}" cannot be pressed`)
    press()
  },
}
