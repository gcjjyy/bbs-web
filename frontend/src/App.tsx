import 'bootstrap/dist/css/bootstrap.min.css'
import './App.css'
import './components/mobile.css'
import cookies from 'browser-cookies'
import copy from 'copy-to-clipboard'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  type KeyboardEvent
} from 'react'
import {
  CANVAS_HEIGHT,
  PAGE_LINES,
  SECONDARY_FONT,
  DEFAULT_FONT,
  DISPLAYS
} from './constants/terminalConfig'
import Navigation, { type Zoom } from './components/Navigation'
import ScreenSurface, { type Selection } from './components/ScreenSurface'
import TerminalInput from './components/TerminalInput'
import ConnectionBar from './components/ConnectionBar'
import Startup from './components/Startup'
import Help from './components/Help'
import ModemStatus from './components/ModemStatus'
import Tools from './components/Tools'
import Colors from './components/Colors'
import KeyBar from './components/KeyBar'
import {
  DownloadModal,
  UploadModal,
  NotificationModal,
  FileSelectModal,
  FindModal,
  SaveModal,
  HostModal
} from './components/modals'
import {
  terminalState,
  initializeColors,
  resetTerminalState
} from './terminal/state'
import { resizeTerminalLayers } from './terminal/resolution'
import { rebuildSmartMouse } from './terminal/smartMouse'
import {
  clearScrollback,
  findScreenText,
  normalizeSelection,
  publishScreen,
  getVisibleText,
  getSelectedText,
  getScrollOffset
} from './terminal/screen'
import {
  getBackspaceInputSequence,
  moveCommandInputPosition,
  redrawTerminal,
  scrollTerminal
} from './terminal/emulation'
import {
  setupNetwork,
  disconnectSocket,
  sendTerminalInput,
  setDataInterceptor,
  type BBSConfig,
  type BBSTarget,
  type ConnectionState
} from './terminal/network'
import { getTerminalKeySequence, normalizePastedText } from './terminal/input'
import {
  setTerminalComposition,
  setupTerminalInputOverlay
} from './terminal/inputOverlay'
import { createTextInputTracker } from './terminal/textInput'
import useZmodem from './hooks/useZmodem'
import THEMES, { type ThemeName } from './themes'
import { getTerminalCanvasFont } from './utils/terminalFont'

