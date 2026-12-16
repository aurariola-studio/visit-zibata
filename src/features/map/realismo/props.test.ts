import { describe, expect, it } from 'vitest'
import { arbolDeCalle, BIBLIOTECA, foodTruck, luminaria, pergola, triangulos } from './props.ts'

describe('biblioteca de modelos', () => {
  it('cada modelo cabe en un presupuesto de triángulos pequeño', () => {
    expect(triangulos(luminaria())).toBeLessThanOrEqual(100)
    expect(triangulos(luminaria(true))).toBeLessThanOrEqual(120)
    expect(triangulos(arbolDeCalle())).toBeLessThanOrEqual(110)
    expect(triangulos(foodTruck())).toBeLessThanOrEqual(260)
    expect(triangulos(pergola())).toBeLessThanOrEqual(320)
  })

  it('tiene un color por vértice y ningún valor inválido', () => {
    for (const hacer of Object.values(BIBLIOTECA)) {
      const m = hacer()
      expect(m.colores.length).toBe(m.posiciones.length)
      expect(m.posiciones.every(Number.isFinite)).toBe(true)
    }
  })

  it('apoya el modelo en el suelo y no lo hunde', () => {
    for (const hacer of Object.values(BIBLIOTECA)) {
      const m = hacer()
      const zs = Array.from(
        { length: m.posiciones.length / 3 },
        (_, i) => m.posiciones[i * 3 + 2] ?? 0,
      )
      expect(Math.min(...zs)).toBeGreaterThanOrEqual(-0.001)
    }
  })

  it('la luminaria mide unos 6 m y el árbol de calle entre 6 y 8 m', () => {
    const alto = (m: ReturnType<typeof luminaria>) =>
      Math.max(
        ...Array.from({ length: m.posiciones.length / 3 }, (_, i) => m.posiciones[i * 3 + 2] ?? 0),
      )
    expect(alto(luminaria())).toBeGreaterThan(6)
    expect(alto(luminaria())).toBeLessThan(7)
    expect(alto(arbolDeCalle())).toBeGreaterThan(6)
    expect(alto(arbolDeCalle())).toBeLessThan(8)
  })
})
