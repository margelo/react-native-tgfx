import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { propsEqual } from './propsEqual'
import { createNode, NodeType, type Node, type NodeTypeName } from './types'

const HOST_TYPES = new Set<string>(Object.values(NodeType))

/// The React key each keyed element carried. Beside the node, not on it: a
/// direct node and a reconciled one stay the same shape.
const KEYS = new WeakMap<Node, string>()

/**
 * Build the host-node tree straight from React elements, skipping the
 * reconciler.
 *
 * The reconciler exists so `<Canvas>` composes like real React - function
 * components, `.map()`, hooks and context all expand. That costs a fiber per
 * node per commit, which on a 400-object animation is the JS thread's largest
 * single expense (measured at ~52% of a core, against nitro-thor's 17.8% for
 * its whole JS thread, because thor reads `child.props` directly and never
 * mounts anything).
 *
 * Most scenes are just shape elements, and those need none of that machinery.
 * Returns null the moment anything is not a plain host element - a function
 * component, a raw string, a portal - and the caller falls back to the
 * reconciler, so composition keeps working exactly as before.
 */
export function directNodes(children: ReactNode): Node[] | null {
  const out: Node[] = []
  let ok = true
  Children.forEach(children, (child) => {
    if (!ok) {
      return
    }
    if (child == null || typeof child === 'boolean') {
      return
    }
    // A keyed `.map()` wraps items in a Fragment, which adds no node - splice its children in.
    if (isValidElement(child) && child.type === Fragment) {
      const inner = directNodes(
        (child.props as { children?: ReactNode }).children
      )
      if (inner === null) {
        ok = false
        return
      }
      for (let i = 0; i < inner.length; i++) {
        out.push(inner[i]!)
      }
      return
    }
    const node = toNode(child)
    if (node === null) {
      ok = false
      return
    }
    out.push(node)
  })
  return ok ? out : null
}

function toNode(child: ReactNode): Node | null {
  if (!isValidElement(child)) {
    return null
  }
  const type = child.type
  if (typeof type !== 'string' || !HOST_TYPES.has(type)) {
    return null
  }
  const props = child.props as Record<string, unknown>
  const node = createNode(type as NodeTypeName, props)
  if (child.key != null) {
    KEYS.set(node, child.key)
  }
  const nested = props.children as ReactNode
  if (nested != null) {
    const kids = directNodes(nested)
    if (kids === null) {
      return null
    }
    node.children = kids
  }
  return node
}

/**
 * Carry the previous tree's identity into a freshly built one, for a retained
 * canvas.
 *
 * `directNodes` builds every node anew on each render, which is what makes it
 * cheap and also what makes every commit look like a different scene. Here each
 * new node is matched to the one it replaces - by key where the element had
 * one, by position otherwise - and takes its lineage id. A node whose props
 * and children all came through unchanged is not replaced at all: the previous
 * object goes back into the tree, and the retained compiler skips the whole
 * subtree on sight.
 *
 * Returns `prev` itself when nothing under it changed.
 */
export function reuseNodes(next: Node[], prev: Node[]): Node[] {
  let keyed: Map<string, Node> | null = null
  let same = next.length === prev.length
  for (let i = 0; i < next.length; i++) {
    const node = next[i]!
    const key = KEYS.get(node)
    const old = prev[i]
    let match: Node | undefined
    if (old !== undefined && KEYS.get(old) === key) {
      // In place: a list that did not reorder never builds the key map.
      match = old
    } else if (key !== undefined) {
      if (keyed === null) {
        keyed = new Map()
        for (const from of prev) {
          const fromKey = KEYS.get(from)
          if (fromKey !== undefined) {
            keyed.set(fromKey, from)
          }
        }
      }
      match = keyed.get(key)
    }
    if (match === undefined || match.type !== node.type) {
      same = false
      continue
    }
    const children =
      node.children.length === 0 && match.children.length === 0
        ? match.children
        : reuseNodes(node.children, match.children)
    if (children === match.children && propsEqual(match.props, node.props)) {
      next[i] = match
    } else {
      node.children = children
      node.id = match.id ?? 0
    }
    same = same && next[i] === prev[i]
  }
  return same ? prev : next
}
