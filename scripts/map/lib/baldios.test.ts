import * as turf from '@turf/turf'
import type { Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { baldios } from './baldios.ts'

// Terreno inventado: dos condominios con 40 m libres en medio, una calle que cruza y una casa suelta.
const M = 1 / 111_320
const p = (x: number, y: number): Position => [x * M, y * M]
const caja = (x0: number, y0: number, x1: number, y1: number) =>
  turf.polygon([[p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), p(x0, y0)]])

describe('baldíos', () => {
  const lotes = [caja(0, 0, 100, 100), caja(140, 0, 240, 100)]
  const calle = turf.lineString([p(-100, 50), p(340, 50)])
  const casa = caja(112, 75, 128, 90)
  const libres = baldios(lotes, caja(-500, -500, 500, 120), [calle], [casa], [])
  const hay = (x: number, y: number): boolean =>
    libres.some((area) => turf.booleanPointInPolygon(p(x, y), area))

  it('rellena lo que queda libre entre dos condominios', () => {
    expect(hay(120, 20)).toBe(true)
  })

  it('no pisa los lotes, las calles ni las construcciones, y no se aleja', () => {
    expect(hay(50, 20)).toBe(false)
    expect(hay(120, 50)).toBe(false)
    expect(hay(120, 82)).toBe(false)
    expect(hay(120, -200)).toBe(false)
  })

  it('no pinta el campo que rodea a un solo condominio', () => {
    expect(hay(-20, 20)).toBe(false)
    expect(hay(260, 20)).toBe(false)
  })

  it('no sale del límite', () => {
    expect(hay(50, 135)).toBe(false)
  })

  it('sin condominios no hay nada que rellenar', () => {
    expect(baldios([], caja(-500, -500, 500, 500), [], [], [])).toEqual([])
  })
})
