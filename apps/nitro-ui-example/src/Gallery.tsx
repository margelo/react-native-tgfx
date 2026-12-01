import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'nitro-ui-core'
import { Text as Label, View } from 'nitro-ui-renderer'
import {
  Blur,
  Canvas,
  Circle,
  DashPathEffect,
  DiamondGradient,
  DropShadow,
  Fill,
  Group,
  ImageShader,
  Line,
  LinearGradient,
  Mask,
  Oval,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Scene,
  SweepGradient,
  Text,
  TgfxImage,
  TgfxNativeView,
  circle,
  fill,
  group,
  linearGradient,
  loadFonts,
  mask,
  rect,
  rrect,
  text,
  useImage,
  useNode,
  type TgfxViewRef,
} from 'nitro-ui-tgfx'
import { asset, files } from '../tests/files'

const CELL = 112
const SCALE = CELL / 200
const FAMILY = 'PT Serif'

function Cell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View layout={{ width: CELL, marginRight: 8, marginBottom: 8 }}>
      <View layout={{ width: CELL, height: CELL }}>{children}</View>
      <Label layout={{ marginTop: 2 }}>{title}</Label>
    </View>
  )
}

function Scaled({ children }: { children: ReactNode }) {
  return (
    <Canvas layout={{ flex: 1 }} composite="texture" opaque>
      <Group transform={[{ scale: SCALE }]}>{children}</Group>
    </Canvas>
  )
}

function Shapes() {
  return (
    <Scaled>
      <Fill color="white" />
      <Rect x={10} y={10} width={80} height={50} color="#4F8EF7" />
      <RoundedRect x={106} y={10} width={80} height={50} r={16} color="#34C759" />
      <Circle cx={50} cy={110} r={36} color="#FF9500" />
      <Oval x={100} y={78} width={90} height={64} color="#AF52DE" />
      <Line x1={12} y1={165} x2={188} y2={165} color="#1C1C1E" style="stroke" strokeWidth={6} />
      <Path path="M12 190 q44 -26 88 0 t88 0" color="#5856D6" />
    </Scaled>
  )
}

function Paths() {
  return (
    <Scaled>
      <Fill color="white" />
      <Path path="M100 14 L124 76 L190 76 L136 116 L156 180 L100 142 L44 180 L64 116 L10 76 L76 76 Z" color="#FFCC00" />
      <Path path="M100 14 L124 76 L190 76 L136 116 L156 180 L100 142 L44 180 L64 116 L10 76 L76 76 Z" color="#1C1C1E" style="stroke" strokeWidth={4} />
      <Path path="M10 190 C60 120 140 260 190 190" color="#0A84FF" style="stroke" strokeWidth={5}>
        <DashPathEffect intervals={[12, 8]} />
      </Path>
    </Scaled>
  )
}

function Texts({ fonts }: { fonts: boolean }) {
  return (
    <Scaled>
      <Fill color="white" />
      <Text x={8} y={40} text="System font" fontSize={26} color="#111" />
      {fonts ? (
        <>
          <Text x={8} y={86} text="PT Serif" fontSize={30} fontFamily={FAMILY} color="#111" />
          <Text x={8} y={128} text="Bold 700" fontSize={30} fontFamily={FAMILY} fontWeight="bold" color="#0A84FF" />
          <Text x={8} y={176} text="gradient" fontSize={40} fontFamily={FAMILY}>
            <LinearGradient start={{ x: 8, y: 0 }} end={{ x: 190, y: 0 }} colors={['#FF6CAB', '#7366FF']} />
          </Text>
        </>
      ) : null}
    </Scaled>
  )
}

function Gradients() {
  return (
    <Scaled>
      <Fill color="white" />
      <Rect x={4} y={4} width={92} height={92}>
        <LinearGradient start={{ x: 4, y: 4 }} end={{ x: 96, y: 96 }} colors={['#FF6CAB', '#7366FF']} />
      </Rect>
      <Rect x={104} y={4} width={92} height={92}>
        <RadialGradient center={{ x: 150, y: 50 }} r={46} colors={['#FFE259', '#FFA751']} />
      </Rect>
      <Rect x={4} y={104} width={92} height={92}>
        <SweepGradient c={{ x: 50, y: 150 }} colors={['#11998e', '#38ef7d', '#11998e']} />
      </Rect>
      <Rect x={104} y={104} width={92} height={92}>
        <DiamondGradient center={{ x: 150, y: 150 }} r={46} colors={['#0A84FF', '#001E3C']} />
      </Rect>
    </Scaled>
  )
}

function Images() {
  const photo = useImage(asset('sample.png'))
  const tile = useImage(asset('tile.png'))
  return (
    <Scaled>
      <Fill color="white" />
      {photo == null ? null : <TgfxImage image={photo} x={8} y={8} width={184} height={110} fit="cover" />}
      {tile == null ? null : (
        <RoundedRect x={8} y={128} width={184} height={64} r={12}>
          <ImageShader image={tile} tx="repeat" ty="repeat" />
        </RoundedRect>
      )}
    </Scaled>
  )
}

function Effects() {
  return (
    <Scaled>
      <Fill color="#101725" />
      <Circle cx={56} cy={56} r={26} color="#6aa9ff">
        <Blur blur={12} />
      </Circle>
      <Circle cx={56} cy={56} r={26} color="#dceaff" />
      <RoundedRect x={116} y={34} width={64} height={44} r={10} color="#f2c088">
        <Blur blurX={14} blurY={0} />
      </RoundedRect>
      <RoundedRect x={30} y={120} width={140} height={52} r={14} color="#f5f7fa">
        <DropShadow dx={0} dy={7} blur={7} color="rgba(0,0,0,0.7)" />
      </RoundedRect>
    </Scaled>
  )
}

