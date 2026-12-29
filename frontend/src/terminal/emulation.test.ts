import { vi } from 'vitest'
import {
  getBackspaceInputSequence,
  moveCommandInputPosition,
  redrawTerminal,
  write
} from './emulation'
import { resetTerminalState, terminalState } from './state'
import { getVisibleText, getVisibleRow, getScrollbackLength } from './screen'

const terminalRef = {
  current: {
    width: 640,
    height: 464,
    clientWidth: 320,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640 })
  } as HTMLCanvasElement
}

const smartMouseBoxRef = {
  current: {
    style: {}
  } as HTMLDivElement
}

const commandRef = {
  current: {
    style: {}
  } as HTMLTextAreaElement
}

const createContext = () =>
  ({
    fillStyle: '',
    fillRect: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 8 })),
    getImageData: vi.fn(() => ({})),
    putImageData: vi.fn(),
    drawImage: vi.fn(),
    canvas: terminalRef.current
  }) as unknown as CanvasRenderingContext2D

beforeEach(() => {
  resetTerminalState()
  terminalState.ctx2d = createContext()
  terminalState.COLOR = Array.from({ length: 16 }, (_, index) => String(index))
  redrawTerminal(terminalRef, smartMouseBoxRef, commandRef)
  vi.clearAllMocks()
})

const output = (value: string) =>
  write(value, terminalRef, smartMouseBoxRef, commandRef)

test('redraw preserves mode, color, cursor, and a half-received CSI', () => {
  output('\x1b[?1h\x1b[?7l\x1b[31m\x1b[2J안녕\x1b[3')
  terminalState.COLOR[4] = '#123456'
  redrawTerminal(terminalRef, smartMouseBoxRef, commandRef)

  expect(getVisibleText()).toBe('안녕')
  expect(terminalState.cursor).toEqual({ x: 4, y: 0 })
  expect(terminalState.applicationCursorKeys).toBe(true)
  expect(terminalState.autoWrapMode).toBe(false)
  expect(terminalState.attr.textColor).toBe(4)
  expect(getVisibleRow(0).cells[0].foreground).toBe(4)
  expect(terminalState.ctx2d?.fillText).toHaveBeenCalledWith('안', 0, 0)
  output('2m!')
  expect(getVisibleText()).toBe('안녕!')
  expect(terminalState.attr.textColor).toBe(2)
})

test('only renders changed spans and skips overwritten text within a packet', () => {
  output('a\rb')
  expect(terminalState.ctx2d?.fillText).toHaveBeenCalledTimes(1)
  expect(terminalState.ctx2d?.fillText).toHaveBeenCalledWith('b', 0, 0)
  vi.clearAllMocks()
  output('한')
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledTimes(1)
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledWith(8, 0, 16, 16)
  expect(terminalState.ctx2d?.fillText).toHaveBeenCalledTimes(1)
  expect(terminalState.ctx2d?.fillText).toHaveBeenCalledWith('한', 8, 0)
})

test('tracks VT100 application cursor mode', () => {
  write('\x1b[?1h', terminalRef, smartMouseBoxRef, commandRef)
  expect(terminalState.applicationCursorKeys).toBe(true)

  write('\x1b[?1l', terminalRef, smartMouseBoxRef, commandRef)
  expect(terminalState.applicationCursorKeys).toBe(false)
})

test('consumes VT100 keypad mode without swallowing following text', () => {
  write('\x1b=hello', terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.escape).toBeNull()
  expect(getVisibleText()).toBe('hello')
  expect(terminalState.cursor.x).toBe(5)
})

test('applies the echoed backspace-space-backspace erase sequence', () => {
  const ctx = terminalState.ctx2d as CanvasRenderingContext2D

  output('abc')
  output('\b \b')
  expect(getVisibleText()).toBe('ab')

  expect(terminalState.cursor).toEqual({ x: 2, y: 0 })
  expect(ctx.fillRect).toHaveBeenCalledWith(16, 0, 8, 16)
})

test('sends and applies two byte erases for a Korean character', () => {
  const ctx = terminalState.ctx2d as CanvasRenderingContext2D

  write('a한', terminalRef, smartMouseBoxRef, commandRef)
  expect(getBackspaceInputSequence()).toBe('\b\b')

  write('\b \b\b \b', terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.cursor).toEqual({ x: 1, y: 0 })
  expect(getVisibleText()).toBe('a')
  expect(ctx.fillRect).toHaveBeenCalledWith(8, 0, 16, 16)
})

