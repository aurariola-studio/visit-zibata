/**
 * Universidad Anáhuac Querétaro (data/geographic/conjuntos.json, `tipo: "anahuac"`): el campus entero, según el plano
 * aprobado por el propietario (2026-12-12). Marco (a, b) en metros, la retícula de sus edificios: `a` corre a lo largo
 * de ellos (al oriente sureste) y `b` hacia el norte noreste. Las posiciones salen de la imagen aérea del propietario
 * ajustada a las huellas de OpenStreetMap, con unos 3 m de margen; las alturas, de su plano de plantas y sus fotos.
 *
 * La capilla, los edificios A, B, C e IDEA, Liderazgo, el ABI, el estacionamiento techado, el polideportivo y los baños de las
 * canchas tienen su modelo. El portal de entrada, el
 * arco peatonal y el muro del acceso poniente son piezas elevadas.
 */
import * as turf from '@turf/turf'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import {
  ANCHO_DE_ANAHUAC_A,
  ANCHO_DE_ANAHUAC_ABI,
  ANCHO_DE_ANAHUAC_B,
  ANCHO_DE_ANAHUAC_BANOS,
  ANCHO_DE_ANAHUAC_C,
  ANCHO_DE_ANAHUAC_ESTACIONAMIENTO,
  ANCHO_DE_ANAHUAC_IDEA,
  ANCHO_DE_ANAHUAC_POLIDEPORTIVO,
  ANCHO_DE_CAPILLA,
  ANCHO_DE_LIDERAZGO,
  CUBOS_ANAHUAC_IDEA,
  FONDO_DE_ANAHUAC_A,
  FONDO_DE_ANAHUAC_ABI,
  FONDO_DE_ANAHUAC_B,
  FONDO_DE_ANAHUAC_BANOS,
  FONDO_DE_ANAHUAC_C,
  FONDO_DE_ANAHUAC_ESTACIONAMIENTO,
  FONDO_DE_ANAHUAC_IDEA,
  FONDO_DE_ANAHUAC_POLIDEPORTIVO,
  FONDO_DE_CAPILLA,
  FONDO_DE_LIDERAZGO,
  LOSA_ANAHUAC_IDEA,
  PATIO_ANAHUAC_A,
  PATIO_ANAHUAC_C,
  PISO,
  PLANTA_ANAHUAC_A,
  PLANTA_ANAHUAC_ABI,
  PLANTA_ANAHUAC_B,
  PLANTA_ANAHUAC_BANOS,
  PLANTA_ANAHUAC_C,
  PLANTA_ANAHUAC_ESTACIONAMIENTO,
  PLANTA_ANAHUAC_IDEA,
  PLANTA_ANAHUAC_POLIDEPORTIVO,
  PLANTA_CAPILLA,
  PLANTA_LIDERAZGO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import { bardaAlrededor, type Puerta, tramoComoAnillo } from './barda.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import {
  type Conjunto,
  distancia,
  type EdificioConjunto,
  muestras,
  type SueloConjunto,
} from './conjuntos.ts'
import { mueble } from './muebles.ts'
import { rayasDePaso } from './rayas.ts'
import { seMontanPoligonos } from './zuri.ts'

type Superficie = SueloConjunto['superficie']
type Anillo = readonly Punto[]

const caja = (a0: number, b0: number, a1: number, b1: number): Anillo => [
  [a0, b0],
  [a1, b0],
  [a1, b1],
  [a0, b1],
]

/**
 * La pista y las canchas van giradas respecto de la retícula: `s` corre al oriente y `t` al norte. Aquí se trazan las
 * piezas que siguen ese giro.
 */
const enPista = (s: number, t: number): Punto => [0.8197 * s - 0.5726 * t, 0.5726 * s + 0.8197 * t]
const rectPista = (s0: number, t0: number, s1: number, t1: number): Anillo => [
  enPista(s0, t0),
  enPista(s1, t0),
  enPista(s1, t1),
  enPista(s0, t1),
]

/** Hasta dónde llega el campus: tapa las huellas y los árboles sueltos de datos abiertos que quedan dentro. */
export const PERIMETRO: Anillo = [
  [-394, -52],
  [-236, -52],
  [-236, -58],
  [215, -58],
  [230, -55],
  [300, 0],
  [312, 12],
  [314, 90],
  [314, 160],
  [311, 182],
  [298, 196],
  [262, 205],
  [200, 212],
  [30, 208],
  [0, 194],
  [-100, 188],
  [-180, 182],
  [-250, 180],
  [-276, 175],
  [-323, 175],
  [-325, 166],
  [-396, 166],
  [-396, 70],
  [-390, 68],
  [-390, 11],
  [-394, 9],
]

/** Donde la barda se abre: la entrada del poniente, la peatonal y la principal, con su portal y sus calles. */
export const PUERTAS: readonly Puerta[] = [
  [-240, -70, -205, -48],
  [86, -70, 110, -40],
  [240, -70, 330, 80],
]

/** El límite de la zona en los datos abiertos. Entre él y el perímetro pavimentado queda la franja de vegetación. */
const LINDE: Anillo = [
  [316, 212],
  [292, 220],
  [96, 220],
  [-42, 217],
  [-430, 186],
  [-411, -65],
  [226, -67],
  [313, 12],
  [296, 18],
  [296, 42],
  [310, 71],
  [317, 126],
  [321, 201],
]

const PISTA: Anillo = [
  [-97.2, 97.4],
  [-84.4, 103.8],
  [-70.2, 106],
  [-56, 103.6],
  [-43.3, 97],
  [-33.1, 86.7],
  [-26.8, 73.8],
  [-24.6, 59.6],
  [-27, 45.5],
  [-33.7, 32.7],
  [-43.9, 22.6],
  [-109.1, -23.8],
  [-122, -30.2],
  [-136.2, -32.3],
  [-150.4, -30],
  [-163.2, -23.4],
  [-173.2, -13],
  [-179.6, -0.2],
  [-181.8, 14.1],
  [-179.3, 28.2],
  [-172.7, 40.9],
  [-162.4, 51.1],
]
const PASTO_DE_PISTA: Anillo = [
  [-92.7, 90.9],
  [-82, 96.2],
  [-70.3, 97.9],
  [-58.5, 96],
  [-48, 90.6],
  [-39.7, 82.1],
  [-34.4, 71.4],
  [-32.6, 59.6],
  [-34.6, 48],
  [-40.1, 37.4],
  [-48.6, 29.1],
  [-113.8, -17.3],
  [-124.4, -22.6],
  [-136.2, -24.3],
  [-147.8, -22.4],
  [-158.4, -17],
  [-166.7, -8.4],
  [-172, 2.3],
  [-173.8, 14],
  [-171.7, 25.7],
  [-166.3, 36.2],
  [-157.8, 44.5],
]

type Piso = readonly [string, Anillo, Superficie, number?]

const ANDADOR_DEL_CRUCE = caja(96.5, -71.1, 101.5, -58)

/** Una calle de `ancho` metros a lo largo de `puntos`, con las vueltas en inglete. */
const via = (puntos: Anillo, ancho: number): Punto[] => {
  const normales = puntos.slice(1).map((q, i): Punto => {
    const p = puntos[i] as Punto
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [((p[1] - q[1]) / l) * (ancho / 2), ((q[0] - p[0]) / l) * (ancho / 2)]
  })
  const orilla = (lado: number) =>
    puntos.map(([x, y], i): Punto => {
      const a = (normales[i - 1] ?? normales[i]) as Punto
      const b = (normales[i] ?? normales[i - 1]) as Punto
      const k = lado / (1 + (a[0] * b[0] + a[1] * b[1]) / (ancho / 2) ** 2)
      return [
        Math.round((x + (a[0] + b[0]) * k) * 100) / 100,
        Math.round((y + (a[1] + b[1]) * k) * 100) / 100,
      ]
    })
  return [...orilla(1), ...orilla(-1).reverse()]
}

