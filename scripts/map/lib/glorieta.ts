/**
 * La isla de la Glorieta Pitahayas, la de la escultura roja (la malla está en src/features/map/realismo/escultura.ts):
 * de fuera hacia dentro, banqueta, franja de pasto, muro de piedra, salvia, seto recortado, césped, dos caminos en
 * espiral, el anillo del centro y la jardinera. Las proporciones salen de las fotos del propietario, con los coches de
 * escala, y el radio de OpenStreetMap. El suelo es plano: el jardín de dentro no se levanta.
 *
 * Marco: metros al oriente y al norte del centro de la isla; los ángulos, en grados desde el este hacia el norte.
 */
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { en, ovalo } from './parque.ts'

export const RADIO_M = 24.8
export const ANCHO_DEL_CAMINO_M = 1.8
/** [radio de dentro, radio de fuera]. */
export const BANDA = [23.2, RADIO_M] as const
export const MURO = [21.4, 22] as const
export const SALVIA = [20.2, 21.4] as const
export const SETO = [19.2, 20.2] as const
export const ANILLO = [5.6, 8.4] as const
/** Un camino como [ángulo, radio]; va de la mitad del anillo a la mitad de la banda, así las puntas no dejan hueco. */
const ESPIRAL: readonly (readonly [number, number])[] = [
  [225, 7],
  [206, 8.5],
  [189, 10.4],
  [164, 13.2],
  [149, 14.6],
  [130, 15.9],
  [110, 16.8],
  [90, 17.2],
  [74, 17.5],
  [66, 18.2],
  [61, 19.8],
  [58, 21.6],
  [55, 24],
]

/** La curva de Catmull-Rom entre los puntos, en ángulo y radio: sin quiebres y con las puntas donde se trazaron. */
function curva(giro: number): Punto[] {
  const punto = (i: number) =>
    ESPIRAL[Math.min(Math.max(i, 0), ESPIRAL.length - 1)] as readonly [number, number]
  const entre = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 *
    (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
  return ESPIRAL.slice(1).flatMap((_, i) => {
    const [a, b, c, d] = [punto(i - 1), punto(i), punto(i + 1), punto(i + 2)]
    return Array.from({ length: i === ESPIRAL.length - 2 ? 5 : 4 }, (_, k) => {
      const t = k / 4
      const g = entre(a[0], b[0], c[0], d[0], t)
      return en([0, 0], g + giro, entre(a[1], b[1], c[1], d[1], t), 0)
    })
  })
}

/** Los dos caminos en el marco de la isla: el segundo es el primero con media vuelta. */
export const CAMINOS: readonly Punto[][] = [curva(0), curva(180)]

export function distanciaACaminos(p: Punto): number {
  let min = Number.POSITIVE_INFINITY
  for (const linea of CAMINOS)
    for (let i = 1; i < linea.length; i++) {
      const [ax, ay] = linea[i - 1] as Punto
      const [bx, by] = linea[i] as Punto
      const [dx, dy] = [bx - ax, by - ay]
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)),
      )
      min = Math.min(min, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy))
    }
  return min
}

/** A qué distancia del centro pasa el eje de la calle que rodea la isla, mirando hacia `g` grados. */
function hastaLaCalle(
  centro: Punto,
  g: number,
  calles: readonly (readonly Punto[])[],
  radio: number,
): number {
  const [ux, uy] = en([0, 0], g, 1, 0)
  let min = Number.POSITIVE_INFINITY
  for (const linea of calles)
    for (let i = 1; i < linea.length; i++) {
      const [p, q] = [linea[i - 1] as Punto, linea[i] as Punto]
      const [ax, ay] = [p[0] - centro[0], p[1] - centro[1]]
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
      const det = ux * dy - uy * dx
      if (Math.abs(det) < 1e-9) continue
      const r = (ax * dy - ay * dx) / det
      const t = (ax * uy - ay * ux) / det
      if (t >= 0 && t <= 1 && r > radio && r < min) min = r
    }
  // Sin calle en esa dirección, el ancho medio del arroyo.
  return min < 45 ? min : 32
}

/**
 * El arroyo de una glorieta, en dos mitades: es más ancho que la línea con que se dibuja la calle, y sin esto quedaba
 * una franja de pasto junto a la isla. Llega al eje de la calle, así que no asoma a ningún acercamiento.
 */
export function arroyo(
  centro: Punto,
  calles: readonly (readonly Punto[])[],
  radio: number,
): Punto[][] {
  return [0, 180].map((g0) => {
    const g = Array.from({ length: 46 }, (_, i) => g0 + i * 4)
    return [
      ...g.map((a) => en(centro, a, hastaLaCalle(centro, a, calles, radio), 0)),
      ...g.reverse().map((a) => en(centro, a, radio - 0.1, 0)),
    ]
  })
}

/**
 * Un seto recortado hecho de matas: filas pegadas dentro de un sector de aro, alternadas, de modo que se leen como una
 * sola masa. Nunca un bloque verde.
 */
