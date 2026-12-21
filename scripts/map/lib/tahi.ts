/**
 * Parque Tähi (data/geographic/conjuntos.json, `tipo: "parquetahi"`), en construcción: solo lo que ya está hecho
 * (pádel y dos canchas de pickleball con sus pérgolas y luminarias, tres áreas de juegos con torre, resbaladilla y
 * columpios, el óvalo de pasto sintético con su pérgola, el anfiteatro, el módulo de servicios, la plaza circular con
 * su caseta, los prados y los andadores). Todo lo demás del terreno es obra y la malla de `cercas.ts` lo cierra.
 *
 * Las posiciones salen de una captura satelital del propietario, suya y no de Google (2026-12-20), ajustada a las
 * calles de OpenStreetMap: 3,3 píxeles por metro, norte arriba, el punto del parque en el píxel (669, 397). Sirve para
 * ubicar y medir (margen de 2 a 4 m) y no se calca el detalle. El plano conceptual solo dice cómo se llama cada cosa.
 *
 * Marco (x, y) de parque.ts. Funciones puras: sin azar.
 */
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, type EdificioConjunto } from './conjuntos.ts'
import {
  caja,
  deGrados,
  en,
  enParque,
  ovalo,
  type Pieza,
  pares,
  rad,
  reflector,
  type Superficie,
  suave,
  torre,
  tramo,
} from './parque.ts'

/** Dónde está el punto del parque (data/commercial/plazas.json, `punto-parque-tahi`) en el marco del parque. */
const PIN = deGrados(-100.3433087, 20.6831211)
const PX_POR_METRO = 3.3
/** Del píxel de la captura al marco del parque. */
const px = ([x, y]: Punto): Punto => [
  PIN[0] + (x - 669) / PX_POR_METRO,
  PIN[1] + (397 - y) / PX_POR_METRO,
]
const m = (pixeles: number): number => pixeles / PX_POR_METRO
const todos = (p: readonly Punto[]): Punto[] => p.map(px)

/** El contorno del parque: por dentro de las banquetas de las dos avenidas, la glorieta del oriente y el retorno del poniente. */
export const PARQUE: readonly Punto[] = todos([
  [95, 458],
  [150, 418],
  [230, 365],
  [310, 310],
  [380, 268],
  [440, 243],
  [520, 236],
  [640, 240],
  [760, 252],
  [880, 262],
  [980, 282],
  [1050, 312],
  [1095, 355],
  [1118, 415],
  [1124, 500],
  [1128, 600],
  [1130, 700],
  [1130, 790],
  [1085, 815],
  [1000, 770],
  [900, 722],
  [800, 684],
  [700, 645],
  [600, 612],
  [500, 584],
  [400, 562],
  [300, 545],
  [200, 532],
  [100, 524],
  [48, 520],
  [48, 480],
])

/** El poniente, que sigue en obra: tierra removida, el lote cercado y los prados sin terminar. */
const OBRA: readonly Punto[] = todos([
  [95, 458],
  [150, 418],
  [230, 365],
  [310, 310],
  [380, 268],
  [440, 243],
  [520, 236],
  [640, 240],
  [760, 252],
  [880, 262],
  [925, 270],
  [925, 395],
  [900, 398],
  [880, 470],
  [800, 478],
  [798, 640],
  [700, 645],
  [600, 612],
  [500, 584],
  [400, 562],
  [300, 545],
  [200, 532],
  [100, 524],
  [48, 520],
  [48, 480],
])

