import { useEffect, useState } from 'react'
import DosDialog from './modals/DosDialog'
import './help.css'

type Page = 1 | 2

interface HelpProps {
  show: boolean
  onHide: () => void
  onExited: () => void
  initialPage?: Page
}

const shortcuts = [
  ['F10', '차림표 (메뉴)', 'F1', '이 도움말'],
  ['F2', '한글 종류 (KS5601 완성형)'],
  ['F3', '모뎀 상태 확인'],
  ['F5', '챙긴글 보기 (Back Scroll)'],
  ['Alt-D', '전화 걸기', 'Ctrl-F9', '전화 끊기'],
  ['Alt-F', '글월 찾기', 'Alt-E', '챙긴글 지움'],
  ['Alt-L', '화면 갈무리', 'Alt-G', '화면 저장'],
  ['Alt-Z', '색깔과 배율 바꿈', 'Alt-A', '전체 화면'],
  ['Shift-PgUp', '이전 화면', 'Shift-PgDn', '다음 화면'],
  ['방향 글쇠', '차림표 이동', 'Enter', '고르기'],
  ['Esc', '창 닫기', 'Tab', '단추 이동'],
  ['Ctrl-Shift-C', '마우스로 끌어 선택한 글을 복사'],
  ['다람쥐', '통신 화면에서 글 번호나 명령을 누르면 바로 실행'],
  ['챙긴글', '휠을 돌리거나 손가락으로 위아래로 쓸어 보기'],
  ['참고', '브라우저가 Alt-D 등을 먼저 쓰면 차림표에서 고르세요.']
]

const transfers = [
  ['통신 규약', 'BBS에서 전송 방식을 물으면 ZMODEM을 고르세요.'],
  ['파일 받기', 'BBS 자료실에서 받을 파일을 골라 전송을 시작하세요.'],
  ['수신 시작', '파일 받기 창이 자동으로 열립니다.'],
  ['다운로드', '전송이 끝나면 이 단추를 눌러 파일을 저장하세요.'],
  ['여러 파일', '파일마다 다운로드를 한 번씩 누르세요.'],
  ['닫기', '받은 파일을 모두 저장한 뒤 창을 닫으세요.'],
  ['파일 보내기', 'BBS에서 업로드를 시작하세요.'],
  ['파일 선택', '파일 보내기 창에서 이 단추를 눌러 파일을 고르세요.'],
  ['파일 크기', '4GiB 미만의 파일을 하나씩 보낼 수 있습니다.'],
  ['파일 이름', '이름 변환 오류가 나면 영문 이름으로 바꿔 보세요.'],
  ['확인', '업로드가 끝나면 확인을 눌러 통신 화면으로 돌아갑니다.'],
  ['Esc', '진행 중인 전송을 취소합니다.'],
  ['응답 없음', '60초 동안 응답이 없으면 전송을 중단합니다.'],
  ['CRC 불일치', '파일이 손상되었을 수 있으니 다시 받으세요.']
]

export default function Help({
  show,
  onHide,
  onExited,
  initialPage = 1
}: HelpProps) {
  const [page, setPage] = useState<Page>(initialPage)

  useEffect(() => {
    if (!show) return
    setPage(initialPage)
    function changePage(event: KeyboardEvent) {
      if (event.key === 'PageUp' || event.key === 'F1') setPage(1)
      else if (event.key === 'PageDown') setPage(2)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', changePage)
    return () => window.removeEventListener('keydown', changePage)
  }, [show, initialPage])

  return (
    <DosDialog
      show={show}
      onHide={onHide}
      onExited={onExited}
      title={`사 용 설 명 서　 (${page}/2)`}
    >
      <div className="help-sheet" key={page} tabIndex={0}>
        <h2 aria-live="polite">
          {page === 1 ? '이야기 통신 화면' : '파일 송수신 (ZMODEM)'}
        </h2>
        {(page === 1 ? shortcuts : transfers).map(
          ([key, text, otherKey, otherText]) => (
            <div className="help-row" key={text}>
              <kbd>{key}</kbd>
              <span>{text}</span>
              {otherKey && (
                <>
                  <kbd>{otherKey}</kbd>
                  <span>{otherText}</span>
                </>
              )}
            </div>
          )
        )}
      </div>
      <div className="help-bar">
        <a href="mailto:gcjjyy@gmail.com">© 2019 QuickBASIC</a>
        <button type="button" onClick={() => setPage(1)}>
          ▲ PgUp
        </button>
        <button type="button" onClick={() => setPage(2)}>
          ▼ PgDn
        </button>
        <button type="button" className="help-close" onClick={onHide}>
          Esc 닫기
        </button>
        <button type="button" className="help-topic" onClick={() => setPage(1)}>
          F1 글쇠
        </button>
        <button type="button" className="help-topic" onClick={() => setPage(2)}>
          송수신
        </button>
      </div>
    </DosDialog>
  )
}
