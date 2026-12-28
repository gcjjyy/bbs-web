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
