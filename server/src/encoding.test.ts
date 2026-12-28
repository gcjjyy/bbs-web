import { describe, expect, test } from 'bun:test'
import * as iconv from 'iconv-lite'
import { encodeFilenameToCp949, preprocessBlockChars } from './encoding'

describe('encodeFilenameToCp949', () => {
  test('encodes an ASCII filename unchanged', () => {
    const encoded = encodeFilenameToCp949('readme.txt')
    expect(Array.from(encoded)).toEqual(
      Array.from(Buffer.from('readme.txt', 'ascii'))
    )
  })

  test('encodes a Korean filename to CP949', () => {
    const encoded = encodeFilenameToCp949('한글.txt')
    expect(iconv.decode(Buffer.from(encoded), 'cp949')).toBe('한글.txt')
  })

  test('normalizes NFD (macOS) filenames to NFC before encoding', () => {
    // '한글.txt' decomposed into NFD as macOS filesystems store it
    const nfdName = '한글.txt'.normalize('NFD')
    const encoded = encodeFilenameToCp949(nfdName)
    expect(iconv.decode(Buffer.from(encoded), 'cp949')).toBe('한글.txt')
  })
})

const ESC = '\x1b'

describe('preprocessBlockChars', () => {
  test('replaces full block (0xADFC) with ESC[=901B', () => {
    const input = Buffer.from([0xad, 0xfc])
    expect(preprocessBlockChars(input).toString('latin1')).toBe(`${ESC}[=901B`)
  })

  test('replaces lower half block (0xADFD) with ESC[=903B', () => {
    const input = Buffer.from([0xad, 0xfd])
    expect(preprocessBlockChars(input).toString('latin1')).toBe(`${ESC}[=903B`)
  })

  test('replaces upper half block (0xAEA2) with ESC[=902B', () => {
    const input = Buffer.from([0xae, 0xa2])
    expect(preprocessBlockChars(input).toString('latin1')).toBe(`${ESC}[=902B`)
  })

  test('passes plain ASCII through unchanged', () => {
    const input = Buffer.from('hello, world\r\n', 'ascii')
    expect(preprocessBlockChars(input).equals(input)).toBe(true)
  })

  test('passes normal EUC-KR bytes through unchanged', () => {
    // '한글' in EUC-KR: C7 D1 B1 DB
    const input = Buffer.from([0xc7, 0xd1, 0xb1, 0xdb])
    expect(preprocessBlockChars(input).equals(input)).toBe(true)
  })

  test('preserves trail/lead pairs that resemble blocks across characters', () => {
    // 문▶ is B9 AE A2 BA in CP949. AE A2 belongs to two characters.
    const input = Buffer.from([0xb9, 0xae, 0xa2, 0xba])
    expect(preprocessBlockChars(input)).toEqual(input)
  })

  test('replaces blocks embedded in surrounding text', () => {
    const input = Buffer.concat([
      Buffer.from('a', 'ascii'),
      Buffer.from([0xad, 0xfc]),
      Buffer.from('b', 'ascii')
    ])
    expect(preprocessBlockChars(input).toString('latin1')).toBe(
      `a${ESC}[=901Bb`
    )
  })

  test('keeps a trailing lone first byte untouched', () => {
    const input = Buffer.from([0x41, 0xad])
    expect(preprocessBlockChars(input).equals(input)).toBe(true)
  })
})
