import type { TestResult } from '../harness'
import { fill, rect, renderToImage } from 'nitro-ui-tgfx'

export async function reloadCheck(): Promise<TestResult> {
  const started = Date.now()
  let message: string | undefined
  try {
    const image = await renderToImage(
      [fill({ color: '#ffffff' }), rect({ x: 2, y: 2, width: 4, height: 4, color: '#ff2d55' })],
      { width: 8, height: 8 },
    )
    const bytes = new Uint8Array(await image.encode('raw'))
    image.dispose()
    const corner = [bytes[0], bytes[1], bytes[2], bytes[3]].join(',')
    const at = (4 * 8 + 4) * 4
    const middle = [bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]].join(',')
    if (corner !== '255,255,255,255') message = `corner pixel was ${corner}`
    else if (middle !== '255,45,85,255') message = `middle pixel was ${middle}`
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  return {
    suite: 'runtime reload',
    title: 'renders offscreen in the runtime that replaced the first one',
    status: message === undefined ? 'passed' : 'failed',
    message: message,
    ms: Date.now() - started,
  }
}
