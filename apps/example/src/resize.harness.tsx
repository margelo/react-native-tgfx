import React, { useRef } from 'react';
import { View } from 'react-native';
import { describe, expect, render, test } from 'react-native-harness';
import { Canvas, Circle, Fill, type CanvasHandle } from 'react-native-tgfx';
import { sleep } from './testSupport';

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

describe('canvas resize', () => {
  for (const composite of ['texture', 'layer'] as const) {
    test(`a ${composite} canvas follows its layout when the view is resized`, async () => {
      let canvas: React.RefObject<CanvasHandle | null> | null = null;

      function Sized({ size }: { size: number }) {
        const ref = useRef<CanvasHandle>(null);
        canvas = ref;
        return (
          <View style={{ width: size, height: size }}>
            <Canvas ref={ref} style={{ flex: 1 }} composite={composite} opaque>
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

      const { rerender } = await render(<Sized size={200} />);
      await sleep(700);
      const large = await read(canvas!.current);
      expect(pixel(large, 0.5, 0.5)).toEqual([0x34, 0xc7, 0x59, 0xff]);
      expect(pixel(large, 0.05, 0.05)).toEqual([0xff, 0xff, 0xff, 0xff]);

      await rerender(<Sized size={120} />);
      await sleep(700);
      const small = await read(canvas!.current);
      await rerender(<Sized size={160} />);
      await sleep(700);
      const medium = await read(canvas!.current);
      expect(small.width / large.width).toBeCloseTo(0.6, 1);
      expect(small.height / large.height).toBeCloseTo(0.6, 1);
      expect(medium.width / large.width).toBeCloseTo(0.8, 1);
      expect(medium.height / large.height).toBeCloseTo(0.8, 1);
      expect(pixel(small, 0.5, 0.5)).toEqual([0x34, 0xc7, 0x59, 0xff]);
      expect(pixel(small, 0.05, 0.05)).toEqual([0xff, 0xff, 0xff, 0xff]);
    });
  }
});
