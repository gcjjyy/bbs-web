import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { normalizePastedText } from '../terminal/input'
import { sendTerminalInput } from '../terminal/network'
import { terminalState } from '../terminal/state'
import DosDialog from './modals/DosDialog'
import './tools.css'

interface ToolsProps {
  panel: 'macro' | 'alarm' | 'yard' | null
  onClose: () => void
  blocked: boolean
}

const symbols = [
  '┌┐└┘─│├┤┬┴┼━┃',
  '○●□■△▲▽▼★☆◆◇',
  '←↑→↓↔⇒※☎♠♣♥♧',
  '一二三四五六七八九十百千萬',
  '日月火水木金土年時分秒',
  '大韓民國漢字人山川天地中小'
]

function Yard({ onClose }: Pick<ToolsProps, 'onClose'>) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [failed, setFailed] = useState(false)
  const suffix = useRef('')
  const [group, setGroup] = useState(symbols.length - 1)
  const [popup, setPopup] = useState<'suffix' | 'symbols' | null>(null)

  function send() {
    const field = input.current
    if (!field?.value) return
    if (
      !sendTerminalInput(
        normalizePastedText(field.value + suffix.current) + '\r'
      )
    ) {
      setFailed(true)
      return
    }
    setFailed(false)
    field.value = ''
    setPopup(null)
    field.focus()
  }
  function palette(hanja: boolean) {
    setGroup(hanja ? 3 : 0)
    setPopup('symbols')
  }
  function keydown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.altKey && event.code === 'KeyT') setPopup('suffix')
    else if (event.key === 'F4' || event.key === 'F9')
      palette(event.key === 'F9')
    else if (event.key === 'Enter' && !event.shiftKey) {
      if (event.target === input.current) send()
      else if (popup === 'suffix') {
        setPopup(null)
        input.current?.focus()
      } else return
    } else return
    event.preventDefault()
  }
  return (
    <div className="iyagi-yard" onKeyDown={keydown}>
      {popup === 'suffix' && (
        <label>
          덧말
          <input
            autoFocus
            defaultValue={suffix.current}
            maxLength={80}
            placeholder="보낼 글 끝에 붙일 말"
            onChange={(event) => {
              suffix.current = event.target.value
            }}
          />
        </label>
      )}
      {popup === 'symbols' && (
        <div className="yard-symbols">
          {Array.from(symbols[group], (ch) => (
            <button
              type="button"
              key={ch}
              onClick={() => {
                input.current?.setRangeText(
                  ch,
                  input.current.selectionStart,
                  input.current.selectionEnd,
                  'end'
                )
                input.current?.focus()
              }}
            >
              {ch}
            </button>
          ))}
        </div>
      )}
      <div className="yard-bar">
        <button
          type="button"
          onClick={() => setPopup(popup === 'suffix' ? null : 'suffix')}
        >
          ▣ 덧말：ALT-T ▣
        </button>
        <button
          type="button"
          onClick={() => {
            setGroup((group + 1) % symbols.length)
            setPopup('symbols')
          }}
        >
          【0{group + 1}】그림종류
        </button>
        <button type="button" onClick={() => palette(false)}>
          【F4】그림문자
        </button>
        <button type="button" onClick={() => palette(true)}>
          【F9】한문
        </button>
        <button
          type="button"
          aria-label="보내기"
          title="보내기 (Enter)"
          onClick={send}
        >
          ↵
        </button>
        <button
          type="button"
          aria-label="입력칸으로"
          title="입력칸으로"
          onClick={() => {
            setPopup(null)
            input.current?.focus()
          }}
        >
          ▲
        </button>
        <button
          type="button"
          aria-label="닫기"
          title="닫기 (Esc)"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {failed && (
        <span className="yard-error" role="alert">
          접속 상태를 확인하세요. 글을 보내지 못했습니다.
        </span>
      )}
      <textarea
        ref={input}
        aria-label="보낼 글"
        title="Enter 보내기, Shift+Enter 줄 바꿈"
        autoFocus
        rows={3}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  )
}

const titles = {
  macro: '줄임 글쇠 지정하기',
  alarm: '약속 시간과 이름을 적으세요.',
  yard: '이야기마당'
}

