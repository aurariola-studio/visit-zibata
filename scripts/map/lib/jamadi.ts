/**
 * Parque Jamadí (data/geographic/conjuntos.json, `tipo: "jamadi"`, `parque`): las amenidades del letrero oficial del
 * parque y de las fotos del propietario, con el contorno y los andadores de OpenStreetMap. Las canchas y suelos que ya
 * había siguen en volumenes-propios.json; aquí va lo demás. Lo que solo está en el letrero queda en su posición
 * aproximada, porque el letrero es un plano de diseño.
 *
 * Marco (x, y): metros al oriente y al norte de la esquina surponiente del parque. Funciones puras: sin azar.
 */
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import type { Punto } from './casas.ts'
import { type Conjunto, casco, type EdificioConjunto } from './conjuntos.ts'
import { mueble } from './muebles.ts'
import {
  caja,
  en,
  enParque,
  ovalo,
  pares,
  rad,
  reflector,
  type Superficie,
  type Tipo,
  tramo,
} from './parque.ts'

/** La ciclovía roja que rodea el parque (letrero, 1). */
export const CICLOVIA: readonly Punto[] = [
  [11.4, 138.4],
  [31.4, 127.6],
  [58, 115],
  [84.6, 103.6],
  [118, 89],
  [144.6, 79],
  [168.6, 70.4],
  [191.4, 62.4],
  [214, 54.6],
  [260.6, 30.5],
  [294, 21.5],
  [327.4, 13],
  [360.6, 6.5],
  [387.4, 4],
  [414, 5],
  [428, 13],
  [429, 23],
  [424.5, 43],
  [416.5, 70],
  [407.5, 92],
  [392.5, 113],
  [374, 126],
  [347, 140.5],
  [327, 146],
  [294, 155.5],
  [260.6, 163],
  [214, 174],
  [184.6, 180],
  [144.6, 183.5],
  [118, 183],
  [98, 178.5],
  [80.6, 173.5],
  [58, 167.5],
  [38, 162],
  [20.6, 156],
  [10, 150],
  [7, 142],
]

/** El anfiteatro (14): la explanada de concreto y césped al sur poniente. Sin gradas (del propietario). */
export const ESCENARIO: Punto = [180, 105.9]
export const EJE_DEL_CESPED = 240
/** Medio ángulo del césped despejado. */
const APERTURA = 35

const CANCHA: readonly Punto[] = [
  [111.6, 137.5],
  [140.1, 128.5],
  [134.7, 111.3],
  [106.2, 120.3],
]
const PERROS: readonly (readonly Punto[])[] = [
  [
    [79.3, 142.1],
    [74.3, 136.3],
    [65, 133.9],
    [54, 135.6],
    [44.2, 140.8],
    [38.1, 148.1],
    [37.4, 155.6],
    [42.4, 161.4],
    [51.7, 163.8],
    [62.7, 162.1],
    [72.5, 156.9],
    [78.7, 149.6],
  ],
  [
    [157.2, 157.5],
    [152.3, 151],
    [141.8, 147.5],
    [128.7, 148.3],
    [116.4, 153],
    [108.3, 160.3],
    [106.4, 168.3],
    [111.4, 175],
    [121.8, 178.3],
    [134.9, 177.6],
    [147.2, 173],
    [155.4, 165.6],
  ],
]

