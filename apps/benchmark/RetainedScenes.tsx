// Whole programs against `<Canvas retained>`: the scenes of
// packages/tgfx-core/bench/retained, laid out for a phone. Every scene commits
// from React while a UI-thread rotation runs, so the canvas draws at the panel
// rate and Present FPS shows what a commit costs the frames around it.
//
//   ret-select  ~2,000 nodes, the highlighted item moves on every frame
//   ret-tap     four commits a second
//   ret-all     every colour changes on every frame
//   ret-noop    re-rendered on every frame with nothing changed
//   ret-text    600 shaped paragraphs, a highlight bar moves on every frame
//   ret-chart   1,500 lines and 300 paths in a picture, a crosshair moves
//   ret-direct  2,000 plain shapes as the canvas's own children
//
// `<scene>-idle` is the same scene with no commit at all: what it costs to draw.
import React, { useEffect, useLayoutEffect, useState, type ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { Canvas, Circle, Fill, Group, Line, Path, Rect, RoundedRect, Text } from 'react-native-tgfx';

import { H, W } from './layout';

// Hermes has it; this app's TypeScript config does not declare it.
declare const performance: { now(): number };

const COMMITTING = ['ret-select', 'ret-tap', 'ret-all', 'ret-noop', 'ret-text', 'ret-chart', 'ret-direct'];
export const RET_SCENES: readonly string[] = [
  ...COMMITTING,
  'ret-select-idle',
  'ret-text-idle',
  'ret-chart-idle',
  'ret-direct-idle',
];

/** React commits of the scene since the last tick, and the JS time they took. */
export const retStats = { commits: 0, ms: 0 };

const PAPER = '#f4f5f7';
const TOP = 70;
const SECTIONS = 20;
const PER_SECTION = 33;
const PER_ROW = 11;
const MIXED_ITEMS = SECTIONS * PER_SECTION;
const COLORS = ['#2f6fed', '#e5484d', '#30a46c', '#f5a524', '#8e4ec6'];
const WORDS = ['retained', 'mode', 'draws', 'only', 'what', 'changed', 'tgfx'];

function color(index: number, tint: number): string {
  return COLORS[(index + tint) % COLORS.length];
}

function shape(k: number, fill: string): ReactElement {
  switch (k % 4) {
    case 0:
      return <Rect x={0} y={0} width={22} height={14} color={fill} />;
    case 1:
      return <RoundedRect x={0} y={0} width={22} height={14} r={4} color={fill} />;
    case 2:
      return <Circle cx={8} cy={8} r={7} color={fill} />;
    default:
      return <Line x1={0} y1={7} x2={22} y2={7} color={fill} strokeWidth={2} />;
  }
}

function detail(k: number): ReactElement {
  switch (k % 3) {
    case 0:
      return <Text x={0} y={26} text={`${WORDS[k % WORDS.length]} ${k}`} fontSize={9} color="#1c2024" />;
    case 1:
      return <Path path={`M0 18 C6 ${14 + (k % 5)} 12 ${24 - (k % 5)} 22 18 L22 22 L0 22 Z`} color="#60646c" />;
    default:
      return <Circle cx={11} cy={20} r={3} style="stroke" strokeWidth={1} color="#60646c" />;
  }
}

// One positioned item: a group with a transform and two drawings, three nodes.
function Item({ k, hot, tint }: { k: number; hot: boolean; tint: number }) {
  const i = k % PER_SECTION;
  return (
    // A fresh array and fresh objects on every render, as app code writes it.
    <Group transform={[{ translateX: (i % PER_ROW) * 30 }, { translateY: 4 + Math.floor(i / PER_ROW) * 34 }]}>
      {shape(k, hot ? '#000000' : color(k, tint))}
      {detail(k)}
    </Group>
  );
}

// About 2,000 nodes: 20 sections of 33 items, two sections across.
function Mixed({ hot, tint }: { hot: number; tint: number }) {
  const sections: ReactElement[] = [];
  for (let s = 0; s < SECTIONS; s++) {
    const items: ReactElement[] = [];
    for (let i = 0; i < PER_SECTION; i++) {
      const k = s * PER_SECTION + i;
      items.push(<Item key={i} k={k} hot={k === hot} tint={tint} />);
    }
    sections.push(
      <Group key={s} transform={[{ translateX: (s % 2) * 330 }, { translateY: Math.floor(s / 2) * 102 }]}>
        {items}
      </Group>
    );
  }
  return <Group transform={[{ translateY: TOP }, { scale: W / 660 }]}>{sections}</Group>;
}

const PARAGRAPH = 'Each node keeps what the engine built from it until the node itself changes.';

// 600 shaped paragraphs in two columns and one highlight bar that moves.
function TextHeavy({ hot }: { hot: number }) {
  const rows: ReactElement[] = [];
  for (let i = 0; i < 600; i++) {
    rows.push(
      <Text
        key={i}
        x={8 + (i % 2) * 330}
        y={14 + Math.floor(i / 2) * 4}
        text={`${i} ${PARAGRAPH}`}
        fontSize={8}
        color="#1c2024"
      />
    );
  }
  return (
    <Group transform={[{ translateY: TOP }, { scale: W / 660 }]}>
      <Rect x={0} y={(hot % 300) * 4} width={660} height={4} color="#ffe58f" />
      {rows}
    </Group>
  );
}

// A chart: a recorded static grid and series, and a crosshair that moves.
function Chart({ hot }: { hot: number }) {
  const grid: ReactElement[] = [];
  for (let i = 0; i < 1500; i++) {
    const x = (i % 150) * 6.6;
    const y = Math.floor(i / 150) * 100;
    grid.push(<Line key={i} x1={x} y1={y} x2={x} y2={y + 96} color="#d9d9e0" strokeWidth={1} />);
  }
  const series: ReactElement[] = [];
  for (let s = 0; s < 300; s++) {
    let d = `M0 ${500 + Math.sin(s) * 300}`;
    for (let p = 1; p <= 24; p++) {
      d += ` L${p * 41} ${500 + Math.sin(s + p * 0.4) * 300}`;
    }
    series.push(<Path key={s} path={d} style="stroke" strokeWidth={1} color={COLORS[s % COLORS.length]} />);
  }
  const x = (hot * 7) % 1000;
  return (
    <Group transform={[{ translateY: TOP }, { scale: W / 1000 }]}>
      <Group picture>
        {grid}
        {series}
      </Group>
      <Line x1={x} y1={0} x2={x} y2={1000} color="#000000" strokeWidth={1} />
      <Circle cx={x} cy={500} r={5} color="#e5484d" />
      <Text x={x + 8} y={490} text={`x = ${x}`} fontSize={12} color="#000000" />
    </Group>
  );
}

// 2,000 plain host elements with no component between them and the canvas:
// the shape `<Canvas>` compiles without the reconciler.
function plainShapes(hot: number): ReactElement[] {
  const out: ReactElement[] = [];
  const cw = W / 40;
  const ch = (H - TOP - 20) / 50;
  const size = cw * 0.8;
  for (let k = 0; k < 2000; k++) {
    const x = (k % 40) * cw;
    const y = TOP + Math.floor(k / 40) * ch;
    const fill = k === hot ? '#000000' : color(k, 0);
    out.push(
      k % 2 === 0 ? (
        <Rect key={k} x={x} y={y} width={size} height={size} color={fill} />
      ) : (
        <Circle key={k} cx={x + size / 2} cy={y + size / 2} r={size / 2} color={fill} />
      )
    );
  }
  return out;
}

// Rendered by tgfx's reconciler. The layout effect runs in the commit, after
// the scene was compiled and handed to the view, so the clock covers the
// render of the scene, the commit and the compile.
function Scene({ scene, step }: { scene: string; step: number }) {
  const started = performance.now();
  useLayoutEffect(() => {
    retStats.commits += 1;
    retStats.ms += performance.now() - started;
  });
  switch (scene) {
    case 'ret-text':
      return <TextHeavy hot={step} />;
    case 'ret-chart':
      return <Chart hot={step} />;
    case 'ret-all':
      return <Mixed hot={0} tint={step} />;
    case 'ret-noop':
      return <Mixed hot={0} tint={0} />;
    default:
      return <Mixed hot={step % MIXED_ITEMS} tint={0} />;
  }
}

// The step every scene is drawn from. Held at 0 while the runner takes its
// still, then bumped on every frame, or `perSecond` times a second; never when
// `perSecond` is negative.
function useSteps(perSecond: number): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    let alive = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    const loop = () => {
      if (!alive) return;
      setStep(s => s + 1);
      requestAnimationFrame(loop);
    };
    const start = setTimeout(() => {
      if (perSecond < 0) return;
      if (perSecond > 0) {
        interval = setInterval(() => setStep(s => s + 1), 1000 / perSecond);
      } else {
        requestAnimationFrame(loop);
      }
    }, 3500);
    return () => {
      alive = false;
      clearTimeout(start);
      clearInterval(interval);
    };
  }, [perSecond]);
  return step;
}

