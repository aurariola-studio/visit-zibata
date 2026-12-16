/**
 * Centro Zibatá y el Colegio NWL (data/geographic/conjuntos.json, `tipo: "centro"` y `"nwl"`). Comparten un marco
 * (a, b) en metros: `a` corre por el fondo de la plaza hacia el oriente y `b` sale de la avenida hacia el colegio,
 * desde la esquina interior de la huella abierta de la plaza (`eje`).
 *
 * La plaza es esa huella (el ala poniente y el edificio del fondo) más el local suelto del oriente, con dos plantas y
 * el estacionamiento al frente, que sustituye al circuito de servicio de OpenStreetMap. Del colegio no hay huella
 * abierta: el edificio va centrado en su punto, con la fachada principal al lado contrario de la plaza, y el patio y
 * las canchas salen de las fotos del propietario. Es una disposición plausible, no un levantamiento.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'
import { seMontanPoligonos } from './zuri.ts'

const LIBRE_EDIFICIO = 1.5
const LIBRE_ESTACIONAMIENTO = 1.9
const ALTURA = 2 * PISO + 3

/** [a0, b0, a1, b1] */
type Caja = readonly [number, number, number, number]
type Lado = 'sur' | 'norte' | 'oriente' | 'poniente'
/** [nombre, planta, hacia dónde mira, en cuántas piezas se parte a lo largo de su frente, modelo, alto] */
export type Pieza = readonly [string, Caja, Lado, number, number, number]

/**
 * Modelos de la plaza: 0 la bahía, 1 la esquina de la terraza, 2 la torre y 3 la bahía sin la franja blanca.
 * Es la huella abierta enderezada: un solo edificio en L con la pared de atrás recta, como se ve en las fotos de dron.
 */
const PLAZA: readonly Pieza[] = [
  ['Fondo', [0, 0, 73.3, 13.1], 'sur', 10, 0, ALTURA],
  // Sube hasta donde acaba la franja del fondo, para que las dos se junten en L.
  ['Ala poniente', [-16.1, -20.9, 0, 4.4], 'oriente', 4, 0, ALTURA],
  ['Esquina de atrás', [-16.1, 4.4, 0, 13.1], 'poniente', 1, 3, ALTURA],
  ['Esquina de la terraza', [-16.1, -28.9, 0, -20.9], 'sur', 1, 1, ALTURA + 1.2],
  ['Local oriente', [68, -9.3, 73.3, -0.1], 'poniente', 1, 3, ALTURA],
  ['Torre', [25.4, -1.3, 27.4, -0.1], 'sur', 1, 2, 3.5 * PISO],
]
/** El punto del colegio va en su centro. */
const COLEGIO: readonly Pieza[] = [
  ['Colegio', [-14.8, 37.8, 49.2, 57.8], 'norte', 1, 0, 4 * PISO + 2],
]

