import * as turf from '@turf/turf'
import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { disponerHeb } from './heb.ts'
import { piezasDePergola } from './pergolas.ts'
import { aLngLat } from './zonasCasas.ts'

/** Marco (a, b) = (x, y): a al oriente, b al norte. */
const eje: [Punto, Punto] = [
  [0, 0],
  [10, 0],
]
const conjunto = disponerHeb(eje)

describe('H-E-B', () => {
  it('arma la tienda con seis franjas de cajones, cada una con dos velarias', () => {
    expect(conjunto.edificios).toHaveLength(1)
    expect(conjunto.suelos.filter((s) => s.superficie === 'estacionamiento')).toHaveLength(6)
    expect(conjunto.pergolas.filter((p) => p.lona)).toHaveLength(12)
  })

  it('las dos velarias de una franja tienen las columnas solo por fuera', () => {
    const centro = (anillo: number[][]): Punto => {
      const p = anillo.slice(0, -1)
      const media = (k: number) => p.reduce((s, q) => s + (q[k] as number), 0) / p.length
      return [media(0), media(1)]
    }
    for (let i = 0; i < conjunto.pergolas.length; i += 2) {
      const par = conjunto.pergolas.slice(i, i + 2).map((p) => aLngLat(p.anillo))
      const [uno, otro] = par.map(centro) as [Punto, Punto]
      const medio: Punto = [(uno[0] + otro[0]) / 2, (uno[1] + otro[1]) / 2]
      for (const anillo of par) {
        const c = centro(anillo)
        const columnas = piezasDePergola(anillo, true).filter(
          (p) => p.properties.tipo === 'columna',
        )
        expect(columnas.length).toBeGreaterThan(1)
        const lona = piezasDePergola(anillo, true)[0]
        expect(columnas.every((p) => p.properties.height === lona?.properties.base)).toBe(true)
        for (const columna of columnas) {
          const q = centro(columna.geometry.coordinates[0] as number[][])
          // Del centro de la velaria, la columna queda hacia el lado contrario al centro de la franja.
          expect(
            (q[0] - c[0]) * (c[0] - medio[0]) + (q[1] - c[1]) * (c[1] - medio[1]),
          ).toBeGreaterThan(0)
        }
      }
    }
  })

  it('la tienda mira al oriente, hacia su estacionamiento', () => {
    expect(conjunto.edificios[0]?.ala?.mira).toEqual([1, 0])
  })

  it('una velaria es una cubierta de lona sobre columnas, no una losa', () => {
    const tipos = piezasDePergola(aLngLat(conjunto.pergolas[0]?.anillo ?? []), true).map(
      (p) => p.properties.tipo,
    )
    expect(tipos.filter((t) => t === 'lona')).toHaveLength(1)
    expect(tipos).not.toContain('losa')
    expect(tipos).toContain('columna')
  })

  it('las hileras de árboles quedan fuera del pavimento y de los cajones', () => {
    expect(conjunto.arboles.length).toBeGreaterThan(0)
    for (const suelo of conjunto.suelos) {
      const area = turf.polygon([[...suelo.anillo, suelo.anillo[0] as Punto]])
      expect(conjunto.arboles.filter((a) => turf.booleanPointInPolygon(a, area))).toEqual([])
    }
  })

  it('una calle que cruza un estacionamiento hace fallar el armado', () => {
    expect(() =>
      disponerHeb(eje, [
        [
          [50, -34],
          [140, -34],
        ],
      ]),
    ).toThrow(/pisa/)
  })
})
