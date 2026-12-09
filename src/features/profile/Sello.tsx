/**
 * El borde de un sello de Tu Zibatá: 5 formas por 3 trazos, 15 combinaciones, una por sello. El color lo da la clase
 * (plaza o parque); el borde distingue un sello de otro dentro de la misma clase. `forma` y `trazo` salen de
 * `bordeDeSello`, hoy derivado del orden de los sellos mientras el dato propio no exista.
 */
import type { ReactNode } from 'react'

export const FORMAS = 5
export const TRAZOS = 3

/** Los 14 sellos reciben bordes distintos mientras no haya más de 15: la forma cambia primero y el trazo cada cinco. */
export const bordeDeSello = (indice: number) => ({
  forma: indice % FORMAS,
  trazo: Math.floor(indice / FORMAS) % TRAZOS,
})

/** Una escarapela de 12 lóbulos: el borde de un sello postal. */
function lobulos(radio: number, bumps = 12): string {
  const punto = (i: number) => {
    const ang = (i / bumps) * 2 * Math.PI - Math.PI / 2
    return `${(32 + radio * Math.cos(ang)).toFixed(2)} ${(32 + radio * Math.sin(ang)).toFixed(2)}`
  }
  const arco = radio * 2 * Math.sin(Math.PI / bumps) * 0.62
  let d = `M${punto(0)}`
  for (let i = 1; i <= bumps; i++)
    d += `A${arco.toFixed(2)} ${arco.toFixed(2)} 0 0 1 ${punto(i % bumps)}`
  return `${d}Z`
}

function poligono(lados: number, radio: number, giro: number): string {
  return `${Array.from({ length: lados }, (_, i) => {
    const ang = (i / lados) * 2 * Math.PI + giro
    return `${i ? 'L' : 'M'}${(32 + radio * Math.cos(ang)).toFixed(2)} ${(32 + radio * Math.sin(ang)).toFixed(2)}`
  }).join('')}Z`
}

/** Cada forma a un tamaño dado (radio desde el centro de un cuadro de 64). */
const trazado = (forma: number, r: number): ReactNode => {
  switch (forma) {
    case 0:
      return <circle cx="32" cy="32" r={r} />
    case 1:
      return <rect x={32 - r} y={32 - r} width={r * 2} height={r * 2} rx={r * 0.38} />
    case 2:
      return <path d={poligono(6, r * 1.04, Math.PI / 6)} strokeLinejoin="round" />
    case 3:
      return <path d={poligono(8, r * 1.02, Math.PI / 8)} strokeLinejoin="round" />
    default:
      return <path d={lobulos(r * 0.96)} />
  }
}

interface SelloProps {
  forma: number
  trazo: number
  /** Con relleno el sello está ganado; sin él, solo el contorno. */
  relleno: boolean
  children?: ReactNode
}

export function Sello({ forma, trazo, relleno, children }: SelloProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      data-forma={forma}
      data-trazo={trazo}
    >
      <g
        fill={relleno ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={trazo === 2 ? '4 3' : undefined}
      >
        {trazado(forma, 29)}
      </g>
      {trazo === 1 && (
        <g
          fill="none"
          stroke={relleno ? 'var(--sello-sobre)' : 'currentColor'}
          strokeWidth="1.25"
          opacity={relleno ? 0.7 : 1}
        >
          {trazado(forma, 24.5)}
        </g>
      )}
      {children}
    </svg>
  )
}
