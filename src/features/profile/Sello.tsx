/**
 * El borde de un sello de Tu Zibatá, con aire de matasellos y estampilla postal. Todos llevan el mismo borde (dos filetes y
 * una fila de puntos por fuera, como la perforación de una estampilla); lo que cambia de uno a otro es la silueta, una de
 * 5: 0 matasellos redondo, 1 estampilla cuadrada, 2 boleto con muescas, 3 hexágono, 4 escarapela de lóbulos.
 *
 * La letra mide lo mismo en todos. Por eso la silueta no se reparte al azar: `asignarSiluetas` pone cada nombre en una
 * donde cabe, y entre las que caben, en la que menos se ha usado. Mientras el dato propio no exista, sale de ahí.
 */
import type { ReactNode } from 'react'

export const FORMAS = 5

/** Cuánto cabe en cada silueta con la letra única: caracteres de la palabra más larga y por línea, y líneas. */
const CABE = [
  { caracteres: 9, lineas: 3 },
  { caracteres: 9, lineas: 3 },
  { caracteres: 6, lineas: 2 },
  { caracteres: 10, lineas: 3 },
  { caracteres: 8, lineas: 3 },
] as const

/** Cuántas líneas ocupa un nombre en una silueta, o 0 si alguna palabra no cabe. */
function lineasEn(nombre: string, forma: number): number {
  const { caracteres, lineas } = CABE[forma] ?? CABE[0]
  let usadas = 1
  let actual = 0
  for (const palabra of nombre.split(/\s+/)) {
    if (palabra.length > caracteres) return 0
    if (actual === 0) actual = palabra.length
    else if (actual + 1 + palabra.length <= caracteres) actual += 1 + palabra.length
    else {
      usadas += 1
      actual = palabra.length
    }
  }
  return usadas <= lineas ? usadas : 0
}

/**
 * Una silueta por nombre, en el orden dado: la que menos se ha repartido entre las que le caben (la primera si hay
 * empate). Un nombre que no cabe en ninguna va al boleto, el más ancho, y ahí se recorta.
 */
export function asignarSiluetas(nombres: readonly string[]): number[] {
  const usos = Array.from({ length: FORMAS }, () => 0)
  return nombres.map((nombre) => {
    const caben = usos
      .map((veces, forma) => ({ veces, forma }))
      .filter(({ forma }) => lineasEn(nombre, forma) > 0)
    const elegida = caben.sort((a, b) => a.veces - b.veces || a.forma - b.forma)[0]?.forma ?? 2
    usos[elegida] = (usos[elegida] ?? 0) + 1
    return elegida
  })
}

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
  /** Con tinte el sello está ganado; sin él, solo el contorno. */
  relleno: boolean
}

export function Sello({ forma, relleno }: SelloProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-forma={forma}>
      {/* La perforación: una fila de puntos redondos por fuera del primer filete. */}
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="0.01 5.2"
      >
        {contorno(forma, 0)}
      </g>
      <g
        fill={relleno ? 'currentColor' : 'none'}
        fillOpacity={relleno ? 0.1 : undefined}
        stroke="currentColor"
        strokeWidth="2"
      >
        {contorno(forma, 3.5)}
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="1.1">
        {contorno(forma, 8)}
      </g>
    </svg>
  )
}
