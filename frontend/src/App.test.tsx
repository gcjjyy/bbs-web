import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import cookies from 'browser-cookies'
import { setupNetwork } from './terminal/network'
import App from './App'
import { getVisibleText, putCharacter } from './terminal/screen'
import { resetTerminalState, terminalState } from './terminal/state'

const { sendTerminalInputMock, setTerminalCompositionMock } = vi.hoisted(
  () => ({
    sendTerminalInputMock: vi.fn(),
    setTerminalCompositionMock: vi.fn()
  })
)

vi.mock('./terminal/network', () => ({
  setupNetwork: vi.fn(),
  enterCommand: vi.fn(),
  disconnectSocket: vi.fn(),
  setDataInterceptor: vi.fn(),
  sendTerminalInput: sendTerminalInputMock
}))

vi.mock('./terminal/inputOverlay', () => ({
  setupTerminalInputOverlay: vi.fn(),
  refreshTerminalInputOverlay: vi.fn(),
  renderTerminalInputOverlay: vi.fn(),
  setTerminalComposition: setTerminalCompositionMock
}))

const flushTimers = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 10))

const inputValue = (
  input: HTMLElement,
  value: string,
  isComposing: boolean,
  inputType = isComposing ? 'insertCompositionText' : 'insertText'
): void => {
  fireEvent.input(input, {
    target: { value },
    isComposing,
    inputType
  })
}

beforeEach(() => {
  sendTerminalInputMock.mockClear()
  setTerminalCompositionMock.mockClear()
  resetTerminalState()
})

test('renders app component', () => {
  const { container } = render(<App />)
  expect(container).toBeTruthy()
})

test('uses a hidden textarea only as an IME bridge', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  expect(input.tagName).toBe('TEXTAREA')
  expect(input).toHaveClass('terminal-ime-input')
  expect(input).not.toHaveAttribute('type')
  expect(input).not.toHaveClass('command-password')
  expect(input).toHaveAttribute('autocomplete', 'off')
  expect(input).toHaveAttribute('data-lpignore', 'true')
})

test('sends ordinary text immediately and clears the field', async () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  inputValue(input, 'a', false)

  expect(sendTerminalInputMock).toHaveBeenCalledWith('a')
  await waitFor(() => expect(input).toHaveValue(''))
})

test('sends a completed IME composition once', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  fireEvent.compositionStart(input)
  inputValue(input, '한', true)
  expect(sendTerminalInputMock).not.toHaveBeenCalled()

  fireEvent.compositionEnd(input, { data: '한' })
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)
  expect(sendTerminalInputMock).toHaveBeenCalledWith('한')

  // Firefox and Safari emit one non-composing input event immediately after
  // compositionend. It must not duplicate the committed text.
  inputValue(input, '한', false, 'insertFromComposition')
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)
})

test('keeps the next syllable composing when the previous one commits with it in the field', async () => {
  // iOS Safari commits "한" and sets the marked text "ㄱ" in one step, so the
  // field already reads "한ㄱ" when compositionend for "한" arrives.
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  fireEvent.compositionStart(input)
  inputValue(input, '한', true)
  ;(input as HTMLTextAreaElement).value = '한ㄱ'
  fireEvent.compositionEnd(input, { data: '한' })
  inputValue(input, '한ㄱ', false, 'insertFromComposition')

  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)
  expect(sendTerminalInputMock).toHaveBeenCalledWith('한')

  fireEvent.compositionStart(input)
  inputValue(input, '한ㄱ', true)
  expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('ㄱ')
  inputValue(input, '한그', true)
  inputValue(input, '한글', true)
  expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('글')
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)

  fireEvent.compositionEnd(input, { data: '글' })
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(2)
  expect(sendTerminalInputMock).toHaveBeenLastCalledWith('글')

  // The field is never rewritten while Hangul may still be extended.
  await flushTimers()
  expect(input).toHaveValue('한글')
})

