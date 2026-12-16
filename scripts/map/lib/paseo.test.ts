import { describe, expect, it } from 'vitest'
import {
  ANCHO_DE_MODELO,
  FONDO_DE_MODELO,
} from '../../../src/features/map/realismo/casasModelos.ts'
import type { Punto } from './casas.ts'
import { disponerPaseo } from './paseo.ts'

/** Marco (a, b) = (x, y): el frente corre a lo largo de x. */
const eje: [Punto, Punto] = [
  [0, 0],
  [10, 0],
]
const conjunto = disponerPaseo(eje)

describe('Paseo Zibatá', () => {
  it('arma dos pabellones frente a frente, tres edificios de bahías, el OXXO, sus zonas peatonales y cuatro estacionamientos', () => {
    expect(conjunto.edificios.filter((e) => e.modelo === 0)).toHaveLength(2)
    expect(conjunto.edificios.filter((e) => e.modelo === 1)).toHaveLength(19)
    expect(conjunto.edificios.filter((e) => e.modelo === 2)).toHaveLength(1)
    expect(conjunto.suelos.filter((s) => s.superficie === 'concreto')).toHaveLength(6)
    expect(conjunto.suelos.filter((s) => s.superficie === 'estacionamiento')).toHaveLength(4)
  })

  it('los dos pabellones se miran: el del poniente mira al oriente y el reflejo, al revés', () => {
    const [poniente, oriente] = conjunto.edificios.filter((e) => e.modelo === 0)
    expect(poniente?.ala?.mira).toEqual([-1, 0])
    expect(oriente?.ala?.mira).toEqual([1, 0])
    expect(oriente?.ala?.espejo).toBe(true)
  })

  it('ninguna pieza se estira más de lo que admite casas.bin (ancho 0,5 a 1,5, fondo hasta 2,55)', () => {
    for (const e of conjunto.edificios) {
      const i = 24 + (e.modelo ?? 0)
      const ancho = (e.ala?.largo ?? 0) / (ANCHO_DE_MODELO[i] as number)
      const fondo = (e.ala?.fondo ?? 0) / (FONDO_DE_MODELO[i] as number)
      expect(ancho, e.nombre).toBeGreaterThanOrEqual(0.5)
      expect(ancho, e.nombre).toBeLessThanOrEqual(1.5)
      expect(fondo, e.nombre).toBeLessThanOrEqual(2.55)
    }
  })

  it('una calle de servicio que cruza una pieza hace fallar el armado', () => {
    expect(() =>
      disponerPaseo(eje, [
        [
          [0, 30],
          [100, 30],
        ],
      ]),
    ).toThrow(/calle/)
  })
})
