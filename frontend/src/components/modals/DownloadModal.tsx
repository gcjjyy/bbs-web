import TransferModal, { type TransferModalProps } from './TransferModal'

interface DownloadModalProps extends TransferModalProps {
  onDownload: () => void
}

function DownloadModal(props: DownloadModalProps) {
  return <TransferModal {...props} />
}

export default DownloadModal
