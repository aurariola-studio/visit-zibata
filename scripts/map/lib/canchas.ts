/**
 * Las rayas de las canchas que van a ras de suelo (volumenes-propios.json, `canchas`). Salen del rectángulo de la
 * cancha al preparar el mapa y viajan en las teselas: dibujarlas no le cuesta nada al navegador.
 */
import type { Feature, Polygon, Position } from 'geojson'
import { ANCHO_FRANJA_M } from '../../../src/features/map/style/franjas.ts'
import { type OpcionesDeEstacionamiento, trazarEstacionamiento } from './estacionamiento.ts'
import { roundPositions } from './geo.ts'

const METROS_POR_GRADO = 111_320

type Punto = [number, number]

/** Arco en el plano de la cancha, de `desde` a `hasta` en vueltas. */
const arco = (cu: number, cv: number, r: number, desde: number, hasta: number): Punto[] =>
  Array.from({ length: 13 }, (_, k) => {
    const t = (desde + ((hasta - desde) * k) / 12) * 2 * Math.PI
    return [cu + Math.cos(t) * r, cv + Math.sin(t) * r]
  })

const caja = (u0: number, u1: number, v: number): Punto[] => [
  [u0, -v],
  [u1, -v],
  [u1, v],
  [u0, v],
  [u0, -v],
]

/** `a` y `b` son el medio largo y el medio ancho en metros; u corre a lo largo. */
function rayas(superficie: string | undefined, a: number, b: number): Punto[][] {
  // Una sola hilera de cajones de 2,6 m, para una franja sin rumbo: la que da a una calle y no necesita pasillo propio.
  if (superficie === 'estacionamiento') {
    const n = Math.floor((2 * a) / 2.6)
    return Array.from({ length: n + 1 }, (_, k): Punto[] => {
      const u = (k - n / 2) * 2.6
      return [
        [u, -b],
        [u, b],
      ]
    })
  }
  if (superficie === 'futbol') {
    const A = a - 1.5
    const B = b - 1.5
    const salida = [
      caja(-A, A, B),
      [
        [0, -B],
        [0, B],
      ] as Punto[],
      arco(0, 0, Math.min(9.15, B * 0.28), 0, 1),
    ]
    for (const lado of [-1, 1]) {
      salida.push(caja(lado * A, lado * A * 0.69, B * 0.59))
      salida.push(caja(lado * A, lado * A * 0.9, B * 0.27))
    }
    return salida
  }
  if (
    superficie === 'basquetbol' ||
    superficie === 'basquetbol-azul' ||
    superficie === 'basquetbol-gris'
  ) {
    const A = a - 1.5
    const B = b - 1.5
    // Una sola escala para que el trazo reglamentario (28 x 15 m) quepa a lo largo y a lo ancho.
    const s = Math.min(A / 14, B / 7.5)
    const radio = 6.75 * s
    const vEsquina = B - 0.9 * s
    const fi = Math.asin(Math.min(1, vEsquina / radio))
    const salida = [
      caja(-A, A, B),
      [
        [0, -B],
        [0, B],
      ] as Punto[],
      arco(0, 0, 1.8 * s, 0, 1),
    ]
    for (const lado of [-1, 1]) {
      const libre = lado * (A - 5.8 * s)
      const centro = lado * (A - 1.6 * s)
      const medio = lado > 0 ? 0.5 : 0
      salida.push(caja(lado * A, libre, 2.45 * s))
      salida.push(arco(libre, 0, 1.8 * s, medio - 0.25, medio + 0.25))
      // El triple: un arco desde el aro y, hasta la línea de fondo, dos rectas paralelas a la banda.
      const vuelta = fi / (2 * Math.PI)
      salida.push(arco(centro, 0, radio, medio - vuelta, medio + vuelta))
      const uExtremo = centro - lado * radio * Math.cos(fi)
      for (const v of [-vEsquina, vEsquina]) {
        salida.push([
          [uExtremo, v],
          [lado * A, v],
        ])
      }
    }
    return salida
  }
  if (superficie === 'mesa') {
    return [
      caja(-a, a, b),
      [
        [0, -b],
        [0, b],
      ],
    ]
  }
  if (superficie === 'pickleball' || superficie === 'pickleball-terracota') {
    // Contorno, la red a la mitad, la zona de no volea a 2,13 de sus 6,7 m y la línea que parte cada saque.
    const cocina = (a * 2.13) / 6.7
    return [
      caja(-a, a, b),
      ...[-cocina, 0, cocina].map((u): Punto[] => [
        [u, -b],
        [u, b],
      ]),
      ...[-1, 1].map((lado): Punto[] => [
        [lado * cocina, 0],
        [lado * a, 0],
      ]),
    ]
  }
  if (superficie === 'padel' || superficie === 'padel-azul') {
    const A = a - 0.3
    const B = b - 0.3
    const saque = A * 0.695
    return [
      caja(-A, A, B),
      [
        [0, -b],
        [0, b],
      ],
      [
        [-saque, -B],
        [-saque, B],
      ],
      [
        [saque, -B],
        [saque, B],
      ],
      [
        [-saque, 0],
        [saque, 0],
      ],
    ]
  }
  return []
}

