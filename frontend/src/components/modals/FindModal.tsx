import { useRef, useState, type FormEvent } from 'react'
import DosDialog from './DosDialog'

interface FindModalProps {
  show: boolean
  onHide: () => void
  onExited: () => void
  onFind: (query: string) => boolean
}

export default function FindModal({
  show,
  onHide,
  onExited,
  onFind
}: FindModalProps) {
  const [query, setQuery] = useState('')
  const [missing, setMissing] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (query && onFind(query)) {
      onHide()
      return
    }
    setMissing(Boolean(query))
    input.current?.focus()
    input.current?.select()
  }

  return (
    <DosDialog
      title="글월 찾기"
      size="find"
      show={show}
      onHide={onHide}
      onExited={() => {
        setMissing(false)
        onExited()
      }}
    >
      <form onSubmit={submit}>
        <div className="prompt-caption">
          <span>
            찾을 글월을 적으시고, 다 적었으면 Enter 글쇠를 눌러 주세요.　^Y는
            지움
          </span>
        </div>
        <div className="prompt-line">
          <input
            aria-label="찾을 글월"
            ref={input}
            autoFocus
            placeholder=" "
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onKeyDown={(event) => {
              if (event.ctrlKey && event.key.toLowerCase() === 'y') {
                event.preventDefault()
                setQuery('')
                setMissing(false)
              }
            }}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setQuery(event.target.value)
              setMissing(false)
            }}
          />
        </div>
        {missing && (
          <div role="alert" className="dos-find-error">
            찾는 글월이 없습니다.
          </div>
        )}
        <div className="dos-actions">
          <button type="submit">
            찾기 <kbd aria-hidden="true">Enter</kbd>
          </button>
          <button type="button" onClick={onHide}>
            취소 <kbd aria-hidden="true">Esc</kbd>
          </button>
        </div>
      </form>
    </DosDialog>
  )
}
