import { ZCRCG, ZCRCW, ZDATA, ZEOF, ZFILE, ZRPOS } from './constants'
import { encodeBinaryHeader32, encodeDataSubpacket32 } from './encode'
import { ZmodemParser, type ZmodemHeader } from './decode'
import { ZmodemReceiver, type FileInfo } from './receive'

import { TextDecoder as NodeTextDecoder } from 'util'

beforeAll(() => {
  Object.assign(global, { TextDecoder: NodeTextDecoder })
})

function corruptLastByte(packet: Uint8Array): Uint8Array {
  const corrupted = new Uint8Array(packet)
  corrupted[corrupted.length - 1] ^= 0x01
  return corrupted
}

function makeFileInfo(name: string, size: number): Uint8Array {
  return Uint8Array.from(`${name}\0${size} 0 644\0`, (char) =>
    char.charCodeAt(0)
  )
}

function sentHeaderTypes(sent: Uint8Array[]): number[] {
  const headers: number[] = []
  const parser = new ZmodemParser({
    onHeader: (header: ZmodemHeader) => headers.push(header.type)
  })

  for (const packet of sent) {
    parser.parse(packet)
  }

  return headers
}

describe('ZmodemReceiver', () => {
  it('delivers file data as chunks without concatenating', () => {
    const sent: Uint8Array[] = []
    let completedInfo: FileInfo | null = null
    let completedChunks: Uint8Array[] | null = null
    const receiver = new ZmodemReceiver({
      onSend: (data) => sent.push(data),
      onFileComplete: (info, chunks) => {
        completedInfo = info
        completedChunks = chunks
      }
    })

    receiver.start()
    receiver.processData(encodeBinaryHeader32(ZFILE, 0))
    receiver.processData(
      encodeDataSubpacket32(makeFileInfo('test.bin', 6), ZCRCW)
    )
    receiver.processData(encodeBinaryHeader32(ZDATA, 0))
    receiver.processData(
      encodeDataSubpacket32(Uint8Array.from([1, 2, 3]), ZCRCG)
    )
    receiver.processData(
      encodeDataSubpacket32(Uint8Array.from([4, 5, 6]), ZCRCW)
    )
    receiver.processData(encodeBinaryHeader32(ZEOF, 6))

    expect(completedInfo).toMatchObject({ name: 'test.bin', size: 6 })
    expect(completedChunks).not.toBeNull()
    expect(completedChunks!.length).toBeGreaterThan(1)
    expect(completedChunks!.flatMap((chunk) => Array.from(chunk))).toEqual([
      1, 2, 3, 4, 5, 6
    ])
  })

  it('continues receiving when a data subpacket CRC check is incompatible', () => {
    const sent: Uint8Array[] = []
    const fileStarts: FileInfo[] = []
    const errors: string[] = []
    const receiver = new ZmodemReceiver({
      onSend: (data) => sent.push(data),
      onFileStart: (info) => fileStarts.push(info),
      onError: (error) => errors.push(error)
    })

    receiver.start()
    receiver.processData(encodeBinaryHeader32(ZFILE, 0))
    receiver.processData(
      corruptLastByte(encodeDataSubpacket32(makeFileInfo('test.txt', 3), ZCRCW))
    )

    expect(fileStarts).toHaveLength(1)
    expect(fileStarts[0]).toMatchObject({ name: 'test.txt', size: 3 })
    expect(errors).toEqual([])
    expect(sentHeaderTypes(sent)).toContain(ZRPOS)
  })
})

describe('ZmodemReceiver integrity and recovery', () => {
  function start(size = 6) {
    const sent: Uint8Array[] = []
    const errors: string[] = []
    const files: Array<{ info: FileInfo; bytes: number[] }> = []
    const receiver = new ZmodemReceiver({
      onSend: (bytes) => sent.push(bytes),
      onFileComplete: (info, chunks) =>
        files.push({
          info,
          bytes: chunks.flatMap((chunk) => Array.from(chunk))
        }),
      onError: (error) => errors.push(error)
    })
    receiver.start()
    receiver.processData(encodeBinaryHeader32(ZFILE, 0))
    receiver.processData(
      encodeDataSubpacket32(makeFileInfo('file', size), ZCRCW)
    )
    sent.length = 0
    return { receiver, sent, errors, files }
  }

  it('requests missing bytes before completing a truncated transfer', () => {
    const { receiver, sent, files } = start()
    receiver.processData(encodeBinaryHeader32(ZDATA, 0))
    receiver.processData(
      encodeDataSubpacket32(new Uint8Array([1, 2, 3]), ZCRCW)
    )
    receiver.processData(encodeBinaryHeader32(ZEOF, 6))
    expect(files).toEqual([])
    expect(sentHeaderTypes(sent)).toContain(ZRPOS)
    receiver.processData(encodeBinaryHeader32(ZDATA, 3))
    receiver.processData(
      encodeDataSubpacket32(new Uint8Array([4, 5, 6]), ZCRCW)
    )
    receiver.processData(encodeBinaryHeader32(ZEOF, 6))
    expect(files[0].bytes).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('rejects repeated offset mismatches and excessive data', () => {
    const { receiver, errors, files } = start()
    for (let i = 0; i < 4; i++)
      receiver.processData(encodeBinaryHeader32(ZDATA, 1))
    expect(errors).toHaveLength(1)
    expect(files).toEqual([])
    const other = start(1)
    other.receiver.processData(encodeBinaryHeader32(ZDATA))
    other.receiver.processData(encodeDataSubpacket32(new Uint8Array(2), ZCRCW))
    expect(other.errors).toHaveLength(1)
    expect(other.files).toEqual([])
  })

  it('flags CRC failures without rejecting legacy senders', () => {
    const { receiver, files } = start(3)
    receiver.processData(encodeBinaryHeader32(ZDATA, 0))
    const packet = encodeDataSubpacket32(new Uint8Array([65, 66, 67]), ZCRCW)
    packet[0] ^= 1
    receiver.processData(packet)
    receiver.processData(encodeBinaryHeader32(ZEOF, 3))
    expect(files[0].info.crcWarning).toBe(true)
  })

  it('recognizes remote cancellation split across data packets', () => {
    const { receiver, errors, files } = start()
    receiver.processData(encodeBinaryHeader32(ZDATA))
    receiver.processData(new Uint8Array([65, 0x18, 0x18]))
    receiver.processData(new Uint8Array([0x18, 0x18, 0x18]))
    expect(errors).toHaveLength(1)
    expect(files).toEqual([])
  })
})
