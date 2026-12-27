# Retained mode - numbers

Whole programs (`main`) against `<Canvas retained>` (this branch), per commit.

Host: Apple M5 Max, macOS 27.2, Metal, bun 1.4.2. The absolute times are far
below a phone's: read the ratios. Frames per second are under
[On device](#on-device).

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
so the renderer already skips it. Not while an animated value is bound, though:
see `noop` under [On device](#on-device).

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

## On device

Galaxy M14 5G - Exynos 1330, Mali-G68, Android 15, 90 Hz. Release build,
Hermes, `apps/benchmark`: the engine `tgfxr` is tgfx with `retained`, and the
`ret-*` scenes are the ones above laid out for a phone. Before is the same
build without `retained`, after is with it.

Every scene commits from React while a UI-thread rotation keeps the canvas
drawing on every frame, so Present FPS - frames that reach the screen - shows
what the commits cost. `no commits` is the same scene left alone: what it
costs to draw. Two runs of each, the order of before and after swapped between
them: the mean, then each run.

| scene | before | after | no commits |
|---|---|---|---|
| `select` - about 2,000 nodes, the selection moves on every frame | 18.5 (19.7, 17.4) | 42.0 (34.3, 49.8) | 38 to 60 |
| `noop` - the same scene re-rendered on every frame, nothing changed | 21.6 (21.4, 21.9) | 41.7 (33.8, 49.6) | 38 to 60 |
| `all` - the same scene, all 660 shapes change colour on every frame | 17.2 (17.4, 17.1) | 36.8 (30.4, 43.3) | 38 to 60 |
| `tap` - the same scene, 4 commits a second | 46.5 (36.5, 56.6) | 38.5 (37.6, 39.4) | 38 to 60 |
| `text` - 600 paragraphs, a highlight bar moves on every frame | 14.5 (12.7, 16.3) | 80.6 (90.4, 70.8) | 73 to 90 |
| `chart` - 1,800 nodes in a `<Group picture>`, a crosshair moves on every frame | 13.9 (11.4, 16.3) | 35.5 (35.5, 35.5) | 35 |
| `direct` - 2,000 plain shapes as the canvas's own children, one moves on every frame | 88.6 (87.4, 89.8) | 90.2 (90.0, 90.5) | 90 |

Commits React got through a second, the JS time of one, and the render
thread's CPU (100 is one core). Mean of the two runs:

| scene | commits/s, before | commits/s, after | JS ms/commit, before | JS ms/commit, after | render thread %, before | render thread %, after |
|---|---|---|---|---|---|---|
| `select` | 26 | 57 | 38.2 | 17.0 | 128 | 114 |
| `noop` | 35 | 61 | 28.0 | 15.6 | 150 | 112 |
| `all` | 26 | 22 | 38.4 | 44.5 | 133 | 116 |
| `tap` | 4 | 4 | 38.0 | 24.5 | 142 | 120 |
| `text` | 69 | 88 | 14.3 | 8.5 | 108 | 102 |
| `chart` | 28 | 78 | 35.2 | 12.4 | 114 | 14 |
| `direct` | 36 | 47 | 28.2 | 21.4 | 49 | 30 |

- Every run started at thermal status 0 to 2. Within about 20 s of a heavy run
  the phone caps its big cores, to 60-64% on most rows and less hard on the
  lighter ones, in both modes.
- `select`, `noop`, `all` and `tap` are one scene, and that scene is
  render-bound on this phone. With no commits it drew at 38 fps in three runs
  and at 60 in the fourth, where the cap was 80% rather than 64%. Its rows
  swing the same way, and `tap` shows nothing else: four commits a second cost
  neither mode a visible frame.
- `noop`: a whole-program canvas cannot skip an unchanged commit while an
  animated value is bound. The re-encode writes the value's current number
  into the program, so its hash differs.
- `all`: when every node changes, a retained commit costs more JS than a
  whole-program one.

The raw tables, with each row's thermal status and CPU cap, are
`apps/benchmark/bench/results-2026-12-27-samsung-90hz-retained-pass1-raw.md`
and `-pass2-raw.md`. To run them again:

    cd apps/benchmark
    node bench/run.mjs --engines tgfx,tgfxr --views surface \
      --scenes ret-select,ret-select-idle,ret-text,ret-text-idle,ret-chart,ret-chart-idle,ret-direct,ret-direct-idle,ret-tap,ret-all,ret-noop \
      --cool 0.95 --cool-status 1 --cool-timeout 240

and once more with `--engines tgfxr,tgfx`.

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