test('sends a whole word once when the IME composes across syllables', () => {
  // Android Chrome keeps one composition running until a word break.
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  fireEvent.compositionStart(input)
  inputValue(input, '한', true)
  inputValue(input, '한ㄱ', true)
  inputValue(input, '한글', true)
  expect(sendTerminalInputMock).not.toHaveBeenCalled()

  fireEvent.compositionEnd(input, { data: '한글' })
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)
  expect(sendTerminalInputMock).toHaveBeenCalledWith('한글')
})

describe('macOS Safari Hangul input without composition events', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 ' +
        '(KHTML, like Gecko) Version/26.2 Safari/605.1.15'
    )
    vi.spyOn(navigator, 'vendor', 'get').mockReturnValue('Apple Computer, Inc.')
    render(<App />)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('sends only complete syllables when a final consonant moves', async () => {
    const input = screen.getByLabelText('터미널 입력')
    // Safari 26.2 trace from github.com/xtermjs/xterm.js/issues/6284.
    // The IME keydown follows the input.
    inputValue(input, 'ㅎ', false)
    fireEvent.keyDown(input, { key: 'ㅎ', keyCode: 229 })
    inputValue(input, '하', false, 'insertReplacementText')
    inputValue(input, '핫', false, 'insertReplacementText')
    await flushTimers()
    expect(input).toHaveValue('핫')
    expect(sendTerminalInputMock).not.toHaveBeenCalled()
    expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('핫')

    inputValue(input, '하', false, 'insertReplacementText')
    inputValue(input, '하세', false)
    inputValue(input, '하셍', false, 'insertReplacementText')
    inputValue(input, '하세', false, 'insertReplacementText')
    inputValue(input, '하세요', false)
    inputValue(input, '하세요', false, 'insertReplacementText')
    expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('요')
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 })
    expect(sendTerminalInputMock.mock.calls).toEqual([
      ['하'],
      ['세'],
      ['요'],
      ['\r']
    ])
    expect(input).toHaveValue('')
    expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('')
  })

  test('lets Backspace edit just the pending syllable', () => {
    const input = screen.getByLabelText('터미널 입력')
    inputValue(input, '한', false)
    inputValue(input, '한ㄱ', false)
    inputValue(input, '한가', false, 'insertReplacementText')
    inputValue(input, '한ㄱ', false, 'insertReplacementText')
    expect(fireEvent.keyDown(input, { key: 'Backspace' })).toBe(true)
    inputValue(input, '한', false, 'deleteContentBackward')
    expect(setTerminalCompositionMock).toHaveBeenLastCalledWith('')
    expect(sendTerminalInputMock.mock.calls).toEqual([['한']])
  })

  test('commits before navigation, paste and focus loss', () => {
    const input = screen.getByLabelText('터미널 입력')
    inputValue(input, '가', false)
    expect(sendTerminalInputMock).not.toHaveBeenCalled()
    fireEvent.keyDown(input, { key: 'ArrowLeft' })
    inputValue(input, '가나', false)
    fireEvent.paste(input, { clipboardData: { getData: () => '!' } })
    inputValue(input, '가나다', false)
    fireEvent.blur(input)
    expect(sendTerminalInputMock.mock.calls).toEqual([
      ['가'],
      ['\x1b[D'],
      ['나'],
      ['!'],
      ['다']
    ])
  })
})

test('retracts and resends when the IME rewrites a syllable without composition events', async () => {
  // Some Android keyboards commit every jamo as plain text and then replace
  // the previous commit instead of using composition events.
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  inputValue(input, 'ㅎ', false)
  inputValue(input, '', false, 'deleteContentBackward')
  inputValue(input, '하', false)
  inputValue(input, '', false, 'deleteContentBackward')
  inputValue(input, '한', false)

  expect(sendTerminalInputMock.mock.calls.map((call) => call[0])).toEqual([
    'ㅎ',
    '\b\b',
    '하',
    '\b\b',
    '한'
  ])

  await flushTimers()
  expect(input).toHaveValue('한')
})

