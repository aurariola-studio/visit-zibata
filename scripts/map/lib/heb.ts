/**
 * H-E-B (data/geographic/conjuntos.json, `tipo: "heb"`): la tienda, su banqueta, el patio de carga y el estacionamiento
 * con sus velarias. Las medidas van en metros al oriente (`a`) y al norte (`b`) de `eje[0]`, y salen de las calles
 * internas de OpenStreetMap: entre sus pasillos caben seis franjas de cajones, cada una con dos velarias. La fachada
 * sale de las fotos del propietario. Es una disposición plausible, no un levantamiento.
 *
 * Las calles de OpenStreetMap se conservan, y el build falla si una pieza las pisa. Funciones puras: sin azar.
 */
import {
  ANCHO_DE_HEB,
  FONDO_DE_HEB,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { stableUnit } from './classify.ts'
import { type Conjunto, casco, distancia, muestras } from './conjuntos.ts'

const LIBRE_EDIFICIO = 1.5
const LIBRE_ESTACIONAMIENTO = 1.9
const ANCHO_VELARIA = 4.8
const ENTRE_VELARIAS = 1.2
/**
 * La tienda. El contorno trazado antes sobre Sentinel-2 llegaba a a = 49 y b = 58, encima de la calle del frente y de la
 * del norte: aquí se retira lo justo, y atrás queda el patio de carga.
 */
const TIENDA = { a0: -40, a1: -40 + FONDO_DE_HEB, b0: -59, b1: -59 + ANCHO_DE_HEB }
/** Cada franja de cajones, a 2 m de los ejes que la rodean, y sus velarias: [centro a, centro b, largo, grados]. */
const FRANJAS: readonly { puntos: readonly Punto[]; velaria: [number, number, number, number] }[] =
  [
    {
      puntos: [
        [66.5, -58],
        [72, -60.8],
        [126, -60.8],
        [128.5, -56],
        [126.4, -44.5],
        [66.5, -47.1],
      ],
      velaria: [96, -53.2, 52, 1.3],
    },
    {
      puntos: [
        [50.2, -42.8],
        [63, -42.8],
        [126.2, -39.9],
        [123, -25.5],
        [50.2, -27.1],
      ],
      velaria: [87, -34, 64, 2],
    },
    {
      puntos: [
        [50.2, -22.8],
        [122.4, -20.9],
        [119.9, -7.6],
        [49.5, -9.5],
      ],
      velaria: [85, -15, 61, 1.5],
    },
    {
      puntos: [
        [49.5, -4.8],
        [118.8, -3.1],
        [115.8, 11.3],
        [49.5, 8],
      ],
      velaria: [82.5, 3, 58, 2.4],
    },
    {
      puntos: [
        [49.5, 12.7],
        [115.4, 16.1],
        [112.8, 28.8],
        [110, 29.7],
        [49.5, 28.9],
      ],
      velaria: [80.5, 21.5, 54, 1.9],
    },
    {
      puntos: [
        [49.7, 33.5],
        [105, 34.6],
        [105, 47.7],
        [56, 46.8],
        [51, 43.5],
        [49.7, 41],
      ],
      velaria: [78, 40.5, 46, 0.6],
    },
  ]

/**
 * Las franjas de árboles entre el lote y las dos avenidas, cada una guiada por líneas quebradas: dos junto al Circuito
 * Paseo Tunas (oriente) y dos a cada lado de la entrada, hacia Paseo de las Pitahayas (sur).
 */
const HILERAS: readonly (readonly Punto[])[] = [
  [
    [138, -56],
    [131, -23],
    [124, 14],
    [121, 31],
    [121, 44],
  ],
  [
    [147, -57],
    [140, -23],
    [133, 14],
    [130, 31],
  ],
  [
    [-46, -65],
    [36, -65],
  ],
  [
    [-42, -72],
    [36, -72],
  ],
  [
    [68, -69],
    [128, -70],
  ],
  [
    [70, -76],
    [128, -79],
  ],
]
const PASO_DE_HILERA = 7
/** Cuánto se sale cada árbol de su línea, a cada lado, para que no se vea formado. */
const DESORDEN = 3

/** Un punto cada `PASO_DE_HILERA` m a lo largo de la línea, corrido siempre igual según dónde cae. */
function sembrar(linea: readonly Punto[]): Punto[] {
  return linea.slice(1).flatMap((q, i) => {
    const p = linea[i] as Punto
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / PASO_DE_HILERA))
    return Array.from({ length: n }, (_, k): Punto => {
      const a = p[0] + ((q[0] - p[0]) * k) / n
      const b = p[1] + ((q[1] - p[1]) * k) / n
      const correr = (eje: string) => (stableUnit(`${a},${b}:${eje}`) - 0.5) * 2 * DESORDEN
      return [a + correr('a'), b + correr('b')]
    })
  })
}

