/**
 * Plaza Luna (data/geographic/conjuntos.json, `tipo: "luna"`). Marco (a, b) en metros: `a` corre a lo largo del
 * edificio, de la punta norponiente a la suroriente, y `b` sale de la fachada hacia el nororiente; el origen (`eje`)
 * está en el centro de la punta norponiente. Lo construido es un edificio de dos pisos con su escalera al frente y el
 * estacionamiento delante; la siguiente fase es terreno de obra con un edificio en arco todavía en estructura. El contorno sale de las marcas del
 * propietario ajustadas a las calles de OpenStreetMap; el fondo y el estacionamiento se estimaron con sus fotos.
 */
import {
  ANCHO_DE_LUNA,
  ANCHO_DE_XENICA,
  PISO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { bahiasEnCurva, remuestrea, suaviza } from './bahias.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { bocaDirigida, type Conjunto, type EdificioConjunto } from './conjuntos.ts'

const B = ANCHO_DE_LUNA
const ALTURA = 2 * PISO + 0.8
/** Modelos: 0 la bahía de la punta con su pérgola, 1 la bahía y 2 la de la escalera. */
const EDIFICIO: readonly Pieza[] = [
  ['Punta', [0, -7, B, 7], 'norte', 1, 0, ALTURA],
  ['Locales', [B, -7, 5 * B, 7], 'norte', 4, 1, ALTURA],
  ['Escalera', [5 * B, -7, 6 * B, 7], 'norte', 1, 2, ALTURA],
  ['Locales del sur', [6 * B, -7, 13 * B, 7], 'norte', 7, 1, ALTURA],
]
const PASO: readonly Punto[] = [
  [25.2, 8.8],
  [30.2, 8.8],
  [30.2, 20.2],
  [25.2, 20.2],
]
const CAJONES: readonly Punto[] = [
  [0.9, 8.8],
  [65.4, 8.8],
  [65.4, 20.4],
  [9, 20],
]
/** El arranque de la entrada dentro del estacionamiento: sin rayas de cajón. */
const ANTE_LA_BOCA: readonly Punto[] = [
  [0.9, 8.8],
  [9, 8.8],
  [9, 18],
  [7, 17.24],
]
/** La siguiente fase, en obra, hasta la marca del propietario; la calle la tapa y la malla se retira de ella. */
const OBRA: readonly Punto[] = [
  [10.6, 26.1],
  [60, 33.3],
  [70.3, 38],
  [79.7, 44.6],
  [90.3, 50],
  [101.6, 53.9],
  [107.2, 55],
  [124, 55],
  [151.4, 51],
  // Del oriente al poniente por el eje del carril interior de Circuito Ceiba: el terreno llega bajo la calzada.
  [159, 88],
  [153.5, 100.4],
  [123.1, 106.8],
  [96.7, 107],
  [73, 98.7],
  [54.6, 90.8],
  [48.5, 86],
  [37.1, 77.1],
  [20.5, 59.1],
  [9, 40],
  [10.1, 26.4],
]
/** Borde del edificio en obra que da a la plaza, sobre la marca del propietario. Crece hacia la avenida. */
const INTERIOR_EN_OBRA: readonly Punto[] = [
  [51.9, 36.8],
  [60.2, 48.2],
  [70.4, 58.1],
  [80.2, 66.3],
  [89.5, 71.9],
]
const FONDO_EN_OBRA = 20
const PATIO: readonly Punto[] = [
  [96, 60],
  [132, 60],
  [132, 74],
  [96, 74],
]
/** La grúa torre (modelo 4) y los contenedores (modelo 5), los mismos de Carvani, al oriente del edificio en obra. */
const EQUIPO: readonly Pieza[] = [
  ['Grúa torre', [95, 90, 145, 93], 'sur', 1, 4, 44.4],
  ...[100, 107.5, 115, 122.5].map(
    (a): Pieza => ['Contenedor de obra', [a, 63, a + 6.1, 65.44], 'sur', 1, 5, 2.6],
  ),
  ...[107.5, 115].map(
    (a): Pieza => ['Contenedor de obra', [a, 67.5, a + 6.1, 69.94], 'sur', 1, 5, 2.6],
  ),
]
/** El edificio en obra (modelo 3): estructura de concreto de dos niveles en arco. La altura es estimada. */
const enObra = (eje: readonly [Punto, Punto]): EdificioConjunto[] => {
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const vector = ([a, b]: Punto): Punto => [a * u[0] - b * u[1], a * u[1] + b * u[0]]
  const aMundo = (p: Punto): Punto => {
    const [x, y] = vector(p)
    return [eje[0][0] + x, eje[0][1] + y]
  }
  const borde = suaviza(remuestrea(INTERIOR_EN_OBRA, ANCHO_DE_XENICA), 4)
  return bahiasEnCurva(borde, () => FONDO_EN_OBRA).map((bahia, k) => {
    const { centro, mira, fondo } = bahia
    const t: Punto = [-mira[1], mira[0]]
    const esquina = (s: number, p: number): Punto =>
      aMundo([centro[0] + t[0] * s - mira[0] * p, centro[1] + t[1] * s - mira[1] * p])
    const m = bahia.largo / 2
    return {
      nombre: `Estructura en obra ${k + 1}`,
      anillo: [
        esquina(-m, 0),
        esquina(m, 0),
        esquina(m, fondo),
        esquina(-m, fondo),
        esquina(-m, 0),
      ],
      altura: 2 * PISO,
      tono: 'B',
      modelo: 3,
      ala: { frente: aMundo(centro), mira: vector(mira), largo: bahia.largo, fondo },
    }
  })
}
// En la franja de jardín que separa el estacionamiento de la obra.
const ARBOLES: readonly Punto[] = [
  [14, 23.6],
  [21, 24.4],
  [34, 26.1],
  [40, 26.8],
  [46, 27.6],
  [52, 28.3],
  [59, 30],
]

export const disponerLuna = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => {
  // La entrada arranca sobre la orilla norponiente del estacionamiento y sale a escuadra hacia Circuito Ceiba: si
  // empieza adentro o sale sesgada, su contorno se ve encimado con el del estacionamiento.
  const boca = bocaDirigida(eje, calles, {
    desde: [4.95, 14.4],
    dir: [-0.81, 0.586],
    ancho: 7,
    sinCalle: 14,
    libre: 0.8,
  })
  const suelos: readonly Suelo[] = [
    ['Terreno de la siguiente fase', OBRA, 'obra'],
    ['Patio de materiales', PATIO, 'concreto'],
    [
      'Puerta de obra',
      bocaDirigida(eje, calles, {
        desde: [135, 92],
        dir: [0.2, 0.98],
        ancho: 8,
        sinCalle: 14,
        ensanche: 2.2,
        libre: 0.8,
      }),
      'concreto',
    ],
    ['Banqueta de los locales', [0, 7, 65.4, 8.8], 'concreto'],
    [
      'Jardín junto a la obra',
      [
        [9, 20],
        [65.4, 20.4],
        [65.4, 35.8],
        [60, 33.3],
        [10.6, 26.1],
        [10.1, 26.4],
      ],
      'cesped',
    ],
    [
      'Estacionamiento de Plaza Luna',
      // La entrada es parte del mismo suelo: como dos superficies, la orilla de una cruzaba la boca de la otra.
      [...CAJONES, ...boca],
      'estacionamiento',
      {
        rumbo: 0,
        accesos: [[4.95, 14.4]],
        huecos: [PASO, boca, ANTE_LA_BOCA],
        alCalzada: true,
      },
    ],
    ['Paso a la escalera', PASO, 'concreto'],
  ]
  const c = disponer(eje, calles, [...EDIFICIO, ...EQUIPO], suelos, ARBOLES)
  return { ...c, edificios: [...c.edificios, ...enObra(eje)] }
}
