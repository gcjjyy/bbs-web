const keys = [
  ['Escape', 'Esc'],
  ['Control', 'Ctrl'],
  ['Tab', 'Tab'],
  ['PageUp', 'PgUp'],
  ['PageDown', 'PgDn'],
  ['ArrowLeft', '←'],
  ['ArrowUp', '↑'],
  ['ArrowDown', '↓'],
  ['ArrowRight', '→'],
  ['Enter', '↵']
]

export default function KeyBar({
  ctrl,
  press
}: {
  ctrl: boolean
  press: (key: string) => void
}) {
  return (
    <div className="key-bar" role="group" aria-label="특수키">
      {keys.map(([key, label]) => (
        <button
          key={key}
          aria-label={key}
          aria-pressed={key === 'Control' ? ctrl : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => press(key)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
