import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ConnectionState } from '../terminal/network'
import {
  getScrollOffset,
  getScrollbackLength,
  subscribeScreen
} from '../terminal/screen'

function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <time title="접속 시간">
      {[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </time>
  )
}

interface Props {
  state: ConnectionState
  retry: () => void
  scroll: (lines: number) => void
}

export default function ConnectionBar({ state, retry, scroll }: Props) {
  const offset = useSyncExternalStore(subscribeScreen, getScrollOffset)
  const length = useSyncExternalStore(subscribeScreen, getScrollbackLength)
  return (
    <div className="connection-bar">
      <span className={'led ' + state.phase} />
      <span role="status" className="connection-label">
        {state.phase === 'online'
          ? `${state.target.addr}:${state.target.port}`
          : state.phase === 'connecting'
            ? '연결 중…'
            : state.phase === 'error'
              ? state.message
              : '접속 종료'}
      </span>
      {state.phase === 'online' && <Clock since={state.since} />}
      {(state.phase === 'offline' || state.phase === 'error') && (
        <button aria-label="재접속" onClick={retry}>
          <i className="bi bi-arrow-clockwise" /> 재접속
        </button>
      )}
      <div className="history-buttons">
        {offset > 0 && (
          <button onClick={() => scroll(-Infinity)}>↓ 현재 ({offset})</button>
        )}
        <button
          aria-label="이전 화면"
          title="이전 화면 (Shift+PgUp)"
          disabled={offset === length}
          onClick={() => scroll(32)}
        >
          <i className="bi bi-chevron-up" />
        </button>
        <button
          aria-label="다음 화면"
          title="다음 화면 (Shift+PgDn)"
          disabled={!offset}
          onClick={() => scroll(-32)}
        >
          <i className="bi bi-chevron-down" />
        </button>
      </div>
    </div>
  )
}
