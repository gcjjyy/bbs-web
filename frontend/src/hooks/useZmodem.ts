import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createProgressThrottle,
  formatBytes,
  isAsciiOnly
} from '../utils/helpers'
import { terminalState } from '../terminal/state'
import {
  encodeCancelSequence,
  findZmodemInit,
  ZRQINIT,
  ZFIN,
  ZABORT,
  ZCAN,
  ZmodemParser,
  ZmodemReceiver,
  ZmodemSender,
  type FileToSend
} from '../zmodem'

const INACTIVITY_MS = 60_000
const INIT_TAIL_LENGTH = 18

interface Session {
  socket: typeof terminalState.io
  controller: AbortController
  timer?: ReturnType<typeof setTimeout>
  receiver?: ZmodemReceiver
  sender?: ZmodemSender
  pendingInit?: Uint8Array
  waiting?: ZmodemParser
}

interface ReceivedFile {
  name: string
  blob: Blob
  crcWarning?: boolean
}

const EMPTY_PROGRESS = {
  dialog: false,
  text: '',
  progress: '',
  progressNow: 0,
  progressLabel: '',
  finished: false
}
const INITIAL_DOWNLOAD = { ...EMPTY_PROGRESS, files: [] as ReceivedFile[] }
const INITIAL_UPLOAD = { ...EMPTY_PROGRESS, fileSelectDialog: false }

function progressReporter() {
  const throttle = createProgressThrottle(100)
  const started = Date.now()
  let firstPosition: number | undefined

  return (done: number, total: number) => {
    firstPosition ??= done
    if (!throttle(done, total || Infinity)) return null
    const elapsed = (Date.now() - started) / 1000
    const now = total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0
    let text = formatBytes(done)
    if (total > 0) text += ` / ${formatBytes(total)}`
    if (elapsed >= 0.5 && done > firstPosition && done !== total) {
      const rate = Math.max(1, Math.round((done - firstPosition) / elapsed))
      text += ` · ${formatBytes(rate)}/초`
      if (total > done) {
        const seconds = Math.ceil((total - done) / rate)
        const mins = Math.floor(seconds / 60)
        text += ` · 약 ${mins ? mins + '분 ' : ''}${seconds % 60}초 남음`
      }
    }
    return {
      progress: text,
      progressNow: now,
      progressLabel: total ? now + '%' : ''
    }
  }
}

async function prepareFile(
  file: File,
  signal: AbortSignal
): Promise<FileToSend> {
  let encodedName: Uint8Array | undefined
  if (!isAsciiOnly(file.name)) {
    const response = await fetch('/api/encode-filename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name }),
      signal
    })
    if (!response.ok) throw new Error('Encoding failed')
    encodedName = new Uint8Array((await response.json()).encoded)
    if (
      !encodedName.length ||
      new TextDecoder('euc-kr').decode(encodedName) !==
        file.name.normalize('NFC')
    ) {
      throw new Error('Filename cannot be represented in CP949')
    }
  }
  return {
    name: file.name,
    data: file,
    encodedName,
    mtime: Math.floor(file.lastModified / 1000)
  }
}

function isConnected(session: Session) {
  return session.socket === terminalState.io && session.socket?.connected
}

function sendControl(session: Session, data: Uint8Array) {
  if (!session.controller.signal.aborted && isConnected(session)) {
    session.socket?.emit('data', data)
  }
}

function sendBatch(session: Session, data: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    if (
      session.controller.signal.aborted ||
      !session.socket ||
      !isConnected(session)
    ) {
      reject(new Error('Disconnected'))
      return
    }
    session.socket
      .timeout(INACTIVITY_MS)
      .emit('data', data, (error: Error | null, ack?: { ok: boolean }) => {
        if (error || !ack?.ok) reject(error ?? new Error('Write failed'))
        else resolve()
      })
  })
}