/**
 * La calle que rodea el campus: entra por la puerta del poniente, sube junto a las canchas, corre por el norte y baja
 * por el oriente hasta la entrada principal. Los tramos del norte y del oriente salen de la aérea del propietario; el
 * del poniente no aparece en ella y va estimado.
 */
const CIRCUITO = via(
  [
    [-205, -14],
    [-205, 30],
    [-214, 60],
    [-214, 150],
    [-198, 168],
    [-100, 178],
    [0, 185],
    [34, 198],
    [200, 201],
    [258, 195],
    [284, 185],
    [297, 165],
    [297, 72],
  ],
  8,
)

/**
 * El patio de asfalto de la entrada del poniente. Con la calle de servicio solo se junta detrás del pórtico, para que
 * ningún coche entre sin pasar por él.
 */
const PATIO_PONIENTE: Anillo = [
  [-236, -68],
  [-209.5, -68],
  [-209.5, -42],
  [-196, -42],
  [-196, -14],
  [-214, -14],
  [-214, -30],
  [-228, -30],
  [-236, -40],
]

/** Lo que está medido o señalado por el propietario: calles, andadores, explanadas, grava y canchas. */
export const FIJOS: readonly Piso[] = [
  // La entrada de coches, detrás del portal, y la calle de servicio a lo largo de la avenida.
  [
    'Acceso principal',
    [
      [262, -52],
      [296, -2],
      [312, 12],
      [314, 72],
      [262, 72],
    ],
    'asfalto',
  ],
  ['Calle de servicio', caja(-204, -58, -14, -42), 'asfalto'],
  ['Circuito', CIRCUITO, 'asfalto'],
  ['Entrada del poniente', PATIO_PONIENTE, 'asfalto'],
  // La entrada peatonal, bajo su portal, y los andadores que la llevan por el cruce hasta la otra acera.
  ['Entrada peatonal', caja(89, -58, 106, -28), 'concreto'],
  ['Andador a la avenida', ANDADOR_DEL_CRUCE, 'concreto'],
  [
    'Andador del camellón',
    [
      [96.5, -84.8],
      [101.5, -83.5],
      [101.5, -75.5],
      [96.5, -75.5],
    ],
    'concreto',
  ],
  ['Andador norte', caja(190, 56, 196, 160), 'concreto'],
  ['Andador sur', caja(104, -4, 112, 112), 'concreto'],
  ['Andador del parque poniente', caja(112, 92, 194, 97), 'concreto'],
  // Llega hasta el pie de las escalinatas del C.
  ['Andador del parque oriente', caja(112, 56, 194, 65), 'concreto'],
  // La entrada del Edificio B, desde el atrio de la capilla y entre sus dos prados.
  [
    'Paso al Edificio B',
    [
      [228, 104],
      [244, 104],
      [244, 137],
      [233, 137],
      [233, 110],
      [228, 110],
    ],
    'concreto',
  ],
  // Al pie de las escaleras: la del IDEA sobre el estacionamiento y las del costado oriente del polideportivo.
  ['Explanada del IDEA', caja(40, -24, 96, -18), 'concreto'],
  [
    'Explanada del polideportivo',
    [
      [-18.2, 40.1],
      [-24.8, 35.5],
      [11, -15.7],
      [17.5, -11.2],
    ],
    'concreto',
  ],
  [
    'Andador diagonal',
    [
      [10.9, 142.8],
      [102.9, 99.7],
      [105.1, 104.3],
      [13.1, 147.4],
    ],
    'concreto',
  ],
  ['Paso a Liderazgo', caja(68, 98, 84, 172), 'concreto'],
  [
    'Andador del estadio',
    [
      [-24, 42],
      [-14, 34],
      [49.4, 74.8],
      [43.4, 86.8],
    ],
    'concreto',
  ],
  ['Césped entre canchas sur', caja(-396, 67, -323, 71), 'cesped'],
  ['Césped entre canchas norte', caja(-326, 139, -321, 176), 'cesped'],
  ['Explanada de las sombrillas', caja(105, 62, 138, 94), 'concreto'],
  ['Atrio de la capilla', caja(196, 72, 214, 88), 'concreto'],
  // La plaza del centro, en tres cuadros: las sombrillas, un jardín y la arboleda.
  ['Andador de la plaza poniente', caja(138, 65, 141, 92), 'concreto'],
  ['Andador de la plaza oriente', caja(162, 65, 165, 92), 'concreto'],
  // La isleta del estacionamiento norte.
  ['Isleta norte', caja(128, 180, 172, 190), 'cesped'],
  ['Explanada de Liderazgo', caja(62, 100, 98, 128), 'concreto'],
  ['Andador del Edificio A', caja(92, 124, 113, 130), 'concreto'],
  ['Patio del Edificio A', caja(129, 127, 151, 143), 'concreto'],
  ['Patio del Edificio C', PATIO_ANAHUAC_C.map(([x, y]): Punto => [205 - x, 55 - y]), 'concreto'],
  // El Edificio B, como en la ilustración de la universidad: grava con agaves alrededor y un jardín atrás.
  ['Grava del Edificio B, frente poniente', caja(204, 124, 232, 136), 'grava'],
  ['Grava del Edificio B, frente oriente', caja(245, 124, 276, 136), 'grava'],
  ['Grava del Edificio B, poniente', caja(204, 136, 212, 174), 'grava'],
  [
    'Grava del Edificio B, oriente',
    [
      [265, 136],
      [276, 136],
      [276, 150],
      [266, 156],
      [265, 156],
    ],
    'grava',
  ],
  ['Grava del Edificio B, fondo', caja(248, 156, 265, 173), 'grava'],
  ['Jardín del Edificio B', caja(213, 161, 230, 173), 'cesped'],
  // La malla sale sola alrededor de la obra (lib/cercas.ts).
  [
    'Obra',
    [
      [-394, -52],
      [-236, -52],
      [-236, -20],
      [-214, -7],
      [-262, 21],
      [-284, 21],
      [-284, 11],
      [-394, 11],
    ],
    'obra',
  ],
  ['Pista', PISTA, 'pista'],
  ['Pasto de la pista', PASTO_DE_PISTA, 'cesped'],
  [
    'Fútbol americano',
    [
      [-79.7, 96.6],
      [-167.5, 35.3],
      [-126.8, -22.9],
      [-39.1, 38.3],
    ],
    'futbol',
  ],
  ['Fútbol norte', caja(-396, 70, -325, 166), 'futbol'],
  ['Fútbol sur', caja(-390, 11, -298, 68), 'futbol'],
  ['Fútbol chico', caja(-323, 141, -276, 175), 'futbol'],
  [
    'Básquetbol',
    [
      [-301.4, 85.4],
      [-285.1, 96.8],
      [-303.2, 122.7],
      [-319.5, 111.3],
    ],
    'basquetbol',
  ],
  // Dos de pádel junto a la de básquet, con su sitio estimado.
  ...[-175.5, -163.5].map(
    (s, i) => [`Pádel ${i + 1}`, rectPista(s, 248, s + 10, 268), 'padel'] as const,
  ),
  // Las zonas de anotación, naranjas y sin letras.
  ['Anotación poniente', rectPista(-117, 54, -108, 125), 'pista'],
  ['Anotación oriente', rectPista(-19, 54, -10, 125), 'pista'],
  [
    'Voleibol de playa',
    [
      [-264.8, 147.4],
      [-244.8, 161.4],
      [-253.9, 174.3],
      [-273.8, 160.4],
    ],
    'arena',
  ],
]

