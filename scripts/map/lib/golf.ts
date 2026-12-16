/**
 * Entrada del campo de golf y restaurante DiezyNueve (data/geographic/conjuntos.json, `tipo: "golf"`). Es una entrada
 * peatonal: no hay calle hasta la puerta, solo el estacionamiento de abajo, un andador y el círculo de adoquín donde
 * quedan los carritos.
 *
 * El marco es el mismo plano plano que usa Xënica (origen lng -100,3395, lat 20,68; x al este, y al norte). Los edificios
 * caben en la huella de la ficha `campo-de-golf` de plazas.json (40 x 26 m, eje largo hacia el sureste): al frente, hacia
 * el círculo, el ala blanca de la entrada; atrás, hacia el campo, el salón del restaurante bajo tejado a cuatro aguas.
 * Las medidas y los acabados salen de las fotos de la entrada. El estacionamiento sigue el circuito de servicio de
 * OpenStreetMap (896963148 a 896963150), ensanchado con lo que marcó el propietario sobre su plano (medidas aproximadas). De la avenida
 * llega un andador pavimentado al círculo; de ahí sale otro, ancho, por la orilla del campo, que rodea el
 * estacionamiento por el oriente hasta el almacén; entre el andador y los cajones corre una franja de pasto con
 * árboles, y otra rodea el almacén.
 *
 * Falta el cuarto de piedra con su escalera al noroeste. Funciones puras: sin azar.
 */
import * as turf from '@turf/turf'
import type { Punto } from './casas.ts'
import { disponer, type Suelo } from './centro.ts'
import { type Conjunto, casco, type EdificioConjunto } from './conjuntos.ts'

type Eje = readonly [Punto, Punto]
type Calles = readonly (readonly Punto[])[]

/** Esquina suroeste de la huella de la ficha y esquina sureste, en el plano: de ahí salen los ejes del edificio. */
const SUROESTE: Punto = [149.2, 299.7]
const SURESTE: Punto = [185.5, 282.8]
/** Huella completa de la ficha (noroeste, noreste, sureste, suroeste). */
const HUELLA: readonly Punto[] = [[160.3, 323.1], [196.5, 306.1], SURESTE, SUROESTE]

const largoDeEje = Math.hypot(SURESTE[0] - SUROESTE[0], SURESTE[1] - SUROESTE[1])
/** u corre por el frente (hacia el sureste) y v hacia el campo, al noreste. */
const U: Punto = [(SURESTE[0] - SUROESTE[0]) / largoDeEje, (SURESTE[1] - SUROESTE[1]) / largoDeEje]
const V: Punto = [-U[1], U[0]]
const aPlano = (a: number, b: number): Punto => [
  SUROESTE[0] + a * U[0] + b * V[0],
  SUROESTE[1] + a * U[1] + b * V[1],
]

/** Modelos de la zona: 0 el salón y 1 el ala de la entrada. Medidas de `casasModelos.ts`. */
const SALON = { modelo: 0, ancho: 26, fondo: 12, altura: 6.3, a0: 11.5, b0: 12.5 }
const CLUB = { modelo: 1, ancho: 18, fondo: 10.5, altura: 4.4, a0: 1, b0: 2 }

const edificio = (
  nombre: string,
  { modelo, ancho, fondo, altura, a0, b0 }: typeof SALON,
  origen: Punto,
): EdificioConjunto => {
  /** Del plano a metros locales: el eje del conjunto es el del plano, sin giro. */
  const mundo = ([x, y]: Punto): Punto => [origen[0] + x, origen[1] + y]
  // El frente mira al círculo, al suroeste (-v); el cuerpo crece hacia el campo.
  const frente = mundo(aPlano(a0 + ancho / 2, b0))
  const mira: Punto = [-V[0], -V[1]]
  const esquinas: Punto[] = [
    [a0, b0],
    [a0 + ancho, b0],
    [a0 + ancho, b0 + fondo],
    [a0, b0 + fondo],
  ].map(([a, b]) => mundo(aPlano(a as number, b as number)))
  return {
    nombre,
    anillo: [...esquinas, esquinas[0] as Punto],
    altura,
    tono: 'B',
    modelo,
    ala: { frente, mira, largo: ancho, fondo },
  }
}

