import { describe, expect, it } from 'vitest'
import { type Punto, puntoEnPoligono } from './casas.ts'
import { disponerZielo } from './zielo.ts'
import { seMontanPoligonos } from './zuri.ts'

const EJE: [Punto, Punto] = [
  [0, 0],
  [100, 0],
]

describe('disponerZielo', () => {
  const { edificios, suelos, arboles } = disponerZielo(EJE)
  const campos = suelos.filter((s) => s.superficie === 'estacionamiento')

  it('es un solo edificio: las bahías van pegadas de punta a punta, también la del pasillo', () => {
    const bahias = edificios.filter((e) => e.nombre.includes('bahía'))
    expect(bahias).toHaveLength(11)
    for (const [i, e] of bahias.slice(1).entries())
      expect(e.anillo[0]?.[0]).toBeCloseTo(bahias[i]?.anillo[1]?.[0] ?? Number.NaN)
  })

  it('el letrero y el almacén quedan sueltos al poniente, fuera de los cajones', () => {
    const anexos = edificios.filter((e) => !e.nombre.includes('bahía'))
    expect(anexos.map((e) => e.nombre)).toEqual(['Letrero', 'Almacén'])
    for (const e of anexos) for (const [a] of e.anillo) expect(a).toBeLessThan(-55)
  })

  it('cada franja de cajones tiene cuatro esquinas y no se monta sobre otra ni sobre un edificio', () => {
    expect(campos).toHaveLength(10)
    for (const [i, campo] of campos.entries()) {
      // Sin rumbo, solo un cuadrilátero lleva rayas.
      expect(campo.anillo).toHaveLength(5)
      for (const otro of [...campos.slice(i + 1), ...edificios])
        expect(
          seMontanPoligonos(campo.anillo, otro.anillo),
          `${campo.nombre} y ${otro.nombre}`,
        ).toBe(false)
    }
  })

  it('ningún árbol cae en un cajón ni dentro de un edificio', () => {
    for (const [x, y] of arboles)
      for (const p of [...campos, ...edificios]) expect(puntoEnPoligono(x, y, p.anillo)).toBe(false)
  })

  it('falla si una calle cruza una pieza', () => {
    const calle = [
      [-60, -7],
      [60, -7],
    ] as [number, number][]
    expect(() => disponerZielo(EJE, [calle])).toThrow(/calle/)
  })
})
