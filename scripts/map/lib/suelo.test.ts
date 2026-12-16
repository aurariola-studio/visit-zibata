import * as turf from '@turf/turf'
import type { Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { sueloDeCondominio } from './suelo.ts'

// Un lote inventado de unos 100 m por lado, con una calle que lo cruza a la mitad y un edificio arriba.
const M = 1 / 111_320
const p = (x: number, y: number): Position => [x * M, y * M]
const caja = (x0: number, y0: number, x1: number, y1: number): Position[] => [
  p(x0, y0),
  p(x1, y0),
  p(x1, y1),
  p(x0, y1),
]
const lote = turf.polygon([[...caja(0, 0, 100, 100), p(0, 0)]])
const calle = turf.lineString([p(-20, 50), p(120, 50)])
const lejana = turf.lineString([p(-20, 300), p(120, 300)])

describe('suelo de un condominio', () => {
  const { banqueta, jardin } = sueloDeCondominio(
    lote,
    [calle, lejana],
    [caja(20, 70, 40, 90)],
    [caja(60, 10, 80, 30)],
  )
  const en = (area: typeof banqueta, x: number, y: number): boolean =>
    area !== null && turf.booleanPointInPolygon(p(x, y), area)

  it('pone banqueta a los dos lados de la calle, sin salirse del lote', () => {
    expect(en(banqueta, 50, 53)).toBe(true)
    expect(en(banqueta, 50, 47)).toBe(true)
    expect(en(banqueta, 50, 58)).toBe(false)
    expect(en(banqueta, 110, 50)).toBe(false)
  })

  it('deja como jardín todo lo demás, y nada sobre la calle, los edificios o los cajones', () => {
    expect(en(jardin, 50, 20)).toBe(true)
    expect(en(jardin, 50, 90)).toBe(true)
    expect(en(jardin, 50, 50)).toBe(false)
    expect(en(jardin, 30, 80)).toBe(false)
    // Ni pegado al edificio, para que la copa de un árbol no lo atraviese.
    expect(en(jardin, 41.5, 80)).toBe(false)
    expect(en(jardin, 70, 20)).toBe(false)
  })

  it('un lote sin calles ni nada encima es todo jardín', () => {
    const solo = sueloDeCondominio(lote, [], [], [])
    expect(solo.banqueta).toBeNull()
    expect(solo.jardin).toBe(lote)
  })
})
