/**
 * Xënica (data/geographic/conjuntos.json, `tipo: "xenica"`): plaza comercial en obra, un edificio continuo en arco de dos
 * niveles que hoy es solo estructura, con las vigas pintadas de rojo vino. El marco (a, b) es el plano (a al este, b al norte)
 * con el origen en lng -100.3395, lat 20.68, el mismo en que se midieron los contornos que dibujó el propietario sobre una foto
 * aérea (2026-12-11): el edificio, el terreno de obra y una pieza suelta al sureste, la isla.
 *
 * El edificio es un arco: brazo poniente recto, curva al centro y brazo oriente recto. Un rectángulo no dobla, así que se arma
 * con bahías de un mismo modelo puestas a lo largo del borde interior (el que da al patio), que el propietario dibujó con sus
 * curvas, suavizado y remuestreado cada 3,2 m. Cada bahía crece hacia afuera hasta el borde exterior de su contorno. En una curva
 * las bahías vecinas se tocan por el frente y se abren hacia afuera, así que nunca se encaraman unas sobre otras (en el borde
 * exterior queda una cuña de un par de metros, no vigas cruzadas). La isla se toma como otro bloque de dos niveles (no está confirmado).
 *
 * El lado norte del terreno es el lado sur del de Carvani, vértice por vértice, para que no queden hueco ni traslape entre
 * ambos: lo que queda entre los dos terrenos es zona de obra. Funciones puras: sin azar.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { bahiasEnCurva, remuestrea, suaviza } from './bahias.ts'
import type { Punto } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { bocaDirigida, type Conjunto, type EdificioConjunto } from './conjuntos.ts'

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]

const ALTURA = 2 * PISO
/** Frente de una bahía sobre el borde interior. Angosto: la cuña que una curva abre en el borde exterior crece con el ancho de la bahía. */
const PASO = 3.2

/** Borde interior del edificio (el del patio), de la punta poniente a la oriente, con las curvas que dibujó el propietario. */
const INTERIOR: readonly Punto[] = [
  [-0.6, 82.5],
  [33.1, 116.4],
  [38.4, 118.8],
  [47.6, 120.8],
  [58.8, 119.7],
  [68.86, 115.43],
  [76.42, 108.85],
  [78.89, 105.63],
  [89.05, 63.82],
]
/** Contorno completo del edificio, para saber hasta dónde crece cada bahía hacia afuera. */
const CONTORNO: readonly Punto[] = [
  [36.05, 143.28],
  [102.62, 127.17],
  [104.21, 125.42],
  [118.96, 74.79],
  [118.06, 71.01],
  [91.63, 62.74],
  [89.05, 63.82],
  [78.89, 105.63],
  [76.42, 108.85],
  [68.86, 115.43],
  [58.8, 119.7],
  [47.6, 120.8],
  [38.4, 118.8],
  [33.1, 116.4],
  [-0.6, 82.5],
  [-3.5, 81.7],
  [-14.6, 93.2],
  [-12.5, 98.6],
]

/** Distancia desde `o` en la dirección `d` hasta donde sale del contorno del edificio (el cruce más lejano: el borde exterior). */
const hastaElContorno = (o: Punto, d: Punto): number => {
  let mejor = 0
  for (const [i, a] of CONTORNO.entries()) {
    const b = CONTORNO[(i + 1) % CONTORNO.length] as Punto
    const ex = b[0] - a[0]
    const ey = b[1] - a[1]
    const den = d[0] * ey - d[1] * ex
    if (Math.abs(den) < 1e-9) continue
    const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den
    const s = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den
    if (t > 0 && s >= 0 && s <= 1) mejor = Math.max(mejor, t)
  }
  return mejor
}

/** La isla: la pieza suelta al sureste, de unos 17 x 14 m. */
const ISLA = { a0: 105.4, a1: 122, b0: 49.2, b1: 63.1 }

/**
 * El terreno llega a todo lo que lo rodea: arriba, los vértices del de Carvani (compartidos, sin hueco ni traslape); a la izquierda,
 * el borde oriente de Centro Zibatá y del Colegio NWL (seis metros adentro: Xënica va antes en `conjuntos.json` y sus jardines y pavimentos quedan encima); abajo, la avenida (tres metros pasada su eje, bajo la calzada) y el arco norte de la rotonda (sobre su eje, bajo la calzada), y a la derecha,
 * la otra avenida. Ninguna de esas calles se dibuja encima: `obra` va por debajo de las vías.
 */
const TERRENO: readonly Punto[] = [
  [33.8, 198.8],
  [109.9, 178],
  [112, 143.2],
  [120.3, 85.7],
  [132.2, 26.6],
  [139, 2],
  [139.8, -6.9],
  [130.1, -3.5],
  [119.9, -2.1],
  [110.6, -5.2],
  [24, 40.5],
  [-16.9, 56.5],
  [-38.8, 65.4],
  [-0.2, 144.8],
  [9.8, 163.3],
]

/**
 * Baldío a lo largo de la avenida de la derecha, de la rotonda a donde acaba el terreno de Carvani: la tierra seca llega hasta la
 * calle. Por fuera sigue el eje de la avenida a tres metros (bajo la calzada); por dentro es el borde de la obra hasta el vértice
 * de Carvani y, de ahí al norte, el lado oriente del terreno de Carvani (vértices compartidos).
 */