export function disponerHeb(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largoEje = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largoEje, (eje[1][1] - eje[0][1]) / largoEje]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  const anillo = (puntos: readonly Punto[]): Punto[] =>
    [...puntos, puntos[0] as Punto].map(([a, b]) => aMundo(a, b))
  const rect = (a0: number, b0: number, a1: number, b1: number): Punto[] =>
    anillo([
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ])

  const medio = (TIENDA.b0 + TIENDA.b1) / 2
  const tienda = {
    nombre: 'H-E-B',
    anillo: rect(TIENDA.a0, TIENDA.b0, TIENDA.a1, TIENDA.b1),
    altura: 3 * PISO,
    tono: 'B' as const,
    modelo: 0,
    ala: { frente: aMundo(TIENDA.a1, medio), mira: u, largo: ANCHO_DE_HEB, fondo: FONDO_DE_HEB },
  }
  const franjas = FRANJAS.map((f, i) => ({
    nombre: `Estacionamiento, franja ${i + 1}`,
    anillo: anillo(f.puntos),
    superficie: 'estacionamiento' as const,
    rumbo: f.velaria[3],
  }))
  // Dos por franja, una por fila de coches. Cada anillo empieza por la orilla de afuera: ahí van sus columnas.
  const velarias = FRANJAS.flatMap(({ velaria: [a, b, largo, grados] }, i) => {
    const rad = (grados * Math.PI) / 180
    const [cos, sen] = [Math.cos(rad), Math.sin(rad)]
    /** `s` a lo largo (-1 o 1) y `t` metros desde la línea central de la franja. */
    const punto = (s: number, t: number): Punto => [
      a + (s * largo * cos) / 2 - t * sen,
      b + (s * largo * sen) / 2 + t * cos,
    ]
    return [-1, 1].map((lado) => {
      const dentro = (lado * ENTRE_VELARIAS) / 2
      const fuera = dentro + lado * ANCHO_VELARIA
      return {
        nombre: `Velaria ${i + 1}${lado < 0 ? 'a' : 'b'}`,
        lona: true,
        anillo: anillo([punto(-1, fuera), punto(1, fuera), punto(1, dentro), punto(-1, dentro)]),
      }
    })
  })

  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  if (muestras(tienda.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
    throw new Error(`heb: la tienda queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  for (const s of franjas)
    if (
      muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO) ||
      calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], s.anillo)))
    )
      throw new Error(`heb: una calle pisa "${s.nombre}"`)

  const suelos: Conjunto['suelos'] = [
    // El pavimento de todo el estacionamiento va primero: las franjas se pintan encima.
    {
      nombre: 'Pavimento',
      anillo: anillo([
        [45, -63],
        [128, -63],
        [134, -55],
        [117, 30],
        [117, 53],
        [45, 49],
      ]),
      superficie: 'asfalto',
    },
    // Arriba termina en diagonal, montado en la calle del norte, que muere en esa esquina.
    {
      nombre: 'Patio de carga',
      anillo: anillo([
        [-48, TIENDA.b0],
        [TIENDA.a0, TIENDA.b0],
        [TIENDA.a0, 48],
        [-41.5, 50],
        [-51, 39.5],
        [-48, 36],
      ]),
      superficie: 'asfalto',
    },
    {
      nombre: 'Banqueta del frente',
      anillo: rect(TIENDA.a1, TIENDA.b0, 45.4, TIENDA.b1),
      superficie: 'concreto',
    },
    ...franjas,
  ]

  const esquinas = [tienda, ...suelos].flatMap((p) => p.anillo.slice(0, -1))
  return {
    edificios: [tienda],
    suelos,
    pergolas: velarias,
    andadores: [],
    arboles: HILERAS.flatMap(sembrar).map(([a, b]) => aMundo(a, b)),
    contorno: casco(esquinas, 1),
  }
}
