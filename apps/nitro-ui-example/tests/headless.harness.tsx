import { describe, expect, test } from '../harness';
import {
  Scene,
  atlas,
  circle,
  createHandle,
  createOffscreenSurface,
  createSpriteBuffer,
  dispatchPress,
  fill,
  rect,
  renderToImage,
  shader,
} from 'nitro-ui-tgfx';
import { sleep } from './testSupport';

const NO_WORKLETS = 'needs a worklet runtime, which NitroUI does not have';

const RAMP = `
uniform float uLevel;
half4 main(float2 p) {
  return half4(uLevel, 0.0, 0.0, 1.0);
}
`;

async function raw(surface: {
  toImage: () => Promise<{
    encode: (f?: string) => Promise<ArrayBuffer>;
    dispose: () => void;
  }>;
}): Promise<Uint8Array> {
  const image = await surface.toImage();
  const bytes = new Uint8Array(await image.encode('raw'));
  image.dispose();
  return bytes;
}

describe('tgfx headless callables', () => {
  test.skip('a boxed surface renders from the UI runtime', NO_WORKLETS);

  test.skip('a background worklet runtime owns the mutate-flush loop', NO_WORKLETS);

  test.skip('createClock advances a uniform the render can see', NO_WORKLETS);

  test('a sprite buffer feeds a rendered atlas', async () => {
    const sheet = await renderToImage(
      [rect({ x: 0, y: 0, width: 8, height: 8, color: '#34c759' })],
      { width: 8, height: 8 },
    );
    const sprites = createSpriteBuffer(4);
    sprites.set(0, 0, 0, 8, 8, 1, 20, 20);
    const count = { value: 1, _isReanimatedSharedValue: true as const };
    const still = await renderToImage(
      [
        fill({ color: '#000' }),
        atlas({ image: sheet, buffer: sprites, count } as never),
      ],
      { width: 32, height: 32, opaque: true },
    );
    const bytes = new Uint8Array(await still.encode('raw'));
    const at = (20 * 32 + 20) * 4;
    expect(bytes[at + 1]).toBeGreaterThan(0x80);
    still.dispose();
    sheet.dispose();
  });

  test('dispatchPress with handlesAt answers headless taps', async () => {
    const surface = createOffscreenSurface({ width: 50, height: 50 });
    const box = createHandle();
    const scene = Scene.from([
      rect({ ref: box, x: 10, y: 10, width: 20, height: 20, color: '#fff' }),
      circle({ cx: 40, cy: 40, r: 5, color: '#fff' }),
    ]);
    scene.attach(surface);
    scene.flush();
    await sleep(50);
    const fired: string[] = [];
    const handlers: [typeof box, () => void][] = [
      [box, () => fired.push('box')],
    ];
    expect(
      dispatchPress(scene.handlesAt(surface.hitTest(15, 15, true)), handlers),
    ).toBe(true);
    expect(
      dispatchPress(scene.handlesAt(surface.hitTest(40, 40, true)), handlers),
    ).toBe(false);
    expect(fired).toEqual(['box']);
    scene.dispose();
    surface.dispose();
  });
});