test('sends backspace when the field shrinks without a keydown', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  inputValue(input, 'ab', false)
  inputValue(input, 'a', false, 'deleteContentBackward')

  expect(sendTerminalInputMock).toHaveBeenLastCalledWith('\b')
})

test('clears the field after Enter', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  inputValue(input, '한', false)
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })

  expect(sendTerminalInputMock).toHaveBeenLastCalledWith('\r')
  expect(input).toHaveValue('')
})

test('sends terminal key sequences on keydown', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')

  fireEvent.keyDown(input, { key: 'ArrowUp', code: 'ArrowUp' })
  fireEvent.keyDown(input, { key: 'Backspace', code: 'Backspace' })
  fireEvent.keyDown(input, { key: 'o', code: 'KeyO', ctrlKey: true })

  expect(sendTerminalInputMock).toHaveBeenNthCalledWith(1, '\x1b[A')
  expect(sendTerminalInputMock).toHaveBeenNthCalledWith(2, '\b')
  expect(sendTerminalInputMock).toHaveBeenNthCalledWith(3, '\x0f')
})

test('sends two backspaces after a two-column character', () => {
  render(<App />)
  terminalState.cursor = { x: 2, y: 0 }
  putCharacter(0, 0, '한', 2, terminalState.attr)
  const input = screen.getByLabelText('터미널 입력')

  fireEvent.keyDown(input, { key: 'Backspace', code: 'Backspace' })

  expect(sendTerminalInputMock).toHaveBeenCalledWith('\b\b')
})

test('mobile Ctrl changes the next key only and arrows use application mode', () => {
  render(<App />)
  const field = screen.getByLabelText('터미널 입력')
  fireEvent.click(screen.getByRole('button', { name: 'Control' }))
  inputValue(field, 'c', false)
  inputValue(field, 'c', false)
  terminalState.applicationCursorKeys = true
  fireEvent.click(screen.getByRole('button', { name: 'ArrowLeft' }))
  expect(sendTerminalInputMock.mock.calls).toEqual([
    ['\x03'],
    ['c'],
    ['\x1bOD']
  ])
})

test('theme switching keeps the cursor and restores terminal focus immediately', async () => {
  render(<App />)
  const field = screen.getByLabelText('터미널 입력')
  terminalState.cursor = { x: 23, y: 5 }
  fireEvent.click(screen.getByRole('button', { name: '화면 설정' }))
  fireEvent.click(await screen.findByText('HERCULES'))
  expect(terminalState.cursor).toEqual({ x: 23, y: 5 })
  expect(terminalState.selectedDisplay).toBe('HERCULES')
  expect(field).toHaveFocus()
  expect(screen.queryByText(/적용 중/)).toBeNull()
})

test('the host dialog restores focus after the modal finishes closing', async () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '호스트 변경' }))
  fireEvent.click(await screen.findByText('취소'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() =>
    expect(screen.getByLabelText('터미널 입력')).toHaveFocus()
  )
})

const mockConnection = () => {
  vi.mocked(setupNetwork).mockImplementationOnce(
    (_canvas, _box, _input, focus, _target, handlers) => {
      handlers?.onState?.({
        phase: 'online',
        target: { addr: 'bbs.test', port: 23 },
        since: Date.now()
      })
      focus()
    }
  )
}

test('restores terminal focus when startup finishes automatically', () => {
  vi.useFakeTimers()
  try {
    mockConnection()
    render(<App />)
    const input = screen.getByLabelText('터미널 입력')
    input.blur()
    act(() => vi.advanceTimersByTime(5000))
    expect(screen.queryByLabelText('이야기 시작 화면 닫기')).toBeNull()
    expect(input).toHaveFocus()
  } finally {
    vi.useRealTimers()
  }
})

