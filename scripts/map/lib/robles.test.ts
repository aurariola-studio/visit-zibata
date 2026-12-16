import { describe, expect, it } from 'vitest'
import type { Punto } from './casas.ts'
import { distancia } from './conjuntos.ts'
import { callesDeRobles, disponerRobles } from './robles.ts'

/** El tramo suroeste del circuito y las dos calles largas, en metros locales (como en OpenStreetMap, 1495398381). */
const eje: [Punto, Punto] = [
  [0, 0],
  [99.3, -68.9],
]
const calles: Punto[][] = [
  [
    [0, 0],
    [99.3, -68.9],
  ],
  [
    [125, -30],
    [26.5, 38.2],
  ],
]

describe('disponerRobles', () => {
  const c = disponerRobles(eje, [...calles])
  const casas = c.edificios.filter((e) => e.nombre !== 'Casa club')

  it('pone cuatro hileras de casas y una casa club con su alberca', () => {
    expect(casas.length).toBeGreaterThan(55)
    expect(c.edificios.filter((e) => e.nombre === 'Casa club')).toHaveLength(1)
    // La hilera sureste, por fuera de la calle corta, y el arbolado chico del hueco central.
    expect(
      casas.filter((e) => e.nombre.startsWith('Hilera sureste')).length,
    ).toBeGreaterThanOrEqual(9)
    expect(c.arboles.length).toBeGreaterThan(5)
    expect(c.suelos.map((s) => s.superficie)).toEqual(['concreto', 'agua'])
    // Las cuatro tipologías aparecen, y la casa club usa la quinta.
    expect(new Set(casas.map((e) => e.modelo))).toEqual(new Set([0, 1, 2, 3]))
    expect(c.edificios.find((e) => e.nombre === 'Casa club')?.modelo).toBe(4)
  })

  it('las casas miran a la calle de su hilera y quedan a 4 m o más de toda calle', () => {
    for (const e of casas) {
      const { frente, mira } = e.ala as NonNullable<typeof e.ala>
      // El punto a 3 m delante del frente cae más cerca de una calle que el punto a 3 m detrás.
      const delante: Punto = [frente[0] + mira[0] * 3, frente[1] + mira[1] * 3]
      const detras: Punto = [frente[0] - mira[0] * 3, frente[1] - mira[1] * 3]
      const d = (p: Punto) => Math.min(...calles.map((l) => distancia(p, l)))
      expect(d(delante)).toBeLessThan(d(detras))
      for (const p of e.anillo) for (const l of calles) expect(distancia(p, l)).toBeGreaterThan(3.9)
    }
  })

  it('ninguna casa se monta sobre otra', () => {
    // Eje de separación entre dos rectángulos girados: basta mirar las normales de sus lados.
    const separados = (a: Punto[], b: Punto[]): boolean => {
      for (const r of [a, b]) {
        for (let i = 0; i < 4; i++) {
          const [p, q] = [r[i] as Punto, r[i + 1] as Punto]
          const n: Punto = [q[1] - p[1], p[0] - q[0]]
          const proy = (pts: Punto[]) => pts.slice(0, 4).map((x) => x[0] * n[0] + x[1] * n[1])
          const [pa, pb] = [proy(a), proy(b)]
          if (
            Math.max(...pa) <= Math.min(...pb) + 1e-6 ||
            Math.max(...pb) <= Math.min(...pa) + 1e-6
          )
            return true
        }
      }
      return false
    }
    for (const [i, a] of c.edificios.entries())
      for (const b of c.edificios.slice(i + 1))
        expect(separados(a.anillo, b.anillo), `${a.nombre} y ${b.nombre}`).toBe(true)
    expect(c.contorno?.length).toBe(4)
  })

  it('repetir da lo mismo', () => {
    expect(disponerRobles(eje, [...calles])).toEqual(c)
  })
})

describe('callesDeRobles', () => {
  const circuito: Punto[] = [
    [-30, 0],
    [0, 0],
    [90, 0],
    [90, 45],
    [0, 45],
    [-20, 55],
  ]

  it('entra por dos carriles y el resto queda a escuadra con las hileras, sin rabo hacia la avenida', () => {
    const marco: [Punto, Punto] = [
      [0, 0],
      [90, 0],
    ]
    const [a, b, vuelta, rabo] = callesDeRobles(circuito, marco)
    expect([a?.[0], b?.[0]]).toEqual([
      [-30, 3.8],
      [-30, -3.8],
    ])
    // Los dos carriles terminan en el cruce, donde sigue el circuito.
    expect([a?.at(-1), b?.at(-1), vuelta?.[0]]).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ])
    // La calle del fondo corre derecha a 46,5 m y la corta a 6 m del frente de la hilera sureste (u = 140).
    expect(vuelta?.at(-1)).toEqual([1.5, 46.5])
    expect(Math.max(...(vuelta ?? []).map((p) => p[0]))).toBe(134)
    expect(rabo?.map((p) => p[0])).toEqual([134, 134])
  })
})