const BALDIO: readonly Punto[] = [
  [155.1, -16.8],
  [151.1, 0.2],
  [144, 29.2],
  [132.1, 87.8],
  [123.9, 144.2],
  [121.7, 205],
  [125, 245.4],
  [134.9, 300.6],
  [161.6, 365.8],
  [143.8, 365.8],
  [112.3, 250.9],
  [109.9, 178],
  [112, 143.2],
  [120.3, 85.7],
  [132.2, 26.6],
  [139, 2],
  [139.8, -6.9],
]

/** Obra: el modelo 1 es la grúa torre y el 2 el contenedor (los mismos de Carvani). Todo va en el patio de adentro, sin girar. */
const OBRA: readonly Pieza[] = [
  ['Grúa torre', [24, 80, 74, 83], 'sur', 1, 1, 44.4],
  ...[30, 37.5, 45, 52.5, 60].map(
    (a): Pieza => ['Contenedor de obra', [a, 86, a + 6.1, 88.44], 'sur', 1, 2, 2.6],
  ),
  ...[30, 37.5, 45, 52.5].map(
    (a): Pieza => ['Contenedor de obra', [a, 90, a + 6.1, 92.44], 'sur', 1, 2, 2.6],
  ),
]
const PATIO_DE_OBRA: readonly Suelo[] = [['Patio de materiales', [28, 56, 74, 76], 'concreto']]

/**
 * El edificio y la isla se giran nueve grados en el sentido del reloj, sobre la punta poniente, y se acercan a la avenida ocho metros y
 * medio: así la pieza más baja queda a 22 m del eje de la avenida, como la punta del estacionamiento de Centro Zibatá, sin que la punta
 * poniente (que ya estaba más cerca) pise la calle. Moverlo sin girarlo la dejaba a 4 m.
 */
const GIRO = (9 * Math.PI) / 180
const PIVOTE: Punto = [-1.6, 80.1]
const ACERCAMIENTO: Punto = [-3.7, -7.7]

/** Gira un vector `ang` radianes en el sentido del reloj. */
const gira = ([x, y]: Punto, ang: number): Punto => [
  x * Math.cos(ang) + y * Math.sin(ang),
  -x * Math.sin(ang) + y * Math.cos(ang),
]

export function disponerXenica(eje: Eje, calles: Calles = []): Conjunto {
  const largoEje = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largoEje, (eje[1][1] - eje[0][1]) / largoEje]
  const v: Punto = [-u[1], u[0]]
  const aMundo = ([a, b]: Punto): Punto => [
    eje[0][0] + a * u[0] + b * v[0],
    eje[0][1] + a * u[1] + b * v[1],
  ]
  const vectorMundo = (m: Punto): Punto => [m[0] * u[0] + m[1] * v[0], m[0] * u[1] + m[1] * v[1]]
  const edificios: EdificioConjunto[] = []

  /** Una pieza rectangular: `origen` es el centro de su frente, `mira` hacia afuera, y el cuerpo crece al lado contrario. */
  const pieza = (
    nombre: string,
    origenPlano: Punto,
    miraPlano: Punto,
    largo: number,
    fondo: number,
  ): EdificioConjunto => {
    const mira = gira(miraPlano, GIRO)
    const girado = gira([origenPlano[0] - PIVOTE[0], origenPlano[1] - PIVOTE[1]], GIRO)
    const origen: Punto = [
      PIVOTE[0] + girado[0] + ACERCAMIENTO[0],
      PIVOTE[1] + girado[1] + ACERCAMIENTO[1],
    ]
    const t: Punto = [-mira[1], mira[0]]
    const esquina = (s: number, p: number): Punto => [
      origen[0] + t[0] * s - mira[0] * p,
      origen[1] + t[1] * s - mira[1] * p,
    ]
    const anillo = [
      esquina(-largo / 2, 0),
      esquina(largo / 2, 0),
      esquina(largo / 2, fondo),
      esquina(-largo / 2, fondo),
    ].map(aMundo)
    anillo.push(anillo[0] as Punto)
    return {
      nombre,
      anillo,
      altura: ALTURA,
      tono: 'B',
      modelo: 0,
      ala: { frente: aMundo(origen), mira: vectorMundo(mira), largo, fondo },
    }
  }

  const borde = suaviza(remuestrea(INTERIOR, PASO), 8)
  const bahias = bahiasEnCurva(borde, (muestras, hacia) =>
    Math.min(40, Math.max(8, Math.min(...muestras.map((o) => hastaElContorno(o, hacia))) - 0.3)),
  )
  for (const [k, b] of bahias.entries())
    edificios.push(pieza(`Bahía ${k + 1}`, b.centro, b.mira, b.largo, b.fondo))

  edificios.push(
    pieza(
      'Isla',
      [(ISLA.a0 + ISLA.a1) / 2, ISLA.b0],
      [0, -1],
      ISLA.a1 - ISLA.a0,
      ISLA.b1 - ISLA.b0,
    ),
  )

  const suelos: readonly Suelo[] = [
    ['Terreno de obra', TERRENO, 'obra'],
    ['Baldío junto a la avenida', BALDIO, 'tierra'],
    ...PATIO_DE_OBRA,
    // La puerta de obra: una pata con la boca abierta hacia la avenida de abajo, como las demás.
    [
      'Entrada de obra',
      bocaDirigida(eje, calles, {
        desde: [52, 57],
        dir: [-0.44, -0.9],
        ancho: 8,
        sinCalle: 30,
        ensanche: 2.2,
        libre: 0.8,
      }),
      'concreto',
    ],
  ]
  const c = disponer(eje, calles, OBRA, suelos, [])
  const terreno = c.suelos[0]?.anillo.slice(0, -1)
  return {
    ...c,
    edificios: [...c.edificios, ...edificios],
    ...(terreno ? { contorno: terreno } : {}),
  }
}
