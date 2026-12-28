import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  FONT_WIDTH,
  SCREEN_WIDTH
} from '../constants/terminalConfig'
import { getTerminalCanvasFont } from '../utils/terminalFont'

// Keep both layers on one grid. A whole number of device pixels per cell also
// keeps scroll copies aligned, even with browser zoom or fractional DPI.
export function resizeTerminalLayers(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  font: string
): boolean {
  const width = canvas.getBoundingClientRect().width
  if (!width) return false
  const cell = Math.round((width * window.devicePixelRatio) / SCREEN_WIDTH)
  // Retain the original pixel grid on small displays. Four times the original
  // resolution covers a 4K display without allocating unbounded canvas memory.
  const scale = Math.max(1, Math.min(4, cell / FONT_WIDTH))
  let changed = false
  for (const layer of [canvas, overlay]) {
    if (
      layer.width === CANVAS_WIDTH * scale &&
      layer.height === CANVAS_HEIGHT * scale
    )
      continue
    layer.width = CANVAS_WIDTH * scale
    layer.height = CANVAS_HEIGHT * scale
    const ctx = layer.getContext('2d')
    if (!ctx) continue
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.font = getTerminalCanvasFont(font)
    ctx.textBaseline = 'top'
    changed = true
  }
  return changed
}
