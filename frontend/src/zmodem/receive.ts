/**
 * ZMODEM Receive Implementation
 */

import {
  ZRQINIT,
  ZRINIT,
  ZSINIT,
  ZACK,
  ZFILE,
  ZNAK,
  ZFIN,
  ZRPOS,
  ZDATA,
  ZEOF,
  ZCRCQ,
  ZCRCW,
  CANFDX,
  CANOVIO,
  CANFC32,
  ZCAN,
  ZABORT,
  ZFERR
} from './constants'
import { encodeHexHeader } from './encode'
import { ZmodemParser, type ZmodemHeader, type ZmodemData } from './decode'

// Receive states
enum ReceiveState {
  IDLE,
  WAIT_ZFILE,
  WAIT_ZSINIT_DATA, // Waiting for ZSINIT attention string
  WAIT_ZDATA,
  RECEIVING_DATA,
  COMPLETE
}

export interface FileInfo {
  name: string
  size: number
  mtime?: number
  mode?: number
  crcWarning?: boolean
}

export interface ReceiveCallbacks {
  onSend: (data: Uint8Array) => void
  onFileStart?: (info: FileInfo) => void
  onProgress?: (received: number, total: number) => void
  // Chunks are handed over as-is so large files never need a second
  // contiguous copy in memory (pass them straight to `new Blob(chunks)`)
  onFileComplete?: (info: FileInfo, chunks: Uint8Array[]) => void
  onSessionComplete?: () => void
  onError?: (error: string, peer?: boolean) => void
}

export class ZmodemReceiver {
  private state: ReceiveState = ReceiveState.IDLE
  private parser: ZmodemParser
  private callbacks: ReceiveCallbacks
  private sizeKnown = false
  private retries = 0
  private fileInfo: FileInfo | null = null
  private fileDataChunks: Uint8Array[] = [] // Use chunks to support large files (>128MB)
  private bytesReceived: number = 0
  private lastPosition: number = 0

  constructor(callbacks: ReceiveCallbacks) {
    this.callbacks = callbacks
    this.parser = new ZmodemParser({
      onHeader: this.handleHeader.bind(this),
      onData: this.handleData.bind(this),
      onCancel: this.handleCancel.bind(this)
    })
  }

  /**
   * Start receiving - send ZRINIT
   */
  start(): void {
    this.state = ReceiveState.WAIT_ZFILE
    this.sendZRINIT()
  }

  /**
   * Process incoming data from sender
   */
  processData(data: Uint8Array): void {
    this.parser.parse(data)

    // Report partial progress during data reception
    // This provides smoother progress updates, especially over slow networks
    // where multiple subpackets may arrive bundled together
    if (this.state === ReceiveState.RECEIVING_DATA && this.fileInfo) {
      const partialBytes =
        this.bytesReceived + this.parser.getDataBufferLength()
      this.callbacks.onProgress?.(partialBytes, this.fileInfo.size)
    }
  }

  /**
   * Send ZRINIT (receiver ready)
   */
  private sendZRINIT(): void {
    // Build flags: support full duplex, overlap I/O, and CRC32
    const flags = CANFDX | CANOVIO | CANFC32

    // ZF0 occupies the high byte of the little-endian position field.
    const header = encodeHexHeader(ZRINIT, flags << 24)
    this.callbacks.onSend(header)
  }

  /**
   * Send ZRPOS (request position)
   */
  private sendZRPOS(position: number): void {
    const header = encodeHexHeader(ZRPOS, position)
    this.callbacks.onSend(header)
  }

  /**
   * Send ZACK
   */
  private sendZACK(position: number): void {
    const header = encodeHexHeader(ZACK, position)
    this.callbacks.onSend(header)
  }

  /**
   * Send ZFIN
   */
  private sendZFIN(): void {
    const header = encodeHexHeader(ZFIN, 0)
    this.callbacks.onSend(header)
  }