/**
 * Los estacionamientos, holgados y en orden de preferencia: cada uno se recorta con los edificios, las piezas fijas y
 * los lotes anteriores, así que sus bordes son los de sus vecinos. El último número es el giro de sus hileras.
 */
const LOTES: readonly (readonly [string, Anillo, number])[] = [
  // El poniente, el sur y donde estaban las canchas de tenis (lo dijo el propietario) son un solo lote, sin costuras.
  [
    'Estacionamiento poniente y sur',
    [
      [-50, 180],
      [93, 180],
      [93, 160],
      [204, 160],
      [204, 176],
      [276, 176],
      [276, 214],
      [-236, 214],
      // Junto a las canchas el borde sigue el giro de la pista y rodea el voleibol de playa.
      enPista(-100, 300),
      enPista(-100, 270),
      enPista(-152, 270),
      enPista(-152, 240),
      enPista(-188, 240),
      [-276, -20],
      [-212, -20],
      // Por la esquina entra una calle del mapa.
      [-192, -14],
      [-192, 16],
      [-182, 40],
      [-163, 63],
      [-97, 110],
      [-70, 114],
      [-50, 112],
    ],
    0,
  ],
  [
    'Estacionamiento del centro',
    [
      [-50, 136],
      [56, 136],
      [56, 108],
      [20, 72],
      [-22, 62],
      [-32, 112],
      [-50, 112],
    ],
    35,
  ],
  [
    'Estacionamiento del IDEA',
    [
      [12, -24],
      [40, -24],
      [40, 36],
      [24, 36],
    ],
    90,
  ],
  [
    'Estacionamiento oriente',
    [
      [-14, -24],
      [100, -24],
      [100, -4],
      [218, -4],
      [218, -60],
      [-14, -60],
    ],
    0,
  ],
  ['Estacionamiento del acceso sur', caja(-192, -42, -154, -18), 0],
  ['Estacionamiento norte', caja(218, -60, 262, 56), 0],
  ['Estacionamiento del fondo', caja(262, 72, 320, 214), 90],
]

/** Dentro de esto, lo que no es edificio, andador, explanada ni estacionamiento es jardín. */
const NUCLEO: Anillo = [
  [-50, 180],
  [276, 180],
  [276, 56],
  [218, 56],
  [218, -4],
  [100, -4],
  [100, -24],
  [-20, -24],
  [-20, 70],
  [-50, 130],
]

/** El pasto se pinta debajo de todo pavimento, así que al pavimento se le quita el pasto que va después de él. */
const esPasto = (s: Superficie): boolean => s === 'cesped' || s === 'futbol'

/** [a0, b0, a1, b1], tono de la pieza, desde y hasta qué altura. */
type Tono =
  | 'portal'
  | 'naranja'
  | 'piedra'
  | 'coral'
  | 'ambar'
  | 'reja'
  | 'metal'
  | 'malla'
  | 'red'
  | 'mata'
  | 'madera'
  | 'farol'
  | 'tabaco'
  | 'forja'
type Elevada = readonly [Anillo, Tono, number, number]

/**
 * A lo largo del portal de la entrada principal: `t` metros desde la punta sur y `lado` de -1 (hacia el campus) a 1
 * (hacia la avenida), que son 4 m a cada lado.
 */
const enElPortal = (t0: number, t1: number, l0 = -0.8, l1 = 0.8): Anillo => {
  const punto = (t: number, lado: number): Punto => [
    293 + 0.27 * t + lado * 3.85,
    11 + 0.963 * t - lado * 1.08,
  ]
  return [punto(t0, l0), punto(t0, l1), punto(t1, l1), punto(t1, l0)]
}

/** Las hiladas del tótem, de abajo arriba: su altura y dónde acaba cada panel (de 0 a 1) con su color. */
const HILADAS: readonly (readonly [number, readonly (readonly [number, Tono])[]])[] = [
  [
    0.9,
    [
      [0.35, 'coral'],
      [0.65, 'naranja'],
      [1, 'coral'],
    ],
  ],
  [
    0.9,
    [
      [0.65, 'ambar'],
      [1, 'coral'],
    ],
  ],
  [
    1.2,
    [
      [0.4, 'coral'],
      [0.65, 'naranja'],
      [1, 'coral'],
    ],
  ],
  [
    1.4,
    [
      [0.4, 'coral'],
      [1, 'ambar'],
    ],
  ],
  [
    1.4,
    [
      [0.65, 'naranja'],
      [0.8, 'ambar'],
      [1, 'coral'],
    ],
  ],
  [
    1.5,
    [
      [0.35, 'coral'],
      [0.7, 'naranja'],
      [1, 'coral'],
    ],
  ],
  [
    1.2,
    [
      [0.35, 'coral'],
      [1, 'ambar'],
    ],
  ],
  [
    2,
    [
      [0.65, 'ambar'],
      [1, 'naranja'],
    ],
  ],
  [
    1.4,
    [
      [0.7, 'naranja'],
      [1, 'ambar'],
    ],
  ],
  [
    2.1,
    [
      [0.35, 'coral'],
      [0.75, 'naranja'],
      [1, 'coral'],
    ],
  ],
]

const totem = (tramo: (desde: number, hasta: number) => Anillo): Elevada[] => {
  let base = 0
  return HILADAS.flatMap(([alto, paneles]) => {
    const piso = base
    base += alto
    return paneles.map(([hasta, tono], i): Elevada => {
      const desde = paneles[i - 1]?.[0] ?? 0
      return [tramo(desde, hasta), tono, piso, piso + alto]
    })
  })
}

/** Una reja gris de barrotes de 3.4 m a lo largo del portal: se ve a través, no es una placa. */
const reja = (t: number): Elevada[] => [
  ...Array.from(
    { length: 7 },
    (_, i): Elevada => [enElPortal(t + i * 0.55, t + i * 0.55 + 0.1, 0.4, 0.43), 'reja', 0, 2.4],
  ),
  [enElPortal(t, t + 3.4, 0.4, 0.43), 'reja', 2.15, 2.3],
  [enElPortal(t, t + 3.4, 0.4, 0.43), 'reja', 0.2, 0.35],
]

/** La misma reja, abierta: atravesada, a un lado de su carril. */
const rejaDeCarril = (t: number): Elevada[] => [
  ...Array.from(
    { length: 6 },
    (_, i): Elevada => [enElPortal(t, t + 0.1, -0.3 + i * 0.14, -0.27 + i * 0.14), 'reja', 0, 2.4],
  ),
  [enElPortal(t, t + 0.1, -0.3, 0.43), 'reja', 2.15, 2.3],
]

/**
 * El portal de la entrada peatonal: un bloque techado y hondo, en trapecio visto desde arriba (el lado largo da a la
 * avenida), con el paso al centro. Blanco hacia el campus y naranja hacia la avenida, sobre un zócalo de piedra.
 * Forma según las imágenes del propietario; las medidas son estimadas.
 */
