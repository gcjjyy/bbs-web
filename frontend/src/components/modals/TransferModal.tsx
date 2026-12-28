import { useId } from 'react'
import { Button, Modal, ProgressBar } from 'react-bootstrap'

export interface TransferModalProps {
  onExited?: () => void
  show: boolean
  diagText: string
  progress: string
  progressNow: number
  progressLabel: string
  finished: boolean
  onClose: () => void
  onCancel: () => void
}

function TransferModal({
  onExited,
  show,
  diagText,
  progress,
  progressNow,
  progressLabel,
  finished,
  onClose,
  onCancel,
  onDownload
}: TransferModalProps & { onDownload?: () => void }) {
  const titleId = useId()
  const action = onDownload ? '다운로드' : '업로드'
  return (
    <Modal
      onExited={onExited}
      show={show}
      backdrop="static"
      centered
      onHide={finished ? onClose : onCancel}
      aria-labelledby={titleId}
    >
      <Modal.Header>
        <Modal.Title id={titleId}>파일 {action}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className="text-break" role="status">
          {diagText}
        </p>
        <ProgressBar
          aria-label={`${action} 진행률`}
          animated={!finished}
          now={progressNow}
          label={progressLabel}
        />
        {progress && <div className="small mt-2">{progress}</div>}
      </Modal.Body>
      <Modal.Footer>
        {finished ? (
          <>
            <Button
              variant={onDownload ? 'secondary' : 'primary'}
              onClick={onClose}
            >
              {onDownload ? '닫기' : '확인'}
            </Button>
            {onDownload && <Button onClick={onDownload}>다운로드</Button>}
          </>
        ) : (
          <Button variant="secondary" onClick={onCancel}>
            전송 취소
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  )
}

export default TransferModal
