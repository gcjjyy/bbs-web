import { Dropdown } from 'react-bootstrap'
import { DISPLAYS } from '../constants/terminalConfig'
import type { ThemeName } from '../themes'

export type Zoom = 'fit' | '1' | '2'

interface NavigationProps {
  display: ThemeName
  zoom: Zoom
  crt: boolean
  fullscreen: boolean
  selected: boolean
  onDisplaySelect: (name: ThemeName) => void
  onZoom: (zoom: Zoom) => void
  onCrt: () => void
  onFullscreen: () => void
  onCopyToClipboard: () => void
  onHostChange: () => void
}

function Navigation(props: NavigationProps) {
  const copyLabel = props.selected ? '선택 영역 복사' : '화면 갈무리'
  const fullLabel = props.fullscreen ? '전체화면 종료' : '전체화면'
  return (
    <nav className="toolbar" aria-label="터미널 도구">
      <h1>
        <i className="bi bi-terminal-fill" aria-hidden="true" /> 도스 박물관{' '}
        <span>BBS</span>
      </h1>
      <Dropdown align="end">
        <Dropdown.Toggle
          variant="link"
          title="화면 설정"
          aria-label="화면 설정"
        >
          <i className="bi bi-display" /> <span>{props.display}</span>
        </Dropdown.Toggle>
        <Dropdown.Menu>
          <Dropdown.Header>테마</Dropdown.Header>
          {DISPLAYS.map((name) => (
            <Dropdown.Item
              key={name}
              active={props.display === name}
              onClick={() => props.onDisplaySelect(name)}
            >
              {name}
            </Dropdown.Item>
          ))}
          <Dropdown.Divider />
          <Dropdown.Header>화면 배율</Dropdown.Header>
          {(['fit', '1', '2'] as const).map((value) => (
            <Dropdown.Item
              key={value}
              active={value === props.zoom}
              onClick={() => props.onZoom(value)}
            >
              {value === 'fit' ? '화면에 맞춤' : value + '배'}
            </Dropdown.Item>
          ))}
          <Dropdown.Divider />
          <Dropdown.Item
            as="button"
            onClick={props.onCrt}
            aria-pressed={props.crt}
          >
            CRT 효과{' '}
            <i
              className={'float-end bi bi-toggle-' + (props.crt ? 'on' : 'off')}
            />
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown>
      <button
        title={copyLabel}
        aria-label={copyLabel}
        onClick={props.onCopyToClipboard}
        className={props.selected ? 'active' : ''}
      >
        <i className="bi bi-copy" />
      </button>
      <button
        title="호스트 변경"
        aria-label="호스트 변경"
        onClick={props.onHostChange}
      >
        <i className="bi bi-hdd-network" />
      </button>
      <button
        title={fullLabel}
        aria-label={fullLabel}
        onClick={props.onFullscreen}
      >
        <i className={'bi bi-fullscreen' + (props.fullscreen ? '-exit' : '')} />
      </button>
    </nav>
  )
}
export default Navigation
