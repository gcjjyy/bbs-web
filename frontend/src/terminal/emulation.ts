import type { RefObject } from 'react'
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  FONT_WIDTH,
  FONT_HEIGHT,
  SCREEN_WIDTH,
  SCREEN_HEIGHT
} from '../constants/terminalConfig'
import {
  clearPage,
  clearScrollback,
  eraseCells,
  getScrollOffset,
  isWideCharacter,
  moveViewport,
  publishScreen,
  putCharacter,
  scrollRegion
} from './screen'
import { BLOCKS, renderScreen } from './render'
import { terminalState } from './state'
import { rebuildSmartMouse, scheduleSmartMouseRebuild } from './smartMouse'
import { refreshTerminalInputOverlay } from './inputOverlay'

type TerminalRef = RefObject<HTMLCanvasElement | null>
type SmartMouseRef = RefObject<HTMLDivElement | null>
type CommandRef = RefObject<HTMLTextAreaElement | null>

// SGR (ESC[...m) code -> palette index
const SGR_TEXT_COLORS: Record<number, number> = {
  30: 0,
  31: 4,
  32: 2,
  33: 6,
  34: 1,
  35: 5,
  36: 3,
  37: 7,
  90: 8,
  91: 12,
  92: 10,
  93: 14,
  94: 9,
  95: 13,
  96: 11,
  97: 15
}
const SGR_BACKGROUND_COLORS: Record<number, number> = {
  40: 0,
  41: 4,
  42: 2,
  43: 6,
  44: 1,
  45: 5,
  46: 3,
  47: 7,
  100: 8,
  101: 12,
  102: 10,
  103: 14,
  104: 9,
  105: 13,
  106: 11,
  107: 15
}
// Dim, underline, blink, hidden and their "off" codes: accepted
// but not rendered
const SGR_IGNORED = new Set([2, 4, 5, 8, 24, 25, 28])

const resetAttributes = (): void => {
  const { attr } = terminalState
  attr.bold = false
  attr.reversed = false
  attr.textColor = 15
  attr.backgroundColor = 1
}

const applySgr = (parts: string[]): void => {
  const { attr } = terminalState

  for (const part of parts) {
    const code = parseInt(part, 10)
    if (!part || code === 0) {
      resetAttributes()
    } else if (SGR_IGNORED.has(code)) {
      // Not rendered
    } else if (code === 1) {
      attr.bold = true
      attr.textColor |= 8
    } else if (code === 22) {
      if (attr.bold) attr.textColor &= 7
      attr.bold = false
    } else if (code === 7) {
      attr.reversed = true
    } else if (code === 27) {
      attr.reversed = false
    } else if (code === 39) {
      attr.textColor = 15
    } else if (code === 49) {
      attr.backgroundColor = 1
    } else if (code in SGR_TEXT_COLORS) {
      attr.textColor = SGR_TEXT_COLORS[code] | (attr.bold ? 8 : 0)
    } else if (code in SGR_BACKGROUND_COLORS) {
      attr.backgroundColor = SGR_BACKGROUND_COLORS[code]
    } else {
      // Unknown code resets everything (historical behavior)
      resetAttributes()
    }
  }
}

export const moveCommandInputPosition = (
  terminalRef: RefObject<HTMLCanvasElement | null>,
  commandRef: RefObject<HTMLTextAreaElement | null>,
  followCursor = true
): void => {
  if (!terminalRef.current) return

  const bcr = terminalRef.current.getBoundingClientRect()

  terminalState.rate = bcr.width / CANVAS_WIDTH || 1
  terminalState.rateY = bcr.height / CANVAS_HEIGHT || terminalState.rate
  if (!commandRef.current) return
  const scaledCursorX = terminalState.cursor.x * FONT_WIDTH * terminalState.rate
  const scaledCursorY =
    terminalState.cursor.y * FONT_HEIGHT * terminalState.rateY

  let tmLeft = bcr.left + window.pageXOffset
  let tmTop = bcr.top + window.pageYOffset
  if (
    followCursor &&
    document.activeElement === commandRef.current &&
    !getScrollOffset()
  ) {
    const view = terminalRef.current.closest<HTMLElement>(
      'main[data-mobile="true"] .viewport'
    )
    if (view) {
      const { scrollLeft, scrollTop, clientWidth, clientHeight } = view
      const right = scaledCursorX + 2 * FONT_WIDTH * terminalState.rate
      const bottom = scaledCursorY + FONT_HEIGHT * terminalState.rateY
      if (scaledCursorX < scrollLeft) view.scrollLeft = scaledCursorX
      else if (right > scrollLeft + clientWidth)
        view.scrollLeft = right - clientWidth
      if (scaledCursorY < scrollTop) view.scrollTop = scaledCursorY
      else if (bottom > scrollTop + clientHeight)
        view.scrollTop = bottom - clientHeight
      tmLeft += scrollLeft - view.scrollLeft
      tmTop += scrollTop - view.scrollTop
    }
  }
  // The scrolled canvas can extend outside its viewport at fixed zoom.
  // Keep the IME anchor from enlarging the document in either direction.
  const cmLeft = Math.max(
    0,
    Math.min(window.innerWidth - 1, tmLeft + scaledCursorX)
  )
  const cmTop = Math.max(
    0,
    Math.min(
      window.innerHeight - 1,
      tmTop + scaledCursorY - (20 - FONT_HEIGHT * terminalState.rateY) / 2
    )
  )

  commandRef.current.style.left = `${cmLeft}px`
  commandRef.current.style.top = `${cmTop}px`
  // iOS zooms the page when an input smaller than 16px receives focus.
  commandRef.current.style.fontSize = `${Math.max(16, FONT_HEIGHT * terminalState.rate)}px`
}

