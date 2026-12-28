import * as http from 'node:http'
import express from 'express'
import { Server } from 'socket.io'

import { SERVER_PORT, SERVER_HOST } from './constants'
import { encodeFilenameToCp949 } from './encoding'
import { createTelnetConnection, sendToBBS } from './telnet'
import { createBBSConfig, resolveBBSTarget, type BBSConfig } from './targets'
import { finishZmodem } from './zmodem'
import type { ExtendedSocket, WriteAck } from './types'

const log = (msg: string) =>
  console.log('[' + new Date().toISOString() + ']', msg)

function connectClient(socket: ExtendedSocket, config: BBSConfig): void {
  const { bbsAddr, bbsPort } = socket.handshake.query
  const remote = socket.client.conn.remoteAddress
  try {
    const target = resolveBBSTarget(bbsAddr, bbsPort, config)
    log(`Client connected: ${remote} -> ${target.addr}:${target.port}`)
    createTelnetConnection(socket, target)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'BBS 연결 오류'
    log(`Failed to create BBS connection: ${message}`)
    socket.emit('bbs-error', { message })
    socket.disconnect(true)
    return
  }

  socket.on('data', (data: unknown, ack?: WriteAck) => {
    sendToBBS(socket, data, typeof ack === 'function' ? ack : undefined)
  })
  socket.on('zmodem-end', () => finishZmodem(socket))
  socket.on('zmodem-cancel', () => finishZmodem(socket, true))
  socket.on('error', (error) => log(`Client error: ${error.message}`))
  socket.on('disconnect', () => log(`Client disconnected: ${remote}`))
}

export function createBBSServer(config = createBBSConfig()) {
  const app = express()
  app.use(express.static(import.meta.dir + '/../../frontend/build'))
  app.use(express.json())

  app.get('/api/bbs-config', (_req, res) => {
    res.json(config)
  })

  app.post('/api/encode-filename', (req, res) => {
    const filename = req.body?.filename
    if (typeof filename !== 'string' || !filename) {
      res.status(400).json({ error: 'filename required' })
      return
    }

    const encoded = encodeFilenameToCp949(filename)
    res.json({ encoded: Array.from(encoded) })
  })

  const httpServer = http.createServer(app)
  const io = new Server(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
    allowUpgrades: true
  })
  io.on('connection', (socket) => connectClient(socket, config))
  return { httpServer, io }
}

if (import.meta.main) {
  const { httpServer } = createBBSServer()
  httpServer.listen(SERVER_PORT, SERVER_HOST, () => {
    log(`Server listening on ${SERVER_HOST}:${SERVER_PORT}`)
  })
}
