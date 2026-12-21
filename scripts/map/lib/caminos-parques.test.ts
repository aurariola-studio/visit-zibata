/**
 * Los andadores de un parque se pintan de 2.8 m y con puntas redondas (`road-path` en style/layers/realismo.ts), así
 * que mirar solo su eje no basta: aquí nada modelado queda bajo esa banda.
 */
import { describe, expect, it } from 'vitest'
import { type Punto, puntoEnPoligono } from './casas.ts'
import type { Conjunto } from './conjuntos.ts'
import { disponerJamadi } from './jamadi.ts'
import { enParque } from './parque.ts'
import { disponerParqueNandu } from './parquenandu.ts'
import { disponerParqueSaki } from './parquesaki.ts'
import { paths, readJson } from './paths.ts'
import { disponerParqueTahi } from './tahi.ts'

const { aLocal } = await import('../realismo/lib.ts')
/** Medio ancho del andador, con 10 cm de tolerancia para que la punta llegue a tocar. */
const HOLGURA = 2.8 / 2 - 0.1
/** Superficies que un andador sí cruza por encima, como cruce, y el terreno que cubre todo (obra y prados). */
const CRUZABLES = [
  'Pista',
  'Ciclovía',
  'Terreno de obra',
  'Terreno del parque',
  'Prado del sur',
  'Prado del oriente',
  'Prado de los árboles',
  'Prado de los juegos',
  'Óvalo de pasto',
]

const propios = readJson<
  Record<'parques' | 'canchas' | 'pergolas', { id: string; anillo: [number, number][] }[]>
>(paths.volumenesPropios)
const osm = readJson<{
  elements: {
    id: number
    geometry?: { lat: number; lon: number }[]
    tags?: { highway?: string }
  }[]
}>(paths.rawOsm).elements
const deOsm = osm
  .filter((e) => /^(footway|path|pedestrian|steps)$/.test(e.tags?.highway ?? ''))
  .map((e) => (e.geometry ?? []).map((p) => aLocal(p.lon, p.lat)))
const local = (anillo: [number, number][]): Punto[] => anillo.map(([x, y]) => aLocal(x, y))

const muestras = (linea: readonly Punto[]): Punto[] =>
  linea.slice(1).flatMap((q, i) => {
    const p = linea[i] as Punto
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25))
    return Array.from(
      { length: n + 1 },
      (_, k): Punto => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
    )
  })
const aSegmento = (p: Punto, a: Punto, b: Punto): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const u = Math.max(0, Math.min(1, t))
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy)
}
const distancia = (p: Punto, anillo: readonly Punto[]): number =>
  puntoEnPoligono(p[0], p[1], anillo)
    ? 0
    : Math.min(...anillo.map((a, i) => aSegmento(p, a, anillo[(i + 1) % anillo.length] as Punto)))

const PARQUES: [string, Conjunto, string][] = [
  ['Jamadí', disponerJamadi(), 'jamadi'],
  ['Nandú', disponerParqueNandu(), 'nandu'],
  ['Saki', disponerParqueSaki(), 'saki'],
  ['Tähi', disponerParqueTahi(), 'tahi'],
]

describe.each(PARQUES)('andadores del parque %s', (_, conjunto, id) => {
  const contorno = local(propios.parques.find((p) => p.id === `${id}-parque`)?.anillo ?? [])
  const enElParque = (linea: Punto[]): boolean =>
    contorno.length
      ? linea.some((p) => puntoEnPoligono(p[0], p[1], contorno))
      : linea.some((p) => conjunto.suelos.some((s) => distancia(p, s.anillo) < 20))
  const puntos = [
    ...conjunto.andadores.map((a) => ({ nombre: a.nombre, linea: a.linea })),
    ...deOsm.filter(enElParque).map((linea) => ({ nombre: 'OSM', linea })),
  ].flatMap((a) => muestras(a.linea).map((p) => Object.assign(p, { de: a.nombre })))
  const modelos: [string, Punto[]][] = [
    ...conjunto.edificios.map((e): [string, Punto[]] => [e.nombre, e.anillo]),
    ...conjunto.pergolas.map((p): [string, Punto[]] => [p.nombre, p.anillo]),
    ...conjunto.suelos
      .filter((s) => !CRUZABLES.includes(s.nombre))
      .map((s): [string, Punto[]] => [s.nombre, s.anillo]),
    ...(conjunto.elevadas ?? [])
      .filter((e) => e.base < 2 && e.height > 0.15)
      .map((e): [string, Punto[]] => [e.tipo, e.anillo]),
    ...[...propios.canchas, ...propios.pergolas]
      .filter((p) => p.id.startsWith(id))
      .map((p): [string, Punto[]] => [p.id, local(p.anillo)]),
  ]

  it('ni su orilla ni sus puntas se montan sobre algo modelado', () => {
    expect(puntos.length).toBeGreaterThan(200)
    const montados = modelos.flatMap(([nombre, anillo]) => {
      const xs = anillo.map((p) => p[0])
      const ys = anillo.map((p) => p[1])
      const [x0, x1] = [Math.min(...xs) - HOLGURA, Math.max(...xs) + HOLGURA]
      const [y0, y1] = [Math.min(...ys) - HOLGURA, Math.max(...ys) + HOLGURA]
      // El punto que más se mete, con su andador.
      let peor: (typeof puntos)[number] | undefined
      let menor = HOLGURA
      for (const p of puntos) {
        if (p[0] <= x0 || p[0] >= x1 || p[1] <= y0 || p[1] >= y1) continue
        const d = distancia(p, anillo)
        if (d < menor) [peor, menor] = [p, d]
      }
      // `enParque` suma el origen: así el punto sale en el marco en que se escriben los andadores.
      const [o, u] = [enParque([0, 0]), enParque([1000, 1000])]
      const aParque = (p: Punto, k: 0 | 1): string =>
        (((p[k] - o[k]) * 1000) / (u[k] - o[k])).toFixed(1)
      return peor
        ? [
            `${peor.de} en ${nombre}, (${aParque(peor, 0)}, ${aParque(peor, 1)}) a ${menor.toFixed(1)} m`,
          ]
        : []
    })
    expect(montados).toEqual([])
  })
})
