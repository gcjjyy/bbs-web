import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Modal } from 'react-bootstrap'
import THEMES, { type ThemeName } from '../themes'
import './colors.css'

const names = [
  '검정색',
  '파랑색',
  '초록색',
  '하늘색',
  '빨강색',
  '주황색',
  '갈색',
  '밝은회색',
  '회색',
  '밝은파랑',
  '연두색',
  '밝은하늘',
  '밝은빨강',
  '밝은주황',
  '노란색',
  '흰색'
]
type Palette = [number, number]

interface Props {
  palette: Palette
  theme: ThemeName
  onChange: (value: Palette) => void
  onClose: () => void
}

export default function Colors({ palette, theme, onChange, onClose }: Props) {
  const [field, setField] = useState(0)
  const [choice, setChoice] = useState<number>()
  const dialog = useRef<HTMLDivElement>(null)
  const preview: Palette = [...palette]
  if (choice !== undefined) preview[field] = choice
  useEffect(() => {
    const active =
      dialog.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')
    active?.focus({ preventScroll: true })
    active?.scrollIntoView?.({ block: 'nearest' })
  }, [choice, field])

  function keydown(event: KeyboardEvent) {
    const delta =
      event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (delta) {
      event.preventDefault()
      if (choice === undefined) setField(1 - field)
      else setChoice((choice + delta + names.length) % names.length)
    }
  }

  const close = () => (choice === undefined ? onClose() : setChoice(undefined))
  return (
    <Modal
      show
      className="dos-dialog color-picker"
      backdropClassName="dos-backdrop"
      animation={false}
      restoreFocus={false}
      aria-label="색깔 고르기"
      onHide={close}
    >
      <div ref={dialog} onKeyDown={keydown}>
        <section className="color-which">
          <div>색깔 고르기</div>
          {['글자색　바꿈', '배경색　바꿈'].map((name, i) => (
            <button
              key={name}
              tabIndex={choice === undefined && field === i ? 0 : -1}
              className={field === i ? 'active' : ''}
              onClick={() => {
                setField(i)
                setChoice(palette[i])
              }}
            >
              {name}
            </button>
          ))}
        </section>
        <section className="color-preview">
          <button
            title="돌아가기"
            onClick={onClose}
            style={{
              color: THEMES[theme][preview[0]],
              background: THEMES[theme][preview[1]]
            }}
          >
            글자
          </button>
        </section>
        {choice !== undefined && (
          <section className="color-list">
            {names.map((name, i) => (
              <button
                key={name}
                tabIndex={choice === i ? 0 : -1}
                className={choice === i ? 'active' : ''}
                onPointerMove={(event) => {
                  if (event.pointerType === 'mouse') setChoice(i)
                }}
                onClick={() => {
                  const next: Palette = [...palette]
                  next[field] = i
                  onChange(next)
                  setChoice(undefined)
                }}
              >
                {name}
              </button>
            ))}
          </section>
        )}
        <button className="color-close" onClick={onClose}>
          빠짐
        </button>
      </div>
    </Modal>
  )
}
