import React, { useMemo } from 'react'
import type { NativeSnapshotOptions } from '../specs/TgfxView.nitro'
import { TgfxNativeView, type TgfxViewRef } from './TgfxNativeView'

export type { NativeSnapshotOptions, TgfxViewRef }

export interface CanvasViewProps {
  style?: object
}

const NO_VIEW_BACKGROUND = { backgroundColor: 'transparent' } as const

/**
 * The last `backgroundColor` in a possibly nested style, or undefined. Flattened
 * here rather than through `StyleSheet` so the component pulls in no runtime.
 *
 * Only a string is taken. A `PlatformColor()` is an opaque object the scene
 * cannot encode, and a bare number is `0xRRGGBBAA` to React Native but
 * `0xAARRGGBB` to `<Fill>` - both are left to the platform view instead of
 * being guessed at.
 */
function backgroundOf(style: unknown): string | undefined {
  if (Array.isArray(style)) {
    // Last wins, and an entry that names the key at all settles it - even as undefined.
    for (let i = style.length - 1; i >= 0; i--) {
      const entry = style[i] as Record<string, unknown> | null | undefined
      if (
        entry != null &&
        !Array.isArray(entry) &&
        'backgroundColor' in entry
      ) {
        return backgroundOf(entry)
      }
      if (Array.isArray(entry)) {
        const found = backgroundOf(entry)
        if (found !== undefined) {
          return found
        }
      }
    }
    return undefined
  }
  const value = (style as { backgroundColor?: unknown } | null | undefined)
    ?.backgroundColor
  return typeof value === 'string' && value !== 'transparent'
    ? value
    : undefined
}

export function canvasBackground(props: CanvasViewProps): string | undefined {
  return backgroundOf(props.style)
}

export function TgfxCanvasView({
  inHierarchy,
  opaque,
  viewProps,
  drawsBackground,
  onView,
}: {
  inHierarchy: boolean
  opaque: boolean
  viewProps: CanvasViewProps
  drawsBackground: boolean
  onView: (ref: TgfxViewRef) => void
}): React.ReactElement {
  const { style } = viewProps
  const viewStyle = useMemo(
    () => (drawsBackground ? [style, NO_VIEW_BACKGROUND] : style),
    [style, drawsBackground]
  )
  return (
    <TgfxNativeView
      inHierarchy={inHierarchy}
      opaque={opaque}
      style={viewStyle}
      hybridRef={onView}
    />
  )
}