  /**
   * Handle received header
   */
  private handleHeader(header: ZmodemHeader): void {
    if (
      this.state === ReceiveState.IDLE ||
      this.state === ReceiveState.COMPLETE
    )
      return

    if (!header.crcOk) {
      // Send ZNAK
      const znak = encodeHexHeader(ZNAK, this.lastPosition)
      this.callbacks.onSend(znak)
      return
    }

    switch (header.type) {
      case ZRQINIT:
        // Sender requesting init, send ZRINIT
        this.sendZRINIT()
        break

      case ZSINIT:
        // Sender init - need to read attention string first before ACK
        // ZSINIT always uses hex header, so attention string uses CRC16
        this.state = ReceiveState.WAIT_ZSINIT_DATA
        this.parser.startDataMode(false) // CRC16 for hex header data
        break

      case ZFILE:
        // File header - need to receive subpacket with file info
        // Use CRC mode from header type (ZBIN=CRC16, ZBIN32=CRC32)
        this.state = ReceiveState.WAIT_ZDATA
        this.parser.startDataMode(this.parser.getUseCrc32())
        break

      case ZDATA:
        // Data follows
        // Use CRC mode from header type (ZBIN=CRC16, ZBIN32=CRC32)
        if (
          this.state === ReceiveState.WAIT_ZDATA ||
          this.state === ReceiveState.RECEIVING_DATA
        ) {
          if (!this.fileInfo || header.position !== this.bytesReceived) {
            this.requestRetry()
            return
          }
          this.lastPosition = header.position
          this.state = ReceiveState.RECEIVING_DATA
          this.parser.startDataMode(this.parser.getUseCrc32())
        }
        break

      case ZEOF:
        if (
          !this.fileInfo ||
          header.position !== this.bytesReceived ||
          (this.sizeKnown && this.fileInfo.size !== this.bytesReceived)
        ) {
          this.requestRetry()
          return
        }
        this.handleFileComplete()
        this.sendZRINIT() // Ready for next file
        break

      case ZABORT:
      case ZCAN:
      case ZFERR:
        this.handleCancel()
        return

      case ZFIN:
        if (this.fileInfo) {
          this.fail('파일 수신이 끝나기 전에 전송이 종료되었습니다.', true)
          return
        }
        // Session complete
        this.sendZFIN()
        this.state = ReceiveState.COMPLETE
        this.callbacks.onSessionComplete?.()
        break
    }
  }

  /**
   * Handle received data subpacket
   */
  private handleData(data: ZmodemData): void {
    if (!data.crcOk) {
      // Some legacy BBS ZMODEM senders disagree with our browser-side
      // subpacket CRC check and cancel after a hard ZNAK. Keep the CRC result
      // diagnostic here, but continue with the parsed payload.
      if (this.fileInfo) this.fileInfo.crcWarning = true
    }

    if (this.state === ReceiveState.WAIT_ZSINIT_DATA) {
      // Attention string from ZSINIT - just acknowledge and continue

      if (data.frameEnd === ZCRCW) {
        // Reset parser and send ZACK
        this.parser.reset()
        this.state = ReceiveState.WAIT_ZFILE
        this.sendZACK(1) // lrzsz sends ZACK with position 1
      } else {
        // Unexpected frame end, send ZNAK
        const znak = encodeHexHeader(ZNAK, 0)
        this.callbacks.onSend(znak)
        this.parser.reset()
      }
    } else if (this.state === ReceiveState.WAIT_ZDATA && !this.fileInfo) {
      // This is file info from ZFILE
      this.parseFileInfo(data.data, !data.crcOk)
      this.state = ReceiveState.WAIT_ZDATA

      // Reset parser to wait for ZDATA header
      this.parser.reset()

      // Request data from position 0
      this.sendZRPOS(0)
    } else if (this.state === ReceiveState.WAIT_ZDATA && this.fileInfo) {
      // The sender may have missed the position acknowledgement.
      this.parser.reset()
      this.sendZRPOS(this.bytesReceived)
    } else if (this.state === ReceiveState.RECEIVING_DATA) {
      if (
        this.sizeKnown &&
        this.fileInfo &&
        this.bytesReceived + data.data.length > this.fileInfo.size
      ) {
        this.fail('수신한 데이터가 파일 크기를 초과했습니다.')
        return
      }
      // ZmodemParser transfers ownership of a fresh Uint8Array.
      this.fileDataChunks.push(data.data)
      if (data.data.length > 0) this.retries = 0
      this.bytesReceived += data.data.length
      this.lastPosition = this.bytesReceived

      this.callbacks.onProgress?.(this.bytesReceived, this.fileInfo?.size || 0)

      // The parser has already selected header or data mode for the next packet.
      if (data.frameEnd === ZCRCQ || data.frameEnd === ZCRCW) {
        this.sendZACK(this.lastPosition)
      }
    }
  }

