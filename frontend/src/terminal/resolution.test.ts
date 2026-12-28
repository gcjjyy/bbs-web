import { vi } from 'vitest'
import { resizeTerminalLayers } from './resolution'
import { DEFAULT_FONT } from '../constants/terminalConfig'
import { getTerminalCanvasFont } from '../utils/terminalFont'

function makeLayer() {
  const el = document.createElement('canvas')
  const ctx = el.getContext('2d')!
  vi.spyOn(el, 'getContext').mockReturnValue(ctx)
  return { el, ctx }
}

afterEach(() => vi.unstubAllGlobals())

test.each([
  [320, 1, 640, 528],
  [800, 1, 800, 660],
  [960, 1.25, 1200, 990],
  [390, 3, 1200, 990],
  [1920, 2, 2560, 2112]
])(
  'keeps cells square for Hangul at width %i and pixel ratio %f',
  (width, dpr, pixels, height) => {
    vi.stubGlobal('devicePixelRatio', dpr)
    const surface = makeLayer()
    const overlay = makeLayer()
    surface.el.getBoundingClientRect = () => ({ width }) as DOMRect
    const resize = () =>
      resizeTerminalLayers(surface.el, overlay.el, DEFAULT_FONT)
    expect(resize()).toBe(true)
    expect(resize()).toBe(false)
    for (const { el, ctx } of [surface, overlay]) {
      expect([el.width, el.height]).toEqual([pixels, height])
      expect(el.width / 40).toBe(el.height / 33)
      expect(ctx.setTransform).toHaveBeenCalledExactlyOnceWith(
        pixels / 640,
        0,
        0,
        pixels / 640,
        0,
        0
      )
      expect(ctx.font).toBe(getTerminalCanvasFont(DEFAULT_FONT))
      expect(ctx.textBaseline).toBe('top')
    }
  }
)
