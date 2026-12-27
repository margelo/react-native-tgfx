import React, { useEffect, useRef } from 'react';
import { View } from 'nitro-ui-renderer';
import { render } from '../harness';
import { registerTarget, screen, type ElementReference } from '../harness/ui';
import {
  Canvas,
  Fill,
  type CanvasHandle,
  type CanvasProps,
  type ColorSpace,
  type SharedValueLike,
} from 'nitro-ui-tgfx';
import { CACHE_DIR } from './files';

export const CANVAS_ID = 'tgfx-harness-canvas';

export const STAGE_SIZE = 200;

export function Stage({
  children,
  canvasRef,
  viewport,
  colorSpace,
  retained,
}: {
  children: React.ReactNode;
  canvasRef?: React.Ref<CanvasHandle>;
  viewport?: CanvasProps['viewport'];
  colorSpace?: ColorSpace;
  retained?: boolean;
}) {
  const canvas = useRef<CanvasHandle | null>(null);
  useEffect(
    () =>
      registerTarget(CANVAS_ID, {
        readRaw: () => {
          const pending = canvas.current?.snapshot({ format: 'raw' });
          return pending == null
            ? null
            : pending.then(shot => ({
                data: new Uint8Array(shot.data),
                width: shot.width,
                height: shot.height,
              }));
        },
        savePng: async path => {
          if (canvas.current == null) {
            throw new Error(`Canvas "${CANVAS_ID}" is not mounted`);
          }
          await canvas.current.save(path, { format: 'png' });
        },
        press: undefined,
      }),
    [],
  );
  const attach = (handle: CanvasHandle | null) => {
    canvas.current = handle;
    if (typeof canvasRef === 'function') {
      canvasRef(handle);
    } else if (canvasRef != null) {
      canvasRef.current = handle;
    }
  };
  return (
    <View layout={{ width: STAGE_SIZE, height: STAGE_SIZE }}>
      <Canvas
        ref={attach}
        layout={{ flex: 1 }}
        composite="texture"
        opaque
        viewport={viewport}
        colorSpace={colorSpace}
        retained={retained}
      >
        {children}
      </Canvas>
    </View>
  );
}

export function frozenValue<T>(
  value: T,
): SharedValueLike<T> & { _isReanimatedSharedValue: true } {
  return { value: value, _isReanimatedSharedValue: true };
}

export const sleep = (ms: number) =>
  new Promise<void>(resolve => setTimeout(() => resolve(), ms));

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

export const WARMUP_MS = 700;

export async function stableScreenshot(
  element: ElementReference,
  warmupMs: number = WARMUP_MS,
) {
  await sleep(warmupMs);
  let previous: Uint8Array | undefined;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const shot = await screen.screenshot(element);
    if (!shot) {
      throw new Error(`Screenshot of "${CANVAS_ID}" failed`);
    }
    if (previous !== undefined && sameBytes(previous, shot.data)) {
      return shot;
    }
    previous = shot.data;
    await sleep(100);
  }
  throw new Error(`Canvas "${CANVAS_ID}" never settled to a stable frame`);
}

export async function stageBytes(warmupMs?: number): Promise<Uint8Array> {
  const element = await screen.findByTestId(CANVAS_ID);
  return (await stableScreenshot(element, warmupMs)).data;
}

export function sameFrame(a: Uint8Array, b: Uint8Array): boolean {
  return sameBytes(a, b);
}

export const BACKGROUND = '#f2f2f7';

export async function drawnSnapshot(name: string, scene: React.ReactNode) {
  await render(
    <Stage>
      <Fill color={BACKGROUND} />
    </Stage>,
  );
  const empty = await stageBytes();

  await render(
    <Stage>
      <Fill color={BACKGROUND} />
      {scene}
    </Stage>,
  );
  const drawn = await stageBytes();

  if (sameFrame(empty, drawn)) {
    throw new Error(
      `"${name}" drew nothing but the background, so it is not written as a baseline.`,
    );
  }
  await snapshot(name);
}

export async function snapshot(name: string, warmupMs?: number) {
  const element = await screen.findByTestId(CANVAS_ID);
  const shot = await stableScreenshot(element, warmupMs);
  const path = `${CACHE_DIR}/snapshot-${name}.png`;
  await screen.save(element, path);
  console.log(
    `TGFX_SNAPSHOT name=${name} width=${shot.width} height=${shot.height} path=${path}`,
  );
}
