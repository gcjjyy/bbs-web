import type { Socket } from 'socket.io'
import type { Socket as NetSocket } from 'node:net'
import type { TelnetOutput } from 'telnet-stream'

export type WriteAck = (result: { ok: boolean; message?: string }) => void

export interface ExtendedSocket extends Socket {
  netSocket?: NetSocket
  tSocket?: TelnetOutput
  bbsDisconnected?: boolean
  cp949Lead?: number
  promptTail?: string
  zmodemActive?: boolean
  zmodemDownload?: boolean
  zmodemTrailer?: 'cancel' | 'OO' | 'O'
  zmodemDetectTail?: { bytes: Buffer; displayed: number }
  zmodemFlushTimer?: ReturnType<typeof setTimeout>
  zmodemCanCount?: number
}

export interface BlockReplacement {
  from: [number, number]
  escCode: string
}
