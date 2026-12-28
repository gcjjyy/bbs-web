import { useEffect } from 'react'
import { Modal } from 'react-bootstrap'
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../constants/terminalConfig'
import type { ConnectionState } from '../terminal/network'
import './modem.css'

interface ModemStatusProps {
  show: boolean
  onClose: () => void
  address: string
  state: ConnectionState
}

const phases = {
  connecting: '연결 중',
  online: '연결',
  offline: '접속 종료',
  error: '오류'
}

export default function ModemStatus({
  show,
  onClose,
  address,
  state
}: ModemStatusProps) {
  const host =
    state.phase === 'online'
      ? `${state.target.addr}:${state.target.port}`
      : address

  useEffect(() => {
    if (!show) return
    function dismiss(event: KeyboardEvent) {
      if (!['Escape', ' ', 'Enter'].includes(event.key)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', dismiss, true)
    return () => window.removeEventListener('keydown', dismiss, true)
  }, [show, onClose])

  return (
    <Modal
      className="modem-status"
      aria-label="모뎀 상태"
      show={show}
      onHide={onClose}
      animation={false}
      backdropClassName="dos-backdrop"
      restoreFocus={false}
    >
      <button className="modem-panel" type="button" onClick={onClose}>
        <span className="modem-link">
          <span>중계방식 : Socket.IO　[웹 중계]</span>
          <span title={host}>접속주소 : {host || '-'}</span>
          <span className="modem-line">
            <span>
              BBS : <span role="status">{phases[state.phase]}</span>
            </span>
            <span>
              규약 : <span>Telnet</span>
            </span>
          </span>
          {state.phase === 'error' ? (
            <span title={state.message}>오류내용 : {state.message}</span>
          ) : (
            <span>
              연결시각 :{' '}
              <span className="modem-time">
                {state.phase === 'online'
                  ? new Date(state.since).toTimeString().slice(0, 8)
                  : '-'}
              </span>
            </span>
          )}
        </span>
        <span className="modem-settings">
          <span>
            화면크기 : {SCREEN_WIDTH}열 {SCREEN_HEIGHT}행
          </span>
          <span className="modem-line">
            <span>한글코드</span>
            <span>
              수신 : <span>CP949</span>
            </span>
            <span>
              송신 : <span>CP949</span>
            </span>
          </span>
          <span className="modem-line">
            <span>전송규약</span>
            <span>
              수신 : <span>ZMODEM</span>
            </span>
            <span>
              송신 : <span>ZMODEM</span>
            </span>
          </span>
        </span>
      </button>
    </Modal>
  )
}
