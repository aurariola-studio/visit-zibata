/**
 * Plaza Zielo (data/geographic/conjuntos.json, `tipo: "zielo"`): un solo edificio con un ala poniente larga, un
 * pasillo que lo cruza bajo las losas y un bloque oriente que sobresale al norte, y estacionamiento alrededor. Las medidas van en metros en un marco (a, b)
 * girado como el edificio: `a` hacia el oriente y `b` hacia el norte desde `eje[0]`. Salen del circuito de servicio de
 * OpenStreetMap que rodea la plaza y de la única huella abierta (el ala poniente); el bloque oriente es un estimado
 * sobre las fotos del propietario. Es una disposición plausible, no un levantamiento. El terreno real baja hacia el
 * sur y deja ver una planta más: el mapa es plano, así que van las tres que se ven desde la entrada.
 *
 * Las calles de OpenStreetMap se conservan, y el build falla si una pieza las pisa. Funciones puras: sin azar.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'
import { seMontanPoligonos } from './zuri.ts'

const LIBRE_EDIFICIO = 1.5
const LIBRE_ESTACIONAMIENTO = 1.9
const ALTURA = 3 * PISO + 0.5

/** Los tramos del edificio, de poniente a oriente y pegados: cada uno mira al norte y se parte en bahías iguales, con su modelo. */
const ALAS = [
  { nombre: 'Ala poniente', a0: -41, a1: -1, b0: -15, b1: 1, modelos: [0, 0, 0, 0, 0] },
  { nombre: 'Pasillo', a0: -1, a1: 3.5, b0: -13, b1: 1, modelos: [3] },
  // La primera bahía del bloque, junto al pasillo, lleva la celosía negra de la entrada.
  { nombre: 'Bloque oriente', a0: 3.5, a1: 36, b0: -13, b1: 7, modelos: [2, 1, 1, 1, 1] },
] as const

/**
 * Al poniente, junto a la calle y mirando hacia ella: el letrero de la plaza y un almacén sencillo (fotos del
 * propietario). [nombre, a del frente, b del centro, largo, fondo, alto, modelo]
 */
const ANEXOS = [
  ['Letrero', -73, -3, 3, 0.6, 10.8, 4],
  ['Almacén', -69, -13, 12, 9, 4, 5],
] as const

/** Los cajones, a los dos lados de cada pasillo, cada franja una sola hilera: [nombre, sus cuatro esquinas]. */
const CAMPOS: readonly (readonly [string, readonly Punto[]])[] = [
  [
    'sur, junto al ala poniente',
    [
      [-45, -21.6],
      [-0.9, -21.4],
      [-0.9, -15.4],
      [-45, -15.6],
    ],
  ],
  [
    'sur, junto al bloque oriente',
    [
      [-0.5, -21.4],
      [37.6, -21.1],
      [37.6, -15],
      [-0.5, -15.3],
    ],
  ],
  [
    'sur, orilla',
    [
      [-44, -31.4],
      [39, -30.8],
      [39, -26],
      [-44, -26.6],
    ],
  ],
  [
    'norponiente, junto al edificio',
    [
      [-45, 1.8],
      [-1.2, 1.8],
      [-1.2, 6.6],
      [-45, 6.6],
    ],
  ],
  [
    'norponiente, junto a la calle',
    [
      [-18, 8.4],
      [-6, 10.9],
      [-6, 15.5],
      [-18, 13],
    ],
  ],
  [
    'norponiente, orilla',
    [
      [-44, 12.2],
      [-9, 19.7],
      [-9, 24.8],
      [-44, 17.3],
    ],
  ],
  [
    'nororiente, junto al edificio',
    [
      [10, 13.4],
      [36, 18.8],
      [36, 23.8],
      [10, 18.4],
    ],
  ],
  [
    'nororiente, orilla',
    [
      [10, 23],
      [44, 30.1],
      [44, 35],
      [10, 28],
    ],
  ],
  [
    'oriente',
    [
      [38.4, -12.8],
      [43.6, -12.8],
      [46.6, 12.8],
      [41.4, 12.8],
    ],
  ],
  [
    'poniente',
    [
      [-50.8, -14.6],
      [-45.6, -14.6],
      [-45.6, -0.6],
      [-50.8, -0.6],
    ],
  ],
]
/** Todo lo que no es edificio ni cajón es pavimento: va primero y lo demás se pinta encima. */
const PAVIMENTO: readonly Punto[] = [
  [-52, -32],
  [40, -31.4],
  [47, -22],
  [53, 25],
  [46, 36],
  [9, 28.8],
  [6, 19],
  [-4, 17.4],
  [-9, 25.6],
  [-45, 18.2],
  [-55, 3],
  [-55, -20],
]
const ARBOLES: readonly Punto[] = [
  [-50, 13],
  [-45, 21],
  [-36, 23],
  [-27, 26],
  [-18, 27],
  [-12, 30],
  [11, 32],
  [19, 34],
  [28, 36],
  [37, 38],
  [-52, -27],
  [46, -25],
]

export function disponerZielo(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largoEje = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largoEje, (eje[1][1] - eje[0][1]) / largoEje]
  const norte: Punto = [-u[1], u[0]]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] + b * norte[0],
    eje[0][1] + a * u[1] + b * norte[1],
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

  const edificios = ALAS.flatMap((ala) => {
    const ancho = (ala.a1 - ala.a0) / ala.modelos.length
    return ala.modelos.map((modelo, k): EdificioConjunto => {
      const a = ala.a0 + k * ancho
      return {
        nombre: `${ala.nombre}, bahía ${k + 1}`,
        anillo: rect(a, ala.b0, a + ancho, ala.b1),
        altura: ALTURA,
        tono: 'B',
        modelo,
        ala: {
          frente: aMundo(a + ancho / 2, ala.b1),
          mira: norte,
          largo: ancho,
          fondo: ala.b1 - ala.b0,
        },
      }
    })
  })
  for (const [nombre, a, b, largo, fondo, altura, modelo] of ANEXOS)
    edificios.push({
      nombre,
      anillo: rect(a, b - largo / 2, a + fondo, b + largo / 2),
      altura,
      tono: 'B',
      modelo,
      ala: { frente: aMundo(a, b), mira: [-u[0], -u[1]], largo, fondo },
    })
  const campos = CAMPOS.map(([nombre, puntos]) => ({
    nombre: `Estacionamiento ${nombre}`,
    anillo: anillo(puntos),
    superficie: 'estacionamiento' as const,
  }))
  const suelos: Conjunto['suelos'] = [
    { nombre: 'Pavimento', anillo: anillo(PAVIMENTO), superficie: 'asfalto' },
    { nombre: 'Piso del pasillo', anillo: rect(-1, -15, 3.5, 8), superficie: 'concreto' },
    ...campos,
  ]

  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  for (const e of edificios)
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(`zielo: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  for (const s of campos) {
    if (
      muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO) ||
      calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], s.anillo)))
    )
      throw new Error(`zielo: una calle pisa "${s.nombre}"`)
    for (const e of edificios)
      if (seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`zielo: "${s.nombre}" se monta sobre "${e.nombre}"`)
  }

  const esquinas = [...edificios, ...suelos].flatMap((p) => p.anillo.slice(0, -1))
  return {
    edificios,
    suelos,
    pergolas: [],
    andadores: [],
    arboles: ARBOLES.map(([a, b]) => aMundo(a, b)),
    contorno: casco(esquinas, 1),
  }
}
