import * as iconv from 'iconv-lite'
import { ZMODEM_PROTOCOL_PROMPT, ZMODEM_CHUNK_SIZE } from './constants'
import { preprocessBlockChars } from './encoding'
import type { ExtendedSocket } from './types'

// A valid initial HEX header is ** ZDLE B, type 00/01, four position bytes,
// CRC16-CCITT and CR. Never switch modes on plain text containing "B0100".
const INIT = /\*\*\x18B(0[01][\da-fA-F]{12})\r/g
const PARTIAL_INIT = /\*(?:\*(?:\x18(?:B[\da-fA-F]{0,14})?)?)?$/

function findInit(data: string): number {
  for (const match of data.matchAll(INIT)) {
    const header = Buffer.from(match[1]!, 'hex')
    let crc = 0
    // A valid header including its two CRC bytes has zero remainder.
    for (const byte of header) {
      crc ^= byte << 8
      for (let bit = 0; bit < 8; bit++) {
        crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff
      }
    }
    if (crc === 0) return match.index
  }
  return -1
}

export function resetZmodem(socket: ExtendedSocket): void {
  clearTimeout(socket.zmodemFlushTimer)
  socket.zmodemDetectTail = undefined
  socket.promptTail = ''
  socket.zmodemActive = false
  socket.zmodemDownload = false
  socket.zmodemTrailer = undefined
  socket.zmodemCanCount = 0
}

// The peer may respond before the browser's end event arrives. Repeated
// events must not discard an incomplete OO or cancellation sequence.
export function finishZmodem(socket: ExtendedSocket, cancelled = false): void {
  if (!socket.zmodemActive) return
  const download = socket.zmodemDownload
  resetZmodem(socket)
  if (cancelled) socket.zmodemTrailer = 'cancel'
  else if (download) socket.zmodemTrailer = 'OO'
}

function consumeTrailer(socket: ExtendedSocket, data: Buffer): Buffer {
  if (!socket.zmodemTrailer || !data.length) return data
  if (socket.zmodemTrailer === 'cancel') {
    let offset = 0
    while (data[offset] === 0x18 || data[offset] === 0x08) offset++
    if (offset < data.length) socket.zmodemTrailer = undefined
    return data.subarray(offset)
  }

  clearTimeout(socket.zmodemFlushTimer)
  if (socket.zmodemTrailer === 'O') {
    data = Buffer.concat([Buffer.from('O'), data])
  }
  socket.zmodemTrailer = undefined
  if (data[0] !== 0x4f) return data
  if (data.length > 1) return data[1] === 0x4f ? data.subarray(2) : data

  // A legacy sender may omit OO and return an ordinary prompt starting
  // with O. Flush a lone O if the host stops to wait for input.
  socket.zmodemTrailer = 'O'
  socket.zmodemFlushTimer = setTimeout(() => {
    socket.zmodemTrailer = undefined
    forwardText(socket, Buffer.from('O'))
  }, 200)
  return data.subarray(1)
}

function forwardText(socket: ExtendedSocket, data: Buffer): void {
  if (!data.length) return
  const text = iconv.decode(preprocessBlockChars(data, socket), 'cp949')
  if (!text) return
  socket.emit('data', Buffer.from(text))

  const combined = (socket.promptTail ?? '') + text
  if (combined.includes(ZMODEM_PROTOCOL_PROMPT)) {
    socket.tSocket?.write(Buffer.from('3\r\n'))
  }
  socket.promptTail = combined.slice(1 - ZMODEM_PROTOCOL_PROMPT.length)
}

function forwardBinary(socket: ExtendedSocket, buffer: Buffer): void {
  let canCount = socket.zmodemCanCount ?? 0
  let end = buffer.length
  for (let i = 0; i < buffer.length; i++) {
    canCount = buffer[i] === 0x18 ? canCount + 1 : 0
    if (canCount === 5) {
      end = i + 1
      while (buffer[end] === 0x18 || buffer[end] === 0x08) end++
      break
    }
  }
  for (let offset = 0; offset < end; offset += ZMODEM_CHUNK_SIZE) {
    const chunk = buffer.subarray(
      offset,
      Math.min(end, offset + ZMODEM_CHUNK_SIZE)
    )
    socket.emit('data', chunk, { zmodem: true })
  }
  socket.zmodemCanCount = canCount
  if (canCount === 5) {
    finishZmodem(socket, true)
    forwardText(socket, consumeTrailer(socket, buffer.subarray(end)))
  }
}

export function handleBBSData(socket: ExtendedSocket, buffer: Buffer): void {
  if (socket.zmodemActive) {
    forwardBinary(socket, buffer)
    return
  }

  buffer = consumeTrailer(socket, buffer)
  if (!buffer.length) return
  clearTimeout(socket.zmodemFlushTimer)
  const pending = socket.zmodemDetectTail
  const data = pending ? Buffer.concat([pending.bytes, buffer]) : buffer
  const displayed = pending?.displayed ?? 0
  const raw = data.toString('latin1')
  const start = findInit(raw)
  if (start >= 0) {
    forwardText(socket, data.subarray(displayed, start))
    resetZmodem(socket)
    socket.cp949Lead = undefined
    socket.zmodemActive = true
    // The initial header type is 00 (ZRQINIT) or 01 (ZRINIT).
    socket.zmodemDownload = data[start + 5] === 0x30
    forwardBinary(socket, data.subarray(start))
    return
  }

  // Hold only a possible incomplete header, at most 18 bytes. A single
  // trailing "*" may be a password prompt, so display it after a short idle
  // interval but keep the original bytes for a delayed split handshake.
  const length = PARTIAL_INIT.exec(raw.slice(-18))?.[0].length ?? 0
  const end = data.length - length
  forwardText(socket, data.subarray(displayed, end))
  socket.zmodemDetectTail = undefined
  if (!length) return

  const tail = {
    bytes: Buffer.from(data.subarray(end)),
    displayed: Math.max(0, displayed - end)
  }
  socket.zmodemDetectTail = tail
  // Once ZDLE is present these bytes belong to a possible transfer.
  // A slow peer must not leak a partial header into the terminal.
  if (length > 2) return
  socket.zmodemFlushTimer = setTimeout(() => {
    forwardText(socket, tail.bytes.subarray(tail.displayed))
    tail.displayed = tail.bytes.length
  }, 150)
}