const PADEL_PISO = todos([
  [920, 498],
  [1000, 498],
  [1000, 578],
  [920, 578],
])
/** Cancha de pádel de 10 por 20 m, con el largo de norte a sur. */
const PADEL = todos([
  [930, 502],
  [963, 502],
  [963, 568],
  [930, 568],
])
/** El piso naranja de las dos canchas de pickleball, al oriente del pádel. */
const PISO_DE_PICKLEBALL = todos([
  [1004, 515],
  [1058, 515],
  [1058, 595],
  [1004, 595],
])
/** Dos pérgolas de listones sobre el concreto entre el pádel y el pickleball, con el largo de norte a sur. */
const PERGOLAS_DEL_PADEL: readonly (readonly Punto[])[] = [
  todos([
    [970, 505],
    [983, 505],
    [983, 545],
    [970, 545],
  ]),
  todos([
    [986, 535],
    [999, 535],
    [999, 575],
    [986, 575],
  ]),
]
/** La pérgola sobre el piso de la banca, junto al óvalo. */
const PERGOLA_DE_LA_BANCA = todos([
  [779, 428],
  [805, 428],
  [805, 441],
  [779, 441],
])
/** El prado del oriente, con las dos canchas encima. */
const PRADO_ORIENTE = todos([
  [905, 480],
  [915, 470],
  [1000, 462],
  [1040, 452],
  [1090, 450],
  [1108, 468],
  [1112, 560],
  [1110, 650],
  [1085, 664],
  [1060, 668],
  [1010, 640],
  [960, 612],
  [925, 604],
  [905, 592],
  [900, 520],
])
/** El prado de los árboles, junto a la avenida del oriente. */
const PRADO_NORESTE = todos([
  [958, 345],
  [968, 335],
  [1000, 331],
  [1040, 334],
  [1070, 360],
  [1093, 387],
  [1098, 420],
  [1070, 425],
  [1037, 407],
  [1007, 388],
  [985, 372],
  [962, 362],
])
/** El prado de pasto fresco entre el andador a la plaza y la avenida del sur. */
const PRADO_SUR = todos([
  [903, 603],
  [932, 600],
  [960, 611],
  [997, 628],
  [1027, 644],
  [1050, 661],
  [1046, 690],
  [1000, 698],
  [960, 692],
  [930, 683],
  [908, 665],
  [903, 640],
])
const PRADO_DE_JUEGOS = todos([
  [812, 495],
  [822, 484],
  [885, 484],
  [897, 496],
  [897, 565],
  [885, 577],
  [822, 577],
  [812, 565],
])
const PASTO_DE_JUEGOS = todos([
  [823, 497],
  [883, 497],
  [883, 520],
  [877, 520],
  [877, 562],
  [823, 562],
])
const OVALO_CENTRO: Punto = px([767, 438])
const BANCA_PISO = todos([
  [775, 424],
  [809, 424],
  [809, 445],
  [775, 445],
])
/** Las dos áreas de pasto sintético del norte del poniente, con su torre de juegos. */
const JUEGOS_NORTE_A = todos([
  [565, 305],
  [611, 301],
  [613, 326],
  [567, 328],
])
const JUEGOS_NORTE_B = todos([
  [640, 312],
  [682, 310],
  [684, 352],
  [648, 354],
])
const ESCENARIO = todos([
  [920, 400],
  [952, 400],
  [952, 420],
  [920, 420],
])
const ANFITEATRO: Punto = px([936, 420])
const MODULO = todos([
  [810, 595],
  [868, 595],
  [868, 623],
  [810, 623],
])
const PLAZA_CIRCULAR: Punto = px([1083, 706])

/** Un columpio: viga de 4,4 m sobre cuatro patas, con el largo hacia `g` grados. */
const columpio = (o: Punto, g: number): Pieza[] => [
  [caja(o, 4.4, 0.2, g), 'naranja', 2.3, 2.5],
  ...[-2.1, 2.1].flatMap((dx) =>
    [-0.5, 0.5].map((dy): Pieza => [caja(en(o, g, dx, dy), 0.14, 0.14), 'naranja', 0, 2.4]),
  ),
]
/** Una resbaladilla: cinco peldaños que bajan de 1,1 m a casi el suelo, hacia `g` grados desde el pie de la torre. */
const resbaladilla = (o: Punto, g: number): Pieza[] =>
  Array.from(
    { length: 5 },
    (_, k): Pieza => [caja(en(o, g, 0.3 + k * 0.62, 0), 0.62, 0.9, g), 'coral', 0, 1.1 - k * 0.22],
  )
