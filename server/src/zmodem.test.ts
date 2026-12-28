import { describe, expect, test } from 'bun:test'
import * as iconv from 'iconv-lite'
import { sendToBBS } from './telnet'
import { finishZmodem, handleBBSData, resetZmodem } from './zmodem'
import type { ExtendedSocket } from './types'

const download = Buffer.from('**\x18B00000000000000\r\x8a\x11', 'latin1')
const upload = Buffer.from('**\x18B0100000023be50\r\n', 'latin1')

function createMockSocket() {
  const emitted: Buffer[] = []
  const written: Buffer[] = []
  const metadata: unknown[] = []
  const socket = {
    zmodemActive: false,
    netSocket: {},
    emit(event: string, data: Buffer, meta?: unknown) {
      metadata.push(meta)
      expect(event).toBe('data')
      emitted.push(data)
      return true
    },
    tSocket: {
      write(data: Buffer) {
        written.push(Buffer.from(data))
      }
    }
  } as unknown as ExtendedSocket

  return { socket, emitted, written, metadata }
}

describe('handleBBSData', () => {
  test('preserves CP949 and block characters at every split position', () => {
    const data = Buffer.concat([
      iconv.encode('안녕하세요 문▶강黃', 'cp949'),
      Buffer.from([0xad, 0xfc, 0xad, 0xfd, 0xae, 0xa2]),
      iconv.encode('한글', 'cp949')
    ])

    for (let i = 0; i <= data.length; i++) {
      const { socket, emitted } = createMockSocket()
      handleBBSData(socket, data.subarray(0, i))
      handleBBSData(socket, data.subarray(i))
      expect(Buffer.concat(emitted).toString()).toBe(
        '안녕하세요 문▶강黃\x1b[=901B\x1b[=903B\x1b[=902B한글'
      )
    }
  })

  test('detects an auto-select prompt across CP949 and packet boundaries', () => {
    const prompt = '송신 프로토콜(1:Xmodem, 2:Ymodem, 3:Zmodem):'
    const data = iconv.encode(prompt, 'cp949')
    const { socket, emitted, written } = createMockSocket()
    for (const byte of data) handleBBSData(socket, Buffer.from([byte]))
    handleBBSData(socket, Buffer.from('...'))
    expect(Buffer.concat(emitted).toString()).toBe(prompt + '...')
    expect(written).toEqual([Buffer.from('3\r\n')])
  })

  test('emits complete initial headers after any TCP split', () => {
    for (const header of [
      download,
      upload,
      Buffer.from('**\x18B0101000023c8e4\r')
    ]) {
      for (let i = 1; i < 19; i++) {
        const { socket, emitted } = createMockSocket()
        handleBBSData(socket, header.subarray(0, i))
        expect(socket.zmodemActive).toBe(false)
        expect(emitted).toHaveLength(0)
        handleBBSData(socket, header.subarray(i))
        expect(socket.zmodemActive).toBe(true)
        expect(emitted).toEqual([header])
      }
    }
  })

  test('decodes text before a raw header and preserves following bytes', () => {
    const { socket, emitted } = createMockSocket()
    const prefix = iconv.encode('수신 대기 ', 'cp949')
    const binary = Buffer.concat([download, Buffer.from([0x81, 0xff, 0xad])])
    handleBBSData(socket, Buffer.concat([prefix, binary]))
    expect(emitted).toEqual([Buffer.from('수신 대기 '), binary])
  })

  test('ignores text resembling triggers and invalid checksums', () => {
    const { socket, emitted } = createMockSocket()
    const text = Buffer.from(
      'B0100 **B00000000000000\r\n**\x18B0100000023be51\r\n'
    )
    handleBBSData(socket, text)
    expect(socket.zmodemActive).toBe(false)
    expect(emitted).toEqual([text])
  })

  test('forwards a trailing star even when the BBS pauses for input', async () => {
    const { socket, emitted } = createMockSocket()
    handleBBSData(socket, Buffer.from('***'))
    await Bun.sleep(200)
    expect(Buffer.concat(emitted).toString()).toBe('***')
    handleBBSData(socket, Buffer.from('!'))
    expect(Buffer.concat(emitted).toString()).toBe('***!')
  })

  test('clears partial headers across sessions', () => {
    const { socket } = createMockSocket()
    handleBBSData(socket, upload.subarray(0, 8))
    resetZmodem(socket)
    handleBBSData(socket, upload.subarray(8))
    expect(socket.zmodemActive).toBe(false)
  })

  test('forwards data in 8KB chunks while ZMODEM is active', () => {
    const { socket, emitted } = createMockSocket()
    socket.zmodemActive = true
    const buffer = Buffer.alloc(20 * 1024, 0x41)
    handleBBSData(socket, buffer)
    expect(emitted.map((chunk) => chunk.length)).toEqual([8192, 8192, 4096])
    expect(Buffer.concat(emitted)).toEqual(buffer)
  })

  test('detects cancellation across packets and decodes subsequent text', () => {
    const { socket, emitted } = createMockSocket()
    socket.zmodemActive = true
    const can = Buffer.from([0x18, 0x18, 0x41, 0x18, 0x18, 0x18])
    handleBBSData(socket, can)
    expect(socket.zmodemActive).toBe(true)
    const rest = Buffer.from([0x18, 0x18, 0x18, 0x08, 0x08])
    handleBBSData(socket, Buffer.concat([rest, iconv.encode('취소', 'cp949')]))
    expect(socket.zmodemActive).toBe(false)
    expect(emitted).toEqual([can, rest, Buffer.from('취소')])
  })
})

