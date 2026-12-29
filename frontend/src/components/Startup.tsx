import { useEffect, useEffectEvent, useState } from 'react'
import THEMES from '../themes'
import StartupIcons from './StartupIcons'
import './startup.css'

interface StartupProps {
  address: string
  online: boolean
  about: boolean
  onClose: (manual: boolean) => void
}

// DOSBox measurements, in 55 ms BIOS timer ticks from the text-mode logo.
const TICK_MS = 55
const OFFICE = 10
const DESKTOP = 12
const LAPTOP = 26
const DIAL = 43
const RESPONSE = 73
const TITLE = 80
const ICON_STEP = 7
const END = TITLE + 6 * ICON_STEP

function useStartupTick(about: boolean, onClose: StartupProps['onClose']) {
  const [reduced] = useState(
    () =>
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  )
  const start = reduced ? TITLE + ICON_STEP : about ? TITLE : 0
  const [tick, setTick] = useState(start)
  const finish = useEffectEvent(() => onClose(false))

  useEffect(() => {
    if (reduced) {
      if (about) return
      const timer = setTimeout(() => finish(), 2000)
      return () => clearTimeout(timer)
    }
    // Count elapsed ticks, so late paints and changes in connection status
    // cannot restart the sequence or accumulate drift between icon steps.
    const origin = performance.now()
    let timer: ReturnType<typeof setTimeout>
    function advance() {
      const elapsed = performance.now() - origin
      const current = start + Math.floor(elapsed / TICK_MS)
      if (!about && current >= END) return finish()
      const next =
        current < TITLE
          ? current + 1
          : current + ICON_STEP - ((current - TITLE) % ICON_STEP)
      setTick(current)
      timer = setTimeout(advance, (next - start) * TICK_MS - elapsed)
    }
    advance()
    return () => clearTimeout(timer)
  }, [about, reduced, start])
  return tick
}

