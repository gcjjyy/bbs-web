import DosDialog from './DosDialog'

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
  const action = onDownload ? '다운로드' : '업로드'
  return (
    <DosDialog
      title={onDownload ? '파일 받기' : '파일 보내기'}
      size="transfer"
      onExited={onExited}
      show={show}
      onHide={finished ? onClose : onCancel}
    >
      <div className="dos-transfer-body">
        <div className="dos-protocol">
          통신 규약 <span>ZMODEM</span>
        </div>
        <div className="dos-transfer-status" role="status">
          {diagText}
        </div>
        <div className="dos-meter">
          <div
            role="progressbar"
            aria-label={action + ' 진행률'}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressLabel ? progressNow : undefined}
          >
            <div style={{ width: progressNow + '%' }} />
          </div>
          <span>{progressLabel || '···'}</span>
        </div>
        {progress && <div className="dos-transfer-detail">{progress}</div>}
      </div>
      <div className="dos-actions" key={finished ? 'finished' : 'active'}>
        {finished ? (
          <>
            {onDownload && (
              <button type="button" autoFocus onClick={onDownload}>
                다운로드 <kbd aria-hidden="true">Enter</kbd>
              </button>
            )}
            <button type="button" autoFocus={!onDownload} onClick={onClose}>
              {onDownload ? '닫기' : '확인'}{' '}
              <kbd aria-hidden="true">{onDownload ? 'Esc' : 'Enter'}</kbd>
            </button>
          </>
        ) : (
          <button type="button" onClick={onCancel}>
            전송 취소 <kbd aria-hidden="true">Esc</kbd>
          </button>
        )}
      </div>
    </DosDialog>
  )
}

export default TransferModal
