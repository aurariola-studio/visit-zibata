/**
 * Parque Saki (data/geographic/conjuntos.json, `tipo: "parquesaki"`): fuente con terraza de sombrillas, quiosco,
 * juegos, andador de arcos blancos, muro de mosaico, pérgolas con mesas, pérgola curva junto al fútbol y pista roja.
 * Las canchas, la pérgola del pádel y el circuito del pádel siguen en `volumenes-propios.json` y OpenStreetMap.
 *
 * Marco (x, y) de parque.ts. Las posiciones salen de una foto de dron del propietario ajustada a la cancha de básquet,
 * la glorieta y los ejes de las calles (unos 2 a 4 m de margen); las alturas son de sus fotos a pie.
 */
import type { Especie } from '../../../src/features/map/realismo/flora.ts'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco } from './conjuntos.ts'
import {
  caja,
  en,
  enParque,
  franja,
  malla,
  ovalo,
  type Pieza,
  rad,
  reflector,
  rocas,
  type Superficie,
  suave,
  torre,
  tramo,
} from './parque.ts'

/** Donde dos andadores se juntan comparten un punto exacto; parquesaki.test.ts comprueba que cada punta llegue. */
export const ANDADORES: Record<string, readonly Punto[]> = {
  'Andador de los arcos': [
    [811, 869],
    [813, 873],
    [815, 878],
    [819, 884],
    [824, 889],
    [831, 891.8],
    [835, 893.6],
    [840, 893.8],
    [846, 893.8],
    [851, 893.6],
  ],
  'Andador del norte': [
    [851, 893.6],
    [861, 888],
    [867, 881],
    [861, 875],
    [858, 871],
    [856.15, 869.2],
    [854, 860],
    [854, 854],
    [854, 849],
  ],
  'Andador de los juegos': [
    [854, 849],
    [848, 849.5],
    [841, 850],
    [834, 852],
    [829, 855],
    [825.5, 859],
    [822, 863],
    [818, 867],
    [811, 869],
  ],
  // Rodea el fútbol por el norte y baja hasta el circuito del pádel.
  'Andador del fútbol': [
    [867, 881],
    [880, 878],
    [892, 877],
    [901, 867],
    [906, 854],
    [911, 848],
    [924, 836],
    [925, 828],
  ],
  'Andador de las pérgolas': [
    [840, 893.8],
    [836, 901],
    [830, 907],
    [822, 903],
    [817, 899],
    [814, 894],
    [812, 890],
    [807, 886.5],
    [802, 886],
    [799, 888],
    [795, 893],
    [793.5, 899],
    [794, 906],
    [796, 913],
    [794, 926],
    [793, 940],
    [797, 951],
  ],
  'Bajada de las pérgolas': [
    [802, 886],
    [803, 881],
    [805, 875],
    [808, 871],
    [811, 869],
  ],
  'Entrada de la cebra': [
    [795, 893],
    [789, 889],
    [782, 888],
    [777, 888],
  ],
  'Andador del sur': [
    [816, 837.8],
    [815.5, 836],
    [819, 831],
    [822.5, 826],
    [825.5, 818],
    [832, 809],
    [846, 803],
    [866, 804],
    [882, 808],
    [898, 808],
  ],
}

/** La pista roja que corre por dentro de la banqueta de Circuito Tuna. */
export const PISTA: readonly Punto[] = [
  [791, 935.3],
  [789, 933],
  [787, 928],
  [785, 920],
  [785, 912],
  [786, 904],
  [789, 895],
  [793, 882],
  [793.5, 875],
  [796, 863],
  [800, 851],
  [804, 844],
  [810, 835],
  [815, 828],
  [821, 819],
  [823.2, 818.5],
]

