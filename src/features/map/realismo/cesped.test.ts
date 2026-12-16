import { describe, expect, it } from 'vitest'
import { crearCesped } from './cesped.ts'

describe('césped moteado', () => {
  const img = crearCesped()

  it('es una imagen RGBA cuadrada completa y con transparencia parcial', () => {
    expect(img.data.length).toBe(img.width * img.height * 4)
    const alfas = Array.from({ length: img.width * img.height }, (_, i) => img.data[i * 4 + 3] ?? 0)
    expect(Math.max(...alfas)).toBeGreaterThan(40)
    expect(Math.min(...alfas)).toBeLessThan(20)
    expect(Math.max(...alfas)).toBeLessThanOrEqual(255)
  })

  it('se repite sin costura: el borde derecho continúa en el izquierdo', () => {
    const alfa = (x: number, y: number) => img.data[(y * img.width + x) * 4 + 3] ?? 0
    for (const y of [0, 80, 200]) {
      expect(Math.abs(alfa(img.width - 1, y) - alfa(0, y))).toBeLessThan(25)
    }
  })

  it('es determinista', () => {
    expect(crearCesped().data).toEqual(img.data)
  })
})
