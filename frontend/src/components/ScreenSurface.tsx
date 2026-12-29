import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  SCREEN_WIDTH,
  SCREEN_HEIGHT
} from '../constants/terminalConfig'
import {
  getCellAtPoint,
  getScrollOffset,
  getScrollbackLength,
  normalizeSelection,
  type CellPoint
} from '../terminal/screen'
import {
  handleMouseMove,
  handleSmartMouseClick,
  hideSmartMouse
} from '../terminal/smartMouse'
import CrtFilter from './CrtFilter'
import { enterCommand } from '../terminal/network'

export type Selection = { start: CellPoint; end: CellPoint }
interface ScreenProps {
  canvas: RefObject<HTMLCanvasElement | null>
  overlay: RefObject<HTMLCanvasElement | null>
  ghost: RefObject<HTMLCanvasElement | null>
  box: RefObject<HTMLDivElement | null>
  selection: Selection | null
  select: (selection: Selection | null) => void
  scroll: (lines: number) => void
  focus: () => void
  crt: boolean
}

function highlight({ start, end }: Selection) {
  const lines = []
  for (let y = start.y; y <= end.y; y++) {
    const x = y === start.y ? start.x : 0
    const right = y === end.y ? end.x + 1 : SCREEN_WIDTH
    lines.push(
      <div
        key={y}
        className="cell-selection"
        style={{
          left: (x * 100) / SCREEN_WIDTH + '%',
          top: (y * 100) / SCREEN_HEIGHT + '%',
          width: ((right - x) * 100) / SCREEN_WIDTH + '%',
          height: 100 / SCREEN_HEIGHT + '%'
        }}
      />
    )
  }
  return lines
}

export default function ScreenSurface({
  canvas,
  overlay,
  ghost,
  box,
  selection,
  select,
  scroll,
  focus,
  crt
}: ScreenProps) {
  const drag = useRef<{ point: CellPoint; x: number; y: number } | null>(null)
  const moved = useRef(false)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const viewport = el.closest('.viewport')
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.deltaY) return
      const up = event.deltaY < 0
      if (
        viewport &&
        (up
          ? viewport.scrollTop > 0
          : viewport.scrollTop + viewport.clientHeight <
            viewport.scrollHeight - 1)
      )
        return
      if (up ? getScrollOffset() >= getScrollbackLength() : !getScrollOffset())
        return
      event.preventDefault()
      scroll(up ? 3 : -3)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [canvas, scroll])

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || e.button !== 0) return
    if (e.pointerType === 'mouse') e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    hideSmartMouse(box)
    select(null)
    moved.current = false
    drag.current = {
      point: getCellAtPoint(e.currentTarget, e.clientX, e.clientY),
      x: e.clientX,
      y: e.clientY
    }
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary) return
    const active = drag.current
    if (!active) {
      if (e.pointerType === 'mouse')
        handleMouseMove(e.clientX, e.clientY, canvas, box)
      return
    }
    if (e.pointerType === 'touch') {
      const delta = e.clientY - active.y
      if (Math.hypot(e.clientX - active.x, delta) > 8) moved.current = true
      if (e.currentTarget.closest('.pan-vertical')) return
      const lines = Math.trunc(delta / 12)
      if (lines) {
        active.y += lines * 12
        scroll(lines)
      }
      return
    }
    const point = getCellAtPoint(e.currentTarget, e.clientX, e.clientY)
    if (point.x !== active.point.x || point.y !== active.point.y)
      moved.current = true
    if (moved.current) select(normalizeSelection(active.point, point))
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || !drag.current) return
    if (!moved.current && handleMouseMove(e.clientX, e.clientY, canvas, box))
      handleSmartMouseClick(box, enterCommand)
    if (moved.current && e.pointerType !== 'touch') focus()
    drag.current = null
  }
  return (
    <>
      {crt && <CrtFilter />}
      <div className="viewport" onScroll={() => hideSmartMouse(box)}>
        <div className={'terminal-canvas-stack' + (crt ? ' crt' : '')}>
          <canvas
            ref={canvas}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="terminal-canvas"
            aria-label="BBS 터미널 화면"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              moved.current = true
              drag.current = null
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              // Touch generates a compatibility mousedown after pointerup.
              // Focus in the trusted click so the browser keeps the keyboard.
              if (!moved.current) focus()
            }}
            onLostPointerCapture={() => {
              drag.current = null
            }}
            onPointerLeave={() => hideSmartMouse(box)}
          />
          {crt && (
            <canvas
              ref={ghost}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="ghost"
              aria-hidden="true"
            />
          )}
          <canvas
            ref={overlay}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="terminal-input-overlay"
            aria-hidden="true"
          />
          {selection && highlight(selection)}
          <div ref={box} className="smart-mouse-box" />
        </div>
      </div>
    </>
  )
}
