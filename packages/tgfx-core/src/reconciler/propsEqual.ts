/// How many values one comparison may visit before it gives up and calls the
/// props different: a `vertices` array is not worth walking to save a clone.
const VALUE_BUDGET = 96
const MAX_VALUE_DEPTH = 4
const budget = { left: 0 }

/**
 * Two prop values that draw the same thing. Arrays and plain objects are
 * compared by content - `transform={[{ translateX: 10 }]}` and a gradient's
 * `start={{ x: 0, y: 0 }}` are new objects on every render and the same value
 * every time - and everything else by identity: a SharedValue (reading one can
 * hop runtimes), a node handle, an image, a typed array, a function.
 */
function sameValue(a: unknown, b: unknown, depth: number): boolean {
  if (a === b) {
    return true
  }
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null ||
    depth >= MAX_VALUE_DEPTH
  ) {
    // NaN is the one primitive that is not itself; a prop stuck at NaN must not clone forever.
    return a !== a && b !== b
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) {
      return false
    }
    budget.left -= a.length
    if (budget.left < 0) {
      return false
    }
    for (let i = 0; i < a.length; i++) {
      if (!sameValue(a[i], b[i], depth + 1)) {
        return false
      }
    }
    return true
  }
  const proto = Object.getPrototypeOf(a) as unknown
  if (
    (proto !== Object.prototype && proto !== null) ||
    Object.getPrototypeOf(b) !== proto ||
    (a as { _isReanimatedSharedValue?: unknown })._isReanimatedSharedValue ===
      true ||
    (b as { _isReanimatedSharedValue?: unknown })._isReanimatedSharedValue ===
      true
  ) {
    return false
  }
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  for (const key in x) {
    if (--budget.left < 0 || !sameValue(x[key], y[key], depth + 1)) {
      return false
    }
  }
  for (const key in y) {
    if (!(key in x)) {
      return false
    }
  }
  return true
}

/**
 * Whether two prop bags draw the same node. `children` is left out: it holds
 * React elements, new on every render, and the reconciler reports a changed
 * child on its own - through `keepChildren`, or through the child's own clone.
 */
export function propsEqual(
  a: Record<string, unknown>,
  b: Record<string, unknown>
): boolean {
  if (a === b) {
    return true
  }
  budget.left = VALUE_BUDGET
  let count = 0
  for (const key in a) {
    if (key === 'children') {
      continue
    }
    count++
    if (!sameValue(a[key], b[key], 0)) {
      return false
    }
  }
  for (const key in b) {
    if (key !== 'children' && --count < 0) {
      return false
    }
  }
  return count === 0
}
