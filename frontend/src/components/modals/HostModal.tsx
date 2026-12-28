import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent
} from 'react'
import type { BBSTarget } from '../../terminal/network'
import DosDialog from './DosDialog'

interface HostModalProps {
  onExited?: () => void
  show: boolean
  target?: BBSTarget
  allowedTargets?: BBSTarget[]
  onConnect: (target: BBSTarget) => void
  onCancel: () => void
}

const storageKey = 'bbs.favorites'
const address = ({ addr, port }: BBSTarget) => `${addr}:${port}`
const valid = (item: BBSTarget): boolean =>
  typeof item?.addr === 'string' &&
  item.addr.length <= 253 &&
  item.addr
    .split('.')
    .every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) &&
  (!/^[0-9.]+$/.test(item.addr) ||
    (item.addr.split('.').length === 4 &&
      item.addr
        .split('.')
        .every((x) => Number(x) <= 255 && String(Number(x)) === x))) &&
  Number.isInteger(item.port) &&
  item.port > 0 &&
  item.port <= 65535

interface Favorite extends BBSTarget {
  name?: string
}

function readFavorites(): Favorite[] {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(items))
      return items.filter(
        (item) =>
          valid(item) &&
          (item.name === undefined || typeof item.name === 'string')
      )
  } catch {
    // Private browsing may disable storage.
  }
  return []
}

