import { describe, expect, it } from 'vitest'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { enParque } from './parque.ts'
import { paths, readJson } from './paths.ts'
import { disponerParqueTahi, PARQUE } from './tahi.ts'

const { aLocal } = await import('../realismo/lib.ts')

const conjunto = disponerParqueTahi()
const parque: Punto[] = [...PARQUE, PARQUE[0] as Punto].map(enParque)
const aSegmento = (p: Punto, a: Punto, b: Punto): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const u = Math.max(0, Math.min(1, t))
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy)
}
/** Dentro del parque, o a menos de medio metro de su orilla (el terreno de obra comparte vértices con ella). */
const enElParque = (p: Punto): boolean =>
  puntoEnPoligono(p[0], p[1], parque) ||
  parque.some((a, i) => aSegmento(p, a, parque[(i + 1) % parque.length] as Punto) < 0.5)
const suelo = (nombre: string): Punto[] =>
  conjunto.suelos.find((s) => s.nombre === nombre)?.anillo ?? []
const muestras = (anillo: readonly Punto[]): Punto[] =>
  anillo.slice(1).flatMap((q, i) => {
    const p = anillo[i] as Punto
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5))
    return Array.from(
      { length: n + 1 },
      (_, k): Punto => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n],
    )
  })
const pisa = (a: readonly Punto[], b: readonly Punto[]): boolean =>
  muestras(a).some((p) => puntoEnPoligono(p[0], p[1], b)) ||
  muestras(b).some((p) => puntoEnPoligono(p[0], p[1], a))

/** Lo construido que ocupa su sitio y no comparte: ninguno se monta sobre otro. */
const SITIOS = [
  'Piso de la cancha de pádel',
  'Piso de las canchas de pickleball',
  'Pasto sintético de los juegos',
  'Piso de la banca',
  'Pasto sintético de los juegos del norte',
  'Pasto sintético de los juegos del norte (2)',
  'Escenario',
  'Plaza circular',
  'Plaza circular (2)',
]

describe('Parque Tähi', () => {
  it('el punto del parque cae dentro de su contorno', () => {
    const { plazas } = readJson<{
      plazas: { id: string; coordinates: { lat: number; lng: number } }[]
    }>(paths.plazas)
    const punto = plazas.find((p) => p.id === 'punto-parque-tahi')
    expect(punto, 'punto-parque-tahi').toBeDefined()
    const { lat, lng } = punto?.coordinates ?? { lat: 0, lng: 0 }
    const [x, y] = aLocal(lng, lat)
    expect(puntoEnPoligono(x, y, parque)).toBe(true)
  })

  it('todo cae dentro del contorno del parque', () => {
    const fuera = [...conjunto.suelos, ...(conjunto.elevadas ?? [])].filter(
      (p) => !p.anillo.every(enElParque),
    )
    expect(fuera.map((p) => ('nombre' in p ? p.nombre : `${p.tipo} ${p.anillo[0]}`))).toEqual([])
  })

  it('ningún sitio se monta sobre otro', () => {
    expect(SITIOS.every((n) => suelo(n).length > 3)).toBe(true)
    const chocan = SITIOS.flatMap((a, i) =>
      SITIOS.slice(i + 1)
        // Las dos mitades de la corona comparten el borde a propósito.
        .filter((b) => !(a.startsWith('Plaza circular') && b.startsWith('Plaza circular')))
        .filter((b) => pisa(suelo(a), suelo(b)))
        .map((b) => `${a} con ${b}`),
    )
    expect(chocan).toEqual([])
  })

  it('hay dos canchas de pickleball de tamaño reglamentario dentro de su piso, y cada una con su cocina', () => {
    const piso = suelo('Piso de las canchas de pickleball')
    for (const n of [1, 2]) {
      const cancha = suelo(`Cancha de pickleball ${n}`)
      const xs = cancha.map((p) => p[0])
      const ys = cancha.map((p) => p[1])
      const medidas = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].sort(
        (a, b) => a - b,
      )
      // Los metros locales del mapa difieren un 1 % de los del marco del parque.
      expect(medidas[0]).toBeCloseTo(6.1, 0)
      expect(medidas[1]).toBeCloseTo(13.4, 0)
      expect(cancha.every((p) => puntoEnPoligono(p[0], p[1], piso))).toBe(true)
      // La cocina comparte los lados largos de la cancha: se comprueba su centro.
      const cocina = suelo(`Cocina de pickleball ${n}`).slice(0, 4)
      const [cx, cy] = [
        cocina.reduce((s, p) => s + p[0], 0) / 4,
        cocina.reduce((s, p) => s + p[1], 0) / 4,
      ]
      expect(puntoEnPoligono(cx, cy, cancha)).toBe(true)
    }
    expect(pisa(suelo('Cancha de pickleball 1'), suelo('Cancha de pickleball 2'))).toBe(false)
  })

  it('la caseta cabe en la isla de la rotonda y las pérgolas en sus pisos', () => {
    const isla = suelo('Isla de la plaza circular')
    const caseta = (conjunto.elevadas ?? []).filter((e) => e.tipo === 'azul' && e.base > 2)
    expect(caseta.length).toBeGreaterThan(0)
    expect(caseta.every((e) => e.anillo.every((p) => puntoEnPoligono(p[0], p[1], isla)))).toBe(true)
    const pisos = [suelo('Piso de la cancha de pádel'), suelo('Piso de la banca')]
    const dentro = conjunto.pergolas.map((p) =>
      pisos.some((piso) => p.anillo.every((q) => puntoEnPoligono(q[0], q[1], piso))),
    )
    expect(dentro).toEqual([true, true, true])
  })

  it('la parte que sigue en obra existe y es un solo terreno', () => {
    expect(conjunto.suelos.filter((s) => s.superficie === 'obra')).toHaveLength(1)
  })

  it('los árboles quedan en el parque y fuera de lo construido', () => {
    const arboles = (conjunto.plantas ?? []).flatMap((p) => p.sitios)
    expect(arboles.length).toBeGreaterThan(15)
    expect(arboles.filter((s) => !enElParque(s)).map((p) => p.map(Math.round))).toEqual([])
    const enSitios = arboles.filter((s) =>
      SITIOS.some((n) => puntoEnPoligono(s[0], s[1], suelo(n))),
    )
    expect(enSitios.map((p) => p.map(Math.round))).toEqual([])
  })
})
