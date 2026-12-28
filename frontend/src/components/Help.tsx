import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import DosDialog from './modals/DosDialog'
import './help.css'

type Page = 1 | 2
type Position = { page: Page; item: number; top: number }

interface HelpProps {
  show: boolean
  onHide: () => void
  onExited: () => void
  initialPage?: Page
  initialTopic?: number
}

const helpKeys = [
  ['찾아 보기', 'F1', '이전 도움말', '@F1'],
  ['다음 항목', 'TAB', '이전 항목', '&TAB'],
  ['다음 페이지', 'PgDn', '이전 페이지', 'PgUp'],
  ['한 줄 올리기', '↑', '한 줄 내리기', '↓']
]

const shortcuts = [
  ['도움말', 'F1', '한글 종류', 'F2'],
  ['모뎀 상태', 'F3', '챙긴글 보기', 'F5'],
  ['영문 글꼴', 'F7', '한글 글꼴', 'F8'],
  ['차림표', 'F10', '커서 모양', '^F1'],
  ['전화 끊기', '^F9', '전화 걸기', '@D'],
  ['글월 찾기', '@F', '챙긴글 지움', '@E'],
  ['화면 갈무리', '@L', '화면 저장', '@G'],
  ['색깔 바꿈', '@Z', '전체 화면', '@A'],
  ['이전 화면', '&PgUp', '다음 화면', '&PgDn'],
  ['이야기마당', '@C', '글쇠 정의', '@M'],
  ['약속 시간', '@Q', '창 닫기', 'Esc']
]

function KeyList({ rows }: { rows: string[][] }) {
  return (
    <div className="help-keys">
      {rows.map(([first, key, second, other]) => (
        <div key={key}>
          <span>{first}</span>
          <kbd>{key}</kbd>
          <span>{second}</span>
          <kbd>{other}</kbd>
        </div>
      ))}
    </div>
  )
}