function TextMode() {
  return (
    <svg
      className="iyagi-loading"
      viewBox="0 0 640 400"
      preserveAspectRatio="xMinYMin meet"
      fontSize="16"
      fill="#aaa"
      aria-hidden="true"
    >
      <defs>
        {/* In text mode Iyagi spells its name with CP437 line graphics. */}
        <path
          id="iyagi-theta"
          fillRule="evenodd"
          d="M2 3h3v1h1v1h1v5H6v1H5v1H2v-1H1v-1H0V5h1V4h1zM3 4h1v1h1v2H2V5h1zM2 8h3v2H4v1H3v-1H2z"
        />
        <g id="iyagi-wordmark">
          <use href="#iyagi-theta" />
          <use href="#iyagi-theta" x="24" />
          <path d="M11 0h2v16h-2zM35 0h2v5h3v1h-3v1h3v1h-3v8h-2zM48 6h7v5h-2V7h-5zM59 0h2v16h-2z" />
        </g>
        <g id="iyagi-loading-lines">
          <text y="30">C:&#92;IYAGI&gt;i.exe</text>
          <rect x="8" y="48" width="624" height="16" fill="#00a" />
          <g fill="white">
            <text x="88" y="62">
              [
            </text>
            <use href="#iyagi-wordmark" x="104" y="48" />
            <text x="176" y="62">
              {'] 5,3  (c) 4325, Kheun Sa Ram ( Great Human )'}
            </text>
          </g>
          <text x="128" y="78">
            Expanded Memory Check : 15168K bytes free..
          </text>
          <text x="160" y="94">
            Reading &lt;
          </text>
          <use href="#iyagi-wordmark" x="240" y="80" />
          <text x="312" y="94">
            &gt; Font file . . .
          </text>
        </g>
      </defs>
      <svg width="320" height="400">
        <use href="#iyagi-loading-lines" />
      </svg>
      <svg x="320" width="320" height="400" viewBox="320 0 320 400">
        <use href="#iyagi-loading-lines" />
      </svg>
    </svg>
  )
}

function Monitors({ tick }: { tick: number }) {
  const color = (start: number) => THEMES.VGA[Math.min(tick - start + 1, 14)]
  return (
    <svg
      className="iyagi-office"
      viewBox="0 0 640 348"
      fontSize="16"
      aria-hidden="true"
    >
      {tick >= DESKTOP && (
        <text x="72" y="206" fill={color(DESKTOP)}>
          이야기 5,3
        </text>
      )}
      {tick >= DESKTOP + 13 && (
        <text x="72" y="222" fill="#f55">
          connected!
        </text>
      )}
      {tick >= LAPTOP && (
        <text x="296" y="235" fill={color(LAPTOP)}>
          이야기
        </text>
      )}
      {tick >= LAPTOP + 13 && (
        <text x="288" y="251" fill="#f55">
          동시작업
        </text>
      )}
    </svg>
  )
}

function TitleCard({ about, step }: { about: boolean; step: number }) {
  const width = about ? 360 : 320
  const height = about ? 176 : 168
  return (
    <svg
      className={about ? 'iyagi-about-card' : 'iyagi-title-card'}
      viewBox={`0 0 ${width} ${height}`}
      fontSize="16"
      textAnchor="middle"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width={width} height={height} fill="#555" />
      <path fill="#fff" d={`M0 0h${width}v1H2v${height - 3}H1v1H0z`} />
      <rect x="2" y="1" width={width - 4} height={height - 3} fill="#aaa" />
      <rect x="6" y="4" width={width - 12} height={height - 16} fill="#fff" />
      <path d={`M6 4h${width - 12}v1H8v${height - 18}H7v1H6z`} />
      <rect x="8" y="5" width={width - 16} height={height - 18} fill="#aaa" />
      {about ? (
        <>
          <path fill="#555" d="M22 10h317v21H22zM24 123h314v19H24z" />
          <path fill="#fff" d="M22 10h316v1H23v19h-1zM24 123h313v1H25v17h-1z" />
          <path fill="#aaa" d="M23 11h314v18H23zM25 124h311v16H25z" />
          <path fill="#0aa" d="M24 12h312v16H24z" />
          <text x="184" y="26" fill="#fff">
            {"'큰사람'　이야기 5,3"}
          </text>
          <text x="24" y="64" textAnchor="start">
            저작권은 큰사람이 가지며,
          </text>
          <text x="24" y="80" textAnchor="start">
            함부로 배포할 수 없습니다.
          </text>
          <text x="136" y="104" fill="#55f">
            “젊음과 패기가 하나로”
          </text>
          <text x="176" y="138" fill="#5f5">
            이야기 다섯째 고개 세째 마당
          </text>
          <text x="180" y="156" fill="#a50">
            4325년 8월에 ..
          </text>
        </>
      ) : (
        <>
          <path fill="#555" d="M8 5h305v18H8z" />
          <path fill="#fff" d="M8 5h304v1H9v16H8z" />
          <path fill="#0aa" d="M9 6h302v15H9z" />
          <text x="160" y="20" fill="#fff">
            이야기　다섯째 고개, 세째 마당
          </text>
          <path d="M29 38h174v21H29zM29 66h158v21H29z" />
          <path fill="#fff" d="M30 39h173v20H30zM30 67h157v20H30z" />
          <path d="M31 40h171v18H31zM31 68h155v18H31z" />
          <path fill="#aaa" d="M31 40h170v17H31zM31 68h154v17H31z" />
          <path fill="#0a0" d="M32 40h168v16H32z" />
          <path fill="#a00" d="M32 68h152v16H32z" />
          <text x="116" y="54" fill="#ff5">
            셈틀통신 이야기 5,3
          </text>
          <text x="108" y="82" fill="#fff">
            (저) 큰사람, 4325
          </text>
          <text x="160" y="120" fill="#fff">
            “젊음과 패기가 하나로”
          </text>
          <text x="160" y="140">
            한글날이 국경일이 되길
          </text>
          <path fill="#fff" d="M48 143h224v1H48zM46 146h228v1H46z" />
          <path fill="#555" d="M48 144h224v1H48zM46 147h228v1H46z" />
        </>
      )}
      <StartupIcons about={about} step={step} />
    </svg>
  )
}

export default function Startup({
  address,
  online,
  about,
  onClose
}: StartupProps) {
  const tick = useStartupTick(about, onClose)
  return (
    <button
      type="button"
      className="iyagi-startup"
      aria-label={about ? '이야기 소개 닫기' : '이야기 시작 화면 닫기'}
      onClick={() => onClose(true)}
    >
      {!about && (
        <span className="iyagi-boot">
          {tick < OFFICE && <TextMode />}
          {tick >= OFFICE && <Monitors tick={tick} />}
          {tick >= DIAL && tick < TITLE && (
            <span className="iyagi-dial">
              <span>{('ATDT' + address).slice(0, tick - DIAL + 1)}</span>
              {tick >= RESPONSE && (
                <span>
                  {(online ? 'CONNECT' : '전화 거는 중...').slice(
                    0,
                    tick - RESPONSE + 1
                  )}
                </span>
              )}
            </span>
          )}
        </span>
      )}
      {tick >= TITLE && (
        <TitleCard
          about={about}
          step={Math.floor((tick - TITLE) / ICON_STEP)}
        />
      )}
    </button>
  )
}
