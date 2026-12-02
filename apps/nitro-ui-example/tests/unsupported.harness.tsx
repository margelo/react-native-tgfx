import React from 'react';
import { describe, expect, render, test } from '../harness';
import {
  Circle,
  Fill,
  createCameraFrameSink,
  createClock,
  createVideoPlayer,
  loadFont,
  loadImage,
  loadVideo,
  useCameraFrame,
  useClock,
  useVideo,
} from 'nitro-ui-tgfx';
import { asset } from './files';
import { Stage, frozenValue, sameFrame, sleep, stageBytes } from './testSupport';

const NEEDS_REANIMATED = /needs react-native-reanimated, which NitroUI does not support yet/;

describe('not yet supported on NitroUI', () => {
  test('createClock names the missing Reanimated', () => {
    expect(() => createClock()).toThrow(NEEDS_REANIMATED);
  });

  test('useClock names the missing Reanimated', () => {
    expect(() => useClock()).toThrow(NEEDS_REANIMATED);
  });

  test('useVideo names the missing Reanimated', () => {
    expect(() => useVideo(asset('sample-video.mp4'))).toThrow(NEEDS_REANIMATED);
  });

  test('createVideoPlayer rejects naming the missing Reanimated', async () => {
    await expect(createVideoPlayer(asset('sample-video.mp4'))).rejects.toThrow(
      NEEDS_REANIMATED,
    );
  });

  test('useCameraFrame names the missing Reanimated', () => {
    expect(() => useCameraFrame()).toThrow(NEEDS_REANIMATED);
  });

  test('createCameraFrameSink names the missing Reanimated', () => {
    expect(() => createCameraFrameSink()).toThrow(NEEDS_REANIMATED);
  });

  test('a numeric asset id is refused by every loader', async () => {
    const unresolved =
      /numeric asset ids are not supported on NitroUI \(got 7\); pass a path or URL/;
    await expect(loadImage(7)).rejects.toThrow(unresolved);
    await expect(loadFont(7, 'Nope')).rejects.toThrow(unresolved);
    expect(() => loadVideo(7)).toThrow(unresolved);
  });

  test('a shared-value prop is drawn once and then stays put', async () => {
    const radius = frozenValue(30);
    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={radius} color="#FF9500" />
      </Stage>,
    );
    const committed = await stageBytes();
    radius.value = 85;
    await sleep(300);
    expect(sameFrame(committed, await stageBytes(0))).toBe(true);
  });

  test('a shared-value viewport leaves the canvas at the identity', async () => {
    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={40} color="#0A84FF" />
      </Stage>,
    );
    const identity = await stageBytes();
    await render(
      <Stage viewport={frozenValue({ zoom: 2, x: -40, y: -40 })}>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={40} color="#0A84FF" />
      </Stage>,
    );
    expect(sameFrame(identity, await stageBytes())).toBe(true);
  });
});
