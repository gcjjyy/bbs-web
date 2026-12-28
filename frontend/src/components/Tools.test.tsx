import { act, fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import Tools from './Tools'
import { sendTerminalInput } from '../terminal/network'

vi.mock('../terminal/network', () => ({ sendTerminalInput: vi.fn(() => true) }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
})

test('macro defaults to the terminal until assigned, then sends CR and pauses per dollar sign', () => {
  const props = { onClose: vi.fn(), blocked: false }
  const { rerender } = render(<Tools panel="macro" {...props} />)
  const trigger = () => fireEvent.keyDown(window, { key: 'F1', altKey: true })
  fireEvent.change(screen.getByLabelText('ALT-F1'), {
    target: { value: 'go!$$list!' }
  })
  fireEvent.change(screen.getByLabelText('SHT-F10'), {
    target: { value: '이야기' }
  })
  trigger()
  expect(sendTerminalInput).not.toHaveBeenCalled()
  rerender(<Tools panel={null} {...props} />)
  expect(fireEvent.keyDown(window, { key: 'F2', altKey: true })).toBe(true)
  expect(trigger()).toBe(false)
  expect(sendTerminalInput).toHaveBeenCalledWith('go\r')
  vi.advanceTimersByTime(1999)
  expect(sendTerminalInput).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(1)
  expect(sendTerminalInput).toHaveBeenLastCalledWith('list\r')
  fireEvent.keyDown(window, { key: 'F10', shiftKey: true })
  expect(sendTerminalInput).toHaveBeenLastCalledWith('이야기')
  trigger()
  rerender(<Tools {...props} panel={null} blocked />)
  vi.advanceTimersByTime(2000)
  trigger()
  expect(sendTerminalInput).toHaveBeenCalledTimes(4)
})

test('a named reminder fires once at the next local time, including midnight', () => {
  vi.setSystemTime(new Date(2026, 3, 5, 23, 59, 59))
  const props = { onClose: vi.fn(), blocked: false }
  const { rerender } = render(<Tools panel="alarm" {...props} />)
  fireEvent.change(screen.getByLabelText('약속 1 이름'), {
    target: { value: '쉬는 시간' }
  })
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape', keyCode: 27 })
  expect(props.onClose).toHaveBeenCalledOnce()
  rerender(<Tools panel={null} {...props} />)
  act(() => vi.advanceTimersByTime(999))
  expect(screen.queryByRole('alert')).toBeNull()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.getByRole('alert')).toHaveTextContent('쉬는 시간')
  fireEvent.click(screen.getByText('확인'))
  act(() => vi.advanceTimersByTime(86400000))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('yard composes locally, preserves IME Enter and sends only on confirmation', () => {
  render(<Tools panel="yard" onClose={vi.fn()} blocked={false} />)
  const input = screen.getByLabelText('보낼 글')
  fireEvent.change(input, { target: { value: '가\n나' } })
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
  fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
  fireEvent.keyDown(input, { key: 'F4' })
  fireEvent.click(screen.getByText('┌'))
  fireEvent.keyDown(input, { key: 'F9' })
  fireEvent.click(screen.getByText('一'))
  fireEvent.keyDown(input, { key: 't', code: 'KeyT', altKey: true })
  fireEvent.change(screen.getByLabelText('덧말'), { target: { value: '끝' } })
  expect(sendTerminalInput).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('보내기'))
  expect(sendTerminalInput).toHaveBeenCalledWith('가\r나┌一끝\r')
  expect(input).toHaveValue('')
})

test('yard keeps an unsent draft after a disconnection', () => {
  vi.mocked(sendTerminalInput).mockReturnValueOnce(false)
  render(<Tools panel="yard" onClose={vi.fn()} blocked={false} />)
  const input = screen.getByLabelText('보낼 글')
  fireEvent.change(input, { target: { value: '보낼 내용' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input).toHaveValue('보낼 내용')
  expect(screen.getByRole('alert')).toHaveTextContent('보내지 못했습니다')
})