/** La caseta de la rotonda: cabaña de madera sobre su tarima, con techo de dos aguas y los frontones azules. */
const caseta = (o: Punto): Pieza[] => {
  const cubiertas: readonly [number, number, number][] = [
    [3.4, 2.9, 3.15],
    [2.4, 3.15, 3.45],
    [1.4, 3.45, 3.75],
    [0.5, 3.75, 4],
  ]
  return [
    [caja(o, 5.2, 5.2), 'madera', 0, 0.35],
    ...[-2.3, 2.3].flatMap((dx) =>
      [-2.3, 0, 2.3].map((dy): Pieza => [caja(en(o, 0, dx, dy), 0.28, 0.28), 'madera', 0.35, 2.9]),
    ),
    ...cubiertas.flatMap(([ancho, base, alto]): Pieza[] => [
      [caja(o, ancho * 2, 6.2), 'madera', base, alto],
      ...[-3.2, 3.2].map(
        (dy): Pieza => [caja(en(o, 0, 0, dy), ancho * 2, 0.2), 'azul', base, alto],
      ),
    ]),
  ]
}

/**
 * Los andadores, trazados sobre la captura satelital del propietario (2026-12-20): cada uno sigue la franja clara que
 * se ve en la imagen, no un trazo a ojo. Donde la imagen no los une no se unen.
 */
const ANDADORES: Record<string, readonly Punto[]> = {
  // El arco que rodea el prado verde del oriente por el norte y baja junto a la avenida.
  'Andador del prado': todos([
    [941, 368],
    [943, 346],
    [950, 334],
    [965, 326],
    [985, 323],
    [1010, 323],
    [1035, 326],
    [1055, 334],
    [1070, 345],
    [1083, 360],
    [1093, 378],
    [1100, 395],
    [1106, 410],
    [1111, 425],
  ]),
  // Del pie del anfiteatro y la cancha, por el sur del prado, a la plaza circular.
  'Andador a la plaza': todos([
    [932, 599],
    [960, 610],
    [997, 627],
    [1027, 643],
    [1050, 660],
    [1062, 667],
  ]),
  // De la plaza circular a la acera de la avenida del oriente.
  'Andador a la avenida': todos([
    [1105, 668],
    [1110, 662],
    [1118, 656],
    [1130, 652],
  ]),
  // El óvalo de tierra del norte: arranca en la acera, rodea el terreno y baja al andador del escenario.
  'Andador del óvalo': todos([
    [900, 296],
    [917, 315],
    [924, 332],
    [922, 347],
    [912, 362],
    [897, 368],
    [867, 370],
    [847, 371],
    [846, 386],
  ]),
  // De la banda del óvalo al escenario del anfiteatro.
  'Andador al escenario': todos([
    [846, 386],
    [880, 392],
    [915, 397],
  ]),
  // La diagonal que baja del cruce del norponiente y muere a unos 25 px (8 m) del andador del escenario.
  'Andador diagonal': todos([
    [689, 313],
    [702, 333],
    [725, 345],
    [753, 356],
    [780, 366],
    [803, 375],
    [820, 380],
  ]),
}
/** Árboles que ya están sembrados: especie, centro, medios ejes (m) y cuántos. */
const ARBOLEDAS: readonly [Especie, Punto, number, number, number][] = [
  ['mezquite', px([1040, 372]), m(45), m(18), 5],
  ['fresno', px([1082, 560]), m(14), m(60), 10],
  ['huizache', px([1040, 622]), m(36), m(14), 5],
  ['mezquite', px([960, 590]), m(28), m(8), 3],
]

