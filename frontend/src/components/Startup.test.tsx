import { act, fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import Startup from './Startup'

const props = {
  about: false,
  crt: false,
  onClose: vi.fn()
}
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

beforeEach(() => {
  vi.useFakeTimers()
  props.onClose.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('loads the text logo before the two monitors cycle through VGA colors', () => {
  render(<Startup {...props} />)
  expect(screen.getByText(/Kheun Sa Ram/)).toBeInTheDocument()
  expect(screen.queryByText('connected!')).toBeNull()
  advance(680)
  const desktop = screen.getByText('이야기 5,3')
  expect(desktop).toHaveAttribute('fill', '#0000aa')
  expect(screen.queryByText('이야기')).toBeNull()
  advance(55)
  expect(desktop).toHaveAttribute('fill', '#00aa00')
  advance(715)
  expect(desktop).toHaveAttribute('fill', '#ffff55')
  expect(screen.getByText('connected!')).toBeInTheDocument()
  expect(screen.getByText('이야기')).toHaveAttribute('fill', '#0000aa')
  advance(770)
  expect(screen.getByText('동시작업')).toBeInTheDocument()
  expect(screen.queryByText('셈틀통신 이야기 5,3')).toBeNull()
})

test('opens the card after the monitor sequence without typing a modem command', () => {
  render(<Startup {...props} />)
  advance(2500)
  expect(screen.queryByText(/^ATD/)).toBeNull()
  expect(screen.getByText('셈틀통신 이야기 5,3')).toBeInTheDocument()
  expect(screen.getByText('(저)도스박물관')).toBeInTheDocument()
  advance(1925)
  expect(props.onClose).not.toHaveBeenCalled()
  advance(250)
  expect(props.onClose).toHaveBeenCalledOnce()
})

test('one CRT layer covers the DOS logo, monitors and rotating title', () => {
  const { rerender } = render(<Startup {...props} crt />)
  const layer = screen.getByText(/Kheun Sa Ram/).closest('.crt')
  expect(layer).toBeInTheDocument()
  advance(1500)
  expect(screen.getByText('이야기 5,3').closest('.crt')).toBe(layer)
  advance(1000)
  const title = screen.getByText('셈틀통신 이야기 5,3')
  expect(title.closest('.crt')).toBe(layer)
  rerender(<Startup {...props} />)
  expect(title.closest('.crt')).toBeNull()
  expect(title).toBeInTheDocument()
})

test.each([false, true])(
  'the phone circles a stationary face in five steps (about=%s)',
  (about) => {
    const { container } = render(<Startup {...props} about={about} />)
    if (!about) advance(2365)
    const icon = (name: string) =>
      container.querySelector('[data-icon="' + name + '"]')
    const face = icon('caller')?.getAttribute('transform')
    expect(icon('phone')).toHaveAttribute('transform', 'translate(16 0)')
    for (const xy of ['64 0', '80 28', '40 40', '0 28', '16 0']) {
      advance(385)
      expect(icon('phone')).toHaveAttribute(
        'transform',
        'translate(' + xy + ')'
      )
      expect(icon('caller')).toHaveAttribute('transform', face)
    }
    if (about) advance(8000)
    expect(props.onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button'))
    expect(props.onClose).toHaveBeenCalledOnce()
  }
)

test('reduced motion shows the still reference pose and skips the loading effects', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { container } = render(<Startup {...props} />)
  expect(screen.getByText('셈틀통신 이야기 5,3')).toBeInTheDocument()
  const phone = container.querySelector('[data-icon=phone]')
  expect(phone).toHaveAttribute('transform', 'translate(64 0)')
  advance(1500)
  expect(phone).toHaveAttribute('transform', 'translate(64 0)')
  advance(500)
  expect(props.onClose).toHaveBeenCalledOnce()
})
