import { expect, it } from 'vitest'
import { bardaAlrededor, SETO_A_M, tramoComoAnillo } from './barda.ts'
import type { Punto } from './casas.ts'

// Un cuadrado de 100 m que gira a la izquierda: afuera queda a la derecha del recorrido.
const CUADRADO: Punto[] = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
]

it('rodea todo el perímetro y deja el seto por fuera', () => {
  const b = bardaAlrededor(CUADRADO, [])
  expect(b.tramos).toHaveLength(4)
  expect(b.matas.length).toBeGreaterThan(150)
  for (const [x, y] of b.matas) {
    const fuera =
      x < -SETO_A_M + 0.4 ||
      x > 100 + SETO_A_M - 0.4 ||
      y < -SETO_A_M + 0.4 ||
      y > 100 + SETO_A_M - 0.4
    expect(fuera).toBe(true)
  }
})

it('la orientación del perímetro no cambia de lado el seto', () => {
  const al_reves = bardaAlrededor([...CUADRADO].reverse(), [])
  for (const [x, y] of al_reves.matas) expect(x < 0 || x > 100 || y < 0 || y > 100).toBe(true)
})

it('se abre en las puertas: ni barda ni mata dentro de ellas', () => {
  const puerta = [40, -5, 60, 5] as const
  const b = bardaAlrededor(CUADRADO, [puerta])
  const dentro = ([x, y]: Punto): boolean => x >= 40 && x <= 60 && y >= -5 && y <= 5
  for (const [a, c] of b.tramos) {
    expect(dentro(a)).toBe(false)
    expect(dentro(c)).toBe(false)
  }
  expect(b.matas.some(dentro)).toBe(false)
  // El lado sur quedó partido en dos tramos con el hueco al medio.
  const sur = b.tramos.filter(([a, c]) => a[1] === 0 && c[1] === 0)
  expect(sur).toHaveLength(2)
  expect(Math.max(...sur.map(([a, c]) => Math.max(a[0], c[0])))).toBeGreaterThan(95)
})

it('un tramo es un rectángulo de ese grosor y alargarlo cierra las esquinas', () => {
  const r = tramoComoAnillo([0, 0], [10, 0], 0.2, 0.1)
  expect(r).toHaveLength(4)
  expect(Math.min(...r.map((p) => p[0]))).toBeCloseTo(-0.1)
  expect(Math.max(...r.map((p) => p[0]))).toBeCloseTo(10.1)
  expect(Math.max(...r.map((p) => p[1])) - Math.min(...r.map((p) => p[1]))).toBeCloseTo(0.2)
})

it('descarta los sitios del seto que el predicado rechaza', () => {
  const todos = bardaAlrededor(CUADRADO, [])
  const sinEste = bardaAlrededor(CUADRADO, [], ([x]) => x < 100)
  expect(sinEste.matas.length).toBeLessThan(todos.matas.length)
  expect(sinEste.matas.every(([x]) => x < 100)).toBe(true)
})
