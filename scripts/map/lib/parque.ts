/**
 * Lo que comparten los parques (jamadi.ts, parquenandu.ts): el marco, las formas y las piezas repetibles. Las porterías
 * y los tableros salen solos de cada cancha (canchas.ts); aquí van las que dependen de cada parque.
 *
 * Marco (x, y): metros al oriente y al norte del origen de los parques. Funciones puras: sin azar.
 */
import { aLocal } from '../realismo/lib.ts'
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'

const ORIGEN = [-100.3350474, 20.6754143] as const
const POR_GRADO_X = 111_320 * Math.cos((20.676 * Math.PI) / 180)
const POR_GRADO_Y = 110_700
export const enParque = ([x, y]: Punto): Punto =>
  aLocal(ORIGEN[0] + x / POR_GRADO_X, ORIGEN[1] + y / POR_GRADO_Y)

/** Lo contrario de `enParque` antes de pasar a metros locales: de longitud y latitud al marco del parque. */
export const deGrados = (lon: number, lat: number): Punto => [
  (lon - ORIGEN[0]) * POR_GRADO_X,
  (lat - ORIGEN[1]) * POR_GRADO_Y,
]

export type Tipo = NonNullable<Conjunto['elevadas']>[number]['tipo']
export type Superficie = Conjunto['suelos'][number]['superficie']
/** Una pieza levantada en el marco del parque: contorno abierto, tipo, base y altura. */
export type Pieza = [Punto[], Tipo, number, number]

export const rad = (g: number): number => (g * Math.PI) / 180
/** Gira (dx, dy) `g` grados contra reloj y lo lleva a `o`. */
export const en = (o: Punto, g: number, dx: number, dy: number): Punto => [
  o[0] + dx * Math.cos(rad(g)) - dy * Math.sin(rad(g)),
  o[1] + dx * Math.sin(rad(g)) + dy * Math.cos(rad(g)),
]
export const caja = (o: Punto, ancho: number, fondo: number, g = 0): Punto[] =>
  (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([i, j]) => en(o, g, (i * ancho) / 2, (j * fondo) / 2))
export const ovalo = (o: Punto, a: number, b: number, g = 0, n = 20): Punto[] =>
  Array.from({ length: n }, (_, k) =>
    en(o, g, a * Math.cos((2 * Math.PI * k) / n), b * Math.sin((2 * Math.PI * k) / n)),
  )
/** El cuadrilátero de `ancho` metros que va de `p` a `q`. */
export const tramo = (p: Punto, q: Punto, ancho: number): Punto[] => {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1])
  return caja(
    [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
    l,
    ancho,
    (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI,
  )
}
export const pares = (p: readonly Punto[]): [Punto, Punto][] =>
  p.map((q, i) => [q, p[(i + 1) % p.length] as Punto])

/** Reflector de cancha: poste de 9 m con su cabeza de lámparas mirando hacia `g` grados. */
export const reflector = (o: Punto, g: number): Pieza[] => [
  [caja(o, 0.24, 0.24), 'madera', 0, 8.8],
  [caja(o, 0.45, 1.3, g), 'farol', 8.8, 9.25],
  [caja(en(o, g, 0.25, 0), 0.08, 1.15, g), 'reja', 8.85, 9.2],
]

/** Malla alta con sus postes por los lados de un polígono; `hueco` es el lado (su índice) que lleva una entrada. */
export const malla = (contorno: readonly Punto[], alto: number, hueco = -1): Pieza[] =>
  pares(contorno).flatMap(([a, b], i): Pieza[] => {
    const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(largo / 5))
    const en_ = (k: number): Punto => [
      a[0] + ((b[0] - a[0]) * k) / n,
      a[1] + ((b[1] - a[1]) * k) / n,
    ]
    return Array.from({ length: n }, (_, k): Pieza[] => {
      const poste: Pieza = [caja(en_(k), 0.18, 0.18), 'verde', 0, alto + 0.1]
      if (i === hueco && k === Math.floor(n / 2)) return [poste]
      return [
        poste,
        [tramo(en_(k), en_(k + 1), 0.08), 'malla-verde', 0, alto],
        [tramo(en_(k), en_(k + 1), 0.1), 'verde', alto - 0.1, alto],
      ]
    }).flat()
  })

/** Un grupo de rocas: tres piedras irregulares de distinto tamaño. */
export const rocas = (o: Punto): Pieza[] =>
  (
    [
      [0, 0, 0.95, 0.75],
      [1.3, 0.5, 0.6, 0.45],
      [0.4, -1.1, 0.45, 0.3],
    ] as const
  ).map(
    ([dx, dy, r, alto], i): Pieza => [
      ovalo(en(o, 0, dx, dy), r, r * 0.7, i * 40, 6),
      'piedra',
      0,
      alto,
    ],
  )

/** Torre de juegos: cuatro postes, plataforma y dos vigas de techo. */
export const torre = (o: Punto, lado: number): Pieza[] => [
  ...[-1, 1].flatMap((dx) =>
    [-1, 1].map(
      (dy): Pieza => [
        caja(en(o, 0, (dx * lado) / 2, (dy * lado) / 2), 0.18, 0.18),
        'verde',
        0,
        2.9,
      ],
    ),
  ),
  [caja(o, lado, lado), 'azul', 1.2, 1.35],
  ...[-1, 1].map(
    (dy): Pieza => [caja(en(o, 0, 0, (dy * lado) / 2), lado + 0.3, 0.25), 'ambar', 2.9, 3.15],
  ),
]

/** Una franja de `ancho` metros a lo largo de una línea, como un solo polígono: sin piezas encimadas. */
export const franja = (linea: readonly Punto[], ancho: number): Punto[] => {
  const orilla = (lado: number): Punto[] =>
    linea.map((p, i) => {
      const a = linea[i - 1] ?? p
      const b = linea[i + 1] ?? p
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [
        p[0] - (((b[1] - a[1]) / l) * lado * ancho) / 2,
        p[1] + (((b[0] - a[0]) / l) * lado * ancho) / 2,
      ]
    })
  return [...orilla(1), ...orilla(-1).reverse()]
}

/**
 * Redondea los quiebres de una red de andadores: un punto cada 1,5 m y promedio 1-2-1. Las puntas y los puntos que
 * comparten dos líneas no se mueven, así que las uniones siguen uniendo.
 */
export const suave = (lineas: readonly (readonly Punto[])[], pasadas = 8): Punto[][] => {
  const clave = ([x, y]: Punto): string => `${x.toFixed(2)},${y.toFixed(2)}`
  const veces = new Map<string, number>()
  for (const l of lineas)
    for (const k of new Set(l.map(clave))) veces.set(k, (veces.get(k) ?? 0) + 1)
  return lineas.map((l) => {
    let puntos = l.flatMap((b, i) => {
      const a = l[i - 1]
      if (!a) return [{ p: b, fijo: true }]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5))
      return Array.from({ length: n }, (_, k) => ({
        p: [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n] as Punto,
        fijo: k === n - 1 && (i === l.length - 1 || (veces.get(clave(b)) ?? 0) > 1),
      }))
    })
    for (let v = 0; v < pasadas; v++)
      puntos = puntos.map((q, i) => {
        const [a, b] = [puntos[i - 1]?.p, puntos[i + 1]?.p]
        if (q.fijo || !a || !b) return q
        const p: Punto = [(a[0] + 2 * q.p[0] + b[0]) / 4, (a[1] + 2 * q.p[1] + b[1]) / 4]
        return { p, fijo: false }
      })
    return puntos.map((q) => q.p)
  })
}
