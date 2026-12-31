/**
 * Discovery Center (data/geographic/conjuntos.json, `tipo: "discovery"`): la oficina de informes y ventas de Zibatá con el
 * estacionamiento largo que la sirve y las oficinas de enfrente, entre ellas la Operadora Querétaro Moderno y DOCTO.
 * El marco (a, b) es el de metros locales con `a` al este y `b` al norte, con el origen en `eje[0]`.
 *
 * Las huellas salen de Overture (el rectángulo de cada una). El edificio principal es el modelo 102; la oficina de
 * Querétaro Moderno, el 106 (dos plantas, según su foto); y las demás, contenedores de oficina escalados a su huella:
 * el 103 de un piso y el 105 de dos. QUÉ huella es de un piso y cuál de dos no lo dice ningún dato: es estimado, igual
 * que las alturas. El estacionamiento corre entre los carriles de servicio de OpenStreetMap, que no se reemplazan.
 */
import { PISO } from '../../../src/features/map/realismo/casasModelos.ts'
import { puntoEnPoligono } from './casas.ts'
import { disponer, type Pieza, type Suelo } from './centro.ts'
import { type Conjunto, casco, distancia, type EdificioConjunto, muestras } from './conjuntos.ts'

type Punto = [number, number]
type Caja = readonly [number, number, number, number]

const ALTURA_DE_DISCOVERY = 2 * PISO + 0.5
const ALTURA_DE_UN_PISO = 3.6
const ALTURA_DE_DOS_PISOS = 2 * 3.3 + 0.45
// Índices dentro de `modelos` de la zona en conjuntos.json ([102, 103, 105, 106]), no números globales de modelo.
const MODELO_PRINCIPAL = 0
const MODELO_DE_UN_PISO = 1
const MODELO_DE_DOS_PISOS = 2
const MODELO_DE_QM = 3

/** Lo que cada módulo se mete en su huella: el techo y el zócalo del modelo sobresalen un poco y vecinos no se montan. */
const MARGEN = 0.4

/** Una oficina frente al estacionamiento: el nombre, su huella de Overture (a0, b0, a1, b1) y el modelo. */
const OFICINAS: readonly [string, Caja, number][] = [
  ['Operadora Querétaro Moderno', [25.7, -40.3, 38.3, -29.5], MODELO_DE_QM],
  ['Oficina del sur', [41.1, -29.4, 52.1, -22.5], MODELO_DE_UN_PISO],
  ['Oficina del sur, ala', [38.8, -37.2, 50.5, -31.8], MODELO_DE_UN_PISO],
  ['Oficina del estacionamiento sur', [22.1, -20.9, 30.5, -8.8], MODELO_DE_UN_PISO],
  ['DOCTO', [22.3, -3.9, 30.3, 8.3], MODELO_DE_UN_PISO],
  ['Oficina del oriente', [48.1, -8.4, 55.6, 4.5], MODELO_DE_DOS_PISOS],
  ['Oficina del centro', [23.5, 12.4, 39.8, 25.1], MODELO_DE_DOS_PISOS],
  // Una sola huella de dos bahías: cada una es su propio módulo.
  ['Oficina del norte, bahía 1', [21.3, 28.9, 40.1, 39.25], MODELO_DE_UN_PISO],
  ['Oficina del norte, bahía 2', [21.3, 39.25, 40.1, 49.6], MODELO_DE_UN_PISO],
  ['Oficina del norte, ala', [20.9, 49.6, 28.3, 55], MODELO_DE_UN_PISO],
  ['Oficina del fondo', [19.6, 65.1, 26.2, 77.7], MODELO_DE_DOS_PISOS],
  ['Oficina del fondo, ala', [26.2, 61, 33.2, 77.6], MODELO_DE_UN_PISO],
  ['Oficina de la glorieta', [5.6, 56.7, 13, 65.7], MODELO_DE_UN_PISO],
]