const portalPeatonal = (): Elevada[] => {
  const [sur, norte] = [-55, -50]
  const oeste = (b: number): number => 90.2 + (b - sur) * 0.88
  const este = (b: number): number => 105 - (b - sur) * 0.34
  const [paso0, paso1] = [96.5, 101.5]
  // Cada cuerpo, con su piel naranja en la cara sur y el resto blanco.
  const cuerpo = (
    desde: (b: number) => number,
    hasta: (b: number) => number,
    base: number,
    alto: number,
  ): Elevada[] =>
    (
      [
        [sur, sur + 0.3, 'naranja'],
        [sur + 0.3, norte, 'portal'],
      ] as const
    ).map(([b0, b1, tono]) => [
      [
        [desde(b0), b0],
        [hasta(b0), b0],
        [hasta(b1), b1],
        [desde(b1), b1],
      ],
      tono,
      base,
      alto,
    ])
  const zocalo = (desde: (b: number) => number, hasta: (b: number) => number): Elevada => [
    [
      [desde(sur) - 0.1, sur - 0.1],
      [hasta(sur) + 0.1, sur - 0.1],
      [hasta(norte) + 0.1, norte + 0.1],
      [desde(norte) - 0.1, norte + 0.1],
    ],
    'piedra',
    0,
    1.1,
  ]
  return [
    ...cuerpo(oeste, () => paso0, 0, 3.7),
    ...cuerpo(() => paso1, este, 0, 3.7),
    ...cuerpo(oeste, este, 3.7, 5.6),
    zocalo(oeste, () => paso0 - 0.1),
    zocalo(() => paso1 + 0.1, este),
    // La jamba oriente, naranja por dentro, y los postes del paso.
    [caja(paso1 - 0.1, sur + 0.3, paso1, norte), 'naranja', 0, 3.7],
    ...[96.9, 98.3, 99.7, 101].map(
      (a): Elevada => [caja(a, sur - 0.7, a + 0.22, sur - 0.48), 'reja', 0, 1],
    ),
  ]
}

/**
 * El cruce peatonal de la avenida: cuatro rayas por carril, a lo largo de la calle. `b` es el eje del carril bajo el
 * portal y `giro` su pendiente; miden menos que la calzada, que en pantalla se angosta al acercarse.
 */
const cebra = (b: number, giro: number): Elevada[] =>
  rayasDePaso([99, b], [1, giro], 4).map((r): Elevada => [r.slice(0, 4), 'portal', 0, 0.05])

/** La obra del poniente, con las piezas de las otras obras del mapa: la estructura, la grúa y los contenedores. */
const OBRA: readonly Pieza[] = [
  ['Estructura en obra', [-354, -44, -306, -24], 'norte', 8, 12, 2 * PISO],
  ['Grúa torre', [-346, -10, -296, -7], 'sur', 1, 10, 44.4],
  ...[-282, -274.6, -267.2].map(
    (a): Pieza => ['Contenedor de obra', [a, -46, a + 6.1, -43.56], 'norte', 1, 11, 2.6],
  ),
]

/**
 * La entrada de coches del poniente, la que da directo a Zibatá, según la foto aérea del propietario: un techo corrido
 * paralelo a la avenida sobre los carriles, con muro blanco al oriente, muro naranja y tótem al poniente, la caseta
 * entre carriles y los topes amarillos del lado de la avenida. Medidas estimadas.
 */
const entradaPoniente = (): Elevada[] => [
  // El techo en dos tramos, que se juntan sobre la caseta.
  [caja(-234, -49.5, -224, -42.5), 'portal', 5.1, 6.3],
  [caja(-224, -49.5, -209.5, -42.5), 'portal', 5, 6.2],
  [caja(-209.5, -49.5, -206.5, -42.5), 'portal', 0, 6.2],
  [caja(-234, -49.5, -232.5, -42.5), 'portal', 0, 5.1],
  [caja(-232.5, -49, -231.5, -43), 'naranja', 0, 5.1],
  // La caseta, con su franja de ventanas.
  [caja(-224.8, -47, -223, -43.5), 'portal', 0, 1.3],
  [caja(-224.75, -46.95, -223.05, -43.55), 'piedra', 1.3, 2.4],
  [caja(-224.8, -47, -223, -43.5), 'portal', 2.4, 3.2],
  // Las isletas de los carriles, cada una con su poste y la pluma levantada.
  ...[-228, -219, -214].flatMap((a): Elevada[] => [
    [caja(a - 0.4, -52, a + 0.4, -42), 'ambar', 0, 0.25],
    [caja(a - 0.15, -50.6, a + 0.15, -50.3), 'reja', 0, 1.2],
    [caja(a - 0.07, -50.5, a + 0.07, -50.4), 'coral', 0, 3.4],
  ]),
  // Los topes amarillos antes de la avenida.
  ...Array.from({ length: 17 }, (_, i): Elevada => {
    const a = -231 + i * 1.3
    return [caja(a, -56, a + 0.5, -53.5), 'ambar', 0, 0.05]
  }),
  ...totem((desde, hasta) => caja(-235.5 + 3.5 * desde, -57.2, -235.5 + 3.5 * hasta, -56.4)),
]

const ELEVADAS: readonly Elevada[] = [
  // Al sur del tótem, la marquesina abierta sobre sus columnas.
  [enElPortal(0, 12), 'portal', 3.8, 6.2],
  [enElPortal(0.4, 0.8, 0.5, 0.6), 'portal', 0, 3.8],
  [enElPortal(6, 6.4, 0.5, 0.6), 'portal', 0, 3.8],
  [enElPortal(0.4, 0.8, -0.6, -0.5), 'portal', 0, 3.8],
  [enElPortal(6, 6.4, -0.6, -0.5), 'portal', 0, 3.8],
  ...totem((desde, hasta) => enElPortal(12 + 3.6 * desde, 12 + 3.6 * hasta, 0.7, 1.15)),
  // La trabe alta sobre los carriles de entrada, el pilar, la trabe baja y el muro del remate; el canto de abajo, naranja.
  [enElPortal(15.6, 36.5), 'coral', 5.2, 5.8],
  [enElPortal(15.6, 36.5), 'portal', 5.8, 7],
  [enElPortal(36.5, 39.5), 'portal', 0, 7],
  [enElPortal(39.5, 56.5), 'coral', 4.6, 5.1],
  [enElPortal(39.5, 56.5), 'portal', 5.1, 6.3],
  [enElPortal(56.1, 56.5), 'coral', 0, 4.6],
  [enElPortal(56.5, 60.5), 'portal', 0, 6.3],
  // Las isletas amarillas de los carriles, sus rejas abiertas y las plumas levantadas.
  ...[22.5, 29.5].flatMap((t): Elevada[] => [
    [enElPortal(t, t + 0.9, -0.9, 0.9), 'ambar', 0, 0.25],
    ...rejaDeCarril(t + 0.3),
    [enElPortal(t + 0.3, t + 0.45, 0.55, 0.6), 'coral', 0, 3.4],
  ]),
  // Las rejas cerradas del tramo peatonal.
  ...[40, 44.3, 48.6, 52.6].flatMap(reja),
  // La caseta, detrás del pilar.
  [enElPortal(36, 40, -1.9, -1.1), 'ambar', 0, 3.4],
  ...portalPeatonal(),
  // Centradas sobre el eje de la calle de OpenStreetMap (medido en las teselas: estaban a 0,3 y 0,6 m).
  ...cebra(-73.61, 0),
  ...cebra(-87, 0.26),
  ...entradaPoniente(),
]

/** Un poste de alumbrado con su cabeza, en (a, b). */
const poste = ([a, b]: Punto): Elevada[] => [
  [caja(a - 0.15, b - 0.15, a + 0.15, b + 0.15), 'metal', 0, 9],
  [caja(a - 0.6, b - 0.25, a + 0.6, b + 0.25), 'metal', 9, 9.3],
]
/** Una sombrilla naranja de las canchas. */
const sombrilla = (s: number): Elevada[] => [
  [rectPista(s - 0.1, 276.9, s + 0.1, 277.1), 'portal', 0, 2.3],
  [rectPista(s - 1.3, 275.7, s + 1.3, 278.3), 'naranja', 2.2, 2.45],
]

/** El alumbrado: las esquinas de los campos, el pádel y el lado norte de la pista. */
const POSTES: readonly Punto[] = [
  [-395.5, 69],
  [-324, 69],
  [-395.5, 165.4],
  [-324, 165.4],
  [-389.5, 11.6],
  [-297, 11.6],
  [-274.5, 140],
  [-274.5, 175],
  enPista(-150, 246),
  enPista(-94, 246),
  enPista(-110, 143),
  enPista(-63, 143),
  enPista(-16, 143),
]