/**
 * El giro (grados desde el este) de las hileras de un lote, el que elige el generador de estacionamientos
 * (`estacionamiento.ts`) entre los de sus lados largos y sus perpendiculares.
 */
export function mejorRumbo(anillo: Position[]): number {
  return Math.round((trazarEstacionamiento(anillo).rumbo % 180) * 10) / 10
}

/**
 * Lo que acompaña a las hileras de un estacionamiento de forma libre: las islas (una cada diez cajones y una mediana
 * entre módulos) como anillos [lng, lat], los sitios de los árboles de las medianas y los de las matas de las islas.
 * El giro que se dé es solo una pista: el generador prueba los de los lados del lote y se queda con el que más cabe.
 */
export function detalleDeEstacionamiento(
  anillo: Position[],
  rumbo: number,
  opciones?: OpcionesDeEstacionamiento,
): { islas: Position[][]; arboles: Position[]; arbustos: Position[] } {
  const { islas, arboles, arbustos } = trazarEstacionamiento(anillo, rumbo, opciones)
  return { islas, arboles, arbustos }
}

/** Líneas [lng, lat] de una cancha. Solo un rectángulo (cuatro esquinas) lleva rayas; otra forma queda lisa. */
export function lineasDeCancha(
  anillo: Position[],
  superficie: string | undefined,
  rumbo?: number,
  opciones?: OpcionesDeEstacionamiento,
): Position[][] {
  if (superficie === 'estacionamiento' && rumbo !== undefined)
    return trazarEstacionamiento(anillo, rumbo, opciones).lineas
  const esquinas = anillo.slice(0, -1)
  if (esquinas.length !== 4) return []
  const lng0 = esquinas.reduce((s, p) => s + (p[0] ?? 0) / 4, 0)
  const lat0 = esquinas.reduce((s, p) => s + (p[1] ?? 0) / 4, 0)
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const m = esquinas.map(
    (p): Punto => [((p[0] ?? 0) - lng0) * porLng, ((p[1] ?? 0) - lat0) * METROS_POR_GRADO],
  )
  const lado = (i: number): Punto => {
    const p = m[i] as Punto
    const q = m[(i + 1) % 4] as Punto
    return [q[0] - p[0], q[1] - p[1]]
  }
  const [primero, segundo] = [lado(0), lado(1)]
  const largo = Math.hypot(...primero) >= Math.hypot(...segundo) ? primero : segundo
  const medioLargo = Math.hypot(...largo) / 2
  const medioAncho = Math.min(Math.hypot(...primero), Math.hypot(...segundo)) / 2
  const [ux, uy] = [largo[0] / (2 * medioLargo), largo[1] / (2 * medioLargo)]
  return rayas(superficie, medioLargo, medioAncho).map((linea) =>
    roundPositions(
      linea.map(([u, v]) => [
        lng0 + (u * ux - v * uy) / porLng,
        lat0 + (u * uy + v * ux) / METROS_POR_GRADO,
      ]),
    ),
  )
}

/**
 * Franjas de corte del pasto de una cancha de fútbol: una línea cada 10 m a lo largo (cada una de ANCHO_FRANJA_M
 * de ancho, de lado a lado de la cancha), así que alternan con el verde de fondo. Solo rectángulos de cuatro
 * esquinas; el resto no lleva franjas.
 */
