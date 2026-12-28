import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  DEFAULT_FONT,
  SECONDARY_FONT,
  DISPLAYS
} from '../constants/terminalConfig'
import type { ThemeName } from '../themes'

export type Zoom = 'fit' | '1' | '2'
interface Props {
  display: ThemeName
  zoom: Zoom
  crt: boolean
  fullscreen: boolean
  selected: boolean
  font: string
  autoHide: boolean
  keys: boolean
  online: boolean
  onDisplaySelect: (name: ThemeName) => void
  onZoom: (zoom: Zoom) => void
  onCrt: () => void
  onFullscreen: () => void
  onCopyToClipboard: () => void
  onHostChange: () => void
  onFont: (font: string) => void
  onAutoHide: () => void
  onKeys: () => void
  onHelp: (page?: 1 | 2) => void
  onAbout: () => void
  onConnection: () => void
  onEncoding: () => void
  onToggleConnection: () => void
  onSave: () => void
  onFind: () => void
  onClear: () => void
  onScroll: (lines: number) => void
  focus: () => void
  blocked: boolean
}

type Item = {
  name: string
  run: () => void
  key?: string
  checked?: boolean
  divide?: boolean
}
type Group = { label: string; items: Item[]; aria?: string }

export default function Navigation(props: Props) {
  const [column, setColumn] = useState(-1)
  const [shortcuts, setShortcuts] = useState(true)
  const [row, setRow] = useState(0)
  const bar = useRef<HTMLElement>(null)
  const copy = {
    name: props.selected ? '선택 갈무리' : '화면 갈무리',
    key: 'Alt+L',
    run: props.onCopyToClipboard
  }
  const save = { name: '화면 저장', key: 'Alt+G', run: props.onSave }
  const dial = { name: '전화 걸기', key: 'Alt+D', run: props.onHostChange }
  const modem = {
    name: '모뎀 상태',
    key: 'F3',
    run: props.onConnection,
    divide: true
  }
  const groups: Group[] = [
    {
      label: '도스박물관',
      items: [
        { name: '이야기란..', run: props.onAbout },
        { name: '사용설명서', key: 'F1', run: props.onHelp },
        {
          name: '전체 화면',
          key: 'Alt+A',
          run: props.onFullscreen,
          checked: props.fullscreen,
          divide: true
        }
      ]
    },
    {
      label: '서류철',
      items: [
        copy,
        save,
        { name: '송수신 도움말', run: () => props.onHelp(2), divide: true }
      ]
    },
    {
      label: '특수기능',
      items: [
        { name: '챙긴글보기', key: 'F5', run: () => props.onScroll(32) },
        { name: '챙긴글지움', key: 'Alt+E', run: props.onClear, divide: true },
        { name: '현재 화면', run: () => props.onScroll(-Infinity) },
        dial,
        modem,
        copy,
        { name: '글월 찾기', key: 'Alt+F', run: props.onFind },
        save,
        { name: '다음 화면', run: () => props.onScroll(-32) }
      ]
    },
    {
      label: '모뎀',
      items: [
        dial,
        {
          name: props.online ? '전화 끊기' : '다시 걸기',
          key: props.online ? 'Ctrl+F9' : undefined,
          run: props.onToggleConnection
        },
        modem
      ]
    },
    {
      label: '전환',
      aria: '화면 설정',
      items: [
        ...DISPLAYS.map((name) => ({
          name,
          checked: name === props.display,
          run: () => props.onDisplaySelect(name)
        })),
        ...(['fit', '1', '2'] as const).map((value) => ({
          name: value === 'fit' ? '화면에 맞춤' : value + '배',
          divide: value === 'fit',
          checked: props.zoom === value,
          run: () => props.onZoom(value)
        })),
        {
          name: props.fullscreen ? '전체화면 종료' : '전체화면',
          key: 'Alt+A',
          run: props.onFullscreen,
          divide: true
        },
        { name: 'CRT 효과', checked: props.crt, run: props.onCrt }
      ]
    },
    {
      label: '한글',
      items: [
        {
          name: '이야기 굵은체',
          checked: props.font === DEFAULT_FONT,
          run: () => props.onFont(DEFAULT_FONT)
        },
        {
          name: '둥근모꼴',
          checked: props.font === SECONDARY_FONT,
          run: () => props.onFont(SECONDARY_FONT)
        },
        { name: '한글 종류', key: 'F2', run: props.onEncoding, divide: true }
      ]
    },
    {
      label: '자동',
      items: [
        {
          name: '이야기 단축키',
          checked: shortcuts,
          run: () => setShortcuts(!shortcuts)
        },
        {
          name: '차림표 자동 숨김',
          checked: props.autoHide,
          run: props.onAutoHide
        },
        { name: '특수 글쇠 표시', checked: props.keys, run: props.onKeys }
      ]
    }
  ]
  const open = (index: number) => {
    setColumn(index)
    setRow(0)
  }
  const close = () => {
    setColumn(-1)
    props.focus()
  }
  const choose = (item: Item) => {
    close()
    item.run()
  }

  const keydown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.isComposing ||
      event.keyCode === 229 ||
      event.metaKey ||
      event.getModifierState('AltGraph')
    )
      return
    const key =
      event.altKey && event.code.startsWith('Key')
        ? event.code.slice(3)
        : event.key
    const shortcut =
      (event.ctrlKey ? 'Ctrl+' : '') +
      (event.altKey ? 'Alt+' : '') +
      (event.shiftKey ? 'Shift+' : '') +
      key.toUpperCase()
    if (!shortcuts && column < 0 && shortcut !== 'F10') return
    const action = groups
      .flatMap((group) => group.items)
      .find((item) => item.key === shortcut)
    const items = groups[column]?.items
    if (!action && shortcut !== 'F10' && shortcut !== 'Alt+Z' && !items) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat && !key.startsWith('Arrow')) return
    if (action) choose(action)
    else if (shortcut === 'Alt+Z') open(4)
    else if (shortcut === 'F10') column < 0 ? open(0) : close()
    else if (key === 'Escape' || key === 'Tab') close()
    else if (key === 'ArrowLeft')
      open((column + groups.length - 1) % groups.length)
    else if (key === 'ArrowRight') open((column + 1) % groups.length)
    else if (key === 'ArrowUp') setRow((row + items.length - 1) % items.length)
    else if (key === 'ArrowDown') setRow((row + 1) % items.length)
    else if (key === 'Home') setRow(0)
    else if (key === 'End') setRow(items.length - 1)
    else if (key === 'Enter' || key === ' ') choose(items[row])
  })

  useEffect(() => {
    if (props.blocked) {
      setColumn(-1)
      return
    }
    function outside(event: PointerEvent) {
      if (!bar.current?.contains(event.target as Node)) setColumn(-1)
    }
    window.addEventListener('keydown', keydown, true)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', keydown, true)
      window.removeEventListener('pointerdown', outside)
    }
  }, [props.blocked])
  useEffect(() => {
    if (column < 0) return
    const item = bar.current?.querySelector<HTMLButtonElement>(
      '.iyagi-list .chosen'
    )
    item?.focus({ preventScroll: true })
    item?.scrollIntoView?.({ block: 'nearest' })
  }, [column, row])

  return (
    <nav
      className={'iyagi-menu' + (column >= 0 ? ' menu-open' : '')}
      ref={bar}
      aria-label="차림표"
    >
      {groups.map((group, index) => (
        <div
          key={group.label}
          className="menu-group"
          onPointerEnter={(event) => {
            if (
              event.pointerType === 'mouse' &&
              column >= 0 &&
              column !== index
            )
              open(index)
          }}
        >
          <button
            aria-label={group.aria ?? group.label}
            aria-haspopup="menu"
            aria-expanded={column === index}
            className="menu-name"
            title={group.aria ?? group.label}
            onClick={() => (column === index ? close() : open(index))}
          >
            {index === 0 ? (
              <img src="/logo.png" alt="도스박물관" />
            ) : (
              group.label
            )}
          </button>
          {column === index && (
            <div role="menu" aria-label={group.label} className="iyagi-list">
              {group.items.map((item, i) => (
                <div
                  key={item.name}
                  className={item.divide ? 'menu-divide' : ''}
                >
                  <button
                    role={
                      item.checked === undefined
                        ? 'menuitem'
                        : 'menuitemcheckbox'
                    }
                    aria-checked={item.checked}
                    className={i === row ? 'chosen' : ''}
                    tabIndex={i === row ? 0 : -1}
                    onPointerMove={(event) => {
                      if (event.pointerType === 'mouse' && row !== i) setRow(i)
                    }}
                    onClick={() => choose(item)}
                  >
                    <span>{item.name}</span>
                    {item.key && (
                      <kbd>
                        {item.key.replace('Alt+', '@').replace('Ctrl+', '^')}
                      </kbd>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
      <button
        className="nameplate"
        aria-label="사용설명서"
        title="사용설명서 (F1)"
        onClick={() => {
          close()
          props.onHelp()
        }}
      >
        이야기 5,3
      </button>
    </nav>
  )
}