const eraseLine = (y: number, mode: number): void => {
  const { cursor, attr } = terminalState
  if (mode === 0) {
    eraseCells(y, cursor.x, SCREEN_WIDTH, attr.backgroundColor)
  } else if (mode === 1) {
    eraseCells(y, 0, cursor.x + 1, attr.backgroundColor)
  } else if (mode === 2) {
    eraseCells(y, 0, SCREEN_WIDTH, attr.backgroundColor)
  }
}

const eraseDisplay = (mode: number): void => {
  const { cursor, attr } = terminalState
  if (mode === 2) {
    clearPage(attr.backgroundColor)
    // Legacy BBS menus expect a full clear to home the cursor as well.
    cursor.x = 0
    cursor.y = 0
    terminalState.wrapPending = false
  } else if (mode === 3) {
    clearScrollback()
  } else if (mode === 0) {
    eraseLine(cursor.y, 0)
    for (let y = cursor.y + 1; y < SCREEN_HEIGHT; y++) eraseLine(y, 2)
  } else if (mode === 1) {
    for (let y = 0; y < cursor.y; y++) eraseLine(y, 2)
    eraseLine(cursor.y, 1)
  }
}

const lineFeed = (): void => {
  const { cursor, windowTop, windowBottom, attr } = terminalState
  terminalState.wrapPending = false
  if (cursor.y === windowBottom) {
    scrollRegion(windowTop, windowBottom, attr.backgroundColor)
  } else {
    cursor.y = Math.min(cursor.y + 1, SCREEN_HEIGHT - 1)
  }
}

const print = (text: string, width: 1 | 2): void => {
  const { cursor, autoWrapMode, wrapPending, attr } = terminalState
  if (wrapPending || cursor.x + width > SCREEN_WIDTH) {
    if (autoWrapMode) {
      cursor.x = 0
      lineFeed()
    } else {
      cursor.x = SCREEN_WIDTH - width
    }
  }

  putCharacter(cursor.x, cursor.y, text, width, attr)
  const nextX = cursor.x + width
  terminalState.wrapPending = autoWrapMode && nextX >= SCREEN_WIDTH
  cursor.x = Math.min(SCREEN_WIDTH - 1, nextX)
}

const saveCursor = (): void => {
  terminalState.cursorStore = { ...terminalState.cursor, ...terminalState.attr }
}

const restoreCursor = (): void => {
  const { cursor, cursorStore, attr } = terminalState
  cursor.x = cursorStore.x
  cursor.y = cursorStore.y
  terminalState.wrapPending = false
  attr.textColor = cursorStore.textColor ?? attr.textColor
  attr.backgroundColor = cursorStore.backgroundColor ?? attr.backgroundColor
  attr.bold = cursorStore.bold ?? false
  attr.reversed = cursorStore.reversed ?? attr.reversed
}

const moveCursor = (x: number, y: number): void => {
  terminalState.wrapPending = false
  terminalState.cursor.x = Math.max(0, Math.min(SCREEN_WIDTH - 1, x))
  terminalState.cursor.y = Math.max(0, Math.min(SCREEN_HEIGHT - 1, y))
}

const applyCsi = (params: string, final: string): void => {
  const { cursor, attr } = terminalState
  const { x, y } = cursor
  const project = params.startsWith('=')
  const dec = params.startsWith('?')
  if (project || dec) params = params.slice(1)
  if (!/^[0-9;]*$/.test(params)) return

  const parts = params.split(';')
  const numbers = parts.map(Number)
  const first = numbers[0]
  const distance = first || 1

  if (project) {
    if (final === 'B' && first >= 900 && first <= 999) {
      print(BLOCKS[first - 901] ?? BLOCKS[0], 2)
    } else if (final === 'F' && first < 16) {
      attr.textColor = parts[0] ? first : 15
    } else if (final === 'G' && first < 16) {
      attr.backgroundColor = parts[0] ? first : 1
    }
    return
  }

  if (dec) {
    if (final === 'h' || final === 'l') {
      const enabled = final === 'h'
      if (numbers.includes(1)) terminalState.applicationCursorKeys = enabled
      if (numbers.includes(7)) {
        terminalState.autoWrapMode = enabled
        if (!enabled) terminalState.wrapPending = false
      }
      if (numbers.includes(25)) terminalState.cursorVisible = enabled
    }
    return
  }

  switch (final) {
    case 'm':
      applySgr(parts)
      break
    case 'H':
    case 'f':
      moveCursor((numbers[1] || 1) - 1, distance - 1)
      break
    case 'A':
      moveCursor(x, y - distance)
      break
    case 'B':
      moveCursor(x, y + distance)
      break
    case 'C':
      moveCursor(x + distance, y)
      break
    case 'D':
      moveCursor(x - distance, y)
      break
    case 'E':
      moveCursor(0, y + distance)
      break
    case 'F':
      moveCursor(0, y - distance)
      break
    case 'G':
      moveCursor(distance - 1, y)
      break
    case 'd':
      moveCursor(x, distance - 1)
      break
    case 's':
      if (!params) saveCursor()
      break
    case 'u':
      if (!params) restoreCursor()
      break
    case 'J':
      eraseDisplay(first)
      break
    case 'K':
      eraseLine(y, first)
      break
    case 'r': {
      const top = distance - 1
      const bottom = (numbers[1] || SCREEN_HEIGHT) - 1
      if (top < bottom && bottom < SCREEN_HEIGHT) {
        terminalState.windowTop = top
        terminalState.windowBottom = bottom
        moveCursor(0, 0)
      }
      break
    }
  }
}

