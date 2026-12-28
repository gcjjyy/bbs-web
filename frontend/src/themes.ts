// Theme color palettes (16 colors each)
export type ThemeName = 'VGA' | 'ACI' | 'HERCULES'
export type ThemeColors = readonly string[]
export type ThemeMap = Record<ThemeName, ThemeColors>

const THEMES: ThemeMap = {
  VGA: [
    '#000000', // Black
    '#0000a8', // Blue
    '#00a800', // Green
    '#00a8a8', // Cyan
    '#a80000', // Red
    '#a800a8', // Magenta
    '#a85400', // Brown
    '#a8a8a8', // Light gray
    '#545454', // Gray
    '#5454fc', // Light blue
    '#54fc54', // Light green
    '#54fcfc', // Light cyan
    '#fc5454', // Light red
    '#fc54fc', // Light magenta
    '#fcfc54', // Yellow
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
