import { render, screen, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import { DownloadModal, FileSelectModal, NotificationModal } from './index'

test('file selection focuses the default action and Esc cancels once', () => {
  const cancel = vi.fn()
  render(<FileSelectModal show onSelect={vi.fn()} onCancel={cancel} />)
  expect(screen.getByRole('button', { name: '파일 선택' })).toHaveFocus()
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape', keyCode: 27 })
  expect(cancel).toHaveBeenCalledOnce()
})

test('download progress keeps the byte counts readable until save is available', () => {
  const props = {
    show: true,
    diagText: '수신 중',
    progress: '2 KB / 4 KB',
    progressNow: 50,
    progressLabel: '50%',
    finished: false,
    onClose: vi.fn(),
    onCancel: vi.fn(),
    onDownload: vi.fn()
  }
  const { rerender } = render(<DownloadModal {...props} />)
  expect(
    screen.getByRole('progressbar', { name: '다운로드 진행률' })
  ).toHaveAttribute('aria-valuenow', '50')
  expect(screen.getByText('2 KB / 4 KB')).toBeVisible()
  expect(screen.queryByRole('button', { name: '다운로드' })).toBeNull()
  rerender(
    <DownloadModal {...props} finished progressNow={100} progressLabel="100%" />
  )
  const save = screen.getByRole('button', { name: '다운로드' })
  expect(save).toHaveFocus()
  fireEvent.click(save)
  expect(props.onDownload).toHaveBeenCalledOnce()
})

test('notifications have a title and restore focus exactly once on close', () => {
  const exit = vi.fn()
  const props = {
    title: '갈무리',
    text: '화면을 복사했습니다.',
    onClose: vi.fn(),
    onExited: exit
  }
  const { rerender } = render(<NotificationModal {...props} show={false} />)
  expect(exit).not.toHaveBeenCalled()
  rerender(<NotificationModal {...props} show />)
  expect(screen.getByRole('dialog', { name: '갈무리' })).toBeVisible()
  expect(screen.getByRole('button', { name: '확인' })).toHaveFocus()
  rerender(<NotificationModal {...props} show={false} />)
  expect(exit).toHaveBeenCalledOnce()
})
