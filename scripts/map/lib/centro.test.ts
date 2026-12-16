import { describe, expect, it } from 'vitest'
import { disponerCentro, disponerNwl } from './centro.ts'
import { seMontanPoligonos } from './zuri.ts'

const EJE = [
  [0, 0],
  [10, 0],
] as const

describe('Centro Zibatá y Colegio NWL', () => {
  const plaza = disponerCentro([[...EJE[0]], [...EJE[1]]])
  const colegio = disponerNwl([[...EJE[0]], [...EJE[1]]])

  it('ningún edificio se monta sobre otro', () => {
    // Un centímetro hacia adentro: las bahías van pegadas y compartir pared no es montarse.
    const edificios = [...plaza.edificios, ...colegio.edificios].filter((e) => e.nombre !== 'Torre')
    const adentro = edificios.map((e) => {
      const cx = e.anillo.slice(0, -1).reduce((s, p) => s + p[0] / 4, 0)
      const cy = e.anillo.slice(0, -1).reduce((s, p) => s + p[1] / 4, 0)
      return e.anillo.map(([x, y]): [number, number] => [
        x - Math.sign(x - cx) * 0.01,
        y - Math.sign(y - cy) * 0.01,
      ])
    })
    adentro.forEach((a, i) => {
      adentro.slice(i + 1).forEach((b, k) => {
        expect(seMontanPoligonos(a, b), `${edificios[i]?.nombre} y ${i + k + 1}`).toBe(false)
      })
    })
  })

  it('ningún suelo de la plaza se mete bajo el colegio', () => {
    const edificio = colegio.edificios[0]?.anillo ?? []
    for (const s of plaza.suelos)
      expect(seMontanPoligonos(s.anillo, edificio), s.nombre).toBe(false)
  })

  it('una calle que cruza el estacionamiento detiene la construcción', () => {
    expect(() =>
      disponerCentro(
        [[...EJE[0]], [...EJE[1]]],
        [
          [
            [30, -45],
            [30, -20],
          ],
        ],
      ),
    ).toThrow('una calle pisa')
  })
})
