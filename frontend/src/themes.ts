// Theme color palettes (16 colors each)
export type ThemeName = 'VGA' | 'ACI' | 'HERCULES'
export type ThemeColors = readonly string[]
export type ThemeMap = Record<ThemeName, ThemeColors>

const THEMES: ThemeMap = {
  VGA: [
    '#000000', // Black
    '#0000aa', // Blue
    '#00aa00', // Green
    '#00aaaa', // Cyan
    '#aa0000', // Red
    '#aa00aa', // Magenta
    '#aa5500', // Brown
    '#aaaaaa', // Light gray
    '#555555', // Gray
    '#5555ff', // Light blue
    '#55ff55', // Light green
    '#55ffff', // Light cyan
    '#ff5555', // Light red
    '#ff55ff', // Light magenta
    '#ffff55', // Yellow
    '#ffffff' // White
  ],
  ACI: [
    '#363636',
    '#0d1926',
    '#83ff08',
    '#ff8308',
    '#0883ff',
    '#8308ff',
    '#08ff83',
    '#b6b6b6',
    '#424242',
    '#ff1e8e',
    '#8eff1e',
    '#ff8e1e',
    '#1e8eff',
    '#8e1eff',
    '#1eff8e',
    '#e4f4ff'
  ],
  HERCULES: [
    '#000000',
    '#000000',
    '#a8a8a8',
    '#a8a8a8',
    '#a8a8a8',
    '#a8a8a8',
    '#a8a8a8',
    '#a0a0a0',
    '#a0a0a0',
    '#a8a8a8',
    '#a0a0a0',
    '#a0a0a0',
    '#a0a0a0',
    '#a0a0a0',
    '#ffffff',
    '#ffffff'
  ]
}

export default THEMES
