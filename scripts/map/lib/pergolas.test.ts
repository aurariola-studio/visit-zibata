import { expect, it } from 'vitest'
import { ALTO_COLUMNA, ALTO_LOSA, piezasDePergola } from './pergolas.ts'

const L = 100000
const anillo = [
  [0, 0],
  [(10 / L) * 0.96, 0],
  [(10 / L) * 0.96, 5 / 110700],
  [0, 5 / 110700],
  [0, 0],
]

it('una pérgola rectangular da una losa elevada y columnas desde el suelo', () => {
  const piezas = piezasDePergola(anillo)
  const losas = piezas.filter((p) => p.properties.tipo === 'losa')
  const columnas = piezas.filter((p) => p.properties.tipo === 'columna')
  expect(losas.length).toBe(1)
  expect(losas[0]?.properties.base).toBe(ALTO_COLUMNA)
  expect(losas[0]?.properties.height).toBe(ALTO_LOSA)
  expect(columnas.length).toBeGreaterThanOrEqual(4)
  for (const c of columnas) {
    expect(c.properties.base).toBe(0)
    expect(c.properties.height).toBe(ALTO_COLUMNA)
  }
})

it('una forma que no es rectángulo no produce piezas', () => {
  expect(
    piezasDePergola([
      [0, 0],
      [1, 0],
      [0, 1],
      [0, 0],
    ]),
  ).toEqual([])
})
