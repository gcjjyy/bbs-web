import DosDialog from './DosDialog'

interface FileSelectModalProps {
  onExited?: () => void
  show: boolean
  onSelect: () => void
  onCancel: () => void
}

function FileSelectModal({
  onExited,
  show,
  onSelect,
  onCancel
}: FileSelectModalProps) {
  return (
    <DosDialog
      title="파일 보내기"
      onExited={onExited}
      show={show}
      onHide={onCancel}
    >
      <div className="dos-message">보낼 파일을 고르십시오.</div>
      <div className="dos-actions">
        <button type="button" autoFocus onClick={onSelect}>
          파일 선택 <kbd aria-hidden="true">Enter</kbd>
        </button>
        <button type="button" onClick={onCancel}>
          취소 <kbd aria-hidden="true">Esc</kbd>
        </button>
      </div>
    </DosDialog>
  )
}

export default FileSelectModal
