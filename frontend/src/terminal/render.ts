import {
  CANVAS_WIDTH,
  FONT_WIDTH,
  FONT_HEIGHT,
  SCREEN_WIDTH,
  SCREEN_HEIGHT
} from '../constants/terminalConfig'
import {
  getTerminalCanvasFont,
  getTerminalFontForChar
} from '../utils/terminalFont'
import { getVisibleRow, type ScreenRow } from './screen'
import { terminalState } from './state'

// ESC[=901B through ESC[=905B represent nonstandard EUC-KR blocks. Store
// their Unicode equivalents for copying, and paint them without font gaps.
export const BLOCKS = ['█', '▀', '▄', '▌', '▐']

const drawCharacter = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number
): void => {
  const width = FONT_WIDTH * 2
  switch (text) {
    case '█':
      return ctx.fillRect(x, y, width, FONT_HEIGHT)
    case '▀':
      return ctx.fillRect(x, y, width, FONT_HEIGHT / 2)
    case '▄':
      return ctx.fillRect(x, y + FONT_HEIGHT / 2, width, FONT_HEIGHT / 2)
    case '▌':
      return ctx.fillRect(x, y, FONT_WIDTH, FONT_HEIGHT)
    case '▐':
      return ctx.fillRect(x + FONT_WIDTH, y, FONT_WIDTH, FONT_HEIGHT)
  }

  const font = getTerminalFontForChar(
    text,
    terminalState.selectedFont,
    terminalState.latinFont
  )
  if (font === terminalState.selectedFont) {
    ctx.fillText(text, x, y)
  } else {
    const previousFont = ctx.font
    ctx.font = getTerminalCanvasFont(font)
    ctx.fillText(text, x, y)
    ctx.font = previousFont
  }
}

const drawRow = (
  ctx: CanvasRenderingContext2D,
  row: ScreenRow,
  y: number,
  redraw: boolean
): void => {
  const { cells } = row
  const start = redraw ? 0 : row.dirtyStart
  const end = redraw ? SCREEN_WIDTH : row.dirtyEnd
  const py = y * FONT_HEIGHT

  // Paint each continuous background once, then the visible glyphs.
  for (let x = start; x < end;) {
    const first = x
    const background = cells[x].background
    while (x < end && cells[x].background === background) x++
    ctx.fillStyle = terminalState.COLOR[background]
    ctx.fillRect(first * FONT_WIDTH, py, (x - first) * FONT_WIDTH, FONT_HEIGHT)
  }

  for (let x = start; x < end; x++) {
    const { foreground, text } = cells[x]
    if (text === '' || text === ' ') continue
    ctx.fillStyle = terminalState.COLOR[foreground]
    drawCharacter(ctx, text, x * FONT_WIDTH, py)
  }
  row.dirtyStart = SCREEN_WIDTH
  row.dirtyEnd = 0
}

let previousContext: CanvasRenderingContext2D | null = null
let previousRows: ScreenRow[] = []

// A packet or wheel event may scroll several lines. Copy the contiguous
// rows that moved in one operation, then apply any edits to those rows.
const copyScrolledRows = (
  ctx: CanvasRenderingContext2D,
  rows: ScreenRow[]
): void => {
  let top = rows.findIndex((row, y) => row !== previousRows[y])
  if (top < 0) return
  let source = previousRows.indexOf(rows[top], top + 1)
  if (source < 0) {
    source = top
    top = rows.indexOf(previousRows[source], source + 1)
    if (top < 0) return
  }

  let count = 0
  while (
    Math.max(source, top) + count < SCREEN_HEIGHT &&
    rows[top + count] === previousRows[source + count]
  ) {
    count++
  }
  // drawImage reads device pixels but writes through the context transform.
  const scale = ctx.canvas.width / CANVAS_WIDTH
  ctx.drawImage(
    ctx.canvas,
    0,
    source * FONT_HEIGHT * scale,
    ctx.canvas.width,
    count * FONT_HEIGHT * scale,
    0,
    top * FONT_HEIGHT,
    CANVAS_WIDTH,
    count * FONT_HEIGHT
  )
  previousRows.copyWithin(top, source, source + count)
}

export const renderScreen = (force = false): void => {
  const ctx = terminalState.ctx2d
  if (!ctx) return
  const rows = Array.from({ length: SCREEN_HEIGHT }, (_, y) => getVisibleRow(y))
  const redraw = force || previousContext !== ctx
  if (!redraw) copyScrolledRows(ctx, rows)
  for (let y = 0; y < SCREEN_HEIGHT; y++) {
    const row = rows[y]
    const replace = redraw || previousRows[y] !== row
    if (replace || row.dirtyStart < row.dirtyEnd) {
      drawRow(ctx, row, y, replace)
    }
  }
  previousRows = rows
  previousContext = ctx
}
