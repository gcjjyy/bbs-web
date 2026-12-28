import { render, screen, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import HostModal from './HostModal'

const target = { addr: 'one.example', port: 9000 }
const second = { addr: 'two.example', port: 23 }
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => localStorage.clear())

test('saves, selects and deletes a favorite across mounts', () => {
  const onConnect = vi.fn()
  const { unmount } = render(
    <HostModal show target={target} onConnect={onConnect} onCancel={vi.fn()} />
  )
  click('즐겨찾기 추가')
  unmount()
  render(
    <HostModal show target={second} onConnect={onConnect} onCancel={vi.fn()} />
  )
  click('one.example:9000')
  click('접속')
  expect(onConnect).toHaveBeenCalledWith(target)
  click('즐겨찾기 삭제')
  expect(screen.queryByRole('button', { name: 'one.example:9000' })).toBeNull()
})

test('a URL or invalid port never changes the active session', () => {
  const onConnect = vi.fn()
  render(
    <HostModal show target={target} onConnect={onConnect} onCancel={vi.fn()} />
  )
  const host = screen.getByLabelText('호스트')
  fireEvent.change(host, { target: { value: 'https://example.com/' } })
  click('접속')
  expect(screen.getByRole('alert')).toBeVisible()
  fireEvent.change(host, { target: { value: 'bbs.example' } })
  fireEvent.change(screen.getByLabelText('포트'), {
    target: { value: '65536' }
  })
  click('접속')
  expect(onConnect).not.toHaveBeenCalled()
})

test('shows configured targets when a whitelist is active', () => {
  const onConnect = vi.fn()
  render(
    <HostModal
      show
      target={target}
      allowedTargets={[target, second]}
      onConnect={onConnect}
      onCancel={vi.fn()}
    />
  )
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'two.example:23' }
  })
  click('접속')
  expect(onConnect).toHaveBeenCalledWith(second)
})

test('opens a keyboard-driven phone book and toggles the current entry with F2', () => {
  render(
    <HostModal show target={target} onConnect={vi.fn()} onCancel={vi.fn()} />
  )
  const dialog = screen.getByRole('dialog', { name: '전화 걸기' })
  expect(dialog).toHaveClass('show')
  expect(dialog).not.toHaveClass('fade')
  const host = screen.getByLabelText('호스트')
  expect(host).toHaveFocus()
  fireEvent.keyDown(host, { key: 'F2' })
  expect(screen.getByRole('button', { name: '즐겨찾기 삭제' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'one.example:9000' })).toBeVisible()
  fireEvent.keyDown(host, { key: 'F2' })
  expect(screen.getByRole('button', { name: '즐겨찾기 추가' })).toBeVisible()
})

test('renames an old bookmark and dials it by keyboard or double click', () => {
  localStorage.setItem('bbs.favorites', JSON.stringify([second]))
  const onConnect = vi.fn()
  render(
    <HostModal show target={target} onConnect={onConnect} onCancel={vi.fn()} />
  )
  fireEvent.keyDown(screen.getByLabelText('호스트'), { key: 'ArrowUp' })
  const row = screen.getByRole('button', { name: 'two.example:23' })
  expect(row).toHaveFocus()
  expect(row).toHaveAttribute('aria-pressed', 'true')
  fireEvent.change(screen.getByLabelText('이름'), {
    target: { value: '두 번째' }
  })
  click('즐겨찾기 수정')
  expect(row).toHaveTextContent('두 번째')
  fireEvent.keyDown(row, { key: 'Enter' })
  fireEvent.doubleClick(row)
  expect(onConnect.mock.calls).toEqual([[second], [second]])
})
