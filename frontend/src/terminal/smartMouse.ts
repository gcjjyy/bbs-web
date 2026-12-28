import {
  FONT_WIDTH,
  FONT_HEIGHT,
  SMART_MOUSE_BORDER,
  SCREEN_HEIGHT
} from '../constants/terminalConfig'
import { getScrollOffset, getVisibleRow } from './screen'
import { terminalState } from './state'
import type { SmartMousePattern, SmartMouseLink } from '../types/terminal'
import type { RefObject } from 'react'

// Smart mouse patterns for detecting clickable links
const SMART_MOUSE_PATTERNS: SmartMousePattern[] = [
  { pattern: /([0-9]+)\.\s[ㄱ-힣a-z/\s]+/gi, captureOnly: false }, // 99. xx
  { pattern: /\[([0-9]+)\]\s[ㄱ-힣a-z/\s]+/gi, captureOnly: false }, // [99].xx
  { pattern: /\(([a-z]+),/gi, captureOnly: true }, // (x,
  { pattern: /,([a-z]+),/gi, captureOnly: true }, // ,x,
  { pattern: /,([a-z]+)\)/gi, captureOnly: true }, // ,x)
  { pattern: /\(([a-z]+)\)/gi, captureOnly: true }, // (x)
  { pattern: /\[([a-z0-9]+)\]/gi, captureOnly: true }, // [x]
  { pattern: /(https?:\/\/[a-z0-9./?&_=#-]+)/gi, captureOnly: false }, // URL
  {
    pattern: /([0-9]+) +.+ +[0-9-]+ +[0-9]+ + [0-9]+ +.*/gi,
    captureOnly: false
  }, // Article
  { pattern: /([0-9]+) +[0-9.]+ .*/gi, captureOnly: false }, // News (JTBC)
  { pattern: /([0-9]+) +.+ +[0-9-]+ .*/gi, captureOnly: false }, // News (Oh my news, IT news)
  {
    pattern:
      /([0-9]+) +(JTBC|오마이뉴스|전자신문|속보|정치|연예|전체기사|주요기사|사회|오늘의 뉴스|게임)/gi,
    captureOnly: false
  } // News Titles
]

type SmartMouseRef = RefObject<HTMLDivElement | null>
const REBUILD_DEBOUNCE_MS = 50
let rebuildTimer: ReturnType<typeof setTimeout> | null = null

export const hideSmartMouse = (box: SmartMouseRef): void => {
  if (box.current) box.current.style.visibility = 'hidden'
  terminalState.smartMouseCmd = null
}

const invalidateLinks = (box: SmartMouseRef): void => {
  if (rebuildTimer !== null) {
    clearTimeout(rebuildTimer)
    rebuildTimer = null
  }
  hideSmartMouse(box)
  terminalState.smartMouse = []
}

export const scheduleSmartMouseRebuild = (box: SmartMouseRef): void => {
  // Never let a click use an old command while new output is settling.
  invalidateLinks(box)
  if (getScrollOffset()) return
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null
    rebuildSmartMouse(box)
  }, REBUILD_DEBOUNCE_MS)
}

const findLinks = (y: number): SmartMouseLink[] => {
  // Regex indexes are UTF-16 offsets. Build a map to the actual terminal
  // columns so that Korean text and font fallback never skew a hit box.
  const { cells } = getVisibleRow(y)
  let text = ''
  const columns: number[] = []
  for (let x = 0; x < cells.length; x++) {
    const glyph = cells[x].text
    for (let i = 0; i < glyph.length; i++) columns.push(x)
    text += glyph
  }
  columns.push(cells.length)
  text = text.trimEnd()
  if (!text) return []

  const rate = terminalState.rate
  const candidates: SmartMouseLink[] = []
  for (const { pattern, captureOnly } of SMART_MOUSE_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const command = match[1]
      const start = match.index + (captureOnly ? match[0].indexOf(command) : 0)
      const end = start + (captureOnly ? command : match[0].trimEnd()).length
      candidates.push({
        command,
        px: {
          x: columns[start] * FONT_WIDTH * rate,
          y: y * FONT_HEIGHT * rate,
          width: (columns[end] - columns[start]) * FONT_WIDTH * rate,
          height: FONT_HEIGHT * rate
        }
      })
    }
  }

  // Prefer the leftmost matching command in each overlapping group.
  candidates.sort((a, b) => a.px.x - b.px.x)
  let right = 0
  return candidates.filter(({ px }) => {
    if (px.x < right) return false
    right = px.x + px.width
    return true
  })
}

export const rebuildSmartMouse = (box: SmartMouseRef): void => {
  invalidateLinks(box)
  if (getScrollOffset()) return
  for (let y = 0; y < SCREEN_HEIGHT; y++) {
    terminalState.smartMouse.push(...findLinks(y))
  }
}

export const handleMouseMove = (
  clientX: number,
  clientY: number,
  terminalRef: RefObject<HTMLCanvasElement | null>,
  box: SmartMouseRef
): boolean => {
  if (!terminalRef.current || !box.current) return false

  const { left, top } = terminalRef.current.getBoundingClientRect()
  const x = clientX - left
  const y = clientY - top
  const link = terminalState.smartMouse.find(
    ({ px }) =>
      x >= px.x && y >= px.y && x < px.x + px.width && y < px.y + px.height
  )

  if (!link || getScrollOffset()) {
    hideSmartMouse(box)
    return false
  }

  terminalState.smartMouseCmd = link.command
  const { px } = link
  const border = SMART_MOUSE_BORDER
  const style = box.current.style
  style.left = px.x - border + left + window.pageXOffset + 'px'
  style.top = px.y - border + top + window.pageYOffset + 'px'
  style.width = px.width + 2 * border + 'px'
  style.height = px.height + 2 * border + 'px'
  style.visibility = 'visible'
  return true
}

export const handleSmartMouseClick = (
  box: SmartMouseRef,
  enterCommand: (command: string) => void
): void => {
  const { smartMouseCmd } = terminalState
  hideSmartMouse(box)
  if (!smartMouseCmd || getScrollOffset()) return
  if (/^https?:\/\//i.test(smartMouseCmd)) {
    window.open(smartMouseCmd, '_blank', 'noopener,noreferrer')
  } else {
    enterCommand(smartMouseCmd)
  }
}