  /**
   * Parse file info from ZFILE subpacket
   * Format: filename\0size mtime mode ...\0
   */
  private parseFileInfo(data: Uint8Array, crcWarning: boolean): void {
    // Find null terminator to split filename and metadata
    let nullIndex = data.indexOf(0)
    if (nullIndex === -1) nullIndex = data.length

    // Decode filename using CP949 (Korean BBS encoding)
    // Note: Browser's 'euc-kr' TextDecoder actually handles full CP949 per WHATWG Encoding Standard
    const filenameBytes = data.slice(0, nullIndex)
    let name: string
    try {
      name = new TextDecoder('euc-kr').decode(filenameBytes)
    } catch {
      // Fallback to latin1 if decoding fails
      name = new TextDecoder('latin1').decode(filenameBytes)
    }
    if (!name) name = 'unknown'

    this.sizeKnown = false
    let size = 0
    let mtime = 0
    let mode = 0

    // Parse metadata (after null terminator) - always ASCII
    if (nullIndex < data.length - 1) {
      const metaBytes = data.slice(nullIndex + 1)
      const metaStr = new TextDecoder('latin1').decode(metaBytes)
      const meta = metaStr.trim().split(/\s+/)
      const declaredSize = parseInt(meta[0], 10)
      this.sizeKnown = Number.isSafeInteger(declaredSize) && declaredSize >= 0
      if (this.sizeKnown) size = declaredSize
      mtime = parseInt(meta[1], 8) || 0 // Octal
      mode = parseInt(meta[2], 8) || 0 // Octal
    }

    this.fileInfo = { name, size, mtime, mode }
    if (crcWarning) this.fileInfo.crcWarning = true
    this.retries = 0
    this.fileDataChunks = []
    this.bytesReceived = 0
    this.lastPosition = 0

    this.callbacks.onFileStart?.(this.fileInfo)
  }

  /**
   * Handle file complete
   */
  private handleFileComplete(): void {
    if (this.fileInfo) {
      this.callbacks.onFileComplete?.(this.fileInfo, this.fileDataChunks)
    }

    this.fileInfo = null
    this.fileDataChunks = []
    this.bytesReceived = 0
    this.state = ReceiveState.WAIT_ZFILE
  }

  /**
   * Handle cancel
   */
  private handleCancel(): void {
    this.fail('상대방이 다운로드를 취소했습니다.', true)
  }

  private requestRetry(): void {
    if (!this.fileInfo || ++this.retries > 3) {
      this.fail('수신한 파일 크기 또는 위치가 일치하지 않습니다.')
      return
    }
    this.parser.reset()
    this.state = ReceiveState.WAIT_ZDATA
    this.sendZRPOS(this.bytesReceived)
  }

  private fail(message: string, peer = false): void {
    this.state = ReceiveState.IDLE
    this.fileDataChunks = []
    this.fileInfo = null
    this.parser.reset()
    this.callbacks.onError?.(message, peer)
  }
}
