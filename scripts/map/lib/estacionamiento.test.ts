import * as turf from '@turf/turf'
import { describe, expect, it } from 'vitest'
import { trazarEstacionamiento } from './estacionamiento.ts'

const K = 111_320
const LAT = 20.68
/** Un punto [lng, lat] a (x, y) metros del origen. */
const m = (x: number, y: number): [number, number] => [
  -100.3 + x / (K * Math.cos((LAT * Math.PI) / 180)),
  LAT + y / K,
]
const lote = (...puntos: [number, number][]) => [
  ...puntos.map(([x, y]) => m(x, y)),
  m(...(puntos[0] as [number, number])),
]

const rectangulo = lote([0, 0], [60, 0], [60, 30], [0, 30])
const ele = lote([0, 0], [50, 0], [50, 18], [24, 18], [24, 40], [0, 40])

const dentro = (anillo: number[][], puntos: number[][]) => {
  const area = turf.buffer(turf.polygon([anillo]), 0.1, { units: 'meters' })
  return puntos.every((p) => turf.booleanPointInPolygon(p, area as never))
}

describe('trazado de estacionamientos', () => {
  it('llena un lote amplio: más de 50 cajones en 60 x 30 m', () => {
    expect(trazarEstacionamiento(rectangulo).cajones).toBeGreaterThan(50)
  })

  it('todo lo que traza cae dentro del lote, también si es una L', () => {
    for (const anillo of [rectangulo, ele]) {
      const t = trazarEstacionamiento(anillo)
      expect(t.cajones).toBeGreaterThan(30)
      expect(
        dentro(anillo, [...t.lineas.flat(), ...t.islas.flat(), ...t.arboles, ...t.arbustos]),
      ).toBe(true)
    }
  })

  it('un lote poco profundo (14,3 m) no deja una franja sin llenar: pasillo, hilera y cajones en cordón', () => {
    const t = trazarEstacionamiento(lote([0, 0], [60, 0], [60, 14.3], [0, 14.3]))
    expect(t.cajones).toBeGreaterThanOrEqual(24)
  })

  it('un lote donde no cabe una hilera queda sin trazo', () => {
    expect(trazarEstacionamiento(lote([0, 0], [8, 0], [8, 6], [0, 6]))).toMatchObject({
      cajones: 0,
      lineas: [],
      islas: [],
    })
  })

  it('de cada acceso sale una calle libre de cajones que cruza todo el lote', () => {
    const anillo = lote([0, 0], [100, 0], [100, 14.3], [0, 14.3])
    const accesos = [m(30, 0), m(75, 0)]
    const sin = trazarEstacionamiento(anillo, 0)
    const con = trazarEstacionamiento(anillo, 0, { accesos })
    // Las calles ocupan unos 13 m de los 100 y se pierden cajones, pero no más de la cuarta parte.
    expect(con.cajones).toBeLessThan(sin.cajones)
    expect(con.cajones).toBeGreaterThan(sin.cajones * 0.7)
    // Ninguna línea de cajón cruza la franja de 6,5 m de cada acceso, salvo el eje de la propia calle.
    for (const [x] of [[30], [75]] as const) {
      const [lng0, lng1] = [m(x - 3.1, 0)[0], m(x + 3.1, 0)[0]]
      const cruzan = con.lineas.filter((l) =>
        l.some((p) => (p[0] ?? 0) > lng0 && (p[0] ?? 0) < lng1),
      )
      // El eje de la calle es lo único que queda dentro (una línea recta de lado a lado del lote).
      expect(cruzan.length).toBeLessThanOrEqual(1)
    }
  })

  it('los cajones esquivan un hueco, como una torre dentro del lote', () => {
    const anillo = lote([0, 0], [60, 0], [60, 30], [0, 30])
    const hueco = lote([28, 12], [32, 12], [32, 16], [28, 16])
    const t = trazarEstacionamiento(anillo, 0, { huecos: [hueco] })
    const area = turf.polygon([hueco])
    expect(t.lineas.flat().some((p) => turf.booleanPointInPolygon(p, area))).toBe(false)
    expect(t.cajones).toBeGreaterThan(40)
  })

  it('es determinista', () => {
    const otro = lote([0, 0], [41, 0], [41, 27], [0, 27])
    expect(trazarEstacionamiento(otro)).toEqual(trazarEstacionamiento([...otro]))
  })

  it('con rumboFijo las hileras siguen el giro dado y no el lado más cercano al primer acceso', () => {
    // Un lote cuyo borde corto, donde está el acceso, corre a 90 grados; las hileras deben quedar a 0.
    const accesos = [m(0, 15)]
    const libre = trazarEstacionamiento(rectangulo, 0, { accesos })
    const fijo = trazarEstacionamiento(rectangulo, 0, { accesos, rumboFijo: true })
    expect(libre.rumbo % 180).toBe(90)
    expect(fijo.rumbo % 180).toBe(0)
    expect(fijo.cajones).toBeGreaterThan(0)
  })
})
