import type { Position } from 'geojson'
import { describe, expect, it } from 'vitest'
import { piezasDeCerca, piezasDeMuro, tramosDeCerca } from './cercas.ts'

const POR_LNG = 104_146
const POR_LAT = 110_574
/** Metros a grados, para escribir las pruebas en metros. */
const g = (puntos: [number, number][]): Position[] =>
  puntos.map(([x, y]) => [x / POR_LNG, y / POR_LAT])
const cuadro = (x0: number, x1: number): Position[] =>
  g([
    [x0, 0],
    [x1, 0],
    [x1, 40],
    [x0, 40],
    [x0, 0],
  ])
const vertices = (tramos: [number, number][][]) => tramos.flat()

describe('malla de obra', () => {
  it('se mete hacia adentro donde el terreno llega a la calle', () => {
    const calle = g([
      [-20, -1],
      [60, -1],
    ])
    const puntos = vertices(tramosDeCerca([cuadro(0, 40)], [calle], [], []))
    expect(Math.min(...puntos.map(([, y]) => y))).toBeGreaterThanOrEqual(4)
  })

  it('deja libre la puerta', () => {
    const puerta = g([
      [15, -3],
      [25, -3],
      [25, 3],
      [15, 3],
      [15, -3],
    ])
    const tramos = tramosDeCerca([cuadro(0, 40)], [], [], [puerta])
    const enLaPuerta = tramos.some((t) =>
      t.slice(1).some(([x, y], i) => {
        const [x0, y0] = t[i] as [number, number]
        return Math.abs(y) < 1 && Math.abs(y0) < 1 && Math.min(x, x0) < 20 && Math.max(x, x0) > 20
      }),
    )
    expect(tramos.length).toBeGreaterThan(0)
    expect(enLaPuerta).toBe(false)
  })

  it('no corre entre dos obras pegadas', () => {
    const puntos = vertices(tramosDeCerca([cuadro(0, 40), cuadro(40, 80)], [], [], []))
    expect(puntos.filter(([x, y]) => Math.abs(x - 40) < 1 && y > 3 && y < 37)).toEqual([])
  })

  it('pone postes, malla y púas por cada tramo', () => {
    const tipos = piezasDeCerca([
      [
        [0, 0],
        [9, 0],
      ],
    ]).map((p) => p.properties.tipo)
    expect(tipos.filter((t) => t === 'malla')).toHaveLength(1)
    // Tubo, dos hilos y cuatro postes.
    expect(tipos.filter((t) => t === 'galvanizado')).toHaveLength(7)
  })
})

it('levanta un muro por cada tramo de la polilínea', () => {
  const piezas = piezasDeMuro([
    [
      [-100.325, 20.685],
      [-100.324, 20.685],
      [-100.324, 20.686],
    ],
  ])
  expect(piezas.map((p) => [p.properties.tipo, p.properties.height])).toEqual([
    ['muro', 2.2],
    ['muro', 2.2],
  ])
})