/** Del estacionamiento de forma libre, en (a, b): el giro de las hileras (grados sobre `a`), los accesos y lo que esquivan. */
export interface OpcionesDeSuelo {
  rumbo?: number
  accesos?: readonly Punto[]
  huecos?: readonly (readonly Punto[])[]
  /** La garganta de un estacionamiento llega hasta el eje de la avenida: la calzada la cubre y no queda hueco entre ambos. */
  alCalzada?: boolean
}
/** [nombre, caja o polígono, superficie, opciones] */
export type Suelo = readonly [
  string,
  Caja | readonly Punto[],
  Conjunto['suelos'][number]['superficie'],
  OpcionesDeSuelo?,
]
const esCaja = (c: Caja | readonly Punto[]): c is Caja => typeof c[0] === 'number'
/** Todo lo que no es edificio ni cajón es pavimento: va primero y lo demás se pinta encima. */
const SUELOS_PLAZA: readonly Suelo[] = [
  // La franja de jardín entre la avenida y el estacionamiento, con sus árboles.
  ['Jardín del frente', [-17, -44, 82, -35], 'cesped'],
  ['Pavimento del frente', [-17, -35, 84, 1], 'asfalto'],
  // Por donde entraba el circuito de OpenStreetMap, hasta la avenida.
  ['Entrada desde la avenida', [6, -52, 14, -35], 'asfalto'],
  ['Pavimento de atrás', [-17, 1, 84, 37.3], 'asfalto'],
  // La única calle lateral: baja hasta la orilla de la avenida, donde se abre en una boca con chaflán.
  [
    'Calle lateral',
    [
      [81, -50],
      [93, -50],
      [90.5, -47.5],
      [90.5, 37.3],
      [83.5, 37.3],
      [83.5, -47.5],
    ],
    'asfalto',
  ],
  ['Banqueta del fondo', [0, -3.6, 65, 0], 'concreto'],
  ['Banqueta del ala', [0, -28.9, 3.6, -3.6], 'concreto'],
  ['Banqueta de la esquina', [-17, -34, 3.6, -28.9], 'concreto'],
  ['Estacionamiento junto a los locales', [8, -9, 63, -3.8], 'estacionamiento'],
  ['Estacionamiento central norte', [15, -19, 61, -14], 'estacionamiento'],
  ['Estacionamiento central sur', [15, -24, 61, -19], 'estacionamiento'],
  ['Estacionamiento de la orilla', [20, -34, 72, -29], 'estacionamiento'],
  ['Estacionamiento oriente', [74.5, -30, 80, -1], 'estacionamiento'],
  // Entre la plaza y el colegio, dos hileras con un pasillo ancho en medio, que sale a la calle lateral.
  ['Estacionamiento pegado a la plaza', [-14, 14, 72, 19.2], 'estacionamiento'],
  ['Estacionamiento junto al colegio', [-14, 31.8, 72, 37], 'estacionamiento'],
]
/**
 * Según el propietario: el terreno cubre todo el ancho del pavimento de atrás de la plaza. Al oriente, los juegos
 * junto al estacionamiento y detrás la cancha de fútbol, a lo hondo; atrás del edificio el patio y, al poniente, el
 * jardín.
 */
const SUELOS_COLEGIO: readonly Suelo[] = [
  ['Banqueta de la entrada', [-14.8, 37.3, 49.2, 37.8], 'concreto'],
  ['Orilla poniente', [-17, 37.3, -14.8, 57.8], 'cesped'],
  ['Jardín', [-17, 57.8, 10, 101], 'cesped'],
  ['Patio', [10, 57.8, 58, 94], 'concreto'],
  ['Paso del patio', [49.2, 37.3, 58, 57.8], 'concreto'],
  // Bajo el techado naranja del modelo del colegio.
  ['Cancha de básquet', [17.5, 61, 47.5, 79], 'basquetbol-azul'],
  ['Jardín del fondo', [10, 94, 58, 101], 'cesped'],
  ['Juegos', [58, 37.3, 90.5, 59], 'cesped'],
  // La orilla va en cuatro tiras: una sola losa debajo taparía el pasto, porque el pavimento se repinta encima de las canchas.
  ['Orilla poniente de la cancha', [58, 59, 63, 101], 'concreto'],
  ['Orilla oriente de la cancha', [87, 59, 90.5, 101], 'concreto'],
  ['Orilla sur de la cancha', [63, 59, 87, 61.5], 'concreto'],
  ['Orilla norte de la cancha', [63, 98.5, 87, 101], 'concreto'],
  ['Cancha de fútbol', [63, 61.5, 87, 98.5], 'futbol'],
]
/** Las velarias de los juegos. */
const SOMBRAS_COLEGIO: readonly Caja[] = [
  [64, 41, 73, 46.5],
  [64, 48.5, 73, 54],
]
// Dos hileras alternadas, sin tapar la entrada: más cerca de la avenida o del pavimento se descartan.
const ARBOLES_PLAZA: readonly Punto[] = Array.from({ length: 39 }, (_, k): Punto => {
  const a = -15 + k * 2.5
  return [a, k % 2 ? -41 : -38.8]
}).filter(([a]) => a < 2 || a > 18)
const ARBOLES_COLEGIO: readonly Punto[] = [
  // El jardín del poniente y el del fondo.
  ...[64, 72, 80, 88].flatMap((b): Punto[] => [
    [-12, b],
    [-4, b + 4],
    [4, b],
  ]),
  ...[-9, 0, 16, 24, 32, 40, 48].map((a): Punto => [a, 97.8]),
  // Junto a los juegos.
  [84, 42],
  [84, 50],
  [78, 54],
]

