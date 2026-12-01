# tgfx-core

The engine every react-native-tgfx framework package shares: the C++ renderer and its Nitro hybrids, the iOS and Android platform code, the prebuilt tgfx libraries, and the TypeScript scene compiler, reconciler, components and hooks. It is not published on its own.

`scripts/sync-core.mjs` copies this folder into `core/` inside each framework package, such as `packages/react-native-tgfx/core`, which builds and publishes it as part of that package. `bun install` runs the copy. After editing a file here, run `bun run sync-core`, or keep `bun run sync-core --watch` running next to Metro. Edit the files here, never the copies: the copies are read-only, and each sync replaces the ones whose source changed.

The Kotlin in `android/` calls `TgfxHost`, which each framework package provides to load its native library and reach the application context. The TypeScript reaches what differs between frameworks through import aliases that each framework package maps in the `imports` field of its package.json:

| Alias | Provides |
|---|---|
| `#tgfx/nitro` | The Nitro runtime: `NitroModules`, the spec decorators and types |
| `#tgfx/reanimated` | Reanimated and Worklets, when they are installed |
| `#tgfx/assets` | `resolveAssetSource` for bundled assets |
| `#tgfx/view` | The native canvas view, its view props and how it takes a background |
| `#nitro/*` | The package's generated Nitro classes |

A framework package provides, besides those aliases:

- a Kotlin `com.margelo.nitro.tgfx.TgfxHost` object with `loadLibrary()` and `applicationContext`, which `TgfxNative` calls, and `prepare()`, which `Tgfx.prewarm()` calls on the calling thread before it posts to the render thread,
- a SwiftPM target named `NitroTgfxObjC` holding `ios/*.mm`, which `HybridTgfxVideo.swift` imports,
- a `nitro.json` with the `tgfx` namespace and the `NitroTgfx` module name, which the generated C++ and the JNI symbol names assume,
- on Android, a Java VM handed to `tgfx::JNIEnvironment::SetJavaVM` and `tgfxrn::setPlatformAssetVm` before the first hybrid is created.

The unit tests in `src/__tests__` run in `packages/react-native-tgfx` with `bun run test`; they mock the React Native module names. `tsconfig.json` here points the aliases at react-native-tgfx so editors can type-check this folder.
