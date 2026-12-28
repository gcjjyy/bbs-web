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

type Panel = 'list' | 'name' | 'host' | 'port' | 'find' | 'help'
const pageSize = 10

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
  const [panel, setPanel] = useState<Panel>('list')
  const [query, setQuery] = useState('')
  const [sorted, setSorted] = useState(false)
  const [reverse, setReverse] = useState(false)
  const [selected, setSelected] = useState<Favorite>()
  const form = useRef<HTMLFormElement>(null)
  const editing = panel === 'name' || panel === 'host' || panel === 'port'

  const choice = { addr: host.trim().toLowerCase(), port: Number(port) }
  const matches = (item: BBSTarget) => address(item) === address(choice)
  const saved = favorites.find(matches)
  const permitted = (item: BBSTarget) =>
    !allowedTargets ||
    allowedTargets.some((other) => address(other) === address(item))

  const entries = favorites.filter(permitted)
  for (const item of allowedTargets ?? (target ? [target] : [])) {
    if (!entries.some((other) => address(other) === address(item)))
      entries.push(item)
  }
  const title = (item: Favorite) =>
    item.name ||
    (target && address(target) === address(item) ? '현재 접속지' : item.addr)
  if (sorted) entries.sort((a, b) => title(a).localeCompare(title(b), 'ko'))
  if (reverse) entries.reverse()
  const current = entries.findIndex(
    (item) => selected && address(item) === address(selected)
  )

  const fill = (item?: Favorite) => {
    setHost(item?.addr ?? '')
    setPort(String(item?.port ?? target?.port ?? 23))
    setName(item?.name ?? '')
    setError('')
  }
  const choose = (item?: Favorite) => {
    fill(item)
    setSelected(item)
    setPanel(item ? 'list' : 'host')
  }
  const reload = () => {
    const stored = readFavorites()
    setFavorites(stored)
    setSorted(false)
    setReverse(false)
    const start = target && permitted(target) ? target : allowedTargets?.[0]
    choose(
      stored.find((item) =>
        start ? address(item) === address(start) : permitted(item)
      ) ?? start
    )
  }
  useEffect(() => {
    if (show) reload()
  }, [show, target?.addr, target?.port])

  const focusPanel = () => {
    const selector =
      panel === 'list'
        ? '[aria-pressed="true"]'
        : panel === 'help'
          ? '.phone-help'
          : '[name="' + panel + '"]'
    const field = form.current?.querySelector<HTMLElement>(selector)
    field?.focus()
    if (field instanceof HTMLInputElement) field.select()
    field?.scrollIntoView?.({ block: 'nearest' })
  }
  useEffect(focusPanel, [show, panel, current])

  const open = (next: Panel) => {
    setError('')
    if (next === panel) focusPanel()
    else setPanel(next)
  }
  const close = () => {
    if (panel === 'list' || !selected) onCancel()
    else choose(selected)
  }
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
  const save = (remove = false) => {
    if (!check()) return
    const entry = { ...choice, name: name.trim() }
    const next = !saved
      ? [...favorites, entry]
      : remove
        ? favorites.filter((item) => !matches(item))
        : favorites.map((item) => (matches(item) ? entry : item))
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setFavorites(next)
      choose(
        remove ? (entries.find((item) => !matches(item)) ?? target) : entry
      )
    } catch {
      setError('브라우저에 즐겨찾기를 저장할 수 없습니다.')
    }
  }
  const toggleFavorite = () => save(action === '삭제')
  const search = () => {
    const text = query.trim().toLowerCase()
    const ordered = [
      ...entries.slice(current + 1),
      ...entries.slice(0, current + 1)
    ]
    const match = ordered.find((item) =>
      (title(item) + ' ' + address(item)).toLowerCase().includes(text)
    )
    if (match) choose(match)
    else setError('찾는 접속지가 없습니다.')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (panel === 'find') search()
    else if (panel === 'help') choose(selected)
    else if (check()) onConnect(choice)
  }
  const rowKeys = [
    ['ArrowUp', '▲', current - 1],
    ['PageUp', 'PgUp', current - pageSize],
    ['Home', 'Home', 0],
    ['ArrowDown', '▼', current + 1],
    ['PageDown', 'PgDn', current + pageSize],
    ['End', 'End', entries.length - 1]
  ] as const
  const move = (index: number) => {
    if (!entries.length) return
    choose(entries[Math.min(entries.length - 1, Math.max(0, index))])
  }
  const insert = () => {
    fill(allowedTargets?.[0])
    open('host')
  }
  const commands = [
    ['읽기', 'R', reload],
    [
      '순서',
      'S',
      () => {
        setSorted(!sorted)
        choose(selected)
      }
    ],
    ['주소', 'A', () => open('host')],
    ['고침', 'E', () => open('name')],
    ['저장', 'W', () => save()],
    ['찾기', 'F', () => (panel === 'find' ? search() : open('find'))],
    [
      '반전',
      'V',
      () => {
        setReverse(!reverse)
        choose(selected)
      }
    ],
    ['설명', 'H', () => (panel === 'help' ? close() : open('help'))],
    ['삽입', 'I', insert],
    [
      '복귀',
      'B',
      () =>
        choose(
          entries.find((item) => target && address(item) === address(target)) ??
            entries[0]
        )
    ],
    ['포트', 'P', () => open(allowedTargets ? 'host' : 'port')],
    ['취소', 'T', close]
  ] as const
  const handleKey = (event: KeyboardEvent<HTMLFormElement>) => {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return
    const typing =
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    if (event.key === 'F2') {
      event.preventDefault()
      if (!event.repeat) toggleFavorite()
      return
    }
    if (typing) return
    const step = rowKeys.find(([key]) => key === event.key)
    if (step) {
      event.preventDefault()
      move(step[2])
      return
    }
    const command = commands.find(([, key]) => key === event.key.toUpperCase())
    if (command) {
      event.preventDefault()
      if (!event.repeat) command[2]()
    }
  }
  return (
    <DosDialog
      size="phonebook"
      title="전화 걸기"
      show={show}
      onExited={onExited}
      onHide={close}
    >
      <form ref={form} onSubmit={submit} onKeyDown={handleKey} noValidate>
        <div className="phone-labels">
          <button type="button" onClick={() => open('name')}>
            이 름 [ 곳 ]
          </button>
          <button type="button" onClick={() => open('host')}>
            접 속 주 소 ☎
          </button>
          <button
            type="button"
            onClick={() => open(allowedTargets ? 'host' : 'port')}
          >
            접 속 포 트
          </button>
        </div>
        <div className="phone-body">
          {panel === 'list' && (
            <div className="phone-list" role="group" aria-label="전화번호부">
              {entries.map((item, i) => (
                <button
                  type="button"
                  key={address(item)}
                  title={title(item) + ' ' + address(item)}
                  aria-label={address(item)}
                  aria-pressed={i === current}
                  onClick={() => choose(item)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      if (!event.repeat)
                        onConnect({ addr: item.addr, port: item.port })
                    }
                  }}
                  onDoubleClick={() =>
                    onConnect({ addr: item.addr, port: item.port })
                  }
                >
                  <span>{i + 1}</span>
                  <span>{title(item)}</span>
                  <span>{item.addr}</span>
                  <span>{item.port}</span>
                </button>
              ))}
            </div>
          )}
          {panel === 'help' && (
            <div className="phone-help" tabIndex={0}>
              <div>전화 걸기　Enter 또는 두 번 누르기</div>
              <div>읽기 R　저장한 전화번호부 다시 읽기</div>
              <div>순서 S　이름순 정렬　 반전 V　순서 뒤집기</div>
              <div>고침 E　이름　 주소 A　호스트　 포트 P　접속 포트</div>
              <div>삽입 I　새 접속지 입력　 저장 W　즐겨찾기에 저장</div>
              <div>찾기 F　이름이나 주소로 찾기</div>
              <div>복귀 B　현재 접속지로 이동</div>
              <div>F2　즐겨찾기 추가 · 수정 · 삭제</div>
              <div>Esc　취소　 Tab　다음 단추로 이동</div>
            </div>
          )}
          {panel === 'find' && (
            <label className="phone-find">
              찾을 이름이나 주소
              <input
                name="find"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
            </label>
          )}
          {editing && (
            <div className="phone-fields">
              <label>
                이름
                <input
                  name="name"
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
                    name="host"
                    value={address(choice)}
                    onChange={(e) =>
                      fill(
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
                    name="host"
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
                  name="port"
                  inputMode="numeric"
                  autoComplete="off"
                  readOnly={!!allowedTargets}
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                />
              </label>
            </div>
          )}
          {error && (
            <div role="alert" className="phone-error">
              {error}
            </div>
          )}
        </div>
        <div className="phone-panel">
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
            <button
              type="button"
              className="phone-switch"
              aria-label={panel === 'list' ? '입력란 열기' : '목록 보기'}
              onClick={() =>
                panel === 'list' ? open('host') : choose(selected)
              }
            >
              {panel === 'list' ? '∨' : '∧'}
            </button>
            <button
              type="submit"
              aria-label={
                panel === 'find'
                  ? '다음 찾기'
                  : panel === 'help'
                    ? '확인'
                    : '접속'
              }
            >
              {panel === 'find' ? '찾기' : panel === 'help' ? '확인' : '☎'}
            </button>
            <button
              type="button"
              className="phone-star"
              aria-label={'즐겨찾기 ' + action}
              onClick={toggleFavorite}
            >
              이야기 <kbd>즐겨찾기 {action} F2</kbd>
            </button>
          </div>
          <div className="phone-commands">
            {commands.map(([label, key, run]) => (
              <button
                key={key}
                type="button"
                onClick={run}
                aria-keyshortcuts={key}
              >
                <span>{label}</span> <kbd aria-hidden="true">{key}</kbd>
              </button>
            ))}
          </div>
        </div>
      </form>
    </DosDialog>
  )
}
export default HostModal
