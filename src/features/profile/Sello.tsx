/**
 * El borde de un sello de Tu Zibatá, con aire de matasellos y estampilla postal: 5 formas por 3 trazos, 15 combinaciones,
 * una por sello. El color lo da la clase (plaza o parque); el borde distingue un sello de otro dentro de la misma clase.
 * `forma` y `trazo` salen de `bordeDeSello`, hoy derivado del orden de los sellos mientras el dato propio no exista.
 *
 * Formas: 0 matasellos redondo, 1 estampilla perforada, 2 rectángulo con filetes, 3 matasellos con rombos, 4 escarapela.
 * Trazos: 0 simple, 1 doble (un filete interior), 2 punteado.
 */
import type { ReactNode } from 'react'

export const FORMAS = 5
export const TRAZOS = 3

/** Los 14 sellos reciben bordes distintos mientras no haya más de 15: la forma cambia primero y el trazo cada cinco. */
export const bordeDeSello = (indice: number) => ({
  forma: indice % FORMAS,
  trazo: Math.floor(indice / FORMAS) % TRAZOS,
})

/** Cada sello se ladea un poco, distinto, como si lo hubieran estampado a mano. */
export const GIROS = ['-7deg', '4deg', '-3deg', '6deg', '-5deg'] as const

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

const ROMBO = 'M0 -3.2L3.2 0L0 3.2L-3.2 0Z'

/** El contorno de cada forma. `d` es cuánto se achica hacia adentro (0 es el borde exterior, 4,5 el filete interior). */
const contorno = (forma: number, d: number): ReactNode => {
  switch (forma) {
    case 1:
      return <rect x={7 + d} y={9 + d} width={50 - 2 * d} height={46 - 2 * d} rx="1.5" />
    case 2:
      return <rect x={4 + d} y={12 + d} width={56 - 2 * d} height={40 - 2 * d} rx={6 - d / 2} />
    case 4:
      return <path d={lobulos(29 - d)} />
    default:
      return <circle cx="32" cy="32" r={forma === 3 ? 26 - d : 29 - d} />
  }
}

interface SelloProps {
  forma: number
  trazo: number
  /** Con tinte el sello está ganado; sin él, solo el contorno. */
  relleno: boolean
}

export function Sello({ forma, trazo, relleno }: SelloProps) {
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
        fillOpacity={relleno ? 0.1 : undefined}
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={trazo === 2 ? '4 3' : undefined}
      >
        {contorno(forma, 0)}
      </g>
      {trazo === 1 && (
        <g fill="none" stroke="currentColor" strokeWidth="1.1">
          {contorno(forma, forma === 4 ? 5 : 4.5)}
        </g>
      )}
      {/* La perforación de la estampilla: puntos redondos alrededor del borde. */}
      {forma === 1 && (
        <rect
          x="4"
          y="6"
          width="56"
          height="52"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="0.01 5.2"
        />
      )}
      {/* Los filetes del rectángulo, arriba y abajo del nombre. */}
      {forma === 2 && (
        <g stroke="currentColor" strokeWidth="1.1">
          <path d="M12 21H52" />
          <path d="M12 43H52" />
        </g>
      )}
      {/* Los rombos a los lados del matasellos. */}
      {forma === 3 && (
        <g fill="currentColor">
          <path d={ROMBO} transform="translate(4 32)" />
          <path d={ROMBO} transform="translate(60 32)" />
        </g>
      )}
    </svg>
  )
}
