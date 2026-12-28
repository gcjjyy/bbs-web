import { vi, type Mock } from 'vitest'
type Handler = (...args: unknown[]) => void

interface FakeSocket {
  connected: boolean
  handlers: Record<string, Handler[]>
  on: (event: string, handler: Handler) => FakeSocket
  emit: Mock
  removeAllListeners: Mock
  disconnect: Mock
  fire: (event: string, ...args: unknown[]) => void
}

function createFakeSocket(): FakeSocket {
  const socket: FakeSocket = {
    handlers: {},
    connected: true,
    on(event, handler) {
      socket.handlers[event] = socket.handlers[event] ?? []
      socket.handlers[event].push(handler)
      return socket
    },
    emit: vi.fn(),
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
    fire(event, ...args) {
      for (const handler of socket.handlers[event] ?? []) {
        handler(...args)
      }
    }
  }
  return socket
}

let mockSocket: FakeSocket

vi.mock('socket.io-client', () => ({
  __esModule: true,
  default: vi.fn()
}))

import { TextEncoder } from 'util'
import io from 'socket.io-client'
import { getVisibleText } from './screen'
import { setupNetwork, enterCommand, sendTerminalInput } from './network'
import { resetTerminalState, terminalState } from './state'

const ioMock = io as unknown as Mock

const terminalRef = {
  current: {
    width: 640,
    height: 464,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640 })
  } as HTMLCanvasElement
}
const smartMouseBoxRef = { current: { style: {} } as HTMLDivElement }
const commandRef = { current: { style: {} } as HTMLTextAreaElement }

const setup = () =>
  setupNetwork(terminalRef, smartMouseBoxRef, commandRef, vi.fn())

beforeEach(() => {
  mockSocket = createFakeSocket()
  ioMock.mockClear()
  ioMock.mockReturnValue(mockSocket)
  resetTerminalState()
  terminalState.io = null
  terminalState.ctx2d = {
    fillStyle: '',
    fillRect: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 8 })),
    drawImage: vi.fn(),
    canvas: terminalRef.current
  } as unknown as CanvasRenderingContext2D
  terminalState.COLOR = Array.from({ length: 16 }, (_, i) => String(i))
})

test('reconnect resets terminal state and announces the new session', () => {
  setup()

  mockSocket.fire('connect')
  mockSocket.fire('data', new TextEncoder().encode('old session screen').buffer)
  expect(getVisibleText()).toContain('old session screen')

  mockSocket.fire('disconnect')
  mockSocket.fire('connect')

  expect(getVisibleText()).not.toContain('old session screen')
  expect(getVisibleText()).toContain('재접속되었습니다')
})

test('first connect does not announce a reconnect', () => {
  setup()

  mockSocket.fire('connect')

  expect(getVisibleText()).not.toContain('재접속되었습니다')
})

test('bbs-error messages are written to the terminal', () => {
  setup()

  mockSocket.fire('connect')
  mockSocket.fire('bbs-error', { message: 'BBS disconnected' })

  expect(getVisibleText()).toContain('BBS disconnected')
})

test('connects without a bbs query when no host override is given', () => {
  setup()

  const options = ioMock.mock.calls[0]![1] as { query?: unknown }
  expect(options.query).toBeUndefined()
  expect(ioMock.mock.calls[0]![1].auth).toEqual({ rows: 29 })
})

test('sends the requested host/port as a handshake query', () => {
  setupNetwork(terminalRef, smartMouseBoxRef, commandRef, vi.fn(), {
    addr: 'other.example.com',
    port: 1234
  })

  const options = ioMock.mock.calls[0]![1] as { query?: unknown }
  expect(options.query).toEqual({
    bbsAddr: 'other.example.com',
    bbsPort: '1234'
  })
})

test('never inherits the page path or URL query and tries polling', () => {
  history.replaceState(null, '', '/index.html?source=bookmark')
  try {
    setup()
    expect(ioMock).toHaveBeenCalledWith(
      window.location.origin,
      expect.objectContaining({
        transports: ['websocket', 'polling'],
        tryAllTransports: true
      })
    )
  } finally {
    history.replaceState(null, '', '/')
  }
})

test('does not buffer input across sessions or during a transfer', () => {
  const onReset = vi.fn()
  const isTransferring = vi.fn(() => false)
  setupNetwork(terminalRef, smartMouseBoxRef, commandRef, vi.fn(), undefined, {
    onReset,
    isTransferring
  })
  mockSocket.fire('connect')
  sendTerminalInput('too early')
  mockSocket.fire('bbs-connected', { addr: 'example.org', port: 23 })
  sendTerminalInput('ok')
  isTransferring.mockReturnValue(true)
  enterCommand('1')
  isTransferring.mockReturnValue(false)
  mockSocket.fire('disconnect')
  enterCommand('2')
  sendTerminalInput('late')
  mockSocket.fire('connect')
  expect(onReset).toHaveBeenCalledOnce()
  expect(mockSocket.emit.mock.calls).toEqual([['data', 'ok']])
})

test('reports a bridge failure only once across retries', () => {
  setup()
  mockSocket.fire('connect_error', new Error('offline'))
  mockSocket.fire('connect_error', new Error('offline'))
  expect(getVisibleText().match(/중계 서버/g)).toHaveLength(1)
})

test('ignores queued binary transfer frames after cancellation', () => {
  setup()
  mockSocket.fire('connect')
  mockSocket.fire('data', new TextEncoder().encode('late binary').buffer, {
    zmodem: true
  })
  mockSocket.fire('data', new TextEncoder().encode('menu').buffer)
  expect(getVisibleText()).toBe('menu')
})
