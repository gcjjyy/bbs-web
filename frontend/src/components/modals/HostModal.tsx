import { useEffect, useState, type FormEvent } from 'react'
import { Modal, Button, Form } from 'react-bootstrap'
import type { BBSTarget } from '../../terminal/network'

interface HostModalProps {
  onExited?: () => void
  show: boolean
  target?: BBSTarget
  allowedTargets?: BBSTarget[]
  onConnect: (target: BBSTarget) => void
  onCancel: () => void
}

const storageKey = 'bbs.favorites'
const address = ({ addr, port }: BBSTarget) => `${addr}:${port}`
const valid = (item: BBSTarget): boolean =>
  typeof item?.addr === 'string' &&
  item.addr.length <= 253 &&
  item.addr
    .split('.')
    .every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) &&
  (!/^[0-9.]+$/.test(item.addr) ||
    (item.addr.split('.').length === 4 &&
      item.addr
        .split('.')
        .every((x) => Number(x) <= 255 && String(Number(x)) === x))) &&
  Number.isInteger(item.port) &&
  item.port > 0 &&
  item.port <= 65535

function readFavorites(): BBSTarget[] {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(items)) return items.filter(valid)
  } catch {
    // Private browsing may disable storage.
  }
  return []
}

function HostModal({
  onExited,
  show,
  target,
  allowedTargets,
  onConnect,
  onCancel
}: HostModalProps) {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('')
  const [error, setError] = useState('')
  const [favorites, setFavorites] = useState(readFavorites)
  const choose = (item?: BBSTarget) => {
    setHost(item?.addr ?? '')
    setPort(String(item?.port ?? ''))
    setError('')
  }
  useEffect(() => {
    if (show) choose(target)
  }, [show, target?.addr, target?.port])

  const choice = { addr: host.trim().toLowerCase(), port: Number(port) }
  const matches = (item: BBSTarget) => address(item) === address(choice)
  const favorite = favorites.some(matches)
  const permitted = (item: BBSTarget) =>
    !allowedTargets ||
    allowedTargets.some((other) => address(other) === address(item))
  const check = () => {
    if (!valid(choice) || !/^\d{1,5}$/.test(port)) {
      setError('호스트 이름이나 IPv4 주소와 포트(1~65535)를 확인해주세요.')
      return false
    }
    if (!permitted(choice)) {
      setError('이 서버에서 허용된 주소를 선택해주세요.')
      return false
    }
    return true
  }
  const toggleFavorite = () => {
    if (!favorite && !check()) return
    const next = favorite
      ? favorites.filter((item) => !matches(item))
      : [...favorites, choice]
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setFavorites(next)
      setError('')
    } catch {
      setError('브라우저에 즐겨찾기를 저장할 수 없습니다.')
    }
  }
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (check()) onConnect(choice)
  }

  return (
    <Modal
      onExited={onExited}
      show={show}
      centered
      onHide={onCancel}
      restoreFocus={false}
    >
      <Modal.Header closeButton closeLabel="닫기">
        호스트 변경
      </Modal.Header>
      <Form onSubmit={handleSubmit} noValidate>
        <Modal.Body>
          {allowedTargets && (
            <Form.Group className="mb-3" controlId="allowed">
              <Form.Label>접속 가능한 BBS</Form.Label>
              <Form.Select
                value={address(choice)}
                onChange={(e) =>
                  choose(
                    allowedTargets.find((t) => address(t) === e.target.value)
                  )
                }
              >
                {allowedTargets.map((item) => (
                  <option key={address(item)}>{address(item)}</option>
                ))}
              </Form.Select>
            </Form.Group>
          )}
          <div className="host-fields">
            <Form.Group controlId="hostModalHost">
              <Form.Label>호스트</Form.Label>
              <Form.Control
                value={host}
                autoFocus={!allowedTargets}
                readOnly={!!allowedTargets}
                autoComplete="off"
                onChange={(e) => setHost(e.target.value)}
              />
            </Form.Group>
            <Form.Group controlId="hostModalPort">
              <Form.Label>포트</Form.Label>
              <Form.Control
                type="number"
                value={port}
                readOnly={!!allowedTargets}
                autoComplete="off"
                onChange={(e) => setPort(e.target.value)}
              />
            </Form.Group>
            <Button
              type="button"
              onClick={toggleFavorite}
              variant="outline-warning"
              aria-label={favorite ? '즐겨찾기 삭제' : '즐겨찾기 추가'}
              aria-pressed={favorite}
            >
              <i className={favorite ? 'bi bi-star-fill' : 'bi bi-star'} />
            </Button>
          </div>
          {favorites.some(permitted) && (
            <div className="mt-3">
              즐겨찾기
              <div className="d-flex flex-wrap gap-2 mt-1">
                {favorites.filter(permitted).map((item) => (
                  <Button
                    type="button"
                    key={address(item)}
                    variant="outline-secondary"
                    onClick={() => choose(item)}
                  >
                    {address(item)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {error && (
            <div role="alert" className="text-danger mt-2">
              {error}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
          <Button type="submit">접속</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  )
}
export default HostModal