test('erases a wide character correctly at the right margin', () => {
  write(`${'x'.repeat(78)}한`, terminalRef, smartMouseBoxRef, commandRef)
  expect(getBackspaceInputSequence()).toBe('\b\b')

  write('\b \b\b \b', terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.cursor).toEqual({ x: 78, y: 0 })
  expect(terminalState.wrapPending).toBe(false)
  expect(getVisibleText()).toBe('x'.repeat(78))
})

test('sends one backspace for a single-column character', () => {
  write('a한x', terminalRef, smartMouseBoxRef, commandRef)

  expect(getBackspaceInputSequence()).toBe('\b')
})

test('wraps printable text at the 80-column margin', () => {
  write('x'.repeat(80), terminalRef, smartMouseBoxRef, commandRef)
  expect(terminalState.cursor).toEqual({ x: 79, y: 0 })
  expect(terminalState.wrapPending).toBe(true)

  write('y', terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.cursor).toEqual({ x: 1, y: 1 })
  expect(getVisibleRow(1).cells[0].text).toBe('y')
})

test('moves a wide character to the next line when it cannot fit', () => {
  write(`${'x'.repeat(79)}한`, terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.cursor).toEqual({ x: 2, y: 1 })
  expect(getVisibleRow(1).cells[0].text).toBe('한')
})

test('respects the VT100 automatic wrap mode', () => {
  write('\x1b[?7l', terminalRef, smartMouseBoxRef, commandRef)
  write('x'.repeat(81), terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.autoWrapMode).toBe(false)
  expect(terminalState.wrapPending).toBe(false)
  expect(terminalState.cursor).toEqual({ x: 79, y: 0 })

  write('\x1b[?7h', terminalRef, smartMouseBoxRef, commandRef)
  write('yz', terminalRef, smartMouseBoxRef, commandRef)

  expect(terminalState.autoWrapMode).toBe(true)
  expect(terminalState.cursor).toEqual({ x: 1, y: 1 })
})

test('scrolling copies the canvas with drawImage instead of pixel readback', () => {
  const ctx = terminalState.ctx2d as CanvasRenderingContext2D

  // 29 lines tall; one extra line feed forces a scroll
  write('\n'.repeat(29), terminalRef, smartMouseBoxRef, commandRef)

  expect(ctx.drawImage).toHaveBeenCalledWith(
    terminalRef.current,
    0,
    16,
    640,
    448,
    0,
    0,
    640,
    448
  )
  expect(ctx.getImageData).not.toHaveBeenCalled()
  expect(ctx.putImageData).not.toHaveBeenCalled()
})

test('smart mouse rebuild is debounced until output settles', () => {
  vi.useFakeTimers()
  try {
    write('12. 게시판', terminalRef, smartMouseBoxRef, commandRef)
    write(' 이동', terminalRef, smartMouseBoxRef, commandRef)

    // Not rebuilt synchronously during rapid output
    expect(terminalState.smartMouse).toHaveLength(0)

    vi.runAllTimers()

    expect(terminalState.smartMouse.length).toBeGreaterThan(0)
    expect(terminalState.smartMouse[0].command).toBe('12')
  } finally {
    vi.useRealTimers()
  }
})

