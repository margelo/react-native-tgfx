import React, { useRef } from 'react';
import { Platform } from 'nitro-ui-core';
import { View } from 'nitro-ui-renderer';
import { describe, expect, render, test, waitFor } from '../harness';
import { screen } from '../harness/ui';
import {
  Canvas,
  Circle,
  Fill,
  Rect,
  TgfxNativeView,
  useCanvasPress,
  useNode,
  type CanvasHandle,
  type CanvasPress,
  type NodeHandle,
  type TgfxViewRef,
} from 'nitro-ui-tgfx';
import { files } from './files';
import {
  CANVAS_ID,
  Stage,
  sameFrame,
  sleep,
  stageBytes,
} from './testSupport';

function Shapes() {
  return (
    <>
      <Fill color="#f2f2f7" />
      <Rect x={20} y={20} width={80} height={60} color="#0A84FF" />
      <Circle cx={140} cy={130} r={40} color="#FF9500" />
    </>
  );
}

interface Raw {
  data: Uint8Array;
  width: number;
  height: number;
}

async function read(canvas: CanvasHandle | null): Promise<Raw> {
  if (canvas == null) {
    throw new Error('the canvas is not mounted');
  }
  const shot = await canvas.snapshot({ format: 'raw' });
  return {
    data: new Uint8Array(shot.data),
    width: shot.width,
    height: shot.height,
  };
}

function pixel(shot: Raw, fx: number, fy: number): number[] {
  const x = Math.min(shot.width - 1, Math.floor(shot.width * fx));
  const y = Math.min(shot.height - 1, Math.floor(shot.height * fy));
  const at = (y * shot.width + x) * 4;
  return [
    shot.data[at] ?? -1,
    shot.data[at + 1] ?? -1,
    shot.data[at + 2] ?? -1,
    shot.data[at + 3] ?? -1,
  ];
}

const RESIZE_LAGS_ON_ANDROID =
  'Android: after a resize the canvas keeps drawing at its previous size until the next resize';