function HostModal({
  onExited,
  show,
  target,
  allowedTargets,
  onConnect,
  onCancel
}: HostModalProps) {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [favorites, setFavorites] = useState<Favorite[]>([])
  const book = useRef<HTMLDivElement>(null)
  const choice = { addr: host.trim().toLowerCase(), port: Number(port) }
  const matches = (item: BBSTarget) => address(item) === address(choice)
  const saved = favorites.find(matches)
  const permitted = (item: BBSTarget) =>
    !allowedTargets ||
    allowedTargets.some((other) => address(other) === address(item))

  const entries = favorites.filter(permitted)
  const marked = entries.length
  for (const item of allowedTargets ?? (target ? [target] : [])) {
    if (!entries.some((other) => address(other) === address(item)))
      entries.push(item)
  }
  const current = entries.findIndex(matches)
  const choose = (item?: Favorite) => {
    setHost(item?.addr ?? '')
    setPort(String(item?.port ?? ''))
    setName(item?.name ?? '')
    setError('')
  }
  useEffect(() => {
    if (!show) return
    const stored = readFavorites()
    setFavorites(stored)
    choose(
      target &&
        (stored.find((item) => address(item) === address(target)) ?? target)
    )
  }, [show, target?.addr, target?.port])
  useEffect(() => {
    if (current >= 0)
      book.current?.children[current]?.scrollIntoView?.({ block: 'nearest' })
  }, [show, current])

  const check = () => {
    if (!valid(choice) || !/^\d{1,5}$/.test(port)) {
      setError('호스트 이름이나 IPv4 주소와 포트(1~65535)를 확인해주세요.')
      return false
    }
    if (!permitted(choice)) {
      setError('이 서버에서 허용된 주소를 선택해주세요.')
      return false
    }
    return true
  }
  const rename = saved && name.trim() !== (saved.name ?? '')
  const action = !saved ? '추가' : rename ? '수정' : '삭제'
  const toggleFavorite = () => {
    if (!check()) return
    const entry = { ...choice, name: name.trim() }
    const next = !saved
      ? [...favorites, entry]
      : rename
        ? favorites.map((item) => (matches(item) ? entry : item))
        : favorites.filter((item) => !matches(item))
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setFavorites(next)
      setError('')
      if (saved && !rename) setName('')
    } catch {
      setError('브라우저에 즐겨찾기를 저장할 수 없습니다.')
    }
  }
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (check()) onConnect(choice)
  }
  const dial = ({ addr, port }: BBSTarget) => onConnect({ addr, port })
  const rowKeys = [
    ['ArrowUp', '▲', current - 1],
    ['PageUp', 'PgUp', current - 8],
    ['Home', 'Home', 0],
    ['ArrowDown', '▼', current + 1],
    ['PageDown', 'PgDn', current + 8],
    ['End', 'End', entries.length - 1]
  ] as const
  const move = (index: number) => {
    if (!entries.length) return
    const row = Math.min(entries.length - 1, Math.max(0, index))
    choose(entries[row])
    const button = book.current?.children[row]
    if (button instanceof HTMLButtonElement) button.focus()
  }
  const handleKey = (event: KeyboardEvent<HTMLFormElement>) => {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return
    if (event.key === 'F2') {
      event.preventDefault()
      if (!event.repeat) toggleFavorite()
      return
    }
    if (event.target instanceof HTMLSelectElement) return
    if (
      event.target instanceof HTMLInputElement &&
      ['Home', 'End'].includes(event.key)
    )
      return
    const step = rowKeys.find(([key]) => key === event.key)
    if (!step) return
    event.preventDefault()
    move(step[2])
  }

  return (
    <DosDialog
      size="phonebook"
      title="전화 걸기"
      show={show}
      onExited={onExited}
      onHide={onCancel}
    >
      <form onSubmit={handleSubmit} onKeyDown={handleKey} noValidate>
        <div className="phone-labels phone-columns" aria-hidden="true">
          <span>이 름 [ 곳 ]</span>
          <span>호 스 트 ☎</span>
          <span>포 트</span>
        </div>
        <div
          className="phone-list"
          role="group"
          aria-label="전화번호부"
          ref={book}
        >
          {entries.map((item, i) => (
            <button
              type="button"
              key={address(item)}
              className="phone-columns"
              aria-label={address(item)}
              aria-pressed={i === current}
              onClick={() => choose(item)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  if (!event.repeat) dial(item)
                }
              }}
              onDoubleClick={() => dial(item)}
            >
              <span>
                <b>{i + 1}</b>
                {i < marked ? '*' : ' '}
                {item.name ||
                  (target && address(item) === address(target)
                    ? '접속지'
                    : item.addr)}
              </span>
              <span>{item.addr}</span>
              <span>{item.port}</span>
            </button>
          ))}
        </div>
        <div className="phone-panel">
          <div className="phone-fields">
            <label>
              이름
              <input
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </label>
            {allowedTargets ? (
              <label>
                접속 가능한 BBS
                <select
                  autoFocus
                  value={address(choice)}
                  onChange={(e) =>
                    choose(
                      entries.find((item) => address(item) === e.target.value)
                    )
                  }
                >
                  {entries.map((item) => (
                    <option key={address(item)}>{address(item)}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                호스트
                <input
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                />
              </label>
            )}
            <label>
              포트
              <input
                inputMode="numeric"
                autoComplete="off"
                readOnly={!!allowedTargets}
                value={port}
                onChange={(e) => setPort(e.target.value)}
              />
            </label>
          </div>
          <div className="phone-commands">
            <div className="phone-step">
              {rowKeys.map(([key, label, index]) => (
                <button
                  type="button"
                  key={key}
                  aria-label={key}
                  onClick={() => move(index)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleFavorite}
              aria-label={'즐겨찾기 ' + action}
            >
              {action} <kbd>F2</kbd>
            </button>
            <button type="submit" className="phone-dial" aria-label="접속">
              ☎ 전화 걸기
            </button>
            <button type="button" onClick={onCancel}>
              취소
            </button>
          </div>
        </div>
        {error ? (
          <div role="alert" className="phone-error">
            {error}
          </div>
        ) : (
          <div className="phone-hint">
            Enter<span> · 두 번 누르기</span> = 전화 걸기 / Esc = 닫기
          </div>
        )}
      </form>
    </DosDialog>
  )
}
export default HostModal