const FUENTE: Punto = [840, 878]
const TERRAZA: Punto = [848.6, 872.2]
const QUIOSCO: Punto = [830, 865.5]
const JUEGOS: Punto = [843, 857]
/** Canchas de volumenes-propios.json, para no sembrar encima y para su malla y su borde. */
const FUTBOL: readonly Punto[] = [
  [891, 871],
  [859, 867],
  [866, 812],
  [898, 816],
]
const BASQUET: readonly Punto[] = [
  [850, 846],
  [834, 847],
  [834, 822],
  [849, 821],
]
const PADEL: readonly Punto[] = [
  [913, 799],
  [926, 801],
  [923, 822],
  [911, 821],
]
/** [x, y, ancho, fondo, giro] de las pérgolas de lamas oscuras con mesa. */
const PERGOLAS: readonly (readonly [number, number, number, number, number])[] = [
  [823, 907.5, 4.5, 4.5, 25],
  [816, 903.5, 4.5, 4.5, 40],
  [809, 896, 4.5, 4.5, 45],
  [799.5, 898, 9, 4.5, 103],
  [801, 914.5, 4.5, 4.5, 8],
]
/** [especie, x, y, radio a, radio b, plantas]: los grupos de árboles de la foto. */
const ARBOLEDAS: readonly (readonly [Especie, number, number, number, number, number])[] = [
  ['mezquite', 803, 862, 4, 7, 4],
  ['pirul', 807, 850, 3, 5, 3],
  ['mezquite', 799, 871, 3, 6, 3],
  ['fresno', 831, 834, 2, 4, 2],
  ['huizache', 854, 828, 2.5, 6, 3],
  ['mezquite', 842, 813, 10, 3, 5],
  ['jacaranda', 835, 804, 5, 3, 4],
  ['pirul', 848, 795, 9, 4, 5],
  ['huizache', 870, 793, 9, 5, 5],
  ['fresno', 884, 797, 8, 5, 5],
  ['lluvia-de-oro', 902, 783, 7, 5, 4],
  ['mezquite', 943, 820, 5, 9, 4],
  ['fresno', 934, 838, 6, 6, 4],
  ['jacaranda', 916, 857, 8, 7, 5],
  ['tabachin', 892, 886, 7, 4, 3],
  ['pirul', 873, 896, 8, 6, 5],
  ['mezquite', 849, 914, 13, 8, 9],
  ['fresno', 833, 897, 3, 2, 2],
  ['jacaranda', 802, 928, 6, 9, 5],
  ['mezquite', 816, 927, 8, 8, 5],
  ['huizache', 806, 942, 7, 3, 3],
]

