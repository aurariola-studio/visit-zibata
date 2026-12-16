import { describe, expect, it } from 'vitest'
import { disponerNandu } from './nandu.ts'

describe('Distrito Nandú', () => {
  const c = disponerNandu([
    [0, 0],
    [10, 0],
  ])

  it('son once bahías, el portal y los dos muros de remate', () => {
    const cuenta = (m: number) => c.edificios.filter((e) => e.modelo === m).length
    expect([cuenta(0), cuenta(1), cuenta(2), cuenta(3)]).toEqual([6, 4, 1, 2])
  })

  it('del lado del parque no hay estacionamiento', () => {
    const cajones = c.suelos.filter((s) => s.superficie === 'estacionamiento')
    for (const s of cajones)
      for (const [a, b] of s.anillo) if (a > 0 && a < 96) expect(b).toBeLessThan(0)
  })
})
