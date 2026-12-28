// DOSBox VGA mode has 30 lines of 16 pixels. The last line is the
// status strip. ?rows=33 retains the previous size for legacy hosts.
export const SCREEN_HEIGHT: number =
  new URLSearchParams(window.location.search).get('rows') === '33' ? 33 : 29
export const SCREEN_WIDTH: number = 80
export const FONT_WIDTH: number = 8
export const FONT_HEIGHT: number = 16
export const CANVAS_WIDTH = SCREEN_WIDTH * FONT_WIDTH
export const CANVAS_HEIGHT = SCREEN_HEIGHT * FONT_HEIGHT
export const PAGE_LINES = SCREEN_HEIGHT - 1

// Smart mouse border width
export const SMART_MOUSE_BORDER: number = 2

// Available display themes
export const DISPLAYS = ['VGA', 'ACI', 'HERCULES'] as const

// Default selected font
export const DEFAULT_FONT = 'IyagiGGC'
export const SECONDARY_FONT = 'NeoDunggeunmo'
export const BOX_DRAWING_FONT: string = 'IyagiGGC'