export function disponer(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[],
  piezas: readonly Pieza[],
  pisos: readonly Suelo[],
  arboles: readonly Punto[],
  sombras: readonly Caja[] = [],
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
  const rect = ([a0, b0, a1, b1]: Caja): Punto[] =>
    anillo([
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ])

  const edificios = piezas.flatMap(([nombre, [a0, b0, a1, b1], lado, n, modelo, altura]) => {
    const aLoLargoDeA = lado === 'sur' || lado === 'norte'
    const largo = (aLoLargoDeA ? a1 - a0 : b1 - b0) / n
    const mira: Punto =
      lado === 'norte'
        ? norte
        : lado === 'sur'
          ? [-norte[0], -norte[1]]
          : lado === 'oriente'
            ? u
            : [-u[0], -u[1]]
    return Array.from({ length: n }, (_, k): EdificioConjunto => {
      const caja: Caja = aLoLargoDeA
        ? [a0 + k * largo, b0, a0 + (k + 1) * largo, b1]
        : [a0, b0 + k * largo, a1, b0 + (k + 1) * largo]
      const centro = [(caja[0] + caja[2]) / 2, (caja[1] + caja[3]) / 2] as const
      const frente = aLoLargoDeA
        ? aMundo(centro[0], lado === 'sur' ? b0 : b1)
        : aMundo(lado === 'poniente' ? a0 : a1, centro[1])
      return {
        nombre: n > 1 ? `${nombre}, bahía ${k + 1}` : nombre,
        anillo: rect(caja),
        altura,
        tono: 'B',
        modelo,
        ala: { frente, mira, largo, fondo: aLoLargoDeA ? b1 - b0 : a1 - a0 },
      }
    })
  })
  const giro = (Math.atan2(u[1], u[0]) * 180) / Math.PI
  const suelos: Conjunto['suelos'] = pisos.map(([nombre, forma, superficie, o]) => ({
    nombre,
    anillo: esCaja(forma) ? rect(forma) : anillo(forma),
    superficie,
    ...(o?.rumbo === undefined
      ? {}
      : { rumbo: Math.round(((((giro + o.rumbo) % 180) + 180) % 180) * 10) / 10, rumboFijo: true }),
    ...(o?.accesos ? { accesos: o.accesos.map(([a, b]) => aMundo(a, b)) } : {}),
    ...(o?.huecos ? { huecos: o.huecos.map((h) => anillo(h)) } : {}),
  }))

  const calleMasCerca = (p: Punto): number =>
    calles.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...calles.map((c) => distancia(p, c)))
  for (const e of edificios)
    if (muestras(e.anillo).some((q) => calleMasCerca(q) < LIBRE_EDIFICIO))
      throw new Error(`centro: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  const alCalzada = new Set(pisos.filter((p) => p[3]?.alCalzada).map((p) => p[0]))
  for (const s of suelos.filter((s) => s.superficie === 'estacionamiento')) {
    if (
      !alCalzada.has(s.nombre) &&
      (muestras(s.anillo).some((q) => calleMasCerca(q) < LIBRE_ESTACIONAMIENTO) ||
        calles.some((c) => muestras(c).some((q) => puntoEnPoligono(q[0], q[1], s.anillo))))
    )
      throw new Error(`centro: una calle pisa "${s.nombre}"`)
    for (const e of edificios)
      if (seMontanPoligonos(s.anillo, e.anillo))
        throw new Error(`centro: "${s.nombre}" se monta sobre "${e.nombre}"`)
  }

  return {
    edificios,
    suelos,
    pergolas: sombras.map((c, i) => ({ nombre: `Velaria ${i + 1}`, anillo: rect(c), lona: true })),
    andadores: [],
    arboles: arboles.map(([a, b]) => aMundo(a, b)),
    contorno: casco(
      [...edificios, ...suelos].flatMap((p) => p.anillo.slice(0, -1)),
      1,
    ),
  }
}

export const disponerCentro = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => disponer(eje, calles, PLAZA, SUELOS_PLAZA, ARBOLES_PLAZA)

export const disponerNwl = (
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto => disponer(eje, calles, COLEGIO, SUELOS_COLEGIO, ARBOLES_COLEGIO, SOMBRAS_COLEGIO)
