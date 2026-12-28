import * as net from 'node:net'
import * as iconv from 'iconv-lite'
import { TelnetInput, TelnetOutput } from 'telnet-stream'
import {
  BBS_CONNECT_TIMEOUT_MS,
  WILL_OPTIONS,
  TERMINAL_TYPE,
  TERMINAL_TYPE_IS,
  TERMINAL_TYPE_SEND,
  TERMINAL_NAME,
  TERMINAL_COLUMNS,
  TERMINAL_ROWS,
  IYAGI_ROWS,
  WINDOW_SIZE
} from './constants'
import type { ExtendedSocket, WriteAck } from './types'
import type { BBSTarget } from './targets'
import { finishZmodem, handleBBSData, resetZmodem } from './zmodem'

type TelnetNegotiationSocket = Pick<
  TelnetOutput,
  'writeWill' | 'writeWont' | 'writeSub'
>

export function handleTelnetDo(
  tSocket: TelnetNegotiationSocket,
  option: number,
  requestedRows?: unknown
): void {
  if (!WILL_OPTIONS.includes(option)) {
    tSocket.writeWont(option)
    return
  }

  tSocket.writeWill(option)

  if (option === WINDOW_SIZE) {
    const windowSize = Buffer.alloc(4)
    windowSize.writeUInt16BE(TERMINAL_COLUMNS, 0)
    windowSize.writeUInt16BE(
      requestedRows === IYAGI_ROWS ? IYAGI_ROWS : TERMINAL_ROWS,
      2
    )
    tSocket.writeSub(WINDOW_SIZE, windowSize)
  }
}

export function handleTelnetSub(
  tSocket: TelnetNegotiationSocket,
  option: number,
  data: Buffer
): void {
  if (option !== TERMINAL_TYPE || data[0] !== TERMINAL_TYPE_SEND) {
    return
  }

  const terminalType = Buffer.concat([
    Buffer.from([TERMINAL_TYPE_IS]),
    Buffer.from(TERMINAL_NAME, 'ascii')
  ])
  tSocket.writeSub(TERMINAL_TYPE, terminalType)
}

function closeBBSConnection(ioSocket: ExtendedSocket, reason: string): void {
  if (ioSocket.bbsDisconnected) return
  ioSocket.bbsDisconnected = true
  ioSocket.emit('bbs-error', { message: reason })
  ioSocket.netSocket?.destroy()
  if (ioSocket.connected) ioSocket.disconnect(true)
}

export function createTelnetConnection(
  ioSocket: ExtendedSocket,
  target: BBSTarget
): void {
  const netSocket = net.createConnection(target.port, target.addr)
  ioSocket.netSocket = netSocket

  // Limit TCP establishment only. A logged-in user may be idle indefinitely.
  const timer = setTimeout(() => {
    closeBBSConnection(ioSocket, 'BBS 연결 시간이 초과되었습니다.')
  }, BBS_CONNECT_TIMEOUT_MS)
  netSocket.once('connect', () => {
    clearTimeout(timer)
    if (ioSocket.connected) ioSocket.emit('bbs-connected', target)
  })

  const input = new TelnetInput()
  const output = new TelnetOutput()
  ioSocket.tSocket = output
  const onError = (error: Error) => {
    closeBBSConnection(ioSocket, error.message)
  }
  netSocket.on('error', onError)
  input.on('error', onError)
  output.on('error', onError)
  netSocket.once('close', () => {
    clearTimeout(timer)
    resetZmodem(ioSocket)
    input.destroy()
    output.destroy()
    closeBBSConnection(ioSocket, 'BBS 접속이 종료되었습니다.')
  })
  ioSocket.on('disconnect', () => {
    ioSocket.bbsDisconnected = true
    clearTimeout(timer)
    resetZmodem(ioSocket)
    netSocket.destroy()
  })

  input.on('do', (option: number) =>
    handleTelnetDo(output, option, ioSocket.handshake.auth?.rows)
  )
  input.on('sub', (option: number, data: Buffer) => {
    handleTelnetSub(output, option, data)
  })
  input.on('data', (data: Buffer) => handleBBSData(ioSocket, data))
  netSocket.pipe(input)
  output.pipe(netSocket)
}

export function sendToBBS(
  socket: ExtendedSocket,
  data: unknown,
  ack?: WriteAck
): void {
  const { tSocket, netSocket } = socket
  const fail = (message: string) => {
    if (ack) ack({ ok: false, message })
    else socket.emit('bbs-error', { message })
  }

  if (!tSocket || !netSocket || netSocket.destroyed || socket.bbsDisconnected) {
    return fail('BBS connection is not available')
  }
  if (data instanceof ArrayBuffer) data = new Uint8Array(data)
  if (typeof data !== 'string' && !(data instanceof Uint8Array)) {
    return fail('Invalid BBS data')
  }

  // A late transfer batch must never become terminal text after cancellation.
  if (ack && !socket.zmodemActive && typeof data !== 'string') {
    return fail('ZMODEM session is not active')
  }

  let buffer: Buffer
  if (socket.zmodemActive) {
    buffer =
      typeof data === 'string' ? Buffer.from(data, 'binary') : Buffer.from(data)
  } else if (
    typeof data !== 'string' &&
    (data[0] === 0x2a || data[0] === 0x18)
  ) {
    // Preserve raw control frames from older clients.
    buffer = Buffer.from(data)
  } else {
    const text = typeof data === 'string' ? data : Buffer.from(data).toString()
    buffer = iconv.encode(text, 'cp949')
  }

  if (!ack) {
    // Arm the download trailer before writing ZFIN. A fast BBS can send
    // OO and the next prompt before Socket.IO delivers zmodem-end.
    if (
      socket.zmodemDownload &&
      buffer.toString('latin1', 0, 19) === '**\x18B0800000000022d\r'
    ) {
      finishZmodem(socket)
    }
    tSocket.write(buffer)
    return
  }

  // The transform escapes IAC before the TCP write. Do not let the browser
  // queue the next batch while the underlying TCP stream is backpressured.
  tSocket.write(buffer, (error) => {
    if (error || netSocket.destroyed) {
      fail(error?.message ?? 'BBS 접속이 종료되었습니다.')
    } else if (netSocket.writableNeedDrain) {
      netSocket.once('drain', () => ack({ ok: true }))
    } else {
      ack({ ok: true })
    }
  })
}
