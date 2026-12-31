import { describe, expect, it } from 'vitest'
import { crearCesped, crearTierra } from './cesped.ts'

describe('tierra de obra', () => {
  const img = crearTierra()

  it('es una imagen RGBA cuadrada de 512 px, sin costura y determinista', () => {
    expect([img.width, img.height]).toEqual([512, 512])
    expect(img.data.length).toBe(512 * 512 * 4)
    const alfa = (x: number, y: number) => img.data[(y * img.width + x) * 4 + 3] ?? 0
    for (const y of [0, 100, 300])
      expect(Math.abs(alfa(img.width - 1, y) - alfa(0, y))).toBeLessThan(40)
    expect(crearTierra().data).toEqual(img.data)
  })

  it('no tiene una mancha grande que delate el patrón: todos los cuartos pesan casi igual', () => {
    const medio = img.width / 2
    const suma = (x0: number, y0: number) => {
      let total = 0
      for (let y = y0; y < y0 + medio; y++)
        for (let x = x0; x < x0 + medio; x++) total += img.data[(y * img.width + x) * 4 + 3] ?? 0
      return total / (medio * medio)
    }
    const cuartos = [suma(0, 0), suma(medio, 0), suma(0, medio), suma(medio, medio)]
    expect(Math.max(...cuartos) - Math.min(...cuartos)).toBeLessThan(12)
  })
})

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
