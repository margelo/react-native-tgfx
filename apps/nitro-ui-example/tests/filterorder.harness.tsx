import React from 'react';
import { describe, expect, render, test } from '../harness';
import {
  AlphaThreshold,
  Blur,
  Circle,
  Fill,
  Rect,
  useNode,
  type NodeHandle,
} from 'nitro-ui-tgfx';
import { Stage, sameFrame, sleep, snapshot, stageBytes } from './testSupport';

describe('tgfx filter order', () => {
  test('a threshold cuts a translucent fill to nothing or to solid', async () => {
    await render(
      <Stage>
        <Fill color="white" />
        <Rect
          x={20}
          y={20}
          width={160}
          height={70}
          color="rgba(51,102,204,0.5)"
        >
          <AlphaThreshold threshold={0.9} />
        </Rect>
        <Rect
          x={20}
          y={110}
          width={160}
          height={70}
          color="rgba(51,102,204,0.5)"
        >
          <AlphaThreshold threshold={0.25} />
        </Rect>
      </Stage>,
    );
    await snapshot('filter-alpha-threshold');
  });

  test('a threshold before and after a blur are different pictures', async () => {
    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={55} color="#6aa9ff">
          <AlphaThreshold threshold={0.6} />
          <Blur blur={14} />
        </Circle>
      </Stage>,
    );
    const thresholdFirst = await stageBytes();

    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={55} color="#6aa9ff">
          <Blur blur={14} />
          <AlphaThreshold threshold={0.6} />
        </Circle>
      </Stage>,
    );
    expect(sameFrame(thresholdFirst, await stageBytes())).toBe(false);
  });

  test('a blur then a threshold turns a soft edge back into a hard one', async () => {
    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={55} color="#6aa9ff">
          <Blur blur={14} />
        </Circle>
      </Stage>,
    );
    const soft = await stageBytes();

    await render(
      <Stage>
        <Fill color="white" />
        <Circle cx={100} cy={100} r={55} color="#6aa9ff">
          <Blur blur={14} />
          <AlphaThreshold threshold={0.6} />
        </Circle>
      </Stage>,
    );
    const hard = await stageBytes();
    expect(sameFrame(soft, hard)).toBe(false);
    await snapshot('filter-blur-then-threshold');
  });

  test('a different threshold cuts a different amount', async () => {
    await render(
      <Stage>
        <Fill color="white" />
        <Rect x={20} y={20} width={160} height={160} color="rgba(0,0,0,0.5)">
          <AlphaThreshold threshold={0.25} />
        </Rect>
      </Stage>,
    );
    const kept = await stageBytes();

    await render(
      <Stage>
        <Fill color="white" />
        <Rect x={20} y={20} width={160} height={160} color="rgba(0,0,0,0.5)">
          <AlphaThreshold threshold={0.9} />
        </Rect>
      </Stage>,
    );
    expect(sameFrame(kept, await stageBytes())).toBe(false);
  });

  test('a handle moves the threshold without a re-encode', async () => {
    let cut: NodeHandle | null = null;
    function Scene() {
      cut = useNode();
      return (
        <Stage>
          <Fill color="white" />
          <Rect x={20} y={20} width={160} height={160} color="rgba(0,0,0,0.5)">
            <AlphaThreshold ref={cut} threshold={0.25} />
          </Rect>
        </Stage>
      );
    }
    await render(<Scene />);
    const kept = await stageBytes();

    cut!.set({ threshold: 0.9 });
    await sleep(120);
    expect(sameFrame(kept, await stageBytes())).toBe(false);
  });
});
