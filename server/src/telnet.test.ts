import { describe, expect, test } from 'bun:test'
import { handleTelnetDo, handleTelnetSub, sendToBBS } from './telnet'
import { EventEmitter } from 'node:events'
import type { ExtendedSocket } from './types'

const createNegotiationSocket = () => {
  const calls = {
    will: [] as number[],
    wont: [] as number[],
    sub: [] as Array<{ option: number; data: Buffer }>
  }
  const socket = {
    writeWill: (option: number) => calls.will.push(option),
    writeWont: (option: number) => calls.wont.push(option),
    writeSub: (option: number, data: Buffer) => {
      calls.sub.push({ option, data })
    }
  }

  return { calls, socket }
}

describe('telnet option negotiation', () => {
  test('waits for TERMINAL-TYPE SEND after accepting the option', () => {
    const { calls, socket } = createNegotiationSocket()

    handleTelnetDo(socket, 24)

    expect(calls.will).toEqual([24])
    expect(calls.sub).toEqual([])
  })

  test('responds to TERMINAL-TYPE SEND with IS vt100', () => {
    const { calls, socket } = createNegotiationSocket()

    handleTelnetSub(socket, 24, Buffer.from([1]))

    expect(calls.sub).toHaveLength(1)
    expect(calls.sub[0]!.option).toBe(24)
    expect([...calls.sub[0]!.data]).toEqual([0, 118, 116, 49, 48, 48])
  })

  test('ignores unrelated subnegotiations', () => {
    const { calls, socket } = createNegotiationSocket()

    handleTelnetSub(socket, 24, Buffer.from([0]))
    handleTelnetSub(socket, 31, Buffer.from([1]))

    expect(calls.sub).toEqual([])
  })

  test('reports the 80 by 33 terminal size after accepting NAWS', () => {
    const { calls, socket } = createNegotiationSocket()

    handleTelnetDo(socket, 31)

    expect(calls.will).toEqual([31])
    expect(calls.sub).toHaveLength(1)
    expect(calls.sub[0]!.option).toBe(31)
    expect([...calls.sub[0]!.data]).toEqual([0, 80, 0, 33])
  })

  test('reports 29 rows for Iyagi and ignores arbitrary row requests', () => {
    const { calls, socket } = createNegotiationSocket()
    handleTelnetDo(socket, 31, 29)
    handleTelnetDo(socket, 31, 999)
    expect(calls.sub.map(({ data }) => [...data])).toEqual([
      [0, 80, 0, 29],
      [0, 80, 0, 33]
    ])
  })

  test('refuses unsupported options', () => {
    const { calls, socket } = createNegotiationSocket()

    handleTelnetDo(socket, 39)

    expect(calls.wont).toEqual([39])
    expect(calls.will).toEqual([])
  })
})

test('upload acknowledgement waits for the Telnet write and TCP drain', () => {
  const netSocket = Object.assign(new EventEmitter(), {
    writableNeedDrain: true
  })
  const results: unknown[] = []
  let completeWrite: () => void = () => {}
  const socket = {
    zmodemActive: true,
    netSocket,
    tSocket: {
      write(buffer: Buffer, callback: () => void) {
        expect(buffer).toEqual(Buffer.from([0x81, 0xff]))
        completeWrite = callback
      }
    }
  } as unknown as ExtendedSocket

  sendToBBS(socket, Uint8Array.from([0x81, 0xff]), (ack) => results.push(ack))
  expect(results).toHaveLength(0)
  completeWrite()
  expect(results).toHaveLength(0)
  netSocket.emit('drain')
  netSocket.emit('drain')
  expect(results).toEqual([{ ok: true }])
})

test('invalid client payloads fail without writing to the BBS', () => {
  const results: unknown[] = []
  const socket = { netSocket: {}, tSocket: {} } as ExtendedSocket
  for (const data of [null, { text: 'hello' }, 1234]) {
    sendToBBS(socket, data, (ack) => results.push(ack.ok))
  }
  expect(results).toEqual([false, false, false])
})