export default function Help({
  show,
  onHide,
  onExited,
  initialPage = 1,
  initialTopic = 0
}: HelpProps) {
  const sheet = useRef<HTMLDivElement>(null)
  const previous = useRef<Position[]>([])
  const [position, setPosition] = useState<Position>({
    page: initialPage,
    item: initialTopic,
    top: 0
  })
  const { page, item } = position

  useLayoutEffect(() => {
    if (!show) return
    previous.current = []
    setPosition({ page: initialPage, item: initialTopic, top: 0 })
  }, [show, initialPage, initialTopic])

  // Restore a saved line only after the destination page has its full height.
  useLayoutEffect(() => {
    if (sheet.current) sheet.current.scrollTop = position.top
  }, [position])

  useLayoutEffect(() => {
    if (
      show &&
      initialTopic &&
      page === initialPage &&
      item === initialTopic &&
      !previous.current.length
    ) {
      sheet.current
        ?.querySelector('[aria-current="true"]')
        ?.scrollIntoView?.({ block: 'start' })
    }
  }, [show, initialTopic, initialPage, page, item])

  function jump(nextPage: Page, nextItem = 0, top = 0) {
    const body = sheet.current
    if (!body) return
    if (page !== nextPage || top !== body.scrollTop) {
      previous.current.push({ page, item, top: body.scrollTop })
    }
    setPosition({ page: nextPage, item: nextItem, top })
  }

  function back() {
    const last = previous.current.pop()
    if (last) setPosition(last)
    else if (page === 2 || sheet.current?.scrollTop)
      setPosition({ page: 1, item: 0, top: 0 })
    else onHide()
  }

  function move(lines: number) {
    const body = sheet.current
    if (body)
      body.scrollTop += lines * parseFloat(getComputedStyle(body).lineHeight)
  }

  function choose(direction: number) {
    const body = sheet.current
    if (!body) return
    const list = body.querySelectorAll<HTMLButtonElement>('.help-topic')
    const index = (item + direction + list.length) % list.length
    list[index].focus({ preventScroll: true })
    list[index].scrollIntoView?.({ block: 'nearest' })
    setPosition({ page, item: index, top: body.scrollTop })
  }

  function openTopic() {
    const active = sheet.current?.querySelector<HTMLButtonElement>(
      '[aria-current="true"]'
    )
    if (active) jump(page, item, active.offsetTop)
  }

  function topic(index: number, title: string, suffix = '') {
    return (
      <h3>
        <button
          type="button"
          className="help-topic"
          aria-current={item === index}
          onClick={(event) => jump(page, index, event.currentTarget.offsetTop)}
        >
          <span>{title}</span>
          {suffix}
        </button>
      </h3>
    )
  }

  const tools = [
    { label: 'PgUp', title: '이전 페이지', run: () => jump(1) },
    { label: 'PgDn', title: '다음 페이지', run: () => jump(2) },
    { label: 'CR', title: '항목 열기', run: openTopic },
    { label: 'TAB', title: '다음 항목', run: () => choose(1) },
    { label: 'S_TAB', title: '이전 항목', run: () => choose(-1) },
    { label: 'F1', title: '찾아 보기', run: () => jump(1) },
    { label: '@F1', title: '이전 도움말', run: back }
  ]

  const keydown = useEffectEvent((event: KeyboardEvent) => {
    if (event.isComposing || event.metaKey) return
    switch (event.key) {
      case 'PageUp':
        jump(1)
        break
      case 'PageDown':
        jump(2)
        break
      case 'ArrowUp':
        move(-1)
        break
      case 'ArrowDown':
        move(1)
        break
      case 'Tab':
        choose(event.shiftKey ? -1 : 1)
        break
      case 'Enter':
        if (event.target instanceof HTMLAnchorElement) return
        openTopic()
        break
      case 'F1':
        event.altKey ? back() : jump(1)
        break
      default:
        return
    }
    event.preventDefault()
  })

  useEffect(() => {
    if (!show) return
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [show])

  return (
    <DosDialog
      show={show}
      onHide={onHide}
      onExited={onExited}
      title={`사 용 설 명 서　 (${page}/2)`}
    >
      <div className="help-cover">
        <div className="help-sheet">
          <div className="help-body" ref={sheet} tabIndex={0}>
            {page === 1 ? (
              <>
                <h2>이야기의　글쇠들</h2>
                <div className="help-modifiers">
                  {['@는 <Alt>', '^는 <Ctrl>', '&는 <Shift>'].map((label) => (
                    <div key={label}>
                      <kbd>{label}</kbd>글쇠와 같이 누르라는 뜻
                    </div>
                  ))}
                </div>
                {topic(0, '도움말', ' 화면에서 쓰이는 글쇠들')}
                <KeyList rows={helpKeys} />
                {topic(1, '이야기 통신 화면', '에서 쓰이는 글쇠들')}
                <KeyList rows={shortcuts} />
                {topic(2, '차림표와 다람쥐')}
                <p>
                  처음 F10을 누르면 특수기능의 전화 걸기가 선택됩니다. 방향
                  글쇠로 옮겨 Enter로 고르고 Esc로 닫으세요.
                </p>
                <p>브라우저가 Alt-D 등을 먼저 쓰면 차림표에서 고르세요.</p>
                <p>
                  글 번호나 명령을 누르면 바로 실행됩니다. 휠을 돌리거나
                  위아래로 쓸어 챙긴글을 보세요.
                </p>
                <p>
                  글을 끌어 선택한 뒤 Ctrl-Shift-C로 복사하세요. Alt-L과 Alt-G도
                  선택한 부분에만 적용됩니다.
                </p>
                <p>PgDn을 누르면 파일 송수신 방법을 볼 수 있습니다.</p>
                {topic(3, '이야기마당과 글쇠 정의')}
                <p>
                  이야기마당에서 Enter로 보내고 Shift-Enter로 줄을 바꾸세요.
                  Alt-T는 글 끝에 붙일 덧말을 정합니다.
                </p>
                <p>
                  글쇠 정의에서 ALT는 Alt, SHT는 Shift입니다. 줄임 글은 이 탭을
                  새로 고치거나 닫으면 지워집니다.
                </p>
                <p>
                  약속 시간에는 시각과 이름을 함께 적으세요. 탭을 열어 두면 정한
                  시각에 한 번 알려 줍니다.
                </p>
              </>
            ) : (
              <>
                <h2>파일 송수신 (ZMODEM)</h2>
                <p>BBS에서 전송 방식을 물으면 ZMODEM을 고르세요.</p>
                {topic(0, '파일 받기')}
                <p>
                  자료실에서 파일을 골라 전송을 시작하면 파일 받기 창이
                  열립니다. 전송이 끝나면 다운로드를 누르세요.
                </p>
                <p>여러 파일은 하나씩 저장한 뒤 창을 닫으세요.</p>
                {topic(1, '파일 보내기')}
                <p>
                  BBS에서 업로드를 시작하고 파일 보내기 창에서 파일 선택을
                  누르세요. 4GiB 미만의 파일을 하나씩 보낼 수 있습니다.
                </p>
                <p>
                  이름 변환 오류가 나면 영문 이름으로 바꿔 보세요. 업로드가
                  끝나면 확인을 누르세요.
                </p>
                {topic(2, '전송 취소와 오류')}
                <p>
                  Esc를 누르면 전송을 취소합니다. 60초 동안 응답이 없으면 전송을
                  중단합니다.
                </p>
                <p>
                  CRC 불일치가 뜨면 파일이 손상되었을 수 있으니 다시 받으세요.
                </p>
              </>
            )}
          </div>
        </div>
        <div className="help-bar">
          <div className="help-arrows">
            <button
              type="button"
              aria-label="한 줄 올리기"
              onClick={() => move(-1)}
            />
            <button
              type="button"
              aria-label="한 줄 내리기"
              onClick={() => move(1)}
            />
          </div>
          <div className="help-info">
            <span aria-live="polite">{page}/2</span>
            <a href="mailto:gcjjyy@gmail.com">© 2019 QuickBASIC</a>
            <button type="button" onClick={onHide}>
              Esc 닫기
            </button>
          </div>
          <div className="help-tools">
            {tools.map(({ label, title, run }) => (
              <button key={label} type="button" title={title} onClick={run}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </DosDialog>
  )
}
