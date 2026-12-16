import * as turf from '@turf/turf'
import { expect, it } from 'vitest'
import { disponerEntradaAnahuac, VIAS_ANAHUAC } from './entradaanahuac.ts'
import { paths, readJson } from './paths.ts'
import { conjuntosDispuestos } from './zonasConjuntos.ts'

// Eje a lo largo de x en el origen; calzadas rectas a t = -5,75 y +5,75.
const eje: [number, number][] = [
  [0, 0],
  [10, 0],
]
const calzadas: Record<number, [number, number][]> = {
  [VIAS_ANAHUAC.sur]: [
    [-80, -5.75],
    [80, -5.75],
  ],
  [VIAS_ANAHUAC.norte]: [
    [80, 5.75],
    [-80, 5.75],
  ],
}
const c = disponerEntradaAnahuac(eje, (id) => calzadas[id] ?? [])

const huella = (tipo: string) => c.elevadas?.filter((e) => e.tipo === tipo) ?? []
const caja = (anillo: readonly (readonly number[])[]) => {
  const xs = anillo.map((p) => p[0] as number)
  const ys = anillo.map((p) => p[1] as number)
  return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] }
}

it('lleva la piedra de tres torres y la pérgola de madera', () => {
  expect(huella('rocaclara').length).toBeGreaterThanOrEqual(3)
  expect(huella('miel').length).toBe(2)
  expect(huella('tabaco').length).toBe(4)
})

it('la pérgola va de la primera torre a la tercera, a unos 4,5 m, sin tapar el cielo de más', () => {
  const miel = huella('miel').map((e) => ({ ...caja(e.anillo), base: e.base }))
  const y = miel.flatMap((m) => m.y)
  expect(Math.min(...y)).toBeLessThan(-8)
  expect(Math.max(...y)).toBeGreaterThan(8)
  for (const m of miel) {
    expect(m.base).toBeCloseTo(4.45, 2)
    expect((m.x[1] as number) - (m.x[0] as number)).toBeLessThan(3.5)
  }
})

it('las banquetas pasan entre las torres y los carriles con hueco, y no hay torre sobre un carril', () => {
  expect(c.andadores.map((a) => a.nombre)).toEqual(['Banqueta del sur', 'Banqueta del norte'])
  for (const a of c.andadores) {
    const medio = a.linea.find((p) => Math.abs((p[0] as number) - 0) < 1) as number[]
    // Por fuera de las torres de las orillas: carril, 0,3 m, torre de 4,8 m, 0,8 m y media banqueta.
    expect(Math.abs(medio[1] as number)).toBeGreaterThan(5.75 + 1.8 + 0.3 + 4.8 + 0.8 + 1.4 - 0.01)
    expect(a.entero).toBe(true)
  }
  // La banqueta empata con la del mapa (a 6 m de cada calzada) en los extremos.
  const sur = c.andadores[0]?.linea ?? []
  expect(sur[0]?.[1]).toBeCloseTo(-5.75 - 6, 1)
})

it('sin calzadas no falla: usa las medidas de siempre', () => {
  const sola = disponerEntradaAnahuac(eje)
  expect(sola.andadores.length).toBe(2)
})

it('con los datos reales, ninguna torre ni banqueta cae sobre los cajones del patio de Xentric', () => {
  const osm = readJson<{ elements: Parameters<typeof conjuntosDispuestos>[0] }>(paths.rawOsm)
  const todos = conjuntosDispuestos(osm.elements)
  const entrada = todos.find((z) => z.zona.id === 'entrada-anahuac')?.conjunto
  const xentric = todos.find((z) => z.zona.id === 'xentric-anahuac')?.conjunto
  const patio = xentric?.suelos.find((s) => s.nombre === 'Estacionamiento del patio')
  expect(entrada && patio).toBeTruthy()
  const lote = turf.polygon([(patio?.anillo ?? []) as [number, number][]])
  // Las huellas de piedra de las torres y la franja de las dos banquetas.
  const piedras = (entrada?.elevadas ?? []).filter((e) => e.tipo === 'rocagris' && e.base === 0)
  expect(piedras.length).toBe(3)
  for (const p of piedras) {
    const huella = turf.polygon([p.anillo as [number, number][]])
    expect(turf.booleanIntersects(huella, lote)).toBe(false)
  }
  const banqueta = turf.buffer(
    turf.lineString(entrada?.andadores[0]?.linea as [number, number][]),
    0.0014,
    {
      units: 'kilometers',
    },
  )
  expect(banqueta && turf.booleanIntersects(banqueta, lote)).toBe(false)
  // Dispone los 59 conjuntos (los tres del campo de golf incluidos): con la suite entera en paralelo pasa de 5 s.
}, 30_000)
