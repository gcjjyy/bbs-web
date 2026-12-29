import { useEffect, useState, useSyncExternalStore } from 'react'
import { PAGE_LINES, SCREEN_HEIGHT } from '../constants/terminalConfig'
import type { ConnectionState } from '../terminal/network'
import {
  getScrollbackLength,
  getScrollOffset,
  subscribeScreen
} from '../terminal/screen'

const two = (value: number) => String(value).padStart(2, '0')

interface Props {
  mobile: boolean
  keyboard: boolean
  onKeyboard: () => void
  onHistory: () => void
  state: ConnectionState
  hangul: boolean
  address: string
  history: boolean
  startup: boolean
  retry: () => void
  onHostChange: () => void
  onCopy: () => void
  onLive: () => void
  onHelp: () => void
  onScroll: (lines: number) => void
  onSave: () => void
}

export default function ConnectionBar({
  mobile,
  keyboard,
  onKeyboard,
  onHistory,
  state,
  hangul,
  address,
  history,
  startup,
  retry,
  onHostChange,
  onCopy,
  onLive,
  onHelp,
  onScroll,
  onSave
}: Props) {
  const offset = useSyncExternalStore(subscribeScreen, getScrollOffset)
  const length = useSyncExternalStore(subscribeScreen, getScrollbackLength)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds =
    state.phase === 'online'
      ? Math.max(0, Math.floor((now.getTime() - state.since) / 1000))
      : 0
  const disconnected = state.phase === 'offline' || state.phase === 'error'

  if (mobile) {
    const past = history || offset > 0
    const keyboardLabel = keyboard ? '키보드 닫기' : '키보드 열기'
    return (
      <>
        <div className={history ? 'mobile-status history' : 'mobile-status'}>
          <button aria-label="호스트 변경" onClick={onHostChange}>
            <i className={state.phase} />
            <span>{address || '전화 걸기'}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
          {disconnected ? (
            <button onClick={retry}>재접속</button>
          ) : (
            <span role="status">
              {past
                ? offset
                  ? `이전 ${offset}줄`
                  : `${length + SCREEN_HEIGHT}줄`
                : state.phase === 'connecting'
                  ? '연결 중'
                  : `연결 ${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`}
            </span>
          )}
        </div>
        <div className="mobile-actions">
          <button
            className={past ? 'back-live' : undefined}
            aria-label={past ? '현재 화면' : '챙긴글보기'}
            onClick={past ? onLive : onHistory}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  past
                    ? 'M4 17h16v3H4zM12 2v11m-5-5 5 5 5-5'
                    : 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 6v6l4 3'
                }
              />
            </svg>
            <span>{past ? '현재 화면' : '이전 글'}</span>
          </button>
          <button
            aria-label={history ? '화면 저장' : '화면 갈무리'}
            onClick={history ? onSave : onCopy}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  history
                    ? 'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8'
                    : 'M8 8h12v13H8zM4 16H3V3h12v2'
                }
              />
            </svg>
            <span>{history ? '저장' : '갈무리'}</span>
          </button>
          <button
            className="keyboard"
            aria-label={keyboardLabel}
            disabled={state.phase !== 'online' || history}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onKeyboard}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M1 5h22v14H1zM5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M7 15h10" />
            </svg>
            <span>{keyboard ? '닫기' : '키보드'}</span>
          </button>
        </div>
      </>
    )
  }
  return (
    <div className={history ? 'connection-bar history' : 'connection-bar'}>
      <span title="최근 입력 문자">{hangul ? '<한글>-2' : '<영문>-2'}</span>
      {history ? (
        <>
          <span>{length + SCREEN_HEIGHT}줄</span>
          <button
            className="up"
            aria-label="한 줄 위"
            onClick={() => onScroll(1)}
          />
          <button
            className="down"
            aria-label="한 줄 아래"
            onClick={() => onScroll(-1)}
          />
          <button onClick={() => onScroll(PAGE_LINES)}>PgUp</button>
          <button onClick={() => onScroll(-PAGE_LINES)}>PgDn</button>
          <button onClick={onSave}>S : 화면 저장</button>
          <button onClick={onLive}>
            <span className="extra">F5, ESC : </span>빠짐
          </button>
        </>
      ) : (
        <>
          <span className={'lamps ' + state.phase} aria-hidden="true">
            <i />
            <i />
          </span>
          {disconnected ? (
            <button
              onClick={retry}
              aria-label="재접속"
              title={state.phase === 'error' ? state.message : '접속 종료'}
            >
              다시 걸기
            </button>
          ) : !startup && state.phase === 'online' ? (
            <time title="접속 시간">
              연결 {Math.floor(seconds / 60)}:{two(seconds % 60)}
            </time>
          ) : (
            <button onClick={onHelp}>F1-도움말</button>
          )}
          <span className="charset" title="EUC-KR 확장 완성형 (CP949)">
            KS5601 완성
          </span>
          <button
            className="dial-target"
            aria-label="호스트 변경"
            title={address + ' (F3) · 원본 모뎀 표시'}
            onClick={onHostChange}
          >
            <span role="status" aria-label={address}>
              {state.phase === 'connecting' && !startup
                ? '연결 중'
                : '4-  9600-N-8-1'}
            </span>
          </button>
          {offset ? (
            <button onClick={onLive} title="현재 화면으로 돌아가기">
              현재 ↓{offset}
            </button>
          ) : (
            <button
              aria-label="화면 갈무리"
              title="갈무리 (Alt+L)"
              onClick={onCopy}
            >
              갈무리 끝
            </button>
          )}
        </>
      )}
      <time>
        {now.getHours()}:{two(now.getMinutes())}:{two(now.getSeconds())}
      </time>
    </div>
  )
}