/**
 * Los edificios genéricos de Overture que quedaban sin modelo en el terreno entre el estacionamiento, la avenida y la
 * fila de Xathé, y que el propietario señaló como de Discovery (se identificaron en su captura, no en una lista). Son
 * rectángulos girados, así que no caben en una `Pieza`. [nombre, centro a, centro b, giro en grados, lado sobre el
 * giro, lado perpendicular, modelo]. Con qué módulo se dibuja cada uno (uno o dos pisos) es estimado, como el de las
 * demás oficinas. Fuera quedan el que está dentro del lote de Xathé (a ≥ 56 m, b ≈ 109 m, alineado con su fila) y uno
 * de 4 por 3 m junto a la oficina de la glorieta que no se ve en su captura.
 */
const GENERICOS: readonly [string, number, number, number, number, number, number][] = [
  ['Módulo del lindero 1', 19.3, 90.4, 22, 10.2, 6.6, MODELO_DE_UN_PISO],
  ['Módulo del lindero 2', 29.9, 94.8, 1, 7.7, 12.8, MODELO_DE_DOS_PISOS],
  ['Módulo del lindero 3', 52, 48.7, 1.5, 7.9, 11.1, MODELO_DE_UN_PISO],
  ['Módulo del lindero 4', 49.4, 61.8, 88.5, 14.2, 12.3, MODELO_DE_DOS_PISOS],
  ['Módulo del lindero 5', 49.6, 99, 8, 10.8, 6.3, MODELO_DE_UN_PISO],
  ['Módulo del lindero 6', 52.1, 105.9, 88.5, 6.3, 4.2, MODELO_DE_UN_PISO],
]
/** Hacia dónde miran los módulos del lindero: el estacionamiento largo. */
const HACIA_EL_ESTACIONAMIENTO: Punto = [4.7, 40]
const LIBRE_EDIFICIO = 1.5

const metido = ([a0, b0, a1, b1]: Caja): Caja => [
  a0 + MARGEN,
  b0 + MARGEN,
  a1 - MARGEN,
  b1 - MARGEN,
]

const PIEZAS: readonly Pieza[] = [
  [
    'Discovery Center',
    [-55.1, 12.7, -13.4, 38.3],
    'norte',
    1,
    MODELO_PRINCIPAL,
    ALTURA_DE_DISCOVERY,
  ],
  ...OFICINAS.map(
    ([nombre, caja, modelo]): Pieza => [
      nombre,
      metido(caja),
      'poniente',
      1,
      modelo,
      modelo === MODELO_DE_UN_PISO ? ALTURA_DE_UN_PISO : ALTURA_DE_DOS_PISOS,
    ],
  ),
]

/**
 * Calco de la imagen aérea de la zona de contenedores del propietario (388 por 1060 px, una aérea
 * suya, no de Google). Está ajustada con las huellas de Overture: 6,6 px por metro, `a = (x - 17,6) / 6,6` y `b = (796 - y) / 6,6`, con
 * el error de uno o dos metros de una imagen de baja resolución. De ahí salen los caminos, las zonas secas, los
 * patios y los árboles; los edificios siguen siendo las huellas de Overture. La imagen no está en el repositorio.
 */
const px = ([x, y]: Punto): Punto => [(x - 17.6) / 6.6, (796 - y) / 6.6]

/** El polígono de un camino: su línea central en píxeles de la imagen y su ancho en metros, abierto como los demás. */
const cinta = (linea: readonly Punto[], ancho: number): Punto[] => {
  const c = linea.map(px)
  const normal = (k: number): Punto => {
    const [p, q] = [c[Math.max(0, k - 1)] as Punto, c[Math.min(c.length - 1, k + 1)] as Punto]
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d]
  }
  const lado = (s: number): Punto[] =>
    c.map(([a, b], k): Punto => {
      const n = normal(k)
      return [a + (s * n[0] * ancho) / 2, b + (s * n[1] * ancho) / 2]
    })
  return [...lado(1), ...lado(-1).reverse()]
}

