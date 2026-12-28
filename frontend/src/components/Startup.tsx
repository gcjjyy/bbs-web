import './startup.css'

interface StartupProps {
  address: string
  online: boolean
  about: boolean
  onClose: () => void
}

function Sketches({ about }: { about: boolean }) {
  return (
    <g transform={about ? 'translate(244 44)' : 'translate(204 36)'}>
      {/* The caller */}
      <g transform="translate(37 18)">
        <path d="M7 0h8l3 2 2 5v5l-4 8H7l2-7H1v-3l1-1-2-2 6-4-2-1z" />
        <path
          fill="#fff"
          d="M8 3h4l3 4 2 1v3h-2v4l-2 5H7l3-5v-3H2v-2l2-1-3-2 4-2h2z"
        />
        <path d="M5 5h2v3H5V6H4V5zm3-1h2v3H9V5H8zM16 8h1v2h-1zM3 8h2v1H3z" />
        <path fill="#fff" d="M3 13h1v1H3zm2 0h1v1H5zm2 0h1v1H7z" />
        <path fill="#a00" d="M8 15h1v2H6v-1h2z" />
      </g>
      {/* Letter and pencil */}
      <g transform={about ? 'translate(64 2)' : 'translate(16 2)'}>
        <path d="M1 1h16v16l-4 4H1z" />
        <path fill="#fff" d="M0 0h16v16l-4 4H0z" />
        <path
          fill="#555"
          d="M12 16h4l-4 4zM2 2h2v1H2zm3 0h1v1H5zM2 17h5v1H2z"
        />
        <path d="M2 4h1v1H2zm2 0h4v1H4zM2 6h5v1H2zm7 0h3v1H9zM4 8h1v1H4zm2 0h4v1H6zM2 10h3v1H2z" />
        <path fill="#a50" d="M2 12h2v1H2zm3 0h3v1H5zM2 14h1v1H2zm2 0h4v1H4z" />
        <path fill="#55f" d="M10 15l6-6 1 1-6 6z" />
        <path fill="#a00" d="M16 8h2v2h-2z" />
        <path fill="#f55" d="M9 16l3-4 1 1-4 4z" />
      </g>
      {/* Telephone */}
      <g transform={about ? 'translate(80 33)' : 'translate(64 5)'}>
        <path d="M3 2h9l3 2v3h-5V5H6v2H1V4zM3 8h10v5h2v3H1v-3h2z" />
        <path fill="#555" d="M0 3l5-3h5l4 3v4h-4V4H5v3H0zM1 9l3-2h7l3 2v6H1z" />
        <path
          fill="#a00"
          d="M1 3l4-2h5l4 2v3h-4V4H5v2H1zM2 9h1V7h9v2h1v4h1v2H1v-2h1z"
        />
        <path fill="#a50" d="M1 3h12v3h-2V4H5v2H1zM4 8h6v5h2v1H2v-1h1z" />
        <path
          fill="#f55"
          d="M2 2h9l2 2h-2l-1-1H3L2 6H1V3zM2 9l2-1h2l-2 2v3H2zM5 10h4v3H5z"
        />
        <path d="M5 12h4v-2h1v3H5z" />
      </g>
      {/* Equalizer */}
      <g transform={about ? 'translate(17 6)' : 'translate(1 34)'}>
        <path fill="#fff" d="M0 0h15v16H0z" />
        <path fill="#555" d="M1 1h14v15H1z" />
        <path d="M1 1h13v14H1z" />
        <path
          fill="#555"
          d="M3 5h1v9H3zm2 0h1v9H5zm2 0h1v9H7zm2 0h1v9H9zm2 0h1v9h-1z"
        />
        <path fill="#f55" d="M2 8h1v3H2zm4 0h1v3H6zm2-1h1v4H8zm2 1h1v3h-1z" />
        <path
          fill="#ff5"
          d="M2 10h1v2H2zm2 1h1v1H4zm2-1h1v2H6zm2 0h1v2H8zm2 0h1v2h-1zm2 0h1v2h-1z"
        />
        <path
          fill="#5ff"
          d="M2 12h1v2H2zm2 0h1v2H4zm2 0h1v2H6zm2 0h1v2H8zm2 0h1v2h-1zm2 0h1v2h-1z"
        />
      </g>
      {/* Disk and arrow */}
      <g transform={about ? 'translate(41 41)' : 'translate(81 29)'}>
        <path fill="#5f5" d="M6 0l2 2H7v3H6V2H5z" />
        <path d="M0 6h13v15H0z" />
        <path fill="#fff" d="M1 7h6v3H1z" />
        <path fill="#a00" d="M2 8h1v1H2zm2 0h1v1H4z" />
        <path fill="#aaa" d="M5 11h3v1h1v3H8v1H7v4H6v-4H5v-1H4v-3h1z" />
      </g>
      {/* Help */}
      <g transform={about ? 'translate(0 29)' : 'translate(40 41)'}>
        <path
          fill="#555"
          d="M4 5l2-4h5l3 4-5 5V8l3-3-2-2H7L6 5zM8 11h2v2H8zM0 13h16v8H0z"
        />
        <path
          fill="#ff5"
          d="M3 4l3-4h4l3 3v3L8 9V7l3-2V3L9 2H7L5 4zM7 10h2v2H7z"
        />
        <path fill="#fff" d="M0 13h15v7H0z" />
        <path fill="#aaa" d="M1 14h14v6H1z" />
        <path fill="#555" d="M3 17h10v1H3z" />
        <path fill="#fff" d="M3 18h10v1H3z" />
        <path fill="#ff5" d="M2 15h2v1H2z" />
      </g>
    </g>
  )
}

function TitleCard({ about }: { about: boolean }) {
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
      <Sketches about={about} />
    </svg>
  )
}

export default function Startup({
  address,
  online,
  about,
  onClose
}: StartupProps) {
  return (
    <button
      type="button"
      className="iyagi-startup"
      aria-label={about ? '이야기 소개 닫기' : '이야기 시작 화면 닫기'}
      onClick={onClose}
    >
      {!about && (
        <span className="iyagi-boot">
          <svg
            className="iyagi-office"
            viewBox="0 0 640 348"
            fontSize="16"
            aria-hidden="true"
          >
            <g className="iyagi-desktop">
              <text x="72" y="206" fill="#ff5">
                이야기 5,3
              </text>
              <text x="72" y="222" fill="#f55">
                connected!
              </text>
            </g>
            <g className="iyagi-laptop">
              <text x="296" y="235" fill="#ff5">
                이야기
              </text>
              <text x="288" y="251" fill="#f55">
                동시작업
              </text>
            </g>
          </svg>
          <span className="iyagi-dial">
            <span>ATDT{address}</span>
            <span>{online ? 'CONNECT' : '전화 거는 중...'}</span>
          </span>
        </span>
      )}
      <TitleCard about={about} />
    </button>
  )
}
