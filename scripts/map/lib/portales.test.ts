import { describe, expect, it } from 'vitest'
import { ANCHO_DE_MODELO, crearModelos } from '../../../src/features/map/realismo/casasModelos.ts'
import { edificioDePortal, PORTALES } from './portales.ts'

describe('portales de entrada', () => {
  it('cada zona con portal trae un edificio con el modelo y la medida de casas.bin', () => {
    const modelos = crearModelos()
    const usados = new Set<number>()
    for (const zona of Object.keys(PORTALES)) {
      const e = edificioDePortal(zona)
      expect(e, zona).toBeDefined()
      const portal = e as NonNullable<typeof e>
      expect(portal.anillo).toHaveLength(5)
      expect(modelos[portal.modelo], zona).toBeDefined()
      expect(portal.ala?.largo).toBe(ANCHO_DE_MODELO[portal.modelo])
      // La mira es un vector unitario.
      expect(Math.hypot(...((portal.ala?.mira ?? [0, 0]) as [number, number]))).toBeCloseTo(1, 2)
      usados.add(portal.modelo)
    }
    expect(usados.size).toBe(Object.keys(PORTALES).length)
  })

  it('una zona sin portal no devuelve nada', () => {
    expect(edificioDePortal('no-existe')).toBeUndefined()
  })
})
