# nitro-ui-tgfx

A declarative, Skia-style GPU 2D canvas for [NitroUI](https://nitro-ui.com), backed by Tencent's [tgfx](https://github.com/Tencent/tgfx). It shares its engine with [react-native-tgfx](https://github.com/margelo/react-native-tgfx) and keeps the same JavaScript API. Drawing runs with Metal on iOS and with Vulkan or OpenGL ES on 64-bit Android.

Install the package and prepare the app. NitroUI finds the package through the app's dependencies, so `app.json` needs no `modules` entry.

```sh
bun add nitro-ui-tgfx
bun run nitro-ui prepare
```

Rebuild the native app afterwards.

Draw inside a `Canvas`. It takes NitroUI's `layout` and `style` view props.

```tsx
import { Canvas, Circle, LinearGradient, Path, Rect, Text, TgfxImage, useImage } from 'nitro-ui-tgfx'

export function Hello({ photoPath }: { photoPath: string }) {
  const photo = useImage(photoPath)
  return (
    <Canvas layout={{ flex: 1 }}>
      <Rect x={0} y={0} width={120} height={80} color="lightblue" />
      <Circle cx={160} cy={120} r={40} color="red" style="stroke" strokeWidth={6} />
      <Path path="M0 200 q40 -60 80 0 t80 0" color="#5856D6" style="stroke" strokeWidth={5} />
      <Rect x={0} y={260} width={160} height={70}>
        <LinearGradient start={{ x: 0, y: 260 }} end={{ x: 160, y: 330 }} colors={['#FF6CAB', '#7366FF']} />
      </Rect>
      {photo == null ? null : <TgfxImage image={photo} x={180} y={260} width={96} height={96} fit="cover" />}
      <Text x={0} y={380} text="Hello tgfx" fontSize={24} color="#111" />
    </Canvas>
  )
}
```

Components, hooks, the imperative `Scene` API, offscreen rendering and the PNG, JPEG, WebP, SVG and PDF exports work as in react-native-tgfx, and its documentation applies with the differences below.

## Repository layout

The engine lives in `packages/tgfx-core`: the C++ renderer, the iOS and Android platform code, the prebuilt tgfx libraries and the TypeScript compiler, reconciler, components and hooks. `bun install` copies it into `core/` here, and the published package carries that copy. Edit `packages/tgfx-core`, never `core/`. This package holds only what is specific to NitroUI: the view that core's `Canvas` renders through, the native view and its spec, the Swift and Kotlin view and video classes and the build files.

`apps/nitro-ui-example` runs the package's on-device test suite and a gallery.

## Android

tgfx renders with Vulkan by default. Add `TgfxVulkan=OFF` to the app's `android/gradle.properties` to use OpenGL ES instead.

Known issue: when a canvas changes size after it mounts, Android keeps drawing it at its previous size, stretched to the new one, until its size changes again.

To build the GPU device and the font table before the first canvas mounts, call `Tgfx.prewarm()` from `Application.onCreate`, or from your `NitroActivity` before `super.onCreate`. It returns immediately: it sets up NitroUI's native library loader on the calling thread and does the rest on tgfx's render thread. On iOS, set `TgfxPrewarm` to `YES` in the app's `Info.plist`.

## Differences from react-native-tgfx

- `Canvas` takes NitroUI's `layout` and `style` props instead of React Native's `style`. A `style.background` color is drawn into the scene, as `backgroundColor` is in react-native-tgfx.
- `TgfxNativeView` hands out its native methods through `ref` instead of `hybridRef`. The ref forwards `toString`, `equals` and `dispose` to the native view.
- A canvas frees its GPU resources when its native view object is collected or the JavaScript runtime reloads, not when it unmounts: NitroUI does not tell a native view that it was unmounted.
- Image, font and video sources are file paths, URLs, `data:` URIs or base64 strings. A NitroUI import is an `ImageLoader` or a font name, never a number, so numeric asset ids are refused.
- `useCanvasPress` still takes an event with `nativeEvent.locationX` and `locationY`. NitroUI's gestures do not report a location yet, so the caller has to supply the point.

## Not yet supported

NitroUI has no worklet runtime and no Reanimated. These throw an error that says so:

- `useClock` and `createClock`
- `useVideo` and `createVideoPlayer`. `loadVideo` works: call `updateFrame()` on the video from the JS thread while it plays to pull the newest frame.
- `useCameraFrame` and `createCameraFrameSink`, and with them `CameraFrame`

Also not supported yet:

- Shared values as props. A shared value prop is drawn with the value it has when the canvas commits and does not follow writes in between.
- A shared value as the `viewport`. The canvas ignores it and stays at zoom 1 with no offset.
- Scenes and offscreen surfaces driven from another runtime.

The components inside the prebuilt libraries and their licenses are listed in `THIRD_PARTY_NOTICES.md`.