export default function Tools({ panel, onClose, blocked }: ToolsProps) {
  const macros = useRef<string[]>(Array(20).fill(''))
  const alarms = useRef(
    Array.from({ length: 5 }, () => ({ hour: 0, minute: 0, name: '' }))
  )
  const [notice, setNotice] = useState('')
  const editing = panel === 'alarm'

  useEffect(() => {
    if (blocked || panel) return
    let timer: ReturnType<typeof setTimeout> | undefined
    function run(event: globalThis.KeyboardEvent) {
      if (
        event.altKey === event.shiftKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing ||
        event.keyCode === 229 ||
        !/^F([1-9]|10)$/.test(event.key) ||
        document.querySelector('.menu-open, .modal')
      )
        return
      const index = Number(event.key.slice(1)) - 1 + (event.shiftKey ? 10 : 0)
      const text = macros.current[index]
      if (!text) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      clearTimeout(timer)
      const socket = terminalState.io
      const id = socket?.id
      const parts = text.replaceAll('!', '\r').split('$')
      function next() {
        if (socket !== terminalState.io || socket?.id !== id) return
        const part = parts.shift()
        if (part) sendTerminalInput(part)
        if (parts.length) timer = setTimeout(next, 1000)
      }
      next()
    }
    window.addEventListener('keydown', run, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', run, true)
    }
  }, [panel, blocked])

  // Named rows are one-shot reminders for the next occurrence in local time.
  useEffect(() => {
    if (editing) return
    const timers = alarms.current.map((alarm) => {
      if (!alarm.name.trim()) return
      const minute = new Date()
      minute.setSeconds(0, 0)
      const due = new Date(minute)
      due.setHours(alarm.hour, alarm.minute)
      if (due < minute) due.setDate(due.getDate() + 1)
      return setTimeout(
        () => {
          const name = alarm.name
          alarm.name = ''
          setNotice((current) => (current ? current + ' · ' + name : name))
        },
        Math.max(0, due.getTime() - Date.now())
      )
    })
    return () => timers.forEach(clearTimeout)
  }, [editing])

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
    const fields = Array.from(event.currentTarget.querySelectorAll('input'))
    const index = fields.indexOf(event.target as HTMLInputElement)
    if (index < 0) return
    event.preventDefault()
    const step = editing && event.key !== 'Enter' ? 3 : 1
    const next = index + (event.key === 'ArrowUp' ? -step : step)
    if (event.key === 'Enter' && next >= fields.length) onClose()
    else fields[(next + fields.length) % fields.length].select()
  }

  return (
    <>
      {notice && !panel && (
        <div className="iyagi-notice" role="alert">
          약속 시간　{notice}{' '}
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setNotice('')}
          >
            확인
          </button>
        </div>
      )}
      {panel && (
        <DosDialog show title={titles[panel]} onHide={onClose}>
          {panel === 'yard' ? (
            <Yard onClose={onClose} />
          ) : (
            <div className={'iyagi-tool tool-' + panel} onKeyDown={navigate}>
              <div className="tool-title">
                {titles[panel]}
                {panel === 'macro' && (
                  <span>　 '!'는 [리턴]　　 *　'$'는 1초간 쉼　*</span>
                )}
                <button
                  type="button"
                  title="닫기 (Esc)"
                  aria-label="닫기"
                  onClick={onClose}
                >
                  ×
                </button>
              </div>
              {editing
                ? alarms.current.map((alarm, i) => (
                    <div className="tool-row" key={i}>
                      {(['hour', 'minute'] as const).map((part) => {
                        const hour = part === 'hour'
                        const unit = hour ? '시' : '분'
                        const max = hour ? 23 : 59
                        const display = () =>
                          String(alarm[part]).padStart(hour ? 1 : 2, '0')
                        return (
                          <label key={part}>
                            <input
                              autoFocus={!i && hour}
                              aria-label={`약속 ${i + 1} ${unit}`}
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={max}
                              defaultValue={display()}
                              onFocus={(event) => event.target.select()}
                              onChange={(event) => {
                                alarm[part] = Math.max(
                                  0,
                                  Math.min(max, Math.trunc(+event.target.value))
                                )
                              }}
                              onBlur={(event) => {
                                event.target.value = display()
                              }}
                            />
                            {unit}
                          </label>
                        )
                      })}
                      ：
                      <input
                        aria-label={`약속 ${i + 1} 이름`}
                        defaultValue={alarm.name}
                        maxLength={40}
                        autoComplete="off"
                        onChange={(e) => {
                          alarm.name = e.target.value
                        }}
                      />
                    </div>
                  ))
                : macros.current.map((text, i) => {
                    const key = (i < 10 ? 'ALT' : 'SHT') + '-F' + ((i % 10) + 1)
                    return (
                      <label key={key} className="tool-row">
                        <span>{key}</span>:
                        <input
                          autoFocus={!i}
                          aria-label={key}
                          defaultValue={text}
                          autoComplete="off"
                          maxLength={160}
                          spellCheck={false}
                          onChange={(e) => {
                            macros.current[i] = e.target.value
                          }}
                        />
                      </label>
                    )
                  })}
            </div>
          )}
        </DosDialog>
      )}
    </>
  )
}
