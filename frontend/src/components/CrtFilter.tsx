import { useMemo } from 'react'

// Displace the outer rows and columns slightly towards the center. The small
// lookup texture scales with the screen and has no per-frame CPU cost.
function makeCurveMap(): string {
  const map = document.createElement('canvas')
  map.width = map.height = 65
  const context = map.getContext('2d')
  if (!context?.createImageData) return ''
  const pixels = context.createImageData(65, 65)
  for (let i = 0; i < 65 * 65; i++) {
    const x = ((i % 65) - 32) / 32
    const y = (Math.floor(i / 65) - 32) / 32
    pixels.data[4 * i] = 127.5 + 127.5 * x * y * y
    pixels.data[4 * i + 1] = 127.5 + 127.5 * y * x * x
    pixels.data[4 * i + 3] = 255
  }
  context.putImageData(pixels, 0, 0)
  return map.toDataURL()
}

export default function CrtFilter() {
  const map = useMemo(makeCurveMap, [])
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: 'absolute' }}
    >
      <filter
        id="crt-curve"
        x="0"
        y="0"
        width="100%"
        height="100%"
        colorInterpolationFilters="sRGB"
      >
        <feImage
          href={map || undefined}
          preserveAspectRatio="none"
          result="curve"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="curve"
          scale="5"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  )
}
