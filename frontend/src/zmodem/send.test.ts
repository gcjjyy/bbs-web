import { vi } from 'vitest'
import { TextEncoder } from 'node:util'
import { ZmodemSender } from './send'
import { ZmodemParser } from './decode'
import { encodeHexHeader, encodeCancelSequence } from './encode'
import {
  ZFIN,
  ZSKIP,
  ZRPOS,
  ZRINIT,
  ZFILE,
  ZDATA,
  ZEOF,
  CANFC32
} from './constants'

beforeAll(() => {
  vi.stubGlobal('TextEncoder', TextEncoder)
})

afterAll(() => vi.unstubAllGlobals())

const init = encodeHexHeader(ZRINIT, CANFC32 << 24)

function senderFixture() {
  const sent: number[] = []
  const parser = new ZmodemParser({
    onHeader: ({ type }) => sent.push(type)
  })
  const onFileComplete = vi.fn()
  const onFileSkipped = vi.fn()
  const onSessionComplete = vi.fn()
  const onError = vi.fn()
  const onSendBatch = vi.fn(async (_packet: Uint8Array) => {})
  const sender = new ZmodemSender({
    onSend: (bytes) => parser.parse(bytes),
    onSendBatch,
    onFileComplete,
    onFileSkipped,
    onSessionComplete,
    onError
  })
  return {
    sender,
    sent,
    onSendBatch,
    onFileComplete,
    onFileSkipped,
    onSessionComplete,
    onError
  }
}

function waitForAck() {
  let ack!: () => void
  const pending = new Promise<void>((resolve) => {
    ack = resolve
  })
  return { ack, pending }
}