describe('escape sequence parsing', () => {
  test('SGR sets colors, reverse video, and resets', () => {
    write('\x1b[31;44m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr.textColor).toBe(4)
    expect(terminalState.attr.backgroundColor).toBe(1)

    write('\x1b[7m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr.reversed).toBe(true)

    write('\x1b[27m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr.reversed).toBe(false)

    write('\x1b[0m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr).toEqual({
      bold: false,
      textColor: 15,
      backgroundColor: 1,
      reversed: false
    })
  })

  test('matches the VGA colors and intensity of the DOSBox test screen', () => {
    output('\x1b[1;36mA\x1b[0;37;44mB\x1b[33mC\x1b[1mD\x1b[22mE')
    expect(
      getVisibleRow(0)
        .cells.slice(0, 5)
        .map((c) => c.foreground)
    ).toEqual([11, 7, 6, 14, 6])
  })

  test('SGR bright colors map to the upper palette', () => {
    write('\x1b[91;104m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr.textColor).toBe(12)
    expect(terminalState.attr.backgroundColor).toBe(9)
  })

  test('private color codes set palette indices directly', () => {
    write('\x1b[=14F\x1b[=5G', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr.textColor).toBe(14)
    expect(terminalState.attr.backgroundColor).toBe(5)
  })

  test('cursor positioning with row and column', () => {
    write('\x1b[5;10H', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 9, y: 4 })

    write('\x1b[3H', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 0, y: 2 })

    write('\x1b[7;2f', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 1, y: 6 })
  })

  test('relative cursor movement clamps at screen edges', () => {
    write('\x1b[10;10H', terminalRef, smartMouseBoxRef, commandRef)
    write(
      '\x1b[3A\x1b[2C\x1b[1B\x1b[4D',
      terminalRef,
      smartMouseBoxRef,
      commandRef
    )
    expect(terminalState.cursor).toEqual({ x: 7, y: 7 })

    // Moving up past the top preserves the horizontal position.
    write('\x1b[99A', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 7, y: 0 })

    // Moving down past the bottom clamps
    write('\x1b[99B', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor.y).toBe(28)

    // Left past the edge clamps to zero
    write('\x1b[99D', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor.x).toBe(0)
  })

  test('cursor next/previous line move to column zero', () => {
    write('\x1b[10;10H\x1b[2E', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 0, y: 11 })

    write('\x1b[10;10H\x1b[3F', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 0, y: 6 })
  })

  test('save and restore cursor with colors', () => {
    write(
      '\x1b[=10F\x1b[=2G\x1b[5;5H\x1b[s',
      terminalRef,
      smartMouseBoxRef,
      commandRef
    )
    write(
      '\x1b[1;1H\x1b[=15F\x1b[=1G',
      terminalRef,
      smartMouseBoxRef,
      commandRef
    )
    write('\x1b[u', terminalRef, smartMouseBoxRef, commandRef)

    expect(terminalState.cursor).toEqual({ x: 4, y: 4 })
    expect(terminalState.attr.textColor).toBe(10)
    expect(terminalState.attr.backgroundColor).toBe(2)
  })

  test('clear screen homes the cursor and archives only visible content', () => {
    write('hello\x1b[2J', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor).toEqual({ x: 0, y: 0 })
    expect(getVisibleText()).toBe('')
    expect(getScrollbackLength()).toBe(1)
  })

  test('block escape draws a two column block and advances the cursor', () => {
    const ctx = terminalState.ctx2d as CanvasRenderingContext2D

    write('\x1b[=901B', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor.x).toBe(2)
    // Background fill + full block fill at the origin
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 16, 16)

    write('\x1b[=902B', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.cursor.x).toBe(4)
    // Upper half block at the advanced cursor position
    expect(ctx.fillRect).toHaveBeenCalledWith(16, 0, 16, 8)
  })

  test('scroll region is stored and reset', () => {
    write('\x1b[5;20r', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.windowTop).toBe(4)
    expect(terminalState.windowBottom).toBe(19)

    write('\x1b[0;0r', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.windowTop).toBe(0)
    expect(terminalState.windowBottom).toBe(28)
  })

  test('unknown SGR codes reset attributes (historical behavior)', () => {
    write('\x1b[=10F\x1b[63m', terminalRef, smartMouseBoxRef, commandRef)
    expect(terminalState.attr).toEqual({
      bold: false,
      textColor: 15,
      backgroundColor: 1,
      reversed: false
    })
  })
})

test('clear line uses the intrinsic canvas width for drawing coordinates', () => {
  const ctx = terminalState.ctx2d as CanvasRenderingContext2D

  write('\x1b[2K', terminalRef, smartMouseBoxRef, commandRef)

  expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 640, 16)
})

test('consumes unknown ANSI sequences and keeps subsequent Korean text', () => {
  output('\x1b[6')
  output('n안녕하세요\x1b[1~이후\x1b(0A\x1b(BB')
  expect(terminalState.escape).toBeNull()
  expect(getVisibleText()).toBe('안녕하세요이후AB')
})

test('consumes control strings without rendering title text or buffering it', () => {
  output('\x1b]0;title')
  expect(terminalState.escape).toBe('\x1b]')
  output('\x07본문\x1b]trailing\x1b\\끝')
  expect(getVisibleText()).toBe('본문끝')
})

test('recovers from a truncated escape before Hangul and a new escape', () => {
  output('\x1b[한\x1b[999\x1b[31m글')
  expect(getVisibleText()).toBe('한글')
  expect(terminalState.attr.textColor).toBe(4)
  output('\x1b[' + '9'.repeat(300))
  expect(terminalState.escape?.length).toBeLessThanOrEqual(128)
  output('m끝')
  expect(terminalState.escape).toBeNull()
  expect(getVisibleText()).toBe('한글끝')
})

