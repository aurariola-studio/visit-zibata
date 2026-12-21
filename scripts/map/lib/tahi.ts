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
/** De un píxel de la segunda captura (ver ANDADORES) al marco del parque. */
const foto = ([x, y]: Punto): Punto => px([x + 21.5, y + 67])
const deFoto = (p: readonly Punto[]): Punto[] => p.map(foto)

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
/** El prado de los árboles, entre el andador del óvalo, la acera de la avenida y el arco del prado (segunda captura). */
const PRADO_NORESTE = deFoto([
  [906, 236],
  [930, 236],
  [957, 242],
  [980, 248],
  [1003, 255],
  [1025, 262],
  [1048, 278],
  [1065, 296],
  [1078, 318],
  [1088, 340],
  [1090, 358],
  [1078, 355],
  [1060, 357],
  [1033, 350],
  [1010, 330],
  [990, 313],
  [970, 300],
  [940, 291],
  [924, 296],
  [918, 285],
  [912, 262],
  [906, 250],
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
  [672, 311],
  [684, 336],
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
 * Los andadores, trazados sobre la segunda captura satelital del propietario (2026-12-20, 1170 por 868 px): cada uno
 * sigue la franja clara que se ve en la imagen, a 3,3 px por metro. Esa captura es la anterior corrida 21,5 px al
 * oriente y 67 px al sur, así que sus puntos se escriben tal como se leen en ella y `foto` los pasa al marco del
 * parque. Donde la imagen no une dos trazos no se unen. Los que se encuentran comparten el vértice exacto, y todos
 * van `entero`, para que el recorte de banquetas no los tome por una acera repetida.
 */
/** Donde se cruzan el andador del norte, el camino de la entrada y el que baja en diagonal. */
const CRUCE_NORTE: Punto = [652, 219]
/** Donde el andador del óvalo baja a encontrarse con el del escenario. */
const CRUCE_ESCENARIO: Punto = [830, 320]
/** Donde el andador del noroeste sale del andador del norte. */
const CRUCE_NOROESTE: Punto = [453, 217]
/** Donde el acceso baja desde la acera hasta el andador del norte. */
const CRUCE_ACCESO: Punto = [606, 223]

const ANDADORES: Record<string, readonly Punto[]> = {
  // La banda ancha del norte, de poniente a oriente, hasta el cruce de la entrada.
  'Andador del norte': deFoto([
    [405, 207],
    [430, 211],
    CRUCE_NOROESTE,
    [487, 219],
    [520, 222],
    [560, 224],
    CRUCE_ACCESO,
    CRUCE_NORTE,
  ]),
  // La diagonal larga que baja hacia el suroriente, entre el pasto del poniente y los juegos del norte.
  'Andador del noroeste': deFoto([
    CRUCE_NOROESTE,
    [480, 233],
    [508, 251],
    [531, 265],
    [551, 279],
    [571, 294],
    [592, 311],
    [605, 331],
    [619, 350],
    [627, 361],
  ]),
  // La rampa de la acera hasta el andador del norte, por el poniente de la entrada.
  'Acceso del norte': deFoto([[606, 183], [605, 200], CRUCE_ACCESO]),
  // El camino de la entrada, que sale de la acera, rodea la isla de tierra y vuelve a ella.
  'Entrada del norte': deFoto([
    [613, 181],
    [614, 193],
    [621, 205],
    [632, 214],
    [643, 218],
    CRUCE_NORTE,
    [660, 212],
    [668, 203],
    [677, 194],
    [686, 186],
  ]),
  // Del cruce de la entrada al suroriente, hasta donde la imagen lo deja: sigue un tramo de tierra oscura sin trazo.
  'Andador diagonal': deFoto([
    CRUCE_NORTE,
    [655, 229],
    [662, 243],
    [667, 252],
    [687, 266],
    [703, 276],
    [723, 285],
    [747, 293],
    [770, 303],
    [793, 310],
    [799, 312],
  ]),
  // El óvalo de tierra del norte: arranca junto a la acera, rodea el terreno y baja al andador del escenario.
  'Andador del óvalo': deFoto([
    [852, 217],
    [873, 222],
    [889, 231],
    [899, 246],
    [903, 266],
    [900, 286],
    [890, 298],
    [873, 305],
    [853, 306],
    [838, 303],
    [826, 303],
    [825, 312],
    CRUCE_ESCENARIO,
  ]),
  // Del cruce del óvalo, hacia el oriente, hasta la losa del escenario.
  'Andador al escenario': deFoto([CRUCE_ESCENARIO, [850, 325], [870, 329], [893, 333]]),
  // El arco que rodea el prado verde del oriente por el norte y baja junto a la avenida.
  'Andador del prado': deFoto([
    [919, 300],
    [920, 290],
    [922, 280],
    [930, 268],
    [943, 262],
    [963, 258],
    [987, 258],
    [1010, 262],
    [1027, 268],
    [1043, 282],
    [1060, 298],
    [1073, 317],
    [1082, 337],
    [1087, 353],
    [1092, 366],
  ]),
  // Del borde sur del pádel, con su vuelta junto a la cancha, por el sur del prado a la plaza circular.
  'Andador a la plaza': deFoto([
    [965, 517],
    [958, 524],
    [944, 529],
    [931, 524],
    [915, 525],
    [907, 531],
    [911, 538],
    [930, 543],
    [950, 552],
    [967, 558],
    [990, 570],
    [1007, 580],
    [1020, 588],
    [1033, 597],
    [1044, 601],
  ]),
  // De la plaza circular a la acera de la avenida del oriente.
  'Andador a la avenida': deFoto([
    [1082, 602],
    [1087, 596],
    [1093, 591],
    [1101, 587],
    [1112, 586],
  ]),
  // La vuelta del sur, que sale de la plaza circular y rodea su lado inferior hasta la acera.
  'Andador del sur': deFoto([
    [1053, 700],
    [1062, 710],
    [1075, 716],
    [1090, 712],
    [1103, 702],
    [1112, 690],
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

  // Lo que no es obra, piso ni camino es pasto, también el seco entre los prados, como dice el propietario.
  suelo('Terreno del parque', PARQUE, 'cesped')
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
      entero: true,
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
