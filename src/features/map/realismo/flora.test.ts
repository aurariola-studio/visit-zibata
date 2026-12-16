import { describe, expect, it } from 'vitest'
import { PASO_ARBOL } from '../../../../scripts/map/lib/conjuntos.ts'
import { DE_CONJUNTO } from '../../../../scripts/map/lib/trees.ts'
import { type Especie, FLORA, type Planta, tallaDe } from './flora.ts'
import { FLOATS_DE_PLANTA, mallaDePlanta } from './floraMallas.ts'
import { PISO } from './medidas.ts'

const todas = Object.entries(FLORA) as [Especie, Planta][]
const arboles = todas.filter(([, p]) => p.clase === 'arbol')

describe('catálogo de plantas', () => {
  it.each(arboles)('%s llega como mínimo a 1½ pisos y como máximo a 3', (_, planta) => {
    expect(planta.altura[0]).toBeGreaterThanOrEqual(1.5 * PISO)
    expect(planta.altura[1]).toBeLessThanOrEqual(3 * PISO)
  })

  // Más ancha que alta, una mata baja se leía como piedra.
  it('ninguna mata es más ancha que alta por mucho', () => {
    for (const [, p] of todas.filter(([, p]) => p.forma === 'mata'))
      expect(p.altura[0]).toBeGreaterThanOrEqual(1.3 * p.radio[0])
  })

  it('la talla grande es la que menos sale', () => {
    const tallas = Array.from({ length: 1000 }, (_, i) => tallaDe(i / 1000))
    const de = (t: number) => tallas.filter((x) => x === t).length
    expect(de(1)).toBeLessThan(de(0.45))
    expect(de(1)).toBeLessThan(de(0))
  })

  it('las copas de un conjunto no se montan ni tapan con especies altas', () => {
    for (const especie of DE_CONJUNTO) {
      expect(2 * FLORA[especie].radio[1]).toBeLessThanOrEqual(PASO_ARBOL)
      expect(FLORA[especie].altura[1]).toBeLessThanOrEqual(2 * PISO)
    }
  })

  // La altura que se ve es la del dato: la malla llega casi a 1 y nunca lo pasa.
  it.each(todas)('la malla de %s cabe en su altura en los tres niveles', (_, planta) => {
    for (const nivel of [0, 1, 2] as const) {
      const m = mallaDePlanta(planta, nivel)
      expect(m.length).toBeGreaterThan(0)
      expect((m.length / FLOATS_DE_PLANTA) % 3).toBe(0)
      let alto = 0
      let ancho = 0
      for (let i = 0; i < m.length; i += FLOATS_DE_PLANTA) {
        alto = Math.max(alto, m[i + 2] as number)
        ancho = Math.max(ancho, Math.hypot(m[i] as number, m[i + 1] as number))
        expect(m[i + 2]).toBeGreaterThanOrEqual(0)
      }
      expect(alto).toBeLessThanOrEqual(1)
      expect(alto).toBeGreaterThan(planta.clase === 'arbol' ? 0.9 : 0.75)
      expect(ancho).toBeLessThanOrEqual(1.35)
    }
  })
})
