/**
 * Una glorieta cualquiera, a partir del anillo de OpenStreetMap: isla de pasto con su bordillo pálido y unos pocos
 * árboles chicos regados, como en las aéreas de referencia del propietario (círculos y óvalos, sin camino ni jardín).
 * La isla es el anillo de la calle metido hacia dentro lo que ocupan sus carriles. Las que tienen diseño propio
 * (Pitahayas, Discovery, Ceiba, Anillo Verde) no pasan por aquí. Estimado: dónde cae cada árbol.
 */
import type { Punto } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'

/** Lo que el anillo de OpenStreetMap (el eje de la calle) está lejos del bordillo de la isla. */
export const CARRIL_M = 3.5
const BORDILLO_M = 0.6
const PUNTOS = 20
const M2_POR_ARBOL = 250
const MAXIMO_DE_ARBOLES = 5
const SEPARACION_M = 4.5
const ESPECIES = ['mezquite', 'huizache', 'pirul', 'fresno', 'mezquite'] as const

/** Un azar repetible: la misma glorieta da siempre los mismos árboles. */
function azarDe(semilla: number): () => number {
  let s = semilla >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const areaDe = (p: readonly Punto[]): number =>
  Math.abs(
    p.reduce((a, q, i) => {
      const s = p[(i + 1) % p.length] as Punto
      return a + q[0] * s[1] - s[0] * q[1]
    }, 0) / 2,
  )

const dentro = (p: Punto, poligono: readonly Punto[]): boolean => {
  let adentro = false
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i] as Punto
    const [xj, yj] = poligono[j] as Punto
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      adentro = !adentro
  }
  return adentro
}

/** El anillo remuestreado a `PUNTOS` puntos por ángulo desde su centro, metido `m` metros hacia dentro. */
function isla(anillo: readonly Punto[], centro: Punto, m: number): Punto[] {
  return Array.from({ length: PUNTOS }, (_, k) => {
    const g = (2 * Math.PI * k) / PUNTOS
    const [dx, dy] = [Math.cos(g), Math.sin(g)]
    // Hasta dónde llega el anillo en esa dirección: la intersección más lejana del rayo con sus lados.
    let alcance = 0
    for (let i = 0; i < anillo.length; i++) {
      const [ax, ay] = anillo[i] as Punto
      const [bx, by] = anillo[(i + 1) % anillo.length] as Punto
      const [ex, ey] = [bx - ax, by - ay]
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-9) continue
      const [wx, wy] = [ax - centro[0], ay - centro[1]]
      const t = (wx * ey - wy * ex) / den
      const u = (wx * dy - wy * dx) / den
      if (t > 0 && u >= 0 && u <= 1) alcance = Math.max(alcance, t)
    }
    const r = Math.max(0, alcance - m)
    return [centro[0] + r * dx, centro[1] + r * dy]
  })
}

export function disponerGlorietaGeneral(anillo: readonly Punto[], semilla: number): Conjunto {
  const abierto =
    anillo.length > 1 && anillo[0]?.join() === anillo.at(-1)?.join() ? anillo.slice(0, -1) : anillo
  const centro: Punto = [
    abierto.reduce((a, p) => a + p[0], 0) / abierto.length,
    abierto.reduce((a, p) => a + p[1], 0) / abierto.length,
  ]
  const borde = isla(abierto, centro, CARRIL_M)
  const hueco = isla(abierto, centro, CARRIL_M + BORDILLO_M)
  const cerrar = (p: readonly Punto[]): Punto[] => [...p, p[0] as Punto]

  // Una franja entre dos contornos, en dos mitades: un anillo no puede llevar hueco.
  const mitad = PUNTOS / 2
  const franja = (
    nombre: string,
    fuera: Punto[],
    dentro: Punto[],
    superficie: 'asfalto' | 'concreto',
  ) =>
    [0, mitad].map((k) => ({
      nombre,
      anillo: cerrar([
        ...Array.from({ length: mitad + 1 }, (_, i) => fuera[(k + i) % PUNTOS] as Punto),
        ...Array.from({ length: mitad + 1 }, (_, i) => dentro[(k + mitad - i) % PUNTOS] as Punto),
      ]),
      superficie,
      sinBorde: true as const,
    }))
  const suelos: Conjunto['suelos'] = [
    // El pasto de la isla, para que se lea verde aunque el terreno de alrededor no lo sea.
    { nombre: 'Pasto de la isla', anillo: cerrar(hueco), superficie: 'cesped', sinBorde: true },
    // El asfalto del eje de la calle al bordillo: donde OpenStreetMap la dibuja angosta, no queda un hueco de pasto.
    ...franja('Arroyo de la glorieta', isla(abierto, centro, 0), borde, 'asfalto'),
    ...franja('Bordillo de la isla', borde, hueco, 'concreto'),
  ]

  // Árboles chicos regados, a un par de metros del bordillo y separados entre sí.
  const azar = azarDe(semilla)
  const interior = isla(abierto, centro, CARRIL_M + BORDILLO_M + 2.5)
  const cuantos = Math.min(MAXIMO_DE_ARBOLES, Math.max(1, Math.round(areaDe(borde) / M2_POR_ARBOL)))
  const lado = Math.max(...interior.map((p) => Math.hypot(p[0] - centro[0], p[1] - centro[1])))
  const arboles: Punto[] = []
  for (let intento = 0; intento < 400 && arboles.length < cuantos; intento++) {
    const p: Punto = [centro[0] + (azar() * 2 - 1) * lado, centro[1] + (azar() * 2 - 1) * lado]
    if (!dentro(p, interior)) continue
    if (arboles.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < SEPARACION_M)) continue
    arboles.push(p)
  }
  const sitios: Record<(typeof ESPECIES)[number], Punto[]> = {
    mezquite: [],
    huizache: [],
    pirul: [],
    fresno: [],
  }
  arboles.forEach((p, i) => {
    sitios[ESPECIES[i % ESPECIES.length] as (typeof ESPECIES)[number]].push(p)
  })

  return {
    edificios: [],
    suelos,
    pergolas: [],
    andadores: [],
    arboles: [],
    elevadas: [],
    // Toda la isla: ni la retícula ni las demás pasadas siembran aquí.
    despejado: [cerrar(borde)],
    plantas: (Object.entries(sitios) as [(typeof ESPECIES)[number], Punto[]][])
      .filter(([, puntos]) => puntos.length > 0)
      .map(([especie, puntos]) => ({ especie, sitios: puntos })),
    contorno: Array.from(
      { length: 8 },
      (_, k): Punto => [
        centro[0] + 2 * Math.cos((2 * Math.PI * k) / 8),
        centro[1] + 2 * Math.sin((2 * Math.PI * k) / 8),
      ],
    ),
  }
}
