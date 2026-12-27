import type { HybridObject } from 'nitro-core'
import {
  createElement,
  useImperativeHandle,
  useRef,
  type ReactElement,
  type Ref,
} from 'react'
import {
  registerView,
  viewPropsSetters,
  type SharedViewProps,
} from 'nitro-ui-renderer'
import {
  TgfxView,
  type TgfxViewMethods,
  type TgfxViewProps as TgfxHybridViewProps,
} from '../specs/TgfxView.nitro'

export type TgfxViewProps = TgfxHybridViewProps &
  Omit<SharedViewProps, 'children'>

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    TgfxView: { view: TgfxView; props: TgfxViewProps }
  }
}

const TgfxHostView = registerView('TgfxView', () => new TgfxView(), {
  ...viewPropsSetters,
  inHierarchy: (view, inHierarchy) => {
    view.inHierarchy = inHierarchy
  },
  opaque: (view, opaque) => {
    view.opaque = opaque
  },
})

export type { TgfxViewMethods }

export type TgfxViewRef = HybridObject & TgfxHybridViewProps & TgfxViewMethods

const views = new WeakMap<HybridObject, TgfxView>()

function refOf(view: TgfxView): TgfxViewRef {
  const ref: TgfxViewRef = {
    toString: () => view.toString(),
    equals: (other) => view.equals(views.get(other) ?? other),
    dispose: () => view.dispose(),
    get inHierarchy(): boolean {
      return view.inHierarchy
    },
    set inHierarchy(inHierarchy: boolean) {
      view.inHierarchy = inHierarchy
    },
    get opaque(): boolean {
      return view.opaque
    },
    set opaque(opaque: boolean) {
      view.opaque = opaque
    },
    setScene: (scene, strings, awaitValues) =>
      view.setScene(() => scene, strings, awaitValues),
    // A native build that predates retained mode has no such method. Leaving
    // it off the ref too is what makes <Canvas retained> send whole programs.
    setRetainedScene:
      (view as Partial<TgfxView>).setRetainedScene == null
        ? undefined
        : (delta, strings, awaitValues) =>
            view.setRetainedScene(() => delta, strings, awaitValues),
    invalidate: () => view.invalidate(),
    setValues: (values) => view.setValues(values),
    bindValues: (values) => view.bindValues(() => values),
    pushValues: () => view.pushValues(),
    setStringValues: (indices, values) => view.setStringValues(indices, values),
    setViewport: (viewport) => view.setViewport(viewport),
    setColorSpace: (colorSpace) => view.setColorSpace(colorSpace),
    hitTest: (x, y, precise) => view.hitTest(x, y, precise),
    snapshot: async (options) => {
      const snapshot = await view.snapshot(options)
      return {
        data: snapshot.data(),
        width: snapshot.width,
        height: snapshot.height,
        format: snapshot.format,
      }
    },
    save: (path, options) => view.save(path, options),
  }
  views.set(ref, view)
  return ref
}

export function TgfxNativeView({
  ref,
  ...props
}: TgfxViewProps & { ref?: Ref<TgfxViewRef> }): ReactElement {
  const view = useRef<TgfxView | null>(null)
  useImperativeHandle(ref, () => {
    if (view.current == null) {
      throw new Error('[tgfx] the native canvas view was not created')
    }
    return refOf(view.current)
  }, [])
  return createElement(TgfxHostView, { ...props, ref: view })
}