export function disponerJamadi(): Conjunto {
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const pergolas: Conjunto['pergolas'] = []
  const despejado: Punto[][] = []
  const siembra = new Map<Especie, Punto[]>()
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto].map(enParque)
  const suelo = (
    nombre: string,
    p: readonly Punto[],
    superficie: Superficie,
    liso = true,
  ): void => {
    suelos.push({
      nombre,
      anillo: anillo(p),
      superficie,
      ...(liso ? { sinBorde: true as const } : {}),
    })
  }
  const pieza = (p: readonly Punto[], tipo: Tipo, base: number, height: number): void => {
    elevadas.push({ anillo: anillo(p), tipo, base, height })
  }
  const planta = (especie: Especie, ...sitios: Punto[]): void => {
    siembra.set(especie, [...(siembra.get(especie) ?? []), ...sitios])
  }
  /** `n` plantas repartidas en un óvalo (espiral áurea, sin azar), para que se lean como una mata. */
  const mata = (especie: Especie, o: Punto, a: number, b: number, g: number, n: number): void => {
    const sitios = Array.from({ length: n }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / n)
      return en(o, g, a * r * Math.cos(i * 2.39996), b * r * Math.sin(i * 2.39996))
    })
    planta(especie, ...sitios)
  }
  /** Banca (1) o farol (2) en `o`, mirando hacia `g` grados. */
  const mobiliario = (o: Punto, g: number, cual: 1 | 2): void => {
    const n: Punto = [Math.cos(rad(g)), Math.sin(rad(g))]
    for (const [p, tipo, base, height] of mueble(o, [-n[1], n[0]], n, cual))
      pieza(p, tipo, base, height)
  }
  /** Un camino de `ancho` metros por los puntos, con las uniones redondas. */
  const camino = (
    nombre: string,
    p: readonly Punto[],
    ancho: number,
    superficie: Superficie,
  ): void => {
    for (const [a, b] of pares(p)) suelo(nombre, tramo(a, b, ancho), superficie)
    for (const q of p) suelo(nombre, ovalo(q, ancho / 2, ancho / 2, 0, 8), superficie)
  }
  /** Un macizo de jardín: sin borde, las plantas van sobre el pasto y la retícula del parque no lo siembra. */
  const macizo = (p: Punto[]): void => {
    despejado.push(anillo(p))
  }
  const mesaDePicnic = (o: Punto, g: number): void => {
    pieza(caja(o, 1.9, 0.85, g), 'madera', 0.7, 0.82)
    pieza(caja(o, 0.25, 0.6, g), 'farol', 0, 0.7)
    for (const lado of [-0.8, 0.8]) pieza(caja(en(o, g, 0, lado), 1.9, 0.3, g), 'madera', 0.4, 0.48)
  }

  camino('Ciclovía', CICLOVIA, 3, 'pista')

  // Anfiteatro: solo la explanada del escenario, con el césped despejado a un lado.
  suelo('Escenario', ovalo(ESCENARIO, 10, 7.5, EJE_DEL_CESPED - 90), 'concreto', false)
  despejado.push(
    anillo([
      ESCENARIO,
      ...Array.from({ length: 6 }, (_, i) =>
        en(ESCENARIO, EJE_DEL_CESPED + (APERTURA + 6) * ((2 * i) / 5 - 1), 30, 0),
      ),
    ]),
  )

  // Cancha multiusos (17): orilla naranja, porterías, reflectores y gradas de piedra al sur.
  const [a, b, c] = CANCHA as [Punto, Punto, Punto, Punto]
  const o: Punto = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
  const giro = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ancho = Math.hypot(c[0] - b[0], c[1] - b[1])
  for (const lado of [-1, 1]) {
    suelo(
      'Orilla de la cancha',
      caja(en(o, giro, 0, lado * (ancho / 2 + 0.75)), largo + 3, 1.5, giro),
      'pista',
    )
    suelo(
      'Orilla de la cancha',
      caja(en(o, giro, lado * (largo / 2 + 0.75), 0), 1.5, ancho, giro),
      'pista',
    )
    const fondo = lado * (largo / 2 - 0.4)
    for (const p of [-1.5, 1.5]) pieza(caja(en(o, giro, fondo, p), 0.12, 0.12, giro), 'reja', 0, 2)
    pieza(caja(en(o, giro, fondo, 0), 0.12, 3.12, giro), 'reja', 1.9, 2)
    // La canasta va con la portería, como en su foto (por eso la cancha no lleva los tableros de canchas.ts).
    pieza(caja(en(o, giro, lado * (largo / 2 + 0.3), 0), 0.18, 0.18, giro), 'metal', 0, 3.1)
    pieza(caja(en(o, giro, lado * (largo / 2 + 0.1), 0), 0.1, 1.6, giro), 'reja', 2.9, 3.9)
  }
  // Seis reflectores, como en su foto: las esquinas y el medio de cada lado largo.
  for (const u of [-largo / 2 - 1.5, 0, largo / 2 + 1.5])
    for (const v of [-1, 1])
      for (const [p, tipo, base, height] of reflector(
        en(o, giro, u, v * (ancho / 2 + 1.2)),
        giro + (v > 0 ? 270 : 90),
      ))
        pieza(p, tipo, base, height)
  for (const [i, alto] of [0.3, 0.6, 0.9].entries())
    pieza(caja(en(o, giro, -3, -(ancho / 2 + 2 + i * 0.8)), 16, 0.8, giro), 'piedra', 0, alto)
  despejado.push(anillo(caja(o, largo + 4, ancho + 9, giro)))

  // Parques para perros (15 y 16): reja de malla verde y juegos.
  PERROS.forEach((contorno, k) => {
    for (const [a, b] of pares(contorno)) {
      pieza(tramo(a, b, 0.08), 'malla-verde', 0, 1.45)
      pieza(tramo(a, b, 0.1), 'verde', 1.45, 1.55)
      pieza(caja(a, 0.16, 0.16), 'verde', 0, 1.6)
    }
    const c: Punto = k === 0 ? [58, 149] : [131.5, 163]
    const tunel: Punto = [c[0] - 9, c[1] + 2]
    for (const lado of [-0.55, 0.55])
      pieza(caja(en(tunel, 25, 0, lado), 3, 0.15, 25), 'azul', 0, 0.8)
    pieza(caja(tunel, 3, 1.25, 25), 'azul', 0.8, 0.95)
    for (const [i, alto] of [0.25, 0.55, 0.85, 0.55, 0.25].entries())
      pieza(caja([c[0] + 2 + i * 0.55, c[1] - 6], 0.55, 1.1), 'madera', 0, alto)
    for (let i = 0; i < 8; i++)
      pieza(caja(en([c[0] + 9, c[1] + 3], i * 45, 1.5, 0), 0.5, 1.1, i * 45), 'piedra', 0, 0.45)
    for (let i = 0; i < 4; i++)
      pieza(caja(en([c[0] - 1, c[1] + 6], i * 90, 0.55, 0), 0.35, 1.45, i * 90), 'farol', 0, 0.35)
    mesaDePicnic([c[0] + 5, c[1] + 8], 10)
    mobiliario([c[0] - 8, c[1] - 7], 60, 1)
    mobiliario([c[0] + 10, c[1] - 4], 160, 1)
  })

  // Juegos de agua (22): tres platos oscuros, chorros, canal y banca de piedra al oriente.
  const agua: Punto = [195.8, 150.6]
  for (const [p, r] of [
    [[190.5, 152], 2.6],
    [[197.5, 155], 2.2],
    [[200, 147], 2.8],
  ] as const)
    pieza(ovalo([p[0], p[1]], r, r, 0, 14), 'farol', 0, 0.04)
  for (const p of [
    [189.8, 151.8],
    [195.8, 147.6],
    [197.8, 154.6],
    [202.8, 150.6],
    [193.5, 156],
  ] as const) {
    pieza(caja([p[0], p[1]], 0.25, 0.25), 'reja', 0, 1.3)
    pieza(caja([p[0], p[1]], 0.6, 0.6), 'azul', 1.3, 1.5)
  }
  const arco = (a: number, b: number): Punto[] =>
    Array.from(
      { length: 11 },
      (_, i): Punto => [
        agua[0] + a * Math.cos(rad(-65 + i * 13)),
        agua[1] + b * Math.sin(rad(-65 + i * 13)),
      ],
    )
  // Un solo polígono de media luna, para que el agua no salga partida en tramos.
  suelo('Canal', [...arco(14.3, 11.6), ...arco(12.7, 10).reverse()], 'agua')
  for (const [a, b] of pares(arco(15.3, 12.4)).slice(0, -1))
    pieza(tramo(a, b, 0.6), 'piedra', 0, 0.45)

  // Pista de skate (13): franjas coral y amarilla, montículos y orilla de piedra al norte.
  const pista: Punto = [313.3, 135.6]
  for (const [a, b] of pares(ovalo(pista, 18.4, 7.5, 0, 24)))
    pieza(tramo(a, b, 1.5), 'coral', 0, 0.1)
  for (const [a, b] of pares(ovalo(pista, 14.5, 5.2, 0, 20)))
    pieza(tramo(a, b, 1), 'ambar', 0, 0.12)
  for (const m of [
    [302.2, 135.5],
    [316.2, 134.6],
    [326.2, 136.5],
  ] as const)
    for (const [i, r] of [2.6, 1.8, 1].entries())
      pieza(ovalo([m[0], m[1]], r, r * 0.8, 0, 10), 'ambar', i * 0.3, (i + 1) * 0.3)
  for (const [a, b] of pares(ovalo(pista, 21.8, 8.8, 0, 24)).slice(2, 10))
    pieza(tramo(a, b, 0.7), 'piedra', 0, 0.75)

  // Taichí y yoga (7): piso de cuadros de concreto y madera bajo dos velas.
  const deck: Punto = [311.4, 65]
  suelo('Piso de yoga', caja(deck, 19, 16, -20), 'concreto', false)
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 4; j++)
      if ((i + j) % 2 === 0)
        pieza(caja(en(deck, -20, -7.6 + i * 3.8, -6 + j * 4), 3.8, 4, -20), 'madera', 0, 0.07)
  for (const s of [-1, 1]) {
    const vela = [
      [11, 9],
      [-1, 9],
      [11, -3],
    ].map(([x, y]) => en(deck, -20, s * (x as number), s * (y as number)))
    pieza(vela, 'vela', 3.1, 3.22)
    for (const p of vela) pieza(caja(p, 0.22, 0.22), 'madera', 0, 3.1)
  }

  // Juegos de mesa (2): cuatro mesas de ping-pong de medida real, con bancas y mesas de picnic alrededor.
  for (const p of [
    [333.8, 32.7],
    [333.8, 37.6],
    [339.8, 32.7],
    [339.8, 37.6],
  ] as const) {
    const centro: Punto = [p[0], p[1]]
    pieza(caja(centro, 2.74, 1.52, -10), 'azul', 0.7, 0.76)
    pieza(caja(centro, 0.06, 1.8, -10), 'reja', 0.76, 0.92)
    for (const x of [-1.1, 1.1])
      for (const y of [-0.55, 0.55])
        pieza(caja(en(centro, -10, x, y), 0.1, 0.1, -10), 'farol', 0, 0.7)
  }
  for (const g of [20, 110, 200, 290]) mobiliario(en([336.8, 35.2], g, 9, 0), g + 180, 1)
  mesaDePicnic([326, 30], 30)
  mesaDePicnic([347, 41], -20)

  // Jardín de flores y frutales (3).
  for (const [p, g] of [
    [[284, 37], 20],
    [[292, 30.5], -15],
    [[297.5, 39], 35],
    [[287.5, 45], -30],
  ] as const) {
    const centro: Punto = [p[0], p[1]]
    macizo(ovalo(centro, 3.6, 2.1, g, 14))
    mata('tronadora', centro, 3.4, 1.9, g, 9)
  }
  planta('tabachin', [279, 33])
  planta('lluvia-de-oro', [302, 44])

  // Jardín de hierbas (4).
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      const p = en([272.6, 50.4], -20, -3.4 + i * 3.4, -1.6 + j * 3.2)
      macizo(caja(p, 2.6, 1.8, -20))
      mata((i + j) % 2 === 0 ? 'dalea' : 'salvia', p, 1.4, 1, -20, 6)
    }

  // Jardín sensorial (5): tres matas.
  for (const [p, especie] of [
    [[262.5, 70], 'salvia'],
    [[269, 66.5], 'dalea'],
    [[264, 63], 'ocotillo'],
  ] as const) {
    const centro: Punto = [p[0], p[1]]
    macizo(ovalo(centro, 2.3, 2.3, 0, 12))
    mata(especie, centro, 2, 2, 0, 8)
  }

  // Sombra natural (6): tres arboledas.
  const arboleda: readonly Punto[] = [
    [0, 0],
    [6, 2],
    [-5, 4],
    [2, -6],
    [-6, -4],
    [7, -4],
  ]
  for (const [c, especie] of [
    [[214.5, 99], 'mezquite'],
    [[283.4, 73], 'jacaranda'],
    [[336, 80.4], 'fresno'],
  ] as const)
    planta(especie, ...arboleda.map(([x, y]): Punto => [c[0] + x, c[1] + y]))

  // Jardín de mariposas (10).
  for (const [p, g, especie] of [
    [[325, 115], 25, 'salvia'],
    [[333, 118.5], -20, 'tronadora'],
    [[340.5, 111.5], 40, 'dalea'],
    [[331.5, 108], -5, 'salvia'],
  ] as const) {
    const centro: Punto = [p[0], p[1]]
    macizo(ovalo(centro, 3.8, 1.9, g, 14))
    mata(especie, centro, 3.6, 1.7, g, 9)
  }

  // Área de lectura (11).
  const lectura: Punto = [398, 79.6]
  suelo('Área de lectura', ovalo(lectura, 5.5, 5.5), 'concreto', false)
  for (const g of [40, 160, 280]) mobiliario(en(lectura, g, 3.8, 0), g + 180, 1)
  planta('fresno', [391, 85], [406, 82], [388, 73])

  // Plazas de acceso (12 y 18), con bancas y faroles.
  for (const [c, r] of [
    [[399, 16], 6],
    [[14.5, 146], 3.5],
  ] as const) {
    const centro: Punto = [c[0], c[1]]
    suelo('Plaza de acceso', ovalo(centro, r, r, 0, 24), 'concreto', false)
    for (const g of [45, 225]) mobiliario(en(centro, g, r - 1.4, 0), g + 180, 1)
    for (const g of [135, 315]) mobiliario(en(centro, g, r - 0.6, 0), g + 180, 2)
  }

  // Jardín de colección (19): camas de cactáceas, una especie por columna.
  const especies = ['organo', 'garambullo', 'nopal', 'biznaga', 'maguey', 'yuca'] as const
  especies.forEach((especie, i) => {
    for (const fila of [-4.2, 4.2]) {
      const p = en([153.8, 114], -15, -8.75 + i * 3.5, fila)
      macizo(caja(p, 2.6, 6.4, -15))
      mata(especie, p, 1, 3, -15, 4)
    }
  })

  /** Las dos torres de piedra que flanquean el andador del acceso oriente. */
  const torres = (
    [
      [413.9, 23.7],
      [412.1, 18.3],
    ] as const
  ).map((p): EdificioConjunto => {
    const centro: Punto = [p[0], p[1]]
    return {
      nombre: 'Torre de acceso',
      anillo: anillo(caja(centro, 1.7, 1.1, -18)),
      altura: 3,
      tono: 'G',
      modelo: 2,
      ala: {
        frente: enParque(en(centro, -18, 0, 0.55)),
        mira: [0.309, 0.951],
        largo: 1.7,
        fondo: 1.1,
      },
    }
  })

  // Sanitarios (8) y muro de escalada (20): sus modelos, donde los datos abiertos traían dos cajas.
  const propios: EdificioConjunto[] = [
    {
      nombre: 'Sanitarios',
      anillo: anillo(caja([159.4, 147.6], 9.2, 15)),
      altura: 4.6,
      tono: 'B',
      modelo: 0,
      ala: { frente: enParque([164, 147.6]), mira: [1, 0], largo: 15, fondo: 9.2 },
    },
    {
      nombre: 'Muro de escalada',
      anillo: anillo(caja([118.5, 99.5], 14, 8)),
      altura: 4.2,
      tono: 'B',
      modelo: 1,
      ala: { frente: enParque([118.5, 103.5]), mira: [0, 1], largo: 14, fondo: 8 },
    },
  ]
  const edificios = [...propios, ...torres]
  // Ningún árbol de la retícula tapa las torres.
  despejado.push(anillo(caja([413, 21], 7, 11, -18)))

  return {
    edificios,
    suelos,
    pergolas,
    // Los andadores vienen de OpenStreetMap; estos tramos cortos unen las puntas que allí quedan en el pasto.
    andadores: (
      [
        [
          'Unión norponiente',
          [
            [151.7, 179.6],
            [152.6, 187.3],
          ],
        ],
        [
          'Unión norte',
          [
            [187.4, 174.9],
            [192.7, 173.6],
          ],
        ],
        [
          'Paso al anfiteatro',
          [
            [155.2, 97.3],
            [163, 99.6],
            [170.5, 102.5],
          ],
        ],
        [
          'Unión nororiente',
          [
            [293.3, 151.4],
            [295.1, 158.3],
          ],
        ],
      ] as [string, Punto[]][]
    ).map(([nombre, linea]) => ({ nombre, linea: linea.map(enParque), entero: true })),
    arboles: [],
    elevadas,
    despejado,
    plantas: [...siembra].map(([especie, sitios]) => ({ especie, sitios: sitios.map(enParque) })),
    // Solo sanitarios y escalada: ahí se descartan las cajas de los datos abiertos; el resto sigue siendo parque.
    contorno: casco(
      propios.flatMap((e) => e.anillo.slice(0, -1)),
      1,
    ),
  }
}
