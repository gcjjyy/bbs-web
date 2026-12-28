import { render, screen, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import {
  DownloadModal,
  FileSelectModal,
  FindModal,
  NotificationModal,
  SaveModal
} from './index'

test('screen save selects the dated DOS filename and accepts a new one', () => {
  const save = vi.fn()
  const close = vi.fn()
  render(<SaveModal show onClose={close} onSave={save} />)
  const name = screen.getByRole<HTMLInputElement>('textbox', {
    name: '파일 이름'
  })
  expect(name).toHaveFocus()
  expect(name.value).toMatch(/^I\d{4}\.CHA$/)
  expect(name.selectionStart).toBe(0)
  expect(name.selectionEnd).toBe(name.value.length)
  fireEvent.change(name, { target: { value: '   ' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(save).not.toHaveBeenCalled()
  fireEvent.change(name, { target: { value: '통신 화면.txt' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(save).toHaveBeenCalledWith('통신 화면.txt')
  expect(close).not.toHaveBeenCalled()
})

test('the find prompt clears a miss with Ctrl-Y and retains the next match', () => {
  const props = {
    onFind: vi.fn((query: string) => query === '도스박물관'),
    onHide: vi.fn(),
    onExited: vi.fn()
  }
  const { rerender } = render(<FindModal show {...props} />)
  const input = screen.getByRole('textbox', { name: '찾을 글월' })
  fireEvent.change(input, { target: { value: '다른 글월' } })
  fireEvent.click(screen.getByRole('button', { name: '찾기' }))
  expect(screen.getByRole('alert')).toHaveTextContent('찾는 글월이 없습니다.')
  fireEvent.keyDown(input, { key: 'y', ctrlKey: true })
  expect(input).toHaveValue('')
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.change(input, { target: { value: '도스박물관' } })
  fireEvent.click(screen.getByRole('button', { name: '찾기' }))
  expect(props.onHide).toHaveBeenCalledOnce()
  rerender(<FindModal show={false} {...props} />)
  rerender(<FindModal show {...props} />)
  expect(screen.getByRole('textbox', { name: '찾을 글월' })).toHaveValue(
    '도스박물관'
  )
})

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
