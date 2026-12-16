import { describe, expect, it } from 'vitest'
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponerLocal } from './local.ts'

const EJE: [Punto, Punto] = [
  [100, 50],
  [100, 80],
]

describe('un negocio con edificio propio', () => {
  it('queda centrado en el primer punto y mira al segundo, con las medidas de su modelo', () => {
    const edificio = disponerLocal(EJE, [], 0).edificios[0]
    const esquinas = edificio?.anillo.slice(0, -1) ?? []
    const xs = esquinas.map((p) => p[0])
    const ys = esquinas.map((p) => p[1])
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(ANCHO_DE_MODELO[0] as number)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(FONDO_DE_MODELO[0] as number)
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(100)
    expect(edificio?.ala?.mira).toEqual([0, 1])
    expect(edificio?.ala?.frente[1]).toBeCloseTo(50 + (FONDO_DE_MODELO[0] as number) / 2)
  })

  it('falla si una calle lo pisa', () => {
    const calle: Punto[] = [
      [80, 50],
      [120, 50],
    ]
    expect(() => disponerLocal(EJE, [calle], 0)).toThrow(/calle/)
  })
})