/** El camino sinuoso de la imagen: sube por el poniente, rodea el edificio del círculo y baja por el oriente. */
const CAMINO_SINUOSO: readonly Punto[] = [
  [128, 470],
  [128, 430],
  [122, 400],
  [113, 370],
  [108, 335],
  [112, 305],
  [130, 280],
  [152, 264],
  [180, 254],
  [205, 250],
  [232, 262],
  [255, 285],
  [268, 320],
  [268, 360],
  [272, 400],
  [280, 440],
  [295, 485],
  [315, 512],
  [333, 540],
  [338, 565],
  [328, 592],
  [310, 605],
  [302, 630],
  [308, 665],
  [300, 700],
  [292, 725],
  [280, 762],
  [273, 792],
  [270, 825],
  [270, 855],
  [266, 885],
  [255, 908],
  [235, 920],
  [222, 915],
]
/** La entrada desde la avenida, que baja por el costado del edificio del norte hasta el camino. */
const CAMINO_DE_LA_AVENIDA: readonly Punto[] = [
  [207, 215],
  [220, 232],
  [235, 250],
  [255, 285],
]
/** El paso que cruza de lado a lado entre los edificios del medio, bajo el grupo de techos blancos. */
const CAMINO_TRANSVERSAL: readonly Punto[] = [
  [128, 612],
  [170, 612],
  [230, 610],
  [275, 612],
  [302, 630],
]
/** La banqueta que corre junto al estacionamiento, por el lado de las oficinas. */
const BANQUETA_DEL_ESTACIONAMIENTO: readonly Punto[] = [
  [127, 455],
  [127, 1000],
  [130, 1020],
  [142, 1045],
  [160, 1058],
]
/** Zonas de pasto seco y tierra, en píxeles. */
const SECO_NORORIENTE: readonly Punto[] = [
  [243, 150],
  [292, 146],
  [368, 165],
  [372, 335],
  [300, 338],
  [288, 305],
  [268, 288],
  [250, 250],
  [238, 205],
]
const SECO_DEL_CIRCULO: readonly Punto[] = [
  [205, 285],
  [245, 292],
  [255, 335],
  [252, 400],
  [205, 402],
  [198, 340],
]
/** Los dos patios de losas que se ven entre los edificios. */
const PATIO_DEL_CENTRO: readonly Punto[] = [
  [150, 355],
  [198, 352],
  [200, 405],
  [152, 408],
]
const PATIO_DEL_SUR: readonly Punto[] = [
  [298, 842],
  [350, 840],
  [352, 898],
  [300, 900],
]
/** Los árboles de la imagen, como puntos: los oscuros (fresnos) y los claros (mezquites). */
const FRESNOS_AEREA: readonly Punto[] = [
  [140, 147],
  [70, 190],
  [95, 200],
  [63, 215],
  [147, 233],
  [263, 235],
  [270, 350],
  [105, 365],
  [60, 432],
  [127, 468],
  [125, 575],
  [138, 655],
  [150, 690],
  [133, 792],
  [147, 770],
  [130, 880],
  [138, 845],
  [215, 815],
  [300, 770],
  [305, 752],
  [330, 520],
  [350, 570],
  [325, 700],
]
const MEZQUITES_AEREA: readonly Punto[] = [
  [225, 865],
  [280, 915],
  [215, 935],
  [280, 270],
  [300, 555],
]

/**
 * Todo lo que no es edificio ni cajón es pavimento, jardín o andador: va primero y lo demás se pinta encima.
 * Las huellas de las oficinas tienen su frente a poniente y entre ellas y los carriles quedan unos 5 m de jardín.
 */