/** Orilla del estacionamiento (puntos de control; se redondea), algo más grande que el circuito de OpenStreetMap y a 5 m de la avenida. */
const ESTACIONAMIENTO_BASE: readonly Punto[] = [
  [130.5, 210],
  [146.5, 212.5],
  [153.5, 209.5],
  [161.5, 206],
  [177, 202.5],
  [187, 205],
  [191, 210],
  [194.5, 220],
  [193, 237.5],
  [187.5, 245],
  [181.5, 251.5],
  [172, 256.5],
  [163.5, 260.5],
  [153.5, 266],
  [147, 272.5],
  [144, 277],
  [141, 274],
  [139, 269],
  [136.5, 258],
  [133, 243],
]

const CENTRO_CIRCULO = aPlano(10, -6.5)
const RADIO_CIRCULO = 5.5
const circulo = (centro: Punto, r: number): Punto[] => {
  const p = Array.from({ length: 20 }, (_, i): Punto => {
    const t = (i / 20) * 2 * Math.PI
    return [centro[0] + r * Math.cos(t), centro[1] + r * Math.sin(t)]
  })
  return [...p, p[0] as Punto]
}

/** Redondea una línea (o un anillo, con `cerrado`) cortando cada esquina, `n` veces (Chaikin). */
const suaviza = (linea: readonly Punto[], n: number, cerrado = false): Punto[] => {
  let q = [...linea]
  for (let k = 0; k < n; k++) {
    const r: Punto[] = []
    const tramos = cerrado ? q.length : q.length - 1
    for (let i = 0; i < tramos; i++) {
      const [a, b] = [q[i] as Punto, q[(i + 1) % q.length] as Punto]
      r.push(
        [0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]],
        [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]],
      )
    }
    q = cerrado ? r : [q[0] as Punto, ...r, q[q.length - 1] as Punto]
  }
  return cerrado ? [...q, q[0] as Punto] : q
}

/** La línea corrida de lado `d` metros (positivo a la izquierda de su sentido). */
const desplazada = (linea: readonly Punto[], d: number): Punto[] =>
  linea.map((p, i): Punto => {
    const a = linea[Math.max(i - 1, 0)] as Punto
    const b = linea[Math.min(i + 1, linea.length - 1)] as Punto
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d]
  })
/** Puntos a lo largo de una línea cada `paso` metros. */
const hilera = (linea: readonly Punto[], paso: number): Punto[] => {
  const salida: Punto[] = []
  let falta = 0
  for (let i = 1; i < linea.length; i++) {
    const [a, b] = [linea[i - 1] as Punto, linea[i] as Punto]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let t = falta; t < l; t += paso)
      salida.push([a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l])
    falta = (((falta - l) % paso) + paso) % paso
  }
  return salida
}

/** El almacén de los carritos: la huella abierta de Overture (b7be4c3a), de 20 x 11 m, de frente al estacionamiento (noroeste, noreste, sureste, suroeste). */
const ALMACEN: readonly Punto[] = [
  [181.2, 193.2],
  [200.9, 197.1],
  [203.1, 186.2],
  [183.4, 182.3],
]

