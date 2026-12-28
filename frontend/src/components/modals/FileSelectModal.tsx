import { Modal, Button } from 'react-bootstrap'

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
    <Modal
      onExited={onExited}
      show={show}
      backdrop="static"
      centered
      onHide={onCancel}
      aria-labelledby="file-select-title"
    >
      <Modal.Header closeButton closeLabel="업로드 취소">
        <Modal.Title id="file-select-title">파일 업로드</Modal.Title>
      </Modal.Header>
      <Modal.Body>업로드할 파일을 선택해 주세요.</Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button onClick={onSelect}>파일 선택</Button>
      </Modal.Footer>
    </Modal>
  )
}

export default FileSelectModal
