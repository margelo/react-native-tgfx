import React, { type ReactElement } from 'react'
import { Group } from '../../src/components/Group'
import {
  Circle,
  Line,
  Path,
  Rect,
  RoundedRect,
  Text,
} from '../../src/components/drawings'

/** What a scenario changes between commits. */
export interface SceneState {
  /** The highlighted item. */
  hot: number
  /** Bumped on a re-render that changes nothing drawn. */
  rev: number
  /** Extra items appended to one section. */
  extra: number
  /** Mixed into every shape's colour, so every node changes. */
  tint: number
}

export const START: SceneState = { hot: 0, rev: 0, extra: 0, tint: 0 }

const SECTIONS = 20
const PER_SECTION = 33
const COLORS = ['#2f6fed', '#e5484d', '#30a46c', '#f5a524', '#8e4ec6']
const WORDS = ['retained', 'mode', 'draws', 'only', 'what', 'changed', 'tgfx']

function color(index: number, tint: number): string {
  return COLORS[(index + tint) % COLORS.length]!
}

function shape(k: number, fill: string): ReactElement {
  switch (k % 4) {
    case 0:
      return <Rect x={0} y={0} width={22} height={14} color={fill} />
    case 1:
      return (
        <RoundedRect x={0} y={0} width={22} height={14} r={4} color={fill} />
      )
    case 2:
      return <Circle cx={8} cy={8} r={7} color={fill} />
    default:
      return (
        // Level on purpose: a slanted stroke is rasterised on the CPU every
        // frame in either mode, and at 165 of them that is all a frame measures.
        <Line x1={0} y1={7} x2={22} y2={7} color={fill} strokeWidth={2} />
      )
  }
}

function detail(k: number): ReactElement {
  switch (k % 3) {
    case 0:
      return (
        <Text
          x={0}
          y={26}
          text={`${WORDS[k % WORDS.length]} ${k}`}
          fontSize={9}
          color="#1c2024"
        />
      )
    case 1:
      return (
        <Path
          path={`M0 18 C6 ${14 + (k % 5)} 12 ${24 - (k % 5)} 22 18 L22 22 L0 22 Z`}
          color="#60646c"
        />
      )
    default:
      return (
        <Circle
          cx={11}
          cy={20}
          r={3}
          style="stroke"
          strokeWidth={1}
          color="#60646c"
        />
      )
  }
}

/** One positioned item: a group with a transform and two drawings, three nodes. */
function Item({ k, hot, tint }: { k: number; hot: boolean; tint: number }) {
  const col = k % PER_SECTION
  return (
    // A fresh array and fresh objects on every render, as app code writes it.
    <Group transform={[{ translateX: col * 30 }, { translateY: 4 }]}>
      {shape(k, hot ? '#000000' : color(k, tint))}
      {detail(k)}
    </Group>
  )
}

/**
 * About 2,000 nodes: 20 sections of 33 items, each item a transformed group
 * holding a shape and a label, a path or a ring.
 */
export function Mixed({ state }: { state: SceneState }): ReactElement {
  const sections: ReactElement[] = []
  for (let s = 0; s < SECTIONS; s++) {
    const count = PER_SECTION + (s === 7 ? state.extra : 0)
    const items: ReactElement[] = []
    for (let i = 0; i < count; i++) {
      const k = s * PER_SECTION + i
      items.push(<Item key={i} k={k} hot={k === state.hot} tint={state.tint} />)
    }
    sections.push(
      <Group key={s} transform={[{ translateY: s * 34 }]}>
        {items}
      </Group>
    )
  }
  return <Group>{sections}</Group>
}

export const MIXED_ITEMS = SECTIONS * PER_SECTION

const PARAGRAPH =
  'Each node keeps what the engine built from it until the node itself changes.'

/** 600 shaped paragraphs and one highlight bar that moves. */
export function TextHeavy({ state }: { state: SceneState }): ReactElement {
  const rows: ReactElement[] = []
  for (let i = 0; i < 600; i++) {
    rows.push(
      <Text
        key={i}
        x={8 + (i % 3) * 330}
        y={14 + Math.floor(i / 3) * 5}
        text={`${i} ${PARAGRAPH}`}
        fontSize={8}
        color="#1c2024"
      />
    )
  }
  return (
    <Group>
      <Rect
        x={0}
        y={(state.hot % 200) * 5}
        width={1000}
        height={5}
        color="#ffe58f"
      />
      {rows}
    </Group>
  )
}

/** A chart: a recorded static grid and series, and a crosshair that follows the finger. */
export function Chart({ state }: { state: SceneState }): ReactElement {
  const grid: ReactElement[] = []
  for (let i = 0; i < 1500; i++) {
    const x = (i % 150) * 6.6
    const y = Math.floor(i / 150) * 100
    grid.push(
      <Line
        key={i}
        x1={x}
        y1={y}
        x2={x}
        y2={y + 96}
        color="#d9d9e0"
        strokeWidth={1}
      />
    )
  }
  const series: ReactElement[] = []
  for (let s = 0; s < 300; s++) {
    let d = `M0 ${500 + Math.sin(s) * 300}`
    for (let p = 1; p <= 24; p++) {
      d += ` L${p * 41} ${500 + Math.sin(s + p * 0.4) * 300}`
    }
    series.push(
      <Path
        key={s}
        path={d}
        style="stroke"
        strokeWidth={1}
        color={COLORS[s % COLORS.length]}
      />
    )
  }
  const x = (state.hot * 7) % 1000
  return (
    <Group>
      <Group picture>
        {grid}
        {series}
      </Group>
      <Line x1={x} y1={0} x2={x} y2={1000} color="#000000" strokeWidth={1} />
      <Circle cx={x} cy={500} r={5} color="#e5484d" />
      <Text x={x + 8} y={490} text={`x = ${x}`} fontSize={12} color="#000000" />
    </Group>
  )
}

/**
 * 2,000 plain host elements with no component between them and the canvas:
 * the shape `<Canvas>` compiles without the reconciler.
 */
export function flatChildren(state: SceneState): ReactElement[] {
  const out: ReactElement[] = []
  for (let k = 0; k < 2000; k++) {
    const x = (k % 50) * 20
    const y = Math.floor(k / 50) * 25
    const fill = k === state.hot ? '#000000' : color(k, state.tint)
    out.push(
      k % 2 === 0 ? (
        <Rect key={k} x={x} y={y} width={16} height={16} color={fill} />
      ) : (
        <Circle key={k} cx={x + 8} cy={y + 8} r={8} color={fill} />
      )
    )
  }
  return out
}