const renderWithStartupStyles = () =>
  render(
    <>
      <style>{readFileSync('src/components/startup.css', 'utf8')}</style>
      <App />
    </>
  )

test('the desktop menu stays visible after startup and closing a submenu', () => {
  const { container } = renderWithStartupStyles()
  fireEvent.click(screen.getByLabelText('이야기 시작 화면 닫기'))
  const bar = screen.getByRole('navigation', { name: '차림표' })
  expect(bar).toBeVisible()
  expect(container.querySelector('main')).not.toHaveAttribute('data-auto-hide')
  fireEvent.click(screen.getByRole('button', { name: '자동' }))
  expect(screen.getByRole('menu')).toBeVisible()
  expect(screen.queryByText('차림표 자동 숨김')).toBeNull()
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  expect(screen.queryByRole('menu')).toBeNull()
  expect(bar).toBeVisible()
})

test('F10 opens the menu during startup without sending keys to the BBS', async () => {
  const { container } = renderWithStartupStyles()
  const input = screen.getByLabelText('터미널 입력')
  expect(
    screen.getByRole('button', { name: '이야기 시작 화면 닫기' })
  ).toBeVisible()
  const layers = ['.iyagi-menu', '.viewport', '.connection-bar'].map(
    (selector) => container.querySelector(selector)
  )
  for (const layer of layers) expect(layer).not.toBeVisible()

  fireEvent.keyDown(input, { key: 'F10' })
  expect(
    screen.queryByRole('button', { name: '이야기 시작 화면 닫기' })
  ).toBeNull()
  for (const layer of layers) expect(layer).toBeVisible()
  expect(screen.getByRole('button', { name: '도스박물관' })).toBeVisible()
  expect(screen.getByRole('button', { name: '사용설명서' })).toHaveTextContent(
    '(C)도스박물관'
  )
  expect(screen.getByRole('menu', { name: '특수기능' })).toBeVisible()
  expect(screen.getByText('전화 걸기').closest('button')).toHaveFocus()
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement!, { key })
  press('ArrowUp')
  press('ArrowLeft')
  expect(screen.getByText('파일받음').closest('button')).toHaveFocus()
  press('ArrowRight')
  expect(screen.getByText('이야기마당').closest('button')).toHaveFocus()
  press('ArrowDown')
  expect(screen.getByText('전화 걸기').closest('button')).toHaveFocus()
  press('Enter')
  expect(await screen.findByRole('dialog', { name: '전화 걸기' })).toBeVisible()
  expect(screen.queryByRole('menu')).toBeNull()
  expect(sendTerminalInputMock).not.toHaveBeenCalled()
})

test('F1 and PgDn open help and Esc restores the input without sending text', async () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')
  fireEvent.keyDown(input, { key: 'F1' })
  expect(await screen.findByText('이야기 통신 화면')).toBeVisible()
  fireEvent.keyDown(document.activeElement!, { key: 'PageDown' })
  expect(screen.getByText('파일 송수신 (ZMODEM)')).toBeVisible()
  fireEvent.keyDown(document.activeElement!, { key: 'Escape', code: 'Escape' })
  await waitFor(() => expect(input).toHaveFocus())
  expect(sendTerminalInputMock).not.toHaveBeenCalled()
})

test('changing the terminal font preserves live cells and input focus', () => {
  render(<App />)
  terminalState.cursor = { x: 10, y: 3 }
  putCharacter(0, 0, '말', 2, terminalState.attr)
  const changeFont = (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: '한글' }))
    fireEvent.click(screen.getByText(name))
  }
  changeFont('둥근모꼴')
  expect(terminalState.ctx2d?.font).toContain('NeoDunggeunmo')
  changeFont('이야기 굵은체')
  expect(terminalState.ctx2d?.font).toContain('IyagiGGC')
  expect(terminalState.cursor).toEqual({ x: 10, y: 3 })
  expect(getVisibleText()).toContain('말')
  expect(screen.getByLabelText('터미널 입력')).toHaveFocus()
})

