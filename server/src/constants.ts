import type { BlockReplacement } from './types'
import { envString, envInt } from './env'

// BBS server configuration (override with BBS_ADDR/BBS_PORT env vars)
export const BBS_ADDR = envString('BBS_ADDR', 'bbsweb.oscc.kr')
export const BBS_PORT = envInt('BBS_PORT', 9000)

const connectTimeout = envInt('BBS_CONNECT_TIMEOUT_MS', 10000)
export const BBS_CONNECT_TIMEOUT_MS =
  connectTimeout > 0 && connectTimeout <= 2147483647 ? connectTimeout : 10000

// Server configuration (override with SERVER_PORT/SERVER_HOST env vars)
export const SERVER_PORT = envInt('SERVER_PORT', 8199)
export const SERVER_HOST = envString('SERVER_HOST', '0.0.0.0')

// Telnet protocol options
export const ECHO = 1
export const TERMINAL_TYPE = 24
export const WINDOW_SIZE = 31
export const WILL_OPTIONS = [ECHO, TERMINAL_TYPE, WINDOW_SIZE]
export const TERMINAL_TYPE_IS = 0
export const TERMINAL_TYPE_SEND = 1
export const TERMINAL_NAME = 'vt100'
export const TERMINAL_COLUMNS = 80
// Clients without a row preference use the original web terminal size.
export const TERMINAL_ROWS = 33
export const IYAGI_ROWS = 29

// EUC-KR special block characters mapping
// These non-standard characters are replaced with custom escape sequences
// that survive iconv decoding and can be handled on the client side
// Format: { from: [hi, lo], escCode: 'XXX' } -> becomes ESC[=XXXB
export const EUC_KR_BLOCK_REPLACEMENTS: BlockReplacement[] = [
  // 0xADFC -> Full Block (fills entire 16x16 cell)
  { from: [0xad, 0xfc], escCode: '901' },
  // 0xADFD -> Lower Half Block
  { from: [0xad, 0xfd], escCode: '903' },
  // 0xAEA2 -> Upper Half Block
  { from: [0xae, 0xa2], escCode: '902' }
]

export const ZMODEM_PROTOCOL_PROMPT =
  '송신 프로토콜(1:Xmodem, 2:Ymodem, 3:Zmodem):'

// ZMODEM chunk size for progress updates (8KB chunks for smooth progress)
export const ZMODEM_CHUNK_SIZE = 8 * 1024
