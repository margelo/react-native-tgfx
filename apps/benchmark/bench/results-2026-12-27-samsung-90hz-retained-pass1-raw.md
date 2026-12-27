# tgfx vs skia bench (complete)

| engine · scene · view | Present FPS | UI FPS | JS FPS | commits/s | JS ms/commit | CPU % (1 core = 100) | PSS MB | thermal | CPU cap % | ticks |
|---|---|---|---|---|---|---|---|---|---|---|
| tgfx · ret-select · surface | 19.7 | 89 | 27 | 26 | 37.5 | 270 | 305.2 | 0 | 64 | 25 |
| tgfxr · ret-select · surface | 34.3 | 89 | 54 | 54 | 17.9 | 239 | 304.6 | 0 | 64 | 25 |
| tgfx · ret-select-idle · surface | 38.1 | 90 | 90 | 0 | - | 170 | 288.0 | 1 | 64 | 25 |
| tgfxr · ret-select-idle · surface | 37.5 | 90 | 90 | 0 | - | 177 | 289.9 | 1 | 64 | 25 |
| tgfx · ret-text · surface | 12.7 | 88 | 59 | 59 | 16.3 | 226 | 296.7 | 1 | 60 | 25 |
| tgfxr · ret-text · surface | 90.4 | 90 | 89 | 88 | 8.2 | 196 | 298.2 | 1 | 64 | 25 |
| tgfx · ret-text-idle · surface | 77.8 | 90 | 90 | 0 | - | 144 | 288.8 | 1 | 60 | 25 |
| tgfxr · ret-text-idle · surface | 90.0 | 91 | 90 | 0 | - | 128 | 290.4 | 1 | 76 | 25 |
| tgfx · ret-chart · surface | 11.4 | 89 | 28 | 28 | 35.6 | 229 | 305.1 | 1 | 64 | 25 |
| tgfxr · ret-chart · surface | 35.5 | 91 | 78 | 78 | 12.4 | 131 | 315.0 | 1 | 88 | 25 |
| tgfx · ret-chart-idle · surface | 35.0 | 91 | 90 | 0 | - | 51 | 299.5 | 1 | 100 | 25 |
| tgfxr · ret-chart-idle · surface | 35.1 | 91 | 91 | 0 | - | 53 | 298.1 | 1 | 100 | 25 |
| tgfx · ret-direct · surface | 87.4 | 90 | 48 | 40 | 25.3 | 182 | 299.0 | 1 | 80 | 25 |
| tgfxr · ret-direct · surface | 90.0 | 90 | 48 | 40 | 24.5 | 171 | 296.4 | 1 | 60 | 25 |
| tgfx · ret-direct-idle · surface | 90.1 | 91 | 91 | 0 | - | 95 | 277.4 | 1 | 92 | 25 |
| tgfxr · ret-direct-idle · surface | 89.9 | 90 | 90 | 0 | - | 99 | 280.4 | 1 | 76 | 25 |
| tgfx · ret-tap · surface | 36.5 | 90 | 80 | 4 | 40.0 | 199 | 297.5 | 1 | 64 | 25 |
| tgfxr · ret-tap · surface | 37.6 | 90 | 85 | 4 | 24.3 | 182 | 295.2 | 1 | 64 | 25 |
| tgfx · ret-all · surface | 17.4 | 89 | 26 | 26 | 38.5 | 272 | 305.1 | 1 | 60 | 25 |
| tgfxr · ret-all · surface | 30.4 | 90 | 21 | 21 | 46.3 | 245 | 300.8 | 2 | 60 | 25 |
| tgfx · ret-noop · surface | 21.4 | 89 | 36 | 35 | 27.8 | 276 | 304.9 | 1 | 64 | 25 |
| tgfxr · ret-noop · surface | 33.8 | 89 | 56 | 56 | 17.0 | 250 | 300.9 | 1 | 60 | 25 |

`commits/s` and `JS ms/commit` are the React commits of a `ret-*` scene and the JS-thread time of one, from the render of the scene to the program handed to the view.