const SUELOS: readonly Suelo[] = [
  ['Prado', [-61, -33, -8, 12.6], 'cesped'],
  // El asfalto del estacionamiento largo, hasta el eje de sus carriles de servicio (a = -4,6 y 14,4; b = -24,6 y 52), y
  // el del lote del sur, dentro de su circuito. Las calles de OpenStreetMap se pintan encima.
  ['Pavimento del estacionamiento', [-4.6, -24.6, 14.4, 52], 'asfalto'],
  ['Pavimento del lote sur', [-60, -50, 14, -36.8], 'asfalto'],
  ['Isla del estacionamiento', [3.3, -22, 6.1, 44], 'cesped'],
  ['Pórtico', [-55.1, 34.6, -13.4, 38.3], 'concreto'],
  // El frente norte: jardín hasta la acera de la glorieta (su carril pasa a b = 59 o más) y un andador al centro.
  ['Jardín del frente', [-58, 38.3, -10, 52.5], 'cesped'],
  ['Andador del frente', [-35.5, 38.3, -32.5, 52.5], 'concreto'],
  // De la imagen aérea: lo seco y los patios primero y los caminos encima.
  ['Pasto seco del nororiente', SECO_NORORIENTE.map(px), 'tierra-seca'],
  ['Pasto seco del círculo', SECO_DEL_CIRCULO.map(px), 'tierra-seca'],
  ['Patio del centro', PATIO_DEL_CENTRO.map(px), 'concreto'],
  ['Patio del sur', PATIO_DEL_SUR.map(px), 'concreto'],
  ['Banqueta del estacionamiento', cinta(BANQUETA_DEL_ESTACIONAMIENTO, 2.4), 'concreto'],
  ['Camino sinuoso', cinta(CAMINO_SINUOSO, 3), 'concreto'],
  ['Camino de la avenida', cinta(CAMINO_DE_LA_AVENIDA, 2.4), 'concreto'],
  ['Camino transversal', cinta(CAMINO_TRANSVERSAL, 2.4), 'concreto'],
  // Entre los carriles de servicio: una hilera pegada a cada carril y la isla arbolada en medio.
  ['Estacionamiento poniente, sur', [-2.3, -22, 3.3, 18.8], 'estacionamiento'],
  ['Estacionamiento poniente, norte', [-2.3, 22.6, 3.3, 44], 'estacionamiento'],
  ['Estacionamiento oriente, sur', [6.1, -22, 11.7, 18.8], 'estacionamiento'],
  ['Estacionamiento oriente, norte', [6.1, 22.6, 11.7, 44], 'estacionamiento'],
  ['Estacionamiento sur', [-54, -48, 9.8, -39.8], 'estacionamiento'],
]

// shortcut: la isla del estacionamiento largo (2,8 m) lleva árboles sembrados a mano en `plantas`, que ignoran los
// obstáculos; si se ensancha, pasarlos a ARBOLES para que el generador los respete.
const ARBOLES: readonly Punto[] = [
  // La hilera entre el prado y el estacionamiento, y la del borde sur del prado, a más de 7 m de los carriles.
  ...Array.from({ length: 8 }, (_, k): Punto => [-14, -26 + k * 5.5]),
  ...Array.from({ length: 8 }, (_, k): Punto => [-52 + k * 5.5, -28.5]),
]

/** Los árboles de la isla del estacionamiento largo (x = 4,7), salvo donde cruza el andador. */
const ISLA: readonly Punto[] = [-18, -10.5, -3, 4.5, 12, 27, 34.5, 42].map((b): Punto => [4.7, b])

/**
 * Un módulo del lindero: el rectángulo girado de su huella, con el frente en el lado largo que mira al estacionamiento.
 * Se mete `MARGEN` por cada lado, como las oficinas.
 */