describe('ZMODEM to terminal transitions', () => {
  test('tags all raw chunks, including the initial header, but not text', () => {
    const { socket, metadata } = createMockSocket()
    handleBBSData(socket, download)
    handleBBSData(socket, Buffer.alloc(9000))
    finishZmodem(socket)
    handleBBSData(socket, Buffer.from('OOwelcome'))
    expect(metadata).toEqual([
      { zmodem: true },
      { zmodem: true },
      { zmodem: true },
      undefined
    ])
  })

  test('consumes the final OO and decodes CP949 at every split', () => {
    const data = iconv.encode('OO전송 완료', 'cp949')
    for (let split = 0; split <= data.length; split++) {
      const { socket, emitted } = createMockSocket()
      handleBBSData(socket, download)
      finishZmodem(socket)
      handleBBSData(socket, data.subarray(0, split))
      handleBBSData(socket, data.subarray(split))
      expect(Buffer.concat(emitted.slice(1)).toString()).toBe('전송 완료')
    }
  })

  test('handles a fast OO response before the browser end event', () => {
    const { socket, emitted } = createMockSocket()
    handleBBSData(socket, download)
    sendToBBS(socket, Buffer.from('**\x18B0800000000022d\r\x8a', 'latin1'))
    handleBBSData(socket, Buffer.from('O'))
    finishZmodem(socket)
    handleBBSData(socket, iconv.encode('O메뉴', 'cp949'))
    expect(emitted.slice(1)).toEqual([Buffer.from('메뉴')])
  })

  test('preserves a normal prompt starting with O and an idle O', async () => {
    const { socket, emitted } = createMockSocket()
    handleBBSData(socket, download)
    finishZmodem(socket)
    handleBBSData(socket, Buffer.from('O'))
    handleBBSData(socket, Buffer.from('K'))
    expect(emitted[1]!.toString()).toBe('OK')
    handleBBSData(socket, download)
    finishZmodem(socket)
    handleBBSData(socket, Buffer.from('O'))
    await Bun.sleep(250)
    expect(emitted[3]!.toString()).toBe('O')
  })

  test('upload and cancelled downloads never strip OO', () => {
    for (const init of [upload, download]) {
      const { socket, emitted } = createMockSocket()
      handleBBSData(socket, init)
      finishZmodem(socket, init === download)
      handleBBSData(socket, Buffer.from('OOtext'))
      expect(emitted[1]!.toString()).toBe('OOtext')
    }
  })

  test('consumes split cancellation padding even after a browser cancel', () => {
    for (const local of [true, false]) {
      const { socket, emitted, metadata } = createMockSocket()
      handleBBSData(socket, download)
      if (local) finishZmodem(socket, true)
      handleBBSData(socket, Buffer.alloc(5, 0x18))
      finishZmodem(socket, true)
      handleBBSData(socket, Buffer.alloc(3, 0x18))
      handleBBSData(socket, Buffer.alloc(2, 0x08))
      handleBBSData(
        socket,
        Buffer.concat([Buffer.alloc(6, 0x08), iconv.encode('메뉴', 'cp949')])
      )
      const text = emitted.filter((_, index) => !metadata[index])
      expect(text).toEqual([Buffer.from('메뉴')])
    }
  })
})
