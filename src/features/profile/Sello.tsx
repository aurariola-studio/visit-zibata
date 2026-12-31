/**
 * El marco de un sello de Tu Zibatá: una estampilla postal, igual para todos. Dos filetes y una fila de puntos por fuera,
 * como la perforación. Dentro va la ilustración del lugar (un render del mapa realista) con su nombre en una franja
 * abajo; el lugar que aún no la tiene enseña el ícono de su tipo (ver `estampillas.ts`). Un solo marco evita repartir
 * siluetas y que el nombre no quepa.
 */

/** Cada sello se ladea un poco, distinto, como si lo hubieran estampado a mano. */
export const GIROS = ['-3deg', '2deg', '-2deg', '3deg', '-1.5deg'] as const

/** Los puntos de la perforación: una cuenta entera para que la fila cierre sin hueco (el perímetro mide 264). */
const PUNTOS = 51
const PERIMETRO = 2 * (58 + 74)

interface SelloProps {
  /** Con tinte el sello está ganado; sin él, solo el contorno. */
  relleno: boolean
}

export function Sello({ relleno }: SelloProps) {
  return (
    <svg viewBox="0 0 64 80" aria-hidden="true" focusable="false">
      {/* La perforación: una fila de puntos redondos por fuera del primer filete. */}
      <rect
        x="3"
        y="3"
        width="58"
        height="74"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray={`0.01 ${(PERIMETRO / PUNTOS - 0.01).toFixed(3)}`}
      />
      <rect
        x="7"
        y="7"
        width="50"
        height="66"
        rx="1.5"
        fill={relleno ? 'currentColor' : 'none'}
        fillOpacity={relleno ? 0.1 : undefined}
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect
        x="11.5"
        y="11.5"
        width="41"
        height="57"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  )
}