export function disponerParqueSaki(): Conjunto {
  const suelos: Conjunto['suelos'] = []
  const elevadas: NonNullable<Conjunto['elevadas']> = []
  const pergolas: Conjunto['pergolas'] = []
  const siembra = new Map<Especie, Punto[]>()
  const anillo = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto].map(enParque)
  const suelo = (nombre: string, p: readonly Punto[], superficie: Superficie): void => {
    suelos.push({ nombre, anillo: anillo(p), superficie, sinBorde: true })
  }
  const piezas = (lista: readonly Pieza[]): void => {
    for (const [p, tipo, base, height] of lista)
      elevadas.push({ anillo: anillo(p), tipo, base, height })
  }
  const pieza = (...p: Pieza): void => piezas([p])
  /** Las piezas en el marco del parque, para no sembrar encima. */
  const ocupado: (readonly Punto[])[] = [FUTBOL, BASQUET, PADEL]
  const piso = (nombre: string, p: readonly Punto[], superficie: Superficie): void => {
    ocupado.push(p)
    suelo(nombre, p, superficie)
  }

  const lineas = suave(Object.values(ANDADORES))

  piso('Plaza de la fuente', ovalo(FUENTE, 14, 14, 0, 28), 'adoquin')
  piso('Espejo de agua', ovalo(FUENTE, 10, 10, 0, 28), 'agua')
  // El pretil amarillo pálido de la fuente, abierto donde entra la terraza.
  const orilla = ovalo(FUENTE, 10.2, 10.2, 0, 28)
  orilla.forEach((p, i) => {
    const q = orilla[(i + 1) % orilla.length] as Punto
    if (Math.hypot((p[0] + q[0]) / 2 - TERRAZA[0], (p[1] + q[1]) / 2 - TERRAZA[1]) > 7.8)
      pieza(tramo(p, q, 0.45), 'vela', 0, 0.6)
  })
  // La terraza en tres escalones de piedra y concreto, sombrillas y bancas curvas.
  for (const [r, tipo, z0, z1] of [
    [7.3, 'piedra', 0, 0.3],
    [6.6, 'piedra', 0.3, 0.6],
    [5.9, 'concreto', 0.6, 0.85],
  ] as const)
    pieza(ovalo(TERRAZA, r, r, 0, 24), tipo, z0, z1)
  for (let i = 0; i < 6; i++) {
    const o = en(TERRAZA, i * 60 + 15, 4.3, 0)
    pieza(caja(o, 0.1, 0.1), 'farol', 0.85, 3.3)
    pieza(ovalo(o, 1.55, 1.55, 0, 8), 'piedra', 3.3, 3.5)
    pieza(ovalo(o, 0.6, 0.6, 0, 8), 'piedra', 3.5, 3.75)
    const banca = [-50, 0, 50].map((g) => en(o, i * 60 + 15 + g, 1.5, 0))
    for (let k = 0; k < 2; k++)
      pieza(tramo(banca[k] as Punto, banca[k + 1] as Punto, 0.45), 'madera', 1.25, 1.35)
  }

  // El quiosco de café: blanco con un frente terracota, techo rojo y toldo.
  ocupado.push(caja(QUIOSCO, 9, 9, 45))
  pieza(caja(QUIOSCO, 7.6, 7.6, 45), 'portal', 0, 3.2)
  pieza(caja(en(QUIOSCO, 45, 3.85, 0), 0.2, 4.4, 45), 'naranja', 0, 3.2)
  pieza(caja(en(QUIOSCO, 45, 4.4, 0), 1.1, 3.6, 45), 'farol', 2.35, 2.5)
  pieza(caja(QUIOSCO, 8.2, 8.2, 45), 'naranja', 3.2, 3.5)

  // Juegos: dos torres con puente y resbaladilla sobre arena.
  piso('Arenero de los juegos', ovalo(JUEGOS, 8, 3.6, 0, 20), 'arena')
  piezas(torre([840, 857], 2.2))
  piezas(torre([846, 856.5], 1.6))
  pieza(tramo([841.1, 856.9], [845.2, 856.6], 0.8), 'reja', 1.2, 1.3)
  for (let i = 0; i < 5; i++)
    pieza(caja([837.9 - i * 0.55, 857], 0.55, 0.8), 'verde', 0, 1.2 - i * 0.24)

  // Explanada curva de concreto, con su pretil hacia la cancha.
  const curva: readonly Punto[] = [
    [820, 857],
    [828, 852],
    [825, 845],
    [825, 840],
    [823, 837],
    [817, 839],
    [814, 843],
    [814, 850],
  ]
  piso('Explanada curva', curva, 'concreto')
  for (let k = 1; k < 4; k++)
    pieza(tramo(curva[k] as Punto, curva[k + 1] as Punto, 0.35), 'portal', 0, 0.5)

  // Muro de mosaico: franjas de color y la orilla ondulada.
  const desde: Punto = [818, 895.5]
  const hasta: Punto = [827, 900]
  ;(
    [
      ['azul', 2.4],
      ['portal', 2.9],
      ['azul', 2.2],
      ['naranja', 2.6],
      ['ambar', 3],
      ['azul', 2.3],
    ] as const
  ).forEach(([tipo, alto], i) => {
    const t = (k: number): Punto => [
      desde[0] + ((hasta[0] - desde[0]) * k) / 6,
      desde[1] + ((hasta[1] - desde[1]) * k) / 6,
    ]
    pieza(tramo(t(i), t(i + 1), 0.45), tipo, 0, alto)
  })

  // Los arcos blancos, en dos tramos sobre el andador: postes a los lados, viga, corona y un larguero.
  const arcos = lineas[0] as Punto[]
  let anterior: Punto | undefined
  let recorrido = 0
  for (let i = 1; i < arcos.length; i++) {
    const p = arcos[i - 1] as Punto
    const q = arcos[i] as Punto
    recorrido += Math.hypot(q[0] - p[0], q[1] - p[1])
    // El hueco entre los dos tramos queda frente a la fuente.
    // Tampoco donde se abre el andador de las pérgolas.
    const enHueco = (q[0] > 822 && q[0] < 830) || (q[0] > 835.5 && q[0] < 844)
    if (enHueco) anterior = undefined
    if (enHueco || recorrido < 2.3) continue
    recorrido = 0
    const g = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI
    for (const lado of [-1.9, 1.9]) pieza(caja(en(q, g, 0, lado), 0.2, 0.2, g), 'reja', 0, 2.75)
    pieza(caja(q, 0.2, 4, g), 'reja', 2.75, 2.9)
    pieza(caja(q, 0.2, 2.2, g), 'reja', 2.9, 3.15)
    if (anterior) pieza(tramo(anterior, q, 0.14), 'reja', 3.15, 3.25)
    anterior = q
  }

  /** Mesa de picnic con sus dos bancas. */
  const mesa = (o: Punto, g: number): void => {
    pieza(caja(o, 1.8, 0.8, g), 'madera', 0.72, 0.8)
    pieza(caja(o, 0.25, 0.25, g), 'farol', 0, 0.72)
    for (const lado of [-0.75, 0.75])
      pieza(caja(en(o, g, 0, lado), 1.8, 0.3, g), 'madera', 0.42, 0.5)
  }
  PERGOLAS.forEach(([x, y, ancho, fondo, g], i) => {
    const o: Punto = [x, y]
    const esquinas = caja(o, ancho, fondo, g)
    ocupado.push(esquinas)
    pergolas.push({ nombre: `Pérgola ${i + 1}`, anillo: anillo(esquinas) })
    if (ancho > 5) for (const d of [-2.3, 2.3]) mesa(en(o, g, d, 0), g)
    else mesa(o, g)
  })

  // La pérgola curva de lamas junto a la malla del fútbol, sobre columnas en V.
  const eje: readonly Punto[] = [
    [860.2, 830.5],
    [859.9, 826],
    [860.3, 822],
    [861.2, 818],
    [862.4, 813.5],
  ]
  const curvaDeLamas = suave([eje], 2)[0] as Punto[]
  piso('Andador de la pérgola curva', franja(curvaDeLamas, 3.6), 'adoquin')
  for (const [a, b] of [
    [curvaDeLamas, 1.9],
    [curvaDeLamas, -1.9],
  ] as const)
    for (let i = 1; i < a.length; i++) {
      const p = a[i - 1] as Punto
      const q = a[i] as Punto
      const g = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI
      pieza(tramo(en(p, g, 0, b), en(q, g, 0, b), 0.18), 'farol', 2.85, 3.15)
      if (b > 0) pieza(caja(q, 0.3, 4, g), 'farol', 2.95, 3.05)
    }
  for (const i of [1, Math.floor(curvaDeLamas.length / 2), curvaDeLamas.length - 2]) {
    const o = curvaDeLamas[i] as Punto
    for (const d of [-0.3, 0.3]) pieza(caja(en(o, 0, 1.4, d), 0.2, 0.2), 'farol', 0, 2.95)
  }
  mesa([860, 826.5], 95)
  mesa([861, 818], 100)

  // Malla del fútbol con entrada al poniente, reflectores de fútbol y básquet y el borde rojo de la duela.
  const afuera = (cancha: readonly Punto[], m: number): Punto[] => {
    const c: Punto = [
      cancha.reduce((s, p) => s + p[0], 0) / cancha.length,
      cancha.reduce((s, p) => s + p[1], 0) / cancha.length,
    ]
    return cancha.map((p): Punto => {
      const l = Math.hypot(p[0] - c[0], p[1] - c[1])
      return [p[0] + ((p[0] - c[0]) * m) / l, p[1] + ((p[1] - c[1]) * m) / l]
    })
  }
  const esquinas = afuera(FUTBOL, 1.6)
  piezas(malla(esquinas, 4, 1))
  for (const [x, y, g] of [
    // Los del fútbol van en las esquinas de su malla.
    [...(esquinas[0] as Punto), 225],
    [...(esquinas[1] as Punto), 315],
    [...(esquinas[2] as Punto), 45],
    [...(esquinas[3] as Punto), 135],
    [852, 846.8, 225],
    [852, 819.5, 135],
  ] as const)
    piezas(reflector([x, y], g))
  const borde = afuera(BASQUET, 1.4)
  BASQUET.forEach((p, i) => {
    const j = (i + 1) % BASQUET.length
    suelo(
      `Borde de la cancha ${i + 1}`,
      [borde[i] as Punto, borde[j] as Punto, BASQUET[j] as Punto, p],
      'pista',
    )
  })

  piso('Pista', franja(suave([PISTA], 4)[0] as Punto[], 2), 'pista')
  // La explanada triangular junto al andador del fútbol.
  piso(
    'Explanada del oriente',
    [
      [903, 843],
      [911, 835.5],
      [916, 838.5],
      [908, 846.5],
    ],
    'concreto',
  )
  // Jardines de grava entre la pista y la banqueta, con sus piedras (los magueyes y órganos salen solos).
  for (const [x, y, a, b, g] of [
    [789.6, 866, 1.4, 5, 16],
    [801, 840, 1.5, 4.5, 30],
  ] as const) {
    piso('Grava', ovalo([x, y], a, b, g, 16), 'grava')
    piezas(rocas([x, y - 2]))
    // Cactáceas en hilera sobre la grava: órgano, maguey y nopal.
    for (const [especie, d] of [
      ['organo', -3],
      ['maguey', -0.8],
      ['nopal', 1],
      ['maguey', 2.6],
      ['organo', 3.6],
    ] as const)
      siembra.set(especie, [...(siembra.get(especie) ?? []), en([x, y], g, 0, d)])
  }
  // Bolardos al borde de la plaza de la fuente y botes junto al quiosco y los juegos.
  for (const g of [150, 175, 200, 225, 250])
    pieza(caja(en(FUENTE, g, 13.3, 0), 0.22, 0.22), 'farol', 0, 0.9)
  for (const o of [
    [833, 871.5],
    [836, 861.5],
  ] as const)
    pieza(caja([o[0], o[1]], 0.5, 0.5), 'farol', 0, 0.95)

  // Las arboledas de la foto, en espiral; ningún tronco sobre un andador, un piso o una pieza.
  const andadores = lineas.flat()
  for (const [especie, x, y, a, b, n] of ARBOLEDAS) {
    const sitios = Array.from({ length: n }, (_, i): Punto => {
      const r = Math.sqrt((i + 0.5) / n)
      return [x + a * r * Math.cos(i * 2.39996), y + b * r * Math.sin(i * 2.39996)]
    }).filter(
      (s) =>
        andadores.every((p) => Math.hypot(p[0] - s[0], p[1] - s[1]) > 2.8) &&
        ocupado.every((o) =>
          [0, 60, 120, 180, 240, 300].every((g) => {
            const q: Punto = [s[0] + 1.5 * Math.cos(rad(g)), s[1] + 1.5 * Math.sin(rad(g))]
            return !puntoEnPoligono(q[0], q[1], o)
          }),
        ),
    )
    siembra.set(especie, [...(siembra.get(especie) ?? []), ...sitios])
  }

  return {
    edificios: [],
    suelos,
    pergolas,
    andadores: lineas.map((linea, i) => ({
      nombre: Object.keys(ANDADORES)[i] as string,
      linea: linea.map(enParque),
      // Cruza la pista: `entero` evita que el generador la tome por algo sólido y recorte el andador.
      ...(Object.keys(ANDADORES)[i] === 'Entrada de la cebra' ? { entero: true as const } : {}),
    })),
    arboles: [],
    elevadas,
    // Todo el parque: la retícula no siembra, los árboles son los de `ARBOLEDAS`.
    despejado: [
      anillo([
        [760, 750],
        [1000, 750],
        [1000, 970],
        [760, 970],
      ]),
    ],
    plantas: [...siembra].map(([especie, sitios]) => ({ especie, sitios: sitios.map(enParque) })),
    // Solo el quiosco: ahí se descartan las cajas de los datos abiertos; el resto sigue siendo parque.
    contorno: casco(anillo(caja(QUIOSCO, 7.6, 7.6, 45)).slice(0, -1), 1),
  }
}