describe('ZmodemSender', () => {
  it('advances past a skipped file and finishes normally', async () => {
    const { sender, sent, onFileSkipped, onFileComplete, onSessionComplete } =
      senderFixture()
    sender.start(
      [
        { name: 'skip.bin', data: new Uint8Array(2) },
        { name: 'next.bin', data: new Uint8Array(3) }
      ],
      init
    )
    sender.processData(encodeHexHeader(ZSKIP))
    expect(sent).toEqual([ZFILE, ZFILE])
    expect(onFileSkipped).toHaveBeenCalledExactlyOnceWith('skip.bin')
    sender.processData(encodeHexHeader(ZRPOS))
    await Promise.resolve()
    sender.processData(init)
    expect(onFileComplete).toHaveBeenCalledExactlyOnceWith('next.bin')
    expect(sent).toEqual([ZFILE, ZFILE, ZDATA, ZEOF, ZFIN])
    sender.processData(encodeHexHeader(ZFIN))
    expect(onSessionComplete).toHaveBeenCalledOnce()
  })

  it('invalidates an outstanding batch after a skip', async () => {
    const { sender, sent, onSendBatch, onFileComplete, onSessionComplete } =
      senderFixture()
    const { ack, pending } = waitForAck()
    onSendBatch.mockReturnValueOnce(pending)
    sender.start([{ name: 'skip.bin', data: new Uint8Array(100000) }], init)
    sender.processData(encodeHexHeader(ZRPOS))
    sender.processData(encodeHexHeader(ZSKIP))
    ack()
    await pending
    expect(sent).toEqual([ZFILE, ZDATA, ZFIN])
    expect(onSendBatch).toHaveBeenCalledTimes(1)
    expect(onFileComplete).not.toHaveBeenCalled()
    sender.processData(encodeHexHeader(ZFIN))
    expect(onSessionComplete).toHaveBeenCalledOnce()
  })

  it('reads bounded slices only after the previous batch drains', async () => {
    const { sender, sent, onSendBatch, onFileComplete, onSessionComplete } =
      senderFixture()
    const { ack, pending } = waitForAck()
    onSendBatch.mockReturnValueOnce(pending)
    const size = 50_000
    const slice = vi.fn((from, to) => ({
      arrayBuffer: async () => new ArrayBuffer(to - from)
    }))
    const data = { size, slice } as unknown as Blob
    sender.start([{ name: 'file', data }], init)
    expect(slice).not.toHaveBeenCalled()
    sender.processData(encodeHexHeader(ZRPOS))
    await vi.waitFor(() => expect(onSendBatch).toHaveBeenCalledTimes(1))
    expect(slice).toHaveBeenCalledTimes(1)
    expect(slice.mock.calls[0][1]).toBeLessThan(size)
    expect(sent).toEqual([ZFILE, ZDATA])

    ack()
    await vi.waitFor(() => expect(sent).toEqual([ZFILE, ZDATA, ZEOF]))
    expect(
      onSendBatch.mock.calls.every(([batch]) => batch.length <= 65536)
    ).toBe(true)
    expect(onFileComplete).not.toHaveBeenCalled()
    sender.processData(init)
    expect(onFileComplete).toHaveBeenCalledWith('file')
    expect(sent).toEqual([ZFILE, ZDATA, ZEOF, ZFIN])
    sender.processData(encodeHexHeader(ZFIN))
    expect(onSessionComplete).toHaveBeenCalledTimes(1)
  })

  it.each(['local', 'remote'])(
    'stops an in-flight batch on %s cancellation',
    async (source) => {
      const { sender, sent, onSendBatch, onFileComplete, onError } =
        senderFixture()
      const { ack, pending } = waitForAck()
      onSendBatch.mockReturnValueOnce(pending)
      sender.start(
        [{ name: 'big', data: new Uint8Array(2 * 1024 * 1024) }],
        init
      )
      sender.processData(encodeHexHeader(ZRPOS))
      if (source === 'remote') sender.processData(encodeCancelSequence())
      else sender.cancel()
      ack()
      await pending
      expect(onSendBatch).toHaveBeenCalledTimes(1)
      expect(sent).toEqual([ZFILE, ZDATA])
      expect(onFileComplete).not.toHaveBeenCalled()
      expect(onError).toHaveBeenCalledTimes(source === 'remote' ? 1 : 0)
    }
  )

  it('does not transmit after a cancelled file read resolves', async () => {
    const { sender, onSendBatch, sent } = senderFixture()
    const { ack, pending } = waitForAck()
    const data = {
      size: 1,
      slice: () => ({
        arrayBuffer: () => pending.then(() => new ArrayBuffer(1))
      })
    } as unknown as Blob
    sender.start([{ name: 'late', data }], init)
    sender.processData(encodeHexHeader(ZRPOS))
    sender.cancel()
    ack()
    await pending
    await Promise.resolve()
    expect(onSendBatch).not.toHaveBeenCalled()
    expect(sent).toEqual([ZFILE, ZDATA])
  })

  it('accepts a retry after EOF before advancing to the next file', async () => {
    const { sender, sent, onSendBatch, onFileComplete } = senderFixture()
    sender.start([{ name: 'retry', data: new Uint8Array(8) }], init)
    sender.processData(encodeHexHeader(ZRPOS))
    await Promise.resolve()
    sender.processData(encodeHexHeader(ZRPOS, 4))
    await Promise.resolve()
    expect(sent).toEqual([ZFILE, ZDATA, ZEOF, ZDATA, ZEOF])
    expect(onSendBatch).toHaveBeenCalledTimes(2)
    expect(onFileComplete).not.toHaveBeenCalled()
    sender.processData(init)
    expect(onFileComplete).toHaveBeenCalledExactlyOnceWith('retry')
  })

  it('stops on failed acknowledgement and never emits EOF', async () => {
    const { sender, onSendBatch, sent, onError } = senderFixture()
    onSendBatch.mockRejectedValueOnce(new Error('Disconnected'))
    sender.start([{ name: 'fail', data: new Uint8Array(2) }], init)
    sender.processData(encodeHexHeader(ZRPOS))
    await Promise.resolve()
    expect(sent).toEqual([ZFILE, ZDATA])
    expect(onError).toHaveBeenCalledTimes(1)
  })
})

describe('local transfer round trip', () => {
  it.each([0, 8192, 24577])(
    'delivers %i bytes across short wire fragments',
    async (size) => {
      const { ZmodemReceiver } = await import('./receive')
      const payload = Uint8Array.from(
        { length: size },
        (_, index) => index % 256
      )
      const complete = vi.fn()
      const onError = vi.fn()
      const queue: Array<() => void> = []
      const finished = vi.fn()
      const sender = new ZmodemSender({
        onSend: (bytes) => queue.push(() => receive(bytes)),
        onSendBatch: async (bytes) => {
          queue.push(() => receive(bytes))
        },
        onSessionComplete: finished,
        onError
      })
      const receiver = new ZmodemReceiver({
        onSend: (bytes) => queue.push(() => sender.processData(bytes)),
        onFileComplete: (info, chunks) =>
          complete(
            info.crcWarning,
            new Uint8Array(chunks.flatMap((chunk) => Array.from(chunk)))
          ),
        onError
      })
      function receive(bytes: Uint8Array) {
        for (let i = 0; i < bytes.length; i += 113) {
          receiver.processData(bytes.subarray(i, i + 113))
        }
      }
      receiver.start()
      sender.start([{ name: 'roundtrip', data: payload }])
      for (let i = 0; queue.length && i < 50; i++) {
        queue.shift()?.()
        await Promise.resolve()
      }
      expect(onError).not.toHaveBeenCalled()
      expect(complete).toHaveBeenCalledExactlyOnceWith(undefined, payload)
      expect(finished).toHaveBeenCalledOnce()
    }
  )
})
