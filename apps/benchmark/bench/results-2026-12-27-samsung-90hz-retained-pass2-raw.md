# tgfx vs skia bench (complete)

| engine · scene · view | Present FPS | UI FPS | JS FPS | commits/s | JS ms/commit | CPU % (1 core = 100) | PSS MB | thermal | CPU cap % | ticks |
|---|---|---|---|---|---|---|---|---|---|---|
| tgfxr · ret-select · surface | 49.8 | 89 | 61 | 60 | 16.2 | 252 | 303.7 | 1 | 68 | 25 |
| tgfx · ret-select · surface | 17.4 | 89 | 26 | 25 | 39.0 | 269 | 304.6 | 1 | 60 | 25 |
| tgfxr · ret-select-idle · surface | 60.3 | 91 | 91 | 0 | - | 187 | 291.1 | 1 | 80 | 25 |
| tgfx · ret-select-idle · surface | 38.9 | 90 | 90 | 0 | - | 180 | 288.7 | 1 | 64 | 25 |
| tgfxr · ret-text · surface | 70.8 | 90 | 88 | 88 | 8.8 | 206 | 297.4 | 1 | 60 | 25 |
| tgfx · ret-text · surface | 16.3 | 89 | 79 | 79 | 12.3 | 232 | 293.4 | 1 | 64 | 25 |
| tgfxr · ret-text-idle · surface | 72.9 | 90 | 90 | 0 | - | 145 | 287.5 | 1 | 60 | 25 |
| tgfx · ret-text-idle · surface | 90.3 | 91 | 90 | 0 | - | 133 | 287.9 | 1 | 68 | 25 |
| tgfxr · ret-chart · surface | 35.5 | 91 | 78 | 78 | 12.5 | 131 | 315.0 | 1 | 95 | 25 |
| tgfx · ret-chart · surface | 16.3 | 89 | 29 | 28 | 34.8 | 246 | 311.4 | 1 | 64 | 25 |
| tgfxr · ret-chart-idle · surface | 35.0 | 91 | 90 | 0 | - | 50 | 299.1 | 1 | 98 | 25 |
| tgfx · ret-chart-idle · surface | 35.1 | 91 | 91 | 0 | - | 51 | 296.6 | 1 | 100 | 25 |
| tgfxr · ret-direct · surface | 90.5 | 90 | 61 | 54 | 18.4 | 167 | 294.7 | 1 | 72 | 25 |
| tgfx · ret-direct · surface | 89.8 | 90 | 42 | 32 | 31.2 | 188 | 297.2 | 1 | 64 | 25 |
| tgfxr · ret-direct-idle · surface | 89.0 | 90 | 90 | 0 | - | 95 | 278.0 | 1 | 64 | 25 |
| tgfx · ret-direct-idle · surface | 89.6 | 90 | 90 | 0 | - | 99 | 276.2 | 1 | 64 | 25 |
| tgfxr · ret-tap · surface | 39.4 | 90 | 85 | 4 | 24.6 | 176 | 295.0 | 1 | 60 | 25 |
| tgfx · ret-tap · surface | 56.6 | 91 | 83 | 4 | 35.9 | 206 | 295.5 | 2 | 68 | 25 |
| tgfxr · ret-all · surface | 43.3 | 90 | 24 | 23 | 42.6 | 252 | 300.6 | 1 | 64 | 25 |
| tgfx · ret-all · surface | 17.1 | 89 | 26 | 25 | 38.2 | 268 | 303.4 | 1 | 60 | 25 |
| tgfxr · ret-noop · surface | 49.6 | 90 | 68 | 66 | 14.2 | 254 | 299.4 | 2 | 72 | 25 |
| tgfx · ret-noop · surface | 21.9 | 89 | 36 | 35 | 28.2 | 273 | 302.9 | 1 | 64 | 25 |

`commits/s` and `JS ms/commit` are the React commits of a `ret-*` scene and the JS-thread time of one, from the render of the scene to the program handed to the view.