export function franjasDeCancha(anillo: Position[], superficie: string | undefined): Position[][] {
  if (superficie !== 'futbol') return []
  const esquinas = anillo.slice(0, -1)
  if (esquinas.length !== 4) return []
  const lng0 = esquinas.reduce((s, p) => s + (p[0] ?? 0) / 4, 0)
  const lat0 = esquinas.reduce((s, p) => s + (p[1] ?? 0) / 4, 0)
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const m = esquinas.map(
    (p): Punto => [((p[0] ?? 0) - lng0) * porLng, ((p[1] ?? 0) - lat0) * METROS_POR_GRADO],
  )
  const lado = (i: number): Punto => {
    const [p, q] = [m[i] as Punto, m[(i + 1) % 4] as Punto]
    return [q[0] - p[0], q[1] - p[1]]
  }
  const [primero, segundo] = [lado(0), lado(1)]
  const largo = Math.hypot(...primero) >= Math.hypot(...segundo) ? primero : segundo
  const medioLargo = Math.hypot(...largo) / 2
  const medioAncho = Math.min(Math.hypot(...primero), Math.hypot(...segundo)) / 2
  const [ux, uy] = [largo[0] / (2 * medioLargo), largo[1] / (2 * medioLargo)]
  const salida: Position[][] = []
  // Franjas centradas: la primera y la última quedan del color de fondo, para que el borde no cambie de tono.
  const n = Math.floor((2 * medioLargo) / ANCHO_FRANJA_M)
  for (let k = 1; k < n; k += 2) {
    const u = -medioLargo + (2 * medioLargo - n * ANCHO_FRANJA_M) / 2 + (k + 0.5) * ANCHO_FRANJA_M
    salida.push(
      roundPositions(
        [-medioAncho, medioAncho].map((v) => [
          lng0 + (u * ux - v * uy) / porLng,
          lat0 + (u * uy + v * ux) / METROS_POR_GRADO,
        ]),
      ),
    )
  }
  return salida
}

/** Marco de una cancha rectangular (cuatro esquinas): centro, eje largo y medidas, en metros. */
function marcoDeCancha(anillo: Position[]) {
  const esquinas = anillo.slice(0, -1)
  if (esquinas.length !== 4) return null
  const lng0 = esquinas.reduce((s, p) => s + (p[0] ?? 0) / 4, 0)
  const lat0 = esquinas.reduce((s, p) => s + (p[1] ?? 0) / 4, 0)
  const porLng = METROS_POR_GRADO * Math.cos((lat0 * Math.PI) / 180)
  const m = esquinas.map(
    (p): Punto => [((p[0] ?? 0) - lng0) * porLng, ((p[1] ?? 0) - lat0) * METROS_POR_GRADO],
  )
  const lado = (i: number): Punto => {
    const [p, q] = [m[i] as Punto, m[(i + 1) % 4] as Punto]
    return [q[0] - p[0], q[1] - p[1]]
  }
  const [primero, segundo] = [lado(0), lado(1)]
  const largo = Math.hypot(...primero) >= Math.hypot(...segundo) ? primero : segundo
  const a = Math.hypot(...largo) / 2
  const b = Math.min(Math.hypot(...primero), Math.hypot(...segundo)) / 2
  const [ux, uy] = [largo[0] / (2 * a), largo[1] / (2 * a)]
  const aLngLat = ([u, v]: Punto): Position => [
    lng0 + (u * ux - v * uy) / porLng,
    lat0 + (u * uy + v * ux) / METROS_POR_GRADO,
  ]
  return { a, b, aLngLat }
}

export type PiezaDeCancha = Feature<
  Polygon,
  {
    tipo: 'cristal' | 'malla' | 'metal' | 'galvanizado' | 'muro' | 'red' | 'porteria' | 'naranja'
    base: number
    height: number
  }
>

/** Grosor de las paredes y de los postes, en metros. */
const GROSOR_M = 0.12

/**
 * Piezas en 3D de una cancha rectangular, para extruir en las teselas (viajan en la capa `pergolas`, que ya es
 * la de las piezas elevadas). Pádel: paredes de cristal de 3 m en las testeras y en los 4 m de cada lateral
 * junto a ellas, malla metálica en el resto del lateral y sobre el cristal hasta 4 m, postes y red. Fútbol: las
 * dos porterías (7,32 x 2,44 m, o más angostas si la cancha lo es) con su red. Básquetbol: los dos tableros con
 * su poste y su aro. Otras superficies no llevan nada.
 */
