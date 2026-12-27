# Retained mode - host numbers

Whole programs (`main`) against `<Canvas retained>` (this branch), per commit.

Host only: Apple M5 Max, macOS 27.2, Metal, bun 1.4.2. No phone was attached,
so there is no frames-per-second figure here and the absolute times are far
below a phone's. Read the ratios.

## Scenes

| scene | what changes per commit |
|---|---|
| mixed-select | 2,000 nodes - 660 transformed groups holding a shape and a label, path or ring. A selection moves: 2 leaves change |
| mixed-noop | the same scene, the parent re-renders, nothing drawn changes |
| mixed-append | the same scene, one item added or removed |
| mixed-all | the same scene, every shape changes colour |
| text-heavy | 600 paragraphs, one highlight bar moves |
| chart-pan | 1,800 nodes under `<Group picture>`, a crosshair moves |
| direct-select | 2,000 plain shapes on the reconciler-free path, 2 change |

## Render thread

Milliseconds, median of 600 commits. `read` is `SceneRenderer::setScene` or
`applyRetained` plus what staging does on the way in (hash and copy, or merge).
`first frame` is the frame drawn right after the commit.

| scene | read, main | read, retained | first frame, main | first frame, retained | later frames |
|---|---|---|---|---|---|
| mixed-select | 0.545 | 0.006 | 31.41 | 1.67 | 1.65 |
| mixed-noop | 0.193 | 0 | 1.58 | 1.65 | 1.59 |
| mixed-append | 0.545 | 0.008 | 31.45 | 1.68 | 1.66 |
| mixed-all | 0.545 | 0.247 | 31.40 | 1.64 | 1.65 |
| text-heavy | 0.313 | 0.021 | 7.40 | 1.19 | 1.19 |
| chart-pan | 0.906 | 0.003 | 1.34 | 0.22 | 0.21 |
| direct-select | 0.708 | 0.006 | 0.11 | 0.14 | 0.11 |

The first frame is where the time is. A whole-program read builds every node
again, so the next frame rasterises every path mask, shapes every paragraph
and records every `picture` again. A retained commit leaves those nodes alone.

`mixed-noop` on `main` is a hash and nothing else - the program is identical,
so the renderer already skips it.

## JS thread

Milliseconds per commit, median. `compile` is the part inside
`Container.redraw`; the rest is React. JavaScriptCore, not Hermes: `JIT off`
is the closer of the two.

| scene | JIT off, main | JIT off, retained | JIT on, main | JIT on, retained |
|---|---|---|---|---|
| mixed-select | 13.53 (compile 4.04) | 9.89 (0.07) | 1.07 (0.129) | 1.01 (0.009) |
| mixed-noop | 13.76 (4.10) | 9.71 (0) | 1.03 (0.130) | 0.96 (0) |
| mixed-append | 13.47 (4.06) | 9.17 (0.05) | 1.03 (0.129) | 0.98 (0.004) |
| mixed-all | 14.08 (4.01) | 14.98 (4.38) | 1.56 (0.131) | 1.78 (0.262) |
| text-heavy | 4.14 (2.18) | 2.20 (0.21) | 0.37 (0.069) | 0.27 (0.013) |
| chart-pan | 10.01 (3.27) | 6.67 (0.03) | 1.12 (0.093) | 0.99 (0.003) |
| direct-select | 4.57 (3.57) | 2.47 (0.60) | 0.25 (0.106) | 0.41 (0.031) |

Bytes handed to the view per commit:

| scene | main | retained |
|---|---|---|
| mixed-select | 203,396 | 2,280 |
| mixed-noop | 203,396 | 0 |
| mixed-append | 203,796 | 1,659 |
| mixed-all | 203,396 | 209,296 |
| text-heavy | 187,258 | 9,872 |
| chart-pan | 340,870 | 743 |
| direct-select | 184,048 | 320 |

## What it costs

- A canvas that does not opt in pays for the engine change underneath:
  children are now held by pointer. Whole-program read, `main` against this
  branch: 0.545 to 0.594, 0.313 to 0.332, 0.906 to 0.937, 0.708 to 0.655 ms.
  Later frames: 1.650 to 1.674, 1.186 to 1.187, 0.213 to 0.208, 0.114 to
  0.121 ms.
- When everything changes, the retained compile is slower than the flat one:
  `mixed-all` above.
- With the JIT on, comparing 2,000 nodes' props on the reconciler-free path
  costs more than the compile it saves: `direct-select` above.

## Checked

- `fuzz.tsx`: 20 random scenes, 150 commits each of random edits - props,
  inserts, removals, reorders, new parents, type changes, groups going in and
  out of `picture`, `layer`, clip and mask, values animating between commits.
  Every commit drawn from both paths: 3,020 frames, no pixel differs.
- The same comparison on the seven scenes above: no pixel differs.

## Run it

    cd packages/tgfx-core
    bun run bench/retained/bench.tsx /tmp/fixtures
    BUN_JSC_useJIT=0 bun run bench/retained/bench.tsx /tmp/fixtures
    bun run bench/retained/fuzz.tsx /tmp/fuzz 20 150
    cmake -S cpp/tests -B build/host-tests -G Ninja -DCMAKE_BUILD_TYPE=Release
    cmake --build build/host-tests --target RetainedBench
    ./build/host-tests/RetainedBench /tmp/fixtures/*.bin
    ./build/host-tests/RetainedBench /tmp/fuzz/*.bin --repeat 0

`-DTGFXRN_BASELINE_CPP=<another checkout>/packages/tgfx-core/cpp` adds
`RetainedBenchBase`, the same harness over that checkout's engine.
