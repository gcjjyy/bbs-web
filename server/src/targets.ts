import { isIPv4 } from 'node:net'
import { BBS_ADDR, BBS_PORT } from './constants'

export interface BBSTarget {
  addr: string
  port: number
}

export interface BBSConfig extends BBSTarget {
  allowedTargets?: BBSTarget[]
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i

function parseTarget(rawHost: unknown, rawPort: unknown): BBSTarget {
  const addr = typeof rawHost === 'string' ? rawHost.trim().toLowerCase() : ''
  const validHost = /^[0-9.]+$/.test(addr)
    ? isIPv4(addr)
    : addr.length <= 253 && addr.split('.').every((label) => LABEL.test(label))
  if (!validHost) {
    throw new Error('올바른 BBS 호스트 이름이나 IPv4 주소를 입력해주세요.')
  }

  const port =
    typeof rawPort === 'string' && /^\d{1,5}$/.test(rawPort)
      ? Number(rawPort)
      : NaN
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('BBS 포트는 1~65535 사이의 숫자여야 합니다.')
  }
  return { addr, port }
}

function includesTarget(list: BBSTarget[], target: BBSTarget): boolean {
  return list.some(
    ({ addr, port }) => target.addr === addr && target.port === port
  )
}

export function createBBSConfig(
  defaults: BBSTarget = { addr: BBS_ADDR, port: BBS_PORT },
  allowed = process.env.BBS_ALLOWED_TARGETS
): BBSConfig {
  const target = parseTarget(defaults.addr, String(defaults.port))
  if (allowed === undefined) return target

  // When configured, an empty list allows only the server's default BBS.
  // Invalid entries must fail startup instead of lifting the restriction.
  const allowedTargets = [target]
  for (const entry of allowed.split(',')) {
    if (!entry.trim()) continue
    const parts = entry.trim().split(':')
    if (parts.length !== 2) throw new Error('Invalid BBS_ALLOWED_TARGETS')
    const item = parseTarget(parts[0], parts[1])
    if (!includesTarget(allowedTargets, item)) allowedTargets.push(item)
  }
  return { ...target, allowedTargets }
}

export function resolveBBSTarget(
  host: unknown,
  port: unknown,
  config: BBSConfig
): BBSTarget {
  if (host === undefined && port === undefined) {
    return { addr: config.addr, port: config.port }
  }

  const target = parseTarget(host, port)
  if (config.allowedTargets && !includesTarget(config.allowedTargets, target)) {
    throw new Error('이 서버에서 허용되지 않은 BBS 호스트 또는 포트입니다.')
  }
  return target
}