const genericoEnMundo =
  (aMundo: (p: Punto) => Punto) =>
  ([nombre, ca, cb, giro, lado1, lado2, modelo]: (typeof GENERICOS)[number]): EdificioConjunto => {
    const r = (giro * Math.PI) / 180
    const eu: Punto = [Math.cos(r), Math.sin(r)]
    const ev: Punto = [-Math.sin(r), Math.cos(r)]
    // El frente corre por el lado largo; el fondo, por el otro.
    const [largo, fondo, along, depth] =
      lado1 >= lado2 ? [lado1, lado2, eu, ev] : [lado2, lado1, ev, eu]
    const hacia: Punto = [HACIA_EL_ESTACIONAMIENTO[0] - ca, HACIA_EL_ESTACIONAMIENTO[1] - cb]
    const signo = depth[0] * hacia[0] + depth[1] * hacia[1] >= 0 ? 1 : -1
    const mira: Punto = [depth[0] * signo, depth[1] * signo]
    const l = largo - 2 * MARGEN
    const f = fondo - 2 * MARGEN
    const punto = (t: number, h: number): Punto => [
      ca + t * along[0] + h * mira[0],
      cb + t * along[1] + h * mira[1],
    ]
    const ab = [
      punto(-l / 2, -f / 2),
      punto(l / 2, -f / 2),
      punto(l / 2, f / 2),
      punto(-l / 2, f / 2),
    ]
    // Antihorario, como los demás anillos.
    const area = ab.reduce((s, p, i) => {
      const q = ab[(i + 1) % 4] as Punto
      return s + p[0] * q[1] - q[0] * p[1]
    }, 0)
    const ordenados = area < 0 ? [...ab].reverse() : ab
    const anillo = [...ordenados, ordenados[0] as Punto].map(aMundo)
    const u0 = aMundo([0, 0])
    const direccion = ([a, b]: Punto): Punto => {
      const w = aMundo([a, b])
      return [w[0] - u0[0], w[1] - u0[1]]
    }
    return {
      nombre,
      anillo,
      altura: modelo === MODELO_DE_UN_PISO ? ALTURA_DE_UN_PISO : ALTURA_DE_DOS_PISOS,
      tono: 'B',
      modelo,
      ala: { frente: aMundo(punto(0, f / 2)), mira: direccion(mira), largo: l, fondo: f },
    }
  }

export function disponerDiscovery(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const base = disponer(eje, calles, PIEZAS, SUELOS, ARBOLES)
  const largo = Math.hypot(eje[1][0] - eje[0][0], eje[1][1] - eje[0][1])
  const u: Punto = [(eje[1][0] - eje[0][0]) / largo, (eje[1][1] - eje[0][1]) / largo]
  const aMundo = ([a, b]: Punto): Punto => [
    eje[0][0] + a * u[0] - b * u[1],
    eje[0][1] + a * u[1] + b * u[0],
  ]
  const edificios = [...base.edificios, ...GENERICOS.map(genericoEnMundo(aMundo))]
  for (const e of edificios.slice(base.edificios.length))
    if (muestras(e.anillo).some((q) => calles.some((c) => distancia(q, c) < LIBRE_EDIFICIO)))
      throw new Error(`discovery: "${e.nombre}" queda a menos de ${LIBRE_EDIFICIO} m de una calle`)
  // El césped de fondo es el casco de todo el conjunto, el mismo del contorno: nada queda de terreno pelón entre piezas.
  const terreno = casco(
    [...edificios, ...base.suelos].flatMap((p) => p.anillo.slice(0, -1)),
    1,
  )
  const libre = (p: Punto): boolean =>
    puntoEnPoligono(p[0], p[1], terreno) &&
    !edificios.some((e) => puntoEnPoligono(p[0], p[1], e.anillo) || distancia(p, e.anillo) < 1.5) &&
    !calles.some((c) => distancia(p, c) < 2)
  return {
    ...base,
    edificios,
    contorno: terreno,
    // Césped, asfalto y andadores se encuentran en el mismo plano: sin borde cada uno, para que se lean como una sola
    // superficie y no como rectángulos dibujados uno sobre otro. Solo los cajones llevan su raya.
    suelos: [
      {
        nombre: 'Terreno',
        anillo: [...terreno, terreno[0] as Punto],
        superficie: 'cesped' as const,
      },
      ...base.suelos,
    ].map((s) => (s.superficie === 'estacionamiento' ? s : { ...s, sinBorde: true as const })),
    plantas: [
      { especie: 'huizache', sitios: ISLA.map(aMundo) },
      // Los de la imagen aérea, sin los que caen sobre un edificio, fuera del contorno o pegados a una calle.
      { especie: 'fresno', sitios: FRESNOS_AEREA.map(px).map(aMundo).filter(libre) },
      { especie: 'mezquite', sitios: MEZQUITES_AEREA.map(px).map(aMundo).filter(libre) },
      // Los agaves del jardín del frente y los del prado, como en las fotos.
      {
        especie: 'maguey',
        sitios: [-53, -49, -19, -15]
          .map((a) => aMundo([a, 45]))
          .concat([-50, -47, -20, -17].map((a) => aMundo([a, 10]))),
      },
    ],
  }
}
