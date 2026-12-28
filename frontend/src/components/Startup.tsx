import './startup.css'

interface StartupProps {
  address: string
  online: boolean
  about: boolean
  onClose: () => void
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
      <span className="iyagi-office">
        <span className="iyagi-card">
          <span className="iyagi-title">이야기 다섯째 고개, 세째 마당</span>
          <span className="iyagi-edition">셈틀통신 이야기 5,3</span>
          <span className="iyagi-company">(지) 큰사람, 4325</span>
          <span className="iyagi-museum">
            <img src="/logo.png" alt="도스박물관" />
            <span className="iyagi-wordmark" aria-hidden="true">
              <span>도</span>/<span>스</span>/<span>박</span>/<span>물</span>/
              <span>관</span>
            </span>
          </span>
          <span className="iyagi-motto">“젊음과 패기가 하나로”</span>
          <span className="iyagi-wish">한글날이 국경일이 되길</span>
        </span>
      </span>
      <span className="iyagi-dial">
        {about ? (
          <>
            <span>도스박물관 BBS · 웹 터미널</span>
            <span>© 2019 QuickBASIC</span>
          </>
        ) : (
          <>
            <span>ATDT{address}</span>
            <span>{online ? 'CONNECT' : '전화 거는 중...'}</span>
          </>
        )}
        <span className="iyagi-hints">
          F10 차림표　 F1 사용설명서　{' '}
          {about ? 'Esc 닫기' : '아무 글쇠나 누르세요'}
        </span>
      </span>
    </button>
  )
}
