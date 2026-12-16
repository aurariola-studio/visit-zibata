import { readFileSync } from 'node:fs'
import * as turf from '@turf/turf'
import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { disponerGolf } from './golf.ts'

// Mismo marco que la entrada de conjuntos.json: origen lng -100,3395, lat 20,68.
const conjunto = disponerGolf([
  [0, 0],
  [100, 0],
])
const pavimento = conjunto.suelos.filter((s) => s.nombre.startsWith('Paseo peatonal'))
const METROS = 111_195
const poligono = (anillo: readonly Punto[]) =>
  turf.polygon([anillo.map(([x, y]) => [x / METROS, y / METROS])])

describe('entrada del campo de golf', () => {
  it('pavimenta con un solo contorno, sin piezas sueltas ni huecos', () => {
    expect(pavimento).toHaveLength(1)
  })

  it('no se mete en los edificios más allá del borde del patio', () => {
    for (const e of conjunto.edificios) {
      const comun = turf.intersect(
        turf.featureCollection([poligono(pavimento[0]?.anillo ?? []), poligono(e.anillo)]),
      )
      // turf.area mide sobre la esfera: junto al ecuador un grado son METROS, así que sale en m2.
      expect(comun ? turf.area(comun) : 0, e.nombre).toBeLessThan(6)
    }
  })

  it('ningún tramo del sendero recortado pisa el pavimento', () => {
    const { vias } = JSON.parse(readFileSync('data/geographic/volumenes-propios.json', 'utf8')) as {
      vias: { id: string; linea: [number, number][] }[]
    }
    const tramos = vias.filter((v) => v.id.startsWith('golf-sendero-'))
    expect(tramos).toHaveLength(2)
    const area = poligono(pavimento[0]?.anillo ?? [])
    for (const { id, linea } of tramos) {
      const enPlano = linea.map(([lng, lat]) => [
        ((lng + 100.3395) * 104_146) / METROS,
        ((lat - 20.68) * 110_574) / METROS,
      ])
      expect(turf.booleanDisjoint(turf.lineString(enPlano), area), id).toBe(true)
    }
  })
})
