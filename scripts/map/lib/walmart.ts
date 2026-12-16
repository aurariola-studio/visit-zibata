/**
 * Walmart Express, Plaza Loop y el OXXO Biznaga (data/geographic/conjuntos.json, `tipo: "walmart"`, `"loop"` y
 * `"oxxo"`). Walmart tiene su marco (a, b) en metros: el origen es la esquina norte del frente poniente de su
 * huella abierta de Overture, `a` corre por ese frente hacia el sur y `b` entra al edificio, así que el estacionamiento
 * queda en b negativo. Loop sigue el frente de su propia huella (girada unos 4 grados respecto a Walmart) y mira a ese
 * estacionamiento. El OXXO tiene el suyo, centrado en su bloque y con el frente al sur.
 *
 * Walmart sigue su huella (un cuerpo de 48 x 43 m, un ala trasera y un salto) y el estacionamiento lo traza el
 * generador de forma libre, con las hileras paralelas al frente. Loop es la plaza de ladrillo con el estacionamiento
 * bajo tierra, así que solo lleva terraza y la boca de la rampa. Las posiciones de los locales y del estacionamiento son
 * estimadas; el edificio de Walmart y el centro del OXXO salen de datos abiertos.
 */

import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { bocaAbierta, bocaDirigida, type Conjunto } from './conjuntos.ts'

const WALMART: readonly Pieza[] = [['Edificio', [0, 0, 48.1, 43.3], 'sur', 1, 0, 9.6]]
const suelosWalmart = (eje: Eje, calles: Calles): readonly Suelo[] => [
  ['Banqueta del frente', [-2, -9, 50, 0], 'concreto'],
  // El pasto llena todo lo que queda entre el costado del edificio, el estacionamiento, la avenida (hasta su eje, que
  // la cubre) y el lote del OXXO, sin dejar orillas sin cubrir.
  [
    'Pasto hacia la avenida',
    [
      [50, -6],
      [64, -6],
      [64, -23],
      [70.2, -23],
      [67.9, -10.6],
      [67.5, 0.5],
      [67.1, 11.5],
      [72, 29.4],
      [81.4, 43.7],
      [85, 46.8],
      [78.6, 48],
      [46.5, 48],
      [46.5, 0],
      [50, 0],
    ],
    'cesped',
  ],
  ['Patio de maniobras', [-3, 40, 46, 58], 'concreto'],
  [
    'Estacionamiento',
    [
      // Por el poniente y el norte el lote sigue a 1,8 m la hilera de casas del condominio vecino, que se queda.
      [13.2, -52],
      [64, -52],
      // La garganta, como la de Paseo Zibatá: de 10 m, con chaflán que entra a la calzada, que lo cubre, sin dejar hueco.
      [64, -38],
      ...bocaDirigida(eje, calles, {
        desde: [64, -30.5],
        dir: [1, 0],
        ancho: 10,
        sinCalle: 9,
        ensanche: 2.2,
        libre: 0.8,
      }),
      [64, -23],
      [64, -6],
      [-11, -6],
      [-9.4, -8.9],
      [-5.3, -16.4],
      [-1, -24.5],
      [2.9, -31.4],
      [6.4, -38.2],
      [10, -45.1],
      [11.3, -48.1],
    ],
    'estacionamiento',
    // Las hileras corren con el frente del edificio, el acceso sale a la avenida y la garganta queda libre de cajones.
    {
      rumbo: 0,
      alCalzada: true,
      accesos: [[71.3, -30.5]],
      huecos: [
        [
          [64, -38],
          [76, -38],
          [76, -23],
          [64, -23],
        ],
      ],
    },
  ],
]
const ARBOLES_WALMART: readonly Punto[] = [6, 14, 22, 30, 38].map((b): Punto => [53, b])

/** Modelos de Loop: 0 el ala de dos plantas y 1 la torre de tres. */
const LOOP: readonly Pieza[] = [
  ['Torre', [7, -16, 23, 0], 'norte', 1, 1, 11.5],
  ['Ala', [23, -16, 64.2, 0], 'norte', 1, 0, 8],
]
const SUELOS_LOOP: readonly Suelo[] = [['Terraza', [2, 0, 64.2, 6], 'concreto']]
/**
 * La rampa del estacionamiento subterráneo, como la garganta de Paseo Zibatá: sale centrada de la pared del extremo sur del ala
 * (donde el modelo dibuja el portal), de 8,4 m, y termina en un chaflán pegado al borde de la calzada.
 */
