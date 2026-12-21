import * as turf from '@turf/turf'
import { describe, expect, it } from 'vitest'
import { deLocal } from '../realismo/lib.ts'
import type { Conjunto } from './conjuntos.ts'
import { recortarContraVias } from './recorteDeVias.ts'

type Anillo = [number, number][]
const cuadro = (x0: number, y0: number, x1: number, y1: number): Anillo => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
  [x0, y0],
]
const area = (anillo: Anillo): number => {
  return turf.area(turf.polygon([anillo.map(([x, y]) => deLocal(x, y))]))
}

/** Un terreno de obra (anillos cerrados, como los del conjunto) de 100 x 100 m y una cancha de concreto, en el marco local. */
const conjuntoDePrueba = () =>
  ({
    suelos: [
      { nombre: 'Terreno de obra', superficie: 'obra', anillo: cuadro(0, 0, 100, 100) },
      { nombre: 'Cancha', superficie: 'concreto', anillo: cuadro(10, 10, 20, 20) },
    ],
  }) as unknown as Conjunto

describe('recortarContraVias', () => {
  it('quita del terreno el corredor de la calle con su banqueta y no toca las otras superficies', () => {
    const conjunto = conjuntoDePrueba()
    const antes = area(cuadro(0, 0, 100, 100))
    // Calle de barrio a 2 m del borde oeste: su corredor (7,5 m de cada lado) se come ese borde.
    const linea = [deLocal(2, -50), deLocal(2, 150)]
    recortarContraVias(conjunto, [{ clase: 'residential', unSentido: false, linea }], ['obra'])
    const obra = conjunto.suelos.find((s) => s.superficie === 'obra')
    expect(obra?.nombre).toBe('Terreno de obra')
    expect(conjunto.suelos.find((s) => s.nombre === 'Cancha')?.anillo).toEqual(
      cuadro(10, 10, 20, 20),
    )
    expect(area(obra?.anillo as Anillo)).toBeLessThan(antes * 0.95)
    // Ningún vértice queda a menos de 7,5 m de la calle (x = 2).
    for (const [x] of (obra?.anillo ?? []) as Anillo) expect(x).toBeGreaterThan(9.4)
  })

  it('una calle de un solo sentido deja pasar más terreno que una de doble sentido', () => {
    const linea = [deLocal(2, -50), deLocal(2, 150)]
    const por = (unSentido: boolean) => {
      const conjunto = conjuntoDePrueba()
      recortarContraVias(conjunto, [{ clase: 'tertiary', unSentido, linea }], ['obra'])
      return area(conjunto.suelos.find((s) => s.superficie === 'obra')?.anillo as Anillo)
    }
    expect(por(true)).toBeGreaterThan(por(false))
  })

  it('sin vías no cambia nada', () => {
    const conjunto = conjuntoDePrueba()
    recortarContraVias(conjunto, [], ['obra'])
    expect(conjunto.suelos).toHaveLength(2)
  })
})
