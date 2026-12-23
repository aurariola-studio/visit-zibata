/**
 * Cactario Zibatá (data/geographic/conjuntos.json, `tipo: "cactario"`): el cobertizo del vivero sobre la huella de
 * Overture (modelo 104, ver `disponerLocal`) y el campo de cactáceas que lo rodea, con biznagas, nopales y unos pocos
 * mezquites y huizaches, como en las fotos del propietario.
 *
 * `eje[0]` es el centro del cobertizo. El campo es APROXIMADO: ni OpenStreetMap ni Overture traen su predio, así que se
 * toma la franja entre los dos caminos de tierra de OpenStreetMap (653627446 al norte y 711531639 al sur), con 4 m de
 * aire a cada uno. Los otros dos techos de la aérea del propietario (malla sombra y cobertizo menor), la torre de
 * vigilancia y la casita de techo rojo no se dibujan: sin su huella no se sabe cuál techo es la huella de Overture.
 *
 * Funciones puras: las posiciones salen de una rejilla con un desfase fijo, sin azar.
 */
import type { Punto } from './casas.ts'
import { puntoEnPoligono } from './casas.ts'
import { type Conjunto, casco, distancia } from './conjuntos.ts'
import { disponerLocal } from './local.ts'

const MODELO_DEL_VIVERO = 104
/** Metros entre las plantas del campo, en la rejilla. */
const PASO_M = 3
/** Aire entre el campo y el cobertizo. */
const LIBRE_DEL_COBERTIZO_M = 4

/** El campo, en metros al este y al norte del centro del cobertizo. */
const CAMPO: readonly Punto[] = [
  [-38, 30],
  [-15, 31],
  [1, 34],
  [13, 35],
  [22, 32],
  [30, 27],
  [30, 0],
  [16, 11],
  [7, 16],
  [-2, 19],
  [-26, 25],
  [-38, 30],
]

/** Un número entre 0 y 1 que solo depende de las coordenadas enteras de la rejilla. */
const azar = (i: number, j: number, sal: number): number => {
  const s = Math.sin(i * 127.1 + j * 311.7 + sal * 74.7) * 43758.5453
  return s - Math.floor(s)
}

export function disponerCactario(
  eje: readonly [Punto, Punto],
  calles: readonly (readonly Punto[])[] = [],
): Conjunto {
  const base = disponerLocal(eje, calles, MODELO_DEL_VIVERO)
  const [cx, cy] = eje[0]
  const campo: Punto[] = CAMPO.map(([e, n]) => [cx + e, cy + n])
  const cobertizo = base.edificios[0]?.anillo ?? []
  const esquinas = cobertizo.slice(0, -1)
  const [mx, my] = [
    esquinas.reduce((s, p) => s + p[0], 0) / esquinas.length,
    esquinas.reduce((s, p) => s + p[1], 0) / esquinas.length,
  ]
  // El patio es la huella del cobertizo ensanchada 2 m por lado, con su mismo giro.
  const [p0, p1] = [esquinas[0] as Punto, esquinas[1] as Punto]
  const largo = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  const u: Punto = [(p1[0] - p0[0]) / largo, (p1[1] - p0[1]) / largo]
  const v: Punto = [-u[1], u[0]]
  const patio: Punto[] = esquinas.map(([x, y]) => {
    const [du, dv] = [(x - mx) * u[0] + (y - my) * u[1], (x - mx) * v[0] + (y - my) * v[1]]
    const [eu, ev] = [du + 2 * Math.sign(du), dv + 2 * Math.sign(dv)]
    return [mx + eu * u[0] + ev * v[0], my + eu * u[1] + ev * v[1]]
  })
  patio.push(patio[0] as Punto)
  // El pasto llega hasta los caminos: el campo ensanchado 3,5 m desde su centro, que es el aire que se deja a las plantas.
  const [fx, fy] = [
    campo.slice(0, -1).reduce((s, p) => s + p[0], 0) / (campo.length - 1),
    campo.slice(0, -1).reduce((s, p) => s + p[1], 0) / (campo.length - 1),
  ]
  const pasto: Punto[] = campo.map(([x, y]) => {
    const d = Math.hypot(x - fx, y - fy) || 1
    return [x + ((x - fx) / d) * 3.5, y + ((y - fy) / d) * 3.5]
  })
  // Un sendero de 1,2 m por el medio del campo, como el de losetas de las fotos: no sale del campo ni cruza los caminos.
  const ruta: Punto[] = [
    [-30, 28],
    [-15, 28.5],
    [-2, 26],
    [10, 24],
    [20, 22],
  ]
  const sendero: Punto[] = [
    ...ruta.map(([e, n]): Punto => [cx + e, cy + n + 0.6]),
    ...[...ruta].reverse().map(([e, n]): Punto => [cx + e, cy + n - 0.6]),
  ]
  const sobreElSendero = (p: Punto): boolean =>
    ruta.slice(1).some(([e1, n1], k) => {
      const [e0, n0] = ruta[k] as Punto
      const [dx, dy] = [e1 - e0, n1 - n0]
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - cx - e0) * dx + (p[1] - cy - n0) * dy) / (dx * dx + dy * dy)),
      )
      return Math.hypot(p[0] - cx - (e0 + t * dx), p[1] - cy - (n0 + t * dy)) < 1.4
    })
  sendero.push(sendero[0] as Punto)

  const sitios: Record<'biznaga' | 'nopal' | 'mezquite' | 'huizache', Punto[]> = {
    biznaga: [],
    nopal: [],
    mezquite: [],
    huizache: [],
  }
  for (let i = Math.floor(-40 / PASO_M); i * PASO_M <= 32; i++)
    for (let j = Math.floor(-2 / PASO_M); j * PASO_M <= 37; j++) {
      const p: Punto = [
        cx + (i + (azar(i, j, 1) - 0.5) * 0.7) * PASO_M,
        cy + (j + (azar(i, j, 2) - 0.5) * 0.7) * PASO_M,
      ]
      if (!puntoEnPoligono(p[0], p[1], campo)) continue
      if (distancia(p, cobertizo) < LIBRE_DEL_COBERTIZO_M || sobreElSendero(p)) continue
      // Las biznagas crecen en manchones: se saltan algunas celdas de dos por dos.
      if (azar(i >> 1, j >> 1, 9) < 0.2) continue
      const r = azar(i, j, 3)
      const especie = r < 0.64 ? 'biznaga' : r < 0.9 ? 'nopal' : r < 0.96 ? 'mezquite' : 'huizache'
      sitios[especie].push(p)
    }

  return {
    ...base,
    suelos: [
      // En las fotos el campo es pasto con cactáceas; la tierra seca queda en el patio del cobertizo y en el sendero.
      // Sin borde: el patio y el sendero van sobre el pasto y no deben verse como rectángulos dibujados encima.
      { nombre: 'Campo de cactáceas', anillo: pasto, superficie: 'cesped', sinBorde: true },
      { nombre: 'Patio del cobertizo', anillo: patio, superficie: 'tierra-seca', sinBorde: true },
      { nombre: 'Sendero del campo', anillo: sendero, superficie: 'grava', sinBorde: true },
    ],
    plantas: (Object.entries(sitios) as [keyof typeof sitios, Punto[]][]).map(
      ([especie, lugares]) => ({ especie, sitios: lugares }),
    ),
    contorno: casco([...cobertizo.slice(0, -1), ...campo.slice(0, -1)], 1),
  }
}