/** Orilla del campo, del círculo al almacén (de noroeste a sureste): de ahí sale el trazo del paseo. */
const ORILLA_DEL_CAMPO: readonly Punto[] = [
  [141.5, 304.5],
  [151.5, 298.5],
  [160.5, 290.5],
  [161.5, 282],
  [172.5, 273.5],
  [192.5, 265],
  [205, 252],
  [207, 241.5],
  [205.5, 220.5],
  [203, 206],
]
/** Eje del paseo: nace en la avenida, cruza el círculo, rodea el estacionamiento por el campo y termina en el frente del almacén. */
const EJE_DEL_PASEO: readonly Punto[] = suaviza(
  [CENTRO_CIRCULO, ...desplazada(ORILLA_DEL_CAMPO.slice(3), -3.1), [197, 202.5], [190, 200.5]],
  3,
)
/** Pasto que une todo: del estacionamiento al paseo, al norte hacia el círculo y rodeando el almacén. */
const JARDIN: readonly Punto[] = suaviza(
  [
    [158.8, 285],
    ...desplazada(ORILLA_DEL_CAMPO.slice(3), -3.1),
    [206, 200],
    [210, 186],
    [205, 173],
    [191, 168],
    [176, 170],
    [168, 182],
    [162, 196],
    [148, 200],
    [135, 203],
    [130, 220],
    [131, 245],
    [135, 262],
    [140, 280],
    [143, 293],
  ],
  1,
  true,
)

const ORILLA_LIBRE = suaviza(ESTACIONAMIENTO_BASE, 1, true)
/** El enlace baja del círculo al estacionamiento. Se traza 5 m hacia dentro para abrirle boca entre los cajones. */
const ENLACE = suaviza(
  [
    [163.2, 256],
    [163.3, 262],
    [163.5, 270],
    [159.8, 285],
  ],
  3,
)
/** El andador de la avenida: la punta queda bajo la calzada. */
const ENTRADA = suaviza(
  [
    [139.7, 295.3],
    [142, 295],
    [146.5, 293],
    [153, 290],
  ],
  3,
)

/** Turf mide en grados: el plano se lleva junto al ecuador, donde un metro vale lo mismo en los dos ejes. */
const METROS_POR_GRADO = 111_195
const grados = ([x, y]: Punto): [number, number] => [x / METROS_POR_GRADO, y / METROS_POR_GRADO]
const poligono = (anillo: readonly Punto[]) => turf.polygon([anillo.map(grados)])
type Area = ReturnType<typeof turf.union>
const anillosDe = (area: Area): Punto[][] => {
  if (!area) throw new Error('golf: no se pudo unir el pavimento')
  const g = area.geometry
  const partes = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  return partes.map((a) =>
    (a[0] ?? []).map(
      ([x, y]): Punto => [(x as number) * METROS_POR_GRADO, (y as number) * METROS_POR_GRADO],
    ),
  )
}
const engorda = (area: Area, metros: number): Area =>
  turf.buffer(area as NonNullable<Area>, metros, { units: 'meters', steps: 6 }) as Area

/** Lo que el trazo del enlace ocupa dentro del estacionamiento: ahí no se pintan cajones. */
const BOCA_DEL_ENLACE: Punto[] = anillosDe(
  turf.intersect(
    turf.featureCollection([
      engorda(turf.lineString(ENLACE.map(grados)) as unknown as Area, 1.6) as NonNullable<Area>,
      poligono(ORILLA_LIBRE),
    ]),
  ),
)[0] as Punto[]

/**
 * Todo lo pavimentado es un solo contorno liso: cada camino es su eje engordado (curvas y uniones redondas, sin
 * tramos encimados), se juntan con el círculo y el patio, los rincones entre ellos se rellenan en curva (engordar 4 m
 * y adelgazar otro tanto) y las esquinas salientes se matan (al revés, 1 m). Lo que entre al estacionamiento se corta.
 */
const PAVIMENTO: Punto[][] = (() => {
  const camino = (eje: readonly Punto[], ancho: number): Area =>
    engorda(turf.lineString(eje.map(grados)) as unknown as Area, ancho / 2)
  const unido = turf.union(
    turf.featureCollection([
      poligono(circulo(CENTRO_CIRCULO, RADIO_CIRCULO)),
      poligono([
        aPlano(-1, -1.5),
        aPlano(23, -1.5),
        aPlano(23, 2.2),
        aPlano(-1, 2.2),
        aPlano(-1, -1.5),
      ]),
      camino(ENTRADA, 4),
      camino(EJE_DEL_PASEO, 6),
      camino(ENLACE, 3.2),
    ] as NonNullable<Area>[]),
  )
  const liso = engorda(engorda(engorda(engorda(unido, 4), -4), -1), 1)
  const cortado = turf.difference(
    turf.featureCollection([liso as NonNullable<Area>, poligono(ORILLA_LIBRE)]),
  )
  return anillosDe(
    turf.simplify(cortado as NonNullable<Area>, {
      tolerance: 0.12 / METROS_POR_GRADO,
      highQuality: true,
    }) as Area,
  )
})()

