import { readFileSync } from 'node:fs'
import * as turf from '@turf/turf'
import { expect, it } from 'vitest'
import { ALTURA_ESCULTURA_M } from '../../../src/features/map/realismo/escultura.ts'
import { TOTEM_AMARILLO, TOTEM_MORADO, TOTEM_NARANJA } from './totem.ts'
import { disponerTotemsDiscovery } from './totemsdiscovery.ts'

it.each([
  ['amarillo', TOTEM_AMARILLO],
  ['naranja', TOTEM_NARANJA],
  ['morado', TOTEM_MORADO],
])('el tótem %s sube sin huecos hasta la altura de todas las esculturas', (_, bandas) => {
  let alto = 0
  for (const [desde, hasta] of bandas) {
    expect(desde).toBeCloseTo(alto, 6)
    expect(hasta).toBeGreaterThan(desde)
    alto = hasta
  }
  expect(alto).toBeCloseTo(ALTURA_ESCULTURA_M, 6)
})

it('el naranja y el morado quedan en su sitio, cada uno con su color y su despeje', () => {
  const c = disponerTotemsDiscovery([
    [0, 0],
    [84, 1],
  ])
  const de = (tipo: string) => (c.elevadas ?? []).filter((e) => e.tipo === tipo)
  expect(de('naranja').length).toBe(TOTEM_NARANJA.length)
  expect(de('morado').length).toBe(TOTEM_MORADO.length)
  for (const e of de('naranja')) for (const [x] of e.anillo) expect(Math.abs(x)).toBeLessThan(2)
  for (const e of de('morado')) for (const [x] of e.anillo) expect(Math.abs(x - 84)).toBeLessThan(2)
  expect(c.despejado?.length).toBe(2)
})

it('los dos tótems quedan sobre el pasto con margen, y el pasto y el bosque no se encaman', () => {
  const datos = JSON.parse(
    readFileSync(
      new URL('../../../data/geographic/volumenes-propios.json', import.meta.url),
      'utf8',
    ),
  ) as {
    parques: { id: string; anillo: [number, number][] }[]
    bosques: { id: string; anillo: [number, number][] }[]
  }
  const pasto = turf.polygon([datos.parques.find((p) => p.id === 'discovery-pasto')?.anillo ?? []])
  const bosque = turf.polygon([
    datos.bosques.find((b) => b.id === 'discovery-bosque')?.anillo ?? [],
  ])
  const eje =
    (
      JSON.parse(
        readFileSync(new URL('../../../data/geographic/conjuntos.json', import.meta.url), 'utf8'),
      ) as { conjuntos: { id: string; eje: [number, number][] }[] }
    ).conjuntos.find((c) => c.id === 'totems-discovery')?.eje ?? []
  expect(eje.length).toBe(2)
  for (const sitio of eje) {
    expect(turf.booleanPointInPolygon(sitio, pasto)).toBe(true)
    // Al menos 6 m hasta el borde del pasto: el tótem no queda en la orilla donde empieza el monte.
    expect(
      turf.pointToLineDistance(sitio, turf.lineString(pasto.geometry.coordinates[0] ?? []), {
        units: 'meters',
      }),
    ).toBeGreaterThan(6)
  }
  const encimado = turf.intersect(turf.featureCollection([pasto, bosque]))
  expect(encimado ? turf.area(encimado) : 0).toBeLessThan(5)
})