function GroupsAndMasks() {
  return (
    <Scaled>
      <Fill color="white" />
      <Group transform={[{ translateX: 50 }, { translateY: 46 }, { rotate: '25deg' }]}>
        <Rect x={-30} y={-20} width={60} height={40} color="#FF9500" />
      </Group>
      <Group transform={[{ translateX: 150 }, { translateY: 46 }, { skewX: 0.4 }]}>
        <Rect x={-25} y={-20} width={50} height={40} color="#AF52DE" />
      </Group>
      <Mask mode="alpha" mask={<Circle cx={50} cy={145} r={42} color="black" />}>
        <Rect x={0} y={100} width={100} height={100} color="#0A84FF" />
      </Mask>
      <Mask
        mode="luminance"
        mask={
          <Rect x={104} y={104} width={92} height={88}>
            <LinearGradient start={{ x: 104, y: 0 }} end={{ x: 196, y: 0 }} colors={['#ffffff', '#000000']} />
          </Rect>
        }
      >
        <RoundedRect x={104} y={104} width={92} height={88} r={12} color="#FF2D55" />
      </Mask>
    </Scaled>
  )
}

function ImperativeScene() {
  const scene = useRef<Scene | null>(null)
  const detach = useRef<(() => void) | null>(null)
  const attach = useRef((ref: TgfxViewRef | null) => {
    if (ref == null) return
    if (scene.current == null) {
      scene.current = Scene.from([
        group({ transform: [{ scale: SCALE }] }, [
          fill({ color: '#f2f2f7' }),
          rect({ x: 16, y: 16, width: 60, height: 40, color: '#0A84FF' }),
          circle({ cx: 140, cy: 50, r: 30 }, [
            linearGradient({ start: { x: 110, y: 20 }, end: { x: 170, y: 80 }, colors: ['#ff3b30', '#ffcc00'] }),
          ]),
          group({ transform: [{ translate: [20, 110] }, { rotate: 0.2 }] }, [
            rrect({ x: 0, y: 0, width: 70, height: 40, r: 10, color: '#34c759' }),
          ]),
          mask({ mask: rect({ x: 110, y: 110, width: 60, height: 60, color: 'white' }) }, [
            circle({ cx: 140, cy: 140, r: 40, color: '#5856d6' }),
          ]),
          text({ x: 16, y: 190, text: 'scene', fontSize: 16, color: '#111' }),
        ]),
      ])
    }
    detach.current?.()
    detach.current = scene.current.attach(ref)
  })
  useEffect(
    () => () => {
      detach.current?.()
      scene.current?.dispose()
    },
    []
  )
  return <TgfxNativeView inHierarchy={true} opaque={true} layout={{ flex: 1 }} ref={attach.current} />
}

function Animated({ onTick }: { onTick: (frame: number) => void }) {
  const dot = useNode()
  const [hue, setHue] = useState(0)
  useEffect(() => {
    let frame = 0
    const timer = setInterval(() => {
      frame += 1
      const angle = frame / 20
      dot.set({ cx: 100 + 60 * Math.cos(angle), cy: 100 + 60 * Math.sin(angle) })
      if (frame % 30 === 0) {
        setHue((value) => (value + 1) % 3)
        onTick(frame)
      }
    }, 16)
    return () => clearInterval(timer)
  }, [])
  const ring = ['#0A84FF', '#34C759', '#FF9500'][hue] ?? '#0A84FF'
  return (
    <Scaled>
      <Fill color="white" />
      <Circle cx={100} cy={100} r={60} color={ring} style="stroke" strokeWidth={6} />
      <Circle ref={dot} cx={160} cy={100} r={18} color="#FF3B30" />
    </Scaled>
  )
}

export function Gallery({ status }: { status: string }) {
  const [fonts, setFonts] = useState(false)
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    loadFonts({ [FAMILY]: [asset('PT_Serif-Web-Regular.ttf'), asset('PT_Serif-Web-Bold.ttf')] })
      .then(() => setFonts(true))
      .catch((error: unknown) => console.log(`TGFX_GALLERY fonts failed: ${String(error)}`))
    if (Platform.OS === 'android') console.log(`TGFX_GALLERY prewarm ${files.readText('@prewarm')}`)
    console.log('TGFX_GALLERY shown')
  }, [])
  return (
    <View layout={{ flex: 1, paddingTop: 64, paddingLeft: 12 }} style={{ background: 0xffffffff }}>
      <Label layout={{ marginBottom: 8, marginRight: 12 }}>{status}</Label>
      <View layout={{ flexDirection: 'row' }}>
        <Cell title="shapes">
          <Shapes />
        </Cell>
        <Cell title="paths">
          <Paths />
        </Cell>
        <Cell title="text">
          <Texts fonts={fonts} />
        </Cell>
      </View>
      <View layout={{ flexDirection: 'row' }}>
        <Cell title="gradients">
          <Gradients />
        </Cell>
        <Cell title="images">
          <Images />
        </Cell>
        <Cell title="effects">
          <Effects />
        </Cell>
      </View>
      <View layout={{ flexDirection: 'row' }}>
        <Cell title="groups, masks">
          <GroupsAndMasks />
        </Cell>
        <Cell title="imperative">
          <ImperativeScene />
        </Cell>
        <Cell title={`animation ${frame}`}>
          <Animated onTick={setFrame} />
        </Cell>
      </View>
    </View>
  )
}
