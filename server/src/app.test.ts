import { expect, test } from 'bun:test'
import { once } from 'node:events'
import { createServer, type AddressInfo, type Socket } from 'node:net'
import * as iconv from 'iconv-lite'
import { io } from 'socket.io-client'
import { createBBSServer } from './app'
import { createBBSConfig } from './targets'

const addr = '127.0.0.1'

async function setupBridge(
  query?: Record<string, string>,
  transport = 'websocket'
) {
  const bbs = createServer()
  const upstreams = new Set<Socket>()
  bbs.on('connection', (socket) => {
    upstreams.add(socket)
    socket.on('close', () => upstreams.delete(socket))
  })
  bbs.listen(0, addr)
  await once(bbs, 'listening')
  const port = (bbs.address() as AddressInfo).port
  const config = createBBSConfig({ addr, port }, '')
  const server = createBBSServer(config)
  server.httpServer.listen(0, addr)
  await once(server.httpServer, 'listening')
  const httpPort = (server.httpServer.address() as AddressInfo).port
  const url = `http://${addr}:${httpPort}`
  const client = io(url, {
    transports: [transport],
    query,
    autoConnect: false,
    reconnection: false
  })

  async function close() {
    client.disconnect()
    for (const socket of upstreams) socket.destroy()
    bbs.close()
    await server.io.close()
  }
  return { url, bbs, upstreams, client, close, config }
}

test('local BBS round trip, Telnet negotiation and ZMODEM flow control', async () => {
  const { url, bbs, client, close, config } = await setupBridge()
  try {
    const response = await fetch(url + '/api/bbs-config')
    expect(await response.json()).toEqual(config)
    const ready = new Promise((resolve) =>
      client.once('bbs-connected', resolve)
    )
    const connection = once(bbs, 'connection')
    client.connect()
    const [upstream] = (await connection) as [Socket]
    expect(await ready).toEqual({ addr, port: config.port })

    const terminalData = () =>
      new Promise<Buffer>((resolve) =>
        client.once('data', (data) => resolve(Buffer.from(data)))
      )
    const welcome = terminalData()
    const negotiation = once(upstream, 'data')
    upstream.write(
      Buffer.concat([
        Buffer.from([0xff, 0xfd, 24]),
        iconv.encode('환영합니다 문▶', 'cp949')
      ])
    )
    expect((await welcome).toString()).toBe('환영합니다 문▶')
    expect((await negotiation)[0]).toEqual(Buffer.from([0xff, 0xfb, 24]))

    const sent = once(upstream, 'data')
    client.emit('data', '한글\r\n')
    expect((await sent)[0]).toEqual(iconv.encode('한글\r\n', 'cp949'))

    const init = terminalData()
    const header = Buffer.from('**\x18B0100000023be50\r\x8a\x11', 'latin1')
    upstream.write(header)
    expect(await init).toEqual(header)

    const raw = once(upstream, 'data')
    const packet = Uint8Array.from([0x81, 0xff, 0x18, 0x40]).buffer
    const ack = await client.timeout(1500).emitWithAck('data', packet)
    expect(ack).toEqual({ ok: true })
    expect((await raw)[0]).toEqual(Buffer.from([0x81, 0xff, 0xff, 0x18, 0x40]))

    client.emit('zmodem-end')
    const stale = await client.timeout(1500).emitWithAck('data', packet)
    expect(stale.ok).toBe(false)
    const closed = once(upstream, 'close')
    client.disconnect()
    await closed
  } finally {
    await close()
  }
})

test('forbidden targets fail before opening a TCP connection', async () => {
  const { client, upstreams, close } = await setupBridge({
    bbsAddr: '127.0.0.2',
    bbsPort: '1234'
  })
  try {
    const error = new Promise<{ message: string }>((resolve) => {
      client.once('bbs-error', resolve)
    })
    const disconnected = new Promise((resolve) =>
      client.once('disconnect', resolve)
    )
    client.connect()
    expect((await error).message).toContain('허용')
    expect(await disconnected).toBe('io server disconnect')
    expect(upstreams.size).toBe(0)
  } finally {
    await close()
  }
})

test('polling reports upstream disconnection exactly once', async () => {
  const { bbs, client, close } = await setupBridge(undefined, 'polling')
  try {
    const ready = new Promise((resolve) =>
      client.once('bbs-connected', resolve)
    )
    const connection = once(bbs, 'connection')
    const errors: string[] = []
    client.on('bbs-error', ({ message }) => errors.push(message))
    const disconnected = new Promise((resolve) =>
      client.once('disconnect', resolve)
    )
    client.connect()
    const [upstream] = (await connection) as [Socket]
    await ready
    upstream.end()
    expect(await disconnected).toBe('io server disconnect')
    expect(errors).toEqual(['BBS 접속이 종료되었습니다.'])
  } finally {
    await close()
  }
})

test('reports the Iyagi window size over an actual Telnet connection', async () => {
  const { bbs, client, close } = await setupBridge()
  try {
    const connection = once(bbs, 'connection')
    client.auth = { rows: 29 }
    client.connect()
    const [upstream] = (await connection) as [Socket]
    const answer = new Promise<Buffer>((resolve) => {
      let bytes = Buffer.alloc(0)
      upstream.on('data', (data: Buffer) => {
        bytes = Buffer.concat([bytes, data])
        if (bytes.length >= 12) resolve(bytes)
      })
    })
    upstream.write(Buffer.from([0xff, 0xfd, 31]))
    expect([...(await answer)]).toEqual([
      0xff, 0xfb, 31, 0xff, 0xfa, 31, 0, 80, 0, 29, 0xff, 0xf0
    ])
  } finally {
    await close()
  }
})
