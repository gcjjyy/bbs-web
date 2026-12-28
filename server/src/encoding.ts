import * as iconv from 'iconv-lite'
import { EUC_KR_BLOCK_REPLACEMENTS } from './constants'

/**
 * Encode a filename to CP949 for ZMODEM transfers to the BBS.
 * macOS uses NFD (decomposed) for filenames, but CP949 needs NFC (composed).
 */
export function encodeFilenameToCp949(filename: string): Buffer {
  const normalized = filename.normalize('NFC')
  return iconv.encode(normalized, 'cp949')
}

const blocks = new Map(
  EUC_KR_BLOCK_REPLACEMENTS.map(({ from, escCode }) => [
    (from[0] << 8) | from[1],
    Buffer.from('\x1b[=' + escCode + 'B')
  ])
)

// Scan at CP949 character boundaries. A block's two bytes can also occur
// as the last byte of one valid character and the first byte of the next.
export function preprocessBlockChars(
  input: Buffer,
  state?: { cp949Lead?: number }
): Buffer {
  let data = input
  if (state?.cp949Lead !== undefined) {
    data = Buffer.concat([Buffer.from([state.cp949Lead]), input])
    state.cp949Lead = undefined
  }

  const parts: Buffer[] = []
  let start = 0
  let end = data.length
  for (let i = 0; i < end; i++) {
    const lead = data[i]!
    if (lead < 0x81 || lead > 0xfe) continue

    if (i + 1 === end) {
      if (state) {
        state.cp949Lead = lead
        end--
      }
      break
    }

    const trail = data[i + 1]!
    const block = blocks.get((lead << 8) | trail)
    if (block) {
      parts.push(data.subarray(start, i), block)
      start = i + 2
    }

    // CP949 extends EUC-KR with additional alphabetic trail bytes.
    if (
      (trail >= 0x41 && trail <= 0x5a) ||
      (trail >= 0x61 && trail <= 0x7a) ||
      (trail >= 0x81 && trail <= 0xfe)
    ) {
      i++
    }
  }
  const rest = data.subarray(start, end)
  return parts.length ? Buffer.concat([...parts, rest]) : rest
}
