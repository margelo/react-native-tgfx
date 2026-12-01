import React, { useCallback, useMemo } from 'react'
import { processColor, type SharedViewProps } from 'nitro-ui-renderer'
import type { NativeSnapshotOptions } from '../specs/TgfxView.nitro'
import { TgfxNativeView, type TgfxViewRef } from './TgfxNativeView'

export type { NativeSnapshotOptions, TgfxViewRef }

export interface CanvasViewProps {
  layout?: SharedViewProps['layout']
  style?: SharedViewProps['style']
}

const NO_VIEW_BACKGROUND = { background: undefined } as const

export function canvasBackground(props: CanvasViewProps): number | undefined {
  const value = props.style?.background
  if (value === undefined) {
    return undefined
  }
  const rgba = processColor(value)
  if ((rgba & 0xff) === 0) {
    return undefined
  }
  return (((rgba & 0xff) << 24) | (rgba >>> 8)) >>> 0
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
  const { layout, style } = viewProps
  const viewStyle = useMemo(
    () => (drawsBackground ? { ...style, ...NO_VIEW_BACKGROUND } : style),
    [style, drawsBackground]
  )
  const ref = useCallback(
    (view: TgfxViewRef | null) => {
      if (view != null) {
        onView(view)
      }
    },
    [onView]
  )
  return (
    <TgfxNativeView
      inHierarchy={inHierarchy}
      opaque={opaque}
      layout={layout}
      style={viewStyle}
      ref={ref}
    />
  )
}