const rampaDeLoop = (eje: Eje, calles: Calles): Suelo => [
  'Rampa al estacionamiento subterráneo',
  bocaAbierta(eje, calles, { a0: 64.2, b: -8, ancho: 8.4, sinCalle: 78, ensanche: 2.2 }),
  'asfalto',
]

const OXXO: readonly Pieza[] = [['Local', [-5.5, -7.05, 5.5, 7.05], 'sur', 1, 0, 4.5]]
const suelosOxxo = (eje: Eje, calles: Calles): readonly Suelo[] => [
  // Un solo lote que baja con una garganta hasta la avenida (que pasa por su esquina poniente), sin calle de acceso:
  // en un lote tan chico no dejaría sitio a ningún cajón.
  [
    'Estacionamiento',
    [
      [-9, -7.7],
      [9, -7.7],
      [9, -21],
      [-3, -21],
      // La garganta baja hacia la avenida, de 6 m, con chaflán y pegada a la calzada (de este a oeste, como el cuadro del lote).
      ...bocaDirigida(eje, calles, {
        desde: [-6, -21],
        dir: [-0.3, -0.954],
        ancho: 6,
        sinCalle: 11,
        ensanche: 2.2,
        libre: 0.8,
      }).reverse(),
      [-9, -21],
    ],
    'estacionamiento',
    {
      rumbo: 0,
      alCalzada: true,
      huecos: [
        [
          [-12, -21],
          [-3, -21],
          [-3, -34],
          [-12, -34],
        ],
      ],
    },
  ],
]

/**
 * El Asturiano de Ceiba: el local (17 x 8,5 m, estimado, con el frente a Circuito Ceiba, que pasa a 6,5 m) con un lote
 * pequeño al noreste que baja hasta la avenida con su garganta, y un patio de concreto al suroeste. El marco (a, b)
 * corre a lo largo del frente hacia el noreste y b entra al local.
 */
const ASTURIANO: readonly Pieza[] = [['Local', [0, 0, 17, 8.5], 'sur', 1, 0, 4.4]]
const SUELOS_ASTURIANO: readonly Suelo[] = [
  // Todo el predio comparte el frente (b = 0) y el fondo (b = 12,5): el patio del suroeste, el pasillo junto al local, el
  // patio de atrás y el lote del noreste. Al frente, la zona peatonal llega hasta el eje de la avenida, que la cubre.
  ['Patio lateral', [-11, 0, 0, 12.5], 'concreto'],
  ['Paso lateral', [17, 0, 18.5, 12.5], 'concreto'],
  ['Patio de atrás', [0, 8.5, 17, 12.5], 'concreto'],
  ['Zona peatonal poniente', [-11, -6.6, 24, 0], 'concreto'],
  ['Zona peatonal oriente', [32, -6.6, 38, 0], 'concreto'],
  [
    'Estacionamiento',
    [
      [18.5, 12.5],
      [18.5, 0],
      [24, 0],
      [24, -6.6],
      [32, -6.6],
      [32, 0],
      [38, 0],
      [38, 12.5],
    ],
    'estacionamiento',
    {
      rumbo: 0,
      alCalzada: true,
      huecos: [
        [
          [23, -7],
          [33, -7],
          [33, 1.5],
          [23, 1.5],
        ],
      ],
    },
  ],
]

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]
/**
 * El contorno de Walmart no es el casco convexo de sus piezas: ese casco se comería las casas del condominio vecino,
 * que quedan pegadas al lote por el norte y el poniente. Sigue el borde del lote por ese lado, así que sus huellas
 * (cuyo centro queda fuera) se conservan, y rodea el edificio, el pasto y el patio de atrás.
 */
const CONTORNO_WALMART: readonly Punto[] = [
  [13.2, -53],
  [64, -53],
  [64, -39],
  [74.5, -39],
  [71.8, -30],
  [70.7, -23],
  [67.9, -10.6],
  [67.5, 0.5],
  [67.1, 11.5],
  [72, 29.4],
  [81.4, 43.7],
  [85, 46.8],
  [78.6, 48],
  [60, 48],
  [46.5, 48],
  [46.5, 58.5],
  [-3.5, 58.5],
  [-3.5, -5],
  [-11.5, -5],
  [-10, -9.5],
  [-4.5, -17.2],
  [-0.2, -25.3],
  [3.7, -32.1],
  [7.2, -39],
  [10.8, -46],
  [12.3, -49],
]
export const disponerWalmart = (eje: Eje, calles: Calles = []): Conjunto => {
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  return {
    ...disponer(eje, calles, WALMART, suelosWalmart(eje, calles), ARBOLES_WALMART),
    contorno: CONTORNO_WALMART.map(
      ([a, b]): Punto => [eje[0][0] + a * u[0] - b * u[1], eje[0][1] + a * u[1] + b * u[0]],
    ),
  }
}
export const disponerLoop = (eje: Eje, calles: Calles = []): Conjunto =>
  disponer(eje, calles, LOOP, [...SUELOS_LOOP, rampaDeLoop(eje, calles)], [])