test('the shortcut switch lets function keys reach the BBS while F10 still works', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')
  fireEvent.keyDown(input, { key: 'F1', isComposing: true })
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '자동' }))
  fireEvent.click(screen.getByText('이야기 단축키'))
  fireEvent.keyDown(input, { key: 'F1' })
  expect(sendTerminalInputMock).toHaveBeenCalledWith('\x1bOP')
  fireEvent.keyDown(input, { key: 'F10' })
  expect(screen.getByRole('menu')).toBeVisible()
  fireEvent.keyDown(document.activeElement!, { key: 'Escape', code: 'Escape' })
  expect(input).toHaveFocus()
  expect(sendTerminalInputMock).toHaveBeenCalledTimes(1)
})

test('F5 keeps history navigation and saving local to the client', async () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')
  const press = (key: string) => fireEvent.keyDown(input, { key })
  press('F5')
  expect(screen.getByText('29줄')).toBeInTheDocument()
  press('PageUp')
  press('ArrowDown')
  press('s')
  expect(await screen.findByRole('dialog', { name: '화면 저장' })).toBeVisible()
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape', keyCode: 27 })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  press('Escape')
  expect(screen.queryByText('29줄')).toBeNull()
  expect(sendTerminalInputMock).not.toHaveBeenCalled()
})

test('F3 shows the connected terminal dimensions and encoding', async () => {
  render(<App />)
  fireEvent.keyDown(screen.getByLabelText('터미널 입력'), { key: 'F3' })
  const panel = await screen.findByRole('dialog', { name: '모뎀 상태' })
  expect(panel).toHaveTextContent('80열 29행')
  expect(panel).toHaveTextContent('CP949')
  expect(sendTerminalInputMock).not.toHaveBeenCalled()
})

test('F7 and F8 change the two fonts independently', () => {
  render(<App />)
  const input = screen.getByLabelText('터미널 입력')
  const { latinFont, selectedFont } = terminalState
  fireEvent.keyDown(input, { key: 'F7' })
  expect(terminalState.latinFont).not.toBe(latinFont)
  expect(terminalState.selectedFont).toBe(selectedFont)
  fireEvent.keyDown(input, { key: 'F8' })
  expect(terminalState.selectedFont).not.toBe(selectedFont)
  fireEvent.keyDown(input, { key: 'F7' })
  fireEvent.keyDown(input, { key: 'F8' })
  expect(sendTerminalInputMock).not.toHaveBeenCalled()
})

