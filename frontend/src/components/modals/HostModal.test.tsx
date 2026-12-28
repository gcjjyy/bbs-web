import { render, screen, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import HostModal from './HostModal'

const target = { addr: 'one.example', port: 9000 }
const second = { addr: 'two.example', port: 23 }
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const press = (key: string) =>
  fireEvent.keyDown(document.activeElement!, { key })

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
  click('주소')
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
  press('a')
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
  expect(screen.getByRole('button', { name: 'one.example:9000' })).toHaveFocus()
  press('F2')
  expect(screen.getByRole('button', { name: '즐겨찾기 삭제' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'one.example:9000' })).toBeVisible()
  press('F2')
  expect(screen.getByRole('button', { name: '즐겨찾기 추가' })).toBeVisible()
})

test('renames an old bookmark and dials it by keyboard or double click', () => {
  localStorage.setItem('bbs.favorites', JSON.stringify([second]))
  const onConnect = vi.fn()
  render(
    <HostModal show target={target} onConnect={onConnect} onCancel={vi.fn()} />
  )
  press('ArrowUp')
  const row = () => screen.getByRole('button', { name: 'two.example:23' })
  expect(row()).toHaveFocus()
  expect(row()).toHaveAttribute('aria-pressed', 'true')
  press('e')
  expect(screen.getByLabelText('이름')).toHaveFocus()
  fireEvent.change(screen.getByLabelText('이름'), {
    target: { value: '두 번째' }
  })
  click('즐겨찾기 수정')
  expect(row()).toHaveTextContent('두 번째')
  press('Enter')
  fireEvent.doubleClick(row())
  expect(onConnect.mock.calls).toEqual([[second], [second]])
})

test('inserts an arbitrary host and port without interpreting typed letters as commands', () => {
  const onConnect = vi.fn()
  render(
    <HostModal show target={target} onConnect={onConnect} onCancel={vi.fn()} />
  )
  press('i')
  const input = screen.getByLabelText('호스트')
  expect(input).toHaveFocus()
  expect(input).toHaveValue('')
  press('h')
  fireEvent.change(input, { target: { value: 'Next.Example' } })
  fireEvent.change(screen.getByLabelText('이름'), { target: { value: '다음' } })
  fireEvent.change(screen.getByLabelText('포트'), { target: { value: '8123' } })
  click('저장')
  expect(
    screen.getByRole('button', { name: 'next.example:8123' })
  ).toHaveTextContent('다음')
  press('Enter')
  expect(onConnect).toHaveBeenCalledWith({ addr: 'next.example', port: 8123 })
})

test('pages ten rows, finds an alias, and returns from help to the selection', () => {
  const favorites = Array.from({ length: 12 }, (_, i) => ({
    addr: 'x' + i + '.example',
    name: '이름' + i,
    port: 23
  }))
  localStorage.setItem('bbs.favorites', JSON.stringify(favorites))
  render(
    <HostModal show target={target} onConnect={vi.fn()} onCancel={vi.fn()} />
  )
  press('Home')
  press('PageDown')
  expect(screen.getByRole('button', { name: 'x10.example:23' })).toHaveFocus()
  click('찾기')
  const input = screen.getByLabelText('찾을 이름이나 주소')
  expect(input).toHaveFocus()
  fireEvent.change(input, { target: { value: '이름3' } })
  click('찾기')
  expect(screen.getByRole('button', { name: 'x3.example:23' })).toHaveFocus()
  press('h')
  expect(screen.getByText(/전화 걸기.*Enter/)).toBeVisible()
  click('취소')
  expect(screen.getByRole('button', { name: 'x3.example:23' })).toHaveFocus()
})
