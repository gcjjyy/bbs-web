import { vi } from 'vitest'
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen
} from '@testing-library/react'
import { TextDecoder, TextEncoder } from 'node:util'
import { terminalState } from '../terminal/state'
import {
  CANFC32,
  ZRQINIT,
  ZRINIT,
  ZRPOS,
  ZCRCW,
  ZDATA,
  ZEOF,
  ZFILE,
  ZFIN,
  ZSKIP,
  encodeBinaryHeader32,
  encodeCancelSequence,
  encodeDataSubpacket32,
  encodeHexHeader
} from '../zmodem'
import DownloadModal from '../components/modals/DownloadModal'
import useZmodem from './useZmodem'

const download = encodeHexHeader(ZRQINIT)
const upload = encodeHexHeader(ZRINIT, CANFC32 << 24)

beforeEach(() => {
  vi.stubGlobal('TextDecoder', TextDecoder)
  vi.stubGlobal('TextEncoder', TextEncoder)
})

afterEach(() => {
  terminalState.io = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const notify = vi.fn()
  const focus = vi.fn()
  const emit = vi.fn()
  const socket = { connected: true, emit, timeout: vi.fn().mockReturnThis() }
  terminalState.io = socket as unknown as typeof terminalState.io
  const { result, unmount } = renderHook(() => useZmodem(notify, focus))
  const process = (data: Uint8Array) => {
    let consumed = false
    act(() => {
      consumed = result.current.processIncomingData(data.slice().buffer)
    })
    return consumed
  }
  const text = (value: string) => process(new TextEncoder().encode(value))
  return { result, unmount, process, text, emit, socket, focus, notify }
}

describe('ZMODEM session lifecycle', () => {
  it('ignores ordinary text and damaged headers', () => {
    const { result, text, process, emit } = setup()
    expect(text('Item B0100')).toBe(false)
    expect(text('rz\rB00000000000000')).toBe(false)
    const damaged = upload.slice()
    damaged[17] ^= 1
    expect(process(damaged)).toBe(false)
    expect(result.current.isZmodemActive()).toBe(false)
    expect(emit).not.toHaveBeenCalled()
  })

  it('detects a full header split across events and clears the trigger tail', () => {
    const { result, process, emit, text } = setup()
    expect(process(download.slice(0, 8))).toBe(false)
    expect(process(download.slice(8))).toBe(true)
    expect(result.current.state.rzDiag).toBe(true)
    expect(emit).toHaveBeenCalledTimes(1)
    act(() => result.current.cancelTransfer())
    expect(process(download.slice(8))).toBe(false)
    expect(text('normal output')).toBe(false)
    expect(result.current.state.rzDiag).toBe(false)
    expect(emit).toHaveBeenCalledWith('data', encodeCancelSequence())
    expect(emit).toHaveBeenCalledWith('zmodem-cancel')
    expect(emit).not.toHaveBeenCalledWith('zmodem-end')
  })

  it.each([upload, download])(
    'sends only the bridge cancellation event on remote abort',
    (init) => {
      const { process, emit, result } = setup()
      process(init)
      emit.mockClear()
      process(encodeCancelSequence())
      expect(emit.mock.calls).toEqual([['zmodem-cancel']])
      expect(result.current.isZmodemActive()).toBe(false)
    }
  )

  it('closes a skipped upload with ZFIN and tells the user which file was skipped', async () => {
    const { process, emit, result, notify } = setup()
    process(upload)
    await act(() => result.current.startUpload([new File([], 'skip.txt')]))
    emit.mockClear()
    process(encodeHexHeader(ZSKIP))
    expect(emit).toHaveBeenCalledExactlyOnceWith('data', encodeHexHeader(ZFIN))
    expect(result.current.isZmodemActive()).toBe(true)
    process(encodeHexHeader(ZFIN))
    expect(emit.mock.calls.slice(1)).toEqual([
      ['data', new Uint8Array([0x4f, 0x4f])],
      ['zmodem-end']
    ])
    expect(result.current.isZmodemActive()).toBe(false)
    expect(result.current.state.szFinished).toBe(false)
    expect(notify).toHaveBeenCalledWith(
      '업로드 건너뜀',
      expect.stringContaining('skip.txt')
    )
  })

  it('restores terminal output after disconnect without sending to the new session', () => {
    const { result, process, emit, text } = setup()
    process(download)
    emit.mockClear()
    act(() => result.current.resetTransfer())
    expect(text('login')).toBe(false)
    expect(result.current.isZmodemActive()).toBe(false)
    expect(emit).not.toHaveBeenCalled()
  })

  it('can cancel pending selection and ignores a late native file callback', async () => {
    const { result, process, emit } = setup()
    process(upload)
    expect(result.current.state.szFileSelectDiag).toBe(true)
    act(() => result.current.closeFileSelectDialog())
    act(() => result.current.cancelTransfer())
    expect(emit).toHaveBeenCalledWith('zmodem-cancel')
    expect(emit).not.toHaveBeenCalledWith('zmodem-end')
    emit.mockClear()
    await act(() => result.current.startUpload([new File([], 'late')]))
    expect(emit).not.toHaveBeenCalled()
  })

  it('clears the active sender and pending preparation on reconnect', async () => {
    const { result, process, emit } = setup()
    process(upload)
    let resolve!: (response: Response) => void
    const pending = new Promise<Response>((done) => {
      resolve = done
    })
    const fetch = vi.fn().mockReturnValue(pending)
    vi.stubGlobal('fetch', fetch)
    await act(async () => {
      const task = result.current.startUpload([new File([], '한글')])
      result.current.resetTransfer()
      resolve({ ok: true, json: async () => ({ encoded: [1, 2] }) } as Response)
      await task
    })
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
    expect(result.current.state.szDiag).toBe(false)
    expect(emit).not.toHaveBeenCalled()
  })

  it('times out only after a full minute without progress', () => {
    vi.useFakeTimers()
    const { result, process, notify, emit } = setup()
    process(download)
    act(() => vi.advanceTimersByTime(55_000))
    process(encodeBinaryHeader32(ZFILE))
    act(() => vi.advanceTimersByTime(10_000))
    expect(result.current.state.isActive).toBe(true)
    act(() => vi.advanceTimersByTime(50_000))
    expect(result.current.state.isActive).toBe(false)
    expect(notify).toHaveBeenCalledOnce()
    expect(emit).toHaveBeenCalledWith('zmodem-cancel')
    expect(emit).not.toHaveBeenCalledWith('zmodem-end')
  })

  it('uses the complete split upload header and waits for a bridge ACK', async () => {
    const { result, process, emit, socket } = setup()
    process(upload.slice(0, 10))
    process(upload.slice(10))
    const file = {
      name: 'test.txt',
      size: 2,
      lastModified: 123,
      slice: () => ({ arrayBuffer: async () => new ArrayBuffer(2) })
    } as unknown as File
    await act(() => result.current.startUpload([file]))
    expect(emit).toHaveBeenCalledTimes(2)
    await act(async () => {
      process(encodeHexHeader(ZRPOS))
    })
    expect(socket.timeout).toHaveBeenCalledWith(60_000)
    const last = emit.mock.calls[emit.mock.calls.length - 1]
    expect(last[0]).toBe('data')
    await act(async () => last[2](null, { ok: true }))
    expect(emit).toHaveBeenCalledWith('data', encodeBinaryHeader32(ZEOF, 2))
    process(upload)
    process(encodeHexHeader(ZFIN))
    expect(result.current.state.szFinished).toBe(true)
    expect(result.current.isZmodemActive()).toBe(false)
  })

  it('shows speed, ETA and a CRC warning, then passes terminal output through', () => {
    vi.useFakeTimers()
    const { result, process, text } = setup()
    process(download)
    process(encodeBinaryHeader32(ZFILE))
    process(
      encodeDataSubpacket32(
        new TextEncoder().encode('a.bin\u00006 0 644\0'),
        ZCRCW
      )
    )
    process(encodeBinaryHeader32(ZDATA))
    act(() => vi.advanceTimersByTime(1000))
    const damaged = encodeDataSubpacket32(new Uint8Array([65, 66, 67]), ZCRCW)
    damaged[0] ^= 1
    process(damaged)
    expect(result.current.state.rzProgress).toContain('3 B/초')
    expect(result.current.state.rzProgress).toContain('1초 남음')
    process(encodeBinaryHeader32(ZDATA, 3))
    process(encodeDataSubpacket32(new Uint8Array([68, 69, 70]), ZCRCW))
    process(encodeBinaryHeader32(ZEOF, 6))
    expect(result.current.state.rzFinished).toBe(false)
    process(encodeHexHeader(ZFIN))
    expect(result.current.state.rzFinished).toBe(true)
    expect(result.current.state.rzDiagText).toContain('CRC 불일치')
    expect(result.current.state.rzFileBlob?.size).toBe(6)
    expect(text('welcome back')).toBe(false)
  })

  it('offers a cancel action before the download is finished', () => {
    const onCancel = vi.fn()
    render(
      <DownloadModal
        show
        diagText="수신 중"
        progress="1 B"
        progressNow={1}
        progressLabel="1%"
        finished={false}
        onCancel={onCancel}
        onClose={vi.fn()}
        onDownload={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: '전송 취소' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })
})

describe('CP949 upload filenames', () => {
  it('sends NFC-normalized CP949 bytes for a decomposed Korean filename', async () => {
    const { result, process, emit, notify } = setup()
    const encoded = [0xc7, 0xd1, 0xb1, 0xdb]
    const fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ encoded }) })
    vi.stubGlobal('fetch', fetch)
    process(upload)
    await act(() =>
      result.current.startUpload([new File([], '한글'.normalize('NFD'))])
    )
    expect(fetch).toHaveBeenCalledOnce()
    expect(emit.mock.calls[1][1].slice(0, 4)).toEqual(new Uint8Array(encoded))
    expect(notify).not.toHaveBeenCalled()
  })

  it('stops if conversion would silently replace characters', async () => {
    const { result, process, emit, notify } = setup()
    const fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ encoded: [63] }) })
    vi.stubGlobal('fetch', fetch)
    process(upload)
    await act(() => result.current.startUpload([new File([], '🎁')]))
    expect(emit).toHaveBeenCalledWith('zmodem-cancel')
    expect(emit).not.toHaveBeenCalledWith('zmodem-end')
    expect(notify).toHaveBeenCalledWith(
      'ZMODEM 오류',
      expect.stringContaining('CP949')
    )
    expect(result.current.state.isActive).toBe(false)
  })
})