/** Las canchas: alumbrado, sombrillas, la cerca y la red del voleibol de playa, gradas y bancas de la pista. */
const MOBILIARIO: readonly Elevada[] = [
  ...POSTES.flatMap(poste),
  ...[-166, -161, -156].flatMap(sombrilla),
  // Voleibol de playa: la cerca negra alrededor y la red al centro.
  [rectPista(-132.8, 272.4, -108.2, 272.55), 'malla', 0, 3],
  [rectPista(-132.8, 288.05, -108.2, 288.2), 'malla', 0, 3],
  [rectPista(-132.8, 272.4, -132.65, 288.2), 'malla', 0, 3],
  [rectPista(-108.35, 272.4, -108.2, 288.2), 'malla', 0, 3],
  [rectPista(-120.55, 275, -120.45, 285.6), 'red', 1.4, 2.43],
  [rectPista(-120.6, 274.8, -120.4, 275), 'metal', 0, 2.5],
  [rectPista(-120.6, 285.6, -120.4, 285.8), 'metal', 0, 2.5],
  // Las gradas del lado norte de la pista, blancas y naranjas, de dos escalones.
  ...[-77, -68, -60, -51].flatMap((s, i): Elevada[] => [
    [rectPista(s, 138, s + 7, 139.7), i % 2 ? 'naranja' : 'portal', 0, 0.6],
    [rectPista(s, 139.7, s + 7, 141.4), i % 2 ? 'naranja' : 'portal', 0, 1.2],
  ]),
  // Las bancas de los equipos: respaldo, techo y asientos.
  ...[-85, -48].flatMap((s): Elevada[] => [
    [rectPista(s, 127, s + 6, 127.3), 'portal', 0, 2.2],
    [rectPista(s, 125.6, s + 6, 127.3), 'portal', 2.2, 2.4],
    [rectPista(s + 0.3, 126.2, s + 5.7, 126.8), 'naranja', 0.3, 0.9],
  ]),
]

/** La capilla sigue la retícula. Su frente, la fachada corta del mosaico, mira a -a, como lo marcó el propietario. */
const FRENTE_CAPILLA: Punto = [213.5, 90.25]
const enCapilla = (x: number, y: number): Punto => [
  FRENTE_CAPILLA[0] + y,
  FRENTE_CAPILLA[1] + ANCHO_DE_CAPILLA / 2 - x,
]

/** El frente del Edificio A, la entrada, mira a -a; su x corre de norte a sur. */
const enEdificioA = ([x, y]: readonly [number, number]): Punto => [102 + y, 155 - x]

/** El frente del Edificio B mira al sur (-b), hacia la capilla; su x corre al oriente. */
const enEdificioB = ([x, y]: readonly [number, number]): Punto => [212 + x, 136 + y]
/** El C mira al norte: su modelo va medio girado. */
const enEdificioC = ([x, y]: readonly [number, number]): Punto => [205 - x, 55 - y]

/** El IDEA tiene el mural al norte, como el C su frente. */
const enEdificioIDEA = ([x, y]: readonly [number, number]): Punto => [96 - x, 34 - y]

/** Liderazgo se traza con su cara norte al frente; la escalinata ocupa los 9 m del oriente. */
const enLiderazgo = ([x, y]: readonly [number, number]): Punto => [105 - x, 102.5 - y]

/** El ABI mira al sur con el mural; su x corre al oriente, como el B. */
const enEdificioABI = ([x, y]: readonly [number, number]): Punto => [-50 + x, 144 + y]

/** El estacionamiento se traza con su cara norte al frente, como el C. */
const enEstacionamiento = ([x, y]: readonly [number, number]): Punto => [221 - x, -22 - y]

/** El polideportivo va paralelo a la pista, fuera de la retícula; su frente, las gradas, mira al norte. */
const enPolideportivo = ([x, y]: readonly [number, number]): Punto => [
  -24.8 - 0.8197 * x + 0.5726 * y,
  35.5 - 0.5726 * x - 0.8197 * y,
]

/** El prado frente al costado oriente del polideportivo, abierto como en sus fotos para que se vean las escaleras. */
const frenteAlPolideportivo = ([a, b]: Punto): boolean => {
  const [da, db] = [a + 24.8, b - 35.5]
  const x = -0.8197 * da - 0.5726 * db
  const y = 0.5726 * da - 0.8197 * db
  return x > -14 && x < 2 && y > 0 && y < 64
}

/** Los baños miran al sur, a las canchas; su x corre al oriente. */
const enBanos = ([x, y]: readonly [number, number]): Punto => enPista(-188.9 + x, 279.1 + y)

/** Las huellas de los edificios en (a, b), con sus patios tapados: los patios tienen su propia pieza de suelo. */
const huellas = (): Punto[][] =>
  (
    [
      [PLANTA_CAPILLA, ([x, y]: readonly [number, number]) => enCapilla(x, y)],
      [PLANTA_ANAHUAC_A, enEdificioA],
      [PLANTA_ANAHUAC_B, enEdificioB],
      [PLANTA_ANAHUAC_C, enEdificioC],
      [PLANTA_ANAHUAC_IDEA, enEdificioIDEA],
      [PLANTA_LIDERAZGO, enLiderazgo],
      [PLANTA_ANAHUAC_ABI, enEdificioABI],
      [PLANTA_ANAHUAC_ESTACIONAMIENTO, enEstacionamiento],
      [PLANTA_ANAHUAC_POLIDEPORTIVO, enPolideportivo],
      [PLANTA_ANAHUAC_BANOS, enBanos],
    ] as const
  ).map(([planta, en]) => planta.map((p) => en(p)))

/**
 * Una huella y una franja de `m` metros a cada lado de sus muros: lo que ocupa con su banqueta. En cada esquina los dos
 * lados se juntan en inglete (en bisel si la esquina es muy cerrada), así no asoman picos.
 */
export const conBanqueta = (huella: Anillo, m: number): Anillo[] => {
  // Hacia fuera según hacia dónde gire la huella.
  const giro = Math.sign(
    huella.reduce((s, [x, y], i) => {
      const [x1, y1] = huella[(i + 1) % huella.length] as Punto
      return s + x * y1 - x1 * y
    }, 0),
  )
  const cm = (x: number, y: number): Punto => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]
  const normales = huella.map((p, i): Punto => {
    const q = huella[(i + 1) % huella.length] as Punto
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [((q[1] - p[1]) / l) * m * giro, (-(q[0] - p[0]) / l) * m * giro]
  })
  const muros = huella.map((p, i): Anillo => {
    const q = huella[(i + 1) % huella.length] as Punto
    const [x, y] = normales[i] as Punto
    return [p, q, cm(q[0] + x, q[1] + y), cm(p[0] + x, p[1] + y)]
  })
  const esquinas = huella.flatMap((v, i): Anillo[] => {
    const a = normales[(i + huella.length - 1) % huella.length] as Punto
    const b = normales[i] as Punto
    const coseno = (a[0] * b[0] + a[1] * b[1]) / (m * m)
    // Solo las esquinas que salen: en las que entran, los dos muros ya se solapan.
    if (coseno > 0.999 || (a[0] * b[1] - a[1] * b[0]) * giro <= 0) return []
    const uno = cm(v[0] + a[0], v[1] + a[1])
    const dos = cm(v[0] + b[0], v[1] + b[1])
    if (coseno < -0.3) return [[v, uno, dos]]
    const k = 1 / (1 + coseno)
    return [[v, uno, cm(v[0] + (a[0] + b[0]) * k, v[1] + (a[1] + b[1]) * k), dos]]
  })
  return [huella, ...muros, ...esquinas]
}

const extension = (anillo: Anillo): number =>
  Math.abs(
    anillo.reduce((s, [x, y], i) => {
      const [x1, y1] = anillo[(i + 1) % anillo.length] as Punto
      return s + x * y1 - x1 * y
    }, 0) / 2,
  )

