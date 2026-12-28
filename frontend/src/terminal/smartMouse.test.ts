import { vi } from 'vitest'
import { moveCommandInputPosition, scrollTerminal, write } from './emulation'
import { resetTerminalState, terminalState } from './state'
import {
  handleMouseMove,
  handleSmartMouseClick,
  rebuildSmartMouse
} from './smartMouse'

const terminal = { current: document.createElement('canvas') }
const box = { current: document.createElement('div') }
const command = { current: document.createElement('textarea') }
const output = (text: string) => write(text, terminal, box, command)

const resize = (width: number) => {
  terminal.current.getBoundingClientRect = () =>
    ({ width, top: 0, left: 0 }) as DOMRect
  moveCommandInputPosition(terminal, command)
  rebuildSmartMouse(box)
}

beforeEach(() => {
  resetTerminalState()
  terminalState.ctx2d = terminal.current.getContext('2d')
  resize(640)
})

test('bounds follow visible wide glyphs and ignore inline ANSI colors', () => {
  output('한\x1b[=15F12. \x1b[32m게시판\x1b[=1G\r\n[a]')
  rebuildSmartMouse(box)
  expect(terminalState.smartMouse).toEqual([
    { command: '12', px: { x: 16, y: 0, width: 80, height: 16 } },
    { command: 'a', px: { x: 8, y: 16, width: 8, height: 16 } }
  ])
  resize(320)
  expect(terminalState.smartMouse[0].px).toEqual({
    x: 8,
    y: 0,
    width: 40,
    height: 8
  })
})

test('cleared links cannot fire while waiting for updated menu detection', () => {
  const enter = vi.fn()
  output('1. 첫째')
  rebuildSmartMouse(box)
  expect(handleMouseMove(1, 1, terminal, box)).toBe(true)
  output('\r\x1b[2K2. 둘째')
  handleSmartMouseClick(box, enter)
  expect(enter).not.toHaveBeenCalled()
  rebuildSmartMouse(box)
  expect(handleMouseMove(1, 1, terminal, box)).toBe(true)
  handleSmartMouseClick(box, enter)
  expect(enter).toHaveBeenCalledWith('2')
  expect(box.current.style.visibility).toBe('hidden')
})

test('moving away deactivates the old command', () => {
  const enter = vi.fn()
  output('1. 첫째')
  rebuildSmartMouse(box)
  handleMouseMove(1, 1, terminal, box)
  expect(handleMouseMove(500, 200, terminal, box)).toBe(false)
  handleSmartMouseClick(box, enter)
  expect(enter).not.toHaveBeenCalled()
})

test('scrollback never activates old commands and returning live rebuilds', () => {
  output('1. 과거\x1b[2J2. 현재')
  scrollTerminal(1, terminal, box, command)
  expect(terminalState.smartMouse).toEqual([])
  expect(handleMouseMove(1, 1, terminal, box)).toBe(false)
  scrollTerminal(-Infinity, terminal, box, command)
  expect(handleMouseMove(1, 1, terminal, box)).toBe(true)
  expect(terminalState.smartMouseCmd).toBe('2')
})

test('matches the separate horizontal and vertical scales of a DOS display', () => {
  terminal.current.getBoundingClientRect = () =>
    ({ width: 640, height: 396, top: 0, left: 0 }) as DOMRect
  output('\r\n1. 목록')
  rebuildSmartMouse(box)
  expect(terminalState.smartMouse[0].px).toMatchObject({ y: 12, height: 12 })
  expect(handleMouseMove(2, 13, terminal, box)).toBe(true)
  expect(handleMouseMove(2, 25, terminal, box)).toBe(false)
})

test('a scrolled and zoomed canvas keeps the link outline in local coordinates', () => {
  terminal.current.getBoundingClientRect = () =>
    ({ left: -250, top: -10, width: 1280, height: 1056 }) as DOMRect
  output('\r\n1. 아주 긴 게시판 메뉴입니다')
  rebuildSmartMouse(box)
  expect(handleMouseMove(10, 35, terminal, box)).toBe(true)
  expect(box.current.style.left).toBe('-2px')
  expect(box.current.style.top).toBe('30px')
})
