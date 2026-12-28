import { useRef, type ReactNode } from 'react'
import { Modal } from 'react-bootstrap'

type DosDialogProps = {
  show: boolean
  title: string
  children: ReactNode
  onHide: () => void
  onExited?: () => void
  size?: 'message' | 'phonebook' | 'transfer' | 'find' | 'save'
}

export default function DosDialog({
  show,
  title,
  onHide,
  onExited,
  size = 'message',
  children
}: DosDialogProps) {
  // Without a fade, react-bootstrap also fires onExited on the initial hidden
  // render. Only return focus after a dialog was actually opened.
  const opened = useRef(false)
  const prompt = size === 'find' || size === 'save'

  return (
    <Modal
      className={'dos-dialog dos-' + size + (prompt ? ' dos-prompt' : '')}
      show={show}
      animation={false}
      centered
      backdrop={size === 'phonebook' || prompt}
      backdropClassName="dos-backdrop"
      restoreFocus={false}
      aria-label={title}
      onHide={onHide}
      onShow={() => {
        opened.current = true
      }}
      onExited={() => {
        if (opened.current) onExited?.()
        opened.current = false
      }}
    >
      {size !== 'phonebook' && !prompt && (
        <div className="dos-title">{title}</div>
      )}
      {children}
    </Modal>
  )
}
