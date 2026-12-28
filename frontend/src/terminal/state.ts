import { DEFAULT_FONT, SCREEN_HEIGHT } from '../constants/terminalConfig'
import THEMES, { ThemeName } from '../themes'
import type { TerminalState } from '../types/terminal'
import { resetScreen } from './screen'

const initialSession = () => ({
  escape: null,
  cursor: { x: 0, y: 0 },
  cursorStore: { x: 0, y: 0 },
  attr: { textColor: 15, backgroundColor: 1, reversed: false },
  smartMouse: [],
  smartMouseCmd: null,
  applicationCursorKeys: false,
  cursorVisible: true,
  autoWrapMode: true,
  wrapPending: false,
  windowTop: 0,
  windowBottom: SCREEN_HEIGHT - 1
})

// Connection and display settings survive a reset of the BBS session.
export const terminalState: TerminalState = {
  io: null,
  ctx2d: null,
  rate: 1.0,
  rateY: 1,
  selectedDisplay: 'VGA',
  selectedFont: DEFAULT_FONT,
  latinFont: DEFAULT_FONT,
  underlineCursor: false,
  COLOR: [],
  ...initialSession()
}

export const initializeColors = (display: ThemeName = 'VGA'): void => {
  for (let i = 0; i < 16; i++) {
    terminalState.COLOR[i] = THEMES[display][i]
  }
}

export const resetTerminalState = (): void => {
  Object.assign(terminalState, initialSession())
  resetScreen()
}
