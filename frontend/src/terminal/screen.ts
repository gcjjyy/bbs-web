import {
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  CANVAS_WIDTH,
  CANVAS_HEIGHT
} from '../constants/terminalConfig'
import type { Cursor, TextAttribute } from '../types/terminal'

export type CellPoint = Cursor
export const MAX_SCROLLBACK_LINES = 1000

// Width 0 marks the trailing half of a double-column character. Cells are
// immutable so that blank rows can share one value across all their columns.
interface Cell {
  readonly text: string
  readonly width: 0 | 1 | 2
  readonly foreground: number
  readonly background: number
}

export interface ScreenRow {
  cells: Cell[]
  dirtyStart: number
  dirtyEnd: number // exclusive
}

const blankCell = (background: number): Cell => ({
  text: ' ',
  width: 1,
  foreground: 15,
  background
})

const blankRow = (background: number): ScreenRow => ({
  cells: Array(SCREEN_WIDTH).fill(blankCell(background)),
  dirtyStart: 0,
  dirtyEnd: SCREEN_WIDTH
})

const emptyScreen = (background: number) =>
  Array.from({ length: SCREEN_HEIGHT }, () => blankRow(background))

let rows = emptyScreen(1)
const history: ScreenRow[] = []
let oldest = 0
let offset = 0

export const getScrollOffset = (): number => offset
export const getScrollbackLength = (): number => history.length

const listeners = new Set<() => void>()
let lastLength = 0
let lastOffset = 0

export const subscribeScreen = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Publish once per received packet, even if it scrolled hundreds of rows.
export const publishScreen = (reset = false): void => {
  if (!reset && lastLength === history.length && lastOffset === offset) return
  lastLength = history.length
  lastOffset = offset
  listeners.forEach((listener) => listener())
}

export const clearScrollback = (): void => {
  history.length = 0
  oldest = 0
  offset = 0
}

export const resetScreen = (): void => {
  rows = emptyScreen(1)
  clearScrollback()
  publishScreen(true)
}

const rememberRow = (row: ScreenRow): void => {
  if (history.length < MAX_SCROLLBACK_LINES) {
    history.push(row)
  } else {
    history[oldest] = row
    oldest = (oldest + 1) % MAX_SCROLLBACK_LINES
  }
  // Hold the viewport in place until the oldest visible line expires.
  if (offset) offset = Math.min(offset + 1, history.length)
}

export const moveViewport = (lines: number): boolean => {
  if (Number.isNaN(lines)) return false
  const previous = offset
  offset = Math.max(0, Math.min(history.length, offset + Math.trunc(lines)))
  return previous !== offset
}

export const getVisibleRow = (y: number): ScreenRow => {
  const index = y - offset
  return index >= 0
    ? rows[index]
    : history[(oldest + history.length + index) % history.length]
}

export const scrollRegion = (
  top: number,
  bottom: number,
  background: number
): void => {
  const [removed] = rows.splice(top, 1)
  rows.splice(bottom, 0, blankRow(background))
  if (top === 0 && bottom === SCREEN_HEIGHT - 1) rememberRow(removed)
}

export const clearPage = (background: number): void => {
  // Most BBS menus replace the whole page instead of scrolling line by line.
  let end = rows.length
  while (end && rows[end - 1].cells.every((cell) => cell.text === ' ')) end--
  for (let y = 0; y < end; y++) rememberRow(rows[y])
  rows = emptyScreen(background)
}

export const isWideCharacter = (x: number, y: number): boolean =>
  x >= 0 && rows[y].cells[x].width !== 1

// Expand either edge through an existing wide glyph. A partial erase or
// overprint must never leave one half of a Korean character behind.
export const eraseCells = (
  y: number,
  start: number,
  end: number,
  background: number
): void => {
  const row = rows[y]
  if (row.cells[start].width === 0) start--
  if (row.cells[end - 1].width === 2) end++
  row.cells.fill(blankCell(background), start, end)
  row.dirtyStart = Math.min(row.dirtyStart, start)
  row.dirtyEnd = Math.max(row.dirtyEnd, end)
}

