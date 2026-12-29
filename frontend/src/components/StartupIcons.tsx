// The original moves the symbols between five slots without tilting them.
// Coordinates are relative to the same 100 × 64 area on both cards.
const slots = ['16 0', '64 0', '80 28', '40 40', '0 28']

const icons = {
  phone: (
    <g transform="translate(0 5)">
      <path d="M5 1h5v1h4v1h1v3h-1v1h-1v1h1v5h1v2h-1v1H1v-1H0v-2h1V8h1V7H1V6H0V3h1V2h4z" />
      <path
        fill="#555"
        d="M5 0h5v1h3v1H2V1h3zM1 2h2v1H1zM0 3h1v3H0zM1 6h4v1H1zM2 7h1v1H2zM1 8h1v5H1zM0 13h1v2H0zM1 15h1v1H1z"
      />
      <path
        fill="#a00"
        d="M2 2h11v1h1v3h-4V4H5v2H1V3h1zM8 5h1v1H8zM5 6h5v1h2v1h1v5h1v2H1v-2h1V8h1V7h2z"
      />
      <path
        fill="#a50"
        d="M2 3h11v2h-1V4H5v2H2zM6 5h1v2H6zM8 6h2v2H8zM5 8h5v1H5zM3 9h1v4H3zM11 12h1v1h-1zM3 13h9v1H3zM5 14h4v1H5z"
      />
      <path
        fill="#f55"
        d="M5 1h5v1h2v1H2V2h3zM1 3h2v1H2v2H1zM11 3h1v1h-1zM10 4h2v1h1v1h-3zM5 6h1v2H3V7h2zM2 8h2v1H3v4H2zM5 9h4v3H6v1H5zM1 13h2v1h2v1H1z"
      />
      <path d="M9 9h1v4H6v-1h3zM7 6h1v1H7z" />
    </g>
  ),
  disk: (
    <g transform="translate(1 1)">
      <path fill="#5f5" d="M6 0h1v1h1v1H7v3H6V2H5V1h1z" />
      <path d="M0 6h13v3h-1v1h1v11H0z" />
      <path fill="#fff" d="M1 7h6v3H1z" />
      <path fill="#a00" d="M2 8h1v1H2zm2 0h1v1H4z" />
      <path fill="#0aa" d="M5 8h1v1H5z" />
      <path
        fill="#aaa"
        d="M5 11h3v1h1v3H8v1H5v-1H4v-3h1zM9 15h1v1H9zM6 17h1v3H6z"
      />
    </g>
  ),
  help: (
    <g transform="translate(0 1)">
      <path
        fill="#555"
        d="M5 2h4v1H7v1H6v1H5zM12 4h2v2h-1v1h-1v1h-2v1H9V7h2V6h1zM9 11h1v2H8v-1h1zM0 13h16v8H0z"
      />
      <path
        fill="#ff5"
        d="M6 0h4v1h2v1h1v4h-1v1h-2v1H9v1H8V7h2V6h1V3h-1V2H6v1H5v2H3V3h1V2h1V1h1zM7 10h2v2H7z"
      />
      <path fill="#fff" d="M0 13h15v7H1v1H0z" />
      <path fill="#aaa" d="M1 14h14v6H1z" />
      <path fill="#555" d="M3 17h10v1H3z" />
      <path fill="#fff" d="M3 18h10v1H3z" />
      <path fill="#ff5" d="M2 15h2v1H2z" />
    </g>
  ),
  meter: (
    <g transform="translate(1 6)">
      <path fill="#fff" d="M0 0h15v16H0z" />
      <path fill="#555" d="M14 0h1v16H1v-1h13z" />
      <path d="M1 1h13v14H1z" />
      <path
        fill="#555"
        d="M3 5h1v9H3zm2 0h1v9H5zm2 0h1v9H7zm2 0h1v9H9zm2 0h1v9h-1z"
      />
      <path fill="#f55" d="M2 8h1v2H2zm4 0h1v2H6zm2-1h1v3H8zm2 1h1v2h-1z" />
      <path
        fill="#ff5"
        d="M2 10h1v2H2zm2 1h1v1H4zm2-1h1v2H6zm2 0h1v2H8zm2 0h1v2h-1zm2 0h1v2h-1z"
      />
      <path
        fill="#5ff"
        d="M2 12h1v2H2zm2 0h1v2H4zm2 0h1v2H6zm2 0h1v2H8zm2 0h1v2h-1zm2 0h1v2h-1z"
      />
    </g>
  ),
  letter: (
    <g transform="translate(0 2)">
      <path d="M1 1h16v16h-1v1h-1v1h-1v1h-1v1H1z" />
      <path fill="#fff" d="M0 0h16v16l-4 4H0z" />
      <path
        fill="#555"
        d="M12 16h4l-4 4zM2 2h2v1H2zm3 0h1v1H5zM2 17h1v1H2zm2 0h2v1H4z"
      />
      <path d="M2 4h1v1H2zm2 0h4v1H4zM2 6h1v1H2zm2 0h3v1H4zm6 0h2v1h-2zM4 8h1v1H4zm2 0h2v1H6zm3 0h2v1H9zM2 10h1v1H2zm2 0h1v1H4z" />
      <path
        fill="#a50"
        d="M2 12h2v1H2zm3 0h1v1H5zm2 0h1v1H7zM2 14h1v1H2zm2 0h4v1H4z"
      />
      <path fill="#555" d="M15 9h2v1h-2zM14 10h1v1h-1zM9 16h1v1H9z" />
      <path d="M16 10h2v1h-2z" />
      <path
        fill="#aaa"
        d="M15 11h1v1h-1zM12 12h1v1h-1zM14 12h1v1h-1zM11 13h1v1h-1z"
      />
      <path fill="#55f" d="M15 10h1v1h-1zM13 11h2v1h-1v1h-1z" />
      <path fill="#a00" d="M16 8h2v1h-2zM12 13h1v1h-1z" />
      <path fill="#ff5" d="M13 13h1v1h-1z" />
      <path fill="#f55" d="M10 14h2v1h-1v1H9v-1h1z" />
    </g>
  )
}

export default function StartupIcons({
  about,
  step
}: {
  about: boolean
  step: number
}) {
  return (
    <g transform={about ? 'translate(244 44)' : 'translate(204 36)'}>
      <g data-icon="caller" transform="translate(37 18)">
        <path d="M7 0h8v1h2v1h1v2h1v3h1v7h-1v2h-1v2h-1v1h-1v2H7v-1H6v-1h1v-2h1v-2h1v-2H1v-3h1V9H1V8H0V7h1V6h2V5h2V4h2V3H4V2h1V1h2z" />
        <path
          fill="#fff"
          d="M8 3h3v1h2v2h1v2h3v3h-1v1h-1v1h1v3h1v2h-1v1h-1v2h-3v-1H7v-1h1v-2h1v-2h1v-3H2v-2h1V8H1V7h2V6h3V5h1V4h1z"
        />
        <path d="M8 4h1v1H8zm1 1h1v2H9zM6 6h1v1h1v1H6zM15 9h1v1h-1z" />
        <path fill="#555" d="M7 6h1v1H7z" />
        <path fill="#fff" d="M3 13h1v1H3zm2 0h1v1H5zm2 0h1v1H7z" />
        <path fill="#a00" d="M7 16h1v1H7zm-1 1h1v1H6z" />
      </g>
      {Object.entries(icons).map(([name, icon], index) => (
        <g
          key={name}
          data-icon={name}
          transform={'translate(' + slots[(index + step) % slots.length] + ')'}
        >
          {icon}
        </g>
      ))}
    </g>
  )
}
