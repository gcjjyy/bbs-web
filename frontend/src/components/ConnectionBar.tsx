import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ConnectionState } from '../terminal/network'
import { getScrollOffset, subscribeScreen } from '../terminal/screen'

const two = (value: number) => String(value).padStart(2, '0')

interface Props {
  state: ConnectionState
  hangul: boolean
  address: string
  retry: () => void
  onHostChange: () => void
  onCopy: () => void
  onLive: () => void
  onHelp: () => void
}

export default function ConnectionBar({
  state,
  hangul,
  address,
  retry,
  onHostChange,
  onCopy,
  onLive,
  onHelp
}: Props) {
  const offset = useSyncExternalStore(subscribeScreen, getScrollOffset)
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
    <div className="connection-bar">
      <span title="최근 입력 문자">{hangul ? '<한글>-2' : '<영문>-2'}</span>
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
      ) : state.phase === 'online' ? (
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
        title={address}
        onClick={onHostChange}
      >
        <span role="status">
          {state.phase === 'connecting' ? '연결 중' : address || '전화 걸기'}
        </span>
      </button>
      {offset ? (
        <button title="현재 화면으로 돌아가기" onClick={onLive}>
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
      <time>
        {now.getHours()}:{two(now.getMinutes())}:{two(now.getSeconds())}
      </time>
    </div>
  )
}
