import type { HostComponent, ViewProps } from 'react-native'
import type { HybridView } from 'react-native-nitro-modules'
import { type TgfxView, TgfxViewComponent } from '../specs/TgfxView.nitro'

export type TgfxViewRef = TgfxView

export type TgfxViewProps = ViewProps & Pick<TgfxView, 'inHierarchy' | 'opaque'>

export type TgfxViewMethods = Omit<
  TgfxView,
  keyof HybridView | 'inHierarchy' | 'opaque'
>

/**
 * The raw Nitro host component for the native tgfx canvas. Most users render the
 * higher-level {@link Canvas} instead, but this is exported so advanced callers
 * can obtain a {@link TgfxViewRef} through `hybridRef` and call `setScene`,
 * `setValues` and the other native methods directly.
 */
export const TgfxNativeView: HostComponent<
  TgfxViewProps & { hybridRef?: (ref: TgfxViewRef) => void }
> = TgfxViewComponent
