import type {
  RefObject,
  CompositionEvent,
  FormEvent,
  KeyboardEvent
} from 'react'
interface InputProps {
  commandRef: RefObject<HTMLTextAreaElement | null>
  disabled: boolean
  onCommandBlur: () => void
  onCommandInput: (
    field: HTMLTextAreaElement,
    isComposing: boolean,
    inputType: string | undefined
  ) => void
  onCompositionStart: () => void
  onCompositionEnd: (
    field: HTMLTextAreaElement,
    data: string | undefined
  ) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onPaste: (text: string) => void
}

export default function TerminalInput({
  commandRef,
  disabled,
  onCommandBlur,
  onCommandInput,
  onCompositionStart,
  onCompositionEnd,
  onKeyDown,
  onPaste
}: InputProps) {
  return (
    <textarea
      readOnly={disabled}
      inputMode="text"
      enterKeyHint="enter"
      ref={commandRef}
      className="terminal-ime-input"
      aria-label="터미널 입력"
      rows={1}
      onBlur={onCommandBlur}
      onInput={(event: FormEvent<HTMLTextAreaElement>) => {
        const nativeEvent = event.nativeEvent as InputEvent
        onCommandInput(
          event.currentTarget,
          nativeEvent.isComposing,
          nativeEvent.inputType
        )
      }}
      onCompositionStart={onCompositionStart}
      onCompositionEnd={(event: CompositionEvent<HTMLTextAreaElement>) =>
        onCompositionEnd(event.currentTarget, event.data)
      }
      onKeyDown={onKeyDown}
      onPaste={(event) => {
        const text = event.clipboardData.getData('text')
        if (text) {
          event.preventDefault()
          onPaste(text)
        }
      }}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      data-form-type="other"
      data-lpignore="true"
      data-1p-ignore="true"
    />
  )
}