describe('display preferences', () => {
  afterEach(() => {
    cookies.erase('zoom')
    cookies.erase('crt')
  })

  test('starts at 1× and keeps each explicit scale across reloads', () => {
    cookies.set('zoom', 'unknown')
    let view = render(<App />)
    expect(screen.getByRole('main')).toHaveAttribute('data-zoom', '1')
    for (const [name, zoom] of [
      ['2배', '2'],
      ['화면에 맞춤', 'fit'],
      ['1배', '1']
    ]) {
      fireEvent.click(screen.getByRole('button', { name: '화면 설정' }))
      fireEvent.click(screen.getByText(name))
      view.unmount()
      view = render(<App />)
      expect(screen.getByRole('main')).toHaveAttribute('data-zoom', zoom)
    }
  })

  test('keeps CRT effects without displacing the opening or terminal pixels', () => {
    cookies.set('crt', 'on')
    const { container } = render(<App />)
    expect(container.querySelector('.iyagi-boot')).toHaveClass('crt')
    expect(container.querySelector('.terminal-canvas-stack')).toHaveClass('crt')
    expect(container.querySelector('.ghost')).toBeInTheDocument()
    expect(container.querySelectorAll('feDisplacementMap').length).toBe(0)
  })

  test('shows the status line below the graphics while keeping the menu hidden', () => {
    vi.useFakeTimers()
    try {
      const { container } = renderWithStartupStyles()
      const status = container.querySelector('.connection-bar')
      expect(status).not.toBeVisible()
      act(() => vi.advanceTimersByTime(2500))
      expect(container.querySelector('.iyagi-title-card')).toBeVisible()
      expect(container.querySelector('.iyagi-menu')).not.toBeVisible()
      expect(status).toBeVisible()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('touch input', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('pointer: coarse'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
    mockConnection()
  })

  afterEach(() => vi.unstubAllGlobals())

  test('waits for a tap and focuses the editable input after mouse compatibility events', () => {
    render(<App />)
    const input = screen.getByLabelText('터미널 입력')
    expect(input).not.toHaveAttribute('readonly')
    expect(input).not.toHaveFocus()
    fireEvent.click(screen.getByLabelText('이야기 시작 화면 닫기'))
    expect(input).toHaveFocus()
    input.blur()
    fireEvent.click(screen.getByLabelText('BBS 터미널 화면'))
    expect(input).toHaveFocus()
    inputValue(input, 'a', false)
    expect(sendTerminalInputMock.mock.calls).toEqual([['a']])
    input.blur()
    fireEvent.click(screen.getByRole('button', { name: '키보드 열기' }))
    expect(input).toHaveFocus()
  })

  test('provides a touch menu and returns to live input from history', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '차림표 열기' }))
    expect(screen.getByRole('menu', { name: '특수기능' })).toBeVisible()
    fireEvent.click(screen.getByText('챙긴글보기'))
    const input = screen.getByLabelText('터미널 입력')
    expect(input).toHaveAttribute('readonly')
    fireEvent.click(screen.getByLabelText('BBS 터미널 화면'))
    expect(input).not.toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: '현재 화면' }))
    expect(input).not.toHaveAttribute('readonly')
    fireEvent.click(screen.getByLabelText('BBS 터미널 화면'))
    expect(input).toHaveFocus()
    expect(sendTerminalInputMock).not.toHaveBeenCalled()
  })

  test('never opens the keyboard from a swipe or interrupted touch', () => {
    render(<App />)
    const input = screen.getByLabelText('터미널 입력')
    const surface = screen.getByLabelText('BBS 터미널 화면')
    surface.setPointerCapture = vi.fn()
    const touch = (type: string, clientY: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientY })
      Object.assign(event, {
        isPrimary: true,
        pointerType: 'touch',
        pointerId: 1
      })
      fireEvent(surface, event)
    }
    touch('pointerdown', 50)
    touch('pointermove', 80)
    touch('pointerup', 80)
    fireEvent.click(surface)
    expect(input).not.toHaveFocus()
    touch('pointerdown', 50)
    touch('pointercancel', 50)
    fireEvent.click(surface)
    expect(input).not.toHaveFocus()
    touch('pointerdown', 50)
    touch('pointerup', 50)
    fireEvent.click(surface)
    expect(input).toHaveFocus()
    expect(sendTerminalInputMock).not.toHaveBeenCalled()
  })

  test('handles Enter and empty-field Backspace from a soft keyboard without keydown', () => {
    render(<App />)
    const input = screen.getByLabelText('터미널 입력')
    fireEvent.click(screen.getByLabelText('이야기 시작 화면 닫기'))
    const edit = (inputType: string, isComposing = false) =>
      fireEvent(
        input,
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          inputType,
          isComposing
        })
      )
    expect(edit('deleteContentBackward', true)).toBe(true)
    inputValue(input, '한', false)
    expect(edit('deleteContentBackward')).toBe(true)
    expect(edit('insertLineBreak')).toBe(false)
    expect(input).toHaveValue('')
    expect(edit('deleteContentBackward')).toBe(false)
    expect(sendTerminalInputMock.mock.calls).toEqual([['한'], ['\r'], ['\b']])
  })
})
