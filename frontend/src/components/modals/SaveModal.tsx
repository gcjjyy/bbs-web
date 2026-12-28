import type { FormEvent } from 'react'
import DosDialog from './DosDialog'

interface SaveModalProps {
  show: boolean
  onClose: () => void
  onSave: (filename: string) => void
}

function screenFilename() {
  const today = new Date()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return 'I' + month + day + '.CHA'
}

export default function SaveModal({ show, onClose, onSave }: SaveModalProps) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const filename = new FormData(event.currentTarget).get('filename')
    if (typeof filename === 'string' && filename.trim()) onSave(filename.trim())
    else event.currentTarget.querySelector('input')?.focus()
  }

  return (
    <DosDialog title="화면 저장" size="save" show={show} onHide={onClose}>
      <form onSubmit={submit}>
        <div className="prompt-caption">이 화면을 저장할 파일 이름은 ?</div>
        <div className="prompt-line">
          <input
            aria-label="파일 이름"
            name="filename"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            defaultValue={screenFilename()}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
        <div className="dos-actions">
          <button type="submit">
            저장 <kbd aria-hidden="true">Enter</kbd>
          </button>
          <button type="button" onClick={onClose}>
            취소 <kbd aria-hidden="true">Esc</kbd>
          </button>
        </div>
      </form>
    </DosDialog>
  )
}
