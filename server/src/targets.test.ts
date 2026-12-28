import { describe, expect, test } from 'bun:test'
import { createBBSConfig, resolveBBSTarget } from './targets'

const defaults = { addr: 'bbs.example.com', port: 9000 }

describe('BBS target selection', () => {
  test('uses the configured defaults when both fields are absent', () => {
    expect(resolveBBSTarget(undefined, undefined, defaults)).toEqual(defaults)
  })

  test('normalizes valid explicit names and accepts IPv4 addresses', () => {
    expect(resolveBBSTarget(' Example.COM ', '1234', defaults)).toEqual({
      addr: 'example.com',
      port: 1234
    })
    expect(resolveBBSTarget('127.0.0.1', '65535', defaults)).toEqual({
      addr: '127.0.0.1',
      port: 65535
    })
  })

  test('rejects invalid or incomplete overrides without redirecting', () => {
    for (const host of [
      undefined,
      '',
      ['host'],
      'bbs/path',
      'https://bbs',
      'a..b',
      '999.0.0.1',
      'bad host',
      'host-',
      '-host'
    ]) {
      expect(() => resolveBBSTarget(host, '1234', defaults)).toThrow()
    }
    for (const port of [
      undefined,
      '',
      ['1234'],
      '0',
      '70000',
      '9000.5',
      '1e3',
      '0x10'
    ]) {
      expect(() => resolveBBSTarget('host', port, defaults)).toThrow()
    }
  })

  test('checks both fields and includes the default exactly once', () => {
    const config = createBBSConfig(
      defaults,
      'other.example.com:1234, bbs.example.com:9000'
    )
    const other = { addr: 'other.example.com', port: 1234 }
    expect(config.allowedTargets).toEqual([defaults, other])
    expect(resolveBBSTarget('Other.Example.com', '1234', config)).toEqual(other)
    expect(resolveBBSTarget(defaults.addr, '9000', config)).toEqual(defaults)
    expect(() => resolveBBSTarget(other.addr, '9000', config)).toThrow('허용')
    expect(() => resolveBBSTarget('host', '1234', config)).toThrow('허용')
  })

  test('an empty list allows only the default and malformed entries fail', () => {
    expect(createBBSConfig(defaults, '').allowedTargets).toEqual([defaults])
    for (const entry of ['host', 'host:99999', 'host:1:2']) {
      expect(() => createBBSConfig(defaults, entry)).toThrow()
    }
  })
})
