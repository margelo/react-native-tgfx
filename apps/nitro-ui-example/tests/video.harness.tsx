import React from 'react';
import { describe, expect, render, test } from '../harness';
import { Fill, TgfxImage, loadVideo } from 'nitro-ui-tgfx';
import { asset } from './files';
import { Stage, sameFrame, sleep, stageBytes } from './testSupport';

describe('video on the JS thread', () => {
  test('loadVideo opens a file and reports its track', async () => {
    const video = await loadVideo(asset('sample-video.mp4'));
    try {
      expect(video.duration).toBeGreaterThan(0);
      expect(video.width).toBeGreaterThan(0);
      expect(video.height).toBeGreaterThan(0);
      expect(video.framerate).toBeGreaterThan(0);
    } finally {
      video.release();
    }
  });

  test('a missing file rejects', async () => {
    await expect(loadVideo('/nowhere/missing.mp4')).rejects.toThrow();
  });

  test('updateFrame hands out a frame the canvas draws', async () => {
    await render(
      <Stage>
        <Fill color="#f2f2f7" />
      </Stage>,
    );
    const empty = await stageBytes();

    const video = await loadVideo(asset('sample-video.mp4'));
    try {
      video.volume = 0;
      video.looping = true;
      video.paused = false;
      let handle = 0;
      for (let attempt = 0; attempt < 120 && handle === 0; attempt += 1) {
        handle = video.updateFrame();
        if (handle === 0) {
          await sleep(50);
        }
      }
      expect(handle).toBeGreaterThan(0);
      for (let pull = 0; pull < 20; pull += 1) {
        await sleep(50);
        video.updateFrame();
      }
      video.paused = true;
      await sleep(200);
      video.updateFrame();

      await render(
        <Stage>
          <Fill color="#f2f2f7" />
          <TgfxImage
            image={{ handle: handle, width: video.width, height: video.height }}
            x={0}
            y={0}
            width={200}
            height={200}
            fit="contain"
          />
        </Stage>,
      );
      expect(sameFrame(empty, await stageBytes())).toBe(false);
    } finally {
      await render(null);
      video.release();
    }
  });

  test('currentTime advances while it plays and seek moves it', async () => {
    const video = await loadVideo(asset('sample-video.mp4'));
    try {
      video.volume = 0;
      video.paused = false;
      await sleep(600);
      video.updateFrame();
      expect(video.currentTime).toBeGreaterThan(0);
      video.paused = true;
      video.seek(0);
      await sleep(400);
      expect(video.currentTime).toBeLessThan(300);
    } finally {
      video.release();
    }
  });
});