export function disponerParqueTahi(): Conjunto {
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const siembra = new Map<Especie, Punto[]>()
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto].map(enParque)
  const suelo = (nombre: string, p: readonly Punto[], superficie: Superficie): void => {
    suelos.push({ nombre, anillo: anillo(p), superficie, sinBorde: true })
  }
  const pieza = (p: Punto[], tipo: Pieza[1], base: number, height: number): void => {
    elevadas.push({ anillo: anillo(p), tipo, base, height })
  }
  const piezas = (lista: readonly Pieza[]): void => {
    for (const [p, tipo, base, height] of lista) pieza(p, tipo, base, height)
  }
  /** Lo construido, para no sembrar ni trazar encima. */
  const ocupado: (readonly Punto[])[] = []
  const piso = (nombre: string, p: readonly Punto[], superficie: Superficie): void => {
    ocupado.push(p)
    suelo(nombre, p, superficie)
  }

  // Lo que no es obra ni prado ni piso es tierra apisonada, como en la captura.
  suelo('Terreno del parque', PARQUE, 'tierra-seca')
  suelo('Terreno de obra', OBRA, 'obra')
  suelo('Prado del oriente', PRADO_ORIENTE, 'cesped')
  suelo('Prado de los árboles', PRADO_NORESTE, 'cesped')
  suelo('Prado de los juegos', PRADO_DE_JUEGOS, 'cesped')
  suelo('Prado del sur', PRADO_SUR, 'cesped')
  // El óvalo es de pasto sintético: lleva grano propio y se distingue del pasto natural.
  suelo('Óvalo de pasto', ovalo(OVALO_CENTRO, m(60), m(18), 0, 24), 'sintetico')
  piso('Piso de la cancha de pádel', PADEL_PISO, 'concreto')
  piso('Cancha de pádel', PADEL, 'padel-azul')
  piso('Piso de las canchas de pickleball', PISO_DE_PICKLEBALL, 'cancha-naranja')
  // Dos canchas de 6,1 por 13,4 m con su cocina roja de 4,26 m a cada lado de la red, dentro del piso.
  const centroDelPiso = px([1031, 555])
  const canchasDePickleball = [-3.8, 3.8].map((dx) => en(centroDelPiso, 0, dx, 0))
  canchasDePickleball.forEach((o, i) => {
    suelo(`Cancha de pickleball ${i + 1}`, caja(o, 6.1, 13.4), 'pickleball-terracota')
    suelo(`Cocina de pickleball ${i + 1}`, caja(o, 6.1, 4.26), 'cancha-roja')
    piezas([[caja(o, 6.1, 0.05), 'red', 0.45, 0.9]])
  })
  piso('Pasto sintético de los juegos', PASTO_DE_JUEGOS, 'sintetico')
  piso('Piso de la banca', BANCA_PISO, 'concreto')
  piso('Pasto sintético de los juegos del norte', JUEGOS_NORTE_A, 'sintetico')
  piso('Pasto sintético de los juegos del norte (2)', JUEGOS_NORTE_B, 'sintetico')
  piso('Escenario', ESCENARIO, 'concreto')
  // Un anillo no puede llevar hueco: la corona de concreto va en dos mitades y la isla de pasto en medio.
  const fuera = ovalo(PLAZA_CIRCULAR, m(37), m(37), 0, 28)
  const dentro = ovalo(PLAZA_CIRCULAR, m(19), m(19), 0, 28)
  const mitad = (desde: number): Punto[] => [
    ...Array.from({ length: 15 }, (_, i) => fuera[(desde + i) % 28] as Punto),
    ...Array.from({ length: 15 }, (_, i) => dentro[(desde + 14 - i) % 28] as Punto),
  ]
  piso('Plaza circular', mitad(0), 'concreto')
  piso('Plaza circular (2)', mitad(14), 'concreto')
  piso('Isla de la plaza circular', dentro, 'cesped')

  // Los escalones del anfiteatro: cuatro medias lunas que bajan hacia el sur.
  for (let k = 0; k < 4; k++) {
    const r = 3.5 + k * 1.6
    const arco = Array.from({ length: 13 }, (_, i): Punto => {
      const g = 180 + (180 * i) / 12
      return en(ANFITEATRO, 0, r * Math.cos(rad(g)), r * Math.sin(rad(g)))
    })
    const contra = arco
      .map((p): Punto => [p[0], p[1]])
      .reverse()
      .map((p): Punto => {
        const dx = p[0] - ANFITEATRO[0]
        const dy = p[1] - ANFITEATRO[1]
        const l = Math.hypot(dx, dy) || 1
        return [p[0] - (dx / l) * 1.3, p[1] - (dy / l) * 1.3]
      })
    pieza([...arco, ...contra], 'concreto', 0, 0.15 + k * 0.15)
  }
  pieza(ESCENARIO as Punto[], 'concreto', 0, 0.55)

  // El módulo de baños e infraestructura: el mismo modelo de sanitarios de Parque Jamadí (modelo 99), mirando al norte,
  // hacia los juegos. Su planta mide 17,6 por 8,5 m, la del modelo es de 15 por 9,2.
  ocupado.push(MODULO)
  const modulo: EdificioConjunto = {
    nombre: 'Módulo de servicios',
    anillo: anillo(MODULO),
    altura: 4.6,
    tono: 'B',
    modelo: 0,
    ala: {
      frente: enParque(px([839, 595])),
      mira: [0, 1],
      largo: m(58),
      fondo: m(28),
    },
  }

  // Juegos: una torre con su resbaladilla en cada área de pasto sintético, y columpios en las dos grandes.
  piezas(torre(px([860, 538]), 2.4))
  piezas(resbaladilla(px([856, 538]), 180))
  piezas(columpio(px([845, 508]), 0))
  piezas(torre(px([667, 331]), 2.4))
  piezas(resbaladilla(px([659, 331]), 180))
  piezas(columpio(px([666, 318]), 0))
  piezas(torre(px([588, 316]), 1.8))
  piezas(resbaladilla(px([585, 316]), 180))
  // El óvalo de pasto sintético también es zona de juegos: un columpio en su extremo poniente, junto a la pérgola.
  piezas(columpio(px([735, 438]), 0))

  // La caseta, sobre la isla de pasto de la rotonda.
  piezas(caseta(PLAZA_CIRCULAR))

  // Las luminarias de las canchas: cuatro en el piso de pickleball y dos al poniente del pádel.
  const luminarias = (o: Punto, hacia: Punto): Pieza[] =>
    reflector(o, (Math.atan2(hacia[1] - o[1], hacia[0] - o[0]) * 180) / Math.PI)
  for (const dx of [-7.6, 7.6])
    for (const dy of [-5.5, 5.5]) piezas(luminarias(en(centroDelPiso, 0, dx, dy), centroDelPiso))
  for (const y of [515, 560]) piezas(luminarias(px([925, y]), px([947, y])))

  // Una reja baja y negra en tres lados del piso de pickleball; el que da a las pérgolas queda abierto.
  for (const [p, q] of pares(PISO_DE_PICKLEBALL).slice(0, 3))
    piezas([[tramo(p, q, 0.08), 'reja', 0, 1.2]])

  const lineas = suave(Object.values(ANDADORES))
  const andadores = lineas.flat()

  for (const [especie, [x, y], a, b, n] of ARBOLEDAS) {
    const sitios = Array.from({ length: n }, (_, i): Punto => {
      const r = Math.sqrt((i + 0.5) / n)
      return [x + a * r * Math.cos(i * 2.39996), y + b * r * Math.sin(i * 2.39996)]
    }).filter(
      (s) =>
        andadores.every((p) => Math.hypot(p[0] - s[0], p[1] - s[1]) > 2.8) &&
        ocupado.every((o) => !puntoEnPoligono(s[0], s[1], o)),
    )
    siembra.set(especie, [...(siembra.get(especie) ?? []), ...sitios])
  }

  return {
    edificios: [modulo],
    suelos,
    pergolas: [
      ...PERGOLAS_DEL_PADEL.map((p, i) => ({
        nombre: `Pérgola del pádel ${i + 1}`,
        anillo: anillo(p),
      })),
      { nombre: 'Pérgola de la banca', anillo: anillo(PERGOLA_DE_LA_BANCA) },
    ],
    andadores: lineas.map((linea, i) => ({
      nombre: Object.keys(ANDADORES)[i] as string,
      linea: linea.map(enParque),
    })),
    arboles: [],
    elevadas,
    // Todo el parque: la retícula no siembra, los árboles son los de `ARBOLEDAS`.
    despejado: [anillo(PARQUE)],
    plantas: [...siembra].map(([especie, sitios]) => ({ especie, sitios: sitios.map(enParque) })),
    // Solo el módulo: ahí se descartan las cajas de los datos abiertos; el resto sigue siendo parque.
    contorno: casco(anillo(MODULO).slice(0, -1), 1),
  }
}
