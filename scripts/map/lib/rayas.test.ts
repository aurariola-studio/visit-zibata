import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { ANCHO_DE_RAYA_M, LARGO_DE_RAYA_M, PASO_DE_RAYAS_M, rayasDePaso } from './rayas.ts'

const lado = (a: readonly number[], b: readonly number[]) =>
  Math.hypot((b[0] as number) - (a[0] as number), (b[1] as number) - (a[1] as number))

describe('rayasDePaso', () => {
  it.each([
    [[1, 0], 3],
    [[0, 1], 5],
    [[Math.cos(0.26), Math.sin(0.26)], 4],
    [[-3, 7], 5],
  ] as const)('con la calle en %j da %i rectángulos iguales, sea cual sea el giro', (t, n) => {
    const rayas = rayasDePaso([10, -4], [t[0], t[1]], n)
    expect(rayas).toHaveLength(n)
    for (const r of rayas) {
      expect(r).toHaveLength(5)
      expect(r[4]).toEqual(r[0])
      expect(lado(r[0] as number[], r[1] as number[])).toBeCloseTo(LARGO_DE_RAYA_M, 9)
      expect(lado(r[1] as number[], r[2] as number[])).toBeCloseTo(ANCHO_DE_RAYA_M, 9)
      // Opuestos iguales y esquinas rectas.
      expect(lado(r[2] as number[], r[3] as number[])).toBeCloseTo(LARGO_DE_RAYA_M, 9)
      const [a, b, c] = [r[0], r[1], r[2]] as [Punto, Punto, Punto]
      expect((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])).toBeCloseTo(0, 9)
    }
  })

  it('las rayas quedan a un mismo paso y centradas en el cruce', () => {
    const rayas = rayasDePaso([0, 0], [1, 0], 5)
    const ys = rayas.map((r) => ((r[0] as number[])[1] as number) + ANCHO_DE_RAYA_M / 2)
    for (let i = 1; i < ys.length; i++)
      expect((ys[i] as number) - (ys[i - 1] as number)).toBeCloseTo(PASO_DE_RAYAS_M, 9)
    expect(ys.reduce((s, y) => s + y, 0)).toBeCloseTo(0, 9)
  })
})