`thermal` is the highest Android thermal status (0 none … 3 severe) seen at the start of the combo's runs. `CPU cap %` is the lowest scaling_max_freq / cpuinfo_max_freq seen during them: below 100 the kernel was throttling, whatever the status says.

## Where the CPU and memory go

| engine · scene · view | UI thread % | JS thread % | busiest other threads % | Graphics MB | Native MB | Java MB |
|---|---|---|---|---|---|---|
| tgfx · ret-select · surface | 6 | 98 | TgfxRender 122, nitro-thread 22, binder 8 | 149.0 | 61.5 | 3.2 |
| tgfxr · ret-select · surface | 7 | 94 | TgfxRender 106, nitro-thread 13, binder 10 | 148.5 | 58.8 | 4.2 |
| tgfx · ret-select-idle · surface | 10 | 3 | TgfxRender 115, nitro-thread 22, binder 7 | 148.5 | 57.9 | 4.2 |
| tgfxr · ret-select-idle · surface | 10 | 4 | TgfxRender 129, nitro-thread 17, binder 8 | 150.5 | 58.1 | 4.2 |
| tgfx · ret-text · surface | 7 | 96 | TgfxRender 100, nitro-thread 12, binder 8 | 143.4 | 63.0 | 4.2 |
| tgfxr · ret-text · surface | 6 | 58 | TgfxRender 102, binder 10, nitro-thread 9 | 149.4 | 60.0 | 4.3 |
| tgfx · ret-text-idle · surface | 7 | 3 | TgfxRender 103, nitro-thread 12, binder 10 | 149.4 | 60.9 | 4.2 |
| tgfxr · ret-text-idle · surface | 5 | 3 | TgfxRender 89, nitro-thread 10, mali-cmar-backe 9 | 149.4 | 62.4 | 4.2 |
| tgfx · ret-chart · surface | 7 | 96 | TgfxRender 101, nitro-thread 18, binder 7 | 152.7 | 69.8 | 4.2 |
| tgfxr · ret-chart · surface | 6 | 97 | TgfxRender 14, binder 5, hades 4 | 160.8 | 65.7 | 4.2 |
| tgfx · ret-chart-idle · surface | 13 | 3 | TgfxRender 24, binder 6, mali-cmar-backe 4 | 160.5 | 58.9 | 4.2 |
| tgfxr · ret-chart-idle · surface | 13 | 3 | TgfxRender 21, nitro-thread 4, mali-cmar-backe 4 | 160.5 | 57.1 | 4.2 |
| tgfx · ret-direct · surface | 6 | 98 | TgfxRender 43, nitro-thread 18, binder 9 | 145.0 | 63.0 | 4.2 |
| tgfxr · ret-direct · surface | 8 | 98 | TgfxRender 36, binder 13, nitro-thread 12 | 145.0 | 61.1 | 4.2 |
| tgfx · ret-direct-idle · surface | 11 | 4 | TgfxRender 35, nitro-thread 15, binder 11 | 145.0 | 54.8 | 4.2 |
| tgfxr · ret-direct-idle · surface | 12 | 4 | TgfxRender 37, nitro-thread 14, mali-cmar-backe 10 | 145.0 | 56.4 | 4.2 |
| tgfx · ret-tap · surface | 8 | 16 | TgfxRender 145, nitro-thread 16, binder 7 | 148.5 | 60.4 | 4.2 |
| tgfxr · ret-tap · surface | 10 | 11 | TgfxRender 123, nitro-thread 20, binder 8 | 150.5 | 58.3 | 4.2 |
| tgfx · ret-all · surface | 7 | 96 | TgfxRender 128, nitro-thread 16, binder 10 | 149.0 | 63.1 | 4.2 |
| tgfxr · ret-all · surface | 8 | 95 | TgfxRender 115, nitro-thread 11, binder 9 | 148.5 | 59.1 | 4.2 |
| tgfx · ret-noop · surface | 5 | 97 | TgfxRender 149, nitro-thread 20, binder 8 | 149.0 | 62.7 | 4.2 |
| tgfxr · ret-noop · surface | 7 | 97 | TgfxRender 114, nitro-thread 14, binder 7 | 148.5 | 58.8 | 4.2 |