test('absolute and relative coordinates stay inside the screen', () => {
  output('\x1b[0;0H한')
  expect(terminalState.cursor).toEqual({ x: 2, y: 0 })
  output('\x1b[999C')
  expect(terminalState.cursor).toEqual({ x: 79, y: 0 })
  output('\x1b[999;999f')
  expect(terminalState.cursor).toEqual({ x: 79, y: 28 })
  output('\x1b[10;3r\x1b[99;999r')
  expect(terminalState.windowTop).toBe(0)
  expect(terminalState.windowBottom).toBe(28)
  output('\x1b[3;9r\x1b[r')
  expect(terminalState.windowTop).toBe(0)
  expect(terminalState.windowBottom).toBe(28)
})

test('erasing or overwriting either half of a wide glyph clears it fully', () => {
  output('한글\x1b[1;2Hx')
  expect(getVisibleText()).toBe(' x글')
  output('\x1b[1K')
  expect(getVisibleText()).toBe('')
  output('\r한글\x1b[1;4H\x1b[K')
  expect(getVisibleText()).toBe('한')
})

test('partial display erases clear the right rows and keep colors', () => {
  output('a\r\nbc\r\nd\x1b[42m\x1b[2;2H\x1b[J')
  expect(getVisibleText()).toBe('a\nb')
  expect(getVisibleRow(2).cells[0].background).toBe(2)
  output('c\r\nd\x1b[2;1H\x1b[1J')
  expect(getVisibleText()).toBe('\n c\nd')
})

test('scroll regions leave header and footer in place', () => {
  output('top\r\n한\r\n글\r\nend\x1b[2;3r\x1b[3;1H\n가')
  expect(getVisibleText()).toBe('top\n글\n가\nend')
  expect(getScrollbackLength()).toBe(0)
  output('\x1b[4;1H\n')
  expect(terminalState.cursor.y).toBe(4)
})

test('private blocks remain copyable and render after a redraw', () => {
  output('\x1b[=901B\x1b[=902B\x1b[=903B\x1b[=904B\x1b[=905B')
  expect(getVisibleText()).toBe('█▀▄▌▐')
  vi.clearAllMocks()
  redrawTerminal(terminalRef, smartMouseBoxRef, commandRef)
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledWith(16, 0, 16, 8)
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledWith(32, 8, 16, 8)
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledWith(48, 0, 8, 16)
  expect(terminalState.ctx2d?.fillRect).toHaveBeenCalledWith(72, 0, 8, 16)
})

test('scroll copies physical rows into logical coordinates on a scaled display', () => {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 696
  const ctx = { ...createContext(), canvas }
  terminalState.ctx2d = ctx
  redrawTerminal(terminalRef, smartMouseBoxRef, commandRef)
  output('\n'.repeat(29))
  expect(ctx.drawImage).toHaveBeenCalledWith(
    canvas,
    0,
    24,
    960,
    672,
    0,
    0,
    640,
    448
  )
})

test('keeps the typing cursor in sight at mobile zoom without undoing manual pans', () => {
  const shell = document.createElement('main')
  shell.dataset.mobile = 'true'
  const viewport = document.createElement('div')
  viewport.className = 'viewport'
  const canvas = document.createElement('canvas')
  const field = document.createElement('textarea')
  viewport.append(canvas)
  shell.append(viewport, field)
  document.body.append(shell)
  try {
    Object.defineProperties(viewport, {
      clientWidth: { value: 320 },
      clientHeight: { value: 240 }
    })
    canvas.getBoundingClientRect = () =>
      new DOMRect(-viewport.scrollLeft, -viewport.scrollTop, 640, 464)
    const move = (follow?: boolean) =>
      moveCommandInputPosition({ current: canvas }, { current: field }, follow)
    terminalState.cursor = { x: 78, y: 28 }
    move()
    expect(viewport.scrollTop).toBe(0)
    field.focus()
    move()
    expect(viewport.scrollLeft).toBeGreaterThanOrEqual(312)
    expect(viewport.scrollTop).toBeGreaterThanOrEqual(224)
    viewport.scrollTop = 0
    move(false)
    expect(viewport.scrollTop).toBe(0)
    terminalState.cursor = { x: 0, y: 0 }
    move()
    expect(viewport.scrollLeft).toBe(0)
  } finally {
    shell.remove()
  }
})