export const disponerOxxo = (eje: Eje, calles: Calles = []): Conjunto =>
  disponer(eje, calles, OXXO, suelosOxxo(eje, calles), [])
export const disponerAsturiano = (eje: Eje, calles: Calles = []): Conjunto =>
  disponer(eje, calles, ASTURIANO, SUELOS_ASTURIANO, [])

/**
 * El Colegio Altus. El marco (a, b) va paralelo al de Xentric Zibatá, que es también el rumbo de la huella abierta:
 * `a` corre hacia el sureste y `b` hacia el noreste. El fondo del terreno (b = 12.65) llega a la misma línea que las puntas de la
 * torre de departamentos de Xentric, por indicación del propietario de la guía. La huella abierta, que es una sola, se parte en
 * tres piezas: el bloque principal al norte, el ala que da a la calle y el cuerpo que los une. El estacionamiento va
 * del lado de Circuito Ceiba y detrás del bloque, con su garganta hasta la calle (reemplaza al servicio de
 * OpenStreetMap que pasaba por ahí). Delante, la cancha de fútbol y la arena, y una vela azul sobre los juegos. El
 * acomodo de las piezas, el estacionamiento, la cancha y la vela son estimados.
 */
const ALTUS: readonly Pieza[] = [
  ['Bloque principal', [-5.4, -18, 30.6, 0.9], 'sur', 1, 0, 7.2],
  ['Ala', [-12, -30.5, 8.5, -18], 'sur', 1, 1, 7.2],
  ['Cuerpo poniente', [-13.5, -18, -5.4, -6], 'poniente', 1, 2, 7.2],
]
const SUELOS_ALTUS: readonly Suelo[] = [
  // El lote (conjuntos.json) llega hasta el eje de las calles y trae su jardín y su banqueta, como el de un condominio:
  // aquí solo van las canchas, la entrada y el estacionamiento. Nada queda sin dibujar ni se ve como parche.
  // El edificio va al fondo y el patio de juegos al frente, del lado de la calle.
  ['Cancha de fútbol', [15, -56.5, 29, -42.5], 'futbol'],
  ['Cancha de arena', [15, -60.5, 29, -56.9], 'tierra'],
  ['Patio de juegos', [10.3, -41, 30.6, -19.5], 'concreto'],
  [
    'Entrada de la caseta',
    [
      [-12, -30.5],
      [8.5, -30.5],
      [10, -33],
      [10, -74.2],
      [8, -72.7],
      [-7, -62],
      [-12, -58.4],
    ],
    'concreto',
  ],
  [
    'Estacionamiento',
    [
      [-34.5, -15],
      [-18.5, -15],
      [-18.5, 1.15],
      [32, 1.15],
      [32, 12.65],
      [-34.5, 12.65],
      [-34.5, 1],
      [-38.8, 1],
      [-38.8, -6],
      [-34.5, -6],
    ],
    'estacionamiento',
    {
      rumbo: 0,
      accesos: [[-38.8, -2.5]],
      alCalzada: true,
      huecos: [
        [
          [-39.8, -7],
          [-33, -7],
          [-33, 2],
          [-39.8, 2],
        ],
      ],
    },
  ],
]
export const disponerAltus = (eje: Eje, calles: Calles = []): Conjunto => {
  const c = disponer(eje, calles, ALTUS, SUELOS_ALTUS, [])
  const d = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / d, (eje[1][1] - eje[0][1]) / d]
  const aMundo = (a: number, b: number): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  const vela = [
    [9.3, -50.5],
    [13.8, -50.5],
    [13.8, -45.5],
    [9.3, -45.5],
    [9.3, -50.5],
  ].map(([a, b]) => aMundo(a as number, b as number))
  return { ...c, pergolas: [{ nombre: 'Vela de los juegos', anillo: vela, lona: true }] }
}