/** `base` dentro del campus y sin lo que ocupan `quitar`; lo que mida menos de `minimo` m² no cuenta. */
const recorte = (base: Anillo, quitar: readonly Anillo[], minimo: number): Punto[][] => {
  const dentro = turf.intersect(
    turf.featureCollection([turf.polygon([cerrado(base)]), turf.polygon([cerrado(PERIMETRO)])]),
  )
  if (!dentro) return []
  return partir(dentro)
    .flatMap((p) => sinHuecos(p, quitar))
    .filter((p) => extension(p) >= minimo)
}

const conPartes = (nombre: string, partes: Punto[][]): [string, Punto[]][] =>
  partes.map((p, k) => [partes.length > 1 ? `${nombre}, parte ${k + 1}` : nombre, p])

/**
 * El suelo completo, como un rompecabezas: los estacionamientos y los jardines salen de recortar sus zonas holgadas, y
 * lo que aún queda libre es banqueta. No queda terreno sin dueño ni piezas sueltas.
 */
const pisos = (): { piezas: Piso[]; orillas: Punto[][] } => {
  const edificios = huellas()
  const fijos = FIJOS.map(([, forma]) => forma)
  const ocupado = [...edificios.flatMap((h) => conBanqueta(h, 2)), ...fijos]
  const lotes = LOTES.flatMap(([nombre, forma, rumbo]): Piso[] => {
    const partes = recorte(forma, ocupado, 150)
    ocupado.push(...partes)
    return conPartes(nombre, partes).map(([n, p]) => [n, p, 'estacionamiento', rumbo])
  })
  const jardines = conPartes(
    'Jardín',
    recorte(NUCLEO, [...ocupado, ...edificios.flatMap((h) => conBanqueta(h, 3))], 30),
  ).map(([n, p]): Piso => [n, p, 'cesped'])
  const banqueta = recorte(
    PERIMETRO,
    [
      ...edificios,
      ...FIJOS.filter(([, , s]) => s !== 'concreto').map(([, forma]) => forma),
      ...[...lotes, ...jardines].map((x) => x[1]),
    ],
    4,
  )
  // Andadores, explanadas y lo que sobra entre ellos son una sola pieza: por separado se montaban unos sobre otros y
  // se veían los parches.
  const otros = FIJOS.filter(([, , s]) => s !== 'concreto')
  const fundido = fundir(
    [...banqueta, ...FIJOS.filter(([, , s]) => s === 'concreto').map(([, forma]) => forma)],
    [...otros.filter(([, , s]) => !esPasto(s)), ...lotes].map((x) => x[1]),
  )
  const peatonal = conPartes(
    'Peatonal',
    fundido.partes.filter((p) => extension(p) >= 4),
  ).map(([n, p]): Piso => [n, p, 'concreto'])
  const franja = conPartes(
    'Franja verde',
    sinHuecos(LINDE, [
      PERIMETRO,
      ...FIJOS.filter(([, , s]) => s !== 'cesped').map(([, forma]) => forma),
    ]).filter((p) => extension(p) >= 20),
  ).map(([n, p]): Piso => [n, p, 'cesped'])
  return {
    piezas: [...franja, ...lotes, ...jardines, ...peatonal, ...otros],
    orillas: fundido.orillas.filter((o) => extension(o) >= 4),
  }
}

/** Troncos cada 10 m dentro de los jardines, con 1.5 m libres alrededor. */
const arbolesDe = (jardines: readonly Anillo[]): Punto[] => {
  const formas = jardines.map((j) => turf.polygon([cerrado(j)]))
  const dentro = ([a, b]: Punto): boolean =>
    formas.some((f) =>
      [
        [a - 1.5, b],
        [a + 1.5, b],
        [a, b - 1.5],
        [a, b + 1.5],
      ].every((q) => turf.booleanPointInPolygon(q, f)),
    )
  const puntos: Punto[] = []
  for (let a = -45; a < 280; a += 10) for (let b = -35; b < 180; b += 10) puntos.push([a, b])
  // Quedan despejadas la entrada del Edificio B, como en sus fotos, las escalinatas y la velaria del C y el costado
  // oriente del polideportivo.
  // La arboleda del centro va más tupida.
  for (let a = 170; a < 190; a += 10) for (let b = 70; b < 92; b += 5) puntos.push([a, b])
  for (let a = 175; a < 190; a += 10) for (let b = 67; b < 92; b += 5) puntos.push([a, b])
  return puntos.filter(
    ([a, b]) =>
      dentro([a, b]) &&
      !frenteAlPolideportivo([a, b]) &&
      !(a >= 230 && a <= 247 && b >= 110 && b <= 137) &&
      !(a >= 155 && a <= 169 && b >= 55 && b <= 72) &&
      !(a >= 122 && a <= 135 && b >= 55 && b <= 63),
  )
}

const cerrado = (anillo: Anillo): Position[] => [...anillo, anillo[0] as Punto].map((p) => [...p])

/**
 * La unión de `formas` sin lo que ocupan los `quitar`: sus `partes` en anillos sin huecos y sus `orillas`, el borde de
 * verdad, sin los cortes que hacen falta para quitar los huecos.
 */
function fundir(
  formas: readonly Anillo[],
  quitar: readonly Anillo[],
): { partes: Punto[][]; orillas: Punto[][] } {
  // A centímetros: con los decimales completos la librería de recortes no cierra algunos anillos.
  const poligono = (anillo: Anillo) =>
    turf.polygon([cerrado(anillo).map((p) => p.map((v) => Math.round(v * 100) / 100))])
  let resto = turf.union(
    turf.featureCollection<Polygon | MultiPolygon>(formas.map(poligono)),
  ) as Feature<Polygon | MultiPolygon> | null
  // De una en una: restadas todas juntas, la librería no cierra los anillos con tantos bordes coincidentes.
  for (const q of quitar) {
    if (!resto) return { partes: [], orillas: [] }
    resto = turf.difference(turf.featureCollection<Polygon | MultiPolygon>([resto, poligono(q)]))
  }
  if (!resto) return { partes: [], orillas: [] }
  const { geometry } = resto
  const poligonos = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return { partes: partir(resto), orillas: poligonos.flat() as Punto[][] }
}

/**
 * `base` sin lo que ocupan los `quitar`, en anillos sin huecos (las teselas pintan un solo anillo por suelo): lo que
 * queda con un hueco se parte en dos a la altura de ese hueco.
 */
export function sinHuecos(base: Anillo, quitar: readonly Anillo[]): Punto[][] {
  const forma = turf.polygon([cerrado(base)])
  const resto = quitar.length
    ? turf.difference(
        turf.featureCollection<Polygon | MultiPolygon>([
          forma,
          ...quitar.map((q) => turf.polygon([cerrado(q)])),
        ]),
      )
    : forma
  return resto ? partir(resto) : []
}

function partir(forma: Feature<Polygon | MultiPolygon>): Punto[][] {
  const { geometry } = forma
  const poligonos = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return poligonos.flatMap((anillos): Punto[][] => {
    const [fuera, hueco] = anillos as [Position[], Position[]?]
    if (!hueco) return [fuera.slice(0, -1) as Punto[]]
    const bs = hueco.map((p) => p[1] as number)
    const corte = (Math.min(...bs) + Math.max(...bs)) / 2
    return [caja(-1000, -1000, 1000, corte), caja(-1000, corte, 1000, 1000)].flatMap((mitad) => {
      const parte = turf.intersect(
        turf.featureCollection([turf.polygon(anillos), turf.polygon([cerrado(mitad)])]),
      )
      return parte ? partir(parte) : []
    })
  })
}

