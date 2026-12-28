import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './App.css'
import cookies from 'browser-cookies'
import copy from 'copy-to-clipboard'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  type KeyboardEvent
} from 'react'
import {
  BOX_DRAWING_FONT,
  DEFAULT_FONT,
  DISPLAYS
} from './constants/terminalConfig'
import Navigation, { type Zoom } from './components/Navigation'
import ScreenSurface, { type Selection } from './components/ScreenSurface'
import TerminalInput from './components/TerminalInput'
import ConnectionBar from './components/ConnectionBar'
import KeyBar from './components/KeyBar'
import {
  DownloadModal,
  UploadModal,
  NotificationModal,
  FileSelectModal,
  HostModal
} from './components/modals'
import {
  terminalState,
  initializeColors,
  resetTerminalState
} from './terminal/state'
import { rebuildSmartMouse } from './terminal/smartMouse'
import {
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
import type { ThemeName } from './themes'
import { getTerminalCanvasFont } from './utils/terminalFont'

function App() {
  const [notification, notify] = useState<{ title: string; text: string }>()
  const [hostDialog, setHostDialog] = useState(false)
  const [config, setConfig] = useState<BBSConfig>()
  const [target, setTarget] = useState<BBSTarget>()
  const [connection, setConnection] = useState<ConnectionState>({
    phase: 'connecting'
  })
  const [selection, select] = useState<Selection | null>(null)
  const [ctrl, setCtrl] = useState(false)
  const [zoom, setZoom] = useState<Zoom>('fit')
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
  const focus = useCallback(
    () => input.current?.focus({ preventScroll: true }),
    []
  )
  const showNotification = useCallback(
    (title: string, text: string) => notify({ title, text }),
    []
  )
  const transfer = useZmodem(showNotification, focus)
  const { state } = transfer

  const scroll = useCallback((lines: number) => {
    select(null)
    scrollTerminal(lines, canvas, box, input)
  }, [])
  const live = () => {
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

  const restoreFocus = () => {
    requestAnimationFrame(() => {
      if (!document.querySelector('.modal.show') && !transfer.isZmodemActive())
        focus()
    })
  }
  const resetInput = () => {
    if (input.current) tracker.reset(input.current)
    setCtrl(false)
    select(null)
    transfer.resetTransfer()
  }

  const connect = (next?: BBSTarget) => {
    setHostDialog(false)
    setTarget(next)
    resetInput()
    resetTerminalState()
    redrawTerminal(canvas, box, input)
    setupNetwork(canvas, box, input, focus, next, {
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
        layer.getContext('2d')?.drawImage(canvas.current, 0, 0)
        layer.animate([{ opacity: 0.24 }, { opacity: 0 }], 140)
      }
    })
  }

  useLayoutEffect(() => {
    terminalState.selectedDisplay = display
    initializeColors(display)
    cookies.set('display', display, { expires: 365 })
    if (canvas.current === terminalState.ctx2d?.canvas)
      redrawTerminal(canvas, box, input)
  }, [display])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetch('/api/bbs-config', { signal })
      .then((res) => (res.ok ? res.json() : undefined))
      .then((data) => {
        if (!signal.aborted) setConfig(data)
      })
      .catch(() => {})
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) {
      showNotification('초기화 오류', 'Canvas Context2D를 생성할 수 없습니다.')
      return () => controller.abort()
    }
    terminalState.ctx2d = ctx
    ctx.font = getTerminalCanvasFont(DEFAULT_FONT)
    ctx.textBaseline = 'top'
    setupTerminalInputOverlay(overlay.current)
    if (document.fonts) {
      Promise.allSettled(
        [DEFAULT_FONT, BOX_DRAWING_FONT].map((name) =>
          document.fonts.load(getTerminalCanvasFont(name))
        )
      ).then(() => {
        if (!signal.aborted) redrawTerminal(canvas, box, input)
      })
    }
    connect()
    const resize = () => {
      moveCommandInputPosition(canvas, input)
      rebuildSmartMouse(box)
    }
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : undefined
    if (canvas.current) observer?.observe(canvas.current)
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

  const copyScreen = () => {
    const text = selection
      ? getSelectedText(selection.start, selection.end)
      : getVisibleText()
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
  const press = (key: string) => {
    focus()
    if (key === 'Control') {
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
    if (
      event.shiftKey &&
      !event.ctrlKey &&
      ['PageUp', 'PageDown'].includes(event.key)
    ) {
      event.preventDefault()
      scroll(event.key === 'PageUp' ? 32 : -32)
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
    <main className={fullscreen ? 'expanded' : ''} data-zoom={zoom}>
      <Navigation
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
      <section className="console-shell" aria-label="터미널">
        <ScreenSurface
          canvas={canvas}
          overlay={overlay}
          ghost={ghost}
          box={box}
          selection={selection}
          select={select}
          focus={focus}
          crt={crt}
          scroll={scroll}
        />
        <ConnectionBar
          state={connection}
          retry={() => connect(target)}
          scroll={(lines) => {
            scroll(lines)
            focus()
          }}
        />
        <KeyBar ctrl={ctrl} press={press} />
      </section>
      <TerminalInput
        commandRef={input}
        disabled={connection.phase !== 'online' || state.isActive}
        onCommandBlur={() => tracker.flushPendingHangul()}
        onCommandInput={(field, composing, type) => {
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
          live()
          tracker.compositionStart()
        }}
        onCompositionEnd={tracker.compositionEnd}
        onKeyDown={onKeyDown}
        onPaste={(text) => {
          live()
          tracker.flushPendingHangul()
          sendTerminalInput(normalizePastedText(text))
        }}
      />
      <footer>
        <span>휠로 이전 화면 보기 · 드래그로 영역 선택</span>
        <a href="mailto:gcjjyy@gmail.com">© 2019 QuickBASIC</a>
      </footer>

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
