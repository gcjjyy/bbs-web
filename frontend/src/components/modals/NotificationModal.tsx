import DosDialog from './DosDialog'

interface NotificationModalProps {
  onExited?: () => void
  show: boolean
  title: string
  text: string
  onClose: () => void
}

function NotificationModal({
  onExited,
  show,
  title,
  text,
  onClose
}: NotificationModalProps) {
  return (
    <DosDialog title={title} onExited={onExited} show={show} onHide={onClose}>
      <div className="dos-message">{text}</div>
      <div className="dos-actions">
        <button type="button" autoFocus onClick={onClose}>
          확인 <kbd aria-hidden="true">Enter</kbd>
        </button>
      </div>
    </DosDialog>
  )
}

export default NotificationModal