export const putCharacter = (
  x: number,
  y: number,
  text: string,
  width: 1 | 2,
  attr: TextAttribute
): void => {
  const foreground = attr.reversed ? attr.backgroundColor : attr.textColor
  const background = attr.reversed ? attr.textColor : attr.backgroundColor
  const row = rows[y]
  const end = x + width
  if (row.cells[x].width === 0 || row.cells[end - 1].width === 2) {
    eraseCells(y, x, end, background)
  }
  row.cells[x] = { text, width, foreground, background }
  if (width === 2) {
    row.cells[x + 1] = { text: '', width: 0, foreground, background }
  }
  row.dirtyStart = Math.min(row.dirtyStart, x)
  row.dirtyEnd = Math.max(row.dirtyEnd, end)
}

const clampPoint = ({ x, y }: CellPoint): CellPoint => ({
  x: Math.max(0, Math.min(SCREEN_WIDTH - 1, Math.floor(x))),
  y: Math.max(0, Math.min(SCREEN_HEIGHT - 1, Math.floor(y)))
})

export const getCellAtPoint = (
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number
): CellPoint => {
  const rect = canvas.getBoundingClientRect()
  return clampPoint({
    x: ((clientX - rect.left) * SCREEN_WIDTH) / (rect.width || CANVAS_WIDTH),
    y: ((clientY - rect.top) * SCREEN_HEIGHT) / (rect.height || CANVAS_HEIGHT)
  })
}

export const normalizeSelection = (
  anchor: CellPoint,
  focus: CellPoint
): { start: CellPoint; end: CellPoint } => {
  let start = clampPoint(anchor)
  let end = clampPoint(focus)
  if (start.y > end.y || (start.y === end.y && start.x > end.x)) {
    ;[start, end] = [end, start]
  }
  if (getVisibleRow(start.y).cells[start.x].width === 0) start.x--
  if (getVisibleRow(end.y).cells[end.x].width === 2) end.x++
  return { start, end }
}

export const getSelectedText = (
  anchor: CellPoint,
  focus: CellPoint
): string => {
  const { start, end } = normalizeSelection(anchor, focus)
  const lines: string[] = []
  for (let y = start.y; y <= end.y; y++) {
    const { cells } = getVisibleRow(y)
    const first = y === start.y ? start.x : 0
    const last = y === end.y ? end.x : SCREEN_WIDTH - 1
    let line = ''
    for (let x = first; x <= last; x++) line += cells[x].text
    lines.push(line.trimEnd())
  }
  return lines.join('\n').trimEnd()
}

export const getVisibleText = (): string =>
  getSelectedText({ x: 0, y: 0 }, { x: SCREEN_WIDTH - 1, y: SCREEN_HEIGHT - 1 })

// Map UTF-16 offsets to actual cells for searching and smart mouse hit boxes.
// A negative y refers to rows above the current viewport.
export const getRowText = (y: number, first = 0) => {
  const { cells } = getVisibleRow(y)
  let text = ''
  const columns: number[] = []
  for (let x = first; x < cells.length; x++) {
    const glyph = cells[x].text
    text += glyph
    for (let j = 0; j < glyph.length; j++) columns.push(x)
  }
  columns.push(cells.length)
  return { text: text.trimEnd(), columns }
}

// Search in display order, wrapping once through the scrollback ring.
export const findScreenText = (query: string, after?: CellPoint) => {
  if (!query) return
  const count = history.length + SCREEN_HEIGHT
  const top = history.length - offset
  const start = top + (after?.y ?? 0)
  for (let i = 0; i < count + (after ? 1 : 0); i++) {
    const row = (start + i) % count
    const first = i === 0 && after ? after.x + 1 : 0
    const { text, columns } = getRowText(row - top, first)
    const index = text.indexOf(query)
    if (index < 0) continue

    const nextTop =
      row >= top && row < top + SCREEN_HEIGHT
        ? top
        : Math.min(
            history.length,
            Math.max(0, row - Math.floor(SCREEN_HEIGHT / 2))
          )
    const y = row - nextTop
    return {
      scroll: top - nextTop,
      start: { x: columns[index], y },
      end: { x: columns[index + query.length - 1], y }
    }
  }
}
