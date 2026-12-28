import {
  ZRQINIT,
  ZRINIT,
  ZACK,
  ZFILE,
  ZSKIP,
  ZNAK,
  ZFIN,
  ZRPOS,
  ZDATA,
  ZEOF,
  ZCRCE,
  ZCRCG,
  ZCRCW,
  CANFC32,
  ZF0,
  ZABORT,
  ZCAN,
  ZFERR
} from './constants'
import {
  encodeHexHeader,
  encodeBinaryHeader16,
  encodeBinaryHeader32,
  encodeDataSubpacket16,
  encodeDataSubpacket32
} from './encode'
import { ZmodemParser, type ZmodemHeader } from './decode'

enum SendState {
  IDLE,
  WAIT_ZRINIT,
  WAIT_ZRPOS,
  SENDING_DATA,
  WAIT_EOF_ACK,
  WAIT_ZFIN_ACK
}

export interface FileToSend {
  name: string
  encodedName?: Uint8Array
  data: Blob | Uint8Array
  mtime?: number
  mode?: number
}

export interface SendCallbacks {
  onSend: (data: Uint8Array) => void
  // Resolve when the bridge can accept the next batch.
  onSendBatch?: (data: Uint8Array) => Promise<void>
  onProgress?: (sent: number, total: number) => void
  onFileComplete?: (name: string) => void
  onFileSkipped?: (name: string) => void
  onSessionComplete?: () => void
  onError?: (error: string, peer?: boolean) => void
}

const SUBPACKET_SIZE = 8192
// Even if every byte is escaped the entire batch fits in 64 KiB.
const BATCH_SIZE = 3 * SUBPACKET_SIZE
const fileSize = ({ data }: FileToSend) =>
  data instanceof Uint8Array ? data.length : data.size

export class ZmodemSender {
  private state = SendState.IDLE
  private files: FileToSend[] = []
  private fileIndex = 0
  private generation = 0
  private useCrc32 = false
  private parser = new ZmodemParser({
    onHeader: (header) => this.handleHeader(header),
    onCancel: () => this.fail('상대방이 업로드를 취소했습니다.', true)
  })

  constructor(private callbacks: SendCallbacks) {}

  start(files: FileToSend[], initialHeader?: Uint8Array): void {
    this.cancel()
    if (files.some((file) => fileSize(file) > 0xffffffff)) {
      this.callbacks.onError?.('4GB 이상의 파일은 전송할 수 없습니다.')
      return
    }
    this.files = files
    this.fileIndex = 0
    this.state = SendState.WAIT_ZRINIT
    if (initialHeader) this.processData(initialHeader)
    else this.callbacks.onSend(encodeHexHeader(ZRQINIT, 0))
  }

  cancel(): void {
    // Invalidate pending File.slice reads and socket acknowledgements.
    this.generation++
    this.state = SendState.IDLE
    this.files = []
    this.parser.reset()
  }

  processData(data: Uint8Array): void {
    if (this.state !== SendState.IDLE) this.parser.parse(data)
  }

  private fail(message: string, peer = false): void {
    if (this.state === SendState.IDLE) return
    this.cancel()
    this.callbacks.onError?.(message, peer)
  }

  private sendHeader(type: number, position = 0): void {
    const encode = this.useCrc32 ? encodeBinaryHeader32 : encodeBinaryHeader16
    this.callbacks.onSend(encode(type, position))
  }

  private offerFile(): void {
    const file = this.files[this.fileIndex]
    if (!file) {
      this.state = SendState.WAIT_ZFIN_ACK
      this.callbacks.onSend(encodeHexHeader(ZFIN))
      return
    }

    const encoder = new TextEncoder()
    const name = file.encodedName ?? encoder.encode(file.name)
    const mtime = file.mtime ?? Math.floor(Date.now() / 1000)
    const mode = file.mode ?? 0o644
    const meta = encoder.encode(
      `${fileSize(file)} ${mtime.toString(8)} ${mode.toString(8)}\0`
    )
    const info = new Uint8Array(name.length + 1 + meta.length)
    info.set(name)
    info.set(meta, name.length + 1)

    this.state = SendState.WAIT_ZRPOS
    this.sendHeader(ZFILE)
    const encode = this.useCrc32 ? encodeDataSubpacket32 : encodeDataSubpacket16
    this.callbacks.onSend(encode(info, ZCRCW))
  }

