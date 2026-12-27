import React from 'react';
import { View } from 'react-native';
import { describe, expect, render, test, waitFor } from 'react-native-harness';
import {
  Circle,
  Fill,
  Group,
  Path,
  Rect,
  TgfxNativeView,
  type TgfxViewRef,
} from 'react-native-tgfx';
import { Stage, sameFrame, stageBytes } from './testSupport';

// One scene in three states: a prop changes, then one node goes and another arrives.
function shapes(step: number) {
  return (
    <>
      <Fill color="#f2f2f7" />
      <Group transform={[{ translateX: 20 }, { translateY: 20 }]}>
        <Rect
          x={0}
          y={0}
          width={70}
          height={50}
          color={step === 0 ? '#0A84FF' : '#FF375F'}
        />
        {step < 2 ? <Circle cx={110} cy={25} r={20} color="#FF9500" /> : null}
      </Group>
      <Path
        path="M 20 120 Q 100 60 180 120"
        style="stroke"
        strokeWidth={6}
        color="#34C759"
      />
      {step === 2 ? (
        <Rect x={60} y={140} width={80} height={30} color="#5E5CE6" />
      ) : null}
    </>
  );
}

// A component as the canvas's child goes through the reconciler. Plain
// elements as its own children take the reconciler-free path.
function Scene({ step }: { step: number }) {
  return shapes(step);
}

type Route = 'reconciler' | 'direct';

async function frames(route: Route, retained: boolean): Promise<Uint8Array[]> {
  const drawn: Uint8Array[] = [];
  for (let step = 0; step < 3; step += 1) {
    await render(
      <Stage key={`${route}-${retained}`} retained={retained}>
        {route === 'direct' ? shapes(step) : <Scene step={step} />}
      </Stage>,
    );
    drawn.push(await stageBytes());
  }
  return drawn;
}

function frame(drawn: Uint8Array[], step: number): Uint8Array {
  const bytes = drawn[step];
  if (bytes == null) {
    throw new Error(`no frame for step ${step}`);
  }
  return bytes;
}

describe('retained canvas', () => {
  // The canvas warns about a fallback once per process, so a retried run would
  // not see it again. This asks the view itself.
  test('the native view takes deltas', async () => {
    const views: (TgfxViewRef | null)[] = [null];
    const attach = (ref: TgfxViewRef) => {
      views[0] = ref;
    };
    await render(
      <View style={{ width: 60, height: 60 }}>
        <TgfxNativeView
          inHierarchy={true}
          opaque={true}
          style={{ flex: 1 }}
          hybridRef={attach}
        />
      </View>,
    );
    await waitFor(() => {
      expect(views[0]).not.toBe(null);
    });
    expect(typeof views[0]?.setRetainedScene).toBe('function');
  });

  for (const route of ['reconciler', 'direct'] as const) {
    test(`draws every commit as a whole-program canvas does, ${route} path`, async () => {
      const warnings: string[] = [];
      const warn = console.warn;
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map(String).join(' '));
      };
      let whole: Uint8Array[];
      let retained: Uint8Array[];
      try {
        whole = await frames(route, false);
        retained = await frames(route, true);
      } finally {
        console.warn = warn;
      }
      // No fallback: the canvas sent deltas, not whole programs.
      expect(warnings.filter(text => text.includes('retained'))).toEqual([]);
      expect(sameFrame(frame(whole, 0), frame(whole, 1))).toBe(false);
      expect(sameFrame(frame(whole, 1), frame(whole, 2))).toBe(false);
      for (let step = 0; step < 3; step += 1) {
        expect(sameFrame(frame(whole, step), frame(retained, step))).toBe(true);
      }
    });
  }
});
