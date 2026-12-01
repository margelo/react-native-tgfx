import React, { useRef } from 'react';
import { View } from 'nitro-ui-renderer';
import { describe, expect, render, test, waitFor } from '../harness';
import {
  Canvas,
  Fill,
  Text,
  loadFont,
  loadImage,
  measureText,
  registeredFontFamilies,
  useImageState,
  type CanvasHandle,
  type ImageState,
} from 'nitro-ui-tgfx';
import { asset, assetBase64 } from './files';
import { sleep } from './testSupport';

const SERVER = 'http://127.0.0.1:18474';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12" viewBox="0 0 24 12"><rect width="24" height="12" fill="#ff2d55"/></svg>`;

describe('image sources', () => {
  test('an absolute path is opened natively', async () => {
    const image = await loadImage(asset('sample.png'));
    expect(image.width).toBeGreaterThan(0);
    expect(image.height).toBeGreaterThan(0);
    image.dispose();
  });

  test('a file:// URI is opened natively', async () => {
    const image = await loadImage(`file://${asset('sample-jpeg.jpg')}`);
    expect(image.width).toBeGreaterThan(0);
    image.dispose();
  });

  test('raw base64 decodes', async () => {
    const fromPath = await loadImage(asset('tile.png'));
    const image = await loadImage(assetBase64('tile.png'));
    expect(image.width).toBe(fromPath.width);
    expect(image.height).toBe(fromPath.height);
    image.dispose();
    fromPath.dispose();
  });

  test('a data: URI decodes', async () => {
    const image = await loadImage(
      `data:image/webp;base64,${assetBase64('sample-webp.webp')}`,
    );
    expect(image.width).toBeGreaterThan(0);
    image.dispose();
  });

  test('SVG markup becomes a picture', async () => {
    const image = await loadImage(SVG);
    expect(image.width).toBe(24);
    expect(image.height).toBe(12);
    image.dispose();
  });

  test('an http URL is fetched and decoded from its bytes', async () => {
    const fromPath = await loadImage(asset('sample.png'));
    const image = await loadImage(`${SERVER}/sample.png`);
    expect(image.width).toBe(fromPath.width);
    expect(image.height).toBe(fromPath.height);
    image.dispose();
    fromPath.dispose();
  });

  test('an http error rejects with its status', async () => {
    await expect(loadImage(`${SERVER}/missing.png`)).rejects.toThrow(/HTTP 404/);
  });

  test('a missing file rejects', async () => {
    await expect(loadImage('/nowhere/missing.png')).rejects.toThrow();
  });

  test('useImageState goes from loading to a handle', async () => {
    const states: ImageState[] = [];
    function Probe() {
      states.push(useImageState(asset('sprites.png')));
      return null;
    }
    await render(<Probe />);
    expect(states[0]!.loading).toBe(true);
    await waitFor(
      () => {
        expect(states[states.length - 1]!.data != null).toBe(true);
      },
      { timeout: 5000 },
    );
    expect(states[states.length - 1]!.error).toBe(null);
  });

  test('useImageState reports a failed load', async () => {
    const states: ImageState[] = [];
    function Probe() {
      states.push(useImageState('/nowhere/missing.png'));
      return null;
    }
    await render(<Probe />);
    await waitFor(
      () => {
        expect(states[states.length - 1]!.error != null).toBe(true);
      },
      { timeout: 5000 },
    );
    expect(states[states.length - 1]!.data).toBe(null);
  });
});

describe('font sources', () => {
  test('a font file registers under the family it is given', async () => {
    const name = await loadFont(asset('Newsreader.ttf'), 'LoadedFromPath');
    expect(name).toBe('LoadedFromPath');
    expect(registeredFontFamilies()).toContain('LoadedFromPath');
    const custom = measureText('Hamburgefonstiv', {
      fontFamily: 'LoadedFromPath',
      fontSize: 32,
    });
    const fallback = measureText('Hamburgefonstiv', { fontSize: 32 });
    expect(custom.width).toBeGreaterThan(0);
    expect(custom.width === fallback.width).toBe(false);
  });

  test('base64 font bytes register too', async () => {
    const name = await loadFont(
      assetBase64('PT_Serif-Web-Italic.ttf'),
      'LoadedFromBase64',
    );
    expect(name).toBe('LoadedFromBase64');
    expect(registeredFontFamilies()).toContain('LoadedFromBase64');
  });

  test('a font fetched over http registers from its bytes', async () => {
    const name = await loadFont(
      `${SERVER}/PT_Serif-Web-Bold.ttf`,
      'LoadedFromHttp',
    );
    expect(name).toBe('LoadedFromHttp');
  });

  test('<Canvas fonts> registers its faces and then draws the text', async () => {
    let canvas: React.RefObject<CanvasHandle | null> | null = null;

    function Gated() {
      const ref = useRef<CanvasHandle>(null);
      canvas = ref;
      return (
        <View layout={{ width: 200, height: 200 }}>
          <Canvas
            ref={ref}
            layout={{ flex: 1 }}
            composite="texture"
            opaque
            fonts={{ CanvasGated: [asset('PT_Serif-Web-Regular.ttf')] }}
          >
            <Fill color="white" />
            <Text
              x={12}
              y={120}
              text="Gated"
              fontFamily="CanvasGated"
              fontSize={56}
              color="#1C1C1E"
            />
          </Canvas>
        </View>
      );
    }

    await render(<Gated />);
    await waitFor(
      () => {
        expect(registeredFontFamilies()).toContain('CanvasGated');
      },
      { timeout: 5000 },
    );
    await sleep(700);
    const shot = await canvas!.current!.snapshot({ format: 'raw' });
    const bytes = new Uint8Array(shot.data);
    let dark = 0;
    for (let at = 0; at < bytes.length; at += 4) {
      if (bytes[at]! < 0x60) {
        dark += 1;
      }
    }
    expect(dark).toBeGreaterThan(200);
  });
});