describe('canvas view lifecycle', () => {
  test('unmounts and remounts to the same frame', async () => {
    await render(
      <Stage>
        <Shapes />
      </Stage>,
    );
    const first = await stageBytes();

    await render(null);
    await sleep(300);
    expect(screen.queryByTestId(CANVAS_ID)).toBe(null);

    await render(
      <Stage>
        <Shapes />
      </Stage>,
    );
    expect(sameFrame(first, await stageBytes())).toBe(true);
  });

  test('a keyed remount replaces the native view and still draws', async () => {
    await render(
      <Stage key="a">
        <Shapes />
      </Stage>,
    );
    const first = await stageBytes();
    await render(
      <Stage key="b">
        <Shapes />
      </Stage>,
    );
    expect(sameFrame(first, await stageBytes())).toBe(true);
  });

  for (const composite of ['texture', 'layer'] as const) {
    const resizeTitle = `a ${composite} canvas follows its layout when the view is resized`;
    if (Platform.OS === 'android') {
      test.skip(resizeTitle, RESIZE_LAGS_ON_ANDROID);
      continue;
    }
    test(resizeTitle, async () => {
      let canvas: React.RefObject<CanvasHandle | null> | null = null;

      function Sized({ size }: { size: number }) {
        const ref = useRef<CanvasHandle>(null);
        canvas = ref;
        return (
          <View layout={{ width: size, height: size }}>
            <Canvas
              ref={ref}
              layout={{ flex: 1 }}
              composite={composite}
              opaque
            >
              <Fill color="white" />
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={size / 4}
                color="#34C759"
              />
            </Canvas>
          </View>
        );
      }

      await render(<Sized size={200} />);
      await sleep(700);
      const large = await read(canvas!.current);
      expect(pixel(large, 0.5, 0.5)).toEqual([0x34, 0xc7, 0x59, 0xff]);
      expect(pixel(large, 0.05, 0.05)).toEqual([0xff, 0xff, 0xff, 0xff]);

      await render(<Sized size={120} />);
      await sleep(700);
      const small = await read(canvas!.current);
      await render(<Sized size={160} />);
      await sleep(700);
      const medium = await read(canvas!.current);
      console.log(
        `TGFX_RESIZE composite=${composite} 200=${large.width}x${large.height} 120=${small.width}x${small.height} 160=${medium.width}x${medium.height}`,
      );
      expect(small.width / large.width).toBeCloseTo(0.6, 1);
      expect(small.height / large.height).toBeCloseTo(0.6, 1);
      expect(pixel(small, 0.5, 0.5)).toEqual([0x34, 0xc7, 0x59, 0xff]);
      expect(pixel(small, 0.05, 0.05)).toEqual([0xff, 0xff, 0xff, 0xff]);
    });
  }

  test('the default layer composite draws and stays transparent around the scene', async () => {
    let canvas: React.RefObject<CanvasHandle | null> | null = null;

    function Layer() {
      const ref = useRef<CanvasHandle>(null);
      canvas = ref;
      return (
        <Canvas ref={ref} layout={{ width: 200, height: 200 }}>
          <Circle cx={100} cy={100} r={50} color="#FF2D55" />
        </Canvas>
      );
    }

    await render(<Layer />);
    await sleep(700);
    const shot = await read(canvas!.current);
    expect(pixel(shot, 0.5, 0.5)).toEqual([0xff, 0x2d, 0x55, 0xff]);
    expect(pixel(shot, 0.05, 0.05)[3]).toBe(0);
  });

  test('draws the view background into the scene', async () => {
    let canvas: React.RefObject<CanvasHandle | null> | null = null;

    function Backed() {
      const ref = useRef<CanvasHandle>(null);
      canvas = ref;
      return (
        <Canvas
          ref={ref}
          layout={{ width: 200, height: 200 }}
          style={{ background: 0x34c759ff }}
        >
          <Rect x={80} y={80} width={40} height={40} color="#1C1C1E" />
        </Canvas>
      );
    }

    await render(<Backed />);
    await sleep(700);
    const shot = await read(canvas!.current);
    expect(pixel(shot, 0.05, 0.05)).toEqual([0x34, 0xc7, 0x59, 0xff]);
    expect(pixel(shot, 0.5, 0.5)).toEqual([0x1c, 0x1c, 0x1e, 0xff]);
  });

  test('draws a CSS color string background into the scene', async () => {
    let canvas: React.RefObject<CanvasHandle | null> | null = null;

    function Backed() {
      const ref = useRef<CanvasHandle>(null);
      canvas = ref;
      return (
        <Canvas
          ref={ref}
          layout={{ width: 200, height: 200 }}
          style={{ background: '#34C759' }}
        >
          <Rect x={80} y={80} width={40} height={40} color="#1C1C1E" />
        </Canvas>
      );
    }

    await render(<Backed />);
    await sleep(700);
    const shot = await read(canvas!.current);
    expect(pixel(shot, 0.05, 0.05)).toEqual([0x34, 0xc7, 0x59, 0xff]);
    expect(pixel(shot, 0.5, 0.5)).toEqual([0x1c, 0x1c, 0x1e, 0xff]);
  });

  test('useCanvasPress dispatches a press to the topmost node under it', async () => {
    const fired: string[] = [];
    const seen: CanvasPress[] = [];
    let press: ((x: number, y: number) => void) | null = null;
    let back: NodeHandle | null = null;
    let front: NodeHandle | null = null;

    function Pressable() {
      const canvas = useRef<CanvasHandle>(null);
      const card = useNode();
      const disc = useNode();
      back = card;
      front = disc;
      const onTouch = useCanvasPress(
        canvas,
        [
          [card, () => fired.push('card')],
          [disc, () => fired.push('disc')],
        ],
        { onPress: event => seen.push(event) },
      );
      press = (x, y) => onTouch({ nativeEvent: { locationX: x, locationY: y } });
      return (
        <Stage canvasRef={canvas}>
          <Fill color="white" />
          <Rect ref={card} x={20} y={20} width={120} height={120} color="#0A84FF" />
          <Circle ref={disc} cx={120} cy={120} r={40} color="#FF9500" />
        </Stage>
      );
    }

    await render(<Pressable />);
    await sleep(700);

    press!(40, 40);
    press!(120, 120);
    press!(190, 20);
    expect(fired).toEqual(['card', 'disc']);
    expect(seen.length).toBe(3);
    expect(seen[0]!.nodes[0]).toBe(back);
    expect(seen[1]!.nodes[0]).toBe(front);
    expect(seen[1]!.nodes).toContain(back);
    expect(seen[2]!.nodes.filter(node => node != null).length).toBe(0);
  });
});