/** Frentes de escaleras y accesos que quedan despejados, [a0, b0, a1, b1]. */
const SIN_MUEBLES: readonly (readonly [number, number, number, number])[] = [
  // Los accesos del Edificio B y del C, la escalinata de Liderazgo y las del ABI y el IDEA.
  [230, 108, 247, 137],
  [155, 52, 170, 74],
  [120, 52, 190, 66],
  [90, 86, 108, 112],
  [78, 145, 100, 178],
  [55, -28, 86, -10],
  // El cruce de la avenida.
  [80, -100, 120, -40],
]

/**
 * Jardineras, bancas y faroles por turnos a lo largo de las orillas peatonales que dan al pasto, cada 8 m y metidos
 * 70 cm en el pavimento. Solo donde quedan al menos 2,5 m de paso, lejos de puertas, escaleras y piezas ya puestas.
 */
const mobiliarioDeOrillas = (
  orillas: readonly (readonly Punto[])[],
  pastos: readonly Anillo[],
  puertas: readonly Punto[],
  muros: readonly Anillo[],
): Elevada[] => {
  const formas = (anillos: readonly Anillo[]) => anillos.map((a) => turf.polygon([cerrado(a)]))
  const cesped = formas(pastos)
  // Las huellas puestas, que incluyen cuerpos que las plantas no traen (los cubos del IDEA).
  const edificios = formas(muros)
  const puestas = formas([...ELEVADAS, ...MOBILIARIO].map(([anillo]) => anillo))
  const dentroDe = (p: Punto, f: Feature<Polygon>[]) =>
    f.some((x) => turf.booleanPointInPolygon(p, x))
  // Dentro de lo peatonal: un número impar de orillas lo rodea.
  const anillos = orillas.map((o) => turf.polygon([o.map((p) => [...p])]))
  const enPavimento = (p: Punto) =>
    anillos.filter((x) => turf.booleanPointInPolygon(p, x)).length % 2 === 1
  // Ni el sitio ni los ocho puntos a `r` metros caen en esas formas.
  const lejosDe = ([x, y]: Punto, f: Feature<Polygon>[], r: number) =>
    [-r, 0, r].every((dx) => [-r, 0, r].every((dy) => !dentroDe([x + dx, y + dy], f)))

  const sitios: Punto[] = []
  const piezas: Elevada[] = []
  let turno = 0
  for (const orilla of orillas)
    for (let i = 1; i < orilla.length; i++) {
      const [p, q] = [orilla[i - 1] as Punto, orilla[i] as Punto]
      const largo = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (largo < 7) continue
      const t: Punto = [(q[0] - p[0]) / largo, (q[1] - p[1]) / largo]
      for (let s = 3.5; s < largo - 2; s += 8) {
        const borde: Punto = [p[0] + t[0] * s, p[1] + t[1] * s]
        let n: Punto = [-t[1], t[0]]
        const hacia = (k: number): Punto => [borde[0] + n[0] * k, borde[1] + n[1] * k]
        if (!enPavimento(hacia(0.8))) n = [t[1], -t[0]]
        const o = hacia(0.7)
        if (!enPavimento(o) || !enPavimento(hacia(3.7)) || !dentroDe(hacia(-0.8), cesped)) continue
        if (sitios.some((v) => Math.hypot(v[0] - o[0], v[1] - o[1]) < 6)) continue
        // Las escaleras del costado oriente del polideportivo bajan a su explanada.
        if (
          puertas.some((v) => Math.hypot(v[0] - o[0], v[1] - o[1]) < 8) ||
          frenteAlPolideportivo(o)
        )
          continue
        if (
          SIN_MUEBLES.some(
            ([a0, b0, a1, b1]) => o[0] >= a0 && o[0] <= a1 && o[1] >= b0 && o[1] <= b1,
          )
        )
          continue
        if (!lejosDe(o, puestas, 1.5) || !lejosDe(o, edificios, 2.5)) continue
        sitios.push(o)
        piezas.push(...mueble(o, t, n, turno++ % 3))
      }
    }
  return piezas
}

