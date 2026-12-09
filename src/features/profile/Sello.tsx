/**
 * El borde de un sello de Tu Zibatá, con aire de matasellos y estampilla postal: 5 formas por 3 trazos. El color lo da la
 * clase (plaza o parque); el borde distingue un sello de otro dentro de la misma clase. `forma` y `trazo` salen de
 * `bordeDeSello`, hoy derivado del orden de los sellos mientras el dato propio no exista.
 *
 * Formas, pensadas para que la silueta sola las distinga: 0 matasellos redondo, 1 estampilla cuadrada perforada,
 * 2 boleto con muescas, 3 hexágono, 4 escarapela de lóbulos. Trazos: 0 simple, 1 doble (un filete interior), 2 punteado.
 * El punteado en círculo (0, 2) es el de "Pronto" y no se reparte a ningún otro sello.
 */
import type { ReactNode } from 'react'

export const FORMAS = 5
export const TRAZOS = 3

/** El sello de lo que aún no abre: el matasellos redondo y punteado, solo para él. */
export const BORDE_PRONTO = { forma: 0, trazo: 2 } as const

/** Los 14 bordes que quedan al apartar el de "Pronto": la forma cambia primero y el trazo cada cinco. */
const BORDES = Array.from({ length: FORMAS * TRAZOS }, (_, i) => ({
  forma: i % FORMAS,
  trazo: Math.floor(i / FORMAS),
})).filter((b) => !(b.forma === BORDE_PRONTO.forma && b.trazo === BORDE_PRONTO.trazo))

export const bordeDeSello = (indice: number): { forma: number; trazo: number } =>
  BORDES[indice % BORDES.length] ?? BORDE_PRONTO

/** Cada sello se ladea un poco, distinto, como si lo hubieran estampado a mano. */
export const GIROS = ['-7deg', '4deg', '-3deg', '6deg', '-5deg'] as const

/** Una escarapela de 10 lóbulos, hondos: el borde de un sello postal. */
function lobulos(radio: number, bumps = 10): string {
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

/** El boleto: un rectángulo ancho con una muesca redonda en el medio de cada lado corto. */
function boleto(d: number): string {
  const x0 = 4 + d
  const x1 = 60 - d
  const y0 = 13 + d
  const y1 = 51 - d
  const r = 5
  const m = 4
  return `M${x0 + r} ${y0}H${x1 - r}Q${x1} ${y0} ${x1} ${y0 + r}V${32 - m}A${m} ${m} 0 0 0 ${x1} ${32 + m}V${y1 - r}Q${x1} ${y1} ${x1 - r} ${y1}H${x0 + r}Q${x0} ${y1} ${x0} ${y1 - r}V${32 + m}A${m} ${m} 0 0 0 ${x0} ${32 - m}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}Z`
}

/** El hexágono, con las puntas a los lados. */
function hexagono(d: number): string {
  const k = 1 - d / 29
  const p = (x: number, y: number) =>
    `${(32 + (x - 32) * k).toFixed(2)} ${(32 + (y - 32) * k).toFixed(2)}`
  return `M${p(3, 32)}L${p(17, 9)}L${p(47, 9)}L${p(61, 32)}L${p(47, 55)}L${p(17, 55)}Z`
}

/** El contorno de cada forma. `d` es cuánto se achica hacia adentro (0 es el borde exterior, 4,5 el filete interior). */
const contorno = (forma: number, d: number): ReactNode => {
  switch (forma) {
    case 1:
      return <rect x={9 + d} y={9 + d} width={46 - 2 * d} height={46 - 2 * d} rx="1.5" />
    case 2:
      return <path d={boleto(d)} />
    case 3:
      return <path d={hexagono(d)} strokeLinejoin="round" />
    case 4:
      return <path d={lobulos(29 - d)} />
    default:
      return <circle cx="32" cy="32" r={29 - d} />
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
          {contorno(forma, forma === 4 || forma === 3 ? 5 : 4.5)}
        </g>
      )}
      {/* La perforación de la estampilla: puntos redondos alrededor del borde. */}
      {forma === 1 && (
        <rect
          x="6"
          y="6"
          width="52"
          height="52"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="0.01 5.2"
        />
      )}
    </svg>
  )
}