function App() {
  const [notification, notify] = useState<{ title: string; text: string }>()
  const [intro, setIntro] = useState<'boot' | 'about' | null>('boot')
  const [saving, setSaving] = useState(false)
  const [modem, setModem] = useState(false)
  const [tool, setTool] = useState<'alarm' | 'macro' | 'yard' | null>(null)
  const [colors, setColors] = useState(false)
  const [palette, setPalette] = useState<[number, number]>([15, 1])
  const [history, setHistory] = useState(false)
  const [underline, setUnderline] = useState(false)
  const [shortcuts, setShortcuts] = useState(true)
  const [latinFont, setLatinFont] = useState(() =>
    cookies.get('latinFont') === SECONDARY_FONT ? SECONDARY_FONT : DEFAULT_FONT
  )
  const [finding, setFinding] = useState(false)
  const [help, setHelp] = useState<{ page: 1 | 2; topic?: number }>()
  const [font, setFont] = useState(() =>
    cookies.get('font') === SECONDARY_FONT ? SECONDARY_FONT : DEFAULT_FONT
  )
  const [hangul, setHangul] = useState(false)
  const [autoHide, setAutoHide] = useState(
    () => cookies.get('autoHide') !== 'off'
  )
  const [keyMedia] = useState(() =>
    window.matchMedia?.('(pointer: coarse), (max-width: 600px)')
  )
  const [mobile, setMobile] = useState(keyMedia?.matches ?? false)
  const [keyboard, setKeyboard] = useState(false)
  const [keys, setKeys] = useState(keyMedia?.matches ?? true)
  useEffect(() => {
    const sync = () => {
      setMobile(keyMedia.matches)
      setKeys(keyMedia.matches)
    }
    keyMedia?.addEventListener('change', sync)
    return () => keyMedia?.removeEventListener('change', sync)
  }, [keyMedia])
  const [hostDialog, setHostDialog] = useState(false)
  const [config, setConfig] = useState<BBSConfig>()
  const [target, setTarget] = useState<BBSTarget>()
  const [connection, setConnection] = useState<ConnectionState>({
    phase: 'connecting'
  })
  const [selection, select] = useState<Selection | null>(null)
  const [ctrl, setCtrl] = useState(false)
  const [zoom, setZoom] = useState<Zoom>(() => {
    const value = cookies.get('zoom')
    return value === 'fit' || value === '2' ? value : '1'
  })
  const [crt, setCrt] = useState(() => cookies.get('crt') === 'on')
  const [fullscreen, setFullscreen] = useState(false)
  const [display, setDisplay] = useState<ThemeName>(
    () => DISPLAYS.find((d) => d === cookies.get('display')) ?? 'VGA'
  )

  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const ghost = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const focus = useCallback(() => {
    // A socket callback cannot open the soft keyboard. Focusing a read-only
    // field now can also prevent the next tap from opening it on iOS.
    if (!window.matchMedia?.('(pointer: coarse)').matches)
      input.current?.focus({ preventScroll: true })
  }, [])
  const showNotification = useCallback(
    (title: string, text: string) => notify({ title, text }),
    []
  )
  const transfer = useZmodem(showNotification, focus)
  const { state } = transfer

  const destination = target ?? config
  const address = destination ? `${destination.addr}:${destination.port}` : ''
  const online = connection.phase === 'online'
  const modalOpen = !!(
    notification ||
    hostDialog ||
    saving ||
    colors ||
    modem ||
    tool ||
    finding ||
    help ||
    state.rzDiag ||
    state.szDiag ||
    state.szFileSelectDiag ||
    state.isActive
  )

  useEffect(() => {
    if (!intro) return
    if (modalOpen) {
      setIntro(null)
      return
    }
    const dismiss = (event: globalThis.KeyboardEvent) => {
      if (
        intro === 'about' ||
        (online && ['Enter', 'Escape', ' '].includes(event.key))
      ) {
        event.preventDefault()
        event.stopImmediatePropagation()
        focus()
      }
      setIntro(null)
    }
    window.addEventListener('keydown', dismiss, true)
    return () => {
      window.removeEventListener('keydown', dismiss, true)
    }
  }, [intro, modalOpen, focus, online])

  const scroll = useCallback((lines: number) => {
    select(null)
    scrollTerminal(lines, canvas, box, input)
  }, [])
  const live = () => {
    setHistory(false)
    if (getScrollOffset()) scroll(-Infinity)
    else select(null)
  }
  const [tracker] = useState(() =>
    createTextInputTracker((text) => {
      live()
      sendTerminalInput(text)
    }, setTerminalComposition)
  )

  useEffect(() => {
    setDataInterceptor(transfer.processIncomingData)
    return () => setDataInterceptor(null)
  }, [transfer.processIncomingData])

  const openKeyboard = () => {
    const field = input.current
    if (!field || modalOpen || intro === 'about') return
    if (intro === 'boot') setIntro(null)
    if (mobile && field.readOnly) return
    // Android's Back button can hide the keyboard without blurring the input.
    if (
      mobile &&
      !keyboard &&
      document.activeElement === field &&
      !tracker.isComposing()
    )
      field.blur()
    field.focus({ preventScroll: true })
    moveCommandInputPosition(canvas, input)
  }

  const restoreFocus = () => {
    requestAnimationFrame(() => {
      if (!document.querySelector('.modal') && !transfer.isZmodemActive())
        focus()
    })
  }
  const resetInput = () => {
    if (input.current) tracker.reset(input.current)
    setCtrl(false)
    select(null)
    setHistory(false)
    transfer.resetTransfer()
  }

  const connect = (next?: BBSTarget) => {
    setHostDialog(false)
    setTarget(next)
    resetInput()
    resetTerminalState()
    redrawTerminal(canvas, box, input)
    setupNetwork(
      canvas,
      box,
      input,
      () => {
        if (!document.querySelector('.modal, .menu-open')) focus()
      },
      next,
      {
        onReset: resetInput,
        isTransferring: transfer.isZmodemActive,
        onState: (value) => {
          setConnection(value)
          if (value.phase === 'online') setTarget(value.target)
        },
        beforeWrite: () => {
          // Briefly blend the previous frame into the new one in CRT mode.
          const layer = ghost.current
          if (
            !layer ||
            !canvas.current ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
          )
            return
          if (layer.getAnimations().length) return
          if (layer.width !== canvas.current.width) {
            layer.width = canvas.current.width
            layer.height = canvas.current.height
          }
          layer.getContext('2d')?.drawImage(canvas.current, 0, 0)
          layer.animate([{ opacity: 0.24 }, { opacity: 0 }], 140)
        }
      }
    )
  }

  useLayoutEffect(() => {
    terminalState.underlineCursor = underline
    terminalState.latinFont = latinFont
    cookies.set('latinFont', latinFont, { expires: 365 })
    terminalState.selectedFont = font
    cookies.set('font', font, { expires: 365 })
    if (terminalState.ctx2d)
      terminalState.ctx2d.font = getTerminalCanvasFont(font)
    terminalState.selectedDisplay = display
    initializeColors(display)
    terminalState.COLOR[15] = THEMES[display][palette[0]]
    terminalState.COLOR[1] = THEMES[display][palette[1]]
    cookies.set('display', display, { expires: 365 })
    if (canvas.current === terminalState.ctx2d?.canvas)
      redrawTerminal(canvas, box, input)
  }, [display, font, latinFont, underline, palette])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch('/api/bbs-config', { signal })
      .then((res) => (res.ok ? res.json() : undefined))
      .then((data) => {
        if (!signal.aborted) setConfig(data)
      })
      .catch(() => {})
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!surface || !ctx) {
      showNotification('초기화 오류', 'Canvas Context2D를 생성할 수 없습니다.')
      return () => controller.abort()
    }
    terminalState.ctx2d = ctx
    ctx.font = getTerminalCanvasFont(font)
    ctx.textBaseline = 'top'
    setupTerminalInputOverlay(overlay.current)
    if (document.fonts) {
      Promise.allSettled(
        [DEFAULT_FONT, SECONDARY_FONT].map((name) =>
          document.fonts.load(getTerminalCanvasFont(name))
        )
      ).then(() => {
        if (!signal.aborted) redrawTerminal(canvas, box, input)
      })
    }
    const root = document.documentElement
    const main = surface.closest('main')
    const viewport = surface.closest('.viewport')
    const measureFrame = () => {
      if (!main) return
      const { top, left, width } = main.getBoundingClientRect()
      root.style.setProperty('--frame-left', left + 'px')
      root.style.setProperty('--frame-top', top + 'px')
      root.style.setProperty('--ui-unit', width / 640 + 'px')
    }
    const resize = () => {
      measureFrame()
      if (viewport)
        viewport.classList.toggle(
          'pan-vertical',
          viewport.scrollHeight > viewport.clientHeight
        )
      if (
        overlay.current &&
        resizeTerminalLayers(
          surface,
          overlay.current,
          terminalState.selectedFont
        )
      ) {
        redrawTerminal(canvas, box, input)
      } else {
        moveCommandInputPosition(canvas, input)
        rebuildSmartMouse(box)
      }
    }
    resize()
    connect()
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : undefined
    observer?.observe(surface)
    if (viewport) observer?.observe(viewport)
    const shell = surface.closest('.console-shell')
    if (shell) observer?.observe(shell)
    viewport?.addEventListener(
      'scroll',
      () => {
        moveCommandInputPosition(canvas, input, false)
      },
      { signal }
    )
    // Some mobile browsers shrink only the visual viewport for the keyboard.
    const visible = window.visualViewport
    const fitKeyboard = () => {
      if (!visible || visible.scale !== 1) return
      root.style.setProperty(
        '--visible-height',
        Math.floor(visible.height) + 'px'
      )
      root.style.setProperty(
        '--visible-top',
        Math.floor(visible.offsetTop) + 'px'
      )
      setKeyboard(window.innerHeight - visible.height > 100)
      measureFrame()
      moveCommandInputPosition(canvas, input)
    }
    fitKeyboard()
    visible?.addEventListener('resize', fitKeyboard, { signal })
    visible?.addEventListener('scroll', fitKeyboard, { signal })
    window.addEventListener('resize', resize, { signal })
    window.addEventListener('beforeunload', disconnectSocket, { signal })
    document.addEventListener(
      'fullscreenchange',
      () => {
        setFullscreen(!!document.fullscreenElement)
        focus()
      },
      { signal }
    )
    file.current?.addEventListener('cancel', () => transfer.cancelTransfer(), {
      signal
    })
    return () => {
      controller.abort()
      observer?.disconnect()
      for (const prop of ['--ui-unit', '--frame-top', '--frame-left'])
        root.style.removeProperty(prop)
      root.style.removeProperty('--visible-height')
      root.style.removeProperty('--visible-top')
      setupTerminalInputOverlay(null)
      disconnectSocket()
      terminalState.ctx2d = null
    }
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen()
      else setFullscreen((value) => !value)
    } catch {
      setFullscreen((value) => !value)
    }
    focus()
  }

  const screenText = () =>
    selection
      ? getSelectedText(selection.start, selection.end)
      : getVisibleText()

  const saveScreen = (filename: string) => {
    setSaving(false)
    restoreFocus()
    const link = document.createElement('a')
    const file = new Blob([screenText()], { type: 'text/plain;charset=utf-8' })
    link.href = URL.createObjectURL(file)
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  const copyScreen = () => {
    const text = screenText()
    showNotification(
      '갈무리',
      copy(text)
        ? selection
          ? '선택 영역을 복사했습니다.'
          : '현재 화면을 복사했습니다.'
        : '클립보드에 복사할 수 없습니다.'
    )
  }

  const sendKey = (key: string, sequence: string) => {
    live()
    tracker.flushPendingHangul()
    if (key === 'Enter' && input.current) tracker.reset(input.current)
    sendTerminalInput(
      key === 'Backspace' ? getBackspaceInputSequence() : sequence
    )
    setCtrl(false)
  }

  // Soft keyboards can send an edit without a usable keydown. In particular,
  // deleting from an empty IME bridge produces no subsequent input event.
  const beforeEdit = useEffectEvent((event: InputEvent) => {
    const field = input.current
    if (
      !field ||
      field.readOnly ||
      !event.cancelable ||
      event.isComposing ||
      tracker.isComposing()
    )
      return
    if (event.inputType === 'insertLineBreak') {
      event.preventDefault()
      sendKey('Enter', '\r')
    } else if (event.inputType === 'deleteContentBackward' && !field.value) {
      event.preventDefault()
      sendKey('Backspace', '\b')
    }
  })
  useEffect(() => {
    const field = input.current
    if (!mobile || !field) return
    field.addEventListener('beforeinput', beforeEdit)
    return () => field.removeEventListener('beforeinput', beforeEdit)
  }, [mobile])

  const historyKey = (key: string) => {
    switch (key) {
      case 'Escape':
        return live()
      case 'ArrowUp':
        return scroll(1)
      case 'ArrowDown':
        return scroll(-1)
      case 'PageUp':
        return scroll(PAGE_LINES)
      case 'PageDown':
        return scroll(-PAGE_LINES)
      case 'Home':
        return scroll(Infinity)
      case 'End':
        return scroll(-Infinity)
      case 's':
      case 'S':
        return setSaving(true)
    }
  }
  const press = (key: string) => {
    focus()
    if (history) return historyKey(key)
    if (key === 'Control') {
      if (!ctrl && mobile) openKeyboard()
      setCtrl((value) => !value)
      return
    }
    const seq = getTerminalKeySequence(
      {
        key,
        code: '',
        ctrlKey: ctrl,
        altKey: false,
        shiftKey: false,
        metaKey: false,
        isComposing: false,
        altGraphKey: false
      },
      terminalState.applicationCursorKeys
    )
    if (seq !== null) sendKey(key, seq)
    else setCtrl(false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (history) {
      event.preventDefault()
      return historyKey(event.key)
    }
    if (
      event.shiftKey &&
      !event.ctrlKey &&
      ['PageUp', 'PageDown'].includes(event.key)
    ) {
      event.preventDefault()
      scroll(event.key === 'PageUp' ? PAGE_LINES : -PAGE_LINES)
      return
    }
    if (
      selection &&
      event.key.toLowerCase() === 'c' &&
      (event.metaKey || (event.ctrlKey && event.shiftKey))
    ) {
      event.preventDefault()
      copyScreen()
      return
    }
    const sequence = getTerminalKeySequence(
      {
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey || ctrl,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
        isComposing:
          tracker.isComposing() ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229,
        altGraphKey: event.getModifierState('AltGraph')
      },
      terminalState.applicationCursorKeys
    )
    if (
      sequence === null ||
      (event.key === 'Backspace' && tracker.hasPendingHangul())
    )
      return
    event.preventDefault()
    sendKey(event.key, sequence)
  }

  return (
    <main
      style={{ '--raster-height': CANVAS_HEIGHT } as React.CSSProperties}
      data-zoom={zoom}
      data-auto-hide={autoHide}
      data-keys={keys}
      data-mobile={mobile}
    >
      <section
        className="console-shell"
        aria-label="터미널"
        onClick={(event) => {
          if (mobile && event.target === event.currentTarget) openKeyboard()
        }}
      >
        <div className="communication-screen">
          <Navigation
            blocked={modalOpen || intro === 'about'}
            mobile={mobile}
            onMenuOpen={() => setIntro(null)}
            focus={focus}
            keys={keys}
            autoHide={autoHide}
            font={font}
            online={online}
            onKeys={() => setKeys(!keys)}
            onAutoHide={() => {
              cookies.set('autoHide', autoHide ? 'off' : 'on', { expires: 365 })
              setAutoHide(!autoHide)
            }}
            onFont={setFont}
            onHelp={(page = 1, topic) => setHelp({ page, topic })}
            onTransferStatus={() =>
              showNotification(
                '전송상태',
                online
                  ? 'ZMODEM 대기 중\nBBS에서 파일 송수신을 시작하세요.'
                  : 'BBS에 먼저 접속하세요.'
              )
            }
            onAbout={() => setIntro('about')}
            onConnection={() => setModem(true)}
            onTool={(value) => {
              if (value === 'yard' && !online) {
                showNotification('이야기마당', 'BBS에 먼저 접속하세요.')
              } else setTool(value)
            }}
            onColors={() => setColors(true)}
            onLatinFont={() =>
              setLatinFont(
                latinFont === DEFAULT_FONT ? SECONDARY_FONT : DEFAULT_FONT
              )
            }
            shortcuts={shortcuts}
            onShortcuts={() => setShortcuts(!shortcuts)}
            underline={underline}
            onCursor={() => setUnderline(!underline)}
            onRefresh={() => {
              live()
              redrawTerminal(canvas, box, input)
            }}
            onEncoding={() =>
              showNotification(
                '한글 종류',
                'KS5601 완성형 (CP949)\n한글 전환은 기기의 한/영 글쇠를 쓰세요.'
              )
            }
            onToggleConnection={() => {
              if (!online) return connect(target)
              disconnectSocket()
              resetInput()
              setConnection({ phase: 'offline' })
            }}
            onHistory={() => {
              if (history) live()
              else setHistory(true)
            }}
            onSave={() => setSaving(true)}
            onFind={() => setFinding(true)}
            onClear={() => {
              live()
              clearScrollback()
              publishScreen()
            }}
            display={display}
            zoom={zoom}
            crt={crt}
            fullscreen={fullscreen}
            selected={!!selection}
            onDisplaySelect={(value) => {
              setDisplay(value)
              focus()
            }}
            onZoom={(value) => {
              cookies.set('zoom', value, { expires: 365 })
              setZoom(value)
              focus()
            }}
            onCrt={() => {
              cookies.set('crt', crt ? 'off' : 'on', { expires: 365 })
              setCrt(!crt)
              focus()
            }}
            onFullscreen={toggleFullscreen}
            onCopyToClipboard={copyScreen}
            onHostChange={() => setHostDialog(true)}
          />
          <div className="screen-frame">
            <ScreenSurface
              canvas={canvas}
              overlay={overlay}
              ghost={ghost}
              box={box}
              selection={selection}
              select={select}
              focus={openKeyboard}
              crt={crt}
              scroll={scroll}
            />
            {intro && !modalOpen && (
              <Startup
                key={intro}
                crt={crt}
                about={intro === 'about'}
                onClose={(manual) => {
                  if (manual && intro === 'boot') return openKeyboard()
                  setIntro(null)
                  if (manual) focus()
                }}
              />
            )}
          </div>
        </div>
        <ConnectionBar
          mobile={mobile}
          keyboard={keyboard}
          onKeyboard={() => {
            if (keyboard && document.activeElement === input.current)
              input.current?.blur()
            else openKeyboard()
          }}
          onHistory={() => {
            setIntro(null)
            setHistory(true)
          }}
          state={connection}
          history={history}
          startup={intro === 'boot'}
          onSave={() => setSaving(true)}
          onScroll={(lines) => {
            scroll(lines)
            focus()
          }}
          address={address}
          hangul={hangul}
          retry={() => connect(target)}
          onHostChange={() => setHostDialog(true)}
          onHelp={() => setHelp({ page: 1 })}
          onCopy={copyScreen}
          onLive={() => {
            live()
            focus()
          }}
        />
        {keys && <KeyBar ctrl={ctrl} press={press} />}
      </section>
      <TerminalInput
        commandRef={input}
        disabled={!online || state.isActive || intro === 'about' || history}
        onCommandBlur={() => tracker.flushPendingHangul()}
        onCommandInput={(field, composing, type) => {
          if (history) {
            tracker.reset(field)
            return
          }
          if (field.value) setHangul(/[ㄱ-ㅎㅏ-ㅣ가-힣]$/.test(field.value))
          if (
            ctrl &&
            !composing &&
            !tracker.isComposing() &&
            /[a-z]$/i.test(field.value)
          ) {
            const key = field.value.slice(-1)
            tracker.reset(field)
            press(key)
            return
          }
          tracker.input(field, composing, type)
        }}
        onCompositionStart={() => {
          setHangul(true)
          live()
          tracker.compositionStart()
        }}
        onCompositionEnd={tracker.compositionEnd}
        onKeyDown={onKeyDown}
        onPaste={(text) => {
          if (history) return
          live()
          tracker.flushPendingHangul()
          sendTerminalInput(normalizePastedText(text))
        }}
      />
      <Tools
        panel={tool}
        blocked={!shortcuts || !online || modalOpen || !!intro || history}
        onClose={() => {
          setTool(null)
          restoreFocus()
        }}
      />
      <ModemStatus
        show={modem}
        address={address}
        state={connection}
        onClose={() => {
          setModem(false)
          restoreFocus()
        }}
      />
      {colors && (
        <Colors
          palette={palette}
          theme={display}
          onChange={setPalette}
          onClose={() => {
            setColors(false)
            restoreFocus()
          }}
        />
      )}
      <SaveModal
        show={saving}
        onSave={saveScreen}
        onClose={() => {
          setSaving(false)
          restoreFocus()
        }}
      />
      <FindModal
        show={finding}
        onHide={() => setFinding(false)}
        onExited={restoreFocus}
        onFind={(query) => {
          const match = findScreenText(query, selection?.end)
          if (!match) return false
          if (match.scroll) scroll(match.scroll)
          select(normalizeSelection(match.start, match.end))
          return true
        }}
      />
      <Help
        show={!!help}
        initialPage={help?.page}
        initialTopic={help?.topic}
        onHide={() => setHelp(undefined)}
        onExited={restoreFocus}
      />
      <DownloadModal
        onExited={restoreFocus}
        show={state.rzDiag}
        diagText={state.rzDiagText}
        progress={state.rzProgress}
        progressNow={state.rzProgressNow}
        progressLabel={state.rzProgressLabel}
        finished={state.rzFinished}
        onClose={transfer.closeDownloadDialog}
        onCancel={transfer.cancelTransfer}
        onDownload={transfer.downloadFile}
      />
      <UploadModal
        onExited={restoreFocus}
        show={state.szDiag}
        diagText={state.szDiagText}
        progress={state.szProgress}
        progressNow={state.szProgressNow}
        progressLabel={state.szProgressLabel}
        finished={state.szFinished}
        onClose={transfer.closeUploadDialog}
        onCancel={transfer.cancelTransfer}
      />
      <NotificationModal
        onExited={restoreFocus}
        show={!!notification}
        title={notification?.title ?? ''}
        text={notification?.text ?? ''}
        onClose={() => {
          notify(undefined)
          focus()
        }}
      />
      <input
        type="file"
        name="fileToUpload"
        ref={file}
        hidden
        onChange={(e) => {
          if (e.target.files?.length)
            void transfer.startUpload(Array.from(e.target.files))
          else transfer.cancelTransfer()
        }}
      />
      <FileSelectModal
        onExited={restoreFocus}
        show={state.szFileSelectDiag}
        onSelect={() => {
          if (!file.current) return
          transfer.closeFileSelectDialog()
          file.current.value = ''
          file.current.click()
        }}
        onCancel={transfer.cancelTransfer}
      />
      <HostModal
        onExited={restoreFocus}
        show={hostDialog}
        target={target ?? config}
        allowedTargets={config?.allowedTargets}
        onConnect={connect}
        onCancel={() => {
          setHostDialog(false)
          focus()
        }}
      />
    </main>
  )
}
export default App
