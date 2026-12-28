import debugFactory from 'debug'
import io from 'socket.io-client'
import { SCREEN_HEIGHT } from '../constants/terminalConfig'
import { resetTerminalState, terminalState } from './state'
import { redrawTerminal, write } from './emulation'
import type { RefObject } from 'react'

const debug = debugFactory('bbs-web')

// Data interceptor type - returns true if data was consumed
export type DataInterceptor = (data: ArrayBuffer) => boolean

// Store the data interceptor for dynamic updates
let dataInterceptor: DataInterceptor | null = null

export const setDataInterceptor = (
  interceptor: DataInterceptor | null
): void => {
  dataInterceptor = interceptor
}

export interface BBSTarget {
  addr: string
  port: number
}

export interface BBSConfig extends BBSTarget {
  allowedTargets?: BBSTarget[]
}

export type ConnectionState =
  | { phase: 'connecting' | 'offline' }
  | { phase: 'error'; message: string }
  | { phase: 'online'; target: BBSTarget; since: number }

interface SessionHandlers {
  onState?: (state: ConnectionState) => void
  onReset?: () => void
  isTransferring?: () => boolean
  beforeWrite?: () => void
}

let ready = false
let isTransferring: SessionHandlers['isTransferring']

export const setupNetwork = (
  terminalRef: RefObject<HTMLCanvasElement | null>,
  smartMouseBoxRef: RefObject<HTMLDivElement | null>,
  commandRef: RefObject<HTMLTextAreaElement | null>,
  focusCommand: () => void,
  bbsTarget?: BBSTarget,
  handlers: SessionHandlers = {}
): void => {
  const host = window.location.origin
  const decoder = new TextDecoder()

  disconnectSocket()

  handlers.onState?.({ phase: 'connecting' })
  isTransferring = handlers.isTransferring
  terminalState.io = io(host, {
    // Prefer WebSocket for better performance, fallback to polling if blocked by proxy
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    auth: { rows: SCREEN_HEIGHT },
    // Tell the server which BBS to dial; omitted on the initial connection
    // so the server falls back to its own configured default
    ...(bbsTarget && {
      query: { bbsAddr: bbsTarget.addr, bbsPort: String(bbsTarget.port) }
    })
  })

  // Socket.IO reconnects automatically, but the server opens a brand-new
  // BBS session for every connection, so the previous screen no longer
  // reflects reality
  let wasDisconnected = false

  let lastError = ''
  const reportError = (message: string) => {
    ready = false
    handlers.onState?.({ phase: 'error', message })
    if (lastError !== message)
      write(
        '\r\n' + message + '\r\n',
        terminalRef,
        smartMouseBoxRef,
        commandRef
      )
    lastError = message
  }

  terminalState.io.on('connect_error', (error) => {
    debug('Bridge unavailable: %s', error.message)
    reportError('중계 서버에 연결할 수 없습니다.')
  })

  terminalState.io.on('bbs-connected', (target: BBSTarget) => {
    ready = true
    handlers.onState?.({ phase: 'online', target, since: Date.now() })
    focusCommand()
  })

  terminalState.io.on('connect', () => {
    lastError = ''
    handlers.onState?.({ phase: 'connecting' })
    const isReconnect = wasDisconnected
    wasDisconnected = false
    resetTerminalState()
    redrawTerminal(terminalRef, smartMouseBoxRef, commandRef)

    if (isReconnect) {
      write(
        '재접속되었습니다. 새 세션이 시작됩니다.\r\n',
        terminalRef,
        smartMouseBoxRef,
        commandRef
      )
    }
  })

  terminalState.io.on('disconnect', () => {
    debug('Disconnected')
    ready = false
    wasDisconnected = true
    handlers.onReset?.()
    if (lastError) return
    handlers.onState?.({ phase: 'offline' })
    write(
      '접속이 종료되었습니다.\r\n',
      terminalRef,
      smartMouseBoxRef,
      commandRef
    )
  })

  terminalState.io.on('bbs-error', (payload: { message?: string }) => {
    const message = payload?.message ?? 'BBS 연결 오류'
    reportError(message)
  })

  terminalState.io.on(
    'data',
    (data: ArrayBuffer, frame?: { zmodem: boolean }) => {
      // Try data interceptor first (for ZMODEM)
      if (dataInterceptor?.(data) || frame?.zmodem) {
        // Ignore binary batches already in flight when a transfer was cancelled.
        return
      }

      handlers.beforeWrite?.()
      write(decoder.decode(data), terminalRef, smartMouseBoxRef, commandRef)
    }
  )
}

export const enterCommand = (command: string): void => {
  sendTerminalInput(command + '\r\n')
}

export const sendTerminalInput = (data: string): boolean => {
  // Socket.IO otherwise buffers offline keystrokes for the next login.
  if (data && ready && terminalState.io?.connected && !isTransferring?.()) {
    terminalState.io.emit('data', data)
    return true
  }
  return false
}

export const disconnectSocket = (): void => {
  ready = false
  isTransferring = undefined
  if (!terminalState.io) return

  terminalState.io.removeAllListeners()
  terminalState.io.disconnect()
  terminalState.io = null
}