export function disponerAnahuac(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo] as const
  const aMundo = ([a, b]: Punto): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  const anillo = (puntos: Anillo): Punto[] => [...puntos, puntos[0] as Punto].map(aMundo)

  const { piezas: todos, orillas } = pisos()
  const suelos: Suelo[] = todos.flatMap(([nombre, forma, superficie, rumbo], i): Suelo[] => {
    if (superficie === 'estacionamiento')
      return [[nombre, forma, superficie, { rumbo: rumbo ?? 0 }]]
    const encima = esPasto(superficie)
      ? []
      : todos.slice(i + 1).flatMap(([, f, s]) => (esPasto(s) ? [f] : []))
    const partes = sinHuecos(forma, encima)
    return partes.map(
      (p, k): Suelo => [partes.length > 1 ? `${nombre}, parte ${k + 1}` : nombre, p, superficie],
    )
  })
  // La franja no lleva árboles.
  const jardines = todos.filter(([n]) => n.startsWith('Jardín')).map(([, f]) => f)
  const conjunto = disponer(eje, calles, OBRA, suelos, arbolesDe(jardines))
  // El pavimento son piezas encimadas que forman un solo circuito: con contorno se verían como parches.
  for (const s of conjunto.suelos) {
    if (['concreto', 'asfalto', 'grava'].includes(s.superficie)) s.sinBorde = true
    if (s.nombre.startsWith('Peatonal')) s.losas = true
  }

  const capilla: EdificioConjunto = {
    nombre: 'Capilla Universitaria',
    anillo: anillo(PLANTA_CAPILLA.map(([x, y]) => enCapilla(x, y))),
    altura: 13,
    tono: 'B',
    modelo: 0,
    ala: {
      frente: aMundo(enCapilla(ANCHO_DE_CAPILLA / 2, 0)),
      mira: [-u[0], -u[1]],
      largo: ANCHO_DE_CAPILLA,
      fondo: FONDO_DE_CAPILLA,
    },
  }
  // La huella se parte en dos para dejar el patio sin techo; el modelo cuelga de la primera parte.
  const conPatio = (
    huella: Anillo,
    patio: Anillo,
    pieza: Omit<EdificioConjunto, 'anillo' | 'modelo' | 'ala'>,
    modelo: number,
    ala: NonNullable<EdificioConjunto['ala']>,
  ): EdificioConjunto[] =>
    sinHuecos(huella, [patio]).map((p, k) => ({
      ...pieza,
      anillo: anillo(p),
      ...(k === 0 ? { modelo, ala } : {}),
    }))
  const edificioA = conPatio(
    PLANTA_ANAHUAC_A.map(enEdificioA),
    PATIO_ANAHUAC_A.map(enEdificioA),
    { nombre: 'Edificio A', altura: 2 * PISO, tono: 'B' },
    1,
    {
      frente: aMundo(enEdificioA([ANCHO_DE_ANAHUAC_A / 2, 0])),
      mira: [-u[0], -u[1]],
      largo: ANCHO_DE_ANAHUAC_A,
      fondo: FONDO_DE_ANAHUAC_A,
    },
  )
  const edificioC = conPatio(
    PLANTA_ANAHUAC_C.map(enEdificioC),
    PATIO_ANAHUAC_C.map(enEdificioC),
    { nombre: 'Edificio C', altura: 5 * PISO, tono: 'B' },
    3,
    {
      frente: aMundo(enEdificioC([ANCHO_DE_ANAHUAC_C / 2, 0])),
      mira: [-u[1], u[0]],
      largo: ANCHO_DE_ANAHUAC_C,
      fondo: FONDO_DE_ANAHUAC_C,
    },
  )
  // El patio del IDEA es la azotea de su primer nivel: la losa y los cubos van aparte, con su altura.
  const parteDeIdea = (
    planta: readonly (readonly [number, number])[],
    altura: number,
  ): EdificioConjunto => ({
    nombre: 'Edificio IDEA',
    anillo: anillo(planta.map(enEdificioIDEA)),
    altura,
    tono: 'B',
  })
  const edificioIDEA: EdificioConjunto[] = [
    {
      ...parteDeIdea(PLANTA_ANAHUAC_IDEA, 4 * PISO),
      modelo: 4,
      ala: {
        frente: aMundo(enEdificioIDEA([ANCHO_DE_ANAHUAC_IDEA / 2, 0])),
        mira: [-u[1], u[0]],
        largo: ANCHO_DE_ANAHUAC_IDEA,
        fondo: FONDO_DE_ANAHUAC_IDEA,
      },
    },
    parteDeIdea(LOSA_ANAHUAC_IDEA, PISO),
    ...CUBOS_ANAHUAC_IDEA.map((cubo) => parteDeIdea(cubo, 2 * PISO)),
  ]
  const liderazgo: EdificioConjunto = {
    nombre: 'Liderazgo',
    anillo: anillo(PLANTA_LIDERAZGO.map(enLiderazgo)),
    altura: 4 * PISO,
    tono: 'B',
    modelo: 5,
    ala: {
      frente: aMundo(enLiderazgo([ANCHO_DE_LIDERAZGO / 2, 0])),
      mira: [-u[1], u[0]],
      largo: ANCHO_DE_LIDERAZGO,
      fondo: FONDO_DE_LIDERAZGO,
    },
  }
  const abi: EdificioConjunto = {
    nombre: 'Edificio ABI',
    anillo: anillo(PLANTA_ANAHUAC_ABI.map(enEdificioABI)),
    altura: 5 * PISO,
    tono: 'B',
    modelo: 6,
    ala: {
      frente: aMundo(enEdificioABI([ANCHO_DE_ANAHUAC_ABI / 2, 0])),
      mira: [u[1], -u[0]],
      largo: ANCHO_DE_ANAHUAC_ABI,
      fondo: FONDO_DE_ANAHUAC_ABI,
    },
  }
  const estacionamiento: EdificioConjunto = {
    nombre: 'Estacionamiento techado',
    anillo: anillo(PLANTA_ANAHUAC_ESTACIONAMIENTO.map(enEstacionamiento)),
    altura: 4 * PISO,
    tono: 'B',
    modelo: 7,
    ala: {
      frente: aMundo(enEstacionamiento([ANCHO_DE_ANAHUAC_ESTACIONAMIENTO / 2, 0])),
      mira: [-u[1], u[0]],
      largo: ANCHO_DE_ANAHUAC_ESTACIONAMIENTO,
      fondo: FONDO_DE_ANAHUAC_ESTACIONAMIENTO,
    },
  }
  const polideportivo: EdificioConjunto = {
    nombre: 'Polideportivo',
    anillo: anillo(PLANTA_ANAHUAC_POLIDEPORTIVO.map(enPolideportivo)),
    altura: 6 * PISO,
    tono: 'B',
    modelo: 8,
    ala: {
      frente: aMundo(enPolideportivo([ANCHO_DE_ANAHUAC_POLIDEPORTIVO / 2, 0])),
      mira: [-0.5726 * u[0] - 0.8197 * u[1], -0.5726 * u[1] + 0.8197 * u[0]],
      largo: ANCHO_DE_ANAHUAC_POLIDEPORTIVO,
      fondo: FONDO_DE_ANAHUAC_POLIDEPORTIVO,
    },
  }
  const banos: EdificioConjunto = {
    nombre: 'Baños de las canchas',
    anillo: anillo(PLANTA_ANAHUAC_BANOS.map(enBanos)),
    altura: PISO,
    tono: 'B',
    modelo: 9,
    ala: {
      frente: aMundo(enBanos([ANCHO_DE_ANAHUAC_BANOS / 2, 0])),
      mira: [0.5726 * u[0] + 0.8197 * u[1], 0.5726 * u[1] - 0.8197 * u[0]],
      largo: ANCHO_DE_ANAHUAC_BANOS,
      fondo: FONDO_DE_ANAHUAC_BANOS,
    },
  }
  const edificioB: EdificioConjunto = {
    nombre: 'Edificio B',
    anillo: anillo(PLANTA_ANAHUAC_B.map(enEdificioB)),
    altura: 2 * PISO,
    tono: 'B',
    modelo: 2,
    ala: {
      frente: aMundo(enEdificioB([ANCHO_DE_ANAHUAC_B / 2, 0])),
      mira: [u[1], -u[0]],
      largo: ANCHO_DE_ANAHUAC_B,
      fondo: FONDO_DE_ANAHUAC_B,
    },
  }
  conjunto.edificios = [
    capilla,
    ...edificioA,
    edificioB,
    ...edificioC,
    ...edificioIDEA,
    liderazgo,
    abi,
    estacionamiento,
    polideportivo,
    banos,
    ...conjunto.edificios,
  ]
  conjunto.guarniciones = orillas.map((o) => o.map(aMundo))
  const aLocal = ([x, y]: Punto): Punto => {
    const [dx, dy] = [x - eje[0][0], y - eje[0][1]]
    return [dx * u[0] + dy * u[1], dy * u[0] - dx * u[1]]
  }
  const muebles = mobiliarioDeOrillas(
    orillas,
    todos.filter(([, , s]) => esPasto(s)).map(([, f]) => f),
    conjunto.edificios.flatMap((e) => (e.ala ? [aLocal(e.ala.frente)] : [])),
    conjunto.edificios.map((e) => e.anillo.slice(0, -1).map(aLocal)),
  )
  const linde = turf.polygon([cerrado(LINDE)])
  const barda = bardaAlrededor(PERIMETRO, PUERTAS, (p) => turf.booleanPointInPolygon(p, linde))
  // La reja de la foto del propietario: barrotes principales y otros más cortos y delgados en medio, entre tres rieles
  // negros, con postes de madera oscura.
  const deBarda: Elevada[] = [
    ...barda.tramos.flatMap(([a, b]): Elevada[] => [
      [tramoComoAnillo(a, b, 0.06, 0.05), 'forja', 1.3, 1.38],
      [tramoComoAnillo(a, b, 0.06, 0.05), 'forja', 0.75, 0.81],
      [tramoComoAnillo(a, b, 0.06, 0.05), 'forja', 0.18, 0.24],
    ]),
    ...barda.barrotes.map(({ p: [x, y], principal }): Elevada => {
      const g = principal ? 0.03 : 0.018
      return [
        caja(x - g, y - g, x + g, y + g),
        'forja',
        principal ? 0.1 : 0.24,
        principal ? 1.38 : 0.81,
      ]
    }),
    ...barda.postes.map(
      ([x, y]): Elevada => [caja(x - 0.07, y - 0.07, x + 0.07, y + 0.07), 'tabaco', 0, 1.5],
    ),
  ]
  conjunto.plantas = [{ especie: 'salvia', sitios: barda.matas.map(aMundo) }]
  conjunto.elevadas = [...ELEVADAS, ...MOBILIARIO, ...muebles, ...deBarda].map(
    ([puntos, tipo, base, height]) => ({
      anillo: anillo(puntos),
      tipo,
      base,
      height,
    }),
  )
  conjunto.contorno = anillo(PERIMETRO).slice(0, -1)

  for (const e of conjunto.edificios)
    if (muestras(e.anillo).some((q) => calles.some((c) => distancia(q, c) < 1.5)))
      throw new Error(`anahuac: "${e.nombre}" queda a menos de 1.5 m de una calle`)
  for (const s of conjunto.suelos.filter((x) => x.superficie === 'estacionamiento'))
    for (const e of conjunto.edificios)
      if (seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`anahuac: "${s.nombre}" se monta sobre "${e.nombre}"`)
  return conjunto
}
