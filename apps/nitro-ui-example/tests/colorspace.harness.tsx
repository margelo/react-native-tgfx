import React, { useRef } from 'react';
import { describe, expect, render, test } from '../harness';
import { Fill, Rect, type CanvasHandle, type ColorSpace } from 'nitro-ui-tgfx';
import { Stage, WARMUP_MS, sleep } from './testSupport';

function hasChunk(png: Uint8Array, name: string): boolean {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let at = 8; at + 8 <= png.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(
      png[at + 4]!,
      png[at + 5]!,
      png[at + 6]!,
      png[at + 7]!,
    );
    if (type === name) {
      return true;
    }
    if (type === 'IEND') {
      return false;
    }
    at += 12 + length;
  }
  return false;
}

async function readBack(
  format: 'png' | 'raw',
  scale: number,
  colorSpace?: ColorSpace,
) {
  let canvas: React.RefObject<CanvasHandle | null> | null = null;

  function Scene() {
    const ref = useRef<CanvasHandle>(null);
    canvas = ref;
    return (
      <Stage canvasRef={ref} colorSpace={colorSpace}>
        <Fill color="white" />
        <Rect x={20} y={20} width={120} height={120} color="#ff0000" />
      </Stage>
    );
  }

  await render(<Scene />);
  await sleep(WARMUP_MS);
  const shot = await canvas!.current!.snapshot({ format, scale });
  return new Uint8Array(shot.data);
}

describe('tgfx colour spaces', () => {
  test('an unscaled png readback carries a colour profile', async () => {
    expect(hasChunk(await readBack('png', 1), 'iCCP')).toBe(true);
  });

  test('a scaled png readback carries the same profile', async () => {
    expect(hasChunk(await readBack('png', 2), 'iCCP')).toBe(true);
  });

  test('a display-p3 surface encodes the same red differently', async () => {
    const srgb = await readBack('raw', 1);
    const p3 = await readBack('raw', 1, 'display-p3');
    const at = (px: Uint8Array) => {
      const stride = Math.round(Math.sqrt(px.length / 4));
      const i = (Math.round(stride * 0.4) * stride + Math.round(stride * 0.4)) * 4;
      return [px[i]!, px[i + 1]!, px[i + 2]!];
    };
    const [sr, sg] = at(srgb);
    const [pr, pg] = at(p3);
    expect(sr).toBeGreaterThan(250);
    expect(sg).toBeLessThan(5);
    expect(pr).toBeLessThan(sr);
    expect(pg).toBeGreaterThan(sg);
  });
});