  private async sendFileData(position: number): Promise<void> {
    const file = this.files[this.fileIndex]
    const total = fileSize(file)
    if (position > total || position < 0) {
      this.fail('상대방이 요청한 전송 위치가 파일 범위를 벗어났습니다.')
      return
    }

    // A new ZRPOS supersedes the in-flight read or write, including after EOF.
    const generation = ++this.generation
    this.state = SendState.SENDING_DATA
    this.sendHeader(ZDATA, position)
    this.callbacks.onProgress?.(position, total)
    const encode = this.useCrc32 ? encodeDataSubpacket32 : encodeDataSubpacket16

    try {
      // Also emit an empty ZCRCE subpacket for a zero-byte file or EOF resume.
      do {
        if (generation !== this.generation) return
        const end = Math.min(total, position + BATCH_SIZE)
        const slice = file.data.slice(position, end)
        const bytes =
          slice instanceof Uint8Array
            ? slice
            : new Uint8Array(await slice.arrayBuffer())
        if (generation !== this.generation) return
        if (bytes.length !== end - position) throw new Error('Short file read')

        const batch = new Uint8Array(2 * bytes.length + 32)
        let length = 0
        for (let offset = 0; ; offset += SUBPACKET_SIZE) {
          const chunk = bytes.subarray(offset, offset + SUBPACKET_SIZE)
          const last = offset + chunk.length === bytes.length
          const packet = encode(chunk, last && end === total ? ZCRCE : ZCRCG)
          batch.set(packet, length)
          length += packet.length
          if (last) break
        }

        const packet = batch.subarray(0, length)
        if (this.callbacks.onSendBatch) await this.callbacks.onSendBatch(packet)
        else this.callbacks.onSend(packet)
        if (generation !== this.generation) return
        position = end
        this.callbacks.onProgress?.(position, total)
      } while (position < total)

      if (generation !== this.generation) return
      this.state = SendState.WAIT_EOF_ACK
      this.sendHeader(ZEOF, total)
    } catch {
      if (generation === this.generation) {
        this.fail('파일을 읽거나 전송하지 못했습니다. 연결을 확인해 주세요.')
      }
    }
  }

  private handleHeader(header: ZmodemHeader): void {
    if (!header.crcOk || this.state === SendState.IDLE) return

    switch (header.type) {
      case ZRINIT:
      case ZACK:
        if (this.state === SendState.WAIT_EOF_ACK) {
          this.callbacks.onFileComplete?.(this.files[this.fileIndex].name)
          this.fileIndex++
        } else if (
          this.state !== SendState.WAIT_ZRINIT ||
          header.type !== ZRINIT
        ) {
          return
        }
        if (header.type === ZRINIT) {
          this.useCrc32 = (header.flags[ZF0] & CANFC32) !== 0
        }
        this.offerFile()
        break

      case ZRPOS:
        if (
          this.state === SendState.WAIT_ZRPOS ||
          this.state === SendState.SENDING_DATA ||
          this.state === SendState.WAIT_EOF_ACK
        ) {
          void this.sendFileData(header.position)
        }
        break

      case ZNAK:
        this.generation++
        if (this.state === SendState.WAIT_ZRINIT) {
          this.callbacks.onSend(encodeHexHeader(ZRQINIT))
        } else {
          this.offerFile()
        }
        break

      case ZSKIP:
        // ZSKIP declines just this file. Even the last file still needs
        // the normal ZFIN/OO exchange to return the BBS to text mode.
        if (
          this.state === SendState.WAIT_ZRINIT ||
          this.state === SendState.WAIT_ZFIN_ACK
        )
          return
        this.generation++
        this.callbacks.onFileSkipped?.(this.files[this.fileIndex].name)
        this.fileIndex++
        this.offerFile()
        break
      case ZABORT:
      case ZCAN:
      case ZFERR:
        this.fail('상대방이 업로드를 중단했습니다.', true)
        break

      case ZFIN:
        if (this.state !== SendState.WAIT_ZFIN_ACK) {
          this.fail('파일 전송이 끝나기 전에 연결이 종료되었습니다.', true)
          return
        }
        this.callbacks.onSend(new Uint8Array([0x4f, 0x4f]))
        this.cancel()
        this.callbacks.onSessionComplete?.()
        break
    }
  }
}
