import { vi } from 'vitest'
import { redrawTerminal, scrollTerminal, write } from './emulation'
import {
  MAX_SCROLLBACK_LINES,
  findScreenText,
  getCellAtPoint,
  getScrollOffset,
  getScrollbackLength,
  getSelectedText,
  getVisibleText,
  normalizeSelection,
  subscribeScreen
} from './screen'
import { resetTerminalState, terminalState } from './state'
import {
  setTerminalComposition,
  setupTerminalInputOverlay
} from './inputOverlay'

const terminal = { current: document.createElement('canvas') }
const box = { current: document.createElement('div') }
const command = { current: document.createElement('textarea') }
const output = (text: string) => write(text, terminal, box, command)
const scroll = (lines: number) => scrollTerminal(lines, terminal, box, command)

beforeEach(() => {
  resetTerminalState()
  terminalState.ctx2d = terminal.current.getContext('2d')
  redrawTerminal(terminal, box, command)
})

test('copies only visible cells with indentation and blank rows preserved', () => {
  output('  \x1b[91m제목\x1b[m  \r\n\r\nABC\bZ   ')
  expect(getVisibleText()).toBe('  제목\n\nABZ')
  expect(getSelectedText({ x: 1, y: 2 }, { x: 3, y: 0 })).toBe('제목\n\nAB')
})

test('either half of a Korean character selects the full glyph', () => {
  output('한글')
  expect(normalizeSelection({ x: 2, y: 0 }, { x: 1, y: 0 })).toEqual({
    start: { x: 0, y: 0 },
    end: { x: 3, y: 0 }
  })
  expect(getSelectedText({ x: 3, y: 0 }, { x: 3, y: 0 })).toBe('글')
  expect(getSelectedText({ x: 0, y: 0 }, { x: 0, y: 0 })).toBe('한')
})

test('pointer positions use the scaled canvas and clamp to the last cell', () => {
  const canvas = document.createElement('canvas')
  canvas.getBoundingClientRect = () =>
    ({ width: 320, height: 264, left: 7, top: 8 }) as DOMRect
  expect(getCellAtPoint(canvas, 11, 24)).toEqual({ x: 1, y: 2 })
  expect(getCellAtPoint(canvas, -2, 1000)).toEqual({ x: 0, y: 32 })
  expect(getCellAtPoint(canvas, 327, 272)).toEqual({ x: 79, y: 32 })
})

test('scrollback is bounded, stable during output and cleared on reset', () => {
  const count = MAX_SCROLLBACK_LINES + 35
  output(
    Array.from({ length: count }, (_, index) => String(index)).join('\r\n')
  )
  expect(getScrollbackLength()).toBe(MAX_SCROLLBACK_LINES)
  scroll(Infinity)
  expect(getScrollOffset()).toBe(MAX_SCROLLBACK_LINES)
  expect(getVisibleText().split('\n')[0]).toBe('2')
  scroll(-20)
  const lines = getVisibleText()
  output('\r\nnew')
  expect(getVisibleText()).toBe(lines)
  expect(getScrollOffset()).toBe(MAX_SCROLLBACK_LINES - 19)
  scroll(-Infinity)
  expect(getVisibleText().endsWith('new')).toBe(true)
  expect(getScrollOffset()).toBe(0)
  resetTerminalState()
  expect(getScrollbackLength()).toBe(0)
  expect(getVisibleText()).toBe('')
})

test('replaced BBS pages can be reviewed without modifying the live cursor', () => {
  output('first\r\nsecond\x1b[2J한글')
  const cursor = { ...terminalState.cursor }
  scroll(2)
  expect(getVisibleText()).toBe('first\nsecond\n한글')
  expect(terminalState.cursor).toEqual(cursor)
  output('\x1b[3J')
  expect(getScrollbackLength()).toBe(0)
  expect(getScrollOffset()).toBe(0)
  expect(getVisibleText()).toBe('한글')
})

test('wheel scrolling reuses the unchanged part of the viewport', () => {
  output('first\r\nsecond\x1b[2Jthird')
  const ctx = terminalState.ctx2d!
  vi.clearAllMocks()
  scroll(2)
  expect(ctx.drawImage).toHaveBeenCalledTimes(1)
  expect(ctx.fillRect).toHaveBeenCalledTimes(2)
  vi.clearAllMocks()
  scroll(-1)
  expect(ctx.drawImage).toHaveBeenCalledTimes(1)
  expect(ctx.fillRect).toHaveBeenCalledTimes(1)
})

test('screen subscriptions publish scroll changes once per write and on reset', () => {
  const listener = vi.fn()
  const unsubscribe = subscribeScreen(listener)
  try {
    output('no scroll')
    expect(listener).not.toHaveBeenCalled()
    output('\n'.repeat(50))
    expect(listener).toHaveBeenCalledTimes(1)
    scroll(6)
    expect(listener).toHaveBeenCalledTimes(2)
    resetTerminalState()
    expect(listener).toHaveBeenCalledTimes(3)
  } finally {
    unsubscribe()
  }
  resetTerminalState()
  expect(listener).toHaveBeenCalledTimes(3)
})

test('scrolling hides the live cursor and composing text', () => {
  const overlay = document.createElement('canvas')
  const ctx = overlay.getContext('2d')!
  vi.spyOn(overlay, 'getContext').mockReturnValue(ctx)
  setupTerminalInputOverlay(overlay)
  try {
    output('old\x1b[2Jnow')
    vi.clearAllMocks()
    scroll(1)
    setTerminalComposition('한')
    expect(ctx.clearRect).toHaveBeenCalled()
    expect(ctx.fillRect).not.toHaveBeenCalled()
    expect(ctx.fillText).not.toHaveBeenCalled()
    scroll(-1)
    expect(ctx.fillText).toHaveBeenCalledWith('한', 24, 0)
  } finally {
    setupTerminalInputOverlay(null)
  }
})

test('find follows wide characters and wraps through older BBS screens', () => {
  output('옛날 게시판\x1b[2J지금 게시판 / 게시판')
  const first = findScreenText('게시판')!
  expect(first.start).toEqual({ x: 5, y: 0 })
  expect(first.scroll).toBe(0)
  const second = findScreenText('게시판', first.end)!
  expect(second.start.x).toBe(14)
  const previous = findScreenText('게시판', second.end)!
  expect(previous.scroll).toBe(1)
  scroll(previous.scroll)
  expect(getSelectedText(previous.start, previous.end)).toBe('게시판')
  expect(findScreenText('없는 글')).toBeUndefined()
})
