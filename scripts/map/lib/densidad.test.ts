import { describe, expect, it } from 'vitest'
import { luminanciaDe, luminanciaEn, percentil, probabilidadDeArbolado } from './densidad.ts'

describe('densidad de arbolado', () => {
  it('el verde oscuro planta siempre y el claro solo el mínimo', () => {
    expect(probabilidadDeArbolado(40, 100, 60, 0.15)).toBe(1)
    expect(probabilidadDeArbolado(120, 100, 60, 0.15)).toBe(0.15)
    const medio = probabilidadDeArbolado(80, 100, 60, 0.15)
    expect(medio).toBeGreaterThan(0.15)
    expect(medio).toBeLessThan(1)
  })

  it('muestrea la luminancia con interpolación bilineal en el centro de un píxel', () => {
    const luz = luminanciaDe([0, 0, 0, 255, 255, 255, 0, 0, 0, 255, 255, 255], 2, 2)
    const ventana = { x0: 0, y0: 0, rx: 10, ry: -10, width: 2, height: 2 }
    const aUtm = (p: number[]): [number, number] => [p[0] ?? 0, p[1] ?? 0]
    expect(luminanciaEn(luz, ventana, aUtm, [5, -5])).toBeCloseTo(0, 5)
    expect(luminanciaEn(luz, ventana, aUtm, [15, -5])).toBeCloseTo(255, 5)
    expect(luminanciaEn(luz, ventana, aUtm, [10, -5])).toBeCloseTo(127.5, 1)
  })

  it('percentil toma el valor ordenado en esa fracción', () => {
    expect(percentil([5, 1, 3, 2, 4], 0.5)).toBe(3)
  })
})