export function piezasDeCancha(
  anillo: Position[],
  superficie: string | undefined,
): PiezaDeCancha[] {
  const basquet = superficie?.startsWith('basquetbol') ?? false
  if (!basquet && superficie !== 'padel' && superficie !== 'padel-azul' && superficie !== 'futbol')
    return []
  const marco = marcoDeCancha(anillo)
  if (!marco) return []
  const { a, b, aLngLat } = marco
  const salida: PiezaDeCancha[] = []
  const pieza = (
    tipo: PiezaDeCancha['properties']['tipo'],
    base: number,
    height: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ): void => {
    const anilloPieza = roundPositions(
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
        [u0, v0],
      ].map((p) => aLngLat(p as Punto)),
    )
    salida.push({
      type: 'Feature',
      properties: { tipo, base, height },
      geometry: { type: 'Polygon', coordinates: [anilloPieza] },
    })
  }
  const t = GROSOR_M
  if (superficie === 'futbol') {
    const A = a - 1.5
    const w = Math.min(3.66, b * 0.35)
    for (const lado of [-1, 1]) {
      const u = lado * A
      for (const v of [-w, w])
        pieza('porteria', 0, 2.44, u - t / 2, u + t / 2, v - t / 2, v + t / 2)
      pieza('porteria', 2.32, 2.44, u - t / 2, u + t / 2, -w, w)
      // La red: fondo, costados y techo, hasta 90 cm detrás de la línea.
      const [r0, r1] = [u, u + lado * 0.9].sort((p, q) => p - q) as [number, number]
      const fondo = u + lado * 0.9
      pieza('malla', 0, 2.2, fondo - 0.04, fondo + 0.04, -w, w)
      for (const v of [-w, w]) pieza('malla', 0, 2.2, r0, r1, v - 0.04, v + 0.04)
      pieza('malla', 2.2, 2.26, r0, r1, -w, w)
    }
    return salida
  }
  if (basquet) {
    const A = a - 1.5
    if (A < 3) return salida
    for (const lado of [-1, 1]) {
      const tramoU = (p: number, q: number): [number, number] =>
        [lado * p, lado * q].sort((x, y) => x - y) as [number, number]
      // Poste tras la línea de fondo, brazo, tablero de 1,8 m a 1,2 m dentro de la cancha y aro a 3,05 m.
      pieza('metal', 0, 3.3, ...tramoU(A + 0.3, A + 0.5), -0.1, 0.1)
      pieza('metal', 3.15, 3.3, ...tramoU(A - 1.2, A + 0.3), -0.07, 0.07)
      pieza('porteria', 2.9, 3.95, ...tramoU(A - 1.28, A - 1.2), -0.9, 0.9)
      pieza('naranja', 3, 3.1, ...tramoU(A - 1.73, A - 1.28), -0.23, 0.23)
    }
    return salida
  }
  // Pádel: el cristal de cada lateral cubre hasta 4 m desde la testera (la mitad si la cancha es corta).
  const L = Math.min(4, a / 2)
  for (const lado of [-1, 1]) {
    const [u0, u1] = lado > 0 ? [a - t, a] : [-a, -a + t]
    pieza('cristal', 0, 3, u0, u1, -b, b)
    pieza('malla', 3, 4, u0, u1, -b, b)
    for (const v of [-1, 1]) {
      const [c0, c1] = v > 0 ? [b - t, b] : [-b, -b + t]
      const [g0, g1] = lado > 0 ? [a - L, a] : [-a, -a + L]
      pieza('cristal', 0, 3, g0, g1, c0, c1)
      pieza('malla', 3, 4, g0, g1, c0, c1)
      pieza('malla', 0, 3, -a + L, a - L, c0, c1)
      const post = 0.14
      for (const u of [lado * a, lado * (a - L)])
        pieza('metal', 0, 4, u - post / 2, u + post / 2, v * b - post / 2, v * b + post / 2)
    }
  }
  pieza('red', 0.75, 1.0, -0.03, 0.03, -b + 0.1, b - 0.1)
  for (const v of [-1, 1])
    pieza('metal', 0, 1.05, -0.06, 0.06, v * (b - 0.1) - 0.06, v * (b - 0.1) + 0.06)
  return salida
}