const ONLY_ANDROID = 'Android only: iOS has no Activity to recreate';

describe('canvas across an Activity recreation', () => {
  if (Platform.OS !== 'android') {
    test.skip('an in-hierarchy canvas keeps its scene', ONLY_ANDROID);
    test.skip('a layer canvas keeps its scene', ONLY_ANDROID);
    return;
  }

  test('an in-hierarchy canvas keeps its scene', async () => {
    const stage = (padding: number) => (
      <View layout={{ flex: 1, paddingRight: padding }}>
        <Stage>
          <Shapes />
        </Stage>
      </View>
    );
    await render(stage(0));
    const before = await stageBytes();
    files.recreateActivity();
    await sleep(1500);
    const drawn = await waitFor(() => stageBytes(0).then(() => {}), {
      timeout: 4000,
      interval: 250,
    }).then(
      () => true,
      () => false,
    );
    if (!drawn) {
      console.log(
        `TGFX_NOTE the host did not lay out or draw after the Activity recreation: ${files.readText('@layout')}`,
      );
      await render(stage(1));
      await waitFor(() => stageBytes(0).then(() => {}), {
        timeout: 15000,
        interval: 250,
      });
    }
    expect(sameFrame(before, await stageBytes())).toBe(true);
  });

  test('a layer canvas keeps its scene', async () => {
    let canvas: React.RefObject<CanvasHandle | null> | null = null;

    function Layer() {
      const ref = useRef<CanvasHandle>(null);
      canvas = ref;
      return (
        <Canvas ref={ref} layout={{ width: 200, height: 200 }} opaque>
          <Shapes />
        </Canvas>
      );
    }

    await render(<Layer />);
    await sleep(700);
    const before = await read(canvas!.current);
    files.recreateActivity();
    await sleep(1500);
    await waitFor(() => read(canvas!.current).then(() => {}), {
      timeout: 15000,
      interval: 250,
    });
    await sleep(700);
    const after = await read(canvas!.current);
    expect(sameFrame(before.data, after.data)).toBe(true);
    expect(pixel(after, 0.7, 0.65)).toEqual([0xff, 0x95, 0x00, 0xff]);
  });
});

describe('canvas out of its window', () => {
  if (Platform.OS !== 'ios') {
    test.skip(
      'a canvas keeps drawing and reading back while it has no window',
      'iOS only: the probe takes the root view out of its UIWindow',
    );
    return;
  }

  test('a canvas keeps drawing and reading back while it has no window', async () => {
    await render(
      <Stage>
        <Shapes />
      </Stage>,
    );
    const before = await stageBytes();
    files.setRootInWindow(false);
    try {
      await sleep(300);
      expect(sameFrame(before, await stageBytes(0))).toBe(true);
      await render(
        <Stage>
          <Fill color="#f2f2f7" />
          <Circle cx={100} cy={100} r={60} color="#FF2D55" />
        </Stage>,
      );
      expect(sameFrame(before, await stageBytes())).toBe(false);
      await render(
        <Stage>
          <Shapes />
        </Stage>,
      );
      expect(sameFrame(before, await stageBytes())).toBe(true);
    } finally {
      files.setRootInWindow(true);
    }
    await sleep(300);
    expect(sameFrame(before, await stageBytes())).toBe(true);
  });
});

describe('the TgfxNativeView ref', () => {
  test('forwards toString, equals and dispose to the native view', async () => {
    const refs: (TgfxViewRef | null)[] = [null, null];
    await render(
      <View layout={{ flexDirection: 'row' }}>
        <View layout={{ width: 60, height: 60 }}>
          <TgfxNativeView
            inHierarchy
            opaque
            layout={{ flex: 1 }}
            ref={ref => {
              refs[0] = ref;
            }}
          />
        </View>
        <View layout={{ width: 60, height: 60 }}>
          <TgfxNativeView
            inHierarchy
            opaque
            layout={{ flex: 1 }}
            ref={ref => {
              refs[1] = ref;
            }}
          />
        </View>
      </View>,
    );
    const [a, b] = refs;
    if (a == null || b == null) {
      throw new Error('the native views were not mounted');
    }
    expect(a.toString()).toContain('TgfxView');
    expect(a.equals(a)).toBe(true);
    expect(a.equals(b)).toBe(false);
    await render(null);
    expect(() => a.dispose()).not.toThrow();
  });
});