export function seto(
  centro: Punto,
  [dentro, fuera]: readonly [number, number],
  g0: number,
  g1: number,
): Punto[] {
  const PASO = 0.9
  const filas = Math.max(1, Math.round((fuera - dentro) / PASO))
  return Array.from({ length: filas }, (_, f) => {
    const r = dentro + ((f + 0.5) * (fuera - dentro)) / filas
    const grados = (PASO * 180) / (Math.PI * r)
    const n = Math.floor((g1 - g0) / grados) + 1
    return Array.from({ length: n }, (_, i) => g0 + (i + (f % 2) / 2) * grados)
      .filter((g) => g <= g1)
      .map((g) => en(centro, g, r, 0))
  }).flat()
}

/** Un sector de aro entre dos radios, de `g0` a `g1`. */
export function arco(o: Punto, [dentro, fuera]: readonly [number, number], g0: number, g1: number) {
  const n = Math.ceil((g1 - g0) / 6)
  const g = Array.from({ length: n + 1 }, (_, i) => g0 + ((g1 - g0) * i) / n)
  return [
    ...g.map((a) => en(o, a, fuera, 0)),
    ...g.reverse().map((a) => en(o, a, dentro, 0)),
  ] as Punto[]
}

/** Los tramos de un aro que no pisan un camino, como [desde, hasta] en grados. */
export function libres([dentro, fuera]: readonly [number, number]): [number, number][] {
  const PASO = 2
  const margen = ANCHO_DEL_CAMINO_M / 2 + 0.2
  const libre = (g: number) =>
    [dentro, (dentro + fuera) / 2, fuera].every(
      (r) => distanciaACaminos(en([0, 0], g, r, 0)) > margen,
    )
  // Se empieza en un hueco para que ningún tramo quede partido en los 360.
  let inicio = 0
  while (libre(inicio) && inicio < 360) inicio += PASO
  const tramos: [number, number][] = []
  for (let g = inicio; g < inicio + 360; g += PASO) {
    if (!libre(g) || !libre(g + PASO)) continue
    const ultimo = tramos.at(-1)
    if (ultimo && ultimo[1] === g) ultimo[1] = g + PASO
    else tramos.push([g, g + PASO])
  }
  return tramos
}

export function disponerGlorieta(
  [o]: readonly Punto[],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const centro = o as Punto
  const mover = ([x, y]: Punto): Punto => [centro[0] + x, centro[1] + y]
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const piso = (
    nombre: string,
    p: readonly Punto[],
    superficie: 'asfalto' | 'concreto' | 'tierra',
  ): void => {
    suelos.push({
      nombre,
      anillo: anillo(p),
      superficie,
      sinBorde: true,
      ...(superficie === 'concreto' ? { losas: true as const } : {}),
    })
  }
  for (const mitad of arroyo(centro, calles, RADIO_M))
    piso('Arroyo de la glorieta', mitad, 'asfalto')
  for (const [nombre, radios] of [
    ['Banqueta de la glorieta', BANDA],
    ['Anillo del centro', ANILLO],
  ] as const)
    for (const g of [0, 180]) piso(nombre, arco(centro, radios, g, g + 180), 'concreto')
  CAMINOS.forEach((linea, i) => {
    // Las dos orillas del camino, sin más suavizado: las puntas quedan donde se trazaron.
    const orilla = (lado: number): Punto[] =>
      linea.map((p, k) => {
        const a = linea[k - 1] ?? p
        const b = linea[k + 1] ?? p
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const s = (lado * ANCHO_DEL_CAMINO_M) / 2
        return mover([p[0] - ((b[1] - a[1]) / l) * s, p[1] + ((b[0] - a[0]) / l) * s])
      })
    piso(`Camino ${i + 1}`, [...orilla(1), ...orilla(-1).reverse()], 'concreto')
  })
  piso('Jardinera', ovalo(centro, ANILLO[0], ANILLO[0], 0, 32), 'tierra')
  for (const [g0, g1] of libres(MURO))
    elevadas.push({
      anillo: anillo(arco(centro, MURO, g0, g1)),
      tipo: 'piedra',
      base: 0,
      height: 0.7,
    })
  // El pretil bajo de la jardinera.
  for (const g of [0, 180])
    elevadas.push({
      anillo: anillo(arco(centro, [ANILLO[0] - 0.3, ANILLO[0]], g, g + 180)),
      tipo: 'piedra',
      base: 0,
      height: 0.35,
    })
  const enAro = (r: number, cuantas: number): Punto[] =>
    Array.from({ length: cuantas }, (_, i) => en(centro, (i * 360) / cuantas, r, 0))
  const plantas: { especie: Especie; sitios: Punto[] }[] = [
    // Fuera, matas claras; dentro, el seto oscuro. Los dos se abren donde pasa un camino.
    {
      especie: 'dalea',
      sitios: libres(SALVIA).flatMap(([g0, g1]) => seto(centro, SALVIA, g0, g1)),
    },
    { especie: 'salvia', sitios: libres(SETO).flatMap(([g0, g1]) => seto(centro, SETO, g0, g1)) },
    // Las matas de la grava. No hay gramíneas en el catálogo: van daleas, que son bajas.
    { especie: 'dalea', sitios: [...enAro(4.5, 16), ...enAro(2.8, 7)] },
  ]
  return {
    edificios: [],
    suelos,
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas,
    plantas,
    // Toda la isla: ni la retícula ni la cobertura abierta siembran aquí.
    despejado: [anillo(ovalo(centro, RADIO_M, RADIO_M, 0, 32))],
    contorno: ovalo(centro, ANILLO[0], ANILLO[0], 0, 16),
  }
}