export function RetainedBench({
  scene,
  retained,
  view,
  t,
}: {
  scene: string;
  retained: boolean;
  view: 'surface' | 'texture';
  t: SharedValue<number>;
}) {
  const idle = scene.endsWith('-idle');
  const drawn = idle ? scene.slice(0, -'-idle'.length) : scene;
  const step = useSteps(idle ? -1 : drawn === 'ret-tap' ? 4 : 0);
  const direct = drawn === 'ret-direct';
  // The direct path compiles in the canvas's own effect, which runs before this one.
  const started = performance.now();
  useEffect(() => {
    if (!direct) return;
    retStats.commits += 1;
    retStats.ms += performance.now() - started;
  });
  // Always moving, on the UI thread: the canvas draws every frame in every scene.
  const spinner = (
    <Group transform={[{ rotate: t }]} origin={{ x: W - 28, y: 52 }}>
      <Rect x={W - 36} y={44} width={16} height={16} color="#e5484d" />
    </Group>
  );
  return (
    <Canvas
      style={StyleSheet.absoluteFill}
      opaque
      retained={retained}
      composite={view === 'texture' ? 'texture' : 'layer'}
    >
      <Fill color={PAPER} />
      {direct ? plainShapes(step % 2000) : <Scene scene={drawn} step={step} />}
      {spinner}
    </Canvas>
  );
}
