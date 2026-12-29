import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  DEFAULT_FONT,
  SECONDARY_FONT,
  DISPLAYS
} from '../constants/terminalConfig'
import type { ThemeName } from '../themes'

export type Zoom = 'fit' | '1' | '2'
interface Props {
  mobile: boolean
  onMenuOpen: () => void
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
  onHelp: (page?: 1 | 2, topic?: number) => void
  onTransferStatus: () => void
  onAbout: () => void
  onConnection: () => void
  onEncoding: () => void
  onToggleConnection: () => void
  onSave: () => void
  onFind: () => void
  onClear: () => void
  onHistory: () => void
  onRefresh: () => void
  onTool: (panel: 'macro' | 'yard' | 'alarm') => void
  onLatinFont: () => void
  underline: boolean
  onCursor: () => void
  shortcuts: boolean
  onShortcuts: () => void
  onColors: () => void
  focus: () => void
  blocked: boolean
}

type Item = {
  name: string
  run: () => void
  key?: string
  hint?: string
  checked?: boolean
  divide?: boolean
}
type Group = { label: string; items: Item[]; aria?: string }

export default function Navigation(props: Props) {
  const [column, setColumn] = useState(-1)
  const previous = useRef(2)
  const positions = useRef([1, 1, 3, 0, 0, 0, 0])
  const [row, selectRow] = useState(0)
  const setRow = (index: number) => {
    positions.current[previous.current] = index
    selectRow(index)
  }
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
    run: props.onConnection
  }
  const groups: Group[] = [
    {
      label: '도스박물관',
      items: [
        { name: '이야기란', run: props.onAbout },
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
        { name: '파일보냄', hint: 'PgUp', run: () => props.onHelp(2, 1) },
        { name: '파일받음', hint: 'PgDn', run: () => props.onHelp(2) },
        { name: '전송상태', run: props.onTransferStatus },
        { ...copy, divide: true },
        save
      ]
    },
    {
      label: '특수기능',
      items: [
        { name: '챙긴글보기', key: 'F5', run: props.onHistory },
        { name: '챙긴글지움', key: 'Alt+E', run: props.onClear, divide: true },
        { name: '이야기마당', key: 'Alt+C', run: () => props.onTool('yard') },
        dial,
        {
          name: '글쇠 정의',
          key: 'Alt+M',
          divide: true,
          run: () => props.onTool('macro')
        },
        { name: '약속 시간', key: 'Alt+Q', run: () => props.onTool('alarm') },
        { name: '글월 찾기', key: 'Alt+F', run: props.onFind },
        save,
        { name: '정리하기', key: 'Ctrl+F8', run: props.onRefresh }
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
        { name: '영문 글꼴', key: 'F7', run: props.onLatinFont },
        {
          name: '한글 글꼴',
          key: 'F8',
          run: () =>
            props.onFont(
              props.font === DEFAULT_FONT ? SECONDARY_FONT : DEFAULT_FONT
            )
        },
        { name: '색깔 바꿈', key: 'Alt+Z', run: props.onColors, divide: true },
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
        { name: '한글 종류', key: 'F2', run: props.onEncoding },
        {
          name: '이야기 굵은체',
          checked: props.font === DEFAULT_FONT,
          run: () => props.onFont(DEFAULT_FONT)
        },
        {
          name: '둥근모꼴',
          checked: props.font === SECONDARY_FONT,
          run: () => props.onFont(SECONDARY_FONT)
        }
      ]
    },
    {
      label: '자동',
      items: [
        {
          name: '커서 모양',
          key: 'Ctrl+F1',
          checked: props.underline,
          run: props.onCursor
        },
        {
          name: '이야기 단축키',
          checked: props.shortcuts,
          run: props.onShortcuts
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
    if (column < 0 && props.mobile) props.onMenuOpen()
    previous.current = index
    setColumn(index)
    setRow(positions.current[index])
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
    if (!props.shortcuts && column < 0 && shortcut !== 'F10') return
    const action = groups
      .flatMap((group) => group.items)
      .find((item) => item.key === shortcut)
    const items = groups[column]?.items
    if (!action && shortcut !== 'F10' && !items) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat && !key.startsWith('Arrow')) return
    if (action) choose(action)
    else if (shortcut === 'F10') column < 0 ? open(previous.current) : close()
    else if (key === 'Escape' || key === 'Tab') close()
    else if (key === 'PageUp') choose(groups[1].items[0])
    else if (key === 'PageDown') choose(groups[1].items[1])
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
      {props.mobile && (
        <div className="mobile-heading">
          <button
            className="brand"
            aria-label="도스박물관"
            onClick={() => (column === 0 ? close() : open(0))}
          >
            <img width="32" height="32" src="/logo.png" alt="" />
            <span>
              이야기 <b>5.3</b>
            </span>
          </button>
          <button
            className="scale"
            aria-label="배율 변경"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setColumn(-1)
              props.onZoom(props.zoom === '2' ? '1' : '2')
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6M6 10h8" />
              {props.zoom !== '2' && <path d="M10 6v8" />}
            </svg>
            {props.zoom === 'fit' ? '맞춤' : props.zoom + '배'}
          </button>
          <button
            aria-label={column < 0 ? '차림표 열기' : '차림표 닫기'}
            aria-expanded={column >= 0}
            onClick={() => (column >= 0 ? close() : open(previous.current))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  column < 0
                    ? 'M2 5h20M2 12h20M2 19h20'
                    : 'M4 4l16 16M20 4 4 20'
                }
              />
            </svg>
          </button>
        </div>
      )}
      <div className="menu-panel">
        {(!props.mobile || column >= 0) &&
          groups.map((group, index) => (
            <div
              key={group.label}
              className="menu-group"
              onPointerMove={(event) => {
                if (
                  event.pointerType === 'mouse' &&
                  column >= 0 &&
                  column !== index
                )
                  open(index)
              }}
            >
              <button
                aria-label={
                  props.mobile && index === 0
                    ? '정보'
                    : (group.aria ?? group.label)
                }
                aria-haspopup="menu"
                aria-expanded={column === index}
                className="menu-name"
                title={group.aria ?? group.label}
                onClick={() => (column === index ? close() : open(index))}
              >
                {props.mobile ? (
                  index === 0 ? (
                    '정보'
                  ) : (
                    group.label
                  )
                ) : index === 0 ? (
                  <img src="/logo.png" alt="도스박물관" />
                ) : group.label.length === 2 ? (
                  <>
                    <span>{group.label[0]}</span>
                    <span>{group.label[1]}</span>
                  </>
                ) : (
                  group.label
                )}
              </button>
              {column === index && (
                <div
                  role="menu"
                  aria-label={group.label}
                  className="iyagi-list"
                >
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
                          if (event.pointerType === 'mouse' && row !== i)
                            setRow(i)
                        }}
                        onClick={() => choose(item)}
                      >
                        <span>{item.name}</span>
                        {(item.key || item.hint) && (
                          <kbd>
                            {item.hint ??
                              item.key
                                ?.replace('Alt+', '@')
                                .replace('Ctrl+', '^')}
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
          {props.mobile ? '도움말' : '(C) 큰 사 람'}
        </button>
      </div>
    </nav>
  )
}
