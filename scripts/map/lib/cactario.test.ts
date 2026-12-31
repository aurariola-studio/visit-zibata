import { describe, expect, it } from 'vitest'
import { disponerCactario } from './cactario.ts'
import type { Punto } from './casas.ts'
import { puntoEnPoligono } from './casas.ts'
import { distancia } from './conjuntos.ts'

const EJE: [Punto, Punto] = [
  [500, 300],
  [506.4, 307.7],
]

describe('Cactario', () => {
  const c = disponerCactario(EJE, [])

  it('pone el cobertizo del vivero, el campo de pasto, el patio de tierra seca y el sendero de grava', () => {
    expect(c.edificios).toHaveLength(1)
    expect(c.suelos.map((s) => s.superficie)).toEqual(['cesped', 'tierra-seca', 'grava'])
  })

  it('siembra sobre todo biznagas, con nopales y pocos árboles, dentro del campo y lejos del cobertizo', () => {
    const campo = c.suelos[0]?.anillo ?? []
    const cobertizo = c.edificios[0]?.anillo ?? []
    const por = Object.fromEntries((c.plantas ?? []).map((p) => [p.especie, p.sitios]))
    const n = (e: string) => por[e]?.length ?? 0
    expect(n('biznaga')).toBeGreaterThan(n('nopal'))
    expect(n('nopal')).toBeGreaterThan(n('mezquite') + n('huizache'))
    expect(n('mezquite') + n('huizache')).toBeGreaterThan(0)
    for (const sitio of (c.plantas ?? []).flatMap((p) => p.sitios)) {
      expect(puntoEnPoligono(sitio[0], sitio[1], campo)).toBe(true)
      expect(distancia(sitio, cobertizo)).toBeGreaterThanOrEqual(4)
    }
  })

  it('falla si una calle pisa el cobertizo', () => {
    const calle: Punto[] = [
      [480, 300],
      [520, 300],
    ]
    expect(() => disponerCactario(EJE, [calle])).toThrow(/calle/)
  })
})