`thermal` is the highest Android thermal status (0 none … 3 severe) seen at the start of the combo's runs. `CPU cap %` is the lowest scaling_max_freq / cpuinfo_max_freq seen during them: below 100 the kernel was throttling, whatever the status says.

## Where the CPU and memory go

| engine · scene · view | UI thread % | JS thread % | busiest other threads % | Graphics MB | Native MB | Java MB |
|---|---|---|---|---|---|---|
| tgfxr · ret-select · surface | 6 | 97 | TgfxRender 123, nitro-thread 17, binder 11 | 148.5 | 58.8 | 4.2 |
| tgfx · ret-select · surface | 7 | 96 | TgfxRender 135, nitro-thread 16, binder 9 | 149.0 | 61.3 | 4.2 |
| tgfxr · ret-select-idle · surface | 7 | 3 | TgfxRender 139, nitro-thread 22, binder 8 | 148.5 | 59.9 | 4.2 |
| tgfx · ret-select-idle · surface | 10 | 4 | TgfxRender 129, nitro-thread 18, binder 8 | 148.5 | 58.9 | 4.2 |
| tgfxr · ret-text · surface | 7 | 68 | TgfxRender 102, nitro-thread 10, binder 10 | 149.4 | 60.4 | 4.2 |
| tgfx · ret-text · surface | 5 | 97 | TgfxRender 116, nitro-thread 8, binder 8 | 143.4 | 59.9 | 4.2 |
| tgfxr · ret-text-idle · surface | 7 | 3 | TgfxRender 102, nitro-thread 12, binder 11 | 149.4 | 59.5 | 4.2 |
| tgfx · ret-text-idle · surface | 6 | 3 | TgfxRender 100, binder 9, mali-cmar-backe 9 | 149.4 | 59.4 | 4.2 |
| tgfxr · ret-chart · surface | 6 | 97 | TgfxRender 14, binder 5, hades 4 | 160.9 | 65.5 | 4.2 |
| tgfx · ret-chart · surface | 7 | 95 | TgfxRender 127, nitro-thread 24, binder 8 | 152.7 | 70.9 | 4.2 |
| tgfxr · ret-chart-idle · surface | 12 | 3 | TgfxRender 23, binder 6, mali-cmar-backe 4 | 160.5 | 59.0 | 4.2 |
| tgfx · ret-chart-idle · surface | 12 | 3 | TgfxRender 20, binder 6, mali-cmar-backe 4 | 160.5 | 56.4 | 4.2 |
| tgfxr · ret-direct · surface | 6 | 99 | TgfxRender 23, nitro-thread 17, binder 11 | 145.0 | 58.9 | 4.2 |
| tgfx · ret-direct · surface | 6 | 100 | TgfxRender 55, nitro-thread 12, mali-cmar-backe 9 | 144.0 | 63.2 | 4.2 |
| tgfxr · ret-direct-idle · surface | 12 | 4 | TgfxRender 31, nitro-thread 22, binder 13 | 143.0 | 55.8 | 4.2 |
| tgfx · ret-direct-idle · surface | 12 | 4 | TgfxRender 37, nitro-thread 14, binder 11 | 145.0 | 54.6 | 4.2 |
| tgfxr · ret-tap · surface | 9 | 11 | TgfxRender 118, nitro-thread 16, binder 5 | 148.5 | 59.1 | 4.2 |
| tgfx · ret-tap · surface | 6 | 13 | TgfxRender 140, nitro-thread 22, binder 7 | 148.5 | 60.8 | 4.2 |
| tgfxr · ret-all · surface | 6 | 97 | TgfxRender 118, nitro-thread 19, binder 10 | 148.5 | 59.9 | 4.2 |
| tgfx · ret-all · surface | 7 | 96 | TgfxRender 138, nitro-thread 16, binder 8 | 149.0 | 62.8 | 4.2 |
| tgfxr · ret-noop · surface | 6 | 97 | TgfxRender 110, nitro-thread 20, binder 10 | 148.5 | 59.1 | 4.2 |
| tgfx · ret-noop · surface | 5 | 98 | TgfxRender 151, nitro-thread 20, binder 8 | 149.0 | 61.6 | 4.2 |