export function useZmodem(
  showNotification: (title: string, message: string) => void,
  focusCommand: () => void
) {
  const current = useRef<Session | null>(null)
  const tail = useRef(new Uint8Array())
  const [mode, setMode] = useState<'idle' | 'receiving' | 'sending'>('idle')
  const [rz, setRz] = useState(INITIAL_DOWNLOAD)
  const [sz, setSz] = useState(INITIAL_UPLOAD)

  const release = useCallback(() => {
    tail.current = new Uint8Array()
    const session = current.current
    current.current = null
    if (!session) return
    clearTimeout(session.timer)
    session.controller.abort()
    session.sender?.cancel()
  }, [])

  useEffect(() => release, [release])

  // A new Socket.IO connection always represents a different BBS session.
  // Do not send cancellation bytes to it or discard a completed download.
  const resetTransfer = useCallback(() => {
    release()
    setMode('idle')
    setRz((prev) => (prev.finished ? prev : INITIAL_DOWNLOAD))
    setSz(INITIAL_UPLOAD)
  }, [release])

  const end = useCallback(
    (session: Session, reason: 'complete' | 'local' | 'peer') => {
      if (current.current !== session) return
      if (isConnected(session)) {
        if (reason === 'local') sendControl(session, encodeCancelSequence())
        session.socket?.emit(
          reason === 'complete' ? 'zmodem-end' : 'zmodem-cancel'
        )
      }
      release()
      setMode('idle')
    },
    [release]
  )

  const fail = useCallback(
    (session: Session, message: string, peer = false) => {
      if (current.current !== session) return
      end(session, peer ? 'peer' : 'local')
      setRz(INITIAL_DOWNLOAD)
      setSz(INITIAL_UPLOAD)
      showNotification('ZMODEM 오류', message)
    },
    [end, showNotification]
  )

  const touch = useCallback(
    (session: Session) => {
      if (current.current !== session) return
      clearTimeout(session.timer)
      session.timer = setTimeout(() => {
        fail(session, '60초 동안 응답이 없어 파일 전송을 중단했습니다.')
      }, INACTIVITY_MS)
    },
    [fail]
  )

  const cancelTransfer = useCallback(() => {
    const session = current.current
    if (!session) return
    end(session, 'local')
    setRz(INITIAL_DOWNLOAD)
    setSz(INITIAL_UPLOAD)
    focusCommand()
  }, [end, focusCommand])

  const startReceiver = useCallback(
    (session: Session, rest: Uint8Array) => {
      setMode('receiving')
      setRz({ ...INITIAL_DOWNLOAD, dialog: true, text: '다운로드 대기 중' })
      let report = progressReporter()
      let completed = false
      session.receiver = new ZmodemReceiver({
        onSend: (bytes) => sendControl(session, bytes),
        onFileStart: (info) => {
          report = progressReporter()
          report(0, info.size)
          setRz((prev) => ({
            ...INITIAL_DOWNLOAD,
            files: prev.files,
            dialog: true,
            text: `수신 중 · ${info.name}`
          }))
        },
        onProgress: (received, total) => {
          const update = report(received, total)
          if (update) setRz((prev) => ({ ...prev, ...update }))
        },
        onFileComplete: (info, chunks) => {
          completed = true
          const blob = new Blob(chunks as BlobPart[], {
            type: 'application/octet-stream'
          })
          const file = { name: info.name, blob, crcWarning: info.crcWarning }
          setRz((prev) => ({
            ...prev,
            files: [...prev.files, file],
            progressNow: 100,
            progressLabel: '100%',
            progress: formatBytes(blob.size),
            text: '전송 종료 확인 중'
          }))
        },
        onSessionComplete: () => {
          if (!completed) {
            fail(session, '수신한 파일이 없습니다.', true)
            return
          }
          end(session, 'complete')
          setRz((prev) => ({ ...prev, finished: true }))
        },
        onError: (message, peer) => fail(session, message, peer)
      })
      session.receiver.start()
      session.receiver.processData(rest)
    },
    [end, fail]
  )

  const processIncomingData = useCallback(
    (data: ArrayBuffer): boolean => {
      let bytes = new Uint8Array(data)
      const active = current.current
      if (active) {
        if (active.receiver || active.sender) {
          touch(active)
          const handler = active.receiver ?? active.sender
          handler?.processData(bytes)
        } else {
          active.waiting?.parse(bytes)
        }
        return true
      }

      // The bridge normally delivers a complete header. Keep a bounded tail for
      // split Socket.IO events and retain the actual header for the sender.
      if (tail.current.length) {
        const joined = new Uint8Array(tail.current.length + bytes.length)
        joined.set(tail.current)
        joined.set(bytes, tail.current.length)
        bytes = joined
      }
      const init = findZmodemInit(bytes)
      if (!init) {
        const suffix = bytes.subarray(-INIT_TAIL_LENGTH)
        const start = suffix.indexOf(0x2a)
        tail.current = start < 0 ? new Uint8Array() : suffix.slice(start)
        return false
      }
      tail.current = new Uint8Array()
      const session: Session = {
        socket: terminalState.io,
        controller: new AbortController()
      }
      current.current = session
      touch(session)
      if (init.type === ZRQINIT) {
        startReceiver(session, init.rest)
      } else {
        setMode('sending')
        setSz({ ...INITIAL_UPLOAD, fileSelectDialog: true })
        session.pendingInit = init.bytes.slice()
        const cancelled = () =>
          fail(session, '상대방이 업로드를 취소했습니다.', true)
        session.waiting = new ZmodemParser({
          onCancel: cancelled,
          onHeader: ({ type, crcOk }) => {
            if (crcOk && [ZFIN, ZABORT, ZCAN].includes(type)) cancelled()
          }
        })
        session.waiting.parse(init.rest)
      }
      return true
    },
    [fail, startReceiver, touch]
  )

  const startUpload = useCallback(
    async (files: File[]) => {
      const session = current.current
      if (!session?.pendingInit) return
      if (!files.length) {
        cancelTransfer()
        return
      }
      const initialHeader = session.pendingInit
      session.pendingInit = undefined
      touch(session)
      setSz({ ...INITIAL_UPLOAD, dialog: true, text: '파일 준비 중' })
      let prepared: FileToSend[]
      try {
        prepared = await Promise.all(
          files.map((file) => prepareFile(file, session.controller.signal))
        )
      } catch {
        fail(session, '파일 이름을 CP949로 변환하지 못했습니다.')
        return
      }
      if (current.current !== session) return

      session.waiting = undefined
      let report = progressReporter()
      let index = 0
      const skipped: string[] = []
      const advanceFile = () => {
        report = progressReporter()
        const next = files[++index]
        if (next) {
          setSz({
            ...INITIAL_UPLOAD,
            dialog: true,
            text: `전송 중 · ${next.name}`
          })
        } else if (skipped.length) {
          setSz({ ...INITIAL_UPLOAD, dialog: true, text: '전송 종료 확인 중' })
        }
      }
      setSz((prev) => ({ ...prev, text: `전송 중 · ${files[0].name}` }))
      session.sender = new ZmodemSender({
        onSend: (bytes) => sendControl(session, bytes),
        onSendBatch: (bytes) => sendBatch(session, bytes),
        onProgress: (sent, total) => {
          touch(session)
          const update = report(sent, total)
          if (update) setSz((prev) => ({ ...prev, ...update }))
        },
        onFileComplete: advanceFile,
        onFileSkipped: (name) => {
          skipped.push(name)
          advanceFile()
        },
        onSessionComplete: () => {
          end(session, 'complete')
          if (skipped.length) {
            setSz(INITIAL_UPLOAD)
            showNotification(
              '업로드 건너뜀',
              `상대방이 다음 파일의 수신을 건너뛰었습니다.\n${skipped.join('\n')}`
            )
            return
          }
          setSz((prev) => ({
            ...prev,
            finished: true,
            text: '업로드 완료',
            progressLabel: '100%',
            progressNow: 100
          }))
        },
        onError: (message, peer) => fail(session, message, peer)
      })
      session.sender.start(prepared, initialHeader)
    },
    [cancelTransfer, end, fail, showNotification, touch]
  )

  const first = rz.files[0]
  const downloadFile = () => {
    if (!first || !rz.finished) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(first.blob)
    link.download = first.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    if (rz.files.length > 1) {
      setRz((prev) => ({ ...prev, files: prev.files.slice(1) }))
    }
  }

  return {
    state: {
      isActive: mode !== 'idle',
      mode,
      rzDiag: rz.dialog,
      rzDiagText:
        rz.finished && first
          ? first.crcWarning
            ? `CRC 불일치 · ${first.name} 파일이 손상되었을 수 있습니다.`
            : `다운로드 완료 · ${first.name}`
          : rz.text,
      rzProgress:
        rz.finished && first ? formatBytes(first.blob.size) : rz.progress,
      rzProgressNow: rz.progressNow,
      rzProgressLabel: rz.progressLabel,
      rzFinished: rz.finished,
      rzFileBlob: first?.blob ?? null,
      rzFileName: first?.name ?? null,
      szFileSelectDiag: sz.fileSelectDialog,
      szDiag: sz.dialog,
      szDiagText: sz.text,
      szProgress: sz.progress,
      szProgressNow: sz.progressNow,
      szProgressLabel: sz.progressLabel,
      szFinished: sz.finished
    },
    processIncomingData,
    startUpload,
    cancelTransfer,
    resetTransfer,
    closeDownloadDialog: () => {
      setRz(INITIAL_DOWNLOAD)
      focusCommand()
    },
    closeUploadDialog: () => {
      setSz(INITIAL_UPLOAD)
      focusCommand()
    },
    closeFileSelectDialog: () => {
      setSz((prev) => ({ ...prev, fileSelectDialog: false }))
    },
    cancelFileSelect: cancelTransfer,
    downloadFile,
    isZmodemActive: () => current.current !== null
  }
}

export type UseZmodemReturn = ReturnType<typeof useZmodem>
export type ZmodemHookState = UseZmodemReturn['state']
export default useZmodem