const ESC = '\x1b'
const CSI = ESC + '['
const MAX_ESCAPE_LENGTH = 128

// Parse the grammar separately from the commands we implement. An unsupported
// final byte (e.g. 'n' in CSI 6 n) must still end its sequence, even when the
// sequence is split across messages.
const consumeEscape = (ch: string, code: number): boolean => {
  const { escape } = terminalState
  if (ch === ESC) {
    terminalState.escape = ESC
    return true
  }
  if (!escape) return false
  if (code === 24 || code === 26) {
    terminalState.escape = null
    return true
  }

  // OSC, DCS, SOS, PM, APC. Discard their payload without buffering it.
  // ESC followed by backslash also terminates the string via the ESC path.
  if (escape.length === 2 && ']PX^_'.includes(escape[1])) {
    if (code === 7 || code === 0x9c) terminalState.escape = null
    return true
  }

  if (escape === ESC && '[]PX^_'.includes(ch)) {
    terminalState.escape += ch
    return true
  }

  const csi = escape.startsWith(CSI)
  const firstFinal = csi ? 0x40 : 0x30
  if (code >= 0x20 && code < firstFinal) {
    // Discard excess parameters through the final byte instead of leaking
    // the rest of an oversized escape onto the screen.
    if (escape.length < MAX_ESCAPE_LENGTH) {
      terminalState.escape += ch
    }
    return true
  }

  terminalState.escape = null
  // Resume normal rendering on malformed input, including Hangul immediately
  // after a truncated command.
  if (code < firstFinal || code > 0x7e) return false
  if (escape.length >= MAX_ESCAPE_LENGTH) return true
  if (csi) {
    applyCsi(escape.slice(2), ch)
  } else if (escape === ESC) {
    if (ch === '7') saveCursor()
    if (ch === '8') restoreCursor()
  }
  return true
}

export const getBackspaceInputSequence = (): string => {
  const { cursor, wrapPending } = terminalState
  const previousColumn = wrapPending ? cursor.x : cursor.x - 1
  return isWideCharacter(previousColumn, cursor.y) ? '\b\b' : '\b'
}

export const write = (
  text: string,
  terminalRef: TerminalRef,
  smartMouseBoxRef: SmartMouseRef,
  commandRef: CommandRef
): void => {
  const { cursor } = terminalState
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    if (consumeEscape(ch, code)) continue

    switch (code) {
      case 13:
        moveCursor(0, cursor.y)
        break
      case 10:
        lineFeed()
        break
      case 8:
        if (terminalState.wrapPending) {
          terminalState.wrapPending = false
        } else if (cursor.x > 0) {
          cursor.x--
        }
        break
      case 9:
        moveCursor((Math.floor(cursor.x / 8) + 1) * 8, cursor.y)
        break
      default:
        if (code >= 32 && code !== 127 && code !== 138 && code !== 65533) {
          print(ch, code < 0x80 ? 1 : 2)
        }
    }
  }

  renderScreen()
  moveCommandInputPosition(terminalRef, commandRef)
  scheduleSmartMouseRebuild(smartMouseBoxRef)
  refreshTerminalInputOverlay()
  publishScreen()
}

export const redrawTerminal = (
  terminalRef: TerminalRef,
  smartMouseBoxRef: SmartMouseRef,
  commandRef: CommandRef,
  force = true
): void => {
  renderScreen(force)
  moveCommandInputPosition(terminalRef, commandRef)
  rebuildSmartMouse(smartMouseBoxRef)
  refreshTerminalInputOverlay()
}

export const replayTerminalHistory = redrawTerminal

export const scrollTerminal = (
  lines: number,
  terminalRef: TerminalRef,
  smartMouseBoxRef: SmartMouseRef,
  commandRef: CommandRef
): void => {
  if (!moveViewport(lines)) return
  redrawTerminal(terminalRef, smartMouseBoxRef, commandRef, false)
  publishScreen()
}