const SUELOS: readonly Suelo[] = [
  // Grava con cactáceas alrededor de los edificios, como en las fotos de la entrada.
  [
    'Grava de la casa club',
    [aPlano(-2, -2), aPlano(42, -2), aPlano(42, 28), aPlano(-2, 28), aPlano(-2, -2)],
    'tierra',
  ],
  ['Jardín del estacionamiento', JARDIN, 'cesped'],
  [
    'Estacionamiento del campo de golf',
    ORILLA_LIBRE,
    'estacionamiento',
    { rumbo: 149, accesos: [[133, 243]], huecos: [BOCA_DEL_ENLACE.slice(0, -1)] },
  ],
  ...PAVIMENTO.map((anillo, i): Suelo => [`Paseo peatonal ${i + 1}`, anillo, 'concreto']),
]

/** Árboles de los jardines: una hilera junto al paseo, otra rodeando el almacén y unos pocos al poniente. */
const ARBOLES: readonly Punto[] = [
  ...hilera(desplazada(ORILLA_DEL_CAMPO, -8.5), 7.5),
  ...hilera(
    [
      [173, 196],
      [174, 177],
      [186, 174],
      [207, 176],
      [209, 188],
      [209, 203],
    ],
    7,
  ),
  ...hilera(
    [
      [135, 207],
      [146, 208],
      [160, 202],
    ],
    8,
  ),
  [139, 268],
  [147, 281],
  [152, 275],
]

const almacen = (origen: Punto): EdificioConjunto => {
  const mundo = ([x, y]: Punto): Punto => [origen[0] + x, origen[1] + y]
  const [noroeste, noreste, , suroeste] = ALMACEN as readonly [Punto, Punto, Punto, Punto]
  const largo = Math.hypot(noreste[0] - noroeste[0], noreste[1] - noroeste[1])
  const fondo = Math.hypot(suroeste[0] - noroeste[0], suroeste[1] - noroeste[1])
  const a: Punto = [(noreste[0] - noroeste[0]) / largo, (noreste[1] - noroeste[1]) / largo]
  // El frente es el lado norte y mira al norte, hacia el estacionamiento; el cuerpo crece hacia el sur.
  const mira: Punto = [-a[1], a[0]]
  const frente = mundo([(noroeste[0] + noreste[0]) / 2, (noroeste[1] + noreste[1]) / 2])
  return {
    nombre: 'Almacén de carritos',
    anillo: [...ALMACEN, noroeste].map(mundo),
    altura: 6.9,
    tono: 'B',
    modelo: 2,
    ala: { frente, mira, largo, fondo },
  }
}

export function disponerGolf(eje: Eje, calles: Calles = []): Conjunto {
  const c = disponer(eje, calles, [], SUELOS, ARBOLES)
  return {
    ...c,
    edificios: [
      ...c.edificios,
      edificio('Salón del restaurante', SALON, eje[0]),
      edificio('Casa club', CLUB, eje[0]),
      almacen(eje[0]),
    ],
    // Todo el terreno que se dibuja, andadores y jardines incluidos: los árboles solo caen dentro del contorno.
    contorno: casco(
      [...HUELLA, ...ESTACIONAMIENTO_BASE, ...ORILLA_DEL_CAMPO, ...ALMACEN, ...JARDIN],
      1,
    ).map(([x, y]): Punto => [eje[0][0] + x, eje[0][1] + y]),
  }
}
